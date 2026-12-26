// Recent drawings, kept in this browser.
(Arc23 => {
  const { editor, escapeXml } = Arc23;
  const { state, EXAMPLE, BANK_EXAMPLE, BLANK, $, source, undoStack, updateUndoButtons, toast, clearSelection, ask } =
    editor;
  const { t } = editor;

  const MAX_RECENT = 10;

  let memoryList = [];

  const readRecent = () => {
    try {
      const l = JSON.parse(localStorage.getItem('desenhos-v1'));
      if (Array.isArray(l)) return l.filter(d => d && typeof d.t === 'string' && d.i);
    } catch {}
    return memoryList;
  };

  const writeRecent = l => {
    memoryList = l;
    try {
      localStorage.setItem('desenhos-v1', JSON.stringify(l));
      return true;
    } catch {
      return false;
    }
  };

  // the tab remembers its drawing, so that two tabs do not overwrite each other
  const setCurrent = id => {
    state.currentId = id;
    try {
      sessionStorage.setItem('desenho-v1', id);
    } catch {}
  };

  const isReadyMade = t => !t.trim() || [EXAMPLE, BANK_EXAMPLE, BLANK].includes(t);

  function saveRecent() {
    // if nothing changed in this tab, does not save: another tab may have a newer version of the same drawing
    const list = readRecent(),
      k = list.findIndex(d => d.i === state.currentId);
    if (k >= 0 && source.value === state.savedText) return;
    state.savedText = source.value;
    if (k >= 0) list.splice(k, 1);
    list.unshift({ i: state.currentId, t: source.value, n: state.fileName, q: Date.now() });
    writeRecent(list.slice(0, MAX_RECENT));
  }

  const recentTitle = d =>
    d.t.match(/^\s*title\s+"([^"]+)"/im)?.[1] ||
    (d.n !== 'architecture.arc' ? d.n.replace(/\.arc$/, '') : t('recent.untitled'));

  const timeAgo = q => {
    const s = (Date.now() - q) / 1000;
    return s < 60
      ? t('recent.now')
      : s < 3600
        ? t('recent.minutes', { n: Math.floor(s / 60) })
        : s < 86400
          ? t('recent.hours', { n: Math.floor(s / 3600) })
          : new Date(q).toLocaleDateString(editor.locale(), { day: 'numeric', month: 'short' });
  };

  const listRecent = (focusId = '') => {
    clearTimeout(state.inputTimer);
    saveRecent();
    const list = readRecent(),
      ordered = list.filter(d => d.i === state.currentId).concat(list.filter(d => d.i !== state.currentId));
    $('recent').innerHTML = ordered
      .map(d => {
        const title = recentTitle(d),
          current = d.i === state.currentId;
        return `<div class="recent-item" role="none"><button type="button" role="menuitem" tabindex="-1" data-recent="${escapeXml(d.i)}"${current ? ' aria-current="true"' : ''}><span>${escapeXml(title)}</span><small>${current ? t('recent.open') : timeAgo(d.q)}</small></button>${current ? '' : `<button type="button" role="menuitem" tabindex="-1" class="recent-delete" data-delete-recent="${escapeXml(d.i)}" aria-label="${escapeXml(t('recent.delete', { title }))}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3m3 0-1 14H7L6 7m4 3v7m4-7v7"/></svg></button>`}</div>`;
      })
      .join('');
    // with only the open one, there is no other to go to
    $('menu-recent').disabled = ordered.every(d => d.i === state.currentId);
    if (focusId) $('recent').querySelector(`[data-recent="${CSS.escape(focusId)}"]`)?.focus();
  };

  async function deleteRecent(id, focusAttribute = 'data-delete-recent') {
    const drawing = readRecent().find(d => d.i === id);
    if (!drawing || id === state.currentId) return;
    const confirmed = await ask(
      t('dialog.deleteRecent'),
      t('dialog.deleteRecentText', { title: recentTitle(drawing) }),
      t('dialog.deleteRecentOk'),
    );
    if (!confirmed) {
      editor.toggleMenu(true);
      $('menu-recent').click();
      listRecent(id);
      $('recent').querySelector(`[${focusAttribute}="${CSS.escape(id)}"]`)?.focus();
      return;
    }
    const latest = readRecent(),
      latestOrdered = latest.filter(d => d.i === state.currentId).concat(latest.filter(d => d.i !== state.currentId)),
      latestIndex = latestOrdered.findIndex(d => d.i === id),
      next = latest.filter(d => d.i !== id),
      remainingInDisplayOrder = latestOrdered.filter(d => d.i !== id),
      nextId =
        remainingInDisplayOrder[Math.min(Math.max(latestIndex, 0), remainingInDisplayOrder.length - 1)]?.i || state.currentId;
    editor.toggleMenu(true);
    $('menu-recent').click();
    writeRecent(next);
    listRecent(nextId);
  }

  // puts a drawing on the screen; Undo starts over, because the previous one is still in the list
  function showDrawing(drawing, message) {
    editor.toggleMenu(false);
    clearTimeout(state.inputTimer);
    clearSelection();
    editor.setMode('hand');
    state.keptDirection = null;
    state.level = '';
    try {
      history.replaceState(null, '', '#');
    } catch {}
    setCurrent(drawing.i);
    state.fileName = drawing.n;
    undoStack.length = 0;
    state.undoIndex = -1;
    state.undoTime = -1e9;
    state.savedText = drawing.t;
    editor.replaceSource(drawing.t, { cursor: 'start', scrollTop: 0, reveal: false });
    editor.update();
    // with an error in the text, nothing was built
    editor.showCloud?.();
    updateUndoButtons();
    toast(message);
  }

  function openRecent(id) {
    clearTimeout(state.inputTimer);
    saveRecent();
    let list = readRecent();
    const drawing = list.find(d => d.i === id);
    if (!drawing || id === state.currentId) return editor.toggleMenu(false);
    list = list.filter(q => q.i === id || q.i !== state.currentId || !isReadyMade(q.t));
    writeRecent([drawing, ...list.filter(q => q !== drawing)]);
    showDrawing(drawing, () => t('msg.opened', { title: recentTitle(drawing) }));
  }

  async function newDrawing(text, name, message) {
    editor.toggleMenu(false);
    clearTimeout(state.inputTimer);
    saveRecent();
    let list = readRecent();
    // the same text is already in the list: goes back to it. An example that nobody changed takes no place
    const existing = list.find(d => d.t === text && d.n === name);
    if (existing?.i === state.currentId) return toast(message);
    list = list.filter(d => d === existing || d.i !== state.currentId || !isReadyMade(d.t));
    if (!existing && list.length >= MAX_RECENT) {
      const oldest = list[list.length - 1];
      if (
        !(await ask(
          t('dialog.removeOldest'),
          t('dialog.removeOldestText', { max: MAX_RECENT, title: recentTitle(oldest) }),
          t('dialog.removeOldestOk'),
        ))
      )
        return;
      list = list.filter(d => d !== oldest);
    }
    const drawing = existing || {
      i: Date.now().toString(36) + Math.random().toString(36).slice(2, 7),
      t: text,
      n: name,
      q: Date.now(),
    };
    list = [drawing, ...list.filter(q => q !== drawing)];
    const ok = writeRecent(list),
      kept = list.some(q => q !== drawing && q.i === state.currentId);
    showDrawing(
      drawing,
      !ok
        ? () => t('msg.notSaved')
        : kept
          ? () => t('msg.previousKept', { message: editor.textOf(message) })
          : message,
    );
  }

  $('recent').addEventListener('click', e => {
    const remove = e.target.closest('[data-delete-recent]');
    if (remove) return deleteRecent(remove.dataset.deleteRecent);
    const b = e.target.closest('[data-recent]');
    if (b) openRecent(b.dataset.recent);
  });

  $('recent').addEventListener('keydown', e => {
    if (e.key !== 'Delete') return;
    const item = e.target.closest('[data-recent], [data-delete-recent]');
    if (!item) return;
    e.preventDefault();
    e.stopPropagation();
    if (item.hasAttribute('data-delete-recent')) return deleteRecent(item.dataset.deleteRecent);
    if (item.getAttribute('aria-current') !== 'true') deleteRecent(item.dataset.recent, 'data-recent');
  });

  Object.assign(editor, { readRecent, writeRecent, setCurrent, saveRecent, listRecent, newDrawing });
})(globalThis.Arc23);
