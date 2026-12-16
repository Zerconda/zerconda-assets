// Owner: hairstyles come from the owner's scanned Meshy models and sit on the character's OWN head.
// Only the hair is taken from each scan (cut out by its hair mask). It is lined up on the character's face
// (nose between the ears, sized by face width), then fitted to this head's shape: next to the hair, the
// scan's skin is compared with the character's skin in every direction, and the hair moves by that much,
// so its edges land on the character's forehead, temples and nape. Ears are left out of the fitting.
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js';
import {Color, Vector3, Matrix4, Matrix3, Mesh, BufferGeometry, Float32BufferAttribute} from 'three';
import {headFrame} from './scan-hair.js?v=20261215-shell8';

export const HAIRFIT_MESH = "zm_hairfit";
const FILES = {fadeLight: "hairfit-fade-light-v12", fadeDark: "hairfit-fade-dark-v5", curls: "hairfit-curls-v5", slick: "hairfit-slick-v5", short: "hairfit-short-v5", afro: "hairfit-afro-v5", buzz: "hairfit-buzz-v5", goatee: "beardfit-goatee-v9"};
export const HAIRFIT_STYLES = new Set(Object.keys(FILES).filter(k => k !== "goatee"));
const cache = new Map();
function load(key) {
 const f = FILES[key];
 if (!cache.has(f)) {
  const L = new GLTFLoader(); L.setMeshoptDecoder(MeshoptDecoder);
  cache.set(f, L.loadAsync(new URL("./assets/scan-" + f + ".glb", import.meta.url).href).then(g => {
   g.scene.updateMatrixWorld(true);
   let hair = null, pts = null; g.scene.traverse(o => { if (o.isMesh && !hair) hair = o; if (o.isPoints) pts = o; });
   return {hair, pts, meta: g.parser.json.extras?.zHead, mask: hair?.material?.aoMap || null};
  }));
 }
 return cache.get(f);
}
export function preloadHairFit(key) { if (FILES[key]) load(key).catch(() => {}); }

const lin = c => new Color().setRGB(c[0] / 255, c[1] / 255, c[2] / 255, "srgb");
const uniforms = new WeakMap();
// this character's skin colour (its skin texture's average, times its tint)
const avgCache = new WeakMap();
export function bodySkinColor(root) {
 try {
  let body = null; root.traverse(m => { if (!body && m.isSkinnedMesh && m.name === "Body") body = m; });
  const mat = body && (Array.isArray(body.material) ? body.material : [body.material]).find(x => x?.name === "Skin");
  const img = mat?.map?.image; if (!img?.width) return null;
  let avg = avgCache.get(img);
  if (!avg) { const c = document.createElement("canvas"); c.width = c.height = 16; const x = c.getContext("2d", {willReadFrequently: true}); x.drawImage(img, 0, 0, 16, 16); const d = x.getImageData(0, 0, 16, 16).data; const L = [];
   for (let i = 0; i < d.length; i += 4) L.push([d[i], d[i + 1], d[i + 2], .2126 * d[i] + .7152 * d[i + 1] + .0722 * d[i + 2]]);
   L.sort((a, b) => a[3] - b[3]); const mid = L.slice(Math.floor(L.length * .3), Math.floor(L.length * .85)); const sum = [0, 0, 0]; for (const q of mid) for (let k = 0; k < 3; k++) sum[k] += q[k];
   avg = new Color().setRGB(sum[0] / mid.length / 255, sum[1] / mid.length / 255, sum[2] / mid.length / 255, "srgb"); avgCache.set(img, avg); }
  return avg.clone().multiply(mat.color);
 } catch (e) { return null; }
}
function material(src, meta, mask, hairColor, skinTo, chan = 0) {
 const m = src.material.clone();
 m.aoMap = null;
 const H = lin(meta.hairMed || meta.hair), S = lin(meta.skinMed || meta.skin);
 const u = {zMask: {value: mask}, zHairTo: {value: new Color(hairColor || "#000")}, zRecolor: {value: hairColor ? 1 : 0}, zHairLum: {value: Math.max(.003, .2126 * H.r + .7152 * H.g + .0722 * H.b)},
  zSkinFrom: {value: S}, zSkinTo: {value: skinTo ? skinTo.clone() : S.clone()}, zChan: {value: chan}};
 uniforms.set(m, u);
 const fadeA = !!meta.alphaFade;   // owner: the fade is real hair density over the character's own skin
 m.alphaHash = false; m.alphaTest = fadeA ? .02 : .5; m.transparent = fadeA; m.depthWrite = true;
 m.onBeforeCompile = sh => {
  Object.assign(sh.uniforms, u);
  sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nuniform sampler2D zMask; uniform vec3 zHairTo, zSkinFrom, zSkinTo; uniform float zRecolor, zHairLum, zChan;")
   .replace("#include <map_fragment>", `#include <map_fragment>
 { vec3 mk = texture2D(zMask, vMapUv).rgb; float hm = zChan > .5 ? mk.g : mk.r;
   vec3 c = diffuseColor.rgb; float L = dot(c, vec3(.2126, .7152, .0722));
   vec3 skin = min(c * (zSkinTo / max(zSkinFrom, vec3(.02))), vec3(1.));   // the scan's skin between the short hairs, in this character's tone
   vec3 hairC = zRecolor > .5 ? zHairTo * clamp(L / zHairLum, .2, 2.6) : c;
   ${fadeA ? "diffuseColor.rgb = zRecolor > .5 ? zHairTo * clamp(L / zHairLum, .8, 1.15) : hairC;" : "diffuseColor.rgb = mix(skin, hairC, smoothstep(.1, .6, hm)); diffuseColor.a *= smoothstep(.03, .14, hm);"} }`);
 };
 m.customProgramCacheKey = () => fadeA ? "zHairFitA" : "zHairFit2";
 return m;
}

