import { GAMES } from './games-registry.js';
import { isMumsBirthday } from './daily.js';
import { initPWA, isInstallAvailable, isUpdateReady, onInstallAvailable, promptInstall } from './pwa.js';
import { unlockAudio } from './sound.js';

const SPADE_SVG = `
  <svg viewBox="0 0 64 64" fill="currentColor" aria-hidden="true">
    <path d="M32 6 C32 6 8 27 8 40 C8 48.5 14.5 54 22 54 C26.8 54 30.2 51.3 32 48 C33.8 51.3 37.2 54 42 54 C49.5 54 56 48.5 56 40 C56 27 32 6 32 6 Z"/>
    <path d="M29 45 C29 51 26 57 20 60 L44 60 C38 57 35 51 35 45 Z"/>
  </svg>
`;

const root = document.getElementById('app');
let activeGame = null;
let uninstallListener = null;
let installDismissed = false;

function unmountActive() {
  if (uninstallListener) {
    uninstallListener();
    uninstallListener = null;
  }
  if (activeGame && typeof activeGame.unmount === 'function') {
    activeGame.unmount();
  }
  activeGame = null;
}

function renderGameArt(art) {
  if (art === 'wordle') {
    return `
      <div class="hub-art-wordle" aria-hidden="true">
        <div class="mini-w-row">
          <span class="mini-w-tile is-correct">S</span>
          <span class="mini-w-tile is-present">C</span>
          <span class="mini-w-tile is-absent">O</span>
          <span class="mini-w-tile is-correct">N</span>
          <span class="mini-w-tile is-correct">E</span>
        </div>
        <div class="mini-w-row">
          <span class="mini-w-tile is-empty"></span>
          <span class="mini-w-tile is-empty"></span>
          <span class="mini-w-tile is-empty"></span>
          <span class="mini-w-tile is-empty"></span>
          <span class="mini-w-tile is-empty"></span>
        </div>
      </div>
    `;
  }

  if (art === 'connections') {
    return `
      <div class="hub-art-connections" aria-hidden="true">
        <div class="mini-c-row is-yellow"><span></span><span></span><span></span><span></span></div>
        <div class="mini-c-row is-green"><span></span><span></span><span></span><span></span></div>
        <div class="mini-c-row is-blue"><span></span><span></span><span></span><span></span></div>
        <div class="mini-c-row is-purple"><span></span><span></span><span></span><span></span></div>
      </div>
    `;
  }

  if (art === 'mystery') {
    return `
      <div class="hub-art-mystery" aria-hidden="true">
        <div class="mini-m-grid">
          <span class="mini-m-cell is-yes">✓</span>
          <span class="mini-m-cell is-no">✕</span>
          <span class="mini-m-cell is-no">✕</span>
          <span class="mini-m-cell is-no">✕</span>
          <span class="mini-m-cell is-yes">✓</span>
          <span class="mini-m-cell is-no">✕</span>
          <span class="mini-m-cell is-no">✕</span>
          <span class="mini-m-cell is-no">✕</span>
          <span class="mini-m-cell is-yes">✓</span>
        </div>
        <span class="mini-m-glass">🔍</span>
      </div>
    `;
  }

  if (art === 'missing-vowels') {
    return `
      <div class="hub-art-mv" aria-hidden="true">
        <div class="mini-mv-pill">GARDEN</div>
        <div class="mini-mv-clue">FX GLV</div>
      </div>
    `;
  }

  if (art === 'picture-cross') {
    return `
      <div class="hub-art-pc" aria-hidden="true">
        <div class="mini-pc-grid">
          <span></span><span class="f"></span><span></span><span class="f"></span><span></span>
          <span class="f"></span><span class="f"></span><span class="f"></span><span class="f"></span><span class="f"></span>
          <span class="f"></span><span class="f"></span><span class="f"></span><span class="f"></span><span class="f"></span>
          <span></span><span class="f"></span><span class="f"></span><span class="f"></span><span></span>
          <span></span><span></span><span class="f"></span><span></span><span></span>
        </div>
      </div>
    `;
  }

  if (art === 'crossword') {
    return `
      <div class="hub-art-cw" aria-hidden="true">
        <div class="mini-cw-grid">
          <span>T</span><span>E</span><span>A</span>
          <span>O</span><span class="b"></span><span>L</span>
          <span>P</span><span>I</span><span>E</span>
        </div>
      </div>
    `;
  }

  return `
    <div class="game-card-fan" aria-hidden="true">
      <div class="mini-fan-card"><span>Q</span>${SPADE_SVG}</div>
      <div class="mini-fan-card"><span>K</span>${SPADE_SVG}</div>
      <div class="mini-fan-card"><span>A</span>${SPADE_SVG}</div>
    </div>
  `;
}

