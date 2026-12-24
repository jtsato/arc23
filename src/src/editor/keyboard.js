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
    nearestBox,
    goUp,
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
    openSearch,
    openShortcuts,
  } = editor;

  drawing.addEventListener('keydown', e => {
    const n = e.target.closest?.('.n'),
      side = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowDown: [0, 1], ArrowUp: [0, -1] }[e.key];
    if (n && side && !e.ctrlKey && !e.metaKey && !e.altKey && !e.shiftKey) {
      e.preventDefault();
      const next = nearestBox(state.scene.nodes, n.dataset.id, side);
      if (next) boxElement(next).focus({ preventScroll: true });
      return;
    }
    if (n && (e.key === 'Enter' || e.key === ' ')) {
      e.preventDefault();
      const id = n.dataset.id;
      if (state.mode === 'hand') setMode('select');
      tap({ box: id });
      if (state.selection) {
        state.panelFromKeyboard = true;
        $('panel').querySelector('input')?.focus();
      }
    }
  });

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

  addEventListener('pointerdown', () => (fromTab = false), true);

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
      ZOOM_ACTIONS[k === '0' ? 4 : /[-_]/.test(k) ? 1 : 0][2]();
      return;
    }
    if (e.shiftKey && !c && !e.ctrlKey && !e.metaKey && !e.altKey && /^Digit[12]$/.test(e.code)) {
      e.preventDefault();
      ZOOM_ACTIONS[e.code === 'Digit1' ? 2 : 3][2]();
      return;
    }
    if ((e.ctrlKey || e.metaKey) && k === 'b') {
      e.preventDefault();
      toggleCode(main.classList.contains('code-hidden'));
      return;
    }
    if ((e.ctrlKey || e.metaKey) && (k === 'z' || k === 'y')) {
      e.preventDefault();
      undo(k === 'y' || e.shiftKey ? 1 : -1);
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
      if (e.target === source) return;
      if (state.mode === 'select') return setMode('hand');
      if (state.level) goUp();
      return;
    }
    if (e.key === '?' && !c) {
      e.preventDefault();
      return openShortcuts();
    }
    if (c || e.ctrlKey || e.metaKey || e.altKey) return;
    if ((k === 'delete' || k === 'backspace') && state.selection) {
      e.preventDefault();
      deleteSelection();
    }
    if (k === 'v') toggleTool('select');
    if (k === 'l') toggleTool('connect');
  });
})(globalThis.Arc23);
