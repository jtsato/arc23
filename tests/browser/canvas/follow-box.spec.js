// A box that leaves the open level and would not show in it takes the screen along, to the level where it now is. One undo
// brings back the box, the level, the zoom and the place of the screen.
import { test, expect, Editor, marked, handFrames } from '../../helpers.js';

// "Loose" is linked to nothing, "Pay" to a box that stays, and "Log" to one of another system.
// "Far" does not show in the level of the store
const TEXT = `title "Shop"
s = system "Store" {
  api = service "API"
  pay = service "Pay"
  loose = worker "Loose"
  log = service "Log"
  api -> pay "Charges with"
}
o = system "Other" {
  k = service "Keeper" {
    metadata {
      squad: "Core"
    }
  }
  k -> s.log "Writes to"
}
f = system "Far" {
  z = service "Zed"
}
p = person "Buyer"
p -> s.api "Asks"
`;

const viewOf = editor => editor.drawing.getAttribute('viewBox'),
  screenOf = async editor => ({ text: await editor.text(), level: await editor.level(), view: await viewOf(editor), marks: await marked(editor) }),
  numbers = view => view.split(' ').map(Number),
  start = async (editor, options) => {
    await editor.open(TEXT, options);
    await editor.hideCode();
    await editor.enter('Store');
  },
  // the zoom and the place are the ones of the person, and not the ones that fit the level
  // times below 0 zooms out
  zoomIn = async (editor, title, times = 3) => {
    const fitted = await viewOf(editor),
      b = await editor.box(title).boundingBox();
    await editor.page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
    for (let i = 0; i < Math.abs(times); i++) await editor.page.mouse.wheel(0, times < 0 ? 40 : -40);
    await expect.poll(() => viewOf(editor)).not.toBe(fitted);
    await editor.painted();
    // and moved, so that there is room in the window above the frame: Firefox has no drop outside the window
    const canvas = await editor.page.locator('#canvas').boundingBox(),
      frame = await editor.frame(),
      box = await editor.box(title).boundingBox(),
      down = Math.max(0, canvas.y + box.height * 1.4 - frame.y),
      x = box.x + box.width / 2,
      y = box.y + box.height / 2;
    await editor.page.mouse.move(x, y);
    await editor.page.mouse.down({ button: 'middle' });
    await editor.page.mouse.move(x - 20, y + down, { steps: 4 });
    await editor.page.mouse.up({ button: 'middle' });
  },
  // drops the box above the frame
  throwOut = async (editor, title) => {
    const b = await editor.box(title).boundingBox(),
      frame = await editor.frame();
    // not with the helper, which looks for the tools by their names in English
    const to = frame.y - b.height * 1.1,
      canvas = await editor.page.locator('#canvas').boundingBox();
    expect(to, 'the drop is in the drawing').toBeGreaterThan(canvas.y);
    expect(b.y + b.height * 0.3, 'and so is the box').toBeLessThan(canvas.y + canvas.height);
    await editor.page.mouse.move(b.x + b.width / 2, b.y + b.height * 0.3);
    await editor.page.mouse.down();
    await editor.page.mouse.move(b.x + b.width / 2, to, { steps: 6 });
    await editor.page.mouse.up();
  },
  // "Move to…" with the keyboard only
  moveTo = async (editor, title, to) => {
    const { keyboard } = editor.page;
    await editor.box(title).focus();
    await keyboard.press('Shift+F10');
    await keyboard.press('End');
    await keyboard.press('Enter');
    await expect(editor.page.locator('#search-input')).toBeFocused();
    await keyboard.type(to);
    await keyboard.press('Enter');
    await expect(editor.page.locator('#search')).toBeHidden();
  },
  // whether the whole box is in the part that the toolbar and the legend leave
  isFree = (editor, title) =>
    editor.box(title).evaluate(box => {
      const at = e => (typeof e === 'string' ? document.querySelector(e) : e).getBoundingClientRect(),
        b = at(box),
        canvas = at('#canvas'),
        bar = at('#toolbar'),
        lying = bar.width > bar.height;
      return (
        b.left >= (lying ? canvas.left : bar.right) &&
        b.top >= (lying ? bar.bottom : canvas.top) &&
        b.right <= canvas.right &&
        b.bottom <= at('#legend').top
      );
    }),
  undo = editor => editor.page.keyboard.press('Control+z'),
  redo = editor => editor.page.keyboard.press('Control+Shift+z');

