export function createMap(canvas, grounds) {
  const ctx = canvas.getContext('2d');
  const xs = grounds.outer.map((p) => p[0]),
    zs = grounds.outer.map((p) => p[1]);
  const bounds = [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)];
  let backdrop, lastWidth, lastHeight, lastRoute, lastFollow, lastX, lastZ;
  function draw(state, nav, follow) {
    const w = canvas.clientWidth,
      h = canvas.clientHeight;
    if (!w || !h) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const pw = Math.round(w * dpr),
      ph = Math.round(h * dpr);
    if (canvas.width !== pw || canvas.height !== ph) {
      canvas.width = pw;
      canvas.height = ph;
    }
    const [l, t, r, b] = bounds,
      scale = follow ? Math.min(w / 80, h / 47) : Math.min((w - 16) / (r - l), (h - 14) / (b - t));
    const centerX = follow ? state.x : (l + r) / 2,
      centerZ = follow ? state.z : (t + b) / 2;
    const sx = (x) => (x - centerX) * scale + w / 2,
      sy = (z) => (z - centerZ) * scale + h / 2;
    function path(c, points, close = false) {
      c.beginPath();
      points.forEach(([x, z], i) => (i ? c.lineTo(sx(x), sy(z)) : c.moveTo(sx(x), sy(z))));
      if (close) c.closePath();
    }
    if (
      !backdrop ||
      pw !== lastWidth ||
      ph !== lastHeight ||
      lastRoute !== nav.route ||
      lastFollow !== follow ||
      centerX !== lastX ||
      centerZ !== lastZ
    ) {
      backdrop ??= document.createElement('canvas');
      backdrop.width = pw;
      backdrop.height = ph;
      const c = backdrop.getContext('2d');
      c.scale(dpr, dpr);
      c.fillStyle = '#e4e9d9';
      c.fillRect(0, 0, w, h);
      c.strokeStyle = '#d6decc';
      c.lineWidth = 0.6;
      c.beginPath();
      for (let i = sx(0) % (20 * scale); i < w; i += 20 * scale) {
        c.moveTo(i, 0);
        c.lineTo(i, h);
      }
      for (let i = sy(0) % (20 * scale); i < h; i += 20 * scale) {
        c.moveTo(0, i);
        c.lineTo(w, i);
      }
      c.stroke();
      c.lineJoin = 'round';
      c.lineCap = 'round';
      path(c, grounds.outer, true);
      c.fillStyle = '#fbfaf1';
      c.fill();
      c.lineWidth = Math.max(0.55, scale * 0.45);
      c.strokeStyle = '#a7b29f';
      c.stroke();
      if (follow) {
        c.save();
        path(c, grounds.outer, true);
        c.clip();
        c.strokeStyle = '#c1c6b8';
        for (const line of grounds.markings) {
          path(c, line.points);
          c.lineWidth = Math.max(0.5, line.width * scale);
          c.setLineDash(line.dash?.map((x) => x * scale) || []);
          c.stroke();
        }
        c.restore();
      }
      for (const island of grounds.islands) {
        path(c, island, true);
        c.fillStyle = '#c7d1b9';
        c.fill();
        c.stroke();
      }
      path(c, nav.route.points);
      c.strokeStyle = '#cf673d';
      c.lineWidth = Math.max(1.6, 1.28 * scale);
      c.stroke();
      lastWidth = pw;
      lastHeight = ph;
      lastRoute = nav.route;
      lastFollow = follow;
      lastX = centerX;
      lastZ = centerZ;
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(backdrop, 0, 0);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    const end = Math.min(nav.length, nav.distance + 52);
    const upcoming = [nav.atStation(nav.distance)];
    for (let i = nav.index + 1; i < nav.stations.length && nav.stations[i] < end; i++)
      upcoming.push(nav.route.points[i]);
    upcoming.push(nav.atStation(end));
    path(ctx, upcoming);
    ctx.strokeStyle = '#fffbec';
    ctx.lineWidth = Math.max(4.5, 2.9 * scale);
    ctx.stroke();
    ctx.strokeStyle = '#b74413';
    ctx.lineWidth = Math.max(2.7, 1.7 * scale);
    ctx.stroke();
    // Chevrons show the immediate itinerary even where the red line crosses itself.
    const interval = Math.max(9, 14 / scale);
    for (let s = nav.distance + interval; s <= end; s += interval) {
      const a = nav.atStation(s - 1),
        p = nav.atStation(s),
        b = nav.atStation(s + 1);
      ctx.save();
      ctx.translate(sx(p[0]), sy(p[1]));
      ctx.rotate(Math.atan2(b[1] - a[1], b[0] - a[0]));
      const size = Math.max(3, 1.8 * scale);
      ctx.beginPath();
      ctx.moveTo(-size, -size);
      ctx.lineTo(size * 0.4, 0);
      ctx.lineTo(-size, size);
      ctx.strokeStyle = '#94390f';
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.restore();
    }
    const px = sx(state.x),
      py = sy(state.z);
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(state.heading);
    ctx.beginPath();
    ctx.arc(0, 0, 8, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffffb8';
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(7, 0);
    ctx.lineTo(-5.5, 4.7);
    ctx.lineTo(-3.6, 0);
    ctx.lineTo(-5.5, -4.7);
    ctx.closePath();
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = '#174e68';
    ctx.fill();
    ctx.restore();
  }
  return { draw };
}
