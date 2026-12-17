/* One content script: intercept attach, check size+type, replace with a complete smaller file. */
(function () {
  "use strict";
  if (window.__fitsendHooked) return;
  window.__fitsendHooked = true;

  var busy = false;
  var customTarget = 19000000;

  function applyCustomMB(value) {
    var mb = Number(value);
    customTarget = Math.round((mb > 0 ? mb : 19) * 1000000);
  }

  function loadSettings() {
    try {
      if (typeof chrome !== "undefined" && chrome.storage && chrome.storage.sync) {
        chrome.storage.sync.get({ customMB: 19 }, function (items) {
          applyCustomMB(items.customMB);
        });
      }
    } catch (err) {}
  }
  loadSettings();
  try {
    if (typeof chrome !== "undefined" && chrome.storage && chrome.storage.onChanged) {
      chrome.storage.onChanged.addListener(function (changes, area) {
        if (area === "sync" && changes.customMB) {
          applyCustomMB(changes.customMB.newValue);
        }
      });
    }
  } catch (err) {}

  function toast(text) {
    var old = document.getElementById("fitsend-toast");
    if (old) old.remove();
    var el = document.createElement("div");
    el.id = "fitsend-toast";
    el.setAttribute("role", "status");
    el.textContent = text;
    el.style.cssText =
      "position:fixed;z-index:2147483647;left:50%;bottom:24px;transform:translateX(-50%);" +
      "max-width:min(520px,calc(100vw - 24px));padding:10px 14px;border-radius:8px;" +
      "background:#1c2430;color:#f5f8fc;font:13px/1.35 -apple-system,system-ui,sans-serif;" +
      "box-shadow:0 8px 24px rgba(0,0,0,.35);pointer-events:none;";
    (document.body || document.documentElement).appendChild(el);
    setTimeout(function () {
      if (el.parentNode) el.parentNode.removeChild(el);
    }, 4500);
  }

  function capNow() {
    return FitSendEngine.capForHost(location.hostname, customTarget);
  }

  function preferWebP(cap) {
    return cap.name === "Discord";
  }

  async function processList(fileList) {
    var cap = capNow();
    var dt = new DataTransfer();
    var notes = [];
    var changed = false;
    for (var i = 0; i < fileList.length; i++) {
      var file = fileList[i];
      var result = await FitSendEngine.fitFile(file, cap.target, preferWebP(cap));
      if (result.action === "wrote" && result.file) {
        dt.items.add(result.file);
        changed = true;
        notes.push(result.note);
      } else if (result.action === "left") {
        dt.items.add(file);
      } else {
        dt.items.add(file);
        notes.push(result.reason || "Could not fit that file.");
      }
    }
    return { files: dt.files, changed: changed, notes: notes, cap: cap };
  }

  async function onFileInputChange(event) {
    var input = event.target;
    if (!input || input.tagName !== "INPUT" || input.type !== "file") return;
    if (busy) return;
    if (!input.files || !input.files.length) return;
    busy = true;
    event.stopImmediatePropagation();
    try {
      var out = await processList(input.files);
      input.files = out.files;
      input.dispatchEvent(new Event("input", { bubbles: true }));
      input.dispatchEvent(new Event("change", { bubbles: true }));
      if (out.notes.length) {
        toast("FitSend · " + out.cap.name + ": " + out.notes.join(" "));
      }
    } catch (err) {
      toast("FitSend could not check that file.");
    } finally {
      busy = false;
    }
  }

  document.addEventListener("change", onFileInputChange, true);
})();
