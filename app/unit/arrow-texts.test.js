const test = require('node:test'),
  assert = require('node:assert'),
  { Arc23, MODELS, read } = require('./helpers.js');

// models with many arrows between few boxes, always the same ones: a number gives each one
const crowded = number => {
  const SENTENCES = [
      'Reads and writes entries in the',
      'Reads pending messages from the',
      'Tells the changes of the entries to the',
      'Publishes to',
      'Asks for the risk to the',
      'Uses',
    ],
    TECHS = ['SQL', 'AMQP', 'HTTPS, REST', 'Kafka, port 9092', ''];
  let seed = number * 7919 + 17;
  const pick = list => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return list[Math.floor((seed / 2147483648) * list.length)];
  };
  const inner = ['n0', 'n1', 'n2', 'n3', 'n4', 'n5'].slice(0, pick([3, 4, 5, 6])),
    outer = ['e0', 'e1', 'e2'].slice(0, pick([1, 2, 3])),
    all = [...inner.map(n => 'shop.' + n), ...outer],
    lines = ['shop = system "Shop" {', ...inner.map(n => `  ${n} = service "Box ${n}"`), '}'];
  lines.push(...outer.map(n => `${n} = external "Out ${n}"`));
  const connect = (a, b) => lines.push(`${a} -> ${b} "${pick(SENTENCES)}" "${pick(TECHS)}"`);
  for (let i = 0; i < inner.length * 1.4 + outer.length; i++) {
    const a = pick(all),
      b = pick(all.filter(n => n !== a));
    connect(a, b);
    if (pick([0, 1])) connect(a, b);
    if (pick([0, 0, 1])) connect(b, a);
  }
  return lines.join('\n');
};
const ALL = [
  ...MODELS.map(file => [file, read(file)]),
  ...Array.from({ length: 60 }, (_, i) => [`crowded ${i + 1}`, crowded(i + 1)]),
];

// every level of every model, in each style and direction
const eachScene = visit => {
  for (const [name, text] of ALL)
    for (const style of ['sketch', 'c4', 'c4-classic'])
      for (const direction of ['horizontal', 'vertical']) {
        const M = Arc23.parse(text);
        for (const level of Arc23.levelsOf(M))
          visit(Arc23.compose(M, level, 1200, 750, direction, style), `${name}, ${style}, ${direction}, ${level || 'overview'}`);
      }
};

// the points of a line, a pixel from one another
const dots = line =>
  line.slice(1).flatMap((q, i) => {
    const p = line[i],
      n = Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1])) || 1;
    return Array.from({ length: n + 1 }, (_, k) => [0, 1].map(j => p[j] + ((q[j] - p[j]) * k) / n));
  });
// how far the text is from a line: its middle and its nearest side
const farFrom = (line, [x, y], [w, h]) => {
  const all = dots(line),
    least = f => all.reduce((v, p) => Math.min(v, f(p)), Infinity);
  return [
    least(p => Math.hypot(p[0] - x, p[1] - y)),
    least(p => Math.hypot(Math.max(0, Math.abs(p[0] - x) - w), Math.max(0, Math.abs(p[1] - y) - h))),
  ];
};
// the arrows nearer to a text than its own. An arrow between the two is always nearer. The points are not exact
const nearer = (lines, index, at, size) => {
  const own = farFrom(lines[index], at, size);
  return lines.flatMap((line, j) => {
    if (j === index) return [];
    const other = farFrom(line, at, size);
    return other[0] < own[0] - 1 || other[1] < own[1] - 1 ? [j] : [];
  });
};

