// The cursor of the code through undo, redo and every action that replaces the text.
import { test, expect, model } from '../../helpers.js';

const LONG =
  'title "Long"\n' +
  Array.from({ length: 60 }, (_, i) => `b${i} = web "Box ${i}"`).join('\n') +
  '\n';

const offsetAt = (text, line, col = 0) => {
  const lines = text.split('\n');
  let at = 0;
  for (let i = 0; i < line; i++) at += lines[i].length + 1;
  return at + col;
};

const caret = e =>
  e.code.evaluate(s => {
    const line = s.value.slice(0, s.selectionStart).split('\n').length - 1;
    const div = document.querySelector('#highlight').children[line];
    const top = div?.offsetTop ?? 0,
      bottom = top + (div?.offsetHeight ?? 0);
    return {
      start: s.selectionStart,
      end: s.selectionEnd,
      line,
      scrollTop: s.scrollTop,
      clientHeight: s.clientHeight,
      visible: !!div && top >= s.scrollTop && bottom <= s.scrollTop + s.clientHeight,
    };
  });

const setCaret = (e, index, { line, margin = 100, scrollTop } = {}) =>
  e.code.evaluate(
    (s, o) => {
      s.focus();
      s.setSelectionRange(o.index, o.index);
      if (o.scrollTop !== undefined) s.scrollTop = o.scrollTop;
      else if (o.line !== undefined) {
        const div = document.querySelector('#highlight').children[o.line];
        s.scrollTop = Math.max(0, div.offsetTop - o.margin);
      }
      s.dispatchEvent(new Event('scroll'));
    },
    { index, ...{ line, margin, scrollTop } },
  );

const typeAtEndOfLine = async (e, text, line, insert) => {
  const at = offsetAt(text, line, text.split('\n')[line].length);
  await setCaret(e, at, { line });
  await e.page.keyboard.type(insert);
  await e.waitDrawing();
  return {
    at,
    changed: text.slice(0, at) + insert + text.slice(at),
    before: await caret(e),
  };
};

test(
  'undo and redo with the focus in the code put the cursor at the end of the change and reveal it only when needed',
  { tag: '@browsers' },
  async ({ editor }) => {
    await editor.open(LONG);
    // a separate step of Undo for the typing below
    await editor.page.waitForTimeout(950);
    const line = 35,
      insert = '  // note',
      { at, changed, before } = await typeAtEndOfLine(editor, LONG, line, insert);
    expect(await editor.text()).toBe(changed);
    expect(before.visible).toBe(true);

    // the line stays where it is: the scroll does not move
    await editor.page.keyboard.press('Control+z');
    expect(await editor.text()).toBe(LONG);
    await expect(editor.code).toBeFocused();
    let c = await caret(editor);
    expect(c.start).toBe(at);
    expect(c.end).toBe(at);
    expect(c.visible).toBe(true);
    expect(c.scrollTop).toBe(before.scrollTop);

    await editor.page.keyboard.press('Control+Shift+Z');
    expect(await editor.text()).toBe(changed);
    await expect(editor.code).toBeFocused();
    c = await caret(editor);
    expect(c.start).toBe(at + insert.length);
    expect(c.end).toBe(at + insert.length);
    expect(c.visible).toBe(true);
    expect(c.scrollTop).toBe(before.scrollTop);

    // Ctrl+Y redoes too
    await editor.page.keyboard.press('Control+z');
    await editor.page.keyboard.press('Control+y');
    expect(await editor.text()).toBe(changed);
    c = await caret(editor);
    expect(c.start).toBe(at + insert.length);

    // the line is out of view: undo brings it to the screen
    await editor.page.keyboard.press('Control+z');
    expect(await editor.text()).toBe(LONG);
    await editor.code.evaluate(s => {
      s.scrollTop = 0;
      s.dispatchEvent(new Event('scroll'));
    });
    expect((await caret(editor)).visible).toBe(false);
    await editor.page.keyboard.press('Control+y');
    expect(await editor.text()).toBe(changed);
    c = await caret(editor);
    expect(c.start).toBe(at + insert.length);
    expect(c.visible).toBe(true);
    expect(c.scrollTop).toBeGreaterThan(0);
  },
);

