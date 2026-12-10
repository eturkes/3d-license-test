// Coach decisions on an independent, straight test road. Stations are rear-axle metres.
import assert from 'node:assert/strict';
import { createCoach } from '../coaching.js';
import { signalAspect } from '../signals.js';

function drive(events) {
  const nav = { length: 400, distance: 0, atStation: (s) => [Math.max(0, Math.min(400, s)), 0] };
  const coach = createCoach(nav, events);
  return (s, speed = 4, extra = {}, indicator = null) => {
    nav.distance = s;
    return coach.read({ x: s, z: 0, heading: 0, speed, signalTime: 0, ...extra }, indicator);
  };
}
const turn = { at: 120, end: 131, kind: 'turn', direction: 'left', label: 'Turn left at the junction' };
const lane = {
  at: 120,
  end: 127,
  kind: 'lane',
  direction: 'right',
  label: 'Move right to pass the obstacle',
};
const rail = { at: 116, end: 120, kind: 'rail', label: 'Stop before the railway' };
const signal = { at: 115, kind: 'signal', axis: 'z', label: 'Central signal' };

for (const speed of [1, 3, 5, 8, 12]) {
  let read = drive([turn]);
  assert.doesNotMatch(read(89, speed).advice, /signal left now/i);
  const beforeTurn = read(91, speed);
  assert.match(beforeTurn.advice, /signal left/i);
  assert.equal(beforeTurn.icon, 'left');
  assert.equal(read(123, speed).icon, 'left');
  assert.doesNotMatch(read(145, speed).advice, /signal left/i);

  read = drive([lane]);
  assert.doesNotMatch(read(120 - 3 * speed - 1, speed).advice, /signal right now/i);
  assert.match(read(120 - 3 * speed + 0.25, speed).advice, /signal right now/i);
  assert.equal(read(122, speed).icon, 'lane-right');
}

for (const kind of ['stop', 'rail']) {
  const read = drive([{ ...rail, kind }]);
  assert.equal(read(104).tone, 'stop');
  assert.equal(read(104, 0).tone, 'stop', 'stopping well short must not clear a stop');
  assert.equal(read(115.5, 0.2).tone, 'stop', 'rolling must not clear a stop');
  assert.notEqual(read(115.5, 0).tone, 'stop', 'full stop at the line releases the cue');
  assert.notEqual(read(115.7, 1).tone, 'stop', 'a released stop must stay released');
  assert.doesNotMatch(read(124).title, /^stop/i, 'do not ask for a stop beyond a crossing');
}

const atLight = drive([signal, turn]);
const timeWith = (aspect) =>
  Array.from({ length: 100 }, (_, t) => t).find((t) => signalAspect('z', t) === aspect);
const red = { signalTime: timeWith('red') },
  green = { signalTime: timeWith('green') };
assert.equal(atLight(110, 3, red).tone, 'stop');
assert.match(atLight(115, 0, red).advice, /left/i);
assert.equal(atLight(115, 0, green).icon, 'left', 'the next turn resumes on green at rest');
assert.notEqual(atLight(119, 4, red).tone, 'stop', 'no stop in the intersection');
assert.notEqual(
  atLight(114.8, 10, { signalTime: timeWith('yellow') }).tone,
  'stop',
  'no impossible stop on yellow'
);
assert.equal(drive([turn])(100, 3, { z: 15 }).icon, 'rejoin');
assert.equal(drive([turn])(100, 3, { heading: Math.PI }).icon, 'rejoin');
assert.match(drive([turn])(42, 3).advice, /speed|accelerate/i);
assert.match(drive([turn])(102, 12).advice, /slow|brake|ease off/i);
console.log(
  'Coach: turn and lane timing, complete stops, changing lights, speed advice and route recovery OK'
);

