// The skill that turns a picture into a model. It is in the repository, outside the folder of the tool
const test = require('node:test'),
  assert = require('node:assert'),
  fs = require('node:fs'),
  path = require('node:path'),
  { TOOL, EXAMPLE, newFolder, cli } = require('./helpers.js');

const ROOT = path.join(TOOL, '..'),
  FOLDER = path.join(ROOT, '.claude/skills/picture-to-arc'),
  // a copy of the tool alone does not have the skill, but the repository always does
  skip = !['AGENTS.md', 'tests/reference'].every(name => fs.existsSync(path.join(ROOT, name))) && 'only in the repository',
  skill = () => fs.readFileSync(path.join(FOLDER, 'SKILL.md'), 'utf8').replace(/\r\n/g, '\n'),
  blocks = () => [...skill().matchAll(/^```(\w*)\n([\s\S]*?)^```$/gm)].map(([, language, text]) => ({ language, text })),
  // the arguments of each command of the skill, after cli.js
  commands = () =>
    blocks()
      .flatMap(b => b.text.split('\n'))
      .filter(line => line.startsWith('node '))
      .map(line => {
        const [program, ...args] = [...line.slice(5).matchAll(/"([^"]*)"|(\S+)/g)].map(m => m[1] ?? m[2]);
        assert.equal(program, '<arc23>/cli.js', line);
        return args;
      });

test('the skill has the frontmatter that loads it', { skip }, () => {
  const [, head, body] = /^---\n([\s\S]*?)\n---\n([\s\S]+)$/.exec(skill()),
    fields = Object.fromEntries(
      head.split('\n').map(line => {
        const [, key, value] = /^([a-z-]+): (\S.*)$/.exec(line) || assert.fail(`not a field: ${line}`);
        return [key, value];
      }),
    );
  assert.deepEqual(Object.keys(fields), ['name', 'description']);
  assert.equal(fields.name, path.basename(FOLDER));
  assert.match(fields.name, /^[a-z0-9-]{1,64}$/);
  // plain YAML: a colon and a space, or a space and #, would cut the text
  assert.doesNotMatch(fields.description, /: | #|^["'[{>|*&!%@`]/);
  assert.ok(fields.description.length <= 1024);
  assert.match(fields.description, /Use when /);
  assert.ok(body.trim());
});

test('the files the skill names are where it says', { skip }, () => {
  const [, place] = /`(\.\.\/[^`]+)` from the folder of this file/.exec(skill()),
    tool = path.join(FOLDER, place);
  assert.equal(path.resolve(tool), path.resolve(TOOL));
  const named = [...skill().matchAll(/<arc23>\/([\w.-]+)/g)].map(m => m[1]);
  assert.deepEqual([...new Set(named)].sort(), ['LANGUAGE-AI.md', 'cli.js']);
  for (const f of named) assert.ok(fs.existsSync(path.join(tool, f)), f);
  assert.match(fs.readFileSync(path.join(tool, 'LANGUAGE-AI.md'), 'utf8'), /^## What to answer$/m);
});

test('the commands of the skill do what it says, also in a folder with a space', { skip }, () => {
  const d = path.join(newFolder(), 'my pictures'),
    [check, preview, ...others] = commands(),
    run = args => cli(...args.map(a => (a.startsWith('--') ? a : path.join(d, a))));
  assert.deepEqual(others, []);
  const [model] = check;
  fs.mkdirSync(d);
  fs.copyFileSync(EXAMPLE, path.join(d, model));

  const valid = run(check),
    json = JSON.parse(valid.stdout);
  assert.equal(valid.status, 0);
  assert.deepEqual(fs.readdirSync(d), [model]);
  assert.ok(json.boxes.some(b => b.parent) && json.links.some(l => l.async));

  const drawn = run(preview);
  assert.equal(drawn.status, 0, drawn.stderr);
  assert.ok(fs.existsSync(path.join(d, preview[1], 'overview.svg')));

  // parallel connections and domains, which the comparison reads in the JSON
  fs.writeFileSync(path.join(d, model), 'a = system "A"\nb = system "B"\na -> b "x"\na --> b "x"\ndomain "D": a, b');
  const { links, domains } = JSON.parse(run(check).stdout);
  assert.deepEqual(links.map(l => l.async), [false, true]);
  assert.equal(domains.length, 1);

  // one error at a time, with the file and the line
  fs.writeFileSync(path.join(d, model), 'a = system "A"\na -> x\na -> y');
  const wrong = run(check);
  assert.equal(wrong.status, 1);
  assert.equal(wrong.stdout, '');
  assert.ok(wrong.stderr.includes(`${model}:2: `), wrong.stderr);
  assert.ok(!wrong.stderr.includes(`${model}:3: `));
});
