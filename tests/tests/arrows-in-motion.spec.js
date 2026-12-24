// Dots that run along the arrows of the box under the mouse, and the choice in the Preferences.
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

const animated = editor => editor.page.emulateMedia({ reducedMotion: 'no-preference' }),
  still = editor => editor.page.emulateMedia({ reducedMotion: 'reduce' }),
  faded = editor => editor.drawing.locator('.n.faded').evaluateAll(l => l.map(n => n.dataset.id)),
  option = editor => editor.page.getByRole('menuitemcheckbox', { name: 'Animate arrows' });
// opens the Preferences, sees how the option is, and changes it if asked
const animateArrows = async (editor, change) => {
  await editor.menu('Preferences');
  if (change) await option(editor).click();
  const on = await option(editor).getAttribute('aria-checked');
  await editor.page.keyboard.press('Escape');
  await editor.page.keyboard.press('Escape');
  return on === 'true';
};

test('the box focused by the keyboard has the dots, and the others do not', async ({ editor }) => {
  await editor.open(BASE);
  await animated(editor);
  await editor.button('Keyboard shortcuts').focus();
  await editor.page.keyboard.press('Shift+Tab');
  await editor.box('C').focus();
  expect((await moving(editor)).sort()).toEqual(['b > c', 'c > d']);
  await editor.button('Keyboard shortcuts').focus();
  expect(await moving(editor)).toEqual([]);
});

test('with anything selected, nothing moves: not even under the mouse', async ({ editor }) => {
  await editor.open(BASE);
  await animated(editor);
  await editor.hideCode();
  const nothingMoves = async () => {
    expect(await moving(editor)).toEqual([]);
    await editor.box('B').hover();
    expect(await moving(editor)).toEqual([]);
  };
  await editor.select('C');
  await nothingMoves();
  await editor.box('A').click({ ...(await editor.point('A')), modifiers: ['Shift'] });
  await expect(editor.panel.getByRole('heading')).toHaveText('2 boxes');
  await nothingMoves();
  await editor.page.keyboard.press('Escape');
  await editor.selectArrow('a', 'b');
  await nothingMoves();
  await editor.page.keyboard.press('Escape');
  await editor.box('A').hover();
  await editor.box('B').hover();
  expect((await moving(editor)).sort()).toEqual(['a > b', 'b > c', 'b > d']);
});

test('a box in the air does not have the dots', async ({ editor }) => {
  await editor.open(BASE);
  await animated(editor);
  await editor.hideCode();
  const b = await editor.box('C').boundingBox();
  await editor.drag(editor.box('C'), b.x + 200, b.y + 90, async () => expect(await moving(editor)).toEqual([]));
});

test('until the person chooses, the dots follow the system', async ({ editor }) => {
  await editor.open(BASE);
  await editor.box('B').hover();
  expect(await moving(editor)).toEqual([]);
  expect(await faded(editor)).toEqual([]);
  expect(await animateArrows(editor)).toBe(false);
  await animated(editor);
  expect(await animateArrows(editor)).toBe(true);
  await editor.box('B').hover();
  expect((await moving(editor)).length).toBe(3);
  // and the change in the system counts at once
  await still(editor);
  await expect.poll(() => moving(editor)).toEqual([]);
});

test('off: no dots, the others still fade, and the choice stays after a reload', async ({ editor }) => {
  await editor.open(BASE);
  await animated(editor);
  expect(await animateArrows(editor, true)).toBe(false);
  for (const reload of [false, true]) {
    if (reload) await editor.page.reload();
    await editor.box('A').hover();
    expect(await moving(editor)).toEqual([]);
    expect((await faded(editor)).sort()).toEqual(['c', 'd']);
  }
  expect(await animateArrows(editor)).toBe(false);
  expect(await animateArrows(editor, true)).toBe(true);
  await editor.box('A').hover();
  expect(await moving(editor)).toEqual(['a > b']);
});

test('on: the dots move even with the animations of the system off, and nothing else does', async ({ editor }) => {
  await editor.open(BASE);
  expect(await animateArrows(editor, true)).toBe(true);
  for (const reload of [false, true]) {
    if (reload) await editor.page.reload();
    await editor.box('B').hover();
    const dots = editor.drawing.locator('.flow').first();
    expect(await dots.evaluate(p => getComputedStyle(p).display)).not.toBe('none');
    const offset = () => dots.evaluate(p => parseFloat(getComputedStyle(p).strokeDashoffset)),
      before = await offset();
    await expect.poll(offset).not.toBe(before);
    // another animated thing, in the page and beside the dots, stays still
    expect(
      await editor.page.evaluate(() =>
        [document.body, document.querySelector('.flow').parentNode].map(p => {
          const n = p.appendChild(document.createElement('i'));
          n.style.cssText = 'animation: flow 1s; transition: opacity 1s';
          const { animationName, transitionProperty, transitionDuration } = getComputedStyle(n);
          n.remove();
          return animationName + (transitionProperty === 'none' || transitionDuration === '0s' ? '' : ' transition');
        }),
      ),
    ).toEqual(['none', 'none']);
  }
});

test('the images and the PNG do not have the dots', async ({ editor }) => {
  await editor.open(BASE);
  await animated(editor);
  await editor.box('B').hover();
  expect((await moving(editor)).length).toBe(3);
  expect(await editor.page.evaluate(() => Arc23.renderSvg(Arc23.editor.state.model, ''))).not.toContain('flow');
});
