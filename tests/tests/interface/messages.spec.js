// The messages over the drawing, or over the code when it is alone: their place, look, icon and time, and the button that closes them.
import { test, expect, waitDrawing } from '../../helpers.js';

const EDGE = 12;
const model = (...lines) => lines.join('\n') + '\n';
const LONG = 'A connection “Payments and refunds” → “Notifications” is now “Payments” → “Notifications of the customer”. ';

const card = e => e.page.locator('#notice');
const closeButton = e => e.page.getByRole('button', { name: /^(Close message|Fechar aviso)$/ });
// one of the messages, by its type, without doing what brings it
const say = (e, type, text, lasts) =>
  e.page.evaluate(([type, text, lasts]) => Arc23.editor.toast(type, () => text, lasts), [type, text, lasts]);
// the distances of the message to the drawing area and to what is around it
const place = e =>
  e.page.evaluate(() => {
    const at = q => {
      const x = document.querySelector(q);
      return x && x.getClientRects().length ? x.getBoundingClientRect() : null;
    };
    const n = at('#notice'),
      c = at('#canvas'),
      t = at('#toolbar'),
      p = at('#panel'),
      k = at('#change-cloud');
    return {
      top: n.top - c.top,
      right: c.right - n.right,
      height: n.height,
      width: n.width,
      center: (n.left + n.right) / 2 - (c.left + c.right) / 2,
      inside: n.left >= c.left && n.right <= c.right && n.bottom <= c.bottom,
      toPanel: p && p.left - n.right,
      toCloud: k && k.left - n.right,
      overToolbar: n.left < t.right && n.right > t.left && n.top < t.bottom && n.bottom > t.top,
      toolbarBottom: t.bottom - c.top,
    };
  });

test.beforeEach(({ page }) => page.setViewportSize({ width: 1440, height: 900 }));

test('a message is in the top right corner of the drawing, in one line with the width of its text', async ({ editor }) => {
  await editor.open(model('a = service "A"'));
  for (const screen of ['both', 'diagram only']) {
    if (screen === 'diagram only') await editor.hideCode();
    await say(editor, 'info', 'Short');
    const short = await place(editor);
    await say(editor, 'info', LONG);
    const long = await place(editor);
    for (const p of [short, long]) {
      expect(p.top).toBeCloseTo(EDGE, 0);
      expect(p.right).toBeCloseTo(EDGE, 0);
      expect(p.center).toBeGreaterThan(0);
      expect(p.overToolbar).toBe(false);
    }
    expect(short.height).toBeCloseTo(46, 0);
    expect(short.width).toBeLessThan(160);
    if (screen === 'diagram only') expect(long.height).toBeCloseTo(46, 0);
    expect(long.width).toBeGreaterThan(short.width + 300);
  }
});

test('a message stays beside Properties, which open and close with it on the screen', async ({ editor }) => {
  await editor.open(model('a = service "A"', 'b = service "B"', 'a -> b "Uses"'));
  await editor.useSelect();
  await say(editor, 'info', 'Short');
  expect((await place(editor)).right).toBeCloseTo(EDGE, 0);
  await editor.select('A');
  expect(await place(editor)).toMatchObject({ toPanel: EDGE, top: EDGE, height: 46 });
  // the divider and the window
  await editor.page.evaluate(() => document.querySelector('main').style.setProperty('--code-width', '700px'));
  expect(await place(editor)).toMatchObject({ toPanel: EDGE, height: 46, overToolbar: false });
  await editor.page.setViewportSize({ width: 1280, height: 800 });
  await say(editor, 'info', LONG);
  const long = await place(editor);
  expect(long).toMatchObject({ toPanel: EDGE, overToolbar: false, inside: true });
  expect(long.height).toBeGreaterThan(46);
  await say(editor, 'info', 'Short');
  await editor.page.getByRole('button', { name: 'Close panel' }).click();
  expect((await place(editor)).right).toBeCloseTo(EDGE, 0);
});

