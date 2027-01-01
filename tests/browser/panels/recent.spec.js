// The list of recent drawings and the drawing of each tab.
import { test, expect, model, TOOL, Editor } from '../../helpers.js';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const PAGE = pathToFileURL(path.join(TOOL, 'editor.html')).href,
  list = async e => {
    await e.button('Menu').click();
    const l = await e.page
      .locator('#recent [data-recent]')
      .evaluateAll(l => l.map(b => [b.querySelector('span').textContent, b.getAttribute('aria-current') === 'true']));
    await e.page.keyboard.press('Escape');
    return l;
  };
const openTab = async e => {
  const page = await e.page.context().newPage();
  await page.goto(PAGE);
  return new Editor(page);
};

test('new, example and switching: nothing is lost, and the open one stays on top', async ({ editor }) => {
  await editor.open(model('cycle'));
  await editor.menu('New');
  await editor.write('title "Second"\na = web "A"\n');
  await editor.menu('New');
  await editor.write('title "Third"\n');
  expect(await list(editor)).toEqual([
    ['Third', true],
    ['Second', false],
    ['Cycle', false],
  ]);
  await editor.menu('Open recent', /^Cycle/);
  expect(await editor.text()).toBe(model('cycle'));
  expect(await list(editor)).toEqual([
    ['Cycle', true],
    ['Third', false],
    ['Second', false],
  ]);
  await editor.menu('Open recent', /^Second/);
  expect(await editor.text()).toBe('title "Second"\na = web "A"\n');
  await expect(editor.button('Undo')).toBeDisabled();
  // an example that nobody changed does not stay in the list
  await editor.menu('Examples', 'E-commerce');
  await editor.menu('Open recent', /^Cycle/);
  expect((await list(editor)).map(x => x[0])).toEqual(['Cycle', 'Second', 'Third']);
});

test(
  'the Menu has the four examples, and one that nobody changed does not stay in the list',
  { tag: '@browsers' },
  async ({ editor }) => {
    await editor.open('title "Mine"\n');
    for (const [item, title] of [
      ['Digital bank', 'Digital Bank'],
      ['E-commerce', 'E-commerce Platform'],
      ['Always-on agent', 'Always-on agent'],
      ['Internet Banking', 'Internet Banking System'],
    ]) {
      await editor.menu('Examples', item);
      await expect(editor.page.getByRole('heading', { level: 1 })).toHaveText(title);
      expect((await list(editor)).map(x => x[0])).toEqual([title, 'Mine']);
    }
  },
);

test('a new tab opens the last one, and each tab keeps its own after a reload', async ({ editor }) => {
  await editor.open('title "One"\n');
  const b = await openTab(editor);
  expect(await b.text()).toBe('title "One"\n');
  await b.menu('New');
  await b.write('title "Two"\n');
  await editor.write('title "One"\na = web "A"\n');
  await b.write('title "Two"\nb = web "B"\n');
  await editor.page.reload();
  await b.page.reload();
  expect(await editor.text()).toBe('title "One"\na = web "A"\n');
  expect(await b.text()).toBe('title "Two"\nb = web "B"\n');
  const c = await openTab(editor);
  expect(await c.text()).toBe('title "Two"\nb = web "B"\n');
});

test('the same drawing in two tabs: opening the menu in the old one does not undo what the other changed', async ({
  editor,
}) => {
  await editor.open('title "One"\n');
  const b = await openTab(editor);
  await b.write('title "One"\nz = web "Z"\n');
  await list(editor);
  await editor.page.reload();
  expect(await editor.text()).toBe('title "One"\nz = web "Z"\n');
});

test('the list keeps ten; the eleventh asks before removing the oldest', async ({ editor }) => {
  await editor.open('title "D1"\n');
  for (let i = 2; i <= 10; i++) {
    await editor.menu('New');
    await editor.write(`title "D${i}"\n`);
  }
  expect((await list(editor)).length).toBe(10);
  const d = editor.page.getByRole('dialog');
  await editor.menu('New');
  await expect(d).toContainText('“D1” will be removed');
  await d.getByRole('button', { name: 'Cancel' }).click();
  expect((await list(editor)).at(-1)[0]).toBe('D1');
  expect(await editor.text()).toBe('title "D10"\n');
  await editor.menu('New');
  await d.getByRole('button', { name: 'Remove and continue' }).click();
  const l = (await list(editor)).map(x => x[0]);
  expect(l.length).toBe(10);
  expect(l).not.toContain('D1');
});

