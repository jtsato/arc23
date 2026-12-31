import { test, expect, model } from '../../helpers.js';

const field = e => e.page.getByRole('combobox', { name: 'Search types' }),
  list = e => e.page.getByRole('listbox', { name: 'Types found' }),
  options = e => list(e).getByRole('option'),
  marked = e => list(e).getByRole('option', { selected: true });

// what a screen reader announces: the option that the field points to, which is the only marked one
async function announced(editor, f = field(editor), l = list(editor)) {
  const id = await f.getAttribute('aria-activedescendant');
  await expect(l.getByRole('option', { selected: true })).toHaveCount(1);
  await expect(l.locator(`[id="${id}"]`)).toHaveAttribute('aria-selected', 'true');
}

// the marked option is inside what the list shows
const shows = editor =>
  marked(editor).evaluate(o => {
    const [a, b] = [o, o.closest('[role="listbox"]')].map(x => x.getBoundingClientRect());
    return a.top >= b.top - 1 && a.bottom <= b.bottom + 1;
  });

async function openTypes(editor) {
  await editor.open(model('one-box'));
  await editor.generic();
  await editor.button('More types').click();
  await expect(field(editor)).toBeFocused();
}

test('the first type is marked from the start, and again when the text changes', async ({ editor }) => {
  await openTypes(editor);
  const all = await options(editor).count();
  await expect(marked(editor)).toHaveCount(1);
  await expect(options(editor).first()).toHaveAttribute('aria-selected', 'true');
  await announced(editor);
  await editor.page.keyboard.press('ArrowDown');
  await expect(options(editor).nth(1)).toHaveAttribute('aria-selected', 'true');
  await field(editor).fill('sql');
  expect(await options(editor).count()).toBeLessThan(all);
  await expect(options(editor).first()).toHaveAttribute('aria-selected', 'true');
  await announced(editor);
  // opening again starts over
  await editor.page.keyboard.press('ArrowDown');
  await editor.button('More types').click();
  await editor.button('More types').click();
  await expect(options(editor)).toHaveCount(all);
  await expect(options(editor).first()).toHaveAttribute('aria-selected', 'true');
});

test('up and down walk through the groups and around the ends, with the focus in the field', async ({ editor }) => {
  await openTypes(editor);
  await expect(list(editor).getByRole('group')).toHaveCount(4);
  const generic = list(editor).getByRole('group', { name: 'Cloud-agnostic' }).getByRole('option'),
    aws = list(editor).getByRole('group', { name: 'AWS services' }).getByRole('option'),
    gcp = list(editor).getByRole('group', { name: 'GCP services' }).getByRole('option'),
    n = await generic.count();
  for (let i = 0; i < n - 1; i++) await editor.page.keyboard.press('ArrowDown');
  await expect(generic.last()).toHaveAttribute('aria-selected', 'true');
  await editor.page.keyboard.press('ArrowDown');
  await expect(aws.first()).toHaveAttribute('aria-selected', 'true');
  await announced(editor);
  await editor.page.keyboard.press('ArrowUp');
  await expect(generic.last()).toHaveAttribute('aria-selected', 'true');
  for (let i = 0; i < n - 1; i++) await editor.page.keyboard.press('ArrowUp');
  await expect(generic.first()).toHaveAttribute('aria-selected', 'true');
  // around the ends, the list scrolls to the marked one
  await editor.page.keyboard.press('ArrowUp');
  await expect(gcp.last()).toHaveAttribute('aria-selected', 'true');
  expect(await shows(editor)).toBe(true);
  expect(await list(editor).evaluate(l => l.scrollTop)).toBeGreaterThan(0);
  await announced(editor);
  await editor.page.keyboard.press('ArrowDown');
  await expect(generic.first()).toHaveAttribute('aria-selected', 'true');
  expect(await list(editor).evaluate(l => l.scrollTop)).toBe(0);
  for (let i = 0; i < n + 8; i++) {
    await editor.page.keyboard.press('ArrowDown');
    expect(await shows(editor)).toBe(true);
  }
  await expect(field(editor)).toBeFocused();
});

test('the types of each cloud are a group, found by the type, the short name and the full name', async ({ editor }) => {
  await openTypes(editor);
  await expect(list(editor).locator('h3')).toHaveText(['Cloud-agnostic', 'AWS services', 'Azure services', 'GCP services']);
  for (const [search, kind, shown] of [
    ['s3', 's3', 'S3'],
    ['Amazon S3', 's3', 'S3'],
    ['aws lambda', 'lambda', 'Lambda'],
    ['Azure Kubernetes Service', 'aks', 'AKS'],
    ['Web Application Firewall', 'azurewaf', 'Azure WAF'],
    ['data warehouse', 'warehouse', 'Data Warehouse'],
    ['Managed Service for Apache Kafka', 'managedkafka', 'Managed Kafka'],
    ['Managed Service for Apache Flink', 'flink', 'Managed Flink'],
  ]) {
    await field(editor).fill(search);
    await expect(options(editor)).toHaveCount(1);
    await expect(options(editor)).toHaveAttribute('data-kind', kind);
    await expect(options(editor).locator('span')).toHaveText(shown);
  }
  await field(editor).fill('Amazon S3');
  await editor.page.keyboard.press('Enter');
  expect(await editor.lines(/= s3 "S3"/)).toHaveLength(1);
});

