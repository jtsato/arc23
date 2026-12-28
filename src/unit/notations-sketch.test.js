const test = require('node:test'),
  assert = require('node:assert'),
  fs = require('node:fs'),
  path = require('node:path'),
  { Arc23, EXAMPLE, newFolder, cli } = require('./helpers.js');

test('in Sketch, people have a role of their own, and authentication is in Support', () => {
  const { items } = sketchLegendOf('a = person "A"\nb = web "B"\nc = auth "C"\nd = identity "D"\ne = armor "E"');
  assert.deepEqual(
    items.map(i => [i.name, i.icons]),
    [
      ['People', ['person']],
      ['Entry', ['web']],
      ['Support', ['auth']],
    ],
  );
  assert.equal(items[0].color, Arc23.ROLE_COLORS.people[2]);
});

test('in Sketch, a system has a role and a color of its own, apart from what is inside it', () => {
  const { items, svg } = sketchLegendOf('u = person "U"\ns = system "S"\nx = external "X"\nc = service "C"');
  assert.deepEqual(items.map(i => i.name), ['People', 'System', 'Compute', 'External']);
  assert.deepEqual([items[1].key, items[1].icons, items[1].color], ['role.system', ['system'], '#00245a']);
  assert.match(svg, />System</);
  const M = Arc23.parse('s = system "S"'),
    borders = theme => [...Arc23.renderSvg(M, '', 'auto', 'sketch', theme).matchAll(/class="hit"[^>]* stroke="(#\w+)"/g)].map(m => m[1]);
  assert.deepEqual([borders('light'), borders('dark')], [['#00245a'], ['#d2eafc']]);
  // no type of a cloud, nor an external system, takes the role
  assert.deepEqual(Object.keys(Arc23.KIND_ROLES).filter(k => Arc23.KIND_ROLES[k] === 'system'), ['system']);
});

test('in Sketch, the frame is dashed and neutral at every level, also at an empty one', () => {
  const M = Arc23.parse(fs.readFileSync(EXAMPLE, 'utf8') + '\nempty = system "Empty"\nbase = database "Base"'),
    levels = Arc23.levelsOf(M).filter(Boolean).concat('empty', 'base');
  assert.ok(levels.length > 3);
  for (const level of levels)
    for (const [theme, color] of [['light', '#000000'], ['dark', '#ffffff']]) {
      const [frame] = Arc23.renderSvg(M, level, 'auto', 'sketch', theme).match(/<rect [^>]*rx="34"[^>]*>/);
      assert.match(frame, new RegExp(`stroke="${color}" stroke-width="1.8" stroke-dasharray="16 8"/>$`), `${level} in ${theme}`);
    }
});

test('the Sketch title is centered, with no background in the frame', () => {
  const x = Arc23.renderSvg(Arc23.parse(fs.readFileSync(EXAMPLE, 'utf8')), 'ecommerce', 'horizontal', 'sketch');
  assert.match(x, /rx="34" fill="none"/);
  assert.match(x, /text-anchor="middle" font-size="22"[^>]*fill="#1b1b1f"[^>]*>E-commerce Platform</);
});

