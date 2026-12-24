title "Library"

reader = person "Reader" "Finds and books titles"

library = system "Library" "Collection and bookings" {
  catalog = web "Catalog" "Book search"
  booking = service "Bookings" "Manages the waiting list"
  shelf = database "Collection" "Books and copies"

  catalog -> booking "Asks for the booking from" "JSON/HTTPS"
  booking -> shelf "Reads and writes in the" "SQL"
}

archive = system "Public archive" "Keeps the old documents"
mail = external "Email"

reader -> library.catalog "Searches in the" "HTTPS"
library.booking -> mail "Notifies the reader by" "SMTP"
library -> archive "Looks up documents in the" "SFTP, port 22"
archive --> library "Reports new documents to the"
