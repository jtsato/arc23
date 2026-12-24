// The copy to draw.io. Pasting in draw.io itself is checked by hand.
import { test, expect, model, STYLES } from '../helpers.js';

test('the Menu shows it with nothing to turn on', async ({ editor }) => {
  await editor.open();
  await editor.menu('Export');
  await expect(editor.menuItem('Copy to draw.io')).toBeVisible();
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
      await editor.open(model(name), { style });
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
  await editor.open('a = web "<img src=x onerror=alert(1)> & \'more\'"\n');
  await editor.menu('Export', /draw\.io/);
  const t = await editor.page.evaluate(async () => {
    const d = new DOMParser().parseFromString(await navigator.clipboard.readText(), 'text/xml'),
      h = new DOMParser().parseFromString(d.querySelector('#box-a').getAttribute('value'), 'text/html').body;
    return [h.textContent, h.querySelectorAll('img').length];
  });
  expect(t).toEqual(["<img src=x onerror=alert(1)> & 'more'", 0]);
});

// the copy of the level: each cell, with its style split in keys
const copy = async editor => {
  await editor.menu('Export', /draw\.io/);
  await expect(editor.toast).toHaveText('Level copied. Paste it into draw.io.');
  return editor.page.evaluate(async () => {
    const d = new DOMParser().parseFromString(await navigator.clipboard.readText(), 'text/xml');
    return Object.fromEntries(
      [...d.querySelectorAll('mxCell')].map(c => [
        c.id,
        {
          style: Object.fromEntries((c.getAttribute('style') || '').split(';').map(v => v.split('='))),
          colors: [...new Set((c.getAttribute('value') || '').match(/(?<=color=")#\w+/g))],
        },
      ]),
    );
  });
};
const paintOf = c => [c.style.fillColor, c.style.strokeColor, ...c.colors];

const DRAWIO = {
  person: ['#083F75', '#06315C', '#ffffff'],
  system: ['#1061B0', '#0D5091', '#ffffff'],
  container: ['#23A2D9', '#0E7DAD', '#ffffff'],
  component: ['#63BEF2', '#2086C9', '#10263d'],
  external: ['#8C8496', '#736782', '#ffffff'],
};

test('C4 Classic is copied in the colors of the C4 library of draw.io, at every level', async ({ editor }) => {
  await editor.open(model('digital-bank'), { style: 'c4' });
  await editor.page.locator('[data-style="c4-classic"]').click();
  // the colors on the screen stay the ones of the tool
  const onScreen = t => editor.box(t).locator('path, rect').first().getAttribute('fill');
  expect(await onScreen('Customer')).toBe('#08427b');
  let cells = await copy(editor);
  expect(paintOf(cells['box-customer'])).toEqual(DRAWIO.person);
  expect(paintOf(cells['box-bank'])).toEqual(DRAWIO.system);
  expect(paintOf(cells['box-payments'])).toEqual(DRAWIO.external);
  expect(await onScreen('Digital Bank')).toBe('#1168bd');

  await editor.enter('Digital Bank');
  cells = await copy(editor);
  expect(paintOf(cells['box-bank-accounts'])).toEqual(DRAWIO.container);
  // a person is a person also outside the frame
  expect(paintOf(cells['box-customer'])).toEqual(DRAWIO.person);
  expect(cells['box-bank'].style.strokeColor).toBe(DRAWIO.system[1]);
  expect(cells.title.colors).toEqual([DRAWIO.system[1]]);

  await editor.enter('Accounts');
  cells = await copy(editor);
  expect(paintOf(cells['box-bank-accounts-ledger'])).toEqual(DRAWIO.component);
  expect(cells['box-bank-accounts'].style.strokeColor).toBe(DRAWIO.container[1]);
  expect(cells.title.colors).toEqual([DRAWIO.container[1]]);
  expect(await onScreen('Ledger')).toBe('#85bbf0');
});

// the colors of the tool, which the other copies and styles keep
test('the other styles and the copy to Excalidraw keep the colors of the tool', async ({ editor }) => {
  await editor.open(model('digital-bank'), { style: 'c4' });
  let cells = await copy(editor);
  expect(cells['box-bank'].style.fillColor).toBe('#ffffff');
  expect(cells['box-bank'].style.strokeColor).not.toBe(DRAWIO.system[1]);
  await editor.button('Sketch').click();
  cells = await copy(editor);
  expect(cells['box-bank'].style.fillColor).toBe('#fafafa');
  await editor.page.locator('[data-style="c4-classic"]').click();
  await editor.menu('Export', 'Copy to Excalidraw');
  await expect(editor.toast).toContainText('Excalidraw');
  const excalidraw = await editor.page.evaluate(() => navigator.clipboard.readText());
  expect(excalidraw).toContain('#1168bd');
  for (const [fill, border] of Object.values(DRAWIO))
    for (const color of [fill, border]) expect(excalidraw.toLowerCase()).not.toContain(color.toLowerCase());
});
