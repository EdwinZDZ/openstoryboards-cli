# 项目、剧本与线上项目续写

## 初始化本机项目

```bash
osb project init "雨夜电台" --style "胶片写实、冷暖霓虹对比" --json
```

## 拉取线上进行到一半的项目到本机续写

```bash
osb project list --json
osb project pull <projectId> --dir ./my-drama --json
osb studio ./my-drama
```

## 读写剧本与分镜（自带本地 CAS 版本历史）

```bash
osb script list --json
osb script write "ep01-剧本.md" --category script --content "# 第一集..." --json
osb script read "ep01-剧本.md" --json
```

所有修改立即写入 `scripts/` 目录并保留 `.osb/revisions/` 版本快照，浏览器剧本编辑器即时同步，用户在网页手动改稿也会即时写回同一个本地文件。
