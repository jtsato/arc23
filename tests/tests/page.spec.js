import { test, expect, model, newFolder, Editor } from '../helpers.js';
import fs from 'node:fs';
import path from 'node:path';

const writeFile = (name, t) => {
  const f = path.join(newFolder(), name);
  fs.writeFileSync(f, t);
  return f;
};
const openFile = async (editor, f) => {
  const waiting = editor.page.waitForEvent('filechooser');
  await editor.menu(/^Open file/);
  await (await waiting).setFiles(f);
};

test('opening a level and going back with the path, Esc and the browser', async ({ editor }) => {
  await editor.open(model('three-levels'));
  await editor.enter('Digital bank');
  await editor.enter('Accounts');
  expect(await editor.level()).toBe('Overview > Digital bank > Accounts');
  await editor.page.keyboard.press('Escape');
  await expect.poll(() => editor.level()).toBe('Overview > Digital bank');
  await editor.button('Overview').click();
  await expect.poll(() => editor.level()).toBe('Overview');
  await editor.page.goBack();
  await expect.poll(() => editor.level()).not.toBe('Overview');
});

test('changing the style does not change the code', async ({ editor }) => {
  const t = model('round-trip');
  await editor.open(t);
  await editor.button('C4 Model').click();
  await expect(editor.drawing).toContainText('[Software System]');
  await editor.button('Sketch').click();
  await expect(editor.drawing).not.toContainText('[Software System]');
  expect(await editor.text()).toBe(t);
});

test('zoom, fit and move the screen', async ({ editor }) => {
  await editor.open(model('store'));
  const zoom = editor.button('Zoom options'),
    v = () => editor.drawing.getAttribute('viewBox'),
    z0 = await zoom.innerText(),
    v0 = await v();
  await editor.button('Zoom in').click();
  expect(await zoom.innerText()).not.toBe(z0);
  await zoom.click();
  await editor.page.getByRole('menuitem', { name: /^Fit to screen/ }).click();
  expect(await zoom.innerText()).toBe(z0);
  const b = await editor.drawing.boundingBox();
  await editor.page.mouse.move(b.x + b.width - 40, b.y + 100);
  await editor.page.mouse.down();
  await editor.page.mouse.move(b.x + b.width - 140, b.y + 180, { steps: 4 });
  await editor.page.mouse.up();
  expect(await v()).not.toBe(v0);
});

test('downloading and opening again gives the same text, with the file name', async ({ editor }) => {
  const t = model('agent');
  await editor.open();
  await openFile(editor, writeFile('my-agent.arc', '\ufeff' + t.replace(/\n/g, '\r\n')));
  await expect(editor.toast).toContainText('Opened “my-agent.arc”');
  expect(await editor.text()).toBe(t);
  const waiting = editor.page.waitForEvent('download');
  await editor.page.keyboard.press('Control+s');
  const d = await waiting;
  expect(d.suggestedFilename()).toBe('my-agent.arc');
  expect(fs.readFileSync(await d.path(), 'utf8')).toBe(t);
});

test('opening a file does not delete the previous drawing: it stays in Recent', async ({ editor }) => {
  const t = model('cycle');
  await editor.open(t);
  await openFile(editor, writeFile('other.arc', 'a = web "A"\n'));
  await expect.poll(() => editor.text()).toBe('a = web "A"\n');
  await expect(editor.toast).toContainText('The previous one is in Menu, Open recent.');
  await expect(editor.button('Undo')).toBeDisabled();
  await editor.menu('Open recent', /^Cycle/);
  expect(await editor.text()).toBe(t);
});

test('opening accepts .arc and .txt, and no longer offers the old extension', async ({ editor }) => {
  await editor.open();
  await expect(editor.page.locator('#file')).toHaveAttribute('accept', '.arc,.txt,text/plain');
  await openFile(editor, writeFile('shop.arc.txt', 'a = web "A"\n'));
  await expect.poll(() => editor.text()).toBe('a = web "A"\n');
  const d = editor.page.waitForEvent('download');
  await editor.page.keyboard.press('Control+s');
  expect((await d).suggestedFilename()).toBe('shop.arc');
});

