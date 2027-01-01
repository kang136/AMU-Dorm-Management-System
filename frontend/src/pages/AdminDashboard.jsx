import RoleDashboard from "../components/RoleDashboard";

export default function AdminDashboard() {
  return <RoleDashboard role="Administrator" roleKey="admin" subtitle="Manage university dormitory operations." menuItems={["Overview", "Students", "Dormitory Management", "Staff Management", "Reports", "Settings"]} />;
}
