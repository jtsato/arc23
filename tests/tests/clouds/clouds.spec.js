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
const isCloud = (e, name) => expect(selector(e)).toHaveAccessibleName('Toolbar types: ' + name);
const newDrawing = async e => {
  await e.button('Menu').click();
  await e.menuItem('New').click();
};
const openFile = async (e, text) => {
  await e.page.locator('#file').setInputFiles({ name: 'other.arc', mimeType: 'text/plain', buffer: Buffer.from(text) });
};

// these start from New, kept as a drawing
const openEmpty = async (e, text) => {
  await e.open();
  await newDrawing(e);
  if (text) await e.write(text);
};

// and these from the shop, which is of GCP: the drawing keeps that cloud with another text
const openGcp = async (e, text) => {
  await e.open();
  await e.openShop();
  await e.write(text);
};

test.beforeEach(({ page }) => page.setViewportSize({ width: 1440, height: 1000 }));

// the four bars: the same position for the pair of each button
const BARS = [
  [
    '',
    'Cloud-agnostic',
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
];
const CLOUD_NAMES = ['Cloud-agnostic', 'Amazon Web Services (AWS)', 'Microsoft Azure', 'Google Cloud (GCP)'];

test('the four bars have eleven buttons of types, the pair of each one in the same position', async ({ editor }) => {
  await editor.page.setViewportSize({ width: 1440, height: 1100 });
  await openEmpty(editor);
  const names = () =>
    editor.page
      .locator('#toolbar button:visible')
      .evaluateAll(l => l.map(b => b.getAttribute('aria-label') || b.textContent));
  for (const [i, [, short, types]] of BARS.entries()) {
    await choose(editor, CLOUD_NAMES[i]);
    expect(await names()).toEqual(['Select', 'Hand', 'Connect', 'Toolbar types: ' + short, ...types, 'More types']);
  }
});

for (const [cloud, type] of [
  ['Cloud-agnostic', 'database'],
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

test('Client opens a row beside it, and Web and App add their type, keeping no choice', async ({ editor }) => {
  await openEmpty(editor);
  const button = client(editor),
    menu = editor.page.locator('#clients'),
    icon = () => button.locator('svg').innerHTML(),
    was = await icon();
  await expect(button).toHaveAccessibleName('Client');
  await expect(button).toHaveAttribute('aria-haspopup', 'menu');
  await button.click();
  await expect(button).toHaveAttribute('aria-expanded', 'true');
  await expect(menu.getByRole('menuitem')).toHaveText(['Web', 'App']);
  const [a, b] = [await button.boundingBox(), await menu.boundingBox()];
  expect(b.x).toBeGreaterThanOrEqual(a.x + a.width);
  expect(b.y).toBe(a.y);
  // the button closes it too
  await button.click();
  await expect(menu).toBeHidden();
  await button.click();
  await item(editor, 'App').click();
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

test('Client by keyboard: the arrows move, Enter chooses, Esc and Tab only close the row', { tag: '@browsers' }, async ({ editor }) => {
  await openEmpty(editor, 'a = system "A" {\n b = web "B"\n}\n');
  await editor.enter('A');
  const button = client(editor),
    menu = editor.page.locator('#clients'),
    press = key => editor.page.keyboard.press(key);
  await button.focus();
  await press('Enter');
  await expect(item(editor, 'Web')).toBeFocused();
  // both ways, around the ends
  for (const key of ['ArrowUp', 'ArrowDown', 'ArrowRight', 'ArrowRight', 'ArrowLeft', 'ArrowLeft', 'ArrowUp']) {
    const web = await item(editor, 'Web').evaluate(b => b === document.activeElement);
    await press(key);
    await expect(item(editor, web ? 'App' : 'Web')).toBeFocused();
  }
  await press('Home');
  await expect(item(editor, 'Web')).toBeFocused();
  await press('End');
  await expect(item(editor, 'App')).toBeFocused();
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
  await editor.openShop();
  await isCloud(editor, 'GCP');
  await newDrawing(editor);
  await isCloud(editor, 'Cloud-agnostic');
  await editor.write(GCP);
  await isCloud(editor, 'Cloud-agnostic');
  await editor.page.reload();
  await isCloud(editor, 'GCP');
  await newDrawing(editor);
  await isCloud(editor, 'Cloud-agnostic');
  await openFile(editor, model('store'));
  await isCloud(editor, 'GCP');
  await openFile(editor, 'a = system "A"\n');
  await isCloud(editor, 'Cloud-agnostic');
  await openFile(editor, 'a = fargate "A"\nb = rds "B"\nc = cloudrun "C"\n');
  await isCloud(editor, 'AWS');
  await openFile(editor, 'a = containerapps "A"\n');
  await isCloud(editor, 'Azure');
  await openFile(editor, 'a = fargate "A"\nb = containerapps "B"\n');
  await isCloud(editor, 'Cloud-agnostic');
});

test('the choice of the person stays with the drawing, also after a reload', async ({ editor }) => {
  await openEmpty(editor, GCP);
  await choose(editor, 'Cloud-agnostic');
  await editor.write(GCP + 'c = pubsub "C"\n');
  await isCloud(editor, 'Cloud-agnostic');
  await editor.page.reload();
  await isCloud(editor, 'Cloud-agnostic');
  // another drawing has its own, and going back brings the first one as it was left
  await newDrawing(editor);
  await choose(editor, 'Google Cloud (GCP)');
  await editor.button('Menu').click();
  await editor.menuItem('Open recent').click();
  await editor.page.locator('#recent button').nth(1).click();
  await isCloud(editor, 'Cloud-agnostic');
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
  await expect(headings).toHaveText(['Cloud-agnostic', 'AWS services', 'Azure services', 'GCP services']);
  await choose(editor, 'Google Cloud (GCP)');
  await expect(editor.page.locator('#types')).toBeHidden();
  await editor.button('More types').click();
  await expect(headings).toHaveText(['GCP services', 'Cloud-agnostic', 'AWS services', 'Azure services']);
  await editor.page.locator('#types-list [data-kind=database]').click();
  await expect(editor.code).toHaveValue(/= database /);
});

test('by keyboard: the row takes the focus, the arrows move, and Esc only closes it', async ({ editor }) => {
  await openEmpty(editor, 'a = system "A" {\n b = web "B"\n}\n');
  await editor.enter('A');
  await selector(editor).focus();
  await editor.page.keyboard.press('Enter');
  const item = name => editor.page.getByRole('menuitemradio', { name });
  await expect(item('Cloud-agnostic')).toBeFocused();
  await expect(item('Cloud-agnostic')).toHaveAttribute('aria-checked', 'true');
  await editor.page.keyboard.press('Escape');
  await expect(selector(editor)).toBeFocused();
  await expect(selector(editor)).toHaveAttribute('aria-expanded', 'false');
  expect(await editor.level()).toBe('Overview > A');
  await editor.page.keyboard.press('Enter');
  await expect(editor.page.locator('#clouds')).toHaveAttribute('aria-orientation', 'horizontal');
  // both ways, around the ends
  for (const [key, name] of [
    ['ArrowRight', CLOUD_NAMES[1]],
    ['ArrowDown', CLOUD_NAMES[2]],
    ['ArrowLeft', CLOUD_NAMES[1]],
    ['ArrowUp', CLOUD_NAMES[0]],
    ['ArrowLeft', CLOUD_NAMES[3]],
    ['ArrowRight', CLOUD_NAMES[0]],
    ['End', CLOUD_NAMES[3]],
    ['Home', CLOUD_NAMES[0]],
    ['ArrowDown', CLOUD_NAMES[1]],
  ]) {
    await editor.page.keyboard.press(key);
    await expect(item(name)).toBeFocused();
    // the whole name shows
    await expect(editor.page.locator('#tip')).toHaveText(name);
  }
  await editor.page.keyboard.press('Enter');
  await expect(selector(editor)).toBeFocused();
  await isCloud(editor, 'AWS');
  await editor.page.keyboard.press('Enter');
  await editor.page.keyboard.press('Tab');
  await expect(editor.page.locator('#clouds')).toBeHidden();
});

test('in Portuguese, with the names of the products as they are', async ({ editor }) => {
  await openEmpty(editor, GCP);
  await editor.button('Menu').click();
  await editor.menuItem('Preferences').click();
  await editor.page.getByRole('menuitemradio', { name: 'Português' }).click();
  await expect(selector(editor)).toHaveAccessibleName('Tipos da barra: Agnóstico de nuvem');
  await selector(editor).click();
  await expect(editor.page.locator('#clouds button')).toHaveText(['', 'AWS', 'Azure', 'GCP']);
  for (const [i, name] of ['Agnóstico de nuvem', ...CLOUD_NAMES.slice(1)].entries())
    await expect(editor.page.locator('#clouds button').nth(i)).toHaveAccessibleName(name);
  await editor.page.getByRole('menuitemradio', { name: 'Google Cloud (GCP)' }).click();
  await expect(editor.button('Cloud Run')).toBeVisible();
  await choose(editor, 'Agnóstico de nuvem');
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
            ['select', 'hand', 'connect', 'cloud', 'system', service, database, 'more'],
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
  await openGcp(editor, GCP);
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
  await isCloud(editor, 'Cloud-agnostic');
  await editor.write(GCP);
  await isCloud(editor, 'Cloud-agnostic');
});

test('a file with an error opens in Cloud-agnostic, and keeps it when the text is fixed', async ({ editor }) => {
  await openGcp(editor, GCP);
  await isCloud(editor, 'GCP');
  await openFile(editor, BROKEN);
  await isCloud(editor, 'Cloud-agnostic');
  await editor.write(GCP);
  await isCloud(editor, 'Cloud-agnostic');
});

test('a drawing with an error keeps the cloud chosen for it', async ({ editor }) => {
  await openEmpty(editor, BROKEN);
  await choose(editor, 'Google Cloud (GCP)');
  await editor.page.reload();
  await isCloud(editor, 'GCP');
  await newDrawing(editor);
  await isCloud(editor, 'Cloud-agnostic');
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
  await openGcp(editor, '');
  await editor.page.emulateMedia({ forcedColors: 'active' });
  await selector(editor).click();
  const after = (l, p) => l.evaluate((e, p) => getComputedStyle(e, '::after')[p], p);
  expect(
    await editor.page.locator('#clouds button').evaluateAll(l => l.map(b => [b.getAttribute('aria-checked'), getComputedStyle(b).borderTopWidth])),
  ).toEqual([
    ['false', '1px'],
    ['false', '1px'],
    ['false', '1px'],
    ['true', '2px'],
  ]);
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
      if (this.closest('#toolbar,.glow')) {
        a.pause();
        window.started_++;
      }
      return a;
    };
  });
};
const started = e => e.page.evaluate(() => window.started_);
// each icon of the toolbar that moves, in order: [button, whether it is the copy, delay, duration, opacity, transform, color,
// speed]. The times are rounded to a tenth
const effect = e =>
  e.page.evaluate(() =>
    [...document.querySelectorAll('#toolbar svg')].flatMap(i =>
      i.getAnimations().map(a => {
        const b = i.closest('button'),
          { delay, duration, easing } = a.effect.getTiming(),
          frames = a.effect.getKeyframes(),
          of = p => frames.map(k => k[p]).filter(v => v !== undefined).join();
        return [
          b.dataset.kind || b.id,
          !!i.closest('.old-icon'),
          Math.round(delay * 10) / 10,
          duration,
          of('opacity'),
          of('transform'),
          of('color'),
          [easing, ...frames.slice(0, -1).map(k => k.easing)].join(' '),
        ];
      }),
    ),
  );
// everything of the effect that is running: the icons, the light, the stars and the button of the cloud
const eachMove = (e, does, ms) =>
  e.page.evaluate(
    ([does, ms]) => {
      for (const a of document.querySelector('#canvas').getAnimations({ subtree: true }))
        if (a.effect.target.closest('#toolbar,.glow')) does === 'goTo' ? (a.currentTime = ms) : a[does]();
    },
    [does, ms],
  );
const goTo = (e, ms) => eachMove(e, 'goTo', ms);
const finish = e => eachMove(e, 'finish');
const copies = e => e.page.locator('#toolbar .old-icon');
const glow = e => e.page.locator('.glow');
const stars = e => e.page.locator('.star');
// nothing moves, and each type has a single icon, as it is without the effect
const isWhole = async e => {
  await expect(copies(e)).toHaveCount(0);
  await expect(glow(e)).toHaveCount(0);
  await expect(stars(e)).toHaveCount(0);
  await expect.poll(() => effect(e)).toEqual([]);
  expect(
    await e.page.locator(TYPES).evaluateAll(l =>
      l.map(b => {
        const { opacity, transform, color } = getComputedStyle(b.querySelector('svg')),
          normal = color === getComputedStyle(b).color && color === getComputedStyle(document.querySelector('[data-tool=more]')).color;
        return [b.querySelectorAll('svg').length, opacity, transform, normal].join();
      }),
    ),
  ).toEqual(Array(11).fill('1,1,none,true'));
};
// when the center of the light is at the middle of a button, of `n` buttons of 40 px
const passes = (i, n) => (620 * (i * 40 + 20 + 48)) / (n * 40 + 96);
const tenth = ms => Math.round(ms * 10) / 10;
const cascade = kinds =>
  kinds.flatMap((k, i) => {
    const delay = Math.max(0, passes(i, kinds.length) - 90);
    return [
      [k, true, tenth(delay), 150, '1,0', 'none,translateY(16px)', '', 'ease-in linear'],
      [
        k,
        false,
        tenth(delay + 70),
        420,
        '0,1,1',
        'translateY(-16px) scale(0.8),translateY(0px) scale(1.18),translateY(0px) scale(1)',
        'var(--tint),var(--tint)',
        'linear cubic-bezier(0.2, 0.8, 0.3, 1) ease-in-out',
      ],
    ];
  });
// the colors of each cloud, in the light and in the dark theme: of its name, its icons and its stars, and of its light
const COLORS = {
  '': [['#6a6a75', '#b9b9c4'], ['#a9a9b5', '#b9b9c4']],
  gcp: [['#1a7f3c', '#74dd90'], ['#3fce6b', '#74dd90']],
  aws: [['#b05100', '#ffa64d'], ['#ff9429', '#ffa64d']],
  azure: [['#007a87', '#55d6e4'], ['#1fc6d8', '#55d6e4']],
};
const rgb = hex => `rgb(${[1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)).join(', ')})`;
const THEMES = ['light', 'dark'];
const setTheme = async (e, theme) => {
  if ((await e.page.locator('html').getAttribute('data-theme')) !== theme) await e.page.locator('#theme').click();
  await expect(e.page.locator('html')).toHaveAttribute('data-theme', theme);
};
// the name, or the cloud of Cloud-agnostic, and the border of the button of the cloud, and its corner, at rest and away from the mouse
const buttonColors = e =>
  selector(e).evaluate(b => {
    const s = getComputedStyle(b);
    return [s.color, s.borderTopColor, s.borderLeftColor, getComputedStyle(b, '::after').backgroundColor];
  });
const NEUTRAL = [
  ['#1b1b1f', '#6a6a75'],
  ['#ededf0', '#b9b9c4'],
];
const colorsOf = (id, theme) => {
  const at = THEMES.indexOf(theme),
    [name, border] = id ? [COLORS[id][0][at], COLORS[id][0][at]] : NEUTRAL[at];
  return [name, border, border, name].map(rgb);
};
const AWS = ['person', 'system', 'client', 'fargate', 'rds', 'sqs', 'apigateway', 's3', 'redshift', 'dynamodb', 'external'];

for (const [from, id] of [
  ['Cloud-agnostic', ''],
  ['Google Cloud (GCP)', 'gcp'],
])
  test(`from ${from} to AWS, the eleven icons change one after the other, and only they`, { tag: '@browsers' }, async ({
    editor,
  }) => {
    await openEmpty(editor);
    await choose(editor, from);
    const icons = () => editor.page.locator(TYPES).evaluateAll(l => l.map(b => b.querySelector(':scope > svg').innerHTML)),
      old = await icons();
    await moving(editor);
    await choose(editor, CLOUD_NAMES[1]);
    const seen = await effect(editor);
    expect(seen).toEqual(cascade(await kinds(editor)));
    // 1.02 s up to the last star
    expect(await stars(editor).evaluateAll(l => l.map(i => i.getAnimations()[0].effect.getComputedTiming().endTime).at(-1))).toBeCloseTo(1021.3, 0);
    // each copy is of the icon that was there, and not of the new one, which changes in four of them from Cloud-agnostic
    expect(await copies(editor).evaluateAll(l => l.map(i => i.firstChild.innerHTML))).toEqual(old);
    expect((await icons()).filter((s, i) => s !== old[i])).toHaveLength(id ? 0 : 4);
    await finish(editor);
    await isWhole(editor);
  });

test('the effect ends by itself, with nothing left', { tag: '@browsers' }, async ({ editor }) => {
  await openEmpty(editor);
  await moving(editor);
  await choose(editor, CLOUD_NAMES[1]);
  // two icons in each button, the light, four stars and the button of the cloud
  expect(await started(editor)).toBe(28);
  await eachMove(editor, 'play');
  await isWhole(editor);
});

test('during the effect, the buttons are already the ones of the new cloud', async ({ editor }) => {
  await openEmpty(editor);
  await moving(editor);
  // a click on a type marks Select
  const names = async () => (await editor.page.locator('#toolbar').ariaSnapshot()).replace(/ \[pressed\]/g, '');
  await choose(editor, CLOUD_NAMES[1]);
  await expect(selector(editor)).toBeFocused();
  await goTo(editor, 200);
  const during = await names();
  for (const name of BARS[1][2]) await expect(editor.button(name)).toHaveCount(1);
  // the copy is there only for the eye: it is not read, takes no click, and the name is still the last of the button
  await expect(copies(editor)).toHaveCount(11);
  for (const copy of await copies(editor).all()) {
    await expect(copy).toHaveAttribute('aria-hidden', 'true');
    await expect(copy).toHaveCSS('pointer-events', 'none');
  }
  expect(await editor.page.locator(TYPES).evaluateAll(l => l.map(b => b.lastChild.textContent))).toEqual(BARS[1][2]);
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
  await editor.button('Select').focus();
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
  expect(await started(editor)).toBe(84);
  await isCloud(editor, 'GCP');
  await finish(editor);
  await isWhole(editor);
});

test('with reduced motion, the new icons only pass by the color of the cloud, all together', { tag: '@browsers' }, async ({ editor }) => {
  await openEmpty(editor);
  await moving(editor, 'reduce');
  await choose(editor, CLOUD_NAMES[1]);
  expect(await effect(editor)).toEqual(
    AWS.map(k => [k, false, 0, 700, '0,1,1,1', '', 'var(--tint),var(--tint),var(--tint)', 'linear linear linear linear']),
  );
  for (const none of [copies(editor), glow(editor), stars(editor)]) await expect(none).toHaveCount(0);
  // the button of the cloud has its new color at once
  expect(await started(editor)).toBe(11);
  expect(await buttonColors(editor)).toEqual(colorsOf('aws', 'light'));
  await finish(editor);
  await isWhole(editor);
  // the choice of the system is read at each change
  await editor.page.emulateMedia({ reducedMotion: 'no-preference' });
  await choose(editor, CLOUD_NAMES[3]);
  await expect(copies(editor)).toHaveCount(11);
});

test('Menu > Change cloud has the effect too', async ({ editor }) => {
  await openEmpty(editor, GCP);
  await choose(editor, CLOUD_NAMES[3]);
  await moving(editor);
  await editor.menu('Change the cloud of the drawing', /AWS/);
  await isCloud(editor, 'AWS');
  expect(await effect(editor)).toEqual(cascade(AWS));
  await finish(editor);
  await isWhole(editor);
});

test('Menu > Change cloud to Cloud-agnostic has the effect of Cloud-agnostic, with its colors', { tag: '@browsers' }, async ({ editor }) => {
  await openEmpty(editor, GCP);
  await choose(editor, CLOUD_NAMES[3]);
  await moving(editor);
  await editor.menu('Change the cloud of the drawing', /Cloud-agnostic/);
  await expect(editor.code).toHaveValue('a = service "A"\nb = database "B"\n');
  await isCloud(editor, 'Cloud-agnostic');
  expect(await effect(editor)).toEqual(cascade(await kinds(editor)));
  const [tint, light] = COLORS[''].map(c => rgb(c[0]));
  await expect(stars(editor)).toHaveCount(4);
  await expect(stars(editor).first()).toHaveCSS('background-color', tint);
  expect(await editor.page.locator('#canvas').evaluate(c => ['--cloud', '--cloud-glow'].map(p => c.style.getPropertyValue(p)))).toEqual(['', '']);
  expect(await glow(editor).locator('i').evaluate(i => getComputedStyle(i).backgroundImage)).toContain(light);
  await finish(editor);
  await isWhole(editor);
  await editor.page.mouse.move(0, 0);
  await selector(editor).evaluate(b => b.blur());
  expect(await buttonColors(editor)).toEqual(colorsOf('', 'light'));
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
  await editor.openShop();
  await isCloud(editor, 'GCP');
  await newDrawing(editor);
  await isCloud(editor, 'Cloud-agnostic');
  await openFile(editor, 'a = lambda "A"\n');
  await isCloud(editor, 'AWS');
  await choose(editor, CLOUD_NAMES[1]);
  await editor.menu('Preferences');
  await editor.page.getByRole('menuitemradio', { name: 'Português' }).click();
  await expect(selector(editor)).toHaveAccessibleName('Tipos da barra: AWS');
  expect(await started(editor)).toBe(0);
});

test('a drawing that opens during the effect ends it, also in Client', async ({ editor }) => {
  await openEmpty(editor);
  await moving(editor);
  await choose(editor, CLOUD_NAMES[1]);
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
    await choose(editor, CLOUD_NAMES[1]);
    const there = await kinds(editor);
    expect(await effect(editor)).toEqual(cascade(there));
    const size = () =>
      page.locator('#toolbar').evaluate(t => {
        const boxes = [t, ...t.querySelectorAll('button')].map(e => Object.values(e.getBoundingClientRect().toJSON()).join());
        return [t.scrollHeight - t.clientHeight, t.scrollWidth - t.clientWidth, ...boxes];
      });
    const seen = [];
    // the stars are fewer with the types, and stay in the toolbar with their light.
    const sparks = Math.min(4, Math.floor(there.length / 2));
    await expect(stars(editor)).toHaveCount(sparks);
    for (const ms of [0, 100, 149, 300, 499, 659, 900, 1015]) {
      await goTo(editor, ms);
      expect(
        await page.evaluate(() => {
          const r = document.querySelector('#toolbar').getBoundingClientRect();
          return [...document.querySelectorAll('.star,.glow')].filter(e => {
            const b = e.getBoundingClientRect();
            return b.left < r.left || b.top < r.top || b.right > r.right || b.bottom > r.bottom;
          }).length;
        }),
      ).toBe(0);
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
  await choose(editor, CLOUD_NAMES[1]);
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
  await choose(editor, CLOUD_NAMES[3]);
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
  await choose(editor, CLOUD_NAMES[1]);
  await expect(copies(editor)).toHaveCount(11);
  await editor.button('Code only').click();
  await expect(selector(editor)).toBeHidden();
  await finish(editor);
  await editor.button('Side by side').click();
  await isWhole(editor);
});

for (const theme of THEMES)
  test(`the light and the stars have the color of the cloud that comes, ${theme}`, { tag: '@browsers' }, async ({ editor }) => {
    const { page } = editor,
      at = THEMES.indexOf(theme);
    await openEmpty(editor);
    await choose(editor, CLOUD_NAMES[2]);
    await setTheme(editor, theme);
    await moving(editor);
    for (const [i, id] of ['', 'aws', 'azure', 'gcp'].entries()) {
      await choose(editor, CLOUD_NAMES[i]);
      const [tint, light] = COLORS[id].map(c => rgb(c[at]));
      // in the 1st, the 5th, the 8th and the 11th, at the right and at the left, 20 ms after the light
      expect(
        await stars(editor).evaluateAll(l =>
          l.map(s => {
            const b = s.parentElement,
              { delay, duration, easing } = s.getAnimations()[0].effect.getTiming(),
              { left, width, backgroundColor } = getComputedStyle(s);
            return [
              [...document.querySelectorAll('#toolbar [data-kind],#client')].indexOf(b),
              Math.round(delay * 10) / 10,
              duration,
              easing,
              parseFloat(left) > 20,
              width,
              backgroundColor,
            ];
          }),
        ),
      ).toEqual([0, 4, 7, 10].map((n, j) => [n, tenth(passes(n, 11) + 20), 460, 'ease-out', j % 2 === 0, '17px', tint]));
      // the light goes over the eleven buttons, and only over them, at one speed
      const band = await glow(editor).evaluate(g => {
        const i = g.firstChild,
          a = i.getAnimations()[0],
          { duration, easing } = a.effect.getTiming(),
          s = getComputedStyle(i),
          all = [...document.querySelectorAll('#toolbar [data-kind],#client')].map(b => b.getBoundingClientRect()),
          r = g.getBoundingClientRect(),
          middle = ms => {
            a.currentTime = ms;
            const b = i.getBoundingClientRect();
            return b.top + b.height / 2 - r.top;
          };
        return {
          over: [r.left - all[0].left, r.top - all[0].top, r.right - all[10].right, r.bottom - all[10].bottom].map(Math.round),
          how: [duration, easing, s.height, s.opacity, s.pointerEvents, getComputedStyle(g).overflow],
          image: s.backgroundImage,
          way: [0, 310, 619.99].map(middle).map(Math.round),
        };
      });
      expect(band.over).toEqual([0, 0, 0, 0]);
      expect(band.how).toEqual([620, 'linear', '96px', theme === 'light' ? '0.5' : '0.4', 'none', 'hidden']);
      expect(band.image).toContain(light);
      expect(band.way).toEqual([-48, 220, 488]);
      // half way, an icon is in the color of the cloud
      await goTo(editor, 70 + 210);
      await expect(page.locator('#toolbar [data-kind=person] > svg')).toHaveCSS('color', tint);
      await finish(editor);
      await isWhole(editor);
    }
  });

test('another theme in the middle of the effect leaves no wrong color', { tag: '@browsers' }, async ({ editor }) => {
  await openEmpty(editor);
  await moving(editor);
  await choose(editor, CLOUD_NAMES[3]);
  await goTo(editor, 280);
  const icon = editor.page.locator('#toolbar [data-kind=person] > svg');
  for (const theme of ['dark', 'light', 'dark']) {
    await setTheme(editor, theme);
    const tint = rgb(COLORS.gcp[0][THEMES.indexOf(theme)]);
    await expect(icon).toHaveCSS('color', tint);
    await expect(stars(editor).first()).toHaveCSS('background-color', tint);
  }
  await finish(editor);
  await isWhole(editor);
  expect(await buttonColors(editor)).toEqual(colorsOf('gcp', 'dark'));
});

test('in high contrast the icons change with no light, no star and no color', async ({ editor }) => {
  await openEmpty(editor);
  for (const reducedMotion of ['no-preference', 'reduce']) {
    await choose(editor, CLOUD_NAMES[3]);
    await editor.page.emulateMedia({ forcedColors: 'active' });
    await moving(editor, reducedMotion);
    await choose(editor, CLOUD_NAMES[1]);
    const seen = await effect(editor);
    expect(seen).toHaveLength(reducedMotion === 'reduce' ? 11 : 22);
    expect(seen.map(m => m[6]).join('')).toBe('');
    await expect(glow(editor)).toHaveCount(0);
    await expect(stars(editor)).toHaveCount(0);
    const [cloud, other] = await editor.page
      .locator('#cloud, #toolbar [data-tool=more]')
      .evaluateAll(l => l.map(b => getComputedStyle(b).color));
    expect(cloud).toBe(other);
    await finish(editor);
    await isWhole(editor);
    await editor.page.reload();
  }
});

for (const theme of THEMES)
  test(`the button of the cloud has the color of its cloud, ${theme}`, { tag: '@browsers' }, async ({ editor }) => {
    const { page } = editor,
      ids = ['', 'aws', 'azure', 'gcp'],
      kind = ['service', 'fargate', 'containerapps', 'cloudrun'],
      // at rest: neither the mouse nor the focus on it
      rest = async () => {
        await page.mouse.move(0, 0);
        await selector(editor).evaluate(b => b.blur());
      };
    await openEmpty(editor);
    await setTheme(editor, theme);
    // with no wait: only a change of cloud goes from one color to the other
    await moving(editor);
    for (const [i, id] of ids.entries()) {
      // the drawing of another cloud
      await openFile(editor, `a = ${kind[i]} "A"\n`);
      await isCloud(editor, BARS[i][1]);
      await rest();
      expect(await buttonColors(editor), `${id}, another drawing`).toEqual(colorsOf(id, theme));
      expect(await started(editor)).toBe(0);
    }
    // the page that opens
    for (const [i, id] of ids.entries()) {
      await choose(editor, CLOUD_NAMES[i]);
      await page.reload();
      await isCloud(editor, BARS[i][1]);
      await rest();
      expect(await buttonColors(editor), `${id}, the page`).toEqual(colorsOf(id, theme));
    }
    // a change of cloud, from the color there was to the new one, in 300 ms
    await moving(editor);
    for (const [i, id] of ids.entries()) {
      const before = await buttonColors(editor);
      await choose(editor, CLOUD_NAMES[i]);
      await rest();
      expect(
        await selector(editor).evaluate(b => b.getAnimations().map(a => a.effect.getTiming().duration)),
        id,
      ).toEqual([300]);
      expect(await buttonColors(editor), `${id}, at the start`).toEqual(before);
      await goTo(editor, 300);
      expect(await buttonColors(editor), `${id}, at the end`).toEqual(colorsOf(id, theme));
      await finish(editor);
    }
  });

for (const theme of THEMES)
  test(`the name of the cloud is easy to read in every state of its button, ${theme}`, async ({ editor }) => {
    const { page } = editor;
    await openEmpty(editor);
    await setTheme(editor, theme);
    // the contrast of the name with what is behind it, which is of the button or of the toolbar
    const contrast = (button = selector(editor)) =>
      button.evaluate(b => {
        const light = c =>
            c
              .match(/[\d.]+/g)
              .slice(0, 3)
              .map(v => v / 255)
              .map(v => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
              .reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0),
          own = getComputedStyle(b).backgroundColor,
          behind = /, 0\)$/.test(own) ? getComputedStyle(document.querySelector('#toolbar')).backgroundColor : own,
          [x, y] = [light(getComputedStyle(b).color), light(behind)].sort((p, q) => q - p);
        return (x + 0.05) / (y + 0.05);
      });
    for (const [i, name] of CLOUD_NAMES.entries()) {
      await choose(editor, name);
      const seen = {},
        look = async state => (seen[state] = await contrast());
      await page.mouse.move(0, 0);
      await selector(editor).evaluate(b => b.blur());
      await look('normal');
      await selector(editor).hover();
      await look('mouse');
      await page.mouse.move(0, 0);
      await selector(editor).focus();
      await look('focus');
      await selector(editor).press('Enter');
      await expect(selector(editor)).toHaveAttribute('aria-expanded', 'true');
      await look('open');
      // open, it is as before: with the color of what is selected
      expect(await buttonColors(editor)).toEqual(
        [...(theme === 'light' ? ['#1467b8', '#dcdce2', '#dcdce2', '#1467b8'] : ['#6db3f2', '#3a3a42', '#3a3a42', '#6db3f2'])].map(rgb),
      );
      await selector(editor).hover();
      await look('open, mouse');
      // the names in the row, at rest, under the mouse and with the focus
      const options = page.locator('#clouds button');
      await page.mouse.move(0, 0);
      for (const [j, option] of (await options.all()).entries()) {
        const at = `row, ${CLOUD_NAMES[j]}`;
        seen[at] = await contrast(option);
        await option.hover();
        seen[at + ', mouse'] = await contrast(option);
        await page.mouse.move(0, 0);
        await option.focus();
        seen[at + ', focus'] = await contrast(option);
      }
      await page.keyboard.press('Escape');
      for (const [state, c] of Object.entries(seen)) expect(c, `${BARS[i][1]}, ${state}`).toBeGreaterThanOrEqual(4.5);
    }
  });

const faces = e =>
  e.page.locator('#clouds button').evaluateAll(l =>
    l.map(b => {
      const s = getComputedStyle(b);
      return [b.textContent, b.querySelectorAll('svg').length, s.color, s.borderTopWidth, s.width, s.height].join();
    }),
  );
const apart = (a, b) => a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y;
const within = (a, w, h) => a.x >= 0 && a.y >= 0 && a.x + a.width <= w && a.y + a.height <= h;

for (const theme of THEMES)
  for (const [width, height] of [
    [1440, 900],
    [1024, 768],
    // so low that the name goes over the row
    [1440, 280],
    [390, 844],
    [320, 480],
  ])
    test(`the row of clouds, ${theme}, at ${width} x ${height}: beside its button, on the screen, each cloud with its face`, async ({
      editor,
    }) => {
      const { page } = editor,
        row = page.locator('#clouds'),
        options = row.locator('button'),
        tip = page.locator('#tip');
      let chosen = 0;
      await openEmpty(editor);
      await setTheme(editor, theme);
      if (width <= 860) await editor.hideCode();
      await page.setViewportSize({ width, height });
      await editor.painted();
      for (const [i, name] of CLOUD_NAMES.entries()) {
        await selector(editor).click();
        await page.mouse.move(0, 0);
        await expect(options).toHaveCount(4);
        // the short names, each in its color, and the simple cloud. The chosen one has the thicker border
        expect(await faces(editor)).toEqual(
          ['', 'aws', 'azure', 'gcp'].map((id, j) =>
            [id && BARS[j][1], id ? 0 : 1, colorsOf(id, theme)[0], j === chosen ? '2px' : '1px', '40px', '40px'].join(),
          ),
        );
        const box = await row.boundingBox(),
          button = await selector(editor).boundingBox(),
          bar = await page.locator('#toolbar').boundingBox();
        expect(within(box, width, height)).toBe(true);
        expect(apart(box, bar)).toBe(true);
        // beside the toolbar that stands, and under the one that lies down
        if (width > 860) expect(box.x - button.x - button.width).toBeLessThan(20);
        else expect(box.y - bar.y - bar.height).toBeLessThan(20);
        const tops = await options.evaluateAll(l => l.map(b => b.getBoundingClientRect().top));
        expect(new Set(tops).size).toBe(1);
        // the whole name, with the mouse, over no option
        for (const [j, option] of (await options.all()).entries()) {
          await expect(option).toHaveAccessibleName(CLOUD_NAMES[j]);
          await option.hover();
          await expect(tip).toHaveText(CLOUD_NAMES[j]);
          const t = await tip.boundingBox();
          expect(within(t, width, height)).toBe(true);
          for (const other of await options.all()) expect(apart(t, await other.boundingBox())).toBe(true);
        }
        await options.nth(i).click();
        await expect(row).toBeHidden();
        await expect(selector(editor)).toBeFocused();
        await isCloud(editor, BARS[i][1]);
        chosen = i;
      }
    });

test('the cloud that is already chosen only closes the row', { tag: '@browsers' }, async ({ editor }) => {
  await openEmpty(editor);
  await choose(editor, CLOUD_NAMES[1]);
  await moving(editor);
  await choose(editor, CLOUD_NAMES[1]);
  await expect(editor.page.locator('#clouds')).toBeHidden();
  await expect(selector(editor)).toBeFocused();
  await isCloud(editor, 'AWS');
  expect(await started(editor)).toBe(0);
});

test('a press outside closes the row, and so does Tab, which leaves from the button', { tag: '@browsers' }, async ({ editor }) => {
  await openEmpty(editor);
  const row = editor.page.locator('#clouds');
  await selector(editor).click();
  await editor.drawing.click({ position: { x: 400, y: 500 } });
  await expect(row).toBeHidden();
  await selector(editor).focus();
  await editor.page.keyboard.press('Enter');
  await editor.page.keyboard.press('Tab');
  await expect(row).toBeHidden();
  await expect(selector(editor)).toHaveAttribute('aria-expanded', 'false');
  await expect(editor.page.locator('#tip')).toBeHidden();
});

test.describe('with a finger', () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 } });

  test('the row opens and chooses with a tap, and a finger held on a cloud only shows its name', async ({ editor }) => {
    const { page } = editor;
    await openEmpty(editor);
    await editor.hideCode();
    await page.setViewportSize({ width: 390, height: 844 });
    await selector(editor).tap();
    const aws = page.locator('#clouds [data-cloud=aws]');
    await expect(aws).toBeVisible();
    const press = type => aws.dispatchEvent(type, { pointerType: 'touch', bubbles: true });
    await press('pointerdown');
    await expect(page.locator('#tip')).toHaveText(CLOUD_NAMES[1]);
    await press('pointerup');
    await expect(page.locator('#tip')).toBeHidden();
    // the click that ends the hold
    await aws.dispatchEvent('click', { detail: 1 });
    await isCloud(editor, 'Cloud-agnostic');
    await aws.tap();
    await expect(page.locator('#clouds')).toBeHidden();
    await isCloud(editor, 'AWS');
  });
});

