import fs from "node:fs";
import fsp from "node:fs/promises";
import path from "node:path";
import { CONFIG_DIR } from "./constants.mjs";

export function credentialsPath(configDir = CONFIG_DIR) {
  return path.join(configDir, "credentials.json");
}

export async function readCredentials(configDir = CONFIG_DIR) {
  const file = credentialsPath(configDir);
  try {
    const raw = await fsp.readFile(file, "utf8");
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || !parsed.accessToken) return null;
    return parsed;
  } catch {
    return null;
  }
}

export async function writeCredentials(payload, configDir = CONFIG_DIR) {
  await fsp.mkdir(configDir, { recursive: true, mode: 0o700 });
  const file = credentialsPath(configDir);
  const tmp = `${file}.${process.pid}.tmp`;
  const data = JSON.stringify(
    {
      version: 1,
      origin: payload.origin,
      accessToken: payload.accessToken,
      tokenId: payload.tokenId || null,
      tokenPrefix: payload.tokenPrefix || String(payload.accessToken || "").slice(0, 16),
      expiresAt: payload.expiresAt || null,
      hostAgent: payload.hostAgent || "other",
      deviceLabel: payload.deviceLabel || null,
      scopes: Array.isArray(payload.scopes) ? payload.scopes : [],
      account: payload.account || null,
      savedAt: new Date().toISOString()
    },
    null,
    2
  );
  await fsp.writeFile(tmp, data, { mode: 0o600 });
  await fsp.rename(tmp, file);
  try {
    fs.chmodSync(file, 0o600);
  } catch {
    // Windows 忽略 POSIX chmod
  }
  return file;
}

export async function clearCredentials(configDir = CONFIG_DIR) {
  const file = credentialsPath(configDir);
  try {
    await fsp.unlink(file);
    return true;
  } catch {
    return false;
  }
}

export function sanitizeCredentialsSummary(creds) {
  if (!creds) return { loggedIn: false };
  return {
    loggedIn: true,
    origin: creds.origin,
    tokenId: creds.tokenId,
    tokenPrefix: creds.tokenPrefix,
    expiresAt: creds.expiresAt,
    hostAgent: creds.hostAgent,
    deviceLabel: creds.deviceLabel,
    scopes: creds.scopes,
    account: creds.account,
    credentialStore: "file"
  };
}
