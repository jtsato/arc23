const test = require('node:test'),
  assert = require('node:assert'),
  fs = require('node:fs'),
  path = require('node:path'),
  { Arc23, TOOL, newFolder, read, kindsOf, CLOUDS, convert } = require('./helpers.js');

const CLOUD_OF = { gcp: kindsOf('gcp'), aws: kindsOf('aws'), azure: kindsOf('azure') },
  NEVER_CHANGE = 'person staff system external web mobile component api rules repository publisher integration'.split(' ');

const kindAfter = (kind, ...clouds) => clouds.reduce((k, cloud) => convert(k, cloud).changed[0]?.to ?? k, kind);

test('every type has a concept or a generic line, and every concept a target in each cloud or a generic', () => {
  const generic = [
    ...read('src/editor/page.js')
      .match(/KIND_NAMES = \{([^}]+)\}/)[1]
      .matchAll(/^\s*(\w+):/gm),
  ].map(m => m[1]);
  assert.deepEqual([...Object.keys(Arc23.GENERIC_TARGETS), ...NEVER_CHANGE].sort(), generic.sort());
  for (const cloud of CLOUDS) {
    for (const [name, row] of Object.entries(Arc23.CONCEPTS)) {
      const kind = row[cloud].replace('≈', '');
      assert.ok(Object.hasOwn(CLOUD_OF[cloud], kind), `${name}: ${kind} is not of ${cloud}`);
      assert.ok(Object.hasOwn(Arc23.GENERIC_TARGETS, row.generic), `${name}: ${row.generic}`);
    }
    for (const [name, row] of Object.entries(Arc23.GENERIC_TARGETS))
      assert.ok(Object.hasOwn(CLOUD_OF[cloud], row[cloud].replace('≈', '')), `${name} in ${cloud}`);
  }
  // every type of a cloud goes to the other two
  for (const from of CLOUDS)
    for (const kind of Object.keys(CLOUD_OF[from]))
      for (const to of CLOUDS) {
        const [change] = convert(kind, to).changed;
        if (from === to) assert.equal(change, undefined, `${kind} stays in ${to}`);
        else assert.ok(Object.hasOwn(CLOUD_OF[to], change.to), `${kind} to ${to}`);
      }
});

test('a pair without ≈ goes and comes back as the same type', () => {
  let pairs = 0;
  for (const from of CLOUDS)
    for (const kind of Object.keys(CLOUD_OF[from]))
      for (const to of CLOUDS.filter(c => c !== from)) {
        const [there] = convert(kind, to).changed;
        if (there.reason) continue;
        const [back] = convert(there.to, from).changed;
        assert.deepEqual([back.to, back.reason], [kind, undefined], `${kind} to ${to} and back`);
        pairs++;
      }
  assert.equal(pairs, 140);
});

test('queues, topics and tasks follow the line of the toolbar', () => {
  assert.equal(kindAfter('queue', 'gcp'), 'pubsub');
  assert.equal(kindAfter('queue', 'gcp', 'aws'), 'sqs');
  for (const [kind, gcp, aws, azure] of [
    ['pubsub', 'pubsub', 'sqs', 'servicebus'],
    ['sqs', 'pubsub', 'sqs', 'servicebus'],
    ['servicebus', 'pubsub', 'sqs', 'servicebus'],
    ['sns', '≈pubsub', 'sns', '≈servicebus'],
    ['tasks', 'tasks', '≈sqs', 'queuestorage'],
    ['queuestorage', 'tasks', '≈sqs', 'queuestorage'],
    ['bigtable', 'bigtable', '≈dynamodb', '≈cosmosdb'],
    ['dynamodb', 'firestore', 'dynamodb', 'cosmosdb'],
  ])
    for (const [cloud, expected] of [
      ['gcp', gcp],
      ['aws', aws],
      ['azure', azure],
    ]) {
      const [change] = convert(kind, cloud).changed;
      assert.equal(change ? (change.reason ? '≈' : '') + change.to : kind, expected, `${kind} to ${cloud}`);
    }
  assert.equal(kindAfter('bigtable', 'aws', 'gcp'), 'firestore');
});

