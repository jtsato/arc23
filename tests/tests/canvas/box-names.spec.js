import { test, expect } from '../../helpers.js';

test('a title whose name would hide a reference stays, and the box takes the next free name', async ({ editor }) => {
  const text = 'api = service "API"\ns = system "S" {\n  x = service "X"\n  x -> api "uses"\n}\n';
  await editor.open(text);
  await editor.enter('S');
  await editor.generic();
  await editor.button('Service').click();
  const title = editor.panel.getByLabel('Title');
  await title.fill('Api');
  await title.press('Enter');
  await expect.poll(() => editor.text()).toBe(text.replace('"X"\n', '"X"\n  api2 = service "Api"\n'));
  await expect(editor.panel).toBeHidden();
  await expect(editor.box('Api')).toBeFocused();
  await expect(editor.status).not.toHaveClass(/error/);
});

test('a new box does not take the connection of another one with its name', async ({ editor }) => {
  const text = 'service = system "Payments"\ns = system "S" {\n  w = web "W"\n  w -> service "uses"\n}\n';
  await editor.open(text);
  await editor.enter('S');
  await editor.generic();
  await editor.button('Service').click();
  await expect.poll(() => editor.text()).toBe(text.replace('"W"\n', '"W"\n  service2 = service "Service"\n'));
  await expect(editor.status).not.toHaveClass(/error/);
});
