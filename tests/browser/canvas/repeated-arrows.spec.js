import { test, expect } from '../../helpers.js';

// Drawn first as a whole and then in detail: the same relation is written twice
const SHOP = `client = person "Client"
shop = system "Shop" {
  site = service "Site" {
    cart = component "Cart"
    search = component "Search"
  }
  api = service "API"
  app = mobile "App"
}
bank = external "Bank"
client -> shop "Buys from"
shop -> client "Sends the receipts to"
shop -> bank "Charges in"
client -> shop.site "Visits" "HTTPS"
shop.api -> bank "Asks for the payment" "REST"
shop.site -> shop.api "Calls"
shop.app -> shop.site "Opens"
client -> shop.site.cart "Fills"
`;
const STYLES = ['sketch', 'c4', 'c4-classic'],
  tag = '@browsers',
  line = text => SHOP.split('\n').find(l => l.includes(text)) + '\n';

for (const style of STYLES)
  test(`inside a system, the arrow to the whole of it does not repeat one in detail, in ${style}`, { tag }, async ({ editor }) => {
    await editor.open(SHOP, { style });
    for (const [a, b] of [['client', 'shop'], ['shop', 'client'], ['shop', 'bank']]) await expect(editor.arrow(a, b)).toHaveCount(1);
    for (const theme of ['light', 'dark']) {
      await editor.enter('Shop');
      await expect(editor.arrow('client', 'shop')).toHaveCount(0);
      await expect(editor.arrow('shop', 'bank')).toHaveCount(0);
      await expect(editor.arrow('client', 'shop.site')).toHaveCount(1);
      await expect(editor.arrow('shop.api', 'bank')).toHaveCount(1);
      // the other way has no arrow in detail
      await expect(editor.arrow('shop', 'client')).toHaveCount(1);
      // and nothing says that a connection does not show
      await expect(editor.toast, theme).toBeHidden();
      expect(await editor.page.evaluate(() => Arc23.editor.state.model.notices), theme).toEqual([]);
      await editor.enter('Site');
      await expect(editor.arrow('client', 'shop.site')).toHaveCount(0);
      await expect(editor.arrow('client', 'shop.site.cart')).toHaveCount(1);
      for (const [a, b] of [['shop.site', 'shop.api'], ['shop.app', 'shop.site']]) await expect(editor.arrow(a, b)).toHaveCount(1);
      await editor.page.getByRole('navigation', { name: 'Levels' }).getByRole('button', { name: 'Overview' }).click();
      if (theme === 'light') await editor.page.locator('#theme').click();
    }
    expect(await editor.text()).toBe(SHOP);
  });

test('deleting the last arrow in detail brings back the one to the whole, and one undo takes it away again', { tag }, async ({ editor }) => {
  const { page } = editor;
  await editor.open(SHOP + 'client -> shop.app "Buys in"\n');
  const before = await editor.text();
  await editor.enter('Shop');
  await editor.selectArrow('client', 'shop.app');
  await page.keyboard.press('Delete');
  await expect(editor.arrow('client', 'shop.app')).toHaveCount(0);
  await expect(editor.arrow('client', 'shop')).toHaveCount(0);
  await editor.selectArrow('shop.api', 'bank');
  await page.keyboard.press('Delete');
  await expect(editor.arrow('shop.api', 'bank')).toHaveCount(0);
  await expect(editor.arrow('shop', 'bank')).toHaveCount(1);
  await expect(editor.box('Bank')).toHaveCount(1);
  expect(await editor.text()).toContain(line('Charges in'));
  await editor.undo();
  await expect(editor.arrow('shop', 'bank')).toHaveCount(0);
  await expect(editor.arrow('shop.api', 'bank')).toHaveCount(1);
  await editor.undo();
  expect(await editor.text()).toBe(before);
  expect(await editor.level()).toBe('Overview > Shop');
});

test('the connection that the level does not repeat is edited in the level above, only with the keyboard too', { tag }, async ({ editor }) => {
  const { page } = editor;
  await editor.open(SHOP);
  await editor.enter('Shop');
  await editor.box('Client').focus();
  await page.keyboard.press('g');
  await expect(page.locator('#linked [role=option]')).toHaveText([/Site.*Visits/]);
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await expect.poll(() => editor.level()).toBe('Overview');
  await editor.box('Client').focus();
  await page.keyboard.press('g');
  await expect(page.locator('#linked [role=option]').first()).toContainText('Buys from');
  await page.keyboard.press('Control+Enter');
  const sentence = editor.panel.getByLabel('Sentence');
  await expect(sentence).toHaveValue('Buys from');
  // a step of undo apart from what was written before
  await page.evaluate(() => (Arc23.editor.state.undoTime = -1e9));
  await sentence.fill('Orders from');
  await page.keyboard.press('Enter');
  expect(await editor.text()).toBe(SHOP.replace('Buys from', 'Orders from'));
  // undo from inside goes to where it shows
  await editor.enter('Shop');
  await editor.undo();
  await expect.poll(() => editor.level()).toBe('Overview');
  expect(await editor.text()).toBe(SHOP);
});

