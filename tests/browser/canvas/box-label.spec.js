// The label with the texts of a box, in a level whose zoom makes them too small to read.
import { test, expect } from '../../helpers.js';

const TITLES = Array.from({ length: 40 }, (_, i) => `Service ${i + 1}`),
  // forty boxes, each with the three texts, in columns joined by arrows
  FORTY = `title "Forty boxes"

shop = system "Shop" {
${TITLES.map((t, i) => `  s${i + 1} = service "${t}" "Takes care of part ${i + 1} of the orders of the shop, from the first to the last" "Technology ${i + 1}"`).join('\n')}
${TITLES.slice(8)
  .map((_, i) => `  s${i + 1} -> s${i + 9} "sends"`)
  .join('\n')}
}
`,
  VIEWPORT = { width: 1280, height: 800 };

const label = editor => editor.page.locator('#box-label');

const openForty = async (editor, style = 'sketch', text = FORTY) => {
  await editor.open(text, { style });
  await editor.enter('Shop');
  // the click that opened the level left the mouse on a box
  await editor.page.mouse.move(0, 0);
  expect(await percent(editor)).toBeLessThan(50);
};
const percent = async editor => parseInt(await editor.page.locator('#zoom-level').textContent());

// the boxes nearest to the four corners of the drawing, and to its middle
const spots = editor =>
  editor.drawing.locator('.n').evaluateAll(l => {
    const all = l.map(n => {
        const r = n.getBoundingClientRect();
        return { id: n.dataset.id, x: r.x + r.width / 2, y: r.y + r.height / 2 };
      }),
      xs = all.map(b => b.x),
      ys = all.map(b => b.y),
      [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)],
      nearest = (x, y) => all.toSorted((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y))[0].id;
    return [...new Set([nearest(x0, y0), nearest(x1, y0), nearest(x0, y1), nearest(x1, y1), nearest((x0 + x1) / 2, (y0 + y1) / 2)])];
  });
const boxOf = (editor, id) => editor.drawing.locator(`.n[data-id="${id}"]`);

// the whole label shows: inside the canvas, with no text cut, nothing over it, and away from its box
const isWhole = async (editor, id) => {
  const seen = await label(editor).evaluate(
    (e, id) => {
      const r = e.getBoundingClientRect(),
        c = document.querySelector('#canvas').getBoundingClientRect(),
        b = document.querySelector(`#drawing .n[data-id="${id}"]`).getBoundingClientRect(),
        texts = e.firstElementChild,
        points = [[r.x + 4, r.y + 4], [r.right - 4, r.y + 4], [r.x + 4, r.bottom - 4], [r.right - 4, r.bottom - 4]];
      return {
        inCanvas: r.x >= c.x && r.y >= c.y && r.right <= c.right && r.bottom <= c.bottom,
        inWindow: r.x >= 0 && r.y >= 0 && r.right <= innerWidth && r.bottom <= innerHeight,
        whole: texts.scrollHeight <= texts.clientHeight && texts.scrollWidth <= texts.clientWidth,
        onTop: points.every(p => e.contains(document.elementFromPoint(...p))),
        apart: r.x >= b.right || r.right <= b.x || r.y >= b.bottom || r.bottom <= b.y,
      };
    },
    id,
  );
  expect(seen, id).toEqual({ inCanvas: true, inWindow: true, whole: true, onTop: true, apart: true });
};
const textsOf = id => {
  const n = id.split('.s').pop();
  return [`Service ${n}`, `Technology ${n}`, `Takes care of part ${n} of the orders of the shop, from the first to the last`];
};

