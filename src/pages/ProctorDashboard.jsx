import RoleDashboard from "../components/RoleDashboard";

export default function ProctorDashboard() {
  return <RoleDashboard role="Proctor" roleKey="proctor" subtitle="Monitor your assigned dormitory." menuItems={["Overview", "Students", "Rooms", "Complaints", "Requests", "Reports", "Settings"]} />;
}
