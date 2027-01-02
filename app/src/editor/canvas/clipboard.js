// Copying and pasting boxes.
(Arc23 => {
  const { editor, parse, isPerson, copyBoxes, pasteBoxes, pastesTooDeep, duplicateBoxes, duplicatesTooDeep } = Arc23;

  const {
    state,
    source,
    toast,
    smoothly,
    sceneBox,
    selectedIds,
    selectIds,
    update,
    canEdit,
    holds,
    t,
    clearSelection,
    setMode,
  } = editor;

  const copiedMessage = () => {
    const n = selectedIds().length;
    return () => t('msg.copied', { n });
  };

  const diagramHasFocus = () =>
    !document.querySelector('dialog[open]') &&
    !/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName) &&
    !String(getSelection());

  document.addEventListener('copy', e => {
    if (!diagramHasFocus() || !selectedIds().length || !canEdit()) return;
    e.preventDefault();
    e.clipboardData.setData('text/plain', copyBoxes(source.value, selectedIds()));
    toast('done', copiedMessage());
  });

  document.addEventListener('paste', e => {
    // the middle button moves the screen: what it would paste adds no box
    if (editor.middlePressed()) return e.preventDefault();
    if (document.querySelector('dialog[open]') || /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName)) return;
    const text = e.clipboardData.getData('text/plain');
    e.preventDefault();
    if (!text.trim() || !canEdit()) return;
    try {
      if (!parse(text.replace(/\r\n?/g, '\n')).nodes.size) throw { m: 1 };
    } catch (x) {
      if (!x.m) throw x;
      return toast('warning', () => t('msg.noBoxesInClipboard'));
    }
    if (pastesTooDeep(state.model, text, state.level)) return toast('warning', () => t('msg.componentInside'));
    addCopies(() => pasteBoxes(source.value, text, state.level), 'msg.pasted');
  });

  // writes the new boxes that make gives, and selects the ones on the screen. Gives their paths, or nothing when they
  // cannot go there
  function addCopies(make, message) {
    let r;
    try {
      r = make();
    } catch (x) {
      if (!x.m) throw x;
      return toast('error', () => t('msg.cannotPaste'));
    }
    clearSelection();
    setMode('select');
    smoothly(() => {
      editor.replaceSource(r.src);
      update();
    });
    // people and external systems and, in a domain, whatever is not a system
    const goesToTop = ({ kind }) => isPerson(kind) || kind === 'external',
      inDomain = state.model.nodes.get(state.level)?.kind === 'domain',
      toTop = state.level ? r.ids.filter(i => (inDomain ? !holds(state.level, i) : !i.includes('.') && goesToTop(state.model.nodes.get(i)))).length : 0;
    selectIds(r.ids.filter(sceneBox));
    toast(
      editor.news() ? 'warning' : 'done',
      editor.withNews(news =>
        t('msg.undoIt', {
          message: [t(message, { n: r.ids.length }), toTop && t(inDomain ? 'msg.pastedOutOfDomain' : 'msg.pastedToOverview', { n: toTop }), news]
            .filter(Boolean)
            .join(' '),
        }),
      ),
    );
    return r.ids;
  }

  // a copy of each box beside it, also when it is out of the open level, without the clipboard
  // A copy of a domain would have the same systems, and each one is in a single domain: it has none
  const canDuplicate = ids => !duplicatesTooDeep(state.model, ids) && !ids.some(id => state.model.nodes.get(id).kind === 'domain'),
    duplicate = ids => canEdit() && addCopies(() => duplicateBoxes(source.value, ids), 'msg.duplicated');

  Object.assign(editor, { copiedMessage, canDuplicate, duplicate });
})(globalThis.Arc23);
