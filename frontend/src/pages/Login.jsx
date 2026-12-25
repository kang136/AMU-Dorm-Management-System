
import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  LockKeyhole,
  Mail,
  Eye,
  EyeOff,
  Building2,
  ArrowLeft
} from "lucide-react";

function Login() {
  const [role, setRole] = useState("student");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");

  const navigate = useNavigate();

  function handleSubmit(event) {
    event.preventDefault();

    if (!email.trim() || !password.trim()) {
      setError("Please enter your email and password.");
      return;
    }

    // Temporary demonstration navigation.
    // Real authentication will be handled by FastAPI.
    const destinations = {
      administrator: "/admin",
      student: "/student",
      proctor: "/proctor",
      maintenance: "/maintenance"
    };

    navigate(destinations[role]);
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
            <label htmlFor="role">Select your role</label>
            <select
              id="role"
              value={role}
              onChange={(e) => setRole(e.target.value)}
            >
              <option value="student">Student</option>
              <option value="administrator">Administrator</option>
              <option value="proctor">Proctor</option>
              <option value="maintenance">Maintenance Staff</option>
            </select>

            <label htmlFor="email">Email address</label>
            <div className="login-input">
              <Mail size={18} />
              <input
                id="email"
                type="email"
                placeholder="Enter your email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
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

            <button type="submit" className="login-submit">
              Sign In <span>→</span>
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