test('the types of the panel are grouped by cloud, and a product says that it is in the technology', async ({ editor }) => {
  await editor.open('a = fargate "Api"\n');
  await editor.select('Api');
  const kind = editor.page.locator('#box-kind');
  await expect(kind).toHaveValue('fargate');
  expect(await kind.locator('optgroup').evaluateAll(g => g.map(x => x.label))).toEqual(['Cloud-agnostic', 'AWS', 'Azure', 'GCP']);
  await expect(editor.page.locator('#box-technology')).toHaveAttribute('placeholder', /Fargate/);
  await kind.selectOption('blobstorage');
  expect(await editor.lines(/a = blobstorage "Api"/)).toHaveLength(1);
});

// the types of each group, in the order of the screen
const groupsOf = (e, list, group, type) =>
  e.page
    .locator(list)
    .evaluate((l, [group, type]) => [...l.querySelectorAll(group)].map(g => [...g.querySelectorAll(type)].map(x => x.value || x.dataset.kind)), [group, type]);
const inPanel = e => groupsOf(e, '#box-kind', 'optgroup', 'option');
const chooseCloud = async (e, cloud) => {
  await e.page.locator('#cloud').click();
  await e.page.locator(`#clouds [data-cloud="${cloud}"]`).click();
};

for (const [style, theme, language] of [
  ['sketch', 'light', 'en'],
  ['c4', 'dark', 'pt'],
  ['c4-classic', 'dark', 'en'],
])
  test(`the types of the panel are in the order of More types, for each cloud: ${style}, ${theme}, ${language}`, async ({ editor }) => {
    const { page } = editor,
      kind = page.locator('#box-kind'),
      text = 'a = fargate "Api"\n';
    await editor.open(text, { style });
    if ((await page.locator('html').getAttribute('data-theme')) !== theme) await page.locator('#theme').click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
    if (language === 'pt') {
      await editor.menu('Preferences');
      await page.getByRole('menuitemradio', { name: 'Português', exact: true }).click();
      await page.keyboard.press('Escape');
      await page.keyboard.press('Escape');
    }
    await editor.box('Api').click();
    const generic = language === 'pt' ? 'Agnóstico de nuvem' : 'Cloud-agnostic';
    for (const [cloud, order] of [
      ['azure', ['Azure', generic, 'AWS', 'GCP']],
      ['gcp', ['GCP', generic, 'AWS', 'Azure']],
      ['', [generic, 'AWS', 'Azure', 'GCP']],
      ['aws', ['AWS', generic, 'Azure', 'GCP']],
    ]) {
      await chooseCloud(editor, cloud);
      // the panel was open all the time, with a type of AWS
      expect(await kind.locator('optgroup').evaluateAll(g => g.map(x => x.label))).toEqual(order);
      await expect(kind).toHaveValue('fargate');
      const panel = await inPanel(editor);
      await page.locator('#toolbar [data-tool=more]').click();
      expect(panel).toEqual(await groupsOf(editor, '#types-list', '[role=group]', '[role=option]'));
      await page.locator('#toolbar [data-tool=more]').click();
      // and when the panel is made again
      await page.locator('#panel [data-action="close"]').click();
      await expect(kind).toBeHidden();
      await editor.box('Api').click();
      expect(await inPanel(editor)).toEqual(panel);
      await expect(kind).toHaveValue('fargate');
    }
    expect(await editor.text()).toBe(text);
  });

test('another cloud keeps the focus, the cursor and what Esc and undo go back to in the field being typed', async ({ editor }) => {
  const text = 'a = fargate "Api" "Old"\n';
  await editor.open(text);
  await editor.select('Api');
  const { page } = editor,
    title = page.locator('#box-title');
  await page.waitForTimeout(950); // another step of undo
  await title.fill('Orders');
  await title.press('ArrowLeft');
  // without taking the focus, as Safari does with a click on a button
  await page.evaluate(() => Arc23.editor.setCloud('gcp'));
  await expect(page.locator('#box-kind optgroup').first()).toHaveAttribute('label', 'GCP');
  await expect(page.locator('#box-kind')).toHaveValue('fargate');
  await expect(title).toBeFocused();
  await page.keyboard.type('X');
  await expect(title).toHaveValue('OrderXs');
  await page.keyboard.press('Escape');
  await expect(page.locator('#panel')).toBeHidden();
  expect(await editor.text()).toBe(text);
  await page.keyboard.press('Control+Shift+z');
  expect(await editor.text()).toBe(text);
});

