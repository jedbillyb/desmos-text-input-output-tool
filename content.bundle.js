(() => {
  const errMsg = (e) => (e && e.message) || String(e);
  const script = document.createElement("script");
  script.src = browser.runtime.getURL("injected.js");
  script.onload = function () { this.remove(); };
  (document.head || document.documentElement).appendChild(script);

  const res = {
    export: { ok: false, error: "Desmos bridge is not ready yet - reload the page" },
    import: { ok: false, error: "Desmos bridge did not respond" },
    context: { ok: false, error: "Desmos bridge did not respond" },
  };
  window.addEventListener("getStateResult", (e) => { res.export = e.detail; });
  window.addEventListener("setStateResult", (e) => { res.import = e.detail; });
  window.addEventListener("contextResult", (e) => { res.context = e.detail; });

  browser.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
    if (!msg) return;
    if (msg.message === "context") {
      res.context = { ok: false, error: "Desmos bridge did not respond" };
      window.dispatchEvent(new CustomEvent("execPageFuncContext"));
      return sendResponse(res.context);
    }
    if (msg.message === "export") {
      res.export = { ok: false, error: "Desmos bridge did not respond" };
      window.dispatchEvent(new CustomEvent("execPageFuncExport"));
      if (!res.export || !res.export.ok) {
        return sendResponse({ ok: false, error: (res.export && res.export.error) || "Export failed" });
      }
      try {
        return sendResponse({ ok: true, state: JSON.stringify(res.export.state, null, 2), meta: res.export.meta || null });
      } catch (e) {
        return sendResponse({ ok: false, error: errMsg(e) });
      }
    }
    if (msg.message === "import") {
      let state;
      try {
        state = JSON.parse(msg.state_json);
      } catch (e) {
        return sendResponse({ ok: false, error: "Invalid JSON: " + errMsg(e) });
      }
      res.import = { ok: false, error: "Desmos bridge did not respond" };
      try {
        const detail = typeof cloneInto !== "undefined" ? cloneInto(state, document.defaultView) : state;
        window.dispatchEvent(new CustomEvent("execPageFuncImport", { detail }));
      } catch (e) {
        return sendResponse({ ok: false, error: errMsg(e) });
      }
      sendResponse(res.import && typeof res.import === "object" ? res.import : { ok: false, error: "Import failed" });
    }
  });
})();
