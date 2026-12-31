title "Internet Banking System"
// Adapted from the example diagrams of the C4 model, by Simon Brown: https://c4model.com/diagrams
// License: CC BY 4.0, https://creativecommons.org/licenses/by/4.0/
// Changes: written in the Arc23 language, with its types, colors and legend. The texts are the ones of the site.
// Each arrow is written once, at the deepest level, and Arc23 shows it in the levels above

// Element...: name = kind "Title" "Description" "Technology"
// Connection: source -> target "Sentence that links the two" "Protocol"

customer = person "Personal Banking Customer" "A customer of the bank with one or more personal bank accounts."

banking = system "Internet Banking System" "Allows customers to view information about their bank accounts and make payments via the web." {
  content = files "Static Content" "HTML, CSS, JavaScript, etc." "Directory"
  ui = web "UI" "Single-page app that provides Internet banking functionality to customers via their web browser." "JavaScript and Angular"

  backend = service "Backend" "Provides Internet banking functionality via a JSON/HTTP API." "Java and Spring Boot" {
    statementApi = api "Statement API" "API endpoint for access to PDF statements." "Spring MVC"
    signInApi = api "Sign In API" "API endpoint for customer sign in." "Spring MVC"
    accountsApi = api "Accounts Summary API" "API endpoint for bank accounts summary information." "Spring MVC"
    statement = component "Statement Component" "Provides access to PDF statements." "Spring Bean"
    security = component "Security Component" "Provides functionality related to signing in, changing passwords, etc." "Spring Bean"
    mail = component "Email Component" "Sends e-mails to users." "Spring Bean"
    coreAdapter = component "Core Banking System Adapter" "A Java wrapper around the API provided by the Core Banking System." "Spring Bean"

    statementApi -> statement "Requests statements from"
    statementApi -> security "Validates authentication token using"
    signInApi -> security "Validates credentials using"
    accountsApi -> security "Validates authentication token using"
    accountsApi -> coreAdapter "Requests lists of bank accounts from"
    statement -> coreAdapter "Requests statement information from"
    security -> mail "Sends emails using"
  }

  store = files "Statement Store" "Bank account statements rendered as PDF files." "Amazon Web Services S3 Bucket"
  database = database "Database" "User account information, access logs, etc." "MySQL Database Schema"

  content -> ui "Delivers"
  ui -> backend.statementApi "Requests statements from" "JSON/HTTP"
  ui -> backend.signInApi "Makes sign in requests to" "JSON/HTTP"
  ui -> backend.accountsApi "Requests a list of bank accounts from" "JSON/HTTP"
  backend.statement -> store "Reads from and writes to" "AWS S3 API/HTTP"
  backend.security -> database "Reads from and writes to" "MySQL protocol"
}

ses = external "Amazon Web Services Simple Email Service" "Cloud-based email service provider."
core = external "Core Banking System" "Handles core banking functions including customer information, bank account management, transactions, etc."

customer -> banking.ui "Views account balances and makes payments using"
customer -> banking.content "Loads the UI from"
banking.backend.mail -> ses "Sends e-mails to customers using" "AWS SES API/HTTP"
banking.backend.coreAdapter -> core "Makes API requests to" "XML/HTTPS"
ses -> customer "Sends e-mails to"
