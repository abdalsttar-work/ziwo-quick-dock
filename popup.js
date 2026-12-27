(() => {
  const SETTINGS_KEY = "ziwo_settings";

  let settings = { url: "", autoDial: true, theme: "auto", displayMode: "window" };
  let isRunning = false;
  let toastTimer = null;
  let currentWindowId = null;

  if (typeof chrome !== "undefined" && chrome.windows && chrome.windows.getCurrent) {
    chrome.windows.getCurrent((win) => {
      if (win) currentWindowId = win.id;
    });
  }

  // DOM
  const statusPill = document.getElementById("statusPill");
  const statusLabel = document.getElementById("statusLabel");
  const sidePanelBtn = document.getElementById("sidePanelBtn");
  const headerShortcutBtn = document.getElementById("headerShortcutBtn");
  const themeBtn = document.getElementById("themeBtn");
  const themeIcon = document.getElementById("themeIcon");
  const settingsBtn = document.getElementById("settingsBtn");

  const mainView = document.getElementById("mainView");
  const settingsView = document.getElementById("settingsView");

  const openBtn = document.getElementById("openBtn");
  const openBtnLabel = document.getElementById("openBtnLabel");
  const shortcutBadge = document.getElementById("shortcutBadge");
  const minimizeBtn = document.getElementById("minimizeBtn");
  const dialForm = document.getElementById("dialForm");
  const dialInput = document.getElementById("dialInput");
  const workspaceHost = document.getElementById("workspaceHost");
  const changeShortcutLink = document.getElementById("changeShortcutLink");
  const editUrlLink = document.getElementById("editUrlLink");

  const settingsForm = document.getElementById("settingsForm");
  const settingsHeading = document.getElementById("settingsHeading");
  const backBtn = document.getElementById("backBtn");
  const urlInput = document.getElementById("urlInput");
  const autoDialToggle = document.getElementById("autoDialToggle");
  const modeBtns = Array.from(document.querySelectorAll(".mode-btn"));
  const presetBtns = Array.from(document.querySelectorAll(".preset-btn"));
  const shortcutBtn = document.getElementById("shortcutBtn");
  const settingsShortcutSub = document.getElementById("settingsShortcutSub");
  const saveSettingsBtn = document.getElementById("saveSettingsBtn");
  const toastEl = document.getElementById("toast");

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

  function showToast(msg, duration = 2000) {
    clearTimeout(toastTimer);
    toastEl.textContent = msg;
    toastEl.classList.remove("hidden");
    toastTimer = setTimeout(() => toastEl.classList.add("hidden"), duration);
  }

  function applyTheme(theme) {
    settings.theme = theme || "auto";
    if (settings.theme === "auto") {
      document.documentElement.removeAttribute("data-theme");
      themeBtn.title = "Theme: Auto (click for Light)";
      themeIcon.innerHTML =
        '<circle cx="12" cy="12" r="9"></circle><path d="M12 3v18"></path><path d="M12 7.5a4.5 4.5 0 0 1 0 9"></path>';
    } else if (settings.theme === "light") {
      document.documentElement.setAttribute("data-theme", "light");
      themeBtn.title = "Theme: Light (click for Dark)";
      themeIcon.innerHTML =
        '<circle cx="12" cy="12" r="5"></circle><line x1="12" y1="1" x2="12" y2="3"></line><line x1="12" y1="21" x2="12" y2="23"></line><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"></line><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"></line><line x1="1" y1="12" x2="3" y2="12"></line><line x1="21" y1="12" x2="23" y2="12"></line><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"></line><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"></line>';
    } else {
      document.documentElement.setAttribute("data-theme", "dark");
      themeBtn.title = "Theme: Dark (click for Auto)";
      themeIcon.innerHTML =
        '<path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"></path>';
    }
  }

  function showView(view) {
    const hasUrl = Boolean(normalizeUrl(settings.url));
    if (view === "settings" || !hasUrl) {
      mainView.classList.add("hidden");
      settingsView.classList.remove("hidden");
      settingsBtn.classList.add("active");
      settingsHeading.textContent = hasUrl ? "Workspace Settings" : "Connect Your ZIWO";
      saveSettingsBtn.textContent = hasUrl ? "Save Changes" : "Save & Open ZIWO";
      backBtn.classList.toggle("hidden", !hasUrl);
      urlInput.value = settings.url || "";
      autoDialToggle.checked = settings.autoDial !== false;
      if (!hasUrl) urlInput.focus();
    } else {
      settingsView.classList.add("hidden");
      mainView.classList.remove("hidden");
      settingsBtn.classList.remove("active");
      try {
        workspaceHost.textContent = new URL(normalizeUrl(settings.url)).host;
      } catch {
        workspaceHost.textContent = settings.url;
      }
      dialInput.focus();
    }
  }

  function updateModeButtons() {
    const mode = settings.displayMode || "window";
    modeBtns.forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.mode === mode);
    });
  }

  function openZiwoSidePanelSync() {
    if (!chrome.sidePanel || !chrome.sidePanel.open) {
      showToast("Side Panel requires Chrome 116+");
      return false;
    }
    if (currentWindowId !== null) {
      chrome.sidePanel.open({ windowId: currentWindowId }).catch(() => {});
      return true;
    }
    chrome.windows.getCurrent((win) => {
      if (win) chrome.sidePanel.open({ windowId: win.id }).catch(() => {});
    });
    return true;
  }

  function updateStatusUI(status) {
    isRunning = Boolean(status.running);
    const isSidePanelMode = (settings.displayMode || "window") === "sidepanel";
    statusPill.classList.toggle("live", isRunning);
    statusLabel.textContent = isRunning
      ? status.minimized
        ? "Running (Hidden)"
        : "Running"
      : isSidePanelMode
        ? "Side Panel Mode"
        : "Standby";
    openBtnLabel.textContent = isSidePanelMode
      ? "Open ZIWO Side Panel"
      : isRunning
        ? "Bring ZIWO to Front"
        : "Open ZIWO";
    minimizeBtn.classList.toggle("hidden", isSidePanelMode || !isRunning || status.minimized);
    updateModeButtons();

    const w = status.bounds && status.bounds.width;
    presetBtns.forEach((btn) => {
      const bw = Number(btn.dataset.w);
      btn.classList.toggle("active", Boolean(w && Math.abs(w - bw) <= 20));
    });
  }

  function openShortcutsPage() {
    chrome.tabs.create({ url: "chrome://extensions/shortcuts" });
  }

  async function loadLiveShortcut() {
    if (!chrome.commands || !chrome.commands.getAll) return;
    try {
      const commands = await chrome.commands.getAll();
      const cmd = commands.find((c) => c.name === "toggle-ziwo");
      const label = cmd && cmd.shortcut ? cmd.shortcut : "Not set";
      shortcutBadge.textContent = label;
      settingsShortcutSub.textContent = `Current: ${label}`;
    } catch {
      // keep default
    }
  }

  async function refreshStatus() {
    loadLiveShortcut();
    const res = await chrome.runtime.sendMessage({ type: "GET_STATUS" });
    if (!res) return;
    settings = { ...settings, ...(res.settings || {}) };
    applyTheme(settings.theme);
    updateStatusUI(res);

    const forceSetup = new URLSearchParams(window.location.search).get("setup") === "1";
    showView(forceSetup || !normalizeUrl(settings.url) ? "settings" : "main");
  }

  // Events
  sidePanelBtn.addEventListener("click", () => {
    if (!normalizeUrl(settings.url)) {
      showToast("Set your ZIWO URL first");
      showView("settings");
      return;
    }
    if (openZiwoSidePanelSync()) {
      window.close();
    }
  });

  openBtn.addEventListener("click", async () => {
    if ((settings.displayMode || "window") === "sidepanel") {
      if (openZiwoSidePanelSync()) {
        window.close();
      }
      return;
    }
    await chrome.runtime.sendMessage({ type: "OPEN_OR_FOCUS" });
    window.close();
  });

  minimizeBtn.addEventListener("click", async () => {
    await chrome.runtime.sendMessage({ type: "MINIMIZE_WINDOW" });
    showToast("ZIWO hidden (call stays active)");
    const res = await chrome.runtime.sendMessage({ type: "GET_STATUS" });
    if (res) updateStatusUI(res);
  });

  dialForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const raw = dialInput.value.trim();
    if (!raw) {
      dialInput.focus();
      return;
    }
    if ((settings.displayMode || "window") === "sidepanel") {
      openZiwoSidePanelSync();
    }
    const res = await chrome.runtime.sendMessage({ type: "DIAL_NUMBER", number: raw });
    if (res && res.ok) {
      window.close();
    } else if (res && res.error === "invalid_number") {
      showToast("Please enter a valid phone number");
      dialInput.focus();
    } else {
      showToast("Please set your ZIWO URL first");
      showView("settings");
    }
  });

  settingsBtn.addEventListener("click", () => {
    const isSettingsOpen = !settingsView.classList.contains("hidden");
    showView(isSettingsOpen ? "main" : "settings");
  });

  editUrlLink.addEventListener("click", () => {
    showView("settings");
    urlInput.focus();
    urlInput.select();
  });

  backBtn.addEventListener("click", () => showView("main"));

  themeBtn.addEventListener("click", async () => {
    const order = ["auto", "light", "dark"];
    const next = order[(order.indexOf(settings.theme) + 1) % order.length];
    applyTheme(next);
    await chrome.storage.sync.set({ [SETTINGS_KEY]: settings });
  });

  modeBtns.forEach((btn) => {
    btn.addEventListener("click", async () => {
      settings.displayMode = btn.dataset.mode;
      updateModeButtons();
      await chrome.storage.sync.set({ [SETTINGS_KEY]: settings });
      showToast(
        settings.displayMode === "sidepanel" ? "Default mode: Side Panel" : "Default mode: Floating Window"
      );
      const res = await chrome.runtime.sendMessage({ type: "GET_STATUS" });
      if (res) updateStatusUI(res);
    });
  });

  presetBtns.forEach((btn) => {
    btn.addEventListener("click", async () => {
      const width = Number(btn.dataset.w);
      const height = Number(btn.dataset.h);
      await chrome.runtime.sendMessage({ type: "APPLY_PRESET", width, height });
      presetBtns.forEach((b) => b.classList.toggle("active", b === btn));
      showToast(`Size set to ${width} × ${height}`);
    });
  });

  headerShortcutBtn.addEventListener("click", openShortcutsPage);
  changeShortcutLink.addEventListener("click", openShortcutsPage);
  shortcutBtn.addEventListener("click", openShortcutsPage);
  shortcutBadge.addEventListener("click", (e) => {
    e.stopPropagation();
    openShortcutsPage();
  });

  settingsForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const normalized = normalizeUrl(urlInput.value);
    if (!normalized) {
      showToast("Please enter a valid ZIWO URL");
      urlInput.focus();
      return;
    }

    const wasEmpty = !normalizeUrl(settings.url);
    settings.url = normalized;
    settings.autoDial = autoDialToggle.checked;

    // Request optional host permission for non-*.ziwo.io custom domains so auto-dial works
    try {
      const parsed = new URL(normalized);
      if (!parsed.hostname.endsWith(".ziwo.io") && !parsed.hostname.endsWith(".aswat.co")) {
        const originPattern = `${parsed.origin}/*`;
        const already = await chrome.permissions.contains({ origins: [originPattern] });
        if (!already) {
          await chrome.permissions.request({ origins: [originPattern] });
        }
      }
    } catch {
      // optional permission declined or unsupported — opening window still works
    }

    await chrome.storage.sync.set({ [SETTINGS_KEY]: settings });

    if (wasEmpty) {
      await chrome.runtime.sendMessage({ type: "OPEN_OR_FOCUS" });
      window.close();
    } else {
      showToast("Settings saved ✓");
      showView("main");
    }
  });

  // Init
  refreshStatus();
})();
