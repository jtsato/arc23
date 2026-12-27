const test = require('node:test'),
  assert = require('node:assert'),
  fs = require('node:fs'),
  { Arc23, EXAMPLE } = require('./helpers.js');

test('the C4 style shows the type, the technology and the owner by color', () => {
  const M = Arc23.parse(
      'u = person "U"\ns = system "S" {\n b = cloudsql "B" "Data"\n}\ne = external "E"\nu -> s.b "Reads" "SQL"\ns.b --> e "Notifies"',
    ),
    c = Arc23.ownerColors(M),
    x = Arc23.renderSvg(M, 's', 'auto', 'c4');
  for (const t of ['[Person]', '[Container: Cloud SQL]', '[Software System]', '[SQL]', '[async]', 'Containers: S'])
    assert.ok(x.includes(t), t);
  assert.equal(c('s.b'), c('s'));
  assert.equal(new Set([c('u'), c('s'), c('e')]).size, 3);
});

test('the C4 image does not mix languages', () => {
  const M = Arc23.parse(fs.readFileSync(EXAMPLE, 'utf8'));
  for (const level of Arc23.levelsOf(M))
    assert.doesNotMatch(
      Arc23.renderSvg(M, level, 'auto', 'c4'),
      /Pessoas?[\]<]|Contêiner|Componente|Sistema de|Ligação|assíncrono|Contexto|Fila|Banco de dados</,
    );
});

test('an external system is called so in C4, and the boxes stay where they were', () => {
  const M = Arc23.parse(
    'u = person "User"\ns = system "Shop" {\n api = service "API"\n pay = external "Payments"\n api -> pay "Charges"\n}\nbank = external "Bank"\nu -> s.api "Buys"\ns.api --> bank "Sends the order"',
  );
  assert.equal(Arc23.c4Type(M, M.nodes.get('bank')), 'External System');
  assert.equal(Arc23.c4Type(M, M.nodes.get('s.pay')), 'External System');
  assert.equal(Arc23.c4Type(M, M.nodes.get('s')), 'Software System');
  // the label of an external box, longer or shorter, does not move the boxes
  const height = 321 + Arc23.frameMargins(Arc23.styleOf('c4'))[3];
  const boxes = {
    '': 'u 0,-84; s 400,-79; bank 800,-79 in -20,-104,1044,203',
    s: `s.api 400,637; s.pay 800,544; u 0,632; bank 1200,694 in -20,494,1444,${height}`,
  };
  for (const style of ['c4', 'c4-classic'])
    for (const [level, expected] of Object.entries(boxes)) {
      const scene = Arc23.compose(M, level, 1200, 750, 'auto', style),
        placed = scene.nodes.map(n => `${n.id} ${Math.round(n.x)},${Math.round(n.y)}`).join('; ');
      assert.equal(`${placed} in ${scene.bounds.map(Math.round)}`, expected, style + ' ' + level);
      const svg = Arc23.renderSvg(M, level, 'auto', style);
      assert.ok(svg.includes('>[External System]<'), style);
      assert.ok(!level || svg.includes('>[Container]<'), style);
    }
  const context = Arc23.renderSvg(M, '', 'auto', 'c4');
  assert.ok(context.includes('>[Software System]<'));
  assert.ok(context.includes('>Software system</text>'), 'the name of the shape in the legend does not change');
});