test('a message stays beside the panel of Change cloud, also with Properties open', async ({ editor }) => {
  await editor.open(model('wide = bigtable "Events"', 'api = cloudrun "API"'));
  await editor.page.locator('#menu-button').click();
  await editor.page.locator('#menu-cloud').click();
  await editor.page.getByRole('menuitem', { name: 'AWS' }).click();
  await expect(editor.page.locator('#change-cloud')).toBeVisible();
  await say(editor, 'info', 'Short');
  expect(await place(editor)).toMatchObject({ toCloud: EDGE, top: EDGE, height: 46 });
  await editor.useSelect();
  await editor.select('API');
  await say(editor, 'info', 'Short');
  const both = await place(editor);
  expect(both.toCloud).toBeGreaterThanOrEqual(EDGE - 0.5);
  expect(both.overToolbar).toBe(false);
});

test('a message never covers the toolbar, whatever the room', async ({ editor }) => {
  await editor.open(model('a = service "A"'));
  await editor.useSelect();
  await editor.select('A');
  for (const [width, code] of [[1440, '75%'], [900, '75%'], [900, '20%'], [1024, '40%'], [720, '40%'], [390, '40%'], [320, '40%']]) {
    if (width <= 860) await editor.hideCode();
    await editor.page.setViewportSize({ width, height: 800 });
    await editor.page.evaluate(w => document.querySelector('main').style.setProperty('--code-width', w), code);
    for (const text of ['Short', LONG]) {
      await say(editor, 'info', text);
      const p = await place(editor);
      expect(p, `${width} ${code} ${text}`).toMatchObject({ overToolbar: false });
      expect(p.right, `${width} ${code}`).toBeGreaterThanOrEqual(EDGE - 0.5);
    }
  }
});

test('on a narrow screen a message is below the toolbar, at the right', async ({ editor }) => {
  await editor.page.setViewportSize({ width: 390, height: 800 });
  await editor.open(model('a = service "A"'));
  await editor.hideCode();
  await say(editor, 'done', 'Short');
  const p = await place(editor);
  expect(p.right).toBeCloseTo(EDGE, 0);
  expect(p.top - p.toolbarBottom).toBeCloseTo(8, 0);
  expect(p.height).toBeCloseTo(46, 0);
  await say(editor, 'done', LONG);
  expect(await place(editor)).toMatchObject({ inside: true, overToolbar: false });
});

const COLORS = {
  info: ['rgb(20, 103, 184)', 'rgb(109, 179, 242)'],
  tip: ['rgb(255, 208, 46)', 'rgb(255, 219, 77)'],
  done: ['rgb(35, 128, 58)', 'rgb(95, 202, 120)'],
  warning: ['rgb(242, 161, 0)', 'rgb(255, 181, 46)'],
  error: ['rgb(196, 32, 43)', 'rgb(255, 123, 123)'],
};

test('each type has its own icon and color, in both themes, and only the text is read', async ({ editor }) => {
  await editor.open(model('a = service "A"'));
  const drawings = new Set();
  for (const dark of [0, 1]) {
    if (dark) await editor.page.evaluate(() => (document.documentElement.dataset.theme = 'dark'));
    for (const [type, colors] of Object.entries(COLORS)) {
      await say(editor, type, 'Message');
      const shape = card(editor).locator('#notice-icon .shape');
      await expect(shape).toHaveCSS('fill', colors[dark]);
      if (type === 'tip') await expect(shape).toHaveCSS('stroke', dark ? colors[1] : 'rgb(168, 123, 0)');
      drawings.add(await card(editor).locator('#notice-icon').innerHTML());
    }
  }
  expect(drawings.size).toBe(5);
  await expect(card(editor).locator('#notice-icon svg')).toHaveAttribute('aria-hidden', 'true');
  // the live region has the text and nothing else, so the button is not read with it
  const live = card(editor).getByRole('status');
  await expect(live).toHaveText('Message');
  expect(await live.evaluate(x => x.children.length)).toBe(0);
  await expect(card(editor).locator('[role="status"], [aria-live]')).toHaveCount(1);
});

