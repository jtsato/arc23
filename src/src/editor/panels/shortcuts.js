// The help: the list of shortcuts, from their table in editor/keyboard.
(Arc23 => {
  const { editor } = Arc23;
  const { $, t, onLanguage, keysHtml, toggleTypes, toggleMenu, SHORTCUTS } = editor;

  // keysHtml shows Ctrl as the Command key on a Mac
  const keysOf = (keys, asWritten) =>
    asWritten
      ? keys
          .split('+')
          .map(k => `<kbd>${k}</kbd>`)
          .join('')
      : keysHtml(keys);

  const listShortcuts = () =>
    ($('shortcuts-list').innerHTML = SHORTCUTS.map(
      ([group, lines]) =>
        `<section><h3>${t(group)}</h3>${lines
          .filter(line => !line.hidden)
          .map(({ keys, does, asWritten }) => `<p>${t(does)}<span>${keysOf(keys.startsWith('keys.') ? t(keys) : keys, asWritten)}</span></p>`)
          .join('')}</section>`,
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
