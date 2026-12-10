import * as T from './vendor/three/three.js';
import { createVehicle } from './vehicle.js';
import { addSky } from './scenery.js';
import { buildWorld, bridgeProfile } from './world.js';
import { createCockpit } from './cockpit.js';

export function createScene(canvas, grounds) {
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.45));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;

  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(59, 1, 0.09, 3400);
  scene.background = new T.Color('#9fc6dc');
  scene.fog = new T.FogExp2('#b1c7c8', 0.00165);
  scene.add(new T.HemisphereLight('#edf6ff', '#b0ad93', 1.94));
  const s = grounds.scale,
    sun = new T.DirectionalLight('#fff3d8', 1.64);
  sun.position.set(750 * s + 140, 260, 690 * s - 83);
  sun.target.position.set(750 * s, 0, 690 * s);
  scene.add(sun, sun.target);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -185, right: 185, top: 158, bottom: -158, near: 1, far: 610 });
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.normalBias = 0.045;
  sun.shadow.bias = -0.00009;
  const sky = addSky(scene);
  const updateSignals = buildWorld(scene, grounds);
  let signalTime = 0;
  const drawCockpit = createCockpit(canvas);
  let reducedResolution = false,
    lastPaint = 0,
    slowFrames = 0;
  const vehicle = createVehicle(),
    v = vehicle.state,
    bridge = bridgeProfile(s);
  const xs = grounds.outer.map((p) => p[0]),
    zs = grounds.outer.map((p) => p[1]);
  const bounds = [Math.min(...xs) - 2, Math.max(...xs) + 2, Math.min(...zs) - 2, Math.max(...zs) + 2];
  const walls = grounds.structures.filter((item) => ['terminal', 'tower', 'obstacle'].includes(item.type));
  let onBridge = false,
    dirty = true,
    w = 0,
    h = 0;
  function reset(pose) {
    slowFrames = 0;
    lastPaint = 0;
    vehicle.reset(pose);
    signalTime = 0;
    updateSignals(signalTime);
    onBridge = Math.abs(v.x - bridge.center(v.z)) < bridge.half && Math.abs(Math.sin(v.heading)) > 0.68;
    dirty = true;
  }
  function blocked(x, z) {
    if (x < bounds[0] || x > bounds[1] || z < bounds[2] || z > bounds[3]) return true;
    return walls.some((wall) => {
      const dx = x - wall.x,
        dz = z - wall.z,
        c = Math.cos(wall.heading),
        sn = Math.sin(wall.heading);
      return (
        Math.abs(c * dx - sn * dz) < wall.width / 2 + 0.46 &&
        Math.abs(sn * dx + c * dz) < wall.length / 2 + 0.46
      );
    });
  }
  function step(dt, input) {
    signalTime += Math.max(0, dt);
    const lightChanged = updateSignals(signalTime);
    const { x, z, steer, heading, speed } = v;
    vehicle.step(dt, input);
    if (blocked(v.x, v.z)) {
      // Slide along the boundary when the steering still has a valid component.
      if (!blocked(x, v.z)) v.x = x;
      else if (!blocked(v.x, z)) v.z = z;
      else {
        v.x = x;
        v.z = z;
      }
      v.speed = Math.min(v.speed, 1.1);
    }
    const center = bridge.center(v.z),
      within = Math.abs(v.x - center) < bridge.half + 0.1;
    if (v.z <= bridge.zStart || v.z >= bridge.zEnd) onBridge = false;
    else if (bridge.height(v.z) < 0.72 && within) onBridge = true;
    else if (onBridge)
      v.x = Math.max(center - bridge.half + 0.55, Math.min(center + bridge.half - 0.55, v.x));
    const changed =
      lightChanged || v.x !== x || v.z !== z || v.steer !== steer || v.heading !== heading || v.speed !== speed;
    if (changed) dirty = true;
    return changed;
  }
  function render() {
    const width = canvas.clientWidth,
      height = canvas.clientHeight;
    if (!width || !height) return;
    if (width !== w || height !== h) {
      w = width;
      h = height;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      dirty = true;
    }
    if (!dirty) {
      lastPaint = 0;
      return;
    }
    const now = performance.now(),
      elapsed = now - lastPaint;
    // Some browsers mask the graphics driver. Adapt to measured drawing speed instead.
    if (lastPaint && elapsed > 68 && elapsed < 1400) slowFrames++;
    else slowFrames = 0;
    if (!reducedResolution && slowFrames >= 6) {
      renderer.setPixelRatio(Math.min(0.68, 760 / w));
      reducedResolution = true;
    }
    lastPaint = now;
    const dx = Math.cos(v.heading),
      dz = Math.sin(v.heading);
    const ex = v.x + dx * 1.25 - dz * 0.39,
      ez = v.z + dz * 1.25 + dx * 0.39;
    const roadY = onBridge ? bridge.height(ez) : 0;
    const slope = onBridge ? (bridge.height(ez + dz * 1.5) - bridge.height(ez - dz * 1.5)) / 3 : 0;
    camera.position.set(ex, roadY + 1.26, ez);
    camera.lookAt(ex + dx * 20, roadY + 1.26 + 20 * (slope - 0.07), ez + dz * 20);
    sky.position.set(ex, 0, ez);
    renderer.render(scene, camera);
    drawCockpit(v.steer, v.speed);
    dirty = false;
  }
  return { reset, step, render, getState: () => ({ ...v, signalTime }) };
}
