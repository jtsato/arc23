title "Digital Bank"   // made-up example

// Box:        name = kind "Title" "Description" "Technology"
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
