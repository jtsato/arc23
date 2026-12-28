// One theme, light or dark, for the whole tool: the editor, the drawing and the command line, in the three styles.
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { test, expect, model, cli, render, modelPath, newFolder, MODELS, TOOL } from '../../helpers.js';

const URL = pathToFileURL(path.join(TOOL, 'editor.html')).href;
const background = e => e.page.locator('#canvas').evaluate(c => getComputedStyle(c).backgroundColor),
  button = e => e.page.locator('#theme');
const WHITE = 'rgb(255, 255, 255)',
  BLACK = 'rgb(18, 18, 18)',
  TITLES = { light: 'Light theme. Switch to dark', dark: 'Dark theme. Switch to light' },
  SYSTEM = ['light', 'dark'],
  ALL = ['sketch', 'c4', 'c4-classic'];

// The parts of the page that are not in the theme: the background of each panel, menu, dialog and message, also the
// closed ones, the bar, the code and the drawing, and the colors that the browser gives to the fields
const outOfTheme = (page, theme) =>
  page.evaluate(theme => {
    const lightness = color => {
        const [r, g, b, a = 1] = color.match(/[\d.]+/g).map(Number);
        return a ? (r + g + b) / 765 : null;
      },
      fits = v => v === null || (theme === 'light' ? v > 0.85 : v < 0.25),
      parts = [...document.querySelectorAll('body, header, #code-panel, #canvas, .float, dialog, input')],
      wrong = parts
        .filter(e => !fits(lightness(getComputedStyle(e).backgroundColor)))
        .map(e => `${e.id || e.tagName}: ${getComputedStyle(e).backgroundColor}`);
    for (const e of [document.documentElement, ...parts])
      if (getComputedStyle(e).colorScheme !== theme) wrong.push(`${e.id || e.tagName}: scheme`);
    if (Arc23.editor.state.scene.theme !== theme) wrong.push('drawing');
    return wrong;
  }, theme);

test(
  'changing the theme of Sketch does not touch the code, the positions or the zoom, and it is kept',
  { tag: '@browsers' },
  async ({ editor }) => {
    await editor.open(model('store'));
    await editor.enter('Store on GCP');
    expect(await background(editor)).toBe(WHITE);
    await expect(button(editor)).toHaveAttribute('title', TITLES.light);
    await editor.button('Zoom in').click();
    const v = await editor.drawing.getAttribute('viewBox'),
      l = await editor.places();
    await button(editor).click();
    expect(await background(editor)).toBe(BLACK);
    await expect(button(editor)).toHaveAttribute('title', TITLES.dark);
    expect(await editor.drawing.getAttribute('viewBox')).toBe(v);
    expect(await editor.places()).toEqual(l);
    expect(await editor.text()).toBe(model('store'));
    await editor.page.reload();
    expect(await background(editor)).toBe(BLACK);
    await button(editor).click();
    expect(await background(editor)).toBe(WHITE);
  },
);

for (const system of SYSTEM)
  test(
    `the three styles start light and the button changes the whole tool, with the system ${system}`,
    { tag: '@browsers' },
    async ({ editor }) => {
      await editor.page.emulateMedia({ colorScheme: system });
      await editor.open(model('store'));
      for (const style of ALL) {
        await editor.setStyle(style);
        expect(await outOfTheme(editor.page, 'light'), style).toEqual([]);
        expect(await background(editor), style).toBe(WHITE);
      }
      await button(editor).click();
      for (const style of ALL) {
        // changing the style does not change the theme
        await editor.setStyle(style);
        expect(await outOfTheme(editor.page, 'dark'), style).toEqual([]);
        expect(await background(editor), style).toBe(BLACK);
        await expect(button(editor)).toHaveAttribute('aria-label', TITLES.dark);
      }
      // the system changes while the page is open: nothing follows it
      await editor.page.emulateMedia({ colorScheme: system === 'dark' ? 'light' : 'dark' });
      expect(await outOfTheme(editor.page, 'dark')).toEqual([]);
      await button(editor).click();
      expect(await outOfTheme(editor.page, 'light')).toEqual([]);
      expect(await editor.text()).toBe(model('store'));
      await editor.menu('Export', 'Copy to Excalidraw');
      expect(await editor.copied()).not.toContain('#121212');
    },
  );

