// The toolbar by cloud: the types of each one, Client, the choice of a drawing and the room on the screen.
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { test, expect, model, TOOL } from '../../helpers.js';

const GCP = 'a = cloudrun "A"\nb = cloudsql "B"\n';
// the buttons of the types, Client being one of them
const TYPES = '#toolbar [data-kind], #client';
const kindsOf = l => l.evaluateAll(l => l.map(b => b.dataset.kind || b.id));
const kinds = e => kindsOf(e.page.locator(TYPES).filter({ visible: true }));
const client = e => e.page.locator('#client');
const item = (e, name) => e.page.getByRole('menuitem', { name, exact: true });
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

// the four bars: the same position for the pair of each button
const BARS = [
  [
    '',
    'Generic',
    [
      'Person',
      'System',
      'Client',
      'Service',
      'Database',
      'Queue',
      'API Gateway',
      'Files',
      'Data Warehouse',
      'NoSQL',
      'External',
    ],
  ],
  [
    'gcp',
    'GCP',
    [
      'Person',
      'System',
      'Client',
      'Cloud Run',
      'Cloud SQL',
      'Pub/Sub',
      'Apigee',
      'Cloud Storage',
      'BigQuery',
      'Firestore',
      'External',
    ],
  ],
  [
    'aws',
    'AWS',
    [
      'Person',
      'System',
      'Client',
      'Fargate',
      'RDS',
      'SQS',
      'Amazon API Gateway',
      'S3',
      'Redshift',
      'DynamoDB',
      'External',
    ],
  ],
  [
    'azure',
    'Azure',
    [
      'Person',
      'System',
      'Client',
      'Container Apps',
      'Azure SQL',
      'Service Bus',
      'Azure API Management',
      'Blob Storage',
      'Synapse',
      'Cosmos DB',
      'External',
    ],
  ],
];
const CLOUD_NAMES = ['Generic', 'Google Cloud (GCP)', 'Amazon Web Services (AWS)', 'Microsoft Azure'];

test('the four bars have eleven buttons of types, the pair of each one in the same position', async ({ editor }) => {
  await editor.page.setViewportSize({ width: 1440, height: 1100 });
  await openEmpty(editor);
  const names = () =>
    editor.page
      .locator('#toolbar button:visible')
      .evaluateAll(l => l.map(b => b.getAttribute('aria-label') || b.textContent));
  for (const [i, [, short, types]] of BARS.entries()) {
    await choose(editor, CLOUD_NAMES[i]);
    expect(await names()).toEqual(['Hand', 'Select', 'Connect', 'Cloud: ' + short, ...types, 'More types']);
  }
});

for (const [cloud, type] of [
  ['Generic', 'database'],
  ['Google Cloud (GCP)', 'cloudsql'],
  ['Amazon Web Services (AWS)', 'rds'],
  ['Microsoft Azure', 'azuresql'],
])
  test(`the button of the database of ${cloud} adds a ${type}`, async ({ editor }) => {
    await openEmpty(editor);
    await choose(editor, cloud);
    await editor.page.locator(`#toolbar [data-kind=${type}]`).click();
    await expect(editor.code).toHaveValue(new RegExp(`= ${type} `));
  });

test('Client opens a menu beside it, and Web and Mobile add their type, keeping no choice', async ({ editor }) => {
  await openEmpty(editor);
  const button = client(editor),
    menu = editor.page.locator('#clients'),
    icon = () => button.locator('svg').innerHTML(),
    was = await icon();
  await expect(button).toHaveAccessibleName('Client');
  await expect(button).toHaveAttribute('aria-haspopup', 'menu');
  await button.click();
  await expect(button).toHaveAttribute('aria-expanded', 'true');
  await expect(menu.getByRole('menuitem')).toHaveText(['Web', 'Mobile']);
  const [a, b] = [await button.boundingBox(), await menu.boundingBox()];
  expect(b.x).toBeGreaterThanOrEqual(a.x + a.width);
  expect(b.y).toBe(a.y);
  // the button closes it too
  await button.click();
  await expect(menu).toBeHidden();
  await button.click();
  await item(editor, 'Mobile').click();
  await expect(menu).toBeHidden();
  await expect(editor.code).toHaveValue(/= mobile "Mobile app"/);
  expect(await icon()).toBe(was);
  await button.click();
  await expect(item(editor, 'Web')).toBeFocused();
  await item(editor, 'Web').click();
  await expect(editor.code).toHaveValue(/= web "Web app"/);
  // one add, one undo
  await editor.button('Undo').click();
  await expect(editor.code).not.toHaveValue(/= web "Web app"/);
  await expect(editor.code).toHaveValue(/= mobile "Mobile app"/);
});

