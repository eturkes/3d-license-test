import * as T from './vendor/three/three.js';
import { groundTexture, randomStream } from './scenery.js';
import { signalAspect } from './signals.js';

const PI = Math.PI,
  cube = new T.BoxGeometry(1, 1, 1),
  cylinder = new T.CylinderGeometry(0.5, 0.5, 1, 10);
const standard = new Map();
const paint = (color) => {
  if (!standard.has(color)) standard.set(color, new T.MeshLambertMaterial({ color, side: T.DoubleSide }));
  return standard.get(color);
};
function mesh(parent, geo, mat, x = 0, y = 0, z = 0) {
  const m = new T.Mesh(geo, typeof mat === 'string' ? paint(mat) : mat);
  m.position.set(x, y, z);
  parent.add(m);
  return m;
}
function box(parent, x, y, z, w, h, l, color) {
  const m = mesh(parent, cube, color, x, y, z);
  m.scale.set(w, h, l);
  return m;
}
function pole(parent, x, y, z, r, h, color) {
  const m = mesh(parent, cylinder, color, x, y, z);
  m.scale.set(2 * r, h, 2 * r);
  return m;
}
function beam(parent, a, b, r, material) {
  const delta = new T.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  const m = pole(
    parent,
    (b[0] + a[0]) / 2,
    (b[1] + a[1]) / 2,
    (b[2] + a[2]) / 2,
    r,
    delta.length(),
    material
  );
  m.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), delta.normalize());
}
function strip(vertices, a, b, w, y) {
  const dx = b[0] - a[0],
    dz = b[1] - a[1],
    len = Math.hypot(dx, dz);
  if (len < 0.001) return;
  const ox = ((-dz / len) * w) / 2,
    oz = ((dx / len) * w) / 2;
  vertices.push(
    a[0] + ox,
    y,
    a[1] + oz,
    b[0] + ox,
    y,
    b[1] + oz,
    b[0] - ox,
    y,
    b[1] - oz,
    a[0] + ox,
    y,
    a[1] + oz,
    b[0] - ox,
    y,
    b[1] - oz,
    a[0] - ox,
    y,
    a[1] - oz
  );
}
function surface(parent, verts, material) {
  if (!verts.length) return;
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(verts, 3));
  const uv = [];
  for (let i = 0; i < verts.length; i += 3) uv.push(verts[i] / 5, verts[i + 2] / 5);
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  geo.computeVertexNormals();
  mesh(parent, geo, material);
}
function polygon(parent, points, y, mat) {
  if (points.length < 3) return;
  const triangles = T.ShapeUtils.triangulateShape(
    points.map(([x, z]) => new T.Vector2(x, -z)),
    []
  );
  const vs = [];
  for (const tri of triangles) for (const i of tri) vs.push(points[i][0], y, points[i][1]);
  surface(parent, vs, mat);
}
function terrain(parent, data, asphalt) {
  const lawn = new T.MeshLambertMaterial({ map: groundTexture(true), side: T.DoubleSide });
  // Kilometre-wide triangles can win the depth test against the road 2.5 cm above
  // them on software WebGL. Shorter triangles keep the pavement visible.
  const field = mesh(parent, new T.PlaneGeometry(1800, 1800, 60, 60), lawn, 160, -0.025, 140);
  field.rotation.x = -PI / 2;
  const uv = field.geometry.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 300, uv.getY(i) * 300);
  polygon(parent, data.outer, 0, asphalt);
  for (const apron of data.aprons ?? []) polygon(parent, apron, -0.005, asphalt);
  const curb = [],
    edges = [],
    paintByColor = new Map();
  for (const island of data.islands) {
    polygon(parent, island, 0.092, lawn);
    island.forEach((a, i) => {
      const b = island[(i + 1) % island.length];
      edges.push(
        a[0],
        0,
        a[1],
        b[0],
        0,
        b[1],
        b[0],
        0.093,
        b[1],
        a[0],
        0,
        a[1],
        b[0],
        0.093,
        b[1],
        a[0],
        0.093,
        a[1]
      );
      strip(curb, a, b, 0.15, 0.098);
    });
  }
  surface(parent, edges, paint('#8c8776'));
  surface(parent, curb, paint('#c0b797'));
  for (const item of data.markings) {
    const color = item.color || '#e7e6dd';
    if (!paintByColor.has(color)) paintByColor.set(color, []);
    const v = paintByColor.get(color);
    let station = 0;
    for (let i = 1; i < item.points.length; i++) {
      const a = item.points[i - 1],
        b = item.points[i],
        dx = b[0] - a[0],
        dz = b[1] - a[1],
        len = Math.hypot(dx, dz);
      if (!item.dash) {
        strip(v, a, b, item.width, item.height ?? 0.026);
        continue;
      }
      const [on, off] = item.dash,
        period = on + off;
      for (let t = -(station % period); t < len; t += period) {
        const f0 = Math.max(0, t) / len,
          f1 = Math.min(len, t + on) / len;
        if (f1 > f0)
          strip(
            v,
            [a[0] + dx * f0, a[1] + dz * f0],
            [a[0] + dx * f1, a[1] + dz * f1],
            item.width,
            item.height ?? 0.026
          );
      }
      station += len;
    }
  }
  for (const [color, v] of paintByColor)
    surface(parent, v, new T.MeshBasicMaterial({ color, side: T.DoubleSide }));
}

