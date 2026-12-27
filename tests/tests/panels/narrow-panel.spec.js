// On a narrow screen the panel is at the bottom, over the drawing: the drawing goes up with it, only as much as the box
// in the panel needs, and comes back when it closes.
import { test, expect, handFrames } from '../../helpers.js';

const PHONE = { width: 390, height: 844 };
const COLUMN = `top = service "Top"
middle = service "Middle"
shop = system "Shop" {
  one = service "One"
  two = service "Two"
  three = service "Three"
  four = service "Four"
  one -> two "Asks"
  two -> three "Asks"
  three -> four "Asks"
}
low = service "Low"
bottom = service "Bottom"
top -> middle "Asks"
middle -> shop "Sends"
shop -> low "Keeps the order"
low -> bottom "Tells"
`;

test.use({ viewport: PHONE });

const view = editor => editor.drawing.evaluate(d => d.getAttribute('viewBox').split(' ').map(Number));

// far enough to be seen, in units of the drawing
const same = (a, b) => a.every((v, i) => Math.abs(v - b[i]) < 0.5);
const isAt = async (editor, v) => expect.poll(async () => same(await view(editor), v), { message: 'back to the view' }).toBe(true);

// the part that nothing covers, on the screen
const freePart = page =>
  page.evaluate(() => {
    const rect = id => document.getElementById(id).getBoundingClientRect(),
      panel = document.getElementById('panel');
    return { top: rect('toolbar').bottom, bottom: panel.hidden ? rect('legend').top : rect('panel').top };
  });

const shows = async (editor, target) => {
  const [b, free] = [await target.boundingBox(), await freePart(editor.page)];
  return b.y >= free.top && b.y + b.height <= free.bottom && b.x >= 0 && b.x + b.width <= editor.page.viewportSize().width;
};
const showsBox = (editor, title) =>
  expect.poll(() => shows(editor, editor.box(title)), { message: `${title} shows whole` }).toBe(true);

const open = async (editor, options, text = COLUMN) => {
  await editor.open(text, options);
  await editor.hideCode();
  await editor.useSelect();
  return view(editor);
};
const tap = async (editor, title) => {
  await editor.box(title).click(await editor.point(title));
  await expect(editor.panel).toBeVisible();
};
const close = async editor => {
  await editor.panel.getByRole('button', { name: 'Close' }).click();
  await expect(editor.panel).toBeHidden();
};
// the middle button moves the screen with any tool
const pan = async (editor, dx, dy) => {
  const { mouse } = editor.page;
  await mouse.move(200, 250);
  await mouse.down({ button: 'middle' });
  await mouse.move(200 + dx, 250 + dy, { steps: 4 });
  await mouse.up({ button: 'middle' });
};

for (const style of ['sketch', 'c4', 'c4-classic'])
  test(`${style}: the lowest box shows whole above the panel, and closing comes back`, { tag: '@browsers' }, async ({ editor }) => {
    const home = await open(editor, { style });
    await tap(editor, 'Bottom');
    await showsBox(editor, 'Bottom');
    const raised = await view(editor);
    expect(same(raised, home), 'the drawing went up').toBe(false);
    // only up, and with the same zoom
    expect(same([raised[0], home[1], raised[2], raised[3]], home)).toBe(true);
    // no more than it needs: the box is right above the panel
    const b = await editor.box('Bottom').boundingBox();
    expect((await freePart(editor.page)).bottom - b.y - b.height).toBeLessThan(b.height);
    await close(editor);
    await isAt(editor, home);
  });

test('with wider letters in the page, the lowest box also shows whole', async ({ editor }) => {
  await editor.open(COLUMN);
  await editor.page.addStyleTag({ content: '*, #drawing text { font-family: Verdana, "DejaVu Sans" !important; }' });
  await editor.hideCode();
  await editor.useSelect();
  const home = await view(editor);
  await tap(editor, 'Bottom');
  await showsBox(editor, 'Bottom');
  await close(editor);
  await isAt(editor, home);
});

test('a box that already shows does not move the drawing', async ({ editor }) => {
  const home = await open(editor);
  await tap(editor, 'Top');
  await showsBox(editor, 'Top');
  expect(await view(editor)).toEqual(home);
  await close(editor);
  expect(await view(editor)).toEqual(home);
});

