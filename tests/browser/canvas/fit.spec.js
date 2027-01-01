// How much of its room a fitted drawing takes, and what stays on the screen when that room changes size.
import { test, expect, model, STYLES, handFrames } from '../../helpers.js';

const ALL = [...STYLES, 'c4-classic'];

// what is painted and the room it has, in pixels of the screen
const measure = editor =>
  editor.page.evaluate(() => {
    const drawing = document.querySelector('#drawing'),
      area = drawing.getBoundingClientRect(),
      { content, margins, size } = Arc23.editor.state.scene,
      view = Arc23.editor.state.view,
      zoom = area.width / view[2],
      [left, top, bottom] = margins,
      // the 20 units that the layout leaves are not of the drawing
      inner = Arc23.compose(
        Arc23.editor.state.model,
        Arc23.editor.state.level,
        ...Arc23.editor.state.scene.room,
        'auto',
        Arc23.editor.state.style,
      ).bounds;
    const box = [
      (inner[0] + 20 - view[0]) * zoom,
      (inner[1] + 20 - view[1]) * zoom,
      (inner[0] + inner[2] - 20 - view[0]) * zoom,
      (inner[1] + inner[3] - 20 - view[1]) * zoom,
    ];
    return {
      zoom,
      sides: [box[0] - left, area.width - 10 - box[2], box[1] - top, area.height - bottom - box[3]],
      sameSize: size[0] === drawing.clientWidth && size[1] === drawing.clientHeight,
      // what is in the middle of the free part, in units of the drawing
      middle: [
        view[0] + (left + area.width - 10) / 2 / zoom,
        view[1] + (top + area.height - bottom) / 2 / zoom,
      ],
      content,
    };
  });

const settled = async (editor, change) => {
  const before = await editor.drawing.evaluate(e => [e.clientWidth, e.clientHeight].join());
  await change();
  await expect.poll(() => editor.drawing.evaluate(e => [e.clientWidth, e.clientHeight].join())).not.toBe(before);
  await expect.poll(async () => (await measure(editor)).sameSize).toBe(true);
};

const isFitted = editor =>
  editor.page.evaluate(() => {
    const e = Arc23.editor,
      fit = e.fitView();
    return e.state.view.every((v, i) => Math.abs(v - fit[i]) < 1);
  });

const RESIZES = {
  'the divider': async page => {
    await page.locator('#divider').focus();
    for (let i = 0; i < 4; i++) await page.keyboard.press('ArrowRight');
  },
  'the window': page => page.setViewportSize({ width: 1180, height: 760 }),
};

for (const style of ALL)
  for (const theme of ['light', 'dark'])
    test(`beside the code, the drawing takes its room with a small margin, in ${style}, ${theme}`, async ({ editor }) => {
      await editor.page.setViewportSize({ width: 1440, height: 900 });
      await editor.open(model('store'), { style });
      if ((await editor.page.locator('html').getAttribute('data-theme')) !== theme) await editor.page.locator('#theme').click();
      await editor.page.keyboard.press('Shift+1');
      for (const level of [null, 'Store on GCP', 'Order service']) {
        if (level) await editor.enter(level);
        await expect.poll(() => isFitted(editor)).toBe(true);
        const { zoom, sides } = await measure(editor),
          // 8 px, or what the ring of the focus needs; seen from far, the 20 units of the layout are less than that
          margin = Math.min(20 * zoom, Math.max(8, 16 * zoom - 4)),
          // the same margin at both ends of each direction, and the smallest one is the limit of the zoom
          [across, down] = [(sides[0] + sides[1]) / 2, (sides[2] + sides[3]) / 2];
        expect(Math.abs(sides[0] - sides[1]), `${level}: across`).toBeLessThan(1);
        expect(Math.abs(sides[2] - sides[3]), `${level}: down`).toBeLessThan(1);
        expect(Math.min(across, down), `${level}: at least a margin`).toBeGreaterThan(margin - 0.5);
        if (zoom < 1.49) expect(Math.min(across, down), `${level}: no more than it`).toBeLessThan(margin + 0.5);
      }
    });

