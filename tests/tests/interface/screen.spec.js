// What people see and use around the diagram: hand, code, path, legend, direction and shortcuts.
import { test, expect, model, STYLES, TOOL, titleOf } from '../../helpers.js';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const PAGE = pathToFileURL(path.join(TOOL, 'editor.html')).href;

const S =
  's = system "Shop" {\n  a = web "Site"\n  b = database "Database"\n  a -> b "Reads"\n}\nu = person "Customer"\nu -> s.a "Uses"\n';
const width = v => +v.split(' ')[2];
const viewOf = editor => editor.drawing.getAttribute('viewBox');
const pull = async (editor, target, dx, dy) => {
  const b = await target.boundingBox(),
    m = editor.page.mouse;
  await m.move(b.x + b.width / 2, b.y + b.height * 0.3);
  await m.down();
  await m.move(b.x + b.width / 2 + dx, b.y + b.height * 0.3 + dy, { steps: 5 });
  await m.up();
};
const click = async (editor, title) => editor.box(title).click(await editor.point(title));

test('with the hand, a click on an empty box or an arrow does nothing, and dragging moves the screen', async ({ editor }) => {
  await editor.open(S);
  await editor.useHand();
  await expect(editor.button('Select')).toHaveAttribute('aria-pressed', 'false');
  await click(editor, 'Customer');
  await expect(editor.panel).toBeHidden();
  expect(await editor.level()).toBe('Overview');
  await editor.arrow('u', 's').locator('.hit-path').click({ force: true });
  await expect(editor.panel).toBeHidden();
  const v = await viewOf(editor);
  await pull(editor, editor.box('Customer'), 90, 60);
  expect(await viewOf(editor)).not.toBe(v);
  expect(await editor.text()).toBe(S);
  await editor.enter('Shop');
  expect(await editor.level()).toBe('Overview > Shop');
});

test('the hand and Select turn on, with the button and with H and V, and the hand clears the selection', async ({ editor }) => {
  await editor.open(S);
  const b = editor.button('Select');
  for (const [hand, select] of [
    [() => editor.button('Hand').click(), () => b.click()],
    [() => editor.page.keyboard.press('h'), () => editor.page.keyboard.press('v')],
  ]) {
    await editor.page.evaluate(() => document.activeElement.blur());
    await hand();
    await expect(b).toHaveAttribute('aria-pressed', 'false');
    await select();
    await expect(b).toHaveAttribute('aria-pressed', 'true');
    await click(editor, 'Shop');
    await expect(editor.panel).toBeVisible();
    await editor.page.evaluate(() => document.activeElement.blur());
    await hand();
    await expect(b).toHaveAttribute('aria-pressed', 'false');
    await expect(editor.panel).toBeHidden();
    await select();
  }
});

test('Esc: clears the selection and then goes up a level with Select on, and on the Overview the hand goes back to Select', async ({
  editor,
}) => {
  await editor.open(S);
  await editor.enter('Shop');
  await editor.select('Site');
  const escape = () => editor.page.keyboard.press('Escape'),
    b = editor.button('Select');
  await escape();
  await expect(editor.panel).toBeHidden();
  await expect(b).toHaveAttribute('aria-pressed', 'true');
  await escape();
  await expect.poll(() => editor.level()).toBe('Overview');
  await expect(b).toHaveAttribute('aria-pressed', 'true');
  await editor.useHand();
  await expect(b).toHaveAttribute('aria-pressed', 'false');
  await escape();
  await expect(b).toHaveAttribute('aria-pressed', 'true');
  expect(await editor.level()).toBe('Overview');
});

// what is open closes first, and so does Connect; the code field and Backspace do not go up
test('Esc inside a level: Connect, the menus, the dialogs and the code field come before going up', async ({ editor }) => {
  await editor.open(S);
  await editor.enter('Shop');
  await editor.useSelect();
  const page = editor.page,
    escape = () => page.keyboard.press('Escape'),
    stays = async () => expect(await editor.level()).toBe('Overview > Shop');
  await page.locator('#toolbar [data-tool=connect]').click();
  await escape();
  await expect(editor.button('Connect')).toHaveAttribute('aria-pressed', 'false');
  await stays();
  await editor.useSelect();
  await editor.button('Menu').click();
  await escape();
  await expect(editor.button('Menu')).toHaveAttribute('aria-expanded', 'false');
  await stays();
  await page.keyboard.press('?');
  await escape();
  await expect(page.locator('#shortcuts')).toBeHidden();
  await stays();
  await editor.code.focus();
  await escape();
  await stays();
  await editor.code.blur();
  await page.keyboard.press('Backspace');
  await stays();
  await expect(editor.button('Select')).toHaveAttribute('aria-pressed', 'true');
  await escape();
  await expect.poll(() => editor.level()).toBe('Overview');
});

// with Select on, holding the space bar gives the hand
test('holding the space bar gives the hand, and releasing it goes back to Select with the same selection', async ({
  editor,
}) => {
  await editor.open(S);
  await editor.select('Shop');
  const b = editor.button('Select'),
    cv = editor.page.locator('#canvas'),
    k = editor.page.keyboard,
    v0 = await viewOf(editor);
  await editor.page.evaluate(() => document.activeElement.blur());
  await k.down('Space');
  await expect(cv).toHaveClass(/hand/);
  await pull(editor, editor.box('Customer'), 80, 50);
  const v1 = await viewOf(editor);
  expect(v1).not.toBe(v0);
  expect(await editor.text()).toBe(S);
  await expect(editor.panel.getByLabel('Title')).toHaveValue('Shop');
  await k.up('Space');
  await expect(cv).toHaveClass(/select/);
  await expect(b).toHaveAttribute('aria-pressed', 'true');
  const v2 = await viewOf(editor);
  await pull(editor, editor.box('Customer'), 40, 40);
  expect(await viewOf(editor), 'with Select, dragging a box does not move the screen').toBe(v2);
  // right after a click on Select, the button has the focus: the space bar must not press it
  await editor.write(S);
  await editor.useHand();
  await b.click();
  await k.down('Space');
  await expect(cv).toHaveClass(/hand/);
  await k.up('Space');
  await expect(b).toHaveAttribute('aria-pressed', 'true');
  // releasing it in the middle of a drag does not move the box
  const c = await editor.box('Customer').boundingBox(),
    m = editor.page.mouse;
  await k.down('Space');
  await m.move(c.x + 30, c.y + 30);
  await m.down();
  await m.move(c.x + 60, c.y + 60, { steps: 3 });
  await k.up('Space');
  await m.move(c.x + 160, c.y + 160, { steps: 3 });
  await m.up();
  expect(await editor.text()).toBe(S);
});

// a click does not leave the focus on the box, or the space bar would open its properties
test('with the hand, clicking a box and pressing the space bar opens nothing', async ({ editor }) => {
  await editor.open(S);
  await editor.useHand();
  await click(editor, 'Customer');
  await editor.page.keyboard.press('Space');
  await expect(editor.panel).toBeHidden();
  await expect(editor.button('Select')).toHaveAttribute('aria-pressed', 'false');
  await expect(editor.page.locator('#canvas')).toHaveClass(/hand/);
  await editor.useSelect();
  await editor.page.keyboard.press('Escape');
  await editor.page.keyboard.down('Space');
  await pull(editor, editor.box('Shop'), 50, 30);
  await editor.page.keyboard.up('Space');
  await expect(editor.panel).toBeHidden();
  expect(await editor.text()).toBe(S);
});

