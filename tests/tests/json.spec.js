// The model as JSON, by the command line: what a pipeline or an AI reads without knowing the language
import { test, expect, TOOL, cli, newFolder, modelPath } from '../helpers.js';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const MODEL = `// comments never reach the JSON
title "Payments"

pay = system "Payments" {
  api = cloudrun "Payments API" "Takes the payments" {
    props {
      squad: "Pagamentos"
      tags: "pci", "critical"
    }
  }
  db = database "Database" "" "PostgreSQL"
  direction vertical
  db below api

  api -> db "Reads and writes the" "JDBC"
}
bare = service ""
pay --> bare
`;

const EXPECTED = {
  format: 1,
  title: 'Payments',
  boxes: [
    { id: 'pay', type: 'system', title: 'Payments' },
    {
      id: 'pay.api',
      parent: 'pay',
      type: 'cloudrun',
      title: 'Payments API',
      description: 'Takes the payments',
      technology: 'Cloud Run',
      props: { squad: 'Pagamentos', tags: ['pci', 'critical'] },
    },
    { id: 'pay.db', parent: 'pay', type: 'database', title: 'Database', technology: 'PostgreSQL' },
    { id: 'bare', type: 'service' },
  ],
  links: [
    { from: 'pay.api', to: 'pay.db', label: 'Reads and writes the', protocol: 'JDBC', async: false },
    { from: 'pay', to: 'bare', async: true },
  ],
};

const write = (text, name = 'model.arc', folder = newFolder()) => {
  const file = path.join(folder, name);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text);
  return file;
};
const json = text => {
  const r = cli(write(text), '--json');
  expect(r.stderr).toBe('');
  expect(r.status).toBe(0);
  return r.stdout;
};
// every file of a folder, as paths with /
const filesOf = folder =>
  fs.existsSync(folder)
    ? fs
        .readdirSync(folder, { recursive: true, withFileTypes: true })
        .filter(f => f.isFile())
        .map(f => path.relative(folder, path.join(f.parentPath, f.name)).split(path.sep).join('/'))
        .sort()
    : [];

test('one model goes to the screen, with its fields in the order of the text and no empty ones', () => {
  // the text of the whole output also checks the order of the fields
  expect(json(MODEL)).toBe(JSON.stringify(EXPECTED, null, 2) + '\n');
});

test('a model without title and links has neither field', () => {
  expect(JSON.parse(json('a = service "A"\n'))).toEqual({ format: 1, boxes: [{ id: 'a', type: 'service', title: 'A' }] });
});

test('the type is the English name, also for aliases, Portuguese keywords and the clouds', () => {
  const written = ['db', 'banco', 'serviço', 'sistema', 'cloud-run', 'cloudfunctions', 'gcs', 'lambda', 'AKS', 'regras'],
    text = written.map((k, i) => `b${i} = ${k} "B"`).join('\n') + '\n';
  expect(JSON.parse(json(text)).boxes.map(b => b.type)).toEqual([
    'database',
    'database',
    'service',
    'system',
    'cloudrun',
    'functions',
    'storage',
    'lambda',
    'aks',
    'rules',
  ]);
});

test('the same model gives the same bytes, with LF, CRLF or a byte order mark', () => {
  const lf = json(MODEL);
  expect(json(MODEL)).toBe(lf);
  expect(json('\uFEFF' + MODEL.replace(/\n/g, '\r\n'))).toBe(lf);
});

test('one model and a folder write one .json with the name of the model', () => {
  const out = newFolder();
  expect(cli(write(MODEL, 'shop.arc'), out, '--json').status).toBe(0);
  expect(filesOf(out)).toEqual(['shop.json']);
  expect(JSON.parse(fs.readFileSync(path.join(out, 'shop.json'), 'utf8'))).toEqual(EXPECTED);
});

test('a folder of models writes one .json per model, and --check says which one is old', () => {
  const models = newFolder(),
    out = path.join(newFolder(), 'json');
  write(MODEL, 'shop.arc', models);
  write('a = service "A"\n', 'team/bank.arc', models);

  let r = cli(models, out, '--json', '--check');
  expect(r.status).toBe(1);
  expect(filesOf(out)).toEqual([]);

  r = cli(models, out, '--json');
  expect(r.status).toBe(0);
  expect(filesOf(out)).toEqual(['shop.json', 'team/bank.json']);
  r = cli(models, out, '--json', '--check');
  expect(r.status).toBe(0);
  expect(r.stdout).toContain('2 JSON files up to date.');

  // a checkout with CRLF is still up to date
  const shop = path.join(out, 'shop.json');
  fs.writeFileSync(shop, fs.readFileSync(shop, 'utf8').replace(/\n/g, '\r\n'));
  expect(cli(models, out, '--json', '--check').status).toBe(0);

  write('a = service "B"\n', 'team/bank.arc', models);
  r = cli(models, out, '--json', '--check');
  expect(r.status).toBe(1);
  expect(r.stderr).toContain('bank.json');
  expect(r.stderr).not.toContain('shop.json');
  expect(fs.readFileSync(path.join(out, 'team/bank.json'), 'utf8')).toContain('"A"');

  // the file of a model that is gone is only pointed out
  fs.rmSync(path.join(models, 'team'), { recursive: true });
  r = cli(models, out, '--json');
  expect(r.status).toBe(0);
  expect(r.stderr).toContain('bank.json has no model');
  expect(filesOf(out)).toEqual(['shop.json', 'team/bank.json']);
});