for (const locale of ['en-US', 'pt-BR'])
  for (const theme of THEMES)
    for (const [width, height] of [
      [1440, 900],
      [1024, 768],
      // the toolbar lies down
      [700, 844],
      [480, 844],
    ])
      test.describe(`${locale}, ${theme}, ${width} x ${height}`, () => {
        test.use({ locale });

        test('the row of Client: beside its button, on the screen, each type with its icon and its name, none marked', async ({ page, editor }) => {
          await page.goto(pathToFileURL(path.join(TOOL, 'editor.html')).href);
          await setTheme(editor, theme);
          await page.setViewportSize({ width, height });
          await editor.painted();
          const row = page.locator('#clients');
          await client(editor).click();
          await page.mouse.move(0, 0);
          await expect(row).toHaveAttribute('aria-orientation', 'horizontal');
          await expect(row.getByRole('menuitem')).toHaveText(['Web', 'App']);
          await expect(row.locator('[aria-checked], [role=menuitemradio]')).toHaveCount(0);
          await expect(row.getByRole('menuitem').first()).toBeFocused();
          const look = await row.locator('button').evaluateAll(l =>
            l.map(b => {
              const s = getComputedStyle(b),
                r = b.getBoundingClientRect();
              return { top: r.top, height: r.height, color: s.color, border: s.borderTopColor, whole: b.scrollWidth <= b.clientWidth, icons: b.querySelectorAll('svg').length };
            }),
          );
          const ink = rgb(NEUTRAL[THEMES.indexOf(theme)][0]),
            rule = rgb(theme === 'light' ? '#dcdce2' : '#3a3a42');
          for (const b of look) expect(b).toEqual({ top: look[0].top, height: 40, color: ink, border: rule, whole: true, icons: 1 });
          const icons = await row.locator('svg').evaluateAll(l => l.map(i => i.innerHTML)),
            box = await row.boundingBox(),
            bar = await page.locator('#toolbar').boundingBox();
          expect(within(box, width, height)).toBe(true);
          expect(apart(box, bar)).toBe(true);
          // the name is written, so there is no tip to say it again
          await row.getByRole('menuitem', { name: 'App' }).hover();
          await expect(page.locator('#tip')).toBeHidden();
          await row.getByRole('menuitem', { name: 'App' }).click();
          await expect(row).toBeHidden();
          await expect(page.locator('#source')).toHaveValue(/= mobile "/);
          // the icons are the ones of the types
          await page.keyboard.press('Escape');
          await page.locator('#toolbar [data-tool=more]').click();
          expect(await page.locator('#types-list').locator('[data-kind=web] svg, [data-kind=mobile] svg').evaluateAll(l => l.map(i => i.innerHTML))).toEqual(icons);
        });
      });

for (const [locale, web, mobile] of [
  ['en-US', 'Web app', 'Mobile app'],
  ['pt-BR', 'Aplicativo web', 'Aplicativo de celular'],
])
  test.describe(`${locale}, on a phone`, () => {
    test.use({ locale });

    test('Client has no room, and More types has both types with their whole names, as the panel', async ({ page, editor }) => {
      await page.goto(pathToFileURL(path.join(TOOL, 'editor.html')).href);
      await page.setViewportSize({ width: 390, height: 844 });
      await expect(client(editor)).toBeHidden();
      await page.locator('#toolbar [data-tool=more]').click();
      await expect(page.locator('#types-list [data-kind=web] span')).toHaveText(web);
      await expect(page.locator('#types-list [data-kind=mobile] span')).toHaveText(mobile);
      await page.locator('#types-list [data-kind=mobile]').click();
      await expect(page.locator('#box-kind option:checked')).toHaveText(mobile);
      await expect(page.locator('#source')).toHaveValue(/= mobile "/);
    });
  });

// the two choices of a cloud say what each one changes: the types that the toolbar offers, or the drawing
for (const [language, button, title, menu, generic] of [
  ['en', 'Toolbar types: ', 'Types for new elements', 'Change the cloud of the drawing', 'Cloud-agnostic'],
  ['pt', 'Tipos da barra: ', 'Tipos para novos elementos', 'Trocar a nuvem do desenho', 'Agnóstico de nuvem'],
])
  test.describe(`the names of the two choices of a cloud, in ${language}`, () => {
    for (const [width, height] of [
      [1280, 800],
      [390, 844],
    ])
      test(`say what each one changes, whole, at ${width} px`, { tag: '@browsers' }, async ({ editor }) => {
        const { page } = editor,
          list = page.locator('#clouds');
        await page.setViewportSize({ width, height });
        await editor.open('a = system "A" {\n  b = lambda "B"\n}\n');
        await page.evaluate(l => document.querySelector(`[data-language=${l}]`).click(), language);
        // a text of the page, with all of it inside its element and the window
        const isWhole = async (place, text) => {
          await expect(place).toHaveText(text);
          await expect(place).toBeInViewport({ ratio: 1 });
          expect(await place.evaluate(e => e.scrollWidth - e.clientWidth)).toBeLessThanOrEqual(0);
        };
        for (const [id, face, name] of [
          ['', '', generic],
          ['aws', 'AWS', 'AWS'],
          ['azure', 'Azure', 'Azure'],
          ['gcp', 'GCP', 'GCP'],
        ]) {
          await selector(editor).click();
          await expect(list).toHaveAttribute('aria-label', title);
          await isWhole(list.locator('.popup-title'), title);
          // above the row, which stays beside the button or under it
          const at = await list.evaluate(l => {
            const [title, row, first, button] = ['.popup-title', '.popup-row', '[data-cloud]'].map(s => l.querySelector(s)).concat(document.querySelector('#cloud')).map(e => e.getBoundingClientRect());
            return { above: title.bottom <= row.top + 1, inRow: Math.abs(first.top - button.top) < 8, under: title.top > button.bottom };
          });
          expect(at).toMatchObject({ above: true, [width > 860 ? 'inRow' : 'under']: true });
          await list.locator(`[data-cloud="${id}"]`).click();
          await expect(selector(editor)).toHaveAccessibleName(button + name);
          // what the button shows is as before
          await expect(selector(editor)).toHaveText(face);
          await expect(selector(editor).locator('svg')).toHaveCount(face ? 0 : 1);
        }
        await page.locator('#menu-button').click();
        await isWhole(page.locator('#menu-cloud span'), menu);
        await expect(page.locator('#menu-cloud')).toBeEnabled();
      });
  });
