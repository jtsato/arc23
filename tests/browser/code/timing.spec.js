import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { test, expect, newFolder, TOOL } from '../../helpers.js';

async function open(editor) {
  await editor.open('a = system "A"');
  await editor.page.clock.install();
  await editor.page.clock.pauseAt(await editor.page.evaluate(() => Date.now() + 1000));
}
const run = (editor, ms) => editor.page.clock.runFor(ms);
const errors = editor => editor.page.locator('#highlight > .error');
const line = (editor, n) => editor.page.locator('#highlight > div').nth(n - 1);
// the cursor at a point of the text, as after a click there
const cursorAt = (editor, at) =>
  editor.code.evaluate((el, at) => {
    el.focus();
    el.setSelectionRange(at, at);
    el.dispatchEvent(new Event('select'));
  }, at);
// a new text without taking the focus from where it is
const change = (editor, text) =>
  editor.code.evaluate((el, text) => {
    el.value = text;
    el.dispatchEvent(new Event('input'));
  }, text);
// everything that the status said from now on
const listen = editor =>
  editor.status.evaluate(el => {
    window.said = [];
    new MutationObserver(() => window.said.push(el.textContent)).observe(el, { childList: true, characterData: true, subtree: true });
  });
const said = editor => editor.page.evaluate(() => window.said);
const center = async box => {
  const b = await box.boundingBox();
  return [b.x + b.width / 2, b.y + b.height * 0.3];
};

test('drawing and errors wait independently after typing', async ({ editor }) => {
  await open(editor);
  await editor.code.fill('a = system "B"');
  await run(editor, 249);
  await expect(editor.box('A')).toBeVisible();
  await run(editor, 1);
  await expect(editor.box('B')).toBeVisible();
  await editor.code.fill('a =');
  await run(editor, 499);
  await expect(editor.status).not.toHaveClass(/error/);
  await run(editor, 1);
  await expect(editor.status).toHaveClass(/error/);
  await expect(errors(editor)).toHaveCount(0);
  await editor.code.blur();
  await expect(errors(editor)).toHaveCount(1);
});

test('the line is marked as soon as the cursor leaves it, with the focus still in the code', { tag: '@browsers' }, async ({ editor }) => {
  await open(editor);
  await editor.code.fill('a = system "A"\nbroken');
  await run(editor, 500);
  await expect(editor.status).toHaveClass(/error/);
  await expect(errors(editor)).toHaveCount(0);
  await editor.page.keyboard.press('ArrowUp');
  await expect(errors(editor)).toHaveCount(1);
  await editor.page.keyboard.press('ArrowDown');
  await expect(errors(editor)).toHaveCount(0);
  await editor.code.click({ position: { x: 20, y: 14 } });
  await expect(errors(editor)).toHaveCount(1);
  await expect(editor.code).toBeFocused();
});

test('a persistent error follows its line without repeated live announcements', async ({ editor }) => {
  await open(editor);
  await editor.code.fill('broken\na = system "A"');
  await run(editor, 500);
  await expect(errors(editor)).toHaveCount(1);
  await editor.status.evaluate(el => {
    window.statusChanges = 0;
    new MutationObserver(() => window.statusChanges++).observe(el, { childList: true, characterData: true, subtree: true });
  });
  await editor.code.fill('\nbroken\na = system "A"');
  await expect(errors(editor)).toHaveCount(1);
  await expect(editor.page.locator('#highlight > div').nth(1)).toHaveClass('error');
  await run(editor, 250);
  expect(await editor.page.evaluate(() => window.statusChanges)).toBe(0);
  await editor.code.fill('\nbroken\na = system "AB"');
  await run(editor, 250);
  expect(await editor.page.evaluate(() => window.statusChanges)).toBe(0);
  await run(editor, 250);
  expect(await editor.page.evaluate(() => window.statusChanges)).toBe(1);
  await editor.code.fill('\nbroken\na = system "ABC"');
  await run(editor, 500);
  expect(await editor.page.evaluate(() => window.statusChanges)).toBe(1);
  await editor.code.fill('\na = system "AB"');
  await expect(errors(editor)).toHaveCount(0);
});

