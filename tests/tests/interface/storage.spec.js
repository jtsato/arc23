// What the browser keeps from one visit to the next: the drawings and the choices saved by version 50 open the same, and a
// storage that is blocked, full or has something else in it stops nothing.
import path from 'node:path';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { test, expect, model, TOOL, Editor } from '../../helpers.js';

// the model of New, as the tool has it
const require = createRequire(import.meta.url);
require(path.join(TOOL, 'src/examples/examples.js'));
const NEW = require(path.join(TOOL, 'src/namespace.js')).BLANK;

const URL_ = pathToFileURL(path.join(TOOL, 'editor.html')).href,
  SHOP = 'title "Loja"\nloja = system "Loja" {\n  api = fargate "API"\n}\n',
  BANK = 'title "Banco"\nbanco = system "Banco"\n',
  // as version 50 writes them. The keys and the format never change
  LOCAL = {
    'desenhos-v1': JSON.stringify([
      { i: 'mjo1shop', t: SHOP, n: 'loja.arc', q: 1766800000000 },
      { i: 'mjo1bank', t: BANK, n: 'architecture.arc', q: 1766700000000 },
    ]),
    'clouds-v1': '{"mjo1shop":"gcp","mjo1bank":""}',
    'estilo-v1': 'c4',
    'tema-v1': 'dark',
    'language-v1': 'pt',
    'animate-arrows-v1': 'off',
    'largura-v1': '55',
    'screen-mode-v1': 'both',
    'c4-arrows-v1': 'curved',
  };

const kept = page => page.evaluate(() => [{ ...localStorage }, { ...sessionStorage }]);

// opens the page with this in the storage. Only before its first load: what it writes then stays
// From an address, as in the site: in a page opened from the folder, Chromium on Linux may hand an empty storage to a reload
async function visit(page, local, session = {}) {
  await page.route('https://arc23.test/**', route =>
    route.fulfill({ path: path.join(TOOL, new URL(route.request().url()).pathname.slice(1)) }),
  );
  await page.addInitScript(
    ([local, session]) => {
      if (sessionStorage.getItem('test')) return;
      for (const [key, value] of Object.entries(local)) localStorage.setItem(key, value);
      for (const [key, value] of Object.entries({ ...session, test: 'set' })) sessionStorage.setItem(key, value);
    },
    [local, session],
  );
  await page.goto('https://arc23.test/editor.html');
}

