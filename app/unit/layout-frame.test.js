const test = require('node:test'),
  assert = require('node:assert'),
  { Arc23, read, MODELS, BOX, PLACED, NO_EXAMPLES, NO_TESTS } = require('./helpers.js');

// in the vertical direction, no arrow goes over the title of the frame
test('no arrow goes over the title of the frame, which stays inside it', { skip: NO_EXAMPLES }, () => {
  let count = 0;
  const check = (model, level, style, direction, width) => {
    const S = Arc23.compose(model, level, width, 750, direction, style),
      n = model.nodes.get(level),
      [x0, y0, x1, y1] = S.frame,
      w = n.title.length * (style === 'sketch' ? 11 : 10),
      at =
        style === 'sketch'
          ? [S.titleAt - w / 2, y0 + 22, S.titleAt + w / 2, y0 + 44]
          : [S.titleAt, y1 - 46, S.titleAt + w, y1 - 10],
      name = `${level} ${style} ${direction}`;
    for (const e of S.edges) assert.ok(!Arc23.crossesRect(e.pts, at), `${name}: ${e.a} > ${e.b}`);
    assert.ok(at[0] >= x0 + 8 && at[2] <= x1 - 8, `${name}: title out of the frame`);
    for (const q of S.nodes)
      if (q.ext)
        assert.ok(
          q.x >= x1 || q.x + Arc23.BOX_WIDTH <= x0 || q.y >= y1 || q.y + Arc23.BOX_HEIGHT <= y0,
          `${name}: ${q.id} in the frame`,
        );
    count++;
  };
  for (const name of ['ecommerce', 'digital-bank', 'always-on-agent', 'internet-banking']) {
    const M = Arc23.parse(read(`../examples/${name}.arc`));
    for (const level of Arc23.levelsOf(M).filter(Boolean))
      for (const style of Arc23.STYLES)
        for (const direction of ['horizontal', 'vertical']) check(M, level, style, direction, 1200);
  }
  // a frame with a single column: it grows to the side to fit the title beside the arrow
  const narrow = Arc23.parse(
    'u = person "U"\ns = system "A very long name of a system" {\n a = web "A"\n b = web "B"\n a -> b\n}\ne = external "E"\nu -> s.a\ns.b -> e',
  );
  for (const style of ['sketch', 'c4']) check(narrow, 's', style, 'vertical', 1200);
  assert.ok(count > 25);
  // with no arrow in the way, the title stays in its usual place
  const S = Arc23.compose(Arc23.parse(read('../examples/ecommerce.arc')), 'ecommerce', 1200, 750, 'horizontal');
  assert.equal(S.titleAt, (S.frame[0] + S.frame[2]) / 2);
});

test('a system with nothing inside has its frame, and who connects to it stays outside', () => {
  const M = Arc23.parse(
    'u = person "U"\ns = system "S"\ne = external "E"\nu -> s "Uses"\ns -> e "Calls"\nz = system "Alone"',
  );
  for (const style of Arc23.STYLES)
    for (const direction of ['horizontal', 'vertical']) {
      const S = Arc23.compose(M, 's', 1200, 750, direction, style),
        [left, top, right, bottom] = S.frame;
      assert.deepEqual(S.nodes.map(n => n.id).sort(), ['e', 'u']);
      assert.equal(S.edges.length, 2);
      for (const { x, y } of S.nodes)
        assert.ok(Math.max(left - x - Arc23.BOX_WIDTH, x - right, top - y - Arc23.BOX_HEIGHT, y - bottom) >= 40);
      const alone = Arc23.compose(M, 'z', 1200, 750, direction, style);
      assert.equal(alone.frame.length, 4);
      assert.deepEqual(alone.nodes, []);
      assert.ok(alone.bounds.every(Number.isFinite));
    }
  assert.deepEqual(Arc23.levelsOf(M), [''], 'and it does not become an image');
});

