# OpenStoryboards CLI 完整使用指南：让每个 AI Agent 驾驭你的本机优先无限分镜画布

> **一句话定位**：用你自己的 AI Agent 订阅（Codex / Claude Code / Antigravity / WorkBuddy / Pi / Trae / 豆包工作等），以 **本机文件优先 + 60fps 浏览器活画布 + 宿主自带生图 0 积分优先 + 创作助手双向直通** 的方式，驱动 OpenStoryboards 的全部剧本、分镜、画布与视频制片能力。
>
> - 官方体验页：https://openstoryboards.com/cli
> - 飞书在线图文指南（简体中文）：https://my.feishu.cn/docx/LcKudLzjSoLtUexJO9mcLNvunNc
> - 飞书在线图文指南（English）：https://my.feishu.cn/docx/MlsBdyxalovhzwxdeJ1cGEi0nvg
> - 开源 CLI 仓库：https://github.com/EdwinZDZ/openstoryboards-cli（安装命令：`npm install -g @openstoryboards/cli`）
> - 适用环境：macOS / Linux / Windows（Node.js 22+）

---

## 一、这会改变什么？

你的 AI Agent 已经很擅长写大纲、拆剧本、控节奏、改 prompt，但它往往缺少一个真正的**生产级可视画布与分镜制片工作台**——要么只吐出一堆无法追踪的纯文本，要么把你的所有素材锁在封闭云端里，还要为已经买过的 AI 订阅再付一遍重复算力费。

**OpenStoryboards CLI（`osb`）** 彻底打通了这四件事：

1. **本机落盘，文件完全属于你**：所有剧本（`scripts/`）、分镜与画布节点（`.osb/canvas.json`）、生成图片与视频（`assets/`）全部直接保存在你的电脑目录中，随时可进 Git、可拖进剪映 / Premiere / DaVinci，或交给本地脚本批量处理。
2. **看着 Agent 操作活画布，也能随时亲自上手**：执行 `osb studio open` 后，浏览器打开 `https://openstoryboards.com/project` 并秒连本机桥（`127.0.0.1:4789`）。你可以一边实时看着像素小机器人 SubAgent 在画布上飞舞建卡、连线、出图，一边随时自己拖动卡片、调整节点、在剧本编辑器里直接精修台词——两边毫秒级双向同步。
3. **自带订阅模型实时镜像，宿主原生生图 0 积分优先**：
   - 当你用 Codex 且主模型是 `GPT 6.2 sol` 时，OpenStoryboards 创作助手和画布里的**所有小机器人 SubAgent** 都会实时同步显示 `GPT 6.2 sol`；中途切成 `Minimax` 或任何 OSB 目录外模型，画布也会立即原样同步显示。
   - 当宿主自带生图模型时——例如 **Codex 的 `GPT Image 2.6`**、**Antigravity 的 `Nano Banana`**、**Trae / 豆包工作自带生图**、或 **Pi 用户自配图片 API**——默认优先使用宿主自带生图（**0 OpenStoryboards 积分**），出图自动保存本机并上画布；而 **Claude Code** 等无自带生图的宿主，或当你手动在画布选择 OSB 托管模型 / 指定 Agent 使用某款 OSB 模型时，无缝调用 OSB 托管生图与专业工具（三视图、九宫格、高清超分、视频生成等）。
4. **创作助手一站式双向直通，无需来回切窗**：接入后，你在 OpenStoryboards 网页右侧「创作助手」发出的消息，等同于直接发给当前接入 Agent 的 GUI / CLI。线上做到一半的项目，也能用 `osb pull <projectId>` 拉回本机继续做。

---

## 二、一句话开始（复制给你的 Agent 自动安装）

你不需要背诵任何命令行参数。把下面这段话直接发给 **Codex**、**Claude Code**、**Antigravity**、**WorkBuddy** 或其他任意 Agent：

```text
帮我在这台电脑上配置 OpenStoryboards CLI，让你可以直接操作我的本机剧本、无限分镜画布和多模态资产：
1. 安装 CLI：执行 `npm install -g @openstoryboards/cli`（若无全局权限可用 `npx @openstoryboards/cli`）。
2. 安装配套 Skill 与 MCP 配置：执行 `osb skill install --all`。
3. 登录账号：执行 `osb login`，在弹出的浏览器页面里让我点击“允许授权”。
4. 在当前目录初始化一个本机项目（`osb init`），并执行 `osb studio open` 打开实时活画布。
就绪后告诉我，我们马上开始创作。
```

