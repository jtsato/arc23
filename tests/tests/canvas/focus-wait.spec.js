// The focus of a box, with the rest faded and the pulses on its arrows, waits for the mouse or the keyboard to stay on
// it. The clock of the page stands still and each test moves it, so nothing depends on the time of the machine.
import { test, expect } from '../../helpers.js';

const BASE =
  'a = web "A"\nb = service "B" {\n  api = api "Api"\n}\nc = database "C"\nd = queue "D"\na -> b "Calls"\nb -> c "Saves in"\nb --> d "Publishes to"\nc -> d "x"\n';
const ON_B = { faded: [], comets: ['a > b', 'b > c', 'b > d'] },
  ON_C = { faded: ['a'], comets: ['b > c', 'c > d'] },
  NONE = { faded: [], comets: [] };

// what is faded and what pulses, found and read in one step
const seen = editor =>
  editor.drawing.evaluate(drawing => ({
    faded: [...drawing.querySelectorAll('.n.faded')].map(n => n.dataset.id).sort(),
    comets: [...drawing.querySelectorAll('.comet:not(.out)')]
      .map(c => {
        const { a, b } = c.closest('.g').dataset;
        return `${a} > ${b}`;
      })
      .sort(),
  }));
const fadedArrows = editor =>
  editor.drawing.locator('.g.faded').evaluateAll(l => l.map(g => `${g.dataset.a} > ${g.dataset.b}`).sort());

const run = (editor, ms) => editor.page.clock.runFor(ms);
// opens with the pulse on and the clock stopped
async function open(editor, { text = BASE, motion = 'no-preference' } = {}) {
  const { page } = editor,
    errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.clock.install();
  await editor.open(text);
  // out of the code, where the shortcuts would be text
  await editor.code.blur();
  await page.emulateMedia({ reducedMotion: motion });
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1000));
  return errors;
}
// the middle of a box on the screen
const middle = async (editor, title) => {
  const b = await editor.box(title).boundingBox();
  return [b.x + b.width / 2, b.y + b.height * 0.55];
};
const moveTo = async (editor, title, dx = 0) => {
  const [x, y] = await middle(editor, title);
  await editor.page.mouse.move(x + dx, y);
};
// a point of the drawing with nothing on it
const blank = async editor => {
  const b = await editor.drawing.boundingBox();
  return [b.x + b.width - 30, b.y + 30];
};
const lightB = async editor => {
  await moveTo(editor, 'B');
  await run(editor, 500);
  expect(await seen(editor)).toEqual(ON_B);
};
// the fading and the pulse are both there at 500 ms, and neither at 499
const comesAfterTheWait = async (editor, expected) => {
  await run(editor, 499);
  expect(await seen(editor), 'at 499 ms').toEqual(NONE);
  await run(editor, 1);
  expect(await seen(editor), 'at 500 ms').toEqual(expected);
};

test('the mouse has to stay on a box, and moving inside it does not start the count again', async ({ editor }) => {
  await open(editor);
  await moveTo(editor, 'B');
  await run(editor, 300);
  await moveTo(editor, 'B', 20);
  await run(editor, 199);
  expect(await seen(editor)).toEqual(NONE);
  await run(editor, 1);
  expect(await seen(editor)).toEqual(ON_B);
});

test('crossing a box does nothing, and nor does leaving before the time', async ({ editor }) => {
  await open(editor);
  await moveTo(editor, 'A');
  await run(editor, 300);
  await moveTo(editor, 'B');
  await run(editor, 300);
  expect(await seen(editor)).toEqual(NONE);
  await editor.page.mouse.move(...(await blank(editor)));
  await run(editor, 1000);
  expect(await seen(editor)).toEqual(NONE);
  await moveTo(editor, 'B');
  await run(editor, 300);
  await editor.page.mouse.move(5, 5);
  await run(editor, 1000);
  expect(await seen(editor)).toEqual(NONE);
});

test('from a box to another, all goes back to normal and the new one waits too', async ({ editor }) => {
  await open(editor);
  await lightB(editor);
  await moveTo(editor, 'C');
  await comesAfterTheWait(editor, ON_C);
});

