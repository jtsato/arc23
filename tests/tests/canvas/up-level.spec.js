// The button that goes up one level: beside Select, outside the toolbar, and only inside a level.
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { test, expect, TOOL } from '../../helpers.js';

const URL = pathToFileURL(path.join(TOOL, 'editor.html')).href;

const NESTED = `shop = system "Shop" {
  api = service "API" {
    core = component "Core"
    rules = component "Rules"
    core -> rules
  }
  db = database "Base"
  api -> db
}
bank = system "Bank" {
  desk = service "Desk"
}
shop -> bank
`;
const up = page => page.locator('#up-level');
const deep = async editor => {
  await editor.open(NESTED);
  await editor.enter('Shop');
  await editor.enter('API');
  await editor.waitDrawing();
  await expect(up(editor.page)).toBeVisible();
};
const apart = (a, b) => a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y;
const middle = b => b.y + b.height / 2;

test('each click goes up one level, and the button is not on the Overview', { tag: '@browsers' }, async ({ editor }) => {
  const { page } = editor;
  await editor.open(NESTED);
  await expect(up(page)).toHaveCount(1);
  await expect(up(page)).toBeHidden();
  await editor.enter('Shop');
  await editor.enter('API');
  await up(page).click();
  await expect.poll(() => editor.level()).toBe('Overview > Shop');
  await expect(up(page)).toBeVisible();
  await up(page).click();
  await expect.poll(() => editor.level()).toBe('Overview');
  await expect(up(page)).toBeHidden();
  await page.goBack();
  await expect.poll(() => editor.level()).toBe('Overview > Shop');
  await expect(up(page)).toBeVisible();
});

test('two quick clicks go up two levels', async ({ editor }) => {
  await deep(editor);
  await up(editor.page).dblclick();
  await expect.poll(() => editor.level()).toBe('Overview');
});

test('it keeps the tool, and closes More types', async ({ editor }) => {
  const { page } = editor;
  await deep(editor);
  await editor.button('Connect').click();
  await up(page).click();
  await expect.poll(() => editor.level()).toBe('Overview > Shop');
  await expect(editor.button('Connect')).toHaveAttribute('aria-pressed', 'true');
  await editor.button('More types').click();
  await expect(page.locator('#types')).toBeVisible();
  // the list opens over the button: from there it is pressed with the keyboard
  await up(page).focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('#types')).toBeHidden();
  await expect.poll(() => editor.level()).toBe('Overview');
});

test('with a box selected, one click closes the panel, keeps what was typed and goes up', { tag: '@browsers' }, async ({ editor }) => {
  await deep(editor);
  await editor.select('Core');
  await editor.panel.locator('#box-title').fill('Kernel');
  await up(editor.page).click();
  await expect.poll(() => editor.level()).toBe('Overview > Shop');
  await expect(editor.panel).toBeHidden();
  expect(await editor.text()).toContain('component "Kernel"');
  await editor.enter('API');
  await expect(editor.box('Kernel')).toBeVisible();
  await expect(editor.panel).toBeHidden();
});

const METADATA = NESTED.replace('"Core"', '"Core" {\n      metadata {\n        team: "A"\n        zone: "B"\n      }\n    }');

test('a valid key being typed is written, and one that cannot be waits in its box, with a warning', { tag: '@browsers' }, async ({ editor }) => {
  const { page } = editor;
  await editor.open(METADATA);
  await editor.enter('Shop');
  await editor.enter('API');
  await editor.select('Core');
  const row = name => editor.panel.locator(`.metadata-summary[data-key="${name}"]`),
    key = editor.panel.locator('.metadata-key');
  await row('team').click();
  await key.fill('squad');
  await up(page).click();
  await expect.poll(() => editor.level()).toBe('Overview > Shop');
  expect(await editor.text()).toContain('squad: "A"');
  await expect(editor.toast).toBeHidden();
  await editor.enter('API');
  await editor.select('Core');
  await row('zone').click();
  await key.fill('9 bad');
  const before = await editor.text();
  await up(page).click();
  await expect.poll(() => editor.level()).toBe('Overview > Shop');
  expect(await editor.text()).toBe(before);
  await expect(page.locator('#notice')).toHaveAttribute('data-type', 'warning');
  await expect(editor.toast).toContainText('"9 bad" cannot be a key');
  await expect(editor.toast).toContainText('kept in "Core"');
  await editor.enter('API');
  await editor.select('Core');
  await expect(key).toHaveValue('9 bad');
  await expect(editor.panel.locator('.metadata-note.error')).toBeVisible();
});