test('the types that only show with ≈ are changed and listed as approximate', () => {
  for (const [kind, targets] of [
    ['flink', { gcp: 'dataflow', azure: 'streamanalytics' }],
    ['streamanalytics', { gcp: 'dataflow', aws: 'flink' }],
    ['sagemaker', { gcp: 'agentplatform', azure: 'foundry' }],
    ['foundry', { gcp: 'agentplatform', aws: 'sagemaker' }],
  ])
    for (const [cloud, to] of Object.entries(targets)) {
      const { changed, approximate } = convert(kind, cloud);
      assert.deepEqual(approximate, [{ id: 'a', from: kind, to, reason: 'approximate' }]);
      assert.deepEqual(changed, approximate);
    }
  // and the way to them too
  assert.equal(convert('ai', 'aws').approximate[0].to, 'sagemaker');
  assert.equal(convert('dataflow', 'azure').approximate[0].to, 'streamanalytics');
});

test('generic types: with technology only service, worker and function change, and some types never do', () => {
  for (const kind of Object.keys(Arc23.GENERIC_TARGETS))
    for (const cloud of CLOUDS) {
      const to = Arc23.GENERIC_TARGETS[kind][cloud].replace('≈', '');
      assert.equal(convert(kind, cloud).changed[0].to, to, `${kind} to ${cloud}`);
      const text = `a = ${kind} "A" "" "Kafka"`,
        r = Arc23.convertCloud(text, cloud);
      if (['service', 'worker', 'function'].includes(kind)) {
        assert.equal(r.src, `a = ${to} "A" "" "Kafka"`);
        assert.deepEqual(r.held, []);
      } else {
        assert.equal(r.src, text);
        assert.deepEqual([r.changed, r.held], [[], [{ id: 'a', from: kind, to, reason: 'technology' }]]);
      }
    }
  // an empty technology is none
  assert.equal(Arc23.convertCloud('a = queue "A" "" ""', 'aws').src, 'a = sqs "A" "" ""');
  for (const kind of NEVER_CHANGE)
    for (const cloud of CLOUDS)
      for (const tech of ['', ' "" "Java"']) {
        const r = Arc23.convertCloud(`a = ${kind} "A"${tech}`, cloud);
        assert.deepEqual([r.src, r.changed, r.held], [`a = ${kind} "A"${tech}`, [], []]);
      }
});

test('a change of cloud rewrites only the types: all levels, all clouds, aliases and line endings', () => {
  const lines = [
    '// queue = sqs "in a comment"',
    'title "Shop: service = lambda"',
    'direction horizontal',
    '',
    'banco = person "Banco" // banco = database "x"',
    'shop = system "Shop" "a = queue \\ b" {',
    '  api=Service "API" "service = lambda // no" "Java"   // worker',
    '\tfila   =   QUEUE "fila" {  // open',
    '    s3 = s3 "s3" "s3"',
    '  }',
    '  dados = db "Data" "" "Postgres"',
    '  fn = Cloud-Functions "Fn"',
    '  lake = blobstorage "Lake"',
    '  shop.fila right-of api',
    '  api -> fila "queue" "sqs"',
    '}',
    'banco --> shop "uses the database"',
  ];
  const expected = [...lines];
  expected[6] = '  api=fargate "API" "service = lambda // no" "Java"   // worker';
  expected[7] = '\tfila   =   sqs "fila" {  // open';
  expected[11] = '  fn = lambda "Fn"';
  expected[12] = '  lake = s3 "Lake"';
  for (const end of ['\n', '\r\n']) {
    const r = Arc23.convertCloud(lines.join(end) + end, 'aws');
    assert.equal(r.src, expected.join(end) + end);
    assert.deepEqual(
      r.changed.map(c => [c.id, c.from, c.to]),
      [
        ['shop.api', 'service', 'fargate'],
        ['shop.fila', 'queue', 'sqs'],
        ['shop.fn', 'functions', 'lambda'],
        ['shop.lake', 'blobstorage', 's3'],
      ],
    );
    assert.deepEqual(r.held, [{ id: 'shop.dados', from: 'database', to: 'rds', reason: 'technology' }]);
    // one way: a converted box does not become generic again
    assert.ok(!Arc23.convertCloud(r.src, 'gcp').src.includes('= service'));
  }
});

