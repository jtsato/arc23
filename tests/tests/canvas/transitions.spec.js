// Transition animations, in the Preferences: whether the screen zooms on the way to another level, and to the one where a
// box now is. The system asking for less motion always wins. How the zoom itself goes is in levels.spec.js.
import { test, expect, marked, handFrames } from '../../helpers.js';

const TEXT = `title "Shop"
s = system "Store" {
  api = service "API" {
    db = database "Rows"
  }
  loose = worker "Loose"
}
o = system "Other" {
  k = service "Keeper"
}
p = person "Buyer"
p -> s.api "Asks"
`;

const TRANSITIONS = 'Transition animations',
  ARROWS = 'Animate arrows';

const option = (editor, name = TRANSITIONS) => editor.page.getByRole('menuitemcheckbox', { name, exact: true }),
  enter = async editor => editor.box('Store').dblclick(await editor.point('Store')),
  leave = editor => editor.page.locator('#levels .level-step').first().click();

// how the choice shows in the Preferences, after a click on it if asked, with the Menu closed at the end
async function preference(editor, name = TRANSITIONS, change = false) {
  await editor.menu('Preferences');
  if (change) await option(editor, name).click();
  const value = await option(editor, name).getAttribute('aria-checked');
  await editor.button('Menu').click();
  await expect(option(editor, name)).toBeHidden();
  return value;
}
const toggle = (editor, name) => preference(editor, name, true);

// all that the end of the way leaves: the level, the place of the screen, the focus, the marks, what is chosen and what a
// screen reader was told
const screen = async editor => ({
  ...(await editor.page.evaluate(() => {
    const e = document.activeElement;
    return {
      level: document.querySelector('#levels [aria-current]').dataset.level,
      // without what is only the rounding of the computer
      view: document.querySelector('#drawing').getAttribute('viewBox').split(' ').map(v => Math.round(v * 1e6) / 1e6),
      zoom: document.querySelector('#zoom-level').textContent,
      focus: e.dataset.id || e.dataset.level || e.id || e.tagName,
      rings: document.querySelectorAll('#overlay > *').length,
      panel: document.querySelector('#panel').hidden,
      said: [...document.querySelectorAll('[aria-live], [role=status], [role=alert]')].map(l => l.textContent),
    };
  })),
  marks: await marked(editor),
});

const levelNow = editor => editor.page.locator('#levels [aria-current]').getAttribute('data-level');

// The frames move only by the hand of the test. With the animation, the level is still the one left until they do
async function zooms(editor, frames, go, to, message = '') {
  const from = await levelNow(editor);
  await go(editor);
  await expect.poll(() => frames.pending(), message).toBeGreaterThan(0);
  expect(await levelNow(editor), message).toBe(from);
  await frames.finish();
  expect(await levelNow(editor), message).toBe(to);
  return screen(editor);
}

// without it, the other level is there with no frame, and in the frames that something else asked for the screen stays
async function jumps(editor, frames, go, to, message = '') {
  await go(editor);
  await expect.poll(() => levelNow(editor), message).toBe(to);
  const there = await screen(editor);
  const seen = (await frames.run()).map(f => f.view.join());
  expect([...new Set(seen)], message).toHaveLength(1);
  expect(await screen(editor), message).toEqual(there);
  return there;
}

const search = title => async editor => {
  await editor.page.keyboard.press('Control+k');
  await expect(editor.page.locator('#search-input')).toBeFocused();
  await editor.page.keyboard.type(title);
  await editor.page.keyboard.press('Enter');
};

// one after the other, each one from where the last one ended: what is done, the level it goes to and whether there is a
// zoom to it. Between two levels where neither holds the other there is none
const WAYS = [
  ['a double click', enter, 's'],
  [
    'Open in the properties',
    async editor => {
      // on its title: in C4 the rest of its middle opens it
      const b = await editor.box('API').boundingBox();
      await editor.box('API').click({ position: { x: b.width / 2, y: b.height * 0.3 } });
      await editor.panel.locator('[data-action=open]').click();
    },
    's.api',
  ],
  ['Esc', editor => editor.page.keyboard.press('Escape'), 's'],
  ['the button that goes up', editor => editor.page.locator('#up-level').click(), ''],
  [
    'Enter on a box',
    async editor => {
      // to it with Tab, as a person
      const at = () => editor.page.evaluate(() => document.activeElement.dataset.id);
      for (let i = 0; i < 40 && (await at()) !== 's'; i++) await editor.page.keyboard.press('Tab');
      await editor.page.keyboard.press('Enter');
    },
    's',
  ],
  ['the trail', leave, ''],
  [
    'the menu of the right button',
    async editor => {
      await editor.box('Store').click({ button: 'right', ...(await editor.point('Store')) });
      await editor.page.locator('#context').getByRole('menuitem', { name: 'Open', exact: true }).click();
    },
    's',
  ],
  ['the logo', editor => editor.page.locator('#logo').click(), ''],
  ['the search', search('Keeper'), 'o'],
  ['the search, to a level beside', search('Rows'), 's.api', false],
  ['Back, to a level beside', editor => editor.page.goBack(), 'o', false],
  ['Back', editor => editor.page.goBack(), ''],
  ['Forward', editor => editor.page.goForward(), 'o'],
  ['Back again', editor => editor.page.goBack(), ''],
  ['the address', editor => editor.page.evaluate(() => (location.hash = '#n-s')), 's'],
];

