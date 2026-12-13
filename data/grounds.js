import { pavementOutline, islandOutlines } from './contours.js';

// Position data uses pixels of the upright Course A diagram; exported geometry uses metres.
const scale = 0.24;
const world = ([x, y]) => [x * scale, y * scale];
const markings = [];
function paint(points, width = 0.13, dash, color = '#eae7d8') {
  markings.push({ points: points.map(world), width, dash, color });
}

function normalAt(points, index) {
  const a = points[Math.max(0, index - 1)];
  const b = points[Math.min(points.length - 1, index + 1)];
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const length = Math.hypot(dx, dy);
  return [-dy / length, dx / length];
}

function offset(points, distance) {
  return points.map(([x, y], i) => {
    const [nx, ny] = normalAt(points, i);
    return [x + nx * distance, y + ny * distance];
  });
}

// The centre of the outer circuit and the east–west avenue is painted, not a raised curb.
function dividedRoad(points, laneOffset = 15) {
  paint(offset(points, 2));
  paint(offset(points, -2));
  paint(offset(points, laneOffset), 0.13, [3, 3.6]);
  paint(offset(points, -laneOffset), 0.13, [3, 3.6]);
  let next = 0;
  for (let i = 1; i < points.length; i++) {
    const [x, y] = points[i - 1];
    const dx = points[i][0] - x, dy = points[i][1] - y;
    const length = Math.hypot(dx, dy), ux = dx / length, uy = dy / length;
    while (next < length) {
      const px = x + ux * next, py = y + uy * next;
      paint([[px + uy * 2, py - ux * 2], [px - uy * 2 + 3 * ux, py + ux * 2 + 3 * uy]], 0.13);
      next += 8;
    }
    next -= length;
  }
}

dividedRoad([[227,685],[222,575],[222,558],[225,543],[232,528],[244,514],[258,504],[277,497],[292,496],[574,493]]);
dividedRoad([[669,492],[908,489]]);
dividedRoad([[980,489],[1158,487],[1177,489],[1196,495],[1212,504],[1226,517],[1237,536],[1244,558],[1247,580],[1251,681]]);
dividedRoad([[1255,761],[1259,842],[1258,865],[1254,884],[1247,902],[1235,920],[1219,937],[1201,948],[1180,958],[1157,965],[1128,967],[984,967]]);
dividedRoad([[917,967],[687,969]]);
dividedRoad([[624,970],[324,974],[301,972],[279,964],[263,953],[250,938],[243,924],[238,903],[233,761]]);
dividedRoad([[301,732],[535,730]]);
dividedRoad([[716,726],[1187,722]]);
// Narrow approaches have one lane each way.
for (const road of [
  [[256,613],[563,611]], [[270,853],[575,849]], [[700,846],[909,844]],
  [[706,576],[712,674]], [[905,557],[909,679]],
  [[296,445],[552,441]], [[1007,434],[1175,433]],
  [[633,243],[877,240]], [[589,294],[591,320],[599,338],[615,351],[637,358],[883,355]],
]) paint(road, 0.13, [2.9, 3.8]);

// Six zebra crossings: four arms at the signal and one at each end of the avenue.
function crossing(x1, y1, x2, y2, depth) {
  const dx = x2 - x1, dy = y2 - y1, length = Math.hypot(dx, dy);
  const nx = -dy / length, ny = dx / length;
  for (let s = 1.3; s < length; s += 3.9) {
    const x = x1 + dx * s / length, y = y1 + dy * s / length;
    paint([[x - nx * depth / 2, y - ny * depth / 2], [x + nx * depth / 2, y + ny * depth / 2]], 0.46);
  }
}
crossing(573,673,670,670,10);
crossing(579,783,675,780,10);
crossing(548,702,550,757,10);
crossing(699,700,701,755,10);
crossing(285,704,287,762,9);
crossing(1200,696,1203,752,10);
// Boarding platforms have striped pedestrian links across the ends of the bays.
crossing(117,681,192,679,6);
crossing(133,913,204,910,6);

// Narrow divider noses and approach stop lines at the central junction.
for (const line of [
  [[617,544],[620,655]], [[628,796],[632,919]],
  [[296,732],[298,761]], [[555,542],[615,542]], [[633,925],[687,925]],
  [[620,660],[670,659]], [[578,797],[628,796]],
  [[535,703],[536,729]], [[715,728],[716,755]],
  [[1189,695],[1190,722]], [[301,733],[302,760]],
  [[746,420],[747,438]], [[785,437],[786,454]],
]) paint(line, 0.35);

// Three approach lanes meet the centre signal from each end of the wide arterial.
for (const [x,z,dx,dz] of [
  [588,557,2,97],[603,557,2,97],[636,553,2,98],[652,553,2,98],
  [593,799,3,113],[610,799,3,113],[648,801,3,108],[664,801,3,108],
]) paint([[x,z],[x+dx,z+dz]], 0.13, [2.5, 3.0]);

