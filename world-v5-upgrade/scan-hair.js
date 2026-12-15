// Real hair from the owner's scanned portrait models. Each scan's hair (cut out by tools/hx.mjs,
// skin unmixed so alpha = amount of hair) is baked by tools/hmap.mjs into a map around the skull:
// colour + density in every direction, and how far the hair stands off the head. At run time the
// map is laid on the character's OWN scalp and chin (its own head triangles, raised by the hair's
// height), so it always fits that head: nothing floats, nothing sinks in, no gaps.
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {Color, Mesh, Vector3, Matrix3, Matrix4, FrontSide, BufferGeometry, Float32BufferAttribute, MeshStandardMaterial, TextureLoader, SRGBColorSpace, LinearFilter} from 'three';

const HEAD_BONE = "Bip01_Head";
export const SCAN_HAIR_MESH = "zm_scan_hair";
export const SCAN_BEARD_MESH = "zm_scan_beard";
const FILES = {fadeLight: "fade-light", fadeDark: "fade-dark", curls: "curls", slick: "slick", short: "short", afro: "afro", buzz: "buzz", goatee: "goatee", mustache: "goatee"};
// [min, max] height of the hair over the skin (m)
const THICK = {short: [.003, .02], afro: [.003, .012], fadeLight: [.0025, .014], fadeDark: [.0025, .012], curls: [.0035, .035], slick: [.003, .016], buzz: [.0018, .005], goatee: [.0025, .016], mustache: [.0025, .01]};
// Styles with real volume (sponge twists) also carry the scan's own hair geometry over the scalp layer.
const VOLUME = {afro: "scan-hair-afro-v1.glb"};
const VTHICK = {afro: [.012, .07]};
const vcache = new Map();
function loadVolume(key) {
 if (!vcache.has(key)) vcache.set(key, new GLTFLoader().loadAsync(new URL("./assets/" + VOLUME[key], import.meta.url).href).then(gltf => {
  let mesh = null; gltf.scene.traverse(o => { if (!mesh && o.isMesh) mesh = o; });
  return {mesh, ref: gltf.parser.json.extras?.zRef};
 }));
 return vcache.get(key);
}
export const SCAN_HAIR_STYLES = new Set(["fadeLight", "fadeDark", "curls", "slick", "buzz", "short", "afro"]);

const cache = new Map();
function load(key) {
 const f = FILES[key];
 if (!cache.has(f)) {
  const url = ext => new URL("./assets/scan-map-" + f + "-v1." + ext, import.meta.url).href;
  cache.set(f, Promise.all([
   fetch(url("json")).then(r => r.json()),
   fetch(url("rad")).then(r => r.arrayBuffer()),
   new TextureLoader().loadAsync(url("webp")),
  ]).then(([meta, rad, tex]) => {
   tex.colorSpace = SRGBColorSpace; tex.generateMipmaps = false; tex.minFilter = LinearFilter; tex.magFilter = LinearFilter; tex.flipY = false;
   // alpha on the CPU, to know which of the head's triangles carry hair
   const c = document.createElement("canvas"); c.width = c.height = 256;
   const x = c.getContext("2d"); x.drawImage(tex.image, 0, 0, 256, 256);
   const id = x.getImageData(0, 0, 256, 256).data, al = new Uint8Array(256 * 256);
   let ls = 0, ln = 0; const lin = c => Math.pow(c / 255, 2.2);
   for (let k = 0; k < al.length; k++) { al[k] = id[k * 4 + 3]; if (al[k] > 200) { ls += .2126 * lin(id[k * 4]) + .7152 * lin(id[k * 4 + 1]) + .0722 * lin(id[k * 4 + 2]); ln++; } }
   // dilate so a triangle is kept if hair is anywhere near it
   const al2 = new Uint8Array(al.length);
   for (let y = 0; y < 256; y++) for (let xx = 0; xx < 256; xx++) { let m = 0; for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) { const yy = y + dy, x2 = xx + dx; if (yy >= 0 && yy < 256 && x2 >= 0 && x2 < 256) m = Math.max(m, al[yy * 256 + x2]); } al2[y * 256 + xx] = m; }
   return {meta, rad: new Uint16Array(rad), tex, alpha: al2, raw: al, lum: ln ? ls / ln : 0};
  }));
 }
 return cache.get(f);
}
export function preloadScanHair(key) { if (FILES[key]) load(key).catch(() => {}); }

