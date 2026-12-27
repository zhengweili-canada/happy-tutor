# Setting up Happy Tutor on AWS

This guide takes you from an AWS account to a running Happy Tutor at an HTTPS URL. There are two parts:

- **Part A** turns on the Bedrock models and runs the app on your laptop against them (about 20 minutes).
- **Part B** deploys the whole thing to AWS with one CDK command (about 30 minutes, mostly waiting).

All commands assume **us-east-1**. You can use another region if Amazon Nova 2 Lite (or the Claude models you plan to use) and Titan Text Embeddings V2 are offered there; change the region everywhere below.

## What gets created

| Piece | AWS service | Notes |
|---|---|---|
| Tutor and reading photos (default) | Amazon Bedrock: Amazon Nova 2 Lite | Billed per token; no extra access steps |
| Tutor once Claude access is granted (optional) | Amazon Bedrock: Claude Haiku 5.5 (under 15), Claude Sonnet 5 (15+, photos) | Billed per token |
| Search embeddings | Amazon Bedrock: Titan Text Embeddings V2 | Billed per token, very cheap |
| Safety filter | Amazon Bedrock Guardrails | Checks every student message |
| Microphone button | Amazon Transcribe | About $0.01 a minute of speech; recordings aren't saved |
| Users, chats, search index | DynamoDB (1 table, on-demand) | Point-in-time recovery on |
| Uploaded files | S3 (private, encrypted, versioned) | |
| Session signing key | Secrets Manager | Generated for you |
| Web app | ECS Fargate (2 ARM tasks) behind a load balancer, in a new VPC | |
| HTTPS URL | CloudFront | No domain name needed |

**Rough monthly cost before any usage.** This is an estimate; check the AWS pricing pages for your region.

| Item | Approx. per month |
|---|---|
| 2 Fargate tasks (1 vCPU, 2 GB, ARM) | ~$58 |
| NAT gateway | ~$33 + data |
| Application Load Balancer | ~$16 + usage |
| Secrets Manager, CloudFront, DynamoDB, S3 | a few dollars at low traffic |
| **Total** | **~$110-130**, plus Bedrock tokens |

To halve the Fargate cost while testing, set `desiredCount: 1` and `minCapacity: 1` in `infra/lib/happy-tutor-stack.ts`.

**Bedrock token prices.** These are from the AWS Marketplace offers (global price; the regional price is 10% higher), per million tokens:

| Model | Used for | Input | Output | Cache read |
|---|---|---|---|---|
| Claude Haiku 5.5 | chat, students under 15 | $0.10 | $0.50 | $0.01 |
| Claude Sonnet 5 | chat, students 15+; reading photos and scans | $2.00 | $10.00 | $0.20 |

A typical tutoring turn (about 4,000 tokens in, 500 out) costs roughly **0.07¢ on Haiku** and **1.3¢ on Sonnet** (my estimates). Change the age split with `ADVANCED_MODEL_MIN_AGE` (default 15).

---

> **Amazon Nova works without the Claude steps.** The app uses Amazon Nova 2 Lite by default. Nova needs no use-case form, Marketplace agreement or quota request, so you can skip A2–A4 and go straight to A5–A6. Do A2–A4 only to switch to Claude later, by setting `BEDROCK_CHAT_MODEL_ID=global.anthropic.claude-haiku-5-5` and `BEDROCK_ADVANCED_MODEL_ID=anthropic.claude-sonnet-5` (or the matching `-c bedrockChatModelId=… -c bedrockAdvancedModelId=…` options for `cdk deploy`).

## Part A: Turn on Bedrock and test locally

### A1. Prerequisites

- An AWS account, and an IAM user or role you can deploy with. For a first setup, `AdministratorAccess` is simplest; tighten it afterwards.
- **MFA turned on** for the root user and for your IAM user.
- AWS CLI v2, configured for that user:

  ```bash
  aws configure
  ```

  Then check that it works:

  ```bash
  aws sts get-caller-identity
  ```

- Node.js 22.18 or newer: `node -v`.
- Docker Desktop installed and **running** (needed in Part B to build the app image).

### A2. Allow your user to accept the model agreement

