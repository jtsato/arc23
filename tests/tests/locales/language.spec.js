// The language of the screen: English by default, Portuguese from the browser or from the Preferences.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { test, expect, waitDrawing, TOOL } from '../../helpers.js';

const require = createRequire(import.meta.url),
  Arc23 = require(path.join(TOOL, 'src/index.js'));
for (const f of ['locales/en', 'locales/pt', 'examples/examples', 'locales/i18n']) require(path.join(TOOL, `src/${f}.js`));
const { pt } = Arc23.texts;

const URL = pathToFileURL(path.join(TOOL, 'editor.html')).href;
const MODEL =
  'title "Loja"\ncliente = person "Cliente"\nloja = system "Loja" {\n  site = web "Vitrine"\n  api = service "Pedidos"\n}\nbanco = database "Base"\ncliente -> loja.site "Compra"\nloja.site -> loja.api "Chama"\nloja.api -> banco "Grava"\n';

const language = page => page.evaluate(() => document.documentElement.lang);
const button = (page, name) => page.getByRole('button', { name, exact: true });
const item = (page, name) => page.getByRole('menuitem', { name, exact: true });

async function open(page, text = MODEL) {
  await page.goto(URL);
  await page.locator('#screen-both').click();
  await page.locator('#source').fill(text);
  await waitDrawing(page);
}

async function choose(page, name, preferences) {
  await page.locator('#menu-button').click();
  await item(page, preferences).click();
  await page.getByRole('menuitemradio', { name, exact: true }).click();
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
}

// what may show in English on the screen in Portuguese: names of the product, of styles, of types and of keys
const ALLOWED = [
  ...['Arc23', 'English', 'Português', 'Sketch', 'C4', 'Classic', 'GCP', 'Google', 'Amazon', 'Services', 'AWS', 'Microsoft', 'Azure', 'E-commerce', 'PNG', 'Excalidraw', 'draw.io', 'PostgreSQL'],
  ...['JSON/HTTPS', 'API', 'Gateway', 'Cache', 'Streaming', 'Worker', 'Web', 'Zoom', 'Menu', 'colors.js'],
  ...['Ctrl', 'Shift', 'Enter', 'Esc', 'Tab', 'Space', 'Delete'],
  ...Object.values(Arc23.PRODUCTS).map(p => p.name),
  Arc23.VERSION,
];

const words = t => (t.match(/\p{L}[\p{L}\d]*/gu) || []).map(w => w.toLowerCase()),
  KNOWN = new Set([...Object.values(pt).flat(), ...ALLOWED, MODEL].flatMap(t => words(t.replace(/\{\w+\}/g, ' '))));

for (const [locale, expected, undo] of [
  ['pt-BR', 'pt-BR', 'Desfazer'],
  ['pt-PT', 'pt-BR', 'Desfazer'],
  ['en-US', 'en', 'Undo'],
  ['fr-FR', 'en', 'Undo'],
])
  test.describe(`a browser in ${locale}`, () => {
    test.use({ locale });
    test('gets its language on the first visit', async ({ editor: { page } }) => {
      await page.goto(URL);
      expect(await language(page)).toBe(expected);
      await expect(button(page, undo)).toBeVisible();
      await expect(page.locator('body')).toBeVisible();
    });
  });

for (const saved of [null, 'en'])
  test(`a page in English is not hidden while its scripts come, with ${saved} chosen`, async ({ editor: { page } }) => {
    if (saved) await page.addInitScript(l => localStorage.setItem('language-v1', l), saved);
    let release;
    const wait = new Promise(r => (release = r));
    await page.route('http://arc23.test/**', async route => {
      const file = new globalThis.URL(route.request().url()).pathname.slice(1);
      if (file.endsWith('/i18n.js')) await wait;
      await route.fulfill({ path: path.join(TOOL, file) });
    });
    await page.goto('http://arc23.test/editor.html', { waitUntil: 'commit' });
    await expect(page.locator('#menu-button')).toBeVisible();
    release();
    await expect(page.locator('#title')).toHaveText('E-commerce Platform');
  });

test('a saved language that does not exist gives the one of the browser', async ({ editor: { page } }) => {
  await page.addInitScript(() => localStorage.setItem('language-v1', 'xx'));
  await page.goto(URL);
  expect(await language(page)).toBe('en');
  await expect(button(page, 'Undo')).toBeVisible();
});

