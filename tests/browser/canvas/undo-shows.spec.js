// Undo and redo take the screen to what they change: the level where it is and, in the level, the part where it shows. When
// it shows already, the screen does not move.
import { test, expect, handFrames } from '../../helpers.js';

// nothing of "Other" shows in another level, and nothing of them shows in it
const TEXT = `title "Bank"
p = person "Buyer"
s = system "Store" {
  api = service "API" "Answers" {
    a = component "Alpha"
    b = component "Beta"
    a -> b "Calls"
  }
  db = database "Data"
  pay = service "Pay"
  api -> db "Reads"
}
o = system "Other" {
  k = service "Keeper"
}
atm = system "ATM"
p -> atm "Takes money"
p -> s.api "Asks"
`;
const ROW = `s = system "Long" {\n${Array.from({ length: 12 }, (_, i) => `  b${i} = service "B${i}"\n`).join('')}  direction horizontal\n${Array.from({ length: 11 }, (_, i) => `  b${i} -> b${i + 1}\n`).join('')}}\n`;

const viewOf = editor => editor.drawing.getAttribute('viewBox'),
  undo = editor => editor.page.keyboard.press('Control+z'),
  redo = editor => editor.page.keyboard.press('Control+Shift+z'),
  // the level by its address, as the browser does
  go = async (editor, hash, level) => {
    await editor.page.evaluate(h => (location.hash = h), hash);
    await expect.poll(() => editor.level()).toBe(level);
  },
  toOther = editor => go(editor, '#n-o', 'Overview > Other'),
  // the whole of something is in the part that the toolbar and the legend leave
  isFree = (editor, target) =>
    target.evaluate(e => {
      const at = e => (typeof e === 'string' ? document.querySelector(e) : e).getBoundingClientRect(),
        b = at(e),
        canvas = at('#canvas'),
        bar = at('#toolbar'),
        lying = bar.width > bar.height;
      return (
        b.left >= (lying ? canvas.left : bar.right) &&
        b.top >= (lying ? bar.bottom : canvas.top) &&
        b.right <= canvas.right &&
        b.bottom <= at('#legend').top
      );
    }),
  zoomAt = async (editor, title, times = 4) => {
    const b = await editor.box(title).boundingBox();
    await editor.page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
    for (let i = 0; i < times; i++) await editor.page.mouse.wheel(0, -60);
    await editor.painted();
  },
  // what comes next is a step of its own, as after a pause in the typing
  apart = editor => editor.page.evaluate(() => (Arc23.editor.state.undoTime = -1e9)),
  start = async (editor, options) => {
    await editor.open(TEXT, options);
    await apart(editor);
  },
  write = (from, to) => async editor => {
    const text = await editor.text();
    expect(text).toContain(from);
    await apart(editor);
    await editor.load(text.replace(from, to));
    await apart(editor);
  };

