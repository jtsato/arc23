// The toolbar and the list of types.
(Arc23 => {
  const { editor, GCP, AWS, AZURE, PRODUCTS, escapeXml, translate } = Arc23;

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
    },
    toolButton = id =>
      `<button type="button" data-tool="${id}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${TOOL_ICONS[id]}</svg><span class="only-read"></span></button>`;

  // the types of the toolbar, and the order in which they leave it when the room is short, the least used first
  const GENERIC = {
    toolbar: ['person', 'system', 'web', 'mobile', 'service', 'database', 'queue', 'external'],
    leaves: ['mobile', 'web', 'queue', 'database', 'service'],
  };

  $('toolbar').innerHTML = toolButton('select') + toolButton('connect') + '<hr>' + toolButton('more');

  const moreButton = $('toolbar').querySelector('[data-tool=more]');

  moreButton.setAttribute('aria-expanded', false);

  // the name of each button, after its icon, is read and not shown: the eye sees it in the tip
  const SHORTCUTS = { select: 'V', connect: 'L' };
  const labelToolbar = () =>
    $('toolbar')
      .querySelectorAll('[data-tool],[data-kind]')
      .forEach(b => {
        const { tool, kind } = b.dataset;
        // the products keep their names
        b.lastChild.textContent = PRODUCTS[kind] ? kindLabel(kind) : t('tool.' + (tool || kind));
        if (tool) b.setAttribute('aria-description', t('tool.' + tool + 'Title'));
        if (SHORTCUTS[tool]) b.setAttribute('aria-keyshortcuts', SHORTCUTS[tool]);
      });

  let leaves = [];

  // takes from the toolbar, one by one, the types that do not fit in its room. It starts from all of them, so that the
  // same size always gives the same toolbar. They are all in More types. Where not even that is enough, undo and redo go to
  // the row of the legend. System and Person only leave a window too low for anything else
  const fitToolbar = () => {
    const bar = $('toolbar'),
      types = [...bar.querySelectorAll('[data-kind]')];
    const spills = () => bar.scrollHeight > bar.clientHeight || bar.scrollWidth > bar.clientWidth;
    const fit = low => {
      $('tools').classList.toggle('low', low);
      // on a narrow screen, the legend then ends where the group at the right starts
      $('canvas').style.setProperty('--controls-width', $('controls').offsetWidth + 'px');
      legendSpace();
      types.forEach(b => (b.hidden = false));
      [...leaves, 'system', 'person'].every(k => spills() && (types.find(b => b.dataset.kind === k).hidden = true));
    };
    fit(false);
    if (spills() || $('history').getBoundingClientRect().top < bar.getBoundingClientRect().bottom) fit(true);
  };

  const showTypes = types => {
    leaves = types.leaves;
    $('toolbar')
      .querySelectorAll('[data-kind]')
      .forEach(b => b.remove());
    moreButton.insertAdjacentHTML(
      'beforebegin',
      types.toolbar
        .map(k => `<button type="button" data-kind="${k}">${kindIcon(k)}<span class="only-read"></span></button>`)
        .join(''),
    );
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
      inside(lying ? r.bottom - origin.y + 8 : r.y + r.height / 2 - origin.y - tip.offsetHeight / 2, origin.height - tip.offsetHeight) + 'px';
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

  const listTypes = () => {
    const q = withoutAccents($('types-search').value.trim()),
      // by the name in the code, by the name in either language, or by the full name of the product
      names = k => [k, PRODUCTS[k]?.[3], ...['en', 'pt'].map(l => PRODUCTS[k]?.[0] || translate(l, 'kind.' + k))].join(' '),
      generic = [t('types.generic'), Object.keys(KIND_NAMES)],
      all = [
        generic,
        ...[
          ['types.gcp', GCP, 'gcp'],
          ['types.aws', AWS, 'aws'],
          ['types.azure', AZURE, 'azure'],
        ].map(([key, products, cloud]) => [t(key), Object.keys(products), cloud]),
      ],
      g = (editor.typeGroups?.(all) || all)
        .map(([title, l]) => [title, l.filter(k => withoutAccents(names(k)).includes(q))])
        .filter(x => x[1].length);
    $('types-list').innerHTML =
      g
        .map(
          ([title, l], i) =>
            `<div role="group" aria-labelledby="types-group-${i}"><h3 id="types-group-${i}" role="presentation">${title}</h3>` +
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

  const useTool = e => {
    const b = e.target.closest('button');
    if (!b) return;
    const { tool: m, kind: k } = b.dataset;
    // the selector of the cloud
    if (!m && !k) return;
    if (m === 'more') return toggleTypes($('types').hidden);
    toggleTypes(false);
    if (k) {
      setMode('select');
      addBox(k);
    } else toggleTool(m);
  };

  $('toolbar').addEventListener('click', useTool);

  $('types-list').addEventListener('click', useTool);

  onLanguage(() => {
    hideTip();
    labelToolbar();
    if (!$('types').hidden) listTypes();
  });

  Object.assign(editor, { GENERIC, moreButton, setMode, toggleTypes, toggleTool, showTypes, fitToolbar });
})(globalThis.Arc23);
