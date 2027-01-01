// The level of an element with nothing inside. A system or a container has its frame, as with something inside. A component,
// which takes nothing, has its box as it is from outside, with its arrows on its own border.
const test = require('node:test');
const assert = require('node:assert/strict');
const { parse, compose, renderSvg, styleOf, BOX_WIDTH, BOX_HEIGHT } = require('../src/index.js');
const { loadExports } = require('./helpers.js');

const TEXT = `customer = person "Customer"
shop = system "Shop" {
  site = web "Site"
  api = service "API" "Receives" "Java"
  db = database "Database"
  site -> api "Calls" "HTTPS"
  api -> db "Saves in" "SQL"
  db --> api "Tells"
}
`;
// the same three as components
const DEEP = `shop = system "Shop" {
  core = service "Core" {
    site = web "Site"
    api = service "API" "Receives" "Java"
    db = database "Database"
    site -> api "Calls" "HTTPS"
    api -> db "Saves in" "SQL"
    db --> api "Tells"
  }
}
`;
const STYLES = ['sketch', 'c4', 'c4-classic'],
  DIRECTIONS = ['horizontal', 'vertical'];
const at = (text, level, style, direction = 'auto') => compose(parse(text), level, 1200, 750, direction, style),
  // how far a point is from a border, outside it
  beyond = ([x, y], [left, top, right, bottom]) => Math.max(left - x, x - right, top - y, y - bottom);

for (const style of STYLES)
  for (const direction of DIRECTIONS) {
    test(`an empty container has its frame, its neighbors around it, and arrows on the frame, in ${style}, ${direction}`, () => {
      const scene = at(TEXT, 'shop.api', style, direction);
      assert.deepEqual(scene.nodes.map(n => [n.id, n.ext]).sort(), [['shop.db', 1], ['shop.site', 1]]);
      assert.deepEqual(
        scene.edges.map(e => [e.a, e.b, !!e.dash, e.rels[0].label, e.rels[0].tech]).sort(),
        [
          ['shop.api', 'shop.db', false, 'Saves in', 'SQL'],
          ['shop.db', 'shop.api', true, 'Tells', ''],
          ['shop.site', 'shop.api', false, 'Calls', 'HTTPS'],
        ],
      );
      for (const e of scene.edges) {
        const out = beyond(e.a === 'shop.api' ? e.pts[0] : e.pts.at(-1), scene.frame);
        assert.ok(out >= 0 && out < 14, `${e.a} > ${e.b} ends ${out} from the frame`);
      }
      assert.ok(Number.isFinite(scene.titleAt));
      assert.deepEqual(scene.wholeOnly, []);
    });

    test(`the first element goes in the middle of the frame, and nothing else moves, in ${style}, ${direction}`, () => {
      for (const [text, level, line] of [
        ['shop = system "Shop"\n', 'shop', 'shop = system "Shop"'],
        ['a = person "A"\nshop = system "A system with a name that is longer than its frame"\ne = external "E"\na -> shop "Buys"\nshop --> e "Pays"\na -> e\n', 'shop', 'shop = system "A system with a name that is longer than its frame"'],
        [TEXT, 'shop.api', 'api = service "API" "Receives" "Java"'],
      ]) {
        const empty = at(text, level, style, direction),
          filled = at(text.replace(line, `${line} {\n  first = service "First"\n}`), level, style, direction),
          { x, y } = filled.nodes.find(n => !n.ext),
          drawn = ({ frame, titleAt, titleBase, titleLines, edges, nodes, bounds }) => ({
            frame, titleAt, titleBase, titleLines, bounds,
            edges: edges.map(e => [e.a, e.b, e.pts, e.labelAt]),
            around: nodes.filter(n => n.ext).map(n => [n.id, n.x, n.y]),
          });
        assert.deepEqual(drawn(empty), drawn(filled));
        assert.deepEqual([empty.vacant.x, empty.vacant.y], [x, y]);
      }
    });

    test(`an open component has its box, no frame, and arrows on the border of the box, in ${style}, ${direction}`, () => {
      const api = 'shop.core.api',
        scene = at(DEEP, api, style, direction),
        self = scene.nodes.find(n => n.id === api);
      assert.equal(scene.frame, null);
      assert.equal(scene.vacant, undefined);
      assert.ok(self && !self.ext);
      assert.deepEqual(scene.nodes.map(n => n.id).sort(), [api, 'shop.core.db', 'shop.core.site']);
      assert.equal(scene.edges.length, 3);
      for (const e of scene.edges) {
        const [x, y] = e.a === self.id ? e.pts[0] : e.pts.at(-1),
          // the border is the outline of the shape, which in a hexagon is inside the place of the box
          reach = styleOf(style).box.outlineAt?.(parse(DEEP), self),
          out = reach
            ? (reach(x - self.x - BOX_WIDTH / 2, y - self.y - BOX_HEIGHT / 2) - 1) * (BOX_HEIGHT / 2)
            : beyond([x, y], [self.x, self.y, self.x + BOX_WIDTH, self.y + BOX_HEIGHT]);
        assert.ok(Math.abs(out) < 14, `${e.a} > ${e.b} ends ${out} from the border`);
      }
    });
  }

test('the box of an open component is painted as from outside', () => {
  // without the place, which depends on the level
  const paint = (style, theme, level) => {
    const svg = renderSvg(parse(DEEP), level, 'horizontal', style, theme),
      group = svg.match(/<g class="n"[^>]*data-id="shop\.core\.api"[\s\S]*?(?=<g class="n|<\/svg>)/)?.[0];
    return group && [...group.matchAll(/(?:fill|stroke|rx|width|height|font-size)="[^"]*"/g)].map(m => m[0]).slice(0, 12);
  };
  for (const style of STYLES)
    for (const theme of ['light', 'dark']) {
      const outside = paint(style, theme, 'shop.core');
      assert.ok(outside);
      assert.deepEqual(paint(style, theme, 'shop.core.api'), outside, `${style} ${theme}`);
    }
});

test('the image and the copies of an empty system have its frame and its name, and not the sentence of the screen', () => {
  const copies = loadExports().filter(x => x.copy),
    model = parse('a = person "A"\nshop = system "Shop"\na -> shop "Buys"\n');
  assert.equal(copies.length, 2);
  for (const style of STYLES)
    for (const theme of ['light', 'dark']) {
      const scene = compose(model, 'shop', 1200, 750, 'auto', style, theme),
        [x, , right] = scene.frame,
        svg = renderSvg(model, 'shop', 'auto', style, theme);
      scene.content = scene.bounds;
      assert.match(svg, new RegExp(`<rect x="${x}"[^>]*width="${right - x}"[^>]*fill="none"`));
      assert.match(svg, />Shop</);
      assert.match(svg, /<desc>Shop contains: nothing yet\. A buys Shop\.<\/desc>/);
      for (const { id, copy } of copies) {
        const text = copy({ scene, model, level: 'shop' });
        assert.match(text, /Shop/, id);
        assert.doesNotMatch(text + svg, /first element|primeiro elemento|undefined|NaN/, id);
        if (id !== 'excalidraw') continue;
        const { elements } = JSON.parse(text),
          frame = elements.find(e => e.type === 'rectangle' && e.width === right - x);
        assert.equal(frame.backgroundColor ?? 'transparent', 'transparent', `${style}: not filled`);
      }
    }
});
