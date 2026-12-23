title "Um título bem comprido, que alguém escreveu sem pensar no tamanho do diagrama"

core = system "Plataforma de Processamento de Pagamentos Internacionais" "Recebe, valida, converte e liquida pagamentos em várias moedas, com conciliação diária" {
  gateway = apigee "Gateway de Entrada para Parceiros Homologados" "Valida credenciais, limites de uso e o formato de cada mensagem recebida" "Políticas em XML e JavaScript"
  engine = cloudrun "MotorDeRegrasSemEspacosNoNome" "Aplica as regras de cada país" "Java 21, Quarkus, GraalVM"
  store = spanner "Base de Transações" "Guarda tudo por dez anos, como pede a regulação" "Particionada por país"

  gateway -> engine "Encaminha cada pagamento já validado e com o câmbio calculado para o" "gRPC com mTLS, porta 8443, tempo máximo de 2 segundos"
  engine -> store "Grava a transação e o histórico completo de decisões na" "Biblioteca do Spanner, sessão reaproveitada"
}
partner = external "Instituição Financeira Parceira no Exterior" "Envia ordens de pagamento em lote ou uma a uma"

partner -> core.gateway "Envia ordens de pagamento assinadas para o" "ISO 20022 sobre HTTPS"
