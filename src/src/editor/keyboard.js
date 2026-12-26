// Keyboard shortcuts.
(Arc23 => {
  const { editor } = Arc23;

  const {
    state,
    $,
    drawing,
    source,
    main,
    undo,
    updateCanvasClass,
    drawOverlay,
    boxElement,
    boxes,
    nearestBox,
    goUp,
    goTo,
    canOpen,
    setLevelByKeys,
    toast,
    t,
    deleteSelection,
    clearSelection,
    moreButton,
    setMode,
    toggleTypes,
    toggleTool,
    pointers,
    cancelDrag,
    tap,
    ZOOM_ACTIONS,
    toggleZoomMenu,
    menuBack,
    downloadModel,
    pickFile,
    toggleCode,
    setScreen,
    ensureDiagram,
    openSearch,
    openShortcuts,
    openLinked,
  } = editor;

  drawing.addEventListener('keydown', e => {
    const pressed = e.target.closest?.('.n'),
      // a key on the way to another level arrives first (levels.js): its box has left the drawing, and the key is for
      // the box that has the focus now, if any has it
      n = pressed && !pressed.isConnected ? document.activeElement.closest('#drawing .n') : pressed,
      side = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowDown: [0, 1], ArrowUp: [0, -1] }[e.key];
    if (n && side && !e.ctrlKey && !e.metaKey && !e.altKey && !e.shiftKey) {
      e.preventDefault();
      const next = nearestBox(boxes(), n.dataset.id, side);
      if (next) boxElement(next).focus({ preventScroll: true });
      return;
    }
    if (n && e.key.toLowerCase() === 'g' && !e.ctrlKey && !e.metaKey && !e.altKey && !e.shiftKey) {
      e.preventDefault();
      if (!e.repeat) openLinked(n.dataset.id);
      return;
    }
    if (n && (e.key === 'Enter' || e.key === ' ')) {
      e.preventDefault();
      // a key held down would go on into the boxes of the next level
      if (e.repeat) return;
      const id = n.dataset.id,
        properties = e.key === 'Enter' && (e.ctrlKey || e.metaKey);
      if (properties || state.mode === 'connect') {
        if (properties && state.mode !== 'select') setMode('select');
        // not the second click of a double click, which would open the box
        state.lastTap = [0, ''];
        tap({ box: id });
        if (state.selection) {
          state.panelFromKeyboard = true;
          $('panel').querySelector('input')?.focus();
        }
      }
      // the box of an empty level: the person is inside it already
      else if (id === state.level) return;
      else if (canOpen(state.model.nodes.get(id))) {
        setLevelByKeys(true);
        goTo(id);
      } else toast(() => t('msg.nothingInside'));
    }
  });

  // the button of the panel that opens a box, pressed with the keyboard: a click that no pointer made
  $('panel').addEventListener(
    'click',
    e => {
      if (!e.detail && e.target.closest('[data-action="open"]')) setLevelByKeys(true);
    },
    true,
  );

  // holding the space bar gives the hand, and releasing it goes back to the previous tool, with the same selection.
  // Whoever reached a button with Tab can still press it with the space bar

  let fromTab = false;

  const releaseSpace = () => {
      if (state.heldMode) {
        state.mode = state.heldMode;
        state.heldMode = null;
        updateCanvasClass();
      }
    },
    isHandKey = e =>
      e.code === 'Space' &&
      !/INPUT|TEXTAREA|SELECT/.test(e.target.tagName) &&
      !document.querySelector('dialog[open]') &&
      !e.target.closest?.('[role="menu"]') &&
      !(fromTab && e.target.closest?.('button,[tabindex]'));

  addEventListener(
    'pointerdown',
    () => {
      fromTab = false;
      setLevelByKeys(false);
    },
    true,
  );

  addEventListener('blur', releaseSpace);

  addEventListener(
    'keydown',
    e => {
      if (e.key === 'Tab') fromTab = true;
      if (!isHandKey(e)) return;
      e.preventDefault();
      e.stopPropagation();
      if (!state.heldMode && state.mode !== 'hand' && !pointers.size) {
        state.heldMode = state.mode;
        state.mode = 'hand';
        updateCanvasClass();
      }
    },
    true,
  );

  addEventListener(
    'keyup',
    e => {
      if (e.code !== 'Space') return;
      if (isHandKey(e)) e.preventDefault();
      releaseSpace();
    },
    true,
  );

  addEventListener('keydown', e => {
    const c = /INPUT|TEXTAREA|SELECT/.test(e.target.tagName),
      k = e.key.toLowerCase();
    // with a dialog open, the keys belong to it
    if (document.querySelector('dialog[open]')) {
      if (e.key === '?' && $('shortcuts').open) $('shortcuts').close();
      if ((e.ctrlKey || e.metaKey) && k === 'k') {
        e.preventDefault();
        $('search').close();
      }
      return;
    }
    if ((e.ctrlKey || e.metaKey) && k === 'k') {
      e.preventDefault();
      openSearch();
      return;
    }
    if ((e.ctrlKey || e.metaKey) && !e.altKey && /^[-+=_0]$/.test(k)) {
      e.preventDefault();
      ensureDiagram(false);
      ZOOM_ACTIONS[k === '0' ? 4 : /[-_]/.test(k) ? 1 : 0][2]();
      return;
    }
    if (e.shiftKey && !c && !e.ctrlKey && !e.metaKey && !e.altKey && /^Digit[12]$/.test(e.code)) {
      e.preventDefault();
      ensureDiagram(false);
      ZOOM_ACTIONS[e.code === 'Digit1' ? 2 : 3][2]();
      return;
    }
    if ((e.ctrlKey || e.metaKey) && k === 'b') {
      e.preventDefault();
      setScreen(state.screenMode === 'both' ? 'diagram' : 'both', true);
      return;
    }
    if ((e.ctrlKey || e.metaKey) && (k === 'z' || k === 'y')) {
      e.preventDefault();
      undo(k === 'y' || e.shiftKey ? 1 : -1);
      return;
    }
    if (k === 'f' && e.shiftKey && !e.ctrlKey && !e.metaKey && !e.altKey) {
      e.preventDefault();
      formatCode();
      return;
    }
    if ((e.ctrlKey || e.metaKey) && k === 's') {
      e.preventDefault();
      downloadModel();
      return;
    }
    if ((e.ctrlKey || e.metaKey) && k === 'o') {
      e.preventDefault();
      pickFile();
      return;
    }
    if (e.key === 'Escape') {
      if (state.press?.lasso && pointers.size) {
        state.press.lasso = false;
        state.press.done = true;
        return drawOverlay();
      }
      if (state.press?.end) {
        state.press.end = undefined;
        state.press.done = true;
        $('toast').hidden = true;
        return drawOverlay();
      }
      if (state.drag) {
        state.press.pan = true;
        cancelDrag();
        $('toast').hidden = true;
        return;
      }
      if (!$('menu').hidden) return menuBack();
      if (!$('zoom-menu').hidden) return toggleZoomMenu(false);
      if (!$('types').hidden) {
        toggleTypes(false);
        return moreButton.focus();
      }
      if (state.mode === 'connect') return setMode('hand');
      if (state.selection) return clearSelection();
      // held down, it goes up one level only and does not leave Select
      if (e.target === source || e.repeat) return;
      // up a level with any tool, which stays; only on the Overview does it go back to the hand
      if (state.level) {
        setLevelByKeys(true);
        goUp();
      } else if (state.mode === 'select') setMode('hand');
      return;
    }
    if (e.key === '?' && !c) {
      e.preventDefault();
      return openShortcuts();
    }
    if (c || e.ctrlKey || e.metaKey || e.altKey) return;
    if ((k === 'delete' || k === 'backspace') && state.selection && $('menu').hidden) {
      e.preventDefault();
      deleteSelection();
    }
    if (k === 'v') toggleTool('select');
    if (k === 'l') toggleTool('connect');
  }

  // format code: Shift+Alt+F, arranges two-space indent per level, trailing spaces, repeated spaces outside quotes, one space around =, arrows and before {, and consecutive blank lines become one
  function formatCode() {
    const text = source.value;
    if (!text.trim()) return;
    let lines = text.split('\n');
    lines = lines.map(line => {
      // remove trailing spaces
      line = line.replace(/ +$/, '');
      // replace tabs with two spaces
      line = line.replace(/\t/g, '  ');
      // collapse consecutive blank lines to one
      if (line.trim() === '' && lines.some(l => l.trim() !== '')) {
        // keep only the first blank line in a sequence
        while (lines.length > 1 && lines[lines.length - 1].trim() === '' && lines[lines.length - 2].trim() === '') {
          lines.pop();
        }
      }
      return line;
    });
    // remove trailing blank lines
    while (lines.length > 1 && lines[lines.length - 1].trim() === '') {
      lines.pop();
    }
    source.value = lines.join('\n');
  }
})(globalThis.Arc23);
