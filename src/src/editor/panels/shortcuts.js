// The help: the list of shortcuts, from their table in editor/keyboard and, for whoever uses the finger, the gestures.
(Arc23 => {
  const { editor } = Arc23;
  const { $, t, onLanguage, byFinger, onPointer, keysHtml, toggleTypes, toggleMenu, SHORTCUTS } = editor;

  // keysHtml shows Ctrl as the Command key on a Mac
  const keysOf = (keys, asWritten) =>
    asWritten
      ? keys
          .split('+')
          .map(k => `<kbd>${k}</kbd>`)
          .join('')
      : keysHtml(keys);

  // what is done with the finger, in canvas/pointer and panels/toolbar. It is not in the table, which is of keys
  const GESTURES = [
    'keys.gestures',
    [
      { keys: 'keys.tap', does: 'keys.tapHand' },
      { keys: 'keys.tap', does: 'keys.tapSelect' },
      { keys: 'keys.doubleTap', does: 'keys.openSelect' },
      { keys: 'keys.hold', does: 'keys.holdButton' },
      { keys: 'keys.drag', does: 'keys.dragScreen' },
      { keys: 'keys.pinch', does: 'keys.pinchZoom' },
    ],
  ];

  const listShortcuts = () => {
    const groups = byFinger() ? [GESTURES, ...SHORTCUTS] : SHORTCUTS;
    $('shortcuts-list').innerHTML = groups.map(
      ([group, lines]) =>
        `<section><h3>${t(group)}</h3>${lines
          .filter(line => !line.hidden)
          .map(({ keys, does, asWritten }) => `<p>${t(does)}<span>${keysOf(keys.startsWith('keys.') ? t(keys) : keys, asWritten)}</span></p>`)
          .join('')}</section>`,
    ).join('');
  };
  listShortcuts();
  onLanguage(listShortcuts);
  onPointer(listShortcuts);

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