test('the space bar still writes in the fields and presses the button for whoever uses Tab', async ({ editor }) => {
  await editor.open('a = web "A"\n');
  await editor.select('A');
  await editor.panel.getByLabel('Title').fill('One');
  await editor.page.keyboard.press('Space');
  await editor.page.keyboard.type('two');
  expect(await editor.lines()).toEqual(['a = web "One two"']);
  await editor.button('Menu').focus();
  await editor.page.keyboard.press('Tab');
  await editor.page.keyboard.press('Shift+Tab');
  await expect(editor.button('Menu')).toBeFocused();
  await editor.page.keyboard.press('Space');
  await expect(editor.button('Menu')).toHaveAttribute('aria-expanded', 'true');
});

test('adding turns Select on, and the keyboard selects a box from the hand', async ({ editor }) => {
  await editor.open(S);
  await editor.generic();
  await editor.useHand();
  await editor.button('Service').click();
  await expect(editor.panel).toBeVisible();
  await expect(editor.button('Select')).toHaveAttribute('aria-pressed', 'true');
  await editor.page.keyboard.press('Escape');
  await editor.page.keyboard.press('Escape');
  await editor.useHand();
  await editor.box('Customer').focus();
  await editor.page.keyboard.press('Control+Enter');
  await expect(editor.panel.getByLabel('Title')).toHaveValue('Customer');
});

test('single screen modes fill the narrow viewport and split keeps diagram above code', async ({ editor }) => {
  await editor.page.setViewportSize({ width: 390, height: 900 });
  await editor.open(S);
  const main = editor.page.locator('main'),
    canvas = editor.page.locator('#canvas'),
    code = editor.page.locator('#code-panel'),
    full = async locator => {
      const [item, area] = await Promise.all([locator.boundingBox(), main.boundingBox()]);
      expect(item.width).toBeCloseTo(area.width, 0);
      expect(item.height).toBeGreaterThan(area.height - 5);
    };
  await editor.button('Code only').click();
  await full(code);
  await editor.button('Diagram only').click();
  await full(canvas);
  await editor.button('Side by side').click();
  const [diagram, panel, area] = await Promise.all([canvas.boundingBox(), code.boundingBox(), main.boundingBox()]);
  expect(diagram.y).toBeLessThan(panel.y);
  expect(diagram.width).toBeCloseTo(area.width, 0);
  expect(panel.width).toBeCloseTo(area.width, 0);
  expect(diagram.height).toBeCloseTo(area.height / 2, 0);
  expect(panel.height).toBeCloseTo(area.height / 2, 0);
});

test('three screen modes, with Ctrl+B cycling and code-only returning to the split', async ({ editor }) => {
  await editor.open(S);
  const mode = name => editor.button(name);
  await mode('Code only').click();
  await expect(editor.drawing).toBeHidden();
  await mode('Side by side').click();
  await expect(editor.drawing).toBeVisible();
  await editor.page.keyboard.press('Control+b');
  await expect(editor.code).toBeHidden();
  await expect(mode('Diagram only')).toHaveAttribute('aria-pressed', 'true');
  await editor.page.keyboard.press('Control+b');
  await expect(editor.code).toBeVisible();
  await expect(mode('Side by side')).toHaveAttribute('aria-pressed', 'true');
  await mode('Code only').click();
  await editor.page.keyboard.press('Control+b');
  await expect(mode('Side by side')).toHaveAttribute('aria-pressed', 'true');
  expect(await editor.text()).toBe(S);
});

test('path: ancestors navigate and the current level is marked @browsers', async ({ editor }) => {
  await editor.open(model('three-levels'));
  await editor.enter('Digital bank');
  await editor.enter('Accounts');
  const nav = editor.page.getByRole('navigation', { name: 'Levels' }), steps = nav.locator('.level-step');
  await expect(steps).toHaveText(['Three levels', 'Digital bank', 'Accounts']);
  await expect(steps.first()).toHaveAccessibleName('Overview: Three levels');
  await expect(steps.last()).toHaveAttribute('aria-current', 'page');
  const color = l => l.evaluate(e => getComputedStyle(e).color),
    title = await color(editor.page.getByRole('heading', { level: 1 }));
  expect(await color(steps.first())).not.toBe(title);
  expect(await color(steps.last())).toBe(title);
  await nav.getByRole('button', { name: 'Digital bank', exact: true }).click();
  await expect.poll(() => editor.level()).toBe('Overview > Digital bank');
  await nav.getByRole('button', { name: 'Overview: Three levels' }).click();
  await expect.poll(() => editor.level()).toBe('Overview');
});

test('the zoom keys keep the middle of the drawing, and fit and selection reveal it from code only @browsers', async ({ editor }) => {
  await editor.page.setViewportSize({ width: 1440, height: 900 });
  await editor.open(model('three-levels'));
  await editor.select('Digital bank');
  const selectedIds = await editor.page.evaluate(() => Arc23.editor.selectedIds());
  const width = async () => Number((await editor.drawing.getAttribute('viewBox')).split(/\s+/)[2]);
  const shortcut = async key => {
    await editor.page.evaluate(() => {
      window.hiddenDrawingObserved = new Promise(resolve => {
        const drawing = document.getElementById('drawing');
        const observer = new ResizeObserver(() => {
          if (!drawing.clientWidth || !drawing.clientHeight) { observer.disconnect(); resolve(); }
        });
        observer.observe(drawing);
      });
    });
    await editor.button('Code only').click();
    await editor.page.evaluate(() => window.hiddenDrawingObserved);
    await expect.poll(() => editor.drawing.evaluate(e => e.clientWidth)).toBe(0);
    await editor.page.keyboard.press(key);
    await expect(editor.button('Side by side'), key).toHaveAttribute('aria-pressed', 'true');
    await expect(editor.drawing, key).toBeVisible();
    await expect.poll(() => editor.drawing.getAttribute('viewBox'), { message: key }).not.toMatch(/NaN|Infinity/);
    expect(await editor.page.evaluate(() => Arc23.editor.selectedIds()), key).toEqual(selectedIds);
  };
  const distanceFromTarget = target => editor.page.evaluate(target => {
    const e = Arc23.editor, view = e.state.view;
    let expected;
    if (target === 'fit') expected = e.fitView();
    else {
      const n = e.sceneBox(e.selectedIds()[0]), [w, h] = e.sizeOf(n);
      expected = e.frameView([n.x - 40, n.y - 40, w + 80, h + 80], !document.getElementById('panel').hidden && !e.isNarrow(), 2);
    }
    return Math.max(...view.map((v, i) => Math.abs(v - expected[i])));
  }, target);
  const geometry = selection => editor.page.evaluate(selection => {
    const drawing = document.querySelector('#drawing'), d = drawing.getBoundingClientRect(),
      toolbar = document.querySelector('#toolbar').getBoundingClientRect(),
      panel = document.querySelector('#panel').getBoundingClientRect(),
      legend = document.querySelector('#legend').getBoundingClientRect(),
      elements = selection ? [drawing.querySelector('.n[data-id="bank"]')] : [...drawing.querySelectorAll('.n, .g')],
      rects = elements.map(e => e.getBoundingClientRect()),
      bounds = { left: Math.min(...rects.map(r => r.left)), right: Math.max(...rects.map(r => r.right)), top: Math.min(...rects.map(r => r.top)), bottom: Math.max(...rects.map(r => r.bottom)) },
      free = { left: toolbar.right + 4, right: panel.left, top: d.top + 10, bottom: legend.top - 8 };
    return { bounds, free };
  }, selection);
  const expectGeometry = async selection => {
    // Measure the painted SVG groups and actual controls, not the editor's framing calculations.
    const message = selection ? 'selected box in the free area' : 'all painted content in the free area';
    await expect.poll(async () => {
      const { bounds: b, free: f } = await geometry(selection);
      return Math.max(f.left - b.left, b.right - f.right, f.top - b.top, b.bottom - f.bottom);
    }, { message }).toBeLessThan(2);
    await expect.poll(async () => {
      const { bounds: b, free: f } = await geometry(selection);
      return Math.max(Math.abs((b.left + b.right - f.left - f.right) / 2),
        Math.abs((b.top + b.bottom - f.top - f.bottom) / 2));
    }, { message: `${message}, centred` }).toBeLessThan(12);
  };
  const view = () => editor.page.evaluate(() => [...Arc23.editor.state.view]);
  const centre = v => [v[0] + v[2] / 2, v[1] + v[3] / 2];
  const expectCentre = (before, after) => centre(before).forEach((v, i) => expect(centre(after)[i]).toBeCloseTo(v, 2));
  let before = await view();
  // from code only, these three are of the browser: canvas/keyboard.spec.js
  const { keyboard } = editor.page;
  await keyboard.press('Control+0');
  await expect.poll(async () => Math.abs(await width() - await editor.drawing.evaluate(e => e.clientWidth))).toBeLessThan(1);
  expectCentre(before, await view());
  before = await view();
  await keyboard.press('Control+=');
  await expect.poll(async () => Math.abs(await width() - before[2] * 0.8)).toBeLessThan(1);
  expectCentre(before, await view());
  before = await view();
  await keyboard.press('Control+-');
  await expect.poll(async () => Math.abs(await width() - before[2] * 1.25)).toBeLessThan(1);
  expectCentre(before, await view());
  await shortcut('Shift+Digit2');
  await expect.poll(() => distanceFromTarget('selection')).toBeLessThan(1);
  await expectGeometry(true);
  const selected = await width();
  await shortcut('Shift+Digit1');
  await expect.poll(() => distanceFromTarget('fit')).toBeLessThan(1);
  await expectGeometry(false);
  expect(await width()).toBeGreaterThan(selected * 1.05);
  await editor.page.setViewportSize({ width: 1200, height: 850 });
  await shortcut('Shift+Digit2');
  await expect.poll(() => distanceFromTarget('selection')).toBeLessThan(1);
  await expectGeometry(true);
  await shortcut('Shift+Digit1');
  await expect.poll(() => distanceFromTarget('fit')).toBeLessThan(1);
  await expectGeometry(false);
});

