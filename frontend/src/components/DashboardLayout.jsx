import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  LayoutDashboard, Users, Building2, BedDouble, ClipboardList, Wrench,
  MessageSquare, Bell, Settings, LogOut, Menu, FileBarChart2, AlertTriangle
} from "lucide-react";
import { apiBlob, apiEnabled, apiRequest } from "../lib/api";

const icons = {
  Overview: LayoutDashboard,
  Students: Users,
  Dormitories: Building2,
  Rooms: BedDouble,
  Allocations: ClipboardList,
  Requests: MessageSquare,
  Maintenance: Wrench,
  Complaints: MessageSquare,
  Reports: FileBarChart2,
  Settings
};

function routeSlug(page) {
  if (page === "Complaints") return "report-issue";
  return page.toLowerCase().replaceAll(" ", "-");
}

export default function DashboardLayout({
  role,
  title,
  subtitle,
  children,
  menuItems = [],
  basePath = "/",
  activePage = "Overview"
}) {
  const [open, setOpen] = useState(false);
  const [showNotifications, setShowNotifications] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [notificationError, setNotificationError] = useState("");
  const [currentUser, setCurrentUser] = useState(null);
  const [profilePhoto, setProfilePhoto] = useState("");
  const navigate = useNavigate();
  const unreadCount = notifications.filter((item) => !item.read).length;

  useEffect(() => {
    apiRequest("/auth/me").then((result) => setCurrentUser(result.user)).catch(() => {});
    apiRequest("/dashboard/notifications").then((result) => setNotifications(result.notifications)).catch(() => {});
  }, []);

  useEffect(() => {
    let active = true;
    let photoUrl = "";
    async function loadPhoto() {
      try {
        const blob = await apiBlob("/dashboard/profile/photo");
        const nextUrl = URL.createObjectURL(blob);
        if (!active) { URL.revokeObjectURL(nextUrl); return; }
        if (photoUrl) URL.revokeObjectURL(photoUrl);
        photoUrl = nextUrl;
        setProfilePhoto(nextUrl);
      } catch {
        if (active) {
          if (photoUrl) URL.revokeObjectURL(photoUrl);
          photoUrl = "";
          setProfilePhoto("");
        }
      }
    }
    loadPhoto();
    window.addEventListener("profile-photo-changed", loadPhoto);
    return () => {
      active = false;
      window.removeEventListener("profile-photo-changed", loadPhoto);
      if (photoUrl) URL.revokeObjectURL(photoUrl);
    };
  }, []);

  async function toggleNotifications() {
    const nextOpen = !showNotifications;
    setShowNotifications(nextOpen);
    if (!nextOpen || !apiEnabled) return;
    try {
      const result = await apiRequest("/dashboard/notifications");
      setNotifications(result.notifications);
      setNotificationError("");
      if (result.notifications.some((item) => !item.read)) {
        await apiRequest("/dashboard/notifications/read", { method: "POST" });
        setNotifications(result.notifications.map((item) => ({ ...item, read: true })));
      }
    } catch (error) {
      setNotificationError(error.message);
    }
  }

  async function logout() {
    if (apiEnabled) {
      try { await apiRequest("/auth/logout", { method: "POST" }); } catch { /* the session may already be closed */ }
    }
    navigate("/login", { replace: true });
  }

  return (
    <div className="dashboard-layout">
      <aside className={`sidebar ${open ? "sidebar-open" : ""}`}>
        <Link to={basePath} className="dashboard-logo">
          <span className="logo-mark">D</span>
          <span>Dorm<span>Care</span></span>
        </Link>

        <div className="sidebar-profile">
          <div className="profile-avatar">{profilePhoto ? <img src={profilePhoto} alt="" /> : (currentUser?.displayName || role).charAt(0)}</div>
          <div><strong>{currentUser?.displayName || role}</strong><small>{currentUser?.staffIdentity || currentUser?.studentNumber || "Management Portal"}</small></div>
        </div>

        <p className="menu-heading">MAIN MENU</p>
        <nav className="sidebar-menu">
          {menuItems.map((item) => {
            const isIssuePage = item === "Complaints";
            const Icon = isIssuePage ? AlertTriangle : icons[item] || LayoutDashboard;
            const label = isIssuePage ? "Report Issue" : item;
            const active = item === activePage;
            const destination = item === "Overview" ? basePath : `${basePath}/${routeSlug(item)}`;
            return (
              <Link
                key={item}
                to={destination}
                className={`sidebar-link ${active ? "selected" : ""}`}
                onClick={() => setOpen(false)}
                aria-current={active ? "page" : undefined}
              >
                <Icon size={18} />
                <span>{label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="sidebar-bottom">
          <button type="button" className="sidebar-link logout-link" onClick={logout}><LogOut size={18} /><span>Logout</span></button>
        </div>
      </aside>

      <main className="dashboard-main">
        <header className="dashboard-header">
          <button className="mobile-menu" onClick={() => setOpen(!open)} aria-label="Toggle navigation" aria-expanded={open}>
            <Menu size={22} />
          </button>
          <div><h2>{title}</h2><p>{subtitle}</p></div>
          <div className="header-actions">
            <div className="notification-wrap">
              <button className="notification-button" aria-label="Notifications" aria-expanded={showNotifications} onClick={toggleNotifications}>
                <Bell size={19} />{unreadCount > 0 && <span className="notification-dot"></span>}
              </button>
              {showNotifications && <div className="notification-popover">
                <strong>Notifications</strong>
                {notificationError && <p role="alert">{notificationError}</p>}
                {!notificationError && notifications.length === 0 && <p>No notifications yet.</p>}
                {notifications.map((item) => <p className="notification-item" key={item.id}>{item.message}<small>{new Date(item.createdAt).toLocaleString()}</small></p>)}
              </div>}
            </div>
            <div className="header-user">
              <div className="small-avatar">{profilePhoto ? <img src={profilePhoto} alt="" /> : (currentUser?.displayName || role).charAt(0)}</div>
              <div><strong>{currentUser?.displayName || role}</strong><small>{currentUser?.staffIdentity || currentUser?.studentNumber || role}</small></div>
            </div>
          </div>
        </header>
        <div className="dashboard-content">{children}</div>
      </main>
    </div>
  );
}
