// The tool that the editor opens with and goes back to: Select or, where the main pointer is the finger, the hand.
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { test, expect, handFrames, TOOL } from '../../helpers.js';

const URL_ = pathToFileURL(path.join(TOOL, 'editor.html')).href,
  SHOP = 'shop = system "Shop" {\n  site = web "Site"\n  api = service "API"\n}\nuser = person "Customer"\nempty = system "Empty"\nuser -> shop.site "Buys"\n';

// the tools that are marked as in use, by their names
const inUse = page =>
  page.locator('#toolbar [data-tool][aria-pressed=true]').evaluateAll(l => l.map(b => b.dataset.tool).join());
const useIs = (page, tool, message) => expect.poll(() => inUse(page), message).toBe(tool);
const levelIs = (editor, level) => expect.poll(() => editor.level()).toBe(level);
const blur = page => page.evaluate(() => document.activeElement.blur());
const NAMES = { hand: 'Hand', select: 'Select', connect: 'Connect' },
  KEYS = { hand: 'h', select: 'v', connect: 'l' };
// marks a tool, whatever was marked before
const mark = async (editor, tool) => {
  if ((await inUse(editor.page)) !== tool) await editor.button(NAMES[tool]).click();
  await useIs(editor.page, tool);
};
const openText = async (editor, title) => {
  const b = await editor.box(title).locator('.opener').boundingBox();
  return [b.x + b.width / 2, b.y + b.height / 2];
};
// around all the boxes of the level, from a point of the background
const dragAround = async (editor, { release = true } = {}) => {
  const { x, y, width, height } = await editor.drawing.boundingBox(),
    { mouse } = editor.page;
  await mouse.move(x + width - 12, y + height * 0.12);
  await mouse.down();
  await mouse.move(x + 90, y + height * 0.85, { steps: 5 });
  if (release) await mouse.up();
};

// every way of going back to the tool of the start
const goesBack = (rest, others) => {
  test(`the active tool, clicked again or by its key, goes back to ${rest}`, { tag: '@browsers' }, async ({ editor }) => {
    await editor.open(SHOP);
    const { page } = editor;
    for (const tool of ['hand', 'select', 'connect']) {
      await mark(editor, tool);
      await editor.button(NAMES[tool]).click();
      await useIs(page, rest, `${tool}, clicked again`);
      await mark(editor, tool);
      await blur(page);
      await page.keyboard.press(KEYS[tool]);
      await useIs(page, rest, `${tool}, by its key`);
    }
    await expect(editor.toast).toBeHidden();
  });

  test(`Esc on the Overview goes back to ${rest}, and in a level it goes up and keeps the tool`, async ({ editor }) => {
    await editor.open(SHOP);
    const { page } = editor;
    for (const tool of others) {
      await mark(editor, tool);
      await blur(page);
      await page.keyboard.press('Escape');
      await useIs(page, rest, tool);
    }
    // Connect ends first, and the level stays
    await editor.enter('Shop');
    await editor.button('Connect').click();
    await blur(page);
    await page.keyboard.press('Escape');
    await useIs(page, rest, 'Connect, in a level');
    expect(await editor.level()).toBe('Overview > Shop');
    const other = others.find(tool => tool !== 'connect');
    await mark(editor, other);
    await blur(page);
    // held down, it goes up one level only and keeps the tool
    await page.keyboard.down('Escape');
    await levelIs(editor, 'Overview');
    for (let i = 0; i < 3; i++) await page.keyboard.down('Escape');
    await page.keyboard.up('Escape');
    expect(await inUse(page)).toBe(other);
    await page.keyboard.press('Escape');
    await useIs(page, rest);
  });

  test(`opening another drawing, or the page again, goes back to ${rest}`, async ({ editor }) => {
    const { page } = editor;
    await editor.open(SHOP);
    for (const tool of others) {
      await mark(editor, tool);
      await editor.menu('New');
      await expect(editor.toast).toBeVisible();
      await useIs(page, rest, `${tool}, new diagram`);
      await mark(editor, tool);
      await editor.menu('Examples', 'E-commerce');
      await useIs(page, rest, `${tool}, example`);
      await mark(editor, tool);
      await page.reload();
      await useIs(page, rest, `${tool}, page opened again`);
    }
  });
};

