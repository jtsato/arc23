// Hundreds of drawings made at random, always the same ones, against what may never break. What to do when it fails is in CONTRIBUTING.md
const test = require('node:test'),
  assert = require('node:assert'),
  { Arc23, editorInNode } = require('./helpers.js');

// With more of them, two old defects not in these: in the seeds 951 and 961, an arrow goes over an element, in Sketch
const DRAWINGS = 300,
  { emWidth, BOX_WIDTH, BOX_HEIGHT } = Arc23;

// one of these for each drawing, in turns: the styles, straight and, where the style gives the choice, curved
const WAYS = ['horizontal', 'vertical'].flatMap(direction =>
  Arc23.STYLES.flatMap(style => (Arc23.styleOf(style).arrows.choice ? [false, true] : [false]).map(curved => ({ direction, style, curved }))),
);

const NAMES = [
    'Order Management System', 'Customer notifications and preferences center', 'Ledger', 'Fraud prevention and risk analysis platform', 'Catalog',
    'Payments', 'Identity and access management', 'Shipping', 'Warehouse stock control', 'Reports',
  ],
  SENTENCES = ['', '', 'Uses', 'Calls', 'Sends the orders to be paid', 'Reads and writes data in the', 'Publishes'],
  PROTOCOLS = ['', '', 'HTTPS', 'JSON/HTTPS', 'SQL'];

// The text of a drawing: people, staff, systems with up to three levels, external systems, a loose queue, positions,
// connections of every kind, also to a whole system or from one to its own part, and domains
function drawing(seed) {
  let state = seed * 7919 + 1;
  const random = n => (state = (state * 48271) % 2147483647) % n,
    pick = list => list[random(list.length)],
    lines = [],
    all = [];
  if (random(5)) lines.push(`title "${random(3) ? 'Company' : 'Architecture of every system of the company and of its partners'}"`);
  const box = (path, kind) => {
      const id = 'n' + all.length,
        depth = path.length,
        indent = '  '.repeat(depth),
        parts = kind === 'system' ? random(6) : kind === 'service' && depth === 1 && !random(3) ? 1 + random(4) : 0;
      all.push([...path, id].join('.'));
      lines.push(`${indent}${id} = ${kind} "${pick(NAMES)}"${random(3) ? '' : ' "What it does for who uses it"'}${parts ? ' {' : ''}`);
      if (parts) {
        group(Array.from({ length: parts }, () => (depth ? 'component' : pick(['service', 'service', 'web', 'database', 'queue', 'worker']))), [...path, id]);
        lines.push(indent + '}');
      }
      return id;
    },
    // the boxes of a block and, in some, where one of them goes. A box is only placed by one before it, so no two positions contradict each other
    group = (kinds, path) => {
      const ids = kinds.map(kind => box(path, kind));
      if (ids.length > 1 && !random(4)) {
        const i = 1 + random(ids.length - 1);
        lines.push(`${'  '.repeat(path.length)}${ids[i]} ${pick(['below', 'right-of', 'above', 'left-of'])} ${ids[random(i)]}`);
      }
      return ids;
    },
    kinds = [
      ...Array.from({ length: random(3) }, () => pick(['person', 'person', 'staff'])),
      ...Array(1 + random(5)).fill('system'),
      ...Array(random(3)).fill('external'),
      ...(random(4) ? [] : ['queue']),
    ],
    systems = group(kinds, []).filter((_, i) => kinds[i] === 'system');
  for (let left = Math.ceil(all.length * (0.7 + random(7) / 10)); left--; ) {
    const a = pick(all),
      b = pick(all);
    // few between a box and its own part
    if (a === b || ((a.startsWith(b + '.') || b.startsWith(a + '.')) && random(5))) continue;
    const sentence = pick(SENTENCES),
      protocol = pick(PROTOCOLS);
    lines.push(`${a} ${random(5) ? '->' : '-->'} ${b}${sentence || protocol ? ` "${sentence}"` : ''}${protocol && ` "${protocol}"`}`);
  }
  if (systems.length > 1 && random(2))
    for (const name of ['Everything about the customers', 'Money'].slice(random(2)))
      if (systems.length) lines.push(`domain "${name}": ${systems.splice(0, 1 + random(systems.length)).join(', ')}`);
  return lines.join('\n') + '\n';
}

