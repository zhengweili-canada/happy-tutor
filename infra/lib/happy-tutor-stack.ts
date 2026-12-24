import * as path from "node:path";
import * as cdk from "aws-cdk-lib";
import type { Construct } from "constructs";
import * as bedrock from "aws-cdk-lib/aws-bedrock";
import * as cloudfront from "aws-cdk-lib/aws-cloudfront";
import * as origins from "aws-cdk-lib/aws-cloudfront-origins";
import * as dynamodb from "aws-cdk-lib/aws-dynamodb";
import * as ec2 from "aws-cdk-lib/aws-ec2";
import * as ecs from "aws-cdk-lib/aws-ecs";
import * as ecsPatterns from "aws-cdk-lib/aws-ecs-patterns";
import * as iam from "aws-cdk-lib/aws-iam";
import * as s3 from "aws-cdk-lib/aws-s3";
import * as secretsmanager from "aws-cdk-lib/aws-secretsmanager";

export interface HappyTutorProps extends cdk.StackProps {
  bedrockChatModelId: string;
  bedrockAdvancedModelId: string;
  advancedModelMinAge: number;
  bedrockFallbackModelId: string;
  dailyMessageLimit: number;
  /** AWS-managed list of CloudFront addresses in this region. */
  cloudFrontPrefixListId: string;
}

/**
 * Happy Tutor on AWS:
 *
 *   Browser -> CloudFront (HTTPS) -> ALB -> ECS Fargate (Next.js)
 *                                              |-> DynamoDB  users, chats, chunk embeddings
 *                                              |-> S3        original uploaded documents
 *                                              |-> Bedrock   Claude (tutor + vision), Titan embeddings
 *                                              '-> Bedrock Guardrail on student messages
 */
