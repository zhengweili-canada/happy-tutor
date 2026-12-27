import "server-only";
import fs from "node:fs";
import path from "node:path";
import { config } from "@/lib/config";
import type { Item, KV, QueryOptions } from "./kv";

/**
 * Development-only store: all items live in memory and are flushed to
 * `<DATA_DIR>/db.json` after each write. Not safe for multiple processes.
 */
export function createLocalKV(): KV {
  const dir = path.resolve(config().DATA_DIR);
  const file = path.join(dir, "db.json");
  fs.mkdirSync(dir, { recursive: true });

  // partition -> (sort key -> item)
  const data = new Map<string, Map<string, Item>>();
  if (fs.existsSync(file)) {
    const raw = JSON.parse(fs.readFileSync(file, "utf8")) as Item[];
    for (const item of raw) partition(item.pk).set(item.sk, item);
  }

  function partition(pk: string) {
    let p = data.get(pk);
    if (!p) {
      p = new Map();
      data.set(pk, p);
    }
    return p;
  }

  let flushTimer: NodeJS.Timeout | null = null;
  function flush() {
    if (flushTimer) return;
    flushTimer = setTimeout(() => {
      flushTimer = null;
      const all: Item[] = [];
      for (const p of data.values()) all.push(...p.values());
      const tmp = `${file}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(all));
      fs.renameSync(tmp, file);
    }, 50);
  }

  const clone = <T>(v: T): T => structuredClone(v);

  return {
    async get<T extends Item>(pk: string, sk: string) {
      const item = data.get(pk)?.get(sk);
      return item ? (clone(item) as T) : null;
    },
    async put(item) {
      partition(item.pk).set(item.sk, clone(item));
      flush();
    },
    async putIfAbsent(item) {
      const p = partition(item.pk);
      if (p.has(item.sk)) return false;
      p.set(item.sk, clone(item));
      flush();
      return true;
    },
    async increment(pk, sk, expiresAt) {
      const p = partition(pk);
      const now = Date.now() / 1000;
      // DynamoDB removes expired counters by itself; here, tidy this one's old windows.
      for (const [key, i] of p) if (typeof i.expiresAt === "number" && i.expiresAt < now) p.delete(key);
      const count = Number(p.get(sk)?.count ?? 0) + 1;
      p.set(sk, { pk, sk, count, expiresAt });
      flush();
      return count;
    },
    async query<T extends Item>(pk: string, opts: QueryOptions = {}) {
      const p = data.get(pk);
      if (!p) return [];
      let items = [...p.values()].filter(
        (i) => !opts.prefix || i.sk.startsWith(opts.prefix),
      );
      items.sort((a, b) => (a.sk < b.sk ? -1 : a.sk > b.sk ? 1 : 0));
      if (opts.reverse) items.reverse();
      if (opts.limit) items = items.slice(0, opts.limit);
      return items.map((i) => clone(i) as T);
    },
    async listBySk<T extends Item>(sk: string) {
      const items = [...data.values()].map((p) => p.get(sk)).filter((i) => i !== undefined);
      return items.map((i) => clone(i) as T);
    },
    async delete(pk, sk) {
      data.get(pk)?.delete(sk);
      flush();
    },
    async deleteMany(keys) {
      for (const k of keys) data.get(k.pk)?.delete(k.sk);
      flush();
    },
  };
}
