// The System Landscape in the editor: what is drawn, what the panel says and what is written agree, also with positions
// between a box inside the frame of the company and one outside it
import { test, expect, model, TOOL } from '../../helpers.js';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const LANDSCAPE = model('landscape'),
  OUTSIDE = ['Reader', 'Card Payments', 'Card Issuer'];

// what is on the wrong side of the frame, by the names of the boxes that should be outside it
async function misplaced(editor, outside = OUTSIDE) {
  await editor.waitDrawing();
  const f = await editor.frame(),
    wrong = [];
  for (const title of await editor.titles()) {
    const b = await editor.box(title).boundingBox(),
      apart = b.x >= f.x + f.width || b.y >= f.y + f.height || b.x + b.width <= f.x || b.y + b.height <= f.y,
      within = b.x > f.x && b.y > f.y && b.x + b.width < f.x + f.width && b.y + b.height < f.y + f.height;
    if (!(outside.includes(title) ? apart : within)) wrong.push(title);
  }
  return wrong;
}
const framed = editor => editor.drawing.locator(':scope > rect').count();
// the position in the panel of a box: "Above Online Store", or "Automatic"
async function said(editor, title) {
  await editor.select(title);
  const side = await editor.panel.locator('#box-side option:checked').innerText(),
    reference = editor.panel.locator('#box-reference');
  return (await reference.isVisible()) ? `${side} ${await reference.locator('option:checked').innerText()}` : side;
}
const middle = async (editor, title) => {
  const b = await editor.box(title).boundingBox();
  return [b.x + b.width / 2, b.y + b.height / 2];
};
const start = async (editor, extra = '', text = LANDSCAPE) => {
  await editor.open(text + extra);
  await editor.hideCode();
};

test('the frame of the company comes with the second system and goes with it, and undo brings it back', { tag: '@browsers' }, async ({
  editor,
}) => {
  const one = LANDSCAPE.replace(/^stock = .*\n|^.*(-> stock|stock -).*\n/gm, '');
  await start(editor, '', one);
  expect(await framed(editor)).toBe(0);
  await editor.write(one + 'stock = system "Stock"\n');
  expect(await framed(editor)).toBe(1);
  expect(await misplaced(editor)).toEqual([]);
  await editor.select('Stock');
  await editor.panel.getByRole('button', { name: 'Delete' }).click();
  await editor.waitDrawing();
  expect(await framed(editor)).toBe(0);
  await editor.undo();
  await editor.waitDrawing();
  expect(await misplaced(editor)).toEqual([]);
});

test('a position of an inner box beside an outer one: the panel says what is drawn, and the text stays as it is', async ({ editor }) => {
  const text = LANDSCAPE + '\ndirection horizontal\nshop below reader   // the readers come first\n';
  await start(editor, '', text);
  expect(await misplaced(editor)).toEqual([]);
  expect((await middle(editor, 'Reader'))[1]).toBeLessThan((await middle(editor, 'Online Store'))[1]);
  expect(await said(editor, 'Reader')).toBe('Above Online Store');
  expect(await said(editor, 'Online Store')).toBe('Automatic');
  expect(await editor.text()).toBe(text);
  // the first position changed there writes the other one as it is drawn, with its comment
  await editor.select('Order events');
  await editor.panel.locator('#box-side').selectOption('below');
  await editor.panel.locator('#box-reference').selectOption({ label: 'Online Store' });
  expect(await editor.hints()).toEqual(['direction horizontal', 'reader above shop  // the readers come first', 'events below shop']);
  expect(await misplaced(editor)).toEqual([]);
  expect(await said(editor, 'Reader')).toBe('Above Online Store');
  await editor.undo();
  expect(await editor.text()).toBe(text);
  // back to automatic, as in any other box
  await editor.select('Reader');
  await editor.panel.locator('#box-side').selectOption('');
  expect(await editor.hints()).toEqual([]);
  await editor.undo();
  await editor.autoArrange();
  expect(await editor.hints()).toEqual([]);
  await editor.undo();
  expect(await editor.text()).toBe(text);
});

