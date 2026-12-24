// Uses window.__MCP_APPS__ injected by ui/build.mjs from @modelcontextprotocol/ext-apps
const { App, applyDocumentTheme, applyHostStyleVariables, applyHostFonts } = window.__MCP_APPS__;

const state = {
  skills: [],
  scopes: [],
  activeScope: "gemini",
  query: "",
  busyKeys: new Set(),
  batchBusy: false,
  loading: true,
  toastTimer: null,
};

const app = new App({ name: "skill-manager", version: "1.0.0" }, {});

function el(id) {
  return document.getElementById(id);
}

function escapeHtml(s) {
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function showToast(msg, isError = false) {
  const t = el("toast");
  t.textContent = msg;
  t.className = "toast show" + (isError ? " error" : "");
  clearTimeout(state.toastTimer);
  state.toastTimer = setTimeout(() => {
    t.className = "toast";
  }, 3200);
}

function applyData(payload, preferInitialScope = false) {
  if (!payload || !Array.isArray(payload.skills)) return;
  state.skills = payload.skills;
  state.scopes = payload.scopes || [];
  state.loading = false;
  if (preferInitialScope) {
    const init = payload.initialScope || "gemini";
    const geminiHasAny = state.skills.some((s) => s.scope === "gemini");
    if (init === "gemini" && !geminiHasAny && state.skills.length > 0) {
      state.activeScope = "all";
    } else {
      state.activeScope = init;
    }
  }
  render();
}

function getFilteredSkills() {
  const q = state.query.trim().toLowerCase();
  return state.skills.filter((s) => {
    if (state.activeScope !== "all" && s.scope !== state.activeScope) return false;
    if (!q) return true;
    return (
      s.name.toLowerCase().includes(q) ||
      s.dirName.toLowerCase().includes(q) ||
      s.description.toLowerCase().includes(q)
    );
  });
}

function renderTabs() {
  const tabsEl = el("tabs");
  const totalAll = state.skills.length;
  const onAll = state.skills.filter((s) => s.enabled).length;
  const items = [
    ...state.scopes.map((sc) => ({
      id: sc.id,
      label: sc.label,
      badge: `${sc.enabledCount}/${sc.total}`,
      hint: sc.hint,
    })),
    { id: "all", label: "全部", badge: `${onAll}/${totalAll}`, hint: "所有用户自定义目录" },
  ];

  tabsEl.innerHTML = items
    .map(
      (t) => `
      <button class="tab ${state.activeScope === t.id ? "active" : ""}" data-scope="${t.id}" title="${escapeHtml(t.hint)}">
        <span>${escapeHtml(t.label)}</span>
        <span class="tab-count">${escapeHtml(t.badge)}</span>
      </button>
    `,
    )
    .join("");

  tabsEl.querySelectorAll(".tab").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.activeScope = btn.dataset.scope;
      render();
    });
  });
}

function renderList() {
  const listEl = el("skill-list");
  const statsEl = el("header-stats");
  const totalOn = state.skills.filter((s) => s.enabled).length;
  statsEl.textContent = `已开启 ${totalOn} / 共 ${state.skills.length}`;

  const activeScopeObj = state.scopes.find((s) => s.id === state.activeScope);
  const pathBar = el("path-hint");
  if (activeScopeObj) {
    pathBar.textContent = `启用目录：${activeScopeObj.hint}  |  停用目录：${activeScopeObj.hint}-disabled（不删除文件，下一轮对话生效）`;
  } else {
    pathBar.textContent = "开启的 Skill 位于 skills/，关闭时安全移至同级 skills-disabled/（不删除文件，下一轮对话生效）";
  }

  if (state.loading) {
    listEl.innerHTML = `<div class="empty">正在读取本地自定义 Skill 列表…</div>`;
    return;
  }

  const items = getFilteredSkills();
  if (items.length === 0) {
    listEl.innerHTML = `
      <div class="empty">
        <div class="empty-title">${state.query ? "没有匹配的 Skill" : "该目录下暂无自定义 Skill"}</div>
        <div class="empty-sub">把包含 SKILL.md 的文件夹放到 ~/.gemini/config/skills/ 下，点击右上角刷新即可管理。</div>
      </div>
    `;
    return;
  }

  listEl.innerHTML = items
    .map((s) => {
      const key = `${s.scope}:${s.dirName}`;
      const busy = state.busyKeys.has(key) || state.batchBusy;
      return `
        <div class="card ${s.enabled ? "is-on" : "is-off"}">
          <div class="card-main">
            <div class="card-top">
              <span class="status-dot ${s.enabled ? "on" : "off"}"></span>
              <span class="skill-name">${escapeHtml(s.name)}</span>
              ${state.activeScope === "all" ? `<span class="pill">${escapeHtml(s.scopeLabel)}</span>` : ""}
              ${s.scriptCount > 0 ? `<span class="pill pill-subtle">${s.scriptCount} 个脚本</span>` : ""}
              <span class="status-label ${s.enabled ? "on" : "off"}">${s.enabled ? "已开启" : "已关闭"}</span>
            </div>
            <div class="skill-desc">${escapeHtml(s.description)}</div>
            <div class="card-meta">
              <span class="dir-tag" title="${escapeHtml(s.path)}">${escapeHtml(s.dirName)}</span>
              <button class="link-btn" data-action="preview" data-scope="${s.scope}" data-name="${escapeHtml(s.dirName)}">查看 SKILL.md</button>
            </div>
          </div>
          <div class="card-control">
            <label class="switch ${busy ? "disabled" : ""}" title="${s.enabled ? "点击关闭该 Skill" : "点击开启该 Skill"}">
              <input type="checkbox" ${s.enabled ? "checked" : ""} ${busy ? "disabled" : ""} data-scope="${s.scope}" data-name="${escapeHtml(s.dirName)}" />
              <span class="slider"></span>
            </label>
          </div>
        </div>
      `;
    })
    .join("");

  listEl.querySelectorAll('input[type="checkbox"]').forEach((chk) => {
    chk.addEventListener("change", async (e) => {
      const scope = chk.dataset.scope;
      const name = chk.dataset.name;
      const nextEnabled = chk.checked;
      await handleToggle(scope, name, nextEnabled);
    });
  });

  listEl.querySelectorAll('[data-action="preview"]').forEach((btn) => {
    btn.addEventListener("click", () => {
      openPreview(btn.dataset.scope, btn.dataset.name);
    });
  });
}

