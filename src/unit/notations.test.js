const test = require('node:test'),
  assert = require('node:assert'),
  fs = require('node:fs'),
  path = require('node:path'),
  { spawnSync } = require('node:child_process'),
  { Arc23, TOOL, newFolder, read, filesIn, cssFiles, copyOfTool, coreWith } = require('./helpers.js');

// in the dark theme, where a light color of colors.js stays as it is written
const withColors = c => {
  const d = newFolder();
  for (const f of ['cli.js', 'src']) fs.cpSync(path.join(TOOL, f), path.join(d, f), { recursive: true });
  if (c !== null) fs.writeFileSync(path.join(d, 'colors.js'), `module.exports=${c}`);
  fs.writeFileSync(path.join(d, 'm'), 'a = auth "A"\nb = database "B"\na --> b');
  const r = spawnSync('node', [path.join(d, 'cli.js'), path.join(d, 'm'), path.join(d, 's'), '--theme', 'dark'], { encoding: 'utf8' });
  return { r, x: r.status ? '' : fs.readFileSync(path.join(d, 's/overview.svg'), 'utf8') };
};

test('colors.js changes color and role, and the legend follows', () => {
  const p = withColors(null);
  assert.equal(p.r.status, 0);
  assert.ok(p.x.includes('Support') && !p.x.includes('Entry'));
  const { x } = withColors("{sketch:{data:'#00ffcc',entry:'yellow'},roles:{auth:'entry'}}");
  assert.ok(x.includes('#00ffcc') && x.includes('#ffec57') && x.includes('Entry') && !x.includes('Support'));
});

test('a colors.js from before the role of people gives no warning, and one with it is followed', () => {
  assert.equal(withColors("{sketch:{entry:'blue',support:'gray'}}").r.status, 0);
  const { r, x } = withColors("{sketch:{people:'#00ffcc'},roles:{auth:'people'}}");
  assert.equal(r.status, 0);
  assert.ok(x.includes('#00ffcc') && x.includes('People'));
});

test('a colors.js from before the role of systems gives no warning, and one with it is followed', () => {
  const drawn = c => {
    const core = coreWith(c);
    return { warnings: core.warnings, svg: core.renderSvg(core.parse('s = system "S"'), '') };
  };
  const before = drawn("sketch:{people:'cyan',compute:'yellow'}");
  assert.deepEqual(before.warnings, []);
  assert.ok(before.svg.includes('#00245a') && !before.svg.includes('#6f5310'), 'the color of Compute is not of the systems');
  const own = drawn("sketch:{system:'green'}");
  assert.deepEqual(own.warnings, []);
  assert.ok(own.svg.includes('#005b3b') && !own.svg.includes('#00245a'));
  // a team may still put the systems with what runs
  const together = drawn("sketch:{compute:'yellow'},roles:{system:'compute'}");
  assert.deepEqual(together.warnings, []);
  assert.ok(together.svg.includes('#6f5310') && together.svg.includes('>Compute<'));
});

test('a wrong color stops the pipeline with a clear message', () => {
  const { r } = withColors("{sketch:{data:'greenish',info:'blue'}}");
  assert.equal(r.status, 1);
  assert.match(r.stderr, /"greenish" in sketch\.data/);
  assert.match(r.stderr, /"info" in sketch/);
});

// the style that does not exist, which the browser tests share
const BLUEPRINT = read('style.fixture.js');

// a copy of the tool with that style: its file, and its line in the page and in the list of Node
const toolWithBlueprint = () =>
  copyOfTool((edit, folder) => {
    fs.mkdirSync(path.join(folder, 'src/notations/blueprint'));
    fs.writeFileSync(path.join(folder, 'src/notations/blueprint/style.js'), BLUEPRINT);
    edit('editor.html', t => t.replace(/( *<script src="src\/notations\/)sketch(\/style\.js"><\/script>\r?\n)/, '$&$1blueprint$2'));
    edit('src/index.js', t => t.replace("'notations/sketch/style',", "$& 'notations/blueprint/style',"));
  });

