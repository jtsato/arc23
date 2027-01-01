const test = require('node:test'),
  assert = require('node:assert'),
  fs = require('node:fs'),
  path = require('node:path'),
  vm = require('node:vm'),
  { Arc23, TOOL, read, manual, NO_EXAMPLES } = require('./helpers.js');

test('the examples of the editor are the ones in the examples folder', { skip: NO_EXAMPLES }, () => {
  // node manual.js writes them
  const file = read(manual.EXAMPLES_FILE).replace(/\r\n/g, '\n');
  assert.deepEqual(Arc23.EXAMPLES.map(e => e.id), ['ecommerce', 'digital-bank', 'always-on-agent', 'internet-banking']);
  assert.equal(new Set(Arc23.EXAMPLES.map(e => e.icon)).size, Arc23.EXAMPLES.length, 'each one with its own icon');
  for (const { id, icon, name, opened, text } of Arc23.EXAMPLES) {
    assert.equal(text, read(`../examples/${id}.arc`).replace(/\r\n/g, '\n'), id);
    assert.ok(icon && name.en && name.pt && opened.en && opened.pt, id);
  }
  assert.equal(manual.examples(file), file);
  // as git may check it out on Windows
  assert.equal(manual.examples(file.replace(/\n/g, '\r\n')), file.replace(/\n/g, '\r\n'));
  // an original that changed, with what has a meaning between backticks
  const changed = 'title "A `b` ${c} $& \\n"\r\n',
    written = manual.examples(file, () => changed);
  assert.notEqual(written, file);
  const core = {};
  vm.runInNewContext(written, { Arc23: core });
  assert.deepEqual(Array.from(core.EXAMPLES, e => e.text), Arc23.EXAMPLES.map(() => 'title "A `b` ${c} $& \\n"\n'));
});

test('the help at the top of the examples has its two lines in columns, joined by dots', () => {
  const HELP = [
    '// Element...: name = kind "Title" "Description" "Technology"',
    '// Connection: source -> target "Sentence that links the two" "Protocol"',
  ];
  for (const { id, text } of Arc23.EXAMPLES) {
    const lines = text.split('\n'),
      at = lines.indexOf(HELP[0]);
    assert.ok(at > 0, id);
    assert.equal(lines[at + 1], HELP[1], id);
    assert.doesNotMatch(text, /^\/\/ (Box|Element: )/m, id);
  }
});

test('in the examples and in New, arrow texts are not behind boxes or over other texts', { skip: NO_EXAMPLES }, () => {
  for (const name of ['ecommerce', 'digital-bank', 'always-on-agent', 'internet-banking', 'New']) {
    const M = Arc23.parse(name === 'New' ? Arc23.BLANK : fs.readFileSync(path.join(TOOL, '../examples', name + '.arc'), 'utf8'));
    for (const style of Arc23.STYLES)
      for (const direction of ['horizontal', 'vertical'])
        for (const level of Arc23.levelsOf(M)) {
          const S = Arc23.compose(M, level, 1200, 750, direction, style);
          for (const e of S.edges) {
            const w = Math.max(...e.text.map((t, i) => t.length * (e.isTech[i] ? 3.1 : 3.6))),
              h = e.text.length * 8 + (e.shift.at(-1) || 0);
            for (const n of S.nodes)
              assert.ok(
                !(
                  e.labelAt[0] + w > n.x &&
                  e.labelAt[0] - w < n.x + Arc23.BOX_WIDTH &&
                  e.labelAt[1] + h > n.y &&
                  e.labelAt[1] - h < n.y + Arc23.BOX_HEIGHT
                ),
                `${style} ${direction} ${level}: ${e.text.join(' ')}`,
              );
            e.half = [w, h];
          }
          S.edges.forEach((a, i) =>
            S.edges
              .slice(i + 1)
              .forEach(b =>
                assert.ok(
                  !(
                    Math.abs(a.labelAt[0] - b.labelAt[0]) < a.half[0] + b.half[0] &&
                    Math.abs(a.labelAt[1] - b.labelAt[1]) < a.half[1] + b.half[1]
                  ),
                  `${style} ${direction} ${level}: ${a.text.join(' ')} x ${b.text.join(' ')}`,
                ),
              ),
          );
        }
  }
});

test('the bank example shows the outbox as in the pattern: saved with the entries, and read by the relay', { skip: NO_EXAMPLES }, () => {
  const M = Arc23.parse(read('../examples/digital-bank.arc')),
    of = id => M.rels.filter(r => r.a === id || r.b === id).map(r => [r.a, r.b, r.label, r.tech, r.dash]),
    [relay, repository, db] = ['bank.accounts.outbox', 'bank.accounts.entries', 'bank.accountsDb'];
  assert.equal(M.nodes.get(relay).title, 'Outbox Relay');
  assert.deepEqual(of(relay), [
    [relay, db, 'Reads pending messages from the', of(repository).find(r => r[1] === db)[3], false],
    [relay, 'bank.events', 'Publishes to', 'Kafka, port 9092', true],
  ]);
});
