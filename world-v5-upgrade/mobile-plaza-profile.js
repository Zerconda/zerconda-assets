import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { residentProfiles } from './resident-profiles.js?v=20261118-residents-v97';
import { attachStarterProfileHands, setStarterArmOutfit, setStarterHandTone } from './starter-profile-hands.js?v=20261205-anatomy-arm';
import { attachStarterProfileHead, setStarterProfileHeadAppearance } from './starter-profile-head.js?v=20261205-hero-proportions';
import { fitStarterWatch, setStarterWatchVisible } from './starter-profile-watch.js?v=20261205-remove-watch';
import { poseMaleProfilePortrait } from './male-profile-portrait-pose.js?v=20261208-v159';
import { fitUploadedProfileStanding } from './uploaded-profile-standing-contact.js?v=20261205-hero-portrait';
import { hasLongSleeveShirt, hasDenimPants, longSleeveShirtCredit, denimPantsCredit, modularProfileBodyMask } from './profile-clothing-selection.js?v=20261206-fast-fit';
import { tintOptionFourSourceClothing } from './male-option-four-source-wardrobe.js';
import { fitOptionFourCrewNeck } from './male-option-four-shirt.js?v=20261205-natural-eyes';
import { setOtherMaleProfileFace } from './male-profile-grooming.js?v=20261205-natural-eyes';
import { setUploadedProfileFace } from './uploaded-profile-face.js?v=20261205-refined-faces';
import { disposeUploadedWardrobe, prepareUploadedWardrobe, setUploadedWardrobe, uploadedWardrobeAsset } from './uploaded-profile-wardrobe.js?v=20261205-wardrobe-hand';
import {
  initializeUploadedLook, uploadedProfileCharacters, uploadedProfileCharacter, uploadedPlayerClips,
  starterProfileArmAsset, writeUploadedCharacterCredit,
} from './uploaded-profile-characters.js?v=20261216-white-tee2';

const appearanceKey = 'zerconda-player-appearance-v1';
const wornItemsKey = 'zerconda-worn-items-v1';
const starterWatchGrantedKey = 'zerconda-starter-watch-v1';
const starterWatchItem = { id: 'watch', color: '#222930' };
const heroModel = 'reference-hero-v180';
const casualAssets = '../realistic-assets/characters/casual-human/';
const choices = [
  [heroModel, 'Male Option 1', './assets/hero-rigged-v181.glb'],
  ['classic', 'Male Option 2', `${casualAssets}human.glb`],
  ['resident-10', 'Male Option 3', './assets/male-option-3-v747.glb'],
  ['profile-4', 'Male Option 4', './assets/mobile-male-option-4.glb'],
  ['profile-5', 'Male Option 5', './assets/male-option-5-head-replacement-v769.glb'],
  ...uploadedProfileCharacters.map(({ id, option, asset }) => [id, option, asset]),
  ...residentProfiles.filter(person => person.id !== 10).map(person => [
    `resident-${person.id}`, person.name, `../realistic-assets/characters/residents/${person.model}`, person.gender,
  ]),
];

function appearanceFor(model, previous = {}) {
  const preset = choices.find(([id]) => id === model);
  const gender = preset?.[3] === 'woman' ? 'female' : 'male';
  const four = model === 'profile-4';
  const five = model === 'profile-5';
  const three = model === 'resident-10';
  const uploaded = uploadedProfileCharacter(model);
  const outfit = {
    ...previous.outfit,
    id: uploaded ? 'uploaded-scan' : 'starter-clothing',
    name: uploaded ? 'Original outfit' : 'Starter clothing',
    collection: gender === 'female' ? 'Women' : 'Men',
    native: true,
    tee: true,
    shorts: !(three || four || five || uploaded),
    shirt: four ? '#204454' : five ? '#aaa5a1' : three ? '#171717' : '#15191e',
    pants: four ? '#19191b' : five ? '#182536' : three ? '#172e49' : '#f4f4f1',
    shoes: four ? '#98634b' : five ? '#eeeeef' : '#ffffff',
  };
  delete outfit.scanOverrides;
  delete outfit.topAsset;
  delete outfit.bottomAsset;
  const hair = { style: 'original', color: model === 'classic' ? '#4a3224' : '#151515' };
  const details = {
    ...previous.details,
    eyes: '',
    skin: four ? '#784a32' : five ? '#b88363' : '',
    facialHair: four || three ? 'none' : 'full',
  };
  return initializeUploadedLook({ ...previous, model, gender, outfit, hair, details });
}