// how high the band of the title of a frame is, and where: at its top in Sketch and at its bottom in C4
const bandHeight = isC4 => Arc23.frameMargins(Arc23.styleOf(isC4 ? 'c4' : 'sketch'))[isC4 ? 3 : 1],
  // with the lines of a long title after the first one
  bandOf = (isC4, { frame: [x0, y0, x1, y1], titleLines = [''] }) => {
    const height = bandHeight(isC4) + (titleLines.length - 1) * Arc23.styleOf(isC4 ? 'c4' : 'sketch').frame.title.line;
    return [x0, isC4 ? y1 - height : y0, x1, isC4 ? y1 : y0 + height];
  };

// the lines of the title, as drawn
function assertTitleInBand(scene, model, level, where) {
  const isC4 = scene.style.id !== 'sketch',
    [, y0, , y1] = bandOf(isC4, scene),
    svg = Arc23.paint(scene, model, level, false);
  for (const size of isC4 ? [18, 12] : [22]) {
    const found = svg.match(new RegExp(`<text x="[^"]+" y="([^"]+)"[^>]* font-size="${size}"`));
    // the letters go up and down from the line by less than these parts of their size
    assert.ok(found[1] - size * 0.8 >= y0 + 8 && +found[1] + size * 0.3 <= y1 - 8, `title of ${where}`);
  }
}

test('no box enters the band of the title of the frame, and the title is inside it', { skip: NO_TESTS }, () => {
  let frames = 0;
  for (const isC4 of [false, true]) assert.equal(bandHeight(isC4) % 8, 0, 'a multiple of 8');
  for (const [name, text] of [...MODELS.map(f => [f, read(f)]), ['placed', PLACED]]) {
    const model = Arc23.parse(text);
    for (const level of Arc23.levelsOf(model))
      for (const style of Arc23.STYLES)
        for (const direction of ['horizontal', 'vertical'])
          for (const [w, h] of [
            [1200, 750],
            [500, 900],
          ]) {
            const scene = Arc23.compose(model, level, w, h, direction, style);
            if (!scene.frame || scene.nodes.every(n => n.ext)) continue;
            const isC4 = style !== 'sketch',
              [x0, y0, x1, y1] = bandOf(isC4, scene),
              where = `${name}, ${level}, ${style}, ${direction}, ${w}x${h}`;
            for (const n of scene.nodes)
              assert.ok(
                n.x >= x1 || n.x + BOX[0] <= x0 || n.y >= y1 - 0.01 || n.y + BOX[1] <= y0 + 0.01,
                `${n.id} in the band of ${where}`,
              );
            assertTitleInBand(scene, model, level, where);
            frames++;
          }
  }
  assert.ok(frames > 200, `${frames} frames`);
});

// with a box with no connection the frame grows, and the title goes with it
test('when a box with no connection makes the frame grow, the title goes to the band of the final frame', () => {
  const linked = loose =>
      `s = system "Shop" {\n a = web "A"\n b = service "B"\n a -> b "x"\n${loose}}\nu = person "U"\nu -> s.a "Uses"\ne = external "E"\ns.b -> e "Pays"`,
    one = linked(' l0 = service "L0"\n'),
    four = `s = system "Shop" {\n${[0, 1, 2, 3].map(i => ` l${i} = service "L${i}"\n`).join('')}}\ne = external "E"\ns -> e "Pays"`;
  for (const [text, smaller, style, direction, width, height, side] of [
    [one, linked(''), 'c4', 'horizontal', 1200, 750, 3],
    [one, linked(''), 'sketch', 'vertical', 1200, 750, 2],
    [four, four.replace(' l3 = service "L3"\n', ''), 'sketch', 'vertical', 500, 900, 1],
  ]) {
    const model = Arc23.parse(text),
      scene = Arc23.compose(model, 's', width, height, direction, style),
      { frame } = Arc23.compose(Arc23.parse(smaller), 's', width, height, direction, style),
      where = `${style} ${direction}, side ${side}`;
    assert.ok(Math.abs(scene.frame[side] - frame[side]) > 100, `the frame grows: ${where}`);
    assertTitleInBand(scene, model, 's', where);
    // no arrow goes near the title of these, in Sketch: it is in the middle
    if (style === 'sketch') assert.equal(scene.titleAt, (scene.frame[0] + scene.frame[2]) / 2, where);
  }
});