test('a person between inner boxes: the panel says where each box went', async ({ editor }) => {
  const text = LANDSCAPE + '\ndirection horizontal\nreader right-of shop\nstock right-of reader\n';
  await start(editor, '', text);
  expect(await misplaced(editor)).toEqual([]);
  const x = [];
  for (const title of ['Online Store', 'Stock', 'Reader']) x.push((await middle(editor, title))[0]);
  expect(x).toEqual([...x].sort((a, b) => a - b));
  expect(await said(editor, 'Reader')).toBe('Right of Online Store');
  expect(await said(editor, 'Stock')).toBe('Right of Online Store');
  expect(await editor.text()).toBe(text);
});

test('the arrow keys and the search go through the frame, to where each box is drawn', async ({ editor }) => {
  await start(editor, '\ndirection horizontal\nshop below reader\n');
  const focused = () => editor.page.evaluate(() => document.activeElement.getAttribute('aria-label')?.split(', ')[0]);
  await editor.box('Online Store').focus();
  await editor.page.keyboard.press('ArrowUp');
  expect(await focused()).toBe('Reader');
  await editor.page.keyboard.press('ArrowDown');
  expect(await focused()).toBe('Online Store');
  await editor.page.keyboard.press('Control+k');
  await editor.page.getByRole('combobox', { name: 'Find an element in any level' }).fill('card issuer');
  await editor.page.keyboard.press('Enter');
  await expect(editor.drawing.locator('#overlay rect[stroke="#e8590c"]')).toHaveCount(2);
  const b = await editor.box('Card Issuer').boundingBox(),
    v = await editor.drawing.boundingBox();
  expect(Math.abs(b.x + b.width / 2 - v.x - v.width / 2)).toBeLessThan(12);
  expect(await misplaced(editor)).toEqual([]);
});

test('dragging an inner box with an outer one hanging from it leaves the outer one where it is said', async ({ editor }) => {
  await start(editor, '\ndirection horizontal\nshop below reader\n');
  const before = await middle(editor, 'Stock'),
    f = await editor.frame();
  // to a new row, below all the others
  await editor.drag(editor.box('Online Store'), before[0], f.y + f.height - 4);
  await editor.waitDrawing();
  expect(await misplaced(editor)).toEqual([]);
  const hints = await editor.hints();
  expect(hints.some(h => /^shop /.test(h)), hints.join()).toBe(true);
  for (const h of hints.slice(1)) expect(h, 'an inner box beside an outer one').not.toMatch(/^(shop|stock|events|agent) .*(reader|bank|issuer)/);
  // what the panel says of each box is what is written
  for (const [id, title] of [['shop', 'Online Store'], ['reader', 'Reader'], ['stock', 'Stock']])
    expect((await said(editor, title)) !== 'Automatic', title).toBe(hints.some(h => h.startsWith(id + ' ')));
  await editor.undo();
  expect(await editor.hints()).toEqual(['direction horizontal', 'shop below reader']);
});

test('an outer box dropped in the frame goes back, and says why', { tag: '@browsers' }, async ({ editor }) => {
  await start(editor);
  const f = await editor.frame(),
    text = await editor.text();
  for (const title of ['Reader', 'Card Payments']) {
    const at = await middle(editor, title);
    // near the top of the frame, away from the systems, which a box could enter
    const message = await editor.drag(editor.box(title), f.x + f.width * 0.5, f.y + 14, () => editor.toast.innerText());
    expect(message).toBe('People and external systems stay outside the frame of the company');
    await expect(editor.toast).toBeHidden();
    await editor.waitDrawing();
    expect(await editor.text()).toBe(text);
    expect(await middle(editor, title)).toEqual(at);
  }
});

