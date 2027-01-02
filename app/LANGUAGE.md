# The Arc23 language

A model is a text file, `.arc`, with one statement on each line. The editor draws it as you type, and `node cli.js` draws it from the command line. For an AI to write it, there is a [short version](LANGUAGE-AI.md).

## A first model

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

## Elements

An element is written as `name = type "Title" "Description" "Technology"`.

- The **name** is how the rest of the model reaches the element. It starts with a letter and takes letters, digits and `_`, without spaces or accents.
- The **type** is one of the [list below](#types). It gives the element its color, shape and icon.
- The **title** is required. The description and the technology are optional. A text goes between straight quotes and cannot contain a quote.
- A type of a cloud already puts the name of the product in the technology. What you write is added to it.

An element with something inside ends its line with `{`, and `}` alone on a line closes it. Each of these elements is a level of its own in the drawing. Elements can be inside elements at any depth.

```arc
store = system "Store" {
  api = service "Order API" {
    orders = api "Orders"
    checkout = rules "Checkout"
    orders -> checkout "Calls"
  }
}
```

## Connections

`from -> to "Sentence" "Protocol"` is a direct call, and `from --> to` is an asynchronous message, drawn dashed. The sentence and the protocol are optional. Both ends are names of elements.

A connection between an element and the one that contains it shows inside the larger one, as an arrow between the element and the frame. A connection of an element to itself is not drawn: it stays in the text, and the editor and the command line give the number of its line.

```arc
api = service "Order API"
events = queue "Order Events"
mail = worker "Mailer"

api --> events "Publishes to"
mail -> events "Reads from" "AMQP"
```

## Names and paths

Two elements of the same level cannot share a name, but elements inside different elements can. A name is looked up in the block where the line is written, then in each outer block up to the top. For a path, the first segment is looked up once in the nearest block; the rest must be inside that element. A name inside a block hides the same name outside it; to use the outer element, write the arrow at the top of the file or rename one of the elements. Autocomplete shows elements reachable from the line with their titles and a valid name or path; it omits elements for which no path works from that block. For a position, it offers only the elements that the position accepts.

When drawing an arrow or changing its end, the editor uses a valid path from the line's block. If there is none, it writes the arrow at the top, with full paths, keeping its sentence, technology and arrow type. Moving an element preserves references with paths and can move a connection to the top level; it refuses the move if a reference inside the moved block cannot name its target. Renaming similarly refuses if a connection or position cannot name its target after the rename. A position is refused if one of its elements has no path from that level. In these refusals the text stays unchanged and the message identifies the conflicting names and asks for one to be renamed. Pasting chooses free names for the pasted elements when necessary to avoid hiding existing references. If a pasted element would hide a name needed by a reference, the editor can give that pasted element a free name as well.

```arc
store = system "Store" {
  api = service "Store API"
}
billing = system "Billing" {
  api = service "Billing API"
}

store.api -> billing.api "Charges through" "HTTPS"
```

## Two or more systems

With two or more `system` at the top, the first level is a system landscape: a frame shows by itself around what belongs to the company, with the title of the drawing. Nothing is written for it. Inside are the systems, who works in the company, `staff`, and any other element written at the top, such as a queue that the systems share. A `person` and an `external` stay outside. With one system there is no frame, and `staff` looks like a `person`.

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

## Domains

A domain is a part of the company, as Finance or Logistics. On the Overview it is one element, and its systems show when it opens: the path of levels is the Overview, the domain, the system. It is optional, and a system in no domain stays loose on the Overview.

- `name = domain "Title" "Description" {`, outside every other `{ }`, and inside it a line `systems: name, name`, with the names of systems declared outside. The description is optional. The names of the systems stay the same, and so do their connections.
- Only a `system` goes in a domain, and in one domain only. Every other type stays outside.
- A connection goes from one system to another, never to a domain. On the Overview, the arrows between a domain and another element, in the same direction, are one, with `+1`, `+2` and so on for the other ones between systems.
- Inside the `{ }` also go a `direction`, positions between its systems and `metadata`. Outside, a position may name the domain as any other element: `core right-of finance`.
- A position between two systems of the same domain counts inside it, also when it is written outside. One between systems of different domains stays in the text and counts nowhere: a message says it.
- On the screen, select one or more systems and choose **Create domain** in the menu of the right button. **Move to** puts a system in another domain, and so does dragging it to the middle of the domain. To take it out, choose **Overview** there, or drag it out of the open domain. `Delete` takes the domain away and leaves its systems. A domain left with no system loses its lines, unless it has a description or metadata.
- The form of earlier versions, `domain "Name": element, element` in one line, still works. It passes to the form above the first time the domain changes on the screen. An element of it that is not a system stays on the Overview, and a message says its name.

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

## Positions

Elements arrange themselves. A position line changes where one element goes in relation to another: `element below other`, with `above`, `below`, `left-of` or `right-of`.

- With more elements after the side, separated by commas, the element lines up with the first and clears all of them.
- At the end of the line, `own-column` (with `above` and `below`) or `own-row` (with `left-of` and `right-of`) gives the element a column or a row of its own.
- A position belongs to the level where it is written. Each element takes one of them there, and they must not contradict each other.
- Inside an element, a position can also move an element shown outside the frame, one linked to something inside. An inner element cannot be placed by an outer one.
- In the frame of the company, which shows by itself, it can: `store below reader` puts the reader above the store, outside the frame.

```arc
store = system "Store" {
  api = service "API"
  cache = cache "Cache"
  db = database "Database"

  db below api
  cache right-of api
}
```

Here the position, written inside the store, moves the bank, which shows outside its frame:

```arc
store = system "Store" {
  api = service "API"
  bank right-of api
  api -> bank "Charges through"
}
bank = external "Bank"
```

## Direction

`direction horizontal` or `direction vertical` sets the direction of the level where it is written. Without it, the drawing takes the one that fits better.

```arc
direction horizontal

site = web "Site"
api = service "API"
site -> api "Calls"
```

## Metadata

An element can keep information for other programs to read, such as a team, an owner or a cost, in a `metadata` block. Each line is `key: "value"`. A key follows the rule of names. Every value is a text between quotes, and more than one, separated by commas, is a list. One block for each element. Properties do not change the drawing.

```arc
api = cloudrun "Payments API" {
  metadata {
    squad: "Payments"
    cost: "US$ 1,000"
    tags: "pci", "critical"
  }
}
```

## Comments

`//` starts a comment, which goes to the end of the line. Inside quotes, `//` is text.

```arc
// the public entry of the store
site = web "Store" "https://example.com"   // made-up address
```

## Words

<!-- list:words -->

| Word | Written as | What it does |
| --- | --- | --- |
| `title` | `title "Store"` | The name of the diagram |
| `=` | `api = cloudrun "Orders"` | Declares an element: name = type "Title" |
| `{` | `store = system "Store" {` | Opens an element that has something inside, at the end of its line |
| `}` | `}` | Closes an element or a metadata block, alone on its line |
| `->` | `api -> db "Reads from"` | A direct call |
| `-->` | `api --> events "Publishes to"` | An asynchronous message, drawn dashed |
| `above` | `cache above db` | Places an element above another |
| `below` | `db below api` | Places an element below another |
| `left-of` | `api left-of db` | Places an element to the left of another |
| `right-of` | `db right-of api` | Places an element to the right of another |
| `own-column` | `db below cache own-column` | With above or below: in a column of its own |
| `own-row` | `db right-of cache own-row` | With left-of or right-of: in a row of its own |
| `direction` | `direction horizontal` | The direction of this level |
| `horizontal` | `direction horizontal` | Elements follow from left to right |
| `vertical` | `direction vertical` | Elements follow from top to bottom |
| `metadata` | `metadata {` | Free information about an element; it does not change the drawing |
| `domain` | `payments = domain "Payments" {` | A part of the company, on the Overview: an element that opens and has systems inside |
| `systems` | `systems: bank, cards` | The systems of a domain, by their names, in a line of its own |
| `//` | `// a note` | A comment, up to the end of the line |

<!-- /list -->

## Types

The name on the screen is the one in the menus of the editor. The role gives the color in the Sketch style. Capitals, accents, `-`, `_` and `/` make no difference in a type.

<!-- list:types -->

### Cloud-agnostic

| Type | Name on the screen | Role in Sketch | Example |
| --- | --- | --- | --- |
| `person` | Person | People | `customer = person "Customer"` |
| `staff` | Staff | People | `agent = staff "Support Agent"` |
| `system` | System | System | `store = system "Online Store"` |
| `web` | Web app | Entry | `site = web "Web App"` |
| `mobile` | Mobile app | Entry | `app = mobile "Mobile App"` |
| `gateway` | API Gateway | Entry | `gateway = gateway "API Gateway"` |
| `service` | Service | Compute | `orders = service "Order Service"` |
| `function` | Function | Compute | `resize = function "Resize Image"` |
| `worker` | Worker | Compute | `sender = worker "Email Sender"` |
| `auth` | Authentication | Support | `iam = auth "Sign-in"` |
| `database` | Database | Data | `db = database "Order Database"` |
| `nosql` | NoSQL Database | Data | `catalog = nosql "Catalog"` |
| `warehouse` | Data Warehouse | Data | `sales = warehouse "Sales Analytics"` |
| `cache` | Cache | Data | `cache = cache "Session Cache"` |
| `files` | Files | Data | `docs = files "Documents"` |
| `queue` | Queue | Messaging | `jobs = queue "Job Queue"` |
| `streaming` | Streaming | Messaging | `clicks = streaming "Click Stream"` |
| `external` | External system | External | `bank = external "Bank"` |
| `ai` | AI model | Support | `model = ai "Language Model"` |

### Inside a service

| Type | Name on the screen | Role in Sketch | Example |
| --- | --- | --- | --- |
| `component` | Component | Component | `mailer = component "Mailer"` |
| `api` | API | Entry | `api = api "Order API"` |
| `rules` | Business rules | Compute | `checkout = rules "Checkout"` |
| `repository` | Repository | Data | `repo = repository "Order Repository"` |
| `publisher` | Publisher | Messaging | `events = publisher "Event Publisher"` |
| `integration` | Integration | Component | `client = integration "Payment Client"` |

### AWS

| Type | Name on the screen | Role in Sketch | Example |
| --- | --- | --- | --- |
| `elb` | Elastic Load Balancing | Entry | `lb = elb "Load Balancer"` |
| `cloudfront` | CloudFront | Entry | `cdn = cloudfront "Content Delivery"` |
| `awswaf` | AWS WAF | Entry | `waf = awswaf "Firewall"` |
| `apigateway` | Amazon API Gateway | Entry | `apis = apigateway "API Management"` |
| `cognito` | Cognito | Support | `login = cognito "Customer Sign-in"` |
| `fargate` | Fargate | Compute | `orders = fargate "Order Service"` |
| `lambda` | Lambda | Compute | `resize = lambda "Resize Image"` |
| `eks` | EKS | Compute | `cluster = eks "Cluster"` |
| `ec2` | EC2 | Compute | `server = ec2 "Server"` |
| `flink` | Managed Flink | Compute | `pipeline = flink "Data Pipeline"` |
| `rds` | RDS | Data | `db = rds "Order Database"` |
| `aurora` | Aurora | Data | `db = aurora "Order Database"` |
| `auroradsql` | Aurora DSQL | Data | `ledger = auroradsql "Ledger"` |
| `dynamodb` | DynamoDB | Data | `catalog = dynamodb "Catalog"` |
| `elasticache` | ElastiCache | Data | `cache = elasticache "Session Cache"` |
| `s3` | S3 | Data | `docs = s3 "Documents"` |
| `redshift` | Redshift | Data | `sales = redshift "Sales Analytics"` |
| `sns` | SNS | Messaging | `events = sns "Order Events"` |
| `msk` | MSK | Messaging | `kafka = msk "Event Stream"` |
| `eventbridge` | EventBridge | Messaging | `router = eventbridge "Event Router"` |
| `sqs` | SQS | Messaging | `events = sqs "Order Events"` |
| `eventscheduler` | EventBridge Scheduler | Messaging | `nightly = eventscheduler "Nightly Job"` |
| `stepfunctions` | Step Functions | Messaging | `flow = stepfunctions "Order Flow"` |
| `secretsmanager` | Secrets Manager | Support | `vault = secretsmanager "Secrets"` |
| `cloudwatch` | CloudWatch | Support | `logs = cloudwatch "Monitoring"` |
| `codebuild` | CodeBuild | Support | `pipeline = codebuild "Build Pipeline"` |
| `ecr` | ECR | Support | `images = ecr "Image Registry"` |
| `sagemaker` | SageMaker AI | Support | `agents = sagemaker "AI Agents"` |

### Azure

| Type | Name on the screen | Role in Sketch | Example |
| --- | --- | --- | --- |
| `azurelb` | Azure Load Balancer | Entry | `lb = azurelb "Load Balancer"` |
| `frontdoor` | Azure Front Door | Entry | `cdn = frontdoor "Content Delivery"` |
| `azurewaf` | Azure WAF | Entry | `waf = azurewaf "Firewall"` |
| `apim` | Azure API Management | Entry | `apis = apim "API Management"` |
| `entra` | Entra External ID | Support | `login = entra "Customer Sign-in"` |
| `containerapps` | Container Apps | Compute | `orders = containerapps "Order Service"` |
| `azurefunctions` | Azure Functions | Compute | `resize = azurefunctions "Resize Image"` |
| `aks` | AKS | Compute | `cluster = aks "Cluster"` |
| `azurevm` | Azure Virtual Machines | Compute | `server = azurevm "Server"` |
| `streamanalytics` | Azure Stream Analytics | Compute | `pipeline = streamanalytics "Data Pipeline"` |
| `azuresql` | Azure SQL | Data | `db = azuresql "Order Database"` |
| `cosmosdb` | Cosmos DB | Data | `catalog = cosmosdb "Catalog"` |
| `azureredis` | Azure Managed Redis | Data | `cache = azureredis "Session Cache"` |
| `blobstorage` | Blob Storage | Data | `docs = blobstorage "Documents"` |
| `synapse` | Synapse | Data | `sales = synapse "Sales Analytics"` |
| `servicebus` | Service Bus | Messaging | `events = servicebus "Order Events"` |
| `eventhubs` | Event Hubs | Messaging | `kafka = eventhubs "Event Stream"` |
| `eventgrid` | Event Grid | Messaging | `router = eventgrid "Event Router"` |
| `queuestorage` | Azure Queue Storage | Messaging | `jobs = queuestorage "Job Queue"` |
| `logicapps` | Logic Apps | Messaging | `flow = logicapps "Order Flow"` |
| `keyvault` | Key Vault | Support | `vault = keyvault "Secrets"` |
| `azuremonitor` | Azure Monitor | Support | `logs = azuremonitor "Monitoring"` |
| `azuredevops` | Azure DevOps | Support | `pipeline = azuredevops "Build Pipeline"` |
| `acr` | Azure Container Registry | Support | `images = acr "Image Registry"` |
| `foundry` | Microsoft Foundry | Support | `agents = foundry "AI Agents"` |

### Google Cloud

| Type | Name on the screen | Role in Sketch | Example |
| --- | --- | --- | --- |
| `loadbalancer` | Cloud Load Balancing | Entry | `lb = loadbalancer "Load Balancer"` |
| `cdn` | Cloud CDN | Entry | `cdn = cdn "Content Delivery"` |
| `armor` | Cloud Armor | Entry | `waf = armor "Firewall"` |
| `apigee` | Apigee | Entry | `apis = apigee "API Management"` |
| `identity` | Identity Platform | Support | `login = identity "Customer Sign-in"` |
| `cloudrun` | Cloud Run | Compute | `orders = cloudrun "Order Service"` |
| `functions` | Cloud Run functions | Compute | `resize = functions "Resize Image"` |
| `gke` | GKE | Compute | `cluster = gke "Cluster"` |
| `vm` | Compute Engine | Compute | `server = vm "Server"` |
| `dataflow` | Dataflow | Compute | `pipeline = dataflow "Data Pipeline"` |
| `cloudsql` | Cloud SQL | Data | `db = cloudsql "Order Database"` |
| `alloydb` | AlloyDB | Data | `db = alloydb "Order Database"` |
| `spanner` | Spanner | Data | `ledger = spanner "Ledger"` |
| `firestore` | Firestore | Data | `catalog = firestore "Catalog"` |
| `bigtable` | Bigtable | Data | `metrics = bigtable "Metrics"` |
| `memorystore` | Memorystore | Data | `cache = memorystore "Session Cache"` |
| `storage` | Cloud Storage | Data | `docs = storage "Documents"` |
| `bigquery` | BigQuery | Data | `sales = bigquery "Sales Analytics"` |
| `pubsub` | Pub/Sub | Messaging | `events = pubsub "Order Events"` |
| `eventarc` | Eventarc | Messaging | `router = eventarc "Event Router"` |
| `tasks` | Cloud Tasks | Messaging | `jobs = tasks "Job Queue"` |
| `scheduler` | Cloud Scheduler | Messaging | `nightly = scheduler "Nightly Job"` |
| `workflows` | Workflows | Messaging | `flow = workflows "Order Flow"` |
| `secrets` | Secret Manager | Support | `vault = secrets "Secrets"` |
| `monitoring` | Cloud Monitoring | Support | `logs = monitoring "Monitoring"` |
| `build` | Cloud Build | Support | `pipeline = build "Build Pipeline"` |
| `registry` | Artifact Registry | Support | `images = registry "Image Registry"` |
| `agentplatform` | Agent Platform | Support | `agents = agentplatform "AI Agents"` |
| `managedkafka` | Managed Kafka | Messaging | `kafka = managedkafka "Event Stream"` |

<!-- /list -->

### Other names of types

<!-- list:aliases -->

| Also accepted | Same as |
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

## Error messages

An error shows its line number, and the editor keeps the last valid drawing. A word between `<` and `>` below stands for something of your model.

<!-- list:errors -->

| Message | Why, and what to do |
| --- | --- |
| `could not read this line. Write an element (name = type "Title"), a connection (a -> b), a position (a below b), title, direction, domain, metadata, } or a // comment` | The line fits no form of the language. Compare it with the forms above. |
| `write straight quotes, like "text", and not curly ones` | Text copied from a document often has curly quotes. Replace them with straight ones. |
| `write an element as name = type "Title" "Description" "Technology", with { at the end if it has something inside` | A line with = declares an element, and something in it is missing or out of place: a quote, the title, or a fourth text. |
| `"<name>" cannot be a name. Start with a letter and use only letters, digits and _, without accents or spaces` | A name is how links reach an element. Write it without spaces, hyphens or accents; the title can have them. |
| `write a connection as from -> to "Sentence" "Protocol", or --> for a message. One on each line, texts in quotes` | A line with an arrow is a connection. Check the two names, the quotes and that there is only one arrow. |
| `write the title as title "Name of the diagram"` | The title takes one text between quotes. |
| `write direction horizontal or direction vertical` | A level is drawn either horizontally or vertically. |
| `write a position as element below other, with above, below, right-of or left-of, then own-column or own-row if needed` | A position names the element to move, the side and the element it is placed by. |
| `{ goes at the end of the line that it opens, as in store = system "Store" { or metadata {, and not on a line of its own` | Move the { to the end of the line above. |
| `write the } that closes an element alone on its line` | Put the } on a line of its own. |
| `this } closes nothing. Remove it, or write { at the end of the line of the element` | There is one } more than there are elements opened with {. |
| `"<name>", opened on line <open>, is missing its closing }. Write } alone on a line after what is inside` | An element or a metadata block was opened and never closed. |
| `unknown type "<type>". Write a type such as system, service or database: all are under More types, in the editor` | The type is not in the list of types above. Use the closest one, or a generic one. |
| `"<name>" already names an element at this level, on line <line>. Give this one another name` | Two elements side by side cannot share a name. Elements inside different elements can. |
| `"<name>" is not defined. Declare the element as name = type "Title", or use the name of the element, not its title, with the same capitals and, if needed, its path, like store.api. Block: "<block>"` | A connection or a position uses a name that is not in its block or an outer block: the element was not declared, the title was written instead of the name, the capitals differ, or the path is wrong. |
| `"<name>" is not in "<block>". Did you mean <paths>?` | The name is not in that block or an outer block. An element of another block is reached by the shortest path, such as transfers.api. |
| `with above and below, write own-column, not own-row` | own-row is for the sides left-of and right-of. |
| `with right-of and left-of, write own-row, not own-column` | own-column is for the sides above and below. |
| `"<name>" cannot be placed relative to itself. Name another element after the side` | The same element is on both sides of the position. |
| `"<name>" is not shown at this level. Write the hint at its own level` | A position moves an element of its level, or one shown outside the frame: never the element of the frame, what contains it, or what is deeper inside. |
| `"<name>" is inside the frame and cannot be placed by "<other>", outside it. Name an element inside, or move "<other>" instead` | An outer element can be placed by an inner one, but an inner element cannot be placed by an outer one. |
| `"<name>" already has a hint on line <line>. Keep one, with its elements separated by commas` | Each element takes one position line at each level. With the same side, one line takes several elements. |
| `"<name>" already has a hint on line <line>, with another side. Keep only one of the two` | Each element takes one position line at each level, with a single side. |
| `the hints on lines <lines> contradict each other. Change or remove one of them` | The positions ask for places that cannot all be true. |
| `write a domain as name = domain "Title" "Description" {, then systems: and the names of its systems, and } alone on its line` | A domain is declared as an element, with its systems in a block. The form of before, domain "Name": element, element, works too. |
| `a domain goes at the top level: write it outside the { } of every element` | A domain is a part of the company, on the Overview, and not of a system. |
| `"<name>" is inside another element, and a domain takes only the systems of the Overview` | Write the name of the system that has it inside, and not of the element. |
| `"<name>" is not a system, and a domain has only systems. Take it out of this line` | Everything else stays on the Overview, out of the domains. |
| `"<name>" is already in the domain "<domain>", on line <line>. Keep it in only one` | A system is in one domain only. |
| `the domain "<name>" is already on line <line>. Write it once, with all its systems` | In the form of one line, the name is what tells one domain from another. |
| `a domain has only systems:, direction, positions and metadata inside. Declare the elements and write the connections outside its { }` | The systems of a domain are only named in it. They are declared outside, with what they have inside. |
| `this domain already has its systems on line <line>. Keep them all in that one` | The list is one line, with commas between the names. |
| `a domain takes only a title and a description. Take the third text out` | A domain is not made of a technology: its systems are. |
| `"<name>" is a domain, and a connection goes from one system to another. Write the name of a system, such as <system>` | The drawing joins the arrows of the systems at the domain by itself. |
| `"<name>" is a domain, and a connection goes from one system to another. Write the name of a system` | The domain has no system yet. Declare one and put its name in the list. |
| `metadata goes inside an element: write it between the { } of an element` | Metadata belongs to an element. |
| `write metadata { in lower case and alone on its line, then one key: "value" per line, and } on its own line` | The word metadata and its { stay alone on the line, in lower case. |
| `this element already has a metadata block, on line <line>. Keep all the keys in that one` | An element has a single metadata block. |
| `inside metadata, each line is key: "value". Close the block with }` | The line is not a key and a value. This is also what a missing } shows. |
| `write the key before ":", like squad: "Payments"` | Each value needs a key. |
| `"<name>" cannot be a key. Start with a letter and use only letters, digits and _, without accents or spaces` | Keys follow the rule of names. The value can have spaces and accents. |
| `write the value of "<name>" in quotes: "one value", or "one", "two" for a list` | Every value is a text between quotes, even a number or a date. |
| `put the } that closes metadata alone on the line after "<name>"` | The } cannot share the line with a key. |
| `the key "<name>" is already on line <line>. Write it once, with its values separated by commas` | For more than one value, write them on one line, separated by commas. |

<!-- /list -->

### Messages when moving and pasting

The editor also writes in the text what you do in the drawing, and may refuse to.

<!-- list:editor-errors -->

| Message | Why, and what to do |
| --- | --- |
| `"<name>" is not defined. Declare the element as name = type "Title", or use the name of the element, not its title, with the same capitals and, if needed, its path, like store.api. Block: "<block>"` | The element was removed from the text in the meantime. |
| `an element cannot go inside itself` | Drop the element outside what it contains. |
| `people always stay in the Overview` | A person is not moved into another element. |
| `could not move this element without changing its connections. Move it in the code` | The names in the connections would point elsewhere. Write the paths and move the lines by hand. |
| `could not move this element: "<target>" is hidden by "<shadow>". Rename one of these elements and try again` | An element would hide another needed by a connection or position. Rename one of the named elements and try again. |
| `there are no elements to paste` | Copy an element before pasting. |
| `only systems go in a domain` | It is about moving an element on the screen. Put it inside a system, or leave it on the Overview. |
| `could not paste these elements here` | The copy would not be a valid model at this level. Paste at another level. |

<!-- /list -->