for (const style of ['sketch', 'c4', 'c4-classic'])
  for (const theme of ['light', 'dark'])
    test(`forty boxes, in ${style} and ${theme}: whole in the middle and at the corners, with the mouse and the keyboard`, { tag: '@browsers' }, async ({
      editor,
    }) => {
      await editor.page.setViewportSize(VIEWPORT);
      await openForty(editor, style);
      if (theme === 'dark') await editor.page.locator('#theme').click();
      const ids = await spots(editor);
      expect(ids.length).toBe(5);
      const parts = label(editor).locator('b, small, span');
      for (const id of ids) {
        await boxOf(editor, id).hover();
        await editor.waitFocus();
        await expect(parts).toHaveText(textsOf(id));
        await isWhole(editor, id);
        await editor.page.mouse.move(0, 0);
        await expect(label(editor)).toBeHidden();
      }
      // the focus of the keyboard: Tab before makes it so in every browser
      await editor.page.keyboard.press('Tab');
      for (const id of ids) {
        await boxOf(editor, id).focus();
        await editor.waitFocus();
        await expect(parts).toHaveText(textsOf(id));
        await isWhole(editor, id);
      }
      // a size to read, whatever the zoom, and a contrast of the text at least of 4.5
      const { size, contrast } = await label(editor).evaluate(e => {
        const channel = v => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4),
          light = c => {
            const [r, g, b] = c.match(/[\d.]+/g).map(Number);
            return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
          },
          { color, backgroundColor } = getComputedStyle(e),
          [a, b] = [light(color), light(backgroundColor)].sort((x, y) => y - x);
        return { size: Math.min(...[...e.querySelectorAll('b, small, span')].map(q => parseFloat(getComputedStyle(q).fontSize))), contrast: (a + 0.05) / (b + 0.05) };
      });
      expect(size).toBeGreaterThanOrEqual(13);
      expect(contrast).toBeGreaterThan(4.5);
    });

test('the level still opens fitted, and the focus still fades the rest and runs the pulses', async ({ editor }) => {
  await openForty(editor);
  const view = await editor.drawing.getAttribute('viewBox');
  await editor.page.keyboard.press('Shift+1');
  await expect(editor.drawing).toHaveAttribute('viewBox', view);
  await editor.page.emulateMedia({ reducedMotion: 'no-preference' });
  await editor.focusOn('Service 12');
  await expect(label(editor)).toBeVisible();
  await expect(boxOf(editor, 'shop.s12')).not.toHaveClass(/faded/);
  await expect(editor.drawing.locator('.comet').first()).toBeAttached();
  await expect(boxOf(editor, 'shop.s40')).toHaveClass(/faded/);
});

test('the pointer can go over the label, which leaves with it', { tag: '@browsers' }, async ({ editor }) => {
  await openForty(editor);
  await editor.focusOn('Service 12');
  const b = await boxOf(editor, 'shop.s12').boundingBox(),
    l = await label(editor).boundingBox(),
    x = Math.max(l.x + 2, Math.min(b.x + b.width / 2, l.x + l.width - 2)),
    y = Math.max(l.y + 2, Math.min(b.y + b.height / 2, l.y + l.height - 2));
  // all the way, over the gap between them and over other boxes
  await editor.page.mouse.move(x, y, { steps: 25 });
  await editor.page.mouse.move(l.x + l.width / 2, l.y + l.height / 2, { steps: 10 });
  await editor.waitFocus();
  await expect(label(editor)).toContainText('Service 12');
  // a click on it does nothing
  await editor.page.mouse.down();
  await editor.page.mouse.up();
  await expect(label(editor)).toBeVisible();
  await expect(editor.panel).toBeHidden();
  await editor.page.mouse.move(0, 0);
  await expect(label(editor)).toBeHidden();
  await expect(editor.drawing.locator('.faded')).toHaveCount(0);
});

