// Writes the lists of LANGUAGE.md and LANGUAGE-AI.md from the code, then LANGUAGE.html from LANGUAGE.md, and the examples of
// the editor from the folder example: node manual.js
// Each list stays between <!-- list:name --> and <!-- /list -->; the text around it is written by hand.
const fs = require('node:fs'),
  path = require('node:path'),
  Arc23 = require('./src/index.js');
require('./src/locales/en.js');
require('./src/examples/examples.js');

const { EXAMPLES, LANGUAGE_LIST, KINDS, CLOUD_LIST, PRODUCTS, KIND_ALIASES, KIND_ROLES, ROLE_NAMES, REFERENCE, STYLE_LIST } = Arc23,
  { words, describedAs, kindInfo } = REFERENCE,
  en = LANGUAGE_LIST.find(l => l.id === 'en').texts,
  FILES = ['LANGUAGE.md', 'LANGUAGE-AI.md'],
  INSIDE_SERVICE = ['component', 'api', 'rules', 'repository', 'publisher', 'integration'],
  generic = Object.keys(KINDS).filter(k => !PRODUCTS[k]),
  GROUPS = [
    ['Cloud-agnostic', generic.filter(k => !INSIDE_SERVICE.includes(k))],
    ['Inside a service', INSIDE_SERVICE],
    ...CLOUD_LIST.map(c => [c.manualName, Object.keys(c.kinds)]),
  ];

// why each error happens and what to do. A test checks that every error of the two files of the core is here
const ERRORS = {
  'dsl/parse.js': {
    'error.unreadable': 'The line fits no form of the language. Compare it with the forms above.',
    'error.curlyQuotes': 'Text copied from a document often has curly quotes. Replace them with straight ones.',
    'error.boxLine': 'A line with = declares an element, and something in it is missing or out of place: a quote, the title, or a fourth text.',
    'error.boxName': 'A name is how links reach an element. Write it without spaces, hyphens or accents; the title can have them.',
    'error.linkLine': 'A line with an arrow is a connection. Check the two names, the quotes and that there is only one arrow.',
    'error.titleLine': 'The title takes one text between quotes.',
    'error.directionLine': 'A level is drawn either horizontally or vertically.',
    'error.hintLine': 'A position names the element to move, the side and the element it is placed by.',
    'error.braceAlone': 'Move the { to the end of the line above.',
    'error.braceClose': 'Put the } on a line of its own.',
    'error.extraBrace': 'There is one } more than there are elements opened with {.',
    'error.missingBrace': 'An element or a metadata block was opened and never closed.',
    'error.unknownType': 'The type is not in the list of types above. Use the closest one, or a generic one.',
    'error.duplicateName': 'Two elements side by side cannot share a name. Elements inside different elements can.',
    'error.undefined': 'A connection or a position uses a name that is not in its block or an outer block: the element was not declared, the title was written instead of the name, the capitals differ, or the path is wrong.',
    'error.nameElsewhere': 'The name is not in that block or an outer block. An element of another block is reached by the shortest path, such as transfers.api.',
    'error.ownColumn': 'own-row is for the sides left-of and right-of.',
    'error.ownRow': 'own-column is for the sides above and below.',
    'error.relativeSelf': 'The same element is on both sides of the position.',
    'error.hintLevel':
      'A position moves an element of its level, or one shown outside the frame: never the element of the frame, what contains it, or what is deeper inside.',
    'error.innerOuter': 'An outer element can be placed by an inner one, but an inner element cannot be placed by an outer one.',
    'error.hintTwice': 'Each element takes one position line at each level. With the same side, one line takes several elements.',
    'error.hintSides': 'Each element takes one position line at each level, with a single side.',
    'error.hintLoop': 'The positions ask for places that cannot all be true.',
    'error.metadataOutside': 'Metadata belongs to an element.',
    'error.metadataOpen': 'The word metadata and its { stay alone on the line, in lower case.',
    'error.metadataTwice': 'An element has a single metadata block.',
    'error.metadataLine': 'The line is not a key and a value. This is also what a missing } shows.',
    'error.metadataNoKey': 'Each value needs a key.',
    'error.metadataKey': 'Keys follow the rule of names. The value can have spaces and accents.',
    'error.metadataValue': 'Every value is a text between quotes, even a number or a date.',
    'error.metadataClose': 'The } cannot share the line with a key.',
    'error.metadataKeyTwice': 'For more than one value, write them on one line, separated by commas.',
  },
  'dsl/edit-model.js': {
    'error.undefined': 'The element was removed from the text in the meantime.',
    'error.insideItself': 'Drop the element outside what it contains.',
    'error.peopleOverview': 'A person is not moved into another element.',
    'error.moveChangesLinks': 'The names in the connections would point elsewhere. Write the paths and move the lines by hand.',
    'error.moveNameConflict': 'An element would hide another needed by a connection or position. Rename one of the named elements and try again.',
    'error.nothingToPaste': 'Copy an element before pasting.',
    'error.pasteHere': 'The copy would not be a valid model at this level. Paste at another level.',
  },
};

