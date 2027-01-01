const editor = ace.edit("editor");
editor.setTheme("ace/theme/chrome");
editor.getSession().setMode("ace/mode/json");
editor.setOptions({ fontSize: "13px", showPrintMargin: false });

const $ = (id) => document.getElementById(id);
const btnImport = $("btn_import");
const btnExport = $("btn_export");
const btnCopy = $("btn_copy");
const btnDownload = $("btn_download");
const btnFormat = $("btn_format");
const btnClear = $("btn_clear");
const fileInput = $("file_input");
const feedback = $("feedback");
const charCount = $("char_count");
const contextBar = $("context_bar");
const contextBadge = $("context_badge");
const contextTitle = $("context_title");
const contextDetail = $("context_detail");

const SLICE_MARKER = "__desmosTio";
const COLORS = { ok: "#2ecc71", error: "#e74c3c", warn: "#d68910", info: "#7f8c8d" };
const EXPORT_LABELS = {
    "3d": "Export 3D Graph",
    geometry: "Export Geometry",
    scientific: "Export Scientific",
    fourfunction: "Export Four-Function",
    matrix: "Export Matrix",
};
const CALC_BADGES = {
    "3d": "Calculator · 3D",
    geometry: "Calculator · Geometry",
    scientific: "Calculator · Scientific",
    fourfunction: "Calculator · 4-Function",
    matrix: "Calculator · Matrix",
    "2d": "Calculator · 2D",
};
const NB_GRAPH_BADGES = { "3d": "Notebook · 3D", geometry: "Notebook · Geometry", "2d": "Notebook · 2D" };
const DOWNLOAD_FILES = {
    "notebook-full": "desmos-notebook.json",
    "notebook-slice": "desmos-notebook-selection.json",
    matrix: "desmos-matrix.json",
    "3d": "desmos-3d-graph.json",
    geometry: "desmos-geometry.json",
    scientific: "desmos-scientific.json",
    fourfunction: "desmos-fourfunction.json",
};

let activeTab = null;
let onDesmosPage = false;
let currentContext = null;
let contextSeq = 0;
let lastTabSignature = "";
let editorMeta = { kind: "empty", valid: false, data: null };

btnImport.disabled = true;
btnExport.disabled = true;

const isObj = (v) => Boolean(v && typeof v === "object" && !Array.isArray(v));
const lowerFirst = (s) => (s ? s[0].toLowerCase() + s.slice(1) : "");
const isValidJson = (s) => { try { JSON.parse(s); return true; } catch { return false; } };
const getSliceMarker = (d) => (d && d[SLICE_MARKER] && d[SLICE_MARKER].kind === "notebook-slice" ? d[SLICE_MARKER] : null);
const isNotebookState = (d) => isObj(d) && typeof d.version === "number" && isObj(d.cells) && isObj(d.doc) && Array.isArray(d.doc.content);
const isGraphState = (d) => isObj(d) && !isNotebookState(d) && isObj(d.graph) && isObj(d.expressions) && Array.isArray(d.expressions.list);
const isBasicCalcState = (d) => isObj(d) && !isNotebookState(d) && !isGraphState(d) && isObj(d.expressions) && Array.isArray(d.expressions.list) && isObj(d.settings);
const isMatrixState = (d) => isObj(d) && !isNotebookState(d) && !isGraphState(d) && isObj(d.expressions) && Array.isArray(d.order);

function errorText(err) {
    const msg = (err && err.message) || String(err);
    return /Receiving end does not exist|Could not establish connection/i.test(msg)
        ? msg + " - reload the Desmos tab after installing the extension"
        : msg;
}

function graphTypeOf(d) {
    const g = d && d.graph;
    if (g && (g.product === "graphing-3d" || g.threeDMode === true)) return "3d";
    if (g && (g.product === "geometry-calculator" || g.product === "geometry")) return "geometry";
    return "2d";
}

function classifyEditorValue(value) {
    const trimmed = (value || "").trim();
    if (!trimmed) return { kind: "empty", valid: false, data: null };
    let data;
    try { data = JSON.parse(trimmed); } catch { return { kind: "invalid", valid: false, data: null }; }
    if (isNotebookState(data)) return { kind: getSliceMarker(data) ? "notebook-slice" : "notebook-full", valid: true, data };
    if (isGraphState(data)) return { kind: "graph", valid: true, data, graphType: graphTypeOf(data) };
    if (isMatrixState(data)) return { kind: "matrix", valid: true, data, graphType: "matrix" };
    if (isBasicCalcState(data)) {
        return { kind: "basic-calc", valid: true, data, graphType: data.settings.degreeMode === false ? "fourfunction" : "scientific" };
    }
    return { kind: "json", valid: true, data };
}

