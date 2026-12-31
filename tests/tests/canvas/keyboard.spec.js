// The diagram with the keyboard, and the focus, which always shows.
import { test, expect, model, handFrames, titleOf } from '../../helpers.js';

// a in the middle, linked to the four around it. "far" is on the right too, with no link
const S = `a = service "Middle"
r = service "Right"
l = service "Left"
u = service "Up"
d = service "Down"
far = service "Far"
a -> r "Calls"
l -> a "Calls"
a -> u "Calls"
d -> a "Calls"
r -> far "Calls"
r right-of a
l left-of a
u above a
d below a
far right-of r
`;
const focused = e => e.page.evaluate(() => document.activeElement.getAttribute('aria-label')).then(titleOf),
  ring = e => e.drawing.locator('.focus-ring'),
  press = async (e, ...keys) => {
    for (const k of keys) await e.page.keyboard.press(k);
  };
// Tab, from the last thing before the diagram
const enterDiagram = async e => {
  await e.page.getByRole('separator', { name: 'Code panel width' }).focus();
  await press(e, 'Tab');
};
// the ring is around the box, and whole inside the free area of the diagram
const showsRing = async (e, title) => {
  await expect(ring(e)).toHaveCount(1);
  await expect
    .poll(async () => {
      const [r, b, c, t] = await Promise.all(
        [ring(e), e.box(title), e.page.locator('#canvas'), e.page.locator('#toolbar')].map(l => l.boundingBox()),
      );
      return (
        r.x < b.x && r.x + r.width > b.x + b.width && r.x >= t.x + t.width - 1 && r.x + r.width <= c.x + c.width + 1 &&
        r.y < b.y && r.y + r.height > b.y + b.height && r.y >= c.y - 1 && r.y + r.height <= c.y + c.height + 1
      );
    })
    .toBe(true);
};

test('the zoom keys are of the browser when code only is active, and of the drawing in the other modes @browsers', async ({ editor }) => {
  await editor.open(S);
  // what the page tells the browser about each key, after the editor. The size of the page must not change in the test
  await editor.page.evaluate(() => {
    window.taken = [];
    addEventListener('keydown', e => {
      if (!/Control|Meta/.test(e.key)) taken.push(e.defaultPrevented);
      e.preventDefault();
    });
  });
  const KEYS = ['=', '-', '0', 'NumpadAdd', 'NumpadSubtract'].flatMap(k => ['Control+' + k, 'Meta+' + k]),
    zoom = () => editor.page.evaluate(() => [...Arc23.editor.state.view]),
    pressAll = () =>
      test.step('zoom keys', async () => {
        await editor.page.evaluate(() => (taken.length = 0));
        for (const key of KEYS) await editor.page.keyboard.press(key);
        return editor.page.evaluate(() => [...taken]);
      });
  for (const mode of ['Side by side', 'Diagram only']) {
    await editor.button(mode).click();
    expect(await pressAll(), mode).toEqual(KEYS.map(() => true));
    await expect(editor.button(mode)).toHaveAttribute('aria-pressed', 'true');
  }
  await editor.button('Code only').click();
  await expect(editor.drawing).toBeHidden();
  const before = await zoom();
  // with the focus on the button, and then in the code
  for (const inCode of [false, true]) {
    if (inCode) await editor.code.focus();
    expect(await pressAll(), inCode ? 'in the code' : 'on the button').toEqual(KEYS.map(() => false));
    await expect(editor.button('Code only')).toHaveAttribute('aria-pressed', 'true');
    await expect(editor.drawing).toBeHidden();
  }
  expect(await zoom()).toEqual(before);
  expect(await editor.text()).toBe(S);
});

test('fit to screen reveals the diagram when code only is active', async ({ editor }) => {
  await editor.open(S);
  await editor.button('Code only').click();
  await expect(editor.drawing).toBeHidden();
  await editor.page.keyboard.press('Shift+Digit1');
  await expect(editor.button('Side by side')).toHaveAttribute('aria-pressed', 'true');
  await expect(editor.drawing).toBeVisible();
});

