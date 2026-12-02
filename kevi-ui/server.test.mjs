import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { createServer, request } from "node:http";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";

const appDir = fileURLToPath(new URL(".", import.meta.url));
let child;
let baseUrl;

function waitForServer(process) {
  return new Promise((resolve, reject) => {
    let output = "";
    const timer = setTimeout(() => reject(new Error("Kevi server did not start.")), 5000);
    process.stdout.on("data", (chunk) => {
      output += chunk.toString();
      const match = output.match(/Kevi listening on http:\/\/127\.0\.0\.1:(\d+)/);
      if (match) {
        clearTimeout(timer);
        resolve(Number(match[1]));
      }
    });
    process.once("error", (error) => {
      clearTimeout(timer);
      reject(error);
    });
    process.once("exit", (code) => {
      if (code !== null) {
        clearTimeout(timer);
        reject(new Error(`Kevi exited before listening (${code}).`));
      }
    });
  });
}

function getWithHost(url, host) {
  return new Promise((resolve, reject) => {
    const parsed = new URL(url);
    const req = request(parsed, {
      headers: { host },
    }, (response) => {
      response.resume();
      response.once("end", () => resolve(response.statusCode));
    });
    req.once("error", reject);
    req.end();
  });
}

before(async () => {
  child = spawn(process.execPath, ["server.mjs"], {
    cwd: appDir,
    env: { ...process.env, KEVI_PORT: "0", KEVI_BEADS_URL: "", KEVI_BEADS_TOKEN: "" },
    stdio: ["ignore", "pipe", "pipe"],
  });
  const port = await waitForServer(child);
  baseUrl = `http://127.0.0.1:${port}`;
});

after(async () => {
  if (!child || child.exitCode !== null) return;
  child.kill("SIGTERM");
  await once(child, "exit");
});

test("serves the app with a restrictive content security policy", async () => {
  const response = await fetch(baseUrl);
  const html = await response.text();
  assert.equal(response.status, 200);
  assert.match(html, /JavaScript gerekli/);
  const csp = response.headers.get("content-security-policy");
  assert.match(csp, /frame-ancestors 'none'/);
  assert.match(csp, /style-src-attr 'unsafe-inline'/);
});

test("reports an unconfigured Beads endpoint without leaking server details", async () => {
  const response = await fetch(`${baseUrl}/api/status`);
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), {
    connected: false,
    error: "Beads API yapılandırılmamış.",
  });
});

test("rejects foreign Host headers", async () => {
  assert.equal(await getWithHost(`${baseUrl}/api/status`, "attacker.example"), 403);
});

test("does not proxy destructive Beads operations", async () => {
  const response = await fetch(`${baseUrl}/api/v0/beads/issues:sweep`, { method: "POST" });
  assert.equal(response.status, 404);
});

test("keeps the Beads bearer token server-side while proxying allowed reads", async () => {
  const seen = [];
  const mockBeads = createServer((req, res) => {
    seen.push({ path: req.url, authorization: req.headers.authorization });
    res.setHeader("content-type", "application/json");
    if (req.url === "/v0/beads/context") {
      res.end(JSON.stringify({ project_id: "test-project", database: "test-db" }));
      return;
    }
    if (req.url.startsWith("/v0/beads/issues")) {
      res.end(JSON.stringify({ items: [], has_more: false }));
      return;
    }
    if (req.url.startsWith("/v0/beads/dependencies:")) {
      res.end(JSON.stringify(req.url.startsWith("/v0/beads/dependencies:remove")
        ? { removed: true }
        : { added: [{ issue_id: "bd-test", depends_on_id: "bd-blocker", type: "blocks" }] }));
      return;
    }
    res.writeHead(404);
    res.end("{}");
  });
  await new Promise((resolve) => mockBeads.listen(0, "127.0.0.1", resolve));
  const mockPort = mockBeads.address().port;
  const connectedKevi = spawn(process.execPath, ["server.mjs"], {
    cwd: appDir,
    env: {
      ...process.env,
      KEVI_PORT: "0",
      KEVI_BEADS_URL: `http://127.0.0.1:${mockPort}`,
      KEVI_BEADS_TOKEN: "test-only-secret",
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
  try {
    const port = await waitForServer(connectedKevi);
    const connectedUrl = `http://127.0.0.1:${port}`;
    const status = await fetch(`${connectedUrl}/api/status`).then((response) => response.json());
    assert.equal(status.connected, true);
    assert.equal(status.context.project_id, "test-project");

    const issuesResponse = await fetch(`${connectedUrl}/api/v0/beads/issues?limit=10`);
    assert.equal(issuesResponse.status, 200);
    assert.deepEqual(await issuesResponse.json(), { items: [], has_more: false });
    const dependencyResponse = await fetch(`${connectedUrl}/api/v0/beads/dependencies:add`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        actor: "kevi-ui",
        edges: [{ issue_id: "bd-test", depends_on_id: "bd-blocker", type: "blocks" }],
      }),
    });
    assert.equal(dependencyResponse.status, 200);
    assert.deepEqual(await dependencyResponse.json(), {
      added: [{ issue_id: "bd-test", depends_on_id: "bd-blocker", type: "blocks" }],
    });
    const removeResponse = await fetch(`${connectedUrl}/api/v0/beads/dependencies:remove`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ actor: "kevi-ui", issue_id: "bd-test", depends_on_id: "bd-blocker" }),
    });
    assert.equal(removeResponse.status, 200);
    assert.deepEqual(await removeResponse.json(), { removed: true });

    const closeResponse = await fetch(`${connectedUrl}/api/v0/beads/issues/bd-test:close`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ actor: "kevi-ui" }),
    });
    const reopenResponse = await fetch(`${connectedUrl}/api/v0/beads/issues/bd-test:reopen`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ actor: "kevi-ui" }),
    });
    assert.equal(closeResponse.status, 200);
    assert.equal(reopenResponse.status, 200);
    assert.equal(seen.length, 6);
    assert.ok(seen.every((entry) => entry.authorization === "Bearer test-only-secret"));
    assert.equal(JSON.stringify(status).includes("test-only-secret"), false);
  } finally {
    connectedKevi.kill("SIGTERM");
    await once(connectedKevi, "exit");
    await new Promise((resolve) => mockBeads.close(resolve));
  }
});
