#!/usr/bin/env node
import { execFileSync, spawn } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { dirname, extname, isAbsolute, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const appRoot = fileURLToPath(new URL("../", import.meta.url));
const args = process.argv.slice(2);
const children = new Set();
let shuttingDown = false;

const help = `Kevi starts Beads with its planning UI by default.

Usage:
  kevi                         Start bd serve and open Kevi UI
  kevi --ui                    Same as the default
  kevi --ui --no-browser       Start services without opening a browser
  kevi --ui --port 4174        Choose Kevi's local UI port
  kevi --no-ui <bd args...>    Run the Beads CLI without the UI

The command runs in the current project directory. Initialize it with bd init first.
Set KEVI_BEADS_URL to use an already-running bd serve instead of starting one.
Set KEVI_BEADS_TOKEN when that API requires bearer authentication.`;

function commandFromPath(binaryPath) {
  const fullPath = resolve(binaryPath);
  const extension = extname(fullPath).toLowerCase();
  if (extension === ".js" || extension === ".mjs" || extension === ".cjs") {
    return { command: process.execPath, prefix: [fullPath] };
  }
  if (process.platform === "win32" && [".cmd", ".bat"].includes(extension)) {
    const shim = readFileSync(fullPath, "utf8");
    const shimDir = dirname(fullPath);
    const scripts = [...shim.matchAll(/"([^"\r\n]+\.m?js)"/gi)].map((match) => match[1]);
    for (const script of scripts) {
      const expanded = script
        .replace(/%~dp0%?/gi, `${shimDir}${sep}`)
        .replace(/%dp0%/gi, `${shimDir}${sep}`);
      const candidate = isAbsolute(expanded) ? expanded : resolve(shimDir, expanded);
      if (existsSync(candidate)) return { command: process.execPath, prefix: [candidate] };
    }
    throw new Error(`Could not resolve JavaScript entry point in ${fullPath}. Set KEVI_BD_BIN to bd.exe.`);
  }
  return { command: fullPath, prefix: [] };
}

function findBeadsCommand() {
  if (process.env.KEVI_BD_BIN) return commandFromPath(process.env.KEVI_BD_BIN);
  if (process.platform !== "win32") return { command: "bd", prefix: [] };

  try {
    const matches = execFileSync("where.exe", ["bd"], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
      windowsHide: true,
    }).split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
    const native = matches.find((path) => [".exe", ".com"].includes(extname(path).toLowerCase()));
    if (native) return commandFromPath(native);
    const shim = matches.find((path) => [".cmd", ".bat"].includes(extname(path).toLowerCase()));
    if (shim) return commandFromPath(shim);
  } catch {
    // The spawn below supplies the actionable "bd not found" message.
  }
  return { command: "bd", prefix: [] };
}

function spawnChild(command, childArgs, options = {}) {
  const child = spawn(command, childArgs, {
    cwd: process.cwd(),
    env: process.env,
    windowsHide: true,
    ...options,
  });
  children.add(child);
  child.once("exit", () => children.delete(child));
  return child;
}

function stopChildren() {
  if (shuttingDown) return;
  shuttingDown = true;
  for (const child of children) {
    if (child.exitCode === null && !child.killed) child.kill("SIGTERM");
  }
}

process.on("SIGINT", () => {
  process.exitCode = 130;
  stopChildren();
});
process.on("SIGTERM", () => {
  process.exitCode = 143;
  stopChildren();
});

function waitForAddress(child, label, pattern, timeoutMs = 20_000) {
  return new Promise((resolveAddress, reject) => {
    let buffer = "";
    let ready = false;
    const timeout = setTimeout(() => {
      reject(new Error(`${label} did not report its listening address in time.`));
    }, timeoutMs);
    const onData = (chunk) => {
      buffer += chunk.toString();
      const lines = buffer.split(/\r?\n/);
      buffer = lines.pop() || "";
      for (const line of lines) {
        const match = line.match(pattern);
        if (match && !ready) {
          ready = true;
          clearTimeout(timeout);
          resolveAddress(match[1]);
        } else if (ready && line) {
          process.stdout.write(`${line}\n`);
        }
      }
    };
    child.stdout.on("data", onData);
    child.once("error", (error) => {
      clearTimeout(timeout);
      reject(error);
    });
    child.once("exit", (code) => {
      if (!ready) {
        clearTimeout(timeout);
        reject(new Error(`${label} exited before it became ready (exit ${code ?? "unknown"}).`));
      }
    });
  });
}

async function runBeadsCli(cliArgs) {
  const beads = findBeadsCommand();
  const child = spawnChild(beads.command, [...beads.prefix, ...cliArgs], { stdio: "inherit" });
  const [code, signal] = await new Promise((resolveExit) => {
    child.once("error", (error) => {
      console.error(`Could not start Beads CLI: ${error.message}`);
      process.exitCode = 1;
      resolveExit([null, null]);
    });
    child.once("exit", (exitCode, exitSignal) => resolveExit([exitCode, exitSignal]));
  });
  if (signal && !process.exitCode) process.exitCode = 1;
  else if (code !== null) process.exitCode = code;
}