test('rapid mode and zoom commands settle on the last command, and real resize still rebuilds @browsers', async ({ editor }) => {
  await editor.page.setViewportSize({ width: 1440, height: 900 });
  await editor.open(model('three-levels'));
  await editor.select('Digital bank');
  const ids = await editor.page.evaluate(() => Arc23.editor.selectedIds());
  await editor.button('Code only').click();
  await editor.page.keyboard.press('Control+0');
  await editor.page.keyboard.press('Control+=');
  await editor.page.keyboard.press('Shift+Digit1');
  await expect(editor.button('Side by side')).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(() => editor.page.evaluate(() => {
    const e = Arc23.editor;
    return Math.max(...e.state.view.map((v, i) => Math.abs(v - e.fitView()[i])));
  })).toBeLessThan(1);
  expect(await editor.page.evaluate(() => Arc23.editor.selectedIds())).toEqual(ids);
  const before = await editor.drawing.evaluate(e => e.clientWidth);
  await editor.page.setViewportSize({ width: 1200, height: 850 });
  await expect.poll(() => editor.drawing.evaluate(e => e.clientWidth)).not.toBe(before);
  await expect.poll(() => editor.page.evaluate(() => {
    const e = Arc23.editor;
    return Math.max(...e.state.view.map((v, i) => Math.abs(v - e.state.scene.bounds[i])));
  })).toBeLessThan(1);
  expect(await editor.page.evaluate(() => Arc23.editor.selectedIds())).toEqual(ids);
});

test('breadcrumb navigation from code only reveals the diagram without saving a new preference @browsers', async ({ editor }) => {
  await editor.open(model('three-levels'));
  await editor.enter('Digital bank');
  await editor.enter('Accounts');
  await editor.button('Code only').click();
  await editor.page.locator('#levels .level-step').nth(1).click();
  await expect(editor.button('Side by side')).toHaveAttribute('aria-pressed', 'true');
  await expect(editor.drawing).toBeVisible();
  await expect.poll(() => editor.level()).toBe('Overview > Digital bank');
  expect(await editor.page.evaluate(() => localStorage.getItem('screen-mode-v1'))).toBe('code');
});

test('style and level menus close when opening another menu or clicking outside @browsers', async ({ editor }) => {
  await editor.open(model('three-levels'));
  await editor.enter('Digital bank');
  await editor.enter('Accounts');
  const styles = editor.page.locator('#style-menu'), levels = editor.page.locator('#level-menu');
  await editor.page.locator('#style-button').click();
  await expect(styles).toBeVisible();
  await editor.page.locator('.level-more').click();
  await expect(levels).toBeVisible();
  await expect(styles).toBeHidden();
  await expect(editor.page.locator('#style-button')).toHaveAttribute('aria-expanded', 'false');
  await expect(editor.page.locator('.level-more')).toHaveAttribute('aria-expanded', 'true');
  await editor.page.locator('#style-button').click();
  await expect(levels).toBeHidden();
  await expect(editor.page.locator('.level-more')).toHaveAttribute('aria-expanded', 'false');
  await expect(styles).toBeVisible();
  await expect(editor.page.locator('#style-button')).toHaveAttribute('aria-expanded', 'true');
  await editor.page.locator('#menu-button').click();
  await expect(styles).toBeHidden();
  await expect(editor.page.locator('#style-button')).toHaveAttribute('aria-expanded', 'false');
  await expect(editor.page.locator('#menu')).toBeVisible();
  await expect(editor.page.locator('#menu-button')).toHaveAttribute('aria-expanded', 'true');
  await editor.page.keyboard.press('Escape');
  await editor.page.locator('#style-button').focus();
  await editor.page.keyboard.press('Enter');
  await expect(styles).toBeVisible();
  await editor.page.locator('#menu-button').focus();
  await editor.page.keyboard.press('Enter');
  await expect(styles).toBeHidden();
  await expect(editor.page.locator('#menu')).toBeVisible();
});

for (const [name, triggerSelector, menuSelector] of [
  ['style', '#style-button', '#style-menu'],
  ['siblings', '#levels .level-more', '#level-menu'],
]) {
  test(`second click closes the ${name} menu and restores focus @browsers`, async ({ editor }) => {
    await editor.open(model('three-levels'));
    await editor.enter('Digital bank');
    await editor.enter('Accounts');
    const trigger = editor.page.locator(triggerSelector), menu = editor.page.locator(menuSelector);
    await trigger.click();
    await expect(menu).toBeVisible();
    await expect(trigger).toHaveAttribute('aria-expanded', 'true');
    await expect(menu.locator('[aria-checked="true"]')).toBeFocused();
    await trigger.click();
    await expect(menu).toBeHidden();
    await expect(trigger).toHaveAttribute('aria-expanded', 'false');
    await expect(trigger).toBeFocused();
    await trigger.click();
    await editor.page.locator('#find').click();
    await expect(menu).toBeHidden();
    await expect(trigger).toHaveAttribute('aria-expanded', 'false');
  });
}

