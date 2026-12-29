// A double click and Enter enter any box, even with nothing inside; one click stays as it was.
import { test, expect, handFrames } from '../../helpers.js';

const S = 'a = system "Full" {\n c = web "C"\n}\ne = web "Empty"\np = person "Buyer"\nx = external "Bank"\na -> e\n';
// boxes in a row: the panel of Select moves those at the right end to the left. Only one is a system, so there is no
// frame of the company
const ROW =
  'a = system "Alpha" {\n x = web "X"\n}\nb = web "Beta"\nc = web "Gamma"\nd = web "Full" {\n w = web "W"\n}\na -> b\nb -> c\nc -> d\n';

async function at(editor, title, x = 0.5, y = 0.5) {
  let b;
  await expect.poll(async () => (b = await editor.box(title).boundingBox())).toBeTruthy();
  return [b.x + b.width * x, b.y + b.height * y];
}
// the clock of the tool stops and the animations wait for the test: two clicks are a double click however slow the
// machine is
const open = async (editor, text = S, code = true) => {
  await editor.open(text);
  if (!code) await editor.hideCode();
  return handFrames(editor.page);
};
// runs the animations; a click after it is not the second of a double click
const arrive = frames => frames.run();
const level = (editor, value) => expect.poll(() => editor.level()).toBe(value);

for (const tool of ['the hand', 'Select'])
  test(`with ${tool}, a double click enters a box with nothing inside, and writes nothing`, async ({ editor }) => {
    const frames = await open(editor);
    await (tool === 'Select' ? editor.useSelect() : editor.useHand());
    await editor.page.mouse.dblclick(...(await at(editor, 'Empty', 0.2)));
    await arrive(frames);
    await level(editor, 'Overview > Empty');
    await expect(editor.panel).toBeHidden();
    expect(await editor.text()).toBe(S);
  });

test('one click stays as it was: nothing with the hand, the properties with Select', async ({ editor }) => {
  const frames = await open(editor);
  await editor.useHand();
  await editor.page.mouse.click(...(await at(editor, 'Empty')));
  await arrive(frames);
  expect(await editor.level()).toBe('Overview');
  await expect(editor.panel).toBeHidden();
  await editor.useSelect();
  await editor.page.mouse.click(...(await at(editor, 'Empty', 0.2)));
  await arrive(frames);
  expect(await editor.level()).toBe('Overview');
  await expect(editor.panel.getByLabel('Title')).toHaveValue('Empty');
});

test('a double click on a person or an external system with nothing inside enters nothing', async ({ editor }) => {
  const frames = await open(editor);
  for (const tool of ['the hand', 'Select']) {
    await (tool === 'Select' ? editor.useSelect() : editor.useHand());
    for (const title of ['Buyer', 'Bank']) {
      await editor.page.mouse.dblclick(...(await at(editor, title, 0.2)));
      await arrive(frames);
      expect(await editor.level(), `${title} with ${tool}`).toBe('Overview');
    }
  }
});

for (const tool of ['the hand', 'Select'])
  test(`with ${tool}, a third fast click after entering an empty box does nothing`, async ({ editor }) => {
    const frames = await open(editor);
    await (tool === 'Select' ? editor.useSelect() : editor.useHand());
    const p = await at(editor, 'Empty', 0.2);
    await editor.page.mouse.dblclick(...p);
    await frames.run(100);
    const before = await frames.look();
    await editor.page.mouse.click(...p);
    expect(await frames.pending(), 'still on the way').toBeGreaterThan(0);
    expect((await frames.look()).view).toEqual(before.view);
    await arrive(frames);
    await level(editor, 'Overview > Empty');
    await expect(editor.panel).toBeHidden();
  });

test('with the space bar held, or with Connect, a double click enters nothing', async ({ editor }) => {
  const frames = await open(editor),
    page = editor.page;
  await editor.useSelect();
  // in the code, the space bar writes
  await editor.code.blur();
  await page.keyboard.down('Space');
  await page.mouse.dblclick(...(await at(editor, 'Empty')));
  await page.keyboard.up('Space');
  await arrive(frames);
  expect(await editor.level()).toBe('Overview');
  await page.locator('#toolbar [data-tool=connect]').click();
  await page.mouse.dblclick(...(await at(editor, 'Empty')));
  await arrive(frames);
  expect(await editor.level()).toBe('Overview');
  await expect(editor.drawing.locator('.mark-link')).toHaveCount(1);
});

test('the right and the middle buttons, and Shift, do not enter an empty box with two clicks', async ({ editor }) => {
  const frames = await open(editor),
    page = editor.page,
    p = await at(editor, 'Empty', 0.2);
  for (const button of ['right', 'middle']) await page.mouse.dblclick(...p, { button });
  await editor.useSelect();
  await page.keyboard.down('Shift');
  await page.mouse.dblclick(...p);
  await page.keyboard.up('Shift');
  await arrive(frames);
  expect(await editor.level()).toBe('Overview');
});