test('change anyway writes the new type and takes the whole technology out', () => {
  for (const [line, expected] of [
    ['  q = queue "Q" "" "Kafka"', '  q = sqs "Q" ""'],
    ['  q = queue "Q" "Sends \\"  "Kafka, 3" { // "x"', '  q = sqs "Q" "Sends \\" { // "x"'],
  ])
    for (const end of ['\n', '\r\n']) {
      const wrap = l => ['s = system "S" {', l, ...(l.includes('{ //') ? ['  }'] : []), '}'].join(end);
      assert.equal(Arc23.changeAnyway(wrap(line), 's.q', 'sqs'), wrap(expected));
    }
  assert.equal(Arc23.changeAnyway('a = web "A"', 'nothing', 'sqs'), 'a = web "A"');
});

// the core of a copy of the tool with this clouds.js, or without it
const coreWithClouds = content => {
  const d = newFolder();
  fs.cpSync(path.join(TOOL, 'src'), path.join(d, 'src'), { recursive: true });
  if (content !== null) fs.writeFileSync(path.join(d, 'clouds.js'), content);
  return require(path.join(d, 'src/index.js'));
};

test('clouds.js: missing and as shipped change nothing and give no warning', () => {
  for (const content of [null, read('clouds.js'), 'module.exports = {}']) {
    const core = coreWithClouds(content);
    assert.deepEqual(core.warnings, []);
    assert.deepEqual(core.CONCEPTS, Arc23.CONCEPTS);
    assert.deepEqual(core.GENERIC_TARGETS, Arc23.GENERIC_TARGETS);
  }
});

test('clouds.js of the team changes lines of the two tables', () => {
  const core = coreWithClouds(
    "module.exports = { concepts: { 'wide-column': { aws: 'dynamodb' }, 'document-database': { aws: null, azure: null } }," +
      " generic: { service: { gcp: 'gke' } } }",
  );
  assert.deepEqual(core.warnings, []);
  assert.deepEqual(convert('bigtable', 'aws', core).changed, [
    { id: 'a', from: 'bigtable', to: 'dynamodb', reason: 'approximate' },
  ]);
  assert.equal(convert('service', 'gcp', core).changed[0].to, 'gke');
  assert.equal(convert('worker', 'gcp', core).changed[0].to, 'cloudrun');
  // no type in the cloud: the generic one, with the old product in the technology
  for (const [before, after] of [
    ['a = firestore "A"', 'a = nosql "A" "" "Firestore"'],
    ['a = firestore "A" "B" // c', 'a = nosql "A" "B" "Firestore" // c'],
    ['a = firestore "A" "" "" {\r\n}', 'a = nosql "A" "" "Firestore" {\r\n}'],
    ['a = firestore "A" "B"  "Native"', 'a = nosql "A" "B"  "Firestore, Native"'],
    ['a = firestore "A" "" "Firestore"', 'a = nosql "A" "" "Firestore"'],
  ]) {
    const r = core.convertCloud(before, 'aws');
    assert.equal(r.src, after);
    assert.deepEqual(r.approximate, [{ id: 'a', from: 'firestore', to: 'nosql', reason: 'generic' }]);
    assert.equal(
      core.parse(r.src.replace(/\r/g, '')).nodes.get('a').tech,
      after.includes('Native') ? 'Firestore, Native' : 'Firestore',
    );
  }
});

test('a wrong line of clouds.js warns, is ignored and does not take the right ones with it', () => {
  const core = coreWithClouds(
    "module.exports = { concept: {}, concepts: { 'wide-colum': { aws: 'rds' }, cache: { aws: 'redis', oracle: 'rds' }," +
      " cdn: 'frontdoor', 'wide-column': { aws: 'rds' } }, generic: { web: { aws: 's3' }, service: { gcp: 'fargate', aws: null } } }",
  );
  assert.deepEqual(core.warnings, [
    'clouds.js: unknown "concept" in CLOUDS. Use concepts, generic',
    'clouds.js: unknown concept "wide-colum". Use a name from src/clouds/equivalences.js',
    'clouds.js: "redis" in concepts.cache is not a type of AWS',
    'clouds.js: unknown "oracle" in concepts.cache. Use aws, azure, gcp',
    'clouds.js: concepts.cdn must be between { }',
    `clouds.js: "web" in generic does not change. Use ${Object.keys(Arc23.GENERIC_TARGETS).join(', ')}`,
    'clouds.js: "fargate" in generic.service is not a type of GCP',
    'clouds.js: "null" in generic.service is not a type of AWS',
  ]);
  assert.deepEqual(core.CONCEPTS.cache, Arc23.CONCEPTS.cache);
  assert.deepEqual(core.GENERIC_TARGETS, Arc23.GENERIC_TARGETS);
  assert.equal(core.CONCEPTS['wide-column'].aws, 'rds');
});

