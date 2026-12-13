/* 媒体生成智能路由策略：
 * - Codex → 优先 GPT Image 2.6（0 OSB 积分）
 * - Antigravity → 优先 Nano Banana（0 OSB 积分）
 * - 豆包工作 / Trae → 优先各自内置图片模型（0 OSB 积分）
 * - Pi（配置了自有模型 API）→ 优先 Pi 自定义模型（0 OSB 积分）
 * - Claude Code 等无内置图片模型的宿主 → 自动走 OpenStoryboards 托管图片模型（消耗 OSB 积分）
 * - 任何宿主下，只要用户手动在画布选择或显式指定 OSB 模型（如 --model osb-flux-3 / --provider osb）→ 走 OSB 托管模型（消耗 OSB 积分） */

const EXPLICIT_OSB_MODEL_PREFIX = /^osb-/i;

export function resolveImageRouting({ hostSnapshot, requestedModel = null, forceProvider = null, userExplicitlyRequestedOsb = false } = {}) {
  const host = hostSnapshot || {
    hostAgent: "other",
    hostDisplayName: "Agent",
    hasNativeImageModel: false,
    nativeImageModelLabel: null,
    customApiProviders: []
  };

  const reqModel = String(requestedModel || "").trim();
  const provider = String(forceProvider || "").trim().toLowerCase();

  // 1. 用户显式选择或要求 OSB 模型
  const isExplicitOsb =
    provider === "osb" ||
    provider === "cloud" ||
    userExplicitlyRequestedOsb === true ||
    EXPLICIT_OSB_MODEL_PREFIX.test(reqModel) ||
    /^(flux|seedream|qwen-image|nano-banana-3|nano-banana-2\.1|nano-banana-pro)/i.test(reqModel);

  if (isExplicitOsb) {
    return {
      route: "osb-cloud",
      billingSource: "osb_credits",
      consumesOsbCredits: true,
      modelId: reqModel || "osb-nano-banana-3",
      modelLabel: reqModel || "Nano Banana 3 (OSB)",
      reason: "用户手动选择或显式指定了 OpenStoryboards 托管模型，按 OSB 积分计费并自动落盘本机。"
    };
  }

  // 2. 用户显式指定宿主自有模型，或未指定模型且当前宿主具备自带生图 / Pi 自定义 API
  if (host.hostAgent === "pi" && (host.customApiProviders?.length > 0 || host.hasNativeImageModel)) {
    return {
      route: "host-custom-api",
      billingSource: "user_custom_api",
      consumesOsbCredits: false,
      modelId: reqModel || host.nativeImageModelLabel || "pi-custom-image",
      modelLabel: reqModel || host.nativeImageModelLabel || "Pi Custom API",
      hostAgent: "pi",
      reason: "检测到 Pi 已配置用户自有模型 API，优先调用用户自有接口生成并落盘本机（0 OSB 积分）。"
    };
  }

  if (host.hasNativeImageModel && host.nativeImageModelLabel) {
    return {
      route: "host-native",
      billingSource: "host_native",
      consumesOsbCredits: false,
      modelId: `host:${host.hostAgent}:native-image`,
      modelLabel: `${host.nativeImageModelLabel} (${host.hostDisplayName})`,
      nativeModelName: host.nativeImageModelLabel,
      hostAgent: host.hostAgent,
      reason: `优先使用 ${host.hostDisplayName} 自带的 ${host.nativeImageModelLabel} 生成资产并落盘本机（0 OSB 积分）。`
    };
  }

  // 3. 无内置图片模型的宿主（如 Claude Code）默认走 OSB 托管模型
  return {
    route: "osb-cloud",
    billingSource: "osb_credits",
    consumesOsbCredits: true,
    modelId: reqModel || "osb-nano-banana-3",
    modelLabel: reqModel || "Nano Banana 3",
    reason: `${host.hostDisplayName || "当前宿主"}无内置图片模型，自动调用 OpenStoryboards 托管模型生成并落盘本机（消耗 OSB 积分）。`
  };
}
