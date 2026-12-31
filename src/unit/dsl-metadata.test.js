const test = require('node:test'),
  assert = require('node:assert'),
  { Arc23 } = require('./helpers.js');

const WITH_METADATA = `title "Payments"
pay = system "Payments" {
  api = cloudrun "Payments API" {
    metadata {
      squad: "Pagamentos"  // who answers for it
      cost: "R$ 1.000.000"
      tags: "pci", "critical"
      constructor: "a // b"
    }
  }
  db = database "Orders" {
    metadata {
      toString: ""
    }
  }
  api -> db "Reads and writes the" "JDBC"
  db below api
}
user = person "User"
user -> pay.api "Uses the"
`;

// the same model without the blocks, and without the braces that only held them
const NO_METADATA = WITH_METADATA.replace(/\n +metadata \{[^}]*\}/g, '').replace(/ \{\n +\}/g, '');

const shown = model => [...model.nodes.values()].map(n => [n.id, n.kind, n.title, n.kids, n.tech]);

test('metadata are read in the order of the text, a text for one value and a list for more', () => {
  const { nodes, rels, hints } = Arc23.parse(WITH_METADATA),
    { metadata } = nodes.get('pay.api');
  assert.deepEqual(Object.keys(metadata), ['squad', 'cost', 'tags', 'constructor']);
  assert.equal(metadata.squad, 'Pagamentos');
  assert.equal(metadata.cost, 'R$ 1.000.000');
  assert.deepEqual(metadata.tags, ['pci', 'critical']);
  assert.equal(metadata.constructor, 'a // b');
  assert.equal(nodes.get('pay.db').metadata.toString, '');
  assert.equal(nodes.get('user').metadata, undefined);
  assert.deepEqual([rels.length, hints.length], [2, 1]);
  assert.deepEqual(shown(Arc23.parse(WITH_METADATA)), shown(Arc23.parse(NO_METADATA)));
  assert.equal(Arc23.parse('metadata = web "P"\nq = web "Q"\nmetadata -> q').rels.length, 1);
  assert.throws(() => Arc23.parse('a = web "A" {\n  props {\n    key: "value"\n  }\n}'), e => e.line === 2);
  assert.equal(Arc23.parse('props = web "P"').nodes.has('props'), true);
});

test('a wrong metadata block says the line and what was expected', () => {
  const at = (inside, line, key, values) =>
    assert.throws(() => Arc23.parse(`a = web "A" {\n  metadata {\n${inside}\n  }\n}`), e => {
      assert.deepEqual([e.line, e.key], [line, key]);
      if (values) assert.deepEqual(e.values, values);
      return true;
    });
  at('squad: Pagamentos', 3, 'error.metadataValue', { name: 'squad' });
  at('squad: "A" "B"', 3, 'error.metadataValue');
  at('squad: "A",', 3, 'error.metadataValue');
  at('equipe técnica: "A"', 3, 'error.metadataKey', { name: 'equipe técnica' });
  at('a: "1"\na: "2"', 4, 'error.metadataKeyTwice', { name: 'a', line: 3 });
  at('x = web "X"', 3, 'error.metadataLine');
  at('a -> b', 3, 'error.metadataLine');
  at('b below a', 3, 'error.metadataLine');
  assert.throws(() => Arc23.parse('a = web "A" {\n metadata {\n }\n metadata {\n }\n}'), { line: 4, key: 'error.metadataTwice' });
  assert.throws(() => Arc23.parse('metadata {\n}'), { line: 1, key: 'error.metadataOutside' });
  for (const open of ['metadata { k: "x" }', 'Metadata {', 'metadata {}'])
    assert.throws(() => Arc23.parse(`a = web "A" {\n ${open}\n}`), { line: 2, key: 'error.metadataOpen' });
  assert.throws(() => Arc23.parse('a = web "A" {\n metadata {'), { line: 2, key: 'error.missingBrace' });
});

test('a box with only metadata gives the same images, in every style, and no level of its own', () => {
  const [a, b] = [WITH_METADATA, NO_METADATA].map(Arc23.parse);
  assert.deepEqual(Arc23.levelsOf(a), Arc23.levelsOf(b));
  for (const style of Object.keys(Arc23.STYLES))
    for (const level of Arc23.levelsOf(a))
      assert.equal(Arc23.renderSvg(a, level, 'auto', style), Arc23.renderSvg(b, level, 'auto', style), `${style} ${level}`);
});

const metadataOf = (src, id) => JSON.stringify(Arc23.parse(src).nodes.get(id).metadata);

test('metadata go along on copy, paste, move and change of cloud, and the braces stay right', () => {
  const api = metadataOf(WITH_METADATA, 'pay.api');
  const clip = Arc23.copyBoxes(WITH_METADATA, ['pay.api']),
    pasted = Arc23.pasteBoxes(WITH_METADATA, clip, 'pay');
  assert.equal(metadataOf(pasted.src, pasted.ids[0]), api);
  assert.equal(metadataOf(pasted.src, 'pay.api'), api);
  // into a box that only has metadata, and out to the top
  const into = Arc23.moveBox(WITH_METADATA, 'pay.api', 'pay.db');
  assert.equal(metadataOf(into.src, 'pay.db.api'), api);
  assert.equal(metadataOf(into.src, 'pay.db'), metadataOf(WITH_METADATA, 'pay.db'));
  assert.ok(into.src.indexOf('toString') < into.src.indexOf('api = '), 'metadata stay first');
  const out = Arc23.moveBox(into.src, 'pay.db.api', '');
  assert.equal(metadataOf(out.src, out.id), api);
  assert.equal(metadataOf(out.src, 'pay.db'), metadataOf(WITH_METADATA, 'pay.db'));
  const inner = Arc23.pasteBoxes(WITH_METADATA, 'x = web "X"\n', 'pay.db');
  assert.ok(inner.src.indexOf('toString') < inner.src.indexOf('x = web'), 'metadata stay first');
  const cloud = Arc23.convertCloud(WITH_METADATA, 'aws').src;
  assert.notEqual(cloud, WITH_METADATA);
  assert.equal(metadataOf(cloud, 'pay.api'), api);
});

