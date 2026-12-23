title "Três níveis"

bank = system "Banco digital" "Contas e pagamentos" {
  app = mobile "Aplicativo" "Usado pelo cliente"
  accounts = service "Contas" "Saldo e extrato" "Go" {
    api = api "API"
    rules = rules "Limites"
    repo = repository "Repositório"
    events = publisher "Eventos"

    api -> rules "Confere os"
    rules -> repo "Lê o saldo no"
    rules --> events "Avisa os"
  }
  ledger = alloydb "Livro-caixa" "Todos os lançamentos"
  bus = pubsub "Barramento"
  fraud = service "Antifraude" "Bloqueia o que é suspeito" {
    score = ai "Pontuação"
    cases = component "Casos"

    score --> cases "Abre os"
  }

  app -> accounts.api "Consulta e transfere pela" "HTTPS"
  accounts.repo -> ledger "Lança no" "SQL"
  accounts.events --> bus "Publica no"
  bus --> fraud.score "Entrega para a"
  fraud.cases -> accounts.rules "Bloqueia a conta nos" "gRPC"
}
client = person "Cliente"
central = external "Banco Central" "Pix"

client -> bank.app "Usa o"
bank.accounts.rules -> central "Liquida pelo" "ISO 20022"
