// The boxes connected to the one with the focus, listed beside it: G opens the list, and choosing one goes to it. The
// button under the list edits the connection of the marked row
(Arc23 => {
  const { editor, escapeXml, interfaceIcon } = Arc23;

  const {
    state,
    $,
    drawing,
    t,
    onLanguage,
    isMac,
    toast,
    isNarrow,
    stopAnimation,
    sceneBox,
    boxElement,
    showBox,
    holdBox,
    leaveBox,
    drawOverlay,
    select,
    setMode,
    markedList,
  } = editor;

  // the list and, below it, its button. A list of options holds nothing else, so the two are in a group. The focus stays
  // on the list, where Ctrl+Enter does the same
  const group = document.createElement('div'),
    editButton = document.createElement('button');
  group.id = 'linked-group';
  group.className = 'float';
  editButton.id = 'linked-edit';
  editButton.type = 'button';
  editButton.tabIndex = -1;
  editButton.className = 'outline';
  editButton.setAttribute('aria-keyshortcuts', isMac ? 'Meta+Enter' : 'Control+Enter');
  $('linked').before(group);
  $('linked').classList.remove('float');
  $('linked').setAttribute('aria-describedby', editButton.id);
  group.append($('linked'), editButton);
  const labelEdit = () => (editButton.textContent = t('linked.edit', { keys: isMac ? '⌘Enter' : 'Ctrl+Enter' }));
  labelEdit();
  onLanguage(labelEdit);

  const show = on => (group.hidden = $('linked').hidden = !on);
  show(false);

  // an arrow that leaves a line, and one that arrives at a line
  const WAY_ICONS = { out: 'arrow-from-line', in: 'arrow-to-line' };

  // the boxes linked to one in the open level: first where it goes, then where it comes from, each in the order of the
  // code. The frame of the open system is not a box: it cannot have the focus, and does not count. But an arrow to it from a
  // box inside is on no other level: its row leads to its properties
  const linkedTo = id => {
    const rows = new Map();
    for (const e of state.scene.edges)
      for (const [way, here, there] of [
        ['out', e.a, e.b],
        ['in', e.b, e.a],
      ]) {
        if (here !== id || !(sceneBox(there) || e.inner)) continue;
        const key = way + ' ' + there,
          row = rows.get(key) || { way, id: there, rels: [] };
        // several arrows between the two, as two written between them, are one row
        row.rels.push(...e.rels);
        rows.set(key, row);
      }
    const first = row => Math.min(...row.rels.map(r => r.line));
    return [...rows.values()].sort((a, b) => (a.way === 'in') - (b.way === 'in') || first(a) - first(b));
  };

  // each different text of the connections of a row, as the drawing writes it
  const textsOf = rels => [
    ...new Set(
      [...rels]
        .sort((a, b) => a.line - b.line)
        .map(r => [r.label, r.tech && `[${r.tech}]`].filter(Boolean).join(' '))
        .filter(Boolean),
    ),
  ];

  const option = ({ way, id, rels }) =>
    `<button type="button" role="option" tabindex="-1" data-id="${id}" data-line="${Math.min(...rels.map(r => r.line))}">` +
    interfaceIcon(WAY_ICONS[way]) +
    `<span><span class="only-read">${t(way === 'out' ? 'linked.out' : 'linked.in')} </span>${escapeXml(sceneBox(id) ? state.model.nodes.get(id).title : t('panel.whole', { title: state.model.nodes.get(id).title }))}` +
    textsOf(rels)
      .map(x => `<small>${escapeXml(x)}</small>`)
      .join(' ') +
    '</span></button>';

  // beside the box, inside the free part of the screen, over as little as possible of the boxes that it is about
  const place = (from, others) => {
    const list = $('linked'),
      foot = editButton.offsetHeight,
      canvas = $('canvas'),
      panel = $('panel'),
      narrow = isNarrow(),
      // the toolbar lies at the top of a narrow screen, and the panel comes from the bottom
      origin = canvas.getBoundingClientRect(),
      toolbar = $('toolbar').getBoundingClientRect(),
      left = narrow ? 8 : toolbar.right - origin.left + 8,
      top = narrow ? toolbar.bottom - origin.top + 8 : 8,
      right = !panel.hidden && !narrow ? panel.offsetLeft - 8 : canvas.clientWidth - 8;
    let bottom = Math.min($('controls').offsetTop, $('legend').hidden ? canvas.clientHeight : $('legend').offsetTop);
    if (!panel.hidden && narrow) bottom = Math.min(bottom, panel.offsetTop);
    // on a very low screen, it goes over what is below
    bottom = Math.max(bottom - 8, top + 100);
    const rect = id => {
        const r = boxElement(id).getBoundingClientRect();
        return [r.left - origin.left, r.top - origin.top, r.right - origin.left, r.bottom - origin.top];
      },
      box = rect(from),
      linked = others.map(rect),
      // room for the outlines around the box
      gap = 20,
      clamp = (v, min, max) => Math.max(min, Math.min(v, max)),
      // the list as it is in a room [left, top, right, bottom], and its size there
      sizeIn = ([a, b, c, d]) => {
        group.style.maxWidth = c - a + 'px';
        group.style.maxHeight = Math.min(320 + foot, d - b) + 'px';
        return [group.offsetWidth, group.offsetHeight];
      },
      covered = (x, y, w, h) =>
        linked.reduce(
          (sum, [a, b, c, d]) =>
            sum + Math.max(0, Math.min(x + w, c) - Math.max(x, a)) * Math.max(0, Math.min(y + h, d) - Math.max(y, b)),
          0,
        ),
      // each side of the box: the room there, and where the list goes in it
      sides = [
        [[Math.max(left, box[2] + gap), top, right, bottom], (r, w, h) => [r[0], clamp(box[1], top, bottom - h)]],
        [[left, top, Math.min(right, box[0] - gap), bottom], (r, w, h) => [r[2] - w, clamp(box[1], top, bottom - h)]],
        [
          [left, Math.max(top, box[3] + gap), right, bottom],
          (r, w) => [clamp((box[0] + box[2] - w) / 2, left, right - w), r[1]],
        ],
        [
          [left, top, right, Math.min(bottom, box[1] - gap)],
          (r, w, h) => [clamp((box[0] + box[2] - w) / 2, left, right - w), r[3] - h],
        ],
      ],
      // the side where the list shows whole, over as little as possible of the connected boxes
      best = sides
        .filter(([[a, b, c, d]]) => c - a >= 180 && d - b >= 100)
        .map(([room, at]) => {
          const [w, h] = sizeIn(room),
            [x, y] = at(room, w, h);
          return { room, x, y, cut: list.scrollHeight > list.clientHeight, over: covered(x, y, w, h) };
        })
        .sort((a, b) => a.cut - b.cut || a.over - b.over)[0];
    // with no room on any side, as on a very small screen, over the box
    const room = best?.room || [left, top, right, bottom],
      [w, h] = sizeIn(room);
    group.style.left = (best ? best.x : clamp(box[2] + gap, left, right - w)) + 'px';
    group.style.top = (best ? best.y : clamp(box[1], top, bottom - h)) + 'px';
  };

  // closes the list; back gives the focus to the box it came from
  const closeLinked = back => {
    if (!state.linked) return;
    const { from } = state.linked;
    state.linked = null;
    show(false);
    const box = back && boxElement(from);
    if (box) box.focus({ preventScroll: true, focusVisible: true });
    else leaveBox();
    drawOverlay();
  };

  const goToBox = id => {
    state.linked = null;
    show(false);
    // the focus moves the screen to show the box, as with the arrow keys
    boxElement(id).focus({ preventScroll: true, focusVisible: true });
    drawOverlay();
  };

  // opens the properties of the connection of the marked row, with the cursor in its sentence, as Ctrl+Enter does on a
  // box. Closing them goes back to the box that the list came from
  const editRow = row => {
    const { from } = state.linked,
      line = +row.dataset.line;
    closeLinked(false);
    if (state.mode !== 'select') setMode('select');
    select({ type: 'arrow', line }, false, from);
    $('link-sentence').focus();
  };

  const editMarked = () => editRow($('linked').querySelector('[aria-selected="true"]')),
    // the frame has no focus to take
    chooseRow = row => (sceneBox(row.dataset.id) ? goToBox(row.dataset.id) : editRow(row));

  const markFirst = markedList({
    field: $('linked'),
    list: $('linked'),
    pick: chooseRow,
    // the box of the marked row is outlined in the drawing
    marked: o => {
      state.linked.to = o.dataset.id;
      drawOverlay();
    },
  });

  const openLinked = id => {
    const rows = linkedTo(id);
    if (!rows.length) return toast('info', () => t('linked.none'));
    // the box shows whole before the list is put beside it
    stopAnimation();
    showBox(id, 0);
    state.found = '';
    state.linked = { from: id };
    holdBox(id);
    const list = $('linked');
    list.innerHTML = rows.map(option).join('');
    show(true);
    place(
      id,
      rows.map(r => r.id).filter(sceneBox),
    );
    markFirst();
    list.focus({ preventScroll: true });
  };

  // before the list, where Enter goes to the box
  group.addEventListener(
    'keydown',
    e => {
      // a key may close the list before it gets here (panels/list)
      if (!state.linked || e.key !== 'Enter' || !(e.ctrlKey || e.metaKey)) return;
      e.preventDefault();
      e.stopPropagation();
      if (!e.repeat) editMarked();
    },
    true,
  );

  editButton.addEventListener('click', editMarked);

  $('linked').addEventListener('keydown', e => {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      return closeLinked(true);
    }
    // any other key is for the box, which gets the focus back before the key goes on
    if (!e.repeat && !/^(Arrow(Up|Down)|Enter|Shift|Control|Alt|Meta)$/.test(e.key)) closeLinked(true);
  });

  // the focus stays on the list, so the box chosen with the mouse shows as with the keyboard. Only the list itself takes
  // the press, to scroll
  group.addEventListener('mousedown', e => {
    if (e.target !== $('linked')) e.preventDefault();
  });

  $('linked').addEventListener('click', e => {
    const o = e.target.closest('[role="option"]');
    if (o) chooseRow(o);
  });

  $('linked').addEventListener('focusout', e => {
    // leaving the window keeps the list, which still has the focus
    if (document.activeElement !== $('linked') && !group.contains(e.relatedTarget)) closeLinked(false);
  });

  // the press that closes the list opens no box, which with the hand a single click would do. It still moves the screen
  let closing = false;
  addEventListener(
    'pointerdown',
    e => {
      closing = !!state.linked && !group.contains(e.target);
      if (closing) closeLinked(false);
    },
    true,
  );
  // after pointer.js, which made the press: one that is held, as with the space bar, opens nothing
  drawing.addEventListener('pointerdown', () => {
    if (closing && state.press) state.press.held = true;
  });

  // zoom and scrolling would leave the list away from its box
  drawing.addEventListener(
    'wheel',
    () => {
      if (!state.linked) return;
      closeLinked(true);
      // the zoom ends the focus of the box, which the list kept
      editor.focusBox();
    },
    { passive: true },
  );

  Object.assign(editor, { openLinked, closeLinked });
})(globalThis.Arc23);