test('a text that leaves its first spot is never nearer to another arrow than to its own', () => {
  let moved = 0;
  const wrong = [];
  eachScene((scene, where) => {
    const { size, techSize, seen } = scene.style.arrows.text,
      lines = scene.edges.map(e => e.pts);
    scene.edges.forEach((e, i) => {
      if (!e.cleared || e.moved) return;
      moved++;
      const w = Math.max(...e.text.map((t, j) => Arc23.emWidth(t) * (e.isTech[j] ? techSize : size))) * (seen / 2),
        found = nearer(lines, i, e.labelAt, [w, e.text.length * 8 + e.shift.at(-1)]);
      if (found.length) wrong.push(`${where}: ${e.a} > ${e.b}`);
    });
  });
  assert.deepEqual(wrong, []);
  assert.ok(moved > 5, `only ${moved} moved`);
});
// a copy has larger letters, and more texts to move
test('a text that moves in a copy is never nearer to another arrow than to its own', () => {
  let moved = 0;
  const wrong = [];
  eachScene((scene, where) => {
    const lines = scene.edges.map(e => e.pts),
      written = scene.edges.flatMap((e, index) => {
        if (!e.text.length) return [];
        const w = Math.max(...e.text.map(t => Arc23.emWidth(t))) * 7.5;
        return [{ e, index, at: e.labelAt, size: [w, e.text.length * 9.5 + e.shift.at(-1)], gap: 0 }];
      });
    Arc23.copySpots(
      scene,
      written,
      lines.map(line => ({ line, head: 15 })),
      [],
    ).forEach((spot, i) => {
      if (!spot) return;
      moved++;
      const { e, index } = written[i];
      if (nearer(lines, index, spot.at, spot.size).length) wrong.push(`${where}: ${e.a} > ${e.b}`);
    });
  });
  assert.deepEqual(wrong, []);
  assert.ok(moved > 200, `only ${moved} moved`);
});

// the arrows whose text is over the border of the frame, by its letters
const overBorder = ({ edges, labelBoxes, frame, style }) =>
  edges
    .filter(e => e.text.length)
    .filter((e, i) => {
      const [x, y, , h] = labelBoxes[i],
        w = Arc23.inkOf(e, style.arrows.text) * style.arrows.text.seen,
        // a touch of up to 3 px is not seen, as in the random drawings
        [x0, y0, x1, y1] = [x - w + 3, y - h + 7, x + w - 3, y + h - 7],
        [left, top, right, bottom] = frame;
      return x0 < right && x1 > left && y0 < bottom && y1 > top && !(x0 >= left && x1 <= right && y0 >= top && y1 <= bottom);
    })
    .map(e => `${e.a} > ${e.b}`);
const WAYS = Arc23.STYLES.flatMap(style =>
  ['horizontal', 'vertical'].flatMap(direction => (Arc23.styleOf(style).arrows.choice ? [false, true] : [false]).map(curved => [style, direction, curved])),
);
const draw = (model, level, [style, direction, curved], onlyBoxes) =>
  Arc23.compose(model, level, 1200, 750, direction, style, undefined, onlyBoxes, curved);
const wordsOf = e => e.text.join(' ').split(' ').sort().join(' ');

test('a text with no clean spot on its arrow leaves the border of the frame, with all its words', () => {
  // in a vertical drawing, three lines are taller than the room between the frame and the outer box
  const model = Arc23.parse(
    's = system "Warehouse stock control" {\n  a = service "Reports" {\n    b = component "Ledger"\n  }\n}\nx = external "Payments"\ns.a.b --> x "Sends the orders to be paid" "JSON/HTTPS"\n',
  );
  for (const level of ['s', 's.a'])
    for (const way of WAYS) {
      const scene = draw(model, level, way);
      assert.deepEqual(overBorder(scene), [], `${level}, ${way}`);
      const [e] = scene.edges,
        isAsync = e.text.join(' ').includes('async');
      assert.equal(wordsOf(e), `Sends the orders to be paid [JSON/HTTPS${isAsync ? ', async' : ''}]`.split(' ').sort().join(' '));
      const [x, y, w, h] = scene.labelBoxes[0],
        [left, top, width, height] = scene.bounds;
      assert.ok(x - w >= left && y - h >= top && x + w <= left + width && y + h <= top + height, `in the image: ${level}, ${way}`);
    }
});

test('in the examples and in the test models, no text of an arrow is over the border of a frame', () => {
  for (const name of MODELS) {
    const model = Arc23.parse(read(name));
    for (const level of Arc23.levelsOf(model))
      for (const way of WAYS) {
        const scene = draw(model, level, way);
        if (scene.frame) assert.deepEqual(overBorder(scene), [], `${name}, ${level || 'Overview'}, ${way}`);
      }
  }
});

