// The box in the air, until it is let go.
(Arc23 => {
  const { editor, BOX_WIDTH, BOX_HEIGHT, frameMargins } = Arc23;

  const {
    state,
    $,
    drawing,
    toast,
    hideToast,
    sceneBox,
    sizeOf,
    drawOverlay,
    dropInto,
    t,
    changeOwner,
    leaveCompany,
    clearSelection,
    toScene,
    zoomBy,
    findSlot,
    describeSlot,
    findOwner,
  } = editor;

  // the frame on screen follows the slot while the box is in the air
  function growFrame(slot) {
    const frame = state.scene.frame,
      parts = [...drawing.querySelectorAll(':scope>rect,:scope>text')];
    if (!frame || !parts.length) return;
    const { style } = state.scene,
      { side, align } = style.frame.title,
      margins = frameMargins(style),
      grown =
        slot && !state.drag?.box.ext
          ? [
              Math.min(frame[0], slot.x - margins[0]),
              Math.min(frame[1], slot.y - margins[1]),
              Math.max(frame[2], slot.x + BOX_WIDTH + margins[2]),
              Math.max(frame[3], slot.y + BOX_HEIGHT + margins[3]),
            ]
          : frame,
      q = parts[0];
    q.setAttribute('x', grown[0]);
    q.setAttribute('y', grown[1]);
    q.setAttribute('width', grown[2] - grown[0]);
    q.setAttribute('height', grown[3] - grown[1]);
    parts
      .slice(1)
      .forEach(t =>
        t.setAttribute(
          'transform',
          `translate(${align === 'left' ? grown[0] - frame[0] : (grown[0] + grown[2] - frame[0] - frame[2]) / 2} ${side === 'bottom' ? grown[3] - frame[3] : grown[1] - frame[1]})`,
        ),
      );
    return grown;
  }

  // The place that the dragged box left, marked while it is in the air
  const originRect = () => {
    const { x, y } = state.drag.box,
      [w, h] = sizeOf(state.drag.box);
    return `<rect class="origin" x="${x - 6}" y="${y - 6}" width="${w + 12}" height="${h + 12}" rx="24" fill="none" stroke="#777777" stroke-width="4" stroke-dasharray="14 10"/>`;
  };

  // With its middle still over the place that it left, the box goes back there and the text stays, even with a slot near.
  // The slots of an outer box can be over that place: there one counts when the box is off the origin and clearly nearer
  // to the slot
  const backToOrigin = (slot, dx, dy) => {
    const { box } = state.drag,
      [w, h] = sizeOf(box),
      away = Math.hypot(dx, dy);
    if (Math.abs(dx) > w / 2 || Math.abs(dy) > h / 2) return false;
    return !(box.ext && away > 30 && Math.hypot(slot.x - box.x - dx, slot.y - box.y - dy) < away * 0.75);
  };

  const cancelDrag = () => {
    if (!state.drag) return;
    state.drag.element?.removeAttribute('transform');
    state.drag.element?.classList.remove('dragging');
    growFrame(null);
    state.drag = null;
    drawOverlay();
  };

  // the box of the press leaves its place, with the pointer at q
  function startDrag(q) {
    const x = sceneBox(state.press.box);
    state.drag = {
      box: x,
      element: drawing.querySelector(`.n[data-id="${x.id}"]`),
      from: toScene(...(state.press.start || q)),
    };
    state.drag.element.classList.add('dragging');
    state.drag.element.parentNode.insertBefore(state.drag.element, $('overlay'));
  }

  // where the box in the air goes
  const slotRect = m =>
    `<rect x="${m.x}" y="${m.y}" width="${BOX_WIDTH}" height="${BOX_HEIGHT}" rx="20" fill="#4a9ae0" fill-opacity=".16" stroke="#4a9ae0" stroke-width="2.5" stroke-dasharray="9 7"/>`;

  // what the box enters, or leaves
  const areaRect = ([l, t, r, b], enters) =>
    `<rect x="${l - 6}" y="${t - 6}" width="${r - l + 12}" height="${b - t + 12}" rx="24" fill="${enters ? '#e8590c' : 'none'}" fill-opacity=".07" stroke="#e8590c" stroke-width="4" stroke-dasharray="14 10"/>`;

  // the box in the air goes with the pointer, and the screen says what dropping it there does
  function moveDrag() {
    const [a, b] = toScene(...state.drag.at),
      dx = a - state.drag.from[0],
      dy = b - state.drag.from[1];
    state.drag.element.setAttribute('transform', `translate(${dx} ${dy})`);
    const d = (state.drag.owner = findOwner(state.drag.box, state.drag.box.x + dx, state.drag.box.y + dy, a, b, state.drag.freed)),
      found = d?.external
        ? findSlot({ ...state.drag.box, ext: 1 }, state.drag.box.x + dx, state.drag.box.y + dy, true)
        : d
          ? null
          : findSlot(state.drag.box, state.drag.box.x + dx, state.drag.box.y + dy),
      m = (state.drag.slot = found && !d && backToOrigin(found, dx, dy) ? null : found);
    // the frame does not follow the box that leaves the company, but the screen has to show where it goes
    let g = growFrame(d ? null : m);
    if (d && m) g = [Math.min(g[0], m.x), Math.min(g[1], m.y), Math.max(g[2], m.x + BOX_WIDTH), Math.max(g[3], m.y + BOX_HEIGHT)];
    // no room on screen for the new row, or for the place outside the frame: zooms out once for each, with the box still
    // under the pointer
    const zoom = d ? 'zoomedOutside' : 'zoomedEdge';
    if (m && (d || m.onEdge) && !state.drag[zoom]) {
      const pe = (70 * state.view[2]) / drawing.clientWidth,
        k = Math.max(
          (g[2] - a) / (state.view[0] + state.view[2] - a),
          (a - g[0]) / (a - state.view[0]),
          (g[3] + pe - b) / (state.view[1] + state.view[3] - b),
          (b - g[1]) / (b - state.view[1]),
        );
      if (k > 1 && k < 3) {
        state.drag[zoom] = true;
        // how the screen was before the first one, for Undo
        state.drag.zoomedOut ??= editor.screenNow();
        zoomBy(k * 1.02, a, b);
      }
    }
    if (d) {
      const z = d.target,
        f = z ? [z.x - 3, z.y - 3, z.x + BOX_WIDTH + 3, z.y + BOX_HEIGHT + 3] : d.area,
        x = state.drag.box,
        titleOf = id => state.model.nodes.get(id).title,
        k = state.model.rels.filter(
          r => [r.a, r.b].filter(i => i === x.id || i.startsWith(x.id + '.')).length === 1,
        ).length;
      drawOverlay(
        (d.refused
          ? ''
          : areaRect(f, !d.leaves)) +
          (m ? slotRect(m) : '') +
          originRect(),
      );
      // it leaves the open level, or enters a box of it
      const key = d.refused
          ? d.refused
          : d.external
            ? 'drop.leavesCompany'
            : !d.leaves
              ? 'drop.enters'
              : d.to
                ? 'drop.leavesInto'
                : 'drop.leaves',
        values = d.refused
          ? {}
          : { box: x.title, from: d.leaves && !d.external && titleOf(state.level), to: d.to && titleOf(d.to) };
      toast(
        d.refused ? 'warning' : 'tip',
        () => (k && !d.refused ? t('drop.withLinks', { message: t(key, values), n: k }) : t(key, values)),
        'drag',
      );
      return;
    }
    drawOverlay(
      (m
        ? (m.changes && m.to ? areaRect(m.to.rect, true) : '') +
            slotRect(m) +
            (m.own || m.automatic
              ? ''
              : `<rect x="${m.reference.x - 7}" y="${m.reference.y - 7}" width="${BOX_WIDTH + 14}" height="${BOX_HEIGHT + 14}" rx="18" fill="none" stroke="#4a9ae0" stroke-width="2"/>`)
        : '') + originRect(),
    );
    const says = () => (m ? t('drop.place', { place: describeSlot(m) }) : t('drop.stays')),
      apart = editor.domainRefusing(state.drag.box, state.drag.box.x + dx, state.drag.box.y + dy);
    toast('tip', () => (apart ? t('drop.peopleApart', { message: says() }) : says()), 'drag');
  }

  // the key that takes a system out of the company is now held, or not (pointer.js)
  const holdFreeKey = held => {
    if (!state.drag || !!state.drag.freed === held) return;
    state.drag.freed = held;
    moveDrag();
  };

  // the pointer was let go, or its event was cancelled
  function endDrag(type) {
    const { box: x, slot: m, owner: d, zoomedOut: screen } = state.drag,
      ok = type === 'pointerup' && m;
    cancelDrag();
    if (type === 'pointerup' && d?.external) leaveCompany(x, m, screen);
    else if (type === 'pointerup' && d && !d.refused) changeOwner(x.id, d.to, { screen });
    else if (ok) {
      clearSelection();
      if (dropInto(x, m, screen)) toast('done', () => t('msg.placed', { box: x.title, place: describeSlot(m) }));
    } else hideToast();
  }

  Object.assign(editor, { cancelDrag, startDrag, moveDrag, holdFreeKey, endDrag });
})(globalThis.Arc23);
