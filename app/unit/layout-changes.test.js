// What changed between two texts, and the level where Undo and Redo show it.
const test = require('node:test'),
  assert = require('node:assert'),
  { Arc23 } = require('./helpers.js');

const { parse, whereChanged, modelChanges, matchBoxes } = Arc23;

const TEXT = `title "Bank"
p = person "Buyer"
s = system "Store" {
  api = service "API" "Answers" {
    a = component "A"
    b = component "B"
    a -> b "Calls"
  }
  db = database "Data"
  api -> db "Reads"
}
o = system "Other" {
  k = service "Keeper"
}
atm = system "ATM"
p -> atm "Takes money"
p -> s.api "Asks"
o.k -> s.db "Copies"
domain "Money": atm
`;

// each: what changes, the text taken off or changed, the new one, and the level shown from each open one
const CASES = [
  ['a box that no other level shows', 'atm = system "ATM"\n', 'atm = system "ATM"\nnew = system "New"\n', { '': '', s: '', 's.api': '', o: '' }],
  ['a box inside', '  db = database "Data"\n', '  db = database "Data"\n  q = queue "Jobs"\n', { '': 's', s: 's', 's.api': 's', o: 's' }],
  ['a box seen from another level', 'p = person "Buyer"', 'p = person "Client"', { '': '', s: 's', 's.api': 's.api', o: '' }],
  ['a type', 'k = service', 'k = worker', { '': 'o', s: 'o', 's.api': 'o', o: 'o' }],
  ['the title of the open box, in its frame', 'o = system "Other"', 'o = system "Others"', { '': '', s: 's', 's.api': '', o: 'o' }],
  ['a description, which a frame does not have', '"API" "Answers"', '"API" "Says"', { '': 's', s: 's', 's.api': 's', o: 's' }],
  ['metadata', '  k = service "Keeper"\n', '  k = service "Keeper" {\n    metadata {\n      squad: "Core"\n    }\n  }\n', { '': 'o', o: 'o', 's.api': 'o' }],
  ['a connection inside', 'a -> b "Calls"', 'a -> b "Uses"', { '': 's.api', s: 's.api', o: 's.api' }],
  ['a connection between systems', 'o.k -> s.db "Copies"', 'o.k --> s.db "Copies"', { '': '', s: 's', o: 'o', 's.api': '' }],
  ['a position', '  api -> db "Reads"', '  api -> db "Reads"\n  db below api', { '': 's', s: 's', o: 's' }],
  ['a direction', '  api -> db "Reads"', '  direction vertical\n  api -> db "Reads"', { '': 's', s: 's', o: 's' }],
  ['a domain', '"Money": atm', '"Money": atm, o', { '': '', s: '', o: '' }],
  ['the order of boxes with no connection', '  db = database "Data"\n  api -> db', '  one = worker "One"\n  two = worker "Two"\n  db = database "Data"\n  api -> db', { '': 's', s: 's' }],
];

for (const [name, from, to, levels] of CASES)
  test(`${name}: the level that shows it, in undo and in redo`, () => {
    assert.ok(TEXT.includes(from));
    const a = parse(TEXT),
      b = parse(TEXT.replace(from, to));
    for (const [open, level] of Object.entries(levels)) {
      assert.equal(whereChanged(a, b, open)?.level, level, `redo from "${open}"`);
      assert.equal(whereChanged(b, a, open)?.level, level, `undo from "${open}"`);
    }
  });

test('what the drawing does not have is no change', () => {
  const a = parse(TEXT);
  for (const text of [
    TEXT,
    TEXT + '\n\n// a note\n',
    TEXT.replace('p = person', '  p   =  person'),
    TEXT.replace('title "Bank"', 'title "Another"'),
    // only the name in the code, of a box with others inside and connections
    TEXT.replace('s = system', 'shop = system').replaceAll('s.', 'shop.'),
    TEXT.replace('a = component', 'x = component').replace('a -> b', 'x -> b'),
    // no level draws a connection of a box to itself
    TEXT + 's.db -> s.db\n',
  ])
    assert.equal(whereChanged(a, parse(text), 's'), null, text);
});