test('the values of a new row with no key wait too', async ({ editor }) => {
  const { page } = editor;
  await deep(editor);
  await editor.select('Core');
  await editor.panel.locator('.metadata-add').click();
  await editor.panel.locator('.metadata-value').fill('Payments');
  await up(page).click();
  await expect.poll(() => editor.level()).toBe('Overview > Shop');
  await expect(page.locator('#notice')).toHaveAttribute('data-type', 'warning');
  await expect(editor.toast).toContainText('needs a key');
  await editor.enter('API');
  await editor.select('Core');
  await expect(editor.panel.locator('.metadata-value')).toHaveValue('Payments');
  await editor.panel.locator('.metadata-key').fill('area');
  await editor.panel.locator('.metadata-key').press('Enter');
  expect(await editor.text()).toContain('area: "Payments"');
});

test('a new box takes the name of the title being typed', async ({ editor }) => {
  await deep(editor);
  await editor.button('API Gateway').click();
  await editor.panel.locator('#box-title').fill('Audit');
  await up(editor.page).click();
  await expect.poll(() => editor.level()).toBe('Overview > Shop');
  expect(await editor.text()).toMatch(/audit = \w+ "Audit"/);
});

for (const key of ['Enter', 'Space'])
  test(`Tab reaches it, and ${key} goes up one level with the focus on the box left`, { tag: '@browsers' }, async ({ editor }) => {
    const { page } = editor;
    await deep(editor);
    await editor.box('Core').click(await editor.point('Core'));
    await expect(editor.panel).toBeVisible();
    await page.locator('#tools button:not(:disabled)').last().focus();
    for (let i = 0; i < 4 && !(await up(page).evaluate(b => b === document.activeElement)); i++) await page.keyboard.press('Tab');
    await expect(up(page)).toBeFocused();
    expect(await up(page).evaluate(b => [getComputedStyle(b).outlineStyle, getComputedStyle(b).outlineWidth])).toEqual(['solid', '2px']);
    // held down, it is still one level
    for (let i = 0; i < 4; i++) await page.keyboard.down(key);
    await page.keyboard.up(key);
    await expect(editor.box('API')).toBeFocused();
    await editor.waitDrawing();
    expect(await editor.level()).toBe('Overview > Shop');
    await expect(editor.panel).toBeHidden();
  });

test('a click with the mouse leaves the focus on the box left, with no ring', { tag: '@browsers' }, async ({ editor }) => {
  const { page } = editor;
  await editor.open(NESTED);
  await editor.enter('Shop');
  await up(page).click();
  await expect(up(page)).toBeHidden();
  await expect(editor.box('Shop')).toBeFocused();
  await expect(page.locator('.focus-ring')).toHaveCount(0);
  await page.keyboard.press('Enter');
  await expect.poll(() => editor.level()).toBe('Overview > Shop');
});

test('when it hides by itself, the focus on it goes to the drawing', { tag: '@browsers' }, async ({ editor }) => {
  const { page } = editor;
  await editor.open(NESTED);
  await editor.enter('Shop');
  await up(page).focus();
  await page.goBack();
  await expect(up(page)).toBeHidden();
  await expect(editor.box('Shop')).toBeFocused();
});

test('it follows a level that leaves the text, and one that undo brings back', async ({ editor }) => {
  const { page } = editor;
  await editor.open('solo = system "Solo"\nother = system "Other"\n');
  await editor.box('Solo').focus();
  await page.keyboard.press('Enter');
  await expect(up(page)).toBeVisible();
  await editor.select('Solo');
  await page.keyboard.press('Delete');
  await expect.poll(() => editor.level()).toBe('Overview');
  await expect(up(page)).toBeHidden();
  await editor.undo();
  await expect(up(page)).toBeHidden();
  await editor.write(NESTED);
  await editor.enter('Bank');
  await expect(up(page)).toBeVisible();
  await editor.write('other = system "Other"\n');
  await expect(up(page)).toBeHidden();
});

