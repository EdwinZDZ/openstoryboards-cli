# OpenStoryboards CLI Complete Guide: Local-First Infinite Storyboard Canvas for Every AI Agent

> **In one sentence**: Connect your own AI Agent subscription (Codex, Claude Code, Antigravity, WorkBuddy, Pi, Trae, Doubao Work, or any MCP client) to OpenStoryboards with **local-first file ownership, a 60fps live web canvas, zero-credit host-native image priority, and a one-stop bidirectional Creative Assistant**.
>
> - Official Landing Page: https://openstoryboards.com/cli
> - Feishu Illustrated Guide (English): https://my.feishu.cn/docx/MlsBdyxalovhzwxdeJ1cGEi0nvg
> - Feishu Illustrated Guide (简体中文): https://my.feishu.cn/docx/LcKudLzjSoLtUexJO9mcLNvunNc
> - Open-Source CLI Repository: https://github.com/EdwinZDZ/openstoryboards-cli (`npm install -g @openstoryboards/cli`)
> - Requirements: macOS / Linux / Windows with Node.js 22+

---

## 1. What Changes With OpenStoryboards CLI?

Your AI Agent already excels at story ideation, screenplay writing, shot breakdown, and prompt iteration. What it lacks is a **production-grade visual canvas and screenplay studio** that does not trap your files in a remote sandbox or double-charge you for models you already pay for.

**OpenStoryboards CLI (`osb`)** solves four problems at once:

1. **100% Local File Ownership**: Screenplays (`scripts/`), node graphs (`.osb/canvas.json`), and generated media (`assets/`) are saved straight onto your computer. Version them in Git or drop them straight into Premiere, DaVinci Resolve, or CapCut.
2. **Watch Your Agent Build Live — Or Edit Alongside It**: Run `osb studio open` to open `https://openstoryboards.com/project` paired to your loopback bridge (`127.0.0.1:4789`). Watch pixel sub-agents lay out cards and draw dependency wires at 60fps, while remaining free to drag cards, edit nodes, and refine dialogue in the script editor with real-time two-way sync.
3. **BYO Subscription Model Mirroring + Zero-Credit Host-Native Images**:
   - Whatever model your host Agent currently runs — e.g. Codex `GPT 6.2 sol` or a custom model like `Minimax` — is mirrored instantaneously across OpenStoryboards Creative Assistant and **every canvas pixel sub-agent**.
   - Agents with built-in image generation (**Codex `GPT Image 2.6`**, **Antigravity `Nano Banana`**, **Trae / Doubao Work**, **Pi user APIs**) use their native image model first at **0 OpenStoryboards credits**, saving images to disk and mounting them directly onto the canvas. Agents without native image gen (**Claude Code**, etc.) or any explicit user override smoothly use OpenStoryboards hosted models.
4. **One-Stop Bidirectional Creative Assistant + Cloud Continuation**:
   - Chat inside OpenStoryboards' browser Creative Assistant and your prompt goes directly to your connected Agent without switching windows.
   - Pull any half-finished cloud project onto your local disk anytime with `osb pull <projectId>`.

---

## 2. One-Sentence Setup (Paste Into Your Agent)

```text
Please set up OpenStoryboards CLI on this machine so you can work directly with my local screenplays, live infinite storyboard canvas, and media assets:
1. Install the CLI: `npm install -g @openstoryboards/cli`.
2. Install the official Skills and MCP configuration: `osb skill install --all`.
3. Sign in: run `osb login` and let me click Approve in the browser window.
4. Initialize a local project (`osb init`) and open the live canvas (`osb studio open`).
Tell me as soon as we are ready to create.
```

---

## 3. Host Capability & Credit Matrix

| Host Agent | Live Model Mirroring | Default Image Routing | Credits for Native Images | Cloud Continuation |
| --- | --- | --- | --- | --- |
| **Codex** | Auto-watched from `~/.codex/config.toml` | Codex `GPT Image 2.6` | **0 OSB credits** | `osb pull <id>` |
| **Claude Code** | Auto-watched from `~/.claude/settings.json` | OSB hosted models | Standard OSB credits | `osb pull <id>` |
| **Antigravity** | Live mirrored host model | Antigravity `Nano Banana` | **0 OSB credits** | `osb pull <id>` |
| **WorkBuddy** | Live mirrored host model | Host native / OSB hosted | **0 credits** when native | `osb pull <id>` |
| **Trae / Doubao Work** | Live mirrored host model | Host native image model | **0 OSB credits** | `osb pull <id>` |
| **Pi / Custom API** | Any model verbatim (e.g. `Minimax`) | User API image model | **0 OSB credits** | `osb pull <id>` |

---

## 4. Six Production-Ready Recipes

### Recipe 1: 30-Second Commercial Recreation
Ask your Agent to inspect a local reference spot + product image, write `scripts/01_brief.md`, organize the live canvas into Reference / Script / Keyframe / Video zones, generate draft frames using your 0-credit host image model, and pause for your live canvas review before rendering final videos.

