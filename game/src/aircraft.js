// The Kestrel K-4: a high-wing bush plane built from primitives, and the
// arcade flight model that flies it. Throttle sets target speed, pitch and
// roll steer, banking turns the nose, slow flight stalls and the nose
// drops, and the ground is always waiting below.
import * as THREE from 'three';
import { groundHeight, RUNWAY } from './terrain.js';

export const MAX_SPEED = 68; // m/s at full throttle
export const STALL_SPEED = 19; // m/s, below this the wing gives up
export const CRUISE_SPEED = 46;

const DEG = Math.PI / 180;

// Build the Kestrel from boxes, cylinders and a cone: cream fuselage,
// vermilion wings and tail, a glass canopy, a spinning prop disc and
// red/green nav lights. Registration PK-KST on the tail fin.
export function createAircraft() {
  const plane = new THREE.Group();
  const cream = new THREE.MeshLambertMaterial({ color: 0xf2e8d5 });
  const red = new THREE.MeshLambertMaterial({ color: 0xc23b22 });
  const dark = new THREE.MeshLambertMaterial({ color: 0x2b2f36 });
  const glass = new THREE.MeshLambertMaterial({ color: 0x9fd4e8, transparent: true, opacity: 0.85 });

  const fuselage = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.55, 5.4, 12), cream);
  fuselage.rotation.x = Math.PI / 2;
  fuselage.castShadow = true;
  plane.add(fuselage);

  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.75, 1.3, 12), red);
  nose.rotation.x = -Math.PI / 2;
  nose.position.z = -3.3;
  plane.add(nose);

  const canopy = new THREE.Mesh(new THREE.SphereGeometry(0.62, 14, 10), glass);
  canopy.scale.set(1, 0.72, 1.7);
  canopy.position.set(0, 0.62, -0.7);
  plane.add(canopy);

  const wing = new THREE.Mesh(new THREE.BoxGeometry(9.6, 0.18, 1.7), red);
  wing.position.set(0, 0.62, -0.4);
  wing.castShadow = true;
  plane.add(wing);
  const strutMat = new THREE.MeshLambertMaterial({ color: 0x8a8f96 });
  for (const side of [-1, 1]) {
    const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 1.6, 6), strutMat);
    strut.position.set(side * 2.1, 0.05, -0.4);
    strut.rotation.z = side * 0.7;
    plane.add(strut);
    const tip = new THREE.Mesh(
      new THREE.SphereGeometry(0.12, 8, 6),
      new THREE.MeshBasicMaterial({ color: side < 0 ? 0xff2a1a : 0x22ff66 }),
    );
    tip.position.set(side * 4.8, 0.62, -0.4);
    plane.add(tip);
  }

  const tailplane = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.14, 1.1), red);
  tailplane.position.set(0, 0.25, 2.55);
  plane.add(tailplane);
  const fin = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.5, 1.2), red);
  fin.position.set(0, 0.85, 2.55);
  fin.castShadow = true;
  plane.add(fin);

  // Tail registration, drawn once onto a small canvas texture.
  const regCanvas = document.createElement('canvas');
  regCanvas.width = 128;
  regCanvas.height = 64;
  const rctx = regCanvas.getContext('2d');
  rctx.fillStyle = '#f2e8d5';
  rctx.fillRect(0, 0, 128, 64);
  rctx.fillStyle = '#1c1e22';
  rctx.font = 'bold 34px sans-serif';
  rctx.textAlign = 'center';
  rctx.textBaseline = 'middle';
  rctx.fillText('PK-KST', 64, 34);
  const regTex = new THREE.CanvasTexture(regCanvas);
  const reg = new THREE.Mesh(
    new THREE.PlaneGeometry(1.5, 0.75),
    new THREE.MeshBasicMaterial({ map: regTex }),
  );
  reg.position.set(0.09, 0.85, 2.56);
  reg.rotation.y = 0;
  plane.add(reg);

  // Propeller: two blades plus a translucent disc that reads as motion.
  const prop = new THREE.Group();
  prop.position.z = -4.0;
  const bladeGeo = new THREE.BoxGeometry(0.28, 3.1, 0.1);
  for (const angle of [0, Math.PI / 2]) {
    const blade = new THREE.Mesh(bladeGeo, dark);
    blade.rotation.z = angle;
    prop.add(blade);
  }
  const spinner = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.7, 10), red);
  spinner.rotation.x = -Math.PI / 2;
  prop.add(spinner);
  const disc = new THREE.Mesh(
    new THREE.CircleGeometry(1.6, 24),
    new THREE.MeshBasicMaterial({
      color: 0xffffff, transparent: true, opacity: 0.10, side: THREE.DoubleSide,
    }),
  );
  prop.add(disc);
  plane.add(prop);

  // Fixed gear with tundra tyres, the bush-plane look.
  for (const side of [-1, 1]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 1.1, 6), dark);
    leg.position.set(side * 0.9, -0.9, -0.9);
    leg.rotation.z = side * 0.25;
    plane.add(leg);
    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.3, 12), dark);
    wheel.rotation.z = Math.PI / 2;
    wheel.position.set(side * 1.05, -1.35, -0.9);
    plane.add(wheel);
  }

  return { group: plane, prop };
}

