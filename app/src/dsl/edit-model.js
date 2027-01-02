// Changes to the text of a model: moving, copying and pasting boxes.
(Arc23 => {
  const { parse, isPerson, findName, shortestName, takesDomain, domainOf, modernDomain, leaveDomains, joinDomain, addDomainLines, removeDomain, withFirmNames } = Arc23;

  const indentOf = l => l.match(/^\s*/)[0],
    // the line up to its comment, and the comment
    splitComment = l => {
      const code = (l.match(/^(?:"[^"]*"|(?!\/\/)[^"])*/) || [l])[0];
      return [code, l.slice(code.length)];
    },
    openBrace = l => {
      const [code, comment] = splitComment(l);
      return code.trimEnd() + ' {' + (comment ? ' ' + comment : '');
    },
    // where what comes first inside a box goes: after its own line, or after its metadata
    insideStart = n => n.metadataBlock?.end ?? n.lineIndex;

  // gives a block to a box that has none, with these lines inside. What was after the box in its line stays after the {,
  // with the same spaces, so that removeEmptyBlock can give the line back as it was
  function addBlock(lines, n, inside) {
    const [code, comment] = splitComment(lines[n.lineIndex]),
      box = code.trimEnd();
    lines.splice(n.lineIndex, 1, box + ' {' + code.slice(box.length) + comment, ...inside, indentOf(code) + '}');
  }

  // takes the { } of a box away when only blank lines are left between them
  function removeEmptyBlock(src, id) {
    const n = parse(src).nodes.get(id),
      lines = src.split('\n');
    if (!n?.opens || lines[n.endIndex].trim() !== '}' || lines.slice(n.lineIndex + 1, n.endIndex).some(l => l.trim())) return src;
    const [code, comment] = splitComment(lines[n.lineIndex]);
    lines.splice(n.lineIndex, n.endIndex - n.lineIndex + 1, code.replace(/\s*\{(\s*)$/, '$1') + comment);
    return lines.join('\n');
  }

  // ---------- metadata of a box. The values are a list; the text takes them as written
  const metadataText = (key, values) => `${key}: ${values.map(v => `"${v}"`).join(', ')}`;

  // writes a new line, and the block and the braces of the box when they are not there yet. The parser checks the key
  function addMetadata(src, id, key, values) {
    src = modernDomain(src, id);
    const n = parse(src).nodes.get(id),
      lines = src.split('\n'),
      block = n.metadataBlock,
      indent = indentOf(lines[n.lineIndex]),
      line = indent + '    ' + metadataText(key, values);
    if (block) lines.splice(block.end, 0, line);
    else {
      const added = [indent + '  metadata {', line, indent + '  }'];
      if (n.opens) lines.splice(n.lineIndex + 1, 0, ...added);
      else lines.splice(n.lineIndex, 1, openBrace(lines[n.lineIndex]), ...added, indent + '}');
    }
    return lines.join('\n');
  }

  // new values for a key that is there. Without values the key goes, and with the last key, the block; comments stay
  function setMetadata(src, id, key, values) {
    const { metadataBlock: block } = parse(src).nodes.get(id),
      lines = src.split('\n'),
      at = block?.lines.get(key);
    if (at === undefined) return src;
    const comment = splitComment(lines[at])[1];
    if (values.length) lines[at] = indentOf(lines[at]) + metadataText(key, values) + (comment ? '  ' + comment : '');
    else if (block.lines.size > 1) lines.splice(at, 1);
    else {
      const comments = lines.slice(block.start, block.end + 1).flatMap((l, i) => {
        const [code, note] = splitComment(l),
          ofBlock = i === 0 || i === block.end - block.start;
        return note && (ofBlock || !code.trim()) ? [indentOf(l) + note] : [];
      });
      lines.splice(block.start, block.end - block.start + 1, ...comments);
    }
    return lines.join('\n');
  }

  function renameMetadata(src, id, key, to) {
    const at = parse(src).nodes.get(id).metadataBlock?.lines.get(key),
      lines = src.split('\n');
    if (at !== undefined) lines[at] = lines[at].replace(/^(\s*)\w+/, (_, indent) => indent + to);
    return lines.join('\n');
  }

  // Changes places with the key before (by = -1) or after (by = 1). Whole lines move: the key takes the comment at the end of
  // its line and the ones right above it. What is between the two keys, a blank line or a comment on its own, stays there
  function moveMetadata(src, id, key, by) {
    const lines = src.split('\n'),
      // the parser does not read a comment before the end of a line of Windows
      own = [...(parse(src.replace(/\r\n/g, '\n')).nodes.get(id).metadataBlock?.lines ?? [])],
      at = own.findIndex(([name]) => name === key),
      pair = [own[at], own[at + by]];
    if (at < 0 || !pair[1]) return src;
    const [first, second] = pair
      .map(([, end]) => {
        let start = end;
        while (lines[start - 1].trim().startsWith('//')) start--;
        return { start, end: end + 1 };
      })
      .sort((a, b) => a.start - b.start);
    return [
      ...lines.slice(0, first.start),
      ...lines.slice(second.start, second.end),
      ...lines.slice(first.end, second.start),
      ...lines.slice(first.start, first.end),
      ...lines.slice(second.end),
    ].join('\n');
  }

  // new values for a key, there or not
  const putMetadata = (src, id, key, values) =>
    (parse(src).nodes.get(id).metadataBlock?.lines.has(key) ? setMetadata : addMetadata)(src, id, key, values);

  // The same change in each of these boxes, or in only one. Each finds its lines in the text that the one before left, as a
  // box may be inside another. With an error in one of them, no text comes back
  const inEach = change => (src, ids, ...rest) => [ids].flat().reduce((text, id) => change(text, id, ...rest), src);

  // ---------- how deep a box may go: a system, a container and a component (decision 5). A component takes no new box
  // inside. The parser reads deeper ones, of older models, and what they already have stays
  const DEEPEST = 3,
    depthOf = id => (id ? id.split('.').length : 0),
    takesBoxes = to => depthOf(to) < DEEPEST,
    // where a box that goes to a level is declared: the systems of a domain are at the top
    blockAt = (model, to) => (model.nodes.get(to)?.kind === 'domain' ? '' : to),
    // of a box and of all inside it
    deepestIn = (nodes, id) => Math.max(...[...nodes.keys()].filter(i => i === id || i.startsWith(id + '.')).map(depthOf));

  // whether moving the box there puts it, or something inside it, in a component. A move that makes it less deep may leave
  // it there, but never as a new box of a component
  function movesTooDeep(model, id, to) {
    to = blockAt(model, to);
    const now = deepestIn(model.nodes, id),
      then = now - depthOf(id) + depthOf(to) + 1;
    return !takesBoxes(to) || (then > DEEPEST && then >= now);
  }

  // the same for the boxes of a copied text. People, external systems and domains always go to the top, as pasteBoxes says
  function pastesTooDeep(model, clip, to) {
    const { nodes, memberOf } = parse(clip.replace(/\r\n?/g, '\n'));
    return [...nodes.values()].some(
      n => !n.id.includes('.') && !memberOf.has(n.id) && depthOf(pasteTarget(model, n, to)) + deepestIn(nodes, n.id) > DEEPEST,
    );
  }

  // and for a copy of each box beside it
  const duplicatesTooDeep = (model, ids) =>
    topBoxes(model, ids).some(
      n => depthOf(pasteTarget(model, n, parentOf(n.id))) + deepestIn(model.nodes, n.id) - depthOf(n.id) + 1 > DEEPEST,
    );

  // another type for a box: its texts, its comment and what is inside stay as they were written. What is not a system
  // any more leaves its domain
  function setKind(src, id, kind) {
    if (!takesDomain(kind)) src = leaveDomains(src, [id]);
    const lines = src.split('\n'),
      at = parse(src).nodes.get(id).lineIndex;
    lines[at] = lines[at].replace(/^(\s*\w+\s*=\s*)[^\s"]+/, (_, name) => name + kind);
    return lines.join('\n');
  }

  // Moves a box into another, into a domain or, with "to" empty, to the Overview. Says the new path,
  // how many connections reach it and how many position hints were dropped. The kind does not change.
  function moveBox(src, id, to) {
    src = withFirmNames(src);
    const all = parse(src),
      had = all.hints.length,
      domain = all.nodes.get(to)?.kind === 'domain' ? to : '',
      moved = (src, id, links) => ({ src, id, links, hints: Math.max(0, had - parse(src).hints.length) });
    if (domain) {
      const n = all.nodes.get(id);
      if (n && !takesDomain(n.kind))
        throw { line: n.lineIndex + 1, m: 'only systems go in a domain', key: 'error.onlySystems' };
      const top = moveInto(src, id, '');
      return moved(joinDomain(top.src, [top.id], domain), top.id, top.links);
    }
    // out of its domain it is in the Overview, or on the way to another box
    // (the line of a domain of before may also name what is not a system)
    if (id !== to && all.domains.some(d => d.refs.includes(id))) src = leaveDomains(src, [id]);
    const { id: newId, links, src: text } = moveInto(src, id, to);
    return moved(text, newId, links);
  }

  function moveInto(src, id, to) {
    const model = parse(src),
      n = model.nodes.get(id),
      parentId = i => (i.includes('.') ? i.slice(0, i.lastIndexOf('.')) : ''),
      fail = (key, m, values) => {
        throw { line: n ? n.lineIndex + 1 : 1, m, key, values };
      },
      inside = i => i === id || i.startsWith(id + '.');
    const undefinedName = name => {
      const block = parentId(name) || model.title || 'Overview';
      fail('error.undefined', `"${name}" is not defined. Declare the element as name = type "Title", or use the name of the element, not its title, with the same capitals and, if needed, its path, like store.api. Block: "${block}"`, { name, block });
    };
    if (!n) undefinedName(id);
    if (to && !model.nodes.has(to)) undefinedName(to);
    if (inside(to)) fail('error.insideItself', 'an element cannot go inside itself');
    if (to && isPerson(n.kind)) fail('error.peopleOverview', 'people always stay in the Overview');
    const links = model.rels.filter(r => inside(r.a) !== inside(r.b)).length;
    if (parentId(id) === to) return { src, id, links, hints: 0 };
    const baseName = id.split('.').pop(),
      target = model.nodes.get(to);
    // One more candidate than the number of existing name segments guarantees a fresh segment.
    // A fresh segment cannot introduce any name shadowing, so further candidates cannot fix it.
    const segmentCount = new Set([...model.nodes.keys()].flatMap(i => i.split('.'))).size;
    let conflict;
    for (let k = 1; k <= segmentCount + 1; k++) {
      const name = baseName + (k > 1 ? k : ''),
        newId = (to ? to + '.' : '') + name;
      if (model.nodes.has(newId)) continue;
      const renamed = i => (inside(i) ? newId + i.slice(id.length) : i),
        ids = new Set([...model.nodes.keys()].map(renamed)),
        lines = src.split('\n'),
        endLine = n.endIndex ?? n.lineIndex,
        drop = new Set(),
        relocated = [];
      let unreachable = false;
      const refTo = (oldRef, target, scope) => {
        if (findName(ids, oldRef, scope) === target) return oldRef;
        const ref = shortestName(ids, target, scope);
        if (ref !== null) return ref;
        unreachable = true;
        const head = target.split('.')[0], shadow = findName(ids, head, scope);
        conflict = { target: head, shadow: shadow || head };
        return oldRef;
      };
      for (const x of model.rels) {
        const scope = renamed(x.scope), a = renamed(x.a), b = renamed(x.b),
          moveLine = !inside(x.scope) && (shortestName(ids, a, scope) === null || shortestName(ids, b, scope) === null),
          newScope = moveLine ? '' : scope,
          line = lines[x.line - 1].replace(
            /^(\s*)[\w.]+(\s*(?:-->|->)\s*)[\w.]+/,
            (_, e, out) => (moveLine ? '' : e) + refTo(x.ra, a, newScope) + out + refTo(x.rb, b, newScope),
          );
        if (moveLine) {
          drop.add(x.line - 1);
          relocated.push(line);
        } else lines[x.line - 1] = line;
      }
      // a hint about the box in its old place no longer applies
      const kept = [];
      for (const d of model.hints) {
        const all = [d.x, d.y, ...d.ys];
        if (
          inside(d.scope)
            ? all.every(inside)
            : !all.some(inside) && !all.some(i => to === i || (to.startsWith(i + '.') && d.scope === to))
        ) {
          kept.push(d);
          lines[d.line - 1] = lines[d.line - 1].replace(
            /^(\s*)([\w.]+)(\s+\S+\s+)([\w.]+(?:\s*,\s*[\w.]+)*)/,
            (_, e, x, out, l) => {
              const v = [d.y, ...d.ys];
              return (
                e +
                refTo(x, renamed(d.x), renamed(d.scope)) +
                out +
                l
                  .split(/\s*,\s*/)
                  .slice(0, v.length)
                  .map((q, i) => refTo(q, renamed(v[i]), renamed(d.scope)))
                  .join(', ')
              );
            },
          );
        } else drop.add(d.line - 1);
      }
      if (unreachable) continue;
      lines[n.lineIndex] = lines[n.lineIndex].replace(/^(\s*)\w+/, '$1' + name);
      const indent = l => l.match(/^\s*/)[0],
        oldIndent = indent(lines[n.lineIndex]),
        newIndent = target ? indent(lines[target.lineIndex]) + '  ' : '',
        block = lines
          .slice(n.lineIndex, endLine + 1)
          .filter((_, i) => !drop.has(n.lineIndex + i))
          .map(l => (l.trim() ? newIndent + (l.startsWith(oldIndent) ? l.slice(oldIndent.length) : l.trimStart()) : l));
      // goes after the last box of the new owner
      const siblings = [...model.nodes.values()].filter(q => parentId(q.id) === to && q.id !== id && q.kind !== 'domain'),
        last = siblings.sort((a, b) => (a.endIndex ?? a.lineIndex) - (b.endIndex ?? b.lineIndex)).pop();
      let at = last
          ? (last.endIndex ?? last.lineIndex)
          : target
            ? insideStart(target)
            : lines.findIndex(l => /^\s*title\s+"/i.test(l)),
        opens = target && !target.opens;
      if (!target && last && (last.endIndex !== undefined || block.length > 1)) block.unshift('');
      if (opens) {
        const l = lines[target.lineIndex];
        lines[target.lineIndex] = openBrace(l);
        block.push(indent(l) + '}');
      }
      const out = [];
      if (at < 0) out.push(...block);
      lines.forEach((l, i) => {
        const outer = (i >= n.lineIndex && i <= endLine) || drop.has(i);
        if (
          !outer &&
          !(!l.trim() && out.length && !out[out.length - 1].trim() && (i === endLine + 1 || drop.has(i - 1)))
        )
          out.push(l);
        if (i === at) out.push(...block);
      });
      if (relocated.length) out.push(...relocated);
      // check: the same boxes, connections and hints, only with the new path
      const text = out.join('\n');
      let result;
      try {
        result = parse(text);
      } catch {
        continue;
      }
      const signature = (a, f) => a.map(f).sort().join('|');
      if (
        signature([...result.nodes.values()], q => [q.id, q.kind, q.title, q.description, q.ownTech] + '') ===
          signature([...model.nodes.values()], q => [renamed(q.id), q.kind, q.title, q.description, q.ownTech] + '') &&
        signature(result.rels, q => [q.a, q.b, q.dash, q.label, q.tech] + '') ===
          signature(model.rels, q => [renamed(q.a), renamed(q.b), q.dash, q.label, q.tech] + '') &&
        signature(result.hints, q => [q.x, q.side, q.y, q.ys, q.own, q.scope] + '') ===
          signature(kept, q => [renamed(q.x), q.side, renamed(q.y), q.ys.map(renamed), q.own, renamed(q.scope)] + '')
      )
        return { src: text, id: newId, links, hints: model.hints.length - kept.length };
    }
    if (conflict)
      fail('error.moveNameConflict', `could not move this element: "${conflict.target}" is hidden by "${conflict.shadow}". Rename one of these elements and try again`, conflict);
    fail('error.moveChangesLinks', 'could not move this element without changing its connections. Move it in the code');
  }

  // ---------- copying and pasting boxes, as text of the model itself
  const parentOf = i => (i.includes('.') ? i.slice(0, i.lastIndexOf('.')) : '');

  // the shortest reference that reaches target from scope; the old one stays if it still works
  function shortestRef(ids, oldRef, target, scope, operation = 'paste') {
    if (findName(ids, oldRef, scope) === target) return oldRef;
    const ref = shortestName(ids, target, scope);
    if (ref !== null) return ref;
    const head = target.split('.')[0], shadow = findName(ids, head, scope) || head;
    if (operation === 'copy') throw new Error('copyBoxes: unreachable reference invariant');
    return target;
  }

  const rewriteLink = (l, ids, r, a, b, scope, operation = 'paste') =>
    l.replace(
      /^(\s*)[\w.]+(\s*(?:-->|->)\s*)[\w.]+/,
      (_, e, o) => e + shortestRef(ids, r.ra, a, scope, operation) + o + shortestRef(ids, r.rb, b, scope, operation),
    );

  const rewriteHint = (l, ids, d, renamed, scope, operation = 'paste') =>
    l.replace(/^(\s*)([\w.]+)(\s+\S+\s+)([\w.]+(?:\s*,\s*[\w.]+)*)/, (_, e, x, o, q) => {
      const v = [d.y, ...d.ys];
      return (
        e +
        shortestRef(ids, x, renamed(d.x), scope, operation) +
        o +
        q
          .split(/\s*,\s*/)
          .slice(0, v.length)
          .map((c, i) => shortestRef(ids, c, renamed(v[i]), scope, operation))
          .join(', ')
      );
    });

  // text blocks of the top boxes of source, with their new names; links and hints that point outside are dropped
  function extractBlocks(source, src, tops, names, renamed, ids, operation = 'paste', defer = line => line) {
    const lines = src.split('\n'),
      drop = new Set();
    for (const r of source.rels) {
      const a = renamed(r.a),
        b = renamed(r.b),
        scope = renamed(r.scope);
      if (!scope) continue;
      if (a && b) lines[r.line - 1] = defer(rewriteLink(lines[r.line - 1], ids, r, a, b, scope, operation));
      else drop.add(r.line - 1);
    }
    for (const d of source.hints) {
      const scope = renamed(d.scope);
      if (!scope) continue;
      if ([d.x, d.y, ...d.ys].every(renamed))
        lines[d.line - 1] = defer(rewriteHint(lines[d.line - 1], ids, d, renamed, scope, operation));
      else drop.add(d.line - 1);
    }
    for (const [id, name] of names) {
      const n = source.nodes.get(id);
      lines[n.lineIndex] = lines[n.lineIndex].replace(/^(\s*)\w+/, '$1' + name);
    }
    return tops.map(n => {
      const indent = indentOf(lines[n.lineIndex]);
      const o = [];
      for (let i = n.lineIndex; i <= (n.endIndex ?? n.lineIndex); i++) {
        if (drop.has(i)) continue;
        const l = lines[i].startsWith(indent) ? lines[i].slice(indent.length) : lines[i].trimStart(),
          v = o.length && !o[o.length - 1].trim();
        if (v && (!l.trim() || l.trim()[0] === '}')) o.pop();
        o.push(l);
      }
      return o;
    });
  }

  const uniqueName = (b, taken) => {
    let n = b;
    for (let i = 2; taken(n); i++) n = b + i;
    return n;
  };

  // the chosen boxes in the order of the text, without the ones that go inside another
  const topBoxes = (model, ids) =>
    ids
      .map(i => model.nodes.get(i))
      .filter(Boolean)
      .filter((n, _, l) => !l.some(q => n.id.startsWith(q.id + '.')))
      .sort((a, b) => a.lineIndex - b.lineIndex);

  // The block of a domain with other names, as lines. Without the positions that name what "renamed" does not know, and with the
  // ones of its level that the text has outside it
  function domainLines(src, id, name, renamed) {
    src = modernDomain(src, id);
    const model = parse(src),
      d = model.nodes.get(id),
      lines = src.split('\n'),
      hint = h => {
        const ids = [h.x, h.y, ...h.ys].map(renamed);
        return ids.every(Boolean)
          ? [lines[h.line - 1].trim().replace(/^[\w.]+(\s+\S+\s+)[\w.]+(?:\s*,\s*[\w.]+)*/, (_, side) => ids[0] + side + ids.slice(1).join(', '))]
          : [];
      },
      own = model.hints.filter(h => h.scope === id),
      inside = new Map(own.map(h => [h.line - 1, h])),
      block = [];
    for (let i = d.lineIndex; i <= (d.endIndex ?? d.lineIndex); i++) {
      const l = lines[i];
      if (i === d.endIndex)
        block.push(...own.filter(h => h.line - 1 < d.lineIndex || h.line - 1 > d.endIndex).flatMap(h => hint(h).map(l => '  ' + l)));
      if (i === d.lineIndex) block.push(l.replace(/^\s*\w+/, name));
      else if (i === d.systemsIndex) {
        const [code, comment] = splitComment(l),
          names = d.ids.map(renamed).filter(Boolean);
        if (names.length) block.push(code.replace(/:.*$/, ': ' + names.join(', ')) + (comment && '  ' + comment));
      } else if (inside.has(i)) block.push(...hint(inside.get(i)).map(h => indentOf(l) + h));
      else block.push(l);
    }
    return block;
  }

  // text of the chosen boxes, with their contents and the connections between them. A domain takes its systems with it
  function copyBoxes(src, ids) {
    const model = parse(src),
      domains = model.domains.filter(d => ids.includes(d.id));
    ids = [...new Set([...ids.filter(id => model.nodes.get(id)?.kind !== 'domain'), ...domains.flatMap(d => d.ids)])];
    const tops = topBoxes(model, ids),
      names = new Map(),
      used = new Set();
    for (const n of tops) {
      const v = uniqueName(n.id.split('.').pop(), x => used.has(x));
      used.add(v);
      names.set(n.id, v);
    }
    const owner = i => tops.find(n => i === n.id || i.startsWith(n.id + '.')),
      renamed = i => {
        const n = owner(i);
        return n ? names.get(n.id) + i.slice(n.id.length) : null;
      },
      reserved = new Set([...model.nodes.keys()].filter(owner).flatMap(i => i.split('.'))),
      adjusted = new Set();
    let newIds;
    for (;;) {
      newIds = new Set([...model.nodes.keys()].map(renamed).filter(Boolean));
      const references = [
        ...model.rels.filter(r => renamed(r.a) && renamed(r.b)).flatMap(r => [[r.a, renamed(r.scope) || ''], [r.b, renamed(r.scope) || '']]),
        ...model.hints.filter(d => renamed(d.scope) && [d.x, d.y, ...d.ys].every(renamed)).flatMap(d => [d.x, d.y, ...d.ys].map(i => [i, renamed(d.scope)])),
      ];
      const missing = references.find(([i, scope]) => shortestName(newIds, renamed(i), scope) === null);
      if (!missing) break;
      const [id, scope] = missing, n = owner(id);
      if (adjusted.has(n.id)) shortestRef(newIds, id, renamed(id), scope, 'copy');
      const name = uniqueName(n.id.split('.').pop(), x => reserved.has(x) || [...names.values()].includes(x));
      names.set(n.id, name);
      reserved.add(name);
      adjusted.add(n.id);
    }
    const lines = src.split('\n');
    const outer = model.rels
      .filter(r => !renamed(r.scope) && renamed(r.a) && renamed(r.b))
      .map(r => rewriteLink(lines[r.line - 1], newIds, r, renamed(r.a), renamed(r.b), '', 'copy').trim());
    return [
      ...extractBlocks(model, src, tops, names, renamed, newIds, 'copy').flat(),
      ...domains.flatMap(d => ['', ...domainLines(src, d.id, uniqueName(d.id, x => newIds.has(x)), renamed)]),
      ...(outer.length ? ['', ...outer] : []),
      '',
    ].join('\n');
  }

  const pasteTarget = (model, n, to) => (isPerson(n.kind) || n.kind === 'external' || !model.nodes.has(to) ? '' : blockAt(model, to));

  // Puts the boxes of a copied text inside "to", which may be a domain; returns {src, ids}. People, external systems and the
  // domains, with their systems, always go to the top. A domain of the text that came is a new one, but one written in the form
  // of before, where the title was its name, goes on in the one with the same title.
  // owners, when given, has one place for each box, in the order of the text; "to" is then where their connections go
  function pasteBoxes(src, clip, to, owners) {
    clip = clip.replace(/\r\n?/g, '\n');
    const domain = parse(src).nodes.get(to)?.kind === 'domain' ? to : '',
      came = parse(clip),
      bare = came.domains.reduce((text, { id }) => removeDomain(text, id), clip);
    if (!came.domains.length || [...came.nodes.values()].some(n => n.kind !== 'domain')) {
      const names = new Map(),
        members = new Set(came.memberOf.keys()),
        put = putBoxes(src, bare, domain ? '' : to, owners, members, names),
        kinds = parse(put.src).nodes,
        loose = [...names].filter(([id]) => !members.has(id)).map(([, id]) => id),
        ids = [...loose];
      let text = put.src;
      if (domain) text = joinDomain(text, loose.filter(id => takesDomain(kinds.get(id).kind)), domain);
      for (const d of came.domains) {
        const { nodes, domains } = parse(text),
          same = d.isOld && domains.find(o => o.title === d.title),
          name = same ? same.id : uniqueName(d.id, x => nodes.has(x));
        text = same ? joinDomain(text, d.ids.map(id => names.get(id)), name) : addDomainLines(text, domainLines(clip, d.id, name, id => names.get(id)));
        ids.push(name);
      }
      return { src: text, ids };
    }
    // only domains, with no system
    const ids = [];
    for (const d of came.domains) {
      const { nodes } = parse(src);
      ids.push(uniqueName(d.id, x => nodes.has(x)));
      src = addDomainLines(src, domainLines(clip, d.id, ids.at(-1), () => null));
    }
    return { src, ids };
  }

  // The boxes of a text with no domain, where "atTop" has the ones that do not go inside another. Fills "moved" with the new
  // path of each
  function putBoxes(src, clip, to, owners, atTop, moved) {
    const pasted = parse(clip.replace(/\r\n?/g, '\n')),
      model = parse(src),
      fail = (key, m) => {
        throw { line: 1, m, key };
      },
      tops = [...pasted.nodes.values()].filter(n => !parentOf(n.id));
    if (!tops.length) fail('error.nothingToPaste', 'there are no elements to paste');
    const targetOf = n => atTop.has(n.id) ? '' : pasteTarget(model, n, owners ? owners[tops.indexOf(n)] : to),
      names = new Map(),
      used = new Set(model.nodes.keys()),
      join = (to, x) => (to ? to + '.' : '') + x;
    for (const n of tops) {
      const target = targetOf(n),
        shadowsReference = x => {
          const base = join(target, x),
            ids = new Set([...used, ...[...pasted.nodes.keys()].filter(i => i === n.id || i.startsWith(n.id + '.')).map(i => base + i.slice(n.id.length))]);
          return model.rels.some(r => [r.a, r.b].some(id => shortestName(ids, id, r.scope) === null)) ||
            model.hints.some(d => [d.x, d.y, ...d.ys].some(id => shortestName(ids, id, d.scope) === null));
        },
        hiddenFromTopLink = x => !target && model.nodes.has(to) &&
          pasted.rels.some(r => !r.scope && (r.a === n.id || r.a.startsWith(n.id + '.') || r.b === n.id || r.b.startsWith(n.id + '.'))) &&
          !!findName(used, x, to),
        v = uniqueName(n.id, x => used.has(join(target, x)) || shadowsReference(x) || hiddenFromTopLink(x));
      for (const id of pasted.nodes.keys())
        if (id === n.id || id.startsWith(n.id + '.')) used.add(join(target, v) + id.slice(n.id.length));
      names.set(n.id, v);
    }
    const renamed = i => {
        const parts = i && i.split('.'), n = parts && pasted.nodes.get(parts[0]);
        if (!n) return null;
        return join(targetOf(n), parts.map((part, index) => names.get(parts.slice(0, index + 1).join('.')) || part).join('.'));
      },
      scope = model.nodes.has(to) ? to : '',
      initialNames = new Map(names),
      adjusted = new Set(),
      reserved = new Set([...model.nodes.keys(), ...pasted.nodes.keys()].flatMap(i => i.split('.')));
    let ids;
    for (;;) {
      ids = new Set([...model.nodes.keys(), ...[...pasted.nodes.keys()].map(renamed)]);
      const references = [
        ...pasted.rels.flatMap(r => [[r.a, r.scope ? renamed(r.scope) : scope], [r.b, r.scope ? renamed(r.scope) : scope]]),
        ...pasted.hints.flatMap(d => [d.x, d.y, ...d.ys].map(id => [id, renamed(d.scope)])),
      ];
      const missing = references.find(([id, from]) => shortestName(ids, renamed(id), from) === null);
      if (!missing) break;
      const [original, from] = missing, top = pasted.nodes.get(original.split('.')[0]);
      if (adjusted.has(top.id)) {
        const previous = join(targetOf(top), names.get(top.id));
        names.set(top.id, initialNames.get(top.id));
        const restored = join(targetOf(top), names.get(top.id)),
          restoredScope = from === previous || from.startsWith(previous + '.') ? restored + from.slice(previous.length) : from;
        ids = new Set([...model.nodes.keys(), ...[...pasted.nodes.keys()].map(renamed)]);
        const head = renamed(original).split('.')[0], shadow = findName(ids, head, restoredScope),
          hidden = [...pasted.nodes.keys()].find(id => parentOf(id) && renamed(id) === shadow);
        if (!hidden) shortestRef(ids, original, renamed(original), restoredScope);
        const base = hidden.split('.').pop(), name = uniqueName(base, x => reserved.has(x));
        names.set(hidden, name);
        reserved.add(name);
        adjusted.delete(top.id);
        continue;
      }
      const name = uniqueName(top.id, x => reserved.has(x) || [...names.values()].includes(x));
      names.set(top.id, name);
      reserved.add(name);
      adjusted.add(top.id);
    }
    const lines = src.split('\n'),
      pastedLines = clip.replace(/\r\n?/g, '\n').split('\n'),
      same = i => i;
    // a short name that already existed may have become ambiguous
    for (const indent of model.rels)
      lines[indent.line - 1] = rewriteLink(lines[indent.line - 1], ids, indent, indent.a, indent.b, indent.scope);
    for (const to of model.hints) lines[to.line - 1] = rewriteHint(lines[to.line - 1], ids, to, same, to.scope);
    const deferred = [], marker = uniqueName('arc23Deferred', x => src.includes(x) || clip.includes(x)),
      defer = line => {
        const token = marker + deferred.length + 'End';
        deferred.push([token, line.trimStart()]);
        return indentOf(line) + '// ' + token;
      },
      topLinks = pasted.rels.filter(indent => !renamed(indent.scope)),
      linkLines = topLinks.map(indent =>
        rewriteLink(pastedLines[indent.line - 1], ids, indent, renamed(indent.a), renamed(indent.b), scope).trim(),
      ),
      blocks = extractBlocks(pasted, pastedLines.join('\n'), tops, names, renamed, ids, 'paste', defer);
    let text = lines.join('\n');
    for (const to of new Set(tops.map(targetOf))) {
      const current = parse(text),
        out = text.split('\n'),
        owner = current.nodes.get(to),
        indent = owner ? indentOf(out[owner.lineIndex]) + '  ' : '',
        mine = blocks
          .filter((_, i) => targetOf(tops[i]) === to)
          .flat()
          .map(l => (l.trim() ? indent + l : l)),
        siblings = [...current.nodes.values()].filter(n => parentOf(n.id) === to && n.kind !== 'domain').map(n => n.endIndex ?? n.lineIndex);
      if (owner && !owner.opens) {
        const l = out[owner.lineIndex];
        out.splice(owner.lineIndex, 1, openBrace(l), ...mine, indentOf(l) + '}');
      } else {
        const u = siblings.length
          ? Math.max(...siblings)
          : owner
            ? insideStart(owner)
            : out.findIndex(l => /^\s*title\s+"/i.test(l));
        if (u < 0 && !text.trim()) out.splice(0, out.length, ...mine, '');
        else out.splice(u + 1, 0, ...mine);
      }
      text = out.join('\n');
    }
    for (const [token, line] of deferred) text = text.replace('// ' + token, () => line);
    if (linkLines.length) {
      const current = parse(text),
        out = text.split('\n'),
        owner = current.nodes.get(scope),
        indent = owner ? indentOf(out[owner.lineIndex]) + '  ' : '',
        existing = current.rels.filter(x => x.scope === scope).map(x => x.line),
        block = linkLines.map(l => indent + l);
      if (existing.length) out.splice(Math.max(...existing), 0, ...block);
      else if (owner) out.splice(owner.endIndex, 0, '', ...block);
      else {
        while (out.length && !out[out.length - 1].trim()) out.pop();
        out.push('', ...block, '');
      }
      text = out.join('\n');
    }
    // check: nothing that was there changed, and everything that came is there
    const result = parse(text),
      signature = l => l.sort().join('|'),
      c = (n, i) => [i, n.kind, n.title, n.description, n.ownTech] + '',
      e = (indent, f) => [f(indent.a), f(indent.b), indent.dash, indent.label, indent.tech] + '';
    if (
      signature([...result.nodes.values()].map(n => c(n, n.id))) !==
        signature([
          ...[...model.nodes.values()].map(n => c(n, n.id)),
          ...[...pasted.nodes.values()].map(n => c(n, renamed(n.id))),
        ]) ||
      signature(result.rels.map(indent => e(indent, same))) !==
        signature([...model.rels.map(indent => e(indent, same)), ...pasted.rels.map(indent => e(indent, renamed))]) ||
      result.hints.length !== model.hints.length + pasted.hints.filter(to => renamed(to.scope)).length
    )
      fail('error.pasteHere', 'could not paste these elements here');
    for (const n of tops) moved.set(n.id, renamed(n.id));
    return { src: text };
  }

  // a copy of each box beside it, with the same owner and in the same domain, and the connections between them; returns
  // {src, ids}
  function duplicateBoxes(src, ids) {
    const model = parse(src),
      tops = topBoxes(model, ids),
      owners = tops.map(n => parentOf(n.id)),
      inside = [...new Set(owners.filter(Boolean))],
      copied = pasteBoxes(src, copyBoxes(src, ids), inside.length === 1 ? inside[0] : '', owners);
    for (const d of model.domains)
      copied.src = joinDomain(copied.src, copied.ids.filter((_, i) => d.ids.includes(tops[i].id)), d.id);
    return copied;
  }

  Object.assign(Arc23, { takesBoxes, movesTooDeep, pastesTooDeep, duplicatesTooDeep, setKind, moveBox, copyBoxes, pasteBoxes, duplicateBoxes, addBlock, removeEmptyBlock, addMetadata: inEach(addMetadata), setMetadata: inEach(setMetadata), putMetadata: inEach(putMetadata), renameMetadata: inEach(renameMetadata), moveMetadata: inEach(moveMetadata) });
})(typeof module === 'object' ? require('../namespace.js') : (globalThis.Arc23 ??= {}));
