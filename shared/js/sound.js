let audioCtx = null;
let masterBus = null;
let noiseCache = new Map();
let enabled = true;

function getAudioGraph() {
  if (!enabled || typeof window === 'undefined') return null;
  const Ctor = window.AudioContext || window.webkitAudioContext;
  if (!Ctor) return null;

  if (!audioCtx) {
    try {
      audioCtx = new Ctor();
      const compressor = audioCtx.createDynamicsCompressor();
      compressor.threshold.setValueAtTime(-16, audioCtx.currentTime);
      compressor.knee.setValueAtTime(18, audioCtx.currentTime);
      compressor.ratio.setValueAtTime(4, audioCtx.currentTime);
      compressor.attack.setValueAtTime(0.004, audioCtx.currentTime);
      compressor.release.setValueAtTime(0.12, audioCtx.currentTime);

      const gain = audioCtx.createGain();
      gain.gain.setValueAtTime(0.88, audioCtx.currentTime);

      compressor.connect(gain);
      gain.connect(audioCtx.destination);
      masterBus = compressor;
      noiseCache.clear();
    } catch {
      return null;
    }
  }

  return { ctx: audioCtx, out: masterBus };
}

function getNoiseBuffer(ctx, durationSeconds) {
  const key = `${ctx.sampleRate}:${Math.round(durationSeconds * 1000)}`;
  const cached = noiseCache.get(key);
  if (cached) return cached;

  const length = Math.max(1, Math.floor(ctx.sampleRate * durationSeconds));
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);

  // Subtle shaped white noise with slight cardstock crunch
  for (let i = 0; i < length; i += 1) {
    const t = i / length;
    const raw = Math.random() * 2 - 1;
    data[i] = raw * Math.pow(1 - t, 1.35);
  }

  noiseCache.set(key, buffer);
  return buffer;
}

function runWithAudio(fn) {
  const graph = getAudioGraph();
  if (!graph) return;
  const { ctx, out } = graph;

  if (ctx.state === 'suspended') {
    ctx.resume().then(() => {
      if (!enabled) return;
      try {
        fn(ctx, out, ctx.currentTime);
      } catch {
        // Ignore playback errors
      }
    }).catch(() => {});
    return;
  }

  try {
    fn(ctx, out, ctx.currentTime);
  } catch {
    // Ignore playback errors
  }
}

export function unlockAudio() {
  const graph = getAudioGraph();
  if (!graph) return;
  const { ctx } = graph;

  if (ctx.state === 'suspended') {
    ctx.resume().catch(() => {});
  }

  // Tiny 1-sample silent buffer ensures iOS/Safari/Chrome unlock immediately
  try {
    const silent = ctx.createBuffer(1, 1, ctx.sampleRate);
    const src = ctx.createBufferSource();
    src.buffer = silent;
    src.connect(ctx.destination);
    src.start(0);
  } catch {
    // Ignore unlock errors
  }
}

function scheduleTone(ctx, out, baseTime, freq, duration, {
  type = 'sine',
  gain = 0.08,
  endFreq = null,
  delay = 0,
  attack = 0.006,
} = {}) {
  const now = baseTime + delay;
  const osc = ctx.createOscillator();
  const vol = ctx.createGain();

  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  if (endFreq !== null) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + duration);
  }

  vol.gain.setValueAtTime(0.0001, now);
  vol.gain.linearRampToValueAtTime(gain, now + attack);
  vol.gain.exponentialRampToValueAtTime(0.0001, now + duration);

  osc.connect(vol);
  vol.connect(out);
  osc.start(now);
  osc.stop(now + duration + 0.025);
}

function scheduleNoiseBurst(ctx, out, baseTime, {
  duration = 0.04,
  gain = 0.14,
  filterFreq = 2000,
  endFilterFreq = null,
  q = 1.2,
  delay = 0,
  attack = 0.002,
} = {}) {
  const now = baseTime + delay;
  const src = ctx.createBufferSource();
  src.buffer = getNoiseBuffer(ctx, duration);

  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.setValueAtTime(filterFreq, now);
  if (endFilterFreq !== null) {
    filter.frequency.exponentialRampToValueAtTime(Math.max(120, endFilterFreq), now + duration);
  }
  filter.Q.setValueAtTime(q, now);

  const vol = ctx.createGain();
  vol.gain.setValueAtTime(0.0001, now);
  vol.gain.linearRampToValueAtTime(gain, now + attack);
  vol.gain.exponentialRampToValueAtTime(0.0001, now + duration);

  src.connect(filter);
  filter.connect(vol);
  vol.connect(out);
  src.start(now);
  src.stop(now + duration + 0.015);
}

/**
 * 3-layer tactile playing card snap:
 *   1. Crisp paper flick (high bandpass burst)
 *   2. Airy card-slide swoosh (mid bandpass sweep)
 *   3. Warm felt table tap (short low triangle thump)
 */