test('an outer box dragged around the frame is written as it is drawn', async ({ editor }) => {
  await start(editor);
  const [x] = await middle(editor, 'Online Store'),
    f = await editor.frame(),
    b = await editor.box('Card Issuer').boundingBox();
  await editor.drag(editor.box('Card Issuer'), x, f.y - b.height * 0.8);
  await editor.waitDrawing();
  expect(await misplaced(editor)).toEqual([]);
  const [, hint] = await editor.hints(),
    [, side] = hint.match(/^issuer (\S+) /);
  expect(await said(editor, 'Card Issuer')).toMatch({ above: /^Above /, below: /^Below /, 'left-of': /^Left of /, 'right-of': /^Right of / }[side]);
  await editor.undo();
  expect(await editor.text()).toBe(LANDSCAPE);
});

test('an inner box dropped far outside stays inside: the frame grows, and nothing leaves the company', async ({ editor }) => {
  await start(editor);
  const f = await editor.frame(),
    [x] = await middle(editor, 'Stock');
  await editor.drag(editor.box('Stock'), x, f.y + f.height + 130);
  await editor.waitDrawing();
  expect(await misplaced(editor)).toEqual([]);
  expect((await editor.text()).match(/^stock = .*$/m)[0]).toBe('stock = system "Stock" "Books in each warehouse"');
  await editor.undo();
  expect(await editor.text()).toBe(LANDSCAPE);
});

// a system taken by the mouse to the right of the frame, or to another side, and not dropped. key: held from the start
const RIGHT = f => [f.x + f.width + 70, f.y + f.height / 2],
  LEAVES = title => new RegExp(`^Drop: “${title}” leaves the company and becomes external`);
async function takeOut(editor, title, { key, to = RIGHT } = {}) {
  const f = await editor.frame();
  if (key) await editor.page.keyboard.down(key);
  await editor.drag(editor.box(title), ...to(f), undefined, { release: false });
}
// the connections and what is inside each box, without the positions
const content = text => text.split('\n').filter(l => l.trim() && !/^(direction|\w+ (below|above|right-of|left-of)) /.test(l));
const places = async editor => Object.fromEntries(await Promise.all((await editor.titles()).map(async t => [t, await middle(editor, t)])));
const orange = editor => editor.drawing.locator('#overlay rect[stroke="#e8590c"]');

test('with Ctrl, a system dragged out of the frame becomes external, with all it had, and one undo brings it back', { tag: '@browsers' }, async ({
  editor,
}) => {
  const model = LANDSCAPE + '\nbilling = system "Billing"\n';
  await start(editor, '', model);
  const before = await places(editor);
  await takeOut(editor, 'Online Store', { key: 'Control' });
  await expect(editor.toast).toHaveText('Drop: “Online Store” leaves the company and becomes external. 4 connections move with it');
  await expect(orange(editor)).toHaveCount(1);
  await editor.page.mouse.up();
  await editor.page.keyboard.up('Control');
  await expect(editor.toast).toContainText('“Online Store” left the company and is now an external system.');
  await editor.waitDrawing();
  const text = await editor.text(),
    outside = [...OUTSIDE, 'Online Store'];
  expect(content(text)).toEqual(content(model.replace('shop = system', 'shop = external')));
  expect(await misplaced(editor, outside)).toEqual([]);
  const f = await editor.frame();
  expect((await middle(editor, 'Online Store'))[0], 'on the side where it was dropped').toBeGreaterThan(f.x + f.width);
  await editor.undo();
  await editor.waitDrawing();
  expect(await editor.text()).toBe(model);
  expect(await places(editor)).toEqual(before);
  await editor.button('Redo').click();
  await editor.waitDrawing();
  expect(await editor.text()).toBe(text);
  expect(await misplaced(editor, outside)).toEqual([]);
});

