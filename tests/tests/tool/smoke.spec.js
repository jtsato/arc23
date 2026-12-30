// The check of the site after it is published, against small servers of this machine.
import { test, expect, newFolder } from '../../helpers.js';
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..'),
  SMOKE = path.join(ROOT, 'site/smoke.js');

test.skip(!fs.existsSync(path.join(ROOT, 'src/cli.js')), 'only in the repository of Arc23');

let smoke, site, version;
test.beforeAll(async () => {
  ({ smoke } = await import(pathToFileURL(SMOKE).href));
  const { onePage } = await import(pathToFileURL(path.join(ROOT, 'site/build.js')).href);
  site = await onePage(path.join(ROOT, 'src'), text => text);
  version = site.match(/const VERSION = '(.+?)'/)[1];
});

const servers = [];
test.afterEach(() => servers.splice(0).forEach(s => (s.close(), s.closeAllConnections())));

// each visit gets the next page, and the last one stays
const serve = async (...pages) => {
  const asked = [];
  const server = http.createServer((request, response) => {
    asked.push(request.url);
    const page = pages[Math.min(asked.length, pages.length) - 1];
    response.writeHead(page ? 200 : 503, { 'content-type': 'text/html; charset=utf-8' });
    response.end(page || 'not now');
  });
  servers.push(server);
  await new Promise(done => server.listen(0, '127.0.0.1', done));
  return { address: `http://127.0.0.1:${server.address().port}/arc23/`, asked };
};

const run = async (pages, options) => {
  const { address, asked } = await serve(...pages),
    evidence = path.join(newFolder(), 'evidence');
  const result = await smoke({ address, evidence, limit: 30, pause: 0, log: () => {}, ...options });
  return { ...result, address, asked, files: fs.existsSync(evidence) ? fs.readdirSync(evidence).sort() : [] };
};

const FILES = ['failures.txt', 'page.html', 'page.png', 'served.html'],
  withVersion = v => site.replace(version, v),
  OLD = 'v1 · 2020-01-01 10:00 (GMT-3)';

test('the published site passes, also after some visits that find the old version or no page', async () => {
  const { ok, message, asked, files } = await run([withVersion(OLD), null, site]);
  expect(message).toContain('The published site is right');
  expect(message).toContain(version);
  expect(message).toContain('3 attempts');
  expect(ok).toBe(true);
  expect(files).toEqual([]);
  expect(new Set(asked).size).toBe(3); // no cache can answer
});

// as the pipeline runs it, with the evidence in a temporary folder
const command = async page => {
  const { address } = await serve(page),
    folder = newFolder(),
    summary = path.join(folder, 'summary.md'),
    evidence = path.join(folder, 'evidence');
  const { code, out } = await new Promise(done =>
    execFile(
      process.execPath,
      [SMOKE, address, '0', evidence],
      { env: { ...process.env, GITHUB_ACTIONS: 'true', GITHUB_STEP_SUMMARY: summary } },
      (e, stdout, stderr) => done({ code: e?.code ?? 0, out: stdout + stderr }),
    ),
  );
  return { address, code, out, summary: fs.readFileSync(summary, 'utf8'), evidence };
};

test('a site that stays in the old version fails in the command, with a clear message and the evidence', async () => {
  const { address, code, out, summary, evidence } = await command(withVersion(OLD));
  expect(code).toBe(1);
  expect(summary).toContain('### Failed: ');
  for (const part of [`Address: ${address}`, `Expected version: ${version}`, `Found version: ${OLD}`, 'Attempts: 1']) {
    expect(out).toContain(part);
    expect(summary).toContain(part);
  }
  expect(out).toMatch(/^::error .*%0AFound version: v1 /m);
  expect(fs.readdirSync(evidence).sort()).toEqual(FILES);
});

test('a page with a broken script fails, without waiting for the whole time', async () => {
  const { ok, message, asked, files } = await run([site.replace('</body>', '<script>notThere()</script></body>')]);
  expect(ok).toBe(false);
  expect(message).toContain('JavaScript error: notThere is not defined');
  expect(asked).toHaveLength(3);
  expect(files).toEqual(FILES);
});

