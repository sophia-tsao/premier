// Unit tests for the API client. fetch is mocked.
import { api, signInWithGoogle, getToken, signOut, ApiError } from "./client";

const respond = (status, body) =>
  Promise.resolve({
    ok: status >= 200 && status < 300,
    status,
    json: () => Promise.resolve(body),
  });

beforeEach(() => {
  localStorage.clear();
  global.fetch = jest.fn();
});

test("signInWithGoogle stores the session token returned by the backend", async () => {
  fetch.mockReturnValue(respond(200, { token: "jwt-1", user: { role: "teacher" } }));

  const user = await signInWithGoogle("google-credential");

  expect(user).toEqual({ role: "teacher" });
  expect(getToken()).toBe("jwt-1");
  const [url, options] = fetch.mock.calls[0];
  expect(url).toBe("/api/auth/google");
  expect(options.method).toBe("POST");
  expect(JSON.parse(options.body)).toEqual({ credential: "google-credential" });
});

test("sends the session token as a Bearer header", async () => {
  localStorage.setItem("authToken", "jwt-2");
  fetch.mockReturnValue(respond(200, { ok: true }));

  await api("/api/me");

  expect(fetch.mock.calls[0][1].headers.Authorization).toBe("Bearer jwt-2");
});

test("a 401 clears the stored session", async () => {
  localStorage.setItem("authToken", "expired");
  fetch.mockReturnValue(respond(401, { error: "Session expired." }));

  await expect(api("/api/me")).rejects.toMatchObject({ status: 401, message: "Session expired." });
  expect(getToken()).toBeNull();
});

test("errors carry the backend's message and status", async () => {
  fetch.mockReturnValue(respond(403, { error: "Administrators only." }));
  const err = await api("/api/users").catch((e) => e);
  expect(err).toBeInstanceOf(ApiError);
  expect(err.status).toBe(403);
  expect(err.message).toBe("Administrators only.");
});

test("network failures become a friendly error", async () => {
  fetch.mockRejectedValue(new TypeError("Failed to fetch"));
  await expect(api("/api/me")).rejects.toMatchObject({ status: 0 });
});

test("signOut removes the token", () => {
  localStorage.setItem("authToken", "jwt");
  signOut();
  expect(getToken()).toBeNull();
});
