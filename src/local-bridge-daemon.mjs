/* OpenStoryboards 本机守护桥（127.0.0.1 HTTP + WebSocket）：
 * - 浏览器端 https://openstoryboards.com 经配对令牌安全直连用户本机目录
 * - 实时广播：画布动作（驱动 60fps 像素机器人）、本机文件变更、宿主模型切换、创作助手双向流
 * - 严格仅监听 127.0.0.1，严格校验 Origin 白名单与配对会话令牌，杜绝跨站未授权读取本机文件 */
import crypto from "node:crypto";
import fs from "node:fs";
import fsp from "node:fs/promises";
import http from "node:http";
import path from "node:path";
import { CLI_VERSION, DEFAULT_BRIDGE_HOST, DEFAULT_BRIDGE_PORT, DEFAULT_ORIGIN } from "./constants.mjs";
import { LocalWorkspace, mimeTypeForPath } from "./local-workspace.mjs";
import { HostModelWatcher } from "./host-model-watcher.mjs";
import { resolveImageRouting } from "./media-router.mjs";
import { AgentBridge } from "./agent-bridge.mjs";
import { acceptWebSocketUpgrade } from "./ws-server.mjs";
import { OsbApiClient } from "./api-client.mjs";

const ALLOWED_BROWSER_ORIGINS = new Set([
  "https://openstoryboards.com",
  "https://www.openstoryboards.com",
  "http://localhost:8787",
  "http://localhost:8888",
  "http://localhost:8890",
  "http://localhost:5173",
  "http://127.0.0.1:8787",
  "http://127.0.0.1:8888",
  "http://127.0.0.1:5173"
]);

function isAllowedOrigin(origin) {
  if (!origin) return true;
  if (ALLOWED_BROWSER_ORIGINS.has(origin)) return true;
  try {
    const u = new URL(origin);
    if ((u.hostname === "127.0.0.1" || u.hostname === "localhost") && u.protocol === "http:") return true;
    if (u.hostname === "openstoryboards.com" || u.hostname.endsWith(".openstoryboards.com")) return u.protocol === "https:";
  } catch {
    return false;
  }
  return false;
}

function setCorsHeaders(req, res) {
  const origin = req.headers.origin || "";
  if (origin && isAllowedOrigin(origin)) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Vary", "Origin");
  }
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization, X-OSB-Bridge-Token");
  res.setHeader("Access-Control-Allow-Private-Network", "true");
  res.setHeader("Cache-Control", "no-store");
}

async function readBodyJson(req) {
  const chunks = [];
  let total = 0;
  for await (const chunk of req) {
    total += chunk.length;
    if (total > 20 * 1024 * 1024) throw Object.assign(new Error("请求体过大。"), { statusCode: 413 });
    chunks.push(chunk);
  }
  const text = Buffer.concat(chunks).toString("utf8").trim();
  if (!text) return {};
  return JSON.parse(text);
}

function sendJson(res, status, data) {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(data));
}

export class LocalBridgeDaemon {
  constructor({
    workspaceDir = process.cwd(),
    host = DEFAULT_BRIDGE_HOST,
    port = DEFAULT_BRIDGE_PORT,
    hostAgent = undefined,
    origin = DEFAULT_ORIGIN,
    configDir = undefined,
    bridgeMode = "auto"
  } = {}) {
    this.host = host;
    this.requestedPort = port;
    this.port = port;
    this.origin = String(origin || DEFAULT_ORIGIN).replace(/\/+$/, "");
    this.configDir = configDir;
    this.workspace = new LocalWorkspace(workspaceDir);
    this.hostWatcher = new HostModelWatcher({ hostAgent, configDir });
    this.agentBridge = new AgentBridge({ workspace: this.workspace, hostWatcher: this.hostWatcher, mode: bridgeMode });
    this.pairToken = crypto.randomBytes(24).toString("base64url");
    this.sessionToken = crypto.randomBytes(24).toString("base64url");
    this.clients = new Set();
    this.server = null;
    this.fsWatchers = [];
    this.heartbeatTimer = null;
  }

  broadcast(event) {
    const payload = { ...event, timestamp: new Date().toISOString() };
    for (const client of this.clients) {
      client.sendJson(payload);
    }
  }

  getBridgeOpenUrl(cloudProjectId = null) {
    const url = new URL(`${this.origin}/project`);
    if (cloudProjectId) url.searchParams.set("project", String(cloudProjectId));
    url.searchParams.set("view", "canvas");
    url.searchParams.set("bridge", `http://${this.host}:${this.port}`);
    url.searchParams.set("pair", this.pairToken);
    return url.toString();
  }

