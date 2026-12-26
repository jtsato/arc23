// Changes to the text of a model: moving, copying and pasting boxes.
(Arc23 => {
  const { parse } = Arc23;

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

  // ---------- the free properties of a box, in its metadata block. The values are a list; the text takes them as written
  const metadataText = (key, values) => `${key}: ${values.map(v => `"${v}"`).join(', ')}`;

  // writes a new line, and the block and the braces of the box when they are not there yet. The parser checks the key
  function addMetadata(src, id, key, values) {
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

  // how many connections reach it and how many position hints were dropped. The kind does not change.
  function moveBox(src, id, to) {
    const model = parse(src),
      n = model.nodes.get(id),
      parentId = i => (i.includes('.') ? i.slice(0, i.lastIndexOf('.')) : ''),
      fail = (key, m, values) => {
        throw { line: n ? n.lineIndex + 1 : 1, m, key, values };
      },
      inside = i => i === id || i.startsWith(id + '.');
    if (!n) fail('error.undefined', `"${id}" is not defined. Declare the box as name = type "Title", or use the name of the box, not its title, with the same capitals and, if needed, its path, like store.api`, { name: id });
    if (to && !model.nodes.has(to)) fail('error.undefined', `"${to}" is not defined. Declare the box as name = type "Title", or use the name of the box, not its title, with the same capitals and, if needed, its path, like store.api`, { name: to });
    if (inside(to)) fail('error.insideItself', 'a box cannot go inside itself');
    if (to && n.kind === 'person') fail('error.peopleOverview', 'people always stay in the Overview');
    const links = model.rels.filter(r => inside(r.a) !== inside(r.b)).length;
    if (parentId(id) === to) return { src, id, links, hints: 0 };
    const baseName = id.split('.').pop(),
      target = model.nodes.get(to);
    for (let k = 1; k < 50; k++) {
      const name = baseName + (k > 1 ? k : ''),
        newId = (to ? to + '.' : '') + name;
      if (model.nodes.has(newId)) continue;
      const renamed = i => (inside(i) ? newId + i.slice(id.length) : i),
        ids = new Set([...model.nodes.keys()].map(renamed)),
        lines = src.split('\n'),
        endLine = n.endIndex ?? n.lineIndex,
        drop = new Set();
      // what a reference reaches in the new model, climbing one level at a time
      const reach = (refTo, scope) => {
        for (let s = scope; ; s = parentId(s)) {
          const f = (s ? s + '.' : '') + refTo;
          if (ids.has(f)) return f;
          if (!s) return null;
        }
      };
      const refTo = (oldRef, target, scope) => {
        if (reach(oldRef, scope) === target) return oldRef;
        const p = target.split('.');
        for (let i = p.length - 1; i >= 0; i--) {
          const c = p.slice(i).join('.');
          if (reach(c, scope) === target) return c;
        }
        return target;
      };
      for (const x of model.rels)
        lines[x.line - 1] = lines[x.line - 1].replace(
          /^(\s*)[\w.]+(\s*(?:-->|->)\s*)[\w.]+/,
          (_, e, out) =>
            e + refTo(x.ra, renamed(x.a), renamed(x.scope)) + out + refTo(x.rb, renamed(x.b), renamed(x.scope)),
        );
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
      lines[n.lineIndex] = lines[n.lineIndex].replace(/^(\s*)\w+/, '$1' + name);
      const indent = l => l.match(/^\s*/)[0],
        oldIndent = indent(lines[n.lineIndex]),
        newIndent = target ? indent(lines[target.lineIndex]) + '  ' : '',
        block = lines
          .slice(n.lineIndex, endLine + 1)
          .filter((_, i) => !drop.has(n.lineIndex + i))
          .map(l => (l.trim() ? newIndent + (l.startsWith(oldIndent) ? l.slice(oldIndent.length) : l.trimStart()) : l));
      // goes after the last box of the new owner
      const siblings = [...model.nodes.values()].filter(q => parentId(q.id) === to && q.id !== id),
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
    fail('error.moveChangesLinks', 'could not move this box without changing its connections. Move it in the code');
  }

  // ---------- copying and pasting boxes, as text of the model itself
  const parentOf = i => (i.includes('.') ? i.slice(0, i.lastIndexOf('.')) : '');

  // the shortest reference that reaches target from scope; the old one stays if it still works
  function shortestRef(ids, oldRef, target, scope) {
    const reach = c => {
      for (let s = scope; ; s = parentOf(s)) {
        const f = (s ? s + '.' : '') + c;
        if (ids.has(f)) return f;
        if (!s) break;
      }
      const l = [...ids].filter(k => k.endsWith('.' + c));
      return l.length === 1 ? l[0] : null;
    };
    if (reach(oldRef) === target) return oldRef;
    const p = target.split('.');
    for (let i = p.length - 1; i >= 0; i--) {
      const c = p.slice(i).join('.');
      if (reach(c) === target) return c;
    }
    return target;
  }

  const rewriteLink = (l, ids, r, a, b, scope) =>
    l.replace(
      /^(\s*)[\w.]+(\s*(?:-->|->)\s*)[\w.]+/,
      (_, e, o) => e + shortestRef(ids, r.ra, a, scope) + o + shortestRef(ids, r.rb, b, scope),
    );

  const rewriteHint = (l, ids, d, renamed, scope) =>
    l.replace(/^(\s*)([\w.]+)(\s+\S+\s+)([\w.]+(?:\s*,\s*[\w.]+)*)/, (_, e, x, o, q) => {
      const v = [d.y, ...d.ys];
      return (
        e +
        shortestRef(ids, x, renamed(d.x), scope) +
        o +
        q
          .split(/\s*,\s*/)
          .slice(0, v.length)
          .map((c, i) => shortestRef(ids, c, renamed(v[i]), scope))
          .join(', ')
      );
    });

  // text blocks of the top boxes of source, with their new names; links and hints that point outside are dropped
  function extractBlocks(source, src, tops, names, renamed, ids) {
    const lines = src.split('\n'),
      drop = new Set();
    for (const r of source.rels) {
      const a = renamed(r.a),
        b = renamed(r.b),
        scope = renamed(r.scope);
      if (!scope) continue;
      if (a && b) lines[r.line - 1] = rewriteLink(lines[r.line - 1], ids, r, a, b, scope);
      else drop.add(r.line - 1);
    }
    for (const d of source.hints) {
      const scope = renamed(d.scope);
      if (!scope) continue;
      if ([d.x, d.y, ...d.ys].every(renamed))
        lines[d.line - 1] = rewriteHint(lines[d.line - 1], ids, d, renamed, scope);
      else drop.add(d.line - 1);
    }
    return tops.map(n => {
      const indent = indentOf(lines[n.lineIndex]);
      lines[n.lineIndex] = lines[n.lineIndex].replace(/^(\s*)\w+/, '$1' + names.get(n.id));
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

  // text of the chosen boxes, with their contents and the connections between them
  function copyBoxes(src, ids) {
    const model = parse(src),
      tops = ids
        .map(i => model.nodes.get(i))
        .filter(Boolean)
        .filter((n, _, l) => !l.some(q => n.id.startsWith(q.id + '.')))
        .sort((a, b) => a.lineIndex - b.lineIndex),
      names = new Map(),
      used = new Set();
    for (const n of tops) {
      const v = uniqueName(n.id.split('.').pop(), x => used.has(x));
      used.add(v);
      names.set(n.id, v);
    }
    const renamed = i => {
        const n = tops.find(n => i === n.id || i.startsWith(n.id + '.'));
        return n ? names.get(n.id) + i.slice(n.id.length) : null;
      },
      newIds = new Set([...model.nodes.keys()].map(renamed).filter(Boolean)),
      lines = src.split('\n');
    const outer = model.rels
      .filter(r => !renamed(r.scope) && renamed(r.a) && renamed(r.b))
      .map(r => rewriteLink(lines[r.line - 1], newIds, r, renamed(r.a), renamed(r.b), '').trim());
    return [
      ...extractBlocks(model, src, tops, names, renamed, newIds).flat(),
      ...(outer.length ? ['', ...outer] : []),
      '',
    ].join('\n');
  }

  // puts the boxes of a copied text inside "to"; returns {src, ids}. People and external systems always go to the top
  function pasteBoxes(src, clip, to) {
    const pasted = parse(clip.replace(/\r\n?/g, '\n')),
      model = parse(src),
      fail = (key, m) => {
        throw { line: 1, m, key };
      },
      tops = [...pasted.nodes.values()].filter(n => !parentOf(n.id));
    if (!tops.length) fail('error.nothingToPaste', 'there are no boxes to paste');
    const targetOf = n => (n.kind === 'person' || n.kind === 'external' || !model.nodes.has(to) ? '' : to),
      names = new Map(),
      used = new Set(model.nodes.keys()),
      join = (to, x) => (to ? to + '.' : '') + x;
    for (const n of tops) {
      // at the top, a name that already exists anywhere would be confused with the inner one
      const v = uniqueName(
        n.id,
        x => used.has(join(targetOf(n), x)) || (!targetOf(n) && [...used].some(i => i.endsWith('.' + x))),
      );
      used.add(join(targetOf(n), v));
      names.set(n.id, v);
    }
    const renamed = i => {
        const n = i && pasted.nodes.get(i.split('.')[0]);
        return n ? join(targetOf(n), names.get(n.id)) + i.slice(n.id.length) : null;
      },
      ids = new Set([...model.nodes.keys(), ...[...pasted.nodes.keys()].map(renamed)]);
    const lines = src.split('\n'),
      pastedLines = clip.replace(/\r\n?/g, '\n').split('\n'),
      same = i => i;
    // a short name that already existed may have become ambiguous
    for (const indent of model.rels)
      lines[indent.line - 1] = rewriteLink(lines[indent.line - 1], ids, indent, indent.a, indent.b, indent.scope);
    for (const to of model.hints) lines[to.line - 1] = rewriteHint(lines[to.line - 1], ids, to, same, to.scope);
    const topLinks = pasted.rels.filter(indent => !renamed(indent.scope)),
      scope = model.nodes.has(to) ? to : '',
      linkLines = topLinks.map(indent =>
        rewriteLink(pastedLines[indent.line - 1], ids, indent, renamed(indent.a), renamed(indent.b), scope).trim(),
      ),
      blocks = extractBlocks(pasted, pastedLines.join('\n'), tops, names, renamed, ids);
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
        siblings = [...current.nodes.values()].filter(n => parentOf(n.id) === to).map(n => n.endIndex ?? n.lineIndex);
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
      fail('error.pasteHere', 'could not paste these boxes here');
    return { src: text, ids: tops.map(n => renamed(n.id)) };
  }

  Object.assign(Arc23, { moveBox, copyBoxes, pasteBoxes, addMetadata, setMetadata, renameMetadata });
})(typeof module === 'object' ? require('./namespace.js') : (globalThis.Arc23 ??= {}));