function approachArrow(x, z, forward, turn) {
  const tip = [x+turn*5, z+forward*8];
  paint([[x,z-forward*6],[x,z+forward*3],tip], 0.24);
  if (!turn) {
    paint([[x-2.8,z+forward*4],tip,[x+2.8,z+forward*4]], 0.27);
  } else {
    paint([[tip[0]-turn*4,tip[1]],tip,[tip[0],tip[1]-forward*4]], 0.27);
  }
}
for (const [i,turn] of [-1,0,1].entries()) {
  approachArrow(628+i*17,646,1,turn);
  approachArrow(588+i*17,812,-1,turn);
}

// The diagram shows a short pair of rails perpendicular to the upper service road.
for (let y = 420; y < 454; y += 3.5) paint([[758,y],[775,y]], 0.28, undefined, '#85765f');
// Hollow diamonds mark the approach to the unsignalled crossings at the ends of the avenue.
for (const [cx,cy] of [[365,743],[365,754],[415,741],[415,754],[1080,696],[1080,710],[1130,696],[1130,710]]) {
  paint([[cx-7,cy],[cx,cy-2.1],[cx+7,cy],[cx,cy+2.1],[cx-7,cy]], 0.12);
}
for (const x of [763,769]) paint([[x,419],[x+1,455]], 0.12, undefined, '#b9bab6');
// Line parallel to the departure curb, visible in the platform photographs.
paint([[115,524],[123.5,674]], 0.15);

const signs = [];
function sign(type, x, z, degrees, label) {
  signs.push({type, x: x * scale, z: z * scale, heading: degrees * Math.PI / 180, label});
}
// Positions are read from the marked site plan, not from general Japanese traffic rules.
sign('stop',551,544,0);           // Northbound arterial exit.
sign('stop',686,921,180);         // Southbound arterial exit.
sign('stop',289,766,90);          // Westbound arterial exit.
sign('stop',965,413,180);         // Auxiliary course exit.
sign('crossing',282,699,-90);
sign('crossing',289,765,90);
sign('crossing',1196,690,-90);
sign('crossing',1206,755,90);
// Origins sit 1.25 m from each pole (SIGNAL_POST), so every pole lands on its corner island.
sign('signal',552,694,-90);
sign('signal',690,685,0);
sign('signal',691,762,90);
sign('signal',561,772,180);
sign('speed',383,460,-90,'40');
sign('speed',508,459,-90,'40');
sign('speed',388,1007,90,'50');
sign('speed',687,1004,90,'50');
// Keep-left boards stand on the raised noses below, facing traffic that approaches each divider.
sign('keep-left',617.3,550,180);
sign('keep-left',632,913,0);
// The Teine drive footage shows these yellow markers facing the approaching driver.
for (const [label, x, z] of [['7',382,929], ['8',350,690], ['9',397,690], ['10',440,690]]) {
  sign('number',x,z,-90,label);
}
sign('stop-line',535,694,-90);
sign('rail-warning',697,418,-90);
sign('rail-warning',852,452,90);
sign('rail',756,417,-90);
sign('rail',778,453.5,90);
for (const x of [283,506,970,1194]) sign('parking',x, x < 600 ? 422 : 413,0,'P');

const structures = [];
function structure(type, x, z, width, length, height, degrees = 0) {
  structures.push({ type, x: x * scale, z: z * scale, width: width * scale,
    length: length * scale, height, heading: degrees * Math.PI / 180 });
}
// Footprints checked against aerial imagery. Roof and obstacle heights are estimates.
structure('garage',44,180,327,69,6.5);
// Both parallel the bay edge and islands 7–8, which lean 3° toward +X down the sheet.
structure('terminal',44,595,132,422,10,3);
structure('canopy',150,601,79,165,4.3,3);
structure('tower',831,541,44,21,6);
structure('obstacle',1037,458,16,7,1.1);
// Paired luminaires on the splitter strips, the avenue islands and the lower verge; arms span the road.
for (const [x,z] of [[420,461.4],[710,454.2],[1090,452.3],[420,1007],[720,1004],[1095,1000],[710,691],[359,696],[1140,687]]) {
  structure('lamp',x,z,0,0,7.2,90);
}

// Hanging rods frame the outside of the crank corners, rather than spanning the lane.
for (const [x,z,angle] of [
  [351,797,90],[363,808,0],[405,791,0],[417,804,90],
  [358,900,90],[373,895,0],[403,912,0],[421,883,90],
  [449,654,90],[460,670,0],[506,653,0],[518,640,90],
]) structure('clearance', x,z,18,2,1.85,angle);

// Raised noses carry the keep-left boards at the approach ends of the two arterial dividers.
const noses = [
  [[617,543],[619.2,547],[619.5,561],[615.5,561],[615.2,547]],
  [[632.2,920],[634.2,916],[633.5,902],[629.5,902],[630.2,916]],
];

// The site photographs show yellow curb tops around the exercise islands.
for (const island of [...islandOutlines, ...noses]) {
  const inner = island.every(([x,z]) => x > 244 && x < 1235 && z > 508);
  if (inner) {
    paint([...island, island[0]], 0.15, undefined, '#dbac52');
    markings.at(-1).height = 0.105;
  }
}

export const grounds = {
  scale,
  outer: pavementOutline.map(world),
  aprons: [[[-120,214],[215,211],[241,406],[243,431],[-118,438]].map(world)],
  islands: [...islandOutlines, ...noses].map(polygon => polygon.map(world)),
  markings, signs, structures,
};
