// The Menu: its submenus with the mouse, with the keyboard and on a small screen.
import { test, expect, model, Editor } from '../helpers.js';

const S = 'a = web "A"\nb = service "B"\na -> b "Calls"\n';
const menu = (e, name) => e.page.getByRole('menu', { name, exact: true }),
  press = (e, ...keys) => keys.reduce((p, k) => p.then(() => e.page.keyboard.press(k)), Promise.resolve());
// what shows in a menu, in order
const shown = m =>
  m.evaluate(m =>
    [...m.querySelectorAll('[role^="menuitem"], hr')]
      .filter(b => b.offsetParent)
      .map(b => (b.tagName === 'HR' ? '---' : b.textContent)),
  );

test('the items, in order, and nothing else', async ({ editor }) => {
  await editor.open(S);
  await editor.button('Menu').click();
  const items = await shown(menu(editor, 'Menu'));
  expect(items.pop()).toMatch(/^Arc23, version \d/);
  expect(items).toEqual([
    'New',
    'Open file… (Ctrl+O)',
    'Open recent',
    'Examples',
    '---',
    'Save model (Ctrl+S)',
    'Export',
    '---',
    'Preferences',
    '---',
  ]);
  await editor.menuItem('Examples').click();
  expect(await shown(menu(editor, 'Examples'))).toEqual(['E-commerce', 'Digital bank']);
  await editor.menuItem('Export').click();
  await expect(menu(editor, 'Examples')).toBeHidden();
  expect(await shown(menu(editor, 'Export'))).toEqual([
    'PNG image',
    'Copy to Excalidraw',
    'Copy to draw.io',
    'Copy model code',
  ]);
  await editor.menuItem('Copy model code').click();
  await expect(menu(editor, 'Menu')).toBeHidden();
  expect((await editor.page.evaluate(() => navigator.clipboard.readText())).replace(/\r\n/g, '\n')).toBe(S);
});

test('the option of the Preferences is a checkbox: it changes with the keyboard, and the Menu stays open', async ({
  editor,
}) => {
  await editor.open(S);
  await editor.button('Menu').focus();
  await press(editor, 'ArrowUp', 'ArrowUp', 'ArrowRight');
  const option = menu(editor, 'Preferences').getByRole('menuitemcheckbox', { name: 'Animate arrows' });
  await expect(option).toBeFocused();
  await expect(option).toHaveAttribute('aria-checked', 'false');
  await press(editor, 'Enter');
  await expect(option).toHaveAttribute('aria-checked', 'true');
  await press(editor, 'Space');
  await expect(option).toHaveAttribute('aria-checked', 'false');
  await expect(option).toBeFocused();
});

test('converting the old keywords only shows up when there are some', async ({ editor }) => {
  await editor.open('a = pessoa "Ana"\n');
  await editor.menu('Convert keywords to English');
  expect(await editor.text()).toBe('a = person "Ana"\n');
  await editor.button('Menu').click();
  await expect(editor.menuItem('Convert keywords to English')).toBeHidden();
});

test('with no other drawing, Open recent is disabled', async ({ editor }) => {
  await editor.open(S);
  await editor.button('Menu').click();
  await expect(editor.menuItem('Open recent')).toBeDisabled();
  await editor.page.keyboard.press('Escape');
  await editor.menu('New');
  await editor.button('Menu').click();
  await expect(editor.menuItem('Open recent')).toBeEnabled();
  await editor.menuItem('Open recent').click();
  await expect(menu(editor, 'Open recent').getByRole('menuitem')).toHaveText([/^New system|^My system/, /^Untitled/]);
});

test('the search is a button of the top bar, and Ctrl+K still opens it', async ({ editor }) => {
  await editor.open(S);
  const search = editor.page.getByRole('dialog', { name: 'Find a box' });
  await editor.page.getByRole('banner').getByRole('button', { name: 'Find a box' }).click();
  await expect(search).toBeVisible();
  await editor.page.keyboard.press('Escape');
  await expect(search).toBeHidden();
  await editor.page.keyboard.press('Control+k');
  await expect(search).toBeVisible();
});

test('mouse: stopping over an item opens its submenu beside it, and another item closes it', async ({ editor }) => {
  await editor.open(S);
  await editor.button('Menu').click();
  await editor.menuItem('Export').hover();
  await expect(menu(editor, 'Export')).toBeVisible();
  await expect(editor.menuItem('Export')).toHaveAttribute('aria-expanded', 'true');
  const [m, s] = await Promise.all(['Menu', 'Export'].map(n => menu(editor, n).boundingBox()));
  expect(s.x).toBeGreaterThan(m.x + m.width - 10);
  await expect(editor.menuItem('Back')).toHaveCount(0);
  // the pointer goes into the submenu, which stays open
  await editor.menuItem('Copy to Excalidraw').hover();
  await editor.page.waitForTimeout(250);
  await expect(menu(editor, 'Export')).toBeVisible();
  await editor.menuItem('New').hover();
  await expect(menu(editor, 'Export')).toBeHidden();
  await expect(editor.menuItem('Export')).toHaveAttribute('aria-expanded', 'false');
  await expect(menu(editor, 'Menu')).toBeVisible();
  // a click outside closes everything
  await editor.menuItem('Examples').click();
  await editor.page.mouse.click(900, 600);
  await expect(menu(editor, 'Menu')).toBeHidden();
  await expect(menu(editor, 'Examples')).toBeHidden();
});