function renderHub() {
  if (isUpdateReady()) {
    window.location.reload();
    return;
  }
  unmountActive();
  document.title = "Mum's Games";

  const cardsHtml = GAMES.map((game) => {
    const status = game.getStatus ? game.getStatus() : { badgeText: '', badgeTone: 'gold', ctaText: 'Play' };
    const badgeClass = status.badgeTone === 'done' ? 'game-card-badge badge-done' : 'game-card-badge';

    return `
      <article class="game-card">
        <div class="game-card-art hub-art-${game.art || 'spider'}">
          ${status.badgeText ? `<span class="${badgeClass}">${status.badgeText}</span>` : ''}
          ${renderGameArt(game.art)}
        </div>
        <div class="game-card-body">
          <h2 class="game-card-title">${game.title}</h2>
          <p class="game-card-desc">${game.description}</p>
          <div class="game-card-cta">
            <button type="button" class="btn btn-primary" data-launch="${game.route}">
              ${status.ctaText || 'Play'}
            </button>
          </div>
        </div>
      </article>
    `;
  }).join('');

  const showBirthday = isMumsBirthday() || window.location.hash.includes('birthday=1');
  const birthdayBannerHtml = showBirthday
    ? `
      <div class="hub-birthday-banner" role="status">
        <span class="hub-birthday-title">Happy Birthday, Mum! 🎂</span>
        <span class="hub-birthday-desc">Wishing you a wonderful 1st March — there's a special surprise waiting in Wordle &amp; Connections today!</span>
      </div>
    `
    : '';

  root.innerHTML = `
    <main class="hub-shell">
      <div class="hub-watermark" aria-hidden="true">${SPADE_SVG}</div>
      <div class="hub-inner">
        <header class="hub-header">
          <div class="hub-emblem">${SPADE_SVG}</div>
          <h1 class="hub-title">Mum's Games</h1>
          <p class="hub-subtitle">Peaceful, ad-free games ready to play offline</p>
        </header>

        ${birthdayBannerHtml}

        <div id="hub-install-slot"></div>

        <section class="hub-grid" aria-label="Games">
          ${cardsHtml}
        </section>

        <footer class="hub-footer">
          No ads • Works offline • Progress saves automatically • More games can be added anytime
        </footer>
      </div>
    </main>
  `;

  root.querySelectorAll('[data-launch]').forEach((btn) => {
    btn.addEventListener('click', () => {
      unlockAudio();
      window.location.hash = btn.getAttribute('data-launch');
    });
  });

  const installSlot = root.querySelector('#hub-install-slot');
  const updateInstallBanner = (available) => {
    if (!installSlot) return;
    if (!available || installDismissed || !isInstallAvailable()) {
      installSlot.innerHTML = '';
      return;
    }
    installSlot.innerHTML = `
      <div class="hub-install-banner">
        <div class="hub-install-text">
          <span class="hub-install-title">Add Mum's Games to your Home Screen</span>
          <span class="hub-install-desc">Opens full-screen like an app and works offline.</span>
        </div>
        <div class="hub-install-actions">
          <button type="button" class="btn btn-ghost" data-install-dismiss>Not now</button>
          <button type="button" class="btn btn-primary" data-install-accept>Install</button>
        </div>
      </div>
    `;
    installSlot.querySelector('[data-install-dismiss]')?.addEventListener('click', () => {
      installDismissed = true;
      installSlot.innerHTML = '';
    });
    installSlot.querySelector('[data-install-accept]')?.addEventListener('click', () => {
      promptInstall();
    });
  };

  uninstallListener = onInstallAvailable(updateInstallBanner);
}

async function handleRoute() {
  const fullHash = window.location.hash || '#/';
  const baseRoute = fullHash.split('?')[0];
  const game = GAMES.find((g) => g.route === baseRoute);

  if (!game) {
    renderHub();
    return;
  }

  unmountActive();
  document.title = `${game.title} — Mum's Games`;

  try {
    const mod = await game.load();
    if ((window.location.hash || '#/' ).split('?')[0] !== game.route) return;
    activeGame = mod.mount(root, {
      onNavigateHome: () => {
        window.location.hash = '#/';
      },
    });
  } catch (err) {
    console.error('Failed to load game:', err);
    renderHub();
  }
}

initPWA();
const handleFirstUnlock = () => unlockAudio();
window.addEventListener('pointerdown', handleFirstUnlock, { once: true, passive: true });
window.addEventListener('keydown', handleFirstUnlock, { once: true, passive: true });
window.addEventListener('hashchange', handleRoute);
handleRoute();
