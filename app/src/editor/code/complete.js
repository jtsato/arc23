// Autocomplete of the code panel: the list of what fits at the cursor, asked for with a key, and the templates of Tab.
// The words, kinds and templates are those of the manual (dsl/reference.js), with their descriptions in the language of the screen.
(Arc23 => {
  const { editor, escapeXml, REFERENCE, KINDS, PRODUCTS, KIND_ALIASES, LANGUAGE_LIST, texts, translate, findName, shortestName, shownAt, takesDomain } = Arc23;

  const { state, $, source, record, update, markedList, kindIcon, kindLabel, clearSelection, withoutAccents, t } = editor;

  const list = $('complete'),
    { templates, describedAs } = REFERENCE;

  // reading the text, which most of the time has a line with an error: it is the one being written

  const code = line => line.replace(/("[^"]*")|\/\/.*$/g, (m, q) => q || '').trim();

  const parentOf = id => id.slice(0, Math.max(0, id.lastIndexOf('.')));

  const POSITION = '(above|below|right-of|left-of)',
    HINT = new RegExp(`^([\\w.]+)\\s+${POSITION}\\s+([\\w.]+(?:\\s*,\\s*[\\w.]+)*)`, 'i');

  // the boxes declared in the text, the positions of the other lines, and where the line of the cursor is
  function scan(lines, cursorLine) {
    const boxes = new Map(),
      withMetadata = new Set(),
      hints = [],
      // the domain of each system that is in one of the form of now
      domainOf = new Map(),
      withSystems = new Set(),
      inDomains = [],
      stack = [];
    let inMetadata = false,
      at = { scope: '', inMetadata: false };
    lines.forEach((full, i) => {
      const s = code(full),
        scope = stack[stack.length - 1] || '';
      if (i === cursorLine) at = { scope, inMetadata };
      let m;
      if (inMetadata) inMetadata = s !== '}';
      else if (s === '}') stack.pop();
      else if (/^metadata\s*\{$/.test(s)) {
        inMetadata = true;
        withMetadata.add(scope);
      } else if ((m = s.match(/^([A-Za-z]\w*)\s*=\s*([^\s"]+)\s+"([^"]*)".*?(\{)?$/))) {
        const id = (scope ? scope + '.' : '') + m[1],
          kind = m[2].toLowerCase();
        boxes.set(id, { id, title: m[3], kind: KIND_ALIASES[kind] || kind });
        if (m[4]) stack.push(id);
      } else if (i !== cursorLine && (m = s.match(HINT))) hints.push({ scope, x: m[1], refs: m[3].split(/\s*,\s*/) });
      else if (i !== cursorLine && (m = s.match(/^domain\s*"[^"]*"\s*:\s*(.*)$/i))) inDomains.push(...m[1].split(/\s*,\s*/));
      else if (boxes.get(scope)?.kind === 'domain' && (m = s.match(/^systems\s*:\s*(.*)$/i))) {
        withSystems.add(scope);
        if (i === cursorLine) return;
        const names = m[1].split(/\s*,\s*/);
        inDomains.push(...names);
        for (const name of names) domainOf.set(name, scope);
      }
    });
    return { boxes, withMetadata, withSystems, hints, inDomains, domainOf, isDomain: boxes.get(at.scope)?.kind === 'domain', ...at };
  }

  // Use exactly the language's search, including first-segment shadowing.
  const resolve = (boxes, ref, scope) => findName(boxes, ref, scope);
  const refTo = (boxes, id, scope) => shortestName(boxes, id, scope);

  // what fits

  const wordItems = names => names.map(name => ({ text: name, about: t('word.' + name.replace(':', '')) }));

  function kindItems({ scope }) {
    const types = Object.keys(KINDS).map(k => {
      const about = 'about.' + describedAs(k),
        label = kindLabel(k);
      return {
        text: k,
        about: texts.en[about] ? `${label}: ${t(about)}` : label,
        icon: k,
        // as in More types: the name in any language, and the full name of the product
        also: [label, PRODUCTS[k]?.fullName, ...LANGUAGE_LIST.map(l => PRODUCTS[k]?.name || translate(l.id, 'kind.' + k))],
      };
    });
    // only at the top, and it is no type of the toolbar
    return scope ? types : [...types, { ...wordItems(['domain'])[0], icon: 'domain' }];
  }

  const boxItems = ({ boxes, scope }, except = [], only = boxes) => {
    const skip = new Set(except.map(ref => resolve(boxes, ref, scope)));
    return [...boxes.values()]
      .filter(b => only.has(b.id) && !skip.has(b.id))
      .map(b => ({ text: refTo(boxes, b.id, scope), about: b.title, icon: b.kind, also: [b.title] }))
      .filter(x => x.text);
  };

  // the boxes that a position of x accepts: the ones the level shows, only of the block when x is there, and none that
  // already follows x. A box takes one position, so with another line about x there is nothing to offer
  function besideItems(place, x, others = []) {
    const { boxes, scope } = place,
      id = resolve(boxes, x, scope),
      hints = place.hints
        .filter(h => h.scope === scope)
        .map(h => ({ x: resolve(boxes, h.x, scope), refs: h.refs.map(ref => resolve(boxes, ref, scope)) }));
    if (id && (!(place.isDomain ? !id.includes('.') : shownAt(id, scope)) || hints.some(h => h.x === id))) return [];
    const followers = new Set(id ? [id] : []);
    // a set also goes through what is added to it on the way
    for (const f of followers) for (const h of hints) if (h.refs.includes(f)) followers.add(h.x);
    // on the Overview, and in a domain, the ones of the same domain
    const isOfTop = b => !b.includes('.') && boxes.get(b).kind !== 'domain',
      near = place.isDomain
        ? b => isOfTop(b) && (!id || place.domainOf.get(id) !== scope || place.domainOf.get(b) === scope)
        : b => shownAt(b, scope) && (!id || parentOf(id) !== scope || parentOf(b) === scope) && (!!scope || !id || place.domainOf.get(b) === place.domainOf.get(id));
    const accepted = [...boxes].filter(([b]) => !followers.has(b) && near(b));
    return boxItems(place, [x, ...others], new Set(accepted.map(([b]) => b)));
  }

  // the boxes that a domain accepts: the ones of the top level, without people and external systems, that are in none
  const domainItems = (place, others) =>
    boxItems(place, others, new Set([...place.boxes.values()].filter(b => !b.id.includes('.') && KINDS[b.kind] && takesDomain(b.kind) && !place.inDomains.includes(b.id)).map(b => b.id)));

  const domainNames = ({ boxes }) => [...boxes.values()].filter(b => b.kind === 'domain').map(b => b.id);

  // what the line up to the cursor asks for: the word being written and the options for that place
  function context(before, place) {
    const bare = before.replace(/"[^"]*"/g, '""');
    // inside a comment or a text
    if (bare.includes('//') || (bare.match(/"/g) || []).length % 2) return null;
    let m;
    const found = (word, type, items) => ({ word, type, items });
    if (place.inMetadata) return (m = before.match(/^\s*(\}?)$/)) && found(m[1], 'close', wordItems(['}']));
    if ((m = before.match(/^\s*[A-Za-z]\w*\s*=\s*([\w\-/]*)$/))) return place.isDomain ? null : found(m[1], 'kind', kindItems(place));
    if ((m = before.match(/^\s*([\w.]+)\s*(?:-->|->)\s*([\w.]*)$/))) return place.isDomain ? null : found(m[2], 'target', boxItems(place, [m[1], ...domainNames(place)]));
    if ((m = before.match(new RegExp(`^\\s*([\\w.]+)\\s+${POSITION}\\s+((?:[\\w.]+\\s*,\\s*)*)([\\w.]*)$`, 'i'))))
      return found(m[4], 'beside', besideItems(place, m[1], m[3].split(/\s*,\s*/).filter(Boolean)));
    if (place.isDomain && (m = before.match(/^\s*systems\s*:\s*((?:\w+\s*,\s*)*)(\w*)$/i)))
      return found(m[2], 'domain', domainItems(place, m[1].split(/\s*,\s*/).filter(Boolean)));
    if (!place.scope && (m = before.match(/^\s*domain\s*"[^"]*"\s*:\s*((?:\w+\s*,\s*)*)(\w*)$/i)))
      return found(m[2], 'domain', domainItems(place, m[1].split(/\s*,\s*/).filter(Boolean)));
    if ((m = before.match(/^\s*direction\s+(\w*)$/i)))
      return found(m[1], 'direction', wordItems(['horizontal', 'vertical']));
    if ((m = before.match(new RegExp(`^\\s*[\\w.]+\\s+${POSITION}\\s+[\\w.]+(?:\\s*,\\s*[\\w.]+)*\\s+([\\w-]*)$`, 'i'))))
      return found(m[2], 'own', wordItems([/^(ab|be)/i.test(m[1]) ? 'own-column' : 'own-row']));
    // after the texts of a box, what opens it
    if ((m = bare.match(/^\s*[A-Za-z]\w*\s*=\s*[^\s"]+(?:\s+""){1,3}\s+(\{?)$/))) return found(m[1], 'open', wordItems(['{']));
    if ((m = before.match(/^\s*metadata\s+(\{?)$/))) return place.scope ? found(m[1], 'open', wordItems(['{'])) : null;
    if ((m = before.match(/^\s*([\w.]+)\s+([\w\-=>]*)$/))) {
      if (/^(title|direction)$/i.test(m[1])) return null;
      const declares = !m[1].includes('.') && !place.boxes.has((place.scope ? place.scope + '.' : '') + m[1]);
      const sides = besideItems(place, m[1]).length ? ['above', 'below', 'left-of', 'right-of'] : [];
      // in a domain, and of one, there are only positions
      const links = !place.isDomain && place.boxes.get(m[1])?.kind !== 'domain';
      return found(m[2], 'after-name', wordItems([...(links ? [...(declares ? ['='] : []), '->', '-->'] : []), ...sides]));
    }
    if ((m = before.match(/^\s*([\w.\-/}]*)$/))) {
      const inside = place.scope;
      return found(m[1], 'start', [
        ...wordItems([
          ...(inside ? [] : ['title']),
          ...(place.isDomain && !place.withSystems.has(inside) ? ['systems:'] : []),
          'direction',
          ...(inside && !place.withMetadata.has(inside) ? ['metadata'] : []),
          ...(inside ? ['}'] : []),
          '//',
        ]),
        ...(place.isDomain ? boxItems(place, [], new Set([...place.boxes.keys()].filter(id => !id.includes('.') && !domainNames(place).includes(id)))) : boxItems(place)),
      ]);
    }
    return null;
  }

  // the line of the cursor, and what is known there
  function here() {
    const at = source.selectionStart,
      lines = source.value.split('\n'),
      before = source.value.slice(0, at).split('\n'),
      line = before.length - 1;
    return { at, line, before: before[line], after: lines[line].slice(before[line].length), place: scan(lines, line) };
  }

  // the options that match what is written, the ones that start with it first
  function filter(items, word) {
    const q = withoutAccents(word),
      points = x => {
        const names = [x.text, ...(x.also || [])].filter(Boolean).map(withoutAccents);
        return names[0].startsWith(q) ? 0 : names.some(n => n.startsWith(q)) ? 1 : names.some(n => n.includes(q)) ? 2 : 9;
      };
    return items
      .map(x => [q ? points(x) : 0, x])
      .filter(x => x[0] < 9)
      .sort((a, b) => a[0] - b[0])
      .map(x => x[1]);
  }

  // the list

  // the options on the screen, and where the word being written starts
  let open = null;

  const isOpen = () => !list.hidden;

  const markFirst = markedList({ field: source, list, pick: o => choose(open.items[o.dataset.i]) });

  function close() {
    open = null;
    list.hidden = true;
    for (const a of ['aria-activedescendant', 'aria-controls', 'aria-autocomplete']) source.removeAttribute(a);
  }

  // asked opens it; the writing only filters, and closes it when the cursor is at another place
  function show(asked) {
    const cursor = here(),
      c = context(cursor.before, cursor.place),
      start = c && cursor.at - c.word.length,
      items = c ? filter(c.items, c.word) : [];
    if (!items.length || (!asked && (start !== open.start || c.type !== open.type))) return close();
    open = { items, start, type: c.type };
    list.innerHTML = items
      .map(
        (x, i) =>
          `<button type="button" role="option" tabindex="-1" data-i="${i}">${KINDS[x.icon] || x.icon === 'domain' ? kindIcon(x.icon) : '<i></i>'}<span><b>${escapeXml(x.text)}</b><small>${escapeXml(x.about)}</small></span></button>`,
      )
      .join('');
    list.hidden = false;
    source.setAttribute('aria-controls', list.id);
    source.setAttribute('aria-autocomplete', 'list');
    place();
    markFirst();
  }

  // where a place of the text is on the screen, taken from the colored copy of the text, which has the same lines
  function pointOf(at) {
    const lines = source.value.slice(0, at).split('\n'),
      line = $('highlight').children[lines.length - 1],
      box = line.getBoundingClientRect();
    let left = lines[lines.length - 1].length;
    const walker = document.createTreeWalker(line, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      if (left <= node.length) {
        const range = document.createRange();
        range.setStart(node, left);
        const r = range.getClientRects()[0];
        if (r) return { x: r.left, top: r.top, bottom: r.bottom };
        break;
      }
      left -= node.length;
    }
    return { x: box.left, top: box.top, bottom: box.top + 22 };
  }

  // under the word, or above it when there is more room there; always inside the window and by the code
  function place() {
    if (!open) return;
    const point = pointOf(open.start),
      area = source.getBoundingClientRect(),
      view = window.visualViewport,
      height = view?.height || innerHeight,
      top = Math.min(Math.max(point.top, area.top), area.bottom),
      bottom = Math.min(Math.max(point.bottom, area.top), area.bottom),
      below = height - bottom - 8,
      above = top - 8;
    list.style.maxHeight = '';
    const wanted = Math.min(list.scrollHeight + 2, 260),
      down = below >= wanted || below >= above;
    list.style.maxHeight = Math.min(260, down ? below : above) + 'px';
    list.style.left = Math.max(8, Math.min(point.x, innerWidth - list.offsetWidth - 8)) + 'px';
    list.style.top = (down ? bottom + 2 : top - list.offsetHeight - 2) + 'px';
  }

  // writing what was chosen, in the list or in a template

  // the texts of a template still to be written, and the text as it was left: any other change ends it
  let fields = null;

  // one step of undo, apart from what was typed before and from what will be typed after
  function write(text, from, to) {
    record(true);
    source.focus();
    source.setRangeText(text, from, to, 'end');
    if (state.selection) clearSelection();
    state.undoTime = -1e9;
    update();
    state.undoTime = -1e9;
  }

  function choose(item) {
    const { start } = open,
      selected = source.selectionEnd > source.selectionStart,
      // the rest of the word, when the cursor is in the middle of it
      end = source.selectionEnd + (selected ? 0 : source.value.slice(source.selectionEnd).match(/^\w*(?:[.-]\w+)*/)[0].length),
      space = /[=>,:"]$/.test(source.value.slice(0, start)) ? ' ' : '';
    close();
    write(space + item.text, start, end);
    follow();
  }

  // a name that no box has yet, so that a new one never makes another name ambiguous
  const freeName = (name, used) => {
    let free = name;
    for (let i = 2; used.has(free); i++) free = name + i;
    used.add(free);
    return free;
  };

  // the two boxes a new connection starts with: of this level first, and never one that holds it
  function ends({ boxes, scope }) {
    const ids = [...boxes.keys()].filter(id => id !== scope && !scope.startsWith(id + '.') && boxes.get(id).kind !== 'domain');
    return [...ids.filter(id => parentOf(id) === scope), ...ids.filter(id => parentOf(id) !== scope)]
      .map(id => refTo(boxes, id, scope))
      .filter(Boolean)
      .slice(0, 2);
  }

  // writes the template whose name is all that the line has; false when there is none that fits here
  function expand() {
    const { at, before, after, place: where } = here(),
      m = before.match(/^(\s*)(\w+)$/),
      template = m && templates.find(x => x.name === m[2]);
    if (!template || after.trim() || where.inMetadata || source.selectionEnd !== at) return false;
    if (template.name === 'metadata' && (!where.scope || where.withMetadata.has(where.scope))) return false;
    const used = new Set([...where.boxes.keys()].flatMap(id => id.split('.'))),
      names = Object.fromEntries(
        [...template.text.matchAll(/^\s*(\w+) =/gm)].map(x => [x[1], freeName(x[1], used)]),
      );
    let text = template.text.replace(/("[^"]*")|\b\w+\b/g, (word, quoted) => quoted || names[word] || word);
    if (template.name === 'link') {
      const [from, to] = ends(where);
      if (to) text = text.replace(/^from -> to/, `${from} -> ${to}`);
    }
    // the indentation of the line, in every other line that has something
    text = text.replace(/\n(?!\n)/g, '\n' + m[1]);
    const start = at - m[2].length;
    write(text, start, at + after.length);
    // what is between quotes is to be changed; in a connection, also its two ends
    const found = template.name === 'link' ? /^([\w.]+)|-> ([\w.]+)|"([^"]*)"/g : /"([^"]*)"/g;
    fields = {
      value: source.value,
      i: 0,
      ranges: [...text.matchAll(found)].map(x => {
        const value = x.slice(1).find(v => v !== undefined),
          from = start + x.index + x[0].lastIndexOf(value);
        return [from, from + value.length];
      }),
    };
    select(0);
    return true;
  }

  function select(i) {
    fields.i = i;
    source.setSelectionRange(...fields.ranges[i]);
    const line = $('highlight').children[source.value.slice(0, fields.ranges[i][0]).split('\n').length - 1];
    if (line.offsetTop < source.scrollTop || line.offsetTop + line.offsetHeight > source.scrollTop + source.clientHeight)
      source.scrollTop = line.offsetTop - source.clientHeight / 2;
  }

  // after a change of the text: the text being written grows with it, and the next ones move
  function follow() {
    if (!fields) return;
    const old = fields.value,
      text = source.value,
      cursor = source.selectionStart,
      oldEnd = old.length - (text.length - cursor);
    let same = 0;
    while (same < Math.min(oldEnd, cursor) && old[same] === text[same]) same++;
    const range = fields.ranges[fields.i];
    // a change anywhere else ends the template
    if (oldEnd < 0 || old.slice(oldEnd) !== text.slice(cursor) || same < range[0] || oldEnd > range[1]) {
      fields = null;
      return;
    }
    const grown = text.length - old.length;
    range[1] += grown;
    fields.ranges.slice(fields.i + 1).forEach(r => {
      r[0] += grown;
      r[1] += grown;
    });
    fields.value = text;
  }

  // Tab goes to the next text while the cursor is in the one before it; after the last, it indents as anywhere else
  function nextField() {
    if (!fields || fields.value !== source.value) return false;
    const [from, to] = fields.ranges[fields.i];
    if (source.selectionStart < from || source.selectionEnd > to || fields.i + 1 >= fields.ranges.length) return false;
    select(fields.i + 1);
    return true;
  }

  // keys. This listener comes before the one of the marked list, which takes the arrows and Enter

  const plain = e => !e.shiftKey && !e.ctrlKey && !e.metaKey && !e.altKey;

  // after Esc, the next key may be Tab or Shift+Tab to leave the field
  let escaped = false;

  source.addEventListener('keydown', e => {
    if (e.isComposing || ['Control', 'Shift', 'Alt', 'Meta', 'AltGraph'].includes(e.key)) return;
    const leaving = escaped;
    escaped = false;
    // Ctrl+Space may belong to the system, as on a Mac
    const asked =
      (e.ctrlKey && !e.altKey && !e.metaKey && (e.code === 'Space' || e.key === ' ')) ||
      (e.altKey && !e.ctrlKey && !e.metaKey && e.key === 'Escape');
    if (asked) {
      e.preventDefault();
      e.stopPropagation();
      close();
      show(true);
      return;
    }
    if (isOpen()) {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        close();
        return;
      }
      if (e.key === 'Tab' && plain(e)) {
        e.preventDefault();
        choose(open.items[list.querySelector('[aria-selected="true"]').dataset.i]);
        return;
      }
      if (
        /^(Tab|Home|End|PageUp|PageDown|ArrowLeft|ArrowRight)$/.test(e.key) ||
        ((e.ctrlKey || e.metaKey) && !e.altKey) ||
        (!plain(e) && /^(Enter|ArrowUp|ArrowDown)$/.test(e.key))
      )
        close();
      // Shift+Tab closes the list and goes on to take the indentation out
      if (e.key !== 'Tab') return;
    }
    if (e.key === 'Escape') {
      fields = null;
      escaped = true;
    }
    if (e.key !== 'Tab') return;
    if (leaving || e.ctrlKey || e.metaKey || e.altKey) {
      fields = null;
      return;
    }
    e.preventDefault();
    if (plain(e) && (nextField() || expand())) return;
    fields = null;
    editor.indent(e.shiftKey);
  });

  // code.js indents the new line on Enter, unless the Enter is for the list
  const listTakes = e => isOpen() && e.key === 'Enter' && plain(e);

  source.addEventListener('input', () => {
    follow();
    if (isOpen()) show(false);
  });

  source.addEventListener('pointerdown', () => {
    escaped = false;
    close();
  });

  source.addEventListener('blur', () => {
    close();
    fields = null;
    escaped = false;
  });

  source.addEventListener('scroll', place);

  addEventListener('resize', place);

  // the focus stays in the text while the list is used with the mouse or a finger
  list.addEventListener('pointerdown', e => e.preventDefault());

  list.addEventListener('click', e => {
    const o = e.target.closest('[data-i]');
    if (o) choose(open.items[o.dataset.i]);
  });

  editor.onLanguage(close);

  Object.assign(editor, { listTakes });
})(globalThis.Arc23);
