// Test helpers: an in-memory Postgres (pg-mem) with the real schema and
// subjects, plus a fake Google verifier so no network calls are made.
const { newDb } = require("pg-mem");
const request = require("supertest");
const { createApp } = require("../src/app");
const { setupDatabase } = require("../scripts/setup-db");

const config = {
  jwtSecret: "test-secret-that-is-definitely-long-enough",
  sessionHours: 8,
  frontendOrigins: ["http://localhost:3000"],
  bootstrapAdminEmails: ["boss@gmail.com"],
};

// Fake Google tokens look like "google:<email>:<sub>[:unverified]".
async function fakeVerifyGoogleToken(credential) {
  const [prefix, email, sub, flag] = credential.split(":");
  if (prefix !== "google") throw new Error("bad token");
  return {
    email,
    sub,
    email_verified: flag !== "unverified",
    given_name: "Given",
    family_name: "Family",
  };
}

// By default tests use pg-mem. Set TEST_DATABASE_URL to run them against a
// real Postgres instead (CI does). WARNING: every test wipes that database's
// "public" schema, so never point it at Neon production.
let realPool;
async function freshDb() {
  if (process.env.TEST_DATABASE_URL) {
    if (!realPool) {
      const { Pool } = require("pg");
      realPool = new Pool({ connectionString: process.env.TEST_DATABASE_URL });
    }
    await realPool.query("DROP SCHEMA IF EXISTS public CASCADE; CREATE SCHEMA public;");
    return realPool;
  }
  const { Pool } = newDb().adapters.createPg();
  return new Pool();
}

async function closeDb() {
  if (realPool) await realPool.end();
  realPool = undefined;
}

async function makeTestApp({ adminEmail = "admin@gmail.com" } = {}) {
  const db = await freshDb();
  await setupDatabase(db, { adminEmail, masterDriveUrl: "https://drive.example/master" });
  const app = createApp({ db, verifyGoogleToken: fakeVerifyGoogleToken, config });

  // Sign in through the real endpoint and return the session token.
  const signIn = async (email, sub = `sub-${email}`) => {
    const res = await request(app)
      .post("/api/auth/google")
      .send({ credential: `google:${email}:${sub}` });
    if (res.status !== 200) throw new Error(`sign-in failed: ${res.status} ${res.text}`);
    return res.body.token;
  };

  // Admin creates a teacher with the given subjects.
  const addTeacher = async (adminToken, email, subjects) => {
    const res = await request(app)
      .post("/api/users")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ email, firstName: "T", lastName: "Teacher", role: "teacher", subjects });
    if (res.status !== 201) throw new Error(`addTeacher failed: ${res.status} ${res.text}`);
    return res.body.user;
  };

  return { app, db, signIn, addTeacher };
}

const auth = (token) => ({ Authorization: `Bearer ${token}` });

module.exports = { makeTestApp, closeDb, auth, config };
