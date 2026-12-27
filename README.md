# Mum's Games

An ad-free, offline-friendly Progressive Web App (PWA) game hub built for Android phones and MacBook browsers, featuring:

- **Spider Solitaire** — Relaxing 1-Suit all-Spades classic with click-and-drag, crisp shuffle/deal sound effects, unlimited Undo, gentle Hints, landscape side rail, and optional Large Card Numbers & Suits.
- **Wordle (UK Edition)** — Daily 5-letter UK-friendly word plus unlimited Practice mode, accepting both UK and US spellings as guesses, High-Contrast & Large Text options, Hard Mode, guess distribution stats, and WhatsApp-friendly emoji sharing.
- **Connections (UK & *Only Connect*-Style)** — 64 curated, offline British puzzles tailored around gardening, baking, knitting, geology, archaeology, history, wildlife, *The Archers*, *Bake Off*, detective stories, and witty wordplay. Includes Daily Wall + Archive browser, `"One away..."` nudge, optional Relaxed Mode (unlimited tries), gentle progressive Hints, and shareable results.

- **Zero ads, zero tracking, zero pop-ups**
- **Works offline** once opened the first time
- **Automatic saving** across every game

---

## Preview Locally

No Node.js or build step is needed — just Python (or any static web server):

```bash
python -m http.server 8000
```

Then open `http://localhost:8000` in your browser.  
To run the automated unit tests for all three games, open `http://localhost:8000/tests/test-runner.html`.

---

## Publish for Free on GitHub Pages

1. Create a new public (or GitHub Pro private) repository on GitHub, e.g. `mums-games`.
2. Push this folder's contents to the `main` branch:
   ```bash
   git init
   git add .
   git commit -m "Initial release: Mum's Games"
   git branch -M main
   git remote add origin https://github.com/TADawson8/mums-games.git
   git push -u origin main
   ```
3. On GitHub, go to **Settings → Pages**.
4. Under **Build and deployment**, set **Source** to **Deploy from a branch**, pick **`main`** and **`/ (root)`**, and click **Save**.
5. After about a minute, your app will be live at:
   `https://tadawson8.github.io/mums-games/`

---

## Install on Your Mum's Android Phone

1. Open the GitHub Pages link in **Google Chrome** on her phone.
2. Either tap the **Install** banner at the top of the Mum's Games hub, **or** tap Chrome's **⋮ menu → Add to Home screen / Install app**.
3. The **Mum's Games** icon will appear on her home screen. Opening it launches full-screen with no browser address bar, and it keeps working even in **Airplane Mode / without Wi-Fi**.

## Open on Her MacBook

- Open the same link in **Safari** or **Chrome**.
- In Safari: **File → Add to Dock…** pins it right onto her MacBook Dock.
- Helpful MacBook keyboard shortcuts:
  - **Spider Solitaire**: `⌘Z` / `Ctrl+Z` (Undo), `H` (Hint), `D` (Deal next row), `Esc` (Close popup)
  - **Wordle**: `A–Z`, `Enter`, `Backspace`, `Esc`
  - **Connections**: `Esc` (Close popup)

---

## Adding More Games or Connections Packs Later

- **New game**: Create a folder under `games/<game-id>/` exporting `mount(container, { onNavigateHome })` (returning `{ unmount }`), register it in `shared/js/games-registry.js`, add its files to `PRECACHE_ASSETS` in `sw.js`, and bump `CACHE_NAME`.
- **More Connections walls**: Append new `{ id, groups }` entries to `games/connections/puzzles.js` and bump `CACHE_NAME` in `sw.js`.
