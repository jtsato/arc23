// What is on screen: zoom, position, the drawing of the level and its legend.
(Arc23 => {
  const { editor, warnings, legendItems, escapeXml, compose, paint, themesOf } = Arc23;
  const { state, $, drawing, isNarrow, THEME_ICONS, DIRECTIONS, DIRECTION_ICONS } = editor;

  const setView = v => {
    state.view = v;
    drawing.setAttribute('viewBox', v.join(' '));
    $('zoom-level').textContent = Math.round((drawing.clientWidth / v[2]) * 100) + '%';
  };

  // Stops the animation. If it was on its way to another level, arrives there at once
  const stopAnimation = () => {
    cancelAnimationFrame(state.frameRequest);
    const arrive = state.arrive;
    state.arrive = null;
    if (!arrive) return false;
    arrive();
    cancelAnimationFrame(state.frameRequest);
    setView(state.scene.bounds);
    return true;
  };

  const animateTo = (to, ms, done) => {
    cancelAnimationFrame(state.frameRequest);
    state.arrive = null;
    if (matchMedia('(prefers-reduced-motion:reduce)').matches || !ms) {
      setView(to);
      done && done();
      return;
    }
    const a = state.view,
      t0 = performance.now(),
      f = t => {
        const k = Math.min(1, Math.max(0, (t - t0) / ms)),
          e = k * (2 - k);
        setView(a.map((v, i) => v + (to[i] - v) * e));
        if (k < 1) state.frameRequest = requestAnimationFrame(f);
        else {
          state.arrive = null;
          done && done();
        }
      };
    state.arrive = done;
    state.frameRequest = requestAnimationFrame(f);
  };

  // the boxes glide from the old place to the new one, so the change can be followed
  const smoothly = change => {
    const positions = () =>
        new Map([...drawing.querySelectorAll('.n')].map(g => [g.dataset.id, g.getBoundingClientRect()])),
      a = positions(),
      levelBefore = state.level,
      m = change();
    if (state.level !== levelBefore || matchMedia('(prefers-reduced-motion:reduce)').matches) return;
    const k = state.view[2] / drawing.clientWidth;
    drawing.querySelectorAll('.n').forEach(g => {
      const r = a.get(g.dataset.id) || a.get(m?.[g.dataset.id]);
      if (!r) return g.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 380 });
      const q = g.getBoundingClientRect(),
        x = (r.left - q.left) * k,
        y = (r.top - q.top) * k;
      if (Math.hypot(x, y) > 1)
        g.animate([{ transform: `translate(${x}px,${y}px)` }, { transform: 'translate(0,0)' }], {
          duration: 380,
          easing: 'cubic-bezier(.3,0,.2,1)',
        });
    });
    drawing
      .querySelectorAll('.g')
      .forEach(g => g.animate([{ opacity: 0 }, { opacity: 0, offset: 0.6 }, { opacity: 1 }], { duration: 480 }));
  };

  // how much room the legend takes at the bottom; the toolbar and the drawing stop before it
  const legendSpace = () => {
    const h = $('legend').hidden ? 12 : $('canvas').clientHeight - $('legend').offsetTop + 8;
    $('canvas').style.setProperty('--legend-space', h + 'px');
    return Math.max(62, h);
  };

  const updateCanvasClass = () =>
    ($('canvas').className = [state.style === 'sketch' ? state.style : 'c4', state.scene?.theme, state.mode].join(' '));

  // the view that puts bounds in the middle of the free area, between the toolbar, the legend and the panel, if it is open
  function frameView(bounds, withPanel, max = 1.5) {
    const width = drawing.clientWidth || 600,
      height = drawing.clientHeight || 400,
      [left, top, bottom] = state.scene.margins,
      freeWidth = Math.max(80, width - left - (withPanel ? 296 : 10)),
      freeHeight = Math.max(80, height - top - bottom),
      k = Math.max(0.05, Math.min(freeWidth / bounds[2], freeHeight / bounds[3], max));
    return [
      bounds[0] + bounds[2] / 2 - (left + freeWidth / 2) / k,
      bounds[1] + bounds[3] / 2 - (top + freeHeight / 2) / k,
      width / k,
      height / k,
    ];
  }

  const fitView = () => frameView(state.scene.content, !$('panel').hidden && !isNarrow());

  // true while the person has not changed the zoom or the position of the screen
  const isFitted = () =>
    [state.scene.bounds, frameView(state.scene.content, true)].some(q =>
      q.every((v, i) => Math.abs(v - state.view[i]) < 1),
    );

  function build() {
    const direction = state.keptDirection?.level === state.level ? state.keptDirection.d : 'auto';
    state.scene = compose(state.model, state.level, 600, 500, direction, state.style, state.theme);
    updateLegend(); // the height of the legend counts in the free space
    const width = drawing.clientWidth || 600,
      height = drawing.clientHeight || 400,
      [left, top, bottom] = isNarrow() ? [8, 76, legendSpace()] : [98, 10, legendSpace()],
      freeWidth = Math.max(80, width - left - 10),
      freeHeight = Math.max(80, height - top - bottom);
    state.scene = compose(state.model, state.level, freeWidth, freeHeight, direction, state.style, state.theme);
    state.scene.level = state.level;
    state.scene.content = state.scene.bounds;
    state.scene.margins = [left, top, bottom];
    state.scene.bounds = frameView(state.scene.content);
    editor.keepFocus(() => {
      drawing.innerHTML =
        paint(state.scene, state.model, state.level, true) + '<g id="overlay" pointer-events="none"></g>';
    });
    updateCanvasClass();
    // the icon shows the current theme; it goes away when the style has only one
    const otherTheme = themesOf(state.style).find(t => t !== state.scene.theme);
    $('theme').hidden = !otherTheme;
    if (otherTheme) {
      $('theme').innerHTML = THEME_ICONS[state.scene.theme];
      $('theme').title = `Diagram in ${state.scene.theme} theme. Switch to ${otherTheme}`;
      $('theme').ariaLabel = $('theme').title;
    }
    document
      .querySelectorAll('#styles button')
      .forEach(b => b.setAttribute('aria-pressed', b.dataset.style === state.style));
    const path = state.level ? state.level.split('.') : [];
    $('title').textContent = state.model.title || 'Untitled diagram';
    $('levels').innerHTML = ['', ...path.map((_, i) => path.slice(0, i + 1).join('.'))]
      .map(p => {
        const n = escapeXml(p ? state.model.nodes.get(p).title : 'Overview');
        return p === state.level
          ? `<b aria-current="page">${n}</b>`
          : `<button type="button" data-level="${p}">${n}</button>`;
      })
      .join('<i aria-hidden="true">/</i>');
    // drawing again, as when the screen changes size, does not erase the message of an error in the text
    if (!state.errorLine) {
      $('status').className = warnings.length ? 'error' : '';
      $('status').textContent = warnings.length
        ? warnings[0] + '.'
        : state.scene.lost
          ? `${state.scene.lost} ${state.scene.lost > 1 ? 'connections link boxes to the system they are in, so they are' : 'connection links a box to the system it is in, so it is'} not shown.`
          : state.level && !state.model.nodes.get(state.level).kids
            ? 'Nothing here yet. Pick a box from the toolbar.'
            : state.model.nodes.size
              ? 'Code and diagram change together.'
              : 'Pick a box from the toolbar to start.';
    }
    $('auto-arrange').disabled = !editor.hasHints(state.level);
    $('direction').disabled = state.scene.nodes.length < 2;
    $('direction').innerHTML = DIRECTION_ICONS[+state.scene.horizontal];
    $('direction').title =
      `Direction: ${DIRECTIONS[+state.scene.horizontal]}. Switch to ${DIRECTIONS[+!state.scene.horizontal]}`;
    $('direction').ariaLabel = $('direction').title;
    editor.drawOverlay();
  }

  const updateLegend = () => {
    const l = legendItems(state.scene, state.model),
      h = l.map(x => `<span><i style="background:${x.color}"></i>${escapeXml(x.name)}</span>`).join('');
    $('legend').hidden = !l.length;
    if ($('legend-items').innerHTML !== h) $('legend-items').innerHTML = h;
  };

  const toScene = (x, y) => {
    const p = new DOMPoint(x, y).matrixTransform(drawing.getScreenCTM().inverse());
    return [p.x, p.y];
  };

  const zoomBy = (k, cx, cy) => {
    stopAnimation();
    const w = Math.min(state.scene.bounds[2] * 6, Math.max(160, state.view[2] * k));
    k = w / state.view[2];
    setView([cx - (cx - state.view[0]) * k, cy - (cy - state.view[1]) * k, w, state.view[3] * k]);
  };

  const viewCenter = () => [state.view[0] + state.view[2] / 2, state.view[1] + state.view[3] / 2];

  Object.assign(editor, {
    setView,
    animateTo,
    stopAnimation,
    smoothly,
    updateCanvasClass,
    frameView,
    fitView,
    isFitted,
    build,
    toScene,
    zoomBy,
    viewCenter,
  });
})(globalThis.Arc23);
