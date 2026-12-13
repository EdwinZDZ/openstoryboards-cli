import assert from "node:assert/strict";
import http from "node:http";
import fsp from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { LocalWorkspace } from "../src/local-workspace.mjs";
import { detectHostModelSnapshot, HostModelWatcher } from "../src/host-model-watcher.mjs";
import { resolveImageRouting } from "../src/media-router.mjs";
import { LocalBridgeDaemon } from "../src/local-bridge-daemon.mjs";
import { OsbStdioMcpServer } from "../src/mcp-server.mjs";
import { listToolCatalog, describeTool } from "../src/schema-discovery.mjs";
import { installBundledSkills } from "../src/skill-installer.mjs";
import { checkCliUpdate, syncDynamicSkillAppendix } from "../src/manifest-sync.mjs";
import { writeCredentials } from "../src/credentials.mjs";

async function makeTempDir(prefix = "osb-cli-test-") {
  return await fsp.mkdtemp(path.join(os.tmpdir(), prefix));
}

test("LocalWorkspace 完整支持本机剧本 CAS 写入、素材落盘挂载画布与云端项目拉取续写", async () => {
  const dir = await makeTempDir();
  const ws = new LocalWorkspace(dir);
  const meta = await ws.ensureInitialized({ title: "雨夜电台", visualStyle: "胶片写实" });
  assert.equal(meta.title, "雨夜电台");
  assert.equal(meta.storageMode, "local-first");

  // 写入剧本 v1 与 v2，校验本地版本快照与 CAS 冲突保护
  const v1 = await ws.writeTextDocument({ name: "ep01-剧本.md", content: "# 第一集\n雨夜电台开场。", category: "script" });
  assert.equal(v1.version, 1);
  const v2 = await ws.writeTextDocument({
    fileId: v1.fileId,
    name: "ep01-剧本.md",
    content: "# 第一集\n雨夜电台改写版。",
    expectedVersion: 1
  });
  assert.equal(v2.version, 2);
  await assert.rejects(
    () => ws.writeTextDocument({ fileId: v1.fileId, name: "ep01-剧本.md", content: "冲突", expectedVersion: 1 }),
    { code: "VERSION_CONFLICT" }
  );

  // 注册宿主自带 0 积分图片并自动挂载到画布
  const reg = await ws.registerLocalAsset({
    bytes: Buffer.from("89504e470d0a1a0a", "hex"),
    fileName: "linlan.png",
    category: "characters",
    entityName: "林岚",
    modelLabel: "Codex Image Series (Codex)",
    billingSource: "host_native",
    creditsCharged: 0
  });
  assert.equal(reg.file.relPath, "assets/characters/linlan.png");
  assert.equal(reg.node.billingSource, "host_native");
  assert.equal(reg.node.creditsCharged, 0);

  // 画布动作编排
  const applied = await ws.applyCanvasActions([
    { type: "create_node", nodeId: "n_shot_1", kind: "image", title: "镜头 1" },
    { type: "connect_nodes", fromNodeId: reg.node.id, toNodeId: "n_shot_1" },
    { type: "auto_layout", columns: 3 }
  ]);
  assert.equal(applied.canvas.nodes.length, 2);
  assert.equal(applied.canvas.edges.length, 1);

  // 拉取线上进行到一半的项目续写
  const mockApi = {
    async request(apiPath, opts = {}) {
      if (apiPath.endsWith("/bundle")) {
        return {
          project: { id: "proj_cloud_99", title: "云端半成品", visualStyle: "国风水墨" },
          documents: [{ fileId: "cf_1", name: "ep02-剧本.md", category: "script", content: "第二集正文" }],
          mediaManifest: [{ fileId: "cm_1", name: "hero.png", category: "character", kind: "image", downloadPath: "/api/cli/media/download/proj_cloud_99/cm_1" }],
          canvas: { revision: 3, nodes: [{ id: "cn_1", kind: "image", title: "主角", fileId: "cm_1" }], edges: [] }
        };
      }
      if (opts.binary) {
        return { bytes: new Uint8Array([1, 2, 3, 4]), contentType: "image/png", fileName: "hero.png" };
      }
      throw new Error(`unexpected ${apiPath}`);
    }
  };
  const pulled = await ws.pullCloudProject(mockApi, "proj_cloud_99");
  assert.equal(pulled.cloudProjectId, "proj_cloud_99");
  assert.equal(pulled.documentsPulled, 1);
  assert.equal(pulled.mediaPulled, 1);
});

