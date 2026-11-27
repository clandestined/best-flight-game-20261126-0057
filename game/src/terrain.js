// Meridian Valley: the island the Kestrel flies over.
// One height function drives both the rendered mesh and the flight model,
// so the ground you see is exactly the ground you can hit. A river valley
// runs north-south through the middle, a lake pools at its south end, pine
// forest climbs the slopes, and Meridian Field's grass strip sits on the
// flat bench beside the village of Tarnwick.
import * as THREE from 'three';
import { fbm, mulberry32 } from './rng.js';

export const WORLD_SIZE = 2600;
export const LAKE_LEVEL = 6;
export const RUNWAY = {
  // Flat bench on the valley's east side, pointing north-south.
  x: 330,
  z: 120,
  length: 340,
  width: 26,
  headingDeg: 0,
};

// The river valley curves gently: its centre line at a given z.
export function valleyCenterX(z) {
  return 120 * Math.sin(z / 520) - 60 * Math.sin(z / 190 + 1.3);
}

// Ground height in metres at world (x, z). Shared by mesh and physics.
export function groundHeight(x, z, seed) {
  const half = WORLD_SIZE / 2;
  const edge = Math.max(Math.abs(x), Math.abs(z)) / half; // 0 centre, 1 rim
  // Rolling hills, stronger toward the rim so peaks ring the valley.
  let h = 34 + fbm(x / 420 + 9, z / 420 + 4, seed) * (26 + 62 * edge * edge);
  h += Math.max(0, edge - 0.62) * 260; // rim mountains
  // Carve the river valley down toward the lake.
  const dx = x - valleyCenterX(z);
  const carve = Math.exp(-(dx * dx) / (2 * 190 * 190));
  h = h * (1 - carve) + 10 * carve;
  // The lake basin at the valley's south end.
  const lakeDx = x - valleyCenterX(820);
  const lakeDz = z - 820;
  const lakeD = Math.sqrt(lakeDx * lakeDx + lakeDz * lakeDz);
  if (lakeD < 260) {
    const t = lakeD / 260;
    h = 2 + (h - 2) * t * t;
  }
  // Flatten the bench Meridian Field sits on.
  const rx = x - RUNWAY.x;
  const rz = z - RUNWAY.z;
  const rD = Math.sqrt(rx * rx + rz * rz);
  if (rD < 260) {
    const t = Math.min(1, rD / 260);
    h = 14 + (h - 14) * t * t;
  }
  return Math.max(h, 1.5);
}

function colorForHeight(h, rng) {
  const c = new THREE.Color();
  if (h < LAKE_LEVEL + 1.5) {
    c.setHex(0xc2b280); // sandy shore
  } else if (h < 26) {
    c.setHex(0x6fae4e); // valley grass
  } else if (h < 62) {
    c.setHex(0x4e8f3e); // forested slope green
  } else if (h < 105) {
    c.setHex(0x7a7d6a); // rock
  } else {
    c.setHex(0xe8e4da); // snow on the high rim
  }
  // Slight per-vertex variation so the ground is not flat colour.
  const v = 0.94 + rng() * 0.12;
  c.multiplyScalar(v);
  return c;
}