for (const style of ['sketch', 'c4', 'c4-classic'])
  for (const [theme, language, said] of [
    ['light', 'en', '“Loose” is now in the Overview. Ctrl+Z undoes it.'],
    ['dark', 'pt', '“Loose” agora está na Visão geral. Ctrl+Z desfaz.'],
  ])
    test(`a box thrown out takes the screen along, and undo and redo bring both, in ${style}, ${theme}, ${language}`, { tag: '@browsers' }, async ({
      editor,
    }) => {
      const { page } = editor;
      await start(editor, { style });
      if (theme === 'dark') await page.locator('#theme').click();
      await page.evaluate(id => document.querySelector(`[data-language=${id}]`).click(), language);
      await zoomIn(editor, 'Loose');
      const before = await screenOf(editor);
      await throwOut(editor, 'Loose');
      await expect(editor.box('Loose')).toBeVisible();
      await expect(editor.toast).toHaveText(said);
      const after = await screenOf(editor);
      expect(after.text).toContain('\nloose = worker "Loose"\n');
      expect(await page.locator('#levels [aria-current]').getAttribute('data-level')).toBe('');
      expect(after.marks).toEqual(['Loose']);
      expect(await isFree(editor, 'Loose')).toBe(true);
      await undo(editor);
      expect(await screenOf(editor)).toEqual(before);
      await redo(editor);
      expect(await screenOf(editor)).toEqual(after);
      await undo(editor);
      expect(await screenOf(editor)).toEqual(before);
      // it was one step
      await redo(editor);
      await expect(editor.button(language === 'pt' ? 'Refazer' : 'Redo')).toBeDisabled();
    });

test('"Move to…" with the keyboard: the box shows in its new system, with the focus, and undo brings all back', { tag: '@browsers' }, async ({
  editor,
}) => {
  await start(editor);
  await zoomIn(editor, 'Loose', 1);
  // the focus may move the screen to show the whole box
  await editor.box('Loose').focus();
  const before = await screenOf(editor);
  await moveTo(editor, 'Loose', 'far');
  await expect.poll(() => editor.level()).toBe('Overview > Far');
  await expect(editor.box('Loose')).toBeFocused();
  expect(await marked(editor)).toEqual(['Loose']);
  expect(await isFree(editor, 'Loose')).toBe(true);
  const after = await screenOf(editor);
  await undo(editor);
  expect(await screenOf(editor)).toEqual(before);
  await expect(editor.box('Loose')).toBeFocused();
  await redo(editor);
  expect(await screenOf(editor)).toEqual(after);
  await expect(editor.box('Loose')).toBeFocused();
  // when only the owner shows, the focus is on it, and undo takes it back to the box
  await undo(editor);
  await moveTo(editor, 'Loose', 'api');
  await expect(editor.box('API')).toBeFocused();
  await undo(editor);
  expect(await screenOf(editor)).toEqual(before);
  await expect(editor.box('Loose')).toBeFocused();
  await redo(editor);
  await expect(editor.box('API')).toBeFocused();
});

test('when the new owner shows, the level stays and the owner is highlighted', async ({ editor }) => {
  await start(editor);
  await zoomIn(editor, 'Log', 1);
  const before = await screenOf(editor);
  // in the middle of another container of the level
  const b = await editor.box('API').boundingBox();
  await editor.drag(editor.box('Loose'), b.x + b.width / 2, b.y + b.height / 2);
  expect(await editor.text()).toContain('    loose = worker "Loose"');
  expect(await editor.level()).toBe('Overview > Store');
  expect(await marked(editor)).toEqual(['API']);
  const after = await screenOf(editor);
  await undo(editor);
  expect(await screenOf(editor)).toEqual(before);
  await redo(editor);
  expect(await screenOf(editor)).toEqual(after);
});

