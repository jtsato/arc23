title "Cycle"

a = service "Service A"
b = service "Service B"
c = service "Service C"
d = database "Database"

a -> b "Calls"
b -> c "Calls"
c -> a "Calls back"
c -> d "Writes to the"
a -> d "Reads from the"
a -> a "Calls itself"