test('what the person does shows a message of its type', async ({ editor }) => {
  await editor.open(model('a = service "A"', 'p = person "Person"', 'p -> a "Uses"'));
  const type = t => expect(card(editor)).toHaveAttribute('data-type', t);
  await editor.page.locator('#drawing').focus();
  await editor.page.keyboard.press('Shift+2');
  await type('tip');
  await editor.box('Person').focus();
  await editor.page.keyboard.press('Enter');
  await expect(editor.toast).toHaveText('Nothing inside');
  await type('info');
  await editor.page.locator('#direction').click();
  await type('done');
  await editor.page.locator('#file').setInputFiles({ name: 'x.arc', mimeType: 'text/plain', buffer: Buffer.from('a\0b') });
  await expect(editor.toast).toContainText('Could not read');
  await type('error');
  await editor.write('a = nothing "A"');
  await waitDrawing(editor.page);
  await editor.page.locator('#organize').click();
  await expect(editor.toast).toContainText('Fix line 1');
  await type('warning');
});

test('a message leaves after 8 seconds, and waits with the pointer or the focus on it', async ({ editor }) => {
  await editor.page.clock.install();
  await editor.open(model('a = service "A"'));
  const { page } = editor;
  await page.mouse.move(5, 5);
  await page.clock.pauseAt(Date.now() + 60000);
  await say(editor, 'done', 'Message');
  await page.clock.runFor(7900);
  await expect(card(editor)).toBeVisible();
  await page.clock.runFor(200);
  await expect(card(editor)).toBeHidden();

  await say(editor, 'done', 'Message');
  await page.clock.runFor(5000);
  await editor.toast.hover();
  await page.clock.runFor(20000);
  await expect(card(editor)).toBeVisible();
  // a new one under the pointer waits too
  await say(editor, 'info', 'Another message');
  await page.clock.runFor(20000);
  await expect(card(editor)).toBeVisible();
  await page.mouse.move(5, 5);
  await page.clock.runFor(7900);
  await expect(card(editor)).toBeVisible();
  await page.clock.runFor(200);
  await expect(card(editor)).toBeHidden();

  await say(editor, 'done', 'Message');
  await closeButton(editor).focus();
  await page.clock.runFor(20000);
  await expect(card(editor)).toBeVisible();
  await page.locator('#menu-button').focus();
  await page.clock.runFor(8100);
  await expect(card(editor)).toBeHidden();

  // the ones that say what to do now stay
  await editor.button('Connect').click();
  await page.mouse.move(5, 5);
  await page.clock.runFor(60000);
  await expect(editor.toast).toHaveText('Click the source element, then the target element.');
});

test('the X closes a message at once, and the focus goes back to where it was', async ({ editor }) => {
  await editor.open(model('a = service "A"'));
  const { page } = editor,
    focused = () => page.evaluate(() => document.activeElement.id);
  await editor.code.focus();
  await say(editor, 'error', 'Message');
  await closeButton(editor).click();
  await expect(card(editor)).toBeHidden();
  expect(await focused()).toBe('source');
  for (const key of ['Enter', 'Space']) {
    await say(editor, 'error', 'Message');
    await page.locator('#help').focus();
    // after the buttons of the drawing, by Tab
    await page.keyboard.press('Tab');
    expect(await focused()).toBe('notice-close');
    await page.keyboard.press(key);
    await expect(card(editor)).toBeHidden();
    expect(await focused()).toBe('help');
  }
  // where it was is gone: the drawing
  await say(editor, 'error', 'Message');
  await page.evaluate(() => {
    const x = document.body.appendChild(document.createElement('button'));
    x.focus();
    document.getElementById('notice-close').focus();
    x.remove();
  });
  await page.keyboard.press('Enter');
  expect(await focused()).toBe('drawing');
});

