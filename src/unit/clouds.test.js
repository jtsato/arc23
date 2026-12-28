const test = require('node:test'),
  assert = require('node:assert'),
  fs = require('node:fs'),
  path = require('node:path'),
  { spawnSync } = require('node:child_process'),
  { Arc23, read, kindsOf, copyOfTool, CLOUDS, convert } = require('./helpers.js');

test('repeating the GCP product in the technology does not duplicate it', () => {
  const t = x => Arc23.parse(`a = cloudrun "A" "" "${x}"`).nodes.get('a').tech;
  assert.equal(t('Cloud Run'), 'Cloud Run');
  assert.equal(t('Java'), 'Cloud Run, Java');
});

// the AWS and Azure types: [type, the GCP type it is like, product name, full name]
const CLOUD_TYPES = {
  AWS: [
    ['elb', 'loadbalancer', 'Elastic Load Balancing', 'Elastic Load Balancing'],
    ['cloudfront', 'cdn', 'CloudFront', 'Amazon CloudFront'],
    ['awswaf', 'armor', 'AWS WAF', 'AWS WAF'],
    ['apigateway', 'apigee', 'Amazon API Gateway', 'Amazon API Gateway'],
    ['cognito', 'identity', 'Cognito', 'Amazon Cognito'],
    ['fargate', 'cloudrun', 'Fargate', 'AWS Fargate'],
    ['lambda', 'functions', 'Lambda', 'AWS Lambda'],
    ['eks', 'gke', 'EKS', 'Amazon EKS'],
    ['ec2', 'vm', 'EC2', 'Amazon EC2'],
    ['flink', 'dataflow', 'Managed Flink', 'Managed Service for Apache Flink'],
    ['rds', 'cloudsql', 'RDS', 'Amazon RDS'],
    ['aurora', 'alloydb', 'Aurora', 'Amazon Aurora'],
    ['auroradsql', 'spanner', 'Aurora DSQL', 'Amazon Aurora DSQL'],
    ['dynamodb', 'firestore', 'DynamoDB', 'Amazon DynamoDB'],
    ['elasticache', 'memorystore', 'ElastiCache', 'Amazon ElastiCache'],
    ['s3', 'storage', 'S3', 'Amazon S3'],
    ['redshift', 'bigquery', 'Redshift', 'Amazon Redshift'],
    ['sns', 'pubsub', 'SNS', 'Amazon SNS'],
    ['msk', 'managedkafka', 'MSK', 'Amazon MSK'],
    ['eventbridge', 'eventarc', 'EventBridge', 'Amazon EventBridge'],
    ['sqs', 'pubsub', 'SQS', 'Amazon SQS'],
    ['eventscheduler', 'scheduler', 'EventBridge Scheduler', 'Amazon EventBridge Scheduler'],
    ['stepfunctions', 'workflows', 'Step Functions', 'AWS Step Functions'],
    ['secretsmanager', 'secrets', 'Secrets Manager', 'AWS Secrets Manager'],
    ['cloudwatch', 'monitoring', 'CloudWatch', 'Amazon CloudWatch'],
    ['codebuild', 'build', 'CodeBuild', 'AWS CodeBuild'],
    ['ecr', 'registry', 'ECR', 'Amazon ECR'],
    ['sagemaker', 'agentplatform', 'SageMaker AI', 'Amazon SageMaker AI'],
  ],
  AZURE: [
    ['azurelb', 'loadbalancer', 'Azure Load Balancer', 'Azure Load Balancer'],
    ['frontdoor', 'cdn', 'Azure Front Door', 'Azure Front Door'],
    ['azurewaf', 'armor', 'Azure WAF', 'Azure Web Application Firewall'],
    ['apim', 'apigee', 'Azure API Management', 'Azure API Management'],
    ['entra', 'identity', 'Entra External ID', 'Microsoft Entra External ID'],
    ['containerapps', 'cloudrun', 'Container Apps', 'Azure Container Apps'],
    ['azurefunctions', 'functions', 'Azure Functions', 'Azure Functions'],
    ['aks', 'gke', 'AKS', 'Azure Kubernetes Service'],
    ['azurevm', 'vm', 'Azure Virtual Machines', 'Azure Virtual Machines'],
    ['streamanalytics', 'dataflow', 'Azure Stream Analytics', 'Azure Stream Analytics'],
    ['azuresql', 'cloudsql', 'Azure SQL', 'Azure SQL Database'],
    ['cosmosdb', 'firestore', 'Cosmos DB', 'Azure Cosmos DB'],
    ['azureredis', 'memorystore', 'Azure Managed Redis', 'Azure Managed Redis'],
    ['blobstorage', 'storage', 'Blob Storage', 'Azure Blob Storage'],
    ['synapse', 'bigquery', 'Synapse', 'Azure Synapse Analytics'],
    ['servicebus', 'pubsub', 'Service Bus', 'Azure Service Bus'],
    ['eventhubs', 'managedkafka', 'Event Hubs', 'Azure Event Hubs'],
    ['eventgrid', 'eventarc', 'Event Grid', 'Azure Event Grid'],
    ['queuestorage', 'tasks', 'Azure Queue Storage', 'Azure Queue Storage'],
    ['logicapps', 'workflows', 'Logic Apps', 'Azure Logic Apps'],
    ['keyvault', 'secrets', 'Key Vault', 'Azure Key Vault'],
    ['azuremonitor', 'monitoring', 'Azure Monitor', 'Azure Monitor'],
    ['azuredevops', 'build', 'Azure DevOps', 'Azure DevOps'],
    ['acr', 'registry', 'Azure Container Registry', 'Azure Container Registry'],
    ['foundry', 'agentplatform', 'Microsoft Foundry', 'Microsoft Foundry'],
  ],
};

