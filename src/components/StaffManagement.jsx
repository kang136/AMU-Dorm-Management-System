import { useEffect, useState } from "react";
import { KeyRound, Pencil, Plus, Save, UserRoundCheck, UserRoundX, X } from "lucide-react";
import { apiRequest } from "../lib/api";

const blankDraft = { role: "proctor", username: "", name: "", email: "", phone: "", blocks: [], password: "", confirmPassword: "" };
const validUsername = (value) => /^[a-z0-9]{3,40}$/.test(value) && /[a-z]/.test(value) && /[0-9]/.test(value);

export default function StaffManagement() {
  const [staff, setStaff] = useState([]);
  const [blocks, setBlocks] = useState([]);
  const [draft, setDraft] = useState(null);
  const [editing, setEditing] = useState(null);
  const [resetFor, setResetFor] = useState(null);
  const [reset, setReset] = useState({ password: "", confirmPassword: "" });
  const [notice, setNotice] = useState({ error: false, text: "" });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  async function refresh() {
    setLoading(true);
    try {
      const result = await apiRequest("/dashboard/staff");
      setStaff(result.staff);
      setBlocks(result.blocks);
      setNotice({ error: false, text: "" });
    } catch (error) {
      setNotice({ error: true, text: error.message });
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let active = true;
    apiRequest("/dashboard/staff")
      .then((result) => { if (active) { setStaff(result.staff); setBlocks(result.blocks); } })
      .catch((error) => { if (active) setNotice({ error: true, text: error.message }); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  function startCreate(role) {
    setEditing(null);
    setDraft({ ...blankDraft, role, blocks: role === "proctor" && blocks[0] ? [blocks[0].code] : [] });
    setNotice({ error: false, text: "" });
  }

  function startEdit(person, active = person.active) {
    setEditing(person.id);
    setDraft({ role: person.role, username: person.username || "", name: person.name, email: person.email || "", phone: person.phone || "", blocks: [...person.blocks], active, password: "", confirmPassword: "" });
    setNotice({ error: false, text: "" });
  }

  function toggleBlock(code) {
    setDraft((current) => ({ ...current, blocks: current.role === "proctor"
      ? [code]
      : current.blocks.includes(code) ? current.blocks.filter((item) => item !== code) : [...current.blocks, code] }));
  }

  async function save(event) {
    event.preventDefault();
    if (!validUsername(draft.username)) {
      setNotice({ error: true, text: "Use 3–40 lowercase letters and numbers, including at least one of each." });
      return;
    }
    setSaving(true);
    setNotice({ error: false, text: "" });
    try {
      if (editing) {
        await apiRequest(`/dashboard/staff/${encodeURIComponent(editing)}`, { method: "PATCH", body: { name: draft.name, email: draft.email, username: draft.username, phone: draft.phone, blocks: draft.blocks, active: draft.active } });
      } else {
        await apiRequest("/dashboard/staff", { method: "POST", body: draft });
      }
      setDraft(null);
      setEditing(null);
      setNotice({ error: false, text: editing ? "Staff account updated." : "Staff account created." });
      await refresh();
    } catch (error) {
      setNotice({ error: true, text: error.message });
    } finally {
      setSaving(false);
    }
  }

  async function setActive(person, active) {
    if (!validUsername(person.username || "")) {
      startEdit(person, active);
      setNotice({ error: true, text: "Assign a username with lowercase letters and a number to save this change." });
      return;
    }
    try {
      await apiRequest(`/dashboard/staff/${encodeURIComponent(person.id)}`, { method: "PATCH", body: { name: person.name, username: person.username, phone: person.phone, blocks: person.blocks, active } });
      setNotice({ error: false, text: `${person.name}'s account ${active ? "activated" : "deactivated"}.` });
      await refresh();
    } catch (error) { setNotice({ error: true, text: error.message }); }
  }

  async function resetPassword(event) {
    event.preventDefault();
    if (reset.password !== reset.confirmPassword || reset.password.length < 8) {
      setNotice({ error: true, text: "Enter matching passwords with at least 8 characters." });
      return;
    }
    try {
      await apiRequest(`/dashboard/staff/${encodeURIComponent(resetFor.id)}/password`, { method: "PATCH", body: reset });
      setNotice({ error: false, text: `Password reset for ${resetFor.name}.` });
      setResetFor(null);
      setReset({ password: "", confirmPassword: "" });
    } catch (error) { setNotice({ error: true, text: error.message }); }
  }

  const groups = [["proctor", "Proctors"], ["maintenance", "Maintenance Staff"]];
  return <>
    <div className="page-intro"><h3>Proctor &amp; Maintenance Staff</h3><p>Create staff login accounts and assign them to the dormitory blocks they support.</p></div>
    {notice.text && <p className={`action-notice ${notice.error ? "action-error" : ""}`} role={notice.error ? "alert" : "status"}>{notice.text}</p>}
    {draft && <section className="dashboard-panel staff-editor"><div className="panel-heading"><div><h3>{editing ? "Edit staff account" : `Add ${draft.role === "proctor" ? "Proctor" : "Maintenance Staff"}`}</h3><p>Staff members sign in with the username and password entered here.</p></div><button className="icon-action" type="button" aria-label="Close form" onClick={() => { setDraft(null); setEditing(null); }}><X size={17} /></button></div>
      <form className="record-form" onSubmit={save}><div className="record-form-grid">
        {!editing && <label className="form-field"><span>Staff role *</span><select value={draft.role} onChange={(event) => setDraft({ ...draft, role: event.target.value, blocks: event.target.value === "proctor" && blocks[0] ? [blocks[0].code] : [] })}><option value="proctor">Proctor</option><option value="maintenance">Maintenance Staff</option></select></label>}
        <label className="form-field"><span>Full name *</span><input required maxLength="160" value={draft.name} onChange={(event) => setDraft({ ...draft, name: event.target.value })} /></label>
        <label className="form-field"><span>Email *</span><input required type="email" maxLength="254" value={draft.email} onChange={(event) => setDraft({ ...draft, email: event.target.value })} /></label>
        <label className="form-field"><span>Username *</span><input required minLength="3" maxLength="40" pattern="(?=.*[a-z])(?=.*[0-9])[a-z0-9]{3,40}" title="Use lowercase letters and numbers, including at least one of each." value={draft.username} onChange={(event) => setDraft({ ...draft, username: event.target.value })} autoCapitalize="none" autoCorrect="off" spellCheck={false} /><small>Lowercase letters and numbers, for example proctor01.</small></label>
        {editing && <label className="form-field"><span>Account status</span><select value={draft.active ? "active" : "disabled"} onChange={(event) => setDraft({ ...draft, active: event.target.value === "active" })}><option value="active">Active</option><option value="disabled">Disabled</option></select></label>}
        <label className="form-field"><span>Phone number</span><input type="tel" maxLength="40" value={draft.phone} onChange={(event) => setDraft({ ...draft, phone: event.target.value })} /></label>
        {!editing && <><label className="form-field"><span>Password *</span><input required minLength="8" type="password" autoComplete="new-password" value={draft.password} onChange={(event) => setDraft({ ...draft, password: event.target.value })} /></label><label className="form-field"><span>Confirm password *</span><input required minLength="8" type="password" autoComplete="new-password" value={draft.confirmPassword} onChange={(event) => setDraft({ ...draft, confirmPassword: event.target.value })} /></label></>}
        <fieldset className="form-field form-field-wide block-picker">
          <legend>Assigned block{draft.role === "maintenance" ? "s" : ""} *</legend>
          <p>{draft.role === "proctor" ? "Choose one block for this Proctor." : "Choose one or more blocks for this staff member."}</p>
          <div className="block-options">{blocks.map((block) => <label className={`block-option ${draft.blocks.includes(block.code) ? "is-selected" : ""}`} key={block.code}>
            <input type={draft.role === "proctor" ? "radio" : "checkbox"} name="staff-block" checked={draft.blocks.includes(block.code)} onChange={() => toggleBlock(block.code)} />
            <span><strong>{block.name}</strong><small>{block.genderPolicy === "mixed" ? "Mixed" : `${block.genderPolicy.charAt(0).toUpperCase()}${block.genderPolicy.slice(1)} students`}</small></span>
          </label>)}</div>
        </fieldset>
      </div><div className="record-form-actions"><button type="button" className="secondary-button" onClick={() => { setDraft(null); setEditing(null); }}>Cancel</button><button className="small-primary" type="submit" disabled={saving}>{saving ? "Saving…" : <><Save size={15} /> {editing ? "Save changes" : "Create account"}</>}</button></div></form>
    </section>}
    {resetFor && <section className="dashboard-panel staff-editor"><div className="panel-heading"><div><h3>Reset password for {resetFor.name}</h3><p>The current password is never displayed.</p></div></div><form className="record-form" onSubmit={resetPassword}><div className="record-form-grid"><label className="form-field"><span>New password *</span><input required minLength="8" type="password" autoComplete="new-password" value={reset.password} onChange={(event) => setReset({ ...reset, password: event.target.value })} /></label><label className="form-field"><span>Confirm new password *</span><input required minLength="8" type="password" autoComplete="new-password" value={reset.confirmPassword} onChange={(event) => setReset({ ...reset, confirmPassword: event.target.value })} /></label></div><div className="record-form-actions"><button className="secondary-button" type="button" onClick={() => setResetFor(null)}>Cancel</button><button className="small-primary" type="submit"><KeyRound size={15} /> Reset password</button></div></form></section>}
    {loading ? <section className="dashboard-panel"><p className="empty-state">Loading staff accounts…</p></section> : groups.map(([role, title]) => <section className="dashboard-panel record-manager staff-list-panel" key={role}>
      <div className="panel-heading"><div><h3>{title}</h3><p>{role === "proctor" ? "Each Proctor is assigned to exactly one block." : "Maintenance Staff only receive reports from their assigned blocks."}</p></div><button className="small-primary" type="button" onClick={() => startCreate(role)}><Plus size={15} /> Add {role === "proctor" ? "Proctor" : "Staff"}</button></div>
      <div className="table-scroll"><table className="data-table"><thead><tr><th>Name</th><th>Username</th><th>Email</th><th>Assigned blocks</th><th>Phone</th><th>Account</th><th>Actions</th></tr></thead><tbody>{staff.filter((person) => person.role === role).map((person) => <tr key={person.id}><td><strong>{person.name}</strong></td><td>{person.username}</td><td>{person.email || "—"}</td><td>{person.blocks.join(", ") || "Unassigned"}</td><td>{person.phone || "—"}</td><td><span className={`status-pill ${person.active ? "active" : "neutral"}`}>{person.active ? "Active" : "Disabled"}</span></td><td className="row-actions staff-actions"><button className="icon-action" title="Edit account" aria-label={`Edit ${person.name}`} onClick={() => startEdit(person)}><Pencil size={15} /></button><button className="icon-action" title="Reset password" aria-label={`Reset ${person.name} password`} onClick={() => { setResetFor(person); setReset({ password: "", confirmPassword: "" }); }}><KeyRound size={15} /></button><button className="icon-action" title={person.active ? "Deactivate account" : "Activate account"} aria-label={`${person.active ? "Deactivate" : "Activate"} ${person.name}`} onClick={() => setActive(person, !person.active)}>{person.active ? <UserRoundX size={15} /> : <UserRoundCheck size={15} />}</button></td></tr>)}</tbody></table>{staff.filter((person) => person.role === role).length === 0 && <p className="empty-state">No {title.toLowerCase()} have been added yet.</p>}</div>
    </section>)}
  </>;
}
