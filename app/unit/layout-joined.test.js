// The connections that come from inside a box, joined in one arrow in the levels above
const test = require('node:test'),
  assert = require('node:assert/strict'),
  fs = require('node:fs'),
  path = require('node:path'),
  { Arc23, TOOL, loadExports, MODEL_FOLDERS } = require('./helpers.js');

const INSIDE = 's = system "S" {\n  a = service "A"\n  b = service "B"\n  c = service "C"\n}\np = person "P"\n';
// the arrows of a level, frame included: ends, text and protocol, whether it is dashed, and the lines of its connections
const arrows = (text, level = '') => {
  const v = Arc23.buildView(Arc23.parse(text), level);
  return [...v.edges, ...v.wholeEdges].map(e => [`${e.a}${e.dash ? '-->' : '->'}${e.b}`, e.labels.join(), e.techs.join(), e.rels.map(r => r.line).join()]);
};

test('connections from inside are one arrow, with the first text and how many more there are', () => {
  assert.deepEqual(arrows(INSIDE + 'p -> s.a "Reads" "HTTPS"\np -> s.b "Writes" "gRPC"\np -> s.c "Reads"'), [
    ['p->s', 'Reads +2', 'HTTPS', '7,8,9'],
  ]);
  // equal texts count too: it is the number of connections that the panel lists
  assert.deepEqual(arrows(INSIDE + 'p -> s.a "Reads"\np -> s.b "Reads"'), [['p->s', 'Reads +1', '', '7,8']]);
  // a single one has no count
  assert.deepEqual(arrows(INSIDE + 'p -> s.a "Reads"'), [['p->s', 'Reads', '', '7']]);
});

test('the first text is the one of the first connection with a sentence, or else with a protocol', () => {
  assert.deepEqual(arrows(INSIDE + 'p -> s.a\np -> s.b "" "gRPC"\np --> s.c "Writes" "Kafka"'), [['p-->s', 'Writes +2', 'Kafka', '9,7,8']]);
  assert.deepEqual(arrows(INSIDE + 'p -> s.a\np -> s.b "" "gRPC"'), [['p->s', '+1', 'gRPC', '8,7']]);
  assert.deepEqual(arrows(INSIDE + 'p -> s.a\np --> s.b'), [['p->s', '+1', '', '7,8']]);
});

test('with a connection written between the two boxes, the arrow has its text, and joins the others with no count', () => {
  assert.deepEqual(arrows(INSIDE + 'p --> s.a "Reads" "HTTPS"\np -> s "Uses" "Web"\np -> s.b "Writes"'), [['p->s', 'Uses', 'Web', '8,7,9']]);
  // with no text, it is still the one that was written there
  assert.deepEqual(arrows(INSIDE + 'p -> s.a "Reads"\np -> s'), [['p->s', '', '', '8,7']]);
});

test('two connections written between the two boxes stay two arrows, and the first one joins the others', () => {
  assert.deepEqual(arrows(INSIDE + 'p -> s.a "Reads"\np -> s "Uses"\np --> s "Asks"\np -> s.b "Writes"'), [
    ['p->s', 'Uses', '', '8,7,10'],
    ['p-->s', 'Asks', '', '9'],
  ]);
});

test('the two directions stay apart, also when dashed and solid ones are joined', () => {
  assert.deepEqual(arrows(INSIDE + 'p -> s.a "Reads"\ns.a -> p "Tells"\np --> s.b "Writes"\ns.b --> p "Warns"'), [
    ['p->s', 'Reads +1', '', '7,9'],
    ['s->p', 'Tells +1', '', '8,10'],
  ]);
});

test('inside a level, the connections of each part stay, and the ones from inside of the outer boxes are joined', () => {
  const two = INSIDE + 't = system "T" {\n  x = service "X" {\n    k = component "K"\n  }\n  y = service "Y"\n}\n';
  const text = two + 's.a -> t.x.k "One"\ns.a -> t.y "Two"\ns.b -> t "Three"\ns -> t.x "Four"\ns -> t.y "Five"';
  // in a landscape, where the frame is the company
  assert.deepEqual(arrows(text), [['s->t', 'One +4', '', '13,14,15,16,17']]);
  // b goes to the very box that shows. Two go from the frame of the open system: with an arrow from inside to T, they are not here
  assert.deepEqual(arrows(text, 's'), [
    ['s.a->t', 'One +1', '', '13,14'],
    ['s.b->t', 'Three', '', '15'],
  ]);
  assert.deepEqual(arrows(text.replace(/s\.[ab] -> .*\n/g, ''), 's'), [['s->t', 'Four +1', '', '13,14']]);
  // the same for what is written to the whole of T
  assert.deepEqual(arrows(text, 't'), [
    ['s->t.x', 'Four', '', '16,13'],
    ['s->t.y', 'Five', '', '17,14'],
  ]);
});

