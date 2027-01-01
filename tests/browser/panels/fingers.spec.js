// Where the main pointer is the finger: the messages speak of no key, the help says what each gesture does, and the legend
// shows when there is more of it to scroll to.
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { test, expect, model, TOOL } from '../../helpers.js';

const URL_ = pathToFileURL(path.join(TOOL, 'editor.html')).href,
  SHOP = 'title "T"\ncustomer = person "Customer"\nshop = system "Shop" {\n  site = web "Site"\n  api = service "API"\n}\nempty = system "Empty"\ncustomer -> shop.site "Buys"\nshop.site -> shop.api "Calls"\n',
  KEYS = /Ctrl|Shift|Alt|Esc|Tab|Delete|Enter/;

const setLanguage = (page, language) => page.evaluate(l => document.querySelector(`[data-language=${l}]`).click(), language);
// the messages end in the same way: by the finger, and by the keys
const UNDO = { en: ['Use Undo to go back.', 'Ctrl+Z undoes it.'], pt: ['Use Desfazer para voltar.', 'Ctrl+Z desfaz.'] },
  RESTORE = { en: 'Use Undo to bring yours back.', pt: 'Use Desfazer para trazer a sua de volta.' };

test.describe('with the finger', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

  test('the messages name Undo and not the keys, in both languages', { tag: '@browsers' }, async ({ editor }) => {
    const { page } = editor;
    await editor.open(SHOP);
    const said = async endings => {
      await expect(page.locator('#toast')).toContainText(endings.en);
      // in one go, as the message leaves by itself some seconds later
      const messages = await page.evaluate(() =>
        ['pt', 'en'].map(l => {
          document.querySelector(`[data-language=${l}]`).click();
          return document.querySelector('#toast').hidden ? '' : document.querySelector('#toast').textContent;
        }),
      );
      expect(messages[0]).toContain(endings.pt);
      expect(messages[1]).toContain(endings.en);
      expect(messages.join()).not.toMatch(KEYS);
    };
    const undo = { en: UNDO.en[0], pt: UNDO.pt[0] };
    await page.locator('#direction').tap();
    await said(undo);
    await editor.button('Clear positions').tap();
    await said(RESTORE);
    // several boxes at once, by dragging around them
    await editor.useSelect();
    await editor.hideCode();
    const { x, y, width, height } = await editor.drawing.boundingBox();
    await page.mouse.move(x + 4, y + height * 0.2);
    await page.mouse.down();
    await page.mouse.move(x + width - 4, y + height * 0.9, { steps: 5 });
    await page.mouse.up();
    await editor.panel.getByRole('button', { name: 'Copy' }).tap();
    await said({ en: 'elements copied. Paste them in the code of another diagram.', pt: 'elementos copiados. Cole no código de outro diagrama.' });
    await editor.panel.getByRole('button', { name: 'Delete' }).tap();
    await said(undo);
  });

  test('the help starts with the gestures, and what it says of each one is so', async ({ editor }) => {
    const { page } = editor;
    await editor.open(SHOP);
    await editor.hideCode();
    await editor.button('Keyboard shortcuts').tap();
    const gestures = page.locator('#shortcuts-list section').first();
    await expect(page.locator('#shortcuts-list h3')).toHaveText(['Gestures', 'Tools', 'Editing', 'Navigation', 'File']);
    await expect(gestures.locator('p')).toHaveText([
      'Open an element with something inside, with the handTap',
      'Open the properties of an element or an arrow, with SelectTap',
      'Open an element, even emptyDouble tap',
      'See the name of a button of the toolbarHold',
      'Move the screen with the hand; with Select, move an element or select severalDrag',
      'Zoom in or outPinch',
    ]);
    await setLanguage(page, 'pt');
    await expect(gestures.locator('h3')).toHaveText('Gestos');
    await expect(gestures.locator('kbd')).toHaveText(['Tocar', 'Tocar', 'Tocar duas vezes', 'Segurar', 'Arrastar', 'Pinçar']);
    await setLanguage(page, 'en');
    await page.locator('#shortcuts-close').tap();

    const cdp = await page.context().newCDPSession(page),
      touch = (type, ...points) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points.map(([x, y], id) => ({ x, y, id })) }),
      drag = async ([x, y], dx, dy) => {
        await touch('touchStart', [x, y]);
        for (const k of [0.25, 0.5, 0.75, 1]) await touch('touchMove', [x + dx * k, y + dy * k]);
        await touch('touchEnd');
      },
      middle = async title => {
        const b = await editor.box(title).boundingBox();
        return [b.x + b.width / 2, b.y + b.height * 0.55];
      },
      view = () => editor.drawing.getAttribute('viewBox'),
      // where the drawing has nothing, near its corner at the bottom and at the left
      background = () =>
        page.evaluate(() => {
          const r = document.querySelector('#drawing').getBoundingClientRect();
          for (let y = r.bottom - 10; y > r.top; y -= 10)
            for (let x = r.left + 10; x < r.right; x += 10) if (document.elementFromPoint(x, y)?.id === 'drawing') return [x, y];
        }),
      home = () => page.evaluate(() => document.querySelector('#logo').click());

    await test.step('drag, with the hand', async () => {
      const before = await view();
      await drag(await middle('Shop'), 40, 30);
      expect(await view()).not.toBe(before);
      expect(await editor.level()).toBe('Overview');
      expect(await editor.text()).toBe(SHOP);
    });
    await test.step('pinch, here with the hand, and with each tool in canvas/pinch', async () => {
      const before = (await view()).split(' ')[2],
        [x, y] = await background();
      await touch('touchStart', [x, y]);
      await touch('touchStart', [x, y], [x + 40, y]);
      for (const d of [20, 40, 60]) await touch('touchMove', [x, y], [x + 40 + d, y]);
      await touch('touchEnd');
      expect(+(await view()).split(' ')[2]).toBeLessThan(+before);
      await page.keyboard.press('Shift+Digit1');
    });
    await test.step('tap, with the hand', async () => {
      await page.touchscreen.tap(...(await middle('Shop')));
      await expect.poll(() => editor.level()).toBe('Overview > Shop');
      await home();
      await expect.poll(() => editor.level()).toBe('Overview');
    });
    await test.step('double tap', async () => {
      // not the second tap of the one before
      await page.waitForTimeout(600);
      const at = await middle('Empty');
      await page.touchscreen.tap(...at);
      await page.touchscreen.tap(...at);
      await expect.poll(() => editor.level()).toBe('Overview > Empty');
      await home();
      await expect.poll(() => editor.level()).toBe('Overview');
    });
    await test.step('hold a button', async () => {
      const b = await editor.button('Select').boundingBox();
      await touch('touchStart', [b.x + b.width / 2, b.y + b.height / 2]);
      await expect(page.locator('#tip')).toContainText('Select');
      await touch('touchEnd');
      await expect(page.locator('#tip')).toBeHidden();
    });
    await test.step('tap, with Select', async () => {
      await page.waitForTimeout(600);
      await editor.button('Select').tap();
      await page.touchscreen.tap(...(await middle('Shop')));
      await expect(editor.panel).toBeVisible();
      await editor.button('Close panel').tap();
    });
    await test.step('drag, with Select', async () => {
      const text = await editor.text(),
        b = await editor.box('Customer').boundingBox();
      await drag(await middle('Empty'), 0, b.y - (await editor.box('Empty').boundingBox()).y - b.height);
      expect(await editor.text()).not.toBe(text);
    });
  });
});

