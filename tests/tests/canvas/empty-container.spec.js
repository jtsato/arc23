// Dropping a box in the middle of a closed container with nothing inside makes it its first component. A container is any
// box inside a system, whatever its type (decision 5). "Move to…", in the menu of the box, does the same.
import { test, expect } from '../../helpers.js';

const go = (page, id) => page.evaluate(id => Arc23.editor.goTo(id), id),
  // drags to a point of the target, in parts of its size from its top left corner; gives the message and the orange marks
  onto = async (editor, box, target, [px, py] = [0.5, 0.5]) => {
    const b = await editor.box(target).boundingBox();
    return editor.drag(editor.box(box), b.x + b.width * px, b.y + b.height * py, async () => ({
      message: await editor.toast.innerText(),
      marks: await editor.drawing.locator('#overlay rect[stroke="#e8590c"]').count(),
    }));
  },
  // what each connection says, by the titles of its ends, and all that a box has besides its place
  content = page =>
    page.evaluate(() => {
      const { nodes, rels } = Arc23.editor.state.model,
        title = id => nodes.get(id).title;
      return {
        rels: rels.map(r => [title(r.a), title(r.b), r.dash, r.label, r.tech].join('|')).sort(),
        boxes: [...nodes.values()]
          .map(n => [n.title, n.kind, n.description, n.ownTech, JSON.stringify(n.metadata)].join('|'))
          .sort(),
      };
    });

const KINDS = { agnostic: 'service', aws: 'lambda', azure: 'azurefunctions', gcp: 'cloudrun' },
  shop = (kind = 'service') => `title "Shop"
web = web "Site"

s = system "Store" {
  api = ${kind} "API" "Takes orders"  // the entry
  pay = ${kind} "Pay" "Charges" "Go" { // the money
    // who answers for it
    metadata {
      squad: "Core"
    }
  }
  db = database "Orders"
  api -> pay "Charges with" "HTTPS" // on time
  pay --> db "Tells"
  web -> api "Asks"
}

web -> s.pay "Follows"
`;

for (const style of ['sketch', 'c4', 'c4-classic'])
  for (const theme of ['light', 'dark'])
    test(`a box enters an empty container, with one undo and redo, in ${style}, ${theme}`, { tag: '@browsers' }, async ({ editor }) => {
      const { page } = editor;
      for (const [cloud, kind] of Object.entries(KINDS)) {
        const text = shop(kind);
        await editor.open(text, { style });
        if ((await page.locator('html').getAttribute('data-theme')) !== theme) await page.locator('#theme').click();
        await editor.hideCode();
        await go(page, 's');
        const before = await content(page),
          { message, marks } = await onto(editor, 'Pay', 'API');
        expect(message, cloud).toBe('Drop: “Pay” enters “API”. 3 connections move with it');
        expect(marks, cloud).toBe(1);
        await expect(editor.toast, cloud).toContainText('“Pay” is now in “API”. 3 connections moved with it.');
        const moved = await editor.text();
        expect(moved).toContain(`  api = ${kind} "API" "Takes orders" { // the entry\n    pay = ${kind} "Pay" "Charges" "Go" { // the money\n      // who answers for it\n      metadata {\n        squad: "Core"\n      }\n    }\n  }\n`);
        expect(moved).toContain('"Charges with" "HTTPS" // on time');
        expect(await content(page)).toEqual(before);
        await page.keyboard.press('Control+z');
        expect(await editor.text()).toBe(text);
        await page.keyboard.press('Control+Shift+z');
        expect(await editor.text()).toBe(moved);
        await go(page, 's.api');
        await expect(editor.box('Pay')).toBeVisible();
        if (style !== 'sketch') await expect(editor.box('Pay')).toContainText('[Component');
      }
    });

test('a loose box from outside the system enters an empty container, and a taken name gets a number', async ({ editor }) => {
  const { page } = editor;
  const text = `s = system "Store" {
  api = service "API"
  pay = service "Pay"
}
api = worker "Loose"
api -> s.pay "Uses"
s.api --> api "Tells"
`;
  await editor.open(text);
  await editor.hideCode();
  await go(page, 's');
  const before = await content(page);
  expect((await onto(editor, 'Loose', 'Pay')).message).toContain('“Loose” enters “Pay”');
  expect(await content(page)).toEqual(before);
  expect(await page.evaluate(() => [...Arc23.editor.state.model.nodes.keys()].sort())).toEqual(['s', 's.api', 's.pay', 's.pay.api']);
  await page.keyboard.press('Control+z');
  expect(await editor.text()).toBe(text);
});