test('a connection between a box and what is inside it is in the level of that box', () => {
  const a = parse(TEXT),
    b = parse(TEXT + 's -> s.db\n');
  for (const open of ['s', '', 'o']) {
    assert.equal(whereChanged(a, b, open).level, 's');
    assert.equal(whereChanged(b, a, open).level, 's');
  }
});

test('several levels: stays when a part shows, or else goes to the highest one', () => {
  const a = parse(TEXT),
    b = parse(TEXT.replace('"Keeper"', '"Keepers"').replace('a = component "A"', 'a = component "AA"'));
  assert.equal(whereChanged(a, b, 's.api').level, 's.api');
  assert.equal(whereChanged(a, b, 'o').level, 'o');
  assert.equal(whereChanged(a, b, '').level, 'o');
  const c = parse(TEXT.replace('"Keeper"', '"Keepers"').replace('"Other"', '"Others"'));
  assert.equal(whereChanged(a, c, 's.api').level, '');
});

test('a box that is gone with all that had it: the closest level that there still is', () => {
  const a = parse(TEXT),
    b = parse(TEXT.replace(/ {2}api = service[^]*?\n {2}\}\n/, '  api = service "API" "Answers"\n')),
    c = parse('s = system "Store"\nx = system "X" {\n  y = service "Y"\n}\n');
  assert.equal(whereChanged(a, b, 'o').level, 's.api');
  assert.equal(whereChanged(a, c, '').level, '');
  // one that can not be open any more
  const d = parse('p = person "P" {\n  q = component "Q"\n}\nx = system "X" {\n  y = service "Y"\n}\n'),
    e = parse('p = person "P" {\n}\nx = system "X" {\n  y = service "Y"\n}\n');
  assert.equal(whereChanged(d, e, 'x', { canOpen: n => !!n && n.kids > 0 }).level, '');
});

// both ways: undo and redo
const both = (a, b, open) => [whereChanged(parse(a), parse(b), open), whereChanged(parse(b), parse(a), open)].map(x => x && x.level);

test('the type and the technology of the open box: seen only in a style that writes them in the frame', () => {
  const to = TEXT.replace('"API" "Answers"', '"API" "Answers" "Java"'),
    [a, b] = [parse(TEXT), parse(to)];
  for (const [style, level] of [['c4', 's.api'], ['sketch', 's']]) {
    const draw = (model, l) => Arc23.paint(Arc23.compose(model, l, 1200, 750, 'auto', style), model, l, false);
    for (const [from, next] of [[a, b], [b, a]]) assert.equal(whereChanged(from, next, 's.api', { draw }).level, level, style);
  }
});

const ORDERED = 's = system "S" {\n  a = service "A"\n  b = service "B"\n  c = service "C"\n}\n';
test('the order of the boxes and a direction count only when they change the drawing', () => {
  assert.deepEqual(both(ORDERED, ORDERED.replace(/( {2}a = .*\n)( {2}b = .*\n)/, '$2$1') + 'x = system "X"\n', ''), ['', '']);
  // in the drawing of a level with connections, the order of the lines may change nothing
  const swapped = TEXT.replace('    a = component "A"\n    b = component "B"\n', '    b = component "B"\n    a = component "A"\n');
  assert.notEqual(swapped, TEXT);
  assert.deepEqual(both(TEXT, swapped, 'o'), [null, null]);
  assert.deepEqual(both(ORDERED, ORDERED.replace(/( {2}a = .*\n)( {2}b = .*\n)/, '$2$1'), ''), ['s', 's']);
  const scene = Arc23.compose(parse(TEXT), 's.api'),
    way = ['vertical', 'horizontal'][+scene.horizontal],
    written = d => TEXT.replace('    a -> b', `    direction ${d}\n    a -> b`);
  assert.deepEqual(both(TEXT, written(way), 'o'), [null, null]);
  assert.deepEqual(both(TEXT, written(way === 'vertical' ? 'horizontal' : 'vertical'), 'o'), ['s.api', 's.api']);
});

