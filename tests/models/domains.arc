title "Aurora Bank"   // made-up company

// Two domains of the company, and a system of none

client = person "Client"
ops = staff "Operator"
app = system "Mobile App"
bank = system "Core Bank" {
  api = service "Accounts API"
}
cards = system "Cards"
ledger = system "Ledger"
stock = system "Stock"
ship = system "Shipping"
mail = system "Mail"
visa = external "Card Issuer"

client -> app "Pays and buys in the"
app -> bank "Pays with" "REST"
app -> stock "Checks the"
bank -> cards "Charges the"
cards -> visa "Asks for approval from" "ISO 8583"
bank --> ledger "Posts to the"
stock -> ship "Sends with"
ship -> mail "Tells the client by"
ops -> app "Helps the clients of the"

domain "Payments": bank, cards, ledger   // who moves the money
domain "Logistics": stock, ship