test('a change of cloud takes out a technology that only repeats the old product, and nothing else', () => {
  for (const [kind, written, cloud, to] of [
    ['cloudrun', 'Cloud Run', 'aws', 'fargate'],
    ['s3', 'S3', 'gcp', 'storage'],
    ['s3', 'Amazon S3', 'azure', 'blobstorage'],
    ['managedkafka', 'Managed Service for Apache Kafka', 'aws', 'msk'],
  ])
    for (const end of ['\n', '\r\n'])
      assert.equal(
        Arc23.convertCloud(`a = ${kind} "A" "B" "${written}" { // ${written}${end}}`, cloud).src,
        `a = ${to} "A" "B" { // ${written}${end}}`,
      );
  // the name among other words, or written in another way, stays as it is
  for (const written of ['Cloud Run, Java', 'Java on Cloud Run', 'Cloud Run ', 'Fargate Spot'])
    assert.equal(Arc23.convertCloud(`a = cloudrun "A" "" "${written}"`, 'aws').src, `a = fargate "A" "" "${written}"`);
  // a box that does not change keeps it
  assert.equal(Arc23.convertCloud('a = cloudrun "A" "" "Cloud Run"', 'gcp').src, 'a = cloudrun "A" "" "Cloud Run"');
});

test('change anyway keeps the description of a box without technology', () => {
  for (const [before, after] of [
    ['a = queue "A" "Keeps the orders"', 'a = sqs "A" "Keeps the orders"'],
    ['a = queue "A" "Keeps the orders" { // "x"\n}', 'a = sqs "A" "Keeps the orders" { // "x"\n}'],
    ['a = queue "A"  // "x" "y" "z"', 'a = sqs "A"  // "x" "y" "z"'],
  ])
    assert.equal(Arc23.changeAnyway(before, 'a', 'sqs'), after);
});

test('the repeated name of a cloud type is found in any case', () => {
  for (const written of ['cloud run', 'CLOUD RUN'])
    assert.equal(Arc23.convertCloud(`a = cloudrun "A" "" "${written}"`, 'aws').src, 'a = fargate "A" ""');
});

test('service, worker and function: a product of theirs is taken out, another product holds the box', () => {
  for (const [kind, written, cloud, to] of [
    ['service', 'Cloud Run', 'aws', 'fargate'],
    ['service', 'aws fargate', 'gcp', 'cloudrun'],
    ['worker', 'Azure Container Apps', 'azure', 'containerapps'],
    ['function', 'LAMBDA', 'gcp', 'functions'],
    ['function', 'Azure Functions', 'aws', 'lambda'],
  ]) {
    const r = Arc23.convertCloud(`a = ${kind} "A" "B" "${written}"`, cloud);
    assert.deepEqual([r.src, r.changed, r.held], [`a = ${to} "A" "B"`, [{ id: 'a', from: kind, to }], []]);
  }
  for (const [kind, written, to] of [
    ['service', 'GKE', 'fargate'],
    ['service', 'eks', 'fargate'],
    ['worker', 'Amazon SQS', 'fargate'],
    ['function', 'Cloud Run', 'lambda'],
    ['service', 'AWS Lambda', 'fargate'],
  ]) {
    const text = `a = ${kind} "A" "" "${written}"`,
      r = Arc23.convertCloud(text, 'aws');
    assert.deepEqual([r.src, r.changed, r.held], [text, [], [{ id: 'a', from: kind, to, reason: 'technology' }]]);
  }
  // a language, or a name among other words, stays
  for (const written of ['Java', 'Java on GKE', 'Cloud Run, Java'])
    assert.equal(Arc23.convertCloud(`a = service "A" "" "${written}"`, 'aws').src, `a = fargate "A" "" "${written}"`);
});

