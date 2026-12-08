(function () {
  'use strict';
  let context;
  let output;
  let audience;
  let channel;
  let noise;
  let levels = { effects: 0.55, voice: 0.72, crowd: 0.45 };
  let time = 0;
  let scene = 'title';
  let musicTimer;
  let musicTrack;
  let ambience;
  let crowdPressure = 0;
  let crowdSide = 1;
  let replaying = false;
  let cutTimer;
  let derbySecond;
  let crowdDuck = 1;
  let lastEffect;
  let lastRate = 1;
  let voiceToken = 0;
  let activeVoice;
  let voicePriority = 0;
  let lastVoiceText = '';
  const samples = new Set();
  const previous = new Map();

  const sfxKeys = {
    hit: 'bat_hit', weakHit: 'bat_weak', mitt: 'mitt_pop', crowd: 'crowd_hr', swing: 'swing_whoosh',
    fieldCheer: 'crowd_cheer', groan: 'crowd_groan', throw: 'swing_whoosh',
    skill: 'cutin_whoosh', tension: 'crowd_gasp', fireworks: 'fireworks', victory: 'championship_fanfare',
    hardHit: 'bat_hit', diveMitt: 'mitt_pop', wallMitt: 'mitt_pop', derbyHomer: 'crowd_hr', cutCheer: 'crowd_cheer'
  };
  const crowdEffects = new Set(['crowd', 'fieldCheer', 'groan', 'tension', 'derbyHomer', 'cutCheer']);
  const impactGain = { weakHit: .53, hit: .77, hardHit: 1, mitt: .78, diveMitt: .62, wallMitt: .92 };
  const impactPitch = { hardHit: 1.09, diveMitt: .88, wallMitt: 1.07 };
  const CUT_QUIET_MS = 200;
  const calls = {
    ball: ['ump', 'ball'], strike: ['ump', 'strike'], swingMiss: ['caster', 'whiff'],
    foul: ['ump', 'foul'], walk: ['caster', 'walk'], strikeout: ['caster', 'strikeout'],
    groundOut: ['caster', 'groundout'], flyOut: ['caster', 'flyout'], doublePlay: ['caster', 'double_play'],
    sacrificeFly: ['caster', 'score'], single: ['caster', 'hit'], double: ['caster', 'double'],
    triple: ['caster', 'triple'], homeRun: ['caster', 'homerun']
  };

  const activationEvents = ['pointerdown', 'pointerup', 'keydown', 'touchstart', 'touchend', 'click'];
  let primed = false;

  function unlock(event) {
    if (document.hidden || context?.state === 'closed') return;
    if (event?.type === 'keydown' && ['Shift', 'Control', 'Alt', 'Meta', 'Escape', 'CapsLock'].includes(event.key)) return;
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (!Audio) return;
    if (!context) {
      context = new Audio();
      context.addEventListener?.('statechange', () => {
        if (context.state !== 'running') pauseSamples();
        else if (!document.hidden) resumeSamples();
      });
      output = context.createGain();
      audience = context.createGain();
      output.connect(context.destination);
      audience.connect(context.destination);
      output.gain.value = levels.effects;
      audience.gain.value = levels.crowd * crowdDuck;
      noise = context.createBuffer(1, context.sampleRate, context.sampleRate);
      const samples = noise.getChannelData(0);
      for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
    }
    const ready = context.state === 'running' ? Promise.resolve() : context.resume();
    ready.then(() => {
      if (context.state !== 'running' || document.hidden) return;
      if (!primed) {
        const pulse = context.createBufferSource();
        pulse.buffer = context.createBuffer(1, 1, context.sampleRate);
        pulse.connect(output);
        pulse.start();
        primed = true;
      }
      resumeSamples();
    }).catch(() => {});
  }

  function setVolumes(settings) {
    levels = { effects: settings.volume, voice: settings.voice, crowd: settings.crowd };
    window.BGM?.setVolume(settings.music);
    if (output) {
      output.gain.setTargetAtTime(levels.effects, context.currentTime, 0.035);
      audience.gain.setTargetAtTime(levels.crowd * crowdDuck, context.currentTime, 0.035);
    }
    for (const clip of samples) mixSample(clip);
    if (scene === 'game' && !ambience) bed();
  }

  function entry(group, name) {
    const value = window.AUDIO?.[group]?.[name];
    return choose(value, group + ':' + name, ['cast', 'caster', 'ump', 'skill'].includes(group));
  }

  function choose(value, key, voice = false) {
    const ordinary = (Array.isArray(value) ? value : [value]).filter(Boolean)
      .map(item => typeof item === 'string' ? { src: item } : item).filter(item => item.src);
    if (!ordinary.length) return null;
    const alternatives = ordinary.filter(item => item.src !== previous.get(key) && (!voice || !item.text || item.text !== lastVoiceText));
    const candidates = alternatives.length ? alternatives : ordinary.filter(item => !voice || !item.text || item.text !== lastVoiceText);
    if (!candidates.length) return null;
    const selected = candidates[Math.floor(Math.random() * candidates.length)];
    previous.set(key, selected.src);
    return selected;
  }

  function mixSample(clip) {
    const duck = clip.kind === 'crowd' ? crowdDuck : 1;
    clip.player.volume = Math.min(1, levels[clip.kind] * clip.gain * duck);
  }

  function sample(clip, kind, gain = 1, { loop = false, rate = 1, fallback, done } = {}) {
    if (document.hidden || !clip?.src || !context || context.state !== 'running' || !levels[kind]) return null;
    const player = new Audio(clip.src);
    player.loop = loop;
    if (rate !== 1) {
      player.preservesPitch = false;
      player.playbackRate = rate;
    }
    const record = { player, kind, gain };
    mixSample(record);
    samples.add(record);
    const finish = () => { samples.delete(record); done?.(); };
    player.addEventListener('ended', finish, { once: true });
    player.play().catch(() => { finish(); fallback?.(); });
    return record;
  }

  function stopSample(record) {
    if (record) {
      record.player.pause();
      samples.delete(record);
    }
  }

  function stopVoice() {
    voiceToken++;
    stopSample(activeVoice);
    activeVoice = null;
    voicePriority = 0;
  }

  function speak(clips, priority = 1) {
    clips = clips.filter(Boolean);
    if (!clips.length || (activeVoice && voicePriority > priority)) return null;
    stopVoice();
    if (context?.state === 'running' && levels.voice > 0) window.BGM?.duck(priority >= 4 ? 0.20 : 0.28, priority >= 4 ? 2200 : 1600);
    const token = voiceToken;
    voicePriority = priority;
    const next = index => {
      if (token !== voiceToken) return;
      if (index === clips.length) { stopVoice(); return; }
      activeVoice = sample(clips[index], 'voice', 0.92, { done: () => next(index + 1) });
      if (!activeVoice) stopVoice();
    };
    next(0);
    const text = clips.findLast(clip => clip.text)?.text;
    if (text) lastVoiceText = text;
    return text || null;
  }

  function call(kind, { game, just, runs } = {}) {
    const route = kind === 'homeRun' && game?.finished && game.half === 'bottom' && game.winner === 1
      ? ['caster', 'walkoff_hr'] : just && kind !== 'homeRun' ? ['caster', 'just_meet'] : calls[kind];
    const chosen = route && entry(...route);
    if (!chosen && !runs) return null;
    return speak([chosen || entry('caster', 'score')], kind === 'homeRun' ? 4 : 2);
  }

  function say(event, priority = 2, { awayWin = false } = {}) {
    const clip = awayWin ? choose((window.AUDIO?.caster?.[event] || []).filter(item =>
      !item.text?.includes('홈 팬')), 'caster:away-win', true) : entry('caster', event);
    return speak([clip], priority);
  }

  function storyLine(eventId, speaker, index, ordinal) {
    const track = window.AUDIO?.story?.[eventId]?.[speaker];
    const clip = Array.isArray(track) ? track.find(item => item?.line === index) || track[ordinal] : track;
    return speak([typeof clip === 'string' ? { src:clip } : clip], 3);
  }

  function umpire(event) {
    return speak([entry('ump', event)], 4);
  }

  function skillVoice(skill) {
    return speak([entry('skill', skill.id) || entry('caster', skill.kind)], 5);
  }

  function batterIntro(player, order) {
    const pa = window.AUDIO?.pa;
    const ordinal = (order % 9) + 1;
    const sourceId = player.voiceSource || player.id;
    const recordName = window.DATA?.players?.find(entry => entry.id === sourceId)?.name;
    if (!pa || (activeVoice && voicePriority > 1)) return;
    const clips = [
      choose(Array.isArray(pa.order) ? pa.order[ordinal - 1] : pa.order?.[ordinal], 'pa:order:' + ordinal),
      choose(pa.pos?.[player.pos], 'pa:pos:' + player.pos),
      recordName === player.name ? choose(pa.name?.[sourceId], 'pa:name:' + sourceId) : null
    ].filter(Boolean);
    if (speak(clips, 1)) return clips.map(clip => clip.text).filter(Boolean).join(' · ');
    return null;
  }

  function tone(from, to, length, level, type = 'sine', delay = 0) {
    const start = time + delay;
    const oscillator = context.createOscillator();
    const envelope = context.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(from, start);
    oscillator.frequency.exponentialRampToValueAtTime(to, start + length);
    envelope.gain.setValueAtTime(0.001, start);
    envelope.gain.exponentialRampToValueAtTime(level, start + Math.min(length * 0.18, 0.035));
    envelope.gain.exponentialRampToValueAtTime(0.001, start + length);
    oscillator.connect(envelope).connect(channel || output);
    oscillator.start(start);
    oscillator.stop(start + length + 0.01);
  }

  function burst(length, level, frequency, type = 'lowpass', delay = 0) {
    const start = time + delay;
    const source = context.createBufferSource();
    source.buffer = noise;
    source.loop = true;
    const filter = context.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = frequency;
    const envelope = context.createGain();
    envelope.gain.setValueAtTime(0.001, start);
    envelope.gain.linearRampToValueAtTime(level, start + Math.min(length * 0.16, 0.16));
    envelope.gain.exponentialRampToValueAtTime(0.001, start + length);
    source.connect(filter).connect(envelope).connect(channel || output);
    source.start(start);
    source.stop(start + length + 0.01);
  }

  function play(name, details = {}) {
    if (name === 'contact') {
      const { exitSpeed, distance, quality, travelTime } = details;
      // Use the ball's average travel speed when no exit speed or contact quality is available.
      let velocity = exitSpeed;
      if (velocity == null && quality == null && travelTime > 0 && Number.isFinite(distance)) {
        velocity = distance / travelTime * 3600;
      }
      const speed = velocity == null ? quality : Math.max(0, Math.min(1, (velocity - 70) / 110));
      let strength = (distance ?? 45) / 125;
      if (speed != null) strength = distance == null ? speed : speed * .7 + strength * .3;
      name = strength >= .74 ? 'hardHit' : strength >= .43 ? 'hit' : 'weakHit';
    }
    if (name === 'mitt') {
      if (details.dive) name = 'diveMitt';
      else if (Number.isFinite(details.fence) && details.distance >= details.fence - 8) name = 'wallMitt';
    }
    const lane = crowdEffects.has(name) ? 'crowd' : 'effects';
    if (document.hidden || !context || context.state !== 'running' || !levels[lane]) return;
    const rate = name === lastEffect ? (lastRate >= 1 ? .975 : 1.026) : 1;
    lastEffect = name;
    lastRate = rate;
    const key = sfxKeys[name];
    const pitch = rate * (impactPitch[name] ?? 1);
    let gain = impactGain[name] ?? .89;
    switch (name) {
      case 'crowd': gain *= crowdSide; break;
      case 'tension': gain = .46 * crowdSide; break;
      case 'derbyHomer': gain = Math.max(.48, Math.min(1, .48 + ((details.distance ?? 120) - 115) * .016)); break;
      case 'cutCheer': gain = 1; break;
      case 'derbyBeat': gain = details.urgency; break;
    }
    const fallback = () => synthetic(name, lane, gain, pitch);
    const clip = key && entry('sfx', key);
    if (!clip || !sample(clip, lane, gain, { rate: pitch, fallback })) fallback();
    else if (impactPitch[name]) synthetic(name, lane, gain * .28, pitch);
  }

  function synthetic(name, lane, gain, pitch) {
    if (document.hidden || context.state !== 'running') return;
    channel = lane === 'crowd' ? audience : output;
    time = context.currentTime;
    switch (name) {
      case 'hardHit':
        tone(212 * pitch, 75 * pitch, .11, .42 * gain, 'triangle');
        burst(.085, .41 * gain, 2800 * pitch, 'bandpass');
        break;
      case 'hit':
        tone(172 * pitch, 66 * pitch, .10, .38 * gain, 'triangle');
        burst(.082, .35 * gain, 1900 * pitch, 'bandpass');
        break;
      case 'weakHit':
        tone(134 * pitch, 57 * pitch, .071, .24 * gain, 'triangle');
        burst(.075, .30 * gain, 1400 * pitch, 'bandpass');
        break;
      case 'mitt':
        tone(94 * pitch, 52 * pitch, .10, .30 * gain, 'triangle');
        burst(.10, .24 * gain, 720 * pitch);
        break;
      case 'diveMitt':
        tone(81 * pitch, 43 * pitch, .11, .34 * gain, 'triangle');
        burst(.15, .3 * gain, 490 * pitch);
        break;
      case 'wallMitt':
        tone(110 * pitch, 55 * pitch, .14, .30 * gain, 'triangle');
        burst(.12, .26 * gain, 1150 * pitch, 'bandpass', .024);
        break;
      case 'dirt':
        burst(.16, .20, 530, 'lowpass');
        burst(.10, .13, 2150, 'bandpass', .025);
        break;
      case 'closeBeat':
        tone(91, 44, .14, .29, 'sine');
        tone(67, 37, .16, .18, 'sine', .16);
        break;
      case 'throw':
      case 'swing':
        burst(0.10, 0.18, 1000, 'bandpass');
        break;
      case 'fieldCheer':
      case 'crowd':
      case 'derbyHomer':
      case 'cutCheer':
        burst(1.6, .26 * gain, 860 * pitch, 'bandpass');
        burst(1.25, .19 * gain, 1750 * pitch, 'bandpass', .10);
        break;
      case 'groan':
      case 'tension':
        burst(1.52, .19 * gain, 990 * pitch, 'bandpass');
        tone(63 * pitch, 51 * pitch, .39, .09 * gain, 'triangle', .25);
        break;
      case 'victory':
      case 'homeRun':
        [392, 523.25, 659.25, 783.99].forEach((note, index) =>
          tone(note, note, index === 3 ? 0.52 : 0.23, 0.14, 'triangle', index * 0.12));
        tone(261.63, 261.63, 0.55, 0.18, 'triangle', 0.36);
        break;
      case 'fireworks':
        tone(90, 35, 0.30, 0.24, 'triangle');
        burst(0.27, 0.19, 1150, 'bandpass');
        break;
      case 'skill':
        tone(155, 520, 0.34, 0.21, 'sawtooth');
        tone(370, 1110, 0.27, 0.16, 'triangle', 0.09);
        burst(0.29, 0.13, 1550, 'bandpass');
        break;
      case 'meter':
        tone(450, 740, 0.12, 0.105, 'triangle');
        break;
      case 'replay':
        burst(.19, .23, 2400, 'bandpass');
        tone(360, 112, .15, .09, 'sine', .025);
        break;
      case 'cutBass':
        tone(82, 38, .19, .39, 'sine');
        break;
      case 'derbyBeat': {
        const urgency = gain;
        tone(73 + urgency * 13, 42, .14, .17 + urgency * .12);
        tone(63 + urgency * 9, 38, .12, .12 + urgency * .10, 'sine', .27 - urgency * .12);
        break;
      }
    }
  }

  function pitch(type) {
    if (document.hidden || !context || context.state !== 'running' || !levels.effects) return;
    if (sample(entry('sfx', 'pitch_' + type.toLowerCase()), 'effects')) return;
    channel = output;
    time = context.currentTime;
    const profile = {
      FB: [1140, 340, 0.12], SL: [875, 285, 0.18], CB: [720, 220, 0.24],
      CH: [650, 260, 0.20], FK: [910, 140, 0.24], SI: [890, 190, 0.17], CT: [1200, 470, 0.14],
      FT: [1040, 320, .14], SW: [790, 250, .21], KC: [750, 215, .22], SP: [960, 180, .17], KN: [580, 210, .26]
    }[type];
    if (!profile) return;
    const [from, to, length] = profile;
    tone(from, to, length, 0.07, 'triangle');
    burst(length, 0.10, Math.sqrt(from * to) * 1.9, 'bandpass');
  }

  function chant(id, { away = false, pressure = 0 } = {}) {
    if (document.hidden || !context || context.state !== 'running' || !levels.crowd) return;
    const { beats, drum } = window.Stadium?.cheerPattern(id) || { beats: [0, .30, .60], drum: 95 };
    const gain = (away ? .46 : 1) * (1 + pressure * .22);
    const tempo = 1 - pressure * .08;
    channel = audience;
    time = context.currentTime;
    beats.forEach((offset, index) => {
      const beat = offset * tempo;
      const note = drum + (index % 2) * 20;
      tone(note, note * .58, .13, gain * (index === 0 ? .19 : .12), 'triangle', beat);
      burst(.085, gain * .19, 2100, 'bandpass', beat + .035);
    });
    burst(.65 + pressure * .15, gain * .14, 970, 'bandpass', beats.at(-1) * tempo);
  }

  function score(track, fade = 500, resume = null) {
    if (musicTrack === track && !resume) return;
    clearTimeout(musicTimer);
    musicTrack = track;
    if (!track) {
      window.BGM?.stop({ fade });
      return;
    }
    window.BGM?.play(track, { fade });
    if (resume) {
      const duration = window.BGM?.tracks.find(item => item.name === track)?.durationSec || 0;
      musicTimer = setTimeout(() => score(resume), duration * 1000);
    }
  }

  function bed() {
    if (ambience || scene !== 'game' || document.hidden) return;
    const clip = sample(entry('sfx', 'crowd_ambience'), 'crowd',
      crowdSide * (.40 + crowdPressure * .14), { loop: true, done: () => {
        if (ambience === clip) ambience = null;
      } });
    ambience = clip;
  }

  function pauseSamples() {
    for (const clip of samples) {
      if (clip.player.paused && !clip.resumeOnReturn) continue;
      clip.resumeOnReturn = true;
      clip.player.pause();
    }
  }

  function resumeSamples() {
    for (const clip of samples) {
      if (!clip.resumeOnReturn) continue;
      clip.resumeOnReturn = false;
      clip.player.play().catch(() => {
        stopSample(clip);
        if (activeVoice === clip) stopVoice();
        if (ambience === clip) ambience = null;
      });
    }
    bed();
  }

  function visibility() {
    if (!context) return;
    if (document.hidden) {
      pauseSamples();
      if (context.state !== 'closed') context.suspend().then(() => {
        if (!document.hidden) unlock();
      }).catch(() => {});
    } else {
      unlock();
    }
  }

  function updateCrowd(game, audible = true, { park, home, newBatter = false, derby = false } = {}) {
    const scoringPosition = Number(Boolean(game.bases[1] || game.bases[2]));
    const pressure = derby ? 0 : scoringPosition + Number(game.strikes === 2) + Number(game.inning >= 9);
    const side = !derby && game.half === 'top' ? .46 : 1;
    const changed = pressure !== crowdPressure || side !== crowdSide;
    const rising = pressure > crowdPressure;
    if (changed) {
      crowdPressure = pressure;
      crowdSide = side;
      if (ambience) {
        ambience.gain = side * (.40 + pressure * .14);
        mixSample(ambience);
      }
    }
    if (audible && !derby && (newBatter || rising || changed && side === 1)) {
      if (park || home) chant(park || home, { away: side < 1, pressure });
      else if (rising) play('tension');
    }
    return scoringPosition + Number(game.inning >= game.innings);
  }

  function refreshDuck() {
    const next = cutTimer !== undefined ? .022 : replaying ? .26 : 1;
    if (next === crowdDuck) return;
    const attack = next < crowdDuck;
    crowdDuck = next;
    audience?.gain.setTargetAtTime(levels.crowd * next, context.currentTime, attack ? .008 : .045);
    for (const clip of samples) {
      if (clip.kind === 'crowd') mixSample(clip);
    }
  }

  function replay(active) {
    if (replaying === active) return;
    replaying = active;
    refreshDuck();
    if (active) play('replay');
  }

  function fieldCut() {
    if (!context || context.state !== 'running' || document.hidden || !(levels.crowd || levels.effects)) return;
    clearTimeout(cutTimer);
    cutTimer = setTimeout(() => {
      cutTimer = undefined;
      refreshDuck();
      play('cutCheer');
    }, CUT_QUIET_MS);
    refreshDuck();
    play('cutBass');
    if (!activeVoice) window.BGM?.duck(.12, CUT_QUIET_MS);
  }

  function derbyClock(remaining) {
    const seconds = Math.ceil(remaining);
    if (seconds === derbySecond) return;
    derbySecond = seconds;
    if (seconds >= 1 && seconds <= 10) play('derbyBeat', { urgency: (10 - seconds) / 9 });
  }

  function setScene(next) {
    const before = scene;
    scene = next;
    if (before !== next) {
      stopVoice();
      replaying = false;
      clearTimeout(cutTimer);
      cutTimer = undefined;
      derbySecond = undefined;
      refreshDuck();
    }
    if (scene !== 'game') {
      stopSample(ambience);
      ambience = null;
      crowdPressure = 0;
      crowdSide = 1;
    }
    if (scene === 'game') bed();
  }

  window.GameAudio = { unlock, setVolumes, setScene, play, pitch, chant, score, stopVoice, call, say, storyLine, umpire,
    skillVoice, batterIntro, updateCrowd, replay, fieldCut, derbyClock };
  for (const type of activationEvents) window.addEventListener(type, unlock, { capture: true, passive: true });
  document.addEventListener('visibilitychange', visibility);
})();
