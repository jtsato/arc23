// The toolbar and the list of types.
(Arc23 => {
  const { editor, GCP, escapeXml, translate } = Arc23;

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
    withoutAccents,
    markedList,
  } = editor;

  const TOOL_ICONS = {
      select: '<path d="M5 3l14 8-6 1.6L9.6 19z"/>',
      connect: '<path d="M4 20L19 5M10 5h9v9"/>',
      more: '<path d="M5 12h.01M12 12h.01M19 12h.01" stroke-width="3"/>',
    },
    toolButton = id =>
      `<button type="button" data-tool="${id}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${TOOL_ICONS[id]}</svg><span class="only-read"></span></button>`;

  $('toolbar').innerHTML =
    toolButton('select') +
    toolButton('connect') +
    '<hr>' +
    ['person', 'system', 'web', 'mobile', 'service', 'database', 'queue', 'external']
      .map(k => `<button type="button" data-kind="${k}">${kindIcon(k)}<span class="only-read"></span></button>`)
      .join('') +
    toolButton('more');

  // the name of each button, after its icon, is read and not shown
  const labelToolbar = () =>
    $('toolbar')
      .querySelectorAll('button')
      .forEach(b => {
        const { tool, kind } = b.dataset;
        b.title = tool ? t('tool.' + tool + 'Title') : t('tool.add', { name: kindLabel(kind).toLowerCase() });
        b.lastChild.textContent = t('tool.' + (tool || kind));
      });
  labelToolbar();

  const moreButton = $('toolbar').querySelector('[data-tool=more]');

  moreButton.setAttribute('aria-expanded', false);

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
      // by the name in the code, or by the name in either language
      names = k => [k, ...['en', 'pt'].map(l => GCP[k]?.[0] || translate(l, 'kind.' + k))].join(' '),
      g = [
        [t('types.generic'), Object.keys(KIND_NAMES)],
        [t('types.gcp'), Object.keys(GCP)],
      ]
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
    labelToolbar();
    if (!$('types').hidden) listTypes();
  });

  Object.assign(editor, { moreButton, setMode, toggleTypes, toggleTool });
})(globalThis.Arc23);
