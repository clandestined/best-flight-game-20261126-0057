// Rings and missions: what the pilot is actually trying to do.
// Three missions share one valley and one Kestrel:
//   RING RUN    — thread 8 glowing rings down the valley against the clock.
//   SUPPLY DROP — drop crates on three marked zones from low and slow.
//   LANDING     — bring her home: touch down gentle, slow and on the strip.
// The next objective always wears a light column and a HUD arrow, so the
// pilot is never hunting blind.
import * as THREE from 'three';
import { groundHeight, RUNWAY, valleyCenterX } from './terrain.js';
import { onRunway } from './aircraft.js';
import { mulberry32 } from './rng.js';

export const MISSIONS = [
  { id: 'rings', name: 'RING RUN', blurb: 'Thread all 8 rings down the valley before the fuel runs dry.' },
  { id: 'drops', name: 'SUPPLY DROP', blurb: 'Drop a crate on each marked zone — low, slow and on target.' },
  { id: 'landing', name: 'LANDING', blurb: 'Fly the pattern and set her down gentle on Meridian Field.' },
];

// Ring course: eight gates following the valley south from Meridian Field,
// so a pilot taking off down the strip meets them in order.
function ringCourse(seed) {
  const rng = mulberry32(seed + 31);
  const course = [];
  const stops = [
    { z: 300, agl: 55 }, { z: 440, agl: 70 }, { z: 580, agl: 60 },
    { z: 720, agl: 75 }, { z: 860, agl: 55 }, { z: 1000, agl: 90 },
    { z: 1120, agl: 60 }, { z: 1220, agl: 70 },
  ];
  for (const s of stops) {
    const x = valleyCenterX(s.z) + (rng() - 0.5) * 50;
    const y = groundHeight(x, s.z, seed) + s.agl;
    course.push(new THREE.Vector3(x, y, s.z));
  }
  return course;
}

function dropZones(seed) {
  const rng = mulberry32(seed + 47);
  const spots = [
    { x: valleyCenterX(240) - 200, z: 240, name: 'Tarnwick Farm' },
    { x: valleyCenterX(640) + 130, z: 640, name: 'Lakeside Hut' },
    { x: valleyCenterX(1000) - 110, z: 1000, name: 'South Meadow' },
  ];
  return spots.map((s) => ({
    ...s,
    x: s.x + (rng() - 0.5) * 30,
    y: groundHeight(s.x, s.z, seed),
  }));
}

