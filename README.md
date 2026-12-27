# ZIWO Quick Dock — Chrome Extension

A calm, lightweight Google Chrome extension (Manifest V3) that keeps your private **ZIWO** softphone one keyboard shortcut away across **all Chrome windows**, plus **Right-Click → Call with ZIWO** from any webpage.

---

## Why a Floating Companion Window?

ZIWO relies on active WebRTC audio and microphone permissions. Unlike a standard toolbar popup (which Chrome destroys the moment you click away — dropping your call), **ZIWO Quick Dock** runs your ZIWO workspace in a sleek, compact floating popup window that stays alive in the background so your login and active calls **never disconnect**.

---

## Features

- **Floating Window OR Full-Height Side Panel:**
  - Click the **Side Panel** icon in the header anytime to dock ZIWO at full browser height alongside your tabs (with microphone & Click-to-Call support), or choose **Side Panel** as your default mode in **Settings (⚙)**.
  - Prefer a multi-window floating popup? Keep **Floating Window** mode (or click the pop-out icon `↗` inside the Side Panel anytime).
- **Show / Hide from Anywhere (`Alt + Shift + Z`):**
  - Press once from any Chrome window or tab to open or bring ZIWO straight to the front.
  - Press again while focused to minimize it cleanly without ending active calls.
- **Right-Click Click-to-Call:**
  - Highlight any phone number on any website (CRM, Google Sheets, WhatsApp Web, etc.) → Right-click → **Call with ZIWO**.
  - Also supports right-clicking `tel:` links and converts Arabic/Persian numerals (`٠-٩`) automatically.
- **Quick Dial Bar:** Click the toolbar icon, paste or type a number, and press `Enter` to call immediately.
- **Private Workspace URL:** Set your custom company ZIWO URL once (supports full URL or subdomain like `mycompany`) and sync it via your Chrome profile.
- **Auto-Press Call Toggle:** Choose whether right-click / Quick Dial starts the call immediately or fills the dialpad for review first (with clipboard fallback).
- **Remembers Size & Position:** Drag or resize the ZIWO window freely — or pick a quick preset (`Compact`, `Balanced`, `Wide`) — and it always reopens right where you left it.
- **Auto Light / Dark Mode:** Matches your system theme with a one-click manual switch.

---

## Installation (Load Unpacked in Chrome)

1. Clone or download this repository:
   ```bash
   git clone https://github.com/abdalsttar-work/ziwo-quick-dock.git
   ```
2. Open Google Chrome and go to `chrome://extensions`.
3. Enable **Developer mode** (top-right toggle).
4. Click **Load unpacked** and select the `ziwo-quick-dock` folder.
5. Click the puzzle icon 🧩 in the toolbar and **Pin** **ZIWO Quick Dock**.
6. Click the extension icon once, enter your company's ZIWO URL, and click **Save & Open ZIWO**.

---

## طريقة التثبيت والاستخدام (بالعربي)

1. افتح `chrome://extensions` في Google Chrome وفعّل **Developer mode**.
2. اضغط **Load unpacked** واختار فولدر `ziwo-quick-dock`.
3. اعمل **Pin** للأيقونة فوق في شريط المتصفح واضغط عليها أول مرة عشان تحط **رابط ZIWO الخاص بشركتك**.
4. من أي نافذة في كروم اضغط **`Alt + Shift + Z`** لإظهار نافذة ZIWO أو إخفائها (بدون ما المكالمة تفصل).
5. ظلل أي رقم تليفون في أي صفحة واضغط **كليك يمين → `Call "..." with ZIWO`** للاتصال مباشرة.

---

## Customizing the Keyboard Shortcut

- **Default shortcut:** `Alt + Shift + Z` (displayed live inside the extension)
- Click the **Keyboard icon** in the header, click the shortcut badge, or open **Settings (⚙) → Change Shortcut** (opens `chrome://extensions/shortcuts` directly).

---

## Project Structure

```text
ziwo-quick-dock/
├── manifest.json     # Manifest V3 configuration, commands & permissions
├── background.js     # Shortcut toggle, floating window manager, bounds memory & right-click menu
├── dialer.js         # Smart dialpad autofill & auto-call helper injected into ZIWO window
├── popup.html        # Calm control card, Quick Dial bar & workspace settings
├── popup.css         # Light/Dark teal theme styling
├── popup.js          # Control card logic, URL normalization & optional host permission request
├── icons/
│   ├── icon16.png
│   ├── icon48.png
│   └── icon128.png
├── LICENSE
└── README.md
```

---

## License

MIT License — see [LICENSE](LICENSE) for details.