test('leaving the box ends the focus at once, and the pulse fades out', async ({ editor }) => {
  await open(editor);
  await lightB(editor);
  await editor.page.mouse.move(...(await blank(editor)));
  expect(await seen(editor)).toEqual(NONE);
  // the pulses are still there, fading, and go away
  const out = editor.drawing.locator('.comet.out');
  await expect(out).toHaveCount(0);
  await lightB(editor);
  const last = await editor.drawing.evaluate((drawing, [x, y]) => {
    drawing.dispatchEvent(new PointerEvent('pointerleave', { clientX: x, clientY: y, pointerType: 'mouse' }));
    return [...drawing.querySelectorAll('.comet')].map(c => [c.classList.contains('out'), c.getAnimations().length]);
  }, await blank(editor));
  expect(last).toEqual([
    [true, 1],
    [true, 1],
    [true, 1],
  ]);
});

test('with the animations of the system off, the pulse goes with the fading', async ({ editor }) => {
  await open(editor, { motion: 'reduce' });
  await editor.menu('Preferences');
  await editor.page.getByRole('menuitemcheckbox', { name: 'Animate arrows' }).click();
  await editor.page.keyboard.press('Escape');
  await editor.page.keyboard.press('Escape');
  await lightB(editor);
  await editor.page.mouse.move(...(await blank(editor)));
  expect(await editor.drawing.locator('.comet').count()).toBe(0);
});

test('dragging the screen ends the focus, and the count waits for the mouse to move again', async ({ editor }) => {
  await open(editor);
  await editor.page.keyboard.press('h');
  await lightB(editor);
  const { mouse } = editor.page,
    [x, y] = await middle(editor, 'B');
  await mouse.down();
  await mouse.move(x + 60, y + 40, { steps: 4 });
  expect(await seen(editor)).toEqual(NONE);
  await run(editor, 1000);
  expect(await seen(editor), 'while dragging').toEqual(NONE);
  await mouse.up();
  await run(editor, 1000);
  // a move to where the mouse already is, as the browser sends when the drawing changes under it
  await mouse.move(x + 60, y + 40);
  await run(editor, 1000);
  expect(await seen(editor), 'the mouse did not move').toEqual(NONE);
  await mouse.move(x + 62, y + 40);
  await comesAfterTheWait(editor, ON_B);
});

test('a box in the air does not get the focus', async ({ editor }) => {
  await open(editor);
  await editor.page.keyboard.press('v');
  await lightB(editor);
  const { mouse } = editor.page,
    [x, y] = await middle(editor, 'B');
  await mouse.down();
  await mouse.move(x + 90, y + 60, { steps: 4 });
  await expect(editor.drawing.locator('.n.dragging')).toHaveCount(1);
  await run(editor, 1000);
  expect(await seen(editor)).toEqual(NONE);
  await editor.page.keyboard.press('Escape');
  await mouse.up();
});

test('a button held still on a box does not start the focus', async ({ editor }) => {
  await open(editor);
  await moveTo(editor, 'C');
  await editor.page.mouse.down();
  await run(editor, 1000);
  expect(await seen(editor)).toEqual(NONE);
  await editor.page.mouse.up();
});

for (const [name, zoom] of [
  ['the wheel', e => e.page.mouse.wheel(0, 20)],
  ['the keys', e => e.page.keyboard.press('Control+Equal')],
  ['the keys to fit', e => e.page.keyboard.press('Shift+1')],
  ['the button', e => e.button('Zoom in').evaluate(b => b.click())],
])
  test(`zoom with ${name} ends the wait and the focus`, async ({ editor }) => {
    await open(editor, { motion: 'reduce' });
    const { mouse } = editor.page,
      none = { faded: [], comets: [] };
    // C is not linked to A, which fades when C has the focus
    for (const before of [300, 500]) {
      await mouse.move(...(await blank(editor)));
      await moveTo(editor, 'C');
      await run(editor, before);
      if (before === 500) expect((await seen(editor)).faded).toEqual(['a']);
      const at = await middle(editor, 'C');
      await zoom(editor);
      await run(editor, 1000);
      expect(await seen(editor), `after ${before} ms`).toEqual(none);
      await mouse.move(...at);
      await run(editor, 1000);
      expect(await seen(editor), 'the mouse did not move').toEqual(none);
    }
    await moveTo(editor, 'C', 3);
    await run(editor, 500);
    expect((await seen(editor)).faded).toEqual(['a']);
    expect(await fadedArrows(editor)).toEqual(['a > b', 'b > d']);
  });

