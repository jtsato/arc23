// The metadata of several boxes at once, in the panel of the selection
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { test, expect, TOOL } from '../../helpers.js';

const url = pathToFileURL(path.join(TOOL, 'editor.html')).href;

const TEXT = `title "Test"

shop = system "Shop" {
  api = service "API" {
    metadata {
      squad: "Payments"  // who answers
      tier: "1"
      tags: "pci", "critical"
    }
  }
  db = database "Database" {
    metadata {
      tier: "1"
      squad: "Data"
    }
  }
  site = web "Site"  // the page

  api -> db "Reads the"
  site -> api "Calls the"
}
`;
// the same keys in the same order
const EQUAL = `shop = system "Shop" {
  api = service "API" {
    metadata {
      squad: "A"
      // of the tier
      tier: "1"
      zone: "a"
    }
  }
  db = database "Database" {
    metadata {
      squad: "B"
      tier: "1"
      zone: "a"
    }
  }
  api -> db "Reads the"
}
`;
const ids = { API: 'shop.api', Database: 'shop.db', Site: 'shop.site' };

const add = async (editor, ...titles) => {
    for (const title of titles) await editor.box(title).click({ ...(await editor.point(title)), modifiers: ['Shift'] });
  },
  open = async (editor, text, ...titles) => {
    await editor.open(text);
    await editor.enter('Shop');
    await editor.select(titles[0]);
    await add(editor, ...titles.slice(1));
    await expect(editor.panel.locator('.what')).toHaveText(`${titles.length} elements`);
  },
  // by the code of the page, as after undo the panel is closed and a click soon after another is a double one
  choose = (page, ...titles) =>
    page.evaluate(ids => Arc23.editor.select(ids.length > 1 ? { type: 'boxes', ids } : { type: 'box', id: ids[0] }), titles.map(t => ids[t] ?? t)),
  // the metadata of each box
  data = (editor, ...titles) =>
    editor.page.evaluate(
      ids => ids.map(id => ({ ...Arc23.parse(Arc23.editor.source.value).nodes.get(id).metadata })),
      titles.map(t => ids[t] ?? t),
    ),
  named = (editor, name) => editor.panel.getByRole('button', { name, exact: true }),
  field = (editor, name) => editor.panel.getByRole('textbox', { name, exact: true }),
  value = editor => editor.panel.locator('.metadata-value'),
  note = editor => editor.panel.locator('.metadata-edit .metadata-note'),
  names = editor => editor.panel.locator('.metadata-summary').evaluateAll(all => all.map(b => b.getAttribute('aria-label'))),
  key = (editor, name) => editor.page.keyboard.press(name);

test('the values of several boxes show together, and typing over "Several values" writes in all, in one undo step', { tag: '@browsers' }, async ({ editor }) => {
  await open(editor, TEXT, 'API', 'Database', 'Site');
  const all = ['API', 'Database', 'Site'];
  // the rest of the panel is the same
  await expect(editor.panel.locator('p').nth(1)).toHaveText('API, Database, Site');
  await expect(named(editor, 'Copy')).toBeVisible();
  await expect(named(editor, 'Delete')).toBeVisible();

  expect(await names(editor)).toEqual(['squad: Several values', 'tier: 1', 'tags: pci, critical']);
  await expect(named(editor, 'tier: 1')).toHaveAccessibleDescription('in 2 of 3 elements');
  await expect(named(editor, 'tags: pci, critical')).toHaveAccessibleDescription('in 1 of 3 elements');
  await expect(named(editor, 'squad: Several values')).toHaveAccessibleDescription('');

  await named(editor, 'Edit squad').click();
  await expect(value(editor)).toHaveCount(1);
  await expect(value(editor)).toBeFocused();
  await expect(value(editor)).toHaveValue('');
  await expect(value(editor)).toHaveAttribute('placeholder', 'Several values');
  await expect(named(editor, 'Add value')).toBeHidden();
  expect(await editor.text()).toBe(TEXT);

  await value(editor).pressSequentially('Co');
  // a long pause in the middle is still the same step
  await editor.page.waitForTimeout(1000);
  await value(editor).pressSequentially('re');
  expect((await data(editor, ...all)).map(m => m.squad)).toEqual(['Core', 'Core', 'Core']);
  expect(await editor.lines(/^squad/)).toEqual(['squad: "Core"  // who answers', 'squad: "Core"', 'squad: "Core"']);
  // from now on it is a value as any other
  await expect(named(editor, 'squad: Core')).toHaveAttribute('aria-expanded', 'true');
  await expect(named(editor, 'Add value')).toBeVisible();
  expect(await value(editor).getAttribute('placeholder')).toBeNull();
  const written = await editor.text();

  await key(editor, 'Control+z');
  expect(await editor.text()).toBe(TEXT);
  await key(editor, 'Control+Shift+z');
  expect(await editor.text()).toBe(written);
});

