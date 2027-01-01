// The lines of the domains in the text of a model: they follow what happens to the boxes that they name.
(Arc23 => {
  const { parse, isPerson } = Arc23;

  const WRITTEN = /^(\s*domain\s*"[^"]*"\s*:\s*)([\w.]+(?:\s*,\s*[\w.]+)*)/i;

  // people and external systems stay outside the domains
  const takesDomain = kind => !isPerson(kind) && kind !== 'external';

  const domainOf = (model, id) => model.domains.find(d => d.ids.includes(id));

  // Writes the names of the domains as "to" gives them: another name, or null for a box that leaves. A line that says the
  // same is not touched. A domain without boxes loses its line, which becomes null here, and a comment of it stays
  function mapDomains(lines, domains, to) {
    for (const d of domains) {
      const ids = [...new Set(d.ids.map(to).filter(Boolean))];
      if (String(ids) === String(d.ids)) continue;
      const line = lines[d.line - 1];
      if (ids.length) lines[d.line - 1] = line.replace(WRITTEN, (_, start) => start + ids.join(', '));
      else lines[d.line - 1] = line.replace(WRITTEN, '').match(/\/\/.*$/)?.[0].replace(/^/, line.match(/^\s*/)[0]) ?? null;
    }
    return lines;
  }

  const textOf = lines => lines.filter(l => l !== null).join('\n');

  // the text without these boxes in any domain
  function leaveDomains(src, ids) {
    const { domains } = parse(src);
    return domains.length ? textOf(mapDomains(src.split('\n'), domains, id => (ids.includes(id) ? null : id))) : src;
  }

  // Puts boxes of the top level in the domain of this name, and out of any other. A domain that is not there is written after
  // the others or, when it is the first, after the last box
  function joinDomain(src, ids, name) {
    if (!ids.length) return src;
    const there = parse(src).domains.find(d => d.name === name);
    if (there) ids = ids.filter(id => !there.ids.includes(id));
    // it enters before it leaves, so that the line of its own domain never goes away on the way
    const lines = src.split('\n');
    if (there && ids.length) lines[there.line - 1] = lines[there.line - 1].replace(WRITTEN, (all, start, list) => `${start}${list.trimEnd()}, ${ids.join(', ')}`);
    const others = parse(src).domains.filter(d => d !== there && d.name !== name);
    mapDomains(lines, others, id => (ids.includes(id) ? null : id));
    if (there) return textOf(lines);
    const text = textOf(lines),
      { domains, nodes } = parse(text),
      out = text.split('\n'),
      line = `domain "${name}": ${ids.join(', ')}`;
    if (domains.length) out.splice(domains[domains.length - 1].line, 0, line);
    else out.splice(Math.max(...[...nodes.values()].map(n => n.endIndex ?? n.lineIndex)) + 1, 0, '', line);
    return out.join('\n');
  }

  // the same domain with another name
  function renameDomain(src, name, next) {
    const lines = src.split('\n'),
      at = parse(src).domains.find(d => d.name === name).line - 1;
    lines[at] = lines[at].replace(/"[^"]*"/, () => `"${next}"`);
    return lines.join('\n');
  }

  // this name or, if a domain has it already, the first one with a number: New domain 2
  function freeDomainName({ domains }, name) {
    const isTaken = n => domains.some(d => d.name === n);
    if (!isTaken(name)) return name;
    let i = 2;
    while (isTaken(`${name} ${i}`)) i++;
    return `${name} ${i}`;
  }

  Object.assign(Arc23, { takesDomain, domainOf, mapDomains, leaveDomains, joinDomain, renameDomain, freeDomainName });
})(typeof module === 'object' ? require('../namespace.js') : (globalThis.Arc23 ??= {}));
