// The models that come with the editor. The original of each one is its file in the folder example.
(Arc23 => {
  // The examples of the Menu, in its order. The first one is also the drawing of the first visit. What each field is, in
  // src/CONTRIBUTING.md
  const LIST = [
    {
      id: 'ecommerce',
      icon: 'bag',
      name: { en: 'E-commerce', pt: 'E-commerce' },
      opened: { en: 'E-commerce example opened.', pt: 'Exemplo de e-commerce aberto.' },
    },
    {
      id: 'digital-bank',
      icon: 'columns',
      name: { en: 'Digital bank', pt: 'Banco digital' },
      opened: { en: 'Digital bank example opened.', pt: 'Exemplo de banco digital aberto.' },
    },
  ];

  // The text of each one, which node manual.js writes from its file. Change that file, not these lines
  const TEXTS = {
    // <texts>
    'ecommerce': `title "E-commerce Platform"   // made-up example

// Box.......: name = kind "Title" "Description" "Technology"
// Connection: source -> target "Sentence that links the two" "Protocol"

customer = person "Customer" "Browses products and places orders"

ecommerce = system "E-commerce Platform" "Online sales, from checkout to delivery" {
  storefront = web "Storefront" "Online store" "React, Next.js"
  gateway = apigee "API Gateway" "Routing and rate limits"
  iam = auth "IAM" "Identity and access" "Keycloak"

  orders = cloudrun "Order Service" "Manages the order lifecycle" "Java, Spring Boot" {
    api = api "Order API" "REST endpoints for orders"
    checkout = rules "Checkout" "Applies prices, stock and shipping rules"
    repo = repository "Order Repository" "Data access"
    events = publisher "Event Publisher" "Publishes the order events"

    api -> checkout "Submits orders to"
    checkout -> repo "Saves orders through the"
    checkout -> events "Reports order changes to the"

    direction horizontal
    api left-of checkout
    repo above checkout
    cache above repo
    db right-of cache
    payment below checkout
    events right-of checkout
  }

  cache = memorystore "Order Cache" "Recently viewed orders" "Redis"
  db = cloudsql "Order Database" "Orders and payments" "PostgreSQL"
  topic = pubsub "Order Events" "Created, paid and shipped"
  warehouse = bigquery "Data Warehouse" "Sales analytics"
  notifications = cloudrun "Notification Service" "Keeps customers informed" "Java, Spring Boot"

  storefront -> iam "Signs customers in with" "OpenID Connect"
  storefront -> gateway "Sends requests to the" "JSON/HTTPS"
  gateway -> iam "Validates access tokens with" "OAuth 2.0"
  gateway -> orders.api "Routes order requests to the" "JSON/HTTPS"
  orders.repo -> cache "Looks up recent orders in the" "RESP, port 6379"
  orders.repo -> db "Reads and writes orders in the" "JDBC, port 5432"
  orders.events --> topic "Publishes" "gRPC, port 443"
  topic --> notifications "Are delivered to the" "JSON/HTTPS"
  topic --> warehouse "Are exported to the" "BigQuery subscription"

  direction horizontal
  cache above orders
  iam below gateway
  topic below orders
  notifications below topic
  email below notifications
  warehouse right-of topic
  db right-of cache
  payment right-of orders
  customer left-of orders
  gateway left-of orders
  storefront left-of gateway
}

payment = external "Payment Gateway" "Processes card payments"
email = external "Email Provider" "Transactional email"

customer -> ecommerce.storefront "Shops and tracks orders on the" "HTTPS"
ecommerce.orders.checkout -> payment "Charges customers through the" "JSON/HTTPS"
ecommerce.notifications -> email "Sends order updates through the" "SMTP, port 587"

direction horizontal
`,
    'digital-bank': `title "Digital Bank"   // made-up example

// Box.......: name = kind "Title" "Description" "Technology"
// Connection: source -> target "Sentence that links the two" "Protocol"

customer = person "Customer" "Has an account and a card"
agent = person "Support Agent" "Helps customers by chat"

bank = system "Digital Bank" "Accounts, cards and transfers in one app" {
  app = mobile "Mobile App" "Everyday banking" "Kotlin and Swift"
  backoffice = web "Back Office" "Support and operations" "Angular"
  gateway = gateway "API Gateway" "Single entry for the channels" "Kong"
  identity = auth "Identity" "Sign-in and device trust" "Keycloak"

  accounts = service "Accounts" "Balances and statements" "Java, Quarkus" {
    api = api "Accounts API" "REST endpoints for accounts"
    ledger = rules "Ledger" "Double-entry bookkeeping"
    entries = repository "Entry Repository" "Saves entries and outbox messages together"
    outbox = publisher "Outbox Relay" "Publishes the pending messages"

    api -> ledger "Posts entries to the"
    ledger -> entries "Stores entries through the"

    direction horizontal
    statements below api
    outbox below ledger
    events below outbox
    entries right-of ledger
  }

  transfers = service "Transfers" "Instant and scheduled transfers" "Go" {
    api = api "Transfers API" "Requests and receipts"
    limits = rules "Limits" "Daily and nightly limits"
    saga = component "Transfer Flow" "Reserves, sends and confirms"
    network = integration "Network Adapter" "Speaks the ISO 20022 format"

    api -> limits "Checks the amount against the"
    limits -> saga "Releases the request to the"
    saga -> network "Sends the order through the"

    direction horizontal
    network above saga
    payments above network
    fraud below saga
    limits right-of api
    saga right-of limits
  }

  cards = service "Cards" "Issues and blocks cards" "Go"
  fraud = ai "Fraud Score" "Rates the risk of each transfer" "XGBoost"
  accountsDb = database "Accounts Database" "Entries and balances" "PostgreSQL"
  events = streaming "Bank Events" "What happened, in order" "Kafka"
  notifier = worker "Notifier" "Chooses the channel and sends" "Node.js"
  statements = files "Statements" "Monthly statements in PDF" "S3"

  app -> gateway "Calls the" "JSON/HTTPS"
  backoffice -> gateway "Calls the" "JSON/HTTPS"
  gateway -> identity "Validates access tokens with" "OAuth 2.0"
  gateway -> accounts.api "Routes balance requests to the" "JSON/HTTPS"
  gateway -> transfers.api "Routes transfer requests to the" "JSON/HTTPS"
  gateway -> cards "Routes card requests to" "JSON/HTTPS"
  transfers.saga -> accounts.api "Reserves and debits funds in" "gRPC"
  transfers.saga -> fraud "Asks for the risk to the" "gRPC"
  accounts.entries -> accountsDb "Reads and writes entries in the" "SQL, port 5432"
  accounts.api -> statements "Saves monthly statements in" "HTTPS"
  accounts.outbox -> accountsDb "Reads pending messages from the" "SQL, port 5432"
  accounts.outbox --> events "Publishes to" "Kafka, port 9092"
  cards --> events "Publishes to" "Kafka, port 9092"
  events --> notifier "Are read by the" "Kafka, port 9092"

  direction horizontal
  identity above gateway
  transfers right-of identity
  fraud right-of transfers
  accountsDb below fraud
  accounts below transfers
  backoffice left-of gateway
  statements below fraud, gateway
  notifier below statements
  events left-of notifier
  cards left-of events
  app left-of identity
  customer left-of identity
  payments above transfers
}

payments = external "Instant Payment Network" "Settles transfers between banks"
cardNetwork = external "Card Network" "Authorizes purchases"
messages = external "Message Provider" "Push, SMS and email"

customer -> bank.app "Manages money in the"
agent -> bank.backoffice "Assists customers through the"
bank.transfers.network -> payments "Settles transfers through the" "ISO 20022, mTLS"
cardNetwork -> bank.cards "Asks for authorization from" "ISO 8583"
bank.notifier -> messages "Sends alerts through the" "HTTPS"

direction horizontal
payments right-of customer, bank
messages below payments, agent
`,
    // </texts>
  };

  const BLANK = `title "My system"

user = person "User" "Uses the system"

main = system "My system" "What it solves" {
  site = web "Website" "System screens"
  db = database "Database" "What is stored"

  site -> db "Reads and writes data in" "SQL"
}

user -> main.site "Uses the system through" "HTTPS"
`;

  Object.assign(Arc23, { EXAMPLES: LIST.map(e => ({ ...e, text: TEXTS[e.id] })), BLANK });
})(typeof module === 'object' ? require('../namespace.js') : (globalThis.Arc23 ??= {}));