test('light theme of Sketch, the default: only the colors change, and every text is readable', () => {
  const M = Arc23.parse(fs.readFileSync(EXAMPLE, 'utf8')),
    luminance = h =>
      [1, 3, 5]
        .map(i => parseInt(h.slice(i, i + 2), 16) / 255)
        .map(v => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
        .reduce((t, v, i) => t + v * [0.2126, 0.7152, 0.0722][i], 0),
    withoutColors = s => s.replace(/#[0-9a-f]{6}/g, '#');
  for (const level of Arc23.levelsOf(M)) {
    const c = Arc23.renderSvg(M, level, 'auto', 'sketch', 'light');
    const dark = Arc23.renderSvg(M, level, 'auto', 'sketch', 'dark');
    assert.notEqual(dark, c);
    assert.equal(withoutColors(c), withoutColors(dark));
    assert.equal(Arc23.renderSvg(M, level, 'auto', 'sketch'), c);
    assert.doesNotMatch(c, /#121212|#17171a/);
    for (const m of c.matchAll(/<text[^>]*fill="(#[0-9a-f]{6})"/g))
      assert.ok(1.05 / (luminance(m[1]) + 0.05) >= 4.5, m[1]);
  }
  for (const e of Arc23.STYLES) assert.deepEqual(Arc23.themesOf(e), ['light', 'dark']);
  assert.deepEqual(Arc23.STYLES, ['sketch', 'c4', 'c4-classic']);
});

// the legend of a Sketch image: its items, and the icons of each one
function sketchLegendOf(text) {
  const M = Arc23.parse(text),
    scene = Arc23.compose(M, '', 1200, 750),
    items = Arc23.legendItems(scene, M);
  return { items, svg: Arc23.renderSvg(M, '') };
}

test('the Sketch legend chooses one icon per role in catalog order', () => {
  const data = ['a = database "A"', 'b = cache "B"', 'c = files "C"', 'd = bigquery "D"'];
  const icons = lines => sketchLegendOf(lines.join('\n')).items.find(i => i.name === 'Data').icons;
  assert.deepEqual(icons(data.slice(0, 1)), ['database']);
  assert.deepEqual(icons(data), ['database']);
  assert.deepEqual(icons([...data].reverse()), ['database']);
  const entry = sketchLegendOf('a = gateway "A"\nb = apigee "B"').items.find(i => i.name === 'Entry');
  assert.deepEqual(entry.icons, ['gateway']);
  const { svg } = sketchLegendOf(data.join('\n'));
  assert.deepEqual([...svg.matchAll(/class="legend-icon" data-kind="([^"]+)"/g)].map(m => m[1]), ['database']);
});

test('each Sketch role has its first present icon; mixed Support has a legend-only lifebuoy', () => {
  const roles = ['person', 'system', 'gateway', 'service', 'database', 'queue', 'component', 'external', 'ai'];
  const { items, svg } = sketchLegendOf(roles.map((kind, i) => `n${i} = ${kind} "N${i}"`).join('\n'));
  assert.deepEqual(items.map(i => i.icons[0]), roles);
  assert.equal((svg.match(/class="legend-icon"/g) || []).length, roles.length);
  const support = Object.keys(Arc23.KIND_ROLES).filter(k => Arc23.KIND_ROLES[k] === 'support');
  const pair = support.flatMap(a => support.map(b => [a, b])).find(([a, b]) => Arc23.ICONS[a] !== Arc23.ICONS[b]);
  assert.ok(pair);
  const mixed = sketchLegendOf(`a = ${pair[0]} "A"\nb = ${pair[1]} "B"`);
  assert.deepEqual(mixed.items.find(i => i.name === 'Support').icons, [null]);
  assert.match(mixed.svg, /data-kind="lifebuoy"/);
  assert.equal(Arc23.ICONS.lifebuoy, undefined);
});

test('Sketch images and the CLI use the drawing theme for role icons', () => {
  const text = 'a = auth "A"\nb = ai "B"', model = Arc23.parse(text),
    d = newFolder(), file = path.join(d, 'model.arc'), out = path.join(d, 'out');
  fs.writeFileSync(file, text);
  assert.equal(cli(file, out).status, 0);
  assert.equal(fs.readFileSync(path.join(out, 'overview.svg'), 'utf8'), Arc23.renderSvg(model, ''));
  for (const [theme, tone] of [['dark', 0], ['light', 2]]) {
    const svg = Arc23.renderSvg(model, '', 'auto', 'sketch', theme),
      group = svg.match(/<g class="legend-icon" data-kind="lifebuoy"[^>]*>/)[0];
    assert.ok(group.includes(`stroke="${Arc23.ROLE_COLORS.support[tone]}"`), theme);
  }
});

test('the legend change leaves the drawings and C4 image unchanged', () => {
  const hash = s => require('node:crypto').createHash('sha256').update(s).digest('hex'),
    model = Arc23.parse('a = auth "A"\nb = ai "B"\na --> b'),
    expected = {
      sketch: ['e48df9323618a94cc7bcbe43d03ed07a778e1de1f97afe63905c37224441d15d'],
      c4: ['27abe1aab19baac70410863cefbe1dbb931298cae2ca3eb472c5347a6c748eed', 'acad4f6bf8da49c91d9edc95a75d521590662b4fa6c7c5a4ecfe2338102624ab'],
      'c4-classic': ['fc6dbe8e7212a45f7b0bcbc60b203248f23f9a11518853244ba9c8cbdc405e29', '641d15d4a0c5204a025616b4cad2d918321bb0f0f8a56ec58668bae5b95536e7'],
    };
  for (const [style, [drawing, image]] of Object.entries(expected)) {
    const scene = Arc23.compose(model, '', 1200, 750, 'auto', style);
    assert.equal(hash(Arc23.paint(scene, model, '', false)), drawing, style);
    if (image) assert.equal(hash(Arc23.renderSvg(model, '', 'auto', style)), image, style);
  }
  const dark = Arc23.compose(model, '', 1200, 750, 'auto', 'sketch', 'dark');
  assert.equal(hash(Arc23.paint(dark, model, '', false)), '330edab60fb02827a986071c80260c2b93b51a95d8fa042f63d63c5f420bf43a');
});

test('the Sketch legend has a dashed sample only when an arrow is asynchronous', () => {
  const sync = sketchLegendOf('a = service "A"\nb = database "B"\na -> b'),
    async = sketchLegendOf('a = service "A"\nb = database "B"\na --> b');
  assert.ok(!sync.svg.includes('>Asynchronous</text>'));
  assert.ok(async.svg.includes('>Asynchronous</text>'));
  // the sample is a piece of line, with gaps: not a solid one, nor a square as the roles have
  const [, sample] = async.svg.match(/(<[^<>]+\/>)<text [^<>]*>Asynchronous<\/text>/),
    [, from, to] = sample.match(/^<path d="M([\d.-]+) [\d.-]+H([\d.-]+)"/),
    [dash, gap] = sample.match(/stroke-dasharray="([^"]+)"/)[1].split(' ').map(Number);
  assert.ok(dash > 0 && gap > 0 && to - from > dash + gap, sample);
  // the dashed arrow alone does not make the legend speak of boxes that are not there
  assert.ok(!async.svg.includes('>Messaging</text>'));
  const queue = sketchLegendOf('a = service "A"\nq = queue "Q"\na --> q');
  assert.ok(queue.svg.includes('>Messaging</text>') && queue.svg.includes('>Asynchronous</text>'));
});

test('the Sketch legend does not go out of the image', () => {
  const all =
    'a = gateway "A"\nb = web "B"\nc = mobile "C"\nd = service "D"\ne = worker "E"\nf = function "F"\n' +
    'g = database "G"\nh = cache "H"\ni = files "I"\nj = queue "J"\nk = streaming "K"\nl = component "L"\n' +
    'm = external "M"\nn = integration "N"\no = ai "O"\na --> d';
  // a narrow drawing with every role: the legend takes more rows
  const narrow =
    'direction vertical\na = gateway "A"\nb = service "B"\nc = database "C"\nd = queue "D"\n' +
    'e = component "E"\nf = external "F"\ng = ai "G"\na -> b\nb -> c\nc -> d\nd -> e\ne -> f\nf --> g';
  for (const text of [all, narrow, 'a = queue "A"', 'a = queue "A"\nb = streaming "B"\nc = pubsub "C"\na --> b']) {
    const svg = Arc23.renderSvg(Arc23.parse(text), ''),
      [x, y, w, h] = svg.match(/viewBox="([^"]+)"/)[1].split(' ').map(Number);
    for (const [, tx, ty, name] of svg.matchAll(/<text x="([\d.-]+)" y="([\d.-]+)" font-size="15" fill="[^"]+">([^<]+)</g)) {
      assert.ok(+tx + name.length * 8.6 <= x + w, name);
      assert.ok(+ty <= y + h, name);
    }
    // every point of the icons, too
    for (const [group] of svg.matchAll(/<g class="legend-icon".*?<\/g>/g))
      for (const [, px] of group.matchAll(/(?:[ML]|cx="| x=")(-?[\d.]+)/g)) assert.ok(+px >= x && +px <= x + w, group);
  }
});

test('in the Sketch frame of an empty level, the technology is apart from a description of two lines', () => {
  const steps = description => {
    const model = Arc23.parse(`x = system "X" "${description}" "Java"`),
      y = [...Arc23.renderSvg(model, 'x').matchAll(/<tspan x="[\d.-]+" y="([\d.-]+)"/g)].map(m => +m[1]);
    return y.slice(1).map((v, i) => Math.round(v - y[i]));
  };
  assert.deepEqual(steps('Sells to people all over the country'), [17, 25]);
  assert.deepEqual(steps('Sells'), [17]);
});
