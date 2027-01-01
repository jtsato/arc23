const test = require('node:test'),
  assert = require('node:assert'),
  fs = require('node:fs'),
  { Arc23, EXAMPLE, read, HINTED, crowd, NO_EXAMPLES } = require('./helpers.js');

test('a connection goes up to the visible box', () => {
  const M = Arc23.parse('a = web "A"\ns = system "S" {\n b = service "B"\n}\na -> s.b "x"'),
    S = Arc23.compose(M, '');
  assert.deepEqual(
    S.edges.map(e => [e.a, e.b]),
    [['a', 's']],
  );
});

const find = (S, i) => S.nodes.find(n => n.id === i);

test('a hint puts the box in place and the arrow changes side', () => {
  for (const style of Arc23.STYLES)
    for (const direction of ['horizontal', 'vertical']) {
      const S = Arc23.compose(
          Arc23.parse(HINTED.replace('#', ' c below b\n b right-of a')),
          's',
          1200,
          750,
          direction,
          style,
        ),
        b = find(S, 's.b'),
        c = find(S, 's.c'),
        a = find(S, 's.a');
      assert.ok(
        Math.abs(b.x - c.x) < 1 &&
          c.y >= b.y + Arc23.BOX_HEIGHT + 100 &&
          b.x >= a.x + Arc23.BOX_WIDTH + 150 &&
          Math.abs(a.y - b.y) < 1,
      );
      const p = S.edges.find(e => e.a === 's.b' && e.b === 's.c').pts,
        q = S.edges.find(e => e.a === 's.a').pts;
      assert.ok(
        p[0][1] > b.y + Arc23.BOX_HEIGHT - 20 && p.at(-1)[1] < c.y + 20,
        'leaves from below, arrives from above',
      );
      assert.ok(
        q[0][0] > a.x + Arc23.BOX_WIDTH - 30 && q.at(-1)[0] < b.x + 30,
        'leaves from the right, arrives from the left',
      );
    }
});

test('an outer box stays outside the frame', () => {
  for (const l of ['below', 'above', 'right-of', 'left-of']) {
    const S = Arc23.compose(Arc23.parse(HINTED.replace('#', ` e ${l} b`)), 's'),
      e = find(S, 'e'),
      f = S.frame;
    assert.ok(e.x > f[2] || e.x + Arc23.BOX_WIDTH < f[0] || e.y > f[3] || e.y + Arc23.BOX_HEIGHT < f[1], l);
  }
});

test('a direction written in the model wins over the size of the screen', () => {
  const M = Arc23.parse(HINTED.replace('#', ' direction vertical'));
  assert.equal(Arc23.compose(M, 's', 3000, 300).horizontal, false);
  assert.equal(Arc23.compose(M, 's', 300, 3000).horizontal, false);
});

test('a new row in its own column and below two boxes', () => {
  const b =
      's = system "S" {\n a = web "A"\n b = service "B"\n c = database "C"\n d = database "D"\n a -> b\n b -> c\n b -> d\n#}',
    S0 = Arc23.compose(Arc23.parse(b.replace('#', '')), 's', 1200, 750, 'horizontal');
  for (const style of Arc23.STYLES) {
    const S = Arc23.compose(
        Arc23.parse(b.replace('#', ' b below d own-column\n')),
        's',
        1200,
        750,
        'horizontal',
        style,
      ),
      x = find(S, 's.b'),
      d = find(S, 's.d');
    assert.ok(
      Math.abs(x.x - find(S0, 's.b').x) < 1 && x.y >= d.y + Arc23.BOX_HEIGHT + 50,
      'goes down in the same column',
    );
    assert.ok(S.frame[3] > x.y + Arc23.BOX_HEIGHT, 'the frame grows');
  }
  const S = Arc23.compose(Arc23.parse(b.replace('#', ' b below a, c, d\n')), 's', 1200, 750, 'horizontal'),
    x = find(S, 's.b');
  assert.ok(
    Math.abs(x.x - find(S, 's.a').x) < 1 &&
      ['s.a', 's.c', 's.d'].every(i => x.y >= find(S, i).y + Arc23.BOX_HEIGHT + 50),
  );
  assert.throws(
    () => Arc23.parse(b.replace('#', ' b below c own-row\n')),
    e => /own-column/.test(e.m),
  );
  assert.throws(
    () => Arc23.parse(b.replace('#', ' b below c, d\n d below b\n')),
    e => /contradict/.test(e.m),
  );
});

