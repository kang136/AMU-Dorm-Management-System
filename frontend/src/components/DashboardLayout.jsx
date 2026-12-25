
import { Link, useLocation } from "react-router-dom";
import {
  LayoutDashboard,
  Users,
  Building2,
  BedDouble,
  ClipboardList,
  Wrench,
  MessageSquare,
  Bell,
  Settings,
  LogOut,
  Menu
} from "lucide-react";
import { useState } from "react";

const icons = {
  Overview: LayoutDashboard,
  Students: Users,
  Dormitories: Building2,
  Rooms: BedDouble,
  Allocations: ClipboardList,
  Requests: MessageSquare,
  Maintenance: Wrench,
  Complaints: MessageSquare,
  Reports: ClipboardList,
  Settings: Settings
};

export default function DashboardLayout({
  role,
  title,
  subtitle,
  children,
  menuItems = []
}) {
  const location = useLocation();
  const [open, setOpen] = useState(false);

  const roleRoutes = {
    Administrator: "/admin",
    Student: "/student",
    Proctor: "/proctor",
    Maintenance: "/maintenance"
  };

  return (
    <div className="dashboard-layout">
      <aside className={`sidebar ${open ? "sidebar-open" : ""}`}>
        <Link to="/" className="dashboard-logo">
          <span className="logo-mark">D</span>
          <span>Dorm<span>Care</span></span>
        </Link>

        <div className="sidebar-profile">
          <div className="profile-avatar">
            {role.charAt(0)}
          </div>
          <div>
            <strong>{role}</strong>
            <small>Management Portal</small>
          </div>
        </div>

        <p className="menu-heading">MAIN MENU</p>

        <nav className="sidebar-menu">
          {menuItems.map((item) => {
            const Icon = icons[item] || LayoutDashboard;
            const active = item === "Overview";

            return (
              <Link
                key={item}
                to={roleRoutes[role]}
                className={`sidebar-link ${active ? "selected" : ""}`}
                onClick={() => setOpen(false)}
              >
                <Icon size={18} />
                <span>{item}</span>
              </Link>
            );
          })}
        </nav>

        <div className="sidebar-bottom">
          <Link to="/login" className="sidebar-link">
            <LogOut size={18} />
            <span>Logout</span>
          </Link>
        </div>
      </aside>

      <main className="dashboard-main">
        <header className="dashboard-header">
          <button
            className="mobile-menu"
            onClick={() => setOpen(!open)}
            aria-label="Toggle navigation"
          >
            <Menu size={22} />
          </button>

          <div>
            <h2>{title}</h2>
            <p>{subtitle}</p>
          </div>

          <div className="header-actions">
            <button className="notification-button" aria-label="Notifications">
              <Bell size={19} />
              <span></span>
            </button>
            <div className="header-user">
              <div className="small-avatar">{role.charAt(0)}</div>
              <div>
                <strong>{role}</strong>
                <small>Active account</small>
              </div>
            </div>
          </div>
        </header>

        <div className="dashboard-content">
          {children}
        </div>
      </main>
    </div>
  );
}