test('a file that is not text is refused', async ({ editor }) => {
  await editor.open(model('cycle'));
  await openFile(editor, writeFile('photo.arc', Buffer.from([0, 1, 2, 0])));
  await expect(editor.toast).toHaveText('Could not read “photo.arc” as a model.');
  expect(await editor.text()).toBe(model('cycle'));
});

test('the text and the style are kept after a reload', async ({ editor }) => {
  await editor.open(model('cycle'), { style: 'c4' });
  await editor.page.reload();
  expect(await editor.text()).toBe(model('cycle'));
  await expect(editor.button('C4 Model')).toHaveAttribute('aria-pressed', 'true');
});

test('an empty model breaks nothing', async ({ editor }) => {
  for (const t of ['', '\n\n', 'title "Only the title"\n', '// only a comment']) {
    await editor.open(t);
    await expect(editor.status).toHaveText('Pick a box from the toolbar to start.');
  }
  await editor.button('Zoom in').click();
  await editor.button('C4 Model').click();
  await editor.menu('Export', 'Copy to Excalidraw');
});

test('phone: fits the screen, and boxes can be added and edited', async ({ browser }) => {
  const page = await browser.newPage({
      viewport: { width: 390, height: 844 },
      hasTouch: true,
      isMobile: true,
      reducedMotion: 'reduce',
    }),
    editor = new Editor(page);
  await editor.open(model('cycle'));
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await editor.button('Select').tap();
  await editor.box('Database').tap({ position: { x: 8, y: 8 } });
  await editor.panel.getByLabel('Title').fill('Base');
  expect(await editor.lines(/^d =/)).toEqual(['d = database "Base"']);
  // the bars fit the screen and do not cover each other
  const [z, l] = await Promise.all(['#controls', '#legend'].map(i => page.locator(i).boundingBox()));
  expect(z.x).toBeGreaterThanOrEqual(0);
  expect(z.x + z.width).toBeLessThanOrEqual(390);
  expect(l.y + l.height).toBeLessThanOrEqual(z.y);
  await page.close();
});

test('the interface is in English', async ({ editor }) => {
  await editor.open('s = system "S" {\n a = web "A"\n}\nb = web "B"\ns -> b\n');
  const collect = () =>
    editor.page.evaluate(() =>
      [
        ...document.querySelectorAll(
          'header, #toolbar, #panel, #legend, #controls, #status, #types, #drawing, #code-head, dialog',
        ),
      ]
        .map(
          e =>
            e.textContent +
            [...e.querySelectorAll('[title],[aria-label],[placeholder]')]
              .map(q => [q.title, q.ariaLabel, q.placeholder].join(' '))
              .join(' '),
        )
        .join(' '),
    );
  let t = await collect();
  await editor.select('S');
  t += await collect();
  await editor.enter('S');
  t += await collect();
  await editor.button('More types').click();
  t += await collect();
  // the list of languages says each one in its own
  expect(t.replaceAll('Português', '')).not.toMatch(/[ãõáéíóúâêôç]/i);
  expect(t).not.toMatch(/\b(caixa|seta|abrir|excluir|ligar|nível|texto|cores)\b/i);
});

// Defect of version 27: moving or zooming during the animation left the address in one level and the drawing in another
test('zooming during the animation still opens the level', async ({ editor }) => {
  await editor.open(model('store'));
  await editor.page.emulateMedia({ reducedMotion: 'no-preference' });
  for (const [title, level] of [
    ['Store on GCP', 'Overview > Store on GCP'],
    ['Order service', 'Overview > Store on GCP > Order service'],
  ]) {
    await editor.box(title).dblclick(await editor.point(title));
    await editor.page.mouse.wheel(0, 40);
    await expect.poll(() => editor.level()).toBe(level);
  }
  await expect(editor.box('REST API')).toBeVisible();
});
