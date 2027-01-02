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
// connections of every kind, also to a whole system or from one to its own part, and domains, one in each form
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
      if (systems.length) {
        const ids = systems.splice(0, 1 + random(systems.length)).join(', ');
        lines.push(...(name === 'Money' ? ['money = domain "Money" "All that is paid and charged" {', `  systems: ${ids}`, '}'] : [`domain "${name}": ${ids}`]));
      }
  // some with an element connected to itself, which changes nothing in the drawing
  if (!(seed % 4)) lines.push(`${all.at(-1)} -> ${all.at(-1)} "Retries"`);
  return lines.join('\n') + '\n';
}

// A container with one or more connections between it and what is inside, in the most ordinary drawings: few elements in it,
// in a row or not, and few around it
function framedDrawing(seed) {
  let state = seed * 7919 + 1;
  const random = n => (state = (state * 48271) % 2147483647) % n,
    pick = list => list[random(list.length)],
    words = () => {
      const sentence = pick(['', ...SENTENCES, 'Sends orders to', 'Publishes the events of every order to']),
        protocol = pick(PROTOCOLS);
      return (sentence || protocol ? ` "${sentence}"` : '') + (protocol && ` "${protocol}"`);
    },
    count = 1 + random(4),
    around = random(4),
    lines = ['store = system "Store" {', `  orders = service "${pick(['Orders', 'Order management and billing'])}" {`];
  for (let i = 0; i < count; i++) lines.push(`    c${i} = component "Part ${i}"`);
  for (let i = 1; i < count; i++) if (random(5)) lines.push(random(4) ? `    c${random(i)} -> c${i}${words()}` : `    c${i} -> c${random(i)}${words()}`);
  if (!random(4) && count > 1) lines.push(`    c1 ${pick(['below', 'right-of'])} c0`);
  for (let left = 1 + random(seed % 4 ? 1 : 3); left--; ) lines.push(random(4) ? `    c${random(count)} -> orders${words()}` : `    orders --> c${random(count)}${words()}`);
  lines.push('  }');
  for (let i = 0; i < around; i++) lines.push(`  d${i} = ${pick(['database', 'queue', 'service'])} "Other ${i}"`);
  lines.push('}', 'customer = person "Customer"');
  for (let i = 0; i < around; i++) {
    const part = `store.orders.c${random(count)}`;
    lines.push((random(5) ? (random(3) ? `${part} -> store.d${i}` : `store.d${i} -> ${part}`) : `store.d${i} -> store.orders`) + words());
  }
  if (random(2)) lines.push(`customer -> store.orders.c${random(count)}${words()}`);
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
// a single box of it, which are in the level of that box, nor the ones to the whole of something around it, which are there
const rootOf = id => id.split('.')[0],
  // the domain that a system, or what is inside it, is in. It is not the one of the product, which would hide its own mistakes
  domainOf = (model, id) => model.domains.find(d => d.ids.includes(rootOf(id)))?.id,
  isDomain = (model, id) => model.domains.some(d => d.id === id),
  levelOf = (model, id) => (id.includes('.') ? id.split('.').slice(0, -1).join('.') : (domainOf(model, id) ?? ''));
function connectionsOf(model, level) {
  const inside = id => !level || (isDomain(model, level) ? domainOf(model, id) === level : id.startsWith(level + '.')),
    box = id =>
      !level ? (domainOf(model, id) ?? rootOf(id)) : isDomain(model, level) ? rootOf(id) : id.slice(level.length + 1).split('.')[0];
  return model.rels.filter(
    r => [r.a, r.b].some(id => inside(id) || id === level) && !(inside(r.a) && inside(r.b) && box(r.a) === box(r.b)) && ![r.a, r.b].some(id => level.startsWith(id + '.')),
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
  const { nodes, edges, frame } = scene,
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
    // a domain is an element of the Overview, and everywhere else there are its systems
    if (level && isDomain(model, n.id)) wrong('domain out of the Overview', n.id);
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
    // and one of a domain, how many more arrows between systems it joins
    const more = [e.a, e.b].some(id => isDomain(model, id)) ? new Set(e.rels.map(r => rootOf(r.a) + ' ' + rootOf(r.b))).size - 1 : others.length;
    if (more && !(first.a === e.a && first.b === e.b) && !new RegExp(`\\+${more}(?!\\d)`).test(shown))
      wrong('joined connections with no number', `${nameOf(e)}: +${more}`);
    if (title && crosses(e.pts, title)) wrong('arrow over the title of the frame', nameOf(e));
  }
  for (const [e, text] of texts) {
    if (title && meet(text, title, TOUCH)) wrong('text over the title of the frame', nameOf(e));
    if (frame && cuts(frame, text)) wrong('text cut by the frame', nameOf(e));
  }
  // the arrows between an element and the frame around it have room made for them: not even a touch
  const isToFrame = e => !!level && ((e.a === level && e.b.startsWith(level + '.')) || (e.b === level && e.a.startsWith(level + '.')));
  for (const [e, text] of texts) {
    for (const q of edges) if (q !== e && (isToFrame(e) || isToFrame(q)) && crosses(q.pts, text)) wrong('text of an arrow to its frame over something', `${nameOf(e)} over the line of ${nameOf(q)}`);
    if (!isToFrame(e)) continue;
    for (const n of nodes) if (meet(text, rectOf(n))) wrong('text of an arrow to its frame over something', `${nameOf(e)} over ${n.id}`);
    for (const [q, other] of texts) if (q !== e && meet(text, other)) wrong('text of an arrow to its frame over something', `${nameOf(e)} over the text of ${nameOf(q)}`);
    if (!within(text, frame) || (title && meet(text, title))) wrong('text of an arrow to its frame over something', `${nameOf(e)} over the frame or its title`);
  }
  [...texts].forEach(([e, text], i, all) => {
    for (const [o, other] of all.slice(0, i)) if (meet(text, other, TOUCH)) wrong('text over another text', `${nameOf(e)} over ${nameOf(o)}`);
  });
  // nothing is left out in silence
  for (const n of model.nodes.values())
    if (levelOf(model, n.id) === level && !nodes.some(q => q.id === n.id)) wrong('element left out with no message', n.id);
  const drawn = new Set(edges.flatMap(e => e.rels.map(r => r.line))),
    repeated = repeatedIn(model, level),
    missing = connectionsOf(model, level).filter(r => r.a !== r.b && !drawn.has(r.line) && !repeated.includes(r));
  for (const r of repeated) if (drawn.has(r.line)) wrong('arrow to the whole level repeated', nameOf(r));
  for (const r of missing) wrong('connection left out with no message', nameOf(r));
  for (const r of outerConnectionsOf(model, level, nodes)) if (!drawn.has(r.line)) wrong('connection between outer elements left out', nameOf(r));
  return faults;
}

const NEVER = [
  'arrow over an element', 'element over element', 'element out of its frame', 'stranger in the frame', 'domain out of the Overview',
  'element over the title of the frame', 'title of the frame cut', 'element left out with no message',
  'connection left out with no message', 'words left out with no message',
  'frame or its title left out', 'joined connections with no number', 'connection between outer elements left out',
  'open level drawn as an element', 'arrow to the whole level repeated', 'text cut by the frame', 'error',
  'text of an arrow to its frame over something',
];

// Old defects, one by one, as seed, style, direction, level and what it is: none may come, and the ones that are fixed leave the list
const KNOWN = [
  '5 c4-classic horizontal curved, n0, arrow over the title of the frame: n7 > n0.n4',
  '21 sketch horizontal, n1, arrow over the title of the frame: n12 > n1.n5',
  '21 sketch horizontal, n1, arrow over the title of the frame: n0 > n1.n5',
  '34 c4-classic horizontal, n27, text over an element: n5 > n17 over n5',
  '96 sketch vertical, n7, text over the title of the frame: n14 > n7.n13',
  '113 c4 horizontal curved, n18, text over an element: n24 > n12 over n24',
  '117 c4 vertical, n2, text over another text: n2.n4 > n18 over n2.n4 > n11',
  // the level of a domain, as in any other: the curve goes up over the title
  '128 c4 vertical curved, money, arrow over the title of the frame: n16 > n9',
  '176 sketch vertical, n3.n9, arrow over the title of the frame: n3.n4 > n3.n9.n12',
  '176 sketch vertical, n3.n9, arrow over the title of the frame: n3.n9.n11 > n3.n4',
  '176 sketch vertical, n3.n9, arrow over the title of the frame: n3.n8 > n3.n9.n12',
  '176 sketch vertical, n3.n9, arrow over the title of the frame: n3.n9.n12 > n2',
  '176 sketch vertical, n3.n9, arrow over the title of the frame: n0 > n3.n9.n12',
  '241 sketch horizontal, n2, arrow over the title of the frame: n2.n4 > n7',
];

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
  const contentOf = m => JSON.stringify([[...m.nodes.keys()], m.rels.map(r => [r.a, r.b, r.label, r.tech, r.dash]), m.domains.map(d => [d.title, d.ids])]);
  if (contentOf(arranged) !== contentOf(model)) faults.push('elements, connections or domains changed');
  const positionsOf = m => m.hints.map(d => [d.scope, d.x, d.side, d.y, ...d.ys].join(' ')),
    written = positionsOf(arranged);
  if (positionsOf(model).some(p => !written.includes(p))) faults.push('a position of the person changed');
  if (organize(after, level, look) !== after) faults.push('a second click changes it again');
  return faults;
}

