import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { test, expect, newFolder, removeFolders } from '../../helpers.js';

// one after the other in the same worker: each test looks at what the one before it left
test.describe.configure({ mode: 'serial' });
let folder, shared;
test.beforeAll(() => {
  shared = newFolder();
});

test('a test that fails leaves a temporary folder with files', () => {
  test.fail();
  folder = newFolder();
  fs.mkdirSync(path.join(folder, 'a'));
  fs.writeFileSync(path.join(folder, 'a', 'b'), '');
  throw new Error('on purpose');
});

test('and the folder is gone after it, but not the one of beforeAll', () => {
  expect(fs.existsSync(shared)).toBe(true);
  expect(folder).toBeTruthy();
  expect(fs.existsSync(folder)).toBe(false);
});

test('a folder that cannot be deleted gives a warning', () => {
  expect(fs.existsSync(shared)).toBe(true);
  // removeFolders below would take the one of beforeAll too
  removeFolders();
  const left = newFolder(),
    { rmSync } = fs,
    { warn } = console,
    warnings = [];
  fs.rmSync = () => {
    throw new Error('in use');
  };
  console.warn = text => warnings.push(text);
  try {
    removeFolders();
  } finally {
    fs.rmSync = rmSync;
    console.warn = warn;
    fs.rmSync(left, { recursive: true, force: true });
  }
  expect(warnings).toEqual([`temporary folder left behind: ${left}: in use`]);
});

// only the test of helpers.js deletes the folders
test('a spec that makes temporary folders takes its test from helpers.js', () => {
  // every folder of browser/
  const here = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'),
    specs = fs.readdirSync(here, { recursive: true }).filter(file => file.endsWith('.spec.js')),
    wrong = specs.filter(file => {
      const text = fs.readFileSync(path.join(here, file), 'utf8');
      return /\b(newFolder|render|references)\(/.test(text) && /\btest\b[^;]*from 'playwright\/test'/.test(text);
    });
  expect(specs.length).toBeGreaterThan(60);
  expect(wrong).toEqual([]);
});
