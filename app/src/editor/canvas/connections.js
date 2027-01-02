// Connections: creating, changing an end and detailing.
(Arc23 => {
  const { editor, outsideOf, buildView } = Arc23;

  const {
    state,
    source,
    toast,
    smoothly,
    arrowInPanel,
    sceneBox,
    drawOverlay,
    update,
    canEdit,
    sourceLines,
    writeLines,
    trailingComment,
    quoted,
    clearSelection,
    select,
    t,
  } = editor;

  // where a new connection of the Overview goes: after the last one there, or at the end of the text.
  // "last" is the line of that last one, or 0. Returns the index of the first line added
  function addToOverview(lines, last, added) {
    if (last) {
      lines.splice(last, 0, ...added);
      return last;
    }
    while (lines.length && !lines[lines.length - 1].trim()) lines.pop();
    lines.push('', ...added, '');
    return lines.length - added.length - 1;
  }

  const lastLink = scope => Math.max(0, ...state.model.rels.filter(r => r.scope === scope).map(r => r.line));

  // Rewrite in the original scope when both ends can be reached there. Otherwise
  // move the relation to the overview, where full paths cannot be shadowed.
  // Returns the new line of each relation, by its old one
  function rewriteLinks(lines, changes) {
    const moved = new Map(),
      result = new Map();
    for (const { link, a, b } of changes) {
      const x = state.model.shortName(a, link.scope), y = state.model.shortName(b, link.scope),
        old = lines[link.line - 1], comment = trailingComment(old),
        relocate = x == null || y == null,
        text = `${relocate ? '' : old.match(/^\s*/)[0]}${relocate ? a : a === link.a ? link.ra : x} ${link.dash ? '-->' : '->'} ${relocate ? b : b === link.b ? link.rb : y}${quoted(link.label, link.tech)}${comment ? '  ' + comment : ''}`;
      if (relocate) moved.set(link.line, text);
      else lines[link.line - 1] = text;
    }
    const before = line => [...moved.keys()].filter(n => n < line).length,
      last = moved.size && lastLink('');
    for (const n of [...moved.keys()].sort((a, b) => b - a)) lines.splice(n - 1, 1);
    const at = moved.size ? addToOverview(lines, last && last - before(last), [...moved.values()]) : lines.length;
    for (const { link } of changes) if (!moved.has(link.line)) {
      const line = link.line - before(link.line);
      result.set(link.line, line > at ? line + moved.size : line);
    }
    [...moved.keys()].forEach((line, i) => result.set(line, at + i + 1));
    return result;
  }

  // a connection that went to the whole system now goes to an inner box; sentence, protocol and direction stay
  function refineLink(system, inner, links) {
    if (!canEdit()) return;
    const lines = sourceLines(),
      n = state.model.nodes.get(inner),
      linkLines = new Set(links.map(r => r.line)),
      title = state.model.nodes.get(system).title,
      incomplete = links.some(r => !r.label);
    const changes = state.model.rels.filter(r => linkLines.has(r.line)).map(link => ({
      link, a: link.a === state.level ? inner : link.a, b: link.b === state.level ? inner : link.b,
    }));
    const lineNumbers = rewriteLinks(lines, changes);
    clearSelection();
    smoothly(() => writeLines(lines));
    select({ type: 'arrow', line: lineNumbers.get(links[0].line) }, incomplete);
    toast('done', () => t(incomplete ? 'msg.nowConnectedIncomplete' : 'msg.nowConnected', { from: title, to: n.title }));
  }

  // a connection is between systems, and a domain is only where they are
  const isDomain = id => state.model.nodes.get(id)?.kind === 'domain';

  // moves one end of the chosen arrow; the sentence, the protocol and the other end stay
  // why the end cannot go there, with the type of the message, or null
  const endProblem = (end, id) => {
    if (isDomain(id)) return { type: 'warning', text: () => t('msg.noDomainLink') };
    const arrow = arrowInPanel(),
      box = sceneBox(id);
    if (!arrow || !box) return null;
    const other = sceneBox(end === 'a' ? arrow.b : arrow.a);
    const level = state.model.nodes.get(state.level)?.title;
    // the other end is the frame: an arrow of an inner box to it may go to another inner one
    if (!other) return box.ext || arrow.inner ? null : { type: 'info', text: () => t('msg.alreadyInside', { box: box.title, level }) };
    return other.id === id
      ? { type: 'warning', text: () => t('msg.twoBoxes') }
      : // an arrow that is already between two outer boxes may go to another one, if the level still shows it there
        state.level && box.ext && other.ext && !(arrow.outer && outsideOf(state.model, state.level).shows(box.id, other.id))
        ? { type: 'warning', text: () => t(arrow.outer ? 'msg.notShown' : 'msg.stayInside', { level }) }
        : null;
  };

  function moveEnd(end, id) {
    const e = arrowInPanel();
    if (!e || (end === 'a' ? e.a : e.b) === id) return drawOverlay();
    const problem = endProblem(end, id);
    if (problem) {
      drawOverlay();
      editor.renderPanel();
      return toast(problem.type, problem.text);
    }
    if (!canEdit()) return;
    const link = state.model.rels.find(r => r.line === state.selection.line),
      lines = sourceLines(),
      lineNumbers = rewriteLinks(lines, [{ link, a: end === 'a' ? id : link.a, b: end === 'b' ? id : link.b }]),
      line = lineNumbers.get(link.line);
    // the arrow may have another line. Before the text changes, or the old line, which now is something else, would end the
    // selection
    state.selection = { type: 'arrow', line };
    smoothly(() => writeLines(lines));
    editor.renderPanel();
    drawOverlay();
    const title = state.model.nodes.get(id).title;
    toast('done', () => t(end === 'a' ? 'msg.nowStarts' : 'msg.nowPoints', { title }));
  }

  // 1: x is y or is inside it; -1: y is inside x; 0: unrelated
  const nesting = (x, y) => (x === y || x.startsWith(y + '.') ? 1 : y.startsWith(x + '.') ? -1 : 0);

  // the connection from one box to the other that still waits for its sentence, or the one that their arrow on the screen
  // joins, from or to a part of them. An asynchronous one is another connection
  const unfinishedLink = (from, to) => {
    const unfinished = r => !r.dash && !r.label;
    return (
      state.model.rels.find(r => r.a === from && r.b === to && unfinished(r)) ||
      state.scene.edges.filter(e => e.a === from && e.b === to).flatMap(e => e.rels).find(unfinished)
    );
  };

  // whether a connection that could name a part now is one that does not show: inside that end, there is already another one
  // in detail. Nor does one of an element to itself
  const isHidden = (link, from, to) =>
    link.a === link.b ||
    [[from, link.a], [to, link.b]].some(([part, whole]) => {
      if (!part.startsWith(whole + '.')) return false;
      const { allWhole, repeated } = buildView(state.model, whole);
      return allWhole.some(e => repeated.has(e.a + '>' + e.b) && e.rels.includes(link));
    });

  const askSentence = line => {
    select({ type: 'arrow', line }, true);
    toast('tip', () => t('msg.completeSentence'));
  };

  function connect(from, to) {
    if ([from, to].some(isDomain)) {
      state.linkFrom = null;
      editor.drawOverlay();
      return toast('warning', () => t('msg.noDomainLink'));
    }
    state.linkFrom = null;
    editor.setMode('select');
    if (from === to || !canEdit()) return;
    const unfinished = unfinishedLink(from, to);
    if (unfinished) return askSentence(unfinished.line);
    // there was already a less detailed connection between the same blocks: it now names the parts, with its sentence and
    // protocol. Not one that does not show because another names a part: the person does not see it, and it stays as it is
    const existing = state.model.rels.find(r => {
      const p = nesting(from, r.a),
        q = nesting(to, r.b);
      return p && q && ((from !== r.a && p === 1) || (to !== r.b && q === 1)) && !isHidden(r, from, to);
    });
    if (existing) {
      const newFrom = nesting(from, existing.a) === 1 ? from : existing.a,
        newTo = nesting(to, existing.b) === 1 ? to : existing.b,
        lines = sourceLines(),
        titleOf = i => state.model.nodes.get(i).title,
        a = titleOf(existing.a),
        b = titleOf(existing.b),
        lineNumbers = rewriteLinks(lines, [{ link: existing, a: newFrom, b: newTo }]);
      state.selection = null;
      smoothly(() => writeLines(lines));
      select({ type: 'arrow', line: lineNumbers.get(existing.line) }, !existing.label);
      const names = { a, b, c: titleOf(newFrom), d: titleOf(newTo) };
      return toast('done', () => t('msg.nowDetailed', names));
    }
    const pa = from.split('.'),
      pb = to.split('.');
    let i = 0;
    while (i < pa.length - 1 && i < pb.length - 1 && pa[i] === pb[i]) i++;
    // the nearest block that holds both ends, where both names always reach them
    const c = pa.slice(0, i).join('.'),
      owner = state.model.nodes.get(c),
      lines = sourceLines(),
      last = lastLink(c),
      newLine = `${owner ? lines[owner.lineIndex].match(/^\s*/)[0] + '  ' : ''}${state.model.shortName(from, c)} -> ${state.model.shortName(to, c)}`;
    let at;
    if (!owner) at = addToOverview(lines, last, [newLine]);
    else if (last) {
      at = last;
      lines.splice(at, 0, newLine);
    } else {
      at = owner.endIndex;
      lines.splice(at, 0, '', newLine);
      at++;
    }
    state.selection = null;
    editor.replaceSource(lines.join('\n'));
    update();
    askSentence(at + 1);
  }

  Object.assign(editor, { refineLink, endProblem, moveEnd, connect });
})(globalThis.Arc23);