test('a model with an error shows the line, fails and writes nothing', () => {
  const models = newFolder(),
    out = path.join(newFolder(), 'json');
  write(MODEL, 'good.arc', models);
  const bad = write('a = service "A"\na -> nothing\n', 'wrong.arc', models);

  for (const r of [cli(bad, '--json'), cli(models, out, '--json'), cli(models, out, '--json', '--check')]) {
    expect(r.status).toBe(1);
    expect(r.stdout).toBe('');
    expect(r.stderr).toContain('wrong.arc:2: "nothing" is not defined');
  }
  expect(filesOf(out)).toEqual([]);
});

test('a .json of another origin is not written over', () => {
  const out = newFolder(),
    other = write('{ "name": "other" }\n', 'package.json', out),
    r = cli(write(MODEL, 'package.arc'), out, '--json');
  expect(r.status).toBe(1);
  expect(r.stderr).toContain('was not generated by this tool');
  expect(fs.readFileSync(other, 'utf8')).toBe('{ "name": "other" }\n');
});

test('without an output folder, only one model and no --check: the usage is shown', () => {
  const models = newFolder();
  write(MODEL, 'shop.arc', models);
  for (const args of [[models], [models, '--check'], [modelPath('cycle'), '--check'], [newFolder()]]) {
    const r = cli(...args, '--json');
    expect(r.status).toBe(1);
    expect(r.stdout).toBe('');
    expect(r.stderr).toMatch(/^Usage:/);
  }
  expect(cli(modelPath('cycle')).status).toBe(1);
});

test('an output path that cannot be written gives a message, without a stack trace', () => {
  const file = write('not a folder', 'file'),
    out = newFolder(),
    model = write(MODEL, 'shop.arc');
  fs.mkdirSync(path.join(out, 'shop.json'));
  for (const target of [file, path.join(file, 'inside'), out])
    for (const check of [[], ['--check']]) {
      const r = cli(model, target, '--json', ...check);
      expect(r.status).toBe(1);
      expect(r.stderr).toContain('is in the way');
      expect(r.stderr).not.toMatch(/^\s+at /m);
    }
  expect(fs.readFileSync(file, 'utf8')).toBe('not a folder');
});

test('--check of one model counts it in the singular', () => {
  const model = write(MODEL),
    out = newFolder();
  expect(cli(model, out, '--json').status).toBe(0);
  expect(cli(model, out, '--json', '--check').stdout).toContain('1 JSON file up to date.');
});

test('a wrong color in colors.js does not stop the JSON, which has no colors', () => {
  const tool = newFolder();
  fs.cpSync(TOOL, tool, { recursive: true });
  fs.appendFileSync(path.join(tool, 'colors.js'), "\nCOLORS.roles = { nobody: 'red' };\n");
  const run = (...args) =>
    spawnSync(process.execPath, [path.join(tool, 'cli.js'), modelPath('cycle'), ...args], { encoding: 'utf8' });
  expect(run(newFolder()).status).toBe(1);
  const r = run('--json');
  expect(r.status).toBe(0);
  expect(r.stderr).toContain('Warning: colors.js');
  expect(JSON.parse(r.stdout).format).toBe(1);
});

test('the JSON of the examples has every box and every link of the text, with the ends among the boxes', () => {
  const examples = path.join(TOOL, 'example');
  test.skip(!fs.existsSync(examples), 'the copy of the tool has no examples');
  const out = newFolder(),
    r = cli(examples, out, '--json');
  expect(r.stderr).toBe('');
  expect(r.status).toBe(0);
  const models = fs.readdirSync(examples).filter(f => f.endsWith('.arc'));
  expect(filesOf(out)).toEqual(models.map(f => f.replace('.arc', '.json')).sort());
  for (const file of models) {
    const text = fs.readFileSync(path.join(examples, file), 'utf8'),
      { boxes, links } = JSON.parse(fs.readFileSync(path.join(out, file.replace('.arc', '.json')), 'utf8')),
      ids = boxes.map(b => b.id);
    expect(boxes.map(b => b.title)).toEqual([...text.matchAll(/^\s*\w+\s*=\s*\S+\s+"([^"]*)"/gm)].map(m => m[1]));
    expect(links.length).toBe([...text.matchAll(/^\s*[\w.]+\s*-?->/gm)].length);
    for (const b of boxes) if (b.parent) expect(ids).toContain(b.parent);
    for (const l of links) for (const end of [l.from, l.to]) expect(ids).toContain(end);
  }
  expect(cli(examples, out, '--json', '--check').status).toBe(0);
});