test('typing again cancels pending error and drawing updates', async ({ editor }) => {
  await open(editor);
  await editor.code.fill('bad');
  await run(editor, 200);
  await editor.code.fill('a = system "B"');
  await run(editor, 249);
  await expect(editor.box('A')).toBeVisible();
  await run(editor, 1);
  await expect(editor.box('B')).toBeVisible();
  await run(editor, 500);
  await expect(editor.status).not.toHaveClass(/error/);
});


test('cursor movement hides and immediately restores a persistent error', async ({ editor }) => {
  await open(editor);
  await editor.code.fill('broken\na = system "A"');
  await run(editor, 500);
  await expect(errors(editor)).toHaveCount(1);
  await editor.code.evaluate(el => { el.setSelectionRange(0, 0); el.dispatchEvent(new Event('select')); });
  await expect(errors(editor)).toHaveCount(0);
  await editor.code.evaluate(el => { el.setSelectionRange(el.value.length, el.value.length); el.dispatchEvent(new Event('select')); });
  await expect(errors(editor)).toHaveCount(1);
});

test('change cloud checks validity before the error is shown', async ({ editor }) => {
  await open(editor);
  await editor.code.fill('api = cloudrun "API"\nbroken');
  await editor.button('Menu').click();
  await expect(editor.page.locator('#menu-cloud')).toBeDisabled();
  await expect(editor.status).not.toHaveClass(/error/);
});


test('diagram only opens code only after the error wait', async ({ editor }) => {
  await open(editor);
  await editor.page.locator('#screen-diagram').click();
  await editor.code.evaluate(el => { el.value = 'bad'; el.dispatchEvent(new Event('input')); });
  await run(editor, 499);
  await expect(editor.page.locator('#screen-diagram')).toHaveAttribute('aria-pressed', 'true');
  await run(editor, 1);
  await expect(editor.page.locator('#screen-both')).toHaveAttribute('aria-pressed', 'true');
  await expect(editor.status).toHaveClass(/error/);
});

test('download warns of invalid text during the error wait', async ({ editor }) => {
  await open(editor);
  await editor.code.fill('broken');
  await editor.button('Menu').click();
  const downloaded = editor.page.waitForEvent('download');
  await editor.page.locator('#menu-download').click();
  await downloaded;
  await expect(editor.toast).toContainText('error on line 1');
});


test('mark and message go together to another line, after the pause', async ({ editor }) => {
  await open(editor);
  await editor.code.fill('first\nsecond\na = system "A"');
  await run(editor, 500);
  await expect(line(editor, 1)).toHaveClass('error');
  await editor.code.fill('// fixed\nsecond\na = system "A"');
  await expect(errors(editor)).toHaveCount(0);
  await run(editor, 499);
  await expect(errors(editor)).toHaveCount(0);
  await expect(editor.status).toContainText('Line 1');
  await run(editor, 1);
  await expect(line(editor, 2)).toHaveClass('error');
  await expect(errors(editor)).toHaveCount(1);
  await expect(editor.status).toContainText('Line 2');
});


test('a blocked diagram edit does not restart the error wait', async ({ editor }) => {
  await open(editor);
  await editor.generic();
  await editor.code.fill('broken');
  await run(editor, 200);
  await editor.button('Person').click();
  await run(editor, 299);
  await expect(editor.status).not.toHaveClass(/error/);
  await run(editor, 1);
  await expect(editor.status).toHaveClass(/error/);
});

const SIX = 'a = system "A"\nb = system "B"\nc = system "C"\nd = system "D"\ne = system "E"\nbroken';

test('a new error above does not take the mark before the pause', { tag: '@browsers' }, async ({ editor }) => {
  await open(editor);
  await editor.code.fill(SIX);
  await run(editor, 500);
  await cursorAt(editor, 0);
  await expect(line(editor, 6)).toHaveClass('error');
  await editor.page.keyboard.type('wrong');
  await editor.page.keyboard.press('Enter');
  await editor.page.keyboard.press('ArrowUp');
  await expect(line(editor, 7)).toHaveClass('error');
  await run(editor, 499);
  await expect(line(editor, 7)).toHaveClass('error');
  await expect(errors(editor)).toHaveCount(1);
  await expect(editor.status).toContainText('Line 6');
  await run(editor, 1);
  await expect(editor.status).toContainText('Line 1');
  await expect(errors(editor)).toHaveCount(0);
  await editor.page.keyboard.press('ArrowDown');
  await expect(line(editor, 1)).toHaveClass('error');
  await expect(errors(editor)).toHaveCount(1);
});