test('the box of an empty level joins them as any other box', () => {
  const text = 'a = service "A"\ns = system "S" {\n  x = service "X"\n  y = service "Y"\n}\na -> s.x "Reads"\na -> s.y "Writes"';
  assert.deepEqual(arrows(text, 'a'), [['a->s', 'Reads +1', '', '6,7']]);
});

// Written between the two boxes, the same connections are not joined. The boxes are where they would be with those
test('joining arrows moves no box, with positions or without them', () => {
  const connections = to =>
    ['Reads the orders of the day', 'Writes', 'Asks for the prices', 'Sends', 'Warns'].map((s, i) => `p ${i % 2 ? '-->' : '->'} ${to[i % to.length]} "${s}" "HTTPS"`).join('\n');
  for (const position of ['', 's below p', 's right-of p', 'e left-of s'])
    for (const style of Arc23.STYLES)
      for (const direction of ['horizontal', 'vertical']) {
        const rest = `\ne = external "E"\np -> e "Calls"\ns.a -> e "Calls"\n${position}\n`,
          boxes = to => {
            const { nodes, edges } = Arc23.compose(Arc23.parse(INSIDE + rest + connections(to)), '', 1200, 750, direction, style);
            return { arrows: edges.length, places: nodes.map(n => [n.id, Math.round(n.x), Math.round(n.y)]) };
          },
          joined = boxes(['s.a', 's.b', 's.c']),
          apart = boxes(['s']);
        assert.deepEqual([joined.arrows, apart.arrows], [3, 7]);
        assert.deepEqual(joined.places, apart.places, `${style}, ${direction}, ${position}`);
      }
});

// The number may take one more line. The same text written by hand, in a single connection, says how long the arrow has to be
test('the arrow has room for its text with the number, to the frame and between two boxes', () => {
  const boxes = 's = system "S" {\n  a = service "A"\n  b = service "B"\n}\nt = system "T" {\n  x = service "X"\n  y = service "Y"\n}\n',
    FRAME = 'Reads and writes the pending entries',
    BOXES = 'Reads and writes the pending entries of the day in all of the other systems of the company and warns';
  let longer = 0;
  for (const [level, from, to, from2, to2, sentence, tech] of [
    ['s', 's', 't.x', 's', 't.y', FRAME, 'SQL'],
    ['t', 't', 's.a', 't', 's.b', FRAME, 'SQL'],
    ['', 's.a', 't.x', 's.b', 't.y', BOXES, 'SQL'],
  ])
    for (const position of ['', 't below s\n'])
      for (const style of Arc23.STYLES)
        for (const direction of ['vertical', 'horizontal']) {
          const draw = text => {
              const scene = Arc23.compose(Arc23.parse(boxes + position + text), level, 1200, 750, direction, style),
                [e] = scene.edges,
                [p, q] = [e.pts[0], e.pts.at(-1)];
              return { text: e.text.join(' '), length: Math.hypot(p[0] - q[0], p[1] - q[1]) };
            },
            joined = draw(`${from} -> ${to} "${sentence}" "${tech}"\n${from2} -> ${to2} "W"`),
            byHand = draw(`${from} -> ${to} "${sentence} +1" "${tech}"`),
            alone = draw(`${from} -> ${to} "${sentence}" "${tech}"`),
            where = `${level || 'overview'}, ${style}, ${direction}, ${position.trim()}`;
          assert.equal(joined.text, byHand.text, where);
          assert.ok(joined.length >= byHand.length - 0.5, `${where}: ${joined.length} for ${byHand.length}`);
          if (byHand.length > alone.length + 1) longer++;
        }
  assert.ok(longer > 6, `${longer} arrows that the number makes longer`);
});

test('the images say every connection of a joined arrow, and write its count', () => {
  const model = Arc23.parse(INSIDE + 'p -> s.a "Reads" "HTTPS"\np --> s.b "Writes" "Kafka"');
  for (const style of Arc23.STYLES) {
    const svg = Arc23.renderSvg(model, '', 'horizontal', style);
    assert.match(svg, /P reads S \(HTTPS\)\. P writes S \(Kafka, asynchronous\)\./);
    assert.match(svg, />Reads \+1</);
    assert.doesNotMatch(svg.replace(/<desc>.*?<\/desc>/, ''), />Writes/);
  }
});

