import fs from "node:fs";
import fsp from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const PACKAGE_ROOT = path.resolve(fileURLToPath(new URL("..", import.meta.url)));

export function bundledSkillDir() {
  return path.join(PACKAGE_ROOT, "skills", "openstoryboards");
}

export function resolveHostSkillTargets(host = "all", homeDir = os.homedir()) {
  const all = [
    { host: "universal", dir: path.join(homeDir, ".agents", "skills", "openstoryboards") },
    { host: "codex", dir: path.join(homeDir, ".codex", "skills", "openstoryboards") },
    { host: "claude-code", dir: path.join(homeDir, ".claude", "skills", "openstoryboards") }
  ];
  const want = String(host || "all").toLowerCase();
  if (want === "all") return all;
  if (want === "codex") return [all[1], all[0]];
  if (want === "claude-code" || want === "claude") return [all[2], all[0]];
  return [all[0]];
}

async function copyDirClean(src, dest) {
  await fsp.rm(dest, { recursive: true, force: true });
  await fsp.mkdir(path.dirname(dest), { recursive: true });
  await fsp.cp(src, dest, { recursive: true });
}

export async function installBundledSkills({ host = "all", homeDir = os.homedir() } = {}) {
  const src = bundledSkillDir();
  if (!fs.existsSync(src)) {
    throw new Error(`未找到随包 Skill 目录：${src}`);
  }
  const targets = resolveHostSkillTargets(host, homeDir);
  const installed = [];
  for (const target of targets) {
    await copyDirClean(src, target.dir);
    installed.push(target);
  }
  return { source: src, installed };
}