// directions around the head centre -> a grid (azimuth x elevation)
const AZ = 72, EL = 36;
const dirOf = (v, F) => { const x = v.dot(F.side), y = v.dot(F.up), z = v.dot(F.front), r = Math.hypot(x, y, z) || 1e-6; return {az: Math.atan2(x, z), el: Math.asin(Math.max(-1, Math.min(1, y / r))), r}; };
const cellOf = (az, el) => { const a = (az + Math.PI) / (2 * Math.PI) * AZ, e = (el + Math.PI / 2) / Math.PI * EL; return [a, e]; };
function sample(grid, az, el) {
 let [a, e] = cellOf(az, el); a -= .5; e -= .5;
 const a0 = Math.floor(a), e0 = Math.max(0, Math.min(EL - 2, Math.floor(e))), fa = a - a0, fe = Math.max(0, Math.min(1, e - e0));
 const g = (i, j) => grid[((i % AZ + AZ) % AZ) * EL + j];
 return (g(a0, e0) * (1 - fa) + g(a0 + 1, e0) * fa) * (1 - fe) + (g(a0, e0 + 1) * (1 - fa) + g(a0 + 1, e0 + 1) * fa) * fe;
}
function fill(grid, known, passes = 80) {
 for (let p = 0; p < passes; p++) {
  let changed = false;
  const next = grid.slice(), nk = known.slice();
  for (let i = 0; i < AZ; i++) for (let j = 0; j < EL; j++) { const k = i * EL + j; if (known[k]) continue; let s = 0, n = 0;
   for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const jj = j + dj; if (jj < 0 || jj >= EL) continue; const kk = ((i + di + AZ) % AZ) * EL + jj; if (known[kk]) { s += grid[kk]; n++; } }
   if (n) { next[k] = s / n; nk[k] = 1; changed = true; } }
  grid.set(next); known.set(nk); if (!changed) break;
 }
}
function fitQuadric(Q) {   // least squares: a x² + b y² + c z² + d x + e y + f z = 1
 if (Q.length < 40) return null; const M = Array.from({length: 6}, () => new Float64Array(7));
 for (const [x, y, z] of Q) { const r = [x * x, y * y, z * z, x, y, z]; for (let i = 0; i < 6; i++) { for (let j = 0; j < 6; j++) M[i][j] += r[i] * r[j]; M[i][6] += r[i]; } }
 for (let i = 0; i < 6; i++) { let p = i; for (let k = i + 1; k < 6; k++) if (Math.abs(M[k][i]) > Math.abs(M[p][i])) p = k; [M[i], M[p]] = [M[p], M[i]]; if (Math.abs(M[i][i]) < 1e-12) return null;
  for (let k = 0; k < 6; k++) if (k !== i) { const f = M[k][i] / M[i][i]; for (let j = i; j < 7; j++) M[k][j] -= f * M[i][j]; } }
 const out = M.map((r, i) => r[6] / r[i]); return out[0] > 0 && out[1] > 0 && out[2] > 0 ? out : null;
}
function maxFilter(grid) { const out = grid.slice(); for (let i = 0; i < AZ; i++) for (let j = 0; j < EL; j++) { let m = grid[i * EL + j]; for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) { const jj = j + dj; if (jj < 0 || jj >= EL) continue; m = Math.max(m, grid[((i + di + AZ) % AZ) * EL + jj]); } out[i * EL + j] = m; } return out; }
function smooth(grid, passes = 2) {
 for (let p = 0; p < passes; p++) { const next = grid.slice(); for (let i = 0; i < AZ; i++) for (let j = 0; j < EL; j++) { let s = grid[i * EL + j] * 2, n = 2; for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const jj = j + dj; if (jj < 0 || jj >= EL) continue; s += grid[((i + di + AZ) % AZ) * EL + jj]; n++; } next[i * EL + j] = s / n; } grid.set(next); }
}

