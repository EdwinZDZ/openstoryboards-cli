import { CLI_VERSION, DEFAULT_ORIGIN, EXIT_CODES } from "./constants.mjs";
import { readCredentials } from "./credentials.mjs";

export class OsbApiError extends Error {
  constructor(message, { code = "REQUEST_FAILED", kind = "internal", statusCode = 500, retryable = false, exitCode = EXIT_CODES.GENERAL_ERROR } = {}) {
    super(message);
    this.name = "OsbApiError";
    this.code = code;
    this.kind = kind;
    this.statusCode = statusCode;
    this.retryable = retryable;
    this.exitCode = exitCode;
  }
}

function exitCodeFromKind(kind, statusCode) {
  if (kind === "auth" || statusCode === 401) return EXIT_CODES.AUTH_REQUIRED;
  if (kind === "credits" || statusCode === 402) return EXIT_CODES.INSUFFICIENT_CREDITS;
  if (kind === "conflict" || statusCode === 409) return EXIT_CODES.VERSION_CONFLICT;
  if (kind === "usage" || statusCode === 400) return EXIT_CODES.USAGE_ERROR;
  return EXIT_CODES.GENERAL_ERROR;
}

export class OsbApiClient {
  constructor({ origin = null, token = null, configDir = undefined, fetchImpl = fetch } = {}) {
    this.originOverride = origin;
    this.tokenOverride = token;
    this.configDir = configDir;
    this.fetchImpl = fetchImpl;
  }

  async resolveAuth() {
    const creds = await readCredentials(this.configDir);
    const origin = (this.originOverride || creds?.origin || DEFAULT_ORIGIN).replace(/\/+$/, "");
    const token = this.tokenOverride || process.env.OSB_ACCESS_TOKEN || creds?.accessToken || null;
    return { origin, token, creds };
  }

  async request(apiPath, { method = "GET", body = undefined, requireAuth = true, headers = {}, binary = false } = {}) {
    const { origin, token } = await this.resolveAuth();
    if (requireAuth && !token) {
      throw new OsbApiError("尚未登录 OpenStoryboards，请先执行 osb login。", {
        code: "CLI_AUTH_REQUIRED",
        kind: "auth",
        statusCode: 401,
        exitCode: EXIT_CODES.AUTH_REQUIRED
      });
    }
    const url = apiPath.startsWith("http") ? apiPath : `${origin}${apiPath.startsWith("/") ? apiPath : `/${apiPath}`}`;
    const reqHeaders = {
      "User-Agent": `openstoryboards-cli/${CLI_VERSION}`,
      Accept: binary ? "*/*" : "application/json",
      ...headers
    };
    if (token) reqHeaders.Authorization = `Bearer ${token}`;
    let payloadBody;
    if (body !== undefined) {
      reqHeaders["Content-Type"] = "application/json";
      payloadBody = JSON.stringify(body);
    }
    let res;
    try {
      res = await this.fetchImpl(url, { method, headers: reqHeaders, body: payloadBody });
    } catch (err) {
      throw new OsbApiError(`无法连接 OpenStoryboards 服务（${err?.message || "network error"}）。`, {
        code: "NETWORK_ERROR",
        kind: "network",
        statusCode: 503,
        retryable: true,
        exitCode: EXIT_CODES.GENERAL_ERROR
      });
    }

    if (binary) {
      if (!res.ok) {
        const text = await res.text().catch(() => "");
        let parsed = null;
        try {
          parsed = JSON.parse(text);
        } catch {
          parsed = null;
        }
        const err = parsed?.error || {};
        throw new OsbApiError(err.message || `下载失败（HTTP ${res.status}）。`, {
          code: err.code || "DOWNLOAD_FAILED",
          kind: err.kind || "internal",
          statusCode: res.status,
          retryable: Boolean(err.retryable),
          exitCode: exitCodeFromKind(err.kind, res.status)
        });
      }
      const bytes = new Uint8Array(await res.arrayBuffer());
      return {
        bytes,
        contentType: res.headers.get("content-type") || "application/octet-stream",
        fileName: decodeURIComponent(res.headers.get("x-osb-file-name") || "")
      };
    }

    const parsed = await res.json().catch(() => null);
    if (!res.ok || parsed?.ok === false) {
      const err = parsed?.error || {};
      throw new OsbApiError(err.message || `请求失败（HTTP ${res.status}）。`, {
        code: err.code || "REQUEST_FAILED",
        kind: err.kind || "internal",
        statusCode: res.status,
        retryable: Boolean(err.retryable),
        exitCode: exitCodeFromKind(err.kind, res.status)
      });
    }
    return parsed?.data ?? parsed;
  }
}
