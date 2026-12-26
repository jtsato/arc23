// The header: menu, style, theme and path of levels.
(Arc23 => {
  const { editor, themesOf } = Arc23;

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
    setScreen,
    listRecent,
    newDrawing,
    update,
    clearSelection,
    copyText,
    t,
    onLanguage,
    setLanguage,
    currentLanguage,
    isMac,
  } = editor;

  // the icon of each option, ours, with the stroke of the others
  const MENU_ICONS = {
    new: '<path d="M14 3H6v18h12V7zM14 3v4h4M12 11v6M9 14h6"/>',
    open: '<path d="M3 19V5h6l2 2.5h8V11M3 19l3-8h16l-3 8z"/>',
    recent: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
    examples: '<path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z"/>',
    download: '<path d="M12 3v12M7 10l5 5 5-5M5 20h14"/>',
    export: '<path d="M18 18v3H6V3h8l4 4v3M14 3v4h4M11 14h10M18 11l3 3-3 3"/>',
    preferences: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
    png: '<path d="M4 5h16v14H4zM4 17l5-4.5 3.5 3 3-2.5 4.5 4"/><circle cx="9" cy="9.5" r="1.5"/>',
    excalidraw: '<path d="M9 9h11v11H9zM15 9V4H4v11h5"/>',
    copy: '<path d="M8 7l-5 5 5 5M16 7l5 5-5 5M13.5 5l-3 14"/>',
    example: '<path d="M5 8h14l-1 13H6zM9 11V7a3 3 0 016 0v4"/>',
    bank: '<path d="M3 9l9-6 9 6zM5 12v6M9.7 12v6M14.3 12v6M19 12v6M3 21h18"/>',
  };
  MENU_ICONS.cloud = '<path d="M7 18h10.5a3.8 3.8 0 00.4-7.6 6 6 0 00-11.6-1A4.3 4.3 0 007 18z"/>';
  MENU_ICONS.drawio = MENU_ICONS.excalidraw;
  MENU_ICONS.manual = '<path d="M12 6.5C10 4.5 7 4 4 4.5v14c3-.5 6 0 8 2 2-2 5-2.5 8-2v-14c-3-.5-6 0-8 2zM12 6.5v14"/>';
  for (const [id, shape] of Object.entries(MENU_ICONS))
    $('menu-' + id).insertAdjacentHTML('afterbegin', `<svg viewBox="0 0 24 24" class="icon" aria-hidden="true">${shape}</svg>`);

  // the shortcut is at the right and out of the name: a screen reader has it from aria-keyshortcuts
  for (const [id, key] of [
    ['open', 'O'],
    ['download', 'S'],
  ]) {
    const item = $('menu-' + id);
    item.setAttribute('aria-keyshortcuts', (isMac ? 'Meta+' : 'Control+') + key);
    item.insertAdjacentHTML('beforeend', `<span class="keys" aria-hidden="true">${(isMac ? '⌘' : 'Ctrl+') + key}</span>`);
  }

  {
    const b = $('style-menu').lastElementChild.cloneNode(true);
    b.dataset.style = 'c4-classic';
    b.querySelectorAll('rect').forEach(r => r.setAttribute('fill', 'currentColor'));
    const name = b.querySelector('span');
    name.textContent = t('style.c4Classic');
    name.dataset.i18n = 'style.c4Classic';
    b.title = t('style.c4Classic');
    b.dataset.i18nTitle = 'style.c4Classic';
    $('style-menu').append(b);
  }
  const styleButton = $('style-button'), styleMenu = $('style-menu');
  const syncStyle = () => {
    const item = styleMenu.querySelector(`[data-style="${state.style}"]`);
    if (!item) return;
    const icon = item.querySelector('svg').cloneNode(true), name = item.querySelector('span').textContent;
    const chevron = styleButton.querySelector('.chevron');
    styleButton.querySelector('.style-current').replaceChildren(icon, document.createTextNode(name));
    styleButton.title = t(item.dataset.i18nTitle);
    styleButton.setAttribute('aria-label', t('bar.styles') + ': ' + name);
    styleMenu.querySelectorAll('[data-style]').forEach(b => b.setAttribute('aria-checked', b === item));
    styleButton.append(chevron);
  };
  const closeStyles = focus => {
    styleMenu.hidden = true;
    styleButton.setAttribute('aria-expanded', 'false');
    if (focus) styleButton.focus();
  };
  // Keep focus in the open menu until the trigger's click can close it.
  styleButton.addEventListener('mousedown', e => {
    if (e.button === 0 && !styleMenu.hidden) e.preventDefault();
  });
  styleButton.onclick = () => {
    closeLevelMenu(false);
    toggleMenu(false);
    if (!styleMenu.hidden) return closeStyles(true);
    styleMenu.hidden = false;
    styleButton.setAttribute('aria-expanded', String(!styleMenu.hidden));
    if (!styleMenu.hidden) styleMenu.querySelector('[aria-checked="true"]').focus();
  };
  styleButton.addEventListener('keydown', e => {
    if (e.key === 'ArrowDown' || e.key === 'Enter' || e.key === ' ') { e.preventDefault(); styleButton.click(); }
  });
  styleMenu.addEventListener('keydown', e => {
    const items = [...styleMenu.querySelectorAll('[data-style]')], i = items.indexOf(document.activeElement);
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeStyles(true); }
    else if (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Home' || e.key === 'End') {
      e.preventDefault(); items[e.key === 'Home' ? 0 : e.key === 'End' ? items.length - 1 : (i + (e.key === 'ArrowDown' ? 1 : items.length - 1)) % items.length].focus();
    }
  });
  styleMenu.addEventListener('focusout', e => {
    if (!styleMenu.contains(e.relatedTarget)) closeStyles(false);
  });
  styleMenu.addEventListener('click', e => {
    const item = e.target.closest('[data-style]'), v = item?.dataset.style;
    if (!v) return;
    if (v !== state.style) {
      state.style = v;
      try { localStorage.setItem('estilo-v1', v); } catch {}
      build();
      animateTo(state.scene.bounds, 0);
    }
    syncStyle();
    closeStyles(true);
  });
  // Global theme: light or dark, applies to all styles (sketch, c4, c4-classic).
  // Starts light by default, even if the system is dark.
  // Changing style does not change the theme.
  // PNG exports use the current screen theme; Excalidraw/draw.io copies stay light.
  // Button text: "Light theme. Switch to dark" / "Dark theme. Switch to light"
  const themeKey = 'tema-v1';
  const toggleTheme = () => {
    state.theme = state.theme === 'light' ? 'dark' : 'light';
    try {
      localStorage.setItem(themeKey, state.theme);
    } catch {}
    $('html').setAttribute('data-theme', state.theme);
    build();
    animateTo(state.view, 0);
  };
  // initial: light unless the user had already chosen dark
  if (!state.theme) {
    state.theme = localStorage.getItem(themeKey) || 'light';
    $('html').setAttribute('data-theme', state.theme);
  }
  // the button toggles light/dark
  $('theme').onclick = toggleTheme;

  const closeLevelMenu = focus => {
    const menu = $('level-menu'), trigger = $('levels').querySelector('.level-more');
    if (!menu || !trigger) return;
    menu.hidden = true;
    trigger.setAttribute('aria-expanded', 'false');
    if (focus) trigger.focus();
  };
  $('levels').addEventListener('mousedown', e => {
    const trigger = e.target.closest('.level-more'), menu = $('level-menu');
    if (trigger && menu && !menu.hidden && e.button === 0) e.preventDefault();
  });
  $('levels').addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.classList.contains('level-more')) {
      closeStyles(false);
      toggleMenu(false);
      const menu = $('level-menu');
      if (!menu.hidden) return closeLevelMenu(true);
      menu.hidden = false;
      b.setAttribute('aria-expanded', String(!menu.hidden));
      if (!menu.hidden) menu.querySelector('[aria-checked="true"]').focus();
    } else if (b.dataset.sibling !== undefined || b.dataset.level !== undefined) {
      const target = b.dataset.sibling ?? b.dataset.level;
      closeLevelMenu(false);
      if (state.screenMode === 'code') setScreen('both');
      const sibling = b.dataset.sibling !== undefined;
      goTo(target, true, sibling ? () => ($('levels').querySelector('.level-more') || $('levels').querySelector('[aria-current="page"]'))?.focus() : undefined);
    }
  });
  $('levels').addEventListener('focusout', e => {
    const menu = $('level-menu');
    if (menu && !menu.hidden && menu.contains(e.target) && !menu.contains(e.relatedTarget)) closeLevelMenu(false);
  });
  $('levels').addEventListener('keydown', e => {
    const trigger = e.target.closest('.level-more');
    if (trigger && e.key === 'ArrowDown') { e.preventDefault(); trigger.click(); return; }
    const menu = $('level-menu');
    if (!menu || menu.hidden) return;
    const items = [...menu.querySelectorAll('[role="menuitemradio"]')], i = items.indexOf(document.activeElement);
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeLevelMenu(true); }
    else if (['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) {
      e.preventDefault();
      items[e.key === 'Home' ? 0 : e.key === 'End' ? items.length - 1 : (i + (e.key === 'ArrowDown' ? 1 : items.length - 1)) % items.length].focus();
    }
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
    if (focusItem) (item.disabled ? itemsOf($('menu-main'))[0] || $('menu-button') : item).focus();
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
    $('menu-curved').setAttribute('aria-checked', editor.curvesArrows());
    $('preferences')
      .querySelectorAll('[data-language]')
      .forEach(b => b.setAttribute('aria-checked', b.dataset.language === currentLanguage()));
  };

  const toggleMenu = on => {
    if (on) { closeStyles(false); closeLevelMenu(false); }
    // whoever uses the keyboard goes back to the button
    const goBack =
      !on && $('menu').contains(document.activeElement) && document.activeElement.matches(':focus-visible');
    closeSubmenu();
    if (on) listRecent();
    if (on) showPreferences();
    if (on) $('menu-cloud').disabled = !editor.canChangeCloud();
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
    } else if (e.key === ' ' && e.target.matches('a')) {
      // a link is an option like the others, and a link does not take the space bar by itself
      e.preventDefault();
      e.target.click();
    } else if (e.key === 'Tab') {
      // the focus goes on from the button
      toggleMenu(false);
      $('menu-button').focus();
    }
  });

  addEventListener('pointerdown', e => {
    if (!$('menu-area').contains(e.target)) toggleMenu(false);
    if (!$('styles').contains(e.target)) closeStyles(false);
    if (!$('levels').contains(e.target)) closeLevelMenu(false);
  });

  $('menu-manual').addEventListener('click', () => toggleMenu(false));

  $('change-cloud-menu').addEventListener('click', e => {
    const cloud = e.target.closest('[data-change-cloud]')?.dataset.changeCloud;
    if (!cloud) return;
    toggleMenu(false);
    editor.changeCloud(cloud);
  });

  $('menu-excalidraw').onclick = () => copyText(editor.excalidrawJson(), () => t('msg.levelCopiedExcalidraw'));

  // the Menu stays open, to show the choice
  $('menu-animate').onclick = () => {
    editor.setAnimateArrows(!editor.animatesArrows());
    showPreferences();
  };

  $('menu-curved').onclick = () => {
    editor.setCurvedArrows(!editor.curvesArrows());
    showPreferences();
  };

  $('menu-copy').onclick = () => copyText(source.value, () => t('msg.codeCopied'));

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
    syncStyle();
    if (!$('menu').hidden) listRecent();
  });

  Object.assign(editor, { toggleMenu, menuBack });
})(globalThis.Arc23);
