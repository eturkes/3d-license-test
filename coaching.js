import { signalAspect } from './signals.js';

const controlKinds = new Set(['stop', 'rail', 'signal', 'finish']);
const indicatorKinds = new Set(['turn', 'lane']);
const join = (...parts) => parts.filter(Boolean).join(' ');

function cue(icon, title, distance, advice, tone = 'normal') {
  return { icon, title, distance, advice, tone };
}

function onItinerary(nav, car) {
  const [x, z] = nav.atStation(nav.distance);
  const before = nav.atStation(nav.distance - 0.6);
  const after = nav.atStation(nav.distance + 0.6);
  const heading = Math.atan2(after[1] - before[1], after[0] - before[0]);
  return Math.hypot(car.x - x, car.z - z) < 6 && Math.cos(car.heading - heading) > -0.25;
}

function iconFor(event) {
  if (!event.direction) return 'straight';
  if (event.kind === 'lane' || event.kind === 'bend') return event.kind + '-' + event.direction;
  return event.direction;
}

function signalTip(event, indicator, move) {
  if (!event) return '';
  const side = event.direction;
  if (indicator === side) return 'Keep the ' + side + ' signal on.';
  const next = event !== move ? ' for the next ' + (event.kind === 'lane' ? 'lane change' : 'turn') : '';
  return 'Signal ' + side + ' now (' + (side === 'left' ? 'Q' : 'E') + ')' + next + '.';
}

