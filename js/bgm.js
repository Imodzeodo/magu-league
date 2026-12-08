(function () {
  'use strict';

  const AudioCtx = window.AudioContext || window.webkitAudioContext;

  let ctx = null;
  let masterGain = null;
  let duckGain = null;
  let warmthFilter = null;
  let compressor = null;
  let reverbPre = null;
  let convolver = null;
  let reverbWet = null;
  let whiteNoise = null;
  let pinkNoise = null;
  let waves = null;

  let volume = 0.7;
  let duckLevel = 1.0;
  let duckTimer = null;

  let currentName = null;
  let pendingPlay = null;
  let activeTrack = null;
  const fadingTracks = new Set();
  let trackSeq = 0;

  let pausedByVisibility = false;
  let unlocked = false;

  // Diagnostics for node-leak verification
  const stats = {
    persistentNodes: 0,
    activeTrackNodes: 0,
    activeVoices: 0,
    totalNodesCreated: 0,
    totalNodesDisposed: 0
  };

  function clamp(v, min, max) {
    return Math.min(max, Math.max(min, v));
  }

  function midiToFreq(midi) {
    return 440 * Math.pow(2, (midi - 69) / 12);
  }

  // ---------- Master Chain & Shared Buffers / PeriodicWaves ----------

  function createNoiseBuffer(audioCtx, pink) {
    const length = audioCtx.sampleRate;
    const buffer = audioCtx.createBuffer(1, length, audioCtx.sampleRate);
    const data = buffer.getChannelData(0);
    if (!pink) {
      for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
      return buffer;
    }
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.96900 * b2 + white * 0.1538520;
      b3 = 0.86650 * b3 + white * 0.3104856;
      b4 = 0.55000 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.0168980;
      data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.11;
      b6 = white * 0.115926;
    }
    return buffer;
  }

  function createStadiumImpulse(audioCtx, seconds = 1.45, decay = 2.9) {
    const rate = audioCtx.sampleRate;
    const length = Math.floor(rate * seconds);
    const buffer = audioCtx.createBuffer(2, length, rate);
    const earlyMs = [14, 27, 43, 61];
    for (let ch = 0; ch < 2; ch++) {
      const out = buffer.getChannelData(ch);
      let lp = 0;
      for (let i = 0; i < length; i++) {
        const t = i / length;
        const env = Math.pow(1 - t, decay);
        const raw = (Math.random() * 2 - 1) * env;
        // Gentle high-frequency damping so tail feels warm, not harsh
        const coeff = 0.34 - 0.18 * t;
        lp += coeff * (raw - lp);
        out[i] = lp * 0.85;
      }
      for (let e = 0; e < earlyMs.length; e++) {
        const idx = Math.floor((earlyMs[e] + ch * 3) * rate / 1000);
        if (idx < length) {
          out[idx] += (e % 2 === 0 ? 1 : -1) * (0.28 / (e + 1));
        }
      }
    }
    return buffer;
  }

  function buildPeriodicWaves(audioCtx) {
    function makeWave(harmonics) {
      const real = new Float32Array(harmonics.length + 1);
      const imag = new Float32Array(harmonics.length + 1);
      for (let i = 0; i < harmonics.length; i++) {
        imag[i + 1] = harmonics[i];
      }
      return audioCtx.createPeriodicWave(real, imag, { disableNormalization: false });
    }
    return {
      // Warm stadium brass section
      brass: makeWave([1.0, 0.72, 0.56, 0.38, 0.26, 0.18, 0.12, 0.08, 0.05, 0.03]),
      // Classic ballpark Hammond-style drawbar organ
      organ: makeWave([1.0, 0.85, 0.72, 0.45, 0.05, 0.26, 0.03, 0.18, 0.02, 0.08]),
      // Silky electric piano / Rhodes
      ep: makeWave([1.0, 0.36, 0.16, 0.05, 0.08, 0.02, 0.03]),
      // Lush ensemble strings
      strings: makeWave([1.0, 0.62, 0.46, 0.34, 0.25, 0.19, 0.14, 0.10, 0.07, 0.05, 0.03]),
      // Punchy warm electric/synth bass
      bass: makeWave([1.0, 0.68, 0.34, 0.18, 0.09, 0.04]),
      // Sparkling bell / marimba pluck
      bell: makeWave([1.0, 0.14, 0.42, 0.06, 0.18, 0.03, 0.10])
    };
  }

  function ensureContext() {
    if (!AudioCtx) return null;
    if (ctx) return ctx;

    ctx = new AudioCtx();
    duckGain = ctx.createGain();
    duckGain.gain.value = duckLevel;

    warmthFilter = ctx.createBiquadFilter();
    warmthFilter.type = 'lowshelf';
    warmthFilter.frequency.value = 180;
    warmthFilter.gain.value = 2.2;

    compressor = ctx.createDynamicsCompressor();
    compressor.threshold.value = -14;
    compressor.knee.value = 18;
    compressor.ratio.value = 3.5;
    compressor.attack.value = 0.008;
    compressor.release.value = 0.18;

    masterGain = ctx.createGain();
    masterGain.gain.value = volume;

    reverbPre = ctx.createBiquadFilter();
    reverbPre.type = 'highpass';
    reverbPre.frequency.value = 220;

    convolver = ctx.createConvolver();
    convolver.buffer = createStadiumImpulse(ctx);

    reverbWet = ctx.createGain();
    reverbWet.gain.value = 0.42;

    duckGain.connect(warmthFilter);
    warmthFilter.connect(compressor);
    compressor.connect(masterGain);
    masterGain.connect(ctx.destination);

    reverbPre.connect(convolver);
    convolver.connect(reverbWet);
    reverbWet.connect(duckGain);

    whiteNoise = createNoiseBuffer(ctx, false);
    pinkNoise = createNoiseBuffer(ctx, true);
    waves = buildPeriodicWaves(ctx);

    stats.persistentNodes = 7;
    return ctx;
  }

  // ---------- Voice Tracking & Automatic Cleanup ----------

  function registerVoice(track, sources, nodes, endTime) {
    if (track.disposed) {
      for (let i = 0; i < nodes.length; i++) {
        try { nodes[i].disconnect(); } catch (_) {}
      }
      return;
    }
    const voice = { sources, nodes, cleaned: false };
    track.voices.add(voice);
    stats.activeVoices++;
    stats.activeTrackNodes += nodes.length;
    stats.totalNodesCreated += nodes.length;

    const cleanup = () => {
      if (voice.cleaned) return;
      voice.cleaned = true;
      track.voices.delete(voice);
      stats.activeVoices = Math.max(0, stats.activeVoices - 1);
      stats.activeTrackNodes = Math.max(0, stats.activeTrackNodes - nodes.length);
      stats.totalNodesDisposed += nodes.length;
      for (let i = 0; i < sources.length; i++) {
        sources[i].onended = null;
      }
      for (let i = 0; i < nodes.length; i++) {
        try { nodes[i].disconnect(); } catch (_) {}
      }
    };

    voice.cleanup = cleanup;
    const primary = sources[0];
    if (primary) primary.onended = cleanup;

    for (let i = 0; i < sources.length; i++) {
      try { sources[i].stop(endTime); } catch (_) {}
    }
  }

  function disposeTrack(track) {
    if (!track || track.disposed) return;
    track.disposed = true;
    if (track.timer) {
      clearInterval(track.timer);
      track.timer = null;
    }
    if (track.fadeTimer) {
      clearTimeout(track.fadeTimer);
      track.fadeTimer = null;
    }
    if (track.endTimer) {
      clearTimeout(track.endTimer);
      track.endTimer = null;
    }

    const voices = Array.from(track.voices);
    for (let i = 0; i < voices.length; i++) {
      const v = voices[i];
      for (let j = 0; j < v.sources.length; j++) {
        v.sources[j].onended = null;
        try { v.sources[j].stop(); } catch (_) {}
      }
      v.cleanup();
    }
    track.voices.clear();

    try { track.bus.disconnect(); } catch (_) {}
    try { track.send.disconnect(); } catch (_) {}
    stats.activeTrackNodes = Math.max(0, stats.activeTrackNodes - 2);
    stats.totalNodesDisposed += 2;

    fadingTracks.delete(track);
    if (activeTrack === track) activeTrack = null;
  }

  // ---------- Instrument Synthesizers (Rich, Warm, Mobile-Light) ----------

  function playBrass(track, time, midi, dur, vel = 0.22, { detune = 7, bright = 2800, attack = 0.025, double = true } = {}) {
    const freq = midiToFreq(midi);
    const osc1 = ctx.createOscillator();
    osc1.setPeriodicWave(waves.brass);
    osc1.frequency.setValueAtTime(freq, time);
    osc1.detune.setValueAtTime(-detune, time);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.Q.value = 1.1;
    filter.frequency.setValueAtTime(Math.max(420, freq * 1.4), time);
    filter.frequency.exponentialRampToValueAtTime(Math.min(bright, freq * 7), time + Math.min(0.08, dur * 0.35));
    filter.frequency.exponentialRampToValueAtTime(Math.max(550, bright * 0.58), time + dur);

    const env = ctx.createGain();
    const peak = vel;
    const rel = Math.min(0.14, dur * 0.35 + 0.04);
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(peak, time + attack);
    env.gain.setTargetAtTime(peak * 0.78, time + attack, 0.08);
    env.gain.setValueAtTime(Math.max(0.0001, peak * 0.72), time + Math.max(attack + 0.01, dur - rel));
    env.gain.exponentialRampToValueAtTime(0.0001, time + dur + 0.04);

    osc1.connect(filter);
    filter.connect(env);
    env.connect(track.bus);

    const sources = [osc1];
    const nodes = [osc1, filter, env];

    if (double) {
      const osc2 = ctx.createOscillator();
      osc2.setPeriodicWave(waves.brass);
      osc2.frequency.setValueAtTime(freq, time);
      osc2.detune.setValueAtTime(detune, time);
      osc2.connect(filter);
      osc2.start(time);
      sources.push(osc2);
      nodes.push(osc2);
    }

    osc1.start(time);
    registerVoice(track, sources, nodes, time + dur + 0.06);
  }

  function playPad(track, time, notes, dur, vel = 0.09, { wave = 'strings', cutoff = 1650, attack = 0.16 } = {}) {
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.Q.value = 0.6;
    filter.frequency.setValueAtTime(cutoff * 0.65, time);
    filter.frequency.linearRampToValueAtTime(cutoff, time + Math.min(attack * 2, dur * 0.45));
    filter.frequency.linearRampToValueAtTime(cutoff * 0.72, time + dur);

    const env = ctx.createGain();
    const rel = Math.min(0.28, dur * 0.3);
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(vel, time + Math.min(attack, dur * 0.4));
    env.gain.setValueAtTime(vel * 0.88, time + Math.max(0.02, dur - rel));
    env.gain.exponentialRampToValueAtTime(0.0001, time + dur + 0.08);

    filter.connect(env);
    env.connect(track.bus);

    const sources = [];
    const nodes = [filter, env];
    const pWave = waves[wave] || waves.strings;
    for (let i = 0; i < notes.length; i++) {
      const osc = ctx.createOscillator();
      osc.setPeriodicWave(pWave);
      osc.frequency.setValueAtTime(midiToFreq(notes[i]), time);
      osc.detune.setValueAtTime((i % 2 === 0 ? -4 : 4), time);
      osc.connect(filter);
      osc.start(time);
      sources.push(osc);
      nodes.push(osc);
    }

    registerVoice(track, sources, nodes, time + dur + 0.1);
  }

  function playEP(track, time, notes, dur, vel = 0.12, { cutoff = 2600 } = {}) {
    const list = Array.isArray(notes) ? notes : [notes];
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(cutoff, time);
    filter.frequency.exponentialRampToValueAtTime(Math.max(600, cutoff * 0.42), time + dur);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(vel, time + 0.01);
    env.gain.exponentialRampToValueAtTime(Math.max(0.0001, vel * 0.22), time + dur * 0.85);
    env.gain.exponentialRampToValueAtTime(0.0001, time + dur + 0.04);

    filter.connect(env);
    env.connect(track.bus);

    const sources = [];
    const nodes = [filter, env];
    for (let i = 0; i < list.length; i++) {
      const osc = ctx.createOscillator();
      osc.setPeriodicWave(waves.ep);
      osc.frequency.setValueAtTime(midiToFreq(list[i]), time);
      osc.connect(filter);
      osc.start(time);
      sources.push(osc);
      nodes.push(osc);
    }

    registerVoice(track, sources, nodes, time + dur + 0.06);
  }

  function playOrgan(track, time, notes, dur, vel = 0.12, { cutoff = 2400 } = {}) {
    const list = Array.isArray(notes) ? notes : [notes];
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(cutoff, time);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(vel, time + 0.012);
    env.gain.setValueAtTime(vel * 0.92, time + Math.max(0.02, dur - 0.03));
    env.gain.exponentialRampToValueAtTime(0.0001, time + dur + 0.03);

    filter.connect(env);
    env.connect(track.bus);

    const sources = [];
    const nodes = [filter, env];
    for (let i = 0; i < list.length; i++) {
      const osc = ctx.createOscillator();
      osc.setPeriodicWave(waves.organ);
      osc.frequency.setValueAtTime(midiToFreq(list[i]), time);
      osc.connect(filter);
      osc.start(time);
      sources.push(osc);
      nodes.push(osc);
    }

    registerVoice(track, sources, nodes, time + dur + 0.05);
  }

  function playBell(track, time, midi, dur, vel = 0.13) {
    const freq = midiToFreq(midi);
    const osc = ctx.createOscillator();
    osc.setPeriodicWave(waves.bell);
    osc.frequency.setValueAtTime(freq, time);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(Math.min(7200, freq * 8), time);
    filter.frequency.exponentialRampToValueAtTime(Math.max(900, freq * 2), time + dur);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(vel, time + 0.006);
    env.gain.exponentialRampToValueAtTime(0.0001, time + dur);

    osc.connect(filter);
    filter.connect(env);
    env.connect(track.bus);
    osc.start(time);
    registerVoice(track, [osc], [osc, filter, env], time + dur + 0.03);
  }

  function playBass(track, time, midi, dur, vel = 0.28, { cutoff = 950, punch = true } = {}) {
    const freq = midiToFreq(midi);
    const osc = ctx.createOscillator();
    osc.setPeriodicWave(waves.bass);
    osc.frequency.setValueAtTime(freq, time);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.Q.value = punch ? 1.8 : 0.9;
    filter.frequency.setValueAtTime(punch ? cutoff * 1.9 : cutoff, time);
    filter.frequency.exponentialRampToValueAtTime(Math.max(200, cutoff * 0.55), time + Math.min(0.14, dur));

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(vel, time + 0.008);
    env.gain.setValueAtTime(vel * 0.82, time + Math.max(0.02, dur - 0.04));
    env.gain.exponentialRampToValueAtTime(0.0001, time + dur + 0.03);

    osc.connect(filter);
    filter.connect(env);
    env.connect(track.bus);
    osc.start(time);
    registerVoice(track, [osc], [osc, filter, env], time + dur + 0.05);
  }

  function playSweep(track, time, fromFreq, toFreq, dur, vel = 0.14) {
    const src = ctx.createBufferSource();
    src.buffer = pinkNoise;
    src.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = 2.6;
    filter.frequency.setValueAtTime(fromFreq, time);
    filter.frequency.exponentialRampToValueAtTime(toFreq, time + dur);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(vel, time + dur * 0.72);
    env.gain.exponentialRampToValueAtTime(0.0001, time + dur);

    src.connect(filter);
    filter.connect(env);
    env.connect(track.bus);
    src.start(time);
    registerVoice(track, [src], [src, filter, env], time + dur + 0.03);
  }

  // ---------- Percussion Synthesizers ----------

  function playKick(track, time, vel = 0.42, { pitch = 135, low = 46, len = 0.22 } = {}) {
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(pitch, time);
    osc.frequency.exponentialRampToValueAtTime(low, time + 0.075);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(vel, time + 0.004);
    env.gain.exponentialRampToValueAtTime(0.0001, time + len);

    osc.connect(env);
    env.connect(track.bus);
    osc.start(time);
    registerVoice(track, [osc], [osc, env], time + len + 0.02);
  }

  function playSnare(track, time, vel = 0.24, { tone = 185, len = 0.16 } = {}) {
    const src = ctx.createBufferSource();
    src.buffer = whiteNoise;

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(2100, time);
    bp.Q.value = 0.85;

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(vel, time + 0.003);
    env.gain.exponentialRampToValueAtTime(0.0001, time + len);

    const body = ctx.createOscillator();
    body.type = 'triangle';
    body.frequency.setValueAtTime(tone, time);
    body.frequency.exponentialRampToValueAtTime(tone * 0.56, time + 0.06);

    const bodyEnv = ctx.createGain();
    bodyEnv.gain.setValueAtTime(0.0001, time);
    bodyEnv.gain.linearRampToValueAtTime(vel * 0.65, time + 0.003);
    bodyEnv.gain.exponentialRampToValueAtTime(0.0001, time + 0.08);

    src.connect(bp);
    bp.connect(env);
    env.connect(track.bus);

    body.connect(bodyEnv);
    bodyEnv.connect(track.bus);

    src.start(time);
    body.start(time);
    registerVoice(track, [src, body], [src, bp, env, body, bodyEnv], time + len + 0.03);
  }

  function playHat(track, time, vel = 0.09, open = false) {
    const len = open ? 0.22 : 0.05;
    const src = ctx.createBufferSource();
    src.buffer = whiteNoise;

    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(open ? 6200 : 7600, time);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(vel, time + 0.002);
    env.gain.exponentialRampToValueAtTime(0.0001, time + len);

    src.connect(hp);
    hp.connect(env);
    env.connect(track.bus);
    src.start(time);
    registerVoice(track, [src], [src, hp, env], time + len + 0.02);
  }

  function playClap(track, time, vel = 0.16) {
    const src = ctx.createBufferSource();
    src.buffer = pinkNoise;

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1450, time);
    bp.Q.value = 1.2;

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(vel, time + 0.004);
    env.gain.linearRampToValueAtTime(vel * 0.35, time + 0.015);
    env.gain.linearRampToValueAtTime(vel * 0.9, time + 0.025);
    env.gain.exponentialRampToValueAtTime(0.0001, time + 0.14);

    src.connect(bp);
    bp.connect(env);
    env.connect(track.bus);
    src.start(time);
    registerVoice(track, [src], [src, bp, env], time + 0.16);
  }

  function playTom(track, time, midi = 45, vel = 0.26, len = 0.24) {
    const freq = midiToFreq(midi);
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq * 1.45, time);
    osc.frequency.exponentialRampToValueAtTime(freq, time + 0.09);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(vel, time + 0.005);
    env.gain.exponentialRampToValueAtTime(0.0001, time + len);

    osc.connect(env);
    env.connect(track.bus);
    osc.start(time);
    registerVoice(track, [osc], [osc, env], time + len + 0.03);
  }

  function playCrash(track, time, vel = 0.15, len = 1.2) {
    const src = ctx.createBufferSource();
    src.buffer = whiteNoise;
    src.loop = true;

    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(4800, time);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(vel, time + 0.012);
    env.gain.exponentialRampToValueAtTime(0.0001, time + len);

    src.connect(hp);
    hp.connect(env);
    env.connect(track.bus);
    src.start(time);
    registerVoice(track, [src], [src, hp, env], time + len + 0.04);
  }

  // ---------- Original Compositions (10 Tracks) ----------

  function buildTrackDefs() {
    // Helper: parse compact step events [stepIndex, midiOrChords, durationSteps, velocity]
    const makeMap = (events) => {
      const m = new Map();
      for (let i = 0; i < events.length; i++) {
        const ev = events[i];
        const step = ev[0];
        if (!m.has(step)) m.set(step, []);
        m.get(step).push(ev);
      }
      return m;
    };

    // 1. TITLE: Night Stadium Overture (D Major, 120 BPM, 16 bars = 256 16th-steps = 32.0s)
    const titleChords = [
      // Bar 0..3: D, A, Bm, G
      [50, 57, 62, 66], [45, 57, 61, 64], [47, 54, 59, 62], [43, 55, 59, 62],
      // Bar 4..7: D, F#m, G, A
      [50, 57, 62, 66], [42, 54, 57, 61], [43, 55, 59, 62], [45, 55, 61, 64],
      // Bar 8..11: Bm, G, D, A
      [47, 54, 59, 62], [43, 55, 59, 62], [50, 57, 62, 66], [45, 57, 61, 64],
      // Bar 12..15: G, A, Bm->F#m, G->A7
      [43, 55, 59, 62], [45, 57, 61, 64], [47, 54, 59, 66], [45, 55, 61, 64]
    ];
    const titleBassRoot = [38, 33, 35, 31, 38, 30, 31, 33, 35, 31, 38, 33, 31, 33, 35, 33];
    const titleLead = makeMap([
      // A section (bars 0..3): bold original stadium anthem hook
      [0, 62, 3, 0.24], [3, 66, 3, 0.22], [6, 69, 4, 0.25], [10, 74, 6, 0.26],
      [16, 73, 4, 0.24], [20, 69, 4, 0.22], [24, 64, 4, 0.21], [28, 69, 4, 0.23],
      [32, 71, 6, 0.25], [38, 69, 2, 0.20], [40, 66, 4, 0.22], [44, 62, 4, 0.21],
      [48, 67, 4, 0.23], [52, 69, 4, 0.24], [56, 71, 6, 0.25], [62, 69, 2, 0.20],
      // A' section (bars 4..7): soaring octave lift
      [64, 74, 4, 0.26], [68, 73, 2, 0.22], [70, 74, 4, 0.25], [74, 78, 6, 0.27],
      [80, 76, 4, 0.25], [84, 73, 4, 0.23], [88, 69, 6, 0.22], [94, 71, 2, 0.21],
      [96, 74, 4, 0.25], [100, 71, 4, 0.23], [104, 67, 4, 0.22], [108, 71, 4, 0.24],
      [112, 73, 6, 0.26], [118, 74, 2, 0.23], [120, 76, 8, 0.27],
      // B section (bars 8..11): lyrical dramatic rise under night lights
      [128, 78, 6, 0.24], [134, 76, 2, 0.21], [136, 74, 4, 0.23], [140, 71, 4, 0.22],
      [144, 74, 6, 0.24], [150, 71, 2, 0.20], [152, 67, 8, 0.22],
      [160, 69, 4, 0.23], [164, 74, 4, 0.25], [168, 78, 6, 0.26], [174, 76, 2, 0.22],
      [176, 73, 8, 0.24], [184, 69, 4, 0.21], [188, 73, 4, 0.23],
      // C section (bars 12..15): triumphant climax + turnaround
      [192, 79, 6, 0.27], [198, 78, 2, 0.23], [200, 74, 4, 0.25], [204, 71, 4, 0.23],
      [208, 76, 6, 0.27], [214, 74, 2, 0.23], [216, 73, 4, 0.24], [220, 76, 4, 0.25],
      [224, 78, 6, 0.28], [230, 74, 2, 0.23], [232, 71, 4, 0.24], [236, 74, 4, 0.25],
      [240, 76, 4, 0.26], [244, 74, 4, 0.25], [248, 73, 4, 0.26], [252, 69, 4, 0.23]
    ]);

    // 2. MENU: Dugout Breeze (F Major, 112 BPM, 8 bars = 128 16th-steps = 17.14s)
    const menuChords = [
      [53, 57, 60, 64], [50, 53, 57, 60], [55, 58, 62, 65], [48, 55, 58, 62],
      [57, 60, 64, 67], [50, 53, 57, 60], [58, 62, 65, 69], [48, 55, 58, 64]
    ];
    const menuBass = [41, 38, 43, 36, 45, 38, 46, 36];
    const menuMelody = makeMap([
      [0, 72, 2, 0.14], [3, 69, 3, 0.13], [6, 72, 2, 0.14], [10, 74, 4, 0.15],
      [16, 72, 3, 0.14], [19, 69, 3, 0.12], [22, 65, 4, 0.13], [28, 69, 4, 0.13],
      [32, 70, 3, 0.14], [35, 74, 3, 0.14], [38, 72, 4, 0.14], [44, 70, 4, 0.13],
      [48, 69, 4, 0.14], [54, 67, 4, 0.13], [60, 72, 4, 0.14],
      [64, 76, 3, 0.15], [67, 74, 3, 0.14], [70, 72, 4, 0.14], [76, 69, 4, 0.13],
      [80, 74, 3, 0.15], [83, 72, 3, 0.14], [86, 69, 4, 0.13], [92, 65, 4, 0.12],
      [96, 70, 3, 0.14], [99, 74, 3, 0.15], [102, 77, 4, 0.16], [108, 74, 4, 0.14],
      [112, 72, 4, 0.15], [118, 74, 2, 0.13], [120, 76, 6, 0.15]
    ]);

    // 3. CAREER: Rookie Horizon (A Major, 116 BPM, 12 bars = 192 16th-steps = 24.83s)
    const careerChords = [
      [57, 61, 64, 69], [56, 59, 64, 68], [54, 57, 61, 64], [50, 57, 61, 66],
      [59, 62, 66, 69], [52, 59, 64, 68], [57, 61, 64, 69], [52, 59, 64, 68],
      [50, 57, 61, 66], [52, 59, 64, 68], [54, 57, 61, 64], [52, 59, 62, 68]
    ];
    const careerBass = [45, 44, 42, 38, 47, 40, 45, 40, 38, 40, 42, 40];
    const careerMelody = makeMap([
      [0, 73, 3, 0.17], [3, 76, 3, 0.18], [6, 81, 4, 0.19], [10, 76, 4, 0.17],
      [16, 75, 4, 0.17], [20, 76, 2, 0.16], [22, 78, 4, 0.18], [26, 76, 4, 0.16],
      [32, 73, 4, 0.17], [36, 71, 2, 0.15], [38, 69, 4, 0.16], [44, 73, 4, 0.17],
      [48, 74, 4, 0.18], [52, 76, 4, 0.18], [56, 78, 6, 0.19], [62, 76, 2, 0.16],
      [64, 74, 3, 0.17], [67, 73, 3, 0.16], [70, 71, 4, 0.16], [76, 74, 4, 0.17],
      [80, 76, 6, 0.19], [86, 73, 2, 0.15], [88, 71, 8, 0.16],
      [96, 73, 3, 0.18], [99, 76, 3, 0.18], [102, 81, 4, 0.20], [106, 80, 4, 0.18],
      [112, 76, 6, 0.18], [118, 78, 2, 0.16], [120, 80, 8, 0.19],
      [128, 78, 4, 0.19], [132, 81, 4, 0.20], [136, 80, 4, 0.19], [140, 76, 4, 0.17],
      [144, 78, 4, 0.18], [148, 76, 4, 0.17], [152, 73, 6, 0.17], [158, 71, 2, 0.15],
      [160, 73, 4, 0.18], [164, 76, 4, 0.19], [168, 78, 4, 0.19], [172, 81, 4, 0.20],
      [176, 80, 6, 0.19], [182, 78, 2, 0.17], [184, 76, 8, 0.18]
    ]);

    // 4. MANAGER: Front Office Pulse (D Dorian, 104 BPM, 8 bars = 128 16th-steps = 18.46s)
    const managerChords = [
      [50, 57, 60, 64], [46, 53, 57, 62], [43, 55, 58, 62], [45, 55, 62, 64],
      [50, 57, 60, 64], [48, 55, 60, 64], [46, 53, 57, 62], [45, 55, 61, 64]
    ];
    const managerBass = [38, 34, 31, 33, 38, 36, 34, 33];
    const managerOstinato = [62, 69, 65, 64, 62, 69, 67, 65];

    // 5. GAME: Ballpark Organ Bed (C Major, 122 BPM, 8 bars = 128 16th-steps = 15.74s)
    const gameChords = [
      [48, 55, 60, 64], [53, 57, 60, 65], [55, 59, 62, 67], [48, 55, 60, 64],
      [57, 60, 64, 69], [53, 57, 60, 65], [55, 59, 62, 65], [48, 55, 60, 64]
    ];
    const gameRiff = makeMap([
      [0, 67, 2, 0.11], [4, 72, 2, 0.12], [6, 74, 2, 0.11], [8, 76, 4, 0.12],
      [20, 74, 2, 0.11], [24, 72, 2, 0.11], [28, 69, 4, 0.11],
      [32, 71, 2, 0.11], [36, 74, 2, 0.12], [40, 76, 4, 0.12], [44, 74, 4, 0.11],
      [48, 72, 6, 0.12],
      [64, 76, 2, 0.11], [68, 74, 2, 0.11], [72, 72, 4, 0.12], [76, 69, 4, 0.11],
      [80, 72, 2, 0.11], [84, 74, 2, 0.11], [88, 77, 4, 0.12],
      [96, 76, 2, 0.11], [100, 74, 2, 0.11], [104, 71, 4, 0.11], [108, 74, 4, 0.11],
      [112, 72, 6, 0.12]
    ]);

    // 6. CLUTCH: Ninth Inning Heat (E Minor, 132 BPM, 8 bars = 128 16th-steps = 14.55s)
    const clutchChords = [
      [52, 55, 59, 64], [48, 55, 60, 64], [45, 55, 57, 60], [47, 54, 57, 63],
      [52, 55, 59, 64], [50, 57, 62, 66], [48, 55, 60, 64], [47, 54, 59, 63]
    ];
    const clutchBass = [40, 36, 33, 35, 40, 38, 36, 35];
    const clutchStab = makeMap([
      [0, 64, 2, 0.19], [6, 67, 2, 0.18], [10, 71, 3, 0.20],
      [16, 72, 3, 0.20], [22, 71, 2, 0.18], [26, 67, 4, 0.19],
      [32, 69, 3, 0.20], [38, 67, 2, 0.18], [42, 64, 4, 0.19],
      [48, 66, 2, 0.20], [52, 69, 2, 0.20], [56, 71, 4, 0.21], [62, 75, 2, 0.21],
      [64, 76, 4, 0.22], [70, 74, 2, 0.19], [74, 71, 4, 0.20],
      [80, 74, 3, 0.21], [86, 71, 2, 0.19], [90, 69, 4, 0.19],
      [96, 72, 3, 0.21], [102, 71, 2, 0.19], [106, 67, 4, 0.20],
      [112, 71, 2, 0.22], [116, 74, 2, 0.22], [120, 75, 4, 0.23], [124, 71, 4, 0.21]
    ]);

    // 7. VICTORY: Walk-Off Fanfare (G Major, 128 BPM, one-shot ~5.0s = 40 16th-steps + tail)
    const victoryEvents = makeMap([
      // Heroic brass fanfare motif
      [0, [55, 62, 67], 3, 0.22],
      [3, [55, 62, 67], 3, 0.22],
      [6, [55, 62, 69], 2, 0.22],
      [8, [59, 64, 71], 4, 0.25],
      [12, [60, 67, 72], 4, 0.25],
      [16, [62, 69, 74], 6, 0.27],
      [22, [62, 69, 76], 2, 0.24],
      [24, [55, 62, 67, 79], 16, 0.29]
    ]);

    // 8. CHAMPION: Korean Series Crown (Bb Major, 96 BPM, 8 bars = 128 16th-steps = 20.00s)
    const champChords = [
      [46, 53, 58, 62], [45, 53, 57, 60], [43, 55, 58, 62], [51, 55, 58, 62],
      [46, 53, 58, 62], [48, 55, 58, 63], [41, 53, 58, 60], [41, 53, 57, 60]
    ];
    const champBass = [34, 33, 31, 39, 34, 36, 29, 29];
    const champMelody = makeMap([
      [0, 70, 6, 0.24], [6, 72, 2, 0.21], [8, 74, 6, 0.25], [14, 77, 2, 0.22],
      [16, 77, 6, 0.26], [22, 74, 2, 0.22], [24, 72, 8, 0.24],
      [32, 74, 6, 0.25], [38, 72, 2, 0.21], [40, 70, 4, 0.23], [44, 67, 4, 0.22],
      [48, 70, 6, 0.24], [54, 72, 2, 0.22], [56, 74, 8, 0.26],
      [64, 77, 6, 0.27], [70, 79, 2, 0.24], [72, 82, 6, 0.28], [78, 79, 2, 0.24],
      [80, 79, 6, 0.27], [86, 77, 2, 0.23], [88, 75, 4, 0.24], [92, 74, 4, 0.24],
      [96, 72, 6, 0.26], [102, 74, 2, 0.23], [104, 75, 4, 0.25], [108, 77, 4, 0.26],
      [112, 74, 4, 0.25], [116, 72, 4, 0.24], [120, 70, 8, 0.26]
    ]);

    // 9. LEVELUP: Stat Boost Chime (C Major, 150 BPM, one-shot ~2.0s = 20 steps)
    const levelupNotes = makeMap([
      [0, 60, 2, 0.16], [2, 64, 2, 0.17], [4, 67, 2, 0.18],
      [6, 71, 2, 0.19], [8, 72, 3, 0.21], [11, 76, 3, 0.22], [14, 79, 8, 0.24]
    ]);

    // 10. SKILL: Signature Unlock (D Major, 136 BPM, one-shot ~3.0s = 26 steps)
    const skillNotes = makeMap([
      [0, 62, 2, 0.19], [2, 66, 2, 0.20], [4, 69, 2, 0.21], [6, 71, 2, 0.22],
      [8, 74, 4, 0.25], [12, 73, 2, 0.22], [14, 76, 2, 0.24], [16, 78, 10, 0.27]
    ]);

    return {
      title: {
        name: 'title',
        label: '타이틀 · 야간 경기장 테마',
        mood: '웅장하고 설레는 야간 경기장 오프닝',
        key: 'D Major',
        bpm: 120,
        steps: 256,
        loop: true,
        gain: 0.78,
        reverb: 0.34,
        onStep(track, step, t, sDur) {
          const bar = Math.floor(step / 16);
          const pos = step % 16;

          // Lush stadium strings pad per bar
          if (pos === 0) {
            playPad(track, t, titleChords[bar], sDur * 16, 0.11, { wave: 'strings', cutoff: 1950, attack: 0.14 });
            if (bar === 0 || bar === 4 || bar === 8 || bar === 12) {
              playCrash(track, t, 0.14, 1.3);
            }
          }

          // Driving stadium rock bass
          const root = titleBassRoot[bar];
          if (pos === 0 || pos === 6 || pos === 8 || pos === 14) {
            const note = pos === 14 ? root + 7 : root;
            playBass(track, t, note, sDur * (pos === 0 ? 4 : 2), 0.29, { cutoff: 1050 });
          }

          // Sparkle bell arpeggio in B & C sections
          if (bar >= 8 && pos % 2 === 0) {
            const chord = titleChords[bar];
            const arp = chord[(pos / 2) % chord.length] + 12;
            playBell(track, t, arp, sDur * 2.4, 0.075);
          }

          // Heroic stadium brass lead
          const lead = titleLead.get(step);
          if (lead) {
            for (let i = 0; i < lead.length; i++) {
              const [, midi, len, vel] = lead[i];
              playBrass(track, t, midi, sDur * len, vel, { detune: 8, bright: 3200, double: true });
            }
          }

          // Drums: punchy stadium rock kit
          if (pos === 0 || pos === 6 || pos === 10) playKick(track, t, 0.44);
          if (pos === 4 || pos === 12) playSnare(track, t, 0.25);
          if (pos % 2 === 0) playHat(track, t, pos % 4 === 2 ? 0.08 : 0.055, pos === 14);
          // Turnaround fill on bar 7 & 15
          if ((bar === 7 || bar === 15) && pos >= 12) {
            playTom(track, t, 50 - (pos - 12) * 3, 0.24, 0.18);
            if (pos === 14 || pos === 15) playSnare(track, t, 0.22, { len: 0.12 });
          }
        }
      },

      menu: {
        name: 'menu',
        label: '메뉴 · 모드/팀 선택',
        mood: '가볍고 경쾌한 로비 그루브',
        key: 'F Major',
        bpm: 112,
        steps: 128,
        loop: true,
        gain: 0.64,
        reverb: 0.26,
        onStep(track, step, t, sDur) {
          const bar = Math.floor(step / 16);
          const pos = step % 16;

          // Bouncy Rhodes EP chord comping
          if (pos === 0 || pos === 6 || pos === 12) {
            playEP(track, t, menuChords[bar], sDur * (pos === 6 ? 4 : 3), 0.12, { cutoff: 2600 });
          }

          // Groovy bassline
          const root = menuBass[bar];
          if (pos === 0 || pos === 6 || pos === 10 || pos === 14) {
            const note = pos === 10 ? root + 7 : pos === 14 ? root + 5 : root;
            playBass(track, t, note, sDur * 2.2, 0.24, { cutoff: 820, punch: false });
          }

          // Crisp bell/marimba melody
          const mel = menuMelody.get(step);
          if (mel) {
            for (let i = 0; i < mel.length; i++) {
              const [, midi, len, vel] = mel[i];
              playBell(track, t, midi, sDur * len * 1.15, vel);
            }
          }

          // Light upbeat groove
          if (pos === 0 || pos === 10) playKick(track, t, 0.30, { pitch: 115, len: 0.16 });
          if (pos === 4 || pos === 12) playClap(track, t, 0.13);
          if (pos % 2 === 0) playHat(track, t, pos % 4 === 2 ? 0.065 : 0.04, pos === 14);
        }
      },

      career: {
        name: 'career',
        label: '선수 육성 허브',
        mood: '희망차고 청량한 성장 신스팝',
        key: 'A Major',
        bpm: 116,
        steps: 192,
        loop: true,
        gain: 0.66,
        reverb: 0.28,
        onStep(track, step, t, sDur) {
          const bar = Math.floor(step / 16);
          const pos = step % 16;

          if (pos === 0) {
            playPad(track, t, careerChords[bar], sDur * 16, 0.095, { wave: 'strings', cutoff: 1850, attack: 0.18 });
          }
          // Sparkling EP chords on pulse
          if (pos === 0 || pos === 4 || pos === 10) {
            playEP(track, t, careerChords[bar], sDur * 3.5, 0.10, { cutoff: 2900 });
          }
          // Pop bass
          const root = careerBass[bar];
          if (pos === 0 || pos === 3 || pos === 8 || pos === 11 || pos === 14) {
            playBass(track, t, pos === 14 ? root + 7 : root, sDur * 2.4, 0.25, { cutoff: 900 });
          }
          // Hopeful synth lead (warm single brass + bell shimmer)
          const mel = careerMelody.get(step);
          if (mel) {
            for (let i = 0; i < mel.length; i++) {
              const [, midi, len, vel] = mel[i];
              playBrass(track, t, midi, sDur * len, vel * 0.72, { detune: 5, bright: 2500, attack: 0.015, double: false });
              playBell(track, t, midi, sDur * len * 0.9, vel * 0.45);
            }
          }
          // Crisp pop groove
          if (pos === 0 || pos === 4 || pos === 8 || pos === 12) playKick(track, t, 0.34, { pitch: 122, len: 0.18 });
          if (pos === 4 || pos === 12) playSnare(track, t, 0.16, { len: 0.12 });
          if (pos % 2 === 0) playHat(track, t, pos % 4 === 2 ? 0.07 : 0.04, pos === 14);
        }
      },

      manager: {
        name: 'manager',
        label: '감독 모드 · 구단 운영',
        mood: '전략적이고 지적인 긴장감의 루프',
        key: 'D Dorian',
        bpm: 104,
        steps: 128,
        loop: true,
        gain: 0.60,
        reverb: 0.22,
        onStep(track, step, t, sDur) {
          const bar = Math.floor(step / 16);
          const pos = step % 16;

          // Taut pad undertone
          if (pos === 0) {
            playPad(track, t, managerChords[bar], sDur * 16, 0.08, { wave: 'strings', cutoff: 1250, attack: 0.22 });
          }
          // Syncopated Rhodes chord stabs
          if (pos === 0 || pos === 10) {
            playEP(track, t, managerChords[bar], sDur * 4, 0.10, { cutoff: 1900 });
          }
          // Strategic muted 8th-note bass pulse
          const root = managerBass[bar];
          if (pos % 2 === 0) {
            const accent = pos === 0 || pos === 6 || pos === 12;
            playBass(track, t, pos === 14 ? root + 7 : root, sDur * 1.4, accent ? 0.25 : 0.15, { cutoff: accent ? 720 : 480 });
          }
          // Analytical pluck ostinato
          if (pos % 2 === 0 && (bar % 2 === 0 || pos < 12)) {
            const note = managerOstinato[(pos / 2) % managerOstinato.length];
            playBell(track, t, note, sDur * 1.6, 0.085);
          }
          // Crisp minimalist percussion
          if (pos === 0 || pos === 10) playKick(track, t, 0.30, { pitch: 108, len: 0.17 });
          if (pos === 4 || pos === 12) playTom(track, t, 56, 0.12, 0.09);
          if (pos % 2 === 0) playHat(track, t, pos % 4 === 2 ? 0.055 : 0.032, false);
        }
      },

      game: {
        name: 'game',
        label: '경기 중 · 야구장 응원 베드',
        mood: '아주 작게 깔리는 야구장 오르간·응원 리듬',
        key: 'C Major',
        bpm: 122,
        steps: 128,
        loop: true,
        gain: 0.24,
        reverb: 0.30,
        onStep(track, step, t, sDur) {
          const bar = Math.floor(step / 16);
          const pos = step % 16;

          // Subtle ballpark organ comping
          if (pos === 0 || pos === 6 || pos === 12) {
            playOrgan(track, t, gameChords[bar], sDur * 2.5, 0.11, { cutoff: 2100 });
          }
          // Sparse organ cheer riff (leaves room for voices/SFX)
          const riff = gameRiff.get(step);
          if (riff) {
            for (let i = 0; i < riff.length; i++) {
              const [, midi, len, vel] = riff[i];
              playOrgan(track, t, [midi, midi - 12], sDur * len, vel, { cutoff: 2500 });
            }
          }
          // Light ballpark drum + cheer clap cadence
          if (pos === 0 || pos === 8) playTom(track, t, 43, 0.22, 0.20);
          if (pos === 4 || pos === 12 || pos === 14) playClap(track, t, 0.14);
        }
      },

      clutch: {
        name: 'clutch',
        label: '승부처 · 9회 긴장 고조',
        mood: '9회말·만루 위기의 숨 막히는 긴장감',
        key: 'E Minor',
        bpm: 132,
        steps: 128,
        loop: true,
        gain: 0.42,
        reverb: 0.25,
        onStep(track, step, t, sDur) {
          const bar = Math.floor(step / 16);
          const pos = step % 16;

          // Dark suspense string bed
          if (pos === 0) {
            playPad(track, t, clutchChords[bar], sDur * 16, 0.10, { wave: 'strings', cutoff: 1450, attack: 0.10 });
          }
          // Driving 8th-note bass pulse
          const root = clutchBass[bar];
          if (pos % 2 === 0) {
            const hi = pos === 6 || pos === 14;
            playBass(track, t, hi ? root + 12 : root, sDur * 1.5, pos % 4 === 0 ? 0.30 : 0.20, { cutoff: 980 });
          }
          // Sharp brass stabs
          const stabs = clutchStab.get(step);
          if (stabs) {
            for (let i = 0; i < stabs.length; i++) {
              const [, midi, len, vel] = stabs[i];
              playBrass(track, t, midi, sDur * len, vel, { detune: 6, bright: 3000, attack: 0.014, double: false });
            }
          }
          // Heartbeat timpani + driving snare tension
          if (pos === 0 || pos === 3 || pos === 8 || pos === 11) playKick(track, t, 0.38, { pitch: 125, len: 0.17 });
          if (pos === 4 || pos === 12) playSnare(track, t, 0.22, { len: 0.13 });
          if (bar === 7 && pos >= 8) playSnare(track, t, 0.14 + (pos - 8) * 0.015, { len: 0.09 });
          if (pos % 2 === 0) playHat(track, t, 0.065, pos === 14);
        }
      },

      victory: {
        name: 'victory',
        label: '승리 팡파르',
        mood: '짜릿하고 시원한 5초 승리 팡파르',
        key: 'G Major',
        bpm: 128,
        steps: 42,
        loop: false,
        tailSec: 0.65,
        gain: 0.82,
        reverb: 0.38,
        onStep(track, step, t, sDur) {
          const ev = victoryEvents.get(step);
          if (ev) {
            for (let i = 0; i < ev.length; i++) {
              const [, notes, len, vel] = ev[i];
              // Play top melody voice as rich doubled brass, inner voices as tight brass pad
              const top = notes[notes.length - 1];
              playBrass(track, t, top, sDur * len, vel, { detune: 9, bright: 3600, attack: 0.018, double: true });
              playPad(track, t, notes, sDur * len, vel * 0.52, { wave: 'brass', cutoff: 2600, attack: 0.025 });
            }
          }
          // Bass root hits
          if (step === 0 || step === 8) playBass(track, t, 43, sDur * 6, 0.30, { cutoff: 950 });
          if (step === 12) playBass(track, t, 48, sDur * 4, 0.30, { cutoff: 950 });
          if (step === 16) playBass(track, t, 50, sDur * 6, 0.32, { cutoff: 1050 });
          if (step === 24) {
            playBass(track, t, 43, sDur * 16, 0.34, { cutoff: 1050 });
            playCrash(track, t, 0.22, 1.8);
            playKick(track, t, 0.46);
            // Celebratory sparkle arpeggio on final chord
            [79, 83, 86, 91].forEach((n, idx) => playBell(track, t + idx * 0.065, n, 0.9, 0.13));
          }
          // Snare fanfare roll
          if (step === 0 || step === 3 || step === 6 || step === 8 || step === 16) {
            playSnare(track, t, 0.24);
            playKick(track, t, 0.38);
          }
          if (step >= 20 && step <= 23) {
            playSnare(track, t, 0.16 + (step - 20) * 0.025, { len: 0.09 });
          }
        }
      },

      champion: {
        name: 'champion',
        label: '한국시리즈 우승 테마',
        mood: '감격적이고 웅장한 20초 우승 세리머니',
        key: 'Bb Major',
        bpm: 96,
        steps: 128,
        loop: true,
        gain: 0.82,
        reverb: 0.42,
        onStep(track, step, t, sDur) {
          const bar = Math.floor(step / 16);
          const pos = step % 16;

          if (pos === 0) {
            playPad(track, t, champChords[bar], sDur * 16, 0.13, { wave: 'strings', cutoff: 2100, attack: 0.22 });
            if (bar === 0 || bar === 4) playCrash(track, t, 0.18, 1.7);
          }
          // Emotional harp/bell broken chord
          if (pos % 4 === 0) {
            const c = champChords[bar];
            playBell(track, t, c[(pos / 4) % c.length] + 12, sDur * 5, 0.09);
          }
          // Warm sustained bass
          const root = champBass[bar];
          if (pos === 0 || pos === 8) {
            playBass(track, t, root, sDur * 7.5, 0.30, { cutoff: 820, punch: false });
          }
          // Soaring championship brass theme
          const mel = champMelody.get(step);
          if (mel) {
            for (let i = 0; i < mel.length; i++) {
              const [, midi, len, vel] = mel[i];
              playBrass(track, t, midi, sDur * len, vel, { detune: 8, bright: 3200, attack: 0.035, double: true });
            }
          }
          // Grand ceremony timpani & snare
          if (pos === 0 || pos === 10) playTom(track, t, root + 12, 0.28, 0.32);
          if (pos === 0) playKick(track, t, 0.38, { pitch: 112, len: 0.24 });
          if (pos === 8) playSnare(track, t, 0.20, { len: 0.18 });
          if (bar === 7 && pos >= 12) playSnare(track, t, 0.16 + (pos - 12) * 0.02, { len: 0.12 });
        }
      },

      levelup: {
        name: 'levelup',
        label: '레벨업 / 능력치 상승 징글',
        mood: '경쾌하고 산뜻한 2초 성장 징글',
        key: 'C Major',
        bpm: 150,
        steps: 20,
        loop: false,
        tailSec: 0.35,
        gain: 0.76,
        reverb: 0.30,
        onStep(track, step, t, sDur) {
          const ev = levelupNotes.get(step);
          if (ev) {
            for (let i = 0; i < ev.length; i++) {
              const [, midi, len, vel] = ev[i];
              playBell(track, t, midi, sDur * len * 1.4, vel);
              playEP(track, t, [midi - 12], sDur * len * 1.2, vel * 0.55, { cutoff: 3200 });
            }
          }
          if (step === 0) playEP(track, t, [48, 55, 60], sDur * 8, 0.12, { cutoff: 2600 });
          if (step === 8) playKick(track, t, 0.30, { pitch: 130, len: 0.14 });
          if (step === 14) {
            playPad(track, t, [60, 64, 67, 71, 74], sDur * 8, 0.13, { wave: 'brass', cutoff: 3000, attack: 0.02 });
            playCrash(track, t, 0.12, 0.7);
          }
        }
      },

      skill: {
        name: 'skill',
        label: '스킬 획득 징글',
        mood: '영웅적이고 짜릿한 3초 각성 징글',
        key: 'D Major',
        bpm: 136,
        steps: 26,
        loop: false,
        tailSec: 0.55,
        gain: 0.80,
        reverb: 0.35,
        onStep(track, step, t, sDur) {
          if (step === 0) {
            playSweep(track, t, 320, 3400, sDur * 8, 0.16);
            playPad(track, t, [47, 54, 59, 62], sDur * 8, 0.11, { wave: 'strings', cutoff: 2000, attack: 0.05 });
          }
          if (step === 8) {
            playKick(track, t, 0.44);
            playSnare(track, t, 0.24);
            playBass(track, t, 38, sDur * 8, 0.30, { cutoff: 1050 });
          }
          if (step === 16) {
            playKick(track, t, 0.46);
            playCrash(track, t, 0.20, 1.3);
            playBass(track, t, 38, sDur * 12, 0.34, { cutoff: 1100 });
            playPad(track, t, [50, 57, 62, 66, 69], sDur * 12, 0.14, { wave: 'brass', cutoff: 3200, attack: 0.02 });
            [74, 78, 81, 86].forEach((n, idx) => playBell(track, t + idx * 0.055, n, 0.9, 0.14));
          }
          const ev = skillNotes.get(step);
          if (ev) {
            for (let i = 0; i < ev.length; i++) {
              const [, midi, len, vel] = ev[i];
              playBrass(track, t, midi, sDur * len, vel, { detune: 8, bright: 3400, attack: 0.015, double: step >= 8 });
              playBell(track, t, midi + 12, sDur * len, vel * 0.42);
            }
          }
        }
      }
    };
  }

  const TRACKS = buildTrackDefs();

  function trackDurationSec(def) {
    const stepSec = 60 / def.bpm / 4;
    return Number((def.steps * stepSec + (def.tailSec || 0)).toFixed(2));
  }

  // ---------- Scheduler & Track Lifecycle ----------

  function createTrackInstance(def, fadeMs) {
    const bus = ctx.createGain();
    const send = ctx.createGain();

    const now = ctx.currentTime;
    const targetGain = def.gain;
    const fadeSec = Math.max(0, fadeMs / 1000);

    if (fadeSec > 0.005) {
      bus.gain.setValueAtTime(0.0001, now);
      bus.gain.linearRampToValueAtTime(targetGain, now + fadeSec);
    } else {
      bus.gain.setValueAtTime(targetGain, now);
    }
    send.gain.setValueAtTime(def.reverb, now);

    bus.connect(duckGain);
    bus.connect(send);
    send.connect(reverbPre);

    stats.activeTrackNodes += 2;
    stats.totalNodesCreated += 2;

    const track = {
      id: ++trackSeq,
      name: def.name,
      def,
      bus,
      send,
      voices: new Set(),
      step: 0,
      stepSec: 60 / def.bpm / 4,
      nextTime: now + 0.04,
      timer: null,
      fadeTimer: null,
      endTimer: null,
      disposed: false,
      doneScheduling: false
    };

    startScheduler(track);
    return track;
  }

  function startScheduler(track) {
    if (track.disposed || track.timer || track.doneScheduling) return;
    const lookahead = 0.13;
    const tick = () => {
      if (track.disposed || pausedByVisibility || !ctx || ctx.state !== 'running') return;
      const now = ctx.currentTime;
      // Guard against long tab stalls causing burst scheduling
      if (track.nextTime < now - 0.1) {
        track.nextTime = now + 0.03;
      }
      while (track.nextTime < now + lookahead) {
        if (track.step >= track.def.steps) {
          if (track.def.loop) {
            track.step = 0;
          } else {
            track.doneScheduling = true;
            clearInterval(track.timer);
            track.timer = null;
            const remainMs = Math.max(80, Math.ceil((track.nextTime - now + (track.def.tailSec || 0.4)) * 1000));
            track.endTimer = setTimeout(() => {
              const wasActive = activeTrack === track;
              disposeTrack(track);
              if (wasActive) currentName = null;
            }, remainMs);
            break;
          }
        }
        track.def.onStep(track, track.step, track.nextTime, track.stepSec);
        track.step++;
        track.nextTime += track.stepSec;
      }
    };
    tick();
    track.timer = setInterval(tick, 40);
  }

  function fadeOutAndDispose(track, fadeMs) {
    if (!track || track.disposed) return;
    if (track.timer) {
      clearInterval(track.timer);
      track.timer = null;
    }
    if (track.endTimer) {
      clearTimeout(track.endTimer);
      track.endTimer = null;
    }

    // Bound concurrent fading tracks to 1 so rapid switching never accumulates nodes
    if (fadingTracks.size >= 1) {
      for (const old of Array.from(fadingTracks)) {
        if (old !== track) disposeTrack(old);
      }
    }

    const fadeSec = Math.max(0, fadeMs / 1000);
    if (fadeSec <= 0.015 || !ctx || ctx.state !== 'running') {
      disposeTrack(track);
      return;
    }

    fadingTracks.add(track);
    const now = ctx.currentTime;
    try {
      track.bus.gain.cancelScheduledValues(now);
      track.bus.gain.setValueAtTime(Math.max(0.0001, track.bus.gain.value), now);
      track.bus.gain.linearRampToValueAtTime(0.0001, now + fadeSec);
    } catch (_) {}

    track.fadeTimer = setTimeout(() => {
      disposeTrack(track);
    }, Math.ceil(fadeMs) + 45);
  }

  // ---------- Unlock & Visibility Handling ----------

  function startPendingIfReady() {
    if (!pendingPlay || !ctx || ctx.state !== 'running' || pausedByVisibility) return;
    const req = pendingPlay;
    pendingPlay = null;
    startNow(req.name, req.fade);
  }

  function startNow(name, fadeMs) {
    const def = TRACKS[name];
    if (!def) return false;

    if (def.loop && activeTrack && activeTrack.name === name && !activeTrack.disposed) {
      if (pausedByVisibility) return true;
      if (!activeTrack.timer && !activeTrack.doneScheduling) {
        activeTrack.nextTime = ctx.currentTime + 0.04;
        startScheduler(activeTrack);
      }
      return true;
    }

    const prev = activeTrack;
    activeTrack = null;
    if (prev) fadeOutAndDispose(prev, fadeMs);

    activeTrack = createTrackInstance(def, fadeMs);
    currentName = name;
    return true;
  }

  const activationEvents = ['pointerdown', 'pointerup', 'keydown', 'touchstart', 'touchend', 'click'];
  let primed = false;

  function unlock() {
    if (pausedByVisibility || document.hidden || ctx?.state === 'closed') return Promise.resolve(false);
    const audioCtx = ensureContext();
    if (!audioCtx) return Promise.resolve(false);
    const ready = audioCtx.state === 'running' ? Promise.resolve() : audioCtx.resume();
    return ready.then(() => {
      if (audioCtx.state !== 'running' || pausedByVisibility || document.hidden) return false;
      if (!primed) {
        const pulse = audioCtx.createBufferSource();
        pulse.buffer = audioCtx.createBuffer(1, 1, audioCtx.sampleRate);
        pulse.connect(audioCtx.destination);
        pulse.start();
        primed = true;
      }
      unlocked = true;
      if (pendingPlay) startPendingIfReady();
      else if (activeTrack) startScheduler(activeTrack);
      return true;
    }).catch(() => false);
  }

  function onUserGesture(event) {
    if (primed && ctx?.state === 'running') return;
    if (!(event.type === 'keydown' && ['Shift', 'Control', 'Alt', 'Meta', 'Escape', 'CapsLock'].includes(event.key))) unlock();
  }

  for (const type of activationEvents) window.addEventListener(type, onUserGesture, { capture: true, passive: true });

  document.addEventListener('visibilitychange', () => {
    pausedByVisibility = document.hidden;
    if (pausedByVisibility) {
      if (activeTrack?.timer) {
        clearInterval(activeTrack.timer);
        activeTrack.timer = null;
      }
      if (ctx && ctx.state !== 'closed') ctx.suspend().then(() => {
        if (!pausedByVisibility) unlock();
      }).catch(() => {});
    } else if (ctx) {
      unlock();
    }
  });

  // ---------- Public API ----------

  function play(name, options = {}) {
    const def = TRACKS[name];
    if (!def) return false;

    const defaultFade = def.loop ? 500 : 80;
    const fadeMs = Number.isFinite(options.fade) ? Math.max(0, options.fade) : defaultFade;

    currentName = name;
    const audioCtx = ensureContext();
    if (!audioCtx) return false;

    if (pausedByVisibility || document.hidden) {
      pendingPlay = { name, fade: fadeMs };
      return true;
    }

    if (audioCtx.state === 'running') {
      pendingPlay = null;
      return startNow(name, fadeMs);
    }

    pendingPlay = { name, fade: fadeMs };
    unlock();
    return true;
  }

  function stop(options = {}) {
    const fadeMs = Number.isFinite(options.fade) ? Math.max(0, options.fade) : 400;
    pendingPlay = null;
    currentName = null;
    if (activeTrack) {
      const prev = activeTrack;
      activeTrack = null;
      fadeOutAndDispose(prev, fadeMs);
    }
    if (fadeMs <= 15) {
      for (const t of Array.from(fadingTracks)) disposeTrack(t);
    }
  }

  function setVolume(v) {
    if (!Number.isFinite(v)) return;
    volume = clamp(v, 0, 1);
    if (masterGain && ctx) {
      const now = ctx.currentTime;
      masterGain.gain.cancelScheduledValues(now);
      masterGain.gain.setTargetAtTime(volume, now, 0.03);
    }
  }

  function duck(amount = 0.25, ms = 1200) {
    const target = clamp(Number.isFinite(amount) ? amount : 0.25, 0, 1);
    const holdMs = Math.max(0, Number.isFinite(ms) ? ms : 1200);
    duckLevel = target;

    if (duckTimer) {
      clearTimeout(duckTimer);
      duckTimer = null;
    }

    if (duckGain && ctx) {
      const now = ctx.currentTime;
      duckGain.gain.cancelScheduledValues(now);
      duckGain.gain.setTargetAtTime(target, now, 0.025);
    }

    if (holdMs > 0) {
      duckTimer = setTimeout(() => {
        duckTimer = null;
        duckLevel = 1.0;
        if (duckGain && ctx) {
          const now = ctx.currentTime;
          duckGain.gain.cancelScheduledValues(now);
          duckGain.gain.setTargetAtTime(1.0, now, 0.09);
        }
      }, holdMs);
    }
  }

  const trackCatalog = Object.keys(TRACKS).map((key) => {
    const d = TRACKS[key];
    return {
      name: d.name,
      label: d.label,
      mood: d.mood,
      key: d.key,
      bpm: d.bpm,
      loop: d.loop,
      durationSec: trackDurationSec(d),
      mixGain: d.gain
    };
  });

  const api = {
    play,
    stop,
    setVolume,
    duck,
    unlock,
    tracks: trackCatalog,
    getStats() {
      return {
        state: ctx ? ctx.state : 'uninitialized',
        unlocked,
        current: currentName,
        volume,
        duckLevel,
        activeTrack: activeTrack ? activeTrack.name : null,
        fadingCount: fadingTracks.size,
        persistentNodes: stats.persistentNodes,
        activeTrackNodes: stats.activeTrackNodes,
        activeVoices: stats.activeVoices,
        totalNodesCreated: stats.totalNodesCreated,
        totalNodesDisposed: stats.totalNodesDisposed
      };
    }
  };

  Object.defineProperty(api, 'current', {
    enumerable: true,
    get() {
      return currentName;
    }
  });

  window.BGM = api;
})();