test('what is inside a system that became external opens, is edited and goes back with it', async ({ editor }) => {
  await start(editor, '\nreader -> shop.site "Reads the news in"\n');
  await takeOut(editor, 'Online Store', { key: 'Control' });
  await editor.page.mouse.up();
  await editor.page.keyboard.up('Control');
  await editor.waitDrawing();
  await expect(editor.box('Online Store')).toContainText('Open: 2 parts');
  await editor.enter('Online Store');
  expect(await editor.titles()).toEqual(expect.arrayContaining(['Orders', 'Reader', 'Website']));
  await expect(editor.arrow('reader', 'shop.site')).toHaveCount(1);
  await expect(editor.arrow('shop.site', 'shop.orders')).toHaveCount(1);
  await editor.page.keyboard.press('Escape');
  await expect.poll(() => editor.level()).toBe('Overview');
  await editor.waitDrawing();
  await editor.select('Online Store');
  await editor.panel.locator('#box-kind').selectOption('system');
  expect(content(await editor.text())).toEqual(content(LANDSCAPE + 'reader -> shop.site "Reads the news in"'));
  expect(await misplaced(editor)).toEqual([]);
});

test('Ctrl pressed or released in the middle of the drag changes what the screen says at once', { tag: '@browsers' }, async ({ editor }) => {
  await start(editor);
  const { page } = editor;
  await takeOut(editor, 'Stock');
  const without = await editor.toast.innerText(),
    frame = await editor.frame();
  expect(without).toMatch(/^Drop: in a new /);
  // the mouse is still from here on
  await page.keyboard.down('Control');
  await expect(editor.toast).toHaveText(LEAVES('Stock'));
  await expect(orange(editor)).toHaveCount(1);
  await page.keyboard.up('Control');
  await expect(editor.toast).toHaveText(without);
  await expect(orange(editor)).toHaveCount(0);
  await page.keyboard.down('Control');
  await expect(editor.toast).toHaveText(LEAVES('Stock'));
  // the window lost the focus, and the browser will not tell the release
  await page.evaluate(() => dispatchEvent(new Event('blur')));
  await expect(editor.toast).toHaveText(without);
  await page.keyboard.up('Control');
  await page.keyboard.down('Control');
  await expect(editor.toast).toHaveText(LEAVES('Stock'));
  // Esc ends it, and the key does nothing more
  await page.keyboard.press('Escape');
  await expect(editor.toast).toBeHidden();
  await page.keyboard.up('Control');
  await page.keyboard.down('Control');
  await page.mouse.up();
  await page.keyboard.up('Control');
  await expect(editor.toast).toBeHidden();
  expect(await editor.text()).toBe(LANDSCAPE);
  expect((await editor.frame()).width).toBeGreaterThan(frame.width * 0.5);
  // released before the drop: the frame grows, as without it
  await editor.page.keyboard.press('Shift+Digit1');
  await takeOut(editor, 'Stock', { key: 'Control' });
  await expect(editor.toast).toHaveText(LEAVES('Stock'));
  await page.keyboard.up('Control');
  await page.mouse.up();
  await editor.waitDrawing();
  expect(await editor.lines(/^stock =/)).toEqual(['stock = system "Stock" "Books in each warehouse"']);
  expect(await misplaced(editor)).toEqual([]);
});

test('on a Mac the key is Command, and Control does nothing in the drag', async ({ editor }) => {
  await editor.page.addInitScript(() => Object.defineProperty(navigator, 'platform', { get: () => 'MacIntel' }));
  await start(editor);
  await takeOut(editor, 'Stock');
  const without = await editor.toast.innerText();
  await editor.page.keyboard.down('Control');
  await expect(editor.toast).toHaveText(without);
  await editor.page.keyboard.up('Control');
  await editor.page.keyboard.down('Meta');
  await expect(editor.toast).toHaveText(LEAVES('Stock'));
  await editor.page.mouse.up();
  await editor.page.keyboard.up('Meta');
  await editor.waitDrawing();
  expect(await editor.lines(/^stock =/)).toEqual(['stock = external "Stock" "Books in each warehouse"']);
  await editor.button('Keyboard shortcuts').click();
  await expect(editor.page.locator('#shortcuts-list p', { hasText: 'out of the frame of the company' }).locator('kbd')).toHaveText(['⌘', 'Drag']);
});

