// What the browser keeps from one visit to the next: the drawings and the choices saved by version 50 open the same, and a
// storage that is blocked, full or has something else in it stops nothing.
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { test, expect, model, TOOL } from '../../helpers.js';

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

test('with other values in the storage, the editor opens as for the first time', async ({ editor }) => {
  const { page } = editor;
  await visit(page, Object.fromEntries(Object.keys(LOCAL).map(key => [key, '{oops'])), { 'desenho-v1': 'gone' });
  await expect(page.locator('#title')).toHaveText('E-commerce Platform');
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await expect(page.locator('#style-menu [aria-checked=true]')).toHaveAttribute('data-style', 'sketch');
  await expect(page.locator('#clouds [aria-checked=true]')).toHaveAttribute('data-cloud', 'gcp');
});

// the text of an example may change from one version to the next. Whoever has the old one open has it as a drawing of
// their own: it opens as it was, and stays in the list when the new one opens
test('an example kept with the text of an older version opens the same, and is not lost', async ({ editor }) => {
  const { page } = editor,
    now = model('../../src/example/ecommerce'),
    old = now.replace('// Box.......: ', '// Box:        ');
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
