import { useEffect, useMemo, useState } from "react";
import { Link, Navigate, useLocation } from "react-router-dom";
import {
  Activity, AlertTriangle, ArrowRight, BedDouble, Building2, CalendarDays, Camera,
  CheckCircle2, ClipboardList, Download, FileBarChart2, Home, Plus, Search,
  Settings2, ShieldCheck, Trash2, Users, Wrench, X, Pencil, Save
} from "lucide-react";
import DashboardLayout from "./DashboardLayout";
import { pageFields } from "../data/pageFields";
import { apiBlob, apiEnabled, apiRequest } from "../lib/api";
import StudentManagement from "./StudentManagement";
import StaffManagement from "./StaffManagement";
import DormitoryAllocation from "./DormitoryAllocation";
import { MaintenanceComplaintPage, ProctorComplaintPage, StudentComplaintPage } from "./ComplaintPages";
import { ProctorRequestPage, StudentRequestPage } from "./RequestPages";

const roleHomes = {
  admin: "/admin",
  student: "/student",
  proctor: "/proctor",
  maintenance: "/maintenance"
};

const profileDefaults = {
  admin: { name: "", email: "", phone: "", notifications: true },
  student: { name: "", email: "", phone: "", notifications: true },
  proctor: { name: "", email: "", phone: "", notifications: true },
  maintenance: { name: "", email: "", phone: "", notifications: true }
};

