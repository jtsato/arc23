// The toolbar with the keyboard: a single stop of Tab, with the arrows inside it, and the key that opens More types.
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { test, expect, model, TOOL } from '../../helpers.js';

const URL = pathToFileURL(path.join(TOOL, 'editor.html')).href;
const bar = page => page.locator('#toolbar');
const shown = page => bar(page).locator('button').filter({ visible: true });
const more = page => bar(page).locator('[data-tool=more]');
const search = page => page.locator('#types-search');
// the name of the button of the toolbar with the focus, or nothing with the focus somewhere else
const inBar = page =>
  page.evaluate(() => {
    const b = document.activeElement.closest('#toolbar button');
    return b && (b.getAttribute('aria-label') || b.textContent);
  });
const names = page => shown(page).evaluateAll(l => l.map(b => b.getAttribute('aria-label') || b.textContent));
const openFile = (page, text) =>
  page.locator('#file').setInputFiles({ name: 'other.arc', mimeType: 'text/plain', buffer: Buffer.from(text) });

for (const [locale, name, last] of [
  ['en-US', 'Tools', 'More types'],
  ['pt-BR', 'Ferramentas', 'Mais tipos'],
])
  for (const [width, height, orientation] of [
    [1440, 900, 'vertical'],
    [390, 844, 'horizontal'],
  ])
    test.describe(`${locale}, ${width} x ${height}`, () => {
      test.use({ locale, viewport: { width, height } });

      test('one Tab enters the toolbar and another leaves it, and the arrows, Home and End go through it', { tag: '@browsers' }, async ({
        page,
      }) => {
        await page.goto(URL);
        const { keyboard } = page,
          all = await names(page);
        await expect(page.getByRole('toolbar', { name })).toHaveAttribute('aria-orientation', orientation);
        expect(all.at(-1)).toBe(last);
        await expect(page.getByRole('toolbar').getByRole('button')).toHaveCount(all.length);
        await expect(bar(page).locator('[tabindex="0"]')).toHaveCount(1);
        await page.locator('#drawing .n').last().focus();
        await keyboard.press('Tab');
        expect(await inBar(page)).toBe(all[0]);
        await keyboard.press('Tab');
        expect(await inBar(page)).toBeNull();
        await keyboard.press('Shift+Tab');
        expect(await inBar(page)).toBe(all[0]);
        // every button, with both pairs of arrows, around the ends
        for (const [next, back] of [
          ['ArrowDown', 'ArrowUp'],
          ['ArrowRight', 'ArrowLeft'],
        ]) {
          for (const b of [...all.slice(1), all[0]]) {
            await keyboard.press(next);
            expect(await inBar(page)).toBe(b);
            await expect(bar(page).locator('button:focus')).toBeInViewport({ ratio: 1 });
          }
          for (const b of [...all].reverse()) {
            await keyboard.press(back);
            expect(await inBar(page)).toBe(b);
          }
        }
        await keyboard.press('End');
        expect(await inBar(page)).toBe(last);
        await keyboard.press('Home');
        expect(await inBar(page)).toBe(all[0]);
        // it remembers the last button, on both sides
        await keyboard.press('ArrowDown');
        await keyboard.press('ArrowDown');
        await keyboard.press('Shift+Tab');
        expect(await inBar(page)).toBeNull();
        await expect(page.locator('#drawing .n').last()).toBeFocused();
        await keyboard.press('Tab');
        expect(await inBar(page)).toBe(all[2]);
        await expect(bar(page).locator('[tabindex="0"]')).toHaveCount(1);
        await expect(bar(page).locator('[tabindex="0"]')).toBeFocused();
      });

      test('A opens More types, by its name, and Esc goes back to the box', { tag: '@browsers' }, async ({ page }) => {
        await page.goto(URL);
        const box = page.locator('#drawing .n').first();
        await expect(more(page)).toHaveAccessibleName(last);
        await expect(more(page)).toHaveAttribute('aria-keyshortcuts', 'A');
        await box.focus();
        await page.keyboard.press('a');
        await expect(search(page)).toBeFocused();
        await expect(search(page)).toHaveValue('');
        await expect(more(page)).toHaveAttribute('aria-expanded', 'true');
        await page.keyboard.press('Escape');
        await expect(page.locator('#types')).toBeHidden();
        await expect(more(page)).toHaveAttribute('aria-expanded', 'false');
        await expect(box).toBeFocused();
        await expect(page.locator('#overlay .focus-ring')).toHaveCount(1);
      });
    });

