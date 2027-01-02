const test = require('node:test'),
  assert = require('node:assert'),
  { Arc23, read, coreWith, MODELS, BOX, PLACED, NO_EXAMPLES, NO_TESTS, NO_MODELS } = require('./helpers.js');

test('a connection to the whole system shows in the image, with the arrow outside the frame', () => {
  const b =
      's = system "S" {\n  a = web "A"\n}\nx = ai "Model X"\nu = person "U"\ns -> x "Asks"\nu -> s.a "Uses"\ns -> u "Warns"',
    M = Arc23.parse(b);
  for (const style of Arc23.STYLES)
    for (const direction of ['horizontal', 'vertical']) {
      const S = Arc23.compose(M, 's', 1200, 750, direction, style),
        [x0, y0, x1, y1] = S.frame;
      assert.deepEqual(S.nodes.map(n => n.id).sort(), ['s.a', 'u', 'x']);
      assert.deepEqual(S.edges.map(e => `${e.a}>${e.b}`).sort(), ['s>u', 's>x', 'u>s.a']);
      for (const e of S.edges.filter(e => e.a === 's' || e.b === 's'))
        assert.ok(
          e.pts.every(([x, y]) => x < x0 || x > x1 || y < y0 || y > y1),
          `${e.a} > ${e.b} outside the frame`,
        );
      const v = Arc23.renderSvg(M, 's', direction, style);
      assert.ok(v.includes('Model X') && v.includes('Asks') && v.includes('Warns'));
    }
  assert.deepEqual(
    Arc23.compose(M, 's').wholeOnly.map(p => [p.id, p.rels.length]),
    [['x', 1]],
  );
  assert.equal(Arc23.compose(M, '').wholeOnly.length, 0);
});

// Two elements inside the store, and one of them was dragged into the other: the connection is now between it and all around it
const INSIDE = `store = system "Store" {
  orders = service "Orders" {
    api = component "API"
    site = component "Site"
    api -> site "Opens"
    LINK
  }
  bank = database "Base"
  orders.api -> bank "Reads"
}
`;
test('a connection between an element and the one that contains it is an arrow between it and the frame, from inside', () => {
  for (const [link, a, b] of [
    ['site -> orders "Sends orders to" "HTTPS"', 'store.orders.site', 'store.orders'],
    ['orders --> site "Answers"', 'store.orders', 'store.orders.site'],
    ['store.orders.api -> store.orders', 'store.orders.api', 'store.orders'],
  ]) {
    const model = Arc23.parse(INSIDE.replace('LINK', link)),
      line = model.rels.find(r => r.a === a && r.b === b).line;
    assert.deepEqual(model.notices, []);
    for (const style of Arc23.STYLES)
      for (const direction of ['horizontal', 'vertical'])
        for (const curved of [false, true]) {
          const draw = level => Arc23.compose(model, level, 1200, 750, direction, style, undefined, false, curved),
            scene = draw('store.orders'),
            at = [link, style, direction, curved].join(),
            arrows = scene.edges.filter(e => e.rels.some(r => r.line === line)),
            [x0, y0, x1, y1] = scene.frame;
          assert.deepEqual(arrows.map(e => [e.a, e.b]), [[a, b]], at);
          assert.ok(arrows[0].pts.every(([x, y]) => x > x0 && x < x1 && y > y0 && y < y1), at + ' inside the frame');
          // it ends at the border, as the ones from outside
          const [x, y] = a === 'store.orders' ? arrows[0].pts[0] : arrows[0].pts.at(-1);
          assert.ok(Math.abs(Math.min(x - x0, x1 - x, y - y0, y1 - y) - 7) < 0.01, at + ' to the border');
          // only there
          for (const level of ['', 'store']) assert.ok(!draw(level).edges.some(e => e.rels.some(r => r.line === line)), at + level);
        }
  }
});

test('the arrow between an element and the frame around it does not turn the drawing nor moves the elements inside', () => {
  const without = Arc23.parse(INSIDE.replace('    LINK\n', '')),
    withIt = Arc23.parse(INSIDE.replace('LINK', 'site -> orders "Sends orders to"')),
    placesOf = ({ nodes, horizontal }) => {
      const inner = nodes.filter(n => !n.ext);
      return [horizontal, inner.map(n => [n.id, n.x - inner[0].x, n.y - inner[0].y])];
    };
  for (const style of Arc23.STYLES)
    for (const [w, h] of [[1200, 750], [750, 1200], [900, 900], [700, 600]]) {
      const [a, b] = [without, withIt].map(m => placesOf(Arc23.compose(m, 'store.orders', w, h, 'auto', style)));
      assert.deepEqual(b, a, `${style} ${w}x${h}`);
    }
});

