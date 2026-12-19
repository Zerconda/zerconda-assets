// Shared-body avatars. Every preset uses the same rigged body
// (assets/zerconda-male-v2.glb, MakeHuman/MPFB, CC0) and differs only in morph
// settings, skin texture, eyes, hair and facial hair, so every clothing item
// fits every preset.
import {CanvasTexture, Color, NoColorSpace, SRGBColorSpace, TextureLoader, Vector3} from "three";
import {attachScan, removeScanHair, removeScanBeard, recolorScan, SCAN_HAIR_STYLES} from "./scan-hair.js?v=20261215-shell8";
import {attachScanHead, removeScanHead, recolorScanHead, rehideScanHeadParts} from "./scan-head.js?v=20261215-head25";
import {attachHairFit, removeHairFit, recolorHairFit, attachBeardFit, removeBeardFit} from "./scan-hairfit.js?v=20261215-fit21";
import {buildSharedCurls, removeSharedCurls, CURLS_MESH, HAIR_CUT_STYLES} from "./avatar-curls.js?v=20261215-cuts26";

export const SHARED_MALE_ASSET = "./assets/zerconda-male-v2.glb?v=20261208-v256";
export const SHARED_FEMALE_ASSET = "./assets/zerconda-female-v1.glb?v=20261208-v256";
export const SHARED_TEMPLATE_MODEL = "resident-10";

// Test switch: ?avatars=shared (remembered) shows the presets in the profile.
export function sharedAvatarsEnabled() {
 try {
  const value = new URLSearchParams(location.search).get("avatars");
  if (value === "shared") localStorage.setItem("zerconda-shared-avatars", "1");
  if (value === "legacy") localStorage.setItem("zerconda-shared-avatars", "0");
  return localStorage.getItem("zerconda-shared-avatars") !== "0"; // new characters are the default; ?avatars=legacy opts out
 } catch { return false; }
}

// MakeHuman community skins (Skins 02 pack, all CC0).
const SKIN_DIR = "./assets/avatar-skins/";
export const SHARED_SKINS = {
 africanMiddleage: {map: "male-african-middleage.webp", normal: "male-african-middleage-normal.webp", tone: "#ffffff", credit: "Mindfront", avg: "#6e4532"},
 bronze: {map: "male-light-bronze.webp", tone: "#ffffff", credit: "MargaretToigo", avg: "#d79466"},
 freckles: {map: "male-light-freckles.webp", tone: "#ffffff", credit: "MargaretToigo", avg: "#e3ae92"},
 ginger: {map: "male-light-ginger.webp", tone: "#ffffff", credit: "MargaretToigo", avg: "#e3ab8c"},
 oldEurasian: {map: "male-old-eurasian.webp", tone: "#ffffff", credit: "OnlyTheGhosts", avg: "#daa47f"},
 slavicMiddleage: {map: "male-slavic-middleage.webp", tone: "#ffffff", credit: "jartur69", avg: "#c4a890"},
 slavicOld: {map: "male-slavic-old.webp", tone: "#ffffff", credit: "jartur69", avg: "#c1a892"},
 // MakeHuman system skins (CC0) for the women.
 fYoungLight: {map: "female-young-light.webp", tone: "#ffffff", female: true, avg: "#cea083"},
 fYoungLight2: {map: "female-young-light2.webp", tone: "#ffffff", female: true, avg: "#cc9a7d"},
 fYoungDark: {map: "female-young-dark.webp", tone: "#ffffff", female: true, avg: "#693b2b"},
 fYoungAsian: {map: "female-young-asian.webp", tone: "#ffffff", female: true, avg: "#cda07c"},
 fMiddleLight: {map: "female-middle-light.webp", tone: "#ffffff", female: true, avg: "#d2a88a"},
 fMiddleDark: {map: "female-middle-dark.webp", tone: "#ffffff", female: true, avg: "#6a3c2a"},
 fMiddleAsian: {map: "female-middle-asian.webp", tone: "#ffffff", female: true, avg: "#d7af8d"},
 fOldLight: {map: "female-old-light.webp", tone: "#ffffff", female: true, avg: "#dcb79e"},
 fOldDark: {map: "female-old-dark.webp", tone: "#ffffff", female: true, avg: "#682d19"},
 fOldAsian: {map: "female-old-asian.webp", tone: "#ffffff", female: true, avg: "#ca9570"},
};

// Face shapes: each preset gets its own combination of face sliders so the
// fifteen read as different people, not one face with different skins.
const FACES = {
 "zm-01": {cheekbones_high: .6, brow_ridge_low: .4, nose_width_high: .4, lips_high: .3, head_width_high: .3},
 "zm-02": {head_round_low: .5, nose_length_high: .4, nose_bridge_high: .3, eye_spacing_low: .3, mouth_width_low: .3, jaw_width_high: .2},
 "zm-03": {cheekbones_high: .5, nose_bridge_low: .5, eye_height_high: .3, jaw_width_low: .4, chin_height_low: .3, forehead_high: .3},
 "zm-04": {head_round_high: .5, nose_width_high: .3, nostrils_high: .4, chin_width_high: .5, cheek_volume_high: .5, eye_size_low: .3},
 "zm-05": {head_width_high: .4, chin_forward_low: .3, nose_width_high: .5, lips_high: .5, cheekbones_low: .3},
 "zm-06": {head_round_low: .6, chin_height_high: .4, nose_tip_high: .4, eye_size_high: .3, ears_high: .4, cheek_volume_low: .5},
 "zm-07": {jaw_width_high: .6, chin_forward_high: .4, nose_length_high: .3, eye_spacing_high: .3, brow_ridge_low: .5, forehead_low: .3},
 "zm-08": {nose_length_high: .5, nose_width_high: .3, chin_height_low: .4, ears_high: .5, eye_size_low: .4, mouth_width_high: .3},
 "zm-09": {nose_bridge_high: .6, nose_tip_low: .3, cheekbones_high: .4, eye_size_high: .3, jaw_width_low: .3, lips_high: .3},
 "zm-10": {head_round_low: .4, cheekbones_high: .7, chin_forward_high: .3, nose_width_high: .3, eye_spacing_high: .2, forehead_high: .4},
 "zm-11": {head_width_high: .3, nose_bridge_high: .4, mouth_width_high: .4, chin_width_high: .4, cheek_volume_high: .3, brow_ridge_low: .3},
 "zm-12": {jaw_width_high: .5, chin_height_high: .3, eye_height_low: .3, nose_bridge_low: .3, mouth_width_low: .3, head_round_high: .3},
 "zm-13": {nose_width_high: .4, nose_tip_low: .4, brow_ridge_low: .6, head_width_high: .4, eye_size_low: .3, chin_forward_low: .3},
 "zm-14": {jaw_width_high: .8, chin_width_high: .6, cheekbones_high: .5, brow_ridge_low: .4, nose_width_high: .3, neck_thickness_high: .5},
 "zm-15": {head_round_low: .3, eye_size_high: .4, nose_length_low: .4, lips_low: .3, chin_height_high: .3, ears_low: .3},
};

