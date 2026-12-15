// Owner: hairstyles look EXACTLY like the owner's scanned Meshy models. The character wears that
// model's whole head (face, ears and hair straight from the scan, re-textured texel by texel from the
// full-detail scan by tools/headcut2.mjs + headbake.py), with the face skin matched to the chosen skin
// tone and the hair to the chosen hair colour. The character's own head is hidden underneath.
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js';
import {Color, Vector3, Matrix4, Float32BufferAttribute} from 'three';
import {headFrame, removeScanHair, removeScanBeard} from './scan-hair.js?v=20261215-shell8';

export const SCAN_HEAD_MESH = "zm_scan_head";
const FILES = {fadeLight: "fade-light", fadeDark: "fade-dark", curls: "curls", slick: "slick", short: "short", afro: "afro", buzz: "buzz"};
export const SCAN_HEAD_STYLES = new Set(Object.keys(FILES));
const cache = new Map();
function load(key) {
 const f = FILES[key];
 if (!cache.has(f)) {
  const L = new GLTFLoader(); L.setMeshoptDecoder(MeshoptDecoder);
  cache.set(f, L.loadAsync(new URL("./assets/scan-head-" + f + "-v1.glb", import.meta.url).href).then(g => {
   let mesh = null; g.scene.traverse(o => { if (!mesh && o.isMesh) mesh = o; });
   g.scene.updateMatrixWorld(true);
   return {mesh, meta: g.parser.json.extras?.zHead, local: mesh ? mesh.matrixWorld.clone() : new Matrix4()};   // the stored (compressed) model's own size/offset
  }));
 }
 return cache.get(f);
}
export function preloadScanHead(key) { if (FILES[key]) load(key).catch(() => {}); }