test('the C4 Classic legend always has the five bands, in order, with the colors of their boxes and the drawing title', () => {
  const expected = [
      ['Person', '#08427b', '#ffffff'],
      ['Software System', '#1168bd', '#ffffff'],
      ['Container', '#438dd5', '#ffffff'],
      ['Component', '#85bbf0', '#10263d'],
      ['External System', '#7d7d7d', '#ffffff'],
    ],
    models = [
      Arc23.parse('p = person "P"'),
      Arc23.parse('a = service "A"'),
      Arc23.parse(
        'p = person "P"\ns = system "S" {\n c = service "C" {\n  k = component "K"\n }\n}\ne = external "E"\np -> s',
      ),
    ];
  for (const model of models)
    for (const level of ['', ...model.nodes.keys()]) {
      const scene = Arc23.compose(model, level, 1200, 750, 'auto', 'c4-classic'),
        items = Arc23.legendItems(scene, model);
      assert.deepEqual(
        items.map(i => [i.name, i.color, i.text]),
        expected,
        `${level}: five bands with the colors of the boxes`,
      );
      const { parts } = Arc23.legendParts(scene, model, level, -20, 0, 560, (t, size) => t.length * size * 0.66);
      assert.deepEqual(parts.map(p => p.type), ['text', 'text', 'band', 'band', 'band', 'band', 'band']);
      assert.equal(parts[0].text, Arc23.c4Title(model, level));
      assert.equal(parts[1].text, 'Legend');
      for (const title of parts.slice(0, 2)) assert.deepEqual([title.size, title.bold], [19, true]);
      assert.deepEqual(
        parts.slice(2).map(p => [p.text, p.color, p.textColor, p.size]),
        expected.map(([name, color, text]) => [name, color, text, 19]),
      );
      const svg = Arc23.renderSvg(model, level, 'auto', 'c4-classic');
      assert.deepEqual(
        [...svg.matchAll(/<rect x="[^"]+" y="[^"]+" width="[^"]+" height="28" rx="2" fill="(#[0-9a-f]{6})"\/>/g)].map(
          m => m[1],
        ),
        expected.map(([, color]) => color),
        `${level}: five band rectangles`,
      );
      for (const [name, color, text] of expected) {
        const label = name.replace(/&/g, '&amp;').replace(/</g, '&lt;');
        assert.ok(
          svg.includes(`font-size="19" font-weight="700" fill="${text}">${label}</text>`),
          `${level}: ${name} inside its band, in its text color`,
        );
      }
      assert.ok(svg.includes(`>${Arc23.c4Title(model, level).replace(/&/g, '&amp;')}<`), `${level}: drawing title`);
      assert.ok(svg.includes('>Legend</text>'), `${level}: legend title`);
    }
  // every box takes the fill and the text color of its band
  const painted = Arc23.parse('p = person "P"\ns = system "S" {\n c = service "C" {\n  k = component "K"\n }\n}\ne = external "E"'),
    paints = Arc23.classicPaints(painted, { theme: 'light' }),
    byType = new Map([...painted.nodes.values()].map(n => [Arc23.c4Type(painted, n), paints(n.id)]));
  for (const [name, color, text] of expected) {
    const p = byType.get(name);
    assert.ok(p, `${name}: a box of this type`);
    assert.deepEqual([p.fill, p.text], [color, text], `${name}: box fill and text color`);
  }
  // The old shape line, relationship arrow and color swatches are only gone in C4 Classic.
  const model = Arc23.parse('p = person "P"\ns = system "S" {\n c = service "C"\n}'),
    c4 = Arc23.compose(model, '', 1200, 750, 'auto', 'c4'),
    types = Arc23.legendParts(c4, model, '', 0, 0, 560, t => t.length * 7.4).parts.map(p => p.type);
  assert.ok(types.includes('shape') && types.includes('relationship') && types.includes('swatch'));
});

test('the C4 Classic bands have bold large letters for a contrast of at least 3', () => {
  const luminance = h =>
      [1, 3, 5]
        .map(i => parseInt(h.slice(i, i + 2), 16) / 255)
        .map(v => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
        .reduce((t, v, i) => t + v * [0.2126, 0.7152, 0.0722][i], 0),
    contrast = (a, b) => (Math.max(luminance(a), luminance(b)) + 0.05) / (Math.min(luminance(a), luminance(b)) + 0.05),
    items = Arc23.classicLegend();
  for (const { name, color, text } of items) assert.ok(contrast(color, text) >= 3, `${name}: ${contrast(color, text)}`);
  // white on the Container blue and on the gray is below 4.5, as in C4-PlantUML, and the C4 blues stay as they are
  assert.ok(contrast('#438dd5', '#ffffff') < 4.5 && contrast('#438dd5', '#ffffff') >= 3);
  assert.ok(contrast('#7d7d7d', '#ffffff') < 4.5 && contrast('#7d7d7d', '#ffffff') >= 3);
  assert.deepEqual(
    items.map(i => i.color),
    ['#08427b', '#1168bd', '#438dd5', '#85bbf0', '#7d7d7d'],
  );
  const model = Arc23.parse('p = person "P"\ns = system "S" {\n c = service "C" {\n  k = component "K"\n }\n}\ne = external "E"');
  // The title of the drawing, the title of the legend and the five names are 19px bold in both themes, and the bands keep
  // the colors of the boxes.
  const expectedTexts = [Arc23.c4Title(model, ''), 'Legend', ...items.map(i => i.name)];
  for (const theme of ['light', 'dark']) {
    const svg = Arc23.renderSvg(model, '', 'auto', 'c4-classic', theme),
      seen = [];
    for (const [, size, weight, , name] of svg.matchAll(
      /<text x="[\d.-]+" y="[\d.-]+" font-size="([\d.]+)" font-weight="(\d+)" fill="(#[0-9a-f]{6})">([^<]+)<\/text>/g,
    )) {
      seen.push(name);
      assert.ok(+size >= 18.66, `${theme}: ${name} ${size}`);
      assert.equal(weight, '700', `${theme}: ${name} bold`);
    }
    assert.deepEqual(seen, expectedTexts, `${theme}: every bold title and band was checked`);
  }
});