// a touch of up to 3 px is not seen, as in the browser test of the random models
const TOUCH = 3,
  meet = (a, b, touch = 0) => a[0] + touch < b[2] && b[0] + touch < a[2] && a[1] + touch < b[3] && b[1] + touch < a[3],
  within = (a, b) => a[0] >= b[0] && a[1] >= b[1] && a[2] <= b[2] && a[3] <= b[3],
  smaller = ([x0, y0, x1, y1], by) => [x0 + by, y0 + by, x1 - by, y1 - by],
  cuts = (border, rect) => meet(rect, border, TOUCH) && !within(smaller(rect, TOUCH), border),
  rectOf = n => [n.x, n.y, n.x + BOX_WIDTH, n.y + BOX_HEIGHT],
  // whether a line of points passes inside a rectangle. It is not the one of the product, which would hide its own mistakes
  crosses = (pts, [x0, y0, x1, y1]) =>
    pts.slice(1).some(([x, y], i) => {
      const [fromX, fromY] = pts[i];
      let first = 0,
        last = 1;
      for (const [from, by, low, high] of [[fromX, x - fromX, x0, x1], [fromY, y - fromY, y0, y1]]) {
        if (!by) {
          if (from <= low || from >= high) return false;
          continue;
        }
        const [into, out] = [(low - from) / by, (high - from) / by].sort((a, b) => a - b);
        first = Math.max(first, into);
        last = Math.min(last, out);
      }
      return last - first > 1e-9;
    }),
  ROUND = 26,
  // whether an arrow is over an element. In Sketch the corners are round, and an arrow may pass beside one of them
  isOver = (pts, [x0, y0, x1, y1], style) =>
    crosses(pts, smaller([x0, y0, x1, y1], TOUCH)) &&
    (style.id !== 'sketch' ||
      pts.slice(1).some(([x, y], i) => {
        const [fromX, fromY] = pts[i],
          steps = Math.ceil(Math.hypot(x - fromX, y - fromY));
        return Array.from({ length: steps + 1 }, (_, k) => [fromX + ((x - fromX) * k) / (steps || 1), fromY + ((y - fromY) * k) / (steps || 1)]).some(([px, py]) => {
          const beyondX = Math.max(x0 + ROUND - px, px - x1 + ROUND),
            beyondY = Math.max(y0 + ROUND - py, py - y1 + ROUND);
          return beyondX < ROUND && beyondY < ROUND && Math.hypot(Math.max(beyondX, 0), Math.max(beyondY, 0)) < ROUND;
        });
      }));

// the letters of the text of each arrow that has one
function textsOf({ edges, labelBoxes, style }) {
  const { size, techSize, seen } = style.arrows.text,
    written = edges.filter(e => e.text.length);
  assert.equal(written.length, labelBoxes.length, 'a place for each text');
  return new Map(
    written.map((e, i) => {
      const [x, y, , h] = labelBoxes[i],
        w = (Math.max(...e.text.map((t, j) => emWidth(t) * (e.isTech[j] ? techSize : size))) / 2) * seen;
      return [e, [x - w, y - h + 4, x + w, y + h - 4]];
    }),
  );
}

// the letters of the title of the frame: the room kept for it may be wider, as for a long technology under it
function titleOf({ frame, titleBox, titleLines, style }, title) {
  if (!frame || !titleBox || !title) return null;
  const isC4 = style.id !== 'sketch',
    [x0, y0, x1, y1] = titleBox,
    w = Math.min(x1 - x0, Math.max(...(titleLines ?? [title]).map(emWidth)) * (isC4 ? 18 : 22)),
    left = isC4 ? x0 : (x0 + x1 - w) / 2;
  return [left, y0, left + w, y1];
}

// The connections that a level has to show: the ones with an end inside it or in the whole of it, but not the ones inside
// a single box of it, which are in the level of that box
function connectionsOf(model, level) {
  const inside = id => !level || id.startsWith(level + '.'),
    box = id => id.slice(level && level.length + 1).split('.')[0];
  return model.rels.filter(
    r => [r.a, r.b].some(id => inside(id) || id === level) && !(inside(r.a) && inside(r.b) && box(r.a) === box(r.b)),
  );
}

