// The legend in the copies to Excalidraw and draw.io.
import { test, expect, model, STYLES, MODELS, TOOL } from '../../helpers.js';
import fs from 'node:fs';
import path from 'node:path';

const example = name => fs.readFileSync(path.join(TOOL, 'example', name + '.arc'), 'utf8');
// loose boxes, and a level with nothing inside
const OTHERS = [
  'a = system "A" {\n}\nb = external "B"\nb -> a "Calls the"\n',
  'title "Loose"\ns = system "S" {\n a = web "A"\n b = service "B"\n c = queue "C"\n d = database "D"\n a --> b "Sends a very long sentence that takes several lines below the box of the drawing"\n}\n',
];
// by name: each one is a test of its own, with its own time, and a failure says which it is
const MODEL_TEXTS = [
  ...['ecommerce', 'digital-bank', 'always-on-agent', 'internet-banking'].map(name => [`example ${name}`, example(name)]),
  ...MODELS.map(name => [`model ${name}`, model(name)]),
  ...OTHERS.map((text, i) => [`text ${i + 1}`, text]),
];

// every level of a model, with both copies of it and what the screen says of its legend
const copies = (editor, text) =>
  editor.page.evaluate(
    text => {
      const { state } = Arc23.editor,
        all = [];
      for (const level of Arc23.levelsOf(Arc23.parse(text))) {
        Arc23.editor.goTo(level);
        if (state.level !== level) throw new Error('not at ' + level);
        all.push({
          level,
          drawio: Arc23.EXPORT_LIST.find(x => x.id === 'drawio').copy(Arc23.editor.state),
          excalidraw: JSON.parse(Arc23.EXPORT_LIST.find(x => x.id === 'excalidraw').copy(Arc23.editor.state)).elements,
          items: Arc23.legendItems(state.scene, state.model).map(i => i.name),
          bounds: state.scene.content,
        });
      }
      return all;
    },
    text,
  );

// the same, sure that no level was left out
const copiesOfAll = async (editor, text) => {
  const all = await copies(editor, text);
  expect(all.map(c => c.level)).toEqual(await editor.page.evaluate(text => Arc23.levelsOf(Arc23.parse(text)), text));
  expect(all.length).toBeGreaterThan(0);
  return all;
};

// the rectangle of an element of Excalidraw: lines go where their points go
const rectOf = e => {
  const points = e.points || [
      [0, 0],
      [e.width, e.height],
    ],
    xs = points.map(p => e.x + p[0]),
    ys = points.map(p => e.y + p[1]);
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
};

const cellsOf = (editor, xml) =>
  editor.page.evaluate(xml => {
    const d = window.drawioDoc(xml);
    if (d.querySelector('parsererror')) throw new Error(d.querySelector('parsererror').textContent);
    return [...d.querySelectorAll('mxCell')].map(c => {
      const g = c.querySelector('mxGeometry'),
        number = (e, k) => +(e?.getAttribute(k) || 0);
      return {
        id: c.id,
        parent: c.getAttribute('parent'),
        style: c.getAttribute('style') || '',
        edge: c.hasAttribute('edge'),
        text: new DOMParser().parseFromString(c.getAttribute('value') || '', 'text/html').body.textContent,
        box: ['x', 'y', 'width', 'height'].map(k => number(g, k)),
        points: [...(g?.querySelectorAll('mxPoint:not([as="offset"])') || [])].map(p => [number(p, 'x'), number(p, 'y')]),
      };
    });
  }, xml);

// The copy as draw.io draws it: the data of an object goes into its label, and its cell takes the id
const DRAWN = () => {
  window.drawioDoc = xml => {
    const d = new DOMParser().parseFromString(xml, 'text/xml');
    for (const o of d.querySelectorAll('object')) {
      const c = o.querySelector('mxCell'),
        value = o.getAttribute('label').replace(/%(\w+)%/g, (m, k) => o.getAttribute(k) ?? m);
      c.setAttribute('id', o.getAttribute('id'));
      c.setAttribute('value', value.replace(/\n/g, '<br>'));
    }
    return d;
  };
};
test.beforeEach(({ editor }) => editor.page.addInitScript(DRAWN));