test('recent drawings can be deleted after confirmation, keeping the menu open and focus in the list', async ({ editor }) => {
  await editor.open('title "One"\n');
  await editor.menu('New');
  await editor.write('title "Two"\n');
  await editor.menu('New');
  await editor.write('title "Three"\na = web "A"\n');
  await editor.hideCode();
  await editor.useSelect();
  await editor.box('A').click();
  await editor.page.setViewportSize({ width: 390, height: 844 });

  await editor.menu('Open recent');
  const recent = editor.page.locator('#recent'),
    current = recent.locator('[data-recent]').filter({ hasText: 'Three' }),
    rowTwo = recent.locator('[data-recent]').filter({ hasText: 'Two' }),
    remove = editor.page.getByRole('menuitem', { name: 'Delete Two' }),
    dialog = editor.page.getByRole('dialog');
  await expect(current).toHaveAttribute('aria-current', 'true');
  await expect(editor.page.getByRole('menuitem', { name: 'Delete Three' })).toHaveCount(0);
  await current.focus();
  await editor.page.keyboard.press('Delete');
  await expect(dialog).toBeHidden();
  await editor.page.keyboard.press('Backspace');
  await editor.page.getByRole('menuitem', { name: 'Back' }).focus();
  await editor.page.keyboard.press('Delete');
  expect(await editor.text()).toBe('title "Three"\na = web "A"\n');
  await editor.page.getByRole('menuitem', { name: 'Delete Two' }).focus();
  await editor.page.keyboard.press('Delete');
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: 'Cancel' }).click();
  await expect(editor.page.getByRole('menuitem', { name: 'Delete Two' })).toBeFocused();
  expect(await editor.text()).toBe('title "Three"\na = web "A"\n');
  await rowTwo.focus();
  await editor.page.keyboard.press('Delete');
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText('cannot be undone');
  await dialog.getByRole('button', { name: 'Cancel' }).click();
  await expect(editor.page.locator('#menu')).toBeVisible();
  await expect(rowTwo).toBeFocused();
  expect(await editor.text()).toBe('title "Three"\na = web "A"\n');
  await editor.page.keyboard.press('Delete');
  await dialog.getByRole('button', { name: 'Delete drawing' }).click();
  await expect(editor.page.locator('#menu')).toBeVisible();
  await expect(recent).toBeVisible();
  await expect(rowTwo).toHaveCount(0);
  await expect(recent.locator('[data-recent]').filter({ hasText: 'One' })).toBeFocused();
  expect(await editor.text()).toBe('title "Three"\na = web "A"\n');
  await expect(current).toHaveCount(1);
  await expect(editor.page.getByRole('menuitem', { name: 'Delete Three' })).toHaveCount(0);
  const deleteOne = editor.page.getByRole('menuitem', { name: 'Delete One' });
  await deleteOne.focus();
  await editor.page.keyboard.press('Enter');
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: 'Cancel' }).click();
  await expect(deleteOne).toBeFocused();
  await deleteOne.click();
  await dialog.getByRole('button', { name: 'Delete drawing' }).click();
  await expect(editor.page.locator('#menu')).toBeVisible();
  await expect(recent).toBeVisible();
  await expect(current).toBeFocused();
  await expect(editor.page.locator('#menu-recent')).toBeDisabled();
  await editor.page.keyboard.press('Escape');
  await expect(recent).toBeHidden();
  await expect(editor.page.getByRole('menuitem', { name: 'New' })).toBeFocused();
  await editor.page.keyboard.press('Escape');
  await expect(editor.page.locator('#menu')).toBeHidden();
  await expect(editor.button('Menu')).toBeFocused();
});

test('recent row opens its drawing, and touch users can reach delete controls', async ({ editor }) => {
  await editor.open('title "One"\n');
  await editor.menu('New');
  await editor.write('title "Two"\n');
  await editor.menu('Open recent');
  await editor.page.getByRole('menuitem', { name: /^One/ }).click();
  expect(await editor.text()).toBe('title "One"\n');

  await editor.hideCode();
  await editor.page.setViewportSize({ width: 390, height: 844 });
  await editor.menu('Open recent');
  await expect(editor.page.getByRole('menuitem', { name: 'Delete Two' })).toBeVisible();
});