// Of those, the ones to the whole of the level that the drawing would only repeat, as decision 17 says: the same outer element
// has another one, in the same direction, with something inside
function repeatedIn(model, level) {
  if (!level) return [];
  const inside = id => id.startsWith(level + '.'),
    // the element of the drawing that stands for one outside: the first part of its name that is not of the open one
    around = id => {
      const own = level.split('.'),
        parts = id.split('.'),
        k = parts.findIndex((p, i) => p !== own[i]);
      return k < 0 ? null : parts.slice(0, k + 1).join('.');
    },
    has = is => model.rels.some(is);
  return model.rels.filter(r =>
    r.a === level && !inside(r.b) && around(r.b)
      ? has(q => inside(q.a) && !inside(q.b) && around(q.b) === around(r.b))
      : r.b === level && !inside(r.a) && around(r.a) && has(q => inside(q.b) && !inside(q.a) && around(q.a) === around(r.a)),
  );
}

const unspaced = text => text.replace(/\s/g, '');

// The connections between two elements around the open one, both on the level for another reason: two people or systems
// or, in a system, an element that is in no system and any other
function outerConnectionsOf(model, level, nodes) {
  if (!level) return [];
  const around = nodes.filter(n => n.ext),
    boxOf = id => around.find(n => id === n.id || id.startsWith(n.id + '.')),
    isSystem = n => ['person', 'staff', 'system', 'external'].includes(model.nodes.get(n.id).kind),
    isLoose = n => !level.includes('.') && !n.id.includes('.') && !isSystem(n);
  return model.rels.filter(r => {
    const a = boxOf(r.a),
      b = boxOf(r.b);
    return a && b && a !== b && (isLoose(a) || isLoose(b) || (isSystem(a) && isSystem(b)));
  });
}

// what is wrong in a level, each thing as [what it is, where]
function faultsOf(scene, model, level) {
  const { nodes, edges, frame, domains = [] } = scene,
    faults = [],
    wrong = (what, where = '') => faults.push([what, where]),
    texts = textsOf(scene),
    owner = Arc23.frameOwner(model, level)?.title,
    title = titleOf(scene, owner),
    nameOf = e => `${e.a} > ${e.b}`;
  nodes.forEach((n, i) => {
    const box = rectOf(n);
    for (const q of nodes.slice(0, i)) if (meet(box, rectOf(q))) wrong('element over element', `${n.id} and ${q.id}`);
    if (frame && n.ext && meet(box, frame)) wrong('stranger in the frame', n.id);
    if (frame && !n.ext && !within(box, frame)) wrong('element out of its frame', n.id);
    for (const d of domains) {
      if (!d.ids.includes(n.id) && meet(box, d.rect)) wrong('stranger in a domain', `${n.id} in ${d.name}`);
      if (d.ids.includes(n.id) && !within(box, d.rect)) wrong('element out of its domain', `${n.id} and ${d.name}`);
    }
    if (title && meet(box, title)) wrong('element over the title of the frame', n.id);
    for (const e of edges) if (![e.a, e.b].includes(n.id) && isOver(e.pts, box, scene.style)) wrong('arrow over an element', `${nameOf(e)} over ${n.id}`);
    for (const [e, text] of texts) if (meet(text, box, TOUCH)) wrong('text over an element', `${nameOf(e)} over ${n.id}`);
  });
  // the same room around it as in the tests of the frame
  if (title && !(title[0] >= frame[0] + 8 && title[2] <= frame[2] - 8 && title[1] >= frame[1] + 8 && title[3] <= frame[3] - 6)) wrong('title of the frame cut');
  if (!frame && (level || Arc23.isLandscape(model))) wrong('frame or its title left out');
  // the open level is its frame, also with nothing inside, and not one more element
  if (level && nodes.some(n => n.id === level)) wrong('open level drawn as an element');
  if (owner) {
    // with no titleAt, no style writes it
    if (!title || scene.titleAt == null) wrong('frame or its title left out');
    else if (unspaced((scene.titleLines ?? [owner]).join('')) !== unspaced(owner)) wrong('title of the frame cut', scene.titleLines.join(' | '));
  }
  for (const e of edges) {
    const shown = unspaced(e.text.join('')),
      [first, ...others] = e.rels;
    for (const part of [first.label, first.tech]) if (!shown.includes(unspaced(part))) wrong('words left out with no message', `${nameOf(e)}: ${part}`);
    // an arrow with no connection written between its two ends says how many more it joins
    if (others.length && !(first.a === e.a && first.b === e.b) && !new RegExp(`\\+${others.length}(?!\\d)`).test(shown))
      wrong('joined connections with no number', `${nameOf(e)}: +${others.length}`);
    if (title && crosses(e.pts, title)) wrong('arrow over the title of the frame', nameOf(e));
    for (const d of domains) if (crosses(e.pts, d.box)) wrong('arrow over the name of a domain', nameOf(e));
  }
  for (const [e, text] of texts) {
    if (title && meet(text, title, TOUCH)) wrong('text over the title of the frame', nameOf(e));
    if (frame && cuts(frame, text)) wrong('text cut by the frame', nameOf(e));
    for (const d of domains) if (cuts(d.rect, text)) wrong('text cut by a domain', nameOf(e));
  }
  // nothing is left out in silence: what the level does not show is in the number that the editor says
  const parent = id => id.split('.').slice(0, -1).join('.');
  for (const n of model.nodes.values())
    if (parent(n.id) === level && !nodes.some(q => q.id === n.id)) wrong('element left out with no message', n.id);
  const drawn = new Set(edges.flatMap(e => e.rels.map(r => r.line))),
    repeated = repeatedIn(model, level),
    missing = connectionsOf(model, level).filter(r => !drawn.has(r.line) && !repeated.includes(r));
  for (const r of repeated) if (drawn.has(r.line)) wrong('arrow to the whole level repeated', nameOf(r));
  if (missing.length !== scene.lost) wrong('connection left out with no message', `${missing.map(nameOf).join(', ')}, and the message says ${scene.lost}`);
  for (const r of outerConnectionsOf(model, level, nodes)) if (!drawn.has(r.line)) wrong('connection between outer elements left out', nameOf(r));
  const domainsOf = list => list.map(d => `${d.name}: ${[...d.ids].sort().join(', ')}`).sort().join('; ');
  if (domainsOf(domains) !== (level ? '' : domainsOf(model.domains))) wrong('domain left out', domainsOf(model.domains));
  return faults;
}

