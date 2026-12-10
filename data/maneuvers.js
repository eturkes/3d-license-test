// Landmarks in the upright A-sheet coordinate system used by routes.js. A turn
// chooses another road; a bend follows the same road, without a turn signal.
// Lane shifts follow the drawn path, not a prescribed examiner lane-change point.
import { grounds } from './grounds.js';

const move = (kind, direction, label, from, to, extra) => ({ kind, direction, label, from, to, ...extra });
const turn = (...args) => move('turn', ...args);
const bend = (...args) => move('bend', ...args);
const lane = (...args) => move('lane', ...args);
// Stop coordinates mark the front of the car at the painted line, not the axle.
const halt = (kind, label, from, axis) => ({ kind, label, from, axis });

const depart = bend('right', 'Follow the bay exit right', [124,524], [180,476]);
const obstacle = [
  lane('right', 'Move right to pass the obstacle', [975,463], [1028,477]),
  lane('left', 'Return left after the obstacle', [1055,476], [1085,465]),
];
const farJunction = [
  bend('right', 'Follow the outer bend', [1165,465], [1252,548]),
  turn('right', 'Turn right onto the avenue', [1259,681], [1210,746], { approachLane:'right' }),
];
const signalFromTop = x => halt('signal', 'Check the central signal', [x,660], 'z');
const signalFromRight = y => halt('signal', 'Check the central signal', [716,y], 'x');

const crankAndBend = [
  turn('left', 'Turn left into the crank', [369,757], [357,768], { slowTo:[480,945] }),
  bend('left', 'Follow the crank left', [357,786], [367,798]),
  bend('right', 'Follow the crank right', [402,801], [410,823]),
  turn('left', 'Turn left out of the crank', [414,837], [433,846]),
  turn('right', 'Turn right into the S-bend', [513,848], [533,879]),
  bend('right', 'Follow the S-bend right', [533,879], [497,906]),
  bend('left', 'Follow the S-bend left', [488,900], [459,918]),
  turn('left', 'Turn left onto the lower straight', [459,933], [480,945]),
];
const lowerCrankAndBend = [
  turn('left', 'Turn left into the lower crank', [341,950], [365,921], { slowTo:[421,743] }),
  bend('right', 'Follow the crank right', [366,912], [377,902]),
  bend('left', 'Follow the crank left', [406,899], [413,882]),
  turn('right', 'Turn right out of the crank', [413,861], [440,843]),
  turn('left', 'Turn left into the upper S-bend', [516,841], [526,816]),
  bend('left', 'Follow the S-bend left', [526,816], [493,795]),
  bend('right', 'Follow the S-bend right', [486,800], [452,780]),
  turn('left', 'Turn left onto the avenue', [452,764], [421,743]),
];
const hill = [
  turn('left', 'Turn left onto the hill', [922,942], [959,919], { approachLane:'left' }),
  { kind:'straight', label:'Follow the hill over the crest', from:[959,919], to:[941,556], pace:'hill' },
];
const outerExit = [
  halt('stop', 'Stop before the crosswalk', [302,743]),
  turn('right', 'Turn right onto the inner loop', [272,742], [205,678], { approachLane:'right' }),
  bend('right', 'Follow the loop right', [203,549], [269,480]),
];
const crossingBranch = [
  lane('left', 'Bear left onto the railway approach', [545,480], [622,435]),
  halt('rail', 'Stop before the railway crossing', [747,431]),
  lane('right', 'Merge right to clear the obstacle', [915,430], [1008,464]),
  lane('left', 'Return left after the obstacle', [1055,468], [1102,461]),
];
const home = [
  bend('right', 'Follow the outer loop right', [1166,460], [1272,577]),
  bend('right', 'Follow the bend onto the long straight', [1282,839], [1152,987]),
  bend('right', 'Follow the bend to the departure bay', [211,994], [142,929]),
];
const drive = {
  A: [
    depart,
    turn('right', 'Turn right into the grounds', [570,475], [625,510], { approachLane:'right' }),
    signalFromTop(635),
    turn('right', 'Turn right at the signal', [635,692], [593,750], { approachLane:'right' }),
    ...crankAndBend, ...hill,
    turn('left', 'Turn left onto the railway approach', [935,477], [905,441]),
    halt('rail', 'Stop before the railway crossing', [786,443]),
    turn('left', 'Turn left into the grounds', [646,446], [617,485]),
    signalFromTop(622),
    turn('right', 'Turn right at the signal', [622,691], [582,738], { approachLane:'right' }),
    ...outerExit, ...obstacle, ...home,
  ],
  B: [
    depart, ...obstacle, ...farJunction,
    signalFromRight(751),
    turn('left', 'Turn left at the signal', [702,751], [667,798], { approachLane:'left' }),
    halt('stop', 'Stop at the end of the avenue', [678,925]),
    turn('left', 'Turn left onto the lower straight', [677,924], [716,944]),
    ...hill,
    turn('left', 'Turn left onto the inner loop', [940,544], [906,514]),
    bend('left', 'Follow the inner loop left', [271,524], [232,585]),
    bend('left', 'Follow the bend toward the crank', [249,855], [318,948]),
    ...lowerCrankAndBend, ...outerExit, ...crossingBranch, ...home,
  ],
  C: [
    depart, ...obstacle, ...farJunction,
    signalFromRight(751),
    { kind:'straight', label:'Continue through the signal', from:[697,751], to:[575,754] },
    ...crankAndBend, ...hill,
    turn('left', 'Turn left off the hill', [937,543], [899,513]),
    turn('left', 'Turn left toward the signal', [653,519], [627,562]),
    signalFromTop(634),
    turn('right', 'Turn right at the signal', [634,683], [578,741], { approachLane:'right' }),
    ...outerExit, ...crossingBranch, ...home,
  ],
};

// Project each anchor onto the first visit to its road, after the previous
// landmark. A nearest-point search over the entire trace confuses repeated laps.
function locate(nav, [px, pz], after) {
  const x = px * grounds.scale, z = pz * grounds.scale;
  const { points } = nav.route;
  let nearest = Infinity, station;
  for (let i = 0; i < points.length - 1; i++) {
    if (nav.stations[i + 1] < after) continue;
    const [ax, az] = points[i], [bx, bz] = points[i + 1];
    const dx = bx - ax, dz = bz - az, span = nav.stations[i + 1] - nav.stations[i];
    if (!span) continue;
    const projection = ((x - ax) * dx + (z - az) * dz) / (span * span);
    const t = Math.min(1, Math.max(0, (after - nav.stations[i]) / span, projection));
    const offset = Math.hypot(x - ax - t * dx, z - az - t * dz);
    if (offset < nearest) {
      nearest = offset;
      station = nav.stations[i] + t * span;
    }
    if (nearest < 1.3 && offset > 4) break;
  }
  if (nearest > 1.3) throw Error(`Unmatched course ${nav.route.id} landmark at ${px},${pz}`);
  return station;
}

export function courseEvents(nav) {
  let cursor = 0;
  const events = drive[nav.route.id].map(({ from, to, slowTo, ...event }) => {
    const entry = locate(nav, from, cursor);
    cursor = entry;
    if (!to) {
      // A visible stop line contacts the front bumper 3.4 m ahead of the rear axle.
      return { ...event, at: entry - 3.4 };
    }
    const end = locate(nav, to, entry);
    const move = { ...event, at: entry, end };
    if (slowTo) move.slowUntil = locate(nav, slowTo, end);
    return move;
  });
  events.push({ kind: 'finish', label: 'Stop at the departure bay', at: nav.length });
  return events;
}