// Skin and eye values come from the profile's swatch palettes.
const preset = (id, label, morphs, look) => ({id, label, morphs, ...look});
// Hair colours are the profile's Hair Color swatches so the right one is ticked.
// Hair types: straight (Crew Cut / Textured Crop), wavy (Curls) and tightly
// curled (Curly Top with a skin fade) are spread across the presets.
// Each man starts in his own clothes so the presets read apart at a glance.
const MALE_OUTFITS = Object.fromEntries(Object.entries({
 "zm-01": ["#1f1f24", "jeans", "#34507a"], "zm-02": ["#3f6e9e", "shorts", "#d8d2c4"], "zm-03": ["#f2f2ee", "jeans", "#2a2a2e"],
 "zm-04": ["#b0473a", "jeans", "#34507a"], "zm-05": ["#4a5a3c", "cargo", "#d8d2c4"], "zm-06": ["#f2f2ee", "shorts", "#34507a"],
 "zm-07": ["#2d3e5c", "jeans", "#d8d2c4"], "zm-08": ["#7a8a9a", "jeans", "#2f3540"], "zm-09": ["#e6c34a", "jeans", "#34507a"],
 "zm-10": ["#c43d5a", "cargo", "#3a3a32"], "zm-11": ["#6f7d5a", "jeans", "#34507a"], "zm-12": ["#1f1f24", "cargo", "#d8d2c4"],
 "zm-13": ["#5b4e6b", "jeans", "#2f3540"], "zm-14": ["#f2f2ee", "jeans", "#1e1e22"], "zm-15": ["#9bc7e8", "shorts", "#e8e2d4"],
}).map(([id, [shirt, bottom, pants]]) => [id, {shirt, bottom, pants, shoes: "sneakers"}]));
// Realistic adult proportions for every man; the lean and muscular builds also
// get the broad-shouldered, narrow-waisted V shape of a fit body.
const ATHLETIC = m => m.build_heavy || m.body_fat ? {proportions_ideal: .8} :
 {proportions_ideal: .8, belly_low: .4, armpit_shape: .5, muscle_high: 1.25, muscle_bulk: .8, arm_upper_shape: 1.2, arm_lower_shape: 1};
export const MALE_PRESETS = [
 preset("zm-01", "Marcus", {shoulders_low: .8, heritage_african: 1, muscle_high: 0.94, muscle_bulk: 0.4, jaw_width_high: .7, arm_upper_shape: 1.3, arm_lower_shape: .9}, {skinMap: "africanMiddleage", tint: "#f2e6df", skin: "#784a32", eyes: "#58402e", hair: "afro", hairColor: "#211c1a", facialHair: "stubble"}),
 preset("zm-02", "Ethan", {shoulders_low: .8, heritage_european: 1, muscle_high: 0.38, muscle_bulk: 0.15, chin_forward_high: .3, arm_upper_shape: 0.9}, {skinMap: "freckles", skin: "#e0b89e", eyes: "#526f8b", hair: "short", hairColor: "#4a3224", facialHair: "none"}),
 preset("zm-03", "Kenji", {shoulders_low: .8, arm_upper_shape: .4, heritage_asian: 1, build_thin: .2, muscle_high: .45, eye_size_low: .2}, {skinMap: "bronze", tint: "#f4e3cf", skin: "#cf9b7d", eyes: "#58402e", hair: "short", hairColor: "#211c1a", facialHair: "none"}),
 preset("zm-04", "Diego", {shoulders_low: .8, arm_upper_shape: .4, heritage_european: .5, heritage_african: .2, build_heavy: 1, body_fat: .45, nose_width_high: .3}, {skinMap: "bronze", tint: "#e2c1a6", skin: "#b98260", eyes: "#58402e", hair: "fade", hairColor: "#211c1a", facialHair: "full"}),
 preset("zm-05", "Andre", {shoulders_low: .8, arm_upper_shape: .4, heritage_african: 1, build_heavy: 1, body_fat: 1, belly_high: .25, neck_thickness_high: .4, cheek_volume_high: .6}, {skinMap: "africanMiddleage", tint: "#e0cfc4", skin: "#573724", eyes: "#58402e", hair: "afro", hairColor: "#211c1a", facialHair: "goatee"}),
 preset("zm-06", "Liam", {shoulders_low: .8, heritage_european: 1, muscle_high: 0.98, muscle_bulk: 0.45, arm_upper_shape: 1.35, arm_lower_shape: .9, neck_thickness_high: .25, nose_length_high: .3}, {skinMap: "ginger", skin: "#e0b89e", eyes: "#657348", hair: "textured", hairColor: "#8a4430", facialHair: "none"}),
 preset("zm-07", "Omar", {shoulders_low: .8, heritage_african: .3, heritage_european: .5, muscle_high: 0.86, muscle_bulk: 0.42, nose_bridge_high: .5, arm_upper_shape: 1.2}, {skinMap: "bronze", tint: "#c4a394", skin: "#986647", eyes: "#58402e", hair: "fade", hairColor: "#211c1a", facialHair: "medium-beard"}),
 preset("zm-08", "Walter", {shoulders_low: .8, arm_upper_shape: .4, heritage_european: 1, build_heavy: 1, body_fat: 1.15, belly_high: .3, age_old: .9, neck_thickness_high: .4, cheek_volume_high: .7}, {skinMap: "slavicOld", tint: "#f6d9c4", skin: "#e0b89e", eyes: "#526f8b", hair: "slick", hairColor: "#bdc0b8", facialHair: "heavy-stubble"}),
 preset("zm-09", "Raj", {shoulders_low: .8, arm_upper_shape: .4, heritage_asian: .5, heritage_european: .3, muscle_high: 0.22, nose_tip_low: .3}, {skinMap: "bronze", tint: "#c99c7e", skin: "#986647", eyes: "#58402e", hair: "short", hairColor: "#211c1a", facialHair: "heavy-stubble"}),
 preset("zm-10", "Jamal", {shoulders_low: .8, arm_upper_shape: .4, heritage_african: 1, build_thin: .1, muscle_high: 0.6, muscle_bulk: .2, lips_high: .4}, {skinMap: "africanMiddleage", tint: "#cdb9ab", skin: "#573724", eyes: "#58402e", hair: "afro", hairColor: "#211c1a", facialHair: "stubble"}),
 preset("zm-11", "Mateo", {shoulders_low: .8, arm_upper_shape: .4, heritage_european: .7, heritage_african: .1, build_heavy: .4, body_fat: .25, chin_width_high: .4}, {skinMap: "bronze", tint: "#e8cbb2", skin: "#cf9b7d", eyes: "#58402e", hair: "curls", hairColor: "#4a3224", facialHair: "mustache-goatee"}),
 preset("zm-12", "Hiro", {shoulders_low: .8, heritage_asian: 1, muscle_high: 0.83, muscle_bulk: 0.3, jaw_width_high: .3, arm_upper_shape: 1.0}, {skinMap: "oldEurasian", skin: "#cf9b7d", eyes: "#58402e", hair: "fade", hairColor: "#211c1a", facialHair: "stubble"}),
 preset("zm-13", "Frank", {shoulders_low: .8, arm_upper_shape: .4, heritage_european: 1, build_heavy: 1, body_fat: .8, belly_high: .15, age_old: .5, nose_width_high: .4, cheek_volume_high: .4}, {skinMap: "slavicMiddleage", tint: "#f6dcc8", skin: "#e0b89e", eyes: "#526f8b", hair: "fade", hairColor: "#4a3224", facialHair: "thick-beard"}),
 preset("zm-14", "Malik", {shoulders_low: .8, heritage_african: .8, muscle_high: 1.12, muscle_bulk: 0.55, arm_upper_shape: 1.4, arm_lower_shape: 1.1, neck_thickness_high: .4}, {skinMap: "africanMiddleage", skin: "#784a32", eyes: "#58402e", hair: "afro", hairColor: "#211c1a", facialHair: "full"}),
 preset("zm-15", "Noah", {shoulders_low: .8, arm_upper_shape: .4, heritage_european: .6, heritage_asian: .3, build_thin: .15, muscle_high: .4, eye_spacing_high: .2}, {skinMap: "freckles", tint: "#f6eadf", skin: "#e0b89e", eyes: "#657348", hair: "short", hairColor: "#79543a", facialHair: "none"}),
].map((entry, index) => ({...entry, outfit: MALE_OUTFITS[entry.id], morphs: {...ATHLETIC(entry.morphs), ...FACES[entry.id], ...entry.morphs}, option: `Male Option ${index + 1}`}));

