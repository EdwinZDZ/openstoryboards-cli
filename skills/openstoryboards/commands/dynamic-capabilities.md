# OpenStoryboards 动态能力清单（契约版本 2026-12-13.2）

> 本文件由 `osb update` / `osb skill update` 自动从 `https://openstoryboards.com/api/cli/manifest` 同步，确保产品迭代时你的 Agent 始终感知最新能力。

## 当前支持的画布动作原语（`canvas.apply`）
`update_node`、`create_node`、`delete_node`、`connect_nodes`、`disconnect_nodes`、`duplicate_node`、`split_grid`、`auto_layout`、`focus_nodes`、`trigger_generate`、`design_character_voice`、`handoff_agent`

## 当前开放的专业画布固定工具
`0`、`1`、`2`

## 服务端动态可调用能力（可通过 `osb invoke <id>` 或 MCP `osb.remote.<id>` 直接调用）
- `projects.list`（0 OSB 积分）：查看当前登录账号下的 OpenStoryboards 项目列表，用于发现并拉回云端未完项目继续本地创作。
- `projects.bundle`（0 OSB 积分）：读取云端项目元数据、剧本文件与画布状态，支持线上做到一半的项目无缝拉回本机继续。
- `models.catalog`（0 OSB 积分）：实时获取 OpenStoryboards 当前开放的图片、视频、音频模型及固定画布工具公开规格与预估积分。
- `canvas.apply`（0 OSB 积分）：按统一画布动作协议批量执行建卡、改提示词、连线、排版、聚焦与触发生成。
- `media.image`（按需消耗 OSB 积分）：按需调用 OpenStoryboards 托管图片模型或固定画布工具（如角色四视图、九宫格、扩图）；宿主具备 0 积分原生生图时仅在用户明确指定时调用。
- `media.video`（按需消耗 OSB 积分）：基于分镜提示词与参考图生成视频镜头并返回可下载到本地硬盘的媒体资产。
- `media.audio`（按需消耗 OSB 积分）：为角色对白或场景氛围生成高质量音频资产并挂载画布。