### 按宿主快速对照

| 你正在使用的宿主 | 推荐接入方式 | 主模型镜像 | 生图默认策略 |
| --- | --- | --- | --- |
| **Codex** | `osb skill install --target codex` + `osb mcp serve --host codex` | 自动监听 `~/.codex/config.toml` | 优先 Codex `GPT Image 2.6`（**0 积分**） |
| **Claude Code** | `osb skill install --target claude` + `osb mcp serve --host claude` | 自动监听 `~/.claude/settings.json` | 默认 OpenStoryboards 托管模型（正常计费） |
| **Antigravity** | `osb skill install --target antigravity` + `osb mcp serve --host antigravity` | 实时镜像当前模型 | 优先 Antigravity `Nano Banana`（**0 积分**） |
| **WorkBuddy** | `osb skill install --target workbuddy` + `osb mcp serve --host workbuddy` | 实时镜像当前模型 | 宿主原生优先（**0 积分**）/ OSB 托管 |
| **其他（Pi / Trae / 豆包工作 / Cursor）** | `osb skill install --all` + `osb mcp serve --host <name>` | 原样透传任意模型名（如 `Minimax`） | Pi 自配 API、Trae/豆包原生优先（**0 积分**） |

> 💡 **手动更新当前模型展示**：如果某宿主把当前模型保存在非标准路径，Agent 或你随时可执行 `osb model set "Minimax" --host pi`，浏览器画布与所有小机器人会在 1 秒内完成同步刷新。

---

## 三、谁最适合使用 OpenStoryboards CLI？

### 1. 已经在用 OpenStoryboards 画布，但想把重复体力活交给 Agent 的创作者
当你推进一部 10 集以上短剧或一支商业广告片时，手动维护几十个剧本段、角色三视图、场景设定、分镜参考图与视频节点非常耗时。接入 CLI 后，让 Agent 一口气帮你完成**目录整理、角色表落地、画布分组、批量建卡、连线与失败排查**，你只专注在浏览器活画布里审核画面、微调镜头与亲自润色台词。

### 2. 已经有 Codex / Claude Code / Antigravity / WorkBuddy 订阅的 AI 超级用户
你已经为顶级 Agent 订阅付过费，习惯在熟悉的 Agent 里维护自己的叙事 Skill、分镜规则和本地素材库。OpenStoryboards CLI 不强迫你迁移工作流，而是把**可视化无限分镜画布、专业剧本编辑器、云端特种影视模型（三视图 / 九宫格 / 扩图 / 视频生成）**变成你现有 Agent 的原生手脚，同时保留你原有订阅的 0 积分原生生图优势。

### 3. 需要本地文件合规、版本控制与后期无缝衔接的团队与工作室
因为所有脚本、资产和 `.osb/canvas.json` 图谱都落在本地目录，团队可以直接用 Git 管理剧本与画布版本，把 `assets/` 直接挂载进本地剪辑工程，同时在浏览器端随时打开活画布做实时评审。

---

## 四、六大实战工作流（直接复制发给 Agent 就能跑）

完成登录并打开 `osb studio open` 后，下面 6 套实战指令可以直接复制给你的 Agent 执行。

### 实战 1：30 秒产品广告片复刻（本机落盘 + 活画布实时编排）

```text
我会提供一段参考广告视频路径和一张产品本机图片路径。
请用 OpenStoryboards CLI 在本机新建一个广告片项目，完成 30 秒产品广告片策划与活画布搭建：
1. 先拆解参考视频的节奏、镜头景别、转场、产品露出时机与情绪曲线，写成 `scripts/01_brief.md`；
2. 把产品替换成我提供的产品图，不照搬原视频品牌元素；
3. 通过 `osb canvas apply` 在画布中建立分组：输入参考区、脚本分镜区、产品关键帧区、视频生产区；
4. 生图前先执行 `osb media route`：若当前宿主自带 0 积分生图模型优先用宿主生图并 `osb asset mount` 挂载上画布，我若指定 OSB 专业工具再调 OSB 模型；
5. 先搭好全部画布节点与依赖关系，我在浏览器活画布里验收并手动微调后，再进入视频生成；
6. 最后给我本机目录清单、关键镜头摘要与可继续编辑的活画布地址。
```