test.describe('with the mouse', () => {
  test('the editor opens with Select: a click selects, "Open" and two clicks enter', { tag: '@browsers' }, async ({ editor }) => {
    const { page } = editor;
    await page.goto(URL_);
    await useIs(page, 'select');
    await editor.open(SHOP);
    await editor.hideCode();
    await useIs(page, 'select');
    await editor.box('Shop').click(await editor.point('Shop'));
    await expect(editor.panel.getByLabel('Title')).toHaveValue('Shop');
    expect(await editor.level()).toBe('Overview');
    await page.keyboard.press('Escape');
    await expect(editor.panel).toBeHidden();
    // one click on the text, in the three styles
    for (const style of ['sketch', 'c4', 'c4-classic']) {
      await editor.setStyle(style);
      await page.mouse.click(...(await openText(editor, 'Shop')));
      await levelIs(editor, 'Overview > Shop');
      expect(await inUse(page), 'the tool stays').toBe('select');
      await blur(page);
      await page.keyboard.press('Escape');
      await levelIs(editor, 'Overview');
    }
    await editor.enter('Shop');
  });

  test('a double click on "Open" enters one level only', async ({ editor }) => {
    // each box is alone in the one above, so the next "Open" comes under the pointer
    await editor.open('a = system "A" {\n b = system "B" {\n  c = system "C" {\n   d = web "D"\n  }\n }\n}\n');
    const { page } = editor;
    for (const style of ['sketch', 'c4', 'c4-classic']) {
      await editor.setStyle(style);
      const [x, y] = await openText(editor, 'A');
      await page.evaluate(
        ([x, y]) => {
          // both clicks in one go, however slow the machine is
          for (let i = 0; i < 2; i++)
            for (const [type, buttons] of [['pointerdown', 1], ['pointerup', 0]])
              document.elementFromPoint(x, y).dispatchEvent(
                new PointerEvent(type, { bubbles: true, pointerId: 1, pointerType: 'mouse', button: 0, buttons, clientX: x, clientY: y }),
              );
        },
        [x, y],
      );
      await levelIs(editor, 'Overview > A');
      await blur(page);
      await page.keyboard.press('Escape');
      await levelIs(editor, 'Overview');
    }
  });

  test('dragging the background selects boxes, as the editor opens', async ({ editor }) => {
    await editor.open(SHOP);
    await editor.hideCode();
    const view = await editor.drawing.getAttribute('viewBox');
    await dragAround(editor);
    await expect(editor.panel).toContainText('3 elements');
    expect(await editor.drawing.getAttribute('viewBox')).toBe(view);
    expect(await editor.text()).toBe(SHOP);
  });

  goesBack('select', ['hand', 'connect']);

  // what turns Select on by itself, from the hand
  for (const [what, act] of [
    [
      'pasting',
      async editor => {
        await editor.page.evaluate(() => {
          const data = new DataTransfer();
          data.setData('text/plain', 'z = web "Pasted"\n');
          document.body.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }));
        });
        await expect(editor.box('Pasted')).toBeVisible();
      },
    ],
    [
      'editing a connection from the list of connected boxes',
      async editor => {
        await editor.box('Customer').focus();
        await editor.page.keyboard.press('g');
        await expect(editor.page.locator('#linked')).toBeFocused();
        await editor.page.keyboard.press('Control+Enter');
        await expect(editor.panel.locator('#link-sentence')).toBeFocused();
      },
    ],
  ])
    test(`${what} turns Select on`, async ({ editor }) => {
      await editor.open(SHOP);
      await editor.useHand();
      await blur(editor.page);
      await act(editor);
      await expect(editor.panel).toBeVisible();
      await useIs(editor.page, 'select');
    });

  test('Select pressed again keeps what is selected', async ({ editor }) => {
    await editor.open(SHOP);
    await editor.select('Customer');
    await editor.button('Select').click();
    await expect(editor.panel.getByLabel('Title')).toHaveValue('Customer');
    await editor.page.keyboard.press('v');
    await expect(editor.panel.getByLabel('Title')).toHaveValue('Customer');
    // another tool clears it
    await editor.page.keyboard.press('h');
    await useIs(editor.page, 'hand');
    await expect(editor.panel).toBeHidden();
  });

  test('H turns the hand on and V turns Select on, once for each press, and not in a field', { tag: '@browsers' }, async ({ editor }) => {
    await editor.open(SHOP);
    const { page } = editor,
      k = page.keyboard;
    await blur(page);
    await k.press('h');
    await useIs(page, 'hand');
    await k.press('v');
    await useIs(page, 'select');
    // held down, the key repeats: an odd and an even number of times
    for (const times of [2, 3]) {
      for (let i = 0; i < times; i++) await k.down('h');
      await k.up('h');
      expect(await inUse(page), `H, ${times} times`).toBe('hand');
      await k.press('v');
    }
    await editor.select('Customer');
    await editor.panel.getByLabel('Title').fill('');
    await k.type('hv');
    await expect(editor.panel.getByLabel('Title')).toHaveValue('hv');
    expect(await inUse(page)).toBe('select');
    // chosen while the space bar is held, it stays
    await k.press('Escape');
    await blur(page);
    await k.down('Space');
    expect(await inUse(page)).toBe('select');
    await k.press('h');
    await k.up('Space');
    expect(await inUse(page)).toBe('hand');
    await expect(page.locator('#canvas')).toHaveClass(/hand/);
  });

  test('the hand has its key in the tip, in the button and in the help', async ({ editor }) => {
    await editor.open(SHOP);
    const { page } = editor;
    await editor.button('Hand').hover();
    await expect(page.locator('#tip')).toHaveText('HandH');
    await expect(editor.button('Hand')).toHaveAttribute('aria-keyshortcuts', 'H');
    await page.keyboard.press('?');
    await expect(page.locator('#shortcuts-list section').first().locator('p').nth(1)).toHaveText('Use the hand, to move the screenH');
    await expect(page.locator('#shortcuts-list')).toContainText('on the Overview, back to Select');
  });
});