function wrapNativeNotebookPayload(payload) {
    const json = JSON.stringify({ type: "application/desmos-notebook+json", data: payload })
        .replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    return `<div data-dcg-clipboard-format="dcg-notebook-slice" data-dcg-clipboard-payload="${json}"></div>`;
}

function buildNotebookClipboardHtml(state) {
    const marker = getSliceMarker(state);
    const slice = marker && marker.slice && Array.isArray(marker.slice.content)
        ? marker.slice
        : { content: state.doc.content, openStart: 0, openEnd: 0 };
    return wrapNativeNotebookPayload({ slice, cells: state.cells || {} });
}

function buildGraphNotebookClipboardHtml(graphState) {
    const id = "desmos-tio-graph";
    return wrapNativeNotebookPayload({
        slice: { content: [{ type: "graph-cell", attrs: { id } }] },
        cells: { [id]: { id, type: "graph-cell", calculatorState: graphState } },
    });
}

function buildCalcExpressionsNotebookClipboardHtml(data) {
    const lines = [];
    if (isBasicCalcState(data)) {
        for (const item of data.expressions.list) {
            if (item && typeof item.latex === "string" && item.latex.trim()) lines.push(item.latex.trim());
        }
    } else if (isMatrixState(data)) {
        for (const id of data.order) {
            const item = data.expressions[id];
            if (!item) continue;
            if (item.type === "latex" && typeof item.latex === "string" && item.latex.trim()) {
                lines.push(item.latex.trim());
            } else if (item.type === "matrix" && Array.isArray(item.matrix)) {
                const rows = item.matrix
                    .map((r) => (Array.isArray(r) ? r.map((v) => (v == null || v === "" ? "0" : String(v))).join("&") : ""))
                    .join("\\\\");
                lines.push((item.variable ? item.variable + "=" : "") + "\\begin{bmatrix}" + rows + "\\end{bmatrix}");
            }
        }
    }
    const rows = [];
    const cells = {};
    (lines.length ? lines : [""]).forEach((latex, idx) => {
        const id = "desmos-tio-expr-" + idx;
        cells[id] = { id, type: "expression-cell", latex };
        rows.push({ type: "row", content: [{ type: "column", content: [{ type: "expression-cell", attrs: { id } }] }] });
    });
    return wrapNativeNotebookPayload({ slice: { content: rows, openStart: 0, openEnd: 0 }, cells });
}

function setFeedback(msg, type = "ok") {
    feedback.textContent = msg;
    feedback.style.color = COLORS[type] || COLORS.ok;
}

function exportLabelFor(ctx) {
    if (!ctx || !ctx.ok) return "Export";
    if (ctx.kind === "notebook-slice") return "Export Selection";
    if (ctx.kind === "notebook-full") return "Export Notebook";
    return EXPORT_LABELS[ctx.graphType] || "Export Graph";
}

function importActionFor(meta, ctx) {
    if (!meta.valid) return { label: "Import", title: "Import JSON into Desmos (Ctrl+I)" };
    const nb = Boolean(ctx && ctx.ok && ctx.surface === "notebook");
    if (meta.kind === "graph") {
        if (!nb) return { label: "Import Graph", title: "Load this graph JSON into the current page (Ctrl+I)" };
        if (ctx.kind !== "graph") return { label: "Insert Graph Cell", title: "Insert this graph JSON as a new graph cell in the Notebook (Ctrl+I)" };
        return ctx.scope === "fullscreen"
            ? { label: "Import to Fullscreen", title: "Replace the fullscreen graph with this JSON (Ctrl+I)" }
            : { label: "Import into Cell", title: "Replace the selected graph cell with this JSON (Ctrl+I)" };
    }
    if (meta.kind === "notebook-slice") {
        return {
            label: "Paste Selection",
            title: nb && ctx.scope === "fullscreen"
                ? "Close the fullscreen graph before pasting a Notebook slice (Ctrl+I)"
                : nb ? "Paste this Notebook slice at the current selection (Ctrl+I)" : "Open a Notebook tab to paste this slice (Ctrl+I)",
        };
    }
    if (meta.kind === "matrix") {
        return nb
            ? { label: "Insert Expressions", title: "Insert these Matrix calculator expressions into the Notebook (Ctrl+I)" }
            : { label: "Import Matrix", title: "Load this Matrix calculator JSON into the current page (Ctrl+I)" };
    }
    if (meta.kind === "basic-calc") {
        return nb
            ? { label: "Insert Expressions", title: "Insert these calculator expressions into the Notebook (Ctrl+I)" }
            : { label: "Import Calculator", title: "Load this Scientific / Four-Function JSON into the current page (Ctrl+I)" };
    }
    if (meta.kind === "notebook-full") {
        return {
            label: "Import Notebook",
            title: nb ? "Replace the whole notebook with this JSON (Ctrl+I)" : "Open a Notebook tab to import this notebook JSON (Ctrl+I)",
        };
    }
    return { label: "Import", title: "Import this JSON into the current Desmos page (Ctrl+I)" };
}

