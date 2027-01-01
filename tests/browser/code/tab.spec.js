// Tab in the code panel: indents and takes the indentation out, leaves the field after Esc, and says so under the code.
import { test, expect } from '../../helpers.js';

const tag = '@browsers';

// the text with the cursor at the |, or with what is between [ and ] selected
async function at(editor, text) {
  const marks = text.includes('[') ? ['[', ']'] : ['|'],
    start = text.indexOf(marks[0]),
    end = marks[1] ? text.indexOf(']') - 1 : start;
  await editor.write(marks.reduce((t, m) => t.replace(m, ''), text));
  await editor.code.evaluate((s, [a, b]) => {
    s.focus();
    s.setSelectionRange(a, b);
  }, [start, end]);
}

// the text and, between [ and ] or at the |, what is selected in it
const marked = editor =>
  editor.code.evaluate(({ value: v, selectionStart: a, selectionEnd: b }) =>
    a === b ? v.slice(0, a) + '|' + v.slice(a) : v.slice(0, a) + '[' + v.slice(a, b) + ']' + v.slice(b),
  );

const press = async (editor, ...keys) => {
  for (const k of keys) await editor.page.keyboard.press(k);
};

const S = 'a = system "A"\nb = system "B"\nc = system "C"';

test('Tab puts two spaces at the cursor and Shift+Tab takes up to two from the line', { tag }, async ({ editor }) => {
  await editor.open('');
  for (const [from, key, to] of [
    ['a = system| "A"', 'Tab', 'a = system  | "A"'],
    ['|', 'Tab', '  |'],
    ['a\n|b', 'Tab', 'a\n  |b'],
    ['a\n    b|c', 'Shift+Tab', 'a\n  b|c'],
    [' b|', 'Shift+Tab', 'b|'],
    ['  |  b', 'Shift+Tab', '|  b'],
    [' | b', 'Shift+Tab', '|b'],
    ['\n  |b', 'Shift+Tab', '\n|b'],
    ['b|', 'Shift+Tab', 'b|'],
  ]) {
    await at(editor, from);
    await press(editor, key);
    expect(await marked(editor), `${key} in ${JSON.stringify(from)}`).toBe(to);
    await expect(editor.code).toBeFocused();
    expect(await editor.text()).not.toContain('\t');
  }
});

test('with a selection, Tab and Shift+Tab move every selected line and keep the selection', { tag }, async ({ editor }) => {
  await editor.open('');
  for (const [from, key, to] of [
    ['a = [system] "A"\nb', 'Tab', '  a = [system] "A"\nb'],
    ['a[a\nbb\nc]c', 'Tab', '  a[a\n  bb\n  c]c'],
    // a selection that starts at the start of a line keeps the new spaces in it, and one that ends there leaves it out
    ['[aa\nbb\n]cc', 'Tab', '[  aa\n  bb\n]cc'],
    ['\n[aa]', 'Tab', '\n[  aa]'],
    ['  a[a\n bb\nc\n   d]d', 'Shift+Tab', 'a[a\nbb\nc\n d]d'],
    [' [ aa\n  bb]', 'Shift+Tab', '[aa\nbb]'],
    ['[aa\nbb]', 'Shift+Tab', '[aa\nbb]'],
  ]) {
    await at(editor, from);
    await press(editor, key);
    expect(await marked(editor), `${key} in ${JSON.stringify(from)}`).toBe(to);
    await expect(editor.code).toBeFocused();
  }
  // the direction of the selection stays
  await at(editor, 'aa\nbb');
  await editor.code.evaluate(s => s.setSelectionRange(1, 4, 'backward'));
  await press(editor, 'Tab');
  expect(await editor.code.evaluate(s => [s.selectionStart, s.selectionEnd, s.selectionDirection])).toEqual([3, 8, 'backward']);
});

