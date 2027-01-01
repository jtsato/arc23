// The tool's own cursors, over the drawing only.
import { test, expect } from '../../helpers.js';

const MODEL = 'a = system "A" {\n  b = web "B"\n}\nc = system "C"\na -> c "uses"\n';

const svg = body => `<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 32 32">${body}</svg>`;
const hand = (fingers, palm) =>
  svg(
    `<path d="${fingers}" fill="none" stroke="#111114" stroke-width="5.8" stroke-linecap="round"/>` +
      `<path d="${palm}" fill="#111114" stroke="#111114" stroke-width="3.8" stroke-linejoin="round"/>` +
      `<path d="${fingers}" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round"/>` +
      `<path d="${palm}" fill="#fff" stroke="#fff" stroke-width="1" stroke-linejoin="round"/>`,
  );
const POINT = 'M7 6l17.5 7-7 3.2L14.2 23.5z',
  LENS = '<circle cx="14" cy="14" r="7.5"/><path d="M19.8 19.8L25.5 25.5"/>';

// each cursor: its drawing, its hotspot and the one of the system that stands for it
const CURSORS = {
  grab: [
    hand(
      'M10.6 9.2L12.6 17M15.2 6.9L15.7 17M19.9 7.7L19 17M24 11.4L21.7 18M6.4 16.4L12 21',
      'M12 16.5h10.7c.2 3.7-1 6.7-3.5 8.3-2 1.2-4.6 1-6.2-.3L10.5 20.5z',
    ),
    '16 17',
  ],
  grabbing: [
    hand(
      'M10.8 13.4L11.6 17M14.6 12.2L14.8 17M18.4 12.4L18.2 17M22 14.1L21.4 18M8.3 18.4L12 20.5',
      'M11.5 16.5h10.9c.2 3.7-1.2 6.7-3.5 8.3-2 1.2-4.6 1-6.2-.3L9.8 20z',
    ),
    '16 17',
  ],
  default: [
    svg(
      `<path d="${POINT}" fill="#111114" stroke="#fff" stroke-width="4" stroke-linejoin="round"/>` +
        `<path d="${POINT}" fill="#111114" stroke="#111114" stroke-width="1.2" stroke-linejoin="round"/>`,
    ),
    '6 5',
  ],
  'zoom-in': [
    svg(
      `<g stroke="#fff" stroke-width="5.2" stroke-linecap="round" fill="#fff">${LENS}</g>` +
        `<g stroke="#111114" stroke-width="2.4" stroke-linecap="round" fill="none">${LENS}</g>` +
        '<path d="M14 10.8v6.4M10.8 14h6.4" stroke="#111114" stroke-width="2" stroke-linecap="round"/>',
    ),
    '14 14',
  ],
};

// the cursor at a point of the screen: the name of a system one, or what an own one is made of
async function cursorAt(page, [x, y]) {
  await page.mouse.move(x, y);
  const value = await page.evaluate(([x, y]) => getComputedStyle(document.elementFromPoint(x, y)).cursor, [x, y]),
    own = value.match(/^url\("data:image\/svg\+xml,(.*)"\) (\d+ \d+), ([\w-]+)$/);
  return own ? { drawing: decodeURIComponent(own[1]), hotspot: own[2], fallback: own[3] } : value;
}
const own = name => ({ drawing: CURSORS[name][0], hotspot: CURSORS[name][1], fallback: name });

const at = async (locator, x = 0.5, y = 0.5) => {
  const b = await locator.boundingBox();
  return [b.x + b.width * x, b.y + b.height * y];
};
// a point of the drawing with nothing under it
const empty = async editor => {
  const b = await editor.drawing.boundingBox();
  return [b.x + b.width - 40, b.y + b.height * 0.3];
};

