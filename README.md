# Happy Tutor

🌱 An open-source AI tutor for kids that guides them through math, science, English and more with questions and hints, not just answers.

Kids log in and chat with **Happy** in a ChatGPT/Claude-style interface. They can drop worksheets, class notes, Word files or a photo of their homework into the chat, and a parent can fill each child's **library** with textbook pages and notes. Happy searches these files (RAG) so its answers match what the class is learning. Happy's voice adapts to the child's **age** (4 to 18) and a **style** preference (playful, balanced or focused).

Built on **Claude on Amazon Bedrock**, **Amazon Titan embeddings**, **Amazon S3**, **Amazon DynamoDB** and **Bedrock Guardrails**, with a local mode that runs with no AWS account.

## Features

- **Accounts.** Email and password sign-up and login (bcrypt hashes, signed httpOnly session cookie). Sign-up can close by itself after a set number of accounts, for one family or a small group.
- **Chat.** Streaming replies, chat history in the sidebar, Markdown and LaTeX math, stop button, mobile layout.
- **Uploads in the chat.** 📎 button, drag and drop or paste. A file a student adds is used in that chat only. Supports PDF, DOCX, TXT/MD/CSV and images (PNG/JPG/GIF/WebP).
  - Photos and scanned PDFs are transcribed by a vision model, so a phone photo of a worksheet becomes searchable text. Scans are read one page at a time (up to 100 pages a file), and the file list names any page that couldn't be read.
  - Search combines meaning with exact words, numbers and page numbers, so "question 3 on page 12" and one word problem among many similar ones are found. If a book's printed page numbers differ from the PDF's, the printed ones count (`src/lib/rag/rank.ts`, `words.ts`).
  - A picture attached to a message is also shown to Claude for that turn.
- **Speaking instead of typing.** The microphone button turns speech into text with **Amazon Transcribe** and puts it in the message box, so it can be checked before sending. Recordings aren't saved. Browsers only allow the microphone on https pages and on `localhost`.
- **A RAG index for each user.** Files are chunked, embedded and stored under the user's own partition. Each question retrieves the best passages from *that* child's library, their answer keys and the files sent in the same chat (`usableIn` in `src/lib/repo/documents.ts`). Files attached to the current message always contribute passages. Replies cite their sources as numbered chips that open the original file.
- **Age-adaptive persona.** Five age bands, each with its own vocabulary, sentence length, use of emoji and depth. Teaching is Socratic: hints first, then a worked example. Happy also knows the student's name and gender (girl, boy or not shared); gender only sets words such as pronouns, never the topics or difficulty. Settings can change mid-chat: the change is appended to the conversation (as a system message, or as a tagged note for models such as Claude Sonnet 5 that don't accept those), so the system prompt is never rewritten.
- **Choice of models.** By default the tutor runs on **Amazon Nova 2 Lite** (Bedrock Converse API), which needs no extra model access. Claude can be switched on with two settings once the AWS account has access: Claude Haiku 5.5 for students under 15 and Claude Sonnet 5 for older students and photo reading (the cut-off age is one setting). See [docs/aws-setup.md](docs/aws-setup.md).
- **Hints before answers.** Practice questions get one hint at a time; a student who stays stuck gets a similar worked example and then the full solution. Amazon Nova needs help keeping to this, so the app works out which step the student is on and tells it (`src/lib/tutor/hints.ts`).
- **Bar models.** Up to age 12, word problems are taught the Singapore maths way, with equal units instead of algebra. The tutor only says how many units each bar has, in a ```` ```bars ```` block, and the app draws them to scale (`src/lib/bars.ts`).
- **Hands-on activities.** Happy can put fraction bars, a number line, a ratio builder or a percentage changer into a reply, in a one-line ```` ```try ```` block. The app draws it and does the arithmetic (`src/lib/activities.ts`, `src/components/Activity.tsx`), and "Show Happy" sends what the student did as a message. Simple bar models have a "Move the units" button.
- **Memory between chats.** Happy keeps one short learning note per student (what they can do, what is tricky, what they like), brings it up to date when a new chat starts and uses it there. Worries, personal details and blocked messages are kept out. It can be read, edited, cleared or switched off in Settings (`src/lib/tutor/memory.ts`).
- **Parent page.** `/parent` opens with a password of its own. For each child:
  - **Learning** shows what is going well and what needs practice, then a short summary of each chat with the child's own words as proof (`src/lib/tutor/summary-note.ts`). The app counts the help they needed itself. Blocked messages and messages that sound like a worry are kept out of the summaries.
  - **Read the chat** shows a chat word for word. When this page is on, chats can only be deleted here, not by the child. Settings tells children both.
  - **Files** fills the child's library, or adds an answer key. Happy gets passages from a key in a separate `<answer_key>` block, uncited, and the child's screens never list or open it.
  - **Teaching note** is a short text about the child (tone, pace, interests, what helps), like a `CLAUDE.md` for each child. It goes into the system prompt, outranks the child's own style choice, and can't change the hint rule or the safety rules (`guideBlock` in `src/lib/tutor/prompt.ts`).

  It is off unless `PARENT_PASSWORD_HASH` and `MAX_ACCOUNTS` are set, because it covers every account.
