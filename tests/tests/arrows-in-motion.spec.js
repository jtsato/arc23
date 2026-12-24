// The pulse of light that runs along the arrows of the box under the mouse, and the choice in the Preferences.
import fs from 'node:fs';
import { test, expect } from '../helpers.js';

const BASE =
  'a = web "A"\nb = service "B"\nc = database "C"\nd = queue "D"\na -> b "Calls"\nb -> c "Saves in"\nb --> d "Publishes to"\nc -> d "x"\n';
// an arrow between neighbors and one that goes around the boxes in the middle
const SHORT_AND_LONG =
  'a = web "A"\nb = service "B"\nc = service "C"\nd = service "D"\ne = database "E"\na -> b "Calls"\nb -> c\nc -> d\nd -> e\na -> e "Reads"\n';
// the pulses of now: one that is going out, fading, is no longer counted
const LIVE = '.comet:not(.out)';
// the arrows that have a pulse, and where they go. Found and read in one step: a pulse can be removed at any moment
const moving = editor =>
  editor.drawing.evaluate(
    (drawing, live) =>
      [...drawing.querySelectorAll(live)].map(p => {
        const { a, b } = p.closest('.g').dataset;
        return `${a} > ${b}`;
      }),
    LIVE,
  );
// the strokes of each pulse, as they were set, beside the arrow they run along
const comets = editor =>
  editor.drawing.locator(LIVE).evaluateAll(l =>
    l.map(c => {
      const g = c.closest('.g'),
        route = g.querySelector('.hit-path'),
        line = g.querySelector('path:not(.hit-path)').closest('[stroke]');
      return {
        length: route.getTotalLength(),
        route: route.getAttribute('d'),
        width: +line.getAttribute('stroke-width'),
        strokes: [...c.querySelectorAll('path')].map(p => ({
          glow: p.classList.contains('glow'),
          d: p.getAttribute('d'),
          dash: parseFloat(p.getAttribute('stroke-dasharray')),
          width: +p.getAttribute('stroke-width'),
          opacity: +p.getAttribute('stroke-opacity'),
          from: parseFloat(p.style.getPropertyValue('--from')),
          to: parseFloat(p.style.getPropertyValue('--to')),
        })),
      };
    }),
  );
// where the front of each pulse is at a moment of the cycle: the animations are stopped there
const offsetsAt = (editor, ms) =>
  editor.drawing.evaluate((drawing, ms) => {
    drawing.getAnimations({ subtree: true }).forEach(a => {
      a.pause();
      a.currentTime = ms;
    });
    return [...drawing.querySelectorAll('.pulse')].map(p => parseFloat(getComputedStyle(p).strokeDashoffset));
  }, ms);

for (const style of ['sketch', 'c4'])
  test(`a pulse goes through the arrows of the box under the pointer, in ${style}`, async ({ editor }) => {
    await editor.open(BASE, { style });
    await editor.page.emulateMedia({ reducedMotion: 'no-preference' });
    expect(await moving(editor)).toEqual([]);
    // each arrow without the pulse: line, dashes, head and text
    const arrows = () =>
      editor.drawing.locator('.g').evaluateAll(l =>
        l.map(g => {
          const copy = g.cloneNode(true);
          copy.querySelector('.comet')?.remove();
          copy.classList.remove('faded');
          copy.removeAttribute('class');
          return copy.innerHTML;
        }),
      );
    const before = await arrows();
    await editor.focusOn('B');
    expect((await moving(editor)).sort()).toEqual(['a > b', 'b > c', 'b > d']);
    expect(await arrows(), 'the arrow stays as it was').toEqual(before);
    // drawn under the text, which can be read
    expect(
      await editor.drawing
        .locator('.comet')
        .evaluateAll(l => l.map(c => c.nextElementSibling?.tagName ?? c.closest('.g').querySelector('text'))),
    ).toEqual(['text', 'text', 'text']);
    // each stroke follows the arrow from the origin to the tip, and advances along it
    for (const c of await comets(editor))
      for (const s of c.strokes) {
        expect(s.d).toBe(c.route);
        expect(s.from).toBeGreaterThan(s.to);
      }
    const steps = [];
    for (const ms of [0, 300, 600, 900, 1200]) steps.push(await offsetsAt(editor, ms));
    for (let i = 1; i < steps.length; i++)
      expect(steps[i].filter((v, k) => v >= steps[i - 1][k]), `every stroke advances at step ${i}`).toEqual([]);
    // and then there is a pause, with the pulse past the tip
    expect(await offsetsAt(editor, 1350)).toEqual(steps.at(-1));
    await editor.page.mouse.move(5, 5);
    expect(await moving(editor)).toEqual([]);
  });

