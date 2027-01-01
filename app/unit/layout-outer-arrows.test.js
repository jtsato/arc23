// The arrows between two people or systems outside the frame
const test = require('node:test'),
  assert = require('node:assert'),
  { Arc23, read, MODELS, NO_EXAMPLES, NO_MODELS } = require('./helpers.js');
const { buildView, compose, countCrossings, crossesRect, parse, STYLES } = Arc23;

const WIDTH = 204,
  HEIGHT = 158,
  DIRECTIONS = ['horizontal', 'vertical'];

const linksOf = (text, level) => {
    const { nodes, outerEdges = [] } = buildView(parse(text), level);
    return { boxes: nodes.map(n => n.id), arrows: outerEdges.map(e => `${e.a} > ${e.b}: ${e.labels}`) };
  },
  drawn = (text, level, direction, style, curved) =>
    compose(parse(text), level, 1200, 750, direction, style, undefined, false, curved),
  // one with a loose box, such as a queue that the systems share, is an arrow as any other
  isOuterArrow = ({ nodes }, e) =>
    [e.a, e.b].every(id => {
      const n = nodes.find(n => n.id === id);
      return n?.ext && ['person', 'staff', 'external', 'system'].includes(n.kind);
    }),
  rectOf = ([x, y, w, h]) => [x - w, y - h, x + w, y + h],
  meet = (a, b) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];

// what no arrow between two outer boxes does: go over a box, a text or the frame, or have its text over any of them
function assertClear(scene, at) {
  const { nodes, edges, frame, labelBoxes } = scene,
    written = edges.filter(e => e.text.length),
    textOf = e => rectOf(labelBoxes[written.indexOf(e)]),
    outer = edges.filter(e => isOuterArrow(scene, e));
  assert.ok(outer.length, `${at}: there is one`);
  for (const e of outer) {
    const name = `${at}: ${e.a} > ${e.b}`;
    for (const n of nodes) {
      const box = [n.x, n.y, n.x + WIDTH, n.y + HEIGHT];
      if (![e.a, e.b].includes(n.id)) assert.ok(!crossesRect(e.pts, box), `${name} over ${n.id}`);
      if (e.text.length) assert.ok(!meet(textOf(e), box), `the text of ${name} over ${n.id}`);
    }
    if (frame) {
      assert.ok(!crossesRect(e.pts, frame), `${name} over the frame`);
      if (e.text.length) assert.ok(!meet(textOf(e), frame), `the text of ${name} over the frame`);
    }
    for (const q of written) {
      if (q === e) continue;
      assert.ok(!crossesRect(e.pts, textOf(q)), `${name} over the text of ${q.a} > ${q.b}`);
      if (e.text.length) assert.ok(!meet(textOf(e), textOf(q)), `the text of ${name} over the one of ${q.a} > ${q.b}`);
    }
  }
  return outer;
}

test('the examples show the connections between two people or systems outside the frame', { skip: NO_EXAMPLES }, () => {
  assert.deepEqual(linksOf(read('../examples/internet-banking.arc'), 'banking').arrows, ['ses > customer: Sends e-mails to']);
  const landscape = MODELS.find(f => f.endsWith('landscape.arc'));
  // a copy of the tool alone has no test models
  if (landscape)
    assert.deepEqual(linksOf(read(landscape), 'shop').arrows, [
      'agent > stock: Looks for a book in the',
      'stock > reader: Tells what was sent to the',
    ]);
});

test('such a connection never brings a box, and needs both to be there for another reason', () => {
  const base = 's = system "S" {\n  a = service "A"\n}\np = person "P"\ne = external "E"\nf = external "F"\np -> s.a "Uses"\ns.a -> e "Calls"\n',
    { boxes } = linksOf(base, 's');
  assert.deepEqual(linksOf(base + 'e -> f "Asks"\nf -> p "Tells"\n', 's'), { boxes, arrows: [] });
  assert.deepEqual(linksOf(base + 'e -> f "Asks"\ne -> p "Tells"\n', 's'), { boxes, arrows: ['e > p: Tells'] });
  // linked to the whole system is a reason too
  assert.deepEqual(linksOf(base + 'e -> f "Asks"\ns -> f "Warns"\n', 's').arrows, ['e > f: Asks']);
});

test('ends written deeper show as their systems, joined as any other, and two in one system show nothing', () => {
  const text =
    's = system "S" {\n  a = service "A"\n}\nt = system "T" {\n  x = service "X"\n  y = service "Y"\n  x -> y "Inside"\n}\np = person "P"\n' +
    'p -> s.a "Uses"\ns.a -> t "Calls"\nt.x -> p "Writes to"\nt.y -> p "Phones"\n';
  assert.deepEqual(linksOf(text, 's').arrows, ['t > p: Writes to +1']);
});

test('two parts of the same system beside the open one do not show their connection', () => {
  const text =
    's = system "S" {\n  a = service "A" {\n    k = component "K"\n  }\n  b = service "B"\n  c = service "C"\n  a.k -> b "Calls"\n  c -> a.k "Calls"\n  b -> c "Hidden"\n}\n' +
    'p = person "P"\ne = external "E"\np -> s.a.k "Uses"\ns.a.k -> e "Asks"\ne -> p "Shown"\n';
  assert.deepEqual(linksOf(text, 's.a').arrows, ['e > p: Shown']);
});