test('from deep inside, a connection to an element around shows in the level of that one, and no other says anything', () => {
  const model = Arc23.parse(INSIDE.replace('LINK', 'site -> store "Tells"')),
    shownAt = Arc23.levelsOf(model).filter(level => Arc23.compose(model, level).edges.some(e => e.rels.some(r => r.label === 'Tells')));
  assert.deepEqual(shownAt, ['store']);
  assert.deepEqual(model.notices, []);
});

test('in C4, the arrow between a person and another box in the same row is straight', () => {
  for (const style of ['c4', 'c4-classic'])
    for (const k of ['system', 'web', 'database', 'queue', 'storage', 'mobile', 'files', 'service'])
      for (const [a, b] of [
        ['u', 'x'],
        ['x', 'u'],
      ])
        for (const hint of ['', 'x right-of u\n']) {
          const S = Arc23.compose(
              Arc23.parse(`u = person "U"\nx = ${k} "X"\n${a} -> ${b} "Uses"\n${hint}`),
              '',
              1200,
              750,
              'horizontal',
              style,
            ),
            p = S.edges[0].pts;
          assert.ok(
            Math.abs(p[0][1] - p[p.length - 1][1]) < 0.6,
            `${style} ${k} ${hint}: ${p[0][1]} ${p[p.length - 1][1]}`,
          );
        }
});

test('a very long arrow text does not touch boxes or leave the image', () => {
  const M = Arc23.parse(
    'a = web "A"\nb = web "B"\na -> b "Forwards each payment, already validated and with the exchange rate worked out, to the" "gRPC with mTLS, port 8443, 2 seconds at most"',
  );
  for (const e of Arc23.STYLES) {
    const S = Arc23.compose(M, '', 1200, 750, 'vertical', e),
      q = S.edges[0],
      h = q.text.length * 8,
      [a, b] = S.nodes;
    assert.ok(q.labelAt[1] - h > a.y + Arc23.BOX_HEIGHT && q.labelAt[1] + h < b.y);
  }
});

// the arrows between two boxes in the same row or column, with nothing in the way. The point where an arrow enters a
// person is a little lower, and the person is drawn higher by as much
const alignedArrows = S => {
  const middle = n => [n.x + Arc23.BOX_WIDTH / 2, n.y + Arc23.BOX_HEIGHT / 2 + (n.kind === 'person' ? 5 : 0)],
    byId = new Map(S.nodes.map(n => [n.id, n]));
  return S.edges.flatMap(e => {
    if (e.whole) return [];
    const [a, b] = [middle(byId.get(e.a)), middle(byId.get(e.b))],
      k = [0, 1].find(k => Math.abs(a[k] - b[k]) < 1),
      between = n =>
        n.id !== e.a &&
        n.id !== e.b &&
        Math.abs(middle(n)[k] - a[k]) < (k ? Arc23.BOX_HEIGHT : Arc23.BOX_WIDTH) &&
        (middle(n)[1 - k] - a[1 - k]) * (middle(n)[1 - k] - b[1 - k]) < 0;
    if (k === undefined || S.nodes.some(between)) return [];
    const at = e.pts.map(p => p[k] - a[k]);
    return [{ e, straight: Math.max(...at) - Math.min(...at) < 1, offset: at[0] }];
  });
};

test('in C4, the arrow between two aligned boxes is straight and in the middle, whatever else shares the side', { skip: NO_EXAMPLES }, () => {
  const found = new Set();
  for (const name of ['ecommerce', 'digital-bank']) {
    const text = read(`../examples/${name}.arc`),
      plain = text.replace(/^ *([\w.]+ (left-of|right-of|above|below) .*|direction .*)\n/gm, '');
    for (const src of [text, plain])
      for (const style of ['c4', 'c4-classic'])
        for (const direction of ['horizontal', 'vertical']) {
          const M = Arc23.parse(src);
          for (const level of Arc23.levelsOf(M))
            for (const { e, straight, offset } of alignedArrows(Arc23.compose(M, level, 1200, 750, direction, style))) {
              assert.ok(straight && Math.abs(offset) < 1, `${name} ${style} ${direction} ${level}: ${e.a} -> ${e.b}`);
              if (src === text) found.add(`${e.a} -> ${e.b}`);
            }
        }
  }
  for (const arrow of [
    'bank.backoffice -> bank.gateway',
    'bank.gateway -> bank.accounts',
    'ecommerce.storefront -> ecommerce.gateway',
    'ecommerce.orders -> payment',
  ])
    assert.ok(found.has(arrow), arrow);
});

