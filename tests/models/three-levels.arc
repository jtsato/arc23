title "Three levels"

bank = system "Digital bank" "Accounts and payments" {
  app = mobile "App" "Used by the client"
  accounts = service "Accounts" "Balance and statement" "Go" {
    api = api "API"
    rules = rules "Limits"
    repo = repository "Repository"
    events = publisher "Events"

    api -> rules "Checks the"
    rules -> repo "Read the balance in the"
    rules --> events "Notify"
  }
  ledger = alloydb "Ledger" "Every entry"
  bus = pubsub "Event bus"
  fraud = service "Fraud control" "Blocks what looks suspicious" {
    score = ai "Score"
    cases = component "Cases"

    score --> cases "Opens the"
  }

  app -> accounts.api "Checks and transfers through the" "HTTPS"
  accounts.repo -> ledger "Posts to the" "SQL"
  accounts.events --> bus "Are published to the"
  bus --> fraud.score "Delivers to the"
  fraud.cases -> accounts.rules "Block the account in the" "gRPC"
}
client = person "Client"
central = external "Central Bank" "Instant payments"

client -> bank.app "Uses the"
bank.accounts.rules -> central "Settle through the" "ISO 20022"