export function readMobileAppearance() {
  const defaults = appearanceFor(heroModel);
  try {
    const saved = JSON.parse(localStorage.getItem(appearanceKey) || 'null');
    if (saved && typeof saved === 'object' && typeof saved.model === 'string') {
      const normalized = initializeUploadedLook(saved);
      const fitted = appearanceFor(normalized.model, normalized);
      return { ...fitted, ...normalized, outfit: { ...fitted.outfit, ...normalized.outfit }, hair: { ...fitted.hair, ...normalized.hair }, details: { ...fitted.details, ...normalized.details } };
    }
  } catch { /* A blocked storage API does not prevent opening Profile. */ }
  return defaults;
}

function readWornItems(value) {
  try {
    const items = JSON.parse(value);
    if (items && typeof items === 'object' && !Array.isArray(items)) return items;
  } catch { /* A malformed item list can be reopened. */ }
  return {};
}

function starterWatchIsEquipped() {
  try {
    const worn = readWornItems(localStorage.getItem(wornItemsKey));
    return worn.watch?.id === 'watch' || localStorage.getItem(starterWatchGrantedKey) !== '1';
  } catch { return true; }
}

function saveProfileValues(updates) {
  const written = [];
  try {
    for (const [key, value] of updates) {
      const before = localStorage.getItem(key);
      if (before === value) continue;
      localStorage.setItem(key, value);
      written.push([key, before]);
    }
  } catch (error) {
    for (const [key, before] of written.reverse()) {
      try {
        if (before === null) localStorage.removeItem(key);
        else localStorage.setItem(key, before);
      } catch { /* Storage may have become unavailable during the save. */ }
    }
    throw error;
  }
}

async function loadGlb(path, signal) {
  const url = new URL(path, import.meta.url);
  const response = await fetch(url, { signal });
  if (!response.ok) throw new Error(`Character asset returned ${response.status}`);
  const buffer = await response.arrayBuffer();
  if (signal?.aborted) throw new DOMException('Character loading cancelled', 'AbortError');
  return new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(buffer, new URL('.', url).href);
}

let wardrobeSource;

function loadMobileWardrobe() {
  wardrobeSource ??= loadGlb(uploadedWardrobeAsset).catch(error => {
    wardrobeSource = undefined;
    throw error;
  });
  return wardrobeSource;
}

function placeModel(model) {
  model.updateMatrixWorld(true);
  const bounds = new THREE.Box3().setFromObject(model, true);
  const size = bounds.getSize(new THREE.Vector3());
  if (!Number.isFinite(size.y) || size.y < .05) throw new Error('Character geometry is unavailable');
  model.scale.multiplyScalar(1.86 / size.y);
  model.updateMatrixWorld(true);
  bounds.setFromObject(model, true);
  const center = bounds.getCenter(new THREE.Vector3());
  model.position.x -= center.x;
  model.position.y -= bounds.min.y;
  model.position.z -= center.z;
  model.updateMatrixWorld(true);
}

function denseHeroGeometry(root) {
  const body = root.getObjectByName('Reference_main_character_v181');
  if (!body?.isSkinnedMesh) return;
  for (const [name, attribute] of Object.entries(body.geometry.attributes)) {
    if (!attribute.isInterleavedBufferAttribute) continue;
    const { array, stride } = attribute.data;
    const dense = new array.constructor(attribute.count * attribute.itemSize);
    for (let vertex = 0; vertex < attribute.count; vertex++) {
      for (let component = 0; component < attribute.itemSize; component++) {
        dense[vertex * attribute.itemSize + component] = array[vertex * stride + attribute.offset + component];
      }
    }
    body.geometry.setAttribute(name, new THREE.BufferAttribute(dense, attribute.itemSize, attribute.normalized));
  }
  body.userData.wardrobeBase = body.material;
}

