title "Ida e volta"

user = person "Usuário" "Pede e recebe"
shop = system "Loja" "Vende" {
  api = service "API" "Recebe" "Java"
  jobs = worker "Tarefas" "Processa"
  queue = queue "Fila" "Pedidos"

  api -> jobs "Pede o cálculo ao" "gRPC"
  jobs -> api "Devolve o resultado para a" "gRPC"
  api --> queue "Publica na" "AMQP"
  queue --> api "Confirma o recebimento para a" "AMQP"
}
bank = external "Banco" "Paga"

user -> shop.api "Faz pedidos na" "HTTPS"
shop.api --> user "Avisa sobre o pedido o" "Push"
shop.api -> bank "Cobra pelo" "HTTPS"
bank --> shop.api "Avisa que pagou à" "Webhook"
