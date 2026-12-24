// Experiment drawio. To remove it: delete this file and what mentions drawio in the tool.
// Pasting in draw.io itself is checked by hand.
import { test, expect, model, newFolder, TOOL, STYLES } from '../helpers.js';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

// a copy of the tool with the experiment on
const ON = path.join(newFolder(), 'arc23'),
  url = pathToFileURL(path.join(ON, 'editor.html')).href;
test.beforeAll(() => {
  fs.cpSync(TOOL, ON, { recursive: true });
  const f = path.join(ON, 'colors.js'),
    text = fs.readFileSync(f, 'utf8'),
    on = text.replace(/(\bdrawio: *)false/, '$1true');
  expect(on, 'drawio is off in colors.js').not.toBe(text);
  fs.writeFileSync(f, on);
});

test('off, the Menu does not show it', async ({ editor }) => {
  await editor.open();
  await editor.menu('Export');
  await expect(editor.menuItem('PNG image')).toBeVisible();
  await expect(editor.menuItem(/draw\.io/)).toHaveCount(0);
});

for (const style of STYLES)
  for (const [name, levelTitle] of [
    ['store', 'Store on GCP'],
    ['digital-bank', 'Digital Bank'],
    ['hints', 'Shop'],
    ['whole-system', null],
    ['cycle', null],
  ])
    test(`copy of ${name} in ${style}: whole, attached and in the same places`, async ({ editor }) => {
      await editor.open(model(name), { style, url });
      if (levelTitle) await editor.enter(levelTitle);
      const drawn = await editor.drawing.locator('.g').count(),
        titles = await editor.titles();
      await editor.menu('Export', /draw\.io/);
      await expect(editor.toast).toHaveText('Level copied. Paste it into draw.io.');
      const cells = await editor.page.evaluate(async () => {
        const d = new DOMParser().parseFromString(await navigator.clipboard.readText(), 'text/xml');
        if (d.querySelector('parsererror')) throw new Error(d.querySelector('parsererror').textContent);
        if (d.documentElement.tagName !== 'mxGraphModel') throw new Error('not a draw.io model');
        return [...d.querySelectorAll('mxCell')].map(c => ({
          ...Object.fromEntries([...c.attributes].map(a => [a.name, a.value])),
          // what draw.io shows: the value is HTML
          text: new DOMParser().parseFromString(c.getAttribute('value') || '', 'text/html').body.textContent,
          box: ['x', 'y', 'width', 'height'].map(k => +c.querySelector('mxGeometry')?.getAttribute(k)),
        }));
      });
      const byId = new Map(cells.map(c => [c.id, c]));
      expect(byId.size, 'repeated ids').toBe(cells.length);
      for (const c of cells) if (c.id !== '0') expect(byId.has(c.parent), `${c.id} has a parent`).toBe(true);
      const arrows = cells.filter(c => c.edge);
      expect(arrows.length).toBe(drawn);
      for (const a of arrows) {
        expect(byId.get(a.source)?.vertex && byId.get(a.target)?.vertex, `${a.id} is attached`).toBeTruthy();
        for (const k of ['exitX', 'exitY', 'entryX', 'entryY']) {
          const v = +a.style.match(new RegExp(`${k}=([^;]+)`))[1];
          expect(v >= 0 && v <= 1, `${a.id} ${k}`).toBe(true);
        }
      }
      const boxes = cells.filter(c => c.vertex && c.id.startsWith('box-') && c.text);
      expect(boxes.length).toBe(titles.length);
      const texts = boxes.map(c => c.text).join('\n');
      for (const t of titles) expect(texts.replace(/\s/g, '')).toContain(t.replace(/\s/g, ''));
      for (const c of boxes) for (const v of c.box) expect(Number.isFinite(v), c.id).toBe(true);
      // no two boxes on top of each other
      const at = c => {
        const p = c.parent === '1' ? [0, 0] : byId.get(c.parent).box;
        return [c.box[0] + p[0], c.box[1] + p[1], c.box[2], c.box[3]];
      };
      boxes.forEach((a, i) =>
        boxes.slice(0, i).forEach(b => {
          const [p, q] = [at(a), at(b)];
          expect(
            p[0] < q[0] + q[2] && q[0] < p[0] + p[2] && p[1] < q[1] + q[3] && q[1] < p[1] + p[3],
            `${a.id} over ${b.id}`,
          ).toBe(false);
        }),
      );
    });

test('text of the model does not become markup in draw.io', async ({ editor }) => {
  await editor.open('a = web "<img src=x onerror=alert(1)> & \'more\'"\n', { url });
  await editor.menu('Export', /draw\.io/);
  const t = await editor.page.evaluate(async () => {
    const d = new DOMParser().parseFromString(await navigator.clipboard.readText(), 'text/xml'),
      h = new DOMParser().parseFromString(d.querySelector('#box-a').getAttribute('value'), 'text/html').body;
    return [h.textContent, h.querySelectorAll('img').length];
  });
  expect(t).toEqual(["<img src=x onerror=alert(1)> & 'more'", 0]);
});
