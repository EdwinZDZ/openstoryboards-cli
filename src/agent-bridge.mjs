/* 双向创作助手桥接适配器（OSB 浏览器创作助手 <-> 用户本机 Agent GUI/CLI）：
 * - Tier 1 直连 CLI/RPC 适配器：Codex (`codex exec --json` / resume)、Claude Code (`claude -p --output-format stream-json --resume`)、Pi (`pi --mode json`)
 * - Tier 2 通用实时收件箱中继：兼容 Antigravity / WorkBuddy / Trae / 豆包工作及任意外部 GUI 会话；
 *   当用户外部 Agent 通过 `osb chat watch --ndjson` 或 MCP `osb_bridge_next_message` 接入时，OSB 创作助手发出的每条消息即时投递并流式回传回复。 */
import crypto from "node:crypto";
import { EventEmitter } from "node:events";
import { spawn, spawnSync } from "node:child_process";

function commandExists(cmd) {
  try {
    const checker = process.platform === "win32" ? "where" : "which";
    const res = spawnSync(checker, [cmd], { stdio: "ignore", timeout: 3000 });
    return res.status === 0;
  } catch {
    return false;
  }
}

export class AgentBridge extends EventEmitter {
  constructor({ workspace, hostWatcher, mode = "auto", spawnImpl = spawn } = {}) {
    super();
    this.workspace = workspace;
    this.hostWatcher = hostWatcher;
    this.mode = mode;
    this.spawnImpl = spawnImpl;
    this.inboxQueue = [];
    this.inboxWaiters = [];
    this.activeTurns = new Map();
    this.externalSessionId = null;
    this.connectedRelayClients = 0;
  }

  detectTransport(hostAgent) {
    if (this.connectedRelayClients > 0) return { kind: "relay", label: "Active Agent Session Relay" };
    if (this.mode === "relay") return { kind: "relay", label: "Inbox Relay" };
    if (hostAgent === "codex" && commandExists("codex")) return { kind: "codex-cli", command: "codex" };
    if (hostAgent === "claude-code" && commandExists("claude")) return { kind: "claude-cli", command: "claude" };
    if (hostAgent === "pi" && commandExists("pi")) return { kind: "pi-cli", command: "pi" };
    if (hostAgent === "antigravity" && commandExists("agy")) return { kind: "antigravity-cli", command: "agy" };
    return { kind: "relay", label: "Universal Agent Inbox Relay" };
  }