// what is done, where, and what has to show after undo and after redo
const ACTIONS = [
  ['creating a box', '', e => e.button('System').click(), ['Buyer'], ['Buyer']],
  [
    'deleting a box',
    '',
    async e => {
      await e.select('ATM');
      await e.page.keyboard.press('Delete');
    },
    ['ATM'],
    ['Buyer'],
  ],
  [
    'renaming',
    's',
    async e => {
      await e.select('Pay');
      await e.panel.getByLabel('Title').fill('Paid');
      await e.page.keyboard.press('Enter');
    },
    ['Pay'],
    ['Paid'],
  ],
  [
    'a description',
    's',
    async e => {
      await e.select('Pay');
      await e.panel.getByLabel('Description').fill('Charges');
      await e.page.keyboard.press('Enter');
    },
    ['Pay'],
    ['Pay'],
  ],
  [
    'metadata',
    's',
    async e => {
      await e.select('Pay');
      await e.panel.getByRole('button', { name: 'Add', exact: true }).click();
      await e.page.keyboard.type('squad');
      await e.page.keyboard.press('Tab');
      await e.page.keyboard.type('Core');
      await e.page.keyboard.press('Enter');
      expect(await e.text()).toContain('squad: "Core"');
    },
    ['Pay'],
    ['Pay'],
  ],
  [
    'connecting',
    's',
    async e => {
      await e.button('Connect').click();
      for (const title of ['Pay', 'Data']) await e.box(title).click(await e.point(title));
      await e.page.keyboard.press('Escape');
      expect(await e.text()).toContain('pay -> db');
    },
    ['Pay', 'Data'],
    ['Pay', 'Data'],
  ],
  [
    'reversing an arrow',
    's',
    async e => {
      await e.selectArrow('s.api', 's.db');
      await e.panel.getByRole('button', { name: 'Reverse' }).click();
    },
    ['API', 'Data'],
    ['API', 'Data'],
  ],
  [
    'moving an end of an arrow',
    's',
    async e => {
      await e.selectArrow('s.api', 's.db');
      await e.page.locator('#link-b').selectOption('s.pay');
    },
    ['API', 'Data'],
    ['API', 'Pay'],
  ],
  [
    'the text of an arrow',
    's',
    async e => {
      await e.selectArrow('s.api', 's.db');
      await e.panel.getByRole('textbox').first().fill('Loads');
      await e.page.keyboard.press('Enter');
      expect(await e.text()).toContain('Loads');
    },
    ['API', 'Data'],
    ['API', 'Data'],
  ],
  [
    'moving a box',
    's',
    async e => {
      const b = await e.box('Data').boundingBox();
      await e.drag(e.box('Pay'), b.x + b.width / 2, b.y + b.height * 1.5);
      expect(await e.hints()).not.toEqual([]);
    },
    ['Pay'],
    ['Pay'],
  ],
  [
    'another owner, by the menu of the box',
    's',
    async e => {
      await e.box('Pay').focus();
      for (const key of ['Shift+F10', 'End', 'Enter']) await e.page.keyboard.press(key);
      await expect(e.page.locator('#search-input')).toBeFocused();
      await e.page.keyboard.type('API');
      await e.page.keyboard.press('Enter');
      expect(await e.text()).toContain('    pay = service "Pay"');
    },
    ['Pay'],
    ['API'],
  ],
  ['Auto-arrange', 's', e => e.button('Auto-arrange').click(), ['API'], ['API']],
  ['Direction', 's', e => e.page.locator('#direction').click(), ['API'], ['API']],
  [
    'Clear positions',
    's',
    async e => {
      await write('  api -> db', '  db below api\n  api -> db')(e);
      await e.button('Clear positions').click();
    },
    ['API'],
    ['API'],
  ],
  [
    'pasting',
    's',
    async e => {
      await e.select('Pay');
      for (const key of ['Control+c', 'Control+v']) await e.page.keyboard.press(key);
      await expect(e.box('Pay')).toHaveCount(2);
    },
    ['API'],
    ['API'],
  ],
  [
    'duplicating',
    's',
    async e => {
      await e.box('Pay').click({ ...(await e.point('Pay')), button: 'right' });
      await e.page.getByRole('menuitem', { name: 'Duplicate' }).click();
      await expect(e.box('Pay')).toHaveCount(2);
    },
    ['API'],
    ['API'],
  ],
  ['a type, in the code', 's', write('pay = service', 'pay = worker'), ['Pay'], ['Pay']],
  ['a box, in the code', 's.api', write('    a -> b', '    c = component "Gamma"\n    a -> b'), ['Alpha'], ['Gamma']],
  ['a connection, in the code', 's.api', write('    a -> b "Calls"', '    b -> a "Calls"'), ['Alpha'], ['Alpha']],
  ['a domain, in the code', '', write('p -> atm', 'domain "Money": atm\np -> atm'), ['ATM'], ['ATM']],
];

const LEVELS = { '': 'Overview', s: 'Overview > Store', 's.api': 'Overview > Store > API' };

