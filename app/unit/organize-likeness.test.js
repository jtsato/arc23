const test = require('node:test'),
  assert = require('node:assert/strict'),
  fs = require('node:fs'),
  path = require('node:path'),
  { Arc23, NO_EXAMPLES } = require('./helpers.js');

// How the owner arranged each level, in a grid of [column, row]
const WANTED = {
  'digital-bank bank': { customer: [-1, 0], app: [0, 0], identity: [1, 0], transfers: [2, 0], fraud: [3, 0], payments: [2, -1], agent: [-1, 1], backoffice: [0, 1], gateway: [1, 1], accounts: [2, 1], accountsDb: [3, 1], statements: [3, 2], cards: [1, 3], events: [2, 3], notifier: [3, 3], messages: [3, 4], cardNetwork: [-1, 3] },
  'digital-bank bank.transfers': { gateway: [-1, 0], api: [0, 0], limits: [0, 1], saga: [1, 1], network: [1, 0], payments: [2, 0], fraud: [2, 1], accounts: [1, 2] },
  'ecommerce ecommerce': { customer: [-1, 0], storefront: [0, 0], gateway: [1, 0], orders: [2, 0], payment: [2, -1], cache: [3, 0], iam: [1, 1], db: [3, 1], topic: [2, 2], notifications: [1, 2], warehouse: [3, 2], email: [1, 3] },
  'internet-banking banking': { customer: [0, 1], content: [1, 0], ui: [1, 1], store: [2, 0], backend: [2, 1], database: [2, 2], ses: [3, 0], core: [3, 2] },
  'always-on-agent agent': { user: [-1, 0], sources: [-1, 1], dispatcher: [0, 0], outbox: [1, 0], proxy: [2, 0], services: [3, 0], handler: [0, 1], worker: [1, 1], run: [2, 1], claude: [3, 1], inbox: [0, 2], timers: [1, 2], memory: [2, 2], scheduler: [0, 3] },
};
const POSITION = /^\s*([\w.]+\s+(above|below|right-of|left-of)\s|direction )/i,
  side = (v, slack) => (v > slack ? 1 : v < -slack ? -1 : 0);

// The share of pairs of boxes that keep the same side of each other, in columns and in rows
function likeness(nodes, wanted) {
  let same = 0, all = 0;
  nodes.forEach((a, i) => nodes.slice(0, i).forEach(b => {
    const p = wanted[a.id.split('.').pop()], q = wanted[b.id.split('.').pop()];
    all += 2;
    same += (side(a.x - b.x, 60) === side(p[0] - q[0], 0.3)) + (side(a.y - b.y, 40) === side(p[1] - q[1], 0.3));
  }));
  return same / all;
}

for (const [name, wanted] of Object.entries(WANTED))
  test(`Auto-arrange leaves ${name} close to how the owner arranged it`, { skip: NO_EXAMPLES }, () => {
    const [file, level] = name.split(' '),
      lines = fs.readFileSync(path.join(__dirname, '../../examples', file + '.arc'), 'utf8').split('\n').filter(l => !POSITION.test(l)),
      model = Arc23.parse(lines.join('\n')),
      text = Arc23.organizeLevel(model, level, 'sketch', added => {
        const copy = lines.slice();
        copy.splice(model.nodes.get(level).endIndex, 0, 'direction horizontal', ...added);
        return copy.join('\n');
      }),
      nodes = Arc23.compose(Arc23.parse(text), level, 1200, 750, 'auto', 'sketch').nodes;
    const score = likeness(nodes, wanted);
    assert.ok(score >= 0.85, `${name}: ${score.toFixed(2)}`);
  });
