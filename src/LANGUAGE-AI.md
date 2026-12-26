# Arc23: turn an architecture diagram into `.arc` text

You are given this text and a picture of a software architecture. Write it in the Arc23 language.

## What to answer

- Return only the `.arc` text, with no explanation and no code fence.
- Use the most specific type the picture shows (a product, such as `rds`), and a generic one (`database`) when in doubt.
- Do not invent boxes, connections or protocols that are not in the picture.
- Put inside each system what is inside its frame.
- Mark with a `//` comment what you could not read.

## Syntax

One element on each line:

- `title "Name of the diagram"`
- `name = type "Title" "Description" "Technology"` is a box. Description and technology are optional.
- A box with things inside ends with `{`; `}` alone on a line closes it.
- Inside a box, `metadata {` opens free metadata. Write one `key: "value"` per line; lists use `key: "one", "two"`. Close the block with `}` alone. Keys follow the same naming rules as boxes.
- `a -> b "Sentence" "Protocol"` is a call; `a --> b` is an asynchronous message. Sentence and protocol are optional.
- `direction horizontal` or `direction vertical`, if the picture clearly flows one way.
- `b below a` (also `above`, `left-of`, `right-of`) places a box. Use only when the layout matters.
- `// comment`

## Rules that cause most errors

- A name starts with a letter and has only letters, digits and `_`. No spaces, hyphens or accents. Titles can have them.
- Use straight quotes `"`. A text cannot contain a quote.
- `{` stays on the line of its box. Never `{ }` on one line.
- Declare every box you connect. Do not connect to a type or a title, only to a name.
- Names are looked up in the current block, then outer blocks. A local name hides an outer one: to use the outer box, write the arrow at the top or rename one of the boxes. Use paths such as `store.api` for boxes inside another box.
- Cloud types already add the product name to the technology. Do not repeat it.
- If the editor shows an error, it tells the line: fix that line and return the whole text again.

## Types

<!-- list:short-types -->

Generic:
- person: someone who uses the system
- system: a whole product or application of yours
- web: an application that runs in the browser
- mobile: an application for phones
- gateway: the single entry that routes requests
- service: a backend program that answers requests
- function: a small function run by an event
- worker: a program that works in the background
- auth: sign-in and access control
- database: a relational or general database
- nosql: a database of documents or keys
- warehouse: data kept for analysis
- cache: fast temporary data in memory
- files: files and objects
- queue: messages waiting to be handled, one by one
- streaming: a continuous flow of events
- external: a system of someone else
- ai: an AI model

Inside a service:
- component: a part inside a service
- api: the endpoints a service offers
- rules: the business rules inside a service
- repository: the data access code of a service
- publisher: the part of a service that sends messages
- integration: the part of a service that calls another system

Cloud (on each line: GCP first, then the AWS and Azure equivalents):
- loadbalancer, elb, azurelb: spreads traffic over copies of a service
- cdn, cloudfront, frontdoor: serves content from close to the user
- armor, awswaf, azurewaf: a firewall that blocks web attacks
- apigee, apigateway, apim: a platform that publishes and controls APIs
- identity, cognito, entra: managed sign-in for users
- cloudrun, fargate, containerapps: runs a container without servers to manage
- functions, lambda, azurefunctions: a serverless function
- gke, eks, aks: managed Kubernetes
- vm, ec2, azurevm: a virtual machine
- dataflow, flink, streamanalytics: processes data streams or batches
- cloudsql, rds, azuresql: a managed relational database
- alloydb, aurora: a high performance relational database
- spanner, auroradsql: a relational database spread over regions
- firestore, dynamodb, cosmosdb: a serverless NoSQL database
- bigtable: a NoSQL database for very large volumes
- memorystore, elasticache, azureredis: a managed cache, such as Redis
- storage, s3, blobstorage: object storage
- bigquery, redshift, synapse: a data warehouse
- pubsub, sns, sqs, servicebus: passes messages between services, by topics or queues
- eventarc, eventbridge, eventgrid: routes events to whoever handles them
- tasks, queuestorage: a queue of work to run later
- scheduler, eventscheduler: starts work at set times
- workflows, stepfunctions, logicapps: runs a sequence of steps
- secrets, secretsmanager, keyvault: keeps passwords and keys
- monitoring, cloudwatch, azuremonitor: metrics, logs and alerts
- build, codebuild, azuredevops: builds and delivers the software
- registry, ecr, acr: keeps container images and packages
- agentplatform, sagemaker, foundry: builds and runs AI models and agents
- managedkafka, msk, eventhubs: managed Kafka, a continuous flow of events

<!-- /list -->

## Example

```arc
title "Online Store"

customer = person "Customer"
payments = external "Payment Provider"

store = system "Online Store" {
  site = web "Web Shop" "Catalog and cart" "React"
  api = cloudrun "Order Service" "Handles orders" "Java"
  db = cloudsql "Orders" "" "PostgreSQL"
  events = pubsub "Order Events"
  mail = cloudrun "Mail Service"   // the technology could not be read

  site -> api "Sends orders to" "JSON/HTTPS"
  api -> db "Reads and writes in" "JDBC"
  api --> events "Publishes to"
  mail -> events "Listens to"
}

customer -> store.site "Buys in" "HTTPS"
store.api -> payments "Charges through" "HTTPS"
```
