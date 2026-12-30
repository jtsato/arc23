// What more than one file of tests uses. Each file runs in a process of its own, with its own copy of all this
const test = require('node:test'),
  fs = require('node:fs'),
  os = require('node:os'),
  path = require('node:path'),
  { spawnSync } = require('node:child_process'),
  vm = require('node:vm'),
  Arc23 = require('../src/index.js');
// the folder of the tool
const TOOL = path.join(__dirname, '..');
const EXAMPLE = path.join(TOOL, 'example/ecommerce.arc'),
  folders = new Set(),
  newFolder = () => {
    const d = fs.mkdtempSync(path.join(os.tmpdir(), 'arc23-'));
    folders.add(d);
    return d;
  };

// after each test, passed or failed. Windows may hold a file for a moment, so it tries again
test.afterEach(() => {
  for (const d of folders)
    try {
      fs.rmSync(d, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
    } catch (e) {
      console.warn(`temporary folder left behind: ${d}: ${e.message}`);
    }
  folders.clear();
});

const read = f => fs.readFileSync(path.join(TOOL, f), 'utf8');

// files that the page loads, in order
const PAGE_FILES = [...read('editor.html').matchAll(/<script src="([^"]+)"/g)].map(m => m[1]);

const filesOf = (type, folder = '') =>
  fs
    .readdirSync(path.join(TOOL, 'src', folder), { recursive: true })
    .map(f => path.posix.join(folder, f.replaceAll('\\', '/')))
    .filter(f => f.endsWith(type))
    .sort();
// the .js files of a folder of src/ and of the folders inside it, such as editor/canvas/view.js
const filesIn = folder => filesOf('.js', folder);
// every .css file of src/, so that a new one is not forgotten
const cssFiles = () => filesOf('.css');

const cli = (...a) => spawnSync('node', [path.join(TOOL, 'cli.js'), ...a], { encoding: 'utf8' });

// the files of exports/ as the page loads them, over the core and with no editor
const loadExports = () => {
  const core = { ...Arc23 },
    // the pen that measures texts, which a translation makes when it loads
    document = { createElement: () => ({ getContext: () => ({}) }) };
  delete core.editor;
  for (const f of PAGE_FILES.filter(f => f.startsWith('src/exports/'))) vm.runInNewContext(read(f), { Arc23: core, document });
  return core.EXPORT_LIST;
};

const HINTED =
  'u = person "U"\ns = system "S" {\n a = web "A"\n b = service "B"\n c = database "C"\n a -> b "x"\n b -> c "y"\n#\n}\ne = external "E"\nu -> s.a\ns.b -> e';

// the types of a cloud, by its id
const kindsOf = id => Arc23.CLOUD_LIST.find(c => c.id === id).kinds;

// a copy of the tool in a temporary folder, with one more way to change its files
const copyOfTool = change => {
  const d = newFolder(),
    edit = (file, f) => fs.writeFileSync(path.join(d, file), f(fs.readFileSync(path.join(d, file), 'utf8')));
  for (const f of ['cli.js', 'colors.js', 'clouds.js', 'manual.js', 'editor.html', 'src', ...manual.FILES])
    fs.cpSync(path.join(TOOL, f), path.join(d, f), { recursive: true });
  // the originals of the examples, without their images
  fs.mkdirSync(path.join(d, 'example'));
  for (const { id } of Arc23.EXAMPLES) fs.cpSync(path.join(TOOL, `example/${id}.arc`), path.join(d, `example/${id}.arc`));
  change(edit, d);
  return d;
};

// the core of a copy of the tool with other options in colors.js
const coreWith = options => {
  const d = newFolder();
  fs.cpSync(path.join(TOOL, 'src'), path.join(d, 'src'), { recursive: true });
  fs.writeFileSync(path.join(d, 'colors.js'), `module.exports = { ${options} }`);
  return require(path.join(d, 'src/index.js'));
};

// a system with loose boxes, outer boxes and hints, or not
const crowd = ({ loose = 0, outer = false, hints = false }) =>
  's = system "S" {\n' +
  Array.from({ length: 9 + loose }, (_, i) => `  b${i} = ${['service', 'web', 'database'][i % 3]} "Box ${i}"\n`).join(
    '',
  ) +
  Array.from({ length: 8 }, (_, i) => `  b${i >> 1} -> b${i + 1} "Sends data to the" "HTTP"\n`).join('') +
  '  b7 -> b2 "Reads from the"\n' +
  (hints ? '  b3 below b0\n  b5 right-of b3\n  b8 left-of b1\n' : '') +
  '}\n' +
  (outer
    ? 'p = person "Customer"\ne = external "Bank"\np -> s.b0 "Uses"\ns.b4 -> e "Charges"\ne -> s "Calls back"\n'
    : '');

// every language of the folder, the examples, and then the choice between the languages
const LANGUAGE_FILES = filesIn('locales').filter(f => f !== 'locales/i18n.js');
for (const f of [...LANGUAGE_FILES, 'examples/examples.js', 'locales/i18n.js']) require('../src/' + f);

const { texts: TEXTS, translate } = Arc23;

// the examples and the test models, whose folder has the other name in the pipelines for other repositories. A copy of the tool
// alone has none
const MODELS = ['example', '../tests/models', '../arc23-tests/models']
  .filter(folder => fs.existsSync(path.join(TOOL, folder)))
  .flatMap(folder =>
    fs
      .readdirSync(path.join(TOOL, folder))
      .filter(f => f.endsWith('.arc'))
      .map(f => `${folder}/${f}`),
  );

const BOX = [204, 158];

// positions fixed by the person, on every side, and a box with no connection
const PLACED =
  'a = system "A" {\n b = service "B"\n c = service "C"\n d = database "D"\n e = queue "E"\n f = cache "F"\n b -> c\n c below b\n d above b\n e right-of d\n}\nu = person "User"\nu -> a.b\nu above a';

// the clouds of the tool, and a box of a type once changed to one of them
const CLOUDS = ['aws', 'azure', 'gcp'];
const convert = (kind, cloud, core = Arc23) => core.convertCloud(`a = ${kind} "A"`, cloud);
const manual = require('../manual.js');

// The dense case from tests/benchmark-organize.js, including its parallel arrows.
function denseDrawing(n) {
  const rows = ['app = system "Application" {'];
  for (let i = 0; i < n; i++) rows.push(`  s${i} = service "Service ${i}"`);
  for (let i = 1; i < n; i++) {
    const dashed = i % 4 === 3;
    rows.push(`  s${i - (dashed ? 2 : 1)} ${dashed ? '-->' : '->'} s${i} "${dashed ? 'Notifies' : 'Calls'}"`);
  }
  for (let i = 0; i < n - 1; i++) {
    for (let j = i + 1; j < n; j++) {
      if (i === j - (j % 4 === 3 ? 2 : 1)) continue;
      if (j - i <= 3 || (j - i) % 10 === 0) rows.push(`  s${i} -> s${j} "Reads"`);
    }
    if (i % 4 === 0) rows.push(`  s${i} --> s${i + 1} "Publishes"`);
  }
  return [...rows, '  s1 right-of s0 // manual', '}', ''].join('\n');
}

module.exports = {
  Arc23,
  TOOL,
  EXAMPLE,
  newFolder,
  read,
  PAGE_FILES,
  filesIn,
  cssFiles,
  cli,
  loadExports,
  HINTED,
  kindsOf,
  copyOfTool,
  coreWith,
  crowd,
  denseDrawing,
  LANGUAGE_FILES,
  TEXTS,
  translate,
  MODELS,
  BOX,
  PLACED,
  CLOUDS,
  convert,
  manual,
};
