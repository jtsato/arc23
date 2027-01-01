// The logo of Arc23: the icon of the tab, and the button of the bar that goes to the Overview.
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { chromium } from 'playwright';
import { test, expect, TOOL } from '../../helpers.js';

const LOGO = fs.readFileSync(path.join(TOOL, 'src/assets/logo.svg'), 'utf8').trim();
const MODEL = `shop = system "Shop" {
  api = service "API" {
    core = component "Core"
  }
}
`;
const logo = editor => editor.button('Arc23: go to the Overview');
const viewBox = editor => editor.drawing.getAttribute('viewBox');

test('the icon of the tab and the one of the bar load, and are src/assets/logo.svg', async ({ editor }) => {
  await editor.open(MODEL);
  await expect(logo(editor)).toHaveAttribute('title', 'Arc23: go to the Overview');
  const sources = await editor.page.evaluate(() =>
    Promise.all(
      [document.querySelector('link[rel=icon]').href, document.querySelector('#logo img').src].map(async src => {
        const image = new Image();
        image.src = src;
        await image.decode();
        return { src, width: image.naturalWidth };
      }),
    ),
  );
  for (const { src, width } of sources) {
    expect(width).toBeGreaterThan(0);
    expect(decodeURIComponent(src.replace('data:image/svg+xml,', ''))).toBe(LOGO);
  }
  // as large as the other buttons of the bar
  const box = await logo(editor).boundingBox(),
    find = await editor.page.locator('#find').boundingBox();
  expect([box.width, box.height]).toEqual([find.width, find.height]);
});

// only over HTTP, and in the full Chromium, does the browser look for an icon
test('the page does not ask for favicon.ico', async () => {
  const asked = [],
    server = http.createServer((request, response) => {
      const url = request.url.split('?')[0],
        file = path.join(TOOL, url);
      if (url === '/favicon.ico') asked.push(request.headers.host.split(':')[0]);
      if (url === '/no-icon.html') return response.writeHead(200, { 'content-type': 'text/html' }).end('<p>x');
      if (!fs.existsSync(file)) return response.writeHead(404).end();
      const type = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript' }[path.extname(file)];
      response.writeHead(200, { 'content-type': type }).end(fs.readFileSync(file));
    });
  await new Promise(done => server.listen(0, '127.0.0.1', done));
  const { port } = server.address(),
    browser = await chromium.launch({ channel: 'chromium' });
  try {
    const context = await browser.newContext();
    await (await context.newPage()).goto(`http://127.0.0.1:${port}/editor.html`);
    // a page with no icon, opened after it in another origin, shows when the browser has had the time to ask
    await (await context.newPage()).goto(`http://localhost:${port}/no-icon.html`);
    await expect.poll(() => asked).toContain('localhost');
    expect(asked).toEqual(['localhost']);
  } finally {
    await browser.close();
    server.close();
  }
});

test('logo reveals the diagram in code-only at the root and in a deep level @browsers', async ({ editor }) => {
  await editor.page.setViewportSize({ width: 1440, height: 900 });
  await editor.open(MODEL);
  await editor.button('Code only').click();
  await logo(editor).click();
  await expect(editor.button('Side by side')).toHaveAttribute('aria-pressed', 'true');
  await expect(editor.drawing).toBeVisible();
  await editor.enter('Shop');
  await editor.enter('API');
  await editor.button('Code only').click();
  await logo(editor).click();
  await expect(editor.button('Side by side')).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(() => editor.level()).toBe('Overview');
  await expect(editor.drawing).toBeVisible();
});

test('the logo goes to the Overview from any level, and Back undoes it', async ({ editor }) => {
  await editor.open(MODEL);
  const overview = await viewBox(editor);
  await editor.page.evaluate(() => (location.hash = 'n-shop-api'));
  await expect.poll(() => editor.level()).toBe('Overview > Shop > API');
  await editor.button('Connect').click();
  await logo(editor).click();
  expect(await editor.level()).toBe('Overview');
  await expect(editor.button('Connect')).toHaveAttribute('aria-pressed', 'true');
  expect(await editor.text()).toBe(MODEL);
  await expect(editor.drawing).toHaveAttribute('viewBox', overview);
  await editor.page.goBack();
  await expect.poll(() => editor.level()).toBe('Overview > Shop > API');
});

test('on the Overview, the logo fits the drawing to the screen', async ({ editor }) => {
  await editor.open(MODEL);
  const fitted = await viewBox(editor);
  await editor.button('Zoom in').click();
  await expect(editor.drawing).not.toHaveAttribute('viewBox', fitted);
  await logo(editor).click();
  await expect(editor.drawing).toHaveAttribute('viewBox', fitted);
  expect(await editor.level()).toBe('Overview');
});

for (const key of ['Enter', 'Space'])
  test(`the logo is reached with Tab and pressed with ${key}`, async ({ editor }) => {
    await editor.open(MODEL);
    await editor.enter('Shop');
    await editor.page.locator('#menu-button').focus();
    await editor.page.keyboard.press('Tab');
    await expect(logo(editor)).toBeFocused();
    await expect(logo(editor)).toHaveCSS('outline-style', 'solid');
    await editor.page.keyboard.press(key);
    await expect.poll(() => editor.level()).toBe('Overview');
    // the bar was measured again, and the focus stayed
    await expect(logo(editor)).toBeFocused();
    // as with the Overview button of the path of levels, no box gets the focus
    await expect(editor.drawing.locator('.n:focus')).toHaveCount(0);
  });

