import os from "node:os";
import { CLI_VERSION, DEFAULT_BRIDGE_PORT, DEFAULT_ORIGIN, EXIT_CODES, detectHostFromEnvironment } from "./constants.mjs";
import { OsbApiClient, OsbApiError } from "./api-client.mjs";
import { loginViaLoopback, logoutAndRevoke, openBrowserUrl } from "./auth-login.mjs";
import { readCredentials, sanitizeCredentialsSummary } from "./credentials.mjs";
import { LocalWorkspace } from "./local-workspace.mjs";
import { detectHostModelSnapshot, HostModelWatcher } from "./host-model-watcher.mjs";
import { resolveImageRouting } from "./media-router.mjs";
import { LocalBridgeDaemon } from "./local-bridge-daemon.mjs";
import { OsbStdioMcpServer } from "./mcp-server.mjs";
import { describeTool, fullToolSchema, listToolCatalog } from "./schema-discovery.mjs";
import { bundledSkillDir, installBundledSkills } from "./skill-installer.mjs";
import { checkCliUpdate, fetchRemoteManifest, syncDynamicSkillAppendix } from "./manifest-sync.mjs";

function parseArgs(argv) {
  const positionals = [];
  const flags = {};
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg.startsWith("--")) {
      const eq = arg.indexOf("=");
      if (eq > 0) {
        flags[arg.slice(2, eq)] = arg.slice(eq + 1);
      } else {
        const key = arg.slice(2);
        const next = argv[i + 1];
        if (next !== undefined && !next.startsWith("-")) {
          flags[key] = next;
          i += 1;
        } else {
          flags[key] = true;
        }
      }
    } else if (arg === "-h") {
      flags.help = true;
    } else if (arg === "-v") {
      flags.version = true;
    } else {
      positionals.push(arg);
    }
  }
  return { positionals, flags };
}

function printOut(data, { json = false, links = null } = {}) {
  if (json) {
    process.stdout.write(`${JSON.stringify({ ok: true, data, ...(links ? { links } : {}) })}\n`);
    return;
  }
  if (typeof data === "string") {
    process.stdout.write(`${data}\n`);
    return;
  }
  process.stdout.write(`${JSON.stringify(data, null, 2)}\n`);
}

function helpText() {
  return `OpenStoryboards CLI v${CLI_VERSION} — 终端当大脑，浏览器画布当监视器与精修台，全部文件落盘本机

用法：
  osb <command> [subcommand] [options]

核心命令组：
  init [--host <agent>]      一键安装配套 Skill、同步动态能力清单并完成浏览器回环登录
  login / logout             浏览器回环 PKCE 授权与吊销（凭据存本机 0600 文件）
  account / credits          查看已登录账户、Token 列表与 OpenStoryboards 积分余额
  studio [dir]               启动本机活画布桥 (127.0.0.1:${DEFAULT_BRIDGE_PORT}) 并打开浏览器实时画布
  project init|list|pull|open 本地项目初始化、查看云端项目、拉取线上项目到本地续写
  script list|read|write     读写本机 scripts/ 剧本与分镜（自带 CAS 版本历史）
  assets list|register       查看或将宿主/本机生成素材登记入 assets/ 与活画布
  image route|generate|models 智能生图路由（宿主自带 0 积分优先，手动指定可走托管模型）
  canvas get|apply           查看或应用画布动作（同步 60fps 像素机器人）
  session model|sync         查询或实时同步宿主模型名（支持任意自定义与未内置模型）
  chat watch|reply           监听或回复来自浏览器 OpenStoryboards 创作助手的消息（零切窗直通）
  mcp serve                  启动标准 stdio MCP Server
  skill path|install|update  查看、安装或同步最新动态能力 Skill
  update                     检查更新并同步最新公开能力清单
  tools list|describe|schema 渐进式工具 Schema 发现（严格上下文预算）

通用选项：
  --json                     stdout 输出标准信封 { ok, data, links }，stderr 输出进度
  --dir <path>               指定本机项目工作目录（默认当前目录）
  --host <agent>             指定宿主（codex|claude-code|antigravity|workbuddy|pi|trae|doubao|other）
  --origin <url>             覆盖服务端地址（默认 ${DEFAULT_ORIGIN}）`;
}

