// The legend in the copies to Excalidraw and draw.io.
import { test, expect, model, STYLES, MODELS, TOOL } from '../helpers.js';
import fs from 'node:fs';
import path from 'node:path';

const example = name => fs.readFileSync(path.join(TOOL, 'example', name + '.arc'), 'utf8');
// loose boxes, and a level with nothing inside
const OTHERS = [
  'a = system "A" {\n}\nb = external "B"\nb -> a "Calls the"\n',
  'title "Loose"\ns = system "S" {\n a = web "A"\n b = service "B"\n c = queue "C"\n d = database "D"\n a --> b "Sends a very long sentence that takes several lines below the box of the drawing"\n}\n',
];
const MODEL_TEXTS = [
  ...['ecommerce', 'digital-bank', 'always-on-agent'].map(example),
  ...MODELS.map(name => model(name)),
  ...OTHERS,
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
          drawio: Arc23.editor.drawioXml(),
          excalidraw: JSON.parse(Arc23.editor.excalidrawJson()).elements,
          items: Arc23.legendItems(state.scene, state.model).map(i => i.name),
          bounds: state.scene.content,
        });
      }
      return all;
    },
    text,
  );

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

for (const style of STYLES)
  test(`both copies have the legend below the drawing, in one group, in ${style}`, async ({ editor }) => {
    await editor.open('a = web "A"', { style: style === 'sketch' ? 'sketch' : 'c4' });
    if (style === 'c4-classic') await editor.button('C4 Model Classic').click();
    let levels = 0;
    for (const text of MODEL_TEXTS) {
      await editor.load(text);
      await expect(editor.status).not.toHaveClass(/error/);
      for (const { level, drawio, excalidraw, items, bounds } of await copies(editor, text)) {
        const where = `${text.split('\n')[0]}, level ${level}`,
          bottom = bounds[1] + bounds[3],
          names = style === 'sketch' ? items : [...items, 'Relationship'];
        levels++;

        // Excalidraw: one group, and nothing else in it
        const grouped = excalidraw.filter(e => e.groupIds.some(g => g.endsWith('legend'))),
          group = new Set(grouped.map(e => e.groupIds.join()));
        expect(group.size, where).toBe(names.length ? 1 : 0);
        const texts = grouped.filter(e => e.type === 'text');
        for (const n of names) expect(texts.map(t => t.text), where).toContain(n);
        expect(grouped.filter(e => e.type === 'arrow' || e.startBinding), where).toEqual([]);
        for (const e of excalidraw)
          if (!grouped.includes(e)) expect(rectOf(e)[3], `${where}: ${e.type} ${e.text || ''}`).toBeLessThan(bottom);
        for (const e of grouped) expect(rectOf(e)[1], `${where}: ${e.type}`).toBeGreaterThanOrEqual(bottom);
        // as close to the drawing as in the images
        if (grouped.length) expect(Math.min(...grouped.map(e => rectOf(e)[1])) - bottom, where).toBeLessThan(10);
        if (grouped.length)
          expect(Math.min(...grouped.map(e => rectOf(e)[0])) - bounds[0], where).toBeCloseTo(
            style === 'sketch' ? 22 : 20,
            0,
          );
        // its texts do not go over one another, nor over the samples
        const meet = (a, b) => a[0] < b[2] - 0.5 && b[0] < a[2] - 0.5 && a[1] < b[3] - 0.5 && b[1] < a[3] - 0.5;
        for (const t of texts)
          for (const e of grouped)
            if (e !== t) expect(meet(rectOf(t), rectOf(e)), `${where}: ${t.text} and ${e.type} ${e.text}`).toBe(false);

        // draw.io: a group of the size of what is in it
        const cells = await cellsOf(editor, drawio),
          parent = cells.find(c => c.id === 'legend'),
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
    }
    expect(levels).toBeGreaterThan(30);
  });

test('in draw.io in C4 Classic, the colors of the legend are the ones of the boxes', async ({ editor }) => {
  await editor.open(model('store'), { style: 'c4' });
  await editor.button('C4 Model Classic').click();
  await editor.enter('Store on GCP');
  await editor.menu('Export', 'Copy to draw.io');
  const cells = await cellsOf(editor, await editor.page.evaluate(() => navigator.clipboard.readText())),
    fill = c => c.style.match(/fillColor=(#\w+)/)?.[1],
    boxes = new Set(cells.filter(c => c.id.startsWith('box-') && c.parent !== 'legend').map(fill).filter(Boolean)),
    swatches = cells.filter(c => c.parent === 'legend' && c.style.includes('strokeColor=none')).map(fill);
  expect(swatches.length).toBeGreaterThan(1);
  for (const color of swatches) expect([...boxes]).toContain(color);
});