test('the submenus fit in a low window', async ({ editor }) => {
  await editor.page.setViewportSize({ width: 900, height: 360 });
  await editor.open(S);
  for (const name of ['Examples', 'Export']) {
    await editor.menu(name);
    const b = await menu(editor, name).boundingBox();
    expect(b.y + b.height, name).toBeLessThanOrEqual(360);
    await press(editor, 'Escape', 'Escape');
  }
});

test('keyboard: arrows, Enter and Esc, one level at a time', async ({ editor }) => {
  await editor.open(S);
  await editor.menu('New');
  const button = editor.button('Menu');
  await button.focus();
  await press(editor, 'Enter');
  await expect(editor.menuItem('New')).toBeFocused();
  await press(editor, 'ArrowDown', 'ArrowDown');
  await expect(editor.menuItem('Open recent')).toBeFocused();
  await press(editor, 'ArrowDown', 'ArrowRight');
  await expect(editor.menuItem('E-commerce')).toBeFocused();
  await press(editor, 'ArrowUp');
  await expect(editor.menuItem('Digital bank')).toBeFocused();
  await press(editor, 'ArrowLeft');
  await expect(editor.menuItem('Examples')).toBeFocused();
  await expect(menu(editor, 'Examples')).toBeHidden();
  await press(editor, 'Space');
  await expect(editor.menuItem('E-commerce')).toBeFocused();
  await press(editor, 'Escape');
  await expect(editor.menuItem('Examples')).toBeFocused();
  await expect(menu(editor, 'Menu')).toBeVisible();
  await press(editor, 'Escape');
  await expect(menu(editor, 'Menu')).toBeHidden();
  await expect(button).toBeFocused();
  await expect(button).toHaveAttribute('aria-expanded', 'false');
  // the arrows also open it, and go around the ends
  await press(editor, 'ArrowDown', 'ArrowUp');
  await expect(editor.menuItem(/^Arc23, version/)).toBeFocused();
  await press(editor, 'Home', 'End', 'ArrowDown', 'ArrowDown', 'ArrowDown', 'ArrowDown', 'Enter', 'ArrowDown', 'Enter');
  await expect(editor.page.getByRole('heading', { level: 1 })).toHaveText('Digital Bank');
  await expect(menu(editor, 'Menu')).toBeHidden();
});

test('keyboard: a disabled item is skipped, and Tab closes the Menu and goes on', async ({ editor }) => {
  await editor.open(S);
  await editor.button('Menu').focus();
  await press(editor, 'Enter', 'ArrowDown', 'ArrowDown');
  await expect(editor.menuItem('Examples')).toBeFocused();
  await press(editor, 'Enter', 'Tab');
  await expect(menu(editor, 'Menu')).toBeHidden();
  await expect(editor.button('Arc23: go to the Overview')).toBeFocused();
});

for (const [name, options] of [
  ['narrow', { viewport: { width: 390, height: 780 } }],
  ['touch', { viewport: { width: 1100, height: 780 }, hasTouch: true, isMobile: true }],
])
  test(`${name} screen: the submenu opens in the place of the Menu, with a button to go back`, async ({ browser }) => {
    const c = await browser.newContext({ ...options, reducedMotion: 'reduce' }),
      e = new Editor(await c.newPage()),
      go = l => (options.hasTouch ? l.tap() : l.click());
    await e.open(model('store'));
    await go(e.button('Menu'));
    const at = await menu(e, 'Menu').boundingBox();
    await go(e.menuItem('Export'));
    await expect(menu(e, 'Menu')).toBeHidden();
    const b = await menu(e, 'Export').boundingBox();
    expect([b.x, b.y]).toEqual([at.x, at.y]);
    expect(b.x + b.width).toBeLessThanOrEqual(options.viewport.width);
    await go(e.menuItem('Back'));
    await expect(menu(e, 'Menu')).toBeVisible();
    await expect(menu(e, 'Export')).toBeHidden();
    await go(e.menuItem('Examples'));
    await go(e.menuItem('E-commerce'));
    await expect(e.page.getByRole('heading', { level: 1 })).toHaveText('E-commerce Platform');
    await expect(menu(e, 'Menu')).toBeHidden();
    // no sideways scrolling, with the new button in the bar
    expect(await e.page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
    await c.close();
  });