test('going to another level ends the focus before the way there', async ({ editor }) => {
  await open(editor);
  await lightB(editor);
  await editor.page.evaluate(() => (location.hash = '#n-b'));
  await expect.poll(() => seen(editor)).toEqual(NONE);
  expect(await editor.level()).toBe('Overview');
});

test('changing the level ends the wait, without errors', async ({ editor }) => {
  const errors = await open(editor, { motion: 'reduce' });
  await moveTo(editor, 'C');
  await run(editor, 300);
  await editor.page.evaluate(() => (location.hash = '#n-b'));
  await expect.poll(() => editor.level()).toBe('Overview > B');
  await run(editor, 1000);
  expect((await seen(editor)).faded).toEqual([]);
  expect(await editor.drawing.locator('.faded').count()).toBe(0);
  expect(errors).toEqual([]);
});

test('a box that goes out of the text during the wait gets no focus, without errors', async ({ editor }) => {
  const errors = await open(editor);
  await moveTo(editor, 'D');
  await run(editor, 100);
  await editor.code.fill('a = web "A"\nc = database "C"\n');
  await run(editor, 1000);
  await expect(editor.box('D')).toHaveCount(0);
  expect(await seen(editor)).toEqual(NONE);
  expect(errors).toEqual([]);
});

const view = editor => editor.drawing.getAttribute('viewBox');
// what draws the diagram again, or moves it, under a mouse that stays where it is
const REDRAWS = [
  ['the code folded with Ctrl+B', e => e.page.keyboard.press('Control+b')],
  ['a change in the text', e => e.code.fill(BASE + 'e = cache "E"\na -> e\n')],
  ['a new text of a connection, which moves nothing', e => e.code.fill(BASE.replace('Saves in', 'Writes to'))],
  ['a change in the size of the window', e => e.page.setViewportSize({ width: 1200, height: 800 })],
];
for (const [name, redraw] of REDRAWS)
  test(`${name} ends the wait and the focus of the mouse, until it moves`, async ({ editor }) => {
    await open(editor);
    const { mouse } = editor.page,
      none = () => editor.drawing.locator('.n.faded,.g.faded,.comet:not(.out)').count();
    for (const before of [100, 500]) {
      await editor.page.setViewportSize({ width: 1440, height: 900 });
      await editor.showCode();
      await editor.code.fill(BASE);
      await run(editor, 1000);
      await editor.code.blur();
      await mouse.move(5, 5);
      const at = await middle(editor, 'C');
      await mouse.move(...at);
      await run(editor, before);
      if (before === 500) expect(await seen(editor)).toEqual(ON_C);
      const drawn = await editor.drawing.innerHTML(),
        shown = await view(editor);
      await redraw(editor);
      await run(editor, 300);
      await expect.poll(async () => (await editor.drawing.innerHTML()) !== drawn || (await view(editor)) !== shown).toBe(true);
      await run(editor, 1000);
      expect(await none(), `after ${before} ms`).toBe(0);
      await mouse.move(...at);
      await run(editor, 1000);
      expect(await none(), 'the mouse did not move').toBe(0);
    }
  });

test('the mouse moved while the screen is still on its way: the count waits for another move', async ({ editor }) => {
  await open(editor);
  const { keyboard } = editor.page;
  for (let i = 0; i < 3; i++) await keyboard.press('Control+Minus');
  await keyboard.press('Shift+1');
  await run(editor, 50);
  await moveTo(editor, 'C');
  await run(editor, 1000);
  expect(await seen(editor)).toEqual(NONE);
});

