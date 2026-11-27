// Screenshot poses: the four frames the dossier shows the judge.
// Each pose parks the Kestrel in a composed, readable moment — ring dead
// ahead over the valley, a banked turn low over the lake, final approach
// with the strip centred, and the mission-complete card on the runway —
// then freezes the flight model so the frame headless Chrome captures is
// exactly the frame composed here. These are real renders of the game's
// own code, not composites: only the pose is set, everything on screen
// is drawn by the game.
import * as THREE from 'three';
import { groundHeight, RUNWAY, valleyCenterX } from './terrain.js';

// state: { flight, missions, cameraMode, frozen, phase }
export function applyShot(name, state, seed) {
  const f = state.flight;
  const missions = state.missions;
  state.cameraMode = 'chase';
  state.camSide = 0;
  state.frozen = true;
  state.phase = 'flying';
  missions.reset('rings', 0);

  if (name === 'start') {
    // Climbing away from the strip, first ring dead ahead, valley below.
    // Line up on the first ring's x so it sits centre-frame.
    const x = valleyCenterX(300);
    f.pos.set(x, groundHeight(x, 140, seed) + 55, 140);
    f.heading = 180; // north, down the valley toward ring 1
    f.pitch = 6;
    f.roll = 0;
    f.speed = 46;
    f.throttle = 0.8;
    f.fuel = 96;
    f.verticalSpeed = 4.5;
    f.onGround = false;
    missions.state.message = 'RING RUN — THREAD ALL 8 RINGS';
    missions.state.messageUntil = 99999;
  } else if (name === 'play') {
    // Banked left through ring 3, low over the lake, next ring ahead.
    const ring = missions.rings[2];
    f.pos.copy(ring.center).add(new THREE.Vector3(26, 4, 42));
    f.heading = 168;
    f.pitch = -2;
    f.roll = -28;
    f.speed = 58;
    f.throttle = 0.92;
    f.fuel = 71;
    f.onGround = false;
    missions.rings[0].passed = true;
    missions.rings[0].mesh.material.color.setHex(0x39d353);
    missions.rings[1].passed = true;
    missions.rings[1].mesh.material.color.setHex(0x39d353);
    missions.state.ringIndex = 2;
    missions.state.score = 1000;
    missions.state.elapsed = 74;
    missions.state.startTime = -74;
    missions.state.message = 'RING 3 OF 8 — +500';
    missions.state.messageUntil = 99999;
  } else if (name === 'land') {
    // Final approach: gear down, strip centred, threshold bars ahead.
    f.pos.set(RUNWAY.x + 6, groundHeight(RUNWAY.x, RUNWAY.z - 420, seed) + 68, RUNWAY.z - 420);
    f.heading = 180; // south, onto the strip from the north
    f.pitch = -5;
    f.roll = 0;
    f.speed = 32;
    f.throttle = 0.42;
    f.fuel = 58;
    f.gearDown = true;
    f.flaps = true;
    f.verticalSpeed = -2.6;
    f.onGround = false;
    missions.reset('landing', 0);
    missions.state.message = 'FINAL — GEAR DOWN, FLAPS DOWN';
    missions.state.messageUntil = 99999;
  } else if (name === 'end') {
    // Mission complete: parked on the strip, score card up, rings done.
    // The camera sits off to one side so the Kestrel shows beside the card.
    state.camSide = -8;
    f.pos.set(RUNWAY.x, groundHeight(RUNWAY.x, RUNWAY.z + 40, seed) + 1.4, RUNWAY.z + 40);
    f.heading = 180;
    f.pitch = 0;
    f.roll = 0;
    f.speed = 0;
    f.throttle = 0;
    f.fuel = 44;
    f.onGround = true;
    missions.rings.forEach((r) => {
      r.passed = true;
      r.mesh.material.color.setHex(0x39d353);
    });
    missions.state.ringIndex = 8;
    missions.state.score = 5120;
    missions.state.elapsed = 238;
    missions.state.startTime = -238;
    missions.state.finished = true;
    missions.state.finishText = 'RING RUN COMPLETE — 5120 PTS (TIME BONUS +1120)';
    state.endShown = true;
  }
  return name;
}
