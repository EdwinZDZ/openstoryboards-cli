/* 反逆向与零内部信息泄漏守卫测试：
 * 扫描整个 openstoryboards-cli 公开开源仓库的每一个文件，确保绝不包含任何 OSB 后端源码路径、
 * 上游供应商/网关域名、内部计费倍率、密钥变量名或历史旧项目名。 */
import assert from "node:assert/strict";
import fsp from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(fileURLToPath(new URL("..", import.meta.url)));

const FORBIDDEN_PATTERNS = [
  { name: "legacy project name", re: /openprompt/i },
  { name: "upstream gateway", re: /(?:^|[^a-z])tu-?zi(?:[^a-z]|$)/i },
  { name: "internal client file", re: /deepseek-client/i },
  { name: "internal server path", re: /src\/server\// },
  { name: "internal pricing file", re: /billing-reference-prices|billing_catalog_versions/i },
  { name: "internal secrets", re: /DATABASE_URL|AUTH_ACCESS_TOKEN_SECRET|OPENPROMPT_API_TOKEN/ },
  { name: "internal infra", re: /wrangler\.toml|ActiveSession|ProjectResourceTask|BillingRecoveryRegistry|neondatabase/i },
  { name: "internal cost fields", re: /supplierPriceId|upstreamModel|quota_per_unit|costYuan/i }
];

async function listAllFiles(dir, out = []) {
  const entries = await fsp.readdir(dir, { withFileTypes: true });
  for (const entry of entries) {
    if (entry.name === ".git" || entry.name === "node_modules") continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      await listAllFiles(full, out);
    } else {
      out.push(full);
    }
  }
  return out;
}

test("openstoryboards-cli 全部文件严格通过反逆向零内部信息泄漏审计", async () => {
  const files = await listAllFiles(ROOT);
  assert.ok(files.length >= 15, "应扫描到完整 CLI 仓库文件");
  const selfPath = fileURLToPath(import.meta.url);
  for (const file of files) {
    if (file === selfPath) continue;
    const rel = path.relative(ROOT, file);
    const content = await fsp.readFile(file, "utf8");
    for (const rule of FORBIDDEN_PATTERNS) {
      assert.doesNotMatch(content, rule.re, `${rel} 触发禁止规则 [${rule.name}]`);
    }
  }
});
