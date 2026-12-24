// The diagram with the keyboard, and the focus, which always shows.
import { test, expect, model } from '../helpers.js';

// a in the middle, linked to the four around it. "far" is on the right too, with no link
const S = `a = service "Middle"
r = service "Right"
l = service "Left"
u = service "Up"
d = service "Down"
far = service "Far"
a -> r "Calls"
l -> a "Calls"
a -> u "Calls"
d -> a "Calls"
r -> far "Calls"
r right-of a
l left-of a
u above a
d below a
far right-of r
`;
const focused = e => e.page.evaluate(() => document.activeElement.getAttribute('aria-label')),
  ring = e => e.drawing.locator('.focus-ring'),
  press = async (e, ...keys) => {
    for (const k of keys) await e.page.keyboard.press(k);
  };
// Tab, from the last thing before the diagram
const enterDiagram = async e => {
  await e.page.getByRole('separator', { name: 'Code panel width' }).focus();
  await press(e, 'Tab');
};
// the ring is around the box, and whole inside the free area of the diagram
const showsRing = async (e, title) => {
  await expect(ring(e)).toHaveCount(1);
  await expect
    .poll(async () => {
      const [r, b, c, t] = await Promise.all(
        [ring(e), e.box(title), e.page.locator('#canvas'), e.page.locator('#toolbar')].map(l => l.boundingBox()),
      );
      return (
        r.x < b.x && r.x + r.width > b.x + b.width && r.x >= t.x + t.width - 1 && r.x + r.width <= c.x + c.width + 1 &&
        r.y < b.y && r.y + r.height > b.y + b.height && r.y >= c.y - 1 && r.y + r.height <= c.y + c.height + 1
      );
    })
    .toBe(true);
};

test('Tab goes through every box, and each one shows the focus', async ({ editor }) => {
  await editor.open(S);
  await enterDiagram(editor);
  const seen = [];
  for (let i = 0; i < 6; i++) {
    seen.push(await focused(editor));
    await showsRing(editor, seen.at(-1));
    await press(editor, 'Tab');
  }
  expect(seen.sort()).toEqual(['Down', 'Far', 'Left', 'Middle', 'Right', 'Up']);
  expect(await focused(editor)).toBeNull();
  await expect(ring(editor)).toHaveCount(0);
  await press(editor, 'Shift+Tab');
  await expect(ring(editor)).toHaveCount(1);
});

test('the arrow keys go to the closest box on that side', async ({ editor }) => {
  await editor.open(S);
  await enterDiagram(editor);
  await editor.box('Middle').focus();
  for (const [key, title, back] of [
    ['ArrowRight', 'Right', 'ArrowLeft'],
    ['ArrowLeft', 'Left', 'ArrowRight'],
    ['ArrowUp', 'Up', 'ArrowDown'],
    ['ArrowDown', 'Down', 'ArrowUp'],
  ]) {
    await press(editor, key);
    expect(await focused(editor)).toBe(title);
    await showsRing(editor, title);
    await press(editor, back);
    expect(await focused(editor)).toBe('Middle');
  }
  // nothing on that side: stays
  await press(editor, 'ArrowLeft', 'ArrowLeft');
  expect(await focused(editor)).toBe('Left');
  expect(await editor.text()).toBe(S);
});

test('the arrow keys reach boxes that are not linked, in line before diagonal', async ({ editor }) => {
  await editor.open('a = web "A"\nb = service "B"\nc = service "C"\nb right-of a\nc below b\n');
  await enterDiagram(editor);
  await editor.box('A').focus();
  await press(editor, 'ArrowRight');
  expect(await focused(editor)).toBe('B');
  await press(editor, 'ArrowDown');
  expect(await focused(editor)).toBe('C');
  // nothing in line to the left of C: the diagonal one
  await press(editor, 'ArrowLeft');
  expect(await focused(editor)).toBe('A');
  await showsRing(editor, 'A');
});

test('Enter opens the panel, and Esc goes back to the box', async ({ editor }) => {
  await editor.open(S);
  await enterDiagram(editor);
  await editor.box('Middle').focus();
  await press(editor, 'ArrowRight', 'Enter');
  await expect(editor.panel.getByLabel('Title')).toBeFocused();
  await expect(editor.panel.getByLabel('Title')).toHaveValue('Right');
  // in a field, the arrow keys are those of the text
  await press(editor, 'End', 'ArrowLeft', 'x');
  expect(await editor.lines(/^r = /)).toEqual(['r = service "Righxt"']);
  await press(editor, 'Escape');
  await expect(editor.panel).toBeHidden();
  expect(await focused(editor)).toBe('Righxt');
  await showsRing(editor, 'Righxt');
  await press(editor, 'ArrowLeft');
  expect(await focused(editor)).toBe('Middle');
});

test('the focus stays on the box when the drawing is made again', async ({ editor }) => {
  await editor.open(S);
  await enterDiagram(editor);
  await editor.box('Up').focus();
  await editor.page.setViewportSize({ width: 1200, height: 800 });
  await expect.poll(() => focused(editor)).toBe('Up');
  await showsRing(editor, 'Up');
});