const HEAD_RE = /head/i;
function headHeights(body, head) {
 const g = body.geometry, pos = g.attributes.position, n = pos.count, out = new Float32Array(n);
 const bi = body.skeleton.bones.indexOf(head.bone), toBone = new Matrix4().multiplyMatrices(body.skeleton.boneInverses[bi], body.bindMatrix);
 const targets = g.morphAttributes.position ?? [], infl = body.morphTargetInfluences ?? [], p = new Vector3();
 const active = infl.map((v, i) => [i, v]).filter(([, v]) => v);
 const ring = [], hw = g.attributes.zHeadW?.array;
 for (let i = 0; i < n; i++) { p.fromBufferAttribute(pos, i); for (const [t, v] of active) { const d = targets[t]; p.x += d.getX(i) * v; p.y += d.getY(i) * v; p.z += d.getZ(i) * v; } p.applyMatrix4(toBone); out[i] = p.dot(head.up) - head.chinH;
  if (out[i] < -.01 && out[i] > -.07 && Math.abs(p.dot(head.side) - head.earMid.dot(head.side)) < .09) ring.push([out[i], p.dot(head.side), p.dot(head.front)]); }
 head.neckRing = ring;
 if (g.attributes.zHeadUp) { g.attributes.zHeadUp.array.set(out); g.attributes.zHeadUp.needsUpdate = true; } else g.setAttribute("zHeadUp", new Float32BufferAttribute(out, 1));
}
function headWeights(body) {
 const g = body.geometry;
 if (g.attributes.zHeadW) return g.attributes.zHeadW;
 const bones = body.skeleton.bones, set = new Set();
 bones.forEach((b, j) => { for (let o = b; o; o = o.parent) if (o.isBone && HEAD_RE.test(o.name || "")) { set.add(j); break; } });
 const si = g.attributes.skinIndex, sw = g.attributes.skinWeight, n = g.attributes.position.count, w = new Float32Array(n);
 for (let i = 0; i < n; i++) { let s = 0; for (let c = 0; c < 4; c++) if (set.has(si.getComponent(i, c))) s += sw.getComponent(i, c); w[i] = s; }
 g.setAttribute("zHeadW", new Float32BufferAttribute(w, 1));
 return g.attributes.zHeadW;
}
// The character's own head is cut away (per pixel) while the scanned head is worn.
const patched = new WeakMap();
function hideOwnHead(body, on) {
 headWeights(body);
 const mats = Array.isArray(body.material) ? body.material : [body.material];
 for (const m of mats) {
  if (!patched.has(m)) {
   const u = {zHideHead: {value: 0}};
   patched.set(m, u);
   const prev = m.onBeforeCompile, prevKey = m.customProgramCacheKey?.bind(m);
   m.onBeforeCompile = (sh, r) => {
    prev?.call(m, sh, r);
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nattribute float zHeadW; attribute float zHeadUp; varying float vZHeadW; varying float vZHeadUp;").replace("#include <begin_vertex>", "#include <begin_vertex>\n vZHeadW = zHeadW; vZHeadUp = zHeadUp;");
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nuniform float zHideHead; varying float vZHeadW; varying float vZHeadUp;").replace("#include <clipping_planes_fragment>", "#include <clipping_planes_fragment>\n if (zHideHead > .5 && vZHeadW > .12 && vZHeadUp > -.004) discard;   // own head above the chin goes; the neck stays");
   };
   m.customProgramCacheKey = () => (prevKey ? prevKey() : "") + "|zHideHead";
   m.needsUpdate = true;
  }
  patched.get(m).zHideHead.value = on ? 1 : 0;
 }
 body.userData.zHideHeadOn = on;
}
// Other pieces of the character's own head (eyes, lashes, brows, teeth, card hair): off while worn.
function headParts(root, body, on) {
 const keepVis = root.userData.zScanHeadHidden ??= new Map();
 if (!on) { for (const [o, v] of keepVis) o.visible = v; keepVis.clear(); return; }
 root.traverse(o => {
  if (!o.isMesh || o === body || o.name === SCAN_HEAD_MESH || keepVis.has(o)) return;
  let head = false;
  if (o.isSkinnedMesh && o.geometry.attributes.skinIndex) {
   const bones = o.skeleton.bones, si = o.geometry.attributes.skinIndex, sw = o.geometry.attributes.skinWeight, n = Math.min(si.count, 4000);
   const hs = new Set(); bones.forEach((b, j) => { for (let x = b; x; x = x.parent) if (x.isBone && HEAD_RE.test(x.name || "")) { hs.add(j); break; } });
   let c = 0; for (let i = 0; i < n; i++) { let s = 0; for (let k = 0; k < 4; k++) if (hs.has(si.getComponent(i, k))) s += sw.getComponent(i, k); if (s > .5) c++; }
   head = c > n * .6;
  } else { for (let x = o.parent; x; x = x.parent) if (x.isBone && HEAD_RE.test(x.name || "")) { head = true; break; } }
  if (head) { keepVis.set(o, o.visible); o.visible = false; }
 });
}

