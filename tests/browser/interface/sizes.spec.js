// The sizes of the buttons and of the floating groups, on a grid of 8.
import { test, expect, model } from '../../helpers.js';

const box = l => l.boundingBox();
const sizes = l =>
  l.evaluateAll(list => [...new Set(list.map(e => `${e.offsetWidth} x ${e.offsetHeight}`))].sort());
const style = (l, ...names) => l.evaluate((e, names) => names.map(n => getComputedStyle(e)[n]), names);

test('buttons of 40 with icons of 20, in the floating groups and in the top bar', async ({ editor }) => {
  // the shop leaves GCP in the toolbar, whose selector is a text: the icon of Cloud-agnostic is larger, on purpose
  await editor.open();
  await editor.openShop();
  await editor.write(model('store'));
  const { page } = editor;
  for (const i of ['#toolbar button', '#history button', '#screen-both', '#menu-button', '#find', '#theme', '#help', '#zoom-out', '#zoom-in'])
    expect(await sizes(page.locator(i)), i).toEqual(['40 x 40']);
  expect(await sizes(page.locator('#direction, #auto-arrange, #zoom-level'))).toEqual([
    expect.stringMatching(/x 40$/),
    expect.stringMatching(/x 40$/),
    expect.stringMatching(/x 40$/),
  ]);
  const icons = page.locator('header button svg:visible, #toolbar svg, #history svg, #screen-modes svg, #controls svg');
  expect(await icons.evaluateAll(l => [...new Set(l.map(e => e.getBoundingClientRect().width))])).toEqual([20]);
  expect((await box(page.locator('#style-button'))).height).toBe(40);
  await expect(page.locator('#style-menu')).toBeHidden();
  await page.locator('#style-button').click();
  await expect(page.locator('#style-menu [role="menuitemradio"]')).toHaveCount(3);
  await expect(page.locator('#style-menu [aria-checked="true"]')).toHaveCount(1);
});

test('the floating groups have the same padding, corner and shadow; the ones at the bottom are aligned', async ({
  editor,
}) => {
  await editor.open(model('store'));
  const groups = ['#toolbar', '#history', '#legend', '#controls'].map(i => editor.page.locator(i)),
    looks = await Promise.all(groups.map(g => style(g, 'padding', 'borderRadius', 'boxShadow')));
  expect(looks[0].slice(0, 2)).toEqual(['4px', '12px']);
  for (const look of looks) expect(look).toEqual(looks[0]);
  const [, , l, c] = await Promise.all(groups.map(box));
  expect(l.height).toBe(48);
  expect(c.height).toBe(48);
  expect(l.y).toBe(c.y);
  // high contrast draws no shadow: the outline is what is left around each group
  await editor.page.emulateMedia({ forcedColors: 'active' });
  for (const g of groups) {
    const [line, color] = await style(g, 'outlineStyle', 'outlineColor');
    expect(line).toBe('solid');
    expect(color).not.toBe('rgba(0, 0, 0, 0)');
  }
});

test('the toolbar shows only icons, and each button keeps its name', async ({ editor }) => {
  await editor.open('');
  await editor.generic();
  const { page } = editor;
  expect((await box(page.locator('#toolbar'))).width).toBe(48);
  for (const name of ['Hand', 'Select', 'Connect', 'Person', 'Database', 'More types'])
    await expect(page.getByRole('toolbar').getByRole('button', { name, exact: true })).toBeVisible();
  const names = page.locator('#toolbar button span');
  await expect(names).toHaveCount(15);
  expect(await sizes(names)).toEqual(['1 x 1']);
});

test('undo and redo, one above the other, in a group of their own below the toolbar', async ({ editor }) => {
  await editor.open('');
  const { page } = editor,
    [bar, group, undo, redo] = await Promise.all(['#toolbar', '#history', '#undo', '#redo'].map(i => box(page.locator(i))));
  expect(group).toMatchObject({ x: bar.x, width: bar.width, height: 88, y: bar.y + bar.height + 8 });
  expect(redo).toMatchObject({ x: undo.x, y: undo.y + undo.height });
  await expect(page.locator('#controls #undo, #controls #redo')).toHaveCount(0);
  await expect(editor.button('Undo')).toHaveAttribute('title', 'Undo (Ctrl+Z)');
  await expect(editor.button('Redo')).toBeDisabled();
  await editor.button('Person').click();
  await editor.button('Undo').click();
  expect(await editor.text()).toBe('');
  await expect(editor.button('Redo')).toBeEnabled();
});

test('screen modes live in the header and the split keeps the initial code width', async ({ editor }) => {
  await editor.page.setViewportSize({ width: 1440, height: 900 });
  await editor.open('');
  const { page } = editor,
    button = page.locator('#screen-both'),
    main = await box(page.locator('main'));
  expect(await page.locator('#code-toggle').count()).toBe(0);
  expect((await box(page.locator('#code-head'))).height).toBe(48);
  await expect(button).toHaveAttribute('aria-pressed', 'true');
  expect((await box(page.locator('#code-panel'))).width).toBeCloseTo(Math.min(main.width * 0.4, 800), 0);
  await page.locator('#screen-diagram').click();
  await expect(page.locator('#code-panel')).toBeHidden();
  await button.click();
  await expect(page.locator('#code-panel')).toBeVisible();
  expect((await box(page.locator('#code-panel'))).width).toBeCloseTo(Math.min(main.width * 0.4, 800), 0);
});

test('in the lists, the search field is 40 tall, items of one line 40 and of two lines 48, with icons of 20', async ({
  editor,
}) => {
  await editor.open(model('store'));
  const { page } = editor,
    icons = l => l.locator('svg').evaluateAll(s => [...new Set(s.map(e => e.getBoundingClientRect().width))]);
  await editor.button('More types').click();
  expect((await box(page.locator('#types-search'))).height).toBe(40);
  expect((await box(page.locator('#types-list button').first())).height).toBe(40);
  expect(await icons(page.locator('#types-list'))).toEqual([20]);
  await page.keyboard.press('Escape');
  await page.keyboard.press('Control+k');
  expect((await box(page.locator('#search-input'))).height).toBe(40);
  expect((await box(page.locator('#search-list button').first())).height).toBe(48);
  expect(await icons(page.locator('#search-list'))).toEqual([20]);
  await page.keyboard.press('Escape');
  // one connected box with a label, which makes two lines, and one without
  await editor.write('a = system "A"\nb = system "B"\nc = system "C"\na -> b "Calls"\na -> c\n');
  await editor.box('A').focus();
  await page.keyboard.press('g');
  const items = page.locator('#linked button');
  await expect(items).toHaveCount(2);
  expect((await box(items.nth(0))).height).toBe(48);
  expect((await box(items.nth(1))).height).toBe(40);
  expect(await icons(page.locator('#linked'))).toEqual([20]);
});
