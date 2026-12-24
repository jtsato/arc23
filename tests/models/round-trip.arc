title "Round trip"

user = person "User" "Orders and receives"
shop = system "Shop" "Sells" {
  api = service "API" "Receives" "Java"
  jobs = worker "Jobs" "Process"
  queue = queue "Queue" "Orders"

  api -> jobs "Asks for the calculation from the" "gRPC"
  jobs -> api "Return the result to the" "gRPC"
  api --> queue "Publishes to the" "AMQP"
  queue --> api "Confirms the delivery to the" "AMQP"
}
bank = external "Bank" "Pays"

user -> shop.api "Places orders in the" "HTTPS"
shop.api --> user "Reports on the order to the" "Push"
shop.api -> bank "Charges through the" "HTTPS"
bank --> shop.api "Reports the payment to the" "Webhook"
