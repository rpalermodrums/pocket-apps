/* SPDX-License-Identifier: MIT */
import { ClaspClient } from "/clasp/v1/client.mjs";

const clasp = ClaspClient.fromDocument();

const state = {
  providers: [],
  selected: null,
  workspace: null,
};

const els = {
  error: document.getElementById("error-banner"),
  search: document.getElementById("search-input"),
  domainFilter: document.getElementById("domain-filter"),
  roOnly: document.getElementById("ro-only"),
  listCount: document.getElementById("list-count"),
  providerList: document.getElementById("provider-list"),
  detailEmpty: document.getElementById("detail-empty"),
  detailPanel: document.getElementById("detail-panel"),
  pName: document.getElementById("p-name"),
  pDesc: document.getElementById("p-desc"),
  pBadges: document.getElementById("p-badges"),
  wsSelect: document.getElementById("workspace-select"),
  argsEditor: document.getElementById("args-editor"),
  runBtn: document.getElementById("run-btn"),
  copyBtn: document.getElementById("copy-sdk-btn"),
  copyStatus: document.getElementById("copy-status"),
  callError: document.getElementById("call-error"),
  callResultWrap: document.getElementById("call-result-wrap"),
  callResult: document.getElementById("call-result"),
  schemaPre: document.getElementById("schema-pre"),
  sdkPre: document.getElementById("sdk-pre"),
  auditCount: document.getElementById("audit-count"),
  auditTbody: document.getElementById("audit-tbody"),
  refreshAuditBtn: document.getElementById("refresh-audit-btn"),
};

function pill(text, cls = "") {
  const span = document.createElement("span");
  span.className = cls ? `pk-pill ${cls}` : "pk-pill";
  span.textContent = text;
  return span;
}

function skeletonFromSchema(schema) {
  const props = schema.properties || {};
  const required = new Set(schema.required || []);
  const out = {};
  for (const [key, prop] of Object.entries(props)) {
    if (!required.has(key)) continue;
    if ("default" in prop) {
      out[key] = prop.default;
    } else if (prop.type === "string") {
      out[key] = key === "request_id" ? clasp.newRequestId("req") : "";
    } else if (prop.type === "integer" || prop.type === "number") {
      out[key] = 0;
    } else if (prop.type === "boolean") {
      out[key] = false;
    } else if (prop.type === "array") {
      out[key] = [];
    } else if (prop.type === "object") {
      out[key] = {};
    } else {
      out[key] = null;
    }
  }
  return out;
}

function updateSdkSnippet(name, argsText) {
  const cleanArgs = argsText.trim() || "{}";
  els.sdkPre.textContent = [
    'import { ClaspClient } from "/clasp/v1/client.mjs";',
    "",
    "const clasp = ClaspClient.fromDocument();",
    `const receipt = await clasp.call(${JSON.stringify(name)}, ${cleanArgs});`,
    "console.log(receipt);",
  ].join("\n");
}

function renderList() {
  const q = els.search.value.trim().toLowerCase();
  const domain = els.domainFilter.value;
  const roOnly = els.roOnly.checked;

  const filtered = state.providers.filter((p) => {
    if (domain && p.domain !== domain) return false;
    if (roOnly && !p.read_only) return false;
    if (q && !p.name.toLowerCase().includes(q) && !(p.description || "").toLowerCase().includes(q)) return false;
    return true;
  });

  els.listCount.textContent = `${filtered.length} of ${state.providers.length} providers`;
  els.providerList.replaceChildren(
    ...filtered.map((p) => {
      const li = document.createElement("li");
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "exp-item";
      btn.setAttribute("aria-selected", String(state.selected && state.selected.name === p.name));
      const strong = document.createElement("strong");
      strong.textContent = p.name;
      const meta = document.createElement("span");
      meta.textContent = `${p.domain} · ${p.read_only ? "read-only" : "write"}${p.gateway_allowed ? "" : " · blocked"}`;
      btn.append(strong, meta);
      btn.addEventListener("click", () => selectProvider(p.name));
      li.append(btn);
      return li;
    }),
  );
}