function titleCase(value) {
  return String(value || "").replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function pageLabel(roleKey, page) {
  return page === "Complaints" && ["admin", "student", "proctor", "maintenance"].includes(roleKey) ? "Report Issue" : page;
}

function routeSlug(page) {
  if (page === "Complaints") return "report-issue";
  return page.toLowerCase().replaceAll(" ", "-");
}

function useProfile(roleKey) {
  const [profile, setProfile] = useState(profileDefaults[roleKey]);
  return [profile, setProfile];
}

function statusClass(value) {
  const status = String(value ?? "").toLowerCase();
  if (["active", "approved", "completed", "present", "good", "open", "resolved"].includes(status)) return "active";
  if (["pending", "new", "submitted", "absent", "needs attention", "cleaning", "under review", "in review"].includes(status)) return "pending";
  if (["in progress", "assigned", "referred"].includes(status)) return "progress";
  if (["high", "rejected", "inactive", "temporarily closed"].includes(status)) return "priority-high";
  return "neutral";
}

function TableValue({ value }) {
  if (["Active", "Pending", "Approved", "Rejected", "In Review", "Under Review", "Completed", "In Progress", "Assigned", "Present", "Absent", "Good", "Needs attention", "Cleaning", "Open", "New", "Referred", "Resolved", "High", "Medium", "Low", "Available", "Full", "Inactive", "Submitted", "Archived"].includes(String(value))) {
    return <span className={`status-pill ${statusClass(value)}`}>{value}</span>;
  }
  return <span>{value || "—"}</span>;
}

function RecordManager({ page, fields, records, title, description, allowDelete = true, allowEdit = true, allowCreate = true, canEditRecord, canDeleteRecord, onSaveRecord, onDeleteRecord }) {
  const [search, setSearch] = useState("");
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [notice, setNotice] = useState("");
  const [draft, setDraft] = useState({});

  const visibleRecords = records.filter((record) =>
    [record.id, ...fields.map(({ key }) => record[key])]
      .join(" ").toLowerCase().includes(search.trim().toLowerCase())
  );

  function emptyDraft() {
    return Object.fromEntries(fields.map((field) => [
      field.key,
      field.type === "select" ? field.options[0] : field.type === "date" ? new Date().toISOString().slice(0, 10) : ""
    ]));
  }

  function openNewForm() {
    setEditingId(null);
    setDraft(emptyDraft());
    setFormOpen(true);
    setNotice("");
  }

  function openEditForm(record) {
    setEditingId(record.id);
    setDraft(Object.fromEntries(fields.map(({ key }) => [key, record[key] ?? ""])));
    setFormOpen(true);
    setNotice("");
  }

  async function saveRecord(event) {
    event.preventDefault();
    setNotice("Saving...");
    try {
      await onSaveRecord({ page, id: editingId, draft });
      setNotice("Saved to the database.");
      setFormOpen(false);
    } catch (error) {
      setNotice(error.message);
    }
  }

  async function removeRecord(id) {
    if (!window.confirm(`Delete record ${id}?`)) return;
    setNotice("Saving change...");
    try {
      await onDeleteRecord({ page, id });
      setNotice("Record updated.");
    } catch (error) {
      setNotice(error.message);
    }
  }

  return (
    <section className="dashboard-panel record-manager">
      <div className="panel-heading">
        <div>
          <h3>{title}</h3>
          <p>{description}</p>
        </div>
        {allowCreate && <button className="small-primary" onClick={openNewForm}>
          <Plus size={16} /> Add {page === "Students" ? "Student" : page === "Requests" ? "Request" : "Record"}
        </button>}
      </div>

      {notice && <p className="action-notice" role="status">{notice}</p>}

      {formOpen && (
        <form className="record-form" onSubmit={saveRecord}>
          <div className="record-form-heading">
            <h4>{editingId ? `Edit ${editingId}` : `New ${page.replace(/s$/, "")}`}</h4>
            <button type="button" className="icon-action" aria-label="Close form" onClick={() => setFormOpen(false)}><X size={18} /></button>
          </div>
          <div className="record-form-grid">
            {fields.filter((field) => !field.displayOnly && (!field.readOnly || !editingId)).map((field) => (
              <label className={field.type === "textarea" ? "form-field form-field-wide" : "form-field"} key={field.key}>
                <span>{field.label}{field.required ? " *" : ""}</span>
                {field.type === "select" ? (
                  <select required={field.required} value={draft[field.key] ?? ""} onChange={(event) => setDraft({ ...draft, [field.key]: event.target.value })}>
                    {field.options.map((option) => <option key={option} value={option}>{option}</option>)}
                  </select>
                ) : field.type === "textarea" ? (
                  <textarea required={field.required} rows="3" value={draft[field.key] ?? ""} onChange={(event) => setDraft({ ...draft, [field.key]: event.target.value })} />
                ) : (
                  <input required={field.required} type={field.type || "text"} min={field.type === "number" ? "0" : undefined} value={draft[field.key] ?? ""} onChange={(event) => setDraft({ ...draft, [field.key]: event.target.value })} />
                )}
              </label>
            ))}
          </div>
          <div className="record-form-actions">
            <button type="button" className="secondary-button" onClick={() => setFormOpen(false)}>Cancel</button>
            <button type="submit" className="small-primary"><Save size={15} /> Save record</button>
          </div>
        </form>
      )}

      <label className="table-search">
        <Search size={17} />
        <input aria-label={`Search ${page.toLowerCase()}`} placeholder={`Search ${page.toLowerCase()}...`} value={search} onChange={(event) => setSearch(event.target.value)} />
      </label>
      <div className="table-scroll">
        <table className="data-table">
          <thead><tr><th>Record ID</th>{fields.map((field) => <th key={field.key}>{field.label}</th>)}<th>Actions</th></tr></thead>
          <tbody>
            {visibleRecords.map((record) => (
              <tr key={record.id}>
                <td><strong>{record.id}</strong></td>
                {fields.map((field) => <td key={field.key}><TableValue value={record[field.key]} /></td>)}
                <td className="row-actions">
                  {allowEdit && (!canEditRecord || canEditRecord(record)) && <button className="icon-action" aria-label={`Edit ${record.id}`} title="Edit" onClick={() => openEditForm(record)}><Pencil size={16} /></button>}
                  {allowDelete && (!canDeleteRecord || canDeleteRecord(record)) && <button className="icon-action delete-action" aria-label={`Delete ${record.id}`} title="Delete" onClick={() => removeRecord(record.id)}><Trash2 size={16} /></button>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {visibleRecords.length === 0 && <p className="empty-state">No matching records. Add a record or change your search.</p>}
      </div>
    </section>
  );
}

function StatCard({ label, value, hint, icon: Icon }) {
  return <article className="stat-box"><div className="stat-top"><span>{label}</span><Icon size={20} /></div><h2>{value}</h2><small>{hint}</small></article>;
}

function BlockOccupancy({ dormitories }) {
  const activeBlocks = (dormitories || []).filter((block) => block.status === "Open");
  if (!activeBlocks.length) return null;
  return <section className="block-occupancy-section"><div className="page-intro"><h3>Block occupancy</h3><p>Bed totals and availability are calculated from current allocations.</p></div><div className="block-occupancy-grid">{activeBlocks.map((block) => {
    const capacity = Number(block.capacity || 0);
    const occupied = Number(block.occupied || 0);
    const free = Number(block.freeBeds || 0);
    const percent = capacity ? Math.min(100, Math.round((occupied / capacity) * 1000) / 10) : 0;
    return <article className="dashboard-panel block-occupancy-card" key={block.id}><div className="block-occupancy-heading"><div><span>{block.blocks}</span><h3>{block.name}</h3><small>{block.genderPolicy} students</small></div><strong>{percent}%</strong></div><div className="occupancy-progress" role="progressbar" aria-label={`${block.blocks} occupancy`} aria-valuemin="0" aria-valuemax="100" aria-valuenow={percent}><i style={{ width: `${percent}%` }} /></div><div className="occupancy-stat-row"><div><span>Occupied beds</span><strong>{occupied}</strong></div><div><span>Free beds</span><strong>{free}</strong></div><div><span>Total beds</span><strong>{capacity}</strong></div></div><div className="occupancy-stat-row occupancy-secondary"><div><span>Dormitories</span><strong>{block.dormitoryCount}</strong></div><div><span>Available</span><strong>{block.availableDormitories}</strong></div><div><span>Full</span><strong>{block.fullDormitories}</strong></div><div><span>Maintenance</span><strong>{block.maintenanceDormitories}</strong></div></div></article>;
  })}</div></section>;
}

function Overview({ roleKey, role, data, menuItems }) {
  let cards;
  let recentPage;
  let recent;
  let greeting;
  let Icon = Building2;

  if (roleKey === "admin") {
    const activeBlocks = (data.Dormitories || []).filter((block) => block.status === "Open");
    const activeCodes = new Set(activeBlocks.map((block) => block.blocks));
    const availableBeds = (data.Rooms || []).filter((room) => activeCodes.has(room.block) && ["Available", "Full"].includes(room.status)).reduce((total, room) => total + Math.max(0, Number(room.beds) - Number(room.occupied)), 0);
    const activeAllocations = (data.Allocations || []).filter((item) => item.status === "Active").length;
    cards = [
      { label: "Students", value: data.Students.length, hint: "Student records", icon: Users },
      { label: "Active blocks", value: activeBlocks.length, hint: "Open for allocation", icon: Building2 },
      { label: "Dormitory units", value: activeBlocks.reduce((total, block) => total + Number(block.dormitoryCount || 0), 0), hint: "Rooms in open blocks", icon: Home },
      { label: "Available beds", value: availableBeds, hint: "Across listed rooms", icon: BedDouble },
      { label: "Active allocations", value: activeAllocations, hint: "Current room assignments", icon: ClipboardList }
    ];
    recentPage = "Allocations";
    recent = data.Allocations;
    greeting = "Review housing activity, student records, and dormitory capacity from one place.";
  } else if (roleKey === "student") {
    const student = data.Profile || {};
    cards = [
      { label: "Dormitory", value: student.dormitory || "Not allocated", hint: student.campus || "No current building", icon: Building2 },
      { label: "Room", value: student.room || "Not allocated", hint: student.floor === "" ? "No current floor" : `Floor ${student.floor}`, icon: BedDouble },
      { label: "Bed", value: student.bed || "Not assigned", hint: student.studentNumber || "Student account", icon: Home },
      { label: "Open items", value: [...data.Requests, ...data.Complaints].filter((item) => !["Accepted", "Approved", "Resolved", "Rejected"].includes(item.status)).length, hint: "Requests and Report Issues", icon: ClipboardList }
    ];
    recentPage = "Requests";
    recent = [...data.Requests, ...data.Complaints].sort((a, b) => String(b.submitted).localeCompare(String(a.submitted)));
    greeting = `Welcome ${student.name || role}. Your account and dormitory details are shown here.`;
    Icon = BedDouble;
  } else if (roleKey === "proctor") {
    const present = data.Students.filter((student) => student.attendance === "Present").length;
    cards = [
      { label: "Assigned block", value: (data.AssignedDormitories || []).join(", ") || "No assignment", hint: "Assigned dormitories", icon: Building2 },
      { label: "Residents", value: data.Students.length, hint: "In your assigned dormitories", icon: Users },
      { label: "Present", value: present, hint: "Attendance records", icon: CheckCircle2 },
      { label: "Room follow-ups", value: data.Rooms.filter((room) => room.inspection !== "Good").length, hint: "Need attention or cleaning", icon: AlertTriangle }
    ];
    recentPage = "Complaints";
    recent = data.Complaints;
    greeting = "Keep up with residents, room checks, and Report Issues in your assigned block.";
  } else {
    const jobs = data.Maintenance;
    cards = [
      { label: "Verified Report Issues", value: jobs.length, hint: "Forwarded by Proctors", icon: ClipboardList },
      { label: "Waiting for repair", value: jobs.filter((job) => job.status === "Under Review").length, hint: "Ready for maintenance", icon: CalendarDays },
      { label: "Urgent priority", value: jobs.filter((job) => job.priority === "Urgent" && job.status === "Under Review").length, hint: "Requires immediate attention", icon: AlertTriangle },
      { label: "Resolved", value: jobs.filter((job) => job.status === "Resolved").length, hint: "Completed repairs", icon: CheckCircle2 }
    ];
    recentPage = "Complaints";
    recent = jobs;
    greeting = "Prioritize repair requests and keep work orders moving.";
    Icon = Wrench;
  }

  const pageUrl = `${roleHomes[roleKey]}/${routeSlug(recentPage)}`;

  return <>
    <div className={`welcome-banner ${roleKey === "student" ? "student-banner" : roleKey === "proctor" ? "proctor-banner" : roleKey === "maintenance" ? "maintenance-banner" : ""}`}>
      <div><span>{role.toUpperCase()} PORTAL</span><h2>Welcome, {role}</h2><p>{greeting}</p></div><Icon size={52} />
    </div>
    <div className="stats-grid">{cards.map((card) => <StatCard key={card.label} {...card} />)}</div>
    {roleKey === "admin" && <BlockOccupancy dormitories={data.Dormitories} />}
    <div className="dashboard-columns">
      <section className="dashboard-panel">
        <div className="panel-heading"><div><h3>Recent activity</h3><p>Latest records from the shared system.</p></div><Activity size={19} /></div>
        {recent.length ? <div className="recent-list">{recent.slice(0, 4).map((item) => <div className="request-row" key={item.id}><div className="request-icon"><ClipboardList size={17} /></div><div className="request-info"><strong>{item.type || item.issue || item.student || item.name || item.id}</strong><small>{item.submitted || item.reported || item.status || "Sample record"}</small></div>{item.status && <TableValue value={item.status} />}</div>)}</div> : <p className="empty-state">There are no recent items yet.</p>}
        <Link className="text-link" to={pageUrl}>Open {pageLabel(roleKey, recentPage).toLowerCase()} <ArrowRight size={15} /></Link>
      </section>
      <section className="dashboard-panel">
        <div className="panel-heading"><div><h3>Quick links</h3><p>Go straight to a common task.</p></div><ArrowRight size={18} /></div>
        <div className="dashboard-shortcuts">{menuItems.filter((item) => item !== "Overview" && item !== "Settings").slice(0, 3).map((item) => { const label = pageLabel(roleKey, item); const ShortcutIcon = item === "Complaints" ? AlertTriangle : ClipboardList; return <Link to={`${roleHomes[roleKey]}/${routeSlug(item)}`} key={item}><span className="shortcut-icon"><ShortcutIcon size={17} /></span><span><strong>{label}</strong><small>Open {label.toLowerCase()} workspace</small></span><ArrowRight size={15} /></Link>; })}</div>
      </section>
    </div>
    <div className="local-data-note overview-note"><ShieldCheck size={15} /> Dashboard records are loaded from the shared dormitory database.</div>
  </>;
}

function RoomDetails() {
  const [room, setRoom] = useState(null);
  const [message, setMessage] = useState("");
  useEffect(() => {
    if (!apiEnabled) return;
    apiRequest("/dashboard/room")
      .then((result) => setRoom(result.room))
      .catch((error) => setMessage(error.message));
  }, []);
  if (!room) return <section className="dashboard-panel"><div className="panel-heading"><div><h3>My room and allocation</h3><p>Review the accommodation assignment linked to your account.</p></div></div><p className={message ? "action-notice action-error" : "empty-state"} role={message ? "alert" : "status"}>{message || "Loading your room allocation…"}</p></section>;
  return <>
    <div className="page-intro"><h3>My room and allocation</h3><p>Review the accommodation assignment currently listed for your account.</p>{message && <p role="status">{message}</p>}</div>
    <div className="room-summary-grid">
      <StatCard label="Dormitory" value={room.dormitory} hint={room.campus} icon={Building2} />
      <StatCard label="Room" value={room.room} hint={`Floor ${room.floor}`} icon={BedDouble} />
      <StatCard label="Bed" value={room.bed} hint="Assigned bed" icon={Home} />
      <StatCard label="Allocation" value={titleCase(room.status)} hint="Current status" icon={CheckCircle2} />
    </div>
    <div className="dashboard-columns">
      <section className="dashboard-panel"><div className="panel-heading"><div><h3>Accommodation details</h3><p>Keep these details for campus services.</p></div><Building2 size={19} /></div><div className="accommodation-details"><div><span>Dormitory</span><strong>{room.dormitory}</strong></div><div><span>Campus</span><strong>{room.campus}</strong></div><div><span>Floor</span><strong>{room.floor}</strong></div><div><span>Room</span><strong>{room.room}</strong></div><div><span>Bed</span><strong>{room.bed}</strong></div><div><span>Allocation status</span><span className="status-pill active">{titleCase(room.status)}</span></div></div></section>
      <section className="dashboard-panel"><div className="panel-heading"><div><h3>Room information</h3><p>Accommodation and support.</p></div><Home size={19} /></div><div className="detail-list"><p><strong>Room capacity</strong><span>{room.capacity} beds</span></p><p><strong>Assigned block</strong><span>Block {room.block}</span></p><p><strong>Need a change?</strong><span>Submit a room transfer request.</span></p></div><Link className="text-link" to="/student/requests">Go to requests <ArrowRight size={15} /></Link></section>
    </div>
  </>;
}

function ReportsPage({ roleKey, data, menuItems }) {
  const rows = Object.entries(data).flatMap(([page, records]) => Array.isArray(records) ? records.map((record) => ({ ...record, source: page })) : []);
  const counts = menuItems.filter((page) => data[page]).map((page) => ({ page: pageLabel(roleKey, page), count: data[page].length }));
  const csvRows = rows.map(({ source, ...record }) => ({ section: source, ...record }));
  const columns = [...new Set(csvRows.flatMap((row) => Object.keys(row)))];

  function exportCsv() {
    const csv = [columns.join(","), ...csvRows.map((row) => columns.map((key) => `"${String(row[key] ?? "").replaceAll('"', '""')}"`).join(","))].join("\r\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `${roleKey}-dormitory-report.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  return <>
    <div className="page-intro"><h3>Reports and activity</h3><p>Review records loaded from the shared dormitory database and export them for analysis.</p></div>
    <div className="stats-grid">{counts.map(({ page, count }) => <StatCard key={page} label={page} value={count} hint="Database records" icon={FileBarChart2} />)}</div>
    <section className="dashboard-panel"><div className="panel-heading"><div><h3>Workspace report</h3><p>Export the records currently available to your account.</p></div><div className="report-actions"><button className="secondary-button" onClick={() => window.print()}>Print report</button><button className="small-primary" onClick={exportCsv}><Download size={16} /> Download CSV</button></div></div><div className="report-breakdown">{counts.map(({ page, count }) => <div key={page}><span>{page}</span><div className="report-bar"><i style={{ width: `${Math.min(100, count ? Math.max(12, count * 12) : 0)}%` }} /></div><strong>{count}</strong></div>)}</div></section>
  </>;
}

function SettingsPage({ roleKey }) {
  const [staffIdentity, setStaffIdentity] = useState("");
  const [profile, setProfile] = useProfile(roleKey);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState("");
  const [passwords, setPasswords] = useState({ currentPassword: "", newPassword: "", confirmPassword: "" });
  const [passwordNotice, setPasswordNotice] = useState("");
  const [passwordError, setPasswordError] = useState("");
  const [photoUrl, setPhotoUrl] = useState("");
  const [photoVersion, setPhotoVersion] = useState(0);
  const [photoNotice, setPhotoNotice] = useState("");
  useEffect(() => {
    if (roleKey !== "proctor" && roleKey !== "maintenance") return;
    let active = true;
    apiRequest("/auth/me").then((result) => { if (active) setStaffIdentity(result.user.staffIdentity || ""); }).catch(() => {});
    return () => { active = false; };
  }, [roleKey]);
  useEffect(() => {
    if (!apiEnabled) return;
    apiRequest("/dashboard/profile")
      .then((result) => setProfile(result.profile))
      .catch((requestError) => setError(requestError.message));
  }, [setProfile]);
  useEffect(() => {
    let active = true;
    let currentUrl = "";
    apiBlob("/dashboard/profile/photo")
      .then((blob) => {
        currentUrl = URL.createObjectURL(blob);
        if (active) setPhotoUrl(currentUrl);
      })
      .catch(() => { if (active) setPhotoUrl(""); });
    return () => { active = false; if (currentUrl) URL.revokeObjectURL(currentUrl); };
  }, [photoVersion]);
  function submit(event) {
    event.preventDefault();
    setError("");
    if (!apiEnabled) {
      setSaved(true);
      return;
    }
    const body = profile;
    apiRequest("/dashboard/profile", { method: "PATCH", body })
      .then((result) => { setProfile(result.profile); setSaved(true); })
      .catch((requestError) => setError(requestError.message));
  }
  async function uploadPhoto(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    setPhotoNotice("");
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 2 * 1024 * 1024) {
      setPhotoNotice("Choose a JPG, PNG, or WebP image up to 2 MB.");
      event.target.value = "";
      return;
    }
    const dataUrl = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(new Error("The image could not be read."));
      reader.readAsDataURL(file);
    }).catch((uploadError) => { setPhotoNotice(uploadError.message); return ""; });
    if (!dataUrl) return;
    try {
      await apiRequest("/dashboard/profile/photo", { method: "PATCH", body: { dataUrl } });
      setPhotoVersion((version) => version + 1);
      window.dispatchEvent(new Event("profile-photo-changed"));
      setPhotoNotice("Profile photo updated.");
    } catch (uploadError) {
      setPhotoNotice(uploadError.message);
    }
  }
  async function removePhoto() {
    try {
      await apiRequest("/dashboard/profile/photo", { method: "DELETE" });
      setPhotoUrl("");
      window.dispatchEvent(new Event("profile-photo-changed"));
      setPhotoNotice("Profile photo removed.");
    } catch (uploadError) { setPhotoNotice(uploadError.message); }
  }
  async function changePassword(event) {
    event.preventDefault();
    setPasswordError("");
    setPasswordNotice("");
    if (passwords.newPassword !== passwords.confirmPassword) {
      setPasswordError("New password and confirmation do not match.");
      return;
    }
    try {
      await apiRequest("/auth/password", { method: "POST", body: passwords });
      setPasswordNotice("Password changed successfully.");
      setPasswords({ currentPassword: "", newPassword: "", confirmPassword: "" });
    } catch (requestError) {
      setPasswordError(requestError.message);
    }
  }
  return <>
    <div className="page-intro"><h3>Account settings</h3><p>Manage your profile picture and password.</p>{staffIdentity && <p className="staff-identity">{staffIdentity}</p>}</div>
    <section className="dashboard-panel settings-panel"><div className="panel-heading"><div><h3>Profile picture</h3><p>Changes are saved to the shared server.</p></div><Settings2 size={19} /></div>{error && <p className="action-notice action-error" role="alert">{error}</p>}
      <div className="profile-photo-setting"><div className="profile-photo-preview">{photoUrl ? <img src={photoUrl} alt="Profile" /> : <span>{profile.name?.charAt(0) || "U"}</span>}</div><div><strong>Profile photo</strong><p>JPG, PNG, or WebP, up to 2 MB.</p><label className="secondary-button profile-photo-button"><Camera size={15} /> Choose photo<input type="file" accept="image/jpeg,image/png,image/webp" onChange={uploadPhoto} /></label>{photoUrl && <button type="button" className="text-button" onClick={removePhoto}>Remove photo</button>}{photoNotice && <small role="status">{photoNotice}</small>}</div></div>
      {roleKey === "admin" && <form className="record-form settings-form" onSubmit={submit}><div className="record-form-grid"><label className="form-field"><span>Display name *</span><input required readOnly={roleKey !== "admin"} value={profile.name} onChange={(event) => { setProfile({ ...profile, name: event.target.value }); setSaved(false); }} /></label><label className="form-field"><span>Contact email *</span><input type="email" required readOnly={roleKey !== "admin"} value={profile.email} onChange={(event) => { setProfile({ ...profile, email: event.target.value }); setSaved(false); }} /></label><label className="form-field"><span>Phone number</span><input type="tel" value={profile.phone} onChange={(event) => { setProfile({ ...profile, phone: event.target.value }); setSaved(false); }} /></label><label className="form-field notification-setting"><input type="checkbox" checked={profile.notifications} onChange={(event) => { setProfile({ ...profile, notifications: event.target.checked }); setSaved(false); }} /><span>Enable notification reminders</span></label></div><div className="record-form-actions"><span className="settings-feedback" role="status">{saved ? "Settings saved." : ""}</span><button type="submit" className="small-primary"><Save size={15} /> Save settings</button></div></form>}</section>
    <section className="dashboard-panel"><div className="panel-heading"><div><h3>Change password</h3><p>Choose a new password with at least 8 characters.</p></div><ShieldCheck size={19} /></div>{passwordError && <p className="action-notice action-error" role="alert">{passwordError}</p>}{passwordNotice && <p className="action-notice" role="status">{passwordNotice}</p>}<form className="record-form" onSubmit={changePassword}><div className="record-form-grid"><label className="form-field"><span>Current password *</span><input required type="password" autoComplete="current-password" value={passwords.currentPassword} onChange={(event) => setPasswords({ ...passwords, currentPassword: event.target.value })} /></label><label className="form-field"><span>New password *</span><input required minLength="8" type="password" autoComplete="new-password" value={passwords.newPassword} onChange={(event) => setPasswords({ ...passwords, newPassword: event.target.value })} /></label><label className="form-field"><span>Confirm new password *</span><input required minLength="8" type="password" autoComplete="new-password" value={passwords.confirmPassword} onChange={(event) => setPasswords({ ...passwords, confirmPassword: event.target.value })} /></label></div><div className="record-form-actions"><button type="submit" className="small-primary">Change password</button></div></form></section>
  </>;
}

export default function RoleDashboard({ role, roleKey, subtitle, menuItems }) {
  const location = useLocation();
  const [data, setData] = useState({ Students: [], Dormitories: [], Rooms: [], Allocations: [], Requests: [], Complaints: [], Maintenance: [], AssignedDormitories: [] });
  const [apiError, setApiError] = useState("");

  useEffect(() => {
    if (!apiEnabled) return;
    apiRequest("/dashboard/data")
      .then((result) => { setData(result.data); setApiError(""); })
      .catch((error) => setApiError(error.message));
  }, [roleKey]);

  const home = roleHomes[roleKey];
  const slug = location.pathname.replace(/\/$/, "").split("/").at(-1);
  const activePage = useMemo(() => menuItems.find((item) => routeSlug(item) === decodeURIComponent(slug)) || "Overview", [menuItems, slug]);
  const heading = activePage === "Overview" ? `${role} Dashboard` : `${role} ${pageLabel(roleKey, activePage)}`;
  if (roleKey === "admin" && slug === "allocations") return <Navigate to="/admin/dormitory-management" replace />;

  async function reloadFromApi() {
    const result = await apiRequest("/dashboard/data");
    setData(result.data);
  }

  async function saveApiRecord({ page, id, draft }) {
    const path = `/dashboard/records/${encodeURIComponent(page)}${id ? `/${encodeURIComponent(id)}` : ""}`;
    await apiRequest(path, { method: id ? "PATCH" : "POST", body: draft });
    await reloadFromApi();
  }

  async function deleteApiRecord({ page, id }) {
    await apiRequest(`/dashboard/records/${encodeURIComponent(page)}/${encodeURIComponent(id)}`, { method: "DELETE" });
    await reloadFromApi();
  }

  let content;
  if (activePage === "Overview") {
    content = <Overview roleKey={roleKey} role={role} data={data} menuItems={menuItems} />;
  } else if (roleKey === "admin" && activePage === "Students") {
    content = <StudentManagement students={data.Students || []} onRefresh={reloadFromApi} />;
  } else if (roleKey === "admin" && activePage === "Staff Management") {
    content = <StaffManagement />;
  } else if (roleKey === "admin" && activePage === "Dormitory Management") {
    content = <><BlockOccupancy dormitories={data.Dormitories || []} /><DormitoryAllocation students={data.Students || []} onRefresh={reloadFromApi} /><RecordManager page="Dormitories" fields={pageFields.admin.Dormitories} records={data.Dormitories || []} title="Dormitories" description="Manage active dormitory blocks from this page." canEditRecord={(record) => !record.archived} canDeleteRecord={(record) => !record.archived} onSaveRecord={saveApiRecord} onDeleteRecord={deleteApiRecord} /><RecordManager page="Rooms" fields={pageFields.admin.Rooms} records={data.Rooms || []} title="Rooms" description="Manage the rooms and beds associated with each dormitory block." canEditRecord={(record) => !record.archived} canDeleteRecord={(record) => !record.archived} onSaveRecord={saveApiRecord} onDeleteRecord={deleteApiRecord} /></>;
  } else if (roleKey === "student" && activePage === "Complaints") {
    content = <StudentComplaintPage />;
  } else if (roleKey === "proctor" && activePage === "Complaints") {
    content = <ProctorComplaintPage />;
  } else if (roleKey === "maintenance" && activePage === "Complaints") {
    content = <MaintenanceComplaintPage />;
  } else if (roleKey === "student" && activePage === "Requests") {
    content = <StudentRequestPage />;
  } else if (roleKey === "proctor" && activePage === "Requests") {
    content = <ProctorRequestPage />;
  } else if (roleKey === "student" && activePage === "Rooms") {
    content = <RoomDetails />;
  } else if (activePage === "Reports") {
    content = <ReportsPage roleKey={roleKey} data={data} menuItems={menuItems} />;
  } else if (activePage === "Settings") {
    content = <SettingsPage roleKey={roleKey} />;
  } else {
    const fields = pageFields[roleKey][activePage];
    const pageCopy = {
      admin: {
        Students: "Search and maintain student accommodation records.", Dormitories: "Manage dormitory buildings and their supervision details.", Rooms: "Track room capacity, occupancy, and availability.", Allocations: "Review student room and bed assignments."
      },
      student: { Requests: "Send an accommodation request to your Proctor and follow its status.", Complaints: "Report a dormitory issue and review follow-up progress." },
      proctor: { Students: "Search residents and update today's attendance records.", Rooms: "Record room occupancy and inspection follow-ups.", Complaints: "Verify resident issues or reject them with a reason.", Requests: "Accept or reject requests from students in your assigned dormitory." },
      maintenance: { Maintenance: "Manage repair jobs from assignment through completion." }
    };
    const canDeleteRecord = !apiEnabled ? undefined : (record) => {
      if (roleKey === "student") return activePage === "Complaints" && record.status === "Submitted";
      if (roleKey === "maintenance") return record.status !== "Completed";
      return true;
    };
    content = <RecordManager page={activePage} fields={fields} records={data[activePage] || []} title={activePage} description={pageCopy[roleKey][activePage]} allowEdit={roleKey !== "student"} allowCreate={!(roleKey === "proctor" && ["Students", "Rooms", "Complaints"].includes(activePage))} allowDelete={!(roleKey === "proctor" && ["Students", "Rooms", "Complaints"].includes(activePage))} canDeleteRecord={canDeleteRecord} onSaveRecord={saveApiRecord} onDeleteRecord={deleteApiRecord} />;
  }

  return <DashboardLayout role={role} title={heading} subtitle={activePage === "Overview" ? subtitle : `${pageLabel(roleKey, activePage)} workspace · ${subtitle}`} menuItems={menuItems} basePath={home} activePage={activePage}><>{apiError && <p className="action-notice action-error" role="alert">{apiError}</p>}{content}</></DashboardLayout>;
}