function render() {
  renderTabs();
  renderList();
  el("btn-enable-all").disabled = state.batchBusy;
  el("btn-disable-all").disabled = state.batchBusy;
  el("btn-refresh").disabled = state.batchBusy;
}

async function handleToggle(scope, name, enabled) {
  const key = `${scope}:${name}`;
  state.busyKeys.add(key);
  render();
  try {
    const res = await app.callServerTool({
      name: "toggle_skill",
      arguments: { scope, name, enabled },
    });
    if (res?.isError) {
      throw new Error(res.content?.[0]?.text || "切换失败");
    }
    if (res?.structuredContent) {
      applyData(res.structuredContent, false);
      showToast(res.structuredContent.notice || (enabled ? `已开启 ${name}` : `已关闭 ${name}`));
    } else {
      await refreshList();
    }
  } catch (err) {
    showToast(`操作失败：${err.message || err}`, true);
    await refreshList();
  } finally {
    state.busyKeys.delete(key);
    render();
  }
}

async function handleBatch(enabled) {
  state.batchBusy = true;
  render();
  try {
    const res = await app.callServerTool({
      name: "app_batch_toggle",
      arguments: { scope: state.activeScope, enabled },
    });
    if (res?.isError) {
      throw new Error(res.content?.[0]?.text || "批量操作失败");
    }
    if (res?.structuredContent) {
      applyData(res.structuredContent, false);
      showToast(res.structuredContent.notice || "批量操作完成");
    }
  } catch (err) {
    showToast(`批量操作失败：${err.message || err}`, true);
  } finally {
    state.batchBusy = false;
    render();
  }
}

async function refreshList(silent = false) {
  try {
    const res = await app.callServerTool({
      name: "app_list_skills",
      arguments: {},
    });
    if (res?.structuredContent) {
      applyData(res.structuredContent, false);
      if (!silent) showToast("已刷新本地 Skill 列表");
    }
  } catch (err) {
    if (!silent) showToast(`刷新失败：${err.message || err}`, true);
  }
}

async function openPreview(scope, name) {
  const modal = el("modal");
  el("modal-title").textContent = `${name} — SKILL.md`;
  el("modal-path").textContent = "";
  el("modal-body").textContent = "加载中…";
  modal.classList.add("open");

  try {
    const res = await app.callServerTool({
      name: "app_read_skill",
      arguments: { scope, name },
    });
    if (res?.isError) throw new Error(res.content?.[0]?.text || "读取失败");
    const sc = res?.structuredContent || {};
    el("modal-path").textContent = sc.filePath || "";
    el("modal-body").textContent = sc.content || "（空文件）";
  } catch (err) {
    el("modal-body").textContent = `无法读取 SKILL.md：${err.message || err}`;
  }
}

function closeModal() {
  el("modal").classList.remove("open");
}

function bindEvents() {
  el("search").addEventListener("input", (e) => {
    state.query = e.target.value;
    renderList();
  });
  el("btn-refresh").addEventListener("click", () => refreshList(false));
  el("btn-enable-all").addEventListener("click", () => handleBatch(true));
  el("btn-disable-all").addEventListener("click", () => handleBatch(false));
  el("modal-close").addEventListener("click", closeModal);
  el("modal").addEventListener("click", (e) => {
    if (e.target === el("modal")) closeModal();
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") closeModal();
  });
}

function applyThemeContext(ctx) {
  if (!ctx) return;
  if (ctx.theme) applyDocumentTheme(ctx.theme);
  if (ctx.styles?.variables) applyHostStyleVariables(ctx.styles.variables);
  if (ctx.styles?.css?.fonts) applyHostFonts(ctx.styles.css.fonts);
}

// Register handlers BEFORE connect()
app.ontoolinput = () => {
  if (state.skills.length === 0) {
    state.loading = true;
    render();
  }
};

app.ontoolresult = (result) => {
  if (result?.structuredContent) {
    applyData(result.structuredContent, true);
  }
};

app.onhostcontextchanged = (ctx) => {
  applyThemeContext(ctx);
};

bindEvents();

try {
  await app.connect();
  applyThemeContext(app.getHostContext());
  // If opened from sidebar/aux_pane before toolresult arrives or empty, pull live state
  if (state.skills.length === 0) {
    await refreshList(true);
  }
} catch (err) {
  state.loading = false;
  el("skill-list").innerHTML = `<div class="empty">连接 MCP 宿主失败：${escapeHtml(err.message || err)}</div>`;
}