test('Client by keyboard: the arrows move, Enter chooses, Esc and Tab only close the menu', async ({ editor }) => {
  await openEmpty(editor, 'a = system "A" {\n b = web "B"\n}\n');
  await editor.enter('A');
  const button = client(editor),
    menu = editor.page.locator('#clients'),
    press = key => editor.page.keyboard.press(key);
  await button.focus();
  await press('Enter');
  await expect(item(editor, 'Web')).toBeFocused();
  await press('ArrowUp');
  await expect(item(editor, 'Mobile')).toBeFocused();
  await press('Home');
  await expect(item(editor, 'Web')).toBeFocused();
  await press('End');
  await expect(item(editor, 'Mobile')).toBeFocused();
  await press('ArrowDown');
  await expect(item(editor, 'Web')).toBeFocused();
  await press('Escape');
  await expect(menu).toBeHidden();
  await expect(button).toBeFocused();
  expect(await editor.level()).toBe('Overview > A');
  await press('Enter');
  await press('Tab');
  await expect(menu).toBeHidden();
  await press('Shift+Tab');
  await press('Space');
  await press('ArrowDown');
  await press('Enter');
  await expect(menu).toBeHidden();
  await expect(editor.code).toHaveValue(/= mobile "Mobile app"/);
});

test('one menu of the toolbar at a time, and More types closes it', async ({ editor }) => {
  await openEmpty(editor);
  const clients = editor.page.locator('#clients'),
    clouds = editor.page.locator('#clouds');
  await selector(editor).click();
  await client(editor).click();
  await expect(clouds).toBeHidden();
  await expect(clients).toBeVisible();
  await editor.button('More types').click();
  await expect(clients).toBeHidden();
  await client(editor).click();
  await expect(editor.page.locator('#types')).toBeHidden();
  await selector(editor).click();
  await expect(clients).toBeHidden();
});

test('More types lists Web and Mobile apart', async ({ editor }) => {
  await openEmpty(editor);
  await editor.button('More types').click();
  for (const k of ['web', 'mobile']) await expect(editor.page.locator(`#types-list [data-kind=${k}]`)).toBeVisible();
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
  await openFile(editor, 'a = fargate "A"\nb = rds "B"\nc = cloudrun "C"\n');
  await isCloud(editor, 'AWS');
  await openFile(editor, 'a = containerapps "A"\n');
  await isCloud(editor, 'Azure');
  await openFile(editor, 'a = fargate "A"\nb = containerapps "B"\n');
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
  await expect(editor.page.locator('#clouds button')).toHaveText(['Genérico', ...CLOUD_NAMES.slice(1)]);
  await editor.page.getByRole('menuitemradio', { name: 'Google Cloud (GCP)' }).click();
  await expect(editor.button('Cloud Run')).toBeVisible();
  await choose(editor, 'Genérico');
  for (const name of ['Cliente', 'Arquivos', 'NoSQL']) await expect(editor.button(name)).toBeAttached();
  await client(editor).click();
  await expect(editor.page.locator('#clients')).toHaveAccessibleName('Cliente');
});

