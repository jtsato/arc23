import { test, expect, model, STYLES } from '../../helpers.js';

const BASE = `shop = system "Shop" {
  api = service "API"
  db = database "Database" {
    t = component "Table"
  }
  cache = cache "Cache"

  api -> db.t "Reads the" "SQL"  // main
}
mail = external "Email"
bank = external "Payment"

shop.api -> mail "Notifies by" "SMTP"
shop.api -> bank "Charges through"
`;

test('connecting with two clicks and completing the sentence', { tag: '@browsers' }, async ({ editor }) => {
  await editor.open(BASE);
  await editor.enter('Shop');
  await editor.button('Connect').click();
  await editor.box('API').click({ position: { x: 10, y: 10 } });
  await editor.box('Cache').click({ position: { x: 10, y: 10 } });
  await editor.page.keyboard.type('Looks up in the');
  await editor.panel.getByLabel('Protocol').fill('RESP');
  await editor.panel.getByLabel('Asynchronous message').check();
  expect(await editor.lines(/-> cache/)).toEqual(['api --> cache "Looks up in the" "RESP"']);
});

test('connecting by dragging from one box to another', { tag: '@browsers' }, async ({ editor }) => {
  await editor.open(BASE);
  await editor.enter('Shop');
  await editor.page.keyboard.press('l');
  const b = await editor.box('Cache').boundingBox();
  await editor.drag(editor.box('Database'), b.x + 20, b.y + 20);
  expect(await editor.lines(/^db -> cache/)).toEqual(['db -> cache']);
});

test('reversing and deleting an arrow', async ({ editor }) => {
  await editor.open(BASE);
  await editor.enter('Shop');
  await editor.selectArrow('shop.api', 'mail');
  await editor.panel.getByRole('button', { name: 'Reverse' }).click();
  expect(await editor.lines(/SMTP/)).toEqual(['mail -> shop.api "Notifies by" "SMTP"']);
  await editor.panel.getByRole('button', { name: 'Delete' }).click();
  expect(await editor.lines(/SMTP/)).toEqual([]);
});

for (const style of STYLES) {
  test(`moving an end by dragging, in ${style}`, async ({ editor }) => {
    await editor.open(BASE, { style });
    await editor.hideCode();
    await editor.enter('Shop');
    await editor.selectArrow('shop.api', 'shop.db');
    const b = await editor.box('Cache').boundingBox();
    expect(
      await editor.drag(editor.drawing.locator('.handle[data-end=b]'), b.x + b.width / 2, b.y + b.height / 2, () =>
        editor.toast.innerText(),
      ),
    ).toBe('Drop: the arrow points to “Cache”');
    expect(await editor.lines(/main/)).toEqual(['api -> cache "Reads the" "SQL"  // main']);
    await editor.undo();
    expect(await editor.text()).toBe(BASE);
  });
}

test('Esc cancels moving an end', async ({ editor }) => {
  await editor.open(BASE);
  await editor.hideCode();
  await editor.enter('Shop');
  await editor.selectArrow('shop.api', 'shop.db');
  const b = await editor.box('Cache').boundingBox();
  await editor.drag(editor.drawing.locator('.handle[data-end=b]'), b.x + 30, b.y + 30, () =>
    editor.page.keyboard.press('Escape'),
  );
  expect(await editor.text()).toBe(BASE);
});

test('ends that are not allowed: the same box and both outside', async ({ editor }) => {
  await editor.open(BASE);
  await editor.hideCode();
  await editor.enter('Shop');
  await editor.selectArrow('shop.api', 'mail');
  let b = await editor.box('API').boundingBox();
  expect(
    await editor.drag(editor.drawing.locator('.handle[data-end=b]'), b.x + b.width / 2, b.y + b.height / 2, () =>
      editor.toast.innerText(),
    ),
  ).toBe('An arrow needs two different elements.');
  b = await editor.box('Payment').boundingBox();
  // the box may be behind the panel: uses the list, which does not offer it
  await expect(editor.panel.getByLabel('From').getByRole('option', { name: 'Payment' })).toHaveCount(0);
  expect(await editor.text()).toBe(BASE);
});

test('moving the ends from the panel, with one end in an inner part', async ({ editor }) => {
  await editor.open(BASE);
  await editor.enter('Shop');
  await editor.selectArrow('shop.api', 'shop.db');
  await expect(editor.panel.getByLabel(/^To/).locator('option:checked')).toHaveText('Database › Table');
  await editor.panel.getByLabel('From').selectOption({ label: 'Cache' });
  expect(await editor.lines(/main/)).toEqual(['cache -> db.t "Reads the" "SQL"  // main']);
});

// between two outer elements that the shop is linked to, with one more system that it is not
const OUTSIDE = BASE + 'mail -> bank "Sends the receipts of the" "HTTPS"\nother = external "Other"\nmail -> other "Asks"\n';