// The character's head in its head bone's space: morphed rest positions, the head's axes,
// its ears and nose tip, and how far the skin reaches in every direction from the skull centre.
export function headFrame(root) {
 let body = null;
 root.traverse(m => { if (!body && m.isSkinnedMesh && m.name === "Body") body = m; });
 if (!body) return null;
 const bi = body.skeleton.bones.findIndex(b => b.name === HEAD_BONE);
 if (bi < 0) return null;
 const bone = body.skeleton.bones[bi];
 const g = body.geometry, pos = g.attributes.position, si = g.attributes.skinIndex, sw = g.attributes.skinWeight;
 const toBone = new Matrix4().multiplyMatrices(body.skeleton.boneInverses[bi], body.bindMatrix);
 const toBoneN = new Matrix3().getNormalMatrix(toBone);
 const targets = g.morphAttributes.position ?? [], infl = body.morphTargetInfluences ?? [];
 const active = infl.map((v, i) => [i, v]).filter(([, v]) => v);
 const up = new Vector3(0, 1, 0).applyMatrix3(toBoneN).normalize(), front = new Vector3(0, 0, 1).applyMatrix3(toBoneN).normalize();
 const side = new Vector3().crossVectors(up, front).normalize();
 // the head bone and every bone under it (face, brows, jaw): all of it is the head
 const headSet = new Set(); body.skeleton.bones.forEach((b, j) => { for (let o = b; o; o = o.parent) if (o === bone || /head/i.test(o.name || "")) { headSet.add(j); break; } });
 const neckPts = [], pts = [], p = new Vector3(), vmap = new Int32Array(pos.count).fill(-1);
 for (let i = 0; i < pos.count; i++) {
  let w = 0;
  if (si && sw) for (let c = 0; c < 4; c++) { const j = si.getComponent(i, c); if (headSet.has(j)) w += sw.getComponent(i, c); }
  if (si && w < .08) continue;
  p.fromBufferAttribute(pos, i);
  for (const [t, v] of active) { const d = targets[t]; p.x += d.getX(i) * v; p.y += d.getY(i) * v; p.z += d.getZ(i) * v; }
  p.applyMatrix4(toBone);
  if (si && w < .5) { neckPts.push(p.clone()); continue; }   // where head meets neck
  vmap[i] = pts.length; pts.push(p.clone());
 }
 if (pts.length < 100) return null;
 let crown = -Infinity; for (const q of pts) crown = Math.max(crown, q.dot(up));
 // ears: the parts sticking out furthest to each side, in the band where ears sit
 const ears = {};
 for (const sd of [1, -1]) {
  let far = -Infinity;
  for (const q of pts) { const h = q.dot(up); if (h < crown - .17 || h > crown - .06) continue; far = Math.max(far, q.dot(side) * sd); }
  const s = new Vector3(); let n = 0;
  for (const q of pts) { const h = q.dot(up); if (h < crown - .17 || h > crown - .06) continue; if (q.dot(side) * sd > far - .012) { s.add(q); n++; } }
  if (!n) return null;
  ears[sd] = s.divideScalar(n);
 }
 const earMid = ears[1].clone().add(ears[-1]).multiplyScalar(.5);
 const earH = earMid.dot(up), lat0 = earMid.dot(side);
 let nose = null, nf = -Infinity;
 for (const q of pts) { const h = q.dot(up); if (Math.abs(q.dot(side) - lat0) > .012 || h < earH - .06 || h > earH + .04) continue; const f = q.dot(front); if (f > nf) { nf = f; nose = q; } }
 if (!nose) return null;
 // chin: lowest point of the face on the midline
 let chinH = Infinity; const nfF = nose.dot(front); for (const q of pts) { if (Math.abs(q.dot(side) - lat0) > .012 || q.dot(front) < nfF - .045) continue; chinH = Math.min(chinH, q.dot(up)); }
 // forehead: the front of the skull a set height above the nose tip, on the midline
 const ED0 = ears[1].distanceTo(ears[-1]), fh = nose.dot(up) + .35 * ED0; let foreF = -Infinity;
 for (const q of pts) { if (Math.abs(q.dot(side) - lat0) > .04 * ED0 || Math.abs(q.dot(up) - fh) > .03 * ED0) continue; foreF = Math.max(foreF, q.dot(front)); }
 // skin reach per direction around the skull centre
 const centre = earMid.clone().addScaledVector(up, .035);
 const NT = 40, NP = 80, reach = new Float32Array(NT * NP).fill(-1), d = new Vector3();
 const bin = v => { const r = v.length(); const ct = Math.max(-1, Math.min(1, v.dot(up) / r)); const t = Math.min(NT - 1, Math.floor(Math.acos(ct) / Math.PI * NT)); const ph = Math.atan2(v.dot(side), v.dot(front)); const pp = Math.min(NP - 1, Math.floor((ph + Math.PI) / (2 * Math.PI) * NP)); return t * NP + pp; };
 for (const q of pts) { d.subVectors(q, centre); const k = bin(d); reach[k] = Math.max(reach[k], d.length()); }
 for (let pass = 0; pass < 12; pass++) for (let t = 0; t < NT; t++) for (let pp = 0; pp < NP; pp++) {
  const k = t * NP + pp; if (reach[k] >= 0) continue;
  let s = 0, n = 0;
  for (const [dt, dp] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const tt = t + dt, p2 = (pp + dp + NP) % NP; if (tt < 0 || tt >= NT) continue; const v = reach[tt * NP + p2]; if (v >= 0) { s += v; n++; } }
  if (n) reach[k] = -2 - s / n;   // mark filled this pass
 }
 for (let k = 0; k < reach.length; k++) if (reach[k] < -1.5) reach[k] = -reach[k] - 2;
 // smooth, slightly generous skin reach: max over neighbours, then a blur, then sampled bilinearly
 const mx = new Float32Array(reach.length), sm = new Float32Array(reach.length);
 const at = (t, pp) => reach[Math.max(0, Math.min(NT - 1, t)) * NP + ((pp + NP) % NP)];
 for (let t = 0; t < NT; t++) for (let pp = 0; pp < NP; pp++) { let m = -1; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) m = Math.max(m, at(t + a, pp + b)); mx[t * NP + pp] = m; }
 const at2 = (t, pp) => mx[Math.max(0, Math.min(NT - 1, t)) * NP + ((pp + NP) % NP)];
 for (let t = 0; t < NT; t++) for (let pp = 0; pp < NP; pp++) { let s2 = 0, n2 = 0; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const v = at2(t + a, pp + b); if (v > 0) { s2 += v; n2++; } } sm[t * NP + pp] = n2 ? s2 / n2 : -1; }
 const at3 = (t, pp) => sm[Math.max(0, Math.min(NT - 1, t)) * NP + ((pp + NP) % NP)];
 const atR = (t, pp) => reach[Math.max(0, Math.min(NT - 1, t)) * NP + ((pp + NP) % NP)];
 const sample = (v, get) => { const r = v.length(); const ct = Math.max(-1, Math.min(1, v.dot(up) / r)); const ft = Math.acos(ct) / Math.PI * NT - .5, fp = (Math.atan2(v.dot(side), v.dot(front)) + Math.PI) / (2 * Math.PI) * NP - .5;
  const t0 = Math.floor(ft), p0 = Math.floor(fp), a = ft - t0, b = fp - p0;
  const v00 = get(t0, p0), v01 = get(t0, p0 + 1), v10 = get(t0 + 1, p0), v11 = get(t0 + 1, p0 + 1);
  if (v00 <= 0 || v01 <= 0 || v10 <= 0 || v11 <= 0) return Math.max(v00, v01, v10, v11);
  return (v00 * (1 - b) + v01 * b) * (1 - a) + (v10 * (1 - b) + v11 * b) * a; };
 const reachExact = v => sample(v, atR);
 const reachAt = v => { const r = v.length(); const ct = Math.max(-1, Math.min(1, v.dot(up) / r)); const ft = Math.acos(ct) / Math.PI * NT - .5, fp = (Math.atan2(v.dot(side), v.dot(front)) + Math.PI) / (2 * Math.PI) * NP - .5;
  const t0 = Math.floor(ft), p0 = Math.floor(fp), a = ft - t0, b = fp - p0;
  const v00 = at3(t0, p0), v01 = at3(t0, p0 + 1), v10 = at3(t0 + 1, p0), v11 = at3(t0 + 1, p0 + 1);
  if (v00 <= 0 || v01 <= 0 || v10 <= 0 || v11 <= 0) return Math.max(v00, v01, v10, v11);
  return (v00 * (1 - b) + v01 * b) * (1 - a) + (v10 * (1 - b) + v11 * b) * a; };
 return {bone, up, front, side, ears, earMid, nose, centre, reach, bin, reachAt, reachExact, pts, vmap, index: g.index, crown, foreF, chinH, neckPts};
}