for (const style of ['sketch', 'c4', 'c4-classic'])
  test(`off, every way to another level ends at once, where the zoom ends, in ${style}`, { tag: '@browsers' }, async ({
    editor,
    browserName,
  }) => {
    // after the zoom, and only there, Firefox shows no ring on the box that Enter arrives at, once the mouse was used
    const compared = (name, end) => (browserName === 'firefox' && name === 'Enter on a box' ? { ...end, rings: undefined } : end);
    await editor.open(TEXT, { style });
    await editor.hideCode();
    const frames = await handFrames(editor.page),
      ends = {};
    expect(await preference(editor)).toBe('true');
    for (const [name, go, to, zoom = true] of WAYS)
      if (zoom) ends[name] = await zooms(editor, frames, go, to, name);
      else {
        await go(editor);
        await expect.poll(() => levelNow(editor), name).toBe(to);
        await frames.finish();
        ends[name] = await screen(editor);
      }
    await zooms(editor, frames, leave, '');
    // as it was at the start
    await editor.page.mouse.move(0, 0);
    expect(await toggle(editor)).toBe('false');
    for (const [name, go, to] of WAYS) {
      const end = await jumps(editor, frames, go, to, name);
      expect(compared(name, end), name).toEqual(compared(name, ends[name]));
      if (name === 'Enter on a box') expect(end.rings, name).toBe(1);
    }
    await jumps(editor, frames, leave, '');
    expect(await toggle(editor)).toBe('true');
    await zooms(editor, frames, enter, 's', 'on again');
  });

test('a box that leaves the level takes the screen along at once, and undo and redo bring both', { tag: '@browsers' }, async ({ editor }) => {
  const { page } = editor;
  await editor.open(TEXT);
  await editor.hideCode();
  await editor.enter('Store');
  const frames = await handFrames(page),
    throwOut = async () => {
      const b = await editor.box('Loose').boundingBox(),
        frame = await editor.frame(),
        x = b.x + b.width / 2;
      await page.mouse.move(x, b.y + b.height * 0.3);
      await page.mouse.down();
      await page.mouse.move(x, frame.y - b.height * 1.1, { steps: 6 });
      await page.mouse.up();
    },
    // smaller and lower, so that there is room for the drop above the frame
    lower = async () => {
      const at = await editor.box('Loose').boundingBox(),
        fitted = await editor.drawing.getAttribute('viewBox');
      await page.mouse.move(at.x + at.width / 2, at.y + at.height / 2);
      await page.mouse.wheel(0, 300);
      await expect.poll(() => editor.drawing.getAttribute('viewBox')).not.toBe(fitted);
      const b = await editor.box('Loose').boundingBox();
      await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
      await page.mouse.down({ button: 'middle' });
      await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2 + 150, { steps: 4 });
      await page.mouse.up({ button: 'middle' });
    };
  await lower();
  const before = await screen(editor),
    end = await zooms(editor, frames, throwOut, '');
  expect(end.marks).toEqual(['Loose']);
  const text = await editor.text();
  await page.keyboard.press('Control+z');
  expect(await screen(editor)).toMatchObject({ level: 's', view: before.view, marks: before.marks });
  await toggle(editor);
  expect(await jumps(editor, frames, throwOut, '')).toEqual(end);
  expect(await editor.text()).toBe(text);
  await page.keyboard.press('Control+z');
  expect(await screen(editor)).toMatchObject({ level: 's', view: before.view, marks: before.marks });
  await page.keyboard.press('Control+Shift+z');
  expect(await screen(editor)).toMatchObject({ level: '', view: end.view, marks: ['Loose'] });
});