// The women share one MakeHuman female body (assets/zerconda-female-v1.glb) with
// fitted MakeHuman community hair, skirts and flats. outfit: shirt colour,
// bottom ("jeans", "shorts", "cargo", "skirt-mini", "skirt-pencil", "skirt-long"),
// trouser/skirt colour and shoes ("sneakers" or "flats").
const FEMALE_FACES = {
 "zf-01": {eye_size_high: .3, lips_high: .3, nose_width_low: .3, chin_height_low: .2, cheekbones_high: .3},
 "zf-02": {cheekbones_high: .6, lips_high: .6, nose_width_high: .2, eye_size_high: .2, jaw_width_low: .3},
 "zf-03": {head_round_high: .4, lips_high: .5, nose_width_high: .4, cheek_volume_high: .4},
 "zf-04": {eye_size_low: .2, nose_bridge_low: .4, head_round_high: .3, chin_width_low: .3, lips_high: .2},
 "zf-05": {nose_length_high: .3, cheek_volume_low: .3, mouth_width_low: .2, jaw_width_low: .2},
 "zf-06": {cheekbones_high: .5, nose_tip_high: .3, lips_high: .4, chin_forward_high: .2, eye_size_high: .3},
 "zf-07": {lips_high: .7, nose_width_high: .3, eye_spacing_high: .2, cheekbones_high: .4},
 "zf-08": {eye_size_high: .4, head_round_high: .4, nose_length_low: .3, mouth_width_low: .3},
 "zf-09": {jaw_width_low: .3, nose_bridge_high: .3, cheekbones_high: .3, lips_low: .1},
 "zf-10": {nose_bridge_high: .4, eye_size_high: .3, lips_high: .4, chin_height_high: .2},
 "zf-11": {eye_size_high: .4, nose_tip_high: .4, lips_high: .3, cheek_volume_low: .2},
 "zf-12": {cheek_volume_high: .5, lips_high: .4, nose_width_high: .4, head_round_high: .3},
 "zf-13": {cheek_volume_high: .4, chin_width_high: .3, mouth_width_high: .2, eye_size_low: .2},
 "zf-14": {eye_size_low: .2, nose_bridge_low: .3, mouth_width_low: .3, cheek_volume_low: .2},
 "zf-15": {cheekbones_high: .5, jaw_width_high: .2, lips_high: .5, nose_width_high: .3},
};
export const FEMALE_PRESETS = [
 preset("zf-01", "Ava", {heritage_european: .6, age_young: .4}, {skinMap: "fYoungLight", skin: "#e0b89e", eyes: "#526f8b", hair: "bob-bangs", hairColor: "#4a3224", outfit: {shirt: "#f2f2ee", bottom: "jeans", pants: "#34507a", shoes: "flats"}}),
 preset("zf-02", "Zara", {heritage_african: .7, age_young: .5, build_thin: .3}, {skinMap: "fYoungDark", skin: "#784a32", eyes: "#58402e", hair: "long-straight", hairColor: "#211c1a", outfit: {shirt: "#c43d5a", bottom: "skirt-mini", pants: "#ffffff", shoes: "flats"}}),
 preset("zf-03", "Imani", {heritage_african: .8, build_heavy: .45, body_fat: .3}, {skinMap: "fMiddleDark", skin: "#573724", eyes: "#58402e", hair: "afro-puffs", hairColor: "#211c1a", outfit: {shirt: "#e6c34a", bottom: "skirt-pencil", pants: "#2a2a2e", shoes: "flats"}}),
 preset("zf-04", "Mei", {heritage_asian: .8, age_young: .5, build_thin: .4}, {skinMap: "fYoungAsian", skin: "#e0b89e", eyes: "#58402e", hair: "natural-long", hairColor: "#211c1a", outfit: {shirt: "#9bc7e8", bottom: "jeans", pants: "#34507a", shoes: "flats"}}),
 preset("zf-05", "Ruth", {heritage_european: .7, age_old: .8, build_heavy: .3, body_fat: .3}, {skinMap: "fOldLight", skin: "#e0b89e", eyes: "#526f8b", hair: "bun", hairColor: "#bdc0b8", outfit: {shirt: "#6f7d5a", bottom: "jeans", pants: "#2f3540", shoes: "flats"}}),
 preset("zf-06", "Sofia", {heritage_european: .5, age_young: .3, muscle_high: .3}, {skinMap: "fYoungLight2", skin: "#cf9b7d", eyes: "#657348", hair: "natural-long", hairColor: "#79543a", outfit: {shirt: "#2d2f36", bottom: "jeans", pants: "#34507a", shoes: "flats"}}),
 preset("zf-07", "Nia", {heritage_african: .6, age_young: .4, muscle_high: .5}, {skinMap: "fYoungDark", skin: "#784a32", eyes: "#58402e", hair: "braids", hairColor: "#211c1a", outfit: {shirt: "#6b7a8c", top: "sports-bra", bottom: "leggings", pants: "#3a3d44", shoes: "flats"}}),
 preset("zf-08", "Hana", {heritage_asian: .7, age_young: .6}, {skinMap: "fYoungAsian", skin: "#e0b89e", eyes: "#58402e", hair: "curled-bob", hairColor: "#211c1a", outfit: {shirt: "#e8b4c2", bottom: "skirt-mini", pants: "#ffffff", shoes: "flats"}}),
 preset("zf-09", "Grace", {heritage_european: .7, build_heavy: .25}, {skinMap: "fMiddleLight", skin: "#e0b89e", eyes: "#4e8c9d", hair: "curly-bob", hairColor: "#b08950", outfit: {shirt: "#3f6e9e", bottom: "jeans", pants: "#f4f4f1", shoes: "flats"}}),
 preset("zf-10", "Layla", {heritage_asian: .3, heritage_european: .3}, {skinMap: "fMiddleAsian", skin: "#cf9b7d", eyes: "#8f7146", hair: "french-braid", hairColor: "#4a3224", outfit: {shirt: "#b0473a", bottom: "skirt-pencil", pants: "#2f4a3c", shoes: "flats"}}),
 preset("zf-11", "Chloe", {heritage_european: .8, age_young: .6, build_thin: .2}, {skinMap: "fYoungLight", skin: "#e0b89e", eyes: "#526f8b", hair: "natural-long", hairColor: "#d8c391", outfit: {shirt: "#f2f2ee", bottom: "jeans", pants: "#34507a", shoes: "flats"}}),
 preset("zf-12", "Amara", {heritage_african: .7, age_old: .7, build_heavy: .55, body_fat: .45}, {skinMap: "fOldDark", skin: "#573724", eyes: "#58402e", hair: "curled-bob", hairColor: "#bdc0b8", outfit: {shirt: "#5c3f6e", bottom: "skirt-pencil", pants: "#1e1e22", shoes: "flats"}}),
 preset("zf-13", "Elena", {heritage_european: .4, build_heavy: .8, body_fat: .7}, {skinMap: "fMiddleLight", skin: "#cf9b7d", eyes: "#58402e", hair: "natural-long", hairColor: "#4a3224", outfit: {shirt: "#7a9a8c", bottom: "jeans", pants: "#34507a", shoes: "flats"}}),
 preset("zf-14", "Keiko", {heritage_asian: .8, age_old: .75, build_thin: .3}, {skinMap: "fOldAsian", skin: "#e0b89e", eyes: "#58402e", hair: "bob-bangs", hairColor: "#bdc0b8", outfit: {shirt: "#d9cba8", bottom: "jeans", pants: "#34507a", shoes: "flats"}}),
 preset("zf-15", "Tasha", {heritage_african: .5, muscle_high: .9, muscle_bulk: .4}, {skinMap: "fMiddleDark", skin: "#784a32", eyes: "#58402e", hair: "braids", hairColor: "#4a3224", outfit: {shirt: "#38383e", top: "sports-bra", bottom: "leggings", pants: "#2b2b30", shoes: "flats"}}),
].map((entry, index) => ({...entry, female: true, facialHair: "none", morphs: {...FEMALE_FACES[entry.id], ...entry.morphs}, option: `Female Option ${index + 1}`}));

