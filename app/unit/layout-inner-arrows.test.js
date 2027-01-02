// What an arrow between an element and the frame around it costs: a level with one is drawn as many times as without it, and
// the attempts of a drop take only the boxes.
const test = require('node:test'),
  assert = require('node:assert'),
  { Arc23 } = require('./helpers.js');

const { parse, compose, STYLES } = Arc23,
  INNER = '  c1 -> store "Sends orders to" "HTTPS"\n';

// count elements with many arrows between them, and six neighbors
function level(count, seed, inner = '') {
  let state = seed * 7919 + count;
  const random = n => (state = (state * 48271) % 2147483647) % n,
    sentences = ['Uses', 'Sends orders to', 'Reads and writes data in the', 'Publishes the events of'],
    words = () => ` "${sentences[random(4)]}" "HTTPS"\n`,
    done = new Set();
  let text = 'store = system "Store" {\n';
  for (let i = 0; i < count; i++) text += `  c${i} = service "Service ${i}"\n`;
  for (let i = 1; i < count; i++) {
    for (const from of [Math.max(0, i - 1 - random(6)), Math.max(0, i - 1 - random(6))]) {
      if (done.has(from + '>' + i)) continue;
      done.add(from + '>' + i);
      text += `  c${from} -> c${i}${words()}`;
    }
  }
  text += inner + '}\n';
  for (let i = 0; i < 6; i++) text += `n${i} = external "Neighbor ${i}"\n${i % 2 ? `n${i} -> store.c${random(count)}` : `store.c${random(count)} -> n${i}`}${words()}`;
  return text;
}

// how many times the boxes of a level are put in their layers, which each drawing of it does
function drawingsOf(draw) {
  const { parallelGroups } = Arc23;
  let count = 0;
  Arc23.parallelGroups = edges => (count++, parallelGroups(edges));
  try {
    draw();
  } finally {
    Arc23.parallelGroups = parallelGroups;
  }
  return count;
}

test('an arrow to the frame does not make a level be drawn more times, nor the attempts of a drop draw the arrows', () => {
  for (const count of [8, 20])
    for (const seed of [1, 2])
      for (const style of STYLES)
        for (const [direction, onlyBoxes] of [['auto', false], ['horizontal', false], ['vertical', false], ['horizontal', true], ['vertical', true]]) {
          const [without, with_] = ['', INNER].map(inner => {
            const model = parse(level(count, seed, inner));
            return drawingsOf(() => compose(model, 'store', 1200, 750, direction, style, undefined, onlyBoxes));
          });
          assert.ok(without > 0);
          assert.ok(with_ <= without, `${count} elements, ${seed}, ${style}, ${direction}${onlyBoxes ? ', only the boxes' : ''}: ${with_} and not ${without}`);
        }
});

test('where the boxes may be is known without drawing an arrow, also with one to the frame', () => {
  const model = parse(level(8, 1, '  alone = service "Alone"\n' + INNER));
  for (const style of STYLES) assert.ok(Arc23.boxesMayBe(model, 'store', 'horizontal', style)?.length, style);
});

test('the boxes alone, with the room of the frame, are where the complete drawing has them', () => {
  let larger = 0;
  for (let seed = 1; seed <= 20; seed++)
    for (const style of STYLES)
      for (const direction of ['horizontal', 'vertical']) {
        const model = parse(level(4, seed, INNER)),
          scene = compose(model, 'store', 1200, 750, direction, style),
          { nodes } = compose(model, 'store', 1200, 750, direction, style, undefined, true),
          places = list => list.map(({ id, x, y }) => [id, Math.round(x), Math.round(y)]);
        if (scene.arrowRoom) larger++;
        assert.deepEqual(places(Arc23.awayBy(nodes, scene.arrowRoom, Arc23.styleOf(style))), places(scene.nodes), `${seed} ${style} ${direction}`);
      }
  assert.ok(larger > 4);
});
