title "E-commerce Platform"   // made-up example

// Box:        name = kind "Title" "Description" "Technology"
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
