const { test, describe, beforeEach, after } = require("node:test");
const assert = require("node:assert/strict");
const request = require("supertest");
const jwt = require("jsonwebtoken");
const { makeTestApp, closeDb, auth, config } = require("./helpers");
const subjectsJson = require("../db/subjects.json");

let t; // { app, db, signIn, addTeacher }
beforeEach(async () => {
  t = await makeTestApp();
});
after(closeDb);

describe("sign-in", () => {
  test("rejects a missing or invalid Google credential", async () => {
    await request(t.app).post("/api/auth/google").send({}).expect(400);
    await request(t.app).post("/api/auth/google").send({ credential: "forged" }).expect(401);
  });

  test("rejects unverified Google emails", async () => {
    await request(t.app)
      .post("/api/auth/google")
      .send({ credential: "google:x@gmail.com:sub1:unverified" })
      .expect(401);
  });

  test("a first-time user becomes a teacher with no subjects", async () => {
    const res = await request(t.app)
      .post("/api/auth/google")
      .send({ credential: "google:New@Gmail.com:sub1" })
      .expect(200);
    assert.ok(res.body.token);
    assert.equal(res.body.user.email, "new@gmail.com");
    assert.equal(res.body.user.role, "teacher");
    assert.deepEqual(res.body.user.subjects, []);
  });

  test("bootstrap admin emails become admins on first sign-in", async () => {
    const res = await request(t.app)
      .post("/api/auth/google")
      .send({ credential: "google:boss@gmail.com:sub9" })
      .expect(200);
    assert.equal(res.body.user.role, "admin");
  });

  test("an email already linked to another Google account is refused", async () => {
    await t.signIn("t@gmail.com", "original-sub");
    await request(t.app)
      .post("/api/auth/google")
      .send({ credential: "google:t@gmail.com:other-sub" })
      .expect(403);
  });

  test("responses never expose the Google account id", async () => {
    const res = await request(t.app)
      .post("/api/auth/google")
      .send({ credential: "google:t@gmail.com:secret-sub" });
    assert.ok(!JSON.stringify(res.body).includes("secret-sub"));
  });
});

describe("session tokens", () => {
  test("/api/me requires a token", async () => {
    await request(t.app).get("/api/me").expect(401);
    await request(t.app).get("/api/me").set(auth("not-a-jwt")).expect(401);
  });

  test("tokens signed with another secret are rejected", async () => {
    const forged = jwt.sign({}, "some-other-secret-that-is-long-enough!!", {
      subject: "1",
      issuer: "premier-api",
      audience: "premier-web",
    });
    await request(t.app).get("/api/me").set(auth(forged)).expect(401);
  });

  test("expired tokens are rejected", async () => {
    const expired = jwt.sign({}, config.jwtSecret, {
      subject: "1",
      issuer: "premier-api",
      audience: "premier-web",
      expiresIn: -10,
    });
    await request(t.app).get("/api/me").set(auth(expired)).expect(401);
  });

  test("a deleted user's token stops working immediately", async () => {
    const admin = await t.signIn("admin@gmail.com");
    const teacher = await t.addTeacher(admin, "t@gmail.com", ["Biology"]);
    const teacherToken = await t.signIn("t@gmail.com");

    await request(t.app).get("/api/me").set(auth(teacherToken)).expect(200);
    await request(t.app).delete(`/api/users/${teacher.id}`).set(auth(admin)).expect(204);
    await request(t.app).get("/api/me").set(auth(teacherToken)).expect(401);
  });
});