// the views that the browser paints, without the ones that repeat
const painted = async (page, act) => {
  await page.evaluate(() => {
    const seen = (window.seen_ = []),
      { port1, port2 } = new MessageChannel(),
      frame = () => window.seen_ === seen && requestAnimationFrame(() => port2.postMessage(0));
    port1.onmessage = () => {
      const view = document.querySelector('#drawing').getAttribute('viewBox').split(' ').map(v => Math.round(v * 1e6) / 1e6).join(' ');
      if (seen.at(-1) !== view) seen.push(view);
      seen.frames = (seen.frames || 0) + 1;
      frame();
    };
    frame();
  });
  const frames = n => page.waitForFunction(n => window.seen_.frames >= n, n);
  await frames(2);
  await act();
  await frames((await page.evaluate(() => window.seen_.frames)) + 8);
  return page.evaluate(() => {
    const seen = [...window.seen_];
    window.seen_ = null;
    return seen;
  });
};

// one element to check beside the system, one in it, and one in a container of it
const CLOUDS = `title "Shop"
jobs = service "Jobs" "Runs the jobs" "GKE"
backend = system "A backend with a name so long that the path takes another line" {
  db = database "Ledger" "" "Oracle"
  api = service "API" {
    cache = database "Cache" "" "Oracle"
  }
}
`;

for (const [width, height] of [
  [1440, 900],
  [390, 800],
])
  for (const [what, still] of [
    ['off', editor => toggle(editor)],
    ['less motion in the system', editor => editor.page.emulateMedia({ reducedMotion: 'reduce' })],
  ])
    test(`${what}, a line of Change cloud shows its element at once, with no other view on the way, at ${width}`, { tag: '@browsers' }, async ({
      editor,
    }) => {
      const { page } = editor,
        line = id => page.locator(`#change-cloud-list [data-go="${id}"]`),
        go = async id => {
          const seen = await painted(page, () => line(id).click());
          return { seen, end: await screen(editor) };
        };
      await page.setViewportSize({ width, height });
      await page.emulateMedia({ reducedMotion: 'no-preference' });
      await editor.open(CLOUDS);
      if (width > 860) await editor.showCode();
      await page.locator('#menu-button').click();
      await page.locator('#menu-cloud').click();
      await page.locator('#change-cloud-menu [data-change-cloud=aws]').click();
      const ids = ['backend.db', 'backend.api.cache', 'jobs'],
        levels = ['backend', 'backend.api', ''],
        ends = [];
      // from the same place both times
      await line('jobs').click();
      for (const [i, id] of ids.entries()) {
        await line(id).click();
        await expect.poll(() => levelNow(editor)).toBe(levels[i]);
        await editor.page.waitForFunction(() => {
          const now = document.querySelector('#drawing').getAttribute('viewBox'),
            same = window.last_ === now ? (window.same_ || 0) + 1 : 0;
          [window.last_, window.same_] = [now, same];
          return same > 20;
        });
        ends.push(await screen(editor));
      }
      await still(editor);
      let before = ends.at(-1).view.join(' ');
      for (const [i, id] of ids.entries()) {
        const { seen, end } = await go(id);
        expect(end, id).toEqual(ends[i]);
        expect(seen, id).toEqual([before, end.view.join(' ')]);
        before = end.view.join(' ');
      }
    });

test.describe('with the finger', () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 800 } });

  test('off, the element that comes under the tap that opened a level does not get the focus, and a tap still gives it', { tag: '@browsers' }, async ({
    editor,
  }) => {
    const { page } = editor;
    await editor.open(TEXT);
    await editor.hideCode();
    // where the invitation to open is, a tap opens, and something of the level inside comes under it
    const open = async () => {
        const b = await editor.box('Store').locator('.opener').boundingBox();
        await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2);
        await expect.poll(() => levelNow(editor)).toBe('s');
        const under = await page.evaluate(([x, y]) => document.elementFromPoint(x, y).closest('.n')?.dataset.id, [b.x + b.width / 2, b.y + b.height / 2]);
        return { under, focus: (await screen(editor)).focus };
      },
      frames = await handFrames(page);
    await editor.box('Store').locator('.opener').waitFor();
    const b = await editor.box('Store').locator('.opener').boundingBox();
    await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2);
    await expect.poll(() => frames.pending()).toBeGreaterThan(0);
    await frames.finish();
    expect((await screen(editor)).focus).toBe('BODY');
    await zooms(editor, frames, leave, '');
    await toggle(editor);
    const { under, focus } = await open();
    expect(under, 'an element is under the finger').toBeTruthy();
    expect(focus).toBe('BODY');
    await frames.finish();
    const loose = await editor.box('Loose').boundingBox();
    await page.touchscreen.tap(loose.x + loose.width / 2, loose.y + loose.height * 0.4);
    await expect.poll(async () => (await screen(editor)).focus).toBe('s.loose');
  });
});

