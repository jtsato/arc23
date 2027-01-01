// Details: the inside of a box opens empty, and nothing shows up there by itself.
import { test, expect, model } from '../../helpers.js';

const BASE = `customer = person "Customer"
shop = system "Shop" {
  site = web "Site" "Pages"
  api = service "API" "Receives" "Java" // way in
  db = database "Database"
  site -> api "Calls the" "HTTPS"
  api -> db "Saves in the" "SQL"
}
customer -> shop.site "Buys on the"
`;
const details = editor => editor.panel.getByRole('button', { name: 'Details' }).click();
const hash = editor => new URL(editor.page.url()).hash;

for (const style of ['sketch', 'c4'])
  test(`the level opens empty, with its frame and who connects to it, in ${style}`, async ({ editor }) => {
    await editor.open(BASE, { style });
    await editor.enter('Shop');
    await editor.select('API');
    await details(editor);
    expect(await editor.level()).toBe('Overview > Shop > API');
    expect(hash(editor)).toBe('#n-shop-api');
    expect(await editor.text(), 'nothing was written').toBe(BASE);
    expect(await editor.titles()).toEqual(['API', 'Database', 'Site']);
    await expect(editor.status).toHaveText('Code and diagram change together.');
    await expect(editor.drawing.locator(':scope > rect')).toHaveCount(1);
    const frame = await editor.box('API').boundingBox();
    for (const title of ['Site', 'Database']) {
      const b = await editor.box(title).boundingBox();
      expect(
        b.x > frame.x + frame.width ||
          b.x + b.width < frame.x ||
          b.y > frame.y + frame.height ||
          b.y + b.height < frame.y,
        `${title} is outside the frame`,
      ).toBe(true);
    }
    // it is still open after a reload
    await editor.page.reload();
    expect(await editor.level()).toBe('Overview > Shop > API');
  });

for (const style of ['generic', 'sketch', 'c4'])
  test(`the panel does not offer to arrange contents in ${style}`, async ({ editor }) => {
    await editor.open(`shop = system "Shop" {
  api = system "API" {
    db = database "Database"
    cache = cache "Cache"
    db below cache
  }
}`, { style });
    await editor.enter('Shop');
    await editor.useSelect();
    await editor.box('API').click({ position: { x: 30, y: 30 } });
    await expect(editor.panel.locator('[data-action="arrange"]')).toHaveCount(0);
  });

// opening the inside creates no box that would come back after being deleted
test('what is deleted does not come back, and the level stays open', async ({ editor }) => {
  await editor.open(BASE);
  await editor.generic();
  await editor.enter('Shop');
  await editor.select('API');
  await details(editor);
  await editor.button('Service').click();
  expect(await editor.text()).toContain('"Java" { // way in\n    service = service "Service"\n  }');
  await editor.panel.getByRole('button', { name: 'Delete' }).click();
  expect(await editor.level()).toBe('Overview > Shop > API');
  expect(hash(editor)).toBe('#n-shop-api');
  expect(await editor.titles()).toEqual(['API', 'Database', 'Site']);
  await editor.button('Shop').click();
  expect(await editor.level()).toBe('Overview > Shop');
  await editor.select('API');
  await details(editor);
  expect(await editor.titles()).toEqual(['API', 'Database', 'Site']);
  expect(await editor.lines(/service "Service"/)).toEqual([]);
});

// the address never points to a level that is gone
test('when the open box itself is gone, the level and the address go up together', async ({ editor }) => {
  await editor.open(BASE);
  await editor.enter('Shop');
  await editor.select('API');
  await details(editor);
  await editor.write(
    BASE.split('\n')
      .filter(l => !/api/.test(l))
      .join('\n'),
  );
  expect(await editor.level()).toBe('Overview > Shop');
  expect(hash(editor)).toBe('#n-shop');
});

