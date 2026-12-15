// Curly hair for the shared male body: springy ringlets grown from the scalp.
// The roots are sampled on the body's scalp (scalp-mask.webp, R channel, in
// the body's UV layout) after the preset's morphs, so the curls sit on every
// head shape. The mesh is built in the head bone's space and rides on it.
import {BufferGeometry, Color, Float32BufferAttribute, Matrix3, Matrix4, Mesh, MeshStandardMaterial, RepeatWrapping, SRGBColorSpace, Texture, TextureLoader, Uint32BufferAttribute, Vector2, Vector3} from "three";

const HEAD_BONE = "Bip01_Head";
export const CURLS_MESH = "zm_curls";

// The scalp mask was painted from the head mesh, so its edge steps along the triangles.
// Soften it once, so every hairline is a smooth curve instead of a saw-tooth.
let smoothed = null;
function smoothMask(image) {
 if (smoothed?.source === image) return smoothed.canvas;
 const canvas = document.createElement("canvas");
 canvas.width = image.width; canvas.height = image.height;
 const context = canvas.getContext("2d");
 context.filter = `blur(${Math.max(2, Math.round(image.width / 160))}px)`;
 context.drawImage(image, 0, 0);
 smoothed = {source: image, canvas};
 return canvas;
}
let maskData = null;
function readMask(image) {
 if (maskData?.image === image) return maskData;
 const canvas = document.createElement("canvas");
 canvas.width = image.width; canvas.height = image.height;
 const context = canvas.getContext("2d", {willReadFrequently: true});
 context.drawImage(smoothMask(image), 0, 0);
 maskData = {image, width: image.width, height: image.height, pixels: context.getImageData(0, 0, image.width, image.height).data};
 return maskData;
}
// glTF UVs: v = 0 is the top row of the image (textures load with flipY off).
function maskAt(mask, u, v) {
 const x = Math.min(mask.width - 1, Math.max(0, Math.floor(u * mask.width)));
 const y = Math.min(mask.height - 1, Math.max(0, Math.floor(v * mask.height)));
 return mask.pixels[(y * mask.width + x) * 4] / 255;
}

