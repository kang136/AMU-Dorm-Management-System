
import { useState } from "react";
import {
  BedDouble, Building2, CalendarDays, MessageSquare,
  Plus, Bell, CheckCircle
} from "lucide-react";
import DashboardLayout from "../components/DashboardLayout";

function StudentDashboard() {
  const [requests, setRequests] = useState([
    { id: 1, title: "Room maintenance request", status: "Pending", date: "Today" },
    { id: 2, title: "Accommodation confirmation", status: "Approved", date: "Recently" }
  ]);

  const [message, setMessage] = useState("");

  function submitRequest(event) {
    event.preventDefault();

    if (!message.trim()) return;

    setRequests([
      { id: Date.now(), title: message.trim(), status: "Pending", date: "Today" },
      ...requests
    ]);

    setMessage("");
  }

  return (
    <DashboardLayout
      role="Student"
      title="Student Dashboard"
      subtitle="Your personal accommodation portal."
      menuItems={["Overview", "Rooms", "Requests", "Complaints", "Settings"]}
    >
      <div className="welcome-banner student-banner">
        <div>
          <span>STUDENT PORTAL</span>
          <h2>Welcome, Student</h2>
          <p>View your accommodation information and submit requests.</p>
        </div>
        <Building2 size={55} />
      </div>

      <div className="stats-grid">
        <div className="stat-box">
          <div className="stat-top"><span>Dormitory</span><Building2 /></div>
          <h2>Block A</h2>
          <small>Assigned building</small>
        </div>
        <div className="stat-box">
          <div className="stat-top"><span>Room Number</span><BedDouble /></div>
          <h2>A-101</h2>
          <small>Current room</small>
        </div>
        <div className="stat-box">
          <div className="stat-top"><span>Bed Number</span><BedDouble /></div>
          <h2>Bed 02</h2>
          <small>Assigned bed</small>
        </div>
        <div className="stat-box">
          <div className="stat-top"><span>Notifications</span><Bell /></div>
          <h2>{requests.length}</h2>
          <small>Sample requests</small>
        </div>
      </div>

      <div className="dashboard-columns">
        <section className="dashboard-panel">
          <div className="panel-heading">
            <div>
              <h3>My Accommodation</h3>
              <p>Your current allocation details.</p>
            </div>
            <CheckCircle className="success-icon" />
          </div>

          <div className="accommodation-details">
            <div><span>Dormitory</span><strong>Block A</strong></div>
            <div><span>Floor</span><strong>First Floor</strong></div>
            <div><span>Room</span><strong>A-101</strong></div>
            <div><span>Bed</span><strong>Bed 02</strong></div>
            <div><span>Allocation Status</span><span className="status-pill active">Active</span></div>
          </div>
        </section>

        <section className="dashboard-panel">
          <div className="panel-heading">
            <div>
              <h3>Submit a Request</h3>
              <p>Contact the accommodation office.</p>
            </div>
          </div>

          <form onSubmit={submitRequest} className="request-form">
            <label htmlFor="request">Request or complaint</label>
            <textarea
              id="request"
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Describe your request or problem..."
              rows="5"
              required
            />
            <button className="small-primary" type="submit">
              <Plus size={16} /> Submit Request
            </button>
          </form>
        </section>
      </div>

      <section className="dashboard-panel request-history">
        <div className="panel-heading">
          <div>
            <h3>My Request History</h3>
            <p>Track your submitted requests.</p>
          </div>
          <CalendarDays />
        </div>

        {requests.map((request) => (
          <div className="request-row" key={request.id}>
            <div className="request-icon"><MessageSquare /></div>
            <div className="request-info">
              <strong>{request.title}</strong>
              <small>{request.date}</small>
            </div>
            <span className={`status-pill ${request.status.toLowerCase()}`}>
              {request.status}
            </span>
          </div>
        ))}
      </section>
    </DashboardLayout>
  );
}

export default StudentDashboard;