export class HappyTutorStack extends cdk.Stack {
  constructor(scope: Construct, id: string, props: HappyTutorProps) {
    super(scope, id, props);

    // --- Data -------------------------------------------------------------
    const table = new dynamodb.TableV2(this, "Table", {
      partitionKey: { name: "pk", type: dynamodb.AttributeType.STRING },
      sortKey: { name: "sk", type: dynamodb.AttributeType.STRING },
      billing: dynamodb.Billing.onDemand(),
      timeToLiveAttribute: "expiresAt", // usage-limit counters delete themselves
      pointInTimeRecoverySpecification: { pointInTimeRecoveryEnabled: true },
      deletionProtection: true,
      removalPolicy: cdk.RemovalPolicy.RETAIN,
    });

    const bucket = new s3.Bucket(this, "Documents", {
      blockPublicAccess: s3.BlockPublicAccess.BLOCK_ALL,
      encryption: s3.BucketEncryption.S3_MANAGED,
      enforceSSL: true,
      versioned: true,
      lifecycleRules: [{ noncurrentVersionExpiration: cdk.Duration.days(30) }],
      removalPolicy: cdk.RemovalPolicy.RETAIN,
    });

    const sessionSecret = new secretsmanager.Secret(this, "SessionSecret", {
      description: "Signs Happy Tutor login sessions",
      generateSecretString: { passwordLength: 64, excludePunctuation: true },
    });

    // --- Child-safety guardrail ---------------------------------------------
    const guardrail = new bedrock.CfnGuardrail(this, "KidsGuardrail", {
      name: "happy-tutor-kids",
      description: "Blocks harmful content and prompt attacks in student messages.",
      blockedInputMessaging:
        "Let's keep our chat friendly and safe! Is there something you're learning that I can help with? 😊",
      blockedOutputsMessaging:
        "Oops, let's try that a different way. What would you like to learn about?",
      contentPolicyConfig: {
        filtersConfig: [
          { type: "SEXUAL", inputStrength: "HIGH", outputStrength: "HIGH" },
          { type: "VIOLENCE", inputStrength: "MEDIUM", outputStrength: "HIGH" },
          { type: "HATE", inputStrength: "HIGH", outputStrength: "HIGH" },
          { type: "INSULTS", inputStrength: "MEDIUM", outputStrength: "HIGH" },
          { type: "MISCONDUCT", inputStrength: "MEDIUM", outputStrength: "HIGH" },
          { type: "PROMPT_ATTACK", inputStrength: "HIGH", outputStrength: "NONE" },
        ],
      },
      sensitiveInformationPolicyConfig: {
        piiEntitiesConfig: [
          { type: "PASSWORD", action: "BLOCK" },
          { type: "CREDIT_DEBIT_CARD_NUMBER", action: "BLOCK" },
          { type: "US_SOCIAL_SECURITY_NUMBER", action: "BLOCK" },
        ],
      },
    });
    const guardrailVersion = new bedrock.CfnGuardrailVersion(this, "KidsGuardrailVersion", {
      guardrailIdentifier: guardrail.attrGuardrailId,
    });

    // --- App ----------------------------------------------------------------
    const vpc = new ec2.Vpc(this, "Vpc", { maxAzs: 2, natGateways: 1 });
    const cluster = new ecs.Cluster(this, "Cluster", { vpc, containerInsightsV2: ecs.ContainerInsights.ENABLED });

    const service = new ecsPatterns.ApplicationLoadBalancedFargateService(this, "Web", {
      cluster,
      cpu: 1024,
      memoryLimitMiB: 2048,
      desiredCount: 2,
      minHealthyPercent: 100,
      publicLoadBalancer: true,
      openListener: false, // only CloudFront may connect, see below
      circuitBreaker: { rollback: true },
      runtimePlatform: { cpuArchitecture: ecs.CpuArchitecture.ARM64 },
      taskImageOptions: {
        image: ecs.ContainerImage.fromAsset(path.join(import.meta.dirname, "../.."), {
          platform: cdk.aws_ecr_assets.Platform.LINUX_ARM64,
        }),
        containerPort: 3000,
        environment: {
          NODE_ENV: "production",
          STORAGE_DRIVER: "aws",
          AWS_REGION: this.region,
          DYNAMODB_TABLE: table.tableName,
          S3_BUCKET: bucket.bucketName,
          LLM_PROVIDER: "bedrock",
          BEDROCK_CHAT_MODEL_ID: props.bedrockChatModelId,
          BEDROCK_ADVANCED_MODEL_ID: props.bedrockAdvancedModelId,
          ADVANCED_MODEL_MIN_AGE: String(props.advancedModelMinAge),
          ...(props.bedrockFallbackModelId ? { BEDROCK_FALLBACK_MODEL_ID: props.bedrockFallbackModelId } : {}),
          DAILY_MESSAGE_LIMIT: String(props.dailyMessageLimit),
          TRUSTED_PROXIES: "2", // CloudFront, then the load balancer
          EMBEDDINGS_PROVIDER: "bedrock",
          BEDROCK_EMBEDDING_MODEL_ID: "amazon.titan-embed-text-v2:0",
          BEDROCK_GUARDRAIL_ID: guardrail.attrGuardrailId,
          BEDROCK_GUARDRAIL_VERSION: guardrailVersion.attrVersion,
        },
        secrets: { SESSION_SECRET: ecs.Secret.fromSecretsManager(sessionSecret) },
      },
    });
    service.targetGroup.configureHealthCheck({ path: "/login", healthyHttpCodes: "200" });
    // Without this, anyone could skip CloudFront and its HTTPS, and fake the
    // visitor address that the sign-up and login limits rely on.
    service.loadBalancer.connections.allowFrom(
      ec2.Peer.prefixList(props.cloudFrontPrefixListId),
      ec2.Port.tcp(80),
      "CloudFront only",
    );
    // Streaming replies and uploads can take a while.
    service.loadBalancer.setAttribute("idle_timeout.timeout_seconds", "300");
    service.service.autoScaleTaskCount({ minCapacity: 2, maxCapacity: 10 }).scaleOnCpuUtilization("Cpu", {
      targetUtilizationPercent: 60,
    });

    // --- Permissions (least privilege) --------------------------------------
    const role = service.taskDefinition.taskRole;
    table.grantReadWriteData(role);
    bucket.grantReadWrite(role);
    role.addToPrincipalPolicy(
      new iam.PolicyStatement({
        sid: "BedrockModels",
        actions: ["bedrock:InvokeModel", "bedrock:InvokeModelWithResponseStream"],
        resources: [
          `arn:aws:bedrock:*::foundation-model/amazon.titan-embed-text-v2:0`,
          `arn:aws:bedrock:*::foundation-model/anthropic.*`,
          `arn:aws:bedrock:*::foundation-model/amazon.nova-*`,
          `arn:aws:bedrock:*:${this.account}:inference-profile/*`,
        ],
      }),
    );
    role.addToPrincipalPolicy(
      new iam.PolicyStatement({
        // Claude on Bedrock is served through the Mantle (Messages API) endpoint.
        // Model access itself is controlled per account in the Bedrock console.
        sid: "BedrockMantle",
        actions: ["bedrock-mantle:CreateInference"],
        resources: ["*"],
      }),
    );
    role.addToPrincipalPolicy(
      new iam.PolicyStatement({
        sid: "Guardrail",
        actions: ["bedrock:ApplyGuardrail"],
        resources: [guardrail.attrGuardrailArn],
      }),
    );

    // --- HTTPS front door (no custom domain needed) -------------------------
    const distribution = new cloudfront.Distribution(this, "Cdn", {
      defaultBehavior: {
        origin: new origins.LoadBalancerV2Origin(service.loadBalancer, {
          protocolPolicy: cloudfront.OriginProtocolPolicy.HTTP_ONLY,
          readTimeout: cdk.Duration.seconds(60),
        }),
        viewerProtocolPolicy: cloudfront.ViewerProtocolPolicy.REDIRECT_TO_HTTPS,
        allowedMethods: cloudfront.AllowedMethods.ALLOW_ALL,
        cachePolicy: cloudfront.CachePolicy.CACHING_DISABLED,
        originRequestPolicy: cloudfront.OriginRequestPolicy.ALL_VIEWER,
      },
      additionalBehaviors: {
        "/_next/static/*": {
          origin: new origins.LoadBalancerV2Origin(service.loadBalancer, {
            protocolPolicy: cloudfront.OriginProtocolPolicy.HTTP_ONLY,
          }),
          viewerProtocolPolicy: cloudfront.ViewerProtocolPolicy.REDIRECT_TO_HTTPS,
          cachePolicy: cloudfront.CachePolicy.CACHING_OPTIMIZED,
        },
      },
    });

    new cdk.CfnOutput(this, "Url", { value: `https://${distribution.distributionDomainName}` });
    new cdk.CfnOutput(this, "TableName", { value: table.tableName });
    new cdk.CfnOutput(this, "BucketName", { value: bucket.bucketName });
    new cdk.CfnOutput(this, "GuardrailId", { value: guardrail.attrGuardrailId });
  }
}