// the order in which the buttons of the types leave the toolbar: from position 10 up to 3, then System and Person,
// and External last of all. On a narrow screen, System, Database and Service are the last ones
const leaving = (all, narrow) =>
  narrow
    ? [...all.slice(5, -1).reverse(), 'external', 'client', 'person', 'system', all[4], all[3]]
    : [...all.slice(2, -1).reverse(), 'system', 'person', 'external'];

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
        await page.locator('#screen-both').click();
        await page.locator('#source').fill(model('store'));
        await expect(page.getByRole('heading', { level: 1 })).toHaveText('Store on GCP');
        await page.locator(code ? '#screen-both' : '#screen-diagram').click();
        for (const [cloud] of BARS) {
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
          for (const i of ['[data-tool=hand]', '[data-tool=select]', '[data-tool=connect]', '#cloud', '[data-tool=more]'])
            await expect(page.locator('#toolbar ' + i)).toBeInViewport({ ratio: 1 });
          for (const i of ['#undo', '#redo', ...(w > 860 ? ['#toolbar [data-kind=external]'] : [])])
            await expect(page.locator(i)).toBeInViewport({ ratio: 1 });
          // the ones that left are the least used ones, and the others keep their order
          const all = await kindsOf(page.locator(TYPES)),
            there = await kinds(editor),
            left = leaving(all, w <= 860).slice(0, all.length - there.length);
          expect(all).toHaveLength(11);
          expect(there).toEqual(all.filter(k => !left.includes(k)));
        }
      });
    });

for (const locale of ['en-US', 'pt-BR'])
  test.describe(`the room of the toolbar, ${locale}`, () => {
    test.use({ locale });

    test('on a phone it has eight buttons, and More types has the types that left', async ({ page, editor }) => {
      await page.setViewportSize({ width: 390, height: 844 });
      await page.goto(pathToFileURL(path.join(TOOL, 'editor.html')).href);
      for (const mode of ['both', 'diagram'])
        for (const [cloud, service, database] of [
          ['', 'service', 'database'],
          ['gcp', 'cloudrun', 'cloudsql'],
          ['aws', 'fargate', 'rds'],
          ['azure', 'containerapps', 'azuresql'],
        ]) {
          await page.locator('#screen-' + mode).click();
          await selector(editor).click();
          await page.locator(`#clouds [data-cloud="${cloud}"]`).click();
          await editor.painted();
          const there = page.locator('#toolbar button').filter({ visible: true });
          expect(await there.evaluateAll(l => l.map(b => b.dataset.tool || b.dataset.kind || b.id)), mode + cloud).toEqual(
            ['hand', 'select', 'connect', 'cloud', 'system', service, database, 'more'],
          );
          for (const b of await there.all()) await expect(b).toBeInViewport({ ratio: 1 });
          await page.locator('#toolbar [data-tool=more]').click();
          for (const k of ['person', 'web', 'mobile', 'external'])
            await expect(page.locator(`#types-list [data-kind=${k}]`)).toBeAttached();
          await page.keyboard.press('Escape');
        }
      await page.locator('#toolbar [data-tool=more]').click();
      await page.locator('#types-list [data-kind=person]').click();
      await expect(page.locator('#source')).toHaveValue(/= person /);
    });

    test('at 1440 x 900 every type is in the toolbar, in the three styles, also with the code open', async ({
      page,
      editor,
    }) => {
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.goto(pathToFileURL(path.join(TOOL, 'editor.html')).href);
      for (const mode of ['both', 'diagram'])
        for (const style of ['sketch', 'c4', 'c4-classic']) {
          await page.locator('#screen-' + mode).click();
          await editor.setStyle(style);
          await editor.painted();
          expect(await kinds(editor), `${style}, ${mode}`).toHaveLength(11);
          await expect(page.locator('#toolbar button').filter({ visible: true })).toHaveCount(16);
        }
    });
  });

for (const locale of ['en-US', 'pt-BR'])
  test.describe(`a very low window, ${locale}`, () => {
    test.use({ locale });
    for (const [width, height] of [[1440, 360], [900, 360], [1440, 380], [900, 390]])
      test(`More types is whole and opens at ${width} x ${height}`, async ({ page, editor }) => {
        await page.setViewportSize({ width, height });
        await page.goto(pathToFileURL(path.join(TOOL, 'editor.html')).href);
        const bar = page.locator('#toolbar'),
          more = bar.locator('[data-tool=more]');
        await page.locator('#screen-diagram').click();
        for (const style of width === 1440 ? ['sketch', 'c4', 'c4-classic'] : ['sketch']) {
          await editor.setStyle(style);
          await editor.painted();
          expect(await bar.evaluate(e => [e.scrollHeight - e.clientHeight, e.scrollWidth - e.clientWidth]), style).toEqual([
            0, 0,
          ]);
          for (const i of ['[data-tool=hand]', '[data-tool=select]', '[data-tool=connect]', '#cloud', '[data-tool=more]'])
            await expect(bar.locator(i), style).toBeInViewport({ ratio: 1 });
          // where the button shows, with no scroll: a click of Playwright would scroll to it
          const b = await more.boundingBox();
          await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2);
          await expect(page.locator('#types'), style).toBeVisible();
          await page.keyboard.press('Escape');
          await expect(page.locator('#types'), style).toBeHidden();
        }
      });
  });

