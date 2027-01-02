// Which gesture the mouse or the finger makes on the drawing.
(Arc23 => {
  const { editor } = Arc23;

  const {
    state,
    $,
    drawing,
    setView,
    stopAnimation,
    hideToast,
    sceneBox,
    boxes,
    sizeOf,
    selectedIds,
    selectIds,
    selectedArrow,
    drawOverlay,
    canEdit,
    moveEnd,
    connect,
    toScene,
    zoomBy,
    focusBox,
    isMac,
    isPending,
    settleDrawing,
    cancelDrag,
    startDrag,
    moveDrag,
    holdFreeKey,
    endDrag,
    drawRubberBand,
    dragEnd,
    secondClick,
    clickedBefore,
    clickedAgain,
    followsOpening,
    askForTarget,
    tap,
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

  // only if the drawing moved since the first click: else, what is under the pointer is what the person clicked
  const findTwin = e => (state.lastTap[3] !== state.view.join() ? clickedBefore(e) : undefined);
  // The press after the click that opened a box came late: only the mousedown says whether it is the second of a slow double
  // click. Until then it is taken as so, and moves nothing. If it is not, it begins again, as a press of its own
  const decide = again => {
    const { id, event, start, held } = state.press;
    if (again) {
      state.press.unsure = false;
      capture(id);
    } else {
      beginPress(event, document.elementFromPoint(...start));
      // the menu that was open at the press may have closed
      state.press.held ||= held;
    }
    pressed = { level: state.level, again };
  };
  drawing.addEventListener('mousedown', e => {
    const { press } = state;
    if (press?.unsure) decide(e.detail > 1);
    // the drawing may have moved since the first click of a slow double click
    else if (e.detail === 2 && press && !press.done && !press.grab && !press.again) press.twin ??= findTwin(e);
  });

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

  // a click gives the drawing the focus, and no outline, also after a key pressed with the focus still there
  addEventListener('pointerdown', e => drawing.contains(e.target) && drawing.classList.add('clicked'), true);
  // when the whole window loses the focus, the drawing keeps it for the return
  drawing.addEventListener('blur', () => document.activeElement !== drawing && drawing.classList.remove('clicked'));

  // An empty level is not dragged, neither its box nor its frame: a drag that starts on it draws the rectangle, as on the background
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

  const capture = id => {
    try {
      drawing.setPointerCapture(id);
    } catch {}
  };

  // "again" is the second press of a double click, and "unsure" the one that the mousedown still has to confirm
  const beginPress = (e, target, again = false, unsure = false) => {
    moved = 0;
    // still on the way to another level: arrives first, and looks at what is under the pointer there
    const arrived = !again && stopAnimation(),
      redrawn = isPending() || typedInPanel();
    state.press = settleHit(hitTest(arrived ? document.elementFromPoint(e.clientX, e.clientY) : target)) || { done: true };
    // the element that was pressed has left the page, or will on the way to another level, and the events of the pointer
    // would go with it
    if (redrawn || (again && !unsure)) capture(e.pointerId);
    state.press.end = state.mode === 'select' ? target?.dataset?.end : undefined;
    state.press.start = [e.clientX, e.clientY];
    state.press.shift = e.shiftKey;
    state.press.button = e.button;
    state.press.again = again;
    if (unsure && !state.press.done) Object.assign(state.press, { unsure, event: e, id: e.pointerId });
    state.press.twin = findTwin(e);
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
  };

  drawing.addEventListener('pointerdown', e => {
    const grab = !pointers.size && grabButton(e);
    if (grab) {
      moved = 0;
      settleDrawing();
      state.press = { grab, id: e.pointerId, start: [e.clientX, e.clientY] };
      // from the press on: the release is heard even outside the window
      capture(e.pointerId);
    } else if (!pointers.size) {
      const soon = secondClick(e),
        // the mousedown of a finger, and of the pencil of some tablets, only comes after the release
        unsure = !soon && e.pointerType === 'mouse' && followsOpening(e);
      beginPress(e, e.target, soon || unsure, unsure);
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

  // pressed or released with the pointer still, the key changes what the screen says at once. The browser does not tell
  // the release when the window has lost the focus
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
                `<rect x="${n.x - 9}" y="${n.y - 9}" width="${sizeOf(n)[0] + 18}" height="${sizeOf(n)[1] + 18}" rx="${n.r ? n.r + 9 : 16}" fill="none" stroke="#4a9ae0" stroke-width="2.5"/>`,
            )
            .join(''),
      );
      pointers.set(e.pointerId, q);
      return;
    }
    if (state.press?.end) {
      const s = selectedArrow();
      if (!s) return;
      dragEnd(s, q);
      pointers.set(e.pointerId, q);
      return;
    }
    if (!state.drag && state.mode === 'select' && pointers.size === 1 && state.press?.box && !state.press.pan) {
      if (state.errorLine || !canEdit()) {
        state.press.pan = true;
        return;
      }
      startDrag(q);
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
        } else if (state.press.again) clickedAgain(e);
        // two fingers that did not move are not a click that opens, and nor are two buttons with any tool
        else if (!(state.press.chord || (state.press.multi && state.mode === 'hand'))) {
          const { press } = state,
            box = press.twin;
          tap({ ...press, ...(box && { box, arrow: undefined }), time: e.timeStamp });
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
    if (state.drag) endDrag(type);
    if (!pointers.size) {
      $('notice').classList.remove('through');
      state.press = null;
      draggingLink = false;
      drawing.classList.remove('panning', 'grabbed');
    }
    if (asksMenu) editor.openMenuAt(e.clientX, e.clientY);
  };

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

  Object.assign(editor, { pointers, endGesture, settleHit, middlePressed, takeMenuKey });
})(globalThis.Arc23);
