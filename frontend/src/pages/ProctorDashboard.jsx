
import { useState } from "react";
import {
  Users, Building2, ClipboardList, AlertTriangle,
  Search, CheckCircle, MessageSquare
} from "lucide-react";
import DashboardLayout from "../components/DashboardLayout";

const initialResidents = [
  { id: "STU001", name: "Abebe Kebede", room: "A-101", status: "Present" },
  { id: "STU002", name: "Sara Mohammed", room: "A-102", status: "Present" },
  { id: "STU003", name: "Dawit Tesfaye", room: "A-103", status: "Absent" },
  { id: "STU004", name: "Mekdes Alemu", room: "A-104", status: "Present" }
];

function ProctorDashboard() {
  const [residents, setResidents] = useState(initialResidents);
  const [search, setSearch] = useState("");

  const visibleResidents = residents.filter((resident) =>
    `${resident.name} ${resident.id} ${resident.room}`
      .toLowerCase()
      .includes(search.toLowerCase())
  );

  function toggleStatus(id) {
    setResidents(residents.map((resident) =>
      resident.id === id
        ? {
            ...resident,
            status: resident.status === "Present" ? "Absent" : "Present"
          }
        : resident
    ));
  }

  return (
    <DashboardLayout
      role="Proctor"
      title="Proctor Dashboard"
      subtitle="Monitor your assigned dormitory."
      menuItems={["Overview", "Students", "Rooms", "Complaints", "Reports", "Settings"]}
    >
      <div className="welcome-banner proctor-banner">
        <div>
          <span>PROCTOR PORTAL</span>
          <h2>Welcome, Proctor</h2>
          <p>Monitor student accommodation and dormitory activities.</p>
        </div>
        <Building2 size={55} />
      </div>

      <div className="stats-grid">
        <div className="stat-box">
          <div className="stat-top"><span>Assigned Block</span><Building2 /></div>
          <h2>Block A</h2>
          <small>Assigned dormitory</small>
        </div>
        <div className="stat-box">
          <div className="stat-top"><span>Total Residents</span><Users /></div>
          <h2>120</h2>
          <small>Sample figure</small>
        </div>
        <div className="stat-box">
          <div className="stat-top"><span>Present</span><CheckCircle /></div>
          <h2>{residents.filter(r => r.status === "Present").length}</h2>
          <small>In displayed sample</small>
        </div>
        <div className="stat-box">
          <div className="stat-top"><span>Reported Issues</span><AlertTriangle /></div>
          <h2>06</h2>
          <small>Sample figure</small>
        </div>
      </div>

      <section className="dashboard-panel">
        <div className="panel-heading">
          <div>
            <h3>Resident Monitoring</h3>
            <p>Example resident list for assigned Block A.</p>
          </div>
          <span className="status-pill active">Block A</span>
        </div>

        <div className="table-search">
          <Search size={17} />
          <input
            placeholder="Search resident..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr>
                <th>Student ID</th>
                <th>Name</th>
                <th>Room</th>
                <th>Status</th>
                <th>Update Attendance</th>
              </tr>
            </thead>
            <tbody>
              {visibleResidents.map((resident) => (
                <tr key={resident.id}>
                  <td>{resident.id}</td>
                  <td><strong>{resident.name}</strong></td>
                  <td>{resident.room}</td>
                  <td>
                    <span className={`status-pill ${resident.status === "Present" ? "active" : "pending"}`}>
                      {resident.status}
                    </span>
                  </td>
                  <td>
                    <button
                      className="table-button"
                      onClick={() => toggleStatus(resident.id)}
                    >
                      Change Status
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {visibleResidents.length === 0 && <p className="empty-state">No residents found.</p>}
        </div>
      </section>

      <div className="dashboard-columns">
        <section className="dashboard-panel">
          <div className="panel-heading">
            <div>
              <h3>Responsibilities</h3>
              <p>Your dormitory duties.</p>
            </div>
          </div>
          <div className="responsibility-list">
            <p><Users /> Monitor assigned students</p>
            <p><Building2 /> Monitor rooms and accommodation</p>
            <p><AlertTriangle /> Report violations and issues</p>
            <p><MessageSquare /> Communicate with administration</p>
          </div>
        </section>

        <section className="dashboard-panel">
          <div className="panel-heading">
            <div>
              <h3>Important Reminder</h3>
              <p>Accommodation authority</p>
            </div>
            <ClipboardList />
          </div>
          <p className="reminder-text">
            Proctors monitor dormitories and report issues.
            Final room and bed allocation decisions remain
            under administrator authority.
          </p>
        </section>
      </div>
    </DashboardLayout>
  );
}

export default ProctorDashboard;