for (const style of STYLES)
  test(`an arrow between two elements outside the frame is as any other, in ${style}`, { tag: '@browsers' }, async ({ editor }) => {
    await editor.open(OUTSIDE, { style });
    await editor.hideCode();
    await editor.enter('Shop');
    await expect(editor.arrow('mail', 'bank')).toContainText('receipts');
    await expect(editor.box('Other')).toHaveCount(0);
    await expect(editor.status).toHaveText('Code and diagram change together.');
    await editor.selectArrow('mail', 'bank');
    const sentence = editor.panel.getByLabel('Sentence');
    await expect(sentence).toHaveValue('Sends the receipts of the');
    await editor.panel.getByRole('button', { name: 'Reverse' }).click();
    await expect(editor.arrow('bank', 'mail')).toHaveCount(1);
    expect(await editor.lines(/HTTPS/)).toEqual(['bank -> mail "Sends the receipts of the" "HTTPS"']);
    await sentence.fill('Writes to the');
    await sentence.press('Tab');
    await expect(editor.arrow('bank', 'mail')).toContainText('Writes to the');
    expect(await editor.lines(/HTTPS/)).toEqual(['bank -> mail "Writes to the" "HTTPS"']);
    await editor.panel.getByRole('button', { name: 'Delete' }).click();
    await expect(editor.arrow('bank', 'mail')).toHaveCount(0);
    expect(await editor.lines(/HTTPS/)).toEqual([]);
    // the two stay, linked to the shop
    await expect(editor.box('Email')).toHaveCount(1);
    await expect(editor.box('Payment')).toHaveCount(1);
    // what is typed right after another change is in the step of that one
    for (let i = 0; i < 3 && (await editor.text()) !== OUTSIDE; i++) await editor.undo();
    expect(await editor.text()).toBe(OUTSIDE);
    await expect(editor.arrow('mail', 'bank')).toContainText('receipts');
  });

test('an end of an arrow outside the frame goes to another element outside, or to one inside', async ({ editor }) => {
  const text = OUTSIDE.replace('mail -> other "Asks"', 'shop.api -> other "Asks"');
  await editor.open(text);
  await editor.enter('Shop');
  await editor.selectArrow('mail', 'bank');
  await editor.panel.getByLabel(/^To/).selectOption({ label: 'Other' });
  expect(await editor.lines(/HTTPS/)).toEqual(['mail -> other "Sends the receipts of the" "HTTPS"']);
  await expect(editor.arrow('mail', 'other')).toHaveCount(1);
  await editor.panel.getByLabel('From').selectOption({ label: 'Cache' });
  expect(await editor.lines(/HTTPS/)).toEqual(['shop.cache -> other "Sends the receipts of the" "HTTPS"']);
  for (let i = 0; i < 2 && (await editor.text()) !== text; i++) await editor.undo();
  expect(await editor.text()).toBe(text);
});

// inside a container, what is outside may also be a part beside it or a queue, and no arrow between them shows there
const BESIDE = `s = system "Shop" {
  a = service "Api" {
    k = component "Core"
    m = component "Mail part"
    k -> m "Calls"
  }
  b = service "Worker"
  a.k -> b "Queues"
}
q = queue "Events"
p = person "Client"
e = external "Bank"
f = external "Post"
p -> s.a.k "Uses"
s.a.k -> e "Asks"
s.a.m -> f "Sends"
s.a.m -> q "Publishes"
e -> p "Writes to" "SMTP"
`;

test('an end outside only goes where the arrow still shows, by the lists and by dragging', { tag: '@browsers' }, async ({ editor }) => {
  await editor.open(BESIDE);
  await editor.hideCode();
  await editor.enter('Shop');
  await editor.enter('Api');
  await editor.selectArrow('e', 'p');
  for (const end of ['From', /^To/]) {
    const list = editor.panel.getByLabel(end);
    await expect(list.getByRole('option', { name: 'Post' })).toHaveCount(1);
    await expect(list.getByRole('option', { name: 'Core' })).toHaveCount(1);
    for (const name of ['Worker', 'Events']) await expect(list.getByRole('option', { name })).toHaveCount(0);
  }
  for (const name of ['Worker', 'Events']) {
    const b = await editor.box(name).boundingBox();
    expect(
      await editor.drag(editor.drawing.locator('.handle[data-end=a]'), b.x + b.width / 2, b.y + b.height / 2, () =>
        editor.toast.innerText(),
      ),
    ).toBe('A connection between these two elements does not show in “Api”.');
    expect(await editor.text()).toBe(BESIDE);
    await expect(editor.arrow('e', 'p')).toHaveCount(1);
  }
  await editor.panel.getByLabel('From').selectOption({ label: 'Post' });
  await expect(editor.arrow('f', 'p')).toHaveCount(1);
  // and from outside to inside
  await editor.panel.getByLabel('From').selectOption({ label: 'Mail part' });
  await expect(editor.arrow('s.a.m', 'p')).toHaveCount(1);
  expect(await editor.lines(/SMTP/)).toEqual(['s.a.m -> p "Writes to" "SMTP"']);
});

