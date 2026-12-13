# OpenStoryboards CLI & MCP (`@openstoryboards/cli`)

**Give every AI Agent a local-first infinite storyboard canvas, live screenplay studio, and multimodal production pipeline — powered by your own AI subscription.**

[中文说明 (README.zh-CN.md)](./README.zh-CN.md) · [Complete CLI Guide (EN)](./docs/CLI_GUIDE.en.md) · [Feishu Guide (EN)](https://my.feishu.cn/docx/MlsBdyxalovhzwxdeJ1cGEi0nvg) · [飞书指南 (中文)](https://my.feishu.cn/docx/LcKudLzjSoLtUexJO9mcLNvunNc) · [Website](https://openstoryboards.com/cli)

---

## Why OpenStoryboards CLI?

Most creative AI agents stop at outputting raw text prompts into a chat terminal. **OpenStoryboards CLI (`osb`)** connects **Codex**, **Claude Code**, **Antigravity**, **WorkBuddy**, **Pi**, **Trae**, **Doubao Work**, **Cursor**, and any MCP-compatible agent directly to OpenStoryboards' real-time visual canvas and script studio — while keeping **100% of your scripts, storyboards, images, and videos stored locally on your own disk**.

### Five Core Differentiators

1. **Local-First File Ownership + 60fps Live Web Canvas**
   - Every screenplay (`scripts/`), generated image/video (`assets/`), and node graph (`.osb/canvas.json`) lives in your local project folder.
   - Run `osb studio open` to open `https://openstoryboards.com/project` paired to your local bridge (`127.0.0.1:4789`). Watch pixel sub-agents animate across your canvas in real time as your Agent builds shots — and step in anytime to drag cards, draw connections, or edit the screenplay yourself.
2. **Seamless Cloud Project Continuation**
   - Started a series or commercial on `openstoryboards.com`? Run `osb pull <projectId>` to sync scripts, storyboard units, and assets onto your local drive and keep producing seamlessly with your own Agent.
3. **Bring Your Own Subscription — Live Model Mirroring**
   - Whichever model you select in Codex, Claude Code, Antigravity, WorkBuddy, or Pi is mirrored instantaneously across OpenStoryboards Creative Assistant and **every canvas pixel sub-agent**—even custom or unlisted models.
4. **Zero-Credit Host-Native Image Priority**
   - Agents with built-in image generators automatically use their native model series first at **0 OpenStoryboards credits**, saving outputs directly to your local folder and mounting them onto the canvas:
     - **Codex** → Built-in **Image series** (**0 credits**)
     - **Antigravity** → Built-in **Nano Banana series** (**0 credits**)
     - **Doubao Work / Trae** → Built-in **Seedream series** / native image models (**0 credits**)
     - **Pi (User API)** → User-configured API image models (**0 credits**)
     - **Claude Code / Other** → Seamlessly routes to OpenStoryboards hosted models (pay as used)
   - Need an OpenStoryboards hosted storyboard tool (Character Turnaround, 3×3 Grid, Upscale, Outpaint, Video)? Pick it manually in the canvas dropdown or ask your Agent anytime.
5. **One-Stop Bidirectional Creative Assistant**
   - Chat inside OpenStoryboards' built-in Creative Assistant drawer and your message is delivered straight to your connected Agent's GUI/CLI — no window-switching required.

---

## Quick Start (One Sentence for Your Agent)

Copy and paste this single line into **Codex**, **Claude Code**, **Antigravity**, **WorkBuddy**, or any other AI agent:

```text
Install OpenStoryboards CLI and sign me in: npx @openstoryboards/cli@latest init
```

### Or Run Directly in Terminal

```bash
# 1. Install skills, sync dynamic capabilities, and sign in via browser PKCE
npx @openstoryboards/cli@latest init

# 2. Open the local-first live canvas in your browser
osb studio
```

---

## Supported Hosts & Routing Matrix

| Host Agent | Main LLM (Mirrored Live) | Default Image Generation | Credits for Native Images | Bidirectional Creative Assistant |
| --- | --- | --- | --- | --- |
| **Codex** | Live Codex model | Codex Image series | **0 credits** | Native CLI bridge + Inbox relay |
| **Claude Code** | Live Claude model | OpenStoryboards hosted models | Pay as used | Native CLI bridge + Inbox relay |
| **Antigravity** | Live Antigravity model | Antigravity Nano Banana series | **0 credits** | Inbox relay + Live canvas sync |
| **WorkBuddy** | Live WorkBuddy model | Host native (if enabled) / Hosted | **0 credits** when native | Inbox relay + Live canvas sync |
| **Doubao Work / Trae** | Live host model | Seedream series / Native image | **0 credits** | Inbox relay + Live canvas sync |
| **Pi / Custom API** | Any user API model verbatim | User API image model | **0 credits** | Native CLI bridge + Inbox relay |

---

## MCP Configuration (`stdio` & Streamable HTTP)

### Option A: Local `stdio` MCP Server (Recommended — Full Local-First Disk + Live Canvas)

Add this to your Agent's MCP config (`~/.codex/config.toml`, `.mcp.json`, Claude Desktop, Antigravity, WorkBuddy, or Cursor):

```json
{
  "mcpServers": {
    "openstoryboards": {
      "command": "osb",
      "args": ["mcp", "serve", "--host", "codex"]
    }
  }
}
```

### Option B: Remote Streamable HTTP MCP Endpoint

```json
{
  "mcpServers": {
    "openstoryboards-cloud": {
      "url": "https://openstoryboards.com/api/mcp",
      "headers": {
        "Authorization": "Bearer osb_cli_<your-token>"
      }
    }
  }
}
```

---

## Essential CLI Commands

| Category | Command | Purpose |
| --- | --- | --- |
| **Auth & Status** | `osb login` / `osb status` / `osb logout` | Browser PKCE OAuth login, inspect active user & host, revoke local credentials |
| **Studio & Live Canvas** | `osb init` / `osb pull <projectId>` / `osb studio open` | Create local project, pull cloud project to continue locally, launch live bridge & browser canvas |
| **Scripts & Files** | `osb script list\|read\|write` | CAS-safe read/write of local screenplay & outline files (`scripts/*.md`) |
| **Canvas & Assets** | `osb canvas state\|apply` / `osb asset mount` | Inspect node graph, apply validated canvas action batches, mount local images/videos onto canvas |
| **Models & Media** | `osb session model\|sync` / `osb image route\|generate` | Inspect mirrored host model, resolve 0-credit native vs hosted routing, run cloud media jobs |
| **Schema Discovery** | `osb tools list\|describe <name>\|schema` | Runtime JSON-Schema introspection for zero-hallucination Agent tool calls |
| **Skills & MCP** | `osb skill install --all` / `osb mcp serve` | Install Agent skills (`SKILL.md`) or start stdio MCP server |

---

## Security & Privacy Architecture

- **Zero Secrets in Repo**: `@openstoryboards/cli` is a pure, zero-dependency, open-source client SDK speaking exclusively over OpenStoryboards' documented public API (`/api/cli/*`) and local loopback bridge (`127.0.0.1`).
- **Loopback-Only Local Bridge**: The local bridge binds strictly to `127.0.0.1` and requires a short-lived one-time pairing token (`pair`) exchanged for a session token (`x-osb-bridge-token`) before accepting browser writes.
- **Scoped Revocable Tokens**: `osb login` uses OAuth 2.1 PKCE (`S256`) and issues prefixed `osb_cli_*` tokens stored with `0600` permissions in `~/.config/openstoryboards/credentials.json`. Revoke anytime via `osb logout` or your OpenStoryboards account settings.
- **Local File Sovereignty**: Files created in your workspace stay on your computer unless you explicitly run `osb push` or request an OpenStoryboards cloud model job.

---

## Documentation & Community

- [OpenStoryboards CLI Illustrated Guide — English (Feishu/Lark)](https://my.feishu.cn/docx/MlsBdyxalovhzwxdeJ1cGEi0nvg)
- [OpenStoryboards CLI Illustrated Guide — 中文版 (飞书文档)](https://my.feishu.cn/docx/LcKudLzjSoLtUexJO9mcLNvunNc)
- [Complete CLI & MCP User Guide (Markdown · EN)](./docs/CLI_GUIDE.en.md)
- [OpenStoryboards CLI 完整使用指南（Markdown · 中文）](./docs/CLI_GUIDE.zh-CN.md)
- [Official Landing Page & Interactive Playground](https://openstoryboards.com/cli)
- License: [MIT](./LICENSE)
