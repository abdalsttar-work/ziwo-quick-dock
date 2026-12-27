const SETTINGS_KEY = "ziwo_settings";
const BOUNDS_KEY = "ziwo_bounds";
const STATE_KEY = "ziwo_window_state";
const SIDEPANEL_DIAL_KEY = "pending_sidepanel_dial";

const MENU_CALL_SELECTION = "ziwo_call_selection";
const MENU_CALL_LINK = "ziwo_call_link";

const DEFAULT_SETTINGS = {
  url: "",
  autoDial: true,
  theme: "auto",
  displayMode: "window",
};

const DEFAULT_BOUNDS = {
  width: 420,
  height: 680,
};

let boundsSaveTimer = null;
let cachedDisplayMode = "window";

async function syncDisplayModeCache() {
  try {
    const res = await chrome.storage.sync.get(SETTINGS_KEY);
    cachedDisplayMode = (res[SETTINGS_KEY] && res[SETTINGS_KEY].displayMode) || "window";
  } catch {
    cachedDisplayMode = "window";
  }
}

syncDisplayModeCache();

chrome.storage.onChanged.addListener((changes, areaName) => {
  if (areaName === "sync" && changes[SETTINGS_KEY]) {
    const next = changes[SETTINGS_KEY].newValue || {};
    cachedDisplayMode = next.displayMode || "window";
  }
});

// --- Helpers ---

function normalizeZiwoUrl(raw) {
  const trimmed = (raw || "").trim();
  if (!trimmed) return "";
  if (/^https?:\/\//i.test(trimmed)) {
    try {
      return new URL(trimmed).toString();
    } catch {
      return "";
    }
  }
  // Allow entering just "mycompany" or "mycompany.ziwo.io"
  const host = trimmed.includes(".") ? trimmed : `${trimmed}.ziwo.io`;
  try {
    return new URL(`https://${host}`).toString();
  } catch {
    return "";
  }
}

function extractPhoneNumber(raw) {
  if (!raw) return "";
  let text = String(raw).trim();
  if (/^tel:/i.test(text)) {
    text = text.replace(/^tel:/i, "");
    try {
      text = decodeURIComponent(text);
    } catch {
      // keep raw
    }
  }
  // Convert Arabic-Indic / Persian numerals to Western digits
  text = text
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0));

  // Try matching a phone-like sequence inside arbitrary selected text
  const match = text.match(/(\+?\d[\d\s().-]{4,}\d)/);
  const candidate = match ? match[1] : text;

  const hasPlus = candidate.trim().startsWith("+");
  const digits = candidate.replace(/\D/g, "");
  if (digits.length < 3) return "";
  return hasPlus ? `+${digits}` : digits;
}

async function getSettings() {
  const res = await chrome.storage.sync.get(SETTINGS_KEY);
  return { ...DEFAULT_SETTINGS, ...(res[SETTINGS_KEY] || {}) };
}

async function getSavedBounds() {
  const res = await chrome.storage.local.get(BOUNDS_KEY);
  return { ...DEFAULT_BOUNDS, ...(res[BOUNDS_KEY] || {}) };
}

async function getWindowState() {
  try {
    const res = await chrome.storage.session.get(STATE_KEY);
    if (res[STATE_KEY]) return res[STATE_KEY];
  } catch {
    // fallback to local
  }
  const res = await chrome.storage.local.get(STATE_KEY);
  return res[STATE_KEY] || { windowId: null, tabId: null };
}

async function setWindowState(state) {
  try {
    await chrome.storage.session.set({ [STATE_KEY]: state });
  } catch {
    // ignore
  }
  await chrome.storage.local.set({ [STATE_KEY]: state });
}

async function findExistingZiwoWindow() {
  const state = await getWindowState();
  if (state.windowId) {
    try {
      const win = await chrome.windows.get(state.windowId, { populate: true });
      if (win) {
        const tabId = (win.tabs && win.tabs[0] && win.tabs[0].id) || state.tabId;
        return { window: win, tabId };
      }
    } catch {
      // Window was closed
    }
  }

  // Fallback: check if a popup window is already open on the configured origin
  const settings = await getSettings();
  const normalized = normalizeZiwoUrl(settings.url);
  if (normalized) {
    const targetOrigin = new URL(normalized).origin;
    const allWindows = await chrome.windows.getAll({ populate: true, windowTypes: ["popup"] });
    for (const win of allWindows) {
      const tab = win.tabs && win.tabs[0];
      if (tab && tab.url && tab.url.startsWith(targetOrigin)) {
        await setWindowState({ windowId: win.id, tabId: tab.id });
        return { window: win, tabId: tab.id };
      }
    }
  }

  await setWindowState({ windowId: null, tabId: null });
  return null;
}