const byId = new Map([...MALE_PRESETS, ...FEMALE_PRESETS].map(entry => [entry.id, entry]));
export const isSharedAvatar = id => byId.has(id);
export const isFemaleSharedAvatar = id => !!byId.get(id)?.female;
/** The rigged file a preset uses. */
export const sharedAvatarAsset = id => (byId.get(id)?.female ? SHARED_FEMALE_ASSET : SHARED_MALE_ASSET);
export const sharedAvatarPreset = id => byId.get(id);
// The shared body uses the Option 3 template's wardrobe and hair code.
export const avatarBaseModel = id => (byId.has(id) ? SHARED_TEMPLATE_MODEL : id);

function strandMeshes(root) {
 const out = [];
 root.traverse(mesh => {if (mesh.isMesh && mesh.name.startsWith("zm_strands_")) out.push(mesh);});
 return out;
}

/** Apply a preset's body and face shape to every morph-capable mesh. */
export function applySharedAvatarShape(root, id, overrides = {}) {
 const entry = byId.get(id);
 if (!root || !entry) return false;
 const morphs = {...entry.morphs, ...overrides};
 let body = null;
 root.traverse(mesh => {
  if (mesh.isMesh && mesh.name === "Body") body = mesh;
  const dictionary = mesh.morphTargetDictionary;
  if (!dictionary || !mesh.morphTargetInfluences) return;
  mesh.morphTargetInfluences.fill(0);
  for (const [name, value] of Object.entries(morphs)) {
   const index = dictionary[name];
   if (index !== undefined) mesh.morphTargetInfluences[index] = value;
  }
 });
 if (body) followBodyShape(root, body);
 // men's tops always draw in front of the skin under them, so no skin threads show at the sleeve hems and armpits
 root.traverse(mesh => { if (mesh.isMesh && /^(Cloth_shirt|Cloth_tshirt|option742_top_crew)$/.test(mesh.name)) for (const m of [mesh.material].flat()) if (m && !m.polygonOffset) { m.polygonOffset = true; m.polygonOffsetFactor = -2; m.polygonOffsetUnits = -2; m.needsUpdate = true; } });
 root.userData.sharedAvatar = id;
 // The curls are grown on the shaped head; regrow them for the new shape.
 if (root.userData.zmCurls) { root.userData.zmCurls.key = null; updateCurls(root); }
 return true;
}

// Strand hair has no morph targets; move each strand with the body vertex at
// its root so beards and brows follow the face sliders.
function followBodyShape(root, body) {
 const targets = body.geometry.morphAttributes.position ?? [];
 const influences = body.morphTargetInfluences ?? [];
 const active = influences.map((value, index) => [index, value]).filter(([, value]) => value);
 for (const mesh of strandMeshes(root)) {
  if (!mesh.geometry.attributes.position || !mesh.geometry.attributes._root) continue;
  if (!mesh.userData.ownGeometry) {
   // Clones share geometry; give each avatar its own strand positions.
   mesh.geometry = mesh.geometry.clone();
   mesh.userData.ownGeometry = true;
   mesh.userData.restPositions = null;
  }
  const position = mesh.geometry.attributes.position;
  const rootIndex = mesh.geometry.attributes._root;
  if (!mesh.userData.restPositions) {
   const rest = new Float32Array(position.count * 3);
   for (let i = 0; i < position.count; i++) {
    rest[i * 3] = position.getX(i); rest[i * 3 + 1] = position.getY(i); rest[i * 3 + 2] = position.getZ(i);
   }
   mesh.userData.restPositions = rest;
  }
  const rest = mesh.userData.restPositions;
  const cache = new Map();
  for (let vertex = 0; vertex < position.count; vertex++) {
   const index = Math.round(rootIndex.getX(vertex));
   let offset = cache.get(index);
   if (!offset) {
    offset = [0, 0, 0];
    for (const [target, value] of active) {
     const delta = targets[target];
     offset[0] += delta.getX(index) * value; offset[1] += delta.getY(index) * value; offset[2] += delta.getZ(index) * value;
    }
    cache.set(index, offset);
   }
   position.setXYZ(vertex, rest[vertex * 3] + offset[0], rest[vertex * 3 + 1] + offset[1], rest[vertex * 3 + 2] + offset[2]);
  }
  position.needsUpdate = true;
  mesh.geometry.computeBoundingSphere();
 }
}

const textures = new Map();
function texture(file, color = true) {
 if (!textures.has(file)) {
  const map = new TextureLoader().load(SKIN_DIR + file + "?v=20261208-v256", () => {
   // Views that only draw on demand redraw once the image is in.
   try { dispatchEvent(new Event("zerconda-avatar-texture")); } catch {}
  });
  map.flipY = false;
  if (!color) map.colorSpace = NoColorSpace;
  textures.set(file, map);
 }
 return textures.get(file);
}

// Facial hair styles -> strand groups (MPFB hair-editor grooms, CC0).
const STRANDS = {
 none: [], stubble: [], "heavy-stubble": [],
 mustache: [], goatee: [], "mustache-goatee": [],  // owner: goatees are short and boxed (dense trimmed chin + moustache), not a long point
 full: ["short_beard", "short_moustache"],  // short and neatly trimmed
 "medium-beard": ["wild_beard", "wild_moustache"],
 "thick-beard": ["wild_thick_beard", "wild_thick_moustache"],
};