// Flight state: position, attitude, speed, throttle and fuel.
export function createFlight(seed) {
  return {
    pos: new THREE.Vector3(RUNWAY.x, groundHeight(RUNWAY.x, RUNWAY.z + 60, seed) + 1.4, RUNWAY.z + 60),
    heading: 180, // facing north, down the strip (degrees, 0 = north/-z)
    pitch: 0, // degrees, positive = nose up
    roll: 0, // degrees, positive = bank right
    speed: 0, // m/s
    throttle: 0,
    fuel: 100, // percent
    damage: 0, // percent; 100 = wrecked
    gearDown: true,
    flaps: false,
    verticalSpeed: 0,
    stalled: false,
    onGround: true,
    hasFlown: false, // true once the plane has been properly airborne
    crashed: false,
    landed: false,
  };
}

// One fixed step of arcade flight. input: { pitch, roll, throttleDelta,
// brake, flaps } in -1..1. Returns events: 'stall', 'crash', 'touchdown'.
export function stepFlight(f, input, dt, seed) {
  if (f.crashed) return [];
  const events = [];
  const ground = groundHeight(f.pos.x, f.pos.z, seed);
  const agl = f.pos.y - ground;
  if (agl > 8) f.hasFlown = true;

  f.throttle = THREE.MathUtils.clamp(f.throttle + input.throttleDelta * dt * 0.55, 0, 1);
  if (f.fuel <= 0) f.throttle = 0;
  f.flaps = input.flaps;

  // Throttle chases its speed; drag and flaps pull it back.
  const targetSpeed = f.throttle * MAX_SPEED;
  const drag = f.flaps ? 14 : 7;
  f.speed += (targetSpeed - f.speed) * Math.min(1, dt * 0.55);
  f.speed -= drag * dt * (f.speed / MAX_SPEED);
  if (input.brake) f.speed = Math.max(0, f.speed - 26 * dt);
  f.speed = Math.max(0, f.speed);

  // Roll banks; banking turns the heading; no input eases wings level.
  f.roll += input.roll * 48 * dt;
  f.roll = THREE.MathUtils.clamp(f.roll, -62, 62);
  if (Math.abs(input.roll) < 0.05) f.roll *= Math.max(0, 1 - 1.2 * dt);
  f.heading += Math.tan(f.roll * DEG) * (f.speed / 24) * 34 * dt;
  f.heading = ((f.heading % 360) + 360) % 360;

  // Pitch steers the nose; below stall speed the wing quits and sinks —
  // but only once actually airborne: a plane sitting on its gear is not
  // stalled, however slow it is. Flaps down lowers the stall speed, so a
  // slow flaps-down approach stays flyable.
  const stallSpeed = f.flaps ? 14 : STALL_SPEED;
  f.stalled = f.speed < stallSpeed && agl > 3;
  f.pitch += input.pitch * 30 * dt;
  f.pitch = THREE.MathUtils.clamp(f.pitch, -28, 32);
  if (Math.abs(input.pitch) < 0.05 && !f.onGround) f.pitch *= Math.max(0, 1 - 0.5 * dt);
  if (f.stalled) f.pitch = Math.max(f.pitch - 26 * dt, -24);

  // Move along the nose; sink when slow, climb when fast and pitched up.
  const hRad = f.heading * DEG;
  const pRad = f.pitch * DEG;
  const forward = new THREE.Vector3(
    Math.sin(hRad) * Math.cos(pRad),
    Math.sin(pRad),
    -Math.cos(hRad) * Math.cos(pRad),
  );
  const liftFactor = THREE.MathUtils.clamp(f.speed / stallSpeed, 0, 1.6);
  const sink = f.stalled ? 9 : (1 - liftFactor) * 4.5;
  f.pos.addScaledVector(forward, f.speed * dt);
  f.pos.y += (f.speed * Math.sin(pRad) * liftFactor - sink) * dt * 0.55;
  f.verticalSpeed = (f.speed * Math.sin(pRad) * liftFactor - sink) * 0.55;

  // Fuel burns with throttle; the strip refuels a landed plane.
  if (!f.onGround || f.speed > 2) f.fuel = Math.max(0, f.fuel - (0.22 + f.throttle * 0.85) * dt);
  if (f.onGround && f.speed < 2 && onRunway(f, seed)) {
    f.fuel = Math.min(100, f.fuel + 12 * dt);
    f.damage = Math.max(0, f.damage - 6 * dt);
  }

  // Ground contact: a gentle touchdown on the strip is a landing,
  // anything else is a crash.
  const newAgl = f.pos.y - groundHeight(f.pos.x, f.pos.z, seed);
  const minAlt = 1.4;
  if (newAgl <= minAlt) {
    f.pos.y = groundHeight(f.pos.x, f.pos.z, seed) + minAlt;
    const vs = Math.abs(f.verticalSpeed);
    const strip = onRunway(f, seed);
    const gentle = vs < 4.5 && f.speed < 34 && f.gearDown && strip;
    if (f.onGround) {
      // Rolling along the ground: scrub speed, stay planted.
      f.speed = Math.max(0, f.speed - (input.brake ? 22 : 6) * dt);
      f.pitch *= Math.max(0, 1 - 4 * dt);
      f.roll *= Math.max(0, 1 - 4 * dt);
      f.verticalSpeed = 0;
    } else if (gentle) {
      f.onGround = true;
      f.landed = true;
      events.push('touchdown');
    } else if (vs > 7 || f.speed > 40) {
      // Too steep or too fast for the airframe: a crash, wherever it is.
      f.crashed = true;
      events.push('crash');
    } else {
      // Hard touchdown — on grass as well as on the strip: damage, and
      // stay on the ground unless fast enough to hop back into the air.
      f.damage += 12 + vs * 2;
      if (f.speed > 30) {
        f.pos.y += 2;
        f.verticalSpeed = 2;
      } else {
        f.onGround = true;
        f.verticalSpeed = 0;
      }
      events.push('hard-landing');
      if (f.damage >= 100) {
        f.crashed = true;
        events.push('crash');
      }
    }
  } else {
    f.onGround = false;
    f.landed = false;
  }
  return events;
}

export function onRunway(f, seed) {
  const dx = Math.abs(f.pos.x - RUNWAY.x);
  const dz = Math.abs(f.pos.z - RUNWAY.z);
  return dx < RUNWAY.width / 2 + 3 && dz < RUNWAY.length / 2 + 4;
}

// Sync the 3D model to the flight state; prop spins with throttle.
export function syncAircraft(model, f, dt, time) {
  model.group.position.copy(f.pos);
  model.group.rotation.set(
    f.pitch * DEG,
    -f.heading * DEG,
    -f.roll * DEG,
    'YXZ',
  );
  const spin = 4 + f.throttle * 42 + f.speed * 0.35;
  model.prop.rotation.z += spin * dt;
  void time;
}
