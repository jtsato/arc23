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

  // where two texts stop being the same, at the start and at the end
  const changeEnds = (oldText, newText) => {
    let start = 0;
    const least = Math.min(oldText.length, newText.length);
    while (start < least && oldText[start] === newText[start]) start++;
    let endOld = oldText.length,
      endNew = newText.length;
    while (endOld > start && endNew > start && oldText[endOld - 1] === newText[endNew - 1]) {
      endOld--;
      endNew--;
    }
    return { start, endOld, endNew };
  };

  const lineStarts = text => {
    const starts = [0];
    for (let i = 0; i < text.length; i++) if (text[i] === '\n') starts.push(i + 1);
    return starts;
  };

  const lineAt = (starts, at) => {
    let lo = 0,
      hi = starts.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (starts[mid] <= at) lo = mid;
      else hi = mid - 1;
    }
    return lo;
  };

  const mapColumn = (oldLine, newLine, col, start) => {
    if (oldLine === newLine) return start + Math.min(col, newLine.length);
    let prefix = 0;
    const least = Math.min(oldLine.length, newLine.length);
    while (prefix < least && oldLine[prefix] === newLine[prefix]) prefix++;
    let suffix = 0;
    while (
      suffix < oldLine.length - prefix &&
      suffix < newLine.length - prefix &&
      oldLine[oldLine.length - 1 - suffix] === newLine[newLine.length - 1 - suffix]
    )
      suffix++;
    if (col <= prefix) return start + col;
    if (col >= oldLine.length - suffix) return start + newLine.length - (oldLine.length - col);
    return start + newLine.length - suffix;
  };

  // the same point of the text in another text, with the lines that stayed as a guide
  const mapOffset = (oldText, newText, at) => {
    at = Math.max(0, Math.min(oldText.length, at));
    if (oldText === newText) return at;
    const a = oldText.split('\n'),
      b = newText.split('\n');
    let pre = 0;
    while (pre < a.length && pre < b.length && a[pre] === b[pre]) pre++;
    let suf = 0;
    while (suf < a.length - pre && suf < b.length - pre && a[a.length - 1 - suf] === b[b.length - 1 - suf]) suf++;
    const n = a.length - pre - suf,
      m = b.length - pre - suf,
      match = new Int32Array(n).fill(-1);
    if (n > 0 && m > 0) {
      if (n * m <= 1000000) {
        const dp = Array.from({ length: n + 1 }, () => new Uint32Array(m + 1));
        for (let i = n - 1; i >= 0; i--)
          for (let j = m - 1; j >= 0; j--)
            dp[i][j] =
              a[pre + i] === b[pre + j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
        let i = 0,
          j = 0;
        while (i < n && j < m) {
          if (a[pre + i] === b[pre + j]) {
            match[i] = pre + j;
            i++;
            j++;
          } else if (dp[i + 1][j] >= dp[i][j + 1]) i++;
          else j++;
        }
      } else {
        let j = 0;
        for (let i = 0; i < n; i++) {
          const k = b.indexOf(a[pre + i], pre + j);
          if (k >= 0 && k < pre + m) {
            match[i] = k;
            j = k - pre + 1;
          }
        }
      }
    }
    const startsA = lineStarts(oldText),
      startsB = lineStarts(newText),
      la = lineAt(startsA, at),
      col = at - startsA[la];
    if (la < pre) return startsB[la] + Math.min(col, b[la].length);
    if (la >= a.length - suf) {
      const lb = la + (b.length - a.length);
      return startsB[lb] + Math.min(col, b[lb].length);
    }
    const mi = la - pre;
    if (match[mi] >= 0) {
      const lb = match[mi];
      return startsB[lb] + Math.min(col, b[lb].length);
    }
    let before = -1,
      after = -1;
    for (let i = mi - 1; i >= 0; i--)
      if (match[i] >= 0) {
        before = i;
        break;
      }
    for (let i = mi + 1; i < n; i++)
      if (match[i] >= 0) {
        after = i;
        break;
      }
    const oldStart = before >= 0 ? before + 1 : 0,
      oldEnd = after >= 0 ? after : n,
      newStart = before >= 0 ? match[before] - pre + 1 : 0,
      newEnd = after >= 0 ? match[after] - pre : m;
    if (newEnd <= newStart) {
      const follow = pre + newEnd;
      return follow < b.length ? startsB[follow] : newText.length;
    }
    const rel = mi - oldStart,
      oldCount = oldEnd - oldStart,
      newCount = newEnd - newStart,
      targetRel = oldCount === newCount ? rel : Math.min(rel, newCount - 1),
      target = pre + newStart + targetRel;
    return mapColumn(a[pre + mi], b[target], col, startsB[target]);
  };

  // the scrolling chosen for the next drawing of the colored copy
  let pendingCaret = null;

  const revealCaret = () => {
    const pending = pendingCaret;
    pendingCaret = null;
    if (!pending) {
      syncScroll();
      return;
    }
    source.scrollTop = pending.keep;
    if (pending.reveal) {
      const line = $('highlight').children[lineAt(lineStarts(source.value), source.selectionStart)];
      if (line) {
        const top = line.offsetTop,
          bottom = top + line.offsetHeight;
        if (top < source.scrollTop || bottom > source.scrollTop + source.clientHeight)
          source.scrollTop = Math.max(0, top - source.clientHeight / 3);
      }
    }
    syncScroll();
  };

  // puts another whole text in the code, keeping the caret: at the end of the change while the person types, or at
  // the same point of the text when the change comes from somewhere else
  const replaceSource = (text, options = {}) => {
    const oldText = source.value,
      changed = text !== oldText;
    if (!changed && options.cursor !== 'start' && options.scrollTop === undefined) return false;
    const startAt = source.selectionStart,
      endAt = source.selectionEnd,
      direction = source.selectionDirection,
      oldScroll = source.scrollTop,
      focused = document.activeElement === source,
      mode = options.cursor || (focused ? 'change' : 'map');
    let start, end;
    if (mode === 'start') start = end = 0;
    else if (mode === 'change') start = end = changeEnds(oldText, text).endNew;
    else {
      start = mapOffset(oldText, text, startAt);
      end = mapOffset(oldText, text, endAt);
      if (start > end) [start, end] = [end, start];
    }
    if (changed) source.value = text;
    source.setSelectionRange(start, end, direction || 'none');
    pendingCaret = {
      keep: options.scrollTop !== undefined ? options.scrollTop : mode === 'start' ? 0 : oldScroll,
      reveal: options.reveal ?? (focused && mode !== 'start'),
    };
    return changed;
  };

  let visibleErrorLine = 0;
  function highlight() {
    const cursorLine = document.activeElement === source ? source.value.slice(0, source.selectionStart).split('\n').length : 0;
    const current = new Set(
      state.selection?.type === 'arrow'
        ? [state.selection.line]
        : selectedIds().map(i => state.model?.nodes.get(i)?.lineIndex + 1),
    );
    $('highlight').innerHTML = source.value
      .split('\n')
      .map(
        (l, i) =>
          `<div${i + 1 === visibleErrorLine && i + 1 !== cursorLine ? ' class="error"' : current.has(i + 1) ? ' class="current"' : ''}>` +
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
    revealCaret();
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
  let lastError, errorTimer, errorDrawingId = state.currentId, lastInputText, errorDue = 0;
  const showError = () => {
    const message = t('status.error', { line: lastError.line, message: coreText(lastError) });
    if ($('status').textContent !== message) $('status').textContent = message;
  };
  const scheduleError = () => {
    clearTimeout(errorTimer);
    errorTimer = setTimeout(() => {
      if (!lastError || !state.errorLine) return;
      visibleErrorLine = state.errorLine;
      $('status').className = 'error';
      showError();
      if (screenMode() === 'diagram') setScreen('both');
      highlight();
    }, source.value === lastInputText ? Math.max(0, errorDue - Date.now()) : 500);
  };

  function update(join, fromInput = false) {
    if (!fromInput) clearTimeout(errorTimer);
    if (errorDrawingId !== state.currentId) {
      errorDrawingId = state.currentId;
      lastInputText = undefined;
      visibleErrorLine = 0;
      lastError = null;
      $('status').className = '';
      $('status').textContent = '';
    }
    stopAnimation();
    state.errorLine = 0;
    saveRecent();
    if (join !== false) record(join);
    try {
      const m = parse(source.value);
      clearTimeout(errorTimer);
      lastError = null;
      visibleErrorLine = 0;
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
      lastError = e;
      if (visibleErrorLine) visibleErrorLine = e.line;
      if (!fromInput) scheduleError();
      clearSelection();
    }
    highlight();
    editor.checkChangeCloud?.();
  }

  source.addEventListener('input', () => {
    lastInputText = source.value;
    errorDue = Date.now() + 500;
    try {
      parse(source.value);
      state.errorLine = 0;
      lastError = null;
      visibleErrorLine = 0;
      clearTimeout(errorTimer);
      if ($('status').className === 'error') {
        $('status').className = '';
        $('status').textContent = '';
      }
    } catch (e) {
      if (!e.line) throw e;
      state.errorLine = e.line;
      lastError = e;
      if (visibleErrorLine) visibleErrorLine = e.line;
      scheduleError();
    }
    if (state.selection) clearSelection();
    highlight();
    editor.checkChangeCloud?.();
    clearTimeout(state.inputTimer);
    state.inputTimer = setTimeout(() => update(true, true), 250);
  });

  // Tab in the code: two spaces, never the tab character, at the cursor or before every selected line; back takes
  // up to two from the start of each line. Each time is one step of undo
  function indent(back) {
    const { value, selectionStart: from, selectionEnd: to, selectionDirection: direction } = source;
    let top = from,
      bottom = from,
      text = '  ',
      start = from + 2,
      end = start;
    if (back || from !== to) {
      top = value.slice(0, from).lastIndexOf('\n') + 1;
      // a selection that ends at the start of a line does not take that line
      bottom = value.indexOf('\n', to > from && value[to - 1] === '\n' ? to - 1 : to);
      if (bottom < 0) bottom = value.length;
      const lines = value.slice(top, bottom).split('\n'),
        changes = lines.map(l => (back ? -Math.min(2, l.match(/^ */)[0].length) : 2));
      if (!changes.some(Boolean)) return;
      // the same point of the text after the change
      const moved = at => {
        let lineStart = top,
          by = 0;
        lines.forEach((l, i) => {
          if (at > lineStart) by += Math.max(changes[i], lineStart - at);
          lineStart += l.length + 1;
        });
        return at + by;
      };
      text = lines.map((l, i) => (back ? l.slice(-changes[i]) : '  ' + l)).join('\n');
      start = moved(from);
      end = moved(to);
    }
    clearTimeout(state.inputTimer);
    record(true);
    source.setRangeText(text, top, bottom);
    source.setSelectionRange(start, end, direction);
    // as typed text, but drawn at once and apart from what is typed before and after
    source.dispatchEvent(new Event('input'));
    clearTimeout(state.inputTimer);
    state.undoTime = -1e9;
    update(undefined, true);
    state.undoTime = -1e9;
  }

  source.addEventListener('select', highlight);
  source.addEventListener('focus', highlight);
  source.addEventListener('blur', highlight);
  // the line with the cursor has no mark of error: it gets it as soon as the cursor leaves. Moving the cursor fires none
  // of the events above, and not every browser tells it with selectionchange
  const cursorMoved = () => {
    if (visibleErrorLine && document.activeElement === source) highlight();
  };
  for (const type of ['keyup', 'pointerup']) source.addEventListener(type, cursorMoved);
  document.addEventListener('selectionchange', cursorMoved);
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
      const w = main.getBoundingClientRect().width,
        p = $('code-panel').getBoundingClientRect().width,
        current = screenMode() === 'both' && w > 0 && p > 0 && !matchMedia('(max-width: 860px)').matches
          ? (p / w) * 100
          : +$('divider').getAttribute('aria-valuenow');
      setCodeWidth(current + d);
    }
  });

  const screenButtons = {
    code: $('screen-code'),
    both: $('screen-both'),
    diagram: $('screen-diagram'),
  };
  const screenMode = () => (main.classList.contains('screen-code-only') ? 'code' : main.classList.contains('screen-diagram-only') ? 'diagram' : 'both');
  const syncDefaultCodeWidth = () => {
    if (screenMode() !== 'both' || matchMedia('(max-width: 860px)').matches || main.style.getPropertyValue('--code-width')) return;
    const w = main.getBoundingClientRect().width,
      p = $('code-panel').getBoundingClientRect().width;
    if (w > 0 && p > 0) $('divider').setAttribute('aria-valuenow', Math.round((p / w) * 100));
  };
  let screenRevision = 0;
  const setScreen = (mode, userChoice = false, fit = true) => {
    const revision = ++screenRevision,
      revealing = state.screenMode === 'code' && mode !== 'code',
      hadFocus = $('code-panel').contains(document.activeElement);
    main.classList.toggle('screen-code-only', mode === 'code');
    main.classList.toggle('screen-diagram-only', mode === 'diagram');
    main.classList.toggle('code-hidden', mode === 'diagram');
    state.screenMode = mode;
    for (const [name, button] of Object.entries(screenButtons)) button.setAttribute('aria-pressed', name === mode);
    if (userChoice)
      try {
        localStorage.setItem('screen-mode-v1', mode);
      } catch {}
    if (hadFocus && mode === 'diagram') screenButtons.diagram.focus();
    syncDefaultCodeWidth();
    if (revealing) editor.prepareVisibleDrawing?.();
    if (fit && mode !== 'code' && state.scene)
      requestAnimationFrame(() => {
        if (revision === screenRevision) animateTo(fitView(), 0);
      });
  };
  const ensureDiagram = (fit = true) => {
    if (screenMode() !== 'code') return;
    setScreen('both', false, false);
    if (fit && state.scene) animateTo(fitView(), 0);
  };
  const toggleCode = on => {
    if (on) setScreen('both', true);
    else setScreen(screenMode() === 'both' ? 'diagram' : 'both', true);
  };
  for (const [mode, button] of Object.entries(screenButtons)) button.onclick = () => setScreen(mode, true);
  const narrow = matchMedia('(max-width: 860px)');
  let savedMode;
  try {
    savedMode = localStorage.getItem('screen-mode-v1');
  } catch {}
  setScreen(['code', 'both', 'diagram'].includes(savedMode) ? savedMode : narrow.matches ? 'diagram' : 'both');
  narrow.addEventListener('change', () => {
    let preference;
    try {
      preference = localStorage.getItem('screen-mode-v1');
    } catch {}
    if (!['code', 'both', 'diagram'].includes(preference)) setScreen(narrow.matches ? 'diagram' : 'both');
    else syncDefaultCodeWidth();
  });
  addEventListener('resize', syncDefaultCodeWidth);
  onLanguage(() => {
    if (visibleErrorLine && lastError) showError();
  });

  Object.assign(editor, {
    highlight,
    scrollToSelection,
    replaceSource,
    update,
    toggleCode,
    setScreen,
    ensureDiagram,
    syncDefaultCodeWidth,
    indent,
  });
})(globalThis.Arc23);
