// The trail of levels in the bar: its icon, and the menu with the levels beside the open one.
import fs from 'node:fs';
import path from 'node:path';
import { test, expect, model, handFrames, TOOL } from '../../helpers.js';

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

// chooses a level in the menu of the trail
async function goBeside(editor, title) {
  await editor.page.locator('.level-more').click();
  await editor.page.locator('#level-menu').getByRole('menuitemradio', { name: title, exact: true }).click();
}
// the view is the one of the zoom that fits the level, and the focus is in the small arrow of the trail
async function fitted(editor, frames, title) {
  await expect(editor.page.locator('#levels [aria-current]')).toHaveText(title);
  await expect(editor.page.locator('.level-more'), title).toBeFocused();
  const { view } = await frames.look();
  await editor.page.keyboard.press('Shift+Digit1');
  await frames.run();
  const fit = (await frames.look()).view;
  for (const i of [0, 1, 2, 3]) expect(view[i], title).toBeCloseTo(fit[i], 1);
}

for (const reducedMotion of ['no-preference', 'reduce']) {
  test(`the menu of the trail opens a linked level fitted to the screen, both ways: ${reducedMotion}`, { tag: '@browsers' }, async ({
    editor,
  }) => {
    await editor.open(fs.readFileSync(path.join(TOOL, 'example/digital-bank.arc'), 'utf8'));
    await editor.enter('Digital Bank');
    await editor.enter('Accounts');
    const frames = await handFrames(editor.page);
    await editor.page.emulateMedia({ reducedMotion });
    for (const title of ['Transfers', 'Accounts']) {
      await goBeside(editor, title);
      if (reducedMotion === 'reduce') expect(await frames.pending(), title).toBe(0);
      else {
        // the same two stages of who enters by the box
        await expect.poll(() => frames.pending(), title).toBeGreaterThan(0);
        const seen = await frames.run();
        expect({ change: seen.find(s => s.level !== seen[0].level)?.ms, end: seen.at(-1).ms }, title).toEqual({ change: 335, end: 700 });
      }
      await fitted(editor, frames, title);
    }
  });

  test(`the menu of the trail opens a level with no link to the open one fitted to the screen: ${reducedMotion}`, async ({ editor }) => {
    await editor.open(
      'a = system "First" {\n x = service "X"\n y = service "Y"\n x -> y "Asks"\n}\nb = system "Second" {\n z = service "Z"\n}\n',
    );
    await editor.enter('First');
    const frames = await handFrames(editor.page);
    await editor.page.emulateMedia({ reducedMotion });
    for (const title of ['Second', 'First']) {
      await goBeside(editor, title);
      await frames.run();
      await fitted(editor, frames, title);
    }
  });
}
