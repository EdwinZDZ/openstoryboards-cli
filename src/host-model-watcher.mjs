/* BYO 宿主模型实时镜像监听器：
 * - 实时监测 Codex / Claude Code / Pi / Antigravity / WorkBuddy / Trae / 豆包工作等宿主当前选用的主模型
 * - 支持中途切模型毫秒级推送，原样透传 OSB 目录外模型名（如 Minimax、自定义本地/私有 API 模型）
 * - 同时探测 Pi 自定义 API 配置与宿主原生图片模型能力 */
import { EventEmitter } from "node:events";
import fs from "node:fs";
import fsp from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { CONFIG_DIR, detectHostFromEnvironment, getHostProfile } from "./constants.mjs";

function parseTomlModel(raw) {
  const match = /^\s*model\s*=\s*["']([^"'\r\n]+)["']/m.exec(String(raw || ""));
  return match ? match[1].trim() : null;
}

async function readJsonSafe(filePath) {
  try {
    return JSON.parse(await fsp.readFile(filePath, "utf8"));
  } catch {
    return null;
  }
}

async function findLatestJsonlModel(baseDir, extractModel) {
  let latestPath = null;
  let latestMtime = 0;
  const walk = async (dir, depth = 0) => {
    if (depth > 4) return;
    let entries;
    try {
      entries = await fsp.readdir(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        await walk(full, depth + 1);
      } else if (entry.name.endsWith(".jsonl")) {
        try {
          const st = await fsp.stat(full);
          if (st.mtimeMs > latestMtime) {
            latestMtime = st.mtimeMs;
            latestPath = full;
          }
        } catch {
          // 忽略竞态删除
        }
      }
    }
  };
  await walk(baseDir, 0);
  if (!latestPath) return null;
  try {
    const content = await fsp.readFile(latestPath, "utf8");
    const lines = content.trim().split("\n").slice(-40).reverse();
    for (const line of lines) {
      try {
        const parsed = JSON.parse(line);
        const found = extractModel(parsed);
        if (found) return found;
      } catch {
        // 忽略半行
      }
    }
  } catch {
    return null;
  }
  return null;
}

export async function detectHostModelSnapshot({
  hostAgent = detectHostFromEnvironment(),
  homeDir = os.homedir(),
  configDir = CONFIG_DIR,
  env = process.env,
  explicitModel = null,
  explicitNativeImageModel = null
} = {}) {
  const profile = getHostProfile(hostAgent);
  let detectedModel = explicitModel || env.OSB_HOST_MODEL || null;
  let customApiProviders = [];
  let customImageModel = explicitNativeImageModel || env.OSB_HOST_IMAGE_MODEL || null;
  let source = explicitModel ? "explicit" : env.OSB_HOST_MODEL ? "env" : "fallback";

  // 1. 先检查用户显式同步的本机运行态文件（~/.openstoryboards/host-state.json）
  const runtimeState = await readJsonSafe(path.join(configDir, "host-state.json"));
  if (!detectedModel && runtimeState?.model && (!runtimeState.hostAgent || runtimeState.hostAgent === profile.id)) {
    detectedModel = String(runtimeState.model).trim();
    if (runtimeState.nativeImageModel) customImageModel = String(runtimeState.nativeImageModel).trim();
    source = "host-state";
  }

  // 2. 按宿主读取真实本机配置与会话流
  if (!detectedModel && profile.id === "codex") {
    const codexHome = env.CODEX_HOME || path.join(homeDir, ".codex");
    const fromSession = await findLatestJsonlModel(path.join(codexHome, "sessions"), (row) => {
      return row?.payload?.model || row?.turn_context?.model || row?.model || null;
    });
    if (fromSession) {
      detectedModel = String(fromSession).trim();
      source = "codex-session";
    } else {
      try {
        const toml = await fsp.readFile(path.join(codexHome, "config.toml"), "utf8");
        const parsed = parseTomlModel(toml);
        if (parsed) {
          detectedModel = parsed;
          source = "codex-config";
        }
      } catch {
        // 无 config.toml
      }
    }
  } else if (!detectedModel && profile.id === "claude-code") {
    if (env.ANTHROPIC_MODEL) {
      detectedModel = String(env.ANTHROPIC_MODEL).trim();
      source = "claude-env";
    } else {
      const claudeDir = path.join(homeDir, ".claude");
      const settings = await readJsonSafe(path.join(claudeDir, "settings.json"));
      const fromSession = await findLatestJsonlModel(path.join(claudeDir, "projects"), (row) => {
        return row?.message?.model || row?.model || null;
      });
      if (fromSession) {
        detectedModel = String(fromSession).trim();
        source = "claude-session";
      } else if (settings?.model) {
        detectedModel = String(settings.model).trim();
        source = "claude-settings";
      }
    }
  } else if (profile.id === "pi") {
    const piDir = env.PI_AGENT_DIR || path.join(homeDir, ".pi", "agent");
    const piSettings = await readJsonSafe(path.join(piDir, "settings.json"));
    const piModels = await readJsonSafe(path.join(piDir, "models.json"));
    if (!detectedModel && (piSettings?.defaultModel || piSettings?.model)) {
      detectedModel = String(piSettings.defaultModel || piSettings.model).trim();
      source = "pi-settings";
    }
    if (piModels?.providers && typeof piModels.providers === "object") {
      customApiProviders = Object.keys(piModels.providers);
      for (const [providerName, cfg] of Object.entries(piModels.providers)) {
        const models = Array.isArray(cfg?.models) ? cfg.models : [];
        const imgModel = models.find((m) => /image|flux|seedream|banana|dall|imagen/i.test(String(m?.id || m?.name || "")));
        if (imgModel && !customImageModel) {
          customImageModel = String(imgModel.name || imgModel.id || `${providerName} image`);
        }
      }
    }
  }

  const nativeImageModelLabel = customImageModel || profile.nativeImageModelLabel || null;
  const hasNativeImageModel = Boolean(nativeImageModelLabel) || profile.hasNativeImageModel || customApiProviders.length > 0;

  return {
    hostAgent: profile.id,
    hostDisplayName: profile.displayName,
    model: detectedModel || `${profile.displayName} Active Model`,
    modelResolved: Boolean(detectedModel),
    modelSource: source,
    hasNativeImageModel,
    nativeImageModelLabel,
    nativeImageToolHint: profile.nativeImageToolHint,
    customApiProviders,
    supportsDirectChatBridge: profile.supportsDirectChatBridge,
    updatedAt: new Date().toISOString()
  };
}

