// Entering and leaving a level: two stages, with the same durations both ways, and no stop between them.
import { test, expect, model, handFrames } from '../../helpers.js';

const ROOT = 'Overview',
  STORE = 'Store on GCP',
  ORDERS = 'Order service';
// what each way asks for: the level changes at the end of the first stage, and the whole takes both
const TIMES = { change: 335, end: 700 };

const current = editor => editor.page.locator('#levels [aria-current]');
const path = (editor, name) => name === ROOT ? editor.page.locator('#levels .level-step').first() : editor.page.locator('#levels .level-step').getByText(name, { exact: true });

// opens the store and takes the frames by hand, at the root or inside the levels asked for
async function start(editor, ...inside) {
  await editor.open(model('store'));
  for (const title of inside) await editor.enter(title);
  return handFrames(editor.page);
}

// does something that changes the level and runs the frames: when it changed, when it ended, and what was seen
async function move(frames, action) {
  await action();
  await expect.poll(() => frames.pending()).toBeGreaterThan(0);
  const seen = await frames.run();
  return {
    seen,
    change: seen.find(s => s.level !== seen[0].level)?.ms,
    end: seen.at(-1).ms,
  };
}
const times = ({ change, end }) => ({ change, end });

const doubleClick = async (editor, title) => editor.box(title).dblclick(await editor.point(title));

test('every way of entering takes the same two stages', { tag: '@browsers' }, async ({ editor }) => {
  const frames = await start(editor);
  const page = editor.page;
  const ways = {
    'double click': () => doubleClick(editor, STORE),
    'the Open button of the panel': async () => {
      await editor.select(STORE);
      await editor.panel.getByRole('button', { name: 'Open', exact: true }).click();
    },
    'the keyboard': async () => {
      await editor.box(STORE).focus();
      await page.keyboard.press('Enter');
    },
    'the address': () => page.evaluate(() => (location.hash = '#n-store')),
    'the search': async () => {
      await editor.button('Find an element').click();
      await page.keyboard.type('Cache');
      await page.keyboard.press('Enter');
    },
  };
  for (const [way, action] of Object.entries(ways)) {
    expect(times(await move(frames, action)), way).toEqual(TIMES);
    await expect(current(editor), way).toHaveText(STORE);
    await path(editor, ROOT).click();
    await frames.finish();
  }
  expect(times(await move(frames, () => page.goBack())), 'back to the box').toEqual(TIMES);
});

test('entering several levels at once goes into the box that holds the target', async ({ editor }) => {
  const frames = await start(editor);
  const page = editor.page;
  // the two stages, the first one into the box of the store, seen from the first level
  const deep = async (way, action) => {
    const went = await move(frames, action);
    expect(times(went), way).toEqual(TIMES);
    expect(went.seen[went.change - 1].view[2], way).toBeLessThan(204 * 1.1);
    await expect(current(editor), way).toHaveText(ORDERS);
  };
  await deep('the address', () => page.evaluate(() => (location.hash = '#n-store-orders')));
  await move(frames, () => page.goBack());
  await deep('the forward button', () => page.goForward());
  await move(frames, () => path(editor, ROOT).click());
  await deep('the back button', () => page.goBack());
  await move(frames, () => path(editor, ROOT).click());
  await deep('the search', () => find(editor, 'REST API'));
});

const find = async (editor, title) => {
  await editor.button('Find an element').click();
  await editor.page.keyboard.type(title);
  await editor.page.keyboard.press('Enter');
};

// the box that the search went to is near, in the middle and marked
async function found(editor, title, message) {
  const b = await editor.box(title).boundingBox(),
    d = await editor.drawing.boundingBox();
  expect(b.width, message).toBeGreaterThan(d.width / 7);
  expect(Math.abs(b.x + b.width / 2 - d.x - d.width / 2), message).toBeLessThan(3);
  expect(Math.abs(b.y + b.height / 2 - d.y - d.height / 2), message).toBeLessThan(3);
}