test('a loose box does not hide what is linked only to it', () => {
  const s =
      'app = system "App" {\n  run = service "Run"\n  proxy = auth "Proxy"\n  run -> proxy\n}\nout = external "Out"\nfar = external "Far"\napp.proxy -> out\nout -> far',
    M = Arc23.parse(Arc23.moveBox(s, 'app.proxy', '').src);
  for (const style of Arc23.STYLES)
    for (const direction of ['horizontal', 'vertical']) {
      const S = Arc23.compose(M, 'app', 1200, 750, direction, style),
        ids = S.nodes.map(n => n.id).sort();
      assert.deepEqual(ids, ['app.run', 'out', 'proxy']);
      assert.ok(S.edges.some(e => e.a === 'proxy' && e.b === 'out'));
      const p = find(S, 'proxy'),
        o = find(S, 'out');
      assert.ok(Math.abs(p.x - o.x) >= Arc23.BOX_WIDTH || Math.abs(p.y - o.y) >= Arc23.BOX_HEIGHT);
    }
});

test('a box with no connection takes a free spot and does not move the others', { skip: NO_EXAMPLES }, () => {
  const isInside = (n, f) =>
    n.x >= f[0] && n.y >= f[1] && n.x + Arc23.BOX_WIDTH <= f[2] && n.y + Arc23.BOX_HEIGHT <= f[3];
  for (const style of Arc23.STYLES)
    for (const direction of ['horizontal', 'vertical'])
      for (const level of ['ecommerce', 'ecommerce.orders'])
        for (const atEnd of [true, false]) {
          const s = fs.readFileSync(EXAMPLE, 'utf8'),
            M = Arc23.parse(s),
            A = Arc23.compose(M, level, 880, 780, direction, style),
            L = s.split('\n'),
            n = M.nodes.get(level);
          L.splice(atEnd ? n.endIndex : n.lineIndex + 1, 0, '  extra = web "Extra"');
          const B = Arc23.compose(Arc23.parse(L.join('\n')), level, 880, 780, direction, style),
            x = B.nodes.find(q => q.id === level + '.extra');
          for (const q of A.nodes) {
            const r = B.nodes.find(z => z.id === q.id);
            assert.ok(Math.abs(r.x - q.x) < 1 && Math.abs(r.y - q.y) < 1, q.id);
          }
          assert.ok(isInside(x, B.frame));
          assert.ok(
            !B.nodes.some(
              q => q !== x && Math.abs(q.x - x.x) < Arc23.BOX_WIDTH + 30 && Math.abs(q.y - x.y) < Arc23.BOX_HEIGHT + 30,
            ),
          );
          assert.ok(
            !B.edges.some(e =>
              e.pts.some(([u, v]) => u > x.x && u < x.x + Arc23.BOX_WIDTH && v > x.y && v < x.y + Arc23.BOX_HEIGHT),
            ),
            'no arrow goes over it',
          );
          if (level === 'ecommerce') assert.deepEqual(B.frame, A.frame, 'the frame does not grow when there is room');
        }
  // many loose boxes make a block, not a line
  const S = Arc23.compose(
      Arc23.parse(
        's = system "S" {\n' + Array.from({ length: 9 }, (_, i) => `  c${i} = web "C${i}"`).join('\n') + '\n}',
      ),
      's',
    ),
    w = S.frame[2] - S.frame[0],
    h = S.frame[3] - S.frame[1];
  assert.ok(w / h < 3 && h / w < 3, `${w} x ${h}`);
});