test('each indent is one step of undo, apart from what was typed', { tag }, async ({ editor }) => {
  await editor.open('');
  await at(editor, S + '\n|');
  // past the time in which typing joins the change before it
  await editor.page.waitForTimeout(1000);
  await editor.page.keyboard.type('d');
  await press(editor, 'Tab', 'Tab');
  expect(await editor.text()).toBe(S + '\nd    ');
  await editor.page.keyboard.type('e');
  await editor.waitDrawing();
  for (const text of [S + '\nd    ', S + '\nd  ', S + '\nd', S + '\n']) {
    await press(editor, 'Control+z');
    expect(await editor.text()).toBe(text);
  }

  await at(editor, '[' + S + ']');
  await press(editor, 'Tab', 'Tab', 'Shift+Tab');
  const twice = S.replace(/^/gm, '  ');
  expect(await editor.text()).toBe(twice);
  for (const text of [S.replace(/^/gm, '    '), twice, S]) {
    await press(editor, 'Control+z');
    expect(await editor.text()).toBe(text);
  }
  // one that changes nothing is not a step
  await at(editor, 'x = system "X"|');
  await press(editor, 'Shift+Tab', 'Control+z');
  expect(await editor.text()).not.toBe('x = system "X"');
});

test('Esc and then Tab or Shift+Tab leave the field, and Esc counts for the next key only', { tag }, async ({ editor }) => {
  await editor.open('');
  for (const key of ['Tab', 'Shift+Tab']) {
    await at(editor, '  a|');
    await press(editor, 'Escape', key);
    await expect(editor.code, key).not.toBeFocused();
    expect(await editor.text(), key).toBe('  a');
  }
  // any other key in between ends it, and so does leaving the field or a click
  for (const between of [
    () => press(editor, 'ArrowRight'),
    () => press(editor, 'Control+Space', 'Escape'),
    () => editor.code.evaluate(s => (s.blur(), s.focus())),
    () => editor.code.click({ position: { x: 200, y: 100 } }),
  ]) {
    await at(editor, 'dir|');
    await press(editor, 'Escape');
    await between();
    await press(editor, 'Tab');
    await expect(editor.code).toBeFocused();
    expect((await editor.text()).replace('  ', '')).toBe('dir');
  }
  // before the Tab of a template, Esc leaves instead of writing it
  await at(editor, 'svc|');
  await press(editor, 'Escape', 'Tab');
  await expect(editor.code).not.toBeFocused();
  expect(await editor.text()).toBe('svc');
});

test('with the list open, Esc only closes it, Tab chooses and Shift+Tab takes the indentation out', { tag }, async ({ editor }) => {
  await editor.open(S);
  const list = editor.page.getByRole('listbox', { name: 'Suggestions' });
  await at(editor, S + '\n  dir|');
  await press(editor, 'Control+Space');
  await expect(list).toBeVisible();
  await press(editor, 'Escape');
  await expect(list).toBeHidden();
  await press(editor, 'Tab');
  await expect(editor.code).toBeFocused();
  expect(await editor.text()).toBe(S + '\n  dir  ');

  await at(editor, S + '\n  dir|');
  await press(editor, 'Control+Space', 'Tab');
  expect(await editor.text()).toBe(S + '\n  direction');

  await at(editor, S + '\n  dir|');
  await press(editor, 'Control+Space', 'Shift+Tab');
  await expect(list).toBeHidden();
  await expect(editor.code).toBeFocused();
  expect(await editor.text()).toBe(S + '\ndir');
});

test('with a code that scrolls, Tab goes straight to the field and Shift+Tab straight out of it', { tag }, async ({ editor, page }) => {
  await editor.open(Array.from({ length: 80 }, (_, i) => `s${i} = system "S${i}"`).join('\n'));
  // the layer of the colors scrolls with the field, and a browser stops at what scrolls
  expect(await page.locator('#highlight').evaluate(e => e.scrollHeight > e.clientHeight)).toBe(true);
  await page.locator('#format').focus();
  await press(editor, 'Tab');
  await expect(editor.code).toBeFocused();
  await press(editor, 'Escape', 'Shift+Tab');
  await expect(page.locator('#format')).toBeFocused();
});