// octahedral direction -> map uv (same as tools/hmap.mjs)
function octUV(meta, x, y, z) {
 let a, b, c; if (meta.mode === "beard") { a = x; b = y; c = z; } else { a = x; b = z; c = y; }
 const s = Math.abs(a) + Math.abs(b) + Math.abs(c) || 1; a /= s; b /= s;
 if (c < 0) { const na = (1 - Math.abs(b)) * Math.sign(a || 1), nb = (1 - Math.abs(a)) * Math.sign(b || 1); a = na; b = nb; }
 const Z = meta.zoom || 1; return [a * .5 * Z + .5, b * .5 * Z + .5];
}
function radAt(map, u, v) {   // outermost hair radius (in scan ear-distances), 0 = no hair
 const R = map.meta.rn, fx = u * R - .5, fy = v * R - .5, x0 = Math.floor(fx), y0 = Math.floor(fy);
 let s = 0, w = 0;
 for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
  const x = x0 + dx, y = y0 + dy; if (x < 0 || y < 0 || x >= R || y >= R) continue;
  const r = map.rad[y * R + x] / 20000; if (!r) continue;
  const ww = (1 - Math.abs(fx - x)) * (1 - Math.abs(fy - y)); s += r * ww; w += ww;
 }
 return w ? s / w : 0;
}
function alphaAt(map, u, v, raw) { if (u < 0 || v < 0 || u >= 1 || v >= 1) return 0; return (raw ? map.raw : map.alpha)[Math.floor(v * 256) * 256 + Math.floor(u * 256)]; }