test('the X says what it does in Portuguese too', async ({ editor }) => {
  await editor.open(model('a = service "A"'));
  await say(editor, 'info', 'Message');
  await expect(closeButton(editor)).toHaveAccessibleName('Close message');
  await editor.page.evaluate(() => Arc23.editor.setLanguage('pt'));
  await expect(closeButton(editor)).toHaveAccessibleName('Fechar aviso');
});

test('during a drag the message has no X and does not take the pointer', async ({ editor }) => {
  await editor.open(model('a = service "A"', 'b = service "B"', 'a -> b "Uses"'));
  await editor.hideCode();
  const b = await editor.box('B').boundingBox();
  const seen = await editor.drag(editor.box('A'), b.x + b.width / 2, b.y + b.height + 60, async () => ({
    type: await card(editor).getAttribute('data-type'),
    close: await closeButton(editor).count(),
    pointer: await card(editor).evaluate(x => getComputedStyle(x).pointerEvents),
    height: (await place(editor)).height,
  }));
  expect(seen).toEqual({ type: 'tip', close: 0, pointer: 'none', height: 46 });
  // the answer to the drop is a message like the others
  await expect(card(editor)).toHaveAttribute('data-type', 'done');
  await expect(closeButton(editor)).toBeVisible();
});

test('with Connect, a box under the message takes the click and the end of a drag', async ({ editor }) => {
  await editor.open(model('a = service "A"', 'b = service "B"'));
  await editor.hideCode();
  const { page } = editor;
  await editor.button('Connect').click();
  // the box goes under the message, and then under its X
  const under = q =>
    page.evaluate(q => {
      const { state, setView } = Arc23.editor,
        n = state.scene.nodes.find(n => n.id === 'b'),
        d = document.getElementById('drawing').getBoundingClientRect(),
        r = document.querySelector(q).getBoundingClientRect(),
        k = state.view[2] / d.width,
        [w, h] = [r.left + r.width / 2 - d.left, r.top + r.height / 2 - d.top];
      setView([n.x + 100 - w * k, n.y + 50 - h * k, state.view[2], state.view[3]]);
      return [r.left + r.width / 2, r.top + r.height / 2];
    }, q);
  await page.mouse.click(...(await under('#toast')));
  await expect(editor.toast).toHaveText('Now click the element that “B” uses.');
  await editor.button('Connect').click();
  await editor.button('Connect').click();
  const at = await under('#notice-close');
  const a = await editor.box('A').boundingBox();
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await page.mouse.down();
  await page.mouse.move(...at, { steps: 6 });
  await page.mouse.up();
  await expect.poll(() => editor.text()).toContain('a -> b');
});

test('in high contrast the message has a border and its icon the color of the text', async ({ editor }) => {
  await editor.page.emulateMedia({ forcedColors: 'active' });
  await editor.open(model('a = service "A"'));
  await say(editor, 'warning', 'Message');
  const [fill, color, mark, back] = await card(editor).evaluate(x => {
    const of = q => getComputedStyle(q ? x.querySelector(q) : x);
    return [of('.shape').fill, of('').color, of('.mark').stroke, of('').backgroundColor];
  });
  expect(fill).toBe(color);
  expect(mark).toBe(back);
  await expect(card(editor)).toHaveCSS('border-top-width', '1px');
});

const codeOnly = async e => {
  await e.button('Code only').click();
  await expect(e.drawing).toBeHidden();
};
// the distances of the message to the area of the code, which starts below the bar of Format code
const placeInCode = e =>
  e.page.evaluate(() => {
    const [n, c, head] = ['#notice', '#code-panel .code', '#code-head'].map(q => document.querySelector(q).getBoundingClientRect());
    return {
      // in a narrow window the panel has a line at the top
      top: Math.abs(n.top - c.top - 12) <= 1 ? 12 : n.top - c.top,
      right: Math.round(c.right - n.right),
      inside: n.width > 0 && n.left >= c.left && n.right <= c.right && n.bottom <= c.bottom,
      overHead: n.top < head.bottom,
    };
  });