test('a target of the team that does not come back as the same type is listed as approximate', () => {
  const core = coreWithClouds(
    "module.exports = { concepts: { 'wide-column': { aws: 'dynamodb' }, topic: { azure: 'eventgrid' }," +
      " 'relational-database': { aws: 'aurora' } } }",
  );
  assert.deepEqual(core.warnings, []);
  for (const [kind, cloud, to] of [
    ['bigtable', 'aws', 'dynamodb'],
    ['sns', 'azure', 'eventgrid'],
    ['cloudsql', 'aws', 'aurora'],
    ['rds', 'gcp', 'cloudsql'], // it would come back as aurora
  ])
    assert.deepEqual(convert(kind, cloud, core).approximate, [{ id: 'a', from: kind, to, reason: 'approximate' }]);
  // the lines of the team did not touch these, and they come back
  for (const [kind, cloud] of [
    ['firestore', 'aws'],
    ['dynamodb', 'gcp'],
    ['aurora', 'gcp'],
    ['redshift', 'gcp'],
  ])
    assert.deepEqual(convert(kind, cloud, core).approximate, [], kind);
});

test('every example in the comments of clouds.js changes something when it is written', () => {
  const text = read('clouds.js'),
    examples = text.match(/^ *\/\/ '?[\w-]+'?: \{.*\},$/gm);
  assert.equal(examples.length, 4);
  const results = core =>
    ['gcp', 'aws', 'azure'].flatMap(cloud =>
      [...Object.keys(Arc23.PRODUCTS), ...Object.keys(Arc23.GENERIC_TARGETS)].map(k => convert(k, cloud, core).src),
    );
  const shipped = results(Arc23);
  for (const line of examples) {
    const core = coreWithClouds(text.replace(line, line.replace('//', '')));
    assert.deepEqual(core.warnings, [], line);
    assert.notDeepEqual(results(core), shipped, line);
  }
});

test('a type of clouds.js that is not a text warns and is ignored, in both tables', () => {
  const core = coreWithClouds(
    "module.exports = { concepts: { messaging: { aws: ['sqs'] } }, generic: { queue: { aws: ['sqs'] } } }",
  );
  assert.deepEqual(core.warnings, [
    'clouds.js: "["sqs"]" in concepts.messaging is not a type of AWS',
    'clouds.js: "["sqs"]" in generic.queue is not a type of AWS',
  ]);
  assert.deepEqual(core.CONCEPTS, Arc23.CONCEPTS);
  assert.deepEqual(core.GENERIC_TARGETS, Arc23.GENERIC_TARGETS);
  for (const kind of ['queue', 'pubsub']) assert.equal(convert(kind, 'aws', core).changed[0].to, 'sqs');
});

test('a technology that is exactly the name of the product of destination changes the box and goes away', () => {
  for (const [cloud, targets] of Object.entries({
    gcp: { files: 'storage', database: 'cloudsql', service: 'cloudrun', ai: 'agentplatform' },
    aws: { files: 's3', database: 'rds', service: 'fargate', ai: 'sagemaker' },
    azure: { files: 'blobstorage', database: 'azuresql', service: 'containerapps', ai: 'foundry' },
  }))
    for (const [from, to] of Object.entries(targets)) {
      const { name, fullName = name } = Arc23.PRODUCTS[to];
      for (const written of [name, fullName, name.toUpperCase()])
        for (const end of ['\n', '\r\n']) {
          const r = Arc23.convertCloud(`a = ${from} "A" "B" "${written}" { // ${written}${end}}`, cloud);
          assert.equal(r.src, `a = ${to} "A" "B" { // ${written}${end}}`);
          // nothing to answer nor to check: the person wrote the product
          assert.deepEqual([r.changed, r.approximate, r.held], [[{ id: 'a', from, to }], [], []]);
        }
      // no guess: a variation still waits for an answer, or stays as a language does
      const other = Arc23.convertCloud(`a = ${from} "A" "" "${name} Standard"`, cloud);
      if (from === 'service') assert.equal(other.src, `a = ${to} "A" "" "${name} Standard"`);
      else assert.deepEqual(other.held, [{ id: 'a', from, to, reason: 'technology' }]);
    }
  // the product of another cloud, or another one of the same cloud, still waits
  for (const written of ['S3 Standard', 'Cloud Storage', 'Redshift'])
    assert.equal(Arc23.convertCloud(`a = files "A" "" "${written}"`, 'aws').held.length, 1, written);
  // a box of another cloud that already names its destination does not repeat it either
  assert.equal(Arc23.convertCloud('a = cloudrun "A" "" "AWS Fargate"', 'aws').src, 'a = fargate "A" ""');
});

