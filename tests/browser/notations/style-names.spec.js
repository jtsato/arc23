// The names of the styles on screen, and the room they take in the bar.
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { test, expect, waitDrawing, TOOL } from '../../helpers.js';

const URL = pathToFileURL(path.join(TOOL, 'editor.html')).href;
const STYLES = ['sketch', 'c4', 'c4-classic'],
  NAMES = { en: ['Sketch', 'C4 Model', 'C4 Model Classic'], pt: ['Esboço', 'Modelo C4', 'Modelo C4 clássico'] };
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
  await page.locator('#screen-both').click();
  await page.locator('#source').fill(text);
  await waitDrawing(page);
}

async function expectNames(page, names) {
  await page.locator('#style-button').click();
  const buttons = page.locator('#style-menu [data-style]');
  await expect(buttons).toHaveText(names);
  for (const [i, name] of names.entries()) {
    await expect(buttons.nth(i)).toHaveAttribute('title', name);
    await expect(buttons.nth(i)).toHaveAccessibleName(name);
    await expect(buttons.nth(i)).toHaveAttribute('data-style', STYLES[i]);
  }
  await page.keyboard.press('Escape');
}

test('style menu keyboard focus, selection and forced-colors @browsers', async ({ page }) => {
  await open(page, SHORT);
  const trigger = page.locator('#style-button'), menu = page.locator('#style-menu');
  await trigger.focus();
  await page.keyboard.press('Enter');
  await expect(trigger).toHaveAttribute('aria-expanded', 'true');
  await expect(menu.locator('[aria-checked="true"]')).toBeFocused();
  await page.keyboard.press('End');
  await expect(menu.locator('[data-style="c4-classic"]')).toBeFocused();
  await page.keyboard.press('Home');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect(trigger).toBeFocused();
  await expect(trigger).toContainText('C4 Model');
  await page.emulateMedia({ forcedColors: 'active' });
  await trigger.click();
  await expect(menu.locator('[data-style="c4"]')).toHaveAttribute('aria-checked', 'true');
  await expect(menu.locator('[data-style="c4"]')).toBeFocused();
  expect(await menu.locator('[data-style="c4"]').evaluate(e => getComputedStyle(e, '::after').borderRightWidth)).not.toBe('0px');
  await page.keyboard.press('Escape');
  await expect(trigger).toBeFocused();
});