// This head <-> scan: hair is placed by the ears (and nose for depth), the beard by the nose and mouth.
function mapping(meta, head, beard) {
 const eR = new Vector3(...meta.ears.r), eL = new Vector3(...meta.ears.l), rn = new Vector3(...meta.nose);
 const rMid = eR.clone().add(eL).multiplyScalar(.5);
 const sx = head.ears[1].distanceTo(head.ears[-1]) / eR.distanceTo(eL);
 let sz = (head.nose.dot(head.front) - head.earMid.dot(head.front)) / (rn.z - rMid.z);
 let sy = (sx + sz) / 2;
 // hair: front-to-back size from the forehead (the hairline sits on it), not the nose
 if (!beard && meta.foreZ && isFinite(head.foreF) && !globalThis.zScanNoseZ) { const rf = meta.foreZ - rMid.z, hf = head.foreF - head.earMid.dot(head.front); if (rf > 0 && hf > 0) sz = hf / rf; }
 // hair: height from the ears to the top of the skull sets the vertical size, so the hairline lands at the same place on every head
 if (!beard && meta.top && !meta.keepSy && globalThis.zScanNewSy) { const refUp = meta.top - rMid.y - .012 / sx, headUp = head.crown - head.earMid.dot(head.up); if (refUp > 0 && headUp > 0) sy = headUp / refUp; }
 let by = beard ? sy * (globalThis.zBeardSy ?? .9) : sy;
 if (beard && meta.chin && isFinite(head.chinH) && !globalThis.zBeardOld) { const rh = rn.y - meta.chin[1], hh = head.nose.dot(head.up) - head.chinH; if (rh > 0 && hh > .02) by = hh / rh; }
 const A = beard ? rn : rMid;
 // hair height is set from the nose tip (found the same way on every head; the ear point is not)
 const O = beard ? head.nose.clone().addScaledVector(head.up, globalThis.zBeardLift ?? .006) : head.earMid.clone().addScaledVector(head.up, globalThis.zScanEarY ? 0 : head.nose.dot(head.up) + (rMid.y - rn.y) * sy - head.earMid.dot(head.up));
 const toRef = (p, out) => { const d = p.clone().sub(O); return out.set(A.x + d.dot(head.side) / sx, A.y + d.dot(head.up) / by, A.z + d.dot(head.front) / sz); };
 const toHead = (q0, out) => { const q = q0.clone(); return out.copy(O).addScaledVector(head.side, (q.x - A.x) * sx).addScaledVector(head.up, (q.y - A.y) * by).addScaledVector(head.front, (q.z - A.z) * sz); };
 return {toRef, toHead, sx, sy, sz};
}