describe("Drive links (/api/me)", () => {
  test("a teacher receives links only for their own subjects", async () => {
    const admin = await t.signIn("admin@gmail.com");
    await t.addTeacher(admin, "t@gmail.com", ["Biology", "Chemistry"]);
    const token = await t.signIn("t@gmail.com");

    const res = await request(t.app).get("/api/me").set(auth(token)).expect(200);
    const urls = Object.fromEntries(subjectsJson.map((s) => [s.name, s.driveUrl]));
    assert.deepEqual(res.body.subjects, [
      { name: "Biology", driveUrl: urls["Biology"] },
      { name: "Chemistry", driveUrl: urls["Chemistry"] },
    ]);
    assert.equal(res.body.masterDriveUrl, null);
    assert.ok(!JSON.stringify(res.body).includes(urls["Physics I"]));
  });

  test("a teacher with no subjects gets no links", async () => {
    const token = await t.signIn("nobody@gmail.com");
    const res = await request(t.app).get("/api/me").set(auth(token)).expect(200);
    assert.deepEqual(res.body.subjects, []);
    assert.equal(res.body.masterDriveUrl, null);
  });

  test("admins receive the master folder link", async () => {
    const admin = await t.signIn("admin@gmail.com");
    const res = await request(t.app).get("/api/me").set(auth(admin)).expect(200);
    assert.equal(res.body.user.role, "admin");
    assert.equal(res.body.masterDriveUrl, "https://drive.example/master");
  });

  test("subject changes apply to an existing session immediately", async () => {
    const admin = await t.signIn("admin@gmail.com");
    const teacher = await t.addTeacher(admin, "t@gmail.com", ["Biology"]);
    const token = await t.signIn("t@gmail.com");

    await request(t.app)
      .put(`/api/users/${teacher.id}`)
      .set(auth(admin))
      .send({ email: "t@gmail.com", role: "teacher", subjects: ["Forensics"] })
      .expect(200);

    const res = await request(t.app).get("/api/me").set(auth(token)).expect(200);
    assert.deepEqual(res.body.subjects.map((s) => s.name), ["Forensics"]);
  });
});

describe("user management permissions", () => {
  test("teachers get 403 on every admin endpoint", async () => {
    const teacher = await t.signIn("t@gmail.com");
    const h = auth(teacher);
    await request(t.app).get("/api/users").set(h).expect(403);
    await request(t.app).post("/api/users").set(h).send({ email: "x@gmail.com" }).expect(403);
    await request(t.app).post("/api/users/bulk").set(h).send({ users: [] }).expect(403);
    await request(t.app).put("/api/users/1").set(h).send({ email: "x@gmail.com" }).expect(403);
    await request(t.app).delete("/api/users/1").set(h).expect(403);
  });

  test("a teacher cannot promote themselves", async () => {
    const teacherToken = await t.signIn("t@gmail.com");
    const me = await request(t.app).get("/api/me").set(auth(teacherToken));
    await request(t.app)
      .put(`/api/users/${me.body.user.id}`)
      .set(auth(teacherToken))
      .send({ email: "t@gmail.com", role: "admin" })
      .expect(403);
  });

  test("signed-out callers get 401", async () => {
    await request(t.app).get("/api/users").expect(401);
  });
});