// Independent geometry oracles: actual travel direction and front bumper vs painted lines.
const { routes } = await import('../data/routes.js');
const { grounds } = await import('../data/grounds.js');
const { courseEvents } = await import('../data/maneuvers.js');
const { createNavigator } = await import('../navigation.js');
function distanceToSegment([x, z], [a, b]) {
  const dx = b[0] - a[0],
    dz = b[1] - a[1];
  const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz)));
  return Math.hypot(x - a[0] - t * dx, z - a[1] - t * dz);
}
let directionChecks = 0,
  lineChecks = 0;
for (const route of routes) {
  const nav = createNavigator(route),
    events = courseEvents(nav);
  assert.deepEqual(
    events.map((e) => e.at),
    events.map((e) => e.at).sort((a, b) => a - b)
  );
  const routeProbe = { distance: 0, length: nav.length, atStation: nav.atStation };
  const routeCoach = createCoach(routeProbe, events);
  function cueAt(s, speed, signalTime) {
    routeProbe.distance = s;
    const [x, z] = nav.atStation(s),
      [nx, nz] = nav.atStation(s + 0.1);
    return routeCoach.read({ x, z, heading: Math.atan2(nz - z, nx - x), speed, signalTime });
  }
  for (const event of events) {
    const { at, end, kind, direction } = event;
    assert.ok(at >= 0 && (end ?? at) <= nav.length);
    const from = nav.atStation(at),
      before = nav.atStation(at - 1);
    const entry = Math.atan2(from[1] - before[1], from[0] - before[0]);
    if (['stop', 'signal', 'rail'].includes(kind)) {
      const bumper = [from[0] + 3.4 * Math.cos(entry), from[1] + 3.4 * Math.sin(entry)];
      const paint = grounds.markings.filter((line) => line.width === 0.35 && line.points.length === 2);
      assert.ok(
        Math.min(...paint.map((line) => distanceToSegment(bumper, line.points))) < 0.2,
        route.id + ' ' + event.label + ': front bumper at the paint'
      );
      if (kind === 'signal') assert.equal(event.axis, Math.abs(Math.cos(entry)) > 0.7 ? 'x' : 'z');
      const phaseFor = (aspect) =>
        Array.from({ length: 100 }, (_, t) => t).find((t) => signalAspect(event.axis, t) === aspect);
      assert.equal(cueAt(at - 1, 2, phaseFor('red')).tone, 'stop', route.id + ' ' + event.label);
      if (kind === 'signal') {
        assert.equal(cueAt(at, 0, phaseFor('red')).icon, 'stop');
        assert.notEqual(cueAt(at, 0, phaseFor('green')).icon, 'stop');
      } else assert.notEqual(cueAt(at, 0, 0).icon, 'stop');
      lineChecks++;
    }
    if (event.pace === 'hill') {
      const crest = cueAt((at + end) / 2, 6, 0);
      assert.match(crest.advice, /crest/i);
      assert.doesNotMatch(crest.advice, /build speed/i);
    }
    if (direction) {
      const dest = nav.atStation(end);
      // All marked lane shifts lie on the +X straight. Measure across the road,
      // not across the car's heading (it can already be angling into that lane).
      const roadHeading = kind === 'lane' ? 0 : entry;
      if (kind === 'lane') assert.ok(dest[0] > from[0]);
      const rightOffset =
        (dest[1] - from[1]) * Math.cos(roadHeading) - (dest[0] - from[0]) * Math.sin(roadHeading);
      assert.equal(Math.sign(rightOffset), direction === 'right' ? 1 : -1, route.id + ' ' + event.label);
      directionChecks++;
    }
  }
}
for (let tick = 0; tick < 420; tick++) {
  const aspects = ['x', 'z'].map((axis) => signalAspect(axis, tick / 10));
  assert.ok(aspects.includes('red'), 'crossing traffic must never have simultaneous clearance');
}
console.log(
  'Courses: ' +
    directionChecks +
    ' arrows agree with route geometry; ' +
    lineChecks +
    ' stop targets meet painted lines'
);
