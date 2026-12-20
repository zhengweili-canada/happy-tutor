import "server-only";
import fs from "node:fs/promises";
import path from "node:path";
import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { config } from "@/lib/config";

/** Stores the original uploaded files. S3 in production, ./.data/blobs locally. */
export interface BlobStore {
  put(key: string, body: Buffer, contentType: string): Promise<void>;
  get(key: string): Promise<Buffer>;
  delete(key: string): Promise<void>;
}

function createS3Store(): BlobStore {
  const { AWS_REGION, S3_BUCKET } = config();
  const s3 = new S3Client({ region: AWS_REGION });
  return {
    async put(key, body, contentType) {
      await s3.send(
        new PutObjectCommand({
          Bucket: S3_BUCKET,
          Key: key,
          Body: body,
          ContentType: contentType,
          ServerSideEncryption: "AES256",
        }),
      );
    },
    async get(key) {
      const out = await s3.send(new GetObjectCommand({ Bucket: S3_BUCKET, Key: key }));
      const bytes = await out.Body!.transformToByteArray();
      return Buffer.from(bytes);
    },
    async delete(key) {
      await s3.send(new DeleteObjectCommand({ Bucket: S3_BUCKET, Key: key }));
    },
  };
}

function createLocalStore(): BlobStore {
  const root = path.resolve(config().DATA_DIR, "blobs");
  const resolve = (key: string) => {
    const p = path.resolve(root, key);
    if (!p.startsWith(root + path.sep)) throw new Error("Invalid blob key");
    return p;
  };
  return {
    async put(key, body) {
      const p = resolve(key);
      await fs.mkdir(path.dirname(p), { recursive: true });
      await fs.writeFile(p, body);
    },
    async get(key) {
      return fs.readFile(resolve(key));
    },
    async delete(key) {
      await fs.rm(resolve(key), { force: true });
    },
  };
}

let store: BlobStore | null = null;
export function blobs(): BlobStore {
  store ??= config().STORAGE_DRIVER === "aws" ? createS3Store() : createLocalStore();
  return store;
}
