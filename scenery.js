import * as T from './vendor/three/three.js';
import { elevationRings } from './data/horizon.js';

export function randomStream(seed) {
  return () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
}

// Bake clouds once, rather than sampling several octaves per screen pixel every frame.
function skyMap() {
  const canvas = document.createElement('canvas');
  canvas.width = 1536;
  canvas.height = 384;
  const ctx = canvas.getContext('2d'),
    im = ctx.createImageData(canvas.width, canvas.height);
  const rng = randomStream(627313),
    noise = Array.from({ length: 16384 }, rng);
  function value(x, y) {
    const i = Math.floor(x),
      j = Math.floor(y),
      fx = x - i,
      fy = y - j;
    const u = fx * fx * (3 - 2 * fx),
      v = fy * fy * (3 - 2 * fy);
    const a = noise[(i & 127) + 128 * (j & 127)],
      b = noise[((i + 1) & 127) + 128 * (j & 127)];
    const c = noise[(i & 127) + 128 * ((j + 1) & 127)],
      d = noise[((i + 1) & 127) + 128 * ((j + 1) & 127)];
    return (a + (b - a) * u) * (1 - v) + (c + (d - c) * u) * v;
  }
  for (let y = 0; y < canvas.height; y++) {
    const alt = (0.92 - y / canvas.height) * 1.16;
    const t = Math.min(1, Math.max(0, Math.pow(Math.max(0, alt), 0.6)));
    const radius = 2.4 / Math.max(0.031, alt);
    for (let x = 0; x < canvas.width; x++) {
      const a = (x / canvas.width) * 2 * Math.PI,
        u = radius * Math.cos(a) + 42,
        v = radius * Math.sin(a) + 61;
      const n =
        0.5 * value(u, v) +
        0.26 * value(u * 2, v * 2) +
        0.14 * value(4 * u, 4 * v) +
        0.07 * value(8 * u, 8 * v) +
        0.03 * value(16 * u, 16 * v);
      let mix = Math.max(0, Math.min(1, (n - 0.515) * 6.5));
      mix = mix * mix * (3 - 2 * mix) * Math.min(1, Math.max(0, alt * 6)) * 0.86;
      const haze = Math.pow(Math.max(0, 1 - alt * 7), 2) * 0.15;
      const cloud = Math.min(1, Math.max(0, (n - 0.48) * 2.5)),
        idx = 4 * (x + y * canvas.width);
      const rgb = [180 - 93 * t + 16 * haze, 211 - 52 * t, 224 - 23 * t];
      for (let k = 0; k < 3; k++)
        im.data[idx + k] = rgb[k] * (1 - mix) + (224 + cloud * 29 + (k === 2 ? 3 : 0)) * mix;
      im.data[idx + 3] = 255;
    }
  }
  ctx.putImageData(im, 0, 0);
  const tex = new T.CanvasTexture(canvas);
  tex.colorSpace = T.SRGBColorSpace;
  tex.wrapS = T.RepeatWrapping;
  return tex;
}

export function addSky(scene) {
  const dome = new T.Group(),
    positions = [],
    uvs = [],
    index = [];
  // view-altitude to cylindrical height: use true angles around the useful (horizon) field.
  for (let j = 0; j <= 32; j++)
    for (let i = 0; i <= 128; i++) {
      const u = i / 128,
        v = j / 32,
        a = u * Math.PI * 2,
        alt = (v - 0.08) * 1.16;
      positions.push(1950 * Math.cos(a), 1950 * Math.tan(alt), 1950 * Math.sin(a));
      uvs.push(u, v);
      if (j && i) {
        const p = j * 129 + i;
        index.push(p - 130, p - 1, p, p - 130, p, p - 129);
      }
    }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2));
  g.setIndex(index);
  const sky = new T.Mesh(
    g,
    new T.MeshBasicMaterial({ map: skyMap(), side: T.DoubleSide, fog: false, depthWrite: false })
  );
  sky.renderOrder = -10;
  dome.add(sky);
  // Project the GSI terrain into a distant shell. Elevation angles, depth ordering and slope lighting
  // come from the real terrain; the near edge remains outside the finite practice ground.
  const terrain = [],
    colors = [],
    triangles = [];
  const nearForest = new T.Color('#608179'),
    distantForest = new T.Color('#a7bbc1');
  for (let j = 0; j < elevationRings.length; j++) {
    const heights = elevationRings[j],
      range = 900 + j * 450,
      radius = 930 + range * 0.034;
    for (let i = 0; i < heights.length; i++) {
      const a = (i * Math.PI * 2) / heights.length,
        elevation = heights[i];
      terrain.push(radius * Math.cos(a), ((elevation - 12) * radius) / range, radius * Math.sin(a));
      const next = elevationRings[Math.min(j + 1, elevationRings.length - 1)];
      const prev = elevationRings[Math.max(0, j - 1)];
      const slopeR = (next[i] - prev[i]) / 900;
      const slopeA = (heights[(i + 1) % 240] - heights[(i + 239) % 240]) / ((range * 4 * Math.PI) / 240);
      const slope = slopeR * (Math.cos(a) - Math.sin(a)) - slopeA * (Math.sin(a) + Math.cos(a));
      const tone = nearForest.clone().lerp(distantForest, Math.min(0.9, 0.08 + range / 27000));
      tone.multiplyScalar(0.96 + Math.min(0.23, Math.max(-0.21, slope * 0.75)));
      colors.push(tone.r, tone.g, tone.b);
      if (j > 0) {
        const p = j * 240 + i,
          q = j * 240 + ((i + 1) % 240);
        triangles.push(p - 240, q - 240, q, p - 240, q, p);
      }
    }
  }
  const ground = new T.BufferGeometry();
  ground.setAttribute('position', new T.Float32BufferAttribute(terrain, 3));
  ground.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  ground.setIndex(triangles);
  dome.add(
    new T.Mesh(ground, new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide, fog: false }))
  );
  scene.add(dome);
  return dome;
}

export function groundTexture(grass) {
  const rng = randomStream(grass ? 239 : 6363),
    c = document.createElement('canvas');
  c.width = c.height = 256;
  const ctx = c.getContext('2d'),
    im = ctx.createImageData(256, 256);
  for (let i = 0; i < im.data.length; i += 4) {
    const x = (i / 4) % 256,
      y = Math.floor(i / 1024);
    const swath = grass
      ? 3 * Math.cos(x * 0.02454) + 4 * Math.sin(y * 0.07363 + x * 0.04909)
      : 1.8 * Math.sin(y * 0.02454 + x * 0.04909);
    const v = (rng() - 0.5) * (grass ? 32 : 20) + swath;
    const base = grass ? [137, 148, 90] : [100, 105, 105];
    for (let k = 0; k < 3; k++) im.data[i + k] = base[k] + v;
    im.data[i + 3] = 255;
  }
  ctx.putImageData(im, 0, 0);
  const tex = new T.CanvasTexture(c);
  tex.colorSpace = T.SRGBColorSpace;
  tex.wrapS = tex.wrapT = T.RepeatWrapping;
  tex.anisotropy = 4;
  return tex;
}
