// Reference images: run `npm run reference` when the drawing changes on purpose, and review the difference in the commit.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { render, removeFolders, modelPath, MODELS, STYLES } from './helpers.js';

export const FOLDER = path.join(path.dirname(fileURLToPath(import.meta.url)), 'reference');
// the embedded font is left out, to keep the files small; and a difference of less than half a point does not count
const withoutFont = s => s.replace(/<style>@font-face[\s\S]*?<\/style>/, '');
export const normalize = s =>
  withoutFont(s)
    .replace(/-?\d+\.\d+/g, n => String(Math.round(+n * 2) / 2))
    .replace(/\r\n/g, '\n');
export const references = name =>
  Object.fromEntries(
    [...STYLES.map(e => [e, e]), ['sketch-light', 'sketch', 'light'], ['c4-classic', 'c4-classic']].flatMap(
      ([p, e, theme]) =>
        Object.entries(render(modelPath(name), e, 'auto', theme)).map(([f, s]) => [
          path.join(name, p, f),
          withoutFont(s),
        ]),
    ),
  );

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  fs.rmSync(FOLDER, { recursive: true, force: true });
  let n = 0;
  try {
    for (const m of MODELS)
      for (const [f, s] of Object.entries(references(m))) {
        const p = path.join(FOLDER, f);
        fs.mkdirSync(path.dirname(p), { recursive: true });
        fs.writeFileSync(p, s);
        n++;
      }
  } finally {
    removeFolders();
  }
  console.log(`${n} reference images written`);
}
