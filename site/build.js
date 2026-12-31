// Builds the site in dist/: the editor in one file, with its CSS and JavaScript inside, and the manuals.
// The list of files and their order are the ones of editor.html. Any doubt stops it with an error, and nothing is published.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url)),
  SOURCE = path.join(HERE, '../src'),
  OUTPUT = path.join(HERE, 'dist'),
  // the team may delete it, and the editor works without it
  OPTIONAL = ['clouds.js'];

// What is published besides the page. The license of the font of Sketch goes along, because the font is inside the page
export const COPIES = ['LANGUAGE.html', 'LANGUAGE.md', 'LANGUAGE-pt.html', 'LANGUAGE-pt.md', 'LANGUAGE-AI.md', 'src/assets/font-OFL.txt'];

const LINK = /<link rel="stylesheet" href="([^"]+)" \/>/g,
  SCRIPT = /<script src="([^"]+)"><\/script>/g;

const stop = message => {
  throw new Error(message);
};

// what would close the block too early. "<script" too: after a "<!--" in the code, it hides the end of the block
const mustNotHave = { js: /<\/?script/i, css: /<\/style/i };
const safe = (text, kind, where) => {
  const found = text.match(mustNotHave[kind]);
  return found ? stop(`${where} has "${found[0]}", which would break the page`) : text;
};

// The page with everything inside. `folder` has the editor.html, and `minify(text, 'js' or 'css')` gives the small text
export async function onePage(folder, minify) {
  const read = (file, kind) => {
    const full = path.join(folder, file);
    if (!fs.existsSync(full)) {
      if (OPTIONAL.includes(file)) return '';
      stop(`editor.html asks for ${file}, which does not exist`);
    }
    const text = safe(fs.readFileSync(full, 'utf8'), kind, file);
    // at the top of the joined text, it would apply to every file; below the top, to none
    if (kind === 'js' && /^(\s|\/\/.*|\/\*[^]*?\*\/)*(['"])use strict\2/.test(text)) stop(`${file} starts with "use strict"`);
    return text;
  };
  // classic scripts share the global names, so they are joined first and minified after, and never bundled as modules.
  // The line break ends a comment on the last line, and the semicolon, a command without its own
  const block = async (files, kind) => {
    const text = files.map(f => read(f, kind)).join(kind === 'js' ? '\n;\n' : '\n');
    return safe(await minify(text, kind), kind, 'the minified text').trim();
  };

  // without the comments, a tag inside one is not taken as part of the page
  const html = fs.readFileSync(path.join(folder, 'editor.html'), 'utf8').replace(/<!--[^]*?-->/g, ''),
    end = html.indexOf('</head>'),
    head = html.slice(0, end),
    body = html.slice(end),
    files = (text, tag) => [...text.matchAll(tag)].map(m => m[1]),
    styles = files(head, LINK),
    scripts = files(body, SCRIPT);
  if (end < 0 || !styles.length || !scripts.length) stop('editor.html has no head, no CSS or no scripts');

  const css = await block(styles, 'css');
  if (/@import|url\((?!\s*["']?(data:|#))/i.test(css)) stop('the CSS asks for another file');
  const early = [];
  for (const file of files(head, SCRIPT)) early.push(await block([file], 'js'));
  const code = await block(scripts, 'js');

  // the CSS in the place of the first link; the scripts of the head where they are; the others in the place of the last one
  let link = 0, script = 0, last = 0;
  const newHead = head
      .replace(LINK, () => (link++ ? '' : '<style></style>'))
      .replace(SCRIPT, () => '<script data-early></script>'),
    newBody = body.replace(SCRIPT, () => (++last === scripts.length ? '<script></script>' : '')),
    shell = newHead + newBody;
  // looked for before the code goes in, because the code may have text that looks like a tag
  const outside = shell.match(/<script\b[^>]*\bsrc\b[^>]*>|<link\b(?![^>]*\bhref="data:)[^>]*>/i);
  if (outside) stop(`the page still asks for another file: ${outside[0]}`);
  if (newBody.match(/<script/gi).length > 1) stop('editor.html has a script in the body that is not a file');

  // with functions, because a "$&" of the code has a meaning in a replacement text
  return (
    newHead
      .replace('<style></style>', () => `<style>${css}</style>`)
      .replace(/<script data-early>/g, () => `<script>${early[script++]}`) +
    newBody.replace('<script></script>', () => `<script>${code}</script>`)
  );
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  // first, so that a build that stops leaves nothing to publish
  fs.rmSync(OUTPUT, { recursive: true, force: true });
  const { transform } = await import('esbuild');
  const minify = async (text, loader) =>
    (await transform(text, { loader, minify: true, charset: 'utf8', legalComments: 'none' })).code;
  const page = await onePage(SOURCE, minify);
  fs.mkdirSync(OUTPUT);
  fs.writeFileSync(path.join(OUTPUT, 'index.html'), page);
  for (const f of COPIES) fs.copyFileSync(path.join(SOURCE, f), path.join(OUTPUT, path.basename(f)));
  console.log(`site/dist: index.html with ${Math.round(Buffer.byteLength(page) / 1024)} KB, and ${COPIES.length} files`);
}
