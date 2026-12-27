// Runs Happy Tutor at home: builds the app, then serves it to devices on your Wi-Fi.
//
//   npm run home           start the app
//   npm run home:filter    once: create the safety filter in your AWS account
//   npm run home:parent    set or change the password of the parent page (/parent)
//
// Accounts, chats, files, the login key, the filter ID and a hash of the parent password stay in ./.data-home (never committed).
import { execFileSync, spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import bcrypt from "bcryptjs";

const root = path.resolve(import.meta.dirname, "..");
const dataDir = path.join(root, ".data-home");
const filterFile = path.join(dataDir, "guardrail.json");
const keyFile = path.join(dataDir, "session-secret");
const parentFile = path.join(dataDir, "parent-password-hash");
const region = "us-east-1";
const port = process.env.PORT || "3100"; // not 3000, which many other local sites use

fs.mkdirSync(dataDir, { recursive: true, mode: 0o700 });

if (process.argv[2] === "create-filter") createFilter();
else if (process.argv[2] === "parent-password") await setParentPassword();
else await start();

function createFilter() {
  if (fs.existsSync(filterFile)) {
    console.log("The safety filter is already set up.");
    return;
  }
  const aws = (...args) => JSON.parse(execFileSync("aws", ["bedrock", ...args, "--region", region, "--output", "json"], { encoding: "utf8" }));
  // The same rules the AWS deployment uses.
  const policy = JSON.parse(fs.readFileSync(path.join(root, "infra/lib/kids-guardrail.json"), "utf8"));
  const input = JSON.stringify({ name: "happy-tutor-home", ...policy });
  const { guardrailId } = aws("create-guardrail", "--cli-input-json", input);
  for (let i = 0; aws("get-guardrail", "--guardrail-identifier", guardrailId).status !== "READY"; i++) {
    if (i > 30) throw new Error(`Guardrail ${guardrailId} isn't ready yet. Check it in the Bedrock console.`);
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 2000);
  }
  const { version } = aws("create-guardrail-version", "--guardrail-identifier", guardrailId);
  fs.writeFileSync(filterFile, JSON.stringify({ id: guardrailId, version }, null, 2) + "\n");
  console.log(`Safety filter created (${guardrailId}, version ${version}).`);
}

/** Asks for a password without showing it. */
function askHidden(question) {
  const { stdin, stdout } = process;
  stdout.write(question);
  return new Promise((resolve) => {
    let typed = "";
    stdin.setRawMode(true);
    stdin.setEncoding("utf8");
    stdin.resume();
    const onData = (data) => {
      for (const key of data) {
        if (key === "\u0003") {
          stdin.setRawMode(false);
          stdout.write("\nNothing was changed.\n");
          process.exit(1);
        } else if (key === "\r" || key === "\n") {
          stdin.off("data", onData);
          stdin.setRawMode(false);
          stdin.pause();
          stdout.write("\n");
          return resolve(typed);
        } else if (key === "\u007f" || key === "\b") typed = typed.slice(0, -1);
        else if (key >= " ") typed += key;
      }
    };
    stdin.on("data", onData);
  });
}

async function setParentPassword() {
  if (!process.stdin.isTTY) {
    console.error("Run this in a terminal window, so you can type the password.");
    process.exit(1);
  }
  console.log("This password opens the parent page. Choose one the children don't know (at least 8 characters).");
  console.log("Nothing shows while you type.\n");
  const password = await askHidden("New parent password: ");
  if (password.length < 8 || Buffer.byteLength(password) > 72) {
    console.error("It needs at least 8 characters, and no more than 72. Nothing was changed.");
    process.exit(1);
  }
  if ((await askHidden("Type it again: ")) !== password) {
    console.error("Those two don't match. Nothing was changed.");
    process.exit(1);
  }
  fs.writeFileSync(parentFile, await bcrypt.hash(password, 12), { mode: 0o600 });
  console.log("\nSaved. If Happy Tutor is running, stop it with Ctrl+C and start it again to use the new password.");
}

