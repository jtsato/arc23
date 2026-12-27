// Formatting the code: the button, the shortcut, the message with an error, one step of undo and the cursor.
import { test, expect } from '../../helpers.js';

const tag = '@browsers';

const MESSY = 'a=system "A"{\n\n\n\n      b = service "B"   // x\n  }\nc = system "C"\na->c   "Uses"';
const TIDY = 'a = system "A" {\n\n  b = service "B" // x\n}\nc = system "C"\na -> c "Uses"';

const put = (editor, from, to = from) =>
  editor.code.evaluate(
    (s, [a, b]) => {
      s.focus();
      s.setSelectionRange(a, b);
    },
    [from, to],
  );
const cursor = editor => editor.code.evaluate(s => s.value.slice(0, s.selectionStart) + '|' + s.value.slice(s.selectionStart));
const press = (editor, key) => editor.page.keyboard.press(key);

test('the button at the top of the code formats it and keeps the focus', { tag }, async ({ editor }) => {
  await editor.open(MESSY);
  const button = editor.button('Format code');
  await expect(button).toHaveAttribute('title', 'Format code (Shift+Alt+F)');
  await expect(button).toHaveText('');
  const [title, box, head] = await Promise.all(
    [editor.page.locator('#code-head b'), button, editor.page.locator('#code-head')].map(l => l.boundingBox()),
  );
  expect(box.x).toBeGreaterThan(title.x + title.width);
  expect(head.x + head.width - (box.x + box.width)).toBeLessThan(20);
  await put(editor, 0);
  await button.click();
  await expect(editor.code).toHaveValue(TIDY);
  await expect(editor.code).toBeFocused();
});

test('the button has its name in Portuguese, and the size of a finger on a narrow screen', async ({ editor, page }) => {
  await page.setViewportSize({ width: 360, height: 700 });
  await editor.open(MESSY);
  await page.evaluate(() => localStorage.setItem('language-v1', 'pt'));
  await page.reload();
  const button = editor.button('Formatar código');
  await expect(button).toHaveAttribute('title', 'Formatar código (Shift+Alt+F)');
  const box = await button.boundingBox();
  expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(40);
  expect(box.x + box.width).toBeLessThanOrEqual(360);
});

test('Shift+Alt+F formats with the focus in the code or in the drawing, not in a field of the properties', { tag }, async ({ editor }) => {
  await editor.open(MESSY);
  await put(editor, 0);
  await press(editor, 'Shift+Alt+KeyF');
  await expect(editor.code).toHaveValue(TIDY);

  await editor.write(MESSY);
  await editor.box('C').focus();
  await press(editor, 'Shift+Alt+KeyF');
  await expect(editor.code).toHaveValue(TIDY);

  // on a Mac, Alt changes the character that the key writes
  await editor.write(MESSY);
  await editor.code.dispatchEvent('keydown', { key: 'Ï', code: 'KeyF', shiftKey: true, altKey: true });
  await expect(editor.code).toHaveValue(TIDY);

  await editor.write(MESSY);
  await editor.select('C');
  await editor.panel.locator('input').first().press('Shift+Alt+KeyF');
  await expect(editor.code).toHaveValue(MESSY);
});

test('with an error nothing is formatted, and a message says the line', { tag }, async ({ editor, page }) => {
  const wrong = 'a=system "A"\nb = what\nc   =   system "C"';
  await editor.open('');
  await editor.load(wrong);
  await put(editor, 0);
  await press(editor, 'Shift+Alt+KeyF');
  await expect(editor.toast).toHaveText('Not formatted: first fix the error on line 2.');
  await expect(editor.code).toHaveValue(wrong);
  await page.evaluate(() => localStorage.setItem('language-v1', 'pt'));
  await page.reload();
  // load looks for the buttons by their English names
  await editor.code.fill(wrong);
  await editor.button('Formatar código').click();
  await expect(editor.toast).toHaveText('Não formatado: antes, corrija o erro da linha 2.');
  await expect(editor.code).toHaveValue(wrong);
});

test('one Ctrl+Z undoes the formatting, and the cursor stays on its line both ways', { tag }, async ({ editor }) => {
  await editor.open(MESSY);
  await put(editor, MESSY.indexOf('"B"'));
  await press(editor, 'Shift+Alt+KeyF');
  expect(await cursor(editor)).toBe(TIDY.replace('"B"', '|"B"'));
  await press(editor, 'Control+z');
  await expect(editor.code).toHaveValue(MESSY);
  expect(await cursor(editor)).toBe(MESSY.replace('"B"', '|"B"'));
  await press(editor, 'Control+Shift+z');
  await expect(editor.code).toHaveValue(TIDY);
  expect(await cursor(editor)).toBe(TIDY.replace('"B"', '|"B"'));
});

