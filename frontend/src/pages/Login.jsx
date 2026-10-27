import { useState } from "react";
import axios from "axios";

function Login({ onLogin }) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [message, setMessage] = useState("");

  const handleLogin = async (e) => {
    e.preventDefault();
    setMessage("");

    try {
      const formData = new URLSearchParams();

      formData.append("username", username);
      formData.append("password", password);

      const response = await axios.post(
        "http://127.0.0.1:8000/auth/login",
        formData,
        {
          headers: {
            "Content-Type":
              "application/x-www-form-urlencoded",
          },
        }
      );

      localStorage.setItem(
        "access_token",
        response.data.access_token
      );

      localStorage.setItem(
        "role",
        response.data.role
      );

      localStorage.setItem(
        "user_id",
        response.data.user_id
      );

      localStorage.setItem(
        "username",
        response.data.username
      );

      localStorage.setItem(
        "name",
        response.data.name
      );

      localStorage.setItem(
  "professional_role_id",
  response.data.professional_role_id || ""
);

localStorage.setItem(
  "professional_role",
  response.data.professional_role || ""
);

      onLogin(response.data.role);

    } catch (error) {
      console.error(error);

      if (error.response) {
        const detail =
          error.response.data?.detail;

        if (Array.isArray(detail)) {
          setMessage(
            detail
              .map((item) => item.msg)
              .join(", ")
          );
        } else {
          setMessage(
            detail ||
              "Invalid username or password"
          );
        }
      } else {
        setMessage(
          "Unable to connect to the server."
        );
      }
    }
  };

  return (
    <div className="login-page">
      <div className="login-card">

        <h1>Ressolve</h1>

        <p className="subtitle">
          Support Ticket Management System
        </p>

        <form onSubmit={handleLogin}>

          {/* Username */}

          <label>Username</label>

          <input
            type="text"
            placeholder="Enter your username"
            value={username}
            onChange={(e) =>
              setUsername(e.target.value)
            }
            required
          />

          {/* Password */}

          <label>Password</label>

          <div className="password-wrapper">

            <input
              type={
                showPassword
                  ? "text"
                  : "password"
              }
              placeholder="Enter your password"
              value={password}
              onChange={(e) =>
                setPassword(e.target.value)
              }
              required
            />

            <button
              type="button"
              className="password-toggle"
              onClick={() =>
                setShowPassword(!showPassword)
              }
              title={
                showPassword
                  ? "Hide password"
                  : "Show password"
              }
              aria-label={
                showPassword
                  ? "Hide password"
                  : "Show password"
              }
            >
              {showPassword ? (
                /* Eye with slash */
                <svg
                  viewBox="0 0 24 24"
                  className="password-eye"
                  fill="none"
                  xmlns="http://www.w3.org/2000/svg"
                >
                  <path
                    d="M3 3L21 21"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                  />

                  <path
                    d="M10.6 10.6C10.25 10.95 10.05 11.43 10.05 12C10.05 13.08 10.92 13.95 12 13.95C12.57 13.95 13.05 13.75 13.4 13.4"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                  />

                  <path
                    d="M9.88 4.24C10.57 4.08 11.28 4 12 4C17.5 4 21 12 21 12C20.32 13.55 19.3 15.03 18 16.2"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />

                  <path
                    d="M6.61 6.61C4.87 8.03 3.7 10.05 3 12C3 12 6.5 20 12 20C13.55 20 15.03 19.68 16.35 19.12"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              ) : (
                /* Normal eye */
                <svg
                  viewBox="0 0 24 24"
                  className="password-eye"
                  fill="none"
                  xmlns="http://www.w3.org/2000/svg"
                >
                  <path
                    d="M2.5 12C2.5 12 6 5 12 5C18 5 21.5 12 21.5 12C21.5 12 18 19 12 19C6 19 2.5 12 2.5 12Z"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />

                  <circle
                    cx="12"
                    cy="12"
                    r="3"
                    stroke="currentColor"
                    strokeWidth="2"
                  />
                </svg>
              )}
            </button>

          </div>

          {/* Login */}

          <button type="submit">
            Login
          </button>

        </form>

        {/* Error Message */}

        {message && (
          <p className="message">
            {message}
          </p>
        )}

        {/* Register */}

        <p className="register-text">
          Don't have an account?{" "}
          <span>Register</span>
        </p>

      </div>
    </div>
  );
}

export default Login;