// the boxes start at a fraction of a pixel, which changes with the height, and the label at a whole one
for (const height of [810, 820, 830])
  test(`the pointer that goes slowly to a label over its box does not lose it on the way, at ${height} px`, { tag: '@browsers' }, async ({ editor }) => {
    await editor.page.setViewportSize({ ...VIEWPORT, height });
    await openForty(editor);
    let over = 0;
    // the last row
    for (const n of [8, 16, 24, 32, 40]) {
      await editor.page.mouse.move(0, 0);
      const box = boxOf(editor, `shop.s${n}`);
      await box.hover();
      await editor.waitFocus();
      await expect(label(editor)).toContainText(`Service ${n}`);
      const b = await box.boundingBox(),
        l = await label(editor).boundingBox();
      if (l.y + l.height > b.y) continue;
      over++;
      const x = b.x + b.width / 2;
      // a mouse gives whole pixels
      for (let y = Math.round(b.y) + 4; y > l.y + l.height - 4; y--) await editor.page.mouse.move(Math.round(x), y);
      await editor.painted();
      await expect(label(editor), `the label of Service ${n}`).toContainText(`Service ${n}`);
      await expect(label(editor), `the label of Service ${n}`).toBeVisible();
    }
    expect(over, 'labels over their boxes').toBeGreaterThan(0);
  });

for (const [way, reach] of Object.entries({
  mouse: editor => boxOf(editor, 'shop.s12').hover(),
  keyboard: async editor => {
    await editor.page.keyboard.press('Tab');
    await boxOf(editor, 'shop.s12').focus();
  },
}))
  test(`Esc closes the label of the ${way} and does nothing else; the next one does what it always did`, { tag: '@browsers' }, async ({ editor }) => {
    await openForty(editor);
    await editor.useSelect();
    await editor.page.mouse.move(0, 0);
    await reach(editor);
    await editor.waitFocus();
    await expect(label(editor)).toBeVisible();
    // held down, it is still the same key
    await editor.page.keyboard.down('Escape');
    await editor.page.keyboard.down('Escape');
    await editor.page.keyboard.up('Escape');
    await expect(label(editor)).toBeHidden();
    expect(await editor.level()).toBe('Overview > Shop');
    await expect(editor.button('Select')).toHaveAttribute('aria-pressed', 'true');
    // the focus on the box stays, and the label does not come back to the same box
    await expect(boxOf(editor, 'shop.s40')).toHaveClass(/faded/);
    await editor.waitFocus();
    await expect(label(editor)).toBeHidden();
    await editor.page.keyboard.press('Escape');
    await expect.poll(() => editor.level()).toBe('Overview');
  });

// what makes the drawing again with the focus of the keyboard on a box, which stays
const REDRAWS = {
  'a resize of the window': editor => editor.page.setViewportSize({ width: 1240, height: 800 }),
  'an undo': editor => editor.page.keyboard.press('Control+z'),
};
for (const [what, redraw] of Object.entries(REDRAWS))
  test(`${what} leaves a label closed with Esc closed, and an open one open`, { tag: '@browsers' }, async ({ editor }) => {
    await editor.page.setViewportSize(VIEWPORT);
    await openForty(editor);
    // two steps to undo, far from the box
    for (const n of [1, 2]) {
      // what is written within 900 ms joins the step before
      await editor.page.waitForTimeout(1000);
      await editor.write(FORTY.replace('Forty boxes', `Forty boxes ${n}`));
    }
    await editor.page.keyboard.press('Escape');
    await editor.page.keyboard.press('Tab');
    const box = boxOf(editor, 'shop.s12'),
      again = async change => {
        await box.evaluate(e => (window.old_ = e));
        await change();
        await expect.poll(() => editor.page.evaluate(() => window.old_.isConnected)).toBe(false);
        await editor.painted();
        await expect(box).toBeFocused();
      };
    await box.focus();
    await editor.waitFocus();
    await expect(label(editor)).toBeVisible();
    await again(() => redraw(editor));
    await expect(label(editor)).toContainText('Service 12');
    await isWhole(editor, 'shop.s12');
    await editor.page.keyboard.press('Escape');
    await expect(label(editor)).toBeHidden();
    await again(() => (what === 'an undo' ? redraw(editor) : editor.page.setViewportSize(VIEWPORT)));
    await editor.waitFocus();
    await expect(label(editor)).toBeHidden();
    // on another box it shows, and the next Esc closes that one
    await boxOf(editor, 'shop.s13').focus();
    await editor.waitFocus();
    await expect(label(editor)).toContainText('Service 13');
    await editor.page.keyboard.press('Escape');
    await editor.page.keyboard.press('Escape');
    await expect.poll(() => editor.level()).toBe('Overview');
  });