test('each connection has its own ports, in source order within each direction', () => {
  const model = Arc23.parse('a = web "A"\nb = service "B"\na -> b "Ask" "HTTP"\nb -> a "Reply"\na --> b "Send" "AMQP"\na -> b "Read" "SQL"\n');
  for (const style of Arc23.STYLES)
    for (const direction of ['horizontal', 'vertical']) {
      const { edges } = Arc23.compose(model, '', 1200, 750, direction, style),
        axis = direction === 'horizontal' ? 1 : 0;
      assert.equal(edges.length, 4);
      for (const end of ['a', 'b']) {
        const ports = edges.map(e => [e.pts[e.a === end ? 0 : e.pts.length - 1][axis], e.rels[0].label]);
        ports.sort((a, b) => a[0] - b[0]);
        assert.deepEqual(ports.map(p => p[1]), ['Ask', 'Send', 'Read', 'Reply'], style + direction);
        assert.equal(new Set(ports.map(p => p[0])).size, 4);
      }
    }
});

test('arrows to a frame follow the order of the connections in each direction', () => {
  const m = Arc23.parse('s = system "Shop" {\n a = service "Orders"\n}\ne = external "Bank"\ne -> s "A"\ns -> e "B"\ne --> s "C"\n');
  for (const style of Arc23.STYLES)
    for (const direction of ['horizontal', 'vertical']) {
      const { edges } = Arc23.compose(m, 's', 1200, 750, direction, style);
      const ports = edges.map(e => e.pts[e.a === 'e' ? 0 : e.pts.length - 1][direction === 'horizontal' ? 1 : 0]);
      assert.deepEqual(edges.map(e => e.rels[0].label), ['A', 'C', 'B']);
      assert.ok(ports[0] < ports[1] && ports[1] < ports[2], style + direction + ports);
    }
});

test('three to eight long labels to a frame have separate ports and space in both directions', () => {
  const head = 'a = system "A" {\n  x = web "X"\n}\nb = external "B"\n';
  for (let count = 3; count <= 8; count++) {
    const links = Array.from({ length: count }, (_, i) =>
      (i % 2 ? 'b -> a' : 'a -> b') + ' "Sends the pending messages again to the ' + i + '" "Kafka, port 9092"',
    );
    const model = Arc23.parse(head + links.join('\n'));
    for (const style of Arc23.STYLES)
      for (const direction of ['horizontal', 'vertical']) {
        const { edges, labelBoxes } = Arc23.compose(model, 'a', 1200, 750, direction, style),
          where = style + ' ' + direction + ' ' + count,
          axis = direction === 'horizontal' ? 1 : 0;
        assert.equal(edges.length, count, where);
        assert.equal(labelBoxes.length, count, where);
        labelBoxes.forEach(([x, y, w, h], i) => {
          for (const [a, b, c, d] of labelBoxes.slice(0, i))
            assert.ok(Math.abs(x - a) >= w + c || Math.abs(y - b) >= h + d, where);
        });
        for (const end of ['a', 'b']) {
          const ports = edges.map(e => e.pts[e.a === end ? 0 : e.pts.length - 1][axis]);
          assert.ok(ports.every((v, i) => !i || v > ports[i - 1]), where);
        }
      }
  }
});

test('four long labels between the same boxes stay separate', () => {
  const text =
    'a = web "A"\nb = service "B"\n' +
    ['Reads pending messages from the', 'Tells the changes of the entries to the', 'Sends the pending messages again to the', 'Reads and writes entries in the']
      .map((label, i) => (i === 1 ? 'b -> a' : 'a -> b') + ' "' + label + '" "Kafka, port 9092"').join('\n');
  for (const style of Arc23.STYLES)
    for (const direction of ['horizontal', 'vertical']) {
      for (const hint of ['', direction === 'horizontal' ? '\nb right-of a' : '\nb below a']) {
        const { labelBoxes, edges } = Arc23.compose(Arc23.parse(text + hint), '', 1200, 750, direction, style);
        assert.equal(labelBoxes.length, 4);
        labelBoxes.forEach(([x, y, w, h], i) => {
          for (const [a, b, c, d] of labelBoxes.slice(0, i))
            assert.ok(Math.abs(x - a) >= w + c - 3 || Math.abs(y - b) >= h + d - 3, style + direction);
          for (const other of edges.slice(0, i)) assert.equal(Arc23.countCrossings(edges[i].pts, other.pts), 0);
        });
      }
    }
});

test('parallel frame arrows try another free port before going around a box', () => {
  const model = Arc23.parse('s = system "Shop" {\n a = service "Orders"\n}\ne = external "Bank"\ne -> s "A"\ne -> s "B"\ne -> s "C"\n'),
    view = { ...Arc23.buildView(model, 's'), level: 's', style: Arc23.styleOf('c4') },
    nodes = [{ id: 'e', kind: 'external', x: 0, y: 0 }, { id: 'block', kind: 'external', x: 300, y: 120 }],
    scene = { nodes, edges: [], frame: [600, -100, 1000, 350] };
  Arc23.routeFrameArrows(view, scene, Arc23.arrowTools(view, nodes));
  const ports = scene.edges.map(e => e.pts[0][1]);
  assert.ok(scene.edges.every(e => !e.long && e.pts.every(p => p[1] < 112)));
  assert.ok(ports[0] < ports[1] && ports[1] < ports[2]);
});

