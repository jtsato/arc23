// The zoom menu and its buttons.
(Arc23 => {
  const { editor } = Arc23;

  const {
    state,
    $,
    drawing,
    animateTo,
    toast,
    isNarrow,
    sceneBox,
    sizeOf,
    selectedIds,
    frameView,
    fitView,
    keysHtml,
    selectedArrow,
    zoomBy,
    viewCenter,
    t,
    onLanguage,
  } = editor;

  // the area of the chosen boxes, of the arrow or of the domain
  const selectionArea = () => {
    const p = [
      ...selectedIds()
        .map(sceneBox)
        .filter(Boolean)
        .flatMap(n => [
          [n.x, n.y],
          [n.x + sizeOf(n)[0], n.y + sizeOf(n)[1]],
        ]),
      ...(selectedArrow()?.pts || []),
      ...editor.selectedDomainCorners(),
    ];
    if (!p.length) return null;
    const x = p.map(q => q[0]),
      y = p.map(q => q[1]),
      a = Math.min(...x) - 40,
      b = Math.min(...y) - 40;
    return [a, b, Math.max(...x) + 40 - a, Math.max(...y) + 40 - b];
  };

  const fitAll = () => {
    editor.focusBox();
    animateTo(fitView(), 200);
  };

  const ZOOM_ACTIONS = [
    ['zoom.in', 'Ctrl++', () => zoomBy(0.8, ...viewCenter())],
    ['zoom.out', 'Ctrl+-', () => zoomBy(1.25, ...viewCenter())],
    ['zoom.fit', 'Shift+1', fitAll],
    [
      'zoom.selection',
      'Shift+2',
      () => {
        const b = selectionArea();
        b
          ? animateTo(frameView(b, !$('panel').hidden && !isNarrow(), 2), 200)
          : toast('tip', () => t('msg.selectFirst'));
      },
    ],
    ['zoom.reset', 'Ctrl+0', () => zoomBy(drawing.clientWidth / state.view[2], ...viewCenter())],
  ];

  const toggleZoomMenu = on => {
    if (on)
      $('zoom-menu').innerHTML = ZOOM_ACTIONS.map(
        ([n, k], i) =>
          `<button type="button" role="menuitem" data-zoom="${i}"${i === 3 && !selectionArea() ? ' disabled' : ''}>${t(n)}<span>${keysHtml(k)}</span></button>`,
      ).join('');
    $('zoom-menu').hidden = !on;
    $('zoom-level').setAttribute('aria-expanded', on);
  };

  onLanguage(() => toggleZoomMenu(false));

  $('zoom-level').onclick = () => toggleZoomMenu($('zoom-menu').hidden);

  $('zoom-menu').addEventListener('click', e => {
    const b = e.target.closest('[data-zoom]');
    if (b) {
      const f = ZOOM_ACTIONS[b.dataset.zoom][2];
      toggleZoomMenu(false);
      f();
    }
  });

  addEventListener('pointerdown', e => {
    if (!$('zoom-menu').contains(e.target) && !$('zoom-level').contains(e.target)) toggleZoomMenu(false);
  });

  $('zoom-in').onclick = () => zoomBy(0.8, ...viewCenter());

  $('zoom-out').onclick = () => zoomBy(1.25, ...viewCenter());

  // the logo of the bar goes to the Overview, as its button in the path of levels does; already there, it fits
  $('logo').onclick = () => {
    editor.ensureDiagram(false);
    state.level ? editor.goTo('') : fitAll();
  };

  Object.assign(editor, { ZOOM_ACTIONS, toggleZoomMenu });
})(globalThis.Arc23);
