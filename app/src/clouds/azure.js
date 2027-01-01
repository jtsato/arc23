// Microsoft Azure: all that the tool knows about this cloud. What each field is, in docs/CONTRIBUTING.md.
(Arc23 => {
  (Arc23.CLOUD_LIST ??= []).push({
    id: 'azure',
    name: 'Azure',
    fullName: 'Microsoft Azure',
    manualName: 'Azure',
    place: 2,
    color: { light: '#007a87', dark: '#55d6e4' },
    glow: { light: '#1fc6d8', dark: '#55d6e4' },
    // in the place of service, database, queue, gateway, files, warehouse and nosql
    toolbar: ['containerapps', 'azuresql', 'servicebus', 'apim', 'blobstorage', 'synapse', 'cosmosdb'],
    // prettier-ignore
    kinds: {
      azurelb: { name: 'Azure Load Balancer', role: 'entry', icon: 'one-to-three', shape: 'box', fullName: 'Azure Load Balancer', like: 'loadbalancer' },
      frontdoor: { name: 'Azure Front Door', role: 'entry', icon: 'globe', shape: 'box', fullName: 'Azure Front Door', like: 'cdn' },
      azurewaf: { name: 'Azure WAF', role: 'entry', icon: 'shield', shape: 'box', fullName: 'Azure Web Application Firewall', like: 'armor' },
      apim: { name: 'Azure API Management', role: 'entry', icon: 'fork', shape: 'box', fullName: 'Azure API Management', like: 'apigee' },
      entra: { name: 'Entra External ID', role: 'support', icon: 'padlock', shape: 'box', fullName: 'Microsoft Entra External ID', like: 'identity' },
      containerapps: { name: 'Container Apps', role: 'compute', icon: 'cube', shape: 'service', fullName: 'Azure Container Apps', like: 'cloudrun' },
      azurefunctions: { name: 'Azure Functions', role: 'compute', icon: 'lightning', shape: 'service', fullName: 'Azure Functions', like: 'functions' },
      aks: { name: 'AKS', role: 'compute', icon: 'hexagons', shape: 'service', fullName: 'Azure Kubernetes Service', like: 'gke' },
      azurevm: { name: 'Azure Virtual Machines', role: 'compute', icon: 'rack', shape: 'service', fullName: 'Azure Virtual Machines', like: 'vm' },
      streamanalytics: { name: 'Azure Stream Analytics', role: 'compute', icon: 'merging-dots', shape: 'service', fullName: 'Azure Stream Analytics', like: 'dataflow' },
      azuresql: { name: 'Azure SQL', role: 'data', icon: 'cylinder', shape: 'database', fullName: 'Azure SQL Database', like: 'cloudsql' },
      cosmosdb: { name: 'Cosmos DB', role: 'data', icon: 'documents', shape: 'database', fullName: 'Azure Cosmos DB', like: 'firestore' },
      azureredis: { name: 'Azure Managed Redis', role: 'data', icon: 'layers', shape: 'database', fullName: 'Azure Managed Redis', like: 'memorystore' },
      blobstorage: { name: 'Blob Storage', role: 'data', icon: 'bucket', shape: 'bucket', fullName: 'Azure Blob Storage', like: 'storage' },
      synapse: { name: 'Synapse', role: 'data', icon: 'magnifier', shape: 'database', fullName: 'Azure Synapse Analytics', like: 'bigquery' },
      servicebus: { name: 'Service Bus', role: 'messaging', icon: 'hub', shape: 'queue', fullName: 'Azure Service Bus', like: 'pubsub' },
      eventhubs: { name: 'Event Hubs', role: 'messaging', icon: 'waves', shape: 'queue', fullName: 'Azure Event Hubs', like: 'managedkafka' },
      eventgrid: { name: 'Event Grid', role: 'messaging', icon: 'fan-out', shape: 'box', fullName: 'Azure Event Grid', like: 'eventarc' },
      queuestorage: { name: 'Azure Queue Storage', role: 'messaging', icon: 'checklist', shape: 'queue', fullName: 'Azure Queue Storage', like: 'tasks' },
      logicapps: { name: 'Logic Apps', role: 'messaging', icon: 'flowchart', shape: 'box', fullName: 'Azure Logic Apps', like: 'workflows' },
      keyvault: { name: 'Key Vault', role: 'support', icon: 'key', shape: 'box', fullName: 'Azure Key Vault', like: 'secrets' },
      azuremonitor: { name: 'Azure Monitor', role: 'support', icon: 'line-chart', shape: 'box', fullName: 'Azure Monitor', like: 'monitoring' },
      azuredevops: { name: 'Azure DevOps', role: 'support', icon: 'hammer', shape: 'box', fullName: 'Azure DevOps', like: 'build' },
      acr: { name: 'Azure Container Registry', role: 'support', icon: 'archive-box', shape: 'box', fullName: 'Azure Container Registry', like: 'registry' },
      foundry: { name: 'Microsoft Foundry', role: 'support', icon: 'chip', shape: 'box', fullName: 'Microsoft Foundry', like: 'agentplatform' },
    },
  });
})(typeof module === 'object' ? require('../namespace.js') : (globalThis.Arc23 ??= {}));