const signFaces = new Map();
function signFace(type, label = '') {
  const key = type + ':' + label;
  if (signFaces.has(key)) return signFaces.get(key);
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const ctx = c.getContext('2d');
  function shape(pts, fill) {
    ctx.beginPath();
    pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
  }
  function circle(r, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(128, 128, r, 0, 2 * PI);
    ctx.fill();
  }
  function text(str, y, size, c) {
    ctx.fillStyle = c;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold ' + size + 'px sans-serif';
    ctx.fillText(str, 128, y, 230);
  }
  if (type === 'stop') {
    shape(
      [
        [4, 18],
        [252, 18],
        [128, 239]
      ],
      '#a21c23'
    );
    shape(
      [
        [13, 23],
        [243, 23],
        [128, 226]
      ],
      '#fff8ee'
    );
    shape(
      [
        [22, 29],
        [234, 29],
        [128, 214]
      ],
      '#c82c37'
    );
    text('止まれ', 83, 49, 'white');
    text('STOP', 129, 29, 'white');
  } else if (type === 'speed') {
    circle(121, '#cb2637');
    circle(102, '#f8f7ed');
    text(label || '40', 136, 114, '#203d64');
  } else if (type === 'crossing') {
    shape(
      [
        [128, 8],
        [250, 246],
        [6, 246]
      ],
      '#fcfbed'
    );
    shape(
      [
        [128, 18],
        [240, 240],
        [16, 240]
      ],
      '#175e9a'
    );
    ctx.strokeStyle = 'white';
    ctx.lineWidth = 10;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(128, 103, 10, 0, 2 * PI);
    ctx.fillStyle = 'white';
    ctx.fill();
    for (const [a, b] of [
      [
        [127, 122],
        [117, 160]
      ],
      [
        [117, 160],
        [96, 184]
      ],
      [
        [117, 157],
        [147, 185]
      ],
      [
        [128, 126],
        [153, 144]
      ]
    ]) {
      ctx.beginPath();
      ctx.moveTo(...a);
      ctx.lineTo(...b);
      ctx.stroke();
    }
    for (let i = 0; i < 4; i++)
      shape(
        [
          [52 + i * 34, 210],
          [73 + i * 31, 193],
          [88 + i * 29, 193],
          [77 + i * 32, 210]
        ],
        'white'
      );
  } else if (type === 'stop-line') {
    ctx.fillStyle = '#234e86';
    ctx.fillRect(5, 8, 246, 240);
    ctx.fillStyle = '#f5f6e9';
    ctx.fillRect(27, 43, 202, 32);
    text('停止線', 170, 66, '#f5f6e9');
  } else if (type === 'parking') {
    ctx.fillStyle = '#faf8e9';
    ctx.fillRect(10, 11, 236, 234);
    ctx.fillStyle = '#28639a';
    ctx.fillRect(16, 17, 224, 222);
    text('P', 139, 184, 'white');
  } else if (type === 'keep-left') {
    circle(122, '#fafbf3');
    circle(115, '#1d61a5');
    shape(
      [
        [65, 186],
        [73, 104],
        [96, 127],
        [173, 54],
        [198, 80],
        [121, 154],
        [149, 177]
      ],
      '#fff'
    );
  } else if (type === 'rail-warning') {
    shape(
      [
        [128, 4],
        [252, 128],
        [128, 252],
        [4, 128]
      ],
      '#302f27'
    );
    shape(
      [
        [128, 13],
        [243, 128],
        [128, 243],
        [13, 128]
      ],
      '#e5b53a'
    );
    ctx.fillStyle = '#37372f';
    ctx.fillRect(59, 114, 122, 32);
    ctx.fillRect(116, 91, 46, 24);
    for (const x of [79, 110, 145, 172]) {
      ctx.beginPath();
      ctx.arc(x, 151, 9, 0, PI * 2);
      ctx.fill();
    }
  } else {
    circle(117, '#3b3931');
    circle(108, '#e1ad3c');
    text(label, 139, 121, '#292f2e');
  }
  const tex = new T.CanvasTexture(c);
  tex.colorSpace = T.SRGBColorSpace;
  tex.anisotropy = 4;
  const mat = new T.MeshBasicMaterial({ map: tex, alphaTest: 0.45 });
  signFaces.set(key, mat);
  return mat;
}