// a whole list block: it does not run over the start of the next one
const LIST = /(<!-- list:([\w-]+) -->\n)(?:(?!<!-- list:)[\s\S])*?(<!-- \/list -->)/g;

const code = t => '`' + t + '`',
  nameOf = k => PRODUCTS[k]?.name || en['kind.' + k],
  exampleOf = k => {
    const { name, title } = kindInfo(k);
    return `${name} = ${k} "${title}"`;
  },
  table = (head, rows) => [head, head.map(() => '---'), ...rows].map(r => `| ${r.join(' | ')} |`).join('\n'),
  errorsOf = file =>
    table(
      ['Message', 'Why, and what to do'],
      Object.entries(ERRORS[file]).map(([key, why]) => [code(en[key].replace(/\{(\w+)\}/g, '<$1>')), why]),
    );

// a sentence for each kind of a group, with the kinds of the clouds that are like it, in the order of the clouds
const usesOf = group =>
  group
    .map(k => {
      const like = Object.keys(PRODUCTS).filter(x => x === k || PRODUCTS[x].like === k);
      return `- ${(PRODUCTS[k] ? like : [k, ...like]).join(', ')}: ${en['about.' + describedAs(k)]}`;
    })
    .join('\n');

const [firstCloud, ...otherClouds] = CLOUD_LIST.map(c => c.name);

const LISTS = {
  words: () => table(['Word', 'Written as', 'What it does'], words.map(w => [code(w.word), code(w.write), en['word.' + w.word]])),
  types: () =>
    GROUPS.map(
      ([group, kinds]) =>
        `### ${group}\n\n` +
        table(
          ['Type', 'Name on the screen', `Role in ${STYLE_LIST.find(s => s.byRole).name.en}`, 'Example'],
          kinds.map(k => [code(k), nameOf(k), ROLE_NAMES[KIND_ROLES[k]], code(exampleOf(k))]),
        ),
    ).join('\n\n'),
  aliases: () => {
    const aliases = Object.entries(KIND_ALIASES);
    return table(['Also accepted', 'Same as'], aliases.map(([a, k]) => [code(a), code(k)]));
  },
  errors: () => errorsOf('dsl/parse.js'),
  'editor-errors': () => errorsOf('dsl/edit-model.js'),
  'short-types': () =>
    [
      'Cloud-agnostic:',
      usesOf(GROUPS[0][1]),
      '',
      'Inside a service:',
      usesOf(GROUPS[1][1]),
      '',
      `Cloud (on each line: ${firstCloud} first, then the ${otherClouds.slice(0, -1).join(', ')} and ${otherClouds.at(-1)} equivalents):`,
      usesOf(Object.keys(PRODUCTS).filter(k => !PRODUCTS[k].like)),
    ].join('\n'),
};

const escapeHtml = t => t.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

