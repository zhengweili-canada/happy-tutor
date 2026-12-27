import "server-only";
import { z } from "zod";
import type { ModelRoutes } from "@/lib/tutor/routing";

const Effort = z.enum(["low", "medium", "high", "xhigh", "max"]);

const schema = z.object({
  NODE_ENV: z.string().default("development"),
  SESSION_SECRET: z.string().optional(),
  // Login cookies need HTTPS in production. Set "false" only for plain-http home use (npm run home).
  COOKIE_SECURE: z.enum(["true", "false"]).optional(),

  STORAGE_DRIVER: z.enum(["local", "aws"]).default("local"),
  DATA_DIR: z.string().default(".data"),
  AWS_REGION: z.string().default("us-east-1"),
  DYNAMODB_TABLE: z.string().default("happy-tutor"),
  S3_BUCKET: z.string().default(""),

  LLM_PROVIDER: z.enum(["bedrock", "anthropic", "mock"]).default("mock"),
  // Age-based routing: the cheaper chat model for younger students, the
  // advanced model for older ones and for reading photos/scans.
  // Amazon Nova 2 Lite by default while Claude access is pending on the AWS account.
  // Claude: global.anthropic.claude-haiku-5-5 (InvokeModel) / anthropic.claude-sonnet-5 (Mantle).
  BEDROCK_CHAT_MODEL_ID: z.string().default("global.amazon.nova-2-lite-v1:0"),
  BEDROCK_ADVANCED_MODEL_ID: z.string().default("global.amazon.nova-2-lite-v1:0"),
  ANTHROPIC_CHAT_MODEL_ID: z.string().default("claude-haiku-5-5"),
  ANTHROPIC_ADVANCED_MODEL_ID: z.string().default("claude-sonnet-5"),
  // 4 = advanced model for everyone, 19 = chat model for everyone.
  ADVANCED_MODEL_MIN_AGE: z.coerce.number().int().min(4).max(19).default(15),
  BEDROCK_FALLBACK_MODEL_ID: z.string().default(""),
  ANTHROPIC_FALLBACK_MODEL_ID: z.string().default(""),
  TUTOR_EFFORT: Effort.default("medium"),
  BEDROCK_GUARDRAIL_ID: z.string().default(""),
  BEDROCK_GUARDRAIL_VERSION: z.string().default("DRAFT"),

  // Microphone button: "transcribe" (Amazon Transcribe), "mock" or "off". Follows LLM_PROVIDER when unset.
  SPEECH_PROVIDER: z.enum(["transcribe", "mock", "off"]).optional(),

  // Usage limits (lib/limits.ts). Days reset at midnight UTC.
  DAILY_MESSAGE_LIMIT: z.coerce.number().int().min(1).default(100),
  DAILY_VOICE_LIMIT: z.coerce.number().int().min(1).default(100),
  DAILY_UPLOAD_LIMIT: z.coerce.number().int().min(1).default(20),
  SIGNUPS_PER_HOUR: z.coerce.number().int().min(1).default(20),
  // Sign-up closes for good once this many accounts exist. 0 = no limit. `npm run home` sets 3.
  MAX_ACCOUNTS: z.coerce.number().int().min(0).max(100).default(0),
  // Bcrypt hash of the password for /parent, where a parent sees learning summaries of every
  // account. Empty = no such page. Needs MAX_ACCOUNTS, so it can't show strangers' children.
  // `npm run home:parent` sets it.
  PARENT_PASSWORD_HASH: z.string().default(""),
  // How many proxies we run in front of the app (CloudFront + load balancer = 2).
  TRUSTED_PROXIES: z.coerce.number().int().min(0).max(5).default(0),

  EMBEDDINGS_PROVIDER: z.enum(["bedrock", "local"]).default("local"),
  BEDROCK_EMBEDDING_MODEL_ID: z.string().default("amazon.titan-embed-text-v2:0"),
  EMBEDDING_DIMENSIONS: z.coerce.number().int().default(1024),
});

export type Config = z.infer<typeof schema>;

let cached: Config | null = null;

export function config(): Config {
  if (cached) return cached;
  // Empty strings in .env files should behave like "unset".
  const env = Object.fromEntries(
    Object.entries(process.env).filter(([, v]) => v !== undefined && v !== ""),
  );
  const parsed = schema.parse(env);
  if (!parsed.SESSION_SECRET) {
    if (parsed.NODE_ENV === "production") {
      throw new Error("SESSION_SECRET must be set in production.");
    }
    parsed.SESSION_SECRET = "dev-only-insecure-secret-change-me-please-0123456789";
  }
  if (parsed.STORAGE_DRIVER === "aws" && !parsed.S3_BUCKET) {
    throw new Error("S3_BUCKET must be set when STORAGE_DRIVER=aws.");
  }
  cached = parsed;
  return parsed;
}

/** What the microphone button uses. Only setups that already use AWS for the tutor send speech there. */
export function speechProvider(): "transcribe" | "mock" | "off" {
  const c = config();
  return c.SPEECH_PROVIDER ?? ({ bedrock: "transcribe", mock: "mock", anthropic: "off" } as const)[c.LLM_PROVIDER];
}

/** Model IDs for the configured provider (see tutor/routing.ts). */
export function modelRoutes(): ModelRoutes {
  const c = config();
  return c.LLM_PROVIDER === "anthropic"
    ? {
        chat: c.ANTHROPIC_CHAT_MODEL_ID,
        advanced: c.ANTHROPIC_ADVANCED_MODEL_ID,
        fallback: c.ANTHROPIC_FALLBACK_MODEL_ID,
        advancedMinAge: c.ADVANCED_MODEL_MIN_AGE,
      }
    : {
        chat: c.BEDROCK_CHAT_MODEL_ID,
        advanced: c.BEDROCK_ADVANCED_MODEL_ID,
        fallback: c.BEDROCK_FALLBACK_MODEL_ID,
        advancedMinAge: c.ADVANCED_MODEL_MIN_AGE,
      };
}