test('a new style needs only its file and its line in the page and in the list of Node', () => {
  const d = toolWithBlueprint(),
    file = path.join(d, 'm.arc'),
    run = (...a) => spawnSync('node', [path.join(d, 'cli.js'), ...a], { encoding: 'utf8' }),
    images = (style, folder, ...more) => {
      const r = run(file, folder, '--style', style, ...more);
      assert.equal(r.status, 0, r.stderr);
      return Object.fromEntries(fs.readdirSync(folder).map(f => [f, fs.readFileSync(path.join(folder, f), 'utf8')]));
    };
  assert.match(fs.readFileSync(path.join(d, 'editor.html'), 'utf8'), /notations\/blueprint\/style\.js/);
  fs.writeFileSync(file, 'u = person "User"\ns = system "Shop" {\n  a = service "API" "Sells"\n  b = database "Data"\n  a -> b "Reads" "SQL"\n}\nu --> s.a "Buys"');
  // the command line: the list of styles, in the place its file says, and its themes
  assert.match(run().stderr, /\[--style sketch\|blueprint\|c4\|c4-classic\] \[--theme light\|dark\]/);
  assert.match(run(file, path.join(d, 'x'), '--style', 'blueprint', '--theme', 'pink').stderr, /^blueprint does not have the theme "pink"\. Use light or dark\./);
  // the drawing, with its legend, font, frame and colors
  const light = images('blueprint', path.join(d, 'light')),
    dark = images('blueprint', path.join(d, 'dark'), '--theme', 'dark');
  assert.deepEqual(Object.keys(light), ['overview.svg', 's.svg']);
  for (const text of ['font-family="monospace"', '<title>Plan of s</title>', '>Shop</text>', '>API</text>', '>Reads</text>', '>[SQL]</text>', '>Plan service</text>', '>Plan other</text>', '#fdfdf5'])
    assert.ok(light['s.svg'].includes(text), text);
  assert.doesNotMatch(light['s.svg'], /\[async\]|@font-face|undefined|NaN/);
  assert.ok(dark['s.svg'].includes('#101820') && !dark['s.svg'].includes('#fdfdf5'));
  // the other styles stay as they were
  for (const style of Arc23.STYLES) {
    const model = Arc23.parse(fs.readFileSync(file, 'utf8')),
      found = images(style, path.join(d, style));
    assert.equal(found['overview.svg'], Arc23.renderSvg(model, '', 'auto', style), style);
    assert.equal(found['s.svg'], Arc23.renderSvg(model, 's', 'auto', style), style);
  }
  const core = require(path.join(d, 'src/index.js'));
  assert.deepEqual([core.warnings, core.DEFAULT_STYLE, core.styleOf('blueprint').id], [[], 'sketch', 'blueprint']);
});

