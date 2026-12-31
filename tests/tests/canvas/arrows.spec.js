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