test.describe('with the finger', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

  test('the editor opens with the hand: a finger on the background moves the screen', { tag: '@browsers' }, async ({ editor, browserName }) => {
    const { page } = editor;
    await page.goto(URL_);
    await useIs(page, 'hand');
    await editor.open(SHOP);
    await editor.hideCode();
    await useIs(page, 'hand');
    // only Chromium lets a test move a finger
    if (browserName === 'chromium') {
      const before = await editor.drawing.getAttribute('viewBox'),
        b = await editor.drawing.boundingBox(),
        cdp = await page.context().newCDPSession(page),
        touch = (type, ...touchPoints) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints }),
        [x, y] = [b.x + 20, b.y + b.height * 0.8];
      await touch('touchStart', { x, y });
      for (const d of [15, 30, 45]) await touch('touchMove', { x: x + d, y });
      await touch('touchEnd');
      await expect.poll(() => editor.drawing.getAttribute('viewBox')).not.toBe(before);
      expect(await editor.level()).toBe('Overview');
    }
    const b = await editor.box('Shop').boundingBox();
    await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2);
    await levelIs(editor, 'Overview > Shop');
  });

  goesBack('hand', ['select', 'connect']);

  test('adding a box turns Select on', async ({ editor }) => {
    await editor.open(SHOP);
    await editor.generic();
    await useIs(editor.page, 'hand');
    await editor.button('Service').tap();
    await expect(editor.panel).toBeVisible();
    await useIs(editor.page, 'select');
  });

  test('the texts say that it goes back to the hand', async ({ editor }) => {
    await editor.open(SHOP);
    await expect(editor.button('Select')).toHaveAccessibleDescription(/Tap again for the hand/);
    await expect(editor.button('Hand')).toHaveAccessibleDescription('Move the screen, and open an element with one tap');
    await editor.page.locator('#help').tap();
    await expect(editor.page.locator('#shortcuts-list')).toContainText('on the Overview, back to the hand');
  });
});