test('another cloud keeps a metadata key that waits, and the type chosen after it is written', async ({ editor }) => {
  await editor.open('a = fargate "Api" {\n  metadata {\n    team: "Sales"\n  }\n}\n');
  await editor.select('Api');
  const { page } = editor,
    kind = page.locator('#box-kind');
  await kind.selectOption('blobstorage');
  await page.locator('#panel .metadata-add').click();
  // it already exists, so it is not written
  await page.locator('#panel .metadata-key').fill('team');
  await page.locator('#panel .metadata-value').first().fill('x');
  const text = await editor.text();
  await chooseCloud(editor, 'gcp');
  await expect(kind.locator('optgroup').first()).toHaveAttribute('label', 'GCP');
  await expect(kind).toHaveValue('blobstorage');
  await expect(page.locator('#panel .metadata-key')).toHaveValue('team');
  await expect(page.locator('#panel .metadata-value').first()).toHaveValue('x');
  expect(await editor.text()).toBe(text);
  await kind.selectOption('cloudrun');
  expect(await editor.lines(/a = cloudrun "Api"/)).toHaveLength(1);
});

test('on a narrow screen, only with the keyboard, another cloud changes the list of the panel', async ({ editor }) => {
  const { page } = editor;
  await page.setViewportSize({ width: 390, height: 844 });
  await editor.open('p = person "Ana"\nx = external "Bank"\n');
  await editor.button('Diagram only').click();
  for (const [title, type, cloud, name, key] of [['Ana', 'person', 'gcp', 'GCP', 'End'], ['Bank', 'external', 'aws', 'AWS', 'Home']]) {
    await editor.select(title);
    await page.locator('#cloud').focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('#clouds')).toBeVisible();
    await page.keyboard.press(key);
    if (key === 'Home') await page.keyboard.press('ArrowRight');
    await expect(page.locator(`#clouds [data-cloud=${cloud}]`)).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.locator('#cloud')).toBeFocused();
    await expect(page.locator('#box-kind optgroup').first()).toHaveAttribute('label', name);
    await expect(page.locator('#box-kind')).toHaveValue(type);
    await page.locator('#panel [data-action="close"]').click();
  }
});

test('with several boxes selected, another cloud changes nothing in the panel', async ({ editor }) => {
  await editor.open('a = fargate "Api"\nb = service "Shop"\n');
  await editor.select('Api');
  await editor.box('Shop').click({ modifiers: ['Shift'] });
  const { page } = editor,
    panel = await page.locator('#panel').innerHTML();
  expect(panel).toContain('Api, Shop');
  await chooseCloud(editor, 'azure');
  expect(await page.locator('#panel').innerHTML()).toBe(panel);
  await expect(page.locator('#panel')).toBeVisible();
  // and one of them alone has the new order
  await page.locator('#panel [data-action="close"]').click();
  await editor.select('Shop');
  await expect(page.locator('#box-kind optgroup').first()).toHaveAttribute('label', 'Azure');
  await expect(page.locator('#box-kind')).toHaveValue('service');
});

test('Enter adds the marked type', async ({ editor }) => {
  await openTypes(editor);
  await field(editor).fill('run');
  await editor.page.keyboard.press('ArrowDown');
  const kind = await marked(editor).getAttribute('data-kind');
  expect(kind).not.toBe(await options(editor).first().getAttribute('data-kind'));
  await editor.page.keyboard.press('Enter');
  await expect(list(editor)).toBeHidden();
  expect(await editor.lines(new RegExp(`= ${kind} `))).toHaveLength(1);
});

test('Tab goes through the types as buttons, and Enter adds the one with the focus', async ({ editor }) => {
  await openTypes(editor);
  await editor.page.keyboard.press('Tab');
  await expect(options(editor).first()).toBeFocused();
  await editor.page.keyboard.press('Tab');
  await expect(options(editor).nth(1)).toBeFocused();
  const kind = await options(editor).nth(1).getAttribute('data-kind');
  await editor.page.keyboard.press('Enter');
  await expect(list(editor)).toBeHidden();
  expect(await editor.lines(new RegExp(`= ${kind} `))).toHaveLength(1);
});

test('with no result, nothing is marked and Enter does nothing', async ({ editor }) => {
  await openTypes(editor);
  await field(editor).fill('xyz');
  await expect(list(editor)).toContainText('No type with that name.');
  await expect(options(editor)).toHaveCount(0);
  await expect(field(editor)).not.toHaveAttribute('aria-activedescendant');
  await editor.page.keyboard.press('ArrowDown');
  await editor.page.keyboard.press('Enter');
  await expect(field(editor)).toBeFocused();
  expect(await editor.text()).toBe(model('one-box'));
});

test('the search of Ctrl+K tells the screen reader the marked box', async ({ editor }) => {
  await editor.open(model('store'));
  await editor.page.keyboard.press('Control+k');
  const f = editor.page.getByRole('combobox', { name: 'Find an element in any level' }),
    l = editor.page.getByRole('listbox', { name: 'Elements found' });
  await f.fill('order');
  await announced(editor, f, l);
  const first = await f.getAttribute('aria-activedescendant');
  await editor.page.keyboard.press('ArrowDown');
  await announced(editor, f, l);
  expect(await f.getAttribute('aria-activedescendant')).not.toBe(first);
  await f.fill('xyz');
  await expect(f).not.toHaveAttribute('aria-activedescendant');
});