test('a box dragged to the middle of an empty level goes into it', async ({ editor }) => {
  await editor.open(BASE);
  await editor.hideCode();
  await editor.enter('Shop');
  await editor.select('API');
  await details(editor);
  const f = await editor.frame();
  await editor.drag(editor.box('Database'), f.x + f.width / 2, f.y + f.height / 2);
  await expect(editor.toast).toContainText('“Database” is now in “API”');
  await editor.showCode();
  expect(await editor.text()).toMatch(/api = service [^\n]*\{[^\n]*\n {4}db = database "Database"/);
  expect(await editor.level()).toBe('Overview > Shop > API');
});

test('a system alone in the drawing can be detailed; people and external systems cannot', async ({ editor }) => {
  await editor.open('s = system "Alone"\np = person "Person"\ne = external "Outside"\n');
  await editor.generic();
  for (const title of ['Person', 'Outside']) {
    await editor.select(title);
    await expect(editor.panel.getByRole('button', { name: 'Details' })).toHaveCount(0);
  }
  await editor.select('Alone');
  await details(editor);
  expect(await editor.level()).toBe('Overview > Alone');
  expect(await editor.titles()).toEqual(['Alone']);
  await editor.setStyle('c4');
  await editor.button('Client').click();
  await editor.page.getByRole('menuitem', { name: 'Web' }).click();
  expect(await editor.titles()).toEqual(['Web app']);
});

test('undoing the first box leaves the level empty and open', async ({ editor }) => {
  await editor.open(model('store'));
  await editor.generic();
  await editor.enter('Store on GCP');
  await editor.select('Order topic');
  await details(editor);
  await editor.button('Service').click();
  await editor.undo();
  expect(await editor.level()).toBe('Overview > Store on GCP > Order topic');
  expect(await editor.text()).toBe(model('store'));
});

const ABOUT = `shop = system "Shop" "Sells to people all over the country and ships the orders in two days" "Java"
pay = external "Payments"
shop -> pay "Charges with" "REST"
`;
for (const style of ['Sketch', 'C4 Model', 'C4 Model Classic'])
  test(`the empty level has the frame, its name and what to do until something is inside, in ${style}`, async ({ editor }) => {
    await editor.open(ABOUT, { style: style === 'Sketch' ? 'sketch' : 'c4' });
    await editor.generic();
    await editor.setStyle(style === 'Sketch' ? 'sketch' : style === 'C4 Model Classic' ? 'c4-classic' : 'c4');
    await expect.poll(() => editor.page.evaluate(() => Arc23.editor.state.style)).toBe(style === 'Sketch' ? 'sketch' : style === 'C4 Model Classic' ? 'c4-classic' : 'c4');
    await editor.select('Shop');
    await details(editor);
    await expect(editor.drawing.locator(':scope > rect')).toHaveCount(1);
    const frame = editor.drawing.locator(':scope > rect'),
      written = text =>
        editor.drawing.locator(':scope > text, :scope > g:not(.n, .g) > text, :scope > .level-box text', {
          hasText: text,
        }),
      sentence = 'Add the first element';
    for (const text of ['Shop', sentence, ...(style === 'Sketch' ? [] : ['[Software System: Java]'])]) {
      await expect(written(text)).toHaveCount(1);
      const t = await written(text).boundingBox(),
        f = await frame.boundingBox();
      // in C4 the name of a frame is at its left
      if (text === sentence || style === 'Sketch')
        expect(Math.abs(t.x + t.width / 2 - f.x - f.width / 2), `${text} is in the middle`).toBeLessThan(f.width * 0.05);
      expect(t.y > f.y && t.y + t.height < f.y + f.height, `${text} is in the frame`).toBe(true);
    }
    await expect(written('Sells to people'), 'as in any frame').toHaveCount(0);
    // it is the box of the level, and the only other one is the outer one
    expect(await editor.titles()).toEqual(['Payments', 'Shop']);

    await editor.button('Service').click();
    await expect(editor.drawing.locator(':scope > rect')).toHaveCount(1);
    await expect(written('Shop')).toHaveCount(1);
    await expect(written(sentence)).toHaveCount(0);
    await editor.panel.getByRole('button', { name: 'Delete' }).click();
    await expect(written('Shop')).toHaveCount(1);
    await expect(written(sentence)).toHaveCount(1);
  });

// a click on an empty level shows no outline of the browser around the whole drawing
for (const colors of ['none', 'active'])
  test(`a click never outlines the whole drawing, and the keyboard does, with forced colors ${colors}`, async ({
    editor,
  }) => {
    await editor.page.emulateMedia({ forcedColors: colors });
    await editor.open(ABOUT);
    const outline = () =>
        editor.drawing.evaluate(d => {
          const s = getComputedStyle(d);
          return s.outlineStyle === 'none' ? 'none' : [s.outlineStyle, s.outlineWidth, s.outlineOffset].join(' ');
        }),
      background = async () => {
        const b = await editor.drawing.boundingBox();
        await editor.page.mouse.click(b.x + b.width - 40, b.y + b.height / 2);
        await expect(editor.drawing).toBeFocused();
      };
    for (const level of ['the Overview', 'an empty level']) {
      await background();
      expect(await outline(), `after a click on ${level}`).toBe('none');
      // a key with the focus still there does not bring it
      await editor.page.keyboard.press('Shift');
      expect(await outline(), `after a key on ${level}`).toBe('none');
      // the window loses the focus and gets it back, and the drawing has it all the time
      await editor.drawing.evaluate(d => {
        d.dispatchEvent(new FocusEvent('blur'));
        d.dispatchEvent(new FocusEvent('focus'));
      });
      await editor.page.keyboard.press('Shift');
      expect(await outline(), `after another window on ${level}`).toBe('none');
      if (level === 'the Overview') {
        await editor.generic();
        await editor.select('Shop');
        await details(editor);
      }
    }
    // the focus that the keyboard gives has the outline of the tool, inside the drawing
    await editor.code.focus();
    await editor.page.keyboard.press('Shift');
    await editor.drawing.focus();
    expect(await outline()).toBe('solid 2px -2px');
  });

// The box of an empty level reacts as any box does
const BANK = `bank = system "Bank" {
  api = api "Accounts API"
  ledger = rules "Ledger" "Double-entry bookkeeping"
  entries = repository "Entries"
  api -> ledger "Posts to the"
  ledger -> entries "Stores through the"
}
`;
const inLedger = async (editor, style = 'sketch') => {
  await editor.open(BANK, { style });
  await editor.generic();
  await editor.enter('Bank');
  await editor.select('Ledger');
  await details(editor);
  expect(await editor.level()).toBe('Overview > Bank > Ledger');
};
// a place of the frame with no text, so that the click is on what is not painted
const inside = { position: { x: 30, y: 30 } };
const choose = async editor => {
  await editor.useSelect();
  await editor.box('Ledger').click(inside);
  await expect(editor.panel).toBeVisible();
};
const title = editor => editor.panel.getByLabel('Title');
const chosen = editor => editor.drawing.locator('.mark-selected');

for (const style of ['sketch', 'c4'])
  test(`a click selects the box of an empty level, and its panel edits it, in ${style}`, async ({ editor }) => {
    await inLedger(editor, style);
    await choose(editor);
    await expect(title(editor)).toHaveValue('Ledger');
    await expect(editor.panel.getByLabel('Description')).toHaveValue('Double-entry bookkeeping');
    await expect(editor.panel.getByLabel('Type')).toHaveValue('rules');
    await expect(editor.panel.getByRole('button', { name: 'Details' })).toHaveCount(0);
    await expect(chosen(editor)).toHaveCount(1);
    await expect(editor.page.locator('#highlight .current')).toContainText('ledger = rules');
    // the double click does nothing
    await editor.box('Ledger').dblclick(inside);
    expect(await editor.level()).toBe('Overview > Bank > Ledger');
    await expect(title(editor)).toHaveValue('Ledger');
    // the drawing and the path follow the field, which keeps the focus
    await title(editor).fill('General ledger');
    await expect(editor.box('General ledger')).toHaveCount(1);
    await expect(editor.drawing.locator(':scope > text').first()).toHaveText('General ledger');
    expect(await editor.level()).toBe('Overview > Bank > General ledger');
    await expect(title(editor)).toBeFocused();
    await expect(chosen(editor)).toHaveCount(1);
    expect(await editor.text()).toContain('ledger = rules "General ledger"');
    // Esc clears the selection first, and only then goes up
    await editor.box('General ledger').click(inside);
    await editor.page.keyboard.press('Escape');
    await expect(editor.panel).toBeHidden();
    await expect(chosen(editor)).toHaveCount(0);
    expect(await editor.level()).toBe('Overview > Bank > General ledger');
    await editor.page.keyboard.press('Escape');
    expect(await editor.level()).toBe('Overview > Bank');
  });

test('the box of an empty level is reached and used with the keyboard', async ({ editor }) => {
  await inLedger(editor);
  const page = editor.page,
    ledger = editor.box('Ledger');
  // with the hand, a click does nothing, as on a box with nothing inside
  await editor.useHand();
  await ledger.click(inside);
  await expect(editor.panel).toBeHidden();
  // by Tab, it comes first
  await editor.button('Zoom out').focus();
  await editor.drawing.focus();
  await page.keyboard.press('Tab');
  await expect(ledger).toBeFocused();
  await expect(editor.drawing.locator('.focus-ring')).toHaveCount(1);
  for (const key of ['Enter', 'Space']) {
    await page.keyboard.press(key);
    expect(await editor.level()).toBe('Overview > Bank > Ledger');
    await expect(editor.panel).toBeHidden();
    await expect(editor.toast).not.toContainText('Nothing inside');
  }
  // the arrows of the keyboard go to the neighbors and come back
  await page.keyboard.press('ArrowDown');
  await expect(editor.box('Entries')).toBeFocused();
  await page.keyboard.press('ArrowUp');
  await expect(ledger).toBeFocused();
  await page.keyboard.press('ArrowUp');
  await expect(editor.box('Accounts API')).toBeFocused();
  // it is in the list of G of a neighbor, and has a list of its own
  await page.keyboard.press('g');
  await page.getByRole('option', { name: /Ledger/ }).click();
  await expect(ledger).toBeFocused();
  await page.keyboard.press('g');
  await expect(page.getByRole('option')).toHaveText([/Entries/, /Accounts API/]);
  await page.keyboard.press('Escape');
  await page.keyboard.press('Control+Enter');
  await expect(title(editor)).toHaveValue('Ledger');
  await expect(title(editor)).toBeFocused();
});

test('the box of an empty level is the source or the target of a connection', async ({ editor }) => {
  await inLedger(editor);
  await editor.button('Connect').click();
  await editor.box('Ledger').click(inside);
  await expect(editor.drawing.locator('.mark-link')).toHaveCount(1);
  await editor.box('Accounts API').click();
  expect(await editor.text()).toContain('ledger -> api');
  await editor.button('Connect').click();
  await editor.box('Entries').click();
  await editor.box('Ledger').click(inside);
  expect(await editor.text()).toContain('entries -> ledger');
  // and drawn with a drag
  await editor.button('Connect').click();
  const b = await editor.box('Ledger').boundingBox();
  await editor.page.mouse.move(b.x + 30, b.y + 30);
  await editor.page.mouse.down();
  const to = await editor.box('Entries').boundingBox();
  await editor.page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 5 });
  await editor.page.mouse.up();
  expect((await editor.lines(/^ledger -> entries/)).length).toBe(2);
});

