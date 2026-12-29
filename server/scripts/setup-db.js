#!/usr/bin/env node
// Creates the tables and loads the subject Drive links. Safe to re-run: it
// never deletes users, and it refreshes subject links from db/subjects.json.
//
// Usage:
//   DATABASE_URL=postgres://... node scripts/setup-db.js
//   DATABASE_URL=postgres://... node scripts/setup-db.js --admin you@gmail.com
//
// --admin creates (or promotes) that email as an admin, so you can sign in
// and manage everyone else from the Users page.

const fs = require("fs");
const path = require("path");

// Master folder that admins open from the "Access Curriculum" button.
const DEFAULT_MASTER_DRIVE_URL =
  "https://drive.google.com/drive/folders/1xGe9DWyt2BTkI9dZ4ca3rwIus889SteC?scrlybrkr=0445c20e";

async function applySchema(db) {
  const schema = fs.readFileSync(path.join(__dirname, "..", "db", "schema.sql"), "utf8");
  await db.query(schema);
}

// Loads subjects, the master folder link, and the optional first admin.
async function seedData(db, { adminEmail, masterDriveUrl = DEFAULT_MASTER_DRIVE_URL } = {}) {
  const subjects = JSON.parse(
    fs.readFileSync(path.join(__dirname, "..", "db", "subjects.json"), "utf8")
  );
  for (const { name, driveUrl } of subjects) {
    await db.query(
      `INSERT INTO subjects (name, drive_url) VALUES ($1, $2)
       ON CONFLICT (name) DO UPDATE SET drive_url = EXCLUDED.drive_url`,
      [name, driveUrl]
    );
  }

  await db.query(
    `INSERT INTO settings (key, value) VALUES ('master_drive_url', $1)
     ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`,
    [masterDriveUrl]
  );

  if (adminEmail) {
    const email = adminEmail.trim().toLowerCase();
    await db.query(
      `INSERT INTO users (email, role) VALUES ($1, 'admin')
       ON CONFLICT (email) DO UPDATE SET role = 'admin'`,
      [email]
    );
    await db.query(
      "DELETE FROM user_subjects WHERE user_id = (SELECT id FROM users WHERE email = $1)",
      [email]
    );
  }

  return { subjects: subjects.length };
}

async function setupDatabase(db, options) {
  await applySchema(db);
  return seedData(db, options);
}

module.exports = { setupDatabase, applySchema, seedData };

if (require.main === module) {
  const { Pool } = require("pg");
  const args = process.argv.slice(2);
  const adminIdx = args.indexOf("--admin");
  const adminEmail = adminIdx >= 0 ? args[adminIdx + 1] : undefined;

  if (adminIdx >= 0 && !adminEmail) {
    console.error("--admin needs an email address.");
    process.exit(1);
  }
  if (!process.env.DATABASE_URL) {
    console.error("Set DATABASE_URL to your Neon connection string.");
    process.exit(1);
  }

  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  setupDatabase(pool, {
    adminEmail,
    masterDriveUrl: process.env.MASTER_DRIVE_URL || DEFAULT_MASTER_DRIVE_URL,
  })
    .then(({ subjects }) => {
      console.log(`Schema ready. ${subjects} subjects loaded.`);
      if (adminEmail) console.log(`${adminEmail} is an admin.`);
    })
    .catch((err) => {
      console.error(err);
      process.exitCode = 1;
    })
    .finally(() => pool.end());
}