test('at the level of a system, an end outside goes to a queue, and one of several joined goes alone', async ({ editor }) => {
  const text = BESIDE.replace('e = external "Bank"', 'e = system "Bank" {\n  x = service "Desk"\n  y = service "Phone"\n}').replace(
    'e -> p "Writes to" "SMTP"',
    'e.x -> p "Writes to" "SMTP"\ne.y -> p "Calls"',
  );
  await editor.open(text);
  await editor.enter('Shop');
  await expect(editor.arrow('e', 'p')).toContainText('+1');
  await editor.selectArrow('e', 'p');
  await editor.panel.getByLabel(/^To/).selectOption({ label: 'Events' });
  await expect(editor.arrow('e', 'q')).toHaveCount(1);
  await expect(editor.arrow('e', 'p')).not.toContainText('+1');
  expect(await editor.lines(/SMTP|Calls"$/)).toEqual(['k -> m "Calls"', 'e.x -> q "Writes to" "SMTP"', 'e.y -> p "Calls"']);
});

test('connecting two elements outside the frame shows the arrow and asks for its sentence', async ({ editor }) => {
  await editor.open(BASE);
  await editor.enter('Shop');
  await editor.button('Connect').click();
  await editor.box('Email').click({ position: { x: 10, y: 10 } });
  await editor.box('Payment').click({ position: { x: 10, y: 10 } });
  await editor.page.keyboard.type('Sends the receipts of the');
  await editor.page.keyboard.press('Tab');
  await expect(editor.arrow('mail', 'bank')).toContainText('receipts');
  expect(await editor.lines(/^mail ->/)).toEqual(['mail -> bank "Sends the receipts of the"']);
});

const WHOLE = BASE + 'ai = ai "Model"\nshop -> ai "Asks for suggestions from the" "HTTPS"\n';

for (const style of STYLES)
  test(`connection to the whole system: normal box, with the arrow at the border of the frame, in ${style}`, async ({
    editor,
  }) => {
    await editor.open(WHOLE, { style });
    await editor.hideCode();
    await editor.enter('Shop');
    await expect(editor.status).toHaveText('Code and diagram change together.');
    await expect(editor.drawing).not.toContainText('Connected to the whole');
    const arrow = editor.arrow('shop', 'ai');
    await expect(arrow).toContainText('Asks');
    await expect(arrow).toContainText('[HTTPS]');
    expect(await editor.box('Model').evaluate(n => getComputedStyle(n).opacity)).toBe('1');
    // the arrow starts at the border, on the outside
    const d = await arrow.evaluate(g => {
      const p = g.querySelector('.hit-path').getPointAtLength(0),
        r = g.ownerSVGElement.querySelector(':scope > rect'),
        [x, y, w, h] = ['x', 'y', 'width', 'height'].map(a => +r.getAttribute(a));
      return Math.max(x - p.x, p.x - x - w, y - p.y, p.y - y - h);
    });
    expect(d).toBeGreaterThan(0);
    expect(d).toBeLessThan(16);
  });

test('connection to the whole system: detailing with the end of the arrow and from the panel', async ({ editor }) => {
  await editor.open(WHOLE);
  await editor.hideCode();
  await editor.enter('Shop');
  await editor.selectArrow('shop', 'ai');
  await expect(editor.panel.getByLabel('From').locator('option:checked')).toHaveText('Shop (whole)');
  const b = await editor.box('Database').boundingBox();
  expect(
    await editor.drag(editor.drawing.locator('.handle[data-end=a]'), b.x + b.width / 2, b.y + b.height / 2, () =>
      editor.toast.innerText(),
    ),
  ).toBe('Drop: the arrow starts at “Database”');
  expect(await editor.lines(/suggestions/)).toEqual(['shop.db -> ai "Asks for suggestions from the" "HTTPS"']);
  // and back to the whole system
  await editor.panel.getByLabel('From').selectOption({ label: 'Shop (whole)' });
  expect(await editor.lines(/suggestions/)).toEqual(['shop -> ai "Asks for suggestions from the" "HTTPS"']);
  await editor.select('Model');
  await editor.panel.getByLabel('Connected to').selectOption({ label: 'Cache' });
  expect(await editor.lines(/suggestions/)).toEqual(['shop.cache -> ai "Asks for suggestions from the" "HTTPS"']);
});

// the connection of the parent does not stay in the text when the child is connected
test('connecting the child turns the connection of the parent into its own, in both systems', async ({ editor }) => {
  const t =
      'a = system "A" {\n  x = service "X"\n  z = service "Z"\n}\nb = system "B" {\n  y = service "Y"\n}\na -> b "Uses the" "HTTPS"  // note\n',
    allArrows = () => editor.lines(/->/);
  await editor.open(t);
  await editor.hideCode();
  await editor.enter('A');
  const connect = async (o, d) => {
    await editor.button('Connect').click();
    for (const c of [o, d]) await editor.box(c).click(await editor.point(c));
  };
  await connect('X', 'B');
  expect(await allArrows()).toEqual(['a.x -> b "Uses the" "HTTPS"  // note']);
  await expect(editor.toast).toContainText('The connection “A” → “B” is now “X” → “B”.');
  await expect(editor.panel.getByLabel('Sentence')).toHaveValue('Uses the');
  await editor.page.locator('#levels .level-step').first().click();
  await editor.enter('B');
  await connect('A', 'Y');
  expect(await allArrows()).toEqual(['a.x -> b.y "Uses the" "HTTPS"  // note']);
  // what is not a detail of the same connection is still a new arrow
  await editor.page.locator('#levels .level-step').first().click();
  await editor.enter('A');
  await connect('Z', 'B');
  expect((await allArrows()).length).toBe(2);
  await connect('B', 'X');
  expect((await allArrows()).length).toBe(3);
  for (let i = 0; i < 4; i++) await editor.undo();
  expect(await editor.text()).toBe(t);
});

test('connection to the whole system: moving the outer box writes the position, and the copy takes the arrow', async ({
  editor,
}) => {
  await editor.open(WHOLE);
  await editor.hideCode();
  await editor.enter('Shop');
  const m = await editor.frame(),
    b = await editor.box('Model').boundingBox();
  await editor.drag(editor.box('Model'), m.x + m.width / 2, m.y + m.height + b.height * 0.8);
  expect((await editor.hints()).some(l => l.startsWith('ai '))).toBe(true);
  await expect(editor.arrow('shop', 'ai')).toHaveCount(1);
  await editor.menu('Export', 'Copy to Excalidraw');
  const E = JSON.parse(await editor.page.evaluate(() => navigator.clipboard.readText())).elements,
    copied = E.filter(e => e.type === 'arrow');
  expect(copied.length).toBe(await editor.drawing.locator('.g').count());
  for (const f of copied)
    for (const p of ['startBinding', 'endBinding'])
      expect(E.some(e => e.id === f[p].elementId && e.type === 'rectangle')).toBe(true);
});

test('parallel arrows written to a collapsed box can each be edited directly', async ({ editor }) => {
  await editor.open(model('three-levels').replace('client -> bank.app', 'client -> bank'));
  await editor.selectArrow('client', 'bank');
  await editor.button('Close panel').click();
  await editor.write((await editor.text()) + 'client -> bank "Checks the balance in"\n');
  await expect(editor.arrow('client', 'bank')).toHaveCount(2);
  const before = await editor.text();
  await editor.selectArrow('client', 'bank', 1);
  await expect(editor.panel.getByLabel('Sentence')).toHaveValue('Checks the balance in');
  await editor.panel.getByLabel('Sentence').fill('Reads');
  expect(await editor.text()).toBe(before.replace('Checks the balance in', 'Reads'));
  await editor.button('Close panel').click();
  await editor.selectArrow('client', 'bank', 0);
  await expect(editor.panel.getByLabel('Sentence')).not.toHaveValue('Reads');
});

test('a pending deletion of a parallel arrow does not select its neighbour', async ({ editor }) => {
  const remaining = 'a = person "User"\nb = system "Shop"\na -> b "Reads"\n';
  await editor.open(remaining + 'a -> b "Writes"\n');
  await editor.useSelect();
  const arrows = editor.arrow('a', 'b');
  await expect(arrows).toHaveCount(2);
  // Queue the edit immediately before the canvas handles the press, while both arrows are still visible.
  const point = await arrows.nth(1).locator('.hit-path').evaluate((path, text) => {
    window.addEventListener('pointerdown', () => {
      const source = document.querySelector('#source');
      source.value = text;
      source.dispatchEvent(new Event('input', { bubbles: true }));
    }, { capture: true, once: true });
    const p = path.getPointAtLength(path.getTotalLength() * 0.12).matrixTransform(path.getScreenCTM());
    return [p.x, p.y];
  }, remaining);
  await editor.page.mouse.click(...point);
  await expect(arrows).toHaveCount(1);
  await expect(editor.panel).toBeHidden();
});

// every way of connecting two boxes that are on the screen
const CONNECT = {
  click: async (editor, from, to) => {
    await editor.button('Connect').click();
    await editor.box(from).click(await editor.point(from));
    await editor.box(to).click(await editor.point(to));
  },
  drag: async (editor, from, to) => {
    await editor.button('Connect').click();
    const b = await editor.box(to).boundingBox();
    await editor.drag(editor.box(from), b.x + 20, b.y + 20);
  },
  keyboard: async (editor, from, to) => {
    await editor.box(from).focus();
    await editor.page.keyboard.press('l');
    await editor.page.keyboard.press('Enter');
    await editor.box(to).focus();
    await editor.page.keyboard.press('Enter');
  },
  panel: async (editor, from, to) => {
    await editor.select(from);
    await editor.panel.getByRole('button', { name: 'Connect' }).click();
    await editor.box(to).click(await editor.point(to));
  },
};
const REPEATED = `web = system "Web"
shop = system "Shop" {
  api = service "API"
  db = database "Database"
  api -> db "Reads the"
}
web -> shop "Sells through the"
`;

for (const [way, connect] of Object.entries(CONNECT))
  test(`connecting the same boxes again goes to the connection with no sentence: ${way}`, { tag: '@browsers' }, async ({ editor }) => {
    const { page } = editor,
      sentence = editor.panel.getByLabel('Sentence');
    await editor.open(REPEATED);
    for (const [from, to, line] of [
      ['Web', 'Shop', 'web -> shop'],
      ['API', 'Database', 'api -> db'],
    ]) {
      if (from === 'API') await editor.enter('Shop');
      const before = await editor.text();
      await connect(editor, from, to);
      await expect(sentence).toBeFocused();
      const once = await editor.text();
      expect(await editor.lines(new RegExp(`^${line}$`))).toEqual([line]);
      await page.keyboard.press('Escape');
      await expect(editor.panel).toBeHidden();
      await connect(editor, from, to);
      await expect(sentence).toBeFocused();
      await expect(sentence).toHaveValue('');
      expect(await editor.text()).toBe(once);
      // the second time is not a step of undo
      await editor.undo();
      expect(await editor.text()).toBe(before);
    }
  });

for (const [title, level, from, to, before, after] of [
  [
    'its names written with other paths',
    'Shop',
    'API',
    'Database',
    'shop = system "Shop" {\n  api = service "API"\n  db = database "Database"\n}\nshop.api -> shop.db\n',
    'shop.api -> shop.db "Reads"',
  ],
  [
    'a whole system at one end, from the Overview',
    '',
    'Shop',
    'Email',
    'mail = external "Email"\nshop = system "Shop" {\n  api = service "API"\n}\nshop.api -> mail "Sends"\nshop -> mail\n',
    'shop -> mail "Reads"',
  ],
  [
    'a whole system at one end, from its frame',
    'Shop',
    'Shop',
    'Email',
    'mail = external "Email"\nshop = system "Shop"\nshop -> mail\n',
    'shop -> mail "Reads"',
  ],
  [
    'an arrow that gathers several, one with no sentence',
    '',
    'Shop',
    'Email',
    'mail = external "Email"\nshop = system "Shop" {\n  api = service "API"\n  db = database "Database"\n}\nshop.api -> mail "Sends"\nshop.db -> mail\n',
    'shop.db -> mail "Reads"',
  ],
  [
    'only a protocol',
    '',
    'Shop',
    'Email',
    'mail = external "Email"\nshop = system "Shop"\nshop -> mail "" "SMTP"\n',
    'shop -> mail "Reads" "SMTP"',
  ],
])
  test(`Connect finds the connection with no sentence: ${title}`, async ({ editor }) => {
    await editor.open(before);
    if (level) await editor.enter(level);
    await CONNECT.keyboard(editor, from, to);
    await expect(editor.panel.getByLabel('Sentence')).toBeFocused();
    expect(await editor.text()).toBe(before);
    await editor.page.keyboard.type('Reads');
    expect(await editor.lines(/Reads/)).toEqual([after]);
    expect((await editor.lines()).length).toBe(before.trim().split('\n').length);
  });

test('Connect still writes a line when the others say something, go the other way or are asynchronous', async ({ editor }) => {
  await editor.open('a = system "A"\nb = system "B"\na -> b "One"\na -> b "Two"\nb -> a\na --> b\n');
  await CONNECT.click(editor, 'A', 'B');
  await expect(editor.panel.getByLabel('Sentence')).toBeFocused();
  await editor.page.keyboard.type('Three');
  expect(await editor.lines(/-> [ab]\b/)).toEqual(['a -> b "One"', 'a -> b "Two"', 'b -> a', 'a --> b', 'a -> b "Three"']);
});

// two boxes with the same name in the code, one of them inside the system: a connection to the outer one leaves the block
const twoNames = (...links) => `s = system "Shop" {
  a = service "Inner"
  b = service "Basket"
  c = service "Cart"
${links.map(l => '  ' + l).join('\n')}
}
a = external "Outer"
a -> s.b "Fills the"
`;
for (const [title, end, links, line, back] of [
  ['To, with another connection after it', 'To', ['c -> b "x"', 'c -> a "k"'], 's.c -> a "x"', 'Cart'],
  ['From, with another connection after it', 'From', ['b -> c "x"', 'c -> a "k"'], 'a -> s.c "x"', 'Outer'],
  ['To, the last one of the block', 'To', ['c -> a "k"', 'c -> b "x"'], 's.c -> a "x"', 'Cart'],
])
  test(`the focus stays in the end changed in the panel, and Esc goes back to the box: ${title}`, { tag: '@browsers' }, async ({
    editor,
  }) => {
    const { page } = editor;
    await editor.open(twoNames(...links));
    await editor.enter('Shop');
    await editor.selectArrow(...(end === 'To' ? ['s.c', 's.b'] : ['s.b', 's.c']));
    const field = editor.panel.getByLabel(new RegExp('^' + end));
    await field.focus();
    await field.selectOption({ label: 'Outer' });
    expect(await editor.lines(/"x"/)).toEqual([line]);
    await expect(field).toBeFocused();
    await expect(field.locator('option:checked')).toHaveText('Outer');
    await page.keyboard.press('Escape');
    await expect(editor.panel).toBeHidden();
    await expect(editor.box(back)).toBeFocused();
  });

test('an end changed in the panel that the list of connected boxes opened goes back to the box of the list', { tag: '@browsers' }, async ({
  editor,
}) => {
  const { page } = editor;
  await editor.open(twoNames('c -> a "k"', 'c -> b "x"'));
  await editor.enter('Shop');
  await editor.box('Basket').focus();
  await page.keyboard.press('g');
  // its first row is the connection that comes from Cart
  await page.keyboard.press('Control+Enter');
  await expect(editor.panel).toBeVisible();
  const field = editor.panel.getByLabel(/^To/);
  await field.focus();
  await field.selectOption({ label: 'Outer' });
  await expect(field).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(editor.box('Basket')).toBeFocused();
});

// One inside the other: no level showed the connection between them, and nothing said so
const NESTED = `store = system "Store" {
  orders = service "Orders" {
    api = component "API"
  }
  site = component "Site"
  site -> orders "Sends orders to" "HTTPS"
}
`;
for (const [way, text, ends] of [
  ['source into the target', NESTED, ['store.orders.site', 'store.orders']],
  ['target into the source', NESTED.replace('site -> orders', 'orders -> site'), ['store.orders', 'store.orders.site']],
])
  test(`dragging the ${way}: the arrow goes between the element and the frame, inside`, async ({ editor }) => {
    await editor.open(text);
    await editor.enter('Store');
    await editor.hideCode();
    await expect(editor.arrow('store.site', 'store.orders').or(editor.arrow('store.orders', 'store.site'))).toHaveCount(1);
    const b = await editor.box('Orders').boundingBox();
    await editor.drag(editor.box('Site'), b.x + b.width / 2, b.y + b.height / 2, () => expect(editor.toast).toHaveText(/^Drop: “Site” enters “Orders”/));
    await expect.poll(() => editor.lines(/Sends orders to/)).toHaveLength(1);
    if ((await editor.level()) !== 'Orders') await editor.enter('Orders');
    await expect(editor.arrow(...ends)).toHaveCount(1);
    await expect(editor.arrow(...ends)).toContainText('Sends orders to');
    const [line, frame] = await Promise.all([editor.arrow(...ends).boundingBox(), editor.frame()]);
    expect(line.width + line.height).toBeGreaterThan(30);
    expect(frame).toBeTruthy();
    await editor.undo();
    expect(await editor.text()).toBe(text);
  });

test('the arrow to the frame from inside: its properties, its other end, reversing and deleting', async ({ editor }) => {
  const text = NESTED.replace('    api = component "API"\n', '    api = component "API"\n    site = component "Site"\n    site -> orders "Tells"\n').replace(/^ {2}site = .*\n.*\n/m, '');
  await editor.open(text);
  await editor.enter('Store');
  await editor.enter('Orders');
  await editor.selectArrow('store.orders.site', 'store.orders');
  await expect(editor.panel.locator('#link-b option:checked')).toHaveText(/Orders/);
  await editor.panel.locator('#link-a').selectOption({ label: 'API' });
  expect(await editor.lines(/Tells/)).toEqual(['api -> orders "Tells"']);
  await expect(editor.arrow('store.orders.api', 'store.orders')).toHaveCount(1);
  await editor.undo();
  expect(await editor.text()).toBe(text);
  await editor.selectArrow('store.orders.site', 'store.orders');
  await editor.panel.getByRole('button', { name: 'Reverse' }).click();
  await expect(editor.arrow('store.orders', 'store.orders.site')).toHaveCount(1);
  await editor.panel.getByRole('button', { name: 'Delete' }).click();
  expect(await editor.lines(/Tells/)).toEqual([]);
});

test('an element connected to itself: a notice with the line, in both languages, and the drawing stays', async ({ editor }) => {
  const text = 'a = web "Site"\nb = service "API"\na -> b "Calls"\n';
  await editor.open(text);
  await editor.write(text + 'a -> a "Retries"\n');
  await expect(editor.toast).toHaveText('Line 4: the connection of “Site” to itself does not show in the diagram.');
  await expect(editor.arrow('a', 'b')).toHaveCount(1);
  expect(await editor.titles()).toEqual(['API', 'Site']);
  // one more is new, and the line of the other changed
  await editor.write('\n' + text + 'a -> a "Retries"\na -> a "Again"\n');
  await expect(editor.toast).toHaveText('Line 6: the connection of “Site” to itself does not show in the diagram.');
  await editor.menu('Preferences');
  await editor.page.getByRole('menuitemradio', { name: 'Português' }).click();
  await editor.page.keyboard.press('Escape');
  await editor.code.fill(text + 'b -> b\n');
  await expect(editor.toast).toHaveText('Linha 4: a conexão de “API” com ele mesmo não aparece no diagrama.');
});

test('opening a drawing with an element connected to itself inside a system says it too, without closing anything', async ({ editor }) => {
  await editor.open(BASE);
  await editor.load(BASE.replace('  cache = cache "Cache"\n', '  cache = cache "Cache"\n  cache -> cache "Renews"\n  api -> api "Retries"\n'));
  await expect(editor.toast).toHaveText('Lines 7 and 8: connections of an element to itself do not show in the diagram: “Cache” and “API”.');
  await editor.enter('Shop');
  await expect(editor.box('Cache')).toBeVisible();
});

test('the copies have the arrows from inside to the frame, attached to both', async ({ editor }) => {
  const text = 'o = system "Orders" {\n  site = web "Site"\n  site -> o "Sends orders to" "HTTPS"\n  o --> site "Answers"\n}\n';
  for (const style of STYLES) {
    await editor.open(text, { style });
    await editor.enter('Orders');
    await expect(editor.drawing.locator('.g')).toHaveCount(2);
    await editor.menu('Export', 'Copy to draw.io');
    await expect.poll(() => editor.copied()).toContain('mxGraphModel');
    const xml = await editor.copied();
    expect(xml, style).toMatch(/source="box-o-site" target="box-o"/);
    expect(xml, style).toMatch(/source="box-o" target="box-o-site"/);
    await editor.menu('Export', 'Copy to Excalidraw');
    await expect.poll(() => editor.copied()).toContain('"elements"');
    const { elements } = JSON.parse(await editor.copied()),
      arrows = elements.filter(e => e.type === 'arrow'),
      frame = elements.reduce((a, b) => (a.width * a.height >= b.width * b.height ? a : b));
    expect(arrows, style).toHaveLength(2);
    expect([arrows[0].endBinding.elementId, arrows[1].startBinding.elementId], style).toEqual([frame.id, frame.id]);
    for (const { x, y, points } of arrows)
      for (const [dx, dy] of points) {
        expect(x + dx > frame.x && x + dx < frame.x + frame.width, style).toBe(true);
        expect(y + dy > frame.y && y + dy < frame.y + frame.height, style).toBe(true);
      }
  }
});

// Inside Orders, the arrow from one element to the frame, and another that leaves to the outside: the text of the first sat on
// the line of the second
const INSIDE = `store = system "Store" {
  orders = service "Orders" {
    direction vertical
    api = component "API"
    site = component "Site"
    site -> api "Opens"
    api -> orders "Sends orders to" "HTTPS"
  }
  bank = database "Base"
  orders.api -> bank "Reads"
}
`;
// how many points of the other lines are under the text of the arrow to the frame
const underText = editor =>
  editor.page.evaluate(() => {
    const all = [...document.querySelectorAll('#drawing .g')],
      own = all.find(g => g.dataset.b === 'store.orders'),
      texts = [...own.querySelectorAll('text')].map(t => t.getBoundingClientRect());
    if (!texts.length) throw new Error('no text');
    let n = 0;
    for (const g of all.filter(g => g !== own)) {
      const path = g.querySelector('.hit-path'),
        length = path.getTotalLength();
      for (let d = 0; d <= length; d += 2) {
        const { x, y } = path.getPointAtLength(d).matrixTransform(path.getScreenCTM());
        if (texts.some(r => x > r.left && x < r.right && y > r.top && y < r.bottom)) n++;
      }
    }
    return n;
  });
for (const style of ['sketch', 'c4', 'c4-classic'])
  for (const from of ['api', 'site'])
    test(`the text of an arrow to the frame is not over the line of another one: ${style}, from ${from}`, async ({ editor }) => {
      await editor.open(INSIDE.replace('api -> orders', from + ' -> orders'), { style });
      await editor.enter('Store');
      await editor.enter('Orders');
      await expect(editor.arrow('store.orders.' + from, 'store.orders')).toContainText('Sends');
      expect(await underText(editor)).toBe(0);
    });

test('on a phone, a click anywhere on the line of another arrow opens that one, and not the arrow to the frame', async ({ editor }) => {
  await editor.open(INSIDE.replace('api -> orders', 'site -> orders'));
  await editor.enter('Store');
  await editor.enter('Orders');
  await editor.hideCode();
  await editor.page.setViewportSize({ width: 390, height: 844 });
  await editor.useSelect();
  await expect(editor.arrow('store.orders.site', 'store.orders')).toContainText('Sends');
  expect(await underText(editor)).toBe(0);
  for (const at of [0.25, 0.5, 0.75]) {
    const [x, y] = await editor
      .arrow('store.orders.site', 'store.orders.api')
      .locator('.hit-path')
      .evaluate((h, at) => {
        const q = h.getPointAtLength(h.getTotalLength() * at).matrixTransform(h.getScreenCTM());
        return [q.x, q.y];
      }, at);
    await editor.page.mouse.click(x, y);
    await expect(editor.panel.getByLabel('Sentence')).toHaveValue('Opens');
    await editor.page.keyboard.press('Escape');
    await expect(editor.panel).toBeHidden();
  }
});

const SELF = 'a = web "Site"\nb = service "API"\na -> b "Calls"\n',
  selfAt = (line, title = 'Site') => `Line ${line}: the connection of “${title}” to itself does not show in the diagram.`,
  // a message that is gone keeps its text
  says = async (editor, text) => {
    await expect(editor.toast).toBeVisible();
    await expect(editor.toast).toHaveText(text);
  };

test('another drawing with an element connected to itself says it too, though the first one had the same', async ({ editor }) => {
  await editor.open(SELF + 'a -> a "Retries"\n');
  await says(editor, selfAt(4));
  await editor.page.locator('#notice-close').click();
  await expect(editor.toast).toBeHidden();
  await editor.page
    .locator('#file')
    .setInputFiles({ name: 'other.arc', mimeType: 'text/plain', buffer: Buffer.from('title "Other"\na = web "Shop"\na -> a "Retries"\n') });
  await expect(editor.box('Shop')).toBeVisible();
  await expect(editor.toast).toBeVisible();
  await expect(editor.toast).toContainText(selfAt(3, 'Shop'));
});

test('the notice of a connection of an element to itself names the new one, above the one already told or back with Undo', async ({ editor }) => {
  const one = SELF + 'a -> a "Retries"\n',
    two = SELF + 'a -> a "Polls"\na -> a "Retries"\n';
  await editor.open(SELF);
  await editor.write(one);
  await says(editor, selfAt(4));
  await editor.write(two.replace('"Polls"\n', '"Polls"\n\n'));
  await says(editor, selfAt(4));
  // the two are known: without the first one and with it again, it is the first that is new
  await editor.page.locator('#notice-close').click();
  // what is typed in less than 900 ms is one step of Undo
  await editor.page.waitForTimeout(1000);
  await editor.write(one);
  await expect(editor.toast).toBeHidden();
  await editor.undo();
  await says(editor, selfAt(4));
  // the one told and already there says nothing in another line or with another text
  await editor.page.locator('#notice-close').click();
  await editor.write('\n' + two.replace('Retries', 'Tries again'));
  await expect(editor.toast).toBeHidden();
});

test('the notice of a connection of an element to itself follows its line while it shows, and goes with it', async ({ editor }) => {
  await editor.open(SELF);
  await editor.write(SELF + 'a -> a "Retries"\n');
  await says(editor, selfAt(4));
  await editor.write('\n\n' + SELF + 'a -> a "Retries"\n');
  await says(editor, selfAt(6));
  await editor.write(SELF);
  await expect(editor.toast).toBeHidden();
});

test('one connection of an element to itself in the place of one of another element is new, and a new name of it is not', async ({ editor }) => {
  await editor.open(SELF);
  await editor.write(SELF + 'a -> a "Retries"\n');
  await says(editor, selfAt(4));
  await editor.page.locator('#notice-close').click();
  // in one edit
  await editor.write(SELF + 'b -> b "Retries"\n');
  await says(editor, selfAt(4, 'API'));
  await editor.page.locator('#notice-close').click();
  await editor.write((SELF + 'b -> b "Retries"\n').replace(/\bb\b/g, 'api'));
  await expect(editor.toast).toBeHidden();
});

test('pasting and duplicating an element connected to itself say what was done and the connection that does not show', async ({ editor }) => {
  const { page } = editor;
  await editor.open('a = web "Site"\nb = service "API"\na -> a "Retries"\n');
  await editor.useSelect();
  await editor.select('Site');
  await page.evaluate(() => document.activeElement.blur());
  await page.keyboard.press('Control+c');
  await page.keyboard.press('Control+v');
  await expect(editor.toast).toContainText('1 element pasted.');
  await expect(editor.toast).toContainText(/Line \d+: the connection of “Site” to itself does not show in the diagram\./);
  const pasted = (await editor.text()).split('\n').findIndex(l => /^a2 -> a2/.test(l)) + 1;
  await expect(editor.toast).toContainText('Line ' + pasted + ':');
  await editor.box('Site').first().click({ button: 'right' });
  await editor.menuItem(/^Duplicate/).click();
  await expect(editor.toast).toContainText('1 element duplicated.');
  await expect(editor.toast).toContainText(/Line \d+: the connection of “Site” to itself does not show in the diagram\./);
});

for (const [language, whole, lines] of [
  ['English', 'Goes to Orders (whole)', 'Lines 6 and 7: connections of an element to itself do not show in the diagram: “Site”.'],
  ['Português', 'Vai para Orders (inteiro)', 'Linhas 6 e 7: conexões de um elemento com ele mesmo não aparecem no diagrama: “Site”.'],
])
  test(`the list of connected elements has the frame, by the keyboard, and two notices of one element agree: ${language}`, async ({ editor }) => {
    const { page } = editor,
      text = `o = system "Orders" {
  site = web "Site"
  api = service "API"
  api -> site "Calls"
  site -> o "Sends orders to" "HTTPS"
`;
    await editor.open(text + '}\n');
    await editor.enter('Orders');
    if (language === 'Português') {
      await editor.menu('Preferences');
      await page.getByRole('menuitemradio', { name: language }).click();
      await page.keyboard.press('Escape');
    }
    await editor.box('Site').focus();
    await page.keyboard.press('g');
    const options = page.locator('#linked [role=option]');
    await expect(options).toHaveText([new RegExp(whole.replace(/[()]/g, '\\$&') + '.*Sends orders to \\[HTTPS\\]'), /API.*Calls/]);
    // the frame takes no focus: its row opens the connection, and Esc goes back to the element
    await page.keyboard.press('Enter');
    await expect(page.locator('#link-sentence')).toHaveValue('Sends orders to');
    await expect(page.locator('#link-sentence')).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(editor.box('Site')).toBeFocused();
    await editor.code.fill(text + '  site -> site "Retries"\n  site -> site "Polls"\n}\n');
    await says(editor, lines);
  });

test('an end moved from the frame to an element goes back to the whole in the panel', async ({ editor }) => {
  const text = `o = system "Orders" {
  site = web "Site"
  api = service "API"
  site -> o "Sends orders to"
}
`;
  await editor.open(text);
  await editor.enter('Orders');
  await editor.selectArrow('o.site', 'o');
  const to = editor.panel.locator('#link-b');
  await to.selectOption({ label: 'API' });
  expect(await editor.lines(/Sends/)).toEqual(['site -> api "Sends orders to"']);
  await to.selectOption({ label: 'Orders (whole)' });
  expect(await editor.lines(/Sends/)).toEqual(['site -> o "Sends orders to"']);
  await expect(editor.arrow('o.site', 'o')).toHaveCount(1);
  // the other end too
  const from = editor.panel.locator('#link-a');
  await to.selectOption({ label: 'API' });
  await from.selectOption({ label: 'Orders (whole)' });
  expect(await editor.lines(/Sends/)).toEqual(['o -> api "Sends orders to"']);
  await expect(editor.arrow('o', 'o.api')).toHaveCount(1);
});