// the mouse goes from the box to the middle of its label
const goOver = async (editor, id) => {
  await boxOf(editor, id).hover();
  await editor.waitFocus();
  const l = await label(editor).boundingBox();
  await editor.page.mouse.move(l.x + l.width / 2, l.y + l.height / 2, { steps: 25 });
  await expect(label(editor)).toBeVisible();
  return [l.x + l.width / 2, l.y + l.height / 2];
};
const viewOf = editor => editor.drawing.getAttribute('viewBox').then(v => v.split(' ').map(Number));
// whether the page let the browser do its part with the last wheel: Ctrl and the wheel would zoom the whole page
const watchWheel = editor =>
  editor.page.evaluate(() => addEventListener('wheel', e => e.isTrusted && (window.free_ = !e.defaultPrevented), { passive: true }));

for (const key of [null, 'Control'])
  test(`the wheel ${key ? 'with Ctrl ' : ''}over the label zooms the drawing as over the drawing`, async ({ editor }) => {
    await openForty(editor);
    await watchWheel(editor);
    const start = await viewOf(editor),
      at = await goOver(editor, 'shop.s12'),
      turn = async () => {
        if (key) await editor.page.keyboard.down(key);
        await editor.page.mouse.wheel(0, -50);
        if (key) await editor.page.keyboard.up(key);
        await expect.poll(async () => (await viewOf(editor))[2]).toBeLessThan(start[2]);
        return viewOf(editor);
      };
    const over = await turn();
    expect(await editor.page.evaluate(() => window.free_)).toBe(false);
    await expect(label(editor)).toBeHidden();
    // the same turn at the same point, with no label
    await editor.page.mouse.move(0, 0);
    await editor.page.keyboard.press('Shift+1');
    await expect.poll(async () => (await viewOf(editor))[2]).toBeCloseTo(start[2], 3);
    await editor.page.mouse.move(...at);
    (await turn()).forEach((v, i) => expect(v).toBeCloseTo(over[i], 1));
  });

test('the wheel only scrolls a long text in the label, also at its end, and with Ctrl zooms the drawing', async ({ editor }) => {
  const long = 'A very long sentence that never seems to end. '.repeat(60).trim();
  await openForty(editor, 'sketch', FORTY.replace(/s12 = .*/, `s12 = service "Service 12" "${long}"`));
  await watchWheel(editor);
  const start = await viewOf(editor),
    text = label(editor).locator('div'),
    top = () => text.evaluate(e => e.scrollTop),
    // the wheel was heard, and what it asks for is done
    turn = async by => {
      await editor.page.evaluate(() => (window.free_ = undefined));
      await editor.page.mouse.wheel(0, by);
      await expect.poll(() => editor.page.evaluate(() => typeof window.free_)).toBe('boolean');
      await editor.painted();
    };
  await goOver(editor, 'shop.s12');
  // at the start, against it
  await turn(-60);
  await expect(label(editor)).toBeVisible();
  await turn(60);
  await expect.poll(top).toBeGreaterThan(0);
  await text.evaluate(e => (e.scrollTop = e.scrollHeight));
  await turn(60);
  await expect(label(editor)).toBeVisible();
  expect(await viewOf(editor)).toEqual(start);
  await editor.page.keyboard.down('Control');
  await turn(60);
  await editor.page.keyboard.up('Control');
  await expect.poll(async () => (await viewOf(editor))[2]).toBeGreaterThan(start[2]);
  expect(await editor.page.evaluate(() => window.free_)).toBe(false);
});

