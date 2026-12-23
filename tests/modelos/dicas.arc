title "Com dicas de posição"

shop = system "Loja" {
  api = service "API"
  db = database "Banco"
  cache = cache "Cache"
  jobs = worker "Tarefas"
  mail = service "Avisos"

  api -> db "Lê e grava no"
  api -> cache "Consulta o"
  api --> jobs "Pede ao"
  jobs --> mail "Aciona os"

  direction horizontal
  db below api
  cache right-of db
  jobs above cache
  mail below db, cache
}
user = person "Usuário"
smtp = external "E-mail"

user -> shop.api "Usa a"
shop.mail -> smtp "Envia pelo"
