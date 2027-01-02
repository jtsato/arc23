// Creating a domain on the screen. Everything else of it is as with any other element: it opens, its name and its
// description are in the properties, and Delete takes only it.
(Arc23 => {
  const { editor, takesDomain, createDomain: written } = Arc23;
  const { state, source, t, toast, update, canEdit, smoothly, freeId, putText, clearSelection, select } = editor;

  // A new element for these systems, with its name ready to be written over
  function createDomain(ids) {
    if (!canEdit() || state.level) return;
    const { nodes, domains } = state.model,
      titles = list => list.map(i => `“${nodes.get(i).title}”`),
      mine = ids.filter(i => takesDomain(nodes.get(i).kind)),
      out = ids.filter(i => !mine.includes(i)),
      // the domains that lose a system, and whether any is left in them
      from = domains
        .map(d => ({ domain: d.title, gone: d.ids.filter(i => mine.includes(i)), stays: d.ids.some(i => !mine.includes(i)) || d.description || d.metadata }))
        .filter(d => d.gone.length);
    if (!mine.length) return;
    const title = t('domain.new'),
      id = freeId(title, '', 'domain');
    clearSelection();
    state.undoTime = -1e9;
    // the same direction as before: a domain is not a reason to turn the drawing
    state.keptDirection = { level: '', d: state.scene.horizontal ? 'horizontal' : 'vertical' };
    smoothly(() => {
      putText(written(source.value, mine, id, title));
      update();
    });
    state.undoTime = -1e9;
    state.newBox = id;
    select({ type: 'box', id }, true);
    toast(
      out.length || from.length || editor.news() ? 'done' : 'tip',
      editor.withNews(news =>
        [
          t('msg.nameDomain'),
          ...(out.length ? [t('msg.domainLeftOut', { titles: titles(out), n: out.length })] : []),
          ...from.flatMap(({ domain, gone, stays }) => [
            t('msg.domainMoved', { titles: titles(gone), n: gone.length, domain }),
            ...(stays ? [] : [t('msg.domainEmptied', { domain })]),
          ]),
          ...(news ? [news] : []),
        ].join(' '),
      ),
    );
  }

  Object.assign(editor, { createDomain });
})(globalThis.Arc23);