### 实战 2：短剧第 1 集全流程制片（剧本编辑器 + 角色三视图 + 分镜画布）

```text
请用 OpenStoryboards CLI 在本机创建一个短剧第 1 集项目，主题是：
“一个被全公司忽视的实习生，突然发现自己能看到每个人今天会撒的第一个谎。”
要求：
1. 在 `scripts/outline.md` 写入 60-90 秒单集方案（开场钩子、主角目标、阻力、反转、结尾钩子）；
2. 在 `scripts/ep01_script.md` 写出完整可拍摄剧本与 8 个分镜 Unit（包含景别、人物动作、情绪、对白、预计时长）；
3. 在活画布中依次创建大纲卡片、主角与对手角色设定卡片、主场景设定卡片以及 8 个分镜 Unit 的图像与视频节点并完成连线；
4. 主角三视图如需严格一致性，可调用 OSB 固定工具 `character_turnaround`；普通概念分镜优先走我当前宿主的 0 积分生图模型；
5. 如果某个节点生成失败，不要重做整张画布，只定位失败节点并给出最小重试方案；
6. 全程保持本机文件与浏览器活画布同步，让我随时可以在右侧剧本编辑器里直接改台词。
```

### 实战 3：线上做到一半的云端项目，拉回本机继续创作

```text
我在 OpenStoryboards 网页端已经做了一半项目，项目 ID 是：<粘贴你的 projectId>。
请用 OpenStoryboards CLI 完成无缝接管：
1. 执行 `osb pull <projectId>` 将云端剧本、画布节点和现有素材拉回当前本机目录；
2. 启动 `osb studio open` 打开本机优先的实时活画布，并告诉我项目目前进行到哪一步、缺少哪些关键镜头或角色参考图；
3. 接下来所有新增的分镜脚本和素材都保存在本机目录，并在画布里实时呈现给我确认；
4. 如果我确认需要回传云端备份，我再让你执行 `osb push`。
```

### 实战 4：多参考图角色一致性双人对话镜头

```text
我本机有三张参考图：`./refs/role_a.png`（角色 A 正面）、`./refs/role_b.png`（角色 B 正面）、`./refs/room.png`（室内场景）。
请用 OpenStoryboards CLI 完成一段 10 秒双人对话镜头制作：
1. 用 `osb asset mount` 将三张本地参考图挂载到画布并清晰命名；
2. 创建一个文本参考节点说明三张图的对应身份与空间方位；
3. 生成关键帧首尾帧并创建视频节点，明确写出每张参考图用途：角色 A 站在门口犹豫，角色 B 坐桌边抬头看她，停顿两秒后角色 A 走进房间；
4. 严格约束不混淆双人面孔、不漂移室内空间方向；
5. 完成后展示参考图引用顺序、生成结果与本机输出路径。
```

### 实战 5：已有画布深度诊断与最小成本修复

```text
请先对当前项目画布做一次只读诊断，不要立刻重新生成消耗积分：
1. 执行 `osb canvas state` 与 `osb script list`，列出所有分组、节点状态和剧本文件；
2. 标出空节点、失败节点、缺失上游参考图或 prompt 未写明参考图用途的视频节点；
3. 判断问题属于：素材缺失、引用顺序错位、prompt 模糊、模型能力边界还是临时网络波动；
4. 给出最小补救清单（只修需要改的节点），等我在画布或创作助手里回复确认后再执行。
```

### 实战 6：结合自定义 Skill 的八阶段专业制片流水线

你可以把自己的剧本 Skill、分镜 Skill、摄影语言 Skill 与 `openstoryboards` Skill 组合使用：
- **阶段 1–3（剧本与分镜）**：用你的叙事 Skill 产出三版方向 → 确认后写成 `scripts/ep01.md` → 拆为 6–10 个分镜 Unit；
- **阶段 4–5（视觉资产与 Prompt）**：建立主角、场景、关键道具设定并写入画布资产区；
- **阶段 6–7（0 积分优先出图 + OSB 特种精修）**：常规关键帧由宿主原生生图 0 积分批量落盘并上画布，需要多视图一致、局部精修或图生视频时自动衔接 OSB 托管模型；
- **阶段 8（活画布人工微调 + 创作助手质检）**：你在浏览器活画布直接拖拽调整镜头顺序、在剧本编辑器改台词，并在右侧创作助手发一句“按我刚改好的第 4 场台词重出 4 号镜头”，Agent 立即精准局部更新。