function scheduleCardSnap(ctx, out, baseTime, delay = 0, {
  pitchScale = 1,
  volumeScale = 1,
} = {}) {
  // 1. Crisp paper edge flick
  scheduleNoiseBurst(ctx, out, baseTime, {
    duration: 0.034,
    gain: 0.24 * volumeScale,
    filterFreq: Math.min(4200, 2900 * pitchScale),
    endFilterFreq: Math.max(1200, 1950 * pitchScale),
    q: 1.35,
    delay,
    attack: 0.002,
  });

  // 2. Airy slide across cardstock/felt
  scheduleNoiseBurst(ctx, out, baseTime, {
    duration: 0.048,
    gain: 0.14 * volumeScale,
    filterFreq: Math.min(1800, 1220 * pitchScale),
    endFilterFreq: Math.max(520, 760 * pitchScale),
    q: 1.0,
    delay: delay + 0.003,
    attack: 0.004,
  });

  // 3. Soft warm table tap
  scheduleTone(ctx, out, baseTime, 210 * pitchScale, 0.036, {
    type: 'triangle',
    gain: 0.14 * volumeScale,
    endFreq: 72 * Math.max(0.85, Math.min(1.2, pitchScale)),
    delay: delay + 0.002,
    attack: 0.002,
  });
}

function scheduleCardDealCascade(ctx, out, baseTime, startDelay = 0, count = 10) {
  for (let i = 0; i < count; i += 1) {
    const jitter = (Math.random() - 0.5) * 0.006; // subtle ±3ms human feel
    const delay = Math.max(0, startDelay + i * 0.038 + jitter);
    const pitchScale = 0.94 + i * 0.018 + (Math.random() - 0.5) * 0.04;
    const volumeScale = 0.88 + (i / Math.max(1, count - 1)) * 0.16;
    scheduleCardSnap(ctx, out, baseTime, delay, { pitchScale, volumeScale });
  }
}

export function setSoundEnabled(value) {
  enabled = Boolean(value);
}

export function isSoundEnabled() {
  return enabled;
}

export function playPick() {
  runWithAudio((ctx, out, now) => {
    scheduleNoiseBurst(ctx, out, now, {
      duration: 0.036,
      gain: 0.12,
      filterFreq: 2400,
      endFilterFreq: 1650,
      q: 1.25,
      attack: 0.002,
    });
    scheduleTone(ctx, out, now, 260, 0.028, {
      type: 'sine',
      gain: 0.045,
      endFreq: 320,
      attack: 0.002,
    });
  });
}

export function playDrop() {
  runWithAudio((ctx, out, now) => {
    const pitchScale = 0.96 + Math.random() * 0.08;
    scheduleCardSnap(ctx, out, now, 0, { pitchScale, volumeScale: 0.95 });
  });
}

export function playUndo() {
  runWithAudio((ctx, out, now) => {
    scheduleNoiseBurst(ctx, out, now, {
      duration: 0.034,
      gain: 0.11,
      filterFreq: 1800,
      endFilterFreq: 1150,
      q: 1.2,
    });
    scheduleTone(ctx, out, now, 310, 0.068, {
      type: 'sine',
      gain: 0.065,
      endFreq: 215,
    });
  });
}

export function playDeal() {
  runWithAudio((ctx, out, now) => {
    scheduleCardDealCascade(ctx, out, now, 0, 10);
  });
}

export function playNewGameDeal() {
  runWithAudio((ctx, out, now) => {
    // Brisk 6-flutter shuffle riffle (0..130ms)
    for (let i = 0; i < 6; i += 1) {
      const delay = i * 0.024 + (Math.random() - 0.5) * 0.004;
      scheduleNoiseBurst(ctx, out, now, {
        duration: 0.026,
        gain: 0.16,
        filterFreq: 2100 + i * 190,
        endFilterFreq: 1450 + i * 140,
        q: 1.5,
        delay: Math.max(0, delay),
        attack: 0.0015,
      });
    }
    // Flowing seamlessly into the 10-card deal cascade
    scheduleCardDealCascade(ctx, out, now, 0.165, 10);
  });
}

export function playBlocked() {
  runWithAudio((ctx, out, now) => {
    scheduleTone(ctx, out, now, 195, 0.085, {
      type: 'triangle',
      gain: 0.095,
      endFreq: 145,
    });
    scheduleTone(ctx, out, now, 152, 0.11, {
      type: 'triangle',
      gain: 0.085,
      endFreq: 118,
      delay: 0.085,
    });
  });
}

export function playCompleteRun() {
  runWithAudio((ctx, out, now) => {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => {
      scheduleTone(ctx, out, now, n, 0.3, {
        type: 'triangle',
        gain: 0.12,
        delay: idx * 0.075,
        attack: 0.008,
      });
    });
  });
}

export function playWin() {
  runWithAudio((ctx, out, now) => {
    const notes = [523.25, 659.25, 783.99, 659.25, 1046.5];
    const delays = [0, 0.11, 0.22, 0.34, 0.45];
    const durations = [0.22, 0.22, 0.22, 0.2, 0.58];
    notes.forEach((n, idx) => {
      scheduleTone(ctx, out, now, n, durations[idx], {
        type: 'triangle',
        gain: 0.14,
        delay: delays[idx],
        attack: 0.008,
      });
    });
  });
}