test('a corrected line never gets the mark of the next error', { tag: '@browsers' }, async ({ editor }) => {
  await open(editor);
  await editor.code.fill('one\ntwo\na = system "A"');
  await run(editor, 500);
  await cursorAt(editor, 0);
  await editor.page.keyboard.type('// ');
  await cursorAt(editor, (await editor.text()).length);
  await expect(errors(editor)).toHaveCount(0);
  await run(editor, 499);
  await expect(errors(editor)).toHaveCount(0);
  await run(editor, 1);
  await expect(line(editor, 2)).toHaveClass('error');
  await expect(errors(editor)).toHaveCount(1);
  await expect(editor.status).toContainText('Line 2');
});

test('a marked line that changed and is still wrong is red as soon as the cursor leaves', async ({ editor }) => {
  await open(editor);
  await editor.code.fill('one\na = system "A"');
  await run(editor, 500);
  await cursorAt(editor, 3);
  await editor.page.keyboard.type('x');
  await run(editor, 100);
  await expect(errors(editor)).toHaveCount(0);
  await editor.page.keyboard.press('ArrowDown');
  await expect(line(editor, 1)).toHaveClass('error');
});

test('writing inside a box still without its closing brace marks no line above', async ({ editor }) => {
  await open(editor);
  await editor.code.fill('a = system "A" {');
  await run(editor, 500);
  await expect(editor.status).toContainText('missing its closing }');
  await editor.page.keyboard.press('Enter');
  await expect(errors(editor)).toHaveCount(0);
  for (const key of 'b = service "B"') {
    await editor.page.keyboard.type(key);
    await run(editor, 60);
    await expect(errors(editor)).toHaveCount(0);
  }
  await editor.page.keyboard.press('Enter');
  await run(editor, 600);
  await expect(errors(editor)).toHaveCount(0);
  await editor.page.keyboard.type('}');
  await expect(editor.status).not.toHaveClass(/error/);
  await run(editor, 250);
  await expect(editor.box('A')).toBeVisible();
  await expect(errors(editor)).toHaveCount(0);
});

for (const [where, at, text, marked] of [
  ['start', 15, 'a = system "A"\n\nbroken\nb = system "B"', 3],
  ['middle', 18, 'a = system "A"\nbro\nken\nb = system "B"', 2],
  ['end', 21, 'a = system "A"\nbroken\n\nb = system "B"', 2],
])
  test(`Enter at the ${where} of the marked line, and undo`, async ({ editor }) => {
    await open(editor);
    await editor.code.fill('a = system "A"\nbroken\nb = system "B"');
    // long enough for Enter to be another step of undo
    await run(editor, 1000);
    await expect(line(editor, 2)).toHaveClass('error');
    await cursorAt(editor, at);
    await editor.page.keyboard.press('Enter');
    expect(await editor.text()).toBe(text);
    await cursorAt(editor, 0);
    await expect(line(editor, marked)).toHaveClass('error');
    await expect(errors(editor)).toHaveCount(1);
    await run(editor, 500);
    await expect(line(editor, marked)).toHaveClass('error');
    await editor.page.keyboard.press('Control+z');
    await cursorAt(editor, 0);
    await expect(line(editor, 2)).toHaveClass('error');
    await expect(errors(editor)).toHaveCount(1);
  });