// only Chromium lets a test read the clipboard, for pasting
for (const [name, level, act, before, after] of ACTIONS)
  test(`${name}: undo and redo from another level show it`, { tag: name === 'pasting' ? [] : '@browsers' }, async ({ editor }) => {
    await start(editor);
    await editor.generic();
    if (level) await go(editor, '#n-' + level.replace('.', '-'), LEVELS[level]);
    const idsOf = () => editor.drawing.locator('.n').evaluateAll(l => l.map(n => n.dataset.id)),
      byId = id => editor.drawing.locator(`.n[data-id="${id}"]`),
      old = await idsOf();
    await act(editor);
    const text = await editor.text(),
      // the boxes that it made
      made = (await idsOf()).filter(id => !old.includes(id));
    expect(made).toHaveLength(/^(creating|pasting|duplicating|a box, )/.test(name) ? 1 : 0);
    for (const [step, other, titles] of [
      ['Undo', null, before],
      ['Redo', text, after],
    ]) {
      await toOther(editor);
      await editor.button(step).click();
      if (other) expect(await editor.text()).toBe(other);
      else expect(await editor.text()).not.toBe(text);
      expect(await editor.level(), step).toBe(LEVELS[level]);
      for (const title of titles) expect(await isFree(editor, editor.box(title).first()), `${step}: ${title}`).toBe(true);
      for (const id of made)
        if (step === 'Undo') await expect(byId(id)).toHaveCount(0);
        else expect(await isFree(editor, byId(id)), id).toBe(true);
    }
  });

test('Change cloud, which changes several levels: the highest one, or the open one when it shows there', { tag: '@browsers' }, async ({ editor }) => {
  // nothing in "Quiet" has a cloud
  await editor.open(TEXT + 'q = system "Quiet" {\n  c = component "Calm"\n}\n');
  await apart(editor);
  const before = await editor.text();
  await editor.menu('Change the cloud of the drawing', 'AWS');
  const text = await editor.text();
  expect(text).not.toBe(before);
  await go(editor, '#n-q', 'Overview > Quiet');
  await editor.undo();
  expect(await editor.text()).toBe(before);
  expect(await editor.level()).toBe(LEVELS.s);
  await toOther(editor);
  await editor.button('Redo').click();
  expect(await editor.text()).toBe(text);
  expect(await editor.level()).toBe('Overview > Other');
});

for (const style of ['sketch', 'c4', 'c4-classic'])
  for (const [theme, language] of [
    ['light', 'en'],
    ['dark', 'pt'],
  ])
    test(`a deleted system comes back in sight, with the keyboard and no message, in ${style}, ${theme}, ${language}`, { tag: '@browsers' }, async ({
      editor,
    }) => {
      const { page } = editor;
      await start(editor, { style });
      await editor.hideCode();
      if (theme === 'dark') await page.locator('#theme').click();
      await page.evaluate(id => document.querySelector(`[data-language=${id}]`).click(), language);
      await editor.box('ATM').focus();
      await page.keyboard.press('Shift+F10');
      await page.getByRole('menuitem', { name: /^(Delete|Excluir|Apagar)/ }).press('Enter');
      await expect(editor.box('ATM')).toHaveCount(0);
      await editor.box('Store').focus();
      await page.keyboard.press('Enter');
      const level = () => page.locator('#levels [aria-current]').getAttribute('data-level');
      await expect.poll(level).toBe('s');
      await undo(editor);
      expect(await level()).toBe('');
      expect(await isFree(editor, editor.box('ATM'))).toBe(true);
      await expect(editor.toast).toBeHidden();
      // the address goes along, and Back returns to where undo was
      expect(new URL(page.url()).hash).toBe('');
      await page.goBack();
      await expect.poll(level).toBe('s');
      await redo(editor);
      expect(await level()).toBe('');
      await expect(editor.box('ATM')).toHaveCount(0);
      await expect(editor.toast).toBeHidden();
    });

test('what shows already moves neither the zoom nor the place, as the tool fitted it or as the person left it', { tag: '@browsers' }, async ({ editor }) => {
  await start(editor);
  await go(editor, '#n-s', LEVELS.s);
  await editor.select('Pay');
  await editor.page.keyboard.press('Delete');
  for (const zoomed of [false, true]) {
    if (zoomed) {
      await editor.undo();
      await zoomAt(editor, 'Pay', 3);
      await redo(editor);
    }
    const view = await viewOf(editor);
    for (const step of [undo, redo, undo, redo]) {
      await step(editor);
      expect(await viewOf(editor)).toBe(view);
    }
  }
  // a field of the panel, with the panel open and closed by undo
  await editor.undo();
  await editor.select('Pay');
  const view = await viewOf(editor);
  await editor.panel.getByLabel('Title').fill('Paid');
  await undo(editor);
  expect(await viewOf(editor)).toBe(view);
  await redo(editor);
  await expect(editor.box('Paid')).toBeVisible();
  expect(await viewOf(editor)).toBe(view);
});

