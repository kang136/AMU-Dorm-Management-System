
import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { apiRequest } from "../lib/api";
import {
  LockKeyhole,
  Mail,
  Eye,
  EyeOff,
  Building2,
  ArrowLeft
} from "lucide-react";

function Login() {
  const [role, setRole] = useState("auto");
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [isLoading, setIsLoading] = useState(false);

  const navigate = useNavigate();

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");

    if (!identifier.trim() || !password) {
      setError(role === "student" ? "Please enter your Student ID and password." : "Please enter your account identifier and password.");
      return;
    }

    const destinations = {
      administrator: "/admin",
      student: "/student",
      proctor: "/proctor",
      maintenance: "/maintenance"
    };

    setIsLoading(true);
    try {
      const result = await apiRequest("/auth/login", { method: "POST", body: { identifier, password } });
      navigate(destinations[result.user.role]);
    } catch (loginError) {
      setError(loginError.message);
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <div className="login-page">
      <div className="login-decoration"></div>

      <div className="login-top">
        <Link to="/" className="brand login-brand">
          <span className="brand-icon">D</span>
          Dorm<span>Care</span>
        </Link>
        <Link to="/" className="back-home">
          <ArrowLeft size={16} /> Back to Home
        </Link>
      </div>

      <div className="login-container">
        <div className="login-information">
          <span className="login-label">UNIVERSITY ACCOMMODATION</span>
          <h1>Welcome Back to Your Campus Portal.</h1>
          <p>
            Access your dormitory management portal and
            stay connected with your accommodation services.
          </p>

          <div className="login-benefit">
            <Building2 />
            <div>
              <strong>One Centralized Platform</strong>
              <span>Accommodation information in one place.</span>
            </div>
          </div>

          <div className="login-benefit">
            <LockKeyhole />
            <div>
              <strong>Role-Based Access</strong>
              <span>Dedicated portals for different users.</span>
            </div>
          </div>
        </div>

        <div className="login-card">
          <div className="login-card-heading">
            <span>ACCOUNT ACCESS</span>
            <h2>Sign In</h2>
            <p>Enter your account details to continue.</p>
          </div>

          <form onSubmit={handleSubmit}>
            <label htmlFor="role">Account type (optional)</label>
            <select
              id="role"
              value={role}
              onChange={(e) => setRole(e.target.value)}
            >
              <option value="auto">Detect automatically</option>
              <option value="student">Student</option>
              <option value="administrator">Administrator</option>
              <option value="proctor">Proctor</option>
              <option value="maintenance">Maintenance Staff</option>
            </select>

            <label htmlFor="identifier">{role === "student" ? "Student ID" : role === "auto" ? "Student ID, username or email" : "Username or email"}</label>
            <div className="login-input">
              <Mail size={18} />
              <input
                id="identifier"
                type="text"
                autoComplete="username"
                placeholder={role === "student" ? "NSR/0001/19" : role === "auto" ? "Enter your account identifier" : "Enter your username or email"}
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
              />
            </div>

            <label htmlFor="password">Password</label>
            <div className="login-input">
              <LockKeyhole size={18} />
              <input
                id="password"
                type={showPassword ? "text" : "password"}
                placeholder="Enter your password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
              <button
                type="button"
                className="password-toggle"
                onClick={() => setShowPassword(!showPassword)}
                aria-label="Toggle password visibility"
              >
                {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>

            {error && <p className="login-error">{error}</p>}

            <button type="submit" className="login-submit" disabled={isLoading}>
              {isLoading ? "Signing in..." : "Sign In"} <span>→</span>
            </button>
          </form>

          <p className="login-help">
            Need help accessing your account? Contact your university administrator.
          </p>
        </div>
      </div>
    </div>
  );
}

export default Login;