---

## 五、核心命令速查表

| 场景 | 命令示例 | 说明 |
| --- | --- | --- |
| 登录与验权 | `osb login` / `osb status` / `osb logout` | 浏览器 PKCE 授权、检查当前账号与宿主、注销并清除本机凭据 |
| 初始化与拉取云端项目 | `osb init --title "项目名" --host codex` / `osb pull <projectId>` | 初始化本机工作室目录；拉取线上未完项目回本机续写 |
| 打开实时活画布 | `osb studio open` | 启动 `127.0.0.1:4789` 本机桥，自动携带一次性配对令牌打开浏览器活画布 |
| 读写本机剧本 | `osb script list` / `osb script read <path>` / `osb script write <path> --file ...` | 支持 CAS 乐观锁版本校验，防止人与 Agent 并发覆盖 |
| 操纵画布与挂载资产 | `osb canvas state` / `osb canvas apply --file actions.json` / `osb asset mount ./shot1.png` | 读取图谱、执行经校验的动作批、把本机图片/视频直接上画布 |
| 模型镜像与生图路由 | `osb model current` / `osb model set "Minimax"` / `osb media route` | 查看或强制同步当前宿主模型；决策 0 积分原生生图 vs OSB 托管模型 |
| 运行时自发现 Schema | `osb tools list` / `osb tools describe <name>` / `osb tools schema` | 输出完整 JSON Schema，大幅降低 Agent 调参幻觉 |
| MCP 与 Skill 安装 | `osb mcp serve --host codex` / `osb skill install --all` | 启动本地 stdio MCP 服务；一键为各宿主安装渐进式 Skill |

---

## 六、常见问题（FAQ）

### 1. 我需要懂命令行吗？
**完全不需要。** CLI 是给 AI Agent 用的执行接口。你只需要把上面的「一句话安装指令」发给你的 Agent，在弹出的浏览器窗口点一次「允许授权」，之后全程用自然语言对话或直接在浏览器画布里拖拽点击即可。

### 2. 为什么 Codex / Antigravity / Trae / 豆包工作 / Pi 生图不扣 OpenStoryboards 积分？
当你使用这些自带原生生图能力（或自配 API）的宿主时，OpenStoryboards CLI 的路由层会默认让宿主先用自己的能力生图（如 Codex `GPT Image 2.6`、Antigravity `Nano Banana`），直接保存到你的本地 `assets/` 并用 `osb asset mount` 上画布——整个过程**不调用 OpenStoryboards 云端生图接口，因此消耗 0 积分**。只有当你主动在画布下拉框切换为 OSB 托管模型，或明确对 Agent 说“用 OSB 某模型生成”时，才按标准计费调用 OSB 托管模型。

### 3. 我中途在 Codex / Pi 里换了模型（比如换成 `Minimax`），画布会跟着变吗？
**会，而且不需要刷新页面。** 本机桥内置了模型状态监听器，一旦检测到宿主配置文件或会话模型变化，会立即通过 WebSocket 推送 `host.model_changed` 事件：右侧创作助手顶栏与画布里**所有小机器人 SubAgent** 的模型标签会立刻同步为最新名称（包括 OSB 目录外模型名，如 `Minimax`）。

### 4. 在 OpenStoryboards 浏览器里的「创作助手」发消息，和在 Codex / Claude Code 里发消息有什么区别？
当页面连接上你的本机桥后，**两者完全等价**。你在浏览器创作助手里输入的自然语言、框选的画布卡片引用、点选的小机器人指令，都会通过本机桥直达你已接入的宿主 Agent，并将回复、本机文件写入与画布动作实时回流到浏览器中，让你无需在终端和浏览器之间频繁切窗。

### 5. 浏览器首次连接 `127.0.0.1` 弹出「允许访问本地网络设备」安全吗？
**安全且必需。** 这是现代浏览器（Chrome / Edge / Arc）对 HTTPS 网页连接本机 `127.0.0.1` 服务的标准保护机制。OpenStoryboards 本机桥仅绑定本机回环地址，不对外网暴露端口，且所有控制接口必须通过一次性配对令牌验证。

