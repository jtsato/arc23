import { test, expect, model, STYLES, handFrames } from '../../helpers.js';

// the boxes are written in an order, and the connections in another
const LINKS = `q = queue "Events"
db = database "Data"
bill = service "Billing"
api = service "Api"
alone = service "Alone"

api -> bill "Charges with" "HTTPS"
db -> api "Notifies"
api -> db "Reads from"
q -> api
api --> db "Writes later to"
api -> q "Publishes to"
`;

const list = e => e.page.getByRole('listbox', { name: 'Connected elements' }),
  rows = e => list(e).getByRole('option'),
  marked = e => list(e).getByRole('option', { selected: true }),
  outline = e => e.drawing.locator('#overlay rect.mark-linked');

const press = (e, ...keys) => keys.reduce((p, k) => p.then(() => e.page.keyboard.press(k)), Promise.resolve());

async function openList(editor, title) {
  await editor.box(title).focus();
  await press(editor, 'g');
  await expect(list(editor)).toBeFocused();
}

// the double outline is around this box
async function outlined(editor, title) {
  await expect(outline(editor)).toHaveCount(2);
  const [a, b] = [await outline(editor).first().boundingBox(), await editor.box(title).boundingBox()];
  expect(Math.abs(a.x + a.width / 2 - b.x - b.width / 2)).toBeLessThan(6);
  expect(Math.abs(a.y + a.height / 2 - b.y - b.height / 2)).toBeLessThan(12);
}

async function inside(editor, locator) {
  const [a, c] = [await locator.boundingBox(), await editor.page.locator('#canvas').boundingBox()];
  expect(a.x).toBeGreaterThanOrEqual(c.x);
  expect(a.y).toBeGreaterThanOrEqual(c.y);
  expect(a.x + a.width).toBeLessThanOrEqual(c.x + c.width + 0.5);
  expect(a.y + a.height).toBeLessThanOrEqual(c.y + c.height + 0.5);
  return a;
}

const overlap = (a, b) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

for (const style of STYLES)
  test(`G lists what goes out and then what comes in, in the order of the code, in ${style}`, async ({ editor }) => {
    await editor.open(LINKS, { style });
    await openList(editor, 'Api');
    // the two arrows to Data are one row, with both texts; Data and Events are linked both ways
    await expect(rows(editor)).toHaveText([
      /^Goes to Billing\s*Charges with \[HTTPS\]$/,
      /^Goes to Data\s*Reads from\s*Writes later to$/,
      /^Goes to Events\s*Publishes to$/,
      /^Comes from Data\s*Notifies$/,
      /^Comes from Events$/,
    ]);
    // the direction is an icon, with its text only for screen readers
    await expect(rows(editor).locator('svg[aria-hidden="true"]')).toHaveCount(5);
    const [out, back] = await rows(editor).evaluateAll(l => [0, 3].map(i => l[i].querySelector('svg').innerHTML));
    expect(out).not.toBe(back);
    expect((await rows(editor).first().locator('.only-read').boundingBox()).width).toBeLessThanOrEqual(1);
    await expect(marked(editor)).toHaveCount(1);
    await expect(rows(editor).first()).toHaveAttribute('aria-selected', 'true');
    await expect(list(editor)).toHaveAttribute('aria-activedescendant', await rows(editor).first().getAttribute('id'));
    await outlined(editor, 'Billing');
  });

test('up and down change the row, Enter goes to the box and Esc goes back', async ({ editor }) => {
  await editor.open(LINKS);
  await openList(editor, 'Api');
  await press(editor, 'ArrowDown');
  await outlined(editor, 'Data');
  await press(editor, 'ArrowUp', 'ArrowUp');
  await expect(rows(editor).last()).toHaveAttribute('aria-selected', 'true');
  await outlined(editor, 'Events');
  await press(editor, 'ArrowDown');
  await expect(rows(editor).first()).toHaveAttribute('aria-selected', 'true');
  await expect(list(editor)).toBeFocused();

  await press(editor, 'Escape');
  await expect(list(editor)).toBeHidden();
  await expect(editor.box('Api')).toBeFocused();
  await expect(outline(editor)).toHaveCount(0);
  await expect(editor.drawing.locator('.focus-ring')).toHaveCount(1);

  await press(editor, 'g', 'ArrowDown', 'Enter');
  await expect(list(editor)).toBeHidden();
  await expect(editor.box('Data')).toBeFocused();
  await expect(outline(editor)).toHaveCount(0);
  await expect(editor.drawing.locator('.focus-ring')).toHaveCount(1);
  // from there, its own list
  await press(editor, 'g');
  await expect(rows(editor)).toHaveText([/^Goes to Api/, /^Comes from Api/]);
});