test.describe('a browser in Portuguese', () => {
  test.use({ locale: 'pt-BR' });

  test('does not show the English texts before the translation', async ({ editor: { page } }) => {
    await page.addInitScript(() => {
      window.seen = [];
      new MutationObserver((_, observer) => {
        const item = document.getElementById('menu-new');
        if (!item) return;
        window.seen.push([item.textContent, document.documentElement.className]);
        if (item.textContent !== 'New') observer.disconnect();
      }).observe(document, { childList: true, subtree: true, characterData: true });
    });
    await page.goto(URL);
    const seen = await page.evaluate(() => window.seen);
    expect(seen.filter(([text, state]) => text === 'New' && state !== 'translating')).toEqual([]);
    await expect(page.locator('body')).toBeVisible();
    // the style sheet of the head, which holds the first paint, hides the page in that state
    await page.evaluate(() => (document.documentElement.className = 'translating'));
    await expect(page.locator('body')).toBeHidden();
  });

  // the editor served as a site, to hold one of its scripts and look at the page while it waits
  for (const held of ['page.js', 'start.js'])
    test(`shows no English while ${held} is on its way`, async ({ editor: { page } }) => {
      let release;
      const wait = new Promise(r => (release = r));
      await page.route('http://arc23.test/**', async route => {
        const file = new globalThis.URL(route.request().url()).pathname.slice(1);
        if (file.endsWith('/' + held)) await wait;
        await route.fulfill({ path: path.join(TOOL, file) });
      });
      await page.goto('http://arc23.test/editor.html', { waitUntil: 'commit' });
      // the page is shown as soon as the texts of the page are translated
      await page.waitForFunction(
        () => document.getElementById('menu-new')?.textContent === 'Novo' && !document.documentElement.className,
      );
      await expect(page.locator('body')).toBeVisible();
      const texts = await page.evaluate(() => {
        const found = [],
          walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
        for (let n = walk.nextNode(); n; n = walk.nextNode())
          if (!n.parentElement.closest('script') && n.parentElement.checkVisibility({ visibilityProperty: true }))
            found.push(n.textContent);
        for (const e of document.querySelectorAll('[title], [aria-label], [placeholder]'))
          for (const a of ['title', 'aria-label', 'placeholder']) found.push(e.getAttribute(a) || '');
        return found;
      });
      release();
      expect(texts.flatMap(words).filter(w => !KNOWN.has(w))).toEqual([]);
      await expect(page.locator('#title')).toHaveText('E-commerce Platform');
    });

  test('the choice made by hand wins over the browser', async ({ editor: { page } }) => {
    await page.goto(URL);
    await choose(page, 'English', 'Preferências');
    await expect(button(page, 'Undo')).toBeVisible();
    await page.reload();
    await expect(button(page, 'Undo')).toBeVisible();
    expect(await language(page)).toBe('en');
  });

  test('an error on a line shows in Portuguese, and follows the choice', async ({ editor: { page } }) => {
    await open(page, 'a = web "A"\na -> b\n');
    await expect(page.locator('#status')).toContainText('Linha 2: "b" não foi definido. Declare');
    await choose(page, 'English', 'Preferências');
    await expect(page.locator('#status')).toContainText('Line 2: "b" is not defined. Declare');
  });

  test('plurals', async ({ editor: { page } }) => {
    await open(page);
    await button(page, 'Selecionar').click();
    await page.locator('#drawing .n[data-id="banco"]').click();
    await expect(page.locator('#panel h2')).toHaveText('Propriedades');
    await expect(page.locator('#panel .what')).toHaveText('Caixa');
    await page.keyboard.press('Control+c');
    await expect(page.locator('#toast')).toHaveText(pt['msg.copied'][0].replace('{n}', 1));
    await page.locator('#drawing .n[data-id="cliente"]').click({ modifiers: ['Shift'] });
    await expect(page.locator('#panel .what')).toHaveText('2 caixas');
  });
});

test('an error that is a question ends in its question mark, with no period after it', async ({ editor: { page } }) => {
  // the others keep their period
  await open(page, 'a -> b');
  await expect(page.locator('#status')).toHaveText(/[^.?]\.$/);
  await open(page, 'x = system "X" {\n  api = service "A"\n}\ny = system "Y"\ny -> api');
  await expect(page.locator('#status')).toHaveText('Line 5: "api" is not in "Overview". Did you mean x.api?');
  await choose(page, 'Português', 'Preferences');
  await expect(page.locator('#status')).toHaveText('Linha 5: "api" não está em "Overview". Você quis dizer x.api?');
});