for (const [name, resize] of Object.entries(RESIZES)) {
  test(`a fitted drawing is fitted again after ${name} changes its room @browsers`, async ({ editor }) => {
    await editor.page.setViewportSize({ width: 1440, height: 900 });
    await editor.open(model('store'));
    await editor.enter('Store on GCP');
    await expect.poll(() => isFitted(editor)).toBe(true);
    await settled(editor, () => resize(editor.page));
    expect(await isFitted(editor)).toBe(true);
    // the theme draws again and leaves the view: it still counts as fitted
    await editor.page.locator('#theme').click();
    await settled(editor, () => editor.page.setViewportSize({ width: 1300, height: 820 }));
    expect(await isFitted(editor)).toBe(true);
  });

  test(`a zoom set by hand stays, with the same middle, after ${name} changes the room @browsers`, async ({ editor }) => {
    await editor.page.setViewportSize({ width: 1440, height: 900 });
    await editor.open(model('store'));
    await editor.enter('Store on GCP');
    await expect.poll(() => isFitted(editor)).toBe(true);
    // the keys of the zoom are of the drawing, not of the text
    await editor.page.evaluate(() => document.activeElement.blur());
    for (let i = 0; i < 3; i++) await editor.page.keyboard.press('Control+=');
    await expect.poll(() => isFitted(editor)).toBe(false);
    const before = await measure(editor);
    await settled(editor, () => resize(editor.page));
    const after = await measure(editor);
    expect(after.zoom).toBeCloseTo(before.zoom, 3);
    after.middle.forEach((v, i) => expect(Math.abs(v - before.middle[i]) * after.zoom).toBeLessThan(1.5));
    await editor.page.keyboard.press('Shift+1');
    await expect.poll(() => isFitted(editor)).toBe(true);
  });
}

test('on a narrow screen, the drawing that the panel moved is fitted again, and comes back fitted @browsers', async ({ editor }) => {
  await editor.page.setViewportSize({ width: 390, height: 844 });
  await editor.open(model('store'));
  await editor.page.locator('#screen-diagram').click();
  await editor.page.evaluate(() => Arc23.editor.goTo('store'));
  await expect.poll(() => isFitted(editor)).toBe(true);
  await editor.select('Order service');
  await expect(editor.panel).toBeVisible();
  await settled(editor, () => editor.page.setViewportSize({ width: 420, height: 800 }));
  await editor.page.keyboard.press('Escape');
  await expect(editor.panel).toBeHidden();
  await expect.poll(() => isFitted(editor)).toBe(true);
});

test('the focus of the keyboard on each box does not move a fitted drawing, and its ring stays clear of the toolbar @browsers', async ({ editor }) => {
  await editor.page.setViewportSize({ width: 1440, height: 900 });
  await editor.open('a = service "A"\nb = service "B"\nc = service "C"\na -> b "x"\nb -> c "y"\n');
  await editor.page.keyboard.press('Shift+1');
  await expect.poll(() => isFitted(editor)).toBe(true);
  await editor.page.locator('#divider').focus();
  await editor.page.keyboard.press('Tab');
  for (const title of ['A', 'B', 'C']) {
    await editor.box(title).focus();
    await expect(editor.drawing.locator('.focus-ring')).toHaveCount(1);
    await editor.page.waitForTimeout(250);
    expect(await isFitted(editor), title).toBe(true);
    const ring = await editor.drawing.locator('.focus-ring').boundingBox(),
      bar = await editor.page.locator('#toolbar').boundingBox();
    expect(ring.x, title).toBeGreaterThan(bar.x + bar.width - 1);
  }
});