// into another level, two levels down, and in the level already open. One test each: under the load of the whole suite,
// the three together went past the time of a test
for (const [title, ms] of [
  ['Cache', 355],
  ['REST API', 500],
  ['Rules engine', 60],
])
  test(`a click, a key or the wheel on the way to what the search found arrives at it: ${title}`, async ({ editor }) => {
    const frames = await start(editor);
    const page = editor.page,
      mark = editor.drawing.locator('.mark-found').first(),
      width = async () => (await frames.look()).view[2];
    // an empty spot of the diagram, beside the code
    const d = await editor.drawing.boundingBox(),
      empty = [d.x + d.width - 40, d.y + 90];
    const before = title === 'Rules engine' ? 'REST API' : null;
    for (const [name, then] of [
      ['click', () => page.mouse.click(...empty)],
      ['key', () => page.keyboard.press('q')],
      ['wheel', () => page.mouse.move(...empty).then(() => page.mouse.wheel(0, 1))],
    ]) {
      const message = `${name}, ${title}`;
      await page.evaluate(() => (location.hash = '#'));
      await frames.run();
      if (before) {
        await find(editor, before);
        await frames.run();
      }
      await find(editor, title);
      await expect.poll(() => frames.pending()).toBeGreaterThan(0);
      await frames.run(ms);
      await then();
      await expect.poll(width, message).toBeLessThan(204 * 6.1);
      const at = await frames.look();
      expect((await frames.run()).at(-1).view, message).toEqual(at.view);
      await found(editor, title, message);
      if (name !== 'click') await expect(mark, message).toBeVisible();
    }
  });

test('after arriving at once, a click keeps the zoom of the person', async ({ editor }) => {
  const frames = await start(editor);
  await interrupt(
    frames,
    () => doubleClick(editor, STORE),
    100,
    () => editor.page.mouse.click(500, 150),
  );
  await editor.button('Zoom in').click();
  const zoomed = (await frames.look()).view;
  await editor.setStyle('sketch');
  await editor.page.keyboard.press('a');
  await editor.page.mouse.click(500, 150);
  expect((await frames.look()).view).toEqual(zoomed);
});

test('every way of leaving takes the same two stages', { tag: '@browsers' }, async ({ editor }) => {
  const frames = await start(editor);
  const page = editor.page;
  const ways = {
    'the path at the top': () => path(editor, ROOT).click(),
    Escape: () => page.keyboard.press('Escape'),
    'the back button': () => page.goBack(),
    'the address': () => page.evaluate(() => (location.hash = '#')),
  };
  for (const [way, action] of Object.entries(ways)) {
    await doubleClick(editor, STORE);
    await expect.poll(() => frames.pending()).toBeGreaterThan(0);
    await frames.finish();
    await expect(current(editor), way).toHaveText(STORE);
    expect(times(await move(frames, action)), way).toEqual(TIMES);
    await expect(current(editor), way).toHaveAttribute('data-level', '');
  }
  // and the forward button enters again
  await page.goBack();
  await expect.poll(() => frames.pending()).toBeGreaterThan(0);
  await frames.finish();
  expect(times(await move(frames, () => page.goForward())), 'forward').toEqual(TIMES);
});

test('leaving goes back to the box and then to the whole level', async ({ editor }) => {
  const frames = await start(editor, STORE);
  const { seen, change } = await move(frames, () => path(editor, ROOT).click());
  // first stage: inside, moving back
  expect(seen[change - 1].view[2]).toBeGreaterThan(seen[0].view[2] * 1.4);
  // second stage: outside, from the box to everything
  expect(seen[change].view.slice(2)).toEqual([204, 158]);
  expect(seen.at(-1).view[2]).toBeGreaterThan(204 * 2);
});

test('several levels up take the same time', async ({ editor }) => {
  const frames = await start(editor, STORE, ORDERS);
  const up = await move(frames, () => path(editor, ROOT).click());
  expect(times(up)).toEqual(TIMES);
  await expect(current(editor)).toHaveAttribute('data-level', '');
  expect(up.seen[up.change].view.slice(2)).toEqual([204, 158]);
});

// how fast what is on the screen grows or shrinks, in e-folds per second, ms by ms
const speeds = seen => {
  const scale = s => Math.min(s.width / s.view[2], s.height / s.view[3]);
  return seen.slice(1).map((s, i) => (Math.log(scale(s) / scale(seen[i])) * 1000) / (s.level === seen[i].level ? 1 : NaN));
};

// one rise and one fall: after it starts to slow down, it does not speed up again
function onePeak(v, message) {
  const peak = v.indexOf(Math.max(...v));
  for (let i = 1; i < v.length; i++)
    expect((v[i] - v[i - 1]) * (i <= peak ? 1 : -1), `${message}, at ${i} ms`).toBeGreaterThan(-0.02);
}

// the curves alone, ms by ms, for zooms of many sizes: how far the zoom went, in e-folds, and how fast
const sample = (editor, zoom1, expected, zoom2) =>
  editor.page.evaluate(
    ([zoom1, expected, zoom2]) => {
      const c = window.Arc23.editor.levelCurves(zoom1, expected),
        second = c.second(zoom2),
        way = [];
      for (let t = 0; t <= 335; t++) way.push(zoom1 * c.first(t / 335));
      for (let t = 1; t <= 365; t++) way.push(zoom1 + zoom2 * second(t / 365));
      return way;
    },
    [zoom1, expected, zoom2],
  );