test('the button says the theme and what it does, in both languages, with the icon of the theme', async ({ editor }) => {
  await editor.open('a = web "A"');
  const icon = () => button(editor).locator('svg').innerHTML(),
    sun = await icon();
  expect(sun).toContain('circle');
  await expect(button(editor)).toHaveAttribute('aria-label', TITLES.light);
  await button(editor).click();
  expect(await icon()).not.toContain('circle');
  await editor.button('Menu').click();
  await editor.menuItem('Preferences').click();
  await editor.page.getByRole('menuitemradio', { name: 'Português' }).click();
  for (const name of ['title', 'aria-label'])
    await expect(button(editor)).toHaveAttribute(name, 'Tema escuro. Mudar para o claro');
  await editor.page.keyboard.press('Escape');
  await editor.page.keyboard.press('Escape');
  await button(editor).click();
  for (const name of ['title', 'aria-label'])
    await expect(button(editor)).toHaveAttribute(name, 'Tema claro. Mudar para o escuro');
  expect(await icon()).toBe(sun);
});

// what the person chose is in the browser since the first versions, in tema-v1. The first paint may come at any moment
// after the page has a body, so the colors are read at each change of the page until it has loaded
for (const [saved, theme] of [
  ['dark', 'dark'],
  ['light', 'light'],
  [null, 'light'],
  ['blue', 'light'],
])
  test(
    `with ${saved} saved, the page is ${theme} from the start and never shows the other theme`,
    { tag: '@browsers' },
    async ({ editor }) => {
      const { page } = editor;
      await page.emulateMedia({ colorScheme: theme === 'dark' ? 'light' : 'dark' });
      await page.goto(URL);
      await page.evaluate(v => (v === null ? localStorage.removeItem('tema-v1') : localStorage.setItem('tema-v1', v)), saved);
      await page.addInitScript(() => {
        window.colorsSeen_ = [];
        const look = () => {
            // before the style sheet there is nothing to paint
            if (!document.body || !document.styleSheets.length) return;
            const seen = [document.body, document.querySelector('#canvas')]
              .filter(Boolean)
              .map(e => (e.id || 'body') + ' ' + getComputedStyle(e).backgroundColor);
            for (const s of seen) if (!window.colorsSeen_.includes(s)) window.colorsSeen_.push(s);
          },
          observer = new MutationObserver(look);
        observer.observe(document, { childList: true, subtree: true, attributes: true });
        addEventListener('load', () => {
          look();
          observer.disconnect();
        });
      });
      for (const style of ALL) {
        await page.evaluate(s => localStorage.setItem('estilo-v1', s), style);
        await page.reload();
        await expect(button(editor)).toHaveAttribute('title', TITLES[theme]);
        expect((await page.evaluate(() => window.colorsSeen_)).sort(), style).toEqual(
          theme === 'dark' ? ['body rgb(28, 28, 31)', 'canvas ' + BLACK] : ['body ' + WHITE, 'canvas ' + WHITE],
        );
        expect(await outOfTheme(page, theme), style).toEqual([]);
      }
    },
  );