test('the box of an empty level is not dragged, and a rectangle around its middle selects it', async ({ editor }) => {
  await inLedger(editor);
  await editor.useSelect();
  const before = await editor.text(),
    b = await editor.box('Ledger').boundingBox(),
    drag = async (from, to) => {
      await editor.page.mouse.move(...from);
      await editor.page.mouse.down();
      await editor.page.mouse.move(...to, { steps: 6 });
      await editor.page.mouse.up();
    };
  await drag([b.x + 10, b.y + 10], [b.x + b.width * 0.4, b.y + b.height * 0.4]);
  expect(await editor.text()).toBe(before);
  expect((await editor.box('Ledger').boundingBox()).x).toBeCloseTo(b.x, 0);
  await expect(editor.panel).toBeHidden();
  await drag([b.x + 30, b.y + 30], [b.x + b.width * 0.8, b.y + b.height * 0.8]);
  await expect(title(editor)).toHaveValue('Ledger');
  // with another box, as several boxes do
  await editor.box('Entries').click({ modifiers: ['Shift'] });
  await expect(editor.panel).toContainText('2 elements');
  await expect(chosen(editor)).toHaveCount(2);
});

test('deleting the box of an empty level goes up, and one undo brings it back with its connections', async ({
  editor,
}) => {
  await inLedger(editor);
  const before = await editor.text();
  for (const remove of [
    () => editor.panel.getByRole('button', { name: 'Delete' }).click(),
    () => editor.page.keyboard.press('Delete'),
  ]) {
    await choose(editor);
    await remove();
    expect(await editor.level()).toBe('Overview > Bank');
    expect(hash(editor)).toBe('#n-bank');
    expect(await editor.titles()).toEqual(['Accounts API', 'Entries']);
    expect(await editor.text()).not.toContain('ledger');
    await expect(editor.panel).toBeHidden();
    await editor.undo();
    expect(await editor.text()).toBe(before);
    // not by a double click, which the tool ignores when it comes right after another one at the same spot
    await editor.select('Ledger');
    await details(editor);
  }
});