test('the curves of the two stages, for any size of zoom', async ({ editor }) => {
  await editor.open('');
  const far = Math.log(2.5),
    cases = [];
  // entering: into boxes of a small and of a very large level, and always the same way inside
  for (const box of [0.6, 1, 1.45, 2, 2.7, 3.6]) cases.push(['entering', box, far, far]);
  // leaving: the same way back inside, or longer from a zoomed view; out of a box, more or less as expected
  for (const box of [0.6, 1, 1.45, 2, 2.7, 3.6]) cases.push(['leaving', far, box, box]);
  cases.push(['leaving', far, 1.45, 2.4], ['leaving', far, 2.4, 1.45], ['leaving', 1.8, 1.45, 1.45]);
  for (const [way, zoom1, expected, zoom2] of cases) {
    const name = `${way} ${zoom1.toFixed(2)} ${zoom2}`,
      z = await sample(editor, zoom1, expected, zoom2),
      v = z.slice(1).map((x, i) => (x - z[i]) * 1000),
      peak = Math.max(...v);
    expect(z.at(-1), name).toBeCloseTo(zoom1 + zoom2);
    // no stop, no way back and no second peak
    expect(Math.min(...v.slice(0, 640)), name).toBeGreaterThan(0.2);
    expect(Math.min(...v), name).toBeGreaterThanOrEqual(0);
    onePeak(v, name);
    // the speeds meet at the change, and the end is soft
    expect(v[335] / v[334], name).toBeGreaterThan(0.9);
    expect(v[335] / v[334], name).toBeLessThan(1.1);
    expect(v.at(-1), name).toBeLessThan(peak * 0.05);
    if (way === 'leaving') {
      // the answer to the click is seen at once
      expect(Math.exp(z[50]), name).toBeGreaterThan(1.03);
      expect(Math.exp(z[100]), name).toBeGreaterThan(1.1);
    } else {
      // and entering still moves near the end
      expect(Math.exp(z.at(-1) - z[600]), name).toBeGreaterThan(1.03);
      expect(v[600], name).toBeGreaterThan(0.5);
    }
  }
});

test('the change of stage does not look like a stop', async ({ editor }, info) => {
  const frames = await start(editor, STORE, ORDERS);
  await path(editor, ROOT).click();
  await frames.run();
  for (const [way, action] of [
    ['entering', () => doubleClick(editor, STORE)],
    ['leaving', () => path(editor, ROOT).click()],
    ['entering again', () => doubleClick(editor, STORE)],
    ['entering an inner level', () => doubleClick(editor, ORDERS)],
    ['leaving two levels', () => path(editor, ROOT).click()],
    [
      'entering by the search',
      async () => {
        await editor.button('Find an element').click();
        await editor.page.keyboard.type('Cache');
        await editor.page.keyboard.press('Enter');
      },
    ],
  ]) {
    const { seen, change } = await move(frames, action),
      v = speeds(seen).map(Math.abs),
      // the step with the change of level compares two drawings, and says nothing
      before = v[change - 2],
      after = v[change];
    await info.attach(way, {
      body: [...Array(44).keys()].map(i => `${i * 16} ms: ${v[Math.min(v.length - 1, i * 16)].toFixed(2)}`).join('\n'),
    });
    expect(before, way).toBeGreaterThan(1);
    expect(after / before, way).toBeGreaterThan(0.9);
    expect(after / before, way).toBeLessThan(1.1);
    onePeak(
      v.filter(x => !Number.isNaN(x)),
      way,
    );
  }
});

// the last frame of a way is its end only up to the rounding of the computer
const rounded = view => view.map(Math.round);

// stops in the middle of a stage, does something, and tells the level and if anything is still moving
async function interrupt(frames, action, ms, then) {
  await action();
  await expect.poll(() => frames.pending()).toBeGreaterThan(0);
  await frames.run(ms);
  await then();
  await frames.run(1);
}

test('a click or a key in the middle arrives at once', async ({ editor }) => {
  const frames = await start(editor);
  const page = editor.page;
  const settled = async (level, message) => {
    if (level === ROOT) await expect(current(editor), message).toHaveAttribute('data-level', '');
    else await expect(current(editor), message).toHaveText(level);
    const before = await frames.look();
    expect((await frames.run()).at(-1).view, message).toEqual(before.view);
    return before;
  };
  await move(frames, () => doubleClick(editor, STORE));
  const inside = (await frames.look()).view;
  await move(frames, () => path(editor, ROOT).click());
  const outside = (await frames.look()).view;
  for (const ms of [100, 500]) {
    for (const [name, then] of [
      ['click', () => page.mouse.click(400, 300)],
      ['key', () => page.keyboard.press('q')],
      ['button', () => editor.setStyle('sketch')],
    ]) {
      await interrupt(frames, () => doubleClick(editor, STORE), ms, then);
      expect(rounded((await settled(STORE, `${name} entering at ${ms}`)).view)).toEqual(rounded(inside));
      await interrupt(frames, () => path(editor, ROOT).click(), ms, then);
      expect(rounded((await settled(ROOT, `${name} leaving at ${ms}`)).view)).toEqual(rounded(outside));
    }
  }
});

