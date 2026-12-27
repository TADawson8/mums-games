export const DEFAULT_EPOCH = '2026-12-27';

export function getLocalDateKey(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function parseDateKeyToUtcMidnight(dateKey) {
  const [y, m, d] = dateKey.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
}

export function getDayIndex(epochStr = DEFAULT_EPOCH, date = new Date()) {
  const epochUtc = parseDateKeyToUtcMidnight(epochStr);
  const currentUtc = parseDateKeyToUtcMidnight(getLocalDateKey(date));
  const diffDays = Math.floor((currentUtc - epochUtc) / 86400000);
  return Math.max(0, diffDays);
}

export function isMumsBirthday(date = new Date()) {
  return date.getMonth() === 2 && date.getDate() === 1;
}

export function createSeededRng(seed = 123456789) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function seededShuffle(items, seed) {
  const rng = createSeededRng(seed);
  const out = items.slice();
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = out[i];
    out[i] = out[j];
    out[j] = tmp;
  }
  return out;
}