// Beard shadow and stubble on the skin. The mask is in the body's UV layout:
// R = whole beard area, G = moustache, B = goatee (built from the planted
// strand roots by tools/avatar-pipeline/make_beard_mask.py).
const BEARD_SKIN = {
 none: [[0, 0, 0], 0, 0],
 stubble: [[1, 0, 0], .16, .55],
 "heavy-stubble": [[1, 0, 0], .32, .8],
 mustache: [[0, 1, 0], .3, .35],
 goatee: [[0, 0, 0], 0, 0],
 "mustache-goatee": [[0, 0, 0], 0, 0],
 full: [[1, 1, 1], 1.05, .25],  // dense: the skin under a trimmed beard reads as beard
 "medium-beard": [[1, 1, 1], .42, .45],
 "thick-beard": [[1, 1, 1], .5, .5],
};
function beardSkin(material) {
 if (material.userData.zmBeard) return material.userData.zmBeard;
 const uniforms = {
  zmBeardMask: {value: texture("beard-mask.webp", false)},
  zmBeardWeights: {value: new Vector3()},
  zmBeardShade: {value: 0}, zmBeardDots: {value: 0},
  zmBeardColor: {value: new Color("#1b1410")},
  zmScalp: {value: 0}, zmScalpColor: {value: new Color("#1b1410")}, zmScalpMask: {value: texture("scalp-mask.webp", false)}, zmScalpMaskF: {value: texture("scalp-mask-f.webp", false)}, zmScalpInset: {value: 0}, zmFadeMask: {value: texture("fade-mask.webp", false)}, zmFade: {value: 0}, zmBrowShade: {value: .8},
 };
 const previous = material.onBeforeCompile, previousKey = material.customProgramCacheKey.bind(material);
 material.onBeforeCompile = (shader, renderer) => {
  previous?.call(material, shader, renderer);
  Object.assign(shader.uniforms, uniforms);
  shader.fragmentShader = shader.fragmentShader
   .replace("#include <common>", `#include <common>
uniform sampler2D zmBeardMask; uniform vec3 zmBeardWeights; uniform float zmBeardShade; uniform float zmBeardDots; uniform vec3 zmBeardColor; uniform float zmScalp; uniform vec3 zmScalpColor; uniform sampler2D zmScalpMask; uniform sampler2D zmScalpMaskF; uniform float zmScalpInset; uniform sampler2D zmFadeMask; uniform float zmFade; uniform float zmBrowShade;`)
   .replace("#include <map_fragment>", `#include <map_fragment>
#ifdef USE_MAP
 {
  vec4 mask = texture2D(zmBeardMask, vMapUv);
  vec3 bm = mask.rgb;
  float area = max(max(bm.r * zmBeardWeights.x, bm.g * zmBeardWeights.y), bm.b * zmBeardWeights.z);
  vec2 cell = vMapUv * 2600.0;
  float seed = fract(sin(dot(floor(cell), vec2(12.9898, 78.233))) * 43758.5453);
  float hair = smoothstep(.42, .16, length(fract(cell) - .5)) * step(.38, seed);
  float amount = clamp(area * (zmBeardShade + zmBeardDots * hair), 0.0, .95);
  diffuseColor.rgb = mix(diffuseColor.rgb, zmBeardColor * .45 + diffuseColor.rgb * .12, amount);
  // short head hair: the scalp takes the hair colour under the strands
  vec3 head = texture2D(zmScalpMask, vMapUv).rgb;
  // soft shadow under the brow hairs so they read as one brow
  diffuseColor.rgb = mix(diffuseColor.rgb, zmBeardColor * .5 + diffuseColor.rgb * .25, head.g * zmBrowShade);
  vec3 fadeMask = texture2D(zmFadeMask, vMapUv).rgb;
  float cover = zmFade < .5 ? mix(head.r, texture2D(zmScalpMaskF, vMapUv).r, zmScalpInset) : zmFade < 1.5 ? fadeMask.r : fadeMask.g;
  // soft hairline: a smooth fade from skin into the hair colour (no stubble dots)
  float edge = smoothstep(.1, .9, cover);
  float scalp = clamp(edge * zmScalp * (.9 + .1 * hair), 0.0, .97);
  if (zmFade > .5) {
   // barber fade: fine individual stubble dots that thin out towards the neck,
   // solid just under the longer hair on top
   // short hairs: thin streaks along the growth direction, sparser towards the neck
   vec2 fc = vMapUv * vec2(2600.0, 700.0);
   vec2 cid = floor(fc);
   float fs = fract(sin(dot(cid, vec2(27.619, 57.583))) * 43758.5453);
   float fs2 = fract(sin(dot(cid, vec2(12.989, 78.233))) * 24634.6345);
   float strand = smoothstep(.5, .15, abs(fract(fc.x) - (.3 + .4 * fs2)) * 2.0);
   float dens = smoothstep(.02, 1.0, cover);
   float hairOn = strand * step(fs, dens * 1.1);
   scalp = clamp(zmScalp * (dens * .5 + hairOn * .5 * sqrt(dens)), 0.0, .95);
  }
  diffuseColor.rgb = mix(diffuseColor.rgb, zmScalpColor * .36, scalp);  // dense, dark short hair
 }
#endif`);
 };
 material.customProgramCacheKey = () => previousKey() + "|zm-beard-skin";
 material.userData.zmBeard = uniforms;
 material.needsUpdate = true;
 return uniforms;
}

// The game tints shoes by multiplying the chosen colour by 1.44. The sneaker
// texture already has its own light and shade, so take the tint back to the
// chosen colour and keep the rubber sole (right quarter of the texture) as is.
function sneakerShader(material, gain = 1.44, keepSole = true) {
 if (material.userData.zmSneaker) return;
 material.userData.zmSneaker = true;
 const previous = material.onBeforeCompile, previousKey = material.customProgramCacheKey.bind(material);
 material.onBeforeCompile = (shader, renderer) => {
  previous?.call(material, shader, renderer);
  shader.fragmentShader = shader.fragmentShader.replace("#include <map_fragment>", `#ifdef USE_MAP
 {
  vec4 texel = texture2D(map, vMapUv);
  vec3 tint = min(diffuse / ${gain.toFixed(3)}, vec3(1.0));
  float sole = ${keepSole ? "step(.75, vMapUv.x)" : "0.0"};
  diffuseColor.rgb = texel.rgb * mix(tint, vec3(1.0), sole);
 }
#endif`);
 };
 material.customProgramCacheKey = () => previousKey() + `|zm-tint-${gain}-${keepSole}`;
 material.needsUpdate = true;
}

// Clones share materials with every other avatar from the same file.
function ownMaterials(mesh) {
 if (mesh.userData.sharedAvatarMaterials || mesh.name === "zm_scan_head") return;   // the scanned head builds its own material
 mesh.material = Array.isArray(mesh.material) ? mesh.material.map(m => m.clone()) : mesh.material.clone();
 mesh.userData.sharedAvatarMaterials = true;
}

// Fetch every skin up front so switching presets never shows an unloaded map.
if (sharedAvatarsEnabled()) for (const spec of Object.values(SHARED_SKINS)) { texture(spec.map); if (spec.normal) texture(spec.normal); }
texture("beard-mask.webp", false); texture("scalp-mask.webp", false); texture("scalp-mask-f.webp", false); texture("fade-mask.webp", false);

// Women: Mindfront 02 (fine arch) and 09 (soft natural).
const FEMALE_BROWS = {"zf-03": "09", "zf-05": "09", "zf-07": "09", "zf-09": "09", "zf-12": "09", "zf-13": "09", "zf-15": "09"};
// Brow shape per preset (Mindfront 05 natural straight, 07 bushy, 08 soft arch, 14 thick straight).
const BROW_SHAPES = {"zm-01": "07", "zm-02": "08", "zm-03": "05", "zm-04": "14", "zm-05": "07", "zm-06": "08", "zm-07": "14", "zm-08": "05",
 "zm-09": "14", "zm-10": "07", "zm-11": "14", "zm-12": "05", "zm-13": "07", "zm-14": "14", "zm-15": "08"};