test('Tab goes through every box, and each one shows the focus', { tag: '@browsers' }, async ({ editor }) => {
  await editor.open(S);
  await enterDiagram(editor);
  const seen = [];
  for (let i = 0; i < 6; i++) {
    seen.push(await focused(editor));
    await showsRing(editor, seen.at(-1));
    await press(editor, 'Tab');
  }
  expect(seen.sort()).toEqual(['Down', 'Far', 'Left', 'Middle', 'Right', 'Up']);
  expect(await focused(editor)).toBeNull();
  await expect(ring(editor)).toHaveCount(0);
  await press(editor, 'Shift+Tab');
  await expect(ring(editor)).toHaveCount(1);
});

test('the arrow keys go to the closest box on that side', { tag: '@browsers' }, async ({ editor }) => {
  await editor.open(S);
  await enterDiagram(editor);
  await editor.box('Middle').focus();
  for (const [key, title, back] of [
    ['ArrowRight', 'Right', 'ArrowLeft'],
    ['ArrowLeft', 'Left', 'ArrowRight'],
    ['ArrowUp', 'Up', 'ArrowDown'],
    ['ArrowDown', 'Down', 'ArrowUp'],
  ]) {
    await press(editor, key);
    expect(await focused(editor)).toBe(title);
    await showsRing(editor, title);
    await press(editor, back);
    expect(await focused(editor)).toBe('Middle');
  }
  // nothing on that side: stays
  await press(editor, 'ArrowLeft', 'ArrowLeft');
  expect(await focused(editor)).toBe('Left');
  expect(await editor.text()).toBe(S);
});

test('the arrow keys reach boxes that are not linked, in line before diagonal', async ({ editor }) => {
  await editor.open('a = web "A"\nb = service "B"\nc = service "C"\nb right-of a\nc below b\n');
  await enterDiagram(editor);
  await editor.box('A').focus();
  await press(editor, 'ArrowRight');
  expect(await focused(editor)).toBe('B');
  await press(editor, 'ArrowDown');
  expect(await focused(editor)).toBe('C');
  // nothing in line to the left of C: the diagonal one
  await press(editor, 'ArrowLeft');
  expect(await focused(editor)).toBe('A');
  await showsRing(editor, 'A');
});

test('Ctrl+Enter opens the panel, and Enter goes back to the box', { tag: '@browsers' }, async ({ editor }) => {
  await editor.open(S);
  await enterDiagram(editor);
  await editor.box('Middle').focus();
  await press(editor, 'ArrowRight', 'Control+Enter');
  await expect(editor.panel.getByLabel('Title')).toBeFocused();
  await expect(editor.panel.getByLabel('Title')).toHaveValue('Right');
  // in a field, the arrow keys are those of the text
  await press(editor, 'End', 'ArrowLeft', 'x');
  expect(await editor.lines(/^r = /)).toEqual(['r = service "Righxt"']);
  await press(editor, 'Enter');
  await expect(editor.panel).toBeHidden();
  expect(await focused(editor)).toBe('Righxt');
  await showsRing(editor, 'Righxt');
  await press(editor, 'ArrowLeft');
  expect(await focused(editor)).toBe('Middle');
});

test('the focus stays on the box when the drawing is made again', async ({ editor }) => {
  await editor.open(S);
  await enterDiagram(editor);
  await editor.box('Up').focus();
  await editor.page.setViewportSize({ width: 1200, height: 800 });
  await expect.poll(() => focused(editor)).toBe('Up');
  await showsRing(editor, 'Up');
});

// A window where the level of Digital bank opens with 50% of zoom or more. Below that, a box that keeps the focus for half
// a second shows its label (box-label.spec.js), and the first Esc only closes it: the tests would depend on the time
const LARGE = { width: 1920, height: 1080 },
  hasNoLabel = async e => expect(parseInt(await e.page.locator('#zoom-level').textContent())).toBeGreaterThanOrEqual(50);

