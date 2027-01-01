import fs from 'node:fs';
import path from 'node:path';
import { test, expect, EXAMPLES } from '../../helpers.js';

const flow = `app = system "Application" {
  metadata {
    direction : "north"
  }
  ui = web "UI"
  api = service "API"
  db = database "Data"
  jobs = worker "Jobs"
  ui -> api "Calls"
  api -> db "Reads"
  api --> jobs "Schedules"
  direction vertical // keep this note
  jobs below api // manual
}
user = person "User"
user -> app.ui "Uses"
// after the level
`;

test('Auto-arrange edits only this level immediately and a single undo restores the source', { tag: '@browsers' }, async ({ editor }) => {
  const { page } = editor;
  await editor.open(flow);
  await editor.enter('Application');
  await editor.button('Auto-arrange').click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(editor.toast).toContainText('Elements arranged');
  const after = await editor.text();
  expect(after).toContain('direction vertical // keep this note\n  jobs below api // manual');
  expect(after).toContain('direction : "north"');
  expect(after.endsWith(flow.slice(flow.indexOf('\n}\n')))).toBe(true);
  const layoutHints = async () => (await editor.hints()).filter(line => !/^direction\s*:/.test(line));
  expect(await layoutHints()).toHaveLength(5);
  await editor.button('Auto-arrange').click();
  expect(await editor.text()).toBe(after);
  await page.keyboard.press('Control+z');
  expect(await editor.text()).toBe(flow);
  await editor.button('Auto-arrange').click();
  expect(await editor.text()).toBe(after);
  await editor.button('Clear positions').click();
  expect(await layoutHints()).toEqual([]);
  expect(await editor.text()).toContain('direction : "north"');
  await page.keyboard.press('Control+z');
  expect(await editor.text()).toBe(after);
});

test('Direction turns arranged boxes and each click takes one undo', async ({ editor }) => {
  const { page } = editor;
  await editor.open(flow);
  await editor.enter('Application');
  await editor.button('Auto-arrange').click();
  const vertical = await editor.text();
  const checkSides = async () => {
    const titles = { ui: 'UI', api: 'API', db: 'Data', jobs: 'Jobs', user: 'User' };
    const positions = (await editor.hints()).filter(line => !line.startsWith('direction'));
    expect(positions).toHaveLength(4);
    await expect.poll(async () => {
      const boxes = {};
      for (const [id, title] of Object.entries(titles)) boxes[id] = await editor.box(title).boundingBox();
      return positions.filter(line => {
        const [id, side, ref] = line.split(/\s+/), box = boxes[id], other = boxes[ref];
        if (side === 'below') return box.y < other.y + other.height;
        if (side === 'above') return other.y < box.y + box.height;
        if (side === 'right-of') return box.x < other.x + other.width;
        return other.x < box.x + box.width;
      });
    }).toEqual([]);
  };
  await checkSides();
  await page.locator('#direction').click();
  const horizontal = await editor.text();
  expect(horizontal).toContain('direction horizontal // keep this note\n  jobs right-of api // manual');
  await checkSides();
  await page.locator('#direction').click();
  expect(await editor.text()).toBe(vertical);
  for (const source of [horizontal, vertical, flow]) {
    await page.keyboard.press('Control+z');
    expect(await editor.text()).toBe(source);
  }
});

test('both position commands fit beside history on a small screen', async ({ editor }) => {
  await editor.page.setViewportSize({ width: 360, height: 740 });
  await editor.open(flow, { style: 'c4-classic' });
  await editor.hideCode();
  await editor.painted();
  const history = await editor.page.locator('#history').boundingBox();
  for (const label of ['Auto-arrange', 'Clear positions']) {
    const button = editor.button(label);
    await expect(button).toBeInViewport({ ratio: 1 });
    const rect = await button.boundingBox();
    expect(rect.x >= history.x + history.width || rect.y >= history.y + history.height).toBe(true);
  }
});

test('the position commands become icons by the room of the drawing, and keep their names', async ({ editor }) => {
  const { page } = editor;
  await editor.open(flow);
  await editor.hideCode();
  for (const [width, ...icons] of [[961, 0, 0], [960, 1, 0], [720, 1, 0], [560, 1, 1], [360, 1, 1], [961, 0, 0]]) {
    await page.setViewportSize({ width, height: 800 });
    for (const [i, name] of ['Auto-arrange', 'Clear positions'].entries()) {
      await expect(editor.button(name).locator('svg').filter({ visible: true }), `${name} at ${width}`).toHaveCount(icons[i]);
      await expect(editor.button(name)).toHaveAccessibleName(name);
    }
  }
});

