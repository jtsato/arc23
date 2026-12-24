// The list of recent drawings and the drawing of each tab.
import { test, expect, model, TOOL, Editor } from '../helpers.js';
import { readFileSync } from 'node:fs';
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
  await editor.menu('Start a new one');
  await editor.write('title "Second"\na = web "A"\n');
  await editor.menu('Start a new one');
  await editor.write('title "Third"\n');
  expect(await list(editor)).toEqual([
    ['Third', true],
    ['Second', false],
    ['Cycle', false],
  ]);
  await editor.menu(/^Cycle/);
  expect(await editor.text()).toBe(model('cycle'));
  expect(await list(editor)).toEqual([
    ['Cycle', true],
    ['Third', false],
    ['Second', false],
  ]);
  await editor.menu(/^Second/);
  expect(await editor.text()).toBe('title "Second"\na = web "A"\n');
  await expect(editor.button('Undo')).toBeDisabled();
  // an example that nobody changed does not stay in the list
  await editor.menu('E-commerce example');
  await editor.menu(/^Cycle/);
  expect((await list(editor)).map(x => x[0])).toEqual(['Cycle', 'Second', 'Third']);
});

test('the Menu has the two examples, and one that nobody changed does not stay in the list', async ({ editor }) => {
  await editor.open('title "Mine"\n');
  for (const [item, title] of [
    ['Digital bank example', 'Digital Bank'],
    ['E-commerce example', 'E-commerce Platform'],
  ]) {
    await editor.menu(item);
    await expect(editor.page.getByRole('heading', { level: 1 })).toHaveText(title);
    expect((await list(editor)).map(x => x[0])).toEqual([title, 'Mine']);
  }
});

test('a new tab opens the last one, and each tab keeps its own after a reload', async ({ editor }) => {
  await editor.open('title "One"\n');
  const b = await openTab(editor);
  expect(await b.text()).toBe('title "One"\n');
  await b.menu('Start a new one');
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
    await editor.menu('Start a new one');
    await editor.write(`title "D${i}"\n`);
  }
  expect((await list(editor)).length).toBe(10);
  const d = editor.page.getByRole('dialog');
  await editor.menu('Start a new one');
  await expect(d).toContainText('“D1” will be removed');
  await d.getByRole('button', { name: 'Cancel' }).click();
  expect((await list(editor)).at(-1)[0]).toBe('D1');
  expect(await editor.text()).toBe('title "D10"\n');
  await editor.menu('Start a new one');
  await d.getByRole('button', { name: 'Remove and continue' }).click();
  const l = (await list(editor)).map(x => x[0]);
  expect(l.length).toBe(10);
  expect(l).not.toContain('D1');
});

test('whoever comes from version 26 finds the drawing they had', async ({ page }) => {
  await page.addInitScript(() => {
    if (!localStorage.getItem('desenhos-v1')) localStorage.setItem('modelo-v1', 'title "Old"\n');
  });
  await page.goto(PAGE);
  const e = new Editor(page);
  expect(await e.text()).toBe('title "Old"\n');
  expect(await list(e)).toEqual([['Old', true]]);
});

test('the title of the drawing never becomes code of the page', async ({ editor }) => {
  await editor.open('title "<img src=x onerror=document.title=1>"\n');
  await editor.button('Menu').click();
  await expect(editor.page.locator('#recent img')).toHaveCount(0);
  expect(await editor.page.title()).toBe('Arc23');
});

// the examples of versions 27, 28 and 31
for (const [version, old] of [
  [27, readFileSync(new URL('./old-example.arc', import.meta.url), 'utf8')],
  [28, model('store')],
  [31, readFileSync(new URL('./old-example-31.arc', import.meta.url), 'utf8')],
  ['31, the digital bank,', readFileSync(new URL('./old-bank-31.arc', import.meta.url), 'utf8')],
])
  test(`the example of version ${version} that nobody changed gives way to the current one`, async ({ page }) => {
    await page.addInitScript(t => {
      if (localStorage.getItem('desenhos-v1')) return;
      const mine = { i: 'b', t: 'title "Mine"\n', n: 'architecture.arc', q: 1 };
      localStorage.setItem('desenhos-v1', JSON.stringify([{ i: 'a', t, n: 'architecture.arc', q: 2 }, mine]));
    }, old);
    await page.goto(PAGE);
    const e = new Editor(page);
    expect(await e.text()).toBe('title "Mine"\n');
    expect((await list(e)).map(x => x[0])).toEqual(['Mine']);
  });
