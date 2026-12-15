// Real hair cut out of the owner's scanned portrait models (tools/hx.mjs): the scan's own hair
// geometry and texture, with the scan's skin unmixed out of the texture (alpha = amount of hair),
// so fades blend onto any skin tone. At run time each piece is fitted to the character's head:
// mapped by the ears and nose tip (scan landmarks -> this head), then held on the scalp so it
// never sinks in or floats off. It rides on the head bone like the built cuts.
import {Color, Mesh, Vector3, Matrix3, Matrix4, FrontSide} from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';

const HEAD_BONE = "Bip01_Head";
export const SCAN_HAIR_MESH = "zm_scan_hair";
export const SCAN_BEARD_MESH = "zm_scan_beard";
const FILES = {
 fadeLight: "scan-hair-fade-light-v1.glb", fadeDark: "scan-hair-fade-dark-v1.glb", curls: "scan-hair-curls-v1.glb",
 slick: "scan-hair-slick-v1.glb", short: "scan-hair-short-v1.glb", afro: "scan-hair-afro-v1.glb", buzz: "scan-hair-buzz-v1.glb", goatee: "scan-beard-goatee-v1.glb",
};
// [min, max] distance of the piece over the skin (m): it never sinks in, never floats
const THICK = {short: [.003, .028], afro: [.004, .07], fadeLight: [.003, .032], fadeDark: [.003, .024], curls: [.0035, .05], slick: [.003, .024], buzz: [.0022, .008], goatee: [.0042, .028]};
export const SCAN_HAIR_STYLES = new Set(["fadeLight", "fadeDark", "curls", "slick", "buzz", "short", "afro"]);

const cache = new Map();
function load(key) {
 if (!cache.has(key)) cache.set(key, new GLTFLoader().loadAsync(new URL("./assets/" + FILES[key], import.meta.url).href).then(gltf => {
  let mesh = null; gltf.scene.traverse(o => { if (!mesh && o.isMesh) mesh = o; });
  return {mesh, ref: gltf.parser.json.extras?.zRef};
 }));
 return cache.get(key);
}
export function preloadScanHair(key) { if (FILES[key]) load(key).catch(() => {}); }

// The character's head in its head bone's space: morphed rest positions, the head's axes,
// its ears and nose tip, and how far the skin reaches in every direction from the skull centre.
function headFrame(root) {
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
 const pts = [], p = new Vector3();
 for (let i = 0; i < pos.count; i++) {
  let w = 0;
  if (si && sw) for (let c = 0; c < 4; c++) { const j = si.getComponent(i, c); if (j === bi || /head/i.test(body.skeleton.bones[j]?.name || "")) w += sw.getComponent(i, c); }
  if (si && w < .5) continue;
  p.fromBufferAttribute(pos, i);
  for (const [t, v] of active) { const d = targets[t]; p.x += d.getX(i) * v; p.y += d.getY(i) * v; p.z += d.getZ(i) * v; }
  p.applyMatrix4(toBone);
  pts.push(p.clone());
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
 return {bone, up, front, side, ears, earMid, nose, centre, reach, bin, reachAt, reachExact};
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

function material(src, color, ref, key) {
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
 m.customProgramCacheKey = () => "zScanHair";
 return m;
}

function remove(root, name) {
 const old = []; root.traverse(o => { if (o.name === name) old.push(o); });
 for (const o of old) { o.parent?.remove(o); if (o.userData.scanOwner === root.uuid) { o.geometry.dispose(); o.material.dispose(); } }
}
export const removeScanHair = root => remove(root, SCAN_HAIR_MESH);
export const removeScanBeard = root => remove(root, SCAN_BEARD_MESH);

/** Put the scanned hair `key` (or the beard, key "goatee") on a shared-body avatar. */
export async function attachScan(root, key, color = "#211c1a") {
 if (!FILES[key]) return false;
 const name = key === "goatee" ? SCAN_BEARD_MESH : SCAN_HAIR_MESH;
 const tk = "zScanTok_" + name, token = (root.userData[tk] = (root.userData[tk] || 0) + 1);
 const {mesh: src, ref} = await load(key);
 if (root.userData[tk] !== token) return false;   // a newer choice replaced this one
 if (!src || !ref) return false;
 const head = headFrame(root);
 if (!head) return false;
 remove(root, name);
 const out = new Mesh(fit(src, ref, head, THICK[key], key === "goatee"), material(src, color, ref, key));
 out.name = name; out.frustumCulled = false; out.castShadow = true; out.renderOrder = 2;
 out.userData.scanOwner = root.uuid; out.userData.scanKey = key;
 head.bone.add(out);
 return true;
}
export function recolorScan(root, color) {
 root.traverse(o => { if ((o.name === SCAN_HAIR_MESH || o.name === SCAN_BEARD_MESH) && o.material?.userData.zHair) o.material.userData.zHair.zHairColor.value.set(color); });
}