test('the hand, open and closed, and the magnifier on a box that opens', async ({ editor }) => {
  await editor.open(MODEL);
  await editor.useHand();
  const { page } = editor,
    nothing = await empty(editor);
  expect(await cursorAt(page, nothing)).toEqual(own('grab'));
  expect(await cursorAt(page, await at(editor.box('A'), 0.2))).toEqual(own('zoom-in'));
  expect(await cursorAt(page, await at(editor.box('C'), 0.2))).toEqual(own('grab'));
  await page.mouse.move(...nothing);
  await page.mouse.down();
  expect(await cursorAt(page, [nothing[0] - 60, nothing[1] + 30])).toEqual(own('grabbing'));
  await page.mouse.up();
  // the other buttons of the mouse close the hand too, with any tool
  await editor.button('Connect').click();
  await page.mouse.move(...nothing);
  await page.mouse.down({ button: 'right' });
  expect(await cursorAt(page, [nothing[0] - 60, nothing[1] + 30])).toEqual(own('grabbing'));
  await page.mouse.up({ button: 'right' });
});

test('with Select, the arrow, and the pointer of the system over boxes', async ({ editor }) => {
  await editor.open(MODEL);
  await editor.useSelect();
  const { page } = editor;
  expect(await cursorAt(page, await empty(editor))).toEqual(own('default'));
  expect(await cursorAt(page, await at(editor.box('C'), 0.2))).toBe('pointer');
  expect(await cursorAt(page, await at(editor.drawing.locator('.opener').first()))).toEqual(own('zoom-in'));
  // the ends of a selected arrow are held with the hand
  await editor.selectArrow('a', 'c');
  expect(await cursorAt(page, await at(editor.drawing.locator('.handle').first()))).toEqual(own('grab'));
});

test('with Select, the hand closes when the drag of a box starts, and not on the press', async ({ editor }) => {
  await editor.open(MODEL);
  await editor.useSelect();
  const { page } = editor,
    [x, y] = await at(editor.box('C'), 0.2);
  expect(await cursorAt(page, [x, y])).toBe('pointer');
  await page.mouse.down();
  expect(await cursorAt(page, [x, y])).toBe('pointer');
  // over the box, and over the background when the box is left behind
  expect(await cursorAt(page, [x + 40, y + 30])).toEqual(own('grabbing'));
  expect(await editor.drawing.evaluate(d => getComputedStyle(d).cursor)).toMatch(/grabbing$/);
  await page.keyboard.press('Escape');
  expect(await cursorAt(page, [x, y])).toBe('pointer');
  await page.mouse.up();
});

test('Connect, the buttons and what is outside the drawing keep the cursors of the system', async ({ editor }) => {
  await editor.open(MODEL);
  const { page } = editor;
  for (const tool of ['Hand', 'Select', 'Connect']) {
    if ((await editor.button(tool).getAttribute('aria-pressed')) !== 'true') await editor.button(tool).click();
    expect(await cursorAt(page, await at(editor.button('Zoom in')))).toBe('pointer');
    const outside = await page.evaluate(() =>
      [...document.querySelectorAll('body *')]
        .filter(e => !e.closest('#drawing') && getComputedStyle(e).cursor.startsWith('url('))
        .map(e => e.outerHTML),
    );
    expect(outside, tool).toEqual([]);
  }
  expect(await cursorAt(page, await at(editor.box('C'), 0.2))).toBe('crosshair');
  expect(await cursorAt(page, await empty(editor))).toBe('default');
});

test('the drawings of the cursors load, at 32 by 32', async ({ editor }) => {
  await editor.open(MODEL);
  const sizes = await editor.drawing.evaluate(drawing =>
    Promise.all(
      ['hand', 'grabbing', 'arrow', 'zoom'].map(async name => {
        const image = new Image();
        image.src = getComputedStyle(drawing).getPropertyValue('--cursor-' + name).match(/url\("(.*)"\)/)[1];
        await image.decode();
        return [image.naturalWidth, image.naturalHeight];
      }),
    ),
  );
  expect(sizes).toEqual(Array(4).fill([32, 32]));
});
