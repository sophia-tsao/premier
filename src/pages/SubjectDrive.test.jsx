// Integration tests for SubjectDrive. The page reads the signed-in user's data
// (from GET /api/me) through MeContext; we provide it directly here.
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import SubjectDrive from "./SubjectDrive";
import { MeContext } from "../routes/RequireAuth";
import { signOut } from "../api/client";

const mockNavigate = jest.fn();

jest.mock("react-router-dom", () => ({
  useNavigate: () => mockNavigate,
}));

jest.mock("../api/client", () => ({
  signOut: jest.fn(),
}));

const TEACHER = {
  user: { id: 2, role: "teacher", email: "t@gmail.com" },
  subjects: [
    { name: "Math 6AB", driveUrl: "https://drive.example/math" },
    { name: "Spanish 6", driveUrl: "https://drive.example/spanish" },
  ],
  masterDriveUrl: null,
};

const ADMIN = {
  user: { id: 1, role: "admin", email: "a@gmail.com" },
  subjects: [],
  masterDriveUrl: "https://drive.example/master",
};

const renderAs = (me) =>
  render(
    <MeContext.Provider value={me}>
      <SubjectDrive />
    </MeContext.Provider>
  );

beforeEach(() => {
  jest.clearAllMocks();
  window.alert = jest.fn();
  window.open = jest.fn();
});

describe("teacher", () => {
  test("shows the subject picker with the subjects from the backend", () => {
    renderAs(TEACHER);
    expect(screen.getByText("Select Your Subject")).toBeInTheDocument();
    const options = within(screen.getByRole("combobox")).getAllByRole("option");
    expect(options.map((o) => o.textContent)).toEqual(["Math 6AB", "Spanish 6"]);
  });

  test("opens the Drive link for the selected subject", async () => {
    renderAs(TEACHER);
    await userEvent.click(screen.getByRole("button", { name: /Access Math 6AB Curriculum/ }));
    expect(window.open).toHaveBeenCalledWith("https://drive.example/math", "_blank", "noopener");
  });

  test("switching the dropdown opens the matching Drive link", async () => {
    renderAs(TEACHER);
    await userEvent.selectOptions(screen.getByRole("combobox"), "Spanish 6");
    await userEvent.click(screen.getByRole("button", { name: /Access Spanish 6 Curriculum/ }));
    expect(window.open).toHaveBeenCalledWith("https://drive.example/spanish", "_blank", "noopener");
  });

  test("does not render the admin gear menu for teachers", () => {
    const { container } = renderAs(TEACHER);
    expect(container.querySelector("svg")).toBeNull();
    expect(screen.queryByText("Admin")).not.toBeInTheDocument();
  });

  test("a teacher with no subjects sees an empty picker", async () => {
    renderAs({ ...TEACHER, subjects: [] });
    expect(within(screen.getByRole("combobox")).queryAllByRole("option")).toHaveLength(0);
    await userEvent.click(screen.getByRole("button", { name: /Access/ }));
    expect(window.alert).toHaveBeenCalledWith("Please select a subject");
    expect(window.open).not.toHaveBeenCalled();
  });
});

describe("admin", () => {
  test("shows the master folder button, not a subject dropdown", async () => {
    renderAs(ADMIN);
    expect(screen.queryByRole("combobox")).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: /Access Curriculum/ }));
    expect(window.open).toHaveBeenCalledWith("https://drive.example/master", "_blank", "noopener");
  });

  test("clicking the gear reveals the Admin link that opens /users", async () => {
    const { container } = renderAs(ADMIN);
    expect(screen.queryByText("Admin")).not.toBeInTheDocument();
    await userEvent.click(container.querySelector("svg"));
    await userEvent.click(screen.getByText("Admin"));
    expect(mockNavigate).toHaveBeenCalledWith("/users");
  });
});

test("sign out clears the session and returns to login", async () => {
  renderAs(TEACHER);
  await userEvent.click(screen.getByRole("button", { name: "Sign out" }));
  expect(signOut).toHaveBeenCalled();
  expect(mockNavigate).toHaveBeenCalledWith("/");
});
