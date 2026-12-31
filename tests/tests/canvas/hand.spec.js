// The button of the hand in the toolbar. With the hand, a box with something inside opens with one click anywhere on it.
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { test, expect, Editor, STYLES, TOOL, handFrames, cursorName, titleOf } from '../../helpers.js';

// B is alone inside A, so it shows where A was: the second click of a double click would fall on it
const NESTED = 'a = system "A" {\n b = system "B" {\n  c = web "C"\n }\n}\n';
const SIDE = 'a = system "A" {\n c = web "C"\n}\ne = web "Empty"\na -> e\n';

// what is tested here is the hand, and the editor opens with Select
const openHand = async (editor, text, options) => {
  await editor.open(text, options);
  await editor.useHand();
};

const levelIs = (editor, level) => expect.poll(() => editor.level()).toBe(level);
// a point of a box, given as parts of its width and height; the middle is far from "Open: N parts"
async function at(editor, title, x = 0.5, y = 0.5) {
  let b;
  await expect.poll(async () => (b = await editor.box(title).boundingBox())).toBeTruthy();
  return [b.x + b.width * x, b.y + b.height * y];
}
const corner = (editor, title) => at(editor, title, 0.1, 0.12);
const openText = async (editor, title) => {
  const b = await editor.box(title).locator('.opener').boundingBox();
  return [b.x + b.width / 2, b.y + b.height / 2];
};
const cursor = (page, [x, y]) =>
  page.evaluate(([x, y]) => getComputedStyle(document.elementFromPoint(x, y)).cursor, [x, y]).then(cursorName);
const hover = async (page, p) => {
  await page.mouse.move(...p);
  return cursor(page, p);
};
const view = editor => editor.drawing.getAttribute('viewBox');
// the box of that title under a point
const boxAt = (page, p) =>
  page.evaluate(([x, y]) => document.elementFromPoint(x, y).closest('.n')?.getAttribute('aria-label'), p).then(titleOf);

for (const style of STYLES)
  test(`${style}: the magnifier is on the whole box that has something inside, and one click there opens it`, async ({
    editor,
  }) => {
    await openHand(editor, SIDE, { style });
    const page = editor.page;
    for (const p of [await corner(editor, 'A'), await at(editor, 'A'), await openText(editor, 'A')])
      expect(await hover(page, p)).toBe('own zoom-in');
    expect(await hover(page, await at(editor, 'Empty'))).toBe('own grab');
    await page.mouse.click(...(await corner(editor, 'A')));
    await levelIs(editor, 'Overview > A');
  });

test('one click on a box with nothing inside does nothing, and two enter it', async ({ editor }) => {
  await openHand(editor, SIDE);
  const page = editor.page,
    p = await at(editor, 'Empty'),
    before = await view(editor);
  await page.mouse.click(...p);
  expect(await editor.level()).toBe('Overview');
  expect(await view(editor)).toBe(before);
  await expect(editor.panel).toBeHidden();
  await page.mouse.dblclick(...p);
  await levelIs(editor, 'Overview > Empty');
});

test('dragging from a box moves the screen with the grabbing cursor, and does not open it', async ({ editor }) => {
  await openHand(editor, SIDE);
  const page = editor.page,
    m = page.mouse;
  for (const p of [await corner(editor, 'A'), await openText(editor, 'A')]) {
    const before = await view(editor);
    await m.move(...p);
    await m.down();
    await m.move(p[0] + 90, p[1] + 40, { steps: 5 });
    expect(await cursor(page, [p[0] + 90, p[1] + 40])).toBe('own grabbing');
    expect(await view(editor)).not.toBe(before);
    await m.up();
    expect(await editor.level()).toBe('Overview');
    expect(await cursor(page, [p[0] + 90, p[1] + 40])).toBe('own zoom-in');
  }
});

test('a small tremble of the hand is still a click', async ({ editor }) => {
  await openHand(editor, SIDE);
  const m = editor.page.mouse,
    [x, y] = await corner(editor, 'A');
  await m.move(x, y);
  await m.down();
  await m.move(x + 3, y + 2);
  await m.up();
  await levelIs(editor, 'Overview > A');
});

