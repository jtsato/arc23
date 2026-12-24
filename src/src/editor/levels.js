// Levels: opening a box, going back and the address of each level.
(Arc23 => {
  const { editor, BOX_WIDTH, BOX_HEIGHT } = Arc23;
  const { state, setView, animateTo, stopAnimation, build } = editor;

  const levelHash = l => (l ? 'n-' + l.replace(/\./g, '-') : '');

  // a box can be open with nothing inside yet; people and external systems, only if the text puts something in them
  const canOpen = n => !!n && (n.kids > 0 || !['person', 'external'].includes(n.kind));

  function goTo(target, push = true, after) {
    if (state.arrive && target === state.goingTo) return;
    stopAnimation();
    if (target === state.level || (target && !canOpen(state.model.nodes.get(target)))) return after?.();
    state.found = '';
    state.goingTo = target;
    editor.clearSelection();
    const box = state.scene.nodes.find(n => n.id === target),
      from = state.level,
      done = () => {
        state.level = target;
        build();
        const t = state.scene.bounds,
          c = state.scene.nodes.find(n => n.id === from || from.startsWith(n.id + '.'));
        if (box) setView([t[0] - t[2] * 0.25, t[1] - t[3] * 0.25, t[2] * 1.5, t[3] * 1.5]);
        else if (c) setView([c.x, c.y, BOX_WIDTH, BOX_HEIGHT]);
        else setView(t);
        after ? after() : animateTo(t, 240);
      };
    if (push)
      try {
        history.pushState(null, '', '#' + levelHash(target));
      } catch {
        location.hash = levelHash(target);
      }
    box ? animateTo([box.x, box.y, BOX_WIDTH, BOX_HEIGHT], 220, done) : done();
  }

  const levelFromHash = () =>
    [...state.model.nodes.values()].find(n => canOpen(n) && '#' + levelHash(n.id) === location.hash)?.id || '';

  addEventListener('hashchange', () => goTo(levelFromHash(), false));

  addEventListener('popstate', () => goTo(levelFromHash(), false));

  const goUp = () => goTo(state.level.includes('.') ? state.level.slice(0, state.level.lastIndexOf('.')) : '');

  const parentId = id => (id.includes('.') ? id.slice(0, id.lastIndexOf('.')) : '');

  const levelName = p => (p ? `“${state.model.nodes.get(p).title}”` : 'the Overview');

  Object.assign(editor, { levelHash, canOpen, goTo, levelFromHash, goUp, parentId, levelName });
})(globalThis.Arc23);