function moveSkinnedVertices(mesh, patch) {
  mesh.skeleton.update();
  const geometry = mesh.geometry;
  const { position: original, skinIndex: joints, skinWeight: weights } = geometry.attributes;
  const position = new THREE.BufferAttribute(new Float32Array(original.count * 3), 3);
  const previousNormals = geometry.attributes.normal?.clone();
  const skin = new THREE.Matrix4(), joint = new THREE.Matrix4();
  const point = new THREE.Vector3(), change = new THREE.Vector3(), origin = new THREE.Vector3();
  const channels = ['getX', 'getY', 'getZ', 'getW'];
  const changed = new Set();
  for (let vertex = 0; vertex < original.count; vertex++) position.setXYZ(vertex, original.getX(vertex), original.getY(vertex), original.getZ(vertex));
  for (const [index, x, y, z] of patch) {
    skin.elements.fill(0);
    for (const channel of channels) {
      const weight = weights[channel](index);
      if (!weight) continue;
      joint.fromArray(mesh.skeleton.boneMatrices, joints[channel](index) * 16);
      for (let i = 0; i < 16; i++) skin.elements[i] += joint.elements[i] * weight;
    }
    skin.premultiply(mesh.bindMatrixInverse).multiply(mesh.bindMatrix).premultiply(mesh.matrixWorld).invert();
    change.set(x, y, z).applyMatrix4(skin).sub(origin.set(0, 0, 0).applyMatrix4(skin));
    point.fromBufferAttribute(position, index).add(change);
    position.setXYZ(index, point.x, point.y, point.z);
    changed.add(index);
  }
  geometry.setAttribute('position', position);
  geometry.computeVertexNormals();
  if (previousNormals) {
    for (let i = 0; i < previousNormals.count; i++) {
      if (!changed.has(i)) geometry.attributes.normal.setXYZ(i, previousNormals.getX(i), previousNormals.getY(i), previousNormals.getZ(i));
    }
  }
  geometry.computeBoundingSphere();
}

function fitScannedOutfit(root, state) {
  const top = state.outfit.tee === false ? 'long' : 'tee';
  const bottom = state.outfit.shorts ? 'shorts' : 'jeans';
  const mask = modularProfileBodyMask(state.outfit, state.model);
  const useSource = state.model === 'profile-4';
  if (useSource) fitOptionFourCrewNeck(root, moveSkinnedVertices);
  root.updateMatrixWorld(true);
  const point = new THREE.Vector3();
  const skin = state.details.skin || (useSource ? '#784a32' : '#b88363');
  root.traverse(mesh => {
    if (!mesh.isSkinnedMesh) return;
    const { name, geometry, material } = mesh;
    if (name.startsWith('option742_top_')) {
      mesh.visible = name === `option742_top_${top}`;
      if (!tintOptionFourSourceClothing(mesh, state.outfit.shirt)) tint(material, state.outfit.shirt, 2);
    } else if (name.startsWith('option742_bottom_')) {
      mesh.visible = name === `option742_bottom_${bottom}`;
      if (!tintOptionFourSourceClothing(mesh, state.outfit.pants)) tint(material, state.outfit.pants, 2);
    } else if (name === 'option742_shoes') {
      if (!tintOptionFourSourceClothing(mesh, state.outfit.shoes)) tint(material, state.outfit.shoes, 1.44);
    } else if (name.startsWith('option742_hair_')) {
      const scan = root.getObjectByName('FittedScanHead');
      const style = state.hair.style === 'crop' ? 'original' : state.hair.style === 'curls' ? 'curls' : 'crop';
      mesh.visible = (!scan || state.hair.style !== 'original') && name === `option742_hair_${style}`;
      tint(material, state.hair.color, 2);
    } else if (name.startsWith('option742_beard_') || name === 'Eyelashes') {
      mesh.visible = false;
    } else if (name === 'Body' && geometry.hasAttribute('_cczone') && geometry.index) {
      const zone = geometry.getAttribute('_cczone');
      const input = geometry.index.array, kept = [];
      for (let i = 0; i < input.length; i += 3) {
        const a = input[i], b = input[i + 1], c = input[i + 2];
        if (!(zone.getX(a) & zone.getX(b) & zone.getX(c) & mask)) kept.push(a, b, c);
      }
      geometry.setIndex(new THREE.BufferAttribute(new input.constructor(kept), 1));
    }
    if (material?.name === 'Skin') {
      tint(material, skin, 1.6129);
      if (useSource) material.color.setRGB(material.color.r * 1.22, material.color.g * 1.20, material.color.b * 1.42);
    } else if (material?.name === 'Iris') tint(material, state.details.eyes, 2.2222);
    if (!['Skin', 'Fitted Scan Face'].includes(material?.name)) return;
    mesh.skeleton.update();
    const coordinates = new Float32Array(geometry.attributes.position.count * 3);
    for (let i = 0; i < coordinates.length / 3; i++) mesh.getVertexPosition(i, point).applyMatrix4(mesh.matrixWorld).toArray(coordinates, i * 3);
    geometry.setAttribute('profileRestFace', new THREE.BufferAttribute(coordinates, 3));
  });
  setOtherMaleProfileFace(root, state.details, state.model, state.hair);
}