describe("user management (admin)", () => {
  test("lists users with their subjects", async () => {
    const admin = await t.signIn("admin@gmail.com");
    await t.addTeacher(admin, "t@gmail.com", ["Biology"]);
    const res = await request(t.app).get("/api/users").set(auth(admin)).expect(200);
    const teacher = res.body.users.find((u) => u.email === "t@gmail.com");
    assert.deepEqual(teacher.subjects, ["Biology"]);
    assert.ok(!("password" in teacher));
    assert.ok(!("googleSub" in teacher));
  });

  test("rejects duplicate emails, bad roles, and unknown subjects", async () => {
    const admin = await t.signIn("admin@gmail.com");
    await t.addTeacher(admin, "t@gmail.com", []);
    const post = (body) => request(t.app).post("/api/users").set(auth(admin)).send(body);

    await post({ email: "T@gmail.com" }).expect(409);
    await post({ email: "x@gmail.com", role: "superuser" }).expect(400);
    await post({ email: "not-an-email" }).expect(400);
    const res = await post({ email: "y@gmail.com", subjects: ["Underwater Basketweaving"] });
    assert.equal(res.status, 400);
    assert.deepEqual(res.body.unknownSubjects, ["Underwater Basketweaving"]);
  });

  test("admins never get per-subject access", async () => {
    const admin = await t.signIn("admin@gmail.com");
    const res = await request(t.app)
      .post("/api/users")
      .set(auth(admin))
      .send({ email: "a2@gmail.com", role: "admin", subjects: ["Biology"] })
      .expect(201);
    assert.deepEqual(res.body.user.subjects, []);
  });

  test("updates a user", async () => {
    const admin = await t.signIn("admin@gmail.com");
    const teacher = await t.addTeacher(admin, "t@gmail.com", ["Biology"]);
    const res = await request(t.app)
      .put(`/api/users/${teacher.id}`)
      .set(auth(admin))
      .send({ email: "t@gmail.com", firstName: "New", role: "teacher", subjects: ["Chemistry"] })
      .expect(200);
    assert.equal(res.body.user.firstName, "New");
    assert.deepEqual(res.body.user.subjects, ["Chemistry"]);
  });

  test("changing a user's email unlinks the old Google account", async () => {
    const admin = await t.signIn("admin@gmail.com");
    const teacher = await t.addTeacher(admin, "old@gmail.com", []);
    await t.signIn("old@gmail.com", "old-sub");

    await request(t.app)
      .put(`/api/users/${teacher.id}`)
      .set(auth(admin))
      .send({ email: "new@gmail.com", role: "teacher" })
      .expect(200);

    // The new address can now sign in with its own Google account.
    await t.signIn("new@gmail.com", "new-sub");
  });

  test("admins cannot demote or delete themselves", async () => {
    const admin = await t.signIn("admin@gmail.com");
    const me = await request(t.app).get("/api/me").set(auth(admin));
    const id = me.body.user.id;
    await request(t.app)
      .put(`/api/users/${id}`)
      .set(auth(admin))
      .send({ email: "admin@gmail.com", role: "teacher" })
      .expect(400);
    await request(t.app).delete(`/api/users/${id}`).set(auth(admin)).expect(400);
  });

  test("404 for missing users, 400 for bad ids", async () => {
    const admin = await t.signIn("admin@gmail.com");
    await request(t.app).delete("/api/users/9999").set(auth(admin)).expect(404);
    await request(t.app).delete("/api/users/abc").set(auth(admin)).expect(400);
    await request(t.app)
      .put("/api/users/9999")
      .set(auth(admin))
      .send({ email: "z@gmail.com" })
      .expect(404);
  });

  test("bulk create skips existing emails and duplicates", async () => {
    const admin = await t.signIn("admin@gmail.com");
    await t.addTeacher(admin, "exists@gmail.com", []);
    const res = await request(t.app)
      .post("/api/users/bulk")
      .set(auth(admin))
      .send({
        users: [
          { email: "a@gmail.com", firstName: "A", lastName: "One", role: "teacher" },
          { email: "exists@gmail.com", role: "teacher" },
          { email: "A@gmail.com", role: "teacher" },
          { email: "b@gmail.com", role: "admin" },
        ],
      })
      .expect(201);
    assert.deepEqual(res.body.created, ["a@gmail.com", "b@gmail.com"]);
    assert.deepEqual(res.body.skipped, ["exists@gmail.com", "a@gmail.com"]);
  });

  test("bulk create rejects the whole upload if any row is invalid", async () => {
    const admin = await t.signIn("admin@gmail.com");
    const res = await request(t.app)
      .post("/api/users/bulk")
      .set(auth(admin))
      .send({ users: [{ email: "ok@gmail.com" }, { email: "broken" }] })
      .expect(400);
    assert.match(res.body.error, /Row 2/);
    const list = await request(t.app).get("/api/users").set(auth(admin));
    assert.ok(!list.body.users.some((u) => u.email === "ok@gmail.com"));
  });
});

describe("misc", () => {
  test("health check", async () => {
    await request(t.app).get("/healthz").expect(200);
  });

  test("CORS only allows the configured frontend", async () => {
    const ok = await request(t.app).get("/healthz").set("Origin", "http://localhost:3000");
    assert.equal(ok.headers["access-control-allow-origin"], "http://localhost:3000");
    const bad = await request(t.app).get("/healthz").set("Origin", "https://evil.example");
    assert.equal(bad.headers["access-control-allow-origin"], undefined);
  });

  test("re-running the seed is safe and loads every subject", async () => {
    const { seedData, setupDatabase } = require("../scripts/setup-db");
    const admin = await t.signIn("admin@gmail.com");
    await t.addTeacher(admin, "t@gmail.com", ["Biology"]);

    // pg-mem can't re-run CREATE TABLE IF NOT EXISTS; real Postgres can.
    if (process.env.TEST_DATABASE_URL) {
      await setupDatabase(t.db, { adminEmail: "admin@gmail.com" });
    } else {
      await seedData(t.db, { adminEmail: "admin@gmail.com" });
    }

    const users = await request(t.app).get("/api/users").set(auth(admin)).expect(200);
    assert.deepEqual(users.body.users.find((u) => u.email === "t@gmail.com").subjects, ["Biology"]);
    const { rows } = await t.db.query("SELECT count(*)::int AS n FROM subjects");
    assert.equal(rows[0].n, subjectsJson.length);
  });

  test("every subject has a Google Drive folder URL", () => {
    for (const s of subjectsJson) {
      assert.match(s.driveUrl, /^https:\/\/drive\.google\.com\/drive\/folders\//, s.name);
    }
  });
});