test('the focus of the keyboard stays with its box when the diagram is drawn again, with no other wait', async ({
  editor,
}) => {
  await open(editor);
  const { page } = editor,
    box = editor.box('C');
  await box.focus();
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Tab');
  await run(editor, 500);
  expect(await seen(editor)).toEqual(ON_C);
  for (const redraw of [() => page.keyboard.press('Control+b'), () => page.setViewportSize({ width: 1200, height: 800 })]) {
    const shown = await view(editor);
    await box.evaluate(n => (n.dataset.old = 'yes'));
    await redraw();
    await expect.poll(() => view(editor)).not.toBe(shown);
    await expect(editor.drawing.locator('[data-old]')).toHaveCount(0);
    await expect(box).toBeFocused();
    expect(await seen(editor)).toEqual(ON_C);
  }
});

test('the mouse leaving the drawing does not cancel the focus of the keyboard', async ({ editor }) => {
  await open(editor);
  await editor.page.mouse.move(...(await blank(editor)));
  await editor.box('C').focus();
  await editor.page.keyboard.press('Shift+Tab');
  await editor.page.keyboard.press('Tab');
  await run(editor, 500);
  expect(await seen(editor)).toEqual(ON_C);
  await editor.page.mouse.move(5, 5);
  await expect(editor.box('C')).toBeFocused();
  expect(await seen(editor)).toEqual(ON_C);
});

// finds a box with Ctrl+K and goes to it
const find = async (editor, title) => {
  await editor.page.keyboard.press('Control+k');
  await editor.page.getByRole('combobox').fill(title);
  await editor.page.keyboard.press('Enter');
};
const focusByKeys = async (editor, title) => {
  await editor.box(title).focus();
  await editor.page.keyboard.press('Shift+Tab');
  await editor.page.keyboard.press('Tab');
  await expect(editor.box(title)).toBeFocused();
};
const fadedCount = editor => editor.drawing.locator('.faded,.comet:not(.out)').count();

for (const [where, title, level] of [
  ['at the same level', 'D', 'Overview'],
  ['at another level', 'Api', 'Overview > B'],
])
  test(`a box found by the search ${where}: no box fades the rest by itself`, async ({ editor }) => {
    await open(editor);
    await focusByKeys(editor, 'C');
    await run(editor, 500);
    await find(editor, title);
    await run(editor, 1000);
    await expect.poll(() => editor.level()).toBe(level);
    await run(editor, 1000);
    await expect(editor.drawing.locator('.mark-found')).not.toHaveCount(0);
    await expect(editor.drawing.locator('.focus-ring')).toHaveCount(1);
    expect(await fadedCount(editor)).toBe(0);
    // a box that gets the focus afterwards counts its wait, however it gets it
    await editor.button('Keyboard shortcuts').focus();
    await editor.drawing.locator('.n').first().focus();
    await run(editor, 500);
    expect(await fadedCount(editor)).toBeGreaterThan(0);
    // the focus of the keyboard moving again is as always
    await editor.page.keyboard.press('Shift+Tab');
    await editor.page.keyboard.press('Tab');
    await run(editor, 500);
    expect(await fadedCount(editor)).toBeGreaterThan(0);
  });

test('after a search, a key that changes the level leaves the box of the arrival to count its wait', async ({
  editor,
}) => {
  await open(editor);
  await focusByKeys(editor, 'C');
  await find(editor, 'Api');
  await run(editor, 1000);
  await expect.poll(() => editor.level()).toBe('Overview > B');
  await editor.page.keyboard.press('Escape');
  await run(editor, 1000);
  await expect(editor.box('B')).toBeFocused();
  await run(editor, 500);
  expect((await seen(editor)).comets).toEqual(ON_B.comets);
});