test('deleting the marked line takes the mark and the message away, and undo brings them back after the pause', async ({ editor }) => {
  await open(editor);
  await editor.code.fill('a = system "A"\nbroken\nb = system "B"');
  await run(editor, 1000);
  await editor.code.fill('a = system "A"\nb = system "B"');
  await expect(errors(editor)).toHaveCount(0);
  await expect(editor.status).toHaveText('');
  await run(editor, 1000);
  await editor.page.keyboard.press('Control+z');
  await cursorAt(editor, 0);
  await run(editor, 499);
  await expect(errors(editor)).toHaveCount(0);
  await run(editor, 1);
  await expect(line(editor, 2)).toHaveClass('error');
});

test('another drawing takes neither the mark nor the message', async ({ editor }) => {
  await open(editor);
  await editor.code.fill('broken\na = system "A"');
  await run(editor, 500);
  await expect(errors(editor)).toHaveCount(1);
  await editor.menu('New');
  await expect(errors(editor)).toHaveCount(0);
  await expect(editor.status).not.toContainText('Line 1');
});

test('each error is said once, however many keys come after it', async ({ editor }) => {
  await open(editor);
  await listen(editor);
  await editor.code.fill('broken\na = system "A"');
  await run(editor, 500);
  for (const key of 'bcdef') {
    await editor.page.keyboard.type(key);
    await run(editor, 120);
  }
  await run(editor, 1000);
  expect(await said(editor)).toHaveLength(1);
});

test('a warning about the colors does not blink while a valid text is typed', async ({ editor }) => {
  const folder = path.join(newFolder(), 'arc23');
  fs.cpSync(TOOL, folder, { recursive: true });
  fs.appendFileSync(path.join(folder, 'colors.js'), "\nCOLORS.roles = { nobody: 'red' };\n");
  await editor.open('a = system "A"', { url: pathToFileURL(path.join(folder, 'editor.html')).href });
  await expect(editor.status).toHaveClass(/error/);
  await listen(editor);
  await editor.code.fill('a = system "AB"');
  await expect(editor.status).toHaveClass(/error/);
  await editor.waitDrawing();
  await expect(editor.box('AB')).toBeVisible();
  expect(await said(editor)).not.toContain('');
});

// What was typed just before is drawn, whatever the person does in the meantime

const TWO = 'a = system "A"\nnew = system "New"';

for (const [name, act] of [
  ['opening the Menu', editor => editor.button('Menu').click()],
  [
    'choosing the open drawing',
    async editor => {
      await editor.menu('Open recent');
      await editor.page.locator('#recent [aria-current="true"]').click();
    },
  ],
  ['redoing with nothing to redo', editor => editor.page.keyboard.press('Control+y')],
  ['opening the search', editor => editor.page.keyboard.press('Control+k')],
])
  test(`${name} does not lose the drawing that was waiting`, async ({ editor }) => {
    await open(editor);
    // the recent drawings only open with another one to go to
    await editor.menu('New');
    await editor.code.fill(TWO);
    await act(editor);
    await run(editor, 250);
    await expect(editor.drawing.locator('.n[data-id="new"]')).toHaveCount(1);
  });

test('New with the text that is already there does not lose the drawing that was waiting', async ({ editor }) => {
  await open(editor);
  await editor.menu('New');
  const blank = await editor.text();
  await editor.code.fill(TWO);
  await run(editor, 250);
  await editor.code.fill(blank);
  await editor.menu('New');
  await run(editor, 250);
  await expect(editor.drawing.locator('.n[data-id="new"]')).toHaveCount(0);
});

test('Clear positions with nothing to arrange does not lose the drawing that was waiting', async ({ editor }) => {
  await open(editor);
  await editor.code.fill('a = system "A"\nb = system "B"\nb below a');
  await run(editor, 250);
  await editor.code.fill(TWO);
  await editor.button('Clear positions').click();
  await run(editor, 250);
  await expect(editor.box('New')).toBeVisible();
});

test('what is typed after an undo is kept by redo', async ({ editor }) => {
  await open(editor);
  await editor.code.fill('a = system "First"');
  await run(editor, 1000);
  await editor.code.fill('a = system "Second"');
  await run(editor, 1000);
  await editor.page.keyboard.press('Control+z');
  await expect(editor.box('First')).toBeVisible();
  await editor.code.fill(TWO);
  await editor.page.keyboard.press('Control+y');
  expect(await editor.text()).toBe(TWO);
  await run(editor, 250);
  await expect(editor.box('New')).toBeVisible();
  await editor.page.keyboard.press('Control+z');
  expect(await editor.text()).toBe('a = system "First"');
});

