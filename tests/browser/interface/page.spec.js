import { test, expect, model, newFolder, Editor, TOOL } from '../../helpers.js';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

test('editing hidden code then revealing rebuilds for the visible size @browsers', async ({ editor }) => {
  await editor.page.setViewportSize({ width: 1440, height: 900 });
  await editor.open('a = system "A"\n');
  await editor.button('Code only').click();
  await editor.page.locator('#source').fill('a = system "A"\nb = system "B"\na -> b "Uses"\n');
  await expect.poll(() => editor.page.evaluate(() => Arc23.editor.state.scene.nodes.length)).toBe(2);
  await editor.button('Side by side').click();
  await expect(editor.drawing).toBeVisible();
  const actual = await editor.page.evaluate(() => Arc23.editor.state.scene.nodes.map(n => [n.x, n.y]));
  await editor.page.evaluate(() => Arc23.editor.build());
  const rebuilt = await editor.page.evaluate(() => Arc23.editor.state.scene.nodes.map(n => [n.x, n.y]));
  expect(actual).toEqual(rebuilt);
});

test('first-load mode is the drawing only at any width until the user chooses a mode @browsers', async ({ page }) => {
  const url = pathToFileURL(path.resolve(TOOL, 'editor.html')).href;
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(url);
  await expect(page.locator('#screen-diagram')).toHaveAttribute('aria-pressed', 'true');
  expect(await page.evaluate(() => localStorage.getItem('screen-mode-v1'))).toBeNull();
  await page.setViewportSize({ width: 1440, height: 900 });
  await expect(page.locator('#screen-diagram')).toHaveAttribute('aria-pressed', 'true');
  expect(await page.evaluate(() => localStorage.getItem('screen-mode-v1'))).toBeNull();
  await page.locator('#screen-code').click();
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.locator('#screen-code')).toHaveAttribute('aria-pressed', 'true');
  await page.reload();
  await expect(page.locator('#screen-code')).toHaveAttribute('aria-pressed', 'true');
  expect(await page.evaluate(() => localStorage.getItem('screen-mode-v1'))).toBe('code');
});

test('the capped default tracks viewport changes without saving until a width key is used', async ({ editor }) => {
  const mode = name => editor.button(name),
    main = editor.page.locator('main'),
    code = editor.page.locator('#code-panel'),
    canvas = editor.page.locator('#canvas'),
    divider = editor.page.locator('#divider'),
    width = async locator => (await locator.boundingBox()).width,
    storage = () => editor.page.evaluate(() => localStorage.getItem('largura-v1'));
  await editor.page.setViewportSize({ width: 2560, height: 1000 });
  await editor.page.goto(pathToFileURL(path.resolve(TOOL, 'editor.html')).href);
  await mode('Side by side').click();
  await expect(mode('Side by side')).toHaveAttribute('aria-pressed', 'true');
  expect(await width(code)).toBeCloseTo(800, 0);
  await expect(divider).toHaveAttribute('aria-valuenow', '31');
  expect(await storage()).toBeNull();

  await editor.page.setViewportSize({ width: 1440, height: 900 });
  await expect.poll(() => width(code)).toBeCloseTo(576, 0);
  await expect(divider).toHaveAttribute('aria-valuenow', '40');
  expect(await storage()).toBeNull();
  await editor.page.setViewportSize({ width: 2560, height: 1000 });
  await expect.poll(() => width(code)).toBeCloseTo(800, 0);
  await expect(divider).toHaveAttribute('aria-valuenow', '31');
  expect(await storage()).toBeNull();

  for (const name of ['Diagram only', 'Code only', 'Side by side']) await mode(name).click();
  await editor.page.setViewportSize({ width: 390, height: 900 });
  for (const name of ['Diagram only', 'Code only', 'Side by side']) await mode(name).click();
  const narrowWidth = await width(main);
  expect(await width(code)).toBeCloseTo(narrowWidth, 0);
  await editor.page.setViewportSize({ width: 1440, height: 900 });
  await mode('Side by side').click();
  await expect(divider).toHaveAttribute('aria-valuenow', '40');
  expect(await width(code)).toBeCloseTo(576, 0);
  expect(await storage()).toBeNull();

  await editor.page.setViewportSize({ width: 2560, height: 1000 });
  await mode('Side by side').click();
  await divider.focus();
  await editor.page.keyboard.press('ArrowRight');
  await expect(divider).toHaveAttribute('aria-valuenow', '34');
  expect(await width(code)).toBeCloseTo(2560 * 0.34, 0);
  expect(await width(code)).toBeLessThan(900);
  expect(await storage()).toBe('34');
  await editor.page.keyboard.press('ArrowLeft');
  await expect(divider).toHaveAttribute('aria-valuenow', '31');
  expect(await width(code)).toBeCloseTo(2560 * 0.31, 0);
  expect(await storage()).toBe('31');
  await editor.page.keyboard.press('ArrowRight');
  await expect(divider).toHaveAttribute('aria-valuenow', '34');
  await editor.page.reload();
  await expect(divider).toHaveAttribute('aria-valuenow', '34');
  expect(await width(code)).toBeCloseTo(2560 * 0.34, 0);
  expect(await storage()).toBe('34');
});