async function openOrFocusZiwo({ toggleIfFocused = false } = {}) {
  const settings = await getSettings();
  const url = normalizeZiwoUrl(settings.url);

  if (!url) {
    // Open setup popup if URL isn't configured yet
    try {
      await chrome.action.openPopup();
    } catch {
      await chrome.windows.create({
        url: chrome.runtime.getURL("popup.html?setup=1"),
        type: "popup",
        width: 360,
        height: 480,
        focused: true,
      });
    }
    return { status: "needs_setup" };
  }

  const existing = await findExistingZiwoWindow();
  if (existing) {
    const win = existing.window;
    if (toggleIfFocused && win.focused && win.state !== "minimized") {
      await chrome.windows.update(win.id, { state: "minimized" });
      return { status: "minimized", windowId: win.id, tabId: existing.tabId };
    }

    const updateInfo = { focused: true };
    if (win.state === "minimized") {
      updateInfo.state = "normal";
    }
    await chrome.windows.update(win.id, updateInfo);
    return { status: "focused", windowId: win.id, tabId: existing.tabId, newlyCreated: false };
  }

  // Create new sleek floating popup window
  const bounds = await getSavedBounds();
  const createOpts = {
    url,
    type: "popup",
    width: Math.max(340, Math.round(bounds.width || DEFAULT_BOUNDS.width)),
    height: Math.max(460, Math.round(bounds.height || DEFAULT_BOUNDS.height)),
    focused: true,
  };

  if (typeof bounds.left === "number" && typeof bounds.top === "number") {
    createOpts.left = Math.round(bounds.left);
    createOpts.top = Math.round(bounds.top);
  } else {
    // Position neatly near the right edge of the active Chrome window
    try {
      const current = await chrome.windows.getLastFocused();
      if (current && typeof current.left === "number" && typeof current.width === "number") {
        createOpts.left = Math.max(0, Math.round(current.left + current.width - createOpts.width - 24));
        createOpts.top = Math.max(0, Math.round((current.top || 40) + 70));
      }
    } catch {
      // let Chrome decide position
    }
  }

  const created = await chrome.windows.create(createOpts);
  const tabId = created.tabs && created.tabs[0] ? created.tabs[0].id : null;
  await setWindowState({ windowId: created.id, tabId });
  return { status: "opened", windowId: created.id, tabId, newlyCreated: true };
}

async function waitForTabReady(tabId, timeoutMs = 10000) {
  try {
    const tab = await chrome.tabs.get(tabId);
    if (tab.status === "complete") return true;
  } catch {
    return false;
  }

  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      chrome.tabs.onUpdated.removeListener(onUpdated);
      resolve(true);
    }, timeoutMs);

    function onUpdated(updatedId, info) {
      if (updatedId === tabId && info.status === "complete") {
        clearTimeout(timer);
        chrome.tabs.onUpdated.removeListener(onUpdated);
        resolve(true);
      }
    }

    chrome.tabs.onUpdated.addListener(onUpdated);
  });
}

async function tryMainWorldApiDial(tabId, phoneNumber) {
  try {
    const results = await chrome.scripting.executeScript({
      target: { tabId, allFrames: true },
      world: "MAIN",
      func: (phone) => {
        try {
          if (window.ZIWO && window.ZIWO.calls && typeof window.ZIWO.calls.startCall === "function") {
            window.ZIWO.calls.startCall(phone);
            return { dialed: true, method: "ZIWO.calls.startCall" };
          }
          if (window.ZIWO && typeof window.ZIWO.startCall === "function") {
            window.ZIWO.startCall(phone);
            return { dialed: true, method: "ZIWO.startCall" };
          }
          if (typeof window.startCall === "function") {
            window.startCall(phone);
            return { dialed: true, method: "window.startCall" };
          }
          if (typeof window.clickToCall === "function") {
            window.clickToCall(phone);
            return { dialed: true, method: "window.clickToCall" };
          }
        } catch {
          // fall through to DOM dialer
        }
        return { dialed: false };
      },
      args: [phoneNumber],
    });
    const hit = (results || []).find((r) => r && r.result && r.result.dialed);
    return hit ? hit.result : { dialed: false };
  } catch {
    return { dialed: false };
  }
}