test('the buttons of undo and redo keep the focus and the cursor in the code', { tag: '@browsers' }, async ({ editor }) => {
  await editor.open(LONG);
  await editor.page.waitForTimeout(950);
  const line = 35,
    insert = '  // note',
    { at, changed, before } = await typeAtEndOfLine(editor, LONG, line, insert);

  await editor.button('Undo').click();
  expect(await editor.text()).toBe(LONG);
  await expect(editor.code).toBeFocused();
  let c = await caret(editor);
  expect(c.start).toBe(at);
  expect(c.end).toBe(at);
  expect(c.visible).toBe(true);
  expect(c.scrollTop).toBe(before.scrollTop);

  await editor.button('Redo').click();
  expect(await editor.text()).toBe(changed);
  await expect(editor.code).toBeFocused();
  c = await caret(editor);
  expect(c.start).toBe(at + insert.length);
  expect(c.end).toBe(at + insert.length);
  expect(c.visible).toBe(true);
  expect(c.scrollTop).toBe(before.scrollTop);
});

test(
  'with the focus in the drawing, undo and redo keep the focus and the cursor at the same point of the text when lines enter or leave above it',
  { tag: '@browsers' },
  async ({ editor }) => {
    await editor.open(LONG);
    await editor.page.waitForTimeout(950);
    const prefix = '// one\n// two\n',
      shifted = prefix + LONG;
    await editor.code.fill(shifted);
    await editor.waitDrawing();
    expect(await editor.text()).toBe(shifted);

    const line = 40,
      col = 6,
      shiftedAt = offsetAt(shifted, line + 2, col),
      originalAt = offsetAt(LONG, line, col);
    await editor.code.evaluate((s, at) => {
      s.focus();
      s.setSelectionRange(at, at);
    }, shiftedAt);
    await editor.drawing.focus();
    await expect(editor.drawing).toBeFocused();

    // Ctrl+Z takes the two lines out above the cursor
    await editor.page.keyboard.press('Control+z');
    expect(await editor.text()).toBe(LONG);
    await expect(editor.drawing).toBeFocused();
    let c = await caret(editor);
    expect(c.start).toBe(originalAt);
    expect(c.end).toBe(originalAt);

    // the button of Redo puts them back and does not take the focus to the code
    await editor.button('Redo').click();
    expect(await editor.text()).toBe(shifted);
    await expect(editor.drawing).toBeFocused();
    c = await caret(editor);
    expect(c.start).toBe(shiftedAt);
    expect(c.end).toBe(shiftedAt);

    // the button of Undo also keeps the focus in the drawing and the same point of the text
    await editor.button('Undo').click();
    expect(await editor.text()).toBe(LONG);
    await expect(editor.drawing).toBeFocused();
    c = await caret(editor);
    expect(c.start).toBe(originalAt);
    expect(c.end).toBe(originalAt);

    // Ctrl+Shift+Z redoes from the drawing
    await editor.page.keyboard.press('Control+Shift+Z');
    expect(await editor.text()).toBe(shifted);
    await expect(editor.drawing).toBeFocused();
    c = await caret(editor);
    expect(c.start).toBe(shiftedAt);
    expect(c.end).toBe(shiftedAt);
  },
);

test('undo from a box with the focus keeps the focus and the cursor at the same line and column', async ({ editor }) => {
  await editor.open(LONG);
  await editor.page.waitForTimeout(950);
  const insert = '// before\n',
    changed = insert + LONG;
  await editor.code.fill(changed);
  await editor.waitDrawing();
  const line = 20,
    col = 5,
    changedAt = offsetAt(changed, line + 1, col),
    originalAt = offsetAt(LONG, line, col);
  await editor.code.evaluate((s, at) => {
    s.focus();
    s.setSelectionRange(at, at);
  }, changedAt);
  // a box of the drawing has the focus by the keyboard, not the drawing itself
  await editor.page.getByRole('separator', { name: 'Code panel width' }).focus();
  await editor.page.keyboard.press('Tab');
  const focusedId = await editor.page.evaluate(() => document.activeElement?.dataset?.id);
  expect(focusedId).toBeTruthy();
  await editor.page.keyboard.press('Control+z');
  expect(await editor.text()).toBe(LONG);
  expect(await editor.page.evaluate(() => document.activeElement?.dataset?.id)).toBe(focusedId);
  const c = await caret(editor);
  expect(c.start).toBe(originalAt);
  expect(c.end).toBe(originalAt);
});

