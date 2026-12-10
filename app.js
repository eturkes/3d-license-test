import { createNavigator } from './navigation.js';
import { createMap } from './minimap.js';
import { createCoach } from './coaching.js';
import { createGuidanceHUD } from './guidance-hud.js';
import { courseEvents } from './data/maneuvers.js';

const $ = (id) => document.getElementById(id);
const icon = (name) => '<svg aria-hidden="true"><use href="#ic-' + name + '"/></svg>';
async function start() {
  const [{ createScene }, { grounds }, { routes }] = await Promise.all([
    import('./scene.js'),
    import('./data/grounds.js'),
    import('./data/routes.js'),
  ]);
  const sim = createScene($('world'), grounds);
  const map = createMap($('map-canvas'), grounds);
  const guidance = createGuidanceHUD();
  const pickers = [...document.querySelectorAll('[data-course]')];
  const held = new Set();
  const controls = {
    accelerate: ['KeyW', 'ArrowUp'],
    brake: ['KeyS', 'ArrowDown'],
    left: ['KeyA', 'ArrowLeft'],
    right: ['KeyD', 'ArrowRight'],
  };
  const keys = new Set(Object.values(controls).flat());
  const pressed = (codes) => Number(codes.some((code) => held.has(code)));
  const caps = new Map([...document.querySelectorAll('kbd')].map((el) => [el.textContent, el]));
  const symbols = { ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→' };
  let nav,
    coach,
    indicator = null,
    paused = false,
    started = false,
    completed = false,
    notesWerePaused = false,
    dirty = true;
  function release() {
    held.clear();
    for (const cap of caps.values()) cap.classList.remove('held');
  }
  function setPause(value) {
    paused = value;
    release();
    dirty = true;
    $('pause-layer').hidden = !value || $('course-notes').open;
    $('pause').innerHTML =
      icon(value ? 'play' : 'pause') + '<span>' + (value ? 'Resume' : 'Pause') + '</span>';
    $('drive-status').textContent = value ? 'Paused' : 'Driver’s seat';
    if (value && !$('course-notes').open) $('resume').focus({ preventScroll: true });
  }
  function setIndicator(side) {
    indicator = side;
    const lamp = $('active-indicator');
    lamp.hidden = !side;
    lamp.textContent = !side ? '' : side === 'left' ? '←' : '→';
    lamp.setAttribute('aria-label', side ? side + ' turn signal on' : 'Turn signal off');
    dirty = true;
  }
  function choose(id) {
    const route = routes.find((r) => r.id === id);
    nav = createNavigator(route);
    coach = createCoach(nav, courseEvents(nav));
    setIndicator(null);
    const [[x, z], [nx, nz]] = route.points;
    sim.reset({ x, z, heading: Math.atan2(nz - z, nx - x) });
    started = false;
    completed = false;
    setPause(false);
    for (const b of pickers) b.setAttribute('aria-pressed', String(b.dataset.course === id));
    $('map-id').textContent = id;
    $('notes-course').textContent = 'Course ' + id;
    $('itinerary').replaceChildren(
      ...route.cues.map((cue) => {
        const item = document.createElement('li');
        item.textContent = cue.label;
        return item;
      })
    );
    refresh();
  }
  function refresh() {
    const s = sim.getState();
    sim.render();
    map.draw(s, nav, $('follow-car').getAttribute('aria-pressed') === 'true');
    const speed = Math.round(s.speed * 3.6);
    if ($('speed-value').value !== String(speed)) $('speed-value').value = String(speed);
    if (nav.atFinish(s)) completed = true;
    guidance.draw(coach.read(s, indicator, completed), paused);
    const pct = completed ? 100 : Math.min(99, Math.floor((100 * nav.distance) / nav.length));
    $('progress-number').value = pct + '%';
    $('route-progress').value = pct;
    const cue = nav.route.cues.findLast((c) => c.index <= nav.index);
    $('cue-caption').textContent = completed ? 'Course complete' : 'Route section';
    $('next-label').textContent = completed ? 'Back at the departure bay' : cue.label;
    dirty = false;
  }
  for (const b of pickers)
    b.addEventListener('click', () => {
      if (nav.route.id !== b.dataset.course) choose(b.dataset.course);
    });
  $('restart').addEventListener('click', () => choose(nav.route.id));
  $('pause').addEventListener('click', () => setPause(!paused));
  $('resume').addEventListener('click', () => setPause(false));
  $('notes').addEventListener('click', () => {
    notesWerePaused = paused;
    $('course-notes').showModal();
    setPause(true);
  });
  $('close-notes').addEventListener('click', () => $('course-notes').close());
  $('course-notes').addEventListener('close', () => setPause(notesWerePaused));
  $('course-notes').addEventListener('click', (e) => {
    if (e.target === $('course-notes')) {
      const r = e.target.getBoundingClientRect();
      if (e.clientX < r.left || e.clientY < r.top || e.clientX > r.right || e.clientY > r.bottom)
        e.target.close();
    }
  });
  const follow = $('follow-car');
  follow.addEventListener('click', () => {
    const active = follow.getAttribute('aria-pressed') === 'false';
    follow.setAttribute('aria-pressed', String(active));
    follow.title = active ? 'Show whole course' : 'Zoom to car';
    follow.setAttribute('aria-label', follow.title);
    dirty = true;
  });
  const expand = $('expand-map');
  expand.addEventListener('click', () => {
    const large = expand.closest('aside').classList.toggle('expanded');
    expand.setAttribute('aria-pressed', String(large));
    expand.title = large ? 'Reduce map' : 'Enlarge map';
    expand.setAttribute('aria-label', expand.title);
    expand.innerHTML = icon(large ? 'shrink' : 'expand');
    dirty = true;
  });
  window.addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey || $('course-notes').open) return;
    if (e.code === 'KeyP' || e.code === 'Escape') {
      e.preventDefault();
      if (!e.repeat) setPause(!paused);
      return;
    }
    if (e.code === 'KeyQ' || e.code === 'KeyE') {
      e.preventDefault();
      if (!paused && !e.repeat) {
        const side = e.code === 'KeyQ' ? 'left' : 'right';
        setIndicator(indicator === side ? null : side);
      }
      return;
    }
    if (!keys.has(e.code)) return;
    e.preventDefault();
    if (paused) return;
    held.add(e.code);
    caps.get(symbols[e.code] || e.code.slice(3))?.classList.add('held');
  });
  window.addEventListener('keyup', (e) => {
    held.delete(e.code);
    caps.get(symbols[e.code] || e.code.slice(3))?.classList.remove('held');
  });
  function onFocusLoss() {
    release();
    if (started && !paused) setPause(true);
  }
  window.addEventListener('blur', onFocusLoss);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) onFocusLoss();
  });
  new ResizeObserver(() => {
    dirty = true;
  }).observe(document.querySelector('.viewport'));
  choose('A');
  let prev = performance.now();
  function frame(now) {
    const dt = Math.min((now - prev) / 1000, 0.12);
    prev = now;
    const throttle = pressed(controls.accelerate);
    const brake = pressed(controls.brake);
    const steer = pressed(controls.right) - pressed(controls.left);
    if (!paused && sim.step(dt, { throttle, brake, steer })) {
      nav.update(sim.getState());
      started ||= !!throttle;
      dirty = true;
    }
    if (dirty) refresh();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}
start().catch((error) => {
  console.error(error);
  $('failure').textContent =
    'The driving view could not start. Use the local server and a browser that supports WebGL 2. ' +
    error.message;
  $('failure').hidden = false;
});