test('right after typing, the formatting is one step apart from what was typed', { tag }, async ({ editor }) => {
  await editor.open('');
  await put(editor, 0);
  await editor.page.keyboard.type('x=system "X"');
  await press(editor, 'Shift+Alt+KeyF');
  await expect(editor.code).toHaveValue('x = system "X"');
  await expect(editor.box('X')).toBeVisible();
  await press(editor, 'Control+z');
  await expect(editor.code).toHaveValue('x=system "X"');
});

test('formatting what is formatted already makes no step of undo', { tag }, async ({ editor }) => {
  await editor.open('');
  await editor.write(TIDY);
  const before = await editor.code.inputValue();
  await put(editor, 3);
  // long after the writing, so that a new step would not join it
  await editor.page.waitForTimeout(1000);
  await press(editor, 'Shift+Alt+KeyF');
  await editor.button('Format code').click();
  await expect(editor.code).toHaveValue(before);
  await press(editor, 'Control+z');
  await expect(editor.code).not.toHaveValue(before);
});

test('nothing is formatted while the person types', async ({ editor }) => {
  await editor.open('');
  await put(editor, 0);
  await editor.page.keyboard.type('a=system "A"   \nb=system "B"');
  await editor.waitDrawing();
  await editor.page.waitForTimeout(1000);
  await editor.code.blur();
  await expect(editor.code).toHaveValue('a=system "A"   \nb=system "B"');
});

test('the line of the cursor stays where it is in the panel, and the drawing keeps its zoom', { tag }, async ({ editor, page }) => {
  const text = Array.from({ length: 120 }, (_, i) => `b${i}=system "B${i}"\n\n\n`).join('');
  await editor.open('');
  await editor.load(text);
  const at = text.indexOf('b60=');
  await put(editor, at);
  const place = () =>
    editor.code.evaluate(s => {
      const row = s.value.slice(0, s.selectionStart).split('\n').length - 1;
      return document.querySelector('#highlight').children[row].offsetTop - s.scrollTop;
    });
  await editor.code.evaluate(s => {
    s.scrollTop = document.querySelector('#highlight').children[s.value.slice(0, s.selectionStart).split('\n').length - 1].offsetTop - 100;
  });
  const before = await place();
  await press(editor, 'Control+Equal');
  const view = () => editor.drawing.getAttribute('viewBox');
  await editor.waitDrawing();
  const zoomed = await view();
  await press(editor, 'Shift+Alt+KeyF');
  await editor.waitDrawing();
  expect(await editor.code.inputValue()).toContain('b60 = system');
  expect(Math.abs((await place()) - before)).toBeLessThanOrEqual(1);
  expect(await view()).toBe(zoomed);
});

test('the title typed in the panel names the new box before the button formats', { tag }, async ({ editor }) => {
  await editor.open('a=system "A"');
  await editor.button('System').click();
  const title = editor.panel.getByLabel('Title');
  await title.fill('Payments Hub');
  // in a field, the shortcut does nothing
  await title.press('Shift+Alt+KeyF');
  await expect(title).toBeFocused();
  expect(await editor.text()).toContain('a=system "A"');
  await editor.button('Format code').click();
  await expect(editor.code).toHaveValue('a = system "A"\npaymentsHub = system "Payments Hub"');
});

test('a selection that ends at the start of a line still ends there, and Tab leaves that line', { tag }, async ({ editor }) => {
  await editor.open('a=system "A" {\nb = service "B"\nc = service "C"\n}');
  await put(editor, 0, (await editor.text()).indexOf('c ='));
  await press(editor, 'Shift+Alt+KeyF');
  await press(editor, 'Tab');
  await expect(editor.code).toHaveValue('  a = system "A" {\n    b = service "B"\n  c = service "C"\n}');
});

test('the shortcut on a button of the panel leaves the focus on it', { tag }, async ({ editor }) => {
  await editor.open(TIDY);
  await editor.select('A');
  const close = editor.panel.getByRole('button', { name: 'Close' });
  await close.focus();
  await press(editor, 'Shift+Alt+KeyF');
  await expect(close).toBeFocused();
});
