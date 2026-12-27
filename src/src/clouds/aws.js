// Amazon Web Services (AWS): all that the tool knows about this cloud. What each field is, in src/CONTRIBUTING.md.
(Arc23 => {
  (Arc23.CLOUD_LIST ??= []).push({
    id: 'aws',
    name: 'AWS',
    fullName: 'Amazon Web Services (AWS)',
    manualName: 'AWS',
    place: 2,
    // in the place of service, database, queue, gateway, files, warehouse and nosql
    toolbar: ['fargate', 'rds', 'sqs', 'apigateway', 's3', 'redshift', 'dynamodb'],
    // prettier-ignore
    kinds: {
      elb: { name: 'Elastic Load Balancing', role: 'entry', icon: 'one-to-three', shape: 'box', fullName: 'Elastic Load Balancing', like: 'loadbalancer' },
      cloudfront: { name: 'CloudFront', role: 'entry', icon: 'globe', shape: 'box', fullName: 'Amazon CloudFront', like: 'cdn' },
      awswaf: { name: 'AWS WAF', role: 'entry', icon: 'shield', shape: 'box', fullName: 'AWS WAF', like: 'armor' },
      apigateway: { name: 'Amazon API Gateway', role: 'entry', icon: 'fork', shape: 'box', fullName: 'Amazon API Gateway', like: 'apigee' },
      cognito: { name: 'Cognito', role: 'support', icon: 'padlock', shape: 'box', fullName: 'Amazon Cognito', like: 'identity' },
      fargate: { name: 'Fargate', role: 'compute', icon: 'cube', shape: 'service', fullName: 'AWS Fargate', like: 'cloudrun' },
      lambda: { name: 'Lambda', role: 'compute', icon: 'lightning', shape: 'service', fullName: 'AWS Lambda', like: 'functions' },
      eks: { name: 'EKS', role: 'compute', icon: 'hexagons', shape: 'service', fullName: 'Amazon EKS', like: 'gke' },
      ec2: { name: 'EC2', role: 'compute', icon: 'rack', shape: 'service', fullName: 'Amazon EC2', like: 'vm' },
      flink: { name: 'Managed Flink', role: 'compute', icon: 'merging-dots', shape: 'service', fullName: 'Managed Service for Apache Flink', like: 'dataflow' },
      rds: { name: 'RDS', role: 'data', icon: 'cylinder', shape: 'database', fullName: 'Amazon RDS', like: 'cloudsql' },
      aurora: { name: 'Aurora', role: 'data', icon: 'cylinder-lightning', shape: 'database', fullName: 'Amazon Aurora', like: 'alloydb' },
      auroradsql: { name: 'Aurora DSQL', role: 'data', icon: 'globe-lines', shape: 'database', fullName: 'Amazon Aurora DSQL', like: 'spanner' },
      dynamodb: { name: 'DynamoDB', role: 'data', icon: 'documents', shape: 'database', fullName: 'Amazon DynamoDB', like: 'firestore' },
      elasticache: { name: 'ElastiCache', role: 'data', icon: 'layers', shape: 'database', fullName: 'Amazon ElastiCache', like: 'memorystore' },
      s3: { name: 'S3', role: 'data', icon: 'bucket', shape: 'bucket', fullName: 'Amazon S3', like: 'storage' },
      redshift: { name: 'Redshift', role: 'data', icon: 'magnifier', shape: 'database', fullName: 'Amazon Redshift', like: 'bigquery' },
      sns: { name: 'SNS', role: 'messaging', icon: 'hub', shape: 'queue', fullName: 'Amazon SNS', like: 'pubsub' },
      msk: { name: 'MSK', role: 'messaging', icon: 'waves', shape: 'queue', fullName: 'Amazon MSK', like: 'managedkafka' },
      eventbridge: { name: 'EventBridge', role: 'messaging', icon: 'fan-out', shape: 'box', fullName: 'Amazon EventBridge', like: 'eventarc' },
      sqs: { name: 'SQS', role: 'messaging', icon: 'hub', shape: 'queue', fullName: 'Amazon SQS', like: 'pubsub' },
      eventscheduler: { name: 'EventBridge Scheduler', role: 'messaging', icon: 'clock', shape: 'box', fullName: 'Amazon EventBridge Scheduler', like: 'scheduler' },
      stepfunctions: { name: 'Step Functions', role: 'messaging', icon: 'flowchart', shape: 'box', fullName: 'AWS Step Functions', like: 'workflows' },
      secretsmanager: { name: 'Secrets Manager', role: 'support', icon: 'key', shape: 'box', fullName: 'AWS Secrets Manager', like: 'secrets' },
      cloudwatch: { name: 'CloudWatch', role: 'support', icon: 'line-chart', shape: 'box', fullName: 'Amazon CloudWatch', like: 'monitoring' },
      codebuild: { name: 'CodeBuild', role: 'support', icon: 'hammer', shape: 'box', fullName: 'AWS CodeBuild', like: 'build' },
      ecr: { name: 'ECR', role: 'support', icon: 'archive-box', shape: 'box', fullName: 'Amazon ECR', like: 'registry' },
      sagemaker: { name: 'SageMaker AI', role: 'support', icon: 'chip', shape: 'box', fullName: 'Amazon SageMaker AI', like: 'agentplatform' },
    },
  });
})(typeof module === 'object' ? require('../namespace.js') : (globalThis.Arc23 ??= {}));