/** Skin texture, tone, eyes, brows and strand facial hair for a preset. */
export function applySharedAvatarLook(root, id, {skin, eyes, facialHair, hairColor} = {}) {
 const entry = byId.get(id);
 if (!root || !entry) return false;
 // A chosen skin tone picks the closest real complexion texture (lighter textures darken cleanly,
 // so prefer one at or above the target), then tints it the rest of the way.
 const lum = c => { const k = new Color(c); return .2126 * k.r + .7152 * k.g + .0722 * k.b; };
 let skinKey = entry.skinMap;
 if (skin && skin !== entry.skin) {
  const target = lum(skin), own = SHARED_SKINS[entry.skinMap];
  const fam = /^f(Young|Middle|Old)/.exec(entry.skinMap || "")?.[0];
  const pool = Object.entries(SHARED_SKINS).filter(([k, v]) => !!v.female === !!entry.female && v.avg && (!fam || k.startsWith(fam)));
  if (!(own?.avg && Math.abs(lum(own.avg) - target) < .06)) {
   const above = pool.filter(([, v]) => lum(v.avg) >= target - .02).sort((a, b) => lum(a[1].avg) - lum(b[1].avg));
   skinKey = (above[0] ?? pool.sort((a, b) => Math.abs(lum(a[1].avg) - target) - Math.abs(lum(b[1].avg) - target))[0])?.[0] ?? skinKey;
  }
 }
 const skinSpec = SHARED_SKINS[skinKey];
 { const hex = skin || entry.skin || "#c8a080"; root.userData.zmSkinHex = hex; }
 { const lumNow = lum(skin || entry.skin || "#c8a080"); if (root.userData.zmSkinLum !== lumNow) { root.userData.zmSkinLum = lumNow; if (root.userData.zmCurls) { root.userData.zmCurls.key = null; updateCurls(root); } } }
 const style = facialHair ?? entry.facialHair;
 // owner: goatees are the real scanned goatee (moustache + boxed chin), fitted to this face
 const beardKey = entry.female ? null : style === "goatee" || style === "mustache-goatee" ? "goatee" : style === "mustache" ? "mustache" : null;
 /* owner: the goatee is the owner's scanned goatee, fitted on this face with the lips kept clear */
 if (beardKey === "goatee") { removeScanBeard(root); attachBeardFit(root, "goatee", hairColor || null).catch(e => console.warn("goatee", e)); } else { removeBeardFit(root); if (beardKey && !root.userData.zScanHead) attachScan(root, beardKey, hairColor || entry.hairColor || "#1b1410").catch(e => console.warn("scan moustache", e)); else removeScanBeard(root); }
 const strands = new Set((STRANDS[style] ?? []).map(name => "zm_strands_" + name));
 // Geometry brows (Mindfront Eyebrows 01, CC0); the strand brow is the fallback.
 const browMesh = entry.female ? "zf_brows_" + (FEMALE_BROWS[id] ?? "02") : "zm_brows_" + (BROW_SHAPES[id] ?? "08");
 const hasBrowMesh = !!root.getObjectByName(browMesh);
 const brows = hasBrowMesh ? browMesh : "zm_strands_wild_eyebrow";
 const hairTone = new Color(hairColor || entry.hairColor || "#1b1410");
 root.traverse(mesh => {
  // The template's card beards (groups of "Fitted_*_strands" meshes) stay off.
  if (mesh.name.startsWith("option742_beard_")) { mesh.visible = false; return; }
  if (!mesh.isMesh) return;
  ownMaterials(mesh);
  if (mesh.name.startsWith("zm_brows_") || mesh.name.startsWith("zf_brows_")) {
   mesh.visible = mesh.name === brows;
   mesh.frustumCulled = false;
   mesh.material.color.copy(hairTone).multiplyScalar(.85);
   return;
  }
  if (mesh.name.startsWith("zm_strands_")) {
   mesh.visible = strands.has(mesh.name) || mesh.name === brows;
   mesh.frustumCulled = false;
   mesh.material.color.copy(hairTone).multiplyScalar(.6);
   mesh.material.roughness = .78; mesh.material.metalness = 0;
   return;
  }
  if (mesh.name === "Eyebrows") mesh.visible = false;
  if (mesh.name === "Eyelashes") mesh.visible = true;
  const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
  for (const material of materials) {
   if (material?.name === "Skin" && skinSpec) {
    const map = texture(skinSpec.map);
    if (!map.image) {
     // Not loaded yet: apply the look again as soon as it is, keep the current skin meanwhile.
     const retry = () => { removeEventListener("zerconda-avatar-texture", retry); applySharedAvatarLook(root, id, {skin, eyes, facialHair, hairColor}); };
     addEventListener("zerconda-avatar-texture", retry);
     continue;
    }
    const previous = material.userData.sharedOriginalMap ??= material.map;
    if (previous) { map.offset.copy(previous.offset); map.repeat.copy(previous.repeat); }
    map.colorSpace = SRGBColorSpace;
    material.map = map;
    if (skinSpec.normal) {
     const normal = texture(skinSpec.normal);
     if (previous) { normal.offset.copy(previous.offset); normal.repeat.copy(previous.repeat); }
     material.normalMap = normal;
    }
    // The texture carries the complexion; a chosen swatch only nudges it.
    const base = new Color(skinKey === entry.skinMap ? (entry.tint ?? skinSpec.tone) : skinSpec.tone);
    if (skin && skin !== entry.skin && skinSpec.avg) {
     const want = new Color(skin), have = new Color(skinSpec.avg), clamp = v => Math.min(1.35, Math.max(.45, v));
     base.setRGB(clamp(want.r / Math.max(have.r, .02)), clamp(want.g / Math.max(have.g, .02)), clamp(want.b / Math.max(have.b, .02)));
    }
    material.color.copy(base);
    material.roughness = .58;
    // the scanned head's face matches the colour this body's skin actually renders
    if (skinSpec.avg) { const rc = new Color(skinSpec.avg).multiply(base); const hx = '#' + rc.getHexString(); if (root.userData.zmSkinRender !== hx) { root.userData.zmSkinRender = hx; recolorScanHead(root, {skin: hx}); } }
    const [weights, shade, dots] = BEARD_SKIN[style] ?? BEARD_SKIN.none;
    const beard = beardSkin(material);
    beard.zmBeardWeights.value.set(...weights);
    beard.zmBeardShade.value = shade; beard.zmBeardDots.value = dots;
    beard.zmBeardColor.value.copy(hairTone);
    beard.zmBrowShade.value = hasBrowMesh ? .22 : .8;  // a light base under the geometry brows
    const scalp = root.userData.zmHair;
    beard.zmScalp.value = scalp?.amount ?? 0; beard.zmFade.value = scalp?.fade ?? 0; if (beard.zmScalpInset) beard.zmScalpInset.value = scalp?.inset ?? 0;
    if (scalp?.color) beard.zmScalpColor.value.set(scalp.color);
    material.needsUpdate = true;
   }
   if (material?.name === "Iris") {
    // The iris texture carries its own colour (dark on the men), so a chosen eye colour paints a
    // neutral copy of it; "Original" puts the scan's own iris back.
    const original = material.userData.irisMap ??= material.map;
    if (eyes && original?.image) {
     if (!material.userData.irisGrey) {
      const img = original.image, w = img.width || 256, h = img.height || 256, cv = document.createElement("canvas");
      cv.width = w; cv.height = h; const g = cv.getContext("2d"); g.drawImage(img, 0, 0, w, h);
      const px = g.getImageData(0, 0, w, h), d = px.data;
      for (let i = 0; i < d.length; i += 4) { const l = Math.min(255, (.3 * d[i] + .59 * d[i + 1] + .11 * d[i + 2]) * 1.9 + 30); d[i] = d[i + 1] = d[i + 2] = l; }
      g.putImageData(px, 0, 0);
      const t = new CanvasTexture(cv); t.flipY = original.flipY; t.colorSpace = SRGBColorSpace; t.offset.copy(original.offset); t.repeat.copy(original.repeat); t.wrapS = original.wrapS; t.wrapT = original.wrapT;
      material.userData.irisGrey = t;
     }
     material.map = material.userData.irisGrey; material.color.set(eyes); material.needsUpdate = true;
    } else if (original) {
     material.map = original; material.color.set(entry.eyes || "#ffffff"); material.needsUpdate = true;
    } else if (eyes || entry.eyes) material.color.set(eyes || entry.eyes);
   }
   if (material?.name === "Sneaker") sneakerShader(material);
   // the cargo shorts keep their own white cloth texture under the chosen colour
   if (material?.name === "Cargo shorts") sneakerShader(material, 2, false);
  }
 });
 rehideScanHeadParts(root); recolorScanHead(root, {eyes: eyes || null, facial: style});
 return true;
}

