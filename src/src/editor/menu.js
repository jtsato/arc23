// The header: menu, style, theme and path of levels.
(Arc23 => {
  const { editor, toEnglish, themesOf } = Arc23;

  const {
    state,
    EXAMPLE,
    BANK_EXAMPLE,
    BLANK,
    $,
    source,
    animateTo,
    toast,
    build,
    goTo,
    listRecent,
    newDrawing,
    update,
    clearSelection,
    copyText,
    t,
    onLanguage,
    setLanguage,
    currentLanguage,
  } = editor;

  {
    const b = $('styles').lastElementChild.cloneNode(true);
    b.dataset.style = 'c4-classic';
    const name = b.querySelector('span');
    b.querySelectorAll('rect').forEach(r => r.setAttribute('fill', 'currentColor'));
    b.title = name.textContent = t('style.c4Classic');
    b.dataset.i18nTitle = name.dataset.i18n = 'style.c4Classic';
    $('styles').append(b);
  }

  $('styles').addEventListener('click', e => {
    const v = e.target.closest('button')?.dataset.style;
    if (!v || v === state.style) return;
    state.style = v;
    try {
      localStorage.setItem('estilo-v1', v);
    } catch {}
    build();
    animateTo(state.scene.bounds, 0);
  });

  $('theme').onclick = () => {
    state.theme = themesOf(state.style).find(t => t !== state.scene.theme);
    try {
      localStorage.setItem('tema-v1', state.theme);
    } catch {}
    build();
    animateTo(state.view, 0);
  };

  $('levels').addEventListener('click', e => {
    const b = e.target.closest('button');
    if (b) goTo(b.dataset.level);
  });

  // The Menu and its submenus. A submenu opens beside the Menu, or in its place, with a button to go back, on a narrow or
  // touch screen
  let openItem = null,
    hoverTimer;

  const submenuOf = item => $(item.getAttribute('aria-controls')),
    itemsOf = menu =>
      [...menu.querySelectorAll('[role^="menuitem"]')].filter(b => !b.disabled && !b.hidden && b.offsetParent),
    opensInPlace = () => matchMedia('(max-width: 860px), (hover: none), (pointer: coarse)').matches;

  for (const item of $('menu-main').querySelectorAll('[aria-haspopup]')) {
    const back = document.createElement('button');
    back.type = 'button';
    back.className = 'back';
    back.tabIndex = -1;
    back.setAttribute('role', 'menuitem');
    back.dataset.i18n = 'menu.back';
    back.textContent = t('menu.back');
    back.onclick = () => closeSubmenu(true);
    submenuOf(item).prepend(back);
    submenuOf(item).addEventListener('pointerenter', () => clearTimeout(hoverTimer));
  }

  const closeSubmenu = focusItem => {
    clearTimeout(hoverTimer);
    if (!openItem) return;
    const item = openItem,
      menu = submenuOf(item);
    openItem = null;
    focusItem ||= menu.contains(document.activeElement);
    item.setAttribute('aria-expanded', 'false');
    $('menu-main').hidden = false;
    menu.hidden = true;
    if (focusItem) item.focus();
  };

  const openSubmenu = (item, focusFirst) => {
    clearTimeout(hoverTimer);
    if (openItem !== item) closeSubmenu();
    const menu = submenuOf(item),
      inPlace = opensInPlace();
    openItem = item;
    item.setAttribute('aria-expanded', 'true');
    menu.hidden = false;
    menu.classList.toggle('beside', !inPlace);
    menu.style.top = '';
    if (!inPlace) {
      // beside its item, and whole on the screen
      const room = innerHeight - 12 - $('menu').getBoundingClientRect().top - menu.offsetHeight;
      menu.style.top = Math.max(0, Math.min(item.offsetTop - $('menu-main').scrollTop - 6, room)) + 'px';
    }
    $('menu-main').hidden = inPlace;
    if (focusFirst) itemsOf(menu)[0]?.focus();
  };

  const showPreferences = () => {
    $('menu-animate').setAttribute('aria-checked', editor.animatesArrows());
    $('preferences')
      .querySelectorAll('[data-language]')
      .forEach(b => b.setAttribute('aria-checked', b.dataset.language === currentLanguage()));
  };

  const toggleMenu = on => {
    // whoever uses the keyboard goes back to the button
    const goBack =
      !on && $('menu').contains(document.activeElement) && document.activeElement.matches(':focus-visible');
    closeSubmenu();
    if (on) $('menu-english').hidden = toEnglish(source.value) === source.value;
    if (on) listRecent();
    if (on) showPreferences();
    $('menu').hidden = !on;
    $('menu-button').setAttribute('aria-expanded', on);
    if (goBack) $('menu-button').focus();
  };

  // Esc: one level at a time
  const menuBack = () => (openItem ? closeSubmenu(true) : toggleMenu(false));

  $('menu-button').onclick = e => {
    const on = $('menu').hidden;
    toggleMenu(on);
    // a click without the mouse
    if (on && !e.detail) itemsOf($('menu-main'))[0].focus();
  };

  $('menu-main').addEventListener('click', e => {
    const item = e.target.closest('[aria-haspopup]');
    if (item) openSubmenu(item, true);
  });

  // with the mouse, stopping over an item is enough. The wait lets the pointer cross another item on its way
  $('menu-main').addEventListener('pointerover', e => {
    const item = e.target.closest('[role^="menuitem"]');
    if (e.pointerType !== 'mouse' || !item || item.disabled || opensInPlace()) return;
    clearTimeout(hoverTimer);
    if (item === openItem) return;
    hoverTimer = setTimeout(() => (item.hasAttribute('aria-haspopup') ? openSubmenu(item) : closeSubmenu()), 150);
  });

  $('menu-area').addEventListener('keydown', e => {
    const step = { ArrowDown: 1, ArrowUp: -1, Home: 'first', End: 'last' }[e.key],
      menu = e.target.closest('[role="menu"]');
    if (!menu) {
      if (step !== 1 && step !== -1) return;
      e.preventDefault();
      if ($('menu').hidden) toggleMenu(true);
      return itemsOf($('menu-main')).at(step === 1 ? 0 : -1).focus();
    }
    if (step) {
      e.preventDefault();
      const items = itemsOf(menu),
        i = items.indexOf(document.activeElement);
      items.at(step === 'first' ? 0 : step === 'last' ? -1 : (i + step) % items.length).focus();
    } else if (e.key === 'ArrowRight' && e.target.closest('[aria-haspopup]')) {
      e.preventDefault();
      openSubmenu(e.target.closest('[aria-haspopup]'), true);
    } else if (e.key === 'ArrowLeft' && openItem) {
      e.preventDefault();
      closeSubmenu(true);
    } else if (e.key === 'Tab') {
      // the focus goes on from the button
      toggleMenu(false);
      $('menu-button').focus();
    }
  });

  addEventListener('pointerdown', e => {
    if (!$('menu-area').contains(e.target)) toggleMenu(false);
  });

  $('menu-excalidraw').onclick = () => copyText(editor.excalidrawJson(), () => t('msg.levelCopiedExcalidraw'));

  // the Menu stays open, to show the choice
  $('menu-animate').onclick = () => {
    editor.setAnimateArrows(!editor.animatesArrows());
    showPreferences();
  };

  $('menu-copy').onclick = () => copyText(source.value, () => t('msg.codeCopied'));

  $('menu-english').onclick = () => {
    toggleMenu(false);
    clearTimeout(state.inputTimer);
    clearSelection();
    source.value = toEnglish(source.value);
    update();
    toast(() => t('msg.keywordsEnglish'));
  };

  $('menu-new').onclick = () => newDrawing(BLANK, 'architecture.arc', () => t('msg.newModel'));

  $('menu-example').onclick = () => newDrawing(EXAMPLE, 'architecture.arc', () => t('msg.exampleOpened'));

  $('menu-bank').onclick = () => newDrawing(BANK_EXAMPLE, 'architecture.arc', () => t('msg.bankOpened'));

  // as the other Preferences, the choice shows and the Menu stays open
  $('preferences').addEventListener('click', e => {
    const b = e.target.closest('[data-language]');
    if (!b) return;
    setLanguage(b.dataset.language);
    showPreferences();
  });

  // the list of recent drawings is written when the Menu opens
  onLanguage(() => {
    if (!$('menu').hidden) listRecent();
  });

  Object.assign(editor, { toggleMenu, menuBack });
})(globalThis.Arc23);
