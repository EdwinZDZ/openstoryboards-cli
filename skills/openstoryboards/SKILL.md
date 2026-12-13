---
name: openstoryboards
description: "用 OpenStoryboards CLI 与本地活画布完成多集剧本、资产设定、镜头级分镜与音视频创作：文件保存在用户本机，画布实时同步像素助手操作，模型实时跟随宿主选择，宿主自带图片模型系列默认 0 积分优先。"
metadata:
  display_name: OpenStoryboards
  display_description: 本地优先 AI 影视共创工作室 CLI 与活画布技能：支持 Codex、Claude Code、Antigravity、WorkBuddy、Pi 等全宿主，0 积分优先调用宿主自带生图并同步 OpenStoryboards 无限画布。
---

# OpenStoryboards CLI Skill

本 Skill 将你的 AI Agent 接入 OpenStoryboards 本地优先创作工作室：**终端当大脑，浏览器画布当监视器与精修台，全部文件保存在用户电脑本地。**

<HARD-GATE>
1. **全部文件落盘用户本机**：新建剧本、分镜、设定与图片/视频/音频资产，一律写入当前工作目录（`scripts/`、`assets/`、`.osb/canvas.json`），或通过 `osb project pull <id>` 将线上进行到一半的云端项目拉回本机继续创作。
2. **宿主模型即时镜像**：开始任务或检测到模型切换时，运行 `osb session sync --model "<当前模型名>"`（或调 MCP `osb_host_sync_model`），让浏览器画布与全部像素小机器人即时同步显示当前模型（含 OpenStoryboards 未内置的任意模型）。
3. **宿主自带生图 0 积分优先**：生图前先查 `osb image route --json`（或 MCP `osb_media_route`）：
   - **Codex** → 优先使用 Codex 自带 Image 系列图片模型（0 积分）生成后落盘 `assets/` 并执行 `osb assets register`。
   - **Antigravity** → 优先使用 Antigravity 自带 Nano Banana 系列模型（0 积分）生成后落盘并登记。
   - **豆包工作 / Trae / Pi 自定义 API** → 优先使用豆包工作 Seedream 系列、Trae 自带图片模型或你在 Pi 中自配的图片模型 API（0 积分）。
   - **Claude Code 等无内置生图宿主** → 自动调用 OpenStoryboards 托管图片模型（按需计费，结果自动下载落盘本机）。
   - **手动覆盖**：仅当用户在画布手动选择或明确点名 OpenStoryboards 托管模型时，才走托管生图并按需计费。
4. **活画布联动**：长任务或可视化编排建议启动 `osb studio` 打开浏览器实时画布，并通过 `osb canvas apply` / MCP `osb_canvas_apply` 实时呈现操作过程，同时允许用户随时在浏览器手动拖拽画布与修改剧本。
5. **渐进式查参**：查命令与 Schema 时先用 `osb tools list --json` 与 `osb tools describe <name> --json`，按需查阅本 Skill 下 `commands/` 与 `workflows/`。
</HARD-GATE>

## 快速路由

| 用户意图 | 执行入口 | 参考文档 |
|---|---|---|
| 首次一句话接入、登录、打开本机活画布 | `npx @openstoryboards/cli@latest init` → `osb studio` | [auth-and-studio.md](commands/auth-and-studio.md) |
| 新建项目、写剧本、拆多集、继续线上项目 | `osb project init\|pull` → `osb script write` | [project-and-script.md](commands/project-and-script.md) |
| 角色/场景/道具生图、画布连线排版 | `osb image route` → 宿主生图 / `osb image generate` → `osb assets register` → `osb canvas apply` | [canvas-and-media.md](commands/canvas-and-media.md) |
| 切换宿主模型、配置 Pi 自定义 API、接入创作助手直通 | `osb session sync` / `osb mcp serve` | [models-and-bridge.md](commands/models-and-bridge.md) |
| 完整短剧 / 漫剧 / 广告片本地全流程生产 | 按阶段编排并实时回写画布 | [local-first-production.md](workflows/local-first-production.md) |
| 线上进行到一半的项目接回本机续写 | `osb project list` → `osb project pull <id>` → `osb studio` | [cloud-continuation.md](workflows/cloud-continuation.md) |