function buildShell(map, head, thick, key) {
 const beard = map.meta.mode === "beard", M = mapping(map.meta, head, beard);
 const C = new Vector3(...map.meta.center), ED = map.meta.ed;
 const cA = M.toHead(C, new Vector3());   // the scan's skull centre on this head
 const n = head.pts.length, q = new Vector3(), d = new Vector3(), tq = new Vector3(), tp = new Vector3();
 const out = new Float32Array(n * 3), refq = new Float32Array(n * 3), keep = new Uint8Array(n);
 // ears: never cover them (hair goes round them)
 const earBox = p => { for (const sd of [1, -1]) { const e = head.ears[sd]; const ds = (e.dot(head.side) - p.dot(head.side)) * sd, dh = p.dot(head.up) - e.dot(head.up), df = p.dot(head.front) - e.dot(head.front); if (ds < .022 && dh > -.04 && dh < .03 && df > -.035 && df < .03) return true; } return false; };
 const lo = globalThis.zScanMinT ?? thick[0]; let maxH = 0, maxT = 0;
 for (let i = 0; i < n; i++) {
  const p = head.pts[i];
  M.toRef(p, q); d.subVectors(q, C);
  refq[i * 3] = d.x; refq[i * 3 + 1] = d.y; refq[i * 3 + 2] = d.z;
  const [u, v] = octUV(map.meta, d.x, d.y, d.z);
  const radial = tp.subVectors(p, cA); const rv = radial.length(); radial.divideScalar(rv || 1);
  // the skin's own surface must face outward from the skull centre (drops eyes, mouth inside, nostrils)
  keep[i] = !beard || alphaAt(map, u, v) > 4 ? 1 : 0;
  let rr = rv + lo;
  const hr = radAt(map, u, v);
  if (hr > 0) { tq.copy(C).addScaledVector(d.normalize(), hr * ED); M.toHead(tq, tq); const rt = tq.distanceTo(cA); const full = Math.min(rv + thick[1], Math.max(rv + lo, rt));
   const w = Math.min(1, alphaAt(map, u, v, true) / (key === "short" || key === "slick" ? 90 : 200)); rr = rv + lo + (full - rv - lo) * w * w * (3 - 2 * w); }
  maxH = Math.max(maxH, rr - rv); if (hr > 0) maxT = Math.max(maxT, (hr * ED * M.sy));   // the hair's height tapers to nothing where it thins out
  out[i * 3] = cA.x + radial.x * rr; out[i * 3 + 1] = cA.y + radial.y * rr; out[i * 3 + 2] = cA.z + radial.z * rr;
 }
 const tri = [], idx = head.index.array, vm = head.vmap;
 for (let t = 0; t < idx.length; t += 3) {
  const a = vm[idx[t]], b = vm[idx[t + 1]], c = vm[idx[t + 2]];
  if (a < 0 || b < 0 || c < 0) continue;
  if (!(keep[a] || keep[b] || keep[c])) continue;
  // only outward-facing skin (the scalp/chin surface, not the inside of the mouth or eyes)
  const pa = head.pts[a], pb = head.pts[b], pc = head.pts[c];
  const nn = new Vector3().subVectors(pb, pa).cross(new Vector3().subVectors(pc, pa));
  const ctr = pa.clone().add(pb).add(pc).multiplyScalar(1 / 3).sub(cA);
  if (nn.dot(ctr) <= 0) continue;
  tri.push(a, b, c);
 }
 // compact
 const re = new Int32Array(n).fill(-1), P = [], Q = [], H = []; let k = 0; const I = [];
 for (const v of tri) { if (re[v] < 0) { re[v] = k++; P.push(out[v * 3], out[v * 3 + 1], out[v * 3 + 2]); Q.push(refq[v * 3], refq[v * 3 + 1], refq[v * 3 + 2]); const hp = head.pts[v]; H.push(hp.x, hp.y, hp.z); } I.push(re[v]); }
 const g = new BufferGeometry();
 g.setAttribute("position", new Float32BufferAttribute(P, 3));
 g.setAttribute("zq", new Float32BufferAttribute(Q, 3));
 g.setAttribute("zp", new Float32BufferAttribute(H, 3));
 g.userData.zEars = {r: head.ears[1].clone(), l: head.ears[-1].clone(), side: head.side.clone(), up: head.up.clone(), front: head.front.clone(), beard};
 g.setIndex(I);
 g.computeVertexNormals(); g.computeBoundingSphere();
 globalThis.zScanDbg = {key, earH: head.earMid.dot(head.up), crown: head.crown, noseH: head.nose.dot(head.up), noseF: head.nose.dot(head.front) - head.earMid.dot(head.front), ED: head.ears[1].distanceTo(head.ears[-1]), earF: head.earMid.dot(head.front), sx: M.sx, sy: M.sy, sz: M.sz, tris: I.length / 3, verts: k, maxH, maxT};
 return g;
}

