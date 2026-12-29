const { Pool } = require("pg");
const { loadConfig } = require("./config");
const { createApp } = require("./app");
const { createGoogleVerifier } = require("./auth");

const config = loadConfig();

// Neon connection strings include sslmode=require, so TLS is enabled.
const pool = new Pool({ connectionString: config.databaseUrl, max: 5 });
pool.on("error", (err) => console.error("Postgres pool error:", err));

const app = createApp({
  db: pool,
  verifyGoogleToken: createGoogleVerifier(config.googleClientId),
  config,
});

const server = app.listen(config.port, () => {
  console.log(`premier-api listening on port ${config.port}`);
});

// Cloud Run sends SIGTERM before stopping an instance.
process.on("SIGTERM", () => {
  server.close(() => pool.end().then(() => process.exit(0)));
});