test('a level with nothing inside has the frame and the title that it has with its first box', () => {
  const text = 'a = system "A" {\n}\nb = external "B"\nc = external "C"\nd = system "D" {\n}\nb -> a\na -> c',
    empty = Arc23.parse(text),
    filled = Arc23.parse(text.replaceAll('{\n}', '{\n x = service "X"\n}'));
  for (const style of Arc23.STYLES)
    for (const [level, direction] of [
      ['a', 'horizontal'],
      ['a', 'vertical'],
      ['d', 'vertical'],
    ]) {
      const { frame, titleAt } = Arc23.compose(empty, level, 1200, 750, direction, style),
        name = `${level} ${style} ${direction}`;
      const scene = Arc23.compose(filled, level, 1200, 750, direction, style),
        [left, top, right, bottom] = Arc23.frameMargins(scene.style);
      assert.deepEqual(
        [scene.frame[2] - scene.frame[0], scene.frame[3] - scene.frame[1]],
        [Arc23.BOX_WIDTH + left + right, Arc23.BOX_HEIGHT + top + bottom],
        name,
      );
      assert.ok(Number.isFinite(scene.titleAt), name);
      assert.deepEqual(frame, scene.frame, name);
      assert.equal(titleAt, scene.titleAt, name);
    }
});

// ---------- a long title of the frame, in lines

const LONG = 'Order management and fulfilment platform for every store and warehouse of the company in South America',
  WORD = 'Pneumonoultramicroscopicsilicovolcanoconiosisresearchplatform',
  WAYS = ['below', 'above', 'right-of', 'left-of'],
  // a system with two boxes, one below the other, and outer boxes that connect to it
  linkedTo = name => `s = system "${name}" {\n a = web "A"\n b = service "B"\n a -> b "Calls"\n}
u = person "U"\ne = external "E"\nw = external "W"\nu -> s.a "Uses"\ns.b -> e "Charges"\nw -> s "Asks for a report"\n`,
  // a long title in each place where it matters: the outer boxes on each side, one arrow or many, loose boxes, a landscape
  longTitles = name => ({
    alone: [`s = system "${name}" {\n a = web "A"\n}`, 's'],
    linked: [linkedTo(name), 's'],
    loose: [linkedTo(name).replace('a = web', 'x = database "X"\n y = queue "Y"\n a = web'), 's'],
    ...Object.fromEntries(WAYS.map(side => [side, [linkedTo(name).replace(' a -> b', ` e ${side} a\n a -> b`), 's']])),
    container: [`s = system "S" {\n c = service "${name}" "" "Go" {\n k = component "K"\n }\n}\nu = person "U"\nu -> s.c.k`, 's.c'],
    landscape: [`title "${name}"\na = system "A"\nb = system "B"\nu = person "U"\nu -> a\na -> b\ne = external "E"\nb -> e`, ''],
  });

test('a text is broken between words, and a word only when it does not fit alone', () => {
  const wrap = (text, width) => Arc23.wrapWhole(text, width, t => t.length);
  assert.deepEqual(wrap('one two three four', 9), ['one two', 'three', 'four']);
  assert.deepEqual(wrap('  one  ', 9), ['one']);
  assert.deepEqual(wrap('', 9), []);
  assert.deepEqual(wrap('a abcdefghijkl b', 5), ['a', 'abcde', 'fghij', 'kl b']);
  // a letter with a loose accent and an emoji of several characters stay whole
  assert.deepEqual(wrap('e\u0301e\u0301e\u0301', 4), ['e\u0301e\u0301', 'e\u0301']);
  const family = '\u{1F468}\u200D\u{1F469}\u200D\u{1F467}';
  assert.deepEqual(wrap(family + family, 9), [family, family]);
  assert.deepEqual(wrap(family, 2), [family]);
  // the same in a browser with no Segmenter
  const { Segmenter } = Intl;
  try {
    delete Intl.Segmenter;
    assert.deepEqual(wrap(family + family, 9), [family, family]);
    assert.deepEqual(wrap('e\u0301e\u0301e\u0301', 4), ['e\u0301e\u0301', 'e\u0301']);
    assert.deepEqual(wrap('\u{1F600}\u{1F600}', 2), ['\u{1F600}', '\u{1F600}']);
  } finally {
    Object.defineProperty(Intl, 'Segmenter', { value: Segmenter, writable: true, configurable: true });
  }
});

