// What people see and use around the diagram: hand, code, path, legend, direction and shortcuts.
import { test, expect, model, STYLES, TOOL } from '../helpers.js';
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

test('the hand is the default: a click on an empty box or an arrow does nothing, and dragging moves the screen', async ({ editor }) => {
  await editor.open(S);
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

test('Select turns on and off, with the button and with V, and clears the selection', async ({ editor }) => {
  await editor.open(S);
  const b = editor.button('Select');
  for (const toggle of [() => b.click(), () => editor.page.keyboard.press('v')]) {
    await toggle();
    await expect(b).toHaveAttribute('aria-pressed', 'true');
    await click(editor, 'Shop');
    await expect(editor.panel).toBeVisible();
    await editor.page.evaluate(() => document.activeElement.blur());
    await toggle();
    await expect(b).toHaveAttribute('aria-pressed', 'false');
    await expect(editor.panel).toBeHidden();
  }
});

test('Esc: clears the selection and then goes up a level with Select on, and on the Overview goes back to the hand', async ({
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
  await escape();
  await expect(b).toHaveAttribute('aria-pressed', 'false');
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

// Defect of version 27: with Select on, holding the space bar did not give the hand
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
  if ((await b.getAttribute('aria-pressed')) === 'true') await b.click();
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

// Defect of version 27: the click left the focus on the box, and the space bar opened its properties
test('with the hand, clicking a box and pressing the space bar opens nothing', async ({ editor }) => {
  await editor.open(S);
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
  await editor.button('Service').click();
  await expect(editor.panel).toBeVisible();
  await expect(editor.button('Select')).toHaveAttribute('aria-pressed', 'true');
  await editor.page.keyboard.press('Escape');
  await editor.page.keyboard.press('Escape');
  await editor.box('Customer').focus();
  await editor.page.keyboard.press('Control+Enter');
  await expect(editor.panel.getByLabel('Title')).toHaveValue('Customer');
});

test('hiding the code to the left, with the button and with Ctrl+B', async ({ editor }) => {
  await editor.open(S);
  const b = editor.page.locator('#code-toggle'),
    width = () => editor.drawing.evaluate(s => s.clientWidth),
    w = await width(),
    x = (await b.boundingBox()).x;
  await expect(b).toHaveAttribute('title', 'Code (Ctrl+B)');
  await editor.button('Hide code').click();
  await expect(editor.code).toBeHidden();
  expect(await width()).toBeGreaterThan(w + 300);
  const d = await b.boundingBox();
  expect(d.x).toBe(x);
  expect(d.x + d.width).toBeLessThan(50);
  await editor.button('Show code').click();
  await expect(editor.code).toBeVisible();
  await editor.code.focus();
  await editor.page.keyboard.press('Control+b');
  await expect(editor.code).toBeHidden();
  await editor.page.keyboard.press('Control+b');
  await expect(editor.code).toBeVisible();
  expect(await editor.text()).toBe(S);
});

test('path: the levels above look like links, the current one cannot be clicked', async ({ editor }) => {
  await editor.open(model('three-levels'));
  await editor.enter('Digital bank');
  await editor.enter('Accounts');
  const nav = editor.page.getByRole('navigation', { name: 'Levels' });
  await expect(nav).toHaveText('Overview/Digital bank/Accounts');
  await expect(nav.getByRole('button')).toHaveText(['Overview', 'Digital bank']);
  const color = l => l.evaluate(e => getComputedStyle(e).color),
    title = await color(editor.page.getByRole('heading', { level: 1 }));
  expect(await color(nav.getByRole('button').first())).not.toBe(title);
  expect(await color(nav.locator('[aria-current]'))).toBe(title);
  await nav.getByRole('button', { name: 'Digital bank' }).click();
  await expect.poll(() => editor.level()).toBe('Overview > Digital bank');
});

test('menu on the left, before the title, and styles with icon and text', async ({ editor }) => {
  await editor.open(S);
  const x = async l => (await l.boundingBox()).x;
  expect(await x(editor.button('Menu'))).toBeLessThan(await x(editor.page.getByRole('heading', { level: 1 })));
  await editor.button('Menu').click();
  const m = await editor.page.getByRole('menu', { name: 'Menu' }).boundingBox();
  expect(m.x).toBeGreaterThanOrEqual(0);
  await expect(editor.menuItem(/^Save model/)).toBeVisible();
  for (const e of ['Sketch', 'C4 Model']) {
    await expect(editor.button(e).locator('svg')).toBeVisible();
    await expect(editor.button(e)).toHaveText(e);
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
      await editor.button(style === 'c4' ? 'C4 Model' : 'Sketch').click();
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
    // defect of version 24: with the colors in two lines, the name shrank and touched the first one
    expect(await editor.page.locator('#legend b').evaluate(b => b.scrollWidth - b.clientWidth)).toBeLessThanOrEqual(0);
    await expect(editor.page.locator('#legend')).toContainText('Legend');
    await expect(editor.page.locator('#legend summary, #legend button')).toHaveCount(0);
    expect(
      await editor.page.locator('#toolbar').evaluate(e => e.scrollHeight - e.clientHeight),
      'the whole toolbar shows',
    ).toBeLessThanOrEqual(0);
  });

test('the toolbar has eleven buttons of types, with Mobile inside Client', async ({ editor }) => {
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
  await editor.page.getByRole('menuitem', { name: 'Mobile' }).click();
  expect(await editor.lines(/= mobile/)).toEqual(['mobileApp = mobile "Mobile app"']);
});

test('the direction button writes direction, switches back, and Auto-arrange removes it', async ({ editor }) => {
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
  await expect(editor.button('Auto-arrange')).toHaveAttribute(
    'title',
    /direction and the positions you chose are removed/,
  );
  await editor.autoArrange();
  expect(await editor.text()).toBe(S);
  await editor.undo();
  expect(await editor.hints()).toEqual([`direction ${a}`]);
  await editor.write('title "T"  // note\n' + S);
  await editor.button('Overview').click();
  await b.click();
  expect((await editor.lines())[1]).toMatch(/^direction /);
  await editor.write('x = web "X"\n');
  await expect(b).toBeDisabled();
});

// Each line of the list of shortcuts has a proof here. A new shortcut without a proof makes the test fail.
const PROOFS = {
  V: async e => {
    await e.page.keyboard.press('v');
    await expect(e.button('Select')).toHaveAttribute('aria-pressed', 'true');
  },
  L: async e => {
    await e.page.keyboard.press('l');
    await expect(e.button('Connect')).toHaveAttribute('aria-pressed', 'true');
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
  },
  'Ctrl+Enter': async e => {
    await e.box('Shop').focus();
    await e.page.keyboard.press('Control+Enter');
    await expect(e.panel).toBeVisible();
  },
  'Shift+Click': async e => {
    await e.select('Shop');
    await e.box('Customer').click({ ...(await e.point('Customer')), modifiers: ['Shift'] });
    await expect(e.panel.locator('.what')).toHaveText('2 boxes');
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
    await expect(e.page.getByRole('dialog', { name: 'Find a box' })).toBeVisible();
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

test('list of shortcuts: opens and closes, and every shortcut in it works', async ({ editor }) => {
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
  expect(list.length).toBe(Object.keys(PROOFS).length);
  for (const [group, keys] of list) {
    const proof = PROOFS[`${group} ${keys}`] || PROOFS[keys];
    expect(proof, `there is no proof for ${keys}`).toBeTruthy();
    await editor.page.evaluate(() => {
      location.hash = '';
    });
    await editor.open(S);
    await editor.page.evaluate(() => document.activeElement.blur());
    await proof(editor);
  }
});

// Defect of version 23: in the dark theme, the dialog had a white background with light letters
test('dialogs are readable in the dark theme', async ({ editor }) => {
  await editor.page.emulateMedia({ colorScheme: 'dark' });
  await editor.open(S);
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

test('the editor starts with the code folded, also after a reload, and an error opens it', async ({ editor }) => {
  await editor.page.goto(PAGE);
  await expect(editor.code).toBeHidden();
  await expect(editor.page.locator('#code-toggle')).toHaveAttribute('aria-expanded', 'false');
  // the drawing takes the room, in the middle of it
  const b = await editor.drawing.boundingBox();
  expect(b.width).toBeGreaterThan(editor.page.viewportSize().width - 60);
  await editor.button('Show code').click();
  await expect(editor.code).toBeVisible();
  await editor.page.reload();
  await expect(editor.code).toBeHidden();
  // a saved text with an error: the message is in the code
  await editor.write('a = robot "A"\n');
  await editor.page.reload();
  await expect(editor.code).toBeVisible();
  await expect(editor.status).toContainText('Line 1: unknown type "robot"');
});
