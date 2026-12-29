const express = require("express");
const helmet = require("helmet");
const cors = require("cors");
const { rateLimit } = require("express-rate-limit");
const repo = require("./repo");
const { parseUserInput } = require("./validation");
const { issueSessionToken, requireAuth, requireAdmin } = require("./auth");

const MASTER_DRIVE_KEY = "master_drive_url";

// Build the Express app. Dependencies are injected so tests can use an
// in-memory database and a fake Google verifier.
//   db                - pg Pool (needs query() and connect())
//   verifyGoogleToken - async (credential) => Google ID token payload
//   config            - see config.js
function createApp({ db, verifyGoogleToken, config }) {
  const app = express();
  app.disable("x-powered-by");
  app.set("trust proxy", 1); // Cloud Run sits behind Google's load balancer

  app.use(helmet());
  app.use(
    cors({
      origin: config.frontendOrigins,
      methods: ["GET", "POST", "PUT", "DELETE"],
      allowedHeaders: ["Content-Type", "Authorization"],
      maxAge: 600,
    })
  );
  app.use(express.json({ limit: "1mb" }));

  app.get("/healthz", (req, res) => res.json({ ok: true }));

  // ---------------------------------------------------------------------------
  // Sign-in
  // ---------------------------------------------------------------------------
  const signInLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 50 });

  app.post("/api/auth/google", signInLimiter, async (req, res) => {
    const credential = req.body && req.body.credential;
    if (typeof credential !== "string" || !credential) {
      return res.status(400).json({ error: "Missing Google credential." });
    }

    let payload;
    try {
      payload = await verifyGoogleToken(credential);
    } catch {
      return res.status(401).json({ error: "Google sign-in could not be verified." });
    }
    if (!payload || !payload.email || !payload.sub || payload.email_verified !== true) {
      return res.status(401).json({ error: "Your Google email address is not verified." });
    }

    const email = payload.email.toLowerCase();
    let found = await repo.findUserByEmail(db, email);

    if (found && found.googleSub && found.googleSub !== payload.sub) {
      // Same email, different Google account: refuse rather than take over.
      return res.status(403).json({ error: "This email is linked to a different Google account." });
    }

    if (!found) {
      // First sign-in. Like the old sign-up page, this creates a teacher with
      // no subjects; an admin must assign subjects before they see anything.
      const isBootstrapAdmin = config.bootstrapAdminEmails.includes(email);
      await repo.createUser(db, {
        email,
        firstName: payload.given_name || "",
        lastName: payload.family_name || "",
        role: isBootstrapAdmin ? "admin" : "teacher",
        gradeLevel: "",
        courseCategory: "",
        subjects: [],
        googleSub: payload.sub,
      });
      found = await repo.findUserByEmail(db, email);
    }

    await repo.recordLogin(db, found.user.id, payload.sub);
    res.json({ token: issueSessionToken(found.user.id, config), user: found.user });
  });

  const authed = requireAuth({ db, config });

  // ---------------------------------------------------------------------------
  // Current user: who am I, and which Drive folders may I open?
  // ---------------------------------------------------------------------------
  app.get("/api/me", authed, async (req, res) => {
    const isAdmin = req.user.role === "admin";
    res.json({
      user: req.user,
      subjects: isAdmin ? [] : await repo.driveLinksFor(db, req.user.id),
      masterDriveUrl: isAdmin ? await repo.getSetting(db, MASTER_DRIVE_KEY) : null,
    });
  });

  // ---------------------------------------------------------------------------
  // User management (admins only)
  // ---------------------------------------------------------------------------
  const admin = express.Router();
  admin.use(authed, requireAdmin);

  const parseId = (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: "Invalid user id." });
      return null;
    }
    return id;
  };

  const checkSubjects = async (subjects, res) => {
    const unknown = await repo.unknownSubjects(db, subjects);
    if (unknown.length) {
      res.status(400).json({ error: `Unknown subjects: ${unknown.join(", ")}`, unknownSubjects: unknown });
      return false;
    }
    return true;
  };

  admin.get("/", async (req, res) => {
    res.json({ users: await repo.listUsers(db) });
  });

  admin.post("/", async (req, res) => {
    const { value, error } = parseUserInput(req.body);
    if (error) return res.status(400).json({ error });
    if (!(await checkSubjects(value.subjects, res))) return;
    if (await repo.findUserByEmail(db, value.email)) {
      return res.status(409).json({ error: `A user with email ${value.email} already exists.` });
    }

    const id = await repo.withTransaction(db, (tx) => repo.createUser(tx, value));
    res.status(201).json({ user: (await repo.findUserById(db, id)).user });
  });

  // Bulk create (CSV upload). Rows whose email already exists are skipped.
  admin.post("/bulk", async (req, res) => {
    const rows = req.body && req.body.users;
    if (!Array.isArray(rows) || rows.length === 0 || rows.length > 500) {
      return res.status(400).json({ error: "Send 1 to 500 users in a 'users' list." });
    }

    const parsed = [];
    for (let i = 0; i < rows.length; i++) {
      const { value, error } = parseUserInput(rows[i]);
      if (error) return res.status(400).json({ error: `Row ${i + 1}: ${error}` });
      parsed.push(value);
    }
    if (!(await checkSubjects(parsed.flatMap((u) => u.subjects), res))) return;

    const result = await repo.withTransaction(db, async (tx) => {
      const created = [];
      const skipped = [];
      const seen = new Set();
      for (const u of parsed) {
        if (seen.has(u.email) || (await repo.findUserByEmail(tx, u.email))) {
          skipped.push(u.email);
          continue;
        }
        seen.add(u.email);
        await repo.createUser(tx, u);
        created.push(u.email);
      }
      return { created, skipped };
    });
    res.status(201).json(result);
  });

  admin.put("/:id", async (req, res) => {
    const id = parseId(req, res);
    if (id === null) return;
    const { value, error } = parseUserInput(req.body);
    if (error) return res.status(400).json({ error });

    const existing = await repo.findUserById(db, id);
    if (!existing) return res.status(404).json({ error: "User not found." });

    if (id === req.user.id && value.role !== "admin") {
      return res.status(400).json({ error: "You can't remove your own admin role." });
    }
    if (!(await checkSubjects(value.subjects, res))) return;

    const emailChanged = value.email !== existing.user.email;
    if (emailChanged && (await repo.findUserByEmail(db, value.email))) {
      return res.status(409).json({ error: `A user with email ${value.email} already exists.` });
    }

    await repo.withTransaction(db, (tx) => repo.updateUser(tx, id, value, { emailChanged }));
    res.json({ user: (await repo.findUserById(db, id)).user });
  });

  admin.delete("/:id", async (req, res) => {
    const id = parseId(req, res);
    if (id === null) return;
    if (id === req.user.id) {
      return res.status(400).json({ error: "You can't delete your own account." });
    }
    if (!(await repo.deleteUser(db, id))) return res.status(404).json({ error: "User not found." });
    res.status(204).end();
  });

  app.use("/api/users", admin);

  // ---------------------------------------------------------------------------
  // Fallbacks
  // ---------------------------------------------------------------------------
  app.use((req, res) => res.status(404).json({ error: "Not found." }));

  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    if (err.type === "entity.parse.failed") {
      return res.status(400).json({ error: "Invalid JSON." });
    }
    if (err.code === "23505") {
      return res.status(409).json({ error: "That email is already in use." });
    }
    console.error(err);
    res.status(500).json({ error: "Something went wrong." });
  });

  return app;
}

module.exports = { createApp };