const lensColors = [
  { aspect: 'green', on: '#37d7ac', off: '#294e48' },
  { aspect: 'yellow', on: '#ffc247', off: '#534e39' },
  { aspect: 'red', on: '#f04943', off: '#613d3b' }
];

// Opposite heads share lens materials, even after the static geometry is batched.
function signalLenses() {
  const materials = {};
  const previous = {};
  for (const axis of ['x', 'z']) {
    materials[axis] = lensColors.map(({ off }) => new T.MeshBasicMaterial({ color: off }));
  }
  function update(seconds) {
    let changed = false;
    for (const axis of ['x', 'z']) {
      const aspect = signalAspect(axis, seconds);
      if (aspect === previous[axis]) continue;
      previous[axis] = aspect;
      lensColors.forEach((lamp, i) => {
        materials[axis][i].color.set(lamp.aspect === aspect ? lamp.on : lamp.off);
      });
      changed = true;
    }
    return changed;
  }
  update(0);
  return { materials, update };
}

// Post offsets are shared with groundFixtures, which checks/fixtures.mjs holds off the lanes.
const SIGNAL_POST = -1.25;
function rodOffsets(w) {
  const xs = [];
  for (let x = -w / 2 + 0.18; x < w / 2; x += 0.31) xs.push(x);
  return xs;
}
function canopyPosts(w, l) {
  const posts = [];
  for (let z = -l / 2 + 0.8; z <= l / 2; z += 5.5) for (const x of [-w / 2 + 0.25, w / 2 - 0.25]) posts.push([x, z]);
  return posts;
}
function placed(item, lx, lz = 0) {
  const c = Math.cos(item.heading ?? 0),
    s = Math.sin(item.heading ?? 0);
  return [item.x + lx * c + lz * s, item.z - lx * s + lz * c];
}
// Ground-level fixtures in world metres. Posts need footing; rods hang to 0.17 m above the road.
export function groundFixtures(data) {
  const fixtures = data.signs.map((item) => ({
    kind: item.type,
    post: true,
    at: placed(item, item.type === 'signal' ? SIGNAL_POST : 0)
  }));
  for (const item of data.structures) {
    if (item.type === 'lamp') fixtures.push({ kind: 'lamp', post: true, at: [item.x, item.z] });
    if (item.type === 'canopy')
      for (const [x, z] of canopyPosts(item.width, item.length))
        fixtures.push({ kind: 'canopy', post: true, at: placed(item, x, z) });
    if (item.type !== 'clearance') continue;
    fixtures.push({ kind: 'clearance', post: true, at: placed(item, -item.width / 2) });
    for (const x of rodOffsets(item.width)) fixtures.push({ kind: 'rod', post: false, at: placed(item, x) });
  }
  return fixtures;
}