test('changing the language applies at once and keeps the work', async ({ editor }) => {
  const { page } = editor;
  await open(page);
  await button(page, 'Select').click();
  await editor.enter('Loja');
  await expect(page.locator('#levels [aria-current]')).toHaveText('Loja');
  await page.locator('#drawing .n[data-id="loja.api"]').click();
  // apart from what was written before, so that Undo takes only this change back
  await page.waitForTimeout(1000);
  await page.locator('#box-title').fill('Compras');
  await page.waitForTimeout(100);
  const code = await page.locator('#source').inputValue(),
    view = await page.locator('#drawing').getAttribute('viewBox');

  await page.locator('#menu-button').click();
  await item(page, 'Preferences').click();
  const english = page.getByRole('menuitemradio', { name: 'English', exact: true }),
    portuguese = page.getByRole('menuitemradio', { name: 'Português', exact: true });
  await expect(english).toHaveAttribute('aria-checked', 'true');
  await expect(portuguese).toHaveAttribute('aria-checked', 'false');
  // with the keyboard
  await portuguese.focus();
  await page.keyboard.press('Enter');
  await expect(portuguese).toHaveAttribute('aria-checked', 'true');
  await expect(english).toHaveAttribute('aria-checked', 'false');
  // the Menu stays open, translated
  await expect(page.getByRole('menuitem', { name: 'Voltar' }).or(item(page, 'Preferências')).first()).toBeVisible();
  expect(await language(page)).toBe('pt-BR');
  await expect(page.locator('#panel .what')).toHaveText('Caixa');
  await expect(page.locator('#box-title')).toHaveValue('Compras');
  await expect(page.locator('#levels [aria-current]')).toHaveText('Loja');
  await expect(page.locator('#levels .level-step').first()).toHaveAccessibleName('Visão geral: Loja');
  expect(await page.locator('#source').inputValue()).toBe(code);
  expect(await page.locator('#drawing').getAttribute('viewBox')).toBe(view);
  await button(page, 'Desfazer').click();
  await expect(page.locator('#source')).toHaveValue(MODEL);

  await page.reload();
  await expect(button(page, 'Desfazer')).toBeVisible();
});

test('a message on screen is written again in the other language', async ({ editor: { page } }) => {
  await open(page);
  await button(page, 'Connect').click();
  await expect(page.locator('#toast')).toHaveText('Click the source box, then the target box.');
  await page.locator('#menu-button').focus();
  await page.keyboard.press('ArrowDown');
  await item(page, 'Preferences').press('Enter');
  await page.getByRole('menuitemradio', { name: 'Português' }).press('Enter');
  await expect(page.locator('#toast')).toHaveText('Clique na caixa de origem e depois na de destino.');
});

test('a type is found by its name in either language and in the code', async ({ editor: { page } }) => {
  await page.goto(URL);
  for (const [preferences, more, search, name] of [
    [null, 'More types', 'Search types', 'Queue'],
    ['Preferences', 'Mais tipos', 'Buscar tipos', 'Fila'],
  ]) {
    if (preferences) await choose(page, 'Português', preferences);
    await button(page, more).click();
    for (const q of ['queue', 'fila', 'pubsub']) {
      await page.getByRole('combobox', { name: search }).fill(q);
      await expect(page.locator('#types-list button').first()).toBeVisible();
      if (q !== 'pubsub') await expect(page.locator('#types-list [data-kind=queue] span')).toHaveText(name);
    }
    await expect(page.locator('#types-list [data-kind=pubsub] span')).toHaveText('Pub/Sub');
    await button(page, more).click();
  }
});