test('"Several values" changes nothing when it is only opened, passed through, confirmed, cancelled or closed', { tag: '@browsers' }, async ({ editor }) => {
  await open(editor, TEXT, 'API', 'Database', 'Site');
  const again = async () => {
      await choose(editor.page, 'API', 'Database', 'Site');
      await named(editor, 'squad: Several values').click();
      await expect(value(editor)).toBeFocused();
    },
    same = async () => {
      expect(await editor.text()).toBe(TEXT);
      expect(await editor.page.evaluate(() => Arc23.editor.undoStack.at(-1))).toBe(TEXT);
    };
  await again();
  await key(editor, 'Tab');
  await expect(named(editor, 'tier: 1')).toBeFocused();
  await key(editor, 'Shift+Tab');
  await key(editor, 'Shift+Tab');
  await expect(field(editor, 'Key')).toBeFocused();
  await key(editor, 'Tab');
  await same();
  await key(editor, 'Enter');
  await expect(editor.panel).toBeHidden();
  await same();

  await again();
  await field(editor, 'Key').press('Enter');
  await expect(named(editor, 'squad: Several values')).toHaveCount(0);
  await same();

  await again();
  await key(editor, 'Escape');
  await expect(editor.panel).toBeHidden();
  await same();

  // a space is nothing, and the screen drawn again keeps it
  await again();
  await key(editor, 'Space');
  await editor.page.evaluate(() => Arc23.editor.renderPanel());
  await expect(value(editor)).toHaveValue(' ');
  await expect(named(editor, 'squad: Several values')).toHaveCount(1);
  await named(editor, 'Edit squad').click();
  await named(editor, 'Edit squad').click();
  await editor.panel.getByRole('button', { name: 'Close panel' }).click();
  await same();

  // Escape after typing gives each box its own value back. As with one box, closing with the button leaves the row open
  await choose(editor.page, 'API', 'Database', 'Site');
  await value(editor).fill('Core');
  expect(await editor.text()).not.toBe(TEXT);
  await key(editor, 'Escape');
  expect(await editor.text()).toBe(TEXT);
});

test('a key missing in some boxes goes to all when its values change, and only then', async ({ editor }) => {
  await open(editor, TEXT, 'API', 'Database', 'Site');
  await named(editor, 'Edit tier').click();
  await expect(note(editor)).toHaveText('in 2 of 3 elements');
  await expect(value(editor)).toHaveValue('1');
  await key(editor, 'Tab');
  expect(await editor.text()).toBe(TEXT);
  await value(editor).fill('2');
  await expect(note(editor)).toHaveText('');
  expect((await data(editor, 'API', 'Database', 'Site')).map(m => m.tier)).toEqual(['2', '2', '2']);
  // the comment of the line of the box stays after the {
  expect(await editor.lines(/^site = /)).toEqual(['site = web "Site" { // the page']);
  await key(editor, 'Control+z');
  expect(await editor.text()).toBe(TEXT);

  // a list, with the buttons of its values
  await choose(editor.page, 'API', 'Site');
  await named(editor, 'Edit tags').click();
  await named(editor, 'Remove value critical from tags').click();
  expect((await data(editor, 'API', 'Site')).map(m => m.tags)).toEqual(['pci', 'pci']);
  await named(editor, 'Add value').click();
  await field(editor, 'Value 2 of tags').fill('new');
  expect((await data(editor, 'API', 'Database', 'Site')).map(m => m.tags)).toEqual([['pci', 'new'], undefined, ['pci', 'new']]);
  for (let i = 0; i < 3; i++) await key(editor, 'Control+z');
  expect(await editor.text()).toBe(TEXT);
});

