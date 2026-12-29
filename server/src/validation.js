// Validates the user fields an admin submits. Returns { value } or { error }.

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const ROLES = ["admin", "teacher"];

const text = (v, max) => (typeof v === "string" ? v.trim().slice(0, max) : "");

function parseUserInput(body) {
  if (!body || typeof body !== "object") return { error: "Request body must be a JSON object." };

  const email = text(body.email, 254).toLowerCase();
  if (!EMAIL_RE.test(email)) return { error: "A valid email is required." };

  const role = text(body.role, 20).toLowerCase() || "teacher";
  if (!ROLES.includes(role)) return { error: "Role must be 'admin' or 'teacher'." };

  const rawSubjects = body.subjects === undefined ? [] : body.subjects;
  if (!Array.isArray(rawSubjects) || rawSubjects.some((s) => typeof s !== "string")) {
    return { error: "subjects must be a list of subject names." };
  }
  if (rawSubjects.length > 200) return { error: "Too many subjects." };

  return {
    value: {
      email,
      role,
      firstName: text(body.firstName, 100),
      lastName: text(body.lastName, 100),
      gradeLevel: text(body.gradeLevel, 50),
      courseCategory: text(body.courseCategory, 50),
      // Admins see the master folder, so they never have per-subject access.
      subjects: role === "admin" ? [] : [...new Set(rawSubjects.map((s) => s.trim()))],
    },
  };
}

module.exports = { parseUserInput };
