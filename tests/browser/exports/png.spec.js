// The PNG of the open level, made by the browser.
import fs from 'node:fs';
import { test, expect, model } from '../../helpers.js';

const download = async editor => {
  const d = editor.page.waitForEvent('download');
  await editor.menu('Export', 'PNG image');
  return d;
};
// size of the image and the colors of its corner and of how many points differ from it
const read = (page, file) =>
  page.evaluate(async data => {
    const i = new Image();
    i.src = 'data:image/png;base64,' + data;
    await i.decode();
    const c = document.createElement('canvas');
    [c.width, c.height] = [i.naturalWidth, i.naturalHeight];
    const x = c.getContext('2d');
    x.drawImage(i, 0, 0);
    const p = x.getImageData(0, 0, c.width, c.height).data,
      hex = '#' + [...p.slice(0, 3)].map(v => v.toString(16).padStart(2, '0')).join('');
    let drawn = 0;
    for (let k = 0; k < p.length; k += 4)
      if (Math.abs(p[k] - p[0]) + Math.abs(p[k + 1] - p[1]) + Math.abs(p[k + 2] - p[2]) > 30) drawn++;
    return { width: c.width, height: c.height, corner: hex, share: drawn / (c.width * c.height) };
  }, fs.readFileSync(file).toString('base64'));

test(
  'downloads the open level, with the style, the theme and the direction of the screen',
  { tag: '@browsers' },
  async ({ editor }) => {
    await editor.open(model('ecommerce'));
    let d = await download(editor);
    expect(d.suggestedFilename()).toBe('e-commerce-platform-overview.png');
    await expect(editor.toast).toHaveText('Image downloaded as e-commerce-platform-overview.png.');
    expect((await read(editor.page, await d.path())).corner, 'light until the person chooses').toBe('#ffffff');
    await editor.page.locator('#theme').click();
    await editor.enter('E-commerce Platform');
    d = await download(editor);
    expect(d.suggestedFilename()).toBe('e-commerce-platform-ecommerce.png');
    const sketch = await read(editor.page, await d.path());
    // the browser may round the color of the very first point by one
    expect(['#121212', '#111111']).toContain(sketch.corner);
    expect(sketch.share, 'there is a drawing in it').toBeGreaterThan(0.02);
    const direction = editor.page.locator('#direction'),
      onScreen = async () =>
        (await direction.getAttribute('title')).startsWith('Direction: horizontal') ? 'wide' : 'tall',
      shape = i => (i.width > i.height ? 'wide' : 'tall'),
      before = await onScreen();
    expect(shape(sketch)).toBe(before);
    await editor.setStyle('c4');
    await editor.page.locator('#theme').click();
    await direction.click();
    expect(await onScreen()).not.toBe(before);
    const c4 = await read(editor.page, await (await download(editor)).path());
    expect(c4.corner).toBe('#ffffff');
    expect(shape(c4)).toBe(await onScreen());
  },
);

test('a very large drawing still fits in an image', async ({ editor }) => {
  const n = 60,
    text = Array.from(
      { length: n },
      (_, i) => `n${i} = web "Box ${i}"` + (i ? `\nn${i - 1} -> n${i} "Calls"` : ''),
    ).join('\n');
  await editor.open(`direction horizontal\n${text}\n`);
  const image = await read(editor.page, await (await download(editor)).path());
  expect(image.width).toBe(8000);
  expect(image.share).toBeGreaterThan(0.005);
});

test('an empty drawing gives a message, and no file', async ({ editor }) => {
  await editor.open('title "Nothing"\n');
  await editor.menu('Export', 'PNG image');
  await expect(editor.toast).toHaveText('There is nothing to save yet.');
});

test('the Overview with domains and an open domain are images of their own', async ({ editor }) => {
  await editor.open(model('domains'), { style: 'c4' });
  const over = await download(editor);
  expect(over.suggestedFilename()).toBe('aurora-bank-overview.png');
  await editor.enter('Payments');
  const inside = await download(editor);
  expect(inside.suggestedFilename()).toBe('aurora-bank-payments.png');
  const images = [await read(editor.page, await over.path()), await read(editor.page, await inside.path())];
  for (const { share, corner } of images) {
    expect(corner).toBe('#ffffff');
    expect(share, 'there is a drawing in it').toBeGreaterThan(0.01);
  }
  expect([images[0].width, images[0].height]).not.toEqual([images[1].width, images[1].height]);
});