const JOINED = 'p = person "P"\ns = system "S" {\n  a = service "A"\n  b = service "B"\n}\nz = system "Z" {\n  q = service "Q"\n}\np -> s.a "A"\np -> s.b "B"\n';
test('connections joined in one arrow: what counts is what the arrow shows', () => {
  // the order changes which text it shows, in the Overview and not inside
  const swapped = JOINED.replace('p -> s.a "A"\np -> s.b "B"', 'p -> s.b "B"\np -> s.a "A"');
  assert.deepEqual(both(JOINED, swapped, 'z'), ['', '']);
  assert.deepEqual(both(JOINED, swapped, ''), ['', '']);
  // a text hidden in "+1": the level that writes it
  const hidden = JOINED.replace('"B"\n', '"B"\n').replace('p -> s.b "B"', 'p -> s.b "Bee"');
  assert.deepEqual(both(JOINED, hidden, ''), ['s', 's']);
  assert.deepEqual(both(JOINED, hidden, 'z'), ['s', 's']);
  // one more, or one less: the count is in the arrow
  assert.deepEqual(both(JOINED, JOINED + 'p -> s.b "C"\n', ''), ['', '']);
  // a text that no level writes: the arrow that has it
  const deep = 's = system "S" {\n  a = service "A"\n}\nz = system "Z" {\n  q = service "Q"\n}\ns.a -> z.q "1"\ns.a -> z.q "2"\n';
  assert.deepEqual(both(deep, deep.replace('"2"', '"3"'), 'z'), ['z', 'z']);
  assert.deepEqual(both(deep, deep.replace('"2"', '"3"'), ''), ['', '']);
});

test('a box that lost its position is where it is now, and a box that is gone where it was', () => {
  const a = parse(TEXT.replace('  api -> db', '  pay = service "Pay"\n  db below api\n  api -> db')),
    b = parse(TEXT.replace('  api -> db', '  db below pay\n  pay = service "Pay"\n  api -> db')),
    { changes } = whereChanged(a, b, 's');
  assert.deepEqual(changes.filter(c => c.gone), []);
  assert.ok(changes.every(c => c.box === 's.db'));
  assert.deepEqual(whereChanged(b, parse(TEXT), 's').changes.filter(c => c.gone).map(c => c.box), ['s.pay']);
});

test('boxes with another name in the code are the same ones, also when two change names', () => {
  const to = TEXT.replace('o = system', 'other = system').replace('o.k', 'other.keep').replace('k = service', 'keep = service'),
    match = matchBoxes(parse(TEXT), parse(to));
  assert.equal(match.get('o'), 'other');
  assert.equal(match.get('o.k'), 'other.keep');
  assert.equal(whereChanged(parse(TEXT), parse(to), 'other'), null);
  const exchanged = JOINED.replace('a = service "A"', 'b = service "A"').replace('b = service "B"', 'a = service "B"').replace('s.a "A"', 's.x "A"').replace('s.b "B"', 's.a "B"').replace('s.x', 's.b');
  assert.equal(matchBoxes(parse(JOINED), parse(exchanged)).get('s.a'), 's.b');
  assert.equal(whereChanged(parse(JOINED), parse(exchanged), ''), null);
});

test('the same line twice counts as two', () => {
  const a = parse(TEXT),
    b = parse(TEXT + 'p -> atm "Takes money"\n');
  assert.equal(modelChanges(a, b).length, 1);
  assert.equal(modelChanges(b, a)[0].gone, true);
  assert.equal(whereChanged(b, a, 's.api').level, '');
});
