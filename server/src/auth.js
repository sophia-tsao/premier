const jwt = require("jsonwebtoken");
const { OAuth2Client } = require("google-auth-library");
const repo = require("./repo");

const ISSUER = "premier-api";
const AUDIENCE = "premier-web";

// Verifies a Google Sign-In ID token (signature, expiry, and that it was
// issued for our OAuth client) and returns its payload.
function createGoogleVerifier(clientId) {
  const client = new OAuth2Client(clientId);
  return async (credential) => {
    const ticket = await client.verifyIdToken({ idToken: credential, audience: clientId });
    return ticket.getPayload();
  };
}

function issueSessionToken(userId, { jwtSecret, sessionHours }) {
  return jwt.sign({}, jwtSecret, {
    subject: String(userId),
    issuer: ISSUER,
    audience: AUDIENCE,
    expiresIn: `${sessionHours}h`,
    algorithm: "HS256",
  });
}

// Requires "Authorization: Bearer <session token>". The token only proves who
// the caller is; their role and subjects are re-read from the database on
// every request, so admin changes (or deleting a user) apply immediately.
function requireAuth({ db, config }) {
  return async (req, res, next) => {
    const match = /^Bearer (.+)$/.exec(req.get("authorization") || "");
    if (!match) return res.status(401).json({ error: "Not signed in." });

    let claims;
    try {
      claims = jwt.verify(match[1], config.jwtSecret, {
        issuer: ISSUER,
        audience: AUDIENCE,
        algorithms: ["HS256"],
      });
    } catch {
      return res.status(401).json({ error: "Session expired. Please sign in again." });
    }

    const found = await repo.findUserById(db, Number(claims.sub));
    if (!found) return res.status(401).json({ error: "Account no longer exists." });

    req.user = found.user;
    next();
  };
}

function requireAdmin(req, res, next) {
  if (req.user.role !== "admin") {
    return res.status(403).json({ error: "Administrators only." });
  }
  next();
}

module.exports = { createGoogleVerifier, issueSessionToken, requireAuth, requireAdmin };