test('the drawing, but for its invitation to click, the exports and the code are the same in both languages', async ({ editor: { page } }) => {
  await open(page);
  const results = async (menu, exportItem, png, excalidraw, copy) => {
    const run = async name => {
      await page.locator('#menu-button').click();
      await item(page, exportItem).click();
      await item(page, name).click();
    };
    const drawing = await page.locator('#drawing').innerHTML(),
      [download] = await Promise.all([page.waitForEvent('download'), run(png)]),
      image = fs.readFileSync(await download.path()).toString('base64');
    await run(excalidraw);
    // Excalidraw gets new ids and random seeds at each copy
    const scene = JSON.parse(await page.evaluate(() => navigator.clipboard.readText())).elements.map(e => [
      e.type,
      e.x,
      e.y,
      e.width,
      e.height,
      e.text,
    ]);
    await run(copy);
    return { drawing, image, scene, code: await page.evaluate(() => navigator.clipboard.readText()) };
  };
  const english = await results('Menu', 'Export', 'PNG image', 'Copy to Excalidraw', 'Copy model code');
  await choose(page, 'Português', 'Preferences');
  const portuguese = await results('Menu', 'Exportar', 'Imagem PNG', 'Copiar para o Excalidraw', 'Copiar código do modelo');
  // the invitation is a text of the screen, seen in the box and said in its name
  expect(english.drawing).toMatch(/>Open: \d+ parts</);
  expect(portuguese.drawing).toMatch(/>Abrir: \d+ partes</);
  expect(english.drawing).toMatch(/ aria-label="[^"]*, Open: \d+ parts"/);
  expect(portuguese.drawing).toMatch(/ aria-label="[^"]*, Abrir: \d+ partes"/);
  portuguese.drawing = portuguese.drawing
    .replace(/>Abrir: (\d+) parte(s?)</g, '>Open: $1 part$2<')
    .replace(/( aria-label="[^"]*, )Abrir: (\d+) parte(s?)"/g, '$1Open: $2 part$3"');
  expect(portuguese).toEqual(english);
});

for (const style of ['sketch', 'c4', 'c4-classic'])
  test(`in ${style}, a box with something inside invites to open it in the language of the screen`, async ({ editor }) => {
    const { page } = editor,
      texts = id => page.locator(`#drawing .n[data-id=${id}]`);
    await editor.open('one = system "One" {\n  a = web "A"\n}\nthree = system "Three" {\n  b = web "B"\n  c = web "C"\n  d = web "D"\n}\n', { style });
    await expect(texts('one')).toContainText('Open: 1 part');
    await expect(texts('three')).toContainText('Open: 3 parts');
    await page.evaluate(() => document.querySelector('[data-language=pt]').click());
    await expect(texts('one')).toContainText('Abrir: 1 parte');
    await expect(texts('one')).not.toContainText('partes');
    await expect(texts('three')).toContainText('Abrir: 3 partes');
    await expect(page.locator('#drawing')).not.toContainText('Open:');
    // whole, inside its box
    expect(
      await texts('three').evaluate(g => {
        const text = [...g.querySelectorAll('text, tspan')].filter(t => t.textContent.trim() === 'Abrir: 3 partes').at(-1).getBoundingClientRect(),
          box = g.querySelector('.hit, .shape, rect, path').getBoundingClientRect();
        return text.left > box.left && text.right < box.right && text.bottom < box.bottom;
      }),
    ).toBe(true);
    // the same click opens it
    await texts('three').click(await editor.point('Three'));
    await expect(page.locator('.level-step').last()).toHaveText('Three');
  });