// The Markdown that LANGUAGE.md uses, and no more: headings, paragraphs, lists, tables, fenced code, inline code, bold and
// links. Comments are left out
const inline = text =>
    text
      .split(/(`[^`]*`)/)
      .map((part, i) =>
        i % 2
          ? `<code>${escapeHtml(part.slice(1, -1))}</code>`
          : escapeHtml(part)
              .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
              .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, '<a href="$2">$1</a>'),
      )
      .join(''),
  slugOf = text =>
    text
      .toLowerCase()
      .replace(/[^a-z0-9 -]/g, '')
      .trim()
      .replace(/ /g, '-'),
  cellsOf = line =>
    line
      .slice(1, -1)
      .split('|')
      .map(c => c.trim()),
  rowOf = (tag, line) => `<tr>${cellsOf(line)
    .map(c => `<${tag}>${inline(c)}</${tag}>`)
    .join('')}</tr>`;

function bodyOf(markdown) {
  const lines = markdown.replace(/\r\n/g, '\n').split('\n'),
    out = [],
    headings = [],
    ids = new Map();
  // the lines from here on that are of the same block
  let i = 0;
  const take = pattern => {
    const block = [];
    while (i < lines.length && pattern.test(lines[i])) block.push(lines[i++]);
    return block;
  };
  const STARTS = /^(```|#{1,6} |- |\||<!--)/;
  while (i < lines.length) {
    const line = lines[i];
    let m;
    if (!line.trim() || /^<!--.*-->$/.test(line)) i++;
    else if (line.startsWith('```')) {
      i++;
      const code = take(/^(?!```$)/);
      i++;
      out.push(`<pre><code>${escapeHtml(code.join('\n'))}</code></pre>`);
    } else if ((m = line.match(/^(#{1,6}) (.+)$/))) {
      i++;
      const level = m[1].length,
        slug = slugOf(m[2]),
        n = ids.get(slug) || 0,
        id = n ? `${slug}-${n}` : slug;
      ids.set(slug, n + 1);
      if (level > 1) headings.push({ level, id, text: m[2] });
      out.push(`<h${level} id="${id}">${inline(m[2])}</h${level}>`);
    } else if (line.startsWith('- ')) {
      out.push(`<ul>\n${take(/^- /).map(l => `<li>${inline(l.slice(2))}</li>`).join('\n')}\n</ul>`);
    } else if (line.startsWith('|')) {
      const [head, , ...rows] = take(/^\|/);
      out.push(
        `<div class="table"><table>\n<thead>${rowOf('th', head)}</thead>\n<tbody>\n${rows.map(r => rowOf('td', r)).join('\n')}\n</tbody>\n</table></div>`,
      );
    } else {
      const text = [lines[i++]];
      while (i < lines.length && lines[i].trim() && !STARTS.test(lines[i])) text.push(lines[i++]);
      out.push(`<p>${inline(text.join(' '))}</p>`);
    }
  }
  return { body: out, headings };
}

const STYLE = `
:root { color-scheme: light dark; --bg: #ffffff; --fg: #1d2127; --dim: #5a626e; --rule: #d9dde3; --soft: #f3f4f6; --link: #0b57c2; }
@media (prefers-color-scheme: dark) {
  :root { --bg: #15181d; --fg: #e4e7eb; --dim: #9aa3af; --rule: #343a43; --soft: #1f232a; --link: #8ab8ff; }
}
body { max-width: 60rem; margin: 0 auto; padding: 1.5rem 1rem 4rem; background: var(--bg); color: var(--fg); font: 16px/1.55 system-ui, sans-serif; }
h1, h2, h3 { line-height: 1.25; }
h2 { margin-top: 2.5rem; padding-bottom: 0.25rem; border-bottom: 1px solid var(--rule); }
a { color: var(--link); }
code { font-family: ui-monospace, Consolas, monospace; font-size: 0.9em; background: var(--soft); border-radius: 4px; padding: 0.1em 0.3em; }
pre { overflow-x: auto; background: var(--soft); border-radius: 8px; padding: 0.8rem 1rem; }
pre code { padding: 0; }
nav { border: 1px solid var(--rule); border-radius: 8px; padding: 0.5rem 1rem; }
nav ul { margin: 0.3rem 0; padding-left: 1.2rem; }
nav .sub { list-style: circle; margin-left: 1.2rem; color: var(--dim); }
.table { overflow-x: auto; }
table { border-collapse: collapse; width: 100%; }
th, td { border: 1px solid var(--rule); padding: 0.3rem 0.6rem; text-align: left; vertical-align: top; }
th { background: var(--soft); }
`.trim();

// the whole page, with its style and its table of contents, so that it opens from the folder
function page(markdown) {
  const { body, headings } = bodyOf(markdown),
    title = markdown.match(/^# (.+?)\r?$/m)?.[1] || 'Manual',
    contents = `<nav aria-label="Contents">\n<ul>\n${headings
      .map(h => `<li${h.level > 2 ? ' class="sub"' : ''}><a href="#${h.id}">${inline(h.text)}</a></li>`)
      .join('\n')}\n</ul>\n</nav>`,
    first = body.findIndex(b => b.startsWith('<h2'));
  body.splice(first < 0 ? body.length : first, 0, contents);
  return `<!doctype html>
<!-- Written from LANGUAGE.md by node manual.js. Change that file, not this one -->
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(title)}</title>
<style>
${STYLE}
</style>
</head>
<body>
<main>
${body.join('\n')}
</main>
</body>
</html>
`;
}

// the lists each manual must have
const EXPECTED_LISTS = {
  'LANGUAGE.md': ['words', 'types', 'aliases', 'errors', 'editor-errors'],
  'LANGUAGE-AI.md': ['short-types'],
};
const listsOf = text => [...text.replace(/\r\n/g, '\n').matchAll(LIST)].map(m => m[2]);

// the file with its lists written again, keeping the end of line it has
function build(text) {
  const eol = text.includes('\r\n') ? '\r\n' : '\n';
  return text
    .replace(/\r\n/g, '\n')
    .replace(LIST, (_, open, name, close) => `${open}\n${LISTS[name]()}\n\n${close}`)
    .replace(/\n/g, eol);
}

// The file of the examples with their texts written again, keeping the end of line it has. Each text is between backticks, as
// it is in its file
const EXAMPLES_FILE = 'src/examples/examples.js',
  TEXTS = /( *\/\/ <texts>\n)[\s\S]*?( *\/\/ <\/texts>\n)/;
function examples(text, original = id => fs.readFileSync(path.join(__dirname, `example/${id}.arc`), 'utf8')) {
  const eol = text.includes('\r\n') ? '\r\n' : '\n',
    texts = EXAMPLES.map(({ id }) => `    '${id}': \`${original(id).replace(/\r\n/g, '\n').replace(/[\\`]|\$(?=\{)/g, '\\$&')}\`,\n`);
  return text
    .replace(/\r\n/g, '\n')
    .replace(TEXTS, (_, open, close) => open + texts.join('') + close)
    .replace(/\n/g, eol);
}

if (require.main === module)
  for (const file of FILES) {
    const full = path.join(__dirname, file);
    fs.writeFileSync(full, build(fs.readFileSync(full, 'utf8')));
  }

if (require.main === module) {
  const source = fs.readFileSync(path.join(__dirname, 'LANGUAGE.md'), 'utf8'),
    target = path.join(__dirname, 'LANGUAGE.html'),
    // with the end of line the page already has, or else that of its source
    eol = (fs.existsSync(target) ? fs.readFileSync(target, 'utf8') : source).includes('\r\n') ? '\r\n' : '\n';
  fs.writeFileSync(target, page(source).replace(/\n/g, eol));

  const full = path.join(__dirname, EXAMPLES_FILE);
  fs.writeFileSync(full, examples(fs.readFileSync(full, 'utf8')));
}

module.exports = { build, page, examples, EXAMPLES_FILE, listsOf, FILES, ERRORS, EXPECTED_LISTS };
