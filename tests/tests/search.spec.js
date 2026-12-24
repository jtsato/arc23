import { test, expect, model, STYLES } from '../helpers.js';

const field = e => e.page.getByRole('combobox', { name: 'Find a box in any level' }),
  found = e => e.page.getByRole('option');

for (const style of STYLES)
  test(`ignores accents, shows the path and goes to the box in the middle, in ${style}`, async ({ editor }) => {
    await editor.open(model('store'), { style });
    await editor.hideCode();
    await editor.page.keyboard.press('Control+k');
    await field(editor).fill('REPÔSITORY');
    await expect(found(editor)).toHaveCount(1);
    await expect(found(editor)).toContainText('Overview / Store on GCP / Order service');
    await editor.page.keyboard.press('Enter');
    await expect(editor.page.getByRole('dialog')).toHaveCount(0);
    expect(await editor.level()).toBe('Overview > Store on GCP > Order service');
    const [c, v] = [await editor.box('Repository').boundingBox(), await editor.drawing.boundingBox()];
    expect(Math.abs(c.x + c.width / 2 - v.x - v.width / 2)).toBeLessThan(12);
    expect(Math.abs(c.y + c.height / 2 - v.y - v.height / 2)).toBeLessThan(25);
    // highlights without selecting: the person may be just looking around
    const orange = editor.drawing.locator('#overlay rect[stroke="#e8590c"]');
    await expect(orange).toHaveCount(1);
    await expect(editor.panel).toBeHidden();
    await editor.box('Repository').click();
    await expect(orange).toHaveCount(0);
  });

test('arrow keys, same level, click and nothing found', async ({ editor }) => {
  await editor.open(model('store'));
  await editor.button('Find a box').click();
  await field(editor).fill('order');
  expect(await found(editor).count()).toBeGreaterThan(2);
  const s = () => editor.page.getByRole('option', { selected: true }).innerText(),
    a = await s();
  await editor.page.keyboard.press('ArrowDown');
  expect(await s()).not.toBe(a);
  await editor.page.keyboard.press('ArrowUp');
  expect(await s()).toBe(a);
  await field(editor).fill('xyz');
  await expect(editor.page.getByRole('dialog')).toContainText('No box with that name.');
  await editor.page.keyboard.press('Enter');
  await expect(field(editor)).toBeVisible();
  await field(editor).fill('customer');
  await found(editor).first().click();
  expect(await editor.level()).toBe('Overview');
  await expect(editor.drawing.locator('#overlay rect[stroke="#e8590c"]')).toHaveCount(1);
  await editor.page.keyboard.press('Control+k');
  await editor.page.keyboard.press('Escape');
  await expect(field(editor)).toBeHidden();
  expect(await editor.text()).toBe(model('store'));
});