test('a long title of a frame is whole, in lines inside it, over no box and no arrow', () => {
  for (const name of [LONG, WORD, `Our ${WORD} of today`, 'W'.repeat(40)])
    for (const [where, [text, level]] of Object.entries(longTitles(name))) {
      const model = Arc23.parse(text);
      for (const style of Arc23.STYLES)
        for (const direction of ['horizontal', 'vertical']) {
          const scene = Arc23.compose(model, level, 1200, 750, direction, style),
            isC4 = style !== 'sketch',
            at = `${name.slice(0, 12)}, ${where}, ${style}, ${direction}`,
            lines = scene.titleLines ?? [name],
            [x0, y0, x1, y1] = scene.frame,
            title = scene.titleBox;
          assert.equal(lines.join('').replaceAll(' ', ''), name.replaceAll(' ', ''), at);
          // a word is only broken in the frame that does not have room for it
          if (name === LONG) assert.equal(lines.join(' '), name, at);
          assert.ok(title[0] >= x0 + 8 && title[2] <= x1 - 8 && title[1] >= y0 + 8 && title[3] <= y1 - 6, `${at}: inside the frame`);
          const widest = Math.max(...lines.map(l => l.length)) * (isC4 ? 9 : 10);
          if (!name.startsWith('W')) assert.ok(title[2] - title[0] >= widest * 0.9, `${at}: the width of the lines`);
          // the frame does not become a long strip to have the title in one line
          const inner = scene.nodes.filter(n => !n.ext).map(n => n.x);
          assert.ok(x1 - x0 <= 3 * (Math.max(...inner) - Math.min(...inner) + BOX[0] + (isC4 ? 60 : 2 * 36)), `${at}: the frame is ${x1 - x0} wide`);
          for (const n of scene.nodes) {
            const box = [n.x, n.y, n.x + BOX[0], n.y + BOX[1]],
              meets = r => r[0] < box[2] && r[2] > box[0] && r[1] < box[3] && r[3] > box[1];
            assert.ok(!meets(title), `${at}: over ${n.id}`);
            assert.ok(n.ext ? !meets(scene.frame) : meets(scene.frame), `${at}: ${n.id} on its side of the frame`);
          }
          for (const e of scene.edges) assert.ok(!Arc23.crossesRect(e.pts, title), `${at}: under ${e.a} > ${e.b}`);
          // what is drawn: a line of the text for each one, at the height of a line from the one before
          const svg = Arc23.paint(scene, model, level, false);
          for (const l of lines) assert.ok(svg.includes(`>${l}</t`), `${at}: ${l}`);
          // the attempts of a drag have the boxes in the same places
          const spots = s => s.nodes.map(n => [n.id, n.x, n.y]);
          assert.deepEqual(spots(Arc23.compose(model, level, 1200, 750, direction, style, undefined, true)), spots(scene), at);
          const maybe = Arc23.boxesMayBe(model, level, direction, style);
          if (maybe)
            assert.ok(
              maybe.some(nodes => nodes.every(n => scene.nodes.some(q => q.id === n.id && q.x === n.x && q.y === n.y))),
              `${at}: one of the places that the boxes may be in`,
            );
          assert.equal(scene.style, Arc23.styleOf(style));
        }
    }
});