function material(map, color, key, ears) {
 const meta = map.meta, h = meta.hair || [20, 20, 20], lin = c => Math.pow(c / 255, 2.2);
 const lm = Math.max(.002, map.lum || (.2126 * lin(h[0]) + .7152 * lin(h[1]) + .0722 * lin(h[2])));
 const m = new MeshStandardMaterial({color: 0xffffff, roughness: .82, metalness: 0, transparent: true, alphaTest: .03, side: FrontSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2});
 const u = {zMap: {value: map.tex}, zHairColor: {value: new Color(color)}, zHairLm: {value: lm}, zHairA: {value: key === "buzz" ? .8 : 1},
  zHairLo: {value: {curls: .08, short: .02, slick: .02, afro: .08}[key] ?? 0}, zHairHi: {value: {curls: .4, short: .38, slick: .38, afro: .45}[key] ?? 1},
  zOct: {value: meta.mode === "beard" ? 1 : 0}, zZoom: {value: meta.zoom || 1},
  zEarR: {value: ears.r}, zEarL: {value: ears.l}, zSide: {value: ears.side}, zUp: {value: ears.up}, zFront: {value: ears.front}, zEarOn: {value: ears.beard ? 0 : 1},
  zYMin: {value: key === "mustache" ? (meta.nose[1] + meta.chin[1]) / 2 - meta.center[1] + .02 * meta.ed : -1e3}};
 m.userData.zHair = u;
 m.onBeforeCompile = sh => {
  Object.assign(sh.uniforms, u);
  sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nattribute vec3 zq; attribute vec3 zp; varying vec3 vZq; varying vec3 vZp;").replace("#include <begin_vertex>", "#include <begin_vertex>\n vZq = zq; vZp = zp;");
  sh.fragmentShader = sh.fragmentShader.replace("#include <common>", `#include <common>
uniform sampler2D zMap; uniform vec3 zHairColor; uniform float zHairLm, zHairA, zHairLo, zHairHi, zOct, zZoom, zYMin, zEarOn; uniform vec3 zEarR, zEarL, zSide, zUp, zFront; varying vec3 vZq; varying vec3 vZp;
float zEar(vec3 e, float sd){ vec3 d = vZp - e; float lat = dot(d, zSide) * sd, dh = dot(d, zUp), df = dot(d, zFront);
 return smoothstep(-.016, -.009, lat) * smoothstep(-.068, -.056, dh) * (1. - smoothstep(.006, .016, dh)) * smoothstep(-.04, -.03, df) * (1. - smoothstep(.02, .03, df)); }
vec2 zOctUV(vec3 d){ vec3 e = zOct > .5 ? d : vec3(d.x, d.z, d.y); vec2 p = e.xy / (abs(e.x) + abs(e.y) + abs(e.z));
 if (e.z < 0.) p = (1. - abs(p.yx)) * vec2(p.x >= 0. ? 1. : -1., p.y >= 0. ? 1. : -1.); return p * .5 * zZoom + .5; }`)
   .replace("#include <map_fragment>", `{ vec2 zuv = zOctUV(normalize(vZq)); vec4 t = (zuv.x < 0. || zuv.y < 0. || zuv.x > 1. || zuv.y > 1.) ? vec4(0.) : texture2D(zMap, zuv);
  float L = dot(t.rgb, vec3(.2126, .7152, .0722)); diffuseColor.rgb = zHairColor * clamp(pow(L / zHairLm, .8), .25, 2.2);
  diffuseColor.a = smoothstep(zHairLo, zHairHi, t.a) * zHairA * step(zYMin, vZq.y) * (1. - zEarOn * max(zEar(zEarR, 1.), zEar(zEarL, -1.))); }`);
 };
 m.customProgramCacheKey = () => "zScanShell";
 return m;
}