test('a pointer that changes with the page open leaves the tool in use, and changes the one to go back to', async ({ editor }) => {
  await editor.open(SHOP);
  await editor.hideCode();
  const { page } = editor,
    cdp = await page.context().newCDPSession(page),
    finger = async enabled => {
      await cdp.send('Emulation.setTouchEmulationEnabled', { enabled });
      await expect.poll(() => page.evaluate(() => matchMedia('(pointer: coarse)').matches)).toBe(enabled);
      await expect(editor.button('Select')).toHaveAccessibleDescription(enabled ? /Tap again for the hand/ : /Two clicks open/);
    };
  // in the middle of a rectangle, which goes on
  await dragAround(editor, { release: false });
  await finger(true);
  await useIs(page, 'select');
  await finger(false);
  await page.mouse.up();
  await expect(editor.panel).toContainText('3 elements');
  await finger(true);
  await useIs(page, 'select');
  await expect(editor.panel).toContainText('3 elements');
  await page.keyboard.press('Escape');
  await expect(editor.panel).toBeHidden();
  await useIs(page, 'select');
  await page.keyboard.press('Escape');
  await useIs(page, 'hand');
  await finger(false);
  await useIs(page, 'hand');
  await page.keyboard.press('Escape');
  await useIs(page, 'select');
});

// The clock and the frames are of the test. The press that follows the click that opens a level is part of a double click,
// but when it moves it is a drag, of what is in the level that opens
const ALONE = 'a = system "A" {\n b = web "B"\n}\n',
  WAY = 'a = system "A" {\n b = web "B"\n c = web "C"\n}\nz = system "Z"\na -> z\n';
for (const [what, text, first, level, under] of [
  ['the click on "Open"', WAY, (editor, p) => editor.page.mouse.click(...p), 'Overview > A', 'nothing'],
  ['the click on "Open" over a box', ALONE, (editor, p) => editor.page.mouse.click(...p), 'Overview > A', 'b'],
  ['the double click on an empty box', WAY, (editor, p) => editor.page.mouse.dblclick(...p), 'Overview > Z', 'nothing'],
])
  for (const pause of [0, 90, 170, 250, 340, 450])
    for (const by of [8, 150])
      test(`a press ${pause} ms after ${what} that moves by ${by} px is of the level that opens`, async ({ editor }) => {
        await editor.open(text);
        const { page } = editor,
          frames = await handFrames(page),
          b = level === 'Overview > Z' && (await editor.box('Z').boundingBox()),
          p = b ? [b.x + b.width * 0.2, b.y + b.height * 0.55] : await openText(editor, 'A'),
          air = editor.drawing.locator('.n.dragging'),
          rectangle = editor.drawing.locator('.lasso');
        await first(editor, p);
        expect(await frames.pending(), 'on the way').toBeGreaterThan(0);
        if (pause) await frames.run(pause);
        await page.mouse.down();
        // still part of the way after the press
        await frames.run(60);
        await page.mouse.move(p[0] + by, p[1], { steps: 3 });
        expect(await frames.pending(), 'arrived').toBe(0);
        expect(await editor.level()).toBe(level);
        // a box under the start of the press goes along, and with nothing there it draws the rectangle
        if (under !== 'nothing') {
          await expect(air).toHaveCount(1);
          await expect(air).toHaveAttribute('data-id', 'a.' + under);
        } else {
          await expect(air).toHaveCount(0);
          await expect(rectangle).toHaveCount(1);
        }
        await page.keyboard.press('Escape');
        await page.mouse.up();
        await expect(air).toHaveCount(0);
        await expect(rectangle).toHaveCount(0);
        await expect(editor.toast).toBeHidden();
        expect(await editor.text()).toBe(text);
      });

// the same click, a moment later, is another one when the level has changed again since
for (const tool of ['Select', 'Hand'])
  for (const [way, back, first, then] of [
    ['Esc', editor => editor.page.keyboard.press('Escape'), 100, 140],
    ['a click on the path', editor => editor.page.locator('#levels .level-step').first().click(), 400, 50],
  ])
    test(`with ${tool}, "Open", ${way} and "Open" again, all within 500 ms, enter the box`, async ({ editor }) => {
      await editor.open(WAY);
      await (tool === 'Hand' ? editor.useHand() : editor.useSelect());
      const { page } = editor,
        p = await openText(editor, 'A'),
        frames = await handFrames(page);
      await page.mouse.click(...p);
      await frames.run(first);
      await back(editor);
      await frames.run(then);
      await page.mouse.click(...p);
      await frames.run();
      expect(await editor.level()).toBe('Overview > A');
    });
