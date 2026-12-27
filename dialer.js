(() => {
  function showOverlayToast(text, tone = "info") {
    const id = "__ziwo_quick_dock_toast";
    let el = document.getElementById(id);
    if (!el) {
      el = document.createElement("div");
      el.id = id;
      Object.assign(el.style, {
        position: "fixed",
        top: "12px",
        left: "50%",
        transform: "translateX(-50%)",
        zIndex: "2147483647",
        padding: "8px 14px",
        borderRadius: "999px",
        fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
        fontSize: "12px",
        fontWeight: "600",
        boxShadow: "0 8px 24px rgba(0, 0, 0, 0.32)",
        transition: "opacity 0.2s ease",
        pointerEvents: "none",
        whiteSpace: "nowrap",
      });
      document.documentElement.appendChild(el);
    }

    if (tone === "success") {
      el.style.background = "#065f46";
      el.style.color = "#ecfdf5";
    } else if (tone === "warn") {
      el.style.background = "#7c2d12";
      el.style.color = "#ffedd5";
    } else {
      el.style.background = "#1f141b";
      el.style.color = "#faf7f9";
    }

    el.textContent = text;
    el.style.opacity = "1";

    clearTimeout(window.__ziwoToastTimer);
    window.__ziwoToastTimer = setTimeout(() => {
      el.style.opacity = "0";
    }, 3600);
  }

  function isVisible(el) {
    if (!el || el.nodeType !== 1) return false;
    const style = window.getComputedStyle(el);
    if (style.display === "none" || style.visibility === "hidden" || parseFloat(style.opacity) === 0) {
      return false;
    }
    const rect = el.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0;
  }

  // Deeply collect all DOM roots including Shadow DOM and same-origin iframes
  function collectAllRoots(root = document, visited = new Set()) {
    if (!root || visited.has(root)) return [];
    visited.add(root);
    const roots = [root];

    const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT);
    let node = walker.nextNode();
    while (node) {
      if (node.shadowRoot) {
        roots.push(...collectAllRoots(node.shadowRoot, visited));
      }
      if (node.tagName === "IFRAME") {
        try {
          if (node.contentDocument) {
            roots.push(...collectAllRoots(node.contentDocument, visited));
          }
        } catch {
          // cross-origin iframe handled separately via allFrames: true
        }
      }
      node = walker.nextNode();
    }
    return roots;
  }

  function queryDeepVisible(selectors) {
    const found = [];
    const roots = collectAllRoots(document);
    for (const root of roots) {
      for (const sel of selectors) {
        try {
          root.querySelectorAll(sel).forEach((el) => {
            if (isVisible(el) && !found.includes(el)) {
              found.push(el);
            }
          });
        } catch {
          // ignore invalid selector
        }
      }
    }
    return found;
  }

  function allDeepElements(tagFilter = null) {
    const out = [];
    const roots = collectAllRoots(document);
    for (const root of roots) {
      const list = tagFilter ? root.querySelectorAll(tagFilter) : root.querySelectorAll("*");
      list.forEach((el) => {
        if (isVisible(el)) out.push(el);
      });
    }
    return out;
  }

  function isExcludedButton(el) {
    const text = (el.textContent || "").trim();
    // Exclude Caller ID selector buttons like "Default +971 4 837 2900"
    if (/\+\d[\d\s-]{4,}/.test(text) || /default/i.test(text)) {
      return true;
    }

    // Exclude bottom navigation bar / footer buttons
    const rect = el.getBoundingClientRect();
    if (window.innerHeight > 300 && rect.top > window.innerHeight - 62) {
      return true;
    }

    const sig = [
      el.getAttribute("aria-label") || "",
      el.getAttribute("title") || "",
      el.getAttribute("data-testid") || "",
      el.id || "",
      typeof el.className === "string" ? el.className : "",
      text,
    ]
      .join(" ")
      .toLowerCase();

    return /(caller|cli|select|dropdown|menu|option|default|hang|end|drop|decline|reject|cancel|close|delete|clear|backspace|mute|hold|history|recent|log|record|transfer|conference|missed|inbound|outbound|settings|logout|nav|tab|footer|chat|intercom|crisp|zendesk|support|flag|country)/.test(
      sig
    );
  }

  function isGreenColor(cssColor) {
    if (!cssColor) return false;
    const m = cssColor.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)/);
    if (!m) return false;
    const r = Number(m[1]);
    const g = Number(m[2]);
    const b = Number(m[3]);
    const a = m[4] !== undefined ? Number(m[4]) : 1;
    if (a < 0.4) return false;
    return g >= 120 && g > r + 25 && g > b + 15;
  }

  function findKeypadContainer() {
    const candidates = allDeepElements("button, [role='button'], div, span");
    const digitEls = candidates.filter((el) => {
      if (el.children.length > 2) return false;
      const txt = (el.textContent || "").trim();
      const firstLine = txt.split(/\s+/)[0];
      return /^[0-9]$/.test(firstLine) && el.getBoundingClientRect().width <= 120;
    });
    if (digitEls.length < 9) return null;

    const five = digitEls.find((b) => (b.textContent || "").trim().startsWith("5")) || digitEls[0];
    let curr = five.parentElement;
    for (let depth = 0; curr && depth < 7; depth++) {
      const inside = digitEls.filter((b) => curr.contains(b));
      if (inside.length >= 9) return curr;
      curr = curr.parentElement;
    }
    return null;
  }

  function findDialInput() {
    const invalidTypes = new Set([
      "password",
      "email",
      "checkbox",
      "radio",
      "file",
      "hidden",
      "submit",
      "button",
    ]);

    const isUsableInput = (el) => {
      if (!el || el.tagName !== "INPUT" || el.disabled || el.readOnly) return false;
      if (invalidTypes.has((el.type || "text").toLowerCase())) return false;
      // Ignore tiny search inputs inside country dropdowns
      const ph = (el.placeholder || "").toLowerCase();
      if (ph.includes("search country") || ph.includes("country")) return false;
      return true;
    };

    const prioritySelectors = [
      'input[type="tel"]',
      'input[inputmode="tel"]',
      'input[name*="phone" i]',
      'input[name*="dial" i]',
      'input[name*="number" i]',
      'input[name*="callee" i]',
      'input[id*="phone" i]',
      'input[id*="dial" i]',
      'input[id*="number" i]',
      'input[placeholder*="phone" i]',
      'input[placeholder*="number" i]',
      'input[placeholder*="dial" i]',
      'input[placeholder*="call" i]',
      'input[placeholder*="+"]',
      'input[placeholder*="رقم"]',
      'input[aria-label*="phone" i]',
      'input[aria-label*="number" i]',
      'input[aria-label*="dial" i]',
      '[class*="dialpad" i] input',
      '[class*="dialer" i] input',
      '[class*="keypad" i] input',
      '[class*="phone" i] input',
      'ziwo-root input',
      'app-dialpad input',
      'app-dialer input',
    ];

    const matches = queryDeepVisible(prioritySelectors).filter(isUsableInput);
    if (matches.length > 0) return matches[0];

    const keypad = findKeypadContainer();
    if (keypad) {
      let scope = keypad;
      for (let i = 0; scope && i < 5; i++) {
        const inputs = Array.from(scope.querySelectorAll("input")).filter(
          (el) => isVisible(el) && isUsableInput(el)
        );
        if (inputs.length > 0) return inputs[0];
        scope = scope.parentElement;
      }
    }

    // Top-bar phone input fallback (visible input in the top 140px of the dialer window)
    const allInputs = allDeepElements("input").filter(isUsableInput);
    const topInput = allInputs.find((el) => {
      const rect = el.getBoundingClientRect();
      const ph = (el.placeholder || "").toLowerCase();
      return (
        rect.top >= 0 &&
        rect.top < 150 &&
        rect.width > 100 &&
        !ph.includes("email") &&
        !ph.includes("user") &&
        !ph.includes("password")
      );
    });
    if (topInput) return topInput;

    return allInputs.length === 1 ? allInputs[0] : null;
  }

  function tryOpenDialpad() {
    const toggleSelectors = [
      'button[aria-label*="dialpad" i]',
      'button[aria-label*="keypad" i]',
      'button[title*="dialpad" i]',
      'button[title*="keypad" i]',
      '[data-testid*="dialpad" i]',
      '[data-testid*="keypad" i]',
    ];
    const btns = queryDeepVisible(toggleSelectors).filter((b) => !b.disabled);
    if (btns[0]) {
      btns[0].click();
      return true;
    }

    const icons = allDeepElements("mat-icon, .material-icons, .material-icons-outlined, i, span");
    for (const icon of icons) {
      const txt = (icon.textContent || "").trim().toLowerCase();
      if (txt === "dialpad" || txt === "add_call") {
        const btn = icon.closest("button, a, [role='button']");
        if (btn && isVisible(btn) && !btn.disabled) {
          btn.click();
          return true;
        }
      }
    }
    return false;
  }

  function fillPhoneInput(input, value) {
    input.focus();

    // Method 1: Native browser insertText (best compatibility with Angular ngx-intl-tel-input / Reactive Forms)
    try {
      input.select();
      document.execCommand("selectAll", false, null);
      document.execCommand("delete", false, null);
      document.execCommand("insertText", false, value);
    } catch {
      // ignore and verify below
    }

    const expectedDigits = value.replace(/\D/g, "");
    const actualDigits = (input.value || "").replace(/\D/g, "");

    // Method 2: Native value setter fallback if execCommand didn't populate the digits
    if (!actualDigits || !actualDigits.endsWith(expectedDigits.slice(-6))) {
      const proto = Object.getPrototypeOf(input);
      const descriptor =
        Object.getOwnPropertyDescriptor(proto, "value") ||
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value");

      if (descriptor && descriptor.set) {
        descriptor.set.call(input, value);
      } else {
        input.value = value;
      }

      input.dispatchEvent(
        new InputEvent("input", {
          bubbles: true,
          cancelable: true,
          data: value,
          inputType: "insertText",
        })
      );
    }

    input.dispatchEvent(new Event("change", { bubbles: true }));
    input.dispatchEvent(new KeyboardEvent("keyup", { key: "0", bubbles: true }));
  }

  function findGreenCallButton() {
    // Search all visible clickable elements (including div/span/button/a/ion-button)
    // for ZIWO's signature circular green Call button
    const elements = allDeepElements("button, [role='button'], a, div, span, ion-button, ion-fab-button");
    const greenCandidates = [];

    for (const el of elements) {
      if (el.disabled || el.getAttribute("aria-disabled") === "true") continue;
      if (isExcludedButton(el)) continue;

      const style = window.getComputedStyle(el);
      if (!isGreenColor(style.backgroundColor)) continue;

      const rect = el.getBoundingClientRect();
      // Must be button-sized (not a tiny green online status dot like 8x8, and not a full-width banner)
      if (rect.width < 34 || rect.height < 34 || rect.width > 160 || rect.height > 110) continue;

      // Ignore the country flag icon in the top-left corner (top < 120, left < 120)
      if (rect.top < 120 && rect.left < 120) continue;

      const isCircular = Math.abs(rect.width - rect.height) <= 12;
      const hasIcon = Boolean(el.querySelector("svg, mat-icon, i, img, path"));
      const isClickable =
        el.tagName === "BUTTON" ||
        el.tagName === "A" ||
        el.getAttribute("role") === "button" ||
        style.cursor === "pointer";

      if (!isClickable && !hasIcon) continue;

      // Score candidates: circular + icon + centered horizontally + lower half of dialer
      const centerOffset = Math.abs(rect.left + rect.width / 2 - window.innerWidth / 2);
      let score = 0;
      if (isCircular) score += 40;
      if (hasIcon) score += 30;
      if (isClickable) score += 20;
      if (rect.top > 180) score += 25;
      if (centerOffset < 80) score += 25;
      if (el.tagName === "BUTTON") score += 15;

      greenCandidates.push({ el, score });
    }

    if (greenCandidates.length === 0) return null;

    // Prefer highest score; if two elements wrap each other, prefer the button or innermost match
    greenCandidates.sort((a, b) => b.score - a.score);
    const top = greenCandidates[0].el;

    // If top is a non-button wrapper containing a green button, click the button
    const innerBtn = top.querySelector("button:not(:disabled)");
    if (innerBtn && isVisible(innerBtn)) return innerBtn;
    return top;
  }

  function findCallButton(inputEl) {
    // Priority 1: ZIWO's signature green circular Call button!
    const greenBtn = findGreenCallButton();
    if (greenBtn) return greenBtn;

    // Priority 2: Explicit call button selectors (strictly excluding caller-id / nav / end-call)
    const explicitSelectors = [
      'button[class*="start-call" i]',
      'button[class*="make-call" i]',
      'button[class*="call-btn" i]',
      'button[class*="dial-btn" i]',
      'button[class*="btn-call" i]',
      'button[data-testid*="start-call" i]',
      'button[data-testid*="make-call" i]',
      'button[aria-label="Call" i]',
      'button[title="Call" i]',
    ];

    const explicit = queryDeepVisible(explicitSelectors).filter(
      (btn) => !btn.disabled && !isExcludedButton(btn)
    );
    if (explicit.length > 0) return explicit[0];

    // Priority 3: Material / FontAwesome phone icon button (not in nav bar, not caller-id)
    const allButtons = allDeepElements("button, [role='button']").filter(
      (btn) => !btn.disabled && !isExcludedButton(btn)
    );

    const iconPhoneBtn = allButtons.find((btn) => {
      const mat = btn.querySelector("mat-icon, .material-icons, .material-icons-outlined");
      if (mat) {
        const iconName = (mat.textContent || "").trim().toLowerCase();
        if (iconName === "call" || iconName === "phone" || iconName === "local_phone") return true;
      }
      if (btn.querySelector('[class*="fa-phone"], [class*="icon-phone"], [class*="icon-call"]')) {
        return true;
      }
      const txt = (btn.textContent || "").trim().toLowerCase();
      return txt === "call" || txt === "dial" || txt === "اتصال";
    });
    if (iconPhoneBtn) return iconPhoneBtn;

    if (inputEl) {
      const form = inputEl.closest("form");
      if (form) {
        const submitBtn = form.querySelector('button[type="submit"]:not(:disabled)');
        if (isVisible(submitBtn) && !isExcludedButton(submitBtn)) return submitBtn;
      }
    }

    return null;
  }

  function clickElementReliably(el) {
    el.focus?.();
    const opts = { bubbles: true, cancelable: true, view: window };
    el.dispatchEvent(new MouseEvent("pointerdown", opts));
    el.dispatchEvent(new MouseEvent("mousedown", opts));
    el.dispatchEvent(new MouseEvent("pointerup", opts));
    el.dispatchEvent(new MouseEvent("mouseup", opts));
    el.click();
  }

  function tryDialViaKeypad(phoneNumber) {
    const keypad = findKeypadContainer();
    if (!keypad) return false;

    const keyButtons = Array.from(keypad.querySelectorAll("button, [role='button'], div, span")).filter(
      (el) => isVisible(el) && el.children.length <= 2
    );
    const map = new Map();
    keyButtons.forEach((btn) => {
      const firstLine = (btn.textContent || "").trim().split(/\s+/)[0];
      if (/^[0-9*#+]$/.test(firstLine) && !map.has(firstLine)) {
        map.set(firstLine, btn);
      }
    });

    if (map.size < 10) return false;
    let clicked = 0;
    for (const ch of phoneNumber) {
      const btn = map.get(ch);
      if (btn) {
        clickElementReliably(btn);
        clicked++;
      }
    }
    return clicked >= 3;
  }

  async function copyToClipboard(text) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      try {
        const ta = document.createElement("textarea");
        ta.value = text;
        ta.style.position = "fixed";
        ta.style.opacity = "0";
        document.body.appendChild(ta);
        ta.select();
        const ok = document.execCommand("copy");
        document.body.removeChild(ta);
        return ok;
      } catch {
        return false;
      }
    }
  }

  window.__ziwoQuickDial = async function (phoneNumber, { autoDial = true, showFeedback = true } = {}) {
    const copied = window.top === window ? await copyToClipboard(phoneNumber) : false;

    let input = findDialInput();
    if (!input && tryOpenDialpad()) {
      await new Promise((r) => setTimeout(r, 450));
      input = findDialInput();
    }

    let filled = false;
    if (input) {
      fillPhoneInput(input, phoneNumber);
      filled = true;
    } else if (tryDialViaKeypad(phoneNumber)) {
      filled = true;
    }

    if (!filled) {
      return { dialed: false, filled: false, copied };
    }

    if (!autoDial) {
      if (showFeedback) showOverlayToast(`Ready to call: ${phoneNumber}`, "info");
      return { dialed: false, filled: true, copied };
    }

    // Wait briefly for ZIWO / Angular validation to enable the green Call button
    let callBtn = null;
    for (let i = 0; i < 6; i++) {
      await new Promise((r) => setTimeout(r, i === 0 ? 220 : 180));
      callBtn = findCallButton(input);
      if (callBtn) break;
    }

    if (callBtn) {
      clickElementReliably(callBtn);
      if (showFeedback) showOverlayToast(`Calling ${phoneNumber}...`, "success");
      return { dialed: true, filled: true, copied, method: "green_call_button" };
    }

    if (input) {
      input.focus();
      input.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Enter", code: "Enter", keyCode: 13, which: 13, bubbles: true })
      );
      input.dispatchEvent(
        new KeyboardEvent("keyup", { key: "Enter", code: "Enter", keyCode: 13, which: 13, bubbles: true })
      );
    }

    if (showFeedback) showOverlayToast(`Filled ${phoneNumber} — tap green Call button`, "warn");
    return { dialed: false, filled: true, copied, method: "enter_fallback" };
  };

  window.__ziwoShowToast = showOverlayToast;

  // Support automatic Click-to-Call when ZIWO is running inside Chrome's Side Panel iframe
  const SIDEPANEL_DIAL_KEY = "pending_sidepanel_dial";
  if (
    window.top !== window &&
    !window.__ziwoSidePanelListenerRegistered &&
    typeof chrome !== "undefined" &&
    chrome.storage &&
    chrome.storage.local
  ) {
    window.__ziwoSidePanelListenerRegistered = true;
    let lastHandledId = null;

    async function handleSidePanelDial(payload) {
      if (!payload || !payload.number || payload.id === lastHandledId) return;
      if (payload.createdAt && Date.now() - payload.createdAt > 25000) return;
      lastHandledId = payload.id;

      // Poll briefly if the Side Panel iframe just mounted
      for (let i = 0; i < 12; i++) {
        const res = await window.__ziwoQuickDial(payload.number, {
          autoDial: payload.autoDial !== false,
          showFeedback: true,
        });
        if (res && (res.dialed || res.filled)) {
          chrome.storage.local.remove(SIDEPANEL_DIAL_KEY);
          return;
        }
        await new Promise((r) => setTimeout(r, 450));
      }
    }

    chrome.storage.local.get(SIDEPANEL_DIAL_KEY, (res) => {
      if (res && res[SIDEPANEL_DIAL_KEY]) {
        handleSidePanelDial(res[SIDEPANEL_DIAL_KEY]);
      }
    });

    chrome.storage.onChanged.addListener((changes, areaName) => {
      if (areaName === "local" && changes[SIDEPANEL_DIAL_KEY] && changes[SIDEPANEL_DIAL_KEY].newValue) {
        handleSidePanelDial(changes[SIDEPANEL_DIAL_KEY].newValue);
      }
    });
  }
})();