/** Put the scanned hairstyle `key` on this character's own head. */
export async function attachHairFit(root, key, hairColor = null) {
 if (!FILES[key]) return false;
 const token = (root.userData.zHairFitTok = (root.userData.zHairFitTok || 0) + 1);
 const {hair, pts, meta, mask} = await load(key);
 if (root.userData.zHairFitTok !== token || !hair || !meta) return false;
 const F = headFrame(root);
 if (!F) return false;
 removeHairFit(root);
 // 1) line the scan up on this face: nose tip centred between the ears, sized by face width (as measured on the scan)
 const eR = new Vector3(...meta.ears.r), eL = new Vector3(...meta.ears.l), rn = new Vector3(...meta.nose);
 const rMid = eR.clone().add(eL).multiplyScalar(.5);
 let lo = Infinity, hi = -Infinity; const nh = F.nose.dot(F.up), ED0 = F.ears[1].distanceTo(F.ears[-1]), ef = F.earMid.dot(F.front) + .12 * ED0;
 for (const q of F.pts) { if (Math.abs(q.dot(F.up) - nh) > .03 * ED0 || q.dot(F.front) < ef) continue; const x = q.dot(F.side); lo = Math.min(lo, x); hi = Math.max(hi, x); }
 const s = meta.faceW && hi - lo > .03 ? (hi - lo) / meta.faceW : F.ears[1].distanceTo(F.ears[-1]) / eR.distanceTo(eL);
 const O = F.nose.clone().addScaledVector(F.side, F.earMid.dot(F.side) - F.nose.dot(F.side));
 const sideSign = Math.sign(F.ears[1].clone().sub(F.ears[-1]).dot(F.side)) * Math.sign(eR.x - eL.x) || 1;
 const A = new Matrix4().makeTranslation(O.x, O.y, O.z).multiply(new Matrix4().makeBasis(F.side.clone().multiplyScalar(s * sideSign), F.up.clone().multiplyScalar(s), F.front.clone().multiplyScalar(s))).multiply(new Matrix4().makeTranslation(-rMid.x, -rn.y, -rn.z));
 // 2) this head's surface in every direction (ears left out)
 const C = F.earMid.clone().addScaledVector(F.up, .025);
 const noseH = F.nose.dot(F.up), browH = noseH + .6 * (noseH - F.chinH), frontF = F.earMid.dot(F.front) + .02;
 const nearEar = q => q.distanceTo(F.ears[1]) < .032 || q.distanceTo(F.ears[-1]) < .032;
 const RA = new Float32Array(AZ * EL), KA = new Uint8Array(AZ * EL), v = new Vector3();
 for (const q of F.pts) { if (nearEar(q)) continue; v.copy(q).sub(C); const d = dirOf(v, F); const [a, e] = cellOf(d.az, d.el); const k = (Math.floor(a) % AZ) * EL + Math.min(EL - 1, Math.floor(e)); if (d.r > RA[k]) RA[k] = d.r; KA[k] = 1; }
 fill(RA, KA); const RX = maxFilter(RA); smooth(RA, 1);
 // 3) how far the scan's skin sits from this head's skin, around the hair; spread over the head
 const DG = new Float32Array(AZ * EL), DN = new Float32Array(AZ * EL), DK = new Uint8Array(AZ * EL), QS = [];
 if (pts) {
  const M = A.clone().multiply(pts.matrixWorld), pp = pts.geometry.attributes.position;
  for (let i = 0; i < pp.count; i++) {
   v.fromBufferAttribute(pp, i).applyMatrix4(M);
   const h = v.dot(F.up); if (nearEar(v) || h < F.chinH + .01 || (v.dot(F.front) > frontF && h < browH - .005)) continue;   // forehead, temples, sides and nape only
   const w = v.clone().sub(C), d = dirOf(w, F); const [a, e] = cellOf(d.az, d.el); const k = (Math.floor(a) % AZ) * EL + Math.min(EL - 1, Math.floor(e));
   DG[k] += d.r - sample(RA, d.az, d.el); DN[k]++;
   QS.push([w.dot(F.side), w.dot(F.up), w.dot(F.front)]);
  }
  for (let k = 0; k < DG.length; k++) if (DN[k]) { DG[k] /= DN[k]; DK[k] = 1; }
 }
 fill(DG, DK); smooth(DG, 3);
 for (let k = 0; k < DG.length; k++) DG[k] = Math.max(-.03, Math.min(.03, DG[k]));
 // owner: keep the haircut's real height: the scan's skull is fitted from its skin around the hair,
 // and each hair point keeps its height above that skull, laid on this character's skull.
 const Q = fitQuadric(QS);
 globalThis.zHairFitDbg = {n: QS.length, q: Q, file: FILES[key]};
 const skullR = (x, y, z) => { if (!Q) return null; const a = Q[0] * x * x + Q[1] * y * y + Q[2] * z * z, b = Q[3] * x + Q[4] * y + Q[5] * z; if (a <= 0) return null; const t = (-b + Math.sqrt(b * b + 4 * a)) / (2 * a); return t > 0 ? t : null; };
 // 4) the hair: moved by that difference, never inside the head
 const g = new BufferGeometry(), sp = hair.geometry.attributes.position, sn = hair.geometry.attributes.normal, n = sp.count;
 const P = new Float32Array(n * 3), N = new Float32Array(n * 3), MH = A.clone().multiply(hair.matrixWorld), NM = new Matrix3().getNormalMatrix(MH), nv = new Vector3();
 for (let i = 0; i < n; i++) {
  v.fromBufferAttribute(sp, i).applyMatrix4(MH);
  const w = v.clone().sub(C), d = dirOf(w, F);
  const rs = sample(RX, d.az, d.el); let r = d.r - sample(DG, d.az, d.el);
  { const ux = w.dot(F.side) / d.r, uy = w.dot(F.up) / d.r, uz = w.dot(F.front) / d.r, sk = skullR(ux, uy, uz); if (sk) { const up = Math.max(0, Math.min(1, (d.el - .3) / .55)); r = sample(RA, d.az, d.el) + .0025 + Math.max(0, Math.min(.045, d.r - sk)) * up * up * (3 - 2 * up); } }
  r = Math.max(r, rs + .0025);
  w.multiplyScalar(r / d.r).add(C); P[i * 3] = w.x; P[i * 3 + 1] = w.y; P[i * 3 + 2] = w.z;
  nv.fromBufferAttribute(sn, i).applyMatrix3(NM).normalize(); N[i * 3] = nv.x; N[i * 3 + 1] = nv.y; N[i * 3 + 2] = nv.z;
 }
 g.setAttribute("position", new Float32BufferAttribute(P, 3)); g.setAttribute("normal", new Float32BufferAttribute(N, 3));
 const uv = hair.geometry.attributes.uv, U = new Float32Array(n * 2); for (let i = 0; i < n; i++) { U[i * 2] = uv.getX(i); U[i * 2 + 1] = uv.getY(i); }
 g.setAttribute("uv", new Float32BufferAttribute(U, 2)); g.setIndex(hair.geometry.index.clone()); g.computeBoundingSphere();
 const out = new Mesh(g, material(hair, meta, mask, hairColor, bodySkinColor(root)));
 out.name = HAIRFIT_MESH; out.userData.hairFitKey = key; out.frustumCulled = false; out.castShadow = true;
 F.bone.add(out);
 root.userData.zHairFit = key;
 return true;
}
export function recolorHairFit(root, hairColor) {
 const sc = bodySkinColor(root);
 root.traverse(o => { const u = (o.name === HAIRFIT_MESH || o.name === BEARDFIT_MESH) && uniforms.get(o.material); if (!u) return; if (sc) u.zSkinTo.value.copy(sc); if (hairColor) { u.zHairTo.value.set(hairColor); u.zRecolor.value = 1; } else u.zRecolor.value = 0; });
}
export function removeHairFit(root) {
 const gone = []; root.traverse(o => { if (o.name === HAIRFIT_MESH) gone.push(o); });
 for (const o of gone) { o.parent?.remove(o); o.geometry?.dispose?.(); o.material?.dispose?.(); }
 root.userData.zHairFit = null;
}

