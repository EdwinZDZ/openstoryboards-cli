/* Local-First 项目存储引擎：
 * - 所有剧本、分镜、画布图谱、图片/视频/音频资产及版本历史均保存在用户本机目录
 * - 支持将线上进行到一半的 OpenStoryboards 项目拉取至本机续写，并按需回推云端 */
import crypto from "node:crypto";
import fs from "node:fs";
import fsp from "node:fs/promises";
import path from "node:path";

const TEXT_EXTENSIONS = new Set([".md", ".txt", ".json", ".srt", ".ass", ".csv"]);
const IMAGE_EXTENSIONS = new Set([".png", ".jpg", ".jpeg", ".webp", ".gif", ".svg"]);
const VIDEO_EXTENSIONS = new Set([".mp4", ".mov", ".webm", ".mkv"]);
const AUDIO_EXTENSIONS = new Set([".mp3", ".wav", ".m4a", ".ogg", ".flac", ".aac"]);

const MIME_BY_EXT = Object.freeze({
  ".md": "text/markdown; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".svg": "image/svg+xml",
  ".mp4": "video/mp4",
  ".mov": "video/quicktime",
  ".webm": "video/webm",
  ".mp3": "audio/mpeg",
  ".wav": "audio/wav",
  ".m4a": "audio/mp4",
  ".ogg": "audio/ogg"
});