test('an arrow moved to the whole that would repeat another keeps its fields and the focus, and Esc goes back to its box', { tag }, async ({ editor }) => {
  await editor.open(SHOP + 'client -> shop.app "Buys in"\n');
  const before = await editor.text();
  await editor.enter('Shop');
  await editor.selectArrow('client', 'shop.app');
  const end = editor.panel.locator('#link-b');
  await end.focus();
  await end.selectOption({ label: 'Shop (whole)' });
  expect(await editor.text()).toBe(before.replace('client -> shop.app', 'client -> shop'));
  await expect(editor.toast).toContainText('Shop');
  await expect(editor.arrow('client', 'shop')).toHaveCount(0);
  await expect(editor.panel.getByLabel('Sentence')).toHaveValue('Buys in');
  await expect(end).toBeFocused();
  await expect(end.locator('option:checked')).toHaveText('Shop (whole)');
  // the person may go on, and take it back to a part
  await end.selectOption({ label: 'App' });
  expect(await editor.text()).toBe(before);
  await expect(editor.arrow('client', 'shop.app')).toHaveCount(1);
  await end.selectOption({ label: 'Shop (whole)' });
  await expect(end).toBeFocused();
  await editor.page.keyboard.press('Escape');
  await expect(editor.panel).toBeHidden();
  await expect(editor.box('Client')).toBeFocused();
  await editor.undo();
  await editor.undo();
  await editor.undo();
  await expect(editor.arrow('client', 'shop.app')).toHaveCount(1);
  expect(await editor.text()).toBe(before);
  // the one that leaves from the whole goes back to its other end
  await editor.selectArrow('shop.api', 'bank');
  const from = editor.panel.locator('#link-a');
  await from.focus();
  await from.selectOption({ label: 'Shop (whole)' });
  await expect(editor.arrow('shop', 'bank')).toHaveCount(2);
  await editor.undo();
});

test('reversing an arrow to the whole that then repeats another keeps its fields, and Esc goes back to its box', { tag }, async ({ editor }) => {
  await editor.open(SHOP);
  await editor.enter('Shop');
  await editor.selectArrow('shop', 'client');
  const reverse = editor.panel.getByRole('button', { name: 'Reverse' });
  await reverse.focus();
  await editor.page.keyboard.press('Enter');
  await expect(editor.arrow('shop', 'client')).toHaveCount(0);
  await expect(editor.arrow('client', 'shop')).toHaveCount(0);
  await expect(editor.panel.locator('#link-a option:checked')).toHaveText('Client');
  await expect(editor.panel.locator('#link-b option:checked')).toHaveText('Shop (whole)');
  await editor.panel.getByLabel('Sentence').focus();
  await editor.page.keyboard.press('Escape');
  await expect(editor.box('Client')).toBeFocused();
});

// The focus on the screen, which fades what is not connected to the box
test('the focus on a box keeps all that is inside lit, from and to the whole that the level does not repeat', { tag }, async ({ editor }) => {
  await editor.open(SHOP);
  await editor.enter('Shop');
  const faded = () => editor.drawing.locator('.n.faded').evaluateAll(l => l.map(n => n.dataset.id).sort());
  for (const [title, others] of [['Bank', ['client']], ['Client', ['bank']]]) {
    await editor.box(title).focus();
    await editor.focusOn(title);
    await expect.poll(faded, title).toEqual(others);
  }
});

test('with the elements placed by the person, none moves when the arrow to the whole starts or stops being repeated', async ({ editor }) => {
  // in the automatic layout, the arrow in detail counts for the place of the elements, as any other
  const placed = SHOP.replace('}\nbank', '  client left-of site\n  api right-of site\n  app below site\n  bank right-of api\n}\nbank'),
    places = async () => {
      const all = await editor.places(),
        [x, y] = all['shop.site'];
      return Object.fromEntries(Object.entries(all).map(([id, [u, v]]) => [id, [Math.round(u - x), Math.round(v - y)]]));
    };
  await editor.open(placed);
  await editor.enter('Shop');
  await expect(editor.arrow('shop', 'bank')).toHaveCount(0);
  const repeated = await places();
  await editor.write(placed.replace(line('Asks for the payment'), ''));
  await expect(editor.arrow('shop', 'bank')).toHaveCount(1);
  expect(await places()).toEqual(repeated);
  await editor.write(placed);
  await expect(editor.arrow('shop', 'bank')).toHaveCount(0);
  expect(await places()).toEqual(repeated);
});

test('an arrow that the level does not repeat moves nothing when it turns asynchronous', async ({ editor }) => {
  // the same two connections, both in detail at first
  await editor.open(SHOP.replace('shop.site.cart "Fills"', 'shop.api "Fills"'));
  await editor.enter('Shop');
  const places = await editor.places();
  await editor.write(SHOP.replace('shop.site.cart "Fills"', 'shop.api "Fills"').replace('client -> shop "Buys', 'client --> shop "Buys'));
  await expect(editor.arrow('client', 'shop')).toHaveCount(0);
  expect(await editor.places()).toEqual(places);
});