test('with only one system left the frame goes, the box stays on the screen, and undo brings both back', async ({ editor }) => {
  await start(editor);
  for (const to of [RIGHT, f => [f.x - 70, f.y + f.height / 2], f => [f.x + f.width / 2, f.y + f.height + 60], f => [f.x + f.width / 2, f.y - 40]]) {
    await takeOut(editor, 'Stock', { key: 'Control', to });
    await expect(editor.toast).toHaveText(LEAVES('Stock'));
    await editor.page.mouse.up();
    await editor.page.keyboard.up('Control');
    await editor.waitDrawing();
    expect(await framed(editor)).toBe(0);
    const v = await editor.drawing.boundingBox(),
      [x, y] = await middle(editor, 'Stock');
    expect(x > v.x && x < v.x + v.width && y > v.y && y < v.y + v.height).toBe(true);
    await editor.undo();
    await editor.waitDrawing();
    expect(await editor.text()).toBe(LANDSCAPE);
    expect(await misplaced(editor)).toEqual([]);
  }
});

test('Ctrl changes nothing for a box still in the frame, for staff, for a queue and inside a system', async ({ editor }) => {
  await start(editor);
  // what each drag says and writes, with the key and without it
  const drag = async (title, key, to) => {
    if (key) await editor.page.keyboard.down(key);
    const f = await editor.frame(),
      said = await editor.drag(editor.box(title), ...to(f), () => editor.toast.innerText());
    if (key) await editor.page.keyboard.up(key);
    await editor.waitDrawing();
    const text = await editor.text();
    if (text !== LANDSCAPE) await editor.undo();
    await editor.waitDrawing();
    return [said, text];
  };
  for (const [title, to] of [
    ['Stock', f => [f.x + f.width / 2, f.y + f.height - 20]],
    ['Support agent', RIGHT],
    ['Order events', RIGHT],
  ])
    expect(await drag(title, 'Control', to), title).toEqual(await drag(title, '', to));
  await editor.enter('Online Store');
  await editor.waitDrawing();
  expect(await drag('Website', 'Control', RIGHT)).toEqual(await drag('Website', '', RIGHT));
});

test('a position beside the system that leaves names another box, and the message says so', async ({ editor }) => {
  const company = 'title "Company"\nshop = system "Shop"\nstock = system "Stock"\nbilling = system "Billing"\nshop -> stock "Reads"\nstock -> billing "Tells"\n';
  await start(editor, 'direction horizontal\nstock right-of shop // first\nbilling below stock // second\n', company);
  await takeOut(editor, 'Stock', { key: 'Control' });
  await editor.page.mouse.up();
  await editor.page.keyboard.up('Control');
  await expect(editor.toast).toContainText('external system. 1 position beside it now names another element.');
  await editor.waitDrawing();
  const hints = await editor.hints();
  expect(hints).toHaveLength(3);
  expect(hints[1]).toMatch(/^stock .*\/\/ first$/);
  expect(hints[2]).toMatch(/^billing (?!.*stock).*\/\/ second$/);
  expect(await misplaced(editor, ['Stock'])).toEqual([]);
});

