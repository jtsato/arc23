import { test, expect } from '../../helpers.js';

test('the PNG uses the lifebuoy and the drawing theme colors', async ({ editor }) => {
  await editor.open('a = auth "A"\nb = ai "B"');
  await editor.page.evaluate(() => {
    const src = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, 'src');
    Object.defineProperty(HTMLImageElement.prototype, 'src', {
      configurable: true, get: src.get,
      set(value) {
        if (value.startsWith('data:image/svg')) window.pngSvg = decodeURIComponent(value.split(',')[1]);
        src.set.call(this, value);
      },
    });
  });
  for (let i = 0; i < 2; i++) {
    const expected = await editor.page.evaluate(() => {
      const { scene } = Arc23.editor.state;
      return Arc23.ROLE_COLORS.support[Arc23.themeColors(scene).tone];
    });
    const download = editor.page.waitForEvent('download');
    await editor.menu('Export', 'PNG image');
    expect(await (await download).failure()).toBeNull();
    const svg = await editor.page.evaluate(() => window.pngSvg);
    expect(svg).toContain(`data-kind="lifebuoy" fill="none" stroke="${expected}"`);
    await editor.page.locator('#theme').click();
  }
});