function trafficSignal(g, lenses) {
  pole(g, SIGNAL_POST, 2.35, 0, 0.075, 4.7, '#8c9492');
  box(g, -0.1, 4.52, 0, 2.4, 0.07, 0.08, '#929997');
  box(g, 0.57, 4.37, 0.03, 1.19, 0.42, 0.27, '#3d4747');
  for (let i = 0; i < 3; i++) {
    const lens = mesh(
      g,
      new T.CircleGeometry(0.142, 18),
      lenses[i],
      0.21 + i * 0.36,
      4.37,
      0.172
    );
    box(g, lens.position.x, 4.53, 0.22, 0.3, 0.045, 0.18, '#3c4443');
  }
}
function sign(parent, item, lenses) {
  const group = new T.Group();
  group.position.set(item.x, 0, item.z);
  group.rotation.y = item.heading ?? 0;
  parent.add(group);
  const type = item.type;
  if (type === 'signal') {
    // A face at zero rotation points along +Z. A quarter-turn faces X traffic.
    trafficSignal(group, lenses[Math.abs(Math.cos(item.heading)) > 0.5 ? 'z' : 'x']);
    return;
  }
  if (type === 'rail' || type === 'rail-crossing') {
    pole(group, 0, 1.58, 0, 0.07, 3.16, '#d3ac39');
    for (let i = 0; i < 4; i++) pole(group, 0, 0.42 + i * 0.61, 0, 0.072, 0.23, '#333b39');
    for (let d of [-1, 1]) {
      const arm = box(group, 0, 2.72, 0.04, 1.5, 0.17, 0.1, '#e4ae30');
      arm.rotation.z = d * 0.64;
      for (let k of [-1, 1]) {
        const stripe = box(
          group,
          0.48 * k * Math.cos(0.64),
          2.72 + 0.48 * k * d * Math.sin(0.64),
          0.102,
          0.19,
          0.173,
          0.01,
          '#3e403b'
        );
        stripe.rotation.z = d * 0.64;
      }
    }
    return;
  }
  const small = type === 'number' || type === 'marker';
  const h = small ? 2 : 2.14,
    s = small ? 0.47 : 0.72;
  pole(group, 0, h * 0.5, 0, 0.035, h, '#a5aeac');
  mesh(
    group,
    new T.PlaneGeometry(s, s),
    signFace(type, item.label == null ? '' : String(item.label)),
    0,
    h,
    0.04
  );
  // Back uses the same cutout silhouette, with no readable face in the reverse direction.
  const front = signFace(type, item.label == null ? '' : String(item.label));
  const back = front.clone();
  back.color.set('#818b89');
  back.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <map_fragment>',
      '#include <map_fragment>\n diffuseColor.rgb = vec3(0.38,0.41,0.40);'
    );
  };
  const reversed = mesh(group, new T.PlaneGeometry(s, s), back, 0, h, 0.035);
  reversed.rotation.y = PI;
}
let glass;
function windowGlass() {
  if (glass) return glass;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 96;
  const ctx = c.getContext('2d'),
    gradient = ctx.createLinearGradient(0, 0, 24, 96);
  gradient.addColorStop(0, '#779091');
  gradient.addColorStop(0.5, '#546e74');
  gradient.addColorStop(0.51, '#4e6469');
  gradient.addColorStop(1, '#334b50');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 128, 96);
  ctx.fillStyle = '#a8b6af';
  ctx.fillRect(0, 0, 128, 2);
  ctx.fillRect(60, 0, 2, 96);
  ctx.fillStyle = '#91a09f';
  ctx.fillRect(0, 29, 128, 2);
  const map = new T.CanvasTexture(c);
  map.colorSpace = T.SRGBColorSpace;
  glass = new T.MeshLambertMaterial({ map });
  return glass;
}
function structure(parent, item) {
  const g = new T.Group();
  g.position.set(item.x, 0, item.z);
  g.rotation.y = item.heading ?? 0;
  parent.add(g);
  const { type, width: w, length: l, height: h } = item;
  if (type === 'garage') {
    motorPool(g, w, l, h);
    return;
  }
  if (type === 'canopy') {
    box(g, h * 0.02, h, 0, w, 0.23, l, '#b5bbba');
    for (const [x, z] of canopyPosts(w, l)) {
      pole(g, x, h / 2, z, 0.115, h, '#d1cfbd');
      if (x < 0) box(g, 0, h - 0.2, z, w, 0.24, 0.14, '#596361');
    }
    for (let x = -w / 2 + 0.3; x < w / 2; x += 1.5) box(g, x, h - 0.15, 0, 0.09, 0.16, l, '#677170');
    box(g, -w / 2 + 0.54, 0.11, 0, 1.08, 0.22, l, '#b3b1a0');
    const railX = -w / 2 + 0.9;
    beam(g, [railX, 0.91, -l / 2], [railX, 0.91, l / 2], 0.025, '#7d8582');
    for (let z = -l / 2 + 0.45; z < l / 2; z += 2) pole(g, railX, 0.53, z, 0.027, 0.75, '#848e8b');
    // Bay posts carry yellow numerals on the facing and reverse sides.
    for (let j = 0; j < 3; j++) {
      const z = -l / 2 + 0.8 + j * 5.5;
      const face = signFace('number', String(j + 1));
      mesh(g, new T.PlaneGeometry(0.35, 0.35), face, -w / 2 + 0.25, 1.83, z + 0.12);
    }
    for (let z = -l / 2 + 1.4; z < l / 2 - 0.7; z += 0.73) {
      box(g, -w / 2 + 0.35, 0.62, z, 0.46, 0.07, 0.59, '#638481');
      const seat = box(g, -w / 2 + 0.135, 0.82, z, 0.055, 0.36, 0.56, '#658b88');
      seat.rotation.z = 0.14;
      box(g, -w / 2 + 0.35, 0.42, z, 0.11, 0.4, 0.15, '#596461');
    }
    for (let x = -w / 2 + 0.4; x < w / 2; x += 0.52) box(g, x, h - 0.133, 0, 0.07, 0.058, l, '#9a9f98');
    // The boarding line sits 5 m in from the canopy edge, leaving a 2.9 m bay beside the curb line.
    for (const x of [-w / 2 + 5.0, 0.35, w / 2 - 1.0]) box(g, x, 0.013, 0, 0.11, 0.024, l, '#dbdace');
    return;
  }
  if (type === 'clearance') {
    pole(g, -w / 2, h / 2, 0, 0.035, h, '#929e97');
    box(g, 0, h, 0, w, 0.062, 0.065, '#707e76');
    for (const x of rodOffsets(w)) pole(g, x, h * 0.54, 0, 0.016, h * 0.9, '#ceaa43');
    return;
  }
  if (type === 'tower') {
    box(g, 0, h * 0.36, 0, w * 0.66, h * 0.72, l * 0.66, '#d3d2c8');
    box(g, 0, h * 0.76, 0, w, h * 0.24, l, '#849ba2');
    box(g, 0, h * 0.92, 0, w * 1.1, h * 0.12, l * 1.1, '#d7d7cb');
    return;
  }
  if (type === 'obstacle') {
    for (const z of [-l / 2, l / 2]) {
      for (const yy of [0.17, h]) box(g, 0, yy, z, w, 0.055, 0.049, '#aa6335');
      for (let xx = -w / 2; xx <= w / 2; xx += w / 6)
        box(g, xx, h * 0.56, z, 0.035, h * 0.87, 0.045, '#aa6335');
      for (let yy = 0.32; yy < h; yy += 0.16) box(g, 0, yy, z, w, 0.022, 0.023, '#a37650');
      for (const xx of [-w * 0.37, w * 0.37]) box(g, xx, h * 0.85, z * 1.05, 0.095, 0.095, 0.05, '#e8b455');
    }
    for (const x of [-w / 2, w / 2]) box(g, x, 0.12, 0, 0.09, 0.17, l * 1.03, '#695a48');
    return;
  }
  if (type === 'terminal') {
    box(g, 0, h / 2, 0, w, h, l, '#cdc6b4');
    box(g, 0, h, 0, w + 0.45, 0.25, l + 0.45, '#acb0a8');
    for (let z = -l / 2 + 6; z < l / 2; z += 14) {
      box(g, w / 2 + 0.09, h / 2, z, 0.12, h, 0.16, '#a4aba1');
      box(g, w / 2 + 0.09, 0.11, z, 0.36, 0.22, 0.36, '#9e9f92');
    }
    const levels = 3;
    for (let floor = 0; floor < levels; floor++) {
      for (let z = -l / 2 + 1.4; z < l / 2 - 1; z += 2.8) {
        for (const x of [-w / 2, w / 2]) {
          box(g, x, (h * (floor + 0.56)) / levels, z, 0.05, (h * 0.52) / levels, 2.24, windowGlass());
          box(g, x * 1.003, (h * (floor + 0.56)) / levels, z, 0.06, (h * 0.52) / levels, 0.065, '#d1d0c0');
        }
      }
      for (let x = -w / 2 + 1.3; x < w / 2 - 1; x += 2.8)
        for (const z of [-l / 2, l / 2])
          box(g, x, (h * (floor + 0.56)) / levels, z, 2.2, (h * 0.54) / levels, 0.06, windowGlass());
    }
    return;
  }
  if (type === 'lamp') {
    lamp(g, 0, 0);
    return;
  }
}
function lamp(parent, x, z) {
  pole(parent, x, 3.6, z, 0.068, 7.2, '#9ba4a0');
  for (const side of [-1, 1]) {
    beam(parent, [x, 7.1, z], [x + side * 0.61, 7.72, z], 0.042, '#9ba4a0');
    beam(parent, [x + side * 0.61, 7.72, z], [x + side * 1.36, 7.89, z], 0.04, '#9ba4a0');
    box(parent, x + side * 1.45, 7.89, z, 0.47, 0.09, 0.19, '#7c8684');
  }
}

