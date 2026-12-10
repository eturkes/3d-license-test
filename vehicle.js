// Kinematic bicycle. Positions refer to the rear-axle center; headings turn clockwise in X/Z.
const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));

export function createVehicle() {
  const state = { x: 0, z: 0, heading: 0, speed: 0, steer: 0 };
  function reset({ x, z, heading }) {
    Object.assign(state, { x, z, heading, speed: 0, steer: 0 });
  }
  function step(dt, { throttle, brake, steer }) {
    // Do not catch up elapsed time after a background tab or a suspended laptop.
    let remaining = clamp(dt, 0, 0.12);
    while (remaining > 1e-6) {
      const h = Math.min(remaining, 1 / 100);
      remaining -= h;
      const target = clamp(steer, -1, 1);
      const rate = target === 0 ? 2.55 : 1.9;
      state.steer += clamp(target - state.steer, -rate * h, rate * h);
      const startSpeed = state.speed;
      const drag = 0.32 + 0.004 * state.speed * state.speed;
      const acceleration = brake ? -6.8 : 3.1 * throttle - drag;
      state.speed = clamp(state.speed + acceleration * h, 0, 16.7);
      const distance = (h * (state.speed + startSpeed)) / 2;
      const maxAngle = 0.6 / (1 + state.speed * state.speed * 0.0048);
      const yaw = (distance / 2.6) * Math.tan(state.steer * maxAngle);
      state.x += distance * Math.cos(state.heading + yaw / 2);
      state.z += distance * Math.sin(state.heading + yaw / 2);
      state.heading = Math.atan2(Math.sin(state.heading + yaw), Math.cos(state.heading + yaw));
    }
  }
  return { state, reset, step };
}
