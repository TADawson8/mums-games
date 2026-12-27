let audioCtx = null;
let enabled = true;

function getContext() {
  if (!enabled) return null;
  if (typeof window === 'undefined') return null;
  const Ctor = window.AudioContext || window.webkitAudioContext;
  if (!Ctor) return null;
  if (!audioCtx) {
    try {
      audioCtx = new Ctor();
    } catch {
      return null;
    }
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function playTone(freq, duration, { type = 'sine', gain = 0.04, endFreq = null, delay = 0 } = {}) {
  const ctx = getContext();
  if (!ctx) return;

  const now = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const vol = ctx.createGain();

  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  if (endFreq !== null) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + duration);
  }

  vol.gain.setValueAtTime(0.0001, now);
  vol.gain.linearRampToValueAtTime(gain, now + 0.01);
  vol.gain.exponentialRampToValueAtTime(0.0001, now + duration);

  osc.connect(vol);
  vol.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + duration + 0.02);
}

function playSoftNoise(duration = 0.045, gain = 0.03, filterFreq = 1600, delay = 0) {
  const ctx = getContext();
  if (!ctx) return;

  const now = ctx.currentTime + delay;
  const length = Math.max(1, Math.floor(ctx.sampleRate * duration));
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i += 1) {
    data[i] = (Math.random() * 2 - 1) * (1 - i / length);
  }

  const src = ctx.createBufferSource();
  src.buffer = buffer;

  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.setValueAtTime(filterFreq, now);
  filter.Q.setValueAtTime(1.1, now);

  const vol = ctx.createGain();
  vol.gain.setValueAtTime(gain, now);
  vol.gain.exponentialRampToValueAtTime(0.0001, now + duration);

  src.connect(filter);
  filter.connect(vol);
  vol.connect(ctx.destination);
  src.start(now);
  src.stop(now + duration + 0.01);
}

export function setSoundEnabled(value) {
  enabled = Boolean(value);
}

export function isSoundEnabled() {
  return enabled;
}

export function playPick() {
  playSoftNoise(0.038, 0.022, 1900);
}

export function playDrop() {
  playSoftNoise(0.045, 0.03, 1050);
  playTone(170, 0.06, { type: 'triangle', gain: 0.022, endFreq: 95 });
}

export function playUndo() {
  playSoftNoise(0.035, 0.02, 1400);
  playTone(290, 0.07, { type: 'sine', gain: 0.02, endFreq: 215 });
}

export function playDeal() {
  for (let i = 0; i < 5; i += 1) {
    playSoftNoise(0.038, 0.019, 1300 + i * 160, i * 0.048);
  }
}

export function playBlocked() {
  playTone(190, 0.09, { type: 'triangle', gain: 0.03, endFreq: 145 });
  playTone(150, 0.11, { type: 'triangle', gain: 0.026, endFreq: 120, delay: 0.085 });
}

export function playCompleteRun() {
  const notes = [523.25, 659.25, 783.99, 1046.5];
  notes.forEach((n, idx) => {
    playTone(n, 0.28, { type: 'triangle', gain: 0.045, delay: idx * 0.075 });
  });
}

export function playWin() {
  const notes = [523.25, 659.25, 783.99, 659.25, 1046.5];
  const delays = [0, 0.11, 0.22, 0.34, 0.45];
  const durations = [0.22, 0.22, 0.22, 0.2, 0.55];
  notes.forEach((n, idx) => {
    playTone(n, durations[idx], { type: 'triangle', gain: 0.055, delay: delays[idx] });
  });
}