/** True if nothing else is using the port. */
function portFree() {
  return new Promise((resolve, reject) => {
    const probe = net.createServer();
    probe.once("error", (err) => (err.code === "EADDRINUSE" ? resolve(false) : reject(err)));
    probe.listen(Number(port), "0.0.0.0", () => probe.close(() => resolve(true)));
  });
}

async function start() {
  if (!fs.existsSync(filterFile)) {
    console.error("The safety filter isn't set up yet. Run this first:\n\n  npm run home:filter\n");
    process.exit(1);
  }
  // Checked before building, so a copy that is already running isn't disturbed.
  if (!(await portFree())) {
    console.error(
      `Port ${port} is already in use. Happy Tutor may already be running in another window.\n` +
        `If it's something else, choose another port:\n\n  PORT=${Number(port) + 1} npm run home\n`,
    );
    process.exit(1);
  }
  const filter = JSON.parse(fs.readFileSync(filterFile, "utf8"));
  if (!fs.existsSync(keyFile)) fs.writeFileSync(keyFile, randomBytes(48).toString("base64url"), { mode: 0o600 });

  const parentHash = fs.existsSync(parentFile) ? fs.readFileSync(parentFile, "utf8") : "";

  console.log("Getting Happy Tutor ready...");
  execFileSync("npm", ["run", "build"], {
    cwd: root,
    stdio: ["ignore", "ignore", "inherit"],
    env: { ...process.env, NODE_ENV: "production", NEXT_TELEMETRY_DISABLED: "1" },
  });
  const app = path.join(root, ".next/standalone");
  fs.cpSync(path.join(root, ".next/static"), path.join(app, ".next/static"), { recursive: true });
  fs.cpSync(path.join(root, "public"), path.join(app, "public"), { recursive: true });

  const env = {
    ...process.env,
    NODE_ENV: "production",
    HOSTNAME: "0.0.0.0", // reachable from other devices at home
    PORT: port,
    SESSION_SECRET: fs.readFileSync(keyFile, "utf8"),
    COOKIE_SECURE: "false", // home addresses are plain http
    STORAGE_DRIVER: "local",
    DATA_DIR: dataDir,
    LLM_PROVIDER: "bedrock",
    EMBEDDINGS_PROVIDER: "bedrock",
    AWS_REGION: region,
    BEDROCK_GUARDRAIL_ID: filter.id,
    BEDROCK_GUARDRAIL_VERSION: filter.version,
    TRUSTED_PROXIES: "0",
    MAX_ACCOUNTS: process.env.MAX_ACCOUNTS || "3", // sign-up closes after this many
    PARENT_PASSWORD_HASH: parentHash,
  };
  const server = path.join(app, "server.js");
  // On a Mac, caffeinate stops it falling asleep from inactivity while the app runs.
  const child =
    process.platform === "darwin"
      ? spawn("caffeinate", ["-i", process.execPath, server], { cwd: app, env, stdio: ["ignore", "ignore", "inherit"] })
      : spawn(process.execPath, [server], { cwd: app, env, stdio: ["ignore", "ignore", "inherit"] });
  child.on("exit", (code) => process.exit(code ?? 0));
  for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => child.kill(signal));

  // Wait until it really answers before saying it's ready.
  for (let up = false; !up; ) {
    await new Promise((r) => setTimeout(r, 300));
    up = await fetch(`http://127.0.0.1:${port}/login`).then((r) => r.ok, () => false);
  }

  const addresses = Object.values(os.networkInterfaces())
    .flat()
    .filter((a) => a && a.family === "IPv4" && !a.internal && !a.address.startsWith("169.254."))
    .map((a) => `http://${a.address}:${port}`);
  console.log(`
Happy Tutor is running. Keep this window open.

  On this computer:       http://localhost:${port}
  On the same Wi-Fi:      ${addresses.join("  or  ") || "(not connected to a network)"}
  For parents:            ${parentHash ? `http://localhost:${port}/parent` : "not set up yet. Run npm run home:parent"}

Press Ctrl+C to stop.
`);
}
