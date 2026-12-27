import "server-only";
import { DynamoDBClient, ConditionalCheckFailedException } from "@aws-sdk/client-dynamodb";
import {
  BatchWriteCommand,
  DeleteCommand,
  DynamoDBDocumentClient,
  GetCommand,
  PutCommand,
  QueryCommand,
  ScanCommand,
  UpdateCommand,
  type QueryCommandInput,
} from "@aws-sdk/lib-dynamodb";
import { config } from "@/lib/config";
import type { Item, KV, QueryOptions } from "./kv";

/**
 * DynamoDB-backed store. Expects a table with string keys `pk` (partition)
 * and `sk` (sort), on-demand billing. The CDK stack in /infra creates it.
 */
export function createDynamoKV(): KV {
  const { AWS_REGION, DYNAMODB_TABLE } = config();
  const doc = DynamoDBDocumentClient.from(new DynamoDBClient({ region: AWS_REGION }), {
    marshallOptions: { removeUndefinedValues: true },
  });
  const TableName = DYNAMODB_TABLE;

  return {
    async get<T extends Item>(pk: string, sk: string) {
      const out = await doc.send(new GetCommand({ TableName, Key: { pk, sk } }));
      return (out.Item as T | undefined) ?? null;
    },
    async put(item) {
      await doc.send(new PutCommand({ TableName, Item: item }));
    },
    async putIfAbsent(item) {
      try {
        await doc.send(
          new PutCommand({
            TableName,
            Item: item,
            ConditionExpression: "attribute_not_exists(pk)",
          }),
        );
        return true;
      } catch (err) {
        if (err instanceof ConditionalCheckFailedException) return false;
        throw err;
      }
    },
    async increment(pk, sk, expiresAt) {
      const out = await doc.send(
        new UpdateCommand({
          TableName,
          Key: { pk, sk },
          UpdateExpression: "SET expiresAt = :exp ADD #count :one",
          ExpressionAttributeNames: { "#count": "count" },
          ExpressionAttributeValues: { ":exp": expiresAt, ":one": 1 },
          ReturnValues: "UPDATED_NEW",
        }),
      );
      return Number(out.Attributes?.count);
    },
    async query<T extends Item>(pk: string, opts: QueryOptions = {}) {
      const items: T[] = [];
      let ExclusiveStartKey: Record<string, unknown> | undefined;
      do {
        const input: QueryCommandInput = {
          TableName,
          KeyConditionExpression: opts.prefix
            ? "pk = :pk AND begins_with(sk, :prefix)"
            : "pk = :pk",
          ExpressionAttributeValues: opts.prefix
            ? { ":pk": pk, ":prefix": opts.prefix }
            : { ":pk": pk },
          ScanIndexForward: !opts.reverse,
          ExclusiveStartKey,
        };
        if (opts.limit) input.Limit = opts.limit - items.length;
        const out = await doc.send(new QueryCommand(input));
        items.push(...((out.Items ?? []) as T[]));
        ExclusiveStartKey = out.LastEvaluatedKey;
      } while (ExclusiveStartKey && (!opts.limit || items.length < opts.limit));
      return items;
    },
    async listBySk<T extends Item>(sk: string) {
      const items: T[] = [];
      let ExclusiveStartKey: Record<string, unknown> | undefined;
      do {
        const out = await doc.send(
          new ScanCommand({
            TableName,
            FilterExpression: "sk = :sk",
            ExpressionAttributeValues: { ":sk": sk },
            ExclusiveStartKey,
          }),
        );
        items.push(...((out.Items ?? []) as T[]));
        ExclusiveStartKey = out.LastEvaluatedKey;
      } while (ExclusiveStartKey);
      return items;
    },
    async delete(pk, sk) {
      await doc.send(new DeleteCommand({ TableName, Key: { pk, sk } }));
    },
    async deleteMany(keys) {
      for (let i = 0; i < keys.length; i += 25) {
        let requests = keys
          .slice(i, i + 25)
          .map((Key) => ({ DeleteRequest: { Key } }));
        // Retry unprocessed items with a short backoff.
        for (let attempt = 0; requests.length && attempt < 5; attempt++) {
          const out = await doc.send(
            new BatchWriteCommand({ RequestItems: { [TableName]: requests } }),
          );
          requests = (out.UnprocessedItems?.[TableName] ?? []) as typeof requests;
          if (requests.length) await new Promise((r) => setTimeout(r, 100 * 2 ** attempt));
        }
      }
    },
  };
}
