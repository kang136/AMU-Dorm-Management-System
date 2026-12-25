
import { useState } from "react";
import {
  Wrench, ClipboardList, CheckCircle, Clock,
  Search, Plus, Hammer
} from "lucide-react";
import DashboardLayout from "../components/DashboardLayout";

const initialJobs = [
  { id: "MNT001", issue: "Broken water tap", location: "Block A - Room 101", priority: "High", status: "Pending" },
  { id: "MNT002", issue: "Electrical light problem", location: "Block B - Room 204", priority: "Medium", status: "In Progress" },
  { id: "MNT003", issue: "Door lock repair", location: "Block C - Room 103", priority: "Low", status: "Completed" },
  { id: "MNT004", issue: "Bathroom drainage", location: "Block A - Room 205", priority: "High", status: "Pending" }
];

function MaintenanceDashboard() {
  const [jobs, setJobs] = useState(initialJobs);
  const [search, setSearch] = useState("");

  const filteredJobs = jobs.filter((job) =>
    `${job.id} ${job.issue} ${job.location}`
      .toLowerCase()
      .includes(search.toLowerCase())
  );

  function updateStatus(id) {
    setJobs(jobs.map((job) => {
      if (job.id !== id) return job;

      const nextStatus = {
        Pending: "In Progress",
        "In Progress": "Completed",
        Completed: "Pending"
      };

      return { ...job, status: nextStatus[job.status] };
    }));
  }

  function addJob() {
    const issue = window.prompt("Describe the maintenance issue:");
    if (!issue?.trim()) return;

    setJobs([
      ...jobs,
      {
        id: `MNT${String(jobs.length + 1).padStart(3, "0")}`,
        issue: issue.trim(),
        location: "Location to be confirmed",
        priority: "Medium",
        status: "Pending"
      }
    ]);
  }

  return (
    <DashboardLayout
      role="Maintenance"
      title="Maintenance Dashboard"
      subtitle="Manage dormitory repair and maintenance work."
      menuItems={["Overview", "Maintenance", "Requests", "Reports", "Settings"]}
    >
      <div className="welcome-banner maintenance-banner">
        <div>
          <span>MAINTENANCE PORTAL</span>
          <h2>Maintenance Operations</h2>
          <p>Review, update and complete dormitory repair requests.</p>
        </div>
        <Wrench size={55} />
      </div>

      <div className="stats-grid">
        <div className="stat-box">
          <div className="stat-top"><span>Total Jobs</span><ClipboardList /></div>
          <h2>{jobs.length}</h2>
          <small>Maintenance records</small>
        </div>
        <div className="stat-box">
          <div className="stat-top"><span>Pending</span><Clock /></div>
          <h2>{jobs.filter(j => j.status === "Pending").length}</h2>
          <small>Waiting for work</small>
        </div>
        <div className="stat-box">
          <div className="stat-top"><span>In Progress</span><Hammer /></div>
          <h2>{jobs.filter(j => j.status === "In Progress").length}</h2>
          <small>Currently being repaired</small>
        </div>
        <div className="stat-box">
          <div className="stat-top"><span>Completed</span><CheckCircle /></div>
          <h2>{jobs.filter(j => j.status === "Completed").length}</h2>
          <small>Finished tasks</small>
        </div>
      </div>

      <section className="dashboard-panel">
        <div className="panel-heading">
          <div>
            <h3>Maintenance Requests</h3>
            <p>Track repair requests and their progress.</p>
          </div>
          <button className="small-primary" onClick={addJob}>
            <Plus size={16} /> Add Job
          </button>
        </div>

        <div className="table-search">
          <Search size={17} />
          <input
            placeholder="Search maintenance requests..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr>
                <th>Job ID</th>
                <th>Problem</th>
                <th>Location</th>
                <th>Priority</th>
                <th>Status</th>
                <th>Update</th>
              </tr>
            </thead>
            <tbody>
              {filteredJobs.map((job) => (
                <tr key={job.id}>
                  <td>{job.id}</td>
                  <td><strong>{job.issue}</strong></td>
                  <td>{job.location}</td>
                  <td>
                    <span className={`priority-pill ${job.priority.toLowerCase()}`}>
                      {job.priority}
                    </span>
                  </td>
                  <td>
                    <span className={`status-pill ${job.status === "Completed" ? "active" : job.status === "Pending" ? "pending" : "progress"}`}>
                      {job.status}
                    </span>
                  </td>
                  <td>
                    <button className="table-button" onClick={() => updateStatus(job.id)}>
                      Update
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {filteredJobs.length === 0 && <p className="empty-state">No maintenance jobs found.</p>}
        </div>
      </section>

      <section className="dashboard-panel maintenance-note">
        <Wrench size={22} />
        <div>
          <h3>Maintenance Workflow</h3>
          <p>
            Review a submitted issue, begin the repair, and mark
            it completed after the work has been checked.
          </p>
        </div>
      </section>
    </DashboardLayout>
  );
}

export default MaintenanceDashboard;