function contextDisplay(ctx, loading) {
    if (loading) {
        return { kind: "loading", badge: "Checking", title: "Checking current tab…", detail: "Reading the Notebook selection or graph on this page." };
    }
    if (!ctx || !ctx.ok) {
        return ctx && ctx.reason === "not-desmos"
            ? { kind: "inactive", badge: "Inactive", title: "No Desmos tab", detail: "Open a Desmos graph, 3D graph, or Notebook to export or import." }
            : { kind: "inactive", badge: "Unavailable", title: "Desmos page not reachable", detail: (ctx && ctx.error) || "Reload the Desmos tab and try again." };
    }
    if (ctx.surface === "notebook") {
        if (ctx.kind === "graph") {
            const fs = ctx.scope === "fullscreen";
            return {
                kind: "graph",
                badge: NB_GRAPH_BADGES[ctx.graphType] || NB_GRAPH_BADGES["2d"],
                title: ctx.label || (fs ? "Fullscreen graph" : "Selected graph cell"),
                detail: fs
                    ? "Export reads the live graph open in fullscreen. Import graph JSON to replace this cell."
                    : "Export reads only the selected graph cell. Import graph JSON to replace this cell.",
            };
        }
        if (ctx.kind === "notebook-slice") {
            const title = ctx.label || "Highlighted selection";
            const each = /^Selected /.test(title) ? "selected" : "highlighted";
            return { kind: "notebook-slice", badge: "Notebook · Selection", title, detail: `Export and Copy use only the ${each} content. Import pastes a slice at the current selection.` };
        }
        return {
            kind: "notebook-full",
            badge: "Notebook",
            title: "Whole notebook",
            detail: "Nothing is highlighted, so Export uses the whole notebook. Highlight notes or select a graph for a smaller export.",
        };
    }
    const type = ctx.graphType || "2d";
    const isNonGraph = type === "scientific" || type === "fourfunction" || type === "matrix";
    return {
        kind: "graph",
        badge: CALC_BADGES[type] || CALC_BADGES["2d"],
        title: ctx.label || (type === "3d" ? "3D graph" : "2D graph"),
        detail: isNonGraph ? "Export and Import use all expressions on this calculator." : "Export and Import use the whole graph on this page.",
    };
}

function renderContext(loading = false) {
    const view = contextDisplay(currentContext, loading);
    contextBar.dataset.kind = view.kind;
    contextBadge.textContent = view.badge;
    contextTitle.textContent = view.title;
    contextDetail.textContent = view.detail;
}

function editorCompatibility(meta, ctx) {
    const ok = Boolean(ctx && ctx.ok);
    const nb = ok && ctx.surface === "notebook";
    if (meta.kind === "graph") {
        return nb && ctx.kind !== "graph"
            ? { message: "✓ Valid graph JSON — will insert as a new graph cell", type: "ok" }
            : { message: "✓ Valid graph JSON", type: "ok" };
    }
    if (meta.kind === "notebook-slice") {
        if (ok && !nb) return { message: "⚠ Notebook slice JSON — open a Notebook tab to import", type: "warn" };
        if (nb && ctx.scope === "fullscreen") return { message: "⚠ Notebook slice JSON — close the fullscreen graph first", type: "warn" };
        return { message: "✓ Valid Notebook slice JSON", type: "ok" };
    }
    if (meta.kind === "notebook-full") {
        return ok && !nb
            ? { message: "⚠ Notebook JSON — open a Notebook tab to import", type: "warn" }
            : { message: "✓ Valid notebook JSON", type: "ok" };
    }
    if (meta.kind === "matrix") {
        return nb
            ? { message: "✓ Valid Matrix JSON — will insert as Notebook expressions", type: "ok" }
            : { message: "✓ Valid Matrix calculator JSON", type: "ok" };
    }
    if (meta.kind === "basic-calc") {
        return nb
            ? { message: "✓ Valid Calculator JSON — will insert as Notebook expressions", type: "ok" }
            : { message: "✓ Valid Scientific / Four-Function JSON", type: "ok" };
    }
    return { message: "⚠ Valid JSON — not a Desmos calculator, graph, or notebook state", type: "warn" };
}

