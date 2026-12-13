// Fixtures stay out of the lanes: posts need footing off the carriageway, and nothing a car can
// strike stands near a drawn route. Run alone (`node checks/fixtures.mjs`) or via browser.cjs.
import assert from 'node:assert/strict';
import { grounds } from '../data/grounds.js';
import { routes } from '../data/routes.js';
import { groundFixtures } from '../world.js';

// The hand-traced outline carries ~3 px (0.72 m) of error. A post in a lane (≥3 m wide) sits deeper.
const EDGE = 0.75;
// Car half-width 0.85 m plus a 0.65 m margin for steering error.
const CLEAR = 1.5;

function contains(polygon, x, z) {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const [x1, z1] = polygon[i],
      [x2, z2] = polygon[j];
    if (z1 > z !== z2 > z && x < x1 + ((x2 - x1) * (z - z1)) / (z2 - z1)) inside = !inside;
  }
  return inside;
}
function segment(x, z, [ax, az], [bx, bz]) {
  const dx = bx - ax,
    dz = bz - az,
    t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(x - ax - t * dx, z - az - t * dz);
}
const toEdge = (x, z, polygon) =>
  Math.min(...polygon.map((a, i) => segment(x, z, a, polygon[(i + 1) % polygon.length])));
const toRoute = (x, z, points) => Math.min(...points.slice(1).map((b, i) => segment(x, z, points[i], b)));

const pavements = [grounds.outer, ...grounds.aprons];
const fixtures = groundFixtures(grounds);
const where = ({ kind, at: [x, z] }) =>
  `${kind} at ${(x / grounds.scale).toFixed(0)},${(z / grounds.scale).toFixed(0)}`;
const faults = [];
for (const fixture of fixtures) {
  const [x, z] = fixture.at;
  if (fixture.post && !grounds.islands.some((island) => contains(island, x, z))) {
    const paved = pavements.filter((polygon) => contains(polygon, x, z));
    const depth = Math.min(...paved.map((polygon) => toEdge(x, z, polygon)), ...grounds.islands.map((island) => toEdge(x, z, island)));
    if (paved.length && depth > EDGE) faults.push(`${where(fixture)} stands ${depth.toFixed(1)} m into the pavement`);
  }
  for (const route of routes) {
    const gap = toRoute(x, z, route.points);
    if (gap < CLEAR) faults.push(`${where(fixture)} is ${gap.toFixed(2)} m from course ${route.id}`);
  }
}
assert.deepEqual(faults, [], 'Fixtures in the lanes:\n' + faults.join('\n'));
assert.ok(fixtures.filter((f) => f.kind === 'lamp').length > 0 && fixtures.some((f) => f.kind === 'rod'));
console.log(`Fixtures: ${fixtures.length} posts and rods clear of the lanes and ${CLEAR} m from every route`);
