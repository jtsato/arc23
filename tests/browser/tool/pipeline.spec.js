// The pipeline of the repository looks for folders with the names that exist.
import { test, expect, newFolder } from '../../helpers.js';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..'),
  read = name => fs.readFileSync(path.join(ROOT, '.github/workflows', name), 'utf8'),
  FIRST = 'continuous-integration.yml',
  AFTER = ['diagrams-generation.yml', 'deploy-static-site.yml'];

test.skip(!fs.existsSync(path.join(ROOT, 'app/cli.js')), 'only in the repository of Arc23');

test('the pipeline of the repository only uses files and folders that exist', () => {
  const text = [FIRST, ...AFTER].map(read).join('\n'),
    // folders that start a run or a build, scripts and what is committed
    used = [
      ...[...text.matchAll(/working-directory: (\S+)/g)].map(m => m[1]),
      ...[...text.matchAll(/node (?:--test )?(\S+\.js)(?: (\S+) \S+ --style)?/g)].flatMap(m => m.slice(1)),
      ...[...text.matchAll(/git add (\S+)/g)].map(m => m[1]),
      ...[...text.matchAll(/'([\w-]+)\/\*\*'/g)].map(m => m[1]),
    ].filter(Boolean);
  expect(used.length).toBeGreaterThan(12);
  for (const f of new Set(used)) expect(fs.existsSync(path.join(ROOT, f)), f).toBe(true);
});

// the only license here is the one of the font of Sketch
test('the tool has no license, and the font keeps its own', () => {
  for (const f of ['LICENSE', 'app/LICENSE', 'tests/LICENSE', 'site/LICENSE'])
    expect(fs.existsSync(path.join(ROOT, f)), f).toBe(false);
  const text = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
  expect(text('README.md')).not.toMatch(/\bMIT\b/);
  expect(text('README.md')).toContain('[font-OFL.txt](app/src/assets/font-OFL.txt)');
  expect(text('app/src/assets/font-OFL.txt')).toContain('SIL OPEN FONT LICENSE');
  for (const f of ['tests/package.json', 'site/package.json']) expect(JSON.parse(text(f)).license, f).toBeUndefined();
});

// GitHub finds the first workflow by its name. With another name, the other two would never run, and without any error
test('the images and the site wait for the tests to pass', () => {
  const name = read(FIRST).match(/^name: (.+?)\s*$/m)[1];
  for (const f of AFTER) {
    const text = read(f);
    expect(text.match(/^    workflows: \[(.+)\]\s*$/m)?.[1], f).toBe(name);
    expect(text, f).toContain("github.event.workflow_run.conclusion == 'success'");
  }
});

// with fewer parts in the matrix than in --shard, some tests would never run, and without any error
test('every part of the browser tests runs', () => {
  const text = read(FIRST),
    parts = text.match(/shard: \[(.+)\]/)?.[1].split(', ').map(Number),
    total = +text.match(/--shard=\$\{\{ matrix\.shard \}\}\/(\d+)/)?.[1];
  expect(parts).toEqual(Array.from({ length: total }, (_, i) => i + 1));
});

test('a change in the tool, in the tests, in the site or in the pipeline runs the tests', () => {
  const filters = [...read(FIRST).matchAll(/^    paths: \[(.+)\]$/gm)].map(m => m[1].split(', '));
  expect(filters).toHaveLength(2); // the push and the pull request
  for (const f of filters) expect(f).toEqual(["'app/**'", "'docs/**'", "'examples/**'", "'tests/**'", "'site/**'", "'.github/workflows/**'"]);
});

test('the site is built from the tested commit and checked before it is sent, only with Pages on', () => {
  const text = read('deploy-static-site.yml'),
    [first, ...steps] = text.slice(text.indexOf('    steps:\n')).split(/^      - /m).slice(1),
    place = part => steps.findIndex(s => s.includes(part)),
    order = [
      'ref: ${{ github.event.workflow_run.head_sha }}',
      'npm ci --ignore-scripts\n        if: steps.pages.outputs.on\n        working-directory: tests',
      'playwright install --with-deps chromium',
      'npm ci --ignore-scripts\n        if: steps.pages.outputs.on\n        working-directory: site',
      'npm run build\n        if: steps.pages.outputs.on\n        working-directory: site',
      'path: site/dist }',
      'actions/deploy-pages@',
    ].map(place);
  expect(first).toContain('id: pages');
  expect(order).not.toContain(-1);
  expect(order).toEqual([...order].sort((a, b) => a - b));
  for (const s of steps) expect(s).toMatch(/^ *(- )?if: steps\.pages\.outputs\.on$/m);

  const { scripts, devDependencies } = JSON.parse(fs.readFileSync(path.join(ROOT, 'site/package.json'), 'utf8'));
  expect(scripts.build).toBe('node build.js && node check.js');
  for (const f of ['build.js', 'check.js', 'package-lock.json']) expect(fs.existsSync(path.join(ROOT, 'site', f)), f).toBe(true);
  expect(devDependencies.esbuild).toMatch(/^\d+\.\d+\.\d+$/);
  expect(fs.readFileSync(path.join(ROOT, 'site/.gitignore'), 'utf8')).toContain('dist/');
});