test('the pulse shows, lets the pointer through, and hides with the colors of high contrast', async ({ editor }) => {
  await editor.open(BASE);
  await editor.page.emulateMedia({ reducedMotion: 'no-preference' });
  await editor.focusOn('B');
  const pulse = editor.drawing.locator('.pulse').first(),
    style = name => pulse.evaluate((p, name) => getComputedStyle(p)[name], name);
  expect(await style('stroke')).not.toBe('none');
  expect(await style('pointerEvents')).toBe('none');
  const shown = () => editor.drawing.locator('.comet').first().evaluate(c => getComputedStyle(c).display !== 'none');
  expect(await shown()).toBe(true);
  await editor.page.emulateMedia({ forcedColors: 'active' });
  expect(await shown()).toBe(false);
});

for (const style of ['sketch', 'c4'])
  test(`the pulse is a comet, with the color of the arrow and a tail that fits it, in ${style}`, async ({ editor }) => {
    await editor.open(SHORT_AND_LONG, { style });
    await editor.page.emulateMedia({ reducedMotion: 'no-preference' });
    await editor.focusOn('A');
    const all = await comets(editor);
    expect(all.length).toBe(2);
    expect(Math.min(...all.map(c => c.length)), 'a short arrow').toBeLessThan(240);
    expect(Math.max(...all.map(c => c.length)), 'a long arrow').toBeGreaterThan(400);
    for (const c of all) {
      const core = c.strokes.filter(s => !s.glow),
        tail = Math.max(...core.map(s => s.dash));
      expect(tail).toBeCloseTo(Math.min(c.length / 4, 80), 1);
      // the shorter the stroke, the wider and the stronger: the front stands out and the tail fades
      const fromTail = [...core].sort((a, b) => b.dash - a.dash);
      expect(fromTail.length, 'one stroke alone does not fade').toBeGreaterThan(3);
      for (let i = 1; i < fromTail.length; i++) {
        expect(fromTail[i].width).toBeGreaterThan(fromTail[i - 1].width);
        expect(fromTail[i].opacity).toBeGreaterThan(fromTail[i - 1].opacity);
      }
      expect(Math.max(...core.map(s => s.width))).toBeLessThanOrEqual(2 * c.width + 0.01);
      // the glow is wider, and faint
      const glow = c.strokes.filter(s => s.glow);
      expect(glow.length).toBeGreaterThan(0);
      for (const s of glow) expect(s.opacity).toBeLessThan(0.3);
      // every stroke has the same front: it starts before the arrow and ends past it
      for (const s of c.strokes) {
        expect(s.from - s.dash).toBeCloseTo(core[0].from - core[0].dash, 1);
        expect(s.from - s.to).toBeCloseTo(c.length + tail + 8 * c.width, 1);
      }
    }
    // short or long, they take the same time and start together
    const timing = await editor.drawing.evaluate(async drawing => {
      const running = drawing.getAnimations({ subtree: true }).filter(a => a.animationName === 'pulse');
      await Promise.all(running.map(a => a.ready));
      return running.map(a => {
        const { duration, delay } = a.effect.getTiming();
        return `${duration} ${delay} ${a.startTime}`;
      });
    });
    expect(timing.length).toBe(all.length * all[0].strokes.length);
    expect(new Set(timing).size).toBe(1);
    expect(timing[0]).toMatch(/^1500 0 /);
    // the color is the one of the arrow, lighter on the dark drawing and darker on the light one
    const colors = () =>
      editor.drawing
        .locator('.comet')
        .first()
        .evaluate(c => {
          const painted = c.closest('.g').querySelector('path:not(.hit-path)').closest('[stroke]');
          return [
            c.style.getPropertyValue('--color') === painted.getAttribute('stroke'),
            getComputedStyle(c).getPropertyValue('--toward'),
          ];
        });
    for (let i = 0; i < 2; i++) {
      const light = (await editor.page.locator('#canvas').getAttribute('class')).includes('light');
      await editor.focusOn('A');
      expect(await colors()).toEqual([true, light ? '#000' : '#fff']);
      await editor.page.locator('#theme').click();
    }
  });