for (const style of ['sketch', 'c4', 'c4-classic'])
  test(`in ${style}, light and dark, the system that left is drawn as an external one`, async ({ editor }) => {
    await editor.open(LANDSCAPE + 'billing = system "Billing"\n', { style });
    await editor.hideCode();
    if (style !== 'sketch') await editor.page.locator('#theme').click();
    await takeOut(editor, 'Billing', { key: 'Control' });
    await expect(editor.toast).toHaveText(LEAVES('Billing'));
    await editor.page.mouse.up();
    await editor.page.keyboard.up('Control');
    await editor.waitDrawing();
    expect(await misplaced(editor, [...OUTSIDE, 'Billing'])).toEqual([]);
    const colors = title =>
      editor.box(title).evaluate(n => [...new Set([...n.querySelectorAll('[fill],[stroke]')].flatMap(e => [e.getAttribute('fill'), e.getAttribute('stroke')]))].sort());
    // in C4 Model, each system has a color of its own
    if (style !== 'c4') expect(await colors('Billing')).toEqual(await colors('Card Issuer'));
    if (style !== 'sketch') await expect(editor.box('Billing')).toContainText('[External System]');
  });

test.describe('in Portuguese, the drag with Ctrl', () => {
  test.use({ locale: 'pt-BR' });
  test('says that the system leaves', async ({ page }) => {
    await page.goto(pathToFileURL(path.join(TOOL, 'editor.html')).href);
    const code = page.locator('#source');
    if (!(await code.isVisible())) await page.keyboard.press('Control+b');
    await code.fill('a = system "Loja"\nb = system "Estoque"\n');
    await expect(page.locator('#drawing > rect')).toHaveCount(1);
    const f = await page.locator('#drawing > rect').boundingBox(),
      b = await page.locator('#drawing .n[data-id="b"]').boundingBox();
    await page.mouse.move(b.x + b.width / 2, b.y + b.height * 0.3);
    await page.keyboard.down('Control');
    await page.mouse.down();
    await page.mouse.move(b.x + b.width / 2, f.y + f.height + b.height, { steps: 6 });
    await expect(page.locator('#toast')).toHaveText('Soltar: “Estoque” sai da empresa e vira sistema externo');
    await page.mouse.up();
    await page.keyboard.up('Control');
    await expect(page.locator('#toast')).toHaveText('“Estoque” saiu da empresa e agora é um sistema externo. Ctrl+Z desfaz.');
  });
});

test('an external system dropped in the middle of a system enters it, and a person or staff does not', async ({ editor }) => {
  await start(editor);
  await editor.drag(editor.box('Support agent'), ...(await middle(editor, 'Stock')));
  await editor.waitDrawing();
  expect(await editor.text()).toMatch(/^agent = staff/m);
  await editor.write(LANDSCAPE);
  await editor.hideCode();
  await editor.drag(editor.box('Card Issuer'), ...(await middle(editor, 'Stock')));
  await editor.waitDrawing();
  expect(await editor.text()).toMatch(/^ {2}issuer = external/m);
  expect(await misplaced(editor)).toEqual([]);
});

test('a person turned into staff in the panel goes inside the frame, and the other way around', { tag: '@browsers' }, async ({ editor }) => {
  await start(editor);
  await editor.select('Reader');
  await expect(editor.panel.locator('#box-kind option[value="staff"]')).toHaveText('Staff');
  await editor.panel.locator('#box-kind').selectOption('staff');
  expect(await misplaced(editor, ['Card Payments', 'Card Issuer'])).toEqual([]);
  expect(await editor.lines(/^reader =/)).toEqual(['reader = staff "Reader" "Buys books and follows the order"']);
  await editor.select('Support agent');
  await editor.panel.locator('#box-kind').selectOption('person');
  expect(await misplaced(editor, ['Support agent', 'Card Payments', 'Card Issuer'])).toEqual([]);
});

