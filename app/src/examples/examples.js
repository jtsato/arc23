// The models that come with the editor. The original of each one is its file in the folder examples, beside the tool.
(Arc23 => {
  // The examples of the Menu, in its order. What each field is, in docs/CONTRIBUTING.md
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
    {
      id: 'always-on-agent',
      icon: 'sun',
      name: { en: 'Always-on agent', pt: 'Agente sempre ativo' },
      opened: { en: 'Always-on agent example opened.', pt: 'Exemplo de agente sempre ativo aberto.' },
    },
    {
      id: 'internet-banking',
      icon: 'screen-and-phone',
      name: { en: 'Internet Banking', pt: 'Internet Banking' },
      opened: { en: 'Internet Banking example opened.', pt: 'Exemplo de Internet Banking aberto.' },
    },
  ];

  // The text of each one, which node manual.js writes from its file. Change that file, not these lines
  const TEXTS = {
    // <texts>
    'ecommerce': `title "E-commerce Platform"   // made-up example

// Element...: name = kind "Title" "Description" "Technology"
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

// Element...: name = kind "Title" "Description" "Technology"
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
    'always-on-agent': `title "Always-on agent"
// Based on the article "Building always-on agents", by Anthropic:
// https://claude.com/resources/articles/building-always-on-agents
// The article describes the pattern without naming products. Protocols appear only where it mentions them or the term is direct.

// Element...: name = kind "Title" "Description" "Technology"
// Connection: source -> target "Sentence that links the two" "Protocol"

user = person "User" "Talks to it and approves actions"
sources = external "Event sources" "Webhooks and background jobs"

agent = system "Always-on agent" "Wakes up with events, works and reports back" {
  handler = gateway "Event handler" "Records fast and wakes the worker" "HTTP"
  inbox = database "Event inbox" "One row per event, no repeats" "Table"
  worker = worker "Worker" "Reads what is pending and starts the run" "Background"

  run = service "Agent run" "Works inside a session" {
    loop = ai "Agent loop" "Thinks, uses tools and decides"
    session = files "Session" "Messages and calls made"
    permissions = rules "Permissions" "Allows, blocks or asks for approval"
    tools = integration "Tools" "Actions in other systems"

    loop -> session "Resumes and records the conversation in the"
    loop -> permissions "Asks for each action from the"
    permissions -> tools "Allows the use of the"
  }

  memory = files "Memory" "Instructions, notes and progress" "Files"
  timers = database "Timers" "Follow-ups and schedules" "Table"
  scheduler = worker "Scheduler" "Fires what is due" "Background"
  outbox = database "Outbox" "Messages to deliver" "Table"
  dispatcher = worker "Dispatcher" "Sends what is pending" "Background"
  proxy = auth "Credential proxy" "The agent never sees the passwords"

  handler -> inbox "Records each event in the"
  handler --> worker "Wakes the"
  worker -> inbox "Reads what is pending and marks what is done in the"
  worker -> run.loop "Starts the"
  run.loop -> memory "Reads and updates the"
  run.loop -> timers "Books a follow-up in the"
  run.loop -> outbox "Leaves messages and approval requests in the"
  run.tools -> proxy "Calls other systems through the"
  scheduler -> timers "Checks from time to time the"
  scheduler -> inbox "Creates an event in the"
  dispatcher -> outbox "Reads what is pending in the"
}

claude = external "Claude" "Model that drives the agent"
services = external "Other systems" "Where the agent acts"

sources --> agent.handler "Report that something happened to the" "Webhook, HTTP"
user -> agent.handler "Sends messages and answers to the" "HTTP"
agent.run.loop -> claude "Asks for the next step from" "Messages API"
agent.proxy -> services "Adds the credential and calls the"
agent.dispatcher --> user "Delivers messages and requests to the"
`,
    'internet-banking': `title "Internet Banking System"
// Adapted from the example diagrams of the C4 model, by Simon Brown: https://c4model.com/diagrams
// License: CC BY 4.0, https://creativecommons.org/licenses/by/4.0/
// Changes: written in the Arc23 language, with its types, colors and legend. The texts are the ones of the site.
// Each arrow is written once, at the deepest level, and Arc23 shows it in the levels above

// Element...: name = kind "Title" "Description" "Technology"
// Connection: source -> target "Sentence that links the two" "Protocol"

customer = person "Personal Banking Customer" "A customer of the bank with one or more personal bank accounts."

banking = system "Internet Banking System" "Allows customers to view information about their bank accounts and make payments via the web." {
  content = files "Static Content" "HTML, CSS, JavaScript, etc." "Directory"
  ui = web "UI" "Single-page app that provides Internet banking functionality to customers via their web browser." "JavaScript and Angular"

  backend = service "Backend" "Provides Internet banking functionality via a JSON/HTTP API." "Java and Spring Boot" {
    statementApi = api "Statement API" "API endpoint for access to PDF statements." "Spring MVC"
    signInApi = api "Sign In API" "API endpoint for customer sign in." "Spring MVC"
    accountsApi = api "Accounts Summary API" "API endpoint for bank accounts summary information." "Spring MVC"
    statement = component "Statement Component" "Provides access to PDF statements." "Spring Bean"
    security = component "Security Component" "Provides functionality related to signing in, changing passwords, etc." "Spring Bean"
    mail = component "Email Component" "Sends e-mails to users." "Spring Bean"
    coreAdapter = component "Core Banking System Adapter" "A Java wrapper around the API provided by the Core Banking System." "Spring Bean"

    statementApi -> statement "Requests statements from"
    statementApi -> security "Validates authentication token using"
    signInApi -> security "Validates credentials using"
    accountsApi -> security "Validates authentication token using"
    accountsApi -> coreAdapter "Requests lists of bank accounts from"
    statement -> coreAdapter "Requests statement information from"
    security -> mail "Sends emails using"
  }

  store = files "Statement Store" "Bank account statements rendered as PDF files." "Amazon Web Services S3 Bucket"
  database = database "Database" "User account information, access logs, etc." "MySQL Database Schema"

  content -> ui "Delivers"
  ui -> backend.statementApi "Requests statements from" "JSON/HTTP"
  ui -> backend.signInApi "Makes sign in requests to" "JSON/HTTP"
  ui -> backend.accountsApi "Requests a list of bank accounts from" "JSON/HTTP"
  backend.statement -> store "Reads from and writes to" "AWS S3 API/HTTP"
  backend.security -> database "Reads from and writes to" "MySQL protocol"
}

ses = external "Amazon Web Services Simple Email Service" "Cloud-based email service provider."
core = external "Core Banking System" "Handles core banking functions including customer information, bank account management, transactions, etc."

customer -> banking.ui "Views account balances and makes payments using"
customer -> banking.content "Loads the UI from"
banking.backend.mail -> ses "Sends e-mails to customers using" "AWS SES API/HTTP"
banking.backend.coreAdapter -> core "Makes API requests to" "XML/HTTPS"
ses -> customer "Sends e-mails to"
`,
    // </texts>
  };

  const BLANK = `title "My system"

user = person "User" "Uses the system"

main = system "My system" "What it solves" {
  web = web "Web" "Screens in the browser"
  app = mobile "Mobile App" "Screens on the phone"
  gateway = gateway "API Gateway" "Single entry to the system"
  bff = service "BFF" "Prepares the data for the screens"
  serviceA = service "Service A" "First part of the business"
  serviceB = service "Service B" "Second part of the business"
  dbA = database "Database A" "Data of Service A"
  dbB = database "Database B" "Data of Service B"

  web -> gateway "Sends requests to the" "HTTPS"
  app -> gateway "Sends requests to the" "HTTPS"
  gateway -> bff "Routes requests to the" "HTTPS"
  bff -> serviceA "Gets data from" "HTTPS"
  bff -> serviceB "Gets data from" "HTTPS"
  serviceA -> dbA "Reads and writes data in" "SQL"
  serviceB -> dbB "Reads and writes data in" "SQL"
}

external = external "External System" "Something you depend on"

user -> main.web "Uses" "HTTPS"
user -> main.app "Uses" "HTTPS"
main.serviceB -> external "Sends data to the" "HTTPS"
`;

  Object.assign(Arc23, { EXAMPLES: LIST.map(e => ({ ...e, text: TEXTS[e.id] })), BLANK });
})(typeof module === 'object' ? require('../namespace.js') : (globalThis.Arc23 ??= {}));