// The texts on screen without the minimum contrast: 4.5, or 3 for large letters. What is under a text of the page is the
// first ancestor with a background; under one of the drawing, the shape painted there or the drawing itself
const unreadable = page =>
  page.evaluate(() => {
    const canvas = document.createElement('canvas').getContext('2d', { willReadFrequently: true }),
      // the color over the ones under it, as [r, g, b]
      over = (...colors) => {
        canvas.clearRect(0, 0, 1, 1);
        for (const c of colors) {
          canvas.fillStyle = c;
          canvas.fillRect(0, 0, 1, 1);
        }
        return [...canvas.getImageData(0, 0, 1, 1).data].slice(0, 3);
      },
      light = rgb =>
        rgb
          .map(v => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4))
          .reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0),
      contrast = (a, b) => {
        const [x, y] = [light(a), light(b)].sort((x, y) => y - x);
        return (x + 0.05) / (y + 0.05);
      },
      under = e => {
        const colors = [];
        for (let q = e; q; q = q.parentElement) {
          const c = getComputedStyle(q).backgroundColor;
          if (!/, 0\)$/.test(c)) colors.unshift(c);
          if (!c.startsWith('rgba')) break;
        }
        return colors;
      },
      drawing = document.querySelector('#drawing'),
      bad = [];
    let count = 0;
    // the gray and the container blue of the C4-PlantUML library, which C4 Classic follows: its white text has 4.1 and 3.5
    const library = behind =>
      Arc23.editor.state.scene.style.id === 'c4-classic' && ['rgb(125, 125, 125)', 'rgb(67, 141, 213)'].includes(behind.at(-1));
    const check = (text, color, behind, style) => {
      count++;
      const value = contrast(over(...behind, color), over(...behind)),
        size = parseFloat(style.fontSize),
        large = size >= 24 || (size >= 18.66 && +style.fontWeight >= 700),
        least = large || library(behind) ? 3 : 4.5;
      if (value < least) bad.push(`${text.trim().slice(0, 40)}: ${color} on ${behind.at(-1)}, ${value.toFixed(2)}`);
    };
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const node = walker.currentNode,
        e = node.parentElement;
      if (!node.data.trim() || !e.checkVisibility() || e.closest('script, option, textarea, .only-read, :disabled')) continue;
      const style = getComputedStyle(e);
      if (!e.closest('#drawing')) check(node.data, style.color, under(e), style);
      else {
        const range = document.createRange();
        range.selectNodeContents(node);
        const r = range.getBoundingClientRect(),
          x = r.x + r.width / 2,
          y = r.y + r.height / 2,
          // the ones after the text are over it, or are other texts
          shape = [...drawing.querySelectorAll('rect, path, ellipse')]
            .filter(s => {
              const fill = getComputedStyle(s).fill;
              if (fill === 'none' || !fill.startsWith('rgb(') || s.closest('#overlay')) return false;
              if (!(s.compareDocumentPosition(e) & Node.DOCUMENT_POSITION_FOLLOWING)) return false;
              return s.isPointInFill(new DOMPoint(x, y).matrixTransform(s.getScreenCTM().inverse()));
            })
            .at(-1);
        // in high contrast the drawing has the background, and out of it what is behind the drawing
        check(node.data, style.fill, shape ? [getComputedStyle(shape).fill] : under(drawing), style);
      }
    }
    for (const field of document.querySelectorAll('input, select'))
      if (field.checkVisibility() && field.type !== 'checkbox') {
        const style = getComputedStyle(field);
        check(field.value || field.id || 'field', style.color, under(field), style);
        if (field.placeholder) check(field.placeholder, getComputedStyle(field, '::placeholder').color, under(field), style);
      }
    return { count, bad };
  });

const TEXTS = `title "Shop"
buyer = person "Buyer" "Buys things"
shop = system "Shop" "Sells things" {
  metadata {
    squad: "Payments"
  }
  api = service "API" "Answers" "Go"
  jobs = service "Jobs" "Works" "GKE"
  db = database "Data" "Keeps" "SQL"
  bus = queue "Events"
  api -> db "Reads" "SQL"
  api --> bus "Sends"
}
mail = external "Mail" "Sends mail"
buyer -> shop "Orders" "HTTPS"
shop --> mail "Asks for mail"
`;

// each part of the page with a text, open one at a time. In high contrast the colors are the ones of the system, except in
// the drawing, whose background has to stay with it
for (const theme of SYSTEM)
  for (const system of SYSTEM)
    for (const forcedColors of ['none', 'active'])
      test(`every text has the minimum contrast in the ${theme} theme, with the system ${system} and forced colors ${forcedColors}`, async ({
        editor,
      }) => {
        test.slow();
        const { page } = editor,
          press = key => page.keyboard.press(key),
          readable = async (where, least = 20) => {
            const { count, bad } = await unreadable(page);
            expect(bad, where).toEqual([]);
            expect(count, `${where}: texts seen`).toBeGreaterThan(least);
          };
        await page.emulateMedia({ colorScheme: system, forcedColors });
        await editor.open(TEXTS);
        if (theme === 'dark') await button(editor).click();
        for (const style of ALL) {
          await editor.setStyle(style);
          await readable(`${style}, Overview`);
          expect(await editor.drawing.evaluate(d => {
            const own = getComputedStyle(d).backgroundColor;
            return /, 0\)$/.test(own) ? getComputedStyle(d.parentElement).backgroundColor : own;
          }), `${style}, behind the drawing`).toBe(theme === 'dark' ? BLACK : WHITE);
          await editor.enter('Shop');
          await readable(`${style}, inside`);
          await editor.page.getByRole('navigation', { name: 'Levels' }).locator('.level-step').first().click();
        }
        await editor.setStyle('sketch');
        await editor.select('Shop');
        await editor.panel.getByRole('button', { name: 'squad: Payments', exact: true }).click();
        await expect(editor.panel.locator('.metadata-more')).toBeVisible();
        await readable('properties');
        // out of the field, and then out of the box
        await press('Escape');
        await press('Escape');
        await expect(editor.panel).toBeHidden();
        await editor.button('Menu').click();
        await readable('Menu');
        await editor.menuItem('Preferences').click();
        await readable('Preferences');
        await press('Escape');
        await press('Escape');
        await page.locator('#style-button').click();
        await readable('styles');
        await press('Escape');
        await editor.page.locator('#zoom-level').click();
        await readable('zoom');
        await press('Escape');
        await editor.button('Keyboard shortcuts').click();
        await readable('shortcuts', 60);
        await press('Escape');
        await press('Control+k');
        await readable('search');
        await press('Escape');
        await page.locator('#toolbar button').last().click();
        await expect(page.locator('#types')).toBeVisible();
        await readable('More types', 60);
        await press('Escape');
        await editor.button('Select').hover();
        await expect(page.locator('#tip')).toBeVisible();
        await readable('tip');
        await editor.menu('Export', 'Copy to Excalidraw');
        await expect(editor.toast).toBeVisible();
        await readable('message');
        await editor.menu('Change the cloud of the drawing', 'AWS');
        await expect(page.locator('#change-cloud')).toBeVisible();
        await readable('Change the cloud of the drawing');
        await editor.write(TEXTS + 'shop -> nobody "Uses" // a comment\n');
        await expect(editor.status).toHaveClass('error');
        await press('Control+Home');
        await expect(page.locator('#highlight .error')).toHaveCount(1);
        await readable('error');
      });

