// Small Supabase client for Zerconda (accounts + saves), using Supabase's standard HTTP endpoints.
import {SUPABASE_URL as U, SUPABASE_ANON_KEY as K} from "./zerconda-config.js?v=2";
export const enabled = Boolean(U && K);
export const SESSION_KEY = "zerconda.account.session.v1";

async function call(path, {method = "GET", body, tok, headers = {}, keepalive = false} = {}) {
  let r;
  try {
    r = await fetch(U + path, {method, keepalive, headers: {apikey: K, "Content-Type": "application/json", ...(tok ? {Authorization: "Bearer " + tok} : {}), ...headers}, body: body === undefined ? undefined : JSON.stringify(body)});
  } catch { const e = new Error("Can't reach the Zerconda server. Check your connection and try again."); e.status = 0; throw e; }
  const text = await r.text(); let j = null; try { j = text ? JSON.parse(text) : null; } catch {}
  if (!r.ok) { const e = new Error(j?.msg || j?.message || j?.error_description || j?.error || "Server error " + r.status); e.status = r.status; e.code = j?.error_code || j?.code; throw e; }
  return j;
}
export const tokens = j => j?.access_token ? {access_token: j.access_token, refresh_token: j.refresh_token, expires_at: j.expires_at ? j.expires_at * 1000 : Date.now() + (j.expires_in || 3600) * 1000, uid: j.user?.id} : null;
export const authSignUp = (email, password, name) => call("/auth/v1/signup", {method: "POST", body: {email, password, data: {display_name: name}}});
export const authSignIn = (email, password) => call("/auth/v1/token?grant_type=password", {method: "POST", body: {email, password}});
export const authRefresh = refresh_token => call("/auth/v1/token?grant_type=refresh_token", {method: "POST", body: {refresh_token}});
export const authUpdate = (tok, body) => call("/auth/v1/user", {method: "PUT", body, tok});
export const authLogout = tok => call("/auth/v1/logout", {method: "POST", tok}).catch(() => {});
export const setProfileName = (tok, uid, name) => call("/rest/v1/profiles?id=eq." + encodeURIComponent(uid), {method: "PATCH", tok, headers: {Prefer: "return=minimal"}, body: {display_name: String(name).slice(0, 24)}}).catch(() => {});
export async function getSave(tok, uid) {
  const rows = await call("/rest/v1/player_saves?id=eq." + encodeURIComponent(uid) + "&select=state,updated_at", {tok});
  return Array.isArray(rows) ? rows[0] || null : null;
}
export function putSave(tok, uid, state, keepalive = false) {
  const body = {id: uid, state, updated_at: new Date().toISOString()};
  const big = JSON.stringify(body).length > 60000; // browsers cap "keepalive" requests at 64 KB
  return call("/rest/v1/player_saves?on_conflict=id", {method: "POST", tok, keepalive: keepalive && !big, headers: {Prefer: "resolution=merge-duplicates,return=minimal"}, body});
}

// Account approval (owner: new players wait for Admin to approve them; Admin can lock an account)
export const rpc = (name, body, tok) => call("/rest/v1/rpc/" + name, {method: "POST", tok, body: body || {}});
export const myStatus = tok => rpc("my_account_status", {}, tok);
export const adminListUsers = tok => rpc("admin_list_users", {}, tok);
export const adminSetStatus = (tok, target, status) => rpc("admin_set_user_status", {target, new_status: status}, tok);
/** True when the server does not have the approval functions yet (then nobody is blocked). */
export const missingFn = e => e && (e.status === 404 || e.code === "PGRST202");
export const STATUS_TEXT = {
  pending: "Your account is waiting for Admin approval. You can log in as soon as it's approved.",
  rejected: "This account wasn't approved. Use Contact Us if you think this is a mistake.",
  locked: "This account is locked. Use Contact Us if you think this is a mistake."
};

export function readSession() { try { return JSON.parse(localStorage.getItem(SESSION_KEY) || "null"); } catch { return null; } }
export function writeSession(s) { try { s ? localStorage.setItem(SESSION_KEY, JSON.stringify(s)) : localStorage.removeItem(SESSION_KEY); } catch {} }
/** A valid access token for the signed-in player (refreshed when it is about to expire), or null. */
export async function freshToken() {
  const s = readSession(); if (!s?.sb?.refresh_token) return null;
  if (s.sb.expires_at - 90000 < Date.now()) {
    try { const t = tokens(await authRefresh(s.sb.refresh_token)); if (!t) return null; s.sb = {...t, uid: t.uid || s.sb.uid}; writeSession(s); }
    catch (e) { if (e.status === 400 || e.status === 401) { s.sb = null; writeSession(s); } return null; }
  }
  return s.sb;
}