function openBrowser(url) {
  let command;
  let browserArgs;
  if (process.platform === "win32") {
    command = process.env.ComSpec || "cmd.exe";
    browserArgs = ["/d", "/c", "start", "", url];
  } else if (process.platform === "darwin") {
    command = "open";
    browserArgs = [url];
  } else {
    command = "xdg-open";
    browserArgs = [url];
  }
  try {
    const browser = spawn(command, browserArgs, {
      stdio: "ignore",
      windowsHide: true,
      detached: process.platform !== "win32",
    });
    browser.once("error", () => {
      // The printed URL remains usable when no desktop browser is available.
    });
    browser.unref();
  } catch {
    // The printed URL remains usable when no desktop browser is available.
  }
}

function parseUiOptions(values) {
  const options = { port: process.env.KEVI_PORT || "4173", openBrowser: process.env.KEVI_NO_BROWSER !== "1" };
  for (let index = 0; index < values.length; index += 1) {
    const value = values[index];
    if (value === "--ui") continue;
    if (value === "--no-browser") {
      options.openBrowser = false;
      continue;
    }
    if (value === "--port") {
      const port = values[index + 1];
      if (!port || !/^\d+$/.test(port) || Number(port) < 0 || Number(port) > 65535) {
        throw new Error("--port requires a number from 0 to 65535.");
      }
      options.port = port;
      index += 1;
      continue;
    }
    throw new Error(`Unknown Kevi option: ${value}. Use --help for usage.`);
  }
  return options;
}

async function startUi(values) {
  const options = parseUiOptions(values);
  let beadsUrl = process.env.KEVI_BEADS_URL || "";
  let beadsChild = null;
  if (!beadsUrl) {
    const beads = findBeadsCommand();
    const serveArgs = [...beads.prefix, "serve", "--addr", "127.0.0.1:0"];
    if (process.env.KEVI_BEADS_TOKEN_FILE) {
      serveArgs.push("--auth-token-file", process.env.KEVI_BEADS_TOKEN_FILE);
      if (!process.env.KEVI_BEADS_TOKEN) {
        const token = readFileSync(process.env.KEVI_BEADS_TOKEN_FILE, "utf8")
          .split(/\r?\n/).map((line) => line.trim()).find(Boolean);
        if (token) process.env.KEVI_BEADS_TOKEN = token;
      }
    }
    let embeddedMode = false;
    beadsChild = spawnChild(beads.command, serveArgs, { stdio: ["inherit", "pipe", "pipe"] });
    beadsChild.stderr.on("data", (chunk) => {
      const text = chunk.toString();
      process.stderr.write(text);
      if (text.includes("requires a Dolt SQL server") || text.includes("embedded-dolt backend")) {
        embeddedMode = true;
      }
    });
    try {
      beadsUrl = await waitForAddress(beadsChild, "bd serve", /listening on (http:\/\/127\.0\.0\.1:\d+)/, 60_000);
    } catch (error) {
      if (embeddedMode) {
        throw new Error(
          "bd serve requires a server-mode workspace; this one uses embedded Dolt. " +
          "In a new folder run `bd init --shared-server` (Dolt must be on PATH) or `bd init --server`. " +
          "To use an existing bd serve, set KEVI_BEADS_URL."
        );
      }
      throw error;
    }
    beadsChild.once("exit", (code, signal) => {
      if (shuttingDown) return;
      console.error(`bd serve stopped unexpectedly (${signal || `exit ${code ?? "unknown"}`}).`);
      process.exitCode = 1;
      stopChildren();
    });
  }

  const uiEnv = {
    ...process.env,
    KEVI_PORT: options.port,
    KEVI_BEADS_URL: beadsUrl,
  };
  const uiChild = spawnChild(process.execPath, [resolve(appRoot, "server.mjs")], {
    cwd: appRoot,
    env: uiEnv,
    stdio: ["inherit", "pipe", "inherit"],
  });
  try {
    const uiUrl = await waitForAddress(uiChild, "Kevi UI", /Kevi listening on (http:\/\/127\.0\.0\.1:\d+)/);
    const entryUrl = `${uiUrl}/?view=overview`;
    console.log(`Kevi UI: ${entryUrl}`);
    if (process.env.KEVI_BEADS_URL) console.log("Using the configured Beads API.");
    else console.log("Started bd serve for the current project.");
    if (options.openBrowser) openBrowser(entryUrl);
    const [code, signal] = await new Promise((resolveExit) => {
      uiChild.once("exit", (exitCode, exitSignal) => resolveExit([exitCode, exitSignal]));
    });
    if (!shuttingDown && (signal || code)) process.exitCode = code || 1;
  } finally {
    stopChildren();
  }
}

async function main() {
  if (args[0] === "--no-ui") {
    await runBeadsCli(args.slice(1));
    return;
  }
  if (args.includes("--no-ui")) {
    throw new Error("--no-ui must be the first option.");
  }
  if (args.includes("--help") || args.includes("-h")) {
    console.log(help);
    return;
  }
  await startUi(args);
}

main().catch((error) => {
  stopChildren();
  console.error(`kevi: ${error.message}`);
  process.exitCode = 1;
});
