import { test, expect } from '../../helpers.js';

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
  await expect(editor.toast).toContainText('Boxes arranged');
  const after = await editor.text();
  expect(after).toContain('direction horizontal // keep this note\n  jobs below api // manual');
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
      await editor.button('Auto-arrange').click();
      const text = await editor.text();
      expect(text).toContain('direction horizontal');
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