### Recipe 2: Episode 1 Short-Drama Production Pipeline
Ask your Agent to draft `scripts/outline.md` and `scripts/ep01_script.md` (6–10 shot units), build linked character, location, and shot cards on the live canvas, use OSB's Character Turnaround tool for locked character sheets, and keep local files synchronized while you polish dialogue in the script editor.

### Recipe 3: Continue a Half-Finished Cloud Project Locally
Run `osb pull <projectId>` followed by `osb studio open`. Your Agent audits existing scripts and storyboard nodes, reports missing assets, and continues production entirely on your local drive.

### Recipe 4: Multi-Reference Character Consistency Dialogue Shot
Mount local character and environment images with `osb asset mount`, create a role-mapping reference card, and generate consistent two-character keyframes and video with explicit per-reference prompt roles.

### Recipe 5: Non-Destructive Canvas Diagnostics & Minimal Repair
Have your Agent run `osb canvas state` first, pinpoint empty/failed/unlinked nodes, diagnose root causes, and present a minimal retry plan before spending any credits.

### Recipe 6: Multi-Skill Studio Workflow
Chain your own writing, cinematography, and QA skills with the official `openstoryboards` Skill. Edit cards visually on the canvas, then message the browser Creative Assistant: *"Re-render Shot 4 using the dialogue edit I just saved in Scene 4."*

---

## 5. Essential Command Reference

- **Auth**: `osb login`, `osb status`, `osb logout`
- **Local Studio**: `osb init --title "..."`, `osb pull <projectId>`, `osb push`, `osb studio open`
- **Scripts (CAS-safe)**: `osb script list`, `osb script read <path>`, `osb script write <path> --file <src>`
- **Canvas & Assets**: `osb canvas state`, `osb canvas apply --file <actions.json>`, `osb asset mount <file>`
- **Models & Routing**: `osb model list`, `osb model current`, `osb model set "<name>"`, `osb media route`
- **Discovery & MCP**: `osb tools list|describe|schema`, `osb mcp serve`, `osb skill install --all`

---

## 6. Frequently Asked Questions

- **Do I need to know CLI commands?** No — the CLI is for your AI Agent. You only run the one-sentence setup and approve browser login once.
- **Why does native image generation cost 0 OSB credits?** Because Codex (`GPT Image 2.6`), Antigravity (`Nano Banana`), Trae/Doubao, and Pi user APIs generate images via your own subscription/API and mount the resulting local file onto the canvas without calling OSB cloud image endpoints.
- **What happens when I switch models mid-session (e.g. to `Minimax`)?** The local bridge immediately broadcasts `host.model_changed` over WebSocket, updating both the Creative Assistant header and every pixel sub-agent on the canvas verbatim.
- **How do I revoke access?** Run `osb logout` locally or revoke any `osb_cli_*` token in your OpenStoryboards Account Settings.

<!-- osb:dynamic-sync:start -->
### Synced Contract Snapshot (`v1.1.0` · Contract `2026-12-13.2`)

- **Dynamic Manifest**: `https://openstoryboards.com/api/cli/manifest` (auto-discovered by `osb update`, `osb skill update`, and `osb mcp serve`)
- **Supported Canvas Action Ops**: `update_node`, `create_node`, `delete_node`, `connect_nodes`, `disconnect_nodes`, `duplicate_node`, `split_grid`, `auto_layout`, `focus_nodes`, `trigger_generate`, `design_character_voice`, `handoff_agent`

#### Dynamic Server Capabilities (`osb invoke <id>` / MCP `osb_remote_*`)
- `projects.list` (0 OSB credits): List projects under your account to inspect or pull cloud projects onto local disk.
- `projects.bundle` (0 OSB credits): Fetch project metadata, scripts, and canvas snapshot to continue an online project locally.
- `models.catalog` (0 OSB credits): Retrieve current public image, video, audio models and fixed canvas tools with public credit quotes.
- `canvas.apply` (0 OSB credits): Apply a validated batch of storyboard canvas actions including node creation, wiring, layout, and generation.
- `media.image` (OSB credits): Invoke OSB hosted image generation or specialized studio tools when explicitly requested or when host lacks native image generation.
- `media.video` (OSB credits): Generate video clips from storyboard prompts and reference frames, ready to download onto local disk.
- `media.audio` (OSB credits): Generate character voice or ambient audio assets and attach them to the canvas.

#### Release Changelog
- **v1.1.0** (2026-12-13): Added server-driven dynamic capability manifest (/api/cli/manifest), zero-upgrade `osb invoke` & MCP dynamic remote tool discovery, `osb update` / `osb skill update`, and unified tri-surface doc sync across /cli, GitHub, and Feishu Guide.
- **v1.0.0** (2026-12-13): Initial release of zero-dependency `@openstoryboards/cli`, 127.0.0.1:4789 live canvas bridge, cloud continuation (`osb pull`), live BYO host model mirroring, 0-credit native image priority, bidirectional Creative Assistant, and stdio / Streamable HTTP MCP.
<!-- osb:dynamic-sync:end -->
