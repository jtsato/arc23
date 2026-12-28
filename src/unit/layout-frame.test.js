const test = require('node:test'),
  assert = require('node:assert'),
  { Arc23, read, MODELS, BOX, PLACED } = require('./helpers.js');

// in the vertical direction, no arrow goes over the title of the frame
test('no arrow goes over the title of the frame, which stays inside it', () => {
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
    const M = Arc23.parse(read(`example/${name}.arc`));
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
  const S = Arc23.compose(Arc23.parse(read('example/ecommerce.arc')), 'ecommerce', 1200, 750, 'horizontal');
  assert.equal(S.titleAt, (S.frame[0] + S.frame[2]) / 2);
});

test('a level with nothing inside has a frame, and who connects to it stays outside', () => {
  const M = Arc23.parse(
    'u = person "U"\ns = system "S"\ne = external "E"\nu -> s "Uses"\ns -> e "Calls"\nz = system "Alone"',
  );
  for (const style of Arc23.STYLES)
    for (const direction of ['horizontal', 'vertical']) {
      const S = Arc23.compose(M, 's', 1200, 750, direction, style),
        [x0, y0, x1, y1] = S.frame;
      assert.deepEqual(S.nodes.map(n => n.id).sort(), ['e', 'u']);
      assert.equal(S.edges.length, 2);
      assert.ok(x1 - x0 >= Arc23.BOX_WIDTH && y1 - y0 >= Arc23.BOX_HEIGHT);
      for (const n of S.nodes)
        assert.ok(n.x >= x1 || n.x + Arc23.BOX_WIDTH <= x0 || n.y >= y1 || n.y + Arc23.BOX_HEIGHT <= y0);
      assert.ok(Arc23.compose(M, 'z', 1200, 750, direction, style).frame.every(Number.isFinite));
    }
  assert.deepEqual(Arc23.levelsOf(M), [''], 'and it does not become an image');
});

// how high the band of the title of a frame is, and where: at its top in Sketch and at its bottom in C4
const bandHeight = isC4 => Arc23.frameMargins(Arc23.styleOf(isC4 ? 'c4' : 'sketch'))[isC4 ? 3 : 1],
  bandOf = (isC4, [x0, y0, x1, y1]) => [x0, isC4 ? y1 - bandHeight(isC4) : y0, x1, isC4 ? y1 : y0 + bandHeight(isC4)];

// the lines of the title, as drawn
function assertTitleInBand(scene, model, level, where) {
  const isC4 = scene.style.id !== 'sketch',
    [, y0, , y1] = bandOf(isC4, scene.frame),
    svg = Arc23.paint(scene, model, level, false);
  for (const size of isC4 ? [18, 12] : [22]) {
    const found = svg.match(new RegExp(`<text x="[^"]+" y="([^"]+)"[^>]* font-size="${size}"`));
    // the letters go up and down from the line by less than these parts of their size
    assert.ok(found[1] - size * 0.8 >= y0 + 8 && +found[1] + size * 0.3 <= y1 - 8, `title of ${where}`);
  }
}

test('no box enters the band of the title of the frame, and the title is inside it', () => {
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
              [x0, y0, x1, y1] = bandOf(isC4, scene.frame),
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

test('a level with nothing inside has no band', () => {
  const model = Arc23.parse('a = system "A" {\n}\nb = external "B"\nc = external "C"\nd = system "D" {\n}\nb -> a\na -> c');
  for (const style of Arc23.STYLES)
    for (const [level, direction] of [
      ['a', 'horizontal'],
      ['a', 'vertical'],
      ['d', 'vertical'],
    ]) {
      const { frame } = Arc23.compose(model, level, 1200, 750, direction, style);
      // one box and the room around it, as with no band
      assert.deepEqual(
        [frame[2] - frame[0], frame[3] - frame[1]],
        style === 'sketch' ? [258, 254] : [256, 254],
        `${level} ${style} ${direction}`,
      );
    }
});
