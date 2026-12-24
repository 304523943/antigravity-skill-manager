---
name: skill-manager
description: >-
  Manages the user's custom Antigravity (~/.gemini/config/skills) and Agents
  (~/.agents/skills) skills via an interactive UI panel or direct toggle tools.
  Use whenever the user asks to open the skill manager, toggle/enable/disable
  custom skills, or inspect which custom skills are currently turned on or off.
---

# Skill Manager

Use the `skill-manager` MCP App tools (`skill-manager_manager` server):

- **Open visual toggle panel**: Call `open_skill_manager` (no arguments needed). It renders an interactive toggle dashboard in the side pane / inline where the user can turn individual or all custom skills ON/OFF and preview each `SKILL.md`.
- **Direct toggle from chat**: Call `toggle_skill` with `scope` (`"gemini"` for `~/.gemini/config/skills` or `"agents"` for `~/.agents/skills`), `name` (directory name), and `enabled` (`true`/`false`).

## How Toggling Works
- Enabled skills live in `~/.gemini/config/skills/<name>/` (or `~/.agents/skills/<name>/`).
- Disabled skills are moved safely to `~/.gemini/config/skills-disabled/<name>/` (or `~/.agents/skills-disabled/<name>/`) so Antigravity stops discovering them without losing any files or touching `config.json`.
- Changes take effect on the next conversation turn.