- **Usage limits.** Daily messages, recordings and uploads per student, plus sign-up and login throttling (`src/lib/limits.ts`), so one visitor can't run up the AI bill.
- **Child safety.** A child-safety system prompt (no personal data, signposting to trusted adults, no doing homework for them), an optional Bedrock Guardrail on every student message, a caring reply instead of the usual block message when a blocked message sounds like a child reporting harm (`src/lib/tutor/care.ts`), and a friendly redirect (after an optional retry on a fallback model) when Claude declines a request.
- **My library.** Lists and opens the files the parent added, and "Ask about it" attaches one to the next message. Only the parent page can add or remove them.

## Quick start (local, no AWS)

```bash
npm install
npm run dev
```

Open http://localhost:3000 and create an account. By default the app runs with `STORAGE_DRIVER=local` (data in `./.data`), `LLM_PROVIDER=mock` (a demo tutor that shows the retrieval results) and `EMBEDDINGS_PROVIDER=local` (keyword vectors). Everything works end to end, just without the real model.

To talk to the real Happy, copy `env.example` to `.env.local` and choose one of these:

```bash
# Claude on Amazon Bedrock (uses your normal AWS credentials / profile)
LLM_PROVIDER=bedrock
EMBEDDINGS_PROVIDER=bedrock
AWS_REGION=us-east-1
```

```bash
# Or the Claude API directly (run `ant auth login`, or set ANTHROPIC_API_KEY)
LLM_PROVIDER=anthropic
```

Other commands: `npm test` (unit tests), `npm run typecheck`, `npm run build`.

### At home, for your own kids

`npm run home` serves the app to devices on your Wi-Fi, with the real tutor and a child-safety filter, and no AWS hosting. Setup takes a few minutes: see [docs/home-setup.md](docs/home-setup.md).

### Checking Bedrock access

```bash
node scripts/bedrock-smoke-test.mjs
```

This calls both tutor models, the fallback model (if set), Titan embeddings and Amazon Transcribe with your AWS credentials and prints PASS or FAIL for each. If Claude fails with `403 ... is not available for this account`, the account hasn't completed Anthropic's model access step yet. Open the Amazon Bedrock console, go to **Model catalog**, choose a Claude model and complete the access request, then accept the agreement for each model the app uses. You can confirm it with:

```bash
aws bedrock get-foundation-model-availability --model-id anthropic.claude-haiku-5-5
```

Then do the same for `anthropic.claude-sonnet-5`.

`agreementAvailability.status` should be `AVAILABLE` for both. Outside production, the chat error message also includes the underlying error, so setup problems are visible in the UI.

> The scripts use Next.js's webpack builder (`--webpack`). Turbopack works too, but it needs to open local ports for its CSS workers.

## Architecture

```
Browser ──HTTPS──▶ CloudFront ──▶ ALB ──▶ ECS Fargate: Next.js app (UI + API routes)
                                              │
                    ┌─────────────────────────┼──────────────────────────────┐
                    ▼                         ▼                              ▼
              DynamoDB (1 table)        S3 (documents)                Amazon Bedrock
              users, chats, messages,   original uploads,             • Claude (tutor, vision)
              doc metadata, chunks +    users/<id>/documents/...      • Titan Text Embeddings V2
              embeddings                                              • Guardrail (student input)
```

### A chat turn (`src/lib/tutor/chat.ts`)

1. Check that attachments are indexed, and are library files or the user's own files for this chat.
2. Run the Bedrock Guardrail on the message, if configured.
3. Retrieval: embed the question (with the previous question for short follow-ups), score it against the chunks of the files this chat may use, keep the top passages (at most 4 per document) and always include passages from attached files.
4. Build the user turn: the `<library_excerpts>` passages, the attached file names, then the message. Photos are added as image blocks.
5. Pick the model by the student's age (`src/lib/tutor/routing.ts`), then stream from Claude with adaptive thinking and prompt caching. If the model declines, retry once on the fallback model if one is set, then send a friendly redirect.
6. Save the turn. The exact API content is stored (thinking blocks included) and replayed unchanged on later turns, which keeps the prompt cache warm and the model's earlier reasoning valid.

### Document ingestion (`src/lib/rag/`)

`upload → S3 → extract text (unpdf / mammoth / Claude vision) → paragraph-aware chunks (~1,200 chars, 200 overlap) → Titan embeddings → DynamoDB`

### Data model (single DynamoDB table, `pk` + `sk`)

| pk | sk | item |
|---|---|---|
| `USER#<id>` | `PROFILE` | profile, password hash, age, gender, style |
| `EMAIL#<email>` | `EMAIL` | email → user id (enforces uniqueness) |
| `ACCOUNTS` | `PLACE#<n>` | place held by an account, only with `MAX_ACCOUNTS` |
| `USER#<id>` | `CONV#<id>` | chat title, frozen persona |
| `CONV#<id>` | `MSG#<seq>` | message: display text and exact API content |
| `USER#<id>` | `DOC#<id>` | document metadata and S3 key |
| `USER#<id>` | `MEMORY` | learning note carried between chats |
| `USER#<id>` | `GUIDE` | the parent's teaching note |
| `CHUNKS#<id>` | `<docId>#<n>` | chunk text, page, embedding (base64 float32) |
| `LIMIT#<rule>#<hash>` | `WINDOW#<start>` | usage counter; expires by itself (TTL on `expiresAt`) |

