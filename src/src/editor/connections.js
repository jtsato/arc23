// Connections: creating, changing an end and detailing.
(Arc23 => {
  const { editor } = Arc23;

  const {
    state,
    source,
    toast,
    smoothly,
    selectedArrow,
    drawOverlay,
    update,
    canEdit,
    sourceLines,
    writeLines,
    trailingComment,
    quoted,
    clearSelection,
    select,
  } = editor;

  // a connection that went to the whole system now goes to an inner box; sentence, protocol and direction stay
  function refineLink(system, inner, links) {
    if (!canEdit()) return;
    const lines = sourceLines(),
      n = state.model.nodes.get(inner),
      linkLines = new Set(links.map(r => r.line)),
      title = state.model.nodes.get(system).title,
      incomplete = links.some(r => !r.label);
    for (const r of state.model.rels)
      if (linkLines.has(r.line)) {
        const l = lines[r.line - 1],
          c = trailingComment(l),
          x = state.model.shortName(inner, r.scope);
        lines[r.line - 1] =
          `${l.match(/^\s*/)[0]}${r.a === state.level ? x : r.ra} ${r.dash ? '-->' : '->'} ${r.b === state.level ? x : r.rb}${quoted(r.label, r.tech)}${c ? '  ' + c : ''}`;
      }
    clearSelection();
    smoothly(() => writeLines(lines));
    select({ type: 'arrow', line: links[0].line }, incomplete);
    toast(
      `“${title}” is now connected to “${n.title}”.${incomplete ? ' Complete the sentence.' : ''} Ctrl+Z undoes it.`,
    );
  }

  // moves one end of the chosen arrow; the sentence, the protocol and the other end stay
  const endProblem = (end, id) => {
    const arrow = selectedArrow(),
      box = state.scene.nodes.find(n => n.id === id);
    if (!arrow || !box) return '';
    const other = state.scene.nodes.find(q => q.id === (end === 'a' ? arrow.b : arrow.a));
    if (!other) return box.ext ? '' : `“${box.title}” is already inside “${state.model.nodes.get(state.level).title}”.`;
    return other.id === id
      ? 'An arrow needs two different boxes.'
      : state.level && box.ext && other.ext
        ? `One end must stay inside “${state.model.nodes.get(state.level).title}”.`
        : '';
  };

  function moveEnd(end, id) {
    const e = selectedArrow();
    if (!e || (end === 'a' ? e.a : e.b) === id) return drawOverlay();
    const problem = endProblem(end, id);
    if (problem) {
      drawOverlay();
      editor.renderPanel();
      return toast(problem);
    }
    if (!canEdit()) return;
    const link = state.model.rels.find(r => r.line === state.selection.line),
      lines = sourceLines(),
      l = lines[link.line - 1],
      c = trailingComment(l),
      x = state.model.shortName(id, link.scope);
    lines[link.line - 1] =
      `${l.match(/^\s*/)[0]}${end === 'a' ? x : link.ra} ${link.dash ? '-->' : '->'} ${end === 'b' ? x : link.rb}${quoted(link.label, link.tech)}${c ? '  ' + c : ''}`;
    smoothly(() => writeLines(lines));
    if (!state.selection) state.selection = { type: 'arrow', line: link.line };
    editor.renderPanel();
    drawOverlay();
    toast(
      `The arrow now ${end === 'a' ? 'starts at' : 'points to'} “${state.model.nodes.get(id).title}”. Ctrl+Z undoes it.`,
    );
  }

  // 1: x is y or is inside it; -1: y is inside x; 0: unrelated
  const nesting = (x, y) => (x === y || x.startsWith(y + '.') ? 1 : y.startsWith(x + '.') ? -1 : 0);

  function connect(from, to) {
    state.linkFrom = null;
    editor.setMode('select');
    if (from === to || !canEdit()) return;
    // there was already a less detailed connection between the same blocks: it now names the parts, with its sentence and protocol
    const existing = state.model.rels.find(r => {
      const p = nesting(from, r.a),
        q = nesting(to, r.b);
      return p && q && ((from !== r.a && p === 1) || (to !== r.b && q === 1));
    });
    if (existing) {
      const newFrom = nesting(from, existing.a) === 1 ? from : existing.a,
        newTo = nesting(to, existing.b) === 1 ? to : existing.b,
        lines = sourceLines(),
        l = lines[existing.line - 1],
        c = trailingComment(l),
        titleOf = i => `“${state.model.nodes.get(i).title}”`,
        before = `${titleOf(existing.a)} → ${titleOf(existing.b)}`;
      lines[existing.line - 1] =
        `${l.match(/^\s*/)[0]}${state.model.shortName(newFrom, existing.scope)} ${existing.dash ? '-->' : '->'} ${state.model.shortName(newTo, existing.scope)}${quoted(existing.label, existing.tech)}${c ? '  ' + c : ''}`;
      state.selection = null;
      smoothly(() => writeLines(lines));
      select({ type: 'arrow', line: existing.line }, !existing.label);
      return toast(
        `The connection ${before} is now ${titleOf(newFrom)} → ${titleOf(newTo)}. Ctrl+Z undoes it.`,
        false,
        7000,
      );
    }
    const pa = from.split('.'),
      pb = to.split('.');
    let i = 0;
    while (i < pa.length - 1 && i < pb.length - 1 && pa[i] === pb[i]) i++;
    const c = pa.slice(0, i).join('.'),
      x = c ? c.length + 1 : 0,
      owner = state.model.nodes.get(c),
      lines = sourceLines(),
      links = state.model.rels.filter(r => r.scope === c),
      newLine = (owner ? lines[owner.lineIndex].match(/^\s*/)[0] + '  ' : '') + `${from.slice(x)} -> ${to.slice(x)}`;
    let at;
    if (links.length) {
      at = Math.max(...links.map(r => r.line));
      lines.splice(at, 0, newLine);
    } else if (owner) {
      at = owner.endIndex;
      lines.splice(at, 0, '', newLine);
      at++;
    } else {
      while (lines.length && !lines[lines.length - 1].trim()) lines.pop();
      at = lines.length + 1;
      lines.push('', newLine, '');
    }
    state.selection = null;
    source.value = lines.join('\n');
    update();
    select({ type: 'arrow', line: at + 1 }, true);
    toast('Complete the sentence that links the two boxes.');
  }

  Object.assign(editor, { refineLink, endProblem, moveEnd, connect });
})(globalThis.Arc23);