// All distances use the same ordered itinerary as the minimap. The pose check prevents
// showing an old turn or traffic-light instruction after the driver has left that leg.
export function createCoach(nav, events) {
  const moves = events.filter((e) => !controlKinds.has(e.kind));
  const controls = events.filter((e) => controlKinds.has(e.kind));
  const signaledMoves = moves.filter((e) => indicatorKinds.has(e.kind));
  const served = new Set();

  function read(car, indicator = null, completed = false) {
    if (completed) return cue('finish', 'Course complete', null, 'Parked at the departure bay.');
    if (!onItinerary(nav, car)) {
      return cue(
        'rejoin',
        'Rejoin the marked route',
        null,
        'Use the map to return to the highlighted section and face its arrows.',
        'caution'
      );
    }
    const s = nav.distance,
      speed = car.speed;
    if (s < 4) {
      return cue(
        'straight',
        'Leave the departure bay',
        null,
        (indicator === 'right' ? 'Right signal on.' : 'Signal right (E).') +
          ' Check beside you, then move off gently when clear.'
      );
    }

    // Hold the current arrow through a maneuver. Do not preview the opposite direction
    // halfway through a crank or cycle between unrelated passes through the same junction.
    const active = moves.findLast((e) => e.at <= s && s < e.end);
    const next = moves.find((e) => e.at > s);
    const onHill = active?.pace === 'hill';
    const move = onHill && next && next.at - s <= 30 ? next : (active ?? next);
    const gap = move ? Math.max(0, move.at - s) : Infinity;
    const indicating = signaledMoves.find((e) => {
      const start = e.at - (e.kind === 'lane' ? 3 * speed : 30);
      return s >= start && s < e.end;
    });
    const signal = signalTip(indicating, indicator, move);
    const control = controls.find((e) => s <= e.at + 0.5 && !served.has(e));
    const toLine = control ? control.at - s : Infinity;
    // Comfortable braking for a suggestion, not a legal stopping-distance table.
    const braking = speed * 0.8 + speed ** 2 / (2 * 2.8);
    const controlNear = toLine <= Math.max(26, braking + 6);
    const needsDirectionFirst =
      move &&
      move.kind !== 'straight' &&
      move.at < (control?.at ?? Infinity) - 4 &&
      s < move.end &&
      toLine > 9;
    let crossingAdvice = '';
    if (control && controlNear) {
      const distance = Math.max(0, toLine);
      if (control.kind === 'finish') {
        if (!needsDirectionFirst) {
          return cue(
            'finish',
            'Stop at the departure bay',
            distance,
            'Ease off and stop at the end of the marked route.',
            'caution'
          );
        }
      } else if (control.kind === 'signal') {
        const aspect = signalAspect(control.axis, car.signalTime);
        if (aspect !== 'green' && !needsDirectionFirst) {
          // Yellow does not mean brake abruptly or race the light.
          const tooClose = aspect === 'yellow' && speed > 0 && braking > distance;
          if (tooClose) {
            return cue(
              move?.kind === 'turn' ? iconFor(move) : 'straight',
              'Yellow light',
              distance,
              join(signal, 'Stop if you can do so safely. Otherwise clear the junction.'),
              'caution'
            );
          }
          return cue(
            'stop',
            aspect === 'red' ? 'Red light · stop at the line' : 'Yellow light · stop if safe',
            distance,
            join(
              signal,
              speed === 0 && toLine < 3 ? 'Wait here for green.' : 'Brake before the stop line.'
            ),
            'stop'
          );
        }
        if (aspect === 'green') {
          crossingAdvice =
            speed > 4.2 ? 'Ease off and check the crossing.' : 'Check the crossing before entering.';
        } else crossingAdvice = 'Prepare to stop at the light.';
      } else {
        if (toLine <= 2 && speed === 0) served.add(control);
        if (!served.has(control) && !needsDirectionFirst) {
          const advice =
            toLine > 3 && speed === 0
              ? 'Ease forward to the stop line.'
              : 'Bring the car to a full stop before the line.';
          return cue('stop', control.label, distance, join(signal, advice), 'stop');
        }
        crossingAdvice =
          control.kind === 'rail'
            ? 'Prepare to stop before the railway.'
            : 'Prepare to stop at the sign.';
      }
    }

    const released = controls.find((e) => served.has(e) && s <= Math.max(e.at + 3, e.end ?? e.at));
    if (released?.kind === 'stop' && move?.kind === 'turn' && gap <= 14) {
      return cue(
        iconFor(move),
        move.label,
        gap || null,
        join(signal, 'Check both ways. Move off when clear.'),
        'caution'
      );
    }
    if (released) {
      return cue(
        released.kind === 'rail' ? 'rail' : 'straight',
        released.kind === 'rail' ? 'Check the railway' : 'Check the junction',
        null,
        join(
          signal,
          released.kind === 'rail'
            ? 'Look and listen both ways. Cross when clear.'
            : 'Check both ways. Move off when clear.'
        ),
        'caution'
      );
    }

    const narrow = moves.some((e) => s >= e.at && s < e.slowUntil);
    const upcomingNarrow = move?.slowUntil !== undefined;
    const lineAhead = toLine < Math.max(40, braking + 12);
    const preview = Math.max(move?.approachLane ? 55 : 40, braking + 12);
    if (move && (gap <= preview || indicating === move)) {
      let pace = '';
      const approaching = gap < Math.max(15, braking + 7);
      if (onHill || move.pace === 'hill') {
        pace =
          speed > 4.2
            ? 'Ease off before the crest. Control your speed downhill.'
            : 'Keep a low, steady speed over the crest.';
      } else if (move.approachLane && gap > 30 && !indicating) {
        const side = move.approachLane;
        return cue(
          'lane-' + side,
          'Set up for the ' + side + ' turn',
          gap,
          'Use the ' + side + ' lane. If you need to move over, check and signal first.'
        );
      } else if (narrow || (upcomingNarrow && approaching)) {
        pace = speed > 2.3 ? 'Slow to a walking pace.' : 'Use a walking pace through the narrow road.';
      } else if (move.kind === 'lane') {
        if (!indicating && gap > 0)
          pace = 'Check beside you. Signal about 3 seconds before moving over.';
        else if (speed > 7) pace = 'Ease off. Check your blind spot before moving over.';
        else if (gap > 0) pace = 'Check your blind spot before moving over.';
        else pace = 'Allow about 3 seconds of signal before moving over.';
      } else if (move.kind === 'turn' || move.kind === 'bend') {
        pace = approaching && speed > 4.2 ? 'Slow down before steering.' : 'Follow the marked lane.';
      } else {
        pace = 'Hold your lane.';
      }
      return cue(
        iconFor(move),
        move.label,
        gap > 0 ? gap : null,
        join(signal, crossingAdvice || pace),
        crossingAdvice || narrow || (approaching && speed > 4.2) ? 'caution' : 'normal'
      );
    }

    let advice;
    if (lineAhead) {
      const reminder = {
        rail: 'Ease off for the railway crossing.',
        finish: 'Ease off as you approach the bay.',
        stop: 'Ease off for the stop sign.',
        signal: 'Watch the central traffic light.',
      };
      advice = crossingAdvice || reminder[control.kind];
    } else if (speed < 6.9) advice = 'Build speed gently toward 25 km/h on the clear straight.';
    else if (speed > 8.5) advice = 'Ease off toward a practice pace of 25–30 km/h.';
    else advice = 'Keep a steady speed and hold your lane.';
    if (indicator && !signal)
      advice = 'Cancel the ' + indicator + ' signal when the maneuver is complete. ' + advice;
    return cue('straight', 'Continue straight', null, join(signal, advice));
  }
  return { read };
}
