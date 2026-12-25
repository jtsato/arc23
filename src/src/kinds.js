// Kinds of box: the role of each one, the products of the clouds and the accepted names.
(Arc23 => {
  const { line, rect, ICONS } = Arc23;

  // the role of each kind; the color of each role comes from colors.js
  const PEOPLE = 'people',
    ENTRY = 'entry',
    COMPUTE = 'compute',
    DATA = 'data',
    MESSAGING = 'messaging',
    COMPONENT = 'component',
    EXTERNAL = 'external',
    SUPPORT = 'support';

  const KIND_COLORS = {
    person: PEOPLE,
    web: ENTRY,
    mobile: ENTRY,
    gateway: ENTRY,
    system: COMPUTE,
    service: COMPUTE,
    function: COMPUTE,
    worker: COMPUTE,
    component: COMPONENT,
    api: ENTRY,
    rules: COMPUTE,
    repository: DATA,
    publisher: MESSAGING,
    integration: EXTERNAL,
    auth: SUPPORT,
    database: DATA,
    nosql: DATA,
    warehouse: DATA,
    cache: DATA,
    files: DATA,
    queue: MESSAGING,
    streaming: MESSAGING,
    external: EXTERNAL,
    ai: SUPPORT,
  };

  ICONS.external = [
    [
      'L',
      [
        [10, 4],
        [3, 4],
        [3, 21],
        [20, 21],
        [20, 14],
      ],
    ],
    [
      'L',
      [
        [14, 3],
        [21, 3],
        [21, 10],
      ],
    ],
    [
      'L',
      [
        [21, 3],
        [11, 13],
      ],
    ],
  ];

  const GCP = {
    loadbalancer: [
      'Cloud Load Balancing',
      ENTRY,
      [
        ['R', 9, 2, 6, 6],
        ['R', 1, 16, 6, 6],
        ['R', 9, 16, 6, 6],
        ['R', 17, 16, 6, 6],
        [
          'L',
          [
            [12, 8],
            [12, 16],
          ],
        ],
        [
          'L',
          [
            [4, 16],
            [4, 12],
            [20, 12],
            [20, 16],
          ],
        ],
      ],
    ],
    cdn: [
      'Cloud CDN',
      ENTRY,
      [
        ['C', 12, 12, 10, 10],
        ['C', 12, 12, 4, 10],
        [
          'L',
          [
            [2, 12],
            [22, 12],
          ],
        ],
      ],
    ],
    armor: [
      'Cloud Armor',
      ENTRY,
      [
        [
          'L',
          [
            [12, 2],
            [21, 5],
            [21, 12],
            [18.5, 17],
            [12, 22],
            [5.5, 17],
            [3, 12],
            [3, 5],
            [12, 2],
          ],
        ],
        [
          'L',
          [
            [8, 12],
            [11, 15],
            [16, 9],
          ],
        ],
      ],
    ],
    apigee: ['Apigee', ENTRY, ICONS.gateway],
    identity: ['Identity Platform', SUPPORT, ICONS.auth],
    cloudrun: ['Cloud Run', COMPUTE, ICONS.service],
    functions: ['Cloud Run functions', COMPUTE, ICONS.function],
    gke: [
      'GKE',
      COMPUTE,
      [
        [
          'L',
          [
            [12.0, 1.5],
            [16.33, 4.0],
            [16.33, 9.0],
            [12.0, 11.5],
            [7.67, 9.0],
            [7.67, 4.0],
            [12.0, 1.5],
          ],
        ],
        [
          'L',
          [
            [6.5, 11.5],
            [10.83, 14.0],
            [10.83, 19.0],
            [6.5, 21.5],
            [2.17, 19.0],
            [2.17, 14.0],
            [6.5, 11.5],
          ],
        ],
        [
          'L',
          [
            [17.5, 11.5],
            [21.83, 14.0],
            [21.83, 19.0],
            [17.5, 21.5],
            [13.17, 19.0],
            [13.17, 14.0],
            [17.5, 11.5],
          ],
        ],
      ],
      'Google Kubernetes Engine',
    ],
    vm: [
      'Compute Engine',
      COMPUTE,
      [
        ['R', 2, 3, 20, 8],
        ['R', 2, 13, 20, 8],
        [
          'L',
          [
            [6, 7],
            [8, 7],
          ],
        ],
        [
          'L',
          [
            [6, 17],
            [8, 17],
          ],
        ],
        [
          'L',
          [
            [14, 7],
            [18, 7],
          ],
        ],
        [
          'L',
          [
            [14, 17],
            [18, 17],
          ],
        ],
      ],
    ],
    dataflow: [
      'Dataflow',
      COMPUTE,
      [
        ['C', 4, 6, 2.5, 2.5],
        ['C', 4, 18, 2.5, 2.5],
        ['C', 12, 12, 2.5, 2.5],
        ['C', 20, 12, 2.5, 2.5],
        [
          'L',
          [
            [6, 7.5],
            [10, 10.5],
          ],
        ],
        [
          'L',
          [
            [6, 16.5],
            [10, 13.5],
          ],
        ],
        [
          'L',
          [
            [14.5, 12],
            [17.5, 12],
          ],
        ],
      ],
    ],
    cloudsql: ['Cloud SQL', DATA, ICONS.database],
    alloydb: [
      'AlloyDB',
      DATA,
      [
        ['C', 9, 5, 7, 2.8],
        [
          'L',
          [
            [2, 5],
            [2, 19],
          ],
        ],
        [
          'L',
          [
            [9.0, 21.8],
            [8.22, 21.78],
            [7.44, 21.73],
            [6.69, 21.64],
            [5.96, 21.52],
            [5.28, 21.37],
            [4.64, 21.19],
            [4.05, 20.98],
            [3.53, 20.75],
            [3.07, 20.49],
            [2.69, 20.21],
            [2.39, 19.92],
            [2.18, 19.62],
            [2.04, 19.31],
            [2.0, 19.0],
          ],
        ],
        [
          'L',
          [
            [16, 5],
            [16, 9],
          ],
        ],
        [
          'L',
          [
            [12.5, 14.42],
            [11.56, 14.61],
            [10.56, 14.73],
            [9.52, 14.79],
            [8.48, 14.79],
            [7.44, 14.73],
            [6.44, 14.61],
            [5.5, 14.42],
            [4.64, 14.19],
            [3.87, 13.9],
            [3.22, 13.58],
            [2.69, 13.21],
            [2.31, 12.83],
            [2.08, 12.42],
            [2.0, 12.0],
          ],
        ],
        [
          'L',
          [
            [18, 11],
            [12, 18],
            [17, 18],
            [16, 23],
            [22, 16],
            [17, 16],
            [18, 11],
          ],
        ],
      ],
    ],
    spanner: [
      'Spanner',
      DATA,
      [
        ['C', 12, 12, 10, 10],
        ['C', 12, 12, 4, 10],
        [
          'L',
          [
            [3.3, 7],
            [20.7, 7],
          ],
        ],
        [
          'L',
          [
            [3.3, 17],
            [20.7, 17],
          ],
        ],
        [
          'L',
          [
            [2, 12],
            [22, 12],
          ],
        ],
      ],
    ],
    firestore: [
      'Firestore',
      DATA,
      [
        [
          'L',
          [
            [8, 2],
            [16, 2],
            [21, 7],
            [21, 17],
            [8, 17],
            [8, 2],
          ],
        ],
        [
          'L',
          [
            [16, 2],
            [16, 7],
            [21, 7],
          ],
        ],
        [
          'L',
          [
            [8, 7],
            [3, 7],
            [3, 22],
            [16, 22],
            [16, 17],
          ],
        ],
        [
          'L',
          [
            [11.5, 11],
            [17.5, 11],
          ],
        ],
        [
          'L',
          [
            [11.5, 14],
            [15.5, 14],
          ],
        ],
      ],
    ],
    bigtable: [
      'Bigtable',
      DATA,
      [
        ['R', 2, 3, 20, 18],
        [
          'L',
          [
            [2, 9],
            [22, 9],
          ],
        ],
        [
          'L',
          [
            [2, 15],
            [22, 15],
          ],
        ],
        [
          'L',
          [
            [9, 3],
            [9, 21],
          ],
        ],
        [
          'L',
          [
            [15.5, 3],
            [15.5, 21],
          ],
        ],
      ],
    ],
    memorystore: ['Memorystore', DATA, ICONS.cache],
    storage: [
      'Cloud Storage',
      DATA,
      [
        ['C', 12, 5, 9, 3],
        [
          'L',
          [
            [3, 5],
            [5.5, 20],
          ],
        ],
        [
          'L',
          [
            [21, 5],
            [18.5, 20],
          ],
        ],
        [
          'L',
          [
            [18.5, 20.0],
            [18.34, 20.45],
            [17.86, 20.87],
            [17.08, 21.25],
            [16.05, 21.56],
            [14.82, 21.8],
            [13.45, 21.95],
            [12.0, 22.0],
            [10.55, 21.95],
            [9.18, 21.8],
            [7.95, 21.56],
            [6.92, 21.25],
            [6.14, 20.87],
            [5.66, 20.45],
            [5.5, 20.0],
          ],
        ],
      ],
    ],
    bigquery: [
      'BigQuery',
      DATA,
      [
        ['C', 10, 10, 8, 8],
        [
          'L',
          [
            [15.8, 15.8],
            [22, 22],
          ],
        ],
        [
          'L',
          [
            [6.5, 10],
            [6.5, 13],
          ],
        ],
        [
          'L',
          [
            [10, 6],
            [10, 14],
          ],
        ],
        [
          'L',
          [
            [13.5, 8.5],
            [13.5, 13],
          ],
        ],
      ],
    ],
    pubsub: [
      'Pub/Sub',
      MESSAGING,
      [
        ['C', 12, 12, 3.5, 3.5],
        ['C', 4, 4, 2, 2],
        ['C', 20, 4, 2, 2],
        ['C', 12, 22, 2, 2],
        [
          'L',
          [
            [9.6, 9.5],
            [5.5, 5.5],
          ],
        ],
        [
          'L',
          [
            [14.4, 9.5],
            [18.5, 5.5],
          ],
        ],
        [
          'L',
          [
            [12, 15.5],
            [12, 20],
          ],
        ],
      ],
    ],
    eventarc: [
      'Eventarc',
      MESSAGING,
      [
        ['C', 4, 12, 2.5, 2.5],
        [
          'L',
          [
            [6.5, 12],
            [11, 12],
          ],
        ],
        [
          'L',
          [
            [21, 4],
            [16, 4],
            [11, 12],
            [16, 20],
            [21, 20],
          ],
        ],
        [
          'L',
          [
            [11, 12],
            [21, 12],
          ],
        ],
        [
          'L',
          [
            [19, 2],
            [21, 4],
            [19, 6],
          ],
        ],
        [
          'L',
          [
            [19, 10],
            [21, 12],
            [19, 14],
          ],
        ],
        [
          'L',
          [
            [19, 18],
            [21, 20],
            [19, 22],
          ],
        ],
      ],
    ],
    tasks: [
      'Cloud Tasks',
      MESSAGING,
      [
        [
          'L',
          [
            [2, 5],
            [4, 7],
            [7, 3],
          ],
        ],
        [
          'L',
          [
            [2, 12],
            [4, 14],
            [7, 10],
          ],
        ],
        [
          'L',
          [
            [2, 19],
            [4, 21],
            [7, 17],
          ],
        ],
        [
          'L',
          [
            [11, 5],
            [22, 5],
          ],
        ],
        [
          'L',
          [
            [11, 12],
            [22, 12],
          ],
        ],
        [
          'L',
          [
            [11, 19],
            [22, 19],
          ],
        ],
      ],
    ],
    scheduler: [
      'Cloud Scheduler',
      MESSAGING,
      [
        ['C', 12, 12, 10, 10],
        [
          'L',
          [
            [12, 6],
            [12, 12],
            [16, 14],
          ],
        ],
      ],
    ],
    workflows: [
      'Workflows',
      MESSAGING,
      [
        ['R', 8, 1, 8, 6],
        ['R', 1, 17, 8, 6],
        ['R', 15, 17, 8, 6],
        [
          'L',
          [
            [12, 7],
            [12, 12],
          ],
        ],
        [
          'L',
          [
            [5, 17],
            [5, 12],
            [19, 12],
            [19, 17],
          ],
        ],
      ],
    ],
    secrets: [
      'Secret Manager',
      SUPPORT,
      [
        ['C', 7, 16, 5, 5],
        [
          'L',
          [
            [10.6, 12.4],
            [21, 2],
          ],
        ],
        [
          'L',
          [
            [17, 6],
            [21, 10],
          ],
        ],
        [
          'L',
          [
            [14, 9],
            [16.5, 11.5],
          ],
        ],
      ],
    ],
    monitoring: [
      'Cloud Monitoring',
      SUPPORT,
      [
        [
          'L',
          [
            [2, 2],
            [2, 22],
            [22, 22],
          ],
        ],
        [
          'L',
          [
            [6, 16],
            [10, 10],
            [14, 13],
            [20, 5],
          ],
        ],
      ],
    ],
    build: [
      'Cloud Build',
      SUPPORT,
      [
        [
          'L',
          [
            [14, 4],
            [20, 10],
            [17, 13],
            [11, 7],
            [14, 4],
          ],
        ],
        [
          'L',
          [
            [13, 10],
            [3, 20],
          ],
        ],
        [
          'L',
          [
            [15, 11],
            [5, 22],
            [3, 20],
          ],
        ],
      ],
    ],
    registry: [
      'Artifact Registry',
      SUPPORT,
      [rect(1.5, 3, 21, 6), line([3.5, 9], [3.5, 21.5], [20.5, 21.5], [20.5, 9]), line([9, 13.5], [15, 13.5])],
    ],
    agentplatform: ['Agent Platform', SUPPORT, ICONS.ai],
    // a short name, so that the box of Sketch does not cut it
    managedkafka: ['Managed Kafka', MESSAGING, ICONS.streaming, 'Managed Service for Apache Kafka'],
  };

  // AWS and Azure: [name, the GCP type it is like, full name]. The role, the icon and the shape are those of that type
  const AWS = {
    elb: ['Elastic Load Balancing', 'loadbalancer', 'Elastic Load Balancing'],
    cloudfront: ['CloudFront', 'cdn', 'Amazon CloudFront'],
    awswaf: ['AWS WAF', 'armor', 'AWS WAF'],
    apigateway: ['Amazon API Gateway', 'apigee', 'Amazon API Gateway'],
    cognito: ['Cognito', 'identity', 'Amazon Cognito'],
    fargate: ['Fargate', 'cloudrun', 'AWS Fargate'],
    lambda: ['Lambda', 'functions', 'AWS Lambda'],
    eks: ['EKS', 'gke', 'Amazon EKS'],
    ec2: ['EC2', 'vm', 'Amazon EC2'],
    flink: ['Managed Flink', 'dataflow', 'Managed Service for Apache Flink'],
    rds: ['RDS', 'cloudsql', 'Amazon RDS'],
    aurora: ['Aurora', 'alloydb', 'Amazon Aurora'],
    auroradsql: ['Aurora DSQL', 'spanner', 'Amazon Aurora DSQL'],
    dynamodb: ['DynamoDB', 'firestore', 'Amazon DynamoDB'],
    elasticache: ['ElastiCache', 'memorystore', 'Amazon ElastiCache'],
    s3: ['S3', 'storage', 'Amazon S3'],
    redshift: ['Redshift', 'bigquery', 'Amazon Redshift'],
    sns: ['SNS', 'pubsub', 'Amazon SNS'],
    msk: ['MSK', 'managedkafka', 'Amazon MSK'],
    eventbridge: ['EventBridge', 'eventarc', 'Amazon EventBridge'],
    sqs: ['SQS', 'pubsub', 'Amazon SQS'],
    eventscheduler: ['EventBridge Scheduler', 'scheduler', 'Amazon EventBridge Scheduler'],
    stepfunctions: ['Step Functions', 'workflows', 'AWS Step Functions'],
    secretsmanager: ['Secrets Manager', 'secrets', 'AWS Secrets Manager'],
    cloudwatch: ['CloudWatch', 'monitoring', 'Amazon CloudWatch'],
    codebuild: ['CodeBuild', 'build', 'AWS CodeBuild'],
    ecr: ['ECR', 'registry', 'Amazon ECR'],
    sagemaker: ['SageMaker AI', 'agentplatform', 'Amazon SageMaker AI'],
  };

  const AZURE = {
    azurelb: ['Azure Load Balancer', 'loadbalancer', 'Azure Load Balancer'],
    frontdoor: ['Azure Front Door', 'cdn', 'Azure Front Door'],
    azurewaf: ['Azure WAF', 'armor', 'Azure Web Application Firewall'],
    apim: ['Azure API Management', 'apigee', 'Azure API Management'],
    entra: ['Entra External ID', 'identity', 'Microsoft Entra External ID'],
    containerapps: ['Container Apps', 'cloudrun', 'Azure Container Apps'],
    azurefunctions: ['Azure Functions', 'functions', 'Azure Functions'],
    aks: ['AKS', 'gke', 'Azure Kubernetes Service'],
    azurevm: ['Azure Virtual Machines', 'vm', 'Azure Virtual Machines'],
    streamanalytics: ['Azure Stream Analytics', 'dataflow', 'Azure Stream Analytics'],
    azuresql: ['Azure SQL', 'cloudsql', 'Azure SQL Database'],
    cosmosdb: ['Cosmos DB', 'firestore', 'Azure Cosmos DB'],
    azureredis: ['Azure Managed Redis', 'memorystore', 'Azure Managed Redis'],
    blobstorage: ['Blob Storage', 'storage', 'Azure Blob Storage'],
    synapse: ['Synapse', 'bigquery', 'Azure Synapse Analytics'],
    servicebus: ['Service Bus', 'pubsub', 'Azure Service Bus'],
    eventhubs: ['Event Hubs', 'managedkafka', 'Azure Event Hubs'],
    eventgrid: ['Event Grid', 'eventarc', 'Azure Event Grid'],
    queuestorage: ['Azure Queue Storage', 'tasks', 'Azure Queue Storage'],
    logicapps: ['Logic Apps', 'workflows', 'Azure Logic Apps'],
    keyvault: ['Key Vault', 'secrets', 'Azure Key Vault'],
    azuremonitor: ['Azure Monitor', 'monitoring', 'Azure Monitor'],
    azuredevops: ['Azure DevOps', 'build', 'Azure DevOps'],
    acr: ['Azure Container Registry', 'registry', 'Azure Container Registry'],
    foundry: ['Microsoft Foundry', 'agentplatform', 'Microsoft Foundry'],
  };

  // the products of all the clouds: [name, role, icon, full name, the GCP type it is like]. In GCP the full name is there only when the name is not it
  const PRODUCTS = { ...GCP };
  for (const [kind, [name, like, full]] of Object.entries({ ...AWS, ...AZURE }))
    PRODUCTS[kind] = [name, GCP[like][1], GCP[like][2], full, like];

  // the Portuguese names of the first versions still work
  const PORTUGUESE_KINDS = {
    pessoa: 'person',
    sistema: 'system',
    servico: 'service',
    componente: 'component',
    regras: 'rules',
    repositorio: 'repository',
    publicador: 'publisher',
    integracao: 'integration',
    funcao: 'function',
    banco: 'database',
    arquivos: 'files',
    fila: 'queue',
    externo: 'external',
    ia: 'ai',
  };

  const KIND_ALIASES = {
    ...PORTUGUESE_KINDS,
    db: 'database',
    cloudfunctions: 'functions',
    cloudrunfunctions: 'functions',
    computeengine: 'vm',
    cloudstorage: 'storage',
    gcs: 'storage',
    cloudtasks: 'tasks',
    cloudscheduler: 'scheduler',
    secretmanager: 'secrets',
    cloudmonitoring: 'monitoring',
    cloudbuild: 'build',
    artifactregistry: 'registry',
    vertexai: 'agentplatform',
    cloudarmor: 'armor',
    cloudcdn: 'cdn',
    identityplatform: 'identity',
    cloudloadbalancing: 'loadbalancer',
  };

  Object.assign(Arc23, { KIND_COLORS, GCP, AWS, AZURE, PRODUCTS, PORTUGUESE_KINDS, KIND_ALIASES });
})(typeof module === 'object' ? require('./namespace.js') : (globalThis.Arc23 ??= {}));