test('in the level and out of sight: the screen moves with the same zoom, and fits the level when the change is larger', { tag: '@browsers' }, async ({
  editor,
}) => {
  await editor.open(ROW);
  await apart(editor);
  await editor.hideCode();
  await go(editor, '#n-s', 'Overview > Long');
  await editor.select('B11');
  await editor.panel.getByLabel('Title').fill('Last');
  await editor.page.keyboard.press('Enter');
  const far = async () => {
    await editor.page.keyboard.press('Shift+Digit1');
    await zoomAt(editor, 'B0', 7);
  };
  for (const [step, title] of [
    [undo, 'B11'],
    [redo, 'Last'],
  ]) {
    await far();
    const width = (await viewOf(editor)).split(' ')[2];
    await expect(editor.box(title === 'B11' ? 'Last' : 'B11')).not.toBeInViewport();
    await step(editor);
    expect(await isFree(editor, editor.box(title))).toBe(true);
    expect((await viewOf(editor)).split(' ')[2]).toBe(width);
  }
  // at both ends of the row
  await editor.showCode();
  await write('"B1"', '"One"')(editor);
  await write('"B9"', '"Nine"')(editor);
  await apart(editor);
  await editor.load((await editor.text()).replace('"One"', '"1"').replace('"Nine"', '"9"').replace('"B2"', '"2"'));
  await editor.hideCode();
  await editor.page.keyboard.press('Shift+Digit1');
  await zoomAt(editor, 'B5', 8);
  await undo(editor);
  for (const title of ['One', 'B2', 'Nine']) expect(await isFree(editor, editor.box(title))).toBe(true);
});

// undo and then redo: each leaves the view as it was, in the level given
const staysInBoth = async (editor, level) => {
    for (const step of [undo, redo]) {
      const view = await viewOf(editor);
      await step(editor);
      expect(await editor.level()).toBe(level);
      expect(await viewOf(editor)).toBe(view);
    }
  },
  // the screen over a part of the drawing, with a width of so many units: [x, y] is its middle
  lookAt = (editor, [x, y], width) =>
    editor.page.evaluate(
      ([x, y, w]) => {
        const { drawing, setView } = Arc23.editor,
          h = (w * drawing.clientHeight) / drawing.clientWidth;
        setView([x - w / 2, y - h / 2, w, h]);
      },
      [x, y, width],
    ),
  middleOf = async (editor, id) => (await editor.places())[id].map((v, i) => v + [102, 79][i]);

const LARGE = async ({ editor }) => {
  await start(editor);
  for (const change of [
    write('atm = system "ATM"', 'atm = system "ATM" "Cash"'),
    // two changes, and one of them as large as that
    async e => {
      await apart(e);
      await e.load((await e.text()).replace('p = person "Buyer"', 'p = person "Buyer" "Buys"').replace('"ATM" "Cash"', '"ATM" "Money"'));
      await apart(e);
    },
  ]) {
    await change(editor);
    await editor.hideCode();
    await lookAt(editor, await middleOf(editor, 'atm'), 180);
    const box = await editor.box('ATM').boundingBox(),
      canvas = await editor.page.locator('#canvas').boundingBox();
    expect(box.width).toBeGreaterThan(canvas.width * 0.8);
    expect(await isFree(editor, editor.box('ATM'))).toBe(false);
    await staysInBoth(editor, 'Overview');
  }
};
test('an element larger than the screen, and in sight, keeps the zoom', { tag: '@browsers' }, LARGE);