test('a title that fits in its frame stays in one line, and the frame is the one of a short title', () => {
  const frameOf = (name, style) =>
    Arc23.compose(Arc23.parse(`s = system "${name}" {\n a = web "A"\n b = web "B"\n c = web "C"\n a -> b\n b -> c\n}`), 's', 1200, 750, 'horizontal', style);
  for (const style of Arc23.STYLES) {
    const short = frameOf('S', style),
      wide = frameOf('A name of a system that is as wide as three boxes', style),
      long = frameOf(LONG, style);
    assert.equal(wide.titleLines, undefined, style);
    assert.deepEqual(wide.frame, short.frame, style);
    const { line } = Arc23.styleOf(style).frame.title;
    assert.equal(long.titleLines.length, 2, style);
    assert.equal(long.frame[3] - long.frame[1], short.frame[3] - short.frame[1] + line, `${style}: a line higher`);
    assert.equal(long.frame[2] - long.frame[0], short.frame[2] - short.frame[0], `${style}: as wide`);
  }
});

// how many arrows go over the title of the frame
const overTitle = ({ edges, titleBox }) => edges.filter(e => Arc23.crossesRect(e.pts, titleBox)).length;

test('with many arrows through the band of a long title, no arrow goes over it', () => {
  // one inner box and outer boxes that connect to it, in and out by turns
  const crowded = (name, outer, tech = '', hint = '') =>
    `s = service "${name}" "" "${tech}" {\n i = service "In"\n${hint}}\n` +
    Array.from({ length: outer }, (_, k) => `o${k} = external "Out ${k}"\n${k % 2 ? `s.i -> o${k}` : `o${k} -> s.i`}\n`).join('');
  for (const [name, outer, tech, hint] of [
    ['Order Management System', 5],
    ['Order Management System', 6],
    ['Order Management System', 7],
    ['Order Management System', 4, 'Java 21', ' o2 left-of i\n'],
    [WORD, 3],
    [LONG, 5],
  ])
    for (const style of Arc23.STYLES)
      for (const direction of ['horizontal', 'vertical'])
        for (const curved of [false, true]) {
          const scene = Arc23.compose(Arc23.parse(crowded(name, outer, tech, hint)), 's', 1200, 750, direction, style, undefined, false, curved),
            at = `${name}, ${outer} outer boxes, ${style}, ${direction}, ${curved ? 'curved' : 'straight'}`;
          assert.equal(overTitle(scene), 0, at);
          assert.ok(scene.titleBox[0] >= scene.frame[0] + 8 && scene.titleBox[2] <= scene.frame[2] - 8, `${at}: inside the frame`);
        }
});

test('a short name under which there is a long technology stays in one line', () => {
  for (const style of Arc23.STYLES)
    for (const direction of ['horizontal', 'vertical']) {
      const model = Arc23.parse(`s = service "Orders" "" "Java 21, Spring Boot, Hibernate and a few more" {\n i = service "In"\n}\nu = person "U"\nu -> s.i\ns.i -> u`);
      assert.equal(Arc23.compose(model, 's', 1200, 750, direction, style).titleLines, undefined, `${style}, ${direction}`);
    }
});