const luminance = h =>
    [1, 3, 5]
      .map(i => parseInt(h.slice(i, i + 2), 16) / 255)
      .map(v => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
      .reduce((t, v, i) => t + v * [0.2126, 0.7152, 0.0722][i], 0),
  withoutColors = s => s.replace(/#[0-9a-f]{6}/g, '#');

for (const name of MODELS)
  test(`${name}: dark C4 and C4 Classic, with the same drawing as the light ones`, async () => {
    for (const e of ['c4', 'c4-classic']) {
      const light = render(modelPath(name), e),
        dark = render(modelPath(name), e, 'auto', 'dark');
      expect(Object.keys(dark)).toEqual(Object.keys(light));
      for (const f of Object.keys(light)) {
        expect(withoutColors(dark[f])).toBe(withoutColors(light[f]));
        if (e === 'c4')
          for (const m of dark[f].matchAll(/<text[^>]*fill="(#[0-9a-f]{6})"/g))
            expect((luminance(m[1]) + 0.05) / (luminance('#121212') + 0.05), m[1]).toBeGreaterThan(4.5);
      }
    }
  });

test('the copy to Excalidraw is the same in both themes', async ({ editor }) => {
  await editor.open(model('round-trip'));
  const copy = async () => {
    await editor.menu('Export', 'Copy to Excalidraw');
    return JSON.parse(await editor.page.evaluate(() => navigator.clipboard.readText())).elements.map(e => [
      e.type,
      e.strokeColor,
      e.backgroundColor,
      Math.round(e.x),
    ]);
  };
  const a = await copy();
  await button(editor).click();
  expect(await background(editor)).toBe(BLACK);
  expect(await copy()).toEqual(a);
});

for (const theme of SYSTEM)
  test(`the editor and the command line draw the same in the ${theme} theme`, async ({ editor }) => {
    const svg = render(modelPath('cycle'), 'sketch', 'auto', theme)['overview.svg'];
    await editor.open(model('cycle'));
    if (theme === 'dark') await button(editor).click();
    const colors = s => [...new Set(s.match(/(?:fill|stroke)="#[0-9a-f]{6}"/g))].sort(),
      onScreen = await editor.drawing.evaluate(s => {
        const c = s.cloneNode(true);
        c.querySelector('#overlay').remove();
        return c.innerHTML;
      });
    expect(colors(onScreen).length).toBeGreaterThan(3);
    for (const c of colors(onScreen)) expect(colors(svg)).toContain(c);
  });

test('command line: every style is light without --theme, and wrong options', async () => {
  const f = modelPath('cycle'),
    p = newFolder();
  expect(cli(f, p, '--theme', 'dark').status).toBe(0);
  expect(cli(f, p, '--theme', 'dark', '--check').status).toBe(0);
  expect(cli(f, p, '--check').status).toBe(1);
  for (const style of ALL) {
    const light = render(f, style, 'auto', 'light'),
      dark = render(f, style, 'auto', 'dark');
    expect(render(f, style), style).toEqual(light);
    expect(dark, style).not.toEqual(light);
    // only the colors change: the boxes and the arrows stay in their places
    for (const name of Object.keys(light)) expect(withoutColors(dark[name]), style).toBe(withoutColors(light[name]));
  }
  const r = cli(f, p, '--theme', 'blue');
  expect(r.status).toBe(1);
  expect(r.stderr).toContain('sketch does not have the theme "blue". Use light or dark.');
});