test('screen modes fill their pane and preserve the real split width', async ({ editor }) => {
  const mode = name => editor.button(name),
    main = editor.page.locator('main'),
    codePanel = editor.page.locator('#code-panel'),
    canvas = editor.page.locator('#canvas'),
    width = async locator => (await locator.boundingBox()).width,
    expectFullWidth = async locator => expect(await width(locator)).toBeCloseTo(await width(main), 0);

  await editor.page.setViewportSize({ width: 1440, height: 900 });
  await editor.page.goto(pathToFileURL(path.resolve(TOOL, 'editor.html')).href);
  expect(await editor.page.evaluate(() => localStorage.getItem('screen-mode-v1'))).toBeNull();
  await mode('Side by side').click();
  await expect(mode('Side by side')).toHaveAttribute('aria-pressed', 'true');
  expect(await width(codePanel)).toBeGreaterThan(550);
  expect(await width(codePanel)).toBeLessThan(600);
  for (const viewport of [1200, 1440]) {
    await editor.page.setViewportSize({ width: viewport, height: 900 });
    for (const [name, visible] of [['Code only', codePanel], ['Diagram only', canvas]]) {
      await mode(name).click();
      await expectFullWidth(visible);
    }
    await mode('Side by side').click();
    const splitWidth = await width(codePanel),
      dividerWidth = await width(editor.page.locator('#divider')),
      canvasWidth = await width(canvas),
      mainWidth = await width(main);
    expect(splitWidth).toBeCloseTo(mainWidth * 0.4, 0);
    expect(canvasWidth).toBeGreaterThan(0);
    expect(splitWidth + dividerWidth + canvasWidth).toBeCloseTo(mainWidth, 0);
  }

  await editor.page.setViewportSize({ width: 2560, height: 900 });
  await mode('Side by side').click();
  expect(await width(codePanel)).toBeCloseTo(800, 0);
  await editor.page.setViewportSize({ width: 1440, height: 900 });
  const mainBox = await main.boundingBox(),
    dividerBox = await editor.page.locator('#divider').boundingBox();
  await editor.page.mouse.move(dividerBox.x + dividerBox.width / 2, dividerBox.y + dividerBox.height / 2);
  await editor.page.mouse.down();
  await editor.page.mouse.move(mainBox.x + mainBox.width * 0.75, dividerBox.y + dividerBox.height / 2);
  await editor.page.mouse.up();
  await expect(editor.page.locator('#divider')).toHaveAttribute('aria-valuenow', '75');
  const savedWidth = await width(codePanel);
  expect(savedWidth).toBeGreaterThan(800);
  for (const name of ['Diagram only', 'Code only', 'Side by side', 'Code only', 'Diagram only', 'Side by side']) {
    await mode(name).click();
    if (name === 'Code only') await expectFullWidth(codePanel);
    else if (name === 'Diagram only') await expectFullWidth(canvas);
    else expect(await width(codePanel)).toBeGreaterThan(800);
  }
  await editor.page.reload();
  expect(await width(codePanel)).toBeGreaterThan(800);
  await expect(editor.page.locator('#divider')).toHaveAttribute('aria-valuenow', '75');
  expect(await editor.page.evaluate(() => localStorage.getItem('screen-mode-v1'))).toBe('both');
});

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
  await editor.page.locator('#levels .level-step').first().click();
  await expect.poll(() => editor.level()).toBe('Overview');
  await editor.page.goBack();
  await expect.poll(() => editor.level()).not.toBe('Overview');
});

test('changing the style does not change the code', async ({ editor }) => {
  const t = model('round-trip');
  await editor.open(t);
  await editor.setStyle('c4');
  await expect(editor.drawing).toContainText('[Software System]');
  await editor.setStyle('sketch');
  await expect(editor.drawing).not.toContainText('[Software System]');
  expect(await editor.text()).toBe(t);
});

test('zoom, fit and move the screen', async ({ editor }) => {
  await editor.open(model('store'));
  const zoom = editor.page.locator('#zoom-level'),
    v = () => editor.drawing.getAttribute('viewBox'),
    z0 = await zoom.innerText(),
    v0 = await v();
  await editor.button('Zoom in').click();
  expect(await zoom.innerText()).not.toBe(z0);
  await zoom.click();
  await editor.page.getByRole('menuitem', { name: /^Fit to screen/ }).click();
  expect(await zoom.innerText()).toBe(z0);
  await editor.useHand();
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

test('opening accepts .arc and .txt', async ({ editor }) => {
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
  await editor.page.locator('#style-button').click();
  await expect(editor.page.locator('#style-menu [data-style="c4"]')).toHaveAttribute('aria-checked', 'true');
});

test('an empty model breaks nothing', async ({ editor }) => {
  for (const t of ['', '\n\n', 'title "Only the title"\n', '// only a comment']) {
    await editor.open(t);
    await expect(editor.status).toHaveText('Pick an element from the toolbar to start.');
  }
  await editor.button('Zoom in').click();
  await editor.setStyle('c4');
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
  expect(t).not.toMatch(/\b(caixa|elemento|seta|abrir|excluir|ligar|nível|texto|cores)\b/i);
});

// moving or zooming during the animation does not leave the address in one level and the drawing in another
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