test('the focus follows the levels: into the box, and back to it', async ({ editor }) => {
  await editor.page.setViewportSize(LARGE);
  await editor.open(model('three-levels'));
  await enterDiagram(editor);
  await editor.box('Digital bank').focus();
  await press(editor, 'Control+Enter');
  await editor.panel.getByRole('button', { name: 'Open', exact: true }).focus();
  await press(editor, 'Enter');
  await expect.poll(() => editor.level()).toBe('Overview > Digital bank');
  await expect(ring(editor)).toHaveCount(1);
  await hasNoLabel(editor);
  // Ctrl+Enter turned Select on, which does not keep Esc from going up
  await press(editor, 'Escape');
  await expect.poll(() => editor.level()).toBe('Overview');
  expect(await focused(editor)).toBe('Digital bank');
});

// the box in focus, and its level
const at = async (e, level, title) => {
  await expect.poll(() => e.level()).toBe(level);
  await expect.poll(() => focused(e)).toBe(title);
  await showsRing(e, title);
};
// the first box of the level, in the order of Tab
const firstBox = e => e.drawing.locator('.n').first().getAttribute('aria-label').then(titleOf);
const pressed = (e, name) => expect(e.button(name)).toHaveAttribute('aria-pressed', 'true');

for (const tool of ['the hand', 'Select'])
  test(`Enter opens a box with contents with ${tool}, which stays, and focuses its first box`, async ({ editor }) => {
    await editor.page.setViewportSize(LARGE);
    await editor.open(model('three-levels'));
    await (tool === 'Select' ? editor.useSelect() : editor.useHand());
    await enterDiagram(editor);
    await editor.box('Digital bank').focus();
    await press(editor, 'Enter');
    await at(editor, 'Overview > Digital bank', await firstBox(editor));
    await expect(editor.panel).toBeHidden();
    if (tool === 'Select') await pressed(editor, 'Select');
    else {
      await expect(editor.button('Select')).toHaveAttribute('aria-pressed', 'false');
      await expect(editor.button('Connect')).toHaveAttribute('aria-pressed', 'false');
    }
    await hasNoLabel(editor);
    // one Esc goes up, to the box that was left, and the tool stays
    await press(editor, 'Escape');
    await at(editor, 'Overview', 'Digital bank');
    await expect(editor.button('Select')).toHaveAttribute('aria-pressed', String(tool === 'Select'));
  });

test('several levels down and up with the keyboard only', { tag: '@browsers' }, async ({ editor }) => {
  await editor.open(
    'a = service "A" {\n b = service "B"\n c = service "C" {\n  d = service "D" {\n   e = service "E"\n  }\n }\n}\n',
  );
  await enterDiagram(editor);
  const trail = [];
  // down, by the first box of each level, or the one after it
  let level = 'Overview';
  for (const title of ['A', 'C', 'D']) {
    if (title === 'C') await press(editor, 'Tab');
    await expect(editor.box(title)).toBeFocused();
    await press(editor, 'Enter');
    trail.push([level, title]);
    level += ' > ' + title;
    await at(editor, level, await firstBox(editor));
  }
  for (const [above, title] of trail.reverse()) {
    await press(editor, 'Escape');
    await at(editor, above, title);
  }
});

test('Esc after entering with the mouse focuses the box left, and the double-click shows no ring', async ({ editor }) => {
  await editor.open(model('three-levels'));
  await editor.enter('Digital bank');
  await expect(ring(editor)).toHaveCount(0);
  await press(editor, 'Escape');
  await at(editor, 'Overview', 'Digital bank');
});

test('Enter on a person with nothing inside only says so', async ({ editor }) => {
  await editor.open(S.replace('service "Middle"', 'person "Middle"'));
  await enterDiagram(editor);
  for (const tool of ['hand', 'Select']) {
    await press(editor, tool === 'Select' ? 'v' : 'h');
    await editor.box('Middle').focus();
    await press(editor, 'Enter', 'Enter');
    await expect(editor.toast).toHaveText('Nothing inside');
    await expect(editor.toast).toHaveAttribute('role', 'status');
    await expect(editor.panel).toBeHidden();
    await expect(editor.drawing.locator('.mark-selected')).toHaveCount(0);
    expect(await focused(editor)).toBe('Middle');
    await expect(editor.button('Select')).toHaveAttribute('aria-pressed', String(tool === 'Select'));
  }
});

