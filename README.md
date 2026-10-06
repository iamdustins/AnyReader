# Any Reader 🎙️📄

> **Listen to any document, PDF, Word doc, screenshot, or text message out loud—without awkward pauses, split hyphenated words, or orphan page numbers.**

Works seamlessly across **iPhone (iOS)**, **Android**, and **Desktop PC**.

---

## 🚀 Key Features

* **Smart Text Normalizer**:
  * Strips out annoying page numbers (`Page 14 of 50`, `- 12 -`) and repetitive headers/footers.
  * Re-connects hyphenated word breaks (`informa-\ntion` → `information`).
  * Fixes PDF hard line-wraps so sentences read like continuous, natural human speech.
  * Expands common abbreviations (`w/` → `with`, `vs.` → `versus`, etc.).
* **Multiple Input Types**:
  * **PDFs**: Full multi-page text extraction with progress display.
  * **Word Docs (`.docx`)**: Clean extraction via Mammoth.
  * **Screenshots & Images**: Built-in client-side OCR via Tesseract.js.
  * **Phone Camera**: Point your phone camera at a physical sheet of paper to scan and read it.
  * **Clipboard & Messages**: Paste text messages, emails, or press `Ctrl + V` anywhere.
* **Responsive Audio Player**:
  * Play, Pause, Previous / Next sentence, Stop.
  * Speed selector (0.75x to 2.0x).
  * Interactive sentence highlighting (tap/click any sentence to jump straight to it).
  * Auto-scrolling reader view with Dark, Sepia, and Light modes.
* **100% Client-Side Privacy**:
  * Your files, images, and text never leave your browser or device.

---

## 📱 How to Use on iPhone & Android (Install as App)

1. Open the web link in **Safari (iPhone)** or **Chrome (Android)**.
2. **On iPhone**:
   * Tap the **Share** button (box with an arrow pointing up at the bottom).
   * Scroll down and tap **"Add to Home Screen"**.
   * It will appear on your iPhone screen with an app icon and open fullscreen!
3. **On Android**:
   * Tap the **Three Dots** menu $\rightarrow$ **"Add to Home screen"** or **"Install app"**.

---

## 💻 Running Locally on PC

You can run Any Reader on your local machine:
1. Double-click `start.bat` (or run `npm run dev`).
2. Open the URL shown in your browser.
3. To open on your phone via the same home Wi-Fi network, type the `Network` address (e.g., `http://192.168.1.xxx:5173`) into your phone's browser.

---

## 📦 Building for Production

```bash
npm run build
```
Build output is saved to the `dist/` directory.