// with no spot for it, the outer boxes of its side go away from the frame, all together
test('between many arrows, the texts find a spot and no outer box goes away from the frame for them', () => {
  const model = Arc23.parse(`a = system "Customer notifications and preferences center" {
  queue = queue "Fraud prevention and risk analysis platform"
  stock = service "Warehouse stock control" {
    part = component "Catalog"
  }
}
b = system "Customer notifications and preferences center" {
  ledger = service "Ledger"
}
s = system "Shipping" {
  fraud = service "Fraud prevention and risk analysis platform" {
    part = component "Customer notifications and preferences center"
  }
  reports = service "Reports"
  reports right-of fraud
}
c = external "Order Management System"
d = external "Catalog"
c -> s.reports "Uses"
a.queue -> s.reports "Reads and writes data in the" "JSON/HTTPS"
b.ledger --> s.fraud "Publishes"
a.stock.part -> s.fraud "Sends the orders to be paid" "SQL"
s.fraud.part --> a.stock "Publishes" "HTTPS"
s.reports -> d "Uses"
`),
    gapsOf = ({ nodes, frame }) => nodes.filter(n => n.ext).map(n => (n.y < frame[1] ? frame[1] - n.y - Arc23.BOX_HEIGHT : n.y - frame[3]));
  for (const way of WAYS) {
    const scene = draw(model, 's', way);
    assert.deepEqual(overBorder(scene), [], `${way}`);
    if (way[1] === 'vertical') assert.deepEqual(gapsOf(scene), [96, 96, 96, 96], `${way}`);
  }
});

// how far each outer element is from a side of the frame
const roomsOf = ({ nodes, frame }) =>
  Object.fromEntries(nodes.filter(n => n.ext).map(n => [n.id, Math.round(n.x < frame[0] ? frame[0] - n.x - Arc23.BOX_WIDTH : n.x - frame[2])]));
const single = word => Arc23.parse(`s = system "S" {\n  a = service "A"\n}\nx = external "X"\nx -> s.a "${word}"\n`);
const spotsOf = scene => scene.nodes.map(n => [n.id, n.x, n.y]);

// the widths of the code are the ones of the font: without this, a browser rounds each letter for the size on the screen
test('an image of Sketch asks for the letters as wide as the font has them', () => {
  assert.match(Arc23.renderSvg(single('Uses'), 's', 'horizontal', 'sketch'), /<style>[^<]*text\{text-rendering:geometricPrecision\}<\/style>/);
});

test('a word of capitals is as wide as its letters are, and it leaves the border', () => {
  // in Sketch, this word takes 140 px on the screen, more than every capital counted the same gives
  const { labelBoxes: [[x]], frame, nodes } = draw(single('INICIA_ROTINAS'), 's', ['sketch', 'horizontal', false]);
  assert.ok(x + 70 <= frame[0], `it goes up to ${x + 70}, and the frame is at ${frame[0]}`);
  assert.ok(x - 70 >= nodes.find(n => n.ext).x + Arc23.BOX_WIDTH, 'and not over the element');
});

test('for a word wider than the room, one outer element alone goes away from the frame too, and a drag knows it with no arrow', () => {
  const model = single('APROVA_PAGAMENTO'),
    way = ['sketch', 'horizontal', false],
    scene = draw(model, 's', way),
    boxes = draw(model, 's', way, true),
    usual = roomsOf(draw(single('Uses'), 's', way)).x,
    { x } = roomsOf(scene),
    [[at]] = scene.labelBoxes;
  // the word takes 167 px
  assert.ok(x >= 167 && x <= 167 + 12, `${x} from the frame, and ${usual} with a short word`);
  assert.ok(at + 83.5 <= scene.frame[0]);
  assert.equal(boxes.edges, undefined);
  assert.deepEqual(spotsOf(boxes), spotsOf(scene));
  // where the word fits, nothing moves
  for (const style of ['c4', 'c4-classic']) assert.deepEqual(roomsOf(draw(model, 's', [style, 'horizontal', false])), roomsOf(draw(single('Uses'), 's', [style, 'horizontal', false])), style);
});

// the same level with a short word in the place of the long one: nothing goes away from the frame for that one
const isStill = (text, level, way, word) =>
  assert.deepEqual(spotsOf(draw(Arc23.parse(text), level, way)), spotsOf(draw(Arc23.parse(text.replace(word, 'Uses')), level, way)), `${way}, ${text}`);