test('Enter enters a box with nothing inside, and Esc goes back to it', async ({ editor }) => {
  const frames = await open(editor);
  await editor.box('Empty').focus();
  await editor.page.keyboard.press('Enter');
  await arrive(frames);
  await level(editor, 'Overview > Empty');
  expect(await editor.text()).toBe(S);
  await editor.page.keyboard.press('Escape');
  await arrive(frames);
  await level(editor, 'Overview');
  await expect(editor.box('Empty')).toBeFocused();
});

test('Enter on a person or an external system with nothing inside only says so', async ({ editor }) => {
  const frames = await open(editor);
  for (const title of ['Buyer', 'Bank']) {
    await editor.box(title).focus();
    await editor.page.keyboard.press('Enter');
    await expect(editor.toast).toHaveText('Nothing inside');
    await arrive(frames);
    expect(await editor.level()).toBe('Overview');
  }
});

for (const [width, code, title, what] of [
  [1180, true, 'Full', 'moves the drawing from under the pointer'],
  [1180, true, 'Beta', 'moves the drawing from under the pointer'],
  [1000, false, 'Gamma', 'brings another box under the pointer'],
  [1000, true, 'Beta', 'comes over the spot'],
])
  test(`with Select, the second click enters ${title} when the panel ${what}`, async ({ editor }) => {
    await editor.page.setViewportSize({ width, height: 720 });
    const frames = await open(editor, ROW, code);
    await editor.useSelect();
    const p = await at(editor, title);
    await editor.page.mouse.click(...p);
    await expect(editor.panel).toBeVisible();
    await frames.run(100);
    await editor.page.mouse.click(...p);
    await arrive(frames);
    await level(editor, 'Overview > ' + title);
    await expect(editor.panel).toBeHidden();
    expect(await editor.text()).toBe(ROW);
  });

// fast enough to do all of it in less than the time of a double click
for (const tool of ['the hand', 'Select'])
  test(`with ${tool}, two fast clicks on a box with one somewhere else between them are not a double click`, async ({
    editor,
  }) => {
    const frames = await open(editor);
    await (tool === 'Select' ? editor.useSelect() : editor.useHand());
    const p = await at(editor, 'Empty', 0.2);
    await editor.page.mouse.click(...p);
    await editor.page.getByRole('button', { name: 'Arc23: go to the Overview' }).click();
    await editor.page.mouse.click(...p);
    await arrive(frames);
    expect(await editor.level()).toBe('Overview');
  });

test('with Select, the entering that a click on the panel asked for plays whole', async ({ editor }) => {
  await editor.page.setViewportSize({ width: 1000, height: 720 });
  const frames = await open(editor, ROW);
  await editor.useSelect();
  const p = await at(editor, 'Beta');
  await editor.page.mouse.click(...p);
  await frames.run(100);
  await editor.page.mouse.click(...p);
  const seen = await arrive(frames);
  expect(seen.find(s => s.level === 'Beta')?.ms, 'when the level changed').toBe(335);
});

// with the code folded and 1000 of width, the boxes of the row are from 148 to 987, at 317 to 414 of height, and the
// panel of Select comes from 716 to 988. A click there on a box moves the drawing away from under the pointer
const NARROW = 1000;
async function twoClicks(editor, first, second, { click = 'click', before } = {}) {
  await editor.page.setViewportSize({ width: NARROW, height: 720 });
  const frames = await open(editor, ROW, false);
  await editor.useSelect();
  await before?.(frames);
  const pointer = click === 'tap' ? editor.page.touchscreen : editor.page.mouse;
  await pointer[click](...(await first()));
  await frames.run(100);
  await pointer[click](...(await second()));
  await arrive(frames);
}
// a point given from a side of a box, as it is before the first click
const beside = async (editor, title, dx, y) => {
  const b = await editor.box(title).boundingBox();
  return [dx < 0 ? b.x + b.width + dx : b.x + dx, y ?? b.y + b.height / 2];
};
// two points, taken before any click: the box, and then another spot
const spots = (editor, title, dx, other) => {
  let p;
  return [async () => (p = await beside(editor, title, dx)), () => other(p)];
};
// selects Alpha, so the panel is already there; Gamma is then partly under it
const panelOpen = editor => async frames => {
  await editor.box('Alpha').click();
  await arrive(frames);
  await expect(editor.panel).toBeVisible();
};
const under = async (editor, y) => [(await editor.panel.boundingBox()).x, y];

