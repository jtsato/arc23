// The list of shortcuts.
(Arc23 => {
  const { editor } = Arc23;
  const { $, keysHtml, toggleTypes, toggleMenu } = editor;

  const SHORTCUTS = [
    [
      'Tools',
      [
        ['V', 'Select on or off'],
        ['L', 'Connect two boxes'],
        ['Space', 'Hold for the hand, release to go back'],
        ['Esc', 'Clear the selection, then back to the hand'],
        ['?', 'Open or close this list'],
      ],
    ],
    [
      'Editing',
      [
        ['Enter', 'Open the panel of the focused box'],
        ['Shift+Click', 'Add or remove a box from the selection'],
        ['Ctrl+C', 'Copy the selected boxes'],
        ['Ctrl+V', 'Paste boxes in this level'],
        ['Delete', 'Delete the selected boxes or arrow'],
        ['Ctrl+Z', 'Undo'],
        ['Ctrl+Shift+Z', 'Redo'],
      ],
    ],
    [
      'Navigation',
      [
        ['Double-click', 'Open a box'],
        ['Tab', 'Go through the boxes'],
        ['Arrow keys', 'From the focused box, go to a linked one'],
        ['Esc', 'With nothing selected, go up a level'],
        ['Drag', 'Move the screen, or select boxes with Select'],
        ['Scroll', 'Zoom'],
        ['Ctrl++', 'Zoom in'],
        ['Ctrl+-', 'Zoom out'],
        ['Ctrl+0', 'Reset the zoom to 100%'],
        ['Shift+1', 'Fit to screen'],
        ['Shift+2', 'Zoom to the selection'],
        ['Ctrl+K', 'Find a box'],
        ['Ctrl+B', 'Hide or show the code'],
      ],
    ],
    [
      'File',
      [
        ['Ctrl+O', 'Open a file'],
        ['Ctrl+S', 'Save the model'],
      ],
    ],
  ];

  $('shortcuts-list').innerHTML = SHORTCUTS.map(
    ([g, l]) =>
      `<section><h3>${g}</h3>${l.map(([k, d]) => `<p>${d}<span>${keysHtml(k)}</span></p>`).join('')}</section>`,
  ).join('');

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
