import { createServer } from "node:http";
import { readFile, stat } from "node:fs/promises";
import { extname, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL(".", import.meta.url));
const publicRoot = resolve(root, "public");
const host = "127.0.0.1";
const port = Number(process.env.KEVI_PORT || 4173);
let boundPort = port;
const apiBase = process.env.KEVI_BEADS_URL || "";
const apiToken = process.env.KEVI_BEADS_TOKEN || "";
const maxBodyBytes = 1024 * 1024;
const requestTimeoutMs = 20_000;

function configuredApiBase() {
  if (!apiBase) return null;
  const parsed = new URL(apiBase);
  const localHosts = new Set(["127.0.0.1", "localhost", "[::1]"]);
  if (!["http:", "https:"].includes(parsed.protocol)) {
    throw new Error("KEVI_BEADS_URL must use HTTP or HTTPS.");
  }
  if (parsed.username || parsed.password || parsed.search || parsed.hash) {
    throw new Error("KEVI_BEADS_URL must not contain credentials, query, or fragment.");
  }
  if (parsed.protocol === "http:" && !localHosts.has(parsed.hostname)) {
    throw new Error("Remote Beads API endpoints must use HTTPS.");
  }
  return parsed;
}

const beadsBase = configuredApiBase();

const contentTypes = new Map([
  [".css", "text/css; charset=utf-8"],
  [".html", "text/html; charset=utf-8"],
  [".js", "text/javascript; charset=utf-8"],
  [".json", "application/json; charset=utf-8"],
  [".svg", "image/svg+xml"],
]);

function json(res, status, value) {
  res.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
    "x-content-type-options": "nosniff",
  });
  res.end(JSON.stringify(value));
}

function validOrigin(req) {
  const allowedHosts = new Set([`127.0.0.1:${boundPort}`, `localhost:${boundPort}`]);
  if (!allowedHosts.has(req.headers.host)) return false;
  const origin = req.headers.origin;
  return !origin || origin === `http://${req.headers.host}`;
}

function allowedApiRequest(method, pathname) {
  if (method === "GET" && pathname === "/v0/beads/context") return true;
  if (method === "GET" && pathname === "/v0/beads/issues") return true;
  if (method === "POST" && pathname === "/v0/beads/issues") return true;
  if (method === "GET" && pathname === "/v0/beads/dependencies") return true;
  if (
    ["GET", "PATCH"].includes(method) &&
    /^\/v0\/beads\/issues\/[A-Za-z0-9._-]+$/.test(pathname)
  ) {
    return true;
  }
  if (
    method === "POST" &&
    /^\/v0\/beads\/issues\/[A-Za-z0-9._-]+:close$/.test(pathname)
  ) {
    return true;
  }
  if (
    method === "POST" &&
    /^\/v0\/beads\/issues\/[A-Za-z0-9._-]+:reopen$/.test(pathname)
  ) {
    return true;
  }
  if (
    method === "POST" &&
    ["/v0/beads/dependencies:add", "/v0/beads/dependencies:remove"].includes(pathname)
  ) {
    return true;
  }
  return false;
}

