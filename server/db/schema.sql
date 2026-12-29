-- Premier Portal database schema (PostgreSQL / Neon).
-- Safe to run repeatedly: every statement is idempotent.
-- Apply with:  npm run db:setup   (see scripts/setup-db.js)

-- Subjects and their Google Drive folders. Drive URLs are only ever sent to
-- users who are allowed to see them.
CREATE TABLE IF NOT EXISTS subjects (
  name      TEXT PRIMARY KEY,
  drive_url TEXT NOT NULL
);

-- People allowed to use the portal. There are no passwords: users sign in with
-- Google, and the backend matches the verified Google email to this table.
CREATE TABLE IF NOT EXISTS users (
  id              SERIAL PRIMARY KEY,
  email           TEXT NOT NULL UNIQUE,          -- always stored lowercase
  google_sub      TEXT UNIQUE,                   -- Google account id, set on first sign-in
  first_name      TEXT NOT NULL DEFAULT '',
  last_name       TEXT NOT NULL DEFAULT '',
  role            TEXT NOT NULL DEFAULT 'teacher'
                  CHECK (role IN ('admin', 'teacher')),
  grade_level     TEXT NOT NULL DEFAULT '',
  course_category TEXT NOT NULL DEFAULT '',
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_login_at   TIMESTAMPTZ
);

-- Which subjects each teacher may open.
CREATE TABLE IF NOT EXISTS user_subjects (
  user_id      INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  subject_name TEXT    NOT NULL REFERENCES subjects(name) ON DELETE CASCADE,
  PRIMARY KEY (user_id, subject_name)
);

-- Single values such as the admins' master Drive folder.
CREATE TABLE IF NOT EXISTS settings (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
