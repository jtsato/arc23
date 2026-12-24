// Changes made in the diagram, written in the text of the model.
(Arc23 => {
  const { editor, parse } = Arc23;

  const {
    state,
    kindName,
    source,
    animateTo,
    toast,
    selectedIds,
    build,
    levelHash,
    update,
    parentId,
    clearSelection,
    select,
  } = editor;

  const canEdit = () => {
    clearTimeout(state.inputTimer);
    try {
      parse(source.value);
    } catch (e) {
      update(true);
      toast(`Fix line ${e.line} of the code before changing the diagram.`);
      return false;
    }
    state.model = parse(source.value);
    return true;
  };

  const sourceLines = () => source.value.split('\n'),
    writeLines = (lines, join) => {
      source.value = lines.join('\n');
      update(join ?? undefined);
    };

  const cleanText = s => s.replace(/"/g, "'").replace(/\s+/g, ' ').trim(),
    trailingComment = l => {
      const c = (l.match(/^(?:"[^"]*"|(?!\/\/)[^"])*/) || [l])[0];
      return l.slice(c.length);
    };

  const quoted = (...v) => {
    while (v.length && !v[v.length - 1]) v.pop();
    return v.map(x => ` "${x}"`).join('');
  };

  const childrenOf = p => [...state.model.nodes.values()].filter(n => parentId(n.id) === p);

  const freeId = (title, parent, kind) => {
    let base =
        title
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .toLowerCase()
          .replace(/[^a-z0-9]+(.)?/g, (_, c) => (c || '').toUpperCase())
          .replace(/^[^a-zA-Z]+/, '') || kind,
      id = base;
    base = id = base[0].toLowerCase() + base.slice(1);
    for (let i = 2; state.model.nodes.has((parent ? parent + '.' : '') + id); i++) id = base + i;
    return id;
  };

  function addBox(kind, parent = state.level) {
    if (!canEdit()) return;
    if (kind === 'person' || kind === 'external') parent = '';
    if (parent && !state.model.nodes.has(parent)) parent = '';
    const lines = sourceLines(),
      owner = state.model.nodes.get(parent),
      title = kindName(kind),
      id = freeId(title, parent, kind),
      siblings = childrenOf(parent),
      indent = owner ? lines[owner.lineIndex].match(/^\s*/)[0] + '  ' : '',
      newLine = `${indent}${id} = ${kind} "${title}"`;
    if (owner && !owner.opens) {
      const l = lines[owner.lineIndex],
        r = trailingComment(l);
      lines.splice(
        owner.lineIndex,
        1,
        l.slice(0, l.length - r.length).trimEnd() + ' {' + (r ? ' ' + r : ''),
        newLine,
        indent.slice(2) + '}',
      );
    } else {
      const last = siblings.length
        ? Math.max(...siblings.map(n => n.endIndex ?? n.lineIndex))
        : owner
          ? owner.lineIndex
          : state.model.title
            ? lines.findIndex(l => /^\s*(title|t[ií]tulo)\s/i.test(l))
            : -1;
      if (last < 0 && !source.value.trim()) lines.splice(0, lines.length, newLine, '');
      else lines.splice(last + 1, 0, newLine);
    }
    const changes = state.level !== parent;
    if (changes) {
      state.level = parent;
      try {
        history.pushState(null, '', '#' + levelHash(state.level));
      } catch {}
    }
    const path = (parent ? parent + '.' : '') + id;
    if (!changes && state.scene.nodes.length > 1)
      state.keptDirection = { level: state.level, d: state.scene.horizontal ? 'horizontal' : 'vertical' };
    state.selection = null;
    source.value = lines.join('\n');
    update();
    if (state.level !== parent && state.model.nodes.has(parent)) {
      state.level = parent;
      build();
      animateTo(state.scene.bounds, 0);
    }
    state.newBox = path;
    select({ type: 'box', id: path }, true);
    toast(
      changes
        ? 'People and external systems live in the Overview.'
        : 'Name the box. To link it to another, use Connect.',
    );
  }

  function deleteSelection() {
    if (!state.selection || !canEdit()) return;
    const lines = sourceLines(),
      removed = new Set();
    if (state.selection.type === 'arrow') removed.add(state.selection.line - 1);
    else
      for (const id of selectedIds()) {
        const n = state.model.nodes.get(id);
        for (let i = n.lineIndex; i <= (n.endIndex ?? n.lineIndex); i++) removed.add(i);
        for (const r of state.model.rels)
          if ([r.a, r.b].some(v => v === n.id || v.startsWith(n.id + '.'))) removed.add(r.line - 1);
        for (const d of state.model.hints)
          if ([d.x, d.y, ...d.ys].some(v => v === n.id || v.startsWith(n.id + '.'))) removed.add(d.line - 1);
      }
    const message =
      state.selection.type === 'arrow'
        ? 'Connection deleted.'
        : state.selection.type === 'boxes'
          ? `${state.selection.ids.length} boxes deleted, with their contents and connections.`
          : 'Box deleted, with its contents and connections.';
    clearSelection();
    writeLines(lines.filter((_, i) => !removed.has(i)));
    toast(message + ' Ctrl+Z undoes it.');
  }

  const rewriteLine = (i, f) => {
    const L = sourceLines(),
      l = L[i],
      c = trailingComment(l);
    L[i] = l.match(/^\s*/)[0] + f() + (c ? '  ' + c : '');
    writeLines(L, true);
  };

  const writeBox = (n, k, t, d, x) =>
    rewriteLine(n.lineIndex, () => `${n.id.split('.').pop()} = ${k}${quoted(t, d, x) || ' ""'}${n.opens ? ' {' : ''}`);

  const writeLink = (r, a, op, b, l, t) => rewriteLine(r.line - 1, () => `${a} ${op} ${b}${quoted(l, t)}`);

  Object.assign(editor, {
    canEdit,
    sourceLines,
    writeLines,
    cleanText,
    trailingComment,
    quoted,
    freeId,
    addBox,
    deleteSelection,
    writeBox,
    writeLink,
  });
})(globalThis.Arc23);
