// All SQL lives here. `db` is anything with a pg-style query(text, params)
// method: a pg Pool, or a pooled client inside a transaction.

const toUser = (row, subjects = []) => ({
  id: row.id,
  email: row.email,
  firstName: row.first_name,
  lastName: row.last_name,
  role: row.role,
  gradeLevel: row.grade_level,
  courseCategory: row.course_category,
  subjects,
  createdAt: row.created_at,
  lastLoginAt: row.last_login_at,
});

async function subjectsFor(db, userId) {
  const { rows } = await db.query(
    "SELECT subject_name FROM user_subjects WHERE user_id = $1 ORDER BY subject_name",
    [userId]
  );
  return rows.map((r) => r.subject_name);
}

// Returns { user, googleSub } or null. googleSub is kept out of API responses.
async function findUserRow(db, column, value) {
  const { rows } = await db.query(`SELECT * FROM users WHERE ${column} = $1`, [value]);
  if (!rows.length) return null;
  const row = rows[0];
  return { user: toUser(row, await subjectsFor(db, row.id)), googleSub: row.google_sub };
}

const findUserById = (db, id) => findUserRow(db, "id", id);
const findUserByEmail = (db, email) => findUserRow(db, "email", email);

async function listUsers(db) {
  const users = await db.query("SELECT * FROM users ORDER BY last_name, first_name, email");
  const links = await db.query(
    "SELECT user_id, subject_name FROM user_subjects ORDER BY subject_name"
  );
  const byUser = new Map();
  for (const { user_id, subject_name } of links.rows) {
    if (!byUser.has(user_id)) byUser.set(user_id, []);
    byUser.get(user_id).push(subject_name);
  }
  return users.rows.map((row) => toUser(row, byUser.get(row.id) || []));
}

async function setSubjects(db, userId, subjects) {
  await db.query("DELETE FROM user_subjects WHERE user_id = $1", [userId]);
  for (const name of subjects) {
    await db.query(
      "INSERT INTO user_subjects (user_id, subject_name) VALUES ($1, $2)",
      [userId, name]
    );
  }
}

async function createUser(db, u) {
  const { rows } = await db.query(
    `INSERT INTO users (email, first_name, last_name, role, grade_level, course_category, google_sub)
     VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id`,
    [u.email, u.firstName, u.lastName, u.role, u.gradeLevel, u.courseCategory, u.googleSub || null]
  );
  const id = rows[0].id;
  await setSubjects(db, id, u.subjects);
  return id;
}

async function updateUser(db, id, u, { emailChanged }) {
  // If the email changes, the old Google account link no longer applies.
  await db.query(
    `UPDATE users
        SET email = $2, first_name = $3, last_name = $4, role = $5,
            grade_level = $6, course_category = $7,
            google_sub = CASE WHEN $8 THEN NULL ELSE google_sub END
      WHERE id = $1`,
    [id, u.email, u.firstName, u.lastName, u.role, u.gradeLevel, u.courseCategory, emailChanged]
  );
  await setSubjects(db, id, u.subjects);
}

async function deleteUser(db, id) {
  const { rowCount } = await db.query("DELETE FROM users WHERE id = $1", [id]);
  return rowCount > 0;
}

async function recordLogin(db, id, googleSub) {
  await db.query(
    "UPDATE users SET google_sub = $2, last_login_at = now() WHERE id = $1",
    [id, googleSub]
  );
}

// Names from `names` that are not in the subjects table.
async function unknownSubjects(db, names) {
  if (!names.length) return [];
  const { rows } = await db.query("SELECT name FROM subjects");
  const known = new Set(rows.map((r) => r.name));
  return [...new Set(names)].filter((n) => !known.has(n));
}

// Drive links for exactly the subjects assigned to this user.
async function driveLinksFor(db, userId) {
  const { rows } = await db.query(
    `SELECT s.name, s.drive_url
       FROM user_subjects us
       JOIN subjects s ON s.name = us.subject_name
      WHERE us.user_id = $1
      ORDER BY s.name`,
    [userId]
  );
  return rows.map((r) => ({ name: r.name, driveUrl: r.drive_url }));
}

async function getSetting(db, key) {
  const { rows } = await db.query("SELECT value FROM settings WHERE key = $1", [key]);
  return rows.length ? rows[0].value : null;
}

// Runs fn(client) inside a transaction. Works with a pg Pool.
async function withTransaction(pool, fn) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await fn(client);
    await client.query("COMMIT");
    return result;
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

module.exports = {
  findUserById,
  findUserByEmail,
  listUsers,
  createUser,
  updateUser,
  deleteUser,
  recordLogin,
  unknownSubjects,
  driveLinksFor,
  getSetting,
  withTransaction,
};
