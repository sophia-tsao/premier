import { useEffect, useRef } from "react";

// Renders Google's "Sign in with Google" button (Google Identity Services) and
// calls onCredential with the ID token, which the backend then verifies.
//
// REACT_APP_GOOGLE_CLIENT_ID must be the OAuth Web client ID, and the site's
// URL must be listed under "Authorized JavaScript origins" for that client.
const CLIENT_ID = process.env.REACT_APP_GOOGLE_CLIENT_ID;
const SCRIPT_SRC = "https://accounts.google.com/gsi/client";

let scriptPromise;
const loadGoogleScript = () => {
  if (window.google?.accounts?.id) return Promise.resolve();
  if (!scriptPromise) {
    scriptPromise = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = SCRIPT_SRC;
      script.async = true;
      script.onload = resolve;
      script.onerror = () => {
        scriptPromise = undefined;
        reject(new Error("Could not load Google Sign-In."));
      };
      document.head.appendChild(script);
    });
  }
  return scriptPromise;
};

function GoogleSignInButton({ onCredential, onError }) {
  const containerRef = useRef(null);
  const callbackRef = useRef(onCredential);
  callbackRef.current = onCredential;

  useEffect(() => {
    if (!CLIENT_ID) return;
    let cancelled = false;
    loadGoogleScript()
      .then(() => {
        if (cancelled || !containerRef.current) return;
        window.google.accounts.id.initialize({
          client_id: CLIENT_ID,
          callback: (response) => callbackRef.current(response.credential),
        });
        window.google.accounts.id.renderButton(containerRef.current, {
          theme: "outline",
          size: "large",
          shape: "pill",
          text: "signin_with",
          width: 300,
        });
      })
      .catch((err) => onError && onError(err.message));
    return () => {
      cancelled = true;
    };
  }, [onError]);

  if (!CLIENT_ID) {
    return (
      <p role="alert" style={{ color: "#d93025", fontSize: "13px" }}>
        Google Sign-In is not configured (REACT_APP_GOOGLE_CLIENT_ID is missing).
      </p>
    );
  }
  return <div ref={containerRef} data-testid="google-signin-button" />;
}

export default GoogleSignInButton;