test('a cloud with a name wider than its button takes no type off the standing toolbar', async ({ editor }) => {
  await openEmpty(editor);
  const { page } = editor;
  await page.addStyleTag({ content: '#cloud { letter-spacing: 6px }' });
  await choose(editor, 'Microsoft Azure');
  await editor.painted();
  expect(await page.locator('#toolbar').evaluate(e => e.scrollWidth - e.clientWidth)).toBeGreaterThan(0);
  expect(await kinds(editor)).toHaveLength(11);
});

test('only a narrow screen keeps Service and Database to the end, and a wider one gives the others back', async ({
  editor,
}) => {
  await openEmpty(editor);
  const { page } = editor;
  await editor.hideCode();
  await page.setViewportSize({ width: 861, height: 600 });
  await expect.poll(() => kinds(editor)).toEqual(['person', 'system', 'external']);
  await page.setViewportSize({ width: 390, height: 600 });
  await expect.poll(() => kinds(editor)).toEqual(['system', 'service', 'database']);
  await page.setViewportSize({ width: 861, height: 600 });
  await expect.poll(() => kinds(editor)).toEqual(['person', 'system', 'external']);
});

test('where eight buttons of types fit, they are the same in the four bars', async ({ editor }) => {
  await editor.open('');
  for (const [i, [cloud, , names]] of BARS.entries()) {
    await editor.page.setViewportSize({ width: 1440, height: 1100 });
    await choose(editor, CLOUD_NAMES[i]);
    await expect.poll(async () => (await kinds(editor)).length).toBe(11);
    // the first height, going down, where no more than eight stay
    for (let height = 1000; (await kinds(editor)).length > 8; height -= 10) {
      await editor.page.setViewportSize({ width: 1440, height });
      await editor.painted();
    }
    const there = editor.page.locator(TYPES).filter({ visible: true });
    await expect(there).toHaveText([0, 1, 2, 3, 4, 5, 6, 10].map(n => names[n]));
    expect(await kinds(editor), cloud).toHaveLength(8);
  }
});

test('the types that do not fit leave one by one, and come back with the room', async ({ editor }) => {
  await editor.open(GCP);
  const page = editor.page,
    all = await kinds(editor);
  expect(all).toHaveLength(11);
  await page.setViewportSize({ width: 1440, height: 700 });
  await expect.poll(async () => (await kinds(editor)).length).toBeLessThan(11);
  const some = await kinds(editor);
  await editor.button('More types').click();
  for (const k of all.flatMap(k => (k === 'client' ? ['web', 'mobile'] : k)))
    await expect(page.locator(`#types-list [data-kind=${k}]`).first()).toBeAttached();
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
  for (let i = 0; i < 16 && !(await last.evaluate(b => b === document.activeElement)); i++)
    await editor.page.keyboard.press('ArrowDown');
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
    if (code) await page.locator('#screen-both').click();
    await editor.painted();
    const boxes = () =>
      Promise.all(['#toolbar', '#history', '#legend', '#controls'].map(i => page.locator(i).boundingBox()));
    const apart = async () => {
      const groups = await boxes();
      groups.forEach((a, i) => {
        for (const b of groups.slice(i + 1))
          expect(a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height).toBe(
            false,
          );
      });
    };
    await apart();
    expect(
      await page.locator('#toolbar').evaluate(e => [e.scrollHeight - e.clientHeight, e.scrollWidth - e.clientWidth]),
    ).toEqual([0, 0]);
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
      await editor.painted();
      return Promise.all(['#toolbar', '#history', '#legend'].map(i => page.locator(i).boundingBox()));
    };
  const low = await at(1440, 420),
    high = await at(1440, 700);
  // below the toolbar again
  expect(high[1].y).toBeGreaterThan(high[0].y + high[0].height);
  expect(await at(1440, 420)).toEqual(low);
  expect(await at(1440, 700)).toEqual(high);
});

