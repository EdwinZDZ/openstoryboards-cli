# 画布编排与 0 积分优先媒体路由

## 1. 先查路由决策（宿主自带 0 积分优先）

```bash
osb image route --host codex --json
osb image route --host antigravity --json
osb image route --host claude-code --json
```

- 当返回 `consumesOsbCredits: false` 时：直接调用宿主自身图片生成工具（Codex `GPT Image 2.6` / Antigravity `Nano Banana` / 豆包 / Trae / Pi 自定义 API），将成品保存至本机后登记入画布：

```bash
osb assets register ./generated-hero.png --category characters --entity "林岚" --model "GPT Image 2.6 (Codex)" --billing host_native --json
```

- 当用户明确指定 OSB 模型（如 `--model osb-flux-3`、`--model osb-nano-banana-3`）或宿主无内置生图时：

```bash
osb image models --json
osb image generate "雨夜霓虹街头的女主特写" --model osb-nano-banana-3 --ratio 16:9 --resolution 2k --dry-run --json
```

## 2. 实时操控画布节点与连线

```bash
osb canvas get --json
osb canvas apply --actions '[{"type":"create_node","kind":"image","title":"主角设定图"},{"type":"auto_layout"}]' --json
```