test('with only the code on the screen it is not there', async ({ editor }) => {
  await deep(editor);
  await editor.button('Code only').click();
  await expect(up(editor.page)).toBeHidden();
  await editor.button('Diagram only').click();
  await editor.painted();
  await expect(up(editor.page)).toBeVisible();
});

test('a connection may end on a box that is under it', async ({ editor }) => {
  const { page } = editor;
  await editor.open(NESTED.replace('    core -> rules\n', ''));
  await editor.enter('Shop');
  await editor.enter('API');
  const button = await up(page).boundingBox(),
    core = await editor.box('Core').boundingBox(),
    from = [core.x + core.width / 2, core.y + core.height + 60];
  // moves the drawing until the box is under the button
  await page.mouse.move(...from);
  await page.mouse.down({ button: 'right' });
  await page.mouse.move(
    from[0] + button.x + 20 - core.x - core.width / 2,
    from[1] + button.y + 20 - core.y - core.height / 2,
    { steps: 5 },
  );
  await page.mouse.up({ button: 'right' });
  await editor.button('Connect').click();
  const now = await editor.box('Rules').boundingBox();
  await page.mouse.move(now.x + now.width / 2, now.y + now.height / 2);
  await page.mouse.down();
  await page.mouse.move(button.x + 20, button.y + 20, { steps: 8 });
  await page.mouse.up();
  await expect.poll(() => editor.text()).toContain('rules -> core');
  expect(await editor.level()).toBe('Overview > Shop > API');
  // and it answers again
  await page.keyboard.press('Escape');
  await up(page).click();
  await expect.poll(() => editor.level()).toBe('Overview > Shop');
});

test.describe('with the movement', () => {
  test.use({ contextOptions: { reducedMotion: 'no-preference' } });
  test('two quick clicks go up two levels, and the focus follows', async ({ editor }) => {
    await deep(editor);
    await up(editor.page).dblclick();
    await expect.poll(() => editor.level()).toBe('Overview');
    await expect(up(editor.page)).toBeHidden();
    await expect(editor.box('Shop')).toBeFocused();
  });
  test('the second click from the first level does nothing more', async ({ editor }) => {
    await editor.open(NESTED);
    await editor.enter('Shop');
    await up(editor.page).dblclick();
    await expect.poll(() => editor.level()).toBe('Overview');
    await editor.waitDrawing();
    expect(await editor.level()).toBe('Overview');
    await expect(editor.panel).toBeHidden();
    await expect(editor.box('Shop')).toBeFocused();
  });
});

const MANY = (inside = '', outside = '') =>
  `${outside}s = system "Large" {\n${Array.from({ length: 30 }, (_, i) => `  s${i} = service "Service ${i}"\n`).join('')}}\n${inside}`;
for (const style of ['sketch', 'c4', 'c4-classic'])
  for (const [what, text, width, height] of [
    ['a part', MANY(), 900, 600],
    // in Sketch this one is clear by itself
    ['a person', MANY('a -> s.s0\n', 'a = person "Person"\n'), 1440, 900],
  ])
    test(`a fitted drawing keeps ${what} clear of it: ${style}`, async ({ editor }) => {
      const { page } = editor;
      await page.setViewportSize({ width, height });
      await editor.open(text, { style });
      await editor.button('Diagram only').click();
      await editor.painted();
      await editor.box('Large').focus();
      await page.keyboard.press('Enter');
      await expect(up(page)).toBeVisible();
      await editor.painted();
      const button = await up(page).boundingBox(),
        boxes = await page.locator('#drawing .n').evaluateAll(l =>
          l.map(e => {
            const { x, y, width, height } = e.getBoundingClientRect();
            return { x, y, width, height };
          }),
        );
      expect(boxes.length).toBeGreaterThanOrEqual(30);
      expect(boxes.filter(b => !apart(button, b))).toEqual([]);
    });

