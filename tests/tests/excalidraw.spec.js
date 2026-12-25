import { test, expect, model, STYLES } from '../helpers.js';

for (const style of STYLES)
  for (const [name, levelTitle] of [
    ['store', 'Store on GCP'],
    ['round-trip', 'Shop'],
    ['hints', 'Shop'],
    ['cycle', null],
  ])
    test(`copy of ${name} in ${style}`, async ({ editor }) => {
      await editor.open(model(name), { style });
      if (levelTitle) await editor.enter(levelTitle);
      const drawn = await editor.drawing.locator('.g').count(),
        titles = await editor.titles();
      await editor.menu('Export', 'Copy to Excalidraw');
      await expect(editor.toast).toHaveText('Level copied. Paste it into Excalidraw.');
      const c = JSON.parse(await editor.page.evaluate(() => navigator.clipboard.readText()));
      expect(c.type).toBe('excalidraw/clipboard');
      const E = new Map(c.elements.map(e => [e.id, e]));
      expect(E.size, 'repeated ids').toBe(c.elements.length);
      const copied = c.elements.filter(e => e.type === 'arrow');
      expect(copied.length).toBe(drawn);
      for (const f of copied)
        for (const p of ['startBinding', 'endBinding']) {
          const q = E.get(f[p].elementId);
          expect(q, 'arrow attached to a box that exists').toBeTruthy();
          expect(q.boundElements.some(b => b.id === f.id)).toBe(true);
        }
      for (const e of c.elements) {
        for (const k of ['x', 'y', 'width', 'height']) expect(Number.isFinite(e[k]), `${e.type}.${k}`).toBe(true);
        if (e.containerId) expect(E.has(e.containerId)).toBe(true);
      }
      const texts = c.elements
        .filter(e => e.type === 'text')
        .map(e => e.text)
        .join('\n');
      for (const t of titles) expect(texts.replace(/\n/g, ' ')).toContain(t);
    });

test('in the copy of a C4 level, the title stands in its band as in the drawing', async ({ editor }) => {
  await editor.open(model('store'), { style: 'c4' });
  await editor.enter('Store on GCP');
  const drawn = await editor.drawing.locator(':scope > text').first().getAttribute('y'),
    boxes = await editor.drawing.locator('.n[data-id^="store."]').evaluateAll(l =>
      l.map(n => {
        const b = n.getBBox();
        return b.y + b.height;
      }),
    );
  await editor.menu('Export', 'Copy to Excalidraw');
  const { elements } = JSON.parse(await editor.page.evaluate(() => navigator.clipboard.readText())),
    title = elements.find(e => e.type === 'text' && e.text === 'Store on GCP' && !e.containerId);
  // the line of the letters is 20 below the top of the text
  expect(title.y + 20).toBeCloseTo(+drawn, 0);
  expect(boxes.length).toBeGreaterThan(0);
  expect(title.y).toBeGreaterThanOrEqual(Math.max(...boxes));
});