test('Staff is in More types and in the autocomplete, and a new one goes to the Overview', async ({ editor }) => {
  await editor.open(LANDSCAPE);
  await editor.enter('Online Store');
  await editor.button('More types').click();
  await editor.page.getByRole('listbox', { name: 'Types found' }).getByRole('option').filter({ hasText: /^\s*Staff/ }).click();
  await expect(editor.toast).toHaveText('People and external systems live in the Overview.');
  expect(await editor.level()).toBe('Overview');
  expect(await editor.lines(/= staff "Staff"/)).toEqual(['staff = staff "Staff"']);
  expect(await misplaced(editor)).toEqual([]);
  // it opens only if the text puts something in it, as a person
  await editor.select('Staff');
  await expect(editor.panel.locator('[data-action="open"]')).toHaveCount(0);
  await editor.code.fill('');
  await editor.code.pressSequentially('a = sta');
  await editor.page.keyboard.press('Control+Space');
  await expect(editor.page.getByRole('option').filter({ hasText: 'someone who works in the company' })).toBeVisible();
});

test('Change cloud leaves the people and the frame as they are', async ({ editor }) => {
  await start(editor);
  await editor.button('Menu').click();
  await editor.page.locator('#menu-cloud').click();
  await editor.page.locator('#change-cloud-menu').getByRole('menuitem', { name: 'AWS', exact: true }).click();
  await editor.waitDrawing();
  expect(await editor.lines(/= (staff|person|system|external) /)).toEqual(
    LANDSCAPE.split('\n').filter(l => /= (staff|person|system|external) /.test(l)),
  );
  expect(await editor.lines(/^events =/)).toEqual(['events = sqs "Order events" "Shared by the systems"']);
  expect(await misplaced(editor)).toEqual([]);
});

test.describe('in Portuguese', () => {
  test.use({ locale: 'pt-BR' });
  test('staff is Equipe', async ({ page }) => {
    await page.goto(pathToFileURL(path.join(TOOL, 'editor.html')).href);
    await page.locator('#toolbar [data-tool="more"]').click();
    await expect(page.locator('#types').getByRole('option').filter({ hasText: /^\s*Equipe/ })).toBeVisible();
  });
});

for (const style of ['sketch', 'c4', 'c4-classic'])
  test(`the copies of a landscape in ${style} have the frame, and only its boxes go with it`, async ({ editor }) => {
    for (const text of [LANDSCAPE, LANDSCAPE.replace(/^title.*\n/, '')]) {
      const name = text === LANDSCAPE ? 1 : 0;
      await editor.open(text, { style });
      await editor.menu('Export', 'Copy to Excalidraw');
      await expect(editor.toast).toHaveText('Level copied. Paste it into Excalidraw.');
      const { elements } = JSON.parse(await editor.copied()),
        words = elements.filter(e => e.type === 'text').map(e => e.text);
      expect(words.filter(t => t === 'Aurora Books').length, 'the name of the frame').toBe(name);
      expect(words.filter(t => t === '[Enterprise]').length).toBe(style === 'sketch' ? 0 : name);
      expect(JSON.stringify(elements)).not.toMatch(/undefined|null null/);
      await editor.menu('Export', 'Copy to draw.io');
      await expect(editor.toast).toHaveText('Level copied. Paste it into draw.io.');
      const cells = await editor.page.evaluate(xml => {
        const d = new DOMParser().parseFromString(xml.startsWith('%') ? decodeURIComponent(xml) : xml, 'text/xml');
        return [...d.querySelectorAll('mxCell')].map(c => {
          const o = c.parentNode.tagName === 'object' ? c.parentNode : c;
          return { id: o.getAttribute('id'), parent: c.getAttribute('parent'), name: o.getAttribute('c4Name'), type: o.getAttribute('c4Application') };
        });
      }, await editor.copied());
      const parentOf = id => cells.find(c => c.id === 'box-' + id).parent;
      for (const id of ['agent', 'shop', 'stock', 'events']) expect(parentOf(id), id).toBe('box-level');
      for (const id of ['reader', 'bank', 'issuer', 'level']) expect(parentOf(id), id).toBe('1');
      if (style !== 'sketch') {
        const frame = cells.find(c => c.id === 'box-level');
        expect([frame.name, frame.type]).toEqual([name ? 'Aurora Books' : '', 'Enterprise']);
      }
    }
  });