const boxOf = (kind, tech) => Arc23.parse(`a = ${kind} "A" ""${tech ? ` "${tech}"` : ''}`).nodes.get('a');

test('no type name repeats between GCP, AWS, Azure, the generic types and the other accepted names', () => {
  const generic = [...read('src/editor/page.js').match(/KIND_NAMES = \{([^}]+)\}/)[1].matchAll(/^\s*(\w+):/gm)];
  const all = [
    ...Arc23.CLOUD_LIST.flatMap(c => Object.keys(c.kinds)),
    ...generic.map(m => m[1]),
    ...Object.keys(Arc23.KIND_ALIASES),
  ];
  assert.deepEqual(
    all.filter((k, i) => all.indexOf(k) !== i),
    [],
  );
});

test('the AWS and Azure types have the role, the icon and the shape of the GCP type they are like', () => {
  for (const [cloud, types] of Object.entries(CLOUD_TYPES)) {
    assert.deepEqual(
      Object.keys(kindsOf(cloud.toLowerCase())),
      types.map(t => t[0]),
    );
    for (const [kind, like, name, full] of types) {
      assert.equal(boxOf(kind).kind, kind);
      assert.deepEqual([Arc23.PRODUCTS[kind].name, Arc23.PRODUCTS[kind].fullName], [name, full], kind);
      assert.equal(Arc23.KIND_ROLES[kind], Arc23.KIND_ROLES[like], kind);
      assert.equal(Arc23.ICONS[kind], Arc23.ICONS[like], kind);
      assert.equal(Arc23.shapeOf(kind), Arc23.shapeOf(like), kind);
    }
  }
});

test('the product name of an AWS or Azure type goes to the technology once, written short, full or not at all', () => {
  for (const [kind, , name, full] of Object.values(CLOUD_TYPES).flat()) {
    assert.equal(boxOf(kind).tech, name);
    assert.equal(boxOf(kind, name).tech, name);
    assert.equal(boxOf(kind, full).tech, name);
    assert.equal(boxOf(kind, 'Java').tech, `${name}, Java`);
    assert.equal(boxOf(kind, 'Java').ownTech, 'Java');
  }
});