test('a long C4 arrow avoids crossing its opposite twice when a direct path clears the boxes', () => {
  const model = Arc23.parse(`a = worker "A"
b = worker "B"
x = database "X"
y = database "Y"
a -> x
x --> a
y --> a
x -> y
y --> x
y -> b
a -> x`);
  const { edges } = Arc23.compose(model, '', 1200, 750, 'horizontal', 'c4'),
    forward = edges.find(e => e.a === 'x' && e.b === 'y'),
    back = edges.find(e => e.a === 'y' && e.b === 'x');
  assert.equal(Arc23.countCrossings(forward.pts, back.pts), 0);
});

test('parallel detours around a box have separate bends and do not cross', () => {
  const text = 'a = web "A"\nb = service "B"\nc = service "C"\na -> b "One"\nb -> a "Back"\na --> b "Two"\na -> b "Three"\n';
  for (const side of ['right-of', 'below'])
    for (const style of Arc23.STYLES) {
      const model = Arc23.parse(text + 'c ' + side + ' a\nb ' + side + ' c'),
        { edges } = Arc23.compose(model, '', 1200, 750, 'horizontal', style),
        axis = side === 'below' ? 0 : 1;
      assert.equal(new Set(edges.map(e => e.elbow[2][axis])).size, 4);
      edges.forEach((e, i) => {
        for (const q of edges.slice(0, i)) assert.equal(Arc23.countCrossings(e.pts, q.pts), 0);
      });
    }
});

test('in C4, the arrows between the same two aligned boxes are straight and parallel', () => {
  const boxes = 'a = KIND "A"\nb = service "B"\nc = service "C"\nd = service "D"\n',
    arrows = 'a -> b "Asks"\na --> b "Tells"\nb -> a "Answers"\n';
  for (const kind of ['web', 'person'])
    for (const others of ['', 'a -> c "Uses"\n', 'a -> c "Uses"\na -> d "Uses"\nd -> b "Uses"\n'])
      for (const hints of ['b right-of a\nc below b\nd above b\n', 'b below a\nc right-of b\nd left-of b\n']) {
        const M = Arc23.parse(boxes.replace('KIND', kind) + arrows + others + hints),
          found = alignedArrows(Arc23.compose(M, '', 1200, 750, 'horizontal', 'c4')).filter(
            q => q.e.a + q.e.b === 'ab' || q.e.a + q.e.b === 'ba',
          );
        assert.equal(found.length, 3);
        assert.ok(found.every(q => q.straight), kind + others + hints);
        const at = found.map(q => q.offset).sort((p, q) => p - q);
        assert.ok(at[1] - at[0] > 10 && Math.abs(at[2] - at[1] - (at[1] - at[0])) < 1, 'the same distance apart');
      }
});

test('of the paths around a box that cost the same, the one found first stays', () => {
  // the other one, with the same cost, goes straight along the bottom of the box
  assert.deepEqual(Arc23.routeAround([-50, 150], 'b', [850, 150], 't', [{ x: 0, y: 0 }]), [
    [-50, 150],
    [-50, 176],
    [238, 176],
    [238, 124],
    [850, 124],
    [850, 150],
  ]);
});

test('in a level with nothing inside, the arrows between outer boxes go around the middle of its frame', () => {
  const model = Arc23.parse(`customer = person "Customer"
shop = system "Shop"
pay = external "Payments"
db = database "Database"
box = service "Loose"
box2 = service "Loose two"
customer -> shop
shop -> pay
shop -> db
box2 -> db
box -> pay
box2 -> customer`);
  for (const style of ['sketch', 'c4'])
    for (const direction of ['horizontal', 'vertical']) {
      const scene = Arc23.compose(model, 'shop', 1200, 750, direction, style),
        // where its first box would be, and the screen writes what to do
        { x, y } = scene.vacant,
        inside = ([u, v]) => u > x + 7 && u < x + 197 && v > y + 14 && v < y + 144;
      assert.ok(scene.nodes.every(n => n.ext), 'nothing is inside');
      assert.equal(scene.edges.length, 5);
      for (const e of scene.edges)
        e.pts.slice(1).forEach((q, i) => {
          const p = e.pts[i];
          for (let k = 0; k <= 20; k++)
            assert.ok(
              !inside([p[0] + ((q[0] - p[0]) * k) / 20, p[1] + ((q[1] - p[1]) * k) / 20]),
              `${style} ${direction}: ${e.a} -> ${e.b}`,
            );
        });
    }
});