test('new bar controls expose visible keyboard focus and text contrast in normal and forced colors @browsers', async ({ page }) => {
  await open(page, SHORT);
  for (const [forcedColors, colorScheme] of [['none', 'light'], ['none', 'dark'], ['active', 'light'], ['active', 'dark']]) {
    await page.emulateMedia({ forcedColors, colorScheme });
    // the theme of the system does not change the one of the editor: its button does
    if ((await page.locator('html').getAttribute('data-theme')) !== colorScheme) await page.locator('#theme').click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', colorScheme);
    for (const selector of ['#style-button', '#screen-diagram', '#screen-both', '#screen-code', '#levels .level-step']) {
      // Test each screen-mode button while selected, then restore the diagram for the path.
      if (selector.startsWith('#screen-')) await page.locator(selector).click();
      if (selector.startsWith('#levels ')) await page.locator('#screen-both').click();
      const control = page.locator(selector).first();
      // in the code, Tab indents: Esc first lets it leave the field
      await page.keyboard.press('Escape');
      await page.keyboard.press('Tab');
      await control.focus();
      const info = await control.evaluate(el => {
        const style = getComputedStyle(el);
        const color = value => {
          const values = (value.match(/[\d.]+/g) || []).map(Number);
          return [values[0], values[1], values[2], values[3] ?? 1];
        };
        // Composite transparent backgrounds, rather than treating a translucent layer as opaque.
        const background = elements => {
          let rgb = [255, 255, 255];
          for (const element of elements.reverse()) {
            const [r, g, b, alpha] = color(getComputedStyle(element).backgroundColor);
            rgb = [r, g, b].map((v, i) => v * alpha + rgb[i] * (1 - alpha));
          }
          return rgb;
        };
        const lum = rgb => rgb.slice(0, 3).map(v => v / 255).map(v => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
        const contrast = (a, b) => (Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05);
        const ancestors = [];
        for (let node = el; node; node = node.parentElement) ancestors.push(node);
        const rect = el.getBoundingClientRect(), offset = parseFloat(style.outlineOffset), width = parseFloat(style.outlineWidth);
        // Sample outside the ring, not the focused button's own selected fill. The top
        // and bottom midpoints avoid rounded corners and expose clipping by the viewport.
        const x = (rect.left + rect.right) / 2;
        const points = [rect.top - offset - width - 1, rect.bottom + offset + width + 1];
        const surfaces = points.map(y => {
          if (x < 0 || x >= innerWidth || y < 0 || y >= innerHeight) return null;
          return background(document.elementsFromPoint(x, y).filter(node => node !== el && !el.contains(node)));
        });
        return { visible: el.matches(':focus-visible'), outline: style.outlineStyle, width, contrast: contrast(color(style.color), background(ancestors)), surfaces, focusContrast: surfaces.map(bg => bg && contrast(color(style.outlineColor), bg)) };
      });
      expect(info.visible, `${forcedColors} ${colorScheme} ${selector}`).toBe(true);
      expect(info.outline, `${forcedColors} ${colorScheme} ${selector}`).not.toBe('none');
      expect(info.width, `${forcedColors} ${colorScheme} ${selector}`).toBeGreaterThanOrEqual(2);
      expect(info.contrast, `${forcedColors} ${colorScheme} ${selector}`).toBeGreaterThanOrEqual(4.5);
      for (const [side, value] of info.focusContrast.entries()) {
        expect(value, `${forcedColors} ${colorScheme} ${selector} ${side ? 'bottom' : 'top'} surface ${JSON.stringify(info.surfaces[side])}`).not.toBeNull();
        expect(value, `${forcedColors} ${colorScheme} ${selector} ${side ? 'bottom' : 'top'} surface ${JSON.stringify(info.surfaces[side])}`).toBeGreaterThanOrEqual(3);
      }
    }
  }
});

test('selected screen mode remains distinguishable without focus in normal and forced colors @browsers', async ({ page }) => {
  await open(page, SHORT);
  for (const forcedColors of ['none', 'active']) {
    await page.emulateMedia({ forcedColors });
    await page.locator('#screen-code').click();
    await page.locator('#source').focus();
    const selected = await page.locator('#screen-code').evaluate(e => { const s = getComputedStyle(e); return [s.color, s.backgroundColor, s.borderColor]; });
    const other = await page.locator('#screen-both').evaluate(e => { const s = getComputedStyle(e); return [s.color, s.backgroundColor, s.borderColor]; });
    expect(selected, forcedColors).not.toEqual(other);
  }
});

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
        ...[levels].flatMap(e => [e.offsetHeight, e.scrollWidth - e.clientWidth]),
        document.documentElement.scrollWidth,
      ],
      icons = styles.classList.contains('icons'),
      shown = !logo.hidden,
      rect = e => e.getBoundingClientRect(),
      // what is past a side of the window, or has its text cut
      outsideNow = () =>
        [...levels.children, ...header.querySelectorAll('button')]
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
      names: [getComputedStyle(styles.querySelector('.style-current')).fontSize !== '0px'],
      cut: [levels, ...levels.querySelectorAll('.level-step')].filter(e => e.scrollWidth > e.clientWidth).map(e => e.id || e.textContent),
      under: [...levels.children].filter(e => others.some(b => meet(rect(e), rect(b)))).map(e => e.textContent),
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
      expect((await bar(page)).names).toEqual([true]);
      for (const style of STYLES) {
        await page.locator('#style-button').click();
        await page.locator(`#style-menu [data-style="${style}"]`).click();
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
          await page.locator('#style-button').click();
          await page.locator(`#style-menu [data-style="${STYLES[WIDTHS.indexOf(width) % 3]}"]`).click();
          await expect
            .poll(async () => {
              const b = await bar(page);
              return { cut: b.cut, under: b.under, over: b.over, outside: b.outside, asTheyFit: b.icons === !b.fit };
            }, `at ${width}`)
            .toEqual({ cut: [], under: [], over: false, outside: [], asTheyFit: true });
          const b = await bar(page);
          expect(b.names, `at ${width}`).toEqual([!b.icons && width > 500]);
          await expectNames(page, NAMES[language]);
          const now = [b.icons, b.logo, b.height];
          expect(now, `again at ${width}`).toEqual((seen[width] ??= now));
          if (width === 320) expect(b.names).toEqual([false]);
          if (width === 1440 && !level) expect(b.icons).toBe(false);
        }
      });
  });

test('the names of the styles change with the language, with the page open', async ({ editor: { page } }) => {
  await open(page, SHORT);
  await expectNames(page, NAMES.en);
  for (const [language, choice] of [
    ['pt', 'Português'],
    ['en', 'English'],
  ]) {
    await page.locator('#menu-button').click();
    await page.locator('#menu-preferences').click();
    await page.getByRole('menuitemradio', { name: choice, exact: true }).click();
    await page.locator('#menu-button').click();
    await expectNames(page, NAMES[language]);
    const b = await bar(page);
    expect(b.icons).toBe(!b.fit);
  }
});
