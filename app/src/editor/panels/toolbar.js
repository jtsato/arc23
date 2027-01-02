// The toolbar and the list of types.
(Arc23 => {
  const { editor, CLOUD_LIST, LANGUAGE_LIST, PRODUCTS, escapeXml, lineIcon, texts, translate, takesDomain } = Arc23;

  const {
    state,
    $,
    KIND_NAMES,
    kindLabel,
    t,
    onLanguage,
    byFinger,
    onPointer,
    kindIcon,
    toast,
    updateCanvasClass,
    drawOverlay,
    addBox,
    clearSelection,
    isNarrow,
    boxElement,
    withoutAccents,
    markedList,
    legendSpace,
    fitPositions,
    controlsWidth,
  } = editor;

  const TOOL_ICONS = { hand: 'open-hand', select: 'pointer', connect: 'arrow', more: 'dots', client: 'screen-and-phone' },
    buttonContent = id =>
      lineIcon(TOOL_ICONS[id], 1.7) + '<span class="only-read"></span>',
    toolButton = id => `<button type="button" data-tool="${id}">${buttonContent(id)}</button>`;

  // the buttons of the types, from the most used to the least used, with the pair of each one in the same position in every
  // cloud. 'client' is not a type: its button opens a row with the types in CLIENT_KINDS
  const GENERIC = {
    toolbar: ['person', 'system', 'client', 'service', 'database', 'queue', 'gateway', 'files', 'warehouse', 'nosql', 'external'],
  };
  const CLIENT_KINDS = ['web', 'mobile'];

  // one of them is always marked: the tool in use. setMode marks it, also when the editor opens
  const MODES = ['select', 'hand', 'connect'];

  $('toolbar').innerHTML = MODES.map(toolButton).join('') + '<hr>' + toolButton('more');

  const moreButton = $('toolbar').querySelector('[data-tool=more]');

  moreButton.setAttribute('aria-expanded', false);

  // the same element for good: its menu stays tied to it
  const clientButton = document.createElement('button');
  clientButton.type = 'button';
  clientButton.id = 'client';
  clientButton.innerHTML = buttonContent('client');

  // the name of each button, after its icon, is read and not shown: the eye sees it in the tip
  const SHORTCUTS = { hand: 'H', select: 'V', connect: 'L', more: 'A' };
  const labelToolbar = () =>
    $('toolbar')
      .querySelectorAll('[data-tool],[data-kind],#client')
      .forEach(b => {
        const { tool, kind } = b.dataset;
        // the products keep their names
        b.lastChild.textContent = PRODUCTS[kind] ? kindLabel(kind) : t('tool.' + (tool || kind || b.id));
        if (tool) b.setAttribute('aria-description', t('tool.' + tool + 'Title'));
        if (SHORTCUTS[tool]) b.setAttribute('aria-keyshortcuts', SHORTCUTS[tool]);
        if (!tool) markType(b, kind);
      });

  // In an open domain only systems go: the other types are off. They keep the focus and the tip, which says why
  const isOff = kind => !takesDomain(kind) && state.model?.nodes.get(state.level)?.kind === 'domain',
    sayOff = () => toast('warning', () => t('msg.onlySystems'));
  function markType(b, kind) {
    if (isOff(kind)) {
      b.setAttribute('aria-disabled', true);
      b.setAttribute('aria-description', t('msg.onlySystems'));
    } else for (const name of ['aria-disabled', 'aria-description']) b.removeAttribute(name);
  }
  const markTypes = () => {
    for (const b of $('tools').querySelectorAll('[data-kind],#client')) markType(b, b.dataset.kind);
    for (const b of $('types-list').querySelectorAll('[data-kind]')) markType(b, b.dataset.kind);
  };

  // The toolbar is a single stop of Tab, the last button that had the focus, and the arrows go through the others. While that
  // one has no room, the stop is More types, which has its type
  let lastButton = $('toolbar').firstElementChild;
  const tabStop = () => (lastButton.hidden ? moreButton : lastButton);
  const placeStop = () => {
    for (const b of $('toolbar').querySelectorAll('button')) b.tabIndex = b === tabStop() ? 0 : -1;
  };

  // the order in which the buttons of the types leave the toolbar: from position 10 up to 3, and only then System and
  // Person, with External last of all
  const leavesStanding = types => [...types.slice(2, -1).reverse(), 'system', 'person', types.at(-1)];
  // where the toolbar lies down, on a narrow screen, the ones that stay to the end are System, Database and Service
  const leavesLying = ([person, system, client, service, database, ...rest]) => [
    ...rest.slice(0, -1).reverse(),
    rest.at(-1),
    client,
    person,
    system,
    database,
    service,
  ];

  // takes from the toolbar, one by one, the types that do not fit in its room. It starts from all of them, so that the
  // same size always gives the same toolbar. They are all in More types. Before that, where a few pixels less of space
  // between the groups (.tight) are enough, as with a legend of three rows, none leaves. Where not even that is enough, undo and redo go to
  // the row of the legend
  const fitToolbar = (positions = true) => {
    const bar = $('toolbar'),
      types = [...bar.querySelectorAll('[data-kind],#client')],
      idOf = b => b.dataset.kind || b.id,
      leaves = (isNarrow() ? leavesLying : leavesStanding)(types.map(idOf)),
      focused = bar.contains(document.activeElement);
    // only along the toolbar: across it, the name of a cloud may be a little wider than its button
    const spills = () => (isNarrow() ? bar.scrollWidth > bar.clientWidth : bar.scrollHeight > bar.clientHeight);
    const fit = low => {
      const tighten = on => $('tools').classList.toggle('tight', on);
      $('tools').classList.toggle('low', low);
      tighten(false);
      controlsWidth();
      legendSpace();
      types.forEach(b => (b.hidden = false));
      if (!low && spills()) {
        tighten(true);
        if (spills()) tighten(false);
      }
      leaves.every(k => spills() && (types.find(b => idOf(b) === k).hidden = true));
    };
    $('tools').classList.remove('low', 'tight');
    if (positions) fitPositions();
    fit(false);
    if (spills() || $('history').getBoundingClientRect().top < bar.getBoundingClientRect().bottom) fit(true);
    bar.setAttribute('aria-orientation', isNarrow() ? 'horizontal' : 'vertical');
    placeStop();
    // the focus does not leave with its button. The person asked for nothing: no tip shows
    if (focused && document.activeElement !== tabStop()) {
      tabStop().focus({ preventScroll: true });
      hideTip();
    }
  };

  const typeButton = kind => {
    if (kind === 'client') return clientButton;
    const b = document.createElement('button');
    b.type = 'button';
    b.dataset.kind = kind;
    b.innerHTML = kindIcon(kind) + '<span class="only-read"></span>';
    return b;
  };

  // whoever puts other types fits the toolbar after it. The stop of Tab, and the focus, go to the button in the same position
  const putTypes = ({ toolbar: types }) => {
    const old = [...$('toolbar').querySelectorAll('[data-kind],#client')],
      at = old.indexOf(lastButton),
      focused = document.activeElement === lastButton,
      visible = focused && lastButton.matches(':focus-visible'),
      buttons = types.map(typeButton);
    old.forEach(b => b.remove());
    moreButton.before(...buttons);
    labelToolbar();
    if (at >= 0) lastButton = buttons[at] || moreButton;
    placeStop();
    if (at >= 0 && focused) lastButton.focus({ preventScroll: true, focusVisible: visible });
  };
  // the observer fits these before they show: to measure them here too only makes the page open later
  putTypes(GENERIC);
  // the names of the two commands change the width of #controls, so a change of #controls alone does not choose them again:
  // an observer that changes what it observes is an error in the page. A change of #canvas is safe: the names do not change
  // its size, and #controls is inside it, so the browser still delivers that change in the same frame
  const sizes = new ResizeObserver(entries => fitToolbar(entries.some(e => e.target === $('canvas'))));
  sizes.observe($('canvas'));
  // its width changes with the language
  sizes.observe($('controls'));

  // The tip of a button, at once: under the mouse, with the focus of the keyboard, and while a finger is held on it, which
  // then adds nothing. Esc and the shortcuts close it, and the pointer can go over it
  const HOLD_MS = 500;
  let tipOf = null,
    holding,
    held = false;

  const hideTip = () => {
    clearTimeout(holding);
    tipOf = null;
    $('tip').hidden = true;
  };

  // the right of a button, or of the one that goes up, which is beside Select
  const besideOf = b => (b.dataset.tool === 'select' && !$('up-level').hidden ? $('up-level') : b).getBoundingClientRect().right;

  const showTip = b => {
    const tip = $('tip');
    // the list of types opens where the tip of its button would be
    if (b.getAttribute('aria-expanded') === 'true') return hideTip();
    const key = b.getAttribute('aria-keyshortcuts');
    tipOf = b;
    tip.innerHTML = escapeXml(b.getAttribute('aria-label') || b.textContent) + (key ? `<kbd>${key}</kbd>` : '') + (b.ariaDisabled === 'true' ? `<small>${escapeXml(t('msg.onlySystems'))}</small>` : '');
    tip.hidden = false;
    // beside the button, or under it where the buttons are in a row, as the toolbar that lies down, and never past the edge
    const row = b.closest('.popup'),
      lying = row || isNarrow(),
      origin = $('canvas').getBoundingClientRect(),
      r = b.getBoundingClientRect(),
      inside = (v, room) => Math.max(4, Math.min(v, room - 4));
    const left = lying ? r.x + r.width / 2 - origin.x - tip.offsetWidth / 2 : besideOf(b) - origin.x + 8,
      under = r.bottom - origin.y + 8,
      // over a row with no room under it, as the tip may not cover the other buttons
      over = row && under + tip.offsetHeight > origin.height - 4;
    tip.classList.toggle('under', !!lying && !over);
    tip.classList.toggle('over', !!over);
    // and beside the toolbar that stands, the one of a row does not start before the row
    tip.style.left =
      inside(row && !isNarrow() ? Math.max(left, row.getBoundingClientRect().x - origin.x) : left, origin.width - tip.offsetWidth) + 'px';
    tip.style.top =
      inside(
        over ? r.y - origin.y - 8 - tip.offsetHeight : lying ? under : r.y + r.height / 2 - origin.y - tip.offsetHeight / 2,
        origin.height - tip.offsetHeight,
      ) + 'px';
  };

  // puts the tip beside its button again, when the toolbar moved under it
  const placeTip = () => {
    if (tipOf) tipOf.checkVisibility() ? showTip(tipOf) : hideTip();
  };

  const toolbar = $('toolbar');
  new ResizeObserver(placeTip).observe($('canvas'));
  const leave = e => {
    if (e.pointerType === 'touch' || tipOf?.contains(e.relatedTarget) || $('tip').contains(e.relatedTarget)) return;
    // back to the button that has the focus of the keyboard
    const focused = document.querySelector('#toolbar :focus-visible, .popup :focus-visible');
    focused ? showTip(focused) : hideTip();
  };
  $('tip').addEventListener('pointerout', leave);
  toolbar.addEventListener('focusin', e => {
    lastButton = e.target.closest('button') || lastButton;
    placeStop();
  });
  // all four arrows, so that it is the same where the toolbar lies down
  toolbar.addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return;
    const buttons = [...toolbar.querySelectorAll('button')].filter(b => !b.hidden),
      at = buttons.indexOf(document.activeElement),
      to = { ArrowDown: at + 1, ArrowRight: at + 1, ArrowUp: at - 1, ArrowLeft: at - 1, Home: 0, End: -1 }[e.key];
    if (to === undefined) return;
    // or the toolbar would scroll too
    e.preventDefault();
    buttons.at(to % buttons.length).focus();
  });
  // Tab scrolls the focused button into view after it got the focus
  toolbar.addEventListener('scroll', () => (tipOf === document.activeElement ? placeTip() : hideTip()));
  // what shows and hides the tips of a group of buttons: the toolbar, and the row that a button of it opens
  const giveTips = group => {
    group.addEventListener('pointerover', e => {
      const b = e.target.closest('button');
      if (b && e.pointerType !== 'touch') showTip(b);
    });
    group.addEventListener('pointerout', leave);
    group.addEventListener('focusin', e => {
      if (e.target.matches(':focus-visible')) showTip(e.target);
    });
    group.addEventListener('focusout', hideTip);
    group.addEventListener('pointerdown', e => {
      const b = e.target.closest('button');
      hideTip();
      held = false;
      if (b && e.pointerType === 'touch')
        holding = setTimeout(() => {
          showTip(b);
          // with no tip, as on More types with its list open, the click stays
          held = tipOf === b;
        }, HOLD_MS);
    });
    for (const type of ['pointerup', 'pointercancel'])
      group.addEventListener(type, e => {
        if (e.pointerType === 'touch') hideTip();
      });
    // holding a finger would open the menu of the browser
    group.addEventListener('contextmenu', e => e.preventDefault());
    group.addEventListener(
      'click',
      e => {
        // the click that ends a hold; the one of a key has no count
        if (held && e.detail) e.stopImmediatePropagation();
        held = false;
      },
      true,
    );
  };
  giveTips(toolbar);
  // the keys go on to the editor, which does with them what it always did
  document.addEventListener(
    'keydown',
    e => {
      const shortcut = !e.ctrlKey && !e.metaKey && !e.altKey && Object.values(SHORTCUTS).includes(e.key.toUpperCase());
      if (e.key === 'Escape' || shortcut) hideTip();
    },
    true,
  );

  // The tool that the editor opens with and goes back to: Select or, for the finger, the hand, as one finger on the
  // background would not move the screen with Select. A pointer that changes with the page open does not change the tool in
  // use, only the one to go back to
  const restingTool = () => (byFinger() ? 'hand' : 'select');

  // hand: moves the screen and opens boxes; select: chooses and moves boxes; connect: creates arrows
  function setMode(m) {
    state.mode = m;
    // chosen while the space bar is held, it is also the one to go back to
    if (state.heldMode) state.heldMode = m;
    state.linkFrom = null;
    updateCanvasClass();
    for (const tool of MODES) $('toolbar').querySelector(`[data-tool=${tool}]`).setAttribute('aria-pressed', tool === m);
    drawOverlay();
    if (m !== 'connect') editor.hideToast();
  }

  // a click on the marked type adds it
  const markFirst = markedList({ field: $('types-search'), list: $('types-list'), pick: o => o.click() });

  // what had the focus when the key opened the list
  let typesFrom = null;

  const toggleTypes = on => {
    typesFrom = null;
    $('types').hidden = !on;
    moreButton.setAttribute('aria-expanded', on);
    if (on) {
      $('types-search').value = '';
      listTypes();
      $('types-search').focus();
    }
  };

  // by its key, from anywhere on the page
  const openTypes = () => {
    const from = document.activeElement;
    toggleTypes(true);
    typesFrom = from;
  };

  // Esc gives the focus back to where the key was pressed, or to More types. A box may have been drawn again since, and a
  // menu has closed: its button is the one to go back to
  const leaveTypes = () => {
    const box = typesFrom?.closest('#drawing .n'),
      menu = typesFrom?.closest('[role=menu]'),
      back = box ? boxElement(box.dataset.id) : menu ? document.querySelector(`[aria-controls="${menu.id}"]`) : typesFrom;
    toggleTypes(false);
    if (back && back !== document.body && back.checkVisibility()) back.focus({ preventScroll: true, focusVisible: true });
    else moreButton.focus();
  };

  // the title of the group of a cloud. A language may have its own for a cloud, as the article of Portuguese changes
  const cloudTitle = ({ id, name }) => t(texts.en['types.' + id] ? 'types.' + id : 'types.cloud', { name });

  const listTypes = () => {
    const q = withoutAccents($('types-search').value.trim()),
      // by the name in the code, by the name in any language, or by the full name of the product
      names = k => [k, PRODUCTS[k]?.fullName, ...LANGUAGE_LIST.map(l => PRODUCTS[k]?.name || translate(l.id, 'kind.' + k))].join(' '),
      generic = [t('types.generic'), Object.keys(KIND_NAMES)],
      all = [generic, ...CLOUD_LIST.map(c => [cloudTitle(c), Object.keys(c.kinds), c.id])],
      g = (editor.typeGroups?.(all) || all)
        .map(([title, l]) => [title, l.filter(k => withoutAccents(names(k)).includes(q))])
        .filter(x => x[1].length);
    $('types-list').innerHTML =
      g
        .map(
          ([title, l], i) =>
            `<div role="group" aria-labelledby="types-group-${i}"><h3 id="types-group-${i}" role="presentation">${escapeXml(title)}</h3>` +
            l
              .map(
                k =>
                  `<button type="button" role="option" data-kind="${k}">${kindIcon(k)}<span>${escapeXml(kindLabel(k))}</span><small>${k}</small></button>`,
              )
              .join('') +
            '</div>',
        )
        .join('') || `<p>${t('types.none')}</p>`;
    markTypes();
    markFirst();
  };

  $('types-search').addEventListener('input', listTypes);

  // Clicking the active tool again goes back to the one of the start. That one stays when clicked again, with what is
  // selected
  const toggleTool = m => {
    // the space bar may be holding the hand for it
    const active = state.heldMode || state.mode,
      chosen = active === m ? restingTool() : m;
    state.lastTap = [0, ''];
    if (chosen !== active) clearSelection();
    setMode(chosen);
    if (state.mode === 'connect') toast('tip', () => t('msg.clickSource'), 'stays');
  };

  // what a click on a type does, in the toolbar, in More types and in the row of Client
  const addType = kind => {
    if (isOff(kind)) return sayOff();
    toggleTypes(false);
    setMode('select');
    addBox(kind);
  };

  // A button of the toolbar that opens a row of buttons beside it, or under it where the toolbar lies down. The items are of
  // whoever asks for it, by their role: there may be a title with them. tips: they show less than their name. All four arrows
  // go through them, and Esc, Tab or a press anywhere else closes the row.
  // With no button, whoever asks for it opens it: place(list) puts it on the screen, first() is what gets the focus, and
  // closed(hadFocus) gives the focus back
  const popupMenu = (button, id, { tips = false, place, first, closed } = {}) => {
    const list = document.createElement('div');
    button?.setAttribute('aria-haspopup', 'menu');
    button?.setAttribute('aria-expanded', false);
    button?.setAttribute('aria-controls', id);
    list.id = id;
    list.className = 'float popup';
    list.hidden = true;
    list.setAttribute('role', 'menu');
    if (button) list.setAttribute('aria-orientation', 'horizontal');
    if (tips) giveTips(list);
    (button ? $('canvas') : document.body).append(list);
    const itemsOf = () => [...list.querySelectorAll('[role^=menuitem]:not(:disabled)')];

    const placeBeside = () => {
      const origin = $('canvas').getBoundingClientRect(),
        r = button.getBoundingClientRect(),
        lying = isNarrow(),
        inside = (v, room) => Math.max(4, Math.min(v, room - 4)),
        // a title goes above the line of the button, and the items stay beside it
        above = itemsOf()[0].offsetTop - list.firstElementChild.offsetTop;
      list.style.left = inside((lying ? r.left : r.right + 8) - origin.left, origin.width - list.offsetWidth) + 'px';
      list.style.top = inside((lying ? r.bottom + 8 : r.top - above) - origin.top, origin.height - list.offsetHeight) + 'px';
    };

    const toggle = on => {
      const wasOpen = !list.hidden,
        hadFocus = list.contains(document.activeElement);
      list.hidden = !on;
      button?.setAttribute('aria-expanded', on);
      if (list.contains(tipOf) || (button && tipOf === button)) hideTip();
      if (!on) return wasOpen && closed?.(hadFocus);
      toggleTypes(false);
      (place || placeBeside)(list);
      (first?.(itemsOf()) || list.querySelector('[aria-checked=true]') || itemsOf()[0]).focus();
    };

    const close = () => {
      toggle(false);
      button?.focus();
    };

    button?.addEventListener('click', () => (button.ariaDisabled === 'true' ? sayOff() : toggle(list.hidden)));
    // a press between the items would take the focus, and Esc, out of the list
    list.addEventListener('mousedown', e => e.preventDefault());
    list.addEventListener('keydown', e => {
      const items = itemsOf(),
        at = items.indexOf(document.activeElement),
        to = { ArrowDown: at + 1, ArrowRight: at + 1, ArrowUp: Math.max(at, 0) - 1, ArrowLeft: Math.max(at, 0) - 1, Home: 0, End: -1 }[e.key];
      // Tab leaves from the button, so that the list does not stay open behind
      if (e.key === 'Tab') return close();
      if (e.key !== 'Escape' && to === undefined) return;
      // these keys are of the list, and not of the drawing
      e.preventDefault();
      e.stopPropagation();
      if (e.key === 'Escape') return close();
      items.at(to % items.length)?.focus();
    });
    // Tab, or a press anywhere else, closes it
    list.addEventListener('focusout', e => {
      if (e.relatedTarget && !list.contains(e.relatedTarget) && e.relatedTarget !== button) toggle(false);
    });
    document.addEventListener(
      'pointerdown',
      e => {
        if (!list.hidden && !list.contains(e.target) && !button?.contains(e.target)) toggle(false);
      },
      true,
    );
    addEventListener('resize', () => toggle(false));
    return { list, close, toggle };
  };

  const clientMenu = popupMenu(clientButton, 'clients');
  const labelClients = () => {
    clientMenu.list.setAttribute('aria-label', t('tool.client'));
    clientMenu.list.innerHTML = CLIENT_KINDS.map(
      k => `<button type="button" role="menuitem" tabindex="-1" data-client="${k}">${kindIcon(k)}${escapeXml(t('tool.' + k))}</button>`,
    ).join('');
  };
  labelClients();
  clientMenu.list.addEventListener('click', e => {
    const b = e.target.closest('[data-client]');
    if (!b) return;
    clientMenu.close();
    addType(b.dataset.client);
  });

  const useTool = e => {
    const b = e.target.closest('button');
    if (!b) return;
    const { tool: m, kind: k } = b.dataset;
    // the selector of the cloud and Client, which have their own menus
    if (!m && !k) return;
    if (m === 'more') return toggleTypes($('types').hidden);
    if (k) return addType(k);
    toggleTypes(false);
    toggleTool(m);
  };

  $('toolbar').addEventListener('click', useTool);

  $('types-list').addEventListener('click', useTool);

  // The button that goes up one level does it at the first click, whatever is selected or open; Esc ends one thing at a time.
  // The focus goes to the box left, as with Esc
  const upLevel = $('up-level');
  // a field being typed keeps the focus until the click, which finishes it
  upLevel.addEventListener('mousedown', e => editor.inPanel() && e.preventDefault());
  // The second click or tap of a quick pair may come when the button has already left: what is in its place now, as More types
  // or a box, does not take it. "leaving" is when and where the button was pressed, and "second" is that press, up to its click
  const PAIR_MS = 500;
  let leaving = null,
    second = false;
  const swallow = e => {
    if (e.type === 'pointerdown') {
      const { x, y, right, bottom } = leaving?.area ?? {};
      second = !!leaving && e.timeStamp - leaving.time < PAIR_MS && e.clientX >= x && e.clientX <= right && e.clientY >= y && e.clientY <= bottom;
      leaving = null;
    }
    if (!second) return;
    // the click of a key has no count, and is not of the pair
    if (e.type === 'click') {
      if (!e.detail) return;
      second = false;
    }
    if (upLevel.contains(e.target)) return;
    e.preventDefault();
    e.stopImmediatePropagation();
  };
  for (const type of ['pointerdown', 'mousedown', 'click']) addEventListener(type, swallow, true);
  // that press, with the button still there, does not take the focus from the box that the first one is going to
  upLevel.addEventListener('pointerdown', () => second && editor.setLevelByKeys(true));
  upLevel.addEventListener('click', e => {
    // on the way to the Overview, the second click only arrives
    if (!state.level) return;
    if (e.detail) leaving = { time: e.timeStamp, area: upLevel.getBoundingClientRect() };
    const refused = editor.finishPanel();
    toggleTypes(false);
    editor.setLevelByKeys(true);
    editor.goUp();
    if (refused) toast('warning', refused);
  });

  onLanguage(() => {
    hideTip();
    labelToolbar();
    labelClients();
    if (!$('types').hidden) listTypes();
  });

  // the descriptions of the tools say what the active one does when pressed again
  onPointer(labelToolbar);

  Object.assign(editor, { GENERIC, setMode, restingTool, toggleTypes, openTypes, leaveTypes, toggleTool, putTypes, fitToolbar, markTypes, popupMenu });
})(globalThis.Arc23);
