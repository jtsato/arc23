// The toolbar and the list of types.
(Arc23 => {
  const { editor, GCP, escapeXml } = Arc23;

  const {
    state,
    $,
    KIND_NAMES,
    kindName,
    kindIcon,
    toast,
    updateCanvasClass,
    drawOverlay,
    addBox,
    clearSelection,
    withoutAccents,
  } = editor;

  const TOOL_ICONS = {
      select: '<path d="M5 3l14 8-6 1.6L9.6 19z"/>',
      connect: '<path d="M4 20L19 5M10 5h9v9"/>',
      more: '<path d="M5 12h.01M12 12h.01M19 12h.01" stroke-width="3"/>',
    },
    toolButton = (id, l, t) =>
      `<button type="button" data-tool="${id}" title="${t}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${TOOL_ICONS[id]}</svg>${l}</button>`;

  $('toolbar').innerHTML =
    toolButton(
      'select',
      'Select',
      'Select and move boxes; drag the background to select several. Click again for the hand, that only moves the screen (V)',
    ) +
    toolButton('connect', 'Connect', 'Connect two boxes (L)') +
    '<hr>' +
    [
      ['person', 'Person'],
      ['system', 'System'],
      ['web', 'Web'],
      ['mobile', 'Mobile'],
      ['service', 'Service'],
      ['database', 'Database'],
      ['queue', 'Queue'],
      ['external', 'External'],
    ]
      .map(
        ([k, l]) =>
          `<button type="button" data-kind="${k}" title="Add ${kindName(k).toLowerCase()}">${kindIcon(k)}${l}</button>`,
      )
      .join('') +
    toolButton('more', 'More types', 'All types, including GCP');

  const moreButton = $('toolbar').querySelector('[data-tool=more]');

  moreButton.setAttribute('aria-expanded', false);

  // hand: only moves the screen; select: chooses and moves boxes; connect: creates arrows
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
      g = [
        ['Generic', Object.keys(KIND_NAMES)],
        ['GCP services', Object.keys(GCP)],
      ]
        .map(([t, l]) => [t, l.filter(k => withoutAccents(k + ' ' + kindName(k)).includes(q))])
        .filter(x => x[1].length);
    $('types-list').innerHTML =
      g
        .map(
          ([t, l]) =>
            `<h3>${t}</h3>` +
            l
              .map(
                k =>
                  `<button type="button" data-kind="${k}">${kindIcon(k)}<span>${escapeXml(kindName(k))}</span><small>${k}</small></button>`,
              )
              .join(''),
        )
        .join('') || '<p>No type with that name.</p>';
  };

  $('types-search').addEventListener('input', listTypes);

  $('types-search').addEventListener('keydown', e => {
    if (e.key === 'Enter') $('types-list').querySelector('button')?.click();
  });

  // clicking the active tool again goes back to the hand
  const toggleTool = m => {
    state.lastTap = [0, ''];
    clearSelection();
    setMode(state.mode === m ? 'hand' : m);
    if (state.mode === 'connect') toast('Click the source box, then the target box.', true);
  };

  const useTool = e => {
    const b = e.target.closest('button');
    if (!b) return;
    const { tool: m, kind: k } = b.dataset;
    if (m === 'more') return toggleTypes($('types').hidden);
    toggleTypes(false);
    if (k) {
      setMode('select');
      addBox(k);
    } else toggleTool(m);
  };

  $('toolbar').addEventListener('click', useTool);

  $('types-list').addEventListener('click', useTool);

  Object.assign(editor, { moreButton, setMode, toggleTypes, toggleTool });
})(globalThis.Arc23);