test('going away from the frame for a word, the element does not turn the level to the other direction', () => {
  const model = Arc23.parse('x = external "X"\ns = system "S" {\n  a = service "A"\n  b = service "B"\n  a -> b\n}\nx -> s.a "APROVA_PAGAMENTO"\n');
  for (const style of Arc23.STYLES)
    for (const [onlyBoxes, quick] of [[false, false], [true, false], [true, true]]) {
      const { nodes } = Arc23.compose(model, 's', 912, 750, 'auto', style, undefined, onlyBoxes, false, quick),
        [a, b] = ['s.a', 's.b'].map(id => nodes.find(n => n.id === id));
      assert.equal(a.y, b.y, `${style}, ${onlyBoxes}, ${quick}`);
    }
});

test('an element with a position stays, also when the other one of that position is not in the level', () => {
  for (const line of ['y below x', 'x below y'])
    for (const style of Arc23.STYLES)
      isStill(`x = external "X"\ny = external "Y"\ns = system "S" {\n  a = service "A"\n  ${line}\n}\nx -> s.a "APROVA_PAGAMENTO"\n`, 's', [style, 'horizontal', false], 'APROVA_PAGAMENTO');
});

test('with no frame, as around an open component, nothing goes away for a word', () => {
  for (const style of Arc23.STYLES)
    isStill('x = external "X"\ns = system "S" {\n  a = service "A" {\n    b = component "B"\n  }\n}\nx -> s.a.b "APROVA_PAGAMENTO"\n', 's.a.b', [style, 'horizontal', false], 'APROVA_PAGAMENTO');
});

test('nothing goes away for the text of an arrow that does not show', () => {
  for (const style of Arc23.STYLES)
    for (const arrows of ['x -> s.a\nx -> s "WWWWWWWWWWWW"', 's.a -> x\ns -> x "WWWWWWWWWWWW"'])
      isStill(`x = external "X"\ns = system "S" {\n  a = service "A"\n}\n${arrows}\n`, 's', [style, 'horizontal', false], 'WWWWWWWWWWWW');
});

test('in C4, a capital counts as wide as in the fonts of Windows and Linux, and a word of wide ones has room', () => {
  // Segoe UI and DejaVu Sans, from A to Z, in thousandths of the size
  const fonts = [
      [645, 573, 619, 701, 506, 488, 686, 710, 266, 357, 580, 471, 898, 748, 754, 560, 754, 598, 531, 524, 687, 621, 934, 590, 553, 570],
      [684, 686, 698, 770, 632, 575, 775, 752, 295, 295, 656, 557, 863, 748, 787, 603, 787, 695, 635, 611, 732, 684, 989, 685, 611, 685],
    ],
    letters = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'];
  for (const style of ['c4', 'c4-classic']) {
    const { widthOf } = Arc23.styleOf(style).arrows.text;
    for (const font of fonts) letters.forEach((c, i) => assert.ok(widthOf(c, 0.9) >= font[i] / 1000, `${c} in ${style}`));
    for (const word of ['O'.repeat(21), 'W'.repeat(16), 'M'.repeat(18), 'Q'.repeat(21), 'G'.repeat(21)]) {
      const scene = draw(single(word), 's', [style, 'horizontal', false]),
        half = (Math.max(...fonts.map(font => font[letters.indexOf(word[0])])) * word.length * 13.5) / 2000,
        [[x]] = scene.labelBoxes;
      assert.ok(x + half <= scene.frame[0] && x - half >= scene.nodes.find(n => n.ext).x + Arc23.BOX_WIDTH, `${word} in ${style}`);
    }
  }
});

test('each side of the frame has its own distance, and the one with room for its texts stays', () => {
  const sides = (entry, exit) =>
      roomsOf(
        draw(
          Arc23.parse(
            `s = system "S" {\n  a = service "A"\n  b = service "B"\n  c = service "C"\n  b below a\n  c below b\n  a -> b\n  b -> c\n}\n${[1, 2, 3]
              .map(i => `i${i} = external "I${i}"\no${i} = external "O${i}"\n`)
              .join('')}i1 -> s.a\ni2 -> s.b "${entry}"\ni3 -> s.c\ns.a -> o1\ns.b -> o2 "${exit}"\ns.c -> o3\n`,
          ),
          's',
          ['sketch', 'horizontal', false],
        ),
      ),
    alone = { entry: sides('APROVAR_PEDIDO', 'Uses'), exit: sides('Uses', 'PAGAMENTO_ENVIADO') },
    both = sides('APROVAR_PEDIDO', 'PAGAMENTO_ENVIADO'),
    none = sides('Uses', 'Uses');
  for (const i of [1, 2, 3]) {
    assert.equal(both['i' + i], alone.entry['i' + i], 'the left, whatever the right has');
    assert.equal(both['o' + i], alone.exit['o' + i], 'the right, whatever the left has');
    assert.equal(alone.exit['i' + i], none['i' + i], 'the left, with nothing to give room to');
    assert.ok(both['o' + i] > none['o' + i]);
    assert.ok(both['i' + i] - none['i' + i] <= 16, `${both['i' + i]} on the left`);
  }
});