// what is added to the page, and what the message says of it
for (const [name, added, said, notSaid] of [
  ['no drawing', '<style>#drawing { display: none }</style>', 'the drawing shows no box'],
  ['transparent boxes', '<style>#drawing .n { opacity: 0 }</style>', 'at the start, these boxes are not visible'],
  [
    'boxes that go away in the dark theme',
    '<style>[data-theme="dark"] #drawing .n { opacity: 0 }</style>',
    'in the dark theme, these boxes are not visible',
    'at the start',
  ],
  [
    'another version in the Menu',
    '<script>document.querySelector("#version").textContent = "Version v1"</script>',
    'the Menu shows "Version v1"',
  ],
  [
    'boxes that go away when a cloud is chosen',
    '<style>.gone #drawing .n { opacity: 0 }</style><script>document.addEventListener("click", e => ' +
      'e.target.closest("[data-cloud]") && document.documentElement.classList.add("gone"), true)</script>',
    'in the light theme with the cloud',
    'at the start',
  ],
  ['no visible title', '<style>#drawing .n text { fill: transparent !important }</style>', 'no box has a visible title'],
  ['no visible arrow', '<style>#drawing .g { opacity: 0 }</style>', 'no arrow is visible'],
  ['no arrow at all', '<style>#drawing .g { display: none }</style>', 'no arrow is visible'],
  ['one arrow less', '<script>document.querySelector("#drawing .g").remove()</script>', 'arrows instead of'],
  ['one box less', '<script>document.querySelector("#drawing .n").remove()</script>', 'were expected'],
])
  test(`a page with ${name} fails`, async () => {
    const { ok, message, files } = await run([site.replace('</body>', () => `${added}</body>`)], { tries: 1 });
    expect(ok).toBe(false);
    expect(message).toContain(said);
    if (notSaid) expect(message).not.toContain(notSaid);
    expect(files).toEqual(FILES);
  });

test('the check of a publication does not fail when a newer one is already there, and says that it did not check', async () => {
  const { code, out, summary, evidence } = await command(withVersion('v9999 · 2099-01-01 10:00 (GMT-3)'));
  expect(code).toBe(0);
  expect(out).toContain('Not checked');
  expect(summary).toContain('### Not checked: ');
  expect(summary).not.toContain('Passed');
  expect(fs.existsSync(evidence)).toBe(false);
});

test('the folder of the evidence keeps the other files that are in it', async () => {
  const evidence = newFolder(),
    other = path.join(evidence, 'other/notes.txt');
  fs.mkdirSync(path.dirname(other));
  fs.writeFileSync(other, 'mine');
  const visit = async page => {
    const { address } = await serve(page);
    const { ok } = await smoke({ address, evidence, limit: 0, log: () => {} });
    expect(fs.existsSync(other) && fs.readFileSync(other, 'utf8')).toBe('mine');
    return { ok, files: fs.readdirSync(evidence).sort() };
  };
  expect(await visit(withVersion(OLD))).toEqual({ ok: false, files: [...FILES, 'other'].sort() });
  // the evidence of the failure before goes away, and only it
  expect(await visit(site)).toEqual({ ok: true, files: ['other'] });
});

test('the pipeline checks the published site after every publication, and keeps the evidence of a failure', () => {
  const read = name => fs.readFileSync(path.join(ROOT, name), 'utf8'),
    deploy = read('.github/workflows/deploy-static-site.yml'),
    job = deploy.slice(deploy.indexOf('\n  smoke:\n')),
    called = read('.github/workflows/smoke-test.yml');
  expect(deploy).toContain('    outputs:\n      url: ${{ steps.publish.outputs.page_url }}');
  for (const part of [
    '    needs: page\n    if: needs.page.outputs.url\n    permissions:\n      contents: read\n',
    '    uses: ./.github/workflows/smoke-test.yml\n',
    '      address: ${{ needs.page.outputs.url }}\n',
    '      commit: ${{ github.event.workflow_run.head_sha }}\n',
  ])
    expect(job).toContain(part);
  for (const part of [
    '  workflow_call:\n',
    '    permissions:\n      contents: read\n    steps:',
    'ref: ${{ inputs.commit }}',
    'run: npm run smoke -- "$ADDRESS"\n        working-directory: site',
    'ADDRESS: ${{ inputs.address }}',
    'if: failure()\n        with: { name: smoke-result, path: site/smoke-result,',
  ])
    expect(called).toContain(part);
  expect(JSON.parse(read('site/package.json')).scripts.smoke).toBe('node smoke.js');
  expect(read('site/.gitignore')).toContain('smoke-result/');
});
