// The domains in the text of a model. A domain is an element of the Overview, with a level of its own, but its systems are
// declared outside it: it only names them, so no path and no connection changes. Here are who is in which domain, and the
// changes to their lines. The form of before, domain "Name": a, b, is read too, and passes to the one of now when the
// person changes that domain on the screen.
(Arc23 => {
  const { parse, nameFrom } = Arc23;

  // only systems go in a domain
  const takesDomain = kind => kind === 'system';

  const domainOf = (model, id) => model.memberOf.get(id);

  // the level that shows a box inside it: the box that has it in its block, its domain, or the Overview
  const levelOf = (model, id) => (id.includes('.') ? id.slice(0, id.lastIndexOf('.')) : (domainOf(model, id)?.id ?? ''));

  // whether a box is this one, or has it inside at any depth
  const holds = (model, outer, id) =>
    id === outer || id.startsWith(outer + '.') || (!!outer && domainOf(model, id.split('.')[0])?.id === outer);

  // the levels from the Overview to this one, without the Overview
  const wayTo = (model, level) => (level ? [...wayTo(model, levelOf(model, level)), level] : []);

  const textOf = lines => lines.filter(l => l !== null).join('\n'),
    indentOf = l => l.match(/^\s*/)[0],
    commentOf = l => l.replace(/"[^"]*"/g, q => '_'.repeat(q.length)).match(/\/\/.*$/)?.index,
    // the line up to its comment, and the comment
    split = l => [l.slice(0, commentOf(l)), commentOf(l) === undefined ? '' : l.slice(commentOf(l))];

  const SYSTEMS = /^(\s*systems\s*:\s*)([\w.]+(?:\s*,\s*[\w.]+)*)/i;

  // A text whose positions may contradict each other, after boxes changed their level: without the ones that do
  function settled(text) {
    for (;;)
      try {
        parse(text);
        return text;
      } catch (e) {
        if (!/^error\.(hint|innerOuter|relativeSelf)/.test(e.key)) throw e;
        const lines = text.split('\n');
        lines.splice(e.line - 1, 1);
        text = lines.join('\n');
      }
  }

  // the lines in the form of now of a domain written in the one of before, with these systems
  const blockOf = (d, ids, comment) =>
    [`${d.id} = domain "${d.title}" {${comment && '  ' + comment}`, ...(ids.length ? [`  systems: ${ids.join(', ')}`] : []), '}'].join('\n');

  // In the form of before, the name in the code comes from the title. Where another element had that name already it has a
  // number, which would be another one when that element goes away
  const isNumbered = d => d.isOld && d.id !== nameFrom(d.title, 'domain');

  // The same for the lines of a model after boxes left their domain. Between two positions that now contradict each other, the
  // one that did not count goes, so that the drawing keeps what it showed
  function settledLines(lines, model) {
    const out = new Set(model.hints.filter(h => h.scope === '-').map(h => h.line - 1)),
      text = () => textOf(lines.filter((_, i) => !out.has(i))),
      fits = () => {
        try {
          return !!parse(text());
        } catch {
          return false;
        }
      };
    if (!fits()) return settled(textOf(lines));
    for (const i of [...out]) if (out.delete(i) && !fits()) out.add(i);
    return settled(text());
  }

  // The text with a domain in the form of now, with the same name in the code. What is not a system was out of it already
  function modernDomain(src, id) {
    const d = parse(src).nodes.get(id);
    if (!d?.isOld) return src;
    const lines = src.split('\n');
    lines[d.lineIndex] = blockOf(d, d.ids, split(lines[d.lineIndex])[1]);
    return lines.join('\n');
  }

  // the text with the names that have a number written in it, before some element leaves it or changes its name
  const withFirmNames = src => parse(src).domains.filter(isNumbered).reduce((text, d) => modernDomain(text, d.id), src);

  // The lines outside the block of a domain that place its systems and do not count, because of another one: they would count
  // again without it
  const idleHints = ({ hints, nodes }, id) => hints.filter(h => h.scope === '-' && [h.x, h.y, ...h.ys].every(i => nodes.get(id).ids.includes(i)));

  // The text with every position between the systems of a domain in its own block, which is where the next ones are written,
  // and without the ones that do not count
  function ownPositions(src, id) {
    src = modernDomain(src, id);
    const model = parse(src),
      { hints, nodes } = model,
      idle = idleHints(model, id),
      { lineIndex: at, endIndex = at, opens } = nodes.get(id),
      away = hints.filter(h => h.scope === id && (h.line - 1 < at || h.line - 1 > endIndex));
    if (!away.length && !idle.length) return src;
    const lines = src.split('\n'),
      indent = indentOf(lines[at]),
      moved = [...new Set(away.map(h => `${indent}  ${lines[h.line - 1].trim()}`))];
    if (opens) lines[endIndex] = [...moved, lines[endIndex]].join('\n');
    else if (away.length) {
      const [code, comment] = split(lines[at]);
      lines[at] = [`${code.trimEnd()} {${comment && '  ' + comment}`, ...moved, indent + '}'].join('\n');
    }
    for (const h of [...away, ...idle]) lines[h.line - 1] = null;
    return textOf(lines);
  }

  // the same for the domains that some position of the text names: their names have to be somewhere
  function withNamedDomains(src) {
    for (const { id, isOld } of parse(src).domains)
      if (isOld && parse(src).hints.some(h => [h.x, h.y, ...h.ys].includes(id))) src = modernDomain(src, id);
    return src;
  }

  // takes the lines of a domain away, and leaves its comments
  function dropBlock(lines, d) {
    for (let i = d.lineIndex; i <= (d.endIndex ?? d.lineIndex); i++) {
      if (lines[i] === null) continue;
      const comment = split(lines[i])[1];
      lines[i] = comment ? comment : null;
    }
    // one of the two blank lines around it
    const before = lines[d.lineIndex - 1],
      after = lines[(d.endIndex ?? d.lineIndex) + 1];
    if (lines[d.lineIndex] === null && before?.trim() === '' && !after?.trim()) lines[d.lineIndex - 1] = null;
  }

  // Writes the systems of the domains as "to" gives their names: another name, or null for one that leaves, with the positions
  // that its block has for it. A domain that stays the same is not touched, and one of the form of before that changes passes
  // to the one of now. A domain left with no system goes away, with the positions that name it, unless it has a description or
  // metadata
  function mapDomains(lines, model, to) {
    for (const d of model.domains) {
      // the form of before may have what is not a system too
      const names = [...new Set(d.isOld ? d.refs : d.ids)],
        next = [...new Set(names.map(to).filter(Boolean))],
        left = d.ids.filter(id => !to(id));
      if (String(next) === String(names) && !isNumbered(d)) continue;
      if ((next.length ? d.ids.length && d.ids.length === left.length : names.length) && !d.description && !d.metadata) {
        dropBlock(lines, d);
        for (const h of model.hints) if ([h.x, h.y, ...h.ys].includes(d.id)) lines[h.line - 1] = null;
        continue;
      }
      if (d.isOld) {
        lines[d.lineIndex] = blockOf(d, d.ids.map(to).filter(Boolean), split(lines[d.lineIndex])[1]);
        continue;
      }
      const at = d.systemsIndex;
      lines[at] = next.length ? lines[at].replace(SYSTEMS, (_, start) => start + next.join(', ')) : split(lines[at])[1] || null;
      for (const h of model.hints)
        if (h.line - 1 > d.lineIndex && h.line - 1 < d.endIndex && [h.x, h.y, ...h.ys].some(id => left.includes(id))) lines[h.line - 1] = null;
    }
    return lines;
  }

  // the text without these systems in any domain
  function leaveDomains(src, ids) {
    const model = parse(src);
    return settledLines(mapDomains(src.split('\n'), model, id => (ids.includes(id) ? null : id)), model);
  }

  // puts systems in a domain, and out of any other
  function joinDomain(src, ids, domain) {
    ids = ids.filter(id => domainOf(parse(src), id)?.id !== domain);
    if (!ids.length) return src;
    src = modernDomain(leaveDomains(src, ids), domain);
    const lines = src.split('\n'),
      d = parse(src).nodes.get(domain),
      names = ids.join(', ');
    if (d.systemsIndex !== undefined) lines[d.systemsIndex] = lines[d.systemsIndex].replace(SYSTEMS, (_, start, list) => `${start}${list.trimEnd()}, ${names}`);
    else if (d.opens) lines.splice(d.lineIndex + 1, 0, `${indentOf(lines[d.lineIndex])}  systems: ${names}`);
    else {
      const [code, comment] = split(lines[d.lineIndex]);
      lines.splice(d.lineIndex, 1, `${code.trimEnd()} {${comment && '  ' + comment}`, `${indentOf(code)}  systems: ${names}`, indentOf(code) + '}');
    }
    return settled(lines.join('\n'));
  }

  // where the lines of a new domain go: after the others or, when it is the first, after the last box, and a blank line
  function addDomainLines(src, block) {
    const { domains, nodes } = parse(src),
      lines = src.split('\n'),
      last = Math.max(-1, ...(domains.length ? domains : [...nodes.values()]).map(n => n.endIndex ?? n.lineIndex));
    lines.splice(last + 1, 0, '', ...block, ...(lines[last + 1]?.trim() ? [''] : []));
    return settled(lines.join('\n'));
  }

  // a new domain with these systems
  const createDomain = (src, ids, id, title) =>
    addDomainLines(leaveDomains(src, ids), [`${id} = domain "${title}" {`, `  systems: ${ids.join(', ')}`, '}']);

  // The text without a domain. Its systems stay, with all that they have: they go back to the Overview. The positions that
  // name the domain go with it
  function removeDomain(src, id) {
    src = withFirmNames(src);
    const model = parse(src),
      lines = src.split('\n');
    for (const h of model.hints) if ([h.x, h.y, ...h.ys].includes(id)) lines[h.line - 1] = null;
    dropBlock(lines, model.nodes.get(id));
    return settledLines(lines, model);
  }

  // another title or description
  function describeDomain(src, id, title, description) {
    src = modernDomain(src, id);
    const lines = src.split('\n'),
      { lineIndex: at, opens } = parse(src).nodes.get(id),
      [code, comment] = split(lines[at]);
    lines[at] = `${indentOf(code)}${id} = domain "${title}"${description && ` "${description}"`}${opens ? ' {' : ''}${comment && '  ' + comment}`;
    return lines.join('\n');
  }

  Object.assign(Arc23, {
    takesDomain,
    domainOf,
    levelOf,
    holds,
    wayTo,
    modernDomain,
    ownPositions,
    idleHints,
    withNamedDomains,
    withFirmNames,
    mapDomains,
    leaveDomains,
    joinDomain,
    addDomainLines,
    createDomain,
    removeDomain,
    describeDomain,
  });
})(typeof module === 'object' ? require('../namespace.js') : (globalThis.Arc23 ??= {}));
