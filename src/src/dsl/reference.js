// The words, kinds and templates of the language, with what each one is for, in both languages of the screen.
// The manuals are written from here by manual.js, and the editor can load it too.
(Arc23 => {
  const { PRODUCTS } = Arc23;

  // write: how the word is written; where: at the start of a line, or the place in a line where it fits
  const words = [
    ['title', 'title "Store"', 'start', 'The name of the diagram', 'O nome do diagrama'],
    ['=', 'api = cloudrun "Orders"', 'name', 'Declares a box: name = type "Title"', 'Declara uma caixa: nome = tipo "Título"'],
    ['{', 'store = system "Store" {', 'box', 'Opens a box that has something inside, at the end of its line', 'Abre uma caixa com algo dentro, no fim da linha dela'],
    ['}', '}', 'start', 'Closes a box or a metadata block, alone on its line', 'Fecha uma caixa ou um bloco metadata, sozinho na linha'],
    ['->', 'api -> db "Reads from"', 'link', 'A direct call', 'Uma chamada direta'],
    ['-->', 'api --> events "Publishes to"', 'link', 'An asynchronous message, drawn dashed', 'Uma mensagem assíncrona, tracejada'],
    ['above', 'cache above db', 'hint', 'Places a box above another', 'Põe uma caixa acima de outra'],
    ['below', 'db below api', 'hint', 'Places a box below another', 'Põe uma caixa abaixo de outra'],
    ['left-of', 'api left-of db', 'hint', 'Places a box to the left of another', 'Põe uma caixa à esquerda de outra'],
    ['right-of', 'db right-of api', 'hint', 'Places a box to the right of another', 'Põe uma caixa à direita de outra'],
    ['own-column', 'db below cache own-column', 'after-hint', 'With above or below: in a column of its own', 'Com above ou below: em uma coluna só dela'],
    ['own-row', 'db right-of cache own-row', 'after-hint', 'With left-of or right-of: in a row of its own', 'Com left-of ou right-of: em uma linha só dela'],
    ['direction', 'direction horizontal', 'start', 'The direction of this level', 'A direção deste nível'],
    ['horizontal', 'direction horizontal', 'direction', 'Boxes follow from left to right', 'As caixas seguem da esquerda para a direita'],
    ['vertical', 'direction vertical', 'direction', 'Boxes follow from top to bottom', 'As caixas seguem de cima para baixo'],
    ['metadata', 'metadata {', 'start', 'Free information about a box; it does not change the drawing', 'Informações livres de uma caixa; não mudam o desenho'],
    ['//', '// a note', 'start', 'A comment, up to the end of the line', 'Um comentário, até o fim da linha'],
  ].map(([word, write, where, en, pt]) => ({ word, write, where, about: { en, pt } }));

  // The generic kinds and those of GCP: when to use each one, and a name and a title for the example of one line. A kind of
  // another cloud says in its file, in "like", which one of these it is used like
  const kinds = Object.fromEntries(
    [
      ['person', 'customer', 'Customer', 'someone who uses the system', 'alguém que usa o sistema'],
      ['system', 'store', 'Online Store', 'a whole product or application of yours', 'um produto ou aplicação inteira sua'],
      ['web', 'site', 'Web App', 'an application that runs in the browser', 'uma aplicação que roda no navegador'],
      ['mobile', 'app', 'Mobile App', 'an application for phones', 'um aplicativo de celular'],
      ['gateway', 'gateway', 'API Gateway', 'the single entry that routes requests', 'a entrada única que encaminha os pedidos'],
      ['service', 'orders', 'Order Service', 'a backend program that answers requests', 'um programa de servidor que responde a pedidos'],
      ['component', 'mailer', 'Mailer', 'a part inside a service', 'uma parte dentro de um serviço'],
      ['api', 'api', 'Order API', 'the endpoints a service offers', 'os endpoints que um serviço oferece'],
      ['rules', 'checkout', 'Checkout', 'the business rules inside a service', 'as regras de negócio de um serviço'],
      ['repository', 'repo', 'Order Repository', 'the data access code of a service', 'o código de acesso a dados de um serviço'],
      ['publisher', 'events', 'Event Publisher', 'the part of a service that sends messages', 'a parte do serviço que envia mensagens'],
      ['integration', 'client', 'Payment Client', 'the part of a service that calls another system', 'a parte do serviço que chama outro sistema'],
      ['function', 'resize', 'Resize Image', 'a small function run by an event', 'uma função pequena disparada por um evento'],
      ['worker', 'sender', 'Email Sender', 'a program that works in the background', 'um programa que trabalha em segundo plano'],
      ['auth', 'iam', 'Sign-in', 'sign-in and access control', 'login e controle de acesso'],
      ['database', 'db', 'Order Database', 'a relational or general database', 'um banco relacional ou de uso geral'],
      ['nosql', 'catalog', 'Catalog', 'a database of documents or keys', 'um banco de documentos ou de chaves'],
      ['warehouse', 'sales', 'Sales Analytics', 'data kept for analysis', 'dados guardados para análise'],
      ['cache', 'cache', 'Session Cache', 'fast temporary data in memory', 'dados temporários e rápidos em memória'],
      ['files', 'docs', 'Documents', 'files and objects', 'arquivos e objetos'],
      ['queue', 'jobs', 'Job Queue', 'messages waiting to be handled, one by one', 'mensagens à espera de tratamento, uma a uma'],
      ['streaming', 'clicks', 'Click Stream', 'a continuous flow of events', 'um fluxo contínuo de eventos'],
      ['external', 'bank', 'Bank', 'a system of someone else', 'um sistema de terceiros'],
      ['ai', 'model', 'Language Model', 'an AI model', 'um modelo de IA'],
      ['loadbalancer', 'lb', 'Load Balancer', 'spreads traffic over copies of a service', 'divide o tráfego entre cópias de um serviço'],
      ['cdn', 'cdn', 'Content Delivery', 'serves content from close to the user', 'entrega conteúdo de perto do usuário'],
      ['armor', 'waf', 'Firewall', 'a firewall that blocks web attacks', 'um firewall que bloqueia ataques web'],
      ['apigee', 'apis', 'API Management', 'a platform that publishes and controls APIs', 'uma plataforma que publica e controla APIs'],
      ['identity', 'login', 'Customer Sign-in', 'managed sign-in for users', 'login gerenciado para usuários'],
      ['cloudrun', 'orders', 'Order Service', 'runs a container without servers to manage', 'roda um contêiner sem servidores para cuidar'],
      ['functions', 'resize', 'Resize Image', 'a serverless function', 'uma função sem servidor'],
      ['gke', 'cluster', 'Cluster', 'managed Kubernetes', 'Kubernetes gerenciado'],
      ['vm', 'server', 'Server', 'a virtual machine', 'uma máquina virtual'],
      ['dataflow', 'pipeline', 'Data Pipeline', 'processes data streams or batches', 'processa dados em fluxo ou em lote'],
      ['cloudsql', 'db', 'Order Database', 'a managed relational database', 'um banco relacional gerenciado'],
      ['alloydb', 'db', 'Order Database', 'a high performance relational database', 'um banco relacional de alto desempenho'],
      ['spanner', 'ledger', 'Ledger', 'a relational database spread over regions', 'um banco relacional distribuído entre regiões'],
      ['firestore', 'catalog', 'Catalog', 'a serverless NoSQL database', 'um banco NoSQL sem servidor'],
      ['bigtable', 'metrics', 'Metrics', 'a NoSQL database for very large volumes', 'um banco NoSQL para volumes muito grandes'],
      ['memorystore', 'cache', 'Session Cache', 'a managed cache, such as Redis', 'um cache gerenciado, como o Redis'],
      ['storage', 'docs', 'Documents', 'object storage', 'armazenamento de objetos'],
      ['bigquery', 'sales', 'Sales Analytics', 'a data warehouse', 'um data warehouse'],
      ['pubsub', 'events', 'Order Events', 'passes messages between services, by topics or queues', 'passa mensagens entre serviços, por tópicos ou filas'],
      ['eventarc', 'router', 'Event Router', 'routes events to whoever handles them', 'encaminha eventos a quem os trata'],
      ['tasks', 'jobs', 'Job Queue', 'a queue of work to run later', 'uma fila de tarefas para depois'],
      ['scheduler', 'nightly', 'Nightly Job', 'starts work at set times', 'dispara tarefas em horários marcados'],
      ['workflows', 'flow', 'Order Flow', 'runs a sequence of steps', 'executa uma sequência de passos'],
      ['secrets', 'vault', 'Secrets', 'keeps passwords and keys', 'guarda senhas e chaves'],
      ['monitoring', 'logs', 'Monitoring', 'metrics, logs and alerts', 'métricas, logs e alertas'],
      ['build', 'pipeline', 'Build Pipeline', 'builds and delivers the software', 'compila e entrega o software'],
      ['registry', 'images', 'Image Registry', 'keeps container images and packages', 'guarda imagens de contêiner e pacotes'],
      ['agentplatform', 'agents', 'AI Agents', 'builds and runs AI models and agents', 'cria e executa modelos e agentes de IA'],
      ['managedkafka', 'kafka', 'Event Stream', 'managed Kafka, a continuous flow of events', 'Kafka gerenciado, um fluxo contínuo de eventos'],
    ].map(([kind, name, title, en, pt]) => [kind, { name, title, about: { en, pt } }]),
  );
  const kindInfo = k => kinds[PRODUCTS[k]?.like || k];

  // whole blocks of text. The texts between quotes are the ones to be changed
  const templates = [
    [
      'sys',
      'store = system "System" {\n  api = service "Service"\n  db = database "Database"\n\n  api -> db "Reads and writes in the" "JDBC"\n}',
      'A system with a service and a database',
      'Um sistema com um serviço e um banco',
    ],
    ['svc', 'api = service "Service" "What it does" "Technology"', 'A service', 'Um serviço'],
    ['link', 'from -> to "Sentence that links the two" "Protocol"', 'A connection with a sentence and a protocol', 'Uma conexão com frase e protocolo'],
    ['metadata', 'metadata {\n  owner: "Team"\n}', 'Metadata of a box', 'Metadados de uma caixa'],
  ].map(([name, text, en, pt]) => ({ name, text, about: { en, pt } }));

  Object.assign(Arc23, { REFERENCE: { words, kinds, templates, kindInfo } });
})(typeof module === 'object' ? require('../namespace.js') : (globalThis.Arc23 ??= {}));
