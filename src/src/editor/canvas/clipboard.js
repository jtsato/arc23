// Copying and pasting boxes.
(Arc23 => {
  const { editor, parse, copyBoxes, pasteBoxes, pastesTooDeep } = Arc23;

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
    parentId,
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
    let r;
    try {
      if (!parse(text.replace(/\r\n?/g, '\n')).nodes.size) throw { m: 1 };
    } catch (x) {
      if (!x.m) throw x;
      return toast('warning', () => t('msg.noBoxesInClipboard'));
    }
    if (pastesTooDeep(state.model, text, state.level)) return toast('warning', () => t('msg.componentInside'));
    try {
      r = pasteBoxes(source.value, text, state.level);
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
    const toTop = state.level ? r.ids.filter(i => !parentId(i)).length : 0;
    selectIds(r.ids.filter(sceneBox));
    toast('done', () =>
      t('msg.undoIt', {
        message: [t('msg.pasted', { n: r.ids.length }), toTop && t('msg.pastedToOverview', { n: toTop })]
          .filter(Boolean)
          .join(' '),
      }),
    );
  });

  Object.assign(editor, { copiedMessage });
})(globalThis.Arc23);