test("HostModelWatcher 实时监听 Codex / Pi 模型并原样透传 OpenStoryboards 目录外任意模型名", async () => {
  const fakeHome = await makeTempDir("osb-home-");
  const fakeCfg = await makeTempDir("osb-cfg-");
  await fsp.mkdir(path.join(fakeHome, ".codex"), { recursive: true });
  await fsp.writeFile(path.join(fakeHome, ".codex", "config.toml"), 'model = "custom-codex-model"\n', "utf8");

  const snap1 = await detectHostModelSnapshot({ hostAgent: "codex", homeDir: fakeHome, configDir: fakeCfg, env: {} });
  assert.equal(snap1.model, "custom-codex-model");
  assert.equal(snap1.hasNativeImageModel, true);
  assert.equal(snap1.nativeImageModelLabel, "Codex Image Series");

  // 中途切换为任意未内置自定义模型，watcher 实时触发事件
  const watcher = new HostModelWatcher({ hostAgent: "codex", homeDir: fakeHome, configDir: fakeCfg, pollIntervalMs: 5000 });
  await watcher.start();
  let observed = null;
  watcher.on("changed", (next) => {
    observed = next;
  });
  await watcher.setOverride({ hostAgent: "codex", model: "unlisted-custom-llm" });
  watcher.stop();
  assert.equal(observed?.model, "unlisted-custom-llm");

  // Pi 自定义 API 探测
  await fsp.mkdir(path.join(fakeHome, ".pi", "agent"), { recursive: true });
  await fsp.writeFile(path.join(fakeHome, ".pi", "agent", "settings.json"), JSON.stringify({ defaultModel: "custom-deepseek-r2" }));
  await fsp.writeFile(
    path.join(fakeHome, ".pi", "agent", "models.json"),
    JSON.stringify({ providers: { mygpu: { models: [{ id: "my-flux-image", name: "My Local Flux Image" }] } } })
  );
  const piSnap = await detectHostModelSnapshot({ hostAgent: "pi", homeDir: fakeHome, configDir: await makeTempDir("osb-cfg2-"), env: {} });
  assert.equal(piSnap.model, "custom-deepseek-r2");
  assert.equal(piSnap.nativeImageModelLabel, "My Local Flux Image");
});

test("resolveImageRouting 严格落实宿主 0 积分原生生图优先与手动托管模型覆盖", () => {
  // Codex 默认走自带 Image 系列（0 积分）
  const codexDefault = resolveImageRouting({
    hostSnapshot: { hostAgent: "codex", hostDisplayName: "Codex", hasNativeImageModel: true, nativeImageModelLabel: "Codex Image Series" }
  });
  assert.equal(codexDefault.consumesOsbCredits, false);
  assert.equal(codexDefault.route, "host-native");

  // Codex 手动选托管模型则消耗积分
  const codexOsb = resolveImageRouting({
    hostSnapshot: { hostAgent: "codex", hostDisplayName: "Codex", hasNativeImageModel: true, nativeImageModelLabel: "Codex Image Series" },
    requestedModel: "osb-flux-3"
  });
  assert.equal(codexOsb.consumesOsbCredits, true);
  assert.equal(codexOsb.route, "osb-cloud");

  // Antigravity 默认走自带 Nano Banana 系列（0 积分）
  const agyDefault = resolveImageRouting({
    hostSnapshot: { hostAgent: "antigravity", hostDisplayName: "Antigravity", hasNativeImageModel: true, nativeImageModelLabel: "Nano Banana Series" }
  });
  assert.equal(agyDefault.consumesOsbCredits, false);
  assert.equal(agyDefault.nativeModelName, "Nano Banana Series");

  // 豆包工作 / Trae 默认 0 积分
  const doubaoDefault = resolveImageRouting({
    hostSnapshot: { hostAgent: "doubao", hostDisplayName: "豆包工作", hasNativeImageModel: true, nativeImageModelLabel: "Seedream Series" }
  });
  assert.equal(doubaoDefault.consumesOsbCredits, false);

  // Claude Code 无内置生图，自动回退 OpenStoryboards 托管模型
  const claudeDefault = resolveImageRouting({
    hostSnapshot: { hostAgent: "claude-code", hostDisplayName: "Claude Code", hasNativeImageModel: false, nativeImageModelLabel: null }
  });
  assert.equal(claudeDefault.consumesOsbCredits, true);
  assert.equal(claudeDefault.route, "osb-cloud");

  // Pi 配置自有 API 优先走用户 API（0 积分）
  const piDefault = resolveImageRouting({
    hostSnapshot: {
      hostAgent: "pi",
      hostDisplayName: "Pi",
      hasNativeImageModel: true,
      nativeImageModelLabel: "My Local Flux",
      customApiProviders: ["mygpu"]
    }
  });
  assert.equal(piDefault.consumesOsbCredits, false);
  assert.equal(piDefault.route, "host-custom-api");
});