test.describe('touch and pointer cancellation', () => {
  test.use({ hasTouch: true });
  for (const [name, triggerSelector, menuSelector] of [
    ['style', '#style-button', '#style-menu'],
    ['siblings', '#levels .level-more', '#level-menu'],
  ]) {
    test(`touch toggles ${name} and cancelled or secondary pointers do not toggle it @browsers`, async ({ editor }) => {
      await editor.open(model('three-levels'));
      await editor.enter('Digital bank');
      await editor.enter('Accounts');
      const trigger = editor.page.locator(triggerSelector), menu = editor.page.locator(menuSelector);
      const pointer = (type, options) => trigger.evaluate((el, args) => el.dispatchEvent(new PointerEvent(args.type, { bubbles: true, cancelable: true, ...args.options })), { type, options });
      expect(await pointer('pointerdown', { pointerType: 'touch', isPrimary: true, button: 0 })).toBe(true);
      await trigger.tap();
      await expect(menu).toBeVisible();
      await expect(trigger).toHaveAttribute('aria-expanded', 'true');
      expect(await pointer('pointerdown', { pointerType: 'mouse', isPrimary: true, button: 2 })).toBe(true);
      expect(await pointer('pointerdown', { pointerType: 'touch', isPrimary: false, button: 0 })).toBe(true);
      expect(await pointer('pointerdown', { pointerType: 'touch', isPrimary: true, button: 0 })).toBe(true);
      await pointer('pointercancel', { pointerType: 'touch', isPrimary: true, button: 0 });
      expect(await trigger.evaluate(el => el.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true, button: 2 })))).toBe(true);
      expect(await trigger.evaluate(el => el.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true, button: 0 })))).toBe(false);
      await expect(menu).toBeVisible();
      await expect(trigger).toHaveAttribute('aria-expanded', 'true');
      await trigger.tap();
      await expect(menu).toBeHidden();
      await expect(trigger).toHaveAttribute('aria-expanded', 'false');
      await expect(trigger).toBeFocused();
    });
  }
});

for (const [name, triggerSelector, menuSelector, nextSelector] of [
  ['style', '#style-button', '#style-menu', '#theme'],
  ['siblings', '#levels .level-more', '#level-menu', '#find'],
]) {
  for (const key of ['Tab', 'Shift+Tab']) {
    test(`${key} leaves the ${name} menu closed and preserves focus order @browsers`, async ({ editor }) => {
      await editor.page.setViewportSize({ width: 1440, height: 900 });
      await editor.open(model('three-levels'));
      await editor.enter('Digital bank');
      await editor.enter('Accounts');
      const trigger = editor.page.locator(triggerSelector), menu = editor.page.locator(menuSelector);
      await trigger.focus();
      await editor.page.keyboard.press('Enter');
      await expect(menu).toBeVisible();
      await editor.page.keyboard.press(key);
      const destination = editor.page.locator(key === 'Tab' ? nextSelector : triggerSelector);
      await expect(destination).toBeFocused();
      expect(await destination.evaluate(el => el.matches(':focus-visible'))).toBe(true);
      await expect(menu).toBeHidden();
      await expect(trigger).toHaveAttribute('aria-expanded', 'false');
    });
  }
}

test('level siblings are content-bearing, marked and keyboard navigable @browsers', async ({ editor }) => {
  await editor.open(model('three-levels'));
  await editor.enter('Digital bank');
  await editor.enter('Accounts');
  const nav = editor.page.getByRole('navigation', { name: 'Levels' }), trigger = nav.locator('.level-more');
  await expect(trigger).toHaveAttribute('aria-haspopup', 'menu');
  await trigger.focus();
  await editor.page.keyboard.press('Enter');
  const menu = editor.page.locator('#level-menu');
  await expect(menu.getByRole('menuitemradio')).toHaveText(['Accounts', 'Fraud control']);
  await expect(menu.getByRole('menuitemradio', { name: 'Accounts' })).toHaveAttribute('aria-checked', 'true');
  await editor.page.keyboard.press('End');
  await expect(menu.getByRole('menuitemradio', { name: 'Fraud control' })).toBeFocused();
  await editor.page.keyboard.press('Home');
  await expect(menu.getByRole('menuitemradio', { name: 'Accounts' })).toBeFocused();
  await editor.page.keyboard.press('ArrowDown');
  await editor.page.keyboard.press('Escape');
  await expect(trigger).toBeFocused();
  await expect(trigger).toHaveAttribute('aria-expanded', 'false');
  await trigger.click();
  await editor.page.keyboard.press('End');
  await editor.page.keyboard.press('Enter');
  await expect.poll(() => editor.level()).toBe('Overview > Digital bank > Fraud control');
  await expect(nav.locator('[aria-current="page"]')).toHaveText('Fraud control');
  await expect(nav.locator('.level-more')).toBeFocused();
});

test('root siblings follow source order, exclude empty boxes and omit a lone menu @browsers', async ({ editor }) => {
  const text = `title "Systems"
z = system "Zulu" {
 a = service "A"
}
empty = system "Empty"
a = system "Alpha" {
 b = service "B"
}
single = system "Single" {
 only = service "Only" {
  child = component "Child"
 }
}
`;
  await editor.open(text);
  await editor.enter('Zulu');
  const nav = editor.page.locator('#levels');
  await nav.locator('.level-more').click();
  const items = editor.page.locator('#level-menu [role="menuitemradio"]');
  await expect(items).toHaveText(['Zulu', 'Alpha', 'Single']);
  await expect(items.first()).toHaveAttribute('aria-checked', 'true');
  await items.last().click();
  await expect(nav.locator('[aria-current="page"]')).toHaveText('Single');
  await editor.enter('Only');
  await expect(nav.locator('.level-more')).toHaveCount(0);
});

test('untitled heading and overview breadcrumb stay accessible @browsers', async ({ editor }) => {
  await editor.open('a = system "A" {\n b = service "B"\n}\n');
  await expect(editor.page.getByRole('heading', { level: 1 })).toHaveText('Untitled diagram');
  const first = editor.page.locator('#levels .level-step').first();
  await expect(first).toHaveText('Untitled diagram');
  await expect(first).toHaveAccessibleName('Overview: Untitled diagram');
  await expect(first).toHaveAttribute('title', 'Overview: Untitled diagram');
  await editor.enter('A');
  await first.click();
  await expect.poll(() => editor.level()).toBe('Overview');
});

test('menu on the left, before the title, and styles with icon and text', async ({ editor }) => {
  await editor.open(S);
  const x = async l => (await l.boundingBox()).x;
  expect(await x(editor.button('Menu'))).toBeLessThan(await x(editor.page.locator('#levels .level-step').first()));
  await editor.button('Menu').click();
  const m = await editor.page.getByRole('menu', { name: 'Menu' }).boundingBox();
  expect(m.x).toBeGreaterThanOrEqual(0);
  await expect(editor.menuItem(/^Save model/)).toBeVisible();
  await editor.button('Menu').click();
  await editor.page.locator('#style-button').click();
  for (const e of ['Sketch', 'C4 Model']) {
    const item = editor.page.getByRole('menuitemradio', { name: e, exact: true });
    await expect(item.locator('svg')).toBeVisible();
    await expect(item).toHaveText(e);
  }
});

