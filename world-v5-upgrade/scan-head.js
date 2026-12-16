// Owner: hairstyles look EXACTLY like the owner's scanned Meshy models. The character wears that
// model's whole head (face, ears and hair straight from the scan, re-textured texel by texel from the
// full-detail scan by tools/headcut2.mjs + headbake.py), with the face skin matched to the chosen skin
// tone and the hair to the chosen hair colour. The character's own head is hidden underneath.
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js';
import {Color, Vector3, Vector4, Matrix3, Matrix4, Float32BufferAttribute} from 'three';
import {headFrame, removeScanHair, removeScanBeard} from './scan-hair.js?v=20261215-shell8';

export const SCAN_HEAD_MESH = "zm_scan_head";
const FILES = {fadeLight: "fade-light", fadeDark: "fade-dark", curls: "curls", slick: "slick", short: "short", afro: "afro", buzz: "buzz"};
export const SCAN_HEAD_STYLES = new Set(Object.keys(FILES));
const cache = new Map();
function load(key) {
 const f = FILES[key];
 if (!cache.has(f)) {
  const L = new GLTFLoader(); L.setMeshoptDecoder(MeshoptDecoder);
  cache.set(f, L.loadAsync(new URL("./assets/scan-head-" + f + "-v2.glb", import.meta.url).href).then(g => {
   let mesh = null; g.scene.traverse(o => { if (!mesh && o.isMesh) mesh = o; });
   g.scene.updateMatrixWorld(true);
   const mask = mesh?.material?.aoMap || null; if (mask) { mask.colorSpace = ''; }
   return {mesh, mask, meta: g.parser.json.extras?.zHead, local: mesh ? mesh.matrixWorld.clone() : new Matrix4()};   // the stored (compressed) model's own size/offset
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
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nuniform float zHideHead; varying float vZHeadW; varying float vZHeadUp;").replace("#include <clipping_planes_fragment>", "#include <clipping_planes_fragment>\n if (zHideHead > .5 && vZHeadW > .12 && vZHeadUp > -.014) discard;   // own head above the chin goes; the neck stays");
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
  if (/^zm_strands_/.test(o.name) && !/eyebrow/.test(o.name)) return;   // facial hair stays: it is fitted onto the scanned face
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
// the colour of this character's neck as it is painted (texture under the neck band), times its tint
const neckCache = new WeakMap();
function neckSkinColor(root, body, head) {
 try {
  const mat = (Array.isArray(body.material) ? body.material : [body.material]).find(x => x?.name === "Skin");
  const img = mat?.map?.image, uv = body.geometry.attributes.uv, up = body.geometry.attributes.zHeadUp, hw = body.geometry.attributes.zHeadW;
  if (!img?.width || !uv || !up) return null;
  const key = img; let px = neckCache.get(key);
  if (!px) { const c = document.createElement("canvas"); c.width = c.height = 256; const x = c.getContext("2d", {willReadFrequently: true}); x.drawImage(img, 0, 0, 256, 256); px = x.getImageData(0, 0, 256, 256).data; neckCache.set(key, px); }
  const off = mat.map.offset, rep = mat.map.repeat, flip = mat.map.flipY;
  const acc = [0, 0, 0]; let n = 0;
  for (let i = 0; i < up.count; i++) { const h = up.getX(i); if (h > -.015 || h < -.06 || (hw && hw.getX(i) < .05)) continue;
   let u = uv.getX(i) * rep.x + off.x, v = uv.getY(i) * rep.y + off.y; u -= Math.floor(u); v -= Math.floor(v); if (flip) v = 1 - v;
   const k = (Math.min(255, Math.floor(v * 256)) * 256 + Math.min(255, Math.floor(u * 256))) * 4; acc[0] += px[k]; acc[1] += px[k + 1]; acc[2] += px[k + 2]; n++; }
  if (n < 20) return null;
  return new Color().setRGB(acc[0] / n / 255, acc[1] / n / 255, acc[2] / n / 255, "srgb").multiply(mat.color);
 } catch (e) { return null; }
}
const headUniforms = new WeakMap();   // kept off userData: materials get copied, and a copy must never carry half-built uniforms
const lin = c => new Color().setRGB(c[0] / 255, c[1] / 255, c[2] / 255, "srgb");
function material(src, meta, skin, hairColor, bodySkin, mask) {
 const m = src.material.clone();
 m.aoMap = null;   // the mask rides in the occlusion slot; it is read by the shader below, not used as shading
 if (bodySkin) { m.roughness = bodySkin.roughness; m.metalness = bodySkin.metalness; if ('envMapIntensity' in bodySkin) m.envMapIntensity = bodySkin.envMapIntensity; if (bodySkin.sheen !== undefined && m.sheen !== undefined) m.sheen = bodySkin.sheen; }
 const S = lin(meta.skinMed || meta.skin), H = lin(meta.hairMed || meta.hair);   // the scan's own cheek and crown colours
 const u = {zSkinFrom: {value: S}, zSkinTo: {value: new Color(skin)}, zHairFrom: {value: H}, zHairTo: {value: new Color(hairColor || "#000")},
  zHairLum: {value: Math.max(.003, .2126 * H.r + .7152 * H.g + .0722 * H.b)}, zRecolorHair: {value: hairColor ? 1 : 0},
  zMask: {value: mask}, zEyeTo: {value: new Color("#5a4030")}, zRecolorEye: {value: 0},
  zBeardMask: {value: null}, zBeardW: {value: new Vector3()}, zBeardKeep: {value: new Vector3()}, zBodyMap: {value: null}, zBodyTint: {value: new Color(1, 1, 1)}, zBodyXf: {value: new Vector4(1, 1, 0, 0)}, zUseBody: {value: 0}, zBeardShade: {value: 0}, zBeardDots: {value: 0}, zUseBeard: {value: 0}};
 headUniforms.set(m, u); m.userData.zScanHeadMat = true;
 m.alphaHash = false; m.transparent = false;
 m.onBeforeCompile = sh => {
  Object.assign(sh.uniforms, u);
  sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nattribute float zUp; attribute vec2 zBodyUv; varying float vZUp; varying vec2 vBodyUv;").replace("#include <begin_vertex>", "#include <begin_vertex>\n vZUp = zUp; vBodyUv = zBodyUv;");
  sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nuniform vec3 zSkinFrom, zSkinTo, zHairFrom, zHairTo, zEyeTo; uniform float zHairLum, zRecolorHair, zRecolorEye, zBeardShade, zBeardDots, zUseBeard; uniform sampler2D zMask, zBeardMask; uniform vec3 zBeardW, zBeardKeep; uniform sampler2D zBodyMap; uniform vec3 zBodyTint; uniform vec4 zBodyXf; uniform float zUseBody; varying float vZUp; varying vec2 vBodyUv;")
   .replace("#include <clipping_planes_fragment>", "#include <clipping_planes_fragment>\n if (vZUp < -.034) discard;   // below this the character's own neck carries on")
   .replace("#include <map_fragment>", `#include <map_fragment>
 { vec3 c = diffuseColor.rgb; vec3 mk = texture2D(zMask, vMapUv).rgb;
   float L = dot(c, vec3(.2126, .7152, .0722));
   // skin: the scan's own skin, every detail kept, shifted to this body's tone
   vec3 skin = min(c * (zSkinTo / max(zSkinFrom, vec3(.02))), vec3(1.));
   vec3 neckC = zUseBody > .5 ? texture2D(zBodyMap, vBodyUv * zBodyXf.xy + zBodyXf.zw).rgb * zBodyTint : zSkinTo;
   skin = mix(skin, neckC, 1. - smoothstep(-.03, .012, vZUp));   // under the jaw it turns into the body's own neck skin (same texture), so the join disappears
   // hair (and brows): the scan's own hair, in the chosen colour
   vec3 hairC = zRecolorHair > .5 ? zHairTo * clamp(L / zHairLum, .2, 2.6) : c;
   vec3 col = mix(skin, hairC, mk.r);
   // facial hair: the scan's own where the chosen style has hair, shaved where it does not, filled in (stubble) where it has none
   if (zUseBeard > .5) {
    vec3 bm = texture2D(zBeardMask, vBodyUv).rgb;
    float want = max(max(bm.r * zBeardW.x, bm.g * zBeardW.y), bm.b * zBeardW.z);
    float keep = max(max(bm.r * zBeardKeep.x, bm.g * zBeardKeep.y), bm.b * zBeardKeep.z);
    float own = max(mk.g, mk.r * smoothstep(.25, .6, bm.r) * (1. - smoothstep(.0, .05, vZUp)));   // hair under the jaw and on the neck front is beard, not head hair
    vec3 shaved = zSkinTo * .9;
    vec3 beard = mix(shaved, hairC, smoothstep(.2, .5, keep));
    col = mix(col, beard, own);
    vec2 cell = vBodyUv * 2600.; float seed = fract(sin(dot(floor(cell), vec2(12.9898, 78.233))) * 43758.5453);
    float dot0 = smoothstep(.42, .16, length(fract(cell) - .5)) * step(.38, seed);
    float amt = clamp(want * ((zBeardDots > .5 ? zBeardShade : min(zBeardShade, .12)) + zBeardDots * dot0), 0., .7) * (1. - own * smoothstep(.2, .5, keep));
    vec3 tone = zRecolorHair > .5 ? zHairTo : zHairFrom;
    col = mix(col, tone * .45 + col * .12, amt);
   } else col = mix(col, hairC, mk.g);
   // eyes keep the scan's own whites; the iris takes the chosen colour
   float eye = smoothstep(.3, .45, mk.b), iris = smoothstep(.8, .95, mk.b);
   vec3 irisC = zRecolorEye > .5 ? zEyeTo * clamp(L / .22, .15, 2.2) : c;
   col = mix(col, mix(c, irisC, iris), eye);
   diffuseColor.rgb = col; }`);
 };
 m.customProgramCacheKey = () => "zScanHead2";
 return m;
}

// every scan vertex learns where it sits on this character's own skin (its texture layout), so the
// character's beard patterns (stubble, moustache, goatee, beard) land in the right place on the scanned face
function bodyUvs(mesh, head, body) {
 const g = mesh.geometry, uv = body.geometry.attributes.uv, pos = g.attributes.position, n = pos.count, out = new Float32Array(n * 2);
 if (uv) {
  const cell = .012, grid = new Map(), key = (a, b, c) => a + "," + b + "," + c;
  const bg = body.geometry, bp = bg.attributes.position, hu = bg.attributes.zHeadUp, bi = body.skeleton.bones.indexOf(head.bone);
  const toBone = new Matrix4().multiplyMatrices(body.skeleton.boneInverses[bi], body.bindMatrix), targets = bg.morphAttributes.position ?? [], infl = body.morphTargetInfluences ?? [], act = infl.map((x, i) => [i, x]).filter(([, x]) => x);
  const P = new Map(), w = new Vector3(), NB = new Map(), bn = bg.attributes.normal, nMat = new Matrix3().getNormalMatrix(toBone);
  for (let i = 0; i < bp.count; i++) { if (head.vmap[i] < 0 && !(hu && hu.getX(i) > -.09 && hu.getX(i) < .03)) continue; w.fromBufferAttribute(bp, i); for (const [t, x] of act) { const d = targets[t]; w.x += d.getX(i) * x; w.y += d.getY(i) * x; w.z += d.getZ(i) * x; } w.applyMatrix4(toBone); P.set(i, w.clone()); if (bn) NB.set(i, new Vector3().fromBufferAttribute(bn, i).applyMatrix3(nMat).normalize()); const kk = key(Math.floor(w.x / cell), Math.floor(w.y / cell), Math.floor(w.z / cell)); let L = grid.get(kk); if (!L) grid.set(kk, L = []); L.push(i); }
  const v = new Vector3(), sn = new Vector3(), zu = g.attributes.zUp, nrm = g.attributes.normal, NA = new Float32Array(n * 3);
  for (let j = 0; j < n; j++) { const q = new Vector3().fromBufferAttribute(nrm, j); NA[j * 3] = q.x; NA[j * 3 + 1] = q.y; NA[j * 3 + 2] = q.z; }
  const toMeshN = new Matrix3(), fromBoneN = new Matrix3().getNormalMatrix(mesh.matrix.clone().invert());
  for (let j = 0; j < n; j++) {
   v.fromBufferAttribute(pos, j).applyMatrix4(mesh.matrix);
   const gx = Math.floor(v.x / cell), gy = Math.floor(v.y / cell), gz = Math.floor(v.z / cell); let best = -1, bd = 1e9;
   for (let r = 1; r < 4 && best < 0; r++) for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) for (let c = -r; c <= r; c++) { const L = grid.get(key(gx + a, gy + b, gz + c)); if (!L) continue; for (const i of L) { const d = P.get(i).distanceToSquared(v); if (d < bd) { bd = d; best = i; } } }
   if (best >= 0 && zu && NB.size) { const h = zu.getX(j); const t = 1 - Math.min(1, Math.max(0, (h + .03) / .045)); if (t > 0) { const nb = NB.get(best); if (nb) { sn.fromBufferAttribute(nrm, j).applyMatrix3(toMeshN).normalize(); const nl = nb.clone().applyMatrix3(fromBoneN).normalize(); sn.lerp(nl, t * t * (3 - 2 * t)).normalize(); NA[j * 3] = sn.x; NA[j * 3 + 1] = sn.y; NA[j * 3 + 2] = sn.z; } } }
   if (best >= 0) { const near = []; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) { const L = grid.get(key(gx + a, gy + b, gz + c)); if (L) for (const i of L) near.push([P.get(i).distanceToSquared(v), i]); } near.sort((p, q) => p[0] - q[0]); let su = 0, sv = 0, sw = 0; for (const [d, i] of near.slice(0, 6)) { const w = 1 / (Math.sqrt(d) + .002); su += uv.getX(i) * w; sv += uv.getY(i) * w; sw += w; } out[j * 2] = su / sw; out[j * 2 + 1] = sv / sw; }
  }
  g.setAttribute("normal", new Float32BufferAttribute(NA, 3));
 }
 g.setAttribute("zBodyUv", new Float32BufferAttribute(out, 2));
}
// the character's chosen facial hair (set on its own skin material) carries over to the scanned face
const KEEP = {none: [0, 0, 0], stubble: [0, 0, 0], "heavy-stubble": [0, 0, 0], mustache: [0, 1, 0], goatee: [0, 0, 1], "mustache-goatee": [0, 1, 1], full: [1, 1, 1], "medium-beard": [1, 1, 1], "thick-beard": [1, 1, 1]};
function syncBeard(root, u) {
 { let b = null; root.traverse(m => { if (!b && m.isSkinnedMesh && m.name === "Body") b = m; }); const sm = b && (Array.isArray(b.material) ? b.material : [b.material]).find(x => x?.name === "Skin"); if (sm?.map) { u.zBodyMap.value = sm.map; u.zBodyTint.value.copy(sm.color); u.zBodyXf.value.set(sm.map.repeat.x, sm.map.repeat.y, sm.map.offset.x, sm.map.offset.y); u.zUseBody.value = 1; } }
 u.zBeardKeep.value.set(...(KEEP[root.userData.zmFacial] ?? [1, 1, 1]));
 let body = null; root.traverse(m => { if (!body && m.isSkinnedMesh && m.name === "Body") body = m; });
 const mat = body && (Array.isArray(body.material) ? body.material : [body.material]).find(x => x?.name === "Skin");
 const zb = mat?.userData?.zmBeard;
 globalThis.zScanBeardDbg = {mat: !!mat, zb: !!zb, keys: zb ? Object.keys(zb) : null, w: zb?.zmBeardWeights?.value?.toArray?.(), shade: zb?.zmBeardShade?.value};
 if (!zb?.zmBeardMask?.value) { u.zUseBeard.value = 0; return; }
 u.zBeardMask.value = zb.zmBeardMask.value; u.zBeardW.value.copy(zb.zmBeardWeights.value); u.zBeardShade.value = zb.zmBeardShade.value; u.zBeardDots.value = zb.zmBeardDots.value; u.zUseBeard.value = 1;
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
  const nx = tgt.cx + (x - src.cx) * ((tgt.rx - .0012) / Math.max(src.rx, .01)), nz = tgt.cz + (z - src.cz) * ((tgt.rz - .0012) / Math.max(src.rz, .01));
  w.addScaledVector(head.side, (nx - x) * blend).addScaledVector(head.front, (nz - z) * blend);
  w.applyMatrix4(Mi); pos.setXYZ(i, w.x, w.y, w.z);
 }
 pos.needsUpdate = true;   // the scan keeps its own smooth shading; only the neck's shading is matched to the body (bodyUvs)
}
function markHeights(mesh, head) {
 const g = mesh.geometry, pos = g.attributes.position, v = new Vector3(), a = new Float32Array(pos.count);
 for (let i = 0; i < pos.count; i++) { v.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrix); a[i] = v.dot(head.up) - head.chinH; }
 g.setAttribute("zUp", new Float32BufferAttribute(a, 1));
}

// Facial hair strands (the game's own beard / moustache / goatee) are moved onto the scanned face: every strand
// point shifts by how far the scanned skin sits from the character's own skin at that spot.
function fitStrands(root, out, head, body) {
 const spos = out.geometry.attributes.position, sv = new Vector3(), scan = [];
 for (let i = 0; i < spos.count; i++) { sv.fromBufferAttribute(spos, i).applyMatrix4(out.matrix); scan.push(sv.clone()); }
 const cell = .01, grid = new Map(), key = (a, b, c) => a + "," + b + "," + c;
 for (let i = 0; i < scan.length; i++) { const q = scan[i]; const k = key(Math.floor(q.x / cell), Math.floor(q.y / cell), Math.floor(q.z / cell)); let L = grid.get(k); if (!L) grid.set(k, L = []); L.push(i); }
 const near = q => { const gx = Math.floor(q.x / cell), gy = Math.floor(q.y / cell), gz = Math.floor(q.z / cell); let best = null, bd = 1e9; for (let r = 1; r < 5 && !best; r++) for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) for (let c = -r; c <= r; c++) { const L = grid.get(key(gx + a, gy + b, gz + c)); if (!L) continue; for (const i of L) { const d = scan[i].distanceToSquared(q); if (d < bd) { bd = d; best = scan[i]; } } } return best; };
 // displacement at each of the character's own face points (lower face only)
 const fp = [], fd = [], noseH = head.nose.dot(head.up), front0 = head.earMid.dot(head.front);
 for (const q of head.pts) { const h = q.dot(head.up); if (h > noseH + .02 || q.dot(head.front) < front0 - .01) continue; const t = near(q); if (!t) continue; const d = t.clone().sub(q); if (d.length() > .035) continue; fp.push(q); fd.push(d); }
 if (fp.length < 30) return;
 const g2 = new Map(), c2 = .015; for (let i = 0; i < fp.length; i++) { const q = fp[i]; const k = key(Math.floor(q.x / c2), Math.floor(q.y / c2), Math.floor(q.z / c2)); let L = g2.get(k); if (!L) g2.set(k, L = []); L.push(i); }
 const bi = body.skeleton.bones.indexOf(head.bone);
 root.traverse(o => {
  if (!o.isSkinnedMesh || !/^zm_strands_/.test(o.name) || /eyebrow/.test(o.name)) return;
  if (!o.userData.zStrandOwn) { o.geometry = o.geometry.clone(); o.userData.zStrandOwn = 1; }   // clones share geometry: reshape only this character's copy
  let g = o.geometry, pos = g.attributes.position;
  if (!o.userData.zStrandOrig) { const a = new Float32Array(pos.count * 3); for (let i = 0; i < pos.count; i++) { a[i * 3] = pos.getX(i); a[i * 3 + 1] = pos.getY(i); a[i * 3 + 2] = pos.getZ(i); } o.userData.zStrandOrig = a; }   // stored compressed: read real positions
  const orig = o.userData.zStrandOrig;
  if (!(pos.array instanceof Float32Array) || pos.normalized) { g.setAttribute('position', new Float32BufferAttribute(orig.slice(), 3)); pos = g.attributes.position; }
  const sk = o.skeleton, j = sk.bones.indexOf(head.bone); if (j < 0 || bi < 0) return;
  const toBone = new Matrix4().multiplyMatrices(sk.boneInverses[j], o.bindMatrix), back = toBone.clone().invert(), lin3 = new Matrix4().extractRotation(back), sc = new Vector3().setFromMatrixScale(back);
  const v = new Vector3(), dsum = new Vector3();
  for (let i = 0; i < pos.count; i++) {
   v.set(orig[i * 3], orig[i * 3 + 1], orig[i * 3 + 2]).applyMatrix4(toBone);
   const gx = Math.floor(v.x / c2), gy = Math.floor(v.y / c2), gz = Math.floor(v.z / c2); dsum.set(0, 0, 0); let ws = 0;
   for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) { const L = g2.get(key(gx + a, gy + b, gz + c)); if (!L) continue; for (const k of L) { const d2 = fp[k].distanceToSquared(v); if (d2 > c2 * c2 * 2.25) continue; const w = 1 / (Math.sqrt(d2) + .004); dsum.addScaledVector(fd[k], w); ws += w; } }
   if (ws > 0) v.addScaledVector(dsum, 1 / ws);
   v.applyMatrix4(back); pos.setXYZ(i, v.x, v.y, v.z);
  }
  pos.needsUpdate = true; g.computeBoundingSphere(); o.userData.zStrandFit = out.userData.scanHeadKey;
 });
}
function restoreStrands(root) {
 root.traverse(o => { const a = o.userData?.zStrandOrig; if (!a || !o.geometry) return; o.geometry.setAttribute('position', new Float32BufferAttribute(a.slice(), 3)); o.geometry.attributes.position.needsUpdate = true; o.geometry.computeBoundingSphere(); delete o.userData.zStrandFit; });
}