test("LocalBridgeDaemon HTTP + 配对令牌 + 双向创作助手收件箱 + MCP stdio 全链路打通", async () => {
  const dir = await makeTempDir("osb-daemon-");
  const cfg = await makeTempDir("osb-daemon-cfg-");
  const daemon = new LocalBridgeDaemon({
    workspaceDir: dir,
    port: 0,
    hostAgent: "antigravity",
    configDir: cfg,
    bridgeMode: "relay"
  });
  const info = await daemon.start();
  try {
    // 1. /health 公开探测
    const health = await (await fetch(`${info.bridgeUrl}/health`)).json();
    assert.equal(health.ok, true);
    assert.equal(health.hostAgent, "antigravity");
    assert.equal(health.nativeImageModelLabel, "Nano Banana Series");

    // 2. 一次性配对令牌换取会话令牌
    const pairRes = await (
      await fetch(`${info.bridgeUrl}/pair`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pair: info.pairToken })
      })
    ).json();
    assert.equal(pairRes.ok, true);
    const token = pairRes.data.sessionToken;
    const headers = { "Content-Type": "application/json", "X-OSB-Bridge-Token": token };

    // 3. 浏览器发送消息给创作助手 → 外部宿主取件并回传流式回复与画布动作
    const sendRes = await (
      await fetch(`${info.bridgeUrl}/local/chat/send`, {
        method: "POST",
        headers,
        body: JSON.stringify({ text: "把第一场改成雨夜天台，并新增镜头卡" })
      })
    ).json();
    assert.equal(sendRes.ok, true);
    const turnId = sendRes.data.turnId;

    const inbox = await (await fetch(`${info.bridgeUrl}/local/chat/inbox/next?timeoutMs=1500`, { headers })).json();
    assert.equal(inbox.data.message.turnId, turnId);

    const replyRes = await (
      await fetch(`${info.bridgeUrl}/local/chat/reply`, {
        method: "POST",
        headers,
        body: JSON.stringify({
          turnId,
          finalText: "已改写为雨夜天台并在画布创建镜头卡。",
          done: true,
          hostModel: "Gemini 4 Neon",
          canvasActions: [{ type: "create_node", nodeId: "shot_rain", kind: "image", title: "雨夜天台镜头" }]
        })
      })
    ).json();
    assert.equal(replyRes.ok, true);
    assert.equal(replyRes.data.message.hostModel, "Gemini 4 Neon");

    // 4. 校验状态：画布已有新卡片且宿主模型已即时同步
    const state = await (await fetch(`${info.bridgeUrl}/local/state`, { headers })).json();
    assert.equal(state.data.host.model, "Gemini 4 Neon");
    assert.ok(state.data.canvas.nodes.some((n) => n.id === "shot_rain"));

    // 5. stdio MCP 工具发现与调用
    const mcp = new OsbStdioMcpServer({ workspaceDir: dir, hostAgent: "antigravity", bridgeUrl: info.bridgeUrl, bridgeToken: token, configDir: cfg });
    const init = await mcp.handleMessage({ jsonrpc: "2.0", id: 1, method: "initialize" });
    assert.equal(init.result.serverInfo.name, "openstoryboards-cli");
    const toolsList = await mcp.handleMessage({ jsonrpc: "2.0", id: 2, method: "tools/list" });
    assert.ok(toolsList.result.tools.length >= 8);
    assert.ok(listToolCatalog().tools.length >= 8);
    assert.ok(describeTool("osb_canvas_apply")?.required.includes("actions"));

    // 6. Skill 一键安装到隔离临时 HOME
    const fakeInstallHome = await makeTempDir("osb-skill-home-");
    const installed = await installBundledSkills({ host: "all", homeDir: fakeInstallHome });
    assert.equal(installed.installed.length, 3);
  } finally {
    await daemon.stop();
  }
});

