title "Always-on agent"
// Based on the article "Building always-on agents", by Anthropic:
// https://claude.com/resources/articles/building-always-on-agents
// The article describes the pattern without naming products. Protocols appear only where it mentions them or the term is direct.

// Element...: name = kind "Title" "Description" "Technology"
// Connection: source -> target "Sentence that links the two" "Protocol"

user = person "User" "Talks to it and approves actions"
sources = external "Event sources" "Webhooks and background jobs"

agent = system "Always-on agent" "Wakes up with events, works and reports back" {
  handler = gateway "Event handler" "Records fast and wakes the worker" "HTTP"
  inbox = database "Event inbox" "One row per event, no repeats" "Table"
  worker = worker "Worker" "Reads what is pending and starts the run" "Background"

  run = service "Agent run" "Works inside a session" {
    loop = ai "Agent loop" "Thinks, uses tools and decides"
    session = files "Session" "Messages and calls made"
    permissions = rules "Permissions" "Allows, blocks or asks for approval"
    tools = integration "Tools" "Actions in other systems"

    loop -> session "Resumes and records the conversation in the"
    loop -> permissions "Asks for each action from the"
    permissions -> tools "Allows the use of the"
  }

  memory = files "Memory" "Instructions, notes and progress" "Files"
  timers = database "Timers" "Follow-ups and schedules" "Table"
  scheduler = worker "Scheduler" "Fires what is due" "Background"
  outbox = database "Outbox" "Messages to deliver" "Table"
  dispatcher = worker "Dispatcher" "Sends what is pending" "Background"
  proxy = auth "Credential proxy" "The agent never sees the passwords"

  handler -> inbox "Records each event in the"
  handler --> worker "Wakes the"
  worker -> inbox "Reads what is pending and marks what is done in the"
  worker -> run.loop "Starts the"
  run.loop -> memory "Reads and updates the"
  run.loop -> timers "Books a follow-up in the"
  run.loop -> outbox "Leaves messages and approval requests in the"
  run.tools -> proxy "Calls other systems through the"
  scheduler -> timers "Checks from time to time the"
  scheduler -> inbox "Creates an event in the"
  dispatcher -> outbox "Reads what is pending in the"
}

claude = external "Claude" "Model that drives the agent"
services = external "Other systems" "Where the agent acts"

sources --> agent.handler "Report that something happened to the" "Webhook, HTTP"
user -> agent.handler "Sends messages and answers to the" "HTTP"
agent.run.loop -> claude "Asks for the next step from" "Messages API"
agent.proxy -> services "Adds the credential and calls the"
agent.dispatcher --> user "Delivers messages and requests to the"
