import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, "..");

export function buildAppHtml({ write = true, outPath } = {}) {
  const sdkBundlePath = path.join(
    rootDir,
    "node_modules",
    "@modelcontextprotocol",
    "ext-apps",
    "dist",
    "src",
    "app-with-deps.js",
  );
  const appJsPath = path.join(__dirname, "app.js");
  const outHtmlPath = outPath || path.join(__dirname, "dist", "app.html");
  const outDir = path.dirname(outHtmlPath);

  let sdkCode = fs.readFileSync(sdkBundlePath, "utf8");
  const exportMatch = sdkCode.match(/export\s*\{([\s\S]*?)\}\s*;?\s*$/);
  if (!exportMatch) {
    throw new Error("Could not find trailing export{...} in app-with-deps.js");
  }

  // Parse minified export aliases like "eI as App, eN as applyDocumentTheme"
  const exportPairs = exportMatch[1]
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean)
    .map((part) => {
      const m = part.match(/^(\S+)\s+as\s+(\S+)$/);
      return m ? `${m[2]}:${m[1]}` : `${part}:${part}`;
    });

  sdkCode =
    sdkCode.slice(0, exportMatch.index) +
    `\nwindow.__MCP_APPS__ = {${exportPairs.join(",")}};\n`;

  const appJs = fs.readFileSync(appJsPath, "utf8");

  // Prevent accidental </script> termination inside inline script
  const safeScript = (code) => code.replace(/<\/script/gi, "<\\/script");

  const html = `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Skill 开关管理</title>
  <style>
    :root {
      color-scheme: light dark;
      --bg: var(--color-background-primary, #ffffff);
      --bg-card: var(--color-background-secondary, #f8fafc);
      --bg-subtle: var(--color-background-tertiary, #f1f5f9);
      --fg: var(--color-text-primary, #0f172a);
      --fg-muted: var(--color-text-secondary, #475569);
      --fg-dim: var(--color-text-tertiary, #64748b);
      --border: var(--color-border-primary, #e2e8f0);
      --accent: var(--color-background-info, #2563eb);
      --accent-fg: var(--color-text-inverse, #ffffff);
      --success: var(--color-text-success, #16a34a);
      --danger: var(--color-text-danger, #dc2626);
      --font: var(--font-sans, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif);
    }

    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 16px;
      background: var(--bg);
      color: var(--fg);
      font-family: var(--font);
      font-size: 13px;
      line-height: 1.5;
    }

    .container {
      max-width: 820px;
      margin: 0 auto;
    }

    .header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      margin-bottom: 12px;
      flex-wrap: wrap;
    }
    .header-left {
      display: flex;
      align-items: center;
      gap: 10px;
    }
    .title {
      font-size: 16px;
      font-weight: 600;
      margin: 0;
    }
    .stats-pill {
      font-size: 12px;
      padding: 2px 10px;
      border-radius: 999px;
      background: var(--bg-subtle);
      color: var(--fg-muted);
      border: 1px solid var(--border);
    }

    .toolbar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      margin-bottom: 10px;
      flex-wrap: wrap;
    }
    .tabs {
      display: flex;
      gap: 6px;
      flex-wrap: wrap;
    }
    .tab {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 5px 11px;
      border-radius: 8px;
      border: 1px solid var(--border);
      background: var(--bg-card);
      color: var(--fg-muted);
      font-size: 12px;
      cursor: pointer;
      transition: all 0.15s ease;
    }
    .tab:hover {
      border-color: var(--accent);
      color: var(--fg);
    }
    .tab.active {
      background: var(--accent);
      border-color: var(--accent);
      color: var(--accent-fg);
      font-weight: 500;
    }
    .tab-count {
      font-size: 11px;
      opacity: 0.85;
      padding: 0 5px;
      border-radius: 999px;
      background: rgba(127, 127, 127, 0.18);
    }

    .actions {
      display: flex;
      gap: 6px;
      flex-wrap: wrap;
    }
    .btn {
      padding: 5px 10px;
      border-radius: 7px;
      border: 1px solid var(--border);
      background: var(--bg-card);
      color: var(--fg);
      font-size: 12px;
      cursor: pointer;
      transition: all 0.15s ease;
    }
    .btn:hover:not(:disabled) {
      border-color: var(--accent);
    }
    .btn:disabled {
      opacity: 0.5;
      cursor: not-allowed;
    }

    .search-row {
      margin-bottom: 8px;
    }
    .search-input {
      width: 100%;
      padding: 7px 11px;
      border-radius: 8px;
      border: 1px solid var(--border);
      background: var(--bg-card);
      color: var(--fg);
      font-size: 13px;
      outline: none;
    }
    .search-input:focus {
      border-color: var(--accent);
    }

    .path-hint {
      font-size: 11px;
      color: var(--fg-dim);
      margin-bottom: 12px;
      word-break: break-all;
    }

    .list {
      display: flex;
      flex-direction: column;
      gap: 8px;
    }

    .card {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 14px;
      padding: 12px 14px;
      border-radius: 10px;
      border: 1px solid var(--border);
      background: var(--bg-card);
      transition: opacity 0.15s ease, border-color 0.15s ease;
    }
    .card.is-off {
      opacity: 0.72;
    }
    .card:hover {
      border-color: color-mix(in srgb, var(--accent) 45%, var(--border));
    }
    .card-main {
      flex: 1;
      min-width: 0;
    }
    .card-top {
      display: flex;
      align-items: center;
      gap: 8px;
      flex-wrap: wrap;
      margin-bottom: 4px;
    }
    .status-dot {
      width: 8px;
      height: 8px;
      border-radius: 50%;
      flex-shrink: 0;
    }
    .status-dot.on { background: #22c55e; }
    .status-dot.off { background: #94a3b8; }

    .skill-name {
      font-size: 14px;
      font-weight: 600;
      color: var(--fg);
    }
    .pill {
      font-size: 11px;
      padding: 1px 7px;
      border-radius: 999px;
      background: var(--bg-subtle);
      color: var(--fg-muted);
      border: 1px solid var(--border);
    }
    .status-label {
      font-size: 11px;
      font-weight: 500;
    }
    .status-label.on { color: var(--success); }
    .status-label.off { color: var(--fg-dim); }

    .skill-desc {
      font-size: 12.5px;
      color: var(--fg-muted);
      display: -webkit-box;
      -webkit-line-clamp: 2;
      -webkit-box-orient: vertical;
      overflow: hidden;
      margin-bottom: 6px;
    }

    .card-meta {
      display: flex;
      align-items: center;
      gap: 12px;
      font-size: 11.5px;
    }
    .dir-tag {
      font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
      color: var(--fg-dim);
    }
    .link-btn {
      background: none;
      border: none;
      padding: 0;
      color: var(--accent);
      font-size: 11.5px;
      cursor: pointer;
    }
    .link-btn:hover { text-decoration: underline; }

    /* Toggle Switch */
    .card-control { flex-shrink: 0; }
    .switch {
      position: relative;
      display: inline-block;
      width: 44px;
      height: 24px;
      cursor: pointer;
    }
    .switch.disabled { opacity: 0.5; cursor: wait; }
    .switch input { opacity: 0; width: 0; height: 0; }
    .slider {
      position: absolute;
      inset: 0;
      background: #94a3b8;
      border-radius: 999px;
      transition: background 0.2s ease;
    }
    .slider::before {
      content: "";
      position: absolute;
      width: 18px;
      height: 18px;
      left: 3px;
      top: 3px;
      background: #ffffff;
      border-radius: 50%;
      box-shadow: 0 1px 3px rgba(0, 0, 0, 0.25);
      transition: transform 0.2s ease;
    }
    .switch input:checked + .slider {
      background: #2563eb;
    }
    .switch input:checked + .slider::before {
      transform: translateX(20px);
    }

    .empty {
      text-align: center;
      padding: 36px 16px;
      border: 1px dashed var(--border);
      border-radius: 10px;
      color: var(--fg-muted);
    }
    .empty-title { font-weight: 600; margin-bottom: 6px; color: var(--fg); }
    .empty-sub { font-size: 12px; color: var(--fg-dim); }

    .toast {
      position: fixed;
      bottom: 16px;
      right: 16px;
      padding: 9px 14px;
      border-radius: 8px;
      background: #0f172a;
      color: #f8fafc;
      font-size: 12.5px;
      box-shadow: 0 6px 20px rgba(0, 0, 0, 0.22);
      opacity: 0;
      transform: translateY(8px);
      pointer-events: none;
      transition: all 0.2s ease;
      z-index: 50;
      max-width: calc(100vw - 32px);
    }
    .toast.show { opacity: 1; transform: translateY(0); }
    .toast.error { background: #b91c1c; }

    /* Modal */
    .modal {
      position: fixed;
      inset: 0;
      background: rgba(0, 0, 0, 0.45);
      display: none;
      align-items: center;
      justify-content: center;
      padding: 16px;
      z-index: 60;
    }
    .modal.open { display: flex; }
    .modal-box {
      background: var(--bg);
      color: var(--fg);
      border: 1px solid var(--border);
      border-radius: 12px;
      width: 100%;
      max-width: 700px;
      max-height: 82vh;
      display: flex;
      flex-direction: column;
      overflow: hidden;
      box-shadow: 0 12px 32px rgba(0, 0, 0, 0.3);
    }
    .modal-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 12px 16px;
      border-bottom: 1px solid var(--border);
    }
    .modal-title { font-weight: 600; font-size: 14px; }
    .modal-path {
      padding: 6px 16px;
      font-size: 11px;
      color: var(--fg-dim);
      background: var(--bg-subtle);
      border-bottom: 1px solid var(--border);
      font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
      word-break: break-all;
    }
    .modal-body {
      margin: 0;
      padding: 14px 16px;
      overflow: auto;
      font-size: 12px;
      line-height: 1.55;
      white-space: pre-wrap;
      word-break: break-word;
      font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
    }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <div class="header-left">
        <h1 class="title">Skill 开关管理</h1>
        <span id="header-stats" class="stats-pill">加载中…</span>
      </div>
      <div class="actions">
        <button id="btn-enable-all" class="btn">当前分组全开</button>
        <button id="btn-disable-all" class="btn">当前分组全关</button>
        <button id="btn-refresh" class="btn">刷新</button>
      </div>
    </div>

    <div class="toolbar">
      <div id="tabs" class="tabs"></div>
    </div>

    <div class="search-row">
      <input id="search" class="search-input" type="search" placeholder="搜索 Skill 名称或描述…" />
    </div>

    <div id="path-hint" class="path-hint"></div>
    <div id="skill-list" class="list"></div>
  </div>

  <div id="toast" class="toast"></div>

  <div id="modal" class="modal">
    <div class="modal-box">
      <div class="modal-head">
        <span id="modal-title" class="modal-title">SKILL.md</span>
        <button id="modal-close" class="btn">关闭</button>
      </div>
      <div id="modal-path" class="modal-path"></div>
      <pre id="modal-body" class="modal-body"></pre>
    </div>
  </div>

  <script type="module">
${safeScript(sdkCode)}
  </script>
  <script type="module">
${safeScript(appJs)}
  </script>
</body>
</html>
`;

  if (write) {
    fs.mkdirSync(outDir, { recursive: true });
    fs.writeFileSync(outHtmlPath, html, "utf8");
  }
  return { html, outHtmlPath };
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
  const { html, outHtmlPath } = buildAppHtml({ write: true });
  console.log(
    `Built self-contained MCP App HTML: ${outHtmlPath} (${Buffer.byteLength(html, "utf8")} bytes)`,
  );
}