// the colour this character's skin actually is: its skin texture's average times its tint
const avgCache = new WeakMap();
function bodySkinColor(root) { try { return bodySkinColor0(root); } catch (e) { return null; } }
function bodySkinColor0(root) {
 let body = null; root.traverse(m => { if (!body && m.isSkinnedMesh && m.name === "Body") body = m; });
 const mat = body && (Array.isArray(body.material) ? body.material : [body.material]).find(x => x?.name === "Skin");
 const img = mat?.map?.image; if (!img?.width) return null;
 let avg = avgCache.get(img);
 if (!avg) { const c = document.createElement("canvas"); c.width = c.height = 16; const x = c.getContext("2d"); x.drawImage(img, 0, 0, 16, 16); const d = x.getImageData(0, 0, 16, 16).data; const L = [];
  for (let i = 0; i < d.length; i += 4) L.push([d[i], d[i + 1], d[i + 2], .2126 * d[i] + .7152 * d[i + 1] + .0722 * d[i + 2]]);
  L.sort((a, b) => a[3] - b[3]); const mid = L.slice(Math.floor(L.length * .3), Math.floor(L.length * .85)); const sum = [0, 0, 0]; for (const q of mid) for (let k = 0; k < 3; k++) sum[k] += q[k];
  avg = new Color().setRGB(sum[0] / mid.length / 255, sum[1] / mid.length / 255, sum[2] / mid.length / 255, "srgb"); avgCache.set(img, avg); }
 return avg.clone().multiply(mat.color);
}
const headUniforms = new WeakMap();   // kept off userData: materials get copied, and a copy must never carry half-built uniforms
const lin = c => new Color().setRGB(c[0] / 255, c[1] / 255, c[2] / 255, "srgb");
function material(src, meta, skin, hairColor, bodySkin) {
 const m = src.material.clone();
 if (bodySkin) { m.roughness = bodySkin.roughness; m.metalness = bodySkin.metalness; if ('envMapIntensity' in bodySkin) m.envMapIntensity = bodySkin.envMapIntensity; if (bodySkin.sheen !== undefined && m.sheen !== undefined) m.sheen = bodySkin.sheen; }
 const S = lin(meta.skinMed || meta.skin), H = lin(meta.hairMed || meta.hair);   // the scan's own cheek and crown colours
 const u = {zSkinFrom: {value: S}, zSkinTo: {value: new Color(skin)}, zHairFrom: {value: H}, zHairTo: {value: new Color(hairColor)},
  zHairLum: {value: Math.max(.003, .2126 * H.r + .7152 * H.g + .0722 * H.b)}, zRecolorHair: {value: hairColor ? 1 : 0}};
 headUniforms.set(m, u); m.userData.zScanHeadMat = true;
 m.alphaHash = true; m.transparent = false;
 m.onBeforeCompile = sh => {
  Object.assign(sh.uniforms, u);
  sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nattribute float zUp; varying float vZUp;").replace("#include <begin_vertex>", "#include <begin_vertex>\n vZUp = zUp;");
  sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nuniform vec3 zSkinFrom, zSkinTo, zHairFrom, zHairTo; uniform float zHairLum, zRecolorHair; varying float vZUp;")
   .replace("#include <map_fragment>", `#include <map_fragment>
 { vec3 c = diffuseColor.rgb, HS = zHairFrom - zSkinFrom;
   float t = clamp(dot(c - zSkinFrom, HS) / max(dot(HS, HS), 1e-5), 0., 1.);
   float L = dot(c, vec3(.2126, .7152, .0722)), Ls = dot(zSkinFrom, vec3(.2126, .7152, .0722));
   float dark = clamp((Ls * .45 - L) / max(Ls * .3, 1e-4), 0., 1.);
   float h = smoothstep(.25, .75, max(t, dark));                     // how much of this pixel is hair
   vec3 skin = zSkinTo * clamp(c / max(zSkinFrom, vec3(.02)), 0., 1.45);   // the face takes the body's skin tone; lips and highlights keep their shape without blowing out
   vec3 hair = zRecolorHair > .5 ? zHairTo * clamp(L / zHairLum, .25, 2.4) : c;
   diffuseColor.rgb = mix(skin, hair, h);
   diffuseColor.rgb = mix(diffuseColor.rgb, zSkinTo, smoothstep(.0, .06, c.b - c.r) * (1. - smoothstep(-.01, .005, vZUp)));   // scraps of the scan's shirt under the chin read as skin
   diffuseColor.rgb = mix(zSkinTo, diffuseColor.rgb, smoothstep(-.042, -.018, vZUp));   // plain skin where it meets the body's neck
   diffuseColor.a = smoothstep(-.062, -.044, vZUp); }`);   // the neck melts into the body's own neck
 };
 m.customProgramCacheKey = () => "zScanHead";
 return m;
}