  async sendFromCanvasAssistant({ text, canvasRefs = [], selection = null, requestKind = "chat", nodeId = null, imageTask = null }) {
    const host = this.hostWatcher?.current || { hostAgent: "other", hostDisplayName: "Agent", model: "Host Model" };
    const turnId = `turn_${crypto.randomBytes(6).toString("hex")}`;
    const userMessage = {
      id: `msg_${crypto.randomBytes(6).toString("hex")}`,
      turnId,
      role: "user",
      text: String(text || "").trim(),
      requestKind,
      nodeId,
      canvasRefs,
      selection,
      imageTask,
      hostAgent: host.hostAgent,
      hostModel: host.model,
      createdAt: new Date().toISOString()
    };

    const session = await this.workspace.readSession();
    const messages = [...(session.messages || []), userMessage].slice(-200);
    await this.workspace.writeSession({
      ...session,
      hostAgent: host.hostAgent,
      hostModel: host.model,
      messages
    });

    this.emit("event", { type: "chat.user_message", turnId, message: userMessage });

    const transport = this.detectTransport(host.hostAgent);
    if (transport.kind === "codex-cli" || transport.kind === "claude-cli" || transport.kind === "pi-cli") {
      this.#dispatchNativeCli(transport, userMessage, host).catch((err) => {
        this.emit("event", {
          type: "chat.error",
          turnId,
          error: String(err?.message || err)
        });
      });
      return { turnId, transport: transport.kind, status: "running", userMessage };
    }

    // Tier 2: 投递至通用本机实时收件箱，立即唤醒正在监听的外部 Agent GUI/CLI
    const envelope = {
      turnId,
      requestKind,
      nodeId,
      text: userMessage.text,
      canvasRefs,
      selection,
      imageTask,
      workspaceDir: this.workspace.rootDir,
      hostAgent: host.hostAgent,
      hostModel: host.model,
      createdAt: userMessage.createdAt
    };
    this.activeTurns.set(turnId, { status: "queued", text: "", startedAt: Date.now() });
    if (this.inboxWaiters.length > 0) {
      const waiter = this.inboxWaiters.shift();
      waiter(envelope);
    } else {
      this.inboxQueue.push(envelope);
    }
    this.emit("event", {
      type: "chat.queued_for_host",
      turnId,
      hostAgent: host.hostAgent,
      hostModel: host.model,
      relayConnected: this.connectedRelayClients > 0
    });
    return { turnId, transport: "relay", status: "queued", userMessage };
  }

  async waitNextInboxMessage(timeoutMs = 30_000) {
    this.connectedRelayClients += 1;
    if (this.inboxQueue.length > 0) {
      this.connectedRelayClients = Math.max(0, this.connectedRelayClients - 1);
      return this.inboxQueue.shift();
    }
    return await new Promise((resolve) => {
      const onMsg = (msg) => {
        clearTimeout(timer);
        this.connectedRelayClients = Math.max(0, this.connectedRelayClients - 1);
        resolve(msg);
      };
      const timer = setTimeout(() => {
        this.inboxWaiters = this.inboxWaiters.filter((w) => w !== onMsg);
        this.connectedRelayClients = Math.max(0, this.connectedRelayClients - 1);
        resolve(null);
      }, timeoutMs);
      this.inboxWaiters.push(onMsg);
    });
  }

  async pushHostReply({ turnId, delta = "", finalText = null, done = false, canvasActions = [], hostModel = null }) {
    if (hostModel && this.hostWatcher) {
      await this.hostWatcher.setOverride({ model: hostModel });
    }
    const turn = this.activeTurns.get(turnId) || { status: "running", text: "" };
    if (delta) {
      turn.text += delta;
      this.activeTurns.set(turnId, turn);
      this.emit("event", { type: "chat.delta", turnId, delta });
    }
    if (Array.isArray(canvasActions) && canvasActions.length > 0) {
      const applied = await this.workspace.applyCanvasActions(canvasActions);
      this.emit("event", {
        type: "canvas.actions",
        turnId,
        actions: canvasActions,
        canvas: applied.canvas
      });
    }
    if (done) {
      const content = finalText != null ? String(finalText) : turn.text;
      const host = this.hostWatcher?.current || { hostAgent: "other", model: hostModel || "Host Model" };
      const assistantMessage = {
        id: `msg_${crypto.randomBytes(6).toString("hex")}`,
        turnId,
        role: "assistant",
        text: content,
        hostAgent: host.hostAgent,
        hostModel: host.model,
        createdAt: new Date().toISOString()
      };
      const session = await this.workspace.readSession();
      await this.workspace.writeSession({
        ...session,
        hostAgent: host.hostAgent,
        hostModel: host.model,
        messages: [...(session.messages || []), assistantMessage].slice(-200)
      });
      this.activeTurns.delete(turnId);
      this.emit("event", { type: "chat.completed", turnId, message: assistantMessage });
      return assistantMessage;
    }
    return null;
  }

  async #dispatchNativeCli(transport, userMessage, host) {
    const promptLines = [];
    if (userMessage.canvasRefs?.length) {
      promptLines.push("[OpenStoryboards Canvas References]");
      for (const ref of userMessage.canvasRefs) {
        promptLines.push(`- ${ref.title || ref.id} (${ref.kind || "node"})`);
      }
      promptLines.push("");
    }
    if (userMessage.imageTask) {
      promptLines.push(
        `[OpenStoryboards Native Image Task: nodeId=${userMessage.nodeId || "new"}, use your built-in image tool (0 credits) unless an OpenStoryboards hosted model was requested, save result into ${this.workspace.assetsDir}, and register with osb assets register]`
      );
    }
    promptLines.push(userMessage.text);
    const fullPrompt = promptLines.join("\n");

    let args;
    if (transport.kind === "codex-cli") {
      args = this.externalSessionId
        ? ["exec", "resume", this.externalSessionId, "--json", fullPrompt]
        : ["exec", "--json", fullPrompt];
    } else if (transport.kind === "claude-cli") {
      args = ["-p", "--output-format", "stream-json", "--verbose"];
      if (this.externalSessionId) args.push("--resume", this.externalSessionId);
      args.push(fullPrompt);
    } else {
      args = ["--mode", "json", "-p", fullPrompt];
    }

    const child = this.spawnImpl(transport.command, args, {
      cwd: this.workspace.rootDir,
      stdio: ["ignore", "pipe", "pipe"],
      env: { ...process.env, OSB_WORKSPACE_DIR: this.workspace.rootDir }
    });

    this.activeTurns.set(userMessage.turnId, { status: "running", text: "", child });
    let buffer = "";
    let accumulated = "";

    child.stdout.setEncoding("utf8");
    child.stdout.on("data", (chunk) => {
      buffer += chunk;
      let idx = buffer.indexOf("\n");
      while (idx >= 0) {
        const line = buffer.slice(0, idx).trim();
        buffer = buffer.slice(idx + 1);
        idx = buffer.indexOf("\n");
        if (!line) continue;
        try {
          const evt = JSON.parse(line);
          if (evt.thread_id || evt.session_id) this.externalSessionId = String(evt.thread_id || evt.session_id);
          if (evt.model && this.hostWatcher) void this.hostWatcher.setOverride({ model: String(evt.model) });
          const textDelta =
            evt.delta?.text ||
            evt.item?.text ||
            (evt.type === "assistant" && typeof evt.message?.content?.[0]?.text === "string" ? evt.message.content[0].text : "") ||
            (typeof evt.result === "string" ? evt.result : "");
          if (textDelta) {
            accumulated += textDelta;
            this.emit("event", { type: "chat.delta", turnId: userMessage.turnId, delta: textDelta });
          }
        } catch {
          accumulated += `${line}\n`;
          this.emit("event", { type: "chat.delta", turnId: userMessage.turnId, delta: `${line}\n` });
        }
      }
    });

    await new Promise((resolve) => {
      child.on("close", () => resolve());
      child.on("error", () => resolve());
    });

    await this.pushHostReply({
      turnId: userMessage.turnId,
      finalText: accumulated.trim() || `${host.hostDisplayName} 已完成本轮处理。`,
      done: true
    });
  }

  cancelTurn(turnId) {
    const turn = this.activeTurns.get(turnId);
    if (turn?.child) {
      try {
        turn.child.kill("SIGTERM");
      } catch {
        // 忽略退出竞态
      }
    }
    this.activeTurns.delete(turnId);
    this.emit("event", { type: "chat.cancelled", turnId });
  }
}