test('an element mostly out of sight comes whole, with the same zoom', { tag: '@browsers' }, async ({ editor }) => {
  await start(editor);
  await write('atm = system "ATM"', 'atm = system "ATM" "Cash"')(editor);
  await editor.hideCode();
  const [x, y] = await middleOf(editor, 'atm');
  for (const step of [undo, redo]) {
    // a strip of it shows at the right
    await lookAt(editor, [x - 480, y], 800);
    expect(await isFree(editor, editor.box('ATM'))).toBe(false);
    await step(editor);
    expect(await isFree(editor, editor.box('ATM'))).toBe(true);
    expect(+(await viewOf(editor)).split(' ')[2]).toBeCloseTo(800, 5);
  }
});

test('an element that lost its position: the place to show is where it is, and not where it was', { tag: '@browsers' }, async ({ editor }) => {
  await editor.open(ROW.replace('  direction', '  x = service "Ex"\n  x below b0\n  direction'));
  await write('x below b0', 'x below b11')(editor);
  await editor.hideCode();
  await go(editor, '#n-s', 'Overview > Long');
  for (const step of [undo, redo]) {
    await lookAt(editor, await middleOf(editor, 's.x'), 900);
    await step(editor);
    expect(await isFree(editor, editor.box('Ex'))).toBe(true);
    expect(+(await viewOf(editor)).split(' ')[2]).toBeCloseTo(900, 5);
  }
});

test('the text of an arrow out of sight: the screen goes to it, and stays with it in sight', { tag: '@browsers' }, async ({ editor }) => {
  await editor.open(ROW);
  await write('b10 -> b11', 'b10 -> b11 "Ends"')(editor);
  await write('"Ends"', '"Stops"')(editor);
  await editor.hideCode();
  await go(editor, '#n-s', 'Overview > Long');
  const text = editor.arrow('s.b10', 's.b11').locator('text').first();
  for (const step of [undo, redo]) {
    await lookAt(editor, await middleOf(editor, 's.b0'), 900);
    await step(editor);
    expect(await isFree(editor, text)).toBe(true);
    expect(+(await viewOf(editor)).split(' ')[2]).toBeCloseTo(900, 5);
  }
  // with the two boxes out of the screen
  const [a, b] = [await middleOf(editor, 's.b10'), await middleOf(editor, 's.b11')];
  await lookAt(editor, [(a[0] + b[0]) / 2, a[1]], 180);
  await staysInBoth(editor, 'Overview > Long');
});

test('a change of the whole level, as its direction, with nothing of it in sight: it shows', { tag: '@browsers' }, async ({ editor }) => {
  await start(editor);
  await go(editor, '#n-s', LEVELS.s);
  const horizontal = await editor.page.evaluate(() => Arc23.editor.state.scene.horizontal);
  await write('  api -> db', `  direction ${horizontal ? 'vertical' : 'horizontal'}\n  api -> db`)(editor);
  await editor.hideCode();
  for (const step of [undo, redo]) {
    await lookAt(editor, [9000, 9000], 800);
    await step(editor);
    for (const title of ['API', 'Data', 'Pay']) expect(await isFree(editor, editor.box(title))).toBe(true);
  }
});

const JOINED = TEXT.replace('p -> s.api "Asks"', 'p -> s.api "Asks"\np -> s.pay "Pays"');
test('connections joined in one arrow: undo and redo show the text that changed, and the arrow with its count', { tag: '@browsers' }, async ({ editor }) => {
  await editor.open(JOINED);
  const arrow = editor.arrow('p', 's');
  await expect(arrow).toContainText('Asks +1');
  // the order of the lines: another text in the arrow of the Overview
  await apart(editor);
  await editor.load(TEXT.replace('p -> s.api "Asks"', 'p -> s.pay "Pays"\np -> s.api "Asks"'));
  await apart(editor);
  for (const [step, said] of [
    [undo, 'Asks +1'],
    [redo, 'Pays +1'],
  ]) {
    await toOther(editor);
    await step(editor);
    expect(await editor.level()).toBe('Overview');
    await expect(arrow).toContainText(said);
  }
  // a text that is only in the "+1": the level that writes it
  await write('"Asks"', '"Begs"')(editor);
  for (const [step, said] of [
    [undo, 'Asks'],
    [redo, 'Begs'],
  ]) {
    await go(editor, '', 'Overview');
    await step(editor);
    expect(await editor.level()).toBe(LEVELS.s);
    await expect(editor.arrow('p', 's.api')).toContainText(said);
  }
  // one more connection changes the count, which shows
  await write('p -> s.pay "Pays"', 'p -> s.pay "Pays"\np -> s.db "Reads"')(editor);
  await go(editor, '', 'Overview');
  for (const [step, said] of [
    [undo, 'Pays +1'],
    [redo, 'Pays +2'],
  ]) {
    await step(editor);
    expect(await editor.level()).toBe('Overview');
    await expect(arrow).toContainText(said);
  }
});

