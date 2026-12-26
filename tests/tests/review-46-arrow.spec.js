import { test, expect, model } from '../helpers.js';

test('ArrowDown opens sibling levels', async ({ editor }) => {
  await editor.open(model('three-levels'));
  await editor.enter('Digital bank');
  await editor.enter('Accounts');
  await editor.page.locator('.level-more').focus();
  await editor.page.keyboard.press('ArrowDown');
  await expect(editor.page.locator('#level-menu')).toBeVisible();
  await expect(editor.page.locator('#level-menu [aria-checked="true"]')).toBeFocused();
});