// the one to draw.io needs a page: it is in the browser tests
test('the copy to Excalidraw has the same single arrow, with its count', () => {
  const model = Arc23.parse(INSIDE + 'p -> s.a "Reads" "HTTPS"\np -> s.b "Writes" "Kafka"'),
    { copy } = loadExports().find(x => x.id === 'excalidraw');
  for (const style of Arc23.STYLES) {
    const scene = Arc23.compose(model, '', 1200, 750, 'horizontal', style);
    scene.content = scene.bounds;
    const { elements } = JSON.parse(copy({ scene, model, level: '' }));
    assert.equal(elements.filter(e => e.type === 'arrow').length, 1, style);
    assert.ok(elements.some(e => e.type === 'text' && /Reads \+1/.test(e.text)), style);
  }
});

const pick = seed => n => (seed = (seed * 1103515245 + 12345) & 0x7fffffff, (seed >> 16) % n);
function randomModel(next) {
  const ids = [],
    lines = [];
  for (let s = 0; s < 1 + next(3); s++) {
    lines.push(`s${s} = system "S${s}" {`);
    ids.push(`s${s}`);
    for (let c = 0; c < next(4); c++) {
      lines.push(`  c${c} = service "C${c}" {`);
      ids.push(`s${s}.c${c}`);
      for (let k = 0; k < next(3); k++) {
        lines.push(`    k${k} = component "K${k}"`);
        ids.push(`s${s}.c${c}.k${k}`);
      }
      lines.push('  }');
    }
    lines.push('}');
  }
  lines.push('p = person "P"', 'q = queue "Q"', 'x = external "X"');
  ids.push('p', 'q', 'x');
  for (let r = 0; r < 14; r++) {
    const [a, b] = [ids[next(ids.length)], ids[next(ids.length)]];
    if (a === b || a.startsWith(b + '.') || b.startsWith(a + '.')) continue;
    lines.push(`${a} ${next(3) ? '->' : '-->'} ${b}${['', ' "Reads"', ' "" "HTTPS"', ' "Sends" "Kafka"'][next(4)]}`);
  }
  return lines.join('\n');
}

test('no level has two arrows from inside for the same two boxes, nor loses a connection', () => {
  const folders = MODEL_FOLDERS.map(f => path.join(TOOL, f)),
    texts = folders.flatMap(d => fs.readdirSync(d).filter(f => f.endsWith('.arc')).map(f => fs.readFileSync(path.join(d, f), 'utf8'))),
    next = pick(88);
  for (let i = 0; i < 300; i++) texts.push(randomModel(next));
  let joined = 0,
    hidden = 0;
  for (const text of texts) {
    const model = Arc23.parse(text);
    for (const level of Arc23.levelsOf(model)) {
      const { edges, wholeEdges, apart, repeated } = Arc23.buildView(model, level),
        shown = [...edges, ...wholeEdges],
        linesOf = list => list.flatMap(e => e.rels.map(r => `${e.a}>${e.b} ${r.line}`)).sort(),
        pairs = new Map();
      for (const e of shown) {
        const key = e.a + '>' + e.b;
        pairs.set(key, [...(pairs.get(key) ?? []), e]);
        if (e.rels.length > 1) joined++;
      }
      for (const [key, list] of pairs) {
        const isWritten = r => key === r.a + '>' + r.b;
        // every arrow of a pair is of one written there, or there is only one
        assert.ok(list.length === 1 || list.every(e => isWritten(e.rels[0])), `${key} in ${level || 'overview'}\n${text}`);
        assert.equal(list.length, Math.max(1, list.flatMap(e => e.rels).filter(isWritten).length), key);
      }
      // the same connections as one by one, each in one arrow. The ones to the whole level that repeat another are not there
      const isRepeated = e => repeated.has(e.a + '>' + e.b);
      hidden += repeated.size;
      assert.ok(!wholeEdges.some(isRepeated));
      assert.deepEqual(linesOf(shown), linesOf([...apart.edges, ...apart.wholeEdges.filter(e => !isRepeated(e))]));
      assert.equal(new Set(linesOf(shown)).size, linesOf(shown).length);
    }
  }
  assert.ok(joined > 200, `${joined} joined arrows`);
  assert.ok(hidden > 50, `${hidden} arrows not repeated`);
});
