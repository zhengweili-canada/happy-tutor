import "server-only";
import { config } from "@/lib/config";

/**
 * A tiny single-table key/value interface. Every record has a partition key
 * (`pk`) and a sort key (`sk`). It maps 1:1 onto a DynamoDB table and onto a
 * JSON file for local development.
 *
 * Key layout (see README "Data model"):
 *   USER#<userId>      PROFILE              user profile
 *   EMAIL#<email>      EMAIL                email -> userId (uniqueness)
 *   ACCOUNTS           PLACE#<n>            place held by an account (only with MAX_ACCOUNTS)
 *   USER#<userId>      CONV#<convId>        conversation summary
 *   CONV#<convId>      MSG#<seq>            chat message
 *   USER#<userId>      DOC#<docId>          document metadata
 *   USER#<userId>      SUMMARY#<convId>     summary of a chat for the parent page
 *   USER#<userId>      MEMORY                learning note carried between chats
 *   USER#<userId>      GUIDE                 the parent's note on how to teach this child
 *   CHUNKS#<userId>    <docId>#<index>      document chunk + embedding
 *   LIMIT#<rule>#<who> WINDOW#<start>       usage counter (expires by itself)
 */
export interface Item {
  pk: string;
  sk: string;
  [key: string]: unknown;
}

export interface QueryOptions {
  /** Only return items whose sort key starts with this prefix. */
  prefix?: string;
  /** Newest-first when sort keys are time-ordered. */
  reverse?: boolean;
  limit?: number;
}

export interface KV {
  get<T extends Item>(pk: string, sk: string): Promise<T | null>;
  put(item: Item): Promise<void>;
  /** Writes only if no item with this key exists. Returns false if it did. */
  putIfAbsent(item: Item): Promise<boolean>;
  /** Atomically adds 1 to a counter and returns the new count. `expiresAt` is in epoch seconds. */
  increment(pk: string, sk: string, expiresAt: number): Promise<number>;
  query<T extends Item>(pk: string, opts?: QueryOptions): Promise<T[]>;
  /** Every item with this sort key, whatever its partition. Reads the whole store, so only for rare use. */
  listBySk<T extends Item>(sk: string): Promise<T[]>;
  delete(pk: string, sk: string): Promise<void>;
  deleteMany(keys: Array<{ pk: string; sk: string }>): Promise<void>;
}

const g = globalThis as unknown as { __happyKv?: Promise<KV> };

export function kv(): Promise<KV> {
  if (!g.__happyKv) {
    g.__happyKv =
      config().STORAGE_DRIVER === "aws"
        ? import("./kv-dynamo").then((m) => m.createDynamoKV())
        : import("./kv-local").then((m) => m.createLocalKV());
  }
  return g.__happyKv;
}
