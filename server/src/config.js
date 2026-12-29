// Reads configuration from environment variables. On Cloud Run, set these as
// service environment variables (put JWT_SECRET and DATABASE_URL in Secret
// Manager). Locally, copy .env.example to .env.

const list = (value) =>
  (value || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

function loadConfig(env = process.env) {
  const missing = ["DATABASE_URL", "GOOGLE_CLIENT_ID", "JWT_SECRET", "FRONTEND_ORIGINS"].filter(
    (name) => !env[name]
  );
  if (missing.length) {
    throw new Error(`Missing required environment variables: ${missing.join(", ")}`);
  }
  if (env.JWT_SECRET.length < 32) {
    throw new Error("JWT_SECRET must be at least 32 characters long.");
  }

  return {
    port: Number(env.PORT) || 8080,
    databaseUrl: env.DATABASE_URL,
    googleClientId: env.GOOGLE_CLIENT_ID,
    jwtSecret: env.JWT_SECRET,
    // Exact origins allowed to call the API, e.g. https://premier.vercel.app
    frontendOrigins: list(env.FRONTEND_ORIGINS),
    // Emails that become admins the first time they sign in (bootstrap only).
    bootstrapAdminEmails: list(env.BOOTSTRAP_ADMIN_EMAILS).map((e) => e.toLowerCase()),
    sessionHours: Number(env.SESSION_HOURS) || 8,
  };
}

module.exports = { loadConfig };
