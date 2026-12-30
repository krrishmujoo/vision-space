import React, { useEffect, useRef, useState } from "react";
import { ArrowDownToLine, ArrowUpFromLine, Check, FileJson, LockKeyhole, RotateCcw, UserRound } from "lucide-react";
import { PROFILE_FIELDS, normalizeProfile } from "../lib/profileSchema.js";
import { listMemories } from "../knowledge/knowledgeStore.js";
import ProfileKnowledge, { appendToProfile } from "./ProfileKnowledge.jsx";

export default function ProfileStudio({ profile, onSave }) {
  const [draft, setDraft] = useState(() => normalizeProfile(profile));
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [memories, setMemories] = useState([]);
  const fileRef = useRef(null);

  useEffect(() => { setDraft(normalizeProfile(profile)); }, [profile]);
  // The profile stays fully usable if the knowledge store cannot be opened.
  useEffect(() => { listMemories().then(setMemories, () => {}); }, []);

  function updateField(key, value) {
    setDraft((current) => ({ ...current, [key]: value }));
    setNotice("");
  }

  function addKnowledge(key, memory) {
    try {
      updateField(key, appendToProfile(draft[key], memory));
      setNotice("Added to your draft. Choose Save profile to keep it.");
      setError("");
    } catch (reason) { setError(reason.message); }
  }

  function save() {
    const next = { ...normalizeProfile(draft), updatedAt: new Date().toISOString() };
    onSave(next);
    setDraft(next);
    setNotice("Your profile has been saved on this device.");
    setError("");
  }

  async function importProfile(event) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text());
      const next = normalizeProfile(parsed);
      const hasContent = PROFILE_FIELDS.some((field) => next[field.key].trim());
      if (!hasContent) throw new Error("This file does not contain any recognised profile fields.");
      if (!window.confirm("Replace the current profile draft with the contents of this file? Save your current profile first if you want to keep it.")) return;
      setDraft(next);
      setNotice("Profile imported into the editor. Review it, then choose Save profile.");
      setError("");
    } catch (reason) {
      setError(reason.message || "Could not read this profile file.");
    }
  }

  function exportProfile() {
    const payload = { ...normalizeProfile(draft), exportedAt: new Date().toISOString() };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "my-vision-space-profile.json";
    anchor.click();
    URL.revokeObjectURL(url);
  }

  const filled = PROFILE_FIELDS.filter((field) => draft[field.key].trim()).length;
  return (
    <div className="page profile-studio">
      <div className="page-intro profile-intro">
        <span className="eyebrow">YOUR PRIVATE KNOWLEDGE BASE / 001</span>
        <h1>A little more <em>about you.</em></h1>
        <p>A profile your companion can draw on. Keep facts accurate, mark plans as tentative and change anything as your life evolves.</p>
      </div>
      <div className="profile-overview">
        <div className="profile-overview-mark"><UserRound size={22}/></div>
        <div className="profile-overview-copy"><span className="eyebrow">PERSONAL PROFILE</span><strong>{filled} of {PROFILE_FIELDS.length} areas have context</strong><small>{draft.updatedAt ? "Last saved " + new Date(draft.updatedAt).toLocaleString() : "Not saved yet"}</small></div>
        <div className="profile-actions">
          <button className="quiet-action" onClick={() => fileRef.current?.click()}><ArrowUpFromLine size={15}/> Import</button>
          <button className="quiet-action" onClick={exportProfile}><ArrowDownToLine size={15}/> Export</button>
          <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={importProfile}/>
        </div>
      </div>
      <div className="profile-privacy-note"><LockKeyhole size={16}/><span>This profile is stored in this browser's local workspace. It is not written into the GitHub source code. Cloud transfer remains a separate, explicit action; anything you add from a document becomes part of the profile and is included in it.</span></div>
      <div className="profile-fields">
        {PROFILE_FIELDS.map((field, index) => (
          <section className="profile-field" key={field.key}>
            <div className="profile-field-heading"><span className="eyebrow">{String(index + 1).padStart(2, "0")} / {field.eyebrow}</span><label htmlFor={"profile-" + field.key}>{field.label}</label><p>{field.hint}</p></div>
            <textarea id={"profile-" + field.key} rows={field.rows} value={draft[field.key]} onChange={(event) => updateField(field.key, event.target.value)} placeholder={field.placeholder}/>
            <ProfileKnowledge field={field} text={draft[field.key]} memories={memories} onAdd={(memory) => addKnowledge(field.key, memory)}/>
          </section>
        ))}
      </div>
      {notice && <div className="profile-notice" role="status"><Check size={15}/>{notice}</div>}
      {error && <div className="profile-error" role="alert">{error}</div>}
      <div className="profile-savebar"><span className="eyebrow">PRIVATE TO THIS BROWSER PROFILE UNTIL YOU EXPORT OR SYNC IT</span><button className="button-primary" onClick={save}><Check size={15}/> Save profile</button></div>
    </div>
  );
}