function fit(src, ref, head, thick, beard = false) {
 const g = src.geometry.clone();
 const pos = g.attributes.position;
 const eR = new Vector3(...ref.ears.r), eL = new Vector3(...ref.ears.l), rn = new Vector3(...ref.nose);
 const rMid = eR.clone().add(eL).multiplyScalar(.5);
 const sx = head.ears[1].distanceTo(head.ears[-1]) / eR.distanceTo(eL);
 const sz = (head.nose.dot(head.front) - head.earMid.dot(head.front)) / (rn.z - rMid.z);
 const sy = (sx + sz) / 2;
 globalThis.zScanDbg = {sx, sy, sz, ED: head.ears[1].distanceTo(head.ears[-1]), earH: head.earMid.dot(head.up), noseH: head.nose.dot(head.up), noseF: head.nose.dot(head.front) - head.earMid.dot(head.front), refNoseDy: rn.y - rMid.y, refED: eR.distanceTo(eL)};
 const v = new Vector3(), q = new Vector3(), d = new Vector3();
 for (let i = 0; i < pos.count; i++) {
  let chinPart = false;
  if (beard) { v.fromBufferAttribute(pos, i).sub(rn); chinPart = v.y < -.3; v.y *= globalThis.zBeardSy ?? .82; q.copy(head.nose).addScaledVector(head.up, globalThis.zBeardLift ?? .016); }   // the beard hangs from the nose and mouth, not the ears
  else { v.fromBufferAttribute(pos, i).sub(rMid); q.copy(head.earMid); }
  q.addScaledVector(head.side, v.x * sx).addScaledVector(head.up, v.y * sy).addScaledVector(head.front, v.z * sz);
  d.subVectors(q, head.centre);
  const r = d.length(), r0 = beard ? (chinPart ? Math.max(head.reachExact(d), head.reachAt(d)) : head.reachExact(d)) : head.reachAt(d);   // the chin's tip must never poke through
  if (r0 > 0) { const t0 = globalThis.zScanMinT ?? thick[0]; const rr = Math.min(r0 + Math.max(thick[1], t0 + .004), Math.max(r0 + t0, r)); q.copy(head.centre).addScaledVector(d, rr / r); }
  pos.setXYZ(i, q.x, q.y, q.z);
 }
 pos.needsUpdate = true;
 g.computeVertexNormals();
 g.computeBoundingSphere();
 return g;
}

