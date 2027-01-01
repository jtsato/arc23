// The Menu: its submenus with the mouse, with the keyboard and on a small screen.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { test, expect, model, Editor, TOOL } from '../../helpers.js';

const S = 'a = web "A"\nb = service "B"\na -> b "Calls"\n';
const menu = (e, name) => e.page.getByRole('menu', { name, exact: true }),
  press = (e, ...keys) => keys.reduce((p, k) => p.then(() => e.page.keyboard.press(k)), Promise.resolve());
// what shows in a menu, in order
const shown = m =>
  m.evaluate(m =>
    [...m.querySelectorAll('[role^="menuitem"], hr')]
      .filter(b => b.offsetParent)
      .map(b => (b.tagName === 'HR' ? '---' : (b.querySelector(':scope > span:not(.keys)') || b).textContent)),
  );

test('the items, in order, and nothing else', async ({ editor }) => {
  await editor.open(S);
  await editor.button('Menu').click();
  const items = await shown(menu(editor, 'Menu'));
  expect(items.pop()).toMatch(/^Arc23 v\d+ · \d{4}-\d\d-\d\d \d\d:\d\d \(GMT-3\)$/);
  expect(items).toEqual([
    'New',
    'Open file…',
    'Open recent',
    'Examples',
    '---',
    'Save model',
    'Export',
    'Change the cloud of the drawing',
    '---',
    'Preferences',
    '---',
    'Language manual',
    'See how it works',
  ]);
  await editor.menuItem('Examples').click();
  expect(await shown(menu(editor, 'Examples'))).toEqual(['E-commerce', 'Digital bank', 'Always-on agent', 'Internet Banking']);
  await editor.menuItem('Export').click();
  await expect(menu(editor, 'Examples')).toBeHidden();
  expect(await shown(menu(editor, 'Export'))).toEqual([
    'PNG image',
    'Copy to Excalidraw',
    'Copy to draw.io',
    'Copy model code',
  ]);
  await editor.menuItem('Copy model code').click();
  await expect(menu(editor, 'Menu')).toBeHidden();
  expect((await editor.page.evaluate(() => navigator.clipboard.readText())).replace(/\r\n/g, '\n')).toBe(S);
});

test('the manual of the language is a link by the version, to the file beside the editor', async ({ editor }) => {
  await editor.open(S);
  // what the link would open, without leaving the editor
  await editor.page.evaluate(() => {
    window.followed = [];
    addEventListener('click', e => {
      const a = e.target.closest('a');
      if (!a) return;
      e.preventDefault();
      followed.push(a.href);
    });
  });
  await editor.button('Menu').click();
  const link = editor.menuItem('Language manual');
  await expect(link).toHaveAttribute('href', 'LANGUAGE.html');
  await expect(link).toHaveAttribute('target', '_blank');
  await link.click();
  await expect(menu(editor, 'Menu')).toBeHidden();
  // with the keyboard, Enter and the space bar follow it
  for (const key of ['Enter', 'Space']) {
    await editor.button('Menu').focus();
    await press(editor, 'Enter', 'ArrowUp', 'ArrowUp', 'ArrowUp');
    await expect(link).toBeFocused();
    await press(editor, key);
    await expect(menu(editor, 'Menu')).toBeHidden();
  }
  const followed = await editor.page.evaluate(() => window.followed);
  expect(followed).toHaveLength(3);
  expect(fs.existsSync(fileURLToPath(followed[0]))).toBe(true);
});