test('choosing a box out of the screen moves the screen to it', async ({ editor }) => {
  await editor.open(LINKS);
  await editor.hideCode();
  for (let i = 0; i < 6; i++) await press(editor, 'Control++');
  await openList(editor, 'Api');
  const c = await editor.drawing.boundingBox(),
    out = b => b.x < c.x || b.y < c.y || b.x + b.width > c.x + c.width || b.y + b.height > c.y + c.height;
  const titles = ['Billing', 'Data', 'Events'],
    boxes = await Promise.all(titles.map(t => editor.box(t).boundingBox())),
    i = boxes.findIndex(out);
  expect(i).toBeGreaterThanOrEqual(0);
  for (let n = 0; n < i; n++) await press(editor, 'ArrowDown');
  await press(editor, 'Enter');
  await expect(editor.box(titles[i])).toBeFocused();
  await expect.poll(async () => out(await editor.box(titles[i]).boundingBox())).toBe(false);
});

test('a click on a row goes to the box, and a click outside closes', async ({ editor }) => {
  await editor.open(LINKS);
  await editor.useSelect();
  // the focus given by the mouse also counts
  await editor.box('Billing').click(await editor.point('Billing'));
  await press(editor, 'g');
  await expect(rows(editor)).toHaveText([/^Comes from Api/]);
  await rows(editor).first().click();
  await expect(list(editor)).toBeHidden();
  await expect(editor.box('Api')).toBeFocused();
  await expect(editor.drawing.locator('.focus-ring')).toHaveCount(1);

  await press(editor, 'g');
  const c = await editor.drawing.boundingBox();
  await editor.page.mouse.click(c.x + c.width - 20, c.y + 20);
  await expect(list(editor)).toBeHidden();
  await expect(outline(editor)).toHaveCount(0);
  await expect(editor.box('Api')).not.toBeFocused();
  await expect(editor.drawing.locator('.focus-ring')).toHaveCount(0);
  await expect(editor.drawing.locator('.faded')).toHaveCount(0);
});

test('the pulse and the fading of the box stay while the list is open, and after it closes', async ({ editor }) => {
  await editor.page.emulateMedia({ reducedMotion: 'no-preference' });
  await editor.open(LINKS);
  // the ones going out, fading, are not counted
  const comets = editor.drawing.locator('.comet:not(.out)'),
    faded = editor.drawing.locator('.n.faded');
  // a box reached with the keyboard
  await editor.box('Api').focus();
  await press(editor, 'Shift+Tab', 'Tab');
  await expect(editor.box('Api')).toBeFocused();
  await editor.waitFocus();
  await expect(comets).toHaveCount(6);
  await expect(faded).toHaveCount(1);
  await comets.first().evaluate(c => (c.dataset.kept = 'yes'));
  await press(editor, 'g');
  await expect(list(editor)).toBeFocused();
  // the mouse going over the drawing and out of it changes nothing
  const c = await editor.drawing.boundingBox();
  await editor.page.mouse.move(c.x + c.width - 30, c.y + 30);
  await rows(editor).first().hover();
  await expect(comets).toHaveCount(6);
  await expect(faded).toHaveCount(1);
  await press(editor, 'Escape');
  await expect(comets).toHaveCount(6);
  // the same ones, which did not start over
  await expect(editor.drawing.locator('.comet[data-kept]')).toHaveCount(1);
  await press(editor, 'g', 'Enter');
  await expect(editor.box('Billing')).toBeFocused();
  await editor.waitFocus();
  await expect(comets).toHaveCount(1);
});

test('without connections, only a notice; the frame of the open system does not count', async ({ editor }) => {
  await editor.open(LINKS);
  await editor.box('Alone').focus();
  await press(editor, 'g');
  await expect(editor.toast).toHaveText('No connections');
  await expect(list(editor)).toBeHidden();
  await expect(editor.box('Alone')).toBeFocused();

  await editor.write('u = person "User"\ns = system "Shop" {\n api = service "Api"\n}\nv = person "Visitor"\nu -> s "Uses"\nv -> s.api "Calls"\n');
  await editor.enter('Shop');
  await editor.box('User').focus();
  await press(editor, 'g');
  await expect(editor.toast).toHaveText('No connections');
  await expect(list(editor)).toBeHidden();
  // an outer box linked to an inner one does
  await openList(editor, 'Api');
  await expect(rows(editor)).toHaveText([/^Comes from Visitor/]);
});

