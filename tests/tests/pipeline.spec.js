// Defect of version 31: the pipeline of the repository looked for folders with other names.
import { test, expect } from 'playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'),
  read = name => fs.readFileSync(path.join(ROOT, '.github/workflows', name), 'utf8'),
  FIRST = 'continuous-integration.yml',
  AFTER = ['diagrams-generation.yml', 'deploy-static-site.yml'];

test.skip(!fs.existsSync(path.join(ROOT, 'src/cli.js')), 'only in the repository of Arc23');

test('the pipeline of the repository only uses files and folders that exist', () => {
  const text = [FIRST, ...AFTER].map(read).join('\n'),
    // folders that start a run or a build, scripts, what is copied and what is committed
    used = [
      ...[...text.matchAll(/working-directory: (\S+)/g)].map(m => m[1]),
      ...[...text.matchAll(/node (?:--test )?(\S+\.js)(?: (\S+) \S+ --style)?/g)].flatMap(m => m.slice(1)),
      ...[...text.matchAll(/\bcp (?:-r )?(.+) site\//g)].flatMap(m => m[1].split(' ')),
      ...[...text.matchAll(/git add (\S+)/g)].map(m => m[1]),
      ...[...text.matchAll(/'([\w-]+)\/\*\*'/g)].map(m => m[1]),
    ].filter(Boolean);
  expect(used.length).toBeGreaterThan(12);
  for (const f of new Set(used)) expect(fs.existsSync(path.join(ROOT, f)), f).toBe(true);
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