test('changing the icon, the role and the shape of a type of a cloud changes no other type', () => {
  // what each type is, and its images in Sketch and in C4
  const catalog = core =>
    Object.fromEntries(
      Object.keys(core.KINDS).map(k => {
        const M = core.parse(`a = ${k} "A"`);
        return [k, [core.KIND_ROLES[k], core.ICONS[k], core.shapeOf(k), core.renderSvg(M, ''), core.renderSvg(M, '', 'auto', 'c4')]];
      }),
    );
  const before = catalog(Arc23);
  // in each cloud, two types that are like the ones of the others
  for (const [cloud, kinds] of Object.entries({ gcp: ['cloudrun', 'pubsub'], aws: ['fargate', 'sqs'], azure: ['containerapps', 'servicebus'] }))
    for (const kind of kinds) {
      const d = copyOfTool(edit =>
          edit(`src/clouds/${cloud}.js`, t =>
            t.replace(
              new RegExp(`(\\b${kind}: \\{ name: '[^']+'), role: '\\w+', icon: '[\\w-]+', shape: '\\w+'`),
              "$1, role: 'people', icon: 'clock', shape: 'folder'",
            ),
          ),
        ),
        after = catalog(require(path.join(d, 'src/index.js')));
      assert.deepEqual(after[kind].slice(0, 3), ['people', Arc23.DRAWINGS.clock, 'folder']);
      assert.deepEqual(
        Object.keys(before).filter(k => JSON.stringify(after[k]) !== JSON.stringify(before[k])),
        [kind],
      );
    }
});

// a cloud that does not exist, as whoever adds one would write it
const NIMBUS = `(Arc23 => {
  (Arc23.CLOUD_LIST ??= []).push({
    id: 'nimbus',
    name: 'Nimbus',
    fullName: 'Nimbus Cloud',
    manualName: 'Nimbus Cloud',
    place: 4,
    toolbar: ['nimbusrun', 'nimbusdb'],
    kinds: {
      nimbusrun: { name: 'Nimbus Run', role: 'compute', icon: 'gear', shape: 'service', like: 'cloudrun' },
      nimbusdb: { name: 'Nimbus DB', role: 'data', icon: 'cylinder', shape: 'database', fullName: 'Nimbus Database', like: 'database' },
    },
    aliases: { nimbusdatabase: 'nimbusdb' },
  });
})(typeof module === 'object' ? require('../namespace.js') : (globalThis.Arc23 ??= {}));
`;

