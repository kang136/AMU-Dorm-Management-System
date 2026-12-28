import { useMemo, useState } from "react";
import { ArrowLeftRight, ChevronLeft, ChevronRight, KeyRound, Pencil, Plus, Save, Trash2, UserRoundPlus, UserRoundX } from "lucide-react";
import { apiRequest } from "../lib/api";
import BedAvailability from "./BedAvailability";

const blankStudent = {
  studentNumber: "", fullName: "", sex: "female", department: "", yearOfStudy: "",
  batch: "", phone: "", password: "", confirmPassword: "", bedId: ""
};

export default function StudentManagement({ students, onRefresh }) {
  const [formOpen, setFormOpen] = useState(false);
  const [draft, setDraft] = useState(blankStudent);
  const [search, setSearch] = useState("");
  const [sexFilter, setSexFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [page, setPage] = useState(1);
  const pageSize = 10;
  const [notice, setNotice] = useState({ kind: "", text: "" });
  const [saving, setSaving] = useState(false);
  const [resetFor, setResetFor] = useState("");
  const [resetValues, setResetValues] = useState({ password: "", confirmPassword: "" });
  const [transferFor, setTransferFor] = useState(null);
  const [transferBed, setTransferBed] = useState("");
  const [editProfile, setEditProfile] = useState(null);
  const [bedRefresh, setBedRefresh] = useState(0);

  async function saveProfile(event) {
    event.preventDefault();
    try {
      await apiRequest(`/dashboard/students/${encodeURIComponent(editProfile.id)}/profile`, { method: "PATCH", body: editProfile });
      setEditProfile(null);
      setNotice({ kind: "success", text: "Student account details updated." });
      await onRefresh();
    } catch (error) { setNotice({ kind: "error", text: error.message }); }
  }

  const filtered = useMemo(() => {
    const query = search.toLowerCase().trim();
    return students
      .filter((student) => sexFilter === "all" || String(student.sex).toLowerCase() === sexFilter)
      .filter((student) => statusFilter === "all" || String(student.accountStatus).toLowerCase() === statusFilter)
      .filter((student) => [student.id, student.name, student.department, student.room, student.block, student.dormitory, student.phone]
        .some((value) => String(value || "").toLowerCase().includes(query)))
      .sort((left, right) => left.name.localeCompare(right.name));
  }, [students, search, sexFilter, statusFilter]);
  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const visible = filtered.slice((page - 1) * pageSize, page * pageSize);

  async function register(event) {
    event.preventDefault();
    setNotice({ kind: "", text: "" });
    if (!/^NSR\/\d{4}\/\d{2}$/i.test(draft.studentNumber.trim())) {
      setNotice({ kind: "error", text: "Student ID must use NSR/XXXX/YY format." });
      return;
    }
    if (draft.password !== draft.confirmPassword) {
      setNotice({ kind: "error", text: "Password and Confirm Password do not match." });
      return;
    }
    setSaving(true);
    try {
      await apiRequest("/dashboard/students", { method: "POST", body: draft });
      setDraft(blankStudent);
      setFormOpen(false);
      setSexFilter(draft.sex === "other" ? "all" : draft.sex);
      setSearch(draft.studentNumber.trim());
      setStatusFilter("all");
      setPage(1);
      setNotice({ kind: "success", text: `Student account ${draft.studentNumber.toUpperCase()} created and room allocation saved.` });
      await onRefresh();
    } catch (error) {
      setNotice({ kind: "error", text: error.message });
      setDraft((current) => ({ ...current, bedId: "" }));
      setBedRefresh((current) => current + 1);
    } finally {
      setSaving(false);
    }
  }

  async function setAccountStatus(student, active) {
    setNotice({ kind: "", text: "" });
    try {
      await apiRequest(`/dashboard/students/${encodeURIComponent(student.id)}/status`, { method: "PATCH", body: { active } });
      setNotice({ kind: "success", text: `${student.id} account ${active ? "activated" : "deactivated"}.` });
      await onRefresh();
    } catch (error) {
      setNotice({ kind: "error", text: error.message });
    }
  }

  async function resetPassword(student) {
    if (resetValues.password !== resetValues.confirmPassword || resetValues.password.length < 8) {
      setNotice({ kind: "error", text: "Enter matching passwords with at least 8 characters." });
      return;
    }
    try {
      await apiRequest(`/dashboard/students/${encodeURIComponent(student.id)}/password`, { method: "PATCH", body: resetValues });
      setNotice({ kind: "success", text: `Password for ${student.id} was reset.` });
      setResetFor("");
      setResetValues({ password: "", confirmPassword: "" });
    } catch (error) {
      setNotice({ kind: "error", text: error.message });
    }
  }

  async function removeStudent(student) {
    if (!window.confirm(`Remove ${student.name} (${student.id}) and release their current bed? Their historical records will be kept.`)) return;
    try {
      await apiRequest(`/dashboard/records/Students/${encodeURIComponent(student.id)}`, { method: "DELETE" });
      setNotice({ kind: "success", text: `${student.id} was removed. Their account is disabled and their bed is free.` });
      await onRefresh();
    } catch (error) {
      setNotice({ kind: "error", text: error.message });
    }
  }

  function openTransfer(student) {
    setTransferFor(student);
    setTransferBed("");
    setNotice({ kind: "", text: "" });
  }

  async function saveTransfer(event) {
    event.preventDefault();
    if (!transferFor || !transferBed) return;
    setSaving(true);
    try {
      const result = await apiRequest(`/dashboard/students/${encodeURIComponent(transferFor.id)}/allocation`, { method: "POST", body: { bedId: transferBed } });
      setNotice({ kind: "success", text: `${transferFor.id} is now allocated to ${result.room} in ${result.dormitory}.` });
      setTransferFor(null);
      setTransferBed("");
      await onRefresh();
    } catch (error) {
      setNotice({ kind: "error", text: error.message });
      setTransferBed("");
      setBedRefresh((current) => current + 1);
    } finally {
      setSaving(false);
    }
  }

  return <section className="dashboard-panel record-manager">
    <div className="panel-heading"><div><h3>Student accounts</h3><p>Register students with secure login credentials and an eligible available bed.</p></div><button className="small-primary" onClick={() => { setFormOpen(!formOpen); setNotice({ kind: "", text: "" }); }}><Plus size={16} /> Add Student</button></div>
    {notice.text && <p className={`action-notice ${notice.kind === "error" ? "action-error" : ""}`} role={notice.kind === "error" ? "alert" : "status"}>{notice.text}</p>}
    {formOpen && <form className="record-form student-registration-form" onSubmit={register}>
      <div className="record-form-heading"><h4>New student account</h4><UserRoundPlus size={18} /></div>
      <div className="record-form-grid">
        <label className="form-field"><span>Student ID *</span><input required pattern="NSR/[0-9]{4}/[0-9]{2}" title="Use NSR/XXXX/YY, for example NSR/0001/19" value={draft.studentNumber} onChange={(event) => setDraft({ ...draft, studentNumber: event.target.value })} placeholder="NSR/0001/19" /></label>
        <label className="form-field"><span>Full name *</span><input required maxLength="160" value={draft.fullName} onChange={(event) => setDraft({ ...draft, fullName: event.target.value })} /></label>
        <label className="form-field"><span>Sex *</span><select required value={draft.sex} onChange={(event) => { setDraft({ ...draft, sex: event.target.value, bedId: "" }); setSexFilter(event.target.value === "other" ? "all" : event.target.value); }}><option value="female">Female</option><option value="male">Male</option></select></label>
        <label className="form-field"><span>Department *</span><input required maxLength="160" value={draft.department} onChange={(event) => setDraft({ ...draft, department: event.target.value })} /></label>
        <label className="form-field"><span>Year of study *</span><input required type="number" min="1" max="12" step="1" value={draft.yearOfStudy} onChange={(event) => setDraft({ ...draft, yearOfStudy: event.target.value })} /></label>
        <label className="form-field"><span>Batch *</span><input required maxLength="40" value={draft.batch} onChange={(event) => setDraft({ ...draft, batch: event.target.value })} /></label>
        <label className="form-field"><span>Phone number *</span><input required type="tel" maxLength="40" value={draft.phone} onChange={(event) => setDraft({ ...draft, phone: event.target.value })} /></label>
        <label className="form-field"><span>Password *</span><input required type="password" minLength="8" autoComplete="new-password" value={draft.password} onChange={(event) => setDraft({ ...draft, password: event.target.value })} /></label>
        <label className="form-field"><span>Confirm password *</span><input required type="password" minLength="8" autoComplete="new-password" value={draft.confirmPassword} onChange={(event) => setDraft({ ...draft, confirmPassword: event.target.value })} /></label>
      </div>
      <BedAvailability key={`${draft.sex}-${bedRefresh}`} sex={draft.sex} value={draft.bedId} onChange={(bedId) => setDraft((current) => ({ ...current, bedId }))} />
      <div className="record-form-actions"><button type="button" className="secondary-button" onClick={() => setFormOpen(false)}>Cancel</button><button className="small-primary" type="submit" disabled={saving || !draft.bedId}>{saving ? "Creating…" : <><Save size={15} /> Create student account</>}</button></div>
    </form>}
    <div className="student-filter-row"><div className="student-sex-tabs" role="group" aria-label="Filter students by sex">{[["all", "All students"], ["male", "Male"], ["female", "Female"]].map(([value, label]) => <button type="button" className={sexFilter === value ? "selected" : ""} key={value} onClick={() => { setSexFilter(value); setPage(1); }}>{label}</button>)}</div><label className="form-field student-status-filter"><span>Account</span><select value={statusFilter} onChange={(event) => { setStatusFilter(event.target.value); setPage(1); }}><option value="all">All</option><option value="active">Active</option><option value="disabled">Disabled</option></select></label></div>
    <label className="table-search"><input aria-label="Search students" placeholder="Search ID, name, department, block, floor, dormitory…" value={search} onChange={(event) => { setSearch(event.target.value); setPage(1); }} /></label>
    <div className="table-scroll"><table className="data-table student-table"><thead><tr><th>Student ID</th><th>Name</th><th>Sex</th><th>Department</th><th>Year</th><th>Batch</th><th>Phone</th><th>Block</th><th>Floor</th><th>Dormitory / room</th><th>Account</th><th>Actions</th></tr></thead><tbody>
      {visible.map((student) => <tr key={student.id}><td><strong>{student.id}</strong></td><td>{student.name}</td><td>{student.sex}</td><td>{student.department}</td><td>{student.year}</td><td>{student.batch}</td><td>{student.phone}</td><td>{student.block}</td><td>{student.floor}</td><td>{student.dormitory} · {student.room}</td><td><span className={`status-pill ${String(student.accountStatus).toLowerCase() === "active" ? "active" : "pending"}`}>{student.accountStatus}</span></td><td className="row-actions account-actions"><button className="icon-action" title="Edit account details" aria-label={`Edit ${student.id} account details`} onClick={() => setEditProfile({ id: student.id, name: student.name, email: student.email || "", phone: student.phone || "" })}><Pencil size={16} /></button><button className="icon-action" title="Transfer room or bed" aria-label={`Transfer ${student.id} room or bed`} onClick={() => openTransfer(student)}><ArrowLeftRight size={16} /></button><button className="icon-action" title="Reset password" aria-label={`Reset ${student.id} password`} onClick={() => { setResetFor(resetFor === student.id ? "" : student.id); setResetValues({ password: "", confirmPassword: "" }); }}><KeyRound size={16} /></button><button className="icon-action" title={String(student.accountStatus).toLowerCase() === "active" ? "Deactivate account" : "Activate account"} aria-label={`${String(student.accountStatus).toLowerCase() === "active" ? "Deactivate" : "Activate"} ${student.id}`} onClick={() => setAccountStatus(student, String(student.accountStatus).toLowerCase() !== "active")}>{String(student.accountStatus).toLowerCase() === "active" ? <UserRoundX size={16} /> : <UserRoundPlus size={16} />}</button><button className="icon-action delete-action" title="Remove student and release bed" aria-label={`Remove ${student.id}`} onClick={() => removeStudent(student)}><Trash2 size={16} /></button></td></tr>)}
    </tbody></table>{visible.length === 0 && <p className="empty-state">No matching student accounts.</p>}</div>
    {filtered.length > pageSize && <div className="pagination-controls"><span>Showing {(page - 1) * pageSize + 1}–{Math.min(page * pageSize, filtered.length)} of {filtered.length}</span><button type="button" disabled={page === 1} onClick={() => setPage(page - 1)}><ChevronLeft size={15} /> Previous</button><span>Page {page} of {totalPages}</span><button type="button" disabled={page === totalPages} onClick={() => setPage(page + 1)}>Next <ChevronRight size={15} /></button></div>}
    {transferFor && <form className="record-form student-reset-form" onSubmit={saveTransfer}><div className="record-form-heading"><h4>Transfer allocation for {transferFor.name}</h4><button type="button" className="icon-action" aria-label="Close transfer form" onClick={() => setTransferFor(null)}>×</button></div><BedAvailability key={`${transferFor.id}-${bedRefresh}`} sex={transferFor.sex.toLowerCase()} value={transferBed} onChange={setTransferBed} /><div className="record-form-actions"><button type="button" className="secondary-button" onClick={() => setTransferFor(null)}>Cancel</button><button type="submit" className="small-primary" disabled={saving || !transferBed}>{saving ? "Saving…" : <><ArrowLeftRight size={15} /> Save transfer</>}</button></div></form>}
    {editProfile && <form className="record-form student-reset-form" onSubmit={saveProfile}><div className="record-form-heading"><h4>Edit account {editProfile.id}</h4></div><div className="record-form-grid">
      <label className="form-field"><span>Full name *</span><input required maxLength="160" value={editProfile.name} onChange={(event) => setEditProfile({ ...editProfile, name: event.target.value })} /></label>
      <label className="form-field"><span>Email *</span><input required type="email" value={editProfile.email} onChange={(event) => setEditProfile({ ...editProfile, email: event.target.value })} /></label>
      <label className="form-field"><span>Phone number</span><input type="tel" maxLength="40" value={editProfile.phone} onChange={(event) => setEditProfile({ ...editProfile, phone: event.target.value })} /></label>
      </div><div className="record-form-actions"><button type="button" className="secondary-button" onClick={() => setEditProfile(null)}>Cancel</button><button type="submit" className="small-primary"><Save size={15} /> Save account</button></div></form>}
    {resetFor && <form className="record-form student-reset-form" onSubmit={(event) => { event.preventDefault(); const student = students.find((item) => item.id === resetFor); if (student) resetPassword(student); }}><div className="record-form-heading"><h4>Reset password for {resetFor}</h4></div><div className="record-form-grid"><label className="form-field"><span>New password *</span><input required minLength="8" type="password" autoComplete="new-password" value={resetValues.password} onChange={(event) => setResetValues({ ...resetValues, password: event.target.value })} /></label><label className="form-field"><span>Confirm new password *</span><input required minLength="8" type="password" autoComplete="new-password" value={resetValues.confirmPassword} onChange={(event) => setResetValues({ ...resetValues, confirmPassword: event.target.value })} /></label></div><div className="record-form-actions"><button type="button" className="secondary-button" onClick={() => setResetFor("")}>Cancel</button><button type="submit" className="small-primary"><KeyRound size={15} /> Reset password</button></div></form>}
  </section>;
}