export function bridgeProfile(scale) {
  const zStart = 523 * scale,
    zEnd = 934 * scale,
    topStart = 677 * scale,
    topEnd = 770 * scale;
  const center = (z) => (947.2 + (z / scale - 526) * 0.0535) * scale;
  const half = 23.4 * scale;
  const height = (z) =>
    Math.max(0, Math.min(1, (z - zStart) / (topStart - zStart), (zEnd - z) / (zEnd - topEnd))) * 4.35;
  return { zStart, zEnd, topStart, topEnd, center, half, height };
}
function bridge(parent, scale, asphalt) {
  const { zStart, zEnd, topStart, topEnd, center, half, height } = bridgeProfile(scale);
  const stations = [zStart, topStart, topEnd, zEnd],
    top = [],
    sides = [],
    paintLine = [];
  // Rails begin where the deck clears 0.5 m: courses B and C turn off across the low ramp foot.
  const railFrom = zStart + ((topStart - zStart) * 0.5) / 4.35,
    railTo = zEnd - ((zEnd - topEnd) * 0.5) / 4.35,
    railed = (z) => Math.min(railTo, Math.max(railFrom, z));
  for (let i = 1; i < stations.length; i++) {
    const a = stations[i - 1],
      b = stations[i],
      x0 = center(a),
      x1 = center(b);
    const ya = height(a) + 0.039,
      yb = height(b) + 0.039;
    top.push(
      x0 - half,
      ya,
      a,
      x0 + half,
      ya,
      a,
      x1 + half,
      yb,
      b,
      x0 - half,
      ya,
      a,
      x1 + half,
      yb,
      b,
      x1 - half,
      yb,
      b
    );
    for (const side of [-1, 1]) {
      const s0 = x0 + side * half,
        s1 = x1 + side * half;
      const ba = i === 2 ? ya - 0.41 : 0,
        bb = i === 2 ? yb - 0.41 : 0;
      sides.push(s0, ya, a, s1, yb, b, s1, bb, b, s0, ya, a, s1, bb, b, s0, ba, a);
      const n0 = s0 - side * 0.35,
        n1 = s1 - side * 0.35;
      paintLine.push(
        n0,
        ya + 0.02,
        a,
        n0 + 0.12,
        ya + 0.02,
        a,
        n1 + 0.12,
        yb + 0.02,
        b,
        n0,
        ya + 0.02,
        a,
        n1 + 0.12,
        yb + 0.02,
        b,
        n1,
        yb + 0.02,
        b
      );
      // A continuous steel guardrail and its posts make the crest legible from below.
      const ra = railed(a),
        rb = railed(b),
        r0 = center(ra) + side * half,
        r1 = center(rb) + side * half;
      beam(parent, [r0, height(ra) + 0.919, ra], [r1, height(rb) + 0.919, rb], 0.067, '#aab2ad');
      beam(parent, [r0, height(ra) + 0.449, ra], [r1, height(rb) + 0.449, rb], 0.044, '#a2aaa5');
    }
    for (let z = railed(a); z < railed(b); z += 4.1)
      for (const s of [-1, 1])
        pole(parent, center(z) + s * half, height(z) + 0.46, z, 0.069, 0.92, '#929b94');
  }
  const a = topStart,
    b = topEnd,
    xa = center(a),
    xb = center(b),
    h = height(a) - 0.38;
  sides.push(
    xa - half,
    h,
    a,
    xb - half,
    h,
    b,
    xb + half,
    h,
    b,
    xa - half,
    h,
    a,
    xb + half,
    h,
    b,
    xa + half,
    h,
    a
  );
  surface(parent, top, asphalt);
  surface(parent, sides, paint('#a3a198'));
  surface(parent, paintLine, paint('#dfddd2'));
  // Grade breaks meet solid abutments on both sides of the east-west underpass.
  for (const z of [a, b]) box(parent, center(z), h / 2, z, half * 2, h, 0.42, '#a2a39b');
}

