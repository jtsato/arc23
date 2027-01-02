// What is a double click: by when the person clicked, and not by when the page got to it, or because the browser counts it
// as one. Here the clock is the one of the computer.
import { test, expect, handFrames } from '../../helpers.js';

// the trace looks at the page before each action, and so waits while the page is busy: the input would only go after that
test.use({ trace: 'off' });

// "Full" has something inside, and "Empty" has not
const MODEL = 'a = system "Full" {\n c = web "C"\n}\ne = web "Empty"\na -> e\n';
// the panel of Select moves the drawing, and Beta goes from under the pointer
const ROW =
  'a = system "Alpha" {\n x = web "X"\n}\nb = web "Beta"\nc = web "Gamma"\nd = web "Full" {\n w = web "W"\n}\na -> b\nb -> c\nc -> d\n';

async function at(editor, title, x = 0.5, y = 0.5) {
  let b;
  await expect.poll(async () => (b = await editor.box(title).boundingBox())).toBeTruthy();
  return [b.x + b.width * x, b.y + b.height * y];
}
const level = (editor, value) => expect.poll(() => editor.level()).toBe(value);
const open = async (editor, text = MODEL) => {
  await editor.open(text);
  await editor.useSelect();
};
// two presses on a spot, that long apart. "count" is the number that the browser gives to the second one: 2 when it is a
// double click with the time of the system
const twoPresses = async (editor, p, wait, count) => {
  const { mouse } = editor.page;
  await mouse.move(...p);
  await mouse.down();
  await mouse.up();
  await editor.page.waitForTimeout(wait);
  await mouse.down({ clickCount: count });
  await mouse.up({ clickCount: count });
};

for (const title of ['Full', 'Empty']) {
  test(`two fast clicks enter ${title} with the page still busy with the first one`, { tag: '@browsers' }, async ({ editor, browserName }) => {
    const { page } = editor;
    await open(editor);
    const p = await at(editor, title, 0.2);
    await page.mouse.move(...p);
    // right after the first click is handled, with its panel and its drawing
    await page.evaluate(() => {
      window.ups_ = [];
      addEventListener('pointerup', e => {
        ups_.push([e.timeStamp, performance.now()]);
        if (ups_.length === 1) for (const t0 = performance.now(); performance.now() - t0 < 800; );
      });
    });
    // Firefox only takes the second click from the test when the page is free again. There, only its count tells
    const late = browserName === 'firefox',
      clickCount = late ? 2 : 1;
    // all sent at once, with no wait: the page gets busy with the first click, and the second one is already there
    await Promise.all([page.mouse.down(), page.mouse.up(), page.mouse.down({ clickCount }), page.mouse.up({ clickCount })]);
    const [first, second] = await page.evaluate(() => ups_);
    expect(second[1] - first[1], 'from one click handled to the other').toBeGreaterThan(700);
    if (!late) expect(second[0] - first[0], 'from one click of the person to the other').toBeLessThan(380);
    await level(editor, 'Overview > ' + title);
    await expect(editor.panel).toBeHidden();
  });

  test(`two slow clicks enter ${title} only when the browser counts them as a double click`, { tag: '@browsers' }, async ({ editor }) => {
    await open(editor);
    const p = await at(editor, title, 0.2);
    await twoPresses(editor, p, 600, 1);
    await expect(editor.panel.getByLabel('Title')).toHaveValue(title);
    expect(await editor.level()).toBe('Overview');
    await editor.page.keyboard.press('Escape');
    await expect(editor.panel).toBeHidden();
    // a click of before is not of this pair
    await editor.page.waitForTimeout(600);
    await twoPresses(editor, p, 600, 2);
    await level(editor, 'Overview > ' + title);
    await expect(editor.panel).toBeHidden();
  });
}

test('with Select, a slow double click enters the box that the panel moved from under the pointer', async ({ editor }) => {
  await editor.page.setViewportSize({ width: 1180, height: 720 });
  await open(editor, ROW);
  await twoPresses(editor, await at(editor, 'Beta'), 600, 2);
  await level(editor, 'Overview > Beta');
});

