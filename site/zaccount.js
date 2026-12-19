// Zerconda player accounts for the home page: email + password through Supabase.
// Every player's user ID is their Supabase account ID; the game saves everything under it.
// Admin (support@zerconda.com) also signs in here: the game's built-in Admin check grants Admin powers,
// and the same email + password sign in to Supabase so Admin's game is saved online like everyone's.
import {authSignUp, authSignIn, authUpdate, authLogout, setProfileName, tokens, readSession, writeSession, freshToken, SESSION_KEY, myStatus, missingFn, STATUS_TEXT} from "./zsupa.js?v=2";
export {SESSION_KEY};

const enc = new TextEncoder();
const norm = e => String(e || "").trim().toLowerCase();
const okEmail = e => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e);
const b64 = u8 => { let s = ""; for (let i = 0; i < u8.length; i += 8192) s += String.fromCharCode(...u8.subarray(i, i + 8192)); return btoa(s); };
const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
const toHex = u => Array.from(u, b => b.toString(16).padStart(2, "0")).join("");
const ADMIN_USER_ID = "04470867-aa5c-4b24-b88b-309f85b9a6c1";
const ADMIN = {email: "support@zerconda.com", salt: "fdW3ivObOcrzohLXE05t3g==", verifier: "7p1wCuSQoauBtkeVHZK0/shSDtYYpzp9MW53LUxowuI="};
async function pbkdf2(password, salt, iterations, bits) {
  const base = await crypto.subtle.importKey("raw", enc.encode(password), "PBKDF2", false, ["deriveBits"]);
  return new Uint8Array(await crypto.subtle.deriveBits({name: "PBKDF2", salt, iterations, hash: "SHA-256"}, base, bits));
}
const nameFrom = email => String(email || "").split("@")[0].replace(/[._-]+/g, " ").trim().slice(0, 24) || "Resident";
const friendly = e => {
  const m = String(e?.message || e || "");
  if (/invalid login credentials/i.test(m)) return "That email and password don't match.";
  if (/email not confirmed/i.test(m)) return "Please confirm your email first (check your inbox), then log in.";
  if (/already registered|already been registered|user already exists/i.test(m)) return "That email already has an account. Log in instead.";
  if (/rate limit|too many/i.test(m)) return "Too many tries. Please wait a minute and try again.";
  if (/banned/i.test(m)) return STATUS_TEXT.locked;
  return m || "Something went wrong. Please try again.";
};

/** The signed-in account on this browser: {email, id, name, admin} or null. */
export function current() {
  const s = readSession();
  if (!s || !(s.sb || s.akey)) return null;
  return {email: s.email, id: s.id, name: s.name, admin: !!s.admin};
}

export async function signUp(email, password, name) {
  email = norm(email);
  if (!okEmail(email)) throw Error("Enter a valid email address.");
  if (String(password).length < 8) throw Error("Use a password of at least 8 characters.");
  if (email === ADMIN.email) return signIn(email, password);
  let r; try { r = await authSignUp(email, password, String(name || nameFrom(email)).slice(0, 24)); } catch (e) { throw Error(friendly(e)); }
  const t = tokens(r);
  if (!t) throw Error("Account created! Check your email to confirm it. Admin will then approve your account, and you can log in.");
  const user = r.user || {};
  const st = await statusOf(t);
  if (st !== "approved") { authLogout(t.access_token); throw Error("Account created! " + STATUS_TEXT.pending); }
  writeSession({email, id: user.id || t.uid, name: user.user_metadata?.display_name || nameFrom(email), admin: false, sb: t, since: Date.now()});
  return current();
}

/** The account's approval status from the server ("approved" when the server has no approval check yet). */
async function statusOf(t) {
  try { return String(await myStatus(t.access_token) || "pending"); }
  catch (e) { if (missingFn(e)) return "approved"; throw Error(friendly(e)); }
}

export async function signIn(email, password) {
  email = norm(email);
  if (!okEmail(email)) throw Error("Enter a valid email address.");
  if (!password) throw Error("Enter your password.");
  let admin = null;
  if (email === ADMIN.email) {
    const v = b64(await pbkdf2(password, unb64(ADMIN.salt), 240000, 256));
    if (v !== ADMIN.verifier) throw Error("That email and password don't match.");
    admin = {akey: toHex(await pbkdf2(password, enc.encode("zerconda-admin-cloud-v1"), 250000, 512))};
  }
  let r; try { r = await authSignIn(email, password); }
  catch (e) {
    if (admin && /invalid login credentials/i.test(e.message)) throw Error("Admin password is right, but the save server doesn't have this password for support@zerconda.com. In Supabase → Authentication → Users, set the same password for that user.");
    throw Error(friendly(e));
  }
  const t = tokens(r), user = r.user || {};
  if (!admin) { const st = await statusOf(t); if (st !== "approved") { authLogout(t.access_token); throw Error(STATUS_TEXT[st] || STATUS_TEXT.pending); } }
  writeSession(admin
    ? {email, id: ADMIN_USER_ID, name: "Admin", admin: true, akey: admin.akey, sb: t, since: Date.now()}
    : {email, id: user.id || t.uid, name: user.user_metadata?.display_name || nameFrom(email), admin: false, sb: t, since: Date.now()});
  return current();
}

export function signOut() {
  const s = readSession();
  s?.sb?.access_token && authLogout(s.sb.access_token);
  writeSession(null);
  try { localStorage.removeItem("zerconda.admin.remembered-session.v1"); } catch {}
}

/** Change email and/or password (the user ID and everything saved under it stay the same). */
export async function changeLogin({currentPassword, newEmail, newPassword, newName}) {
  const s = readSession(); if (!s?.sb) throw Error("Log in first.");
  if (s.admin) throw Error("Admin's email and password are built into the game. Ask Claude to change them.");
  newEmail = norm(newEmail || s.email);
  if (!okEmail(newEmail)) throw Error("Enter a valid email address.");
  if (newPassword && String(newPassword).length < 8) throw Error("Use a password of at least 8 characters.");
  if (newEmail !== s.email || newPassword) {
    try { const r = await authSignIn(s.email, currentPassword || ""); s.sb = tokens(r) || s.sb; } catch { throw Error("Current password is wrong."); }
    const body = {}; newEmail !== s.email && (body.email = newEmail); newPassword && (body.password = newPassword);
    try { await authUpdate(s.sb.access_token, body); } catch (e) { throw Error(friendly(e)); }
    body.email && (s.pendingEmail = newEmail);
  }
  if (newName && newName !== s.name) { s.name = String(newName).slice(0, 24); const t = await freshToken(); t && setProfileName(t.access_token, t.uid, s.name); }
  writeSession(s);
  return current();
}

/** The home page and the game are on the same site, so the sign-in is already shared: nothing to add to the link. */
export function handoff() { return ""; }
