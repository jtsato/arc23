import { test, expect, model } from '../../helpers.js';

const BANK = model('digital-bank'),
  LEDGER = '    ledger = rules "Ledger" "Double-entry bookkeeping"',
  // the box with nothing inside, as it may be written
  FORMS = {
    'with no block': LEDGER,
    'with a comment at the end of the line': LEDGER + '   // the heart of it',
    'with only metadata': LEDGER + ' {\n      metadata {\n        squad: "Core"\n      }\n    }',
  };

// as editor.places(), without the box of the level itself, which is drawn when it has nothing inside
const places = editor =>
  editor.drawing.locator('.n:has(.hit)').evaluateAll(l =>
    Object.fromEntries(
      l.map(n => {
        const r = n.querySelector('.hit');
        return [n.dataset.id, [+r.getAttribute('x'), +r.getAttribute('y')]];
      }),
    ),
  );

const position = editor => editor.panel.getByLabel(/^Position(?! reference)/),
  enter = async (editor, text) => {
    await editor.open(text);
    await editor.enter('Digital Bank');
    await editor.enter('Accounts');
    const above = await places(editor);
    await editor.enter('Ledger');
    return above;
  },
  // what is between the line of the ledger and the box after it, and the rest of the text
  parts = text => {
    const [before, rest] = text.split(/(?=^ {4}ledger = )/m),
      end = rest.indexOf('\n    entries = ');
    return [rest.slice(0, end), before + rest.slice(end)];
  };

for (const [name, form] of Object.entries(FORMS)) {
  const text = BANK.replace(LEDGER, () => form),
    outside = parts(text)[1];

  test(`position from the panel inside a box ${name}, and back to Automatic`, async ({ editor }) => {
    await enter(editor, text);
    const before = await places(editor);
    await editor.select('Entry Repository');
    await position(editor).selectOption({ label: 'Above' });
    await editor.panel.getByLabel('Position reference').selectOption({ label: 'Accounts API' });
    const [inside, rest] = parts(await editor.text());
    expect(inside).toMatch(/\n {6}direction \w+\n {6}entries above api\n {4}\}$/);
    expect(rest).toBe(outside);
    const p = await places(editor);
    expect(p).not.toEqual(before);
    expect(p['bank.accounts.entries'][1]).toBeLessThan(p['bank.accounts.api'][1] - 100);
    await position(editor).selectOption({ label: 'Automatic' });
    expect(await editor.text()).toBe(text);
    expect(await places(editor)).toEqual(before);
  });

  test(`dragging inside a box ${name}, one undo and Auto-arrange`, { tag: '@browsers' }, async ({ editor }) => {
    await enter(editor, text);
    const before = await places(editor),
      b = await editor.box('Accounts API').boundingBox(),
      drag = () =>
        editor.drag(editor.box('Entry Repository'), b.x + b.width / 2, b.y - 12, () => editor.toast.innerText());
    // above the box, and still over the drawing: past the top of the window, Firefox may never see the drop
    expect(b.y - 12).toBeGreaterThan((await editor.page.locator('#canvas').boundingBox()).y);
    expect(await drag()).toMatch(/^Drop: above “Accounts API”/);
    const [inside, rest] = parts(await editor.text());
    expect(inside).toMatch(/\n {6}entries above api/);
    expect(rest).toBe(outside);
    expect(await places(editor)).not.toEqual(before);
    await editor.page.keyboard.press('Control+z');
    expect(await editor.text()).toBe(text);
    await drag();
    expect(await editor.text()).not.toBe(text);
    await editor.autoArrange();
    expect(await editor.text()).toBe(text);
    expect(await places(editor)).toEqual(before);
  });

  test(`the direction of a box ${name} is one line inside it, and the level above stays`, async ({ editor }) => {
    const above = await enter(editor, text),
      before = await places(editor);
    for (let i = 1; i <= 3; i++) {
      await editor.page.locator('#direction').click();
      const [inside, rest] = parts(await editor.text());
      expect(inside.match(/^ {6}direction /gm)).toHaveLength(1);
      expect(rest).toBe(outside);
      if (i % 2) expect(await places(editor)).not.toEqual(before);
      else expect(await places(editor)).toEqual(before);
    }
    await editor.page.getByRole('navigation', { name: 'Levels' }).locator('.level-step', { hasText: 'Accounts' }).click();
    expect(await places(editor)).toEqual(above);
    // a double-click right after a level opens is ignored
    await editor.waitDrawing();
    await editor.enter('Ledger');
    await editor.autoArrange();
    expect(await editor.text()).toBe(text);
  });
}

test('one undo takes the direction and the block of a box with nothing inside away', async ({ editor }) => {
  await enter(editor, BANK);
  await editor.page.locator('#direction').click();
  expect(await editor.text()).not.toBe(BANK);
  await editor.page.keyboard.press('Control+z');
  expect(await editor.text()).toBe(BANK);
});

test('a text with CRLF, whose last line is the box, goes back to how it was', async ({ editor }) => {
  const text = 'title "Shop"\nweb = web "Web"\nstore = database "Store"\nweb -> core "Asks"\ncore -> store "Reads"\ncore = service "Core"';
  await editor.open();
  await editor.load(text.replace(/\n/g, '\r\n'));
  await editor.enter('Core');
  await editor.page.locator('#direction').click();
  expect(await editor.text()).toMatch(/\ncore = service "Core" \{\n {2}direction \w+\n\}$/);
  await editor.autoArrange();
  expect(await editor.text()).toBe(text);
});