const IN_CODE = { top: EDGE, right: EDGE, inside: true, overHead: false };

test('with only the code, each type shows in the top right corner of the code, with the look it has over the drawing @browsers', async ({ editor }) => {
  await editor.open(model('a = service "A"'));
  await editor.hideCode();
  const look = () =>
    card(editor).evaluate(x => {
      const css = (e, keys) => keys.map(k => getComputedStyle(e)[k]),
        r = x.getBoundingClientRect();
      return {
        size: [Math.round(r.width), Math.round(r.height)],
        card: css(x, ['color', 'backgroundColor', 'borderTopColor', 'borderRadius', 'boxShadow', 'fontSize']),
        icon: css(x.querySelector('.shape'), ['fill', 'stroke']),
        drawing: x.querySelector('#notice-icon').innerHTML,
      };
    });
  const looks = async () => {
    const all = {};
    for (const dark of [false, true]) {
      await editor.page.evaluate(dark => (document.documentElement.dataset.theme = dark ? 'dark' : 'light'), dark);
      for (const type of Object.keys(COLORS)) {
        await say(editor, type, 'Message');
        await expect(card(editor)).toBeVisible();
        all[type + dark] = await look();
      }
    }
    return all;
  };
  const overDrawing = await looks();
  await codeOnly(editor);
  expect(await looks()).toEqual(overDrawing);
  expect(await placeInCode(editor)).toEqual(IN_CODE);
  // of all that is over the drawing, only the message shows
  expect(await editor.page.evaluate(() => [...document.querySelectorAll('#canvas > *')].filter(x => x.getClientRects().length).map(x => x.id))).toEqual(['notice']);
});

test('with only the code, a message fits in every window and leaves Format code free', async ({ editor }) => {
  await editor.open(model('a = service "A"', 'b = service "B"'));
  // the panel open in the drawing takes no room here
  await editor.useSelect();
  await editor.select('A');
  await codeOnly(editor);
  for (const [width, height] of [[1440, 900], [860, 700], [390, 800], [320, 640], [390, 330]]) {
    await editor.page.setViewportSize({ width, height });
    for (const text of ['Short', LONG]) {
      await say(editor, 'info', text);
      expect(await placeInCode(editor), `${width} ${height} ${text}`).toEqual(IN_CODE);
    }
    await editor.button('Format code').click({ trial: true });
  }
});

test('with only the code, a message leaves after the same 8 seconds, and takes nothing from who types', async ({ editor }) => {
  await editor.page.clock.install();
  await editor.open(model('a = service "A"'));
  await codeOnly(editor);
  const { page } = editor;
  await editor.code.focus();
  await page.mouse.move(5, 5);
  await page.clock.pauseAt(Date.now() + 60000);
  await say(editor, 'done', 'Message');
  await expect(editor.code).toBeFocused();
  await page.clock.runFor(7900);
  await expect(card(editor)).toBeVisible();
  await page.clock.runFor(200);
  await expect(card(editor)).toBeHidden();
  await say(editor, 'done', 'Message');
  await editor.toast.hover();
  await page.clock.runFor(20000);
  await expect(card(editor)).toBeVisible();
  await page.mouse.move(5, 5);
  await page.clock.runFor(8100);
  await expect(card(editor)).toBeHidden();
});

