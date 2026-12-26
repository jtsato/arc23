import { test, expect, model, TOOL } from '../helpers.js';
import fs from 'node:fs';
import path from 'node:path';
import { PNG } from 'pngjs';

// The exporter generates one random prefix for IDs and groups, and random seeds and nonces.
const normalizeExcalidraw = document => {
  const prefix = document.elements[0].id.slice(0, -1);
  const normalize = (value, key) => {
    if (key === 'seed' || key === 'versionNonce') return 0;
    if (typeof value === 'string') return ['id', 'groupIds', 'frameId', 'containerId', 'elementId'].includes(key) && value.startsWith(prefix) ? 'prefix' + value.slice(prefix.length) : value;
    if (Array.isArray(value)) return value.map(item => normalize(item, key));
    if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, normalize(v, k)]));
    return value;
  };
  return normalize(document);
};

const S = 'a = system "A" {\n b = service "B"\n}\n';

test('overview breadcrumb icon is outlined', async ({ editor }) => {
  await editor.open(S);
  const svg = editor.page.locator('#levels .level-step').first().locator('svg');
  const style = await svg.evaluate(e => ({ fill: getComputedStyle(e).fill, stroke: getComputedStyle(e).stroke }));
  expect(style.fill).toBe('none');
  expect(style.stroke).not.toBe('none');
});

test('code heading aligns with the status text', async ({ editor }) => {
  await editor.open(S);
  // under the code is the status, or with the focus in it how to leave the field
  for (const [focus, below] of [['blur', '#status'], ['focus', '#code-tip']]) {
    await editor.code[focus]();
    const positions = await editor.page.evaluate(below => ['#code-head b', below].map(s => {
      const e = document.querySelector(s),
        r = e.getBoundingClientRect();
      return r.left + parseFloat(getComputedStyle(e).paddingLeft);
    }), below);
    expect(Math.abs(positions[0] - positions[1]), below).toBeLessThanOrEqual(1);
  }
});

test('Portuguese names for screen modes', async ({ editor }) => {
  await editor.open(S);
  await editor.menu('Preferences');
  await editor.page.getByRole('menuitemradio', { name: 'Português' }).click();
  await expect(editor.page.locator('#screen-code')).toHaveAccessibleName('Só o código');
  await expect(editor.page.locator('#screen-diagram')).toHaveAccessibleName('Só o desenho');
});

test('sibling menu has a name and opens with ArrowDown in both languages', async ({ editor }) => {
  await editor.open(model('three-levels'));
  await editor.enter('Digital bank');
  await editor.enter('Accounts');
  for (const [name, language] of [['Sibling levels', 'Português'], ['Níveis vizinhos', null]]) {
    const trigger = editor.page.locator('.level-more'), menu = editor.page.locator('#level-menu');
    await expect(trigger).toHaveAccessibleName(name);
    await trigger.focus();
    await editor.page.keyboard.press('ArrowDown');
    await expect(menu).toBeVisible();
    await expect(menu).toHaveAccessibleName(name);
    await expect(menu.locator('[aria-checked="true"]')).toBeFocused();
    await editor.page.keyboard.press('Escape');
    if (language) {
      await editor.menu('Preferences');
      await editor.page.getByRole('menuitemradio', { name: language }).click();
    }
  }
});

test('code-only exports match side-by-side at 1440x810', async ({ editor }) => {
  await editor.page.setViewportSize({ width: 1440, height: 810 });
  await editor.open(fs.readFileSync(path.join(TOOL, 'example', 'always-on-agent.arc'), 'utf8'));
  await editor.page.evaluate(() => {
    const src = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, 'src');
    Object.defineProperty(HTMLImageElement.prototype, 'src', { configurable: true, get: src.get, set(value) {
      if (value.startsWith('data:image/svg')) window.exportedSvg = decodeURIComponent(value.split(',')[1]);
      src.set.call(this, value);
    } });
  });
  const exports = async () => {
    const download = editor.page.waitForEvent('download');
    await editor.menu('Export', 'PNG image');
    const file = await download;
    expect(await file.failure()).toBeNull();
    const png = PNG.sync.read(fs.readFileSync(await file.path()));
    const svg = await editor.page.evaluate(() => window.exportedSvg);
    await editor.menu('Export', 'Copy to Excalidraw');
    const excalidraw = normalizeExcalidraw(JSON.parse(await editor.copied()));
    await editor.menu('Export', 'Copy to draw.io');
    const drawio = await editor.copied();
    return { png, svg, excalidraw, drawio };
  };
  const expected = await exports();
  await editor.button('Code only').click();
  await editor.code.fill((await editor.code.inputValue()) + '\n// redraw\n');
  await editor.waitDrawing();
  const actual = await exports();
  expect.soft([actual.png.width, actual.png.height], 'PNG dimensions').toEqual([expected.png.width, expected.png.height]);
  expect.soft(actual.png.data.equals(expected.png.data), 'PNG raster pixels').toBe(true);
  expect.soft(actual.svg, 'PNG source SVG').toBe(expected.svg);
  expect.soft(actual.excalidraw, 'complete Excalidraw document').toEqual(expected.excalidraw);
  expect.soft(actual.drawio, 'complete draw.io document').toBe(expected.drawio);
});
