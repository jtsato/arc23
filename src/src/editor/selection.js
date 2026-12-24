// What is selected, and the outlines drawn over the diagram.
(Arc23 => {
  const { editor, BOX_WIDTH, BOX_HEIGHT } = Arc23;
  const { state, $, drawing, animateTo, isNarrow, fitView, isFitted } = editor;

  const sceneBox = id => state.scene.nodes.find(n => n.id === id);

  // the chosen boxes: one (type box) or several (type boxes)
  const selectedIds = () =>
    state.selection?.type === 'box'
      ? [state.selection.id]
      : state.selection?.type === 'boxes'
        ? state.selection.ids
        : [];

  const selectIds = l =>
    l.length > 1 ? select({ type: 'boxes', ids: l }) : l.length ? select({ type: 'box', id: l[0] }) : clearSelection();

  const selectedArrow = () =>
    state.selection?.type === 'arrow'
      ? state.scene.edges.find(e => e.rels.some(r => r.line === state.selection.line))
      : null;

  let focusedBox;

  // Animate arrows, in the Preferences: until the person chooses, it follows the system
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  let animateChoice = '';
  try {
    animateChoice = localStorage.getItem('animate-arrows-v1') || '';
  } catch {}

  const animatesArrows = () => (animateChoice ? animateChoice === 'on' : !reducedMotion.matches);

  const setAnimateArrows = on => {
    animateChoice = on ? 'on' : 'off';
    try {
      localStorage.setItem('animate-arrows-v1', animateChoice);
    } catch {}
    runDots();
  };

  // little dots run along the arrows of the box under the mouse, or focused by the keyboard, in the direction of each
  // connection. With anything selected, nothing moves
  const runDots = () => {
    const id = state.drag || state.selection || !animatesArrows() ? null : focusedBox,
      dotted = drawing.querySelectorAll('.flow');
    if (dotted.length && dotted[0].dataset.of === id) return;
    dotted.forEach(p => p.remove());
    if (!id) return;
    for (const g of drawing.querySelectorAll('.g')) {
      if (g.dataset.a !== id && g.dataset.b !== id) continue;
      const line = g.querySelector('path:not(.hit-path)'),
        dots = line.cloneNode();
      dots.removeAttribute('stroke-dasharray');
      dots.setAttribute('class', 'flow');
      dots.dataset.of = id;
      line.after(dots);
    }
  };

  function drawOverlay(extra = '') {
    const overlay = $('overlay');
    if (!overlay) return;
    runDots();
    let html = '';
    const outline = (id, c) => {
      const n = sceneBox(id);
      return n
        ? `<rect x="${n.x - 9}" y="${n.y - 9}" width="${BOX_WIDTH + 18}" height="${BOX_HEIGHT + 18}" rx="16" fill="none" stroke="${c}" stroke-width="2.5"/>`
        : '';
    };
    for (const i of selectedIds()) html += outline(i, '#4a9ae0');
    if (state.found) html += outline(state.found, '#e8590c');
    const arrow = selectedArrow();
    if (arrow)
      html +=
        `<path d="M${arrow.pts.map(p => p.map(v => v.toFixed(1)).join(' ')).join('L')}" fill="none" stroke="#4a9ae0" stroke-opacity=".45" stroke-width="9" stroke-linecap="round"/>` +
        (extra
          ? ''
          : [
              ['a', arrow.pts[0]],
              ['b', arrow.pts[arrow.pts.length - 1]],
            ]
              .map(
                ([k, p]) =>
                  `<circle class="handle" data-end="${k}" cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="${(8 * Math.max(0.9, state.view[2] / (drawing.clientWidth || 1))).toFixed(1)}" fill="#ffffff" stroke="#4a9ae0" stroke-width="3"><title>Drag to another box</title></circle>`,
              )
              .join(''));
    if (state.linkFrom) html += outline(state.linkFrom, '#e8590c');
    overlay.innerHTML = html + extra;
  }

  function clearSelection() {
    state.selection = null;
    state.newBox = '';
    $('panel').hidden = true;
    drawOverlay();
    if (state.model) editor.highlight();
  }

  function select(s, focusField) {
    state.selection = s;
    if (s.id !== state.newBox) state.newBox = '';
    editor.renderPanel();
    drawOverlay();
    editor.highlight();
    editor.scrollToSelection();
    const n = s.type === 'box' && sceneBox(s.id),
      rightEdge = n
        ? n.x + BOX_WIDTH + 14
        : selectedArrow()
          ? Math.max(...selectedArrow().pts.map(p => p[0]), selectedArrow().labelAt[0] + 75)
          : 0;
    if (rightEdge && !isNarrow()) {
      const k = state.view[2] / drawing.clientWidth,
        limit = state.view[0] + (drawing.clientWidth - 300) * k,
        d = rightEdge - limit;
      // after adding or connecting, the drawing was rearranged: centers it in the area the panel left free
      if (focusField && isFitted()) animateTo(fitView(), 160);
      else if (d > 0) animateTo(isFitted() ? fitView() : [state.view[0] + d, ...state.view.slice(1)], 160);
    }
    if (focusField) {
      const i = $('panel').querySelector('input');
      i?.focus();
      i?.select();
    }
  }

  const focusBox = id => {
    if (state.selection || state.linkFrom) id = undefined;
    if (focusedBox === id) return;
    focusedBox = id;
    const near = new Set([id]);
    drawing.querySelectorAll('.g').forEach(g => {
      const on = !id || g.dataset.a === id || g.dataset.b === id;
      g.classList.toggle('faded', !on);
      if (on) {
        near.add(g.dataset.a);
        near.add(g.dataset.b);
      }
    });
    drawing.querySelectorAll('.n').forEach(n => n.classList.toggle('faded', !!id && !near.has(n.dataset.id)));
    runDots();
  };

  reducedMotion.addEventListener('change', runDots);

  drawing.addEventListener('pointerleave', () => focusBox());

  // whoever goes through the boxes with the keyboard sees the same
  drawing.addEventListener('focusin', e => {
    if (e.target.matches('.n:focus-visible')) focusBox(e.target.dataset.id);
  });

  drawing.addEventListener('focusout', () => focusBox());

  Object.assign(editor, {
    sceneBox,
    selectedIds,
    selectIds,
    selectedArrow,
    drawOverlay,
    clearSelection,
    select,
    focusBox,
    animatesArrows,
    setAnimateArrows,
  });
})(globalThis.Arc23);
