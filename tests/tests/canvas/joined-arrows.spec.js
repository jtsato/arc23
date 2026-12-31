import { test, expect } from '../../helpers.js';

// In the Overview, the client reaches three parts of the shop, and nothing is written to the shop itself
const SHOP = `client = person "Client"
shop = system "Shop" {
  site = service "Site"
  api = service "API"
  jobs = service "Jobs"
}
client -> shop.site "Buys in" "HTTPS"  // first
client -> shop.api "Checks orders" "REST"
client --> shop.jobs "Asks for a report"
shop.api -> client "Warns"
`;
const texts = editor => editor.arrow('client', 'shop').evaluateAll(l => l.map(g => [...g.querySelectorAll('text')].map(t => t.textContent).join(' ')));
const options = editor => editor.panel.locator('#link-group option').allInnerTexts();

for (const style of ['sketch', 'c4', 'c4-classic'])
  test(`one arrow shows the first text and how many more there are, in ${style}`, { tag: '@browsers' }, async ({ editor }) => {
    await editor.open(SHOP, { style });
    await expect(editor.arrow('client', 'shop')).toHaveCount(1);
    await expect(editor.arrow('shop', 'client')).toHaveCount(1);
    expect((await texts(editor))[0]).toMatch(/Buys in \+2.*HTTPS/);
    // inside, each one has its own
    await editor.enter('Shop');
    for (const part of ['site', 'api', 'jobs']) await expect(editor.arrow('client', 'shop.' + part)).toHaveCount(1);
    expect(await editor.text()).toBe(SHOP);
  });

test('the panel reaches every joined connection, and each one is edited apart', { tag: '@browsers' }, async ({ editor }) => {
  await editor.open(SHOP);
  await editor.selectArrow('client', 'shop');
  const sentence = editor.panel.getByLabel('Sentence'),
    group = editor.panel.getByLabel('This arrow groups 3 connections');
  await expect(sentence).toHaveValue('Buys in');
  expect(await options(editor)).toEqual(['Client → Site: Buys in', 'Client → API: Checks orders', 'Client → Jobs: Asks for a report']);
  await group.focus();
  await group.selectOption({ index: 2 });
  await expect(group).toBeFocused();
  await expect(sentence).toHaveValue('Asks for a report');
  await expect(editor.panel.getByLabel('Asynchronous message')).toBeChecked();
  await sentence.fill('Orders a report');
  expect(await editor.text()).toBe(SHOP.replace('Asks for a report', 'Orders a report'));
  // the arrow still shows the first one
  await expect.poll(() => texts(editor)).toEqual([expect.stringMatching(/Buys in \+2/)]);
  await sentence.press('Escape');
  await expect(editor.panel).toBeHidden();
  expect(await editor.text()).toBe(SHOP);
});

test('Delete takes only the connection in the panel, and says that the arrow stays', { tag: '@browsers' }, async ({ editor }) => {
  await editor.open(SHOP);
  await editor.selectArrow('client', 'shop');
  await editor.page.keyboard.press('Delete');
  await expect(editor.toast).toContainText('Connection deleted. The arrow stays, with 2 other connections.');
  expect(await editor.text()).toBe(SHOP.replace(/client -> shop\.site.*\n/, ''));
  await expect.poll(() => texts(editor)).toEqual([expect.stringMatching(/Checks orders \+1/)]);
  await editor.undo();
  expect(await editor.text()).toBe(SHOP);
  // the last one takes the arrow with it
  await editor.selectArrow('shop', 'client');
  await editor.page.keyboard.press('Delete');
  await expect(editor.toast).toContainText('Connection deleted.');
  await expect(editor.toast).not.toContainText('stays');
  await expect(editor.arrow('shop', 'client')).toHaveCount(0);
});

