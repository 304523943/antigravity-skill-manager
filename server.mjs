import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { z } from "zod";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  registerAppTool,
  registerAppResource,
  RESOURCE_MIME_TYPE,
} from "@modelcontextprotocol/ext-apps/server";
import { buildAppHtml } from "./ui/build.mjs";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const APP_URI = "ui://skill-manager/app.html";
const DEFAULT_APP_HTML_PATH = path.join(__dirname, "ui", "dist", "app.html");

export function createScopes(homeDir = os.homedir()) {
  return {
    gemini: {
      id: "gemini",
      label: "我的全局 Skills",
      hint: "~/.gemini/config/skills",
      enabledDir: path.join(homeDir, ".gemini", "config", "skills"),
      disabledDir: path.join(homeDir, ".gemini", "config", "skills-disabled"),
    },
    agents: {
      id: "agents",
      label: "Agents Skills",
      hint: "~/.agents/skills",
      enabledDir: path.join(homeDir, ".agents", "skills"),
      disabledDir: path.join(homeDir, ".agents", "skills-disabled"),
    },
  };
}

export function assertSafeDirName(name) {
  if (
    typeof name !== "string" ||
    !name.trim() ||
    name !== path.basename(name) ||
    name === "." ||
    name === ".." ||
    /[\\/:*?"<>|]/.test(name)
  ) {
    throw new Error(`Invalid skill directory name: ${name}`);
  }
}

export function parseFrontmatter(mdText) {
  const normalized = mdText.replace(/\r\n/g, "\n");
  const match = normalized.match(/^---\n([\s\S]*?)\n---/);
  if (!match) return { name: "", description: "" };
  const lines = match[1].split("\n");
  let name = "";
  let description = "";
  let inDesc = false;
  const descLines = [];

  for (const line of lines) {
    if (inDesc) {
      if (/^[ \t]+/.test(line) || line.trim() === "") {
        descLines.push(line.trim());
        continue;
      } else {
        inDesc = false;
      }
    }
    const nm = line.match(/^name\s*:\s*(.*)$/);
    if (nm) {
      name = nm[1].trim().replace(/^["']|["']$/g, "");
      continue;
    }
    const dm = line.match(/^description\s*:\s*(.*)$/);
    if (dm) {
      const rest = dm[1].trim();
      if (rest === ">" || rest === ">-" || rest === "|" || rest === "|-") {
        inDesc = true;
      } else {
        description = rest.replace(/^["']|["']$/g, "");
      }
    }
  }
  if (descLines.length > 0) {
    description = descLines.filter(Boolean).join(" ").trim();
  }
  return { name, description };
}

function countScripts(skillDir) {
  const scriptsDir = path.join(skillDir, "scripts");
  if (!fs.existsSync(scriptsDir)) return 0;
  try {
    return fs
      .readdirSync(scriptsDir, { withFileTypes: true })
      .filter((e) => e.isFile()).length;
  } catch {
    return 0;
  }
}

function scanScope(scopeDef) {
  const results = [];
  const pairs = [
    { dir: scopeDef.enabledDir, enabled: true },
    { dir: scopeDef.disabledDir, enabled: false },
  ];

  for (const { dir, enabled } of pairs) {
    if (!fs.existsSync(dir)) continue;
    let entries = [];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const ent of entries) {
      if (!ent.isDirectory() && !ent.isSymbolicLink()) continue;
      const skillDir = path.join(dir, ent.name);
      const skillMd = path.join(skillDir, "SKILL.md");
      if (!fs.existsSync(skillMd)) continue;
      let mdText = "";
      let updatedAt = "";
      try {
        mdText = fs.readFileSync(skillMd, "utf8");
        const st = fs.statSync(skillMd);
        updatedAt = st.mtime.toISOString();
      } catch {
        // ignore read error
      }
      const fm = parseFrontmatter(mdText);
      results.push({
        scope: scopeDef.id,
        scopeLabel: scopeDef.label,
        dirName: ent.name,
        name: fm.name || ent.name,
        description: fm.description || "（无描述）",
        enabled,
        scriptCount: countScripts(skillDir),
        updatedAt,
        path: skillDir,
      });
    }
  }

  results.sort((a, b) => {
    if (a.enabled !== b.enabled) return a.enabled ? -1 : 1;
    return a.name.localeCompare(b.name, "en");
  });
  return results;
}

function listAllSkills(scopesMap) {
  const skills = [
    ...scanScope(scopesMap.gemini),
    ...scanScope(scopesMap.agents),
  ];
  const scopes = Object.values(scopesMap).map((s) => {
    const sub = skills.filter((x) => x.scope === s.id);
    return {
      id: s.id,
      label: s.label,
      hint: s.hint,
      enabledDir: s.enabledDir,
      disabledDir: s.disabledDir,
      total: sub.length,
      enabledCount: sub.filter((x) => x.enabled).length,
    };
  });
  return {
    skills,
    scopes,
    total: skills.length,
    enabledCount: skills.filter((x) => x.enabled).length,
    generatedAt: new Date().toISOString(),
  };
}

function moveDirSafely(src, dst) {
  fs.mkdirSync(path.dirname(dst), { recursive: true });
  try {
    fs.renameSync(src, dst);
  } catch (err) {
    if (err && (err.code === "EXDEV" || err.code === "EPERM")) {
      fs.cpSync(src, dst, { recursive: true });
      fs.rmSync(src, { recursive: true, force: true });
    } else {
      throw err;
    }
  }
}

function toggleOneSkill(scopesMap, scopeId, dirName, targetEnabled) {
  const scopeDef = scopesMap[scopeId];
  if (!scopeDef) throw new Error(`Unknown scope: ${scopeId}`);
  assertSafeDirName(dirName);

  const enabledPath = path.join(scopeDef.enabledDir, dirName);
  const disabledPath = path.join(scopeDef.disabledDir, dirName);

  const hasEnabled = fs.existsSync(enabledPath);
  const hasDisabled = fs.existsSync(disabledPath);

  if (targetEnabled) {
    if (hasEnabled && !hasDisabled) {
      return { changed: false, message: `${dirName} 已经是开启状态` };
    }
    if (!hasDisabled) {
      throw new Error(`未找到已关闭的 Skill: ${disabledPath}`);
    }
    if (hasEnabled) {
      throw new Error(`开启目录中已存在同名目录，为避免覆盖已取消操作: ${enabledPath}`);
    }
    moveDirSafely(disabledPath, enabledPath);
    return { changed: true, message: `已开启 ${dirName}（下一轮对话生效）` };
  } else {
    if (hasDisabled && !hasEnabled) {
      return { changed: false, message: `${dirName} 已经是关闭状态` };
    }
    if (!hasEnabled) {
      throw new Error(`未找到已开启的 Skill: ${enabledPath}`);
    }
    if (hasDisabled) {
      throw new Error(`停用目录中已存在同名目录，为避免覆盖已取消操作: ${disabledPath}`);
    }
    moveDirSafely(enabledPath, disabledPath);
    return { changed: true, message: `已关闭 ${dirName}（下一轮对话生效）` };
  }
}

function readSkillDoc(scopesMap, scopeId, dirName) {
  const scopeDef = scopesMap[scopeId];
  if (!scopeDef) throw new Error(`Unknown scope: ${scopeId}`);
  assertSafeDirName(dirName);

  const enabledMd = path.join(scopeDef.enabledDir, dirName, "SKILL.md");
  const disabledMd = path.join(scopeDef.disabledDir, dirName, "SKILL.md");
  const filePath = fs.existsSync(enabledMd)
    ? enabledMd
    : fs.existsSync(disabledMd)
      ? disabledMd
      : null;
  if (!filePath) {
    throw new Error(`未找到 ${dirName} 的 SKILL.md`);
  }
  const content = fs.readFileSync(filePath, "utf8");
  return { dirName, scope: scopeId, filePath, content };
}

function formatSummaryText(data) {
  const lines = [
    `共检测到 ${data.total} 个自定义 Skill（已开启 ${data.enabledCount} 个，已关闭 ${data.total - data.enabledCount} 个）：`,
  ];
  for (const s of data.scopes) {
    lines.push(`\n[${s.label} - ${s.hint}] (${s.enabledCount}/${s.total} 开启)`);
    const sub = data.skills.filter((x) => x.scope === s.id);
    if (sub.length === 0) {
      lines.push("  （空）");
    } else {
      for (const item of sub) {
        lines.push(`  - ${item.enabled ? "[开]" : "[关]"} ${item.name} (${item.dirName})`);
      }
    }
  }
  return lines.join("\n");
}

export function createSkillManagerServer({
  homeDir = os.homedir(),
  appHtmlPath = DEFAULT_APP_HTML_PATH,
} = {}) {
  const scopesMap = createScopes(homeDir);
  const server = new McpServer({
    name: "skill-manager",
    version: "1.0.0",
  });

  // UI Resource
  registerAppResource(
    server,
    "Skill Manager UI",
    APP_URI,
    {
      description: "Interactive toggle panel for user-added Antigravity & Agents skills",
      mimeType: RESOURCE_MIME_TYPE,
      _meta: {
        ui: { prefersBorder: false },
        "com.google.antigravity/ui": { scrollable: false },
      },
    },
    async () => {
      const html = fs.existsSync(appHtmlPath)
        ? fs.readFileSync(appHtmlPath, "utf8")
        : buildAppHtml({ write: true, outPath: appHtmlPath }).html;
      return {
        contents: [
          {
            uri: APP_URI,
            mimeType: RESOURCE_MIME_TYPE,
            text: html,
            _meta: {
              ui: { prefersBorder: false },
              "com.google.antigravity/ui": { scrollable: false },
            },
          },
        ],
      };
    },
  );

  // Main interactive UI tool (accessible inline, side pane "+" menu, and left sidebar!)
  registerAppTool(
    server,
    "open_skill_manager",
    {
      title: "Skill 开关管理",
      description:
        "打开自定义 Skill 开关管理面板，查看并一键开启/关闭本地添加的 Antigravity (~/.gemini/config/skills) 和 Agents (~/.agents/skills) 技能。",
      inputSchema: {
        scope: z
          .enum(["gemini", "agents", "all"])
          .optional()
          .describe("可选初始筛选分组：gemini（我的全局 Skills）、agents、all"),
      },
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
      _meta: {
        ui: { resourceUri: APP_URI },
        "com.google.antigravity/ui": {
          entrypoints: [
            { type: "aux_pane", title: "Skill 开关管理" },
            { type: "global", title: "Skill 开关管理" },
          ],
        },
      },
    },
    async (args = {}) => {
      const data = listAllSkills(scopesMap);
      return {
        content: [{ type: "text", text: formatSummaryText(data) }],
        structuredContent: {
          ...data,
          initialScope: args?.scope || "gemini",
        },
      };
    },
  );

  // Model + App tool: toggle one skill on/off
  registerAppTool(
    server,
    "toggle_skill",
    {
      title: "切换单个 Skill 开关",
      description:
        "开启或关闭指定的自定义 Skill（通过安全移动目录至 skills / skills-disabled 实现，不丢失文件、不修改 config.json）。",
      inputSchema: {
        scope: z
          .enum(["gemini", "agents"])
          .default("gemini")
          .describe("Skill 所在分组：gemini (~/.gemini/config/skills) 或 agents (~/.agents/skills)"),
        name: z.string().min(1).describe("Skill 目录名（如 chinese-academic-paper）"),
        enabled: z.boolean().describe("true 为开启，false 为关闭"),
      },
      annotations: {
        readOnlyHint: false,
        destructiveHint: true,
        idempotentHint: true,
        openWorldHint: false,
      },
      _meta: {
        ui: { visibility: ["model", "app"] },
      },
    },
    async ({ scope = "gemini", name, enabled }) => {
      const res = toggleOneSkill(scopesMap, scope, name, enabled);
      const data = listAllSkills(scopesMap);
      return {
        content: [{ type: "text", text: res.message }],
        structuredContent: {
          ...data,
          notice: res.message,
          changed: res.changed,
        },
      };
    },
  );

  // App-only: refresh list
  registerAppTool(
    server,
    "app_list_skills",
    {
      title: "刷新 Skill 列表",
      description: "App-only refresh of local custom skills.",
      inputSchema: {},
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
      _meta: {
        ui: { visibility: ["app"] },
      },
    },
    async () => {
      const data = listAllSkills(scopesMap);
      return {
        content: [{ type: "text", text: "OK" }],
        structuredContent: data,
      };
    },
  );

  // App-only: batch toggle scope
  registerAppTool(
    server,
    "app_batch_toggle",
    {
      title: "批量切换 Skill 开关",
      description: "App-only batch enable or disable all skills in a scope.",
      inputSchema: {
        scope: z.enum(["gemini", "agents", "all"]),
        enabled: z.boolean(),
      },
      annotations: {
        readOnlyHint: false,
        destructiveHint: true,
        idempotentHint: true,
        openWorldHint: false,
      },
      _meta: {
        ui: { visibility: ["app"] },
      },
    },
    async ({ scope, enabled }) => {
      const before = listAllSkills(scopesMap);
      const targets = before.skills.filter(
        (s) => (scope === "all" || s.scope === scope) && s.enabled !== enabled,
      );
      let moved = 0;
      const errors = [];
      for (const item of targets) {
        try {
          const r = toggleOneSkill(scopesMap, item.scope, item.dirName, enabled);
          if (r.changed) moved++;
        } catch (e) {
          errors.push(`${item.dirName}: ${e.message}`);
        }
      }
      const data = listAllSkills(scopesMap);
      const actionLabel = enabled ? "开启" : "关闭";
      const notice =
        errors.length > 0
          ? `已${actionLabel} ${moved} 个，${errors.length} 个失败：${errors.join("；")}`
          : moved > 0
            ? `已批量${actionLabel} ${moved} 个 Skill（下一轮对话生效）`
            : `当前分组所有 Skill 已全部处于${actionLabel}状态`;
      return {
        content: [{ type: "text", text: notice }],
        structuredContent: {
          ...data,
          notice,
          errors,
        },
      };
    },
  );

  // App-only: read SKILL.md preview
  registerAppTool(
    server,
    "app_read_skill",
    {
      title: "预览 SKILL.md",
      description: "App-only read of a skill's SKILL.md.",
      inputSchema: {
        scope: z.enum(["gemini", "agents"]),
        name: z.string().min(1),
      },
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
      _meta: {
        ui: { visibility: ["app"] },
      },
    },
    async ({ scope, name }) => {
      const doc = readSkillDoc(scopesMap, scope, name);
      return {
        content: [{ type: "text", text: "OK" }],
        structuredContent: doc,
      };
    },
  );

  return server;
}

function isMainModule() {
  if (!process.argv[1]) return false;
  const entry = path.resolve(process.argv[1]);
  const self = path.resolve(__filename);
  return process.platform === "win32"
    ? entry.toLowerCase() === self.toLowerCase()
    : entry === self;
}

if (isMainModule()) {
  const server = createSkillManagerServer();
  const transport = new StdioServerTransport();
  await server.connect(transport);
}
