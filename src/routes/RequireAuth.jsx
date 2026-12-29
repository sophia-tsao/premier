import { createContext, useContext, useEffect, useState } from "react";
import { Navigate } from "react-router-dom";
import { getMe, getToken } from "../api/client";

// The signed-in user's info from GET /api/me:
// { user, subjects: [{ name, driveUrl }], masterDriveUrl }
export const MeContext = createContext(null);
export const useMe = () => useContext(MeContext);

// Asks the backend who the current user is before rendering the page.
//   - not signed in (or session expired)  -> login page
//   - adminOnly and not an admin          -> subject page
// This only decides what to show. The backend independently refuses every
// request the user isn't allowed to make.
function RequireAuth({ adminOnly = false, children }) {
  const [state, setState] = useState({ status: getToken() ? "loading" : "signed-out" });

  useEffect(() => {
    if (!getToken()) return;
    let cancelled = false;
    getMe()
      .then((me) => !cancelled && setState({ status: "ready", me }))
      .catch((err) => {
        if (cancelled) return;
        setState(
          err.status === 401 ? { status: "signed-out" } : { status: "error", message: err.message }
        );
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (state.status === "signed-out") return <Navigate to="/" replace />;
  if (state.status === "loading") return <p style={{ padding: 20 }}>Loading…</p>;
  if (state.status === "error") {
    return (
      <p role="alert" style={{ padding: 20, color: "#d93025" }}>
        {state.message}
      </p>
    );
  }
  if (adminOnly && state.me.user.role !== "admin") return <Navigate to="/subject-drive" replace />;

  return <MeContext.Provider value={state.me}>{children}</MeContext.Provider>;
}

export default RequireAuth;