// The scan's neck (below the jaw) is reshaped onto this character's neck: same centre, same width and
// depth, blending in from the jaw down, so head and body join as one neck.
function fitNeck(mesh, head) {
 const ring = head.neckRing; if (!ring || ring.length < 20) return;
 // this character's neck: centre and half-sizes per height band
 const bands = [-.065, -.055, -.045, -.035, -.025, -.015].map(h0 => { const r = ring.filter(q => q[0] >= h0 - .005 && q[0] < h0 + .005); if (r.length < 6) return null;
  const xs = r.map(q => q[1]), zs = r.map(q => q[2]); const cx = (Math.min(...xs) + Math.max(...xs)) / 2, cz = (Math.min(...zs) + Math.max(...zs)) / 2; return {h: h0, cx, cz, rx: (Math.max(...xs) - Math.min(...xs)) / 2, rz: (Math.max(...zs) - Math.min(...zs)) / 2}; }).filter(Boolean);
 if (!bands.length) return;
 const at = h => { let a = bands[0], b = bands.at(-1); for (let k = 0; k < bands.length - 1; k++) if (h >= bands[k].h && h <= bands[k + 1].h) { a = bands[k]; b = bands[k + 1]; } const t = b.h === a.h ? 0 : Math.min(1, Math.max(0, (h - a.h) / (b.h - a.h))); const L = (x, y) => x + (y - x) * t; return {cx: L(a.cx, b.cx), cz: L(a.cz, b.cz), rx: L(a.rx, b.rx), rz: L(a.rz, b.rz)}; };
 const g = mesh.geometry = mesh.geometry.clone(), pos = g.attributes.position, M = mesh.matrix, Mi = M.clone().invert(), v = new Vector3();
 const pts = []; for (let i = 0; i < pos.count; i++) { v.fromBufferAttribute(pos, i).applyMatrix4(M); pts.push([v.dot(head.up) - head.chinH, v.dot(head.side), v.dot(head.front), v.clone()]); }
 // the scan's own neck at the same heights
 const sb = h0 => { const r = pts.filter(q => q[0] >= h0 - .005 && q[0] < h0 + .005 && q[2] < head.nose.dot(head.front) - .03); if (r.length < 6) return null; const xs = r.map(q => q[1]), zs = r.map(q => q[2]); return {cx: (Math.min(...xs) + Math.max(...xs)) / 2, cz: (Math.min(...zs) + Math.max(...zs)) / 2, rx: (Math.max(...xs) - Math.min(...xs)) / 2, rz: (Math.max(...zs) - Math.min(...zs)) / 2}; };
 const own = {}; for (const h0 of [-.075, -.065, -.055, -.045, -.035, -.025, -.015]) own[h0] = sb(h0);
 const ownAt = h => { const ks = Object.keys(own).map(Number).filter(k => own[k]).sort((a, b) => a - b); if (!ks.length) return null; let k = ks[0]; for (const kk of ks) if (Math.abs(kk - h) < Math.abs(k - h)) k = kk; return own[k]; };
 for (let i = 0; i < pts.length; i++) {
  const [h, x, z, w] = pts[i]; if (h > .0 || z > head.nose.dot(head.front) - .02) continue;
  const tgt = at(Math.max(-.065, Math.min(-.015, h))), src = ownAt(h); if (!tgt || !src) continue;
  const k = Math.min(1, Math.max(0, -h / .02)); const blend = k * k * (3 - 2 * k);   // 0 at the jaw, 1 from 2 cm below
  const nx = tgt.cx + (x - src.cx) * ((tgt.rx + .0015) / Math.max(src.rx, .01)), nz = tgt.cz + (z - src.cz) * ((tgt.rz + .0015) / Math.max(src.rz, .01));
  w.addScaledVector(head.side, (nx - x) * blend).addScaledVector(head.front, (nz - z) * blend);
  w.applyMatrix4(Mi); pos.setXYZ(i, w.x, w.y, w.z);
 }
 pos.needsUpdate = true; g.computeVertexNormals();
}
function markHeights(mesh, head) {
 const g = mesh.geometry, pos = g.attributes.position, v = new Vector3(), a = new Float32Array(pos.count);
 for (let i = 0; i < pos.count; i++) { v.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrix); a[i] = v.dot(head.up) - head.chinH; }
 g.setAttribute("zUp", new Float32BufferAttribute(a, 1));
}

