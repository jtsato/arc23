// The shortcuts: the table of all of them, which the help shows too (panels/shortcuts), and the keys of the ones that are
// not of a single part of the screen.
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
    hideToast,
    t,
    deleteSelection,
    clearSelection,
    setMode,
    restingTool,
    openTypes,
    leaveTypes,
    toggleTool,
    pointers,
    cancelDrag,
    settleHit,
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
    openLinked,
    format,
  } = editor;

  // what the lines of the table do, when it takes more than a call

  const SIDES = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowDown: [0, 1], ArrowUp: [0, -1] };

  const goToSide = (e, id) => {
    const next = nearestBox(boxes(), id, SIDES[e.key]);
    if (next) boxElement(next).focus({ preventScroll: true });
  };

  // chooses a box, as a click on it does with the tool in use
  const choose = (id, focusField = true) => {
    // not the second click of a double click, which would open the box
    state.lastTap = [0, ''];
    tap({ box: id });
    if (state.selection && focusField) $('panel').querySelector('input')?.focus();
  };

  const openProperties = (id, focusField) => {
    if (state.mode !== 'select') setMode('select');
    choose(id, focusField);
  };

  const openBox = (e, id, properties) => {
    // a key held down would go on into the boxes of the next level
    if (e.repeat || !settleHit({ box: id })) return;
    if (properties) openProperties(id);
    else if (state.mode === 'connect') choose(id);
    // the box of an empty level: the person is inside it already
    else if (id === state.level) return;
    else if (canOpen(state.model.nodes.get(id))) {
      setLevelByKeys(true);
      goTo(id);
    } else toast('info', () => t('msg.nothingInside'));
  };

  const zoom = action => () => {
    ensureDiagram(false);
    ZOOM_ACTIONS[action][2]();
  };

  // Esc ends one thing at a time, from what is in the air to the level
  const escape = e => {
    if (state.press?.lasso && pointers.size) {
      state.press.lasso = false;
      state.press.done = true;
      return drawOverlay();
    }
    if (state.press?.end) {
      state.press.end = undefined;
      state.press.done = true;
      hideToast();
      return drawOverlay();
    }
    if (state.drag) {
      state.press.pan = true;
      cancelDrag();
      hideToast();
      return;
    }
    if (!$('menu').hidden) return menuBack();
    if (!$('zoom-menu').hidden) return toggleZoomMenu(false);
    if (!$('types').hidden) return leaveTypes();
    if (state.mode === 'connect') return setMode(restingTool());
    if (state.selection) return clearSelection();
    // held down, it goes up one level only and keeps the tool
    if (e.target === source || e.repeat) return;
    // up a level with any tool, which stays; only on the Overview does it go back to the one of the start
    if (state.level) {
      setLevelByKeys(true);
      goUp();
    } else if (state.mode !== restingTool()) setMode(restingTool());
  };

  // held down, the key of a tool counts once: the active one, pressed again, goes back to the one of the start
  const useTool = tool => e => e.repeat || toggleTool(tool);

  // the key that opened More types, while it is held down, is not written in its search
  let opening = false;

  const addByKey = () => {
    ensureDiagram();
    toggleZoomMenu(false);
    editor.toggleMenu(false);
    openTypes();
    opening = true;
  };

  const holdHand = () => {
    if (state.heldMode || state.mode === 'hand' || pointers.size) return;
    state.heldMode = state.mode;
    state.mode = 'hand';
    updateCanvasClass();
  };

  // when a line of the table answers to its key

  // whoever reached a button with Tab, or with the arrows of the toolbar, can still press it with the space bar
  let fromTab = false;

  const command = e => e.ctrlKey || e.metaKey,
    inField = e => /INPUT|TEXTAREA|SELECT/.test(e.target.tagName),
    outOfField = e => !inField(e),
    // Shift makes no difference
    letter = e => !inField(e) && !command(e) && !e.altKey,
    alone = e => !command(e) && !e.altKey && !e.shiftKey,
    // with only the code on the screen, these keys are of the browser, which changes the size of the page
    zooms = e => command(e) && !e.altKey && state.screenMode !== 'code',
    fits = e => e.shiftKey && letter(e),
    // in the code or in the drawing, not in a field
    // the browser keeps its own menu in a field, and in the menus and lists of the page
    asksMenu = e =>
      (e.key === 'ContextMenu' || e.shiftKey) &&
      !command(e) &&
      !e.altKey &&
      !inField(e) &&
      state.screenMode !== 'code' &&
      !e.target.closest?.('[role="menu"]'),
    formats = e => e.shiftKey && e.altKey && !command(e) && (e.target === source || !inField(e)),
    givesHand = e =>
      !inField(e) &&
      !document.querySelector('dialog[open]') &&
      !e.target.closest?.('[role="menu"]') &&
      !(fromTab && e.target.closest?.('button,[tabindex]'));

  // Every shortcut, in the groups and in the order of the help. A line has:
  // - keys: how the help writes them. The ones that are words, and the actions of the mouse, are texts
  // - does: the text of what it does. Or hidden: the help does not show it, and why
  // - also: other keys that do the same, which the help does not show
  // - asWritten: the Control key also on a Mac, where Command with that key is of the system
  // and, for what is done:
  // - on: the key, by what it writes, in lower case; or code: by its place on the keyboard, which comes first and is for the
  //   keys that write something else on a Mac or with another layout
  // - when(event): the other keys held, and where the focus is. Between two lines that answer, the first one does
  // - run(event, box)
  // - place: 'page' if it does not say; 'box' or 'domain', with the focus on one; 'dialog', with one open, when the page does not
  //   answer; or 'hold', until the key is released
  // - native: the browser goes on and does its part too
  // - by: in the place of all these, the file that answers to it, or the browser
  const SHORTCUTS = [
    [
      'keys.tools',
      [
        { keys: 'V', does: 'keys.select', on: ['v'], when: letter, run: useTool('select'), native: true },
        { keys: 'H', does: 'keys.handOn', on: ['h'], when: letter, run: useTool('hand'), native: true },
        { keys: 'L', does: 'keys.connect', on: ['l'], when: letter, run: useTool('connect'), native: true },
        { keys: 'A', does: 'keys.types', on: ['a'], when: letter, run: addByKey },
        { keys: 'keys.space', does: 'keys.hand', place: 'hold', code: 'Space', when: givesHand, run: holdHand },
        { keys: 'Esc', does: 'keys.clear', on: ['escape'], run: escape, native: true },
        { keys: 'Esc', hidden: 'closes the label of a box in a small drawing, and nothing else, as the name of a button', by: 'canvas/label' },
        { keys: '?', does: 'keys.list', on: ['?'], when: outOfField, run: () => editor.openShortcuts() },
        {
          keys: '?',
          hidden: 'the line above says that it closes the list too',
          place: 'dialog',
          on: ['?'],
          when: () => $('shortcuts').open,
          run: () => $('shortcuts').close(),
          native: true,
        },
      ],
    ],
    [
      'keys.editing',
      [
        { keys: 'Ctrl+Enter', does: 'keys.properties', place: 'box', on: ['enter'], when: command, run: (e, id) => openBox(e, id, true) },
        {
          keys: 'Ctrl+Enter',
          hidden: 'in the list of connected boxes, edits the connection of the marked row, as the button of the list says',
          by: 'panels/linked',
        },
        { keys: 'keys.rightClick', does: 'keys.menu', by: 'canvas/pointer' },
        {
          keys: 'Shift+F10',
          does: 'keys.menuByKey',
          also: ['ContextMenu'],
          on: ['f10', 'contextmenu'],
          when: asksMenu,
          run: e => e.repeat || editor.openMenuByKey(),
        },
        { keys: 'keys.shiftClick', does: 'keys.addRemove', by: 'canvas/pointer' },
        { keys: 'keys.ctrlDrag', does: 'keys.toExternal', by: 'canvas/pointer' },
        { keys: 'Ctrl+C', does: 'keys.copy', by: 'canvas/clipboard' },
        { keys: 'Ctrl+V', does: 'keys.paste', by: 'canvas/clipboard' },
        // on a recent drawing, in panels/recent
        {
          keys: 'Delete',
          does: 'keys.delete',
          also: ['Backspace'],
          on: ['delete', 'backspace'],
          when: e => letter(e) && (state.selection || editor.domainInHand()) && $('menu').hidden,
          run: () => (editor.domainInHand() ? editor.deleteDomain() : deleteSelection()),
        },
        // the space bar too, as on a box: a key that a button always takes
        { keys: 'Enter', does: 'keys.renameDomain', place: 'domain', on: ['enter', ' '], run: (e, name) => e.repeat || editor.renameDomain(name) },
        { keys: 'Enter', hidden: 'in the field of the name of a domain, confirms it, as Tab does, as in any form', by: 'canvas/domains' },
        { keys: 'Esc', hidden: 'in the field of the name of a domain, gives up, as the line of Esc says', by: 'canvas/domains' },
        { keys: 'Ctrl+Z', does: 'keys.undo', on: ['z'], when: e => command(e) && !e.shiftKey, run: () => undo(-1) },
        { keys: 'Ctrl+Shift+Z', does: 'keys.redo', also: ['Ctrl+Y'], on: ['z', 'y'], when: command, run: () => undo(1) },
        { keys: 'keys.ctrlSpace', does: 'keys.complete', asWritten: true, by: 'code/complete' },
        { keys: 'Alt+Esc', does: 'keys.completeAlt', by: 'code/complete' },
        { keys: 'Tab', does: 'keys.template', by: 'code/complete' },
        { keys: 'Shift+Tab', does: 'keys.unindent', by: 'code/complete' },
        { keys: 'Shift+Alt+F', does: 'keys.format', code: 'KeyF', when: formats, run: e => e.repeat || format() },
        { keys: 'Esc', does: 'code.leave', by: 'code/complete' },
        { keys: 'Enter', hidden: 'in the code, a new line with the same indentation, as in any editor', by: 'code/code' },
        { keys: 'Enter', hidden: 'in a field of the properties, confirms and closes them, as in any form', by: 'panels/panel' },
        { keys: 'Esc', hidden: 'in a field of the properties, cancels what was being typed and closes them, as the line of Esc says', by: 'panels/panel' },
      ],
    ],
    [
      'keys.navigation',
      [
        { keys: 'keys.click', does: 'keys.openHand', by: 'canvas/pointer' },
        { keys: 'keys.doubleClick', does: 'keys.openSelect', by: 'canvas/pointer' },
        // the space bar only gets here when the focus came with Tab: otherwise it gives the hand
        { keys: 'Enter', does: 'keys.enter', also: ['Space'], place: 'box', on: ['enter', ' '], run: (e, id) => openBox(e, id) },
        { keys: 'Tab', does: 'keys.tab', by: 'the browser' },
        { keys: 'keys.arrows', does: 'keys.closest', place: 'box', on: Object.keys(SIDES).map(k => k.toLowerCase()), when: alone, run: goToSide },
        {
          keys: 'G',
          does: 'keys.linked',
          place: 'box',
          on: ['g'],
          when: alone,
          run: (e, id) => !e.repeat && settleHit({ box: id }) && openLinked(id),
        },
        { keys: 'Esc', does: 'keys.up', on: ['escape'], run: escape, native: true },
        { keys: 'keys.drag', does: 'keys.move', by: 'canvas/pointer' },
        { keys: 'keys.rightButton', does: 'keys.moveAny', by: 'canvas/pointer' },
        { keys: 'keys.scroll', does: 'keys.zoom', by: 'canvas/pointer' },
        { keys: 'Ctrl++', does: 'keys.zoomIn', also: ['Ctrl+='], on: ['+', '='], when: zooms, run: zoom(0) },
        { keys: 'Ctrl+-', does: 'keys.zoomOut', also: ['Ctrl+_'], on: ['-', '_'], when: zooms, run: zoom(1) },
        { keys: 'Ctrl+0', does: 'keys.zoomReset', on: ['0'], when: zooms, run: zoom(4) },
        { keys: 'Shift+1', does: 'keys.fit', code: 'Digit1', when: fits, run: zoom(2) },
        { keys: 'Shift+2', does: 'keys.zoomSelection', code: 'Digit2', when: fits, run: zoom(3) },
        { keys: 'Ctrl+K', does: 'keys.find', on: ['k'], when: command, run: () => openSearch() },
        {
          keys: 'Ctrl+K',
          hidden: 'the same key closes the search',
          place: 'dialog',
          on: ['k'],
          when: command,
          run: () => $('search').close(),
        },
        {
          keys: 'Ctrl+B',
          does: 'keys.code',
          on: ['b'],
          when: command,
          run: () => setScreen(state.screenMode === 'both' ? 'diagram' : 'both', true),
        },
        { keys: 'keys.arrows', hidden: 'left and right on the divider change the width of the code, as in any page', by: 'code/code' },
        // and in the other menus and lists
        { keys: 'keys.arrows', hidden: 'go through a menu, a list or the toolbar, with Home, End, Enter, Tab and Esc, as in any page', by: 'panels/menu' },
      ],
    ],
    [
      'keys.file',
      [
        { keys: 'Ctrl+O', does: 'keys.openFile', on: ['o'], when: command, run: () => pickFile() },
        { keys: 'Ctrl+S', does: 'keys.save', on: ['s'], when: command, run: () => downloadModel() },
      ],
    ],
  ];

  const lines = SHORTCUTS.flatMap(([, group]) => group).filter(line => line.run);

  // the line of the table that answers to a key in a place
  const lineOf = (e, place = 'page') => {
    const key = e.key?.toLowerCase(),
      find = isKey => lines.find(line => (line.place || 'page') === place && isKey(line) && (!line.when || line.when(e)));
    return find(line => line.code && line.code === e.code) || find(line => line.on?.includes(key));
  };

  const answer = (line, e, box) => {
    if (!line) return;
    if (!line.native) e.preventDefault();
    line.run(e, box);
  };

  drawing.addEventListener('keydown', e => {
    const pressed = e.target.closest?.('.n'),
      // a key on the way to another level arrives first (levels.js): its box has left the drawing, and the key is for
      // the box that has the focus now, if any has it
      n = pressed && !pressed.isConnected ? document.activeElement.closest('#drawing .n') : pressed;
    if (n) return answer(lineOf(e, 'box'), e, n.dataset.id);
    const domain = e.target.closest?.('.domain');
    if (domain) answer(lineOf(e, 'domain'), e, domain.dataset.domain);
  });

  // the button of the panel that opens a box, pressed with the keyboard: a click that no pointer made
  $('panel').addEventListener(
    'click',
    e => {
      if (!e.detail && e.target.closest('[data-action="open"]')) setLevelByKeys(true);
    },
    true,
  );

  // holding the space bar gives the hand, and releasing it goes back to the previous tool, with the same selection

  const releaseSpace = () => {
    if (state.heldMode) {
      state.mode = state.heldMode;
      state.heldMode = null;
      updateCanvasClass();
    }
  };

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
      if (!e.repeat) opening = false;
      if (opening) {
        e.preventDefault();
        return e.stopPropagation();
      }
      if (e.key === 'Tab' || (/^(Arrow|Home|End)/.test(e.key) && e.target.closest?.('[role="toolbar"]'))) fromTab = true;
      const line = lineOf(e, 'hold');
      if (line) e.stopPropagation();
      answer(line, e);
    },
    true,
  );

  addEventListener(
    'keyup',
    e => {
      if (e.code !== 'Space') return;
      if (lineOf(e, 'hold')) e.preventDefault();
      releaseSpace();
    },
    true,
  );

  // with a dialog open, the keys belong to it
  addEventListener('keydown', e => answer(lineOf(e, document.querySelector('dialog[open]') ? 'dialog' : 'page'), e));

  Object.assign(editor, { SHORTCUTS, openProperties });
})(globalThis.Arc23);
