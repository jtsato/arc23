title "Shop in a row"

customer = person "Customer" "Buys in the shop"

shop = system "Shop" {
  orders = service "Orders" "Receives the orders"
  db = database "Database" "Keeps the orders"
  site = web "Site" "Pages of the shop"

  site -> orders "Sends orders to"
  orders -> db "Writes in"

  db right-of orders
  site right-of db
  direction horizontal
}

customer -> shop.site "Buys through" "HTTPS"
