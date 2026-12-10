// Practice timing, not the timing of the real Teine lights. Axis = direction of travel.
const greenSeconds = 16;
const yellowSeconds = 3;
const clearanceSeconds = 2;
const halfCycle = greenSeconds + yellowSeconds + clearanceSeconds;

export function signalAspect(axis, seconds) {
  const offset = axis === 'z' ? halfCycle : 0;
  const t = (seconds + offset) % (2 * halfCycle);
  if (t < greenSeconds) return 'green';
  if (t < greenSeconds + yellowSeconds) return 'yellow';
  return 'red';
}