for (const [width, height] of [
  [320, 640],
  [360, 740],
  [1440, 900],
])
  test.describe(`the second of a quick pair, at ${width} px`, () => {
    test.use({ viewport: { width, height } });
    const inShop = async editor => {
      const { page } = editor;
      await editor.open(NESTED);
      await editor.button('Diagram only').click();
      await editor.painted();
      await editor.box('Shop').focus();
      await page.keyboard.press('Enter');
      await expect(up(page)).toBeVisible();
      const b = await up(page).boundingBox();
      return [b.x + b.width / 2, b.y + b.height / 2];
    };
    const nothingElse = async editor => {
      await editor.waitDrawing();
      expect(await editor.level()).toBe('Overview');
      await expect(up(editor.page)).toBeHidden();
      await expect(editor.page.locator('#types')).toBeHidden();
      await expect(editor.panel).toBeHidden();
      await expect(editor.box('Shop')).toBeFocused();
    };
    test('a double click', { tag: '@browsers' }, async ({ editor }) => {
      const at = await inShop(editor);
      await editor.page.mouse.dblclick(...at);
      await nothingElse(editor);
      // a deliberate click there is heard, and so is a key
      if (width < 400) {
        await editor.page.mouse.click(...at);
        await expect(editor.page.locator('#types')).toBeVisible();
      }
    });
    test('a key right after the click is heard', async ({ editor }) => {
      await editor.page.mouse.click(...(await inShop(editor)));
      await editor.page.keyboard.press('Enter');
      await expect.poll(() => editor.level()).toBe('Overview > Shop');
    });
    for (const reducedMotion of ['reduce', 'no-preference'])
      test.describe(`with the finger, ${reducedMotion}`, () => {
        test.use({ hasTouch: true, isMobile: true, contextOptions: { reducedMotion } });
        test('two taps', async ({ editor }) => {
          const at = await inShop(editor);
          await editor.waitDrawing();
          await editor.page.touchscreen.tap(...at);
          await editor.page.waitForTimeout(280);
          await editor.page.touchscreen.tap(...at);
          await nothingElse(editor);
        });
      });
  });

test('a message and the panels stay clear of it', async ({ editor }) => {
  const { page } = editor;
  await deep(editor);
  for (const [width, height] of [[1440, 900], [900, 700], [390, 844]]) {
    if (width <= 860) await editor.hideCode();
    await page.setViewportSize({ width, height });
    await editor.painted();
    await editor.select('Core');
    await page.keyboard.press('Control+s');
    const notice = page.locator('#notice');
    await expect(notice).toBeVisible();
    const button = await up(page).boundingBox();
    expect(apart(button, await notice.boundingBox()), `the message at ${width}`).toBe(true);
    expect(apart(button, await editor.panel.boundingBox()), `the panel at ${width}`).toBe(true);
    await page.locator('#notice-close').click();
    await editor.panel.getByRole('button', { name: 'Close' }).click();
  }
});

test('in high contrast it has a border', async ({ editor }) => {
  await editor.page.emulateMedia({ forcedColors: 'active' });
  await deep(editor);
  const look = await up(editor.page).evaluate(b => {
    const s = getComputedStyle(b);
    return [s.borderTopStyle, s.borderTopWidth, s.borderTopColor !== s.backgroundColor, s.color !== s.backgroundColor];
  });
  expect(look).toEqual(['solid', '1px', true, true]);
});

test('Esc keeps its order: the tool, the selection, and only then the level', async ({ editor }) => {
  const { page } = editor;
  await deep(editor);
  await editor.select('Core');
  await up(page).focus();
  await page.keyboard.press('Escape');
  await expect(editor.panel).toBeHidden();
  expect(await editor.level()).toBe('Overview > Shop > API');
  await editor.button('Connect').click();
  await up(page).focus();
  await page.keyboard.press('Escape');
  await expect(editor.button('Select')).toHaveAttribute('aria-pressed', 'true');
  expect(await editor.level()).toBe('Overview > Shop > API');
  await up(page).focus();
  await page.keyboard.press('Escape');
  await expect.poll(() => editor.level()).toBe('Overview > Shop');
});

