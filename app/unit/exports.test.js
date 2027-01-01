const test = require('node:test'),
  assert = require('node:assert'),
  vm = require('node:vm'),
  { Arc23, MODELS, PAGE_FILES, filesIn, loadExports, read, NO_TESTS, TEST_MODELS, NO_MODELS } = require('./helpers.js');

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

test('in Excalidraw, the text of an elbow arrow is beside it, and over none of the boxes of a row', { skip: NO_TESTS }, () => {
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
      for (const { arrow, elements, line, others, where } of copiedArrows(TEST_MODELS + '/shop-in-a-row.arc', style, direction)) {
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

test('in the copy to Excalidraw, an arrow is attached to its two boxes, and only one that goes around others is fixed', { skip: NO_TESTS }, () => {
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
      assert.equal(copiedArrows(TEST_MODELS + '/shop-in-a-row.arc', style, direction).filter(c => c.arrow.fixedSegments).length, 2);
});

// the exports with what a page has to measure texts and to write an image
const copiesOf = () => {
  const core = { ...Arc23 },
    document = { createElement: () => ({ getContext: () => ({ measureText: t => ({ width: t.length * 6 }) }) }) };
  for (const f of PAGE_FILES.filter(f => f.startsWith('src/exports/'))) vm.runInNewContext(read(f), { Arc23: core, document, btoa });
  return Object.fromEntries(core.EXPORT_LIST.map(x => [x.id, x.copy]));
};
const WITH_LOOSE = 's = system "S" {\n  a = service "A" "Does" "Java"\n  b = service "B"\n  c = service "C"\n  d = web "D"\n  a -> b "Calls"\n}\nu = person "U"\nu -> s.a "Uses"\nu -> s';

test('C4 Classic has every box and frame where C4 Model has it, on the screen and in the copy to draw.io, which keeps its arrows', { skip: NO_MODELS }, () => {
  const { drawio } = copiesOf(),
    SCALE = 240 / Arc23.BOX_WIDTH,
    classic = Arc23.styleOf('c4-classic');
  let compared = 0,
    longer = 0;
  for (const [name, text] of [['loose boxes', WITH_LOOSE], ...MODELS.map(f => [f, read(f)])]) {
    const model = Arc23.parse(text);
    // the levels with nothing inside too
    for (const level of ['', ...model.nodes.keys()])
      for (const direction of ['auto', ...DIRECTIONS])
        for (const curved of [false, true]) {
          const [scene, plain] = ['c4-classic', 'c4'].map(style => Arc23.compose(model, level, 1200, 750, direction, style, undefined, false, curved)),
            where = `${name}, ${level || 'overview'}, ${direction}, ${curved ? 'curved' : 'straight'}`,
            placesIn = s => [s.horizontal, s.frame, s.bounds, s.titleAt, s.nodes.map(n => [n.id, n.x, n.y])];
          scene.content = scene.bounds;
          plain.content = plain.bounds;
          const xml = drawio({ scene, model, level }),
            at = new Map([['1', [0, 0]]]);
          for (const [, id, parent, x, y, w, h] of xml.matchAll(
            /id="((?:box|domain)-[^"]*)"[^>]*><mxCell [^>]*parent="([^"]*)"><mxGeometry x="([^"]*)" y="([^"]*)" width="([^"]*)" height="([^"]*)"/g,
          ))
            at.set(id, [+x + at.get(parent)[0], +y + at.get(parent)[1], +w, +h]);
          for (const n of scene.nodes) {
            const [x, y, w, h] = at.get('box-' + n.id.replace(/\./g, '-'));
            assert.ok(Math.abs(x + w / 2 - (n.x + Arc23.BOX_WIDTH / 2) * SCALE) < 0.3, `${where}: ${n.id}`);
            assert.ok(Math.abs(y + h / 2 - (n.y + Arc23.BOX_HEIGHT / 2) * SCALE) < 0.3, `${where}: ${n.id}`);
          }
          // C4 Model has the outlines that C4 Classic had before the hexagon: the same drawing, and so the same copy
          assert.deepEqual(placesIn(scene), placesIn(plain), `${where}: another place`);
          assert.ok(xml === drawio({ scene: { ...plain, style: classic }, model, level }), `${where}: another copy`);
          compared++;
          if (JSON.stringify(scene.edges.map(e => e.pts)) !== JSON.stringify(plain.edges.map(e => e.pts))) longer++;
        }
  }
  // on the screen, the arrows of a service do go on to its hexagon
  assert.ok(longer > 100, `${longer} of ${compared} with longer arrows`);
});

test('the legend of C4 Classic changes nothing in the copy to draw.io, which keeps the table of its library', () => {
  const { drawio } = copiesOf(),
    hash = s => require('node:crypto').createHash('sha256').update(s).digest('hex'),
    copy = (text, level, theme, direction = 'auto') => {
      const model = Arc23.parse(text),
        scene = Arc23.compose(model, level, 1200, 750, direction, 'c4-classic', theme);
      scene.content = scene.bounds;
      return drawio({ scene, model, level });
    },
    // the table, whatever its place on the page
    table = xml => [...xml.matchAll(/<mxCell id="legend[\s\S]*?<\/mxCell>/g)].map(m => m[0].replace(/(id="legend" [^>]*><mxGeometry) x="[^"]*" y="[^"]*"/, '$1')).join('\n');
  for (const file of MODELS) {
    const text = read(file);
    for (const level of ['', ...Arc23.parse(text).nodes.keys()])
      for (const theme of ['light', 'dark']) assert.equal(hash(table(copy(text, level, theme))), '0c8315a25aadeea900dbcad50bbe7a937d3b28e4e66cdeb9a84faa8a00a55c48', `${file}, ${level}, ${theme}`);
  }
  // whole copies: what was there before the legend had squares. A change on purpose in the layout or in this copy also
  // changes them
  const drawings = {
    empty: '',
    loose: WITH_LOOSE,
    levels: 'title "Shop"\np = person "P" "Buys"\ns = system "S" {\n  c = service "C" "Sells" "Go" {\n    k = component "K"\n    d = database "D"\n    k -> d "Reads"\n  }\n  q = queue "Q"\n  c --> q "Sends"\n}\ne = external "E"\np -> s.c "Uses"\ns.q -> e',
  };
  for (const theme of ['light', 'dark'])
    assert.deepEqual(
      Object.fromEntries(
        Object.entries(drawings).map(([name, text]) => [
          name,
          hash(['', ...Arc23.parse(text).nodes.keys()].flatMap(level => DIRECTIONS.map(d => copy(text, level, theme, d))).join('\n')),
        ]),
      ),
      {
        empty: '5533e9bb8ee05c393c03c7f12622296e02d04e387b3ca0352e1ccf0cd06e56f8',
        loose: '811b1bc2f0e5ec1a112e2411ac40e15401829ad4a9f10d52a12ccae0648eb901',
        levels: 'cb6684f5886b3b9b4d2138d2e9ac075d765a87d5d78031ad41aebcae1b9a978e',
      },
      theme,
    );
});

test('in the copy to Excalidraw of C4 Classic, a service is a hexagon with its arrows on it, and no outline is dark', () => {
  const { excalidraw } = copiesOf(),
    copied = (style, level) => {
      const model = Arc23.parse('s = system "S" {\n  a = service "A" {\n    x = service "X"\n    y = cache "Y"\n  }\n  w = web "W"\n  w -> a "Calls"\n}'),
        scene = Arc23.compose(model, level, 1200, 750, 'horizontal', style, 'dark');
      scene.content = scene.bounds;
      return { scene, elements: JSON.parse(excalidraw({ scene, model, level })).elements };
    },
    { scene, elements } = copied('c4-classic', 's'),
    n = scene.nodes.find(n => n.id === 's.a'),
    group = elements.find(e => e.type === 'text' && e.text === 'A').groupIds[0],
    parts = elements.filter(e => e.groupIds[0] === group && e.type !== 'text'),
    [body, hexagon] = parts;
  assert.equal(parts.length, 2);
  assert.deepEqual([body.type, body.x, body.width, body.height], ['rectangle', n.x + 9, 186, 158]);
  assert.deepEqual([hexagon.type, hexagon.height, hexagon.backgroundColor, hexagon.strokeColor], ['line', 158, '#438dd5', '#ffffff']);
  assert.ok(Math.abs(hexagon.width - 186) < 14);
  assert.equal(elements.find(e => e.type === 'arrow').endBinding.elementId, body.id);
  assert.ok(copied('c4', 's').elements.every(e => e.type !== 'line' || e.backgroundColor === 'transparent' || Math.abs(e.height - 158) > 1));
  const components = copied('c4-classic', 's.a').elements;
  assert.ok(components.some(e => e.backgroundColor === '#85bbf0'));
  assert.ok(components.every(e => e.type === 'text' || e.strokeColor !== '#10263d'));
});

test('in the copy of Sketch to draw.io, the technology has the color of the border, and the description stays gray', () => {
  const { drawio } = copiesOf(),
    colors = rest => {
      const model = Arc23.parse(`a = service "Bank" ${rest}`),
        scene = Arc23.compose(model, '', 1200, 750, 'auto', 'sketch');
      scene.content = scene.bounds;
      const box = drawio({ scene, model, level: '' }).match(/<mxCell id="box-[^>]*>/)[0],
        [html, style] = ['value', 'style'].map(name => box.match(new RegExp(` ${name}="([^"]*)"`))[1]),
        border = style.match(/strokeColor=(#\w+)/)[1];
      return [...html.matchAll(/14px.*?color=&#34;(#\w+)/g)].map(([, color]) => (color === border ? 'border' : color));
    };
  assert.deepEqual(colors('"Keeps it" "Java"'), ['border', '#5d5d68']);
  assert.deepEqual(colors('"" "Java"'), ['border']);
  assert.deepEqual(colors('"Keeps it"'), ['#5d5d68']);
});

test('in the copy of Sketch to Excalidraw, the technology is right under the title in the color of the border, and the description after it in gray', () => {
  const long = 'International Payment Processing Platform for the Stores of South America',
    about = 'Takes the orders of every store of the country',
    cases = [
      [`a = service "Bank" "${about}" "Java"`, ['Bank'], ['Java'], ['Takes the orders of every', 'store of the country']],
      [`a = service "Core Banking System" "${about}" "Java"`, ['Core Banking', 'System'], ['Java'], ['Takes the orders of every…']],
      [`a = service "${long}" "${about}" "Java, Spring Boot, Kafka and PostgreSQL"`, ['International', 'Payment', 'Processing…'], ['Java, Spring Boot, Kafka…'], []],
      [`a = service "Bank" "" "Java"`, ['Bank'], ['Java'], []],
      [`a = service "Bank" "${about}"`, ['Bank'], [], ['Takes the orders of every', 'store of the country']],
      [`a = service "Bank"`, ['Bank'], [], []],
    ],
    { copy } = loadExports().find(x => x.id === 'excalidraw');
  for (const [text, title, tech, lines] of cases)
    // the overview, and the level of a component
    for (const level of ['', 's.c.a']) {
      const model = Arc23.parse(level ? `s = system "S" {\n  c = service "C" {\n    ${text}\n  }\n}` : text),
        scene = Arc23.compose(model, level, 1200, 750, 'auto', 'sketch');
      scene.content = scene.bounds;
      const { elements } = JSON.parse(copy({ scene, model, level })),
        box = elements.find(e => e.type === 'rectangle' && e.width === 204 && e.height === 158),
        texts = elements.filter(e => e.type === 'text' && e.groupIds[0] === box.groupIds[0]);
      assert.deepEqual(texts.map(t => t.text.split('\n')), [title, tech, lines].filter(l => l.length));
      assert.deepEqual(texts.map(t => t.strokeColor), ['#1e1e1e', ...(tech.length ? [box.strokeColor] : []), ...(lines.length ? ['#5c636a'] : [])]);
      // the first one under the title is where it was with both in one text, and the next is a line of 14 below
      const top = box.y + [96, 112, 133][title.length - 1];
      assert.deepEqual(texts.slice(1).map(t => t.y), [top, top + 17.5].slice(0, texts.length - 1), text);
      // as wide as the longest line of both: Excalidraw cuts what passes the width
      const wide = Math.max(...[...tech, ...lines].map(l => l.length)) * 14 * 0.55;
      for (const t of texts.slice(1)) assert.equal(t.width, wide, text);
      for (const t of texts) assert.deepEqual([t.textAlign, t.x + t.width / 2], ['center', box.x + box.width / 2], text);
      assert.ok(texts.at(-1).y + texts.at(-1).height < box.y + box.height - 4, text);
    }
});