for (const key of ['Control+Enter', 'Meta+Enter'])
  test(`${key} opens the properties, with or without contents, and closing goes back to the box`, async ({ editor }) => {
    await editor.open(model('three-levels'));
    await enterDiagram(editor);
    const titles = await editor.titles();
    expect(titles.length).toBeGreaterThan(1);
    for (const title of titles) {
      await editor.box(title).focus();
      await press(editor, key);
      await expect(editor.panel.getByLabel('Title')).toBeFocused();
      await expect(editor.panel.getByLabel('Title')).toHaveValue(title);
      await press(editor, 'Escape');
      await expect(editor.panel).toBeHidden();
      await at(editor, 'Overview', title);
    }
  });

test('the space bar on a focused box does as Enter, and held after a click gives the hand', async ({ editor }) => {
  await editor.page.setViewportSize(LARGE);
  await editor.open(model('three-levels'));
  await enterDiagram(editor);
  await editor.box('Digital bank').focus();
  await press(editor, 'Space');
  await at(editor, 'Overview > Digital bank', await firstBox(editor));
  await hasNoLabel(editor);
  await press(editor, 'Escape');
  await at(editor, 'Overview', 'Digital bank');
  // after the mouse, the space bar is for the hand
  await editor.useSelect();
  await editor.box('Digital bank').click(await editor.point('Digital bank'));
  await editor.page.keyboard.down('Space');
  await expect(editor.page.locator('#canvas')).toHaveClass(/\bhand\b/);
  await editor.page.keyboard.up('Space');
  await expect(editor.page.locator('#canvas')).toHaveClass(/\bselect\b/);
  expect(await editor.level()).toBe('Overview');
});

test('with Connect, Enter chooses the origin and then the target', async ({ editor }) => {
  await editor.open('a = web "A" {\n  x = service "X"\n}\nb = service "B"\n');
  await editor.page.locator('#toolbar [data-tool=connect]').click();
  await enterDiagram(editor);
  await editor.box('A').focus();
  await press(editor, 'Enter');
  await expect(editor.drawing.locator('.mark-link')).toHaveCount(1);
  expect(await editor.level()).toBe('Overview');
  await editor.box('B').focus();
  await press(editor, 'Enter');
  await expect.poll(() => editor.lines(/->/)).toEqual([expect.stringContaining('a -> b')]);
});

// after Details, with boxes from outside that are linked to it, or with no other box at all
for (const [what, text] of [
  ['with a box from outside', 'b = service "Other"\na = web "Middle"\na -> b "Calls"\n'],
  ['with no other box', 'a = web "Middle"\n'],
])
  test(`a level still empty, ${what}: the focus goes to its box, and one Esc goes back`, async ({ editor }) => {
    await editor.open(text);
    await enterDiagram(editor);
    await editor.box('Middle').focus();
    await press(editor, 'Control+Enter');
    await editor.panel.getByRole('button', { name: 'Details', exact: true }).focus();
    await press(editor, 'Enter');
    await expect.poll(() => editor.level()).toBe('Overview > Middle');
    await at(editor, 'Overview > Middle', 'Middle');
    // with nothing selected, only one Esc goes up
    await expect(editor.panel).toBeHidden();
    await expect(editor.drawing.locator('.mark-selected')).toHaveCount(0);
    await press(editor, 'Escape');
    await at(editor, 'Overview', 'Middle');
    // the same with its box selected first: one Esc for the selection, and one to go up
    await press(editor, 'Control+Enter');
    await editor.panel.getByRole('button', { name: 'Details', exact: true }).focus();
    await press(editor, 'Enter');
    await at(editor, 'Overview > Middle', 'Middle');
    await press(editor, 'Control+Enter');
    await expect(editor.panel).toBeVisible();
    await press(editor, 'Escape');
    await expect(editor.panel).toBeHidden();
    await expect(editor.drawing.locator('.mark-selected')).toHaveCount(0);
    await at(editor, 'Overview > Middle', 'Middle');
    await press(editor, 'Escape');
    await at(editor, 'Overview', 'Middle');
  });