test('with a technology wider than the frame, the name above it stays inside the frame', () => {
  const crowded = name => `s = service "${name}" "" "Java 21, Quarkus, PostgreSQL 16, Kafka and Kubernetes" {
 i0 = service "In 0"
 i1 = service "In 1"
}
o0 = person "Out o0"
o1 = person "Out o1"
o2 = external "Out o2"
o3 = person "Out o3"
o4 = person "Out o4"
s.i1 -> o0
o0 --> s.i1 "Sends the orders to be paid" "HTTPS"
s.i0 -> o1 "Sends the orders to be paid" "HTTPS"
s --> o1
s.i0 --> o2
s.i1 -> o2
o3 --> s.i0
s.i0 -> o3
s.i1 -> o4
`;
  for (const name of ['Shop', 'Order Management System', LONG])
    for (const style of Arc23.STYLES)
      for (const direction of ['horizontal', 'vertical'])
        for (const curved of [false, true]) {
          const scene = Arc23.compose(Arc23.parse(crowded(name)), 's', 1200, 750, direction, style, undefined, false, curved),
            { titleBox, frame, nodes, titleLines = [name] } = scene,
            isC4 = style !== 'sketch',
            at = `${name.slice(0, 12)}, ${style}, ${direction}, ${curved ? 'curved' : 'straight'}`,
            width = Math.min(titleBox[2] - titleBox[0], Math.max(...titleLines.map(l => l.length)) * (isC4 ? 9 : 10)),
            left = isC4 ? titleBox[0] : (titleBox[0] + titleBox[2] - width) / 2,
            drawn = [left, titleBox[1], left + width, titleBox[3]];
          assert.ok(drawn[0] >= frame[0] + 8 && drawn[2] <= frame[2] - 8, `${at}: inside the frame`);
          for (const n of nodes)
            assert.ok(
              drawn[2] <= n.x || drawn[0] >= n.x + BOX[0] || drawn[3] <= n.y || drawn[1] >= n.y + BOX[1],
              `${at}: over ${n.id}`,
            );
          // the line of the technology goes out of the frame, as it did, and an arrow may pass over its end
          for (const e of scene.edges) assert.ok(!Arc23.crossesRect(e.pts, drawn), `${at}: under ${e.a} > ${e.b}`);
        }
});

// ---------- the name of the frame over random drawings

// numbers that look random and are the same in every run
const randomOf = seed => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const WORDS = 'order management payment processing platform for every store and warehouse of the company data hub international'.split(' '),
  TECHS = ['', 'Java 21', 'Java 21, Spring Boot 3', 'Java 21, Quarkus, PostgreSQL 16, Kafka and Kubernetes'];

// a system with 1 to 3 boxes and 1 to 7 outer ones, and now and then loose boxes and hints. Gives its text and its name
function randomDrawing(random) {
  const int = (a, b) => a + Math.floor(random() * (b - a + 1)),
    pick = list => list[int(0, list.length - 1)],
    words = Array.from({ length: int(1, 12) }, () => pick(WORDS)).join(' '),
    name = pick([
      words,
      words.toUpperCase(),
      words.replace(/a/g, 'ã').replace(/e/g, 'É'),
      'W'.repeat(int(3, 45)),
      WORD.slice(0, int(12, WORD.length)),
      'illi filt '.repeat(int(1, 12)).trim(),
    ]),
    inner = int(1, 3),
    outer = int(1, 7),
    lines = [`s = system "${name}" "" "${pick(TECHS)}" {`],
    label = () => pick(['', '', ' "Uses"', ' "Sends the orders to be paid" "HTTPS"']);
  for (let i = 0; i < inner; i++) lines.push(` i${i} = service "In ${i}"`);
  if (random() < 0.3) for (let i = int(1, 4); i; i--) lines.push(` l${i} = database "Loose ${i}"`);
  for (let i = 1; i < inner; i++) if (random() < 0.6) lines.push(` i${i - 1} -> i${i}`);
  if (random() < 0.3) lines.push(` o0 ${pick(WAYS)} i0`);
  lines.push('}');
  for (let i = 0; i < outer; i++) {
    lines.push(`o${i} = ${pick(['external', 'person'])} "Out ${i}"`);
    for (let k = int(1, 2); k; k--) {
      const ends = [random() < 0.9 ? `s.i${int(0, inner - 1)}` : 's', `o${i}`];
      if (random() < 0.5) ends.reverse();
      lines.push(ends.join(pick([' -> ', ' --> '])) + label());
    }
  }
  return { text: lines.join('\n'), name };
}

// the scene as before the titles had lines: in a style that does not say how high a line is, they are never broken
function sceneInOneLine(style, make) {
  const { title } = Arc23.styleOf(style).frame,
    { line } = title;
  try {
    delete title.line;
    return make();
  } finally {
    title.line = line;
  }
}