test('creating, renaming and deleting a domain on the screen: undo and redo leave the zoom of now when it shows', { tag: '@browsers' }, async ({ editor }) => {
  await editor.open(TEXT + 'domain "Money": atm, o\n');
  await editor.hideCode();
  const zoomed = async () => {
    await editor.page.keyboard.press('Shift+Digit1');
    await zoomAt(editor, 'ATM', 2);
    await editor.page.mouse.move(0, 0);
  };
  const name = editor.page.locator('#domain-name');
  await apart(editor);
  await editor.page.evaluate(() => Arc23.editor.renameDomain('Money'));
  await name.fill('Coins');
  await name.press('Enter');
  await editor.page.keyboard.press('Escape');
  await zoomed();
  await staysInBoth(editor, 'Overview');
  await editor.page.evaluate(() => Arc23.editor.deleteDomain('Coins'));
  await zoomed();
  await staysInBoth(editor, 'Overview');
  await editor.box('ATM').click({ ...(await editor.point('ATM')), button: 'right' });
  await editor.page.getByRole('menuitem', { name: 'Create domain' }).click();
  await name.fill('Notes');
  await name.press('Enter');
  await zoomed();
  await staysInBoth(editor, 'Overview');
  // and from another level, they go to it
  for (const step of [undo, redo]) {
    await toOther(editor);
    await step(editor);
    expect(await editor.level()).toBe('Overview');
  }
});

test('another name in the code for the open element, and for what is around it: the screen stays in it, and the address is right', { tag: '@browsers' }, async ({
  editor,
}) => {
  const { page } = editor,
    hash = () => new URL(page.url()).hash;
  await start(editor);
  await write('o = system "Other"', 'outro = system "Other"')(editor);
  await go(editor, '#n-outro', 'Overview > Other');
  for (const [step, at] of [
    [undo, '#n-o'],
    [redo, '#n-outro'],
  ]) {
    await zoomAt(editor, 'Keeper', 1);
    const view = await viewOf(editor);
    await step(editor);
    expect(await editor.level()).toBe('Overview > Other');
    expect(hash()).toBe(at);
    expect(await viewOf(editor)).toBe(view);
  }
  // a container open, with the name of its system and one inside it
  await apart(editor);
  await editor.load(
    (await editor.text()).replace('s = system', 'shop = system').replace('p -> s.api', 'p -> shop.api').replace('    a = comp', '    first = comp').replace('a -> b', 'first -> b'),
  );
  await apart(editor);
  await go(editor, '#n-shop-api', LEVELS['s.api']);
  for (const [step, at] of [
    [undo, '#n-s-api'],
    [redo, '#n-shop-api'],
  ]) {
    await step(editor);
    expect(await editor.level()).toBe(LEVELS['s.api']);
    expect(hash()).toBe(at);
  }
  await page.goBack();
  await expect.poll(() => editor.level()).toBe('Overview > Other');
});

