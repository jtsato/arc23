// The level of a box with nothing inside: the box as it is from outside, with its arrows on its own border.
const test = require('node:test');
const assert = require('node:assert/strict');
const { parse, compose, renderSvg, styleOf, BOX_WIDTH, BOX_HEIGHT } = require('../src/index.js');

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
const STYLES = ['sketch', 'c4', 'c4-classic'];
const at = (text, level, style, direction = 'auto') => compose(parse(text), level, 1200, 750, direction, style);

for (const style of STYLES)
  for (const direction of ['horizontal', 'vertical'])
    test(`an empty level has its box, no frame, and arrows on the border of the box, in ${style}, ${direction}`, () => {
      const scene = at(TEXT, 'shop.api', style, direction),
        self = scene.nodes.find(n => n.id === 'shop.api');
      assert.equal(scene.frame, null);
      assert.ok(self && !self.ext);
      assert.deepEqual(scene.nodes.map(n => n.id).sort(), ['shop.api', 'shop.db', 'shop.site']);
      assert.deepEqual(
        scene.edges.map(e => [e.a, e.b, !!e.dash, e.rels[0].label, e.rels[0].tech]).sort(),
        [
          ['shop.api', 'shop.db', false, 'Saves in', 'SQL'],
          ['shop.db', 'shop.api', true, 'Tells', ''],
          ['shop.site', 'shop.api', false, 'Calls', 'HTTPS'],
        ],
      );
      for (const e of scene.edges) {
        const [x, y] = e.a === self.id ? e.pts[0] : e.pts.at(-1),
          // the border is the outline of the shape, which in a hexagon is inside the place of the box
          reach = styleOf(style).box.outlineAt?.(parse(TEXT), self),
          out = reach
            ? (reach(x - self.x - BOX_WIDTH / 2, y - self.y - BOX_HEIGHT / 2) - 1) * (BOX_HEIGHT / 2)
            : Math.max(self.x - x, x - self.x - BOX_WIDTH, self.y - y, y - self.y - BOX_HEIGHT);
        assert.ok(Math.abs(out) < 14, `${e.a} > ${e.b} ends ${out} from the border`);
      }
    });

test('the box of an empty level is painted as from outside', () => {
  // without the place, which depends on the level
  const paint = (style, theme, level) => {
    const svg = renderSvg(parse(TEXT), level, 'horizontal', style, theme),
      group = svg.match(/<g class="n"[^>]*data-id="shop\.api"[\s\S]*?(?=<g class="n|<\/svg>)/)?.[0];
    return group && [...group.matchAll(/(?:fill|stroke|rx|width|height|font-size)="[^"]*"/g)].map(m => m[0]).slice(0, 12);
  };
  for (const style of STYLES)
    for (const theme of ['light', 'dark']) {
      const outside = paint(style, theme, 'shop');
      assert.ok(outside);
      assert.deepEqual(paint(style, theme, 'shop.api'), outside, `${style} ${theme}`);
    }
});

test('with the first box inside, the level has its frame', () => {
  const filled = TEXT.replace('"Java"', '"Java" {\n    a = service "A"\n  }');
  for (const style of STYLES) {
    const scene = at(filled, 'shop.api', style);
    assert.ok(scene.frame);
    assert.ok(!scene.nodes.some(n => n.id === 'shop.api'));
  }
});