test('a position of the box in its old place goes with the same undo', async ({ editor }) => {
  const { page } = editor;
  const text = shop().replace('  api -> pay', '  direction horizontal\n  pay below api\n  db right-of pay\n  api -> pay');
  await editor.open(text);
  await editor.hideCode();
  await go(page, 's');
  await onto(editor, 'Pay', 'API');
  // both the one of the box and the one that named it
  await expect(editor.toast).toContainText('position hint');
  expect(await editor.text()).toContain('    pay = service "Pay"');
  expect(await editor.text()).not.toContain('pay below api');
  await page.keyboard.press('Control+z');
  expect(await editor.text()).toBe(text);
});

test('what cannot be a component stays out, and nothing changes', { tag: '@browsers' }, async ({ editor }) => {
  const { page } = editor;
  const text = `s = system "Store" {
  api = service "API"
  box = service "Box" {
    inner = service "Inner"
  }
  far = external "Partner"
}
p = person "Buyer"
p -> s.api "Asks"
`;
  await editor.open(text);
  await editor.hideCode();
  await go(page, 's');
  // it would put a box in a component
  const refused = await onto(editor, 'Box', 'API');
  expect(refused.message).toContain('A Component takes no elements inside');
  expect(refused.marks).toBe(0);
  expect(await editor.text()).toBe(text);
  expect((await onto(editor, 'Buyer', 'API')).message).not.toContain('enters “API”');
  expect(await editor.text()).toBe(text);
  // what is external is no container
  const b = await editor.box('Partner').boundingBox();
  const over = await editor.drag(editor.box('API'), b.x + b.width / 2, b.y + b.height / 2, async () => {
    const said = await editor.toast.innerText();
    await page.keyboard.press('Escape');
    return said;
  });
  expect(over).not.toContain('enters');
  expect(await editor.text()).toBe(text);
});

test('near the edge of an empty container, inside or below it, only the position changes', { tag: '@browsers' }, async ({ editor }) => {
  const { page } = editor;
  // the middle goes to 0.8 of the height
  for (const [down, enters] of [[0.77, true], [0.83, false], [0.95, false], [1.4, false]]) {
    await editor.open(shop());
    await editor.hideCode();
    await go(page, 's');
    const { message, marks } = await onto(editor, 'Orders', 'API', [0.5, down]);
    if (enters) expect(message, down).toContain('enters “API”');
    else {
      expect(message, down).toMatch(/^Drop: /);
      expect(message, down).not.toContain('enters');
    }
    expect(marks, down).toBe(enters ? 1 : 0);
    expect(await page.evaluate(() => Arc23.editor.state.model.nodes.has('s.db')), down).toBe(!enters);
  }
});

// the same three boxes in every place: in the middle, in a system out of the level, and deeper than a component
const PLACES = `s = system "Store" {
  api = service "API"
  box = service "Box" {
    inner = service "Inner"
  }
  db = database "Orders"
  far = external "Partner"
}
t = system "Other" {
  job = worker "Job"
}
api = worker "Loose"
s.db -> t.job "Feeds"
s.db -> api "Tells"
s.api -> s.db "Asks"
s.box.inner -> s.db "Asks"
`;

test('dropping on a container and "Move to…" take the same boxes and write the same text', { tag: '@browsers' }, async ({ editor }) => {
  const { page } = editor;
  await editor.open(PLACES);
  await editor.hideCode();
  // what the drag says in the middle of each box of the level, and what the list of the menu has
  const both = level =>
    page.evaluate(level => {
      const { editor } = Arc23;
      editor.goTo(level);
      const { nodes, self } = editor.state.scene,
        depth = id => id.split('.').length;
      return nodes
        .filter(box => box !== self)
        .flatMap(box => {
          const listed = editor.destinationsOf(box.id).map(n => n.id);
          return nodes
            .filter(n => n !== box && n !== self && depth(n.id) === 2)
            .map(n => {
              const owner = editor.findOwner(box, n.x, n.y, n.x + 100, n.y + 40);
              return [box.id, n.id, owner?.target === n && !owner.refused, listed.includes(n.id)];
            });
        });
    }, level);
  const seen = [...(await both('s')), ...(await both('s.db')), ...(await both('s.api'))];
  expect(seen.filter(([, , dropped, listed]) => dropped !== listed)).toEqual([]);
  for (const pair of ['s.db,s.api', 's.db,s.box', 'api,s.api']) expect(seen.map(String)).toContain(pair + ',true,true');
  for (const pair of ['s.box,s.api', 's.db,s.far']) expect(seen.map(String)).toContain(pair + ',false,false');

  await go(page, 's');
  await onto(editor, 'Orders', 'API');
  const dropped = await editor.text(),
    said = await editor.toast.innerText();
  expect(dropped).toContain('  api = service "API" {\n    db = database "Orders"\n  }\n');
  await page.keyboard.press('Control+z');
  expect(await editor.text()).toBe(PLACES);
  // only with the keyboard
  await editor.box('Orders').focus();
  await page.keyboard.press('Shift+F10');
  await page.keyboard.press('End');
  await page.keyboard.press('Enter');
  await expect(page.locator('#search-input')).toBeFocused();
  await page.keyboard.type('api');
  await expect(page.locator('#search').getByRole('option').first()).toHaveText(/^API/);
  await page.keyboard.press('Enter');
  await expect(page.locator('#search')).toBeHidden();
  expect(await editor.text()).toBe(dropped);
  await expect(editor.toast).toHaveText(said);
  await page.keyboard.press('Control+z');
  await expect.poll(() => editor.text()).toBe(PLACES);
});