// at each size, with the code open and closed, in the three styles
for (const locale of ['en-US', 'pt-BR'])
  for (const theme of ['light', 'dark'])
    test.describe(`${locale}, ${theme}`, () => {
      test.use({ locale });
      test('the legend breaks a line only when it gets near the group at the right', async ({ page, editor }) => {
        // by their ids: the names of the buttons change with the language
        await page.goto(PAGE);
        await page.locator('#screen-both').click();
        await page.locator('#source').fill(model('digital-bank'));
        await editor.waitDrawing();
        if (theme === 'dark') await page.locator('#theme').click();
        let broken = 0;
        for (const [width, height] of [[1440, 900], [1280, 800], [860, 800], [390, 844]])
          for (const code of [true, false]) {
            await page.setViewportSize({ width, height });
            await page.locator(code ? '#screen-both' : '#screen-diagram').click();
            for (const style of ['sketch', 'c4', 'c4-classic']) {
              await editor.setStyle(style);
              await editor.painted();
              const where = `${width} x ${height}, code: ${code}, ${style}`,
                [legend, controls] = await Promise.all(['#legend', '#controls'].map(i => page.locator(i).boundingBox()));
              // above the group, the legend has the whole width
              if (legend.y + legend.height <= controls.y) continue;
              expect(legend.x + legend.width, where).toBeLessThanOrEqual(controls.x - 8);
              const items = await page.locator('#legend-items > span').evaluateAll(l =>
                  l.map(e => e.getBoundingClientRect().toJSON()),
                ),
                { gap, end } = await page.locator('#legend-items').evaluate(e => ({
                  gap: parseFloat(getComputedStyle(e).columnGap),
                  end: parseFloat(getComputedStyle(e).paddingRight) + parseFloat(getComputedStyle(e.parentElement).paddingRight),
                }));
              // the first item of a line had no room at the end of the line before, in a legend as wide as it can be
              items.forEach((item, i) => {
                if (!i || item.top < items[i - 1].bottom) return;
                broken++;
                expect(Math.abs(legend.x + legend.width - (controls.x - 8)), where).toBeLessThanOrEqual(1);
                expect(items[i - 1].right + gap + item.width + end, where).toBeGreaterThan(legend.x + legend.width);
              });
            }
          }
        expect(broken).toBeGreaterThan(0);
      });
    });

test('the legend follows the size of the group at the right, also when only the group changes', async ({ editor }) => {
  await editor.open(model('digital-bank'), { style: 'c4' });
  const box = i => editor.page.locator(i).boundingBox(),
    space = async () => (await box('#controls')).x - (await box('#legend')).x - (await box('#legend')).width;
  // in other fonts the width of the group is not a whole number: here, by quarters of a pixel
  for (const width of [180, 180.25, 180.5, 180.75]) {
    await editor.page.locator('#zoom-level').evaluate((b, width) => (b.style.width = width + 'px'), width);
    await editor.painted();
    await expect.poll(space, `${width}`).toBeGreaterThanOrEqual(8);
    expect(await space(), `${width}`).toBeLessThan(9);
  }
});

for (const [w, h] of [
  [1440, 900],
  [1366, 650],
  [1280, 800],
  [1280, 600],
  [1000, 700],
])
  test(`fixed legend, below the toolbar and aligned with it, at ${w} x ${h}`, async ({ editor }) => {
    await editor.page.setViewportSize({ width: w, height: h });
    await editor.open(model('store'));
    await editor.enter('Store on GCP');
    const box = i => editor.page.locator(i).boundingBox();
    for (const style of STYLES) {
      await editor.setStyle(style);
      const [b, u, l, z] = await Promise.all(['#toolbar', '#history', '#legend', '#controls'].map(box));
      expect(l.x).toBe(b.x);
      // undo and redo are on the screen, between the toolbar and the legend
      expect(u.x).toBe(b.x);
      expect(b.y).toBeGreaterThanOrEqual(0);
      expect(u.y).toBeGreaterThanOrEqual(b.y + b.height);
      expect(l.y).toBeGreaterThanOrEqual(u.y + u.height);
      expect(l.y + l.height).toBeLessThanOrEqual(h);
      expect(l.x + l.width <= z.x || l.y + l.height <= z.y, 'does not cover the zoom').toBe(true);
    }
    // with the colors in two lines, the name does not shrink and touch the first one
    expect(await editor.page.locator('#legend b').evaluate(b => b.scrollWidth - b.clientWidth)).toBeLessThanOrEqual(0);
    await expect(editor.page.locator('#legend')).toContainText('Legend');
    await expect(editor.page.locator('#legend summary, #legend button')).toHaveCount(0);
    expect(
      await editor.page.locator('#toolbar').evaluate(e => e.scrollHeight - e.clientHeight),
      'the whole toolbar shows',
    ).toBeLessThanOrEqual(0);
  });

test('the toolbar has eleven buttons of types, with App inside Client', async ({ editor }) => {
  await editor.open(S);
  await editor.generic();
  await expect(editor.page.locator('#toolbar [data-kind], #client')).toHaveText([
    'Person',
    'System',
    'Client',
    'Service',
    'Database',
    'Queue',
    'API Gateway',
    'Files',
    'Data Warehouse',
    'NoSQL',
    'External',
  ]);
  await editor.button('Client').click();
  await editor.page.getByRole('menuitem', { name: 'App', exact: true }).click();
  expect(await editor.lines(/= mobile/)).toEqual(['mobileApp = mobile "Mobile app"']);
});

test('the direction button writes direction, switches back, and Clear positions removes it', async ({ editor }) => {
  await editor.open(S);
  await editor.enter('Shop');
  const b = editor.page.locator('#direction'),
    direction = async () => {
      const p = await editor.places();
      return Math.abs(p['s.a'][0] - p['s.b'][0]) > Math.abs(p['s.a'][1] - p['s.b'][1]) ? 'horizontal' : 'vertical';
    };
  const a = await direction(),
    o = a === 'horizontal' ? 'vertical' : 'horizontal';
  await expect(b).toHaveAttribute('title', `Direction: ${a}. Switch to ${o}`);
  await b.click();
  expect(await editor.hints()).toEqual([`direction ${o}`]);
  expect(await direction()).toBe(o);
  expect(await editor.text()).toContain(`{\n  direction ${o}\n`);
  await b.click();
  expect(await editor.hints()).toEqual([`direction ${a}`]);
  expect(await direction()).toBe(a);
  await expect(editor.button('Clear positions')).toHaveAttribute(
    'title',
    /direction and the positions you chose are removed/,
  );
  await editor.autoArrange();
  expect(await editor.text()).toBe(S);
  await editor.undo();
  expect(await editor.hints()).toEqual([`direction ${a}`]);
  await editor.write('title "T"  // note\n' + S);
  await editor.button('Overview: T').click();
  await b.click();
  expect((await editor.lines())[1]).toMatch(/^direction /);
  await editor.write('x = web "X"\n');
  await expect(b).toBeDisabled();
});

