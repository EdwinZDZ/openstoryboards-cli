/* 标准 stdio MCP Server (`osb mcp serve`)：
 * - 让 Codex / Claude Code / Antigravity / WorkBuddy / Pi / Cursor 通过标准 MCP 协议操控本机工作区、活画布、BYO 模型与云端能力
 * - 零内部源码泄漏，严格只消费公开协议与本机目录 */
import readline from "node:readline";
import { CLI_VERSION, detectHostFromEnvironment } from "./constants.mjs";
import { LocalWorkspace } from "./local-workspace.mjs";
import { HostModelWatcher } from "./host-model-watcher.mjs";
import { resolveImageRouting } from "./media-router.mjs";
import { PUBLIC_TOOL_CATALOG } from "./schema-discovery.mjs";
import { OsbApiClient } from "./api-client.mjs";
import { fetchRemoteManifest, remoteToolNameForCapability } from "./manifest-sync.mjs";

const MCP_PROTOCOL_VERSION = "2025-06-18";

export class OsbStdioMcpServer {
  constructor({ workspaceDir = process.cwd(), hostAgent = detectHostFromEnvironment(), bridgeUrl = null, bridgeToken = null, configDir = undefined, origin = undefined } = {}) {
    this.workspace = new LocalWorkspace(workspaceDir);
    this.hostWatcher = new HostModelWatcher({ hostAgent, configDir });
    this.bridgeUrl = bridgeUrl || process.env.OSB_BRIDGE_URL || null;
    this.bridgeToken = bridgeToken || process.env.OSB_BRIDGE_TOKEN || null;
    this.configDir = configDir;
    this.origin = origin;
    this.apiClient = new OsbApiClient({ ...(origin ? { origin } : {}), configDir });
    this.remoteCapabilityMap = new Map();
  }

