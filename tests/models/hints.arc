title "With position hints"

shop = system "Shop" {
  api = service "API"
  db = database "Database"
  cache = cache "Cache"
  jobs = worker "Jobs"
  mail = service "Notices"

  api -> db "Reads and writes in the"
  api -> cache "Looks up in the"
  api --> jobs "Asks the"
  jobs --> mail "Trigger the"

  direction horizontal
  db below api
  cache right-of db
  jobs above cache
  mail below db, cache
}
user = person "User"
smtp = external "Email"

user -> shop.api "Uses the"
shop.mail -> smtp "Are sent by"
