const test = require('node:test'),
  assert = require('node:assert'),
  path = require('node:path'),
  { Arc23, read, MODELS } = require('./helpers.js');

const { BOX_WIDTH: WIDTH, BOX_HEIGHT: HEIGHT } = Arc23,
  // along each side of the frame: the axis, the size of a box and the normal gap
  ALONG = { horizontal: [1, HEIGHT, 60], vertical: [0, WIDTH, 84] },
  DIRECTIONS = Object.keys(ALONG),
  drawn = (text, level, direction, style, onlyBoxes = false) =>
    Arc23.compose(Arc23.parse(text), level, 1200, 750, direction, style, undefined, onlyBoxes),
  placesOf = scene => new Map(scene.nodes.map(n => [n.id, [n.x, n.y]])),
  near = (a, b, message) => assert.ok(Math.abs(a - b) < 0.1, `${message}: ${a} and ${b}`),
  // the four sides, by the direction and by who starts the arrows, in the three styles
  everySide = check => {
    for (const style of Arc23.STYLES)
      for (const direction of DIRECTIONS)
        for (const isBefore of [true, false])
          check({ style, direction, isBefore, at: `${style} ${direction} ${isBefore ? 'before' : 'after'}` });
  };

// A system whose boxes at one side, k0 to k3, are far apart, and outer boxes, from o0 on, each one linked to the box of this
// number. They are written in the opposite order, and the lines are of the system
const TARGETS = { 1: [0], 2: [0, 3], 3: [0, 1, 3], 4: [0, 1, 2, 3] },
  spread = (targets, isBefore, ...lines) =>
    [
      's = system "S" {',
      '  h = service "Hub"',
      ...[0, 1, 2, 3].map(i => `  k${i} = service "K${i}"`),
      ...[0, 1, 2, 3].map(i => (isBefore ? `  k${i} -> h "Calls"` : `  h -> k${i} "Calls"`)),
      ...lines.map(l => `  ${l}`),
      '}',
      ...targets.map((_, i) => `o${i} = external "O${i}"`).reverse(),
      ...targets.map((k, i) => (isBefore ? `o${i} -> s.k${k} "Uses"` : `s.k${k} -> o${i} "Uses"`)),
    ].join('\n');

// asserts that these boxes are in this order, with the normal gap, and gives the middle of them
function together(places, ids, direction, at) {
  const [axis, size, gap] = ALONG[direction],
    list = ids.map(i => places.get(i));
  list.slice(1).forEach((p, i) => {
    near(p[axis] - list[i][axis], size + gap, `${at}: gap after ${ids[i]}`);
    near(p[1 - axis], list[i][1 - axis], `${at}: same line`);
  });
  return (list[0][axis] + list.at(-1)[axis] + size) / 2;
}
// the middle of the inner boxes along a side
const middleOf = (scene, direction) => {
  const [axis, size] = ALONG[direction],
    places = scene.nodes.filter(n => !n.ext).map(n => [n.x, n.y][axis]);
  return (Math.min(...places) + Math.max(...places) + size) / 2;
};

test('two or more outer boxes of one side go together to its middle, in the order of what they are linked to', () => {
  everySide(({ style, direction, isBefore, at }) => {
    for (const count of [2, 3, 4]) {
      const scene = drawn(spread(TARGETS[count], isBefore), 's', direction, style),
        ids = TARGETS[count].map((_, i) => 'o' + i);
      near(together(placesOf(scene), ids, direction, at), middleOf(scene, direction), `${at}, ${count} boxes`);
    }
  });
});

test('the group is the same when a position is written for an inner box', () => {
  everySide(({ style, direction, isBefore, at }) => {
    // the place where k1 already is
    const line = direction === 'horizontal' ? 'k1 below k0' : 'k1 right-of k0';
    for (const count of [2, 3, 4]) {
      const ids = TARGETS[count].map((_, i) => 'o' + i),
        [free, hinted] = [[], [line]].map(l => drawn(spread(TARGETS[count], isBefore, ...l), 's', direction, style)),
        [a, b] = [free, hinted].map(scene => together(placesOf(scene), ids, direction, at) - middleOf(scene, direction));
      near(a, 0, `${at}, ${count} boxes`);
      near(b, 0, `${at}, ${count} boxes, with the line`);
    }
  });
});