test('a key is renamed and deleted in the boxes that have it, and added in all, each in one undo step', { tag: '@browsers' }, async ({ editor }) => {
  await open(editor, TEXT, 'API', 'Database', 'Site');
  const steps = async change => {
    const before = await editor.text();
    await change();
    const after = await editor.text();
    expect(after).not.toBe(before);
    await key(editor, 'Control+z');
    expect(await editor.text()).toBe(before);
    await key(editor, 'Control+Shift+z');
    expect(await editor.text()).toBe(after);
    await key(editor, 'Control+z');
    await choose(editor.page, 'API', 'Database', 'Site');
    return after;
  };

  expect(await steps(async () => {
    await named(editor, 'Edit squad').click();
    await field(editor, 'Key').fill('Área');
    await key(editor, 'Tab');
    await expect(note(editor)).toContainText('Changed to Area');
    await expect(named(editor, 'Area: Several values')).toBeVisible();
    await expect(value(editor)).toHaveAttribute('placeholder', 'Several values');
  })).toBe(TEXT.replaceAll('squad:', 'Area:'));

  expect(await steps(async () => {
    await named(editor, 'Delete squad').click();
    await expect(named(editor, 'tier: 1')).toBeFocused();
  })).toBe(TEXT.replace(/ *squad: .*\n/g, ''));

  // the last one of a box takes its block, and only there
  await steps(async () => {
    await named(editor, 'Delete tier').click();
    await named(editor, 'Delete squad').click();
    expect(await data(editor, 'API', 'Database', 'Site')).toEqual([{ tags: ['pci', 'critical'] }, {}, {}]);
    // two boxes, two keys: two steps
    await key(editor, 'Control+z');
    await choose(editor.page, 'API', 'Database', 'Site');
  });

  await steps(async () => {
    await named(editor, 'Add').click();
    await field(editor, 'Key').fill('owner');
    await key(editor, 'Tab');
    await expect(field(editor, 'Value 1 of owner')).toBeFocused();
    expect((await data(editor, 'API', 'Database', 'Site')).map(m => m.owner)).toEqual(['', '', '']);
  });
  expect(await editor.text()).toBe(TEXT);
});

test('a name that any of the boxes has is a conflict: nothing is written, and it waits for those boxes only', async ({ editor }) => {
  await open(editor, TEXT, 'Database', 'API');
  // only the API has tags
  await named(editor, 'Edit squad').click();
  await field(editor, 'Key').fill('tags');
  await key(editor, 'Tab');
  await expect(note(editor)).toContainText('"tags" is already on line 8');
  await expect(field(editor, 'Key')).toHaveAttribute('aria-invalid', 'true');
  await named(editor, 'Add').click();
  await field(editor, 'Key').fill('tier');
  await key(editor, 'Enter');
  await expect(note(editor)).toContainText('"tier" is already on line');
  await expect(field(editor, 'Key')).toBeFocused();
  expect(await editor.text()).toBe(TEXT);

  // another set, one of the boxes and the same set in another order
  await choose(editor.page, 'API', 'Database', 'Site');
  await expect(editor.panel.locator('.metadata-edit, .metadata-note.error')).toHaveCount(0);
  await choose(editor.page, 'API');
  await expect(editor.panel.locator('.metadata-edit, .metadata-note.error')).toHaveCount(0);
  await choose(editor.page, 'API', 'Database');
  await expect(editor.panel.locator('.metadata-note.error')).toHaveCount(2);

  // the boxes have other paths now
  await editor.write(TEXT.replace('shop =', 'store ='));
  await editor.enter('Shop');
  await choose(editor.page, 'store.api', 'store.db', 'store.site');
  await expect(editor.panel.locator('.metadata-note.error')).toHaveCount(0);
  await choose(editor.page, 'store.db', 'store.api');
  await expect(editor.panel.locator('.metadata-note.error')).toHaveCount(2);

  // the key that waits is open, and is written as soon as the other one goes
  await expect(field(editor, 'Key')).toHaveValue('tags');
  await named(editor, 'Delete tags').click();
  expect(await data(editor, 'store.api', 'store.db')).toEqual([{ tags: 'Payments', tier: '1' }, { tier: '1', tags: 'Data' }]);
});

