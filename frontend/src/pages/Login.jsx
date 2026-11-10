import { useState } from "react";
import axios from "axios";
import "./Login.css";

function UserIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path
        d="M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm7 8a7 7 0 0 0-14 0v1h14v-1Z"
        fill="currentColor"
      />
    </svg>
  );
}

function LockIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path
        d="M7 10V7a5 5 0 0 1 10 0v3h1.2a1.8 1.8 0 0 1 1.8 1.8v8.4a1.8 1.8 0 0 1-1.8 1.8H5.8A1.8 1.8 0 0 1 4 20.2v-8.4A1.8 1.8 0 0 1 5.8 10H7Zm2 0h6V7a3 3 0 0 0-6 0v3Zm3 4a1.5 1.5 0 0 0-.8 2.77V19h1.6v-2.23A1.5 1.5 0 0 0 12 14Z"
        fill="currentColor"
      />
    </svg>
  );
}

function EyeIcon({ visible }) {
  return visible ? (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M2.5 12s3.3-6.5 9.5-6.5 9.5 6.5 9.5 6.5-3.3 6.5-9.5 6.5S2.5 12 2.5 12Z"
        stroke="currentColor"
        strokeWidth="1.8"
      />
      <circle
        cx="12"
        cy="12"
        r="3"
        stroke="currentColor"
        strokeWidth="1.8"
      />
    </svg>
  ) : (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="m3 3 18 18M10.6 10.6a2 2 0 0 0 2.8 2.8M9.9 5.8A10.6 10.6 0 0 1 12 5.5c6.2 0 9.5 6.5 9.5 6.5a17 17 0 0 1-3.1 4.1M6.2 6.2C3.8 8 2.5 12 2.5 12s3.3 6.5 9.5 6.5c1.1 0 2.1-.2 3-.5"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function Login({ onLogin, onForgotPassword }) {
  const [username, setUsername] = useState(() => {
    try {
      return localStorage.getItem("remembered_username") || "";
    } catch {
      return "";
    }
  });

  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  const [rememberMe, setRememberMe] = useState(() => {
    try {
      return Boolean(localStorage.getItem("remembered_username"));
    } catch {
      return false;
    }
  });

  const [message, setMessage] = useState("");
  const [messageType, setMessageType] = useState("error");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleLogin = async (event) => {
    event.preventDefault();

    setMessage("");
    setIsSubmitting(true);

    try {
      const formData = new URLSearchParams();

      formData.append("username", username.trim());
      formData.append("password", password);

      const response = await axios.post(
        "http://127.0.0.1:8000/auth/login",
        formData,
        {
          headers: {
            "Content-Type": "application/x-www-form-urlencoded",
          },
        }
      );

      localStorage.setItem("access_token", response.data.access_token);
      localStorage.setItem("role", response.data.role);
      localStorage.setItem("user_id", response.data.user_id);
      localStorage.setItem("username", response.data.username);
      localStorage.setItem("name", response.data.name);

      localStorage.setItem(
        "professional_role_id",
        response.data.professional_role_id || ""
      );

      localStorage.setItem(
        "professional_role",
        response.data.professional_role || ""
      );

      if (rememberMe) {
        localStorage.setItem("remembered_username", username.trim());
      } else {
        localStorage.removeItem("remembered_username");
      }

      onLogin(response.data.role);
    } catch (error) {
      console.error("Login failed:", error);

      const detail = error.response?.data?.detail;

      if (Array.isArray(detail)) {
        setMessage(detail.map((item) => item.msg).join(", "));
      } else if (detail) {
        setMessage(detail);
      } else {
        setMessage("Unable to connect to the server. Please try again.");
      }

      setMessageType("error");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleForgotPassword = () => {
    if (typeof onForgotPassword === "function") {
      onForgotPassword(username.trim());
      return;
    }

    setMessage(
      "Email-based password recovery is not connected yet. It will be enabled when the reset-email feature is implemented."
    );

    setMessageType("notice");
  };

  return (
    <main className="login-page">
      <div className="login-page-glow" aria-hidden="true" />

      <header className="login-header">
        <div className="login-brand" aria-label="Ressolve">
          Ressolve<span>.</span>
        </div>

        <nav className="login-navigation" aria-label="Main navigation">
          <span className="login-navigation-active">LOG IN</span>
        </nav>
      </header>

      <section className="login-card" aria-label="Ressolve sign in">
        <div className="login-visual" aria-label="Ressolve building">
          <div className="login-visual-shade" />

          <div className="login-visual-caption">
            <span className="login-caption-line" />
            <p>SIMPLIFYING SUPPORT. EMPOWERING PEOPLE.</p>
          </div>
        </div>

        <div className="login-form-panel">
          <div className="login-form-content">
            <div className="login-form-heading">
              <span className="login-eyebrow">WELCOME BACK</span>
              <h1 className="login-title">
                Log in<span>.</span>
              </h1>
              <p className="login-subtitle">
                Sign in to continue to your workspace.
              </p>
            </div>

            <form onSubmit={handleLogin} className="login-form">
              <div className="login-input-group">
                <label htmlFor="login-username">USERNAME OR EMAIL</label>

                <div className="login-input-row">
                  <span className="login-field-icon">
                    <UserIcon />
                  </span>

                  <input
                    id="login-username"
                    type="text"
                    placeholder="Enter your username or email"
                    aria-label="Username or email"
                    value={username}
                    onChange={(event) => setUsername(event.target.value)}
                    autoComplete="username"
                    required
                  />
                </div>
              </div>

              <div className="login-input-group">
                <label htmlFor="login-password">PASSWORD</label>

                <div className="login-input-row">
                  <span className="login-field-icon">
                    <LockIcon />
                  </span>

                  <input
                    id="login-password"
                    type={showPassword ? "text" : "password"}
                    placeholder="Enter your password"
                    aria-label="Password"
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    autoComplete="current-password"
                    required
                  />

                  <button
                    type="button"
                    className="login-password-toggle"
                    onClick={() =>
                      setShowPassword((current) => !current)
                    }
                    aria-label={
                      showPassword ? "Hide password" : "Show password"
                    }
                    title={showPassword ? "Hide password" : "Show password"}
                  >
                    <EyeIcon visible={showPassword} />
                  </button>
                </div>
              </div>

              <div className="login-options">
                <label className="login-remember">
                  <input
                    type="checkbox"
                    checked={rememberMe}
                    onChange={(event) =>
                      setRememberMe(event.target.checked)
                    }
                  />
                  <span>Remember me</span>
                </label>

                <button
                  type="button"
                  className="login-forgot-link"
                  onClick={handleForgotPassword}
                >
                  Forgot password?
                </button>
              </div>

              {message && (
                <div
                  className={`login-feedback ${messageType}`}
                  role="alert"
                  aria-live="polite"
                >
                  {message}
                </div>
              )}

              <button
                type="submit"
                className="login-submit"
                disabled={isSubmitting}
              >
                {isSubmitting ? (
                  <>
                    <span className="login-spinner" />
                    Signing in...
                  </>
                ) : (
                  <>
                    Log in
                    <span className="login-submit-arrow">→</span>
                  </>
                )}
              </button>

              <div className="login-security-note">
                <span className="login-security-dot" />
                Secure access to your Ressolve workspace
              </div>
            </form>
          </div>
        </div>
      </section>

      <footer className="login-footer">
        <span>RESSOLVE</span>
        <span>SUPPORT MANAGEMENT SYSTEM</span>
      </footer>
    </main>
  );
}

export default Login;