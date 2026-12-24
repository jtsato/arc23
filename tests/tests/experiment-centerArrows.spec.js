// Experiment centerArrows. To remove it: delete this file and what mentions centerArrows in the tool.
import { test, expect, measure, modelPath, newFolder, Editor, TOOL, MODELS, STYLES, DIRECTIONS } from '../helpers.js';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

// a copy of the tool with the experiment on
const ON = path.join(newFolder(), 'arc23');
test.beforeAll(() => {
  fs.cpSync(TOOL, ON, { recursive: true });
  const f = path.join(ON, 'colors.js'),
    text = fs.readFileSync(f, 'utf8'),
    on = text.replace(/(\bcenterArrows: *)false/, '$1true');
  expect(on, 'centerArrows is off in colors.js').not.toBe(text);
  fs.writeFileSync(f, on);
});

for (const name of MODELS)
  test(`arrows from the middle, ${name}: everything readable`, async ({ page }) => {
    for (const style of STYLES)
      for (const direction of DIRECTIONS) {
        const folder = newFolder(),
          r = spawnSync(process.execPath, [
            path.join(ON, 'cli.js'),
            modelPath(name),
            folder,
            '--style',
            style,
            '--direction',
            direction,
          ]);
        expect(r.status, String(r.stderr)).toBe(0);
        for (const file of fs.readdirSync(folder)) {
          const { crossings, ...defects } = await measure(page, fs.readFileSync(path.join(folder, file), 'utf8'));
          for (const [k, v] of Object.entries(defects)) expect(v, `${style} ${direction} ${file}: ${k}`).toEqual([]);
        }
      }
  });

test('in the editor, dragging a box below another gives a straight arrow, and the hint is the usual one', async ({
  page,
}) => {
  const editor = new Editor(page);
  await editor.open('a = web "A"\nb = service "B"\nc = service "C"\na -> b "Uses"\na -> c "Uses"\n', {
    url: pathToFileURL(path.join(ON, 'editor.html')).href,
  });
  await editor.hideCode();
  const a = await editor.box('A').boundingBox();
  await editor.drag(editor.box('B'), a.x + a.width / 2, a.y + a.height * 2.2);
  expect(await editor.hints()).toContain('b below a');
  const spread = await editor
    .arrow('a', 'b')
    .locator('.hit-path')
    .evaluate(h => {
      const L = h.getTotalLength(),
        xs = Array.from({ length: 20 }, (_, i) => h.getPointAtLength((L * i) / 19).x);
      return Math.max(...xs) - Math.min(...xs);
    });
  expect(spread).toBeLessThan(1);
});