test('a component takes no box, and a loose box of the Overview keeps only the position', { tag: '@browsers' }, async ({ editor }) => {
  const { page } = editor;
  await editor.open(`s = system "Store" {
  api = service "API" {
    one = service "One"
    two = service "Two"
    one -> two "Asks"
  }
}
a = web "Site"
b = web "Shop"
a -> b "Asks"
`);
  await editor.hideCode();
  const text = await editor.text(),
    ids = () => page.evaluate(() => [...Arc23.editor.state.model.nodes.keys()]),
    before = await ids();
  for (const [level, box, target] of [['s.api', 'One', 'Two'], ['', 'Site', 'Shop']]) {
    await go(page, level);
    const { message } = await onto(editor, box, target);
    expect(message, target).not.toContain('enters');
    expect(message, target).not.toContain('changes nothing');
    expect(await ids(), target).toEqual(before);
    await editor.write(text);
  }
});

test('of several boxes selected, only the one under the pointer enters', async ({ editor }) => {
  const { page } = editor;
  // the panel of the boxes covers none of them
  await page.setViewportSize({ width: 2200, height: 900 });
  await editor.open(shop());
  await editor.hideCode();
  await go(page, 's');
  await editor.useSelect();
  await page.keyboard.down('Shift');
  for (const title of ['Pay', 'Orders']) await editor.box(title).click(await editor.point(title));
  await page.keyboard.up('Shift');
  expect(await page.evaluate(() => Arc23.editor.selectedIds().sort())).toEqual(['s.db', 's.pay']);
  await onto(editor, 'Pay', 'API');
  expect(await page.evaluate(() => [...Arc23.editor.state.model.nodes.keys()].sort())).toEqual(['s', 's.api', 's.api.pay', 's.db', 'web']);
  await page.keyboard.press('Control+z');
  expect(await editor.text()).toBe(shop());
});

test('in Portuguese', async ({ editor }) => {
  const { page } = editor;
  await editor.open(shop());
  await editor.hideCode();
  await go(page, 's');
  await page.evaluate(() => document.querySelector('[data-language=pt]').click());
  const from = await editor.box('Pay').boundingBox(),
    to = await editor.box('API').boundingBox();
  await page.mouse.move(from.x + from.width / 2, from.y + from.height * 0.3);
  await page.mouse.down();
  await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 6 });
  await expect(editor.toast).toHaveText('Soltar: “Pay” entra em “API”. 3 conexões vão junto');
  await page.mouse.up();
  await expect(editor.toast).toContainText('“Pay” agora está em “API”. 3 conexões foram junto.');
});

test.describe('with a finger', () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 } });

  for (const style of ['sketch', 'c4', 'c4-classic'])
    test(`a box enters an empty container on a narrow screen, in ${style}`, async ({ editor }) => {
      const { page } = editor;
      await editor.open(shop(), { style });
      await editor.hideCode();
      await go(page, 's');
      await editor.useSelect();
      const cdp = await page.context().newCDPSession(page),
        touch = (type, ...points) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points.map(([x, y]) => ({ x, y, id: 0 })) }),
        a = await editor.box('Pay').boundingBox(),
        b = await editor.box('API').boundingBox(),
        from = [a.x + a.width / 2, a.y + a.height * 0.3],
        to = [b.x + b.width / 2, b.y + b.height / 2];
      await touch('touchStart', from);
      for (let i = 1; i <= 6; i++) await touch('touchMove', from.map((v, k) => v + ((to[k] - v) * i) / 6));
      await expect(editor.toast).toHaveText('Drop: “Pay” enters “API”. 3 connections move with it');
      await expect(editor.drawing.locator('#overlay rect[stroke="#e8590c"]')).toHaveCount(1);
      await touch('touchEnd');
      await expect.poll(() => page.evaluate(() => Arc23.editor.state.model.nodes.has('s.api.pay'))).toBe(true);
      await editor.undo();
      expect(await editor.text()).toBe(shop());
    });
});