test('no text of the screen is left in English', async ({ editor: { page } }) => {
  const unknown = new Set();
  // every text and attribute of the page, but the drawing, the code and the names of the types in the code
  const scan = async where => {
    const texts = await page.evaluate(() => {
      const skip = 'script, style, #drawing, #source, #highlight, #types-list small, kbd, #menu .keys',
        found = [];
      const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      for (let n = walk.nextNode(); n; n = walk.nextNode())
        if (!n.parentElement.closest(skip)) found.push(n.textContent);
      for (const e of document.querySelectorAll('[title], [aria-label], [placeholder]'))
        if (!e.closest('#drawing')) for (const a of ['title', 'aria-label', 'placeholder']) found.push(e.getAttribute(a) || '');
      found.push(...[...document.querySelectorAll('#overlay title')].map(e => e.textContent));
      return found;
    });
    for (const w of texts.flatMap(words)) if (!KNOWN.has(w)) unknown.add(`${where}: ${w}`);
  };

  await open(page);
  await choose(page, 'Português', 'Preferences');
  await scan('start');
  for (const submenu of ['Abrir recente', 'Exemplos', 'Exportar', 'Preferências']) {
    await page.locator('#menu-button').click();
    if (await item(page, submenu).isEnabled()) await item(page, submenu).click();
    await scan(submenu);
    await page.locator('#menu-button').click();
  }
  await button(page, 'Selecionar').click();
  await page.locator('#drawing .n[data-id="loja"]').click();
  await scan('system panel');
  await page.locator('#drawing .n[data-id="banco"]').click({ modifiers: ['Shift'] });
  await scan('panel of two boxes');
  await page.keyboard.press('Escape');
  // the arrow that leaves the person
  await page.locator('#source').evaluate(s => {
    s.focus();
    s.blur();
  });
  const point = await page
    .locator('#drawing .g[data-a="cliente"] .hit-path')
    .evaluate(h => {
      const q = h.getPointAtLength(h.getTotalLength() * 0.3).matrixTransform(h.getScreenCTM());
      return [q.x, q.y];
    });
  await page.mouse.click(...point);
  await expect(page.locator('#panel .what')).toHaveText('Conexão');
  await scan('connection panel');
  await page.keyboard.press('Escape');
  await page.locator('#drawing .n[data-id="loja"]').dblclick();
  await page.locator('#drawing .n[data-id="loja.api"]').click();
  await scan('inner box panel');
  await page.locator('#box-side').selectOption('below');
  await page.locator('#box-reference').selectOption('loja.site');
  await scan('panel with a position');
  await page.keyboard.press('Escape');
  await button(page, 'Mais tipos').click();
  await scan('types');
  await button(page, 'Mais tipos').click();
  await page.locator('#zoom-level').click();
  await scan('zoom menu');
  await page.keyboard.press('Escape');
  await page.locator('#auto-arrange').click();
  await expect(page.locator('#toast')).toContainText('voltou');
  await scan('message');
  await page.locator('#find').click();
  await scan('search');
  await page.locator('#search-input').fill('zzz');
  await scan('search with no result');
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await page.locator('#help').click();
  await scan('shortcuts');
  await page.locator('#shortcuts-close').click();
  for (const style of ['Modelo C4', 'Modelo C4 clássico']) {
    await page.locator('#style-button').click();
    await page.getByRole('menuitemradio', { name: style, exact: true }).click();
    await scan(style);
  }
  expect([...unknown]).toEqual([]);
});

for (const viewport of [
  { width: 1440, height: 900 },
  { width: 1024, height: 700 },
  { width: 390, height: 780 },
  { width: 320, height: 640 },
])
  test(`nothing is cut in Portuguese at ${viewport.width}x${viewport.height}`, async ({ editor: { page } }) => {
    await page.setViewportSize(viewport);
    await page.goto(URL);
    // buttons, items and titles whose text does not fit, and what goes out of the Menu and the dialogs. The toolbar
    // and the legend scroll on a narrow screen, in both languages
    const cut = () =>
      page.evaluate(() =>
        [...document.querySelectorAll('button, [role^="menuitem"], h2, h3, label, kbd, #legend b, #legend span')]
          .filter(e => e.offsetParent && !e.closest('#recent, #levels'))
          .filter(e => {
            const r = e.getBoundingClientRect(),
              outside = e.closest('#menu, dialog') && (r.left < -1 || r.right > innerWidth + 1);
            return (e.clientWidth && e.scrollWidth > e.clientWidth + 1) || outside;
          })
          .map(e => e.id || e.textContent.trim()),
      );
    const all = async () => {
      const found = [...(await cut())];
      await page.locator('#menu-button').click();
      found.push(...(await cut()));
      await page.locator('#menu-preferences').click();
      found.push(...(await cut()));
      await page.locator('#title').click({ force: true });
      await page.locator('#help').click();
      found.push(...(await cut()));
      await page.locator('#shortcuts-close').click();
      // the bar of the bottom is whole on the screen (under 360, it is already wider than the screen in English)
      if (innerWidth >= 360) expect((await page.locator('#controls').boundingBox()).x).toBeGreaterThanOrEqual(0);
      return found;
    };
    const innerWidth = viewport.width;
    // at 320 some keys of the list of shortcuts already pass the edge in English: Portuguese may not add to them
    const english = await all();
    if (viewport.width >= 360) expect(english).toEqual([]);
    await page.evaluate(() => localStorage.setItem('language-v1', 'pt'));
    await page.reload();
    const portuguese = await all();
    expect(portuguese.length, portuguese.join()).toBeLessThanOrEqual(english.length);
  });

