// KESTREL RUN — Meridian Valley: bootstrap, camera and game loop.
// The loop is fixed-step physics (120 Hz) over variable rendering, so the
// flight model behaves the same on any machine. Phases: menu, flying,
// paused, crashed, finished. The camera chases the Kestrel from behind and
// above, or sits in the cockpit on C.
import * as THREE from 'three';
import { createSky } from './sky.js';
import { createTerrain, groundHeight, RUNWAY } from './terrain.js';
import { createAircraft, createFlight, stepFlight, syncAircraft } from './aircraft.js';
import { createMissions, MISSIONS } from './rings.js';
import { createAudio } from './audio.js';
import { createInput } from './input.js';
import { createHud } from './hud.js';
import { applyShot } from './shots.js';

const SEED = 7;
const params = new URLSearchParams(window.location.search);
const shotName = params.get('shot');
// ?lowfx=1 drops shadows: for headless testing and low-end machines.
const lowFx = params.has('lowfx');

const canvas = document.getElementById('game');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = !lowFx;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0xe8c9a0, 900, 3400);
const camera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.1, 9000);
camera.position.set(RUNWAY.x + 30, 80, RUNWAY.z + 120);

// Warm late-afternoon light: a low sun plus sky fill.
const sun = new THREE.DirectionalLight(0xffe0b0, 2.4);
sun.position.set(-900, 620, -1300);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.left = -160;
sun.shadow.camera.right = 160;
sun.shadow.camera.top = 160;
sun.shadow.camera.bottom = -160;
sun.shadow.camera.near = 100;
sun.shadow.camera.far = 4200;
scene.add(sun);
scene.add(new THREE.HemisphereLight(0x9fc4e8, 0x6b7a4a, 1.25));
// Soft fill from the south-east so the sides facing away from the low sun
// (the sides the chase camera sees) never go black.
const fill = new THREE.DirectionalLight(0xffd9a8, 0.5);
fill.position.set(800, 500, 900);
scene.add(fill);
scene.add(fill.target);

const sky = createSky(scene, SEED);
const terrain = createTerrain(scene, SEED);
const aircraft = createAircraft();
scene.add(aircraft.group);
const missions = createMissions(scene, SEED);
const audio = createAudio();
const input = createInput();
const hud = createHud();

const state = {
  flight: createFlight(SEED),
  missions,
  cameraMode: 'chase',
  camSide: 0, // lateral camera offset in metres (screenshot poses only)
  snapCamera: true, // first frame after a reset/pose: put the camera in place
  frozen: false,
  phase: 'menu',
  paused: false,
  endShown: false,
  selectedMission: 0,
};

let prevPos = state.flight.pos.clone();
let dropQueued = false;
let cameraLook = new THREE.Vector3(RUNWAY.x, 30, RUNWAY.z);

function resetFlight(missionId) {
  const f = state.flight;
  const fresh = createFlight(SEED);
  Object.assign(f, fresh);
  f.pos.set(RUNWAY.x, groundHeight(RUNWAY.x, RUNWAY.z + 60, SEED) + 1.4, RUNWAY.z + 60);
  f.heading = 180;
  prevPos.copy(f.pos);
  missions.reset(missionId, performance.now() / 1000);
  state.phase = 'flying';
  state.endShown = false;
  state.snapCamera = true;
  state.camSide = 0;
  hud.hideMenu();
  hud.hideEnd();
  audio.unlock();
}

function startSelectedMission() {
  resetFlight(MISSIONS[state.selectedMission].id);
}

function endFlight(title, lines, isCrash) {
  state.phase = isCrash ? 'crashed' : 'finished';
  if (!state.endShown) {
    state.endShown = true;
    hud.showEnd(title, lines, isCrash);
  }
}

function handleFlightEvents(events, f) {
  for (const e of events) {
    if (e === 'ring') audio.ring();
    if (e === 'drop') audio.drop();
    if (e === 'touchdown') audio.touchdown();
    if (e === 'hard-landing') {
      audio.touchdown();
      missions.state.message = `HARD LANDING — DAMAGE ${Math.round(f.damage)}%`;
      missions.state.messageUntil = performance.now() / 1000 + 2.5;
    }
    if (e === 'crash') {
      audio.crash();
      const where = f.pos.y - groundHeight(f.pos.x, f.pos.z, SEED) < 3 ? 'the valley floor' : 'the mountainside';
      endFlight('KESTREL DOWN', [
        `The K-4 came down on ${where}.`,
        `Score ${Math.round(missions.state.score)} — Rings ${missions.state.ringIndex}/${missions.state.rings.length}`,
        'Press R to fly again.',
      ], true);
    }
    if (e === 'finished') {
      audio.finished();
      endFlight('MISSION COMPLETE', [
        missions.state.finishText,
        `Time ${formatClock(missions.state.elapsed)} — Fuel ${Math.round(f.fuel)}% left`,
        'Press R to fly again, or 1 / 2 / 3 for another mission.',
      ], false);
    }
  }
}