// Each line of the list of shortcuts has a proof here. A new shortcut without a proof makes the test fail.
const PROOFS = {
  V: async e => {
    await e.useHand();
    await e.page.keyboard.press('v');
    await expect(e.button('Select')).toHaveAttribute('aria-pressed', 'true');
  },
  H: async e => {
    await e.page.keyboard.press('h');
    await expect(e.button('Hand')).toHaveAttribute('aria-pressed', 'true');
    await expect(e.page.locator('#canvas')).toHaveClass(/hand/);
  },
  L: async e => {
    await e.page.keyboard.press('l');
    await expect(e.button('Connect')).toHaveAttribute('aria-pressed', 'true');
  },
  A: async e => {
    await e.box('Shop').focus();
    await e.page.keyboard.press('a');
    await expect(e.page.getByRole('combobox', { name: 'Search types' })).toBeFocused();
    await e.page.keyboard.press('Escape');
    await expect(e.box('Shop')).toBeFocused();
  },
  Space: async e => {
    await e.select('Shop');
    const v = await viewOf(e);
    await e.page.keyboard.down('Space');
    await pull(e, e.box('Customer'), 60, 40);
    await e.page.keyboard.up('Space');
    expect(await viewOf(e)).not.toBe(v);
    expect(await e.text()).toBe(S);
  },
  'Tools Esc': async e => {
    await e.select('Shop');
    await e.page.keyboard.press('Escape');
    await expect(e.panel).toBeHidden();
  },
  '?': async e => {
    await e.page.keyboard.press('?');
    const d = e.page.getByRole('dialog');
    await expect(d).toBeVisible();
    await e.page.keyboard.press('?');
    await expect(d).toBeHidden();
  },
  // on the name of a domain
  'Editing Enter': async e => {
    await e.write(S + '\ndomain "Sales": s\n');
    await e.drawing.locator('.domain').focus();
    await e.page.keyboard.press('Enter');
    await expect(e.page.getByLabel('Name of the domain')).toHaveValue('Sales');
  },
  Enter: async e => {
    await e.box('Shop').focus();
    await e.page.keyboard.press('Enter');
    await expect.poll(() => e.level()).toBe('Overview > Shop');
  },
  'Ctrl+Space': async e => {
    await e.code.press('Control+End');
    await e.code.press('Control+Space');
    await expect(e.page.getByRole('listbox', { name: 'Suggestions' })).toBeVisible();
  },
  'Alt+Esc': async e => {
    await e.code.press('Control+End');
    await e.code.press('Alt+Escape');
    await expect(e.page.getByRole('listbox', { name: 'Suggestions' })).toBeVisible();
  },
  'Editing Tab': async e => {
    await e.code.press('Control+End');
    await e.code.pressSequentially('svc');
    await e.code.press('Tab');
    expect(await e.lines(/= service "Service"/)).toHaveLength(1);
    // and anywhere else it indents
    await e.code.press('Control+End');
    await e.code.press('Tab');
    expect((await e.text()).endsWith('  ')).toBe(true);
    await expect(e.code).toBeFocused();
  },
  'Shift+Tab': async e => {
    await e.write('  x = web "X"');
    await e.code.press('Shift+Tab');
    expect(await e.text()).toBe('x = web "X"');
    await expect(e.code).toBeFocused();
  },
  'Editing Esc': async e => {
    await e.code.press('Escape');
    await e.code.press('Tab');
    await expect(e.code).not.toBeFocused();
    expect(await e.text()).toBe(S);
  },
  'Ctrl+Enter': async e => {
    await e.box('Shop').focus();
    await e.page.keyboard.press('Control+Enter');
    await expect(e.panel).toBeVisible();
  },
  'Shift+Click': async e => {
    await e.select('Shop');
    await e.box('Customer').click({ ...(await e.point('Customer')), modifiers: ['Shift'] });
    await expect(e.panel.locator('.what')).toHaveText('2 elements');
  },
  'Ctrl+Drag': async e => {
    await e.write(S + '\nb = system "Billing"\n');
    const f = await e.frame(),
      b = await e.box('Billing').boundingBox();
    await e.page.keyboard.down('Control');
    await e.drag(e.box('Billing'), b.x + b.width / 2, f.y + f.height + b.height);
    await e.page.keyboard.up('Control');
    expect(await e.lines(/"Billing"/)).toEqual(['b = external "Billing"']);
  },
  'Ctrl+C': async e => {
    await e.select('Customer');
    await e.page.keyboard.press('Control+c');
    expect(await e.page.evaluate(() => navigator.clipboard.readText())).toBe('u = person "Customer"\n');
  },
  'Ctrl+V': async e => {
    await PROOFS['Ctrl+C'](e);
    await e.page.keyboard.press('Control+v');
    expect(await e.lines(/person/)).toEqual(['u = person "Customer"', 'u2 = person "Customer"']);
  },
  'Ctrl+K': async e => {
    await e.page.keyboard.press('Control+k');
    await expect(e.page.getByRole('dialog', { name: 'Find an element' })).toBeVisible();
  },
  Delete: async e => {
    await e.select('Customer');
    await e.page.keyboard.press('Delete');
    expect(await e.lines(/person/)).toEqual([]);
  },
  'Ctrl+Z': async e => {
    await e.select('Customer');
    await e.panel.getByRole('button', { name: 'Delete' }).click();
    await e.page.keyboard.press('Control+z');
    expect(await e.text()).toBe(S);
  },
  'Ctrl+Shift+Z': async e => {
    await PROOFS['Ctrl+Z'](e);
    await e.page.keyboard.press('Control+Shift+Z');
    expect(await e.lines(/person/)).toEqual([]);
  },
  Tab: async e => {
    await e.page.getByRole('separator', { name: 'Code panel width' }).focus();
    await e.page.keyboard.press('Tab');
    await expect(e.drawing.locator('.n').first()).toBeFocused();
  },
  'Arrow keys': async e => {
    await e.write('a = web "A"\nb = service "B"\na -> b "Calls"\nb right-of a\n');
    await e.box('A').focus();
    await e.page.keyboard.press('ArrowRight');
    await expect(e.box('B')).toBeFocused();
  },
  G: async e => {
    await e.box('Shop').focus();
    await e.page.keyboard.press('g');
    await e.page.keyboard.press('Enter');
    await expect(e.box('Customer')).toBeFocused();
  },
  Click: async e => {
    await click(e, 'Shop');
    await expect(e.panel.getByLabel('Title')).toHaveValue('Shop');
    await e.useHand();
    await click(e, 'Shop');
    await expect.poll(() => e.level()).toBe('Overview > Shop');
  },
  'Double-click': async e => {
    await e.useSelect();
    await e.enter('Shop');
  },
  'Navigation Esc': async e => {
    await e.enter('Shop');
    await e.page.keyboard.press('Escape');
    await expect.poll(() => e.level()).toBe('Overview');
  },
  Drag: async e => {
    const [p, q] = await Promise.all(['Shop', 'Customer'].map(t => e.box(t).boundingBox())),
      m = e.page.mouse;
    await m.move(Math.min(p.x, q.x) - 8, Math.min(p.y, q.y) - 8);
    await m.down();
    await m.move(Math.max(p.x + p.width, q.x + q.width) + 8, Math.max(p.y + p.height, q.y + q.height) + 8, { steps: 4 });
    await m.up();
    await expect(e.panel.locator('.what')).toHaveText('2 elements');
    await e.useHand();
    const v = await viewOf(e);
    await pull(e, e.drawing, 80, 40);
    expect(await viewOf(e)).not.toBe(v);
  },
  'Right button': async e => {
    await e.useSelect();
    for (const button of ['right', 'middle']) {
      const v = await viewOf(e),
        b = await e.box('Shop').boundingBox();
      await e.page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
      await e.page.mouse.down({ button });
      await e.page.mouse.move(b.x + b.width / 2 + 80, b.y + b.height / 2 + 40, { steps: 4 });
      await e.page.mouse.up({ button });
      expect(await viewOf(e)).not.toBe(v);
      await expect(e.panel).toBeHidden();
    }
  },
  'Right click': async e => {
    await e.box('Shop').click({ button: 'right' });
    await expect(e.page.getByRole('menu', { name: 'Shop' })).toBeVisible();
  },
  'Shift+F10': async e => {
    await e.box('Shop').focus();
    await e.page.keyboard.press('Shift+F10');
    await expect(e.page.getByRole('menu', { name: 'Shop' })).toBeVisible();
  },
  Scroll: async e => {
    const v = await viewOf(e);
    await e.drawing.hover();
    await e.page.mouse.wheel(0, 200);
    await expect.poll(() => viewOf(e)).not.toBe(v);
  },
  'Ctrl++': async e => {
    const v = width(await viewOf(e));
    await e.page.keyboard.press('Control+=');
    expect(width(await viewOf(e))).toBeLessThan(v);
  },
  'Ctrl+-': async e => {
    const v = width(await viewOf(e));
    await e.page.keyboard.press('Control+-');
    expect(width(await viewOf(e))).toBeGreaterThan(v);
  },
  'Ctrl+0': async e => {
    await e.page.keyboard.press('Control+0');
    await expect(e.page.locator('#zoom-level')).toHaveText('100%');
  },
  'Shift+1': async e => {
    const v = await viewOf(e);
    await e.page.keyboard.press('Control+=');
    await e.page.keyboard.press('Shift+Digit1');
    expect(await viewOf(e)).toBe(v);
  },
  'Shift+2': async e => {
    await e.select('Customer');
    const v = width(await viewOf(e));
    await e.page.keyboard.press('Shift+Digit2');
    expect(width(await viewOf(e))).toBeLessThan(v);
  },
  'Shift+Alt+F': async e => {
    await e.write('a=system "A"');
    await e.page.evaluate(() => document.activeElement.blur());
    await e.page.keyboard.press('Shift+Alt+KeyF');
    await expect(e.code).toHaveValue('a = system "A"');
  },
  'Ctrl+B': async e => {
    await e.page.keyboard.press('Control+b');
    await expect(e.code).toBeHidden();
  },
  'Ctrl+O': async e => {
    const f = e.page.waitForEvent('filechooser');
    await e.page.keyboard.press('Control+o');
    await f;
  },
  'Ctrl+S': async e => {
    const d = e.page.waitForEvent('download');
    await e.page.keyboard.press('Control+s');
    await d;
  },
};

