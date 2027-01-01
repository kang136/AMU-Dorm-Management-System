
import { useEffect, useState } from "react";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";

import Home from "./pages/Home";
import Login from "./pages/Login";
import AdminDashboard from "./pages/AdminDashboard";
import StudentDashboard from "./pages/StudentDashboard";
import ProctorDashboard from "./pages/ProctorDashboard";
import MaintenanceDashboard from "./pages/MaintenanceDashboard";
import { apiRequest } from "./lib/api";

import "./App.css";

const roleDestinations = {
  administrator: "/admin",
  student: "/student",
  proctor: "/proctor",
  maintenance: "/maintenance"
};

function ProtectedDashboard({ role, children }) {
  const [session, setSession] = useState({ loading: true, user: null });
  useEffect(() => {
    let active = true;
    apiRequest("/auth/me")
      .then((result) => { if (active) setSession({ loading: false, user: result.user }); })
      .catch(() => { if (active) setSession({ loading: false, user: null }); });
    return () => { active = false; };
  }, []);
  if (session.loading) return <div className="auth-loading">Checking your account…</div>;
  if (!session.user) return <Navigate to="/login" replace />;
  if (session.user.role !== role) return <Navigate to={roleDestinations[session.user.role] || "/login"} replace />;
  return children;
}

function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/login" element={<Login />} />

        <Route path="/admin/*" element={<ProtectedDashboard role="administrator"><AdminDashboard /></ProtectedDashboard>} />
        <Route path="/student/*" element={<ProtectedDashboard role="student"><StudentDashboard /></ProtectedDashboard>} />
        <Route path="/proctor/*" element={<ProtectedDashboard role="proctor"><ProctorDashboard /></ProtectedDashboard>} />
        <Route path="/maintenance/*" element={<ProtectedDashboard role="maintenance"><MaintenanceDashboard /></ProtectedDashboard>} />

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;