test('a double click enters one level only, and a later click opens the next one', async ({ editor }) => {
  await openHand(editor, NESTED);
  const page = editor.page,
    p = await at(editor, 'A');
  await page.mouse.click(...p);
  await levelIs(editor, 'Overview > A');
  expect(await boxAt(page, p), 'another box with contents is now under the mouse').toBe('B');
  await page.mouse.click(...p, { clickCount: 2 });
  await page.mouse.click(...p);
  expect(await editor.level()).toBe('Overview > A');
  await page.waitForTimeout(600);
  await page.mouse.click(...p);
  await levelIs(editor, 'Overview > A > B');
});

test('the second click of a double click does not cut the animation short', async ({ editor }) => {
  await openHand(editor, NESTED);
  const page = editor.page,
    p = await at(editor, 'A'),
    frames = await handFrames(page);
  await page.mouse.click(...p);
  await frames.run(100);
  const before = await frames.look();
  await page.mouse.click(...p);
  expect(await frames.pending(), 'still on the way').toBeGreaterThan(0);
  expect((await frames.look()).view).toEqual(before.view);
  const seen = await frames.run();
  expect(seen.length).toBeGreaterThan(500);
  expect(seen.at(-1).level).toBe('A');
});

test('a separate click in the middle of the animation still arrives at once and does its action', async ({
  editor,
}) => {
  await openHand(editor, NESTED);
  const page = editor.page,
    p = await at(editor, 'A'),
    frames = await handFrames(page);
  await page.mouse.click(...p);
  await frames.run(600);
  expect(await frames.pending()).toBeGreaterThan(0);
  await page.mouse.click(...p);
  await frames.run();
  expect(await editor.level()).toBe('Overview > A > B');
});

test('while the space bar holds the hand, a click opens nothing and the cursor does not promise to', async ({
  editor,
}) => {
  await editor.open(SIDE);
  await editor.useSelect();
  // in the code, the space bar writes
  await editor.code.blur();
  const page = editor.page,
    spots = [await corner(editor, 'A'), await openText(editor, 'A')];
  await page.keyboard.down('Space');
  for (const p of spots) {
    expect(await hover(page, p)).toBe('own grab');
    await page.mouse.click(...p);
    await page.mouse.dblclick(...p);
  }
  expect(await editor.level()).toBe('Overview');
  await page.keyboard.up('Space');
  await expect(editor.button('Select')).toHaveAttribute('aria-pressed', 'true');
  expect(await editor.level()).toBe('Overview');
});

test('with Select, one click selects, two open, and "Open" opens with one', async ({ editor }) => {
  await editor.open(SIDE);
  await editor.useSelect();
  const page = editor.page,
    p = await corner(editor, 'A');
  expect(await hover(page, p)).toBe('pointer');
  await page.mouse.click(...p);
  await expect(editor.panel).toBeVisible();
  expect(await editor.level()).toBe('Overview');
  await page.waitForTimeout(600);
  await page.mouse.dblclick(...(await corner(editor, 'A')));
  await levelIs(editor, 'Overview > A');
  await page.locator('#levels .level-step').first().click();
  await levelIs(editor, 'Overview');
  await page.mouse.click(...(await openText(editor, 'A')));
  await levelIs(editor, 'Overview > A');
});

test('the right and the middle buttons do not open with one click', async ({ editor }) => {
  await openHand(editor, SIDE);
  const p = await corner(editor, 'A');
  for (const button of ['right', 'middle']) {
    // twice in a row: a double click of these buttons does nothing either
    await editor.page.mouse.click(...p, { button });
    await editor.page.mouse.click(...p, { button });
    expect(await editor.level()).toBe('Overview');
  }
});

