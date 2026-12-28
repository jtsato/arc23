// Opening makes the drawing once, and it is already the right one, however the page opens. To draw it again at once
// showed nothing new and only made the page open later.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { test, expect, TOOL } from '../../helpers.js';

const PAGE = pathToFileURL(path.join(TOOL, 'editor.html')).href,
  MODEL = `title "A small shop"

client = person "Client"
shop = system "Shop" {
  site = web "Site"
  orders = service "Orders"
  site -> orders "sends"
}
client -> shop.site "buys"
`,
  SCREENS = { computer: { width: 1350, height: 940 }, phone: { width: 412, height: 823 } };

// Counts how many times the drawing is made: each one puts a new layer of outlines in it. Before the page has anything,
// so that the first one counts too
const countDrawings = page =>
  page.addInitScript(() => {
    window.drawings_ = 0;
    new MutationObserver(changes => {
      for (const { target, addedNodes } of changes)
        if (target.id === 'drawing') window.drawings_ += [...addedNodes].filter(n => n.id === 'overlay').length;
    }).observe(document, { childList: true, subtree: true });
  });
const save = (page, values) =>
  page.addInitScript(values => {
    for (const [key, value] of Object.entries(values)) localStorage.setItem(key, value);
  }, values);

const view = editor => editor.drawing.getAttribute('viewBox');

// opens the page, and gives it the time that the observers of size take
const opens = async (editor, hash = '') => {
  await editor.page.goto(PAGE + hash);
  await editor.painted();
  await editor.painted();
};
const drawnOnce = async editor => expect(await editor.page.evaluate(() => window.drawings_), 'times the drawing was made').toBe(1);

// the drawing is where Fit to screen puts it, and the zoom says its size
const isFitted = async editor => {
  const before = (await view(editor)).split(' ').map(Number);
  expect(await editor.page.locator('#zoom-level').textContent()).toBe(
    Math.round(((await editor.drawing.evaluate(e => e.clientWidth)) / before[2]) * 100) + '%',
  );
  await editor.page.keyboard.press('Shift+1');
  await editor.painted();
  const after = (await view(editor)).split(' ').map(Number);
  before.forEach((v, i) => expect(Math.abs(v - after[i]), 'where Fit to screen puts it').toBeLessThan(0.01));
};

