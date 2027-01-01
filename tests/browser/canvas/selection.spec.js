// Selecting several boxes, copying, pasting and deleting. Copy and paste use the real clipboard.
import { test, expect, model } from '../../helpers.js';

const S = `shop = system "Shop" {
  api = service "API" "Receives" "Java" {
    rules = rules "Rules"
    repo = repository "Data"

    rules -> repo "Reads"
    repo -> db "Writes to the"
  }
  db = database "Database"
  site = web "Site"

  site -> api "Calls the" "HTTPS"
  api.repo -> db "Looks up in the"
}
user = person "Customer"
other = system "Other"

user -> shop.site "Uses the"
`;
const press = (e, t) => e.page.keyboard.press(t),
  // Windows gives the text back with its own line breaks
  clipboard = async e => (await e.page.evaluate(() => navigator.clipboard.readText())).replace(/\r\n/g, '\n'),
  setClipboard = (e, t) => e.page.evaluate(t => navigator.clipboard.writeText(t), t);
const click = async (e, title, modifiers) => e.box(title).click({ ...(await e.point(title)), modifiers }),
  outlined = e => e.drawing.locator('#overlay rect[stroke="#4a9ae0"]');
const lasso = async (e, a, b, release = true) => {
  const m = e.page.mouse;
  await m.move(a[0], a[1]);
  await m.down();
  await m.move((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, { steps: 3 });
  await m.move(b[0], b[1], { steps: 3 });
  if (release) await m.up();
};
const around = async (e, ...t) => {
  const l = await Promise.all(t.map(x => e.box(x).boundingBox()));
  return [
    [Math.min(...l.map(b => b.x)) - 8, Math.min(...l.map(b => b.y)) - 8],
    [Math.max(...l.map(b => b.x + b.width)) + 8, Math.max(...l.map(b => b.y + b.height)) + 8],
  ];
};

test('Shift and click adds and removes', async ({ editor }) => {
  await editor.open(S);
  await editor.hideCode();
  await editor.useSelect();
  await click(editor, 'Shop');
  await click(editor, 'Customer', ['Shift']);
  await expect(editor.panel.locator('.what')).toHaveText('2 elements');
  await expect(outlined(editor)).toHaveCount(2);
  await click(editor, 'Other', ['Shift']);
  await expect(editor.panel.locator('.what')).toHaveText('3 elements');
  expect((await editor.panel.locator('.what').boundingBox()).height).toBeGreaterThan(10);
  await click(editor, 'Shop', ['Shift']);
  await click(editor, 'Other', ['Shift']);
  // one box: the word is only for screen readers
  await expect(editor.panel.locator('.what')).toHaveText('Element');
  expect((await editor.panel.locator('.what').boundingBox()).height).toBeLessThanOrEqual(1);
  // the title is the same for a box, a connection and several boxes
  await expect(editor.panel.getByRole('heading')).toHaveText('Properties');
  await expect(editor.panel.getByLabel('Title')).toHaveValue('Customer');
  await click(editor, 'Customer', ['Shift']);
  await expect(editor.panel).toBeHidden();
  expect(await editor.level()).toBe('Overview');
  expect(await editor.text()).toBe(S);
});

test('a rectangle on the background selects what is inside it; with the hand, it only moves the screen', async ({
  editor,
}) => {
  await editor.open('a = web "A"\nb = web "B"\nc = web "C"\na -> b\nb -> c\n');
  await editor.hideCode();
  const v = () => editor.drawing.getAttribute('viewBox');
  await editor.useSelect();
  let [p, q] = await around(editor, 'A', 'B'),
    v0 = await v();
  await lasso(editor, p, q, false);
  await expect(editor.drawing.locator('.lasso')).toHaveCount(1);
  await editor.page.mouse.up();
  await expect(editor.panel.locator('.what')).toHaveText('2 elements');
  await expect(editor.drawing.locator('.lasso')).toHaveCount(0);
  expect(await v()).toBe(v0);
  // Esc in the middle cancels; in a place without boxes, it clears the selection
  await lasso(editor, p, q, false);
  await press(editor, 'Escape');
  await expect(editor.drawing.locator('.lasso')).toHaveCount(0);
  await editor.page.mouse.up();
  await expect(editor.panel.locator('.what')).toHaveText('2 elements');
  const m = await editor.drawing.boundingBox(),
    farAway = [m.x + m.width - 60, m.y + m.height - 160];
  await lasso(editor, farAway, [farAway[0] - 60, farAway[1] - 40]);
  await expect(editor.panel).toBeHidden();
  await editor.useHand();
  v0 = await v();
  await lasso(editor, p, q);
  expect(await v()).not.toBe(v0);
  await expect(editor.panel).toBeHidden();
});

test('deleting several at once, and a single Undo brings everything back', async ({ editor }) => {
  await editor.open(S);
  await editor.enter('Shop');
  await editor.useSelect();
  await click(editor, 'API');
  await click(editor, 'Database', ['Shift']);
  await press(editor, 'Delete');
  await expect(editor.toast).toContainText('2 elements deleted');
  expect(await editor.lines(/api|db|rules|repo/)).toEqual([]);
  expect(await editor.lines(/site/)).toEqual(['site = web "Site"', 'user -> shop.site "Uses the"']);
  await press(editor, 'Control+z');
  expect(await editor.text()).toBe(S);
});

test('copying takes the contents and only the connections between the selected boxes, as text of the model', async ({
  editor,
}) => {
  await editor.open(S);
  await editor.enter('Shop');
  await editor.useSelect();
  await click(editor, 'API');
  await click(editor, 'Database', ['Shift']);
  await press(editor, 'Control+c');
  await expect(editor.toast).toContainText('2 elements copied');
  expect(await clipboard(editor)).toBe(
    'api = service "API" "Receives" "Java" {\n  rules = rules "Rules"\n  repo = repository "Data"\n\n  rules -> repo "Reads"\n  repo -> db "Writes to the"\n}\ndb = database "Database"\n\napi.repo -> db "Looks up in the"\n',
  );
  await click(editor, 'API');
  await press(editor, 'Control+c');
  expect(await clipboard(editor)).toBe(
    'api = service "API" "Receives" "Java" {\n  rules = rules "Rules"\n  repo = repository "Data"\n\n  rules -> repo "Reads"\n}\n',
  );
  expect(await editor.text()).toBe(S);
});

test('pasting in the same level makes copies with another name and leaves them selected', async ({ editor }) => {
  await editor.open(S);
  await editor.enter('Shop');
  await editor.useSelect();
  await click(editor, 'API');
  await click(editor, 'Database', ['Shift']);
  await press(editor, 'Control+c');
  await press(editor, 'Control+v');
  await expect(editor.toast).toContainText('2 elements pasted');
  await expect(editor.panel.locator('.what')).toHaveText('2 elements');
  await expect(editor.status).not.toHaveClass(/error/);
  const L = await editor.lines();
  for (const l of [
    'api2 = service "API" "Receives" "Java" {',
    'db2 = database "Database"',
    'repo -> db2 "Writes to the"',
    'api2.repo -> db2 "Looks up in the"',
    'api.repo -> db "Looks up in the"',
    'site -> api "Calls the" "HTTPS"',
  ])
    expect(L).toContain(l);
  await press(editor, 'Control+z');
  expect(await editor.text()).toBe(S);
});

test('pasting in another diagram and inside an empty box', async ({ editor }) => {
  // with parts inside its API, the Shop would leave them in a component of the Base: nothing is pasted, and the reason is
  // told. With no part there, it goes
  for (const [text, fits] of [
    [S, false],
    [S.replace(/ \{\n    rules =[\s\S]*?\n  \}/, '').replace('api.repo ->', 'api ->'), true],
  ]) {
    await editor.open(text);
    await editor.hideCode();
    await editor.useSelect();
    await click(editor, 'Shop');
    await click(editor, 'Customer', ['Shift']);
    await press(editor, 'Control+c');
    await editor.button('Side by side').click();
    const base = 'title "New"\nbase = system "Base" {\n  x = web "X"\n}\n';
    await editor.write(base);
    await editor.enter('Base');
    await editor.page.evaluate(() => document.activeElement.blur());
    await press(editor, 'Control+v');
    if (fits) break;
    await expect(editor.toast).toContainText('A Component takes no elements inside. Nothing was changed.');
    expect(await editor.text()).toBe(base);
  }
  await expect(editor.toast).toContainText('1 person or external system went to the Overview');
  const t = await editor.text();
  expect(t).toContain('\nuser = person "Customer"');
  expect(t).toContain('\n  shop = system "Shop" {\n    api = service');
  expect(t).toContain('\n  user -> shop.site "Uses the"\n}');
  await expect(editor.status).not.toHaveClass(/error/);
});

test('in the code, copy and paste are still those of the text', async ({ editor }) => {
  await editor.open(S);
  await editor.select('Other');
  await setClipboard(editor, 'z = web "Z"\n');
  await editor.code.focus();
  await press(editor, 'Control+End');
  await press(editor, 'Control+v');
  expect(await editor.text()).toBe(S + 'z = web "Z"\n');
  await press(editor, 'Control+a');
  await press(editor, 'Control+c');
  expect(await clipboard(editor)).toBe(S + 'z = web "Z"\n');
});

test('pasting something that is not a model only shows a message', async ({ editor }) => {
  await editor.open(S);
  await editor.page.evaluate(() => document.activeElement.blur());
  for (const t of ['https://example.com', 'just some sentence', '// only a comment']) {
    await setClipboard(editor, t);
    await press(editor, 'Control+v');
    await expect(editor.toast).toHaveText('The clipboard does not have elements of a model.');
    expect(await editor.text()).toBe(S);
  }
});

test('Copy and Delete buttons of the panel', async ({ editor }) => {
  await editor.open(S);
  await editor.hideCode();
  await editor.useSelect();
  await click(editor, 'Other');
  await click(editor, 'Customer', ['Shift']);
  await editor.panel.getByRole('button', { name: 'Copy' }).click();
  await expect(editor.toast).toContainText('2 elements copied');
  expect(await clipboard(editor)).toBe('user = person "Customer"\nother = system "Other"\n');
  await editor.panel.getByRole('button', { name: 'Delete' }).click();
  expect(await editor.lines(/user|other/)).toEqual([]);
});

test('copying and pasting the whole model of each example gives the same drawing', async ({ editor }) => {
  for (const name of ['store', 'agent', 'three-levels', 'round-trip']) {
    await editor.open(model(name));
    await editor.hideCode();
    await editor.useSelect();
    const before = await editor.titles(),
      arrows = await editor.drawing.locator('.g').count(),
      v = await editor.drawing.boundingBox();
    await lasso(editor, [v.x + 90, v.y + 2], [v.x + v.width - 4, v.y + v.height - 70]);
    await press(editor, 'Control+c');
    await editor.button('Side by side').click();
    await editor.write('');
    await editor.page.evaluate(() => document.activeElement.blur());
    await press(editor, 'Control+v');
    expect(await editor.titles(), name).toEqual(before);
    expect(await editor.drawing.locator('.g').count()).toBe(arrows);
  }
});
