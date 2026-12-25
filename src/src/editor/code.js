// The code panel: colors, line of the selection and the update of the diagram.
(Arc23 => {
  const { editor, escapeXml, parse } = Arc23;
  const {
    state,
    $,
    source,
    main,
    record,
    animateTo,
    stopAnimation,
    levelHash,
    canOpen,
    selectedIds,
    fitView,
    build,
    saveRecent,
    clearSelection,
    t,
    coreText,
    onLanguage,
  } = editor;

  function highlight() {
    const current = new Set(
      state.selection?.type === 'arrow'
        ? [state.selection.line]
        : selectedIds().map(i => state.model?.nodes.get(i)?.lineIndex + 1),
    );
    $('highlight').innerHTML = source.value
      .split('\n')
      .map(
        (l, i) =>
          `<div${i + 1 === state.errorLine ? ' class="error"' : current.has(i + 1) ? ' class="current"' : ''}>` +
          l.replace(/("[^"]*"?)|(\/\/.*)|(--?>)|(=\s*)([^\s"]+)|([^"/=-]+|.)/g, (m, s, c, a, q, k) =>
            s
              ? `<span class="text">${escapeXml(s)}</span>`
              : c
                ? `<span class="comment">${escapeXml(c)}</span>`
                : a
                  ? `<span class="arrow">${escapeXml(a)}</span>`
                  : k
                    ? q + `<span class="kind">${escapeXml(k)}</span>`
                    : escapeXml(m),
          ) +
          '</div>',
      )
      .join('');
    syncScroll();
  }

  const syncScroll = () => ($('highlight').scrollTop = source.scrollTop);

  const scrollToSelection = () => {
    const d = $('highlight').querySelector('.current');
    if (d && (d.offsetTop < source.scrollTop + 20 || d.offsetTop > source.scrollTop + source.clientHeight - 60)) {
      source.scrollTop = d.offsetTop - source.clientHeight / 3;
      syncScroll();
    }
  };

  // the error in the text, to write it again in another language
  let lastError;
  const showError = () =>
    ($('status').textContent = t('status.error', { line: lastError.line, message: coreText(lastError) }));

  function update(join) {
    stopAnimation();
    state.errorLine = 0;
    saveRecent();
    if (join !== false) record(join);
    try {
      const m = parse(source.value);
      state.model = m;
      const levelBefore = state.level;
      while (state.level && !canOpen(state.model.nodes.get(state.level)))
        state.level = state.level.includes('.') ? state.level.slice(0, state.level.lastIndexOf('.')) : '';
      // the open box is gone: goes up, and the address follows
      if (state.level !== levelBefore)
        try {
          history.replaceState(null, '', '#' + levelHash(state.level));
        } catch {}
      if (
        selectedIds().some(i => !state.model.nodes.has(i)) ||
        (state.selection?.type === 'arrow' && !state.model.rels.some(r => r.line === state.selection.line))
      )
        clearSelection();
      const v = state.view,
        P = state.scene?.level === state.level && new Map(state.scene.nodes.map(n => [n.id, n]));
      build();
      // the box of an empty level is a frame again with the first box inside: what was on it ends
      if (!state.scene.self) {
        if (state.linkFrom === state.level) state.linkFrom = null;
        if (selectedIds().includes(state.level)) clearSelection();
      }
      // editing a field without moving anything keeps the screen still; if the boxes were rearranged, the drawing is centered again
      const same =
        state.selection &&
        join === true &&
        P &&
        P.size === state.scene.nodes.length &&
        state.scene.nodes.every(n => {
          const p = P.get(n.id);
          return p && Math.abs(p.x - n.x) < 1 && Math.abs(p.y - n.y) < 1;
        });
      animateTo(same ? v : fitView(), 0);
    } catch (e) {
      if (!e.line) throw e;
      state.errorLine = e.line;
      $('status').className = 'error';
      lastError = e;
      showError();
      clearSelection();
      // the message is in the code panel: without it, nothing would say that the text has an error
      if (main.classList.contains('code-hidden')) toggleCode(true);
    }
    highlight();
    editor.checkChangeCloud?.();
  }

  source.addEventListener('input', () => {
    state.errorLine = 0;
    if (state.selection) clearSelection();
    highlight();
    clearTimeout(state.inputTimer);
    state.inputTimer = setTimeout(() => update(true), 200);
  });

  source.addEventListener('scroll', syncScroll);

  source.addEventListener('keydown', e => {
    if (e.key === 'Enter' && !editor.listTakes?.(e)) {
      const l = source.value.slice(0, source.selectionStart).split('\n').pop(),
        i = l.match(/^\s*/)[0] + (/\{\s*$/.test(l) ? '  ' : '');
      if (i) {
        e.preventDefault();
        source.setRangeText('\n' + i, source.selectionStart, source.selectionEnd, 'end');
        source.dispatchEvent(new Event('input'));
      }
    }
  });

  const setCodeWidth = p => {
    p = Math.round(Math.min(75, Math.max(20, p)));
    main.style.setProperty('--code-width', p + '%');
    $('divider').setAttribute('aria-valuenow', p);
    try {
      localStorage.setItem('largura-v1', p);
    } catch {}
  };

  try {
    const p = +localStorage.getItem('largura-v1');
    if (p) setCodeWidth(p);
  } catch {}

  $('divider').addEventListener('pointerdown', e => {
    e.preventDefault();
    $('divider').setPointerCapture(e.pointerId);
  });

  $('divider').addEventListener('pointermove', e => {
    if ($('divider').hasPointerCapture(e.pointerId)) {
      const r = main.getBoundingClientRect();
      setCodeWidth(((e.clientX - r.left) / r.width) * 100);
    }
  });

  $('divider').addEventListener('keydown', e => {
    const d = { ArrowLeft: -3, ArrowRight: 3 }[e.key];
    if (d) {
      e.preventDefault();
      setCodeWidth(+$('divider').getAttribute('aria-valuenow') + d);
    }
  });

  const labelCodeToggle = on => ($('code-toggle').ariaLabel = t(on ? 'code.hide' : 'code.show'));

  onLanguage(() => {
    labelCodeToggle(!main.classList.contains('code-hidden'));
    if (state.errorLine) showError();
  });

  const toggleCode = on => {
    const hadFocus = $('code-panel').contains(document.activeElement);
    main.classList.toggle('code-hidden', !on);
    $('code-toggle').setAttribute('aria-expanded', on);
    labelCodeToggle(on);
    if (hadFocus && !on) $('code-toggle').focus();
  };

  $('code-toggle').onclick = () => toggleCode(main.classList.contains('code-hidden'));

  // the editor starts with the code folded, to leave the room for the diagram
  toggleCode(false);

  Object.assign(editor, { highlight, scrollToSelection, update, toggleCode });
})(globalThis.Arc23);