test('after a search with no box focused, going up with Esc gives its box the focus after the wait', async ({
  editor,
}) => {
  await open(editor);
  await expect(editor.drawing.locator('.n:focus')).toHaveCount(0);
  await find(editor, 'Api');
  await run(editor, 1000);
  await expect.poll(() => editor.level()).toBe('Overview > B');
  await editor.page.keyboard.press('Escape');
  await run(editor, 1000);
  await expect(editor.box('B')).toBeFocused();
  await run(editor, 500);
  expect((await seen(editor)).comets).toEqual(ON_B.comets);
});

for (const [way, back] of [
  ['the Back button', page => page.goBack()],
  // the keys reach the page first, and then the browser goes back
  [
    'Alt+Left',
    async page => {
      await page.keyboard.press('Alt+ArrowLeft');
      await page.goBack();
    },
  ],
])
  test(`after a search, going back by ${way} gives its box the focus after the wait`, async ({ editor }) => {
    await open(editor);
    await focusByKeys(editor, 'C');
    await find(editor, 'Api');
    await run(editor, 1000);
    await expect.poll(() => editor.level()).toBe('Overview > B');
    await back(editor.page);
    await run(editor, 800);
    await expect(editor.box('B')).toBeFocused();
    expect(await seen(editor), 'just arrived').toEqual(NONE);
    await run(editor, 500);
    expect((await seen(editor)).comets).toEqual(ON_B.comets);
  });

test('after a search, going forward by the browser gives the box of the arrival the focus after the wait', async ({
  editor,
}) => {
  await open(editor);
  await focusByKeys(editor, 'C');
  await find(editor, 'Api');
  await run(editor, 1000);
  await editor.page.goBack();
  await run(editor, 2000);
  await expect.poll(() => editor.level()).toBe('Overview');
  await find(editor, 'D');
  await run(editor, 1000);
  expect(await fadedCount(editor)).toBe(0);
  await editor.page.goForward();
  await run(editor, 800);
  await expect.poll(() => editor.level()).toBe('Overview > B');
  await expect(editor.box('Api')).toBeFocused();
  expect(await fadedCount(editor), 'just arrived').toBe(0);
  await run(editor, 500);
  expect(await fadedCount(editor)).toBeGreaterThan(0);
});

test('after a search, the box found does not fade when the diagram is drawn again', async ({ editor }) => {
  await open(editor);
  await focusByKeys(editor, 'C');
  await find(editor, 'D');
  await run(editor, 1000);
  const shown = await view(editor);
  await editor.page.keyboard.press('Control+b');
  await expect.poll(() => view(editor)).not.toBe(shown);
  await run(editor, 1000);
  await expect(editor.box('D')).toBeFocused();
  expect(await fadedCount(editor)).toBe(0);
});

test('a level that goes away with an undo does not leave its box of the keyboard with the focus', async ({
  editor,
}) => {
  await open(editor, { text: 'a = web "A"\nc = database "C"\na -> c\n' });
  await editor.code.fill(BASE);
  await run(editor, 2000);
  await editor.page.evaluate(() => (location.hash = '#n-b'));
  await run(editor, 2000);
  await expect.poll(() => editor.level()).toBe('Overview > B');
  await focusByKeys(editor, 'C');
  await run(editor, 500);
  await editor.page.keyboard.press('Control+z');
  await expect.poll(() => editor.level()).toBe('Overview');
  await expect(editor.box('A')).toBeFocused();
  // C is still in the diagram, and only A, which has the ring, may get the focus
  expect(await fadedCount(editor)).toBe(0);
});

test('the search closed with nothing chosen: the box with the keyboard counts its wait', async ({ editor }) => {
  await open(editor);
  await focusByKeys(editor, 'C');
  await run(editor, 500);
  await editor.page.keyboard.press('Control+k');
  await run(editor, 100);
  await editor.page.keyboard.press('Escape');
  await expect(editor.box('C')).toBeFocused();
  await comesAfterTheWait(editor, ON_C);
});

test('boxes pasted and chosen end the focus of the keyboard', async ({ editor }) => {
  await open(editor);
  await focusByKeys(editor, 'C');
  await run(editor, 500);
  await editor.page.evaluate(() => {
    const data = new DataTransfer();
    data.setData('text/plain', 'z = web "Pasted"\n');
    document.body.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }));
  });
  await run(editor, 1000);
  await expect(editor.panel).toBeVisible();
  expect(await fadedCount(editor)).toBe(0);
});