test('G does nothing while typing, in a dialog, in the Menu, with a modifier or away from the boxes', async ({
  editor,
}) => {
  await editor.open(LINKS);
  const nothing = async () => {
    await expect(list(editor)).toBeHidden();
    await expect(editor.toast).toBeHidden();
  };
  await editor.code.focus();
  await press(editor, 'End', 'g');
  expect(await editor.text()).toContain('g');
  await nothing();
  await editor.write(LINKS);
  await editor.button('More types').click();
  await press(editor, 'g');
  await expect(editor.page.getByRole('combobox', { name: 'Search types' })).toHaveValue('g');
  await nothing();
  await editor.button('More types').click();
  await press(editor, 'Control+k', 'g');
  await nothing();
  // the first one empties the field
  await press(editor, 'Escape', 'Escape');
  await expect(editor.page.getByRole('dialog')).toHaveCount(0);
  await editor.button('Menu').click();
  await press(editor, 'g');
  await nothing();
  await press(editor, 'Escape');
  await editor.select('Api');
  await editor.panel.locator('input').first().focus();
  await press(editor, 'g');
  await nothing();
  await press(editor, 'Escape', 'Escape');
  await editor.drawing.focus();
  await press(editor, 'g');
  await nothing();
  // the name got the g
  await editor.drawing.locator('.n[data-id=api]').focus();
  await press(editor, 'Shift+G', 'Control+g', 'Alt+g', 'Meta+g');
  await nothing();
});

test('the list closes when the drawing changes, and other keys go on from the box', async ({ editor }) => {
  await editor.open(LINKS);
  await openList(editor, 'Api');
  await editor.page.setViewportSize({ width: 1200, height: 800 });
  await expect(list(editor)).toBeHidden();
  await expect(editor.box('Api')).toBeFocused();
  await expect(outline(editor)).toHaveCount(0);

  await press(editor, 'g');
  await editor.drawing.hover({ position: { x: 600, y: 30 } });
  await editor.page.mouse.wheel(0, 100);
  await expect(list(editor)).toBeHidden();
  await expect(editor.box('Api')).toBeFocused();

  await press(editor, 'g', 'g');
  await expect(list(editor)).toBeHidden();
  await expect(editor.box('Api')).toBeFocused();

  await press(editor, 'g', 'Tab');
  await expect(list(editor)).toBeHidden();
  await expect(editor.drawing.getByRole('button', { name: 'Alone' })).toBeFocused();

  await openList(editor, 'Api');
  await press(editor, 'Control+k');
  await expect(list(editor)).toBeHidden();
  await expect(editor.page.getByRole('combobox', { name: 'Find an element in any level' })).toBeFocused();
});

test('the list and its notice speak Portuguese, and the list of shortcuts has G', async ({ editor }) => {
  await editor.open(LINKS);
  await press(editor, 'Escape');
  await editor.box('Api').focus();
  await press(editor, '?');
  await expect(editor.page.getByRole('dialog')).toContainText('Go to a connected elementG');
  await press(editor, 'Escape');
  await editor.menu('Preferences');
  await editor.page.getByRole('menuitemradio', { name: 'Português', exact: true }).click();
  await press(editor, 'Escape', 'Escape');
  await editor.box('Alone').focus();
  await press(editor, 'g');
  await expect(editor.toast).toHaveText('Nenhuma conexão');
  await editor.box('Api').focus();
  await press(editor, 'g');
  const l = editor.page.getByRole('listbox', { name: 'Elementos conectados' });
  await expect(l.getByRole('option').first()).toContainText('Vai para Billing');
  await expect(l.getByRole('option').last()).toContainText('Vem de Events');
  await press(editor, 'Escape', '?');
  await expect(editor.page.getByRole('dialog')).toContainText('Ir para um elemento conectadoG');
});

// drags the drawing until the box is past an edge of the screen
async function push(editor, title, x, y) {
  await editor.useHand();
  const c = await editor.drawing.boundingBox(),
    b = await editor.box(title).boundingBox(),
    from = [c.x + c.width / 2, c.y + c.height / 2],
    // of the middle of the box, past this spot of the screen
    dx = x === undefined ? 0 : c.x + c.width * x - b.x - b.width / 2,
    dy = y === undefined ? 0 : c.y + c.height * y - b.y - b.height / 2;
  await editor.page.mouse.move(...from);
  await editor.page.mouse.down();
  await editor.page.mouse.move(from[0] + dx, from[1] + dy, { steps: 5 });
  await editor.page.mouse.up();
}

