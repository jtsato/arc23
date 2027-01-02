// The copy of C4 Classic to draw.io against the C4 library of draw.io: c4.drawio, beside this folder, is the library as
// draw.io 33.0.9 saves it. When the library changes, a new c4.drawio shows here what is different.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { test, expect, model, newFolder, MODELS, EXAMPLES, TOOL } from '../../helpers.js';

const LIBRARY = fs.readFileSync(new URL('../../c4.drawio', import.meta.url), 'utf8'),
  example = name => fs.readFileSync(path.join(EXAMPLES, name + '.arc'), 'utf8');

const HUNDRED = 'Keeps the record of every request of the customers and tells the other teams when one of them is late',
  KINDS = ['service', 'web', 'mobile', 'database', 'queue', 'files', 's3', 'worker', 'lambda'],
  LONG_NAME = 'Sistema de Gestão de Operações Bancárias Internacionais e de Câmbio',
  // every shape, with long texts, a word that does not break, arrows of two sentences, of only a technology and to the frame
  SHAPES = `title "Every shape with long texts"
p = person "Regional Operations Supervisor of the North" "${HUNDRED}"
s = system "All of them, in a system with a name that goes on for longer than the others do" "${HUNDRED}" {
${KINDS.map((k, i) => `  k${i} = ${k} "${['Name', 'CustomerAuthenticationController', LONG_NAME][i % 3]}" "${HUNDRED}" "Java 21, Quarkus"`).join('\n')}
${KINDS.map((k, i) => `  n${i} = ${k} "${['CustomerAuthenticationController', LONG_NAME, 'Name'][i % 3]}" "${HUNDRED}"`).join('\n')}
  k0 -> k3 "Reads" "SQL"
  k0 -> k3 "Writes" "HTTP"
  k0 -> k6 "Saves in"
  k1 -> k0 "" "HTTPS"
  k0 --> k4 "Publishes in"
}
e = external "${LONG_NAME}" "${HUNDRED}"
p -> s.k1 "Uses"
e -> s "Watches the whole of the" "SNMP"
`,
  // loose boxes, and levels with nothing inside
  LOOSE = 'a = service "A" "" "Go"\nb = database "B"\nc = component "C"\ns = system "S" {\n  q = queue "Q"\n}\na -> b "Reads"\nb -> c\nc -> s "Calls"\n',
  // titles of more than two lines in every shape
  TITLES = ['person', 'service', 'database', 'queue', 'storage', 'mobile', 'web', 'files', 'component', 'system']
    .flatMap(kind =>
      ['Personal Banking Customer', 'Amazon Web Services Simple Email Service', LONG_NAME].flatMap((title, i) =>
        ['', 'Keeps the record of every request'].map((text, j) => `${kind}${i}${j} = ${kind} "${title}" "${text}"\n`),
      ),
    )
    .join('');
// the name of a boundary in lines: beside an arrow, and with a word wider than the boundary
const inLines = name =>
  `s = system "${name}" {\n direction vertical\n a = web "Shop"\n b = service "Orders"\n a -> b "Sends"\n}\nu = person "Customer"\ne = external "Payments"\nu -> s.a "Buys"\ns.b -> e "Charges"\n`;
const TEXTS = Object.fromEntries([
  ...['ecommerce', 'digital-bank', 'internet-banking', 'always-on-agent'].map(n => ['example ' + n, example(n)]),
  ...MODELS.map(n => [n, model(n)]),
  ['shapes', SHAPES],
  ['loose', LOOSE],
  ['long titles', TITLES],
  ['long name beside an arrow', inLines('Order management and fulfilment platform for every store and warehouse of the company in South America')],
  ['very long word', inLines('Pneumonoultramicroscopicsilicovolcanoconiosisresearchplatform')],
]);