// Head-hair styles for the shared body: the template's three cuts plus a
// buzz cut and a shaved head painted on the scalp (hairline mask built by
// tools/avatar-pipeline/make_beard_mask.py).
export const SHARED_HAIR_STYLES = [
 ["short", "Short"], ["textured", "Textured Quiff"], ["fade", "Fade"], ["slick", "Slicked Back"], ["curls", "Curls"], ["afro", "Afro Fade"],
 ["buzz", "Buzz Cut"], ["shaved", "Shaved"],
];
// Women's hair: MakeHuman community hair (CC0 and CC BY, see assets/ATTRIBUTION.md).
export const SHARED_FEMALE_HAIR_STYLES = [
 ["bob-bangs", "Bob with Bangs"], ["curled-bob", "Curled Bob"], ["curly-bob", "Wavy Bob"], ["long-straight", "Long Straight"],
 ["long-wavy", "Long Wavy"], ["layered", "Long Layers"], ["french-braid", "French Braid"], ["braids", "Box Braids"],
 ["afro-puffs", "Afro Puffs"], ["bun", "Bun"], ["natural-long", "Long Natural"],
];
const FEMALE_HAIR_MESH = {
 "bob-bangs": "toigo_blunt_bob_with_bangs", "curled-bob": "toigo_curled_under_bob", "curly-bob": "elvs_wavy_bob",
 "long-straight": "elvs_katherine_hair", "long-wavy": "elvs_daisy_hair", layered: "elvs_adrienne_hair",
 "french-braid": "elvs_french_braid_variation", braids: "elvs_braided_rows", "afro-puffs": "elvs_micky_afro", bun: "rehmanpolanski_hair_bun_brown", "natural-long": "carlos_long",
};
/** Hair Style buttons for a preset. */
export const sharedHairStylesFor = id => (byId.get(id)?.female ? SHARED_FEMALE_HAIR_STYLES : SHARED_HAIR_STYLES);
// MakeHuman system hair (CC0) fitted to the shared body; the fade cuts drop
// the back and sides, where the painted skin fade takes over.
const HAIR_MESH = {textured: "mh_short02", short: "mh_short01", fade: "mh_short01_fade", slick: "mh_short04", afro: "mh_afro01_fade"};
// Older saved styles map onto the new cuts.
const OLD_STYLE = {original: "short", crop: "fade", coils: "afro"};
export function sharedHairStyle(style) { if (FEMALE_HAIR_MESH[style]) return style; return HAIR_MESH[style] || PAINT_ONLY.has(style) || style === "curls" ? style : OLD_STYLE[style] ?? "short"; }
/** The option742_hair_* mesh suffix to show for a style on the shared body. */
export function sharedHairMesh(style) { return HAIR_MESH[sharedHairStyle(style)] ?? null; }
// Scalp paint under each style: it carries the buzz cut and the shaved head on
// its own, and softens the hairline under the cut meshes (the curly top has a fade).
// Men's cuts are built as hair on the scalp (avatar-curls.js); nothing is painted on the skin, and Shaved is bald.
const PAINTED_HAIR = {};
// Short back and sides: the paint under the cut fades toward the ears and nape,
// so the cut's edge sits on hair, not on bare skin.
// 1 = full fade (the curly top), 2 = back and sides only under the cut meshes
const FADED = {fade: 1, afro: 1, short: 2, slick: 1, textured: 2, curls: 1};
const PAINT_ONLY = new Set(["buzz", "shaved"]);

