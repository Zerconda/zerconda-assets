import * as THREE from 'three';
import { createMobilePlaza } from './mobile-plaza-scene.js?v=20261205-mobile-plaza';

const directions = {
 ArrowUp: 'forward', KeyW: 'forward', ArrowDown: 'back', KeyS: 'back',
 ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right',
};

export function startMobilePlaza() {
 const root = document.createElement('main');
 root.id = 'mobile-plaza';
 root.innerHTML = `
  <style>
   #mobile-plaza { position: fixed; inset: 0; display: grid; isolation: isolate; background: #162b3b; color: #edf6fb; font: 16px/1.25 system-ui, sans-serif; }
   #mobile-plaza > canvas { grid-area: 1 / 1; width: 100%; height: 100%; position: absolute; inset: 0; }
   #mobile-plaza .plaza-toolbar { position: absolute; z-index: 1; inset: max(10px,env(safe-area-inset-top)) max(10px,env(safe-area-inset-right)) auto max(10px,env(safe-area-inset-left)); display: flex; align-items: center; gap: .5rem; }
   #mobile-plaza .plaza-title { background: #0a2436eb; border: 1px solid #53778c; border-radius: 10px; padding: .55rem .7rem; margin-right: auto; }
   #mobile-plaza .plaza-title strong { display: block; font-size: .84rem; letter-spacing: .12em; }
   #mobile-plaza .plaza-title span { font-size: .75rem; }
   #mobile-plaza button, #mobile-plaza a { min-height: 44px; min-width: 44px; display: grid; place-items: center; padding: .45rem .65rem; box-sizing: border-box; border: 1px solid #7797a7; border-radius: 10px; background: #0a2436ed; color: inherit; font: inherit; text-decoration: none; touch-action: manipulation; }
   #mobile-plaza button:active { background: #286280; }
   #mobile-plaza :focus-visible { outline: 2px solid #a9e0fd; outline-offset: 2px; }
   #mobile-plaza .plaza-controls { position: absolute; z-index: 1; bottom: max(18px,env(safe-area-inset-bottom)); left: max(14px,env(safe-area-inset-left)); display: grid; grid-template-columns: repeat(3,50px); gap: 5px; touch-action: none; user-select: none; }
   #mobile-plaza .plaza-controls button { height: 50px; font-size: 1.2rem; touch-action: none; }
   #mobile-plaza .plaza-controls button:first-child { grid-column: 2; }
   #mobile-plaza .plaza-controls button:nth-child(2) { grid-column: 1; grid-row: 2; }
   #mobile-plaza .plaza-controls button:nth-child(3) { grid-column: 2; grid-row: 2; }
   #mobile-plaza .plaza-controls button:nth-child(4) { grid-column: 3; grid-row: 2; }
   @media(max-width:375px) { #mobile-plaza .plaza-toolbar { gap: .3rem; } #mobile-plaza .plaza-toolbar button, #mobile-plaza .plaza-toolbar a { padding-inline: .45rem; font-size: .88rem; } }
  </style>
  <header class="plaza-toolbar">
   <div class="plaza-title"><strong>ZERCONDA</strong><span>Mobile plaza</span></div>
   <button type="button" class="plaza-profile">Profile</button>
   <a class="plaza-full" title="Open the full Zerconda world">Full world</a>
  </header>
  <nav class="plaza-controls" aria-label="Movement controls">
   <button type="button" data-move="forward" aria-label="Move forward">↑</button>
   <button type="button" data-move="left" aria-label="Move left">←</button>
   <button type="button" data-move="back" aria-label="Move back">↓</button>
   <button type="button" data-move="right" aria-label="Move right">→</button>
  </nav>`;
 const full = new URL(location.href);
 full.searchParams.set('world', 'full');
 full.searchParams.delete('verify');
 root.querySelector('.plaza-full').href = full.href;

 const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'low-power' });
 renderer.outputColorSpace = THREE.SRGBColorSpace;
 renderer.toneMapping = THREE.ACESFilmicToneMapping;
 renderer.toneMappingExposure = 1.05;
 const canvas = renderer.domElement;
 canvas.setAttribute('aria-label', 'Zerconda plaza. Drag to look around.');
 canvas.tabIndex = 0;
 const scene = new THREE.Scene();
 const camera = new THREE.PerspectiveCamera(58, 1, .08, 155);
 const plaza = createMobilePlaza(THREE, scene);
 const { x: spawnX, z: spawnZ } = plaza.spawn;
 let x = spawnX;
 let z = spawnZ;
 let yaw = Math.atan2(48 - spawnX, 48 - spawnZ);
 let pitch = -.055;
 let looking;
 let profileOpen = false;
 let firstFrame = true;
 let previous = 0;
 let frame = 0;
 let stopped = false;
 const pointers = new Map();
 const keys = new Set();
 const events = new AbortController();
 const eventOptions = { signal: events.signal };
 const fullView = new THREE.Vector3();
 const profileButton = root.querySelector('.plaza-profile');

 function resize() {
  if (profileOpen) return;
  const width = Math.max(1, root.clientWidth);
  const height = Math.max(1, root.clientHeight);
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.25, Math.sqrt(650000 / (width * height))));
  renderer.setSize(width, height, false);
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
 }

 function move(forward, right, seconds) {
  if (!forward && !right) return;
  const distance = seconds * 4.15 / Math.hypot(forward, right);
  const horizontal = distance * (Math.sin(yaw) * forward - Math.cos(yaw) * right);
  const depth = distance * (Math.cos(yaw) * forward + Math.sin(yaw) * right);
  if (plaza.canWalk(x + horizontal, z)) x += horizontal;
  if (plaza.canWalk(x, z + depth)) z += depth;
  canvas.dataset.playerX = x.toFixed(3);
  canvas.dataset.playerZ = z.toFixed(3);
 }

 function paint(now) {
  if (stopped) return;
  frame = requestAnimationFrame(paint);
  if (document.hidden || profileOpen || (previous && now - previous < 30)) return;
  const elapsed = previous ? Math.min(.055, (now - previous) / 1000) : 0;
  previous = now;
  const active = new Set([...pointers.values(), ...Array.from(keys, code => directions[code])]);
  move(Number(active.has('forward')) - Number(active.has('back')), Number(active.has('right')) - Number(active.has('left')), elapsed);
  camera.position.set(x, 1.68, z);
  fullView.set(x + Math.sin(yaw) * Math.cos(pitch), 1.68 + Math.sin(pitch), z + Math.cos(yaw) * Math.cos(pitch));
  camera.lookAt(fullView);
  plaza.update(elapsed);
  try {
   renderer.render(scene, camera);
   if (firstFrame && renderer.info.render.calls > 0 && !renderer.getContext().isContextLost()) {
    firstFrame = false;
    window.dispatchEvent(new Event('zerconda-playable'));
   }
  } catch (error) {
   stopped = true;
   cancelAnimationFrame(frame);
   window.dispatchEvent(new CustomEvent('zerconda-load-failed', { detail: error.message || String(error) }));
  }
 }

 function clearInput() {
  pointers.clear();
  keys.clear();
  looking = undefined;
  previous = 0;
 }

 for (const button of root.querySelectorAll('[data-move]')) {
  button.addEventListener('pointerdown', event => {
   event.preventDefault();
   button.setPointerCapture(event.pointerId);
   pointers.set(event.pointerId, button.dataset.move);
  }, eventOptions);
  for (const name of ['pointerup', 'pointercancel', 'lostpointercapture']) {
   button.addEventListener(name, event => pointers.delete(event.pointerId), eventOptions);
  }
  button.addEventListener('click', event => {
   if (event.detail !== 0) return;
   const axis = button.dataset.move;
   move(Number(axis === 'forward') - Number(axis === 'back'), Number(axis === 'right') - Number(axis === 'left'), .13);
  }, eventOptions);
 }
 canvas.addEventListener('pointerdown', event => {
  if (looking) return;
  canvas.setPointerCapture(event.pointerId);
  looking = { id: event.pointerId, x: event.clientX, y: event.clientY };
 }, eventOptions);
 canvas.addEventListener('pointermove', event => {
  if (looking?.id !== event.pointerId) return;
  yaw -= (event.clientX - looking.x) * .006;
  pitch = THREE.MathUtils.clamp(pitch + (event.clientY - looking.y) * .004, -.75, .65);
  looking.x = event.clientX;
  looking.y = event.clientY;
 }, eventOptions);
 for (const name of ['pointerup', 'pointercancel', 'lostpointercapture']) {
  canvas.addEventListener(name, event => { if (looking?.id === event.pointerId) looking = undefined; }, eventOptions);
 }
 window.addEventListener('keydown', event => {
  if (profileOpen || !directions[event.code] || event.target.closest?.('button, a, input, select')) return;
  event.preventDefault();
  keys.add(event.code);
 }, eventOptions);
 window.addEventListener('keyup', event => keys.delete(event.code), eventOptions);
 window.addEventListener('blur', clearInput, eventOptions);
 document.addEventListener('visibilitychange', clearInput, eventOptions);
 window.addEventListener('resize', resize, eventOptions);

 profileButton.addEventListener('click', async () => {
  profileButton.disabled = true;
  clearInput();
  try {
   const { openMobileProfile } = await import('./mobile-plaza-profile.js?v=20261208-v168');
   if (stopped) return;
   profileOpen = true;
   await openMobileProfile({ renderer, onClose() {
    profileOpen = false;
    previous = 0;
    resize();
    profileButton.focus();
   } });
  } catch (error) {
   profileOpen = false;
   console.warn('Mobile Profile could not open', error);
   profileButton.textContent = 'Retry profile';
  } finally {
   profileButton.disabled = false;
  }
 }, eventOptions);
 canvas.addEventListener('webglcontextlost', event => {
  event.preventDefault();
  stopped = true;
  cancelAnimationFrame(frame);
  window.dispatchEvent(new CustomEvent('zerconda-load-failed', { detail: 'Graphics memory was lost. Retry loading the mobile plaza.' }));
 }, eventOptions);
 window.addEventListener('pagehide', event => {
  if (event.persisted) return;
  stopped = true;
  cancelAnimationFrame(frame);
  events.abort();
  renderer.dispose();
 }, eventOptions);

 document.getElementById('hud').hidden = true;
 document.getElementById('enter').hidden = true;
 root.prepend(canvas);
 document.body.append(root);
 canvas.dataset.playerX = x.toFixed(3);
 canvas.dataset.playerZ = z.toFixed(3);
 resize();
 window.dispatchEvent(new Event('zerconda-ready'));
 frame = requestAnimationFrame(paint);
}