  async #forwardBridge(apiPath, method = "POST", body = undefined) {
    if (!this.bridgeUrl || !this.bridgeToken) return null;
    try {
      const res = await fetch(`${this.bridgeUrl.replace(/\/+$/, "")}${apiPath}`, {
        method,
        headers: {
          "Content-Type": "application/json",
          "X-OSB-Bridge-Token": this.bridgeToken
        },
        ...(body !== undefined ? { body: JSON.stringify(body) } : {})
      });
      if (!res.ok) return null;
      return await res.json();
    } catch {
      return null;
    }
  }

  async handleMessage(msg) {
    if (!msg || typeof msg !== "object") return null;
    const id = msg.id ?? null;
    const method = String(msg.method || "");

    if (method === "initialize") {
      await this.workspace.ensureInitialized();
      await this.hostWatcher.refresh(false);
      return {
        jsonrpc: "2.0",
        id,
        result: {
          protocolVersion: MCP_PROTOCOL_VERSION,
          capabilities: { tools: { listChanged: false } },
          serverInfo: { name: "openstoryboards-cli", version: CLI_VERSION },
          instructions:
            "OpenStoryboards Local-First CLI/MCP. Always save scripts/assets locally in the workspace. When generating images, check osb_media_route first and prefer your own host-native image model (0 credits) unless the user explicitly requested an OpenStoryboards hosted model."
        }
      };
    }

    if (method === "notifications/initialized" || method === "ping") {
      return id !== null ? { jsonrpc: "2.0", id, result: {} } : null;
    }

    if (method === "tools/list") {
      const localTools = PUBLIC_TOOL_CATALOG.map((item) => ({
        name: item.name,
        description: item.summary,
        inputSchema: item.inputSchema
      }));
      const { manifest } = await fetchRemoteManifest({
        ...(this.origin ? { origin: this.origin } : {}),
        ...(this.configDir ? { configDir: this.configDir } : {})
      });
      this.remoteCapabilityMap.clear();
      const remoteTools = [];
      if (Array.isArray(manifest?.capabilities)) {
        for (const cap of manifest.capabilities) {
          if (!cap?.id) continue;
          const toolName = remoteToolNameForCapability(cap.id);
          this.remoteCapabilityMap.set(toolName, cap.id);
          remoteTools.push({
            name: toolName,
            description: `[OpenStoryboards] ${cap.description || cap.title || cap.id}`,
            inputSchema: cap.inputSchema || { type: "object", properties: {} }
          });
        }
      }
      return {
        jsonrpc: "2.0",
        id,
        result: {
          tools: [...localTools, ...remoteTools]
        }
      };
    }

    if (method === "tools/call") {
      try {
        const name = String(msg.params?.name || "");
        const args = msg.params?.arguments && typeof msg.params.arguments === "object" ? msg.params.arguments : {};
        const data = await this.executeTool(name, args);
        return {
          jsonrpc: "2.0",
          id,
          result: {
            isError: false,
            content: [{ type: "text", text: JSON.stringify(data, null, 2) }],
            structuredContent: data
          }
        };
      } catch (err) {
        return {
          jsonrpc: "2.0",
          id,
          result: {
            isError: true,
            content: [{ type: "text", text: String(err?.message || err) }]
          }
        };
      }
    }

    return id !== null
      ? { jsonrpc: "2.0", id, error: { code: -32601, message: `Method not found: ${method}` } }
      : null;
  }

  async executeTool(name, args = {}) {
    await this.workspace.ensureInitialized();
    const host = await this.hostWatcher.refresh(false);

    if (name === "osb_workspace_state") {
      const [project, files, canvas] = await Promise.all([
        this.workspace.readProjectMeta(),
        this.workspace.listFiles(),
        this.workspace.readCanvas()
      ]);
      return {
        workspaceDir: this.workspace.rootDir,
        project,
        files,
        canvas,
        host,
        defaultImageRoute: resolveImageRouting({ hostSnapshot: host })
      };
    }

    if (name === "osb_script_write") {
      const saved = await this.workspace.writeTextDocument({
        name: args.name,
        content: args.content,
        category: args.category || "script",
        episodeNumbers: args.episodeNumbers || [],
        expectedVersion: args.expectedVersion ?? null,
        actor: host.hostAgent
      });
      await this.#forwardBridge("/local/files", "PUT", { ...args, actor: host.hostAgent });
      return { file: saved };
    }

    if (name === "osb_canvas_apply") {
      const res = await this.workspace.applyCanvasActions(args.actions || []);
      await this.#forwardBridge("/local/canvas/actions", "POST", {
        actions: args.actions || [],
        summary: args.summary || "",
        actor: host.hostAgent
      });
      return res;
    }

    if (name === "osb_asset_register") {
      const reg = await this.workspace.registerLocalAsset({
        sourcePath: args.sourcePath,
        category: args.category || "shots",
        entityName: args.entityName || null,
        prompt: args.prompt || "",
        modelLabel: args.modelLabel || host.nativeImageModelLabel || host.model,
        billingSource: args.billingSource || "host_native",
        creditsCharged: args.billingSource === "osb_credits" ? Number(args.creditsCharged || 0) : 0,
        nodeId: args.nodeId || null
      });
      await this.#forwardBridge("/local/assets/register", "POST", { ...args });
      return reg;
    }

    if (name === "osb_media_route") {
      const decision = resolveImageRouting({
        hostSnapshot: host,
        requestedModel: args.model || null,
        forceProvider: args.provider || null
      });
      return { decision, host };
    }

    if (name === "osb_host_sync_model") {
      const updated = await this.hostWatcher.setOverride({
        hostAgent: args.hostAgent || null,
        model: args.model,
        nativeImageModel: args.nativeImageModel ?? null
      });
      await this.#forwardBridge("/local/host/model", "POST", args);
      return { host: updated };
    }

    if (name === "osb_project_pull_cloud") {
      return await this.workspace.pullCloudProject(this.apiClient, args.projectId);
    }

    if (name === "osb_bridge_next_message") {
      const res = await this.#forwardBridge(`/local/chat/inbox/next?timeoutMs=${Number(args.timeoutMs || 25000)}`, "GET");
      return res?.data || { message: null, note: "未检测到运行中的本机桥，请先启动 osb studio。" };
    }

    if (name === "osb_bridge_reply") {
      const res = await this.#forwardBridge("/local/chat/reply", "POST", args);
      return res?.data || { delivered: false };
    }

    if (this.remoteCapabilityMap.has(name) || name.startsWith("osb_remote_")) {
      const capability = this.remoteCapabilityMap.get(name) || name.slice("osb_remote_".length).replace(/_/g, ".");
      return await this.apiClient.request("/api/cli/capabilities/invoke", {
        method: "POST",
        body: { capability, input: args }
      });
    }

    throw new Error(`未知工具：${name}`);
  }

  startStdio() {
    const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });
    rl.on("line", (line) => {
      const trimmed = line.trim();
      if (!trimmed) return;
      let parsed;
      try {
        parsed = JSON.parse(trimmed);
      } catch {
        return;
      }
      void this.handleMessage(parsed).then((response) => {
        if (response) process.stdout.write(`${JSON.stringify(response)}\n`);
      });
    });
  }
}