test('the copies to draw.io and Excalidraw follow the screen', { tag }, async ({ editor }) => {
  for (const style of STYLES) {
    await editor.open(SHOP, { style });
    await editor.enter('Shop');
    const drawn = await editor.drawing.locator('.g').count();
    expect(drawn).toBe(5);
    await editor.menu('Export', 'Copy to draw.io');
    await expect(editor.toast).toContainText('draw.io');
    await expect.poll(() => editor.copied()).toContain('mxGraphModel');
    const xml = await editor.copied();
    expect(new Set(xml.match(/id="arrow-\d+"/g)).size, style).toBe(drawn);
    for (const gone of ['Buys from', 'Charges in']) expect(xml).not.toContain(gone);
    expect(xml).toContain('Sends the');
    await editor.menu('Export', 'Copy to Excalidraw');
    await expect.poll(() => editor.copied()).toContain('"elements"');
    const { elements } = JSON.parse(await editor.copied());
    expect(elements.filter(e => e.type === 'arrow'), style).toHaveLength(drawn);
    expect(elements.some(e => /Buys from|Charges in/.test(e.text ?? '')), style).toBe(false);
  }
});

test('on a narrow screen and in Portuguese it is the same', async ({ editor }) => {
  await editor.page.setViewportSize({ width: 390, height: 844 });
  await editor.open(SHOP);
  await editor.hideCode();
  await editor.menu('Preferences');
  await editor.page.getByRole('menuitemradio', { name: 'Português' }).click();
  await editor.page.keyboard.press('Escape');
  await editor.page.keyboard.press('Escape');
  await editor.box('Shop').dblclick(await editor.point('Shop'));
  await expect(editor.arrow('client', 'shop.site')).toHaveCount(1);
  await expect(editor.arrow('client', 'shop')).toHaveCount(0);
  await expect(editor.arrow('shop', 'client')).toHaveCount(1);
});

// Connect, in the level where the general connection is hidden: the person does not see it, so it is not the one that changes
async function connect(editor, from, to) {
  await editor.page.keyboard.press('l');
  for (const title of [from, to]) await editor.box(title).click(await editor.point(title));
}
for (const [way, from, to, added, general, a, b] of [
  ['from outside', 'Client', 'App', 'client -> shop.app', 'client -> shop "Buys from"', 'client', 'shop.app'],
  ['to outside', 'App', 'Bank', 'shop.app -> bank', 'shop -> bank "Charges in"', 'shop.app', 'bank'],
])
  test(`connecting another element ${way}, with the connection to the whole hidden, makes a new one`, { tag }, async ({ editor }) => {
    await editor.open(SHOP);
    await editor.hideCode();
    await editor.enter('Shop');
    await connect(editor, from, to);
    await expect(editor.arrow(a, b)).toHaveCount(1);
    expect((await editor.lines(new RegExp(`^${added}`)))).toEqual([added]);
    expect(await editor.lines(new RegExp(`^${general}`))).toEqual([general]);
    expect((await editor.text()).split('\n').filter(l => l !== added).join('\n')).toBe(SHOP);
    await expect(editor.toast).toHaveText(/sentence/i);
    await editor.page.keyboard.press('Escape');
    await editor.undo();
    expect(await editor.text()).toBe(SHOP);
  });

for (const [way, from, to, general, detailed] of [
  ['from outside', 'Client', 'App', 'client -> shop "Buys from" "HTTPS"', 'client -> shop.app "Buys from" "HTTPS"'],
  ['to outside', 'App', 'Client', 'shop -> client "Sends the receipts to"', 'shop.app -> client "Sends the receipts to"'],
])
  test(`connecting an element ${way}, with the connection to the whole on the screen, gives it that end`, { tag }, async ({ editor }) => {
    // nothing else goes from the client to the inside
    const text = SHOP.replace(/^client -> shop\.site.*\n/gm, '').replace('client -> shop "Buys from"', 'client -> shop "Buys from" "HTTPS"');
    await editor.open(text);
    await editor.hideCode();
    await editor.enter('Shop');
    await connect(editor, from, to);
    await expect.poll(() => editor.text()).toBe(text.replace(general, detailed));
    await expect(editor.toast).toContainText('is now');
    await editor.page.keyboard.press('Escape');
    await editor.undo();
    expect(await editor.text()).toBe(text);
  });

test('the connection hidden in the system stays hidden for who connects inside one of its containers', async ({ editor }) => {
  const text = SHOP.replace('client -> shop.site.cart "Fills"\n', '').replace('client -> shop.site "Visits" "HTTPS"', 'client -> shop.api "Visits"');
  await editor.open(text + 'client -> shop.site.cart "Fills"\n');
  await editor.enter('Shop');
  await editor.enter('Site');
  await editor.hideCode();
  await connect(editor, 'Client', 'Search');
  expect(await editor.lines(/^client -> shop\.site\.search/)).toEqual(['client -> shop.site.search']);
  expect(await editor.lines(/Buys from/)).toEqual(['client -> shop "Buys from"']);
});