// The level as it is, and as it would be if the outer elements did not go away from the frame for the texts: what moves
// besides that, and which ones go away. Away is only straight out of a side that the element is beyond, all in the same order,
// and never for one with a position, or that the position of another one refers to
function movedFor(model, level, { direction, style, curved }) {
  const draw = () => Arc23.compose(model, level, 1200, 750, direction, style, undefined, false, curved),
    scene = draw(),
    far = { ...Arc23.AWAY },
    placed = new Set(model.hints.filter(d => d.scope === level).flatMap(d => [d.x, d.y, ...d.ys])),
    wrong = [];
  let still;
  Object.assign(Arc23.AWAY, { words: 0, texts: [] });
  try {
    still = draw();
  } finally {
    Object.assign(Arc23.AWAY, far);
  }
  const was = new Map(still.nodes.map(n => [n.id, n])),
    isFar = v => Math.abs(v) > 0.01,
    moved = scene.nodes.filter(n => isFar(n.x - was.get(n.id).x) || isFar(n.y - was.get(n.id).y)),
    [left, top, right, bottom] = still.frame ?? [];
  for (const n of moved) {
    const { x, y } = was.get(n.id),
      [dx, dy] = [n.x - x, n.y - y],
      isAway = (d, isBefore, isAfter) => !isFar(d) || (Math.abs(d) <= far.words + far.texts.at(-1) + 0.01 && (d < 0 ? isBefore : isAfter));
    if (placed.has(n.id)) wrong.push(`${n.id}, which has a position`);
    if (!n.ext || !isAway(dx, x + Arc23.BOX_WIDTH <= left, x >= right) || !isAway(dy, y + Arc23.BOX_HEIGHT <= top, y >= bottom))
      wrong.push(`${n.id} ${n.ext ? 'outside' : 'inside'}, by ${Math.round(dx)}, ${Math.round(dy)}`);
  }
  const orderOf = (a, b, k) => (isFar(a[k] - b[k]) ? Math.sign(a[k] - b[k]) : 0);
  for (const a of moved)
    for (const b of scene.nodes)
      for (const k of ['x', 'y'])
        if (orderOf(a, b, k) !== orderOf(was.get(a.id), was.get(b.id), k)) wrong.push(`${a.id} and ${b.id} change order in ${k}`);
  return { scene, wrong, moved: moved.map(n => n.id) };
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
    levels = (model && attempt('', () => [...Arc23.levelsOf(model), ...emptyLevelsOf(model)])) || [],
    // the lines of the connections that some level shows, or that a notice names
    told = new Set(model?.notices.map(n => n.line));
  for (const level of levels)
    attempt(level, () => {
      const scene = Arc23.compose(model, level, 1200, 750, way.direction, way.style, undefined, false, way.curved);
      for (const [what, where] of faultsOf(scene, model, level))
        faults.push({ what, where, level });
      for (const r of scene.edges.flatMap(e => e.rels)) told.add(r.line);
    });
  for (const r of model?.rels ?? []) if (!told.has(r.line)) faults.push({ what: 'connection left out with no message', where: `${r.a} > ${r.b}`, level: '' });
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
  has('a connection of an element to itself', model => model.rels.some(r => r.a === r.b));
  has('a connection with its own part', model => model.rels.some(r => r.a.startsWith(r.b + '.') || r.b.startsWith(r.a + '.')));
});