function slugifyFileName(raw, fallback = "untitled") {
  const clean = String(raw || "")
    .trim()
    .replace(/[\\/:*?"<>|\r\n]/g, "-")
    .replace(/\s+/g, "-")
    .slice(0, 80);
  return clean || fallback;
}

export function mimeTypeForPath(filePath) {
  const ext = path.extname(String(filePath || "")).toLowerCase();
  return MIME_BY_EXT[ext] || "application/octet-stream";
}

export function mediaKindForPath(filePath) {
  const ext = path.extname(String(filePath || "")).toLowerCase();
  if (IMAGE_EXTENSIONS.has(ext)) return "image";
  if (VIDEO_EXTENSIONS.has(ext)) return "video";
  if (AUDIO_EXTENSIONS.has(ext)) return "audio";
  if (TEXT_EXTENSIONS.has(ext)) return "text";
  return "binary";
}

export class LocalWorkspace {
  constructor(rootDir) {
    this.rootDir = path.resolve(rootDir);
    this.metaDir = path.join(this.rootDir, ".osb");
    this.revisionsDir = path.join(this.metaDir, "revisions");
    this.scriptsDir = path.join(this.rootDir, "scripts");
    this.assetsDir = path.join(this.rootDir, "assets");
    this.exportsDir = path.join(this.rootDir, "exports");
  }

  get projectFile() {
    return path.join(this.metaDir, "project.json");
  }

  get canvasFile() {
    return path.join(this.metaDir, "canvas.json");
  }

  get sessionFile() {
    return path.join(this.metaDir, "session.json");
  }

  assertSafeRelativePath(relPath) {
    const clean = String(relPath || "").replace(/\\/g, "/").replace(/^\/+/, "");
    const resolved = path.resolve(this.rootDir, clean);
    if (resolved !== this.rootDir && !resolved.startsWith(`${this.rootDir}${path.sep}`)) {
      throw new Error(`路径越界：${relPath}`);
    }
    return { relPath: path.relative(this.rootDir, resolved).replace(/\\/g, "/"), absPath: resolved };
  }

  async ensureInitialized({ title = null, cloudProjectId = null, visualStyle = "" } = {}) {
    await fsp.mkdir(this.metaDir, { recursive: true });
    await fsp.mkdir(this.revisionsDir, { recursive: true });
    await fsp.mkdir(this.scriptsDir, { recursive: true });
    for (const sub of ["characters", "scenes", "props", "shots", "videos", "audio"]) {
      await fsp.mkdir(path.join(this.assetsDir, sub), { recursive: true });
    }
    await fsp.mkdir(this.exportsDir, { recursive: true });

    let project = await this.readProjectMeta();
    if (!project) {
      const now = new Date().toISOString();
      project = {
        schemaVersion: 1,
        id: `local_${crypto.randomBytes(6).toString("hex")}`,
        cloudProjectId: cloudProjectId || null,
        title: title || path.basename(this.rootDir) || "未命名项目",
        visualStyle: visualStyle || "",
        storageMode: "local-first",
        revision: 1,
        files: {},
        createdAt: now,
        updatedAt: now
      };
      await this.writeProjectMeta(project);
    } else if (title || cloudProjectId || visualStyle) {
      project = {
        ...project,
        ...(title ? { title } : {}),
        ...(cloudProjectId ? { cloudProjectId } : {}),
        ...(visualStyle ? { visualStyle } : {}),
        updatedAt: new Date().toISOString()
      };
      await this.writeProjectMeta(project);
    }

    if (!fs.existsSync(this.canvasFile)) {
      await this.writeCanvas({
        schemaVersion: 1,
        projectId: project.id,
        revision: 1,
        nodes: [],
        edges: [],
        entities: [],
        selectedNodeIds: [],
        updatedAt: new Date().toISOString()
      });
    }

    if (!fs.existsSync(this.sessionFile)) {
      await this.writeSession({
        schemaVersion: 1,
        hostAgent: null,
        hostModel: null,
        messages: [],
        updatedAt: new Date().toISOString()
      });
    }

    return project;
  }

  async readProjectMeta() {
    try {
      const raw = await fsp.readFile(this.projectFile, "utf8");
      return JSON.parse(raw);
    } catch {
      return null;
    }
  }

  async writeProjectMeta(meta) {
    const tmp = `${this.projectFile}.${process.pid}.tmp`;
    await fsp.writeFile(tmp, JSON.stringify(meta, null, 2), "utf8");
    await fsp.rename(tmp, this.projectFile);
    return meta;
  }

  async readCanvas() {
    try {
      const raw = await fsp.readFile(this.canvasFile, "utf8");
      return JSON.parse(raw);
    } catch {
      return { schemaVersion: 1, revision: 0, nodes: [], edges: [], entities: [], selectedNodeIds: [], updatedAt: null };
    }
  }

  async writeCanvas(canvas) {
    const next = {
      ...canvas,
      revision: Number(canvas.revision || 0) + 1,
      updatedAt: new Date().toISOString()
    };
    const tmp = `${this.canvasFile}.${process.pid}.tmp`;
    await fsp.writeFile(tmp, JSON.stringify(next, null, 2), "utf8");
    await fsp.rename(tmp, this.canvasFile);
    return next;
  }

  async readSession() {
    try {
      const raw = await fsp.readFile(this.sessionFile, "utf8");
      return JSON.parse(raw);
    } catch {
      return { schemaVersion: 1, hostAgent: null, hostModel: null, messages: [], updatedAt: null };
    }
  }

  async writeSession(session) {
    const next = { ...session, updatedAt: new Date().toISOString() };
    const tmp = `${this.sessionFile}.${process.pid}.tmp`;
    await fsp.writeFile(tmp, JSON.stringify(next, null, 2), "utf8");
    await fsp.rename(tmp, this.sessionFile);
    return next;
  }

  async listFiles() {
    const meta = (await this.readProjectMeta()) || (await this.ensureInitialized());
    const out = [];
    const seenRel = new Set();

    for (const entry of Object.values(meta.files || {})) {
      if (!entry || entry.deletedAt) continue;
      const { absPath } = this.assertSafeRelativePath(entry.relPath);
      try {
        const st = await fsp.stat(absPath);
        seenRel.add(entry.relPath);
        out.push({
          ...entry,
          bytes: st.size,
          updatedAt: st.mtime.toISOString(),
          exists: true
        });
      } catch {
        // 已被外部删除的文件跳过
      }
    }

    // 扫描用户直接在本地目录放进来的新剧本或素材文件
    const scanDirs = [this.scriptsDir, this.assetsDir];
    const walk = async (dir) => {
      let entries;
      try {
        entries = await fsp.readdir(dir, { withFileTypes: true });
      } catch {
        return;
      }
      for (const dirent of entries) {
        if (dirent.name.startsWith(".")) continue;
        const abs = path.join(dir, dirent.name);
        if (dirent.isDirectory()) {
          await walk(abs);
        } else {
          const rel = path.relative(this.rootDir, abs).replace(/\\/g, "/");
          if (seenRel.has(rel)) continue;
          const st = await fsp.stat(abs);
          const kind = mediaKindForPath(rel);
          const category = rel.startsWith("scripts/")
            ? /分镜|storyboard/i.test(dirent.name)
              ? "storyboard"
              : /大纲|outline/i.test(dirent.name)
                ? "outline"
                : "script"
            : rel.includes("/characters/")
              ? "character"
              : rel.includes("/scenes/")
                ? "scene"
                : rel.includes("/props/")
                  ? "prop"
                  : kind;
          out.push({
            fileId: `lf_${crypto.createHash("sha256").update(rel).digest("hex").slice(0, 16)}`,
            name: dirent.name,
            relPath: rel,
            kind,
            category,
            mimeType: mimeTypeForPath(rel),
            version: 1,
            bytes: st.size,
            updatedAt: st.mtime.toISOString(),
            exists: true
          });
        }
      }
    };
    for (const dir of scanDirs) await walk(dir);
    return out.sort((a, b) => a.relPath.localeCompare(b.relPath));
  }

  async readTextDocument(fileIdOrRelPath) {
    const files = await this.listFiles();
    const target = files.find((f) => f.fileId === fileIdOrRelPath || f.relPath === fileIdOrRelPath || f.name === fileIdOrRelPath);
    if (!target) return null;
    const { absPath } = this.assertSafeRelativePath(target.relPath);
    const content = await fsp.readFile(absPath, "utf8");
    return { file: target, content };
  }

  async writeTextDocument({ fileId = null, name, relPath = null, content, category = "script", episodeNumbers = [], expectedVersion = null, actor = "agent" }) {
    const meta = (await this.readProjectMeta()) || (await this.ensureInitialized());
    let targetRel = relPath;
    let existing = fileId ? meta.files?.[fileId] : null;
    if (!existing && targetRel) {
      existing = Object.values(meta.files || {}).find((f) => f && f.relPath === targetRel);
    }
    if (!existing && name) {
      const safeName = slugifyFileName(name, "script.md");
      const withExt = path.extname(safeName) ? safeName : `${safeName}.md`;
      targetRel = targetRel || path.posix.join("scripts", withExt);
      existing = Object.values(meta.files || {}).find((f) => f && f.relPath === targetRel);
    }
    if (!targetRel && existing) targetRel = existing.relPath;
    if (!targetRel) throw new Error("必须提供剧本文件名或相对路径。");

    if (expectedVersion != null && existing && Number(existing.version || 0) !== Number(expectedVersion)) {
      throw Object.assign(new Error("本机文件版本已更新，请重新读取后再保存。"), { code: "VERSION_CONFLICT", statusCode: 409 });
    }

    const { relPath: cleanRel, absPath } = this.assertSafeRelativePath(targetRel);
    await fsp.mkdir(path.dirname(absPath), { recursive: true });

    const nextVersion = existing ? Number(existing.version || 0) + 1 : 1;
    const id = existing?.fileId || fileId || `lf_${crypto.createHash("sha256").update(cleanRel).digest("hex").slice(0, 16)}`;

    // 写入 CAS 版本历史快照到本机 .osb/revisions/
    if (existing && fs.existsSync(absPath)) {
      const prevContent = await fsp.readFile(absPath, "utf8").catch(() => "");
      const revDir = path.join(this.revisionsDir, id);
      await fsp.mkdir(revDir, { recursive: true });
      await fsp.writeFile(path.join(revDir, `v${existing.version || 1}.md`), prevContent, "utf8");
    }

    await fsp.writeFile(absPath, String(content ?? ""), "utf8");
    const st = await fsp.stat(absPath);
    const record = {
      fileId: id,
      cloudFileId: existing?.cloudFileId || null,
      name: name || existing?.name || path.basename(cleanRel),
      relPath: cleanRel,
      kind: "text",
      category: category || existing?.category || "script",
      mimeType: mimeTypeForPath(cleanRel),
      episodeNumbers: episodeNumbers.length ? episodeNumbers : existing?.episodeNumbers || [],
      version: nextVersion,
      bytes: st.size,
      lastActor: actor,
      updatedAt: st.mtime.toISOString()
    };
    meta.files = { ...(meta.files || {}), [id]: record };
    meta.revision = Number(meta.revision || 0) + 1;
    meta.updatedAt = record.updatedAt;
    await this.writeProjectMeta(meta);
    return record;
  }

  async registerLocalAsset({
    sourcePath = null,
    bytes = null,
    fileName = null,
    category = "shots",
    entityName = null,
    prompt = "",
    modelLabel = "",
    billingSource = "host_native",
    creditsCharged = 0,
    mountToCanvas = true,
    nodeId = null,
    position = null
  }) {
    const meta = (await this.readProjectMeta()) || (await this.ensureInitialized());
    const bucket = ["characters", "scenes", "props", "shots", "videos", "audio"].includes(category)
      ? category
      : category === "character"
        ? "characters"
        : category === "scene"
          ? "scenes"
          : category === "prop"
            ? "props"
            : "shots";

    let dataBytes = bytes;
    let baseName = fileName;
    if (!dataBytes && sourcePath) {
      dataBytes = await fsp.readFile(path.resolve(sourcePath));
      if (!baseName) baseName = path.basename(sourcePath);
    }
    if (!dataBytes) throw new Error("必须提供本地文件路径 sourcePath 或二进制字节 bytes。");
    const safeName = slugifyFileName(baseName || `${bucket}-${Date.now()}.png`, `${bucket}-${Date.now()}.png`);
    const rel = path.posix.join("assets", bucket, safeName);
    const { relPath: cleanRel, absPath } = this.assertSafeRelativePath(rel);
    await fsp.mkdir(path.dirname(absPath), { recursive: true });
    await fsp.writeFile(absPath, dataBytes);

    const fileId = `lf_${crypto.createHash("sha256").update(cleanRel).digest("hex").slice(0, 16)}`;
    const kind = mediaKindForPath(cleanRel);
    const now = new Date().toISOString();
    const record = {
      fileId,
      name: safeName,
      relPath: cleanRel,
      kind,
      category: bucket.replace(/s$/, ""),
      mimeType: mimeTypeForPath(cleanRel),
      entityName: entityName || null,
      prompt: String(prompt || ""),
      modelLabel: String(modelLabel || ""),
      billingSource,
      creditsCharged: Number(creditsCharged || 0),
      version: 1,
      bytes: dataBytes.length,
      updatedAt: now
    };
    meta.files = { ...(meta.files || {}), [fileId]: record };
    meta.revision = Number(meta.revision || 0) + 1;
    meta.updatedAt = now;
    await this.writeProjectMeta(meta);

    let canvasNode = null;
    if (mountToCanvas) {
      const canvas = await this.readCanvas();
      const nodes = Array.isArray(canvas.nodes) ? [...canvas.nodes] : [];
      const existingIdx = nodeId ? nodes.findIndex((n) => n.id === nodeId) : nodes.findIndex((n) => n.fileId === fileId);
      const computedPos = position || {
        x: 120 + (nodes.length % 4) * 340,
        y: 120 + Math.floor(nodes.length / 4) * 280
      };
      canvasNode = {
        id: existingIdx >= 0 ? nodes[existingIdx].id : nodeId || `node_${crypto.randomBytes(5).toString("hex")}`,
        kind: kind === "video" ? "video" : kind === "audio" ? "audio" : "image",
        mode: kind === "video" ? "video" : kind === "audio" ? "audio" : "image",
        title: entityName || path.parse(safeName).name,
        category: record.category,
        fileId,
        relPath: cleanRel,
        entityName: entityName || null,
        prompt: record.prompt,
        modelLabel: record.modelLabel,
        billingSource,
        creditsCharged: record.creditsCharged,
        hasMedia: true,
        hasImage: kind === "image",
        hasVideo: kind === "video",
        position: existingIdx >= 0 ? nodes[existingIdx].position || computedPos : computedPos,
        updatedAt: now
      };
      if (existingIdx >= 0) nodes[existingIdx] = { ...nodes[existingIdx], ...canvasNode };
      else nodes.push(canvasNode);
      await this.writeCanvas({ ...canvas, nodes });
    }

    return { file: record, node: canvasNode };
  }

  async applyCanvasActions(actions = []) {
    const canvas = await this.readCanvas();
    const nodes = Array.isArray(canvas.nodes) ? [...canvas.nodes] : [];
    const edges = Array.isArray(canvas.edges) ? [...canvas.edges] : [];
    const applied = [];

    for (const op of Array.isArray(actions) ? actions : []) {
      if (!op || typeof op !== "object") continue;
      const type = String(op.type || "");
      if (type === "create_node") {
        const id = String(op.nodeId || op.id || `node_${crypto.randomBytes(5).toString("hex")}`);
        const node = {
          id,
          kind: String(op.kind || "image"),
          mode: String(op.kind || "image"),
          title: String(op.title || "新建卡片"),
          category: String(op.category || op.kind || "image"),
          prompt: String(op.prompt || ""),
          modelId: op.modelId || null,
          modelLabel: op.modelLabel || null,
          billingSource: op.billingSource || null,
          aspectRatio: op.aspectRatio || "16:9",
          resolution: op.resolution || "1k",
          fileId: op.fileId || null,
          relPath: op.relPath || null,
          position: op.position || {
            x: 120 + (nodes.length % 4) * 340,
            y: 120 + Math.floor(nodes.length / 4) * 280
          },
          updatedAt: new Date().toISOString()
        };
        nodes.push(node);
        applied.push({ type, nodeId: id, node });
      } else if (type === "update_node") {
        const idx = nodes.findIndex((n) => n.id === op.nodeId);
        if (idx >= 0) {
          const patch = op.patch && typeof op.patch === "object" ? op.patch : op;
          nodes[idx] = {
            ...nodes[idx],
            ...(patch.title !== undefined ? { title: String(patch.title) } : {}),
            ...(patch.prompt !== undefined ? { prompt: String(patch.prompt) } : {}),
            ...(patch.modelId !== undefined ? { modelId: patch.modelId } : {}),
            ...(patch.modelLabel !== undefined ? { modelLabel: patch.modelLabel } : {}),
            ...(patch.billingSource !== undefined ? { billingSource: patch.billingSource } : {}),
            ...(patch.aspectRatio !== undefined ? { aspectRatio: patch.aspectRatio } : {}),
            ...(patch.resolution !== undefined ? { resolution: patch.resolution } : {}),
            ...(patch.position && typeof patch.position === "object"
              ? { position: { x: Number(patch.position.x), y: Number(patch.position.y) } }
              : {}),
            updatedAt: new Date().toISOString()
          };
          applied.push({ type, nodeId: op.nodeId, node: nodes[idx] });
        }
      } else if (type === "delete_node") {
        const before = nodes.length;
        const kept = nodes.filter((n) => n.id !== op.nodeId);
        if (kept.length !== before) {
          nodes.length = 0;
          nodes.push(...kept);
          const keptEdges = edges.filter((e) => e.fromNodeId !== op.nodeId && e.toNodeId !== op.nodeId);
          edges.length = 0;
          edges.push(...keptEdges);
          applied.push({ type, nodeId: op.nodeId });
        }
      } else if (type === "connect_nodes") {
        const fromNodeId = String(op.fromNodeId || op.source || "");
        const toNodeId = String(op.toNodeId || op.target || "");
        if (fromNodeId && toNodeId && fromNodeId !== toNodeId && !edges.some((e) => e.fromNodeId === fromNodeId && e.toNodeId === toNodeId)) {
          const edge = { id: `edge_${fromNodeId}_${toNodeId}`, fromNodeId, toNodeId, kind: String(op.kind || "reference") };
          edges.push(edge);
          applied.push({ type, edge });
        }
      } else if (type === "disconnect_nodes") {
        const fromNodeId = String(op.fromNodeId || op.source || "");
        const toNodeId = String(op.toNodeId || op.target || "");
        const kept = edges.filter((e) => !(e.fromNodeId === fromNodeId && e.toNodeId === toNodeId));
        edges.length = 0;
        edges.push(...kept);
        applied.push({ type, fromNodeId, toNodeId });
      } else if (type === "auto_layout") {
        const cols = Math.max(1, Number(op.columns || 4));
        nodes.forEach((n, idx) => {
          n.position = { x: 100 + (idx % cols) * 340, y: 100 + Math.floor(idx / cols) * 280 };
        });
        applied.push({ type, count: nodes.length });
      } else if (type === "focus_nodes") {
        applied.push({ type, nodeIds: Array.isArray(op.nodeIds) ? op.nodeIds : [] });
      }
    }

    const saved = await this.writeCanvas({ ...canvas, nodes, edges });
    return { canvas: saved, applied };
  }

  /* 将线上进行到一半的云端项目完整拉取至本机，实现云端续写 + 100% 本地落盘。 */
  async pullCloudProject(apiClient, cloudProjectId) {
    const bundle = await apiClient.request(`/api/cli/projects/${encodeURIComponent(cloudProjectId)}/bundle`);
    const proj = bundle.project;
    const meta = await this.ensureInitialized({
      title: proj?.title,
      cloudProjectId: proj?.id || cloudProjectId,
      visualStyle: proj?.visualStyle || ""
    });

    const pulledDocs = [];
    for (const doc of Array.isArray(bundle.documents) ? bundle.documents : []) {
      const saved = await this.writeTextDocument({
        name: doc.name || `${doc.fileId}.md`,
        content: doc.content || "",
        category: doc.category || "script",
        episodeNumbers: doc.episodeNumbers || [],
        actor: "cloud-pull"
      });
      saved.cloudFileId = doc.fileId;
      meta.files = { ...(meta.files || {}), [saved.fileId]: saved };
      pulledDocs.push(saved);
    }

    const pulledMedia = [];
    for (const item of Array.isArray(bundle.mediaManifest) ? bundle.mediaManifest : []) {
      try {
        const downloaded = await apiClient.request(item.downloadPath, { binary: true });
        const bucket =
          item.category === "character"
            ? "characters"
            : item.category === "scene"
              ? "scenes"
              : item.category === "prop"
                ? "props"
                : item.kind === "video"
                  ? "videos"
                  : item.kind === "audio"
                    ? "audio"
                    : "shots";
        const reg = await this.registerLocalAsset({
          bytes: downloaded.bytes,
          fileName: item.name || downloaded.fileName || `${item.fileId}.png`,
          category: bucket,
          entityName: item.entityName || null,
          billingSource: "osb_cloud_pull",
          mountToCanvas: false
        });
        reg.file.cloudFileId = item.fileId;
        meta.files = { ...(meta.files || {}), [reg.file.fileId]: reg.file };
        pulledMedia.push(reg.file);
      } catch {
        // 单个远程媒体拉取失败不阻断其余文件续写
      }
    }

    if (bundle.canvas) {
      const fileByCloudId = new Map(Object.values(meta.files || {}).filter((f) => f?.cloudFileId).map((f) => [f.cloudFileId, f]));
      const mappedNodes = (bundle.canvas.nodes || []).map((node) => {
        const localFile = node.fileId ? fileByCloudId.get(node.fileId) : null;
        return {
          ...node,
          ...(localFile ? { fileId: localFile.fileId, relPath: localFile.relPath } : {})
        };
      });
      await this.writeCanvas({
        schemaVersion: 1,
        projectId: meta.id,
        cloudProjectId: proj?.id || cloudProjectId,
        revision: Number(bundle.canvas.revision || 1),
        nodes: mappedNodes,
        edges: bundle.canvas.edges || [],
        entities: bundle.canvas.entities || [],
        selectedNodeIds: []
      });
    }

    await this.writeProjectMeta(meta);
    return {
      workspaceDir: this.rootDir,
      localProjectId: meta.id,
      cloudProjectId: meta.cloudProjectId,
      title: meta.title,
      documentsPulled: pulledDocs.length,
      mediaPulled: pulledMedia.length
    };
  }
}