function tint(material, color, gain) {
  if (material?.color && /^#[\da-f]{6}$/i.test(color || '')) material.color.set(color).multiplyScalar(gain);
}

function disposeScenes(scenes, explicitResources = []) {
  const resources = new Set(explicitResources);
  const images = new Set();
  for (const scene of scenes) disposeUploadedWardrobe(scene);
  for (const scene of scenes) scene?.traverse(object => {
    if (object.geometry) resources.add(object.geometry);
    if (object.skeleton) resources.add(object.skeleton);
    for (const material of [].concat(object.material || [])) {
      resources.add(material);
      if (object.userData.uploadedWardrobeSharedTextures) continue;
      for (const value of Object.values(material)) {
        if (!value?.isTexture) continue;
        resources.add(value);
        if (typeof value.image?.close === 'function') images.add(value.image);
      }
    }
  });
  for (const resource of resources) resource.dispose?.();
  for (const image of images) image.close();
}

export async function loadMobileAvatar(appearance = readMobileAppearance(), { portrait = false, signal } = {}) {
  appearance = initializeUploadedLook(appearance);
  const preset = choices.find(([model]) => model === appearance.model);
  if (!preset) throw new Error('This character is available in the full world.');
  const hero = appearance.model === heroModel;
  const scanned = ['resident-10', 'profile-4', 'profile-5'].includes(appearance.model);
  const uploaded = uploadedProfileCharacter(appearance.model);
  const assets = [];
  const replaced = [];
  let disposeClothing;
  const load = async path => {
    const asset = await loadGlb(path, signal);
    if (signal?.aborted) {
      disposeScenes([asset.scene]);
      throw new DOMException('Character loading cancelled', 'AbortError');
    }
    assets.push(asset);
    return asset;
  };
  const optional = path => load(path).catch(error => {
    if (signal?.aborted) throw error;
    return null;
  });
  try {
    const portraitBody = portrait && uploaded?.portraitAsset ? await optional(uploaded.portraitAsset) : null;
    const body = portraitBody ?? await load(preset[2]);
    const model = body.scene;
    const root = new THREE.Group();
    const bones = [];
    root.add(model);
    if (scanned) fitScannedOutfit(model, appearance);
    placeModel(model);
    model.traverse(object => { if (object.isBone) bones.push(object); });
    if (uploaded) {
      const { top, bottom, shoes } = appearance.outfit.scanOverrides;
      if (top || bottom || shoes) {
        const donor = await loadMobileWardrobe();
        if (signal?.aborted) throw new DOMException('Character loading cancelled', 'AbortError');
        if (!prepareUploadedWardrobe(model, donor, uploaded.id) || !setUploadedWardrobe(model, appearance.outfit, appearance.details)) {
          throw new Error('The clothing could not be fitted to this character.');
        }
      }
      setUploadedProfileFace(model, uploaded.id, appearance.details, appearance.hair);
    }

    let watch;
    if (hero) {
      const [hands, head, caseAsset] = await Promise.all([
        optional(starterProfileArmAsset),
        optional('./assets/starter-profile-head.glb'),
        optional('./assets/starter-field-watch.glb'),
      ]);
      const bodyMesh = model.getObjectByName('Reference_main_character_v181');
      denseHeroGeometry(model);
      if (hands && bodyMesh) {
        const original = bodyMesh.geometry;
        if (attachStarterProfileHands(model, hands, bones) && bodyMesh.geometry !== original) replaced.push(original);
      }
      if (head && bodyMesh) {
        const original = bodyMesh.geometry;
        if (attachStarterProfileHead(model, head) && bodyMesh.geometry !== original) replaced.push(original);
      }
      watch = caseAsset?.scene;
      setStarterProfileHeadAppearance(model, { ...appearance.details, hair: appearance.hair.color });
      setStarterArmOutfit(model, appearance.outfit);
      setStarterHandTone(model, appearance.details.skin);
    }

    const mixer = new THREE.AnimationMixer(model);
    const actions = {};
    const nativeClips = uploaded ? uploadedPlayerClips(body) : body.animations;
    const idle = nativeClips.find(clip => /idle|stand/i.test(clip.name));
    if (idle) actions.idle = mixer.clipAction(idle);
    else {
      const animation = await optional(`${casualAssets}idle.glb`);
      if (animation?.animations[0]) {
        const clip = animation.animations[0].clone();
        clip.tracks = clip.tracks.filter(track => track.name.endsWith('.quaternion'));
        actions.idle = mixer.clipAction(clip);
      }
    }
    if (!portrait) {
      const walk = nativeClips.find(clip => /walk/i.test(clip.name));
      if (walk) actions.walk = mixer.clipAction(walk);
      else {
        const animation = await optional(`${casualAssets}walk.glb`);
        if (animation?.animations[0]) {
          const clip = animation.animations[0].clone();
          clip.tracks = clip.tracks.filter(track => track.name.endsWith('.quaternion'));
          actions.walk = mixer.clipAction(clip);
        }
      }
    }
    actions.idle?.play();
    mixer.update(.2);
    if (portrait && preset[3] !== 'woman') {
      poseMaleProfilePortrait(root, { modelId: appearance.model });
      if (uploaded) fitUploadedProfileStanding(root, uploaded.id);
    }
    const sleeves = hasLongSleeveShirt(appearance.outfit);
    const denim = hasDenimPants(appearance.outfit);
    let fittedClothing = null;
    if (sleeves || denim) {
      const fitter = await import('./olive-profile-shirt.js?v=20261206-fast-fit').catch(() => null);
      if (fitter) {
        const [shirt, pants] = await Promise.all([
          sleeves ? optional(fitter.profileLongSleeveShirtAsset) : null,
          denim ? optional(fitter.profileDenimPantsAsset) : null,
        ]);
        if (shirt || pants) {
          disposeClothing = () => fitter.disposeProfileScanClothing(root);
          fittedClothing = fitter.setProfileScanClothing(root, { modelId: appearance.model, ...(shirt && { shirt }), ...(pants && { pants }) });
        }
      }
    }
    if (watch && fitStarterWatch(root, watch)) setStarterWatchVisible(root, starterWatchIsEquipped());
    const height = Number(appearance.details.height);
    if (Number.isFinite(height) && height > 0) root.scale.setScalar(THREE.MathUtils.clamp(height, 64, 78) * .0254 / 1.86);
    let active = 'idle';
    let disposed = false;
    return {
      root,
      fittedClothing,
      update(dt, moving) {
        if (portrait) return;
        const next = moving && actions.walk ? 'walk' : 'idle';
        if (next !== active) {
          actions[active]?.fadeOut(.16);
          actions[next]?.reset().fadeIn(.16).play();
          active = next;
        }
        mixer.update(Math.min(dt, .05));
      },
      dispose() {
        if (disposed) return;
        disposed = true;
        mixer.stopAllAction();
        mixer.uncacheRoot(model);
        root.removeFromParent();
        disposeClothing?.();
        disposeScenes([root, ...assets.map(item => item.scene)], replaced);
      },
    };
  } catch (error) {
    disposeClothing?.();
    disposeScenes(assets.map(item => item.scene), replaced);
    throw error;
  }
}

const styles = `
.mobile-plaza-profile{box-sizing:border-box;width:min(26rem,calc(100vw - 1.5rem));max-height:min(87dvh,42rem);padding:1rem;overflow:auto;border:1px solid #365c73;border-radius:1rem;color:#f3f8fb;background:#102839;font:1rem/1.4 system-ui;box-shadow:0 15px 50px #03121cb3}
.mobile-plaza-profile::backdrop{background:#05121de0}
.mobile-plaza-profile h2{margin:0;font-size:1.4rem}
.mobile-plaza-profile header,.mobile-plaza-profile footer,.mobile-plaza-profile nav{display:flex;justify-content:space-between;align-items:center;gap:.5rem}
.mobile-plaza-profile label{display:block;margin-top:.65rem}
.mobile-plaza-profile select{box-sizing:border-box;width:100%;margin:.25rem 0 .75rem;font:inherit;color:#102839;background:#e4eef1;padding:.54rem;border:0;border-radius:.45rem}
.mobile-plaza-profile button{appearance:none;border:1px solid #42677a;border-radius:.45rem;background:#203f51;color:#f5fbff;font:inherit;padding:.46rem .74rem;min-height:2.5rem}
.mobile-plaza-profile button:disabled{opacity:.5}
.mobile-plaza-profile [data-save]{background:#16638b}
#mobile-profile-preview{overflow:hidden;position:relative;height:clamp(12rem,43dvh,21rem);background:#203342;border-radius:.65rem;touch-action:none}
#mobile-profile-preview canvas{display:block;position:absolute;inset:0;width:100%;height:100%;touch-action:none}
#mobile-profile-preview:not([data-ready=true]) canvas{visibility:hidden}
.mobile-plaza-profile nav{justify-content:center;margin:.55rem 0}
.mobile-plaza-profile [role=status]{min-height:1.4em;margin:.4rem 0;color:#d2e1ea}
.mobile-plaza-profile .profile-scan-credit{font-size:.8rem;color:#d2e1ea}
.mobile-plaza-profile .profile-scan-credit a{color:#b9e8f5}
`;

function makeElement(tag, text, parent) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  parent?.append(node);
  return node;
}