test('pasting from the drawing keeps the cursor at the same point of the text', async ({ editor }) => {
  const T = `title "Paste"\na = web "A"\nb = web "B"\n`;
  await editor.open(T);
  const at = offsetAt(T, 1, 4);
  await setCaret(editor, at);
  await editor.page.evaluate(() => document.activeElement.blur());
  await editor.page.evaluate(() => navigator.clipboard.writeText('z = web "Z"\n'));
  await editor.page.keyboard.press('Control+v');
  await expect(editor.toast).toContainText(/pasted/i);
  const text = await editor.text();
  expect(text).not.toBe(T);
  const c = await caret(editor);
  expect(c.start).toBe(at);
  expect(c.end).toBe(at);
  expect(c.start).toBeLessThan(text.length);
});

test('Change cloud keeps the cursor at the same point of the text', async ({ editor }) => {
  const C = `// shop\ntitle "Shop"\napi = cloudrun "API" "Takes orders"\ndb = cloudsql "Orders"\napi -> db "Writes" "SQL"\n`;
  await editor.open(C);
  const at = offsetAt(C, 4, 4);
  await setCaret(editor, at);
  await editor.button('Menu').click();
  await editor.page.locator('#menu-cloud').click();
  await editor.page.locator('#change-cloud-menu').getByRole('menuitem', { name: 'AWS', exact: true }).click();
  await expect(editor.page.locator('#cloud')).toHaveAccessibleName('Toolbar types: AWS');
  const text = await editor.text();
  expect(text).toContain('fargate');
  const c = await caret(editor);
  expect(c.start).toBe(offsetAt(text, 4, 4));
  expect(c.end).toBe(offsetAt(text, 4, 4));
  expect(c.start).toBeLessThan(text.length);
});

test('deleting and adding a box from the drawing keep the cursor at the same point of the text', async ({ editor }) => {
  const T = `title "T"\na = web "A"\nb = web "B"\nc = web "C"\n`;
  await editor.open(T);
  await editor.generic();
  const at = offsetAt(T, 2, 4);
  await setCaret(editor, at);
  await editor.select('A');
  await editor.panel.getByRole('button', { name: 'Delete' }).click();
  expect(await editor.text()).toBe(`title "T"\nb = web "B"\nc = web "C"\n`);
  let c = await caret(editor);
  expect(c.start).toBe(at - 'a = web "A"\n'.length);
  expect(c.end).toBe(c.start);

  await editor.open(T);
  await editor.generic();
  await setCaret(editor, 4);
  await editor.button('Service').click();
  expect(await editor.text()).toContain('service');
  c = await caret(editor);
  expect(c.start).toBe(4);
  expect(c.end).toBe(4);
});

test('connecting two boxes keeps the cursor at the same point of the text', async ({ editor }) => {
  const T = `s = system "S" {\n  a = service "Alpha"\n  b = database "Beta"\n}\n`;
  await editor.open(T);
  await editor.enter('S');
  const at = offsetAt(T, 1, 4);
  await setCaret(editor, at);
  await editor.button('Connect').click();
  for (const title of ['Alpha', 'Beta']) {
    const b = await editor.box(title).boundingBox();
    await editor.page.mouse.click(b.x + 30, b.y + 30);
  }
  await editor.waitDrawing();
  const text = await editor.text();
  expect(text).toContain('a -> b');
  const c = await caret(editor);
  expect(c.start).toBe(at);
  expect(c.end).toBe(at);
  expect(c.start).toBeLessThan(text.length);
});

