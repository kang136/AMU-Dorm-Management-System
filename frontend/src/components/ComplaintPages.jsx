import { useEffect, useState } from "react";
import { Check, Download, ImagePlus, ShieldAlert, Wrench, X } from "lucide-react";
import { apiBlob, apiRequest } from "../lib/api";

const categories = [
  "Lighting", "Door", "Locker", "Bathroom", "Water Supply", "Electricity",
  "Furniture", "Window", "Cleanliness", "Other"
];

function submissionKey() {
  return globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function statusClass(status) {
  const normalized = String(status || "").toLowerCase();
  if (normalized === "resolved") return "active";
  if (normalized === "rejected") return "priority-high";
  if (normalized === "under review") return "progress";
  return "pending";
}

function ComplaintPhoto({ id, hasPhoto }) {
  const [url, setUrl] = useState("");
  const [error, setError] = useState("");
  useEffect(() => {
    if (!hasPhoto) return undefined;
    let currentUrl = "";
    apiBlob(`/dashboard/complaints/${encodeURIComponent(id)}/photo`)
      .then((blob) => {
        currentUrl = URL.createObjectURL(blob);
        setUrl(currentUrl);
      })
      .catch((requestError) => setError(requestError.message));
    return () => { if (currentUrl) URL.revokeObjectURL(currentUrl); };
  }, [hasPhoto, id]);
  if (!hasPhoto) return null;
  if (error) return <p className="complaint-photo-error">Photo unavailable: {error}</p>;
  return url ? <a className="complaint-photo-link" href={url} target="_blank" rel="noreferrer"><img className="complaint-photo" src={url} alt="Photo attached to Report Issue" />View full photo</a> : <p className="complaint-photo-loading">Loading attached photo…</p>;
}

function ComplaintCard({ complaint, children }) {
  return <article className="complaint-card">
    <div className="complaint-card-header">
      <div>
        <p className="complaint-kicker">{complaint.id} · {complaint.category}</p>
        <h4>{complaint.title}</h4>
      </div>
      <div className="complaint-badges">
        <span className={`status-pill ${statusClass(complaint.status)}`}>{complaint.status}</span>
        {complaint.status !== "Submitted" && complaint.status !== "Rejected" && <span className={`priority-pill priority-${complaint.priority.toLowerCase()}`}>{complaint.priority} priority</span>}
      </div>
    </div>
    <p className="complaint-details">{complaint.details}</p>
    <div className="complaint-meta">
      {complaint.student && <span><strong>Student</strong> {complaint.student} ({complaint.studentId})</span>}
      <span><strong>Block / room</strong> {complaint.dormitory} · Floor {complaint.floor || "—"} · {complaint.room}</span>
      <span><strong>Submitted</strong> {complaint.submitted}</span>
      {complaint.verifiedBy && <span><strong>Verified by</strong> {complaint.verifiedBy} · {complaint.verifiedAt}</span>}
      {complaint.assignedTo && <span><strong>Assigned staff</strong> {complaint.assignedTo}</span>}
    </div>
    <ComplaintPhoto id={complaint.id} hasPhoto={complaint.hasPhoto} />
    {complaint.status === "Rejected" && complaint.rejectionReason && <div className="complaint-note rejection-note"><strong>Rejection reason</strong><p>{complaint.rejectionReason}</p></div>}
    {complaint.maintenanceNote && <div className="complaint-note"><strong>Maintenance completion note</strong><p>{complaint.maintenanceNote}</p></div>}
    {complaint.workPerformed && <div className="complaint-note"><strong>Work performed</strong><p>{complaint.workPerformed}</p></div>}
    {children}
  </article>;
}

function useComplaintList() {
  const [complaints, setComplaints] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  async function refresh() {
    setLoading(true);
    try {
      const result = await apiRequest("/dashboard/complaints");
      setComplaints(result.complaints);
      setError("");
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => {
    let active = true;
    apiRequest("/dashboard/complaints")
      .then((result) => { if (active) setComplaints(result.complaints); })
      .catch((requestError) => { if (active) setError(requestError.message); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);
  return { complaints, loading, error, refresh };
}

export function StudentComplaintPage() {
  const { complaints, loading, error, refresh } = useComplaintList();
  const [room, setRoom] = useState("Checking assigned room…");
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState(categories[0]);
  const [details, setDetails] = useState("");
  const [photo, setPhoto] = useState(null);
  const [key, setKey] = useState(submissionKey);
  const [submitting, setSubmitting] = useState(false);
  const [notice, setNotice] = useState({ kind: "", text: "" });

  useEffect(() => {
    apiRequest("/dashboard/room")
      .then((result) => setRoom(result.room.room))
      .catch(() => setRoom("No room allocation on file"));
  }, []);

  async function choosePhoto(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!new Set(["image/jpeg", "image/png", "image/webp"]).has(file.type)) {
      setNotice({ kind: "error", text: "Choose a JPG, PNG, or WebP photo." });
      event.target.value = "";
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setNotice({ kind: "error", text: "The photo must be smaller than 5 MB." });
      event.target.value = "";
      return;
    }
    const dataUrl = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(new Error("The photo could not be read."));
      reader.readAsDataURL(file);
    }).catch((readError) => {
      setNotice({ kind: "error", text: readError.message });
      return "";
    });
    if (dataUrl) {
      setPhoto({ fileName: file.name, dataUrl });
      setNotice({ kind: "", text: "" });
    }
  }

  async function submit(event) {
    event.preventDefault();
    const form = event.currentTarget;
    setSubmitting(true);
    setNotice({ kind: "", text: "" });
    try {
      await apiRequest("/dashboard/complaints", {
        method: "POST",
        body: { title: title.trim(), category, details: details.trim(), photo, submissionKey: key }
      });
      setNotice({ kind: "success", text: "Report Issue submitted. You can track its status below." });
      setTitle("");
      setCategory(categories[0]);
      setDetails("");
      setPhoto(null);
      setKey(submissionKey());
      form.reset();
      await refresh();
    } catch (requestError) {
      setNotice({ kind: "error", text: requestError.message });
    } finally {
      setSubmitting(false);
    }
  }

  return <>
    <div className="page-intro"><h3>Report a dormitory problem</h3><p>Describe a real problem in your room or shared facilities. Your room and submission date are added automatically.</p></div>
    <section className="dashboard-panel complaint-form-panel">
      <div className="panel-heading"><div><h3>New Report Issue</h3><p>Assigned room: <strong>{room}</strong></p></div><ShieldAlert size={19} /></div>
      {notice.text && <p className={`action-notice ${notice.kind === "error" ? "action-error" : ""}`} role={notice.kind === "error" ? "alert" : "status"}>{notice.text}</p>}
      <form className="record-form complaint-form" onSubmit={submit}>
        <div className="record-form-grid">
          <label className="form-field"><span>Issue title *</span><input required maxLength="160" value={title} onChange={(event) => setTitle(event.target.value)} placeholder="For example: Water leaking under the sink" /></label>
          <label className="form-field"><span>Category *</span><select required value={category} onChange={(event) => setCategory(event.target.value)}>{categories.map((item) => <option key={item}>{item}</option>)}</select></label>
          <label className="form-field form-field-wide"><span>Detailed problem description *</span><textarea required maxLength="5000" rows="4" value={details} onChange={(event) => setDetails(event.target.value)} placeholder="Explain where the problem is and what is happening." /></label>
          <label className="form-field form-field-wide"><span>Photo attachment (optional, JPG / PNG / WebP, up to 5 MB)</span><input type="file" accept="image/jpeg,image/png,image/webp" onChange={choosePhoto} /></label>
        </div>
        {photo && <div className="complaint-upload-preview"><img src={photo.dataUrl} alt="Selected Report Issue attachment preview" /><span>{photo.fileName}</span><button type="button" className="icon-action" aria-label="Remove photo" onClick={() => setPhoto(null)}><X size={16} /></button></div>}
        <div className="record-form-actions"><button className="small-primary" type="submit" disabled={submitting}>{submitting ? "Submitting…" : <><ImagePlus size={15} /> Submit Report Issue</>}</button></div>
      </form>
    </section>
    <section className="dashboard-panel complaint-history-panel">
      <div className="panel-heading"><div><h3>My Report Issue history</h3><p>Follow verification, rejection, and repair updates here.</p></div></div>
      {error && <p className="action-notice action-error" role="alert">{error}</p>}
      {loading ? <p className="empty-state">Loading Report Issues…</p> : complaints.length ? <div className="complaint-list">{complaints.map((complaint) => <ComplaintCard key={complaint.id} complaint={complaint} />)}</div> : <p className="empty-state">You have not submitted any Report Issues yet.</p>}
    </section>
  </>;
}

export function ProctorComplaintPage() {
  const { complaints, loading, error, refresh } = useComplaintList();
  const [prioritiesById, setPrioritiesById] = useState({});
  const [rejecting, setRejecting] = useState("");
  const [reasons, setReasons] = useState({});
  const [busyId, setBusyId] = useState("");
  const [notice, setNotice] = useState("");
  async function verify(complaint) {
    setBusyId(complaint.id);
    setNotice("");
    try {
      await apiRequest(`/dashboard/complaints/${encodeURIComponent(complaint.id)}/verify`, {
        method: "PATCH", body: { priority: prioritiesById[complaint.id] || "medium" }
      });
      setNotice(`${complaint.id} verified and forwarded to maintenance.`);
      await refresh();
    } catch (requestError) { setNotice(requestError.message); }
    finally { setBusyId(""); }
  }
  async function reject(complaint) {
    const reason = String(reasons[complaint.id] || "").trim();
    if (!reason) return;
    setBusyId(complaint.id);
    setNotice("");
    try {
      await apiRequest(`/dashboard/complaints/${encodeURIComponent(complaint.id)}/reject`, { method: "PATCH", body: { reason } });
      setRejecting("");
      setNotice(`${complaint.id} rejected. The student will see your reason.`);
      await refresh();
    } catch (requestError) { setNotice(requestError.message); }
    finally { setBusyId(""); }
  }
  return <>
    <div className="page-intro"><h3>Report Issue verification</h3><p>Review reports from students in your assigned block before forwarding them to Maintenance Staff.</p></div>
    <section className="dashboard-panel complaint-history-panel">
      <div className="panel-heading"><div><h3>Assigned block reports</h3><p>Verify with a priority or reject with a clear reason. Status updates are shared automatically.</p></div><ShieldAlert size={19} /></div>
      {(error || notice) && <p className={`action-notice ${error ? "action-error" : ""}`} role={error ? "alert" : "status"}>{error || notice}</p>}
      {loading ? <p className="empty-state">Loading Report Issues…</p> : complaints.length ? <div className="complaint-list">{complaints.map((complaint) => <ComplaintCard key={complaint.id} complaint={complaint}>
        {complaint.status === "Submitted" && <div className="complaint-actions">
          <label className="form-field complaint-priority-field"><span>Priority</span><select value={prioritiesById[complaint.id] || "medium"} onChange={(event) => setPrioritiesById({ ...prioritiesById, [complaint.id]: event.target.value })}><option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option><option value="urgent">Urgent</option></select></label>
          <button className="small-primary" disabled={busyId === complaint.id} onClick={() => verify(complaint)}><Check size={15} /> {busyId === complaint.id ? "Saving…" : "Verify and forward"}</button>
          <button className="secondary-button reject-button" disabled={busyId === complaint.id} onClick={() => setRejecting(rejecting === complaint.id ? "" : complaint.id)}>Reject</button>
        </div>}
        {rejecting === complaint.id && <form className="reject-form" onSubmit={(event) => { event.preventDefault(); reject(complaint); }}><label className="form-field"><span>Reason for rejection *</span><textarea required maxLength="1000" rows="3" value={reasons[complaint.id] || ""} onChange={(event) => setReasons({ ...reasons, [complaint.id]: event.target.value })} /></label><div className="complaint-actions"><button type="submit" className="small-primary" disabled={busyId === complaint.id}><X size={15} /> Confirm rejection</button><button type="button" className="secondary-button" onClick={() => setRejecting("")}>Cancel</button></div></form>}
      </ComplaintCard>)}</div> : <p className="empty-state">There are no Report Issues from your assigned block.</p>}
    </section>
  </>;
}

export function MaintenanceComplaintPage() {
  const { complaints, loading, error, refresh } = useComplaintList();
  const [notes, setNotes] = useState({});
  const [busyId, setBusyId] = useState("");
  const [notice, setNotice] = useState("");
  async function resolve(complaint) {
    const workPerformed = String(notes[complaint.id]?.workPerformed || "").trim();
    const completionNote = String(notes[complaint.id]?.completionNote || "").trim();
    if (!workPerformed || !completionNote) return;
    setBusyId(complaint.id);
    setNotice("");
    try {
      await apiRequest(`/dashboard/complaints/${encodeURIComponent(complaint.id)}/resolve`, { method: "PATCH", body: { workPerformed, completionNote } });
      setNotice(`${complaint.id} marked resolved. The student and proctor were notified.`);
      await refresh();
    } catch (requestError) { setNotice(requestError.message); }
    finally { setBusyId(""); }
  }
  async function downloadReport(complaint) {
    try {
      const blob = await apiBlob(`/dashboard/complaints/${encodeURIComponent(complaint.id)}/workplace-report.pdf`);
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `AMU-maintenance-${complaint.id}.pdf`;
      link.click();
      URL.revokeObjectURL(url);
    } catch (requestError) { setNotice(requestError.message); }
  }
  return <>
    <div className="page-intro"><h3>Verified Report Issues</h3><p>Work on reports verified for your assigned blocks, then record the repair before marking them resolved.</p></div>
    <section className="dashboard-panel complaint-history-panel">
      <div className="panel-heading"><div><h3>Maintenance queue</h3><p>Only reports verified for your assigned blocks are routed here.</p></div><Wrench size={19} /></div>
      {(error || notice) && <p className={`action-notice ${error ? "action-error" : ""}`} role={error ? "alert" : "status"}>{error || notice}</p>}
      {loading ? <p className="empty-state">Loading maintenance work…</p> : complaints.length ? <div className="complaint-list">{complaints.map((complaint) => <ComplaintCard key={complaint.id} complaint={complaint}>
        {complaint.status === "Under Review" && <form className="maintenance-note-form" onSubmit={(event) => { event.preventDefault(); resolve(complaint); }}><label className="form-field"><span>Work performed *</span><textarea required maxLength="3000" rows="3" value={notes[complaint.id]?.workPerformed || ""} onChange={(event) => setNotes({ ...notes, [complaint.id]: { ...notes[complaint.id], workPerformed: event.target.value } })} placeholder="Describe the repair and parts replaced." /></label><label className="form-field"><span>Completion notes *</span><textarea required maxLength="2000" rows="2" value={notes[complaint.id]?.completionNote || ""} onChange={(event) => setNotes({ ...notes, [complaint.id]: { ...notes[complaint.id], completionNote: event.target.value } })} placeholder="Add final checks or follow-up details." /></label><button className="small-primary" type="submit" disabled={busyId === complaint.id}>{busyId === complaint.id ? "Saving…" : <><Check size={15} /> Mark resolved</>}</button></form>}
        {complaint.status === "Resolved" && <div className="maintenance-report-actions"><span>Completed {complaint.resolvedAt || complaint.completed || ""}</span><button className="secondary-button" type="button" onClick={() => downloadReport(complaint)}><Download size={15} /> Download workplace report</button></div>}
      </ComplaintCard>)}</div> : <p className="empty-state">No verified Report Issues are assigned to you.</p>}
    </section>
  </>;
}