test('a message goes with the change of screen, keeps its time and is not read again @browsers', async ({ editor }) => {
  await editor.page.clock.install();
  await editor.open(model('a = service "A"'));
  const { page } = editor;
  await page.mouse.move(5, 5);
  await page.clock.pauseAt(Date.now() + 60000);
  await say(editor, 'done', 'Message');
  await page.evaluate(() => {
    window.changes = 0;
    new MutationObserver(all => window.changes += all.length).observe(document.getElementById('notice'), {
      childList: true,
      characterData: true,
      attributeFilter: ['hidden'],
      subtree: true,
    });
  });
  const overDrawing = { top: EDGE, inside: true };
  await page.clock.runFor(2000);
  await codeOnly(editor);
  expect(await placeInCode(editor)).toEqual(IN_CODE);
  await page.clock.runFor(2000);
  await editor.button('Side by side').click();
  expect(await place(editor)).toMatchObject(overDrawing);
  await editor.button('Code only').click();
  expect(await placeInCode(editor)).toEqual(IN_CODE);
  await editor.button('Diagram only').click();
  expect(await place(editor)).toMatchObject(overDrawing);
  await editor.button('Code only').click();
  await page.clock.runFor(3900);
  await expect(card(editor)).toBeVisible();
  expect(await page.evaluate(() => window.changes)).toBe(0);
  await page.clock.runFor(200);
  await expect(card(editor)).toBeHidden();
});

test('with only the code, the X is the stop after the code and gives the focus back to it', async ({ editor }) => {
  await editor.open(model('a = service "A"'));
  await codeOnly(editor);
  const { page } = editor;
  await editor.code.focus();
  await say(editor, 'error', 'Message');
  await closeButton(editor).click();
  await expect(card(editor)).toBeHidden();
  await expect(editor.code).toBeFocused();
  for (const key of ['Enter', 'Space']) {
    await say(editor, 'error', 'Message');
    await page.keyboard.press('Escape');
    await page.keyboard.press('Tab');
    await expect(closeButton(editor)).toBeFocused();
    await page.keyboard.press(key);
    await expect(card(editor)).toBeHidden();
    await expect(editor.code).toBeFocused();
  }
  // where it was is in the drawing, which is hidden: the code
  await editor.button('Side by side').click();
  await say(editor, 'error', 'Message');
  await page.locator('#help').focus();
  await page.keyboard.press('Tab');
  await expect(closeButton(editor)).toBeFocused();
  await page.evaluate(() => Arc23.editor.setScreen('code'));
  await expect(closeButton(editor)).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(editor.code).toBeFocused();
});

test('with only the code, what the person does shows its message, and undo takes it away', async ({ editor }) => {
  await editor.open(model('a = service "A"'));
  await codeOnly(editor);
  // not write, which would bring the drawing back
  await editor.code.fill('a = nothing "A"');
  await waitDrawing(editor.page);
  await editor.button('Format code').click();
  await expect(editor.toast).toBeVisible();
  await expect(card(editor)).toHaveAttribute('data-type', 'warning');
  await editor.code.focus();
  await editor.page.keyboard.press('Control+z');
  await expect(card(editor)).toBeHidden();
  await expect(editor.drawing).toBeHidden();
  await expect(editor.code).toHaveValue(/service/);
});

test('with only the code, the wheel over a message rolls the code and leaves the drawing as it was', async ({ editor }) => {
  await editor.open(model(...Array.from({ length: 80 }, (_, i) => `a${i} = service "A${i}"`)));
  await codeOnly(editor);
  await editor.code.evaluate(x => (x.scrollTop = 0));
  await say(editor, 'info', LONG);
  const view = () => editor.page.evaluate(() => Arc23.editor.state.view.join());
  const before = await view();
  await editor.toast.hover();
  await editor.page.mouse.wheel(0, 200);
  await expect.poll(() => editor.code.evaluate(x => x.scrollTop)).toBeGreaterThan(100);
  expect(await view()).toBe(before);
});

test('with only the code, the message keeps its border in high contrast', async ({ editor }) => {
  await editor.page.emulateMedia({ forcedColors: 'active' });
  await editor.open(model('a = service "A"'));
  await codeOnly(editor);
  await say(editor, 'warning', 'Message');
  await expect(card(editor)).toBeVisible();
  await expect(card(editor)).toHaveCSS('border-top-width', '1px');
  expect(await placeInCode(editor)).toEqual(IN_CODE);
});
