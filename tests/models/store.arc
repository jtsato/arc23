title "Store on GCP"   // made-up example

// Box:        name = kind "Title" "Description" "Technology"
// Connection: source -> target "Sentence that links the two" "Protocol"

customer = person "Customer" "Buys on the website and in the app"

store = system "Store on GCP" "Catalog, orders and delivery" {
  gateway = apigee "Public API" "Routes and usage limits"
  login = identity "Login" "Accounts and permissions"

  orders = cloudrun "Order service" "Receives and processes orders" "Java" {
    api = api "REST API" "Receives the orders"
    rules = rules "Rules engine" "Price, stock and shipping"
    repo = repository "Repository" "Data access"
    events = publisher "Publisher" "Reports that the order changed"

    api -> rules "Asks for the order to be checked by the"
    rules -> repo "Saves the order using the"
    rules -> events "Reports the change to the"
  }

  cache = memorystore "Cache" "Most used data"
  db = cloudsql "Order database" "Orders and customers" "PostgreSQL"
  topic = pubsub "Order topic" "Changes in orders"
  worker = cloudrun "Worker" "Notifies the customer" "Java"
  reports = bigquery "Reports database" "Sales history"

  gateway -> login "Validates the access token in the" "JSON/HTTPS"
  gateway -> orders.api "Forwards the orders to the" "JSON/HTTPS"
  orders.repo -> cache "Looks up recent data in the" "RESP, port 6379"
  orders.repo -> db "Reads and writes orders in the" "JDBC, port 5432"
  orders.events --> topic "Publishes the changes to the" "gRPC, port 443"
  topic --> worker "Delivers the changes to the" "JSON/HTTPS"
  topic --> reports "Exports the changes to the" "BigQuery subscription"
}

payment = external "Payment" "Cards and transfers"
email = external "Email" "Message delivery"

customer -> store.gateway "Places and tracks orders using the" "JSON/HTTPS"
store.orders.rules -> payment "Charges for the order using" "JSON/HTTPS"
store.worker -> email "Sends the confirmation using" "SMTP, port 587"