// The effect of a change of cloud. The configuration of the tests asks for reduced motion: `moving` turns it on. Every
// animation of the toolbar stands still as it starts, and the test says at which time it is, whatever the speed of the machine
const moving = async ({ page }, reducedMotion = 'no-preference') => {
  await page.emulateMedia({ reducedMotion });
  await page.evaluate(() => {
    const animate = Element.prototype.animate;
    window.started_ = 0;
    Element.prototype.animate = function (...how) {
      const a = animate.apply(this, how);
      if (this.closest('#toolbar')) {
        a.pause();
        window.started_++;
      }
      return a;
    };
  });
};
const started = e => e.page.evaluate(() => window.started_);
// each icon of the toolbar that moves, in order: [button, whether it is the copy, delay, duration, opacity, transform]
const effect = e =>
  e.page.evaluate(() =>
    [...document.querySelectorAll('#toolbar svg')].flatMap(i =>
      i.getAnimations().map(a => {
        const b = i.parentElement,
          { delay, duration } = a.effect.getTiming(),
          of = p => a.effect.getKeyframes().map(k => k[p]);
        return [b.dataset.kind || b.id, i.matches('.old-icon'), delay, duration, of('opacity').join(), of('transform').join()];
      }),
    ),
  );
const goTo = (e, ms) =>
  e.page.evaluate(ms => {
    for (const i of document.querySelectorAll('#toolbar svg')) i.getAnimations().forEach(a => (a.currentTime = ms));
  }, ms);
const finish = e =>
  e.page.evaluate(() => {
    for (const i of document.querySelectorAll('#toolbar svg')) i.getAnimations().forEach(a => a.finish());
  });
const copies = e => e.page.locator('#toolbar .old-icon');
// nothing moves, and each type has a single icon, as it is without the effect
const isWhole = async e => {
  await expect(copies(e)).toHaveCount(0);
  await expect.poll(() => effect(e)).toEqual([]);
  expect(
    await e.page.locator(TYPES).evaluateAll(l =>
      l.map(b => {
        const { opacity, transform } = getComputedStyle(b.querySelector('svg'));
        return [b.querySelectorAll('svg').length, opacity, transform].join();
      }),
    ),
  ).toEqual(Array(11).fill('1,1,none'));
};
const cascade = kinds =>
  kinds.flatMap((k, i) => [
    [k, true, i * 35, 150, '1,0', 'none,translateY(8px)'],
    [k, false, i * 35 + 70, 240, '0,1', 'translateY(-8px),none'],
  ]);
const AWS = ['person', 'system', 'client', 'fargate', 'rds', 'sqs', 'apigateway', 's3', 'redshift', 'dynamodb', 'external'];

for (const [from, id] of [
  ['Generic', ''],
  ['Google Cloud (GCP)', 'gcp'],
])
  test(`from ${from} to AWS, the eleven icons change one after the other, and only they`, { tag: '@browsers' }, async ({
    editor,
  }) => {
    await openEmpty(editor);
    await choose(editor, from);
    const icons = () => editor.page.locator(TYPES).evaluateAll(l => l.map(b => b.querySelector('svg:last-of-type').innerHTML)),
      old = await icons();
    await moving(editor);
    await choose(editor, CLOUD_NAMES[2]);
    const seen = await effect(editor);
    expect(seen).toEqual(cascade(await kinds(editor)));
    // 0.66 s from the first to the last
    expect(Math.max(...seen.map(([, , delay, duration]) => delay + duration))).toBe(660);
    // each copy is of the icon that was there, and not of the new one, which changes in four of them from Generic
    expect(await copies(editor).evaluateAll(l => l.map(i => i.innerHTML))).toEqual(old);
    expect((await icons()).filter((s, i) => s !== old[i])).toHaveLength(id ? 0 : 4);
    await finish(editor);
    await isWhole(editor);
  });

