// Writes the lists of LANGUAGE.md and LANGUAGE-AI.md from the code, then LANGUAGE.html from LANGUAGE.md, and the examples of
// the editor from the folder examples, beside this one: node manual.js
// Each list stays between <!-- list:name --> and <!-- /list -->; the text around it is written by hand.
// LANGUAGE-pt.md is the translation of LANGUAGE.md, with its own page. After a change in the English text, translate its
// section and say so: node manual.js --translated boxes connections
const crypto = require('node:crypto'),
  fs = require('node:fs'),
  path = require('node:path'),
  Arc23 = require('./src/index.js');
require('./src/locales/en.js');
require('./src/locales/pt.js');
require('./src/examples/examples.js');

const { EXAMPLES, LANGUAGE_LIST, KINDS, CLOUD_LIST, PRODUCTS, KIND_ALIASES, KIND_ROLES, ROLE_NAMES, REFERENCE, STYLE_LIST } = Arc23,
  { words, describedAs, kindInfo } = REFERENCE,
  textsOf = id => LANGUAGE_LIST.find(l => l.id === id).texts,
  en = textsOf('en'),
  pt = textsOf('pt'),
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
    'error.domainLine': 'A domain is declared as an element, with its systems in a block. The form of before, domain "Name": element, element, works too.',
    'error.domainInside': 'A domain is a part of the company, on the Overview, and not of a system.',
    'error.domainLevel': 'Write the name of the system that has it inside, and not of the element.',
    'error.domainOutside': 'Everything else stays on the Overview, out of the domains.',
    'error.domainTwice': 'A system is in one domain only.',
    'error.domainName': 'In the form of one line, the name is what tells one domain from another.',
    'error.domainContents': 'The systems of a domain are only named in it. They are declared outside, with what they have inside.',
    'error.domainSystemsTwice': 'The list is one line, with commas between the names.',
    'error.domainTech': 'A domain is not made of a technology: its systems are.',
    'error.domainLink': 'The drawing joins the arrows of the systems at the domain by itself.',
    'error.domainLinkEmpty': 'The domain has no system yet. Declare one and put its name in the list.',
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
    'error.onlySystems': 'It is about moving an element on the screen. Put it inside a system, or leave it on the Overview.',
    'error.pasteHere': 'The copy would not be a valid model at this level. Paste at another level.',
  },
};