test('a box that still shows changes neither level nor marks, and undo brings the zoom back', async ({ editor }) => {
  await start(editor);
  const fitted = await viewOf(editor);
  await zoomIn(editor, 'Pay', -2);
  const before = await screenOf(editor);
  await throwOut(editor, 'Pay');
  expect(await editor.text()).toContain('\npay = service "Pay"\n');
  expect(await editor.level()).toBe('Overview > Store');
  await expect(editor.box('Pay')).toBeVisible();
  expect(await marked(editor)).toEqual([]);
  await undo(editor);
  expect(await screenOf(editor)).toEqual(before);
  // only the position changes. Undo of another action that shows already leaves the screen where the person has it now
  await editor.page.keyboard.press('Shift+Digit1');
  expect(await viewOf(editor)).toBe(fitted);
  await zoomIn(editor, 'Pay', 1);
  const zoomed = await screenOf(editor),
    at = await editor.box('API').boundingBox();
  await editor.drag(editor.box('Loose'), at.x + at.width / 2, at.y - at.height * 0.7);
  expect(await editor.text()).not.toBe(TEXT);
  expect(await editor.level()).toBe('Overview > Store');
  await undo(editor);
  expect(await screenOf(editor)).toEqual(zoomed);
  await editor.page.locator('#direction').click();
  await zoomIn(editor, 'Pay', 1);
  const manual = await viewOf(editor);
  await undo(editor);
  expect(await viewOf(editor)).toBe(manual);
});

test('a drag that zoomed out by itself, for the new row, comes back to the zoom of before it', async ({ editor }) => {
  await start(editor);
  await zoomIn(editor, 'Loose', 1);
  // at the edge of the frame, and not out of it
  const before = await screenOf(editor),
    frame = await editor.frame(),
    b = await editor.box('Log').boundingBox(),
    inTheAir = await editor.drag(editor.box('Log'), b.x + b.width / 2, frame.y + b.height * 0.25, () => viewOf(editor));
  expect(inTheAir).not.toBe(before.view);
  expect(await editor.text()).not.toBe(TEXT);
  expect(await editor.level()).toBe('Overview > Store');
  await undo(editor);
  expect(await screenOf(editor)).toEqual(before);
});

test('undo from another level, and the Back button after the screen followed the box', { tag: '@browsers' }, async ({ editor }) => {
  const { page } = editor;
  await start(editor);
  await zoomIn(editor, 'Loose');
  const before = await screenOf(editor);
  await throwOut(editor, 'Loose');
  await expect.poll(() => editor.level()).toBe('Overview');
  // Back goes to the level left, where the box is not any more, and forward comes to it
  await page.goBack();
  await expect.poll(() => editor.level()).toBe('Overview > Store');
  await expect(editor.box('Loose')).toHaveCount(0);
  await page.goForward();
  await expect.poll(() => editor.level()).toBe('Overview');
  await editor.enter('Other');
  await undo(editor);
  expect(await screenOf(editor)).toEqual(before);
  // the address goes along, and Back returns to the level where undo was
  expect(new URL(page.url()).hash).toBe('#n-s');
  await page.goBack();
  await expect.poll(() => editor.level()).toBe('Overview > Other');
  await page.goForward();
  await expect.poll(() => editor.level()).toBe('Overview > Store');
});

test('what is typed right after the move is in the same step, and undo still brings the screen back', async ({ editor }) => {
  const { page } = editor;
  await start(editor);
  await zoomIn(editor, 'Loose');
  const before = await screenOf(editor);
  // the clock of the page stands still, so the next text joins the step of the move
  await page.evaluate(() => {
    const now = performance.now();
    performance.now = () => now;
  });
  await throwOut(editor, 'Loose');
  expect(await editor.level()).toBe('Overview');
  await page.evaluate(() => {
    const source = document.querySelector('#source');
    source.value += '// a note\n';
    source.dispatchEvent(new Event('input'));
  });
  await editor.waitDrawing();
  await undo(editor);
  expect(await screenOf(editor)).toEqual(before);
  await redo(editor);
  expect(await editor.text()).toContain('// a note');
  expect(await editor.level()).toBe('Overview');
  expect(await marked(editor)).toEqual(['Loose']);
});

test('with the window of another size, undo keeps the zoom and what was in the middle', async ({ editor }) => {
  const { page } = editor;
  await start(editor);
  await zoomIn(editor, 'Loose');
  const middle = () =>
      page.evaluate(() => {
        const at = s => document.querySelector(s).getBoundingClientRect(),
          { a, e, f } = document.querySelector('#drawing').getScreenCTM(),
          x = (at('#toolbar').right + 4 + at('#canvas').right - 10) / 2,
          y = (at('#canvas').top + 10 + at('#legend').top - 8) / 2;
        return [a, (x - e) / a, (y - f) / a];
      }),
    before = await middle();
  await throwOut(editor, 'Loose');
  await expect.poll(() => editor.level()).toBe('Overview');
  await page.setViewportSize({ width: 1200, height: 760 });
  await editor.painted();
  await undo(editor);
  await editor.painted();
  expect(await editor.level()).toBe('Overview > Store');
  const now = await middle();
  expect(now[0]).toBeCloseTo(before[0], 3);
  for (const i of [1, 2]) expect(Math.abs(now[i] - before[i])).toBeLessThan(2);
  // the view after the move was fitted: at this size, redo fits it
  await redo(editor);
  const redone = await viewOf(editor);
  await page.keyboard.press('Shift+Digit1');
  numbers(await viewOf(editor)).forEach((v, i) => expect(numbers(redone)[i]).toBeCloseTo(v, 3));
});