/** Wear the scanned head `key` on a shared-body avatar. */
export async function attachScanHead(root, key, {skin = "#c8a080", hairColor = null} = {}) {
 if (!FILES[key]) return false;
 const token = (root.userData.zScanHeadTok = (root.userData.zScanHeadTok || 0) + 1);
 const {mesh: src, meta, local} = await load(key);
 if (root.userData.zScanHeadTok !== token || !src || !meta) return false;
 const head = headFrame(root);
 let body = null; root.traverse(m => { if (!body && m.isSkinnedMesh && m.name === "Body") body = m; });
 if (!head || !body) return false;
 removeScanHead(root, true);
 // scan space (x right ear->left? side, y up, z front) -> this head: one uniform scale, so the face keeps the scan's proportions
 const eR = new Vector3(...meta.ears.r), eL = new Vector3(...meta.ears.l), rn = new Vector3(...meta.nose), rc = new Vector3(...meta.chin);
 const rMid = eR.clone().add(eL).multiplyScalar(.5);
 const sEar = head.ears[1].distanceTo(head.ears[-1]) / eR.distanceTo(eL);
 const sFace = isFinite(head.chinH) ? (head.nose.dot(head.up) - head.chinH) / Math.max(.01, rn.y - rc.y) : sEar;
 // size: head width at nose height (ears included), measured the same way on the scan and on this character
 let lo = Infinity, hi = -Infinity; const nh = head.nose.dot(head.up), ED0 = head.ears[1].distanceTo(head.ears[-1]), ef = head.earMid.dot(head.front) + .12 * ED0; for (const q of head.pts) { if (Math.abs(q.dot(head.up) - nh) > .03 * ED0 || q.dot(head.front) < ef) continue; const x = q.dot(head.side); lo = Math.min(lo, x); hi = Math.max(hi, x); }
 const aw = hi - lo, sW = meta.faceW && aw > .03 ? aw / meta.faceW : NaN;   // face width in front of the ears, at nose height
 const s = (globalThis.zHeadScale ?? 1) * (isFinite(sW) ? sW : sFace);   // .66: matched to the size of the character's own head in the game   // face size (nose to chin) sets the scale
 // place: ear midpoint across and front-back, nose tip height
 // the scan's neck sits on this character's neck (across and front-back); height from the nose tip
 const nk = new Vector3(); for (const q of head.neckPts) nk.add(q); if (head.neckPts.length) nk.divideScalar(head.neckPts.length); else nk.copy(head.earMid);
 const rNeck = new Vector3(meta.neck?.[0] ?? rMid.x, 0, meta.neck?.[2] ?? rMid.z);
 // the scan's nose tip goes exactly where this character's nose tip is, centred between the ears
 const O = head.nose.clone().addScaledVector(head.side, head.earMid.dot(head.side) - head.nose.dot(head.side));
 const sideSign = Math.sign(head.ears[1].clone().sub(head.ears[-1]).dot(head.side)) * Math.sign(eR.x - eL.x) || 1;
 const M = new Matrix4().makeBasis(head.side.clone().multiplyScalar(s * sideSign), head.up.clone().multiplyScalar(s), head.front.clone().multiplyScalar(s));
 const T = new Matrix4().makeTranslation(-rMid.x, -rn.y, -rn.z);
 const out = src.clone();
 out.name = SCAN_HEAD_MESH; out.frustumCulled = false; out.castShadow = true;
 const bodySkin = (Array.isArray(body.material) ? body.material : [body.material]).find(x => x?.name === "Skin");
 out.material = material(src, meta, skin, hairColor, bodySkin);
 { const bc = bodySkinColor(root); if (bc) headUniforms.get(out.material).zSkinTo.value.copy(bc); }   // match the skin this body really has
 out.matrixAutoUpdate = false;
 out.matrix.copy(new Matrix4().makeTranslation(O.x, O.y, O.z).multiply(M).multiply(T).multiply(local));
 out.userData.scanHeadKey = key;
 head.bone.add(out);
 headWeights(body); headHeights(body, head); fitNeck(out, head); if (!out.geometry.attributes.zUp) out.geometry = out.geometry.clone(); markHeights(out, head);
 hideOwnHead(body, true);
 headParts(root, body, true);
 removeScanHair(root); removeScanBeard(root);   // the scan's own hair and face replace them
 root.userData.zScanHead = key;
 const chk = v => { const q = v.clone().applyMatrix4(out.matrix); return [+q.dot(head.up).toFixed(3), +q.dot(head.front).toFixed(3)]; };
 let wn = null, wq = null; try { const k = head.pts.indexOf(head.nose); let vi = -1; for (let i = 0; i < head.vmap.length; i++) if (head.vmap[i] === k) { vi = i; break; } const v = new Vector3(); body.getVertexPosition(vi, v); body.localToWorld(v); wn = v.toArray().map(x => +x.toFixed(3)); root.updateWorldMatrix(true, true); const q = rn.clone().applyMatrix4(out.matrix); head.bone.localToWorld(q); wq = q.toArray().map(x => +x.toFixed(3)); } catch (e) { wn = String(e); }
 globalThis.zScanHeadDbg = {aw, sW, worldNoseSkin: wn, worldNoseScan: wq, boneScale: head.bone.getWorldScale(new Vector3()).toArray().map(x => +x.toFixed(3)), key, s, sEar, sFace, noseH: +head.nose.dot(head.up).toFixed(3), chinH: +head.chinH.toFixed(3), crown: +head.crown.toFixed(3), earH: +head.earMid.dot(head.up).toFixed(3), neckH: +nk.dot(head.up).toFixed(3), neckF: +nk.dot(head.front).toFixed(3), noseF: +head.nose.dot(head.front).toFixed(3), placedNose: chk(rn), placedChin: chk(rc), placedNeck: chk(new Vector3(...(meta.neck || [0, 0, 0]))), nNeck: head.neckPts.length};
 return true;
}
export function recolorScanHead(root, {skin, hairColor} = {}) {
 const bc = bodySkinColor(root);
 root.traverse(o => { const u = o.name === SCAN_HEAD_MESH && headUniforms.get(o.material); if (!u) return; if (bc) u.zSkinTo.value.copy(bc); else if (skin) u.zSkinTo.value.set(skin); if (hairColor) { u.zHairTo.value.set(hairColor); u.zRecolorHair.value = 1; } });
}
export function removeScanHead(root, keepHidden = false) {
 const gone = []; root.traverse(o => { if (o.name === SCAN_HEAD_MESH) gone.push(o); });
 for (const o of gone) { o.parent?.remove(o); o.material?.dispose?.(); }
 if (keepHidden) return;
 let body = null; root.traverse(m => { if (!body && m.isSkinnedMesh && m.name === "Body") body = m; });
 if (body && body.material) hideOwnHead(body, false);
 if (root.userData.zScanHeadHidden) headParts(root, body, false);
 root.userData.zScanHead = null;
}
/** After the look is (re)applied: the character's own head pieces stay hidden while a scan head is worn. */
export function rehideScanHeadParts(root) {
 if (!root.userData.zScanHead) return;
 for (const o of root.userData.zScanHeadHidden?.keys() ?? []) o.visible = false;
 root.traverse(o => { if (/^zm_scan_(hair|beard)$/.test(o.name)) o.visible = false; });
}