const NESTED = 'a = system "A" {\n b = service "B" {\n  c = component "C"\n }\n}\n';

test('with the hand, a slow double click enters one level only, and B, now under it, does not get the focus', { tag: '@browsers' }, async ({ editor }) => {
  await editor.open(NESTED);
  await editor.useHand();
  await twoPresses(editor, await at(editor, 'A'), 700, 2);
  expect(await editor.level()).toBe('Overview > A');
  await expect(editor.box('B')).not.toBeFocused();
  await editor.page.keyboard.press('Enter');
  expect(await editor.level()).toBe('Overview > A');
  // a press of its own opens it
  await editor.page.mouse.click(...(await at(editor, 'B')));
  await level(editor, 'Overview > A > B');
});

test('with the hand, the second press of a slow double click does not cut the animation short', async ({ editor }) => {
  await editor.open(NESTED);
  await editor.useHand();
  const { mouse } = editor.page,
    p = await at(editor, 'A'),
    frames = await handFrames(editor.page);
  await mouse.click(...p);
  await frames.run(550);
  const before = await frames.look();
  await mouse.down({ clickCount: 2 });
  await mouse.up({ clickCount: 2 });
  expect(await frames.pending(), 'still on the way').toBeGreaterThan(0);
  expect((await frames.look()).view).toEqual(before.view);
  await frames.run();
  expect(await editor.level()).toBe('Overview > A');
});

test('two clicks on the same spot in two levels are not a double click, even when the browser counts them so', async ({ editor }) => {
  await open(editor, NESTED);
  await editor.enter('A');
  const { mouse, keyboard } = editor.page,
    p = await at(editor, 'B', 0.2);
  await mouse.click(...p);
  await expect(editor.panel).toBeVisible();
  await keyboard.press('Escape');
  await keyboard.press('Escape');
  await level(editor, 'Overview');
  await mouse.down({ clickCount: 2 });
  await mouse.up({ clickCount: 2 });
  await expect(editor.panel.getByLabel('Title')).toHaveValue('A');
  expect(await editor.level()).toBe('Overview');
});

test('the press of another device does not take the count of a slow double click', async ({ editor }) => {
  const { page } = editor;
  await open(editor);
  const p = await at(editor, 'Full', 0.2);
  await page.mouse.click(...p);
  await page.waitForTimeout(600);
  await page.mouse.down({ clickCount: 2 });
  await page.evaluate(() => document.body.dispatchEvent(new MouseEvent('mousedown', { button: 2, detail: 1, bubbles: true })));
  await page.mouse.up({ clickCount: 2 });
  await level(editor, 'Overview > Full');
});

// as the pencil of a tablet: the browser sends its mousedown only after the release, and not at all after a drag
test('a pen that opened a box, and later drags from the same spot, only moves the screen', { tag: '@browsers' }, async ({ editor }) => {
  const { page } = editor;
  await editor.open(NESTED);
  await editor.useHand();
  const p = await at(editor, 'A'),
    pen = (type, x, y) =>
      page.evaluate(
        ([type, clientX, clientY]) =>
          document
            .elementFromPoint(clientX, clientY)
            .dispatchEvent(
              new PointerEvent(type, { pointerId: 9, pointerType: 'pen', isPrimary: true, button: type === 'pointermove' ? -1 : 0, buttons: type === 'pointerup' ? 0 : 1, clientX, clientY, bubbles: true }),
            ),
        [type, x, y],
      );
  await pen('pointerdown', ...p);
  await pen('pointerup', ...p);
  await level(editor, 'Overview > A');
  await page.waitForTimeout(800);
  const before = await editor.box('B').boundingBox();
  await pen('pointerdown', ...p);
  for (const d of [40, 80, 120]) await pen('pointermove', p[0] + d, p[1]);
  await pen('pointerup', p[0] + 120, p[1]);
  expect((await editor.box('B').boundingBox()).x - before.x).toBeGreaterThan(50);
  expect(await editor.level()).toBe('Overview > A');
  // a tap of its own opens
  const [x, y] = await at(editor, 'B');
  await pen('pointerdown', x, y);
  await pen('pointerup', x, y);
  await level(editor, 'Overview > A > B');
});