const NEVER = [
  'arrow over an element', 'element over element', 'element out of its frame', 'stranger in the frame', 'element out of its domain',
  'stranger in a domain', 'element over the title of the frame', 'title of the frame cut', 'element left out with no message',
  'connection left out with no message', 'words left out with no message',
  'frame or its title left out', 'joined connections with no number', 'connection between outer elements left out', 'domain left out',
  'open level drawn as an element', 'arrow to the whole level repeated', 'error',
];

// Old defects, one by one, as seed, style, direction, level and what it is: none may come, and the ones that are fixed leave the list
const KNOWN = [
  '5 c4-classic horizontal curved, n0, arrow over the title of the frame: n7 > n0.n4',
  '21 sketch horizontal, n1, arrow over the title of the frame: n12 > n1.n5',
  '21 sketch horizontal, n1, arrow over the title of the frame: n0 > n1.n5',
  '34 c4-classic horizontal, n27, text over an element: n5 > n17 over n5',
  '46 sketch vertical, n2.n9, text over the title of the frame: n0 > n2.n9.n12',
  '96 sketch vertical, n7, text over the title of the frame: n14 > n7.n13',
  '113 c4 horizontal curved, n0, text over an element: n18 > n5 over n18',
  '113 c4 horizontal curved, n18, text over an element: n24 > n12 over n24',
  '156 sketch vertical, n2.n3, arrow over the title of the frame: n1 > n2.n3.n4',
  '156 sketch vertical, n2.n3, arrow over the title of the frame: n21 > n2.n3.n4',
  '156 sketch vertical, n2.n3, arrow over the title of the frame: n2.n3.n4 > n2.n8',
  '156 sketch vertical, n2.n3, arrow over the title of the frame: n2.n8 > n2.n3.n5',
  '156 sketch vertical, n2.n3, arrow over the title of the frame: n2.n3.n5 > n21',
  '176 sketch vertical, n3.n9, arrow over the title of the frame: n3.n4 > n3.n9.n12',
  '176 sketch vertical, n3.n9, arrow over the title of the frame: n3.n9.n11 > n3.n4',
  '176 sketch vertical, n3.n9, arrow over the title of the frame: n3.n8 > n3.n9.n12',
  '176 sketch vertical, n3.n9, arrow over the title of the frame: n3.n9.n12 > n2',
  '176 sketch vertical, n3.n9, arrow over the title of the frame: n0 > n3.n9.n12',
  '185 c4-classic horizontal curved, n7, text over an element: n7 > n14 over n14',
  '227 c4 vertical, n17, text over the title of the frame: n17.n18 > n0',
  '241 sketch horizontal, n2, arrow over the title of the frame: n2.n4 > n7',
];