test('the click that closes a menu does not open the box under it', async ({ editor }) => {
  await openHand(editor, SIDE);
  const page = editor.page;
  for (const [button, menu] of [
    ['Menu', '#menu'],
    [/^Zoom options/, '#zoom-menu'],
    ['More types', '#types'],
  ]) {
    await editor.button(button).click();
    await expect(page.locator(menu)).toBeVisible();
    await page.mouse.click(...(await at(editor, 'A', 0.9, 0.5)));
    await expect(page.locator(menu)).toBeHidden();
    expect(await editor.level(), menu).toBe('Overview');
  }
  await page.mouse.click(...(await at(editor, 'A', 0.9, 0.5)));
  await levelIs(editor, 'Overview > A');
});

for (const [system, platform, level] of [
  ['on a Mac, where it is the right button, does not open', 'MacIntel', 'Overview'],
  ['on Windows is a click like any other', 'Win32', 'Overview > A'],
  ['on Linux is a click like any other', 'Linux x86_64', 'Overview > A'],
])
  test(`Ctrl and click ${system}`, async ({ editor }) => {
    const page = editor.page;
    await page.addInitScript(p => Object.defineProperty(navigator, 'platform', { get: () => p }), platform);
    await openHand(editor, SIDE);
    await page.keyboard.down('Control');
    await page.mouse.click(...(await corner(editor, 'A')));
    await page.keyboard.up('Control');
    await levelIs(editor, level);
  });

test('touch: a tap opens a box; panning, pinching and resting two fingers on it do not', async ({ browser }) => {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }),
    editor = new Editor(page),
    errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await editor.open(NESTED);
  await editor.button('Diagram only').tap();
  await page.waitForTimeout(200);
  const cdp = await page.context().newCDPSession(page),
    touch = (type, ...points) =>
      cdp.send('Input.dispatchTouchEvent', {
        type,
        touchPoints: points.map(([x, y], id) => ({ x, y, id })),
      }),
    [x, y] = await at(editor, 'A');

  // one finger pans
  let before = await view(editor);
  await touch('touchStart', [x, y]);
  for (const d of [15, 30, 45]) await touch('touchMove', [x + d, y + d]);
  await touch('touchEnd');
  await expect.poll(() => view(editor)).not.toBe(before);
  expect(await editor.level()).toBe('Overview');

  // two fingers pinch
  let [a, b] = await at(editor, 'A');
  before = await view(editor);
  await touch('touchStart', [a - 10, b]);
  await touch('touchStart', [a - 10, b], [a + 10, b]);
  for (const d of [20, 30, 45]) await touch('touchMove', [a - d, b], [a + d, b]);
  await touch('touchEnd');
  await expect.poll(() => view(editor)).not.toBe(before);
  expect(await editor.level()).toBe('Overview');

  // two fingers that do not move
  [a, b] = await at(editor, 'A');
  await touch('touchStart', [a - 10, b]);
  await touch('touchStart', [a - 10, b], [a + 10, b]);
  await touch('touchEnd');
  expect(await editor.level()).toBe('Overview');

  // a double tap enters one level
  await page.waitForTimeout(600);
  const p = await at(editor, 'A');
  await page.touchscreen.tap(...p);
  // the finger does not come down in the same place
  await page.touchscreen.tap(p[0] + 30, p[1] + 25);
  await levelIs(editor, 'Overview > A');
  await page.waitForTimeout(600);
  expect(await editor.level()).toBe('Overview > A');
  expect(errors).toEqual([]);
  await page.close();
});

// the tools that are marked as in use, by their names
const inUse = page =>
  page.locator('#toolbar [data-tool][aria-pressed=true]').evaluateAll(l => l.map(b => b.dataset.tool));