// whether the three points are in a line
const inLine = (a, b, c) => Math.abs((c[0] - a[0]) * (b[1] - a[1]) - (c[1] - a[1]) * (b[0] - a[0])) < 1e-3;

const isStraight = pts => pts.every(p => inLine(pts[0], p, pts.at(-1)));

// whether a line goes into a box that it does not link, or into the title of the frame
const boxHit = (scene, e) =>
  scene.nodes.filter(
    n =>
      n.id !== e.a &&
      n.id !== e.b &&
      e.pts.some(([x, y]) => x > n.x && x < n.x + BOX[0] && y > n.y && y < n.y + BOX[1]),
  ).length;

test('c4Arrows curved: smooth curves where the arrow is free, straight when aligned, the same way around boxes', { skip: NO_MODELS }, () => {
  const Curved = coreWith("c4Arrows: 'curved'"),
    Straight = Arc23;
  let curves = 0,
    aligned = 0;
  for (const [name, text] of [...MODELS.map(f => [f, read(f)]), ['placed', PLACED]]) {
    const [A, B] = [Straight, Curved].map(core => core.parse(text));
    for (const level of Straight.levelsOf(A))
      for (const style of Arc23.STYLES)
        for (const direction of ['horizontal', 'vertical']) {
          const [s, c] = [
              [Straight, A],
              [Curved, B],
            ].map(([core, m]) => core.compose(m, level, 1200, 750, direction, style)),
            where = `${name}, ${level}, ${style}, ${direction}`;
          if (style === 'sketch') {
            assert.deepEqual(c.edges, s.edges, where);
            continue;
          }
          const at = scene => scene.nodes.map(n => [n.id, n.x, n.y]);
          assert.deepEqual(at(c), at(s), where);
          c.edges.forEach((e, i) => {
            const q = s.edges[i],
              arrow = `${e.a} to ${e.b} of ${where}`;
            assert.ok(boxHit(c, e) <= boxHit(s, q), `a box in the way of ${arrow}`);
            if (e.bent) curves++;
            // with the ends in the same row or column, it stays as it was
            const [p, z] = [q.pts[0], q.pts.at(-1)];
            if (isStraight(q.pts) && (Math.abs(p[0] - z[0]) < 0.9 || Math.abs(p[1] - z[1]) < 0.9)) {
              if (!q.whole) assert.ok(isStraight(e.pts), arrow);
              aligned++;
            }
            // no corner: the direction never turns at once
            if (e.bent)
              for (let k = 2; k < e.pts.length; k++) {
                const [u, v, w] = e.pts.slice(k - 2, k + 1),
                  turn = Math.atan2(w[1] - v[1], w[0] - v[0]) - Math.atan2(v[1] - u[1], v[0] - u[0]);
                assert.ok(Math.abs(Math.atan2(Math.sin(turn), Math.cos(turn))) < 0.5, `a corner in ${arrow}`);
              }
          });
        }
  }
  assert.ok(curves > 100 && aligned > 100, `${curves} curves, ${aligned} aligned`);
});

// a system with three boxes in a row or in a column, and someone outside connected to the farthest one
const shopOf = (kind, hint, arrow = 'customer -> shop.site "Buys through" "HTTPS"') =>
  Arc23.parse(`customer = ${kind} "Customer"
shop = system "Shop" {
  orders = service "Orders"
  db = database "Database"
  site = web "Site"
  site -> orders "Sends orders to"
  orders -> db "Writes in"
  db ${hint} orders
  site ${hint} db
}
${arrow}`);

// the drawings of a level in every style, with straight and curved arrows, in both directions
const drawings = (model, level) =>
  Arc23.STYLES.flatMap(style =>
    ['horizontal', 'vertical'].flatMap(direction =>
      [false, true].map(curved => [
        `${style}, ${direction}${curved ? ', curved' : ''}`,
        Arc23.compose(model, level, 1200, 750, direction, style, undefined, false, curved),
      ]),
    ),
  );

const behindBoxes = S =>
  S.edges.flatMap(e =>
    S.nodes
      .filter(
        n =>
          n.id !== e.a &&
          n.id !== e.b &&
          e.pts.some(([x, y]) => x > n.x && x < n.x + Arc23.BOX_WIDTH && y > n.y && y < n.y + Arc23.BOX_HEIGHT),
      )
      .map(n => `${e.a} -> ${e.b} behind ${n.id}`),
  );