test('Auto-arrange works without hints in either theme and with every toolbar cloud', async ({ editor }) => {
  const { page } = editor, original = flow.replace(/  direction vertical[^}]+/, '');
  await editor.open(original);
  await editor.enter('Application');
  let expected;
  for (const theme of [0, 1]) {
    if (theme) await page.locator('#theme').click();
    for (const cloud of ['Cloud-agnostic', 'Amazon Web Services (AWS)', 'Microsoft Azure', 'Google Cloud (GCP)']) {
      await page.locator('#cloud').click();
      await page.getByRole('menuitemradio', { name: cloud }).click();
      await expect(editor.button('Clear positions')).toBeDisabled();
      const title = await page.locator('#direction').getAttribute('title');
      const [, direction] = title.match(/^Direction: (horizontal|vertical)\./);
      await editor.button('Auto-arrange').click();
      const text = await editor.text();
      expect(text).toContain('direction ' + direction);
      expected ??= text;
      expect(text).toBe(expected);
      await page.keyboard.press('Control+z');
      expect(await editor.text()).toBe(original);
    }
  }
});

// the drawing is made again in the middle of the press: with the button written again, WebKit gives no click
test('a press on Clear positions right after typing is not lost', { tag: '@browsers' }, async ({ editor }) => {
  const { page } = editor;
  await page.setViewportSize({ width: 1500, height: 900 });
  await editor.open(flow);
  await editor.enter('Application');
  for (const [wait, hold] of [[0, 300], [150, 100], [200, 200]]) {
    const b = await editor.button('Clear positions').boundingBox();
    await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
    await editor.code.focus();
    await page.keyboard.press('Control+End');
    await page.keyboard.type('// more');
    await page.waitForTimeout(wait);
    await page.mouse.down();
    await page.waitForTimeout(hold);
    await page.mouse.up();
    await expect.poll(() => editor.text(), `${wait} + ${hold}`).not.toContain('jobs below api');
    await editor.open(flow);
    await editor.enter('Application');
  }
});

// with fewer than two elements inside, the neighbors are what there is to arrange
const AGENT = fs.readFileSync(path.join(EXAMPLES, 'always-on-agent.arc'), 'utf8').replace(/\r\n/g, '\n'),
  MAINFRAME = `web = system "Internet Banking" {
  api = service "API"
}
staff = staff "Customer Service"
mainframe = system "Mainframe"
atm = system "ATM"
office = staff "Back Office"
web -> mainframe "Gets account information from"
staff -> mainframe "Uses"
atm -> mainframe "Uses"
office -> mainframe "Uses"
`,
  // on how many sides of the middle there are neighbors, where one in a corner is before or after it in the direction. The
  // middle is the frame of an empty system, or the open component
  sidesUsed = (editor, level, direction) =>
    editor.drawing.evaluate((s, [level, direction]) => {
      const own = s.querySelector(`.n[data-id="${level}"]:not(.level-box)`),
        rect = e => e.getBoundingClientRect(),
        m = rect(own ?? s.querySelector('.level-box > rect, :scope > rect')),
        sides = [...s.querySelectorAll('.n:not(.level-box)')].filter(n => n !== own).map(n => {
          const b = rect(n),
            across = [m.left - b.right, b.left - m.right],
            down = [m.top - b.bottom, b.top - m.bottom],
            gaps = direction === 'horizontal' ? [...across, ...down] : [...down, ...across];
          return gaps.findIndex(gap => gap > 0);
        });
      return new Set(sides).size;
    }, [level, direction]);

