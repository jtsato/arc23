import { test, expect, model, STYLES, marked } from '../../helpers.js';

const AGENT = model('agent'),
  SYSTEM = 'Always-on agent';
const dragOut = async (editor, title) => {
  const m = await editor.frame(),
    c = editor.box(title),
    b = await c.boundingBox();
  return editor.drag(c, b.x, m.y + m.height + b.height * 1.2, () => editor.toast.innerText());
};

test('dragging out takes the box out of the system, with its connections and the same kind', async ({ editor }) => {
  await editor.open(AGENT);
  await editor.hideCode();
  await editor.enter(SYSTEM);
  expect(await dragOut(editor, 'Credential proxy')).toBe(
    `Drop: “Credential proxy” leaves “${SYSTEM}”. 2 connections move with it`,
  );
  expect((await editor.text()).split('\n')).toContain(
    'proxy = auth "Credential proxy" "The agent never sees the passwords"',
  );
  expect(await editor.lines(/proxy ->|-> proxy/)).toEqual([
    'run.tools -> proxy "Calls other systems through the"',
    'proxy -> services "Adds the credential and calls the"',
  ]);
  await expect(editor.box('Other systems'), 'what was linked only to it still shows').toBeVisible();
  await editor.undo();
  expect(await editor.text()).toBe(AGENT);
});

for (const title of [
  'Event handler',
  'Event inbox',
  'Worker',
  'Agent run',
  'Memory',
  'Timers',
  'Scheduler',
  'Outbox',
  'Dispatcher',
  'Credential proxy',
])
  test(`taking out "${title}" keeps the order of the others`, async ({ editor }) => {
    await editor.page.setViewportSize({ width: 1900, height: 1000 });
    await editor.open(AGENT);
    await editor.hideCode();
    await editor.enter(SYSTEM);
    const a = await editor.places();
    await dragOut(editor, title);
    const d = await editor.places(),
      o = Object.keys(a).filter(i => i.startsWith('agent.') && d[i]);
    expect(o.length).toBe(9);
    const swaps = o.flatMap((i, j) =>
      o
        .slice(0, j)
        .filter(q =>
          [0, 1].some(
            e =>
              Math.abs(a[i][e] - a[q][e]) > 40 &&
              Math.abs(d[i][e] - d[q][e]) > 40 &&
              (a[i][e] - a[q][e]) * (d[i][e] - d[q][e]) < 0,
          ),
        )
        .map(q => `${i} x ${q}`),
    );
    expect(swaps).toEqual([]);
  });

test('takes its contents along and brings them back', async ({ editor }) => {
  await editor.open(AGENT);
  await editor.hideCode();
  await editor.enter(SYSTEM);
  await dragOut(editor, 'Agent run');
  expect((await editor.text()).split('\n')).toContain('  loop = ai "Agent loop" "Thinks, uses tools and decides"');
  const m = await editor.frame();
  expect(
    await editor.drag(editor.box('Agent run'), m.x + m.width / 2, m.y + m.height / 2, () => editor.toast.innerText()),
  ).toContain(`enters “${SYSTEM}”`);
  expect((await editor.text()).split('\n')).toContain('    loop = ai "Agent loop" "Thinks, uses tools and decides"');
  const sorted = t =>
    t
      .split('\n')
      .map(l => l.trim())
      .filter(l => l && !/^(direction|\w+ (below|above|right-of|left-of))/.test(l))
      .sort();
  expect(sorted(await editor.text())).toEqual(sorted(AGENT));
});

test('a repeated name gets a number, and each arrow stays on the right box', async ({ editor }) => {
  await editor.open(
    'a = system "System A" {\n  db = database "One"\n  x = service "X"\n  x -> db "Uses"\n}\ndb = database "Two"\na.x -> db "Reads"\n',
  );
  await editor.hideCode();
  await editor.enter('System A');
  await dragOut(editor, 'One');
  await expect(editor.toast).toContainText('it became db2');
  expect(await editor.lines(/"One"|"Uses"|"Reads"/)).toEqual([
    'x -> db2 "Uses"',
    'db2 = database "One"',
    'a.x -> db "Reads"',
  ]);
});

