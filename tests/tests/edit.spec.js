import { test, expect, model } from '../helpers.js';

const BASE = `title "Test"

shop = system "Shop" {
  api = service "API" "Receives" "Java"  // way in
  db = database "Database"

  api -> db "Reads the" "SQL"
}
user = person "User"

user -> shop.api "Uses the"
`;

test('adding from the toolbar writes in the code and asks for the name', async ({ editor }) => {
  await editor.open('');
  await editor.generic();
  await editor.button('Service').click();
  await editor.page.keyboard.type('Shipping cost');
  await editor.page.keyboard.press('Enter');
  expect(await editor.lines()).toEqual(['shippingCost = service "Shipping cost"']);
  await expect(editor.box('Shipping cost')).toBeVisible();
});

test('a person added inside a system goes to the Overview', async ({ editor }) => {
  await editor.open(BASE);
  await editor.enter('Shop');
  await editor.button('Person').click();
  expect(await editor.level()).toBe('Overview');
  expect((await editor.lines(/= person/)).length).toBe(2);
});

test('more types finds a GCP service', async ({ editor }) => {
  await editor.open(BASE);
  await editor.enter('Shop');
  await editor.button('More types').click();
  await editor.page.getByRole('combobox', { name: 'Search types' }).fill('spanner');
  await editor.page.keyboard.press('Enter');
  expect(await editor.lines(/= spanner/)).toEqual(['spanner = spanner "Spanner"']);
});

test('editing in the panel changes only the line of the box and keeps the comment', async ({ editor }) => {
  await editor.open(BASE);
  await editor.enter('Shop');
  await editor.select('API');
  await editor.panel.getByLabel('Title').fill('API for "orders"');
  await editor.panel.getByLabel('Description').fill('Receives and checks');
  await editor.panel.getByLabel('Technology').fill('Go');
  expect(await editor.text()).toBe(
    BASE.replace('"API" "Receives" "Java"', `"API for 'orders'" "Receives and checks" "Go"`),
  );
});

test('changing the kind changes only the kind', async ({ editor }) => {
  await editor.open(BASE);
  await editor.enter('Shop');
  await editor.select('API');
  await editor.panel.getByLabel('Type').selectOption('cloudrun');
  expect(await editor.lines(/^api =/)).toEqual(['api = cloudrun "API" "Receives" "Java"  // way in']);
});

test('deleting a box takes its contents, arrows and hints', async ({ editor }) => {
  await editor.open(model('hints'));
  await editor.enter('Shop');
  await editor.select('Database');
  await editor.panel.getByRole('button', { name: 'Delete' }).click();
  expect(await editor.lines(/\bdb\b/)).toEqual([]);
  await expect(editor.status).not.toHaveClass(/error/);
  await editor.button('Overview').click();
  await editor.select('Shop');
  await editor.panel.getByRole('button', { name: 'Delete' }).click();
  expect(await editor.lines(/shop|->/)).toEqual([]);
});

test('undo and redo go back letter by letter', async ({ editor }) => {
  await editor.open(BASE);
  await editor.generic();
  const steps = [await editor.text()];
  await editor.enter('Shop');
  const keep = async () => steps.push(await editor.text());
  await editor.button('Queue').click();
  await keep();
  await editor.page.keyboard.press('Escape');
  await editor.select('Database');
  await editor.panel.getByRole('button', { name: 'Delete' }).click();
  await keep();
  await editor.button('Client').click();
  await editor.page.getByRole('menuitem', { name: 'Web' }).click();
  await keep();
  await editor.page.keyboard.press('Escape');
  expect(new Set(steps).size).toBe(4);
  for (let i = steps.length - 2; i >= 0; i--) {
    await editor.undo();
    expect(await editor.text()).toBe(steps[i]);
  }
  for (let i = 1; i < steps.length; i++) {
    await editor.page.keyboard.press('Control+Shift+Z');
    expect(await editor.text()).toBe(steps[i]);
  }
});

test('code with an error shows the line, keeps the drawing and protects the text', async ({ editor }) => {
  await editor.open(BASE);
  const broken = BASE.replace('user = person', 'user = robot');
  await editor.write(broken);
  await expect(editor.status).toContainText('Line 9: unknown type "robot"');
  // changing the size of the screen draws again and keeps the message (defect of version 28)
  await editor.page.setViewportSize({ width: 1100, height: 700 });
  await editor.page.waitForTimeout(200);
  await expect(editor.status).toContainText('Line 9: unknown type "robot"');
  await expect(editor.box('Shop')).toBeVisible();
  // a type that stays in the toolbar at this height
  await editor.button('Person').click();
  await expect(editor.toast).toContainText('Fix line 9');
  expect(await editor.text()).toBe(broken);
  await editor.write(BASE);
  await expect(editor.status).toHaveText('Code and diagram change together.');
});

for (const [name, change] of [
  ['from Windows', t => t.replace(/\n/g, '\r\n')],
  ['with trailing spaces', t => t.replace(/\n/g, '  \n')],
  ['with tabs', t => t.replace(/^ {2}/gm, '\t')],
])
  test(`pasting a model ${name} gives the same diagram`, async ({ editor }) => {
    await editor.open(BASE);
    const expected = await editor.drawing.innerHTML();
    await editor.write('');
    await editor.write(change(BASE));
    await expect(editor.status).toHaveText('Code and diagram change together.');
    expect(await editor.drawing.innerHTML()).toBe(expected);
  });

test('the old Portuguese keywords work and can be converted', async ({ editor }) => {
  await editor.open('título "T"\nu = pessoa "pessoa = fila"\nf = fila "Fila"\nu -> f "Uses the"\nf abaixo-de u\n');
  await expect(editor.status).toHaveText('Code and diagram change together.');
  await editor.menu('Convert keywords to English');
  expect(await editor.text()).toBe(
    'title "T"\nu = person "pessoa = fila"\nf = queue "Fila"\nu -> f "Uses the"\nf below u\n',
  );
});

test('text of the model never becomes code of the page', async ({ editor }) => {
  await editor.open(
    'a = web "<img src=x onerror=document.title=1>" "<b>x</b>" "</text><script>document.title=2</script>"\nb = web "B"\na -> b "<i>y</i>"\n',
  );
  await editor.drawing.getByRole('button').first().click();
  await editor.button('C4 Model').click();
  expect(await editor.page.title()).toBe('Arc23');
  await expect(editor.drawing.locator('img, script, b, i')).toHaveCount(0);
});
