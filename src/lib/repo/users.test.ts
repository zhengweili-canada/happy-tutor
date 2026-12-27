import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";

describe("MAX_ACCOUNTS", () => {
  let users: typeof import("./users");
  beforeAll(async () => {
    process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "happy-users-"));
    process.env.MAX_ACCOUNTS = "3";
    users = await import("./users");
  });
  const person = (email: string) => ({ email, passwordHash: "x", displayName: "Kid", age: 9, gender: "girl" as const, style: "balanced" as const });

  it("doesn't use up a place when the email is taken", async () => {
    await users.createUser(person("a@example.com"));
    for (let i = 0; i < 5; i++) {
      await expect(users.createUser(person("A@example.com"))).rejects.toBeInstanceOf(users.EmailTakenError);
    }
    expect(await users.signupOpen()).toBe(true);
  });

  it("fills exactly the places left, even when sign-ups arrive together", async () => {
    const results = await Promise.allSettled(Array.from({ length: 10 }, (_, i) => users.createUser(person(`b${i}@example.com`))));
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(2);
    for (const r of results) if (r.status === "rejected") expect(r.reason).toBeInstanceOf(users.SignupClosedError);
    expect(await users.signupOpen()).toBe(false);
  });

  it("leaves no trace of a refused sign-up, and existing accounts still log in", async () => {
    await expect(users.createUser(person("late@example.com"))).rejects.toBeInstanceOf(users.SignupClosedError);
    expect(await users.findUserForLogin("late@example.com")).toBeNull();
    expect((await users.findUserForLogin("a@example.com"))?.user.displayName).toBe("Kid");
  });
});