// the same reasons in Portuguese. A test checks that they are all here
const ERRORS_PT = {
  'dsl/parse.js': {
    'error.unreadable': 'A linha não segue nenhuma forma da linguagem. Compare-a com as formas acima.',
    'error.curlyQuotes': 'Um texto copiado de um documento muitas vezes vem com aspas curvas. Troque-as por aspas retas.',
    'error.boxLine': 'Uma linha com = declara um elemento, e algo nela falta ou está fora do lugar: uma aspa, o título ou um quarto texto.',
    'error.boxName': 'É pelo nome que as conexões chegam a um elemento. Escreva-o sem espaços, hifens ou acentos; o título pode ter tudo isso.',
    'error.linkLine': 'Uma linha com uma seta é uma conexão. Confira os dois nomes, as aspas e se há uma seta só.',
    'error.titleLine': 'O título recebe um único texto, entre aspas.',
    'error.directionLine': 'Um nível é desenhado na horizontal ou na vertical.',
    'error.hintLine': 'Uma dica de posição diz qual elemento mover, o lado e o elemento que serve de referência.',
    'error.braceAlone': 'Passe o { para o fim da linha de cima.',
    'error.braceClose': 'Ponha o } em uma linha só dele.',
    'error.extraBrace': 'Há um } a mais do que os elementos abertos com {.',
    'error.missingBrace': 'Um elemento ou um bloco metadata foi aberto e não foi fechado.',
    'error.unknownType': 'O tipo não está na lista de tipos acima. Use o mais próximo, ou um genérico.',
    'error.duplicateName': 'Dois elementos lado a lado não podem ter o mesmo nome. Elementos dentro de elementos diferentes podem.',
    'error.undefined': 'Uma conexão ou uma dica de posição usa um nome que não está no bloco dela nem em um bloco externo: o elemento não foi declarado, o título foi escrito no lugar do nome, as maiúsculas são outras ou o caminho está errado.',
    'error.nameElsewhere': 'O nome não está naquele bloco nem em um bloco externo. Chega-se a um elemento de outro bloco pelo caminho mais curto, como transfers.api.',
    'error.ownColumn': 'own-row é para os lados left-of e right-of.',
    'error.ownRow': 'own-column é para os lados above e below.',
    'error.relativeSelf': 'O mesmo elemento está dos dois lados da dica de posição.',
    'error.hintLevel':
      'Uma dica de posição move um elemento do seu nível, ou um que aparece fora da moldura: nunca o elemento da moldura, o que o contém ou o que está mais fundo dentro dele.',
    'error.innerOuter': 'Um elemento de fora pode ser posicionado por um de dentro, mas um elemento de dentro não pode ser posicionado por um de fora.',
    'error.hintTwice': 'Cada elemento recebe uma linha de posição em cada nível. Para o mesmo lado, uma só linha aceita vários elementos.',
    'error.hintSides': 'Cada elemento recebe uma linha de posição em cada nível, com um único lado.',
    'error.hintLoop': 'As dicas de posição pedem lugares que não podem valer todos ao mesmo tempo.',
    'error.domainLine': 'Um domínio é declarado como um elemento, com os sistemas dele em um bloco. A forma de antes, domain "Nome": elemento, elemento, também funciona.',
    'error.domainInside': 'Um domínio é uma parte da empresa, na Visão geral, e não de um sistema.',
    'error.domainLevel': 'Escreva o nome do sistema que o tem dentro, e não o do elemento.',
    'error.domainOutside': 'Todo o resto fica na Visão geral, fora dos domínios.',
    'error.domainTwice': 'Um sistema fica em um domínio só.',
    'error.domainName': 'Na forma de uma linha, é o nome que separa um domínio do outro.',
    'error.domainContents': 'Um domínio só cita os sistemas dele. Eles são declarados fora, com o que têm dentro.',
    'error.domainSystemsTwice': 'A lista é uma linha, com vírgulas entre os nomes.',
    'error.domainTech': 'Um domínio não é feito de uma tecnologia: os sistemas dele são.',
    'error.domainLink': 'O desenho junta sozinho, no domínio, as setas dos sistemas.',
    'error.domainLinkEmpty': 'O domínio ainda não tem sistemas. Declare um e ponha o nome dele na lista.',
    'error.metadataOutside': 'Os metadados pertencem a um elemento.',
    'error.metadataOpen': 'A palavra metadata e o { dela ficam sozinhos na linha, em minúsculas.',
    'error.metadataTwice': 'Um elemento tem um único bloco metadata.',
    'error.metadataLine': 'A linha não é uma chave e um valor. Este erro também aparece quando falta um }.',
    'error.metadataNoKey': 'Cada valor precisa de uma chave.',
    'error.metadataKey': 'As chaves seguem a regra dos nomes. O valor pode ter espaços e acentos.',
    'error.metadataValue': 'Todo valor é um texto entre aspas, mesmo um número ou uma data.',
    'error.metadataClose': 'O } não pode dividir a linha com uma chave.',
    'error.metadataKeyTwice': 'Para mais de um valor, escreva todos em uma linha, separados por vírgulas.',
  },
  'dsl/edit-model.js': {
    'error.undefined': 'O elemento foi removido do texto nesse meio-tempo.',
    'error.insideItself': 'Solte o elemento fora do que ele contém.',
    'error.peopleOverview': 'Uma pessoa não é movida para dentro de outro elemento.',
    'error.moveChangesLinks': 'Os nomes nas conexões passariam a apontar para outro lugar. Escreva os caminhos e mova as linhas à mão.',
    'error.moveNameConflict': 'Um elemento esconderia outro de que uma conexão ou dica de posição precisa. Renomeie um dos elementos citados e tente de novo.',
    'error.nothingToPaste': 'Copie um elemento antes de colar.',
    'error.onlySystems': 'Aparece ao mover um elemento na tela. Ponha-o dentro de um sistema ou deixe-o na Visão geral.',
    'error.pasteHere': 'A cópia não seria um modelo válido neste nível. Cole em outro nível.',
  },
};

