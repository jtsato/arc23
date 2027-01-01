// The language of the .arc files: reads the text and returns the model.
(Arc23 => {
  const { KINDS, PRODUCTS, KIND_ALIASES, isPerson } = Arc23;

  // sides: the word in the model and the one used in the code
  const SIDES = { above: 'above', below: 'below', 'right-of': 'right', 'left-of': 'left' },
    SIDE_KEYWORDS = Object.fromEntries(Object.entries(SIDES).map(([word, side]) => [side, word]));

  // says what a line that fits no form was probably meant to be, and how that form is written
  function unreadable(s, fail) {
    const bare = s.replace(/"[^"]*"/g, '""');
    if (/[“”]/.test(bare)) fail('error.curlyQuotes', 'write straight quotes, like "text", and not curly ones');
    if (bare === '{') fail('error.braceAlone', '{ goes at the end of the line that it opens, as in store = system "Store" { or metadata {, and not on a line of its own');
    if (bare.includes('}')) fail('error.braceClose', 'write the } that closes an element alone on its line');
    if (/^metadata$/i.test(s))
      fail('error.metadataOpen', 'write metadata { in lower case and alone on its line, then one key: "value" per line, and } on its own line');
    const domainLine = () =>
      fail('error.domainLine', 'write a domain as domain "Name": element, element, with its name in quotes and, after the ":", the names of its elements');
    if (/^domain\s*"/i.test(s)) domainLine();
    if (/->|<-|--|=>|[←→⇒]/.test(bare))
      fail('error.linkLine', 'write a connection as from -> to "Sentence" "Protocol", or --> for a message. One on each line, texts in quotes');
    const name = s.match(/^([^="]*?)\s*=/)?.[1];
    if (name !== undefined && !/^[A-Za-z]\w*$/.test(name))
      fail('error.boxName', `"${name}" cannot be a name. Start with a letter and use only letters, digits and _, without accents or spaces`, { name });
    if (name !== undefined)
      fail('error.boxLine', 'write an element as name = type "Title" "Description" "Technology", with { at the end if it has something inside');
    if (/^title\b/i.test(s)) fail('error.titleLine', 'write the title as title "Name of the diagram"');
    if (/^direction(\s|$)/i.test(s)) fail('error.directionLine', 'write direction horizontal or direction vertical');
    if (/(^|\s)(above|below|right-of|left-of|own-column|own-row)(\s|$)/i.test(bare))
      fail('error.hintLine', 'write a position as element below other, with above, below, right-of or left-of, then own-column or own-row if needed');
    if (/^domain\s*([^"]*:|\s[\w.]+\s*(,|$)|$)/i.test(s)) domainLine();
    fail(
      'error.unreadable',
      'could not read this line. Write an element (name = type "Title"), a connection (a -> b), a position (a below b), title, direction, domain, metadata, } or a // comment',
    );
  }

  // Resolve the first segment in the nearest block before looking inside that box.
  const parentOfName = id => (id.includes('.') ? id.slice(0, id.lastIndexOf('.')) : '');
  function findName(ids, ref, scope) {
    const dot = ref.indexOf('.'),
      head = dot < 0 ? ref : ref.slice(0, dot),
      rest = dot < 0 ? '' : ref.slice(dot + 1);
    for (let s = scope; ; s = parentOfName(s)) {
      const base = (s ? s + '.' : '') + head;
      if (ids.has(base)) {
        const full = rest ? base + '.' + rest : base;
        return ids.has(full) ? full : null;
      }
      if (!s) break;
    }
    return null;
  }

  function shortestName(ids, id, scope) {
    const parts = id.split('.');
    for (let i = parts.length - 1; i >= 0; i--) {
      const ref = parts.slice(i).join('.');
      if (findName(ids, ref, scope) === id) return ref;
    }
    return null;
  }

  // whether a level shows a box: its own boxes, and those of other blocks that are neither around it nor inside it
  const shownAt = (id, scope) =>
    parentOfName(id) === scope || (!!scope && id !== scope && !id.startsWith(scope + '.') && !scope.startsWith(id + '.'));

  function parse(src) {
    const nodes = new Map(),
      raw = [],
      stack = [],
      rawHints = [],
      rawDomains = [],
      directions = new Map();
    let title = '';
    // the box whose metadata block is being read
    let metadataOf = null;
    src.split('\n').forEach((full, i) => {
      const s = full.replace(/("[^"]*")|\/\/.*$/g, (m, q) => q || '').trim(),
        fail = (key, m, values) => {
          throw { line: i + 1, m, key, values };
        };
      let m;
      if (!s) return;
      // inside metadata, a line is a key and its values, never a box, a link or a hint
      if (metadataOf) {
        if (/[“”]/.test(s.replace(/"[^"]*"/g, '""'))) fail('error.curlyQuotes', 'write straight quotes, like "text", and not curly ones');
        const block = metadataOf.metadataBlock;
        if (s === '}') {
          block.end = i;
          metadataOf = null;
          return;
        }
        if (!(m = s.match(/^([^:"]*?)\s*:\s*(.*)$/)))
          fail('error.metadataLine', 'inside metadata, each line is key: "value". Close the block with }');
        const [, name, values] = m;
        if (!name) fail('error.metadataNoKey', 'write the key before ":", like squad: "Payments"');
        if (!/^[A-Za-z]\w*$/.test(name))
          fail('error.metadataKey', `"${name}" cannot be a key. Start with a letter and use only letters, digits and _, without accents or spaces`, { name });
        if (/^"[^"]*"(?:\s*,\s*"[^"]*")*\s*\}$/.test(values))
          fail('error.metadataClose', `put the } that closes metadata alone on the line after "${name}"`, { name });
        if (!/^"[^"]*"(?:\s*,\s*"[^"]*")*$/.test(values))
          fail('error.metadataValue', `write the value of "${name}" in quotes: "one value", or "one", "two" for a list`, { name });
        if (block.lines.has(name)) {
          const line = block.lines.get(name) + 1;
          fail('error.metadataKeyTwice', `the key "${name}" is already on line ${line}. Write it once, with its values separated by commas`, {
            name,
            line,
          });
        }
        const list = [...values.matchAll(/"([^"]*)"/g)].map(v => v[1]);
        // without a prototype, a key like "constructor" is only a key
        metadataOf.metadata ??= Object.create(null);
        metadataOf.metadata[name] = list.length > 1 ? list : list[0];
        block.lines.set(name, i);
        return;
      }
      const scope = stack.length ? stack[stack.length - 1] : '';
      if (s === '}') {
        if (!stack.length) fail('error.extraBrace', 'this } closes nothing. Remove it, or write { at the end of the line of the element');
        nodes.get(stack.pop()).endIndex = i;
        return;
      }
      if (/^metadata\s*[=:]?\s*\{/i.test(s)) {
        if (!/^metadata\s*\{$/.test(s))
          fail('error.metadataOpen', 'write metadata { in lower case and alone on its line, then one key: "value" per line, and } on its own line');
        if (!scope) fail('error.metadataOutside', 'metadata goes inside an element: write it between the { } of an element');
        metadataOf = nodes.get(scope);
        if (metadataOf.metadataBlock) {
          const line = metadataOf.metadataBlock.start + 1;
          fail('error.metadataTwice', `this element already has a metadata block, on line ${line}. Keep all the keys in that one`, { line });
        }
        metadataOf.metadataBlock = { start: i, end: i, lines: new Map() };
        return;
      }
      if ((m = s.match(/^title\s+"([^"]*)"$/i))) {
        title = m[1];
        return;
      }
      if ((m = s.match(/^([A-Za-z]\w*)\s*=\s*([^\s"]+)\s+"([^"]*)"(?:\s+"([^"]*)")?(?:\s+"([^"]*)")?\s*(\{)?$/))) {
        const k0 = m[2]
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .toLowerCase()
            .replace(/[-_/]/g, ''),
          kind = Object.hasOwn(KIND_ALIASES, k0) ? KIND_ALIASES[k0] : k0,
          id = (scope ? scope + '.' : '') + m[1];
        if (!Object.hasOwn(KINDS, kind))
          fail('error.unknownType', `unknown type "${m[2]}". Write a type such as system, service or database: all are under More types, in the editor`, {
            type: m[2],
          });
        if (nodes.has(id)) {
          const line = nodes.get(id).lineIndex + 1;
          fail('error.duplicateName', `"${m[1]}" already names an element at this level, on line ${line}. Give this one another name`, { name: m[1], line });
        }
        const { name: product, fullName: full } = PRODUCTS[kind] || {};
        nodes.set(id, {
          id,
          kind,
          title: m[3],
          description: m[4] || '',
          // the product goes once to the technology, also when written there by its full name
          tech: [...new Set([product, full && m[5] === full ? product : m[5]].filter(Boolean))].join(', '),
          kids: 0,
          ownTech: m[5] || '',
          lineIndex: i,
          opens: !!m[6],
        });
        if (scope) nodes.get(scope).kids++;
        if (m[6]) stack.push(id);
        return;
      }
      if ((m = s.match(/^direction\s+(horizontal|vertical)$/i))) {
        directions.set(scope, m[1].toLowerCase());
        return;
      }
      if (
        (m = s.match(
          /^([\w.]+)\s+(above|below|right-of|left-of)\s+([\w.]+(?:\s*,\s*[\w.]+)*?)(?:\s+(own-column|own-row))?$/i,
        ))
      ) {
        const [y, ...ys] = m[3].split(/\s*,\s*/),
          vertical = /^(ab|be)/i.test(m[2]);
        if (m[4] && vertical !== /column/i.test(m[4])) {
          if (vertical) fail('error.ownColumn', 'with above and below, write own-column, not own-row');
          fail('error.ownRow', 'with right-of and left-of, write own-row, not own-column');
        }
        rawHints.push({
          own: !!m[4],
          x: m[1],
          side: SIDES[m[2].toLowerCase()],
          y,
          ys,
          scope,
          line: i + 1,
        });
        return;
      }
      if ((m = s.match(/^([\w.]+)\s*(-->|->)\s*([\w.]+)(?:\s+"([^"]*)")?(?:\s+"([^"]*)")?$/))) {
        raw.push({ a: m[1], b: m[3], dash: m[2] === '-->', label: m[4] || '', tech: m[5] || '', scope, line: i + 1 });
        return;
      }
      // only a name in quotes makes it a domain: a box may be called "domain"
      if ((m = s.match(/^domain\s*"([^"]*)"\s*:\s*([\w.]+(?:\s*,\s*[\w.]+)*)$/i)) && m[1].trim()) {
        if (scope) fail('error.domainInside', 'a domain goes at the top level: write its line outside the { } of every element');
        rawDomains.push({ name: m[1].trim(), refs: m[2].split(/\s*,\s*/), line: i + 1 });
        return;
      }
      unreadable(s, fail);
    });
    if (metadataOf || stack.length) {
      const name = metadataOf ? 'metadata' : stack.pop(),
        open = (metadataOf ? metadataOf.metadataBlock.start : nodes.get(name).lineIndex) + 1;
      throw {
        line: src.split('\n').length,
        m: `"${name}", opened on line ${open}, is missing its closing }. Write } alone on a line after what is inside`,
        key: 'error.missingBrace',
        values: { name, open },
      };
    }
    const find = (refTo, scope, line) => {
      const found = findName(nodes, refTo, scope);
      if (found) return found;
      const block = scope || title || 'Overview',
        paths = [...nodes.keys()]
          .filter(k => k === refTo || k.endsWith('.' + refTo))
          .map(k => shortestName(nodes, k, scope))
          .filter((p, i, all) => p && all.indexOf(p) === i)
          .sort((a, b) => a.length - b.length)
          .slice(0, 3);
      if (paths.length)
        throw {
          line,
          m: `"${refTo}" is not in "${block}". Did you mean ${paths.join(' or ')}?`,
          key: 'error.nameElsewhere',
          values: { name: refTo, block, paths },
        };
      throw {
        line,
        m: `"${refTo}" is not defined. Declare the element as name = type "Title", or use the name of the element, not its title, with the same capitals and, if needed, its path, like store.api. Block: "${block}"`,
        key: 'error.undefined',
        values: { name: refTo, block },
      };
    };
    // position hints: they belong to the level where they are written
    const parentId = id => (id.includes('.') ? id.slice(0, id.lastIndexOf('.')) : ''),
      hints = [],
      hintsByBox = new Map();
    for (const d of rawHints) {
      const x = find(d.x, d.scope, d.line),
        y = find(d.y, d.scope, d.line),
        ys = [...new Set(d.ys.map(q => find(q, d.scope, d.line)))].filter(q => q !== y),
        fail = (key, m, values) => {
          throw { line: d.line, m, key, values };
        },
        outer = i => parentId(i) !== d.scope;
      if (x === y || ys.includes(x))
        fail('error.relativeSelf', `"${d.x}" cannot be placed relative to itself. Name another element after the side`, { name: d.x });
      for (const i of [x, y, ...ys])
        if (!shownAt(i, d.scope))
          fail('error.hintLevel', `"${i}" is not shown at this level. Write the hint at its own level`, { name: i });
      const out = !outer(x) && [y, ...ys].find(outer);
      if (out)
        fail('error.innerOuter', `"${d.x}" is inside the frame and cannot be placed by "${out}", outside it. Name an element inside, or move "${out}" instead`, {
          name: d.x,
          other: out,
        });
      const k = d.scope + '>' + x;
      if (hintsByBox.has(k)) {
        const { line: first, side } = hintsByBox.get(k);
        // boxes go together after one side only
        if (side !== d.side)
          fail('error.hintSides', `"${d.x}" already has a hint on line ${first}, with another side. Keep only one of the two`, {
            name: d.x,
            line: first,
          });
        fail('error.hintTwice', `"${d.x}" already has a hint on line ${first}. Keep one, with its elements separated by commas`, {
          name: d.x,
          line: first,
        });
      }
      const c = { x, y, ys, own: d.own, side: d.side, scope: d.scope, line: d.line };
      hintsByBox.set(k, c);
      hints.push(c);
      const seen = new Set(),
        walkBack = (q, v) => {
          if (!q || seen.has(q)) return;
          seen.add(q);
          v = [...v, q.line];
          for (const i of [q.y, ...q.ys]) {
            if (i === x) {
              const lines = v.sort((a, b) => a - b);
              fail('error.hintLoop', `the hints on lines ${lines.join(' and ')} contradict each other. Change or remove one of them`, { lines });
            }
            walkBack(hintsByBox.get(d.scope + '>' + i), v);
          }
        };
      walkBack(c, []);
    }
    // domains: outlines around boxes of the top level, with no level of their own
    const domains = [],
      domainOf = new Map();
    const readDomains = () => {
      for (const { name, refs, line } of rawDomains) {
        const fail = (key, m, values) => {
          throw { line, m, key, values };
        };
        const same = domains.find(d => d.name === name);
        if (same)
          fail('error.domainName', `the domain "${name}" is already on line ${same.line}. Write it once, with all its elements`, { name, line: same.line });
        const ids = [...new Set(refs)];
        for (const id of ids) {
          const n = nodes.get(id);
          if (!n || parentId(id)) {
            if ([...nodes.keys()].some(k => k === id || k.endsWith('.' + id)))
              fail('error.domainLevel', `"${id}" is inside another element, and a domain takes only the elements of the Overview`, { name: id });
            find(id, '', line);
          }
          if (isPerson(n.kind) || n.kind === 'external')
            fail('error.domainOutside', `"${id}" is a person or an external system, and those stay outside the domains. Take it out of this line`, { name: id });
          const other = domainOf.get(id);
          if (other)
            fail('error.domainTwice', `"${id}" is already in the domain "${other.name}", on line ${other.line}. Keep it in only one`, {
              name: id,
              domain: other.name,
              line: other.line,
            });
        }
        const domain = { name, ids, line };
        domains.push(domain);
        for (const id of ids) domainOf.set(id, domain);
      }
      return domains;
    };
    // the shortest name that reaches a box from a level, or null when none does
    const shortName = (id, scope) => shortestName(nodes, id, scope);
    return {
      title,
      nodes,
      hints,
      directions,
      shortName,
      rels: raw.map(r => ({ ...r, ra: r.a, rb: r.b, a: find(r.a, r.scope, r.line), b: find(r.b, r.scope, r.line) })),
      domains: readDomains(),
    };
  }

  Object.assign(Arc23, { parse, SIDE_KEYWORDS, findName, shortestName, shownAt });
})(typeof module === 'object' ? require('../namespace.js') : (globalThis.Arc23 ??= {}));
