// The right and the middle buttons move the screen with any tool. A click of the right one opens its menu, whose options are
// in context-menu.spec.js, and neither does anything else.
import { test, expect, cursorName } from '../../helpers.js';

const TEXT = 'a = system "A" {\n c = web "C"\n}\nb = service "B"\ne = web "E"\na -> b "Calls"\nb -> e\n';
const BUTTONS = ['right', 'middle'];

const view = editor => editor.drawing.getAttribute('viewBox');
const at = async (locator, x = 0.5, y = 0.6) => {
  const b = await locator.boundingBox();
  return [b.x + b.width * x, b.y + b.height * y];
};
const blank = editor => at(editor.drawing, 0.75, 0.1);
const cursor = (page, p) => page.evaluate(([x, y]) => getComputedStyle(document.elementFromPoint(x, y)).cursor, p).then(cursorName);
// presses, moves by 90 and 50 and lets go; during runs with the button still down
async function pull(editor, [x, y], button = 'right', during) {
  const { mouse } = editor.page;
  await mouse.move(x, y);
  await mouse.down({ button });
  await mouse.move(x + 90, y + 50, { steps: 5 });
  await during?.([x + 90, y + 50]);
  await mouse.up({ button });
}
const tool = (editor, name) => editor.button(name).getAttribute('aria-pressed');
const useTool = async (editor, name) => {
  if ((await tool(editor, name)) !== 'true') await editor.button(name).click();
};
const nothingHappened = async editor => {
  expect(await editor.level()).toBe('Overview');
  expect(await editor.text()).toBe(TEXT);
  await expect(editor.drawing.locator('.n.dragging,.mark-link')).toHaveCount(0);
  await expect(editor.drawing).not.toHaveClass(/panning|grabbed/);
};

for (const name of ['Hand', 'Select', 'Connect'])
  for (const button of BUTTONS)
    test(`with ${name}, the ${button} button moves the screen from a box, an arrow and the background`, async ({
      editor,
    }) => {
      await editor.open(TEXT);
      await useTool(editor, name);
      const before = name === 'Hand' ? null : await tool(editor, name);
      for (const start of [
        () => at(editor.box('A')),
        () => at(editor.box('E')),
        () => at(editor.arrow('a', 'b').locator('text').first()),
        () => blank(editor),
      ]) {
        // back to the whole diagram, where the points are free of the toolbar and the panel
        await editor.page.locator('#zoom-level').click();
        await editor.page.getByRole('menuitem', { name: 'Fit to screen' }).click();
        const v = await view(editor);
        await pull(editor, await start(), button, async p => {
          expect(await cursor(editor.page, p)).toBe('own grabbing');
          // also over a box
          expect(await cursor(editor.page, await at(editor.box('B')))).toBe('own grabbing');
        });
        expect(await view(editor)).not.toBe(v);
        await expect(editor.panel).toBeHidden();
        await nothingHappened(editor);
      }
      if (before) expect(await tool(editor, name)).toBe(before);
    });

for (const name of ['Hand', 'Select', 'Connect'])
  test(`with ${name}, a click and a double click of the right button only open its menu, and of the middle one do nothing`, async ({ editor }) => {
    await editor.open(TEXT);
    await useTool(editor, name);
    const v = await view(editor);
    for (const button of BUTTONS) {
      for (const p of [await at(editor.box('A')), await at(editor.box('B')), await blank(editor)]) {
        await editor.page.mouse.click(...p, { button });
        await editor.page.mouse.click(...p, { button });
        await expect(editor.page.locator('#context')).toBeVisible({ visible: button === 'right' });
      }
      // the menu of the last click may be over the first box, where the middle button would press the menu itself
      if (button === 'right') await editor.page.keyboard.press('Escape');
      await expect(editor.page.locator('#context')).toBeHidden();
    }
    await expect(editor.panel).toBeHidden();
    await nothingHappened(editor);
    expect(await view(editor)).toBe(v);
  });