### 6. 本机创作的文件会偷偷上传云端吗？
**不会。** 所有剧本、分镜、画布图谱与本机生成资产默认只保存在你的本地项目文件夹里；只有当你明确执行云端同步（`osb push`）或主动调用 OSB 云端生图/视频模型时，才传输必要请求数据。

### 7. 如何取消登录、解除绑定并彻底收回 Agent 权限？
直接对你的 Agent 说「退出 OpenStoryboards 登录并吊销本机授权」，或在终端执行：
```bash
osb logout
```
你也可以随时在 OpenStoryboards 网页端「账号设置 → CLI 授权令牌」中一键撤销任意设备的 `osb_cli_*` 令牌，撤销立即生效。

---

## 七、更新日志

### v1.0.0（2026-12）
- 发布零依赖 `@openstoryboards/cli`（二进制 `osb`）与开放源代码仓库。
- 首发本机优先无限画布引擎与 `127.0.0.1:4789` 实时桥接守护进程，支持 60fps 像素小机器人同步动画、本机文件落盘与 `osb pull` 云端项目续写。
- 首发自带订阅模型实时镜像（支持任意自定义模型原样透传）与宿主自带生图 0 积分路由引擎（Codex `GPT Image 2.6` / Antigravity `Nano Banana` / Trae & 豆包 / Pi 自配 API）。
- 首发双向创作助手桥接，支持在浏览器 OSB 创作助手内一站式驱动本地 Agent。
- 首发 `osb mcp serve`（stdio MCP）与云端 `/api/mcp`（Streamable HTTP MCP），并内置渐进式 `SKILL.md` 及 Codex / Claude / Cursor Plugin 清单。

<!-- osb:dynamic-sync:start -->
### 实时同步契约快照（`v1.1.0` · 契约 `2026-12-13.2`）

- **服务端动态能力清单**：`https://openstoryboards.com/api/cli/manifest`（执行 `osb update`、`osb skill update` 或启动 `osb mcp serve` 自动拉取，新增能力无需升级 CLI 即可调用）
- **当前开放画布动作原语**：`update_node`、`create_node`、`delete_node`、`connect_nodes`、`disconnect_nodes`、`duplicate_node`、`split_grid`、`auto_layout`、`focus_nodes`、`trigger_generate`、`design_character_voice`、`handoff_agent`

#### 动态可调用服务端能力（`osb invoke <id>` / MCP `osb_remote_*`）
- `projects.list`（0 OSB 积分）：查看当前登录账号下的 OpenStoryboards 项目列表，用于发现并拉回云端未完项目继续本地创作。
- `projects.bundle`（0 OSB 积分）：读取云端项目元数据、剧本文件与画布状态，支持线上做到一半的项目无缝拉回本机继续。
- `models.catalog`（0 OSB 积分）：实时获取 OpenStoryboards 当前开放的图片、视频、音频模型及固定画布工具公开规格与预估积分。
- `canvas.apply`（0 OSB 积分）：按统一画布动作协议批量执行建卡、改提示词、连线、排版、聚焦与触发生成。
- `media.image`（按需消耗 OSB 积分）：按需调用 OpenStoryboards 托管图片模型或固定画布工具（如角色四视图、九宫格、扩图）；宿主具备 0 积分原生生图时仅在用户明确指定时调用。
- `media.video`（按需消耗 OSB 积分）：基于分镜提示词与参考图生成视频镜头并返回可下载到本地硬盘的媒体资产。
- `media.audio`（按需消耗 OSB 积分）：为角色对白或场景氛围生成高质量音频资产并挂载画布。

#### 版本更新日志
- **v1.1.0**（2026-12-13）：新增服务端动态能力清单（/api/cli/manifest）、`osb invoke` 零发版远端能力直调、`osb update` / `osb skill update` 版本与技能自动同步，以及三端文档（官网 `/cli`、GitHub 开源仓库、飞书使用指南）联动防漂移发布机制。
- **v1.0.0**（2026-12-13）：首发零依赖开源 CLI（`@openstoryboards/cli`）、本机优先 60fps 活画布守护桥（`127.0.0.1:4789`）、云端未完项目拉回续写（`osb pull`）、自带订阅模型实时镜像、宿主自带生图 0 积分优先路由、创作助手一站式双向直通与 stdio / Streamable HTTP MCP。
<!-- osb:dynamic-sync:end -->