test('from 50% of zoom there is no label, and a change of zoom takes it away', async ({ editor }) => {
  await openForty(editor);
  await editor.focusOn('Service 12');
  await expect(label(editor)).toBeVisible();
  const b = await boxOf(editor, 'shop.s12').boundingBox(),
    at = [b.x + b.width / 2, b.y + b.height / 2];
  await editor.page.mouse.wheel(0, -60);
  await expect(label(editor)).toBeHidden();
  while ((await percent(editor)) < 50) await editor.page.keyboard.press('Control++');
  await editor.focusOn('Service 12');
  await expect(boxOf(editor, 'shop.s40')).toHaveClass(/faded/);
  await expect(label(editor)).toBeHidden();
  await editor.page.mouse.move(at[0], at[1]);
  while ((await percent(editor)) >= 50) await editor.page.keyboard.press('Control+-');
  await editor.page.mouse.move(0, 0);
  await editor.focusOn('Service 12');
  await expect(label(editor)).toBeVisible();
});

test('nothing shows with a selection, with a connection begun, during a drag or with a list open', async ({ editor }) => {
  await openForty(editor);
  await editor.select('Service 5');
  await editor.focusOn('Service 12');
  await expect(label(editor)).toBeHidden();
  await editor.page.keyboard.press('Escape');
  await editor.page.mouse.move(0, 0);
  await editor.focusOn('Service 12');
  await expect(label(editor)).toBeVisible();
  // a press closes it, and a drag does not bring it back
  await editor.page.mouse.down();
  await expect(label(editor)).toBeHidden();
  const b = await boxOf(editor, 'shop.s12').boundingBox();
  await editor.page.mouse.move(b.x + b.width, b.y + b.height, { steps: 4 });
  await editor.waitFocus();
  await expect(label(editor)).toBeHidden();
  await editor.page.keyboard.press('Escape');
  await editor.page.mouse.up();
  await editor.page.mouse.move(0, 0);
  await editor.focusOn('Service 12');
  await expect(label(editor)).toBeVisible();
  // the search of the types takes the focus, and is over the drawing
  await editor.page.keyboard.press('a');
  await expect(editor.page.locator('#types')).toBeVisible();
  await expect(label(editor)).toBeHidden();
  await editor.page.mouse.move(0, 0);
  await editor.focusOn('Service 30');
  await expect(label(editor)).toBeHidden();
  await editor.page.keyboard.press('Escape');
  await editor.button('Connect').click();
  await boxOf(editor, 'shop.s12').click();
  await editor.focusOn('Service 13');
  await expect(label(editor)).toBeHidden();
});

test('the list of connected boxes and the change of level take the label away', async ({ editor }) => {
  await openForty(editor);
  await editor.page.keyboard.press('Tab');
  await boxOf(editor, 'shop.s12').focus();
  await editor.waitFocus();
  await expect(label(editor)).toBeVisible();
  await editor.page.keyboard.press('g');
  await expect(editor.page.locator('#linked')).toBeVisible();
  await expect(label(editor)).toBeHidden();
  await editor.page.keyboard.press('Escape');
  await editor.waitFocus();
  await expect(label(editor)).toContainText('Service 12');
  // into an empty level, whose box is the frame, larger than the label
  await editor.page.keyboard.press('Enter');
  await expect.poll(() => editor.level()).toBe('Overview > Shop > Service 12');
  await expect(label(editor)).toBeHidden();
  while ((await percent(editor)) >= 50) await editor.page.keyboard.press('Control+-');
  await editor.focusOn('Service 12');
  await expect(label(editor).locator('b, small, span')).toHaveText(textsOf('shop.s12'));
  await isWhole(editor, 'shop.s12');
});