test("服务端动态能力清单（/api/cli/manifest）自动发现、MCP 远端透传与 Skill 增量同步", async () => {
  const dir = await makeTempDir("osb-dyn-ws-");
  const cfg = await makeTempDir("osb-dyn-cfg-");
  const fakeHome = await makeTempDir("osb-dyn-home-");
  await writeCredentials({ accessToken: "osb_cli_test_token", origin: "http://127.0.0.1" }, cfg);

  const server = http.createServer(async (req, res) => {
    const u = new URL(req.url || "/", "http://127.0.0.1");
    if (u.pathname === "/api/cli/manifest" && req.method === "GET") {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(
        JSON.stringify({
          ok: true,
          contractVersion: "2026-12-13.2",
          latestCliVersion: "1.9.0",
          minSupportedVersion: "1.0.0",
          capabilities: [
            {
              id: "storyboard.voice_sync",
              title: "台词自动对口型配音",
              description: "新增动态服务端能力（无需升级 CLI 即可调用）",
              inputSchema: { type: "object", properties: { projectId: { type: "string" } } }
            }
          ],
          skillAppendixMarkdown: "# 动态能力清单\n\n- `storyboard.voice_sync`：新上线能力"
        })
      );
      return;
    }
    if (u.pathname === "/api/cli/capabilities/invoke" && req.method === "POST") {
      const chunks = [];
      for await (const c of req) chunks.push(c);
      const body = JSON.parse(Buffer.concat(chunks).toString("utf8"));
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ ok: true, capability: body.capability, echoedProjectId: body.input?.projectId || null }));
      return;
    }
    res.writeHead(404);
    res.end();
  });

  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const addr = server.address();
  const origin = `http://127.0.0.1:${addr.port}`;
  try {
    const updateInfo = await checkCliUpdate({ origin, configDir: cfg, force: true });
    assert.equal(updateInfo.updateAvailable, true);
    assert.equal(updateInfo.latestVersion, "1.9.0");
    assert.equal(updateInfo.capabilitiesCount, 1);

    await installBundledSkills({ host: "all", homeDir: fakeHome });
    const synced = await syncDynamicSkillAppendix({ manifest: updateInfo.manifest, host: "all", homeDir: fakeHome });
    assert.equal(synced.updated.length, 3);
    const dynamicDoc = await fsp.readFile(synced.updated[0], "utf8");
    assert.match(dynamicDoc, /storyboard\.voice_sync/);

    const mcp = new OsbStdioMcpServer({ workspaceDir: dir, hostAgent: "codex", configDir: cfg, origin });
    const toolsList = await mcp.handleMessage({ jsonrpc: "2.0", id: 10, method: "tools/list" });
    assert.ok(toolsList.result.tools.some((t) => t.name === "osb_remote_storyboard_voice_sync"));

    const callRes = await mcp.handleMessage({
      jsonrpc: "2.0",
      id: 11,
      method: "tools/call",
      params: { name: "osb_remote_storyboard_voice_sync", arguments: { projectId: "prj_live_1" } }
    });
    assert.equal(callRes.result.isError, false);
    assert.equal(callRes.result.structuredContent.echoedProjectId, "prj_live_1");
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