test('the manual opens from the folder, with its contents, and follows the theme of the system', async ({ editor }) => {
  const { page } = editor;
  await editor.open(S);
  await page.goto(new URL('LANGUAGE.html', page.url().split(/[?#]/)[0]).href);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('The Arc23 language');
  const background = () => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  await page.emulateMedia({ colorScheme: 'light' });
  expect(await background()).toBe('rgb(255, 255, 255)');
  await page.emulateMedia({ colorScheme: 'dark' });
  expect(await background()).toBe('rgb(21, 24, 29)');
  await page.getByRole('navigation', { name: 'Contents' }).getByRole('link', { name: 'Error messages' }).click();
  await expect(page.getByRole('heading', { name: 'Error messages' })).toBeInViewport();
  // the wide tables scroll inside themselves on a narrow screen
  await page.setViewportSize({ width: 390, height: 780 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
});

test('the manual follows the language of the screen, in both themes, and comes back with it', { tag: '@browsers' }, async ({ editor }) => {
  const { page } = editor;
  await editor.open(S);
  const link = page.locator('#menu-manual'),
    choose = async name => {
      await page.locator('#menu-button').click();
      await page.locator('#menu-preferences').click();
      await page.getByRole('menuitemradio', { name, exact: true }).click();
      await page.keyboard.press('Escape');
      await page.keyboard.press('Escape');
    };
  await expect(link).toHaveAttribute('href', 'LANGUAGE.html');
  await choose('Português');
  await expect(link).toHaveAttribute('href', 'LANGUAGE-pt.html');
  await expect(link).toHaveText('Manual da linguagem');
  // on the next visit too, without choosing again
  await page.reload();
  await expect(link).toHaveAttribute('href', 'LANGUAGE-pt.html');
  // what it opens, from the folder
  await page.locator('#menu-button').click();
  const opened = page.waitForEvent('popup');
  await link.click();
  const manual = await opened;
  await expect(manual.locator('html')).toHaveAttribute('lang', 'pt-BR');
  await expect(manual.getByRole('heading', { level: 1 })).toHaveText('A linguagem do Arc23');
  for (const [colorScheme, color] of [
    ['light', 'rgb(255, 255, 255)'],
    ['dark', 'rgb(21, 24, 29)'],
  ]) {
    await manual.emulateMedia({ colorScheme });
    expect(await manual.evaluate(() => getComputedStyle(document.body).backgroundColor)).toBe(color);
  }
  await manual.getByRole('navigation', { name: 'Conteúdo' }).getByRole('link', { name: 'Mensagens de erro' }).click();
  await expect(manual.getByRole('heading', { name: 'Mensagens de erro' })).toBeInViewport();
  for (const cloud of ['AWS', 'Azure', 'Google Cloud']) await expect(manual.getByRole('heading', { name: cloud, exact: true })).toHaveCount(1);
  await manual.setViewportSize({ width: 390, height: 780 });
  expect(await manual.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  await manual.close();
  await choose('English');
  await expect(link).toHaveAttribute('href', 'LANGUAGE.html');
});

test('the option of the Preferences is a checkbox: it changes with the keyboard, and the Menu stays open', async ({
  editor,
}) => {
  await editor.open(S);
  await editor.button('Menu').focus();
  await press(editor, 'ArrowUp', 'ArrowUp', 'ArrowUp', 'ArrowUp', 'ArrowRight');
  const option = menu(editor, 'Preferences').getByRole('menuitemcheckbox', { name: 'Animate arrows' });
  await expect(option).toBeFocused();
  await expect(option).toHaveAttribute('aria-checked', 'false');
  await press(editor, 'Enter');
  await expect(option).toHaveAttribute('aria-checked', 'true');
  await press(editor, 'Space');
  await expect(option).toHaveAttribute('aria-checked', 'false');
  await expect(option).toBeFocused();
});

test('with no other drawing, Open recent is disabled', async ({ editor }) => {
  await editor.open(S);
  await editor.button('Menu').click();
  await expect(editor.menuItem('Open recent')).toBeDisabled();
  await editor.page.keyboard.press('Escape');
  await editor.menu('New');
  await editor.button('Menu').click();
  await expect(editor.menuItem('Open recent')).toBeEnabled();
  await editor.menuItem('Open recent').click();
  await expect(menu(editor, 'Open recent').locator('[data-recent]')).toHaveText([/^New system|^My system/, /^Untitled/]);
});

test('the search is a button of the top bar, and Ctrl+K still opens it', async ({ editor }) => {
  await editor.open(S);
  const search = editor.page.getByRole('dialog', { name: 'Find an element' });
  await editor.page.getByRole('banner').getByRole('button', { name: 'Find an element' }).click();
  await expect(search).toBeVisible();
  await editor.page.keyboard.press('Escape');
  await expect(search).toBeHidden();
  await editor.page.keyboard.press('Control+k');
  await expect(search).toBeVisible();
});

test('mouse: stopping over an item opens its submenu beside it, and another item closes it', async ({ editor }) => {
  await editor.open(S);
  await editor.button('Menu').click();
  await editor.menuItem('Export').hover();
  await expect(menu(editor, 'Export')).toBeVisible();
  await expect(editor.menuItem('Export')).toHaveAttribute('aria-expanded', 'true');
  const [m, s] = await Promise.all(['Menu', 'Export'].map(n => menu(editor, n).boundingBox()));
  expect(s.x).toBeGreaterThan(m.x + m.width - 10);
  await expect(editor.menuItem('Back')).toHaveCount(0);
  // the pointer goes into the submenu, which stays open
  await editor.menuItem('Copy to Excalidraw').hover();
  await editor.page.waitForTimeout(250);
  await expect(menu(editor, 'Export')).toBeVisible();
  await editor.menuItem('New').hover();
  await expect(menu(editor, 'Export')).toBeHidden();
  await expect(editor.menuItem('Export')).toHaveAttribute('aria-expanded', 'false');
  await expect(menu(editor, 'Menu')).toBeVisible();
  // a click outside closes everything
  await editor.menuItem('Examples').click();
  await editor.page.mouse.click(900, 600);
  await expect(menu(editor, 'Menu')).toBeHidden();
  await expect(menu(editor, 'Examples')).toBeHidden();
});

test('the submenus fit in a low window', async ({ editor }) => {
  await editor.page.setViewportSize({ width: 900, height: 360 });
  await editor.open(S);
  for (const name of ['Examples', 'Export']) {
    await editor.menu(name);
    const b = await menu(editor, name).boundingBox();
    expect(b.y + b.height, name).toBeLessThanOrEqual(360);
    await press(editor, 'Escape', 'Escape');
  }
});

test('keyboard: arrows, Enter and Esc, one level at a time', async ({ editor }) => {
  await editor.open(S);
  await editor.menu('New');
  const button = editor.button('Menu');
  await button.focus();
  await press(editor, 'Enter');
  await expect(editor.menuItem('New')).toBeFocused();
  await press(editor, 'ArrowDown', 'ArrowDown');
  await expect(editor.menuItem('Open recent')).toBeFocused();
  await press(editor, 'ArrowDown', 'ArrowRight');
  await expect(editor.menuItem('E-commerce')).toBeFocused();
  await press(editor, 'ArrowUp');
  await expect(editor.menuItem('Internet Banking')).toBeFocused();
  await press(editor, 'ArrowLeft');
  await expect(editor.menuItem('Examples')).toBeFocused();
  await expect(menu(editor, 'Examples')).toBeHidden();
  await press(editor, 'Space');
  await expect(editor.menuItem('E-commerce')).toBeFocused();
  await press(editor, 'Escape');
  await expect(editor.menuItem('Examples')).toBeFocused();
  await expect(menu(editor, 'Menu')).toBeVisible();
  await press(editor, 'Escape');
  await expect(menu(editor, 'Menu')).toBeHidden();
  await expect(button).toBeFocused();
  await expect(button).toHaveAttribute('aria-expanded', 'false');
  // the arrows also open it, and go around the ends
  await press(editor, 'ArrowDown', 'ArrowUp');
  await expect(editor.menuItem(/^Arc23 v\d/)).toBeFocused();
  await press(editor, 'Home', 'End', 'ArrowDown', 'ArrowDown', 'ArrowDown', 'ArrowDown', 'Enter', 'ArrowDown', 'Enter');
  await expect(editor.page.getByRole('heading', { level: 1 })).toHaveText('Digital Bank');
  await expect(menu(editor, 'Menu')).toBeHidden();
});

test('keyboard: a disabled item is skipped, and Tab closes the Menu and goes on', async ({ editor }) => {
  await editor.open(S);
  await editor.button('Menu').focus();
  await press(editor, 'Enter', 'ArrowDown', 'ArrowDown');
  await expect(editor.menuItem('Examples')).toBeFocused();
  await press(editor, 'Enter', 'Tab');
  await expect(menu(editor, 'Menu')).toBeHidden();
  await expect(editor.button('Arc23: go to the Overview')).toBeFocused();
});

for (const [name, options] of [
  ['narrow', { viewport: { width: 390, height: 780 } }],
  ['touch', { viewport: { width: 1100, height: 780 }, hasTouch: true, isMobile: true }],
])
  test(`${name} screen: the submenu opens in the place of the Menu, with a button to go back`, async ({ browser }) => {
    const c = await browser.newContext({ ...options, reducedMotion: 'reduce' }),
      e = new Editor(await c.newPage()),
      go = l => (options.hasTouch ? l.tap() : l.click());
    await e.open(model('store'));
    await go(e.button('Menu'));
    const at = await menu(e, 'Menu').boundingBox();
    await go(e.menuItem('Export'));
    await expect(menu(e, 'Menu')).toBeHidden();
    const b = await menu(e, 'Export').boundingBox();
    expect([b.x, b.y]).toEqual([at.x, at.y]);
    expect(b.x + b.width).toBeLessThanOrEqual(options.viewport.width);
    await go(e.menuItem('Back'));
    await expect(menu(e, 'Menu')).toBeVisible();
    await expect(menu(e, 'Export')).toBeHidden();
    await go(e.menuItem('Examples'));
    await go(e.menuItem('E-commerce'));
    await expect(e.page.getByRole('heading', { level: 1 })).toHaveText('E-commerce Platform');
    await expect(menu(e, 'Menu')).toBeHidden();
    // no sideways scrolling, with the new button in the bar
    expect(await e.page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
    await c.close();
  });

const SUBMENUS = ['Export', 'Examples', 'Preferences', 'Open recent'];
// every option that shows, with where its parts are
const options = m =>
  m.evaluate(m =>
    [...m.querySelectorAll('button, a')]
      .filter(b => b.offsetParent && !b.matches('[data-delete-recent]'))
      .map(b => {
        const range = document.createRange(),
          words = [...b.childNodes].find(n => !n.matches?.('svg, .keys')),
          icon = b.querySelector('svg');
        range.selectNodeContents(words);
        const r = b.getBoundingClientRect();
        return {
          id: b.id,
          lines: range.getClientRects().length,
          height: r.height,
          text: range.getBoundingClientRect().x - r.x,
          icon: icon && [icon.getBoundingClientRect().width, icon.getBoundingClientRect().height, icon.getAttribute('aria-hidden')],
        };
      }),
  );
// two drawings, so that Open recent has where to go
const withRecent = async editor => {
  await editor.open(S);
  await editor.menu('New');
};

// beside the Menu and, on a narrow screen, in its place, with the button to go back
for (const width of [1440, 390])
  test(`each option has its icon, 40 px of height and the text at the same place, at ${width}`, async ({ editor }) => {
    await withRecent(editor);
    if (width <= 860) await editor.hideCode();
    await editor.page.setViewportSize({ width, height: 800 });
    await editor.button('Menu').click();
    const all = await options(menu(editor, 'Menu'));
    for (const name of SUBMENUS) {
      await editor.menuItem(name).click();
      all.push(...(await options(menu(editor, name))));
      const back = menu(editor, name).locator('.back');
      if (await back.isVisible()) await back.click();
    }
    const withIcon = all.filter(o => o.icon);
    expect(withIcon.map(o => o.id.replace('menu-', ''))).toEqual(
      ['new', 'open', 'recent', 'examples', 'download', 'export', 'cloud', 'preferences', 'manual', 'tour', 'png', 'excalidraw', 'drawio', 'copy'].concat(
        'example-ecommerce',
        'example-digital-bank',
        'example-always-on-agent',
        'example-internet-banking',
      ),
    );
    for (const o of withIcon) expect(o.icon, o.id).toEqual([20, 20, 'true']);
    // with a font wider than usual an option may take two lines
    const oneLine = all.filter(o => o.lines === 1);
    expect(oneLine.map(o => o.height)).toEqual(oneLine.map(() => 40));
    expect(all.map(o => Math.round(o.text))).toEqual(all.map(() => Math.round(all[0].text)));
  });

for (const [platform, shown, keys] of [
  ['Win32', ['Ctrl+O', 'Ctrl+S'], ['Control+O', 'Control+S']],
  ['MacIntel', ['⌘O', '⌘S'], ['Meta+O', 'Meta+S']],
])
  test(`the shortcuts are at the right, out of the names and announced, on ${platform}`, async ({ page, editor }) => {
    await page.addInitScript(p => Object.defineProperty(Navigator.prototype, 'platform', { get: () => p }), platform);
    await editor.open(S);
    await editor.button('Menu').click();
    const items = [editor.menuItem('Open file…'), editor.menuItem('Save model')];
    for (const [i, item] of items.entries()) {
      await expect(item).toHaveAccessibleName(i ? 'Save model' : 'Open file…');
      await expect(item).toHaveAttribute('aria-keyshortcuts', keys[i]);
      await expect(item.locator('.keys')).toHaveText(shown[i]);
    }
    // the same right side as the arrow of a submenu, and never both
    const right = l => l.evaluate(b => b.getBoundingClientRect().right - parseFloat(getComputedStyle(b).paddingRight) - b.clientLeft),
      edge = await right(editor.menuItem('Export'));
    for (const item of items) {
      const k = await item.locator('.keys').boundingBox();
      expect(k.x + k.width).toBeCloseTo(edge, 0);
    }
    expect(await page.locator('#menu [aria-haspopup] .keys').count()).toBe(0);
  });

for (const scheme of ['light', 'dark'])
  test(`the shortcuts can be read, also under the mouse and with the focus, in the ${scheme} screen`, async ({
    page,
    editor,
  }) => {
    await editor.open(S);
    if (scheme === 'dark') await page.locator('#theme').click();
    await editor.button('Menu').click();
    const item = editor.menuItem('Save model');
    // the colors, as the canvas of the browser reads them
    const contrast = () =>
      item.evaluate(b => {
        const c = document.createElement('canvas').getContext('2d'),
          light = color => {
            c.fillStyle = color;
            c.fillRect(0, 0, 1, 1);
            const [r, g, b] = [...c.getImageData(0, 0, 1, 1).data].map(v =>
              v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4,
            );
            return 0.2126 * r + 0.7152 * g + 0.0722 * b;
          };
        let under = b;
        while (getComputedStyle(under).backgroundColor === 'rgba(0, 0, 0, 0)') under = under.parentElement;
        const [a, z] = [getComputedStyle(b.querySelector('.keys')).color, getComputedStyle(under).backgroundColor]
          .map(light)
          .sort((x, y) => y - x);
        return (a + 0.05) / (z + 0.05);
      });
    expect(await contrast()).toBeGreaterThanOrEqual(4.5);
    await item.hover();
    expect(await contrast()).toBeGreaterThanOrEqual(4.5);
    await item.focus();
    expect(await contrast()).toBeGreaterThanOrEqual(4.5);
  });

test('a disabled option dims the icon together with the text', async ({ editor }) => {
  await editor.open('');
  await editor.button('Menu').click();
  const item = editor.page.locator('#menu-recent');
  await expect(item).toBeDisabled();
  await expect(item).toHaveCSS('opacity', '0.35');
  await expect(item.locator('svg')).toBeVisible();
});

for (const [w, h] of [
  [1440, 600],
  [390, 800],
  [320, 700],
])
  for (const [locale, spacing] of [
    ['en-US', 0],
    ['pt-BR', 0],
    // wider than any font of the menu, whatever is installed
    ['en-US', 3],
    ['pt-BR', 3],
  ])
    test.describe(`${w} x ${h} ${locale}${spacing ? ', with wide letters' : ''}`, () => {
      test.use({ locale, viewport: { width: w, height: h } });
      test('the Menu and each submenu fit on the screen', async ({ page, editor }) => {
        await page.goto(pathToFileURL(path.join(TOOL, 'editor.html')).href);
        await page.addStyleTag({ content: `#menu, #menu button { letter-spacing: ${spacing}px !important; }` });
        // a drawing of the person's, so that Open recent has where to go
        await page.locator('#screen-both').click();
        await page.locator('#source').fill(S);
        await page.waitForTimeout(400);
        await page.locator('#screen-both').click();
        await page.locator('#menu-button').click();
        await page.locator('#menu-new').click();
        await page.locator('#menu-button').click();
        const fits = async id => {
          const box = await page.locator(id).boundingBox();
          expect(box.x, id).toBeGreaterThanOrEqual(0);
          expect(box.x + box.width, id).toBeLessThanOrEqual(w);
          expect(box.y + box.height, id).toBeLessThanOrEqual(h);
          // no option is cut at the side
          const cut = await page
            .locator(id + ' button')
            .evaluateAll(l => l.filter(b => b.scrollWidth > b.clientWidth).map(b => b.id));
          expect(cut, id).toEqual([]);
          // the names of the drawings are cut as before; the texts of the others are whole, and all start at one place
          const texts = (await options(page.locator(id))).filter(o => o.id);
          expect(new Set(texts.map(o => Math.round(o.text))).size, id).toBeLessThanOrEqual(1);
          const out = await page.locator(id + ' button:not([data-recent])').evaluateAll(l =>
            l
              .filter(b => b.offsetParent)
              .filter(b => {
                const range = document.createRange(),
                  r = b.getBoundingClientRect();
                range.selectNodeContents(b);
                return [...range.getClientRects()].some(t => t.right > r.right + 0.5 || t.bottom > r.bottom + 0.5);
              })
              .map(b => b.id),
          );
          expect(out, id).toEqual([]);
          expect(await page.locator(id).evaluate(m => m.scrollWidth - m.clientWidth), id).toBeLessThanOrEqual(0);
        };
        await fits('#menu-main');
        for (const [item, sub] of [
          ['export', 'export'],
          ['examples', 'examples'],
          ['preferences', 'preferences'],
          ['recent', 'recent-menu'],
        ]) {
          await page.locator('#menu-' + item).click();
          await fits('#' + sub);
          const back = page.locator(`#${sub} .back`);
          if (await back.isVisible()) await back.click();
        }
      });
    });

test.describe('in Portuguese', () => {
  test.use({ locale: 'pt-BR' });
  test('the submenus beside the Menu follow its width', async ({ page }) => {
    await page.goto(pathToFileURL(path.join(TOOL, 'editor.html')).href);
    // letters wider than those of this machine, as with another font: the Menu grows past its least width
    await page.addStyleTag({ content: '#menu-main button { letter-spacing: 6px !important; }' });
    await page.locator('#menu-button').click();
    await page.locator('#menu-export').click();
    const main = await page.locator('#menu-main').boundingBox(),
      sub = await page.locator('#export').boundingBox();
    expect(main.width).toBeGreaterThan(270);
    expect(sub.x).toBeCloseTo(main.x + main.width - 2, 0);
  });
});

test('in high contrast, the chosen language shows', async ({ editor }) => {
  await editor.open(S);
  await editor.page.emulateMedia({ forcedColors: 'active' });
  await editor.button('Menu').click();
  await editor.menuItem('Preferences').click();
  const dot = name =>
    editor.page
      .getByRole('menuitemradio', { name })
      .evaluate(e => getComputedStyle(e, '::before').backgroundColor);
  const screen = await menu(editor, 'Preferences').evaluate(e => getComputedStyle(e).backgroundColor);
  expect(await dot('English')).not.toBe(screen);
  expect(await dot('Português')).not.toBe(await dot('English'));
});

for (const locale of ['en-US', 'pt-BR'])
  for (const width of [1280, 390])
    test.describe(`the version, ${locale}, ${width} px`, () => {
      test.use({ locale, viewport: { width, height: 844 } });
      test('has its date and time, in one line, the same in both languages', async ({ page }) => {
        await page.goto(pathToFileURL(path.join(TOOL, 'editor.html')).href);
        await page.locator('#menu-button').click();
        const version = page.locator('#version');
        await expect(version).toHaveText(/^Arc23 v\d+ · \d{4}-\d\d-\d\d \d\d:\d\d \(GMT-3\)$/);
        const [lines, cut] = await version.evaluate(e => {
          const r = document.createRange();
          r.selectNodeContents(e);
          return [new Set([...r.getClientRects()].map(x => Math.round(x.top))).size, e.scrollWidth > e.clientWidth];
        });
        expect(lines).toBe(1);
        expect(cut).toBe(false);
      });
    });
