import logo from "../assets/img/logo.png";
import backgroundLogo from "../assets/img/background-logo.png";
import { useCallback, useState } from "react";
import { useNavigate } from "react-router-dom";
import { signInWithGoogle, signOut } from "../api/client";
import GoogleSignInButton from "../components/GoogleSignInButton";

function LoginPage() {
  const [errorMessage, setErrorMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const navigate = useNavigate();

  // Google hands us an ID token; the backend verifies it and returns a session.
  const onCredential = async (credential) => {
    setErrorMessage("");
    setBusy(true);
    try {
      const user = await signInWithGoogle(credential);
      if (user.role !== "admin" && user.subjects.length === 0) {
        signOut();
        setErrorMessage(
          "You're signed up, but no subjects are assigned to you yet. Ask an administrator to add them, then sign in again."
        );
        return;
      }
      navigate("/subject-drive");
    } catch (error) {
      setErrorMessage(error.message || "Sign-in failed. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  const onButtonError = useCallback((message) => setErrorMessage(message), []);

  return (
      <>
      <div
        style={{
          display: "flex",
          justifyContent: "center",
          alignItems: "center",
          height: "100vh",
          backgroundImage: `url('${backgroundLogo}')`,
          backgroundRepeat: "no-repeat",
          backgroundPosition: "center",
        }}
      >
        <img
          src={logo}
          alt="logo"
          style={{
            position: "absolute",
            top: 40,
            left: 34,
          }}
        ></img>
        <div
          style={{
            display: "flex",
            width: "882px",
            padding: "94px 45px 23px 45px",
            borderRadius: "30px",
            border: "1px solid",
            borderColor: "#000",
            position: "relative",
            gap: "56px",
            backgroundColor: "#fff",
          }}
        >
          <div
            style={{
              width: "308px",
            }}
          >
            <img
              style={{ width: "139px", marginBottom: "21px" }}
              src={logo}
              alt="logo"
            ></img>
            <div
              style={{
                fontSize: "30px",
                marginBottom: "21px",
                fontWeight: "600",
              }}
            >
              Login
            </div>
              <div style={{ color: "#666", marginTop: "10px"}}>
                Sign in with your Google<br/>
                account. First time here? Sign<br/>
                in, then ask an administrator<br/>
                to assign your subjects.
              </div>
          </div>
          <div>
            
            <div
              style={{
                width: "428px",
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                gap: "16px",
                paddingTop: "60px",
              }}
            >
              <GoogleSignInButton onCredential={onCredential} onError={onButtonError} />
              {busy && <div style={{ color: "#666", fontSize: "13px" }}>Signing in…</div>}
              {errorMessage && (
                <div role="alert" style={{ color: "#d93025", fontSize: "13px", fontWeight: "500", textAlign: "center" }}>
                  {errorMessage}
                </div>
              )}
            </div>



          </div>
        </div>
      </div>
    </>
  );
}

export default LoginPage;
