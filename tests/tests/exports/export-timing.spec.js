// What leaves the editor right after a key has what was just typed; with an error in the text, the last valid drawing.
import fs from 'node:fs';
import { test, expect } from '../../helpers.js';

const open = async editor => {
  await editor.open('a = system "A"');
  await editor.page.clock.install();
  await editor.page.clock.pauseAt(await editor.page.evaluate(() => Date.now() + 1000));
};
const width = file => fs.readFileSync(file).readUInt32BE(16);
const png = async editor => {
  const d = editor.page.waitForEvent('download');
  await editor.menu('Export', 'PNG image');
  return width(await (await d).path());
};

for (const [name, item] of [
  ['draw.io', 'menu-drawio'],
  ['Excalidraw', 'menu-excalidraw'],
])
  test(`the copy to ${name} has what was just typed, or the last valid drawing`, async ({ editor }) => {
    await open(editor);
    const copy = async () => {
      await editor.page.evaluate(() => navigator.clipboard.writeText(''));
      await editor.button('Menu').click();
      await editor.page.locator('#menu-export').click();
      await editor.page.locator('#' + item).click();
      await expect.poll(() => editor.copied()).not.toBe('');
      return editor.copied();
    };
    await editor.code.fill('a = system "A"\nnew = system "Newest"');
    expect(await copy()).toContain('Newest');
    await editor.code.fill('a = system "A"\nnew = system "Newest"\nother = system "Other"\nbroken');
    const last = await copy();
    expect(last).toContain('Newest');
    expect(last).not.toContain('Other');
  });

test('the PNG has what was just typed, or the last valid drawing', async ({ editor }) => {
  await open(editor);
  const row = n => 'direction horizontal\n' + Array.from({ length: n }, (_, i) => `n${i} = system "N${i}"` + (i ? `\nn${i - 1} -> n${i}` : '')).join('\n');
  const one = await png(editor);
  await editor.code.fill(row(3));
  const three = await png(editor);
  expect(three).toBeGreaterThan(one);
  await editor.code.fill(row(5) + '\nbroken');
  expect(await png(editor)).toBe(three);
});
