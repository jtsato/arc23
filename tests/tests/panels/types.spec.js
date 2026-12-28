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
  const f = editor.page.getByRole('combobox', { name: 'Find a box in any level' }),
    l = editor.page.getByRole('listbox', { name: 'Boxes found' });
  await f.fill('order');
  await announced(editor, f, l);
  const first = await f.getAttribute('aria-activedescendant');
  await editor.page.keyboard.press('ArrowDown');
  await announced(editor, f, l);
  expect(await f.getAttribute('aria-activedescendant')).not.toBe(first);
  await f.fill('xyz');
  await expect(f).not.toHaveAttribute('aria-activedescendant');
});
