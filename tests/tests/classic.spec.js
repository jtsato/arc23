import { test, expect, model } from '../helpers.js';

test('C4 Classic: blue by level, gray for external, and the same shapes', async ({ editor }) => {
  await editor.open(model('store'), { style: 'c4' });
  const shapes = await editor.drawing.locator('.n path, .n rect, .n ellipse').count();
  await editor.button('C4 Model Classic').click();
  expect(await editor.drawing.locator('.n path, .n rect, .n ellipse').count()).toBe(shapes);
  const background = t => editor.box(t).locator('path, rect').first().getAttribute('fill');
  expect(await background('Customer')).toBe('#08427b');
  expect(await background('Store on GCP')).toBe('#1168bd');
  expect(await background('Payment')).toBe('#7d7d7d');
  await expect(editor.page.locator('#legend')).toContainText('PersonSoftware SystemExternal system');
  await editor.enter('Store on GCP');
  expect(await background('Cache')).toBe('#438dd5');
  await editor.enter('Order service');
  expect(await background('REST API')).toBe('#85bbf0');
  await editor.menu('Export', 'Copy to Excalidraw');
  expect(await editor.page.evaluate(() => navigator.clipboard.readText())).toContain('#85bbf0');
  await editor.page.reload();
  await expect(editor.button('C4 Model Classic')).toHaveAttribute('aria-pressed', 'true');
});
