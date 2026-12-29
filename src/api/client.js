// Talks to the Premier backend (server/). The backend checks every request, so
// nothing stored here grants access by itself.
//
// REACT_APP_API_URL is the backend's address, e.g. https://premier-api-xyz.a.run.app
// (set it in Vercel -> Project -> Settings -> Environment Variables, then redeploy).
const API_URL = (process.env.REACT_APP_API_URL || "").replace(/\/+$/, "");
const TOKEN_KEY = "authToken";

export const getToken = () => localStorage.getItem(TOKEN_KEY);
export const setToken = (token) => localStorage.setItem(TOKEN_KEY, token);
export const clearToken = () => localStorage.removeItem(TOKEN_KEY);

export class ApiError extends Error {
  constructor(message, status, data) {
    super(message);
    this.status = status;
    this.data = data;
  }
}

export async function api(path, { method = "GET", body } = {}) {
  const headers = {};
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined) headers["Content-Type"] = "application/json";

  let res;
  try {
    res = await fetch(`${API_URL}${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError("Could not reach the server. Please try again.", 0);
  }

  if (res.status === 401) clearToken();
  if (res.status === 204) return null;

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new ApiError(data.error || `Request failed (${res.status})`, res.status, data);
  }
  return data;
}

// Exchange a Google Sign-In credential for a session token.
export async function signInWithGoogle(credential) {
  const { token, user } = await api("/api/auth/google", {
    method: "POST",
    body: { credential },
  });
  setToken(token);
  return user;
}

export const signOut = () => clearToken();

// { user, subjects: [{ name, driveUrl }], masterDriveUrl }
export const getMe = () => api("/api/me");

export const usersApi = {
  list: () => api("/api/users").then((d) => d.users),
  create: (user) => api("/api/users", { method: "POST", body: user }).then((d) => d.user),
  update: (id, user) => api(`/api/users/${id}`, { method: "PUT", body: user }).then((d) => d.user),
  remove: (id) => api(`/api/users/${id}`, { method: "DELETE" }),
  bulkCreate: (users) => api("/api/users/bulk", { method: "POST", body: { users } }),
};