function meshMaterial(src, color, ref, key) {
 const m = src.material.clone();
 m.transparent = true; m.depthWrite = true; m.alphaTest = .03; m.side = FrontSide;
 m.roughness = .8; m.metalness = 0; m.normalMap = null; m.roughnessMap = null; m.metalnessMap = null;   // the scan's surface maps belong to its own head shape
 // recolour: keep the scan's light and shade, in the chosen hair colour
 const h = ref.hair || [20, 20, 20], lin = c => Math.pow(c / 255, 2.2);
 const lm = Math.max(.002, .2126 * lin(h[0]) + .7152 * lin(h[1]) + .0722 * lin(h[2]));
 const u = {zHairColor: {value: new Color(color)}, zHairLm: {value: lm}, zHairA: {value: key === "buzz" ? .72 : 1}, zHairLo: {value: {curls: .1, short: .05, afro: .1}[key] ?? 0}, zHairHi: {value: {curls: .38, short: .6, afro: .4}[key] ?? 1}};   // fades keep their full gradient
 m.userData.zHair = u;
 m.onBeforeCompile = sh => {
  Object.assign(sh.uniforms, u);
  sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nuniform vec3 zHairColor; uniform float zHairLm; uniform float zHairA; uniform float zHairLo; uniform float zHairHi;")
   .replace("#include <color_fragment>", "#include <color_fragment>\n { float L = dot(diffuseColor.rgb, vec3(.2126, .7152, .0722)); diffuseColor.rgb = zHairColor * clamp(L / zHairLm, .3, 2.4); diffuseColor.a = smoothstep(zHairLo, zHairHi, diffuseColor.a) * zHairA; }   // solid hair, soft edges" + (globalThis.zScanOpaque ? "\n diffuseColor.a = 1.0;" : "") + "");
 };
 m.customProgramCacheKey = () => "zScanHairMesh";
 return m;
}

function remove(root, name) {
 const old = []; root.traverse(o => { if (o.name === name) old.push(o); });
 for (const o of old) { o.parent?.remove(o); if (o.userData.scanOwner === root.uuid) { o.geometry.dispose(); o.material.dispose(); } }
}
export const removeScanHair = root => remove(root, SCAN_HAIR_MESH);
export const removeScanBeard = root => remove(root, SCAN_BEARD_MESH);

/** Put the scanned hair `key` (or a beard: "goatee", "mustache") on a shared-body avatar. */
export async function attachScan(root, key, color = "#211c1a") {
 if (!FILES[key]) return false;
 const name = key === "goatee" || key === "mustache" ? SCAN_BEARD_MESH : SCAN_HAIR_MESH;
 const tk = "zScanTok_" + name, token = (root.userData[tk] = (root.userData[tk] || 0) + 1);
 const map = await load(key);
 if (root.userData[tk] !== token) return false;   // a newer choice replaced this one
 const head = headFrame(root);
 if (!head || !head.index) return false;
 remove(root, name);
 const sg = buildShell(map, head, THICK[key], key);
 const out = new Mesh(sg, material(map, color, key, sg.userData.zEars));
 out.name = name; out.frustumCulled = false; out.castShadow = false; out.renderOrder = 2;
 out.userData.scanOwner = root.uuid; out.userData.scanKey = key;
 head.bone.add(out);
 if (VOLUME[key]) {
  const {mesh: src, ref} = await loadVolume(key);
  if (root.userData[tk] !== token || !src || !ref) return true;
  const vg = fit(src, ref, head, VTHICK[key], false);
  { const rp = src.geometry.attributes.position, eR = ref.ears.r, eL = ref.ears.l, ed = Math.hypot(eR[0] - eL[0], eR[1] - eL[1], eR[2] - eL[2]), ymin = (eR[1] + eL[1]) / 2 + .42 * ed, ix = vg.index.array, keep = [];
   const C = map.meta.center, ok = k => { const [u, v] = octUV(map.meta, rp.getX(k) - C[0], rp.getY(k) - C[1], rp.getZ(k) - C[2]); return rp.getY(k) > ymin && alphaAt(map, u, v, true) > 150; };   // twists only where the scan's scalp is fully covered: a crisp line-up at the forehead, faded sides
   for (let t = 0; t < ix.length; t += 3) if (ok(ix[t]) && ok(ix[t + 1]) && ok(ix[t + 2])) keep.push(ix[t], ix[t + 1], ix[t + 2]);
   vg.setIndex(keep); }   // the twists sit on the crown; nothing hangs down at the temples
  const vol = new Mesh(vg, meshMaterial(src, color, ref, key));
  vol.name = name; vol.frustumCulled = false; vol.castShadow = true; vol.renderOrder = 3;
  vol.userData.scanOwner = root.uuid; vol.userData.scanKey = key;
  head.bone.add(vol);
 }
 return true;
}
export function recolorScan(root, color) {
 root.traverse(o => { if ((o.name === SCAN_HAIR_MESH || o.name === SCAN_BEARD_MESH) && o.material?.userData.zHair) o.material.userData.zHair.zHairColor.value.set(color); });
}
