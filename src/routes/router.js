import { createBrowserRouter, Navigate } from "react-router-dom";
import LoginPage from "../pages/LoginPage";
import SubjectDrive from "../pages/SubjectDrive";
import UsersPage from "../pages/UsersPage";
import RequireAuth from "./RequireAuth";

const router = createBrowserRouter([
  { path: "/", element: <LoginPage /> },
  // Accounts are created on first Google sign-in, so sign-up is the login page.
  { path: "/sign-up", element: <Navigate to="/" replace /> },
  {
    path: "/subject-drive",
    element: (
      <RequireAuth>
        <SubjectDrive />
      </RequireAuth>
    ),
  },
  {
    path: "/users",
    element: (
      <RequireAuth adminOnly>
        <UsersPage />
      </RequireAuth>
    ),
  },
]);

export default router;