// Tileable close-up of tight coils: dark gaps with glossy little ring highlights.
// Tight-coil surface (baked by tools/avatar-pipeline/curl_maps.py, original, CC0): normal + shading.
const surfaces = {};
const SURFACE_FILES = {curl: ["curl-normal-v1.webp", "curl-shade-v1.webp"], combed: ["hair-combed-normal-v1.webp", "hair-combed-shade-v1.webp"], messy: ["hair-messy-normal-v1.webp", "hair-messy-shade-v1.webp"], stubble: ["hair-stubble-normal-v1.webp", "hair-stubble-shade-v1.webp"]};
function maps(kind) {
 if (surfaces[kind]) return surfaces[kind];
 const loader = new TextureLoader(), load = (file, srgb) => { const t = loader.load(new URL("./assets/" + file, import.meta.url).href); t.wrapS = t.wrapT = RepeatWrapping; t.anisotropy = 8; if (srgb) t.colorSpace = SRGBColorSpace; return t; };
 const [normal, shade] = SURFACE_FILES[kind];
 return surfaces[kind] = {normal: load(normal, false), shade: load(shade, true)};
}
// Every men's cut is built the same way: the scalp lifted into a hair mass with
// a strand/coil surface, trimmed by the cut's line (side, back), with a soft
// fade below it. h = height on the crown (m); taper = scissor taper toward the
// ears and nape; quiff = extra lift at the front top; coils = loose coils on top.
export const HAIR_CUTS = {
 curls:    {surface: "curl", side: 0, back: 0, soft: .2, h: .024, sideTrim: .5, taper: .6, uv: [9, 4.5], rough: .66, normal: 2, coils: 3400, coilR: .0034},/* owner: rounded, voluminous tight ringlets like the reference */
 afro:     {surface: "curl", stubble: "fade", side: .64, back: .48, soft: .22, h: .024, sideTrim: .3, uv: [11, 5.5], rough: .74, normal: 1.6, coils: 2400},
 short:    {surface: "messy", side: 0, back: 0, soft: .2, h: .0078, sideTrim: .55, taper: 1, uv: [16, 8], rough: .74, normal: 1.8, coils: 2600, lock: .011, mess: .9},
 textured: {surface: "messy", side: 0, back: 0, soft: .2, h: .0085, sideTrim: .6, taper: 1, quiff: .013, uv: [14, 7], rough: .72, normal: 1.8, coils: 3000, lock: .013, mess: 1.4, spike: .004},
 fade:     {surface: "messy", stubble: "fade", side: .66, back: .5, soft: .2, h: .0075, sideTrim: .3, uv: [16, 8], rough: .74, normal: 1.8, coils: 2200, lock: .01, mess: 1.1},
 slick:    {surface: "combed", stubble: "fade", side: .42, back: .36, soft: .22, h: .0082, sideTrim: .45, taper: 1, uv: [20, 10], rough: .62, normal: 1.6, coils: 3400, lock: .011, mess: .5, flow: "back", lockLift: .45},/* owner: short textured crop brushed back with a low taper fade, like the reference */
 // owner: the Fade follows skin tone - lighter tones get a swept-back combed top, darker tones a tight curly top; both over a skin fade
 fadeLight: {surface: "combed", stubble: "fade", side: .62, back: .5, soft: .2, h: .0105, sideTrim: .3, taper: 1, quiff: .008, uv: [18, 7], rough: .5, normal: 1.5, coils: 3000, lock: .018, mess: .3, flow: "back", lockLift: .4},
 fadeDark:  {surface: "curl", stubble: "fade", side: .66, back: .5, soft: .2, h: .0105, sideTrim: .3, uv: [13, 6.5], rough: .76, normal: 1.7, coils: 2600},
 buzz:     {surface: "stubble", mass: false, stubble: "full", stubbleOpacity: 1, side: 0, back: 0, soft: .05, h: 0, sideTrim: 0, uv: [46, 23], rough: .9, normal: 1.3},/* owner: even short buzz with a crisp hairline */
};
export const HAIR_CUT_STYLES = new Set(Object.keys(HAIR_CUTS));
// The cut: a short curly top with a high skin fade on the sides and back.
// 1 on top, 0 where the fade takes the hair to skin.
let stubbleTex = null;
function stubbleAlpha() {
 if (stubbleTex) return stubbleTex;
 stubbleTex = new TextureLoader().load(new URL("./assets/hair-stubble-alpha-v1.webp", import.meta.url).href);
 stubbleTex.wrapS = stubbleTex.wrapT = RepeatWrapping; stubbleTex.anisotropy = 8;
 return stubbleTex;
}
function lineOf(lateral, frontness, cut) {
 return cut.side * smooth(.25, .8, lateral) + cut.back * smooth(-.2, -.85, frontness) * (1 - smooth(.25, .8, lateral));
}
// The natural edge of the hair: rounded nape, and the hair thins out around the ears
// (smooth, so the cut never shows the steps of the head mesh or the neck seam).
function edgeOf(lateral, frontness, rise) {
 const back = smooth(.1, -.6, frontness);
 const nape = smooth(.05 + .1 * smooth(.2, .7, lateral), .17 + .12 * smooth(.2, .7, lateral), rise);
 const ear = 1 - smooth(.6, .85, lateral) * (1 - smooth(.3, .5, rise)) * (1 - back * .5);
 return (back > 0 ? 1 - back + back * nape : 1) * ear;
}
function topOf(lateral, frontness, rise, cut = HAIR_CUTS.curls) {
 const line = lineOf(lateral, frontness, cut), edge = edgeOf(lateral, frontness, rise);
 return (line <= .001 ? 1 : smooth(line - .03, line + cut.soft, rise)) * edge;
}

function random(seed) {
 return () => {
  seed |= 0; seed = seed + 0x6D2B79F5 | 0;
  let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
  t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
  return ((t ^ t >>> 14) >>> 0) / 4294967296;
 };
}
// Curl length: fullest on the crown, short at the sides, nape and hairline.
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/**
 * Build (or rebuild) the curls on a shared-body avatar.
 * Returns false when the body, head bone or mask is not ready.
 */