for (const forcedColors of ['active', 'none'])
  test(`the button with the focus has its outline, forced colors: ${forcedColors}`, async ({ editor }) => {
    const { page } = editor;
    await page.emulateMedia({ forcedColors });
    await editor.open('');
    await shown(page).first().focus();
    for (let i = await shown(page).count(); i--; ) {
      await page.keyboard.press('ArrowDown');
      const [style, width, outline, behind] = await bar(page)
        .locator('button:focus')
        .evaluate(b => {
          const s = getComputedStyle(b);
          return [s.outlineStyle, parseFloat(s.outlineWidth), s.outlineColor, getComputedStyle(b.parentElement).backgroundColor];
        });
      expect([style, width]).toEqual(['solid', 2]);
      expect(outline).not.toBe(behind);
    }
  });

test('the focus stays in its position when a drawing brings another cloud', async ({ editor }) => {
  const { page } = editor;
  await editor.open('a = system "A"\n');
  await editor.generic();
  await editor.button('Database').focus();
  await openFile(page, 'a = fargate "A"\n');
  await expect(page.locator('#cloud')).toHaveAccessibleName('Toolbar types: AWS');
  await expect(editor.button('RDS')).toBeFocused();
  await expect(bar(page).locator('[tabindex="0"]')).toHaveText('RDS');
  // Client is the same button in every cloud
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('ArrowUp');
  await expect(editor.button('Client')).toBeFocused();
  await openFile(page, 'a = cloudrun "A"\n');
  await expect(page.locator('#cloud')).toHaveAccessibleName('Toolbar types: GCP');
  await expect(editor.button('Client')).toBeFocused();
  // with the focus somewhere else, only the stop goes to the new button
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Tab');
  await openFile(page, 'a = containerapps "A"\n');
  await expect(page.locator('#cloud')).toHaveAccessibleName('Toolbar types: Azure');
  expect(await inBar(page)).toBeNull();
  await expect(bar(page).locator('[tabindex="0"]')).toHaveText('Container Apps');
});

test('the focus of a type that has no more room goes to More types, and without it the stop comes back', async ({ editor }) => {
  const { page } = editor,
    stop = bar(page).locator('[tabindex="0"]'),
    last = editor.button('NoSQL');
  await editor.open('');
  // now, as the focus must stay where it is when the screen becomes narrow
  await editor.hideCode();
  await editor.generic();
  await last.focus();
  await page.setViewportSize({ width: 1440, height: 600 });
  await expect(last).toBeHidden();
  await expect(more(page)).toBeFocused();
  await expect(stop).toHaveText('More types');
  await page.setViewportSize({ width: 1440, height: 900 });
  await last.focus();
  await page.locator('#undo').evaluate(() => document.activeElement.blur());
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(last).toBeHidden();
  await expect(stop).toHaveText('More types');
  await expect(bar(page)).toHaveAttribute('aria-orientation', 'horizontal');
  await page.setViewportSize({ width: 1440, height: 900 });
  await expect(stop).toHaveText('NoSQL');
  await expect(bar(page)).toHaveAttribute('aria-orientation', 'vertical');
});

test('another language and another style keep the stop of the toolbar', async ({ editor }) => {
  const { page } = editor,
    stop = bar(page).locator('[tabindex="0"]');
  await editor.open('a = system "A"\n');
  await editor.generic();
  await editor.button('Queue').focus();
  for (const style of ['c4', 'c4-classic', 'sketch']) {
    await editor.setStyle(style);
    await expect(stop).toHaveText('Queue');
  }
  await editor.button('Menu').click();
  await editor.menuItem('Preferences').click();
  await page.getByRole('menuitemradio', { name: 'Português' }).click();
  await expect(stop).toHaveText('Fila');
  await expect(more(page)).toHaveAttribute('aria-keyshortcuts', 'A');
});

test('Select comes first, then Hand and Connect, on the screen and with the arrows', { tag: '@browsers' }, async ({ editor }) => {
  const { page } = editor;
  await editor.open('');
  for (const [width, side] of [
    [1440, 'y'],
    [390, 'x'],
  ]) {
    if (width <= 860) await editor.hideCode();
    await page.setViewportSize({ width, height: 844 });
    const places = [];
    await editor.button('Select').focus();
    for (const name of ['Select', 'Hand', 'Connect']) {
      await expect(editor.button(name)).toBeFocused();
      places.push((await editor.button(name).boundingBox())[side]);
      await page.keyboard.press('ArrowDown');
    }
    expect(places).toEqual([...places].sort((a, b) => a - b));
    await page.keyboard.press('Home');
    await expect(editor.button('Select')).toBeFocused();
  }
});

test('the space bar presses a button reached with the arrows, also after a click', async ({ editor }) => {
  const { page } = editor;
  await editor.open('');
  await editor.button('Hand').click();
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Space');
  await expect(editor.button('Connect')).toHaveAttribute('aria-pressed', 'true');
});

