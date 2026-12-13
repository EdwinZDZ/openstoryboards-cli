# BYO 0 积分原生生图路由协议

- **Codex**：主模型实时跟随 Codex 设置（如 `GPT 6.2 sol` / `Minimax`）；图片默认优先使用 Codex 内置 `GPT Image 2.6`（0 OSB 积分），手动选择 OSB 模型时消耗 OSB 积分。
- **Antigravity**：主模型实时跟随 Antigravity 选择；图片默认优先使用 Antigravity 内置 `Nano Banana`（0 OSB 积分），除非用户手选或点名其他 OSB 图片模型。
- **豆包工作 / Trae**：默认优先调用其内置图片模型（0 OSB 积分）。
- **Pi**：默认优先使用用户在 Pi 中配置的自有模型 API（0 OSB 积分）。
- **Claude Code 等无内置生图宿主**：自动回退 OpenStoryboards 托管图片/视频/音频模型（按透明积分报价计费，产物同样落盘本机）。