test('with the first box inside, the level has its frame, and its selection ends', async ({ editor }) => {
  await inLedger(editor);
  const page = editor.page,
    frameOnly = async () => {
      await expect(editor.drawing.locator('.level-box')).toHaveCount(0);
      await expect(editor.box('Ledger')).toHaveCount(0);
      await expect(chosen(editor)).toHaveCount(0);
    };
  // by the toolbar: the new box is the selected one
  await choose(editor);
  await editor.button('Service').click();
  await expect(editor.drawing.locator('.level-box')).toHaveCount(0);
  await expect(title(editor)).toHaveValue('Service');
  await expect(chosen(editor)).toHaveCount(1);
  // the last one leaves: it is a box again. Deleted, the drawing has nothing selected
  await editor.panel.getByRole('button', { name: 'Delete' }).click();
  await choose(editor);
  // by redo, after an undo that left the level empty
  await editor.undo();
  await expect(title(editor)).toHaveCount(0);
  await frameOnly();
  await editor.undo();
  await choose(editor);
  await page.keyboard.press('Control+y');
  await frameOnly();
  await expect(editor.panel).toBeHidden();
  // by paste: what was pasted is the selection
  await editor.undo();
  await choose(editor);
  await page.keyboard.press('Control+c');
  await page.keyboard.press('Control+v');
  await expect(editor.drawing.locator('.level-box')).toHaveCount(0);
  await expect(chosen(editor)).toHaveCount(1);
  expect((await editor.lines(/= rules "Ledger"/)).length).toBe(2);
  // by a box from outside dropped on it
  await editor.undo();
  await choose(editor);
  const from = await editor.box('Accounts API').boundingBox(),
    onto = await editor.box('Ledger').boundingBox();
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(onto.x + onto.width / 2, onto.y + onto.height / 2, { steps: 8 });
  await page.mouse.up();
  await frameOnly();
  await expect(editor.panel).toBeHidden();
  // by the code
  await editor.undo();
  await choose(editor);
  await editor.write((await editor.text()).replace('"Double-entry bookkeeping"', '"Books" {\n    x = service "X"\n  }'));
  await expect(editor.panel).toBeHidden();
  await frameOnly();
});

test('in Connect, the first box inside ends a connection that began on the box of the level', async ({ editor }) => {
  await inLedger(editor);
  await editor.button('Connect').click();
  await editor.box('Ledger').click(inside);
  await editor.button('Service').click();
  await expect(editor.drawing.locator('.mark-link')).toHaveCount(0);
});

test('changing the box of an empty level to a type that does not open goes up, still selected', async ({ editor }) => {
  await inLedger(editor);
  await choose(editor);
  await editor.panel.getByLabel('Type').selectOption('external');
  expect(await editor.level()).toBe('Overview > Bank');
  await expect(title(editor)).toHaveValue('Ledger');
  await expect(chosen(editor)).toHaveCount(1);
});