// the straight stretches of an arrow of more than 40 px, as [axis they keep, where, from, to]
const longStretches = e => {
  const found = [];
  for (const k of [0, 1])
    for (let i = 1, from = 0; i <= e.pts.length; i++) {
      if (i < e.pts.length && Math.abs(e.pts[i][k] - e.pts[from][k]) < 0.5) continue;
      const [a, b] = [e.pts[from], e.pts[i - 1]];
      if (Math.abs(a[1 - k] - b[1 - k]) > 40)
        found.push([k, a[k], Math.min(a[1 - k], b[1 - k]), Math.max(a[1 - k], b[1 - k])]);
      from = i - 1;
      if (Math.abs(e.pts[i]?.[k] - e.pts[from][k]) >= 0.5) from = i;
    }
  return found;
};
const besideBorder = S =>
  S.edges.flatMap(e =>
    longStretches(e)
      .filter(
        ([k, at, from, to]) =>
          Math.min(Math.abs(at - S.frame[k]), Math.abs(at - S.frame[k + 2])) < 12 &&
          Math.min(to, S.frame[3 - k]) - Math.max(from, S.frame[1 - k]) > 40,
      )
      .map(([k, at]) => `${e.a} -> ${e.b} at ${k ? 'y' : 'x'} ${at}, frame ${S.frame}`),
  );

test('an arrow of a person goes around the boxes in its way, whether it leaves or arrives', () => {
  for (const arrow of ['customer -> shop.site "Buys through" "HTTPS"', 'shop.site -> customer "Sends a receipt to"'])
    for (const kind of ['person', 'external'])
      for (const hint of ['right-of', 'left-of', 'below', 'above'])
        for (const [name, S] of drawings(shopOf(kind, hint, arrow), 'shop'))
          assert.deepEqual(behindBoxes(S), [], `${name}, ${kind}, ${hint}, ${arrow}`);
});

test('an arrow of a queue goes around the boxes above and below it', () => {
  const model = Arc23.parse(
    's = system "S" {\n  a = queue "A"\n  b = service "B"\n  c = queue "C"\n  b below a\n  c below b\n  a -> c "Sends to"\n}\nu = person "U"\nu -> s.a "Uses"',
  );
  for (const [name, S] of drawings(model, 's')) assert.deepEqual(behindBoxes(S), [], name);
});

test('no arrow runs beside the border of the frame', () => {
  for (const kind of ['person', 'external'])
    for (const hint of ['right-of', 'left-of', 'below', 'above'])
      for (const [name, S] of drawings(shopOf(kind, hint), 'shop'))
        assert.deepEqual(besideBorder(S), [], `${name}, ${kind}, ${hint}`);
});

test('a frame that grows for its title does not stop beside an arrow', () => {
  const model = Arc23.parse(`s = system "S" {
  n0 = storage "Box 0"
  n1 = person "Box 1"
  n2 = database "Box 2"
  n3 = service "Box 3"
  n1 below n0
  n2 below n1
  n3 below n0
  n2 -> n0 "Reads data in the" "HTTPS"
  n1 -> n2 "Reads data in the" "HTTPS"
}
o0 = external "Out 0"
o1 = external "Out 1"
s.n2 -> o0 "Sends to"
s.n1 -> o0 "Sends to"
s.n1 -> o1 "Sends to"`);
  for (const [name, S] of drawings(model, 's')) assert.deepEqual(besideBorder(S), [], name);
});

test('in a row, the arrow of a person and the one between boxes go around by different sides, in every style', () => {
  for (const [name, S] of drawings(shopOf('person', 'right-of'), 'shop')) {
    const [a, b] = ['shop.site shop.orders', 'customer shop.site'].map(ends =>
      longStretches(S.edges.find(e => `${e.a} ${e.b}` === ends)),
    );
    const shared = a.filter(p =>
      b.some(q => p[0] === q[0] && Math.abs(p[1] - q[1]) < 8 && Math.min(p[3], q[3]) - Math.max(p[2], q[2]) > 40),
    );
    assert.deepEqual(shared, [], name);
  }
});

test('an arrow to the frame that goes around a box does not run beside the border either', () => {
  const model = Arc23.parse(`s = system "S" {
  n0 = service "B0"
  o2 left-of n0
  o3 above o2
  o1 left-of o0
}
o0 = person "O0"
o1 = person "O1"
o2 = external "O2"
o3 = person "O3"
o0 -> s "Calls"
o1 -> s "Calls"
o2 -> s "Calls"
o3 -> s "Calls"`);
  for (const [name, S] of drawings(model, 's')) assert.deepEqual(besideBorder(S), [], name);
});