test('a comment with no box in sight, and a box that goes away with nothing else there', { tag: '@browsers' }, async ({ editor }) => {
  await editor.open(ROW);
  await write('  direction horizontal', '  // a note\n  direction horizontal')(editor);
  await editor.hideCode();
  await go(editor, '#n-s', 'Overview > Long');
  // between two boxes
  const [a, b] = [await editor.box('B5').boundingBox(), await editor.box('B6').boundingBox()];
  await editor.page.mouse.move((a.x + a.width + b.x) / 2, a.y + a.height / 2);
  for (let i = 0; i < 16; i++) await editor.page.mouse.wheel(0, -60);
  await editor.painted();
  for (const title of ['B5', 'B6']) await expect(editor.box(title)).not.toBeInViewport();
  const view = await viewOf(editor);
  await undo(editor);
  expect(await viewOf(editor)).toBe(view);
  await redo(editor);
  expect(await viewOf(editor)).toBe(view);
  // the last box goes away, with the screen only over it
  await editor.showCode();
  await write('  b10 -> b11\n', '  b10 -> b11\n  more = service "More"\n  b11 -> more\n')(editor);
  await editor.hideCode();
  await editor.page.keyboard.press('Shift+Digit1');
  await zoomAt(editor, 'More', 10);
  await undo(editor);
  await expect(editor.box('B11')).toBeInViewport();
});

test('a comment, a space, a line break and the title of the drawing do not move the screen', { tag: '@browsers' }, async ({ editor }) => {
  await start(editor);
  for (const change of [
    write('p -> atm', '// a note\np -> atm'),
    write('p = person', 'p  =  person'),
    write('atm = system', '\n\natm = system'),
    write('title "Bank"', 'title "Banks"'),
  ]) {
    await change(editor);
    const text = await editor.text();
    await go(editor, '#n-s', LEVELS.s);
    await zoomAt(editor, 'Pay', 2);
    const view = await viewOf(editor);
    for (const step of [undo, redo]) {
      await step(editor);
      expect(await editor.level()).toBe(LEVELS.s);
      expect(await viewOf(editor)).toBe(view);
    }
    expect(await editor.text()).toBe(text);
  }
});