test('a key that is typed goes to the boxes it was typed for when the selection changes', async ({ editor }) => {
  await open(editor, TEXT, 'API', 'Database');
  await editor.hideCode();
  await named(editor, 'Edit squad').click();
  await field(editor, 'Key').fill('team');
  await add(editor, 'Site');
  await expect(editor.panel.locator('.what')).toHaveText('3 elements');
  expect(await editor.page.evaluate(() => Arc23.editor.source.value)).toBe(TEXT.replaceAll('squad:', 'team:'));
  await expect(editor.panel.locator('.metadata-edit')).toHaveCount(0);

  // a new key with no name waits with its value, when a menu closes the panel
  await named(editor, 'Add').click();
  await value(editor).fill('kept');
  await editor.page.evaluate(() => Arc23.editor.finishPanel());
  await choose(editor.page, 'API', 'Database');
  await expect(editor.panel.locator('.metadata-edit')).toHaveCount(0);
  await choose(editor.page, 'API', 'Database', 'Site');
  await expect(value(editor)).toHaveValue('kept');
});

test('up and down move a key in all the boxes when they have the same keys in the same order, and are off with the reason when not', { tag: '@browsers' }, async ({ editor }) => {
  await open(editor, EQUAL, 'API', 'Database');
  const order = async () => (await data(editor, 'API', 'Database')).map(m => Object.keys(m).join(' ')),
    why = 'The order changes only when all the elements have the same keys in the same order',
    down = named(editor, 'Move squad down');
  await expect(named(editor, 'Move squad up')).toHaveAttribute('aria-disabled', 'true');
  await expect(named(editor, 'Move squad up')).toHaveAttribute('title', 'Move squad up');
  await expect(down).toHaveAttribute('aria-disabled', 'false');
  // the second click of a double one goes on with the same key
  await down.dblclick();
  expect(await order()).toEqual(['tier zone squad', 'tier zone squad']);
  await expect(down).toBeFocused();
  await expect(down).toHaveAttribute('aria-disabled', 'true');
  await key(editor, 'Control+z');
  expect(await order()).toEqual(['tier squad zone', 'tier squad zone']);
  await key(editor, 'Control+z');
  expect(await editor.text()).toBe(EQUAL);
  await key(editor, 'Control+Shift+z');
  expect(await order()).toEqual(['tier squad zone', 'tier squad zone']);

  await editor.write(TEXT);
  await editor.page.evaluate(() => Arc23.editor.goTo('shop'));
  await choose(editor.page, 'API', 'Database');
  for (const button of await editor.panel.locator('.metadata-up, .metadata-down').all()) {
    await expect(button).toHaveAttribute('aria-disabled', 'true');
    await expect(button).toHaveAttribute('title', why);
    await expect(button).toHaveAccessibleDescription(why);
  }
  await down.press('Enter');
  await expect(down).toBeFocused();
  expect(await editor.text()).toBe(TEXT);

  // the last difference goes with what is typed, and they are on at once
  await editor.write(EQUAL.replace('      tier: "1"\n      zone: "a"\n    }\n  }\n  api ->', '      tier: "1"\n    }\n  }\n  api ->'));
  await editor.page.evaluate(() => Arc23.editor.goTo('shop'));
  await choose(editor.page, 'API', 'Database');
  await expect(down).toHaveAttribute('title', why);
  await named(editor, 'Edit zone').click();
  await value(editor).fill('b');
  await expect(down).toHaveAttribute('title', 'Move squad down');
  await expect(down).toHaveAttribute('aria-disabled', 'false');
});

test('a box and the one around it, and people and external systems, are written together', async ({ editor }) => {
  const text = TEXT.replace('"Shop" {', '"Shop" {\n  metadata {\n    tier: "0"\n  }') + 'user = person "User"\nbank = external "Bank"\n',
    set = ['shop', 'shop.api', 'user', 'bank', 'shop.db'];
  await editor.open(text);
  await choose(editor.page, ...set);
  await expect(editor.panel.locator('.what')).toHaveText('5 elements');
  expect(await names(editor)).toEqual(['tier: Several values', 'squad: Several values', 'tags: pci, critical']);
  await named(editor, 'Edit tier').click();
  await value(editor).fill('3');
  expect((await data(editor, ...set)).map(m => m.tier)).toEqual(['3', '3', '3', '3', '3']);
  await expect(editor.status).not.toHaveClass('error');
  await key(editor, 'Control+z');
  expect(await editor.text()).toBe(text);
  await choose(editor.page, ...set);
  await named(editor, 'Delete tier').click();
  expect(await editor.text()).toBe(text.replace(/ *tier: .*\n/g, '').replace('  metadata {\n  }\n', ''));
});

