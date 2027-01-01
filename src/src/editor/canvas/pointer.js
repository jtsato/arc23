// Mouse and touch: selecting, connecting, dragging and moving the screen.
(Arc23 => {
  const { editor, BOX_WIDTH, BOX_HEIGHT, frameMargins } = Arc23;

  const {
    state,
    $,
    drawing,
    setView,
    stopAnimation,
    toast,
    hideToast,
    sceneBox,
    boxes,
    sizeOf,
    selectedIds,
    selectIds,
    selectedArrow,
    drawOverlay,
    goTo,
    canOpen,
    boxElement,
    canEdit,
    endProblem,
    moveEnd,
    connect,
    dropInto,
    t,
    changeOwner,
    leaveCompany,
    clearSelection,
    select,
    toggleTypes,
    toScene,
    zoomBy,
    findSlot,
    describeSlot,
    findOwner,
    focusBox,
    isMac,
    isPending,
    settleDrawing,
  } = editor;

  const hitTest = el => ({
    box: el?.closest?.('.n')?.dataset.id,
    arrow: el?.closest?.('.g')?.dataset.i,
    opener: !!el?.closest?.('.opener'),
    domain: el?.closest?.('.domain')?.dataset.domain,
    // on its name, and not on its line
    named: !!el?.closest?.('.domain text, .domain-name'),
  });

  const pointers = new Map();

  let moved = 0;

  let draggingLink = false;

  // Where the mouse was last seen, and whether the event of now is at the same spot. The browser also sends a move when
  // what is under a still pointer changes, as after a zoom with the keys: that is not a movement
  let seen = '',
    still = false;
  for (const type of ['pointermove', 'pointerdown'])
    addEventListener(
      type,
      e => {
        const at = e.clientX + ' ' + e.clientY;
        still = at === seen;
        seen = at;
      },
      true,
    );

  // on a Mac, Ctrl and click is the right button
  const isCtrlClick = e => isMac && e.button === 0 && e.ctrlKey;
  // The right and the middle buttons move the screen with any tool. A click of the right one opens its menu, and one of
  // the middle does nothing. Gives the one of the press, as a bit of e.buttons, or 0
  const grabButton = e =>
    e.pointerType === 'touch' ? 0 : e.button === 2 ? 2 : e.button === 1 ? 4 : isCtrlClick(e) ? 1 : 0;

  // The menu of the browser does not open for a press that began on the drawing, wherever the pointer is when it comes:
  // Windows asks for it on the release, Mac and Linux on the press. Nor does it open over the drawing for one that began
  // outside. The key of the menu opens the one of the tool (keyboard.js) or, in a field, the one of the browser; and a long
  // press of a finger is as before
  let menuPress = '',
    // the middle button is down on the drawing, or has just been let go: what it pastes, as on Linux, is not for the
    // editor
    middle = false;
  addEventListener(
    'mousedown',
    e => {
      if (e.button === 2 || isCtrlClick(e)) menuPress = drawing.contains(e.target) ? 'drawing' : 'outside';
      middle = e.button === 1 && drawing.contains(e.target);
    },
    true,
  );
  addEventListener('mouseup', e => e.button === 1 && setTimeout(() => (middle = false), 50), true);
  addEventListener(
    'keydown',
    e => {
      if (e.key === 'ContextMenu' || (e.key === 'F10' && e.shiftKey)) menuPress = '';
      middle = false;
    },
    true,
  );
  addEventListener('pointerdown', e => e.pointerType === 'touch' && (menuPress = ''), true);
  addEventListener(
    'contextmenu',
    e => (menuPress === 'drawing' || (menuPress && drawing.contains(e.target))) && e.preventDefault(),
    true,
  );
  const middlePressed = () => middle;
  // the tool answered to the key of the menu: Windows still asks for the one of the browser when the key is let go
  const takeMenuKey = () => (menuPress = 'drawing');

  // the last press: the level it found, and whether it was still part of the click that opened a box
  let pressed = {};
  addEventListener('pointerdown', () => (pressed = { level: state.level, again: !!state.press?.again }));

  // neither the autoscroll of the middle button, nor the focus going away from where it is
  drawing.addEventListener('mousedown', e => {
    if (e.button === 1 || e.button === 2 || isCtrlClick(e)) return e.preventDefault();
    // With no animation, another level is already there at the second press of a double click and, with the finger, whose
    // mousedown comes after the tap, at the first one too. What is under it now was not pressed, and does not get the focus
    if (!pressed.again && pressed.level === state.level) return;
    e.preventDefault();
    document.activeElement.blur();
  });
  drawing.addEventListener('auxclick', e => e.preventDefault());

  // After one click that opened a box, or two that opened one with nothing inside, the very next press is still part of
  // it: this soon, this close to it, with the same tool and with the person still in that box or on the way to it. It does
  // nothing, so only one level is entered, and it does not cut the animation short
  const DOUBLE_MS = 500,
    DOUBLE_PX = 30,
    // two taps of a finger are never so close
    DOUBLE_TOUCH_PX = 60,
    // two clicks on the same box this close in time are a double click
    TWICE_MS = 380;
  // the last click of that run: when, where, which press, with which tool, and the box that it opened
  let opened = null;

  // how many times the pointer went down, anywhere on the page: a press on something else between two clicks on a box
  // makes them separate, however fast
  let presses = 0;
  addEventListener('pointerdown', () => presses++, true);
  // whether the press of now comes right after the last click on a box, and soon
  const twiceInTime = () => presses === state.lastTap[6] + 1 && performance.now() - state.lastTap[0] < TWICE_MS;

  const near = (e, at) =>
    Math.hypot(e.clientX - at[0], e.clientY - at[1]) < (e.pointerType === 'touch' ? DOUBLE_TOUCH_PX : DOUBLE_PX);

  const secondClick = e =>
    !!opened &&
    presses === opened.press + 1 &&
    state.mode === opened.mode &&
    (state.arrive ? state.goingTo : state.level) === opened.box &&
    e.button === 0 &&
    performance.now() - opened.time < DOUBLE_MS &&
    near(e, opened.at);

  // whether the pointer is inside a place of the screen
  const within = (place, e) =>
    !!place &&
    e.clientX >= place.left &&
    e.clientX <= place.right &&
    e.clientY >= place.top &&
    e.clientY <= place.bottom;

  // a box can be opened; the one of an empty level is open already
  const opensFromHere = id => id !== state.level && canOpen(state.model.nodes.get(id));

  // With Select, the first click of a double click opens the panel, which may move the drawing or come over the spot:
  // the second one is still for the box of the first, if it is where that box was. Gives that box
  const clickedBefore = e => {
    const [, id, at, , box] = state.lastTap;
    return state.mode === 'select' &&
      e.button === 0 &&
      !e.shiftKey &&
      at &&
      twiceInTime() &&
      near(e, at) &&
      within(box, e) &&
      opensFromHere(id)
      ? id
      : undefined;
  };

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

  // Ends the drag or the connection of a button still held: the person typed, or the drawing is made again. The release
  // then does nothing
  const endGesture = () => {
    if (!state.press || state.press.done) return;
    if (state.drag || state.press.end || draggingLink) hideToast();
    cancelDrag();
    if (draggingLink) state.linkFrom = null;
    draggingLink = false;
    state.press.done = true;
    drawOverlay();
  };

  // What was typed just before a press or a key may not be drawn yet. What is under it is found in the drawing that the
  // person sees; then the drawing is brought up to date, and the same box or arrow is found again there. Gives null when
  // it is gone
  // a field of the panel holds what was typed in it until it loses the focus
  const typedInPanel = () => $('panel').contains(document.activeElement);
  const settleHit = hit => {
    if (!isPending() && !typedInPanel()) return hit;
    const { level, linkFrom, view } = state,
      edges = state.scene?.edges,
      arrow = hit.arrow === undefined ? null : edges[hit.arrow],
      old = hit.box && sceneBox(hit.box);
    // the press would take the focus from the field a moment later, and the drawing made then would end the gesture
    if (typedInPanel()) document.activeElement.blur();
    // with an error in the text, the drawing is the same as before
    if (!settleDrawing()) return hit;
    if (state.level !== level || (linkFrom && !state.linkFrom)) return null;
    if (arrow) {
      // Lines can shift and collapsed boxes can hide different endpoints. Only follow a unique connection.
      const rel = arrow.rels[0],
        same = e => {
          const r = e.rels[0];
          return e.a === arrow.a && e.b === arrow.b && r.a === rel.a && r.b === rel.b &&
            r.dash === rel.dash && r.label === rel.label && r.tech === rel.tech;
        },
        matches = state.scene.edges.filter(same);
      if (matches.length !== 1 || edges.filter(same).length !== 1) return null;
      return { ...hit, arrow: state.scene.edges.indexOf(matches[0]) };
    }
    if (hit.box) {
      const n = sceneBox(hit.box);
      if (!n) return null;
      // the box stays under the pointer, or it would be dropped on another one
      setView([view[0] + n.x - old.x, view[1] + n.y - old.y, view[2], view[3]]);
    }
    return hit;
  };

  const drawRubberBand = (x, y) => {
    const n = sceneBox(state.linkFrom);
    if (!n) return;
    const [a, b] = toScene(x, y),
      [w, h] = sizeOf(n);
    drawOverlay(
      `<path d="M${n.x + w / 2} ${n.y + h / 2}L${a} ${b}" stroke="#e8590c" stroke-width="2.5" stroke-dasharray="7 6" fill="none"/>`,
    );
  };

  // a click gives the drawing the focus, and no outline, also after a key pressed with the focus still there
  addEventListener('pointerdown', e => drawing.contains(e.target) && drawing.classList.add('clicked'), true);
  // when the whole window loses the focus, the drawing keeps it for the return
  drawing.addEventListener('blur', () => document.activeElement !== drawing && drawing.classList.remove('clicked'));

  // The box of an empty level is not dragged: a drag that starts on it draws the rectangle, as on the background
  const drawsRectangle = press =>
    state.mode === 'select' && (!press.box || press.box === state.level) && press.arrow === undefined && !press.end;

  // The second press of a double click does not cut short the way to the level that the first one opened, so what it found
  // is of the level left behind. When it becomes a drag, it arrives first, and takes what is under its start there
  const dragAgain = press => {
    press.again = false;
    stopAnimation();
    Object.assign(press, hitTest(document.elementFromPoint(...press.start)), { end: undefined });
    press.lasso = !press.pan && drawsRectangle(press);
  };

  drawing.addEventListener('pointerdown', e => {
    const grab = !pointers.size && grabButton(e);
    if (grab) {
      moved = 0;
      settleDrawing();
      state.press = { grab, id: e.pointerId, start: [e.clientX, e.clientY] };
      // from the press on: the release is heard even outside the window
      try {
        drawing.setPointerCapture(e.pointerId);
      } catch {}
    } else if (!pointers.size) {
      moved = 0;
      // still on the way to another level: arrives first, and looks at what is under the pointer there
      const again = secondClick(e),
        arrived = !again && stopAnimation(),
        redrawn = isPending() || typedInPanel();
      state.press = settleHit(hitTest(arrived ? document.elementFromPoint(e.clientX, e.clientY) : e.target)) || { done: true };
      // the element that was pressed has left the page, or will on the way to another level, and the events of the pointer
      // would go with it
      if (redrawn || again)
        try {
          drawing.setPointerCapture(e.pointerId);
        } catch {}
      state.press.end = state.mode === 'select' ? e.target.dataset?.end : undefined;
      state.press.start = [e.clientX, e.clientY];
      state.press.shift = e.shiftKey;
      state.press.button = e.button;
      state.press.again = again;
      // only if the drawing moved since the first click: else, what is under the pointer is what the person clicked
      state.press.twin = state.lastTap[3] !== state.view.join() ? clickedBefore(e) : undefined;
      // the space bar holds the hand for another tool: a click opens nothing. With the hand, neither does the click that
      // closes a menu
      state.press.held =
        !!state.heldMode || (state.mode === 'hand' && ['menu', 'types', 'zoom-menu'].some(id => !$(id).hidden));
      state.press.lasso = drawsRectangle(state.press);
      if (state.found) {
        state.found = '';
        drawOverlay();
      }
      draggingLink = state.mode === 'connect' && !!state.press.box && !state.press.done;
      if (draggingLink && !state.linkFrom) {
        state.linkFrom = state.press.box;
        state.press.first = true;
        drawOverlay();
      }
    } else if (state.press) {
      state.press.multi = true;
      // from here on it is a zoom: when one finger lifts, the other one moves the screen, and neither takes a box along
      // nor draws the rectangle again
      state.press.pan = true;
      if (state.press.lasso) {
        state.press.lasso = false;
        drawOverlay();
      }
    }
    pointers.set(e.pointerId, [e.clientX, e.clientY]);
    // until the release, the pointer finds what is under a message, as the box where a connection ends
    $('notice').classList.add('through');
  });

  const moveScreen = (from, to) => {
    stopAnimation();
    const a = toScene(...from),
      b = toScene(...to);
    setView([state.view[0] - b[0] + a[0], state.view[1] - b[1] + a[1], state.view[2], state.view[3]]);
  };

  // Held in the drag of a system, this key takes it out of the frame of the company, and it becomes external. It is not
  // Control on a Mac, where Control and click is the right button
  const FREE_KEY = isMac ? { key: 'Meta', held: 'metaKey' } : { key: 'Control', held: 'ctrlKey' };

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

  // pressed or released with the pointer still, the key changes what the screen says at once. The browser does not tell
  // the release when the window has lost the focus
  const holdFreeKey = held => {
    if (!state.drag || !!state.drag.freed === held) return;
    state.drag.freed = held;
    moveDrag();
  };
  addEventListener('keydown', e => e.key === FREE_KEY.key && holdFreeKey(true), true);
  addEventListener('keyup', e => e.key === FREE_KEY.key && holdFreeKey(false), true);
  addEventListener('blur', () => holdFreeKey(false));

  drawing.addEventListener('pointermove', e => {
    const q = [e.clientX, e.clientY],
      p = pointers.get(e.pointerId);
    if (p && state.press && e.pointerType !== 'touch') {
      // as a bit of e.buttons: of the left one, or of a side button or the eraser of a pen
      const began = state.press.grab || [1, 4, 2, 8, 16, 32][state.press.button];
      // the button that began it is no longer down: with another one still held, it was let go as usual; with none,
      // the release was lost
      if (!(e.buttons & began)) return release(e, e.buttons ? 'pointerup' : 'pointercancel');
      // another button pressed on the way: this is not a click any more
      if (e.buttons & ~began) state.press.chord = true;
    }
    if (state.linkFrom && (e.pointerType !== 'touch' || p)) drawRubberBand(...q);
    if (!p) {
      if (e.pointerType !== 'touch' && !still) focusBox(hitTest(e.target).box, true);
      return;
    }
    moved += Math.hypot(q[0] - p[0], q[1] - p[1]);
    if (moved < 6) return;
    // nothing fades or pulses during a drag, of a box, of the screen or of a connection
    focusBox();
    try {
      drawing.setPointerCapture(e.pointerId);
    } catch {}
    if (state.press?.grab) {
      // the cursor of dragging, over anything of the drawing
      drawing.classList.add('panning', 'grabbed');
      if (e.pointerId === state.press.id) moveScreen(p, q);
      pointers.set(e.pointerId, q);
      return;
    }
    if (draggingLink) {
      pointers.set(e.pointerId, q);
      return;
    }
    if (state.press?.done) return;
    if (state.press?.again) dragAgain(state.press);
    // with Select, dragging the background draws a rectangle, which a second finger ends
    if (state.press?.lasso && pointers.size === 1) {
      const [a, b] = toScene(...state.press.start),
        [c, d] = toScene(...q),
        x = Math.min(a, c),
        y = Math.min(b, d),
        w = Math.abs(c - a),
        h = Math.abs(d - b),
        l = (state.press.picked = boxes()
          .filter(n => {
            const [width, height] = sizeOf(n),
              cx = n.x + width / 2,
              cy = n.y + height / 2;
            return cx > x && cx < x + w && cy > y && cy < y + h;
          })
          .map(n => n.id));
      drawOverlay(
        `<rect class="lasso" x="${x}" y="${y}" width="${w}" height="${h}" fill="#4a9ae0" fill-opacity=".1" stroke="#4a9ae0" stroke-width="${(1.5 * state.view[2]) / drawing.clientWidth}"/>` +
          l
            .map(sceneBox)
            .map(
              n =>
                `<rect x="${n.x - 9}" y="${n.y - 9}" width="${sizeOf(n)[0] + 18}" height="${sizeOf(n)[1] + 18}" rx="16" fill="none" stroke="#4a9ae0" stroke-width="2.5"/>`,
            )
            .join(''),
      );
      pointers.set(e.pointerId, q);
      return;
    }
    if (state.press?.end) {
      const s = selectedArrow();
      if (!s) return;
      const [a, b] = toScene(...q),
        n = (state.press.over = boxes().find(
          n => a > n.x - 8 && a < n.x + sizeOf(n)[0] + 8 && b > n.y - 8 && b < n.y + sizeOf(n)[1] + 8,
        )),
        o = state.press.end === 'a' ? s.pts[s.pts.length - 1] : s.pts[0],
        m = n && endProblem(state.press.end, n.id),
        c = m ? '#c1121f' : '#e8590c';
      drawOverlay(
        `<path d="M${o[0]} ${o[1]}L${a} ${b}" stroke="${c}" stroke-width="3" stroke-dasharray="7 6" fill="none"/><circle cx="${a}" cy="${b}" r="7" fill="${c}"/>` +
          (n
            ? `<rect x="${n.x - 8}" y="${n.y - 8}" width="${sizeOf(n)[0] + 16}" height="${sizeOf(n)[1] + 16}" rx="22" fill="${c}" fill-opacity=".1" stroke="${c}" stroke-width="3"/>`
            : ''),
      );
      const key = !n ? 'drop.dragEnd' : state.press.end === 'a' ? 'drop.arrowStarts' : 'drop.arrowPoints';
      toast(m ? m.type : 'tip', m ? m.text : () => t(key, { title: n?.title }), 'drag');
      pointers.set(e.pointerId, q);
      return;
    }
    if (!state.drag && state.mode === 'select' && pointers.size === 1 && state.press?.box && !state.press.pan) {
      if (state.errorLine || !canEdit()) {
        state.press.pan = true;
        return;
      }
      const x = sceneBox(state.press.box);
      state.drag = {
        box: x,
        element: drawing.querySelector(`.n[data-id="${x.id}"]`),
        from: toScene(...(state.press.start || q)),
      };
      state.drag.element.classList.add('dragging');
      state.drag.element.parentNode.insertBefore(state.drag.element, $('overlay'));
    }
    if (state.drag && pointers.size > 1) (cancelDrag(), (state.press.pan = true));
    if (state.drag) {
      state.drag.at = q;
      state.drag.freed = e[FREE_KEY.held];
      moveDrag();
      pointers.set(e.pointerId, q);
      return;
    }
    drawing.classList.add('panning');
    if (pointers.size === 1) {
      if (state.heldMode) state.press.pan = true;
      moveScreen(p, q);
    } else {
      const o = [...pointers].find(([k]) => k !== e.pointerId)[1],
        d = a => Math.hypot(a[0] - o[0], a[1] - o[1]) || 1;
      zoomBy(d(p) / d(q), ...toScene((q[0] + o[0]) / 2, (q[1] + o[1]) / 2));
    }
    pointers.set(e.pointerId, q);
  });

  // while drawing a connection with clicks, the source is chosen and the target is next
  const askForTarget = () => {
    const { title } = state.model.nodes.get(state.linkFrom);
    toast('tip', () => t('msg.nowClickUsed', { title }), 'stays');
  };

  const tap = (hit, direct) => {
    focusBox();
    toggleTypes(false);
    if (state.mode === 'connect') {
      if (!hit.box) {
        state.linkFrom = null;
        drawOverlay();
        return;
      }
      if (!state.linkFrom) {
        state.linkFrom = hit.box;
        drawOverlay();
      } else if (state.linkFrom !== hit.box) return connect(state.linkFrom, hit.box);
      askForTarget();
      return;
    }
    if (hit.shift && state.mode === 'select') {
      if (!hit.box) return;
      if (state.errorLine) return canEdit();
      state.lastTap = [0, ''];
      const l = selectedIds();
      return selectIds(l.includes(hit.box) ? l.filter(i => i !== hit.box) : [...l, hit.box]);
    }
    if (hit.box) {
      const now = performance.now(),
        k = state.model.nodes.get(hit.box)?.kids;
      // the left button, a finger or a pen; the other buttons still need "Open" or two clicks
      const oneClick = state.mode === 'hand' && hit.button === 0,
        twice = state.lastTap[1] === hit.box && twiceInTime();
      // one click opens only what has something inside; two open any box that "Details" would
      const opens = k ? oneClick || hit.opener || direct || twice : twice && opensFromHere(hit.box);
      if (opens && !hit.held) {
        if (!k) state.lastTap = [0, ''];
        if (hit.start && (!k || oneClick || hit.opener))
          opened = { time: now, at: hit.start, press: presses, mode: state.mode, box: hit.box };
        return goTo(hit.box);
      }
      // with where the box and the panel are at this click, before the panel of Select moves or covers anything
      state.lastTap = hit.held
        ? [0, '']
        : [
            now,
            hit.box,
            hit.start,
            state.view.join(),
            boxElement(hit.box)?.getBoundingClientRect(),
            $('panel').hidden ? null : $('panel').getBoundingClientRect(),
            presses,
          ];
      if (state.mode === 'hand') return;
      if (state.errorLine) return canEdit();
      select({ type: 'box', id: hit.box });
    } else if (hit.arrow !== undefined) {
      if (state.mode === 'hand') return;
      if (state.errorLine) return canEdit();
      select({ type: 'arrow', line: state.scene.edges[hit.arrow].rels[0].line });
    } else if (hit.domain !== undefined && state.mode === 'select') {
      if (state.errorLine) return canEdit();
      const key = 'domain ' + hit.domain,
        twice = hit.named && state.lastTap[1] === key && twiceInTime();
      state.lastTap = twice ? [0, ''] : [performance.now(), key, hit.start, '', null, null, presses];
      if (twice) editor.renameDomain(hit.domain);
      else editor.selectDomain(hit.domain);
    } else clearSelection();
  };

  const release = (e, type = e.type) => {
    const had = pointers.delete(e.pointerId),
      // a click of the right button, and not a drag of the screen, nor a click of the middle one
      asksMenu = had && type === 'pointerup' && [1, 2].includes(state.press?.grab) && moved < 6 && !state.press.chord;
    if (had && (state.press?.done || state.press?.grab)) {
    } else if (had && state.press?.lasso && moved >= 6) {
      if (type === 'pointerup' && !(state.errorLine && !canEdit()))
        selectIds([...new Set([...(state.press.shift ? selectedIds() : []), ...(state.press.picked || [])])]);
      else drawOverlay();
    } else if (had && state.press?.end) {
      hideToast();
      if (type === 'pointerup' && moved >= 6 && state.press.over) moveEnd(state.press.end, state.press.over.id);
      else drawOverlay();
    } else if (had && type === 'pointerup' && state.press) {
      if (moved < 6) {
        if (state.press.first) {
          askForTarget();
        } else if (state.press.again) Object.assign(opened, { time: performance.now(), press: presses });
        // two fingers that did not move are not a click that opens, and nor are two buttons with any tool
        else if (!(state.press.chord || (state.press.multi && state.mode === 'hand'))) {
          const box = state.press.twin;
          tap(box ? { ...state.press, box, arrow: undefined } : state.press);
        }
      } else if (draggingLink) {
        const n = hitTest(document.elementFromPoint(e.clientX, e.clientY)).box;
        if (n && n !== state.linkFrom) connect(state.linkFrom, n);
        else {
          state.linkFrom = null;
          drawOverlay();
        }
      }
    }
    if (state.drag) {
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
    if (!pointers.size) {
      $('notice').classList.remove('through');
      state.press = null;
      draggingLink = false;
      drawing.classList.remove('panning', 'grabbed');
    }
    if (asksMenu) editor.openMenuAt(e.clientX, e.clientY);
  };

  // the panel that the first click opened may be where the second one falls: it still opens the box, and nothing of the
  // panel is pressed. Not so where the panel already was at the first click
  $('panel').addEventListener(
    'pointerdown',
    e => {
      const box = clickedBefore(e);
      if (!box || within(state.lastTap[5], e)) return;
      e.preventDefault();
      e.stopPropagation();
      // the click that follows is then of the drawing: on the panel, it would cut the animation short (levels.js)
      try {
        drawing.setPointerCapture(e.pointerId);
      } catch {}
      tap({ box, start: [e.clientX, e.clientY], button: 0 });
    },
    true,
  );

  addEventListener('pointerup', release);

  addEventListener('pointercancel', release);

  drawing.addEventListener(
    'wheel',
    e => {
      e.preventDefault();
      zoomBy(Math.exp(Math.max(-60, Math.min(60, e.deltaY)) * 0.004), ...toScene(e.clientX, e.clientY));
    },
    { passive: false },
  );

  Object.assign(editor, { pointers, cancelDrag, endGesture, settleHit, tap, middlePressed, takeMenuKey });
})(globalThis.Arc23);
