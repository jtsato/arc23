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
// The examples, the documents and the test models are beside the tool, in the repository. A copy of the tool alone has none, and
// the tests that need them are skipped. What is looked for are files, because the folder of someone else may have the same name
const missing = (what, ...files) => !files.every(f => fs.existsSync(path.join(TOOL, '..', f))) && `there is no ${what} beside the tool`,
  NO_EXAMPLES = missing('examples', 'examples/ecommerce.arc'),
  NO_DOCS = missing('docs', 'docs/ADRs.md', 'docs/CONTRIBUTING.md'),
  // the folder of the browser tests has the other name in the pipelines for other repositories
  TEST_MODELS = ['../tests/models', '../arc23-tests/models'].find(f => fs.existsSync(path.join(TOOL, f, 'domains.arc'))),
  NO_TESTS = !TEST_MODELS && 'there is no tests beside the tool',
  // for a test that any models serve
  NO_MODELS = NO_EXAMPLES && NO_TESTS && 'there is no examples and no tests beside the tool';
const EXAMPLE = path.join(TOOL, '../examples/ecommerce.arc'),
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
    pen = { measureText: t => ({ width: Arc23.emWidth(t) * parseFloat(/[\d.]+(?=px)/.exec(pen.font)) }) },
    document = { createElement: () => ({ getContext: () => pen }) };
  delete core.editor;
  for (const f of PAGE_FILES.filter(f => f.startsWith('src/exports/'))) vm.runInNewContext(read(f), { Arc23: core, document, btoa });
  return core.EXPORT_LIST;
};

const HINTED =
  'u = person "U"\ns = system "S" {\n a = web "A"\n b = service "B"\n c = database "C"\n a -> b "x"\n b -> c "y"\n#\n}\ne = external "E"\nu -> s.a\ns.b -> e';

// the types of a cloud, by its id
const kindsOf = id => Arc23.CLOUD_LIST.find(c => c.id === id).kinds;