export function createMissions(scene, seed) {
  const course = ringCourse(seed);
  const zones = dropZones(seed);
  const group = new THREE.Group();

  // Rings: glowing tori with a lit inner edge, plus a vertical light
  // column on the next ring so it reads from half a valley away.
  const ringMat = new THREE.MeshBasicMaterial({ color: 0xffb020, transparent: true, opacity: 0.95 });
  const ringDoneMat = new THREE.MeshBasicMaterial({ color: 0x39d353, transparent: true, opacity: 0.85 });
  const ringGeo = new THREE.TorusGeometry(15, 1.1, 10, 40);
  const rings = course.map((center, i) => {
    const ring = new THREE.Mesh(ringGeo, ringMat.clone());
    ring.position.copy(center);
    // Face along the course: toward the next ring, or north for the last.
    const next = course[Math.min(i + 1, course.length - 1)];
    ring.lookAt(next.x, next.y, next.z);
    const label = makeLabel(`R${i + 1}`, '#ffb020');
    label.position.copy(center).y += 21;
    group.add(ring);
    group.add(label);
    return { mesh: ring, center, passed: false, label };
  });
  const beaconMat = new THREE.MeshBasicMaterial({
    color: 0xffb020, transparent: true, opacity: 0.16,
    blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
  });
  const beacon = new THREE.Mesh(new THREE.CylinderGeometry(9, 9, 260, 12, 1, true), beaconMat);
  group.add(beacon);

  // Drop zones: painted circles on the ground with a centre cross.
  const zoneMeshes = zones.map((zone) => {
    const disc = new THREE.Mesh(
      new THREE.CircleGeometry(16, 28),
      new THREE.MeshBasicMaterial({ color: 0x35c4ff, transparent: true, opacity: 0.55 }),
    );
    disc.rotation.x = -Math.PI / 2;
    disc.position.set(zone.x, zone.y + 0.6, zone.z);
    const label = makeLabel(zone.name, '#35c4ff');
    label.position.set(zone.x, zone.y + 26, zone.z);
    group.add(disc);
    group.add(label);
    return { ...zone, mesh: disc, done: false, label };
  });

  // Dropped crates: small wooden boxes that fall with gravity and stick.
  // A crate keeps the plane's forward speed when it leaves, so the pilot
  // leads the target a little — dropping it dead over the zone overshoots.
  const crateGeo = new THREE.BoxGeometry(2.2, 2.2, 2.2);
  const crateMat = new THREE.MeshLambertMaterial({ color: 0x9a6b35 });
  const crates = [];
  function dropCrate(pos, vel) {
    const crate = new THREE.Mesh(crateGeo, crateMat);
    crate.position.copy(pos);
    crate.castShadow = true;
    group.add(crate);
    crates.push({ mesh: crate, vy: 0, vx: vel.x, vz: vel.z, landed: false });
  }

  scene.add(group);

  const state = {
    mission: MISSIONS[0],
    rings,
    zones: zoneMeshes,
    crates,
    ringIndex: 0,
    score: 0,
    startTime: 0,
    elapsed: 0,
    finished: false,
    finishText: '',
    message: '',
    messageUntil: 0,
  };

  function reset(missionId, now) {
    const mission = MISSIONS.find((m) => m.id === missionId) || MISSIONS[0];
    state.mission = mission;
    state.ringIndex = 0;
    state.score = 0;
    state.elapsed = 0;
    state.startTime = now;
    state.finished = false;
    state.finishText = '';
    for (const r of rings) {
      r.passed = false;
      r.mesh.material.color.setHex(0xffb020);
    }
    for (const z of zoneMeshes) {
      z.done = false;
      z.mesh.material.color.setHex(0x35c4ff);
    }
    for (const c of crates) group.remove(c.mesh);
    crates.length = 0;
    state.message = mission.blurb;
    state.messageUntil = now + 5;
  }

  // Next objective the HUD arrow and beacon should point at.
  function nextTarget() {
    if (state.mission.id === 'rings') {
      return state.ringIndex < rings.length ? rings[state.ringIndex].center : null;
    }
    if (state.mission.id === 'drops') {
      const z = zoneMeshes.find((zz) => !zz.done);
      return z ? new THREE.Vector3(z.x, z.y + 20, z.z) : null;
    }
    return new THREE.Vector3(RUNWAY.x, groundHeight(RUNWAY.x, RUNWAY.z, seed) + 8, RUNWAY.z);
  }

  // Per-frame mission logic. Returns events: 'ring', 'drop', 'landed',
  // 'finished'. pos/prevPos are the plane's current and last positions.
  function update(f, prevPos, dt, now, seed, actions) {
    const events = [];
    state.elapsed = now - state.startTime;
    if (state.finished) return events;
    const m = state.mission;

    if (m.id === 'rings' && state.ringIndex < rings.length) {
      const ring = rings[state.ringIndex];
      // Crossed the ring's plane this step, inside its radius?
      const toRing = new THREE.Vector3().subVectors(ring.center, prevPos);
      // Course direction through this ring: toward the next one, or from
      // the previous one for the last ring (it has no next).
      const axisFrom = state.ringIndex < rings.length - 1
        ? ring.center
        : rings[state.ringIndex - 1].center;
      const axisTo = state.ringIndex < rings.length - 1
        ? rings[state.ringIndex + 1].center
        : ring.center;
      const axis = new THREE.Vector3().subVectors(axisTo, axisFrom).normalize();
      if (toRing.dot(axis) > 0 && new THREE.Vector3().subVectors(ring.center, f.pos).dot(axis) <= 0) {
        const off = new THREE.Vector3().subVectors(f.pos, ring.center);
        off.addScaledVector(axis, -off.dot(axis));
        if (off.length() < 15) {
          ring.passed = true;
          ring.mesh.material.color.setHex(0x39d353);
          state.ringIndex++;
          state.score += 500;
          state.message = `RING ${state.ringIndex} OF ${rings.length} — +500`;
          state.messageUntil = now + 2.5;
          events.push('ring');
          if (state.ringIndex >= rings.length) {
            state.finished = true;
            const bonus = Math.max(0, Math.round(3000 - state.elapsed * 8));
            state.score += bonus;
            state.finishText = `RING RUN COMPLETE — ${state.score} PTS (TIME BONUS +${bonus})`;
            events.push('finished');
          }
        }
      }
    }

    if (m.id === 'drops') {
      if (actions.drop) {
        const agl = f.pos.y - groundHeight(f.pos.x, f.pos.z, seed);
        if (agl < 150) {
          const hRad = (f.heading * Math.PI) / 180;
          const pRad = (f.pitch * Math.PI) / 180;
          const vel = new THREE.Vector3(
            Math.sin(hRad) * Math.cos(pRad),
            Math.sin(pRad),
            -Math.cos(hRad) * Math.cos(pRad),
          ).multiplyScalar(f.speed);
          dropCrate(f.pos.clone(), vel);
          state.message = 'CRATE AWAY';
          state.messageUntil = now + 1.5;
        } else {
          state.message = 'TOO HIGH TO DROP — GET BELOW 150 M';
          state.messageUntil = now + 2;
        }
      }
      for (const c of crates) {
        if (c.landed) continue;
        c.vy -= 22 * dt;
        c.mesh.position.x += c.vx * dt;
        c.mesh.position.z += c.vz * dt;
        c.mesh.position.y += c.vy * dt;
        c.mesh.rotation.x += dt * 1.2;
        const g = groundHeight(c.mesh.position.x, c.mesh.position.z, seed);
        if (c.mesh.position.y <= g + 1.1) {
          c.mesh.position.y = g + 1.1;
          c.landed = true;
          const zone = zoneMeshes.find((zz) => !zz.done);
          if (zone) {
            const d = Math.hypot(c.mesh.position.x - zone.x, c.mesh.position.z - zone.z);
            if (d < 16) {
              zone.done = true;
              zone.mesh.material.color.setHex(0x39d353);
              const pts = Math.max(100, Math.round(800 - d * 30));
              state.score += pts;
              state.message = `${zone.name} SUPPLIED — +${pts}`;
              state.messageUntil = now + 2.5;
              events.push('drop');
              if (zoneMeshes.every((zz) => zz.done)) {
                state.finished = true;
                state.finishText = `ALL ZONES SUPPLIED — ${state.score} PTS`;
                events.push('finished');
              }
            }
          }
        }
      }
    }

    // A landing only counts after the plane has actually flown, and on
    // the strip: sitting on the grass at mission start is a takeoff
    // position, not a landing, and neither is a field landing.
    if (m.id === 'landing' && f.landed && f.hasFlown && onRunway(f, seed) && !state.finished) {
      const vs = Math.abs(f.verticalSpeed);
      const center = Math.abs(f.pos.x - RUNWAY.x);
      const pts = Math.max(200, Math.round(1500 - vs * 180 - center * 12 - f.speed * 4));
      state.score += pts;
      state.finished = true;
      state.finishText = `LANDED — ${pts} PTS (SINK ${vs.toFixed(1)} M/S, ${center.toFixed(0)} M OFF CENTRELINE)`;
      events.push('landed');
      events.push('finished');
    }
    return events;
  }

  function updateVisuals(time, cameraPos) {
    // Beacon sits on the next objective; rings pulse gently.
    const target = nextTarget();
    if (target && !state.finished) {
      beacon.visible = true;
      beacon.position.set(target.x, target.y + 130, target.z);
      beacon.material.opacity = 0.12 + 0.06 * Math.sin(time * 2.2);
    } else {
      beacon.visible = false;
    }
    rings.forEach((r, i) => {
      if (!r.passed) {
        const s = 1 + 0.04 * Math.sin(time * 3 + i);
        r.mesh.scale.set(s, s, 1);
      }
      // Far ring numbers fade out so the course reads instead of a
      // cluster of labels; the next ring's number stays bright.
      if (cameraPos) {
        const d = cameraPos.distanceTo(r.center);
        r.label.material.opacity = THREE.MathUtils.clamp(1.3 - d / 420, 0, 1);
      }
    });
    zoneMeshes.forEach((z) => {
      if (cameraPos) {
        const d = cameraPos.distanceTo(new THREE.Vector3(z.x, z.y, z.z));
        z.label.material.opacity = THREE.MathUtils.clamp(1.3 - d / 420, 0, 1);
      }
    });
  }

  return { state, reset, nextTarget, update, updateVisuals, rings, zones: zoneMeshes };
}

// Small floating text sprite: ring numbers and zone names.
function makeLabel(text, color) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 80;
  const ctx = canvas.getContext('2d');
  ctx.font = 'bold 44px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 8;
  ctx.strokeStyle = 'rgba(0,0,0,0.65)';
  ctx.strokeText(text, 128, 40);
  ctx.fillStyle = color;
  ctx.fillText(text, 128, 40);
  const tex = new THREE.CanvasTexture(canvas);
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
  sprite.scale.set(36, 11, 1);
  return sprite;
}