test('an arrow shows whole, and one that does not fit shows its text', async ({ editor }) => {
  const home = await open(editor),
    arrow = editor.arrow('low', 'bottom');
  await editor.selectArrow('low', 'bottom');
  // the line itself: what the browser gives as its box counts the width of the stroke
  const ends = () =>
    arrow.locator('.hit-path').evaluate(p =>
      [0, p.getTotalLength()].map(at => p.getPointAtLength(at).matrixTransform(p.getScreenCTM()).y),
    );
  await expect
    .poll(async () => {
      const [ys, free] = [await ends(), await freePart(editor.page)];
      return Math.min(...ys) >= free.top && Math.max(...ys) <= free.bottom;
    })
    .toBe(true);
  expect(same(await view(editor), home)).toBe(false);
  await close(editor);
  await isAt(editor, home);

  // closer, until the arrow is taller than what is left above the panel
  for (let i = 0; i < 9; i++) await editor.page.keyboard.press('Control++');
  // its middle goes to where the panel will be, and its start stays above
  const [from, to] = await ends();
  await pan(editor, 0, 440 - (from + to) / 2);
  await editor.selectArrow('low', 'bottom');
  const text = editor.arrow('low', 'bottom').locator('text').first();
  await expect
    .poll(async () => {
      const [b, free] = [await text.boundingBox(), await freePart(editor.page)];
      return b.y + b.height / 2 >= free.top && b.y + b.height / 2 <= free.bottom;
    })
    .toBe(true);
});

test('another box with the panel open shows too, and closing comes back to the first place', async ({ editor }) => {
  const home = await open(editor);
  await editor.selectArrow('low', 'bottom');
  await expect.poll(async () => same(await view(editor), home)).toBe(false);
  const raised = await view(editor);
  // the panel covers this one, except for its top edge
  const b = await editor.box('Bottom').boundingBox(),
    { bottom } = await freePart(editor.page);
  expect(b.y + b.height).toBeGreaterThan(bottom);
  await editor.page.mouse.click(b.x + b.width * 0.15, (b.y + bottom) / 2);
  await expect(editor.page.locator('#box-title')).toHaveValue('Bottom');
  await showsBox(editor, 'Bottom');
  const higher = await view(editor);
  expect(same(higher, raised)).toBe(false);
  // this one shows already
  await tap(editor, 'Low');
  await showsBox(editor, 'Low');
  expect(same(await view(editor), higher)).toBe(true);
  await close(editor);
  await isAt(editor, home);
});

test('several boxes: the last one chosen shows when they do not fit together', async ({ editor }) => {
  const home = await open(editor);
  // a rectangle around all
  const [first, last] = [await editor.box('Top').boundingBox(), await editor.box('Bottom').boundingBox()],
    { mouse } = editor.page;
  await mouse.move(first.x - 40, first.y + 5);
  await mouse.down();
  await mouse.move(last.x + last.width + 40, last.y + last.height - 5, { steps: 4 });
  await mouse.up();
  await expect(editor.panel).toContainText('Top, Middle, Shop, Low, Bottom');
  await showsBox(editor, 'Bottom');
  await close(editor);
  await isAt(editor, home);
});

test('the screen moved or zoomed by the person stays where it is', { tag: '@browsers' }, async ({ editor }) => {
  await open(editor);
  await tap(editor, 'Bottom');
  await showsBox(editor, 'Bottom');
  await pan(editor, 40, 60);
  const panned = await view(editor);
  await close(editor);
  expect(same(await view(editor), panned)).toBe(true);

  // and also after another box is chosen
  await tap(editor, 'Bottom');
  await pan(editor, -20, 50);
  await tap(editor, 'Low');
  await showsBox(editor, 'Low');
  const other = await view(editor);
  await close(editor);
  expect(same(await view(editor), other)).toBe(true);

  await tap(editor, 'Low');
  await editor.page.keyboard.press('Control+-');
  const zoomed = await view(editor);
  await close(editor);
  expect(same(await view(editor), zoomed)).toBe(true);
});

test.describe('with the fingers', () => {
  test.use({ hasTouch: true });
  test('a pinch with the panel open: closing does not come back', async ({ editor, page }) => {
    const home = await open(editor);
    await tap(editor, 'Bottom');
    await showsBox(editor, 'Bottom');
    const cdp = await page.context().newCDPSession(page),
      touch = (type, ...points) =>
        cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points.map(([x, y], id) => ({ x, y, id })) });
    await touch('touchStart', [170, 220]);
    await touch('touchStart', [170, 220], [210, 220]);
    for (const d of [10, 20, 30]) await touch('touchMove', [170 - d, 220], [210 + d, 220]);
    await touch('touchEnd');
    const pinched = await view(editor);
    expect(Math.abs(pinched[2] - home[2])).toBeGreaterThan(1);
    await close(editor);
    expect(same(await view(editor), pinched)).toBe(true);
  });
});

