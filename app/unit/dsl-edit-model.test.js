const test = require('node:test'),
  assert = require('node:assert'),
  fs = require('node:fs'),
  { Arc23, EXAMPLE, NO_EXAMPLES } = require('./helpers.js');

const OWNED =
  'shop = system "Shop" {\n  api = service "API" { // door\n    r = rules "R"\n  }\n  db = database "Database" "B"\n  api.r -> db "Reads the" "SQL"\n  direction vertical\n  db below api\n}\npag = external "Pag"\nshop.db --> pag "Notifies"';

test('changing owner takes the connections, keeps the kind and removes the old hint', () => {
  const q = Arc23.moveBox(OWNED, 'shop.db', ''),
    M = Arc23.parse(q.src);
  assert.deepEqual([q.id, q.links, q.hints], ['db', 2, 1]);
  assert.equal(M.nodes.get('db').kind, 'database');
  assert.equal(Arc23.c4Type(M, M.nodes.get('db')), 'Software System');
  assert.deepEqual(
    M.rels.map(r => [r.a, r.b, r.dash, r.label]),
    [
      ['shop.api.r', 'db', false, 'Reads the'],
      ['db', 'pag', true, 'Notifies'],
    ],
  );
  const v = Arc23.parse(Arc23.moveBox(q.src, 'db', 'shop').src);
  assert.deepEqual(
    v.rels.map(r => [r.a, r.b]),
    [
      ['shop.api.r', 'shop.db'],
      ['shop.db', 'pag'],
    ],
  );
  const x = Arc23.moveBox(OWNED, 'shop.api', '');
  assert.match(x.src, /^api = service "API" \{ \/\/ door\n  r = rules/m);
  assert.ok(Arc23.parse(x.src).nodes.has('api.r'));
  assert.ok(
    Arc23.parse(Arc23.moveBox(OWNED, 'pag', 'shop.db').src).nodes.has('shop.db.pag'),
    'opens a box that had nothing inside',
  );
});

test('changing owner does not mix up boxes with the same name', () => {
  const s = 'a = system "A" {\n  db = database "One"\n  x = service "X"\n  x -> db\n}\ndb = database "Two"\na.x -> db',
    q = Arc23.moveBox(s, 'a.db', ''),
    M = Arc23.parse(q.src);
  assert.notEqual(q.id, 'db');
  assert.equal(M.nodes.get(q.id).title, 'One');
  assert.deepEqual(
    M.rels.map(r => M.nodes.get(r.b).title),
    ['One', 'One'].map((_, i) => ['One', Arc23.parse(s).nodes.get(Arc23.parse(s).rels[1].b).title][i]),
  );
  assert.throws(
    () => Arc23.moveBox(s, 'a', 'a.x'),
    e => /inside itself/.test(e.m),
  );
  assert.throws(
    () => Arc23.moveBox('p = person "P"\ns = system "S"', 'p', 's'),
    e => /people/.test(e.m),
  );
});

test('another type for a box changes one word of its line, and coming back gives the same text', () => {
  const text = OWNED.replace('"Shop" {', '"Shop"   "Says system = system" { // system').replace('shop = system', 'shop  =  system'),
    external = Arc23.setKind(text, 'shop', 'external');
  assert.equal(external, text.replace('=  system', '=  external'));
  const model = Arc23.parse(external);
  assert.equal(model.nodes.get('shop').kind, 'external');
  assert.deepEqual([...model.nodes.keys()], [...Arc23.parse(text).nodes.keys()]);
  assert.equal(Arc23.setKind(external, 'shop', 'system'), text);
  // the type may be written with accents, capitals and signs (LANGUAGE.md)
  for (const kind of ['systém', 'sys-tem', 'Sys/Tem', 'SYS_TEM'])
    assert.equal(Arc23.setKind(`a = ${kind} "A" // ${kind}\n`, 'a', 'external'), `a = external "A" // ${kind}\n`);
});

test('copy and paste: names, references and what is left out', () => {
  const s =
    's = system "S" {\n  a = service "A" {\n    x = component "X"\n    y = component "Y"\n    x -> y\n    y -> b "leaves"\n    y below x\n  }\n  b = database "B"\n  a.y -> b "Reads"\n}\nu = person "U"\nu -> s.a.x "Uses"\n';
  assert.equal(
    Arc23.copyBoxes(s, ['s.a']),
    'a = service "A" {\n  x = component "X"\n  y = component "Y"\n  x -> y\n  y below x\n}\n',
  );
  assert.equal(Arc23.copyBoxes(s, ['s.b', 's.a']).trim().split('\n').pop(), 'a.y -> b "Reads"');
  // The connection from the top keeps reaching the same nested box by its path.
  const r = Arc23.pasteBoxes(s, Arc23.copyBoxes(s, ['s.a']), 's'),
    M = Arc23.parse(r.src);
  assert.deepEqual(r.ids, ['s.a2']);
  assert.ok(M.nodes.has('s.a2.x'));
  assert.ok(M.rels.some(q => q.a === 'u' && q.b === 's.a.x'));
  assert.equal(M.hints.length, 2);
  // at the top, a name equal to that of an inner box would be mistaken for it
  const q = 's = system "S" {\n  m = web "M"\n  k = web "K"\n}\n',
    N = Arc23.parse(Arc23.pasteBoxes(q, 'j = web "J"\nm = external "Outside"\nj -> m\n', 's.k').src);
  assert.ok(N.rels.some(z => z.a === 's.k.j' && N.nodes.get(z.b).title === 'Outside'));
  assert.equal(Arc23.pasteBoxes('', 'a = web "A"\n', '').src, 'a = web "A"\n');
  assert.throws(
    () => Arc23.pasteBoxes(s, '// nothing', 's'),
    e => /no elements/.test(e.m),
  );
});

test('a whole model copied and pasted into another one stays complete', { skip: NO_EXAMPLES }, () => {
  const t = fs.readFileSync(EXAMPLE, 'utf8'),
    M = Arc23.parse(t),
    tops = [...M.nodes.keys()].filter(i => !i.includes('.')),
    r = Arc23.pasteBoxes(t, Arc23.copyBoxes(t, tops), 'ecommerce'),
    N = Arc23.parse(r.src);
  assert.equal(N.nodes.size, 2 * M.nodes.size);
  assert.equal(N.rels.length, 2 * M.rels.length);
});

test('changing owner in random models: the same boxes and connections, there and back', () => {
  let s = 1,
    n = 0;
  const R = k => {
      s = (s * 48271) % 2147483647;
      return s % k;
    },
    parentOf = i => (i.includes('.') ? i.slice(0, i.lastIndexOf('.')) : '');
  for (let t = 0; t < 400; t++) {
    const ids = [],
      L = [],
      generate = (p, d, r) => {
        const u = [];
        for (const c of 'abcde')
          if (R(3)) {
            const i = (p ? p + '.' : '') + c,
              k = !d && !R(4) ? 'person' : ['service', 'database', 'system'][R(3)];
            ids.push(i);
            u.push(c);
            if (k !== 'person' && d < 2 && R(2)) {
              L.push(`${r}${c} = ${k} "T${i}" { // x`);
              generate(i, d + 1, r + '  ');
              L.push(r + '}');
            } else L.push(`${r}${c} = ${k} "T${i}"`);
          }
        if (p && u.length > 1 && R(2)) L.push(`${r}${u[0]} below ${u[1]}`, `${r}${u[1]} --> ${u[0]} "l"`);
      };
    generate('', 0, '');
    for (let i = 0; i < 6 && ids.length > 1; i++) {
      const a = ids[R(ids.length)],
        b = ids[R(ids.length)];
      if (a !== b) L.push(`${a} -> ${b} "r${i}"`);
    }
    const src = L.join('\n'),
      M = Arc23.parse(src),
      allowed = [''].concat(ids.filter(i => M.nodes.get(i).kind !== 'person')),
      x = ids[R(ids.length)];
    if (!x || M.nodes.get(x).kind === 'person') continue;
    const targets = allowed.filter(i => i !== x && !i.startsWith(x + '.')),
      q = Arc23.moveBox(src, x, targets[R(targets.length)]),
      N = Arc23.parse(q.src);
    const links = K => K.rels.map(r => [K.nodes.get(r.a).title, K.nodes.get(r.b).title, r.label, r.dash] + '').sort();
    assert.deepEqual(links(N), links(M));
    assert.deepEqual(
      [...N.nodes.values()].map(c => c.title + c.kind).sort(),
      [...M.nodes.values()].map(c => c.title + c.kind).sort(),
    );
    assert.deepEqual(links(Arc23.parse(Arc23.moveBox(q.src, q.id, parentOf(x)).src)), links(M));
    n++;
  }
  assert.ok(n > 200);
});

test('moving reports the block of an undefined source or destination', () => {
  const source = 'title "Diagram"\nroot = system "Root"\nworker = service "Worker"';
  for (const [id, to, name, block] of [
    ['missing', '', 'missing', 'Diagram'],
    ['root.missing', '', 'root.missing', 'root'],
    ['worker', 'root.missing', 'root.missing', 'root'],
    ['worker', 'missing', 'missing', 'Diagram'],
  ]) {
    assert.throws(() => Arc23.moveBox(source, id, to), error => {
      assert.strictEqual(error.key, 'error.undefined');
      assert.deepStrictEqual(error.values, { name, block });
      assert.strictEqual(error.m, `"${name}" is not defined. Declare the element as name = type "Title", or use the name of the element, not its title, with the same capitals and, if needed, its path, like store.api. Block: "${block}"`);
      return true;
    });
  }
});

test('moving rewrites a path when a nearer first segment hides it', () => {
  const source = `root = system "Root" {
  api = system "Outer API" {
    leaf = service "Leaf"
  }
  group = system "Group" {
    api = service "Local API"
  }
  worker = service "Worker" {
    child = service "Child"
    child -> api.leaf
  }
}`;
  const moved = Arc23.moveBox(source, 'root.worker', 'root.group');
  const result = Arc23.parse(moved.src);
  assert.deepStrictEqual([result.rels[0].a, result.rels[0].b], ['root.group.worker.child', 'root.api.leaf']);
  assert.match(moved.src, /child -> root\.api\.leaf/);
});

test('moving finds a free name beyond 49 occupied candidates', () => {
  const children = Array.from({ length: 49 }, (_, i) => `  item${i ? i + 1 : ''} = service "Existing ${i}"`).join('\n');
  const source = `item = service "Moved"\ntarget = system "Target" {\n${children}\n}`;
  const moved = Arc23.moveBox(source, 'item', 'target');
  assert.strictEqual(moved.id, 'target.item50');
  assert.strictEqual(Arc23.parse(moved.src).nodes.get(moved.id).title, 'Moved');
});

test('moving preserves an old-block connection by putting it at a scope that reaches both endpoints', () => {
  const source = `a = system "A" {
  b = service "Local B"
  item = service "Item"
  b -> item "Uses"
}
b = system "Other B" {
  dest = system "Destination"
}`;
  const moved = Arc23.moveBox(source, 'a.item', 'b.dest');
  const relation = Arc23.parse(moved.src).rels[0];
  assert.deepStrictEqual([relation.a, relation.b, relation.scope, relation.label], ['a.b', 'b.dest.item', '', 'Uses']);
});

test('moving refuses an unreachable homonym and leaves the input unchanged', () => {
  const source = `api = service "Top API"
worker = service "Worker" {
  child = service "Child"
  child -> api
}
root = system "Root" {
  api = service "Local API"
}`;
  let error;
  try { Arc23.moveBox(source, 'worker', 'root'); } catch (e) { error = e; }
  assert.ok(error);
  assert.strictEqual(error.key, 'error.moveNameConflict');
  assert.deepStrictEqual(error.values, { target: 'api', shadow: 'root.api' });
  assert.strictEqual(error.m, 'could not move this element: "api" is hidden by "root.api". Rename one of these elements and try again');
  assert.strictEqual(Arc23.parse(source).rels[0].b, 'api');
  assert.match(source, /child -> api/);
});

test('moving reports the shadowed first segment rather than its nested target', () => {
  const source = `s = system "Root" {
  b = service "Target"
}
worker = service "Worker" {
  child = service "Child"
  child -> s.b
}
root = system "Destination" {
  s = service "Shadow"
}`;
  assert.throws(() => Arc23.moveBox(source, 'worker', 'root'), error => {
    assert.strictEqual(error.key, 'error.moveNameConflict');
    assert.deepStrictEqual(error.values, { target: 's', shadow: 'root.s' });
    assert.strictEqual(error.m, 'could not move this element: "s" is hidden by "root.s". Rename one of these elements and try again');
    return true;
  });
});

test('copying chooses a free name when a renamed box would be hidden inside another copy', () => {
  const source = `s = system "S" {
  a = system "First" {
    a2 = service "Shadow"
    child = service "Child"
    child -> t.a
  }
}
t = system "T" {
  a = service "Second"
}`;
  const copied = Arc23.copyBoxes(source, ['s.a', 't.a']);
  const result = Arc23.parse(copied);
  assert.strictEqual(result.rels[0].a, 'a.child');
  assert.strictEqual(result.nodes.get(result.rels[0].b).title, 'Second');
  assert.strictEqual(result.rels[0].b, 'a3');
});

test('copying resolves multiple shadowed names and drops references outside the selection', () => {
  const source = `s = system "S" {
  a = system "First" {
    a2 = service "Shadow 2"
    a3 = service "Shadow 3"
    child = service "Child"
    child -> t.a
    child -> u.a
    child -> outside
  }
}
t = system "T" {
  a = service "Second"
}
u = system "U" {
  a = service "Third"
}
outside = service "Outside"`;
  const result = Arc23.parse(Arc23.copyBoxes(source, ['s.a', 't.a', 'u.a']));
  assert.deepStrictEqual(result.rels.map(r => [r.a, r.b]), [['a.child', 'a4'], ['a.child', 'a5']]);
  assert.deepStrictEqual(result.rels.map(r => result.nodes.get(r.b).title), ['Second', 'Third']);
});

test('pasting picks a free name when a new box would hide an existing top-level reference', () => {
  const source = `api = service "Top API"
root = system "Root" {
  worker = service "Worker"
  worker -> api
}`;
  const pasted = Arc23.pasteBoxes(source, 'api = service "New API"\n', 'root');
  assert.deepStrictEqual(pasted.ids, ['root.api2']);
  assert.strictEqual(Arc23.parse(pasted.src).rels[0].b, 'api');
});

test('pasting an external box avoids a name hidden at the destination', () => {
  const source = `s = system "S" {
  m = web "Local"
  k = web "Target"
}`;
  const clip = 'j = web "J"\nm = external "Outside"\nj -> m\n';
  const pasted = Arc23.pasteBoxes(source, clip, 's.k');
  assert.deepStrictEqual(pasted.ids, ['s.k.j', 'm2']);
  const result = Arc23.parse(pasted.src);
  assert.deepStrictEqual([result.rels[0].a, result.rels[0].b], ['s.k.j', 'm2']);
});

test('pasting retries a free top-level name hidden inside another pasted box', () => {
  const source = 'api = external "Existing"\ns = system "S"';
  const clip = `api = external "Pasted"
worker = service "Worker" {
  api2 = service "Local"
  child = service "Child"
  child -> api
}`;
  const pasted = Arc23.pasteBoxes(source, clip, 's');
  assert.deepStrictEqual(pasted.ids, ['api3', 's.worker']);
  const relation = Arc23.parse(pasted.src).rels[0];
  assert.deepStrictEqual([relation.a, relation.b], ['s.worker.child', 'api3']);
});

test('pasting renames a shadow inside an external box to reach the destination', () => {
  const source = 's = system "Destination"';
  const clip = `ex = external "External" {
  s = service "Shadow"
  child = service "Child"
  child -> b
}
b = service "Target"`;
  const pasted = Arc23.pasteBoxes(source, clip, 's');
  const result = Arc23.parse(pasted.src);
  assert.strictEqual(result.nodes.get('ex.s2').title, 'Shadow');
  assert.deepStrictEqual([result.rels[0].a, result.rels[0].b], ['ex.child', 's.b']);
});

test('pasting preserves nested references, hints, comments and existing links when renaming shadows', () => {
  const source = `global = service "Global"
s = system "Destination" {
  old = service "Old"
  other = service "Other"
  old -> other "Existing" // existing link
  old -> global "External existing" // external existing link
  old right-of other // existing hint
}`;
  const clip = `ex = external "External" { // external comment
  s = system "Shadow" { // shadow comment
    leaf = service "Leaf"
  }
  s2 = service "Reserved"
  group = system "Group" {
    s = service "Inner shadow"
    child = service "Child"
    child -> b "Nested link" // link comment
    s right-of child // hint comment
  }
  s -> group.child "Shadow link"
  group.child -> s.leaf "Leaf link" // leaf comment
  s right-of group, s2 own-row // outer hint
}
b = service "Target"`;
  const pasted = Arc23.pasteBoxes(source, clip, 's');
  const result = Arc23.parse(pasted.src);
  assert.deepStrictEqual(pasted.ids, ['ex', 's.b']);
  assert.strictEqual(result.nodes.get('ex.s4.leaf').title, 'Leaf');
  assert.strictEqual(result.nodes.get('ex.group.s3').title, 'Inner shadow');
  assert.deepStrictEqual(result.rels.map(r => [r.a, r.b, r.label]), [
    ['s.old', 's.other', 'Existing'],
    ['s.old', 'global', 'External existing'],
    ['ex.group.child', 's.b', 'Nested link'],
    ['ex.s4', 'ex.group.child', 'Shadow link'],
    ['ex.group.child', 'ex.s4.leaf', 'Leaf link'],
  ]);
  assert.deepStrictEqual(result.hints.map(h => [h.x, h.y, h.ys, h.side, h.own, h.scope]), [
    ['s.old', 's.other', [], 'right', false, 's'],
    ['ex.group.s3', 'ex.group.child', [], 'right', false, 'ex.group'],
    ['ex.s4', 'ex.group', ['ex.s2'], 'right', true, 'ex'],
  ]);
  for (const comment of ['external comment', 'shadow comment', 'link comment', 'hint comment', 'outer hint', 'existing link', 'existing hint'])
    assert.ok(pasted.src.includes('// ' + comment));
});

test('pasting rewrites references rather than relying on a globally unique suffix', () => {
  const source = `root = system "Root" {
  worker = service "Worker"
}`;
  const clip = `service = system "Service" {
  api = service "API"
}
web = service "Web"
web -> service.api`;
  const pasted = Arc23.pasteBoxes(source, clip, 'root');
  const result = Arc23.parse(pasted.src);
  assert.deepStrictEqual([result.rels[0].a, result.rels[0].b], ['root.web', 'root.service.api']);
  assert.match(pasted.src, /web -> service\.api/);
});

test('a component takes no new box, and an older model with boxes inside one still reads and saves', () => {
  const { parse, takesBoxes, movesTooDeep, pastesTooDeep, moveBox } = Arc23,
    model = parse(`a = system "A" {
  b = service "B" {
    c = service "C" {
      d = service "D" {
        e = service "E"
      }
    }
    f = service "F"
  }
  g = service "G"
}
h = service "H" {
  i = service "I"
}
p = person "P"
`);
  assert.ok(model.nodes.has('a.b.c.d.e'), 'the parser reads it');
  assert.deepEqual(['', 'a', 'a.b', 'a.b.c', 'a.b.c.d'].map(takesBoxes), [true, true, true, false, false]);
  const moves = (id, to) => movesTooDeep(model, id, to);
  assert.equal(moves('a.b.f', 'a.b.c'), true, 'into a component');
  assert.equal(moves('h', 'a.b'), true, 'a box whose inside would be too deep');
  assert.equal(moves('h', 'a'), false);
  assert.equal(moves('a.g', 'a.b'), false);
  assert.equal(moves('a.b.c', 'a.g'), true, 'the same depth in another container');
  assert.equal(moves('a.b.c.d.e', 'a.b.c'), true, 'out of one component into another');
  assert.equal(moves('a.b.c.d', 'a.b'), false, 'the way out of an older model: less deep than before');
  assert.equal(moves('a.b', ''), false, 'less deep than before');
  const pastes = (clip, to) => pastesTooDeep(model, clip, to);
  assert.equal(pastes('x = service "X"', 'a.b'), false);
  assert.equal(pastes('x = service "X"\r\ny = service "Y"', 'a.b.c'), true);
  assert.equal(pastes('x = service "X" {\n  y = service "Y"\n}', 'a.b'), true);
  assert.equal(pastes('x = service "X" {\n  y = service "Y"\n}', 'a'), false);
  assert.equal(pastes('x = person "X"', 'a.b.c'), false, 'a person goes to the Overview');
  assert.ok(moveBox('a = system "A" {\n  b = service "B"\n}\n', 'a.b', '').src);
});

test('duplicate: each copy goes to the owner of its original, people and external systems to the top', () => {
  const src = 'u = person "U"\ns = system "S" {\n  a = web "A"\n  a -> t.b "One"\n}\nt = system "T" {\n  b = web "B"\n  m = external "M"\n}\nu -> s.a "Two"\n',
    { ids, src: text } = Arc23.duplicateBoxes(src, ['t.b', 'u', 's.a', 't.m']),
    model = Arc23.parse(text);
  assert.deepEqual([...ids].sort(), ['m', 's.a2', 't.b2', 'u2']);
  assert.deepEqual(model.rels.map(r => [r.a, r.b, r.label] + '').sort(), ['s.a,t.b,One', 's.a2,t.b2,One', 'u,s.a,Two', 'u2,s.a2,Two']);
  const deep = Arc23.parse('a = system "A" {\n  b = web "B" {\n    c = component "C" {\n      d = web "D"\n    }\n  }\n}\n');
  assert.deepEqual(['a', 'a.b', 'a.b.c', 'a.b.c.d'].map(id => Arc23.duplicatesTooDeep(deep, [id])), [true, true, true, true]);
  const well = Arc23.parse('a = system "A" {\n  b = web "B" {\n    c = component "C"\n  }\n}\n');
  assert.deepEqual(['a', 'a.b', 'a.b.c'].map(id => Arc23.duplicatesTooDeep(well, [id])), [false, false, false]);
});

test('an empty container takes its first component with all that it has, and only what may be one', () => {
  const { parse, moveBox, movesTooDeep } = Arc23,
    source = `s = system "Store" {
  api = lambda "API" "Takes orders" // the entry
  pay = service "Pay" "Charges" "Go" { // the money
    metadata {
      squad: "Core"
    }
  }
  full = service "Full" {
    part = service "Part"
  }
  db = database "Orders"
  api -> pay "Charges with" "HTTPS" // on time
  pay --> full.part "Tells"

  direction vertical
  pay below api
  db right-of pay
  full below db
}
pay = service "Other"
pay -> s.pay "Asks"
pay below s
`,
    model = parse(source),
    moved = moveBox(source, 's.pay', 's.api'),
    after = parse(moved.src),
    renamed = id => (id === 's.pay' ? moved.id : id),
    links = (m, f) => m.rels.map(r => [f(r.a), f(r.b), r.dash, r.label, r.tech] + '').sort(),
    hints = m => m.hints.map(d => [d.scope, d.x, d.side, d.y] + '');
  assert.equal(moved.id, 's.api.pay');
  assert.equal(moved.links, 3);
  assert.deepEqual(after.nodes.get(moved.id).metadata, model.nodes.get('s.pay').metadata);
  assert.equal(after.nodes.get(moved.id).kind, 'service');
  assert.deepEqual(links(after, id => id), links(model, renamed));
  // the two positions about it are of its old place; the others stay
  assert.equal(moved.hints, 2);
  assert.deepEqual(hints(after), hints(model).filter(h => !h.includes('s.pay')));
  for (const comment of ['// the entry', '// the money', '// on time']) assert.equal(moved.src.split(comment).length, 2, comment);
  assert.throws(() => moveBox(source, 's', 's.api'), error => error.key === 'error.insideItself');
  assert.equal(movesTooDeep(model, 's.pay', 's.api'), false);
  assert.equal(movesTooDeep(model, 's.full', 's.api'), true, 'it has a component inside');
  assert.equal(movesTooDeep(model, 's.pay', 's.full.part'), true, 'a component takes nothing');
});
