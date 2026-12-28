// Change cloud: the table of what matches what between the clouds, and the rewriting of the types in the text.
(Arc23 => {
  const { CLOUD_LIST, PRODUCTS, parse, warn } = Arc23;

  // one line per neutral concept: its type in each cloud, and the generic type it becomes where there is none.
  // ≈ means close, not the same. A change of cloud never goes straight from a cloud to another: it goes through the concept
  // prettier-ignore
  const CONCEPTS = {
    'load-balancer':       { gcp: 'loadbalancer',  aws: 'elb',            azure: 'azurelb',          generic: 'gateway' },
    'cdn':                 { gcp: 'cdn',           aws: 'cloudfront',     azure: 'frontdoor',        generic: 'gateway' },
    'firewall':            { gcp: 'armor',         aws: 'awswaf',         azure: 'azurewaf',         generic: 'gateway' },
    'api-management':      { gcp: 'apigee',        aws: 'apigateway',     azure: 'apim',             generic: 'gateway' },
    'identity':            { gcp: 'identity',      aws: 'cognito',        azure: 'entra',            generic: 'auth' },
    'containers':          { gcp: 'cloudrun',      aws: 'fargate',        azure: 'containerapps',    generic: 'service' },
    'functions':           { gcp: 'functions',     aws: 'lambda',         azure: 'azurefunctions',   generic: 'function' },
    'kubernetes':          { gcp: 'gke',           aws: 'eks',            azure: 'aks',              generic: 'service' },
    'virtual-machines':    { gcp: 'vm',            aws: 'ec2',            azure: 'azurevm',          generic: 'service' },
    'stream-processing':   { gcp: 'dataflow',      aws: '≈flink',         azure: '≈streamanalytics', generic: 'worker' },
    'relational-database': { gcp: 'cloudsql',      aws: 'rds',            azure: 'azuresql',         generic: 'database' },
    'postgres-database':   { gcp: 'alloydb',       aws: 'aurora',         azure: '≈azuresql',        generic: 'database' },
    'global-database':     { gcp: 'spanner',       aws: 'auroradsql',     azure: '≈cosmosdb',        generic: 'database' },
    'document-database':   { gcp: 'firestore',     aws: 'dynamodb',       azure: 'cosmosdb',         generic: 'nosql' },
    'wide-column':         { gcp: 'bigtable',      aws: '≈dynamodb',      azure: '≈cosmosdb',        generic: 'nosql' },
    'cache':               { gcp: 'memorystore',   aws: 'elasticache',    azure: 'azureredis',       generic: 'cache' },
    'object-storage':      { gcp: 'storage',       aws: 's3',             azure: 'blobstorage',      generic: 'files' },
    'data-warehouse':      { gcp: 'bigquery',      aws: 'redshift',       azure: 'synapse',          generic: 'warehouse' },
    'messaging':           { gcp: 'pubsub',        aws: 'sqs',            azure: 'servicebus',       generic: 'queue' },
    'topic':               { gcp: '≈pubsub',       aws: 'sns',            azure: '≈servicebus',      generic: 'queue' },
    'event-streaming':     { gcp: 'managedkafka',  aws: 'msk',            azure: 'eventhubs',        generic: 'streaming' },
    'event-routing':       { gcp: 'eventarc',      aws: 'eventbridge',    azure: 'eventgrid',        generic: 'queue' },
    'task-queue':          { gcp: 'tasks',         aws: '≈sqs',           azure: 'queuestorage',     generic: 'queue' },
    'scheduler':           { gcp: 'scheduler',     aws: 'eventscheduler', azure: '≈logicapps',       generic: 'worker' },
    'workflows':           { gcp: 'workflows',     aws: 'stepfunctions',  azure: 'logicapps',        generic: 'worker' },
    'secrets':             { gcp: 'secrets',       aws: 'secretsmanager', azure: 'keyvault',         generic: 'auth' },
    'monitoring':          { gcp: 'monitoring',    aws: 'cloudwatch',     azure: 'azuremonitor',     generic: 'service' },
    'build':               { gcp: 'build',         aws: 'codebuild',      azure: 'azuredevops',      generic: 'worker' },
    'container-registry':  { gcp: 'registry',      aws: 'ecr',            azure: 'acr',              generic: 'files' },
    'ai-platform':         { gcp: 'agentplatform', aws: '≈sagemaker',     azure: '≈foundry',         generic: 'ai' },
  };

  // the generic types that a change of cloud converts; the others never change
  // prettier-ignore
  const GENERIC = {
    gateway:   { gcp: 'apigee',        aws: 'apigateway',  azure: 'apim' },
    service:   { gcp: 'cloudrun',      aws: 'fargate',     azure: 'containerapps' },
    worker:    { gcp: 'cloudrun',      aws: 'fargate',     azure: 'containerapps' },
    function:  { gcp: 'functions',     aws: 'lambda',      azure: 'azurefunctions' },
    auth:      { gcp: 'identity',      aws: 'cognito',     azure: 'entra' },
    database:  { gcp: 'cloudsql',      aws: 'rds',         azure: 'azuresql' },
    cache:     { gcp: 'memorystore',   aws: 'elasticache', azure: 'azureredis' },
    files:     { gcp: 'storage',       aws: 's3',          azure: 'blobstorage' },
    nosql:     { gcp: 'firestore',     aws: 'dynamodb',    azure: 'cosmosdb' },
    warehouse: { gcp: 'bigquery',      aws: 'redshift',    azure: 'synapse' },
    queue:     { gcp: 'pubsub',        aws: 'sqs',         azure: 'servicebus' },
    streaming: { gcp: 'managedkafka',  aws: 'msk',         azure: 'eventhubs' },
    ai:        { gcp: 'agentplatform', aws: '≈sagemaker',  azure: '≈foundry' },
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

  // takes the text and the id of a cloud, such as 'gcp'. Returns the new text and the boxes, by their full name:
  //   changed: { id, from, to }, with reason 'approximate' or 'generic' when the person should check it
  //   approximate: the ones of changed that have a reason
  //   held: { id, from, to, reason: 'technology' }, not changed because of what the person wrote
  function convertCloud(src, cloud) {
    const lines = src.split('\n'),
      changed = [],
      held = [];
    for (const { id, kind: from, ownTech, lineIndex } of parseAnyEnding(src).nodes.values()) {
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
          const back = Object.keys(CLOUD_KINDS).find(c => Object.hasOwn(CLOUD_KINDS[c], from));
          if (close || read(entry).close || targetOf(to, back) !== from) reason = 'approximate';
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

  Object.assign(Arc23, { CHANGE_CLOUDS, CONCEPTS: concepts, GENERIC_TARGETS: generics, convertCloud, changeAnyway });
})(typeof module === 'object' ? require('../namespace.js') : (globalThis.Arc23 ??= {}));