The first time anyone in the account uses an Anthropic model, Bedrock subscribes the account through AWS Marketplace. The person doing it needs these permissions. `AdministratorAccess` already includes them; otherwise attach this policy to your user:

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Action": [
        "aws-marketplace:Subscribe",
        "aws-marketplace:Unsubscribe",
        "aws-marketplace:ViewSubscriptions"
      ],
      "Resource": "*"
    }
  ]
}
```

### A3. Submit Anthropic's use-case form (once per account)

**This is the step your account is missing right now.** Bedrock says "You have not filled out the request form".

The new Bedrock workbench may not show the form; it just returns `403 ... is not available for this account`. Use one of these instead.

**Option 1: the console (Anthropic providers page)**

1. Sign in to the AWS console and switch the region to **US East (N. Virginia)**.
2. Open https://console.aws.amazon.com/bedrock/home#/providers/anthropic. If it redirects to the new console, first click **Legacy console** at the bottom of the Bedrock left menu, then go to **Providers**, then **Anthropic**.
3. Look for a **Submit use case details** button or form, fill it in and submit.
   - Describe it plainly, for example: "Educational tutoring app for students aged 4-18. Explains school topics and helps with homework using documents the student uploads. Child-safety system prompt and Bedrock Guardrails are applied."
   - Answer honestly that end users include minors. Anthropic's usage policy has extra requirements for products used by minors (for example age-appropriate safeguards and parental consent), so read the linked terms.

**Option 2: the AWS CLI** (needs CLI 2.27.42 or later and `AmazonBedrockFullAccess`). Fill in your own details in a file named `usecase.json`:

```json
{
  "companyName": "Happy Tutor",
  "companyWebsite": "https://your-website.example",
  "intendedUsers": "1",
  "industryOption": "Education",
  "otherIndustryOption": "",
  "useCases": "Educational tutoring app for students aged 4-18. Explains school topics and helps with homework using documents the student uploads. Child-safety system prompt and Bedrock Guardrails are applied."
}
```

`intendedUsers` is `0` (internal), `1` (external) or `2` (both). Then submit it (the API takes the JSON base64-encoded):

```bash
aws bedrock put-use-case-for-model-access --form-data "$(base64 < usecase.json)" --region us-east-1
```

Check that it was recorded:

```bash
aws bedrock get-use-case-for-model-access --region us-east-1
```

**Also needed: a valid payment method for AWS Marketplace purchases.** Claude on Bedrock is billed through AWS Marketplace. Check **Billing and Cost Management**, then **Payment preferences**. Without one, the subscription fails and calls keep returning 403.

After the form and the agreement (A4), the status can sit at `PENDING` for a while; AWS emails you when it's done. If everything is in place and you still get 403, AWS's docs say to contact AWS Sales, or open a free **Account and billing** support case asking to enable Anthropic models on Bedrock.

If your account is part of an AWS Organization, the form may already have been submitted (or must be submitted) from the management account.

### A4. Accept the model agreements (one per model)

Each model has its own Marketplace offer, and the app uses two: **Claude Haiku 5.5** and **Claude Sonnet 5**. In the workbench, send one short message to each. The first successful call to a model accepts its offer for the account.

> **Haiku 5.5 needs its own access grant.** Anthropic's Bedrock docs list Claude Sonnet 5 as open to all Bedrock customers. Claude Haiku 5.5 is listed as "See Access", meaning its access criteria are set per account. In the Bedrock console, check the model's access status and request access if offered. Until it is granted, the app's Haiku calls fail with `404 The model 'anthropic.claude-haiku-5-5' does not exist`. Meanwhile you can send every student to Sonnet 5: set `ADVANCED_MODEL_MIN_AGE=4` locally, or deploy with `-c advancedModelMinAge=4`.

<details>
<summary>Command-line alternative</summary>

Read each offer's terms first. The `legalTerm.url` in the output links to them.

```bash
aws bedrock list-foundation-model-agreement-offers --model-id anthropic.claude-haiku-5-5 --region us-east-1
```

```bash
aws bedrock list-foundation-model-agreement-offers --model-id anthropic.claude-sonnet-5 --region us-east-1
```

Then accept both:

```bash
for MODEL in anthropic.claude-haiku-5-5 anthropic.claude-sonnet-5; do
  TOKEN=$(aws bedrock list-foundation-model-agreement-offers --model-id "$MODEL" --region us-east-1 --query 'offers[0].offerToken' --output text)
  aws bedrock create-foundation-model-agreement --model-id "$MODEL" --offer-token "$TOKEN" --region us-east-1
done
```
</details>

Titan Text Embeddings V2 needs no extra step; it is already available on your account.

### A5. Check access

```bash
for MODEL in anthropic.claude-haiku-5-5 anthropic.claude-sonnet-5; do
  echo "$MODEL: $(aws bedrock get-foundation-model-availability --model-id "$MODEL" --region us-east-1 --query 'agreementAvailability.status' --output text)"
