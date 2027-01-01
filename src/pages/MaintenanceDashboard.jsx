import RoleDashboard from "../components/RoleDashboard";

export default function MaintenanceDashboard() {
  return <RoleDashboard role="Maintenance" roleKey="maintenance" subtitle="Manage Report Issues verified by your Proctor." menuItems={["Overview", "Complaints", "Reports", "Settings"]} />;
}
