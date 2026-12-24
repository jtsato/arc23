title "Loja na GCP"   // exemplo fictício

// Caixa:   nome = tipo "Título" "Descrição" "Tecnologia"
// Ligação: origem -> destino "Frase que liga as duas" "Protocolo"

customer = person "Cliente" "Compra pelo site e pelo app"

store = system "Loja na GCP" "Catálogo, pedidos e entrega" {
  gateway = apigee "API pública" "Rotas e limite de uso"
  login = identity "Login" "Contas e permissões"

  orders = cloudrun "Serviço de pedidos" "Recebe e processa os pedidos" "Java" {
    api = api "API REST" "Recebe os pedidos"
    rules = rules "Motor de regras" "Preço, estoque e frete"
    repo = repository "Repositório" "Acesso aos dados"
    events = publisher "Publicador" "Avisa que o pedido mudou"

    api -> rules "Pede a validação do pedido ao"
    rules -> repo "Salva o pedido usando o"
    rules -> events "Informa a mudança ao"
  }

  cache = memorystore "Cache" "Dados mais acessados"
  db = cloudsql "Banco de pedidos" "Pedidos e clientes" "PostgreSQL"
  topic = pubsub "Tópico de pedidos" "Mudanças nos pedidos"
  worker = cloudrun "Worker" "Avisa o cliente" "Java"
  reports = bigquery "Base de relatórios" "Histórico de vendas"

  gateway -> login "Valida o token de acesso no" "JSON/HTTPS"
  gateway -> orders.api "Encaminha os pedidos para" "JSON/HTTPS"
  orders.repo -> cache "Consulta os dados recentes no" "RESP, porta 6379"
  orders.repo -> db "Lê e grava os pedidos no" "JDBC, porta 5432"
  orders.events --> topic "Publica as mudanças no" "gRPC, porta 443"
  topic --> worker "Entrega as mudanças ao" "JSON/HTTPS"
  topic --> reports "Exporta as mudanças para a" "Assinatura BigQuery"
}

payment = external "Pagamento" "Cartão e Pix"
email = external "E-mail" "Envio de mensagens"

customer -> store.gateway "Faz e acompanha pedidos usando a" "JSON/HTTPS"
store.orders.rules -> payment "Cobra o pedido usando o" "JSON/HTTPS"
store.worker -> email "Envia a confirmação usando o" "SMTP, porta 587"