for (const locale of ['en-US', 'pt-BR'])
  test.describe(`the list of shortcuts in ${locale}`, () => {
    test.use({ locale });
    for (const viewport of [
      { width: 1440, height: 900 },
      { width: 390, height: 780 },
    ])
      test(`keeps the keys inside their column at ${viewport.width}`, async ({ editor: { page } }) => {
        await page.setViewportSize(viewport);
        await page.goto(URL);
        await page.locator('#help').click();
        // each key ends where its row ends: not past it, and aligned with the others
        const off = await page.locator('#shortcuts-list p').evaluateAll(rows =>
          rows
            .map(p => [p.textContent, p.querySelector('span').lastElementChild.getBoundingClientRect().right, p])
            .map(([text, right, p]) => [text, Math.round(right - p.getBoundingClientRect().right)])
            .filter(([, past]) => Math.abs(past) > 1),
        );
        expect(off).toEqual([]);
      });

    // the window, its columns of groups from the left, each with its groups from the top, and what is wrong in them
    const measure = page =>
      page.locator('#shortcuts').evaluate(d => {
        const window = d.getBoundingClientRect(),
          groups = [...d.querySelectorAll('section')].map((s, i) => ({ i, r: s.getBoundingClientRect(), parts: s.getClientRects().length })),
          lefts = [...new Set(groups.map(g => Math.round(g.r.left)))].sort((a, b) => a - b),
          columns = lefts.map(x => groups.filter(g => Math.round(g.r.left) === x).sort((a, b) => a.r.top - b.r.top));
        return {
          wide: window.width > window.height,
          scrolls: d.scrollHeight > d.clientHeight,
          scrollsAside: d.scrollWidth > d.clientWidth,
          columns: columns.map(c => c.map(g => g.i)),
          split: groups.filter(g => g.parts > 1).length,
          gaps: columns.flatMap(c => c.slice(1).map((g, k) => Math.round(g.r.top - c[k].r.bottom))).filter(gap => gap < 0 || gap > 4),
          // a text or a key past the side of its group
          cut: groups.flatMap(({ i }) => {
            const s = d.querySelectorAll('section')[i],
              side = s.getBoundingClientRect(),
              range = document.createRange();
            return [...s.querySelectorAll('h3, p, kbd')]
              .filter(e => {
                range.selectNodeContents(e);
                const r = range.getBoundingClientRect();
                return r.left < side.left - 1 || r.right > side.right + 1;
              })
              .map(e => e.textContent);
          }),
        };
      });
    const RIGHT = { scrollsAside: false, split: 0, gaps: [], cut: [] };

    test('grows with the screen, in one to three columns with no space between the groups @browsers', async ({ editor: { page } }) => {
      await page.goto(URL);
      await page.locator('#help').click();
      for (const [width, height] of [[1440, 900], [1920, 1080], [2560, 1440]]) {
        await page.setViewportSize({ width, height });
        // Tools with File under it, Editing, and Navigation
        expect(await measure(page), `${width} x ${height}`).toEqual({ ...RIGHT, wide: true, scrolls: false, columns: [[0, 3], [1], [2]] });
      }
      const counts = [];
      for (const width of [1440, 1280, 1024, 979, 860, 768, 659, 390, 320]) {
        await page.setViewportSize({ width, height: 768 });
        const { columns, ...rest } = await measure(page);
        expect(rest, `${width}`).toMatchObject(RIGHT);
        counts.push(columns.length);
      }
      expect(counts).toEqual([3, 3, 3, 2, 2, 2, 1, 1, 1]);
      // a screen reader reads the groups in the order of always
      await expect(page.locator('#shortcuts-list section > h3')).toHaveText(
        locale === 'en-US' ? ['Tools', 'Editing', 'Navigation', 'File'] : ['Ferramentas', 'Edição', 'Navegação', 'Arquivo'],
      );
    });

    test('keeps the title and Close in sight when it scrolls @browsers', async ({ editor: { page } }) => {
      await page.setViewportSize({ width: 390, height: 780 });
      await page.goto(URL);
      await page.locator('#help').click();
      const list = page.locator('#shortcuts');
      expect(await list.evaluate(d => (d.scrollTop = d.scrollHeight) && d.scrollTop)).toBeGreaterThan(0);
      await expect(page.locator('#shortcuts-title')).toBeInViewport({ ratio: 1 });
      await expect(page.locator('#shortcuts-list p').last()).toBeInViewport({ ratio: 1 });
      await page.locator('#shortcuts-close').click();
      await expect(list).toBeHidden();
    });
  });

test('Portuguese names for screen modes', async ({ editor }) => {
  await editor.open('a = system "A" {\n b = service "B"\n}\n');
  await editor.menu('Preferences');
  await editor.page.getByRole('menuitemradio', { name: 'Português' }).click();
  await expect(editor.page.locator('#screen-code')).toHaveAccessibleName('Só o código');
  await expect(editor.page.locator('#screen-diagram')).toHaveAccessibleName('Só o desenho');
});