test('reversing or moving an end takes only the connection in the panel', async ({ editor }) => {
  await editor.open(SHOP + 'mail = external "Email"\n');
  const before = await editor.text();
  await editor.selectArrow('client', 'shop');
  await editor.panel.getByRole('button', { name: 'Reverse' }).click();
  expect(await editor.text()).toBe(before.replace('client -> shop.site', 'shop.site -> client'));
  await expect.poll(() => texts(editor)).toEqual([expect.stringMatching(/Checks orders \+1/)]);
  // now in the other arrow, which has two
  await expect(editor.panel.getByLabel('This arrow groups 2 connections')).toBeVisible();
  await editor.undo();
  await editor.selectArrow('client', 'shop');
  await editor.panel.getByLabel('This arrow groups 3 connections').selectOption({ index: 1 });
  await editor.panel.locator('#link-b').selectOption({ label: 'Email' });
  expect(await editor.text()).toBe(before.replace('client -> shop.api', 'client -> mail'));
  await expect(editor.arrow('client', 'mail')).toHaveCount(1);
  await expect.poll(() => texts(editor)).toEqual([expect.stringMatching(/Buys in \+1/)]);
  await editor.undo();
  expect(await editor.text()).toBe(before);
});

test('a connection written between the two boxes gives its text to the arrow, which still joins the others', { tag: '@browsers' }, async ({ editor }) => {
  await editor.open(SHOP + 'client -> shop "Uses"\n');
  expect(await texts(editor)).toEqual([expect.stringMatching(/^\s*Uses\s*$/)]);
  await editor.selectArrow('client', 'shop');
  await expect(editor.panel.getByLabel('Sentence')).toHaveValue('Uses');
  await expect(editor.panel.getByLabel('This arrow groups 4 connections')).toBeVisible();
  expect(await options(editor)).toHaveLength(4);
  await editor.button('Close panel').click();
  // two written ones stay two arrows
  await editor.write(SHOP + 'client -> shop "Uses"\nclient -> shop "Pays"\n');
  await expect(editor.arrow('client', 'shop')).toHaveCount(2);
  await editor.selectArrow('client', 'shop', 1);
  await expect(editor.panel.getByLabel('Sentence')).toHaveValue('Pays');
  await expect(editor.panel.locator('#link-group')).toHaveCount(0);
});

test('by the keyboard, the list of connected boxes says every connection and its panel reaches them', { tag: '@browsers' }, async ({ editor }) => {
  const { page } = editor;
  await editor.open(SHOP);
  await editor.box('Client').focus();
  await page.keyboard.press('g');
  const row = page.locator('#linked [role=option]').first();
  for (const text of ['Buys in [HTTPS]', 'Checks orders [REST]', 'Asks for a report']) await expect(row).toContainText(text);
  await page.keyboard.press('Control+Enter');
  await expect(editor.panel.getByLabel('Sentence')).toBeFocused();
  await editor.panel.getByLabel('This arrow groups 3 connections').selectOption({ index: 1 });
  await editor.panel.getByLabel('Sentence').fill('Follows orders');
  await page.keyboard.press('Enter');
  await expect(editor.panel).toBeHidden();
  expect(await editor.text()).toBe(SHOP.replace('Checks orders', 'Follows orders'));
});

test('on a narrow screen the panel reaches every joined connection', async ({ editor }) => {
  await editor.page.setViewportSize({ width: 390, height: 844 });
  await editor.open(SHOP);
  await editor.hideCode();
  await editor.selectArrow('client', 'shop');
  const group = editor.panel.getByLabel('This arrow groups 3 connections');
  await expect(group).toBeInViewport({ ratio: 1 });
  await group.selectOption({ index: 1 });
  await editor.panel.getByLabel('Sentence').fill('Follows orders');
  expect(await editor.text()).toBe(SHOP.replace('Checks orders', 'Follows orders'));
});

test('the copy to draw.io has the same single arrow, with its count', async ({ editor }) => {
  for (const style of ['sketch', 'c4', 'c4-classic']) {
    await editor.open(SHOP, { style });
    await editor.menu('Export', 'Copy to draw.io');
    const arrows = await editor.page.evaluate(async () => {
      const d = new DOMParser().parseFromString(await navigator.clipboard.readText(), 'text/xml');
      return [...d.querySelectorAll('[id^="arrow-"]')].map(a => a.outerHTML);
    });
    expect(arrows, style).toHaveLength(2);
    expect(arrows[0]).toMatch(/Buys in \+2/);
    // an object of the library, with its fields
    if (style !== 'sketch') for (const field of ['c4Description="Buys in +2"', 'c4Technology="HTTPS"']) expect(arrows[0]).toContain(field);
  }
});