// Old defects that are too many for a list: how many in each drawing, by its seed. No number may grow, and one that is
// smaller is written here
const COUNTED = {
  'text cut by the frame': {
    5: 1, 6: 2, 8: 3, 9: 2, 12: 1, 18: 2, 19: 1, 21: 1, 24: 1, 26: 1, 27: 3, 28: 4, 29: 2, 33: 1, 38: 1, 45: 1, 46: 3, 48: 3,
    50: 3, 53: 1, 56: 1, 57: 1, 59: 4, 60: 1, 63: 1, 65: 3, 69: 2, 70: 1, 76: 1, 79: 2, 80: 2, 86: 1, 87: 2, 88: 2, 89: 2, 91: 2,
    92: 1, 93: 3, 96: 1, 99: 1, 100: 3, 106: 2, 108: 1, 109: 2, 110: 1, 113: 4, 116: 1, 117: 3, 119: 3, 120: 1, 127: 1, 128: 2,
    130: 1, 133: 1, 136: 1, 138: 1, 139: 4, 140: 2, 141: 2, 146: 3, 148: 1, 150: 1, 153: 1, 155: 1, 156: 5, 163: 1, 166: 1, 167: 6,
    168: 1, 169: 1, 170: 2, 171: 1, 173: 2, 176: 7, 178: 1, 179: 2, 180: 2, 183: 1, 185: 3, 193: 1, 196: 2, 197: 1, 198: 1, 199: 1,
    200: 6, 206: 1, 208: 2, 211: 1, 217: 1, 220: 1, 227: 3, 228: 1, 231: 2, 233: 1, 236: 1, 237: 1, 242: 1, 244: 1, 249: 1,
    253: 2, 256: 3, 258: 1, 259: 1, 261: 1, 262: 1, 271: 5, 274: 1, 276: 2, 278: 1, 288: 1, 295: 2, 296: 1, 298: 1, 300: 1,
  },
  // the same in the levels with nothing inside, which have a frame since version 107. A system with a single element has them too
  'text cut by the frame with nothing inside': { 27: 1, 276: 1 },
  // not in the SPEC
  'text cut by a domain': {
    6: 3, 12: 3, 16: 1, 20: 1, 21: 1, 30: 2, 37: 2, 41: 1, 44: 2, 48: 1, 50: 2, 52: 1, 67: 1, 69: 2, 80: 1, 87: 2, 89: 1, 93: 2,
    98: 1, 99: 1, 107: 1, 109: 1, 110: 1, 120: 1, 122: 1, 127: 2, 140: 5, 141: 1, 156: 1, 161: 1, 163: 1, 164: 1, 166: 3, 171: 1,
    176: 3, 184: 2, 194: 1, 196: 5, 198: 1, 200: 1, 207: 3, 212: 4, 217: 2, 220: 2, 221: 2, 228: 1, 230: 1, 237: 3, 250: 3, 260: 1,
    262: 2, 285: 2,
  },
  'arrow over the name of a domain': {
    6: 3, 21: 1, 30: 2, 44: 1, 45: 1, 64: 1, 66: 1, 67: 2, 74: 1, 80: 1, 87: 5, 98: 1, 100: 1, 110: 2, 120: 1, 133: 1, 134: 3,
    136: 3, 137: 2, 145: 1, 153: 1, 154: 1, 156: 1, 161: 1, 163: 1, 176: 1, 184: 1, 198: 2, 208: 2, 209: 3, 212: 1, 230: 1, 233: 4,
    242: 1,
  },
};

const emptyLevelsOf = model =>
  [...model.nodes.values()].filter(n => !n.kids && Arc23.takesBoxes(n.id) && !['person', 'staff', 'external'].includes(n.kind)).map(n => n.id);

