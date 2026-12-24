// What is selected, and the outlines drawn over the diagram.
(Arc23 => {
  const { editor, BOX_WIDTH, BOX_HEIGHT } = Arc23;
  const { state, $, drawing, animateTo, isNarrow, fitView, isFitted, t } = editor;

  const sceneBox = id => state.scene.nodes.find(n => n.id === id),
    boxElement = id => drawing.querySelector(`.n[data-id="${id}"]`);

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

  // the origin of a connection that was last drawn: a new one, or a selection, ends the mark of the search
  let drawnLink = null,
    focusedBox,
    // the box with the focus of the keyboard, which gets a ring
    ringedBox;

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
    runPulses();
  };

  // a pulse of light runs along the arrows of the box under the mouse, or focused by the keyboard (pulse.js). With
  // anything selected, nothing moves
  const runPulses = () => editor.drawPulses(state.drag || state.selection || !animatesArrows() ? null : focusedBox);

  function drawOverlay(extra = '') {
    const overlay = $('overlay');
    if (!overlay) return;
    runPulses();
    if (state.linkFrom && state.linkFrom !== drawnLink) state.found = '';
    drawnLink = state.linkFrom;
    let html = '';
    // each state has its own outline, told apart without the color: solid, double and dashed
    const ring = (n, mark, gap, c, width, dash = '') =>
        `<rect class="${mark}" x="${n.x - gap}" y="${n.y - gap}" width="${BOX_WIDTH + 2 * gap}" height="${BOX_HEIGHT + 2 * gap}" rx="${gap + 7}" fill="none" stroke="${c}" stroke-width="${width}"${dash && ` stroke-dasharray="${dash}"`}/>`,
      outline = (id, draw) => {
        const n = sceneBox(id);
        return n ? draw(n) : '';
      };
    // the origin of a connection may be the selected box: then only the dashes are drawn
    for (const i of selectedIds())
      if (i !== state.linkFrom) html += outline(i, n => ring(n, 'mark-selected', 9, '#4a9ae0', 2.5));
    // a search may find the box that is already the origin or the selected one, which keeps its own outline
    if (state.found && state.found !== state.linkFrom && !selectedIds().includes(state.found))
      html += outline(state.found, n => ring(n, 'mark-found', 9, '#e8590c', 2.5) + ring(n, 'mark-found', 17, '#e8590c', 2.5));
    const ringed = ringedBox && sceneBox(ringedBox);
    if (ringed)
      html += `<rect class="focus-ring" x="${ringed.x - 15}" y="${ringed.y - 15}" width="${BOX_WIDTH + 30}" height="${BOX_HEIGHT + 30}" rx="20"/>`;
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
                  `<circle class="handle" data-end="${k}" cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="${(8 * Math.max(0.9, state.view[2] / (drawing.clientWidth || 1))).toFixed(1)}" fill="#ffffff" stroke="#4a9ae0" stroke-width="3"><title>${t('drop.handle')}</title></circle>`,
              )
              .join(''));
    if (state.linkFrom) html += outline(state.linkFrom, n => ring(n, 'mark-link', 9, '#e8590c', 3, '16 10'));
    // the box of the marked row of the connected boxes: the double outline of "this one", outside one it already has
    const to = state.linked?.to;
    if (to) {
      const gap = to === state.linkFrom || selectedIds().includes(to) ? 17 : 9;
      html += outline(to, n => ring(n, 'mark-linked', gap, '#e8590c', 2.5) + ring(n, 'mark-linked', gap + 8, '#e8590c', 2.5));
    }
    overlay.innerHTML = html + extra;
  }

  function clearSelection() {
    // whoever opened the panel with Enter goes back to the box
    const back = state.panelFromKeyboard && $('panel').contains(document.activeElement) && state.selection?.id;
    state.panelFromKeyboard = false;
    state.selection = null;
    state.newBox = '';
    $('panel').hidden = true;
    drawOverlay();
    if (state.model) editor.highlight();
    if (back) boxElement(back)?.focus({ preventScroll: true });
  }

  function select(s, focusField) {
    state.selection = s;
    state.found = '';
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
    // with its list of connected boxes open, the box stays as with the focus, wherever the mouse goes
    if (state.linked) id = state.linked.from;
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
    runPulses();
  };

  reducedMotion.addEventListener('change', runPulses);

  drawing.addEventListener('pointerleave', () => focusBox());

  // whoever goes through the boxes with the keyboard sees the same
  const holdBox = id => {
    ringedBox = id;
    focusBox(id);
    drawOverlay();
  };
  const leaveBox = () => {
    ringedBox = null;
    focusBox();
    drawOverlay();
  };

  drawing.addEventListener('focusin', e => {
    if (!e.target.matches('.n:focus-visible')) return;
    holdBox(e.target.dataset.id);
    if (!state.rebuilding) showBox(ringedBox);
  });

  // the list of connected boxes takes the focus without leaving the box
  drawing.addEventListener('focusout', e => {
    if (e.relatedTarget?.id !== 'linked') leaveBox();
  });

  // moves the screen just enough for the whole box to show, away from the toolbar, the legend and the panel
  const showBox = (id, ms = 160) => {
    const n = sceneBox(id),
      k = state.view[2] / drawing.clientWidth,
      [left, top, bottom] = state.scene.margins,
      right = !$('panel').hidden && !isNarrow() ? 296 : 10,
      // a box larger than the free area shows its beginning
      move = (at, from, size, start, end, total) =>
        Math.min(from - 20 - start * k, Math.max(from + size + 20 - (total - end) * k, at)),
      x = move(state.view[0], n.x, BOX_WIDTH, left, right, drawing.clientWidth),
      y = move(state.view[1], n.y, BOX_HEIGHT, top, bottom, drawing.clientHeight);
    if (x !== state.view[0] || y !== state.view[1]) animateTo([x, y, state.view[2], state.view[3]], ms);
  };

  // the closest box on one side of another, linked or not. One in line with it comes before a diagonal one; of two as
  // close, the higher one, and then the one more to the left. It does not use the page
  const nearestBox = (boxes, id, [dx, dy]) => {
    const from = boxes.find(n => n.id === id),
      size = dx ? BOX_HEIGHT : BOX_WIDTH,
      // what differs only by the rounding of the computer is equal. The values are rounded, instead of compared with a
      // tolerance, so that the order stays consistent
      round = v => Math.round(v * 100) / 100;
    return boxes
      .map(n => {
        const x = round(n.x - from.x),
          y = round(n.y - from.y),
          ahead = x * dx + y * dy,
          across = Math.abs(dx ? y : x);
        return { n, ahead, diagonal: across >= size, far: round(ahead + across * 2), top: round(n.y), left: round(n.x) };
      })
      // a diagonal one has to be clearly on that side: half the height of a box
      .filter(c => c.ahead > 1 && (!c.diagonal || c.ahead >= BOX_HEIGHT / 2))
      .sort((a, b) => a.diagonal - b.diagonal || a.far - b.far || a.top - b.top || a.left - b.left)[0]?.n.id;
  };

  // drawing again puts new boxes in the place of the old ones: the focus goes to the same box. Going into a level by the
  // keyboard, it goes to the first box of the level; going up, to the box that was left
  let drawnLevel = '',
    levelByKeys = false;
  // a key asked for the change of level that is coming, which may take a while to be drawn
  const setLevelByKeys = on => (levelByKeys = on);

  const keepFocus = change => {
    // a new drawing has new boxes: the list of connected ones closes first. The scene is already the new one, where the
    // box it came from may not be, so the focus going back to it moves nothing
    state.rebuilding = true;
    editor.closeLinked?.(true);
    state.rebuilding = false;
    const active = document.activeElement,
      old = active?.closest?.('#drawing .n:focus-visible')?.dataset.id,
      from = drawnLevel,
      moved = from !== state.level,
      // a level with no boxes leaves the focus on the diagram
      kept = old || (moved && (levelByKeys || (active === drawing && drawing.matches(':focus-visible'))));
    drawnLevel = state.level;
    if (moved) levelByKeys = false;
    if (old) focusBox();
    change();
    if (!kept) return;
    const holds = id => n => n.id === id || id.startsWith(n.id + '.'),
      up = moved && (!state.level || from.startsWith(state.level + '.')),
      same = up ? state.scene.nodes.find(holds(from)) : !moved && state.scene.nodes.find(holds(old)),
      // the first box, in the order of Tab
      box = same ? boxElement(same.id) : drawing.querySelector('.n');
    state.rebuilding = true;
    if (box) box.focus({ preventScroll: true });
    else {
      // inside, where the edge of the canvas would not cut the outline
      drawing.style.outlineOffset = '-2px';
      drawing.focus({ preventScroll: true });
    }
    state.rebuilding = false;
  };

  Object.assign(editor, {
    sceneBox,
    boxElement,
    nearestBox,
    keepFocus,
    setLevelByKeys,
    selectedIds,
    selectIds,
    selectedArrow,
    drawOverlay,
    clearSelection,
    select,
    focusBox,
    showBox,
    holdBox,
    leaveBox,
    animatesArrows,
    setAnimateArrows,
  });
})(globalThis.Arc23);