for (const [locale, name, description] of [
  ['en-US', 'Select', /^Select and move elements/],
  ['pt-BR', 'Selecionar', /^Seleciona e move elementos/],
])
  for (const look of ['light', 'dark', 'forced colors'])
    test.describe(`${locale}, ${look}`, () => {
      test.use({ locale });
      test('the editor opens with Select marked, with its bar, at any size', async ({ page, editor }) => {
        if (look === 'forced colors') await page.emulateMedia({ forcedColors: 'active' });
        for (const [width, height] of [[1440, 900], [1440, 420], [1280, 800], [860, 800], [390, 844], [568, 320]]) {
          await page.setViewportSize({ width, height });
          await page.goto(pathToFileURL(path.join(TOOL, 'editor.html')).href);
          // the browser keeps the theme from then on
          if (look === 'dark' && width === 1440 && height === 900) await page.locator('#theme').click();
          await expect(page.locator('#canvas'), look).toHaveClass(look === 'dark' ? /dark/ : /light/);
          for (const mode of ['both', 'diagram']) {
            await page.locator('#screen-' + mode).click();
            await editor.painted();
            const where = `${width} x ${height}, ${mode}`,
              select = page.locator('#toolbar button').first();
            await expect(select, where).toHaveAccessibleName(name);
            await expect(select, where).toHaveAccessibleDescription(description);
            await expect(select, where).toBeInViewport({ ratio: 1 });
            expect(await inUse(page), where).toEqual(['select']);
            await expect(page.locator('#toolbar [data-tool][aria-pressed=false]'), where).toHaveCount(2);
            // the bar, and not only the color: at the left or, where the toolbar lies down, under it
            const [bar, tone, plain] = await select.evaluate(b => {
              const s = getComputedStyle(b, '::before');
              return [[s.borderLeftWidth, s.borderBottomWidth], s.borderLeftColor, getComputedStyle(b).backgroundColor];
            });
            expect(bar, where).toEqual(width > 860 ? ['3px', '0px'] : ['0px', '3px']);
            expect(tone, where).not.toBe(plain);
          }
        }
      });
    });

test('the button of the hand turns it on, by mouse and by keyboard', { tag: '@browsers' }, async ({ editor }) => {
  await editor.open(SIDE);
  const page = editor.page,
    hand = editor.button('Hand');
  await editor.select('A');
  expect(await inUse(page)).toEqual(['select']);
  await hand.click();
  expect(await inUse(page)).toEqual(['hand']);
  await expect(editor.panel).toBeHidden();
  // once more goes back to Select
  await hand.click();
  expect(await inUse(page)).toEqual(['select']);
  await hand.click();
  expect(await hover(page, await at(editor, 'A'))).toBe('own zoom-in');
  await editor.button('Connect').click();
  expect(await inUse(page)).toEqual(['connect']);
  await hand.focus();
  await page.keyboard.press('Enter');
  expect(await inUse(page)).toEqual(['hand']);
  await expect(editor.toast).toBeHidden();
  // V goes to Select, and H back
  await page.keyboard.press('v');
  expect(await inUse(page)).toEqual(['select']);
  await page.keyboard.press('h');
  expect(await inUse(page)).toEqual(['hand']);
  await page.mouse.click(...(await at(editor, 'A')));
  await levelIs(editor, 'Overview > A');
});

test('the space bar keeps the tool marked, and the hand chosen while it is held stays', async ({ editor }) => {
  await editor.open(SIDE);
  await editor.useSelect();
  await editor.code.blur();
  const page = editor.page,
    p = await at(editor, 'Empty');
  await page.keyboard.down('Space');
  expect(await inUse(page)).toEqual(['select']);
  expect(await hover(page, p)).toBe('own grab');
  await page.keyboard.up('Space');
  expect(await inUse(page)).toEqual(['select']);
  expect(await cursor(page, p)).toBe('pointer');
  await page.keyboard.down('Space');
  await editor.button('Hand').click();
  await page.keyboard.up('Space');
  expect(await inUse(page)).toEqual(['hand']);
  // the tool in use is the one that is marked
  expect(await hover(page, p)).toBe('own grab');
});

test.describe('by touch, on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });
  test('a tap on the hand goes back to it, and a tap on a box opens it', async ({ editor }) => {
    await editor.open(SIDE);
    await editor.hideCode();
    await editor.button('Select').tap();
    expect(await inUse(editor.page)).toEqual(['select']);
    await editor.button('Hand').tap();
    expect(await inUse(editor.page)).toEqual(['hand']);
    await editor.page.touchscreen.tap(...(await at(editor, 'A')));
    await levelIs(editor, 'Overview > A');
  });
});