test('with no technology or description it has only the title, and a very long text stays on the screen', async ({ editor }) => {
  const long = 'A very long sentence that never seems to end. '.repeat(60).trim();
  await openForty(
    editor,
    'c4',
    FORTY.replace(/s1 = .*/, 's1 = service "Alone & <b>bold</b>"').replace(/s2 = .*/, `s2 = service "Long" "${long}" "Tech"`),
  );
  const parts = label(editor).locator('b, small, span');
  await boxOf(editor, 'shop.s1').hover();
  await editor.waitFocus();
  await expect(parts).toHaveText(['Alone & <b>bold</b>']);
  await isWhole(editor, 'shop.s1');
  await boxOf(editor, 'shop.s2').hover();
  await editor.waitFocus();
  await expect(parts).toHaveText(['Long', 'Tech', long]);
  // taller than the canvas, it scrolls
  const { inside, scrolls } = await label(editor).evaluate(e => {
    const r = e.getBoundingClientRect(),
      c = document.querySelector('#canvas').getBoundingClientRect(),
      texts = e.firstElementChild;
    return { inside: r.x >= c.x && r.y >= c.y && r.right <= c.right && r.bottom <= c.bottom, scrolls: texts.scrollHeight > texts.clientHeight };
  });
  expect({ inside, scrolls }).toEqual({ inside: true, scrolls: true });
});