export async function runCli(argv = process.argv.slice(2)) {
  const { positionals, flags } = parseArgs(argv);
  const json = Boolean(flags.json);
  const cmd = positionals[0] || "";
  const sub = positionals[1] || "";
  const dir = String(flags.dir || process.cwd());
  const origin = flags.origin ? String(flags.origin) : DEFAULT_ORIGIN;
  const hostAgent = String(flags.host || detectHostFromEnvironment());

  try {
    if (flags.version || cmd === "version") {
      printOut({ version: CLI_VERSION, hostAgent }, { json });
      return EXIT_CODES.OK;
    }
    if (!cmd || flags.help || cmd === "help") {
      printOut(helpText(), { json: false });
      return EXIT_CODES.OK;
    }

    if (cmd === "init" || cmd === "install") {
      const targetHost = String(flags.host || "all");
      const installed = await installBundledSkills({ host: targetHost });
      const { manifest } = await fetchRemoteManifest({ origin, force: false });
      const synced = manifest ? await syncDynamicSkillAppendix({ manifest, host: targetHost }) : { updated: [], skipped: true };
      const existingCreds = await readCredentials();
      let loginResult = null;
      if (cmd === "init" && !existingCreds?.token && !flags["skip-login"]) {
        loginResult = await loginViaLoopback({
          origin,
          hostAgent,
          deviceLabel: String(flags.device || os.hostname()),
          openBrowser: flags["no-open"] ? false : true,
          onAuthorizeUrl: (url) => {
            process.stderr.write(`请在浏览器中确认 OpenStoryboards CLI 授权：\n${url}\n`);
          }
        });
      }
      printOut(
        {
          version: CLI_VERSION,
          hostAgent,
          ...installed,
          dynamicSync: synced,
          authenticated: Boolean(existingCreds?.token || loginResult?.authenticated),
          nextStep: "运行 `osb studio` 打开本机实时画布，或运行 `osb project pull <projectId>` 拉取云端项目继续创作。"
        },
        { json }
      );
      return EXIT_CODES.OK;
    }

    if (cmd === "login") {
      const result = await loginViaLoopback({
        origin,
        hostAgent,
        deviceLabel: String(flags.device || os.hostname()),
        openBrowser: flags["no-open"] ? false : true,
        onAuthorizeUrl: (url) => {
          process.stderr.write(`请在浏览器中确认 OpenStoryboards CLI 授权：\n${url}\n`);
        }
      });
      printOut(result, { json });
      return EXIT_CODES.OK;
    }

    if (cmd === "logout") {
      const result = await logoutAndRevoke();
      printOut(result, { json });
      return EXIT_CODES.OK;
    }

    if (cmd === "account") {
      if (sub === "local") {
        const creds = await readCredentials();
        printOut(sanitizeCredentialsSummary(creds), { json });
        return EXIT_CODES.OK;
      }
      const client = new OsbApiClient({ origin });
      const data = await client.request("/api/cli/account");
      printOut({ ...data, credentialStore: "file" }, { json });
      return EXIT_CODES.OK;
    }

    if (cmd === "credits") {
      const client = new OsbApiClient({ origin });
      const data = await client.request("/api/cli/credits");
      printOut(data, { json });
      return EXIT_CODES.OK;
    }

    if (cmd === "skill" || cmd === "skill-path") {
      if (cmd === "skill-path" || sub === "path") {
        const p = bundledSkillDir();
        printOut(json ? { path: p, version: CLI_VERSION } : p, { json });
        return EXIT_CODES.OK;
      }
      if (sub === "install") {
        const installed = await installBundledSkills({ host: String(flags.host || flags.target || "all") });
        const { manifest } = await fetchRemoteManifest({ origin, force: false });
        const synced = manifest
          ? await syncDynamicSkillAppendix({ manifest, host: String(flags.host || flags.target || "all") })
          : { updated: [], skipped: true };
        printOut({ ...installed, dynamicCapabilitiesSynced: synced.updated }, { json });
        return EXIT_CODES.OK;
      }
      if (sub === "update") {
        const targetHost = String(flags.host || flags.target || "all");
        const installed = await installBundledSkills({ host: targetHost });
        const updateInfo = await checkCliUpdate({ origin, force: true });
        const synced = updateInfo.manifest
          ? await syncDynamicSkillAppendix({ manifest: updateInfo.manifest, host: targetHost })
          : { updated: [], skipped: true };
        printOut(
          {
            installed: installed.installed,
            contractVersion: updateInfo.contractVersion,
            dynamicCapabilitiesSynced: synced.updated,
            updateAvailable: updateInfo.updateAvailable,
            latestVersion: updateInfo.latestVersion
          },
          { json }
        );
        return EXIT_CODES.OK;
      }
      throw new OsbApiError("用法：osb skill path | osb skill install [--host all|codex|claude-code] | osb skill update", {
        code: "USAGE_ERROR",
        kind: "usage",
        exitCode: EXIT_CODES.USAGE_ERROR
      });
    }

    if (cmd === "update") {
      const updateInfo = await checkCliUpdate({ origin, force: true });
      const synced = updateInfo.manifest
        ? await syncDynamicSkillAppendix({ manifest: updateInfo.manifest, host: String(flags.host || "all") })
        : { updated: [], skipped: true };
      printOut(
        {
          currentVersion: updateInfo.currentVersion,
          latestVersion: updateInfo.latestVersion,
          minSupportedVersion: updateInfo.minSupportedVersion,
          contractVersion: updateInfo.contractVersion,
          updateAvailable: updateInfo.updateAvailable,
          requiredUpgrade: updateInfo.requiredUpgrade,
          upgradeCommand: updateInfo.upgradeCommand,
          capabilitiesCount: updateInfo.capabilitiesCount,
          dynamicSkillsSynced: synced.updated
        },
        { json }
      );
      return EXIT_CODES.OK;
    }

    if (cmd === "invoke") {
      const capability = positionals[1] || String(flags.capability || "");
      if (!capability) {
        throw new OsbApiError("用法：osb invoke <capabilityId> [--input '{...}']", {
          code: "USAGE_ERROR",
          kind: "usage",
          exitCode: EXIT_CODES.USAGE_ERROR
        });
      }
      let input = {};
      if (typeof flags.input === "string") {
        input = JSON.parse(flags.input);
      } else if (typeof flags.payload === "string") {
        input = JSON.parse(flags.payload);
      }
      const client = new OsbApiClient({ origin });
      const data = await client.request("/api/cli/capabilities/invoke", {
        method: "POST",
        body: { capability, input }
      });
      printOut(data, { json });
      return EXIT_CODES.OK;
    }

    if (cmd === "tools") {
      if (sub === "list" || !sub) {
        const local = listToolCatalog(flags.category ? String(flags.category) : null);
        if (flags.remote) {
          const { manifest, source } = await fetchRemoteManifest({ origin, force: true });
          printOut({ local, remote: manifest?.capabilities || [], contractVersion: manifest?.contractVersion || null, source }, { json });
          return EXIT_CODES.OK;
        }
        printOut(local, { json });
        return EXIT_CODES.OK;
      }
      if (sub === "describe") {
        const desc = describeTool(positionals[2]);
        if (!desc) throw new OsbApiError(`未找到工具：${positionals[2] || ""}`, { code: "NOT_FOUND", kind: "usage", exitCode: EXIT_CODES.USAGE_ERROR });
        printOut(desc, { json });
        return EXIT_CODES.OK;
      }
      if (sub === "schema") {
        const schema = fullToolSchema(positionals[2]);
        if (!schema) throw new OsbApiError(`未找到工具：${positionals[2] || ""}`, { code: "NOT_FOUND", kind: "usage", exitCode: EXIT_CODES.USAGE_ERROR });
        printOut(schema, { json });
        return EXIT_CODES.OK;
      }
    }

    if (cmd === "mcp" && sub === "serve") {
      const server = new OsbStdioMcpServer({ workspaceDir: dir, hostAgent });
      server.startStdio();
      return null; // 常驻 stdio
    }

    if (cmd === "studio" || cmd === "daemon") {
      const targetDir = positionals[1] && !positionals[1].startsWith("-") ? positionals[1] : dir;
      const daemon = new LocalBridgeDaemon({
        workspaceDir: targetDir,
        port: Number(flags.port || DEFAULT_BRIDGE_PORT),
        hostAgent,
        origin
      });
      const info = await daemon.start();
      if (flags.model) {
        await daemon.hostWatcher.setOverride({ hostAgent, model: String(flags.model) });
      }
      if (!flags["no-open"]) {
        openBrowserUrl(info.openUrl);
      }
      if (json) {
        process.stdout.write(`${JSON.stringify({ ok: true, data: info, links: { canvasUrl: info.openUrl } })}\n`);
      } else {
        process.stderr.write(
          `OpenStoryboards 本机活画布桥已启动：${info.bridgeUrl}\n项目目录：${info.workspaceDir}\n实时画布：${info.openUrl}\n按 Ctrl+C 停止。\n`
        );
      }
      process.on("SIGINT", () => {
        void daemon.stop().then(() => process.exit(0));
      });
      process.on("SIGTERM", () => {
        void daemon.stop().then(() => process.exit(0));
      });
      return null; // 常驻服务
    }

    if (cmd === "session") {
      if (sub === "model" || sub === "sync" || !sub) {
        if (flags.model) {
          const watcher = new HostModelWatcher({ hostAgent });
          const updated = await watcher.setOverride({
            hostAgent,
            model: String(flags.model),
            nativeImageModel: flags["image-model"] ? String(flags["image-model"]) : null
          });
          printOut({ host: updated }, { json });
          return EXIT_CODES.OK;
        }
        const snapshot = await detectHostModelSnapshot({ hostAgent });
        printOut({ host: snapshot }, { json });
        return EXIT_CODES.OK;
      }
    }

    if (cmd === "project") {
      const ws = new LocalWorkspace(dir);
      if (sub === "init") {
        const meta = await ws.ensureInitialized({
          title: flags.title ? String(flags.title) : positionals[2] || null,
          visualStyle: flags.style ? String(flags.style) : ""
        });
        printOut({ workspaceDir: ws.rootDir, project: meta }, { json });
        return EXIT_CODES.OK;
      }
      if (sub === "list") {
        const client = new OsbApiClient({ origin });
        const data = await client.request("/api/cli/projects");
        printOut(data, { json });
        return EXIT_CODES.OK;
      }
      if (sub === "pull") {
        const projectId = positionals[2] || String(flags.id || "");
        if (!projectId) throw new OsbApiError("请提供要拉取到本机续写的云端项目 ID。", { code: "USAGE_ERROR", kind: "usage", exitCode: EXIT_CODES.USAGE_ERROR });
        const client = new OsbApiClient({ origin });
        const pulled = await ws.pullCloudProject(client, projectId);
        printOut(pulled, { json });
        return EXIT_CODES.OK;
      }
      if (sub === "open") {
        const meta = await ws.readProjectMeta();
        const url = meta?.cloudProjectId
          ? `${origin}/project?id=${encodeURIComponent(meta.cloudProjectId)}&view=canvas`
          : `${origin}/project?view=canvas`;
        if (!flags["no-open"]) openBrowserUrl(url);
        printOut({ url, workspaceDir: ws.rootDir }, { json, links: { canvasUrl: url } });
        return EXIT_CODES.OK;
      }
    }

    if (cmd === "script") {
      const ws = new LocalWorkspace(dir);
      await ws.ensureInitialized();
      if (sub === "list") {
        const files = (await ws.listFiles()).filter((f) => f.kind === "text");
        printOut({ files }, { json });
        return EXIT_CODES.OK;
      }
      if (sub === "read") {
        const doc = await ws.readTextDocument(positionals[2] || String(flags.file || ""));
        if (!doc) throw new OsbApiError("未找到指定剧本文件。", { code: "NOT_FOUND", kind: "not_found", exitCode: EXIT_CODES.GENERAL_ERROR });
        printOut(doc, { json });
        return EXIT_CODES.OK;
      }
      if (sub === "write") {
        const name = String(flags.name || positionals[2] || "ep01-剧本.md");
        const content = flags.content !== undefined ? String(flags.content) : "";
        const saved = await ws.writeTextDocument({
          name,
          content,
          category: String(flags.category || "script"),
          actor: hostAgent
        });
        printOut({ file: saved }, { json });
        return EXIT_CODES.OK;
      }
    }

    if (cmd === "assets") {
      const ws = new LocalWorkspace(dir);
      await ws.ensureInitialized();
      if (sub === "list") {
        const files = (await ws.listFiles()).filter((f) => f.kind !== "text");
        printOut({ assets: files }, { json });
        return EXIT_CODES.OK;
      }
      if (sub === "register") {
        const sourcePath = positionals[2] || String(flags.file || "");
        const reg = await ws.registerLocalAsset({
          sourcePath,
          category: String(flags.category || "shots"),
          entityName: flags.entity ? String(flags.entity) : null,
          prompt: flags.prompt ? String(flags.prompt) : "",
          modelLabel: flags.model ? String(flags.model) : "",
          billingSource: String(flags.billing || "host_native")
        });
        printOut(reg, { json });
        return EXIT_CODES.OK;
      }
    }

    if (cmd === "image") {
      const hostSnapshot = await detectHostModelSnapshot({ hostAgent });
      if (sub === "models") {
        const client = new OsbApiClient({ origin });
        const cloud = await client.request("/api/cli/models?type=image", { requireAuth: false });
        printOut(
          {
            hostDefault: resolveImageRouting({ hostSnapshot }),
            osbHostedModels: cloud.catalog?.image || [],
            osbFixedTools: cloud.catalog?.fixedTools || []
          },
          { json }
        );
        return EXIT_CODES.OK;
      }
      if (sub === "route" || sub === "generate") {
        const decision = resolveImageRouting({
          hostSnapshot,
          requestedModel: flags.model ? String(flags.model) : null,
          forceProvider: flags.provider ? String(flags.provider) : null
        });
        if (sub === "route" || !decision.consumesOsbCredits) {
          printOut({ decision, host: hostSnapshot }, { json });
          return EXIT_CODES.OK;
        }
        const ws = new LocalWorkspace(dir);
        const meta = await ws.readProjectMeta();
        const projectId = String(flags.project || meta?.cloudProjectId || "");
        if (!projectId) {
          throw new OsbApiError("调用 OSB 托管生图模型需要绑定 --project <projectId>。", {
            code: "PROJECT_REQUIRED",
            kind: "usage",
            exitCode: EXIT_CODES.USAGE_ERROR
          });
        }
        const client = new OsbApiClient({ origin });
        const generated = await client.request("/api/cli/media/image", {
          method: "POST",
          body: {
            projectId,
            model: decision.modelId,
            prompt: String(flags.prompt || positionals[2] || ""),
            aspectRatio: String(flags.ratio || "16:9"),
            resolution: String(flags.resolution || "1k"),
            dryRun: Boolean(flags["dry-run"])
          }
        });
        printOut({ decision, generated }, { json });
        return EXIT_CODES.OK;
      }
    }

    if (cmd === "canvas") {
      const ws = new LocalWorkspace(dir);
      await ws.ensureInitialized();
      if (sub === "get" || !sub) {
        printOut({ canvas: await ws.readCanvas() }, { json });
        return EXIT_CODES.OK;
      }
      if (sub === "apply") {
        const rawActions = flags.actions ? JSON.parse(String(flags.actions)) : [];
        const result = await ws.applyCanvasActions(rawActions);
        printOut(result, { json });
        return EXIT_CODES.OK;
      }
    }

    throw new OsbApiError(`未知命令：${[cmd, sub].filter(Boolean).join(" ")}。运行 osb --help 查看用法。`, {
      code: "UNKNOWN_COMMAND",
      kind: "usage",
      exitCode: EXIT_CODES.USAGE_ERROR
    });
  } catch (error) {
    const code = error?.code || "CLI_ERROR";
    const kind = error?.kind || "internal";
    const message = String(error?.message || error);
    const exitCode = Number(error?.exitCode || EXIT_CODES.GENERAL_ERROR);
    if (json) {
      process.stdout.write(`${JSON.stringify({ ok: false, error: { code, kind, message, retryable: Boolean(error?.retryable) } })}\n`);
    } else {
      process.stderr.write(`错误 [${code}]：${message}\n`);
    }
    return exitCode;
  }
}
