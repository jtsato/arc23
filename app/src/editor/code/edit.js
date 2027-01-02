// Changes made in the diagram, written in the text of the model.
(Arc23 => {
  const { editor, parse, isPerson, findName, shortestName, takesBoxes, nameFrom, takesDomain, domainOf, leaveDomains, joinDomain, removeDomain, describeDomain, withNamedDomains, mapDomains } = Arc23;

  const {
    state,
    kindName,
    source,
    animateTo,
    toast,
    selectedIds,
    build,
    update,
    parentId,
    clearSelection,
    select,
    t,
  } = editor;

  const canEdit = () => {
    if (editor.settleDrawing()) return true;
    // with only the diagram on the screen, the code opens where the error is
    update(true);
    const line = state.errorLine;
    toast('warning', () => t('msg.fixLine', { line }));
    return false;
  };

  // A domain in the form of before has no name in the code: when a position starts to name it, it passes to the form of now
  const naming = text => {
    if (!/^\s*domain\s*"/im.test(text)) return text;
    try {
      return withNamedDomains(text);
    } catch {
      return text;
    }
  };

  const putText = written => {
    const text = naming(written);
    return editor.replaceSource ? editor.replaceSource(text) : (source.value = text);
  };

  const sourceLines = () => source.value.split('\n'),
    writeLines = (lines, join) => {
      putText(lines.join('\n'));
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

  const childrenOf = p => [...state.model.nodes.values()].filter(n => n.kind !== 'domain' && parentId(n.id) === p);

  const isDomain = id => state.model.nodes.get(id)?.kind === 'domain';

  // the name a title gives to a box, with a number when it is taken or refused. "own" is the box that is being named
  const freeId = (title, parent, kind, { own = null, refused = () => false } = {}) => {
    const base = nameFrom(title, kind);
    for (let i = 1; ; i++) {
      const id = base + (i > 1 ? i : ''),
        path = (parent ? parent + '.' : '') + id;
      if (path === own || (!state.model.nodes.has(path) && !refused(id, path))) return id;
    }
  };

  // passes each name written in a connection or a position by "f", with the box it reaches and its block, and writes what it returns
  function mapReferences(lines, f) {
    const { rels, hints, nodes } = state.model;
    for (const r of rels)
      lines[r.line - 1] = lines[r.line - 1].replace(/^(\s*)([\w.]+)(\s*(?:-->|->)\s*)([\w.]+)/,
        (_, indent, a, op, b) => indent + f(a, r.a, r.scope) + op + f(b, r.b, r.scope));
    for (const h of hints)
      lines[h.line - 1] = lines[h.line - 1].replace(/^(\s*)([\w.]+)(\s+(?:above|below|right-of|left-of)\s+)([\w.]+(?:\s*,\s*[\w.]+)*)/i,
        (_, indent, x, side, refs) =>
          indent + f(x, h.x, h.scope) + side + refs.replace(/[\w.]+/g, raw => f(raw, findName(nodes, raw, h.scope), h.scope)));
  }

  // whether a new box with this path would take a name that today reaches another box
  function capturesReference(path) {
    const ids = new Set([...state.model.nodes.keys(), path]);
    let captures = false;
    mapReferences(sourceLines(), (raw, id, scope) => {
      if (findName(ids, raw, scope) !== id) captures = true;
      return raw;
    });
    return captures;
  }

  function addBox(kind, parent = state.level) {
    if (!canEdit()) return;
    // in a domain: the system is declared outside it, as any other, and its name goes to the list
    const domain = isDomain(parent) && parent;
    if (domain) {
      if (!takesDomain(kind)) return toast('warning', () => t('msg.onlySystems'));
      parent = '';
    }
    if (isPerson(kind) || kind === 'external') parent = '';
    if (parent && !state.model.nodes.has(parent)) parent = '';
    if (!takesBoxes(parent)) return toast('warning', () => t('msg.componentInside'));
    const lines = sourceLines(),
      owner = state.model.nodes.get(parent),
      title = kindName(kind),
      id = freeId(title, parent, kind, { refused: (_, path) => capturesReference(path) }),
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
          ? (owner.metadataBlock?.end ?? owner.lineIndex)
          : state.model.title
            ? lines.findIndex(l => /^\s*title\s+"/i.test(l))
            : -1;
      if (last < 0 && !source.value.trim()) lines.splice(0, lines.length, newLine, '');
      else lines.splice(last + 1, 0, newLine);
    }
    const level = domain || parent,
      changes = state.level !== level;
    if (changes) {
      state.level = level;
      try {
        editor.writeAddress(state.level, true);
      } catch {}
    }
    const path = (parent ? parent + '.' : '') + id;
    // the frame of an empty level counts as a box: see boxes(), in selection.js
    if (!changes && state.scene.nodes.length + (state.scene.vacant ? 1 : 0) > 1)
      state.keptDirection = { level: state.level, d: state.scene.horizontal ? 'horizontal' : 'vertical' };
    state.selection = null;
    const text = lines.join('\n');
    putText(domain ? joinDomain(text, [id], domain) : text);
    update();
    if (state.level !== level && state.model.nodes.has(level)) {
      state.level = level;
      build();
      animateTo(state.scene.bounds, 0);
    }
    state.newBox = path;
    select({ type: 'box', id: path }, true);
    toast('tip', () => t(changes ? 'msg.inOverview' : 'msg.nameBox'));
  }

  function deleteSelection() {
    if (!state.selection || !canEdit()) return;
    const lines = sourceLines(),
      removed = new Set();
    if (state.selection.type === 'arrow') removed.add(state.selection.line - 1);
    else
      for (const id of selectedIds()) {
        const n = state.model.nodes.get(id);
        if (n.kind === 'domain') continue;
        for (let i = n.lineIndex; i <= (n.endIndex ?? n.lineIndex); i++) removed.add(i);
        for (const r of state.model.rels)
          if ([r.a, r.b].some(v => v === n.id || v.startsWith(n.id + '.'))) removed.add(r.line - 1);
        for (const d of state.model.hints)
          if ([d.x, d.y, ...d.ys].some(v => v === n.id || v.startsWith(n.id + '.'))) removed.add(d.line - 1);
      }
    // an arrow that joins connections loses only the one in the panel
    const others = state.selection.type === 'arrow' ? (editor.selectedArrow()?.rels.length ?? 1) - 1 : 0,
      message =
        state.selection.type === 'arrow'
          ? others
            ? 'msg.connectionDeletedOthers'
            : 'msg.connectionDeleted'
          : state.selection.type === 'boxes'
            ? 'msg.boxesDeleted'
            : isDomain(state.selection.id)
              ? 'msg.domainDeleted'
              : 'msg.boxDeleted',
      n = others || selectedIds().length,
      gone = state.selection.type === 'arrow' ? [] : selectedIds(),
      domains = gone.filter(isDomain);
    if (gone.length) mapDomains(lines, state.model, id => (gone.includes(id) ? null : id));
    clearSelection();
    let text = lines.filter((l, i) => l !== null && !removed.has(i)).join('\n');
    // of a domain, only what it is: its systems stay. One of them may be gone with the last of its systems
    for (const id of domains) if (parse(text).nodes.has(id)) text = removeDomain(text, id);
    writeLines(text.split('\n'));
    toast('done', () => t(message, { n }));
  }

  const changedLine = (l, f) => {
    const c = trailingComment(l);
    return l.match(/^\s*/)[0] + f() + (c ? '  ' + c : '');
  };

  const rewriteLine = (i, f) => {
    const L = sourceLines();
    L[i] = changedLine(L[i], f);
    writeLines(L, true);
  };

  // Renaming can shadow references anywhere in the model, even references that
  // do not point at the renamed box. Prepares the entire edit before writing it:
  // the new lines, or null when some reference would reach its box by no name.
  function renamedBoxLines(n, name) {
    const old = n.id, parent = parentId(old), next = (parent ? parent + '.' : '') + name,
      moved = id => id === old ? next : id.startsWith(old + '.') ? next + id.slice(old.length) : id,
      ids = new Set([...state.model.nodes.keys()].map(moved)),
      lines = sourceLines();
    let hidden = false;
    lines[n.lineIndex] = lines[n.lineIndex].replace(/^(\s*)\w+/, '$1' + name);
    mapReferences(lines, (raw, id, scope) => {
      const target = moved(id), level = moved(scope);
      if (findName(ids, raw, level) === target) return raw;
      const ref = shortestName(ids, target, level);
      if (ref === null) hidden = true;
      return ref ?? raw;
    });
    mapDomains(lines, state.model, moved);
    return hidden ? null : lines;
  }

  // The box that left its domain because of its type, and the text before it. The arrow keys go through the types of the list
  // one by one: when the next one may be in a domain, the box goes back to it
  let left = null;

  function writeBox(n, k, t, d, x) {
    if (n.kind === 'domain') return writeLines(describeDomain(source.value, n.id, t, d).split('\n'), true);
    const write = () => `${n.id.split('.').pop()} = ${k}${quoted(t, d, x) || ' ""'}${n.opens ? ' {' : ''}`,
      returns = left?.text === source.value && left.id === n.id,
      leaves = !takesDomain(k) && domainOf(state.model, n.id);
    if (!leaves && !returns) return rewriteLine(n.lineIndex, write);
    const before = returns ? left.before : source.value,
      text = takesDomain(k) ? before : leaveDomains(before, [n.id]),
      lines = text.split('\n'),
      at = parse(text).nodes.get(n.id).lineIndex;
    lines[at] = changedLine(lines[at], write);
    // out of the open domain, the screen goes along with the box, and comes back with it
    const from = leaves && state.level === leaves.id ? state.level : '';
    if (from || (returns && takesDomain(k) && left.from)) {
      state.level = from ? '' : left.from;
      try {
        editor.writeAddress(state.level);
      } catch {}
    }
    writeLines(lines, true);
    if (leaves) toast('tip', () => editor.t('msg.leftDomain', { title: n.title, domain: leaves.title }));
    left = takesDomain(k) ? null : { id: n.id, before, from: from || (returns ? left.from : ''), text: source.value };
  }

  const writeLink = (r, a, op, b, l, t) => rewriteLine(r.line - 1, () => `${a} ${op} ${b}${quoted(l, t)}`);

  Object.assign(editor, {
    canEdit,
    sourceLines,
    writeLines,
    putText,
    cleanText,
    trailingComment,
    quoted,
    freeId,
    addBox,
    deleteSelection,
    renamedBoxLines,
    writeBox,
    writeLink,
  });
})(globalThis.Arc23);