test('the effect ends by itself, with nothing left', { tag: '@browsers' }, async ({ editor }) => {
  await openEmpty(editor);
  await moving(editor);
  await choose(editor, CLOUD_NAMES[2]);
  expect(await started(editor)).toBe(22);
  await editor.page.evaluate(() => {
    for (const i of document.querySelectorAll('#toolbar svg')) i.getAnimations().forEach(a => a.play());
  });
  await isWhole(editor);
});

test('during the effect, the buttons are already the ones of the new cloud', async ({ editor }) => {
  await openEmpty(editor);
  await moving(editor);
  // a click on a type marks Select
  const names = async () => (await editor.page.locator('#toolbar').ariaSnapshot()).replace(/ \[pressed\]/g, '');
  await choose(editor, CLOUD_NAMES[2]);
  await expect(selector(editor)).toBeFocused();
  await goTo(editor, 200);
  const during = await names();
  for (const name of BARS[2][2]) await expect(editor.button(name)).toHaveCount(1);
  // the copy is there only for the eye: it is not read, takes no click, and the name is still the last of the button
  await expect(copies(editor)).toHaveCount(11);
  for (const copy of await copies(editor).all()) {
    await expect(copy).toHaveAttribute('aria-hidden', 'true');
    await expect(copy).toHaveCSS('pointer-events', 'none');
  }
  expect(await editor.page.locator(TYPES).evaluateAll(l => l.map(b => b.lastChild.textContent))).toEqual(BARS[2][2]);
  // a click adds the type of the new cloud
  await editor.page.locator('#toolbar [data-kind=rds]').click();
  await expect(editor.code).toHaveValue(/= rds /);
  await finish(editor);
  await isWhole(editor);
  expect(await names()).toBe(during);
});

test('the focus of the keyboard on a type stays in its position during the effect', async ({ editor }) => {
  await openEmpty(editor);
  await moving(editor);
  await editor.button('Hand').focus();
  for (let i = 0; i < 8; i++) await editor.page.keyboard.press('ArrowDown');
  await expect(editor.button('Database')).toBeFocused();
  await editor.page.evaluate(() => globalThis.Arc23.editor.setCloud('aws'));
  await expect(copies(editor)).toHaveCount(11);
  await expect(editor.button('RDS')).toBeFocused();
  await editor.page.keyboard.press('ArrowUp');
  await expect(editor.button('Fargate')).toBeFocused();
  await finish(editor);
  await isWhole(editor);
  await expect(editor.button('Fargate')).toBeFocused();
});

test('three changes with no wait leave the last cloud, whole', async ({ editor }) => {
  await openEmpty(editor);
  await moving(editor);
  for (const name of CLOUD_NAMES.slice(1)) {
    await choose(editor, name);
    await goTo(editor, 200);
    // only the last change moves, Client too, which is always the same button
    expect(await effect(editor)).toEqual(cascade(await kinds(editor)));
  }
  expect(await started(editor)).toBe(66);
  await isCloud(editor, 'Azure');
  await finish(editor);
  await isWhole(editor);
});

test('with reduced motion, the new icons only fade in, all together', { tag: '@browsers' }, async ({ editor }) => {
  await openEmpty(editor);
  await moving(editor, 'reduce');
  await choose(editor, CLOUD_NAMES[2]);
  expect(await effect(editor)).toEqual(AWS.map(k => [k, false, 0, 300, '0,1', ',']));
  await expect(copies(editor)).toHaveCount(0);
  await finish(editor);
  await isWhole(editor);
  // the choice of the system is read at each change
  await editor.page.emulateMedia({ reducedMotion: 'no-preference' });
  await choose(editor, CLOUD_NAMES[1]);
  await expect(copies(editor)).toHaveCount(11);
});

test('Menu > Change cloud has the effect too', async ({ editor }) => {
  await openEmpty(editor, GCP);
  await choose(editor, CLOUD_NAMES[1]);
  await moving(editor);
  await editor.menu('Change cloud', /AWS/);
  await isCloud(editor, 'AWS');
  expect(await effect(editor)).toEqual(cascade(AWS));
  await finish(editor);
  await isWhole(editor);
});