test('the selection, its handle and a half-made connection stay', async ({ editor }) => {
  await editor.open(TEXT);
  await editor.select('B');
  await editor.page.mouse.click(...(await blank(editor)), { button: 'right' });
  await expect(editor.panel).toBeVisible();
  await pull(editor, await at(editor.box('E')));
  await expect(editor.drawing.locator('.mark-selected')).toHaveCount(1);
  await expect(editor.panel).toBeVisible();

  await editor.page.keyboard.press('Escape');
  await editor.selectArrow('a', 'b');
  const v = await view(editor);
  await pull(editor, await at(editor.drawing.locator('.handle').first(), 0.5, 0.5));
  expect(await view(editor)).not.toBe(v);
  await expect(editor.drawing.locator('.handle')).toHaveCount(2);
  expect(await editor.text()).toBe(TEXT);

  await editor.page.keyboard.press('Escape');
  await editor.page.keyboard.press('Shift+Digit1');
  await editor.button('Connect').click();
  await editor.box('E').click(await editor.point('E'));
  await expect(editor.drawing.locator('.mark-link')).toHaveCount(1);
  await pull(editor, await at(editor.box('B')));
  await editor.page.mouse.click(...(await at(editor.box('B'))), { button: 'right' });
  await expect(editor.drawing.locator('.mark-link')).toHaveCount(1);
  expect(await editor.text()).toBe(TEXT);
});

test('a release outside the window ends the movement, and so does a move with no button', async ({ editor }) => {
  await editor.open(TEXT);
  const { mouse } = editor.page,
    [x, y] = await at(editor.box('B'));
  await mouse.move(x, y);
  await mouse.down({ button: 'right' });
  await mouse.move(-50, -40, { steps: 4 });
  await mouse.up({ button: 'right' });
  const v = await view(editor);
  await mouse.move(x, y, { steps: 3 });
  expect(await view(editor)).toBe(v);
  await expect(editor.drawing).not.toHaveClass(/panning|grabbed/);

  // a release that never came
  await mouse.down({ button: 'right' });
  await mouse.move(x + 40, y + 30, { steps: 3 });
  const moved = await view(editor);
  expect(moved).not.toBe(v);
  await editor.drawing.evaluate(
    (d, [x, y]) =>
      d.dispatchEvent(
        new PointerEvent('pointermove', { pointerId: 1, pointerType: 'mouse', buttons: 0, clientX: x, clientY: y }),
      ),
    [x + 90, y + 60],
  );
  expect(await view(editor)).toBe(moved);
  await expect(editor.drawing).not.toHaveClass(/panning|grabbed/);
  await mouse.up({ button: 'right' });
});

test('another button during a movement of the screen does nothing', async ({ editor }) => {
  await editor.open(TEXT);
  await editor.useSelect();
  const { mouse } = editor.page,
    [x, y] = await at(editor.box('B'));
  // a whole click of the left button in the middle of the way
  await mouse.move(x, y);
  await mouse.down({ button: 'right' });
  await mouse.move(x + 50, y + 30, { steps: 3 });
  await mouse.down();
  await mouse.up();
  const v = await view(editor);
  await mouse.move(x + 90, y + 50, { steps: 3 });
  expect(await view(editor), 'the movement goes on').not.toBe(v);
  await mouse.up({ button: 'right' });
  await expect(editor.panel).toBeHidden();
  await nothingHappened(editor);
  // the right one let go first, with the left still down: the movement ends
  await mouse.down({ button: 'right' });
  await mouse.move(x + 50, y + 80, { steps: 3 });
  await mouse.down();
  await mouse.up({ button: 'right' });
  const stopped = await view(editor);
  await mouse.move(x - 40, y - 20, { steps: 3 });
  await mouse.up();
  expect(await view(editor)).toBe(stopped);
  await expect(editor.panel).toBeHidden();
  await nothingHappened(editor);
});

for (const name of ['Hand', 'Select', 'Connect'])
  test(`with ${name}, a click of the two buttons together selects, opens and connects nothing`, async ({ editor }) => {
    await editor.open(TEXT);
    await useTool(editor, name);
    const { mouse } = editor.page;
    await mouse.move(...(await at(editor.box('A'))));
    await mouse.down();
    await mouse.down({ button: 'right' });
    await mouse.up({ button: 'right' });
    await mouse.up();
    await expect(editor.panel).toBeHidden();
    expect(await editor.level()).toBe('Overview');
    expect(await editor.text()).toBe(TEXT);
  });

