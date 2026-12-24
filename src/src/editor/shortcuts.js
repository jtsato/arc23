// The list of shortcuts.
(Arc23 => {
  const { editor } = Arc23;
  const { $, t, onLanguage, keysHtml, toggleTypes, toggleMenu } = editor;

  // groups of [keys, what they do]. A key is written as it is; the space bar and the actions of the mouse are texts
  const SHORTCUTS = [
    [
      'keys.tools',
      [
        ['V', 'keys.select'],
        ['L', 'keys.connect'],
        ['keys.space', 'keys.hand'],
        ['Esc', 'keys.clear'],
        ['?', 'keys.list'],
      ],
    ],
    [
      'keys.editing',
      [
        ['Ctrl+Enter', 'keys.properties'],
        ['keys.shiftClick', 'keys.addRemove'],
        ['Ctrl+C', 'keys.copy'],
        ['Ctrl+V', 'keys.paste'],
        ['Delete', 'keys.delete'],
        ['Ctrl+Z', 'keys.undo'],
        ['Ctrl+Shift+Z', 'keys.redo'],
      ],
    ],
    [
      'keys.navigation',
      [
        ['keys.click', 'keys.openHand'],
        ['keys.doubleClick', 'keys.openSelect'],
        ['Enter', 'keys.enter'],
        ['Tab', 'keys.tab'],
        ['keys.arrows', 'keys.closest'],
        ['G', 'keys.linked'],
        ['Esc', 'keys.up'],
        ['keys.drag', 'keys.move'],
        ['keys.rightButton', 'keys.moveAny'],
        ['keys.scroll', 'keys.zoom'],
        ['Ctrl++', 'keys.zoomIn'],
        ['Ctrl+-', 'keys.zoomOut'],
        ['Ctrl+0', 'keys.zoomReset'],
        ['Shift+1', 'keys.fit'],
        ['Shift+2', 'keys.zoomSelection'],
        ['Ctrl+K', 'keys.find'],
        ['Ctrl+B', 'keys.code'],
      ],
    ],
    [
      'keys.file',
      [
        ['Ctrl+O', 'keys.openFile'],
        ['Ctrl+S', 'keys.save'],
      ],
    ],
  ];

  const listShortcuts = () =>
    ($('shortcuts-list').innerHTML = SHORTCUTS.map(
      ([g, l]) =>
        `<section><h3>${t(g)}</h3>${l.map(([k, d]) => `<p>${t(d)}<span>${keysHtml(k.startsWith('keys.') ? t(k) : k)}</span></p>`).join('')}</section>`,
    ).join(''));
  listShortcuts();
  onLanguage(listShortcuts);

  const openShortcuts = () => {
    toggleMenu(false);
    toggleTypes(false);
    $('shortcuts').showModal();
  };

  $('help').onclick = openShortcuts;

  $('shortcuts-close').onclick = () => $('shortcuts').close();

  $('shortcuts').addEventListener('click', e => {
    if (e.target === $('shortcuts')) $('shortcuts').close();
  });

  Object.assign(editor, { openShortcuts });
})(globalThis.Arc23);