test('nothing gets the focus after a selection or the start of a connection', async ({ editor }) => {
  await open(editor);
  await moveTo(editor, 'B');
  await run(editor, 100);
  // chosen without the mouse moving
  await editor.box('C').focus();
  await editor.page.keyboard.press('Control+Enter');
  await expect(editor.panel).toBeVisible();
  await run(editor, 1000);
  expect(await seen(editor)).toEqual(NONE);
  await editor.page.keyboard.press('Escape');
  await editor.page.keyboard.press('Escape');
  await editor.page.keyboard.press('l');
  await moveTo(editor, 'A');
  await run(editor, 100);
  await editor.page.mouse.down();
  await editor.page.mouse.up();
  await moveTo(editor, 'B');
  await run(editor, 1000);
  expect(await seen(editor)).toEqual(NONE);
});

test('a box added and chosen while another has the focus ends it', async ({ editor }) => {
  await open(editor);
  await editor.generic();
  await lightB(editor);
  // pressed without the mouse leaving the box
  await editor.button('Database').evaluate(b => b.click());
  await run(editor, 1000);
  await expect(editor.panel).toBeVisible();
  expect(await editor.drawing.locator('.faded').count()).toBe(0);
  expect((await seen(editor)).comets).toEqual([]);
});

test('with the keyboard, the ring shows at once and the focus waits', async ({ editor }) => {
  await open(editor);
  const { keyboard } = editor.page,
    ring = editor.drawing.locator('.focus-ring');
  await editor.box('B').focus();
  await keyboard.press('Shift+Tab');
  await keyboard.press('Tab');
  await expect(editor.box('B')).toBeFocused();
  await expect(ring).toHaveCount(1);
  await comesAfterTheWait(editor, ON_B);
  // walking with the arrows, and then with Tab: nothing blinks on the way
  await keyboard.press('ArrowDown');
  await expect(editor.box('C')).toBeFocused();
  expect(await seen(editor)).toEqual(NONE);
  await run(editor, 300);
  await keyboard.press('ArrowUp');
  await run(editor, 300);
  await keyboard.press('Shift+Tab');
  await run(editor, 300);
  expect(await seen(editor)).toEqual(NONE);
  await keyboard.press('Tab');
  await expect(editor.box('B')).toBeFocused();
  await comesAfterTheWait(editor, ON_B);
});

test('the screen moving to show the keyboard box, under a still mouse, does not take its count', async ({ editor }) => {
  await open(editor);
  const { mouse, keyboard } = editor.page,
    box = editor.box('C'),
    view = () => editor.drawing.getAttribute('viewBox');
  // so close that the boxes around are off the screen
  for (let i = 0; i < 6; i++) await keyboard.press('Control+Equal');
  await editor.box('B').focus();
  await keyboard.press('Shift+Tab');
  await keyboard.press('Tab');
  await run(editor, 200);
  const at = await blank(editor),
    before = await view();
  await mouse.move(...at);
  await keyboard.press('ArrowDown');
  await run(editor, 200);
  expect(await view(), 'the screen moved').not.toBe(before);
  // the move that the browser sends when what is under the mouse changes
  await mouse.move(...at);
  await run(editor, 300);
  await expect(box).toBeFocused();
  expect(await seen(editor)).toEqual(ON_C);
});

test('arriving at a level with the keyboard, its box counts the wait from the arrival', async ({ editor }) => {
  const errors = await open(editor);
  const { keyboard } = editor.page;
  await editor.box('B').focus();
  await keyboard.press('Enter');
  await run(editor, 800);
  await expect(editor.box('Api')).toBeFocused();
  // back up: the two halves of the animation take 700 ms, and only then the count begins
  await keyboard.press('Escape');
  await run(editor, 750);
  await expect(editor.box('B')).toBeFocused();
  await run(editor, 400);
  expect(await seen(editor), 'less than the wait after arriving').toEqual(NONE);
  await run(editor, 100);
  expect(await seen(editor)).toEqual(ON_B);
  expect(errors).toEqual([]);
});

