// The autocomplete of the code panel: the list of what fits, asked for with a key, and the templates of Tab.
import { test, expect, cli, newFolder } from '../../helpers.js';
import fs from 'node:fs';
import path from 'node:path';

const S = `u = person "Customer"
shop = system "Shop" {
  api = service "Shop API"
  db = database "Shop DB"
}
bank = external "Bank"
`;

// the text with the cursor where the | is
async function at(editor, text) {
  const i = text.indexOf('|');
  await editor.write(text.slice(0, i) + text.slice(i + 1));
  await editor.code.evaluate((s, i) => {
    s.focus();
    s.setSelectionRange(i, i);
  }, i);
}

const list = e => e.page.getByRole('listbox', { name: 'Suggestions' });
const options = e => list(e).getByRole('option');
const inserts = e => list(e).locator('b').allTextContents();
const press = async (e, ...keys) => {
  for (const k of keys) await e.page.keyboard.press(k);
};
const type = (e, text) => e.page.keyboard.type(text);
const selected = e => e.code.evaluate(s => s.value.slice(s.selectionStart, s.selectionEnd));

function valid(text, about) {
  const file = path.join(newFolder(), 'm.arc');
  fs.writeFileSync(file, text);
  const r = cli(file, '--json');
  expect(r.stderr, about).toBe('');
  expect(r.status, about).toBe(0);
}

test('Ctrl+Space and Alt+Esc open what fits at each place', async ({ editor }) => {
  await editor.open(S);
  const open = async (text, key = 'Control+Space') => {
    await at(editor, text);
    await press(editor, key);
  };
  await open(S + 'x = |');
  await expect(list(editor)).toBeVisible();
  expect(await inserts(editor)).toEqual(expect.arrayContaining(['person', 'service', 'cloudrun', 'lambda']));
  await expect(options(editor).filter({ hasText: 'cloudrun' })).toContainText('Cloud Run: runs a container');

  await open(S + 'u -> |', 'Alt+Escape');
  expect(await inserts(editor)).toEqual(['shop', 'shop.api', 'shop.db', 'bank']);
  await open(S + 'bank above |');
  expect(await inserts(editor)).toEqual(['u', 'shop']);
  await open(S + 'bank above u, |');
  expect(await inserts(editor)).toEqual(['shop']);
  // inside the system, its boxes by their names
  await open(S.replace('"Shop DB"', '"Shop DB"\n  api -> |'));
  expect(await inserts(editor)).toEqual(['u', 'shop', 'db', 'bank']);

  await open(S + '|');
  expect((await inserts(editor)).slice(0, 4)).toEqual(['title', 'direction', '//', 'u']);
  await open(S.replace('"Shop DB"', '"Shop DB"\n  |'));
  expect((await inserts(editor)).slice(0, 4)).toEqual(['direction', 'metadata', '}', '//']);
  await open(S.replace('"Shop DB"', '"Shop DB"\n  metadata {\n    |\n  }'));
  expect(await inserts(editor)).toEqual(['}']);
  await open(S + 'direction |');
  expect(await inserts(editor)).toEqual(['horizontal', 'vertical']);
  await open(S + 'u |');
  expect(await inserts(editor)).toEqual(['->', '-->', 'above', 'below', 'left-of', 'right-of']);
  await open(S + 'shop below u |');
  expect(await inserts(editor)).toEqual(['own-column']);
  await open(S + 'x = service "X" |');
  expect(await inserts(editor)).toEqual(['{']);

  // nothing inside a text or a comment, or where only a text fits
  for (const text of ['title "|', 'x = service "a |b"', '// see |', 'u -> bank "|', 'title |', 'x = service |']) {
    await open(S + text);
    await expect(list(editor), text).toBeHidden();
  }
});

test('the types are listed with the ones of no cloud first, and then AWS, Azure and GCP', async ({ editor }) => {
  await editor.open('');
  await at(editor, 'a = |');
  await press(editor, 'Control+Space');
  await expect(list(editor)).toBeVisible();
  const kinds = await inserts(editor),
    places = ['person', 'ai', 'elb', 'sagemaker', 'azurelb', 'foundry', 'loadbalancer', 'agentplatform'].map(k => kinds.indexOf(k));
  expect(places[0]).toBe(0);
  expect(places).toEqual([...places].sort((a, b) => a - b));
});