test('the right button during the drag of a box leaves the box as it was going', async ({ editor }) => {
  await editor.open(TEXT);
  await editor.useSelect();
  const { mouse } = editor.page,
    air = editor.drawing.locator('.n.dragging');
  for (const first of ['left', 'right']) {
    const [x, y] = await at(editor.box('E')),
      v = await view(editor);
    await mouse.move(x, y);
    await mouse.down();
    await mouse.move(x + 40, y + 20, { steps: 3 });
    await mouse.down({ button: 'right' });
    await mouse.move(x + 60, y + 30, { steps: 3 });
    await expect(air).toHaveCount(1);
    if (first === 'right') {
      await mouse.up({ button: 'right' });
      await expect(air).toHaveCount(1);
    }
    await mouse.up();
    // let go, though the other button is still down
    await expect(air).toHaveCount(0);
    await mouse.move(x + 100, y + 70, { steps: 3 });
    if (first === 'left') await mouse.up({ button: 'right' });
    expect(await view(editor)).toBe(v);
    await expect(editor.drawing).not.toHaveClass(/panning|grabbed/);
    expect(await editor.level()).toBe('Overview');
  }
});

test('the movement is heard from the press on, also when the pointer leaves the drawing at once', async ({ editor }) => {
  await editor.open(TEXT);
  const { mouse } = editor.page,
    b = await editor.drawing.boundingBox(),
    x = b.x + b.width / 2;
  for (const button of BUTTONS) {
    const v = await view(editor);
    // by the top edge, and out of the drawing in one move
    await mouse.move(x, b.y + 2);
    await mouse.down({ button });
    await mouse.move(x, b.y - 30);
    await mouse.up({ button });
    expect(await view(editor), button).not.toBe(v);
  }
});

// the side buttons of a mouse and the eraser of a pen: [button, its bit in buttons, the kind of pointer]
const OTHERS = [
  ['a side button', 3, 8, 'mouse'],
  ['the other side button', 4, 16, 'mouse'],
  ['the eraser of a pen', 5, 32, 'pen'],
];
for (const [name, button, buttons, pointerType] of OTHERS)
  test(`${name} drags a box as before, and a move of it is not a release`, async ({ editor }) => {
    await editor.open(TEXT);
    await editor.useSelect();
    const [x, y] = await at(editor.box('E')),
      send = (type, dx) =>
        editor.box('E').evaluate(
          (e, [type, init]) => e.dispatchEvent(new PointerEvent(type, { bubbles: true, ...init })),
          [type, { pointerId: 7, pointerType, button, buttons, clientX: x + dx, clientY: y }],
        );
    await send('pointerdown', 0);
    await send('pointermove', 1);
    await expect(editor.panel).toBeHidden();
    await send('pointermove', 60);
    await expect(editor.drawing.locator('.n.dragging')).toHaveCount(1);
    await send('pointercancel', 60);
  });

// what each menu of the browser asked for found: true when it was stopped
const watchMenus = page =>
  page.evaluate(() => {
    window.menus_ = [];
    addEventListener('contextmenu', e => window.menus_.push(e.defaultPrevented));
  });
const menus = page => page.evaluate(() => window.menus_.splice(0));
// as the browser asks for it, on an element
const askMenu = locator =>
  locator.evaluate(e => e.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true })));

test('the menu of the browser does not open over the drawing, nor when the button is let go', async ({ editor }) => {
  await editor.open(TEXT);
  const { page } = editor;
  await watchMenus(page);
  await page.mouse.click(...(await at(editor.box('B'))), { button: 'right' });
  await askMenu(editor.box('B'));
  let seen = await menus(page);
  expect(seen.length).toBeGreaterThan(1);
  expect(seen).not.toContain(false);
  // Windows asks on the release, which may be over the panel or the code
  await pull(editor, await blank(editor));
  await askMenu(editor.code);
  await askMenu(page.locator('header'));
  seen = await menus(page);
  expect(seen).not.toContain(false);
  // a right click made in the code has it as before
  await editor.code.click({ button: 'right' });
  await askMenu(editor.code);
  seen = await menus(page);
  expect(seen.length).toBeGreaterThan(1);
  expect(seen).not.toContain(true);
});

