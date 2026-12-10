// Track distance along the ordered line, not just the nearest road. Several legs
// use the same junction, and the finish is only a few metres from the start.
export function createNavigator(route) {
  const { points } = route;
  const stations = [0];
  for (let i = 1; i < points.length; i++) {
    stations.push(
      stations[i - 1] + Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1])
    );
  }
  const length = stations.at(-1);
  let distance = 0,
    index = 0,
    travelled = 0;
  let lastPosition = points[0];

  function update({ x, z, heading }) {
    const step = Math.hypot(x - lastPosition[0], z - lastPosition[1]);
    if (step < 0.001) return;
    lastPosition = [x, z];
    travelled += step;
    const limit = distance + Math.min(65, travelled * 1.35 + 2);
    let bestDistance = distance,
      bestError = 4.8 ** 2;
    for (let i = index; i + 1 < points.length && stations[i] <= limit; i++) {
      const [ax, az] = points[i],
        [bx, bz] = points[i + 1];
      const dx = bx - ax,
        dz = bz - az,
        span = stations[i + 1] - stations[i];
      if (!span || (dx * Math.cos(heading) + dz * Math.sin(heading)) / span < 0.1) continue;
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (span * span)));
      const station = stations[i] + span * t;
      if (station < distance || station > limit) continue;
      const error = (x - ax - dx * t) ** 2 + (z - az - dz * t) ** 2;
      if (error < bestError) {
        bestDistance = station;
        bestError = error;
      }
    }
    if (bestDistance > distance) {
      travelled = Math.max(0, travelled - (bestDistance - distance));
      distance = bestDistance;
      while (index < points.length - 2 && stations[index + 1] <= distance) index++;
    }
  }
  function atStation(s) {
    let lo = 0,
      hi = stations.length - 1;
    while (hi - lo > 1) {
      const m = (lo + hi) >> 1;
      if (stations[m] <= s) lo = m;
      else hi = m;
    }
    const t = Math.max(0, Math.min(1, (s - stations[lo]) / (stations[hi] - stations[lo] || 1)));
    const a = points[lo],
      b = points[hi];
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  }
  return {
    route,
    stations,
    length,
    atStation,
    atFinish(car) {
      const [x, z] = points.at(-1);
      return distance >= length - 1.6 && car.speed === 0 && Math.hypot(car.x - x, car.z - z) <= 3;
    },
    update,
    get distance() {
      return distance;
    },
    get index() {
      return index;
    },
  };
}
