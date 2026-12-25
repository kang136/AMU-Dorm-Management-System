
import { useState } from "react";
import {
  Users, Building2, BedDouble, ClipboardList,
  Plus, Search, MoreHorizontal, ArrowUpRight
} from "lucide-react";
import DashboardLayout from "../components/DashboardLayout";

const initialStudents = [
  { id: "STU001", name: "Abebe Kebede", department: "Software Engineering", room: "A-101", status: "Active" },
  { id: "STU002", name: "Sara Mohammed", department: "Computer Science", room: "B-204", status: "Active" },
  { id: "STU003", name: "Dawit Tesfaye", department: "Information Technology", room: "C-103", status: "Pending" },
  { id: "STU004", name: "Mekdes Alemu", department: "Software Engineering", room: "A-205", status: "Active" }
];

function AdminDashboard() {
  const [students, setStudents] = useState(initialStudents);
  const [search, setSearch] = useState("");

  const filtered = students.filter((student) =>
    `${student.name} ${student.id} ${student.department}`
      .toLowerCase()
      .includes(search.toLowerCase())
  );

  function addStudent() {
    const name = window.prompt("Enter student name:");
    if (!name?.trim()) return;

    const id = `STU${String(students.length + 1).padStart(3, "0")}`;

    setStudents([
      ...students,
      {
        id,
        name: name.trim(),
        department: "Not assigned",
        room: "Not allocated",
        status: "Pending"
      }
    ]);
  }

  return (
    <DashboardLayout
      role="Administrator"
      title="Administrator Dashboard"
      subtitle="Manage university dormitory operations."
      menuItems={["Overview", "Students", "Dormitories", "Rooms", "Allocations", "Requests", "Reports", "Settings"]}
    >
      <div className="welcome-banner">
        <div>
          <span>ADMINISTRATION CENTER</span>
          <h2>Welcome, Administrator</h2>
          <p>Here is an overview of dormitory activities.</p>
        </div>
        <Building2 size={55} />
      </div>

      <div className="stats-grid">
        {[
          { title: "Total Students", value: students.length.toLocaleString(), icon: Users, change: "Registered students" },
          { title: "Dormitories", value: "08", icon: Building2, change: "Across campus" },
          { title: "Available Beds", value: "180", icon: BedDouble, change: "Sample figure" },
          { title: "Pending Requests", value: "24", icon: ClipboardList, change: "Awaiting review" }
        ].map(({ title, value, icon: Icon, change }) => (
          <div className="stat-box" key={title}>
            <div className="stat-top">
              <span>{title}</span>
              <Icon size={21} />
            </div>
            <h2>{value}</h2>
            <small>{change}</small>
          </div>
        ))}
      </div>

      <div className="dashboard-columns">
        <section className="dashboard-panel wide-panel">
          <div className="panel-heading">
            <div>
              <h3>Student Records</h3>
              <p>Manage registered accommodation records.</p>
            </div>
            <button className="small-primary" onClick={addStudent}>
              <Plus size={16} /> Add Student
            </button>
          </div>

          <div className="table-search">
            <Search size={17} />
            <input
              placeholder="Search students..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Student ID</th>
                  <th>Student Name</th>
                  <th>Department</th>
                  <th>Room</th>
                  <th>Status</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((student) => (
                  <tr key={student.id}>
                    <td>{student.id}</td>
                    <td><strong>{student.name}</strong></td>
                    <td>{student.department}</td>
                    <td>{student.room}</td>
                    <td>
                      <span className={`status-pill ${student.status.toLowerCase()}`}>
                        {student.status}
                      </span>
                    </td>
                    <td><button className="icon-action" aria-label="More actions"><MoreHorizontal /></button></td>
                  </tr>
                ))}
              </tbody>
            </table>
            {filtered.length === 0 && <p className="empty-state">No matching students found.</p>}
          </div>
        </section>

        <section className="dashboard-panel">
          <div className="panel-heading">
            <div>
              <h3>Quick Actions</h3>
              <p>Common administration tasks.</p>
            </div>
          </div>

          <div className="quick-actions">
            <button onClick={addStudent}><Users /> Add Student <ArrowUpRight /></button>
            <button onClick={() => window.alert("Connect dormitory management to the backend next.")}><Building2 /> Manage Dormitories <ArrowUpRight /></button>
            <button onClick={() => window.alert("Bed allocation will be connected to the backend next.")}><BedDouble /> Allocate Beds <ArrowUpRight /></button>
            <button onClick={() => window.alert("Request management will be connected to the backend next.")}><ClipboardList /> Review Requests <ArrowUpRight /></button>
          </div>
        </section>
      </div>
    </DashboardLayout>
  );
}

export default AdminDashboard;