test('without Animate arrows, the fading waits the same; turning it on and off acts at once', async ({ editor }) => {
  await open(editor, { motion: 'reduce' });
  await moveTo(editor, 'C');
  await comesAfterTheWait(editor, { faded: ['a'], comets: [] });
  // the choice follows the system while the person has not made one
  await editor.page.emulateMedia({ reducedMotion: 'no-preference' });
  await expect.poll(() => seen(editor)).toEqual(ON_C);
  await editor.page.emulateMedia({ reducedMotion: 'reduce' });
  await expect.poll(() => seen(editor)).toEqual({ faded: ['a'], comets: [] });
});

test('the list of G does not wait, whatever the mouse waits for', async ({ editor }) => {
  await open(editor);
  const { keyboard } = editor.page;
  await editor.box('C').focus();
  await keyboard.press('Shift+Tab');
  await keyboard.press('Tab');
  await moveTo(editor, 'B');
  await run(editor, 100);
  await editor.box('C').focus();
  await moveTo(editor, 'B', 2);
  await keyboard.press('g');
  await expect(editor.page.getByRole('listbox')).toBeVisible();
  expect(await seen(editor)).toEqual(ON_C);
  await run(editor, 1000);
  expect(await seen(editor)).toEqual(ON_C);
  // the zoom closes the list and ends the focus
  await editor.drawing.dispatchEvent('wheel', { deltaY: 20, clientX: 700, clientY: 300 });
  await expect(editor.page.getByRole('listbox')).toBeHidden();
  await run(editor, 1000);
  expect(await seen(editor)).toEqual(NONE);
});

for (const button of ['right', 'middle'])
  test(`moving the screen with the ${button} button ends the focus and its wait`, async ({ editor }) => {
    await open(editor);
    await editor.page.keyboard.press('v');
    const { mouse } = editor.page;
    for (const before of [300, 500]) {
      await mouse.move(...(await blank(editor)));
      await moveTo(editor, 'B');
      await run(editor, before);
      const [x, y] = await middle(editor, 'B');
      await mouse.down({ button });
      await mouse.move(x + 60, y + 40, { steps: 4 });
      expect(await seen(editor)).toEqual(NONE);
      await run(editor, 1000);
      await mouse.up({ button });
      await run(editor, 1000);
      expect(await seen(editor), `after ${before} ms`).toEqual(NONE);
    }
  });

// the frame of an empty level repeats its box, and gets the focus and the pulse as a box does
const EMPTY =
  'bank = system "Bank" {\n  api = api "Accounts API"\n  ledger = rules "Ledger"\n  entries = repository "Entries"\n  api -> ledger "Posts to the"\n  ledger -> entries "Stores through the"\n}\n';
const ON_LEDGER = { faded: [], comets: ['bank.api > bank.ledger', 'bank.ledger > bank.entries'] },
  ON_API = { faded: ['bank.entries'], comets: ['bank.api > bank.ledger'] };
const openLedger = async (editor, style) => {
  const { page } = editor;
  await page.clock.install();
  await editor.open(EMPTY, { style });
  await editor.code.blur();
  await page.evaluate(() => (location.hash = 'n-bank-ledger'));
  await expect(editor.box('Ledger')).toHaveCount(1);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1000));
};

for (const style of ['sketch', 'c4'])
  test(`the mouse on the box of an empty level, after the wait, pulses its arrows, in ${style}`, async ({ editor }) => {
    await openLedger(editor, style);
    const b = await editor.box('Ledger').boundingBox(),
      // where nothing is painted
      onFrame = () => editor.page.mouse.move(b.x + 30, b.y + 30);
    await onFrame();
    await comesAfterTheWait(editor, ON_LEDGER);
    await editor.page.mouse.move(...(await blank(editor)));
    expect(await seen(editor)).toEqual(NONE);
    // from a neighbor to it
    await moveTo(editor, 'Accounts API');
    await run(editor, 500);
    expect(await seen(editor)).toEqual(ON_API);
    expect(await fadedArrows(editor)).toEqual(['bank.ledger > bank.entries']);
    await onFrame();
    await comesAfterTheWait(editor, ON_LEDGER);
    expect(await fadedArrows(editor)).toEqual([]);
    // with it selected, nothing moves
    await editor.button('Select').click();
    await editor.page.mouse.click(b.x + 30, b.y + 30);
    await run(editor, 600);
    expect(await seen(editor)).toEqual(NONE);
  });

