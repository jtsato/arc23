// What is selected, and the outlines drawn over the diagram.
(Arc23 => {
  const { editor, BOX_WIDTH, BOX_HEIGHT, escapeXml, themeColors } = Arc23;
  const { state, $, drawing, animateTo, slideTo, headedTo, freePart, isNarrow, fitView, isFitted, t, readSaved, save } = editor;

  // An empty level is one of the boxes of the screen, scene.self. In a component it is one of scene.nodes. In any other, it is
  // the frame, which the layout and the copies do not have as a box
  const boxes = () => {
    const { self, nodes } = state.scene;
    return self && !nodes.includes(self) ? [self, ...nodes] : nodes;
  };
  // the frame has its own size
  const sizeOf = n => [n.w ?? BOX_WIDTH, n.h ?? BOX_HEIGHT];

  const sceneBox = id => boxes().find(n => n.id === id),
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
  // the same, also when it goes to the whole level, which does not draw it because it would repeat another one: for what
  // needs its ends and its connections, and not its place on the screen
  const arrowInPanel = () =>
    selectedArrow() ??
    (state.selection?.type === 'arrow' ? state.scene.repeated?.find(e => e.rels.some(r => r.line === state.selection.line)) : null);

  // the origin of a connection that was last drawn: a new one, or a selection, ends the mark of the search
  let drawnLink = null,
    // the box that has the focus on screen: the rest faded and its arrows pulsing
    focusedBox,
    // the box that the count is for, or that already has the focus
    waitedBox,
    waiting,
    // whether that box is the one under the mouse, and not the one with the focus of the keyboard or of the list
    byMouse = false,
    // after a box found by the search, or given back by the panel, the focus that the drawing gives by itself to a box
    // does not count
    quiet = false,
    // the focus is being given in that way: still or shown (focusQuietly)
    giving = '',
    // the box with the focus of the keyboard, which gets a ring
    ringedBox;

  // Animate arrows, in the Preferences: until the person chooses, it follows the system
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  let animateChoice = readSaved('animateArrows');

  const animatesArrows = () => (animateChoice ? animateChoice === 'on' : !reducedMotion.matches);

  const setAnimateArrows = on => {
    animateChoice = on ? 'on' : 'off';
    save('animateArrows', animateChoice);
    runPulses();
  };

  // The box or the frame of an empty level, the first in the order of Tab, or null. Called with each new drawing
  function markLevelBox() {
    const { scene, level } = state;
    scene.self = (level && scene.nodes.find(n => n.id === level)) || null;
    if (scene.vacant) boxTheFrame();
    if (scene.self) boxElement(level).classList.add('level-box');
  }

  // Over the frame of an empty level, which the style draws as any other, a box that shows only what to do in it. The
  // sentence is of the screen only, so the page writes it and not the styles. nameBoxes (view.js) puts it in the name of the
  // box, for a screen reader
  function boxTheFrame() {
    const { scene, level } = state,
      { frame, vacant } = scene,
      [x, y, right, bottom] = frame,
      [w, h] = [right - x, bottom - y],
      border = drawing.querySelector(':scope > rect'),
      r = +border.getAttribute('rx'),
      node = state.model.nodes.get(level);
    scene.self = { ...node, ext: 0, x, y, w, h, r };
    border.insertAdjacentHTML(
      'afterend',
      `<g class="n" data-id="${level}" tabindex="0" role="button" aria-label="${escapeXml(node.title)}"><rect class="hit" x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="none"/><text class="empty-note" x="${vacant.x + BOX_WIDTH / 2}" y="${vacant.y + BOX_HEIGHT / 2 + 5}" text-anchor="middle" font-size="15" fill="${themeColors(scene).label}">${escapeXml(t('drawing.empty'))}</text></g>`,
    );
  }

  // how long, in ms, the mouse or the focus of the keyboard stays on a box before it gets the focus on screen
  const FOCUS_WAIT = 500;

  // a pulse of light runs along the arrows of the box with the focus on screen (pulse.js). With anything selected,
  // nothing moves
  const runPulses = () => editor.drawPulses(state.drag || state.selection || !animatesArrows() ? null : focusedBox);

  function drawOverlay(extra = '') {
    // with anything selected or a connection begun there is no focus
    if ((state.selection || state.linkFrom) && waitedBox) focusBox();
    const overlay = $('overlay');
    if (!overlay) return;
    runPulses();
    if (state.linkFrom && state.linkFrom !== drawnLink) state.found = '';
    drawnLink = state.linkFrom;
    let html = '';
    // each state has its own outline, told apart without the color: solid, double and dashed
    // around a box, at a distance from it
    const around = (n, gap) => {
      const [w, h] = sizeOf(n);
      return `x="${n.x - gap}" y="${n.y - gap}" width="${w + 2 * gap}" height="${h + 2 * gap}"`;
    };
    const ring = (n, mark, gap, c, width, dash = '') =>
        `<rect class="${mark}" ${around(n, gap)} rx="${gap + (n.r ?? 7)}" fill="none" stroke="${c}" stroke-width="${width}"${dash && ` stroke-dasharray="${dash}"`}/>`,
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
    if (ringed) html += `<rect class="focus-ring" ${around(ringed, 15)} rx="${ringed.r ? ringed.r + 15 : 20}"/>`;
    html += editor.domainMarks();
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

  // the box that was in the panel: of several, the last one chosen; of an arrow, the box whose list of connections opened
  // the panel, or its source, or its other end when it leaves from the whole system
  const boxInPanel = () => {
    const arrow = arrowInPanel();
    return (arrow ? [state.panelFromKeyboard, arrow.a, arrow.b] : selectedIds().toReversed()).find(sceneBox);
  };

  // gives the focus to a box, which does not fade the rest by itself. "still": the screen does not move to show it, as
  // who asks takes it there. "ring": as with the keyboard, whatever had the focus before
  const focusQuietly = (id, { still = false, ring = false } = {}) => {
    quiet = true;
    giving = still ? 'still' : 'shown';
    boxElement(id)?.focus({ preventScroll: true, ...(ring && { focusVisible: true }) });
    giving = '';
  };

  function clearSelection() {
    // whoever was in the panel goes on from its box. A press on the drawing gives the focus by itself
    const back = !state.press && editor.inPanel() && boxInPanel();
    state.panelFromKeyboard = false;
    state.selection = null;
    state.newBox = '';
    $('panel').hidden = true;
    drawOverlay();
    if (state.model) editor.highlight();
    // the screen that comes back shows the box by itself, from there
    if (back) focusQuietly(back, { still: comesBack() });
    followPanel();
  }

  // from: the box whose list of connected boxes asked for the arrow
  function select(s, focusField, from = false) {
    state.selection = s;
    state.panelFromKeyboard = from;
    state.found = '';
    if (s.id !== state.newBox) state.newBox = '';
    editor.renderPanel();
    drawOverlay();
    editor.highlight();
    editor.scrollToSelection();
    const n = s.type === 'box' && sceneBox(s.id),
      rightEdge = n
        ? n.x + sizeOf(n)[0] + 14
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
    followPanel({ chosen: true });
    if (focusField) {
      const i = $('panel').querySelector('input');
      i?.focus();
      i?.select();
    }
  }

  // fades what is not linked to the box, starts its pulses and, in a small drawing, shows its texts (label.js); with no box,
  // all goes back to normal
  const showFocus = id => {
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
    // the ones that the level does not repeat count too
    if (id) for (const { a, b } of state.scene.repeated ?? []) if (a === id || b === id) near.add(a).add(b);
    // an arrow that stops at the frame is linked to the whole open box, with all that is inside it
    const inside = state.level && near.has(state.level) ? state.level + '.' : null,
      isNear = other => near.has(other) || (inside && other.startsWith(inside));
    drawing.querySelectorAll('.n').forEach(n => n.classList.toggle('faded', !!id && !isNear(n.dataset.id)));
    runPulses();
    editor.labelBox(id);
  };

  // The box the person is on, with the mouse or with the keyboard: it gets the focus on screen after the wait, and the
  // one that had it loses it at once. With no box, ends the wait and the focus
  const focusBox = (id, mouse = false) => {
    // with its list of connected boxes open, the box stays as with the focus, wherever the mouse goes, with no wait
    const listed = !!state.linked;
    if (listed) id = state.linked.from;
    if (state.selection || state.linkFrom) id = undefined;
    byMouse = mouse && !listed;
    // moving inside the box does not start the count again
    if (id === waitedBox && (!listed || focusedBox === id)) return;
    waitedBox = id;
    clearTimeout(waiting);
    if (listed) return showFocus(id);
    if (focusedBox && focusedBox !== id) showFocus();
    if (id)
      waiting = setTimeout(() => {
        // with a button held down, the person is doing something else; and the drawing may no longer have the box
        if (state.press || state.drag || state.selection || state.linkFrom || !boxElement(id)) waitedBox = undefined;
        else showFocus(id);
      }, FOCUS_WAIT);
  };

  // what was under the mouse may not be there any more, as after drawing again or when the screen moves: the wait and
  // the focus that came from it end, until it moves again
  const dropMouseFocus = () => byMouse && focusBox();

  // ends the wait and the focus, and the focus of the keyboard given back by a new drawing does not start them
  const hushFocus = () => {
    quiet = true;
    focusBox();
  };

  // the focus of the keyboard given to a box starts its wait again
  const unhushFocus = () => (quiet = false);

  // starts the wait again, for a box that does not have the focus on screen yet
  const countAgain = () => {
    const id = waitedBox;
    if (!id || focusedBox) return;
    waitedBox = undefined;
    focusBox(id);
  };

  reducedMotion.addEventListener('change', runPulses);

  drawing.addEventListener('pointerleave', e => editor.isOnLabel(e) || dropMouseFocus());

  // whoever goes through the boxes with the keyboard sees the same
  const holdBox = (id, ringOnly) => {
    ringedBox = id;
    if (!ringOnly) focusBox(id);
    drawOverlay();
  };
  const leaveBox = () => {
    ringedBox = null;
    focusBox();
    drawOverlay();
  };

  drawing.addEventListener('focusin', e => {
    if (!e.target.matches('.n:focus-visible')) return;
    if (!state.rebuilding && !giving) quiet = false;
    holdBox(e.target.dataset.id, quiet);
    if (!state.rebuilding && giving !== 'still') showBox(ringedBox);
  });

  // the list of connected boxes takes the focus without leaving the box
  drawing.addEventListener('focusout', e => {
    if (e.relatedTarget?.id !== 'linked') leaveBox();
  });

  // the area of something of the drawing: its left, top, right and bottom
  const boxArea = n => [n.x, n.y, n.x + sizeOf(n)[0], n.y + sizeOf(n)[1]];

  // the view closest to this one in which the whole area shows in the free part of the canvas, with a gap around it. A
  // fitted drawing already shows all, and does not move when a box at its edge gets the focus
  const viewShowing = (area, [x, y, w, h]) => {
    const k = w / drawing.clientWidth,
      { left, top, right, bottom } = freePart(),
      gap = isFitted([x, y, w, h]) ? state.scene.margin : 20,
      // an area larger than the free part shows its beginning. One that only fits with a smaller gap shows whole, with it
      move = (at, from, to, start, end) => {
        const rest = ((end - start) * k - (to - from)) / 2,
          around = rest < 0 ? gap : Math.min(gap, rest);
        return Math.min(from - around - start * k, Math.max(to + around - end * k, at));
      };
    return [
      move(x, area[0], area[2], left, drawing.clientWidth - right),
      move(y, area[1], area[3], top, drawing.clientHeight - bottom),
      w,
      h,
    ];
  };

  // moves the screen just enough for the whole area, or the whole box, to show, away from the toolbar, the legend and the panel
  const showArea = (area, ms = 160) => {
    const view = viewShowing(area, state.view);
    if (!sameView(view, state.view, 0)) animateTo(view, ms);
  };
  const showBox = (id, ms) => showArea(boxArea(sceneBox(id)), ms);

  const sameView = (a, b, tolerance = 0.01) => a.every((v, i) => Math.abs(v - b[i]) <= tolerance);

  // what is in the panel, from the whole of it to the part that has to show when the whole does not fit: of an arrow,
  // the middle of its text; of several boxes, the last one chosen
  const areasInPanel = () => {
    const arrow = selectedArrow(),
      around = l => [0, 1, 2, 3].map(i => Math[i < 2 ? 'min' : 'max'](...l.map(a => a[i]))),
      point = ([x, y]) => [x, y, x, y];
    if (arrow) return [around([...arrow.pts, arrow.labelAt].map(point)), point(arrow.labelAt)];
    const areas = selectedIds().map(sceneBox).filter(Boolean).map(boxArea);
    return areas.length ? [around(areas), areas.at(-1)] : [];
  };

  // this same view when what is in the panel already shows, or else the closest one that shows it
  const viewOf = (areas, view) => {
    if (!areas.length) return view;
    const k = view[2] / drawing.clientWidth,
      { left, top, right, bottom } = freePart(),
      free = [left, top, drawing.clientWidth - right, drawing.clientHeight - bottom].map((v, i) => view[i % 2] + v * k),
      fits = a => [0, 1].every(i => a[i + 2] - a[i] + 40 <= free[i + 2] - free[i]),
      shows = a => [0, 1].every(i => a[i] >= free[i] && a[i + 2] <= free[i + 2]),
      area = areas.find(fits) || areas.at(-1);
    return shows(area) ? view : viewShowing(area, view);
  };

  // On a narrow screen the panel covers the bottom of the drawing, so the drawing moves with it: just enough to show what
  // is in the panel, and back when the panel closes. at: where the screen was left; home: where it comes back to, or null
  // after the person moved it. Not being at "at" any more is how a move of the person is known, whatever did it
  let raised = null,
    // what is waiting for the end of the task (settlePanel)
    following = null,
    // the panel grows with its fields, as when a row of metadata opens. Watched from the first time it covers the drawing
    growth = null;

  const comesBack = () => !!raised?.home && sameView(headedTo(), raised.at);

  // where the screen is or is going to, without what the panel over the drawing moved it
  const homeView = () => (comesBack() ? raised.home : headedTo());

  // the panel is over the drawing, and the person moved the screen after it opened
  const isMovedUnderPanel = () => !!raised && !comesBack();

  // The panel, what is in it or the drawing changed. The screen moves only at the end of the task: a command may close the
  // panel and go somewhere else, or draw again and choose another box, and only where it all ends counts.
  // chosen: the person chose something. redrawn: whoever draws again may fit the drawing to the screen after it.
  // refitted: the tool has just fitted it. kept: the area changed size, and the screen stays where the person left it
  function followPanel({ chosen = false, redrawn = false, refitted = false, kept = false } = {}) {
    if (!following) {
      following = {};
      queueMicrotask(settlePanel);
    }
    if (chosen) following.chosen = true;
    if (redrawn) following.before ||= headedTo();
    if (refitted) following.fit = headedTo();
    if (kept) following.kept = headedTo();
  }

  const settlePanel = () => {
    const { chosen, before, fit, kept } = following,
      heading = headedTo();
    following = null;
    if (!drawing.clientWidth || !state.scene) return;
    // the drawing was fitted again by the tool, and not by the person: that is the place to come back to
    const fitted = (before && !sameView(before, heading)) || (fit && sameView(fit, heading)),
      open = !$('panel').hidden && isNarrow();
    if (!open) {
      const home = !fitted && isNarrow() && comesBack() && raised.home;
      raised = null;
      if (!home) return;
      // the box that got the focus of the keyboard has to show there
      const box = ringedBox && sceneBox(ringedBox),
        to = box ? viewOf([boxArea(box)], home) : home;
      if (!sameView(to, heading)) slideTo(to, 160);
      return;
    }
    if (!growth) {
      growth = new ResizeObserver(() => followPanel());
      growth.observe($('panel'));
    }
    // raised stays as it was, which is how a later change of the panel knows that the person moved the screen
    if (raised && kept && !chosen && sameView(kept, heading)) return;
    const opened = !raised;
    if (opened || fitted) raised = { home: heading, at: heading };
    else if (!sameView(heading, raised.at)) {
      if (!chosen) return;
      raised.home = null;
    }
    raised.at = viewOf(areasInPanel(), heading);
    // with the panel already open, a drawing that is fitted again does not show for a moment behind it
    if (!sameView(raised.at, heading)) slideTo(raised.at, fitted && !opened ? 0 : 160);
  };

  // the closest box on one side of another, linked or not. One in line with it comes before a diagonal one; of two as
  // close, the higher one, and then the one more to the left. It does not use the page
  const nearestBox = (boxes, id, [dx, dy]) => {
    const from = boxes.find(n => n.id === id),
      size = dx ? BOX_HEIGHT : BOX_WIDTH,
      // what differs only by the rounding of the computer is equal. The values are rounded, instead of compared with a
      // tolerance, so that the order stays consistent
      round = v => Math.round(v * 100) / 100,
      // from middle to middle: the frame of an empty level is larger than a box
      middle = n => {
        const [w, h] = sizeOf(n);
        return [n.x + w / 2, n.y + h / 2];
      },
      [fx, fy] = middle(from);
    return boxes
      .map(n => {
        const [mx, my] = middle(n),
          x = round(mx - fx),
          y = round(my - fy),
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
    // a key that changes the level is the person going on: the box of the arrival counts as usual, also after a search
    if (moved && levelByKeys) quiet = false;
    if (moved) levelByKeys = false;
    // the new boxes may not be under the mouse. The one with the focus of the keyboard keeps its focus on screen, with no
    // other wait
    dropMouseFocus();
    const lit = focusedBox;
    // some browsers tell that a box lost the focus when it leaves the page
    state.rebuilding = true;
    try {
      change();
    } finally {
      state.rebuilding = false;
    }
    if (kept) giveFocus(old, from, moved);
    if (!lit) return;
    if (ringedBox === lit && boxElement(lit)) {
      clearTimeout(waiting);
      waitedBox = lit;
      showFocus(lit);
    } else {
      if (waitedBox === lit) focusBox();
      editor.labelBox(focusedBox);
    }
  };

  // after a new drawing, the focus of the keyboard goes to its box
  const giveFocus = (old, from, moved) => {
    const holds = id => n => n.id === id || id.startsWith(n.id + '.'),
      up = moved && (!state.level || from.startsWith(state.level + '.')),
      same = up
        ? state.scene.nodes.find(holds(from))
        : !moved && (old === state.scene.self?.id ? state.scene.self : state.scene.nodes.find(holds(old))),
      // the box of an empty level, or the first one, in the order of Tab
      box = same || state.scene.self ? boxElement((same || state.scene.self).id) : drawing.querySelector('.n');
    state.rebuilding = true;
    if (box) box.focus({ preventScroll: true });
    else {
      // by the keyboard: it has an outline, also if a click gave it the focus before
      drawing.classList.remove('clicked');
      drawing.focus({ preventScroll: true });
    }
    state.rebuilding = false;
  };

  Object.assign(editor, {
    boxes,
    sizeOf,
    markLevelBox,
    homeView,
    isMovedUnderPanel,
    sceneBox,
    boxElement,
    nearestBox,
    keepFocus,
    setLevelByKeys,
    selectedIds,
    selectIds,
    selectedArrow,
    arrowInPanel,
    drawOverlay,
    followPanel,
    clearSelection,
    select,
    focusBox,
    countAgain,
    dropMouseFocus,
    hushFocus,
    focusQuietly,
    unhushFocus,
    boxArea,
    viewShowing,
    showArea,
    showBox,
    holdBox,
    leaveBox,
    animatesArrows,
    setAnimateArrows,
  });
})(globalThis.Arc23);