for (const [click, hasTouch] of [
  ['click', false],
  ['tap', true],
])
  test.describe(`a second ${click} on something else`, () => {
    test.use({ hasTouch });

    test('on the background beside the box stays there', async ({ editor }) => {
      await twoClicks(editor, ...spots(editor, 'Full', -5, ([x, y]) => [x + 13, y]), { click });
      expect(await editor.level()).toBe('Overview');
      await expect(editor.panel).toBeHidden();
    });

    test('on a field of the panel that was already open goes to the field', async ({ editor }) => {
      let y;
      await twoClicks(
        editor,
        async () => {
          const field = await editor.panel.getByLabel('Technology').boundingBox(),
            box = await editor.box('Gamma').boundingBox();
          y = (Math.max(field.y, box.y) + field.y + field.height) / 2;
          return under(editor, y).then(([x]) => [x - 8, y]);
        },
        () => under(editor, y).then(([x]) => [x + 16, y]),
        { click, before: panelOpen(editor) },
      );
      expect(await editor.level()).toBe('Overview');
      await expect(editor.panel.getByLabel('Technology')).toBeFocused();
    });

    test('on the edge of the panel that was already open does nothing', async ({ editor }) => {
      await twoClicks(
        editor,
        () => under(editor, 390).then(([x, y]) => [x - 16, y]),
        () => under(editor, 390).then(([x, y]) => [x + 5, y]),
        { click, before: panelOpen(editor) },
      );
      expect(await editor.level()).toBe('Overview');
      await expect(editor.panel.getByLabel('Title')).toHaveValue('Gamma');
    });

    test('on the panel that came, outside where the box was, does not open the box', async ({ editor }) => {
      let p;
      await twoClicks(
        editor,
        // beside "Open: 1 part", which opens with one click
        async () => (p = await beside(editor, 'Full', -8, 405)),
        () => [p[0], p[1] + 22],
        { click },
      );
      expect(await editor.level()).toBe('Overview');
      await expect(editor.panel.getByLabel('Title')).toHaveValue('Full');
    });
  });

test('with Select, a second click far from the first is not of a double click, even where the box was', async ({
  editor,
}) => {
  await twoClicks(editor, ...spots(editor, 'Full', 10, ([x, y]) => [x + 40, y]));
  expect(await editor.level()).toBe('Overview');
});

for (const [key, what] of [
  ['Shift', 'keeps the selection'],
  ['Space', 'opens nothing'],
])
  test(`with ${key} held for the second click, where the box was, it ${what}`, async ({ editor }) => {
    let p;
    await twoClicks(editor, async () => (p = await beside(editor, 'Full', 40)), async () => {
      await editor.page.keyboard.down(key);
      return p;
    });
    await editor.page.keyboard.up(key);
    expect(await editor.level()).toBe('Overview');
    if (key === 'Shift') await expect(editor.panel.getByLabel('Title')).toHaveValue('Full');
  });

for (const [name, options, key] of [
  ['the right button', { button: 'right' }],
  ['the middle button', { button: 'middle' }],
  ['Shift', {}, 'Shift'],
])
  test(`with Select, the second click on the panel with ${name} opens nothing`, async ({ editor }) => {
    await editor.page.setViewportSize({ width: NARROW, height: 720 });
    const frames = await open(editor, ROW);
    await editor.useSelect();
    const p = await at(editor, 'Beta');
    await editor.page.mouse.click(...p);
    await frames.run(100);
    if (key) await editor.page.keyboard.down(key);
    await editor.page.mouse.click(...p, options);
    if (key) await editor.page.keyboard.up(key);
    await arrive(frames);
    expect(await editor.level()).toBe('Overview');
  });

// far out, the gap between two boxes is under 30 px; the drawing is then pulled until the first one is where the panel
// of Select moves it from
test('with Select, a second click on the box beside does not open the first', async ({ editor }) => {
  await editor.page.setViewportSize({ width: NARROW, height: 720 });
  const frames = await open(editor, ROW, false),
    { mouse } = editor.page;
  await editor.useSelect();
  await mouse.move(500, 365);
  for (let i = 0; i < 7; i++) await mouse.wheel(0, 60);
  await expect.poll(async () => (await editor.box('Full').boundingBox()).width).toBeLessThan(40);
  const full = await editor.box('Full').boundingBox();
  await mouse.move(200, 600);
  await mouse.down({ button: 'right' });
  await mouse.move(200 + 700 - (full.x + full.width), 600, { steps: 5 });
  await mouse.up({ button: 'right' });
  await arrive(frames);
  const d = await editor.box('Full').boundingBox(),
    c = await editor.box('Gamma').boundingBox();
  expect(d.x - (c.x + c.width), 'the gap').toBeLessThan(26);
  const y = d.y + d.height / 2;
  await mouse.click(d.x + 2, y);
  await frames.run(100);
  await mouse.click(c.x + c.width - 2, y);
  await arrive(frames);
  expect(await editor.level()).toBe('Overview');
});

test.describe('by touch', () => {
  test.use({ hasTouch: true });

  test('a double tap enters a box with nothing inside, and one tap does not', async ({ editor }) => {
    const frames = await open(editor),
      p = await at(editor, 'Empty');
    await editor.page.touchscreen.tap(...p);
    await arrive(frames);
    expect(await editor.level()).toBe('Overview');
    await editor.page.touchscreen.tap(...p);
    await editor.page.touchscreen.tap(...p);
    await arrive(frames);
    await level(editor, 'Overview > Empty');
  });
});
