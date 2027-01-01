import { useState } from "react";
import { apiRequest } from "../lib/api";
import BedAvailability from "./BedAvailability";

export default function DormitoryAllocation({ students, onRefresh }) {
  const [studentId, setStudentId] = useState("");
  const [bedId, setBedId] = useState("");
  const [version, setVersion] = useState(0);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState(false);
  const [saving, setSaving] = useState(false);
  const student = students.find((item) => item.id === studentId);
  const active = students.filter((item) => String(item.accountStatus).toLowerCase() === "active");
  async function allocate(event) {
    event.preventDefault();
    if (!student || !bedId) return;
    setSaving(true);
    try {
      await apiRequest(`/dashboard/students/${encodeURIComponent(student.id)}/allocation`, { method: "POST", body: { bedId } });
      setError(false);
      setNotice("Bed allocation saved.");
      setBedId("");
      setStudentId("");
      setVersion((current) => current + 1);
      await onRefresh();
    } catch (requestError) {
      setError(true);
      setNotice(requestError.message);
      setBedId("");
      setVersion((current) => current + 1);
    } finally { setSaving(false); }
  }
  return <section className="dashboard-panel">
    <div className="panel-heading"><div><h3>Bed occupancy and allocation</h3><p>Inspect beds or assign an active student to an available bed.</p></div></div>
    {notice && <p className={`action-notice ${error ? "action-error" : ""}`} role={error ? "alert" : "status"}>{notice}</p>}
    <form className="record-form" onSubmit={allocate}>
      <label className="form-field"><span>Student for allocation or transfer</span><select value={studentId} onChange={(event) => { setStudentId(event.target.value); setBedId(""); setNotice(""); }}><option value="">Browse all blocks</option>{active.map((item) => <option key={item.id} value={item.id}>{item.name} · {item.id}</option>)}</select></label>
      <BedAvailability key={`${studentId}-${version}`} sex={student?.sex?.toLowerCase() || "all"} value={bedId} onChange={student ? setBedId : undefined} />
      {student && <div className="record-form-actions"><button type="submit" className="small-primary" disabled={!bedId || saving}>{saving ? "Saving…" : "Save allocation"}</button></div>}
    </form>
  </section>;
}
