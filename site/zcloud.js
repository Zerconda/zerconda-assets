// Zerconda game saves: everything the game keeps for the signed-in player is saved online under their user ID
// (Supabase table player_saves) and comes back on any device. Map marks are combined by id, never replaced;
// other settings take the newest copy. Nothing is uploaded until the online copy has been read.
import {enabled, getSave, putSave, freshToken, readSession, authSignIn, authUpdate, setProfileName, tokens, writeSession} from "./zsupa.js?v=1";

const STAMP = "zerconda.account.cloud-stamp.v1";
const SKIP = /^zerconda(\.account|\.handoff|\.admin\.|-shared-avatars$|-gunshot-sound$)/;
const isPin = k => /^zerconda\.map\.markers|^zerconda-admin-map-pins/.test(k);
let pulled = false, last = "", timer = 0, busy = Promise.resolve(), lastError = "";

function localState() {
  const o = {};
  for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); k && k.startsWith("zerconda") && !SKIP.test(k) && (o[k] = localStorage.getItem(k)); }
  return o;
}
function mergePins(a, b) {
  const P = t => { try { const e = JSON.parse(t || "null"); return Array.isArray(e) ? {markers: e} : e || {}; } catch { return {}; } };
  const A = P(a), B = P(b), gone = [...new Set([...(A.gone || []), ...(B.gone || [])])], m = [], ids = new Set();
  for (const G of [...(A.markers || []), ...(B.markers || [])]) G && typeof G.id === "string" && Number.isFinite(G.x) && Number.isFinite(G.z) && !gone.includes(G.id) && !ids.has(G.id) && (ids.add(G.id), m.push(G));
  return JSON.stringify({ownerId: A.ownerId ?? B.ownerId, provider: A.provider ?? B.provider, markers: m, gone, updated: Math.max(+A.updated || 0, +B.updated || 0)});
}

async function pull() {
  const t = await freshToken(); if (!t) { lastError = "not signed in to the save server"; return; }
  const row = await getSave(t.access_token, t.uid);
  pulled = true;
  const remote = row?.state && row.state.keys ? row.state : null;
  if (!remote) { await push(true); return; }
  const mine = Number(localStorage.getItem(STAMP)) || 0;
  let changed = false;
  for (const [k, v] of Object.entries(remote.keys)) {
    if (typeof v !== "string" || !k.startsWith("zerconda") || SKIP.test(k)) continue;
    const cur = localStorage.getItem(k);
    if (isPin(k)) { const mg = mergePins(cur, v); mg !== cur && (localStorage.setItem(k, mg), changed = true); }
    else if (remote.updated > mine && cur !== v) { localStorage.setItem(k, v); changed = true; }
  }
  remote.updated > mine && localStorage.setItem(STAMP, String(remote.updated));
  last = JSON.stringify(remote.keys);
  const flag = "zerconda.cloud.reloaded." + remote.updated;
  if (changed && !sessionStorage.getItem(flag)) { sessionStorage.setItem(flag, "1"); await push(true); location.reload(); return; }
  await push();
}

function push(force = false, keepalive = false) {
  return busy = busy.then(async () => {
    if (!pulled) return;
    const st = localState(), snap = JSON.stringify(st);
    if (!force && snap === last) return;
    const t = await freshToken(); if (!t) return;
    const updated = Date.now();
    await putSave(t.access_token, t.uid, {v: 1, updated, userId: readSession()?.id, keys: st}, keepalive);
    last = snap; lastError = "";
    localStorage.setItem(STAMP, String(updated));
  }).catch(e => { lastError = String(e?.message || e); console.warn("Zerconda save", e); });
}

let soon = 0;
const pushSoon = () => { clearTimeout(soon); soon = setTimeout(() => push(), 1200); };

async function start() {
  if (!enabled || !readSession()?.sb) return;
  try { await pull(); } catch (e) { lastError = String(e?.message || e); console.warn("Zerconda save: could not read the online copy", e); setTimeout(start, 15000); return; }
  clearInterval(timer); timer = setInterval(() => push(), 15000);
}
addEventListener("pagehide", () => push(false, true));
document.addEventListener("visibilitychange", () => document.visibilityState === "hidden" && push(false, true));
addEventListener("storage", pushSoon);
// Save shortly after the game changes anything it keeps for the player.
try { const set = Storage.prototype.setItem, del = Storage.prototype.removeItem;
  Storage.prototype.setItem = function (k, v) { set.call(this, k, v); this === localStorage && pulled && typeof k === "string" && k.startsWith("zerconda") && !SKIP.test(k) && pushSoon(); };
  Storage.prototype.removeItem = function (k) { del.call(this, k); this === localStorage && pulled && typeof k === "string" && k.startsWith("zerconda") && !SKIP.test(k) && pushSoon(); };
} catch {}

/** In-game Account window: change email / password / display name for a Supabase account. */
async function changeLogin({currentPassword, newEmail, newPassword, newName}) {
  const s = readSession(); if (!s?.sb) throw Error("Log in first.");
  newEmail = String(newEmail || s.email).trim().toLowerCase();
  if (newPassword && String(newPassword).length < 8) throw Error("Use a password of at least 8 characters.");
  if (newEmail !== s.email || newPassword) {
    try { s.sb = tokens(await authSignIn(s.email, currentPassword || "")) || s.sb; } catch { throw Error("Current password is wrong."); }
    const body = {}; newEmail !== s.email && (body.email = newEmail); newPassword && (body.password = newPassword);
    await authUpdate(s.sb.access_token, body);
    body.email && (s.email = newEmail);
  }
  if (newName && newName !== s.name) { s.name = String(newName).slice(0, 24); setProfileName(s.sb.access_token, s.sb.uid, s.name); }
  writeSession(s);
  return s;
}

globalThis.zCloud = {start, push: () => push(true), pushSoon, changeLogin, get status() { return {pulled, lastError, signedIn: !!readSession()?.sb}; }};
start();