// an outer box beside another outer box does not push the inner ones out of the frame
test('inner boxes stay inside the frame and outer boxes stay outside, wherever the hints put them', { skip: NO_EXAMPLES }, () => {
  let seed = 5;
  const random = n => (seed = (seed * 48271) % 2147483647) % n,
    text = read('../examples/ecommerce.arc').replace(
      /(topic = pubsub "[^"]*" "[^"]*")/,
      '$1 {\n    part = component "Part"\n  }',
    ),
    model = Arc23.parse(text);
  let count = 0;
  for (let i = 0; i < 1200; i++) {
    const level = ['ecommerce', 'ecommerce.orders', 'ecommerce.topic'][random(3)],
      nodes = Arc23.compose(model, level).nodes,
      hints = [],
      used = new Set();
    for (let q = 0; q < 1 + random(3); q++) {
      const wantsOuter = random(3) > 0,
        list = nodes.filter(n => !n.ext === !wantsOuter),
        [a, b] = [list[random(list.length)], list[random(list.length)]];
      if (!a || a === b || used.has(a.id)) continue;
      used.add(a.id);
      const side = ['below', 'above', 'right-of', 'left-of'][random(4)];
      hints.push(`${model.shortName(a.id, level)} ${side} ${model.shortName(b.id, level)}`);
    }
    const lines = text.split('\n');
    lines.splice(model.nodes.get(level).endIndex, 0, `direction ${['horizontal', 'vertical'][random(2)]}`, ...hints);
    let hinted;
    try {
      hinted = Arc23.parse(lines.join('\n'));
    } catch {
      continue; // hints that contradict each other
    }
    for (const style of ['sketch', 'c4']) {
      const scene = Arc23.compose(hinted, level, 900, 600, 'auto', style),
        [x0, y0, x1, y1] = scene.frame,
        { BOX_WIDTH: w, BOX_HEIGHT: h } = Arc23;
      for (const n of scene.nodes) {
        const inside = n.x >= x0 && n.y >= y0 && n.x + w <= x1 && n.y + h <= y1,
          apart = n.x + w <= x0 || n.x >= x1 || n.y + h <= y0 || n.y >= y1;
        assert.ok(n.ext ? apart : inside, `${style} ${level}, ${hints.join(' | ')}: ${n.id}`);
      }
      scene.nodes.forEach((a, k) =>
        scene.nodes
          .slice(0, k)
          .forEach(b =>
            assert.ok(
              Math.abs(a.x - b.x) >= w || Math.abs(a.y - b.y) >= h,
              `${style} ${level}, ${hints.join(' | ')}: ${a.id} over ${b.id}`,
            ),
          ),
      );
      count++;
    }
  }
  assert.ok(count > 800);
});

const CROWDS = [0, 3].flatMap(loose =>
  [false, true].flatMap(outer => [false, true].map(hints => ({ loose, outer, hints }))),
);

test('composing only the boxes puts them exactly where the complete drawing does', () => {
  for (const options of CROWDS)
    for (const style of Arc23.STYLES)
      for (const direction of ['auto', 'horizontal', 'vertical']) {
        const model = Arc23.parse(crowd(options)),
          place = scene => scene.nodes.map(n => [n.id, n.x, n.y]),
          args = [model, 's', 1200, 750, direction, style, undefined];
        assert.deepStrictEqual(
          place(Arc23.compose(...args, true)),
          place(Arc23.compose(...args)),
          `${JSON.stringify(options)} ${style} ${direction}`,
        );
      }
});

test('a composer gives, for each size of screen, the same scene as compose', () => {
  for (const options of CROWDS)
    for (const direction of ['auto', 'vertical']) {
      const model = Arc23.parse(crowd(options)),
        sceneFor = Arc23.composer(model, 's', direction);
      for (const [w, h] of [
        [600, 500],
        [1300, 300],
        [300, 1300],
      ])
        assert.deepStrictEqual(sceneFor(w, h), Arc23.compose(model, 's', w, h, direction), JSON.stringify(options));
    }
});
