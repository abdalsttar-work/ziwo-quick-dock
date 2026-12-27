(() => {
  const SETTINGS_KEY = "ziwo_settings";

  const panelHost = document.getElementById("panelHost");
  const reloadBtn = document.getElementById("reloadBtn");
  const popoutBtn = document.getElementById("popoutBtn");
  const setupBox = document.getElementById("setupBox");
  const setupForm = document.getElementById("setupForm");
  const setupUrlInput = document.getElementById("setupUrlInput");
  const ziwoFrame = document.getElementById("ziwoFrame");

  let currentUrl = "";

  function normalizeUrl(raw) {
    const trimmed = (raw || "").trim();
    if (!trimmed) return "";
    if (/^https?:\/\//i.test(trimmed)) {
      try {
        return new URL(trimmed).toString();
      } catch {
        return "";
      }
    }
    const host = trimmed.includes(".") ? trimmed : `${trimmed}.ziwo.io`;
    try {
      return new URL(`https://${host}`).toString();
    } catch {
      return "";
    }
  }

  function applyTheme(theme) {
    if (theme === "light" || theme === "dark") {
      document.documentElement.setAttribute("data-theme", theme);
    } else {
      document.documentElement.removeAttribute("data-theme");
    }
  }

  function loadWorkspace(url) {
    const normalized = normalizeUrl(url);
    if (!normalized) {
      ziwoFrame.classList.add("hidden");
      setupBox.classList.remove("hidden");
      panelHost.textContent = "ZIWO Side Panel";
      return;
    }

    setupBox.classList.add("hidden");
    ziwoFrame.classList.remove("hidden");
    try {
      panelHost.textContent = new URL(normalized).host;
    } catch {
      panelHost.textContent = "ZIWO";
    }

    if (currentUrl !== normalized) {
      currentUrl = normalized;
      ziwoFrame.src = normalized;
    }
  }

  async function init() {
    const res = await chrome.storage.sync.get(SETTINGS_KEY);
    const settings = res[SETTINGS_KEY] || {};
    applyTheme(settings.theme || "auto");
    loadWorkspace(settings.url || "");
  }

  reloadBtn.addEventListener("click", () => {
    if (currentUrl) {
      ziwoFrame.src = currentUrl;
    }
  });

  popoutBtn.addEventListener("click", async () => {
    await chrome.runtime.sendMessage({ type: "OPEN_OR_FOCUS", forceWindow: true });
    window.close();
  });

  setupForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const normalized = normalizeUrl(setupUrlInput.value);
    if (!normalized) return;

    const res = await chrome.storage.sync.get(SETTINGS_KEY);
    const existing = res[SETTINGS_KEY] || { autoDial: true, theme: "auto", displayMode: "sidepanel" };
    await chrome.storage.sync.set({
      [SETTINGS_KEY]: { ...existing, url: normalized },
    });
    loadWorkspace(normalized);
  });

  chrome.storage.onChanged.addListener((changes, areaName) => {
    if (areaName === "sync" && changes[SETTINGS_KEY]) {
      const next = changes[SETTINGS_KEY].newValue || {};
      applyTheme(next.theme || "auto");
      loadWorkspace(next.url || "");
    }
  });

  init();
})();