test('the messages and the help follow the pointer while the page is open', async ({ editor }) => {
  const { page, toast } = editor,
    cdp = await page.context().newCDPSession(page),
    groups = page.locator('#shortcuts-list h3');
  await editor.open(SHOP);
  await page.locator('#direction').click();
  await expect(toast).toContainText(UNDO.en[1]);
  await expect(groups).toHaveCount(4);
  await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true });
  await expect(toast).toContainText(UNDO.en[0]);
  await expect(groups).toHaveCount(5);
  // a mouse connected to the tablet
  await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: false });
  await expect(toast).toContainText(UNDO.en[1]);
  await expect(groups).toHaveCount(4);
});

for (const locale of ['en-US', 'pt-BR'])
  test.describe(`the help with the gestures, in ${locale}`, () => {
    test.use({ locale, hasTouch: true });
    test('has no empty space between the groups and no cut text, at any width', { tag: '@browsers' }, async ({ editor }) => {
      const { page } = editor;
      await page.goto(URL_);
      await page.locator('#help').click();
      for (const [width, height, columns] of [
        [1920, 1080, 3],
        [1280, 800, 3],
        [1024, 768, 3],
        [979, 768, 2],
        [768, 1024, 2],
        [659, 800, 1],
        [390, 844, 1],
        [360, 640, 1],
      ]) {
        await page.setViewportSize({ width, height });
        const found = await page.locator('#shortcuts').evaluate(d => {
          const groups = [...d.querySelectorAll('section')].map(s => ({ s, r: s.getBoundingClientRect() })),
            lefts = [...new Set(groups.map(g => Math.round(g.r.left)))],
            stacks = lefts.map(x => groups.filter(g => Math.round(g.r.left) === x).sort((a, b) => a.r.top - b.r.top));
          return {
            columns: lefts.length,
            // the first group of each column starts at the top, and each other one where the one before ends
            holes: stacks.flatMap(l => l.map((g, i) => g.r.top - (i ? l[i - 1].r.bottom : groups[0].r.top))).filter(gap => Math.abs(gap) > 4),
            split: groups.filter(g => g.s.getClientRects().length > 1).length,
            aside: d.scrollWidth > d.clientWidth,
            cut: groups.flatMap(({ s, r }) =>
              [...s.querySelectorAll('h3, p, kbd')]
                .filter(e => {
                  const range = document.createRange();
                  range.selectNodeContents(e);
                  const q = range.getBoundingClientRect();
                  return q.left < r.left - 1 || q.right > r.right + 1;
                })
                .map(e => e.textContent),
            ),
          };
        });
        expect(found, `${width}`).toEqual({ columns, holes: [], split: 0, aside: false, cut: [] });
      }
    });
  });

