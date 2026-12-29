// Run alone, from tests/: node benchmark-organize.js
// Includes the first click, source edit, layout, DOM update and a paint opportunity. Undo is outside the sample.
import { chromium } from 'playwright';
import { Editor } from './helpers.js';
import assert from 'node:assert/strict';
import os from 'node:os';

function drawing(n, dense) {
  const rows = ['app = system "Application" {'];
  for (let i = 0; i < n; i++) rows.push(`  s${i} = service "Service ${i}"`);
  for (let i = 1; i < n; i++) {
    const async = i % 4 === 3;
    rows.push(`  s${i - (async ? 2 : 1)} ${async ? '-->' : '->'} s${i} "${async ? 'Notifies' : 'Calls'}"`);
  }
  if (dense) {
    // Connect the next three services and some distant pairs, keeping the original asynchronous edges.
    for (let i = 0; i < n - 1; i++) {
      for (let j = i + 1; j < n; j++) {
        if (i === j - (j % 4 === 3 ? 2 : 1)) continue;
        if (j - i <= 3 || (j - i) % 10 === 0) rows.push(`  s${i} -> s${j} "Reads"`);
      }
      // A second connection between the same two services, not just another segment of one arrow.
      if (i % 4 === 0) rows.push(`  s${i} --> s${i + 1} "Publishes"`);
    }
  }
  rows.push('  s1 right-of s0 // manual', '}', '');
  return rows.join('\n');
}

// Count the actual DSL statements, including parallel connections that share their endpoints.
function connections(text) {
  return [...text.matchAll(/^\s*(s\d+)\s+--?>\s+(s\d+)\s+"[^"\n]*"/gm)].map(([, a, b]) => `${a}:${b}`);
}

const browser = await chromium.launch(), results = [],
  sizes = [['small', 4], ['medium', 12], ['large', 30]],
  cases = ['sparse', 'dense'].flatMap(graph => sizes.map(([size, boxes]) => ({ graph, size, boxes }))),
  options = { locale: 'en-US', viewport: { width: 1440, height: 900 } };
try {
  const cpus = os.cpus();
  console.log('Reference environment', {
    os: `${os.version()} ${os.release()} ${os.arch()}`, cpu: cpus[0]?.model, logicalCPUs: cpus.length,
    memoryGiB: (os.totalmem() / 2 ** 30).toFixed(1), node: process.version, chromium: browser.version(),
    headless: true, style: 'sketch', ...options,
  });
  for (const { graph, size, boxes } of cases) {
    const page = await browser.newPage(options), editor = new Editor(page),
      original = drawing(boxes, graph === 'dense'), pairs = connections(original),
      edges = pairs.length, parallel = edges - new Set(pairs).size, samples = [];
    assert.equal(parallel > 0, graph === 'dense');
    await editor.open(original);
    await editor.enter('Application');
    await editor.painted();
    let expected;
    for (let i = 0; i < 30; i++) {
      const scenario = `${graph} ${size} (${boxes} boxes, ${edges} edges), iteration ${i + 1}/30`;
      const elapsed = await editor.button('Auto-arrange').evaluate(async (button, scenario) => {
        const drawing = document.querySelector('#drawing'), previous = drawing.querySelector('.n'),
          frame = () => new Promise(resolve => requestAnimationFrame(resolve));
        await frame();
        const start = performance.now();
        button.click();
        await frame();
        if (!previous || previous.isConnected || !drawing.querySelector('.n')) {
          throw Error(`${scenario}: The drawing was not updated. ${document.querySelector('#toast').textContent}`);
        }
        return performance.now() - start;
      }, scenario);
      samples.push(elapsed);
      const text = await editor.text();
      assert.notEqual(text, original, `${scenario}: source did not change`);
      assert.deepEqual(connections(text), pairs, `${scenario}: connections changed`);
      assert.ok(text.includes('s1 right-of s0 // manual'), `${scenario}: manual hint lost`);
      expected ??= text;
      assert.equal(text, expected, `${scenario}: non-deterministic result`);
      await page.keyboard.press('Control+z');
      assert.equal(await editor.text(), original, `${scenario}: undo did not restore the source`);
      await editor.painted();
    }
    const sorted = [...samples].sort((a, b) => a - b),
      percentile = p => sorted[Math.ceil(samples.length * p) - 1];
    results.push({ graph, size, boxes, edges, parallel, clicks: samples.length,
      p50_ms: percentile(.5), p95_ms: percentile(.95), max_ms: percentile(1),
      p95_click: samples.indexOf(percentile(.95)) + 1, max_click: samples.indexOf(percentile(1)) + 1 });
    await page.close();
  }
} finally {
  await browser.close();
}
console.table(results);
for (const row of results) {
  assert.ok(row.p95_ms <= 200, `${row.graph} ${row.size}, iteration ${row.p95_click}: P95 over 200 ms`);
  assert.ok(row.max_ms <= 500, `${row.graph} ${row.size}, iteration ${row.max_click}: maximum over 500 ms`);
}
