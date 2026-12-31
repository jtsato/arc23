// In the level of a box with nothing inside, an outer box that was dragged goes back by dragging it to where it was: the
// automatic place is one of the places of the drag, and there the text loses the position, as with Automatic in the panel.
import fs from 'node:fs';
import path from 'node:path';
import { test, expect, TOOL } from '../../helpers.js';

const AGENT = fs.readFileSync(path.join(TOOL, 'example/always-on-agent.arc'), 'utf8').replace(/\r\n/g, '\n'),
  TOOLS = 'agent.run.tools',
  PERMISSIONS = ['agent.run.permissions', 'Permissions'],
  PROXY = ['agent.proxy', 'Credential proxy'],
  // where the drawing is horizontal and where it is vertical, with no direction in the text
  SIZES = { horizontal: { width: 1440, height: 900 }, vertical: { width: 700, height: 1300 } };

const go = (page, id) => page.evaluate(id => Arc23.editor.goTo(id), id),
  // the corner of each outer box, from the middle of the frame, and how many pixels a unit of the drawing has
  look = editor =>
    editor.drawing.evaluate(s => {
      const f = s.querySelector('.level-box > rect, :scope > rect').getBBox(),
        places = {};
      for (const n of s.querySelectorAll('.n:not(.level-box)')) {
        const r = n.getBBox();
        places[n.dataset.id] = [r.x - f.x - f.width / 2, r.y - f.y - f.height / 2].map(v => Math.round(v * 10) / 10);
      }
      return { places, scale: s.getScreenCTM().a };
    }),
  open = async (editor, text, level, { style = 'sketch', size = SIZES.horizontal } = {}) => {
    await editor.page.setViewportSize(size);
    await editor.open(text, { style });
    await editor.hideCode();
    await go(editor.page, level);
    return (await look(editor)).places;
  },
  // drags a box until its corner is at a place, counted from the middle of the frame. Gives the message in the air
  dragTo = async (editor, [id, title], to) => {
    const { places, scale } = await look(editor),
      box = editor.box(title),
      b = await box.boundingBox(),
      [dx, dy] = to.map((v, i) => (v - places[id][i]) * scale);
    // past the edge of the window, Firefox may never see the drop
    const size = editor.page.viewportSize(),
      inside = (v, most) => Math.max(5, Math.min(most - 5, v));
    return editor.drag(
      box,
      inside(b.x + b.width / 2 + dx, size.width),
      inside(b.y + b.height * 0.3 + dy, size.height),
      () => editor.toast.innerText(),
    );
  },
  // to the other side of another box, away from the frame
  dragPast = async (editor, box, other) => {
    const { places } = await look(editor),
      [x, y] = places[other[0]],
      [a, b] = places[box[0]],
      horizontal = Math.abs(x - a) > Math.abs(y - b);
    await dragTo(editor, box, horizontal ? [x + Math.sign(x - a) * 300, y] : [x, y + Math.sign(y - b) * 200]);
  };

for (const style of ['sketch', 'c4', 'c4-classic'])
  for (const [direction, size] of Object.entries(SIZES))
    for (const [box, other] of [
      [PERMISSIONS, PROXY],
      [PROXY, PERMISSIONS],
    ])
      test(`${box[1]}, dragged past the other box and back, in ${style}, ${direction}`, { tag: '@browsers' }, async ({ editor }) => {
        const before = await open(editor, AGENT, TOOLS, { style, size }),
          [p, q] = [before[box[0]], before[other[0]]];
        expect(Math.abs(p[0] - q[0]) > Math.abs(p[1] - q[1])).toBe(direction === 'horizontal');
        for (const theme of ['light', 'dark']) {
          if ((await editor.page.locator('html').getAttribute('data-theme')) !== theme) await editor.page.locator('#theme').click();
          await expect(editor.page.locator('html')).toHaveAttribute('data-theme', theme);
          await dragPast(editor, box, other);
          const moved = await editor.text(),
            there = (await look(editor)).places;
          expect(moved).not.toBe(AGENT);
          expect(there).not.toEqual(before);
          expect(await dragTo(editor, box, p)).toBe('Drop: in the automatic position');
          expect(await editor.text()).toBe(AGENT);
          expect((await look(editor)).places).toEqual(before);
          await expect(editor.toast).toContainText(`“${box[1]}” is now in the automatic position`);
          // each drag is one step
          await editor.undo();
          expect(await editor.text()).toBe(moved);
          expect((await look(editor)).places).toEqual(there);
          await editor.undo();
          expect(await editor.text()).toBe(AGENT);
          expect((await look(editor)).places).toEqual(before);
        }
      });

