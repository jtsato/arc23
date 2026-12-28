// Search: finds a box in any level and goes to it.
(Arc23 => {
  const { editor, BOX_WIDTH, BOX_HEIGHT, escapeXml } = Arc23;

  const {
    state,
    $,
    kindIcon,
    drawing,
    animateTo,
    sceneBox,
    drawOverlay,
    goTo,
    canEdit,
    parentId,
    clearSelection,
    toggleTypes,
    withoutAccents,
    toggleMenu,
    t,
    markedList,
    ensureDiagram,
    focusQuietly,
  } = editor;

  let results = [];

  const pathOf = id =>
    [
      t('bar.overview'),
      ...parentId(id)
        .split('.')
        .filter(Boolean)
        .map((_, i, l) => state.model.nodes.get(l.slice(0, i + 1).join('.')).title),
    ].join(' / ');

  const markFirst = markedList({
    field: $('search-input'),
    list: $('search-list'),
    pick: o => goToResult(results[o.dataset.i], true),
  });

  const listResults = () => {
    const q = withoutAccents($('search-input').value.trim()),
      points = n => {
        const title = withoutAccents(n.title);
        return title === q
          ? 0
          : title.startsWith(q)
            ? 1
            : title.includes(q)
              ? 2
              : withoutAccents(n.id + ' ' + n.description + ' ' + n.tech).includes(q)
                ? 3
                : 9;
      };
    results = [...state.model.nodes.values()]
      .map(n => [points(n), n])
      .filter(x => x[0] < 9)
      .sort((a, b) => a[0] - b[0])
      .slice(0, 60)
      .map(x => x[1]);
    $('search-list').innerHTML =
      results
        .map(
          (n, i) =>
            `<button type="button" role="option" tabindex="-1" data-i="${i}">${kindIcon(n.kind)}<span>${escapeXml(n.title)}<small>${escapeXml(pathOf(n.id))}</small></span></button>`,
        )
        .join('') || `<p>${t('search.none')}</p>`;
    markFirst();
  };

  const openSearch = () => {
    ensureDiagram();
    toggleMenu(false);
    toggleTypes(false);
    if (!canEdit()) return;
    $('search-input').value = '';
    listResults();
    $('search').showModal();
    $('search-input').focus();
  };

  const goToResult = (box, byKey) => {
    if (!box) return;
    $('search').close();
    clearSelection();
    // the box found is the one to look at: none fades the rest by itself, not even the one that the dialog gave the
    // focus back to
    editor.hushFocus();
    const move = (ms = 240, ease) => {
      const q = sceneBox(box.id);
      if (!q) return;
      state.found = box.id;
      drawOverlay();
      // the keyboard goes on from it, and not from the box that had the focus before the search
      focusQuietly(box.id, { still: true, ring: byKey });
      // close enough to read, with the box in the middle
      const w = Math.min(state.scene.bounds[2], BOX_WIDTH * 6),
        h = (w * drawing.clientHeight) / drawing.clientWidth;
      animateTo([q.x + BOX_WIDTH / 2 - w / 2, q.y + BOX_HEIGHT / 2 - h / 2, w, h], ms, () => {}, ease); // the end callback lets a click or a key arrive at once
    };
    goTo(parentId(box.id), true, { move });
  };

  $('find').onclick = openSearch;

  $('search-input').addEventListener('input', listResults);

  $('search').addEventListener('click', e => {
    if (e.target === $('search')) return $('search').close();
    const b = e.target.closest('[data-i]');
    if (b) goToResult(results[b.dataset.i]);
  });

  Object.assign(editor, { openSearch });
})(globalThis.Arc23);