test('every option of every list, once chosen, gives a valid model', async ({ editor }) => {
  // each option starts the command line once
  test.slow();
  const inside = line => S.replace('"Shop DB"', '"Shop DB"\n  ' + line),
    // what is still missing in the line after a word of the list
    rest = { '=': ' service "N"', '->': ' bank', '-->': ' bank', title: ' "T"', direction: ' vertical', '//': ' note', metadata: ' {\n}', '{': '\n}' },
    // [the text with the cursor, the options, or null to only go through them]
    places = [
      [S + 'u -> |', ['shop', 'shop.api', 'shop.db', 'bank']],
      [inside('api -> |'), ['u', 'shop', 'db', 'bank']],
      [S + 'bank above |', ['u', 'shop']],
      [S + 'bank above u, |', ['shop']],
      // a box of the block goes only by the others of the block; one from outside, by any
      [inside('api above |'), ['db']],
      [inside('bank above |'), ['u', 'api', 'db']],
      [inside('bank above u, |'), ['api', 'db']],
      // what already follows the box would close a circle
      [S + 'u below shop\nshop right-of bank\nbank above |', []],
      [S + 'u below shop\nshop right-of |', ['bank']],
      // one position for each box, and none for a box of another level
      [S + 'u below shop\nu left-of |', []],
      [S + 'shop.api above |', []],
      [inside('shop above |'), []],
      [S + 'shop.api |', ['->', '-->']],
      [S + 'n |', null],
      [S + 'bank |', null],
      [S + 'direction |', null],
      [S + 'shop below u |', null],
      [S + 'x = service "X" |', null],
      [S + '|', null],
      [inside('|'), null],
    ];
  await editor.open(S);
  for (const [text, expected] of places) {
    const list = async () => {
      // without the wait for the drawing: the list reads only the text
      const i = text.indexOf('|');
      await editor.code.fill(text.slice(0, i) + text.slice(i + 1));
      await editor.code.evaluate((s, i) => s.setSelectionRange(i, i), i);
      await press(editor, 'Control+Space');
      return inserts(editor);
    };
    const names = await list();
    if (expected) expect(names, text).toEqual(expected);
    else expect(names.length, text).toBeGreaterThan(0);
    for (const [i, name] of names.entries()) {
      if (i) await list();
      await options(editor).nth(i).click();
      const line = text.split('|')[0].split('\n').pop().trim();
      let end = rest[name] || '';
      if (/^(above|below|left-of|right-of)$/.test(name)) end = ' u';
      // a box alone at the start of a line is one end of a connection
      else if (!line && !end && name !== '}') end = ' -> bank';
      // not to itself, which the command line gives notice of
      if ((line || name) === 'bank') end = end.replace(/bank$/, 'u');
      // a name that no box has is only being declared
      let written = await editor.text();
      const cursor = await editor.code.evaluate(s => s.selectionStart);
      written = written.slice(0, cursor) + end + written.slice(cursor);
      if (line === 'n' && name !== '=') written = 'n = service "N"\n' + written;
      // the } that is chosen closes the block, in the place of the one that was there
      if (name === '}') written = written.replace(/\}\n\}/, '}');
      valid(written, `${text} : ${name}`);
    }
  }
  // the kinds are many: each one in a line of the same model
  await at(editor, 'x = |');
  await press(editor, 'Control+Space');
  valid((await inserts(editor)).map((kind, i) => `x${i} = ${kind} "X"`).join('\n'));
});