const A = ['s.a', 'Alpha'],
  B = ['s.b', 'Beta'],
  // x has nothing inside, between two boxes of its own block
  SAME = 's = system "S" {\n  a = service "Alpha"\n  x = service "Middle"\n  b = service "Beta"\n\n  a -> x "Asks"\n  x -> b "Calls"\n}\n',
  // the outer boxes also connect with each other
  LINKED = SAME.replace('  x -> b', '  a -> b "Uses"\n  x -> b'),
  // and one more box on the side of a
  THREE = SAME.replace('  b = ', '  c = service "Gamma"\n  b = ').replace('  x -> b', '  c -> x "Tells"\n  x -> b');

for (const [name, text] of [
  ['between two boxes of the same block', SAME],
  ['with an arrow between the outer boxes', LINKED],
])
  test(`the way back ${name}`, { tag: '@browsers' }, async ({ editor }) => {
    const before = await open(editor, text, 's.x');
    for (const [box, other] of [
      [A, B],
      [B, A],
    ]) {
      await dragPast(editor, box, other);
      expect(await editor.text()).not.toBe(text);
      expect(await dragTo(editor, box, before[box[0]])).toBe('Drop: in the automatic position');
      expect(await editor.text()).toBe(text);
      expect((await look(editor)).places).toEqual(before);
    }
  });

test('the position of another box stays, and only the one of the dragged box goes', { tag: '@browsers' }, async ({ editor }) => {
  await open(editor, THREE, 's.x');
  await dragPast(editor, ['s.c', 'Gamma'], B);
  const text = await editor.text(),
    before = (await look(editor)).places;
  expect((await editor.hints()).filter(l => l.startsWith('c '))).toHaveLength(1);
  // Gamma may be there, by the browser: not in its middle, which is for going inside it
  await dragTo(editor, A, [before['s.b'][0] - 80, before['s.b'][1] + 220]);
  expect((await editor.hints()).filter(l => l.startsWith('a '))).toHaveLength(1);
  expect(await dragTo(editor, A, before['s.a'])).toBe('Drop: in the automatic position');
  expect(await editor.text()).toBe(text);
  expect((await look(editor)).places).toEqual(before);
});

test('near another place, the box goes there and keeps a position', async ({ editor }) => {
  const before = await open(editor, SAME, 's.x');
  await dragPast(editor, A, B);
  const { places } = await look(editor);
  expect(await dragTo(editor, A, [places['s.b'][0], places['s.b'][1] - 200])).toBe('Drop: above “Beta”');
  expect((await editor.hints()).filter(l => l.startsWith('a '))).toEqual(['a above b']);
  expect((await look(editor)).places).not.toEqual(before);
});

// a direction that the tool alone would not choose
for (const [direction, size] of [
  ['vertical', SIZES.horizontal],
  ['horizontal', SIZES.vertical],
])
  test(`a direction written by hand stays, ${direction}`, { tag: '@browsers' }, async ({ editor }) => {
    const text = SAME.replace('"Middle"', `"Middle" {\n    direction ${direction}\n  }`),
      before = await open(editor, text, 's.x', { size }),
      isHorizontal = p => Math.abs(p['s.a'][0] - p['s.b'][0]) > Math.abs(p['s.a'][1] - p['s.b'][1]);
    expect(isHorizontal(before)).toBe(direction === 'horizontal');
    for (const [box, other] of [
      [A, B],
      [B, A],
    ]) {
      await dragPast(editor, box, other);
      expect(await editor.text()).not.toBe(text);
      expect(await dragTo(editor, box, before[box[0]])).toBe('Drop: in the automatic position');
      expect(await editor.text()).toBe(text);
      expect((await look(editor)).places).toEqual(before);
    }
  });

