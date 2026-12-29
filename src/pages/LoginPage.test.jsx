// Integration tests for LoginPage. The Google button and the API client are
// mocked: the fake button exposes a "Fake Google sign-in" control that hands
// LoginPage a credential, as Google's real button would.
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import LoginPage from "./LoginPage";
import { signInWithGoogle, signOut } from "../api/client";

const mockNavigate = jest.fn();

jest.mock("react-router-dom", () => ({
  useNavigate: () => mockNavigate,
}));

jest.mock("../api/client", () => ({
  signInWithGoogle: jest.fn(),
  signOut: jest.fn(),
}));

jest.mock("../components/GoogleSignInButton", () => ({ onCredential }) => (
  <button onClick={() => onCredential("fake-google-credential")}>Fake Google sign-in</button>
));

beforeEach(() => {
  jest.clearAllMocks();
});

test("renders the login panel with Google sign-in and no password field", () => {
  render(<LoginPage />);
  expect(screen.getByText("Login", { selector: "div" })).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Fake Google sign-in" })).toBeInTheDocument();
  expect(screen.queryByPlaceholderText("Enter your password")).not.toBeInTheDocument();
});

test("sends the Google credential to the backend and navigates on success", async () => {
  signInWithGoogle.mockResolvedValue({ role: "teacher", subjects: ["Biology"] });
  render(<LoginPage />);

  await userEvent.click(screen.getByRole("button", { name: "Fake Google sign-in" }));

  expect(signInWithGoogle).toHaveBeenCalledWith("fake-google-credential");
  await waitFor(() => expect(mockNavigate).toHaveBeenCalledWith("/subject-drive"));
});

test("admins go straight in even without subjects", async () => {
  signInWithGoogle.mockResolvedValue({ role: "admin", subjects: [] });
  render(<LoginPage />);
  await userEvent.click(screen.getByRole("button", { name: "Fake Google sign-in" }));
  await waitFor(() => expect(mockNavigate).toHaveBeenCalledWith("/subject-drive"));
});

test("teachers without subjects are told to ask an admin and signed out", async () => {
  signInWithGoogle.mockResolvedValue({ role: "teacher", subjects: [] });
  render(<LoginPage />);

  await userEvent.click(screen.getByRole("button", { name: "Fake Google sign-in" }));

  expect(await screen.findByRole("alert")).toHaveTextContent(/no subjects are assigned/);
  expect(signOut).toHaveBeenCalled();
  expect(mockNavigate).not.toHaveBeenCalled();
});

test("shows the backend's error when sign-in is refused", async () => {
  signInWithGoogle.mockRejectedValue(new Error("Google sign-in could not be verified."));
  render(<LoginPage />);

  await userEvent.click(screen.getByRole("button", { name: "Fake Google sign-in" }));

  expect(await screen.findByRole("alert")).toHaveTextContent("Google sign-in could not be verified.");
  expect(mockNavigate).not.toHaveBeenCalled();
});