test('in the random drawings, an element only goes straight away from the frame for a text, and none inside moves', () => {
  let moved = 0;
  const wrong = found.flatMap(d =>
    [...Arc23.levelsOf(d.model)]
      .map(level => [level, movedFor(d.model, level, WAYS[(d.seed - 1) % WAYS.length])])
      .filter(([, m]) => (moved += m.moved.length) && m.wrong.length)
      .map(([level, m]) => report(d, m.wrong.map(where => ({ what: 'moved', where, level })))),
  );
  assert.ok(moved, 'no element went away in any of them');
  assert.ok(!wrong.length, `${wrong.length} levels. The first ones:\n${wrong.slice(0, 3).join('\n')}`);
});

// the place of a group or of an element with no position was chosen again for each distance from the frame
for (const [seed, level] of [[676, ''], [410, 'n0']])
  test(`drawing ${seed}: the elements that make room for a text keep their columns, rows and order`, () => {
    const model = Arc23.parse(drawing(seed)),
      { scene, wrong, moved } = movedFor(model, level, WAYS[(seed - 1) % WAYS.length]);
    assert.deepEqual(wrong, []);
    assert.equal(moved.length, 2);
    assert.deepEqual(faultsOf(scene, model, level).filter(([what]) => what === 'text cut by the frame'), []);
  });