test('with the window of another shape before the way back, the box comes back to its side', { tag: '@browsers' }, async ({ editor }) => {
  const before = await open(editor, SAME, 's.x');
  await dragPast(editor, A, B);
  const { places } = await look(editor),
    // the size of the screen that the drawing was made for, and the one it has
    sizes = () =>
      editor.drawing.evaluate(s => ({ made: Arc23.editor.state.scene.size, now: [s.clientWidth, s.clientHeight] }));
  const { now } = await sizes();
  await editor.page.setViewportSize(SIZES.vertical);
  await expect
    .poll(async () => {
      const s = await sizes();
      return s.now[0] !== now[0] && s.made.join() === s.now.join();
    })
    .toBe(true);
  expect((await look(editor)).places).toEqual(places);
  expect(await dragTo(editor, A, before['s.a'])).toBe('Drop: in the automatic position');
  expect((await look(editor)).places).toEqual(before);
  expect(await editor.hints()).toEqual(['direction horizontal']);
});

test('in a level with something inside there is no such place: the box gets a position there', async ({ editor }) => {
  const text = SAME.replace('"Middle"', '"Middle" {\n    k = web "Inner"\n  }')
    .replace('a -> x ', 'a -> x.k ')
    .replace('x -> b ', 'x.k -> b ');
  const before = await open(editor, text, 's.x');
  await dragPast(editor, A, B);
  expect((await editor.hints()).filter(l => l.startsWith('a '))).toHaveLength(1);
  expect(await dragTo(editor, A, before['s.a'])).toBe('Drop: left of “Inner”');
  expect((await editor.hints()).filter(l => l.startsWith('a '))).toEqual(['a left-of k']);
});

test('a box with no position has no such place', async ({ editor }) => {
  await open(editor, SAME, 's.x');
  const { places } = await look(editor);
  expect(await dragTo(editor, A, [places['s.a'][0] + 20, places['s.a'][1] + 10])).toBe('Dropping here leaves the element where it was');
  expect(await editor.text()).toBe(SAME);
});

test('the message in Portuguese', async ({ editor }) => {
  const before = await open(editor, SAME, 's.x');
  await dragPast(editor, A, B);
  await editor.page.evaluate(() => document.querySelector('[data-language=pt]').click());
  const { places, scale } = await look(editor),
    b = await editor.box('Alpha').boundingBox(),
    [dx, dy] = before['s.a'].map((v, i) => (v - places['s.a'][i]) * scale);
  // editor.drag() looks for the button Select by its name in English
  await editor.page.mouse.move(b.x + b.width / 2, b.y + b.height * 0.3);
  await editor.page.mouse.down();
  await editor.page.mouse.move(b.x + b.width / 2 + dx, b.y + b.height * 0.3 + dy, { steps: 6 });
  await expect(editor.toast).toHaveText('Soltar: na posição automática');
  await editor.page.mouse.up();
  await expect(editor.toast).toContainText('“Alpha” agora está na posição automática.');
  expect(await editor.text()).toBe(SAME);
});

test('opening and closing the empty box changes neither the text nor the outer level, also after a drag', { tag: '@browsers' }, async ({ editor }) => {
  const { page } = editor;
  const outer = await open(editor, AGENT, 'agent.run'),
    ways = {
      Esc: () => page.keyboard.press('Escape'),
      back: () => page.goBack(),
      breadcrumb: () => page.locator('.level-step[data-level="agent.run"]').click(),
    },
    openLevel = id => expect(page.locator('#levels [aria-current]')).toHaveAttribute('data-level', id);
  let text = AGENT;
  for (const dragged of [false, true]) {
    if (dragged) {
      await go(page, TOOLS);
      await dragPast(editor, PERMISSIONS, PROXY);
      text = await editor.text();
      expect(text).not.toBe(AGENT);
      await go(page, 'agent.run');
    }
    for (const [name, leave] of Object.entries(ways)) {
      await go(page, TOOLS);
      await openLevel(TOOLS);
      const inside = (await look(editor)).places;
      await leave();
      await openLevel('agent.run');
      expect(await editor.text(), name).toBe(text);
      expect((await look(editor)).places, name).toEqual(outer);
      // what was dragged stays for the next time
      await go(page, TOOLS);
      expect((await look(editor)).places, name).toEqual(inside);
      await go(page, 'agent.run');
    }
  }
});