export class HostModelWatcher extends EventEmitter {
  constructor({ hostAgent = detectHostFromEnvironment(), homeDir = os.homedir(), configDir = CONFIG_DIR, pollIntervalMs = 2500 } = {}) {
    super();
    this.hostAgent = getHostProfile(hostAgent).id;
    this.homeDir = homeDir;
    this.configDir = configDir;
    this.pollIntervalMs = pollIntervalMs;
    this.explicitModel = null;
    this.explicitNativeImageModel = null;
    this.current = null;
    this.watchers = [];
    this.pollTimer = null;
  }

  async start() {
    this.current = await this.refresh(false);
    const watchPaths = [
      path.join(this.configDir, "host-state.json"),
      path.join(this.homeDir, ".codex", "config.toml"),
      path.join(this.homeDir, ".claude", "settings.json"),
      path.join(this.homeDir, ".pi", "agent", "settings.json"),
      path.join(this.homeDir, ".pi", "agent", "models.json")
    ];
    for (const target of watchPaths) {
      if (!fs.existsSync(target)) continue;
      try {
        const w = fs.watch(target, () => {
          void this.refresh(true);
        });
        this.watchers.push(w);
      } catch {
        // 忽略无权或瞬时文件监听失败
      }
    }
    this.pollTimer = setInterval(() => {
      void this.refresh(true);
    }, this.pollIntervalMs);
    this.pollTimer.unref?.();
    return this.current;
  }

  stop() {
    if (this.pollTimer) {
      clearInterval(this.pollTimer);
      this.pollTimer = null;
    }
    for (const w of this.watchers) {
      try {
        w.close();
      } catch {
        // 忽略关闭异常
      }
    }
    this.watchers = [];
  }

  async setOverride({ hostAgent = null, model = null, nativeImageModel = null } = {}) {
    if (hostAgent) this.hostAgent = getHostProfile(hostAgent).id;
    if (model !== null) this.explicitModel = String(model).trim() || null;
    if (nativeImageModel !== null) this.explicitNativeImageModel = String(nativeImageModel).trim() || null;
    try {
      await fsp.mkdir(this.configDir, { recursive: true, mode: 0o700 });
      await fsp.writeFile(
        path.join(this.configDir, "host-state.json"),
        JSON.stringify(
          {
            hostAgent: this.hostAgent,
            model: this.explicitModel,
            nativeImageModel: this.explicitNativeImageModel,
            updatedAt: new Date().toISOString()
          },
          null,
          2
        ),
        "utf8"
      );
    } catch {
      // 仅内存生效也可工作
    }
    return await this.refresh(true);
  }

  async refresh(emitOnChange = true) {
    const next = await detectHostModelSnapshot({
      hostAgent: this.hostAgent,
      homeDir: this.homeDir,
      configDir: this.configDir,
      explicitModel: this.explicitModel,
      explicitNativeImageModel: this.explicitNativeImageModel
    });
    const changed =
      !this.current ||
      this.current.hostAgent !== next.hostAgent ||
      this.current.model !== next.model ||
      this.current.nativeImageModelLabel !== next.nativeImageModelLabel;
    this.current = next;
    if (emitOnChange && changed) {
      this.emit("changed", next);
    }
    return next;
  }
}