// Presses and keys on the drawing before what was typed is drawn: each one is for the box or arrow that the person sees

const THREE = 'a = system "A"\nb = system "B"\nc = system "C"\n';

test('two clicks connect the boxes that were clicked, with lines just typed above', { tag: '@browsers' }, async ({ editor }) => {
  await open(editor);
  await editor.code.fill(THREE);
  await run(editor, 250);
  await editor.button('Connect').click();
  await editor.page.mouse.click(...(await center(editor.box('A'))));
  await editor.code.fill('new = system "New"\n' + THREE);
  await editor.page.mouse.click(...(await center(editor.box('C'))));
  expect(await editor.lines(/->/)).toEqual(['a -> c']);
  await expect(editor.box('New')).toBeVisible();
});

test('a connection whose first box was just deleted writes nothing', { tag: '@browsers' }, async ({ editor }) => {
  await open(editor);
  await editor.code.fill(THREE);
  await run(editor, 250);
  await editor.button('Connect').click();
  await editor.page.mouse.click(...(await center(editor.box('A'))));
  const text = 'b = system "B"\nc = system "C"\n';
  await editor.code.fill(text);
  await editor.page.mouse.click(...(await center(editor.box('C'))));
  expect(await editor.text()).toBe(text);
  await expect(editor.panel).toBeHidden();
  await expect(editor.drawing.locator('.mark-link')).toHaveCount(0);
  await expect(editor.toast).toBeHidden();
});

const ARROWS = 'a = system "A"\nb = system "B"\n';
const arrowPoint = (editor, n) =>
  editor.drawing
    .locator('.g')
    .nth(n)
    .locator('.hit-path')
    .evaluate(h => {
      const q = h.getPointAtLength(h.getTotalLength() * 0.2).matrixTransform(h.getScreenCTM());
      return [q.x, q.y];
    });
const label = editor => editor.panel.getByLabel('Sentence');

test('a click on an arrow finds it again after lines were typed or deleted', { tag: '@browsers' }, async ({ editor }) => {
  await open(editor);
  const one = 'a -> b "one"\n',
    two = 'a --> b "two"\n';
  await editor.code.fill(ARROWS + one + two);
  await run(editor, 250);
  await editor.button('Select').click();
  await editor.code.fill('// 1\n// 2\n' + ARROWS + one + two);
  await editor.page.mouse.click(...(await arrowPoint(editor, 1)));
  await expect(label(editor)).toHaveValue('two');

  await editor.code.fill(ARROWS + one + two);
  await run(editor, 250);
  let at = await arrowPoint(editor, 0);
  await editor.code.fill(ARROWS + two);
  await editor.page.mouse.click(...at);
  await expect(editor.panel).toBeHidden();

  await editor.code.fill(ARROWS + one + two);
  await run(editor, 250);
  at = await arrowPoint(editor, 1);
  await editor.code.fill(ARROWS + two);
  await editor.page.mouse.click(...at);
  await expect(label(editor)).toHaveValue('two');
});

test('a box that was just deleted is neither selected nor dragged', async ({ editor }) => {
  await open(editor);
  await editor.code.fill(THREE);
  await run(editor, 250);
  await editor.button('Select').click();
  const text = 'a = system "A"\nc = system "C"\n',
    at = await center(editor.box('B'));
  await editor.code.fill(text);
  await editor.page.mouse.click(...at);
  await expect(editor.panel).toBeHidden();
  await editor.code.fill(THREE);
  await run(editor, 250);
  const [x, y] = await center(editor.box('B'));
  await editor.code.fill(text);
  await editor.page.mouse.move(x, y);
  await editor.page.mouse.down();
  await editor.page.mouse.move(x + 200, y + 150, { steps: 6 });
  await editor.page.mouse.up();
  expect(await editor.text()).toBe(text);
  await expect(editor.panel).toBeHidden();
});