// the text of a drawing with one more position in a level
const withPosition = (text, level, line) => {
  const own = level.split('.').at(-1);
  return level ? text.replace(new RegExp(`^(\\s*${own} = .*\\{)$`, 'm'), `$1\n${line}`) : `${text}${line}\n`;
};

test('an outer element with a position does not go away from the frame for a text, nor the ones on its side', () => {
  const cases = [[130, 'n15', 'n20 left-of n2'], [130, 'n15', 'n2 left-of n20'], [700, 'n11', 'n4 above n11.n16'], [700, 'n11', 'n1 above n11.n12'],
    [700, 'n11', 'n23 left-of n0'], [700, 'n11', 'n17 right-of n4'], [3119, 'n2', 'n14 above n2.n5']];
  // and one position for each element that goes away in these, beside one that is inside and beside another outer one
  for (const [seed, level] of [[156, 'n2.n3'], [185, 'n7'], [410, 'n0'], [438, 'n3'], [567, ''], [676, '']]) {
    const { scene, moved } = movedFor(Arc23.parse(drawing(seed)), level, WAYS[(seed - 1) % WAYS.length]);
    assert.ok(moved.length, `nothing goes away in the drawing ${seed}`);
    const inner = scene.nodes.find(n => !n.ext).id;
    for (const id of moved) for (const to of [inner, moved.find(m => m !== id)]) for (const side of ['above', 'right-of']) cases.push([seed, level, `${id} ${side} ${to}`]);
  }
  for (const [seed, level, line] of cases) {
    const model = Arc23.parse(withPosition(drawing(seed), level, line));
    assert.ok(model.hints.some(d => d.scope === level && d.x === line.split(' ')[0]), `written: ${seed}, ${line}`);
    assert.deepEqual(movedFor(model, level, WAYS[(seed - 1) % WAYS.length]).wrong, [], `${seed}, ${line}`);
  }
});

test('a text that leaves the border takes no place of another text', () => {
  for (const [seed, level] of [[50, 'n11'], [236, 'n4'], [406, 'n2'], [410, 'n0'], [470, 'n8'], [639, 'n6'], [700, 'n11']]) {
    const model = Arc23.parse(drawing(seed)),
      { direction, style, curved } = WAYS[(seed - 1) % WAYS.length],
      faults = faultsOf(Arc23.compose(model, level, 1200, 750, direction, style, undefined, false, curved), model, level);
    assert.deepEqual(faults.filter(([what]) => what === 'text over another text'), [], `${seed}, ${level}`);
  }
});

