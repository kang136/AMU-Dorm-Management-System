import RoleDashboard from "../components/RoleDashboard";

export default function StudentDashboard() {
  return <RoleDashboard role="Student" roleKey="student" subtitle="Your personal accommodation portal." menuItems={["Overview", "Rooms", "Requests", "Complaints", "Settings"]} />;
}
