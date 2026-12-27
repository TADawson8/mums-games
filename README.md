# Mum's Games

An ad-free, offline-friendly Progressive Web App (PWA) game hub built for Android phones and MacBook browsers, starting with **1-Suit Spider Solitaire**.

- **Zero ads, zero tracking, zero pop-ups**
- **Works offline** once opened the first time
- **Click & drag** tuned for both Android touchscreens and MacBook trackpads/mice
- **Portrait & landscape layouts** (landscape moves controls to a slim side rail so the 10 columns get wider cards and full screen height)
- **Unlimited Undo**, **gentle Hint highlights**, **automatic saving**, and **win stats**
- **Optional Large Card Numbers & Suits** toggle in Settings
- **Multi-game hub** so more favourites can be added later

---

## Preview Locally

No Node.js or build step is needed — just Python (or any static web server):

```bash
python -m http.server 8000
```

Then open `http://localhost:8000` in your browser.  
To run the automated Spider Solitaire engine unit tests, open `http://localhost:8000/tests/test-runner.html`.

---

## Publish for Free on GitHub Pages

1. Create a new public (or GitHub Pro private) repository on GitHub, e.g. `mums-games`.
2. Push this folder's contents to the `main` branch:
   ```bash
   git init
   git add .
   git commit -m "Initial release: Mum's Games with Spider Solitaire"
   git branch -M main
   git remote add origin https://github.com/<your-username>/mums-games.git
   git push -u origin main
   ```
3. On GitHub, go to **Settings → Pages**.
4. Under **Build and deployment**, set **Source** to **Deploy from a branch**, pick **`main`** and **`/ (root)`**, and click **Save**.
5. After about a minute, your app will be live at:
   `https://<your-username>.github.io/mums-games/`

---

## Install on Your Mum's Android Phone

1. Open the GitHub Pages link in **Google Chrome** on her phone.
2. Either tap the **Install** banner at the top of the Mum's Games hub, **or** tap Chrome's **⋮ menu → Add to Home screen / Install app**.
3. The **Mum's Games** icon will appear on her home screen. Opening it launches full-screen with no browser address bar, and it keeps working even in **Airplane Mode / without Wi-Fi**.

## Open on Her MacBook

- Open the same link in **Safari** or **Chrome**.
- In Safari: **File → Add to Dock…** pins it right onto her MacBook Dock.
- Helpful MacBook keyboard shortcuts while playing:
  - `⌘Z` / `Ctrl+Z` — Undo
  - `H` — Hint
  - `D` — Deal next row
  - `Esc` — Close open popup

---

## Adding More Games Later

1. Create a new folder under `games/<game-id>/` exporting `mount(container, { onNavigateHome })` (returning `{ unmount }`).
2. Register it with one entry in `shared/js/games-registry.js`.
3. Add the new files to `PRECACHE_ASSETS` in `sw.js` and bump `CACHE_NAME` (e.g. `mums-games-v2`) so her phone automatically downloads the update next time she's online.
