import React, { useEffect, useState } from "react";
import { Cloud, CloudDownload, CloudUpload, LockKeyhole, LogIn, LogOut, ShieldCheck, X } from "lucide-react";
import { getCloudSession, getCloudUser, isCloudConfigured, loadWorkspaceFromCloud, saveWorkspaceToCloud, signIn, signOut, signUp } from "../lib/cloudSync.js";

export default function CloudSyncPanel({ workspace, onClose, onRestore }) {
  const [user, setUser] = useState(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const configured = isCloudConfigured();
  useEffect(() => { if (configured) getCloudSession().then((session) => session ? getCloudUser(session) : null).then(setUser).catch((reason) => setError(reason.message)); }, [configured]);

  async function authenticate(mode, event) {
    event.preventDefault(); setBusy(true); setError(""); setMessage("");
    try {
      if (mode === "signup") {
        const result = await signUp(email.trim(), password);
        if (result.confirmationRequired) { setUser(null); setMessage("Account created. Check your email to confirm it, then sign in here."); }
        else { setUser(result.user); setMessage("Account created and connected."); }
      } else {
        const session = await signIn(email.trim(), password);
        setUser(session.user || await getCloudUser(session)); setMessage("Signed in. Your cloud workspace is ready.");
      }
    } catch (reason) { setError(reason.message); }
    finally { setBusy(false); }
  }
  async function pushWorkspace() {
    if (!window.confirm("Upload this device's current Vision Space workspace to your cloud account? This replaces the previous cloud snapshot.")) return;
    setBusy(true); setError(""); setMessage("");
    try { const result = await saveWorkspaceToCloud(workspace); setMessage("Workspace snapshot uploaded at " + new Date(result.savedAt).toLocaleString() + ". Media files remain local."); }
    catch (reason) { setError(reason.message); }
    finally { setBusy(false); }
  }
  async function restoreWorkspace() {
    if (!window.confirm("Replace this browser's current workspace with the cloud snapshot? Export a local backup first if you want to keep both.")) return;
    setBusy(true); setError(""); setMessage("");
    try { const result = await loadWorkspaceFromCloud(); if (!result) setMessage("No cloud snapshot exists yet. Upload this device's workspace first."); else onRestore(result.payload); }
    catch (reason) { setError(reason.message); }
    finally { setBusy(false); }
  }
  async function disconnect() { setBusy(true); await signOut(); setUser(null); setBusy(false); setMessage("Signed out. Your local workspace remains on this device."); }

  return (
    <div className="cloud-backdrop" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <aside className="cloud-panel" role="dialog" aria-modal="true" aria-label="Cloud sync settings">
        <header className="cloud-head"><span className="companion-symbol"><Cloud size={23}/></span><div><span className="eyebrow">OPTIONAL CROSS-DEVICE STORAGE</span><h2>Cloud sync</h2></div><button className="icon-btn" onClick={onClose} aria-label="Close cloud sync"><X size={18}/></button></header>
        <div className="cloud-content">
          <div className="cloud-explainer"><ShieldCheck size={18}/><p>Your local workspace stays the source of truth until you explicitly upload or restore. No silent overwrites and no paid AI service.</p></div>
          {!configured ? <div className="cloud-state"><span className="eyebrow">NOT CONFIGURED</span><h3>Connect your own free Supabase project.</h3><p>Create a Supabase Free project, run the SQL migration in <code>supabase/schema.sql</code>, then add these public project values to a local <code>.env.local</code> file:</p><pre>VITE_SUPABASE_URL=https://YOUR-PROJECT.supabase.co{"\n"}VITE_SUPABASE_ANON_KEY=YOUR_PUBLISHABLE_OR_ANON_KEY</pre><p>Restart Vite after editing the file. Never put a service-role key in a <code>VITE_</code> variable or commit a real <code>.env.local</code> file.</p><a href="https://supabase.com/dashboard" target="_blank" rel="noreferrer">Open Supabase dashboard <CloudUpload size={14}/></a></div> : !user ? <>
            <div className="cloud-state"><span className="eyebrow">SUPABASE FREE PROJECT</span><h3>Sign in to your private workspace.</h3><p>Create an account or sign in below. Cloud snapshots are separate from your local media library.</p></div>
            <form className="cloud-form" onSubmit={(event) => authenticate("signin", event)}>
              <label>Email<input type="email" required value={email} onChange={(event) => setEmail(event.target.value)} autoComplete="email"/></label>
              <label>Password<input type="password" required minLength="8" value={password} onChange={(event) => setPassword(event.target.value)} autoComplete="current-password"/></label>
              <button className="button-primary full-width" disabled={busy}><LogIn size={15}/> {busy ? "Please wait…" : "Sign in"}</button>
              <button className="button-quiet full-width" disabled={busy} type="button" onClick={(event) => authenticate("signup", event)}>Create account</button>
            </form>
          </> : <>
            <div className="cloud-state"><span className="eyebrow">CONNECTED ACCOUNT</span><h3>{user.email || "Your Supabase account"}</h3><p>Manual workspace snapshots are enabled. You choose when to upload or restore.</p></div>
            <div className="cloud-actions"><button className="button-primary full-width" disabled={busy} onClick={pushWorkspace}><CloudUpload size={16}/> Upload this device to cloud</button><button className="button-quiet full-width" disabled={busy} onClick={restoreWorkspace}><CloudDownload size={16}/> Restore cloud snapshot here</button><button className="cloud-signout" disabled={busy} onClick={disconnect}><LogOut size={14}/> Sign out</button></div>
          </>}
          {message && <p className="cloud-message" role="status">{message}</p>}
          {error && <p className="cloud-error" role="alert">{error}</p>}
          <div className="cloud-footnote"><LockKeyhole size={14}/><span>Only the Supabase anon/publishable key and your user JWT are used in the browser. RLS restricts snapshots to their owner. Video and photo files are not uploaded.</span></div>
        </div>
      </aside>
    </div>
  );
}
