// The pulse of light, like a comet, that runs along the arrows linked to a box, from the origin to the tip of each
(Arc23 => {
  const { editor } = Arc23;
  const { drawing } = editor;

  // the longest tail, in units of the drawing: on a short arrow it is a quarter of the length
  const TAIL = 80;

  // A comet is drawn as strokes one over the other, all with the same front, so that it is strong there and fades
  // behind: [length, in parts of the tail; width, in widths of the line; opacity; how much lighter or darker, in %]
  const LAYERS = [
    [1, 1.2, 0.3, 10],
    [0.78, 1.35, 0.32, 20],
    [0.58, 1.5, 0.36, 30],
    [0.4, 1.65, 0.45, 45],
    [0.24, 1.85, 0.6, 60],
    [0.1, 2, 1, 75],
  ];
  // the soft light around it, stronger and wider at the front
  const GLOW = [
    [0.7, 2.6, 0.1, 10],
    [0.4, 3.2, 0.12, 25],
    [0.2, 3.8, 0.14, 40],
    [0.08, 4.4, 0.18, 50],
  ];

  const comet = (g, id) => {
    const route = g.querySelector('.hit-path'),
      line = g.querySelector('path:not(.hit-path)'),
      painted = line.closest('[stroke]'),
      width = +painted.getAttribute('stroke-width'),
      length = route.getTotalLength(),
      tail = Math.min(length / 4, TAIL),
      // room for the round ends, so that nothing shows before the start or during the pause
      margin = 4 * width,
      light = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    light.setAttribute('class', 'comet');
    light.setAttribute('fill', 'none');
    light.setAttribute('stroke-linecap', 'round');
    light.setAttribute('stroke-linejoin', 'round');
    light.style.setProperty('--color', painted.getAttribute('stroke'));
    light.dataset.of = id;
    const layer = kind => ([part, wide, opacity, tone]) => {
      const dash = tail * part,
        // the front goes from before the start of the arrow to where the whole tail has passed its tip
        from = dash + margin,
        to = dash - length - tail - margin;
      return `<path class="pulse ${kind}" d="${route.getAttribute('d')}" stroke-width="${(wide * width).toFixed(2)}" stroke-opacity="${opacity}" stroke-dasharray="${dash.toFixed(2)} ${(length + tail + 4 * margin).toFixed(2)}" style="--from:${from.toFixed(2)}px;--to:${to.toFixed(2)}px;--tone:${tone}%"/>`;
    };
    light.innerHTML = GLOW.map(layer('glow')).join('') + LAYERS.map(layer('core')).join('');
    // under the text of the arrow and the space behind it, so that it can be read
    g.insertBefore(light, g.querySelector('rect, text'));
  };

  // how long, in ms, a comet takes to go out, as long as the fading of the rest
  const LEAVE = 150,
    reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

  // fades a comet out while it still runs, so that it does not vanish at once; with the animations of the system off, it
  // does, as the fading does
  const putOut = c => {
    if (reducedMotion.matches) return c.remove();
    c.classList.add('out');
    c.animate({ opacity: [1, 0] }, { duration: LEAVE, fill: 'forwards' }).onfinish = () => c.remove();
  };

  // the comets of the arrows of one box, or of none. The ones already running are left as they are
  const drawPulses = id => {
    const old = drawing.querySelectorAll('.comet:not(.out)');
    if (old.length && old[0].dataset.of === id) return;
    old.forEach(putOut);
    if (!id) return;
    for (const g of drawing.querySelectorAll('.g')) if (g.dataset.a === id || g.dataset.b === id) comet(g, id);
  };

  Object.assign(editor, { drawPulses });
})(globalThis.Arc23);
