# Mum's Games

An ad-free, offline-friendly Progressive Web App (PWA) game hub built for Android phones and MacBook browsers, featuring **7 cosy games**:

- **Spider Solitaire** — Relaxing 1-Suit all-Spades classic with click-and-drag, crisp shuffle/deal sounds, unlimited Undo, gentle Hints, landscape side rail, and optional Large Card Numbers & Suits.
- **Wordle (UK Edition)** — Daily 5-letter UK-friendly word plus unlimited Practice mode, accepting both UK and US spellings as guesses, High-Contrast & Large Text options, Hard Mode, stats, and emoji sharing.
- **Connections (UK & *Only Connect*-Style)** — 65 curated offline walls tailored to gardening, baking, knitting, geology, archaeology, history, wildlife, *The Archers*, *Bake Off*, British detectives, Isle of Wight charm, and wordplay (plus a hidden 1st March birthday surprise!).
- **Village Mystery** — Endless cosy British village logic-grid mysteries (*Murdle*-style, zero gore!) with guaranteed single-solution deduction, **Gentle 3×3** & **Sleuth 4×4**, auto-cross grid, and a 1-minute Guided Tutorial.
- **Missing Vowels** — *Only Connect* Round 4 with 40 UK & nature categories (160 clues), shifted spacing, progressive Hints, optional timer, and category packs.
- **Picture Cross (Nonograms)** — 24 hidden British & nature pixel pictures (`10` Gentle `5×5` + `14` Classic `8×8`) that feel like reading a Fair Isle knitting chart, with drag-to-paint, auto-cross lines, Heart Tutorial, and thumbnail Gallery.
- **Mini Crossword** — 24 verified `5×5` British quick-clue crosswords with big clear squares, Check/Reveal helpers, and full keyboard support.

- **Zero ads, zero tracking, zero pop-ups**
- **Instant updates online & full offline play** (network-first Service Worker with offline cache fallback)
- **Automatic saving** across every game

---

## Live Site & Repository

- Live app: **https://tadawson8.github.io/mums-games/**
- Repository: **https://github.com/TADawson8/mums-games**

## Preview & Tests Locally

```bash
python -m http.server 8000
```

- App: `http://localhost:8000`
- Automated unit tests (all 7 suites): `http://localhost:8000/tests/test-runner.html`