// the proofs in parts, which run at the same time. A new proof goes by itself in one of them
const PARTS = Array.from({ length: Math.ceil(Object.keys(PROOFS).length / 7) }, (_, i) => Object.keys(PROOFS).slice(i * 7, i * 7 + 7));

test('list of shortcuts: opens and closes, and every shortcut in it has a proof in one of the parts', async ({ editor }) => {
  await editor.open(S);
  await editor.enter('Shop');
  await editor.button('Keyboard shortcuts').click();
  const d = editor.page.getByRole('dialog', { name: 'Keyboard shortcuts' });
  await expect(d).toBeVisible();
  const list = await d
    .locator('section')
    .evaluateAll(l =>
      l.flatMap(s =>
        [...s.querySelectorAll('p')].map(p => [
          s.querySelector('h3').textContent,
          [...p.querySelectorAll('kbd')].map(k => k.textContent).join('+'),
        ]),
      ),
    );
  await expect(d.getByRole('heading', { level: 3 })).toHaveText(['Tools', 'Editing', 'Navigation', 'File']);
  // with the list open, Esc closes only the list
  await editor.page.keyboard.press('Escape');
  await expect(d).toBeHidden();
  expect(await editor.level()).toBe('Overview > Shop');
  const proofs = list.map(([group, keys]) => (PROOFS[`${group} ${keys}`] ? `${group} ${keys}` : keys));
  for (const proof of proofs) expect(PROOFS[proof], `there is no proof for ${proof}`).toBeTruthy();
  // each shortcut of the list in one part, once, and nothing else in them
  expect(PARTS.flat().sort()).toEqual(proofs.sort());
});

for (const part of PARTS)
  test(`the shortcuts of the list work: ${part.join(', ')}`, async ({ editor }) => {
    for (const keys of part)
      await test.step(keys, async () => {
        await editor.page.evaluate(() => {
          location.hash = '';
        });
        await editor.open(S);
        await editor.page.evaluate(() => document.activeElement.blur());
        await PROOFS[keys](editor);
      });
  });

// The keys that work and that the list does not show, from the same table as the list. Each one has a proof here too
const UNSHOWN = {
  '?': PROOFS['?'],
  'Ctrl+K': async e => {
    await PROOFS['Ctrl+K'](e);
    await e.page.keyboard.press('Control+k');
    await expect(e.page.getByRole('dialog', { name: 'Find an element' })).toBeHidden();
  },
  Backspace: async e => {
    await e.select('Customer');
    await e.page.keyboard.press('Backspace');
    expect(await e.lines(/person/)).toEqual([]);
  },
  'Ctrl+Y': async e => {
    await PROOFS['Ctrl+Z'](e);
    await e.page.keyboard.press('Control+y');
    expect(await e.lines(/person/)).toEqual([]);
  },
  'Ctrl+=': PROOFS['Ctrl++'],
  'Ctrl+_': async e => {
    const v = width(await viewOf(e));
    await e.page.keyboard.press('Control+Shift+_');
    expect(width(await viewOf(e))).toBeGreaterThan(v);
  },
  Space: async e => {
    await PROOFS.Tab(e);
    const title = titleOf(await e.drawing.locator('.n:focus').getAttribute('aria-label'));
    for (let i = 0; title !== 'Shop' && i < 5 && !(await e.box('Shop').evaluate(b => b === document.activeElement)); i++)
      await e.page.keyboard.press('Tab');
    await e.page.keyboard.press('Space');
    await expect.poll(() => e.level()).toBe('Overview > Shop');
  },
  ContextMenu: async e => {
    await e.page.keyboard.press('ContextMenu');
    await expect(e.page.getByRole('menu', { name: 'Diagram' })).toBeVisible();
  },
  // it closes the label, and leaves the level as it is
  'canvas/label Esc': async e => {
    const label = e.page.locator('#box-label');
    await e.enter('Shop');
    await e.page.mouse.move(0, 0);
    while (parseInt(await e.page.locator('#zoom-level').textContent()) >= 50) await e.page.keyboard.press('Control+-');
    await e.drawing.locator('.n').first().hover();
    await e.waitFocus();
    await expect(label).toBeVisible();
    await e.page.keyboard.press('Escape');
    await expect(label).toBeHidden();
    expect(await e.level()).toBe('Overview > Shop');
  },
  // the new line keeps the indentation
  'code/code Enter': async e => {
    await e.write('s = system "S" {');
    await e.code.press('Control+End');
    await e.code.press('Enter');
    expect(await e.text()).toBe('s = system "S" {\n  ');
  },
  'code/code keys.arrows': async e => {
    const divider = e.page.getByRole('separator', { name: 'Code panel width' }),
      v = +(await divider.getAttribute('aria-valuenow'));
    await divider.focus();
    await e.page.keyboard.press('ArrowRight');
    expect(+(await divider.getAttribute('aria-valuenow'))).toBeGreaterThan(v);
  },
  'panels/panel Esc': async e => {
    await e.select('Shop');
    await e.panel.locator('.metadata-add').click();
    await expect(e.panel.locator('.metadata-edit')).toBeVisible();
    await e.page.keyboard.press('Escape');
    await expect(e.panel).toBeHidden();
    await expect(e.box('Shop')).toBeFocused();
  },
  'panels/panel Enter': async e => {
    await e.select('Shop');
    await e.panel.getByLabel('Description').press('Enter');
    await expect(e.panel).toBeHidden();
    await expect(e.box('Shop')).toBeFocused();
  },
  'canvas/domains Enter': async e => {
    await PROOFS['Editing Enter'](e);
    await e.page.keyboard.type('Trade');
    await e.page.keyboard.press('Enter');
    expect(await e.lines(/^domain/)).toEqual(['domain "Trade": s']);
  },
  'canvas/domains Esc': async e => {
    await PROOFS['Editing Enter'](e);
    await e.page.keyboard.type('Trade');
    await e.page.keyboard.press('Escape');
    expect(await e.lines(/^domain/)).toEqual(['domain "Sales": s']);
  },
  'panels/linked Ctrl+Enter': async e => {
    await e.box('Customer').focus();
    await e.page.keyboard.press('g');
    await e.page.keyboard.press('Control+Enter');
    await expect(e.panel.getByLabel('Sentence')).toHaveValue('Uses');
    await expect(e.panel.getByLabel('Sentence')).toBeFocused();
  },
  'panels/menu keys.arrows': async e => {
    await e.button('Menu').focus();
    await e.page.keyboard.press('ArrowDown');
    await e.page.keyboard.press('End');
    await e.page.keyboard.press('Home');
    await expect(e.menuItem('New')).toBeFocused();
  },
};

