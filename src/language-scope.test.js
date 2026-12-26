const test = require('node:test');
const assert = require('node:assert/strict');
const Arc23 = require('./src/index.js');

function errorOf(source) {
  try { Arc23.parse(source); } catch (error) { return error; }
  assert.fail('Expected a parse error');
}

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
  assert.equal(error.key, 'error.nameElsewhere');
  assert.deepEqual(error.values.paths, ['outer.api.leaf']);
});

test('names in other blocks need paths and suggestions are the three shortest reachable paths', () => {
  const source = ['longblock', 'x', 'mid', 'anotherlonger'].map(name => `${name} = system "S" {\n  api = service "API"\n}`).join('\n') + '\nstart = service "Start"\nstart -> api';
  const error = errorOf(source);
  assert.deepEqual(error.values, { name: 'api', block: 'Overview', paths: ['x.api', 'mid.api', 'longblock.api'] });
  assert.equal(error.key, 'error.nameElsewhere');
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
  assert.equal(model.shortName('root.api.leaf', 'root'), 'api.leaf');
  assert.equal(model.shortName('root.api.leaf', 'root.inner'), 'root.api.leaf');
  assert.equal(model.shortName('api', 'root.inner'), null);
  assert.equal(Arc23.findName(model.nodes, 'api.leaf', 'root.inner'), null);
  assert.equal(Arc23.shortestName(model.nodes, 'root.api.leaf', 'root.inner'), 'root.api.leaf');
});

test('unreachable boxes are not suggested and unknown names identify the scope', () => {
  const source = `api = service "Top"
root = system "Root" {
  api = service "Local"
  worker = service "Worker"
  worker -> missing
}`;
  const error = errorOf(source);
  assert.deepEqual(error.values, { name: 'missing', block: 'root' });
  assert.equal(error.key, 'error.undefined');
  const hidden = errorOf(`api = service "Top" {
  leaf = component "Leaf"
}
root = system "Root" {
  api = service "Local"
  worker = service "Worker"
  worker -> leaf
}`);
  assert.equal(hidden.key, 'error.undefined');
  assert.deepEqual(hidden.values, { name: 'leaf', block: 'root' });
});