Every query is keyed by the signed-in user's id, so one child's documents can never show up in another child's answers.

## Deploying to AWS

**Step-by-step guide: [docs/aws-setup.md](docs/aws-setup.md)** covers model access, local testing against Bedrock, deploying, costs, a pre-launch checklist and troubleshooting. The short version:

The CDK app in [`infra/`](infra/) creates the DynamoDB table, the S3 bucket (private, encrypted, versioned), a Secrets Manager session secret, a Bedrock Guardrail for kids, an ECS Fargate service behind an ALB, CloudFront for HTTPS, and an IAM task role limited to those resources.

1. In the Bedrock console, enable access to Claude Haiku 5.5, Claude Sonnet 5 and Titan Text Embeddings V2 in your region.
2. Deploy (needs Docker, Node ≥ 22.18 and AWS credentials):

   ```bash
   cd infra
   npm install
   npx cdk bootstrap   # once per account/region
   npx cdk deploy
   ```

   The `Url` output is the app's address. To change the routing, pass context, for example `npx cdk deploy -c advancedModelMinAge=13` or `-c bedrockAdvancedModelId=anthropic.claude-opus-5-5`.

## Configuration

See [`env.example`](env.example) for every setting. The main ones:

| Variable | Default | Meaning |
|---|---|---|
| `LLM_PROVIDER` | `mock` | `bedrock`, `anthropic` or `mock` |
| `BEDROCK_CHAT_MODEL_ID` | `global.amazon.nova-2-lite-v1:0` | Tutor for students younger than `ADVANCED_MODEL_MIN_AGE`. Nova IDs use the Converse API; Claude IDs with a `global.`/`us.` prefix (e.g. `global.anthropic.claude-haiku-5-5`) use InvokeModel; plain Claude IDs use the Mantle endpoint |
| `BEDROCK_ADVANCED_MODEL_ID` | `global.amazon.nova-2-lite-v1:0` | Tutor for older students, and the model that reads photos and scans |
| `ADVANCED_MODEL_MIN_AGE` | `15` | Age from which students get the advanced model (`4` = everyone, `19` = nobody) |
| `BEDROCK_FALLBACK_MODEL_ID` | (empty) | Optional model tried once if the main model declines |
| `COOKIE_SECURE` | on in production | Login cookies need HTTPS. `npm run home` sets `false`, because home addresses are plain http |
| `DAILY_MESSAGE_LIMIT` | `100` | Messages per student per day (resets at midnight UTC) |
| `DAILY_UPLOAD_LIMIT` | `20` | Uploads per student per day |
| `DAILY_VOICE_LIMIT` | `100` | Recordings (up to a minute each) per student per day |
| `SIGNUPS_PER_HOUR` | `20` | New accounts per network address per hour. Raise it if a whole class signs up from one school network |
| `MAX_ACCOUNTS` | `0` (no limit) | Sign-up closes once this many accounts exist. Accounts made while there was no limit aren't counted. `npm run home` uses `3` |
| `TRUSTED_PROXIES` | `0` | Proxies in front of the app, used to find the visitor's real address. The CDK stack sets `2` (CloudFront + load balancer) |
| `TUTOR_EFFORT` | `medium` | Claude effort: `low` is cheaper and faster, `high` is better for hard math |
| `EMBEDDINGS_PROVIDER` | `local` | `bedrock` (Titan V2) or `local` |
| `SPEECH_PROVIDER` | follows `LLM_PROVIDER` | Microphone button: `transcribe`, `mock` or `off`. When unset, `bedrock` uses `transcribe`, `mock` uses `mock` and `anthropic` turns it off |
| `STORAGE_DRIVER` | `local` | `aws` (DynamoDB + S3) or `local` |
| `BEDROCK_GUARDRAIL_ID` | (empty) | Guardrail checked against every student message |

## Next steps

- **Parental controls and COPPA/GDPR-K.** The parent page covers one family. A public site needs parent accounts that create child profiles and verify consent. Do this before launching to under-13s.
- **Bigger libraries.** Retrieval loads all of a user's chunks into memory, which is fine up to a few thousand chunks. Beyond that, move the vectors to Amazon S3 Vectors or OpenSearch Serverless; `src/lib/rag/retrieve.ts` is the only file to change.
- **Large uploads.** Ingestion runs inside the upload request (15 MB limit). For big textbooks, upload straight to S3 with a presigned URL and index the file from an SQS-triggered Lambda.
- **Hosted login.** `src/lib/auth.ts` can be swapped for Amazon Cognito (hosted UI, MFA for parents).
- **Guardrail on replies.** Run the guardrail on finished replies as well; this needs buffering, because replies are streamed.

## License

Apache-2.0