export function createTerrain(scene, seed) {
  const rng = mulberry32(seed + 5);
  const group = new THREE.Group();
  const segments = 150;
  const geo = new THREE.PlaneGeometry(WORLD_SIZE, WORLD_SIZE, segments, segments);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const h = groundHeight(x, z, seed);
    pos.setY(i, h);
    const c = colorForHeight(h, rng);
    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  const ground = new THREE.Mesh(
    geo,
    new THREE.MeshLambertMaterial({ vertexColors: true }),
  );
  ground.receiveShadow = true;
  group.add(ground);

  // The lake: a still blue disc sitting in the basin.
  const lake = new THREE.Mesh(
    new THREE.CircleGeometry(250, 40),
    new THREE.MeshLambertMaterial({ color: 0x2e6f9e, transparent: true, opacity: 0.94 }),
  );
  lake.rotation.x = -Math.PI / 2;
  lake.position.set(valleyCenterX(820), LAKE_LEVEL, 820);
  group.add(lake);

  // Meridian Field runway: dark strip, white centreline dashes and
  // threshold bars, sitting on the flattened bench.
  const stripY = groundHeight(RUNWAY.x, RUNWAY.z, seed) + 0.4;
  const strip = new THREE.Mesh(
    new THREE.PlaneGeometry(RUNWAY.width, RUNWAY.length),
    new THREE.MeshLambertMaterial({ color: 0x3c3f45 }),
  );
  strip.rotation.x = -Math.PI / 2;
  strip.position.set(RUNWAY.x, stripY, RUNWAY.z);
  strip.receiveShadow = true;
  group.add(strip);
  const dashMat = new THREE.MeshBasicMaterial({ color: 0xf2f2e8 });
  for (let d = -RUNWAY.length / 2 + 24; d < RUNWAY.length / 2 - 10; d += 32) {
    const dash = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 14), dashMat);
    dash.rotation.x = -Math.PI / 2;
    dash.position.set(RUNWAY.x, stripY + 0.05, RUNWAY.z + d);
    group.add(dash);
  }
  for (const end of [-1, 1]) {
    for (let b = -2; b <= 2; b++) {
      const bar = new THREE.Mesh(new THREE.PlaneGeometry(3, 12), dashMat);
      bar.rotation.x = -Math.PI / 2;
      bar.position.set(RUNWAY.x + b * 4.4, stripY + 0.05, RUNWAY.z + end * (RUNWAY.length / 2 - 14));
      group.add(bar);
    }
  }

  // Windsock beside the strip, leaning with the wind.
  const sockPole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.18, 0.22, 9, 8),
    new THREE.MeshLambertMaterial({ color: 0xd8d8d8 }),
  );
  sockPole.position.set(RUNWAY.x - 22, stripY + 4.5, RUNWAY.z - 120);
  group.add(sockPole);
  const sock = new THREE.Mesh(
    new THREE.ConeGeometry(1.1, 5.5, 10, 1, true),
    new THREE.MeshLambertMaterial({ color: 0xff7a2a, side: THREE.DoubleSide }),
  );
  sock.rotation.z = Math.PI / 2 - 0.35;
  sock.position.set(RUNWAY.x - 19.4, stripY + 8.4, RUNWAY.z - 120);
  group.add(sock);

  // Pine forest: instanced trunks and cones, kept off the strip, the lake
  // and the ring course down the valley centre.
  const treeSpots = [];
  let guard = 0;
  while (treeSpots.length < 650 && guard++ < 9000) {
    const x = (rng() - 0.5) * (WORLD_SIZE - 120);
    const z = (rng() - 0.5) * (WORLD_SIZE - 120);
    const h = groundHeight(x, z, seed);
    if (h < LAKE_LEVEL + 2 || h > 78) continue;
    if (Math.abs(x - RUNWAY.x) < 60 && Math.abs(z - RUNWAY.z) < 230) continue;
    if (Math.abs(x - valleyCenterX(z)) < 70 && z > -200 && z < 900) continue; // ring course
    treeSpots.push({ x, z, h, s: 0.8 + rng() * 0.9 });
  }
  const trunkGeo = new THREE.CylinderGeometry(0.35, 0.5, 4, 6);
  const trunkMat = new THREE.MeshLambertMaterial({ color: 0x5a3d28 });
  const coneGeo = new THREE.ConeGeometry(2.6, 9, 7);
  const coneMat = new THREE.MeshLambertMaterial({ color: 0x3a7d33 });
  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treeSpots.length);
  const cones = new THREE.InstancedMesh(coneGeo, coneMat, treeSpots.length);
  const m = new THREE.Matrix4();
  treeSpots.forEach((t, i) => {
    m.makeScale(t.s, t.s, t.s);
    m.setPosition(t.x, t.h + 2 * t.s, t.z);
    trunks.setMatrixAt(i, m);
    m.makeScale(t.s, t.s, t.s);
    m.setPosition(t.x, t.h + (4 + 4.5) * t.s, t.z);
    cones.setMatrixAt(i, m);
  });
  trunks.castShadow = true;
  cones.castShadow = true;
  group.add(trunks);
  group.add(cones);

  // Tarnwick village: a dozen cottages with pitched roofs near the strip.
  const houseMat = new THREE.MeshLambertMaterial({ color: 0xe8dcc0 });
  const roofMat = new THREE.MeshLambertMaterial({ color: 0xa34d2d });
  const wallGeo = new THREE.BoxGeometry(7, 4.5, 6);
  const roofGeo = new THREE.ConeGeometry(5.4, 2.6, 4);
  for (let i = 0; i < 12; i++) {
    const hx = RUNWAY.x + 55 + rng() * 130;
    const hz = RUNWAY.z - 190 + rng() * 260;
    const hy = groundHeight(hx, hz, seed);
    const wall = new THREE.Mesh(wallGeo, houseMat);
    wall.position.set(hx, hy + 2.25, hz);
    wall.rotation.y = rng() * Math.PI;
    wall.castShadow = true;
    const roof = new THREE.Mesh(roofGeo, roofMat);
    roof.position.set(hx, hy + 5.6, hz);
    roof.rotation.y = wall.rotation.y + Math.PI / 4;
    roof.scale.set(1, 1, 0.85);
    group.add(wall);
    group.add(roof);
  }

  // Five wind turbines on the western ridge, blades turning in the wind.
  const turbines = [];
  const towerMat = new THREE.MeshLambertMaterial({ color: 0xe8e8e8 });
  const bladeMat = new THREE.MeshLambertMaterial({ color: 0xf4f4f4 });
  for (let i = 0; i < 5; i++) {
    const tx = -560 - i * 90 + rng() * 40;
    const tz = -420 + i * 170;
    const ty = groundHeight(tx, tz, seed);
    const tower = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 2.2, 42, 8), towerMat);
    tower.position.set(tx, ty + 21, tz);
    tower.castShadow = true;
    const hub = new THREE.Group();
    hub.position.set(tx, ty + 42, tz + 1.5);
    for (let b = 0; b < 3; b++) {
      const blade = new THREE.Mesh(new THREE.BoxGeometry(1.1, 17, 0.4), bladeMat);
      blade.position.y = 8.5;
      const holder = new THREE.Group();
      holder.rotation.z = (b / 3) * Math.PI * 2;
      holder.add(blade);
      hub.add(holder);
    }
    group.add(tower);
    group.add(hub);
    turbines.push(hub);
  }

  scene.add(group);
  return {
    update(dt) {
      for (const hub of turbines) hub.rotation.z += dt * 0.9;
      sock.rotation.z = Math.PI / 2 - 0.35 + Math.sin(performance.now() / 900) * 0.06;
    },
  };
}
