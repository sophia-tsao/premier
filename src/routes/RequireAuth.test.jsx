// Tests for the route guard. The API client is mocked: getMe() stands in for
// GET /api/me on the backend.
import { render, screen } from "@testing-library/react";
import { MemoryRouter, Routes, Route } from "react-router-dom";
import { getMe, getToken } from "../api/client";
import RequireAuth, { useMe } from "./RequireAuth";

jest.mock("../api/client", () => ({
  getMe: jest.fn(),
  getToken: jest.fn(),
}));

const WhoAmI = () => <p>Hello {useMe().user.email}</p>;

const renderAt = (path) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/" element={<p>Login page</p>} />
        <Route path="/subject-drive" element={<RequireAuth><WhoAmI /></RequireAuth>} />
        <Route path="/users" element={<RequireAuth adminOnly><p>Admin page</p></RequireAuth>} />
      </Routes>
    </MemoryRouter>
  );

const apiError = (status, message = "error") => Object.assign(new Error(message), { status });

beforeEach(() => {
  getToken.mockReturnValue("session-token");
});

test("without a session it goes to the login page without calling the API", async () => {
  getToken.mockReturnValue(null);
  renderAt("/subject-drive");
  expect(await screen.findByText("Login page")).toBeInTheDocument();
  expect(getMe).not.toHaveBeenCalled();
});

test("an expired session (401) goes to the login page", async () => {
  getMe.mockRejectedValue(apiError(401));
  renderAt("/subject-drive");
  expect(await screen.findByText("Login page")).toBeInTheDocument();
});

test("provides the backend's user data to the page", async () => {
  getMe.mockResolvedValue({ user: { email: "t@gmail.com", role: "teacher" }, subjects: [] });
  renderAt("/subject-drive");
  expect(await screen.findByText("Hello t@gmail.com")).toBeInTheDocument();
});

test("teachers are sent away from admin-only pages", async () => {
  getMe.mockResolvedValue({ user: { email: "t@gmail.com", role: "teacher" }, subjects: [] });
  renderAt("/users");
  expect(await screen.findByText("Hello t@gmail.com")).toBeInTheDocument();
  expect(screen.queryByText("Admin page")).not.toBeInTheDocument();
});

test("admins can open admin-only pages", async () => {
  getMe.mockResolvedValue({ user: { email: "a@gmail.com", role: "admin" }, subjects: [] });
  renderAt("/users");
  expect(await screen.findByText("Admin page")).toBeInTheDocument();
});

test("shows an error if the backend is unreachable", async () => {
  getMe.mockRejectedValue(apiError(0, "Could not reach the server. Please try again."));
  renderAt("/subject-drive");
  expect(await screen.findByRole("alert")).toHaveTextContent("Could not reach the server");
});
