// The trail of levels in the bar: its icon, and the menu with the levels beside the open one.
import { test, expect, model } from '../../helpers.js';

test('overview breadcrumb icon is outlined', async ({ editor }) => {
  await editor.open('a = system "A" {\n b = service "B"\n}\n');
  const svg = editor.page.locator('#levels .level-step').first().locator('svg');
  const style = await svg.evaluate(e => ({ fill: getComputedStyle(e).fill, stroke: getComputedStyle(e).stroke }));
  expect(style.fill).toBe('none');
  expect(style.stroke).not.toBe('none');
});

test('ArrowDown opens sibling levels', async ({ editor }) => {
  await editor.open(model('three-levels'));
  await editor.enter('Digital bank');
  await editor.enter('Accounts');
  await editor.page.locator('.level-more').focus();
  await editor.page.keyboard.press('ArrowDown');
  await expect(editor.page.locator('#level-menu')).toBeVisible();
  await expect(editor.page.locator('#level-menu [aria-checked="true"]')).toBeFocused();
});

test('sibling menu has a name and opens with ArrowDown in both languages', async ({ editor }) => {
  await editor.open(model('three-levels'));
  await editor.enter('Digital bank');
  await editor.enter('Accounts');
  for (const [name, language] of [['Sibling levels', 'Português'], ['Níveis vizinhos', null]]) {
    const trigger = editor.page.locator('.level-more'), menu = editor.page.locator('#level-menu');
    await expect(trigger).toHaveAccessibleName(name);
    await trigger.focus();
    await editor.page.keyboard.press('ArrowDown');
    await expect(menu).toBeVisible();
    await expect(menu).toHaveAccessibleName(name);
    await expect(menu.locator('[aria-checked="true"]')).toBeFocused();
    await editor.page.keyboard.press('Escape');
    if (language) {
      await editor.menu('Preferences');
      await editor.page.getByRole('menuitemradio', { name: language }).click();
    }
  }
});

test('the arrow of the style and the one of the levels have the color of their button @browsers', async ({ editor }) => {
  await editor.open(model('three-levels'));
  await editor.enter('Digital bank');
  await editor.enter('Accounts');
  const look = selector =>
    editor.page.locator(`${selector} > svg`).evaluate(e => {
      const { fill, stroke } = getComputedStyle(e);
      return { fill, stroke, text: getComputedStyle(e.parentElement).color };
    });
  for (const theme of ['light', 'dark']) {
    if (theme === 'dark') {
      await editor.page.locator('#theme').click();
      await expect(editor.page.locator('html')).toHaveAttribute('data-theme', 'dark');
    }
    for (const forcedColors of ['none', 'active']) {
      await editor.page.emulateMedia({ forcedColors });
      for (const selector of ['#style-button', '.level-more']) {
        const { fill, stroke, text } = await look(selector);
        expect.soft({ fill, stroke }, `${selector} ${theme} ${forcedColors}`).toEqual({ fill: 'none', stroke: text });
      }
    }
  }
});
