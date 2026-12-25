// The option c4Arrows of colors.js.
import {
  test,
  expect,
  measure,
  render,
  model,
  modelPath,
  newFolder,
  Editor,
  TOOL,
  MODELS,
  DIRECTIONS,
} from '../helpers.js';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

// copies of the tool with another value of the option
const copyWith = value => {
  const folder = path.join(newFolder(), 'arc23');
  fs.cpSync(TOOL, folder, { recursive: true });
  const f = path.join(folder, 'colors.js'),
    text = fs.readFileSync(f, 'utf8'),
    changed = text.replace(/(\bc4Arrows: *)'straight'/, `$1'${value}'`);
  expect(changed, 'c4Arrows is straight in colors.js').not.toBe(text);
  fs.writeFileSync(f, changed);
  return folder;
};
let CURVED, WRONG;
test.beforeAll(() => {
  CURVED = copyWith('curved');
  WRONG = copyWith('wavy');
});
const page_of = folder => pathToFileURL(path.join(folder, 'editor.html')).href;

for (const name of MODELS)
  test(`curved arrows, ${name}: as readable as with straight ones`, async ({ page }) => {
    for (const style of ['c4', 'c4-classic'])
      for (const direction of DIRECTIONS) {
        const folder = newFolder(),
          r = spawnSync(process.execPath, [
            path.join(CURVED, 'cli.js'),
            modelPath(name),
            folder,
            '--style',
            style,
            '--direction',
            direction,
          ]);
        expect(r.status, String(r.stderr)).toBe(0);
        const straight = render(modelPath(name), style, direction);
        for (const file of fs.readdirSync(folder)) {
          const { crossings: a, ...curved } = await measure(page, fs.readFileSync(path.join(folder, file), 'utf8')),
            { crossings: b, ...before } = await measure(page, straight[file]);
          for (const [k, v] of Object.entries(curved))
            expect(v.length, `${style} ${direction} ${file}, ${k}: ${v.join('; ')}`).toBeLessThanOrEqual(
              before[k].length,
            );
        }
      }
  });

// how far the middle of an arrow is from the straight line between its ends
const bend = arrow =>
  arrow.locator('.hit-path').evaluate(h => {
    const L = h.getTotalLength(),
      a = h.getPointAtLength(0),
      b = h.getPointAtLength(L),
      length = Math.hypot(b.x - a.x, b.y - a.y);
    return Math.max(
      ...Array.from({ length: 41 }, (_, i) => {
        const p = h.getPointAtLength((L * i) / 40);
        return Math.abs((b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x)) / length;
      }),
    );
  });

test('in the editor, a curved arrow is clicked on its curve, and both copies have it curved', async ({ page }) => {
  const editor = new Editor(page);
  await editor.open(model('store'), { style: 'c4', url: page_of(CURVED) });
  await editor.enter('Store on GCP');
  await editor.hideCode();
  const arrow = editor.arrow('store.gateway', 'store.orders');
  expect(await bend(arrow)).toBeGreaterThan(8);
  // a quarter of the way along, where the curve is far from the straight line
  const at = await arrow.locator('.hit-path').evaluate(h => {
    const p = h.getPointAtLength(h.getTotalLength() / 4).matrixTransform(h.getScreenCTM());
    return [p.x, p.y];
  });
  await editor.useSelect();
  await page.mouse.click(...at);
  await expect(editor.drawing.locator('#overlay path')).toHaveCount(1);

  await editor.menu('Export', 'Copy to Excalidraw');
  const { elements } = JSON.parse(await page.evaluate(() => navigator.clipboard.readText())),
    bent = elements.filter(e => e.type === 'arrow' && e.roundness);
  expect(bent.length).toBeGreaterThan(0);
  for (const e of bent) {
    expect(e.points.length).toBeGreaterThan(3);
    expect(e.roughness).toBe(0);
    expect(e.elbowed).toBe(false);
  }

  await editor.menu('Export', 'Copy to draw.io');
  const xml = await page.evaluate(() => navigator.clipboard.readText());
  expect(xml.match(/curved=1/g).length).toBeGreaterThanOrEqual(bent.length);
});

test('a wrong value of c4Arrows is told on the screen, in both languages, and the arrows are straight', async ({
  page,
}) => {
  const editor = new Editor(page);
  await editor.open(model('store'), { style: 'c4', url: page_of(WRONG) });
  await expect(editor.status).toContainText(`c4Arrows is 'straight' or 'curved', not "wavy"`);
  await editor.enter('Store on GCP');
  expect(await bend(editor.arrow('store.gateway', 'store.orders'))).toBeLessThan(1);
  await page.locator('#menu-button').click();
  await editor.menuItem('Preferences').click();
  await page.getByRole('menuitemradio', { name: 'Português', exact: true }).click();
  await expect(editor.status).toContainText(`c4Arrows é 'straight' ou 'curved', e não "wavy"`);
});