const EDGES = [
  ['left', 0, undefined],
  ['right', 1, undefined],
  ['top', undefined, 0],
  ['bottom', undefined, 1],
  ['corner', 1, 1],
];

for (const [width, height] of [
  [1440, 900],
  [390, 800],
])
  test(`the list fits in the screen near each edge, at ${width} px`, async ({ editor }) => {
    await editor.page.setViewportSize({ width, height });
    await editor.open(LINKS);
    if (width < 500) await editor.hideCode();
    for (const [, x, y] of EDGES) {
      await press(editor, 'Shift+1');
      await push(editor, 'Api', x, y);
      await openList(editor, 'Api');
      const a = await inside(editor, list(editor));
      await inside(editor, editor.box('Api'));
      expect(overlap(a, await editor.box('Api').boundingBox())).toBe(false);
      await press(editor, 'Escape');
    }
  });

for (const [width, height] of [
  [1440, 900],
  [390, 800],
])
  test(`with the panel open, the list stays beside it, at ${width} px`, async ({ editor }) => {
    await editor.page.setViewportSize({ width, height });
    await editor.open(LINKS);
    if (width < 500) await editor.hideCode();
    await editor.select('Billing');
    await openList(editor, 'Api');
    const a = await inside(editor, list(editor));
    expect(overlap(a, await editor.panel.boundingBox())).toBe(false);
    await press(editor, 'ArrowDown');
    await expect(marked(editor)).toBeInViewport();
    await press(editor, 'Escape');
    // the box of the marked row may be the selected one, which keeps its outline
    await openList(editor, 'Api');
    await expect(editor.drawing.locator('#overlay rect.mark-selected')).toHaveCount(1);
    await expect(outline(editor)).toHaveCount(2);
  });

// A has two connected boxes inside; Empty has only the outer box linked to it, and Void has no box at all
const NESTED = 'a = service "A" {\n b = service "B"\n c = service "C"\n b -> c "Calls"\n}\nempty = system "Empty"\na -> empty\nvoid = system "Void"\n';

// with the frames taken by hand, what is pressed before running them is pressed on the way to another level
async function byHand(editor) {
  await editor.open(NESTED);
  const frames = await handFrames(editor.page);
  await editor.box('A').focus();
  return frames;
}

test('G pressed on the way into a level is for the box that has the focus there', async ({
  editor,
}) => {
  const frames = await byHand(editor);
  await press(editor, 'Enter', 'g');
  await frames.run();
  await expect(list(editor)).toBeFocused();
  await expect(rows(editor)).toHaveText([/^Goes to C\s*Calls$/]);
  await press(editor, 'Escape');
  await expect(editor.box('B')).toBeFocused();

  // into a level with nothing inside, by its address: the box of the level takes the focus, and has no connections
  await press(editor, 'Escape');
  await frames.run();
  await expect.poll(() => editor.level()).toBe('Overview');
  await editor.box('A').focus();
  await editor.page.evaluate(() => (location.hash = 'n-void'));
  await expect.poll(() => frames.pending()).toBeGreaterThan(0);
  await press(editor, 'g');
  await frames.run();
  expect(await editor.level()).toBe('Overview > Void');
  await expect(editor.box('Void')).toBeFocused();
  await expect(list(editor)).toBeHidden();
  await expect(editor.toast).toHaveText('No connections');
});

test('a key that arrives at the level of the Back button finds the list closed', async ({ editor }) => {
  const frames = await byHand(editor);
  await press(editor, 'Enter');
  await frames.run();
  await press(editor, 'g');
  for (const key of ['ArrowDown', 'Enter']) {
    await editor.page.goBack();
    await expect.poll(() => frames.pending()).toBeGreaterThan(0);
    await press(editor, key);
    await frames.run();
    await expect(list(editor)).toBeHidden();
    expect(await editor.level()).toBe('Overview');
    await editor.box('A').focus();
    await press(editor, 'Enter');
    await frames.run();
    await press(editor, 'g');
    await expect(list(editor)).toBeFocused();
  }
});

