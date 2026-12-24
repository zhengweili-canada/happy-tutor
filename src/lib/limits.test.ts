import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { clientAddress } from "./client-ip";

describe("clientAddress", () => {
  it("counts from the right, so a made-up address in front is ignored", () => {
    expect(clientAddress("203.0.113.7, 130.176.0.1", 2)).toBe("203.0.113.7");
    expect(clientAddress("1.1.1.1, 203.0.113.7, 130.176.0.1", 2)).toBe("203.0.113.7");
  });
  it("ignores the header when no proxy is trusted", () => {
    expect(clientAddress("1.1.1.1", 0)).toBe("local");
  });
  it("shares one bucket when the header is missing or too short", () => {
    expect(clientAddress(null, 2)).toBe("unknown");
    expect(clientAddress("1.1.1.1", 2)).toBe("unknown");
  });
  it("groups an IPv6 home network together", () => {
    const a = clientAddress("2001:db8:1:2:aaaa::1, 130.176.0.1", 2);
    expect(a).toBe("2001:db8:1:2::/64");
    expect(clientAddress("2001:0db8:0001:0002:bbbb:1:2:3, 130.176.0.1", 2)).toBe(a);
    expect(clientAddress("2001:db8::1, 130.176.0.1", 2)).toBe("2001:db8:0:0::/64");
  });
});

describe("useOnce", () => {
  let useOnce: typeof import("./limits").useOnce;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "happy-limits-"));
  beforeAll(async () => {
    process.env.DATA_DIR = dir;
    ({ useOnce } = await import("./limits"));
  });
  const now = Date.UTC(2030, 0, 1, 12, 0, 0);
  const rule = { name: "t", max: 3, windowSec: 60, message: "Slow down" };

  it("allows exactly the limit, even when requests arrive together", async () => {
    const results = await Promise.allSettled(Array.from({ length: 10 }, () => useOnce({ ...rule, who: "a" }, now)));
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(3);
  });
  it("answers 429 with the wait time", async () => {
    await expect(useOnce({ ...rule, who: "a" }, now + 20_000)).rejects.toMatchObject({
      status: 429, message: "Slow down", headers: { "Retry-After": "40" },
    });
  });
  it("counts people separately and starts fresh in the next window", async () => {
    await expect(useOnce({ ...rule, who: "b" }, now)).resolves.toBeUndefined();
    await expect(useOnce({ ...rule, who: "a" }, now + 60_000)).resolves.toBeUndefined();
  });
  it("doesn't store the email or address itself", async () => {
    await useOnce({ ...rule, who: "kid@example.test" }, now);
    await new Promise((r) => setTimeout(r, 120));
    expect(fs.readFileSync(path.join(dir, "db.json"), "utf8")).not.toContain("kid@example.test");
  });
});
