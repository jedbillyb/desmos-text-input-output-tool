(() => {
  const errMsg = (e) => (e && e.message) || String(e);
  const isObj = (v) => Boolean(v && typeof v === "object" && !Array.isArray(v));
  const isUsable = (api) => api && typeof api.getState === "function" && typeof api.setState === "function";
  const clone = (v) => JSON.parse(JSON.stringify(v));
  const CELL_TYPES = { "graph-cell": 1, "expression-cell": 1, "slider-cell": 1, "spreadsheet-cell": 1 };
  const CELL_NAMES = { "expression-cell": "Selected expression cell", "slider-cell": "Selected slider cell", "spreadsheet-cell": "Selected spreadsheet cell" };
  const TYPE_NAMES = { "3d": "3D graph", geometry: "Geometry graph", scientific: "Scientific calculator", fourfunction: "Four-function calculator", matrix: "Matrix calculator", "2d": "2D graph" };
  const EXPORT_LABELS = { "3d": "Export 3D Graph", geometry: "Export Geometry", scientific: "Export Scientific", fourfunction: "Export Four-Function", matrix: "Export Matrix", "2d": "Export Graph" };
  const SLICE_MARKER = "__desmosTio";

  const isCellNode = (n) => Boolean(n && n.type && CELL_TYPES[n.type.name]);
  const isNotebookState = (v) => isObj(v) && typeof v.version === "number" && isObj(v.cells) && isObj(v.doc);
  const isGraphState = (v) => isObj(v) && !isNotebookState(v) && isObj(v.graph) && isObj(v.expressions) && Array.isArray(v.expressions.list);
  const isBasicCalcState = (v) => isObj(v) && !isNotebookState(v) && !isGraphState(v) && isObj(v.expressions) && Array.isArray(v.expressions.list) && isObj(v.settings);
  const isMatrixState = (v) => isObj(v) && !isNotebookState(v) && !isGraphState(v) && isObj(v.expressions) && Array.isArray(v.order);
  const isNotebookSliceState = (v) => Boolean(v && v[SLICE_MARKER] && v[SLICE_MARKER].kind === "notebook-slice");
  const graphTypeName = (t) => TYPE_NAMES[t] || "2D graph";
  const exportLabelForType = (t) => EXPORT_LABELS[t] || "Export Graph";

  function getRuntime() {
    const nb = typeof Notebook !== "undefined" ? Notebook : null;
    const calc = typeof Calc !== "undefined" ? Calc : null;
    if (location.pathname.indexOf("/notebook") === 0 && isUsable(nb)) return { api: nb, notebook: true };
    if (isUsable(calc)) return { api: calc, notebook: false };
    if (isUsable(nb)) return { api: nb, notebook: true };
    return null;
  }

  function graphType(st) {
    const p = location.pathname;
    if (isMatrixState(st)) return "matrix";
    if (isBasicCalcState(st)) {
      if (p.indexOf("/fourfunction") === 0) return "fourfunction";
      if (p.indexOf("/scientific") === 0) return "scientific";
      return st.settings.degreeMode === false ? "fourfunction" : "scientific";
    }
    const g = st && st.graph;
    if (g && (g.product === "graphing-3d" || g.threeDMode === true)) return "3d";
    if (g && (g.product === "geometry-calculator" || g.product === "geometry")) return "geometry";
    for (const k of ["matrix", "fourfunction", "scientific", "geometry", "3d"]) {
      if (p.indexOf("/" + k) === 0) return k;
    }
    return "2d";
  }

  function calcStateToLatexLines(st) {
    const lines = [];
    if (isBasicCalcState(st)) {
      for (const item of st.expressions.list) {
        if (item && typeof item.latex === "string" && item.latex.trim()) lines.push(item.latex.trim());
      }
    } else if (isMatrixState(st)) {
      for (const id of st.order) {
        const item = st.expressions[id];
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
    return lines;
  }

  function getNotebookGraphContext(api) {
    const ctrl = api && api.controller;
    if (!ctrl) return null;
    let cellId = null;
    let fullscreen = false;

    try {
      const modal = ctrl.modalController && ctrl.modalController.getOpenModal && ctrl.modalController.getOpenModal();
      if (modal && modal.modal === "edit-graph-cell" && modal.cellId != null) {
        cellId = modal.cellId;
        fullscreen = true;
      }
    } catch {}

    if (cellId == null) {
      try {
        const data = ctrl.getSingleSelectedCellData && ctrl.getSingleSelectedCellData();
        if (data && data.type === "graph-cell" && data.cellId != null) cellId = data.cellId;
      } catch {}
    }

    if (cellId == null) {
      try {
        const es = ctrl.getModel() && ctrl.getModel().getEditorState();
        const sel = es && es.selection;
        const doc = es && es.doc;
        if (sel && !sel.empty && doc) {
          let found = null;
          let other = false;
          doc.nodesBetween(sel.from, sel.to, (node, pos) => {
            if (other) return false;
            if (isCellNode(node)) {
              if (pos >= sel.from && pos + node.nodeSize <= sel.to) {
                if (node.type.name === "graph-cell" && found == null && node.attrs && node.attrs.id != null) found = node.attrs.id;
                else other = true;
              }
              return false;
            }
            if (node.isText && node.text && node.text.trim()) {
              const s = Math.max(pos, sel.from) - pos;
              const e = Math.min(pos + node.nodeSize, sel.to) - pos;
              if (node.text.slice(s, e).trim()) other = true;
              return false;
            }
            return true;
          });
          if (!other && found != null) cellId = found;
        }
      } catch {}
    }

    if (cellId == null) return null;
    let cell = null;
    try { cell = ctrl.getModel() && ctrl.getModel().getCellById(cellId); } catch {}
    if (!cell || cell.type !== "graph-cell") return null;

    let state = null;
    try {
      const inst = ctrl.getCalcInstance && ctrl.getCalcInstance(cellId);
      if (inst && typeof inst.getState === "function") state = inst.getState();
    } catch {}
    if (!state) {
      try { state = typeof cell.getCalculatorState === "function" ? cell.getCalculatorState() : cell.calculatorState; } catch {}
    }
    if (!state) return null;

    const cloned = clone(state);
    return { cellId, fullscreen, state: cloned, graphType: graphType(cloned) };
  }

  function computeSelectionPayload(ctrl, includeCells) {
    const es = ctrl.getModel().getEditorState();
    const { doc, selection: sel } = es;
    if (sel.empty) return null;
    const { from, to } = sel;

    let hasFullCell = false;
    doc.nodesBetween(from, to, (node, pos) => {
      if (!hasFullCell && isCellNode(node) && pos >= from && pos + node.nodeSize <= to) hasFullCell = true;
    });

    let slice;
    if (!hasFullCell && doc.resolve(from).sameParent(doc.resolve(to)) && doc.resolve(from).parent.isTextblock) {
      slice = { content: [doc.resolve(from).parent.copy(doc.slice(from, to).content).toJSON()] };
    } else {
      slice = doc.slice(from, to).toJSON();
    }
    if (!slice || !Array.isArray(slice.content) || !slice.content.length) return null;

    const cells = {};
    if (includeCells) {
      const model = ctrl.getModel();
      doc.descendants((node, pos) => {
        if (!isCellNode(node) || pos < from || pos + node.nodeSize > to) return;
        const id = node.attrs && node.attrs.id;
        if (id == null || Object.prototype.hasOwnProperty.call(cells, id)) return;
        const cell = model.getCellById(id);
        if (cell && typeof cell.getState === "function") cells[id] = clone(cell.getState());
      });
    }
    return { slice, cells };
  }

  function sliceToDoc(slice) {
    const rows = [];
    const cols = [];
    const flush = () => { if (cols.length) rows.push({ type: "row", content: cols.splice(0) }); };
    for (const node of (slice && Array.isArray(slice.content) ? slice.content : [])) {
      if (!isObj(node)) continue;
      if (node.type === "row") { flush(); rows.push(node); }
      else if (node.type === "column") cols.push(node);
      else { flush(); rows.push({ type: "row", content: [{ type: "column", content: [node] }] }); }
    }
    flush();
    if (!rows.length) {
      rows.push({ type: "row", content: [{ type: "column", content: [{ type: "paragraph", attrs: { alignment: "left", format: "p" }, content: [] }] }] });
    }
    return { type: "doc", content: rows };
  }

  function isEmptyNode(node) {
    if (!isObj(node)) return true;
    if (CELL_TYPES[node.type]) return false;
    if (node.type === "text") return !node.text;
    return !Array.isArray(node.content) || !node.content.length || node.content.every(isEmptyNode);
  }

  function sliceHasBlocks(slice) {
    const walk = (n) => isObj(n) && (n.type === "row" || n.type === "column" || Boolean(CELL_TYPES[n.type]) || (Array.isArray(n.content) && n.content.some(walk)));
    return Boolean(slice && Array.isArray(slice.content) && slice.content.some(walk));
  }

  function normalizeBlockDocRows(doc) {
    const clean = [];
    for (const row of (doc && Array.isArray(doc.content) ? doc.content : [])) {
      if (!row || row.type !== "row" || !Array.isArray(row.content)) continue;
      const nonEmpty = row.content.filter((c) => c && c.type === "column" && !isEmptyNode(c));
      if (nonEmpty.length) clean.push(Object.assign({}, row, { content: nonEmpty }));
    }
    return clean.length ? { type: "doc", content: clean } : doc;
  }

  function buildNotebookSliceState(ctrl) {
    const payload = computeSelectionPayload(ctrl, true);
    if (!payload) return null;
    const rawDoc = sliceToDoc(payload.slice);
    const hasBlocks = sliceHasBlocks(payload.slice) || Object.keys(payload.cells).length > 0;
    const doc = hasBlocks ? normalizeBlockDocRows(rawDoc) : rawDoc;
    const marker = { kind: "notebook-slice", version: 1 };
    if (!hasBlocks && (payload.slice.openStart || payload.slice.openEnd || JSON.stringify(payload.slice.content) !== JSON.stringify(doc.content))) {
      marker.slice = payload.slice;
    }
    return { version: 1, cells: payload.cells, doc, [SLICE_MARKER]: marker };
  }

  function sliceFromNotebookState(val) {
    if (!isNotebookSliceState(val)) return null;
    const m = val[SLICE_MARKER];
    if (m.slice && Array.isArray(m.slice.content)) {
      if (sliceHasBlocks(m.slice) || (val.cells && Object.keys(val.cells).length > 0)) {
        return { content: normalizeBlockDocRows(sliceToDoc(m.slice)).content, openStart: 0, openEnd: 0 };
      }
      return m.slice;
    }
    const clean = normalizeBlockDocRows(val.doc);
    return { content: clean && Array.isArray(clean.content) ? clean.content : [], openStart: 0, openEnd: 0 };
  }

  function describeNotebookSelection(ctrl) {
    const sel = ctrl.getSelection && ctrl.getSelection();
    if (!sel || sel.empty) return null;
    try {
      const single = ctrl.getSingleSelectedCellData && ctrl.getSingleSelectedCellData();
      if (single && single.type && single.type !== "graph-cell") return { label: CELL_NAMES[single.type] || "Selected cell" };
    } catch {}

    const doc = ctrl.getModel().getEditorState().doc;
    let notes = 0;
    let cells = 0;
    doc.nodesBetween(sel.from, sel.to, (node, pos) => {
      if (isCellNode(node)) { if (pos >= sel.from && pos + node.nodeSize <= sel.to) cells += 1; return false; }
      if (node.type.name === "paragraph") { notes += 1; return false; }
      return true;
    });
    if (notes && cells) return { label: `Highlighted notes + ${cells} cell${cells === 1 ? "" : "s"}` };
    if (cells) return { label: `Highlighted ${cells} cell${cells === 1 ? "" : "s"}` };
    if (notes) return { label: notes === 1 ? "Highlighted note" : `Highlighted notes (${notes})` };
    return { label: "Highlighted selection" };
  }

  function calcKindFor(type) {
    return type === "matrix" ? "matrix" : type === "scientific" || type === "fourfunction" ? "basic-calc" : "graph";
  }

  function calcSurfaceFor(type) {
    return type === "3d" || type === "scientific" || type === "fourfunction" || type === "matrix" ? type : "calculator";
  }

  function buildRuntimeContext(rt) {
    if (!rt) return { ok: false, error: "No supported Desmos calculator found on this page" };
    if (!rt.notebook) {
      let state = null;
      try { state = rt.api.getState(); } catch {}
      const type = graphType(state);
      const kind = calcKindFor(type);
      return {
        ok: true, surface: calcSurfaceFor(type), kind, scope: "whole", graphType: type,
        label: graphTypeName(type), exportLabel: exportLabelForType(type), canImportGraph: kind === "graph",
      };
    }
    const g = getNotebookGraphContext(rt.api);
    if (g) {
      return {
        ok: true, surface: "notebook", kind: "graph", scope: g.fullscreen ? "fullscreen" : "selected-graph",
        graphType: g.graphType, cellId: g.cellId, label: (g.fullscreen ? "Fullscreen " : "Selected ") + graphTypeName(g.graphType),
        exportLabel: exportLabelForType(g.graphType), canImportGraph: true,
      };
    }
    const ctrl = rt.api.controller;
    const sel = ctrl && describeNotebookSelection(ctrl);
    if (ctrl && sel && computeSelectionPayload(ctrl, false)) {
      return { ok: true, surface: "notebook", kind: "notebook-slice", scope: "selection", label: sel.label, exportLabel: "Export Selection", canImportGraph: false };
    }
    return { ok: true, surface: "notebook", kind: "notebook-full", scope: "whole", label: "Whole notebook", exportLabel: "Export Notebook", canImportGraph: false };
  }

  function buildRuntimeExport(rt) {
    if (!rt) throw new Error("No supported Desmos calculator found on this page");
    if (!rt.notebook) {
      const state = rt.api.getState();
      const type = graphType(state);
      return { state, meta: { ok: true, surface: calcSurfaceFor(type), kind: calcKindFor(type), scope: "whole", graphType: type, label: graphTypeName(type) } };
    }
    const g = getNotebookGraphContext(rt.api);
    if (g) {
      return {
        state: g.state,
        meta: { ok: true, surface: "notebook", kind: "graph", scope: g.fullscreen ? "fullscreen" : "selected-graph", graphType: g.graphType, cellId: g.cellId, label: (g.fullscreen ? "Fullscreen " : "Selected ") + graphTypeName(g.graphType) },
      };
    }
    const ctrl = rt.api.controller;
    const slice = ctrl && buildNotebookSliceState(ctrl);
    if (slice) {
      const sel = describeNotebookSelection(ctrl);
      return { state: slice, meta: { ok: true, surface: "notebook", kind: "notebook-slice", scope: "selection", label: (sel && sel.label) || "Highlighted selection" } };
    }
    return { state: rt.api.getState(), meta: { ok: true, surface: "notebook", kind: "notebook-full", scope: "whole", label: "Whole notebook" } };
  }

  function clearNotebookImportSelection(api) {
    const ctrl = api && api.controller;
    if (!ctrl) return;
    let cleared = false;
    try {
      const model = ctrl.getModel && ctrl.getModel();
      const NS = ctrl.__testOnly && ctrl.__testOnly.NotebookSelection;
      const es = model && model.getEditorState && model.getEditorState();
      if (model && NS && NS.empty && es && es.constructor && es.constructor.create) {
        model.editorState = es.constructor.create({ doc: es.doc, plugins: es.plugins, selection: NS.empty(es.doc) });
        cleared = true;
      }
    } catch {}
    try { if (!cleared && ctrl.dispatch) ctrl.dispatch({ type: "clear-selection" }); } catch {}
    try { if (ctrl.setFocusLocation) ctrl.setFocusLocation({ type: "unknown" }); } catch {}
    try { if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); } catch {}
    try { if (ctrl.dispatch) ctrl.dispatch({ type: "render" }); } catch {}
  }

  function importNotebookState(api, state) {
    try {
      const ctrl = api && api.controller;
      const modal = ctrl && ctrl.modalController && ctrl.modalController.getOpenModal && ctrl.modalController.getOpenModal();
      if (modal && modal.modal === "edit-graph-cell" && ctrl.dispatch) ctrl.dispatch({ type: "close-modal", commitChanges: true });
    } catch {}
    api.setState(state, { forceUnsavedChanges: true });
    clearNotebookImportSelection(api);
  }

  function assertNotebookEditMode(ctrl) {
    if (!ctrl) throw new Error("Notebook is not available on this page");
    if (typeof ctrl.isEditPageMode === "function" && !ctrl.isEditPageMode()) throw new Error("This notebook is not in edit mode");
  }

  function assertNotebookDocumentEditable(ctrl) {
    assertNotebookEditMode(ctrl);
    if (typeof ctrl.shouldDisallowDocumentMutations === "function" && ctrl.shouldDisallowDocumentMutations()) {
      throw new Error("This notebook is not editable right now");
    }
  }

  function refreshNotebookGraphVisibility(ctrl) {
    try {
      const obs = ctrl && ctrl.getCellVisibilityObserver && ctrl.getCellVisibilityObserver();
      const vis = obs && obs.getVisibleCells && obs.getVisibleCells();
      if (vis && ctrl.dispatch) ctrl.dispatch({ type: "cell-visibility-changed", visibleCells: new Set(Array.from(vis)) });
    } catch {}
  }

  function ensureNonDestructiveSlicePastePosition(api) {
    const ctrl = api && api.controller;
    if (!ctrl) return;
    try {
      const single = ctrl.getSingleSelectedCellData && ctrl.getSingleSelectedCellData();
      if (!single || single.cellId == null) {
        if (ctrl.shouldDisallowDocumentMutations && ctrl.shouldDisallowDocumentMutations()) {
          if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
          if (ctrl.setFocusLocation) ctrl.setFocusLocation({ type: "document" });
        }
        return;
      }
      const state = api.getState();
      if (!state || !state.doc || !Array.isArray(state.doc.content)) return;
      const id = String(single.cellId);
      const hasCell = (n) => isObj(n) && ((CELL_TYPES[n.type] && n.attrs && String(n.attrs.id) === id) || (Array.isArray(n.content) && n.content.some(hasCell)));
      const rowIdx = state.doc.content.findIndex(hasCell);
      if (rowIdx === -1) return;

      const next = clone(state);
      next.doc.content.splice(rowIdx + 1, 0, { type: "row", content: [{ type: "column", content: [{ type: "paragraph", attrs: { alignment: "left", format: "p" }, content: [] }] }] });
      api.setState(next, { forceUnsavedChanges: true });

      const model = ctrl.getModel && ctrl.getModel();
      const es = model && model.getEditorState && model.getEditorState();
      if (es && es.doc) {
        let i = 0;
        let pos = null;
        es.doc.forEach((_c, off) => { if (i++ === rowIdx + 1) pos = off + 3; });
        const Sel = es.selection && es.selection.constructor;
        if (pos != null && pos <= es.doc.content.size && Sel && Sel.near && es.constructor && es.constructor.create) {
          model.editorState = es.constructor.create({ doc: es.doc, plugins: es.plugins, selection: Sel.near(es.doc.resolve(pos)) });
          if (ctrl.setFocusLocation) ctrl.setFocusLocation({ type: "document" });
        }
      }
    } catch {}
  }

  function dispatchNotebookPaste(api, slice, cells) {
    const ctrl = api.controller;
    assertNotebookEditMode(ctrl);
    ensureNonDestructiveSlicePastePosition(api);
    if (ctrl.setFocusLocation) ctrl.setFocusLocation({ type: "document" });
    assertNotebookDocumentEditable(ctrl);
    ctrl.dispatch({ type: "paste", clipboardData: { type: "application/desmos-notebook+json", data: { slice, cells: clone(cells) } } });
    refreshNotebookGraphVisibility(ctrl);
  }

  function pasteNotebookSlice(api, state) {
    const open = getNotebookGraphContext(api);
    if (open && open.fullscreen) throw new Error("Close the fullscreen graph before pasting notebook content");
    const slice = sliceFromNotebookState(state) || { content: normalizeBlockDocRows(state.doc).content || [], openStart: 0, openEnd: 0 };
    dispatchNotebookPaste(api, slice, isObj(state.cells) ? state.cells : {});
  }

  function applyGraphStateToNotebook(api, state) {
    const ctrl = api.controller;
    assertNotebookEditMode(ctrl);
    const ctx = getNotebookGraphContext(api);
    if (ctx) {
      ctrl.dispatch({ type: "update-graph-cell", cellId: ctx.cellId, update: { key: "state", value: clone(state) } });
      refreshNotebookGraphVisibility(ctrl);
      return { cellId: ctx.cellId, fullscreen: ctx.fullscreen, graphType: graphType(state), inserted: false };
    }
    const id = "desmos-tio-graph";
    dispatchNotebookPaste(
      api,
      { content: [{ type: "row", content: [{ type: "column", content: [{ type: "graph-cell", attrs: { id } }] }] }], openStart: 0, openEnd: 0 },
      { [id]: { id, type: "graph-cell", calculatorState: clone(state) } }
    );
    return { cellId: null, fullscreen: false, graphType: graphType(state), inserted: true };
  }

  function insertCalcExpressionsIntoNotebook(api, state) {
    const open = getNotebookGraphContext(api);
    if (open && open.fullscreen) throw new Error("Close the fullscreen graph before inserting calculator expressions");
    const lines = calcStateToLatexLines(state);
    const exprs = lines.length ? lines : [""];
    const rows = [];
    const cells = {};
    exprs.forEach((latex, idx) => {
      const id = "desmos-tio-expr-" + idx;
      cells[id] = { id, type: "expression-cell", latex };
      rows.push({ type: "row", content: [{ type: "column", content: [{ type: "expression-cell", attrs: { id } }] }] });
    });
    dispatchNotebookPaste(api, { content: rows, openStart: 0, openEnd: 0 }, cells);
    return { count: exprs.length, type: graphType(state) };
  }

  function importNotebookInput(api, state) {
    if (isNotebookState(state)) {
      if (isNotebookSliceState(state)) {
        pasteNotebookSlice(api, state);
        return { mode: "pasted-slice", meta: { kind: "notebook-slice", scope: "selection" }, message: "Selection pasted into notebook" };
      }
      importNotebookState(api, state);
      return { mode: "imported-notebook", meta: { kind: "notebook-full", scope: "whole" }, message: "Notebook imported" };
    }
    if (isGraphState(state)) {
      const r = applyGraphStateToNotebook(api, state);
      const name = graphTypeName(r.graphType);
      return r.inserted
        ? { mode: "inserted-graph-cell", meta: { kind: "graph", scope: "inserted-graph", graphType: r.graphType }, message: `Inserted ${name} cell into notebook` }
        : { mode: "imported-graph-into-cell", meta: { kind: "graph", scope: r.fullscreen ? "fullscreen" : "selected-graph", graphType: r.graphType, cellId: r.cellId }, message: `Imported ${name} into ${r.fullscreen ? "fullscreen graph" : "selected graph cell"}` };
    }
    if (isBasicCalcState(state) || isMatrixState(state)) {
      const r = insertCalcExpressionsIntoNotebook(api, state);
      return { mode: "inserted-calc-expressions", meta: { kind: "notebook-slice", scope: "selection" }, message: `Inserted ${r.count} expression${r.count === 1 ? "" : "s"} into notebook` };
    }
    throw new Error("Unsupported JSON: expected a Desmos calculator, graph, or Notebook state");
  }

  function showToast(msg, isError = false) {
    if (!document.body) return;
    const old = document.getElementById("desmos-tio-toast");
    if (old) old.remove();
    const el = document.createElement("div");
    el.id = "desmos-tio-toast";
    el.textContent = msg;
    Object.assign(el.style, {
      position: "fixed", bottom: "16px", right: "16px", zIndex: "999999", padding: "8px 14px",
      borderRadius: "6px", background: isError ? "#c0392b" : "#1f7a4c", color: "#fff",
      fontFamily: "system-ui, -apple-system, sans-serif", fontSize: "13px", fontWeight: "500",
      boxShadow: "0 4px 12px rgba(0, 0, 0, 0.25)", pointerEvents: "none", opacity: "1", transition: "opacity 0.25s ease",
    });
    document.body.appendChild(el);
    setTimeout(() => { el.style.opacity = "0"; setTimeout(() => el.remove(), 250); }, 2200);
  }

  function isTextEntryTarget(t) {
    if (!t || !t.tagName) return false;
    if (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT") return true;
    if (t.closest && t.closest(".dcg-mq-container, .dcg-calculator-container")) return true;
    return Boolean(t.isContentEditable && !(t.closest && t.closest(".dcg-prosemirror-view")));
  }

  window.addEventListener("execPageFuncContext", () => {
    try {
      window.dispatchEvent(new CustomEvent("contextResult", { detail: buildRuntimeContext(getRuntime()) }));
    } catch (e) {
      window.dispatchEvent(new CustomEvent("contextResult", { detail: { ok: false, error: errMsg(e) } }));
    }
  });

  window.addEventListener("execPageFuncExport", () => {
    try {
      const r = buildRuntimeExport(getRuntime());
      window.dispatchEvent(new CustomEvent("getStateResult", { detail: { ok: true, state: r.state, meta: r.meta } }));
    } catch (e) {
      window.dispatchEvent(new CustomEvent("getStateResult", { detail: { ok: false, error: errMsg(e) } }));
    }
  });

  window.addEventListener("execPageFuncImport", (event) => {
    try {
      const rt = getRuntime();
      if (!rt) throw new Error("No supported Desmos calculator found on this page");
      let r;
      if (rt.notebook) {
        r = importNotebookInput(rt.api, event.detail);
      } else {
        if (isNotebookState(event.detail)) throw new Error("Notebook JSON can only be imported on a desmos.com/notebook tab");
        rt.api.setState(event.detail);
        const type = graphType(event.detail);
        r = { mode: "imported-graph", meta: { kind: calcKindFor(type), scope: "whole", graphType: type }, message: graphTypeName(type) + " imported" };
      }
      window.dispatchEvent(new CustomEvent("setStateResult", { detail: { ok: true, mode: r.mode, meta: r.meta, message: r.message } }));
    } catch (e) {
      window.dispatchEvent(new CustomEvent("setStateResult", { detail: { ok: false, error: errMsg(e) } }));
    }
  });

  window.addEventListener("paste", (event) => {
    const rt = getRuntime();
    if (!rt || !rt.notebook || isTextEntryTarget(event.target) || !event.clipboardData) return;
    let gCtx = null;
    try { gCtx = getNotebookGraphContext(rt.api); } catch {}
    const fs = Boolean(gCtx && gCtx.fullscreen);
    const html = event.clipboardData.getData("text/html") || "";
    if (html.indexOf('data-dcg-clipboard-format="dcg-notebook-slice"') !== -1 && !fs) return;

    const raw = (event.clipboardData.getData("text/plain") || "").trim();
    if (!raw.startsWith("{") || !raw.endsWith("}")) return;
    let parsed;
    try { parsed = JSON.parse(raw); } catch { return; }

    if (isNotebookState(parsed) || isGraphState(parsed) || isBasicCalcState(parsed) || isMatrixState(parsed)) {
      event.preventDefault();
      event.stopPropagation();
      if (fs && !isGraphState(parsed)) {
        return showToast("✗ Close the fullscreen graph before pasting notebook content", true);
      }
      try {
        const r = importNotebookInput(rt.api, parsed);
        showToast("✓ " + r.message);
      } catch (e) {
        showToast("✗ Import failed: " + errMsg(e), true);
      }
    }
  }, true);
})();
