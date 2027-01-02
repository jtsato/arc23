const test = require('node:test'),
  assert = require('node:assert'),
  { Arc23, HINTED, translate } = require('./helpers.js');

test('text of the model does not become markup', () =>
  assert.ok(!Arc23.renderSvg(Arc23.parse('a = web "<script>x</script>"'), '').includes('<script')));

test('wrong hints point to the line', () => {
  const errorOf = t => {
    try {
      Arc23.parse(HINTED.replace('#', t));
      return '';
    } catch (e) {
      return e.line + ': ' + e.m;
    }
  };
  assert.match(errorOf(' a below b\n b below a'), /lines 8 and 9 contradict/);
  assert.match(errorOf(' a below b\n a above c'), /^9: .*line 8/);
  assert.match(errorOf(' a below e'), /cannot be placed by "e", outside it/);
  assert.match(errorOf(' a below zz'), /is not defined/);
});

test('a Portuguese word in the language is an error, and the interface in Portuguese still works', () => {
  const { translate } = Arc23;
  const boxes = 'a = web "A"\nb = web "B"\n';
  for (const [text, key] of [
    ['título "Loja"', 'error.unreadable'],
    ['direção vertical', 'error.unreadable'],
    ...['acima-de', 'abaixo-de', 'direita-de', 'esquerda-de'].map(w => [boxes + `a ${w} b`, 'error.unreadable']),
    ...['pessoa', 'sistema', 'serviço', 'banco', 'fila', 'arquivos'].map(k => [`x = ${k} "X"`, 'error.unknownType']),
  ])
    assert.throws(
      () => Arc23.parse(text),
      e => {
        assert.equal(e.key, key, text);
        assert.notEqual(translate('pt', e.key, e.values), translate('en', e.key, e.values), text);
        return true;
      },
    );
  assert.equal(translate('pt', 'menu.new'), 'Novo');
  // the content of a model is written in any language
  assert.equal(Arc23.parse('title "Título"\np = person "Pessoa da fila"').title, 'Título');
});

test('each word of position puts the box on its side', () => {
  for (const [word, side] of [
    ['above', 'above'],
    ['below', 'below'],
    ['right-of', 'right'],
    ['left-of', 'left'],
  ])
    assert.equal(Arc23.parse(`a = web "A"\nb = web "B"\na ${word} b`).hints[0].side, side);
});

test('a type with the name of something every object has is unknown, with its line', () => {
  for (const type of ['constructor', 'Constructor', 'con_structor'])
    assert.throws(
      () => Arc23.parse(`a = service "A"\nb = ${type} "B"`),
      { line: 2, key: 'error.unknownType', values: { type } },
      type,
    );
});

test('the error of a name that is not defined says what was expected', () => {
  for (const text of ['a = web "Shop"\na -> Shop', 'a = web "A"\na -> c']) {
    const e = errorOf(text);
    assert.match(e.m, /is not defined\. Declare .*title.*capitals.*path/);
    assert.equal(translate('en', e.key, e.values), e.m);
    assert.match(translate('pt', e.key, e.values), /não foi definido\. Declare .*título.*maiúsculas.*caminho/);
  }
  // the editor gives the same message when the box it moves is gone
  assert.throws(
    () => Arc23.moveBox('a = web "A"', 'zz', ''),
    e => e.key === 'error.undefined' && translate('en', e.key, e.values) === e.m,
  );
});

const errorOf = text => {
  try {
    Arc23.parse(text);
  } catch (e) {
    return e;
  }
  assert.fail('no error: ' + text);
};

test('each error says its line, what is wrong and what was expected, in both languages', () => {
  const box = 'a = service "A"\n';
  for (const [text, key, line] of [
    ['a = service "A" {\n  metadata {\n    squad: "X" }\n}', 'error.metadataClose', 3],
    ['a = service "A" {\n  metadata {\n    : "1"\n  }\n}', 'error.metadataNoKey', 3],
    ['title “Store”', 'error.curlyQuotes', 1],
    [box + '{', 'error.braceAlone', 2],
    ['a = service "A" { }', 'error.braceClose', 1],
    [box + 'a -> a calls', 'error.linkLine', 2],
    [box + 'a => b', 'error.linkLine', 2],
    [box + 'a → b', 'error.linkLine', 2],
    ['a = service "A" {\n  metadata = {\n  }\n}', 'error.metadataOpen', 2],
    ['a = service "A" {\n  metadata: {\n  }\n}', 'error.metadataOpen', 2],
    ['a = service "A" {\n  metadata\n  {\n  }\n}', 'error.metadataOpen', 2],
    ['a = service "A"\n{\n}', 'error.braceAlone', 2],
    ['a = service "A" {\n  metadata {\n    squad: “X”\n  }\n}', 'error.curlyQuotes', 3],
    ['a = service "A" {\n  metadata {\n    “squad”: "X"\n  }\n}', 'error.curlyQuotes', 3],
    ['a = web "A"\nb = web "B"\nc = web "C"\nc below a\nc below b', 'error.hintTwice', 5],
    ['a = web "A"\nb = web "B"\nc = web "C"\nc below a\nc right-of b', 'error.hintSides', 5],
    ['api gateway = apigee "G"', 'error.boxName', 1],
    ['a = service A', 'error.boxLine', 1],
    ['title Store', 'error.titleLine', 1],
    ['direction up', 'error.directionLine', 1],
    [box + 'a under a below', 'error.hintLine', 2],
    ['hello', 'error.unreadable', 1],
    [box + '}', 'error.extraBrace', 2],
    ['a = service "A" {\n', 'error.missingBrace', 2],
    [box + 'a = service "B"', 'error.duplicateName', 2],
    [box + 'a -> b', 'error.undefined', 2],
    [box + 'a below a', 'error.relativeSelf', 2],
    ['o = service "O"\ns = system "S" {\n  a = service "A"\n  a below o\n}', 'error.innerOuter', 4],
  ]) {
    const e = errorOf(text);
    assert.deepEqual([e.key, e.line], [key, line], text);
    // boxes separated by commas are advised only when the side is the same
    if (key === 'error.hintSides') assert.doesNotMatch(e.m, /comma/);
    // the message of the core is the English one, with its values in place
    for (const language of ['en', 'pt']) assert.ok(!/\{\w+\}/.test(translate(language, e.key, e.values)), key);
    assert.equal(translate('en', e.key, e.values), e.m, key);
  }
});