async function tryDomDial(tabId, phoneNumber, autoDial) {
  await chrome.scripting.executeScript({
    target: { tabId, allFrames: true },
    files: ["dialer.js"],
  });

  const results = await chrome.scripting.executeScript({
    target: { tabId, allFrames: true },
    func: async (phone, shouldAutoDial) => {
      if (typeof window.__ziwoQuickDial === "function") {
        return await window.__ziwoQuickDial(phone, { autoDial: shouldAutoDial, showFeedback: true });
      }
      return { dialed: false, filled: false };
    },
    args: [phoneNumber, autoDial],
  });

  const list = (results || []).map((r) => r && r.result).filter(Boolean);
  const dialed = list.find((r) => r.dialed);
  if (dialed) return dialed;
  const filled = list.find((r) => r.filled);
  if (filled) return filled;
  return { dialed: false, filled: false };
}

async function showTopToast(tabId, text, tone = "info") {
  try {
    await chrome.scripting.executeScript({
      target: { tabId, allFrames: false },
      files: ["dialer.js"],
    });
    await chrome.scripting.executeScript({
      target: { tabId, allFrames: false },
      func: (msg, t) => {
        if (typeof window.__ziwoShowToast === "function") {
          window.__ziwoShowToast(msg, t);
        }
      },
      args: [text, tone],
    });
  } catch {
    // ignore
  }
}

async function dialNumberInZiwo(rawNumber) {
  const number = extractPhoneNumber(rawNumber);
  if (!number) {
    return { ok: false, error: "invalid_number" };
  }

  const result = await openOrFocusZiwo({ toggleIfFocused: false });
  if (result.status === "needs_setup" || !result.tabId) {
    return { ok: false, error: "needs_setup" };
  }

  const settings = await getSettings();
  const autoDial = settings.autoDial !== false;

  if (result.newlyCreated) {
    await waitForTabReady(result.tabId, 12000);
  }

  // Poll cleanly so freshly-loaded SPA / webphone frames finish mounting
  const maxAttempts = result.newlyCreated ? 14 : 4;
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    if (autoDial) {
      const apiRes = await tryMainWorldApiDial(result.tabId, number);
      if (apiRes.dialed) {
        await showTopToast(result.tabId, `Calling ${number}...`, "success");
        return { ok: true, number, ...apiRes };
      }
    }

    try {
      const domRes = await tryDomDial(result.tabId, number, autoDial);
      if (domRes.dialed || domRes.filled) {
        return { ok: true, number, ...domRes };
      }
    } catch (err) {
      console.warn("ZIWO Quick Dock: dialer injection failed:", err);
      return { ok: true, number, dialed: false, needsHostPermission: true };
    }

    await new Promise((r) => setTimeout(r, 500));
  }

  await showTopToast(result.tabId, `Copied ${number} — open ZIWO dialpad & paste`, "warn");
  return { ok: true, number, dialed: false, filled: false };
}

// --- Context Menus ---

function setupContextMenus() {
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({
      id: MENU_CALL_SELECTION,
      title: 'Call "%s" with ZIWO',
      contexts: ["selection"],
    });

    chrome.contextMenus.create({
      id: MENU_CALL_LINK,
      title: "Call link with ZIWO",
      contexts: ["link"],
      targetUrlPatterns: ["tel:*"],
    });
  });
}

chrome.runtime.onInstalled.addListener(() => {
  setupContextMenus();
});

chrome.runtime.onStartup.addListener(() => {
  setupContextMenus();
});