test('the tip of Select leaves the way to the button free', async ({ editor }) => {
  const { page } = editor;
  await deep(editor);
  await editor.button('Select').hover();
  const tip = page.locator('#tip');
  await expect(tip).toBeVisible();
  const [t, u] = [await tip.boundingBox(), await up(page).boundingBox()];
  expect(apart(t, u)).toBe(true);
  await page.mouse.move(u.x + u.width / 2, u.y + u.height / 2, { steps: 12 });
  await expect(tip).toBeHidden();
  await page.mouse.down();
  await page.mouse.up();
  await expect.poll(() => editor.level()).toBe('Overview > Shop');
});

for (const [locale, name] of [
  ['en-US', 'Go up one level'],
  ['pt-BR', 'Subir um nível'],
])
  test.describe(locale, () => {
    test.use({ locale });
    test('its name, its shortcut and its tip', async ({ editor }) => {
      const { page } = editor;
      await page.goto(URL);
      await page.locator('#screen-both').click();
      await editor.code.fill(NESTED);
      await editor.waitDrawing();
      await editor.drawing.locator('.n').first().focus();
      await page.keyboard.press('Enter');
      await expect(up(page)).toBeVisible();
      await expect(up(page)).toHaveAccessibleName(name);
      await expect(up(page)).toHaveAttribute('title', `${name} (Esc)`);
      expect((await up(page).textContent()).trim()).toBe('');
      await expect(up(page).locator('svg')).toHaveCount(1);
    });
  });

for (const [width, height] of [
  [1440, 900],
  // so low that undo and redo leave the column
  [1440, 480],
  [700, 844],
  [390, 844],
  [320, 640],
])
  test(`its place in every cloud and theme, at ${width} x ${height}`, async ({ editor }) => {
    const { page } = editor;
    await deep(editor);
    if (width <= 860) await editor.hideCode();
    await page.setViewportSize({ width, height });
    await editor.painted();
    for (const cloud of ['', 'aws', 'azure', 'gcp']) {
      await page.locator('#cloud').click();
      await page.locator(`#clouds [data-cloud="${cloud}"]`).click();
      await page.mouse.move(0, 0);
      for (let theme = 0; theme < 2; theme++) {
        await page.locator('#theme').click();
        await editor.painted();
        const [bar, select, button, canvas] = await Promise.all(
            [page.locator('#toolbar'), editor.button('Select'), up(page), page.locator('#canvas')].map(l => l.boundingBox()),
          );
        expect([button.width, button.height]).toEqual([40, 40]);
        // on the line of Select, at its right and out of the toolbar
        expect(Math.abs(middle(button) - middle(select))).toBeLessThanOrEqual(1);
        expect(button.x).toBeGreaterThanOrEqual(bar.x + bar.width + 4);
        expect(button.x - bar.x - bar.width).toBeLessThanOrEqual(12);
        expect(button.x + button.width).toBeLessThanOrEqual(canvas.x + canvas.width);
        for (const other of ['#history', '#legend', '#controls'])
          if (await page.locator(other).isVisible()) expect(apart(button, await page.locator(other).boundingBox()), other).toBe(true);
        // the last button of the toolbar still fits
        await expect(editor.button('More types')).toBeInViewport({ ratio: 1 });
        const [color, back] = await up(page).evaluate(b => [getComputedStyle(b).color, getComputedStyle(b).backgroundColor]);
        expect(color).not.toBe(back);
      }
    }
    await up(page).click();
    await expect.poll(() => editor.level()).toBe('Overview > Shop');
  });

test.describe('with the finger', () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });
  test('a tap goes up one level', async ({ editor }) => {
    const { page } = editor;
    await editor.open(NESTED);
    await editor.box('Shop').focus();
    await page.keyboard.press('Enter');
    await expect(up(page)).toBeVisible();
    await up(page).tap();
    await expect.poll(() => editor.level()).toBe('Overview');
    await expect(up(page)).toBeHidden();
  });
});
