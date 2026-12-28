title "Aurora Books"   // made-up company

// Two systems of the company: the Overview is a System Landscape, with a frame around what is of the company

reader = person "Reader" "Buys books and follows the order"
agent = staff "Support agent" "Helps readers with their orders"
shop = system "Online Store" "Catalog, cart and orders" {
  site = web "Website" "Where readers buy"
  orders = service "Orders" "Takes and tracks the orders"

  site -> orders "Sends the order to"
}
stock = system "Stock" "Books in each warehouse"
events = queue "Order events" "Shared by the systems"
bank = external "Card Payments" "Charges the cards"
issuer = external "Card Issuer"

reader -> shop "Buys books in the" "HTTPS"
agent -> shop "Looks up orders in the"
agent -> stock "Looks for a book in the"
shop --> events "Publishes to"
events --> stock "Reserves the books in the"
shop -> bank "Charges through" "REST"
bank -> issuer "Asks for approval from"
stock --> reader "Tells what was sent to the" "E-mail"
