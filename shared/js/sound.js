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
      compressor.threshold.setValueAtTime(-10, audioCtx.currentTime);
      compressor.knee.setValueAtTime(16, audioCtx.currentTime);
      compressor.ratio.setValueAtTime(3.5, audioCtx.currentTime);
      compressor.attack.setValueAtTime(0.003, audioCtx.currentTime);
      compressor.release.setValueAtTime(0.11, audioCtx.currentTime);

      const gain = audioCtx.createGain();
      gain.gain.setValueAtTime(1.0, audioCtx.currentTime);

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

  for (let i = 0; i < length; i += 1) {
    const t = i / length;
    const raw = Math.random() * 2 - 1;
    data[i] = raw * Math.pow(1 - t, 1.3);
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
  attack = 0.005,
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
  gain = 0.16,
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
 * Tactile playing card snap tuned for phone speakers & laptop speakers:
 *   1. Crisp high-mid edge snap transient (cuts through small phone speakers)
 *   2. Paper flick noise burst
 *   3. Airy card-slide swoosh
 *   4. Warm felt table tap
 */
function scheduleCardSnap(ctx, out, baseTime, delay = 0, {
  pitchScale = 1,
  volumeScale = 1,
} = {}) {
  // 1. Crisp edge snap transient
  scheduleNoiseBurst(ctx, out, baseTime, {
    duration: 0.018,
    gain: 0.34 * volumeScale,
    filterFreq: Math.min(4800, 3600 * pitchScale),
    endFilterFreq: Math.max(1800, 2600 * pitchScale),
    q: 1.5,
    delay,
    attack: 0.001,
  });

  // 2. Crisp paper edge flick
  scheduleNoiseBurst(ctx, out, baseTime, {
    duration: 0.036,
    gain: 0.44 * volumeScale,
    filterFreq: Math.min(4400, 2900 * pitchScale),
    endFilterFreq: Math.max(1200, 1950 * pitchScale),
    q: 1.35,
    delay,
    attack: 0.002,
  });

  // 3. Airy slide across cardstock/felt
  scheduleNoiseBurst(ctx, out, baseTime, {
    duration: 0.052,
    gain: 0.26 * volumeScale,
    filterFreq: Math.min(1850, 1220 * pitchScale),
    endFilterFreq: Math.max(520, 760 * pitchScale),
    q: 1.0,
    delay: delay + 0.003,
    attack: 0.004,
  });

  // 4. Warm felt table tap
  scheduleTone(ctx, out, baseTime, 215 * pitchScale, 0.04, {
    type: 'triangle',
    gain: 0.28 * volumeScale,
    endFreq: 72 * Math.max(0.85, Math.min(1.2, pitchScale)),
    delay: delay + 0.002,
    attack: 0.002,
  });
}

function scheduleCardDealCascade(ctx, out, baseTime, startDelay = 0, count = 10, baseVol = 1.05) {
  for (let i = 0; i < count; i += 1) {
    const jitter = (Math.random() - 0.5) * 0.006;
    const delay = Math.max(0, startDelay + i * 0.038 + jitter);
    const pitchScale = 0.94 + i * 0.018 + (Math.random() - 0.5) * 0.04;
    const volumeScale = baseVol + (i / Math.max(1, count - 1)) * 0.15;
    scheduleCardSnap(ctx, out, baseTime, delay, { pitchScale, volumeScale });
  }
}

export function setSoundEnabled(value) {
  enabled = Boolean(value);
}

export function isSoundEnabled() {
  return enabled;
}

/* ---------- Spider Solitaire Sounds ---------- */
export function playPick() {
  runWithAudio((ctx, out, now) => {
    scheduleNoiseBurst(ctx, out, now, {
      duration: 0.036,
      gain: 0.16,
      filterFreq: 2450,
      endFilterFreq: 1650,
      q: 1.25,
      attack: 0.002,
    });
    scheduleTone(ctx, out, now, 265, 0.028, {
      type: 'sine',
      gain: 0.06,
      endFreq: 330,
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
      gain: 0.14,
      filterFreq: 1850,
      endFilterFreq: 1150,
      q: 1.2,
    });
    scheduleTone(ctx, out, now, 310, 0.068, {
      type: 'sine',
      gain: 0.075,
      endFreq: 215,
    });
  });
}

export function playDeal() {
  runWithAudio((ctx, out, now) => {
    scheduleCardDealCascade(ctx, out, now, 0, 10, 1.05);
  });
}

export function playNewGameDeal() {
  runWithAudio((ctx, out, now) => {
    // Punchy 6-flutter shuffle riffle (0..135ms)
    for (let i = 0; i < 6; i += 1) {
      const delay = i * 0.024 + (Math.random() - 0.5) * 0.004;
      scheduleNoiseBurst(ctx, out, now, {
        duration: 0.028,
        gain: 0.36,
        filterFreq: 2200 + i * 230,
        endFilterFreq: 1500 + i * 160,
        q: 1.45,
        delay: Math.max(0, delay),
        attack: 0.0012,
      });
    }
    // Flowing straight into the louder 10-card deal cascade
    scheduleCardDealCascade(ctx, out, now, 0.165, 10, 1.0);
  });
}

export function playBlocked() {
  runWithAudio((ctx, out, now) => {
    scheduleTone(ctx, out, now, 195, 0.085, {
      type: 'triangle',
      gain: 0.11,
      endFreq: 145,
    });
    scheduleTone(ctx, out, now, 152, 0.11, {
      type: 'triangle',
      gain: 0.095,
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
        gain: 0.14,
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
        gain: 0.16,
        delay: delays[idx],
        attack: 0.008,
      });
    });
  });
}