async function selectProvider(name) {
  els.callError.hidden = true;
  els.callResultWrap.hidden = true;
  els.copyStatus.textContent = "";
  try {
    const detail = await clasp.providerSchema(name);
    state.selected = detail;
    els.detailEmpty.hidden = true;
    els.detailPanel.hidden = false;
    els.pName.textContent = detail.name;
    els.pDesc.textContent = detail.description;
    els.pBadges.replaceChildren(
      pill(detail.domain),
      pill(detail.read_only ? "read-only" : "write", detail.read_only ? "pk-pill-measurement" : "pk-pill-authored"),
      pill(detail.gateway_allowed ? "gateway allowed" : "blocked by policy", detail.gateway_allowed ? "pk-pill-measurement" : "pk-pill-warn"),
    );
    const skeleton = JSON.stringify(skeletonFromSchema(detail.input_schema), null, 2);
    els.argsEditor.value = skeleton;
    els.schemaPre.textContent = JSON.stringify(detail.input_schema, null, 2);
    updateSdkSnippet(detail.name, skeleton);
    els.runBtn.disabled = !detail.gateway_allowed;
    renderList();
  } catch (err) {
    els.error.hidden = false;
    els.error.textContent = err.message;
  }
}

async function runSelected() {
  if (!state.selected) return;
  els.callError.hidden = true;
  els.callResultWrap.hidden = true;
  let parsedArgs;
  try {
    parsedArgs = JSON.parse(els.argsEditor.value || "{}");
  } catch (err) {
    els.callError.hidden = false;
    els.callError.textContent = `Invalid JSON: ${err.message}`;
    return;
  }
  els.runBtn.disabled = true;
  try {
    const res = await clasp.call(state.selected.name, parsedArgs, { workspace: state.workspace });
    els.callResultWrap.hidden = false;
    els.callResult.textContent = JSON.stringify(res, null, 2);
  } catch (err) {
    els.callError.hidden = false;
    els.callError.replaceChildren();
    const strong = document.createElement("strong");
    strong.textContent = `${err.code || "error"} (HTTP ${err.status || "?"}): ${err.message}`;
    els.callError.append(strong);
    if (err.hint) {
      const span = document.createElement("span");
      span.className = "pk-alert-hint";
      span.textContent = err.hint;
      els.callError.append(span);
    }
  } finally {
    els.runBtn.disabled = !state.selected.gateway_allowed;
    await refreshAudit();
  }
}

async function refreshAudit() {
  try {
    const data = await clasp.audit({ limit: 30 });
    const entries = (data.entries || []).slice().reverse();
    els.auditCount.textContent = `${entries.length} recent call${entries.length === 1 ? "" : "s"}`;
    els.auditTbody.replaceChildren(
      ...entries.map((e) => {
        const tr = document.createElement("tr");
        const cells = [
          e.provider,
          String(e.status),
          e.error_code || "ok",
          e.actor_kind || "—",
          `${e.duration_ms} ms`,
        ];
        for (const text of cells) {
          const td = document.createElement("td");
          td.textContent = text;
          tr.append(td);
        }
        return tr;
      }),
    );
  } catch {
    // Audit log is best-effort display
  }
}

els.search.addEventListener("input", renderList);
els.domainFilter.addEventListener("change", renderList);
els.roOnly.addEventListener("change", renderList);
els.argsEditor.addEventListener("input", () => {
  if (state.selected) updateSdkSnippet(state.selected.name, els.argsEditor.value);
});
els.runBtn.addEventListener("click", runSelected);
els.refreshAuditBtn.addEventListener("click", refreshAudit);
els.wsSelect.addEventListener("change", () => {
  state.workspace = els.wsSelect.value;
});
els.copyBtn.addEventListener("click", async () => {
  try {
    await navigator.clipboard.writeText(els.sdkPre.textContent);
    els.copyStatus.textContent = "Copied snippet.";
  } catch {
    els.copyStatus.textContent = "Select and copy the snippet below.";
  }
});

async function init() {
  try {
    const [info, list] = await Promise.all([clasp.info(), clasp.providers()]);
    state.workspace = info.default_workspace;
    state.providers = list.providers || [];
    els.wsSelect.replaceChildren(
      ...info.workspaces.map((ws) => {
        const opt = document.createElement("option");
        opt.value = ws.alias;
        opt.textContent = ws.read_only ? `${ws.alias} (read-only)` : ws.alias;
        return opt;
      }),
    );
    for (const d of list.domains || []) {
      const opt = document.createElement("option");
      opt.value = d;
      opt.textContent = d;
      els.domainFilter.append(opt);
    }
    renderList();
    await selectProvider("capabilities_list");
    await refreshAudit();
  } catch (err) {
    els.error.hidden = false;
    els.error.textContent = err.message;
  }
}

init();
