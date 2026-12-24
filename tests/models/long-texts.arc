title "A rather long title, which someone wrote without thinking about the size of the diagram"

core = system "International Payment Processing Platform" "Receives, validates, converts and settles payments in several currencies, with daily reconciliation" {
  gateway = apigee "Entry Gateway for Approved Partners" "Validates credentials, usage limits and the format of each message received" "Policies in XML and JavaScript"
  engine = cloudrun "RulesEngineWithNoSpacesInItsName" "Applies the rules of each country" "Java 21, Quarkus, GraalVM"
  store = spanner "Transaction Database" "Keeps everything for ten years, as regulation requires" "Partitioned by country"

  gateway -> engine "Forwards each payment, already validated and with the exchange rate worked out, to the" "gRPC with mTLS, port 8443, 2 seconds at most"
  engine -> store "Records the transaction and the complete history of decisions in the" "Spanner library, reused session"
}
partner = external "Partner Financial Institution Abroad" "Sends payment orders in batches or one by one"

partner -> core.gateway "Sends signed payment orders to the" "ISO 20022 over HTTPS"
