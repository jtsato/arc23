// Recent drawings, kept in this browser.
(Arc23 => {
  const { editor, escapeXml, interfaceIcon, parse, EXAMPLES, BLANK } = Arc23;
  const { state, $, source, undoStack, updateUndoButtons, toast, clearSelection, ask } = editor;
  const { t, readOrFail, save } = editor;

  const MAX_RECENT = 10;

  // the list as this tab last knew it in the browser
  let known = [],
    // the list of this tab while the browser refuses to save it, or null
    memoryList = null;
  // the drawings that the person changed in this tab
  const edited = new Set();

  const isDrawing = d => d && typeof d.t === 'string' && d.i;

  // what the browser has: its drawings, or null without a list, whether there is something else in it, and whether it could
  // not be read
  const readStored = () => {
    let raw = null,
      l = null,
      unreadable = false;
    try {
      raw = readOrFail('drawings');
    } catch {
      unreadable = true;
    }
    try {
      l = JSON.parse(raw);
    } catch {}
    const isList = Array.isArray(l);
    return { raw, unreadable, list: isList ? l.filter(isDrawing) : null, broken: !!raw && !(isList && l.every(isDrawing)) };
  };

  const readRecent = () => {
    if (memoryList) return [...memoryList];
    known = readStored().list || known;
    return [...known];
  };

  const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

  // a message that is not the answer to what the person did: after the one of the action, and only with the page in sight
  const tell = (type, message) =>
    queueMicrotask(() => {
      if (!document.hidden) return toast(type, message);
      document.addEventListener('visibilitychange', () => toast(type, message), { once: true });
    });

  // another tab changed this drawing too: the text of this tab goes on as another drawing, and none is lost
  const separate = id => {
    const copy = newId(),
      isOpen = id === state.currentId;
    if (isOpen) setCurrent(copy);
    if (edited.has(id)) edited.add(copy);
    editor.copyCloud?.(id, copy);
    if (isOpen) tell('warning', () => t('msg.otherTab'));
    return copy;
  };

  // Joins the list of this tab with the one in the browser, when that is not the one this tab knew: other tabs wrote
  // since, or the browser gave nothing before. What each side changed stays
  const join = (mine, stored) => {
    const find = (l, id) => l.find(d => d.i === id),
      before = known,
      joined = [];
    for (const d of mine) {
      const old = find(before, d.i),
        other = find(stored, d.i),
        changed = old?.t !== d.t;
      if (!other) {
        // deleted in another tab
        if (changed || d.i === state.currentId) joined.push(d);
      } else if (!changed || other.t === d.t) joined.push(other);
      else if (old && other.t === old.t) joined.push(d);
      else joined.push({ ...d, i: separate(d.i) }, other);
    }
    for (const d of stored) if (!find(mine, d.i) && find(before, d.i)?.t !== d.t) joined.push(d);
    return joined;
  };

  // something that is not a list of drawings is kept apart before the list takes its place
  const setAside = raw => {
    let before;
    try {
      before = readOrFail('drawingsBackup');
    } catch {
      return false;
    }
    return before?.includes(raw) || save('drawingsBackup', before ? before + '\n' + raw : raw);
  };

  // the browser asks before leaving, only while there is a change that it did not save
  const warnBeforeLeaving = e => {
    saveRecent();
    if (!memoryList?.some(d => edited.has(d.i) && !isReadyMade(d.t) && known.find(k => k.i === d.i)?.t !== d.t)) return;
    e.preventDefault();
    e.returnValue = true;
  };

  // The last valid texts are only a help: with no room for them, the list goes without the ones of the other drawings and
  // then without any. Gives the list as it was saved, or null
  const saveList = l => {
    const without = keep => l.map(({ v, ...d }) => (v && keep(d) ? { ...d, v } : d));
    let refused;
    for (const list of [l, without(d => d.i === state.currentId), without(() => false)]) {
      const text = JSON.stringify(list);
      if (text === refused) continue;
      if (save('drawings', text)) return list;
      refused = text;
    }
    return null;
  };

  // whether the browser saved it. If not, it stays in memory, and the next time tries again
  const writeRecent = mine => {
    const { raw, unreadable, list: stored, broken } = readStored(),
      l = stored ? join(mine, stored) : mine,
      // a list that cannot be read may still be there: nothing goes over it
      saved = !unreadable && (!broken || setAside(raw)) && saveList(l);
    if (saved) {
      known = saved;
      memoryList = null;
      removeEventListener('beforeunload', warnBeforeLeaving);
      return true;
    }
    known = stored || known;
    if (!memoryList) {
      addEventListener('beforeunload', warnBeforeLeaving);
      tell('error', () => t('msg.notSaved'));
    }
    memoryList = l;
    return false;
  };

  // the tab remembers its drawing, so that two tabs do not overwrite each other
  const setCurrent = id => {
    state.currentId = id;
    save('openDrawing', id);
  };

  // the text of today of an example that nobody changed, also of one from when its help said Box
  const asToday = t => EXAMPLES.find(e => e.text === t || e.text.replace('// Element...:', '// Box.......:') === t)?.text ?? t;

  const isReadyMade = t => !t.trim() || t === BLANK || EXAMPLES.some(e => e.text === asToday(t));

  // the text of the open drawing that the browser has, which is an older one while it refuses to save
  const storedText = () => (memoryList ? (known.find(d => d.i === state.currentId)?.t ?? null) : state.savedText);

  // the last valid text goes along only while there is an error in the text, to have what to draw when it opens
  const openEntry = () => ({
    i: state.currentId,
    t: source.value,
    n: state.fileName,
    q: Date.now(),
    ...(state.errorLine && state.validText ? { v: state.validText } : {}),
  });

  const lastValidModel = () => {
    try {
      return parse(state.validText || '');
    } catch {
      return parse('');
    }
  };

  function saveRecent() {
    if (memoryList) writeRecent(memoryList);
    const list = readRecent(),
      k = list.findIndex(d => d.i === state.currentId);
    // it was not known what this tab had saved, and it is what the browser has
    if (state.savedText === null && list[k]?.t === source.value) state.savedText = source.value;
    const changed = source.value !== state.savedText;
    // if nothing changed in this tab, does not save: another tab may have a newer version of the same drawing. An example
    // that nobody changed does not take the top of the list from a drawing
    if (!changed && (k >= 0 || isReadyMade(source.value))) return;
    if (k >= 0 && list[k].t !== state.savedText && list[k].t !== source.value) separate(state.currentId);
    else if (k >= 0) list.splice(k, 1);
    if (changed) edited.add(state.currentId);
    state.savedText = source.value;
    // it may pass the limit: the person may be typing, so nothing is asked and no drawing leaves. The next New asks
    writeRecent([openEntry(), ...list]);
  }

  // the page may close before the pause after the last key ends
  const saveBeforeLeaving = () => {
    if (state.currentId && (memoryList || source.value !== state.savedText)) saveRecent();
  };
  addEventListener('pagehide', saveBeforeLeaving);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) saveBeforeLeaving();
  });

  // the open one on top, also when it is an example that is not in the list
  const displayOrder = list => [
    list.find(d => d.i === state.currentId) || openEntry(),
    ...list.filter(d => d.i !== state.currentId),
  ];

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
    saveRecent();
    const ordered = displayOrder(readRecent());
    $('recent').innerHTML = ordered
      .map(d => {
        const title = recentTitle(d),
          current = d.i === state.currentId;
        return `<div class="recent-item" role="none"><button type="button" role="menuitem" tabindex="-1" data-recent="${escapeXml(d.i)}"${current ? ' aria-current="true"' : ''}><span>${escapeXml(title)}</span><small>${current ? t('recent.open') : timeAgo(d.q)}</small></button>${current ? '' : `<button type="button" role="menuitem" tabindex="-1" class="recent-delete" data-delete-recent="${escapeXml(d.i)}" aria-label="${escapeXml(t('recent.delete', { title }))}">${interfaceIcon('bin', '')}</button>`}</div>`;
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
      latestOrdered = displayOrder(latest),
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
  function showDrawing(drawing, type, message) {
    editor.toggleMenu(false);
    clearSelection();
    editor.setMode(editor.restingTool());
    state.keptDirection = null;
    state.level = '';
    editor.restartVisits();
    try {
      editor.writeAddress('');
    } catch {}
    setCurrent(drawing.i);
    state.fileName = drawing.n;
    undoStack.length = 0;
    state.undoIndex = -1;
    state.undoTime = -1e9;
    state.savedText = drawing.t;
    state.validText = drawing.v;
    editor.forgetNotices();
    editor.replaceSource(drawing.t, { cursor: 'start', scrollTop: 0, reveal: false });
    editor.update();
    // with an error in the text, nothing was built, and the drawing on the screen is still the previous one
    if (state.errorLine) {
      state.model = lastValidModel();
      editor.build();
      editor.animateTo(editor.fitView(), 0);
    }
    editor.showCloud?.();
    editor.fitToolbar();
    updateUndoButtons();
    toast(editor.news() ? 'warning' : type, editor.withNews(news => [message(), news].filter(Boolean).join(' ')));
  }

  function openRecent(id) {
    saveRecent();
    let list = readRecent();
    const drawing = list.find(d => d.i === id);
    if (!drawing || id === state.currentId) return editor.toggleMenu(false);
    list = list.filter(q => q.i === id || q.i !== state.currentId || !isReadyMade(q.t));
    writeRecent([drawing, ...list.filter(q => q !== drawing)]);
    showDrawing(drawing, 'done', () => t('msg.opened', { title: recentTitle(drawing) }));
  }

  async function newDrawing(text, name, message) {
    editor.toggleMenu(false);
    saveRecent();
    const isSame = t => t === text || asToday(t) === text;
    let list, existing;
    const agreed = [];
    for (;;) {
      // read again after each question: another tab may have written while it waited
      list = readRecent();
      // the same text is already in the list: goes back to it. An example that nobody changed takes no place
      existing = list.find(d => isSame(d.t) && d.n === name);
      const isOpen = isSame(source.value) && state.fileName === name && !list.some(d => d.i === state.currentId);
      // the open one may be on the screen as it was before another tab changed it: then it opens again. What this tab had
      // to save is already in the list
      if (isOpen || (existing?.i === state.currentId && isSame(source.value))) return toast('done', message);
      list = list.filter(d => d === existing || d.i !== state.currentId || !isReadyMade(d.t));
      if (existing) break;
      // one that changed since is not the one that the person agreed to remove
      for (const { i, t } of agreed) if (list.length >= MAX_RECENT) list = list.filter(d => d.i !== i || d.t !== t);
      if (list.length < MAX_RECENT) break;
      const oldest = list[list.length - 1];
      if (
        !(await ask(
          t('dialog.removeOldest'),
          t('dialog.removeOldestText', { max: MAX_RECENT, title: recentTitle(oldest) }),
          t('dialog.removeOldestOk'),
        ))
      )
        return;
      agreed.push(oldest);
    }
    const drawing = existing || {
      i: newId(),
      t: text,
      n: name,
      q: Date.now(),
    };
    list = [drawing, ...list.filter(q => q !== drawing)];
    const ok = writeRecent(list),
      kept = list.some(q => q !== drawing && q.i === state.currentId);
    showDrawing(
      drawing,
      ok ? 'done' : 'error',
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

  Object.assign(editor, { readRecent, setCurrent, isReadyMade, saveRecent, storedText, lastValidModel, listRecent, newDrawing });
})(globalThis.Arc23);