function updateEditorFeedback() {
    if (!onDesmosPage) return setFeedback("Not on Desmos page", "error");
    if (!editor.getValue().trim()) return setFeedback("");
    if (!editorMeta.valid) return setFeedback("✗ Invalid JSON — check syntax", "error");
    const compat = editorCompatibility(editorMeta, currentContext);
    setFeedback(compat.message, compat.type);
}

function updateActionUI() {
    const ctxReady = Boolean(onDesmosPage && currentContext && currentContext.ok);
    btnExport.disabled = !ctxReady;
    btnExport.textContent = ctxReady ? (currentContext.exportLabel || exportLabelFor(currentContext)) : "Export";
    btnExport.title = ctxReady ? `Export ${lowerFirst(currentContext.label || "content")} (Ctrl+E)` : "Export (Ctrl+E)";

    btnImport.disabled = !(onDesmosPage && editorMeta.valid);
    const action = importActionFor(editorMeta, currentContext);
    btnImport.textContent = action.label;
    btnImport.title = action.title;
}

function updateStats() {
    const val = editor.getValue();
    charCount.textContent = `${val.length} chars`;
    editorMeta = classifyEditorValue(val);
    updateActionUI();
    updateEditorFeedback();
}

const sendToTab = (tabId, message) => Promise.resolve(browser.tabs.sendMessage(tabId, message));
const sendToActiveTab = (message) => (activeTab ? sendToTab(activeTab.id, message) : Promise.reject(new Error("No active tab")));

function refreshContext(options = {}) {
    const tab = activeTab;
    if (!onDesmosPage || !tab) return Promise.resolve();
    const seq = ++contextSeq;
    return sendToTab(tab.id, { message: "context" })
        .then((res) => {
            if (seq !== contextSeq) return;
            currentContext = res && res.ok ? res : { ok: false, error: (res && res.error) || "Could not read the current Desmos selection" };
            renderContext(false);
            updateActionUI();
            if (!options.preserveFeedback) {
                currentContext.ok ? updateEditorFeedback() : setFeedback("✗ " + errorText(currentContext.error), "error");
            }
        })
        .catch((err) => {
            if (seq !== contextSeq) return;
            currentContext = { ok: false, error: errorText(err) };
            renderContext(false);
            updateActionUI();
            if (!options.preserveFeedback) setFeedback("✗ " + errorText(err), "error");
        });
}

function checkTab() {
    return browser.tabs.query({ active: true, currentWindow: true }).then((tabs) => {
        activeTab = tabs[0] || null;
        const url = activeTab && activeTab.url;
        onDesmosPage = !!(url && url.includes("desmos.com"));
        const sig = `${activeTab ? activeTab.id : ""}|${url || ""}`;
        const changed = sig !== lastTabSignature;
        lastTabSignature = sig;

        if (!onDesmosPage) {
            contextSeq += 1;
            currentContext = { ok: false, reason: "not-desmos" };
            renderContext(false);
            return updateStats();
        }
        if (changed || !currentContext || !currentContext.ok) {
            currentContext = null;
            renderContext(true);
        }
        updateStats();
        return refreshContext();
    }).catch((err) => {
        contextSeq += 1;
        currentContext = { ok: false, error: errorText(err) };
        renderContext(false);
        updateStats();
    });
}

editor.getSession().on("change", updateStats);

btnExport.addEventListener("click", () => {
    setFeedback("Exporting...", "info");
    sendToActiveTab({ message: "export" }).then((res) => {
        if (!res || !res.ok) throw new Error((res && res.error) || "Export failed");
        editor.setValue(res.state, -1);
        if (res.meta && res.meta.ok) {
            currentContext = Object.assign({}, currentContext && currentContext.ok ? currentContext : {}, res.meta, {
                ok: true,
                exportLabel: exportLabelFor(res.meta),
            });
            renderContext(false);
            updateActionUI();
        }
        setFeedback(res.meta && res.meta.label ? `✓ Exported ${lowerFirst(res.meta.label)}` : "✓ Exported", "ok");
    }).catch((err) => setFeedback("✗ " + errorText(err), "error"));
});