done
```

You want `AVAILABLE` for both. It can take a few minutes after A4. Then, from the project folder, run the smoke test:

```bash
npm install
node scripts/bedrock-smoke-test.mjs
```

You should see `PASS` for the chat model, the advanced model (both Amazon Nova 2 Lite by default, or the Claude models if you've switched) and the embeddings.

### A6. Run the app on your laptop against Bedrock

Copy the template and edit it:

```bash
cp env.example .env.local
```

Set these values in `.env.local`:

```bash
LLM_PROVIDER=bedrock
EMBEDDINGS_PROVIDER=bedrock
AWS_REGION=us-east-1
# Keep STORAGE_DRIVER=local for now; Part B switches to DynamoDB + S3.
```

Start it:

```bash
npm run dev
```

Open http://localhost:3000, sign up, attach a worksheet with 📎, and ask about it. In development, an error message includes the real cause, for example `dev details: 403 ...`.

The app uses your local AWS credentials (the `default` profile, or `AWS_PROFILE` if you set it).

---

## Part B: Deploy to AWS

### B1. Install the infrastructure tools

```bash
cd infra
npm install
```

### B2. Bootstrap CDK (once per account and region)

This creates a small S3 bucket and IAM roles that CDK uses to deploy:

```bash
npx cdk bootstrap aws://$(aws sts get-caller-identity --query Account --output text)/us-east-1
```

### B3. Preview, then deploy

Make sure Docker Desktop is running. To see what will be created:

```bash
npx cdk diff
```

Then deploy:

```bash
npx cdk deploy
```

CDK lists the IAM changes and asks you to confirm (`y`). The deploy then:

1. builds the app's Docker image (ARM64) and pushes it to ECR,
2. creates the VPC, DynamoDB table, S3 bucket, guardrail, secret, ECS service and load balancer,
3. creates the CloudFront distribution. This step alone takes 5-15 minutes.

When it finishes, it prints outputs such as:

```
HappyTutor.Url = https://d1234abcd.cloudfront.net
HappyTutor.TableName = ...
HappyTutor.BucketName = ...
HappyTutor.GuardrailId = ...
```

> **On an Intel/AMD machine:** the image is built for ARM64. Docker Desktop handles this through emulation, but the build is slower. Alternatively, change both `ARM64` settings in `infra/lib/happy-tutor-stack.ts` to `X86_64` / `LINUX_AMD64`.

**Options** (pass with `-c`):

- Switch to Claude once your account has access: `npx cdk deploy -c bedrockChatModelId=global.anthropic.claude-haiku-5-5 -c bedrockAdvancedModelId=anthropic.claude-sonnet-5`
- Claude Haiku 5.5 for everything: `npx cdk deploy -c bedrockChatModelId=global.anthropic.claude-haiku-5-5 -c bedrockAdvancedModelId=global.anthropic.claude-haiku-5-5`
- Messages per student per day: `npx cdk deploy -c dailyMessageLimit=50` (default 100)
- A region other than us-east-1: also pass `-c cloudFrontPrefixListId=pl-...`; `infra/bin/happy-tutor.ts` shows how to look it up
- Change the age split: `npx cdk deploy -c advancedModelMinAge=13` (use `4` to send everyone to the advanced model, `19` to send nobody)
- Different models: `npx cdk deploy -c bedrockChatModelId=anthropic.claude-haiku-5-5 -c bedrockAdvancedModelId=anthropic.claude-opus-5-5`
- A model to retry with when the tutor declines: `npx cdk deploy -c bedrockFallbackModelId=anthropic.claude-sonnet-5-5`

### B4. Try it

1. Open the `Url` output.
2. Sign up, upload a file, and chat.
3. Check that the guardrail works: in the Bedrock console go to **Guardrails**, then **happy-tutor-kids**, and use the **Test** panel. You can also send a clearly inappropriate message in the app; you should get the friendly "Let's keep our chat friendly and safe!" reply.

**Logs.** In the console, go to **ECS**, then **Clusters**, then the HappyTutor cluster, then the **Web** service, then the **Logs** tab. Or from the terminal:

```bash
aws logs describe-log-groups --log-group-name-prefix HappyTutor --query 'logGroups[].logGroupName'
```

Then follow a group's output:

```bash
aws logs tail <log-group-name> --follow
```

### B5. Deploying updates

After changing the code, run again from `infra/`:

```bash
npx cdk deploy
```

ECS replaces the tasks with zero downtime. If the new version fails its health checks, ECS rolls back.

---

## Before real students use it

These matter for a product used by children. The stack does not do them for you.

1. **Custom domain.** Request an ACM certificate in us-east-1 and add it and the domain to the CloudFront `Distribution` in the stack (`domainNames`, `certificate`). Point DNS at CloudFront.
2. **Children's privacy law.** COPPA (US), GDPR-K / UK Children's Code and similar laws require verifiable parental consent for under-13s, a privacy notice, and data deletion on request. Add parent accounts and consent before opening sign-up to children. Get legal advice.
3. **Who can sign up.** Sign-up is open to anyone who finds the address. For family use only, add `MAX_ACCOUNTS` (for example `"3"`) to the container environment in `infra/lib/happy-tutor-stack.ts` before the first deploy, then make the accounts straight away: whoever signs up first gets the places.
4. **Abuse protection.** The app already limits messages and uploads per student, sign-ups per network address, and login tries, and the load balancer only accepts traffic from CloudFront. For more, attach AWS WAF to CloudFront with a rate-based rule on `/api/auth/*` (slows password guessing) and the AWS managed common rule set.
5. **Budgets and alerts.** In **Billing**, open **Budgets** and create a monthly cost budget with an email alert. Bedrock usage grows with traffic.
6. **Auditing.** Make sure CloudTrail is on for the account.
7. **Guardrail tuning.** Review the filters on `happy-tutor-kids` and add denied topics if needed. It currently checks student messages only; replies are guided by the system prompt.
8. **Secrets.** To log everyone out (for example after a leak), rotate the `SessionSecret` in Secrets Manager, then redeploy or restart the ECS service.

## Tearing it down

```bash
cd infra
npx cdk destroy
```

To protect data, the **DynamoDB table and the S3 bucket are kept**: the table has deletion protection and both are set to retain. To delete them as well:

1. Delete every object version in the bucket (empty it in the S3 console), then delete the bucket.
2. Turn off deletion protection on the table, then delete it.

These steps permanently delete all user data.

## Troubleshooting

| Symptom | Cause and fix |
|---|---|
| `403 anthropic.claude-... is not available for this account` | Model access isn't finished: do A3 and A4, wait a few minutes, check with A5. |
| Agreements show `AVAILABLE` but calls still return `403 ... not available for this account` | The account's **quota** for the model is 0 (common on newer accounts). Check: `aws service-quotas list-service-quotas --service-code bedrock --region us-east-1 --query "Quotas[?contains(QuotaName,'Sonnet 5')].[QuotaName,Value]" --output table`. AWS's defaults are 3,000,000 input and 300,000 output tokens per minute on the Mantle endpoint. Request an increase in the **Service Quotas** console (Amazon Bedrock), or open a support case. |
| `404 The model 'anthropic.claude-haiku-5-5' does not exist` | Haiku 5.5 isn't served on the Mantle endpoint in us-east-1. Use the ID `global.anthropic.claude-haiku-5-5` (the default): the `global.` prefix makes the app call it through InvokeModel. Its quota is **Global cross-region model inference tokens per minute for Anthropic Claude Haiku 5.5**. |
| `get-use-case-for-model-access`: "You have not filled out the request form" | A3 hasn't been done for this account. |
| `AccessDeniedException` mentioning `aws-marketplace` | Your user lacks the A2 permissions. |
| `404 The model 'anthropic.claude-haiku-5-5' does not exist` | Haiku 5.5 isn't served on the Mantle endpoint in us-east-1. Use the ID `global.anthropic.claude-haiku-5-5`: the `global.` prefix makes the app call it through InvokeModel. Or stay on the default Amazon Nova 2 Lite. |
| `AccessDeniedException` for `bedrock-mantle` or `bedrock:InvokeModel` in the ECS logs | The task role is missing a permission. The stack grants `bedrock-mantle:CreateInference` (the action Claude on Bedrock uses) and `bedrock:InvokeModel` (Titan). Check `infra/lib/happy-tutor-stack.ts`. |
| `cdk deploy` fails while building the image | Docker Desktop isn't running, or (on Intel) ARM emulation isn't available; see the note in B3. |
| ECS tasks keep restarting | Look at the ECS logs. `SESSION_SECRET must be set` means the secret wasn't injected; `S3_BUCKET must be set` means an environment variable is missing. |
| "Too many new accounts were made from here" | More than 20 sign-ups in an hour from one network, for example a whole class. Raise `SIGNUPS_PER_HOUR` in the container environment in `infra/lib/happy-tutor-stack.ts` and redeploy. |
| Opening the load balancer's own address times out | Expected: only CloudFront may connect. Use the `Url` output. |
| Uploads fail with "Files must be smaller than 15 MB" | That's the app's limit. Larger files need the presigned-upload design in the README's "Next steps". |
| Replies stop after about 60 seconds | A proxy closed the stream. The app pings every 10 seconds; if you put another proxy in front, raise its idle timeout. |

## What has and hasn't been verified

Verified:

- The app works end to end in local mode.
- Titan embeddings worked against this account.
- The app's Bedrock (Mantle) requests are signed and accepted. They currently get a 403 only because of the missing model access.
- The CDK stack synthesizes without errors.

Not yet verified:

- A full reply from Claude on Bedrock.
- A real `cdk deploy`.
- Building the Docker image.

Expect to fix small issues on the first deploy.
