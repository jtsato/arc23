// The list of recent drawings and the drawing of each tab.
import { test, expect, model, TOOL, Editor } from '../helpers.js';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const PAGE = pathToFileURL(path.join(TOOL, 'editor.html')).href,
  list = async e => {
    await e.button('Menu').click();
    const l = await e.page
      .locator('#recent button')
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
  'the Menu has the two examples, and one that nobody changed does not stay in the list',
  { tag: '@browsers' },
  async ({ editor }) => {
    await editor.open('title "Mine"\n');
    for (const [item, title] of [
      ['Digital bank', 'Digital Bank'],
      ['E-commerce', 'E-commerce Platform'],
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

test('the title of the drawing never becomes code of the page', async ({ editor }) => {
  await editor.open('title "<img src=x onerror=document.title=1>"\n');
  await editor.button('Menu').click();
  await expect(editor.page.locator('#recent img')).toHaveCount(0);
  expect(await editor.page.title()).toBe('Arc23');
});