for (const [name, text, level] of [['an empty system', MAINFRAME, 'mainframe'], ['an open component', AGENT, 'agent.run.loop']])
  for (const [direction, size] of Object.entries({ horizontal: { width: 1440, height: 900 }, vertical: { width: 700, height: 1300 } }))
    test(`Auto-arrange distributes the neighbors around ${name}, ${direction}, with one undo`, { tag: '@browsers' }, async ({ editor }) => {
      const { page } = editor;
      await page.setViewportSize(size);
      for (const style of ['sketch', 'c4', 'c4-classic']) {
        await editor.open(text, { style });
        await editor.hideCode();
        await page.evaluate(id => Arc23.editor.goTo(id), level);
        await editor.painted();
        // the direction that the screen has, with none in the text
        if (!(await page.locator('#direction').getAttribute('title')).startsWith(`Direction: ${direction}`)) {
          await page.locator('#direction').click();
          await editor.painted();
        }
        const source = await editor.text(),
          before = await sidesUsed(editor, level, direction);
        await editor.button('Auto-arrange').click();
        await expect(editor.toast).toContainText('Elements arranged');
        const after = await editor.text();
        expect(after).toContain(`direction ${direction}`);
        await expect.poll(() => sidesUsed(editor, level, direction), style).toBeGreaterThanOrEqual(3);
        expect(before).toBeLessThan(3);
        // again: nothing to improve, and Clear positions is there to start over
        await editor.button('Auto-arrange').click();
        await expect(editor.toast).toHaveText('No better arrangement found. To start over, use Clear positions.');
        await expect(editor.button('Clear positions')).toBeEnabled();
        expect(await editor.text()).toBe(after);
        await page.locator('#drawing').focus();
        await page.keyboard.press('Control+z');
        expect(await editor.text()).toBe(source);
      }
    });

test('with no positions, the message does not suggest Clear positions, which is disabled', { tag: '@browsers' }, async ({ editor }) => {
  const { page } = editor;
  await editor.open('a = system "A"\nb = system "B"\na -> b "Calls"\n');
  await page.evaluate(() => Arc23.editor.goTo('b'));
  await expect(editor.button('Clear positions')).toBeDisabled();
  await editor.button('Auto-arrange').click();
  await expect(editor.toast).toHaveText('No better arrangement found.');
});

for (const [language, button, sentence] of [
  ['en', 'Auto-arrange', 'This level has too many connections to arrange.'],
  ['pt', 'Organizar', 'Este nível tem conexões demais para organizar.'],
])
  test(`with too many connections around a system, Auto-arrange says that it did not try, in ${language}`, { tag: '@browsers' }, async ({ editor }) => {
    const { page } = editor,
      text = `s = system "Hub"\n${Array.from({ length: 31 }, (_, i) => `x${i} = system "Neighbor ${i}"\ns -> x${i} "Reads"`).join('\n')}\n`;
    await editor.open();
    await page.evaluate(l => localStorage.setItem('language-v1', l), language);
    await page.reload();
    await page.locator('#screen-both').click();
    await editor.code.fill(text);
    await editor.waitDrawing();
    await page.evaluate(() => Arc23.editor.goTo('s'));
    await page.locator('#direction').click();
    const turned = await editor.text();
    expect(turned).not.toBe(text);
    await editor.button(button).click();
    await expect(editor.toast).toHaveText(sentence);
    expect(await editor.text()).toBe(turned);
    // no step of its own: one undo takes back the direction, which came before it
    await page.locator('#undo').click();
    expect(await editor.text()).toBe(text);
  });

test('in the vertical Overview, Auto-arrange leaves the direction and the position of the person as typed', { tag: '@browsers' }, async ({ editor }) => {
  const text = `direction vertical
${['a', 'b', 'c', 'd', 'e', 'f'].map(id => `${id} = system "${id.toUpperCase()}"`).join('\n')}
a -> b "1"
a -> c "2"
a -> d "3"
b -> e "4"
c -> e "5"
d -> f "6"
e -> f "7"
f -> a "8"
d right-of a // mine
`;
  await editor.open(text);
  await editor.button('Auto-arrange').click();
  await expect(editor.toast).toContainText('Elements arranged');
  const after = await editor.text();
  expect(after.startsWith(text)).toBe(true);
  expect(after.length).toBeGreaterThan(text.length);
});

test('on an empty drawing, Auto-arrange says that nothing is better', { tag: '@browsers' }, async ({ editor }) => {
  const errors = [];
  editor.page.on('pageerror', e => errors.push(e.message));
  await editor.open();
  for (const text of ['', 'title "Empty"\n']) {
    await editor.code.fill(text);
    await expect(editor.page.locator('#drawing [data-id]')).toHaveCount(0);
    await expect(editor.button('Clear positions')).toBeDisabled();
    await editor.button('Auto-arrange').click();
    await expect(editor.toast).toHaveText('No better arrangement found.');
    await editor.button('Close message').click();
    await expect(editor.toast).toBeHidden();
    expect(await editor.text()).toBe(text);
  }
  expect(errors).toEqual([]);
});