// how far the middle of a level, which is its frame or the open component, is from the center of all that is around it: 0 in the
// center, up to 1 in each direction
function awayFromCenter({ nodes, frame }, level) {
  const middle = frame ?? rectOf(nodes.find(n => n.id === level)),
    all = [middle, ...nodes.filter(n => n.ext).map(rectOf)];
  return [0, 1].reduce((sum, k) => {
    const [from, to] = [Math.min(...all.map(r => r[k])), Math.max(...all.map(r => r[k + 2]))];
    return sum + Math.abs(from + to - middle[k] - middle[k + 2]) / (to - from);
  }, 0);
}

// What is wrong after Auto-arrange in a level with fewer than two elements inside, and null when it finds nothing better
const { organize } = editorInNode();
function arrangedFaults(text, model, level, { direction, style, curved }) {
  const look = { direction, style, curved },
    after = organize(text, level, look);
  if (after === text) return null;
  const arranged = Arc23.parse(after),
    [before, scene] = [model, arranged].map(m => Arc23.compose(m, level, 1200, 750, direction, style, undefined, false, curved)),
    faults = [],
    countsOf = list => list.reduce((counts, [what]) => counts.set(what, (counts.get(what) ?? 0) + 1), new Map()),
    was = countsOf(faultsOf(before, model, level)),
    now = countsOf(faultsOf(scene, arranged, level));
  for (const [what, n] of now) if (n > (was.get(what) ?? 0)) faults.push(`${what}: ${n}, and it was ${was.get(what) ?? 0}`);
  const away = awayFromCenter(scene, level);
  if (away > Math.max(awayFromCenter(before, level), 0.3) + 0.001) faults.push(`away from the center: ${away.toFixed(2)}`);
  const contentOf = m => JSON.stringify([[...m.nodes.keys()], m.rels.map(r => [r.a, r.b, r.label, r.tech, r.dash]), m.domains.map(d => [d.name, d.ids])]);
  if (contentOf(arranged) !== contentOf(model)) faults.push('elements, connections or domains changed');
  const positionsOf = m => m.hints.map(d => [d.scope, d.x, d.side, d.y, ...d.ys].join(' ')),
    written = positionsOf(arranged);
  if (positionsOf(model).some(p => !written.includes(p))) faults.push('a position of the person changed');
  if (organize(after, level, look) !== after) faults.push('a second click changes it again');
  return faults;
}

const found = Array.from({ length: DRAWINGS }, (_, i) => {
  const seed = i + 1,
    way = WAYS[i % WAYS.length],
    text = drawing(seed),
    faults = [],
    // an error is said as any other fault, with what it takes to see it again
    attempt = (level, action) => {
      try {
        return action();
      } catch (e) {
        faults.push({ what: 'error', where: e.stack, level });
      }
    },
    model = attempt('', () => Arc23.parse(text)),
    // and the ones with nothing inside that the editor opens with a frame
    levels = (model && attempt('', () => [...Arc23.levelsOf(model), ...emptyLevelsOf(model)])) || [];
  for (const level of levels)
    attempt(level, () => {
      const scene = Arc23.compose(model, level, 1200, 750, way.direction, way.style, undefined, false, way.curved);
      for (const [what, where] of faultsOf(scene, model, level))
        faults.push({ what: what === 'text cut by the frame' && level && !model.nodes.get(level).kids ? what + ' with nothing inside' : what, where, level });
    });
  // every level where there are fewer than two elements inside, components too. In one of three drawings, since each click makes many
  const arranged = [];
  for (const { id, kind } of (seed % 3 === 2 && model?.nodes.values()) || []) {
    if (['person', 'staff', 'external'].includes(kind)) continue;
    const { nodes } = Arc23.buildView(model, id);
    if (nodes.filter(n => n.ext).length < 2 || nodes.filter(n => !n.ext).length > 1) continue;
    const wrong = attempt(id, () => arrangedFaults(text, model, id, way));
    if (wrong) arranged.push({ level: id, wrong });
  }
  return { seed, text, model, faults, arranged, way: `${way.style} ${way.direction}${way.curved ? ' curved' : ''}` };
});

// all that it takes to see it again
const report = ({ seed, way, text }, faults) =>
  `seed ${seed}, ${way}\n${faults.map(f => `  ${f.what}: ${f.where || 'yes'}, in the level ${f.level || 'Overview'}`).join('\n')}\n${text}`;

