<div align="center">

<img src="./assets/logo.svg" width="84" height="84" alt="Antigravity Skill Manager Logo" />

# Antigravity Skill Manager

**可视化管理你本地自定义 Skills 的 Antigravity MCP App 插件**  
*A visual MCP App plugin for Google Antigravity to toggle local custom Skills on/off without touching `config.json`.*

[English](./README.md) | **简体中文**

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](./LICENSE)
[![Node.js](https://img.shields.io/badge/Node.js-%E2%89%A518-339933.svg)](https://nodejs.org/)
[![MCP App](https://img.shields.io/badge/MCP-App%20(SEP--1865)-6366f1.svg)](https://github.com/modelcontextprotocol/ext-apps)
[![M8ven Verified](https://m8ven.ai/badge/mcp/304523943-antigravity-skill-manager-ne6sga?variant=verified&v=566c22954cc1c622267683b6c72c796c)](https://m8ven.ai/mcp/304523943-antigravity-skill-manager-ne6sga?s=readme)

<br />

![Usage Guide](./docs/screenshots/usage-guide.png)

</div>

---

## 为什么需要这个插件？

在 Antigravity 中，放到全局目录 `~/.gemini/config/skills/` 或 `~/.agents/skills/` 下的自定义 Skill 会被自动发现并一直处于激活状态；当本地积累的 Skill 越来越多时，往往需要按当前任务灵活关闭不需要的 Skill（减少上下文干扰或避免触发冲突），但手动移动目录既繁琐又容易出错。

**Antigravity Skill Manager** 基于 MCP Apps（SEP-1865）构建，直接嵌入 Antigravity 侧边栏与辅助窗格，让你像管理浏览器扩展一样，一键控制每一个自定义 Skill 的开启与关闭。

---

## 界面展示

### 亮色主题（Light Mode）
![Panel Light](./docs/screenshots/panel-light.png)

### 暗色主题（Dark Mode，自动跟随 Antigravity 主题切换）
![Panel Dark](./docs/screenshots/panel-dark.png)

### `SKILL.md` 快速预览弹窗
![Preview Modal](./docs/screenshots/preview-modal.png)

---

## 核心特性

- **三种入口随手打开**：支持 Antigravity **左侧边栏（Global View）**、**右侧辅助窗格 `+` 菜单（Aux Pane）** 以及**对话内自然语言调用**。
- **双目录统一管理**：自动发现并分组展示 `~/.gemini/config/skills/`（全局 Antigravity Skills）与 `~/.agents/skills/`（Agents Skills），以后新添加的 Skill 刷新即出现。
- **单个与批量开关**：支持逐个切换开关、当前分组一键「全开 / 全关」以及实时关键词过滤搜索。
- **安全无损、零配置入侵**：
  - 关闭时将 Skill 目录原子移动至同级 `skills-disabled/` 目录；
  - 开启时原样移回 `skills/`；
  - **不删除任何脚本/文件，绝不读写 `~/.gemini/config/config.json`**，切换后在下一轮对话生效。
- **内置 `SKILL.md` 预览**：无需切回文件管理器即可查看每个 Skill 的说明文档与附带脚本数量。
- **原生主题适配**：通过 `@modelcontextprotocol/ext-apps` 接收宿主 CSS 变量，明暗主题无缝切换。

---

## 快速安装

> 前置条件：本机已安装 **Node.js ≥ 18**（推荐 Node 20/22/24）。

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

> `npm run build:ui` 会将 `@modelcontextprotocol/ext-apps` 与前端代码打包为单文件自包含页面 `ui/dist/app.html`（即使未手动构建，`server.mjs` 首次读取面板时也会自动生成）。  
> 安装完成后 Antigravity 会自动发现该插件；若侧边栏或插件页暂未刷新，重启一次桌面客户端即可看到入口。

---

## 使用方法

1. **可视化面板**：
   - 在 Antigravity 左侧边栏点击 **Skill 开关管理**；或
   - 在右侧辅助窗格点击 **`+`**，选择 **Skill 开关管理**。
2. **自然语言操控**：在任意对话中直接发送：
   - `打开 Skill 开关管理面板`
   - `列出我当前开启和关闭的自定义 Skill`
   - `帮我关闭 chinese-academic-paper 这个 skill`
   - `把 word-omml-to-mathtype 重新开启`

---

## 工作原理

```text
开启状态（Antigravity 自动发现）           关闭状态（安全暂存，不加载）
~/.gemini/config/skills/<name>/    ⇄     ~/.gemini/config/skills-disabled/<name>/
~/.agents/skills/<name>/           ⇄     ~/.agents/skills-disabled/<name>/
```

- 仅处理包含 `SKILL.md` 的用户自定义 Skill 目录，**绝不触碰内置 Skills**。
- 内置路径穿越校验与同名冲突保护：若目标目录已存在同名文件夹会中止移动并给出提示，防止覆盖。

---

## 项目结构

```text
skill-manager/
├── plugin.json                # Antigravity 插件清单
├── mcp_config.json            # MCP 服务端启动配置（node ${PLUGIN_ROOT}/server.mjs）
├── server.mjs                 # stdio MCP Server（提供 UI 资源与开关工具）
├── package.json               # 依赖、UI 构建与测试脚本
├── test/
│   └── server.test.mjs        # 覆盖全部 MCP 工具与安全校验的单元测试
├── assets/
│   └── logo.svg               # 插件图标
├── ui/
│   ├── app.js                 # 前端交互逻辑（基于 @modelcontextprotocol/ext-apps）
│   └── build.mjs              # 零额外打包器依赖，输出单文件 ui/dist/app.html
├── skills/
│   └── skill-manager/
│       └── SKILL.md           # 配套技能说明（支持自然语言调用）
└── docs/
    └── screenshots/           # 展示截图与使用指南图
```

## 暴露的 MCP 工具

| 工具名 | 可见范围 | 说明 |
| :--- | :---: | :--- |
| `open_skill_manager` | Model + UI Entrypoint | 打开交互式开关管理面板（绑定 `aux_pane` 与 `global` 入口） |
| `toggle_skill` | Model + App | 开启或关闭指定分组下的单个自定义 Skill |
| `app_list_skills` | App Only | 刷新本地自定义 Skill 列表 |
| `app_batch_toggle` | App Only | 批量开启或关闭当前分组的全部 Skill |
| `app_read_skill` | App Only | 读取指定 Skill 的 `SKILL.md` 原文用于弹窗预览 |

---

## License

[MIT](./LICENSE)
