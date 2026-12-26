(() => {
  if (window.__ziwoQuickDial) return;

  function showOverlayToast(text, tone = "info") {
    const id = "__ziwo_quick_dock_toast";
    let el = document.getElementById(id);
    if (!el) {
      el = document.createElement("div");
      el.id = id;
      Object.assign(el.style, {
        position: "fixed",
        bottom: "16px",
        left: "50%",
        transform: "translateX(-50%)",
        zIndex: "2147483647",
        padding: "9px 15px",
        borderRadius: "999px",
        fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
        fontSize: "12.5px",
        fontWeight: "600",
        boxShadow: "0 8px 24px rgba(0, 0, 0, 0.28)",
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
      el.style.background = "#1e293b";
      el.style.color = "#f8fafc";
    } else {
      el.style.background = "#0f172a";
      el.style.color = "#f8fafc";
    }

    el.textContent = text;
    el.style.opacity = "1";

    clearTimeout(window.__ziwoToastTimer);
    window.__ziwoToastTimer = setTimeout(() => {
      el.style.opacity = "0";
    }, 3200);
  }

  function isVisible(el) {
    if (!el) return false;
    const style = window.getComputedStyle(el);
    if (style.display === "none" || style.visibility === "hidden" || style.opacity === "0") {
      return false;
    }
    const rect = el.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0;
  }

  function getSearchRoots() {
    const roots = [document];
    try {
      document.querySelectorAll("iframe").forEach((frame) => {
        try {
          if (frame.contentDocument) roots.push(frame.contentDocument);
        } catch {
          // cross-origin iframe
        }
      });
    } catch {
      // ignore
    }
    return roots;
  }

  function queryAllVisible(selectors) {
    const found = [];
    const roots = getSearchRoots();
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

  function findDialInput() {
    const prioritySelectors = [
      'input[type="tel"]',
      'input[name*="phone" i]',
      'input[name*="dial" i]',
      'input[name*="number" i]',
      'input[id*="phone" i]',
      'input[id*="dial" i]',
      'input[placeholder*="phone" i]',
      'input[placeholder*="number" i]',
      'input[placeholder*="dial" i]',
      'input[placeholder*="call" i]',
      'input[aria-label*="phone" i]',
      'input[aria-label*="number" i]',
      'input[aria-label*="dial" i]',
      '[class*="dialpad" i] input',
      '[class*="dialer" i] input',
      '[class*="keypad" i] input',
      '[class*="phone" i] input:not([type="password"]):not([type="email"])',
    ];

    const matches = queryAllVisible(prioritySelectors).filter(
      (el) => !el.disabled && !el.readOnly && el.type !== "hidden" && el.type !== "password"
    );
    return matches[0] || null;
  }

  function tryOpenDialpad() {
    const toggleSelectors = [
      'button[aria-label*="dialpad" i]',
      'button[aria-label*="keypad" i]',
      'button[title*="dialpad" i]',
      'button[title*="keypad" i]',
      '[data-testid*="dialpad" i]',
      '[class*="dialpad-btn" i]',
      '[class*="keypad" i] button',
    ];
    const btns = queryAllVisible(toggleSelectors);
    if (btns[0]) {
      btns[0].click();
      return true;
    }
    return false;
  }

  function setNativeInputValue(input, value) {
    input.focus();
    const proto = Object.getPrototypeOf(input);
    const descriptor =
      Object.getOwnPropertyDescriptor(proto, "value") ||
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value");

    if (descriptor && descriptor.set) {
      descriptor.set.call(input, value);
    } else {
      input.value = value;
    }

    input.dispatchEvent(new Event("input", { bubbles: true }));
    input.dispatchEvent(new Event("change", { bubbles: true }));
  }

  function findCallButton(inputEl) {
    const selectors = [
      'button[aria-label*="call" i]:not([aria-label*="end" i]):not([aria-label*="hang" i]):not([aria-label*="history" i]):not([aria-label*="log" i])',
      'button[title*="call" i]:not([title*="end" i]):not([title*="hang" i])',
      'button[data-testid*="call" i]:not([data-testid*="end" i])',
      'button[class*="call-btn" i]',
      'button[class*="start-call" i]',
      'button[class*="dial-btn" i]',
      'button[class*="make-call" i]',
      '[class*="dialpad" i] button[type="submit"]',
      '[class*="dialer" i] button[type="submit"]',
    ];

    const candidates = queryAllVisible(selectors).filter((btn) => !btn.disabled);
    if (candidates.length > 0) return candidates[0];

    // Check closest form submit button around the input
    const form = inputEl && inputEl.closest("form");
    if (form) {
      const submitBtn = form.querySelector('button[type="submit"]:not(:disabled)');
      if (isVisible(submitBtn)) return submitBtn;
    }

    return null;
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

  window.__ziwoQuickDial = async function (phoneNumber, { autoDial = true } = {}) {
    const copied = await copyToClipboard(phoneNumber);

    // 1. If ZIWO plugin global helper is exposed on the page, try it directly
    if (autoDial) {
      try {
        if (typeof window.startCall === "function") {
          window.startCall(phoneNumber);
          showOverlayToast(`Calling ${phoneNumber}...`, "success");
          return { dialed: true, copied, method: "plugin_startCall" };
        }
        if (typeof window.clickToCall === "function") {
          window.clickToCall(phoneNumber);
          showOverlayToast(`Calling ${phoneNumber}...`, "success");
          return { dialed: true, copied, method: "plugin_clickToCall" };
        }
      } catch {
        // fallback to DOM dialpad
      }
    }

    // 2. Find dialpad input (attempt opening dialpad if not visible yet)
    let input = findDialInput();
    if (!input && tryOpenDialpad()) {
      await new Promise((r) => setTimeout(r, 350));
      input = findDialInput();
    }

    if (!input) {
      showOverlayToast(`Copied ${phoneNumber} — paste in ZIWO dialpad`, "warn");
      return { dialed: false, filled: false, copied };
    }

    setNativeInputValue(input, phoneNumber);

    if (!autoDial) {
      showOverlayToast(`Ready to call: ${phoneNumber}`, "info");
      return { dialed: false, filled: true, copied };
    }

    // Wait one tick for SPA validation to enable the call button
    await new Promise((r) => setTimeout(r, 120));

    const callBtn = findCallButton(input);
    if (callBtn) {
      callBtn.click();
      showOverlayToast(`Calling ${phoneNumber}...`, "success");
      return { dialed: true, filled: true, copied, method: "button_click" };
    }

    // Fallback: dispatch Enter key on the dialpad input
    input.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Enter", code: "Enter", keyCode: 13, bubbles: true })
    );
    input.dispatchEvent(
      new KeyboardEvent("keyup", { key: "Enter", code: "Enter", keyCode: 13, bubbles: true })
    );
    showOverlayToast(`Filled ${phoneNumber} — press Call if not started`, "info");
    return { dialed: false, filled: true, copied, method: "enter_fallback" };
  };
})();
