// The language of the .arc files: reads the text and returns the model.
(Arc23 => {
  const { ICONS, PRODUCTS, PORTUGUESE_KINDS, KIND_ALIASES } = Arc23;

  // sides: the word in the model and the one used in the code
  const SIDES = { above: 'above', below: 'below', 'right-of': 'right', 'left-of': 'left' },
    SIDE_KEYWORDS = Object.fromEntries(Object.entries(SIDES).map(([word, side]) => [side, word])),
    PORTUGUESE_SIDES = { acima: 'above', abaixo: 'below', direita: 'right', esquerda: 'left' };

  // turns the Portuguese keywords of the language into English; titles, names and comments stay as they are
  const toEnglish = t =>
    t
      .split('\n')
      .map(l =>
        l
          .replace(/^(\s*)t[ií]tulo(\s+")/i, '$1title$2')
          .replace(/^(\s*)dire[cç][aã]o(\s+(?:horizontal|vertical))/i, '$1direction$2')
          .replace(
            /^(\s*[\w.]+\s+)(acima|abaixo|direita|esquerda)-de(\s+[\w.]+)/i,
            (_, a, b, c) => a + SIDE_KEYWORDS[PORTUGUESE_SIDES[b.toLowerCase()]] + c,
          )
          .replace(/^(\s*[A-Za-z]\w*\s*=\s*)([^\s"]+)(\s+")/, (m, a, b, c) => {
            const k = b
              .normalize('NFD')
              .replace(/[\u0300-\u036f]/g, '')
              .toLowerCase();
            return Object.hasOwn(PORTUGUESE_KINDS, k) ? a + PORTUGUESE_KINDS[k] + c : m;
          }),
      )
      .join('\n');

  // says what a line that fits no form was probably meant to be, and how that form is written
  function unreadable(s, fail) {
    const bare = s.replace(/"[^"]*"/g, '""');
    if (/[“”]/.test(bare)) fail('error.curlyQuotes', 'write straight quotes, like "text", and not curly ones');
    if (bare === '{') fail('error.braceAlone', '{ goes at the end of the line that it opens, as in store = system "Store" { or props {, and not on a line of its own');
    if (bare.includes('}')) fail('error.braceClose', 'write the } that closes a box alone on its line');
    if (/^props$/i.test(s))
      fail('error.propsOpen', 'write props { in lower case and alone on its line, then one key: "value" per line, and } on its own line');
    if (/->|<-|--|=>|[←→⇒]/.test(bare))
      fail('error.linkLine', 'write a connection as from -> to "Sentence" "Protocol", or --> for a message. One on each line, texts in quotes');
    const name = s.match(/^([^="]*?)\s*=/)?.[1];
    if (name !== undefined && !/^[A-Za-z]\w*$/.test(name))
      fail('error.boxName', `"${name}" cannot be a name. Start with a letter and use only letters, digits and _, without accents or spaces`, { name });
    if (name !== undefined)
      fail('error.boxLine', 'write a box as name = type "Title" "Description" "Technology", with { at the end if it has something inside');
    if (/^(title|t[ií]tulo)\b/i.test(s)) fail('error.titleLine', 'write the title as title "Name of the diagram"');
    if (/^(direction|dire[cç][aã]o)(\s|$)/i.test(s)) fail('error.directionLine', 'write direction horizontal or direction vertical');
    if (/(^|\s)(above|below|right-of|left-of|own-column|own-row|(acima|abaixo|direita|esquerda)-de)(\s|$)/i.test(bare))
      fail('error.hintLine', 'write a position as box below other, with above, below, right-of or left-of, then own-column or own-row if needed');
    fail(
      'error.unreadable',
      'could not read this line. Write a box (name = type "Title"), a connection (a -> b), a position (a below b), title, direction, props, } or a // comment',
    );
  }

  function parse(src) {
    const nodes = new Map(),
      raw = [],
      stack = [],
      rawHints = [],
      directions = new Map();
    let title = '';
    // the box whose props block is being read
    let propsOf = null;
    src.split('\n').forEach((full, i) => {
      const s = full.replace(/("[^"]*")|\/\/.*$/g, (m, q) => q || '').trim(),
        fail = (key, m, values) => {
          throw { line: i + 1, m, key, values };
        };
      let m;
      if (!s) return;
      // inside props, a line is a key and its values, never a box, a link or a hint
      if (propsOf) {
        if (/[“”]/.test(s.replace(/"[^"]*"/g, '""'))) fail('error.curlyQuotes', 'write straight quotes, like "text", and not curly ones');
        const block = propsOf.propsBlock;
        if (s === '}') {
          block.end = i;
          propsOf = null;
          return;
        }
        if (!(m = s.match(/^([^:"]*?)\s*:\s*(.*)$/)))
          fail('error.propsLine', 'inside props, each line is key: "value". Close the block with }');
        const [, name, values] = m;
        if (!name) fail('error.propsNoKey', 'write the key before ":", like squad: "Payments"');
        if (!/^[A-Za-z]\w*$/.test(name))
          fail('error.propsKey', `"${name}" cannot be a key. Start with a letter and use only letters, digits and _, without accents or spaces`, { name });
        if (/^"[^"]*"(?:\s*,\s*"[^"]*")*\s*\}$/.test(values))
          fail('error.propsClose', `put the } that closes props alone on the line after "${name}"`, { name });
        if (!/^"[^"]*"(?:\s*,\s*"[^"]*")*$/.test(values))
          fail('error.propsValue', `write the value of "${name}" in quotes: "one value", or "one", "two" for a list`, { name });
        if (block.lines.has(name)) {
          const line = block.lines.get(name) + 1;
          fail('error.propsKeyTwice', `the key "${name}" is already on line ${line}. Write it once, with its values separated by commas`, {
            name,
            line,
          });
        }
        const list = [...values.matchAll(/"([^"]*)"/g)].map(v => v[1]);
        // without a prototype, a key like "constructor" is only a key
        propsOf.props ??= Object.create(null);
        propsOf.props[name] = list.length > 1 ? list : list[0];
        block.lines.set(name, i);
        return;
      }
      const scope = stack.length ? stack[stack.length - 1] : '';
      if (s === '}') {
        if (!stack.length) fail('error.extraBrace', 'this } closes nothing. Remove it, or write { at the end of the line of the box');
        nodes.get(stack.pop()).endIndex = i;
        return;
      }
      if (/^props\s*[=:]?\s*\{/i.test(s)) {
        if (!/^props\s*\{$/.test(s))
          fail('error.propsOpen', 'write props { in lower case and alone on its line, then one key: "value" per line, and } on its own line');
        if (!scope) fail('error.propsOutside', 'props goes inside a box: write it between the { } of a box');
        propsOf = nodes.get(scope);
        if (propsOf.propsBlock) {
          const line = propsOf.propsBlock.start + 1;
          fail('error.propsTwice', `this box already has a props block, on line ${line}. Keep all the keys in that one`, { line });
        }
        propsOf.propsBlock = { start: i, end: i, lines: new Map() };
        return;
      }
      if ((m = s.match(/^(?:title|t[ií]tulo)\s+"([^"]*)"$/i))) {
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
        if (!Object.hasOwn(ICONS, kind))
          fail('error.unknownType', `unknown type "${m[2]}". Write a type such as system, service or database: all are under More types, in the editor`, {
            type: m[2],
          });
        if (nodes.has(id)) {
          const line = nodes.get(id).lineIndex + 1;
          fail('error.duplicateName', `"${m[1]}" already names a box at this level, on line ${line}. Give this one another name`, { name: m[1], line });
        }
        const [product, , , full] = PRODUCTS[kind] || [];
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
      if ((m = s.match(/^(?:direction|dire[cç][aã]o)\s+(horizontal|vertical)$/i))) {
        directions.set(scope, m[1].toLowerCase());
        return;
      }
      if (
        (m = s.match(
          /^([\w.]+)\s+(above|below|right-of|left-of|(?:acima|abaixo|direita|esquerda)-de)\s+([\w.]+(?:\s*,\s*[\w.]+)*?)(?:\s+(own-column|own-row))?$/i,
        ))
      ) {
        const [y, ...ys] = m[3].split(/\s*,\s*/),
          vertical = /^(ab|ac|be)/i.test(m[2]);
        if (m[4] && vertical !== /column/i.test(m[4])) {
          if (vertical) fail('error.ownColumn', 'with above and below, write own-column, not own-row');
          fail('error.ownRow', 'with right-of and left-of, write own-row, not own-column');
        }
        rawHints.push({
          own: !!m[4],
          x: m[1],
          side: SIDES[m[2].toLowerCase()] || PORTUGUESE_SIDES[m[2].toLowerCase().slice(0, -3)],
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
      unreadable(s, fail);
    });
    if (propsOf || stack.length) {
      const name = propsOf ? 'props' : stack.pop(),
        open = (propsOf ? propsOf.propsBlock.start : nodes.get(name).lineIndex) + 1;
      throw {
        line: src.split('\n').length,
        m: `"${name}", opened on line ${open}, is missing its closing }. Write } alone on a line after what is inside`,
        key: 'error.missingBrace',
        values: { name, open },
      };
    }
    const find = (refTo, scope, line) => {
      for (let s = scope; ; s = s.includes('.') ? s.slice(0, s.lastIndexOf('.')) : '') {
        const f = (s ? s + '.' : '') + refTo;
        if (nodes.has(f)) return f;
        if (!s) break;
      }
      const c = [...nodes.keys()].filter(k => k.endsWith('.' + refTo));
      if (c.length === 1) return c[0];
      if (c.length)
        throw {
          line,
          m: `"${refTo}" exists in more than one place. Write the path, like ${c[0]}`,
          key: 'error.ambiguous',
          values: { name: refTo, path: c[0] },
        };
      throw {
        line,
        m: `"${refTo}" is not defined. Declare the box as name = type "Title", or use the name of the box, not its title, with the same capitals and, if needed, its path, like store.api`,
        key: 'error.undefined',
        values: { name: refTo },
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
        fail('error.relativeSelf', `"${d.x}" cannot be placed relative to itself. Name another box after the side`, { name: d.x });
      for (const i of [x, y, ...ys])
        if (outer(i) && (!d.scope || i === d.scope || i.startsWith(d.scope + '.') || d.scope.startsWith(i + '.')))
          fail('error.hintLevel', `"${i}" is not shown at this level. Write the hint at its own level`, { name: i });
      const out = !outer(x) && [y, ...ys].find(outer);
      if (out)
        fail('error.innerOuter', `"${d.x}" is inside the frame and cannot be placed by "${out}", outside it. Name a box inside, or move "${out}" instead`, {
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
        fail('error.hintTwice', `"${d.x}" already has a hint on line ${first}. Keep one, with its boxes separated by commas`, {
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
    // the shortest name that reaches a box from a level
    const shortName = (id, scope) => {
      const p = id.split('.');
      for (let i = p.length - 1; i >= 0; i--) {
        const c = p.slice(i).join('.');
        for (let s = scope; ; s = parentId(s)) {
          const f = (s ? s + '.' : '') + c;
          if (nodes.has(f)) {
            if (f === id) return c;
            break;
          }
          if (!s) break;
        }
      }
      return id;
    };
    return {
      title,
      nodes,
      hints,
      directions,
      shortName,
      rels: raw.map(r => ({ ...r, ra: r.a, rb: r.b, a: find(r.a, r.scope, r.line), b: find(r.b, r.scope, r.line) })),
    };
  }

  Object.assign(Arc23, { parse, toEnglish, SIDE_KEYWORDS });
})(typeof module === 'object' ? require('./namespace.js') : (globalThis.Arc23 ??= {}));
