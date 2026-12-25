// The names of the styles on screen, and the room they take in the bar.
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { test, expect, waitDrawing, TOOL } from '../helpers.js';

const URL = pathToFileURL(path.join(TOOL, 'editor.html')).href;
const STYLES = ['sketch', 'c4', 'c4-classic'],
  NAMES = { en: ['Sketch', 'C4 Model', 'C4 Model Classic'], pt: ['Sketch', 'Modelo C4', 'Modelo C4 clássico'] };
const SHORT = 'a = system "Shop"\n';
// a step above the open level that is wider than a narrow screen, with spaces and without
const STEP = step => `a = system "${step}" {\n  b = service "B" {\n    c = component "C"\n  }\n}\n`;
const WORDS = STEP('The platform of the online shop, with its payments, orders and delivery'),
  WORD = STEP('PlatformOfTheOnlineShopWithItsPaymentsOrdersStockAndDeliveryServices');
const LONG = `title "The architecture of the whole digital bank of the group"
a = system "Online shop platform" {
  b = service "Payments API" {
    c = component "Card authorizer"
  }
}
`;

async function open(page, text) {
  await page.goto(URL);
  await page.locator('#code-toggle').click();
  await page.locator('#source').fill(text);
  await waitDrawing(page);
}

async function expectNames(page, names) {
  const buttons = page.locator('#styles button');
  await expect(buttons).toHaveText(names);
  for (const [i, name] of names.entries()) {
    await expect(buttons.nth(i)).toHaveAttribute('title', name);
    await expect(buttons.nth(i)).toHaveAccessibleName(name);
    await expect(buttons.nth(i)).toHaveAttribute('data-style', STYLES[i]);
  }
}

test('C4 Model Classic has the icon of C4 Model with the boxes filled', async ({ page }) => {
  await open(page, SHORT);
  const fills = style =>
    page.locator(`#styles [data-style="${style}"] rect`).evaluateAll(l => l.map(r => getComputedStyle(r).fill));
  expect(await fills('c4')).toEqual(Array(3).fill('none'));
  const color = await page.locator('#styles [data-style="c4-classic"]').evaluate(b => getComputedStyle(b).color);
  expect(await fills('c4-classic')).toEqual(Array(3).fill(color));
});

// how the bar is, and whether the names of the styles would cost it a line, or a cut of the name or of the path
const bar = page =>
  page.evaluate(() => {
    const [header, title, levels, styles, logo] = ['header', '#title', '#levels', '#styles', '#logo'].map(s =>
        document.querySelector(s),
      ),
      sizes = () => [
        header.offsetHeight,
        ...[title, levels].flatMap(e => [e.offsetHeight, e.scrollWidth - e.clientWidth]),
        document.documentElement.scrollWidth,
      ],
      icons = styles.classList.contains('icons'),
      shown = !logo.hidden,
      rect = e => e.getBoundingClientRect(),
      // what is past a side of the window, or has its text cut
      outsideNow = () =>
        [title, ...levels.children, ...header.querySelectorAll('button')]
          .filter(e => e.checkVisibility())
          .filter(e => {
            const r = rect(e);
            return r.left < -1 || r.right > innerWidth + 1 || (e.clientWidth && e.scrollWidth > e.clientWidth + 1);
          })
          .map(e => e.id || e.dataset.style || e.textContent.trim());
    logo.hidden = true;
    styles.classList.add('icons');
    const least = sizes();
    styles.classList.remove('icons');
    const fit = sizes().every((v, i) => (i ? v <= least[i] : v === least[i])) && !outsideNow().length;
    styles.classList.toggle('icons', icons);
    logo.hidden = !shown;
    const meet = (a, b) => a.left < b.right - 1 && a.right > b.left + 1 && a.top < b.bottom - 1 && a.bottom > b.top + 1,
      // the buttons of the bar, apart from the steps of the path
      others = [...header.querySelectorAll('button')].filter(b => !levels.contains(b) && b.checkVisibility());
    return {
      icons,
      fit,
      names: [...styles.querySelectorAll('span')].map(s => rect(s).width > 2),
      cut: [title, levels].filter(e => e.scrollWidth > e.clientWidth).map(e => e.id),
      under: [title, ...levels.children].filter(e => others.some(b => meet(rect(e), rect(b)))).map(e => e.textContent),
      over: document.documentElement.scrollWidth > innerWidth,
      outside: outsideNow(),
      logo: shown,
      height: header.offsetHeight,
    };
  });

const WIDTHS = [320, 360, 390, 455, 600, 768, 900, 1024, 1280, 1440];

for (const [language, locale] of [
  ['en', 'en-US'],
  ['pt', 'pt-BR'],
])
  test.describe(`in ${locale}`, () => {
    test.use({ locale });

    test('the styles have their names, also for the tooltip and the screen reader', async ({ editor: { page } }) => {
      await open(page, SHORT);
      await expectNames(page, NAMES[language]);
      expect((await bar(page)).names).toEqual([true, true, true]);
      for (const style of STYLES) {
        await page.locator(`#styles [data-style="${style}"]`).click();
        expect(await page.evaluate(() => localStorage.getItem('estilo-v1') || 'sketch')).toBe(style);
      }
    });

    for (const [name, text, level] of [
      ['a short name', SHORT, ''],
      ['a long name and a long path', LONG, 'n-a-b'],
      ['a long step above the open level', WORDS, 'n-a-b'],
      ['a long step with no spaces above the open level', WORD, 'n-a-b'],
    ])
      test(`the bar has room for ${name} at any width`, async ({ editor: { page } }) => {
        await open(page, text);
        await page.evaluate(hash => (location.hash = hash), level);
        if (level) await expect(page.locator('#levels button')).not.toHaveCount(0);
        const seen = {};
        // up and down again: the same width gives the same bar, whatever the one before it
        for (const width of [...WIDTHS, ...[...WIDTHS].reverse()]) {
          await page.setViewportSize({ width, height: 800 });
          await page.locator(`#styles [data-style="${STYLES[WIDTHS.indexOf(width) % 3]}"]`).click();
          await expect
            .poll(async () => {
              const b = await bar(page);
              return { cut: b.cut, under: b.under, over: b.over, outside: b.outside, asTheyFit: b.icons === !b.fit };
            }, `at ${width}`)
            .toEqual({ cut: [], under: [], over: false, outside: [], asTheyFit: true });
          const b = await bar(page);
          expect(b.names, `at ${width}`).toEqual(Array(3).fill(!b.icons));
          await expectNames(page, NAMES[language]);
          const now = [b.icons, b.logo, b.height];
          expect(now, `again at ${width}`).toEqual((seen[width] ??= now));
          if (width === 320) expect(b.icons).toBe(true);
          if (width === 1440 && !level) expect(b.icons).toBe(false);
        }
      });
  });

test('the names of the styles change with the language, with the page open', async ({ editor: { page } }) => {
  await open(page, SHORT);
  await expectNames(page, NAMES.en);
  await page.locator('#menu-button').click();
  await page.getByRole('menuitem', { name: 'Preferences', exact: true }).click();
  for (const [language, choice] of [
    ['pt', 'Português'],
    ['en', 'English'],
  ]) {
    await page.getByRole('menuitemradio', { name: choice, exact: true }).click();
    await expectNames(page, NAMES[language]);
    const b = await bar(page);
    expect(b.icons).toBe(!b.fit);
  }
});
