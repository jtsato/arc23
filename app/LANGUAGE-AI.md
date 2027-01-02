# Arc23: turn an architecture diagram into `.arc` text

You are given this text and a picture of a software architecture. Write it in the Arc23 language.

## What to answer

- Return only the `.arc` text, with no explanation and no code fence.
- Use the most specific type the picture shows (a product, such as `rds`), and a generic one (`database`) when in doubt.
- Do not invent elements, connections or protocols that are not in the picture.
- Put inside each system what is inside its frame. A frame of the whole company, around several systems, is not an element: write the systems at the top, and the frame shows by itself, with the `title`. A frame around some of those systems, such as a department or a business area, is a `domain`. Who is inside it is `staff`; customers are `person`.
- A frame of infrastructure (a cloud, account, region, VPC, subnet, cluster or resource group) is not an element either: write what is inside it as if the frame were not there.
- A service of another company that the system calls, such as a payment provider, is `external`. Drawn inside a frame of infrastructure, it still goes at the top. A database or a tool that the team uses as part of its own system takes the type of what it does, inside that system, whoever makes it. Devices, such as sensors, are `external`.
- A solid line is `->`, a dashed one is `-->`. A line with a head at both ends is two arrows, one each way; only the first has the sentence.
- Without a title in the picture, leave `title` out.
- Copy the titles and sentences as they are written, in their language. Leave out the numbers of steps, and the words that only say the type, such as `[Container: Java]`: there, the technology is `Java`.
- Mark with a `//` comment, alone or at the end of a line, what you could not read.

## Syntax

One statement on each line:

- `title "Name of the diagram"`
- `name = type "Title" "Description" "Technology"` is an element. Description and technology are optional: a programming language, framework or product is the technology, and the rest is the description. To give only the technology, leave the description empty: `db = database "Orders" "" "PostgreSQL"`.
- An element with things inside ends with `{`; `}` alone on a line closes it.
- Inside an element, `metadata {` opens free metadata. Write one `key: "value"` per line; lists use `key: "one", "two"`. Close the block with `}` alone. Keys follow the same naming rules as elements.
- `a -> b "Sentence" "Protocol"` is a call; `a --> b` is an asynchronous message. Sentence and protocol are optional; a protocol alone is `a -> b "" "MQTT"`. Do not connect an element to itself: that is not drawn.
- `direction horizontal` or `direction vertical`, if the picture clearly flows one way.
- `b below a` (also `above`, `left-of`, `right-of`) places an element. Use only when the layout matters.
- `name = domain "Title" "Description" {`, at the top level, groups systems of the same subject: inside it, one line `systems: a, b` with the names of systems declared outside, and `}`. Use only when the picture has one. Only `system` elements go in it, each in one domain, and no connection goes to it: connect its systems.
- `// comment`

## Rules that cause most errors

- A name starts with a letter and has only letters, digits and `_`. No spaces, hyphens or accents. Titles can have them.
- Use straight quotes `"`. A text cannot contain a quote.
- `{` stays on the line of its element. Never `{ }` on one line.
- Declare every element you connect. Do not connect to a type or a title, only to a name.
- Names are looked up in the current block, then outer blocks. A local name hides an outer one: to use the outer element, write the arrow at the top or rename one of the elements. Use paths such as `store.api` or `store.api.rules` for elements inside another element.
- Cloud types already add the product name to the technology. Do not repeat it.
- If the editor shows an error, it tells the line: fix that line and return the whole text again.

## Types

<!-- list:short-types -->

Cloud-agnostic:
- person: someone who uses the system
- staff: someone who works in the company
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

Cloud (on each line: AWS first, then the Azure and GCP equivalents):
- elb, azurelb, loadbalancer: spreads traffic over copies of a service
- cloudfront, frontdoor, cdn: serves content from close to the user
- awswaf, azurewaf, armor: a firewall that blocks web attacks
- apigateway, apim, apigee: a platform that publishes and controls APIs
- cognito, entra, identity: managed sign-in for users
- fargate, containerapps, cloudrun: runs a container without servers to manage
- lambda, azurefunctions, functions: a serverless function
- eks, aks, gke: managed Kubernetes
- ec2, azurevm, vm: a virtual machine
- flink, streamanalytics, dataflow: processes data streams or batches
- rds, azuresql, cloudsql: a managed relational database
- aurora, alloydb: a high performance relational database
- auroradsql, spanner: a relational database spread over regions
- dynamodb, cosmosdb, firestore: a serverless NoSQL database
- bigtable: a NoSQL database for very large volumes
- elasticache, azureredis, memorystore: a managed cache, such as Redis
- s3, blobstorage, storage: object storage
- redshift, synapse, bigquery: a data warehouse
- sns, sqs, servicebus, pubsub: passes messages between services, by topics or queues
- eventbridge, eventgrid, eventarc: routes events to whoever handles them
- queuestorage, tasks: a queue of work to run later
- eventscheduler, scheduler: starts work at set times
- stepfunctions, logicapps, workflows: runs a sequence of steps
- secretsmanager, keyvault, secrets: keeps passwords and keys
- cloudwatch, azuremonitor, monitoring: metrics, logs and alerts
- codebuild, azuredevops, build: builds and delivers the software
- ecr, acr, registry: keeps container images and packages
- sagemaker, foundry, agentplatform: builds and runs AI models and agents
- msk, eventhubs, managedkafka: managed Kafka, a continuous flow of events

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