// The Overview of this drawing took 41 ms, and 1425 when each distance from the frame was a complete drawing and no text
// found a place. The time of a computer says little: here it is measured against the one of the same arrows with no text,
// in turns and in the same process. The fastest of each counts, which is the one that nothing else delayed
test('a text with no place does not make the drawing slow, complete or with only the boxes', () => {
  const text = `n0 = system "Order Management System" "What it does for who uses it" {
  n1 = database "Shipping" "What it does for who uses it"
  n2 = queue "Ledger"
  n3 = database "Shipping"
}
n4 = system "Payments" {
  n5 = queue "Reports"
  n6 = worker "Catalog" "What it does for who uses it"
  n7 = web "Warehouse stock control"
  n8 = queue "Catalog"
  n9 = service "Payments" {
    n10 = component "Order Management System"
  }
}
n11 = system "Payments" "What it does for who uses it"
n12 = system "Order Management System" "What it does for who uses it" {
  n13 = database "Shipping"
  n14 = service "Order Management System" "What it does for who uses it"
  n15 = service "Customer notifications and preferences center"
}
n16 = system "Customer notifications and preferences center" "What it does for who uses it" {
  n17 = database "Identity and access management"
}
n18 = external "Warehouse stock control"
n19 = external "Ledger" "What it does for who uses it"
n16.n17 -> n12.n15 "" "HTTPS"
n0.n3 -> n4 "Publishes" "SQL"
n12.n13 -> n4.n9.n10 "Reads and writes data in the"
n16 -> n12.n14 "Calls" "HTTPS"
n4.n6 -> n0 "Reads and writes data in the"
n11 -> n4 "Reads and writes data in the" "JSON/HTTPS"
n0.n2 -> n4.n6 "Calls"
n4.n6 --> n12 "Sends the orders to be paid" "JSON/HTTPS"
n0.n1 --> n4.n9.n10 "Calls" "SQL"
n0.n2 --> n4.n9 "Reads and writes data in the"
n4 --> n0 "Sends the orders to be paid" "HTTPS"
n4 -> n4.n9 "" "HTTPS"
n12.n13 -> n4.n9.n10
n0.n1 -> n12.n13 "Reads and writes data in the" "JSON/HTTPS"
n0.n2 -> n0.n1 "Uses"
n0.n2 --> n11 "Uses"
n0.n2 -> n4 "Uses" "SQL"
n18 -> n4.n8 "Sends the orders to be paid" "SQL"
domain "Everything about the customers": n0, n4, n11, n12
domain "Money": n16
`,
    model = Arc23.parse(text),
    silent = Arc23.parse(text.replace(/^(\s*\S+ --?> \S+) .*$/gm, '$1')),
    way = ['sketch', 'vertical', false],
    times = [[], [], []];
  const [spoken, mute] = [model, silent].map(m => draw(m, '', way).edges);
  assert.equal(mute.length, spoken.length);
  assert.ok(mute.every(e => e.rels.every(r => !r.label && !r.tech)) && spoken.some(e => e.rels[0].label), 'the same arrows, with no sentence');
  for (let i = 0; i < 8; i++)
    [[silent, false], [model, false], [model, true]].forEach(([m, onlyBoxes], k) => {
      const start = performance.now();
      draw(m, '', way, onlyBoxes);
      times[k].push(performance.now() - start);
    });
  const [usual, whole, boxes] = times.map(list => Math.min(...list)),
    said = `${whole.toFixed(1)} ms complete and ${boxes.toFixed(1)} with only the boxes, and ${usual.toFixed(1)} with no text`;
  if (process.env.ARC23_TIMES) console.log(said, (whole / usual).toFixed(1), (boxes / usual).toFixed(1));
  assert.ok(whole < 40 * usual && boxes < 40 * usual, said);
});
