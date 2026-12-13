import crypto from "node:crypto";
import http from "node:http";
import os from "node:os";
import { spawn } from "node:child_process";
import { DEFAULT_ORIGIN, EXIT_CODES, detectHostFromEnvironment } from "./constants.mjs";
import { OsbApiClient, OsbApiError } from "./api-client.mjs";
import { clearCredentials, readCredentials, writeCredentials } from "./credentials.mjs";

export function openBrowserUrl(url) {
  const platform = process.platform;
  try {
    if (platform === "darwin") {
      spawn("open", [url], { stdio: "ignore", detached: true }).unref();
      return true;
    }
    if (platform === "win32") {
      spawn("cmd", ["/c", "start", "", url], { stdio: "ignore", detached: true }).unref();
      return true;
    }
    spawn("xdg-open", [url], { stdio: "ignore", detached: true }).unref();
    return true;
  } catch {
    return false;
  }
}

export function createPkcePair() {
  const verifier = crypto.randomBytes(36).toString("base64url");
  const challenge = crypto.createHash("sha256").update(verifier).digest("base64url");
  return { verifier, challenge };
}

function callbackSuccessHtml() {
  return `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"/><title>OpenStoryboards CLI 授权成功</title>
  <style>body{font-family:system-ui,-apple-system,sans-serif;background:#fffdf7;color:#1a1a18;display:grid;place-items:center;min-height:100vh;margin:0}
  .card{max-width:420px;padding:32px;border-radius:16px;border:1px solid #e7e4da;background:#fffefb;text-align:center}
  h1{font-size:20px;margin:0 0 8px}p{font-size:14px;color:#64625a;margin:0;line-height:1.6}</style></head>
  <body><div class="card"><h1>已完成 OpenStoryboards CLI 授权</h1><p>凭证已安全保存至本机，可关闭此标签页并返回终端或 Agent 继续创作。</p></div></body></html>`;
}

export async function loginViaLoopback({
  origin = DEFAULT_ORIGIN,
  hostAgent = detectHostFromEnvironment(),
  deviceLabel = os.hostname(),
  scopes = ["account:read", "projects:rw", "media:generate", "runs:rw"],
  openBrowser = true,
  timeoutMs = 180_000,
  configDir = undefined,
  onAuthorizeUrl = null,
  fetchImpl = fetch
} = {}) {
  const cleanOrigin = String(origin || DEFAULT_ORIGIN).replace(/\/+$/, "");
  const { verifier, challenge } = createPkcePair();
  const state = crypto.randomBytes(20).toString("base64url");

  let resolveCode;
  let rejectCode;
  const codePromise = new Promise((resolve, reject) => {
    resolveCode = resolve;
    rejectCode = reject;
  });

  const server = http.createServer((req, res) => {
    const reqUrl = new URL(req.url || "/", "http://127.0.0.1");
    if (reqUrl.pathname !== "/callback") {
      res.writeHead(404);
      res.end("Not Found");
      return;
    }
    const gotState = reqUrl.searchParams.get("state") || "";
    const gotCode = reqUrl.searchParams.get("code") || "";
    const gotError = reqUrl.searchParams.get("error") || "";
    if (gotError) {
      res.writeHead(400, { "Content-Type": "text/plain; charset=utf-8" });
      res.end("Authorization declined.");
      rejectCode(new OsbApiError("已取消浏览器授权。", { code: "AUTH_CANCELLED", kind: "auth", statusCode: 401, exitCode: EXIT_CODES.CANCELLED }));
      return;
    }
    if (gotState !== state || !gotCode) {
      res.writeHead(400, { "Content-Type": "text/plain; charset=utf-8" });
      res.end("Invalid state or missing code.");
      return;
    }
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
    res.end(callbackSuccessHtml());
    resolveCode(gotCode);
  });

  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });

  const address = server.address();
  const port = typeof address === "object" && address ? address.port : 0;
  const redirectUri = `http://127.0.0.1:${port}/callback`;
  const authorizeUrl = new URL(`${cleanOrigin}/cli/authorize`);
  authorizeUrl.searchParams.set("redirect_uri", redirectUri);
  authorizeUrl.searchParams.set("state", state);
  authorizeUrl.searchParams.set("code_challenge", challenge);
  authorizeUrl.searchParams.set("code_challenge_method", "S256");
  authorizeUrl.searchParams.set("host", hostAgent);
  authorizeUrl.searchParams.set("device", deviceLabel);
  authorizeUrl.searchParams.set("scopes", scopes.join(","));

  const urlText = authorizeUrl.toString();
  if (typeof onAuthorizeUrl === "function") onAuthorizeUrl(urlText);
  if (openBrowser) openBrowserUrl(urlText);

  const timer = setTimeout(() => {
    rejectCode(new OsbApiError("等待浏览器授权超时，请重新运行 osb login。", { code: "AUTH_TIMEOUT", kind: "auth", statusCode: 408, exitCode: EXIT_CODES.TIMEOUT }));
  }, timeoutMs);

  try {
    const code = await codePromise;
    const client = new OsbApiClient({ origin: cleanOrigin, configDir, fetchImpl });
    const exchanged = await client.request("/api/cli/auth/exchange", {
      method: "POST",
      requireAuth: false,
      body: { code, codeVerifier: verifier, redirectUri }
    });
    await writeCredentials({ origin: cleanOrigin, ...exchanged }, configDir);
    return {
      origin: cleanOrigin,
      tokenId: exchanged.tokenId,
      tokenPrefix: exchanged.tokenPrefix,
      expiresAt: exchanged.expiresAt,
      hostAgent: exchanged.hostAgent,
      deviceLabel: exchanged.deviceLabel,
      scopes: exchanged.scopes,
      account: exchanged.account,
      credentialStore: "file"
    };
  } finally {
    clearTimeout(timer);
    server.close();
  }
}

export async function logoutAndRevoke({ configDir = undefined, fetchImpl = fetch } = {}) {
  const creds = await readCredentials(configDir);
  let remoteRevoked = false;
  if (creds?.accessToken) {
    try {
      const client = new OsbApiClient({ origin: creds.origin, token: creds.accessToken, configDir, fetchImpl });
      const res = await client.request("/api/cli/auth/revoke", { method: "POST", body: { tokenId: creds.tokenId } });
      remoteRevoked = Boolean(res?.revoked);
    } catch {
      remoteRevoked = false;
    }
  }
  const localCleared = await clearCredentials(configDir);
  return { remoteRevoked, localCleared };
}