/** Buzz cut / shaved: hide the cut meshes and paint the scalp. */
// Long Straight: trim the fringe above the eyes so it never covers her face.
const BANG_CUT = globalThis.zercondaBangCut ?? .075;
function trimBangs(mesh, root) {
 if (mesh.userData.bangsTrimmed) return;
 mesh.userData.bangsTrimmed = true;
 const head = mesh.skeleton?.bones.find(b => /head$/i.test(b.name.replace(/[ _]/g, "")));
 if (!head) return;
 const mat = mesh.material, hp = head.position.clone(), fw = head.position.clone();
 const uni = {zbHead: {value: hp}, zbFwd: {value: fw}, zbCut: {value: BANG_CUT}};
 const prev = mat.onBeforeCompile;
 mat.onBeforeCompile = (sh, r) => {
  prev?.call(mat, sh, r);
  Object.assign(sh.uniforms, uni);
  sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 zbW;").replace("#include <skinning_vertex>", "#include <skinning_vertex>\nzbW = (modelMatrix * vec4(transformed, 1.0)).xyz;");
  sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec3 zbW; uniform vec3 zbHead; uniform vec3 zbFwd; uniform float zbCut;").replace("void main() {", "void main() {\n vec3 zd = zbW - zbHead; float zf = dot(zd, zbFwd); vec3 zl = zd - zf * zbFwd; zl.y = 0.0;\n if (zf > .035 && zd.y < zbCut && length(zl) < .085) discard;");
 };
 const prevKey = mat.customProgramCacheKey?.bind(mat);
 mat.customProgramCacheKey = () => (prevKey ? prevKey() : "") + "|bangs";
 mat.needsUpdate = true;
 mesh.onBeforeRender = () => { head.getWorldPosition(uni.zbHead.value); root.getWorldDirection(uni.zbFwd.value); uni.zbFwd.value.y = 0; uni.zbFwd.value.normalize(); };
}
export function applySharedAvatarHair(root, hair = {}) {
 if (root?.getObjectByName("zf_hair_" + FEMALE_HAIR_MESH["bob-bangs"])) {
  const entry = byId.get(root.userData.sharedAvatar);
  const style = FEMALE_HAIR_MESH[hair.style] ? hair.style : entry?.hair ?? "long-straight";
  const show = "zf_hair_" + FEMALE_HAIR_MESH[style];
  const tone = new Color(hair.color || entry?.hairColor || "#211c1a");
  root.traverse(mesh => {
   if (!mesh.isMesh || !mesh.name.startsWith("zf_hair_")) return;
   mesh.visible = mesh.name === show;
   mesh.frustumCulled = false;
   mesh.castShadow = false;   // hair cards cast solid square shadows onto the clothes
   ownMaterials(mesh);
   // the hair textures are grey around 0.5: twice the colour gives the colour
   mesh.material.color.copy(tone).multiplyScalar(2);
   // hair lying on the chest and shoulders draws in front of the clothes it touches
   mesh.material.polygonOffset = true; mesh.material.polygonOffsetFactor = -6; mesh.material.polygonOffsetUnits = -6;
   if (mesh.name === "zf_hair_elvs_katherine_hair") trimBangs(mesh, root);
   if (!mesh.material.alphaToCoverage && mesh.material.alphaTest > 0) { mesh.material.alphaToCoverage = true; mesh.material.needsUpdate = true; }
  });
  // paint the scalp in the hair colour under every cut so the hairline never
  // shows bare skin between the hair cards
  root.userData.zmHair = {amount: .6, color: hair.color || entry?.hairColor || "#211c1a", fade: 0, inset: 1};
  root.traverse(mesh => {
   for (const material of [mesh.material].flat()) {
    const beard = material?.userData?.zmBeard;
    if (!beard) continue;
    beard.zmScalp.value = .6; beard.zmFade.value = 0; beard.zmScalpInset.value = 1; beard.zmScalpColor.value.set(root.userData.zmHair.color);
   }
  });
  return false;
 }
 if (!root?.getObjectByName("zm_strands_wild_eyebrow")) return false;
 const style = sharedHairStyle(hair.style);
 const amount = PAINTED_HAIR[style] ?? 0;
 const color = hair.color || "#1b1410";
 root.userData.zmHair = {amount, color, fade: FADED[style] ?? 0};
 // Every men's cut is a hair mass built on the scalp (avatar-curls.js); the old card meshes stay hidden.
 const built = HAIR_CUT_STYLES.has(style);
 if (built) {
  root.userData.zmCurls = {color, style, orig: !hair.color, key: root.userData.zmCurls?.key ?? null};
  updateCurls(root);
 } else {
  // always clear: a copied avatar can carry the hair meshes without the state that made them
  root.userData.zmCurls = null;
  removeSharedCurls(root); removeScanHair(root); removeScanHead(root); removeHairFit(root);   // a painted style: the character's own head again
  removeScanHair(root);
 }
 root.traverse(mesh => {
  if ((PAINT_ONLY.has(style) || built) && mesh.isMesh && mesh.name.startsWith("option742_hair_")) mesh.visible = false;
  // soften the cut-out edge of the hair cards (alpha to coverage on MSAA)
  if (mesh.isMesh && mesh.name.startsWith("option742_hair_")) for (const m of [mesh.material].flat()) if (m && !m.alphaToCoverage && m.alphaTest > 0) { m.alphaToCoverage = true; m.needsUpdate = true; }
  for (const material of [mesh.material].flat()) {
   const beard = material?.userData?.zmBeard;
   if (!beard) continue;
   beard.zmScalp.value = amount; beard.zmFade.value = root.userData.zmHair.fade;
   beard.zmScalpColor.value.set(color);
  }
 });
 return PAINT_ONLY.has(style);
}

// Build the curls once the scalp mask is in; rebuild only when the shape or colour changes.
function updateCurls(root) {
 const state = root.userData.zmCurls;
 if (!state) return;
 const mask = texture("scalp-mask.webp", false).image;
 if (!mask?.width) {
  const retry = () => { removeEventListener("zerconda-avatar-texture", retry); updateCurls(root); };
  addEventListener("zerconda-avatar-texture", retry);
  return;
 }
 const cutStyle = state.style === "fade" ? ((root.userData.zmSkinLum ?? .6) >= .22 ? "fadeLight" : "fadeDark") : state.style;   // linear luminance: Fair .53, Light .38, Medium .27 | Tan .17, Brown .08, Deep .03
 const key = `${root.userData.sharedAvatar}|${state.orig ? 'orig' : state.color}|${cutStyle}`;
 let present = false;
 const fitted = cutStyle === "fadeLight";   // owner: only the light fade is on the new fitted hair for now; the other cuts stay as they were
 root.traverse(mesh => { if (mesh.name === CURLS_MESH || (fitted ? mesh.name === "zm_hairfit" && mesh.userData.hairFitKey === cutStyle : mesh.name === "zm_scan_hair" && mesh.userData.scanKey === cutStyle)) present = true; });
 if (SCAN_HAIR_STYLES.has(cutStyle) && state.key === key && root.userData.zScanPending) return;
 if (present && state.key === key) return;
 try {
  if (SCAN_HAIR_STYLES.has(cutStyle)) {
   // owner: the character keeps its own face; the hair comes from the owner's scanned models
   removeSharedCurls(root); removeScanHead(root); removeScanHair(root);
   state.key = key;
   if (!fitted) { removeHairFit(root); attachScan(root, cutStyle, state.color).then(ok => { if (!ok) { state.key = null; } }).catch(e => { state.key = null; console.warn("scan hair", e); }); return; }
   attachHairFit(root, cutStyle, state.orig ? null : state.color).then(ok => { if (!ok) { state.key = null; } }).catch(e => { state.key = null; console.warn("scan hair", e); });
  } else { removeScanHead(root); removeScanHair(root); removeHairFit(root); if (buildSharedCurls(root, mask, {color: state.color, style: cutStyle})) state.key = key; }
 } catch (error) { console.warn("Curls could not be built", error); }
}

/** Default profile look for a preset (skin, eyes, hair, facial hair). */
export function sharedAvatarDefaults(id) {
 const entry = byId.get(id);
 if (!entry) return null;
 return {
  hair: {style: entry.hair, color: entry.hairColor},
  details: {skin: entry.skin, eyes: entry.eyes, facialHair: entry.facialHair},
  outfit: entry.outfit ? sharedOutfit(entry.outfit) : null,
 };
}

// A preset's clothing in the profile's outfit fields.
function sharedOutfit({shirt, top, bottom, pants, shoes}) {
 const skirt = bottom.startsWith("skirt-") || bottom === "leggings";
 return {
  shirt, pants, tee: true, topStyle: top,
  shorts: bottom !== "jeans", bottomStyle: bottom === "cargo" || skirt ? bottom : undefined,
  shoeStyle: shoes === "flats" ? "flats" : undefined, shoes: shoes === "flats" ? "#1d1c20" : "#eeeeef",
 };
}

// Women's skirts and flats (MakeHuman community clothes fitted to the female body).
export const FEMALE_SKIRTS = {
 "skirt-mini": ["zf_cloth_scsouza_mini_denin_skirt", "Denim mini skirt"],
 "skirt-pencil": ["zf_cloth_elvs_pencil_skirt", "Pencil skirt"],
 "leggings": ["zf_cloth_active_leggings", "Leggings"],
};
export const FEMALE_FLATS = "zf_cloth_toigo_ballet_flats";
export const FEMALE_ACTIVE_TOP = "zf_cloth_active_top";
/** Show the chosen skirt and flats on the women's body; returns whether a skirt is on. */
export function applySharedSkirtAndShoes(root, outfit = {}) {
 if (!root?.getObjectByName(FEMALE_FLATS)) return false;
 const skirt = FEMALE_SKIRTS[outfit.bottomStyle]?.[0] ?? null;
 const flats = outfit.shoeStyle === "flats";
 root.traverse(mesh => {
  if (!mesh.isMesh) return;
  if (mesh.name === FEMALE_ACTIVE_TOP) {
   mesh.visible = outfit.topStyle === "sports-bra";
   if (mesh.visible) { ownMaterials(mesh); mesh.material.color.set(outfit.shirt || "#38383e"); mesh.material.polygonOffset = true; mesh.material.polygonOffsetFactor = -2; mesh.material.polygonOffsetUnits = -2; }
   return;
  }
  if (outfit.topStyle === "sports-bra" && mesh.name.startsWith("option742_top_")) mesh.visible = false;
  if (mesh.name.startsWith("zf_cloth_") && mesh.name !== FEMALE_FLATS) {
   mesh.visible = mesh.name === skirt;
   if (mesh.visible) { ownMaterials(mesh); // skirts and leggings always draw in front of the skin under them (no skin showing through when she turns)
    mesh.material.polygonOffset = true; mesh.material.polygonOffsetFactor = -2; mesh.material.polygonOffsetUnits = -2; if (mesh.name === "zf_cloth_toigo_long_full_skirt" && mesh.material.map) { mesh.material.map = null; mesh.material.needsUpdate = true; } if (outfit.pants) mesh.material.color.set(outfit.pants).lerp(new Color("#ffffff"), mesh.material.map && mesh.name === FEMALE_SKIRTS["skirt-mini"][0] ? .35 : 0); }
  }
  if (mesh.name === FEMALE_FLATS) { mesh.visible = flats; if (flats) { ownMaterials(mesh); mesh.material.color.set(outfit.shoes || "#1d1c20"); } }
  if (skirt && mesh.name.startsWith("option742_bottom_")) mesh.visible = false;
  if (flats && mesh.name === "option742_shoes") mesh.visible = false;
 });
 return !!skirt;
}
