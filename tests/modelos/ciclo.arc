title "Ciclo"

a = service "Serviço A"
b = service "Serviço B"
c = service "Serviço C"
d = database "Banco"

a -> b "Chama o"
b -> c "Chama o"
c -> a "Chama de volta o"
c -> d "Grava no"
a -> d "Lê do"
a -> a "Chama a si mesmo"