test.describe('in Portuguese', () => {
  test.use({ locale: 'pt-BR' });
  test('the logo says where it goes', async ({ page }) => {
    await page.goto(new URL(`file:///${path.join(TOOL, 'editor.html').replace(/\\/g, '/')}`).href);
    const button = page.getByRole('button', { name: 'Arc23: ir para a Visão geral', exact: true });
    await expect(button).toHaveAttribute('title', 'Arc23: ir para a Visão geral');
  });
});

// whether the logo shows, and whether it should: beside it, the bar keeps its height, the name and the path are neither
// taller nor more cut than without it, and nothing gets wider than the screen
const room = editor =>
  editor.page.evaluate(() => {
    const logo = document.querySelector('#logo'),
      hidden = logo.hidden,
      sizes = () => [
        document.querySelector('header').offsetHeight,
        ...[document.querySelector('#levels'), ...document.querySelectorAll('#levels .level-step')]
          .flatMap(e => [e.offsetHeight, e.scrollWidth - e.clientWidth]),
        document.documentElement.scrollWidth,
      ];
    logo.hidden = true;
    const without = sizes();
    logo.hidden = false;
    const beside = sizes();
    logo.hidden = hidden;
    return {
      shown: !hidden,
      fits: beside.every((v, i) => (i ? v <= without[i] : v === without[i])),
      over: document.documentElement.scrollWidth > innerWidth,
    };
  });
const roomIsRight = editor =>
  expect
    .poll(async () => {
      const r = await room(editor);
      return r.shown === r.fits && !r.over;
    })
    .toBe(true);

const DEEP = `a = system "Online shop platform" {
  b = service "Payments API" {
    c = component "Card authorizer" {
      d = component "Fraud rules engine" {
        e = component "Score calculator" {
          f = component "F"
        }
      }
    }
  }
}
`;
for (const [name, text, level] of [
  ['a short name', MODEL, 'n-shop'],
  ['a long name', `title "The architecture of the whole digital bank of the group"\n${MODEL}`, 'n-shop-api'],
  ['a deep path of levels', DEEP, 'n-a-b-c-d-e'],
])
  test(`the logo shows only where there is room for it, with ${name}`, async ({ editor }) => {
    await editor.open(text);
    await editor.page.evaluate(hash => (location.hash = hash), level);
    await expect(editor.page.locator('#levels button')).not.toHaveCount(0);
    for (const width of [1920, 1440, 900, 390, 1440]) {
      await (width <= 860 ? editor.hideCode() : editor.showCode());
      await editor.page.setViewportSize({ width, height: 800 });
      await roomIsRight(editor);
      // with a short name there is room on any screen. Where the others have it depends on the fonts of the system, but on
      // a screen large enough
      if (name === 'a short name' || width === 1920 || (width === 1440 && name === 'a long name'))
        await expect(logo(editor)).toBeVisible();
    }
  });

for (const locale of ['en-US', 'pt-BR']) {
  test.describe(`breadcrumb geometry in ${locale}`, () => {
    test.use({ locale });
    test('long title, unbroken word and deep path stay readable across resize @browsers', async ({ editor }) => {
      const title = 'PlataformaDeArquiteturaComSistemasPagamentosOperacoesEIntegracoesMuitoLongas';
      await editor.page.goto(new URL(`file:///${path.join(TOOL, 'editor.html').replace(/\\/g, '/')}`).href);
      await editor.page.locator('#screen-both').click();
      await editor.page.locator('#source').fill(`title "${title}"\n${DEEP}`);
      await expect(editor.page.locator('#levels .level-step').first()).toHaveText(title);
      await editor.page.evaluate(() => (location.hash = 'n-a-b-c-d-e'));
      await expect.poll(() => editor.page.locator('#levels .level-step').count()).toBe(6);
      await expect(editor.page.locator('#levels .level-step').first()).toHaveText(title);
      await expect(editor.page.locator('#levels [aria-current="page"]')).toHaveText('Score calculator');
      for (const width of [390, 900, 390]) {
        await editor.page.setViewportSize({ width, height: 800 });
        await expect.poll(() => editor.page.locator('#levels').evaluate(nav => {
          const header = document.querySelector('header').getBoundingClientRect();
          return [...nav.querySelectorAll('.level-step, .level-current')].map(el => {
            const r = el.getBoundingClientRect();
            return r.width > 0 && r.height > 0 && r.left >= -1 && r.right <= innerWidth + 1 && r.top >= header.top && r.bottom <= header.bottom + 1 && el.scrollWidth <= el.clientWidth + 1 && el.scrollHeight <= el.clientHeight + 1;
          });
        })).toEqual(Array(6).fill(true));
        expect(await editor.page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
        if (width === 390)
          // in one step: the bar is made again when the screen changes size, and a name found before that has no height
          expect(await editor.page.evaluate(() => document.querySelector('#levels .level-step span').getBoundingClientRect().height)).toBeGreaterThan(30);
      }
    });
  });
}

test('a name that grows until there is no room hides the logo, and a shorter one brings it back', async ({ editor }) => {
  await editor.page.setViewportSize({ width: 900, height: 800 });
  await editor.open(MODEL);
  const seen = new Set();
  for (let words = 1; words <= 100 && seen.size < 2; words++) {
    const name = 'bank '.repeat(words).trim();
    await editor.write(`title "${name}"\n${MODEL}`);
    await expect(editor.page.locator('#levels .level-step').first()).toHaveText(name);
    await roomIsRight(editor);
    seen.add((await room(editor)).shown);
  }
  expect([...seen].sort(), 'it was shown and hidden').toEqual([false, true]);
  await editor.write(MODEL);
  await expect(logo(editor)).toBeVisible();
});