test('a new cloud needs only its file and its line in the page and in the list of Node', () => {
  const d = copyOfTool((edit, folder) => {
      fs.writeFileSync(path.join(folder, 'src/clouds/nimbus.js'), NIMBUS);
      edit('editor.html', t => t.replace(/( *<script src="src\/clouds\/)azure(\.js"><\/script>\r?\n)/, '$&$1nimbus$2'));
      edit('src/index.js', t => t.replace("'clouds/azure',", "$& 'clouds/nimbus',"));
    }),
    file = path.join(d, 'm.arc'),
    run = (...a) => spawnSync('node', [path.join(d, 'cli.js'), file, ...a], { encoding: 'utf8' });
  assert.match(fs.readFileSync(path.join(d, 'editor.html'), 'utf8'), /clouds\/nimbus\.js/);
  fs.writeFileSync(file, 'a = nimbusrun "A"\nb = nimbus-database "B" "" "Nimbus Database"\nc = sqs "C"\na -> b\na --> c');
  // the language and the command line
  const { status, stdout, stderr } = run('--json');
  assert.equal(status, 0, stderr);
  assert.equal(stderr, '');
  for (const text of ['nimbusrun', 'nimbusdb', 'Nimbus Run', 'Nimbus DB']) assert.ok(stdout.includes(`"${text}"`), text);
  for (const [style, texts] of [
    ['sketch', ['Nimbus Run', 'Nimbus DB', 'Compute', 'Data']],
    ['c4', ['Nimbus Run', 'Nimbus DB']],
  ]) {
    const out = path.join(d, style),
      r = run(out, '--style', style);
    assert.equal(r.status, 0, r.stderr);
    const svg = fs.readFileSync(path.join(out, 'overview.svg'), 'utf8');
    for (const text of texts) assert.ok(svg.includes(text), `${style}: ${text}`);
  }
  // the manuals
  assert.equal(spawnSync('node', ['manual.js'], { cwd: d }).status, 0);
  assert.match(fs.readFileSync(path.join(d, 'LANGUAGE.md'), 'utf8'), /### Nimbus Cloud\n[\s\S]*\| `nimbusrun` \| Nimbus Run \| Compute \|/);
  assert.match(fs.readFileSync(path.join(d, 'LANGUAGE-AI.md'), 'utf8'), /^- fargate, containerapps, cloudrun, nimbusrun: /m);
  // the other clouds stay as they were, and Change cloud, which has no place for this one, leaves its boxes alone
  const core = require(path.join(d, 'src/index.js'));
  for (const { id } of Arc23.CLOUD_LIST) assert.deepEqual(core.CLOUD_LIST.find(c => c.id === id), Arc23.CLOUD_LIST.find(c => c.id === id));
  assert.deepEqual(core.warnings, []);
  assert.deepEqual(core.CHANGE_CLOUDS.map(c => c.id), CLOUDS);
  assert.deepEqual(convert('nimbusrun', 'aws', core).changed, []);
  assert.equal(convert('pubsub', 'aws', core).changed[0].to, 'sqs');
});

test('managedkafka, nosql and warehouse: technology, role, icon and shape', () => {
  assert.equal(boxOf('managedkafka').tech, 'Managed Kafka');
  assert.equal(boxOf('managedkafka', 'Managed Kafka').tech, 'Managed Kafka');
  assert.equal(boxOf('managedkafka', 'Managed Service for Apache Kafka').tech, 'Managed Kafka');
  assert.equal(Arc23.KIND_ROLES.managedkafka, Arc23.KIND_ROLES.streaming);
  assert.equal(Arc23.ICONS.managedkafka, Arc23.ICONS.streaming);
  assert.equal(Arc23.shapeOf('managedkafka'), Arc23.shapeOf('streaming'));
  for (const kind of ['nosql', 'warehouse']) {
    assert.equal(boxOf(kind).tech, '');
    assert.equal(Arc23.KIND_ROLES[kind], 'data');
    assert.equal(Arc23.shapeOf(kind), 'database');
    assert.equal(Object.values(Arc23.ICONS).filter(i => i === Arc23.ICONS[kind]).length, 1);
  }
  assert.notDeepEqual(Arc23.ICONS.nosql, Arc23.ICONS.warehouse);
});

test('GKE is known also by its full name: the technology says it once, and a generic type that names it is not converted', () => {
  assert.equal(boxOf('gke', 'Google Kubernetes Engine').tech, 'GKE');
  const src = 'a = service "A" "B" "Google Kubernetes Engine"\n',
    r = Arc23.convertCloud(src, 'aws');
  assert.equal(r.src, src);
  assert.deepEqual(
    r.held.map(h => h.reason),
    ['technology'],
  );
});

test('the clouds go from the most to the least used, also in the manuals', () => {
  assert.deepEqual(Arc23.CLOUD_LIST.map(c => c.name), ['AWS', 'Azure', 'GCP']);
  assert.deepEqual(read('LANGUAGE.md').match(/^### .*/gm).slice(0, 5), [
    '### Cloud-agnostic',
    '### Inside a service',
    ...Arc23.CLOUD_LIST.map(c => '### ' + c.manualName),
  ]);
  const short = read('LANGUAGE-AI.md');
  assert.match(short, /^Cloud-agnostic:$/m);
  assert.match(short, /AWS first, then the Azure and GCP equivalents/);
  assert.match(short, /^- s3, blobstorage, storage: /m);
});