test('the rule of what shows outside is the one of the level, for every two boxes there', () => {
  const text =
    's = system "S" {\n  a = service "A" {\n    k = component "K"\n  }\n  b = service "B"\n  a.k -> b "Calls"\n}\n' +
    't = system "T"\nq = queue "Q"\np = person "P"\nw = staff "W"\ne = external "E"\n' +
    ['t', 'q', 'p', 'w', 'e'].map(id => `${id} -> s.a.k "Uses"\n`).join('');
  for (const [level, never] of [['s', []], ['s.a', ['q', 's.b']]]) {
    const { shows } = Arc23.outsideOf(parse(text), level),
      ids = buildView(parse(text), level).nodes.filter(n => n.ext).map(n => n.id);
    assert.equal(ids.length, level === 's' ? 5 : 6);
    for (const a of ids)
      for (const b of ids) {
        if (a === b) continue;
        const { edges, outerEdges } = buildView(parse(`${text}${a} -> ${b} "Tells"\n`), level),
          isShown = [...edges, ...outerEdges].some(e => e.a === a && e.b === b);
        assert.equal(isShown, !never.includes(a) && !never.includes(b), `${level}: ${a} > ${b}`);
        assert.equal(shows(a, b), isShown, `${level}: ${a} > ${b}, by the rule`);
      }
  }
});

test('in the examples and in the test models, the arrows outside go around everything and move nothing', { skip: NO_MODELS }, () => {
  let found = 0;
  for (const file of MODELS) {
    const text = read(file);
    for (const level of Arc23.levelsOf(parse(text))) {
      const model = parse(text),
        links = buildView(model, level).outerEdges.flatMap(e => e.rels);
      if (!links.length) continue;
      found++;
      const without = { ...model, rels: model.rels.filter(r => !links.some(q => q.line === r.line)) };
      for (const style of STYLES)
        for (const direction of ['auto', ...DIRECTIONS])
          for (const curved of [false, true]) {
            const args = [level, 1200, 750, direction, style, undefined, false, curved],
              at = `${file} ${level} ${style} ${direction}${curved ? ' curved' : ''}`,
              scene = compose(model, ...args),
              before = compose(without, ...args),
              places = s => s.nodes.map(n => [n.id, n.x, n.y]),
              outer = assertClear(scene, at);
            assert.deepEqual([places(scene), scene.frame], [places(before), before.frame], at);
            assert.deepEqual(
              scene.edges.filter(e => !outer.includes(e)).map(e => [e.pts, e.labelAt]),
              before.edges.map(e => [e.pts, e.labelAt]),
              `${at}: the other arrows`,
            );
            for (const e of outer) for (const q of before.edges) assert.equal(countCrossings(e.pts, q.pts), 0, `${at}: a crossing`);
          }
    }
  }
  assert.ok(found, 'some level has the case');
});

// a system in the middle, with outer boxes by the sides given
const around = (sides, links, inside = '') =>
  `s = system "S" {\n  a = service "A"\n  b = service "B"\n  a -> b "Calls"\n${inside}}\n` +
  sides.map((_, i) => `o${i} = external "Outer ${i}"\n`).join('') +
  sides.map((side, i) => (side === 'in' ? `o${i} -> s.a "Sends data to"\n` : `s.b -> o${i} "Asks for data from" "HTTP"\n`)).join('') +
  links.map(l => `${l} "Tells about the news to" "SMTP"\n`).join('');

const CASES = {
  'both on one side': around(['in', 'in'], ['o0 -> o1']),
  'both on the other': around(['out', 'out'], ['o1 -> o0']),
  'one on each side': around(['in', 'out'], ['o0 -> o1', 'o1 -> o0']),
  'with one between them': around(['out', 'out', 'out'], ['o0 -> o2']),
  'several at once': around(['in', 'in', 'out', 'out'], ['o0 -> o1', 'o1 -> o2', 'o2 -> o3', 'o0 -> o3', 'o0 --> o3']),
  'placed by hand': around(['in', 'out', 'out'], ['o0 -> o1', 'o2 -> o0'], '  o0 above a\n  o1 below a\n  o2 right-of o1\n'),
  'around a system with nothing inside':
    's = system "S"\np = person "P"\ne = external "E"\np -> s "Uses the"\ns -> e "Sends data to"\ne -> p "Tells about the news to"\n',
};

for (const [name, text] of Object.entries(CASES))
  test(`an arrow between outer boxes goes over no box, text or frame: ${name}`, () => {
    for (const style of STYLES)
      for (const direction of DIRECTIONS)
        for (const curved of [false, true])
          assertClear(drawn(text, 's', direction, style, curved), `${style} ${direction}${curved ? ' curved' : ''}`);
  });

test('the arrow goes around a box between its two', () => {
  for (const style of STYLES)
    for (const direction of DIRECTIONS) {
      const scene = drawn(CASES['with one between them'], 's', direction, style),
        [e] = scene.edges.filter(q => isOuterArrow(scene, q));
      assert.ok(e.elbow.length >= 4, `${style} ${direction}: it turns`);
    }
});

test('the direction of a level does not change because of an arrow outside', () => {
  for (const n of [1, 2, 3, 4]) {
    const text = around(Array.from({ length: n + 1 }, (_, i) => (i % 2 ? 'out' : 'in')), []);
    for (const style of STYLES)
      for (const [w, h] of [[1200, 750], [390, 700], [800, 700]]) {
        const horizontal = t => compose(parse(t), 's', w, h, 'auto', style).horizontal;
        assert.equal(horizontal(text + 'o0 -> o1 "Tells about the news to"\n'), horizontal(text), `${style} ${n} ${w}`);
      }
  }
});