test('the focus of the keyboard on the box of an empty level does the same', async ({ editor }) => {
  await openLedger(editor);
  await editor.page.keyboard.press('Shift');
  await editor.box('Ledger').focus();
  await comesAfterTheWait(editor, ON_LEDGER);
  await editor.box('Entries').focus();
  await run(editor, 500);
  expect((await seen(editor)).faded).toEqual(['bank.api']);
});

// The open box is a system or a container. Of the boxes around it, "To all" points at the frame, "From all" gets an arrow
// from it, and "To one" and "Both" have an arrow with one box inside, which in "Both" comes with one at the frame
const FRAMES = {
  system: {
    text: 's = system "S" {\n  one = api "One"\n  two = api "Two"\n}\ntoAll = system "To all"\nfromAll = system "From all"\ntoOne = system "To one"\nboth = system "Both"\ntoAll -> s "Uses"\ns -> fromAll "Calls"\ntoOne -> s.one "Asks"\nboth -> s "Reads"\nboth -> s.two "Writes"\n',
    hash: '#n-s',
    around: '',
  },
  container: {
    text: 'x = system "X" {\n  s = service "S" {\n    one = component "One"\n    two = component "Two"\n  }\n  toAll = web "To all"\n  fromAll = web "From all"\n  toOne = web "To one"\n  both = web "Both"\n  toAll -> s "Uses"\n  s -> fromAll "Calls"\n  toOne -> s.one "Asks"\n  both -> s "Reads"\n  both -> s.two "Writes"\n}\n',
    hash: '#n-x-s',
    around: 'x.',
  },
};
for (const [name, { text, hash, around }] of Object.entries(FRAMES))
  for (const style of ['sketch', 'c4', 'c4-classic'])
    test(`inside a ${name}, a box linked to the frame keeps all that is inside lit, in ${style}`, async ({ editor }) => {
      const inside = ['one', 'two'].map(id => `${around}s.${id}`),
        others = ['both', 'fromAll', 'toAll', 'toOne'].map(id => around + id),
        // what fades with the focus on each box
        fades = {
          'To all': others.filter(id => id !== around + 'toAll'),
          'From all': others.filter(id => id !== around + 'fromAll'),
          Both: others.filter(id => id !== around + 'both'),
          'To one': [...others.filter(id => id !== around + 'toOne'), inside[1]],
          One: [...others.filter(id => id !== around + 'toOne'), inside[1]],
        };
      await open(editor, { text, motion: 'reduce' });
      await editor.setStyle(style);
      await editor.page.evaluate(h => (location.hash = h), hash);
      await expect.poll(() => editor.level()).toMatch(/> S$/);
      await run(editor, 1000);
      for (const [title, faded] of Object.entries(fades)) {
        await editor.page.mouse.move(...(await blank(editor)));
        await run(editor, 100);
        expect((await seen(editor)).faded, `before ${title}`).toEqual([]);
        await moveTo(editor, title);
        await run(editor, 500);
        expect((await seen(editor)).faded, `with the mouse on ${title}`).toEqual(faded.sort());
      }
      await editor.page.mouse.move(...(await blank(editor)));
      await run(editor, 100);
      await editor.box('To all').focus();
      await editor.page.keyboard.press('Shift+Tab');
      await editor.page.keyboard.press('Tab');
      await expect(editor.box('To all')).toBeFocused();
      await run(editor, 500);
      expect((await seen(editor)).faded, 'with the keyboard on To all').toEqual(fades['To all']);
    });
