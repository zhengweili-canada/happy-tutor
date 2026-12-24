import * as cdk from "aws-cdk-lib";
import { HappyTutorStack } from "../lib/happy-tutor-stack.ts";

const app = new cdk.App();
const region = process.env.CDK_DEFAULT_REGION ?? "us-east-1";

// AWS's own list of CloudFront addresses; its ID differs per region. Find another region's with:
//   aws ec2 describe-managed-prefix-lists --region <region> --query "PrefixLists[].PrefixListId" \
//     --filters Name=prefix-list-name,Values=com.amazonaws.global.cloudfront.origin-facing
const cloudFrontPrefixListId =
  app.node.tryGetContext("cloudFrontPrefixListId") ?? (region === "us-east-1" ? "pl-3b927c52" : undefined);
if (!cloudFrontPrefixListId) {
  throw new Error(`Pass -c cloudFrontPrefixListId=pl-... for ${region} (see infra/bin/happy-tutor.ts).`);
}

new HappyTutorStack(app, "HappyTutor", {
  env: {
    account: process.env.CDK_DEFAULT_ACCOUNT,
    // Pick a region where your Claude model and Titan embeddings are enabled.
    region,
  },
  // Younger students get the cheaper chat model; older students and photo reading get the advanced one.
  bedrockChatModelId: app.node.tryGetContext("bedrockChatModelId") ?? "global.amazon.nova-2-lite-v1:0",
  bedrockAdvancedModelId: app.node.tryGetContext("bedrockAdvancedModelId") ?? "global.amazon.nova-2-lite-v1:0",
  advancedModelMinAge: Number(app.node.tryGetContext("advancedModelMinAge") ?? 15),
  cloudFrontPrefixListId,
  // Messages per student per day.
  dailyMessageLimit: Number(app.node.tryGetContext("dailyMessageLimit") ?? 100),
  bedrockFallbackModelId: app.node.tryGetContext("bedrockFallbackModelId") ?? "",
});