test('the drawings, the recent ones and the choices of version 50 open the same', { tag: '@browsers' }, async ({ editor }) => {
  const { page } = editor;
  await visit(page, LOCAL, { 'desenho-v1': 'mjo1bank' });
  // the drawing of this tab, and not the last one used
  await expect(page.locator('#title')).toHaveText('Banco');
  await expect(editor.code).toHaveValue(BANK);
  await expect(page.locator('html')).toHaveAttribute('lang', 'pt-BR');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expect(page.locator('#style-menu [aria-checked=true]')).toHaveAttribute('data-style', 'c4');
  await expect(page.locator('#divider')).toHaveAttribute('aria-valuenow', '55');
  await expect(page.locator('#screen-both')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#clouds [aria-checked=true]')).toHaveAttribute('data-cloud', '');
  await page.locator('#menu-button').click();
  await page.locator('#menu-preferences').click();
  await expect(page.locator('#menu-animate')).toHaveAttribute('aria-checked', 'false');
  await expect(page.locator('#preferences [role=menuitemcheckbox]').nth(1)).toHaveAttribute('aria-checked', 'true');
  await expect(page.locator('#preferences [data-language][aria-checked=true]')).toHaveAttribute('data-language', 'pt');
  await page.keyboard.press('Escape');
  expect(await kept(page)).toEqual([LOCAL, { 'desenho-v1': 'mjo1bank', test: 'set' }]);

  // the other one, from the list, with its cloud
  await page.locator('#menu-recent').click();
  await expect(page.locator('#recent [data-recent] span')).toHaveText(['Banco', 'Loja']);
  await page.locator('#recent [data-recent=mjo1shop]').click();
  await expect(editor.code).toHaveValue(SHOP);
  await expect(page.locator('#clouds [aria-checked=true]')).toHaveAttribute('data-cloud', 'gcp');
  await page.reload();
  await expect(page.locator('#title')).toHaveText('Loja');
  expect(await kept(page)).toEqual([LOCAL, { 'desenho-v1': 'mjo1shop', test: 'set' }]);
});

test('each choice is kept with the key and the value of version 50', async ({ editor }) => {
  const { page } = editor;
  await visit(page, {});
  await page.locator('#style-button').click();
  await page.locator('#style-menu [data-style="c4"]').click();
  await page.locator('#theme').click();
  await page.locator('#screen-both').click();
  await page.locator('#divider').focus();
  await page.keyboard.press('ArrowRight');
  await page.locator('#cloud').click();
  await page.locator('#clouds [data-cloud=aws]').click();
  await page.locator('#menu-button').click();
  await page.locator('#menu-preferences').click();
  await page.locator('#menu-animate').click();
  await page.locator('#preferences [role=menuitemcheckbox]').nth(1).click();
  await page.locator('#preferences [data-language=pt]').click();
  await editor.code.fill(BANK);
  await editor.waitDrawing();
  const [local, session] = await kept(page),
    [{ q, ...drawing }, ...others] = JSON.parse(local['desenhos-v1']);
  expect(drawing).toEqual({ i: 'start', t: BANK, n: 'architecture.arc' });
  expect(typeof q).toBe('number');
  expect(others).toEqual([]);
  expect(session).toEqual({ 'desenho-v1': 'start', test: 'set' });
  delete local['desenhos-v1'];
  expect(+local['largura-v1']).toBeGreaterThan(20);
  delete local['largura-v1'];
  expect(local).toEqual({
    'clouds-v1': '{"start":"aws"}',
    'estilo-v1': 'c4',
    'tema-v1': 'dark',
    'language-v1': 'pt',
    // with the motion reduced, as in the tests, they start off
    'animate-arrows-v1': 'on',
    'screen-mode-v1': 'both',
    'c4-arrows-v1': 'curved',
  });
});

const transitions = async page => {
  await page.locator('#menu-button').click();
  await page.locator('#menu-preferences').click();
  return page.locator('#menu-transitions');
};

test('Transition animations starts on, and the choice stays for the next visit', { tag: '@browsers' }, async ({ editor }) => {
  const { page } = editor,
    saved = () => page.evaluate(() => localStorage.getItem('animate-transitions-v1'));
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await visit(page, {});
  await expect(await transitions(page)).toHaveAttribute('aria-checked', 'true');
  expect(await saved()).toBe(null);
  for (const [value, checked] of [
    ['off', 'false'],
    ['on', 'true'],
  ]) {
    await page.locator('#menu-transitions').click();
    await expect(page.locator('#menu-transitions')).toHaveAttribute('aria-checked', checked);
    expect(await saved()).toBe(value);
    await page.reload();
    await expect(await transitions(page)).toHaveAttribute('aria-checked', checked);
  }
});

test('Transition animations is on with another value in the storage, and with it blocked the choice counts until the page closes', async ({
  editor,
}) => {
  const { page } = editor;
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await visit(page, { 'animate-transitions-v1': '{oops' });
  await expect(await transitions(page)).toHaveAttribute('aria-checked', 'true');
  await page.addInitScript(() =>
    Object.defineProperty(window, 'localStorage', {
      get() {
        throw new DOMException('blocked', 'SecurityError');
      },
    }),
  );
  await page.reload();
  const option = await transitions(page);
  await expect(option).toHaveAttribute('aria-checked', 'true');
  await option.click();
  await expect(option).toHaveAttribute('aria-checked', 'false');
  await page.locator('#menu-button').click();
  await transitions(page);
  await expect(option).toHaveAttribute('aria-checked', 'false');
});

test('with other values in the storage, the editor opens as for the first time', async ({ editor }) => {
  const { page } = editor;
  await visit(page, Object.fromEntries(Object.keys(LOCAL).map(key => [key, '{oops'])), { 'desenho-v1': 'gone' });
  await expect(page.locator('#title')).toHaveText('My system');
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await expect(page.locator('#style-menu [aria-checked=true]')).toHaveAttribute('data-style', 'sketch');
  await expect(page.locator('#clouds [aria-checked=true]')).toHaveAttribute('data-cloud', '');
});

// the text of an example may change from one version to the next. Whoever has the old one open has it as a drawing of
// their own: it opens as it was, and stays in the list when the new one opens
test('an example kept with the text of an older version opens the same, and is not lost', async ({ editor }) => {
  const { page } = editor,
    now = model('../../src/example/ecommerce'),
    old = now.replace('// Element...: ', '// Box:        ');
  expect(old).not.toBe(now);
  await visit(page, { 'desenhos-v1': JSON.stringify([{ i: 'old', t: old, n: 'architecture.arc', q: 1766800000000 }]) });
  await expect(editor.code).toHaveValue(old);
  await editor.menu('Examples', 'E-commerce');
  await expect(editor.code).toHaveValue(now);
  await page.locator('#menu-button').click();
  await page.locator('#menu-recent').click();
  await expect(page.locator('#recent [data-recent]')).toHaveCount(2);
  await page.locator('#recent [data-recent=old]').click();
  await expect(editor.code).toHaveValue(old);
});

// the examples of version 98 said Box in their help. One that nobody changed is still only an example: opening it again
// keeps it, and it takes no place in the list
for (const [what, help] of [
  ['of today', '// Element...: '],
  ['with the help of version 98', '// Box.......: '],
])
  test(`an example ${what} that nobody changed is known as one`, async ({ editor }) => {
    const { page } = editor,
      now = model('../../src/example/ecommerce'),
      text = now.replace('// Element...: ', help);
    expect(text).toContain(help);
    await visit(page, { 'desenhos-v1': JSON.stringify([{ i: 'mine', t: text, n: 'architecture.arc', q: 1766800000000 }]) });
    await expect(editor.code).toHaveValue(text);
    await editor.menu('Examples', 'E-commerce');
    await expect(editor.toast).toBeVisible();
    await expect(editor.code).toHaveValue(text);
    expect(await texts(page)).toEqual([text]);
    await editor.menu('New');
    await expect(editor.code).toHaveValue(NEW);
    expect(await texts(page)).toEqual([NEW]);
  });

for (const [what, script] of [
  [
    'blocked',
    () => {
      for (const name of ['localStorage', 'sessionStorage'])
        Object.defineProperty(window, name, {
          get() {
            throw new DOMException('blocked', 'SecurityError');
          },
        });
    },
  ],
  [
    'full',
    () => {
      Storage.prototype.setItem = () => {
        throw new DOMException('full', 'QuotaExceededError');
      };
    },
  ],
])
  test(`with the storage ${what}, everything works until the page closes`, { tag: '@browsers' }, async ({ editor }) => {
    const { page } = editor;
    await page.addInitScript(script);
    await page.goto(URL_);
    await editor.showCode();
    await editor.code.fill(SHOP);
    await editor.waitDrawing();
    await page.locator('#theme').click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await page.locator('#cloud').click();
    await page.locator('#clouds [data-cloud=azure]').click();
    await editor.menu('New');
    await expect(editor.toast).toContainText('This browser could not save the drawing.');
    await page.locator('#menu-button').click();
    await page.locator('#menu-preferences').click();
    await page.locator('#preferences [data-language=pt]').click();
    await page.keyboard.press('Escape');
    await page.locator('#menu-recent').click();
    // the ones of this visit are in memory, each with its cloud
    await page.locator('#recent [data-recent]', { hasText: 'Loja' }).click();
    await expect(editor.code).toHaveValue(SHOP);
    await expect(page.locator('#clouds [aria-checked=true]')).toHaveAttribute('data-cloud', 'azure');
    await expect(page.locator('html')).toHaveAttribute('lang', 'pt-BR');
  });

// What follows is about never losing a drawing: with an error in it, in two tabs, and with a storage that fails
const SITE = 'https://arc23.test/editor.html',
  WRONG = SHOP + 'loja -> \n',
  title = editor => editor.page.locator('#title'),
  stored = page => page.evaluate(() => JSON.parse(localStorage.getItem('desenhos-v1') || '[]')),
  texts = async page => (await stored(page)).map(d => d.t),
  keptDrawings = (...drawings) => ({
    'desenhos-v1': JSON.stringify(drawings.map(([i, t], k) => ({ i, t, n: 'architecture.arc', q: 1766800000000 - k }))),
  });

// another tab of the same browser, with nothing put in its storage
const otherTab = async (editor, script) => {
  const page = await editor.page.context().newPage();
  await page.route('https://arc23.test/**', route =>
    route.fulfill({ path: path.join(TOOL, new URL(route.request().url()).pathname.slice(1)) }),
  );
  if (script) await page.addInitScript(script);
  await page.goto(SITE);
  return new Editor(page);
};
const openFile = (editor, text) =>
  editor.page.locator('#file').setInputFiles({ name: 'mine.arc', mimeType: 'text/plain', buffer: Buffer.from(text) });

// The first opening is New, and only when there is no drawing to open. EXAMPLE is what it was before version 79, and
// OLD_NEW the model that New had then
const EXAMPLE = model('../../src/example/ecommerce'),
  OLD_NEW = `title "My system"

user = person "User" "Uses the system"

main = system "My system" "What it solves" {
  site = web "Website" "System screens"
  db = database "Database" "What is stored"

  site -> db "Reads and writes data in" "SQL"
}

user -> main.site "Uses the system through" "HTTPS"
`;

for (const [what, local, session] of [
  ['nothing saved', {}],
  ['the shop of the first visit that nobody changed, which was never saved', {}, { 'desenho-v1': 'start' }],
  ['the last drawing of the list deleted', { 'desenhos-v1': '[]' }, { 'desenho-v1': 'gone' }],
])
  test(`with ${what}, the first opening is New, and nothing is saved until it changes`, async ({ editor }) => {
    const { page } = editor;
    await visit(page, local, session);
    await expect(editor.code).toHaveValue(NEW);
    await expect(title(editor)).toHaveText('My system');
    expect(await editor.titles()).toEqual(['External System', 'My system', 'User']);
    await editor.button('Menu').click();
    await page.keyboard.press('Escape');
    expect(await texts(page)).toEqual([]);
    // the first change makes it a drawing of the person
    await editor.write(NEW + '// mine\n');
    await page.reload();
    await expect(editor.code).toHaveValue(NEW + '// mine\n');
    expect(await texts(page)).toEqual([NEW + '// mine\n']);
  });

for (const [what, id, text] of [
  ['a drawing of the person', 'mine', BANK],
  ['the shop as it is in the examples', 'start', EXAMPLE],
  ['the shop with a change', 'start', EXAMPLE + '// mine\n'],
  ['the New of before, as it was', 'mine', OLD_NEW],
  ['the New of before, with a change', 'mine', OLD_NEW + '// mine\n'],
])
  for (const [tab, session] of [
    ['a new tab', {}],
    ['the same tab', { 'desenho-v1': id }],
    ['a tab with another drawing, deleted since', { 'desenho-v1': 'gone' }],
  ])
    test(`${tab} opens ${what} that was saved, and not New`, async ({ editor }) => {
      const { page } = editor,
        local = keptDrawings([id, text]);
      await visit(page, local, session);
      await expect(editor.code).toHaveValue(text);
      await editor.button('Menu').click();
      await page.keyboard.press('Escape');
      expect(await stored(page)).toEqual(JSON.parse(local['desenhos-v1']));
    });

for (const [what, text] of [
  ['as it was', OLD_NEW],
  ['with a change', OLD_NEW + '// mine\n'],
])
  test(`the New of before, ${what}, stays in the list when the one of now opens`, async ({ editor }) => {
    const { page } = editor;
    await visit(page, keptDrawings(['old', text]));
    await editor.menu('New');
    await expect(editor.code).toHaveValue(NEW);
    expect(await texts(page)).toEqual([NEW, text]);
    await editor.menu('Examples', 'E-commerce');
    await expect(editor.code).toHaveValue(EXAMPLE);
    expect(await texts(page)).toContain(text);
    await editor.button('Menu').click();
    await page.locator('#menu-recent').click();
    await page.locator('#recent [data-recent=old]').click();
    await expect(editor.code).toHaveValue(text);
  });

test('a list that cannot be read opens New, and stays as it was', async ({ editor }) => {
  const kept = keptDrawings(['start', SHOP], ['two', BANK]);
  await visit(editor.page, kept);
  const other = await otherTab(editor, () => {
    const read = Storage.prototype.getItem;
    Storage.prototype.getItem = function (key) {
      if (key === 'desenhos-v1') throw new DOMException('failed', 'UnknownError');
      return read.call(this, key);
    };
  });
  await expect(other.code).toHaveValue(NEW);
  await other.menu('New');
  await other.write(NEW + '// mine\n');
  expect(await stored(editor.page)).toEqual(JSON.parse(kept['desenhos-v1']));
});

test('two tabs in the first opening: the one that nobody changed takes nothing from the other', async ({ editor }) => {
  const { page } = editor;
  await visit(page, {});
  const idle = await otherTab(editor);
  await expect(idle.code).toHaveValue(NEW);
  await editor.write(NEW + '// mine\n');
  await idle.button('Menu').click();
  await idle.page.keyboard.press('Escape');
  expect(await texts(page)).toEqual([NEW + '// mine\n']);
  await idle.page.reload();
  await expect(idle.code).toHaveValue(NEW + '// mine\n');
});

test('the shop is still in the examples, and opens from the first opening', { tag: '@browsers' }, async ({ editor }) => {
  await visit(editor.page, {});
  await expect(editor.code).toHaveValue(NEW);
  await editor.openShop();
  await expect(editor.code).toHaveValue(EXAMPLE);
  await expect(title(editor)).toHaveText('E-commerce Platform');
  await editor.menu('New');
  await expect(editor.code).toHaveValue(NEW);
});

for (const theme of ['light', 'dark'])
  for (const [cloud, database] of [
    ['', 'database'],
    ['aws', 'rds'],
    ['azure', 'azuresql'],
    ['gcp', 'cloudsql'],
  ])
    test(`New opens whole in the ${theme} theme with ${cloud || 'no cloud'} in the toolbar`, async ({ editor }) => {
      const { page } = editor,
        choose = async () => {
          await page.locator('#cloud').click();
          await page.locator(`#clouds [data-cloud="${cloud}"]`).click();
        };
      await visit(page, { 'tema-v1': theme });
      const whole = async () => {
        await expect(editor.code).toHaveValue(NEW);
        await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
        expect(await editor.titles()).toEqual(['External System', 'My system', 'User']);
        await editor.enter('My system');
        const inside = ['API Gateway', 'BFF', 'Database A', 'Database B', 'External System', 'Mobile App', 'Service A', 'Service B', 'User', 'Web'];
        expect(await editor.titles()).toEqual(inside);
        await expect(editor.status).not.toHaveClass('error');
      };
      await choose();
      await whole();
      // New from another drawing, with the cloud chosen in both
      await editor.openShop();
      await choose();
      await editor.menu('New');
      await choose();
      await whole();
      await page.locator(`#toolbar [data-kind=${database}]`).click();
      await expect(editor.code).toHaveValue(new RegExp(`= ${database} `));
    });

test('a drawing with an error opens with its last valid drawing, and never the example', { tag: '@browsers' }, async ({ editor }) => {
  await visit(editor.page, keptDrawings(['one', SHOP]));
  await editor.write(WRONG);
  expect(await stored(editor.page)).toMatchObject([{ i: 'one', t: WRONG, v: SHOP }]);
  await editor.page.reload();
  await expect(editor.code).toHaveValue(WRONG);
  await expect(title(editor)).toHaveText('Loja');
  expect(await editor.titles()).toEqual(['Loja']);
  await expect(editor.status).toHaveClass('error');
  // the valid text is kept only while there is an error
  await editor.write(BANK);
  const [drawing] = await stored(editor.page);
  expect(Object.keys(drawing).sort()).toEqual(['i', 'n', 'q', 't']);
});

test('a file and a recent drawing with an error do not leave the previous drawing on the screen', async ({ editor }) => {
  await visit(editor.page, keptDrawings(['bank', BANK]));
  await openFile(editor, WRONG);
  await expect(editor.code).toHaveValue(WRONG);
  await expect(editor.drawing.locator('.n')).toHaveCount(0);
  await expect(editor.status).toHaveClass('error');
  await editor.write(SHOP);
  await editor.write(WRONG);
  await editor.menu('Open recent', /^Banco/);
  expect(await editor.titles()).toEqual(['Banco']);
  await editor.menu('Open recent', /^Loja/);
  await expect(editor.code).toHaveValue(WRONG);
  expect(await editor.titles()).toEqual(['Loja']);
});

for (const [what, first, mine] of [
  ['the example', null, SHOP],
  ['a drawing of the person', BANK + 'x = system "X"\nbanco -> x\n', BANK + 'a = web "A"\n'],
])
  for (const way of ['typing', 'dragging'])
    test(`${way} in a tab with an older text of ${what} keeps both`, async ({ editor }) => {
      const { page } = editor;
      await visit(page, { ...(first ? keptDrawings(['start', first]) : {}), 'clouds-v1': '{"start":"azure"}' });
      const old = await otherTab(editor);
      await editor.write(mine);
      if (way === 'typing') await old.write(SHOP + '// mine\n');
      else {
        const box = old.drawing.locator('.n').first(),
          b = await box.boundingBox();
        await old.drag(box, b.x + b.width / 2 + 300, b.y + b.height + 160);
        await old.waitDrawing();
      }
      const edited = await old.text(),
        list = await stored(page);
      expect(list.map(d => d.t)).toEqual([edited, mine]);
      expect(edited).not.toBe(first);
      expect(list[1].i).toBe('start');
      expect(list[0].i).not.toBe('start');
      await expect(old.toast).toHaveText('The drawing was also changed in another tab. Both versions are in Menu, Open recent.');
      expect(await page.evaluate(() => JSON.parse(localStorage.getItem('clouds-v1')))).toEqual({ start: 'azure', [list[0].i]: 'azure' });
      // each tab goes on with its own, and no more copies are made
      await old.write(edited + '// more\n');
      await page.reload();
      await old.page.reload();
      await expect(editor.code).toHaveValue(mine);
      await expect(old.code).toHaveValue(edited + '// more\n');
      expect((await stored(page)).length).toBe(2);
    });

test('an example that nobody changed does not go over the drawings of another tab', async ({ editor }) => {
  await visit(editor.page, {});
  const idle = await otherTab(editor);
  await editor.menu('New');
  await editor.write(BANK);
  await idle.button('Menu').click();
  await idle.page.keyboard.press('Escape');
  expect(await texts(editor.page)).toEqual([BANK]);
  const next = await otherTab(editor);
  await expect(next.code).toHaveValue(BANK);
});

test('a copy does not take the oldest drawing out of a full list, and the next New asks', async ({ editor }) => {
  const ten = Array.from({ length: 10 }, (_, k) => ['d' + k, `title "D${k}"\n`]);
  await visit(editor.page, keptDrawings(...ten));
  const old = await otherTab(editor);
  await editor.write('title "D0"\na = web "A"\n');
  await old.write('title "D0"\nb = web "B"\n');
  expect((await texts(editor.page)).length).toBe(11);
  const dialog = old.page.getByRole('dialog');
  await old.menu('New');
  await expect(dialog).toContainText('“D9” will be removed');
  await dialog.getByRole('button', { name: 'Remove and continue' }).click();
  await expect(dialog).toContainText('“D8” will be removed');
  await dialog.getByRole('button', { name: 'Cancel' }).click();
  expect((await texts(editor.page)).length).toBe(11);
});

test('what another tab changes while the question of the oldest waits is not lost', async ({ editor }) => {
  const ten = Array.from({ length: 10 }, (_, k) => ['d' + k, `title "D${k}"\n`]);
  await visit(editor.page, keptDrawings(...ten));
  const other = await otherTab(editor);
  await other.menu('Open recent', /^D9/);
  // the oldest is now D8, and the other tab opens and changes it while the question waits
  await editor.menu('New');
  const dialog = editor.page.getByRole('dialog');
  await expect(dialog).toContainText('“D8” will be removed');
  await other.menu('Open recent', /^D8/);
  await other.write('title "D8"\na = web "Mine"\n');
  await dialog.getByRole('button', { name: 'Remove and continue' }).click();
  await expect(dialog).toContainText('“D7” will be removed');
  await dialog.getByRole('button', { name: 'Remove and continue' }).click();
  await expect(dialog).toBeHidden();
  // the browser hides the dialog before it tells the page: the list is ready when the new drawing is open
  await expect(editor.code).toHaveValue(/^title "My system"/);
  const list = await texts(editor.page);
  expect(list).toContain('title "D8"\na = web "Mine"\n');
  expect(list).not.toContain('title "D7"\n');
  expect(list.length).toBe(10);
});

test('a storage that gives nothing when the page opens does not lose the drawings', async ({ editor }) => {
  await visit(editor.page, keptDrawings(['start', SHOP], ['two', BANK]));
  const late = await otherTab(editor, () => {
    const read = Storage.prototype.getItem;
    window.empty_ = true;
    Storage.prototype.getItem = function (key) {
      return window.empty_ && key === 'desenhos-v1' ? null : read.call(this, key);
    };
  });
  await expect(title(late)).toHaveText('My system');
  expect(await texts(editor.page)).toEqual([SHOP, BANK]);
  await late.page.evaluate(() => (window.empty_ = false));
  await late.write('title "Late"\n');
  expect((await texts(editor.page)).sort()).toEqual([SHOP, BANK, 'title "Late"\n'].sort());
});

test('what is not a list of drawings is kept apart before the first save', async ({ editor }) => {
  const broken = '[{"i":"one","t":"title';
  await visit(editor.page, { 'desenhos-v1': broken });
  await editor.write(BANK);
  expect(await texts(editor.page)).toEqual([BANK]);
  expect(await editor.page.evaluate(() => localStorage.getItem('desenhos-backup-v1'))).toBe(broken);
});

for (const way of ['reloading', 'closing'])
  test(`${way} right after typing keeps what was typed`, async ({ editor }) => {
    const { page } = editor;
    await visit(page, {});
    const other = await otherTab(editor);
    await editor.showCode();
    await editor.code.evaluate((e, text) => {
      e.value = text;
      e.dispatchEvent(new Event('input'));
    }, BANK);
    if (way === 'reloading') await page.reload();
    else await page.close({ runBeforeUnload: true });
    await expect.poll(() => texts(other.page)).toEqual([BANK]);
  });

test('leaving does not bring back a drawing deleted in another tab, unless it has something not saved', async ({ editor }) => {
  await visit(editor.page, keptDrawings(['shop', SHOP], ['bank', BANK]));
  const other = await otherTab(editor);
  await other.menu('Open recent', /^Banco/);
  const remove = async () => {
    await other.menu('Open recent');
    await other.page.getByRole('menuitem', { name: 'Delete Loja' }).click();
    await other.page.getByRole('dialog').getByRole('button', { name: 'Delete drawing' }).click();
    await expect.poll(() => texts(other.page)).toEqual([BANK]);
  };
  await remove();
  const hide = () => editor.page.evaluate(() => dispatchEvent(new Event('pagehide')));
  await hide();
  expect(await texts(other.page)).toEqual([BANK]);
  await editor.showCode();
  await editor.code.evaluate((e, text) => {
    e.value = text;
    e.dispatchEvent(new Event('input'));
    dispatchEvent(new Event('pagehide'));
  }, SHOP + '// mine\n');
  expect(await texts(other.page)).toEqual([SHOP + '// mine\n', BANK]);
});

test('with writes refused, the editor says so once and the browser asks before leaving, until it saves again', async ({ editor }) => {
  const { page } = editor,
    asks = () => page.evaluate(() => !dispatchEvent(new Event('beforeunload', { cancelable: true })));
  await visit(page, keptDrawings(['shop', SHOP]));
  await page.evaluate(() => {
    window.write_ = Storage.prototype.setItem;
    Storage.prototype.setItem = () => {
      throw new DOMException('full', 'QuotaExceededError');
    };
  });
  await editor.showCode();
  expect(await asks()).toBe(false);
  await editor.write(BANK);
  await expect(editor.toast).toContainText('This browser could not save the drawing.');
  expect(await asks()).toBe(true);
  await page.evaluate(() => (document.querySelector('#toast').hidden = true));
  await editor.write(BANK + 'a = web "A"\n');
  await expect(editor.toast).toBeHidden();
  // the list has the text of this tab, and not the older one of the browser
  await editor.button('Menu').click();
  await expect(page.locator('#recent [data-recent] span')).toHaveText(['Banco']);
  await page.keyboard.press('Escape');
  // back to what the browser has: nothing would be lost
  await editor.write(SHOP);
  expect(await asks()).toBe(false);
  await editor.write(BANK);
  // meanwhile another tab saved a drawing, which stays
  const other = await otherTab(editor);
  await other.menu('New');
  await other.write('title "Other"\n');
  await page.evaluate(() => (Storage.prototype.setItem = window.write_));
  await editor.write(BANK + '// saved\n');
  expect(await asks()).toBe(false);
  expect((await texts(page)).sort()).toEqual([BANK + '// saved\n', 'title "Other"\n'].sort());
});

test('a page replaced with its drawing open goes on with it, also out of the list', async ({ editor }) => {
  const { page } = editor;
  await page.addInitScript(
    ([text, bank]) => {
      window.claude = { hot: { data: { t: text, i: 'mine', n: 'mine.arc', s: null, level: '' } } };
      localStorage.setItem('desenhos-v1', bank);
    },
    [SHOP, keptDrawings(['bank', BANK])['desenhos-v1']],
  );
  await visit(page, {});
  await expect(editor.code).toHaveValue(SHOP);
  await editor.write(SHOP + '// more\n');
  expect((await stored(page)).map(d => [d.i, d.t])).toEqual([
    ['mine', SHOP + '// more\n'],
    ['bank', BANK],
  ]);
});

// the page replaced by a new version of the tool, with what the previous one gave it, over what the browser has now
const replaced = async (editor, data, kept) => {
  await editor.page.addInitScript(data => (window.claude = { hot: { data } }), { n: 'architecture.arc', level: '', ...data });
  await visit(editor.page, kept);
};

for (const [what, unknown] of [
  ['without', {}],
  ['with none in', { s: null }],
])
  test.describe(`a page replaced ${what} the text that it had saved`, () => {
    for (const id of ['start', 'mine'])
      test(`keeps the newer text of another tab, in the drawing ${id}`, async ({ editor }) => {
        await replaced(editor, { t: SHOP, i: id, ...unknown }, keptDrawings([id, BANK]));
        await expect(editor.code).toHaveValue(SHOP);
        const list = await stored(editor.page);
        expect(list.map(d => d.t)).toEqual([SHOP, BANK]);
        expect(list[1].i).toBe(id);
        await expect(editor.toast).toContainText('also changed in another tab');
        await editor.write(SHOP + '// more\n');
        expect(await texts(editor.page)).toEqual([SHOP + '// more\n', BANK]);
      });

    test('makes no copy when nobody else changed it', async ({ editor }) => {
      const kept = keptDrawings(['two', BANK], ['mine', SHOP]);
      await replaced(editor, { t: SHOP, i: 'mine', ...unknown }, kept);
      await expect(editor.code).toHaveValue(SHOP);
      expect(await stored(editor.page)).toEqual(JSON.parse(kept['desenhos-v1']));
      await editor.write(SHOP + '// more\n');
      expect((await stored(editor.page)).map(d => [d.i, d.t])).toEqual([['mine', SHOP + '// more\n'], ['two', BANK]]);
    });

    test('does not put an example that nobody changed in the list', async ({ editor }) => {
      const example = model('../../src/example/ecommerce');
      await replaced(editor, { t: example, i: 'start', ...unknown }, keptDrawings(['start', BANK]));
      await expect(editor.code).toHaveValue(example);
      expect(await texts(editor.page)).toEqual([BANK]);
      await expect(editor.toast).toBeHidden();
      await editor.write(SHOP);
      expect(await texts(editor.page)).toEqual([SHOP, BANK]);
    });
  });

test('with no room for the last valid text, the drawing with an error is saved without it', async ({ editor }) => {
  const { page } = editor,
    large = SHOP + '// ' + 'x'.repeat(20000) + '\n';
  await visit(page, {
    'desenhos-v1': JSON.stringify([
      { i: 'mine', t: large, n: 'architecture.arc', q: 2 },
      { i: 'two', t: WRONG, v: SHOP, n: 'architecture.arc', q: 1 },
    ]),
  });
  const limit = room =>
    page.evaluate(room => {
      window.write_ ||= Storage.prototype.setItem;
      Storage.prototype.setItem = function (key, value) {
        if (key === 'desenhos-v1' && value.length > room) throw new DOMException('full', 'QuotaExceededError');
        return window.write_.call(this, key, value);
      };
    }, room);
  const wrong = large + 'loja -> \n',
    size = l => JSON.stringify(l).length,
    entry = (i, t, v) => ({ i, t, n: 'architecture.arc', q: 1766800000000, ...(v ? { v } : {}) });
  // room for the one of this drawing, and not for the other: that one goes first
  await limit(size([entry('mine', wrong, large), entry('two', WRONG)]));
  await editor.write(wrong);
  expect((await stored(page)).map(d => [d.i, d.t, d.v])).toEqual([['mine', wrong, large], ['two', WRONG, undefined]]);
  await limit(25000);
  await editor.write(wrong + '\n');
  expect((await stored(page)).map(d => [d.i, d.t, d.v])).toEqual([['mine', wrong + '\n', undefined], ['two', WRONG, undefined]]);
  await expect(editor.toast).toBeHidden();
});

test('a list that the browser does not let be read is not written over', async ({ editor }) => {
  const { page } = editor;
  await visit(page, keptDrawings(['one', SHOP], ['two', BANK]));
  const other = await otherTab(editor, () => {
    const read = Storage.prototype.getItem;
    window.fails_ = true;
    Storage.prototype.getItem = function (key) {
      if (window.fails_ && key === 'desenhos-v1') throw new DOMException('failed', 'UnknownError');
      return read.call(this, key);
    };
  });
  await other.write('title "Late"\n');
  await expect(other.toast).toContainText('This browser could not save the drawing.');
  expect(await texts(page)).toEqual([SHOP, BANK]);
  await other.page.evaluate(() => (window.fails_ = false));
  await other.write('title "Late"\n// more\n');
  expect((await texts(page)).sort()).toEqual([SHOP, BANK, 'title "Late"\n// more\n'].sort());
});

test('a file equal to the newer text of another tab shows it, and keeps what this tab had not saved', async ({ editor }) => {
  const { page } = editor,
    newer = SHOP + '// newer\n',
    kept = JSON.stringify([{ i: 'one', t: SHOP, n: 'mine.arc', q: 1 }]);
  await visit(page, { 'desenhos-v1': kept });
  const idle = await otherTab(editor),
    typing = await otherTab(editor);
  await editor.write(newer);
  await openFile(idle, newer);
  await expect(idle.toast).toContainText('Opened');
  await expect(idle.code).toHaveValue(newer);
  expect((await stored(page)).map(d => [d.i, d.t])).toEqual([['one', newer]]);
  await typing.write(SHOP + '// typed\n');
  await openFile(typing, newer);
  await expect(typing.code).toHaveValue(newer);
  expect((await texts(page)).sort()).toEqual([newer, SHOP + '// typed\n'].sort());
});
