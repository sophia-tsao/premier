// E2E: signed-in views. The backend is mocked (see mock-api.js) so the tests
// are deterministic and offline.
const { test, expect } = require("@playwright/test");
const { signInAs, TEACHER_ME, ADMIN_ME } = require("./mock-api");

test.describe("SubjectDrive - teacher", () => {
  test.beforeEach(async ({ page }) => {
    await signInAs(page, TEACHER_ME);
  });

  test("shows only the subjects the backend returned", async ({ page }) => {
    await page.goto("/subject-drive");
    await expect(page.getByText("Select Your Subject")).toBeVisible();
    await expect(page.locator("select option")).toHaveText(["Math 6AB", "Spanish 6"]);
    await expect(page.getByRole("button", { name: /Access Math 6AB Curriculum/ })).toBeVisible();
  });

  test("does not show the admin gear menu", async ({ page }) => {
    await page.goto("/subject-drive");
    await expect(page.getByRole("button", { name: /Access/ })).toBeVisible();
    await expect(page.locator("svg.svg-inline--fa")).toHaveCount(0);
  });

  test("is sent away from /users", async ({ page }) => {
    await page.goto("/users");
    await expect(page).toHaveURL(/\/subject-drive$/);
    await expect(page.getByRole("heading", { name: "Admin Page" })).toHaveCount(0);
  });

  test("sign out returns to the login page", async ({ page }) => {
    await page.goto("/subject-drive");
    await page.getByRole("button", { name: "Sign out" }).click();
    await expect(page).toHaveURL(/\/$/);
    expect(await page.evaluate(() => localStorage.getItem("authToken"))).toBeNull();
  });
});

test.describe("SubjectDrive - admin", () => {
  test.beforeEach(async ({ page }) => {
    await signInAs(page, ADMIN_ME);
  });

  test("shows the master folder button, not a subject dropdown", async ({ page }) => {
    await page.goto("/subject-drive");
    await expect(page.locator("select")).toHaveCount(0);
    await expect(page.getByRole("button", { name: /Access Curriculum/ })).toBeVisible();
  });

  test("gear -> Admin opens the users page with the backend's list", async ({ page }) => {
    await page.goto("/subject-drive");
    await page.locator("svg.svg-inline--fa").first().click();
    await page.getByText("Admin", { exact: true }).click();

    await expect(page).toHaveURL(/\/users$/);
    await expect(page.getByRole("heading", { name: "Admin Page" })).toBeVisible();
    await expect(page.getByRole("cell", { name: "tom@gmail.com" })).toBeVisible();
    await expect(page.getByRole("cell", { name: "Math 6AB, Spanish 6" })).toBeVisible();
  });
});