// The words of the names of the styles in a file, from its code. What only points to the file of a style is left out, as is
// what is not code: comments, colors, the paths of the icons, the font and the description of the page for search engines.
// A name made in parts while running, such as 'sk' + 'etch', is not seen
const styleWords = (file, text) => {
  const strings = /'(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*"/.source,
    // a string goes first, and stays: what looks like a comment inside it is not one
    comments = new RegExp(`${strings}|/\\*[\\s\\S]*?\\*/|(?<=^|\\s)//.*$`, 'gm'),
    words = new RegExp(`.{0,30}(?:${[...new Set(Arc23.STYLES.flatMap(s => s.split('-')))].join('|')}|esbo[cç]o|clássico).{0,20}`, 'gi'),
    code = text
      // the title and the description of the page name the C4 model, which is not the style: only these words, and only there
      .replace(file.endsWith('.html') ? /<title>[^<]*<\/title>|<meta\s+name="description"[^>]*>/g : /$^/, m => m.replace(/\bC4 model\b/g, ''))
      .replace(file.endsWith('.html') ? /<!--[\s\S]*?-->|<meta\s+name="claude:search"[^>]*>/g : comments, m => (/^['"]/.test(m) ? m : ''))
      .replace(/<script src="src\/(?:notations|exports\/\w+)\/[\w/-]+\.js"><\/script>/g, '')
      .replace(file === 'src/index.js' ? /^ *'notations\/[\w/-]+',$/gm : /$^/, '')
      .replace(/#[0-9a-f]{3,8}\b|\bd="[^"$]*"|[A-Za-z0-9+/=]{100,}/gi, '');
  return [...code.matchAll(words)].map(m => `${file}: ${m[0].trim()}`);
};

test('outside its folder, its translations and colors.js, no file names a style', () => {
  const own = /^(?:notations\/|exports\/\w+\/)/,
    files = ['editor.html', 'cli.js', 'manual.js', 'clouds.js', ...cssFiles().map(f => 'src/' + f), ...filesIn().filter(f => !own.test(f)).map(f => 'src/' + f)];
  assert.ok(files.length > 60, 'every file was read');
  assert.deepEqual(files.flatMap(f => styleWords(f, read(f))), []);
  // each translation has the name of its style, and a copy without the one of a style uses its generic one
  for (const folder of ['exports/drawio', 'exports/excalidraw'])
    assert.deepEqual(filesIn(folder).map(f => path.basename(f, '.js')).sort(), [...Arc23.STYLES].sort());
  // and the reader sees a name wherever the code may have one
  for (const [file, text] of [
    ['src/editor/x.js', "if (state.style === 'sketch') draw();"],
    ['src/layout/x.js', 'const curvedC4 = 1; // no'],
    ['src/exports/x.js', "f(scene.style.id !== 'c4-classic');"],
    ['src/editor/canvas/canvas.css', '#canvas.c4 #drawing { color: red }'],
    ['editor.html', '<button data-style="sketch">'],
    ['editor.html', '<title>C4 model in Sketch</title>'],
    ['editor.html', '<meta name="description" content="In C4" />'],
    ['editor.html', '<button title="C4 model">'],
    ['src/locales/x.js', "'style.a': 'Esboço',"],
    ['cli.js', '`[--style sketch|other]`'],
    ['src/editor/x.js', "const u = 'a // b', s = 'sketch';"],
    ['src/editor/x.js', "`<path d=\"${style === 'sketch' ? a : b}\"/>`"],
  ])
    assert.equal(styleWords(file, text).length, 1, text);
});

test('the image says in words what it shows', () => {
  const M = Arc23.parse(
      'u = person "User"\ns = system "Shop" {\n a = web "Site <1>"\n b = service "API" {\n  x = component "X"\n  y = component "Y"\n }\n q = queue "Events"\n a -> b.x "Places orders using the" "JSON/HTTPS"\n a -> b.y "SQL goes to the"\n b --> q "Publishes" \n q -> a\n}\nu -> s.a "Shops on the"',
    ),
    text = level => {
      const svg = Arc23.renderSvg(M, level);
      const [, d] = svg.match(/<desc>([\s\S]*?)<\/desc>/);
      assert.equal(svg.match(/aria-description="([^"]*)"/)[1], d);
      return d.replace(/&#(\d+);/g, (_, n) => String.fromCharCode(n));
    };
  assert.equal(text(''), 'Shows: User, Shop. User shops on the Shop.');
  assert.equal(
    text('s'),
    'Shop contains: Site <1>, API, Events. Site <1> places orders using the API (JSON/HTTPS). Site <1> SQL goes to the API. API publishes Events (asynchronous). Events connects to Site <1>. User shops on the Site <1>.',
  );
});

test('colors that show side by side can be told apart, also with color blindness, and are readable', () => {
  // what each kind of color blindness sees: Machado, Oliveira and Fernandes, 2009, at full strength
  const SEEN = {
      common: [
        [1, 0, 0],
        [0, 1, 0],
        [0, 0, 1],
      ],
      protanopia: [
        [0.152286, 1.052583, -0.204868],
        [0.114503, 0.786281, 0.099216],
        [-0.003882, -0.048116, 1.051998],
      ],
      deuteranopia: [
        [0.367322, 0.860646, -0.227968],
        [0.280085, 0.672501, 0.047413],
        [-0.01182, 0.04294, 0.968881],
      ],
      tritanopia: [
        [1.255528, -0.076749, -0.178779],
        [-0.078411, 0.930809, 0.147602],
        [0.004733, 0.691367, 0.3039],
      ],
    },
    linear = h =>
      [1, 3, 5]
        .map(i => parseInt(h.slice(i, i + 2), 16) / 255)
        .map(v => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)),
    // OKLab, where the distance follows what the eye sees
    lab = ([r, g, b]) => {
      const [l, m, s] = [
        [0.4122214708, 0.5363325363, 0.0514459929],
        [0.2119034982, 0.6806995451, 0.1073969566],
        [0.0883024619, 0.2817188376, 0.6299787005],
      ].map(([x, y, z]) => Math.cbrt(x * r + y * g + z * b));
      return [
        0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
        1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
        0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
      ];
    },
    seen = (h, matrix) =>
      lab(
        matrix.map(row =>
          Math.max(
            0,
            Math.min(
              1,
              row.reduce((t, v, i) => t + v * linear(h)[i], 0),
            ),
          ),
        ),
      ),
    contrast = (a, b) => {
      const [x, y] = [a, b].map(h => linear(h).reduce((t, v, i) => t + v * [0.2126, 0.7152, 0.0722][i], 0.05));
      return Math.max(x, y) / Math.min(x, y);
    },
    groups = [
      Object.values(Arc23.ROLE_COLORS),
      [Arc23.C4_PERSON_COLORS, Arc23.C4_SYSTEM_COLORS, ...Arc23.C4_EXTERNAL_COLORS],
    ];
  for (const group of groups)
    for (const [tone, background] of [
      [0, '#17171a'],
      [1, '#ffffff'],
      [2, '#ffffff'],
    ]) {
      const colors = group.map(c => c[tone]);
      for (const c of colors) assert.ok(contrast(c, background) >= 4.5, `${c} on ${background}`);
      colors.forEach((a, i) =>
        colors.slice(0, i).forEach(b => {
          for (const [kind, matrix] of Object.entries(SEEN)) {
            const [p, q] = [seen(a, matrix), seen(b, matrix)],
              distance = 100 * Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
            assert.ok(distance >= 7, `${a} and ${b}, ${kind}: ${distance.toFixed(1)}`);
          }
        }),
      );
    }
});

test('a level with nothing inside shows in its frame what its box shows from outside', () => {
  const model = Arc23.parse('shop = system "Shop" "Sells to people all over the country and ships the orders" "Java"');
  for (const style of Arc23.STYLES) {
    const svg = Arc23.renderSvg(model, 'shop', 'auto', style),
      drawing = svg.slice(svg.indexOf('<rect x='));
    assert.equal(drawing.match(/>Shop</g).length, style === 'c4' ? 2 : 1, `${style}: once in the frame, and the owner in the C4 legend`);
    assert.match(drawing, /Sells to people/, style);
    // in Sketch a description of two lines takes the place of the technology in the box, but not in the frame
    assert.match(drawing, style === 'sketch' ? />Java</ : /\[Software System: Java\]/, style);
  }
});

test('the frame of a level with nothing inside has the mark of the shape, in the same place as in the box', () => {
  const at = (svg, part) => svg.match(new RegExp(part))?.slice(1).map(Number),
    drawn = (kind, style) => {
      const model = Arc23.parse(`x = ${kind} "X"`),
        scene = Arc23.compose(model, 'x', 1200, 750, 'auto', style);
      return { svg: Arc23.paint(scene, model, 'x', false), frame: scene.frame };
    };
  // where the first mark of each shape is, from the left and the top of what has it
  const marks = {
    service: ['d="M(-?[\\d.]+) (-?[\\d.]+)L', 14, 13],
    web: ['<ellipse cx="([\\d.-]+)" cy="([\\d.-]+)" rx="4"', 14, 12],
    mobile: ['<ellipse cx="([\\d.-]+)" cy="([\\d.-]+)" rx="4.5"', null, null],
    component: ['<rect x="([\\d.-]+)" y="([\\d.-]+)" width="26" height="15"', -13, 26],
  };
  for (const [kind, [part, left, top]] of Object.entries(marks))
    for (const style of ['c4', 'c4-classic']) {
      const { svg, frame } = drawn(kind, style),
        found = at(svg, part);
      assert.ok(found, `${kind} has its mark in ${style}`);
      // the home button of a phone is at the middle of its right side
      const [x, y] = left === null ? [frame[2] - 10, (frame[1] + frame[3]) / 2] : [frame[0] + left, frame[1] + top];
      assert.deepEqual(found.map(Math.round), [x, y].map(Math.round), `${kind} in ${style}`);
    }
  for (const kind of ['system', 'database', 'queue', 'files'])
    assert.doesNotMatch(drawn(kind, 'c4').svg, /<ellipse|<path/, `${kind} has no mark`);
});

test('c4Arrows takes straight or curved, a wrong value warns, and a colors.js without it gives no warning', () => {
  for (const colors of ['{}', "{ c4Arrows: 'straight' }", "{ c4Arrows: 'curved' }", null])
    assert.equal(withColors(colors).r.status, 0, String(colors));
  const { r } = withColors("{ c4Arrows: 'wavy' }");
  assert.equal(r.status, 1);
  assert.match(r.stderr, /c4Arrows is 'straight' or 'curved', not "wavy"/);
  const wrong = coreWith("c4Arrows: 'wavy'"),
    svg = core => core.renderSvg(core.parse(read('example/ecommerce.arc')), 'ecommerce', 'auto', 'c4');
  assert.equal(svg(wrong), svg(Arc23), 'and the arrows are straight');
});
