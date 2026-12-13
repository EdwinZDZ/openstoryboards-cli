# 线上项目接回本机续写工作流

1. 执行 `osb login` 确保与网页端为同一 OpenStoryboards 账号。
2. 执行 `osb project list --json` 找到线上进行到一半的项目 `projectId`。
3. 执行 `osb project pull <projectId> --dir ./<project-slug> --json`，将线上剧本、分镜、画布拓扑与媒体资产完整拉取至本机。
4. 执行 `osb studio ./<project-slug>` 打开活画布，无缝继续创作。
