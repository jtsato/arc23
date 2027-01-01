// The zoom with two fingers, from their first move until the last one lifts, with any tool. Only Chromium takes real touches
// with several fingers from a test.
import { test, expect } from '../../helpers.js';

test.use({ hasTouch: true });

const TWO = 'a = system "A" {\n  x = web "X"\n}\nb = system "B"\n';

const parts = editor => {
  const { page } = editor;
  return {
    width: async () => +(await editor.drawing.getAttribute('viewBox')).split(' ')[2],
    // where the drawing has nothing, with room around it for the two fingers
    background: () =>
      page.evaluate(() => {
        const r = document.querySelector('#drawing').getBoundingClientRect(),
          free = (x, y) => document.elementFromPoint(x, y)?.id === 'drawing';
        for (let y = r.bottom - 20; y > r.top; y -= 10)
          for (let x = r.left + 20; x < r.right - 260; x += 10)
            if ([0, 40, 80, 120, 160, 200, 240].every(d => free(x + d, y))) return [x, y];
      }),
  };
};

for (const tool of ['Hand', 'Select', 'Connect'])
  for (const place of ['background', 'box'])
    // with Connect, a drag that starts on a box draws a connection
    if (tool !== 'Connect' || place !== 'box')
      for (const first of [0, 1])
        test(`with ${tool}, two fingers on the ${place} zoom until they lift, finger ${first + 1} first`, async ({ editor }) => {
          const { page } = editor;
          await editor.open(TWO);
          await editor.hideCode();
          if ((await editor.button(tool).getAttribute('aria-pressed')) !== 'true') await editor.button(tool).click();
          const { width, background } = parts(editor),
            cdp = await page.context().newCDPSession(page),
            touch = (type, points) =>
              cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points.map(([x, y, id]) => ({ x, y, id })) });
          let x, y;
          if (place === 'box') {
            const b = await editor.box('B').boundingBox();
            [x, y] = [b.x + b.width * 0.2, b.y + b.height * 0.55];
          } else [x, y] = await background();
          const code = await editor.text(),
            fingers = d => [
              [x, y, 0],
              [x + 40 + d, y, 1],
            ],
            rectangle = page.locator('#overlay .lasso');
          await touch('touchStart', fingers(0).slice(0, 1));
          await touch('touchStart', fingers(0));
          // every move apart takes the drawing closer, and every one back takes it away
          let before = await width();
          for (const d of [30, 60, 90, 120, 150]) {
            await touch('touchMove', fingers(d));
            await expect.poll(width, `apart, ${d}`).toBeLessThan(before);
            before = await width();
          }
          for (const d of [110, 70, 30]) {
            await touch('touchMove', fingers(d));
            await expect.poll(width, `together, ${d}`).toBeGreaterThan(before);
            before = await width();
          }
          await expect(rectangle).toHaveCount(0);
          // one lifts, and the other goes on: no rectangle, and no box taken along
          const [lifted, left] = first ? fingers(30).reverse() : fingers(30);
          // here, the finger that lifts
          await touch('touchEnd', [lifted]);
          for (const d of [20, 40, 60]) {
            await touch('touchMove', [[left[0] + d, left[1] - d, left[2]]]);
            await expect(rectangle).toHaveCount(0);
          }
          expect(await page.locator('#drawing .dragging').count()).toBe(0);
          await touch('touchEnd', []);
          await expect(rectangle).toHaveCount(0);
          await expect(editor.panel).toBeHidden();
          expect(await page.evaluate(() => [Arc23.editor.state.selection, Arc23.editor.state.level])).toEqual([null, '']);
          expect(await editor.text()).toBe(code);
          expect(await width(), 'the zoom stays').toBe(before);
        });

test('with Select, a second finger ends the rectangle that the first one was drawing', async ({ editor }) => {
  const { page } = editor;
  await editor.open(TWO);
  await editor.hideCode();
  await editor.button('Select').click();
  const { width, background } = parts(editor),
    cdp = await page.context().newCDPSession(page),
    touch = (type, ...points) =>
      cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points.map(([x, y], id) => ({ x, y, id })) }),
    [x, y] = await background(),
    rectangle = page.locator('#overlay .lasso'),
    far = await page.evaluate(() => {
      const r = document.querySelector('#drawing').getBoundingClientRect();
      return [r.right - 30, r.top + 30];
    });
  await touch('touchStart', [x, y]);
  for (const k of [0.3, 0.6, 1]) await touch('touchMove', [x + (far[0] - x) * k, y + (far[1] - y) * k]);
  // it already has both boxes in it
  await expect(rectangle).toHaveCount(1);
  await touch('touchStart', far, [x, y]);
  await expect(rectangle).toHaveCount(0);
  const before = await width();
  await touch('touchMove', far, [x + 60, y - 30]);
  await expect.poll(width).toBeGreaterThan(before);
  await touch('touchEnd');
  expect(await page.evaluate(() => Arc23.editor.state.selection)).toBe(null);
});