test('the other movements of the screen keep their animation', async ({ editor }) => {
  await editor.open(TEXT);
  const frames = await handFrames(editor.page);
  await toggle(editor);
  await editor.page.locator('#canvas').hover();
  await editor.page.mouse.wheel(0, -200);
  await editor.page.keyboard.press('Shift+Digit1');
  expect(new Set((await frames.run()).map(f => f.view.join())).size).toBeGreaterThan(2);
});

test('the system asking for less motion wins, and until a choice the option follows it, as Animate arrows', async ({ editor }) => {
  const { page } = editor;
  await editor.open(TEXT);
  const frames = await handFrames(page),
    both = async () => [await preference(editor), await preference(editor, ARROWS)];
  expect(await both()).toEqual(['true', 'true']);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  expect(await both()).toEqual(['false', 'false']);
  await jumps(editor, frames, enter, 's');
  await jumps(editor, frames, leave, '');
  // chosen by the person, with the motion reduced
  expect(await toggle(editor)).toBe('true');
  await jumps(editor, frames, enter, 's');
  await jumps(editor, frames, leave, '');
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  expect(await preference(editor)).toBe('true');
  await zooms(editor, frames, enter, 's');
  await zooms(editor, frames, leave, '');
});

for (const [stage, ms] of [
  ['first', 100],
  ['second', 500],
])
  for (const [what, act] of [
    ['the system asking for less motion', editor => editor.page.emulateMedia({ reducedMotion: 'reduce' })],
    ['turning it off', editor => editor.page.evaluate(() => document.querySelector('#menu-transitions').click())],
  ])
    test(`${what} in the ${stage} stage arrives at once, where the zoom ends`, async ({ editor }) => {
      const { page } = editor;
      await editor.open(TEXT);
      const frames = await handFrames(page),
        end = await zooms(editor, frames, enter, 's');
      await zooms(editor, frames, leave, '');
      await enter(editor);
      await expect.poll(() => frames.pending()).toBeGreaterThan(0);
      await frames.run(ms);
      expect((await screen(editor)).view).not.toEqual(end.view);
      await act(editor);
      await expect.poll(() => screen(editor)).toEqual(end);
      await frames.finish();
      expect(await screen(editor)).toEqual(end);
      await jumps(editor, frames, leave, '');
    });

test('Animate arrows and Transition animations do not change each other', async ({ editor }) => {
  await editor.open(TEXT);
  const frames = await handFrames(editor.page),
    pulses = async () => {
      await editor.box('Buyer').hover();
      await editor.waitFocus();
      const n = await editor.drawing.locator('.pulse').count();
      await editor.page.mouse.move(0, 0);
      return n > 0;
    };
  await toggle(editor);
  expect(await preference(editor, ARROWS)).toBe('true');
  expect(await pulses()).toBe(true);
  await toggle(editor, ARROWS);
  expect(await preference(editor)).toBe('false');
  await toggle(editor);
  expect(await preference(editor, ARROWS)).toBe('false');
  expect(await pulses()).toBe(false);
  await zooms(editor, frames, enter, 's');
});

test('with the keyboard: the option says on or off, and the Menu stays open', async ({ editor }) => {
  const { keyboard } = editor.page;
  await editor.open(TEXT);
  await handFrames(editor.page);
  await editor.button('Menu').focus();
  for (const key of ['ArrowUp', 'ArrowUp', 'ArrowUp', 'ArrowUp', 'ArrowRight', 'ArrowDown', 'ArrowDown']) await keyboard.press(key);
  await expect(option(editor)).toBeFocused();
  await expect(option(editor)).toBeChecked();
  await keyboard.press('Enter');
  await expect(option(editor)).not.toBeChecked();
  await keyboard.press('Space');
  await expect(option(editor)).toBeChecked();
  await expect(option(editor)).toBeFocused();
});

for (const [language, name] of [
  ['en', TRANSITIONS],
  ['pt', 'Animações de transição'],
])
  for (const width of [320, 390, 1280])
    test(`the option shows whole in ${language}, at ${width}`, async ({ editor }) => {
      const { page } = editor;
      await page.setViewportSize({ width, height: 800 });
      await editor.open();
      await editor.menu('Preferences');
      await page.locator(`[data-language=${language}]`).click();
      await expect(option(editor, name)).toBeVisible();
      const [cut, left, right] = await option(editor, name).evaluate(b => {
        const { left, right } = b.getBoundingClientRect();
        return [[b, b.firstElementChild].some(e => e.scrollWidth > e.clientWidth && e.clientWidth), left, right];
      });
      expect(cut).toBe(false);
      expect(left).toBeGreaterThanOrEqual(0);
      expect(right).toBeLessThanOrEqual(width);
    });