test('the focus follows the levels: into the box, and back to it', async ({ editor }) => {
  await editor.open(model('three-levels'));
  await enterDiagram(editor);
  await editor.box('Digital bank').focus();
  await press(editor, 'Enter');
  await editor.panel.getByRole('button', { name: 'Open', exact: true }).focus();
  await press(editor, 'Enter');
  await expect.poll(() => editor.level()).toBe('Overview > Digital bank');
  await expect(ring(editor)).toHaveCount(1);
  await press(editor, 'Escape', 'Escape');
  await expect.poll(() => editor.level()).toBe('Overview');
  expect(await focused(editor)).toBe('Digital bank');
});

test('a box out of the screen comes into view when it gets the focus', async ({ editor }) => {
  await editor.open(S);
  for (let i = 0; i < 5; i++) await press(editor, 'Control+=');
  await enterDiagram(editor);
  await editor.box('Middle').focus();
  for (const [key, title] of [
    ['ArrowRight', 'Right'],
    ['ArrowRight', 'Far'],
    ['ArrowLeft', 'Right'],
    ['ArrowLeft', 'Middle'],
    ['ArrowDown', 'Down'],
  ]) {
    await press(editor, key);
    await showsRing(editor, title);
  }
});

// the screen moves, and the zoom stays
test('an arrow key brings a box out of the screen into view, without changing the zoom', async ({ editor }) => {
  await editor.open('a = web "A"\nb = service "B"\nb right-of a\n');
  for (let i = 0; i < 3; i++) await press(editor, 'Control+=');
  await enterDiagram(editor);
  await editor.box('A').focus();
  await showsRing(editor, 'A');
  const zoom = await editor.page.locator('#zoom-level').textContent(),
    [b, canvas] = [await editor.box('B').boundingBox(), await editor.page.locator('#canvas').boundingBox()];
  expect(b.x + b.width).toBeGreaterThan(canvas.x + canvas.width);
  await press(editor, 'ArrowRight');
  await showsRing(editor, 'B');
  expect(await editor.page.locator('#zoom-level').textContent()).toBe(zoom);
});

test('with the mouse, a click on a box shows no ring', async ({ editor }) => {
  await editor.open(S);
  await editor.box('Middle').click(await editor.point('Middle'));
  await expect(ring(editor)).toHaveCount(0);
  await editor.select('Right');
  await expect(ring(editor)).toHaveCount(0);
});

// the outline of the focus, in every button and field: thick enough, with contrast, and not cut by what is around it
for (const theme of ['light', 'dark'])
  test(`the focus always shows, in the buttons and in the panel, in the ${theme} theme`, async ({ editor }) => {
    await editor.page.emulateMedia({ colorScheme: theme });
    await editor.open(S);
    const problems = {};
    const walk = async (where, steps) => {
      for (let i = 0; i < steps; i++) {
        await press(editor, 'Tab');
        const p = await editor.page.evaluate(() => {
          const el = document.activeElement;
          if (el === document.body || el.closest('#drawing')) return null;
          const s = getComputedStyle(el),
            name = el.id || el.getAttribute('aria-label') || el.textContent.trim(),
            grow = parseFloat(s.outlineWidth) + parseFloat(s.outlineOffset),
            r = el.getBoundingClientRect(),
            out = [];
          if (s.outlineStyle === 'none' || parseFloat(s.outlineWidth) < 2) out.push('no outline');
          for (let q = el.parentElement; q && q !== document.documentElement; q = q.parentElement) {
            if (getComputedStyle(q).overflow === 'visible') continue;
            const c = q.getBoundingClientRect();
            if (r.left - grow < c.left - 0.5 || r.right + grow > c.right + 0.5) out.push('cut by ' + (q.id || q.tagName));
            if (r.top - grow < c.top - 0.5 || r.bottom + grow > c.bottom + 0.5) out.push('cut by ' + (q.id || q.tagName));
          }
          const canvas = document.createElement('canvas').getContext('2d', { willReadFrequently: true }),
            light = color => {
              canvas.fillStyle = color;
              canvas.fillRect(0, 0, 1, 1);
              const [R, G, B] = [...canvas.getImageData(0, 0, 1, 1).data].map(v =>
                (v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4,
              );
              return 0.2126 * R + 0.7152 * G + 0.0722 * B;
            },
            [a, b] = [light(s.outlineColor), light(getComputedStyle(document.body).backgroundColor)].sort((x, y) => y - x);
          if ((a + 0.05) / (b + 0.05) < 3) out.push('low contrast');
          return [name, out];
        });
        if (p?.[1].length) problems[`${where}: ${p[0]}`] = p[1];
      }
    };
    await editor.button('Menu').focus();
    await walk('page', 45);
    await editor.box('Middle').focus();
    await press(editor, 'Enter');
    await walk('panel', 10);
    await press(editor, 'Escape');
    await editor.page.locator('#toolbar button').last().focus();
    await press(editor, 'Enter');
    await walk('types', 12);
    expect(problems).toEqual({});
  });
