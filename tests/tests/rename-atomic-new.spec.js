import { test, expect } from '../helpers.js';

test('a rejected automatic rename restores the text before typing the title', async ({ editor }) => {
  const text = 'a = system "A"\ns = system "S" {\n  x = service "X"\n  a -> x "uses"\n}\n';
  await editor.open(text);
  await editor.enter('S');
  await editor.generic();
  await editor.button('Service').click();
  const before = await editor.text();
  const title = editor.panel.getByLabel('Title');
  await title.fill('A');
  await title.press('Enter');
  await expect(editor.toast).toContainText('Rename');
  expect(await editor.text()).toBe(before);
  await expect(editor.panel.getByLabel('Title')).toHaveValue('Service');
  await expect(editor.status).not.toHaveClass(/error/);
});
