# A linguagem do Arc23

<!-- translated-from: the-arc23-language 1f8943f4405a -->

Um modelo é um arquivo de texto, `.arc`, com uma instrução em cada linha. O editor o desenha enquanto você digita, e `node cli.js` o desenha pela linha de comando. Para uma IA escrever modelos, há uma [versão curta, em inglês](LANGUAGE-AI.md).

## Um primeiro modelo

<!-- translated-from: a-first-model 1413ae0ea92e -->

```arc
title "Store"

customer = person "Customer"

store = system "Store" {
  site = web "Web Shop" "Where people buy" "React"
  api = cloudrun "Order API" "Receives the orders" "Java"
  db = cloudsql "Orders" "Orders and payments" "PostgreSQL"

  site -> api "Sends orders to" "JSON/HTTPS"
  api -> db "Reads and writes in" "JDBC"
}

customer -> store.site "Buys in"
```

## Elementos

<!-- translated-from: elements 6763b1876a73 -->

Um elemento se escreve assim: `name = type "Title" "Description" "Technology"`, ou seja, nome, tipo, título, descrição e tecnologia.

- O **nome** é como o resto do modelo chega ao elemento. Começa com uma letra e aceita letras, números e `_`, sem espaços nem acentos.
- O **tipo** é um dos que estão na [lista abaixo](#tipos). Ele dá ao elemento a cor, a forma e o ícone.
- O **título** é obrigatório. A descrição e a tecnologia são opcionais. Um texto fica entre aspas retas e não pode conter aspas.
- Um tipo de uma nuvem já põe o nome do produto na tecnologia. O que você escrever é acrescentado a ele.

Um elemento com algo dentro termina a linha com `{`, e um `}` sozinho em uma linha o fecha. Cada um desses elementos é um nível próprio do desenho. Pode haver elementos dentro de elementos em qualquer profundidade.

```arc
store = system "Store" {
  api = service "Order API" {
    orders = api "Orders"
    checkout = rules "Checkout"
    orders -> checkout "Calls"
  }
}
```

## Conexões

<!-- translated-from: connections 2ec826e3f4c0 -->

`from -> to "Sentence" "Protocol"`, com a origem, o destino, a frase e o protocolo, é uma chamada direta, e `from --> to` é uma mensagem assíncrona, desenhada com uma linha tracejada. A frase e o protocolo são opcionais. As duas pontas são nomes de elementos.

Uma conexão entre um elemento e o que o contém aparece dentro do maior, como uma seta entre o elemento e a moldura. Uma conexão de um elemento com ele mesmo não é desenhada: ela fica no texto, e o editor e a linha de comando dizem o número da linha dela.

```arc
api = service "Order API"
events = queue "Order Events"
mail = worker "Mailer"

api --> events "Publishes to"
mail -> events "Reads from" "AMQP"
```

## Nomes e caminhos

<!-- translated-from: names-and-paths 59d79a9d786b -->

Dois elementos do mesmo nível não podem ter o mesmo nome, mas elementos dentro de elementos diferentes podem. Um nome é procurado no bloco em que a linha está escrita e depois em cada bloco externo, até o topo. Em um caminho, a primeira parte é procurada uma única vez, no bloco mais próximo; o resto precisa estar dentro desse elemento. Um nome dentro de um bloco esconde o mesmo nome fora dele; para usar o elemento de fora, escreva a seta no topo do arquivo ou renomeie um dos elementos. O autocompletar mostra os elementos que a linha alcança, com o título e um nome ou caminho válido; ele omite os elementos para os quais nenhum caminho funciona a partir daquele bloco. Em uma dica de posição, ele oferece só os elementos que ela aceita.

Ao desenhar uma seta ou mudar a ponta dela, o editor usa um caminho válido a partir do bloco da linha. Se não houver nenhum, ele escreve a seta no topo, com caminhos completos, e mantém a frase, a tecnologia e o tipo da seta. Mover um elemento preserva as referências com caminhos e pode levar uma conexão para o nível do topo; o editor recusa o movimento se uma referência dentro do bloco movido não conseguir nomear o seu destino. Da mesma forma, ele recusa a troca de um nome se, depois dela, uma conexão ou dica de posição não conseguir nomear o seu destino. Uma dica de posição é recusada se um dos elementos dela não tiver um caminho a partir daquele nível. Nessas recusas, o texto fica como estava, e a mensagem diz quais nomes estão em conflito e pede que um deles seja trocado. Ao colar, o editor escolhe nomes livres para os elementos colados quando isso é necessário para não esconder referências existentes. Se um elemento colado fosse esconder um nome de que uma referência precisa, o editor também pode dar a esse elemento um nome livre.

```arc
store = system "Store" {
  api = service "Store API"
}
billing = system "Billing" {
  api = service "Billing API"
}

store.api -> billing.api "Charges through" "HTTPS"
```

## Dois ou mais sistemas

<!-- translated-from: two-or-more-systems 78cc96a2e7c7 -->

Com dois ou mais `system` no topo, o primeiro nível é um panorama de sistemas: uma moldura aparece sozinha em volta do que pertence à empresa, com o título do desenho. Não é preciso escrever nada para isso. Dentro dela ficam os sistemas, quem trabalha na empresa, `staff`, e qualquer outro elemento escrito no topo, como uma fila que os sistemas compartilham. Um `person` e um `external` ficam fora. Com um só sistema não há moldura, e `staff` tem a aparência de um `person`.

```arc
title "Bookshop"

reader = person "Reader"
agent = staff "Support agent"
store = system "Online Store"
stock = system "Stock"
bank = external "Bank"

reader -> store "Buys books in the"
agent -> store "Looks up orders in the"
store -> stock "Reserves books in the"
store -> bank "Charges through the"
```

## Domínios

<!-- translated-from: domains 3c6eb69df4cb -->

Um domínio é uma parte da empresa, como Finanças ou Logística. Na Visão geral ele é um elemento só, e os sistemas dele aparecem quando ele abre: o caminho dos níveis é a Visão geral, o domínio, o sistema. É opcional, e um sistema sem domínio fica solto na Visão geral.

- `name = domain "Title" "Description" {`, fora de qualquer outro `{ }`, e dentro dele uma linha `systems: name, name`, com os nomes de sistemas declarados fora. A descrição é opcional. Os nomes dos sistemas continuam os mesmos, e as conexões deles também.
- Só um `system` entra em um domínio, e em um domínio só. Todos os outros tipos ficam fora.
- Uma conexão vai de um sistema a outro, nunca a um domínio. Na Visão geral, as setas entre um domínio e outro elemento, no mesmo sentido, são uma só, com `+1`, `+2` e assim por diante para as outras entre sistemas.
- Dentro do `{ }` também vão uma `direction`, dicas de posição entre os sistemas dele e `metadata`. Fora dele, uma dica de posição pode citar o domínio como qualquer outro elemento: `core right-of finance`.
- Uma dica de posição entre dois sistemas do mesmo domínio conta dentro dele, mesmo escrita fora. Uma entre sistemas de domínios diferentes fica no texto e não conta em lugar nenhum: uma mensagem avisa.
- Na tela, selecione um ou mais sistemas e escolha **Criar domínio** no menu do botão direito. **Mover para** põe um sistema em outro domínio, e arrastá-lo até o meio do domínio também. Para tirar, escolha **Visão geral** ali, ou arraste o sistema para fora do domínio aberto. `Delete` tira o domínio e deixa os sistemas dele. Um domínio que fica sem sistemas perde as linhas, a não ser que tenha descrição ou metadata.
- A forma das versões anteriores, `domain "Name": element, element` em uma linha, ainda funciona. Ela passa para a forma de cima na primeira vez em que o domínio muda na tela. Um elemento dela que não é um sistema fica na Visão geral, e uma mensagem diz o nome dele.

```arc
title "Bookshop"

reader = person "Reader"
store = system "Online Store"
payments = system "Payments"
cards = system "Cards"
stock = system "Stock"
delivery = system "Delivery"

reader -> store "Buys books in the"
store -> payments "Charges through"
payments -> cards "Charges the"
store -> stock "Reserves books in the"
stock -> delivery "Sends books with"

finance = domain "Finance" "Charges the customer" {
  systems: payments, cards
}
logistics = domain "Logistics" {
  systems: stock, delivery
}
```

## Posições

<!-- translated-from: positions bf71ebf237bf -->

Os elementos se organizam sozinhos. Uma linha de posição, ou dica de posição, muda o lugar de um elemento em relação a outro: `element below other`, com `above`, `below`, `left-of` ou `right-of`.

- Com mais elementos depois do lado, separados por vírgulas, o elemento se alinha com o primeiro e fica além de todos eles.
- No fim da linha, `own-column` (com `above` e `below`) ou `own-row` (com `left-of` e `right-of`) dá ao elemento uma coluna ou uma linha só dele.
- Uma dica de posição pertence ao nível em que está escrita. Cada elemento recebe uma única dica ali, e as dicas não podem se contradizer.
- Dentro de um elemento, uma dica de posição também pode mover um elemento que aparece fora da moldura, ligado a algo de dentro. Um elemento de dentro não pode ser posicionado por um de fora.
- Na moldura da empresa, que aparece sozinha, isso é possível: `store below reader` põe o leitor acima da loja, fora da moldura.

```arc
store = system "Store" {
  api = service "API"
  cache = cache "Cache"
  db = database "Database"

  db below api
  cache right-of api
}
```

Aqui, a dica de posição, escrita dentro da loja, move o banco, que aparece fora da moldura dela:

```arc
store = system "Store" {
  api = service "API"
  bank right-of api
  api -> bank "Charges through"
}
bank = external "Bank"
```

## Direção

<!-- translated-from: direction d2be9609b1fc -->

`direction horizontal` ou `direction vertical` define a direção do nível em que está escrita. Sem ela, o desenho usa a que couber melhor.

```arc
direction horizontal

site = web "Site"
api = service "API"
site -> api "Calls"
```

## Metadados

<!-- translated-from: metadata 8e1cf5e37c44 -->

Um elemento pode guardar informações para outros programas lerem, como um time, um responsável ou um custo, em um bloco `metadata`. Cada linha é `key: "value"`, uma chave e um valor. A chave segue a regra dos nomes. Todo valor é um texto entre aspas, e mais de um, separados por vírgulas, formam uma lista. Cada elemento tem um só bloco. As propriedades não mudam o desenho.

```arc
api = cloudrun "Payments API" {
  metadata {
    squad: "Payments"
    cost: "US$ 1,000"
    tags: "pci", "critical"
  }
}
```

## Comentários

<!-- translated-from: comments 9e1647ab3b57 -->

`//` começa um comentário, que vai até o fim da linha. Entre aspas, `//` é texto.

```arc
// the public entry of the store
site = web "Store" "https://example.com"   // made-up address
```

## Palavras

<!-- translated-from: words 4c57c60b1402 -->

<!-- list:words -->

| Palavra | Como se escreve | O que faz |
| --- | --- | --- |
| `title` | `title "Store"` | O nome do diagrama |
| `=` | `api = cloudrun "Orders"` | Declara um elemento: nome = tipo "Título" |
| `{` | `store = system "Store" {` | Abre um elemento com algo dentro, no fim da linha dele |
| `}` | `}` | Fecha um elemento ou um bloco metadata, sozinho na linha |
| `->` | `api -> db "Reads from"` | Uma chamada direta |
| `-->` | `api --> events "Publishes to"` | Uma mensagem assíncrona, tracejada |
| `above` | `cache above db` | Põe um elemento acima de outro |
| `below` | `db below api` | Põe um elemento abaixo de outro |
| `left-of` | `api left-of db` | Põe um elemento à esquerda de outro |
| `right-of` | `db right-of api` | Põe um elemento à direita de outro |
| `own-column` | `db below cache own-column` | Com above ou below: em uma coluna só dele |
| `own-row` | `db right-of cache own-row` | Com left-of ou right-of: em uma linha só dele |
| `direction` | `direction horizontal` | A direção deste nível |
| `horizontal` | `direction horizontal` | Os elementos seguem da esquerda para a direita |
| `vertical` | `direction vertical` | Os elementos seguem de cima para baixo |
| `metadata` | `metadata {` | Informações livres de um elemento; não mudam o desenho |
| `domain` | `payments = domain "Payments" {` | Uma parte da empresa, na Visão geral: um elemento que abre e tem sistemas dentro |
| `systems` | `systems: bank, cards` | Os sistemas de um domínio, pelos nomes, em uma linha própria |
| `//` | `// a note` | Um comentário, até o fim da linha |

<!-- /list -->

## Tipos

<!-- translated-from: types 5fdc877463cf -->

O nome na tela é o que aparece nos menus do editor. O papel dá a cor no estilo Esboço. Maiúsculas, acentos, `-`, `_` e `/` não fazem diferença em um tipo.

<!-- list:types -->

### Agnóstico de nuvem

| Tipo | Nome na tela | Papel no Esboço | Exemplo |
| --- | --- | --- | --- |
| `person` | Pessoa | Pessoas | `customer = person "Customer"` |
| `staff` | Equipe | Pessoas | `agent = staff "Support Agent"` |
| `system` | Sistema | Sistema | `store = system "Online Store"` |
| `web` | Aplicativo web | Entrada | `site = web "Web App"` |
| `mobile` | Aplicativo de celular | Entrada | `app = mobile "Mobile App"` |
| `gateway` | API Gateway | Entrada | `gateway = gateway "API Gateway"` |
| `service` | Serviço | Computação | `orders = service "Order Service"` |
| `function` | Função | Computação | `resize = function "Resize Image"` |
| `worker` | Worker | Computação | `sender = worker "Email Sender"` |
| `auth` | Autenticação | Apoio | `iam = auth "Sign-in"` |
| `database` | Banco de dados | Dados | `db = database "Order Database"` |
| `nosql` | Banco NoSQL | Dados | `catalog = nosql "Catalog"` |
| `warehouse` | Data Warehouse | Dados | `sales = warehouse "Sales Analytics"` |
| `cache` | Cache | Dados | `cache = cache "Session Cache"` |
| `files` | Arquivos | Dados | `docs = files "Documents"` |
| `queue` | Fila | Mensageria | `jobs = queue "Job Queue"` |
| `streaming` | Streaming | Mensageria | `clicks = streaming "Click Stream"` |
| `external` | Sistema externo | Externo | `bank = external "Bank"` |
| `ai` | Modelo de IA | Apoio | `model = ai "Language Model"` |

### Dentro de um serviço

| Tipo | Nome na tela | Papel no Esboço | Exemplo |
| --- | --- | --- | --- |
| `component` | Componente | Componente | `mailer = component "Mailer"` |
| `api` | API | Entrada | `api = api "Order API"` |
| `rules` | Regras de negócio | Computação | `checkout = rules "Checkout"` |
| `repository` | Repositório | Dados | `repo = repository "Order Repository"` |
| `publisher` | Publicador | Mensageria | `events = publisher "Event Publisher"` |
| `integration` | Integração | Componente | `client = integration "Payment Client"` |

### AWS

| Tipo | Nome na tela | Papel no Esboço | Exemplo |
| --- | --- | --- | --- |
| `elb` | Elastic Load Balancing | Entrada | `lb = elb "Load Balancer"` |
| `cloudfront` | CloudFront | Entrada | `cdn = cloudfront "Content Delivery"` |
| `awswaf` | AWS WAF | Entrada | `waf = awswaf "Firewall"` |
| `apigateway` | Amazon API Gateway | Entrada | `apis = apigateway "API Management"` |
| `cognito` | Cognito | Apoio | `login = cognito "Customer Sign-in"` |
| `fargate` | Fargate | Computação | `orders = fargate "Order Service"` |
| `lambda` | Lambda | Computação | `resize = lambda "Resize Image"` |
| `eks` | EKS | Computação | `cluster = eks "Cluster"` |
| `ec2` | EC2 | Computação | `server = ec2 "Server"` |
| `flink` | Managed Flink | Computação | `pipeline = flink "Data Pipeline"` |
| `rds` | RDS | Dados | `db = rds "Order Database"` |
| `aurora` | Aurora | Dados | `db = aurora "Order Database"` |
| `auroradsql` | Aurora DSQL | Dados | `ledger = auroradsql "Ledger"` |
| `dynamodb` | DynamoDB | Dados | `catalog = dynamodb "Catalog"` |
| `elasticache` | ElastiCache | Dados | `cache = elasticache "Session Cache"` |
| `s3` | S3 | Dados | `docs = s3 "Documents"` |
| `redshift` | Redshift | Dados | `sales = redshift "Sales Analytics"` |
| `sns` | SNS | Mensageria | `events = sns "Order Events"` |
| `msk` | MSK | Mensageria | `kafka = msk "Event Stream"` |
| `eventbridge` | EventBridge | Mensageria | `router = eventbridge "Event Router"` |
| `sqs` | SQS | Mensageria | `events = sqs "Order Events"` |
| `eventscheduler` | EventBridge Scheduler | Mensageria | `nightly = eventscheduler "Nightly Job"` |
| `stepfunctions` | Step Functions | Mensageria | `flow = stepfunctions "Order Flow"` |
| `secretsmanager` | Secrets Manager | Apoio | `vault = secretsmanager "Secrets"` |
| `cloudwatch` | CloudWatch | Apoio | `logs = cloudwatch "Monitoring"` |
| `codebuild` | CodeBuild | Apoio | `pipeline = codebuild "Build Pipeline"` |
| `ecr` | ECR | Apoio | `images = ecr "Image Registry"` |
| `sagemaker` | SageMaker AI | Apoio | `agents = sagemaker "AI Agents"` |

### Azure

| Tipo | Nome na tela | Papel no Esboço | Exemplo |
| --- | --- | --- | --- |
| `azurelb` | Azure Load Balancer | Entrada | `lb = azurelb "Load Balancer"` |
| `frontdoor` | Azure Front Door | Entrada | `cdn = frontdoor "Content Delivery"` |
| `azurewaf` | Azure WAF | Entrada | `waf = azurewaf "Firewall"` |
| `apim` | Azure API Management | Entrada | `apis = apim "API Management"` |
| `entra` | Entra External ID | Apoio | `login = entra "Customer Sign-in"` |
| `containerapps` | Container Apps | Computação | `orders = containerapps "Order Service"` |
| `azurefunctions` | Azure Functions | Computação | `resize = azurefunctions "Resize Image"` |
| `aks` | AKS | Computação | `cluster = aks "Cluster"` |
| `azurevm` | Azure Virtual Machines | Computação | `server = azurevm "Server"` |
| `streamanalytics` | Azure Stream Analytics | Computação | `pipeline = streamanalytics "Data Pipeline"` |
| `azuresql` | Azure SQL | Dados | `db = azuresql "Order Database"` |
| `cosmosdb` | Cosmos DB | Dados | `catalog = cosmosdb "Catalog"` |
| `azureredis` | Azure Managed Redis | Dados | `cache = azureredis "Session Cache"` |
| `blobstorage` | Blob Storage | Dados | `docs = blobstorage "Documents"` |
| `synapse` | Synapse | Dados | `sales = synapse "Sales Analytics"` |
| `servicebus` | Service Bus | Mensageria | `events = servicebus "Order Events"` |
| `eventhubs` | Event Hubs | Mensageria | `kafka = eventhubs "Event Stream"` |
| `eventgrid` | Event Grid | Mensageria | `router = eventgrid "Event Router"` |
| `queuestorage` | Azure Queue Storage | Mensageria | `jobs = queuestorage "Job Queue"` |
| `logicapps` | Logic Apps | Mensageria | `flow = logicapps "Order Flow"` |
| `keyvault` | Key Vault | Apoio | `vault = keyvault "Secrets"` |
| `azuremonitor` | Azure Monitor | Apoio | `logs = azuremonitor "Monitoring"` |
| `azuredevops` | Azure DevOps | Apoio | `pipeline = azuredevops "Build Pipeline"` |
| `acr` | Azure Container Registry | Apoio | `images = acr "Image Registry"` |
| `foundry` | Microsoft Foundry | Apoio | `agents = foundry "AI Agents"` |

### Google Cloud

| Tipo | Nome na tela | Papel no Esboço | Exemplo |
| --- | --- | --- | --- |
| `loadbalancer` | Cloud Load Balancing | Entrada | `lb = loadbalancer "Load Balancer"` |
| `cdn` | Cloud CDN | Entrada | `cdn = cdn "Content Delivery"` |
| `armor` | Cloud Armor | Entrada | `waf = armor "Firewall"` |
| `apigee` | Apigee | Entrada | `apis = apigee "API Management"` |
| `identity` | Identity Platform | Apoio | `login = identity "Customer Sign-in"` |
| `cloudrun` | Cloud Run | Computação | `orders = cloudrun "Order Service"` |
| `functions` | Cloud Run functions | Computação | `resize = functions "Resize Image"` |
| `gke` | GKE | Computação | `cluster = gke "Cluster"` |
| `vm` | Compute Engine | Computação | `server = vm "Server"` |
| `dataflow` | Dataflow | Computação | `pipeline = dataflow "Data Pipeline"` |
| `cloudsql` | Cloud SQL | Dados | `db = cloudsql "Order Database"` |
| `alloydb` | AlloyDB | Dados | `db = alloydb "Order Database"` |
| `spanner` | Spanner | Dados | `ledger = spanner "Ledger"` |
| `firestore` | Firestore | Dados | `catalog = firestore "Catalog"` |
| `bigtable` | Bigtable | Dados | `metrics = bigtable "Metrics"` |
| `memorystore` | Memorystore | Dados | `cache = memorystore "Session Cache"` |
| `storage` | Cloud Storage | Dados | `docs = storage "Documents"` |
| `bigquery` | BigQuery | Dados | `sales = bigquery "Sales Analytics"` |
| `pubsub` | Pub/Sub | Mensageria | `events = pubsub "Order Events"` |
| `eventarc` | Eventarc | Mensageria | `router = eventarc "Event Router"` |
| `tasks` | Cloud Tasks | Mensageria | `jobs = tasks "Job Queue"` |
| `scheduler` | Cloud Scheduler | Mensageria | `nightly = scheduler "Nightly Job"` |
| `workflows` | Workflows | Mensageria | `flow = workflows "Order Flow"` |
| `secrets` | Secret Manager | Apoio | `vault = secrets "Secrets"` |
| `monitoring` | Cloud Monitoring | Apoio | `logs = monitoring "Monitoring"` |
| `build` | Cloud Build | Apoio | `pipeline = build "Build Pipeline"` |
| `registry` | Artifact Registry | Apoio | `images = registry "Image Registry"` |
| `agentplatform` | Agent Platform | Apoio | `agents = agentplatform "AI Agents"` |
| `managedkafka` | Managed Kafka | Mensageria | `kafka = managedkafka "Event Stream"` |

<!-- /list -->

### Outros nomes de tipos

<!-- translated-from: other-names-of-types c59cb4b2a3a1 -->

<!-- list:aliases -->

| Também aceito | O mesmo que |
| --- | --- |
| `db` | `database` |
| `cloudfunctions` | `functions` |
| `cloudrunfunctions` | `functions` |
| `computeengine` | `vm` |
| `cloudstorage` | `storage` |
| `gcs` | `storage` |
| `cloudtasks` | `tasks` |
| `cloudscheduler` | `scheduler` |
| `secretmanager` | `secrets` |
| `cloudmonitoring` | `monitoring` |
| `cloudbuild` | `build` |
| `artifactregistry` | `registry` |
| `vertexai` | `agentplatform` |
| `cloudarmor` | `armor` |
| `cloudcdn` | `cdn` |
| `identityplatform` | `identity` |
| `cloudloadbalancing` | `loadbalancer` |

<!-- /list -->

## Mensagens de erro

<!-- translated-from: error-messages 23384f1a2313 -->

Um erro mostra o número da linha, e o editor mantém o último desenho válido. O editor mostra as mensagens no idioma escolhido, como nas tabelas abaixo; a linha de comando as escreve em inglês. Nelas, uma palavra entre `<` e `>` está no lugar de algo do seu modelo.

<!-- list:errors -->

| Mensagem | Por que acontece e o que fazer |
| --- | --- |
| `não foi possível ler esta linha. Escreva um elemento (nome = tipo "Título"), uma conexão (a -> b), uma dica de posição (a below b), title, direction, domain, metadata, } ou um comentário //` | A linha não segue nenhuma forma da linguagem. Compare-a com as formas acima. |
| `escreva aspas retas, como "texto", e não aspas curvas` | Um texto copiado de um documento muitas vezes vem com aspas curvas. Troque-as por aspas retas. |
| `escreva um elemento como nome = tipo "Título" "Descrição" "Tecnologia", com { no fim se houver algo dentro` | Uma linha com = declara um elemento, e algo nela falta ou está fora do lugar: uma aspa, o título ou um quarto texto. |
| `"<nome>" não pode ser um nome. Comece com uma letra e use só letras, números e _, sem acento nem espaço` | É pelo nome que as conexões chegam a um elemento. Escreva-o sem espaços, hifens ou acentos; o título pode ter tudo isso. |
| `escreva uma conexão como origem -> destino "Frase" "Protocolo", ou --> para uma mensagem. Uma por linha, textos entre aspas` | Uma linha com uma seta é uma conexão. Confira os dois nomes, as aspas e se há uma seta só. |
| `escreva o título como title "Nome do diagrama"` | O título recebe um único texto, entre aspas. |
| `escreva direction horizontal ou direction vertical` | Um nível é desenhado na horizontal ou na vertical. |
| `escreva uma dica de posição como elemento below outro, com above, below, right-of ou left-of, e depois own-column ou own-row se precisar` | Uma dica de posição diz qual elemento mover, o lado e o elemento que serve de referência. |
| `o { vai no fim da linha que ele abre, como em store = system "Store" { ou metadata {, e não sozinho em uma linha` | Passe o { para o fim da linha de cima. |
| `escreva o } que fecha um elemento sozinho na linha` | Ponha o } em uma linha só dele. |
| `este } não fecha nada. Remova-o, ou escreva { no fim da linha do elemento` | Há um } a mais do que os elementos abertos com {. |
| `falta o } que fecha "<nome>", aberto na linha <linha>. Escreva } sozinho em uma linha depois do que está dentro` | Um elemento ou um bloco metadata foi aberto e não foi fechado. |
| `tipo "<tipo>" desconhecido. Escreva um tipo como system, service ou database: todos estão em Mais tipos, no editor` | O tipo não está na lista de tipos acima. Use o mais próximo, ou um genérico. |
| `"<nome>" já é o nome de um elemento deste nível, na linha <linha>. Dê outro nome a este` | Dois elementos lado a lado não podem ter o mesmo nome. Elementos dentro de elementos diferentes podem. |
| `"<nome>" não foi definido. Declare o elemento como nome = tipo "Título", ou use o nome dele, e não o título, com as mesmas maiúsculas e, se preciso, o caminho, como store.api. Bloco: "<bloco>"` | Uma conexão ou uma dica de posição usa um nome que não está no bloco dela nem em um bloco externo: o elemento não foi declarado, o título foi escrito no lugar do nome, as maiúsculas são outras ou o caminho está errado. |
| `"<nome>" não está em "<bloco>". Você quis dizer <caminhos>?` | O nome não está naquele bloco nem em um bloco externo. Chega-se a um elemento de outro bloco pelo caminho mais curto, como transfers.api. |
| `com above e below, escreva own-column, e não own-row` | own-row é para os lados left-of e right-of. |
| `com right-of e left-of, escreva own-row, e não own-column` | own-column é para os lados above e below. |
| `"<nome>" não pode ser posicionado em relação a si mesmo. Escreva outro elemento depois do lado` | O mesmo elemento está dos dois lados da dica de posição. |
| `"<nome>" não aparece neste nível. Escreva a dica de posição no nível dele` | Uma dica de posição move um elemento do seu nível, ou um que aparece fora da moldura: nunca o elemento da moldura, o que o contém ou o que está mais fundo dentro dele. |
| `"<nome>" está dentro da moldura e não pode ser posicionado por "<outro>", que está fora. Escreva um elemento de dentro, ou mova "<outro>"` | Um elemento de fora pode ser posicionado por um de dentro, mas um elemento de dentro não pode ser posicionado por um de fora. |
| `"<nome>" já tem uma dica de posição na linha <linha>. Fique com uma só, com os elementos separados por vírgula` | Cada elemento recebe uma linha de posição em cada nível. Para o mesmo lado, uma só linha aceita vários elementos. |
| `"<nome>" já tem uma dica de posição na linha <linha>, com outro lado. Fique com apenas uma das duas` | Cada elemento recebe uma linha de posição em cada nível, com um único lado. |
| `as dicas de posição das linhas <linhas> se contradizem. Mude ou remova uma delas` | As dicas de posição pedem lugares que não podem valer todos ao mesmo tempo. |
| `escreva um domínio como nome = domain "Título" "Descrição" {, depois systems: e os nomes dos sistemas, e } sozinho na linha` | Um domínio é declarado como um elemento, com os sistemas dele em um bloco. A forma de antes, domain "Nome": elemento, elemento, também funciona. |
| `um domínio fica no nível de cima: escreva-o fora do { } de qualquer elemento` | Um domínio é uma parte da empresa, na Visão geral, e não de um sistema. |
| `"<nome>" está dentro de outro elemento, e um domínio só recebe sistemas da Visão geral` | Escreva o nome do sistema que o tem dentro, e não o do elemento. |
| `"<nome>" não é um sistema, e um domínio só tem sistemas. Tire-o desta linha` | Todo o resto fica na Visão geral, fora dos domínios. |
| `"<nome>" já está no domínio "<domínio>", na linha <linha>. Deixe-o em apenas um` | Um sistema fica em um domínio só. |
| `o domínio "<nome>" já está na linha <linha>. Escreva-o uma vez, com todos os sistemas` | Na forma de uma linha, é o nome que separa um domínio do outro. |
| `um domínio só tem systems:, direction, dicas de posição e metadata dentro. Declare os elementos e escreva as conexões fora do { } dele` | Um domínio só cita os sistemas dele. Eles são declarados fora, com o que têm dentro. |
| `este domínio já tem os sistemas na linha <linha>. Deixe todos naquela linha` | A lista é uma linha, com vírgulas entre os nomes. |
| `um domínio recebe só um título e uma descrição. Tire o terceiro texto` | Um domínio não é feito de uma tecnologia: os sistemas dele são. |
| `"<nome>" é um domínio, e uma conexão vai de um sistema a outro. Escreva o nome de um sistema, como <sistema>` | O desenho junta sozinho, no domínio, as setas dos sistemas. |
| `"<nome>" é um domínio, e uma conexão vai de um sistema a outro. Escreva o nome de um sistema` | O domínio ainda não tem sistemas. Declare um e ponha o nome dele na lista. |
| `metadata fica dentro de um elemento: escreva entre o { } de um elemento` | Os metadados pertencem a um elemento. |
| `escreva metadata { em minúsculas e sozinho na linha, depois uma chave: "valor" por linha, e o } em uma linha própria` | A palavra metadata e o { dela ficam sozinhos na linha, em minúsculas. |
| `este elemento já tem um bloco metadata, na linha <linha>. Deixe todas as chaves nele` | Um elemento tem um único bloco metadata. |
| `dentro de metadata, cada linha é chave: "valor". Feche o bloco com }` | A linha não é uma chave e um valor. Este erro também aparece quando falta um }. |
| `escreva a chave antes do ":", como squad: "Pagamentos"` | Cada valor precisa de uma chave. |
| `"<nome>" não pode ser uma chave. Comece com uma letra e use só letras, números e _, sem acentos nem espaços` | As chaves seguem a regra dos nomes. O valor pode ter espaços e acentos. |
| `escreva o valor de "<nome>" entre aspas: "um valor", ou "um", "dois" para uma lista` | Todo valor é um texto entre aspas, mesmo um número ou uma data. |
| `ponha o } que fecha o metadata sozinho na linha depois de "<nome>"` | O } não pode dividir a linha com uma chave. |
| `a chave "<nome>" já está na linha <linha>. Escreva uma vez, com os valores separados por vírgula` | Para mais de um valor, escreva todos em uma linha, separados por vírgulas. |

