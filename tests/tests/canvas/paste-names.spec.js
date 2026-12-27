import { test, expect } from '../../helpers.js';

test('pasting renames a shadowing inner box and preserves the external connection', async ({ editor }) => {
  const clip = `ex = external "External" {
  s = service "Shadow"
  child = service "Child"
  child -> b "Uses"
}
b = service "Target"`;
  await editor.open('s = system "Destination"');
  await editor.enter('Destination');
  await editor.page.evaluate(text => {
    const data = new DataTransfer();
    data.setData('text/plain', text);
    document.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }));
  }, clip);
  await expect(editor.status).not.toHaveClass(/error/);
  await expect(editor.code).toHaveValue(/s2 = service "Shadow"/);
  await expect(editor.code).toHaveValue(/child -> s\.b "Uses"/);
});