test('the letters of a name are inside its frame, over no box and under no more arrows, and a name that was fine does not change', () => {
  const random = randomOf(64),
    // the last version of this rule failed here: the capitals are wider than the room that the style keeps for them
    capitals = {
      name: 'INTERNATIONAL PAYMENT PROCESSING PLATFORM',
      text: 's = system "INTERNATIONAL PAYMENT PROCESSING PLATFORM" {\n i0 = service "In 0"\n i1 = service "In 1"\n i2 = service "In 2"\n}\no0 = external "Out 0"\no0 -> s.i1\no1 = external "Out 1"\ns.i2 -> o1',
    },
    count = { fine: 0, changed: 0 };
  for (const { text, name } of [capitals, ...Array.from({ length: 120 }, () => randomDrawing(random))]) {
    const model = Arc23.parse(text);
    for (const style of Arc23.STYLES) {
      const { title } = Arc23.styleOf(style).frame;
      for (const direction of ['horizontal', 'vertical']) {
        const curved = random() < 0.5,
          make = onlyBoxes => Arc23.compose(model, 's', 1200, 750, direction, style, undefined, onlyBoxes, curved),
          scene = make(false),
          before = sceneInOneLine(style, () => make(false)),
          at = `${style}, ${direction}, ${curved ? 'curved' : 'straight'}:\n${text}\n`,
          lettersOf = ({ titleLines = [name], titleAt, titleBase }) => {
            const width = Math.max(...titleLines.map(t => Arc23.titleEm(t, title.stretch) * title.size)),
              left = title.align === 'left' ? titleAt : titleAt - width / 2,
              more = (titleLines.length - 1) * title.line,
              [top, bottom] = title.clear;
            return [left, titleBase + top - (title.side === 'top' ? 0 : more), left + width, titleBase + bottom + (title.side === 'top' ? more : 0)];
          },
          isInside = s => lettersOf(s)[0] > s.frame[0] + 2 && lettersOf(s)[2] < s.frame[2] - 2,
          crossings = s => s.edges.filter(e => Arc23.crossesRect(e.pts, lettersOf(s))).length,
          [x0, y0, x1, y1] = lettersOf(scene);
        assert.ok(isInside(scene) && y0 > scene.frame[1] && y1 < scene.frame[3], `${at}inside the frame`);
        for (const n of scene.nodes)
          assert.ok(x1 <= n.x || x0 >= n.x + BOX[0] || y1 <= n.y || y0 >= n.y + BOX[1], `${at}over ${n.id}`);
        assert.equal((scene.titleLines ?? [name]).join('').replaceAll(' ', ''), name.replaceAll(' ', ''), at);
        if (isInside(before)) {
          assert.ok(crossings(scene) <= crossings(before), `${at}more arrows over the name`);
          // but for one that made its frame a long strip, it is drawn as it was
          const x = before.nodes.filter(n => !n.ext).map(n => n.x),
            isStrip = before.frame[2] - before.frame[0] > 2.5 * (Math.max(...x) - Math.min(...x) + BOX[0]);
          if (!isStrip) {
            const drawn = s => [s.frame, s.bounds, Arc23.paint(s, model, 's', false)];
            assert.deepEqual(drawn(scene), drawn(before), at);
            count.fine++;
          }
        } else count.changed++;
        const spots = nodes => nodes.map(n => `${n.id} ${n.x} ${n.y}`),
          drawn = spots(scene.nodes),
          mayBe = Arc23.boxesMayBe(model, 's', direction, style);
        assert.deepEqual(spots(make(true).nodes), drawn, `${at}the boxes of a drag`);
        assert.ok(!mayBe || mayBe.some(nodes => spots(nodes).every(s => drawn.includes(s))), `${at}the places of the boxes`);
      }
    }
  }
  assert.ok(count.fine > 200 && count.changed > 200, JSON.stringify(count));
});