btnImport.addEventListener("click", () => {
    setFeedback("Importing...", "info");
    sendToActiveTab({ message: "import", state_json: editor.getValue() }).then((res) => {
        if (!res || !res.ok) throw new Error((res && res.error) || "Import failed");
        setFeedback("✓ " + (res.message || "Imported"), "ok");
        refreshContext({ preserveFeedback: true });
    }).catch((err) => setFeedback("✗ " + errorText(err), "error"));
});

btnCopy.addEventListener("click", async () => {
    const val = editor.getValue();
    if (!val.trim()) return setFeedback("✗ Nothing to copy", "error");
    const meta = classifyEditorValue(val);
    const rich = typeof ClipboardItem !== "undefined" && navigator.clipboard && navigator.clipboard.write;
    const writeRich = (html, msg) => navigator.clipboard.write([
        new ClipboardItem({
            "text/plain": new Blob([val], { type: "text/plain" }),
            "text/html": new Blob([html], { type: "text/html" }),
        }),
    ]).then(() => setFeedback(msg, "ok"));

    try {
        if (rich && isNotebookState(meta.data)) {
            await writeRich(buildNotebookClipboardHtml(meta.data), getSliceMarker(meta.data) ? "✓ Copied selection (JSON + Notebook paste)" : "✓ Copied (JSON + Notebook paste)");
        } else if (rich && isGraphState(meta.data)) {
            await writeRich(buildGraphNotebookClipboardHtml(meta.data), "✓ Copied graph (JSON + Notebook paste)");
        } else if (rich && (isBasicCalcState(meta.data) || isMatrixState(meta.data))) {
            await writeRich(buildCalcExpressionsNotebookClipboardHtml(meta.data), "✓ Copied calculator (JSON + Notebook paste)");
        } else {
            await navigator.clipboard.writeText(val);
            setFeedback("✓ Copied to clipboard", "ok");
        }
    } catch (err) {
        navigator.clipboard.writeText(val).then(() => {
            const isDesmos = isNotebookState(meta.data) || isGraphState(meta.data) || isBasicCalcState(meta.data) || isMatrixState(meta.data);
            setFeedback(isDesmos ? "✓ Copied as plain JSON (Import still works)" : "✓ Copied to clipboard", "ok");
        }).catch(() => setFeedback("✗ " + errorText(err), "error"));
    }
});

btnDownload.addEventListener("click", () => {
    const val = editor.getValue();
    if (!val) return setFeedback("✗ Nothing to download", "error");
    const meta = classifyEditorValue(val);
    const key = meta.kind === "basic-calc"
        ? (currentContext && (currentContext.graphType === "fourfunction" || currentContext.graphType === "scientific") ? currentContext.graphType : meta.graphType)
        : (DOWNLOAD_FILES[meta.kind] ? meta.kind : meta.graphType);
    const url = URL.createObjectURL(new Blob([val], { type: "application/json" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = DOWNLOAD_FILES[key] || "desmos-graph.json";
    a.click();
    URL.revokeObjectURL(url);
    setFeedback("✓ Downloaded", "ok");
});

btnFormat.addEventListener("click", () => {
    const val = editor.getValue();
    if (!isValidJson(val)) return setFeedback("✗ Cannot format invalid JSON", "error");
    editor.setValue(JSON.stringify(JSON.parse(val), null, 2), -1);
    setFeedback("✓ Formatted", "ok");
});

btnClear.addEventListener("click", () => {
    editor.setValue("", -1);
    setFeedback("✓ Cleared", "ok");
});

fileInput.addEventListener("change", (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => { editor.setValue(ev.target.result, -1); setFeedback("✓ File loaded", "ok"); };
    reader.readAsText(file);
});

let focused = false;
document.addEventListener("click", () => {
    if (!focused) { editor.focus(); focused = true; }
});

document.addEventListener("keydown", (e) => {
    if (e.ctrlKey && e.key === "e") { e.preventDefault(); btnExport.click(); }
    if (e.ctrlKey && e.key === "i") { e.preventDefault(); if (!btnImport.disabled) btnImport.click(); }
});

window.addEventListener("load", checkTab);
window.addEventListener("focus", () => { if (activeTab) checkTab(); });
document.addEventListener("visibilitychange", () => { if (!document.hidden && activeTab) checkTab(); });
browser.tabs.onActivated.addListener(checkTab);
browser.tabs.onUpdated.addListener((tabId, info) => {
    if (activeTab && tabId === activeTab.id && (info.url || info.status === "complete")) checkTab();
});