/** Wear the scanned head `key` on a shared-body avatar. */
export async function attachScanHead(root, key, {skin = "#c8a080", hairColor = null} = {}) {
 if (!FILES[key]) return false;
 const token = (root.userData.zScanHeadTok = (root.userData.zScanHeadTok || 0) + 1);
 const {mesh: src, mask, meta, local} = await load(key);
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
 out.material = material(src, meta, skin, hairColor, bodySkin, mask);
 { const bc = bodySkinColor(root); if (bc) headUniforms.get(out.material).zSkinTo.value.copy(bc); }   // match the skin this body really has (refined to the neck colour below)
 out.matrixAutoUpdate = false;
 out.matrix.copy(new Matrix4().makeTranslation(O.x, O.y, O.z).multiply(M).multiply(T).multiply(local));
 out.userData.scanHeadKey = key;
 head.bone.add(out);
 headWeights(body); headHeights(body, head); fitNeck(out, head); if (!out.geometry.attributes.zUp) out.geometry = out.geometry.clone(); markHeights(out, head); bodyUvs(out, head, body);
 { const nc = neckSkinColor(root, body, head); if (nc) { headUniforms.get(out.material).zSkinTo.value.copy(nc); root.userData.zNeckSkin = nc; } }
 fitStrands(root, out, head, body);
 {const u = headUniforms.get(out.material); syncBeard(root, u); const e = root.userData.zmEyes; if (e) { u.zEyeTo.value.set(e); u.zRecolorEye.value = 1; } }
 hideOwnHead(body, true);
 headParts(root, body, true);
 removeScanHair(root); removeScanBeard(root);   // the scan's own hair and face replace them
 root.userData.zScanHead = key;
 const chk = v => { const q = v.clone().applyMatrix4(out.matrix); return [+q.dot(head.up).toFixed(3), +q.dot(head.front).toFixed(3)]; };
 let wn = null, wq = null; try { const k = head.pts.indexOf(head.nose); let vi = -1; for (let i = 0; i < head.vmap.length; i++) if (head.vmap[i] === k) { vi = i; break; } const v = new Vector3(); body.getVertexPosition(vi, v); body.localToWorld(v); wn = v.toArray().map(x => +x.toFixed(3)); root.updateWorldMatrix(true, true); const q = rn.clone().applyMatrix4(out.matrix); head.bone.localToWorld(q); wq = q.toArray().map(x => +x.toFixed(3)); } catch (e) { wn = String(e); }
 globalThis.zScanHeadDbg = {aw, sW, worldNoseSkin: wn, worldNoseScan: wq, boneScale: head.bone.getWorldScale(new Vector3()).toArray().map(x => +x.toFixed(3)), key, s, sEar, sFace, noseH: +head.nose.dot(head.up).toFixed(3), chinH: +head.chinH.toFixed(3), crown: +head.crown.toFixed(3), earH: +head.earMid.dot(head.up).toFixed(3), neckH: +nk.dot(head.up).toFixed(3), neckF: +nk.dot(head.front).toFixed(3), noseF: +head.nose.dot(head.front).toFixed(3), placedNose: chk(rn), placedChin: chk(rc), placedNeck: chk(new Vector3(...(meta.neck || [0, 0, 0]))), nNeck: head.neckPts.length};
 return true;
}
globalThis.zScanHeadProbe = scene => { const out = []; scene.traverse(o => { if (o.name !== SCAN_HEAD_MESH) return; const u = headUniforms.get(o.material); let r = o; while (r.parent && !r.userData?.zmCurls) r = r.parent; out.push({has: !!u, use: u?.zUseBeard.value, keep: u?.zBeardKeep.value.toArray(), w: u?.zBeardW.value.toArray(), facial: r.userData?.zmFacial, eye: u?.zRecolorEye.value, hair: u?.zRecolorHair.value, matId: o.material.uuid.slice(0, 6)}); }); return out; };
export function recolorScanHead(root, {skin, hairColor, eyes, facial} = {}) {
 if (facial !== undefined) root.userData.zmFacial = facial;
 let bd = null; root.traverse(m => { if (!bd && m.isSkinnedMesh && m.name === "Body") bd = m; });
 const bc = (bd && bd.geometry.attributes.zHeadUp && neckSkinColor(root, bd)) || bodySkinColor(root);
 if (eyes !== undefined) root.userData.zmEyes = eyes || null;
 root.traverse(o => { const u = o.name === SCAN_HEAD_MESH && headUniforms.get(o.material); if (!u) return; if (bc) u.zSkinTo.value.copy(bc); else if (skin) u.zSkinTo.value.set(skin); if (hairColor === null) u.zRecolorHair.value = 0; else if (hairColor) { u.zHairTo.value.set(hairColor); u.zRecolorHair.value = 1; } const e = root.userData.zmEyes; u.zRecolorEye.value = e ? 1 : 0; if (e) u.zEyeTo.value.set(e); syncBeard(root, u); });
}
export function removeScanHead(root, keepHidden = false) {
 const gone = []; root.traverse(o => { if (o.name === SCAN_HEAD_MESH) gone.push(o); });
 for (const o of gone) { o.parent?.remove(o); o.material?.dispose?.(); }
 if (keepHidden) return;
 let body = null; root.traverse(m => { if (!body && m.isSkinnedMesh && m.name === "Body") body = m; });
 if (body && body.material) hideOwnHead(body, false);
 restoreStrands(root);
 if (root.userData.zScanHeadHidden) headParts(root, body, false);
 root.userData.zScanHead = null;
}
/** After the look is (re)applied: the character's own head pieces stay hidden while a scan head is worn. */
export function rehideScanHeadParts(root) {
 if (!root.userData.zScanHead) return;
 for (const o of root.userData.zScanHeadHidden?.keys() ?? []) o.visible = false;
 root.traverse(o => { if (/^zm_scan_(hair|beard)$/.test(o.name) || /^zm_strands_.*eyebrow/.test(o.name)) o.visible = false; });   // the scan has its own brows
}