test('the list filters while typing, never opens by itself, and is walked and chosen with the keys', async ({ editor }) => {
  await editor.open(S);
  await at(editor, S + '|');
  await type(editor, 'x = data');
  await expect(list(editor)).toBeHidden();
  await press(editor, 'Control+Space');
  expect(await inserts(editor)).toContain('database');
  await type(editor, 'f');
  expect(await inserts(editor)).toEqual(['dataflow']);
  await press(editor, 'Backspace');
  expect((await inserts(editor))[0]).toMatch(/^data/);
  // the focus stays in the code, and the marked option is told to a screen reader
  const first = (await options(editor).first().getAttribute('id'));
  await expect(editor.code).toBeFocused();
  await expect(editor.code).toHaveAttribute('aria-activedescendant', first);
  await expect(editor.code).toHaveAttribute('aria-controls', 'complete');
  await press(editor, 'ArrowDown');
  await expect(options(editor).nth(1)).toHaveAttribute('aria-selected', 'true');
  await press(editor, 'ArrowUp', 'ArrowUp');
  await expect(options(editor).last()).toHaveAttribute('aria-selected', 'true');
  await press(editor, 'Escape');
  await expect(list(editor)).toBeHidden();
  await expect(editor.code).not.toHaveAttribute('aria-activedescendant');
  await expect(editor.code).toBeFocused();

  // Enter, Tab and a click choose
  await press(editor, 'Control+Space', 'Enter');
  expect(await editor.text()).toContain('x = database');
  expect((await editor.text()).endsWith('database')).toBe(true);
  await at(editor, S + 'u -> |');
  await press(editor, 'Control+Space', 'ArrowDown', 'Tab');
  expect((await editor.text()).endsWith('u -> shop.api')).toBe(true);
  await expect(editor.code).toBeFocused();
  await at(editor, S + 'u ->|');
  await press(editor, 'Control+Space');
  await options(editor).filter({ hasText: 'Bank' }).click();
  expect((await editor.text()).endsWith('u -> bank')).toBe(true);
  await expect(list(editor)).toBeHidden();

  // on an indented line, Enter chooses and does not break the line
  const inside = S.replace('"Shop DB"', '"Shop DB"\n  api -> |');
  await at(editor, inside);
  await press(editor, 'Control+Space', 'Enter');
  expect(await editor.text()).toBe(inside.replace('|', 'u'));

  // another place of the text closes it, and so does leaving the field
  await at(editor, S + 'x = |');
  await press(editor, 'Control+Space');
  await type(editor, 'service ');
  await expect(list(editor)).toBeHidden();
  await at(editor, S + 'x = |');
  await press(editor, 'Control+Space', 'ArrowLeft');
  await expect(list(editor)).toBeHidden();
});

test('each choice is one step of undo, apart from what was typed', async ({ editor }) => {
  await editor.open(S);
  await at(editor, S + '|');
  await type(editor, 'x = serv');
  await press(editor, 'Control+Space', 'Enter');
  await type(editor, ' "X"');
  await editor.page.waitForTimeout(300);
  const typed = S + 'x = service "X"';
  expect(await editor.text()).toBe(typed);
  await press(editor, 'Control+z');
  expect(await editor.text()).toBe(S + 'x = service');
  await press(editor, 'Control+z');
  expect(await editor.text()).toBe(S + 'x = serv');
});

test('the templates of Tab write valid models, and Tab goes through their texts and then indents', async ({ editor }) => {
  await editor.open(S);
  await at(editor, S + '|');
  await type(editor, 'sys');
  await press(editor, 'Tab');
  // store, api and db are free only for "store"
  const sys = 'store = system "System" {\n  api2 = service "Service"\n  db2 = database "Database"\n\n  api2 -> db2 "Reads and writes in the" "JDBC"\n}';
  expect(await editor.text()).toBe(S + sys);
  valid(await editor.text());
  expect(await selected(editor)).toBe('System');
  await type(editor, 'Payments');
  await press(editor, 'Tab');
  expect(await selected(editor)).toBe('Service');
  await press(editor, 'Tab');
  expect(await selected(editor)).toBe('Database');
  await press(editor, 'Tab', 'Tab');
  expect(await selected(editor)).toBe('JDBC');
  await expect(editor.code).toBeFocused();
  await press(editor, 'Tab');
  await expect(editor.code).toBeFocused();
  expect(await selected(editor)).toBe('JDBC');
  expect(await editor.text()).toContain('\n    api2 -> db2 ');

  // one step for the indent and one for the template
  await press(editor, 'Control+z', 'Control+z');
  expect(await editor.text()).toBe(S + sys);
  await press(editor, 'Control+z');
  expect(await editor.text()).toBe(S + 'sys');
});

