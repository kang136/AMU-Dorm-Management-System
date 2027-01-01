import { useEffect, useState } from "react";
import { Check, ClipboardList } from "lucide-react";
import { apiRequest } from "../lib/api";

const requestTypes = [
  ["room_allocation", "New room allocation"],
  ["room_transfer", "Room transfer"],
  ["bed_change", "Bed change"],
  ["roommate_change", "Roommate change"],
  ["accommodation_letter", "Accommodation letter"],
  ["leave_permission", "Leave or clearance permission"],
  ["special_accommodation", "Special accommodation"],
  ["general_support", "General support"],
  ["other", "Other"]
];

function submissionKey() {
  return globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function statusClass(status) {
  if (status === "Accepted") return "active";
  if (status === "Rejected") return "priority-high";
  return "pending";
}

function useRequests() {
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  async function refresh() {
    setLoading(true);
    try {
      const result = await apiRequest("/dashboard/requests");
      setRequests(result.requests);
      setError("");
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let active = true;
    apiRequest("/dashboard/requests")
      .then((result) => { if (active) setRequests(result.requests); })
      .catch((requestError) => { if (active) setError(requestError.message); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  return { requests, loading, error, refresh };
}

function RequestCard({ request, children }) {
  return <article className="complaint-card request-card">
    <div className="complaint-card-header">
      <div><p className="complaint-kicker">{request.id} · {request.type}</p><h4>{request.student || "My request"}</h4></div>
      <span className={`status-pill ${statusClass(request.status)}`}>{request.status}</span>
    </div>
    <p className="complaint-details">{request.details}</p>
    <div className="complaint-meta">
      {request.studentId && <span><strong>Student ID</strong> {request.studentId}</span>}
      {request.room && <span><strong>Dorm / room</strong> {request.room}</span>}
      <span><strong>Submitted</strong> {request.submitted}</span>
    </div>
    {request.response && <div className="complaint-note"><strong>Proctor response</strong><p>{request.response}</p></div>}
    {children}
  </article>;
}

export function StudentRequestPage() {
  const { requests, loading, error, refresh } = useRequests();
  const [requestType, setRequestType] = useState(requestTypes[0][0]);
  const [details, setDetails] = useState("");
  const [key, setKey] = useState(submissionKey);
  const [submitting, setSubmitting] = useState(false);
  const [notice, setNotice] = useState({ kind: "", text: "" });

  async function submit(event) {
    event.preventDefault();
    const form = event.currentTarget;
    setSubmitting(true);
    setNotice({ kind: "", text: "" });
    try {
      await apiRequest("/dashboard/requests", {
        method: "POST",
        body: { requestType, details: details.trim(), submissionKey: key }
      });
      setNotice({ kind: "success", text: "Request submitted to the Proctor. You can follow its status below." });
      setRequestType(requestTypes[0][0]);
      setDetails("");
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
    <div className="page-intro"><h3>Send a request to your Proctor</h3><p>Use this form for accommodation help. Repair problems belong on the Report issues page.</p></div>
    <section className="dashboard-panel complaint-form-panel">
      <div className="panel-heading"><div><h3>New request</h3><p>The Proctor for your dormitory will review it.</p></div><ClipboardList size={19} /></div>
      {notice.text && <p className={`action-notice ${notice.kind === "error" ? "action-error" : ""}`} role={notice.kind === "error" ? "alert" : "status"}>{notice.text}</p>}
      <form className="record-form complaint-form" onSubmit={submit}>
        <div className="record-form-grid">
          <label className="form-field form-field-wide"><span>Request type *</span><select required value={requestType} onChange={(event) => setRequestType(event.target.value)}>{requestTypes.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
          <label className="form-field form-field-wide"><span>What do you need? *</span><textarea required maxLength="5000" rows="4" value={details} onChange={(event) => setDetails(event.target.value)} placeholder="Describe your request and include any information the Proctor should know." /></label>
        </div>
        <div className="record-form-actions"><button className="small-primary" type="submit" disabled={submitting}>{submitting ? "Submitting…" : <><ClipboardList size={15} /> Submit request</>}</button></div>
      </form>
    </section>
    <section className="dashboard-panel complaint-history-panel">
      <div className="panel-heading"><div><h3>My request history</h3><p>Track when the Proctor receives and reviews your requests.</p></div></div>
      {error && <p className="action-notice action-error" role="alert">{error}</p>}
      {loading ? <p className="empty-state">Loading requests…</p> : requests.length ? <div className="complaint-list">{requests.map((request) => <RequestCard key={request.id} request={request} />)}</div> : <p className="empty-state">You have not submitted any requests yet.</p>}
    </section>
  </>;
}

export function ProctorRequestPage() {
  const { requests, loading, error, refresh } = useRequests();
  const [responses, setResponses] = useState({});
  const [decisions, setDecisions] = useState({});
  const [busyId, setBusyId] = useState("");
  const [notice, setNotice] = useState("");

  async function review(request) {
    const decision = decisions[request.id] || "";
    const response = String(responses[request.id] ?? request.response ?? "").trim();
    if (!["accepted", "rejected"].includes(decision) || !response) return;
    setBusyId(request.id);
    setNotice("");
    try {
      await apiRequest(`/dashboard/requests/${encodeURIComponent(request.id)}/review`, { method: "PATCH", body: { decision, response } });
      setNotice(`${request.id} ${decision}. The student can see your response.`);
      await refresh();
    } catch (requestError) {
      setNotice(requestError.message);
    } finally {
      setBusyId("");
    }
  }

  return <>
    <div className="page-intro"><h3>Student requests</h3><p>Accept or reject requests from students in your dormitory and send a response.</p></div>
    <section className="dashboard-panel complaint-history-panel">
      <div className="panel-heading"><div><h3>Requests for Proctor review</h3><p>Choose Accepted or Rejected. Students can see your decision and response in their history.</p></div><ClipboardList size={19} /></div>
      {(error || notice) && <p className={`action-notice ${error ? "action-error" : ""}`} role={error ? "alert" : "status"}>{error || notice}</p>}
      {loading ? <p className="empty-state">Loading requests…</p> : requests.length ? <div className="complaint-list">{requests.map((request) => <RequestCard key={request.id} request={request}>
        {request.status === "Submitted" && <form className="maintenance-note-form" onSubmit={(event) => { event.preventDefault(); review(request); }}>
          <label className="form-field"><span>Decision *</span><select required value={decisions[request.id] || ""} onChange={(event) => setDecisions({ ...decisions, [request.id]: event.target.value })}><option value="" disabled>Select a decision</option><option value="accepted">Accepted</option><option value="rejected">Rejected</option></select></label>
          <label className="form-field"><span>Proctor response *</span><textarea required maxLength="2000" rows="3" value={responses[request.id] ?? request.response ?? ""} onChange={(event) => setResponses({ ...responses, [request.id]: event.target.value })} placeholder="Write a short response for the student." /></label>
          <button className="small-primary" type="submit" disabled={busyId === request.id || !decisions[request.id] || !String(responses[request.id] ?? request.response ?? "").trim()}>{busyId === request.id ? "Saving…" : <><Check size={15} /> Save decision</>}</button>
        </form>}
      </RequestCard>)}</div> : <p className="empty-state">There are no student requests waiting for Proctor review.</p>}
    </section>
  </>;
}