test('to Cloud-agnostic, each product becomes the generic type of its concept, and the way back says when it is another one', () => {
  const inexact = [];
  for (const cloud of CLOUDS)
    for (const kind of Object.keys(CLOUD_OF[cloud])) {
      const [there] = convert(kind, '').changed,
        [back] = convert(there.to, cloud).changed;
      assert.ok(
        Object.values(Arc23.CONCEPTS).some(c => c[cloud].replace('≈', '') === kind && c.generic === there.to),
        `${kind}: ${there.to}`,
      );
      assert.equal(there.reason, back.to === kind ? undefined : 'back', `${kind} to ${there.to} and back to ${back.to}`);
      assert.deepEqual(Arc23.wayBack(kind), { cloud, kind: back.to });
      if (there.reason) inexact.push(kind);
    }
  for (const kind of ['eks', 'ec2', 'gke', 'vm', 'aks', 'azurevm']) assert.ok(inexact.includes(kind), kind);
  for (const kind of ['fargate', 'cloudrun', 'containerapps', 's3', 'rds', 'sagemaker']) assert.ok(!inexact.includes(kind), kind);
  assert.deepEqual(
    ['eks', 'ec2', 'fargate'].map(k => kindAfter(k, '', 'aws')),
    ['fargate', 'fargate', 'fargate'],
  );
});

test('from a cloud to another by Cloud-agnostic, and from Cloud-agnostic to a cloud and back', () => {
  for (const kind of Object.keys(Arc23.GENERIC_TARGETS))
    for (const cloud of CLOUDS) {
      // a worker runs where a service does
      assert.equal(kindAfter(kind, cloud, ''), kind === 'worker' ? 'service' : kind, `${kind} by ${cloud}`);
      for (const other of CLOUDS) assert.equal(kindAfter(kind, cloud, '', other), kindAfter(kind === 'worker' ? 'service' : kind, other));
    }
  // nothing to change
  for (const kind of [...Object.keys(Arc23.GENERIC_TARGETS), ...NEVER_CHANGE])
    for (const tech of ['', ' "" "Java"', ' "" "S3"']) {
      const text = `a = ${kind} "A"${tech}`;
      assert.deepEqual(Arc23.convertCloud(text, ''), { src: text, changed: [], approximate: [], held: [] });
    }
});

test('to Cloud-agnostic only the type changes: the technology stays, and exactly the name of a product holds the box', () => {
  for (const end of ['\n', '\r\n']) {
    const lines = [
        's = system "S" { // s3',
        '  a = S3 "s3" "Keeps s3" "S3 Standard" // s3',
        '\tb   =   rds "B"',
        '  c = Cloud-Run "C" "" "Java"',
        '  d = eks "D" "" ""',
        '  a -> b "s3" "sqs"',
        '}',
      ],
      expected = [...lines];
    expected[1] = '  a = files "s3" "Keeps s3" "S3 Standard" // s3';
    expected[2] = '\tb   =   database "B"';
    expected[3] = '  c = service "C" "" "Java"';
    expected[4] = '  d = service "D" "" ""';
    const r = Arc23.convertCloud(lines.join(end), '');
    assert.equal(r.src, expected.join(end));
    assert.deepEqual(r.held, []);
    assert.deepEqual(r.approximate, [{ id: 's.d', from: 'eks', to: 'service', reason: 'back' }]);
  }
  // its own product, short or full, in any case, and the one of another cloud
  for (const written of ['S3', 'amazon s3', 'Cloud Storage', 'RDS']) {
    const text = `a = s3 "A" "B" "${written}"`,
      r = Arc23.convertCloud(text, '');
    assert.deepEqual([r.src, r.changed, r.held], [text, [], [{ id: 'a', from: 's3', to: 'files', reason: 'technology' }]]);
    assert.equal(Arc23.changeAnyway(text, 'a', 'files'), 'a = files "A" "B"');
  }
});

test('to Cloud-agnostic, the way back follows the lines of the team', () => {
  const core = coreWithClouds("module.exports = { generic: { service: { gcp: 'gke' } } }");
  assert.deepEqual(convert('gke', '', core).approximate, []);
  assert.deepEqual(convert('cloudrun', '', core).approximate, [{ id: 'a', from: 'cloudrun', to: 'service', reason: 'back' }]);
  assert.deepEqual(core.wayBack('cloudrun'), { cloud: 'gcp', kind: 'gke' });
});
