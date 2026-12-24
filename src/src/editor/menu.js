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
  } = editor;

  {
    const b = $('styles').lastElementChild.cloneNode(true);
    b.dataset.style = 'c4-classic';
    b.lastChild.textContent = 'C4 Classic';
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

  const toggleMenu = on => {
    if (on) $('menu-english').hidden = toEnglish(source.value) === source.value;
    if (on) listRecent();
    $('menu').hidden = !on;
    $('menu-button').setAttribute('aria-expanded', on);
  };

  $('menu-button').onclick = () => toggleMenu($('menu').hidden);

  addEventListener('pointerdown', e => {
    if (!$('menu-area').contains(e.target)) toggleMenu(false);
  });

  $('menu-excalidraw').onclick = () => copyText(editor.excalidrawJson(), 'Level copied. Paste it into Excalidraw.');

  $('menu-copy').onclick = () => copyText(source.value, 'Code copied.');

  $('menu-english').onclick = () => {
    toggleMenu(false);
    clearTimeout(state.inputTimer);
    clearSelection();
    source.value = toEnglish(source.value);
    update();
    toast('Keywords are now in English. Titles and names stayed the same. Ctrl+Z undoes it.');
  };

  $('menu-new').onclick = () => newDrawing(BLANK, 'architecture.arc', 'New model.');

  $('menu-example').onclick = () => newDrawing(EXAMPLE, 'architecture.arc', 'E-commerce example opened.');

  $('menu-bank').onclick = () => newDrawing(BANK_EXAMPLE, 'architecture.arc', 'Digital bank example opened.');

  Object.assign(editor, { toggleMenu });
})(globalThis.Arc23);