/* ---------- Wordle & Connections Sounds ---------- */
export function playKeyTap() {
  runWithAudio((ctx, out, now) => {
    scheduleNoiseBurst(ctx, out, now, {
      duration: 0.014,
      gain: 0.1,
      filterFreq: 2100,
      q: 1.4,
      attack: 0.001,
    });
    scheduleTone(ctx, out, now, 420, 0.02, {
      type: 'sine',
      gain: 0.035,
      endFreq: 310,
      attack: 0.001,
    });
  });
}

export function playTileFlip(status = 'absent') {
  runWithAudio((ctx, out, now) => {
    scheduleNoiseBurst(ctx, out, now, {
      duration: 0.024,
      gain: 0.12,
      filterFreq: status === 'correct' ? 2800 : status === 'present' ? 2200 : 1400,
      q: 1.3,
      attack: 0.002,
    });
    const freq = status === 'correct' ? 523.25 : status === 'present' ? 392 : 240;
    scheduleTone(ctx, out, now, freq, 0.11, {
      type: status === 'absent' ? 'sine' : 'triangle',
      gain: status === 'absent' ? 0.045 : 0.08,
      delay: 0.01,
      attack: 0.005,
    });
  });
}

export function playErrorShake() {
  runWithAudio((ctx, out, now) => {
    scheduleTone(ctx, out, now, 175, 0.08, {
      type: 'triangle',
      gain: 0.11,
      endFreq: 135,
    });
    scheduleTone(ctx, out, now, 145, 0.1, {
      type: 'triangle',
      gain: 0.1,
      endFreq: 112,
      delay: 0.09,
    });
  });
}

export function playTileSelect(selected = true) {
  runWithAudio((ctx, out, now) => {
    scheduleTone(ctx, out, now, selected ? 440 : 350, 0.055, {
      type: 'triangle',
      gain: 0.075,
      endFreq: selected ? 520 : 285,
      attack: 0.003,
    });
  });
}

export function playGroupSolved(tier = 0) {
  const roots = [440, 493.88, 523.25, 587.33];
  const root = roots[Math.max(0, Math.min(3, tier))];
  const notes = [root, root * 1.25, root * 1.5];
  runWithAudio((ctx, out, now) => {
    notes.forEach((n, idx) => {
      scheduleTone(ctx, out, now, n, 0.24, {
        type: 'triangle',
        gain: 0.12,
        delay: idx * 0.065,
        attack: 0.006,
      });
    });
  });
}

export function playPuzzleWin() {
  runWithAudio((ctx, out, now) => {
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
    const delays = [0, 0.08, 0.16, 0.25, 0.36];
    notes.forEach((n, idx) => {
      scheduleTone(ctx, out, now, n, idx === notes.length - 1 ? 0.45 : 0.22, {
        type: 'triangle',
        gain: 0.13,
        delay: delays[idx],
        attack: 0.006,
      });
    });
  });
}
