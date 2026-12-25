// The toolbar by cloud: the types of each one, the choice of a drawing and the room on the screen.
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { test, expect, model, TOOL } from '../helpers.js';

const GCP = 'a = cloudrun "A"\nb = cloudsql "B"\n';
const shown = e => e.page.locator('#toolbar [data-kind]:visible');
const kinds = e => shown(e).evaluateAll(l => l.map(b => b.dataset.kind));
const selector = e => e.page.locator('#cloud');
const choose = async (e, name) => {
  await selector(e).click();
  await e.page.getByRole('menuitemradio', { name }).click();
};
const isCloud = (e, name) => expect(selector(e)).toHaveAccessibleName('Cloud: ' + name);
const newDrawing = async e => {
  await e.button('Menu').click();
  await e.menuItem('New').click();
};
const openFile = async (e, text) => {
  await e.page.locator('#file').setInputFiles({ name: 'other.arc', mimeType: 'text/plain', buffer: Buffer.from(text) });
};

// the first drawing is the example, which is of GCP: these start from an empty one
const openEmpty = async (e, text) => {
  await e.open();
  await newDrawing(e);
  if (text) await e.write(text);
};

test.beforeEach(({ page }) => page.setViewportSize({ width: 1440, height: 1000 }));

test('the types of each cloud are in the place of the generic one most like them', async ({ editor }) => {
  await openEmpty(editor);
  const buttons = editor.page.locator('#toolbar button:visible'),
    names = () => buttons.evaluateAll(l => l.map(b => b.getAttribute('aria-label') || b.textContent));
  expect(await names()).toEqual(
    ['Select', 'Connect', 'Cloud: Generic', 'Person', 'System', 'Web', 'Mobile', 'Service', 'Database', 'Queue'].concat([
      'External',
      'More types',
    ]),
  );
  await choose(editor, 'Google Cloud (GCP)');
  expect(await names()).toEqual(
    ['Select', 'Connect', 'Cloud: GCP', 'Person', 'System', 'Cloud Storage', 'Apigee', 'Cloud Run', 'Cloud SQL'].concat([
      'Pub/Sub',
      'BigQuery',
      'External',
      'More types',
    ]),
  );
  await editor.button('Cloud SQL').click();
  await expect(editor.code).toHaveValue(/= cloudsql /);
});

test('a drawing opens with the cloud that has the most boxes, and keeps it while the person draws', async ({
  editor,
}) => {
  await editor.open();
  await isCloud(editor, 'GCP');
  await newDrawing(editor);
  await isCloud(editor, 'Generic');
  await editor.write(GCP);
  await isCloud(editor, 'Generic');
  await editor.page.reload();
  await isCloud(editor, 'GCP');
  await newDrawing(editor);
  await isCloud(editor, 'Generic');
  await openFile(editor, model('store'));
  await isCloud(editor, 'GCP');
  await openFile(editor, 'a = system "A"\n');
  await isCloud(editor, 'Generic');
});

test('the choice of the person stays with the drawing, also after a reload', async ({ editor }) => {
  await openEmpty(editor, GCP);
  await choose(editor, 'Generic');
  await editor.write(GCP + 'c = pubsub "C"\n');
  await isCloud(editor, 'Generic');
  await editor.page.reload();
  await isCloud(editor, 'Generic');
  // another drawing has its own, and going back brings the first one as it was left
  await newDrawing(editor);
  await choose(editor, 'Google Cloud (GCP)');
  await editor.button('Menu').click();
  await editor.menuItem('Open recent').click();
  await editor.page.locator('#recent button').nth(1).click();
  await isCloud(editor, 'Generic');
});

test('changing the cloud changes the toolbar only: not the model, the drawing, the selection or undo', async ({
  editor,
}) => {
  await openEmpty(editor, 'a = system "A"\n');
  await editor.select('A');
  const before = async () => [
    await editor.text(),
    await editor.drawing.innerHTML(),
    await editor.drawing.getAttribute('viewBox'),
    await editor.panel.isVisible(),
    await editor.button('Undo').isEnabled(),
  ];
  const was = await before();
  await choose(editor, 'Google Cloud (GCP)');
  await isCloud(editor, 'GCP');
  expect(await before()).toEqual(was);
  await expect(editor.button('Select')).toHaveAttribute('aria-pressed', 'true');
});

