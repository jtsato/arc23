// The words, kinds and templates of the models, for the manuals, which manual.js writes, and for the autocomplete. What each
// one is for is a text of the languages of the screen, in the folder locales: word., about. and template., and its name here.
(Arc23 => {
  const { PRODUCTS } = Arc23;

  // write: how the word is written; where: at the start of a line, or the place in a line where it fits
  const words = [
    ['title', 'title "Store"', 'start'],
    ['=', 'api = cloudrun "Orders"', 'name'],
    ['{', 'store = system "Store" {', 'box'],
    ['}', '}', 'start'],
    ['->', 'api -> db "Reads from"', 'link'],
    ['-->', 'api --> events "Publishes to"', 'link'],
    ['above', 'cache above db', 'hint'],
    ['below', 'db below api', 'hint'],
    ['left-of', 'api left-of db', 'hint'],
    ['right-of', 'db right-of api', 'hint'],
    ['own-column', 'db below cache own-column', 'after-hint'],
    ['own-row', 'db right-of cache own-row', 'after-hint'],
    ['direction', 'direction horizontal', 'start'],
    ['horizontal', 'direction horizontal', 'direction'],
    ['vertical', 'direction vertical', 'direction'],
    ['metadata', 'metadata {', 'start'],
    ['domain', 'payments = domain "Payments" {', 'box'],
    ['systems', 'systems: bank, cards', 'domain'],
    ['//', '// a note', 'start'],
  ].map(([word, write, where]) => ({ word, write, where }));

  // The generic kinds and those of GCP: a name and a title for the example of one line. A kind of another cloud says in its
  // file, in "like", which one of these it is used like: it borrows from it this example and the description, and nothing else
  const kinds = Object.fromEntries(
    [
      ['person', 'customer', 'Customer'],
      ['staff', 'agent', 'Support Agent'],
      ['system', 'store', 'Online Store'],
      ['web', 'site', 'Web App'],
      ['mobile', 'app', 'Mobile App'],
      ['gateway', 'gateway', 'API Gateway'],
      ['service', 'orders', 'Order Service'],
      ['component', 'mailer', 'Mailer'],
      ['api', 'api', 'Order API'],
      ['rules', 'checkout', 'Checkout'],
      ['repository', 'repo', 'Order Repository'],
      ['publisher', 'events', 'Event Publisher'],
      ['integration', 'client', 'Payment Client'],
      ['function', 'resize', 'Resize Image'],
      ['worker', 'sender', 'Email Sender'],
      ['auth', 'iam', 'Sign-in'],
      ['database', 'db', 'Order Database'],
      ['nosql', 'catalog', 'Catalog'],
      ['warehouse', 'sales', 'Sales Analytics'],
      ['cache', 'cache', 'Session Cache'],
      ['files', 'docs', 'Documents'],
      ['queue', 'jobs', 'Job Queue'],
      ['streaming', 'clicks', 'Click Stream'],
      ['external', 'bank', 'Bank'],
      ['ai', 'model', 'Language Model'],
      ['loadbalancer', 'lb', 'Load Balancer'],
      ['cdn', 'cdn', 'Content Delivery'],
      ['armor', 'waf', 'Firewall'],
      ['apigee', 'apis', 'API Management'],
      ['identity', 'login', 'Customer Sign-in'],
      ['cloudrun', 'orders', 'Order Service'],
      ['functions', 'resize', 'Resize Image'],
      ['gke', 'cluster', 'Cluster'],
      ['vm', 'server', 'Server'],
      ['dataflow', 'pipeline', 'Data Pipeline'],
      ['cloudsql', 'db', 'Order Database'],
      ['alloydb', 'db', 'Order Database'],
      ['spanner', 'ledger', 'Ledger'],
      ['firestore', 'catalog', 'Catalog'],
      ['bigtable', 'metrics', 'Metrics'],
      ['memorystore', 'cache', 'Session Cache'],
      ['storage', 'docs', 'Documents'],
      ['bigquery', 'sales', 'Sales Analytics'],
      ['pubsub', 'events', 'Order Events'],
      ['eventarc', 'router', 'Event Router'],
      ['tasks', 'jobs', 'Job Queue'],
      ['scheduler', 'nightly', 'Nightly Job'],
      ['workflows', 'flow', 'Order Flow'],
      ['secrets', 'vault', 'Secrets'],
      ['monitoring', 'logs', 'Monitoring'],
      ['build', 'pipeline', 'Build Pipeline'],
      ['registry', 'images', 'Image Registry'],
      ['agentplatform', 'agents', 'AI Agents'],
      ['managedkafka', 'kafka', 'Event Stream'],
    ].map(([kind, name, title]) => [kind, { name, title }]),
  );
  const describedAs = k => PRODUCTS[k]?.like || k,
    kindInfo = k => kinds[describedAs(k)];

  // whole blocks of text. The texts between quotes are the ones to be changed
  const templates = [
    [
      'sys',
      'store = system "System" {\n  api = service "Service"\n  db = database "Database"\n\n  api -> db "Reads and writes in the" "JDBC"\n}',
    ],
    ['svc', 'api = service "Service" "What it does" "Technology"'],
    ['link', 'from -> to "Sentence that links the two" "Protocol"'],
    ['metadata', 'metadata {\n  owner: "Team"\n}'],
  ].map(([name, text]) => ({ name, text }));

  Object.assign(Arc23, { REFERENCE: { words, kinds, templates, describedAs, kindInfo } });
})(typeof module === 'object' ? require('../namespace.js') : (globalThis.Arc23 ??= {}));