test('a drawing left on the screen by a new legend still counts as fitted when the window changes size', async ({ editor }) => {
  await editor.page.setViewportSize({ width: 1440, height: 900 });
  await editor.open(model('store'));
  await editor.enter('Store on GCP');
  await expect.poll(() => isFitted(editor)).toBe(true);
  const view = () => editor.drawing.getAttribute('viewBox'),
    before = await view();
  // a taller legend leaves less room, and the theme draws again without moving the screen
  await editor.page.addStyleTag({ content: '#legend { padding-top: 60px !important; }' });
  await editor.page.locator('#theme').click();
  expect(await view()).toBe(before);
  await settled(editor, () => editor.page.setViewportSize({ width: 1300, height: 820 }));
  expect(await isFitted(editor)).toBe(true);
});

test('on a narrow screen, the drawing moved by hand under the panel stays when the window changes size', async ({ editor }) => {
  await editor.page.setViewportSize({ width: 390, height: 844 });
  await editor.open(model('store'));
  await editor.page.locator('#screen-diagram').click();
  await editor.page.evaluate(() => Arc23.editor.goTo('store'));
  await editor.select('Order service');
  await expect(editor.panel).toBeVisible();
  await editor.page.waitForTimeout(300);
  // far enough for the box of the panel to leave the screen
  const { mouse } = editor.page;
  for (let i = 0; i < 2; i++) {
    await mouse.move(30, 250);
    await mouse.down({ button: 'middle' });
    await mouse.move(360, 250, { steps: 4 });
    await mouse.up({ button: 'middle' });
  }
  await editor.page.waitForTimeout(300);
  const before = await measure(editor);
  await settled(editor, () => editor.page.setViewportSize({ width: 392, height: 800 }));
  await editor.page.waitForTimeout(300);
  const after = await measure(editor);
  expect(after.zoom).toBeCloseTo(before.zoom, 3);
  after.middle.forEach((v, i) => expect(Math.abs(v - before.middle[i]) * after.zoom).toBeLessThan(1.5));
  await editor.page.keyboard.press('Escape');
  await expect(editor.panel).toBeHidden();
  await editor.page.waitForTimeout(300);
  const closed = await measure(editor);
  closed.middle.forEach((v, i) => expect(Math.abs(v - after.middle[i]) * after.zoom).toBeLessThan(1.5));
});

test('a box found in another level stays in the middle when the window changes size on the way to it', async ({ editor }) => {
  await editor.page.setViewportSize({ width: 390, height: 844 });
  await editor.open(model('store'));
  await editor.page.locator('#screen-diagram').click();
  const frames = await handFrames(editor.page);
  await editor.page.keyboard.press('Control+k');
  await editor.page.locator('#search-input').fill('Rules engine');
  await editor.page.keyboard.press('Enter');
  // still in the first level when the window changes, so the search chooses its zoom for the new size
  expect((await frames.run(100)).at(-1).level).toBe('Overview');
  await settled(editor, () => editor.page.setViewportSize({ width: 800, height: 600 }));
  await frames.run();
  await expect(editor.box('Rules engine')).toBeVisible();
  const { zoom } = await measure(editor),
    box = await editor.box('Rules engine').boundingBox(),
    area = await editor.drawing.boundingBox();
  expect(zoom).toBeGreaterThan(0.5);
  expect(Math.abs(box.y + box.height / 2 - (area.y + area.height / 2))).toBeLessThan(area.height / 4);
});

test('the copies are the same whatever the size of the window', async ({ editor }) => {
  const copies = () =>
    editor.page.evaluate(() => {
      const copy = id => Arc23.EXPORT_LIST.find(x => x.id === id).copy(Arc23.editor.state);
      return {
        drawio: copy('drawio'),
        // each copy to Excalidraw has ids of its own
        excalidraw: JSON.parse(copy('excalidraw')).elements.map(e => [e.type, e.x, e.y, e.width, e.height, e.text]),
      };
    });
  for (const style of ALL) {
    await editor.page.setViewportSize({ width: 1440, height: 900 });
    await editor.open('direction horizontal\na = service "A"\nb = database "B"\nc = queue "C"\na -> b "x"\nb -> c "y"\n', { style });
    const large = await copies();
    await settled(editor, () => editor.page.setViewportSize({ width: 1000, height: 600 }));
    expect(await copies(), style).toEqual(large);
  }
});