test('normal motion: the screen goes to the box in the two stages of a level, and a key in the middle arrives', async ({ editor }) => {
  const { page } = editor;
  await start(editor);
  await zoomIn(editor, 'Loose', 1);
  const before = await screenOf(editor),
    frames = await handFrames(page);
  await throwOut(editor, 'Loose');
  const way = await frames.run();
  expect(way.at(-1).ms).toBeGreaterThan(690);
  expect(new Set(way.map(f => f.level))).toEqual(new Set(['Store', 'Overview']));
  const after = await screenOf(editor);
  expect(after.marks).toEqual(['Loose']);
  expect(await isFree(editor, 'Loose')).toBe(true);
  // undo and redo go at once, as before
  await undo(editor);
  expect(await screenOf(editor)).toEqual(before);
  await throwOut(editor, 'Loose');
  await page.evaluate(() => window.frames_.run(100));
  await undo(editor);
  expect(await screenOf(editor)).toEqual(before);
  await redo(editor);
  expect(await screenOf(editor)).toEqual(after);
});

test('reduced motion: the screen is there at once', async ({ editor }) => {
  await start(editor);
  await zoomIn(editor, 'Loose', 1);
  const frames = await handFrames(editor.page);
  await editor.page.emulateMedia({ reducedMotion: 'reduce' });
  await throwOut(editor, 'Loose');
  expect(await editor.level()).toBe('Overview');
  expect(await marked(editor)).toEqual(['Loose']);
  const view = await viewOf(editor);
  await frames.run();
  expect(await viewOf(editor)).toBe(view);
});

test.describe('on a narrow screen', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('the box shows whole and highlighted, and undo brings the screen back, also with the properties open before', async ({ editor }) => {
    await start(editor);
    await zoomIn(editor, 'Loose', 1);
    const before = await screenOf(editor);
    await throwOut(editor, 'Loose');
    expect(await editor.level()).toBe('Overview');
    expect(await marked(editor)).toEqual(['Loose']);
    expect(await isFree(editor, 'Loose')).toBe(true);
    await undo(editor);
    expect(await screenOf(editor)).toEqual(before);
    // the panel raises the drawing, and what counts is where the person had it
    await editor.select('Loose');
    await editor.painted();
    await moveTo(editor, 'Loose', 'far');
    await expect.poll(() => editor.level()).toBe('Overview > Far');
    expect(await isFree(editor, 'Loose')).toBe(true);
    await undo(editor);
    expect(await screenOf(editor)).toEqual(before);
  });

  test('with the finger', async ({ browser }) => {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, reducedMotion: 'reduce', locale: 'en-US' }),
      page = await context.newPage(),
      editor = new Editor(page);
    await start(editor);
    await editor.useSelect();
    await zoomIn(editor, 'Loose', 1);
    const before = await screenOf(editor),
      client = await context.newCDPSession(page),
      touch = (type, ...points) => client.send('Input.dispatchTouchEvent', { type, touchPoints: points.map(([x, y]) => ({ x, y })) }),
      b = await editor.box('Loose').boundingBox(),
      frame = await editor.frame(),
      from = [b.x + b.width / 2, b.y + b.height / 2],
      to = [from[0], frame.y - b.height];
    await touch('touchStart', from);
    for (const k of [0.3, 0.7, 1]) await touch('touchMove', [from[0], from[1] + (to[1] - from[1]) * k]);
    await touch('touchEnd');
    await expect.poll(() => editor.level()).toBe('Overview');
    expect(await marked(editor)).toEqual(['Loose']);
    expect(await isFree(editor, 'Loose')).toBe(true);
    await editor.undo();
    expect(await screenOf(editor)).toEqual(before);
    await context.close();
  });
});