// Excalidraw in C4 Classic: only the title of the level is below, and the rest is at the right of all that is drawn, from
// its top. No text or box is under it
const expectAtTheRight = (elements, grouped, [x, y, , h], where) => {
  const drawn = elements.filter(e => !grouped.includes(e)),
    [title, legend] = grouped.filter(e => e.type === 'text'),
    column = grouped.filter(e => e !== title),
    apart = (a, b) => a[2] <= b[0] || b[2] <= a[0] || a[3] <= b[1] || b[3] <= a[1];
  expect(legend.text, where).toBe('Legend');
  expect(title.x - x, where).toBeCloseTo(20, 0);
  expect(title.y - y - h, where).toBeGreaterThanOrEqual(0);
  expect(title.y - y - h, where).toBeLessThan(10);
  const left = Math.min(...column.map(e => e.x)),
    boxes = drawn.filter(e => e.type === 'rectangle' || e.type === 'arrow');
  expect(Math.max(...boxes.map(e => rectOf(e)[2])), where).toBeLessThan(left);
  // one expect for all: there are many pairs
  const covered = [title, ...drawn].filter(o => column.some(e => !apart(rectOf(e), rectOf(o))));
  expect(covered.map(o => o.text ?? o.type), `${where}: under the legend`).toEqual([]);
  expect(legend.y - y, where).toBeGreaterThanOrEqual(0);
  expect(legend.y - y, where).toBeLessThan(30);
  const bands = column.filter(e => e.type === 'rectangle');
  expect(new Set(bands.map(e => e.x)).size, where).toBe(1);
  for (let i = 1; i < bands.length; i++) expect(bands[i].y, where).toBeGreaterThan(rectOf(bands[i - 1])[3]);
};

// draw.io in C4 Classic: the title of the diagram and, at its right, the table of the library, below all that is drawn.
// What is on the screen is 240 / 204 larger there
const expectTable = (cells, bounds, where) => {
  const [x, y, w, h] = bounds.map(v => (v * 240) / 204),
    title = cells.find(c => c.id === 'title'),
    table = cells.find(c => c.id === 'legend'),
    byId = new Map(cells.map(c => [c.id, c])),
    above = c => (c.parent === '1' ? 0 : byId.get(c.parent).box[1] + above(byId.get(c.parent)));
  expect([title.parent, table.parent, ...table.box.slice(2)], where).toEqual(['1', '1', 180, 210]);
  for (const c of [title, table]) {
    expect(c.box[1] - y - h, where).toBeGreaterThanOrEqual(-0.1);
    expect(c.box[1] - y - h, where).toBeLessThan(10);
  }
  expect(title.box[0], where).toBeGreaterThan(x);
  expect(table.box[0] - title.box[0] - title.box[2], where).toBeGreaterThanOrEqual(39);
  // at the right end of the drawing, unless the title takes that room
  if (w > 600) expect(x + w - table.box[0] - table.box[2], where).toBeLessThan(30);
  for (const c of cells)
    if (c.box[3] && ![title, table].includes(c) && !c.parent.startsWith('legend'))
      expect(c.box[1] + c.box[3] + above(c), `${where}: ${c.id}`).toBeLessThanOrEqual(y + h);
};

