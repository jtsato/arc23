title "Agente sempre ativo"
// Baseado no artigo "Building always-on agents", da Anthropic:
// https://claude.com/resources/articles/building-always-on-agents
// O artigo descreve o padrão, sem fixar produtos. Protocolos, só onde ele cita ou o termo é direto.

user = person "Usuário" "Conversa e aprova ações"
sources = external "Fontes de eventos" "Webhooks e tarefas em segundo plano"

agent = system "Agente sempre ativo" "Acorda com eventos, trabalha e avisa" {
  handler = gateway "Receptor de eventos" "Grava rápido e acorda o worker" "HTTP"
  inbox = database "Caixa de eventos" "Uma linha por evento, sem repetir" "Tabela"
  worker = worker "Worker" "Lê os pendentes e inicia a execução" "Segundo plano"

  run = service "Execução do agente" "Trabalha dentro de uma sessão" {
    loop = ai "Laço do agente" "Pensa, usa ferramentas e decide"
    session = files "Sessão" "Mensagens e chamadas feitas"
    permissions = rules "Permissões" "Libera, bloqueia ou pede aprovação"
    tools = integration "Ferramentas" "Ações em outros sistemas"

    loop -> session "Retoma e grava a conversa na"
    loop -> permissions "Pede cada ação às"
    permissions -> tools "Libera o uso das"
  }

  memory = files "Memória" "Instruções, notas e progresso" "Arquivos"
  timers = database "Timers" "Retornos e agendas" "Tabela"
  scheduler = worker "Agendador" "Dispara o que venceu" "Segundo plano"
  outbox = database "Caixa de saída" "Mensagens a entregar" "Tabela"
  dispatcher = worker "Entregador" "Envia o que está pendente" "Segundo plano"
  proxy = auth "Proxy de credenciais" "O agente nunca vê as senhas"

  handler -> inbox "Grava cada evento na"
  handler --> worker "Acorda o"
  worker -> inbox "Lê os pendentes e marca os feitos na"
  worker -> run.loop "Inicia a"
  run.loop -> memory "Lê e atualiza a"
  run.loop -> timers "Marca um retorno nos"
  run.loop -> outbox "Deixa mensagens e pedidos de aprovação na"
  run.tools -> proxy "Chama outros sistemas pelo"
  scheduler -> timers "Consulta de tempos em tempos os"
  scheduler -> inbox "Cria um evento na"
  dispatcher -> outbox "Lê os pendentes da"
}

claude = external "Claude" "Modelo que move o agente"
services = external "Outros sistemas" "Onde o agente age"

sources --> agent.handler "Avisa que algo aconteceu ao" "Webhook, HTTP"
user -> agent.handler "Manda mensagens e respostas ao" "HTTP"
agent.run.loop -> claude "Pede o próximo passo ao" "Messages API"
agent.proxy -> services "Põe a credencial e chama os"
agent.dispatcher --> user "Entrega mensagens e pedidos ao"
