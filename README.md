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
   - Connected via Codex using `GPT 6.2 sol`? OpenStoryboards Creative Assistant and **every canvas pixel sub-agent** mirror `GPT 6.2 sol` live. Switch models mid-session — even to custom or unlisted models like `Minimax` — and the canvas updates instantaneously.
4. **Zero-Credit Host-Native Image Priority**
   - Agents with built-in image generators automatically use their native model first at **0 OSB credits**, saving outputs directly to your local folder and mounting them onto the canvas:
     - **Codex** → `GPT Image 2.6` (**0 OSB credits**)
     - **Antigravity** → `Nano Banana` (**0 OSB credits**)
     - **Trae / Doubao Work** → Native host image model (**0 OSB credits**)
     - **Pi (User API)** → User-configured API image model (**0 OSB credits**)
     - **Claude Code / Other** → Seamlessly routes to OpenStoryboards hosted models (standard OSB credits)
   - Need an OSB-hosted storyboard tool (Character Turnaround, 3×3 Grid, Upscale, Outpaint, Video)? Pick it manually in the canvas dropdown or ask your Agent anytime.
5. **One-Stop Bidirectional Creative Assistant**
   - Chat inside OpenStoryboards' built-in Creative Assistant drawer and your message is delivered straight to your connected Agent's GUI/CLI — no window-switching required.

---

## Quick Start (One Sentence for Your Agent)

Copy and paste this into **Codex**, **Claude Code**, **Antigravity**, **WorkBuddy**, or any other AI coding/creative Agent:

```text
Please install and configure OpenStoryboards CLI (`@openstoryboards/cli`) on this computer:
1. Run `npm install -g @openstoryboards/cli` (or use `npx @openstoryboards/cli`).
2. Run `osb skill install --all` to install the official OpenStoryboards Skill and MCP definitions.
3. Run `osb login` and guide me to click Approve in the browser window.
4. Initialize a local studio directory and open the live canvas with `osb studio open`.
Let me know once everything is ready to create.
```

### Or Install Manually in 30 Seconds

```bash
# 1. Install globally (requires Node.js 22+)
npm install -g @openstoryboards/cli

# 2. Authenticate with your OpenStoryboards account (PKCE loopback OAuth)
osb login

# 3. Install progressive Skills for Codex / Claude Code / Antigravity / WorkBuddy / Cursor
osb skill install --all

# 4. Initialize a local project and open the live 60fps canvas in your browser
osb init --title "Neon Rain Episode 1" --host codex
osb studio open
```

---

## Supported Hosts & Routing Matrix

| Host Agent | Main LLM (Mirrored Live) | Default Image Generation | OSB Credits for Native Images | Bidirectional Creative Assistant |
| --- | --- | --- | --- | --- |
| **Codex** | Live Codex model (e.g. `GPT 6.2 sol`) | Codex `GPT Image 2.6` | **0 credits** | Native CLI bridge + Inbox relay |
| **Claude Code** | Live Claude model | OSB hosted image models | Standard OSB credits | Native CLI bridge + Inbox relay |
| **Antigravity** | Live Antigravity model | Antigravity `Nano Banana` | **0 credits** | Inbox relay + Live canvas sync |
| **WorkBuddy** | Live WorkBuddy model | Host native (if enabled) / OSB | **0 credits** when native | Inbox relay + Live canvas sync |
| **Trae / Doubao Work** | Live host model | Built-in host image model | **0 credits** | Inbox relay + Live canvas sync |
| **Pi / Custom API** | User API model (incl. `Minimax`, etc.) | User API image model | **0 credits** | Native CLI bridge + Inbox relay |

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
| **Models & Media** | `osb model list\|current\|set` / `osb media route\|image\|video` | Inspect mirrored host model, resolve 0-credit native vs OSB routing, run cloud media jobs |
| **Schema Discovery** | `osb tools list\|describe <name>\|schema` | Runtime JSON-Schema introspection for zero-hallucination Agent tool calls |
| **Skills & MCP** | `osb skill install --all` / `osb mcp serve` | Install Agent skills (`SKILL.md`) or start stdio MCP server |

---

## Security & Privacy Architecture

- **Zero Secrets in Repo**: `@openstoryboards/cli` is a pure, zero-dependency, open-source client SDK speaking exclusively over OpenStoryboards' documented public API (`/api/cli/*`) and local loopback bridge (`127.0.0.1`).
- **Loopback-Only Local Bridge**: The local bridge binds strictly to `127.0.0.1` and requires a short-lived one-time pairing token (`pair`) exchanged for a session token (`x-osb-bridge-token`) before accepting browser writes.
- **Scoped Revocable Tokens**: `osb login` uses OAuth 2.1 PKCE (`S256`) and issues prefixed `osb_cli_*` tokens stored with `0600` permissions in `~/.config/openstoryboards/credentials.json`. Revoke anytime via `osb logout` or your OpenStoryboards account settings.
- **Local File Sovereignty**: Files created in your workspace stay on your computer unless you explicitly run `osb push` or request an OSB cloud model job.

---

## Documentation & Community

- [OpenStoryboards CLI Illustrated Guide — English (Feishu/Lark)](https://my.feishu.cn/docx/MlsBdyxalovhzwxdeJ1cGEi0nvg)
- [OpenStoryboards CLI Illustrated Guide — 中文版 (飞书文档)](https://my.feishu.cn/docx/LcKudLzjSoLtUexJO9mcLNvunNc)
- [Complete CLI & MCP User Guide (Markdown · EN)](./docs/CLI_GUIDE.en.md)
- [OpenStoryboards CLI 完整使用指南（Markdown · 中文）](./docs/CLI_GUIDE.zh-CN.md)
- [Official Landing Page & Interactive Playground](https://openstoryboards.com/cli)
- License: [MIT](./LICENSE)