function formatClock(seconds) {
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

// Keys that act once per press, not while held.
input.setKeyHandler((key) => {
  audio.unlock();
  const f = state.flight;
  if (key === 'Enter') {
    if (state.phase === 'menu') startSelectedMission();
    else if (state.phase === 'crashed' || state.phase === 'finished') resetFlight(missions.state.mission.id);
    return;
  }
  if (key === 'r') {
    if (state.phase !== 'menu') resetFlight(missions.state.mission.id);
    return;
  }
  if (key === 'p' && state.phase === 'flying') {
    state.paused = !state.paused;
    return;
  }
  if (key === 'c' && state.phase === 'flying') {
    state.cameraMode = state.cameraMode === 'chase' ? 'cockpit' : 'chase';
    return;
  }
  if (key === 'g' && state.phase === 'flying') {
    f.gearDown = !f.gearDown;
    return;
  }
  if (key === 'x' && state.phase === 'flying') {
    dropQueued = true;
    return;
  }
  if (['1', '2', '3'].includes(key)) {
    const idx = Number(key) - 1;
    state.selectedMission = idx;
    document.querySelectorAll('.mission-card').forEach((card, i) => {
      card.classList.toggle('selected', i === idx);
    });
    if (state.phase !== 'menu') resetFlight(MISSIONS[idx].id);
  }
});

// Menu buttons: pick a mission card, press START to fly.
document.querySelectorAll('.mission-card').forEach((card, i) => {
  card.addEventListener('click', () => {
    state.selectedMission = i;
    document.querySelectorAll('.mission-card').forEach((c, j) => {
      c.classList.toggle('selected', j === i);
    });
    audio.unlock();
  });
});
document.getElementById('start-btn').addEventListener('click', () => {
  audio.unlock();
  startSelectedMission();
});
input.setClickHandler(() => {
  if (state.phase === 'flying') dropQueued = true;
});

// Chase camera: behind and above the tail, smoothed so it never snaps;
// cockpit camera: at the canopy, looking down the nose.
function updateCamera(dt) {
  const f = state.flight;
  const hRad = (f.heading * Math.PI) / 180;
  const pRad = (f.pitch * Math.PI) / 180;
  const forward = new THREE.Vector3(
    Math.sin(hRad) * Math.cos(pRad),
    Math.sin(pRad),
    -Math.cos(hRad) * Math.cos(pRad),
  );
  const up = new THREE.Vector3(0, 1, 0);
  const right = new THREE.Vector3().crossVectors(forward, up).normalize();
  const trueUp = new THREE.Vector3().crossVectors(right, forward).normalize();
  if (state.cameraMode === 'cockpit') {
    const target = f.pos.clone().addScaledVector(forward, 0.6).addScaledVector(trueUp, 0.75);
    const k = state.snapCamera ? 1 : Math.min(1, dt * 18);
    camera.position.lerp(target, k);
    cameraLook.lerp(f.pos.clone().addScaledVector(forward, 60), k);
  } else {
    const back = 20 + f.speed * 0.08;
    const target = f.pos.clone()
      .addScaledVector(forward, -back)
      .addScaledVector(trueUp, 5.4)
      .addScaledVector(right, -f.roll * 0.02 + state.camSide);
    const minY = groundHeight(target.x, target.z, SEED) + 3;
    if (target.y < minY) target.y = minY;
    const k = state.snapCamera ? 1 : Math.min(1, dt * 4.5);
    camera.position.lerp(target, k);
    cameraLook.lerp(f.pos.clone().addScaledVector(forward, 30), state.snapCamera ? 1 : Math.min(1, dt * 6));
  }
  state.snapCamera = false;
  camera.lookAt(cameraLook);
  // Keep the shadow frustum following the plane.
  sun.position.set(f.pos.x - 900, f.pos.y + 620, f.pos.z - 1300);
  sun.target.position.copy(f.pos);
  sun.target.updateMatrixWorld();
}

// Fixed-step loop: physics at 120 Hz, render every frame.
let last = performance.now();
let accumulator = 0;
const STEP = 1 / 120;

function frame(nowMs) {
  requestAnimationFrame(frame);
  const now = nowMs / 1000;
  let dt = Math.min(0.1, (nowMs - last) / 1000);
  last = nowMs;
  if (state.paused) dt = 0;

  if (state.phase === 'flying' && !state.frozen) {
    accumulator += dt;
    while (accumulator >= STEP) {
      accumulator -= STEP;
      const axes = input.axes();
      prevPos.copy(state.flight.pos);
      const events = stepFlight(state.flight, axes, STEP, SEED);
      const actions = { drop: dropQueued };
      dropQueued = false;
      const missionEvents = missions.update(
        state.flight, prevPos, STEP, now, SEED, actions,
      );
      handleFlightEvents([...events, ...missionEvents], state.flight);
      if (state.phase !== 'flying') break;
    }
    syncAircraft(aircraft, state.flight, dt, now);
    audio.update(state.flight.throttle, state.flight.speed, state.flight.stalled);
  } else if (state.frozen) {
    // Screenshot pose: the world is still, the prop keeps turning.
    aircraft.prop.rotation.z += dt * 30;
    syncAircraft(aircraft, state.flight, 0, now);
  } else {
    // Menu: the Kestrel sits on the strip, prop idling.
    aircraft.prop.rotation.z += dt * 6;
    syncAircraft(aircraft, state.flight, 0, now);
  }

  sky.update(dt);
  terrain.update(dt);
  missions.updateVisuals(now, camera.position);
  updateCamera(dt);
  hud.update(
    state.flight, missions.state, missions.nextTarget(), dt, now, SEED,
    () => audio.warning(),
  );
  renderer.render(scene, camera);
}

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// Boot: menu by default; a ?shot= pose jumps straight into the frame.
if (shotName) {
  applyShot(shotName, state, SEED);
  hud.hideMenu();
  document.getElementById('menu').style.display = 'none';
  if (state.endShown) {
    hud.showEnd('MISSION COMPLETE', [
      missions.state.finishText,
      'Time 03:58 — Fuel 44% left',
      'Press R to fly again, or 1 / 2 / 3 for another mission.',
    ], false);
  }
} else {
  hud.showMenu();
}
document.getElementById('status').textContent =
  'Kestrel Run: fly the Kestrel K-4 through the rings over Meridian Valley.';
requestAnimationFrame(frame);
