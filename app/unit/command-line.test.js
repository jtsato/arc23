const test = require('node:test'),
  assert = require('node:assert'),
  fs = require('node:fs'),
  path = require('node:path'),
  { spawnSync } = require('node:child_process'),
  { TOOL, EXAMPLE, newFolder, cli, NO_EXAMPLES } = require('./helpers.js');

test('a connection of an element to itself stays in the JSON, and a warning gives its line, with the images and with the JSON', () => {
  const d = newFolder(),
    f = path.join(d, 'a.arc');
  fs.writeFileSync(f, 'a = service "A"\nb = service "B"\na -> b "Calls"\na -> a "Retries"\n');
  for (const args of [[f, path.join(d, 'out')], [f, '--json']]) {
    const { status, stdout, stderr } = cli(...args);
    assert.equal(status, 0);
    assert.match(stderr, /^Warning: .*a\.arc:4: the connection of "A" to itself is not drawn\r?\n$/);
    if (args.includes('--json')) assert.deepEqual(JSON.parse(stdout).links.map(l => l.to), ['b', 'a']);
  }
});

test('one image per level, always the same', { skip: NO_EXAMPLES }, () => {
  const d = newFolder();
  assert.equal(cli(EXAMPLE, d).status, 0);
  assert.deepEqual(fs.readdirSync(d).sort(), ['ecommerce-orders.svg', 'ecommerce.svg', 'overview.svg']);
  assert.match(cli(EXAMPLE, d).stdout, /unchanged .*ecommerce\.svg/);
  assert.equal(cli(EXAMPLE, d, '--check').status, 0);
});

test('check points out outdated images, and a removed level goes away', () => {
  const d = newFolder(),
    m = path.join(d, 'm.arc'),
    s = path.join(d, 's');
  fs.writeFileSync(m, 'a = system "A" {\n b = database "B"\n}');
  cli(m, s);
  fs.writeFileSync(path.join(s, 'mine.svg'), '<svg/>');
  fs.writeFileSync(m, 'a = system "A"');
  assert.equal(cli(m, s, '--check').status, 1);
  cli(m, s);
  assert.deepEqual(fs.readdirSync(s).sort(), ['mine.svg', 'overview.svg']);
});

test('a folder of models gives a folder of images for each one, and an error in one writes nothing', () => {
  const d = newFolder(),
    models = path.join(d, 'models'),
    out = path.join(d, 'out'),
    list = f =>
      fs
        .readdirSync(f, { recursive: true })
        .filter(x => x.endsWith('.svg'))
        .map(x => x.split(path.sep).join('/'))
        .sort();
  fs.mkdirSync(path.join(models, 'team'), { recursive: true });
  fs.writeFileSync(path.join(models, 'shop.arc'), 'a = system "A" {\n b = database "B"\n}');
  fs.writeFileSync(path.join(models, 'team/pay.arc'), 'a = web "A"');
  fs.writeFileSync(path.join(models, 'notes.txt'), 'not a model');
  assert.equal(cli(models, out, '--style', 'c4').status, 0);
  assert.deepEqual(list(out), ['shop/a.svg', 'shop/overview.svg', 'team/pay/overview.svg']);
  // the same images as one by one
  const alone = newFolder();
  cli(path.join(models, 'shop.arc'), alone, '--style', 'c4');
  assert.equal(
    fs.readFileSync(path.join(out, 'shop/a.svg'), 'utf8'),
    fs.readFileSync(path.join(alone, 'a.svg'), 'utf8'),
  );
  assert.equal(cli(models, out, '--style', 'c4', '--check').status, 0);
  // two wrong models: both are pointed out, and nothing changes in the images
  fs.writeFileSync(path.join(models, 'shop.arc'), 'a = system "New title"');
  fs.writeFileSync(path.join(models, 'team/pay.arc'), 'a = web "A"\na -> x');
  fs.writeFileSync(path.join(models, 'zoo.arc'), 'a = lion "A"');
  const r = cli(models, out, '--style', 'c4');
  assert.equal(r.status, 1);
  assert.match(r.stderr, /pay\.arc:2: "x" is not defined.*\n.*zoo\.arc:1: unknown type "lion"/);
  assert.deepEqual(list(out), ['shop/a.svg', 'shop/overview.svg', 'team/pay/overview.svg']);
  // a model that is gone: its images stay, with a note
  fs.rmSync(path.join(models, 'team'), { recursive: true });
  fs.rmSync(path.join(models, 'zoo.arc'));
  const outdated = cli(models, out, '--style', 'c4', '--check');
  assert.equal(outdated.status, 1);
  assert.match(outdated.stderr, /shop.overview\.svg, .*shop.a\.svg/);
  const s = cli(models, out, '--style', 'c4');
  assert.equal(s.status, 0);
  assert.match(s.stderr, /Note: .*pay has images, but its model is not in/);
  assert.deepEqual(list(out), ['shop/overview.svg', 'team/pay/overview.svg']);
  const empty = cli(newFolder(), out);
  assert.equal(empty.status, 1);
  assert.match(empty.stderr, /there are no \.arc files/);
});

test('an error points to the line and fails the pipeline', () => {
  const m = path.join(newFolder(), 'm.arc');
  fs.writeFileSync(m, 'a = web "A"\na -> missing');
  const r = cli(m, newFolder());
  assert.equal(r.status, 1);
  assert.match(r.stderr, /:2: "missing" is not defined/);
});

test('a wrong line of clouds.js warns on the command line and does not stop it, unlike one of colors.js', () => {
  const d = newFolder();
  for (const f of ['cli.js', 'src']) fs.cpSync(path.join(TOOL, f), path.join(d, f), { recursive: true });
  fs.writeFileSync(path.join(d, 'clouds.js'), 'module.exports = { concepts: { nothing: {} } }');
  fs.writeFileSync(path.join(d, 'm'), 'a = queue "A"');
  const run = () =>
    spawnSync('node', [path.join(d, 'cli.js'), path.join(d, 'm'), path.join(d, 's')], { encoding: 'utf8' });
  let r = run();
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stderr, /Warning: clouds\.js: unknown concept "nothing"/);
  assert.ok(fs.existsSync(path.join(d, 's/overview.svg')));
  fs.writeFileSync(path.join(d, 'colors.js'), "module.exports = { sketch: { data: 'greenish' } }");
  r = run();
  assert.equal(r.status, 1);
  assert.match(r.stderr, /"greenish" in sketch\.data/);
});