// What the copy may have different from the library, each for a reason written in exports/drawio/c4-classic.js
const EXCEPTIONS = {
  box: { spacingLeft: /^\d+$/, spacingRight: /^\d+$/ },
  boundary: { allowArrows: null, connectable: null, container: /^1$/, collapsible: /^0$/, spacingLeft: /^[\d.]+$/, spacingRight: /^[\d.]+$/, spacingBottom: /^\d+$/ },
  title: {},
  arrow: {
    edgeStyle: /^none$/,
    rounded: /^1$/,
    // the corners of a curved arrow that goes around a box
    arcSize: /^60$/,
    // only of a straight arrow
    curved: null,
    libavoidRouting: null,
    libavoidLanes: null,
    ...Object.fromEntries(['exitX', 'exitY', 'entryX', 'entryY'].map(k => [k, /^[\d.]+$/])),
    ...Object.fromEntries(['exitDx', 'exitDy', 'exitPerimeter', 'entryDx', 'entryDy', 'entryPerimeter'].map(k => [k, /^0$/])),
  },
  legend: {},
};
// the system of the library, by nameOf
const SYSTEM = 'box undefined undefined #1061B0';

// Runs in the page: every level of a model, copied. Each cell has its style, its label, its data and its place on the page
const PAGE = () => {
  window.cellsOf = xml => {
    const d = new DOMParser().parseFromString(xml, 'text/xml');
    if (d.querySelector('parsererror')) throw new Error('not XML');
    const list = [...d.querySelectorAll('mxCell')].map(c => {
      const o = c.parentNode.tagName === 'object' ? c.parentNode : null,
        g = c.querySelector('mxGeometry'),
        n = (e, k) => +(e?.getAttribute(k) || 0);
      return {
        id: (o ?? c).getAttribute('id'),
        parent: c.getAttribute('parent'),
        style: Object.fromEntries((c.getAttribute('style') || '').split(';').filter(Boolean).map(v => v.split(/=(.*)/).slice(0, 2))),
        label: o ? (o.getAttribute('label') ?? '') : c.getAttribute('value') || '',
        data: o && Object.fromEntries([...o.attributes].filter(a => a.name.startsWith('c4')).map(a => [a.name, a.value])),
        edge: c.hasAttribute('edge'),
        ends: [c.getAttribute('source'), c.getAttribute('target')],
        box: ['x', 'y', 'width', 'height'].map(k => n(g, k)),
        points: [...(g?.querySelectorAll('Array > mxPoint') || [])].map(p => [n(p, 'x'), n(p, 'y')]),
        offset: ['x', 'y'].map(k => n(g?.querySelector('mxPoint[as="offset"]'), k)),
      };
    });
    const byId = new Map(list.map(c => [c.id, c])),
      corner = id => {
        const c = byId.get(id);
        return c?.parent && !c.edge ? corner(c.parent).map((v, k) => v + c.box[k]) : [0, 0];
      };
    for (const c of list) if (!c.edge) c.at = [...corner(c.id), c.box[2], c.box[3]];
    return list;
  };
  window.copies = (text, { everyBox, direction = 'auto', curved = false }) => {
    const model = Arc23.parse(text);
    // the direction of the test, and not the one of the text
    if (direction !== 'auto') model.directions.clear();
    return (everyBox ? ['', ...model.nodes.keys()] : Arc23.levelsOf(model)).map(level => {
      const scene = Arc23.compose(model, level, 1200, 750, direction, 'c4-classic', undefined, undefined, curved);
      scene.content = scene.bounds;
      return { level, domains: model.domains.map(d => 'box-' + d.id), cells: window.cellsOf(Arc23.EXPORT_LIST.find(x => x.id === 'drawio').copy({ scene, model, level })) };
    });
  };
};
const open = async (editor, options) => {
  await editor.page.addInitScript(PAGE);
  await editor.open('a = web "A"', { style: 'c4-classic', ...options });
};
const copies = (editor, text, options = {}) => editor.page.evaluate(([t, o]) => window.copies(t, o), [text, options]);
// how the arrows of a diagram may be: straight or curved, in each direction
const WAYS = ['auto', 'horizontal', 'vertical'].flatMap(direction => [false, true].map(curved => ({ direction, curved })));

// what a cell of the copy or of the library is
const partOf = c =>
  c.edge
    ? 'arrow'
    : c.data?.c4Type?.endsWith('Boundary') && c.style.dashed
      ? 'boundary'
      : 'text' in c.style
        ? 'title'
        : /^(table|tableRow|partialRectangle)$/.test(c.style.shape)
          ? 'legend'
          : c.data
            ? 'box'
            : null;