<!-- /list -->

### Mensagens ao mover e colar

<!-- translated-from: messages-when-moving-and-pasting 3858de066461 -->

O editor também escreve no texto o que você faz no desenho, e pode se recusar a fazê-lo.

<!-- list:editor-errors -->

| Mensagem | Por que acontece e o que fazer |
| --- | --- |
| `"<nome>" não foi definido. Declare o elemento como nome = tipo "Título", ou use o nome dele, e não o título, com as mesmas maiúsculas e, se preciso, o caminho, como store.api. Bloco: "<bloco>"` | O elemento foi removido do texto nesse meio-tempo. |
| `um elemento não pode entrar em si mesmo` | Solte o elemento fora do que ele contém. |
| `pessoas sempre ficam na Visão geral` | Uma pessoa não é movida para dentro de outro elemento. |
| `não foi possível mover este elemento sem mudar as conexões dele. Mova-o no código` | Os nomes nas conexões passariam a apontar para outro lugar. Escreva os caminhos e mova as linhas à mão. |
| `não foi possível mover este elemento: "<elemento>" está escondido por "<outro>". Renomeie um desses elementos e tente novamente` | Um elemento esconderia outro de que uma conexão ou dica de posição precisa. Renomeie um dos elementos citados e tente de novo. |
| `não há elementos para colar` | Copie um elemento antes de colar. |
| `só sistemas entram em um domínio` | Aparece ao mover um elemento na tela. Ponha-o dentro de um sistema ou deixe-o na Visão geral. |
| `não foi possível colar estes elementos aqui` | A cópia não seria um modelo válido neste nível. Cole em outro nível. |

<!-- /list -->