test('an outer box with a position beside another goes to the middle of the side with it, in the order written', () => {
  everySide(({ style, direction, isBefore, at }) => {
    const [after, before] = direction === 'horizontal' ? ['below', 'above'] : ['right-of', 'left-of'];
    for (const [line, ids] of [
      [`o1 ${after} o0`, ['o0', 'o1']],
      [`o0 ${before} o1`, ['o0', 'o1']],
      [`o0 ${after} o1`, ['o1', 'o0']],
    ]) {
      const scene = drawn(spread(TARGETS[2], isBefore, line), 's', direction, style),
        middle = together(placesOf(scene), ids, direction, `${at}, ${line}`);
      // the other order may cross the arrows, and then the two stay where they were
      if (ids[0] === 'o0') near(middle, middleOf(scene, direction), `${at}, ${line}`);
    }
    // the third one, with no position, stays with them
    const scene = drawn(spread(TARGETS[3], isBefore, `o1 ${after} o0`), 's', direction, style);
    near(together(placesOf(scene), ['o0', 'o1', 'o2'], direction, at), middleOf(scene, direction), `${at}, three`);
  });
});

test('a box with a position beside an inner one stays there, and the group goes as close to the middle as it fits', () => {
  everySide(({ style, direction, isBefore, at }) => {
    const [axis, size, gap] = ALONG[direction],
      away = direction === 'horizontal' ? (isBefore ? 'left-of' : 'right-of') : isBefore ? 'above' : 'below',
      line = `o3 ${away} k3`,
      scene = drawn(spread([0, 0, 2, 3], isBefore, line), 's', direction, style),
      places = placesOf(scene);
    near(places.get('o3')[axis], places.get('s.k3')[axis], `${at}: beside k3`);
    together(places, ['o0', 'o1', 'o2'], direction, at);
    near(places.get('o3')[axis] - places.get('o2')[axis], size + gap, `${at}: the closest free place`);
  });
});

test('a single outer box stays beside what it is linked to, and an Overview without a frame has no sides', () => {
  everySide(({ style, direction, isBefore, at }) => {
    const [axis] = ALONG[direction];
    for (const lines of [[], [direction === 'horizontal' ? 'k1 below k0' : 'k1 right-of k0']]) {
      const places = placesOf(drawn(spread(TARGETS[1], isBefore, ...lines), 's', direction, style));
      // the boxes of a layer are never exactly in line with no position written
      assert.ok(Math.abs(places.get('o0')[axis] - places.get('s.k0')[axis]) < 10, at);
    }
    // the same boxes with no system around them: how far o0 and o1 were from the hub in version 67, adjusted for the Sketch margins in version 70
    const text = spread(TARGETS[2], isBefore).replace(/^s = .*|^}$/gm, '').replaceAll('s.', ''),
      places = placesOf(drawn(text, '', direction, style)),
      expected = { horizontal: isBefore ? [363, 145] : [-327, 327], vertical: isBefore ? [488, 200] : [-432, 432] }[direction];
    expected.forEach((v, i) => assert.ok(Math.abs(places.get('o' + i)[axis] - places.get('h')[axis] - v) <= 1, `${at}: o${i}`));
  });
});

test('the outer boxes of the company go together too', () => {
  const text =
    'a = system "A"\nb = system "B"\nc = system "C"\nd = system "D"\n' +
    'a -> b "Calls"\na -> c "Calls"\na -> d "Calls"\n' +
    'q = external "Q"\np = external "P"\nb -> p "Uses"\nd -> q "Uses"';
  for (const style of Arc23.STYLES)
    for (const direction of DIRECTIONS) {
      const scene = drawn(text, '', direction, style);
      near(together(placesOf(scene), ['p', 'q'], direction, style), middleOf(scene, direction), `${style} ${direction}`);
    }
});

test('no box with no connection moves because the outer ones go together', () => {
  // with the outer boxes together, an arrow leaves a place that b3 would take
  const text =
    's = system "S" {\n  b0 = service "B0"\n  b1 = service "B1"\n  b2 = service "B2"\n  b3 = service "B3"\n' +
    '  b2 -> b1 "Sends"\n  b1 -> b0 "Sends"\n}\n' +
    ['o0 -> s.b2', 's.b1 -> o1', 's.b2 -> o2', 'o3 -> s.b2', 'o4 -> s.b2']
      .map((l, i) => `o${i} = external "O${i}"\n${l} "Uses it"\n`)
      .join('');
  for (const style of Arc23.STYLES) {
    const places = placesOf(drawn(text, 's', 'horizontal', style)),
      [b2, b3] = ['s.b2', 's.b3'].map(i => places.get(i));
    assert.deepEqual([b3[0] - b2[0], Math.round(b3[1] - b2[1])], [800, style === 'sketch' ? 266 : 251], style);
    assert.deepEqual(placesOf(drawn(text, 's', 'horizontal', style, true)), places, style);
  }
});

