// Search: finds a box in any level and goes to it. The same window chooses where a box moves to.
(Arc23 => {
  const { editor, BOX_WIDTH, BOX_HEIGHT, escapeXml, wayTo, lineIcon } = Arc23;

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
    levelOf,
    clearSelection,
    toggleTypes,
    withoutAccents,
    toggleMenu,
    t,
    markedList,
    ensureDiagram,
    focusQuietly,
  } = editor;

  let results = [],
    // what the window is open for: the boxes that it lists, how many at most, and what is done with the chosen one
    use;

  const pathOf = id =>
    [
      t('bar.overview'),
      ...wayTo(state.model, levelOf(id)).map(level => state.model.nodes.get(level).title),
    ].join(' / ');

  const markFirst = markedList({
    field: $('search-input'),
    list: $('search-list'),
    pick: o => use.pick(results[o.dataset.i], true),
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
    results = use
      .boxes()
      .map(n => [points(n), n])
      .filter(x => x[0] < 9)
      .sort((a, b) => a[0] - b[0])
      .slice(0, use.most)
      .map(x => x[1]);
    // where a box moves to has to be told apart, also with the same title and the same path: then by the name in the code
    // The Overview has no path: under it goes the title of the drawing, as in the trail
    const place = n => (n.kind === 'overview' ? state.model.title : pathOf(n.id)),
      icon = n => (n.kind === 'overview' ? lineIcon('house', 1.6) : kindIcon(n.kind)),
      isTwin = n => use !== FIND && results.some(o => o !== n && o.title === n.title && place(o) === place(n));
    $('search-list').innerHTML =
      results
        .map(
          (n, i) =>
            `<button type="button" role="option" tabindex="-1" data-i="${i}">${icon(n)}<span>${escapeXml(n.title)}<small>${escapeXml(place(n) + (isTwin(n) ? ` (${n.id})` : ''))}</small></span></button>`,
        )
        .join('') || `<p>${t('search.none')}</p>`;
    markFirst();
  };

  const FIND = { boxes: () => [...state.model.nodes.values()], most: 60, pick: (box, byKey) => goToResult(box, byKey) };

  // Moving a box, from its menu, with the same change as dragging it
  const moveTo = id => ({
    boxes: () => editor.destinationsOf(id),
    most: Infinity,
    pick: (box, byKey) => {
      $('search').close();
      // the box, or the one on the screen that has it inside now. On the way to another level, the screen goes on by itself
      editor.changeOwner(id, box.id, { arrived: (at, still) => focusQuietly(at, { still, ring: byKey }) });
    },
  });

  const openSearch = () => openWindow(FIND, t('search.title'), t('search.field'));

  const chooseOwner = id => {
    const title = t('move.title', { title: state.model.nodes.get(id).title });
    openWindow(moveTo(id), title, t('move.field'), title);
  };

  const openWindow = (what, name, field, heading = '') => {
    ensureDiagram();
    toggleMenu(false);
    toggleTypes(false);
    if (!canEdit()) return;
    use = what;
    $('search').setAttribute('aria-label', name);
    $('search-heading').textContent = heading;
    $('search-heading').hidden = !heading;
    $('search-input').placeholder = field;
    $('search-input').setAttribute('aria-label', field);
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
    goTo(levelOf(box.id), true, { move });
  };

  $('find').onclick = openSearch;

  $('search-input').addEventListener('input', listResults);

  $('search').addEventListener('click', e => {
    if (e.target === $('search')) return $('search').close();
    const b = e.target.closest('[data-i]');
    if (b) use.pick(results[b.dataset.i]);
  });

  Object.assign(editor, { openSearch, chooseOwner });
})(globalThis.Arc23);