test('from one box to another, and with the diagram drawn again, only the pulses of now are left', async ({
  editor,
}) => {
  await editor.open(BASE);
  await editor.page.emulateMedia({ reducedMotion: 'no-preference' });
  await editor.focusOn('B');
  await editor.focusOn('C');
  expect((await moving(editor)).sort()).toEqual(['b > c', 'c > d']);
  await editor.write(BASE + 'c -> a "Back"\n');
  // the new boxes may not be under the mouse, which has to move again
  await expect.poll(() => moving(editor)).toEqual([]);
  await editor.focusOn('C');
  expect((await moving(editor)).sort()).toEqual(['b > c', 'c > a', 'c > d']);
  for (const c of await comets(editor)) for (const s of c.strokes) expect(s.d).toBe(c.route);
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

test('the box focused by the keyboard has the pulse, and the others do not', async ({ editor }) => {
  await editor.open(BASE);
  await animated(editor);
  await editor.button('Keyboard shortcuts').focus();
  await editor.page.keyboard.press('Shift+Tab');
  await editor.box('C').focus();
  await editor.waitFocus();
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
    await editor.focusOn('B');
    expect(await moving(editor)).toEqual([]);
  };
  await editor.select('C');
  await nothingMoves();
  await editor.box('A').click({ ...(await editor.point('A')), modifiers: ['Shift'] });
  await expect(editor.panel.locator('.what')).toHaveText('2 boxes');
  await nothingMoves();
  await editor.page.keyboard.press('Escape');
  await editor.selectArrow('a', 'b');
  await nothingMoves();
  await editor.page.keyboard.press('Escape');
  await editor.focusOn('A');
  await editor.focusOn('B');
  expect((await moving(editor)).sort()).toEqual(['a > b', 'b > c', 'b > d']);
});

test('a box in the air does not have the pulse', async ({ editor }) => {
  await editor.open(BASE);
  await animated(editor);
  await editor.hideCode();
  const b = await editor.box('C').boundingBox();
  await editor.drag(editor.box('C'), b.x + 200, b.y + 90, async () => expect(await moving(editor)).toEqual([]));
});

test('until the person chooses, the pulse follows the system', async ({ editor }) => {
  await editor.open(BASE);
  await editor.focusOn('B');
  expect(await moving(editor)).toEqual([]);
  expect(await faded(editor)).toEqual([]);
  expect(await animateArrows(editor)).toBe(false);
  await animated(editor);
  expect(await animateArrows(editor)).toBe(true);
  await editor.focusOn('B');
  expect((await moving(editor)).length).toBe(3);
  // and the change in the system counts at once
  await still(editor);
  await expect.poll(() => moving(editor)).toEqual([]);
});

test('off: no pulse, the others still fade, and the choice stays after a reload', async ({ editor }) => {
  await editor.open(BASE);
  await animated(editor);
  expect(await animateArrows(editor, true)).toBe(false);
  for (const reload of [false, true]) {
    if (reload) await editor.page.reload();
    await editor.focusOn('A');
    expect(await moving(editor)).toEqual([]);
    expect((await faded(editor)).sort()).toEqual(['c', 'd']);
  }
  expect(await animateArrows(editor)).toBe(false);
  expect(await animateArrows(editor, true)).toBe(true);
  await editor.focusOn('A');
  expect(await moving(editor)).toEqual(['a > b']);
});

test('on: the pulse moves even with the animations of the system off, and nothing else does', async ({ editor }) => {
  await editor.open(BASE);
  expect(await animateArrows(editor, true)).toBe(true);
  for (const reload of [false, true]) {
    if (reload) await editor.page.reload();
    await editor.focusOn('B');
    const pulse = editor.drawing.locator('.pulse').first();
    expect(await pulse.evaluate(p => getComputedStyle(p).display)).not.toBe('none');
    const offset = () => pulse.evaluate(p => parseFloat(getComputedStyle(p).strokeDashoffset)),
      before = await offset();
    await expect.poll(offset).not.toBe(before);
    // another animated thing, in the page and beside the pulse, stays still
    expect(
      await editor.page.evaluate(() =>
        [document.body, document.querySelector('.comet').parentNode].map(p => {
          const n = p.appendChild(document.createElement('i'));
          n.style.cssText = 'animation: pulse 1s; transition: opacity 1s';
          const { animationName, transitionProperty, transitionDuration } = getComputedStyle(n);
          n.remove();
          return animationName + (transitionProperty === 'none' || transitionDuration === '0s' ? '' : ' transition');
        }),
      ),
    ).toEqual(['none', 'none']);
  }
});

test('the images and the PNG do not have the pulse', async ({ editor }) => {
  await editor.open(BASE);
  // clicks without moving the pointer, which stays on the box
  const press = locator => locator.evaluate(e => e.click());
  const png = async () => {
    await editor.focusOn('B');
    await press(editor.button('Menu'));
    await press(editor.menuItem('Export'));
    const pulses = (await moving(editor)).length,
      download = editor.page.waitForEvent('download');
    await press(editor.menuItem('PNG image'));
    return { pulses, bytes: fs.readFileSync(await (await download).path()) };
  };
  const without = await png();
  expect(without.pulses).toBe(0);
  await animated(editor);
  await editor.page.mouse.move(5, 5);
  const with3 = await png();
  expect(with3.pulses).toBe(3);
  expect(with3.bytes.equals(without.bytes)).toBe(true);
  const svg = await editor.page.evaluate(() => Arc23.renderSvg(Arc23.editor.state.model, ''));
  expect(svg).not.toMatch(/comet|pulse/);
});