// what the lists and the page say by themselves, in each language. `values` names what an error fills in
const ENGLISH = {
    id: 'en',
    tag: 'en',
    file: 'LANGUAGE.md',
    page: 'LANGUAGE.html',
    texts: en,
    errors: ERRORS,
    values: {},
    roleOf: role => ROLE_NAMES[role],
    contents: 'Contents',
    agnostic: 'Cloud-agnostic',
    inside: 'Inside a service',
    words: ['Word', 'Written as', 'What it does'],
    types: style => ['Type', 'Name on the screen', `Role in ${style}`, 'Example'],
    aliases: ['Also accepted', 'Same as'],
    messages: ['Message', 'Why, and what to do'],
  },
  PORTUGUESE = {
    id: 'pt',
    tag: 'pt-BR',
    file: 'LANGUAGE-pt.md',
    page: 'LANGUAGE-pt.html',
    texts: pt,
    errors: ERRORS_PT,
    values: {
      name: 'nome',
      line: 'linha',
      lines: 'linhas',
      open: 'linha',
      type: 'tipo',
      block: 'bloco',
      paths: 'caminhos',
      other: 'outro',
      target: 'elemento',
      shadow: 'outro',
      domain: 'domínio',
      system: 'sistema',
    },
    roleOf: role => pt['role.' + role],
    contents: 'Conteúdo',
    agnostic: pt['types.generic'],
    inside: 'Dentro de um serviço',
    words: ['Palavra', 'Como se escreve', 'O que faz'],
    types: style => ['Tipo', 'Nome na tela', `Papel no ${style}`, 'Exemplo'],
    aliases: ['Também aceito', 'O mesmo que'],
    messages: ['Mensagem', 'Por que acontece e o que fazer'],
  };

// a whole list block: it does not run over the start of the next one
const LIST = /(<!-- list:([\w-]+) -->\n)(?:(?!<!-- list:)[\s\S])*?(<!-- \/list -->)/g;