export function buildSharedCurls(root, maskImage, opts = {}) {
 try { const t0 = performance.now(), r = buildHair(root, maskImage, opts); (globalThis.zercondaHairTimes ||= []).push([opts.style, Math.round(performance.now() - t0)]); return r; }
 catch (error) { (globalThis.zercondaHairErrors ||= []).push(String(error?.stack || error).slice(0, 600)); console.warn("Hair build", error); return false; }
}
function buildHair(root, maskImage, {color = "#211c1a", seed = 7, style = "curls"} = {}) {
 const cut = HAIR_CUTS[style] ?? HAIR_CUTS.curls;
 let body = null;
 root.traverse(mesh => { if (!body && mesh.isSkinnedMesh && mesh.name === "Body") body = mesh; });
 if (!body || !maskImage?.width) return false;
 const boneIndex = body.skeleton.bones.findIndex(bone => bone.name === HEAD_BONE);
 if (boneIndex < 0) return false;
 const bone = body.skeleton.bones[boneIndex];
 removeSharedCurls(root);

 const mask = readMask(maskImage);
 const geometry = body.geometry;
 const position = geometry.attributes.position, normal = geometry.attributes.normal, uv = geometry.attributes.uv;
 const index = geometry.index;
 if (!index || !uv) return false;

 // Morphed rest positions of the body, in the head bone's space.
 const toBone = new Matrix4().multiplyMatrices(body.skeleton.boneInverses[boneIndex], body.bindMatrix);
 const toBoneNormal = new Matrix3().getNormalMatrix(toBone);
 const targets = geometry.morphAttributes.position ?? [];
 const influences = body.morphTargetInfluences ?? [];
 const active = influences.map((value, at) => [at, value]).filter(([, value]) => value);
 const vertexCount = position.count;
 const points = new Float32Array(vertexCount * 3), normals = new Float32Array(vertexCount * 3);
 const scratch = new Vector3();
 const headVertex = new Uint8Array(vertexCount), scalpVertex = new Uint8Array(vertexCount), core = new Uint8Array(vertexCount), maskOf = new Float32Array(vertexCount);
 const skinIndex = geometry.attributes.skinIndex, skinWeight = geometry.attributes.skinWeight;
 // only the head itself: other body parts whose UVs overlap the scalp area
 // would otherwise sprout stray curls in the air around the body
 const onHead = i => { if (!skinIndex || !skinWeight) return true; let w = 0; for (let c = 0; c < 4; c++) { const j = skinIndex.getComponent(i, c); if (j === boneIndex || /head/i.test(body.skeleton.bones[j]?.name || "")) w += skinWeight.getComponent(i, c); } return w > .5; };
 for (let i = 0; i < vertexCount; i++) {
  if (!onHead(i)) continue;
  const m = maskAt(mask, uv.getX(i), uv.getY(i));
  scalpVertex[i] = m >= .03 ? 1 : 0; maskOf[i] = m; core[i] = m >= .2 ? 1 : 0; headVertex[i] = 1;
  scratch.fromBufferAttribute(position, i);
  for (const [target, value] of active) {
   const delta = targets[target];
   scratch.x += delta.getX(i) * value; scratch.y += delta.getY(i) * value; scratch.z += delta.getZ(i) * value;
  }
  scratch.applyMatrix4(toBone);
  points[i * 3] = scratch.x; points[i * 3 + 1] = scratch.y; points[i * 3 + 2] = scratch.z;
  scratch.fromBufferAttribute(normal, i).applyMatrix3(toBoneNormal).normalize();
  normals[i * 3] = scratch.x; normals[i * 3 + 1] = scratch.y; normals[i * 3 + 2] = scratch.z;
 }

 // "Up" and "down" of the head in bone space (the body is modelled Y-up).
 const up = new Vector3(0, 1, 0).applyMatrix3(toBoneNormal).normalize();
 const front = new Vector3(0, 0, 1).applyMatrix3(toBoneNormal).normalize();
 const earAxis = new Vector3().crossVectors(up, front).normalize();

 // Scalp triangles, weighted by area.
 const triangles = [], areas = [];
 let total = 0;
 const a = new Vector3(), b = new Vector3(), c = new Vector3();
 for (let at = 0; at < index.count; at += 3) {
  const i0 = index.getX(at), i1 = index.getX(at + 1), i2 = index.getX(at + 2);
  if (!(scalpVertex[i0] || scalpVertex[i1] || scalpVertex[i2])) continue;
  // one ring past the scalp too, so the hairline is set by the smooth mask curve, not the mesh edge
  if (!(headVertex[i0] && headVertex[i1] && headVertex[i2])) continue;
  a.fromArray(points, i0 * 3); b.fromArray(points, i1 * 3); c.fromArray(points, i2 * 3);
  const area = b.sub(a).cross(c.sub(a)).length() / 2;
  total += area; triangles.push(i0, i1, i2); areas.push(total);
 }
 if (!areas.length) return false;

 // Head centre (for the outward direction) from the scalp vertices.
 const centre = new Vector3();
 let scalpCount = 0;
 for (let i = 0; i < vertexCount; i++) if (core[i]) { centre.x += points[i * 3]; centre.y += points[i * 3 + 1]; centre.z += points[i * 3 + 2]; scalpCount++; }
 centre.divideScalar(scalpCount);
 let crown = -Infinity, low = Infinity;
 for (let i = 0; i < vertexCount; i++) if (core[i]) {
  const height = points[i * 3] * up.x + points[i * 3 + 1] * up.y + points[i * 3 + 2] * up.z;
  crown = Math.max(crown, height); low = Math.min(low, height);
 }
 centre.addScaledVector(up, -(crown - low) * .55);

 const rand = random(seed);
 const base = new Color(color);
 // the cut is judged from the middle of the skull (at ear-top height), not the low scalp centroid
 const skull = centre.clone().addScaledVector(up, (crown - low) * .32);

 // Find the ears on the head mesh (the parts that stick out furthest to each side), so every cut
 // keeps a clean arc of skin around them, the way a barber lines around the ear.
 const ears = {};
 {
  const pts = [], p = new Vector3();
  for (let i = 0; i < vertexCount; i++) {
   if (!onHead(i) || maskAt(mask, uv.getX(i), uv.getY(i)) >= .03) continue;   // the ear is skin, never scalp
   p.fromBufferAttribute(position, i);
   for (const [target, value] of active) { const delta = targets[target]; p.x += delta.getX(i) * value; p.y += delta.getY(i) * value; p.z += delta.getZ(i) * value; }
   p.applyMatrix4(toBone).sub(skull);
   const x = p.dot(earAxis), f = p.dot(front), h = p.dot(up);
   if (h < -(crown - low) * 1.2 || h > (crown - low)) continue;   // the head only, not the neck
   pts.push(x, f, h);
  }
  for (const side of [1, -1]) {
   let far = 0;
   for (let k = 0; k < pts.length; k += 3) far = Math.max(far, pts[k] * side);
   let n0 = 0, f0 = Infinity, f1 = -Infinity, h0 = Infinity, h1 = -Infinity;
   for (let k = 0; k < pts.length; k += 3) {
    if (pts[k] * side < far - .016) continue;
    n0++; f0 = Math.min(f0, pts[k + 1]); f1 = Math.max(f1, pts[k + 1]); h0 = Math.min(h0, pts[k + 2]); h1 = Math.max(h1, pts[k + 2]);
   }
   if (n0 > 8) ears[side] = {fc: (f0 + f1) / 2, hc: (h0 + h1) / 2 + .004, fr: (f1 - f0) / 2 + .008, hr: (h1 - h0) / 2 + .014};
  }
 }
 globalThis.zercondaHairEars = ears;
 const earDelta = new Vector3();
 // 1 = hair allowed, 0 = on or right around the ear
 const earClear = point => {
  earDelta.subVectors(point, skull);
  const x = earDelta.dot(earAxis), e = ears[x >= 0 ? 1 : -1];
  if (!e || Math.abs(x) < .03) return 1;
  const u = (earDelta.dot(front) - e.fc) / e.fr, w = (earDelta.dot(up) - e.hc) / e.hr;
  return smooth(1, 1.18, Math.sqrt(u * u + w * w));
 };
 const rise = p => ((p.x * up.x + p.y * up.y + p.z * up.z) - low) / Math.max(1e-6, crown - low);
 // Height of the curl mass over the scalp: fullest on the crown, a touch lower at the front line.
 const height = (n, coverage, top, r = 1) => {
  // fullest on the crown; trimmed close at the front line and the temples so it reads as a cut, not a cap
  const crownBoost = .45 + .55 * smooth(-.1, .85, n.dot(up));
  const sideTrim = 1 - cut.sideTrim * smooth(.35, .8, Math.abs(n.dot(earAxis)));
  const frontTrim = 1 - .4 * smooth(.2, .7, n.dot(front)) * (1 - smooth(.5, .9, n.dot(up)));
  const taper = cut.taper ? .3 + .7 * smooth(.15, .7, r) : 1;
  const quiff = cut.quiff ? cut.quiff * smooth(.15, .7, n.dot(front)) * smooth(.45, .8, n.dot(up)) * smooth(.75, .98, coverage) : 0;
  const crown = cut.flatFront ? 1 : crownBoost * frontTrim;
  return (cut.h * crown * sideTrim * taper + quiff) * top * top * smooth(.3, .62, coverage);
 };

 // ---- the curl mass: the scalp lifted into a rounded, textured volume ----
 const shellIndex = new Int32Array(vertexCount).fill(-1);
 const shellPos = [], shellNrm = [], shellUv = [], shellCol = [], shellIdx = [], shellKeep = [], shellTris = [];
 const vtxTop = new Float32Array(vertexCount).fill(-1);
 const v = new Vector3(), n = new Vector3(), dir = new Vector3();
 const okAt = new Int8Array(vertexCount).fill(-1);
 // ears and creases never get hair: only the outer skull, and nothing low-mask on the sides of the head
 const onSkull = i => {
  if (okAt[i] >= 0) return okAt[i] === 1;
  v.fromArray(points, i * 3); dir.subVectors(v, skull).normalize(); n.fromArray(normals, i * 3);
  const lateral = Math.abs(dir.dot(earAxis));
  const ok = n.dot(dir) > .3 && lateral < .97;
  okAt[i] = ok ? 1 : 0;
  return ok;
 };
 const topAt = i => {
  if (vtxTop[i] >= 0) return vtxTop[i];
  v.fromArray(points, i * 3); n.subVectors(v, skull).normalize();
  return vtxTop[i] = topOf(Math.abs(n.dot(earAxis)), n.dot(front), rise(v), cut) * earClear(v);
 };
 const shellMaskUv = [], info = new Map(), dupes = new Map();
 const vertexInfo = vertex => {
  let rec = info.get(vertex);
  if (rec) return rec;
  const coverage = maskAt(mask, uv.getX(vertex), uv.getY(vertex));
  const tv = topAt(vertex);
  v.fromArray(points, vertex * 3); dir.subVectors(v, skull).normalize();
  const lift = height(dir, coverage, tv, rise(v));
  n.fromArray(normals, vertex * 3);
  v.addScaledVector(n, Math.max(lift, .0004) + (cut.base || 0));
  dir.subVectors(v, centre).normalize();
  const lon = Math.atan2(dir.dot(earAxis), dir.dot(front)) / (Math.PI * 2) + .5, lat = Math.acos(Math.max(-1, Math.min(1, dir.dot(up)))) / Math.PI;
  const tone = .9 + .2 * rand();
  rec = {p: [v.x, v.y, v.z], n: [n.x, n.y, n.z], lon, lat, keep: tv, m: [uv.getX(vertex), uv.getY(vertex)], c: [base.r * tone, base.g * tone, base.b * tone]};
  info.set(vertex, rec);
  return rec;
 };
 const emit = (rec, lon) => {
  shellPos.push(...rec.p); shellNrm.push(...rec.n); shellCol.push(...rec.c); shellMaskUv.push(...rec.m); shellKeep.push(rec.keep);
  shellUv.push(lon * cut.uv[0], rec.lat * cut.uv[1]);
  return shellPos.length / 3 - 1;
 };
 for (let at = 0; at < triangles.length; at += 3) {
  const tri = [triangles[at], triangles[at + 1], triangles[at + 2]];
  // every scalp triangle is kept; the per-texel cut (below) draws the edge, so it never follows mesh steps
  if (cut.mass === false || !tri.every(onSkull)) continue;
  shellTris.push(tri[0], tri[1], tri[2]);
  const recs = tri.map(vertexInfo);
  // the wrap-around at the back of the head: give that triangle its own copies so the texture does not squeeze
  const lons = recs.map(r => r.lon), wraps = Math.max(...lons) - Math.min(...lons) > .5;
  tri.forEach((vertex, k) => {
   if (wraps && recs[k].lon < .5) {
    if (!dupes.has(vertex)) dupes.set(vertex, emit(recs[k], recs[k].lon + 1));
    shellIdx.push(dupes.get(vertex));
   } else {
    if (shellIndex[vertex] < 0) shellIndex[vertex] = emit(recs[k], recs[k].lon);
    shellIdx.push(shellIndex[vertex]);
   }
  });
 }
 if (!shellIdx.length && !cut.stubble) return false;

 // ---- coils on the surface: give the top its bumpy curly silhouette ----
 const STRANDS = cut.coils || 0, SEGMENTS = 10, SIDES = 5;
 const positionsOut = [], normalsOut = [], colorsOut = [], indicesOut = [];
 const rootPoint = new Vector3(), rootNormal = new Vector3(), side1 = new Vector3(), side2 = new Vector3(), helper = new Vector3();
 const path = Array.from({length: SEGMENTS + 1}, () => new Vector3());
 const tangent = new Vector3(), frameN = new Vector3(), frameB = new Vector3();
 let made = 0, tries = 0;
 while (made < STRANDS && tries++ < STRANDS * 12) {
  const pick = rand() * total;
  let lo = 0, hi = areas.length - 1;
  while (lo < hi) { const m = (lo + hi) >> 1; if (areas[m] < pick) lo = m + 1; else hi = m; }
  const [i0, i1, i2] = [triangles[lo * 3], triangles[lo * 3 + 1], triangles[lo * 3 + 2]];
  let r1 = rand(), r2 = rand();
  if (r1 + r2 > 1) { r1 = 1 - r1; r2 = 1 - r2; }
  const w0 = 1 - r1 - r2;
  const coverage = maskAt(mask, uv.getX(i0) * w0 + uv.getX(i1) * r1 + uv.getX(i2) * r2, uv.getY(i0) * w0 + uv.getY(i1) * r1 + uv.getY(i2) * r2);
  rootPoint.set(0, 0, 0).addScaledVector(a.fromArray(points, i0 * 3), w0).addScaledVector(b.fromArray(points, i1 * 3), r1).addScaledVector(c.fromArray(points, i2 * 3), r2);
  rootNormal.set(0, 0, 0).addScaledVector(a.fromArray(normals, i0 * 3), w0).addScaledVector(b.fromArray(normals, i1 * 3), r1).addScaledVector(c.fromArray(normals, i2 * 3), r2).normalize();
  dir.subVectors(rootPoint, skull).normalize();
  const top = topOf(Math.abs(dir.dot(earAxis)), dir.dot(front), rise(rootPoint), cut) * earClear(rootPoint);
  if (top < .9 || coverage < .7) continue;
  if (rootNormal.dot(dir) < .5) continue;   // not on the outer skull (ears, creases)
  const h = height(dir, coverage, top, rise(rootPoint));
  helper.set(rand() - .5, rand() - .5, rand() - .5);
  side1.crossVectors(rootNormal, helper).normalize();
  side2.crossVectors(rootNormal, side1).normalize();
  if (cut.surface === "curl") {
   // a small coil sitting in the top of the mass, its loop pointing outwards
   const coil = (cut.coilR ?? .0018) + .0012 * rand(), rise0 = h * (.55 + .2 * rand()), len = h * (.3 + .25 * rand()) + .002;
   const turns = 1.6 + rand() * 1.2, phase = rand() * Math.PI * 2;
   for (let s = 0; s <= SEGMENTS; s++) {
    const t = s / SEGMENTS, ang = phase + t * turns * Math.PI * 2;
    path[s].copy(rootPoint).addScaledVector(rootNormal, rise0 + len * t)
     .addScaledVector(side1, Math.cos(ang) * coil).addScaledVector(side2, Math.sin(ang) * coil * .8);
   }
  } else {
   // a short lock lying along the way the cut is combed, lifting a little off the mass
   if (cut.flow === "back") side1.copy(front).multiplyScalar(-1); else side1.copy(dir).addScaledVector(up, -dir.dot(up) * .6);
   side1.addScaledVector(rootNormal, -side1.dot(rootNormal));
   side1.x += (rand() - .5) * cut.mess; side1.y += (rand() - .5) * cut.mess; side1.z += (rand() - .5) * cut.mess;
   side1.addScaledVector(rootNormal, -side1.dot(rootNormal)).normalize();
   if (coverage < .85 || rise(rootPoint) < .3 || (cut.flow === "back" && (dir.dot(up) < .35 || dir.dot(front) < -.25))) continue;
   const len = cut.lock * (.6 + .8 * rand()) * smooth(.3, .6, rise(rootPoint)), lift = h * ((cut.lockLift ?? .8) + .15 * rand()), arch = h * (.08 + .15 * rand()) + (cut.spike || 0) * rand() * smooth(.6, .9, dir.dot(up));
   for (let s = 0; s <= SEGMENTS; s++) {
    const t = s / SEGMENTS;
    path[s].copy(rootPoint).addScaledVector(rootNormal, lift + arch * Math.sin(Math.PI * t * .8) - (len * t) * (len * t) / .19).addScaledVector(side1, len * t);/* owner: locks follow the round scalp instead of poking out as spikes */
   }
  }
  const first = positionsOut.length / 3, thick = (cut.surface === "curl" ? .0011 + .0006 * rand() : .00055 + .0003 * rand()), shade = .85 + .3 * rand();
  tangent.subVectors(path[1], path[0]).normalize();
  frameN.crossVectors(tangent, side1).normalize();
  for (let s = 0; s <= SEGMENTS; s++) {
   const t = s / SEGMENTS;
   const nt = helper.subVectors(path[Math.min(SEGMENTS, s + 1)], path[Math.max(0, s - 1)]).normalize();
   frameN.addScaledVector(nt, -frameN.dot(nt)).normalize();
   frameB.crossVectors(nt, frameN);
   const width = thick * (1 - .35 * t * t), tone = shade * (.7 + .3 * t);
   for (let k = 0; k < SIDES; k++) {
    const th = k / SIDES * Math.PI * 2, cx = Math.cos(th), sy = Math.sin(th);
    const nx = frameN.x * cx + frameB.x * sy, ny = frameN.y * cx + frameB.y * sy, nz = frameN.z * cx + frameB.z * sy;
    positionsOut.push(path[s].x + nx * width, path[s].y + ny * width, path[s].z + nz * width);
    normalsOut.push(nx, ny, nz);
    colorsOut.push(base.r * tone, base.g * tone, base.b * tone);
   }
  }
  for (let s = 0; s < SEGMENTS; s++) for (let k = 0; k < SIDES; k++) {
   const p0 = first + s * SIDES + k, p1 = first + s * SIDES + (k + 1) % SIDES;
   indicesOut.push(p0, p0 + SIDES, p1, p1, p0 + SIDES, p1 + SIDES);
  }
  made++;
 }

 const {normal: normalMap, shade} = maps(cut.surface);
 const shell = new BufferGeometry();
 shell.setAttribute("position", new Float32BufferAttribute(shellPos, 3));
 shell.setAttribute("normal", new Float32BufferAttribute(shellNrm, 3));
 shell.setAttribute("uv", new Float32BufferAttribute(shellUv, 2));
 shell.setAttribute("color", new Float32BufferAttribute(shellCol, 3));
 shell.setAttribute("maskUv", new Float32BufferAttribute(shellMaskUv, 2));
 shell.setAttribute("uv1", new Float32BufferAttribute(shellMaskUv, 2));   // body UVs, for the cut map
 shell.setIndex(new Uint32BufferAttribute(shellIdx, 1));
 // keep the head's own smooth normals: recomputing them would crease the wrap-around seam at the back
 shell.computeBoundingSphere();
 const shellMaterial = new MeshStandardMaterial({name: "Hair mass", vertexColors: true, map: shade, normalMap, normalScale: new Vector2(cut.normal, cut.normal), roughness: cut.rough, metalness: 0});
 // a crisp hairline: the scalp mask cuts the mass per pixel (a clean line-up, not triangle steps)
 const maskTexture = hairlineTexture(maskImage);
 // Where this cut has hair, worked out for every texel of the scalp from the real head shape
 // (not per triangle), then softened slightly: the edge is a smooth curve at any distance.
 const cutTexture = (() => {
  const S = 512, val = new Float32Array(S * S), P = new Vector3(), D = new Vector3();
  const A = new Vector3(), B = new Vector3(), C = new Vector3();
  for (let t = 0; t < shellTris.length; t += 3) {
   const [i0, i1, i2] = [shellTris[t], shellTris[t + 1], shellTris[t + 2]];
   const x0 = uv.getX(i0) * S, y0 = uv.getY(i0) * S, x1 = uv.getX(i1) * S, y1 = uv.getY(i1) * S, x2 = uv.getX(i2) * S, y2 = uv.getY(i2) * S;
   const den = (y1 - y2) * (x0 - x2) + (x2 - x1) * (y0 - y2);
   if (Math.abs(den) < 1e-9) continue;
   A.fromArray(points, i0 * 3); B.fromArray(points, i1 * 3); C.fromArray(points, i2 * 3);
   const minX = Math.max(0, Math.floor(Math.min(x0, x1, x2)) - 1), maxX = Math.min(S - 1, Math.ceil(Math.max(x0, x1, x2)) + 1);
   const minY = Math.max(0, Math.floor(Math.min(y0, y1, y2)) - 1), maxY = Math.min(S - 1, Math.ceil(Math.max(y0, y1, y2)) + 1);
   for (let py = minY; py <= maxY; py++) for (let px = minX; px <= maxX; px++) {
    const cx = px + .5, cy = py + .5;
    let w0 = ((y1 - y2) * (cx - x2) + (x2 - x1) * (cy - y2)) / den, w1 = ((y2 - y0) * (cx - x2) + (x0 - x2) * (cy - y2)) / den, w2 = 1 - w0 - w1;
    if (w0 < -.08 || w1 < -.08 || w2 < -.08) continue;
    P.set(0, 0, 0).addScaledVector(A, w0).addScaledVector(B, w1).addScaledVector(C, w2);
    D.subVectors(P, skull).normalize();
    const k = topOf(Math.abs(D.dot(earAxis)), D.dot(front), rise(P), cut) * earClear(P) * smooth(.62, .8, maskAt(mask, cx / S, cy / S));
    const at = py * S + px;
    if (k > val[at]) val[at] = k;
   }
  }
  const raw = document.createElement("canvas"); raw.width = raw.height = S;
  const rc = raw.getContext("2d"), img = rc.createImageData(S, S);
  for (let i = 0; i < val.length; i++) { const g = Math.round(val[i] * 255); img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = g; img.data[i * 4 + 3] = 255; }
  rc.putImageData(img, 0, 0);
  const soft = document.createElement("canvas"); soft.width = soft.height = S;
  const sc = soft.getContext("2d"); sc.filter = "blur(1.5px)"; sc.drawImage(raw, 0, 0);
  const tex = new Texture(soft); tex.flipY = false; tex.channel = 1; tex.needsUpdate = true;
  return tex;
 })();
 // the cut is a built-in alpha map + alpha test, so it survives the profile preview's material copies
 shellMaterial.alphaMap = cutTexture;
 shellMaterial.alphaTest = .5;
 cutTextures.set(shellMaterial, cutTexture);
 // a buzz cut lets the scalp show through the stubble
 if (cut.opacity) { shellMaterial.transparent = true; shellMaterial.opacity = cut.opacity; shellMaterial.depthWrite = false; }
 const shellMesh = new Mesh(shell, shellMaterial);
 const coils = new BufferGeometry();
 coils.setAttribute("position", new Float32BufferAttribute(positionsOut, 3));
 coils.setAttribute("normal", new Float32BufferAttribute(normalsOut, 3));
 coils.setAttribute("color", new Float32BufferAttribute(colorsOut, 3));
 coils.setIndex(new Uint32BufferAttribute(indicesOut, 1));
 coils.computeBoundingSphere();
 const coilMesh = new Mesh(coils, new MeshStandardMaterial({name: "Curls", vertexColors: true, roughness: .55, metalness: 0}));
 const layers = [];
 if (shellIdx.length) layers.push(shellMesh);
 if (positionsOut.length) layers.push(coilMesh);
 // Short stubble on the skin: the whole scalp for a buzz cut, the graded part of a fade.
 if (cut.stubble) {
  const sp = [], sn = [], su = [], sc = [], sm = [], si = [], sIndex = new Int32Array(vertexCount).fill(-1), sDup = new Map();
  const put = (vertex, wrap) => {
   v.fromArray(points, vertex * 3); dir.subVectors(v, skull).normalize();
   const lateral = Math.abs(dir.dot(earAxis)), r = rise(v);
   let density = 1;
   if (cut.stubble === "fade") { const line = lineOf(lateral, dir.dot(front), cut); density = smooth(line - .3, line + .04, r); }
   density *= smooth(.42, .85, maskOf[vertex]) * edgeOf(lateral, dir.dot(front), r) * earClear(v.fromArray(points, vertex * 3));   // a soft natural hairline, not a hard edge
   n.fromArray(normals, vertex * 3);
   v.addScaledVector(n, .0005);
   sp.push(v.x, v.y, v.z); sn.push(n.x, n.y, n.z);
   dir.subVectors(v, centre).normalize();
   const lon = Math.atan2(dir.dot(earAxis), dir.dot(front)) / (Math.PI * 2) + .5 + (wrap ? 1 : 0), lat = Math.acos(Math.max(-1, Math.min(1, dir.dot(up)))) / Math.PI;
   su.push(lon * 34, lat * 17);
   sc.push(base.r, base.g, base.b, density * (cut.stubbleOpacity ?? .9));
   sm.push(uv.getX(vertex), uv.getY(vertex));
   return sp.length / 3 - 1;
  };
  for (let at = 0; at < triangles.length; at += 3) {
   const tri = [triangles[at], triangles[at + 1], triangles[at + 2]];
   if (!tri.every(onSkull)) continue;
   const lons = tri.map(i => { v.fromArray(points, i * 3); dir.subVectors(v, centre).normalize(); return Math.atan2(dir.dot(earAxis), dir.dot(front)) / (Math.PI * 2) + .5; });
   const wraps = Math.max(...lons) - Math.min(...lons) > .5;
   tri.forEach((vertex, k) => {
    if (wraps && lons[k] < .5) { if (!sDup.has(vertex)) sDup.set(vertex, put(vertex, true)); si.push(sDup.get(vertex)); }
    else { if (sIndex[vertex] < 0) sIndex[vertex] = put(vertex, false); si.push(sIndex[vertex]); }
   });
  }
  if (si.length) {
   const g = new BufferGeometry();
   g.setAttribute("position", new Float32BufferAttribute(sp, 3));
   g.setAttribute("normal", new Float32BufferAttribute(sn, 3));
   g.setAttribute("uv", new Float32BufferAttribute(su, 2));
   g.setAttribute("color", new Float32BufferAttribute(sc, 4));
   g.setAttribute("maskUv", new Float32BufferAttribute(sm, 2));
   g.setIndex(new Uint32BufferAttribute(si, 1));
   g.computeBoundingSphere();
   const mat = new MeshStandardMaterial({name: "Stubble", vertexColors: true, alphaMap: stubbleAlpha(), transparent: true, depthWrite: false, roughness: .9, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2});
   const stubble = new Mesh(g, mat);
   stubble.renderOrder = 2;
   layers.push(stubble);
  }
 }
 for (const mesh of layers) {
  mesh.name = CURLS_MESH; mesh.frustumCulled = false; mesh.castShadow = true;
  mesh.userData.curlsOwner = root.uuid;
  bone.add(mesh);
 }
 return layers[0];
}

const cutTextures = new WeakMap();   // kept out of userData: avatar copies turn userData into plain JSON
let hairlineTex = null;
function hairlineTexture(image) {
 if (hairlineTex?.userData.source === image) return hairlineTex;
 hairlineTex = new Texture(smoothMask(image));
 hairlineTex.userData.source = image;
 hairlineTex.flipY = false;   // glTF UVs
 hairlineTex.needsUpdate = true;
 return hairlineTex;
}

export function removeSharedCurls(root) {
 const old = [];
 root.traverse(mesh => { if (mesh.name === CURLS_MESH) old.push(mesh); });
 for (const mesh of old) {
  mesh.parent?.remove(mesh);
  // A cloned avatar shares its source's curls geometry; only the builder frees it.
  if (mesh.userData.curlsOwner === root.uuid) { mesh.geometry.dispose(); cutTextures.get(mesh.material)?.dispose(); mesh.material.map = mesh.material.normalMap = null; mesh.material.dispose(); }
 }
}