test('typing in a field keeps the box above the panel, and a new arrangement is the place to come back to', async ({ editor, page }) => {
  const home = await open(editor);
  await tap(editor, 'Bottom');
  await showsBox(editor, 'Bottom');
  const raised = await view(editor);
  await editor.panel.getByLabel('Technology').fill('Node');
  await editor.waitDrawing();
  expect(same(await view(editor), raised)).toBe(true);
  // the panel grows with what opens in it
  await editor.panel.getByRole('button', { name: /add/i }).click();
  await showsBox(editor, 'Bottom');
  await page.locator('#theme').click();
  await showsBox(editor, 'Bottom');
  await close(editor);
  await isAt(editor, home);

  await tap(editor, 'Bottom');
  await page.locator('#box-side').selectOption('right');
  await page.locator('#box-reference').selectOption('low');
  await showsBox(editor, 'Bottom');
  await close(editor);
  // the whole drawing, fitted
  const now = await view(editor);
  await page.keyboard.press('Shift+1');
  await isAt(editor, now);
});

test('undo, another level and another drawing go where they always went', async ({ editor, page }) => {
  const home = await open(editor);
  await tap(editor, 'Bottom');
  // not in the same step of undo as the text of the test
  await page.waitForTimeout(1000);
  await editor.panel.getByLabel('Title').fill('Last');
  await editor.waitDrawing();
  await page.locator('#box-title').blur();
  await page.keyboard.press('Control+z');
  await expect(editor.panel).toBeHidden();
  await isAt(editor, home);

  // away from "Open: 4 parts"
  const shop = await editor.box('Shop').boundingBox();
  await page.mouse.click(shop.x + shop.width * 0.15, shop.y + shop.height * 0.2);
  await editor.panel.locator('[data-action="open"]').click();
  await expect.poll(() => editor.level()).toBe('Overview > Shop');
  const level = await view(editor);
  await tap(editor, 'Four');
  await showsBox(editor, 'Four');
  await close(editor);
  await isAt(editor, level);
  // not a double click with the next one
  await page.waitForTimeout(600);

  await tap(editor, 'Four');
  await page.keyboard.press('Escape');
  await isAt(editor, level);
  await page.waitForTimeout(600);
  await tap(editor, 'Four');
  await page.goBack();
  await expect.poll(() => editor.level()).toBe('Overview');
  await isAt(editor, home);
});

test('changing the language with the panel open keeps the box in sight', async ({ editor, page }) => {
  const home = await open(editor);
  await tap(editor, 'Bottom');
  await editor.menu('Preferences');
  await page.getByRole('menuitemradio', { name: 'Português', exact: true }).click();
  await expect(page.locator('#panel h2')).toHaveText('Propriedades');
  await showsBox(editor, 'Bottom');
  await page.locator('#panel [data-action="close"]').click();
  await isAt(editor, home);
});

test('another style with the panel open, and undoing a new place, also fit the drawing', async ({ editor, page }) => {
  await open(editor);
  await tap(editor, 'Bottom');
  await editor.setStyle('c4');
  await showsBox(editor, 'Bottom');
  await close(editor);
  const fitted = await view(editor);
  await page.keyboard.press('Shift+1');
  await isAt(editor, fitted);

  await page.waitForTimeout(1000);
  await tap(editor, 'Bottom');
  await page.locator('#box-side').selectOption('right');
  await page.locator('#box-reference').selectOption('low');
  await showsBox(editor, 'Bottom');
  await page.locator('#box-reference').blur();
  await page.keyboard.press('Control+z');
  await expect(editor.panel).toBeHidden();
  await isAt(editor, fitted);
});