async function readBody(req) {
  const chunks = [];
  let length = 0;
  for await (const chunk of req) {
    length += chunk.length;
    if (length > maxBodyBytes) throw new Error("request body too large");
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

async function proxyApi(req, res, requestUrl) {
  if (!validOrigin(req)) {
    json(res, 403, { error: "Kevi yalnızca yerel ve aynı kaynaklı isteklere izin verir." });
    return;
  }
  const targetPath = requestUrl.pathname.slice("/api".length);
  if (!allowedApiRequest(req.method, targetPath)) {
    json(res, 404, { error: "Bu Beads API işlemi Kevi üzerinden kullanılamaz." });
    return;
  }
  if (!beadsBase) {
    json(res, 503, {
      error: "Set KEVI_BEADS_URL to a running bd serve endpoint.",
      connected: false,
    });
    return;
  }

  let body;
  try {
    body = await readBody(req);
  } catch {
    json(res, 413, { error: "İstek gövdesi Kevi boyut sınırını aşıyor." });
    return;
  }

  try {
    const target = new URL(`${targetPath}${requestUrl.search}`, beadsBase);
    const headers = { accept: "application/json" };
    if (body.length > 0) headers["content-type"] = req.headers["content-type"] || "application/json";
    if (apiToken) headers.authorization = `Bearer ${apiToken}`;

    const upstream = await fetch(target, {
      method: req.method,
      headers,
      body: body.length > 0 ? body : undefined,
      redirect: "manual",
      signal: AbortSignal.timeout(requestTimeoutMs),
    });
    const responseBody = Buffer.from(await upstream.arrayBuffer());
    const responseHeaders = {
      "cache-control": "no-store",
      "x-content-type-options": "nosniff",
    };
    const contentType = upstream.headers.get("content-type");
    const retryAfter = upstream.headers.get("retry-after");
    const requestId = upstream.headers.get("x-request-id");
    if (contentType) responseHeaders["content-type"] = contentType;
    if (retryAfter) responseHeaders["retry-after"] = retryAfter;
    if (requestId) responseHeaders["x-request-id"] = requestId;
    res.writeHead(upstream.status, responseHeaders);
    res.end(responseBody);
  } catch (error) {
    json(res, 502, {
      error: error.name === "TimeoutError"
        ? "Beads API isteği zaman aşımına uğradı."
        : "Kevi, Beads API'sine ulaşamadı.",
    });
  }
}

async function serveStatic(req, res, requestUrl) {
  if (!["GET", "HEAD"].includes(req.method)) {
    json(res, 405, { error: "Bu HTTP yöntemi kullanılamaz." });
    return;
  }
  if (!validOrigin(req)) {
    json(res, 403, { error: "Kevi yalnızca yerel ve aynı kaynaklı isteklere izin verir." });
    return;
  }

  let pathname;
  try {
    pathname = decodeURIComponent(requestUrl.pathname);
  } catch {
    json(res, 400, { error: "URL yolu geçersiz." });
    return;
  }
  if (pathname.includes("\\") || pathname.split("/").includes("..")) {
    json(res, 400, { error: "URL yolu geçersiz." });
    return;
  }

  const requested = pathname === "/" ? "index.html" : pathname.slice(1);
  const file = resolve(publicRoot, requested);
  if (!file.startsWith(`${publicRoot}${sep}`)) {
    json(res, 400, { error: "URL yolu geçersiz." });
    return;
  }

  try {
    const info = await stat(file);
    if (!info.isFile()) throw new Error("not a file");
    const data = await readFile(file);
    res.writeHead(200, {
      "content-type": contentTypes.get(extname(file)) || "application/octet-stream",
      "cache-control": "no-cache",
      "x-content-type-options": "nosniff",
      "content-security-policy": "default-src 'self'; style-src 'self' https://fonts.googleapis.com; style-src-attr 'unsafe-inline'; font-src 'self' https://fonts.gstatic.com; script-src 'self'; connect-src 'self'; img-src 'self' data:; base-uri 'none'; frame-ancestors 'none'",
      "referrer-policy": "no-referrer",
    });
    res.end(req.method === "HEAD" ? undefined : data);
  } catch {
    json(res, 404, { error: "Dosya bulunamadı." });
  }
}

const server = createServer(async (req, res) => {
  const requestUrl = new URL(req.url || "/", `http://${req.headers.host || `${host}:${port}`}`);
  if (requestUrl.pathname === "/api/status") {
    if (req.method !== "GET") {
      json(res, 405, { error: "Bu HTTP yöntemi kullanılamaz." });
      return;
    }
    if (!validOrigin(req)) {
      json(res, 403, { error: "Kevi yalnızca yerel ve aynı kaynaklı isteklere izin verir." });
      return;
    }
    if (!beadsBase) {
      json(res, 200, { connected: false, error: "Beads API yapılandırılmamış." });
      return;
    }
    try {
      const headers = { accept: "application/json" };
      if (apiToken) headers.authorization = `Bearer ${apiToken}`;
      const response = await fetch(new URL("/v0/beads/context", beadsBase), {
        headers,
        redirect: "manual",
        signal: AbortSignal.timeout(requestTimeoutMs),
      });
      const context = await response.json().catch(() => ({}));
      if (!response.ok) {
        json(res, 200, {
          connected: false,
          error: context.detail || context.error || `Beads API yanıtı: ${response.status}.`,
        });
        return;
      }
      json(res, 200, { connected: true, context });
    } catch (error) {
      json(res, 200, {
        connected: false,
        error: error.name === "TimeoutError"
          ? "Beads API isteği zaman aşımına uğradı."
          : "Kevi, Beads API'sine ulaşamadı.",
      });
    }
    return;
  }
  if (requestUrl.pathname.startsWith("/api/")) {
    await proxyApi(req, res, requestUrl);
    return;
  }
  await serveStatic(req, res, requestUrl);
});

server.listen(port, host, () => {
  boundPort = server.address().port;
  console.log(`Kevi listening on http://${host}:${boundPort}`);
  if (beadsBase) console.log(`Beads API configured at ${beadsBase.origin}`);
  else console.log("Set KEVI_BEADS_URL to connect a Beads workspace.");
});

for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => server.close(() => process.exit(0)));
}
