import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import bcrypt from "bcryptjs";
import { beforeEach, describe, expect, it, vi } from "vitest";

const jar = new Map<string, string>();
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (jar.has(name) ? { value: jar.get(name) } : undefined),
    set: (name: string, value: string) => void jar.set(name, value),
    delete: (name: string) => void jar.delete(name),
  }),
}));

/** The app as it starts with these settings. */
async function start(env: Record<string, string>) {
  vi.resetModules();
  Object.assign(process.env, { DATA_DIR: dir, MAX_ACCOUNTS: "3", PARENT_PASSWORD_HASH: hash, ...env });
  return { parent: await import("./parent-auth"), auth: await import("./auth"), users: await import("./repo/users") };
}
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "happy-parent-"));
const hash = bcrypt.hashSync("parent-pass", 4);

describe("the parent page's password", () => {
  beforeEach(() => jar.clear());

  it("opens with the right password only, until locked", async () => {
    const { parent } = await start({});
    await expect(parent.requireParent()).rejects.toMatchObject({ status: 403 });
    await expect(parent.parentLogin("wrong-pass")).rejects.toMatchObject({ status: 403 });
    expect(await parent.parentSignedIn()).toBe(false);
    await parent.parentLogin("parent-pass");
    expect(await parent.parentSignedIn()).toBe(true);
    await parent.parentLogout();
    expect(await parent.parentSignedIn()).toBe(false);
  });

  it("doesn't take a child's login for a parent's, or the other way round", async () => {
    const { parent, auth, users } = await start({});
    const kid = await users.createUser({ email: "a@example.com", passwordHash: "x", displayName: "Kid", age: 9, gender: "girl", style: "balanced" });
    await auth.startSession(kid.id);
    await parent.parentLogin("parent-pass");
    const [child, grownUp] = [jar.get("ht_session")!, jar.get("ht_parent")!];
    expect((await auth.currentUser())?.id).toBe(kid.id);
    jar.set("ht_session", grownUp).set("ht_parent", child);
    expect(await auth.currentUser()).toBeNull();
    expect(await parent.parentSignedIn()).toBe(false);
  });

  it("ends open sessions when the password changes", async () => {
    await (await start({})).parent.parentLogin("parent-pass");
    const { parent } = await start({ PARENT_PASSWORD_HASH: bcrypt.hashSync("another-pass", 4) });
    expect(await parent.parentSignedIn()).toBe(false);
  });

  it("isn't there without a password, or when anyone can sign up", async () => {
    const settings: Array<Record<string, string>> = [{ PARENT_PASSWORD_HASH: "" }, { MAX_ACCOUNTS: "0" }];
    for (const env of settings) {
      const { parent } = await start(env);
      expect(parent.parentPageOn()).toBe(false);
      await expect(parent.parentLogin("parent-pass")).rejects.toMatchObject({ status: 404 });
      await expect(parent.requireParent()).rejects.toMatchObject({ status: 404 });
    }
  });
});
