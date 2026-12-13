/* 渐进式工具与命令 Schema 发现（严格预算控制，不向 Agent 上下文倾倒全量 Schema）：
 * - list <= 16 KiB，仅返回分类与单行摘要
 * - describe <tool> <= 32 KiB，返回精简入参与关键约束
 * - schema <tool> 返回完整 JSON Schema */
export const PUBLIC_TOOL_CATALOG = Object.freeze([
  {
    name: "osb_workspace_state",
    category: "workspace",
    summary: "读取当前本机项目目录、剧本清单、画布图谱、已连宿主模型与默认生图路由策略。",
    inputSchema: { type: "object", properties: {}, additionalProperties: false }
  },
  {
    name: "osb_script_write",
    category: "script",
    summary: "在用户本机 scripts/ 写入或更新大纲、剧本、分镜文档（自带 CAS 版本历史），并实时同步浏览器编辑器。",
    inputSchema: {
      type: "object",
      required: ["name", "content"],
      properties: {
        name: { type: "string", description: "文件名，例如 ep01-剧本.md" },
        content: { type: "string", description: "完整 Markdown 或中文剧本正文" },
        category: { type: "string", enum: ["outline", "setting", "script", "storyboard"] },
        episodeNumbers: { type: "array", items: { type: "integer" } },
        expectedVersion: { type: "integer" }
      },
      additionalProperties: false
    }
  },
  {
    name: "osb_canvas_apply",
    category: "canvas",
    summary: "向本机画布应用批量动作（建卡、更新、连线、排版、聚焦），实时驱动浏览器 60fps 像素机器人演示。",
    inputSchema: {
      type: "object",
      required: ["actions"],
      properties: {
        summary: { type: "string", description: "本批画布操作简述" },
        actions: {
          type: "array",
          items: {
            type: "object",
            required: ["type"],
            properties: {
              type: {
                type: "string",
                enum: ["create_node", "update_node", "delete_node", "connect_nodes", "disconnect_nodes", "auto_layout", "focus_nodes"]
              },
              nodeId: { type: "string" },
              kind: { type: "string", enum: ["image", "video", "text", "audio"] },
              title: { type: "string" },
              prompt: { type: "string" },
              fromNodeId: { type: "string" },
              toNodeId: { type: "string" }
            }
          }
        }
      },
      additionalProperties: false
    }
  },
  {
    name: "osb_asset_register",
    category: "assets",
    summary: "将宿主自带模型（0 积分）或本机生成的图片/视频/音频落盘至 assets/ 并即时挂载到浏览器活画布。",
    inputSchema: {
      type: "object",
      required: ["sourcePath"],
      properties: {
        sourcePath: { type: "string", description: "本机已生成媒体文件绝对或相对路径" },
        category: { type: "string", enum: ["characters", "scenes", "props", "shots", "videos", "audio"] },
        entityName: { type: "string" },
        prompt: { type: "string" },
        modelLabel: { type: "string", description: "例如 GPT Image 2.6 (Codex) 或 Nano Banana (Antigravity)" },
        billingSource: { type: "string", enum: ["host_native", "user_custom_api", "osb_credits"] },
        nodeId: { type: "string" }
      },
      additionalProperties: false
    }
  },
  {
    name: "osb_media_route",
    category: "media",
    summary: "判定本次生图应走宿主自带（0 OSB 积分）还是 OpenStoryboards 托管模型（消耗 OSB 积分）。",
    inputSchema: {
      type: "object",
      properties: {
        model: { type: "string", description: "用户显式点名的模型（省略则自动优先宿主原生 0 积分）" },
        provider: { type: "string", enum: ["auto", "host", "osb"] }
      },
      additionalProperties: false
    }
  },
  {
    name: "osb_host_sync_model",
    category: "host",
    summary: "向画布与全部像素小机器人实时同步当前宿主 Agent 与模型名（支持 OSB 未收录的任意模型如 Minimax）。",
    inputSchema: {
      type: "object",
      required: ["model"],
      properties: {
        hostAgent: { type: "string" },
        model: { type: "string", description: "当前主模型展示名，如 GPT 6.2 sol、Minimax" },
        nativeImageModel: { type: "string" }
      },
      additionalProperties: false
    }
  },
  {
    name: "osb_project_pull_cloud",
    category: "project",
    summary: "将线上 OpenStoryboards 进行到一半的项目完整拉取至本机目录继续创作。",
    inputSchema: {
      type: "object",
      required: ["projectId"],
      properties: { projectId: { type: "string" } },
      additionalProperties: false
    }
  },
  {
    name: "osb_bridge_next_message",
    category: "bridge",
    summary: "等待来自浏览器 OpenStoryboards 创作助手的下一条用户消息或画布小机器人指令（零切窗双向直通）。",
    inputSchema: {
      type: "object",
      properties: { timeoutMs: { type: "integer", minimum: 500, maximum: 60000 } },
      additionalProperties: false
    }
  },
  {
    name: "osb_bridge_reply",
    category: "bridge",
    summary: "向浏览器 OpenStoryboards 创作助手回传流式回复、终态结论与画布动作。",
    inputSchema: {
      type: "object",
      required: ["turnId"],
      properties: {
        turnId: { type: "string" },
        delta: { type: "string" },
        finalText: { type: "string" },
        done: { type: "boolean" },
        hostModel: { type: "string" },
        canvasActions: { type: "array", items: { type: "object" } }
      },
      additionalProperties: false
    }
  }
]);

export function listToolCatalog(category = null) {
  const categories = [...new Set(PUBLIC_TOOL_CATALOG.map((item) => item.category))].sort();
  const filtered = category ? PUBLIC_TOOL_CATALOG.filter((item) => item.category === category) : PUBLIC_TOOL_CATALOG;
  return {
    schemaVersion: 1,
    categories,
    tools: filtered.map(({ name, category: cat, summary }) => ({ name, category: cat, summary })),
    next: {
      describe: "osb tools describe <name>",
      schema: "osb tools schema <name>"
    }
  };
}

export function describeTool(name) {
  const found = PUBLIC_TOOL_CATALOG.find((item) => item.name === name);
  if (!found) return null;
  return {
    name: found.name,
    category: found.category,
    summary: found.summary,
    required: found.inputSchema.required || [],
    fields: Object.fromEntries(
      Object.entries(found.inputSchema.properties || {}).map(([key, spec]) => [
        key,
        { type: spec.type, ...(spec.enum ? { enum: spec.enum } : {}), ...(spec.description ? { description: spec.description } : {}) }
      ])
    )
  };
}

export function fullToolSchema(name) {
  return PUBLIC_TOOL_CATALOG.find((item) => item.name === name) || null;
}