test('an arrow that passes between a box and the border of the frame stays 20 px from the box', () => {
  for (const kind of ['person', 'external'])
    for (const hint of ['above', 'left-of']) {
      const model = Arc23.parse(
        `s = system "S" {\n  a = service "A"\n  b = service "B"\n  a ${hint} b\n}\no = ${kind} "O"\no -> s.b "Calls"`,
      );
      for (const [name, S] of drawings(model, 's')) {
        const a = S.nodes.find(n => n.id === 's.a'),
          // how far a point is from the box, along one axis
          out = (v, start, size) => Math.max(start - v, v - start - size, 0),
          gaps = S.edges[0].pts.map(([x, y]) => Math.hypot(out(x, a.x, Arc23.BOX_WIDTH), out(y, a.y, Arc23.BOX_HEIGHT)));
        assert.ok(Math.min(...gaps) >= 20, `${name}, ${kind}, ${hint}: ${Math.min(...gaps)} px`);
      }
    }
});

test('the text of each parallel arrow leaves every head to be seen, and is over no other arrow, box or title', () => {
  const rect = (x, y, w, h) => [x - w, y - h, x + w, y + h],
    meet = (a, b) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3],
    LONG = 'Tells the changes of the entries to the',
    outer = (from, to, one, two) =>
      `shop = system "Shop" {\n  n0 = database "Items"\n  n1 = database "Orders"\n  n2 = web "Site"\n  n3 = service "Stock"\n}\n` +
      `e0 = external "Partner"\nshop.n1 -> shop.n3 "Uses" "Kafka, port 9092"\n` +
      `${from} -> ${to} "${one}" "Kafka, port 9092"\n${from} -> ${to} "${two}" "Kafka, port 9092"\n${to} -> ${from} "${LONG}" "Kafka, port 9092"\n`;
  let parallel = 0;
  for (const text of [
    outer('shop.n2', 'e0', 'Reads pending messages from the', LONG),
    outer('e0', 'shop.n2', LONG, 'Reads and writes entries in the'),
  ])
    for (const style of ['sketch', 'c4', 'c4-classic'])
      for (const direction of ['horizontal', 'vertical']) {
        const M = Arc23.parse(text);
        for (const level of Arc23.levelsOf(M)) {
          const scene = Arc23.compose(M, level, 1200, 750, direction, style),
            { size, techSize, seen } = scene.style.arrows.text,
            inkOf = e => {
              const w = (Math.max(...e.text.map((t, j) => Arc23.emWidth(t) * (e.isTech[j] ? techSize : size))) / 2) * seen;
              return rect(...e.labelAt, w, e.text.length * 8 + e.shift.at(-1));
            };
          for (const e of scene.edges) {
            const r = inkOf(e),
              where = `${style}, ${direction}, ${level || 'overview'}, ${e.a} > ${e.b}`;
            if (e.a === 'e0' || e.b === 'e0') parallel++;
            for (const q of scene.edges) {
              assert.ok(!meet(r, Arc23.headOf(q.pts)), `${where}: over the head of ${q.a} > ${q.b}`);
              if (q === e) continue;
              assert.ok(!Arc23.crossesRect(q.pts, r), `${where}: over ${q.a} > ${q.b}`);
              assert.ok(!meet(r, inkOf(q)), `${where}: over the text of ${q.a} > ${q.b}`);
            }
            for (const n of scene.nodes)
              assert.ok(!meet(r, [n.x, n.y, n.x + Arc23.BOX_WIDTH, n.y + Arc23.BOX_HEIGHT]), `${where}: over ${n.id}`);
            if (scene.titleAt === null) continue;
            const { align, middle, halfHeight, width } = scene.style.frame.title,
              half = width(M, M.nodes.get(level)) / 2,
              title = rect(scene.titleAt + (align === 'left' ? half : 0), scene.titleBase + middle, half, halfHeight);
            assert.ok(!meet(r, title), `${where}: over the title`);
            assert.ok(title[0] > scene.frame[0] && title[2] < scene.frame[2], `${where}: title in the frame`);
          }
        }
      }
  // the two of the site are one arrow in the Overview
  assert.equal(parallel, 60);
});