test('with the hand, a click that closes the list does not also open the box under it', async ({ editor }) => {
  await editor.open(NESTED);
  await editor.useHand();
  await editor.box('Empty').focus();
  await press(editor, 'g');
  await expect(list(editor)).toBeFocused();
  await editor.box('A').click(await editor.point('A'));
  await expect(list(editor)).toBeHidden();
  await expect(outline(editor)).toHaveCount(0);
  expect(await editor.level()).toBe('Overview');
  // the next click is a normal one
  await editor.box('A').click(await editor.point('A'));
  await expect.poll(() => editor.level()).toBe('Overview > A');
});

// Editing the connection of the marked row, with no mouse and no code
for (const { language, edit, close, sentence } of [
  { language: 'English', edit: 'Edit connection (Ctrl+Enter)', close: 'Close panel', sentence: 'Sentence' },
  { language: 'Portuguese', edit: 'Editar conexão (Ctrl+Enter)', close: 'Fechar painel', sentence: 'Frase' },
])
  for (const width of [1440, 390])
    test(`Ctrl+Enter in the list edits the connection, and closing goes back to its box, in ${language}, at ${width} px`, {
      tag: '@browsers',
    }, async ({ editor }) => {
      const { page } = editor,
        panel = page.locator('#panel'),
        phrase = panel.locator('#link-sentence'),
        listbox = page.locator('#linked'),
        button = page.getByRole('button', { name: edit, exact: true });
      await editor.open(LINKS);
      if (language === 'Portuguese') {
        await editor.menu('Preferences');
        await page.getByRole('menuitemradio', { name: 'Português', exact: true }).click();
        await press(editor, 'Escape', 'Escape');
      }
      await page.setViewportSize({ width, height: 844 });
      if (width < 500) await page.locator('#screen-diagram').click();
      // the new size draws again, which would close the list
      await editor.painted();

      await editor.box('Api').focus();
      await press(editor, 'g');
      await expect(listbox).toBeFocused();
      await expect(listbox).toHaveAccessibleDescription(edit);
      await expect(page.locator('#linked-group')).toHaveCSS('outline-style', 'solid');
      await inside(editor, page.locator('#linked-group'));
      await expect(button).toBeInViewport({ ratio: 1 });
      // one that comes from the other box: Data -> Api
      await press(editor, 'ArrowDown', 'ArrowDown', 'ArrowDown', 'Control+Enter');
      await expect(listbox).toBeHidden();
      await expect(phrase).toBeFocused();
      await expect(phrase).toHaveValue('Notifies');
      await expect(panel.getByLabel(sentence, { exact: true })).toHaveValue('Notifies');
      await phrase.fill('Warns');
      expect(await editor.lines(/^db -> api/)).toEqual(['db -> api "Warns"']);
      await press(editor, 'Escape');
      await expect(panel).toBeHidden();
      // the box of the list, and not the source of the arrow
      await expect(editor.box('Api')).toBeFocused();
      await editor.waitFocus();
      await expect(editor.drawing.locator('.faded')).toHaveCount(0);

      // two arrows in one row: each connection can be reached
      await press(editor, 'g', 'ArrowDown', 'Control+Enter');
      await expect(phrase).toHaveValue('Reads from');
      const group = panel.locator('#link-group');
      await expect(group.locator('option')).toHaveCount(2);
      await group.selectOption({ index: 1 });
      await expect(phrase).toHaveValue('Writes later to');
      await phrase.fill('Archives in');
      expect(await editor.lines(/^api -+> db/)).toEqual(['api -> db "Reads from"', 'api --> db "Archives in"']);
      await panel.getByRole('button', { name: close }).press('Enter');
      await expect(panel).toBeHidden();
      await expect(editor.box('Api')).toBeFocused();

      // the button does the same, on the marked row
      await press(editor, 'g', 'ArrowUp');
      await button.click();
      await expect(phrase).toBeFocused();
      await expect(phrase).toHaveValue('');
      await phrase.fill('Feeds');
      expect(await editor.lines(/^q -> api/)).toEqual(['q -> api "Feeds"']);
      await press(editor, 'Escape');
      await expect(editor.box('Api')).toBeFocused();
    });

test('the arrow that joins a pair to a collapsed box, edited from the list, offers all of them', async ({ editor }) => {
  await editor.open('a = web "Site"\ns = system "Shop" {\n b = service "Orders"\n c = service "Stock"\n}\na -> s.b "Buys"\na -> s.c "Checks"\n');
  await openList(editor, 'Shop');
  await expect(rows(editor)).toHaveCount(1);
  await press(editor, 'Control+Enter');
  await expect(editor.panel).toContainText('This arrow groups 2 connections');
  await expect(editor.panel.getByLabel('Sentence')).toHaveValue('Buys');
  await editor.panel.locator('#link-group').selectOption({ index: 1 });
  await editor.panel.getByLabel('Sentence').fill('Counts');
  expect(await editor.lines(/^a -> s\.c/)).toEqual(['a -> s.c "Counts"']);
  await editor.panel.getByLabel('Sentence').press('Escape');
  await expect(editor.box('Shop')).toBeFocused();
});