// the panel opened with the mouse, and its button pressed with the keyboard
test('the Open button of the panel, by the keyboard, focuses the first box of the level', async ({ editor }) => {
  await editor.open(model('three-levels'));
  await editor.select('Digital bank');
  await editor.panel.getByRole('button', { name: 'Open', exact: true }).press('Enter');
  await at(editor, 'Overview > Digital bank', await firstBox(editor));
});

// A with C, which has D inside, which has E; beside C, B
const NESTED =
  'a = service "A" {\n b = service "B"\n c = service "C" {\n  d = service "D" {\n   e = service "E"\n  }\n }\n c right-of b\n}\n';
// into A, with the frames taken by hand: what is pressed next, before running them, is pressed on the way
const onTheWay = async e => {
  await e.open(NESTED);
  const frames = await handFrames(e.page);
  await enterDiagram(e);
  await e.box('A').focus();
  return frames;
};
const run = async (e, frames) => {
  await expect.poll(() => frames.pending()).toBeGreaterThan(0);
  await frames.run();
};

test('an arrow key pressed on the way into a level moves from the box that has the focus there', async ({ editor }) => {
  const frames = await onTheWay(editor);
  await press(editor, 'Enter', 'ArrowRight');
  await frames.run();
  await at(editor, 'Overview > A', 'C');
});

test('Enter pressed on the way out of a level opens the box that has the focus there', async ({ editor }) => {
  const frames = await onTheWay(editor);
  await press(editor, 'Enter');
  await run(editor, frames);
  await press(editor, 'ArrowRight', 'Enter');
  await run(editor, frames);
  await at(editor, 'Overview > A > C', 'D');
  // out of D again: Enter is for D, which has something inside, and not for E, which has nothing
  await press(editor, 'Enter');
  await run(editor, frames);
  await at(editor, 'Overview > A > C > D', 'E');
  await press(editor, 'Escape', 'Enter');
  await frames.run();
  await at(editor, 'Overview > A > C > D', 'E');
  await expect(editor.toast).toBeHidden();
});

test('Ctrl+Enter pressed on the way into a level opens the box that has the focus there', async ({ editor }) => {
  const frames = await onTheWay(editor);
  await press(editor, 'Enter', 'Control+Enter');
  await frames.run();
  await expect(editor.panel.getByLabel('Title')).toHaveValue('B');
  await expect(editor.panel.getByLabel('Title')).toBeFocused();
  expect(await editor.level()).toBe('Overview > A');
});

// the repeated keys of a key held down, which also arrive at once on the way
test('a held Enter goes down one level only', async ({ editor }) => {
  // every level has one box, with something inside, so each repeat could go on
  await editor.open('a = service "A" {\n b = service "B" {\n  c = service "C" {\n   d = service "D"\n  }\n }\n}\n');
  await enterDiagram(editor);
  await editor.box('A').focus();
  for (let i = 0; i < 4; i++) await editor.page.keyboard.down('Enter');
  await editor.page.keyboard.up('Enter');
  await at(editor, 'Overview > A', 'B');
});

test('a held Escape goes up one level only, and does not leave the tool on the Overview', async ({ editor }) => {
  const hold = async () => {
      for (let i = 0; i < 4; i++) await editor.page.keyboard.down('Escape');
      await editor.page.keyboard.up('Escape');
    },
    hand = editor.button('Hand');
  await editor.open('a = service "A" {\n b = service "B" {\n  c = service "C" {\n   d = service "D"\n  }\n }\n}\n');
  await enterDiagram(editor);
  await editor.box('A').focus();
  for (const [path, title] of [
    ['Overview > A', 'B'],
    ['Overview > A > B', 'C'],
    ['Overview > A > B > C', 'D'],
  ]) {
    await press(editor, 'Enter');
    await at(editor, path, title);
  }
  await hand.click();
  for (const path of ['Overview > A > B', 'Overview > A', 'Overview']) {
    await hold();
    await expect.poll(() => editor.level()).toBe(path);
    await expect(hand).toHaveAttribute('aria-pressed', 'true');
  }
  await hold();
  await expect(hand).toHaveAttribute('aria-pressed', 'false');
  await expect(editor.button('Select')).toHaveAttribute('aria-pressed', 'true');
});

