// Helpers that stand in for the backend during E2E runs. Playwright intercepts
// the app's /api requests, so no real server, database, or Google account is
// needed. Backend behaviour itself is tested in server/test.
const TEACHER_ME = {
  user: { id: 2, email: "tom@gmail.com", firstName: "Tom", lastName: "T", role: "teacher", subjects: ["Math 6AB", "Spanish 6"] },
  subjects: [
    { name: "Math 6AB", driveUrl: "https://drive.google.com/drive/folders/math" },
    { name: "Spanish 6", driveUrl: "https://drive.google.com/drive/folders/spanish" },
  ],
  masterDriveUrl: null,
};

const ADMIN_ME = {
  user: { id: 1, email: "alice@gmail.com", firstName: "Alice", lastName: "A", role: "admin", subjects: [] },
  subjects: [],
  masterDriveUrl: "https://drive.google.com/drive/folders/master",
};

const USERS = [ADMIN_ME.user, TEACHER_ME.user];

// Pretend to be signed in as `me`. adminOnly endpoints answer 403 for teachers,
// like the real backend.
async function signInAs(page, me) {
  await page.addInitScript(() => window.localStorage.setItem("authToken", "e2e-token"));
  await page.route("**/api/me", (route) => route.fulfill({ json: me }));
  await page.route("**/api/users", (route) =>
    me.user.role === "admin"
      ? route.fulfill({ json: { users: USERS } })
      : route.fulfill({ status: 403, json: { error: "Administrators only." } })
  );
}

module.exports = { signInAs, TEACHER_ME, ADMIN_ME };