// the helpers look for the names of the buttons in English: the language is changed after opening
async function openIn(editor, page, locale) {
  await editor.open(S);
  if (locale !== 'pt-BR') return;
  await page.locator('#menu-button').click();
  await page.getByRole('menuitem', { name: 'Preferences' }).click();
  await page.getByRole('menuitemradio', { name: 'Português', exact: true }).click();
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
}

for (const [locale, leave, together] of [
  ['en-US', 'Esc, then Tab, to leave the code', 'Code and diagram change together.'],
  ['pt-BR', 'Esc e Tab para sair do código', 'O código e o diagrama mudam juntos.'],
])
  test.describe(`how to leave the code, in ${locale}`, () => {
    test('is under the code only with the focus in it, and after the message of an error', { tag }, async ({ editor, page }) => {
      await openIn(editor, page, locale);
      const tip = page.locator('#code-tip'),
        replaced = async yes => {
          await expect(editor.status).toHaveText(together);
          await expect(editor.status).toHaveCSS('position', yes ? 'absolute' : 'static');
          await expect(tip).toBeVisible({ visible: yes });
        };
      await expect(editor.code).toHaveAccessibleDescription(leave);
      await editor.code.blur();
      await replaced(false);
      await editor.code.focus();
      await replaced(true);
      await expect(tip).toHaveText(leave);

      await editor.code.fill(S + '\na -> nothing');
      await expect(editor.status).toHaveClass('error');
      await expect(editor.status).toHaveCSS('position', 'static');
      await expect(tip).toBeHidden();
      // Tab does not bring the tip back over the error
      await press(editor, 'Tab');
      await expect(editor.status).toHaveCSS('position', 'static');
      await expect(tip).toBeHidden();
      await editor.code.fill(S);
      await replaced(true);
    });

    test('is in the list of shortcuts', { tag }, async ({ editor, page }) => {
      await openIn(editor, page, locale);
      await editor.code.blur();
      await press(editor, '?');
      await expect(page.locator('#shortcuts-list p').filter({ hasText: leave }).locator('kbd')).toHaveText(['Esc']);
    });
  });

// on touch there is usually no Esc key, so the screen does not speak of it
test.describe('how to leave the code, on touch', () => {
  test.use({ hasTouch: true });
  test('is not shown: the usual message stays with the focus in the code', async ({ editor, page }) => {
    await openIn(editor, page, 'en-US');
    await editor.code.focus();
    await expect(editor.status).toHaveText('Code and diagram change together.');
    await expect(editor.status).toHaveCSS('position', 'static');
    await expect(page.locator('#code-tip')).toBeHidden();
  });
});

test('indenting a long selection does not scroll the code', { tag }, async ({ editor }) => {
  await editor.open('');
  await editor.write(Array.from({ length: 150 }, (_, i) => `n${i} = service "N${i}"`).join('\n'));
  const scroll = () => editor.code.evaluate(s => s.scrollTop),
    // Firefox scrolls to a new selection some frames later, not at once
    settle = () => editor.page.waitForTimeout(100);
  await editor.code.focus();
  await press(editor, 'Control+a');
  await settle();
  await editor.code.evaluate(s => (s.scrollTop = 2000));
  await settle();
  const before = await scroll();
  for (const key of ['Tab', 'Shift+Tab']) {
    await press(editor, key);
    await settle();
    expect(await scroll()).toBe(before);
  }
});

test('code heading aligns with the status text', async ({ editor }) => {
  await editor.open('a = system "A" {\n b = service "B"\n}\n');
  // under the code is the status, or with the focus in it how to leave the field
  for (const [focus, below] of [['blur', '#status'], ['focus', '#code-tip']]) {
    await editor.code[focus]();
    const positions = await editor.page.evaluate(below => ['#code-head b', below].map(s => {
      const e = document.querySelector(s),
        r = e.getBoundingClientRect();
      return r.left + parseFloat(getComputedStyle(e).paddingLeft);
    }), below);
    expect(Math.abs(positions[0] - positions[1]), below).toBeLessThanOrEqual(1);
  }
});