// which object of the library it is: the look of a box, the type of a boundary, the kind of a title, the row of the legend
const nameOf = c => {
  const { shape, direction, fillColor } = c.style;
  return {
    box: () => `${shape} ${direction} ${fillColor}`,
    boundary: () => c.data.c4Type,
    // the library has no title of a landscape: it takes the one of a system context, with its own word
    title: () => c.data.c4Name.match(/^\[[^\]]+\]/)[0].replace('[System Landscape]', '[System Context]'),
    arrow: () => (c.data ? `${'c4Description' in c.data} ${'c4Technology' in c.data}` : 'true true'),
    legend: () => (shape === 'partialRectangle' ? c.label : shape),
  }[partOf(c)]();
};
// a label with the sizes of the library, and with no technology
const plain = label =>
  label
    .replace(/<div style="font-size: [\d.]+px">/g, '<div>')
    .replace(/(<font style="font-size: )[\d.]+(px"><b>)/, '$116$2')
    .replace(/(<font style="font-size: )[\d.]+(px">(<font color="[^"]+">)?%c4Desc)/, '$111$2')
    .replace(/:( |&nbsp;)%c4Technology%\]/, ']');

test('every object of the copy of C4 Classic to draw.io is the one of its library, but for the exceptions', async ({ editor }) => {
  await open(editor);
  const library = await editor.page.evaluate(xml => window.cellsOf(xml), LIBRARY),
    templates = new Map(library.filter(partOf).map(c => [partOf(c) + ' ' + nameOf(c), c])),
    used = new Set();
  expect(templates.size, 'the library: 15 boxes, 2 boundaries, 3 titles, 3 arrows and 8 parts of the legend').toBe(31);
  const all = [],
    // the two exceptions of a boundary whose name is in lines, which the models above must have
    ofLines = new Set();
  let seenDomain = false;
  for (const [name, text] of Object.entries(TEXTS))
    for (const curved of [false, true])
      for (const { level, domains, cells } of await copies(editor, text, { everyBox: true, curved })) all.push([`${name}, level ${level}`, cells, domains]);
  for (const [where, cells, domains] of all) {
    const wrong = [];
    for (const c of cells.slice(2)) {
      const part = partOf(c),
        key = `${part} ${part && nameOf(c)}`,
        // an arrow with only a technology is not in the library
        t = templates.get(key === 'arrow false true' ? 'arrow true true' : key);
      if (!t) {
        wrong.push(`${c.id}: ${key} is not in the library`);
        continue;
      }
      used.add(key);
      for (const k of new Set([...Object.keys(c.style), ...Object.keys(t.style)])) {
        if (c.style[k] === t.style[k]) continue;
        const allowed = EXCEPTIONS[part][k];
        if (allowed === undefined || (allowed === null ? k in c.style : !allowed.test(c.style[k])))
          wrong.push(`${c.id}: ${k}=${c.style[k]}, and ${t.style[k]} in the library`);
      }
      if (part === 'box' || part === 'legend')
        if (String(c.box.slice(2)) !== String(t.box.slice(2))) wrong.push(`${c.id}: size ${c.box.slice(2)}`);
      // Exception: only in a boundary, a word wider than it is broken
      const breaks = part === 'boundary' && c.label.includes('; overflow-wrap: anywhere'),
        label = breaks ? c.label.replace('; overflow-wrap: anywhere', '') : c.label;
      if (breaks) ofLines.add('overflow-wrap');
      if (part === 'boundary' && 'spacingRight' in c.style) ofLines.add('spacingRight');
      if (part !== 'arrow' && plain(label) !== plain(t.label)) wrong.push(`${c.id}: label ${c.label}`);
      if (part === 'arrow' && c.data && key !== 'arrow false true' && c.label !== t.label) wrong.push(`${c.id}: label ${c.label}`);
      // Exception: the library has no domain either. It is the system of the library, and only the name of the type is another
      const isDomain = key === SYSTEM && domains.includes(c.id);
      if (isDomain) seenDomain = true;
      if (part === 'box' && c.data.c4Type !== (isDomain ? 'Domain' : t.data.c4Type)) wrong.push(`${c.id}: type ${c.data.c4Type}`);
    }
    expect(wrong, where).toEqual([]);
  }
  expect(seenDomain, 'a domain in the models').toBe(true);
  expect([...ofLines].sort()).toEqual(['overflow-wrap', 'spacingRight']);
  // all of the library but what Arc23 has no type for: the external person and the desktop app
  expect([...templates.keys()].filter(k => !used.has(k))).toEqual([
    'box mxgraph.c4.person2 undefined #6C6477',
    'box mxgraph.c4.desktopAppContainer undefined #23A2D9',
  ]);
});

const LOOKS = {
  hexagon: ['service', 'fargate', 'eks', 'ec2', 'cloudrun', 'aks', 'cloudwatch', 'nimbusrun'],
  'mxgraph.c4.consoleAppContainer': ['worker', 'flink', 'dataflow', 'codebuild', 'eventscheduler', 'stepfunctions'],
  'mxgraph.c4.webBrowserContainer2': ['web'],
  'mxgraph.c4.mobileDeviceContainer': ['mobile'],
  cylinder3: ['database', 'nosql', 'warehouse', 'cache', 'rds', 'aurora', 'dynamodb', 'bigquery', 'azureredis', 'nimbusdb'],
  'cylinder3 south': ['queue', 'streaming', 'sqs', 'msk', 'pubsub', 'eventbridge', 'eventgrid'],
  folder: ['files', 'ecr'],
  'mxgraph.c4.blobStoreContainer': ['s3', 'blobstorage', 'storage'],
  rectangle: ['function', 'gateway', 'auth', 'ai', 'lambda', 'azurefunctions', 'apigateway', 'cognito', 'sagemaker', 'api', 'rules'],
};
// a cloud of a team, which the table of Change cloud does not know, and a line of the team in that table
const NIMBUS = `(Arc23 => {
  (Arc23.CLOUD_LIST ??= []).push({
    id: 'nimbus', name: 'Nimbus', fullName: 'Nimbus', manualName: 'Nimbus', place: 9, toolbar: ['nimbusrun'],
    kinds: {
      nimbusrun: { name: 'Nimbus Run', role: 'compute', icon: 'gear', shape: 'service', like: 'cloudrun' },
      nimbusdb: { name: 'Nimbus DB', role: 'data', icon: 'cylinder', shape: 'database', like: 'database' },
    },
  });
})(globalThis.Arc23);
`;
test('each type is copied with its shape of the library, a product with the one of what it corresponds to', async ({ editor }) => {
  const folder = newFolder();
  for (const f of ['editor.html', 'colors.js', 'src']) fs.cpSync(path.join(TOOL, f), path.join(folder, f), { recursive: true });
  fs.writeFileSync(path.join(folder, 'src/clouds/nimbus.js'), NIMBUS);
  fs.writeFileSync(path.join(folder, 'clouds.js'), "const CLOUDS = { concepts: { 'relational-database': { aws: 'aurora' }, containers: { gcp: null } } };\n");
  const page = path.join(folder, 'editor.html');
  fs.writeFileSync(page, fs.readFileSync(page, 'utf8').replace(/( *<script src="src\/clouds\/)azure(\.js"><\/script>\r?\n)/, '$&$1nimbus$2'));
  await open(editor, { url: pathToFileURL(page).href });
  const kinds = Object.values(LOOKS).flat(),
    [, { cells }] = await copies(editor, `s = system "S" {\n${kinds.map(k => `  b${k} = ${k} "B"\n`).join('')}}\n`),
    lookOf = c => [c.style.shape ?? 'rectangle', c.style.direction].filter(Boolean).join(' ');
  for (const [look, list] of Object.entries(LOOKS))
    for (const k of list) {
      const c = cells.find(c => c.id === 'box-s-b' + k);
      expect([lookOf(c), c.data.c4Type, c.style.fillColor], k).toEqual([look, 'Container', '#23A2D9']);
    }
  // the parts of a service are components, whatever they are
  const [, , { cells: parts }] = await copies(editor, 's = system "S" {\n  a = service "A" {\n    r = rules "R"\n    d = database "D"\n  }\n}\n');
  for (const id of ['box-s-a-r', 'box-s-a-d']) {
    const c = parts.find(c => c.id === id);
    expect([lookOf(c), c.data.c4Type, c.style.fillColor], id).toEqual(['rectangle', 'Component', '#63BEF2']);
  }
  expect(parts.find(c => c.id === 'box-s-a').data).toMatchObject({ c4Type: 'ContainerScopeBoundary', c4Application: 'Container' });
});

// The same as draw.io does: the text of a box in lines as wide as the room of its shape less a pixel on each side and its
// spacing, in the middle of that room. From the code of the shapes, version 33.0.9
const ROOMS = {
  'mxgraph.c4.person2': [0, 64.8, 200, 115.2],
  cylinder3: [0, 30, 240, 85.5],
  'cylinder3 south': [4.5, 0, 205.5, 120],
  'mxgraph.c4.mobileDeviceContainer': [24, 8, 192, 144],
  'mxgraph.c4.consoleAppContainer': [0, 22, 240, 98],
  'mxgraph.c4.blobStoreContainer': [24, 20, 192, 90],
  folder: [0, 14, 240, 116],
};
const problems = ([cells, ROOMS]) => {
  const found = [],
    boxes = cells.filter(c => c.id.startsWith('box-') && !c.style.container),
    frame = cells.find(c => c.style.container === '1' && c.id.startsWith('box-')),
    arrows = cells.filter(c => c.edge),
    byId = new Map(cells.map(c => [c.id, c])),
    lookOf = c => [c.style.shape ?? 'rectangle', c.style.direction].filter(Boolean).join(' '),
    rect = ([x, y, w, h]) => [x, y, x + w, y + h],
    meet = (a, b) => a[0] < b[2] - 1 && b[0] < a[2] - 1 && a[1] < b[3] - 1 && b[1] < a[3] - 1;
  // the left and the right end of a shape at a height, from the middle of it, or null above and below it
  const sidesAt = (c, y) => {
    const [, , w, h] = c.at,
      round = (r, from = 0) => {
        const d = Math.max(0, from + r - y, y - (h - r));
        return r - Math.sqrt(Math.max(0, r * r - d * d));
      };
    if (y < 0 || y > h) return null;
    const look = lookOf(c);
    if (look === 'hexagon') {
      // the tips are round, from 10 px before each one
      const d = (y - 85) / 8.62,
        t = (d + 1) / 2,
        side = Math.abs(d) < 1 ? 5.07 * ((1 - t) ** 2 + t ** 2) : (50 * Math.abs(y - 85)) / 85;
      return [side, w - side];
    }
    if (look === 'mxgraph.c4.blobStoreContainer') {
      const lean = Math.max(0, Math.min(1, (y - 10) / (h - 20))) * 24;
      return [lean, w - lean];
    }
    if (look === 'mxgraph.c4.person2') {
      if (y >= 64.8) return [round(40.5, 64.8), w - round(40.5, 64.8)];
      const half = Math.sqrt(Math.max(0, 40.5 ** 2 - (y - 40.5) ** 2));
      return [w / 2 - half, w / 2 + half];
    }
    if (look === 'cylinder3 south') {
      const side = 15 - 15 * Math.sqrt(Math.max(0, 1 - ((y - 60) / 60) ** 2));
      return [side, w - side];
    }
    const arc = { 'mxgraph.c4.webBrowserContainer2': 8, 'mxgraph.c4.mobileDeviceContainer': 12, folder: 0, cylinder3: 0 }[look] ?? (c.data.c4Type === 'Component' ? 7.2 : 12);
    return arc ? [round(arc), w - round(arc)] : [0, w];
  };
  // the top and the bottom of a shape at a distance from its left side
  const endsAt = (c, x) => {
    const ys = Array.from({ length: c.at[3] * 4 + 1 }, (_, i) => i / 4).filter(y => {
        const s = sidesAt(c, y);
        return s && x >= s[0] - 0.01 && x <= s[1] + 0.01;
      }),
      [, , w, h] = c.at,
      bow = (r, half) => r - r * Math.sqrt(Math.max(0, 1 - ((x - w / 2) / half) ** 2)),
      look = lookOf(c);
    if (look === 'cylinder3') return [bow(15, 120), h - bow(15, 120)];
    if (look === 'mxgraph.c4.blobStoreContainer') return [bow(10, 120), h - bow(10, 96)];
    if (look === 'folder') return [x > 80 ? 14 : 0, h];
    return [ys[0], ys.at(-1)];
  };

  // the rectangle of each line of a label, laid out as draw.io does
  const linesOf = (c, [x, y, w, h], width, css, middle) => {
    const div = document.createElement('div'),
      value = c.data ? c.label.replace(/%(\w+)%/g, (m, k) => c.data[k] ?? '') : c.label;
    div.style.cssText = `position:absolute;left:0;top:0;width:${width};line-height:1.2;font-family:Helvetica,Arial;${css}`;
    div.innerHTML = value.replace(/\n/g, '<br>');
    document.body.append(div);
    const rects = [],
      { height } = div.getBoundingClientRect(),
      full = div.getBoundingClientRect().width,
      walker = document.createTreeWalker(div, NodeFilter.SHOW_TEXT);
    for (let t = walker.nextNode(); t; t = walker.nextNode()) {
      if (!t.textContent.trim()) continue;
      const range = document.createRange();
      range.selectNodeContents(t);
      for (const r of range.getClientRects()) {
        const [dx, dy] = [x + (w - full) / 2, middle ? y + (h - height) / 2 : y];
        rects.push([r.left + dx, r.top + dy, r.right + dx, r.bottom + dy]);
      }
    }
    div.remove();
    return rects;
  };

  for (const c of boxes) {
    const room = ROOMS[lookOf(c)] ?? [0, 0, c.at[2], c.at[3]],
      space = +(c.style.spacingLeft ?? 0) + +(c.style.spacingRight ?? 0),
      [x, y] = c.at,
      top = lookOf(c) === 'mxgraph.c4.webBrowserContainer2' ? 22 : room[1];
    for (const r of linesOf(c, room, `${room[2] - 2 - space}px`, `text-align:center;font-size:${c.style.fontSize ?? 12}px`, true)) {
      // the letters are lower than their line
      const slack = (r[3] - r[1]) * 0.12;
      if (r[1] + slack < top || r[3] - slack > room[1] + room[3]) found.push(`${c.id}: text above or below its shape`);
      for (const v of [r[1] + slack, r[3] - slack]) {
        const s = sidesAt(c, v);
        if (!s || r[0] < s[0] + 3 || r[2] > s[1] - 3) found.push(`${c.id}: text at the border of its shape`);
      }
    }
    for (const q of boxes) if (q.id < c.id && meet(rect(c.at), rect(q.at))) found.push(`${c.id} over ${q.id}`);
    if (frame && c.parent === frame.id) {
      const [f, b] = [rect(frame.at), rect(c.at)];
      if (b[0] < f[0] || b[1] < f[1] || b[2] > f[2] || b[3] > f[3]) found.push(`${c.id} out of its boundary`);
    }
    if (x !== x || y !== y) found.push(`${c.id}: no place`);
  }

  const drawn = arrows.map(a => {
    const end = (side, u, v) => {
        const c = byId.get(a.ends[side]),
          // draw.io turns the points of the lying cylinder with it
          [p, q] = c.style.direction === 'south' ? [1 - v, u] : [u, v];
        return [c.at[0] + p * c.at[2], c.at[1] + q * c.at[3]];
      },
      line = [end(0, +a.style.exitX, +a.style.exitY), ...a.points, end(1, +a.style.entryX, +a.style.entryY)],
      steps = line.slice(1).map((q, i) => Math.hypot(q[0] - line[i][0], q[1] - line[i][1]));
    let left = ((a.box[0] + 1) / 2) * steps.reduce((s, v) => s + v, 0),
      k = 0;
    while (k < steps.length - 1 && left > steps[k]) left -= steps[k++];
    const middle = [0, 1].map(j => line[k][j] + ((line[k + 1][j] - line[k][j]) * left) / (steps[k] || 1) + a.offset[j]),
      rects = linesOf(a, [...middle, 0, 0], 'max-content', 'text-align:center;font-size:10px;white-space:nowrap', true),
      text = rects.length > 0 && [0, 1].map(j => Math.min(...rects.map(r => r[j]))).concat([2, 3].map(j => Math.max(...rects.map(r => r[j]))));
    // a curve bends towards each point and goes through the middle of every two of them. Then a point every 2 px
    const path = a.style.curved === '1' ? [line[0]] : line;
    if (path !== line)
      line.slice(1, -1).forEach((c, i) => {
        const p = path.at(-1),
          q = i === line.length - 3 ? line.at(-1) : [0, 1].map(j => (c[j] + line[i + 2][j]) / 2);
        for (let t = 0.05; t < 1.01; t += 0.05) path.push([0, 1].map(j => (1 - t) ** 2 * p[j] + 2 * (1 - t) * t * c[j] + t * t * q[j]));
      });
    if (path.length === 1) path.push(line.at(-1));
    const way = path.slice(1).flatMap((q, i) => {
      const [p, n] = [path[i], Math.ceil(Math.hypot(q[0] - path[i][0], q[1] - path[i][1]) / 2) || 1];
      return Array.from({ length: n + 1 }, (_, k) => [0, 1].map(j => p[j] + ((q[j] - p[j]) * k) / n));
    });
    return { a, line, way, text };
  });
  const isIn = ([x, y], [x0, y0, x1, y1]) => x > x0 && x < x1 && y > y0 && y < y1;
  // the two lines of the title of a boundary, at its corner or further to the right
  let titles = [];
  if (frame) {
    const lines = linesOf(frame, [0, 0, 0, 0], 'max-content', 'font-size:11px;white-space:nowrap'),
      dx = frame.at[0] + 10 + +(frame.style.spacingLeft ?? 0) - Math.min(...lines.map(r => r[0])),
      dy = frame.at[1] + frame.at[3] - 10 - +(frame.style.spacingBottom ?? 0) - Math.max(...lines.map(r => r[3]));
    titles = lines.map(r => [r[0] + dx, r[1] + dy, r[2] + dx, r[3] + dy]);
  }
  for (const { a, line, way, text } of drawn) {
    // the routers of draw.io find a way that this test does not see
    if (a.style.edgeStyle !== 'none') found.push(`${a.id}: left to a router of draw.io`);
    if (text && !way.some(p => isIn(p, [text[0] - 20, text[1] - 20, text[2] + 20, text[3] + 20]))) found.push(`the text of ${a.id} far from its line`);
    if (titles.some(r => way.some(p => isIn(p, r)))) found.push(`${a.id} over the title of the boundary`);
    // both ends touch the outline
    [0, 1].forEach(side => {
      const c = byId.get(a.ends[side]);
      if (c === frame) return;
      const [px, py] = side ? line.at(-1) : line[0],
        [x, y] = [px - c.at[0], py - c.at[1]],
        s = sidesAt(c, y),
        gaps = [...(s ? s.map(v => Math.abs(v - x)) : []), ...endsAt(c, x).map(v => Math.abs(v - y))].filter(Number.isFinite);
      if (!(Math.min(...gaps) < 1.5)) found.push(`${a.id}: ${Math.min(...gaps)} from the outline of ${c.id}`);
    });
    // no arrow is over a box, not even over its own
    for (const c of boxes) {
      const over = way.some(([px, py]) => {
        if (!isIn([px, py], rect(c.at))) return false;
        const s = sidesAt(c, py - c.at[1]),
          [top, bottom] = endsAt(c, px - c.at[0]);
        return s && px - c.at[0] > s[0] + 4 && px - c.at[0] < s[1] - 4 && py - c.at[1] > top + 4 && py - c.at[1] < bottom - 4;
      });
      if (over) found.push(`${a.id} over ${c.id}`);
      if (text && meet(text, rect(c.at))) found.push(`the text of ${a.id} over ${c.id}`);
    }
    for (const q of drawn) if (text && q.text && q.a.id < a.id && meet(text, q.text)) found.push(`the text of ${a.id} over the one of ${q.a.id}`);
  }

  // the title of the diagram fits in its object, beside the legend
  const title = byId.get('title');
  for (const r of linesOf(title, [0, 0, title.at[2], title.at[3]], `${title.at[2] - 2}px`, 'font-size:12px'))
    if (r[2] > title.at[2] || r[3] > title.at[3]) found.push('the title of the diagram out of its room');
  for (const q of [byId.get('legend'), ...boxes, frame]) if (q && meet(rect(title.at), rect(q.at))) found.push(`the title over ${q.id}`);
  return found;
};

for (const name of Object.keys(TEXTS))
  for (const arrows of ['straight', 'curved'])
    test(
      `in the copy of ${name} in C4 Classic to draw.io, with ${arrows} arrows, no text leaves its shape and no arrow is over a box`,
      { tag: name === 'shapes' ? '@browsers' : [] },
      async ({ editor }) => {
        await open(editor);
        for (const way of WAYS.filter(w => w.curved === (arrows === 'curved')))
          for (const { level, cells } of await copies(editor, TEXTS[name], way))
            expect.soft(await editor.page.evaluate(problems, [cells, ROOMS]), `${way.direction}, level ${level}`).toEqual([]);
      },
    );

test('in the copy of C4 Classic to draw.io, two arrows from one side of a hexagon do not cross beside it', async ({ editor }) => {
  await open(editor);
  const { cells } = (await copies(editor, TEXTS['digital-bank'])).find(l => l.level === 'bank'),
    leaves = to => cells.find(c => c.edge && String(c.ends) === `box-bank-accounts,box-bank-${to}`).style;
  // the first goes up and the second one down
  expect(+leaves('accountsDb').exitY).toBeLessThan(+leaves('statements').exitY);
});

test('parallel arrows look like the library and keep their own fields', async ({ editor }) => {
  await open(editor);
  const text = 'a = service "A"\nb = service "B"\na -> b "Reads" "SQL"\na -> b "Writes <now>" "HTTP"\n',
    [{ cells }] = await copies(editor, text),
    arrows = cells.filter(c => c.edge);
  expect(arrows.map(a => [a.data.c4Description, a.data.c4Technology])).toEqual([['Reads', 'SQL'], ['Writes &lt;now>', 'HTTP']]);
  for (const a of arrows) {
    expect([a.style.fontColor, a.style.fontSize, a.style.strokeColor, a.style.endArrow]).toEqual(['#404040', '10', '#828282', 'blockThin']);
    expect(a.label).toContain('%c4Description%');
    expect(a.label).toContain('%c4Technology%');
  }
});

// one arrow passes over the type, wider than the name, and the other over the height of a title that only goes to the right
for (const [arrows, text] of [
  ['straight', 's = system "A" {\n  a = service "A"\n  b = service "B"\n  a -> b\n}\ne = external "E"\nf = external "F"\ns.a -> e\nf -> s.a\ns.b -> f\n'],
  ['curved', 's = system "A" {\n  a = service "A"\n}\ne = external "E"\nf = external "F"\ns.a -> e\ns.a -> f\n'],
])
  test(`the title of a boundary of the copy leaves the way of ${arrows} arrows, name and type`, async ({ editor }) => {
    await open(editor);
    const { cells } = (await copies(editor, text, { direction: 'vertical', curved: arrows === 'curved' }))[1];
    expect(cells.find(c => c.id === 'box-s').style).toHaveProperty('spacingLeft');
    expect(await editor.page.evaluate(problems, [cells, ROOMS])).toEqual([]);
  });

test('arrows attach to a boundary of the copy, which takes its boxes along', async ({ editor }) => {
  await open(editor);
  const { cells } = (await copies(editor, TEXTS['whole-system'])).find(l => l.level === 'library'),
    frame = cells.find(c => c.id === 'box-library');
  expect(cells.filter(c => c.edge && c.ends.includes('box-library')).length).toBeGreaterThan(1);
  expect(frame.style).toMatchObject({ container: '1', collapsible: '0' });
  expect(frame.style).not.toHaveProperty('connectable');
  expect(frame.style).not.toHaveProperty('allowArrows');
  expect(cells.filter(c => c.parent === 'box-library').length).toBeGreaterThan(2);
});
