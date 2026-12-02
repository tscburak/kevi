import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { test } from "node:test";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

const appDir = fileURLToPath(new URL("../", import.meta.url));
const cliPath = fileURLToPath(new URL("../bin/kevi.mjs", import.meta.url));
const fakeBdPath = fileURLToPath(new URL("../fixtures/fake-bd.mjs", import.meta.url));

function runCli(args, env = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [cliPath, ...args], {
      cwd: appDir,
      env: { ...process.env, ...env, KEVI_BD_BIN: fakeBdPath },
      stdio: ["ignore", "pipe", "pipe"],
    });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (chunk) => { stdout += chunk.toString(); });
    child.stderr.on("data", (chunk) => { stderr += chunk.toString(); });
    child.once("error", reject);
    child.once("exit", (code, signal) => resolve({ child, code, signal, stdout, stderr }));
  });
}

function startCli(args, env = {}) {
  const child = spawn(process.execPath, [cliPath, ...args], {
    cwd: appDir,
    env: { ...process.env, ...env, KEVI_BD_BIN: fakeBdPath },
    stdio: ["ignore", "pipe", "pipe"],
  });
  let output = "";
  child.stdout.on("data", (chunk) => { output += chunk.toString(); });
  child.stderr.on("data", (chunk) => { output += chunk.toString(); });
  return {
    child,
    waitFor(pattern, timeoutMs = 8000) {
      if (pattern.test(output)) return Promise.resolve(output);
      return new Promise((resolve, reject) => {
        const timer = setTimeout(() => {
          reject(new Error(`Timed out waiting for ${pattern}; output was:\n${output}`));
        }, timeoutMs);
        const check = () => {
          if (!pattern.test(output)) return;
          clearTimeout(timer);
          child.stdout.off("data", check);
          child.stderr.off("data", check);
          resolve(output);
        };
        child.stdout.on("data", check);
        child.stderr.on("data", check);
      });
    },
  };
}

test("no-ui forwards Beads arguments and current project directory", async () => {
  const result = await runCli(["--no-ui", "ready", "--priority", "1"]);
  assert.equal(result.code, 0, result.stderr);
  assert.deepEqual(JSON.parse(result.stdout.trim()), {
    args: ["ready", "--priority", "1"],
    cwd: resolve(appDir),
  });
});

test("no-ui passes Beads flags such as --help through", async () => {
  const result = await runCli(["--no-ui", "--help"]);
  assert.equal(result.code, 0, result.stderr);
  assert.deepEqual(JSON.parse(result.stdout.trim()).args, ["--help"]);
});

test("default mode starts bd serve and the Kevi UI", async (t) => {
  const app = startCli(["--no-browser"], {
    KEVI_PORT: "0",
    KEVI_BEADS_URL: "",
    KEVI_BEADS_TOKEN: "",
    KEVI_NO_BROWSER: "1",
  });
  t.after(async () => {
    if (app.child.exitCode !== null) return;
    app.child.kill("SIGTERM");
    await once(app.child, "exit");
  });

  await app.waitFor(/Kevi UI: http:\/\/127\.0\.0\.1:\d+\/\?view=overview/);
  const output = await app.waitFor(/Started bd serve for the current project\./);
  const match = output.match(/Kevi UI: (http:\/\/127\.0\.0\.1:\d+\/\?view=overview)/);
  assert.ok(output.includes("Started bd serve for the current project."));
  const response = await fetch(match[1].replace("/?view=overview", "/"));
  assert.equal(response.status, 200);
  assert.match(await response.text(), /Kevi proje planlama/);
});