test('deleting after another tab changes recents preserves its latest storage and order', async ({ editor }) => {
  await editor.open('title "One"\n');
  await editor.menu('New');
  await editor.write('title "Two"\n');
  await editor.menu('New');
  await editor.write('title "Three"\n');
  const other = await openTab(editor);
  await other.menu('Open recent', /^One/);
  await editor.menu('Open recent');
  await editor.page.getByRole('menuitem', { name: 'Delete One' }).click();
  const dialog = editor.page.getByRole('dialog');
  await expect(dialog).toBeVisible();

  await other.menu('New');
  await other.write('title "Four"\n');
  const latestBeforeConfirm = await editor.page.evaluate(() =>
    JSON.parse(localStorage.getItem('desenhos-v1')).map(d => d.t.match(/title "([^"]+)"/)?.[1]),
  );
  expect(latestBeforeConfirm).toEqual(['Four', 'One', 'Three', 'Two']);
  await dialog.getByRole('button', { name: 'Delete drawing' }).click();

  const recent = editor.page.locator('#recent');
  await expect(recent.locator('[data-recent]').filter({ hasText: 'One' })).toHaveCount(0);
  await expect
    .poll(() =>
      editor.page.evaluate(() =>
        JSON.parse(localStorage.getItem('desenhos-v1')).map(d => d.t.match(/title "([^"]+)"/)?.[1]),
      ),
    )
    .toEqual(['Four', 'Three', 'Two']);
  await expect(recent.locator('[data-recent]').nth(0)).toContainText('Three');
  await expect(recent.locator('[data-recent]').nth(1)).toContainText('Four');
  await expect(recent.locator('[data-recent]').nth(2)).toContainText('Two');
  await expect(recent.locator('[data-recent]').filter({ hasText: 'Two' })).toBeFocused();
  await other.page.close();
});

test('ArrowLeft from the current drawing after deleting the last other closes to an enabled item', async ({ editor }) => {
  await editor.open('title "One"\n');
  await editor.menu('New');
  await editor.write('title "Two"\n');
  await editor.menu('Open recent');
  await editor.page.getByRole('menuitem', { name: 'Delete One' }).click();
  await editor.page.getByRole('dialog').getByRole('button', { name: 'Delete drawing' }).click();
  const recent = editor.page.locator('#recent');
  await expect(recent.locator('[data-recent][aria-current="true"]')).toBeFocused();
  await expect(recent.locator('[data-recent][aria-current="true"]')).toContainText('Two');
  await expect(editor.page.locator('#menu-recent')).toBeDisabled();
  await editor.page.keyboard.press('ArrowLeft');
  await expect(recent).toBeHidden();
  await expect(editor.page.getByRole('menuitem', { name: 'New' })).toBeFocused();
  await editor.page.keyboard.press('Escape');
  await expect(editor.page.locator('#menu')).toBeHidden();
});

test('delete focuses the next displayed drawing after another tab reorders recents', async ({ editor }) => {
  await editor.open('title "One"\n');
  await editor.menu('New');
  await editor.write('title "Two"\n');
  await editor.menu('New');
  await editor.write('title "Three"\n');
  const other = await openTab(editor);
  await other.menu('Open recent', /^One/);
  await editor.menu('Open recent');
  const recent = editor.page.locator('#recent'),
    one = recent.locator('[data-recent]').filter({ hasText: 'One' });
  await expect(recent.locator('[data-recent]').nth(0)).toContainText('Three');
  await expect(recent.locator('[data-recent]').nth(1)).toContainText('One');
  await expect(recent.locator('[data-recent]').nth(2)).toContainText('Two');
  await editor.page.getByRole('menuitem', { name: 'Delete One' }).click();
  await editor.page.getByRole('dialog').getByRole('button', { name: 'Delete drawing' }).click();
  await expect(one).toHaveCount(0);
  await expect(recent.locator('[data-recent]').filter({ hasText: 'Two' })).toBeFocused();
  await other.page.close();
});

test.describe('touch recent drawing delete', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  test('tap trash asks for confirmation and deletes the drawing', async ({ editor }) => {
    await editor.open('title "One"\n');
    await editor.menu('New');
    await editor.write('title "Two"\n');
    await editor.menu('Open recent');
    const trash = editor.page.getByRole('menuitem', { name: 'Delete One' });
    await trash.tap();
    const dialog = editor.page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await dialog.getByRole('button', { name: 'Delete drawing' }).tap();
    await expect(editor.page.locator('#recent [data-recent]').filter({ hasText: 'One' })).toHaveCount(0);
    expect(await editor.text()).toBe('title "Two"\n');
  });
});

test('the title of the drawing never becomes code of the page', async ({ editor }) => {
  await editor.open('title "<img src=x onerror=document.title=1>"\n');
  await editor.button('Menu').click();
  await expect(editor.page.locator('#recent img')).toHaveCount(0);
  expect(await editor.page.title()).toBe('Arc23: C4 model and architecture diagram editor');
});