// The arrows that crossed in each level when every outer box was beside what it is linked to, in any style. The levels that
// are not here had none, and in all of them no text and no arrow was over a box, nor a text over another
const CROSSED = {
  'agent.arc agent': 1,
  'hints.arc shop': 1,
  'landscape.arc ': 1,
  'many-boxes.arc big': 6,
  'always-on-agent.arc agent': 1,
  'internet-banking.arc banking.backend': 2,
};

test('in the examples and in the test models, going together crosses no more arrows and covers no box', () => {
  const isOver = ([a, b, c, d], [x, y, z, w]) => a + 3 < z && c - 3 > x && b + 3 < w && d - 3 > y;
  for (const file of MODELS) {
    const text = read(file);
    for (const level of Arc23.levelsOf(Arc23.parse(text)))
      for (const style of Arc23.STYLES)
        for (const direction of DIRECTIONS)
          for (const curved of [false, true]) {
            const args = [Arc23.parse(text), level, 1200, 750, direction, style, undefined],
              { nodes, edges, labelBoxes } = Arc23.compose(...args, false, curved),
              at = `${path.basename(file)} ${level} ${style} ${direction}${curved ? ' curved' : ''}`,
              boxes = nodes.map(n => [n.x, n.y, n.x + WIDTH, n.y + HEIGHT]),
              texts = labelBoxes.map(([x, y, w, h]) => [x - w, y - h, x + w, y + h]);
            let crossed = 0;
            edges.forEach((e, i) => {
              for (const q of edges.slice(0, i)) crossed += Arc23.countCrossings(e.pts, q.pts);
              boxes.forEach((b, k) => {
                if ([e.a, e.b].includes(nodes[k].id)) return;
                assert.ok(
                  !e.pts.some(([x, y]) => x > b[0] + 3 && x < b[2] - 3 && y > b[1] + 3 && y < b[3] - 3),
                  `${at}: an arrow over ${nodes[k].id}`,
                );
              });
            });
            assert.ok(crossed <= (CROSSED[`${path.basename(file)} ${level}`] ?? 0), `${at}: ${crossed} crossings`);
            texts.forEach((t, i) => {
              assert.ok(!boxes.some(b => isOver(t, b)), `${at}: a text over a box`);
              assert.ok(!texts.slice(0, i).some(q => isOver(t, q)), `${at}: a text over another`);
            });
            // what the attempts of a drag take
            assert.deepEqual(placesOf(Arc23.compose(...args, true, curved)), placesOf({ nodes }), at);
          }
  }
});

// four boxes in a system, with the arrows given
const four = (...arrows) =>
  `s = system "S" {\n${[0, 1, 2, 3].map(i => `  k${i} = service "K${i}"\n`).join('')}${arrows.map(l => `  ${l} "Calls"\n`).join('')}}\n` +
  'o0 = external "O0"\no1 = external "O1"\n';

test('a group that would cross an arrow in the middle of its side goes to the middle of what it is linked to, or stays', () => {
  for (const style of Arc23.STYLES) {
    const beside = drawn(four('k1 -> k3', 'k3 -> k0') + 's.k2 -> o0 "Uses"\ns.k2 -> o1 "Uses"', 's', 'horizontal', style),
      middle = together(placesOf(beside), ['o0', 'o1'], 'horizontal', style);
    assert.ok(Math.abs(middle - placesOf(beside).get('s.k2')[1] - HEIGHT / 2) < 2, `${style}: beside k2`);
    assert.ok(Math.abs(middle - middleOf(beside, 'horizontal')) > 100, `${style}: not in the middle of the side`);
    const apart = placesOf(
      drawn(four('k2 -> k3', 'k2 -> k1', 'k0 -> k3', 'k0 -> k1') + 's.k0 -> o0 "Uses"\ns.k2 -> o1 "Uses"', 's', 'horizontal', style),
    );
    assert.ok(apart.get('o1')[1] - apart.get('o0')[1] > 600, `${style}: where they were`);
  }
});

