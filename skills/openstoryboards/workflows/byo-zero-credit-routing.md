# 自带订阅与 0 积分原生生图路由协议

- **Codex**：主模型实时跟随 Codex 当前所选任意模型；图片默认优先使用 Codex 自带 **Image 系列模型**（0 积分），用户手动选择 OpenStoryboards 托管模型时按需计费。
- **Antigravity**：主模型实时跟随 Antigravity 当前所选任意模型；图片默认优先使用 Antigravity 自带 **Nano Banana 系列模型**（0 积分），除非用户手选或点名其他 OpenStoryboards 图片模型。
- **豆包工作 / Trae**：默认优先调用豆包工作自带 **Seedream 系列模型** / Trae 自带图片模型（0 积分）。
- **Pi**：默认优先使用用户在 Pi 中配置的自有模型 API（0 积分）。
- **Claude Code 等无内置生图宿主**：自动回退 OpenStoryboards 托管图片/视频/音频模型（按透明积分报价计费，产物同样落盘本机）。