test('Escape twice in a row goes up two levels', async ({ editor }) => {
  const frames = await start(editor, STORE, ORDERS);
  await interrupt(
    frames,
    () => editor.page.keyboard.press('Escape'),
    100,
    () => editor.page.keyboard.press('Escape'),
  );
  await frames.run();
  await expect(current(editor)).toHaveAttribute('data-level', '');
});

test('a change of the size of the screen in the middle arrives at the other level', async ({ editor }) => {
  const frames = await start(editor, STORE);
  await path(editor, ROOT).click();
  await frames.run(100);
  await editor.page.setViewportSize({ width: 900, height: 700 });
  await expect(current(editor)).toHaveAttribute('data-level', '');
  await frames.run();
  await expect(editor.box(STORE)).toBeInViewport({ ratio: 1 });
});

test('with reduced motion nothing moves', async ({ editor }) => {
  const frames = await start(editor);
  await editor.page.emulateMedia({ reducedMotion: 'reduce' });
  await doubleClick(editor, STORE);
  await expect(current(editor)).toHaveText(STORE);
  expect(await frames.pending()).toBe(0);
  await path(editor, ROOT).click();
  await expect(current(editor)).toHaveAttribute('data-level', '');
  expect(await frames.pending()).toBe(0);
});

for (const reducedMotion of ['no-preference', 'reduce'])
  test(`the search goes near the box from a level already open, whatever the level of the box: ${reducedMotion}`, async ({ editor }) => {
    const frames = await start(editor, STORE);
    await editor.page.emulateMedia({ reducedMotion });
    // one level down, in the same level, and back up
    for (const title of ['REST API', 'Rules engine', 'Cache']) {
      await find(editor, title);
      await frames.run();
      await expect(editor.box(title), title).toBeVisible();
      await found(editor, title, title);
    }
  });

// what a press began in a level ends with it: the box pressed is not there any more
for (const motion of ['reduce', 'no-preference'])
  for (const [way, leave] of [
    ['Esc', page => page.keyboard.press('Escape')],
    ['the Back button', page => page.goBack()],
  ])
    for (const what of ['a box', 'a box in the air', 'the background'])
      test(`leaving by ${way} with ${what} pressed ends the gesture, with motion ${motion}`, { tag: '@browsers' }, async ({ editor }) => {
        const text = 'a = system "A" {\n b = web "B"\n c = web "C"\n}\n',
          { page } = editor,
          { mouse } = page;
        await editor.open(text);
        await editor.enter('A');
        await editor.useSelect();
        await page.emulateMedia({ reducedMotion: motion });
        const b = await editor.box('B').boundingBox(),
          d = await editor.drawing.boundingBox(),
          [x, y] = what === 'the background' ? [d.x + d.width - 60, d.y + 60] : [b.x + b.width * 0.2, b.y + b.height * 0.55];
        await mouse.move(x, y);
        await mouse.down();
        if (what === 'a box in the air') {
          await mouse.move(x + 40, y + 30, { steps: 3 });
          await expect(editor.drawing.locator('.n.dragging')).toHaveCount(1);
        }
        // the first Esc only puts the box back, or ends the rectangle that a press on the background begins
        if (way === 'Esc' && what !== 'a box') await page.keyboard.press('Escape');
        await leave(page);
        for (let i = 1; i <= 4; i++) await mouse.move(x - i * 15, y + i * 10);
        await expect.poll(() => editor.level()).toBe('Overview');
        for (let i = 1; i <= 4; i++) await mouse.move(x - 60 - i * 15, y + i * 10);
        await expect(editor.drawing.locator('.n.dragging, .lasso')).toHaveCount(0);
        await expect(editor.toast).toBeHidden();
        await mouse.up();
        await expect(editor.panel).toBeHidden();
        expect(await editor.text()).toBe(text);
        // and the next press is one as always, once the way to the other level has ended: a box measured on the way is
        // clicked in another place
        let last;
        await expect
          .poll(async () => {
            const before = last;
            last = JSON.stringify(await editor.box('A').boundingBox());
            return last === before;
          })
          .toBe(true);
        await editor.select('A');
      });