test('a box out of the screen comes into view when it gets the focus', async ({ editor }) => {
  await editor.open(S);
  for (let i = 0; i < 5; i++) await press(editor, 'Control+=');
  await enterDiagram(editor);
  await editor.box('Middle').focus();
  for (const [key, title] of [
    ['ArrowRight', 'Right'],
    ['ArrowRight', 'Far'],
    ['ArrowLeft', 'Right'],
    ['ArrowLeft', 'Middle'],
    ['ArrowDown', 'Down'],
  ]) {
    await press(editor, key);
    await showsRing(editor, title);
  }
});

// the screen moves, and the zoom stays
test('an arrow key brings a box out of the screen into view, without changing the zoom', async ({ editor }) => {
  await editor.open('a = web "A"\nb = service "B"\nb right-of a\n');
  for (let i = 0; i < 3; i++) await press(editor, 'Control+=');
  await enterDiagram(editor);
  await editor.box('A').focus();
  await showsRing(editor, 'A');
  const zoom = await editor.page.locator('#zoom-level').textContent(),
    [b, canvas] = [await editor.box('B').boundingBox(), await editor.page.locator('#canvas').boundingBox()];
  expect(b.x + b.width).toBeGreaterThan(canvas.x + canvas.width);
  await press(editor, 'ArrowRight');
  await showsRing(editor, 'B');
  expect(await editor.page.locator('#zoom-level').textContent()).toBe(zoom);
});

test('with the mouse, a click on a box shows no ring', async ({ editor }) => {
  await editor.open(S);
  await editor.box('Middle').click(await editor.point('Middle'));
  await expect(ring(editor)).toHaveCount(0);
  await editor.select('Right');
  await expect(ring(editor)).toHaveCount(0);
});

