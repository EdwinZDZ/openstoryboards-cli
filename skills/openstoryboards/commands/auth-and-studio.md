# 认证、本机桥与活画布（Auth & Studio）

## 1. 浏览器回环登录（PKCE，无需手动粘贴密钥）

```bash
osb login --json
osb account --json
osb credits --json
```

凭据仅以 `0600` 权限保存在 `~/.openstoryboards/credentials.json`，可随时在命令行 `osb logout` 或 OpenStoryboards 网页设置中一键吊销。

## 2. 启动本机活画布守护桥

```bash
osb studio . --host codex --json
```

启动后本机监听 `127.0.0.1:4789`（自动避开端口冲突），并在浏览器中打开带一次性配对令牌的 OpenStoryboards 实时画布。所有文件读写与媒体资产直接落盘在当前目录。
