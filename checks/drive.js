// Drive each itinerary with the same steering, pedals, obstacles and bridge as the game.
// The controller can use map coordinates; it cannot move or rotate the car directly.
import { createScene } from '../scene.js';
import { createNavigator } from '../navigation.js';
import { grounds } from '../data/grounds.js';
import { routes } from '../data/routes.js';

function contains(polygon, x, z) {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const [x1, z1] = polygon[i],
      [x2, z2] = polygon[j];
    if (z1 > z !== z2 > z && x < x1 + ((x2 - x1) * (z - z1)) / (z2 - z1)) inside = !inside;
  }
  return inside;
}

export function checkDrives(canvas) {
  const sim = createScene(canvas, grounds);
  const islands = grounds.islands.map((points) => {
    const xs = points.map((p) => p[0]),
      zs = points.map((p) => p[1]);
    return {
      points,
      x0: Math.min(...xs),
      x1: Math.max(...xs),
      z0: Math.min(...zs),
      z1: Math.max(...zs),
    };
  });
  // A driver waiting at red still sees the signal change; restart resets the cycle.
  const [startX, startZ] = routes[0].points[0];
  sim.reset({ x: startX, z: startZ, heading: 0 });
  let lightUpdates = 0;
  for (let second = 0; second < 42; second++) {
    if (sim.step(1, { throttle: 0, brake: 0, steer: 0 })) lightUpdates++;
  }
  if (lightUpdates !== 6 || sim.getState().speed !== 0 || sim.getState().signalTime !== 42) {
    throw Error('A stationary drive must render each phase transition');
  }
  const results = [];
  for (const route of routes) {
    const nav = createNavigator(route),
      points = route.points;
    const [[x, z], [nx, nz]] = points;
    sim.reset({ x, z, heading: Math.atan2(nz - z, nx - x) });
    if (sim.getState().signalTime !== 0)
      throw Error('Course reset must reset the practice signal cycle');
    let index = 0;
    const visited = new Set();
    for (let frame = 0; frame < 60 * 60 * 40 && index < points.length - 1; frame++) {
      const car = sim.getState();
      const separation = (p) => Math.hypot(p[0] - car.x, p[1] - car.z);
      let nearest = separation(points[index]);
      for (let k = index + 1, limit = Math.min(index + 10, points.length); k < limit; k++) {
        const error = separation(points[k]);
        if (error < nearest) {
          nearest = error;
          index = k;
        }
      }
      if (nearest > 2) throw Error('Course ' + route.id + ': left the route at point ' + index);
      if (frame % 10 === 0) {
        const c = Math.cos(car.heading),
          s = Math.sin(car.heading);
        for (const axle of [0, 2.6])
          for (const side of [-0.7, 0.7]) {
            const tx = car.x + axle * c - side * s,
              tz = car.z + axle * s + side * c;
            if (
              !contains(grounds.outer, tx, tz) ||
              islands.some(
                (p) => tx >= p.x0 && tx <= p.x1 && tz >= p.z0 && tz <= p.z1 && contains(p.points, tx, tz)
              )
            ) {
              throw Error('Course ' + route.id + ': wheel outside the pavement at point ' + index);
            }
          }
      }
      let ahead = index;
      while (ahead < points.length - 1 && separation(points[ahead]) < 2.1) ahead++;
      const dx = points[ahead][0] - car.x,
        dz = points[ahead][1] - car.z;
      const angle = Math.atan2(dz, dx) - car.heading;
      const curvature = (2 * Math.sin(angle)) / Math.max(0.01, Math.hypot(dx, dz));
      const target = Math.atan(2.6 * curvature) / 0.59;
      const steer =
        Math.abs(car.steer - target) < 0.025 && Math.abs(target) < 0.05
          ? 0
          : Math.sign(target - car.steer);
      sim.step(1 / 60, { throttle: Number(car.speed < 1.2), brake: 0, steer });
      nav.update(sim.getState());
      visited.add(route.cues.findLast((cue) => cue.index <= nav.index));
    }
    // The UI requires a stop near the end rather than just passing the bay on a loop.
    for (let i = 0; i < 60; i++) {
      sim.step(1 / 60, { throttle: 0, brake: 1, steer: 0 });
      nav.update(sim.getState());
    }
    if (
      !nav.atFinish(sim.getState()) ||
      nav.atFinish({ ...sim.getState(), x: x + 50, z: z + 50 }) ||
      index !== points.length - 1 ||
      sim.getState().speed !== 0 ||
      visited.size < route.cues.length - 1
    ) {
      throw Error(
        'Course ' +
          route.id +
          ': failed to finish in sequence at point ' +
          index +
          ' (' +
          nav.distance.toFixed(1) +
          ' m)'
      );
    }
    results.push('Course ' + route.id + ': ' + Math.round(nav.distance) + ' m, stopped at finish');
  }
  return results;
}