test('people do not enter systems', async ({ editor }) => {
  await editor.open(AGENT);
  await editor.hideCode();
  await editor.enter(SYSTEM);
  const m = await editor.frame();
  expect(
    await editor.drag(editor.box('User'), m.x + m.width / 2, m.y + m.height / 2, () => editor.toast.innerText()),
  ).toBe('People always stay outside systems');
  expect(await editor.text()).toBe(AGENT);
});

test('a box with no connection leaves the level, and the screen goes with it', async ({ editor }) => {
  await editor.open('s = system "S" {\n  a = web "A"\n  b = web "B"\n}\n');
  await editor.hideCode();
  await editor.enter('S');
  await dragOut(editor, 'B');
  await expect(editor.toast).toHaveText('“B” is now in the Overview. Ctrl+Z undoes it.');
  expect(await editor.level()).toBe('Overview');
  expect(await editor.titles()).toEqual(['B', 'S']);
  expect(await marked(editor)).toEqual(['B']);
  await editor.enter('S');
  expect(await editor.titles()).toEqual(['A']);
});

// in the Overview, dropping on the system changes the owner, and not only the position
const LOOSE =
  's = system "System" {\n  a = service "A"\n  c = service "C"\n}\no = system "Empty"\np = person "Person"\ns.a -> o "Uses"\np -> s.a "Uses"\n';

for (const style of STYLES)
  test(`putting a box back in the system from the Overview, in ${style}`, async ({ editor }) => {
    await editor.open(LOOSE, { style });
    await editor.hideCode();
    await editor.enter('System');
    await dragOut(editor, 'C');
    // it is out of the system: the screen goes with it to the Overview
    expect(await editor.level()).toBe('Overview');
    expect(await editor.titles()).toEqual(['C', 'Empty', 'Person', 'System']);
    expect(await marked(editor)).toEqual(['C']);
    await editor.page.keyboard.press('Escape');
    await editor.page.keyboard.press('Escape');
    await expect.poll(() => editor.level()).toBe('Overview');
    if (style === 'c4') await expect(editor.box('C')).toContainText('[Software System]');
    const s = await editor.box('System').boundingBox(),
      [toast, orange] = await editor.drag(editor.box('C'), s.x + s.width / 2, s.y + s.height / 2, async () => [
        await editor.toast.innerText(),
        await editor.drawing.locator('#overlay rect[stroke="#e8590c"]').count(),
      ]);
    expect(toast).toBe('Drop: “C” enters “System”');
    expect(orange).toBe(1);
    expect(await editor.text()).toContain('\n  c = service "C"\n}');
    await expect(editor.box('C')).toHaveCount(0);
    await editor.enter('System');
    if (style === 'c4') await expect(editor.box('C')).toContainText('[Container]');
    else await expect(editor.box('C')).toBeVisible();
  });

test('in the Overview: an empty system also takes boxes, people do not enter, and near the edge only the position changes', async ({
  editor,
}) => {
  await editor.open(LOOSE);
  let v = await editor.box('Empty').boundingBox();
  expect(
    await editor.drag(editor.box('Person'), v.x + v.width / 2, v.y + v.height / 2, () => editor.toast.innerText()),
  ).not.toContain('enters');
  expect((await editor.text()).split('\n')).toContain('p = person "Person"');
  await editor.write(LOOSE + 'w = worker "Loose"\n');
  v = await editor.box('Empty').boundingBox();
  await editor.drag(editor.box('Loose'), v.x + v.width / 2, v.y + v.height / 2);
  expect(await editor.text()).toContain('o = system "Empty" {\n  w = worker "Loose"\n}');
  await editor.undo();
  v = await editor.box('Empty').boundingBox();
  expect(
    await editor.drag(editor.box('Loose'), v.x + v.width / 2, v.y + v.height * 1.3, () => editor.toast.innerText()),
  ).not.toContain('enters');
});