test('position in the panel and dragging keep the cursor at the same point of the text', async ({ editor }) => {
  const AGENT = model('agent'),
    SYSTEM = 'Always-on agent';
  await editor.open(AGENT);
  await editor.enter(SYSTEM);
  const at = offsetAt(AGENT, 1, 2);
  await setCaret(editor, at);
  await editor.select('Memory');
  await editor.panel.getByLabel(/^Position(?! reference)/).selectOption({ label: 'Below' });
  await editor.panel.getByLabel('Position reference').selectOption({ label: 'Worker' });
  let text = await editor.text();
  expect(text).not.toBe(AGENT);
  let c = await caret(editor);
  expect(c.start).toBe(at);
  expect(c.end).toBe(at);

  await editor.open(AGENT);
  await editor.enter(SYSTEM);
  await setCaret(editor, at);
  const b = await editor.box('Timers').boundingBox();
  await editor.drag(editor.box('Memory'), b.x + b.width / 2, b.y + b.height * 1.9);
  text = await editor.text();
  expect(text).not.toBe(AGENT);
  c = await caret(editor);
  expect(c.start).toBe(at);
  expect(c.end).toBe(at);
  expect(c.start).toBeLessThan(text.length);
});

test('moving a box out of its system keeps the cursor at the same point of the text', async ({ editor }) => {
  const T = `title "Owner"\ns = system "S" {\n  a = web "A"\n  b = web "B"\n}\n`;
  await editor.open(T);
  await editor.enter('S');
  const at = offsetAt(T, 0, 2);
  await setCaret(editor, at);
  const m = await editor.frame(),
    c = await editor.box('B').boundingBox();
  const toast = await editor.drag(editor.box('B'), c.x, m.y + m.height + c.height * 1.2, () => editor.toast.innerText());
  expect(toast).toContain('leaves');
  const text = await editor.text();
  expect(text).not.toBe(T);
  const cur = await caret(editor);
  expect(cur.start).toBe(at);
  expect(cur.end).toBe(at);
  expect(cur.start).toBeLessThan(text.length);
});

test('opening another recent drawing with identical text resets the cursor and scroll', async ({ editor }) => {
  await editor.open(LONG);
  await editor.menu('New');
  await editor.write(LONG);
  await setCaret(editor, offsetAt(LONG, 40, 5), { line: 40 });
  const before = await caret(editor);
  expect(before.start).toBeGreaterThan(0);
  expect(before.scrollTop).toBeGreaterThan(0);

  await editor.menu('Open recent');
  const rows = editor.page.locator('#recent [data-recent]');
  await expect(rows).toHaveCount(2);
  const other = rows.locator(':scope:not([aria-current="true"])');
  await expect(other).toHaveCount(1);
  const id = await other.getAttribute('data-recent');
  await other.click();
  expect(await editor.text()).toBe(LONG);
  const c = await caret(editor);
  expect(c.start).toBe(0);
  expect(c.end).toBe(0);
  expect(c.scrollTop).toBe(0);
  await editor.menu('Open recent');
  await expect(editor.page.locator('#recent [data-recent][aria-current="true"]')).toHaveAttribute('data-recent', id);
});

test('opening an example or a recent drawing leaves the cursor at the start, not at the end', async ({ editor }) => {
  await editor.open(LONG);
  await setCaret(editor, offsetAt(LONG, 20, 3));
  await editor.menu('Examples', 'E-commerce');
  await expect(editor.page.getByRole('heading', { level: 1 })).toHaveText('E-commerce Platform');
  let c = await caret(editor);
  expect(c.start).toBe(0);
  expect(c.end).toBe(0);
  expect(c.scrollTop).toBe(0);

  await editor.write('title "Mine"\na = web "A"\n');
  await setCaret(editor, offsetAt(await editor.text(), 1, 2));
  await editor.menu('New');
  await editor.write('title "Second"\nb = web "B"\n');
  await setCaret(editor, offsetAt(await editor.text(), 1, 2));
  await editor.menu('Open recent', /^Mine/);
  c = await caret(editor);
  expect(c.start).toBe(0);
  expect(c.end).toBe(0);
  expect(c.scrollTop).toBe(0);

  // the drawing that opens with the page also starts with the cursor at the beginning
  await editor.page.reload();
  await expect(editor.page.getByRole('heading', { level: 1 })).toHaveText('Mine');
  c = await caret(editor);
  expect(c.start).toBe(0);
  expect(c.end).toBe(0);
});