test('a group goes to the middle of its side when the frame only grows a little for it', () => {
  const boxes = [0, 1, 2, 3].map(i => `  k${i} = service "Box ${i}"\n`),
    outer = [0, 1, 2].map(i => `o${i} = external "Out ${i}"\n`),
    pair =
      `s = system "Shop" {\n${boxes.join('')}  k0 -> k1 "Copies to"\n  k0 -> k2 "Asks for the balance of"\n` +
      `  k2 -> k3 "Copies to"\n}\n${outer.slice(0, 2).join('')}s.k0 -> o0 "Pays with"\ns.k3 -> o1 "Pays with"`,
    three =
      `s = system "Shop" {\n${boxes.slice(0, 3).join('')}  k0 -> k1 "Reads"\n  k1 -> k2 "Copies to"\n}\n` +
      `${outer.join('')}o0 -> s.k0 "Pays with"\no1 -> s.k0 "Reads"\no2 -> s.k2 "Uses"`;
  for (const style of ['c4', 'c4-classic'])
    for (const [text, ids] of [
      [pair, ['o1', 'o0']],
      [three, ['o0', 'o1', 'o2']],
    ]) {
      const scene = drawn(text, 's', 'vertical', style),
        at = `${style}, ${ids.length} boxes`;
      near(together(placesOf(scene), ids, 'vertical', at), middleOf(scene, 'vertical'), at);
      assert.deepEqual(placesOf(drawn(text, 's', 'vertical', style, true)), placesOf(scene), at);
    }
});

test('a group is not in the middle of its side when an arrow would go around the boxes, much further out', () => {
  // the boxes of the store of the test models
  const text =
    's = system "E-commerce Platform" {\n' +
    ['storefront', 'gateway', 'iam', 'orders', 'cache', 'db', 'topic', 'warehouse', 'notifications']
      .map(i => `  ${i} = service "${i}"\n`)
      .join('') +
    '  storefront -> iam "Signs customers in with"\n  storefront -> gateway "Sends requests to the"\n' +
    '  gateway -> iam "Validates access tokens with"\n  gateway -> orders "Routes order requests to the"\n' +
    '  orders -> cache "Looks up recent orders in the"\n  orders -> db "Reads and writes orders in the"\n' +
    '  orders --> topic "Publishes"\n  topic --> notifications "Are delivered to the"\n' +
    '  topic --> warehouse "Are exported to the"\n}\n' +
    'payment = external "Payment Gateway"\nemail = external "Email Provider"\n' +
    's.orders -> payment "Charges customers through the"\ns.notifications -> email "Sends messages through the"';
  for (const style of Arc23.STYLES) {
    const scene = drawn(text, 's', 'vertical', style),
      left = Math.min(...scene.nodes.filter(n => !n.ext).map(n => n.x)),
      middle = together(placesOf(scene), ['email', 'payment'], 'vertical', style);
    assert.ok(middle - middleOf(scene, 'vertical') > 300, `${style}: beside what they are linked to`);
    if (style === 'sketch') near(left - scene.frame[0], 36, 'Sketch: no arrow goes around the boxes');
    else assert.ok(left - scene.frame[0] < 30, `${style}: no arrow goes around the boxes`);
  }
});

test('a box written beside an inner one keeps its place when a group is on the same side', () => {
  // o1 is behind o0, and o2 has the place where o0 would go. The numbers are how far they were from k0 in version 67
  const BESIDE = {
    'right-of': { sketch: [390, 678, 1078], c4: [380, 668, 1068] },
    'left-of': { sketch: [-390, -678, -1078], c4: [-380, -668, -1068] },
    below: { sketch: [290, 508, 798], c4: [342, 560, 850] },
    above: { sketch: [-334, -552, -842], c4: [-284, -502, -792] },
  };
  for (const [side, expected] of Object.entries(BESIDE)) {
    const direction = side.endsWith('-of') ? 'horizontal' : 'vertical',
      isBefore = side === 'left-of' || side === 'above',
      outer = ['o0', 'o1', 'o2'],
      text =
        `s = system "S" {\n  k0 = service "K0"\n  o1 ${side} o0\n  o2 ${side} k0\n}\n` +
        outer.map(i => `${i} = external "${i}"\n${isBefore ? `${i} -> s.k0` : `s.k0 -> ${i}`} "Uses"`).join('\n');
    for (const style of Arc23.STYLES) {
      const places = placesOf(drawn(text, 's', direction, style)),
        [axis] = ALONG[direction],
        [at, inner] = [`${style} ${side}`, places.get('s.k0')];
      for (const i of outer) near(places.get(i)[axis], inner[axis], `${at}: ${i} in line`);
      ['o2', 'o0', 'o1'].forEach((i, k) => {
        const away = places.get(i)[1 - axis] - inner[1 - axis];
        assert.equal(Math.round(away), expected[style === 'sketch' ? 'sketch' : 'c4'][k], `${at}: ${i}`);
      });
      assert.deepEqual(placesOf(drawn(text, 's', direction, style, true)), places, at);
    }
  }
});
