// Light and dark theme of the diagram, apart from the style.
import { test, expect, model, cli, render, modelPath, newFolder, MODELS } from '../helpers.js';

const background = e => e.page.locator('#canvas').evaluate(c => getComputedStyle(c).backgroundColor),
  button = e => e.page.locator('#theme');
const WHITE = 'rgb(255, 255, 255)',
  BLACK = 'rgb(18, 18, 18)';

test(
  'changing the theme of Sketch does not touch the code, the positions or the zoom, and it is kept',
  { tag: '@browsers' },
  async ({ editor }) => {
    await editor.open(model('store'));
    await editor.enter('Store on GCP');
    expect(await background(editor)).toBe(BLACK);
    await expect(button(editor)).toHaveAttribute('title', 'Diagram in dark theme. Switch to light');
    await editor.button('Zoom in').click();
    const v = await editor.drawing.getAttribute('viewBox'),
      l = await editor.places();
    await button(editor).click();
    expect(await background(editor)).toBe(WHITE);
    expect(await editor.drawing.getAttribute('viewBox')).toBe(v);
    expect(await editor.places()).toEqual(l);
    expect(await editor.text()).toBe(model('store'));
    await editor.page.reload();
    expect(await background(editor)).toBe(WHITE);
    await button(editor).click();
    expect(await background(editor)).toBe(BLACK);
  },
);

test('the three styles have both themes; C4 and C4 Classic start light', { tag: '@browsers' }, async ({ editor }) => {
  await editor.open(model('store'));
  for (const e of ['C4 Model', 'C4 Model Classic']) {
    await editor.setStyle(e === 'C4 Model' ? 'c4' : 'c4-classic');
    expect(await background(editor), e).toBe(WHITE);
  }
  await button(editor).click();
  expect(await background(editor)).toBe(BLACK);
  await editor.setStyle('c4');
  expect(await background(editor)).toBe(BLACK);
  expect(await editor.text()).toBe(model('store'));
  await editor.menu('Export', 'Copy to Excalidraw');
  expect(await editor.copied()).not.toContain('#121212');
});

const luminance = h =>
    [1, 3, 5]
      .map(i => parseInt(h.slice(i, i + 2), 16) / 255)
      .map(v => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
      .reduce((t, v, i) => t + v * [0.2126, 0.7152, 0.0722][i], 0),
  withoutColors = s => s.replace(/#[0-9a-f]{6}/g, '#');

for (const name of MODELS)
  test(`${name}: dark C4 and C4 Classic, with the same drawing as the light ones`, async () => {
    for (const e of ['c4', 'c4-classic']) {
      const light = render(modelPath(name), e),
        dark = render(modelPath(name), e, 'auto', 'dark');
      expect(Object.keys(dark)).toEqual(Object.keys(light));
      for (const f of Object.keys(light)) {
        expect(withoutColors(dark[f])).toBe(withoutColors(light[f]));
        if (e === 'c4')
          for (const m of dark[f].matchAll(/<text[^>]*fill="(#[0-9a-f]{6})"/g))
            expect((luminance(m[1]) + 0.05) / (luminance('#121212') + 0.05), m[1]).toBeGreaterThan(4.5);
      }
    }
  });

test('the copy to Excalidraw is the same in both themes', async ({ editor }) => {
  await editor.open(model('round-trip'));
  const copy = async () => {
    await editor.menu('Export', 'Copy to Excalidraw');
    return JSON.parse(await editor.page.evaluate(() => navigator.clipboard.readText())).elements.map(e => [
      e.type,
      e.strokeColor,
      e.backgroundColor,
      Math.round(e.x),
    ]);
  };
  const a = await copy();
  await button(editor).click();
  expect(await copy()).toEqual(a);
});

test('the editor and the command line draw the same in the light theme', async ({ editor }) => {
  const svg = render(modelPath('cycle'), 'sketch', 'auto', 'light')['overview.svg'];
  await editor.open(model('cycle'));
  await button(editor).click();
  const colors = s => [...new Set(s.match(/(?:fill|stroke)="#[0-9a-f]{6}"/g))].sort(),
    onScreen = await editor.drawing.evaluate(s => {
      const c = s.cloneNode(true);
      c.querySelector('#overlay').remove();
      return c.innerHTML;
    });
  for (const c of colors(onScreen)) expect(colors(svg)).toContain(c);
});

test('command line: light theme, default and wrong options', async () => {
  const f = modelPath('cycle'),
    p = newFolder();
  expect(cli(f, p, '--theme', 'light').status).toBe(0);
  expect(cli(f, p, '--theme', 'light', '--check').status).toBe(0);
  expect(cli(f, p, '--check').status).toBe(1);
  expect(render(f, 'sketch', 'auto', 'dark')).toEqual(render(f, 'sketch'));
  expect(render(f, 'c4', 'auto', 'light')).toEqual(render(f, 'c4'));
  const r = cli(f, p, '--theme', 'blue');
  expect(r.status).toBe(1);
  expect(r.stderr).toContain('sketch does not have the theme "blue". Use dark or light.');
  expect(cli(f, newFolder(), '--style', 'c4-classic', '--theme', 'dark').status).toBe(0);
});