test('a long text opens at its start, also after another one was scrolled', async ({ editor }) => {
  const long = 'A very long sentence that never seems to end. '.repeat(60).trim();
  await openForty(editor, 'sketch', FORTY.replace(/(s[12] = service "[^"]*") "[^"]*"/g, `$1 "${long}"`));
  const texts = label(editor).locator('div').first(),
    scrolled = () => texts.evaluate(e => e.scrollTop);
  await editor.page.keyboard.press('Tab');
  await boxOf(editor, 'shop.s1').focus();
  await expect(label(editor)).toContainText('Service 1');
  await texts.evaluate(e => (e.scrollTop = 200));
  expect(await scrolled()).toBe(200);
  await boxOf(editor, 'shop.s2').focus();
  await expect(label(editor)).toContainText('Service 2');
  expect(await scrolled()).toBe(0);
});

test('a screen reader hears nothing of the label: the box already has its texts', async ({ editor }) => {
  await openForty(editor, 'c4');
  await editor.page.keyboard.press('Tab');
  await boxOf(editor, 'shop.s12').focus();
  await expect(boxOf(editor, 'shop.s12')).toHaveAccessibleName(/^Service 12, .*Technology 12/);
  const heard = () => editor.page.locator('#canvas').ariaSnapshot(),
    before = await heard();
  await editor.waitFocus();
  await expect(label(editor)).toBeVisible();
  expect(await heard()).toBe(before);
});

test('on a narrow screen and in high contrast the label is whole too', async ({ editor }) => {
  await editor.page.setViewportSize({ width: 412, height: 823 });
  await editor.page.emulateMedia({ forcedColors: 'active', reducedMotion: 'reduce' });
  await openForty(editor);
  await editor.hideCode();
  await editor.page.keyboard.press('Tab');
  for (const id of await spots(editor)) {
    await boxOf(editor, id).focus();
    await editor.waitFocus();
    await expect(label(editor)).toBeVisible();
    await isWhole(editor, id);
  }
  // with the colors of the system, the outline is what separates it from the drawing
  expect(await label(editor).evaluate(e => parseFloat(getComputedStyle(e).outlineWidth))).toBeGreaterThan(0);
});

const CUT = 'International Payment Processing Platform for the Stores of South America',
  // at 100% of zoom: one title cut, one in three lines and one in one
  THREE = `a = service "${CUT}" "Takes the payments of every store" "Java"\nb = service "Amazon Web Services Simple Email Service" "Sends"\nc = service "Payments" "Pays"\na -> b "Asks"\nb -> c "Pays"\n`,
  openThree = async (editor, style) => {
    await editor.open(THREE, { style });
    expect(await percent(editor)).toBeGreaterThanOrEqual(50);
    await editor.page.mouse.move(0, 0);
  };

for (const theme of ['light', 'dark'])
  test(`in Sketch, a title that is cut shows whole in the label at any zoom, with the mouse and the keyboard, in ${theme}`, { tag: '@browsers' }, async ({
    editor,
  }) => {
    await openThree(editor);
    await editor.page.emulateMedia({ colorScheme: theme });
    await editor.page.keyboard.press('Control+0');
    const parts = label(editor).locator('b, small, span'),
      texts = [CUT, 'Java', 'Takes the payments of every store'];
    await boxOf(editor, 'a').hover();
    await editor.waitFocus();
    await expect(parts).toHaveText(texts);
    await isWhole(editor, 'a');
    // the same rules: Esc closes it and does nothing else
    await editor.page.keyboard.press('Escape');
    await expect(label(editor)).toBeHidden();
    for (const id of ['b', 'c']) {
      await boxOf(editor, id).hover();
      await editor.waitFocus();
      await expect(label(editor), id).toBeHidden();
    }
    await editor.page.mouse.move(0, 0);
    await editor.page.keyboard.press('Tab');
    await boxOf(editor, 'a').focus();
    await editor.waitFocus();
    await expect(parts).toHaveText(texts);
    await expect(boxOf(editor, 'a')).toHaveAccessibleName(new RegExp(`^${CUT}(,|$)`));
    await boxOf(editor, 'b').focus();
    await editor.waitFocus();
    await expect(label(editor)).toBeHidden();
  });

const STACK = 'Java, Spring Boot, Kafka, PostgreSQL and Redis';
for (const theme of ['light', 'dark'])
  test(`in Sketch, a technology that is cut shows whole in the label at any zoom, also in its empty level, in ${theme}`, { tag: '@browsers' }, async ({
    editor,
  }) => {
    await editor.open(`a = service "Bank" "Keeps it" "${STACK}"\nb = service "Shop" "Sells" "Java"\na -> b "Asks"\n`);
    await editor.page.emulateMedia({ colorScheme: theme });
    await editor.page.keyboard.press('Control+0');
    const parts = label(editor).locator('b, small, span'),
      texts = ['Bank', STACK, 'Keeps it'];
    await expect(boxOf(editor, 'a').locator('text[font-size="14"] tspan').first()).toHaveText(/^Java, Spring Boot.*…$/);
    await expect(boxOf(editor, 'a')).toHaveAccessibleName(`Bank, ${STACK} Keeps it`);
    await boxOf(editor, 'a').hover();
    await editor.waitFocus();
    await expect(parts).toHaveText(texts);
    await isWhole(editor, 'a');
    await boxOf(editor, 'b').hover();
    await editor.waitFocus();
    await expect(label(editor)).toBeHidden();
    await editor.page.mouse.move(0, 0);
    await editor.page.keyboard.press('Tab');
    await boxOf(editor, 'a').focus();
    await editor.waitFocus();
    await expect(parts).toHaveText(texts);
    await editor.page.keyboard.press('Enter');
    await expect(editor.page.locator('#drawing .level-box')).toHaveCount(1);
    await editor.page.keyboard.press('Control+0');
    await editor.page.mouse.move(0, 0);
    await boxOf(editor, 'a').hover();
    await editor.waitFocus();
    await expect(parts).toHaveText(texts);
  });

test('in C4, a long title brings no label at a zoom that can be read', async ({ editor }) => {
  await openThree(editor, 'c4');
  await boxOf(editor, 'a').hover();
  await editor.waitFocus();
  await expect(label(editor)).toBeHidden();
});

test.describe('with the finger', () => {
  test.use({ hasTouch: true });
  test('the label never shows', async ({ editor }) => {
    await openForty(editor);
    const b = await boxOf(editor, 'shop.s12').boundingBox();
    await editor.page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2);
    await editor.waitFocus();
    await expect(label(editor)).toBeHidden();
  });
  test('a tap on a box with its title cut shows it whole in Properties, with no label', async ({ editor }) => {
    await openThree(editor);
    await editor.useSelect();
    const b = await boxOf(editor, 'a').boundingBox();
    await editor.page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2);
    await editor.waitFocus();
    await expect(editor.panel).toBeVisible();
    await expect(editor.panel.getByRole('textbox').first()).toHaveValue(CUT);
    await expect(label(editor)).toBeHidden();
  });
});
