// The header: menu, style, theme and path of levels.
(Arc23 => {
  const { editor, interfaceIcon, escapeXml, BLANK, EXAMPLES, EXPORT_LIST, LANGUAGE_LIST, STYLE_LIST } = Arc23;

  const {
    state,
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
    save,
  } = editor;

  // the icon of each option, ours, with the stroke of the others
  const MENU_ICONS = {
    new: 'page-plus',
    open: 'open-folder',
    recent: 'clock',
    examples: 'grid',
    download: 'arrow-down-to-line',
    export: 'page-with-arrow',
    preferences: 'sliders',
    copy: 'angle-brackets',
    cloud: 'cloud',
    manual: 'open-book',
    tour: 'question',
  };
  for (const [id, icon] of Object.entries(MENU_ICONS)) $('menu-' + id).insertAdjacentHTML('afterbegin', interfaceIcon(icon));

  // an option for each example
  $('examples').innerHTML = EXAMPLES.map(({ id, icon }) => {
    const key = 'example.' + id;
    return `<button type="button" role="menuitem" tabindex="-1" id="menu-example-${id}" data-example="${id}">${interfaceIcon(icon)}<span data-i18n="${key}">${escapeXml(t(key))}</span></button>`;
  }).join('');

  // an option for each file of exports/, before the one that copies the code
  EXPORT_LIST.sort((a, b) => a.place - b.place);
  $('export').insertAdjacentHTML(
    'afterbegin',
    EXPORT_LIST.map(
      ({ id, name, icon }) =>
        `<button id="menu-${id}" type="button" role="menuitem" tabindex="-1">${interfaceIcon(icon)}<span data-i18n="${name}">${escapeXml(t(name))}</span></button>`,
    ).join(''),
  );
  for (const to of EXPORT_LIST) $('menu-' + to.id).onclick = () => editor.exportLevel(to);

  // the shortcut is at the right and out of the name: a screen reader has it from aria-keyshortcuts
  for (const [id, key] of [
    ['open', 'O'],
    ['download', 'S'],
  ]) {
    const item = $('menu-' + id);
    item.setAttribute('aria-keyshortcuts', (isMac ? 'Meta+' : 'Control+') + key);
    item.insertAdjacentHTML('beforeend', `<span class="keys" aria-hidden="true">${(isMac ? '⌘' : 'Ctrl+') + key}</span>`);
  }

  // an option for each style
  $('style-menu').innerHTML = STYLE_LIST.map(({ id, icon }) => {
    const key = 'style.' + id,
      name = escapeXml(t(key));
    return `<button type="button" role="menuitemradio" tabindex="-1" data-style="${id}" title="${name}" data-i18n-title="${key}">${interfaceIcon(icon)}<span data-i18n="${key}">${name}</span></button>`;
  }).join('');

  // the choices of curved arrows that the styles give, each one once, after the one of the animation
  const CURVE_CHOICES = [...new Map(STYLE_LIST.flatMap(({ arrows: { choice } }) => (choice ? [[choice.id, choice]] : []))).values()];
  $('menu-animate').insertAdjacentHTML(
    'afterend',
    CURVE_CHOICES.map(({ id }) => {
      const key = 'menu.' + id;
      return `<button id="menu-${id}" type="button" role="menuitemcheckbox" aria-checked="false" tabindex="-1"><span data-i18n="${key}">${escapeXml(t(key))}</span></button>`;
    }).join(''),
  );

  // an option for each language, by its own name
  $('languages').innerHTML = LANGUAGE_LIST.map(
    ({ id, tag, name }) =>
      `<button type="button" role="menuitemradio" aria-checked="false" tabindex="-1" data-language="${id}" lang="${tag}">${escapeXml(name)}</button>`,
  ).join('');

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
      save('style', v);
      build();
      animateTo(state.scene.bounds, 0);
    }
    syncStyle();
    closeStyles(true);
  });
  syncStyle();

  $('theme').onclick = () => {
    state.theme = state.theme === 'dark' ? 'light' : 'dark';
    save('theme', state.theme);
    build();
    animateTo(state.view, 0);
  };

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
      const focusTrail = () => ($('levels').querySelector('.level-more') || $('levels').querySelector('[aria-current="page"]'))?.focus();
      goTo(target, true, b.dataset.sibling !== undefined ? { arrived: focusTrail } : {});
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
    $('menu-transitions').setAttribute('aria-checked', editor.animatesTransitions());
    for (const choice of CURVE_CHOICES) $('menu-' + choice.id).setAttribute('aria-checked', editor.curvesArrows(choice));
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

  // the languages that have a manual of their own. The others open the one in English
  const MANUALS = { pt: 'LANGUAGE-pt.html' },
    syncManual = () => $('menu-manual').setAttribute('href', MANUALS[currentLanguage()] || 'LANGUAGE.html');
  syncManual();

  $('change-cloud-menu').addEventListener('click', e => {
    const cloud = e.target.closest('[data-change-cloud]')?.dataset.changeCloud;
    // '' is Cloud-agnostic
    if (cloud === undefined) return;
    toggleMenu(false);
    editor.changeCloud(cloud);
  });

  // the Menu stays open, to show the choice
  $('menu-animate').onclick = () => {
    editor.setAnimateArrows(!editor.animatesArrows());
    showPreferences();
  };

  $('menu-transitions').onclick = () => {
    editor.setTransitions(!editor.animatesTransitions());
    showPreferences();
  };

  for (const choice of CURVE_CHOICES)
    $('menu-' + choice.id).onclick = () => {
      editor.setCurvedArrows(choice, !editor.curvesArrows(choice));
      showPreferences();
    };

  $('menu-copy').onclick = () => copyText(source.value, () => t('msg.codeCopied'));

  $('menu-new').onclick = () => newDrawing(BLANK, 'architecture.arc', () => t('msg.newModel'));

  $('examples').addEventListener('click', e => {
    const id = e.target.closest('[data-example]')?.dataset.example;
    if (id) newDrawing(EXAMPLES.find(x => x.id === id).text, 'architecture.arc', () => t('opened.' + id));
  });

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
    syncManual();
    if (!$('menu').hidden) listRecent();
  });

  Object.assign(editor, { toggleMenu, menuBack });
})(globalThis.Arc23);