test('templates inside braces: indented, with free names and valid', async ({ editor }) => {
  const text = S.replace('"Shop DB"', '"Shop DB"\n  |');
  await editor.open(S);
  for (const [name, written] of [
    ['svc', '  api2 = service "Service" "What it does" "Technology"'],
    ['link', '  api -> db "Sentence that links the two" "Protocol"'],
    ['metadata', '  metadata {\n    owner: "Team"\n  }'],
    ['sys', '  store = system "System" {\n    api2 = service "Service"\n    db2 = database "Database"\n\n    api2 -> db2 "Reads and writes in the" "JDBC"\n  }'],
  ]) {
    await at(editor, text);
    await type(editor, name);
    await press(editor, 'Tab');
    expect(await editor.text(), name).toBe(S.replace('"Shop DB"', '"Shop DB"\n' + written));
    valid(await editor.text());
  }
});

test('the connection starts with two boxes, to be changed with Tab and the list', async ({ editor }) => {
  await editor.open(S);
  await at(editor, S + '|');
  await type(editor, 'link');
  await press(editor, 'Tab');
  expect(await editor.text()).toBe(S + 'u -> shop "Sentence that links the two" "Protocol"');
  expect(await selected(editor)).toBe('u');
  await press(editor, 'Tab');
  expect(await selected(editor)).toBe('shop');
  await press(editor, 'Control+Space');
  await options(editor).filter({ hasText: 'Bank' }).click();
  await press(editor, 'Tab');
  expect(await selected(editor)).toBe('Sentence that links the two');
  await type(editor, 'Pays');
  await press(editor, 'Tab');
  await type(editor, 'HTTPS');
  await editor.page.waitForTimeout(300);
  expect(await editor.text()).toBe(S + 'u -> bank "Pays" "HTTPS"');
});

test('in every other case Tab indents, and Shift+Tab takes the indentation out', async ({ editor }) => {
  await editor.open(S);
  for (const text of ['|', 'u = person "A"\n|', 'sys |', 'x = sys|', '// sys|', 'sys| x', 'metadata|', 'api = service "A" {\n  metadata {\n    sys|\n  }\n}', 'a = system "A" {\n  metadata {\n  }\n  metadata|\n}', 'Sys|']) {
    await at(editor, text);
    await press(editor, 'Tab');
    await expect(editor.code, text).toBeFocused();
    expect(await editor.text(), text).toBe(text.replace('|', '  '));
  }
  // Shift+Tab, Esc or a click elsewhere in the text end a template: the next Tab indents, not going to its next text
  const block = 'api = service "Service" "What it does" "Technology"';
  for (const [name, keys, text, picked] of [
    ['Shift+Tab', ['Shift+Tab', 'Tab'], '  ' + block, 'Service'],
    ['Esc and another key', ['Escape', 'ArrowLeft', 'Tab'], block.replace('"Service"', '"  Service"'), ''],
    ['a click elsewhere', [() => editor.code.evaluate(s => s.setSelectionRange(0, 0)), 'Tab'], '  ' + block, ''],
  ]) {
    await at(editor, '|');
    await type(editor, 'svc');
    await press(editor, 'Tab');
    for (const k of keys) await (typeof k === 'string' ? press(editor, k) : k());
    expect(await editor.text(), name).toBe(text);
    expect(await selected(editor), name).toBe(picked);
    await expect(editor.code, name).toBeFocused();
  }
});

for (const theme of ['light', 'dark'])
  for (const viewport of [
    { width: 1440, height: 900 },
    { width: 390, height: 700 },
  ])
    test(`the list is by the cursor and inside the window, ${theme} at ${viewport.width}`, async ({ editor }) => {
      await editor.page.setViewportSize(viewport);
      await editor.open(S);
      if (theme === 'dark') await editor.page.locator('#theme').click();
      for (const text of [S + 'x = |', S + '\n'.repeat(40) + 'x = |', S + ' '.repeat(45) + 'u -> |']) {
        await at(editor, text);
        await press(editor, 'Control+Space');
        const box = await list(editor).boundingBox(),
          code = await editor.code.boundingBox();
        expect(box.x).toBeGreaterThanOrEqual(0);
        expect(box.y).toBeGreaterThanOrEqual(0);
        expect(box.x + box.width).toBeLessThanOrEqual(viewport.width);
        expect(box.y + box.height).toBeLessThanOrEqual(viewport.height);
        expect(box.height).toBeGreaterThan(40);
        expect(box.y).toBeLessThan(code.y + code.height + 30);
        if (process.env.SHOTS)
          await editor.page.screenshot({ path: path.join(process.env.SHOTS, `${theme}-${viewport.width}-${text.length}.png`) });
        await press(editor, 'Escape');
      }
    });
