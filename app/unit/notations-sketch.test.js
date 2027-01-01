const test = require('node:test'),
  assert = require('node:assert'),
  fs = require('node:fs'),
  path = require('node:path'),
  { Arc23, EXAMPLE, newFolder, cli, NO_EXAMPLES } = require('./helpers.js');

test('in Sketch, people have a role of their own, and authentication is in Support', () => {
  const { items } = sketchLegendOf('a = person "A"\nb = web "B"\nc = auth "C"\nd = identity "D"\ne = armor "E"');
  assert.deepEqual(
    items.map(i => [i.name, i.icons]),
    [
      ['People', ['person']],
      ['Entry', ['gateway']],
      ['Support', [null]],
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

// a box inside a container: the one that, open, shows itself and not a frame
const component = text => `s = system "S" {\n  c = service "C" {\n    ${text}\n  }\n}`;

test('in Sketch, the frame is dashed and neutral at every level, also an empty one, and a component has only its box', { skip: NO_EXAMPLES }, () => {
  const M = Arc23.parse(fs.readFileSync(EXAMPLE, 'utf8') + '\nempty = system "Empty"\nbase = database "Base"\n' + component('x = service "X"\n    y = database "Y"')),
    levels = [...Arc23.levelsOf(M).filter(Boolean), 'empty', 'base'];
  assert.ok(levels.length > 1);
  const [left, , right] = Arc23.styleOf('sketch').frame.margins;
  assert.deepEqual([left, right], [36, 36]);
  for (const theme of ['light', 'dark']) {
    for (const level of levels) {
      const [frame] = Arc23.renderSvg(M, level, 'auto', 'sketch', theme).match(/<rect [^>]*rx="34"[^>]*>/);
      assert.match(frame, new RegExp(`stroke="#777777" stroke-width="1.8" stroke-dasharray="12 7"/>$`), `${level} in ${theme}`);
    }
    for (const level of ['s.c.x', 's.c.y']) {
      const svg = Arc23.renderSvg(M, level, 'auto', 'sketch', theme),
        color = Arc23.KIND_COLORS[M.nodes.get(level).kind][theme === 'dark' ? 0 : 2];
      assert.doesNotMatch(svg, /rx="34"|stroke-dasharray="12 7"/, `${level} in ${theme}`);
      assert.match(svg, new RegExp(`<rect class="hit"[^>]*rx="26"[^>]*stroke="${color}" stroke-width="2.2"/>`), `${level} in ${theme}`);
    }
  }
});

test('the Sketch title is centered, with no background in the frame', { skip: NO_EXAMPLES }, () => {
  const x = Arc23.renderSvg(Arc23.parse(fs.readFileSync(EXAMPLE, 'utf8')), 'ecommerce', 'horizontal', 'sketch');
  assert.match(x, /rx="34" fill="none"/);
  assert.match(x, /text-anchor="middle" font-size="22"[^>]*fill="#1b1b1f"[^>]*>E-commerce Platform</);
});

test('light theme of Sketch, the default: only the colors change, and every text is readable', { skip: NO_EXAMPLES }, () => {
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

test('the Sketch legend chooses one icon per role in either model order, even when that kind is absent', () => {
  const data = ['a = database "A"', 'b = cache "B"', 'c = files "C"', 'd = bigquery "D"'];
  const icons = lines => sketchLegendOf(lines.join('\n')).items.find(i => i.name === 'Data').icons;
  assert.deepEqual(icons(data.slice(0, 1)), ['database']);
  assert.deepEqual(icons(data), ['database']);
  assert.deepEqual(icons([...data].reverse()), ['database']);
  assert.deepEqual(icons(data.slice(1)), ['database']);
  const entry = sketchLegendOf('a = gateway "A"\nb = apigee "B"').items.find(i => i.name === 'Entry');
  assert.deepEqual(entry.icons, ['gateway']);
  const { svg } = sketchLegendOf(data.join('\n'));
  assert.deepEqual([...svg.matchAll(/class="legend-icon" data-kind="([^"]+)"/g)].map(m => m[1]), ['database']);
});

test('every kind has the generic icon of its role in the Sketch legend, even alone', () => {
  const byRole = {
    people: 'person', system: 'system', entry: 'gateway', compute: 'service', data: 'database',
    messaging: 'queue', component: 'component', external: 'external', support: null,
  };
  for (const [kind, role] of Object.entries(Arc23.KIND_ROLES)) {
    const { items, svg } = sketchLegendOf(`a = ${kind} "A"`);
    assert.equal(items.length, 1, kind);
    assert.deepEqual(items[0].icons, [byRole[role]], kind);
    assert.ok(svg.includes(`class="legend-icon" data-kind="${byRole[role] ?? 'lifebuoy'}"`), kind);
  }
});

test('the Sketch roles keep their order and mixed Support has a legend-only lifebuoy', () => {
  const roles = ['person', 'system', 'gateway', 'service', 'database', 'queue', 'component', 'external', 'ai'];
  const { items, svg } = sketchLegendOf(roles.map((kind, i) => `n${i} = ${kind} "N${i}"`).join('\n'));
  assert.deepEqual(items.map(i => i.icons[0]), [...roles.slice(0, -1), null]);
  assert.equal((svg.match(/class="legend-icon"/g) || []).length, roles.length);
  const support = Object.keys(Arc23.KIND_ROLES).filter(k => Arc23.KIND_ROLES[k] === 'support');
  const pair = support.flatMap(a => support.map(b => [a, b])).find(([a, b]) => Arc23.ICONS[a] !== Arc23.ICONS[b]);
  assert.ok(pair);
  const mixed = sketchLegendOf(`a = ${pair[0]} "A"\nb = ${pair[1]} "B"`);
  assert.deepEqual(mixed.items.find(i => i.name === 'Support').icons, [null]);
  assert.match(mixed.svg, /data-kind="lifebuoy"/);
  assert.equal(Arc23.ICONS.lifebuoy, undefined);
});

test('an integration uses the Component legend icon and keeps its own plug on the box', () => {
  const alone = sketchLegendOf('a = integration "Tools"');
  assert.deepEqual(
    alone.items.map(i => [i.name, i.icons]),
    [['Component', ['component']]],
  );
  const both = sketchLegendOf('a = integration "Tools"\nb = component "Parser"\nc = external "Bank"');
  assert.deepEqual(both.items.map(i => i.name).sort(), ['Component', 'External']);
  for (const tone of [0, 1, 2]) assert.equal(Arc23.KIND_COLORS.integration[tone], Arc23.KIND_COLORS.component[tone]);
  assert.notDeepEqual(Arc23.ICONS.integration, Arc23.ICONS.component);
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
      'c4-classic': ['fc6dbe8e7212a45f7b0bcbc60b203248f23f9a11518853244ba9c8cbdc405e29', 'a6f52ab3d6bc836085211c51824b019b2512ada495d1451186cd0df19040efe5'],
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

test('in an open component of Sketch, the lines under the title are the ones of the box from outside', () => {
  const under = (description, level) => {
    const model = Arc23.parse(component(`x = service "X" "${description}" "Java"`));
    return [...Arc23.renderSvg(model, level).matchAll(/<tspan x="[\d.-]+" y="([\d.-]+)">([^<]*)</g)].map(m => [+m[1], m[2]]);
  };
  for (const [description, lines] of [
    ['Sells to people all over the country', ['Java', 'Sells to people all over', 'the country']],
    ['Sells', ['Java', 'Sells']],
  ]) {
    const inside = under(description, 's.c.x');
    assert.deepEqual(inside.map(l => l[1]), lines);
    assert.equal(Math.round(inside[1][0] - inside[0][0]), 17);
    assert.deepEqual(inside, under(description, 's.c'));
  }
});

// the texts of the box a in an image of Sketch: the lines of its title, their size, their baselines from the top of the
// box, and the texts under it with theirs
const boxTexts = text => {
  const svg = Arc23.renderSvg(Arc23.parse(text), ''),
    box = svg.match(/<g class="n[^"]*" data-id="a"[\s\S]*?<\/g>[\s\S]*?<\/g>/)[0],
    top = +box.match(/class="hit" x="[\d.-]+" y="([\d.-]+)"/)[1],
    plain = s => s.replace(/&#(\d+);/g, (_, n) => String.fromCharCode(n)),
    [, y, size, inside] = box.match(/<text x="[\d.-]+" y="([\d.-]+)" text-anchor="middle" font-size="([\d.]+)" font-weight="500"[^>]*>(.*?)<\/text>/),
    spans = [...inside.matchAll(/<tspan[^>]*?(?: dy="(\d+)")?>([^<]*)</g)],
    under = [...box.matchAll(/<tspan x="[\d.-]+" y="([\d.-]+)">([^<]*)</g)];
  let base = y - top;
  return {
    title: spans.length ? spans.map(s => plain(s[2])) : [plain(inside)],
    size: +size,
    bases: spans.length ? spans.map(([, dy = 0]) => (base += +dy)) : [base],
    lines: under.map(m => plain(m[2])),
    under: under.map(m => m[1] - top),
  };
};
const LONG = 'International Payment Processing Platform for the Stores of South America';

test('in Sketch, a long title of a box breaks between words into up to three lines, always at the normal size', () => {
  const cases = {
    Payments: ['Payments'],
    'Payment Gateway': ['Payment Gateway'],
    'Core Banking System': ['Core Banking', 'System'],
    'Amazon Web Services Simple Email Service': ['Amazon Web', 'Services Simple', 'Email Service'],
    [LONG]: ['International', 'Payment', 'Processing…'],
    'Orders → Stock | Payments': ['Orders → Stock |', 'Payments'],
    'Tom & Jerry <Cartoon> Platform': ['Tom & Jerry', '<Cartoon> Platform'],
  };
  for (const [title, lines] of Object.entries(cases)) {
    const found = boxTexts(`a = service "${title}" "What it does"`);
    assert.deepEqual(found.title, lines);
    assert.equal(found.size, 21, title);
  }
  // one line stays where it always was
  const { bases, under } = boxTexts('a = service "Payment Gateway" "Takes the payments of all the stores"');
  assert.deepEqual([bases, under], [[84], [107, 124]]);
});

test('in Sketch, a long word that fits alone in a line is whole, and so is a title that fits in three lines', () => {
  const words =
    'Compartilhamento Interoperabilidade OrderManagement PaymentProcessor payments-gateway customer-accounts NOTIFICATIONS Kundenverwaltung документооборот';
  for (const word of words.split(' ')) {
    assert.deepEqual(boxTexts(`a = service "${word}"`).title, [word]);
    assert.deepEqual(boxTexts(`a = service "Gestão ${word}"`).title, ['Gestão', word]);
  }
  assert.deepEqual(boxTexts('a = service "Gestão Management Cadastro Platform"').title, ['Gestão', 'Management', 'Cadastro Platform']);
});

// the width of each character of the font of Sketch, read from its file (WOFF 1): the table cmap gives the drawing of a
// character, and hmtx the width of a drawing
const widthsInFont = () => {
  const file = Buffer.from(Arc23.FONT_CSS.match(/base64,([^)]+)/)[1], 'base64'),
    tables = {},
    widths = new Map();
  for (let i = 0; i < file.readUInt16BE(12); i++) {
    const at = 44 + i * 20,
      [start, packed, size] = [4, 8, 12].map(d => file.readUInt32BE(at + d)),
      data = file.subarray(start, start + packed);
    tables[file.toString('latin1', at, at + 4)] = packed < size ? require('node:zlib').inflateSync(data) : data;
  }
  const { cmap, hmtx, hhea, head } = tables,
    last = hhea.readUInt16BE(34) - 1;
  assert.equal(head.readUInt16BE(18), 2048, 'the units of the em');
  for (const name of ['kern', 'GPOS']) assert.ok(!tables[name], 'no kerning');
  for (let i = 0; i < cmap.readUInt16BE(2); i++) {
    const at = cmap.readUInt32BE(8 + i * 8);
    // the format of the characters up to \uffff
    if (cmap.readUInt16BE(at) !== 4) continue;
    const bytes = cmap.readUInt16BE(at + 6),
      [ends, starts, deltas, offsets] = [14, 16 + bytes, 16 + 2 * bytes, 16 + 3 * bytes].map(d => at + d);
    for (let k = 0; k < bytes; k += 2)
      for (let c = cmap.readUInt16BE(starts + k); c <= cmap.readUInt16BE(ends + k) && c < 0xffff; c++) {
        const offset = cmap.readUInt16BE(offsets + k),
          found = offset ? cmap.readUInt16BE(offsets + k + offset + 2 * (c - cmap.readUInt16BE(starts + k))) : c,
          drawing = found && (found + cmap.readInt16BE(deltas + k)) & 0xffff;
        if (drawing) widths.set(String.fromCharCode(c), hmtx.readUInt16BE(4 * Math.min(drawing, last)));
      }
  }
  return widths;
};

test('the widths that Sketch counts are the ones of its font', () => {
  const widths = widthsInFont(),
    { titleWidth } = Arc23;
  assert.ok(widths.size > 300);
  // to make FONT_WIDTHS again: the width and the characters that are not in it, or are there with another one
  const wrong = {};
  for (const [c, width] of widths) if (Math.abs(titleWidth(c) - (width / 2048) * 21) > 1e-9) (wrong[width] ??= []).push(c);
  assert.deepEqual(wrong, {});
});

test('in Sketch, only a word that does not fit alone is broken, and only a title that does not fit ends in an ellipsis', () => {
  const next = (s => () => (s = (s * 48271) % 2147483647) / 2147483647)(65),
    pick = letters => letters[Math.floor(next() * letters.length)],
    ALPHABETS = ['abcdefghijklmnopqrstuvwxyz', 'ABCDEFGHIJKLMNOPQRSTUVWXYZ', 'WM', 'áãâçéêíóõôúàüñ', 'ÁÃÂÇÉÊÍÓÕÔÚ'].map(a => [...a]);
  let cut = 0,
    whole = 0;
  for (let i = 0; i < 400; i++) {
    const letters = ALPHABETS[i % ALPHABETS.length],
      words = Array.from({ length: i % 7 ? 1 + Math.floor(next() * 6) : 1 }, () =>
        Array.from({ length: 1 + Math.floor(next() * (i % 7 ? 10 : 40)) }, () => pick(letters)).join(''),
      ),
      title = words.join(' '),
      kids = i % 3 ? '' : ' {\n b = service "B"\n}',
      { title: lines, size, bases, lines: texts, under } = boxTexts(`a = system "${title}" "${LONG}" "Java"${kids}`),
      isCut = lines.at(-1).endsWith('…'),
      shown = lines.join('').replace('…', '').replace(/\s/g, ''),
      all = title.replace(/\s/g, '');
    assert.equal(size, 21, title);
    assert.ok(lines.length <= 3, title);
    assert.ok(isCut ? lines.length === 3 && shown.length < all.length && all.startsWith(shown) : shown === all, title);
    // a word of up to seven letters, even of the widest, is whole in a line
    if (!isCut) for (const w of words) if (w.length < 8) assert.ok(lines.some(l => l.split(' ').includes(w)), `${w} in ${lines}`);
    // from under the icon to over the line that says what is inside, or to the border, with every line apart. Three lines,
    // the technology and that line only fit together under a smaller icon
    if (kids && lines.length === 3) assert.deepEqual([bases[0], under[0]], [55, 124], title);
    else assert.ok(bases[0] >= 77, title);
    assert.ok([...under, ...bases].every(y => y <= (kids ? 124 : 146)), title);
    bases.slice(1).forEach((y, j) => assert.equal(y - bases[j], 24));
    assert.ok(under[0] - bases.at(-1) >= 21, title);
    // the technology always, and the description in what is left, with an ellipsis
    assert.equal(texts[0], 'Java', title);
    if (texts.length > 1) assert.equal(texts.at(-1).endsWith('…'), !!kids || lines.length > 1, texts.at(-1));
    assert.equal(texts.length, [kids ? 2 : 3, kids ? 1 : 2, 1][lines.length - 1], title);
    assert.equal(Arc23.STYLE_LIST.find(s => s.id === 'sketch').box.cutsTitle(title), isCut, title);
    isCut ? cut++ : whole++;
  }
  assert.ok(cut > 50 && whole > 50, `${cut} cut and ${whole} whole`);
});

test('in Sketch, the technology is right under a title of any size, and the description takes the lines that are left', () => {
  const lines = (title, rest) => boxTexts(`a = system "${title}" ${rest}`).lines,
    two = 'Core Banking System',
    inside = '{\n b = service "B"\n}';
  assert.deepEqual(lines(two, '"Keeps it" "Java"'), ['Java', 'Keeps it']);
  assert.deepEqual(lines(two, '"Takes the orders of every store"'), ['Takes the orders of every', 'store']);
  assert.deepEqual(lines(two, `"Takes the orders of every store" "Java" ${inside}`), ['Java']);
  assert.deepEqual(lines(two, '"Takes the orders of every store" "Java"'), ['Java', 'Takes the orders of every…']);
  assert.deepEqual(lines('Bank', '"Takes the orders of every store" "Java"'), ['Java', 'Takes the orders of every', 'store']);
  assert.deepEqual(lines('Bank', `"Takes the orders of every store" "Java" ${inside}`), ['Java', 'Takes the orders of every…']);
  assert.deepEqual(lines(LONG, '"Keeps it" "Java"'), ['Java']);
  assert.deepEqual(lines(LONG, '"" "Java"'), ['Java']);
  assert.deepEqual(lines(LONG, `"Keeps it" "Java" ${inside}`), ['Java']);
  // an empty text leaves no line for it
  assert.deepEqual(boxTexts('a = service "Bank" "Keeps it" ""').under, [107]);
  assert.deepEqual(boxTexts('a = service "Bank" "" "Java"').under, [107]);
  assert.deepEqual(boxTexts('a = service "Bank"').lines, []);
});

test('in Sketch, a technology that does not fit in its line ends in an ellipsis, inside the box', () => {
  const { cutsTech } = Arc23.STYLE_LIST.find(s => s.id === 'sketch').box,
    long = 'Java, Spring Boot, Kafka and PostgreSQL';
  for (const title of ['Bank', 'Core Banking System', LONG])
    for (const inside of ['', ' {\n b = service "B"\n}'])
      assert.equal(boxTexts(`a = system "${title}" "Keeps it" "${long}"${inside}`).lines[0], 'Java, Spring Boot, Kafka…');
  for (const tech of [long, 'W'.repeat(40), 'spring-boot-starter-data-jpa-and-more']) {
    const [line] = boxTexts(`a = service "Bank" "" "${tech}"`).lines;
    assert.ok(line.endsWith('…') && tech.startsWith(line.slice(0, -1)), line);
    // the letters under the title are of 14, and titleWidth counts the ones of 21
    assert.ok((Arc23.titleWidth(line) * 14) / 21 <= 188, line);
    assert.equal(cutsTech(tech), true);
  }
  for (const tech of ['', 'Java', 'Java, Spring Boot']) assert.equal(cutsTech(tech), false);
});

test('in Sketch, the technology shows with every cloud, in both themes and in an open component', () => {
  for (const kind of ['service', 'lambda', 'azurefunctions', 'cloudrun'])
    for (const theme of ['light', 'dark'])
      for (const level of ['s.c', 's.c.a']) {
        const model = Arc23.parse(component(`a = ${kind} "${LONG}" "Takes the orders of every store" "Go"`)),
          svg = Arc23.renderSvg(model, level, 'auto', 'sketch', theme),
          [, line] = svg.match(/font-size="14"[^>]*><tspan[^>]*>([^<]*)</);
        assert.equal(line, model.nodes.get('s.c.a').tech, `${kind} ${theme} ${level}`);
      }
});

test('in Sketch, the technology has the color of the border, and the description stays gray', () => {
  const GRAY = { light: '#5d5d68', dark: '#a3a3a8' },
    // the first kind of each role is generic: the product of a cloud would be a technology
    kindOf = new Map(Object.entries(Arc23.KIND_ROLES).reverse().map(([kind, role]) => [role, kind]));
  assert.equal(kindOf.size, Object.keys(Arc23.ROLE_COLORS).length);
  for (const theme of ['light', 'dark'])
    for (const kind of kindOf.values())
      // people and external systems are never inside another
      for (const level of ['component', kindOf.get('people'), kindOf.get('external')].includes(kind) ? [''] : ['', 's.c.a']) {
        const drawn = (about, tech) => {
            const svg = Arc23.renderSvg(Arc23.parse((level ? component : String)(`a = ${kind} "Bank" "${about}" "${tech}"`)), level, 'auto', 'sketch', theme);
            return {
              border: svg.match(/class="hit"[^>]* stroke="(#\w+)"/)[1],
              texts: [...svg.matchAll(/font-size="14" fill="([^"]*)">(.*?)<\/text>/g)]
                .map(([, fill, inside]) => [fill, [...inside.matchAll(/>([^<]+)</g)].map(m => m[1])]),
            };
          },
          both = drawn('Takes the orders of every store', 'Go'),
          where = `${kind} ${theme} ${level}`;
        assert.deepEqual(both.texts, [[both.border, ['Go']], [GRAY[theme], ['Takes the orders of every', 'store']]], where);
        // with no description, no empty text is left under it
        assert.deepEqual(drawn('', 'Go').texts, [[both.border, ['Go']]], where);
        // with no technology, the first line is the description
        assert.deepEqual(drawn('Keeps it', '').texts, [[GRAY[theme], ['Keeps it']]], where);
      }
});

test('in Sketch, an open component shows its long title in the same lines, inside its box', () => {
  for (const [title, count] of [['Core Banking System', 2], [LONG, 3]]) {
    const svg = Arc23.renderSvg(Arc23.parse(component(`x = service "${title}" "${LONG}" "Java, Spring Boot and many other things of the platform"`)), 's.c.x'),
      [, y, h] = svg.match(/<rect class="hit" x="[\d.-]+" y="([\d.-]+)" width="[\d.]+" height="([\d.]+)" rx="26"/).map(Number),
      [, first, inside] = svg.match(/<text x="[\d.-]+" y="([\d.-]+)" text-anchor="middle" font-size="21"[^>]*>(.*?)<\/text>/),
      under = [...svg.matchAll(/<tspan x="[\d.-]+" y="([\d.-]+)">([^<]*)</g)];
    assert.equal(inside.match(/<tspan/g).length, count);
    assert.ok(+first - 64 >= y, 'the icon is in the box');
    assert.ok(+under.at(-1)[1] + 4 < y + h, 'the last line is in the box');
    assert.ok(under.at(-1)[2].endsWith('…'));
  }
});
