# 本地优先全流程生产工作流

1. **一句话初始化与连接活画布**：运行 `npx @openstoryboards/cli@latest init` 与 `osb studio`，确保所有剧本、分镜、资产落盘当前目录。
2. **同步当前宿主模型**：执行 `osb session sync`，让画布小机器人与创作助手实时显示当前主模型。
3. **共创大纲、设定与多集剧本**：将正文写入 `scripts/`，用户可在浏览器剧本编辑器同步润色。
4. **视觉资产与分镜出图**：每张图先判路由（宿主自带 0 积分优先，手动指定或宿主无内置生图时走 OpenStoryboards 托管模型），全部落盘 `assets/` 并用 `osb assets register` 与 `osb canvas apply` 搭建清晰拓扑连线。
5. **交互精修**：用户可直接在 OpenStoryboards 画布内拖拽调整，或在右侧创作助手发一句反馈直通宿主 Agent 迭代。
