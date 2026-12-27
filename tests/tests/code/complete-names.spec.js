import { test, expect } from '../../helpers.js';

test('completion uses resolvable paths and omits a shadowed root box', async ({ editor }) => {
  const text = `same = service "Root same"
other = system "Other" {
  api = service "Other API"
}
outer = system "Outer" {
  target = service "Target"
  same = service "Local same"
  deep = system "Deep" {
    local = service "Local"
    local ->
  }
}
`;
  await editor.open(text);
  await editor.code.evaluate(s => {
    const i = s.value.indexOf('local ->') + 'local ->'.length;
    s.focus();
    s.setSelectionRange(i, i);
  });
  await editor.page.keyboard.press('Control+Space');
  const list = editor.page.getByRole('listbox', { name: 'Suggestions' });
  const names = await list.locator('b').allTextContents();
  expect(names).toContain('same');
  expect(names).toContain('target');
  expect(names).toContain('other.api');
  expect(names).not.toContain('api');
  expect(names).not.toContain('outer.same');
  await expect(list.getByRole('option').filter({ hasText: 'Root same' })).toHaveCount(0);
});