test('More types shows the types of the cloud first, and the generic ones stay in it', async ({ editor }) => {
  await openEmpty(editor);
  const headings = editor.page.locator('#types-list h3');
  await editor.button('More types').click();
  await expect(headings).toHaveText(['Generic', 'GCP services', 'AWS services', 'Azure services']);
  await choose(editor, 'Google Cloud (GCP)');
  await expect(editor.page.locator('#types')).toBeHidden();
  await editor.button('More types').click();
  await expect(headings).toHaveText(['GCP services', 'Generic', 'AWS services', 'Azure services']);
  await editor.page.locator('#types-list [data-kind=database]').click();
  await expect(editor.code).toHaveValue(/= database /);
});

test('by keyboard: the list takes the focus, the arrows move, and Esc only closes it', async ({ editor }) => {
  await openEmpty(editor, 'a = system "A" {\n b = web "B"\n}\n');
  await editor.enter('A');
  await selector(editor).focus();
  await editor.page.keyboard.press('Enter');
  const item = name => editor.page.getByRole('menuitemradio', { name });
  await expect(item('Generic')).toBeFocused();
  await expect(item('Generic')).toHaveAttribute('aria-checked', 'true');
  await editor.page.keyboard.press('Escape');
  await expect(selector(editor)).toBeFocused();
  await expect(selector(editor)).toHaveAttribute('aria-expanded', 'false');
  expect(await editor.level()).toBe('Overview > A');
  await editor.page.keyboard.press('Enter');
  await editor.page.keyboard.press('ArrowDown');
  await expect(item('Google Cloud (GCP)')).toBeFocused();
  await editor.page.keyboard.press('Enter');
  await expect(selector(editor)).toBeFocused();
  await isCloud(editor, 'GCP');
  await editor.page.keyboard.press('Enter');
  await editor.page.keyboard.press('Tab');
  await expect(editor.page.locator('#clouds')).toBeHidden();
});

test('in Portuguese, with the names of the products as they are', async ({ editor }) => {
  await openEmpty(editor, GCP);
  await editor.button('Menu').click();
  await editor.menuItem('Preferences').click();
  await editor.page.getByRole('menuitemradio', { name: 'Português' }).click();
  await expect(selector(editor)).toHaveAccessibleName('Nuvem: Genérico');
  await selector(editor).click();
  await expect(editor.page.locator('#clouds button')).toHaveText(['Genérico', 'Google Cloud (GCP)']);
  await editor.page.getByRole('menuitemradio', { name: 'Google Cloud (GCP)' }).click();
  await expect(editor.button('Cloud Run')).toBeVisible();
});

// the order in which the types leave the toolbar
const LEAVES = {
  '': ['mobile', 'web', 'queue', 'database', 'service'],
  gcp: ['bigquery', 'apigee', 'storage', 'pubsub', 'cloudsql', 'cloudrun'],
};

