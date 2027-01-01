// What a click on the drawing does, alone or as the second of a double one.
(Arc23 => {
  const { editor } = Arc23;

  const {
    state,
    $,
    drawing,
    toast,
    selectedIds,
    selectIds,
    drawOverlay,
    goTo,
    canOpen,
    boxElement,
    canEdit,
    connect,
    t,
    clearSelection,
    select,
    toggleTypes,
    focusBox,
  } = editor;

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

  // the press that came right after the click that opened a box was part of it, and ended now
  const clickedAgain = () => Object.assign(opened, { time: performance.now(), press: presses });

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

  Object.assign(editor, { secondClick, clickedBefore, clickedAgain, askForTarget, tap });
})(globalThis.Arc23);