  #isAuthorized(req, urlObj) {
    const authHeader = String(req.headers.authorization || "");
    const bearer = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
    const tokenHeader = String(req.headers["x-osb-bridge-token"] || "").trim();
    const queryToken = urlObj.searchParams.get("token") || urlObj.searchParams.get("pair") || "";
    const supplied = bearer || tokenHeader || queryToken;
    return Boolean(supplied && (supplied === this.sessionToken || supplied === this.pairToken));
  }

  async start() {
    await this.workspace.ensureInitialized();
    const initialHost = await this.hostWatcher.start();

    this.hostWatcher.on("changed", (snapshot) => {
      this.broadcast({ type: "host.model_changed", host: snapshot });
    });

    this.agentBridge.on("event", (evt) => {
      this.broadcast(evt);
    });

    // 监听本机 scripts/ 与 assets/ 变动，确保外部 Agent 直接写文件也能即时刷新浏览器画布与编辑器
    for (const dir of [this.workspace.scriptsDir, this.workspace.assetsDir]) {
      try {
        const w = fs.watch(dir, { recursive: true }, (_eventType, filename) => {
          if (!filename || String(filename).startsWith(".")) return;
          this.broadcast({
            type: "workspace.fs_changed",
            relPath: path.relative(this.workspace.rootDir, path.join(dir, String(filename))).replace(/\\/g, "/")
          });
        });
        this.fsWatchers.push(w);
      } catch {
        // 某些 Linux 文件系统不支持 recursive watch，仍通过显式写接口广播
      }
    }

    this.server = http.createServer((req, res) => {
      void this.#handleHttp(req, res);
    });

    this.server.on("upgrade", (req, socket) => {
      const origin = req.headers.origin || "";
      if (origin && !isAllowedOrigin(origin)) {
        socket.write("HTTP/1.1 403 Forbidden\r\n\r\n");
        socket.destroy();
        return;
      }
      const reqUrl = new URL(req.url || "/", `http://${this.host}:${this.port}`);
      if (reqUrl.pathname !== "/ws" || !this.#isAuthorized(req, reqUrl)) {
        socket.write("HTTP/1.1 401 Unauthorized\r\n\r\n");
        socket.destroy();
        return;
      }
      const conn = acceptWebSocketUpgrade(req, socket);
      if (!conn) return;
      this.clients.add(conn);
      conn.on("close", () => this.clients.delete(conn));
      conn.on("message", (msg) => {
        void this.#handleWsMessage(conn, msg);
      });
      void this.#sendWelcome(conn);
    });

    await new Promise((resolve, reject) => {
      const listenOn = (port) => {
        const onError = (err) => {
          if (err?.code === "EADDRINUSE" && port !== 0 && port < this.requestedPort + 20) {
            listenOn(port + 1);
            return;
          }
          reject(err);
        };
        this.server.once("error", onError);
        this.server.listen(port, this.host, () => {
          this.server.removeListener("error", onError);
          const addr = this.server.address();
          this.port = typeof addr === "object" && addr ? addr.port : port;
          resolve();
        });
      };
      listenOn(this.requestedPort);
    });

    this.heartbeatTimer = setInterval(() => {
      for (const client of this.clients) client.ping();
    }, 20_000);
    this.heartbeatTimer.unref?.();

    const projectMeta = await this.workspace.readProjectMeta();
    return {
      host: this.host,
      port: this.port,
      bridgeUrl: `http://${this.host}:${this.port}`,
      wsUrl: `ws://${this.host}:${this.port}/ws`,
      openUrl: this.getBridgeOpenUrl(projectMeta?.cloudProjectId || null),
      pairToken: this.pairToken,
      workspaceDir: this.workspace.rootDir,
      hostSnapshot: initialHost
    };
  }

  async stop() {
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
    this.hostWatcher.stop();
    for (const w of this.fsWatchers) {
      try {
        w.close();
      } catch {
        // 忽略关闭异常
      }
    }
    this.fsWatchers = [];
    for (const client of this.clients) client.close(1001);
    this.clients.clear();
    if (this.server) {
      await new Promise((resolve) => this.server.close(() => resolve()));
      this.server = null;
    }
  }

  async #sendWelcome(conn) {
    const project = await this.workspace.readProjectMeta();
    const canvas = await this.workspace.readCanvas();
    const session = await this.workspace.readSession();
    conn.sendJson({
      type: "bridge.welcome",
      version: CLI_VERSION,
      workspaceDir: this.workspace.rootDir,
      project,
      canvas,
      host: this.hostWatcher.current,
      messages: session.messages || []
    });
  }

  async #handleWsMessage(conn, msg) {
    if (!msg || typeof msg !== "object") return;
    if (msg.type === "ping") {
      conn.sendJson({ type: "pong", timestamp: Date.now() });
      return;
    }
    if (msg.type === "canvas.selection") {
      const canvas = await this.workspace.readCanvas();
      canvas.selectedNodeIds = Array.isArray(msg.selectedNodeIds) ? msg.selectedNodeIds.map(String) : [];
      await this.workspace.writeCanvas(canvas);
      this.broadcast({ type: "canvas.selection_changed", selectedNodeIds: canvas.selectedNodeIds });
      return;
    }
    if (msg.type === "chat.send") {
      await this.agentBridge.sendFromCanvasAssistant({
        text: msg.text,
        canvasRefs: msg.canvasRefs || [],
        selection: msg.selection || null,
        requestKind: msg.requestKind || "chat",
        nodeId: msg.nodeId || null,
        imageTask: msg.imageTask || null
      });
    }
  }

  async #handleHttp(req, res) {
    try {
      setCorsHeaders(req, res);
      if (req.method === "OPTIONS") {
        res.writeHead(204);
        res.end();
        return;
      }
      const origin = req.headers.origin || "";
      if (origin && !isAllowedOrigin(origin)) {
        sendJson(res, 403, { ok: false, error: { code: "ORIGIN_FORBIDDEN", message: "来源不被允许。" } });
        return;
      }

      const urlObj = new URL(req.url || "/", `http://${this.host}:${this.port}`);
      const pathname = urlObj.pathname;

      // 公开轻量健康探测（不含任何本机路径或私密文件内容，供 /cli Landing 页展示本机在线徽章）
      if (pathname === "/health" && req.method === "GET") {
        const host = this.hostWatcher.current;
        const project = await this.workspace.readProjectMeta();
        sendJson(res, 200, {
          ok: true,
          service: "openstoryboards-local-bridge",
          version: CLI_VERSION,
          hostAgent: host?.hostAgent || "other",
          hostDisplayName: host?.hostDisplayName || "Agent",
          model: host?.model || null,
          hasNativeImageModel: Boolean(host?.hasNativeImageModel),
          nativeImageModelLabel: host?.nativeImageModelLabel || null,
          projectTitle: project?.title || null,
          cloudProjectId: project?.cloudProjectId || null
        });
        return;
      }

      // 一次性配对令牌兑换会话令牌
      if (pathname === "/pair" && req.method === "POST") {
        const body = await readBodyJson(req);
        if (String(body.pair || body.pairToken || "") !== this.pairToken) {
          sendJson(res, 401, { ok: false, error: { code: "PAIR_INVALID", message: "本机桥配对码无效。" } });
          return;
        }
        sendJson(res, 200, {
          ok: true,
          data: {
            sessionToken: this.sessionToken,
            wsUrl: `ws://${this.host}:${this.port}/ws?token=${encodeURIComponent(this.sessionToken)}`,
            host: this.hostWatcher.current,
            workspaceDir: this.workspace.rootDir
          }
        });
        return;
      }

      if (!this.#isAuthorized(req, urlObj)) {
        sendJson(res, 401, { ok: false, error: { code: "BRIDGE_UNAUTHORIZED", message: "缺少有效的本机桥令牌。" } });
        return;
      }

      if (pathname === "/local/state" && req.method === "GET") {
        const [project, files, canvas, session] = await Promise.all([
          this.workspace.readProjectMeta(),
          this.workspace.listFiles(),
          this.workspace.readCanvas(),
          this.workspace.readSession()
        ]);
        const host = this.hostWatcher.current;
        const defaultImageRoute = resolveImageRouting({ hostSnapshot: host });
        sendJson(res, 200, {
          ok: true,
          data: {
            workspaceDir: this.workspace.rootDir,
            project,
            files,
            canvas,
            host,
            defaultImageRoute,
            messages: session.messages || []
          }
        });
        return;
      }

      if (pathname === "/local/host/model" && req.method === "POST") {
        const body = await readBodyJson(req);
        const updated = await this.hostWatcher.setOverride({
          hostAgent: body.hostAgent || null,
          model: body.model ?? null,
          nativeImageModel: body.nativeImageModel ?? null
        });
        sendJson(res, 200, { ok: true, data: { host: updated } });
        return;
      }

      if (pathname === "/local/files" && req.method === "GET") {
        const files = await this.workspace.listFiles();
        sendJson(res, 200, { ok: true, data: { files } });
        return;
      }

      if (pathname.startsWith("/local/files/") && req.method === "GET") {
        const fileId = decodeURIComponent(pathname.slice("/local/files/".length));
        const doc = await this.workspace.readTextDocument(fileId);
        if (!doc) {
          sendJson(res, 404, { ok: false, error: { code: "FILE_NOT_FOUND", message: "未找到本机文件。" } });
          return;
        }
        sendJson(res, 200, { ok: true, data: doc });
        return;
      }

      if (pathname === "/local/files" && req.method === "PUT") {
        const body = await readBodyJson(req);
        const saved = await this.workspace.writeTextDocument({
          fileId: body.fileId || null,
          name: body.name,
          relPath: body.relPath || null,
          content: body.content,
          category: body.category || "script",
          episodeNumbers: body.episodeNumbers || [],
          expectedVersion: body.expectedVersion ?? null,
          actor: body.actor || "browser"
        });
        this.broadcast({ type: "file.updated", file: saved });
        sendJson(res, 200, { ok: true, data: { file: saved } });
        return;
      }

      if (pathname === "/local/assets/register" && req.method === "POST") {
        const body = await readBodyJson(req);
        const bytes = typeof body.base64 === "string" ? Buffer.from(body.base64, "base64") : null;
        const result = await this.workspace.registerLocalAsset({
          sourcePath: body.sourcePath || null,
          bytes,
          fileName: body.fileName || null,
          category: body.category || "shots",
          entityName: body.entityName || null,
          prompt: body.prompt || "",
          modelLabel: body.modelLabel || "",
          billingSource: body.billingSource || "host_native",
          creditsCharged: Number(body.creditsCharged || 0),
          mountToCanvas: body.mountToCanvas !== false,
          nodeId: body.nodeId || null,
          position: body.position || null
        });
        this.broadcast({ type: "asset.created", file: result.file, node: result.node });
        sendJson(res, 200, { ok: true, data: result });
        return;
      }

      if (pathname.startsWith("/local/media/") && req.method === "GET") {
        const rel = decodeURIComponent(pathname.slice("/local/media/".length));
        const { absPath } = this.workspace.assertSafeRelativePath(rel);
        try {
          const bytes = await fsp.readFile(absPath);
          res.writeHead(200, { "Content-Type": mimeTypeForPath(absPath), "Content-Length": String(bytes.length) });
          res.end(bytes);
        } catch {
          sendJson(res, 404, { ok: false, error: { code: "MEDIA_NOT_FOUND", message: "未找到本机媒体文件。" } });
        }
        return;
      }

      if (pathname === "/local/canvas" && req.method === "GET") {
        const canvas = await this.workspace.readCanvas();
        sendJson(res, 200, { ok: true, data: { canvas } });
        return;
      }

      if (pathname === "/local/canvas/actions" && req.method === "POST") {
        const body = await readBodyJson(req);
        const result = await this.workspace.applyCanvasActions(body.actions || []);
        this.broadcast({
          type: "canvas.actions",
          batchId: body.batchId || `batch_${crypto.randomBytes(4).toString("hex")}`,
          summary: String(body.summary || ""),
          actor: String(body.actor || "agent"),
          host: this.hostWatcher.current,
          actions: body.actions || [],
          canvas: result.canvas
        });
        sendJson(res, 200, { ok: true, data: result });
        return;
      }

      if (pathname === "/local/media/route" && req.method === "POST") {
        const body = await readBodyJson(req);
        const decision = resolveImageRouting({
          hostSnapshot: this.hostWatcher.current,
          requestedModel: body.model || null,
          forceProvider: body.provider || null,
          userExplicitlyRequestedOsb: Boolean(body.explicitOsb)
        });
        sendJson(res, 200, { ok: true, data: { decision, host: this.hostWatcher.current } });
        return;
      }

      if (pathname === "/local/media/generate" && req.method === "POST") {
        const body = await readBodyJson(req);
        const decision = resolveImageRouting({
          hostSnapshot: this.hostWatcher.current,
          requestedModel: body.model || null,
          forceProvider: body.provider || null,
          userExplicitlyRequestedOsb: Boolean(body.explicitOsb)
        });
        if (!decision.consumesOsbCredits) {
          // 优先由宿主 Agent 使用自带图片模型/自定义 API 执行（0 OSB 积分），落盘本机并回写画布
          const dispatched = await this.agentBridge.sendFromCanvasAssistant({
            text: `请使用 ${decision.modelLabel}（0 OSB 积分）生成图片并保存至本机项目目录后挂载到画布节点 ${body.nodeId || "new"}：\n${body.prompt || ""}`,
            requestKind: "host_native_image",
            nodeId: body.nodeId || null,
            imageTask: {
              prompt: body.prompt || "",
              aspectRatio: body.aspectRatio || "16:9",
              resolution: body.resolution || "1k",
              category: body.category || "shots",
              entityName: body.entityName || null,
              decision
            }
          });
          sendJson(res, 202, { ok: true, data: { decision, dispatched } });
          return;
        }
        // 用户手选/点名 OSB 托管模型，或宿主无内置生图（如 Claude Code）→ 调用 OSB 云端生成并自动下载落盘本机
        const projectMeta = await this.workspace.readProjectMeta();
        if (!projectMeta?.cloudProjectId) {
          sendJson(res, 400, {
            ok: false,
            error: {
              code: "CLOUD_PROJECT_UNBOUND",
              message: "当前本地项目尚未绑定云端项目，请先运行 osb project link 或通过宿主自带生图（0 积分）。"
            }
          });
          return;
        }
        const api = new OsbApiClient({ origin: this.origin, configDir: this.configDir });
        const generated = await api.request("/api/cli/media/image", {
          method: "POST",
          body: {
            projectId: projectMeta.cloudProjectId,
            model: decision.modelId,
            prompt: body.prompt || "",
            aspectRatio: body.aspectRatio || "16:9",
            resolution: body.resolution || "1k",
            count: Number(body.count || 1)
          }
        });
        let localReg = null;
        if (generated?.downloadPath) {
          const downloaded = await api.request(generated.downloadPath, { binary: true });
          localReg = await this.workspace.registerLocalAsset({
            bytes: downloaded.bytes,
            fileName: generated.file?.name || downloaded.fileName || `osb-${Date.now()}.png`,
            category: body.category || "shots",
            entityName: body.entityName || null,
            prompt: body.prompt || "",
            modelLabel: decision.modelLabel,
            billingSource: "osb_credits",
            creditsCharged: Number(generated.creditsCharged || 0),
            nodeId: body.nodeId || null
          });
          this.broadcast({ type: "asset.created", file: localReg.file, node: localReg.node });
        }
        sendJson(res, 200, { ok: true, data: { decision, generated, local: localReg } });
        return;
      }

      if (pathname === "/local/chat/send" && req.method === "POST") {
        const body = await readBodyJson(req);
        const dispatched = await this.agentBridge.sendFromCanvasAssistant({
          text: body.text,
          canvasRefs: body.canvasRefs || [],
          selection: body.selection || null,
          requestKind: body.requestKind || "chat",
          nodeId: body.nodeId || null
        });
        sendJson(res, 200, { ok: true, data: dispatched });
        return;
      }

      if (pathname === "/local/chat/inbox/next" && req.method === "GET") {
        const timeoutMs = Math.min(60_000, Math.max(500, Number(urlObj.searchParams.get("timeoutMs") || 25_000)));
        const message = await this.agentBridge.waitNextInboxMessage(timeoutMs);
        sendJson(res, 200, { ok: true, data: { message } });
        return;
      }

      if (pathname === "/local/chat/reply" && req.method === "POST") {
        const body = await readBodyJson(req);
        const assistantMessage = await this.agentBridge.pushHostReply({
          turnId: body.turnId,
          delta: body.delta || "",
          finalText: body.finalText ?? null,
          done: body.done !== false,
          canvasActions: body.canvasActions || [],
          hostModel: body.hostModel || null
        });
        sendJson(res, 200, { ok: true, data: { message: assistantMessage } });
        return;
      }

      sendJson(res, 404, { ok: false, error: { code: "NOT_FOUND", message: "未找到本机桥接口。" } });
    } catch (error) {
      sendJson(res, Number(error?.statusCode || 500), {
        ok: false,
        error: { code: error?.code || "BRIDGE_ERROR", message: String(error?.message || "本机桥处理失败。") }
      });
    }
  }
}
