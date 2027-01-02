// The tip of the toolbar: the name of a tool under the mouse, with the focus of the keyboard or under a held finger.
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { test, expect, TOOL } from '../../helpers.js';

const tip = e => e.page.locator('#tip');
const button = (e, name) => e.page.getByRole('toolbar').getByRole('button', { name, exact: true });
const overlap = (a, b) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

test('under the mouse it shows the name at once, with the shortcut, and the neighbor changes it', async ({ editor }) => {
  await editor.open('');
  await editor.page.clock.install();
  await expect(tip(editor)).toBeHidden();
  await button(editor, 'Select').hover();
  await expect(tip(editor).locator('kbd')).toHaveText('V');
  await expect(tip(editor)).toHaveText('SelectV');
  await button(editor, 'Connect').hover();
  await expect(tip(editor)).toHaveText('ConnectL');
  await button(editor, 'Person').hover();
  await expect(tip(editor)).toHaveText('Person');
  await button(editor, 'System').hover();
  await expect(tip(editor)).toHaveText('System');
  await editor.drawing.hover({ position: { x: 500, y: 100 } });
  await expect(tip(editor)).toBeHidden();
});

test('the browser shows no tip of its own, and screen readers get the shortcut', async ({ editor }) => {
  await editor.open('');
  await expect(editor.page.locator('#toolbar [title]')).toHaveCount(0);
  await expect(button(editor, 'Select')).toHaveAttribute('aria-keyshortcuts', 'V');
  await expect(button(editor, 'Connect')).toHaveAttribute('aria-keyshortcuts', 'L');
  await expect(button(editor, 'Select')).toHaveAccessibleDescription(/drag the background/);
  await expect(button(editor, 'More types')).toHaveAccessibleDescription('All types');
  await expect(tip(editor)).toHaveAttribute('aria-hidden', 'true');
});

test('beside its button, over no other one, and it stays while the pointer goes over it', async ({ editor }) => {
  await editor.open('');
  const person = button(editor, 'Person');
  await person.hover();
  const t = await tip(editor).boundingBox(),
    p = await person.boundingBox();
  expect(t.x).toBeGreaterThan(p.x + p.width);
  for (const other of await editor.page.locator('#toolbar button').all())
    expect(overlap(t, await other.boundingBox())).toBe(false);
  await editor.page.mouse.move(t.x + t.width / 2, t.y + t.height / 2, { steps: 20 });
  await expect(tip(editor)).toHaveText('Person');
  await editor.page.mouse.move(t.x + t.width + 40, t.y);
  await expect(tip(editor)).toBeHidden();
});

test('it shows with the focus of the keyboard, and Esc closes it and still goes up a level', async ({ editor }) => {
  await editor.open('a = system "A" {\n  b = web "B"\n}\n');
  await editor.enter('A');
  await editor.generic();
  await button(editor, 'Hand').focus();
  await editor.page.keyboard.press('ArrowDown');
  await expect(button(editor, 'Connect')).toBeFocused();
  await expect(tip(editor)).toHaveText('ConnectL');
  await editor.page.keyboard.press('ArrowDown');
  await expect(tip(editor)).toHaveText('Toolbar types: Cloud-agnostic');
  await editor.page.keyboard.press('ArrowDown');
  await expect(tip(editor)).toHaveText('Person');
  await editor.page.keyboard.press('Escape');
  await expect(tip(editor)).toBeHidden();
  await expect.poll(() => editor.level()).toBe('Overview');
});

test('one Esc closes the list of types, also with the mouse resting on a tool', async ({ editor }) => {
  await editor.open('');
  await button(editor, 'More types').click();
  await button(editor, 'Person').hover();
  await expect(tip(editor)).toHaveText('Person');
  await editor.page.keyboard.press('Escape');
  await expect(editor.page.locator('#types')).toBeHidden();
  // the focus is back on More types, and the tip is now its own
  await expect(tip(editor)).toHaveText('More typesA');
});

test('the shortcut of a tool closes the tip', async ({ editor }) => {
  await editor.open('');
  await editor.page.locator('#drawing').focus();
  for (const key of ['v', 'h', 'l']) {
    await button(editor, 'Person').hover();
    await expect(tip(editor)).toBeVisible();
    await editor.page.keyboard.press(key);
    await expect(tip(editor)).toBeHidden();
    await editor.page.mouse.move(0, 0);
  }
});

test('the mouse passing over another tool gives the tip back to the focused one', async ({ editor }) => {
  await editor.open('');
  await button(editor, 'Hand').focus();
  await editor.page.keyboard.press('ArrowDown');
  await button(editor, 'Person').hover();
  await expect(tip(editor)).toHaveText('Person');
  await editor.page.mouse.move(1300, 450);
  await expect(tip(editor)).toHaveText('ConnectL');
});

