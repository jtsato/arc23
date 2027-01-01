const test = require('node:test'),
  assert = require('node:assert'),
  fs = require('node:fs'),
  { Arc23, EXAMPLE, NO_EXAMPLES } = require('./helpers.js');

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

test('the C4 image does not mix languages', { skip: NO_EXAMPLES }, () => {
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

test('the C4 Classic legend always has the five squares of C4 Model, in order, with the colors of their boxes, a light outline and the drawing title', () => {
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
        items.map(i => [i.name, i.color, i.outline]),
        expected.map(([name, color]) => [name, color, '#ffffff']),
        `${level}: five squares with the colors of the boxes`,
      );
      const { parts } = Arc23.legendParts(scene, model, level, -20, 0, 560, (t, size) => t.length * size * 0.66);
      assert.deepEqual(parts.map(p => p.type), ['text', 'text', ...expected.flatMap(() => ['swatch', 'text'])]);
      assert.equal(parts[0].text, Arc23.c4Title(model, level));
      assert.equal(parts[1].text, 'Legend');
      for (const title of parts.slice(0, 2)) assert.deepEqual([title.size, title.bold], [19, true]);
      assert.deepEqual(
        parts.slice(2).filter(p => p.type === 'swatch').map(p => [p.name, p.color, p.outline]),
        expected.map(([name, color]) => [name, color, '#ffffff']),
      );
      // the names are as the ones of C4 Model: the same size, not bold and in the color of the texts of the theme
      assert.deepEqual(
        parts.slice(2).filter(p => p.type === 'text').map(p => [p.text, p.size, !!p.bold, p.color]),
        expected.map(([name]) => [name, 13, false, '#333333']),
      );
      const svg = Arc23.renderSvg(model, level, 'auto', 'c4-classic');
      assert.deepEqual(
        [...svg.matchAll(/<rect x="[^"]+" y="[^"]+" width="16" height="16" rx="4" fill="(#[0-9a-f]{6})" stroke="#ffffff" stroke-width="2" paint-order="stroke"\/>/g)].map(
          m => m[1],
        ),
        expected.map(([, color]) => color),
        `${level}: five squares with their outline`,
      );
      for (const [name] of expected) {
        const label = name.replace(/&/g, '&amp;').replace(/</g, '&lt;');
        assert.ok(
          svg.includes(`font-size="13" fill="#333333">${label}</text>`),
          `${level}: ${name} beside its square, in the color of the texts`,
        );
      }
      assert.ok(svg.includes(`>${Arc23.c4Title(model, level).replace(/&/g, '&amp;')}<`), `${level}: drawing title`);
      assert.ok(svg.includes('>Legend</text>'), `${level}: legend title`);
    }
  // every box takes the fill of its square
  const painted = Arc23.parse('p = person "P"\ns = system "S" {\n c = service "C" {\n  k = component "K"\n }\n}\ne = external "E"'),
    paints = Arc23.classicPaints(painted, { theme: 'light' }),
    byType = new Map([...painted.nodes.values()].map(n => [Arc23.c4Type(painted, n), paints(n.id)]));
  for (const [name, color, text] of expected) {
    const p = byType.get(name);
    assert.ok(p, `${name}: a box of this type`);
    assert.deepEqual([p.fill, p.text], [color, text], `${name}: box fill and text color`);
  }
  // the shapes and the relationship arrow are only in C4 Model, whose squares have no outline
  const model = Arc23.parse('p = person "P"\ns = system "S" {\n c = service "C"\n}'),
    c4 = Arc23.compose(model, '', 1200, 750, 'auto', 'c4'),
    c4Parts = Arc23.legendParts(c4, model, '', 0, 0, 560, t => t.length * 7.4).parts,
    types = c4Parts.map(p => p.type);
  assert.ok(types.includes('shape') && types.includes('relationship') && types.includes('swatch'));
  assert.ok(c4Parts.every(p => !p.outline));
});

// the lines of a title, each with its place: the ones of a long title are in it
const linesOf = ({ x, y, text }) => {
  const lines = [...text.matchAll(/<tspan x="([^"]+)"(?: dy="([^"]+)")?>([^<]+)</g)];
  if (!lines.length) return [{ x, y, text }];
  return lines.map(([, a, dy, t]) => ({ x: +a, y: (y += +(dy ?? 0)), text: t }));
};