test('opening the page or a drawing, another language and the same cloud move nothing', async ({ editor }) => {
  // also before the page opens
  await editor.page.addInitScript(() => {
    const animate = Element.prototype.animate;
    window.started_ = 0;
    Element.prototype.animate = function (...how) {
      if (this.closest('#toolbar')) window.started_++;
      return animate.apply(this, how);
    };
  });
  await editor.page.emulateMedia({ reducedMotion: 'no-preference' });
  await editor.open();
  await isCloud(editor, 'GCP');
  await newDrawing(editor);
  await isCloud(editor, 'Generic');
  await openFile(editor, 'a = lambda "A"\n');
  await isCloud(editor, 'AWS');
  await choose(editor, CLOUD_NAMES[2]);
  await editor.menu('Preferences');
  await editor.page.getByRole('menuitemradio', { name: 'Português' }).click();
  await expect(selector(editor)).toHaveAccessibleName('Nuvem: AWS');
  expect(await started(editor)).toBe(0);
});

test('a drawing that opens during the effect ends it, also in Client', async ({ editor }) => {
  await openEmpty(editor);
  await moving(editor);
  await choose(editor, CLOUD_NAMES[2]);
  await expect(copies(editor)).toHaveCount(11);
  await openFile(editor, GCP);
  await isCloud(editor, 'GCP');
  await isWhole(editor);
});

for (const [width, height] of [
  [1440, 500],
  [1440, 900],
  [390, 844],
])
  test(`at ${width} x ${height}, only the types on the screen move, and the toolbar keeps its size`, async ({ editor }) => {
    const { page } = editor;
    await page.setViewportSize({ width, height });
    await openEmpty(editor);
    await moving(editor);
    await choose(editor, CLOUD_NAMES[2]);
    const there = await kinds(editor);
    expect(await effect(editor)).toEqual(cascade(there));
    const size = () =>
      page.locator('#toolbar').evaluate(t => {
        const boxes = [t, ...t.querySelectorAll('button')].map(e => Object.values(e.getBoundingClientRect().toJSON()).join());
        return [t.scrollHeight - t.clientHeight, t.scrollWidth - t.clientWidth, ...boxes];
      });
    const seen = [];
    for (const ms of [0, 100, 149, 300, 499, 659]) {
      await goTo(editor, ms);
      seen.push(await size());
    }
    await finish(editor);
    await isWhole(editor);
    const after = await size();
    expect(after.slice(0, 2)).toEqual([0, 0]);
    for (const s of seen) expect(s).toEqual(after);
  });

test('a window that changes size during the effect leaves nothing dimmed or twice', async ({ editor }) => {
  const { page } = editor;
  await openEmpty(editor);
  await moving(editor);
  await choose(editor, CLOUD_NAMES[2]);
  await expect(copies(editor)).toHaveCount(11);
  await goTo(editor, 200);
  // some types leave during it
  await page.setViewportSize({ width: 1440, height: 500 });
  await expect(page.locator('#toolbar [data-kind=s3]')).toBeHidden();
  await finish(editor);
  await page.setViewportSize({ width: 1440, height: 1000 });
  await expect(page.locator('#toolbar [data-kind=s3]')).toBeVisible();
  await isWhole(editor);
  // and some come back during it, whole
  await page.setViewportSize({ width: 1440, height: 500 });
  await expect(page.locator('#toolbar [data-kind=s3]')).toBeHidden();
  await choose(editor, CLOUD_NAMES[1]);
  await goTo(editor, 200);
  await page.setViewportSize({ width: 1440, height: 1000 });
  await expect(page.locator('#toolbar [data-kind=storage]')).toBeVisible();
  expect((await effect(editor)).map(([k]) => k)).not.toContain('storage');
  await finish(editor);
  await isWhole(editor);
});

test('with the toolbar out of the page during the effect, nothing is left', async ({ editor }) => {
  await openEmpty(editor);
  await moving(editor);
  await choose(editor, CLOUD_NAMES[2]);
  await expect(copies(editor)).toHaveCount(11);
  await editor.button('Code only').click();
  await expect(selector(editor)).toBeHidden();
  await finish(editor);
  await editor.button('Side by side').click();
  await isWhole(editor);
});
