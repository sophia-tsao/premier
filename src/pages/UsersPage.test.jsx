// Integration tests for UsersPage (the admin panel / "view all accounts" page).
//
// UsersPage loads accounts from the backend (GET /api/users) and renders them
// in a table with add / edit / search / delete controls. The API client is
// mocked so we can assert on the rendered table and the calls made.
import { render, screen, within, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import UsersPage from "./UsersPage";
import { usersApi } from "../api/client";

const mockNavigate = jest.fn();
jest.mock("react-router-dom", () => ({
  useNavigate: () => mockNavigate,
}));

jest.mock("../api/client", () => ({
  usersApi: {
    list: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    remove: jest.fn(),
    bulkCreate: jest.fn(),
  },
}));

const SEED_USERS = [
  {
    id: 1,
    firstName: "Alice",
    lastName: "Anderson",
    email: "alice@gmail.com",
    role: "admin",
    subjects: [],
  },
  {
    id: 2,
    firstName: "Tom",
    lastName: "Thompson",
    email: "tom@gmail.com",
    role: "teacher",
    subjects: ["Math 6AB"],
  },
];

beforeEach(() => {
  jest.clearAllMocks();
  window.alert = jest.fn();
  window.confirm = jest.fn(() => true);
  // CRA's Jest config sets resetMocks: true, so set return values per test.
  usersApi.list.mockResolvedValue(SEED_USERS);
});

// Render and wait for the user list to arrive from the (mocked) API.
const renderLoaded = async () => {
  render(<UsersPage />);
  await screen.findByText("Tom");
};

test("renders the admin page heading and controls", async () => {
  await renderLoaded();
  expect(screen.getByRole("heading", { name: "Admin Page" })).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Add User" })).toBeInTheDocument();
  expect(
    screen.getByRole("button", { name: "CSV Bulk Upload" })
  ).toBeInTheDocument();
});

test("lists every account from the backend", async () => {
  await renderLoaded();
  expect(
    screen.getByRole("columnheader", { name: "Subjects" })
  ).toBeInTheDocument();
  expect(screen.getByText("Alice")).toBeInTheDocument();
  expect(screen.getByText("alice@gmail.com")).toBeInTheDocument();
  expect(screen.getByText("Tom")).toBeInTheDocument();
  expect(screen.getByText("tom@gmail.com")).toBeInTheDocument();

  // Role is rendered capitalized.
  expect(screen.getByText("Admin", { selector: "td" })).toBeInTheDocument();
  expect(screen.getByText("Teacher", { selector: "td" })).toBeInTheDocument();
  expect(screen.getByText("Math 6AB", { selector: "td" })).toBeInTheDocument();
});

test("search filters the account list by name/email", async () => {
  await renderLoaded();

  await userEvent.type(
    screen.getByPlaceholderText("Search users by name or email"),
    "tom"
  );

  await waitFor(() =>
    expect(screen.queryByText("Alice")).not.toBeInTheDocument()
  );
  expect(screen.getByText("Tom")).toBeInTheDocument();
});

test("opening Add User shows the new-user modal", async () => {
  await renderLoaded();

  await userEvent.click(screen.getByRole("button", { name: "Add User" }));
  expect(screen.getByRole("heading", { name: "Add New User" })).toBeInTheDocument();
  expect(screen.getByPlaceholderText("First Name")).toBeInTheDocument();
});

test("adding an admin user sends it to the backend and reloads the list", async () => {
  usersApi.create.mockResolvedValue({ id: 3 });

  await renderLoaded();
  await userEvent.click(screen.getByRole("button", { name: "Add User" }));

  const modal = screen.getByRole("heading", { name: "Add New User" }).closest("div");
  await userEvent.type(within(modal).getByPlaceholderText("First Name"), "New");
  await userEvent.type(within(modal).getByPlaceholderText("Last Name"), "Admin");
  await userEvent.type(
    within(modal).getByPlaceholderText("Email"),
    "newadmin@gmail.com"
  );
  await userEvent.selectOptions(within(modal).getByRole("combobox"), "admin");
  await userEvent.click(within(modal).getByRole("button", { name: "Add" }));

  await waitFor(() => expect(usersApi.create).toHaveBeenCalledTimes(1));
  expect(usersApi.create).toHaveBeenCalledWith({
    firstName: "New",
    lastName: "Admin",
    email: "newadmin@gmail.com",
    role: "admin",
    subjects: [],
    gradeLevel: "",
    courseCategory: "",
  });
  await waitFor(() => expect(usersApi.list).toHaveBeenCalledTimes(2));
});

test("shows the backend's error when the list cannot be loaded", async () => {
  usersApi.list.mockRejectedValue(new Error("Administrators only."));
  render(<UsersPage />);
  expect(await screen.findByRole("alert")).toHaveTextContent("Administrators only.");
});

test("there is no password reset button (Google handles sign-in)", async () => {
  await renderLoaded();
  expect(screen.queryByRole("button", { name: "Reset Password" })).not.toBeInTheDocument();
});

test("editing a user opens the edit modal prefilled with their data", async () => {
  await renderLoaded();

  // Each row has its own Edit button; pick the one in Tom's row.
  const tomRow = screen.getByText("Tom").closest("tr");
  await userEvent.click(within(tomRow).getByRole("button", { name: "Edit" }));

  expect(screen.getByRole("heading", { name: "Edit User" })).toBeInTheDocument();
  expect(screen.getByDisplayValue("tom@gmail.com")).toBeInTheDocument();
});

test("saving an edited user sends the update to the backend", async () => {
  usersApi.update.mockResolvedValue({});
  await renderLoaded();

  const tomRow = screen.getByText("Tom").closest("tr");
  await userEvent.click(within(tomRow).getByRole("button", { name: "Edit" }));
  await userEvent.click(screen.getByRole("button", { name: "Save" }));

  await waitFor(() => expect(usersApi.update).toHaveBeenCalledTimes(1));
  expect(usersApi.update).toHaveBeenCalledWith(
    2,
    expect.objectContaining({ email: "tom@gmail.com", role: "teacher", subjects: ["Math 6AB"] })
  );
  // handleSaveUser closes the modal (setEditingUser(null)) after the await;
  // wait for that so the trailing state update flushes inside act().
  await waitFor(() =>
    expect(screen.queryByRole("heading", { name: "Edit User" })).not.toBeInTheDocument()
  );
});

test("deleting a user (after confirm) calls the backend", async () => {
  usersApi.remove.mockResolvedValue(null);
  await renderLoaded();

  const tomRow = screen.getByText("Tom").closest("tr");
  await userEvent.click(within(tomRow).getByRole("button", { name: "Delete" }));

  expect(window.confirm).toHaveBeenCalled();
  await waitFor(() => expect(usersApi.remove).toHaveBeenCalledWith(2));
});