test('in C4 Classic, every arrow of a service touches its hexagon, from any side, straight or curved', { skip: NO_MODELS }, () => {
  const outline = Arc23.shapeParts('hexagon', 0, 0)[0][1],
    toStretch = ([x, y], [a, b], [c, d]) => {
      const u = Math.max(0, Math.min(1, ((x - a) * (c - a) + (y - b) * (d - b)) / ((c - a) ** 2 + (d - b) ** 2 || 1)));
      return Math.hypot(a + u * (c - a) - x, b + u * (d - b) - y);
    },
    distance = p => Math.min(...outline.slice(1).map((q, i) => toStretch(p, outline[i], q))),
    isIn = ([x, y]) =>
      outline.slice(1).reduce((is, q, i) => {
        const p = outline[i];
        return p[1] > y !== q[1] > y && x < p[0] + ((q[0] - p[0]) * (y - p[1])) / (q[1] - p[1]) ? !is : is;
      }, false),
    // boxes on every side, and several arrows on each one, which so are far from its middle
    around =
      's = system "S" {\n  m = service "M"\n' +
      ['left-of m', 'right-of m', 'above m', 'below m'].map((at, i) => `  k${i} = web "K${i}"\n  k${i} ${at}\n`).join('') +
      '  c0 = web "C0"\n  c0 above k0\n  c1 = web "C1"\n  c1 above k1\n  c2 = web "C2"\n  c2 below k0\n  c3 = web "C3"\n  c3 below k1\n' +
      ['k0', 'k1', 'k2', 'k3', 'c0', 'c1', 'c2', 'c3'].map(k => `  ${k} -> m "Calls"\n  m --> ${k} "Tells"\n`).join('') +
      '}\n',
    // crossings, and arrows over a box that is not theirs
    faults = ({ nodes, edges }) => [
      edges.reduce((s, e, i) => s + edges.slice(0, i).reduce((t, q) => t + Arc23.countCrossings(e.pts, q.pts), 0), 0),
      edges.reduce(
        (s, e) =>
          s +
          nodes.filter(
            n => n.id !== e.a && n.id !== e.b && e.pts.some(([x, y]) => x > n.x + 3 && x < n.x + 201 && y > n.y + 3 && y < n.y + 155),
          ).length,
        0,
      ),
    ],
    texts = [['around', around], ...MODELS.map(f => [f, read(f)])];
  let ends = 0;
  const heights = new Set();
  for (const [name, text] of texts) {
    const model = Arc23.parse(text);
    for (const level of ['', ...model.nodes.keys()])
      for (const direction of ['horizontal', 'vertical'])
        for (const curved of [false, true]) {
          const [scene, plain] = ['c4-classic', 'c4'].map(style => Arc23.compose(model, level, 1200, 750, direction, style, undefined, false, curved)),
            [now, before] = [scene, plain].map(faults);
          // the longer ends cross nothing that the arrows of C4 Model do not
          assert.ok(now.every((v, i) => v <= before[i]), `${name}, ${level}, ${direction}: ${now}, and not ${before}`);
          for (const e of scene.edges)
            for (const [id, path] of [[e.a, e.pts], [e.b, [...e.pts].reverse()], [e.a, e.elbow], [e.b, [...e.elbow].reverse()]]) {
              const n = scene.nodes.find(n => n.id === id);
              if (!n || scene.style.shapeOf(model, n) !== 'hexagon') continue;
              const own = path.map(([x, y]) => [x - n.x, y - n.y]),
                where = `${name}, ${level}, ${direction}, ${curved ? 'curved' : 'straight'}: ${e.a} > ${e.b}`,
                d = distance(own[0]);
              ends++;
              if (name === 'around') heights.add(Math.round(own[0][1] / 10));
              assert.ok(!isIn(own[0]) && d > 5 && d < 10, `${where} ends ${d} from ${id}`);
              assert.ok(!own.some(isIn), `${where} passes over ${id}`);
            }
        }
  }
  assert.ok(ends > 500, `${ends} ends`);
  assert.ok(heights.size > 8, `at ${heights.size} heights`);
});

test('in C4 Classic, an arrow that bends beside a hexagon does it little, and after more than the length of its head', { skip: NO_TESTS }, () => {
  let bends = 0;
  for (const name of MODELS) {
    const model = Arc23.parse(read(name));
    for (const level of ['', ...model.nodes.keys()])
      for (const direction of ['horizontal', 'vertical']) {
        const scene = Arc23.compose(model, level, 1200, 750, direction, 'c4-classic', undefined, false, false);
        scene.edges.forEach((e, i) => {
          // one that goes around boxes has bends of its own
          if (!scene.plain || scene.plain.edges[i].elbow.length > 2) return;
          for (const id of [e.a, e.b]) {
            const n = scene.nodes.find(n => n.id === id);
            if (!n || scene.style.shapeOf(model, n) !== 'hexagon' || e.elbow.length < 3) continue;
            const [a, b, c] = id === e.a ? e.elbow : [...e.elbow].reverse(),
              angle = Math.abs(Math.atan2(b[1] - a[1], b[0] - a[0]) - Math.atan2(c[1] - b[1], c[0] - b[0])),
              where = `${name}, ${level}, ${direction}: ${e.a} > ${e.b}`;
            bends++;
            assert.ok(Math.hypot(b[0] - a[0], b[1] - a[1]) >= 16, `${where}: a short piece`);
            assert.ok((Math.min(angle, 2 * Math.PI - angle) * 180) / Math.PI < 40, `${where}: ${angle}`);
          }
        });
      }
  }
  assert.ok(bends > 10, `${bends} bends`);
});
