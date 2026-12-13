import os from "node:os";
import path from "node:path";

export const CLI_VERSION = "1.1.1";
export const DEFAULT_ORIGIN = process.env.OSB_ORIGIN || "https://openstoryboards.com";
export const DEFAULT_BRIDGE_HOST = "127.0.0.1";
export const DEFAULT_BRIDGE_PORT = Number(process.env.OSB_BRIDGE_PORT || 4789);
export const CONFIG_DIR = process.env.OSB_CONFIG_DIR || path.join(os.homedir(), ".openstoryboards");

export const EXIT_CODES = Object.freeze({
  OK: 0,
  GENERAL_ERROR: 1,
  USAGE_ERROR: 2,
  AUTH_REQUIRED: 3,
  TASK_FAILED: 4,
  CANCELLED: 5,
  TIMEOUT: 6,
  INSUFFICIENT_CREDITS: 7,
  SAFETY_BLOCKED: 8,
  VERSION_CONFLICT: 9,
  BRIDGE_UNAVAILABLE: 10
});

/* 各宿主 Agent 能力画像：优先使用宿主自带图片模型系列或用户自定义 API（0 积分），无内置生图时回退 OpenStoryboards 托管模型。 */
export const HOST_AGENT_PROFILES = Object.freeze({
  codex: Object.freeze({
    id: "codex",
    displayName: "Codex",
    hasNativeImageModel: true,
    nativeImageModelLabel: "Codex Image Series",
    nativeImageToolHint: "使用 Codex 自带 Image 系列图片模型生图，落盘本机 assets/ 后登记至画布（0 积分）",
    bridgeMode: "rpc-or-exec",
    supportsDirectChatBridge: true
  }),
  "claude-code": Object.freeze({
    id: "claude-code",
    displayName: "Claude Code",
    hasNativeImageModel: false,
    nativeImageModelLabel: null,
    nativeImageToolHint: "Claude Code 无内置图片模型，自动使用 OpenStoryboards 托管图片模型（按需计费）",
    bridgeMode: "stream-json",
    supportsDirectChatBridge: true
  }),
  antigravity: Object.freeze({
    id: "antigravity",
    displayName: "Antigravity",
    hasNativeImageModel: true,
    nativeImageModelLabel: "Nano Banana Series",
    nativeImageToolHint: "使用 Antigravity 自带 Nano Banana 系列模型生图，落盘本机 assets/ 后登记至画布（0 积分）",
    bridgeMode: "antigravity-or-inbox",
    supportsDirectChatBridge: true
  }),
  workbuddy: Object.freeze({
    id: "workbuddy",
    displayName: "WorkBuddy",
    hasNativeImageModel: false,
    nativeImageModelLabel: null,
    nativeImageToolHint: "默认使用 OpenStoryboards 托管模型；若当前工作空间已配置自定义图片工具，可优先使用本机工具",
    bridgeMode: "inbox-relay",
    supportsDirectChatBridge: true
  }),
  pi: Object.freeze({
    id: "pi",
    displayName: "Pi",
    hasNativeImageModel: true,
    nativeImageModelLabel: "Pi Custom API",
    nativeImageToolHint: "优先使用用户在 Pi 中自行配置的文本与图片模型 API（0 积分）",
    bridgeMode: "pi-rpc",
    supportsDirectChatBridge: true
  }),
  trae: Object.freeze({
    id: "trae",
    displayName: "Trae",
    hasNativeImageModel: true,
    nativeImageModelLabel: "Trae Image Series",
    nativeImageToolHint: "优先使用 Trae 自带图片模型生图落盘本机（0 积分）",
    bridgeMode: "inbox-relay",
    supportsDirectChatBridge: true
  }),
  doubao: Object.freeze({
    id: "doubao",
    displayName: "豆包工作",
    hasNativeImageModel: true,
    nativeImageModelLabel: "Seedream Series",
    nativeImageToolHint: "优先使用豆包工作自带 Seedream 系列图片模型生图落盘本机（0 积分）",
    bridgeMode: "inbox-relay",
    supportsDirectChatBridge: true
  }),
  other: Object.freeze({
    id: "other",
    displayName: "Agent",
    hasNativeImageModel: false,
    nativeImageModelLabel: null,
    nativeImageToolHint: "若宿主自带生图能力优先用宿主自带（0 积分），否则使用 OpenStoryboards 托管模型",
    bridgeMode: "inbox-relay",
    supportsDirectChatBridge: true
  })
});

export function getHostProfile(rawHost) {
  const key = String(rawHost || "other")
    .trim()
    .toLowerCase();
  return HOST_AGENT_PROFILES[key] || HOST_AGENT_PROFILES.other;
}

export function detectHostFromEnvironment(env = process.env) {
  if (env.OSB_HOST_AGENT) return getHostProfile(env.OSB_HOST_AGENT).id;
  if (env.CODEX_THREAD_ID || env.CODEX_SANDBOX || env.CODEX_CI || env.CODEX_HOME) return "codex";
  if (env.CLAUDECODE || env.CLAUDE_CODE_ENTRYPOINT || env.ANTHROPIC_CLAUDE_CODE) return "claude-code";
  if (env.ANTIGRAVITY_SESSION || env.ORCA_AGY_SESSION || env.AGY_CONVERSATION_ID) return "antigravity";
  if (env.WORKBUDDY_SESSION || env.CODEBUDDY_SESSION) return "workbuddy";
  if (env.PI_AGENT_DIR || env.PI_SESSION_ID) return "pi";
  if (env.TRAE_SESSION || env.TRAE_IDE) return "trae";
  if (env.DOUBAO_WORK_SESSION) return "doubao";
  return "other";
}

export const ALLOWED_CANVAS_ACTIONS = Object.freeze([
  "update_node",
  "create_node",
  "delete_node",
  "connect_nodes",
  "disconnect_nodes",
  "duplicate_node",
  "split_grid",
  "auto_layout",
  "focus_nodes",
  "trigger_generate",
  "design_character_voice",
  "handoff_agent"
]);