async function queueSidePanelDial(rawNumber) {
  const number = extractPhoneNumber(rawNumber);
  if (!number) return { ok: false, error: "invalid_number" };

  const settings = await getSettings();
  if (!normalizeZiwoUrl(settings.url)) {
    return { ok: false, error: "needs_setup" };
  }

  await chrome.storage.local.set({
    [SIDEPANEL_DIAL_KEY]: {
      id: `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      number,
      autoDial: settings.autoDial !== false,
      createdAt: Date.now(),
    },
  });

  return { ok: true, number, mode: "sidepanel" };
}

chrome.contextMenus.onClicked.addListener((info, tab) => {
  const raw =
    info.menuItemId === MENU_CALL_SELECTION
      ? info.selectionText
      : info.menuItemId === MENU_CALL_LINK
        ? info.linkUrl
        : "";
  if (!raw) return;

  if (cachedDisplayMode === "sidepanel" && chrome.sidePanel && chrome.sidePanel.open && tab && tab.windowId) {
    // Open side panel synchronously to preserve Chrome's user gesture requirement
    chrome.sidePanel.open({ windowId: tab.windowId }).catch(() => {});
    queueSidePanelDial(raw);
    return;
  }

  dialNumberInZiwo(raw);
});

// --- Keyboard Shortcut ---

chrome.commands.onCommand.addListener((command, tab) => {
  if (command !== "toggle-ziwo") return;

  if (cachedDisplayMode === "sidepanel" && chrome.sidePanel && chrome.sidePanel.open && tab && tab.windowId) {
    chrome.sidePanel.open({ windowId: tab.windowId }).catch(() => {
      openOrFocusZiwo({ toggleIfFocused: true });
    });
    return;
  }

  openOrFocusZiwo({ toggleIfFocused: true });
});

// --- Remember Window Size & Position ---

chrome.windows.onBoundsChanged.addListener(async (win) => {
  const state = await getWindowState();
  if (!state.windowId || win.id !== state.windowId) return;
  if (win.state === "minimized" || win.state === "fullscreen") return;

  clearTimeout(boundsSaveTimer);
  boundsSaveTimer = setTimeout(() => {
    chrome.storage.local.set({
      [BOUNDS_KEY]: {
        width: win.width,
        height: win.height,
        left: win.left,
        top: win.top,
      },
    });
  }, 350);
});

chrome.windows.onRemoved.addListener(async (windowId) => {
  const state = await getWindowState();
  if (state.windowId === windowId) {
    await setWindowState({ windowId: null, tabId: null });
  }
});

// --- Messages from Popup UI ---

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  (async () => {
    if (msg.type === "GET_STATUS") {
      const existing = await findExistingZiwoWindow();
      const settings = await getSettings();
      const bounds = await getSavedBounds();
      sendResponse({
        running: Boolean(existing),
        focused: Boolean(existing && existing.window.focused),
        minimized: Boolean(existing && existing.window.state === "minimized"),
        settings,
        bounds,
      });
      return;
    }

    if (msg.type === "OPEN_OR_FOCUS") {
      const res = await openOrFocusZiwo({ toggleIfFocused: false });
      sendResponse(res);
      return;
    }

    if (msg.type === "TOGGLE_WINDOW") {
      const res = await openOrFocusZiwo({ toggleIfFocused: true });
      sendResponse(res);
      return;
    }

    if (msg.type === "MINIMIZE_WINDOW") {
      const existing = await findExistingZiwoWindow();
      if (existing) {
        await chrome.windows.update(existing.window.id, { state: "minimized" });
      }
      sendResponse({ ok: true });
      return;
    }

    if (msg.type === "APPLY_PRESET") {
      const { width, height } = msg;
      const bounds = await getSavedBounds();
      const updated = { ...bounds, width, height };
      await chrome.storage.local.set({ [BOUNDS_KEY]: updated });
      const existing = await findExistingZiwoWindow();
      if (existing) {
        await chrome.windows.update(existing.window.id, { width, height, state: "normal" });
      }
      sendResponse({ ok: true, bounds: updated });
      return;
    }

    if (msg.type === "DIAL_NUMBER") {
      const settings = await getSettings();
      if (settings.displayMode === "sidepanel" && !msg.forceWindow) {
        const res = await queueSidePanelDial(msg.number);
        sendResponse(res);
        return;
      }
      const res = await dialNumberInZiwo(msg.number);
      sendResponse(res);
      return;
    }

    sendResponse({ ok: false });
  })();

  return true;
});
