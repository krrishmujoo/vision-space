const SESSION_KEY = "vision-space-supabase-session-v1";

export function getCloudConfig() {
  const url = (import.meta.env.VITE_SUPABASE_URL || "").trim().replace(/\/+$/, "");
  const anonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY || "").trim();
  return { url, anonKey, configured: Boolean(url && anonKey) };
}
export function isCloudConfigured() { return getCloudConfig().configured; }
function readSession() { try { return JSON.parse(sessionStorage.getItem(SESSION_KEY) || "null"); } catch { return null; } }
function writeSession(session) { if (session) sessionStorage.setItem(SESSION_KEY, JSON.stringify(session)); else sessionStorage.removeItem(SESSION_KEY); }

async function api(path, options = {}, token) {
  const config = getCloudConfig();
  if (!config.configured) throw new Error("Cloud sync is not configured. Add the Supabase URL and anon key to .env.local.");
  const response = await fetch(config.url + path, {
    ...options,
    headers: { "Content-Type": "application/json", apikey: config.anonKey, ...(token ? { Authorization: "Bearer " + token } : {}), ...(options.headers || {}) }
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.msg || data.message || data.error_description || data.error || "Supabase request failed (" + response.status + ").");
  return data;
}

export async function signUp(email, password) {
  const data = await api("/auth/v1/signup", { method: "POST", body: JSON.stringify({ email, password }) });
  if (data.access_token) {
    const session = { access_token: data.access_token, refresh_token: data.refresh_token, expires_at: Math.floor(Date.now() / 1000) + (data.expires_in || 3600), user: data.user };
    writeSession(session);
    return { session, user: data.user, confirmationRequired: false };
  }
  return { session: null, user: data.user || null, confirmationRequired: true };
}
export async function signIn(email, password) {
  const data = await api("/auth/v1/token?grant_type=password", { method: "POST", body: JSON.stringify({ email, password }) });
  const session = { access_token: data.access_token, refresh_token: data.refresh_token, expires_at: Math.floor(Date.now() / 1000) + (data.expires_in || 3600), user: data.user };
  writeSession(session);
  return session;
}
export async function getCloudSession() {
  let session = readSession();
  if (!session?.access_token) return null;
  if (session.expires_at && session.expires_at < Math.floor(Date.now() / 1000) + 60) {
    if (!session.refresh_token) { writeSession(null); return null; }
    try {
      const data = await api("/auth/v1/token?grant_type=refresh_token", { method: "POST", body: JSON.stringify({ refresh_token: session.refresh_token }) });
      session = { access_token: data.access_token, refresh_token: data.refresh_token, expires_at: Math.floor(Date.now() / 1000) + (data.expires_in || 3600), user: data.user };
      writeSession(session);
    } catch { writeSession(null); return null; }
  }
  return session;
}
export async function getCloudUser(session) { return api("/auth/v1/user", { method: "GET" }, session.access_token); }
export async function signOut() {
  const session = await getCloudSession();
  if (session) { try { await api("/auth/v1/logout", { method: "POST" }, session.access_token); } catch {} }
  writeSession(null);
}
export async function saveWorkspaceToCloud(workspace) {
  const session = await getCloudSession();
  if (!session) throw new Error("Sign in to Supabase before saving to cloud.");
  const user = await getCloudUser(session);
  const payload = { user_id: user.id, payload: workspace, updated_at: new Date().toISOString() };
  await api("/rest/v1/user_workspaces?on_conflict=user_id", { method: "POST", headers: { Prefer: "resolution=merge-duplicates,return=minimal" }, body: JSON.stringify(payload) }, session.access_token);
  return { user, savedAt: payload.updated_at };
}
export async function loadWorkspaceFromCloud() {
  const session = await getCloudSession();
  if (!session) throw new Error("Sign in to Supabase before restoring from cloud.");
  const user = await getCloudUser(session);
  const query = "?select=payload,updated_at&user_id=eq." + encodeURIComponent(user.id) + "&limit=1";
  const rows = await api("/rest/v1/user_workspaces" + query, { method: "GET" }, session.access_token);
  if (!Array.isArray(rows) || !rows[0]?.payload) return null;
  return { payload: rows[0].payload, updatedAt: rows[0].updated_at };
}