for (const style of [...STYLES, 'c4-classic'])
  for (const [name, text] of MODEL_TEXTS)
    test(`both copies have the legend ${style === 'c4-classic' ? 'in its place' : 'below the drawing'}, in one group, in ${style}, ${name}`, async ({ editor }) => {
      await editor.open(text, { style });
      await expect(editor.status).not.toHaveClass(/error/);
      for (const { level, drawio, excalidraw, items, bounds } of await copiesOfAll(editor, text)) {
        const where = `${text.split('\n')[0]}, level ${level}`,
          bottom = bounds[1] + bounds[3],
          names = style === 'sketch' || style === 'c4-classic' ? items : [...items, 'Relationship'];
        // Excalidraw: one group, and nothing else in it
        const grouped = excalidraw.filter(e => e.groupIds.some(g => g.endsWith('legend'))),
          group = new Set(grouped.map(e => e.groupIds.join()));
        expect(group.size, where).toBe(names.length ? 1 : 0);
        const texts = grouped.filter(e => e.type === 'text');
        for (const n of names) expect(texts.map(t => t.text), where).toContain(n);
        expect(grouped.filter(e => e.type === 'arrow' || e.startBinding), where).toEqual([]);
        for (const e of excalidraw)
          if (!grouped.includes(e)) expect(rectOf(e)[3], `${where}: ${e.type} ${e.text || ''}`).toBeLessThan(bottom);
        const beside = style === 'c4-classic';
        if (beside) expectAtTheRight(excalidraw, grouped, bounds, where);
        else for (const e of grouped) expect(rectOf(e)[1], `${where}: ${e.type}`).toBeGreaterThanOrEqual(bottom);
        // as close to the drawing as in the images
        if (grouped.length && !beside) expect(Math.min(...grouped.map(e => rectOf(e)[1])) - bottom, where).toBeLessThan(10);
        if (grouped.length)
          expect(Math.min(...grouped.map(e => rectOf(e)[0])) - bounds[0], where).toBeCloseTo(
            style === 'sketch' ? 22 : 20,
            0,
          );
        // its texts do not go over one another, nor over the samples; in C4 Classic each name is inside its band
        const meet = (a, b) => a[0] < b[2] - 0.5 && b[0] < a[2] - 0.5 && a[1] < b[3] - 0.5 && b[1] < a[3] - 0.5;
        for (const t of texts)
          for (const e of grouped) {
            const band =
              style === 'c4-classic' &&
              e.type === 'rectangle' &&
              e.backgroundColor !== 'transparent' &&
              rectOf(t)[0] >= rectOf(e)[0] - 0.5 &&
              rectOf(t)[2] <= rectOf(e)[2] + 0.5 &&
              rectOf(t)[1] >= rectOf(e)[1] - 0.5 &&
              rectOf(t)[3] <= rectOf(e)[3] + 0.5;
            if (e !== t && !band)
              expect(meet(rectOf(t), rectOf(e)), `${where}: ${t.text} and ${e.type} ${e.text}`).toBe(false);
          }

        const cells = await cellsOf(editor, drawio);
        if (beside) {
          expectTable(cells, bounds, where);
          continue;
        }
        // draw.io: a group of the size of what is in it
        const parent = cells.find(c => c.id === 'legend'),
          inside = cells.filter(c => c.parent === 'legend');
        expect(!!parent, where).toBe(!!names.length);
        if (!parent) continue;
        expect(parent.style, where).toContain('group');
        // shrinking a shape changes its sizes, not the switch that says that the radius is in pixels
        for (const c of inside) expect(c.style, where).not.toMatch(/absoluteArcSize=(?!1;)/);
        const rects = inside.map(c =>
          c.edge
            ? [...[0, 1].map(k => Math.min(...c.points.map(p => p[k]))), ...[0, 1].map(k => Math.max(...c.points.map(p => p[k])))]
            : [c.box[0], c.box[1], c.box[0] + c.box[2], c.box[1] + c.box[3]],
        );
        // a line takes room around its points
        const [x, y, w, h] = parent.box,
          edges = [0, 1, 2, 3].map(k => (k < 2 ? Math.min : Math.max)(...rects.map(r => r[k])));
        expect(edges[0], where).toBeCloseTo(0, 0);
        expect(edges[2], where).toBeCloseTo(w, 0);
        expect(edges[1], where).toBeGreaterThanOrEqual(-0.2);
        expect(edges[3], where).toBeLessThanOrEqual(h + 0.2);
        expect(y, where).toBeGreaterThanOrEqual(bottom);
        expect(y - bottom, where).toBeLessThan(10);
        expect(x - bounds[0], where).toBeCloseTo(style === 'sketch' ? 22 : 20, 0);
        for (const n of names) expect(inside.map(c => c.text), where).toContain(n);
        const byId = new Map(cells.map(c => [c.id, c])),
          above = c => (c.parent === '1' ? 0 : byId.get(c.parent).box[1] + above(byId.get(c.parent)));
        for (const c of cells)
          if (c !== parent && c.parent !== 'legend' && c.parent && c.id !== '1') {
            const low = c.edge ? Math.max(0, ...c.points.map(p => p[1])) : c.box[1] + c.box[3] + above(c);
            expect(low, `${where}: ${c.id}`).toBeLessThan(bottom);
          }
      }
    });