test('after the list, an arrow chosen with the mouse shows only its own connections, and goes back to its source', async ({
  editor,
}) => {
  await editor.open(LINKS);
  await openList(editor, 'Data');
  await press(editor, 'ArrowDown', 'Control+Enter');
  await expect(editor.panel).toContainText('These arrows group 2 connections');
  await editor.selectArrow('db', 'api');
  await expect(editor.panel.locator('#link-group')).toHaveCount(0);
  await editor.panel.getByLabel('Sentence').press('Escape');
  await expect(editor.box('Data')).toBeFocused();
  await editor.selectArrow('api', 'bill');
  await editor.panel.getByLabel('Sentence').press('Escape');
  await expect(editor.box('Api')).toBeFocused();
});

test('deleting the connection opened from the list leaves the focus on its box', async ({ editor }) => {
  await editor.open(LINKS);
  await openList(editor, 'Api');
  await press(editor, 'Control+Enter');
  await editor.panel.getByRole('button', { name: 'Delete' }).press('Enter');
  expect(await editor.lines(/bill"? "Charges/)).toEqual([]);
  await expect(editor.panel).toBeHidden();
  await expect(editor.box('Api')).toBeFocused();
});

test('on a low screen the list scrolls and its button stays in sight', async ({ editor }) => {
  const names = Array.from({ length: 12 }, (_, i) => 'b' + i);
  await editor.page.setViewportSize({ width: 390, height: 600 });
  await editor.open(`a = service "Api"\n${names.map(n => `${n} = service "Box ${n}"\na -> ${n} "Calls"`).join('\n')}\n`);
  await editor.hideCode();
  await openList(editor, 'Api');
  expect(await list(editor).evaluate(l => l.scrollHeight > l.clientHeight)).toBe(true);
  await press(editor, 'ArrowUp');
  await expect(marked(editor)).toBeInViewport({ ratio: 0.99 });
  await expect(editor.button('Edit connection (Ctrl+Enter)')).toBeInViewport({ ratio: 1 });
  await inside(editor, editor.page.locator('#linked-group'));
});

// the arrow that joins two connections, and the ones of a solid arrow and a dashed one
for (const [what, text, from, group] of [
  ['one arrow', 'a = web "Site"\ns = system "Shop" {\n b = service "Orders"\n c = service "Stock"\n}\na -> s.b "Buys"\na -> s.c "Checks"\n', 'Shop', /This arrow groups 2/],
  ['two arrows', 'a = web "Site"\nb = service "Orders"\na -> b "Buys"\na --> b "Checks"\n', 'Orders', /These arrows group 2/],
])
  test(`choosing another connection of ${what} with the keyboard keeps the focus there, and Esc goes back to the box`, {
    tag: '@browsers',
  }, async ({ editor }) => {
    await editor.open(text);
    await openList(editor, from);
    await press(editor, 'Control+Enter');
    const connections = editor.panel.getByLabel(group);
    await connections.focus();
    for (const [key, sentence] of [['ArrowDown', 'Checks'], ['ArrowUp', 'Buys'], ['ArrowDown', 'Checks']]) {
      await press(editor, key);
      await expect(editor.panel.getByLabel('Sentence')).toHaveValue(sentence);
      await expect(connections).toBeFocused();
    }
    await press(editor, 'Escape');
    await expect(editor.panel).toBeHidden();
    await expect(editor.box(from)).toBeFocused();
    await expect(editor.drawing.locator('.focus-ring')).toHaveCount(1);
  });

test('a press on the margin around the button of the list keeps the list and its focus', { tag: '@browsers' }, async ({ editor }) => {
  await editor.open(LINKS);
  await openList(editor, 'Api');
  const g = await editor.page.locator('#linked-group').boundingBox();
  // under the button, and beside it
  for (const [x, y] of [[g.width / 2, g.height - 3], [3, g.height - 20]]) {
    await editor.page.mouse.click(g.x + x, g.y + y);
    await expect(list(editor)).toBeVisible();
    await expect(list(editor)).toBeFocused();
  }
  await press(editor, 'Escape');
  await expect(editor.box('Api')).toBeFocused();
});
