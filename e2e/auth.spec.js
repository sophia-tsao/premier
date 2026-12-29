// E2E: signed-out flows. No backend is running, so these cover what the app
// does before (or without) a session.
const { test, expect } = require("@playwright/test");

test.describe("Login page", () => {
  test("renders the Google sign-in panel and no password form", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByText("Login", { exact: true })).toBeVisible();
    await expect(page.getByText(/Sign in with your Google/)).toBeVisible();
    await expect(page.getByPlaceholder("Enter your password")).toHaveCount(0);
  });

  test("the old sign-up URL redirects to the login page", async ({ page }) => {
    await page.goto("/sign-up");
    await expect(page).toHaveURL(/\/$/);
  });
});

test.describe("Route guards without a session", () => {
  for (const path of ["/subject-drive", "/users"]) {
    test(`${path} redirects to the login page`, async ({ page }) => {
      await page.goto(path);
      await expect(page).toHaveURL(/\/$/);
      await expect(page.getByText(/Sign in with your Google/)).toBeVisible();
    });
  }

  test("a faked admin role in localStorage does not open /users", async ({ page }) => {
    await page.addInitScript(() => {
      window.localStorage.setItem("role", JSON.stringify("admin"));
      window.localStorage.setItem("subject", JSON.stringify(["Full Drive"]));
    });
    await page.goto("/users");
    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByRole("heading", { name: "Admin Page" })).toHaveCount(0);
  });

  test("an expired session is sent back to login", async ({ page }) => {
    await page.addInitScript(() => window.localStorage.setItem("authToken", "expired"));
    await page.route("**/api/me", (route) =>
      route.fulfill({ status: 401, json: { error: "Session expired." } })
    );
    await page.goto("/subject-drive");
    await expect(page).toHaveURL(/\/$/);
  });
});
