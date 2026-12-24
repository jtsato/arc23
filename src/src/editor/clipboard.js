// Copying and pasting boxes.
(Arc23 => {
  const { editor, parse, copyBoxes, pasteBoxes } = Arc23;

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
    plural,
    clearSelection,
    setMode,
  } = editor;

  const copiedMessage = () => {
    const n = selectedIds().length;
    return `${n} ${n > 1 ? 'boxes' : 'box'} copied. Paste with Ctrl+V, here or in another diagram.`;
  };

  const diagramHasFocus = () =>
    !document.querySelector('dialog[open]') &&
    !/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName) &&
    !String(getSelection());

  document.addEventListener('copy', e => {
    if (!diagramHasFocus() || !selectedIds().length || !canEdit()) return;
    e.preventDefault();
    e.clipboardData.setData('text/plain', copyBoxes(source.value, selectedIds()));
    toast(copiedMessage());
  });

  document.addEventListener('paste', e => {
    if (document.querySelector('dialog[open]') || /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName)) return;
    const t = e.clipboardData.getData('text/plain');
    e.preventDefault();
    if (!t.trim() || !canEdit()) return;
    let r;
    try {
      if (!parse(t.replace(/\r\n?/g, '\n')).nodes.size) throw { m: 1 };
    } catch (x) {
      if (!x.m) throw x;
      return toast('The clipboard does not have boxes of a model.');
    }
    try {
      r = pasteBoxes(source.value, t, state.level);
    } catch (x) {
      if (!x.m) throw x;
      return toast('Could not paste these boxes here.');
    }
    clearSelection();
    setMode('select');
    smoothly(() => {
      source.value = r.src;
      update();
    });
    const toTop = state.level ? r.ids.filter(i => !parentId(i)).length : 0;
    selectIds(r.ids.filter(sceneBox));
    toast(
      `${plural(r.ids.length, 'box', 'boxes')} pasted.${toTop ? ` ${plural(toTop, 'person or external system', 'people or external systems')} went to the Overview.` : ''} Ctrl+Z undoes it.`,
    );
  });

  Object.assign(editor, { copiedMessage });
})(globalThis.Arc23);
