# OpenStoryboards CLI & MCP（`@openstoryboards/cli`）

**让每一个 AI Agent 拥有本机优先的无限分镜画布、实时剧本工作室与多模态制片管线 —— 直接使用你自己的 AI 订阅。**

[English README](./README.md) · [飞书指南（中文）](https://my.feishu.cn/docx/LcKudLzjSoLtUexJO9mcLNvunNc) · [Feishu Guide (EN)](https://my.feishu.cn/docx/MlsBdyxalovhzwxdeJ1cGEi0nvg) · [Markdown 指南（中文）](./docs/CLI_GUIDE.zh-CN.md) · [官网体验](https://openstoryboards.com/cli)

---

## 为什么选择 OpenStoryboards CLI？

大多数 AI Agent 只能停留在终端里输出文字和 prompt。装上 **OpenStoryboards CLI（`osb`）** 之后，**Codex**、**Claude Code**、**Antigravity**、**WorkBuddy**、**Pi**、**Trae**、**豆包工作**、**Cursor** 等任意 Agent 都能直接操纵 OpenStoryboards 的全套创作能力——并且**所有剧本、分镜、图片、视频资产都真实保存在你的本机硬盘中**。

### 五大核心能力

1. **本机落盘 + 60fps 浏览器活画布双向协同**
   - 剧本（`scripts/`）、素材（`assets/`）与画布节点图（`.osb/canvas.json`）全部保存在你自己的本地目录。
   - 运行 `osb studio open` 即可在浏览器打开 `https://openstoryboards.com/project` 并配对本机桥（`127.0.0.1:4789`）：一边实时观看像素小机器人替你搭建画布、连线与出图，一边随时亲自拖拽卡片、改节点、在剧本编辑器中精修对白。
2. **线上未完项目无缝拉回本机续写**
   - 在网页端做到一半的项目，一条 `osb pull <projectId>` 即可将剧本与画布状态拉回本机，直接交给你的本地 Agent 继续推进。
3. **自带订阅模型实时镜像**
   - 你在 Codex、Claude Code、Antigravity、WorkBuddy 或 Pi 中选择哪款模型，OpenStoryboards 创作助手与画布里的**全部小机器人 SubAgent** 都会实时同步显示。
   - 中途切换到任意模型（包括 OpenStoryboards 未内置的模型），前端与画布都会毫秒级原样同步。
4. **宿主自带生图模型 0 积分优先**
   - 接入具备原生生图能力的 Agent 时，默认优先调用宿主自带生图模型系列（**0 积分**），出图直接写入本地硬盘并自动挂载到画布：
     - **Codex** → 优先自带 **Image 系列模型**（**0 积分**）
     - **Antigravity** → 优先自带 **Nano Banana 系列模型**（**0 积分**）
     - **豆包工作 / Trae** → 优先自带 **Seedream 系列** / 内置生图模型（**0 积分**）
     - **Pi（自配 API）** → 优先用户自配图片 API（**0 积分**）
     - **Claude Code / 其他无原生生图宿主** → 自动路由至 OpenStoryboards 托管模型（按需计费）
   - 任何时候在画布下拉框手动选择 OpenStoryboards 托管模型，或明确要求 Agent 指定某款托管模型，都会按需调用并回写本机。
5. **创作助手一站式双向直通**
   - 接入后既可在 Codex / Claude Code / Antigravity / WorkBuddy 窗口操作，也可以直接在 OpenStoryboards 右侧**创作助手**发消息——等同于直接发给该 Agent 的 GUI/CLI，无需来回切窗。

---

## 一句话快速开始

把下面这一句话直接发给 **Codex**、**Claude Code**、**Antigravity**、**WorkBuddy** 或其他任意 Agent：

```text
请帮我安装 OpenStoryboards CLI 并完成登录：npx @openstoryboards/cli@latest init
```

### 或在终端一条命令完成接入

```bash
# 1. 自动安装 Skill、同步最新动态能力并完成浏览器 PKCE 登录
npx @openstoryboards/cli@latest init

# 2. 打开本机实时活画布
osb studio
```

---

## 宿主能力与计费矩阵

| 接入宿主 | 主模型显示（实时镜像） | 默认生图路由 | 宿主原生生图是否扣积分 | 创作助手一站式直通 |
| --- | --- | --- | --- | --- |
| **Codex** | 实时镜像 Codex 当前模型 | 优先 Codex 自带 Image 系列模型 | **0 积分** | 原生 CLI 桥接 + 实时收件箱 |
| **Claude Code** | 实时镜像 Claude 当前模型 | OpenStoryboards 托管模型 | 按需计费 | 原生 CLI 桥接 + 实时收件箱 |
| **Antigravity** | 实时镜像 Antigravity 当前模型 | 优先 Antigravity 自带 Nano Banana 系列 | **0 积分** | 实时收件箱 + 活画布同步 |
| **WorkBuddy** | 实时镜像 WorkBuddy 当前模型 | 宿主原生优先 / OpenStoryboards 托管 | 原生 **0 积分** | 实时收件箱 + 活画布同步 |
| **豆包工作 / Trae** | 实时镜像宿主当前模型 | 优先 Seedream 系列 / 自带生图模型 | **0 积分** | 实时收件箱 + 活画布同步 |
| **Pi / 自配 API** | 实时镜像任意自定义模型 | 优先用户自配图片 API | **0 积分** | 原生 CLI 桥接 + 实时收件箱 |

---

## MCP 接入配置

### 方式一：本地 `stdio` MCP（推荐：完整支持本机落盘与活画布）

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

### 方式二：云端 Streamable HTTP MCP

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

## 安全与隐私保障

- **零依赖纯开源客户端**：`@openstoryboards/cli` 仅依赖 Node.js 22+ 原生能力，不夹带第三方闭源二进制或后台遥测。
- **本机桥仅监听回环地址**：本地服务固定绑定 `127.0.0.1`，所有写操作必须经由一次性配对令牌换取会话密钥。
- **可随时撤销的最小权限令牌**：`osb login` 采用 OAuth 2.1 PKCE（`S256`），本机凭据以 `0600` 权限保存；随时可执行 `osb logout` 或在网页端账号设置中一键吊销。
- **文件完全归属用户**：项目脚本、分镜与素材始终落盘于你的本机目录，只有你主动同步或调用云端模型时才与云端交互。

---

## 更多文档

- [OpenStoryboards CLI 飞书完整图文指南（简体中文）](https://my.feishu.cn/docx/LcKudLzjSoLtUexJO9mcLNvunNc)
- [OpenStoryboards CLI Illustrated Guide (English · Feishu/Lark)](https://my.feishu.cn/docx/MlsBdyxalovhzwxdeJ1cGEi0nvg)
- [OpenStoryboards CLI 完整使用指南（中文 · 含 6 套实战工作流与 FAQ）](./docs/CLI_GUIDE.zh-CN.md)
- [Complete CLI & MCP Guide (English)](./docs/CLI_GUIDE.en.md)
- [官网交互体验页](https://openstoryboards.com/cli)
- 开源协议：[MIT](./LICENSE)
