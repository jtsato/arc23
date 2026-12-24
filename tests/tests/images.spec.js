import { test, expect } from 'playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import {
  measure,
  render,
  cli,
  modelPath,
  model,
  newFolder,
  random,
  limits,
  MODELS,
  STYLES,
  DIRECTIONS,
} from '../helpers.js';
import { references, normalize, FOLDER } from '../reference.js';

for (const name of MODELS)
  for (const style of STYLES)
    for (const direction of DIRECTIONS)
      test(`${name}, ${style}, ${direction}: everything readable`, async ({ page }) => {
        for (const [file, svg] of Object.entries(render(modelPath(name), style, direction))) {
          const { crossings, ...defects } = await measure(page, svg),
            limit = limits.models[`${name}/${file}/${style}/${direction}`] || {};
          for (const [k, v] of Object.entries(defects))
            expect(v.length, `${file}, ${k}: ${v.join('; ')}`).toBeLessThanOrEqual(limit[k] || 0);
        }
      });

for (const name of MODELS)
  test(`${name}: same as the reference image`, () => {
    for (const [f, svg] of Object.entries(references(name))) {
      const ref = path.join(FOLDER, f);
      expect(fs.existsSync(ref), `missing ${f}. Run npm run reference`).toBe(true);
      expect(
        normalize(svg) === normalize(fs.readFileSync(ref, 'utf8')),
        `${f} changed. If it was on purpose, run npm run reference and review the difference`,
      ).toBe(true);
    }
  });

test('random models do not get worse', async ({ page }) => {
  test.setTimeout(240_000);
  const total = { crossings: 0, textOverText: 0, textOverBox: 0, arrowOverBox: 0, boxOverBox: 0, outsideImage: 0 };
  for (let s = 0; s < 40; s++) {
    const R = random(s + 100),
      n = 4 + R(8),
      L = Array.from(
        { length: n },
        (_, i) => `n${i} = ${['service', 'database', 'queue', 'person', 'worker'][R(5)]} "Box ${i}"`,
      );
    for (let i = 0; i < n * 1.3; i++) {
      const a = R(n),
        b = R(n);
      if (a !== b) {
        L.push(`n${a} -> n${b} "Reads and writes data in the" "JSON/HTTPS"`);
        if (!R(4)) L.push(`n${b} --> n${a} "Delivers the result to the"`);
      }
    }
    const f = path.join(newFolder(), 'm.arc');
    fs.writeFileSync(f, L.join('\n'));
    for (const e of STYLES)
      for (const d of DIRECTIONS)
        for (const svg of Object.values(render(f, e, d)))
          for (const [k, v] of Object.entries(await measure(page, svg))) total[k] += v.length ?? v;
  }
  console.log('random models:', JSON.stringify(total));
  for (const k in total) expect(total[k], `${k} got worse`).toBeLessThanOrEqual(limits.random[k]);
});

test('the editor and the command line draw the same', async ({ page }) => {
  const { Editor } = await import('../helpers.js'),
    ed = new Editor(page),
    t = model('hints'); // with direction written, the size of the screen changes nothing
  await ed.open(t);
  await ed.enter('Shop');
  const onScreen = await ed.places(),
    svg = render(modelPath('hints'), 'sketch')['shop.svg'];
  await page.evaluate(s => {
    document.body.innerHTML = s.slice(s.indexOf('<svg'));
  }, svg);
  const img = await page.locator('.n').evaluateAll(l =>
    Object.fromEntries(
      l.map(n => {
        const r = n.querySelector('.hit');
        return [n.dataset.id, [+r.getAttribute('x'), +r.getAttribute('y')]];
      }),
    ),
  );
  const relative = o => {
    const [x, y] = o['shop.api'];
    return Object.fromEntries(Object.entries(o).map(([k, v]) => [k, [Math.round(v[0] - x), Math.round(v[1] - y)]]));
  };
  expect(relative(onScreen)).toEqual(relative(img));
});

test.describe('command line', () => {
  test('generates, checks and points out what is outdated', () => {
    const d = newFolder(),
      m = path.join(newFolder(), 'm.arc');
    fs.writeFileSync(m, model('three-levels'));
    expect(cli(m, d).status).toBe(0);
    expect(fs.readdirSync(d).sort()).toEqual(['bank-accounts.svg', 'bank-fraud.svg', 'bank.svg', 'overview.svg']);
    expect(cli(m, d, '--check').status).toBe(0);
    fs.writeFileSync(m, model('three-levels').replace('Fraud control', 'Fraud'));
    const r = cli(m, d, '--check');
    expect(r.status).toBe(1);
    expect(r.stderr).toContain('Outdated images');
  });
  test('deletes only the images it made', () => {
    const d = newFolder();
    cli(modelPath('three-levels'), d);
    fs.writeFileSync(path.join(d, 'mine.svg'), '<svg/>');
    cli(modelPath('cycle'), d);
    expect(fs.readdirSync(d).sort()).toEqual(['mine.svg', 'overview.svg']);
  });
  test('an error says the file and the line', () => {
    const m = path.join(newFolder(), 'x.arc');
    fs.writeFileSync(m, 'a = web "A"\nb = nothing "B"\n');
    const r = cli(m, newFolder());
    expect(r.status).toBe(1);
    expect(r.stderr).toMatch(/x\.arc:2: unknown type "nothing"/);
  });
  test('wrong option and missing file', () => {
    expect(cli('missing.arc', newFolder()).status).toBe(1);
    expect(cli(modelPath('cycle'), newFolder(), '--style', 'neon').status).toBe(1);
  });
});
