// The code panel: colors, line of the selection and the update of the diagram.
(Arc23 => {
  const { editor, escapeXml, parse, formatCode, samePlace, levelOf } = Arc23;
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
    refit,
    build,
    saveRecent,
    clearSelection,
    t,
    coreText,
    onLanguage,
    toast,
    readSaved,
    save,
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
    const layout = (oldText === formatted.from && text === formatted.to) || (oldText === formatted.to && text === formatted.from);
    if (mode === 'start') start = end = 0;
    else if (layout) {
      start = samePlace(oldText, text, startAt);
      end = samePlace(oldText, text, endAt);
    }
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

  // The error of the text has two sides. read is what the parser says of the text as it is now; shown is what the person
  // was told, with the line that has the mark and how that line was when it was last known to be wrong. Only readText and
  // what it calls write them, so the mark and the message never come from different errors
  let read = {},
    shown = null,
    // when the pause after the last key ends, and the timer of it
    due = 0,
    errorTimer,
    // the line of the cursor in the last drawing of the colored copy, or 0 with the focus somewhere else
    paintedCursor = 0;

  const lineText = (text, n) => text.split('\n')[n - 1];
  const cursorLine = () => (document.activeElement === source ? lineAt(lineStarts(source.value), source.selectionStart) + 1 : 0);
  // a line that changed since then may be right already: it has no mark until the parser says so
  const markedLine = () => (shown && lineText(source.value, shown.line) === shown.text ? shown.line : 0);

  function highlight() {
    paintedCursor = cursorLine();
    const marked = markedLine(),
      errorAt = marked === paintedCursor ? 0 : marked;
    const current = new Set(
      state.selection?.type === 'arrow'
        ? [state.selection.line]
          : selectedIds().map(i => state.model?.nodes.get(i)?.lineIndex + 1),
    );
    $('highlight').innerHTML = source.value
      .split('\n')
      .map(
        (l, i) =>
          `<div${i + 1 === errorAt ? ' class="error"' : current.has(i + 1) ? ' class="current"' : ''}>` +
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

  // written again in another language
  const showError = () => {
    // a message that is a question, as Did you mean x.api?, does not take the period of the sentence
    const message = t('status.error', { line: shown.error.line, message: coreText(shown.error) }).replace(/\?\.$/, '?');
    if ($('status').textContent !== message) $('status').textContent = message;
  };

  const hideError = () => {
    if (!shown) return;
    shown = null;
    $('status').className = '';
    $('status').textContent = '';
  };

  // the only place where the mark and the message change to another error
  const announce = () => {
    const { error, text } = read;
    shown = { error, line: error.line, text: lineText(text, error.line) };
    $('status').className = 'error';
    showError();
    if (screenMode() === 'diagram') setScreen('both');
    highlight();
  };

  // Reads the text as it is now, and gives its model, or null with an error in it. Only a new text starts the pause again
  const readText = () => {
    const text = source.value;
    if (read.drawing !== state.currentId) {
      hideError();
      read = {};
    }
    if (read.text !== text) {
      let model = null,
        error = null;
      try {
        model = parse(text);
      } catch (e) {
        if (!e.line) throw e;
        error = e;
      }
      if (!error) hideError();
      else if (shown) {
        // a missing } is always said of the last line; any other mark goes along with its line
        const missing = 'error.missingBrace';
        shown.line =
          error.key === missing && shown.error.key === missing
            ? error.line
            : lineAt(lineStarts(text), mapOffset(read.text, text, lineStarts(read.text)[shown.line - 1])) + 1;
        // still wrong
        if (error.line === shown.line) shown.text = lineText(text, shown.line);
      }
      read = { text, model, error, drawing: state.currentId };
      due = Date.now() + 500;
    }
    state.errorLine = read.error ? read.error.line : 0;
    if (read.model) state.validText = text;
    clearTimeout(errorTimer);
    if (read.error) errorTimer = setTimeout(announce, Math.max(0, due - Date.now()));
    return read.model;
  };

  // The drawing waits for the person to stop typing. Whoever uses it before that brings it up to date first, with
  // settleDrawing, and only drawing ends the wait: nothing else may cancel it, or what was typed would not be drawn.
  // So a selection or a gesture never coexists with a pending drawing: typing ends them, and a press settles it first
  let pending = 0;
  const isPending = () => !!pending;
  // false with an error in the text: the drawing is then still the last valid one
  const settleDrawing = () => {
    if (pending) update(true);
    return !state.errorLine;
  };

  // What the text says and the drawing does not do, each by its name, once: when it is new. A connection of an element to
  // itself is the same one in another line, with another text or, when its element is gone from the code, of another one.
  // news() gives what the last update found, for the message of an action to say it too: in the lines of now, and only what
  // is still there
  let told = [],
    news = null;
  const SAME = [
    (a, b) => a.key === b.key && (a.of ? a.of === b.of && a.says === b.says : JSON.stringify(a.values) === JSON.stringify(b.values)),
    (a, b) => !!a.of && a.of === b.of,
    (a, b, nodes) => !!a.of && !!b.of && a.says === b.says && !nodes.has(a.of),
  ];
  function tellNotices({ notices, nodes }) {
    const left = new Set(told),
      now = new Map();
    for (const isSame of SAME)
      for (const notice of notices) {
        const found = !now.has(notice) && [...left].find(({ was }) => isSame(was, notice, nodes));
        if (!found) continue;
        now.set(notice, found);
        // the ones of a domain are told by their name, and two lines may say the same
        if (notice.of) left.delete(found);
      }
    for (const entry of told) entry.notice = null;
    for (const [notice, entry] of now) entry.notice ??= notice;
    const fresh = notices.filter(n => !now.has(n)).map(notice => ({ notice }));
    told = [...new Set([...now.values(), ...fresh])];
    for (const entry of told) entry.was = entry.notice;
    editor.refreshNotice();
    if (!fresh.length) return;
    news = () => {
      const groups = new Map();
      for (const { notice } of fresh) {
        if (!notice) continue;
        const group = notice.key + (notice.values.domain ?? '');
        groups.set(group, [...(groups.get(group) ?? []), notice]);
      }
      return [...groups.values()]
        .map(same => {
          const titles = [...new Set(same.map(({ values }) => `“${values.title}”`))];
          return t(same[0].key, { ...same[0].values, title: titles, lines: same.map(n => n.line), n: same[0].of ? same.length : titles.length });
        })
        .join(' ');
    };
    news.isLive = true;
    toast('warning', news);
  }
  // the message of an action, with what its change gave notice of. write gets that text, or nothing
  const withNews = write => {
    const found = news;
    return Object.assign(() => write(found?.()), { isLive: !!found });
  };
  // another drawing was told nothing yet
  const forgetNotices = () => (told = []);

  // viewFor(), with the new drawing ready, gives the view for it, in the place of the one that fits it
  function update(join, viewFor) {
    clearTimeout(pending);
    pending = 0;
    editor.endGesture?.();
    stopAnimation();
    const m = readText();
    saveRecent();
    if (join !== false) record(join);
    if (m) {
      const before = state.model;
      state.model = m;
      // the box where a connection was starting is gone
      if (state.linkFrom && !m.nodes.has(state.linkFrom)) {
        state.linkFrom = null;
        editor.hideToast();
      }
      const levelBefore = state.level;
      while (state.level && !canOpen(state.model.nodes.get(state.level)))
        // the block that had it or, out of every one, the domain that it was in, if it is still there
        state.level = levelOf(before, state.level);
      // the open box is gone: goes up, and the address follows
      if (state.level !== levelBefore)
        try {
          editor.writeAddress(state.level);
        } catch {}
      if (
        selectedIds().some(i => !state.model.nodes.has(i)) ||
        (state.selection?.type === 'arrow' && !state.model.rels.some(r => r.line === state.selection.line))
      )
        clearSelection();
      const v = state.view,
        P = state.scene?.level === state.level && new Map(editor.boxes().map(n => [n.id, n]));
      build();
      // an empty level is no box of the screen with the first box inside: what was on it ends
      if (!state.scene.self) {
        if (state.linkFrom === state.level) state.linkFrom = null;
        if (selectedIds().includes(state.level)) clearSelection();
      }
      // editing a field without moving anything keeps the screen still; if the boxes were rearranged, the drawing is centered again
      const same =
        state.selection &&
        join === true &&
        P &&
        P.size === editor.boxes().length &&
        editor.boxes().every(n => {
          const p = P.get(n.id);
          return p && ['x', 'y', 'w', 'h'].every(k => Math.abs((p[k] ?? 0) - (n[k] ?? 0)) < 1);
        });
      animateTo(viewFor ? viewFor() : same ? v : fitView(), 0);
    } else clearSelection();
    highlight();
    news = null;
    if (m) tellNotices(m);
    editor.checkChangeCloud?.();
  }

  source.addEventListener('input', () => {
    editor.endGesture?.();
    readText();
    if (state.selection) clearSelection();
    highlight();
    editor.checkChangeCloud?.();
    clearTimeout(pending);
    pending = setTimeout(() => update(true), 250);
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
    record(true);
    const { scrollTop } = source;
    source.setRangeText(text, top, bottom);
    source.setSelectionRange(start, end, direction);
    // Firefox scrolls to the end of a new selection, a moment later: with all the text selected, to the end of the text
    source.scrollTop = scrollTop;
    requestAnimationFrame(() => {
      source.scrollTop = scrollTop;
      syncScroll();
    });
    // as typed text, but drawn at once and apart from what is typed before and after
    source.dispatchEvent(new Event('input'));
    state.undoTime = -1e9;
    update();
    state.undoTime = -1e9;
  }

  // the last formatting: to undo or redo it keeps the caret on its line too
  let formatted = {};

  // Lays out the whole text, as one step of undo. The drawing is the same, so it stays where it is
  function format() {
    // a field of the panel commits what was typed when it loses the focus, as before a press on the drawing: a new box
    // takes its name then, and the formatting would end the selection first. A button of the panel keeps the focus
    if ($('panel').contains(document.activeElement) && document.activeElement.matches('input, select, textarea'))
      document.activeElement.blur();
    if (!settleDrawing()) return toast('warning', () => t('msg.notFormatted', { line: state.errorLine }));
    const { value, selectionStart, selectionEnd, selectionDirection, scrollTop } = source,
      text = formatCode(value);
    if (text === value) return;
    formatted = { from: value, to: text };
    record(true);
    const start = samePlace(value, text, selectionStart),
      end = samePlace(value, text, selectionEnd),
      // where the line of the caret is in the panel, to leave it there; null with the code hidden
      lineTop = (content, at) => (source.offsetParent ? $('highlight').children[lineAt(lineStarts(content), at)].offsetTop : null),
      row = lineTop(value, selectionStart),
      view = state.view;
    source.value = text;
    source.setSelectionRange(start, end, selectionDirection);
    source.dispatchEvent(new Event('input'));
    state.undoTime = -1e9;
    update();
    state.undoTime = -1e9;
    animateTo(view, 0);
    const keep = row === null ? scrollTop : scrollTop + lineTop(text, start) - row;
    source.scrollTop = keep;
    syncScroll();
    // Firefox scrolls to a new selection a moment later
    requestAnimationFrame(() => {
      source.scrollTop = keep;
      syncScroll();
    });
  }

  $('format').onclick = format;
  // a click keeps the focus where it was, in the code or in the drawing; format takes it from the panel
  $('format').addEventListener('mousedown', e => e.preventDefault());

  source.addEventListener('select', highlight);
  source.addEventListener('focus', highlight);
  source.addEventListener('blur', highlight);
  // the line with the cursor has no mark of error: it gets it as soon as the cursor leaves. Moving the cursor fires none
  // of the events above, and not every browser tells it with selectionchange
  const cursorMoved = () => {
    if (shown && cursorLine() !== paintedCursor) highlight();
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
    save('codeWidth', p);
  };

  const savedWidth = +readSaved('codeWidth');
  if (savedWidth) setCodeWidth(savedWidth);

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
    if (userChoice) save('screenMode', mode);
    if (hadFocus && mode === 'diagram') screenButtons.diagram.focus();
    syncDefaultCodeWidth();
    if (revealing) editor.prepareVisibleDrawing?.();
    if (fit && mode !== 'code' && state.scene)
      requestAnimationFrame(() => {
        if (revision === screenRevision) refit();
      });
  };
  const ensureDiagram = (fit = true) => {
    if (screenMode() !== 'code') return;
    setScreen('both', false, false);
    if (fit && state.scene) refit();
  };
  const toggleCode = on => {
    if (on) setScreen('both', true);
    else setScreen(screenMode() === 'both' ? 'diagram' : 'both', true);
  };
  for (const [mode, button] of Object.entries(screenButtons)) button.onclick = () => setScreen(mode, true);
  // the one that the person chose or, with none, the drawing only, at any width. Opening the page saves nothing
  setScreen(['code', 'both', 'diagram'].find(mode => mode === readSaved('screenMode')) || 'diagram');
  addEventListener('resize', syncDefaultCodeWidth);
  onLanguage(() => {
    if (shown) showError();
  });

  Object.assign(editor, {
    highlight,
    scrollToSelection,
    replaceSource,
    readText,
    news: () => news,
    withNews,
    forgetNotices,
    update,
    isPending,
    settleDrawing,
    toggleCode,
    setScreen,
    ensureDiagram,
    syncDefaultCodeWidth,
    indent,
    format,
  });
})(globalThis.Arc23);