test('in the image, the C4 Classic legend is at the right of the drawing, stacked, and the title of the level below it', { skip: NO_EXAMPLES }, () => {
  const models = [
    'a = web "A"',
    '',
    'a = system "A" {\n}\nb = external "B"\nb -> a "Calls the"',
    's = system "A very long title of a system that goes on and on, much wider than its drawing" {\n a = web "A"\n}',
    's = system "S" {\n a = web "A"\n b = service "B"\n c = database "C"\n d = queue "D"\n a -> b\n b -> c\n c -> d\n}',
    fs.readFileSync(EXAMPLE, 'utf8'),
  ];
  for (const text of models) {
    const model = Arc23.parse(text);
    for (const level of Arc23.levelsOf(model))
      for (const direction of ['auto', 'horizontal', 'vertical'])
        for (const theme of ['light', 'dark']) {
          const where = `${text.slice(0, 30)}, ${level}, ${direction}, ${theme}`,
            [x0, y0, w0, h0] = Arc23.compose(model, level, 1200, 750, direction, 'c4-classic', theme).bounds,
            svg = Arc23.renderSvg(model, level, direction, 'c4-classic', theme),
            [x, y, w, h] = svg.match(/viewBox="([^"]+)"/)[1].split(' ').map(Number),
            texts = [...svg.matchAll(/<text x="([^"]+)" y="([^"]+)" font-size="19" font-weight="700" fill="[^"]+">(.*?)<\/text>/g)].slice(-2),
            [title, legend] = texts.map(([, a, b, t]) => ({ x: +a, y: +b, text: t })),
            lines = linesOf(title),
            // each square with its name
            rows = [...svg.matchAll(/<rect x="([^"]+)" y="([^"]+)" width="16" height="16" rx="4"[^>]*\/><text x="([^"]+)" y="([^"]+)" font-size="13" fill="[^"]+">([^<]+)</g)].map(
              ([, sx, sy, nx, ny, name]) => ({ x: +sx, y: +sy, nx: +nx, ny: +ny, name }),
            ),
            near = (a, b, what) => assert.ok(Math.abs(a - b) < 0.11, `${where}: ${what}, ${a} and ${b}`);
          assert.equal(lines.map(l => l.text).join(' '), Arc23.c4Title(model, level).replace(/&/g, '&amp;'), where);
          near(title.x, x0 + 20, 'the title starts with the drawing');
          near(title.y, y0 + h0 + 24, 'the title is below the drawing');
          assert.equal(legend.text, 'Legend', where);
          assert.equal(rows.length, 5, where);
          assert.ok(legend.x >= x0 + w0 + 19.9, `${where}: at the right of the drawing`);
          near(legend.y, y0 + 34, 'from the top of the drawing');
          for (const [i, r] of rows.entries()) {
            near(r.x, legend.x + 1, 'the square starts with the title of the legend');
            near(r.y, legend.y + 12 + 26 * i, 'the squares are stacked');
            near(r.nx, r.x + 24, 'the name is beside its square');
            near(r.ny, r.y + 13, 'the name is in the middle of its square');
            assert.ok(r.nx + r.name.length * 7.4 <= x + w - 19 && r.y + 16 <= y + h - 19, `${where}: ${r.name} is inside the image`);
          }
          // the title of the level goes under the legend or ends before it
          for (const line of lines) {
            const end = line.x + line.text.length * 19 * 0.6;
            assert.ok(end <= legend.x || line.y - 19 >= rows[4].y + 16, `${where}: the legend covers the title`);
            assert.ok(end <= x + w && line.y + 5 <= y + h, `${where}: the title is inside the image`);
          }
        }
  }
  // the place of the legend in C4 does not change: below the drawing, in an image with room for it
  const model = Arc23.parse('a = web "A"'),
    svg = Arc23.renderSvg(model, '', 'auto', 'c4'),
    [x0, y0, , h0] = Arc23.compose(model, '', 1200, 750, 'auto', 'c4').bounds;
  assert.ok(svg.includes(`viewBox="${x0} ${y0} 560 `));
  assert.ok([...svg.matchAll(/<rect x="[^"]+" y="([^"]+)" width="16"/g)].every(m => +m[1] > y0 + h0));
});

test('the names of the C4 Classic legend have a contrast of at least 4.5, and the outline of its squares shows in the dark theme', () => {
  const luminance = h =>
      [1, 3, 5]
        .map(i => parseInt(h.slice(i, i + 2), 16) / 255)
        .map(v => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
        .reduce((t, v, i) => t + v * [0.2126, 0.7152, 0.0722][i], 0),
    contrast = (a, b) => (Math.max(luminance(a), luminance(b)) + 0.05) / (Math.min(luminance(a), luminance(b)) + 0.05),
    items = Arc23.classicLegend();
  // white on the Container blue and on the gray is below 4.5, as in C4-PlantUML, and the C4 blues stay as they are
  assert.ok(contrast('#438dd5', '#ffffff') < 4.5 && contrast('#438dd5', '#ffffff') >= 3);
  assert.ok(contrast('#7d7d7d', '#ffffff') < 4.5 && contrast('#7d7d7d', '#ffffff') >= 3);
  assert.deepEqual(
    items.map(i => i.color),
    ['#08427b', '#1168bd', '#438dd5', '#85bbf0', '#7d7d7d'],
  );
  const model = Arc23.parse('p = person "P"\ns = system "S" {\n c = service "C" {\n  k = component "K"\n }\n}\ne = external "E"');
  // the letters in the boxes, whose colors stay as they are
  const paint = Arc23.classicPaints(model, { theme: 'light' });
  for (const n of model.nodes.values()) assert.ok(contrast(paint(n.id).fill, paint(n.id).text) >= 3, n.id);
  // the title of the drawing and the one of the legend are 19px bold in both themes, and the names are common text
  const expectedTexts = [Arc23.c4Title(model, ''), 'Legend'];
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
    assert.deepEqual(seen, expectedTexts, `${theme}: every bold title was checked`);
    const background = svg.match(/<rect [^>]*fill="(#[0-9a-f]{6})"/)[1],
      names = [...svg.matchAll(/<text [^>]*font-size="13" fill="(#[0-9a-f]{6})">([^<]+)</g)].filter(m => items.some(i => i.name === m[2]));
    assert.deepEqual(names.map(m => m[2]), items.map(i => i.name), theme);
    for (const [, color, name] of names) assert.ok(contrast(color, background) >= 4.5, `${theme}: ${name}`);
    const outlines = [...svg.matchAll(/width="16" height="16" rx="4" fill="[^"]+" stroke="([^"]+)"/g)].map(m => contrast(m[1], background));
    assert.equal(outlines.length, 5);
    // on white it does not show, as the one of the boxes
    for (const c of outlines) assert.ok(theme === 'dark' ? c >= 3 : c === 1, `${theme}: ${c}`);
  }
});

const LONG_TITLES = ['Personal Banking Customer', 'Amazon Web Services Simple Email Service'],
  // the first kind of each shape
  C4_KINDS = [...new Map(Object.keys(Arc23.KINDS).reverse().map(k => [Arc23.shapeOf(k), k]))];

// the rows of the title and the others of a box, as its image has them
const rowsOf = (kind, title, { description = '', tech = '', style = 'c4', theme = 'light', open = '' } = {}) => {
  const M = Arc23.parse(`x = ${kind} "${title}" "${description}" "${tech}"`),
    node = { ...M.nodes.get('x'), x: 0, y: 0 },
    lines = Arc23.c4TextLines(M, node, open),
    type = lines.findIndex(([text]) => text.startsWith('['));
  if (!open) {
    const svg = Arc23.renderSvg(M, '', 'auto', style, theme),
      drawn = [...svg.matchAll(/<g class="n"[\s\S]*?<\/g>/g)][0][0].match(/(?<=<text [^>]*>)[^<]*/g);
    assert.deepEqual(drawn, lines.map(([text]) => Arc23.escapeXml(text)));
  }
  return { title: lines.slice(0, type), type: lines[type], others: lines.slice(type + 1), lines };
};
const joined = rows => rows.map(([text]) => text).join(' ');

test('in C4, a title of more than two lines shows whole in every shape, with its type and its description', () => {
  assert.equal(C4_KINDS.length, Object.keys(Arc23.TEXT_AREA).length);
  for (const [shape, kind] of C4_KINDS)
    for (const title of [...LONG_TITLES, 'Gestão de Operações Bancárias e Câmbio'])
      for (const style of ['c4', 'c4-classic'])
        for (const theme of ['light', 'dark'])
          for (const description of ['', 'Everything that the bank knows about each one of its customers, in one place'])
            for (const tech of ['', 'Java']) {
              const rows = rowsOf(kind, title, { description, tech, style, theme }),
                where = `${title}, ${shape}, ${style}`;
              assert.equal(joined(rows.title), title, where);
              assert.ok(rows.title.length <= 3, where);
              assert.ok(
                rows.title.every(([, , size]) => size >= 10 && size <= 17),
                where,
              );
              assert.equal(!!tech, rows.type[0].endsWith('Java]'), where);
              assert.equal(rows.others.length > 0, !!description, where);
            }
});

test('in C4, no word of a title goes away without an ellipsis, in any shape and length', () => {
  const words = 'The platform of Internationalization that every customer of the bank opens to see orders and invoices'.split(' ');
  let cut = 0;
  for (const [shape, kind] of C4_KINDS)
    for (let from = 0; from < 4; from++)
      for (let n = 1; n <= 40; n++)
        for (const open of ['', 'Open: 2 parts']) {
          const title = Array.from({ length: n }, (_, i) => words[(from + i) % words.length]).join(' '),
            rows = rowsOf(kind, title, { description: 'What it does', open }),
            shown = joined(rows.title),
            where = `${shape}: ${title}`;
          if (shown !== title) {
            cut++;
            assert.ok(shown.endsWith('…') && title.startsWith(shown.slice(0, -1)), where);
            assert.ok(shown.length > 40, where);
          }
          assert.equal(rows.others[0][0], 'What it does', where);
        }
  assert.ok(cut > 0);
});

test('in C4, a word with no spaces longer than the box stays whole, alone or among others', () => {
  const word = 'CustomerAuthenticationControllerServiceForEveryRegion';
  for (const [shape, kind] of C4_KINDS)
    for (const title of [word, `The ${word} of the Bank`]) assert.equal(joined(rowsOf(kind, title).title), title, shape);
});

// where the texts of a box may be: a little more than the area of the text, up to the outline or the mark of its shape
test('in C4, the rows of a long title stay inside the shape, even in the wider letters of Linux', () => {
  // the widths of DejaVu Sans Bold, in thousandths of the size
  const widths = { a: 675, b: 716, c: 593, e: 678, g: 716, i: 343, k: 665, l: 343, m: 1042, n: 712, o: 687, p: 716 };
  Object.assign(widths, { r: 493, s: 595, t: 478, u: 712, v: 652, z: 582, ' ': 348 });
  Object.assign(widths, { A: 774, B: 762, C: 734, E: 683, P: 733, S: 720, W: 1103 });
  const spare = { person: 12, web: 12, mobile: 6, service: 12, database: 12, bucket: 8, folder: 12, queue: 4, component: 6, box: 14 };
  for (const [shape, kind] of C4_KINDS)
    for (const title of LONG_TITLES)
      for (const description of ['', 'What it does']) {
        const [top, bottom, side] = Arc23.TEXT_AREA[shape],
          { title: rows, lines } = rowsOf(kind, title, { description }),
          where = `${title}, ${shape}`;
        for (const [text, , size] of rows) {
          const width = ([...text].reduce((w, c) => w + widths[c], 0) / 1000) * size;
          assert.ok(width <= Arc23.BOX_WIDTH - 2 * side + 2 * spare[shape], `${where}: ${text} takes ${width}`);
        }
        assert.ok(lines[0][1] - lines[0][2] * 0.75 >= top, where);
        assert.ok(lines.at(-1)[1] <= Arc23.BOX_HEIGHT - bottom, where);
        for (let i = 1; i < lines.length; i++) assert.ok(lines[i][1] - lines[i - 1][1] >= lines[i][2], where);
      }
});

test('in C4, a title of up to two lines stays as it was', () => {
  const rows = (kind, title) =>
    rowsOf(kind, title, { description: 'What it does' }).lines.map(([t, y, size]) => [t, +y.toFixed(1), +size.toFixed(1)]);
  assert.deepEqual(rows('system', 'Payment Platform for Partners'), [
    ['Payment Platform', 58.2, 17],
    ['for Partners', 78.2, 17],
    ['[Software System]', 95.2, 11.5],
    ['What it does', 111.2, 13],
  ]);
  assert.deepEqual(rows('person', 'Personal Banking'), [
    ['Personal', 90.2, 17],
    ['Banking', 110.2, 17],
    ['[Person]', 127.2, 11.5],
    ['What it does', 143.2, 13],
  ]);
  assert.deepEqual(rows('queue', 'Notifications'), [
    ['Notifications', 68.2, 16.4],
    ['[Software System]', 85.2, 11.5],
    ['What it does', 101.2, 13],
  ]);
});

test('in C4, an open component shows its long title whole', () => {
  for (const style of ['c4', 'c4-classic'])
    for (const [shape, kind] of C4_KINDS.filter(([shape]) => shape !== 'person'))
      for (const title of LONG_TITLES) {
        const svg = Arc23.renderSvg(Arc23.parse(`s = system "S" {\n  c = service "C" {\n    x = ${kind} "${title}"\n  }\n}`), 's.c.x', 'auto', style),
          texts = [...svg.matchAll(/<text [^>]*text-anchor="middle"[^>]*font-weight="700"[^>]*>([^<]*)/g)].map(m => m[1]);
        assert.ok(texts.join(' ').includes(title), `${title}, ${shape}, ${style}: ${texts}`);
      }
});

test('the page gives the text that invites to open a box, and the images have none', () => {
  const m = Arc23.parse('a = system "A" {\n  b = web "B"\n  c = web "C"\n}'),
    open = n => `Abrir <&>: ${n}`;
  for (const style of ['sketch', 'c4', 'c4-classic']) {
    const scene = Arc23.compose(m, '', 1200, 750, 'auto', style, 'light');
    const svg = Arc23.paint(scene, m, '', { open });
    assert.ok(svg.includes(`>${Arc23.escapeXml(open(2))}<`), style);
    assert.doesNotMatch(svg, /Open|parts?\b/, style);
    assert.doesNotMatch(Arc23.renderSvg(m, '', 'auto', style), /Open|Abrir|partes/, style);
  }
});

test('a long title of a drawing in C4 is broken into lines inside the image, and the legend goes down by them', () => {
  const long = 'A long title of a drawing, that goes on and on until it is much wider than the image that has it below its boxes';
  for (const [title, words] of [[long, long], ['W'.repeat(90), null]])
    for (const style of ['c4', 'c4-classic']) {
      const of = title => {
          const model = Arc23.parse(`title "${title}"\na = web "A"`),
            svg = Arc23.renderSvg(model, '', 'auto', style),
            [, x, y, text] = svg.match(/<text x="([^"]+)" y="([^"]+)" font-size="19" font-weight="700" fill="[^"]+">(.*?)<\/text>/);
          return { svg, lines: linesOf({ x: +x, y: +y, text }), box: svg.match(/viewBox="([^"]+)"/)[1].split(' ').map(Number) };
        },
        { lines, box, svg } = of(title),
        short = of('A');
      assert.ok(lines.length > 1, style);
      assert.equal(lines.map(l => l.text).join('').replaceAll(' ', ''), `System Context: ${title}`.replaceAll(' ', ''));
      if (words) assert.equal(lines.map(l => l.text).join(' '), `System Context: ${words}`);
      const [x, y, w, h] = box;
      for (const [i, l] of lines.entries()) {
        assert.ok(l.x + l.text.length * 19 * (words ? 0.56 : 0.95) <= x + w, `${style}: ${l.text}`);
        assert.equal(l.y, lines[0].y + 24 * i);
        assert.ok(l.y + 5 <= y + h, style);
      }
      if (style === 'c4') {
        const swatch = s => +s.match(/<rect x="[^"]+" y="([^"]+)" width="16"/)[1];
        assert.equal(swatch(svg), swatch(short.svg) + 24 * (lines.length - 1));
        assert.equal(h, short.box[3] + 24 * (lines.length - 1));
      }
    }
});

const RUNS_A_SERVICE = ['service', 'cloudrun', 'gke', 'vm', 'fargate', 'eks', 'ec2', 'containerapps', 'aks', 'azurevm'];
// the box of an image: what is before its texts, the points of its first path and its texts
const drawnBox = (text, id, level, style, theme) => {
  const svg = Arc23.renderSvg(Arc23.parse(text), level, 'horizontal', style, theme),
    group = svg.match(new RegExp(`<g class="n[^>]*data-id="${id}"[\\s\\S]*?</g>`))[0],
    shape = group.slice(group.indexOf('>') + 1).split('<text')[0],
    points = [...(shape.match(/<path d="([^"]*)"/)?.[1] ?? '').matchAll(/(-?[\d.]+)[ ,](-?[\d.]+)/g)].map(m => [+m[1], +m[2]]);
  return { group, shape, points };
};
const inside = kind => `s = system "S" {\n  a = ${kind} "A"\n}`;

test('in C4 Classic, a service and a product that runs one are a hexagon of 186 by 158, in both themes', () => {
  for (const kind of RUNS_A_SERVICE)
    for (const theme of ['light', 'dark']) {
      const { shape, points } = drawnBox(inside(kind), 's.a', 's', 'c4-classic', theme),
        node = Arc23.compose(Arc23.parse(inside(kind)), 's', 1200, 750, 'horizontal', 'c4-classic').nodes[0],
        [x, y] = [0, 1].map(k => points.map(p => p[k])),
        near = (a, b, tolerance, what) => assert.ok(Math.abs(a - b) <= tolerance, `${kind}, ${theme}, ${what}: ${a}, not ${b}`);
      assert.equal(shape.match(/<(path|rect|ellipse)/g).length, 1, kind);
      assert.match(shape, /fill="#438dd5" stroke="#ffffff"/);
      near(Math.min(...y), node.y, 0.1, 'top');
      near(Math.max(...y), node.y + 158, 0.1, 'bottom');
      // the round corner of each side ends a little before the 9 px of the straight one
      near(Math.min(...x), node.x + 9, 7, 'left');
      near(Math.max(...x), node.x + 9 + 186, 7, 'right');
      near(Math.min(...x) + Math.max(...x), 2 * node.x + 204, 0.1, 'in the middle');
      // half way up, a slanted side is half way between the corner of the top and the one of the side
      near(Math.min(...x.filter((_, i) => Math.abs(y[i] - node.y) < 0.05)), node.x + 9 + 46.5 + 9, 0.6, 'the top, after its round corner');
    }
});

test('in C4 Classic, the other types and a service inside a service keep the shape of C4', () => {
  const kept = Object.keys(Arc23.KINDS).filter(k => !RUNS_A_SERVICE.includes(k));
  for (const k of ['worker', 'function', 'gateway', 'monitoring', 'cloudwatch', 'azuremonitor', 'lambda', 'dataflow']) assert.ok(kept.includes(k), k);
  const shapeOnly = s => s.replace(/(fill|stroke)="[^"]*"/g, ''),
    same = (text, id, level, what) =>
      assert.equal(shapeOnly(drawnBox(text, id, level, 'c4-classic').shape), shapeOnly(drawnBox(text, id, level, 'c4').shape), what);
  // the comparison does see another shape
  assert.throws(() => same(inside('service'), 's.a', 's', 'service'));
  for (const kind of kept) same(inside(kind), 's.a', 's', kind);
  same('s = system "S" {\n  a = service "A" {\n    b = service "B"\n  }\n}', 's.a.b', 's.a', 'a component');
  same('a = web "A" {\n  b = service "B"\n}', 'a.b', 'a', 'in a box that is no system');
  same('s = system "S" {\n  t = system "T" {\n    a = service "A" {\n      b = service "B"\n    }\n  }\n}', 's.t.a.b', 's.t.a', 'a component, in a nested system');
  // out of any system, it is no container
  same('a = service "A"', 'a', '', 'on its own');
});

test('in C4 Classic, a service of a system inside another is a hexagon too', () => {
  const text = 's = system "S" {\n  t = system "T" {\n    a = service "A"\n  }\n}';
  assert.equal(drawnBox(text, 's.t.a', 's.t', 'c4-classic').points.length, drawnBox(inside('service'), 's.a', 's', 'c4-classic').points.length);
  assert.notEqual(drawnBox(text, 's.t.a', 's.t', 'c4-classic').points.length, drawnBox(inside('web'), 's.a', 's', 'c4-classic').points.length);
  assert.match(drawnBox(text, 's.t.a', 's.t', 'c4-classic').shape, /^\s*<path/);
});

test('in C4 Classic, no box has a dark outline, and the letters of a component stay dark', () => {
  const text = 's = system "S" {\n  a = service "A" {\n    b = service "B"\n    c = cache "C"\n    d = component "D"\n    b -> c\n  }\n}';
  for (const theme of ['light', 'dark']) {
    const svg = Arc23.renderSvg(Arc23.parse(text), 's.a', 'auto', 'c4-classic', theme),
      boxes = [...svg.matchAll(/<g class="n[\s\S]*?<\/g>/g)].map(m => m[0]);
    assert.equal(boxes.length, 3);
    for (const box of boxes) {
      assert.deepEqual([...new Set([...box.matchAll(/stroke="([^"]*)"/g)].map(m => m[1]))], ['#ffffff'], theme);
      assert.deepEqual([...new Set([...box.matchAll(/<text [^>]*fill="([^"]*)"/g)].map(m => m[1]))], ['#10263d'], theme);
      assert.ok(box.includes('fill="#85bbf0"'));
    }
  }
});

test('in C4 Classic, the texts of a service stay inside its slanted sides, and a long technology takes two lines', () => {
  const outline = Arc23.shapeParts('hexagon', 0, 0)[0][1],
    halfAt = y =>
      Math.min(...outline.slice(1).flatMap((q, i) => {
        const p = outline[i];
        return p[1] > y !== q[1] > y ? [Math.abs(p[0] + ((q[0] - p[0]) * (y - p[1])) / (q[1] - p[1]) - 102)] : [];
      })),
    lines = (title, description, tech, open = '') => {
      const M = Arc23.parse(`s = system "S" {\n  a = service "${title}" "${description}" "${tech}"\n}`);
      return Arc23.c4TextLines(M, { ...M.nodes.get('s.a'), x: 0, y: 0 }, open, 'hexagon');
    };
  for (const title of ['API', 'Serviço de Pedidos', ...LONG_TITLES, 'CustomerAuthenticationControllerServiceForEveryRegion'])
    for (const description of ['', 'What it does', 'Everything that the bank knows about each one of its customers, in one place'])
      for (const tech of ['', 'Go', 'Java, Spring Boot', 'Kotlin, Micronaut, GraalVM native image and PostgreSQL drivers', 'x'.repeat(60)])
        for (const open of ['', 'Open: 2 parts']) {
          const rows = lines(title, description, tech, open),
            where = `${title}, ${description}, ${tech}, ${open}`;
          for (const [text, y, size] of rows)
            for (const edge of [y - size * 0.72, y + size * 0.2])
              assert.ok((Arc23.emWidth(text) * size) / 2 < halfAt(edge) - 2, `${where}: ${text}`);
          for (let i = 1; i < rows.length; i++) assert.ok(rows[i][1] - rows[i - 1][1] >= rows[i][2] * 0.95, where);
          const type = rows.slice(rows.findIndex(([t]) => t.startsWith('[')), rows.findIndex(([t]) => t.endsWith(']')) + 1);
          assert.ok(type.length === 1 || type.length === 2, where);
          assert.equal(type.map(r => r[0]).join(' '), `[Container${tech && ': ' + tech}]`, where);
          assert.equal(rows.some(([t]) => t === open), !!open, where);
        }
  const type = lines('Serviço de Pedidos', 'Recebe e acompanha os pedidos dos clientes', 'Java, Spring Boot').filter(r => /Container|Boot/.test(r[0]));
  assert.deepEqual(type.map(r => r[2]), [11.5, 11.5], 'two lines before smaller letters');
});

test('in C4 Classic, a service with nothing inside is a hexagon from outside and, open, a frame that is not filled', () => {
  const text = 's = system "S" {\n  w = web "W"\n  a = service "A" "Does" "Java"\n  w -> a\n}',
    { points } = drawnBox(text, 's.a', 's', 'c4-classic', 'dark'),
    svg = Arc23.renderSvg(Arc23.parse(text), 's.a', 'horizontal', 'c4-classic', 'dark');
  assert.ok(points.length > 12);
  assert.doesNotMatch(svg, /data-id="s\.a"/);
  assert.match(svg, /rx="14" fill="none"/);
  assert.match(svg, />\[Container: Java\]</);
});