test('a right press begun outside opens no menu over the drawing', async ({ editor }) => {
  await editor.open(TEXT);
  const { page } = editor;
  await watchMenus(page);
  await page.mouse.move(...(await at(editor.code)));
  await page.mouse.down({ button: 'right' });
  await page.mouse.move(...(await at(editor.box('B'))));
  await page.mouse.up({ button: 'right' });
  await menus(page);
  // Windows asks on the release
  await askMenu(editor.box('B'));
  expect(await menus(page)).toEqual([true]);
  await askMenu(editor.code);
  expect(await menus(page)).toEqual([false]);
});

test('the menu asked for by the keyboard is the one of the tool over the drawing and of the browser in the code, also right after a right drag', async ({ editor }) => {
  await editor.open(TEXT);
  const { page } = editor;
  await watchMenus(page);
  for (const key of ['ContextMenu', 'Shift+F10']) {
    await editor.box('B').focus();
    await pull(editor, await blank(editor));
    await menus(page);
    await expect(editor.box('B')).toBeFocused();
    await page.keyboard.press(key);
    await askMenu(editor.box('B'));
    let seen = await menus(page);
    expect(seen.length, key).toBeGreaterThan(0);
    expect(seen, key).not.toContain(false);
    await expect(page.locator('#context'), key).toBeVisible();
    await page.keyboard.press('Escape');
    await editor.code.focus();
    await page.keyboard.press(key);
    await askMenu(editor.code);
    seen = await menus(page);
    expect(seen.length, key).toBeGreaterThan(0);
    expect(seen, key).not.toContain(true);
    await expect(page.locator('#context'), key).toBeHidden();
  }
});

test('the middle button starts no autoscroll, and what it pastes adds no box', async ({ editor }) => {
  await editor.open(TEXT);
  const { page } = editor;
  await editor.code.blur();
  await page.evaluate(() => {
    window.downs_ = [];
    addEventListener('mousedown', e => window.downs_.push(e.defaultPrevented));
  });
  const paste = () =>
    page.evaluate(() => {
      const data = new DataTransfer();
      data.setData('text/plain', 'z = web "Pasted"\n');
      document.body.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }));
    });
  await page.mouse.move(...(await blank(editor)));
  await page.mouse.down({ button: 'middle' });
  await paste();
  await page.mouse.up({ button: 'middle' });
  await paste();
  expect(await page.evaluate(() => window.downs_)).toEqual([true]);
  expect(await editor.text()).toBe(TEXT);
  // and a paste made later is one as always
  await page.keyboard.press('Shift');
  await paste();
  await expect.poll(() => editor.text()).toContain('Pasted');
});

test('on a Mac, Ctrl and click is the right button with every tool', async ({ editor }) => {
  const { page } = editor;
  await page.addInitScript(() => Object.defineProperty(navigator, 'platform', { get: () => 'MacIntel' }));
  await editor.open(TEXT);
  await watchMenus(page);
  for (const name of ['Hand', 'Select', 'Connect']) {
    await useTool(editor, name);
    const v = await view(editor);
    await page.keyboard.down('Control');
    await page.mouse.click(...(await at(editor.box('A'))));
    await askMenu(editor.box('A'));
    await expect(editor.panel).toBeHidden();
    await nothingHappened(editor);
    expect(await view(editor)).toBe(v);
    await pull(editor, await at(editor.box('A')), 'left');
    expect(await view(editor), name).not.toBe(v);
    await page.keyboard.up('Control');
    await expect(editor.panel).toBeHidden();
    await nothingHappened(editor);
    const seen = await menus(page);
    expect(seen).not.toContain(false);
  }
});