// ---------------------------------------------------------------- facial hair
export const BEARDFIT_MESH = "zm_beardfit";
// The goatee from the owner's goatee scan, on this character's own face. Lined up nose to nose and sized so the
// scan's nose-to-chin height matches this face, then laid onto this face's skin. Nothing is left on the lips.
export async function attachBeardFit(root, key = "goatee", hairColor = null) {
 const token = (root.userData.zBeardFitTok = (root.userData.zBeardFitTok || 0) + 1);
 const {hair, pts, meta, mask} = await load(key);
 if (root.userData.zBeardFitTok !== token || !hair || !meta) return false;
 const F = headFrame(root);
 if (!F || !isFinite(F.chinH)) return false;
 removeBeardFit(root);
 const eR = new Vector3(...meta.ears.r), eL = new Vector3(...meta.ears.l), rn = new Vector3(...meta.nose), rc = new Vector3(...meta.chin);
 const rMid = eR.clone().add(eL).multiplyScalar(.5);
 let lo = Infinity, hi = -Infinity; const nh = F.nose.dot(F.up), ED0 = F.ears[1].distanceTo(F.ears[-1]), ef = F.earMid.dot(F.front) + .12 * ED0;
 for (const q of F.pts) { if (Math.abs(q.dot(F.up) - nh) > .03 * ED0 || q.dot(F.front) < ef) continue; const x = q.dot(F.side); lo = Math.min(lo, x); hi = Math.max(hi, x); }
 const s = meta.faceW && hi - lo > .03 ? (hi - lo) / meta.faceW : ED0 / eR.distanceTo(eL);
 const sy = (nh - F.chinH) / Math.max(.01, rn.y - rc.y);   // nose-to-chin height of this face
 const O = F.nose.clone().addScaledVector(F.side, F.earMid.dot(F.side) - F.nose.dot(F.side));
 const sideSign = Math.sign(F.ears[1].clone().sub(F.ears[-1]).dot(F.side)) * Math.sign(eR.x - eL.x) || 1;
 const A = new Matrix4().makeTranslation(O.x, O.y, O.z).multiply(new Matrix4().makeBasis(F.side.clone().multiplyScalar(s * sideSign), F.up.clone().multiplyScalar(sy), F.front.clone().multiplyScalar(s))).multiply(new Matrix4().makeTranslation(-rMid.x, -rn.y, -rn.z));
 // this face's surface in every direction from the middle of the head (face, jaw and the neck under it)
 const C = F.earMid.clone().addScaledVector(F.up, -.01);
 const nearEar = q => q.distanceTo(F.ears[1]) < .03 || q.distanceTo(F.ears[-1]) < .03;
 const RA = new Float32Array(AZ * EL), KA = new Uint8Array(AZ * EL), v = new Vector3();
 for (const q of [...F.pts, ...F.neckPts]) { if (nearEar(q)) continue; v.copy(q).sub(C); const d = dirOf(v, F); const [a, e] = cellOf(d.az, d.el); const k = (Math.floor(a) % AZ) * EL + Math.min(EL - 1, Math.floor(e)); if (d.r > RA[k]) RA[k] = d.r; KA[k] = 1; }
 fill(RA, KA); smooth(RA, 1);
 const DG = new Float32Array(AZ * EL), DN = new Float32Array(AZ * EL), DK = new Uint8Array(AZ * EL);
 if (pts) { const M = A.clone().multiply(pts.matrixWorld), pp = pts.geometry.attributes.position;
  for (let i = 0; i < pp.count; i++) { v.fromBufferAttribute(pp, i).applyMatrix4(M); if (nearEar(v) || v.dot(F.up) > nh + .01) continue; const w = v.clone().sub(C), d = dirOf(w, F); const [a, e] = cellOf(d.az, d.el); const k = (Math.floor(a) % AZ) * EL + Math.min(EL - 1, Math.floor(e)); DG[k] += d.r - sample(RA, d.az, d.el); DN[k]++; }
  for (let k = 0; k < DG.length; k++) if (DN[k]) { DG[k] /= DN[k]; DK[k] = 1; } }
 fill(DG, DK); smooth(DG, 3); for (let k = 0; k < DG.length; k++) DG[k] = Math.max(-.03, Math.min(.03, DG[k]));
 // the lips: kept clear
 const mouthH = F.chinH + .45 * (nh - F.chinH), noseF = F.nose.dot(F.front), sideC = F.nose.dot(F.side);
 const onLips = q => q.dot(F.front) > noseF - .055 && Math.abs(q.dot(F.side) - sideC) < .019 && Math.abs(q.dot(F.up) - mouthH) < .0035;
 const sp = hair.geometry.attributes.position, sn = hair.geometry.attributes.normal, n = sp.count, MH = A.clone().multiply(hair.matrixWorld), NM = new Matrix3().getNormalMatrix(MH), nv = new Vector3();
 const P = new Float32Array(n * 3), N = new Float32Array(n * 3);
 for (let i = 0; i < n; i++) { v.fromBufferAttribute(sp, i).applyMatrix4(MH); const w = v.clone().sub(C), d = dirOf(w, F); const rs = sample(RA, d.az, d.el); let r = d.r - sample(DG, d.az, d.el); r = Math.max(r, rs + .0012); w.multiplyScalar(r / d.r).add(C);
  { // owner: the moustache sits above the upper lip, not on it
   const h = w.dot(F.up), x = Math.abs(w.dot(F.side) - sideC), top = nh - .007, lift = .009, wgt = Math.max(0, Math.min(1, 1 - (x - .02) / .014));
   if (wgt > 0 && h > mouthH - .003 && h < top && w.dot(F.front) > noseF - .06) { const h2 = mouthH + lift + (h - mouthH) * (top - mouthH - lift) / (top - mouthH); w.addScaledVector(F.up, (h2 - h) * wgt); } }
  P.set([w.x, w.y, w.z], i * 3); nv.fromBufferAttribute(sn, i).applyMatrix3(NM).normalize(); N.set([nv.x, nv.y, nv.z], i * 3); }
 const src = hair.geometry.index.array, idx = [], a0 = new Vector3(), b0 = new Vector3(), c0 = new Vector3();
 for (let t = 0; t < src.length; t += 3) { a0.fromArray(P, src[t] * 3); b0.fromArray(P, src[t + 1] * 3); c0.fromArray(P, src[t + 2] * 3); const cen = a0.add(b0).add(c0).multiplyScalar(1 / 3); if (onLips(cen)) continue; idx.push(src[t], src[t + 1], src[t + 2]); }
 const g = new BufferGeometry(), uv = hair.geometry.attributes.uv, U = new Float32Array(n * 2); for (let i = 0; i < n; i++) { U[i * 2] = uv.getX(i); U[i * 2 + 1] = uv.getY(i); }
 g.setAttribute("position", new Float32BufferAttribute(P, 3)); g.setAttribute("normal", new Float32BufferAttribute(N, 3)); g.setAttribute("uv", new Float32BufferAttribute(U, 2)); g.setIndex(idx); g.computeBoundingSphere();
 const out = new Mesh(g, material(hair, meta, mask, hairColor, bodySkinColor(root), 1));
 out.name = BEARDFIT_MESH; out.userData.beardFitKey = key; out.frustumCulled = false; out.castShadow = true;
 F.bone.add(out); root.userData.zBeardFit = key;
 return true;
}
export function removeBeardFit(root) {
 const gone = []; root.traverse(o => { if (o.name === BEARDFIT_MESH) gone.push(o); });
 for (const o of gone) { o.parent?.remove(o); o.geometry?.dispose?.(); o.material?.dispose?.(); }
 root.userData.zBeardFit = null;
}
