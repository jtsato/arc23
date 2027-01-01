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
