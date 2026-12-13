/* 服务端动态能力清单同步与版本检查（零发版感知 OpenStoryboards 最新能力与 Skill 增量） */
import fs from "node:fs";
import fsp from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { CLI_VERSION, CONFIG_DIR, DEFAULT_ORIGIN } from "./constants.mjs";
import { resolveHostSkillTargets } from "./skill-installer.mjs";

const CACHE_TTL_MS = 15 * 60 * 1000;

export function compareSemver(a, b) {
  const pa = String(a || "0.0.0").split(".").map((n) => Number.parseInt(n, 10) || 0);
  const pb = String(b || "0.0.0").split(".").map((n) => Number.parseInt(n, 10) || 0);
  for (let i = 0; i < 3; i += 1) {
    if ((pa[i] || 0) > (pb[i] || 0)) return 1;
    if ((pa[i] || 0) < (pb[i] || 0)) return -1;
  }
  return 0;
}

function cachePathFor(configDir = CONFIG_DIR) {
  return path.join(configDir, "manifest-cache.json");
}

export async function readCachedManifest(configDir = CONFIG_DIR) {
  try {
    const raw = await fsp.readFile(cachePathFor(configDir), "utf8");
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === "object" && parsed.manifest) {
      return parsed;
    }
  } catch {
    // 无缓存或已损坏，静默回退
  }
  return null;
}

export async function fetchRemoteManifest({ origin = DEFAULT_ORIGIN, configDir = CONFIG_DIR, force = false, timeoutMs = 4000 } = {}) {
  const cached = await readCachedManifest(configDir);
  if (!force && cached && Date.now() - Number(cached.fetchedAt || 0) < CACHE_TTL_MS) {
    return { manifest: cached.manifest, source: "cache" };
  }
  const cleanOrigin = String(origin || DEFAULT_ORIGIN).replace(/\/+$/, "");
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`${cleanOrigin}/api/cli/manifest`, {
      headers: { Accept: "application/json", "X-OSB-CLI-Version": CLI_VERSION },
      signal: controller.signal
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const body = await res.json();
    const manifest = body?.data && typeof body.data === "object" ? body.data : body;
    if (!manifest || typeof manifest !== "object") throw new Error("invalid_manifest");
    await fsp.mkdir(configDir, { recursive: true });
    await fsp.writeFile(cachePathFor(configDir), JSON.stringify({ fetchedAt: Date.now(), manifest }, null, 2), { mode: 0o600 });
    return { manifest, source: "remote" };
  } catch {
    if (cached?.manifest) return { manifest: cached.manifest, source: "stale-cache" };
    return { manifest: null, source: "offline" };
  } finally {
    clearTimeout(timer);
  }
}

export async function checkCliUpdate({ origin = DEFAULT_ORIGIN, configDir = CONFIG_DIR, force = true } = {}) {
  const { manifest, source } = await fetchRemoteManifest({ origin, configDir, force });
  const latestVersion = manifest?.latestCliVersion || CLI_VERSION;
  const minSupportedVersion = manifest?.minSupportedVersion || CLI_VERSION;
  const updateAvailable = compareSemver(latestVersion, CLI_VERSION) > 0;
  const requiredUpgrade = compareSemver(minSupportedVersion, CLI_VERSION) > 0;
  return {
    source,
    currentVersion: CLI_VERSION,
    latestVersion,
    minSupportedVersion,
    contractVersion: manifest?.contractVersion || null,
    updateAvailable,
    requiredUpgrade,
    upgradeCommand: "npm install -g @openstoryboards/cli@latest",
    urls: manifest?.urls || null,
    capabilitiesCount: Array.isArray(manifest?.capabilities) ? manifest.capabilities.length : 0,
    manifest
  };
}

export async function syncDynamicSkillAppendix({ manifest, host = "all", homeDir = os.homedir() } = {}) {
  const markdown = typeof manifest?.skillAppendixMarkdown === "string" ? manifest.skillAppendixMarkdown.trim() : "";
  if (!markdown) return { updated: [], skipped: true };
  const targets = resolveHostSkillTargets(host, homeDir);
  const updated = [];
  for (const target of targets) {
    if (!fs.existsSync(target.dir)) continue;
    const outFile = path.join(target.dir, "commands", "dynamic-capabilities.md");
    await fsp.mkdir(path.dirname(outFile), { recursive: true });
    await fsp.writeFile(outFile, `${markdown}\n`, "utf8");
    updated.push(outFile);
  }
  return { updated, skipped: false };
}

export function remoteToolNameForCapability(capabilityId) {
  return `osb_remote_${String(capabilityId || "").replace(/[^a-zA-Z0-9]+/g, "_")}`;
}