test('adding, changing and deleting metadata writes only its lines', () => {
  const start = 'a = web "A"  // note\nb = web "B"\n';
  const added = Arc23.addMetadata(start, 'a', 'squad', ['X']);
  assert.equal(added, 'a = web "A" { // note\n  metadata {\n    squad: "X"\n  }\n}\nb = web "B"\n');
  const two = Arc23.addMetadata(added, 'a', 'tags', ['p', 'q']);
  assert.match(two, /squad: "X"\n    tags: "p", "q"\n  \}/);
  assert.match(Arc23.setMetadata(two, 'a', 'tags', ['q']), /\n    tags: "q"\n/);
  assert.match(Arc23.renameMetadata(two, 'a', 'tags', 'labels'), /\n    labels: "p", "q"\n/);
  const one = Arc23.setMetadata(two, 'a', 'squad', []);
  assert.equal(metadataOf(one, 'a'), '{"tags":["p","q"]}');
  assert.equal(Arc23.setMetadata(one, 'a', 'tags', []), 'a = web "A" { // note\n}\nb = web "B"\n');
  // the comments of the block stay, and the one of a line stays with it
  const commented = 'a = web "A" {\n  metadata {\n    // why\n    k: "1" // one\n  }\n  c = web "C"\n}';
  assert.match(Arc23.setMetadata(commented, 'a', 'k', ['2']), /k: "2"  \/\/ one/);
  assert.equal(Arc23.setMetadata(commented, 'a', 'k', []), 'a = web "A" {\n    // why\n  c = web "C"\n}');
  const framed = 'a = web "A" {\n  metadata { // of the team\n    k: "1"\n  } // end\n}';
  assert.equal(Arc23.setMetadata(framed, 'a', 'k', []), 'a = web "A" {\n  // of the team\n  // end\n}');
  // a box that was already open gets the block before what it holds
  assert.equal(
    Arc23.addMetadata('a = web "A" {\n  c = web "C"\n}', 'a', 'k', ['1']),
    'a = web "A" {\n  metadata {\n    k: "1"\n  }\n  c = web "C"\n}',
  );
});

test('a key changes places with its neighbor, with its values and comments, and no other line changes', () => {
  const block = inside => `a = web "A" {\n  metadata { // of the team\n${inside}\n  } // end\n  // of c\n  c = web "C"\n}\n`,
    move = (inside, key, by, id = 'a') => Arc23.moveMetadata(block(inside), id, key, by),
    one = '    // why\n    // and since when\n    one: "1", "2"   // at the end',
    two = '\ttwo :"a // b"',
    three = '      three: ""  // last';

  assert.equal(move([one, two, three].join('\n'), 'one', 1), block([two, one, three].join('\n')));
  assert.equal(move([one, two, three].join('\n'), 'two', -1), block([two, one, three].join('\n')));
  assert.equal(move([two, one, three].join('\n'), 'three', -1), block([two, three, one].join('\n')));
  // a blank line, and a comment that touches no key below it, stay where they are
  const gap = '\n    // of nobody\n   ',
    around = ['', '    // first of all', '', '%', '    // below', ''].join('\n');
  assert.equal(move([one, gap, two].join('\n'), 'two', -1), block([two, gap, one].join('\n')));
  assert.equal(move(around.replace('%', [one, two].join('\n')), 'one', 1), block(around.replace('%', [two, one].join('\n'))));
  // there and back is the same text
  const mixed = [one, gap, two, three].join('\n'),
    there = move(mixed, 'one', 1);
  assert.equal(Arc23.moveMetadata(there, 'a', 'one', -1), block(mixed));

  // the ends, one key only, a key that is not there and a box without metadata
  for (const [inside, key, by, id] of [[one, 'one', -1], [one, 'one', 1], [mixed, 'one', -1], [mixed, 'three', 1], [mixed, 'four', 1], [mixed, 'one', 1, 'a.c']])
    assert.equal(move(inside, key, by, id), block(inside));
  // a text with an error is not written
  for (const wrong of ['one: "1"\none: "2"', 'one: "1"\nwhat is this\ntwo: "2"'])
    assert.throws(() => move(wrong, 'one', 1), { line: 4 });

  // the ends of the lines go with them
  const crlf = s => s.replace(/\n/g, '\r\n');
  assert.equal(Arc23.moveMetadata(crlf(block(mixed)), 'a', 'one', 1), crlf(there));
});

test('a key moves only in the metadata of its own box, with other boxes inside and beside it', () => {
  const text = (outer, inner) => `s = system "S" {
  metadata {
    ${outer}
  }
  a = web "A" {
    metadata {
      ${inner}
    }
  }
  b = web "B" {
    metadata {
      x: "5"
      y: "6"
    }
  }
}`,
    first = text('x: "1"\n    y: "2"', 'x: "3"\n      y: "4"');
  assert.equal(Arc23.moveMetadata(first, 's', 'x', 1), text('y: "2"\n    x: "1"', 'x: "3"\n      y: "4"'));
  const moved = Arc23.moveMetadata(first, 's.a', 'y', -1);
  assert.equal(moved, text('x: "1"\n    y: "2"', 'y: "4"\n      x: "3"'));
  assert.deepEqual(Object.keys(Arc23.parse(moved).nodes.get('s.a').metadata), ['y', 'x']);
});