test('with only the keyboard, from the drawing to the values of two boxes and back', { tag: '@browsers' }, async ({ editor }) => {
  await open(editor, TEXT, 'API', 'Database');
  await editor.panel.getByRole('button', { name: 'Close panel' }).focus();
  // Copy, Delete, the text of the row, up, down and the pencil
  for (let i = 0; i < 6; i++) await key(editor, 'Tab');
  await expect(named(editor, 'Edit squad')).toBeFocused();
  await key(editor, 'Enter');
  await editor.page.keyboard.type('Core');
  await key(editor, 'Tab');
  await expect(named(editor, 'Add value')).toBeFocused();
  await key(editor, 'Enter');
  await editor.page.keyboard.type('More');
  await key(editor, 'Enter');
  await expect(editor.panel).toBeHidden();
  // the last one chosen
  await expect(editor.box('Database')).toBeFocused();
  expect((await data(editor, 'API', 'Database')).map(m => m.squad)).toEqual([['Core', 'More'], ['Core', 'More']]);
});

for (const [locale, words] of [
  ['en-US', { several: 'Several values', some: 'in 1 of 2 elements', edit: 'Edit squad', drop: 'Delete tags', twice: '"tier" is already on line', why: 'The order changes only' }],
  ['pt-BR', { several: 'Vários valores', some: 'em 1 de 2 elementos', edit: 'Editar squad', drop: 'Excluir tags', twice: '"tier" já está na linha', why: 'A ordem só muda' }],
])
  for (const theme of ['light', 'dark'])
    for (const width of [1440, 390])
      test.describe(`${locale}, ${theme}, ${width} px`, () => {
        const touch = width < 1000;
        test.use({ locale, viewport: { width, height: 844 }, hasTouch: touch });

        test('the texts of several boxes are in the language, readable and inside the panel', async ({ editor }) => {
          const { page } = editor,
            panel = page.locator('#panel'),
            press = name => panel.getByRole('button', { name, exact: true })[touch ? 'tap' : 'click'](),
            // how much a text stands out from the panel
            contrast = e => {
              const c = document.createElement('canvas').getContext('2d', { willReadFrequently: true }),
                light = color => {
                  c.fillStyle = color;
                  c.fillRect(0, 0, 1, 1);
                  const [r, g, b] = [...c.getImageData(0, 0, 1, 1).data].map(v => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
                  return 0.2126 * r + 0.7152 * g + 0.0722 * b + 0.05;
                },
                back = light(getComputedStyle(document.querySelector('#panel')).backgroundColor),
                front = light(getComputedStyle(e).color);
              return Math.max(back, front) / Math.min(back, front);
            };
          await page.goto(url);
          if (theme === 'dark') await page.locator('#theme').click();
          await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
          await page.evaluate(text => {
            const ed = Arc23.editor;
            ed.writeLines(text.split('\n'), true);
            ed.goTo('shop');
          }, TEXT);
          await choose(page, 'API', 'Database');
          const several = panel.locator('.metadata-summary .several'),
            some = panel.locator('.metadata-note.some');
          await expect(several).toHaveText(words.several);
          await expect(some).toHaveText(words.some);
          // whole, with no letter cut, in two lines at most
          expect(await several.evaluate(e => [e.scrollWidth <= e.clientWidth, getComputedStyle(e).overflow])).toEqual([true, 'visible']);
          expect(await several.evaluate(e => e.closest('.metadata-line').offsetHeight)).toBeLessThan(46);
          for (const text of [several, some]) expect(await text.evaluate(contrast)).toBeGreaterThanOrEqual(4.5);
          await expect(panel.locator('.metadata-up').first()).toHaveAttribute('title', new RegExp(words.why));
          expect(await panel.evaluate(e => e.scrollWidth - e.clientWidth)).toBe(0);

          await press(words.edit);
          await expect(panel.locator('.metadata-value')).toHaveAttribute('placeholder', words.several);
          await page.locator('.metadata-key').fill('tier');
          await page.locator('.metadata-key').press('Tab');
          await expect(panel.locator('.metadata-edit .metadata-note')).toContainText(words.twice);
          expect(await panel.evaluate(e => e.scrollWidth - e.clientWidth)).toBe(0);
          await press(words.drop);
          expect(await page.evaluate(() => Arc23.editor.source.value)).toBe(TEXT.replace(/ *tags: .*\n/, ''));
        });
      });
