const test = require('node:test'),
  assert = require('node:assert'),
  { Arc23, MODELS, filesIn, loadExports, read } = require('./helpers.js');

test('each export says its name, its icon and what it does, and loads with no editor', () => {
  const list = loadExports();
  assert.deepEqual(list.map(x => `exports/${x.id}.js`).sort(), filesIn('exports').filter(f => f.split('/').length === 2));
  for (const key of ['id', 'place']) assert.equal(new Set(list.map(x => x[key])).size, list.length, key);
  for (const { id, place, name, icon, copy, file, extension, done, failed } of list) {
    assert.ok(Number.isFinite(place) && icon, id);
    // a text for the clipboard, or a file to save, which may fail
    assert.deepEqual([typeof copy, typeof file].sort(), ['function', 'undefined'], id);
    if (file) assert.match(extension, /^\.\w+$/, id);
    for (const key of [name, done, ...(file ? [failed] : [])]) for (const l of Arc23.LANGUAGE_LIST) assert.ok(l.texts[key], `${id}: ${key} in ${l.id}`);
  }
});

// Excalidraw makes the path of an elbow arrow again when it is pasted, with a turn halfway and looking only at its two
// boxes, unless its segments are fixed. This is the line it shows, as seen in its own code in December 2026
const shownInExcalidraw = a => {
  const line = a.points.map(([x, y]) => [a.x + x, a.y + y]);
  if (!a.elbowed || a.fixedSegments || line.length < 3) return line;
  const [p, q] = [line[0], line.at(-1)],
    k = p[1] === line[1][1] ? 0 : 1,
    half = (p[k] + q[k]) / 2;
  return [p, ...[p, q].map(z => (k ? [z[0], half] : [half, z[1]])), q];
};
// how far a rectangle is from a line: 0 if they touch
const gap = (line, r) => {
  let d = 0;
  while (d < 400 && !Arc23.crossesRect(line, [r[0] - d, r[1] - d, r[2] + d, r[3] + d])) d++;
  return d;
};
const DIRECTIONS = ['horizontal', 'vertical'],
  // the arrows of the copy of every level of a model, each with its edge and its line there
  copiedArrows = (file, style, direction, curved) => {
    const { copy } = loadExports().find(x => x.id === 'excalidraw'),
      text = read(file).replace(/direction (horizontal|vertical)/g, `direction ${direction}`),
      model = Arc23.parse(direction === 'vertical' && file.includes('shop-in-a-row') ? text.replaceAll('right-of', 'below') : text);
    return Arc23.levelsOf(model).flatMap(level => {
      const scene = Arc23.compose(model, level, 1200, 750, direction, style, undefined, false, curved);
      scene.content = scene.bounds;
      const { elements } = JSON.parse(copy({ scene, model, level })),
        arrows = elements.filter(e => e.type === 'arrow');
      assert.equal(arrows.length, scene.edges.length);
      return arrows.map((arrow, i) => {
        const edge = scene.edges[i];
        return {
          arrow,
          edge,
          elements,
          line: shownInExcalidraw(arrow),
          others: scene.nodes.filter(n => n.id !== edge.a && n.id !== edge.b),
          where: `${file}, ${level || 'overview'}, ${style}, ${direction}: ${edge.a} > ${edge.b}`,
        };
      });
    });
  },
  everyCopy = check => {
    for (const file of MODELS)
      for (const style of ['sketch', 'c4', 'c4-classic'])
        for (const direction of DIRECTIONS)
          for (const curved of style === 'c4' ? [false, true] : [undefined]) copiedArrows(file, style, direction, curved).forEach(check);
  };

test('in Excalidraw, no arrow of the copy crosses a box that is not its own', () => {
  const crossed = [];
  everyCopy(({ line, others, where }) => {
    for (const n of others) if (Arc23.crossesRect(line, [n.x, n.y, n.x + 204, n.y + 158])) crossed.push(`${where} over ${n.id}`);
  });
  assert.deepEqual(crossed, []);
});

test('in Excalidraw, the text of an elbow arrow is beside it, and over none of the boxes of a row', () => {
  const away = [];
  everyCopy(({ arrow, edge, elements, line, where }) => {
    if (!arrow.elbowed || !edge.text.length) return;
    // an attached text is in the middle of the arrow, wherever Excalidraw draws it
    if (elements.some(t => t.containerId === arrow.id)) return;
    const gaps = elements
      .filter(t => t.type === 'text' && t.text.replace(/\n+/g, '\n') === edge.text.join('\n'))
      .map(t => gap(line, [t.x, t.y, t.x + t.width, t.y + t.height]));
    if (!(Math.min(...gaps) <= 16)) away.push(`${where}: ${gaps}`);
  });
  assert.deepEqual(away, []);
  for (const style of ['sketch', 'c4', 'c4-classic'])
    for (const direction of DIRECTIONS)
      for (const { arrow, elements, line, others, where } of copiedArrows('../tests/models/shop-in-a-row.arc', style, direction)) {
        const t = elements.find(e => e.containerId === arrow.id);
        if (!t) continue;
        const i = Math.floor((line.length - 1) / 2),
          [x, y] = [0, 1].map(k => (line.length % 2 ? line[i][k] : (line[i][k] + line[i + 1][k]) / 2));
        for (const n of others)
          assert.ok(
            Math.abs(n.x + 102 - x) >= 102 + t.width / 2 || Math.abs(n.y + 79 - y) >= 79 + t.height / 2,
            `${where}: text over ${n.id}`,
          );
      }
});

test('in the copy to Excalidraw, an arrow is attached to its two boxes, and only one that goes around others is fixed', () => {
  let fixed = 0,
    free = 0;
  everyCopy(({ arrow, elements, where }) => {
    for (const end of ['startBinding', 'endBinding']) {
      const box = elements.find(e => e.id === arrow[end].elementId);
      assert.ok(box?.boundElements.some(b => b.id === arrow.id && b.type === 'arrow'), `${where}: ${end}`);
    }
    if (!arrow.elbowed) return assert.equal(arrow.fixedSegments, undefined, where);
    const { points, fixedSegments } = arrow;
    if (!fixedSegments) return free++;
    fixed++;
    // the first and the last follow the boxes: Excalidraw does not let them be fixed
    assert.deepEqual(fixedSegments.map(s => s.index), points.slice(3).map((p, i) => i + 2), where);
    for (const { index, start, end } of fixedSegments) {
      assert.deepEqual([start, end], [points[index - 1], points[index]], where);
      assert.ok(start[0] === end[0] || start[1] === end[1], `${where}: a slanted segment`);
    }
  });
  assert.ok(fixed > 50 && free > 50, `${fixed} fixed, ${free} free`);
  // the two arrows of the shop that go around
  for (const style of ['sketch', 'c4', 'c4-classic'])
    for (const direction of DIRECTIONS)
      assert.equal(copiedArrows('../tests/models/shop-in-a-row.arc', style, direction).filter(c => c.arrow.fixedSegments).length, 2);
});
