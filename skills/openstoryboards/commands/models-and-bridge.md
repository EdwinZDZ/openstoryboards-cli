# 模型实时同步与创作助手双向直通

## 实时同步宿主模型到画布与全部小机器人

```bash
osb session model --json
osb session sync --host codex --model "<当前模型名>" --json
```

无论你在宿主中切换到哪款模型（包括 OpenStoryboards 未内置的模型），都会原样实时同步到画布与所有像素小机器人。

## 通过 stdio MCP 接入创作助手双向直通

在 Codex / Claude Code / Antigravity / WorkBuddy / Pi / Cursor 中添加 stdio MCP：

```json
{
  "mcpServers": {
    "openstoryboards": {
      "command": "osb",
      "args": ["mcp", "serve"]
    }
  }
}
```

接入后，用户在浏览器 OpenStoryboards 右侧「创作助手」发出的消息、画布选中卡片引用以及小机器人指令，都将直接转发到当前宿主会话并流式回传结果，无需来回切换窗口。