test('every key of the table of shortcuts that is not in the list works too', async ({ editor }) => {
  await editor.open(S);
  const keys = await editor.page.evaluate(() =>
    Arc23.editor.SHORTCUTS.flatMap(([, lines]) =>
      lines.flatMap(l => [...(l.hidden ? [(l.by ? l.by + ' ' : '') + l.keys] : []), ...(l.also || [])]),
    ),
  );
  expect([...keys].sort()).toEqual(Object.keys(UNSHOWN).sort());
  for (const key of keys)
    await test.step(key, async () => {
      await editor.page.evaluate(() => {
        location.hash = '';
      });
      await editor.open(S);
      await editor.page.evaluate(() => document.activeElement.blur());
      await UNSHOWN[key](editor);
    });
});

test('the keys written on the buttons and in the menus are the ones of the list of shortcuts', async ({ editor }) => {
  const { page } = editor;
  await editor.open(S);
  await page.locator('#zoom-level').click();
  const { list, written } = await page.evaluate(() => {
    const keys = e => [...e.querySelectorAll('kbd')].map(k => k.textContent).join('+');
    return {
      list: [...document.querySelectorAll('#shortcuts-list p')].map(keys),
      written: [
        ...[...document.querySelectorAll('[aria-keyshortcuts]')].map(e => e.getAttribute('aria-keyshortcuts').replace('Control', 'Ctrl')),
        ...[...document.querySelectorAll('#zoom-menu [data-zoom]')].map(keys),
        ...[...document.querySelectorAll('#menu .keys')].map(e => e.textContent),
        ...[...document.querySelectorAll('[title]')].flatMap(e => e.title.match(/\((\S+)\)$/)?.[1] ?? []),
      ],
    };
  });
  expect(written.length).toBeGreaterThan(18);
  expect(written.filter(k => !list.includes(k))).toEqual([]);
});

// in the dark theme, a dialog does not have a white background with light letters
test('dialogs are readable in the dark theme', async ({ editor }) => {
  await editor.open(S);
  await editor.page.locator('#theme').click();
  const dialogs = await editor.page.locator('dialog').evaluateAll(l =>
    l.map(d => {
      d.showModal();
      const c = getComputedStyle(d),
        k = document.createElement('canvas').getContext('2d'),
        v = [c.backgroundColor, c.color].map(v => {
          k.fillStyle = v;
          k.fillRect(0, 0, 1, 1);
          return k.getImageData(0, 0, 1, 1).data[0];
        });
      d.close();
      return v;
    }),
  );
  expect(dialogs.length).toBeGreaterThan(0);
  for (const [background, letter] of dialogs) expect(letter - background).toBeGreaterThan(120);
});

test('an error keeps code-only but opens code from diagram-only', async ({ editor }) => {
  await editor.open(S);
  await editor.button('Code only').click();
  await editor.code.fill('a = robot "A"\n');
  await editor.waitDrawing();
  await expect(editor.code).toBeVisible();
  await expect(editor.button('Code only')).toHaveAttribute('aria-pressed', 'true');
  await expect(editor.status).toContainText('Line 1: unknown type "robot"');
  await editor.write(S);
  await editor.button('Diagram only').click();
  await editor.page.evaluate(() => { const source = document.querySelector('#source'); source.value = 'a = robot "A"\n'; source.dispatchEvent(new Event('input', { bubbles: true })); });
  await expect(editor.button('Side by side')).toHaveAttribute('aria-pressed', 'true');
  await expect(editor.status).toContainText('Line 1: unknown type "robot"');
});

test.describe('with nothing saved in the browser', () => {
  test.use({ tourSeen: false });
  const pressed = page => page.locator('#screen-modes [aria-pressed=true]').getAttribute('id'),
    saved = page => page.evaluate(() => localStorage.getItem('screen-mode-v1')),
    WIDE = { width: 1280, height: 800 },
    NARROW = { width: 390, height: 760 };

  for (const [first, second] of [
    [WIDE, NARROW],
    [NARROW, WIDE],
  ])
    test(`it opens with the drawing only at ${first.width}, also at another width, and saves no screen mode @browsers`, async ({ editor }) => {
      const { page } = editor;
      await page.setViewportSize(first);
      await page.goto(PAGE);
      await page.keyboard.press('Escape');
      for (const size of [first, second, first]) {
        await page.setViewportSize(size);
        await editor.painted();
        expect(await pressed(page)).toBe('screen-diagram');
        await expect(editor.code).toBeHidden();
        await expect(editor.drawing).toBeVisible();
      }
      expect(await saved(page)).toBeNull();
      await page.reload();
      await expect(editor.box('User')).toBeVisible();
      expect(await pressed(page)).toBe('screen-diagram');
    });

  for (const [name, id] of [
    ['Code only', 'code'],
    ['Side by side', 'both'],
    ['Diagram only', 'diagram'],
  ])
    test(`${name}, once chosen, is how it opens again, at any width @browsers`, async ({ editor }) => {
      const { page } = editor;
      await page.goto(PAGE);
      await page.keyboard.press('Escape');
      await editor.button(name).click();
      expect(await saved(page)).toBe(id);
      await page.reload();
      await expect(editor.button(name)).toHaveAttribute('aria-pressed', 'true');
      for (const size of [NARROW, WIDE]) {
        await page.setViewportSize(size);
        await editor.painted();
        expect(await pressed(page)).toBe('screen-' + id);
      }
      expect(await saved(page)).toBe(id);
    });

  test('the code that an error shows stays when the window changes its width, and is not a choice', async ({ editor }) => {
    const { page } = editor;
    await page.addInitScript(() => {
      localStorage.setItem('desenhos-v1', JSON.stringify([{ i: 'mine', t: 'a = system "A"\na -> nobody "asks"', n: 'architecture.arc', q: 1 }]));
    });
    await page.goto(PAGE);
    await expect(editor.status).toHaveClass('error');
    for (const size of [NARROW, WIDE]) {
      await page.setViewportSize(size);
      await editor.painted();
      await expect(editor.code).toBeVisible();
      await expect(editor.status).toBeVisible();
    }
    expect(await saved(page)).toBeNull();
  });
});