test('in a level with 40 boxes, three services in a row with no Tab', { tag: '@browsers' }, async ({ editor }) => {
  const { page } = editor,
    { keyboard } = page;
  await editor.open(Array.from({ length: 40 }, (_, i) => `b${i} = system "Box ${i}"`).join('\n') + '\n');
  await editor.generic();
  await editor.box('Box 7').focus();
  for (const name of ['One', 'Two', 'Three']) {
    await keyboard.press('a');
    await expect(search(page)).toBeFocused();
    await keyboard.type('service');
    await keyboard.press('Enter');
    await expect(editor.panel.locator('input').first()).toBeFocused();
    await keyboard.type(name);
    await keyboard.press('Enter');
    await expect(editor.panel).toBeHidden();
  }
  expect(await editor.lines(/= service/)).toEqual([
    expect.stringContaining('service "One"'),
    expect.stringContaining('service "Two"'),
    expect.stringContaining('service "Three"'),
  ]);
});

test('A is a letter in the fields, and nothing with Ctrl or in a window', async ({ editor }) => {
  const { page } = editor,
    types = page.locator('#types');
  await editor.open('');
  await editor.code.press('a');
  await expect(editor.code).toHaveValue('a');
  await expect(types).toBeHidden();
  await editor.write('a = system "Shop"\n');
  await editor.select('Shop');
  await editor.panel.locator('input').first().press('a');
  await expect(types).toBeHidden();
  await page.keyboard.press('Escape');
  await editor.drawing.locator('.n').first().focus();
  await page.keyboard.press('Control+a');
  await expect(types).toBeHidden();
  await page.keyboard.press('?');
  await page.keyboard.press('a');
  await expect(types).toBeHidden();
});

test('A held down writes nothing in the search, and pressed again there is a letter', async ({ editor }) => {
  const { keyboard } = editor.page;
  await editor.open('a = system "Shop"\n');
  await editor.box('Shop').focus();
  for (let i = 0; i < 4; i++) await keyboard.down('a');
  await keyboard.up('a');
  await expect(search(editor.page)).toBeFocused();
  await expect(search(editor.page)).toHaveValue('');
  await keyboard.press('a');
  await expect(search(editor.page)).toHaveValue('a');
});

test('A closes the menu or the list that is open, and Esc goes back to where it was opened from', async ({ editor }) => {
  const { page } = editor,
    { keyboard } = page;
  await editor.open(model('store'));
  await editor.button('Menu').focus();
  await keyboard.press('Enter');
  await keyboard.press('a');
  await expect(page.locator('#menu')).toBeHidden();
  await expect(search(page)).toBeFocused();
  await keyboard.press('Escape');
  await expect(editor.button('Menu')).toBeFocused();
  // from the connected boxes, the box that they are of
  const box = editor.drawing.locator('.n').first();
  await box.focus();
  await keyboard.press('g');
  await expect(page.locator('#linked')).toBeFocused();
  await keyboard.press('a');
  await expect(page.locator('#linked')).toBeHidden();
  await expect(search(page)).toBeFocused();
  await keyboard.press('Escape');
  await expect(box).toBeFocused();
  // with only the code on the screen, the drawing comes back, as with the search
  await editor.button('Code only').click();
  await keyboard.press('a');
  await expect(search(page)).toBeFocused();
});

test('opened with its button, More types gives the focus back to it', async ({ editor }) => {
  const { page } = editor;
  await editor.open('a = system "Shop"\n');
  await editor.box('Shop').focus();
  await page.keyboard.press('a');
  await page.keyboard.press('Escape');
  await more(page).focus();
  await page.keyboard.press('Enter');
  await expect(search(page)).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(more(page)).toBeFocused();
});

const MENUS = [
  ['#cloud', '#clouds'],
  ['#client', '#clients'],
  ['#style-button', '#style-menu'],
];
for (const [width, height, menus] of [
  [1440, 900, MENUS],
  // lying down, with every button, and on a phone, where Client has no room
  [700, 844, MENUS],
  [390, 844, MENUS.filter(([id]) => id !== '#client')],
])
  test(`A in an open menu opens More types, and Esc goes back to the button of that menu, at ${width} x ${height}`, { tag: '@browsers' }, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height });
    await page.goto(URL);
    const { keyboard } = page;
    await expect(bar(page)).toHaveAttribute('aria-orientation', width === 1440 ? 'vertical' : 'horizontal');
    for (const [id, list] of menus) {
      await page.locator(id).focus();
      await keyboard.press('Enter');
      await expect(page.locator(`${list} :focus`)).toHaveCount(1);
      await keyboard.press('a');
      await expect(page.locator(list)).toBeHidden();
      await expect(search(page)).toBeFocused();
      await keyboard.press('Escape');
      await expect(page.locator('#types')).toBeHidden();
      await expect(page.locator(id)).toBeFocused();
      await expect(page.locator(id)).toHaveAttribute('aria-expanded', 'false');
      await expect(page.locator(id)).toBeInViewport({ ratio: 1 });
    }
  });