// ---------- names and their blocks

test('lookup stops at the nearest first path segment, even if the rest is missing', () => {
  const source = `outer = system "Outer" {
  api = service "API" {
    leaf = component "Leaf"
  }
  local = system "Local" {
    api = service "Local API"
    worker = service "Worker"
    worker -> api.leaf
  }
}`;
  const error = errorOf(source);
  assert.strictEqual(error.key, 'error.nameElsewhere');
  assert.deepStrictEqual(error.values.paths, ['outer.api.leaf']);
});

test('names in other blocks need paths and suggestions are the three shortest reachable paths', () => {
  const source = ['longblock', 'x', 'mid', 'anotherlonger'].map(name => `${name} = system "S" {\n  api = service "API"\n}`).join('\n') + '\nstart = service "Start"\nstart -> api';
  const error = errorOf(source);
  assert.deepStrictEqual(error.values, { name: 'api', block: 'Overview', paths: ['x.api', 'mid.api', 'longblock.api'] });
  assert.strictEqual(error.key, 'error.nameElsewhere');
});

test('the suggestions of a name are joined with "or", in both languages', () => {
  const e = errorOf('x = system "X" {\n  api = service "A"\n}\nmid = system "M" {\n  api = service "B"\n}\nx -> api');
  assert.strictEqual(e.m, '"api" is not in "Overview". Did you mean x.api or mid.api?');
  assert.strictEqual(translate('en', e.key, e.values), e.m);
  assert.strictEqual(translate('pt', e.key, e.values), '"api" não está em "Overview". Você quis dizer x.api ou mid.api?');
});

test('shortest names resolve with the same shadowing rules and return null if hidden', () => {
  const model = Arc23.parse(`root = system "Root" {
  api = service "Outer" {
    leaf = component "Leaf"
  }
  inner = system "Inner" {
    api = service "Inner API"
  }
}
api = service "Top"`);
  assert.strictEqual(model.shortName('root.api.leaf', 'root'), 'api.leaf');
  assert.strictEqual(model.shortName('root.api.leaf', 'root.inner'), 'root.api.leaf');
  assert.strictEqual(model.shortName('api', 'root.inner'), null);
  assert.strictEqual(Arc23.findName(model.nodes, 'api.leaf', 'root.inner'), null);
  assert.strictEqual(Arc23.shortestName(model.nodes, 'root.api.leaf', 'root.inner'), 'root.api.leaf');
});

test('unreachable boxes are not suggested and unknown names identify the scope', () => {
  const source = `api = service "Top"
root = system "Root" {
  api = service "Local"
  worker = service "Worker"
  worker -> missing
}`;
  const error = errorOf(source);
  assert.deepStrictEqual(error.values, { name: 'missing', block: 'root' });
  assert.strictEqual(error.key, 'error.undefined');
  const hidden = errorOf(`api = service "Top" {
  leaf = component "Leaf"
}
root = system "Root" {
  api = service "Local"
  worker = service "Worker"
  worker -> leaf
}`);
  assert.strictEqual(hidden.key, 'error.undefined');
  assert.deepStrictEqual(hidden.values, { name: 'leaf', block: 'root' });
});

test('a connection of an element to itself has a notice with its line, at the top and inside a system, and the rest is read', () => {
  const text = 's = system "Store" {\n  a = web "Site"\n  a -> a "Retries"\n}\nb = service "B"\nb --> b\nb -> b "Again"\ns.a -> b "Calls"\n',
    model = Arc23.parse(text),
    told = m => m.notices.map(n => [n.line, n.key, n.values.title]);
  assert.deepEqual(told(model), [[3, 'notice.selfLink', 'Site'], [6, 'notice.selfLink', 'B'], [7, 'notice.selfLink', 'B']]);
  assert.equal(model.rels.length, 4);
  // each is known by what it is, which does not change with the line
  const names = m => m.notices.map(n => n.of + n.says);
  assert.equal(new Set(names(model)).size, 3);
  assert.deepEqual(names(Arc23.parse('\n' + text)), names(model));
  assert.deepEqual(told(Arc23.parse('a = web "A"\nb = web "B"\na -> b')), []);
});
