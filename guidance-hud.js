const arrows = {
  left: 'turn',
  right: 'turn',
  'lane-left': 'lane',
  'lane-right': 'lane',
  'bend-left': 'bend',
  'bend-right': 'bend',
};

export function createGuidanceHUD() {
  const hud = document.getElementById('guidance-hud');
  const toggle = document.getElementById('toggle-guidance');
  const icon = document.getElementById('guidance-icon');
  const glyph = icon.querySelector('use');
  const title = document.getElementById('guidance-title');
  const distance = document.getElementById('guidance-distance');
  const advice = document.getElementById('guidance-advice');
  let available = false;

  function showIfEnabled() {
    const hidden = !available || toggle.getAttribute('aria-pressed') !== 'true';
    if (hud.hidden !== hidden) hud.hidden = hidden;
  }
  toggle.addEventListener('click', () => {
    const enabled = toggle.getAttribute('aria-pressed') !== 'true';
    toggle.setAttribute('aria-pressed', String(enabled));
    toggle.title = enabled ? 'Hide driving guidance' : 'Show driving guidance';
    showIfEnabled();
  });

  function draw(cue, paused) {
    available = Boolean(cue) && !paused;
    showIfEnabled();
    if (!cue) return;

    if (hud.dataset.icon !== cue.icon) {
      hud.dataset.icon = cue.icon;
      glyph.setAttribute('href', '#guide-' + (arrows[cue.icon] ?? cue.icon));
      icon.classList.toggle('mirrored', cue.icon.endsWith('left'));
    }
    if (hud.dataset.tone !== cue.tone) hud.dataset.tone = cue.tone;
    if (title.textContent !== cue.title) title.textContent = cue.title;
    if (advice.textContent !== cue.advice) advice.textContent = cue.advice;
    const omitDistance = !Number.isFinite(cue.distance);
    if (distance.hidden !== omitDistance) distance.hidden = omitDistance;
    if (!omitDistance) {
      const step = cue.distance > 30 ? 5 : 1;
      const metres = Math.round(cue.distance / step) * step;
      const label = metres > 0 ? metres + ' m' : 'Now';
      if (distance.textContent !== label) distance.textContent = label;
    }
  }
  return { draw };
}
