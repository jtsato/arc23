// Change cloud: the table of what matches what between the clouds, and the rewriting of the types in the text.
(Arc23 => {
  const { CLOUD_LIST, PRODUCTS, parse, warn } = Arc23;

  // one line per neutral concept: its type in each cloud, and the generic type it becomes where there is none.
  // ≈ means close, not the same. A change of cloud never goes straight from a cloud to another: it goes through the concept
  // prettier-ignore
  const CONCEPTS = {
    'load-balancer':       { aws: 'elb',            azure: 'azurelb',          gcp: 'loadbalancer',  generic: 'gateway' },
    'cdn':                 { aws: 'cloudfront',     azure: 'frontdoor',        gcp: 'cdn',           generic: 'gateway' },
    'firewall':            { aws: 'awswaf',         azure: 'azurewaf',         gcp: 'armor',         generic: 'gateway' },
    'api-management':      { aws: 'apigateway',     azure: 'apim',             gcp: 'apigee',        generic: 'gateway' },
    'identity':            { aws: 'cognito',        azure: 'entra',            gcp: 'identity',      generic: 'auth' },
    'containers':          { aws: 'fargate',        azure: 'containerapps',    gcp: 'cloudrun',      generic: 'service' },
    'functions':           { aws: 'lambda',         azure: 'azurefunctions',   gcp: 'functions',     generic: 'function' },
    'kubernetes':          { aws: 'eks',            azure: 'aks',              gcp: 'gke',           generic: 'service' },
    'virtual-machines':    { aws: 'ec2',            azure: 'azurevm',          gcp: 'vm',            generic: 'service' },
    'stream-processing':   { aws: '≈flink',         azure: '≈streamanalytics', gcp: 'dataflow',      generic: 'worker' },
    'relational-database': { aws: 'rds',            azure: 'azuresql',         gcp: 'cloudsql',      generic: 'database' },
    'postgres-database':   { aws: 'aurora',         azure: '≈azuresql',        gcp: 'alloydb',       generic: 'database' },
    'global-database':     { aws: 'auroradsql',     azure: '≈cosmosdb',        gcp: 'spanner',       generic: 'database' },
    'document-database':   { aws: 'dynamodb',       azure: 'cosmosdb',         gcp: 'firestore',     generic: 'nosql' },
    'wide-column':         { aws: '≈dynamodb',      azure: '≈cosmosdb',        gcp: 'bigtable',      generic: 'nosql' },
    'cache':               { aws: 'elasticache',    azure: 'azureredis',       gcp: 'memorystore',   generic: 'cache' },
    'object-storage':      { aws: 's3',             azure: 'blobstorage',      gcp: 'storage',       generic: 'files' },
    'data-warehouse':      { aws: 'redshift',       azure: 'synapse',          gcp: 'bigquery',      generic: 'warehouse' },
    'messaging':           { aws: 'sqs',            azure: 'servicebus',       gcp: 'pubsub',        generic: 'queue' },
    'topic':               { aws: 'sns',            azure: '≈servicebus',      gcp: '≈pubsub',       generic: 'queue' },
    'event-streaming':     { aws: 'msk',            azure: 'eventhubs',        gcp: 'managedkafka',  generic: 'streaming' },
    'event-routing':       { aws: 'eventbridge',    azure: 'eventgrid',        gcp: 'eventarc',      generic: 'queue' },
    'task-queue':          { aws: '≈sqs',           azure: 'queuestorage',     gcp: 'tasks',         generic: 'queue' },
    'scheduler':           { aws: 'eventscheduler', azure: '≈logicapps',       gcp: 'scheduler',     generic: 'worker' },
    'workflows':           { aws: 'stepfunctions',  azure: 'logicapps',        gcp: 'workflows',     generic: 'worker' },
    'secrets':             { aws: 'secretsmanager', azure: 'keyvault',         gcp: 'secrets',       generic: 'auth' },
    'monitoring':          { aws: 'cloudwatch',     azure: 'azuremonitor',     gcp: 'monitoring',    generic: 'service' },
    'build':               { aws: 'codebuild',      azure: 'azuredevops',      gcp: 'build',         generic: 'worker' },
    'container-registry':  { aws: 'ecr',            azure: 'acr',              gcp: 'registry',      generic: 'files' },
    'ai-platform':         { aws: '≈sagemaker',     azure: '≈foundry',         gcp: 'agentplatform', generic: 'ai' },
  };

  // the generic types that a change of cloud converts; the others never change
  // prettier-ignore
  const GENERIC = {
    gateway:   { aws: 'apigateway',  azure: 'apim',           gcp: 'apigee' },
    service:   { aws: 'fargate',     azure: 'containerapps',  gcp: 'cloudrun' },
    worker:    { aws: 'fargate',     azure: 'containerapps',  gcp: 'cloudrun' },
    function:  { aws: 'lambda',      azure: 'azurefunctions', gcp: 'functions' },
    auth:      { aws: 'cognito',     azure: 'entra',          gcp: 'identity' },
    database:  { aws: 'rds',         azure: 'azuresql',       gcp: 'cloudsql' },
    cache:     { aws: 'elasticache', azure: 'azureredis',     gcp: 'memorystore' },
    files:     { aws: 's3',          azure: 'blobstorage',    gcp: 'storage' },
    nosql:     { aws: 'dynamodb',    azure: 'cosmosdb',       gcp: 'firestore' },
    warehouse: { aws: 'redshift',    azure: 'synapse',        gcp: 'bigquery' },
    queue:     { aws: 'sqs',         azure: 'servicebus',     gcp: 'pubsub' },
    streaming: { aws: 'msk',         azure: 'eventhubs',      gcp: 'managedkafka' },
    ai:        { aws: '≈sagemaker',  azure: '≈foundry',       gcp: 'agentplatform' },
  };

  // the clouds that are in every line of the two tables. A cloud with no place there is not offered, and its boxes stay
  const CHANGE_CLOUDS = CLOUD_LIST.filter(({ id }) => [CONCEPTS, GENERIC].every(t => Object.values(t).every(row => row[id]))),
    CLOUD_KINDS = Object.fromEntries(CHANGE_CLOUDS.map(c => [c.id, c.kinds])),
    CLOUD_NAMES = Object.fromEntries(CHANGE_CLOUDS.map(c => [c.id, c.name])),
    CLOUD_IDS = Object.keys(CLOUD_KINDS).join(', ');

  // in these, the technology is often the language, which stays true in any cloud; in the others, it is often a product
  const KEEPS_TECHNOLOGY = ['service', 'worker', 'function'];

  const read = entry => ({ kind: entry.replace('≈', ''), close: entry.startsWith('≈') });

  // the concept of each type of a cloud: the line where it shows without ≈, or the only one where it shows.
  // It comes from the table of the product, so that the file of the team never moves a type to another concept
  const HOME = {};
  for (const [concept, row] of Object.entries(CONCEPTS))
    for (const cloud in CLOUD_KINDS) {
      const { kind, close } = read(row[cloud]);
      if (!HOME[kind] || (HOME[kind].close && !close)) HOME[kind] = { concept, close };
    }

  // ---------- clouds.js, the file of the team: it changes lines of the two tables. A wrong line warns and is ignored
  const CONFIG =
    typeof CLOUDS !== 'undefined'
      ? CLOUDS
      : typeof require === 'function'
        ? (() => {
            try {
              return require('../../clouds.js');
            } catch (e) {
              if (e.code === 'MODULE_NOT_FOUND') return {};
              throw e;
            }
          })()
        : {};

  // the entries of a { }, and a warning for anything else
  const entriesOf = (value, where) => {
    if (value === undefined) return [];
    if (value && typeof value === 'object' && !Array.isArray(value)) return Object.entries(value);
    warn('warning.cloudsGroup', `clouds.js: ${where} must be between { }`, { where });
    return [];
  };

  for (const [name] of entriesOf(CONFIG, 'CLOUDS'))
    if (!['concepts', 'generic'].includes(name))
      warn('warning.cloudsKey', `clouds.js: unknown "${name}" in CLOUDS. Use concepts, generic`, {
        name,
        where: 'CLOUDS',
        known: 'concepts, generic',
      });

  // the lines of a table with the ones of the team over them. In a concept, null says that the cloud has no type for it
  const withTeam = (table, section) => {
    const result = Object.fromEntries(Object.entries(table).map(([name, row]) => [name, { ...row }]));
    for (const [name, row] of entriesOf(CONFIG?.[section], section)) {
      if (!Object.hasOwn(table, name)) {
        if (section === 'concepts')
          warn('warning.cloudsConcept', `clouds.js: unknown concept "${name}". Use a name from src/clouds/equivalences.js`, {
            name,
          });
        else {
          const known = Object.keys(table).join(', ');
          warn('warning.cloudsGeneric', `clouds.js: "${name}" in generic does not change. Use ${known}`, {
            name,
            known,
          });
        }
        continue;
      }
      const where = `${section}.${name}`;
      for (const [cloud, kind] of entriesOf(row, where))
        if (!Object.hasOwn(CLOUD_KINDS, cloud))
          warn('warning.cloudsKey', `clouds.js: unknown "${cloud}" in ${where}. Use ${CLOUD_IDS}`, {
            name: cloud,
            where,
            known: CLOUD_IDS,
          });
        else if (
          (kind === null && section === 'concepts') ||
          (typeof kind === 'string' && Object.hasOwn(CLOUD_KINDS[cloud], kind))
        )
          result[name][cloud] = kind;
        else {
          // what is not a text is shown as it was written
          const value = typeof kind === 'string' ? kind : String(JSON.stringify(kind));
          warn('warning.cloudsType', `clouds.js: "${value}" in ${where} is not a type of ${CLOUD_NAMES[cloud]}`, {
            value,
            where,
            cloud: CLOUD_NAMES[cloud],
          });
        }
    }
    return result;
  };

  const concepts = withTeam(CONCEPTS, 'concepts'),
    generics = withTeam(GENERIC, 'generic');

  // ---------- the rewriting. Only the type of each box changes: the rest of the text stays as it is, line endings too
  const TYPE = /^(\s*[A-Za-z]\w*\s*=\s*)[^\s"]+/,
    setType = (line, kind) => line.replace(TYPE, (_, start) => start + kind);

  // the third text of a box, with the space before it. Without a third one, the description stays
  const removeTechnology = line => line.replace(/^([^"]*"[^"]*"\s+"[^"]*")\s+"[^"]*"/, '$1');

  // whether the text is exactly the name of the product, short or full, in any case
  const isNameOf = (text, kind) => {
    const { name, fullName = name } = PRODUCTS[kind];
    return [name, fullName].some(x => x.toLowerCase() === text.toLowerCase());
  };

  // the cloud of a type, and the type that comes back when its box goes to Cloud-agnostic and then to that cloud again
  const cloudOf = kind => Object.keys(CLOUD_KINDS).find(c => Object.hasOwn(CLOUD_KINDS[c], kind)),
    wayBack = kind => {
      const cloud = cloudOf(kind);
      return { cloud, kind: read(generics[concepts[HOME[kind].concept].generic][cloud]).kind };
    };

  // the type that a type of a cloud becomes in a cloud
  const targetOf = (kind, cloud) => {
    const concept = concepts[HOME[kind].concept],
      entry = concept[cloud];
    return entry === null ? concept.generic : read(entry).kind;
  };

  const parseAnyEnding = src => parse(src.replace(/\r\n/g, '\n'));

  // writes the name of the old product in the technology, before what the person wrote there
  const addProduct = (line, kind) => {
    const product = PRODUCTS[kind].name;
    return line.replace(
      /^([^"]*"[^"]*")(?:(\s+"[^"]*")(?:(\s+)"([^"]*)")?)?/,
      (all, start, description, space, written) => {
        if (written && isNameOf(written, kind)) return all;
        const tech = written ? `${product}, ${written}` : product;
        return `${start}${description ?? ' ""'}${space ?? ' '}"${tech}"`;
      },
    );
  };

  // takes the text and the id of a cloud, such as 'gcp', or '' for Cloud-agnostic, where each product becomes its generic
  // type. Returns the new text and the boxes, by their full name:
  //   changed: { id, from, to }, with reason 'approximate', 'generic' or 'back' when the person should check it. 'back' is of
  //   Cloud-agnostic: the box would come back to its cloud as another type
  //   approximate: the ones of changed that have a reason
  //   held: { id, from, to, reason: 'technology' }, not changed because of what the person wrote
  function convertCloud(src, cloud) {
    const lines = src.split('\n'),
      changed = [],
      held = [];
    for (const { id, kind: from, ownTech, lineIndex } of parseAnyEnding(src).nodes.values()) {
      if (!cloud) {
        // only the type changes. What the person wrote stays, and the name of a product holds the box
        if (!Object.hasOwn(HOME, from)) continue;
        const to = concepts[HOME[from].concept].generic;
        if (Object.keys(PRODUCTS).some(kind => isNameOf(ownTech, kind))) {
          held.push({ id, from, to, reason: 'technology' });
          continue;
        }
        lines[lineIndex] = setType(lines[lineIndex], to);
        changed.push({ id, from, to, ...(wayBack(from).kind !== from && { reason: 'back' }) });
        continue;
      }
      if (Object.hasOwn(CLOUD_KINDS[cloud], from)) continue;
      let to,
        reason,
        generic = false,
        repeated = false; // the technology only says the name of the product that the box was, or of the one it becomes
      if (Object.hasOwn(generics, from)) {
        const target = read(generics[from][cloud]);
        to = target.kind;
        // the person already wrote the name of the product that the box becomes: there is nothing to ask or to check
        const named = isNameOf(ownTech, to);
        repeated = named;
        let holds = !!ownTech && !named;
        if (holds && KEEPS_TECHNOLOGY.includes(from)) {
          // a product of this generic type, in any cloud, goes away; any other product holds the box; a language stays
          repeated = Object.values(generics[from]).some(entry => isNameOf(ownTech, read(entry).kind));
          holds = !repeated && Object.keys(PRODUCTS).some(kind => isNameOf(ownTech, kind));
        }
        if (holds) {
          held.push({ id, from, to, reason: 'technology' });
          continue;
        }
        if (target.close && !named) reason = 'approximate';
      } else if (Object.hasOwn(HOME, from)) {
        const { concept, close } = HOME[from],
          entry = concepts[concept][cloud];
        generic = entry === null;
        to = targetOf(from, cloud);
        if (generic) reason = 'generic';
        else {
          repeated = isNameOf(ownTech, from) || isNameOf(ownTech, to);
          // ≈ in the table, or a line of the team that does not lead back to the same type
          if (close || read(entry).close || targetOf(to, cloudOf(from)) !== from) reason = 'approximate';
        }
      } else continue;
      const line = setType(lines[lineIndex], to);
      lines[lineIndex] = generic ? addProduct(line, from) : repeated ? removeTechnology(line) : line;
      changed.push({ id, from, to, ...(reason && { reason }) });
    }
    return { src: lines.join('\n'), changed, approximate: changed.filter(c => c.reason), held };
  }

  // for a box that was held: the new type, without the technology, which named another product. Keep does nothing
  function changeAnyway(src, id, to) {
    const n = parseAnyEnding(src).nodes.get(id);
    if (!n) return src;
    const lines = src.split('\n');
    lines[n.lineIndex] = removeTechnology(setType(lines[n.lineIndex], to));
    return lines.join('\n');
  }

  Object.assign(Arc23, { CHANGE_CLOUDS, CONCEPTS: concepts, GENERIC_TARGETS: generics, convertCloud, changeAnyway, wayBack });
})(typeof module === 'object' ? require('../namespace.js') : (globalThis.Arc23 ??= {}));