test('turning the phone fits the drawing again, with the box in sight, and closing shows it all', async ({ editor, page }) => {
  await open(editor);
  await tap(editor, 'Bottom');
  await showsBox(editor, 'Bottom');
  await page.setViewportSize({ width: 844, height: 390 });
  await editor.painted();
  // lying down, the panel leaves less than a box: it shows from its top
  await expect
    .poll(async () => {
      const [b, free] = [await editor.box('Bottom').boundingBox(), await freePart(page)];
      return b.y >= free.top && b.y < free.bottom && b.x >= 0 && b.x + b.width <= 844;
    })
    .toBe(true);
  await page.setViewportSize(PHONE);
  await editor.painted();
  await showsBox(editor, 'Bottom');
  await close(editor);
  const now = await view(editor);
  await page.keyboard.press('Shift+1');
  await isAt(editor, now);
});

for (const reducedMotion of ['reduce', 'no-preference'])
  test(`after a look at the code, the box still shows, and closing shows it all: motion ${reducedMotion}`, { tag: '@browsers' }, async ({ editor, page }) => {
    const home = await open(editor);
    await page.emulateMedia({ reducedMotion });
    await tap(editor, 'Bottom');
    await showsBox(editor, 'Bottom');
    for (const [away, back] of [['Code only', 'Diagram only'], ['Side by side', 'Diagram only'], ['Code only', 'Side by side']]) {
      await editor.button(away).click();
      await editor.painted();
      await editor.button(back).click();
      // what comes with the new size has run
      await editor.painted();
      await editor.painted();
      await expect(editor.panel).toBeVisible();
      if (back === 'Diagram only') await showsBox(editor, 'Bottom');
    }
    await editor.button('Diagram only').click();
    await editor.painted();
    await showsBox(editor, 'Bottom');
    await close(editor);
    await isAt(editor, home);
  });

// where the browser takes the room of the keyboard from the page, as Firefox does on Android
test('a window that loses the room of the keyboard keeps the box in sight', async ({ editor, page }) => {
  await open(editor);
  await tap(editor, 'Bottom');
  await editor.panel.getByLabel('Title').focus();
  await page.setViewportSize({ width: 390, height: 520 });
  await editor.painted();
  await showsBox(editor, 'Bottom');
  await expect(editor.panel.getByLabel('Title')).toBeFocused();
});

test('with the keyboard, closing gives the focus to the box and comes back', async ({ editor, page }) => {
  const home = await open(editor);
  await editor.box('Bottom').focus();
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Tab');
  await expect(editor.box('Bottom')).toBeFocused();
  await page.keyboard.press('Control+Enter');
  await showsBox(editor, 'Bottom');
  await page.locator('#box-title').focus();
  await page.keyboard.press('Escape');
  await expect(editor.box('Bottom')).toBeFocused();
  await showsBox(editor, 'Bottom');
  await isAt(editor, home);
});

test('with animations, the drawing slides up and slides back, and a new drawing in the middle does not stop it', async ({ editor, page }) => {
  const home = await open(editor),
    frames = await handFrames(page),
    halfway = (seen, from, to) => seen.some(s => !same(s.view, from) && !same(s.view, to));
  await tap(editor, 'Bottom');
  let seen = await frames.run();
  const raised = seen.at(-1).view;
  expect(same(raised, home)).toBe(false);
  expect(halfway(seen, home, raised)).toBe(true);
  await showsBox(editor, 'Bottom');
  await close(editor);
  seen = await frames.run();
  expect(halfway(seen, raised, home)).toBe(true);
  expect(same(seen.at(-1).view, home)).toBe(true);

  // drawn again halfway up
  await tap(editor, 'Bottom');
  await frames.run(60);
  await page.evaluate(() => document.getElementById('theme').click());
  await frames.finish();
  expect(same(await view(editor), raised)).toBe(true);
  // pressed halfway back
  await close(editor);
  await frames.run(60);
  await page.mouse.move(8, 400);
  await page.mouse.down({ button: 'middle' });
  await page.mouse.up({ button: 'middle' });
  await frames.finish();
  expect(same(await view(editor), home)).toBe(true);
});

test.describe('on a wide screen', () => {
  test.use({ viewport: { width: 1440, height: 900 } });
  test('the panel at the side does not take the drawing up', async ({ editor }) => {
    await open(editor);
    // no longer fitted, so that the panel does not fit it again
    await editor.page.keyboard.press('Control+-');
    const home = await view(editor);
    await tap(editor, 'Bottom');
    // it may only go to the side, away from the panel, and stays there
    const beside = await view(editor);
    expect(same(beside.slice(1), home.slice(1))).toBe(true);
    await close(editor);
    expect(same(await view(editor), beside)).toBe(true);
  });
});
