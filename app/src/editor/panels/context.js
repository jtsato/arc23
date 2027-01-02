// The menu of the right button, of the menu key and of Shift+F10: over a box, what is done with it; over anything else,
// what is done with the level. Each option calls what already does it somewhere else on the screen.
(Arc23 => {
  const { editor, escapeXml, interfaceIcon, takesDomain } = Arc23;

  const {
    state,
    $,
    drawing,
    t,
    stopAnimation,
    settleDrawing,
    sceneBox,
    boxElement,
    selectedIds,
    focusBox,
    focusQuietly,
    holdBox,
    leaveBox,
    setLevelByKeys,
    canOpen,
    goTo,
    canGoBack,
    canGoForward,
    deleteSelection,
    destinationsOf,
    connectFrom,
    finishPanel,
    renderPanel,
    toast,
    popupMenu,
    takeMenuKey,
    ZOOM_ACTIONS,
    toggleZoomMenu,
    toggleMenu,
    canDuplicate,
    duplicate,
    chooseOwner,
    kindIcon,
  } = editor;

  const isDomain = id => state.model.nodes.get(id).kind === 'domain';

  const MENU_ICONS = {
    back: 'arrow-left',
    forward: 'arrow-right',
    up: 'arrow-up',
    organize: 'grid',
    toHorizontal: 'boxes-across',
    toVertical: 'boxes-down',
    fit: 'corners',
    enter: 'arrow-to-line',
    connect: 'arrow',
    duplicate: 'two-squares',
    delete: 'bin',
    properties: 'sliders',
    move: 'arrow-from-line',
  };

  // while it is open: the boxes that it is for, none for the level; its options; the place it opens at; whether it was
  // opened by a key; and what had the focus
  let ids = [],
    options = [],
    spot,
    byKey = false,
    before = null;

  // Each option: its icon, its text, whether it applies and what it does. An error in the text turns off what would change it
  const levelOptions = () => {
    const canChange = !state.errorLine,
      several = editor.boxes().length > 1,
      visit = way => () => {
        setLevelByKeys(byKey);
        history[way]();
      };
    return [
      ['back', 'context.back', canGoBack(), visit('back')],
      ['forward', 'context.forward', canGoForward(), visit('forward')],
      ['up', 'bar.up', !!state.level, () => $('up-level').click()],
      ['organize', 'bar.organize', canChange && several, () => $('organize').click()],
      state.scene.horizontal
        ? ['toVertical', 'context.toVertical', canChange && several, () => $('direction').click()]
        : ['toHorizontal', 'context.toHorizontal', canChange && several, () => $('direction').click()],
      ['fit', 'zoom.fit', true, ZOOM_ACTIONS.find(([name]) => name === 'zoom.fit')[2]],
    ];
  };

  // With several boxes, only what is done with all of them at once. A domain takes the ones that it can, and its message
  // says which stay out
  const boxOptions = () => {
    const [id] = ids,
      canChange = !state.errorLine,
      one = ids.length === 1;
    return [
      [
        'enter',
        'context.enter',
        one && id !== state.level && canOpen(state.model.nodes.get(id)),
        () => {
          setLevelByKeys(byKey);
          goTo(id);
        },
      ],
      ['connect', 'panel.connect', canChange && one && !isDomain(id) && editor.boxes().length > 1, () => connectFrom(id)],
      [
        'duplicate',
        'context.duplicate',
        canChange && canDuplicate(ids),
        () => {
          const copies = duplicate(ids) || [],
            // no copy on the screen: the box that was there keeps the focus
            box = copies.find(sceneBox) || ids.find(sceneBox);
          if (box) focusQuietly(box, { still: true, ring: byKey });
        },
      ],
      [
        'delete',
        'panel.delete',
        canChange,
        () => {
          if (one) state.selection = { type: 'box', id };
          deleteSelection();
        },
      ],
      ['properties', 'panel.label', canChange && one, () => editor.openProperties(id, byKey)],
      [
        'domain',
        'context.domain',
        canChange && !state.level && ids.some(i => takesDomain(state.model.nodes.get(i).kind)),
        () => editor.createDomain(ids, byKey),
      ],
      ['move', 'context.move', canChange && one && destinationsOf(id).length > 0, () => chooseOwner(id)],
    ];
  };

  // Beside a point, or beside a box: [left, top, right, bottom]. To the right and down; where there is no room, to the other
  // side; and whole on the screen in any case
  const EDGE = 4;
  const place = list => {
    const [left, top, right, bottom] = spot,
      { width, height } = list.getBoundingClientRect(),
      side = (after, before, size, room) => Math.max(EDGE, Math.min(after + size > room - EDGE ? before - size : after, room - EDGE - size));
    list.style.left = side(left, right, width, innerWidth) + 'px';
    list.style.top = side(bottom, top, height, innerHeight) + 'px';
  };

  const giveFocusBack = () => {
    if (!before || before === document.body) return;
    // the drawing or the panel may have been made again since
    const box = before.closest?.('#drawing .n')?.dataset.id,
      to = before.isConnected ? before : before.id && $(before.id);
    if (box && boxElement(box)) return focusQuietly(box, { still: true, ring: byKey });
    (to || drawing).focus({ preventScroll: true, ...(byKey && { focusVisible: true }) });
  };

  const { list, toggle } = popupMenu(null, 'context', {
    place,
    // with the pointer no option is marked, and the first arrow key goes to the first one
    first: items => (byKey && items[0]) || list,
    closed: hadFocus => {
      leaveBox();
      if (hadFocus) giveFocusBack();
    },
  });
  list.tabIndex = -1;

  const open = (id, where, keyed) => {
    byKey = keyed;
    before = document.activeElement;
    // what was being typed is finished first. A new box may take its name in the code from it
    const isNew = !!id && id === state.newBox,
      refused = finishPanel();
    if (isNew) id = state.newBox;
    if (refused) {
      // the key that waits shows in the panel, which stays open
      if (!$('panel').hidden) renderPanel();
      toast('warning', refused);
    }
    // gone with what was typed
    if (id && !sceneBox(id)) return;
    toggleMenu(false);
    toggleZoomMenu(false);
    focusBox();
    ids = !id ? [] : selectedIds().includes(id) ? selectedIds() : [id];
    options = id ? boxOptions() : levelOptions();
    list.setAttribute(
      'aria-label',
      !id ? t('bar.diagram') : ids.length > 1 ? t('panel.boxes', { n: ids.length }) : state.model.nodes.get(id).title,
    );
    list.innerHTML = options
      .map(
        ([icon, text, on], i) =>
          `<button type="button" role="menuitem" tabindex="-1" data-i="${i}"${on ? '' : ' disabled'}>${icon === 'domain' ? kindIcon(icon) : interfaceIcon(MENU_ICONS[icon])}<span>${escapeXml(t(text))}</span></button>`,
      )
      .join('');
    spot = where();
    toggle(true);
    // the box that the menu is for keeps its ring
    if (id) holdBox(id, true);
  };

  // by the right button. The point stays free, so that a second press there is for the drawing
  const openMenuAt = (x, y) => {
    stopAnimation();
    open(document.elementFromPoint(x, y)?.closest('#drawing .n')?.dataset.id, () => [x + 2, y - 2, x - 2, y + 2], false);
  };

  // by a key: beside the box with the focus or, with none, in the middle of the drawing
  const openMenuByKey = () => {
    takeMenuKey();
    settleDrawing();
    const id = document.activeElement.closest('#drawing .n')?.dataset.id;
    open(
      id,
      () => {
        const { left, top, right, bottom } = (id ? boxElement(sceneBox(id) ? id : state.newBox) : drawing).getBoundingClientRect();
        return id ? [left, top - EDGE, right, bottom + EDGE] : [(left + right) / 2, (top + bottom) / 2, (left + right) / 2, (top + bottom) / 2];
      },
      true,
    );
  };

  list.addEventListener('click', e => {
    const option = options[e.target.closest('[data-i]')?.dataset.i];
    if (!option) return;
    // opened with the pointer and chosen with a key: the person goes on with the keyboard
    if (!e.detail) byKey = true;
    toggle(false);
    if (ids.length) focusQuietly(ids.at(-1), { still: true, ring: byKey });
    option[3]();
  });

  // the menu of the browser does not open over this one
  list.addEventListener('contextmenu', e => e.preventDefault());

  // The keys of the drawing do nothing while it is open. A shortcut with Ctrl closes it, and does what it always does
  list.addEventListener('keydown', e => {
    if (e.key === 'Tab') return;
    if (!e.ctrlKey && !e.metaKey) return e.stopPropagation();
    if (!['Control', 'Meta'].includes(e.key)) toggle(false);
  });

  // The drawing under it moves or changes. In a low window the menu itself scrolls
  addEventListener(
    'wheel',
    e => {
      if (!list.contains(e.target) || list.scrollHeight <= list.clientHeight) toggle(false);
    },
    { capture: true, passive: true },
  );
  for (const type of ['popstate', 'hashchange']) addEventListener(type, () => toggle(false));

  Object.assign(editor, { openMenuAt, openMenuByKey });
})(globalThis.Arc23);