// the legend, one row that scrolls: where it fades, and whether there is more on each side
const legend = page =>
  page.locator('#legend-items').evaluate(l => {
    const mask = getComputedStyle(l).maskImage;
    return {
      fades: [l.classList.contains('more-before'), l.classList.contains('more-after')],
      masked: !!mask && mask !== 'none',
      more: [l.scrollLeft > 1, l.scrollWidth - l.clientWidth - l.scrollLeft > 1],
    };
  });
const sides = (before, after) => ({ fades: [before, after], masked: before || after, more: [before, after] });

for (const style of ['sketch', 'c4', 'c4-classic'])
  test.describe(`the legend in ${style}`, () => {
    test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });
    test('fades only at the side where there is more of it', { tag: '@browsers' }, async ({ editor }) => {
      const { page } = editor,
        to = async x => page.locator('#legend-items').evaluate((l, x) => (l.scrollLeft = x === 'end' ? l.scrollWidth : x), x);
      // in C4, one color for each system
      await editor.open(style === 'c4' ? Array.from({ length: 5 }, (_, i) => `s${i} = system "Another system ${i}"\n`).join('') : model('store'), { style });
      await editor.hideCode();
      if (style === 'sketch') await page.locator('.n.in').first().click();
      await expect.poll(() => legend(page)).toEqual(sides(false, true));
      await to(40);
      await expect.poll(() => legend(page)).toEqual(sides(true, true));
      await to('end');
      await expect.poll(() => legend(page)).toEqual(sides(true, false));
      // with a drawing that needs less of it, except in C4 Classic, whose legend is always the same
      await editor.load('a = system "A"');
      if (style === 'c4-classic') await to(0);
      await expect.poll(() => legend(page)).toEqual(sides(false, style === 'c4-classic'));
      // and where it takes more rows, as in a wide window
      await editor.load(model('store'));
      await page.setViewportSize({ width: 1280, height: 800 });
      await expect.poll(() => legend(page)).toEqual(sides(false, false));
    });
  });

test.describe('the legend under the finger', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });
  test('scrolls with it, and the drawing stays', async ({ editor }) => {
    const { page } = editor;
    await editor.open(model('store'));
    await editor.hideCode();
    await page.locator('.n.in').first().click();
    await expect.poll(() => legend(page)).toEqual(sides(false, true));
    const view = await editor.drawing.getAttribute('viewBox'),
      b = await page.locator('#legend-items').boundingBox(),
      cdp = await page.context().newCDPSession(page);
    const y = b.y + b.height / 2,
      at = x => [{ x, y }];
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: at(b.x + b.width - 40) });
    for (const d of [30, 60, 90, 120]) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: at(b.x + b.width - 40 - d) });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await expect.poll(async () => (await legend(page)).fades[0]).toBe(true);
    expect(await editor.drawing.getAttribute('viewBox')).toBe(view);
  });
});
