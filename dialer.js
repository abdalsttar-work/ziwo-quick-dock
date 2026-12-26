(() => {
  function showOverlayToast(text, tone = "info") {
    if (window.top !== window) return;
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
    if (!el || el.nodeType !== 1) return false;
    const style = window.getComputedStyle(el);
    if (style.display === "none" || style.visibility === "hidden" || style.opacity === "0") {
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
          // ignore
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
    const sig = [
      el.getAttribute("aria-label") || "",
      el.getAttribute("title") || "",
      el.getAttribute("data-testid") || "",
      el.id || "",
      typeof el.className === "string" ? el.className : "",
      el.textContent || "",
    ]
      .join(" ")
      .toLowerCase();

    return /(hang|end|drop|decline|reject|cancel|close|delete|clear|backspace|mute|hold|history|log|record|transfer|conference|missed|inbound|outbound|settings|logout)/.test(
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
    if (a < 0.35) return false;
    return g >= 110 && g > r + 22 && g > b + 15;
  }

  function findKeypadContainer() {
    const buttons = allDeepElements("button, [role='button'], .digit, .key");
    const digitButtons = buttons.filter((b) => /^[0-9]$/.test((b.textContent || "").trim()));
    if (digitButtons.length < 9) return null;

    // Walk up from digit "5" to find the tightest ancestor containing at least 9 digits
    const five = digitButtons.find((b) => (b.textContent || "").trim() === "5") || digitButtons[0];
    let curr = five.parentElement;
    for (let depth = 0; curr && depth < 6; depth++) {
      const inside = digitButtons.filter((b) => curr.contains(b));
      if (inside.length >= 9) return curr;
      curr = curr.parentElement;
    }
    return null;
  }

  function findDialInput() {
    const prioritySelectors = [
      'input[type="tel"]',
      'input[inputmode="tel"]',
      'input[name*="phone" i]',
      'input[name*="dial" i]',
      'input[name*="number" i]',
      'input[name*="callee" i]',
      'input[name*="destination" i]',
      'input[id*="phone" i]',
      'input[id*="dial" i]',
      'input[id*="number" i]',
      'input[placeholder*="phone" i]',
      'input[placeholder*="number" i]',
      'input[placeholder*="dial" i]',
      'input[placeholder*="call" i]',
      'input[placeholder*="رقم"]',
      'input[placeholder*="هاتف"]',
      'input[placeholder*="اتصال"]',
      'input[aria-label*="phone" i]',
      'input[aria-label*="number" i]',
      'input[aria-label*="dial" i]',
      'input[aria-label*="call" i]',
      '[class*="dialpad" i] input',
      '[class*="dialer" i] input',
      '[class*="keypad" i] input',
      '[class*="phone" i] input',
      'ziwo-root input',
      'app-dialpad input',
      'app-dialer input',
    ];

    const invalidTypes = new Set(["password", "email", "checkbox", "radio", "file", "hidden", "submit", "button"]);
    const isUsableInput = (el) =>
      el &&
      el.tagName === "INPUT" &&
      !el.disabled &&
      !el.readOnly &&
      !invalidTypes.has((el.type || "text").toLowerCase());

    const matches = queryDeepVisible(prioritySelectors).filter(isUsableInput);
    if (matches.length > 0) return matches[0];

    // Structural fallback: look for an input inside or right near a 0-9 keypad container
    const keypad = findKeypadContainer();
    if (keypad) {
      let scope = keypad;
      for (let i = 0; scope && i < 4; i++) {
        const inputs = Array.from(scope.querySelectorAll("input")).filter(
          (el) => isVisible(el) && isUsableInput(el)
        );
        if (inputs.length > 0) return inputs[0];
        scope = scope.parentElement;
      }
    }

    // Last resort inside a compact softphone/dialer window (narrow width, single visible text input)
    const allInputs = allDeepElements("input").filter(isUsableInput);
    if (allInputs.length === 1) {
      const ph = (allInputs[0].placeholder || "").toLowerCase();
      if (!ph.includes("email") && !ph.includes("user") && !ph.includes("password")) {
        return allInputs[0];
      }
    }

    return null;
  }

  function tryOpenDialpad() {
    const toggleSelectors = [
      'button[aria-label*="dialpad" i]',
      'button[aria-label*="keypad" i]',
      'button[aria-label*="new call" i]',
      'button[title*="dialpad" i]',
      'button[title*="keypad" i]',
      'button[title*="new call" i]',
      '[data-testid*="dialpad" i]',
      '[data-testid*="keypad" i]',
      '[class*="dialpad" i]:is(button, a, [role="button"])',
      '[class*="keypad" i]:is(button, a, [role="button"])',
    ];
    const btns = queryDeepVisible(toggleSelectors).filter((b) => !b.disabled);
    if (btns[0]) {
      btns[0].click();
      return true;
    }

    // Check Material Icons / icon fonts for "dialpad" or "apps" icon inside clickable button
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

  function setNativeInputValue(input, value) {
    input.focus();
    input.select?.();

    const proto = Object.getPrototypeOf(input);
    const descriptor =
      Object.getOwnPropertyDescriptor(proto, "value") ||
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value");

    if (descriptor && descriptor.set) {
      descriptor.set.call(input, value);
    } else {
      input.value = value;
    }

    input.dispatchEvent(new InputEvent("input", { bubbles: true, cancelable: true, data: value, inputType: "insertText" }));
    input.dispatchEvent(new Event("change", { bubbles: true }));
    input.dispatchEvent(new Event("keyup", { bubbles: true }));
  }

  function findCallButton(inputEl) {
    const explicitSelectors = [
      'button[aria-label*="call" i]',
      'button[aria-label*="dial" i]',
      'button[title*="call" i]',
      'button[title*="dial" i]',
      'button[data-testid*="call" i]',
      'button[data-testid*="dial" i]',
      'button[class*="call-btn" i]',
      'button[class*="start-call" i]',
      'button[class*="make-call" i]',
      'button[class*="dial-btn" i]',
      'button[class*="btn-call" i]',
      '[class*="dialpad" i] button[type="submit"]',
      '[class*="dialer" i] button[type="submit"]',
    ];

    const explicit = queryDeepVisible(explicitSelectors).filter(
      (btn) => !btn.disabled && !isExcludedButton(btn)
    );
    if (explicit.length > 0) return explicit[0];

    // Check buttons containing Material / FA / SVG phone icon (especially green call buttons!)
    const allButtons = allDeepElements("button, [role='button']").filter(
      (btn) => !btn.disabled && !isExcludedButton(btn)
    );

    // Priority 1: Green button with phone/call icon or text
    const greenPhoneBtn = allButtons.find((btn) => {
      const style = window.getComputedStyle(btn);
      const isGreen = isGreenColor(style.backgroundColor) || isGreenColor(style.color);
      if (!isGreen) return false;
      const html = (btn.innerHTML || "").toLowerCase();
      const txt = (btn.textContent || "").trim().toLowerCase();
      return (
        txt === "call" ||
        txt === "dial" ||
        txt === "اتصال" ||
        html.includes("phone") ||
        html.includes("call") ||
        Boolean(btn.querySelector("svg, mat-icon, i"))
      );
    });
    if (greenPhoneBtn) return greenPhoneBtn;

    // Priority 2: Material icon "call" / "phone" / "local_phone" or FA ".fa-phone"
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

    // Priority 3: Button inside the same form or immediately near the keypad
    if (inputEl) {
      const form = inputEl.closest("form");
      if (form) {
        const submitBtn = form.querySelector('button[type="submit"]:not(:disabled)');
        if (isVisible(submitBtn) && !isExcludedButton(submitBtn)) return submitBtn;
      }
    }

    const keypad = findKeypadContainer();
    if (keypad && keypad.parentElement) {
      const nearby = Array.from(keypad.parentElement.querySelectorAll("button, [role='button']")).filter(
        (btn) =>
          isVisible(btn) &&
          !btn.disabled &&
          !isExcludedButton(btn) &&
          !/^[0-9*#+$]$/.test((btn.textContent || "").trim())
      );
      const greenNearby = nearby.find((b) => isGreenColor(window.getComputedStyle(b).backgroundColor));
      if (greenNearby) return greenNearby;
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

  function tryDialViaKeypad(phoneNumber) {
    const keypad = findKeypadContainer();
    if (!keypad) return false;

    const keyButtons = Array.from(keypad.querySelectorAll("button, [role='button'], .digit, .key")).filter(
      isVisible
    );
    const map = new Map();
    keyButtons.forEach((btn) => {
      const txt = (btn.textContent || "").trim();
      const firstChar = txt.charAt(0);
      if (/^[0-9*#+]$/.test(firstChar) && !map.has(firstChar)) {
        map.set(firstChar, btn);
      }
    });

    if (map.size < 10) return false;
    let clicked = 0;
    for (const ch of phoneNumber) {
      const btn = map.get(ch);
      if (btn) {
        btn.click();
        clicked++;
      }
    }
    return clicked >= 3;
  }

  window.__ziwoQuickDial = async function (phoneNumber, { autoDial = true, showFeedback = true } = {}) {
    const copied = window.top === window ? await copyToClipboard(phoneNumber) : false;

    let input = findDialInput();
    if (!input && tryOpenDialpad()) {
      await new Promise((r) => setTimeout(r, 420));
      input = findDialInput();
    }

    let filled = false;
    if (input) {
      setNativeInputValue(input, phoneNumber);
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

    // Give SPA reactive validation a brief moment to enable the call button
    await new Promise((r) => setTimeout(r, 200));

    const callBtn = findCallButton(input);
    if (callBtn) {
      callBtn.click();
      if (showFeedback) showOverlayToast(`Calling ${phoneNumber}...`, "success");
      return { dialed: true, filled: true, copied, method: "button_click" };
    }

    if (input) {
      // Fallback: trigger Enter on input
      input.focus();
      input.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Enter", code: "Enter", keyCode: 13, which: 13, bubbles: true })
      );
      input.dispatchEvent(
        new KeyboardEvent("keypress", { key: "Enter", code: "Enter", keyCode: 13, which: 13, bubbles: true })
      );
      input.dispatchEvent(
        new KeyboardEvent("keyup", { key: "Enter", code: "Enter", keyCode: 13, which: 13, bubbles: true })
      );

      const form = input.closest("form");
      if (form && typeof form.requestSubmit === "function") {
        try {
          form.requestSubmit();
        } catch {
          // ignore
        }
      }
    }

    if (showFeedback) showOverlayToast(`Filled ${phoneNumber} — press Call if needed`, "info");
    return { dialed: false, filled: true, copied, method: "enter_fallback" };
  };

  window.__ziwoShowToast = showOverlayToast;
})();