function motorPool(parent, w, l, h) {
  // White service garage and apron opposite the departure canopy: GSI aerial and bay footage.
  const x = 0,
    z = 0;
  box(parent, x, h / 2, z, w, h, l, '#d8d7c9');
  box(parent, x, h + 0.08, z, w + 1.1, 0.24, l + 1.15, '#858e88');
  box(parent, x, h * 0.73, z + l / 2 + 0.1, w, 0.16, 0.21, '#c0c2b5');
  for (let i = 0; i < 9; i++) {
    const xx = x - w / 2 + 4.25 + (i * (w - 8.5)) / 8,
      front = z + l / 2;
    box(parent, xx, h * 0.35, front + 0.03, 6.35, h * 0.69, 0.12, '#a9b5ae');
    box(parent, xx, h * 0.34, front + 0.13, 6.06, h * 0.63, 0.07, '#cbcec3');
    for (let c = 0; c < 3; c++)
      box(parent, xx - 1.42 + c * 1.42, 2.91, front + 0.18, 0.91, 0.48, 0.06, '#738887');
  }
}

function surroundings(parent, s) {
  // Green verge beyond the garage, visible between the glass bays and the road.
  for (let i = 0; i < 16; i++) {
    const xx = (240 + i * 5.6) * s,
      zz = (151 + 3 * Math.sin(i * 0.8)) * s;
    const shrub = mesh(parent, new T.IcosahedronGeometry(1, 0), '#7e905d', xx, 1.2, zz);
    shrub.scale.set(1.6, 1.1, 1.5);
  }
  const rng = randomStream(54129);
  const canopy = new T.DodecahedronGeometry(1, 0);
  const shades = ['#526c4b', '#516847', '#698052', '#617950', '#708553', '#576f4e'];
  function tree(x, z, factor = 1) {
    const ht = (5 + rng() * 7) * factor,
      spread = ht * (0.23 + rng() * 0.12);
    pole(parent, x, ht * 0.27, z, ht * 0.022, ht * 0.52, '#686a58');
    const branch = (dx, dy, dz, r) => {
      const m = mesh(parent, canopy, shades[Math.floor(rng() * shades.length)], x + dx, dy, z + dz);
      m.scale.set(r, r * (1.1 + rng() * 0.34), r);
      m.rotation.y = rng() * PI;
    };
    branch(0, ht * 0.67, 0, spread * 0.98);
    for (let k = 0; k < 5; k++) {
      const a = (k * 2 * PI) / 5 + rng() * 0.4;
      branch(
        Math.cos(a) * spread * 0.56,
        ht * (0.54 + rng() * 0.13),
        Math.sin(a) * spread * 0.56,
        spread * 0.69
      );
    }
  }
  // GSI orthophoto: wooded west edge (+Z), south edge (+X); open apron behind terminal.
  for (let i = 0; i < 80; i++) tree((40 + rng() * 1440) * s, (1048 + rng() * 100) * s);
  for (let i = 0; i < 37; i++) tree((1410 + rng() * 100) * s, (330 + rng() * 760) * s);
  for (let i = 0; i < 60; i++) tree((239 + rng() * 1050) * s, (68 + rng() * 74) * s, 0.92);
  // The band stops at x = -125, west of the garage apron edge (x ≈ -120): no tree on its asphalt.
  for (let i = 0; i < 19; i++) tree((-205 + rng() * 80) * s, (40 + rng() * 1150) * s, 0.86);
}