// a touch of up to 3 px is not seen, but a browser may draw the letters a little wider than the drawing counts them
test('in Sketch, a text that only touches the border of the frame leaves it too', () => {
  for (const [seed, level] of [[1, 'n2'], [11, 'n2'], [21, 'n1'], [71, 'n12'], [161, 'n1']]) {
    const { edges, labelBoxes, frame, style } = Arc23.compose(Arc23.parse(drawing(seed)), level, 1200, 750, 'horizontal', 'sketch'),
      { size, techSize, widthOf } = style.arrows.text,
      over = edges.filter(e => e.text.length).filter((e, i) => {
        const [x, y, , h] = labelBoxes[i],
          w = Math.max(...e.text.map((t, j) => widthOf(t) * (e.isTech[j] ? techSize : size))) / 2,
          text = [x - w, y - h + 7, x + w, y + h - 7];
        return meet(text, frame) && !within(text, frame);
      });
    assert.deepEqual(over.map(e => `${e.a} > ${e.b}`), [], `${seed}, ${level}`);
  }
});

test('the elements that go away for a text do not change the direction that the level picks', () => {
  let changes = 0;
  for (const [seed, level] of [[156, 'n2.n3'], [185, 'n7'], [410, 'n0'], [438, 'n3'], [567, ''], [676, '']]) {
    const model = Arc23.parse(drawing(seed)),
      { style, curved } = WAYS[(seed - 1) % WAYS.length],
      innerOf = ({ nodes }) => {
        const inner = nodes.filter(n => !n.ext);
        return JSON.stringify(inner.map(n => [n.id, Math.round(n.x - inner[0].x), Math.round(n.y - inner[0].y)]));
      },
      composer = () => Arc23.composer(model, level, 'auto', style, undefined, false, curved),
      far = { ...Arc23.AWAY },
      sizes = Array.from({ length: 230 }, (_, i) => 300 + i * 10),
      picked = composer(),
      now = sizes.map(w => innerOf(picked(w, 750)));
    Object.assign(Arc23.AWAY, { words: 0, texts: [] });
    let still;
    try {
      const usual = composer();
      still = sizes.map(w => innerOf(usual(w, 750)));
    } finally {
      Object.assign(Arc23.AWAY, far);
    }
    changes += new Set(still).size - 1;
    assert.deepEqual(now, still, `${seed}, ${level}`);
  }
  assert.ok(changes > 2, `${changes} levels with the two directions`);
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

test('the text of an arrow between an element and the frame around it is never over anything', () => {
  const level = 'store.orders',
    wrong = [];
  for (let seed = 1; seed <= 160; seed++) {
    const text = framedDrawing(seed),
      model = Arc23.parse(text);
    for (const { direction, style, curved } of WAYS) {
      const faults = faultsOf(Arc23.compose(model, level, 1200, 750, direction, style, undefined, false, curved), model, level);
      if (faults.length) wrong.push(`seed ${seed}, ${style} ${direction}${curved ? ' curved' : ''}\n${faults.map(f => f.join(': ')).join('\n')}\n${text}`);
    }
  }
  assert.ok(!wrong.length, `${wrong.length} drawings. The first ones:\n${wrong.slice(0, 3).join('\n')}`);
});

for (const what of NEVER)
  test(`in no random drawing: ${what}`, () => {
    const wrong = found.map(d => [d, d.faults.filter(f => f.what === what)]).filter(([, faults]) => faults.length);
    assert.ok(!wrong.length, `${wrong.length} drawings. The first ones:\n${wrong.slice(0, 3).map(w => report(...w)).join('\n')}`);
  });

test('in the random drawings, a text or an arrow is over what it should not only where it already was', () => {
  const kinds = ['text over another text', 'text over an element', 'text over the title of the frame', 'arrow over the title of the frame'],
    keyOf = ({ seed, way }, { level, what, where }) => `${seed} ${way}, ${level || 'Overview'}, ${what}: ${where}`,
    now = found.flatMap(d => d.faults.filter(f => kinds.includes(f.what)).map(f => ({ d, f, key: keyOf(d, f) }))),
    fresh = now.filter(({ key }) => !KNOWN.includes(key)),
    fixed = KNOWN.filter(key => !now.some(n => n.key === key));
  assert.ok(!fresh.length, `${fresh.length} new:\n${fresh.map(({ key }) => `  '${key}',`).join('\n')}\n${fresh.slice(0, 3).map(({ d, f }) => report(d, [f])).join('\n')}`);
  assert.deepEqual(fixed, [], 'not there any more. See first that the title, the text and the arrow are still drawn. If they are, take these off the list KNOWN of this file');
});