test('a box pressed after another was typed stays under the pointer, and only it moves', async ({ editor }) => {
  await open(editor);
  const linked = THREE + 'a -> b\nb -> c\n';
  await editor.code.fill(linked);
  await run(editor, 250);
  await editor.button('Select').click();
  const [x, y] = await center(editor.box('B')),
    typed = 'new = system "New"\n' + linked + 'c -> new\n';
  await editor.code.fill(typed);
  await editor.page.mouse.move(x, y);
  await editor.page.mouse.down();
  await expect(editor.drawing.locator('.n[data-id="new"]')).toHaveCount(1);
  const now = await center(editor.box('B'));
  expect(Math.abs(now[0] - x)).toBeLessThan(2);
  expect(Math.abs(now[1] - y)).toBeLessThan(2);
  const { width } = await editor.box('B').boundingBox();
  await editor.page.mouse.move(x + width * 1.4, y, { steps: 6 });
  await editor.page.mouse.up();
  const hints = (await editor.hints()).filter(h => !h.startsWith('direction'));
  expect(hints).toHaveLength(1);
  expect(hints[0]).toMatch(/^b /);
});

test('after typing, the end of an arrow moves only that arrow', async ({ editor }) => {
  await open(editor);
  const text = THREE + 'a -> b "one"\nb -> c "two"\n';
  await editor.code.fill(text);
  await run(editor, 250);
  await editor.button('Select').click();
  const at = await arrowPoint(editor, 0);
  await editor.code.fill('// typed\n' + text);
  await editor.page.mouse.click(...at);
  await expect(label(editor)).toHaveValue('one');
  const c = await editor.box('C').boundingBox();
  await editor.drag(editor.drawing.locator('.handle[data-end=b]'), c.x + c.width / 2, c.y + c.height / 2);
  expect(await editor.lines(/->/)).toEqual(['a -> c "one"', 'b -> c "two"']);
});

test('a connection dragged right after typing joins the two boxes on the screen', async ({ editor }) => {
  await open(editor);
  await editor.code.fill(THREE);
  await run(editor, 250);
  await editor.button('Connect').click();
  const [x, y] = await center(editor.box('A'));
  await editor.code.fill('new = system "New"\n' + THREE);
  await editor.page.mouse.move(x, y);
  await editor.page.mouse.down();
  await editor.page.mouse.move(...(await center(editor.box('B'))), { steps: 6 });
  await editor.page.mouse.up();
  expect(await editor.lines(/->/)).toEqual(['a -> b']);
});

test('typing while a box is held ends the drag, and the text stays as typed', async ({ editor }) => {
  await open(editor);
  await editor.code.fill(THREE);
  await run(editor, 250);
  const c = await editor.box('C').boundingBox();
  await editor.drag(editor.box('A'), c.x + c.width / 2, c.y + c.height + 80, undefined, { release: false });
  await expect(editor.drawing.locator('.dragging')).toHaveCount(1);
  const typed = THREE + 'new = system "New"\n';
  await change(editor, typed);
  await expect(editor.drawing.locator('.dragging')).toHaveCount(0);
  await expect(editor.toast).toBeHidden();
  await editor.page.mouse.move(c.x, c.y + c.height + 60, { steps: 3 });
  await editor.page.mouse.up();
  expect(await editor.text()).toBe(typed);
  await run(editor, 250);
  expect(await editor.text()).toBe(typed);
  await expect(editor.box('New')).toBeVisible();
});

for (const key of ['Enter', 'g'])
  test(`${key} on a box that was just deleted does nothing`, async ({ editor }) => {
    await open(editor);
    await editor.code.fill('a = system "A" {\n  x = service "X"\n}\nb = system "B"\na -> b\n');
    await run(editor, 250);
    await editor.box('A').focus();
    await change(editor, 'b = system "B"\n');
    await editor.page.keyboard.press(key);
    expect(await editor.level()).toBe('Overview');
    await expect(editor.page.locator('#linked')).toBeHidden();
    await expect(editor.toast).toBeHidden();
    await expect(editor.box('B')).toBeVisible();
    await expect(editor.box('A')).toHaveCount(0);
  });
