// Sky, sun and drifting clouds over Meridian Valley.
// One gradient dome, one low sun, and soft billboard-free cloud puffs made
// from flattened spheres, all in the same warm late-afternoon palette as
// the terrain below so the whole scene reads as one place.
import * as THREE from 'three';
import { mulberry32 } from './rng.js';

const SKY_TOP = 0x2f6fb2;
const SKY_HORIZON = 0xf6c98a;
const SUN_COLOR = 0xffe3a1;

export function createSky(scene, seed) {
  // Gradient dome: a big sphere whose shader blends horizon amber into
  // midday blue by height, drawn on the inside of the sphere.
  const domeGeo = new THREE.SphereGeometry(4200, 24, 16);
  const domeMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      top: { value: new THREE.Color(SKY_TOP) },
      horizon: { value: new THREE.Color(SKY_HORIZON) },
    },
    vertexShader: `
      varying vec3 vPos;
      void main() {
        vPos = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      uniform vec3 top;
      uniform vec3 horizon;
      varying vec3 vPos;
      void main() {
        float h = clamp(normalize(vPos).y * 1.6 + 0.12, 0.0, 1.0);
        vec3 col = mix(horizon, top, pow(h, 0.75));
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
  const dome = new THREE.Mesh(domeGeo, domeMat);
  scene.add(dome);

  // Low sun: a warm disc plus a soft halo sprite, parked west-southwest.
  const sunDir = new THREE.Vector3(-0.55, 0.34, -0.76).normalize();
  const sun = new THREE.Mesh(
    new THREE.CircleGeometry(150, 32),
    new THREE.MeshBasicMaterial({ color: SUN_COLOR, fog: false }),
  );
  sun.position.copy(sunDir).multiplyScalar(3900);
  sun.lookAt(0, 0, 0);
  scene.add(sun);

  const haloCanvas = document.createElement('canvas');
  haloCanvas.width = 128;
  haloCanvas.height = 128;
  const hctx = haloCanvas.getContext('2d');
  const grad = hctx.createRadialGradient(64, 64, 4, 64, 64, 64);
  grad.addColorStop(0, 'rgba(255, 227, 161, 0.85)');
  grad.addColorStop(0.4, 'rgba(255, 200, 120, 0.28)');
  grad.addColorStop(1, 'rgba(255, 200, 120, 0)');
  hctx.fillStyle = grad;
  hctx.fillRect(0, 0, 128, 128);
  const halo = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: new THREE.CanvasTexture(haloCanvas),
      transparent: true,
      depthWrite: false,
      fog: false,
    }),
  );
  halo.position.copy(sunDir).multiplyScalar(3850);
  halo.scale.set(1100, 1100, 1);
  scene.add(halo);

  // Clouds: puffs of flattened spheres, drifting slowly eastward.
  // Unlit material: seen from below against a bright sky, lit spheres go
  // grey, so the puffs are painted bright and let the fog soften them.
  const rng = mulberry32(seed + 77);
  const cloudMat = new THREE.MeshBasicMaterial({
    color: 0xfff8f0,
    transparent: true,
    opacity: 0.85,
  });
  const puffGeo = new THREE.SphereGeometry(1, 12, 8);
  const clouds = new THREE.Group();
  for (let i = 0; i < 16; i++) {
    const puff = new THREE.Group();
    const count = 3 + Math.floor(rng() * 3);
    for (let p = 0; p < count; p++) {
      const ball = new THREE.Mesh(puffGeo, cloudMat);
      ball.position.set((rng() - 0.5) * 90, (rng() - 0.5) * 10, (rng() - 0.5) * 34);
      ball.scale.set(28 + rng() * 30, 9 + rng() * 7, 18 + rng() * 14);
      puff.add(ball);
    }
    puff.position.set((rng() - 0.5) * 3600, 300 + rng() * 160, (rng() - 0.5) * 3600);
    puff.userData.drift = 1.5 + rng() * 2.5;
    clouds.add(puff);
  }
  scene.add(clouds);

  return {
    sunDirection: sunDir,
    update(dt) {
      for (const puff of clouds.children) {
        puff.position.x += puff.userData.drift * dt;
        if (puff.position.x > 2000) puff.position.x = -2000;
      }
    },
  };
}