test('the random drawings have all that a drawing may have', () => {
  const has = (what, is) => assert.ok(found.filter(({ model }) => model && is(model)).length >= 20, what),
    nodes = model => [...model.nodes.values()];
  for (const kind of ['person', 'staff', 'system', 'external', 'queue', 'component']) has(kind, model => nodes(model).some(n => n.kind === kind));
  has('domains', model => model.domains.length);
  has('positions', model => model.hints.length);
  has('three levels', model => nodes(model).some(n => n.id.split('.').length === 3));
  has('a system with nothing inside', model => emptyLevelsOf(model).some(id => model.nodes.get(id).kind === 'system'));
  has('a container with nothing inside', model => emptyLevelsOf(model).some(id => id.includes('.')));
  has('a connection with no text', model => model.rels.some(r => !r.label && !r.tech));
  has('a connection to the whole level that repeats one to something inside', model => Arc23.levelsOf(model).some(level => repeatedIn(model, level).length));
  has('a connection with its own part', model => model.rels.some(r => r.a.startsWith(r.b + '.') || r.b.startsWith(r.a + '.')));
});

test('Auto-arrange leaves no random level with fewer than two elements inside worse, and its middle stays in the center', () => {
  const all = found.flatMap(d => d.arranged.map(a => ({ d, ...a }))),
    wrong = all.filter(a => a.wrong.length);
  assert.ok(all.length >= 100, `only ${all.length} levels arranged`);
  assert.ok(
    !wrong.length,
    `${wrong.length} of ${all.length}. The first ones:\n${wrong.slice(0, 3).map(({ d, level, wrong }) => report(d, wrong.map(what => ({ what, where: '', level })))).join('\n')}`,
  );
});

for (const what of NEVER)
  test(`in no random drawing: ${what}`, () => {
    const wrong = found.map(d => [d, d.faults.filter(f => f.what === what)]).filter(([, faults]) => faults.length);
    assert.ok(!wrong.length, `${wrong.length} drawings. The first ones:\n${wrong.slice(0, 3).map(w => report(...w)).join('\n')}`);
  });

test('in the random drawings, a text or an arrow is over what it should not only where it already was', () => {
  const kinds = ['text over an element', 'text over the title of the frame', 'arrow over the title of the frame'],
    keyOf = ({ seed, way }, { level, what, where }) => `${seed} ${way}, ${level || 'Overview'}, ${what}: ${where}`,
    now = found.flatMap(d => d.faults.filter(f => kinds.includes(f.what)).map(f => ({ d, f, key: keyOf(d, f) }))),
    fresh = now.filter(({ key }) => !KNOWN.includes(key)),
    fixed = KNOWN.filter(key => !now.some(n => n.key === key));
  assert.ok(!fresh.length, `${fresh.length} new:\n${fresh.map(({ key }) => `  '${key}',`).join('\n')}\n${fresh.slice(0, 3).map(({ d, f }) => report(d, [f])).join('\n')}`);
  assert.deepEqual(fixed, [], 'not there any more. See first that the title, the text and the arrow are still drawn. If they are, take these off the list KNOWN of this file');
});

for (const [what, known] of Object.entries(COUNTED))
  test(`in the random drawings, no more than before: ${what}`, () => {
    const now = found.map(d => [d, d.faults.filter(f => f.what === what)]),
      total = now.reduce((sum, [, faults]) => sum + faults.length, 0),
      worse = now.filter(([{ seed }, faults]) => faults.length > (known[seed] ?? 0)),
      better = now.filter(([{ seed }, faults]) => faults.length < (known[seed] ?? 0)),
      numbers = `{ ${now.filter(([, faults]) => faults.length).map(([{ seed }, faults]) => `${seed}: ${faults.length}`).join(', ')} }`;
    assert.ok(
      !worse.length,
      `${total} now, and worse in ${worse.length} drawings. The first ones:\n${worse.slice(0, 3).map(w => `it was ${known[w[0].seed] ?? 0} in ${report(...w)}`).join('\n')}`,
    );
    assert.ok(!better.length, `fewer in the seeds ${better.map(([{ seed }]) => seed).join(', ')}. See first that the texts, the arrows and the domains are still drawn. If they are, lower the numbers in COUNTED to\n${numbers}`);
  });