function viewButton(label, parent, action) {
  const button = makeElement('button', label, parent);
  button.type = 'button';
  button.addEventListener('click', action);
  return button;
}

let activeProfile;

export function openMobileProfile({ onAppearanceChange, onClose, renderer: sharedRenderer } = {}) {
  if (activeProfile) return activeProfile;
  const original = readMobileAppearance();
  const originalWatchEquipped = starterWatchIsEquipped();
  let watchEquipped = originalWatchEquipped;
  let draft = original, avatar, loading, resize, closed = false, yaw = 0, pointer;
  const dialog = makeElement('dialog', '', document.body);
  dialog.className = 'mobile-plaza-profile';
  dialog.setAttribute('aria-labelledby', 'mobile-profile-title');
  makeElement('style', styles, dialog);
  const header = makeElement('header', '', dialog);
  makeElement('h2', 'Profile', header).id = 'mobile-profile-title';
  viewButton('Close', header, () => dialog.close());
  const label = makeElement('label', 'Character', dialog);
  label.htmlFor = 'mobile-profile-character';
  const select = makeElement('select', '', dialog);
  select.id = label.htmlFor;
  select.name = 'character';
  for (const [id, name] of choices) select.add(new Option(name, id));
  if (!choices.some(([id]) => id === original.model)) select.add(new Option('Current character', original.model));
  select.value = original.model;
  const viewport = makeElement('div', '', dialog);
  viewport.id = 'mobile-profile-preview';
  const status = makeElement('p', 'Loading character…', dialog);
  status.setAttribute('role', 'status');
  const retry = viewButton('Retry character', dialog, () => void renderSelection());
  retry.hidden = true;
  const controls = makeElement('nav', '', dialog);
  for (const [text, angle] of [['Front', 0], ['Side', Math.PI / 2], ['Back', Math.PI]]) {
    viewButton(text, controls, () => { yaw = angle; present(); });
  }
  const watchButton = viewButton('Remove Watch', dialog, () => {
    watchEquipped = !watchEquipped;
    syncWatch();
    present();
    syncSave();
  });
  const scanCredit = makeElement('div', '', dialog);
  scanCredit.className = 'profile-scan-credit';
  const footer = makeElement('footer', '', dialog);
  const save = viewButton('Save changes', footer, () => {
    let saved;
    const watchChanged = watchEquipped !== originalWatchEquipped;
    try {
      const latest = readMobileAppearance();
      saved = latest;
      const updates = [];
      if (draft !== original) {
        // Preserve unrelated live profile state if another tab changed it.
        saved = { ...latest, model: draft.model, gender: draft.gender, outfit: { ...latest.outfit, ...draft.outfit }, hair: { ...latest.hair, ...draft.hair }, details: { ...latest.details, ...draft.details } };
        if (!uploadedProfileCharacter(draft.model)) delete saved.outfit.scanOverrides;
        if (!draft.outfit.topAsset) delete saved.outfit.topAsset;
        if (!draft.outfit.bottomAsset) delete saved.outfit.bottomAsset;
        updates.push([appearanceKey, JSON.stringify(saved)]);
      }
      if (watchChanged) {
        const worn = readWornItems(localStorage.getItem(wornItemsKey));
        if (watchEquipped) worn.watch = starterWatchItem;
        else delete worn.watch;
        updates.push([wornItemsKey, JSON.stringify(worn)], [starterWatchGrantedKey, '1']);
      }
      saveProfileValues(updates);
    } catch {
      status.textContent = 'The browser could not save your profile.';
      return;
    }
    if (watchChanged) window.dispatchEvent(new Event('zerconda-inventory-change'));
    dialog.close();
    onAppearanceChange?.(saved);
  });
  save.dataset.save = '';
  save.disabled = true;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x203342);
  scene.add(new THREE.HemisphereLight(0xfff4e8, 0x69798c, 2.1));
  const key = new THREE.DirectionalLight(0xfff9f3, 2.6);
  key.position.set(2, 5, 4);
  scene.add(key);
  const camera = new THREE.PerspectiveCamera(30, 1, .1, 20);
  camera.position.set(0, .99, 4.1);
  camera.lookAt(0, .95, 0);
  const image = sharedRenderer ? makeElement('canvas', '', viewport) : null;
  const snapshot = image?.getContext('2d');
  const worldSize = new THREE.Vector2();
  const worldViewport = new THREE.Vector4();
  const worldScissor = new THREE.Vector4();
  const previewPixels = new THREE.Vector4();
  let renderer = sharedRenderer;
  let ownsRenderer = false;

  function syncWatch() {
    watchButton.hidden = draft.model !== heroModel;
    watchButton.disabled = !avatar || !setStarterWatchVisible(avatar.root, watchEquipped);
    watchButton.textContent = watchEquipped ? 'Remove Watch' : 'Equip Starter Watch';
  }

  function syncSave() {
    save.disabled = !avatar || (draft === original && watchEquipped === originalWatchEquipped);
  }

  function present() {
    if (!renderer || !avatar || closed) return;
    const w = Math.max(1, viewport.clientWidth), h = Math.max(1, viewport.clientHeight);
    camera.aspect = w / h;
    camera.position.z = camera.aspect < .72 ? 4.1 * .72 / camera.aspect : 4.1;
    camera.updateProjectionMatrix();
    avatar.root.rotation.y = yaw;
    if (!sharedRenderer) {
      renderer.setSize(w, h, false);
      renderer.render(scene, camera);
      return;
    }
    // Draw into a bounded part of the existing framebuffer and copy it to the dialog.
    renderer.getSize(worldSize);
    renderer.getViewport(worldViewport);
    renderer.getScissor(worldScissor);
    const worldScissorTest = renderer.getScissorTest();
    const fit = Math.min(1, worldSize.x / w, worldSize.y / h);
    try {
      renderer.setViewport(0, 0, w * fit, h * fit);
      renderer.setScissor(0, 0, w * fit, h * fit);
      renderer.setScissorTest(true);
      renderer.getCurrentViewport(previewPixels);
      const width = Math.max(1, previewPixels.z), height = Math.max(1, previewPixels.w);
      renderer.render(scene, camera);
      if (image.width !== width || image.height !== height) {
        image.width = width;
        image.height = height;
      }
      snapshot.drawImage(renderer.domElement, 0, renderer.domElement.height - height, width, height, 0, 0, width, height);
    } finally {
      renderer.setViewport(worldViewport);
      renderer.setScissor(worldScissor);
      renderer.setScissorTest(worldScissorTest);
    }
  }

  function renderCredits(fittedClothing) {
    const credits = [uploadedProfileCharacter(draft.model)];
    if (fittedClothing?.shirt) credits.push(longSleeveShirtCredit);
    if (fittedClothing?.pants) credits.push(denimPantsCredit);
    const lines = credits.filter(Boolean).map(credit => {
      const line = makeElement('p');
      writeUploadedCharacterCredit(line, credit);
      return line;
    });
    scanCredit.replaceChildren(...lines);
    scanCredit.hidden = !lines.length;
  }

  async function renderSelection() {
    loading?.abort();
    loading = new AbortController();
    const { signal } = loading;
    viewport.dataset.ready = 'false';
    retry.hidden = true;
    status.textContent = 'Loading character…';
    renderCredits();
    avatar?.dispose();
    avatar = null;
    syncWatch();
    syncSave();
    if (!renderer) {
      status.textContent = 'The browser could not open the 3D preview.';
      return;
    }
    try {
      const loaded = await loadMobileAvatar(draft, { portrait: true, signal });
      if (signal.aborted || closed) { loaded.dispose(); return; }
      avatar = loaded;
      scene.add(avatar.root);
      if (avatar.fittedClothing) renderCredits(avatar.fittedClothing);
      syncWatch();
      present();
      viewport.dataset.ready = 'true';
      syncSave();
      status.textContent = '';
    } catch (error) {
      if (signal.aborted || closed) return;
      const supported = choices.some(([id]) => id === draft.model);
      status.textContent = supported ? 'This character could not load.' : 'Open the full world to view this character.';
      retry.hidden = !supported;
    }
  }

  activeProfile = dialog;
  dialog.addEventListener('close', () => {
    closed = true;
    activeProfile = null;
    loading?.abort();
    resize?.disconnect();
    avatar?.dispose();
    if (ownsRenderer) {
      renderer.dispose();
      renderer.forceContextLoss();
    }
    dialog.remove();
    onClose?.();
  }, { once: true });
  select.addEventListener('change', () => {
    draft = select.value === original.model ? original : appearanceFor(select.value, original);
    yaw = 0;
    void renderSelection();
  });
  viewport.addEventListener('pointerdown', event => {
    pointer = { id: event.pointerId, x: event.clientX };
    viewport.setPointerCapture(event.pointerId);
  });
  viewport.addEventListener('pointermove', event => {
    if (pointer?.id !== event.pointerId) return;
    yaw += (event.clientX - pointer.x) * .013;
    pointer.x = event.clientX;
    present();
  });
  viewport.addEventListener('lostpointercapture', () => { pointer = null; });
  dialog.showModal();
  if (!renderer) {
    try {
      renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'low-power' });
      ownsRenderer = true;
      renderer.setPixelRatio(1);
      viewport.append(renderer.domElement);
    } catch { /* Save stays disabled when the preview cannot be validated. */ }
  }
  resize = new ResizeObserver(present);
  resize.observe(viewport);
  void renderSelection();
  return dialog;
}
