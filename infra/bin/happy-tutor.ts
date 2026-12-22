import * as cdk from "aws-cdk-lib";
import { HappyTutorStack } from "../lib/happy-tutor-stack.ts";

const app = new cdk.App();
new HappyTutorStack(app, "HappyTutor", {
  env: {
    account: process.env.CDK_DEFAULT_ACCOUNT,
    // Pick a region where your Claude model and Titan embeddings are enabled.
    region: process.env.CDK_DEFAULT_REGION ?? "us-east-1",
  },
  // Younger students get the cheaper chat model; older students and photo reading get the advanced one.
  bedrockChatModelId: app.node.tryGetContext("bedrockChatModelId") ?? "global.amazon.nova-2-lite-v1:0",
  bedrockAdvancedModelId: app.node.tryGetContext("bedrockAdvancedModelId") ?? "global.amazon.nova-2-lite-v1:0",
  advancedModelMinAge: Number(app.node.tryGetContext("advancedModelMinAge") ?? 15),
  bedrockFallbackModelId: app.node.tryGetContext("bedrockFallbackModelId") ?? "",
});