test('the examples and models have more than 30 levels to copy, and every one has some', async ({ editor }) => {
  await editor.open('');
  const levels = await editor.page.evaluate(l => l.map(([, text]) => Arc23.levelsOf(Arc23.parse(text)).length), MODEL_TEXTS);
  expect(levels.filter(n => !n)).toEqual([]);
  expect(levels.reduce((a, n) => a + n)).toBeGreaterThan(30);
});

for (const [name, text] of MODEL_TEXTS)
  test(`C4 Classic copies have their whole legend at every level, ${name}`, async ({ editor }) => {
    await editor.open(text, { style: 'c4-classic' });
    const names = ['Person', 'Software System', 'Container', 'Component', 'External System'];
    for (const { level, drawio, excalidraw } of await copiesOfAll(editor, text)) {
      const where = `${text.split('\n')[0]}, level ${level}`;
      const grouped = excalidraw.filter(e => e.groupIds.some(g => g.endsWith('legend')));
      const textElements = grouped.filter(e => e.type === 'text');
      const texts = textElements.map(e => e.text);
      expect(grouped.filter(e => e.type === 'rectangle'), where).toHaveLength(5);
      for (const label of names) {
        expect(texts, where).toContain(label);
        const bandText = textElements.find(e => e.text === label);
        expect(bandText.fontSize, `${where}: ${label}`).toBeGreaterThanOrEqual(24);
        expect(bandText.fontFamily, `${where}: ${label}`).toBe(2);
      }
      expect(texts, where).toContain('Legend');
      const cells = await cellsOf(editor, drawio);
      // the six rows of the library of draw.io
      expect(cells.filter(c => c.parent?.startsWith('legend-row')).map(c => c.text), where).toEqual([
        ...names.slice(0, 4),
        'External Person',
        'External Software System',
      ]);
      expect(cells.find(c => c.id === 'legend').text, where).toBe('Legend');
    }
  });

test('in draw.io in C4 Classic, the legend and boxes have the fills and the white letters of the C4 library', async ({
  editor,
}) => {
  await editor.open(model('store'), { style: 'c4' });
  await editor.setStyle('c4-classic');
  await editor.enter('Store on GCP');
  await editor.menu('Export', 'Copy to draw.io');
  const cells = await cellsOf(editor, await editor.page.evaluate(() => navigator.clipboard.readText())),
    fill = c => c.style.match(/fillColor=(#\w+)/)?.[1],
    ink = c => c.style.match(/fontColor=(#\w+)/)?.[1],
    bands = cells.filter(c => c.parent?.startsWith('legend-row')),
    expected = [
      ['Person', '#083F75', '#FFFFFF'],
      ['Software System', '#1061B0', '#FFFFFF'],
      ['Container', '#23A2D9', '#FFFFFF'],
      ['Component', '#63BEF2', '#FFFFFF'],
      ['External Person', '#6C6477', '#FFFFFF'],
      ['External Software System', '#8C8496', '#FFFFFF'],
    ];
  expect(bands.map(c => [c.text, fill(c), ink(c)])).toEqual(expected);
  // white is below the contrast of 4.5 in some of them: the person who opens the copy sees the library of draw.io
  const boxes = cells.filter(
      c => c.id.startsWith('box-') && fill(c) && fill(c) !== 'none',
    ),
    palette = new Set(expected.map(([, color]) => color));
  expect(boxes.length).toBeGreaterThan(1);
  for (const c of boxes) {
    expect(palette.has(fill(c)), c.id).toBe(true);
    expect(ink(c), c.id).toBe('#ffffff');
  }
});
