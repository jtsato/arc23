// Dots that run along the arrows of the box in focus.
import { test, expect } from '../helpers.js';

const BASE =
  'a = web "A"\nb = service "B"\nc = database "C"\nd = queue "D"\na -> b "Calls"\nb -> c "Saves in"\nb --> d "Publishes to"\nc -> d "x"\n';
// the arrows that have dots, and where they go
const moving = editor =>
  editor.drawing
    .locator('.flow')
    .evaluateAll(l => l.map(p => `${p.closest('.g').dataset.a} > ${p.closest('.g').dataset.b}`));

for (const style of ['sketch', 'c4'])
  test(`the dots go through the arrows of the box under the pointer, in ${style}`, async ({ editor }) => {
    await editor.open(BASE, { style });
    await editor.page.emulateMedia({ reducedMotion: 'no-preference' });
    expect(await moving(editor)).toEqual([]);
    const lines = () =>
      editor.drawing
        .locator('.g')
        .evaluateAll(l => l.map(g => g.querySelector('path:not(.hit-path)').getAttribute('stroke-dasharray')));
    const before = await lines();
    await editor.box('B').hover();
    expect((await moving(editor)).sort()).toEqual(['a > b', 'b > c', 'b > d']);
    expect(await lines(), 'solid stays solid, and dashed stays dashed').toEqual(before);
    // the line is drawn from the source to the target, and the dots advance along it
    const offset = () =>
      editor.drawing
        .locator('.flow')
        .first()
        .evaluate(p => parseFloat(getComputedStyle(p).strokeDashoffset));
    const steps = [];
    for (let i = 0; i < 6; i++) {
      steps.push(await offset());
      await editor.page.waitForTimeout(60);
    }
    expect(steps.slice(1).filter((v, i) => v < steps[i]).length, `advances: ${steps}`).toBeGreaterThanOrEqual(4);
    await editor.page.mouse.move(5, 5);
    expect(await moving(editor)).toEqual([]);
  });

test('the selected box keeps the dots, and a box in the air does not have them', async ({ editor }) => {
  await editor.open(BASE);
  await editor.hideCode();
  await editor.select('C');
  expect((await moving(editor)).sort()).toEqual(['b > c', 'c > d']);
  const b = await editor.box('C').boundingBox();
  await editor.drag(editor.box('C'), b.x + 200, b.y + 90, async () => expect(await moving(editor)).toEqual([]));
});

test('whoever turned animations off in the system does not see the dots', async ({ editor }) => {
  await editor.open(BASE);
  await editor.box('B').hover();
  for (const p of await editor.drawing.locator('.flow').all()) await expect(p).toBeHidden();
});

test('the images and the PNG do not have the dots', async ({ editor }) => {
  await editor.open(BASE);
  await editor.box('B').hover();
  expect(await editor.page.evaluate(() => Arc23.renderSvg(Arc23.editor.state.model, ''))).not.toContain('flow');
});