for (const [w, h, code] of [
  [1440, 600],
  [1440, 700],
  [1440, 800],
  [1440, 1000],
  [390, 800],
  [320, 700],
  [1000, 700, true],
  [861, 700, true],
])
  for (const lang of ['en-US', 'pt-BR'])
    test.describe(`${w} x ${h} ${lang}${code ? ', with the code open' : ''}`, () => {
      test.use({ locale: lang });
      test('nothing scrolls, overlaps or leaves the screen, and what stays is all there', async ({ page, editor }) => {
        await page.setViewportSize({ width: w, height: h });
        await page.goto(pathToFileURL(path.join(TOOL, 'editor.html')).href);
        await page.locator('#code-toggle').click();
        await page.locator('#source').fill(model('store'));
        await expect(page.getByRole('heading', { level: 1 })).toHaveText('Store on GCP');
        if (!code) await page.locator('#code-toggle').click();
        for (const cloud of ['', 'gcp']) {
          await selector(editor).click();
          await page.locator(`#clouds [data-cloud="${cloud}"]`).click();
          const groups = await Promise.all(
            ['#toolbar', '#history', '#legend', '#controls'].map(i => page.locator(i).boundingBox()),
          );
          groups.forEach((a, i) => {
            expect(a.x).toBeGreaterThanOrEqual(0);
            expect(a.y).toBeGreaterThanOrEqual(0);
            expect(a.x + a.width).toBeLessThanOrEqual(w);
            expect(a.y + a.height).toBeLessThanOrEqual(h);
            for (const b of groups.slice(i + 1))
              expect(a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height).toBe(
                false,
              );
          });
          expect(
            await page
              .locator('#toolbar')
              .evaluate(e => [e.scrollHeight - e.clientHeight, e.scrollWidth - e.clientWidth]),
          ).toEqual([0, 0]);
          for (const i of ['[data-tool=select]', '[data-tool=connect]', '#cloud', '[data-tool=more]'])
            await expect(page.locator('#toolbar ' + i)).toBeInViewport({ ratio: 1 });
          for (const i of ['#undo', '#redo', '#toolbar [data-kind=external]'])
            await expect(page.locator(i)).toBeInViewport({ ratio: 1 });
          // the ones that left are the least used ones, and the others keep their order
          const all = await page.locator('#toolbar [data-kind]').evaluateAll(l => l.map(b => b.dataset.kind)),
            there = await kinds(editor),
            left = LEAVES[cloud].slice(0, all.length - there.length);
          expect(there).toEqual(all.filter(k => !left.includes(k)));
        }
      });
    });

test('at 600 px of height, the most used types stay', async ({ editor }) => {
  await editor.page.setViewportSize({ width: 1440, height: 600 });
  await editor.open();
  await editor.generic();
  await expect.poll(() => kinds(editor)).toEqual(['person', 'system', 'service', 'external']);
  await choose(editor, 'Google Cloud (GCP)');
  await expect.poll(() => kinds(editor)).toEqual(['person', 'system', 'cloudrun', 'external']);
});

test('the types that do not fit leave one by one, and come back with the room', async ({ editor }) => {
  await editor.open(GCP);
  const page = editor.page,
    all = await kinds(editor);
  expect(all).toHaveLength(9);
  await page.setViewportSize({ width: 1440, height: 700 });
  await expect.poll(async () => (await kinds(editor)).length).toBeLessThan(9);
  const some = await kinds(editor);
  await editor.button('More types').click();
  for (const k of all) await expect(page.locator(`#types-list [data-kind=${k}]`).first()).toBeAttached();
  await page.keyboard.press('Escape');
  await page.setViewportSize({ width: 1440, height: 600 });
  await expect.poll(async () => (await kinds(editor)).length).toBeLessThan(some.length);
  await page.setViewportSize({ width: 1440, height: 700 });
  await expect.poll(() => kinds(editor)).toEqual(some);
  await page.setViewportSize({ width: 1440, height: 1000 });
  await expect.poll(() => kinds(editor)).toEqual(all);
});

test('the tip of a type that leaves the toolbar goes with it', async ({ editor }) => {
  await editor.open(GCP);
  await editor.page.mouse.move(0, 0);
  await selector(editor).focus();
  const last = editor.button('BigQuery');
  for (let i = 0; i < 12 && !(await last.evaluate(b => b === document.activeElement)); i++)
    await editor.page.keyboard.press('Tab');
  await expect(editor.page.locator('#tip')).toHaveText('BigQuery');
  await editor.page.setViewportSize({ width: 1440, height: 700 });
  await expect(last).toBeHidden();
  await expect(editor.page.locator('#tip')).toBeHidden();
});

// a line that is not of the language: the text does not parse
const BROKEN = 'a = web "A"\n???\n';

test('a drawing with an error is not counted by the boxes of another one, on a reload', async ({ editor }) => {
  await openEmpty(editor, BROKEN);
  await editor.page.reload();
  await isCloud(editor, 'Generic');
  await editor.write(GCP);
  await isCloud(editor, 'Generic');
});

