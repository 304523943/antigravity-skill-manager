<div align="center">

<img src="./assets/logo.svg" width="84" height="84" alt="Antigravity Skill Manager Logo" />

# Antigravity Skill Manager

**A visual MCP App plugin for Google Antigravity to toggle your local custom Skills on/off without touching `config.json`.**  
*可视化管理本地自定义 Skills 的 Antigravity MCP App 插件*

**English** | [简体中文](./README.zh-CN.md)

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](./LICENSE)
[![Node.js](https://img.shields.io/badge/Node.js-%E2%89%A518-339933.svg)](https://nodejs.org/)
[![MCP App](https://img.shields.io/badge/MCP-App%20(SEP--1865)-6366f1.svg)](https://github.com/modelcontextprotocol/ext-apps)
[![M8ven Verified](https://m8ven.ai/badge/mcp/304523943-antigravity-skill-manager-ne6sga?variant=verified&v=566c22954cc1c622267683b6c72c796c)](https://m8ven.ai/mcp/304523943-antigravity-skill-manager-ne6sga?s=readme)

<br />

![Usage Guide](./docs/screenshots/usage-guide-en.png)

</div>

---

## Why?

In Google Antigravity, any custom skill placed under `~/.gemini/config/skills/` or `~/.agents/skills/` is automatically discovered and stays active on every turn. As your personal skill library grows, you often want to disable skills irrelevant to your current project—to reduce prompt clutter and prevent unintended trigger collisions—without manually moving folders back and forth.

**Antigravity Skill Manager** is built on the **MCP Apps (SEP-1865)** specification and embeds directly into Antigravity's sidebar and side pane, letting you enable, disable, search, and inspect every custom skill with one click.

---

## Screenshots

### Light Mode
![Panel Light](./docs/screenshots/panel-light.png)

### Dark Mode (Automatically Syncs with Antigravity Theme)
![Panel Dark](./docs/screenshots/panel-dark.png)

### Quick `SKILL.md` Preview Modal
![Preview Modal](./docs/screenshots/preview-modal.png)

---

## Key Features

- **Three Entrypoints**: Open from Antigravity's **Left Sidebar (`global`)**, **Side Pane `+` Menu (`aux_pane`)**, or directly via **natural language in chat**.
- **Dual-Scope Auto-Discovery**: Automatically scans both `~/.gemini/config/skills/` (Global Antigravity Skills) and `~/.agents/skills/` (Agents Skills). Any new skill you add later appears immediately on refresh.
- **Individual & Batch Controls**: Toggle single skills, batch enable/disable an entire group, and filter by name or description in real time.
- **Lossless & Safe**:
  - Disabling atomically moves a skill directory to the sibling `skills-disabled/` folder;
  - Re-enabling moves it back intact to `skills/`;
  - **Zero files deleted and zero edits to `~/.gemini/config/config.json`**. Changes take effect on the next conversation turn.
- **Built-in `SKILL.md` Preview**: Inspect any skill's full documentation and bundled script count right inside the panel.
- **Native Theme Integration**: Uses `@modelcontextprotocol/ext-apps` host CSS variables (`applyDocumentTheme` & `applyHostStyleVariables`) to follow Antigravity light/dark themes seamlessly.

---

## Installation

> **Prerequisite**: **Node.js ≥ 18** (Node 20/22/24 recommended).

### Windows (PowerShell)

```powershell
git clone https://github.com/304523943/antigravity-skill-manager.git "$env:USERPROFILE\.gemini\config\plugins\skill-manager"
Set-Location "$env:USERPROFILE\.gemini\config\plugins\skill-manager"
npm install
npm run build:ui
```

### macOS / Linux

```bash
git clone https://github.com/304523943/antigravity-skill-manager.git ~/.gemini/config/plugins/skill-manager
cd ~/.gemini/config/plugins/skill-manager
npm install && npm run build:ui
```

> `npm run build:ui` bundles `@modelcontextprotocol/ext-apps` and the frontend into a self-contained single-file HTML view (`ui/dist/app.html`) with zero external bundler binaries required (and `server.mjs` also builds it automatically on first load if missing).  
> Antigravity discovers the plugin automatically. If the sidebar or plugin card cache hasn't refreshed yet, reload or restart the desktop app.

---

## Usage

1. **Interactive Panel**:
   - Click **Skill 开关管理** in Antigravity's left sidebar; or
   - Click **`+`** in the right side pane and select **Skill 开关管理**.
2. **Chat Commands**: Ask the agent directly in any conversation:
   - `"Open the skill manager panel"`
   - `"List my currently enabled and disabled custom skills"`
   - `"Disable the word-omml-to-mathtype skill"`
   - `"Re-enable chinese-academic-paper"`

---

## How It Works

```text
Enabled (auto-discovered by Antigravity)     Disabled (safely parked, not loaded)
~/.gemini/config/skills/<name>/       ⇄      ~/.gemini/config/skills-disabled/<name>/
~/.agents/skills/<name>/              ⇄      ~/.agents/skills-disabled/<name>/
```

- Only manages user skill directories containing `SKILL.md`; **built-in skills are never touched**.
- Includes path-traversal validation and destination collision checks to prevent accidental overwrites.

---

## Project Structure

```text
skill-manager/
├── plugin.json                # Antigravity plugin manifest
├── mcp_config.json            # MCP stdio server config (node ${PLUGIN_ROOT}/server.mjs)
├── server.mjs                 # MCP server exposing UI resource & toggle tools
├── package.json               # Dependencies, UI build script & test script
├── test/
│   └── server.test.mjs        # Unit tests exercising all MCP tools & safety checks
├── assets/
│   └── logo.svg               # Plugin icon
├── ui/
│   ├── app.js                 # Frontend logic powered by @modelcontextprotocol/ext-apps
│   └── build.mjs              # Zero-bundler-dependency builder -> ui/dist/app.html
├── skills/
│   └── skill-manager/
│       └── SKILL.md           # Companion skill for natural-language control
└── docs/
    └── screenshots/           # Light/Dark UI screenshots & usage guides
```

## Exposed MCP Tools

| Tool | Visibility | Description |
| :--- | :---: | :--- |
| `open_skill_manager` | Model + UI Entrypoint | Opens the interactive toggle panel (`aux_pane` & `global` entrypoints) |
| `toggle_skill` | Model + App | Enables or disables a single custom skill in the chosen scope |
| `app_list_skills` | App Only | Refreshes the live list of local custom skills from disk |
| `app_batch_toggle` | App Only | Batch enables or disables all skills in a scope |
| `app_read_skill` | App Only | Reads a skill's `SKILL.md` for the in-panel preview modal |

---

## License

[MIT](./LICENSE)