// Merge static meshes sharing a material. Even the forest and roof frames take one draw per finish.
function batch(group, output, shadows) {
  group.updateMatrixWorld(true);
  const buffers = new Map();
  group.traverse((obj) => {
    if (!obj.isMesh) return;
    const geo = obj.geometry,
      mat = obj.material;
    if (!buffers.has(mat)) buffers.set(mat, { p: [], n: [], uv: [], indices: [] });
    const result = buffers.get(mat),
      off = result.p.length / 3,
      positions = geo.attributes.position;
    const normalMat = new T.Matrix3().getNormalMatrix(obj.matrixWorld),
      v = new T.Vector3();
    for (let i = 0; i < positions.count; i++) {
      v.fromBufferAttribute(positions, i).applyMatrix4(obj.matrixWorld);
      result.p.push(v.x, v.y, v.z);
      v.fromBufferAttribute(geo.attributes.normal, i).applyNormalMatrix(normalMat);
      result.n.push(v.x, v.y, v.z);
      const uv = geo.attributes.uv;
      result.uv.push(uv ? uv.getX(i) : 0, uv ? uv.getY(i) : 0);
    }
    const idx = geo.index;
    for (let i = 0; i < (idx ? idx.count : positions.count); i++)
      result.indices.push(off + (idx ? idx.getX(i) : i));
  });
  for (const [mat, d] of buffers) {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(d.p, 3));
    g.setAttribute('normal', new T.Float32BufferAttribute(d.n, 3));
    g.setAttribute('uv', new T.Float32BufferAttribute(d.uv, 2));
    g.setIndex(d.indices);
    const m = mesh(output, g, mat);
    m.castShadow = shadows;
    m.receiveShadow = true;
  }
}

export function buildWorld(scene, data) {
  const roads = new T.Group(),
    fixtures = new T.Group();
  const asphalt = new T.MeshLambertMaterial({ map: groundTexture(false), side: T.DoubleSide });
  terrain(roads, data, asphalt);
  bridge(fixtures, data.scale, asphalt);
  for (const item of data.structures) structure(fixtures, item);
  const lenses = signalLenses();
  for (const item of data.signs) sign(fixtures, item, lenses.materials);
  surroundings(fixtures, data.scale);
  batch(roads, scene, false);
  batch(fixtures, scene, true);
  return lenses.update;
}