test('a file with an error opens in Generic, and keeps it when the text is fixed', async ({ editor }) => {
  await editor.open(GCP);
  await isCloud(editor, 'GCP');
  await openFile(editor, BROKEN);
  await isCloud(editor, 'Generic');
  await editor.write(GCP);
  await isCloud(editor, 'Generic');
});

test('a drawing with an error keeps the cloud chosen for it', async ({ editor }) => {
  await openEmpty(editor, BROKEN);
  await choose(editor, 'Google Cloud (GCP)');
  await editor.page.reload();
  await isCloud(editor, 'GCP');
  await newDrawing(editor);
  await isCloud(editor, 'Generic');
  await editor.button('Menu').click();
  await editor.menuItem('Open recent').click();
  await editor.page.locator('#recent button').nth(1).click();
  await isCloud(editor, 'GCP');
});

test('Esc closes the list also after a press between its items, and only closes it', async ({ editor }) => {
  await openEmpty(editor, 'a = system "A" {\n b = web "B"\n}\n');
  await editor.enter('A');
  await selector(editor).click();
  const list = editor.page.locator('#clouds');
  await list.click({ position: { x: 2, y: 2 } });
  await editor.page.keyboard.press('Escape');
  await expect(list).toBeHidden();
  expect(await editor.level()).toBe('Overview > A');
});

test('in high contrast, only the chosen cloud is checked, and the mark of the selector is a corner', async ({
  editor,
}) => {
  await editor.open('');
  await editor.page.emulateMedia({ forcedColors: 'active' });
  await selector(editor).click();
  const after = (l, p) => l.evaluate((e, p) => getComputedStyle(e, '::after')[p], p),
    item = name => editor.page.getByRole('menuitemradio', { name });
  expect(await after(item('Google Cloud (GCP)'), 'visibility')).toBe('visible');
  expect(await after(item('Generic'), 'visibility')).toBe('hidden');
  // borders would be painted all around: a square
  expect(await after(selector(editor), 'borderTopWidth')).toBe('0px');
  expect(await after(selector(editor), 'clipPath')).toContain('polygon');
});

// windows too low for the toolbar with undo and redo below it
for (const [w, h, code] of [
  [1440, 420],
  [1000, 450, true],
  [861, 500, true],
  [640, 360, true],
  [568, 320, true],
])
  test(`undo and redo go to the row of the legend at ${w} x ${h}${code ? ', with the code open' : ''}`, async ({
    page,
    editor,
  }) => {
    await page.setViewportSize({ width: w, height: h });
    await page.goto(pathToFileURL(path.join(TOOL, 'editor.html')).href);
    if (code) await page.locator('#code-toggle').click();
    await page.waitForTimeout(300);
    const boxes = () =>
      Promise.all(['#toolbar', '#history', '#legend', '#controls'].map(i => page.locator(i).boundingBox()));
    const apart = async () => {
      const groups = await boxes();
      groups.forEach((a, i) => {
        for (const b of groups.slice(i + 1))
          expect(a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height).toBe(false);
      });
    };
    await apart();
    expect(await page.locator('#toolbar').evaluate(e => [e.scrollHeight - e.clientHeight, e.scrollWidth - e.clientWidth])).toEqual([
      0, 0,
    ]);
    // in one row with the legend, at its left
    const [, history, legend] = await boxes();
    expect(legend.width).toBeGreaterThan(60);
    expect(history.y + history.height).toBe(legend.y + legend.height);
    expect(history.x + history.width).toBeLessThanOrEqual(legend.x);
  });

test('the same size gives the same place to undo and redo, whatever was before', async ({ editor }) => {
  await editor.open(GCP);
  const page = editor.page,
    at = async (width, height) => {
      await page.setViewportSize({ width, height });
      await page.waitForTimeout(300);
      return Promise.all(['#toolbar', '#history', '#legend'].map(i => page.locator(i).boundingBox()));
    };
  const low = await at(1440, 420),
    high = await at(1440, 700);
  // below the toolbar again
  expect(high[1].y).toBeGreaterThan(high[0].y + high[0].height);
  expect(await at(1440, 420)).toEqual(low);
  expect(await at(1440, 700)).toEqual(high);
});