const code = t => '`' + t + '`',
  nameOf = (k, language) => PRODUCTS[k]?.name || language.texts['kind.' + k],
  exampleOf = k => {
    const { name, title } = kindInfo(k);
    return `${name} = ${k} "${title}"`;
  },
  table = (head, rows) => [head, head.map(() => '---'), ...rows].map(r => `| ${r.join(' | ')} |`).join('\n'),
  errorsOf = (file, { messages, errors, texts, values }) =>
    table(
      messages,
      Object.entries(errors[file]).map(([key, why]) => [code(texts[key].replace(/\{(\w+)\}/g, (_, v) => `<${values[v] || v}>`)), why]),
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
  words: language => table(language.words, words.map(w => [code(w.word), code(w.write), language.texts['word.' + w.word]])),
  types: language => {
    const { name } = STYLE_LIST.find(s => s.byRole),
      titles = [language.agnostic, language.inside];
    return GROUPS.map(
      ([group, kinds], i) =>
        `### ${titles[i] || group}\n\n` +
        table(
          language.types(name[language.id] || name.en),
          kinds.map(k => [code(k), nameOf(k, language), language.roleOf(KIND_ROLES[k]), code(exampleOf(k))]),
        ),
    ).join('\n\n');
  },
  aliases: language => {
    const aliases = Object.entries(KIND_ALIASES);
    return table(language.aliases, aliases.map(([a, k]) => [code(a), code(k)]));
  },
  errors: language => errorsOf('dsl/parse.js', language),
  'editor-errors': language => errorsOf('dsl/edit-model.js', language),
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
  // an accent leaves its letter
  slugOf = text =>
    text
      .normalize('NFD')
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
function page(markdown, { tag, file, contents: label } = ENGLISH) {
  const { body, headings } = bodyOf(markdown),
    title = markdown.match(/^# (.+?)\r?$/m)?.[1] || 'Manual',
    contents = `<nav aria-label="${label}">\n<ul>\n${headings
      .map(h => `<li${h.level > 2 ? ' class="sub"' : ''}><a href="#${h.id}">${inline(h.text)}</a></li>`)
      .join('\n')}\n</ul>\n</nav>`,
    first = body.findIndex(b => b.startsWith('<h2'));
  body.splice(first < 0 ? body.length : first, 0, contents);
  return `<!doctype html>
<!-- Written from ${file} by node manual.js. Change that file, not this one -->
<html lang="${tag}">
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
function build(text, language = ENGLISH) {
  const eol = text.includes('\r\n') ? '\r\n' : '\n';
  return text
    .replace(/\r\n/g, '\n')
    .replace(LIST, (_, open, name, close) => `${open}\n${LISTS[name](language)}\n\n${close}`)
    .replace(/\n/g, eol);
}

// The sections of a manual written by hand, each from its heading to the next one, with its blocks and without its lists and
// comments. `mark` is the English section that a translation was made from, written under its heading
const MARK = /^<!-- translated-from: ([\w-]+) ([0-9a-f]{12}|new) -->$/,
  FENCE = /^```/;

// The English words of a list that a person translates: its heads, the titles of its groups and, in some lists, a column.
// The names of the products stay as they are, so a new type or cloud asks for no translation
const TRANSLATED_COLUMN = { words: 2, errors: 0, 'editor-errors': 0 };
function wordsOf(name, list) {
  const lines = list.split('\n'),
    products = Arc23.CLOUD_LIST.map(c => '### ' + c.manualName),
    isRule = line => /^\| ---/.test(line || ''),
    column = TRANSLATED_COLUMN[name];
  return lines.flatMap((line, i) => {
    if (line.startsWith('#')) return products.includes(line) ? [] : [line];
    if (!line.startsWith('|') || isRule(line)) return [];
    if (isRule(lines[i + 1])) return [line];
    return column === undefined ? [] : [line.slice(2, -2).split(' | ')[column]];
  });
}

function sectionsOf(text, { errors }) {
  const reasons = { errors: errors['dsl/parse.js'], 'editor-errors': errors['dsl/edit-model.js'] },
    words = {},
    // the reasons of the errors are written by hand too, so a change in one asks for its translation
    lines = text
      .replace(/\r\n/g, '\n')
      .replace(LIST, (all, open, name) => {
        words[open.trim()] = wordsOf(name, all);
        return `${open}\n${Object.values(reasons[name] || {}).join('\n\n')}\n`;
      })
      .split('\n'),
    sections = [];
  let block = null;
  const add = (kind, line) => sections.at(-1)?.blocks.push((block = { kind, text: line }));
  for (const line of lines) {
    const heading = line.match(/^(#{1,6}) (.+)$/),
      mark = line.match(MARK);
    if (block?.kind === 'example') {
      if (FENCE.test(line)) block = null;
      else block.text += line + '\n';
    } else if (heading) {
      sections.push({ id: slugOf(heading[2]), level: heading[1].length, heading: heading[2], mark: null, blocks: [] });
      block = null;
    } else if (FENCE.test(line)) {
      add('example', '');
      block.fence = line;
    } else if (mark) sections.at(-1).mark = { id: mark[1], hash: mark[2] };
    else if (/^<!-- list:/.test(line)) {
      add('list', line);
      block.words = words[line];
      block = null;
    } else if (!line.trim()) block = null;
    else if (line.startsWith('- ')) add('item', line);
    else if (block?.kind === 'text' || block?.kind === 'item') block.text += ' ' + line.trim();
    else add('text', line);
  }
  return sections;
}

// what changes when the English of a section changes, with the words of its lists, and not with its examples, which are compared
const hashOf = ({ heading, blocks }) =>
  crypto
    .createHash('sha256')
    .update([heading, ...blocks.filter(b => b.kind !== 'example').flatMap(b => b.words || b.text.replace(/\s+/g, ' '))].join('\n'))
    .digest('hex')
    .slice(0, 12);

// What is wrong in a translation, a line for each problem, or nothing
function translationProblems(source, translation, language = PORTUGUESE) {
  const from = sectionsOf(source, ENGLISH),
    to = sectionsOf(translation, language),
    problems = [],
    codeOf = text => (text.match(/`[^`]*`/g) || []).sort().join(' '),
    boldOf = text => (text.match(/\*\*.+?\*\*/g) || []).length,
    // a link to a section is the same when it goes to the same place of the manual
    linksOf = (text, sections) =>
      [...text.matchAll(/\]\(([^)\s]+)\)/g)]
        .map(([, to]) => (to.startsWith('#') ? `#${sections.findIndex(s => s.id === to.slice(1))}` : to))
        .sort()
        .join(' ');
  if (!/^\s*#/.test(source)) problems.push('there is text before the first heading of the English manual');
  if (from.length !== to.length) problems.push(`${to.length} sections, and not ${from.length}`);
  from.forEach((a, i) => {
    const b = to[i],
      say = what => problems.push(`${a.id}: ${what}`);
    if (!b) return say('missing');
    if (b.mark?.id !== a.id) return say(`"${b.heading}" is in its place, translated from ${b.mark?.id || 'nothing'}`);
    if (b.level !== a.level) say('another level of heading');
    if (b.mark.hash !== hashOf(a)) say('the English text changed after the translation');
    if (b.heading === a.heading) say('the heading is not translated');
    const kinds = s => s.blocks.map(x => x.kind).join(' ');
    if (kinds(a) !== kinds(b)) return say(`has ${kinds(b)}, and not ${kinds(a)}`);
    a.blocks.forEach((x, n) => {
      const y = b.blocks[n],
        where = `block ${n + 1}`;
      if (x.kind === 'example' || x.kind === 'list') {
        if (x.text !== y.text || x.fence !== y.fence) say(`${where}: another ${x.kind}`);
        return;
      }
      if (x.text === y.text) say(`${where}: not translated`);
      // the reasons of the errors have no code between backticks, and neither has their translation
      if (codeOf(x.text) !== codeOf(y.text)) say(`${where}: other code in the text`);
      if (boldOf(x.text) !== boldOf(y.text)) say(`${where}: other words in bold`);
      if (linksOf(x.text, from) !== linksOf(y.text, to)) say(`${where}: other links`);
    });
  });
  return problems;
}

// the translation with the sections of these ids marked as made from the English text of now
function markTranslated(source, translation, ids) {
  const sections = new Map(sectionsOf(source, ENGLISH).map(s => [s.id, s]));
  for (const id of ids) {
    const mark = new RegExp(`^<!-- translated-from: ${id} \\S+ -->`, 'm');
    if (!sections.has(id) || !mark.test(translation)) throw new Error(`no section "${id}" in both manuals`);
    translation = translation.replace(mark, `<!-- translated-from: ${id} ${hashOf(sections.get(id))} -->`);
  }
  return translation;
}

// The file of the examples with their texts written again, keeping the end of line it has. Each text is between backticks, as
// it is in its file
const EXAMPLES_FILE = 'src/examples/examples.js',
  ORIGINALS = path.join(__dirname, '../examples'),
  TEXTS = /( *\/\/ <texts>\n)[\s\S]*?( *\/\/ <\/texts>\n)/;
function examples(text, original = id => fs.readFileSync(path.join(ORIGINALS, `${id}.arc`), 'utf8')) {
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

// the page of a manual, with the end of line it already has, or else that of its source
function writePage(language) {
  const source = fs.readFileSync(path.join(__dirname, language.file), 'utf8'),
    target = path.join(__dirname, language.page),
    eol = (fs.existsSync(target) ? fs.readFileSync(target, 'utf8') : source).includes('\r\n') ? '\r\n' : '\n';
  fs.writeFileSync(target, page(source, language).replace(/\n/g, eol));
}

if (require.main === module) {
  writePage(ENGLISH);

  // a copy of the tool may have only the manuals in English
  const translated = path.join(__dirname, PORTUGUESE.file),
    [option, ...ids] = process.argv.slice(2);
  if (option && (option !== '--translated' || !ids.length)) {
    console.error('usage: node manual.js, or node manual.js --translated and the names of the sections');
    process.exit(1);
  }
  if (fs.existsSync(translated)) {
    const source = fs.readFileSync(path.join(__dirname, ENGLISH.file), 'utf8');
    let text = build(fs.readFileSync(translated, 'utf8'), PORTUGUESE);
    if (option === '--translated') text = markTranslated(source, text, ids);
    fs.writeFileSync(translated, text);
    writePage(PORTUGUESE);
    for (const problem of translationProblems(source, text)) console.warn(`${PORTUGUESE.file}: ${problem}`);
  }

  // a copy of the tool alone does not have the originals, and keeps the texts it has. The folder may also be of someone else
  const full = path.join(__dirname, EXAMPLES_FILE);
  if (fs.existsSync(path.join(ORIGINALS, `${EXAMPLES[0].id}.arc`))) fs.writeFileSync(full, examples(fs.readFileSync(full, 'utf8')));
  else console.warn(`${EXAMPLES_FILE}: not written, because the folder examples is not beside the tool`);
}

module.exports = {
  build,
  page,
  examples,
  EXAMPLES_FILE,
  listsOf,
  FILES,
  ERRORS,
  EXPECTED_LISTS,
  ERRORS_PT,
  PORTUGUESE,
  translationProblems,
  markTranslated,
};
