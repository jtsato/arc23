// The toolbar and the list of types.
(Arc23 => {
  const { editor, CLOUD_LIST, PRODUCTS, escapeXml, texts, translate } = Arc23;

  const {
    state,
    $,
    KIND_NAMES,
    kindLabel,
    t,
    onLanguage,
    kindIcon,
    toast,
    updateCanvasClass,
    drawOverlay,
    addBox,
    clearSelection,
    isNarrow,
    withoutAccents,
    markedList,
    legendSpace,
  } = editor;

  const TOOL_ICONS = {
      select: '<path d="M5 3l14 8-6 1.6L9.6 19z"/>',
      connect: '<path d="M4 20L19 5M10 5h9v9"/>',
      more: '<path d="M5 12h.01M12 12h.01M19 12h.01" stroke-width="3"/>',
      // a screen and a phone: the Web and the Mobile app
      client: '<path d="M11 15H3V5h15v3M7 19h4M9 15v4"/><rect x="14" y="11" width="7" height="10" rx="1.5"/>',
    },
    buttonContent = id =>
      `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${TOOL_ICONS[id]}</svg><span class="only-read"></span>`,
    toolButton = id => `<button type="button" data-tool="${id}">${buttonContent(id)}</button>`;

  // the buttons of the types, from the most used to the least used, with the pair of each one in the same position in every
  // cloud. 'client' is not a type: its button opens a menu with the types in CLIENT_KINDS
  const GENERIC = {
    toolbar: ['person', 'system', 'client', 'service', 'database', 'queue', 'gateway', 'files', 'warehouse', 'nosql', 'external'],
  };
  const CLIENT_KINDS = ['web', 'mobile'];

  $('toolbar').innerHTML = toolButton('select') + toolButton('connect') + '<hr>' + toolButton('more');

  const moreButton = $('toolbar').querySelector('[data-tool=more]');

  moreButton.setAttribute('aria-expanded', false);

  // the same element for good: its menu stays tied to it
  const clientButton = document.createElement('button');
  clientButton.type = 'button';
  clientButton.id = 'client';
  clientButton.innerHTML = buttonContent('client');

  // the name of each button, after its icon, is read and not shown: the eye sees it in the tip
  const SHORTCUTS = { select: 'V', connect: 'L' };
  const labelToolbar = () =>
    $('toolbar')
      .querySelectorAll('[data-tool],[data-kind],#client')
      .forEach(b => {
        const { tool, kind } = b.dataset;
        // the products keep their names
        b.lastChild.textContent = PRODUCTS[kind] ? kindLabel(kind) : t('tool.' + (tool || kind || b.id));
        if (tool) b.setAttribute('aria-description', t('tool.' + tool + 'Title'));
        if (SHORTCUTS[tool]) b.setAttribute('aria-keyshortcuts', SHORTCUTS[tool]);
      });

  // the order in which the buttons of the types leave the toolbar. The last one, External, never does
  let leaves = [];

  // takes from the toolbar, one by one, the types that do not fit in its room. It starts from all of them, so that the
  // same size always gives the same toolbar. They are all in More types. Where not even that is enough, undo and redo go to
  // the row of the legend. System and Person only leave a window too low for anything else
  const fitToolbar = () => {
    const bar = $('toolbar'),
      types = [...bar.querySelectorAll('[data-kind],#client')];
    const spills = () => bar.scrollHeight > bar.clientHeight || bar.scrollWidth > bar.clientWidth;
    const fit = low => {
      $('tools').classList.toggle('low', low);
      // on a narrow screen, the legend then ends where the group at the right starts
      $('canvas').style.setProperty('--controls-width', $('controls').offsetWidth + 'px');
      legendSpace();
      types.forEach(b => (b.hidden = false));
      leaves.every(k => spills() && (types.find(b => (b.dataset.kind || b.id) === k).hidden = true));
    };
    fit(false);
    if (spills() || $('history').getBoundingClientRect().top < bar.getBoundingClientRect().bottom) fit(true);
  };

  const typeButton = kind => {
    if (kind === 'client') return clientButton;
    const b = document.createElement('button');
    b.type = 'button';
    b.dataset.kind = kind;
    b.innerHTML = kindIcon(kind) + '<span class="only-read"></span>';
    return b;
  };

  const showTypes = ({ toolbar: types }) => {
    // from position 10 up to 3, and only then System and Person
    leaves = [...types.slice(2, -1).reverse(), 'system', 'person'];
    $('toolbar')
      .querySelectorAll('[data-kind],#client')
      .forEach(b => b.remove());
    moreButton.before(...types.map(typeButton));
    labelToolbar();
    fitToolbar();
  };
  showTypes(GENERIC);
  new ResizeObserver(fitToolbar).observe($('canvas'));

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

  const showTip = b => {
    const tip = $('tip');
    // the list of types opens where the tip of its button would be
    if (b.getAttribute('aria-expanded') === 'true') return hideTip();
    const key = b.getAttribute('aria-keyshortcuts');
    tipOf = b;
    tip.innerHTML = escapeXml(b.getAttribute('aria-label') || b.textContent) + (key ? `<kbd>${key}</kbd>` : '');
    tip.hidden = false;
    // beside the button, or under it where the toolbar lies down, and never past the edge
    const lying = isNarrow(),
      origin = $('canvas').getBoundingClientRect(),
      r = b.getBoundingClientRect(),
      inside = (v, room) => Math.max(4, Math.min(v, room - 4));
    tip.classList.toggle('under', lying);
    tip.style.left =
      inside(lying ? r.x + r.width / 2 - origin.x - tip.offsetWidth / 2 : r.right - origin.x + 8, origin.width - tip.offsetWidth) + 'px';
    tip.style.top =
      inside(lying ? r.bottom - origin.y + 8 : r.y + r.height / 2 - origin.y - tip.offsetHeight / 2, origin.height - tip.offsetHeight) +
      'px';
  };

  // puts the tip beside its button again, when the toolbar moved under it
  const placeTip = () => {
    if (tipOf) tipOf.checkVisibility() ? showTip(tipOf) : hideTip();
  };

  const toolbar = $('toolbar');
  new ResizeObserver(placeTip).observe($('canvas'));
  toolbar.addEventListener('pointerover', e => {
    const b = e.target.closest('button');
    if (b && e.pointerType !== 'touch') showTip(b);
  });
  const leave = e => {
    if (e.pointerType === 'touch' || tipOf?.contains(e.relatedTarget) || $('tip').contains(e.relatedTarget)) return;
    // back to the button that has the focus of the keyboard
    const focused = toolbar.querySelector(':focus-visible');
    focused ? showTip(focused) : hideTip();
  };
  toolbar.addEventListener('pointerout', leave);
  $('tip').addEventListener('pointerout', leave);
  toolbar.addEventListener('focusin', e => {
    if (e.target.matches(':focus-visible')) showTip(e.target);
  });
  toolbar.addEventListener('focusout', hideTip);
  // Tab scrolls the focused button into view after it got the focus
  toolbar.addEventListener('scroll', () => (tipOf === document.activeElement ? placeTip() : hideTip()));
  toolbar.addEventListener('pointerdown', e => {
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
    toolbar.addEventListener(type, e => {
      if (e.pointerType === 'touch') hideTip();
    });
  // holding a finger would open the menu of the browser
  toolbar.addEventListener('contextmenu', e => e.preventDefault());
  toolbar.addEventListener(
    'click',
    e => {
      // the click that ends a hold; the one of a key has no count
      if (held && e.detail) e.stopImmediatePropagation();
      held = false;
    },
    true,
  );
  // the keys go on to the editor, which does with them what it always did
  document.addEventListener(
    'keydown',
    e => {
      const shortcut = !e.ctrlKey && !e.metaKey && !e.altKey && Object.values(SHORTCUTS).includes(e.key.toUpperCase());
      if (e.key === 'Escape' || shortcut) hideTip();
    },
    true,
  );

  // hand: moves the screen and opens boxes; select: chooses and moves boxes; connect: creates arrows
  function setMode(m) {
    state.mode = m;
    state.linkFrom = null;
    updateCanvasClass();
    $('toolbar')
      .querySelectorAll('[data-tool=select],[data-tool=connect]')
      .forEach(b => b.setAttribute('aria-pressed', b.dataset.tool === m));
    drawOverlay();
    if (m !== 'connect') $('toast').hidden = true;
  }

  // a click on the marked type adds it
  const markFirst = markedList({ field: $('types-search'), list: $('types-list'), pick: o => o.click() });

  const toggleTypes = on => {
    $('types').hidden = !on;
    moreButton.setAttribute('aria-expanded', on);
    if (on) {
      $('types-search').value = '';
      listTypes();
      $('types-search').focus();
    }
  };

  // the title of the group of a cloud. A language may have its own for a cloud, as the article of Portuguese changes
  const cloudTitle = ({ id, name }) => t(texts.en['types.' + id] ? 'types.' + id : 'types.cloud', { name });

  const listTypes = () => {
    const q = withoutAccents($('types-search').value.trim()),
      // by the name in the code, by the name in either language, or by the full name of the product
      names = k => [k, PRODUCTS[k]?.fullName, ...['en', 'pt'].map(l => PRODUCTS[k]?.name || translate(l, 'kind.' + k))].join(' '),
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
    markFirst();
  };

  $('types-search').addEventListener('input', listTypes);

  // clicking the active tool again goes back to the hand
  const toggleTool = m => {
    state.lastTap = [0, ''];
    clearSelection();
    setMode(state.mode === m ? 'hand' : m);
    if (state.mode === 'connect') toast(() => t('msg.clickSource'), true);
  };

  // what a click on a type does, in the toolbar, in More types and in the menu of Client
  const addType = kind => {
    toggleTypes(false);
    setMode('select');
    addBox(kind);
  };

  // A button of the toolbar that opens a small menu beside it, or under it where the toolbar lies down. The items are of
  // whoever asks for it. Esc, Tab or a press anywhere else closes it
  const popupMenu = (button, id) => {
    const list = document.createElement('div');
    button.setAttribute('aria-haspopup', 'menu');
    button.setAttribute('aria-expanded', false);
    button.setAttribute('aria-controls', id);
    list.id = id;
    list.className = 'float popup';
    list.hidden = true;
    list.setAttribute('role', 'menu');
    $('canvas').append(list);

    const toggle = on => {
      list.hidden = !on;
      button.setAttribute('aria-expanded', on);
      if (!on) return;
      toggleTypes(false);
      const origin = $('canvas').getBoundingClientRect(),
        r = button.getBoundingClientRect(),
        lying = isNarrow(),
        inside = (v, room) => Math.max(4, Math.min(v, room - 4));
      list.style.left = inside((lying ? r.left : r.right + 8) - origin.left, origin.width - list.offsetWidth) + 'px';
      list.style.top = inside((lying ? r.bottom + 8 : r.top) - origin.top, origin.height - list.offsetHeight) + 'px';
      (list.querySelector('[aria-checked=true]') || list.firstElementChild).focus();
    };

    const close = () => {
      toggle(false);
      button.focus();
    };

    button.addEventListener('click', () => toggle(list.hidden));
    // a press between the items would take the focus, and Esc, out of the list
    list.addEventListener('mousedown', e => e.preventDefault());
    list.addEventListener('keydown', e => {
      const items = [...list.children],
        at = items.indexOf(document.activeElement),
        to = { ArrowDown: at + 1, ArrowUp: at - 1, Home: 0, End: -1 }[e.key];
      // Tab leaves from the button, so that the list does not stay open behind
      if (e.key === 'Tab') return close();
      if (e.key !== 'Escape' && to === undefined) return;
      // these keys are of the list, and not of the drawing
      e.preventDefault();
      e.stopPropagation();
      if (e.key === 'Escape') return close();
      items.at(to % items.length).focus();
    });
    // Tab, or a press anywhere else, closes it
    list.addEventListener('focusout', e => {
      if (e.relatedTarget && !list.contains(e.relatedTarget) && e.relatedTarget !== button) toggle(false);
    });
    document.addEventListener(
      'pointerdown',
      e => {
        if (!list.hidden && !list.contains(e.target) && !button.contains(e.target)) toggle(false);
      },
      true,
    );
    addEventListener('resize', () => toggle(false));
    return { list, close };
  };

  const clientMenu = popupMenu(clientButton, 'clients');
  const labelClients = () => {
    clientMenu.list.setAttribute('aria-label', t('tool.client'));
    clientMenu.list.innerHTML = CLIENT_KINDS.map(
      k => `<button type="button" role="menuitem" tabindex="-1" data-client="${k}">${escapeXml(t('tool.' + k))}</button>`,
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

  onLanguage(() => {
    hideTip();
    labelToolbar();
    labelClients();
    if (!$('types').hidden) listTypes();
  });

  Object.assign(editor, { GENERIC, moreButton, setMode, toggleTypes, toggleTool, showTypes, fitToolbar, popupMenu });
})(globalThis.Arc23);