// the outline of the focus, in every button and field: thick enough, with contrast, and not cut by what is around it
for (const theme of ['light', 'dark'])
  test(`the focus always shows, in the buttons and in the panel, in the ${theme} theme`, async ({ editor }) => {
    await editor.open(S);
    if (theme === 'dark') await editor.page.locator('#theme').click();
    const problems = {};
    const walk = async (where, steps) => {
      for (let i = 0; i < steps; i++) {
        await press(editor, 'Tab');
        const p = await editor.page.evaluate(() => {
          const el = document.activeElement;
          if (el === document.body || el.closest('#drawing')) return null;
          const s = getComputedStyle(el),
            name = el.id || el.getAttribute('aria-label') || el.textContent.trim(),
            grow = parseFloat(s.outlineWidth) + parseFloat(s.outlineOffset),
            r = el.getBoundingClientRect(),
            out = [];
          if (s.outlineStyle === 'none' || parseFloat(s.outlineWidth) < 2) out.push('no outline');
          for (let q = el.parentElement; q && q !== document.documentElement; q = q.parentElement) {
            if (getComputedStyle(q).overflow === 'visible') continue;
            const c = q.getBoundingClientRect();
            if (r.left - grow < c.left - 0.5 || r.right + grow > c.right + 0.5) out.push('cut by ' + (q.id || q.tagName));
            if (r.top - grow < c.top - 0.5 || r.bottom + grow > c.bottom + 0.5) out.push('cut by ' + (q.id || q.tagName));
          }
          const canvas = document.createElement('canvas').getContext('2d', { willReadFrequently: true }),
            light = color => {
              canvas.fillStyle = color;
              canvas.fillRect(0, 0, 1, 1);
              const [R, G, B] = [...canvas.getImageData(0, 0, 1, 1).data].map(v =>
                (v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4,
              );
              return 0.2126 * R + 0.7152 * G + 0.0722 * B;
            },
            [a, b] = [light(s.outlineColor), light(getComputedStyle(document.body).backgroundColor)].sort((x, y) => y - x);
          if ((a + 0.05) / (b + 0.05) < 3) out.push('low contrast');
          return [name, out];
        });
        if (p?.[1].length) problems[`${where}: ${p[0]}`] = p[1];
      }
    };
    await editor.button('Menu').focus();
    await walk('page', 45);
    await editor.box('Middle').focus();
    await press(editor, 'Control+Enter');
    await walk('panel', 10);
    await press(editor, 'Escape');
    await editor.page.locator('#toolbar button').last().focus();
    await press(editor, 'Enter');
    await walk('types', 12);
    expect(problems).toEqual({});
  });

// Closing the panel: the focus goes to the box that was in it, and never by itself fades the others

const inPortuguese = async e => {
  await e.menu('Preferences');
  await e.page.getByRole('menuitemradio', { name: 'Português', exact: true }).click();
  await press(e, 'Escape', 'Escape');
};
const LANGUAGES = [
  { language: 'English', close: 'Close panel', remove: 'Delete', kind: 'Service', connection: 'Connection' },
  { language: 'Portuguese', close: 'Fechar painel', remove: 'Excluir', kind: 'Serviço', connection: 'Conexão' },
];
const panelOf = e => e.page.locator('#panel');
// the focus is on the box, with nothing faded, even after the wait
const quietlyOn = async (e, title) => {
  await expect(panelOf(e)).toBeHidden();
  await expect(e.box(title)).toBeFocused();
  // on a phone the toolbar is above, and not beside
  if (e.page.viewportSize().width > 500) await showsRing(e, title);
  else await expect(ring(e)).toBeInViewport({ ratio: 1 });
  await e.waitFocus();
  await expect(e.drawing.locator('.faded')).toHaveCount(0);
};
const PAIR = 'a = web "Shop"\nb = service "Orders"\nc = service "Alone"\na -> b "Calls"\n';

for (const { language, close, remove, kind, connection } of LANGUAGES)
  for (const width of [1440, 390])
    test(`closing the panel leaves the focus on its box, in ${language}, at ${width} px`, { tag: '@browsers' }, async ({
      editor,
    }) => {
      const { page } = editor,
        ways = {
          Esc: () => press(editor, 'Escape'),
          'its button, by the keyboard': () => panelOf(editor).getByRole('button', { name: close }).press('Enter'),
          'Enter in the field': () => press(editor, 'Enter'),
        };
      await editor.open(PAIR);
      await editor.generic();
      if (language !== 'English') await inPortuguese(editor);
      await page.setViewportSize({ width, height: 844 });
      if (width < 500) await page.locator('#screen-diagram').click();
      // a new box, with the keyboard only
      for (const [way, closes] of Object.entries(ways))
        await test.step(`a new box, with ${way}`, async () => {
          await page.locator('#toolbar [data-kind=service]').press('Enter');
          await expect(panelOf(editor).locator('#box-title')).toBeFocused();
          await page.keyboard.type('New ' + way.slice(0, 5));
          await closes();
          // Esc cancels the title, and the new box keeps the name of its type, in English in the text
          await quietlyOn(editor, way === 'Esc' ? 'Service' : 'New ' + way.slice(0, 5));
        });
      // More types goes back to it too, and from it the next box is a key away
      const last = await focused(editor);
      await press(editor, 'a');
      await expect(page.locator('#types-search')).toBeFocused();
      await press(editor, 'Escape');
      await expect(editor.box(last)).toBeFocused();
      // a new arrow, from Alone to Orders
      await page.locator('#toolbar [data-tool=connect]').press('Enter');
      await editor.box('Alone').press('Enter');
      await editor.box('Orders').press('Enter');
      await expect(panelOf(editor)).toContainText(connection);
      await expect(panelOf(editor).locator('#link-sentence')).toBeFocused();
      await page.keyboard.type('Asks');
      await press(editor, 'Escape');
      await quietlyOn(editor, 'Alone');
      // the box deleted from the panel: the focus stays in the drawing
      await press(editor, 'Control+Enter');
      await panelOf(editor).getByRole('button', { name: remove, exact: true }).press('Enter');
      await expect(editor.box('Alone')).toHaveCount(0);
      await expect(panelOf(editor)).toBeHidden();
      await expect(editor.drawing.locator('.n:focus')).toHaveCount(1);
      await expect(ring(editor)).toHaveCount(1);
      await expect(page.locator('#toolbar [data-kind=service]')).toHaveAccessibleName(kind);
    });

test('the button of the panel, with the mouse, leaves the focus on the box with no ring', { tag: '@browsers' }, async ({ editor }) => {
  await editor.open(PAIR);
  for (const [what, choose, title] of [
    ['a box', () => editor.select('Orders'), 'Orders'],
    ['an arrow', () => editor.selectArrow('a', 'b'), 'Shop'],
  ])
    await test.step(what, async () => {
      await choose();
      await editor.panel.locator('input').first().click();
      await editor.button('Close panel').click();
      await expect(editor.panel).toBeHidden();
      await expect(editor.box(title)).toBeFocused();
      await expect(ring(editor)).toHaveCount(0);
      await expect(editor.drawing.locator('.faded')).toHaveCount(0);
    });
});

test('with several boxes selected, closing the panel goes to the last one chosen', async ({ editor }) => {
  await editor.open(PAIR);
  await editor.select('Alone');
  await editor.box('Shop').click({ modifiers: ['Shift'], ...(await editor.point('Shop')) });
  await editor.button('Close panel').press('Enter');
  await quietlyOn(editor, 'Shop');
  await expect(editor.drawing.locator('.mark-selected')).toHaveCount(0);
});

test('only a panel that has the focus gives it back', async ({ editor }) => {
  await editor.open(PAIR);
  // in another box
  await editor.select('Orders');
  await editor.box('Alone').focus();
  await press(editor, 'Escape');
  await expect(editor.panel).toBeHidden();
  await expect(editor.box('Alone')).toBeFocused();
  // in the code, where typing closes the panel
  await editor.select('Shop');
  await editor.code.focus();
  await press(editor, 'Control+End');
  await editor.page.keyboard.type('// x');
  await expect(editor.panel).toBeHidden();
  await expect(editor.code).toBeFocused();
  // Enter in a field, and then a press on the drawing
  await editor.waitDrawing();
  await editor.select('Alone');
  await editor.panel.locator('input').first().press('Enter');
  const c = await editor.drawing.boundingBox();
  await editor.page.mouse.click(c.x + c.width / 2, c.y + 12);
  await expect(editor.panel).toBeHidden();
  await expect(editor.drawing.locator('.n:focus')).toHaveCount(0);
});

test.describe('with touch', () => {
  test.use({ hasTouch: true });
  test('a tap out of the boxes closes the panel and moves neither the focus to a box nor the screen', async ({ editor }) => {
    await editor.open(PAIR);
    await editor.hideCode();
    await editor.select('Orders');
    await editor.panel.locator('input').first().focus();
    // part of the box out of the screen, so that showing it would move the screen
    for (let i = 0; i < 4; i++) await press(editor, 'Control++');
    const c = await editor.drawing.boundingBox(),
      view = await editor.drawing.getAttribute('viewBox'),
      empty = await editor.page.evaluate(({ x, y, width, height }) => {
        for (let i = 1; i < 40; i++)
          for (let j = 1; j < 40; j++) {
            const at = [x + (width * i) / 40, y + (height * j) / 40];
            if (document.elementFromPoint(...at)?.id === 'drawing') return at;
          }
      }, c);
    await editor.page.touchscreen.tap(...empty);
    await expect(editor.panel).toBeHidden();
    await expect(ring(editor)).toHaveCount(0);
    expect(await editor.drawing.getAttribute('viewBox')).toBe(view);
  });
});

test('Ctrl+Z in the panel of a new box leaves the focus in the drawing', async ({ editor }) => {
  await editor.open(PAIR);
  await editor.generic();
  await editor.button('Service').press('Enter');
  await press(editor, 'Control+z');
  await expect(editor.panel).toBeHidden();
  expect(await editor.text()).toBe(PAIR);
  await expect(editor.drawing.locator('.n:focus')).toHaveCount(1);
});