// a copy of the tool in a temporary folder, with one more way to change its files
const copyOfTool = change => {
  const folder = newFolder(),
    d = path.join(folder, 'arc23'),
    edit = (file, f) => fs.writeFileSync(path.join(d, file), f(fs.readFileSync(path.join(d, file), 'utf8')));
  for (const f of ['cli.js', 'colors.js', 'clouds.js', 'manual.js', 'editor.html', 'src', ...manual.FILES])
    fs.cpSync(path.join(TOOL, f), path.join(d, f), { recursive: true });
  // the originals of the examples, which are beside the tool. Where they are not, the texts that the tool has of them
  fs.mkdirSync(path.join(folder, 'examples'));
  for (const { id, text } of Arc23.EXAMPLES)
    fs.writeFileSync(path.join(folder, `examples/${id}.arc`), NO_EXAMPLES ? text : fs.readFileSync(path.join(TOOL, `../examples/${id}.arc`)));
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

// the examples and the test models. A copy of the tool alone has none
const MODEL_FOLDERS = [...(NO_EXAMPLES ? [] : ['../examples']), ...(NO_TESTS ? [] : [TEST_MODELS])],
  MODELS = MODEL_FOLDERS.flatMap(folder =>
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

// The part of the editor that drops a box or changes its owner, with the screen left out. complete counts the drawings
// made with arrows for the attempts, and texts keeps the text of each composition
function editorInNode() {
  const made = { complete: 0, texts: [] },
    // how the screen draws: direction, style and curved
    look = {},
    said = [],
    textOf = new WeakMap(),
    parse = t => {
      const model = Arc23.parse(t);
      textOf.set(model, t);
      return model;
    },
    compose = (...a) => {
      made.texts.push(textOf.get(a[0]));
      const scene = Arc23.compose(...a);
      if (scene.edges) made.complete++;
      return scene;
    },
    saved = globalThis.Arc23;
  globalThis.Arc23 = { ...Arc23, compose, parse };
  const load = f => {
    delete require.cache[require.resolve(`../src/editor/${f}.js`)];
    require(`../src/editor/${f}.js`);
  };
  load('state');
  const { editor } = globalThis.Arc23,
    { state } = editor,
    source = { value: '' },
    buttons = {},
    // what the screen does: reads the text and draws the level
    update = () => {
      state.model = Arc23.parse(source.value);
      state.scene = Arc23.compose(state.model, state.level, 1200, 750, look.direction ?? 'vertical', look.style, undefined, false, look.curved);
    };
  Object.assign(editor, {
    source,
    update,
    undoStack: [],
    $: id => (buttons[id] ??= {}),
    t: key => key,
    DIRECTIONS: ['vertical', 'horizontal'],
    curvesArrows: () => !!look.curved,
    canOpen: () => false,
    toast: (type, message) => said.push(message),
    smoothly: change => change(),
    settleDrawing: () => true,
    parentId: id => id.split('.').slice(0, -1).join('.'),
    levelOf: id => Arc23.levelOf(state.model, id),
    holds: (outer, id) => Arc23.holds(state.model, outer, id),
    levelName: id => id,
    kindName: kind => kind[0].toUpperCase() + kind.slice(1),
    writeAddress: () => {},
    build: () => {},
    animateTo: () => {},
    select: () => {},
    selectedIds: () => state.selection?.ids ?? (state.selection?.id ? [state.selection.id] : []),
    plural: (n, one, more) => `${n} ${n === 1 ? one : more}`,
    clearSelection: () => {},
    goTo: level => {
      state.level = level;
      update();
    },
  });
  load('code/edit');
  load('canvas/positions');
  load('canvas/find-slot');
  load('canvas/drop');
  load('canvas/owner');
  globalThis.Arc23 = saved;
  const act = (text, level, change) => {
    source.value = text;
    state.level = level;
    state.selection = null;
    update();
    made.complete = 0;
    made.texts = [];
    return change() === false ? null : { ...made, text: source.value };
  };
  return {
    // drops the box on a point of a level of the text, and gives the text after it
    drop: (text, level, id, x, y) =>
      act(text, level, () => {
        const box = state.scene.nodes.find(n => n.id === id),
          slot = editor.findSlot(box, x, y);
        if (!slot) return false;
        editor.dropInto(box, slot);
      }),
    // the same, and with what the help of the drag said, and the scene of after
    dropSaying: (text, level, id, dx, dy) => {
      let slot;
      const after = act(text, level, () => {
        const box = state.scene.nodes.find(n => n.id === id);
        slot = editor.findSlot(box, box.x + dx, box.y + dy);
        if (!slot) return false;
        editor.dropInto(box, slot);
      });
      return after && { ...after, slot, scene: state.scene, model: state.model };
    },
    // the same with the key held: gives also the place, in the frame of before, and the scene of after
    leave: (text, id, x, y) => {
      let owner, slot;
      const after = act(text, '', () => {
        const box = state.scene.nodes.find(n => n.id === id);
        owner = editor.findOwner(box, x, y, x, y, true);
        if (!owner?.external) return false;
        slot = editor.findSlot({ ...box, ext: 1 }, x, y, true);
        editor.leaveCompany(box, slot);
      });
      return after && { ...after, slot, scene: state.scene, model: state.model };
    },
    // what a change of the editor leaves in the text, such as a box deleted
    act: (text, level, change) => act(text, level, () => change(editor, state)).text,
    changeOwner: (text, level, id, to) => act(text, level, () => editor.changeOwner(id, to)),
    place: (text, level, ...position) => act(text, level, () => editor.placeBeside(...position)).text,
    flip: (text, level) => act(text, level, buttons.direction.onclick).text,
    // with the level drawn as asked, such as { direction: 'horizontal', style: 'c4' }. messages gets what the screen says
    organize: (text, level, { messages = [], ...asked } = {}) => {
      const { style } = state;
      Object.assign(look, asked);
      state.style = asked.style ?? style;
      said.length = 0;
      try {
        return act(text, level, buttons.organize.onclick).text;
      } finally {
        for (const k of Object.keys(asked)) delete look[k];
        state.style = style;
        messages.push(...said.map(message => message()));
      }
    },
    arrange: async (text, level) => {
      source.value = text;
      state.level = level;
      update();
      await editor.autoArrange();
      return source.value;
    },
  };
}

module.exports = {
  editorInNode,
  Arc23,
  TOOL,
  EXAMPLE,
  NO_EXAMPLES,
  NO_DOCS,
  NO_TESTS,
  NO_MODELS,
  TEST_MODELS,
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
  MODEL_FOLDERS,
  MODELS,
  BOX,
  PLACED,
  CLOUDS,
  convert,
  manual,
};