for (const [width, height] of [
  [1200, 420],
  [1200, 500],
  [390, 800],
  [320, 700],
])
  test(`by the arrows, every button shows its name, at ${width} x ${height}`, async ({ editor }) => {
    const { page } = editor;
    await editor.open('');
    // on a phone, with the drawing only: with the code below it, Tab would stop in the code before the toolbar
    if (width <= 860) await editor.hideCode();
    await page.setViewportSize({ width, height });
    await editor.painted();
    const names = await page
      .locator('#toolbar button:visible')
      .evaluateAll(l => l.map(b => (b.getAttribute('aria-label') || b.textContent) + (b.getAttribute('aria-keyshortcuts') || '')));
    await page.locator('#toolbar button').first().focus();
    await page.keyboard.press('Shift+Tab');
    for (const [i, name] of names.entries()) {
      await page.keyboard.press(i ? 'ArrowDown' : 'Tab');
      // the scroll of the toolbar, if any, comes after the focus
      await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
      expect(await tip(editor).textContent()).toBe(name);
      await expect(tip(editor)).toBeVisible();
    }
  });

test('the tip goes with its button when the window changes size', async ({ editor }) => {
  const { page } = editor;
  await editor.open('');
  await editor.hideCode();
  await button(editor, 'Select').focus();
  for (let i = 0; i < 20 && !(await button(editor, 'Person').evaluate(b => b === document.activeElement)); i++)
    await page.keyboard.press('ArrowDown');
  await expect(tip(editor)).toHaveText('Person');
  await page.setViewportSize({ width: 700, height: 800 });
  // the toolbar lies down: the tip is under its button
  await expect
    .poll(async () => {
      const [t, b] = [await tip(editor).boundingBox(), await button(editor, 'Person').boundingBox()];
      return [Math.round(t.y - b.y - b.height), Math.abs(t.x + t.width / 2 - b.x - b.width / 2) < 2];
    })
    .toEqual([8, true]);
});

test('the tip of More types does not stay over its list', async ({ editor }) => {
  await editor.open('');
  await button(editor, 'More types').hover();
  await expect(tip(editor)).toBeVisible();
  await button(editor, 'More types').click();
  await expect(editor.page.locator('#types')).toBeVisible();
  await expect(tip(editor)).toBeHidden();
  await button(editor, 'More types').hover();
  await expect(tip(editor)).toBeHidden();
});

test.describe('in Portuguese', () => {
  test.use({ locale: 'pt-BR' });
  test('the names of the tools', async ({ page }) => {
    await page.goto(pathToFileURL(path.join(TOOL, 'editor.html')).href);
    await page.getByRole('button', { name: 'Pessoa', exact: true }).hover();
    await expect(page.locator('#tip')).toHaveText('Pessoa');
    await page.getByRole('button', { name: 'Selecionar', exact: true }).hover();
    await expect(page.locator('#tip')).toHaveText('SelecionarV');
  });
});

test.describe('by touch', () => {
  test.use({ viewport: { width: 390, height: 800 }, hasTouch: true });

  const finger = async (editor, name) => {
    // the toolbar of a narrow screen may have to scroll to it
    await button(editor, name).scrollIntoViewIfNeeded();
    const b = await button(editor, name).boundingBox(),
      cdp = await editor.page.context().newCDPSession(editor.page),
      send = (type, touchPoints) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints });
    return {
      down: () => send('touchStart', [{ x: b.x + b.width / 2, y: b.y + b.height / 2 }]),
      up: () => send('touchEnd', []),
    };
  };

  // only runFor moves the clock: a finger is held for 500 ms, and the time that the test itself takes is not of it
  const stopClock = async page => {
    await page.clock.install();
    await page.clock.pauseAt(await page.evaluate(() => Date.now() + 60_000));
  };

  test('a long press on More types with its list open closes the list', async ({ editor }) => {
    await editor.open('');
    await stopClock(editor.page);
    const f = await finger(editor, 'More types'),
      list = editor.page.locator('#types');
    await f.down();
    await f.up();
    await expect(list).toBeVisible();
    await f.down();
    await editor.page.clock.runFor(600);
    await f.up();
    await expect(list).toBeHidden();
  });

  test('a held finger shows the name and adds nothing; a quick tap adds', async ({ editor }) => {
    await editor.open('');
    await stopClock(editor.page);
    const f = await finger(editor, 'System');
    await f.down();
    await editor.page.clock.runFor(400);
    await expect(tip(editor)).toBeHidden();
    await editor.page.clock.runFor(200);
    await expect(tip(editor)).toHaveText('System');
    const t = await tip(editor).boundingBox(),
      b = await button(editor, 'System').boundingBox();
    expect(t.y).toBeGreaterThan(b.y + b.height);
    expect(t.x).toBeGreaterThanOrEqual(0);
    expect(t.x + t.width).toBeLessThanOrEqual(390);
    await f.up();
    await expect(tip(editor)).toBeHidden();
    await editor.page.clock.runFor(500);
    expect(await editor.text()).toBe('');
    await button(editor, 'System').tap();
    await expect(editor.code).toHaveValue(/system/);
    await expect(tip(editor)).toBeHidden();
  });
});