test('with the focus in the code: it stays there, with the cursor at the change, and the drawing goes to it', { tag: '@browsers' }, async ({ editor }) => {
  await start(editor);
  await write('k = service "Keeper"', 'k = service "Keepers"')(editor);
  await go(editor, '#n-s', LEVELS.s);
  await editor.code.focus();
  await undo(editor);
  await expect(editor.code).toBeFocused();
  expect(await editor.code.evaluate(e => e.value.slice(0, e.selectionStart))).toMatch(/k = service "Keeper$/);
  expect(await editor.level()).toBe('Overview > Other');
});

test('typed and not drawn yet: undo goes to where it was typed', { tag: '@browsers' }, async ({ editor }) => {
  await start(editor);
  await go(editor, '#n-s', LEVELS.s);
  await editor.code.evaluate(e => {
    e.value = e.value.replace('"Keeper"', '"Kept"');
    e.dispatchEvent(new Event('input'));
    document.querySelector('#undo').click();
  });
  expect(await editor.text()).toBe(TEXT);
  expect(await editor.level()).toBe('Overview > Other');
});

test('with an error in the text, before or after the step, the screen stays', { tag: '@browsers' }, async ({ editor }) => {
  await start(editor);
  const right = TEXT.replace('"Keeper"', '"Kept"');
  for (const text of [right, right.replace('atm = system', 'atm = sistem'), right.replace('"ATM"', '"Cash"')]) {
    await apart(editor);
    await editor.load(text);
  }
  await go(editor, '#n-s', LEVELS.s);
  await zoomAt(editor, 'Pay', 2);
  const view = await viewOf(editor);
  // to the text with the error: the drawing is the one of before, and so is the level
  await undo(editor);
  expect(await editor.text()).toContain('sistem');
  expect(await editor.level()).toBe(LEVELS.s);
  expect(await viewOf(editor)).toBe(view);
  // from it: what changes is found against the drawing on the screen
  await undo(editor);
  expect(await editor.text()).toBe(right);
  expect(await editor.level()).toBe('Overview');
  await undo(editor);
  expect(await editor.level()).toBe('Overview > Other');
  for (let i = 0; i < 3; i++) await redo(editor);
  expect(await editor.text()).toContain('"Cash"');
  expect(await editor.level()).toBe('Overview');
});

test('the open box stops existing: the closest level that there still is', { tag: '@browsers' }, async ({ editor }) => {
  await start(editor);
  await write('  pay = service "Pay"\n', '  pay = service "Pay" {\n    x = component "Ex"\n  }\n  new = service "New" {\n    y = component "Why"\n  }\n')(editor);
  await go(editor, '#n-s-new', 'Overview > Store > New');
  await undo(editor);
  expect(await editor.level()).toBe(LEVELS.s);
  expect(new URL(editor.page.url()).hash).toBe('#n-s');
  await redo(editor);
  expect(await editor.level()).toBe(LEVELS.s);
  expect(await isFree(editor, editor.box('New'))).toBe(true);
});

test('only the code on the screen: it stays so, and the drawing opens at the change', { tag: '@browsers' }, async ({ editor }) => {
  await start(editor);
  await write('"Keeper"', '"Keepers"')(editor);
  const code = editor.button('Code only');
  await code.click();
  for (const step of ['Undo', 'Redo']) {
    await editor.code.focus();
    await (step === 'Undo' ? undo : redo)(editor);
    await expect(code).toHaveAttribute('aria-pressed', 'true');
    await expect(editor.code).toBeFocused();
  }
  await editor.showCode();
  await editor.painted();
  expect(await editor.level()).toBe('Overview > Other');
  expect(await isFree(editor, editor.box('Keepers'))).toBe(true);
});

test('normal motion: the way is the one between levels, and another undo in the middle of it arrives first', { tag: '@browsers' }, async ({ editor }) => {
  await start(editor);
  await write('"Keeper"', '"Keepers"')(editor);
  await write('"ATM"', '"Cash"')(editor);
  await go(editor, '#n-s', LEVELS.s);
  const frames = await handFrames(editor.page);
  await undo(editor);
  const way = await frames.run();
  expect(way.at(-1).ms).toBeGreaterThan(690);
  expect(new Set(way.map(f => f.level))).toEqual(new Set(['Store', 'Overview']));
  expect(await isFree(editor, editor.box('ATM'))).toBe(true);
  await redo(editor);
  await go(editor, '#n-s', 'Overview');
  await frames.finish();
  expect(await editor.level()).toBe(LEVELS.s);
  // two undos and two redos with no wait
  await undo(editor);
  await editor.page.evaluate(() => window.frames_.run(100));
  await undo(editor);
  await editor.page.evaluate(() => window.frames_.run(100));
  await frames.finish();
  expect(await editor.text()).toBe(TEXT);
  expect(await editor.level()).toBe('Overview > Other');
  await redo(editor);
  await redo(editor);
  await frames.finish();
  expect(await editor.text()).toContain('"Cash"');
  expect(await editor.level()).toBe('Overview');
});

test('Transition animations off: the screen is there at once', async ({ editor }) => {
  await start(editor);
  await write('"Keeper"', '"Keepers"')(editor);
  await go(editor, '#n-s', LEVELS.s);
  await editor.menu('Preferences');
  await editor.page.getByRole('menuitemcheckbox', { name: 'Transition animations', exact: true }).click();
  await editor.button('Menu').click();
  // the system asks for no less motion: only the preference of the editor is off
  const frames = await handFrames(editor.page);
  for (const step of [undo, redo]) {
    await step(editor);
    expect(await editor.level()).toBe('Overview > Other');
    const view = await viewOf(editor);
    await frames.run();
    expect(await viewOf(editor)).toBe(view);
    await go(editor, '#n-s', LEVELS.s);
  }
});

test.describe('on a narrow screen', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('an element larger than the screen, and in sight, keeps the zoom', { tag: '@browsers' }, LARGE);

  test('undo and redo show the change, and with the properties open the drawing comes back to its place', { tag: '@browsers' }, async ({ editor }) => {
    await start(editor);
    await editor.hideCode();
    await editor.select('ATM');
    await editor.page.keyboard.press('Delete');
    await go(editor, '#n-s', LEVELS.s);
    await undo(editor);
    expect(await editor.level()).toBe('Overview');
    expect(await isFree(editor, editor.box('ATM'))).toBe(true);
    const view = await viewOf(editor);
    // or the click would be the second of a double one, at the same place
    await editor.waitDrawing();
    await editor.select('ATM');
    await editor.panel.getByLabel('Title').fill('Cash');
    await undo(editor);
    await editor.painted();
    expect(await viewOf(editor)).toBe(view);
  });
});