// without the esbuild, which is not installed here: joining the files is the part that is ours
test.describe('the page of the site', () => {
  const same = text => text;
  let onePage, COPIES;
  test.beforeAll(async () => ({ onePage, COPIES } = await import(pathToFileURL(path.join(ROOT, 'site/build.js')).href)));

  // a small tool, with what each test changes
  const build = files => {
    const folder = newFolder(),
      all = {
        'editor.html':
          '<html><head><script>early()</script><link rel="stylesheet" href="a.css" /><link rel="stylesheet" href="b.css" />' +
          '<script src="icons.js"></script></head><body><!-- <script src="old.js"></script> --><p></p>' +
          '<script src="colors.js"></script><script src="clouds.js"></script><script src="last.js"></script></body></html>',
        'a.css': 'a{}',
        'b.css': 'b{}',
        'icons.js': 'icons()',
        'colors.js': 'colors() // no line after it',
        'clouds.js': 'clouds()',
        'last.js': "last('$&')",
        ...files,
      };
    for (const [name, text] of Object.entries(all)) if (text !== null) fs.writeFileSync(path.join(folder, name), text);
    return onePage(folder, same);
  };

  test('is published with the manuals, in both languages, and the license of the font, and nothing else', () => {
    expect([...COPIES].sort()).toEqual([
      'LANGUAGE-AI.md',
      'LANGUAGE-pt.html',
      'LANGUAGE-pt.md',
      'LANGUAGE.html',
      'LANGUAGE.md',
      'src/assets/font-OFL.txt',
    ]);
    for (const f of COPIES) expect(fs.existsSync(path.join(ROOT, 'app', f)), f).toBe(true);
  });

  test('has every file of editor.html inside, in its order', async () => {
    const page = html => html.replace(/\s+/g, ' ');
    expect(page(await build({}))).toBe(
      '<html><head><script>early()</script><style>a{} b{}</style><script>icons()</script></head><body><p></p>' +
        "<script>colors() // no line after it ; clouds() ; last('$&')</script></body></html>",
    );
    expect(await build({ 'clouds.js': null })).not.toContain('clouds');

    const src = path.join(ROOT, 'app'),
      html = fs.readFileSync(path.join(src, 'editor.html'), 'utf8'),
      real = await onePage(src, same);
    let from = 0;
    for (const [, file] of html.matchAll(/(?:src|href)="([^":]+\.(?:js|css))"/g)) {
      const at = real.indexOf(fs.readFileSync(path.join(src, file), 'utf8').trim(), from);
      expect(at, file).toBeGreaterThan(-1);
      from = at;
    }
  });

  const link = '<link rel="stylesheet" href="a.css" />',
    editor = (head, body = '<script src="last.js"></script>') => ({
      'editor.html': `<html><head>${link}${head}</head><body>${body}</body></html>`,
    });
  for (const [name, files, message] of [
    ['a missing script', { 'last.js': null }, 'last.js, which does not exist'],
    ['a missing CSS file', { 'b.css': null }, 'b.css, which does not exist'],
    ['a script that closes the block', { 'last.js': "x = '</SCRIPT>'" }, 'last.js has "</SCRIPT"'],
    ['a script that opens another one', { 'last.js': "x = '<!-- <script>'" }, 'last.js has "<script"'],
    ['a CSS file that closes the block', { 'b.css': 'b{content:"</Style>"}' }, 'b.css has "</Style"'],
    ['a CSS file that asks for another', { 'b.css': 'b{background:url(x.png)}' }, 'asks for another file'],
    ['"use strict" for every file', { 'colors.js': "// top\n'use strict'" }, 'colors.js starts with "use strict"'],
    ['a script written in another way', editor('<script defer src="icons.js"></script>'), 'still asks for another file'],
    ['a link written in another way', editor('<link href="b.css" rel="stylesheet">'), 'still asks for another file'],
    ['a loose script in the body', editor('', '<script>x()</script><script src="last.js"></script>'), 'not a file'],
  ])
    test(`is not built with ${name}`, async () => {
      await expect(build(files)).rejects.toThrow(message);
    });
});