for (const [screen, viewport] of Object.entries(SCREENS))
  test.describe(screen, () => {
    test.use({ viewport });
    test.beforeEach(({ page }) => countDrawings(page));

    for (const style of ['sketch', 'c4', 'c4-classic'])
      test(`the first visit makes the drawing once, in ${style}`, { tag: '@browsers' }, async ({ editor }) => {
        await save(editor.page, { 'estilo-v1': style });
        await opens(editor);
        await drawnOnce(editor);
        await isFitted(editor);
      });

    test('the last drawing used, in a new tab, is made once', async ({ editor }) => {
      await save(editor.page, { 'desenhos-v1': JSON.stringify([{ i: 'one', t: MODEL, n: 'shop.arc', q: 1 }]) });
      await opens(editor);
      await drawnOnce(editor);
      expect(await editor.titles()).toEqual(['Client', 'Shop']);
      await isFitted(editor);
    });

    test('an address that points to a level opens it, made once', async ({ editor }) => {
      await save(editor.page, { 'desenhos-v1': JSON.stringify([{ i: 'one', t: MODEL, n: 'shop.arc', q: 1 }]) });
      await opens(editor, '#n-shop');
      await drawnOnce(editor);
      expect(await editor.level()).toBe('Overview > Shop');
      expect(await editor.titles()).toEqual(['Client', 'Orders', 'Site']);
      await isFitted(editor);
    });

    test('a text with an error opens with the first drawing, made once, and then says the error', async ({ editor }) => {
      await save(editor.page, { 'desenhos-v1': JSON.stringify([{ i: 'one', t: 'shop = system "Shop"\nshop -> nobody "asks"', n: 'shop.arc', q: 1 }]) });
      await opens(editor);
      await drawnOnce(editor);
      await expect(editor.drawing.locator('.n').first()).toBeVisible();
      await expect(editor.status).toHaveClass('error');
      await expect(editor.status).toContainText('line 2', { ignoreCase: true });
    });

    test('the drawing that opens hidden, in code only, is right when it shows', async ({ editor, context }) => {
      await save(editor.page, { 'screen-mode-v1': 'both' });
      await opens(editor);
      const seen = await view(editor),
        other = await context.newPage();
      await save(other, { 'screen-mode-v1': 'code' });
      await countDrawings(other);
      await other.goto(PAGE);
      await expect(other.locator('#drawing')).toBeHidden();
      expect(await other.evaluate(() => window.drawings_), 'times the hidden drawing was made').toBe(1);
      await other.locator('#screen-both').click();
      await expect(other.locator('#drawing .n').first()).toBeVisible();
      await expect(other.locator('#drawing')).toHaveAttribute('viewBox', seen);
    });

    test('the drawing follows the window and the screen mode after the opening', async ({ editor }) => {
      await opens(editor);
      for (const change of [
        () => editor.page.setViewportSize({ width: viewport.width - 60, height: viewport.height - 150 }),
        () => editor.page.locator('#screen-both').click(),
        () => editor.page.locator('#screen-diagram').click(),
        () => editor.page.setViewportSize(viewport),
      ]) {
        await change();
        // a change of the window is told to the page a moment later
        const same = () =>
          editor.drawing.evaluate(e => {
            const [, , w, h] = e.getAttribute('viewBox').split(' ').map(Number);
            return Math.abs(w / h - e.clientWidth / e.clientHeight) < 0.01;
          });
        await expect.poll(same).toBe(true);
        await editor.painted();
        await isFitted(editor);
      }
    });
  });

test('the font of Sketch that loads after the first drawing changes nothing of it but the letters', async ({ editor, context }) => {
  await save(editor.page, { 'estilo-v1': 'sketch' });
  await countDrawings(editor.page);
  // the same font, from an address that answers only when the test says
  const FONT = 'https://font.example/sketch.woff';
  let answer,
    font;
  const wait = new Promise(done => (answer = done));
  await editor.page.route('**/assets/font.js', async route => {
    const text = fs.readFileSync(path.join(TOOL, 'src/assets/font.js'), 'utf8');
    font = Buffer.from(text.match(/'(d09G[^']+)'/)[1], 'base64');
    await route.fulfill({ contentType: 'text/javascript', body: text.replace(/data:font\/woff;base64," \+ FONT_BASE64 \+ "/, FONT) });
  });
  await editor.page.route(FONT, async route => {
    await wait;
    await route.fulfill({ contentType: 'font/woff', headers: { 'access-control-allow-origin': '*' }, body: font });
  });
  await editor.page.goto(PAGE, { waitUntil: 'commit' });
  await expect(editor.drawing.locator('.n').first()).toBeAttached();
  const loaded = () => editor.page.evaluate(() => [...document.fonts].some(f => f.family.includes('Comic Relief') && f.status === 'loaded'));
  expect(await loaded()).toBe(false);
  answer();
  await expect.poll(loaded).toBe(true);
  await editor.painted();
  await drawnOnce(editor);
  await isFitted(editor);
  const other = await context.newPage();
  await save(other, { 'estilo-v1': 'sketch' });
  await other.goto(PAGE);
  await other.evaluate(() => document.fonts.ready);
  const look = page => page.locator('#legend, #toolbar, #history, #controls').evaluateAll(l => l.map(e => Object.values(e.getBoundingClientRect().toJSON()).map(Math.round)));
  await expect(other.locator('#drawing')).toHaveAttribute('viewBox', await view(editor));
  expect(await look(editor.page)).toEqual(await look(other));
});
