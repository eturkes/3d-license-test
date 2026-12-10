// Overlay geometry is camera-fixed. Draw just the lower slice of the windscreen so the road stays visible.
export function createCockpit(canvas) {
  const layer = document.createElement('canvas');
  layer.setAttribute('aria-hidden', 'true');
  Object.assign(layer.style, {
    pointerEvents: 'none',
    position: 'absolute',
    left: 0,
    bottom: 0,
    width: '100%',
    height: '29%'
  });
  canvas.insertAdjacentElement('afterend', layer);
  const ctx = layer.getContext('2d');
  let lastWheel = NaN,
    lastSpeed = NaN;
  return function draw(steer, speed) {
    const w = Math.max(1, Math.round(layer.clientWidth * Math.min(window.devicePixelRatio || 1, 1.4)));
    const h = Math.max(1, Math.round(layer.clientHeight * Math.min(window.devicePixelRatio || 1, 1.4)));
    const wheel = Math.round(steer * 145),
      velocity = Math.round(speed);
    if (layer.width === w && layer.height === h && wheel === lastWheel && velocity === lastSpeed) return;
    if (layer.width !== w || layer.height !== h) {
      layer.width = w;
      layer.height = h;
    } else {
      ctx.clearRect(0, 0, w, h);
    }
    lastWheel = wheel;
    lastSpeed = velocity;
    ctx.save();
    ctx.scale(w / 1200, h / 220);
    function fillPath(path, c) {
      ctx.fillStyle = c;
      ctx.fill(new Path2D(path));
    }
    function gradient(y1, y2, ...stops) {
      const g = ctx.createLinearGradient(0, y1, 0, y2);
      for (const [n, c] of stops) g.addColorStop(n, c);
      return g;
    }
    // Pearl paint, cowl, glazed dash top and the padded upper dash.
    fillPath(
      'M0 151 Q190 126 440 125 Q690 128 943 122 Q1100 114 1200 131 L1200 220 H0Z',
      gradient(111, 161, [0, '#f3f2e6'], [0.48, '#cad9d7'], [0.78, '#94adaf'], [1, '#657678'])
    );
    fillPath('M0 153 Q290 124 567 137 Q950 122 1200 136 V220 H0Z', '#273538');
    fillPath(
      'M0 159 Q355 120 655 144 Q911 124 1200 144 V220 H0Z',
      gradient(129, 209, [0, '#627070'], [0.35, '#4e5b5d'], [0.86, '#394549'], [1, '#263338'])
    );
    fillPath('M0 210 Q190 173 360 180 Q428 146 498 141 Q644 131 707 161 L816 220 H0Z', '#2b383b');
    fillPath(
      'M0 212 Q205 180 366 185 Q431 154 505 148 Q649 140 700 168 L785 220 H0Z',
      gradient(145, 213, [0, '#455355'], [0.24, '#344144'], [1, '#1c292d'])
    );
    fillPath('M400 220 Q438 152 559 152 Q649 148 701 218 Z', '#18262a');
    // Defrost outlets and a narrow highlight at the edge of the dash.
    ctx.strokeStyle = '#29383c';
    ctx.lineWidth = 3;
    for (const [x, y, dx] of [
      [113, 154, 140],
      [810, 146, 118],
      [966, 144, 71]
    ]) {
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + dx, y - 5);
      ctx.stroke();
    }
    for (let k = 0; k < 2; k++) {
      const x = 523 + k * 77,
        y = 203,
        r = 28;
      ctx.beginPath();
      ctx.arc(x, y, r, PI * 0.81, PI * 2.19);
      ctx.strokeStyle = '#798387';
      ctx.lineWidth = 1.7;
      ctx.stroke();
      for (let i = 0; i < 15; i++) {
        const a = PI * (0.81 + (1.38 * i) / 14);
        ctx.beginPath();
        ctx.moveTo(x + (r - 3) * Math.cos(a), y + (r - 3) * Math.sin(a));
        ctx.lineTo(x + (r - (i % 2 ? 5 : 8)) * Math.cos(a), y + (r - (i % 2 ? 5 : 8)) * Math.sin(a));
        ctx.strokeStyle = '#ccd3cb';
        ctx.lineWidth = 1.35;
        ctx.stroke();
      }
      const ang = PI * (0.84 + (k === 0 ? 0.12 + speed * 0.008 : speed * 0.023));
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + 20 * Math.cos(ang), y + 20 * Math.sin(ang));
      ctx.strokeStyle = '#cc8354';
      ctx.lineWidth = 2.3;
      ctx.stroke();
    }
    // The driver's eye is to the right of the bonnet centerline. The wheel stays in front of the driver.
    ctx.translate(593, 272);
    ctx.scale(1, 0.95);
    ctx.rotate((wheel * PI) / 180);
    const g = gradient(-189, 113, [0, '#677071'], [0.18, '#465356'], [0.4, '#29373b'], [1, '#182327']);
    ctx.beginPath();
    ctx.arc(0, 0, 157, 0, PI * 2);
    ctx.strokeStyle = '#182529';
    ctx.lineWidth = 26;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, -1.7, 157, 0, PI * 2);
    ctx.strokeStyle = g;
    ctx.lineWidth = 19.2;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, -1.7, 162.7, -2.69, -0.51);
    ctx.strokeStyle = '#838b8878';
    ctx.lineWidth = 1.25;
    ctx.stroke();
    for (const dir of [-1, 1]) {
      ctx.save();
      ctx.scale(dir, 1);
      fillPath('M41 -24 L146 -50 Q151 -48 149 -36 L56 2Z', '#3c494b');
      fillPath('M47 -19 L145 -48 L144 -43 L63 -15Z', '#707d7c');
      ctx.restore();
    }
    fillPath('M-62 -29 Q-24 -48 40 -36 Q63 -30 69 -14 L54 27 Q0 55 -53 23Z', '#384548');
    ctx.restore();
  };
}
const PI = Math.PI;
