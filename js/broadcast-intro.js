(function (root) {
  'use strict';

  const FULL_DURATION_MS = 7400;
  const QUICK_DURATION_MS = 3000;
  const BATTER_CARD_DURATION_MS = 1600;

  const ROUND_META = {
    KS:   { name: '한국시리즈',       bestOf: 7, winsNeeded: 4, goal: '우승' },
    PO:   { name: '플레이오프',       bestOf: 5, winsNeeded: 3, goal: '한국시리즈 진출' },
    SEMI: { name: '준플레이오프',     bestOf: 5, winsNeeded: 3, goal: '플레이오프 진출' },
    SPO:  { name: '준플레이오프',     bestOf: 5, winsNeeded: 3, goal: '플레이오프 진출' },
    WC:   { name: '와일드카드 결정전', bestOf: 2, winsNeeded: 2, goal: '준플레이오프 진출' }
  };

  const PITCH_NAMES = {
    FB: '직구',
    SL: '슬라이더',
    CB: '커브',
    CH: '체인지업',
    FK: '포크',
    SI: '싱커',
    CT: '커터'
  };

  const MAGIC_PITCH_NAMES = {
    mp_lightning_fb:      '번개 직구',
    mp_ghost_fork:        '유령 포크',
    mp_butterfly_knuckle: '나비 너클',
    mp_clone_ball:        '분신구',
    mp_gravity_curve:     '중력 커브',
    mp_reverse_slider:    '역회전 슬라이더',
    mp_phantom_zero:      '제로 미라지',
    mp_thunder_nova:      '천둥 노바'
  };

  const POS_KO = {
    P: '투수', C: '포수', '1B': '1루수', '2B': '2루수', '3B': '3루수',
    SS: '유격수', LF: '좌익수', CF: '중견수', RF: '우익수', DH: '지명타자'
  };

  const MOTIF_SCALES = [
    [0, 2, 4, 7, 9, 12, 14, 16],  // Major pentatonic
    [0, 4, 7, 11, 12, 14, 16, 19], // Bright major 7
    [0, 2, 5, 7, 9, 12, 14, 17],  // Sus / heroic
    [0, 3, 5, 7, 10, 12, 15, 17]  // Energetic minor pentatonic
  ];

  const MOTIF_CONTOURS = [
    [0, 2, 3, 5],
    [0, 1, 3, 4],
    [2, 3, 4, 6],
    [0, 3, 2, 5],
    [1, 3, 5, 4],
    [3, 2, 4, 5],
    [0, 2, 4, 7],
    [2, 1, 3, 5]
  ];

  const MOTIF_RHYTHMS = [
    [0.00, 0.14, 0.28, 0.44],
    [0.00, 0.16, 0.30, 0.46],
    [0.00, 0.12, 0.26, 0.42],
    [0.00, 0.15, 0.32, 0.48]
  ];

  const MOTIF_WAVES = ['triangle', 'sawtooth', 'square', 'triangle'];

  // =========================================================================
  // Pure helpers
  // =========================================================================

  function clamp(v, lo, hi) {
    return Math.max(lo, Math.min(hi, v));
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function hashStr(str) {
    let h = 2166136261 >>> 0;
    const s = String(str ?? '');
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619) >>> 0;
    }
    return h >>> 0;
  }

  function hexToRgb(hex) {
    if (!hex || typeof hex !== 'string') return [180, 200, 230];
    let h = hex.replace('#', '').trim();
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    const n = parseInt(h.slice(0, 6), 16);
    if (!Number.isFinite(n)) return [180, 200, 230];
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }

  function luminance(hex) {
    const [r, g, b] = hexToRgb(hex);
    return (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  }

  /**
   * Ensure a high-contrast accent color for text/borders on dark broadcast panels.
   */
  function readableAccent(colors, fallback) {
    const list = Array.isArray(colors) ? colors.filter(Boolean) : [];
    if (!list.length) return fallback || '#67e8f9';
    // Prefer brighter of secondary/primary; lift dark hues toward white for WCAG readability
    let best = list[1] || list[0];
    if (list[0] && luminance(list[0]) > luminance(best)) best = list[0];
    const lum = luminance(best);
    if (lum >= 0.48) return best;
    const [r, g, b] = hexToRgb(best);
    const lift = clamp((0.58 - lum) * 1.35, 0.35, 0.72);
    const nr = Math.round(r + (255 - r) * lift);
    const ng = Math.round(g + (255 - g) * lift);
    const nb = Math.round(b + (255 - b) * lift);
    return `rgb(${nr}, ${ng}, ${nb})`;
  }

  function escapeHtml(text) {
    return String(text ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function normalizeRoundKey(round) {
    if (!round) return '';
    const r = String(round).trim().toUpperCase();
    if (r === 'KOREAN_SERIES' || r === '한국시리즈') return 'KS';
    if (r === 'PLAYOFF' || r === '플레이오프') return 'PO';
    if (r === 'SEMI_PLAYOFF' || r === '준플레이오프') return 'SEMI';
    if (r === 'WILDCARD' || r === '와일드카드' || r === '와일드카드 결정전') return 'WC';
    return r;
  }

  function roundMeta(postseason) {
    if (!postseason || typeof postseason !== 'object') return null;
    const key = normalizeRoundKey(postseason.round || postseason.id);
    const base = ROUND_META[key] || {
      name: postseason.name || '포스트시즌',
      bestOf: 5,
      winsNeeded: 3,
      goal: '시리즈 승리'
    };
    const name = postseason.name || base.name;
    const winsNeeded = Number.isInteger(postseason.winsNeeded) && postseason.winsNeeded > 0
      ? postseason.winsNeeded
      : (Number.isInteger(postseason.bestOf) && postseason.bestOf > 0
        ? Math.ceil(postseason.bestOf / 2)
        : base.winsNeeded);
    return { key: key || 'PS', name, winsNeeded, goal: postseason.goal || base.goal };
  }

  /**
   * Pure: Format postseason series situation string.
   * Examples:
   *   { round: 'KS', homeWins: 3, awayWins: 2 } -> '3승 2패, 우승까지 1승'
   *   { round: 'PO', homeWins: 2, awayWins: 2 } -> '2승 2패, 최종전 · 한국시리즈 진출까지 1승'
   */
  function seriesText(postseason) {
    if (!postseason || typeof postseason !== 'object') return '';
    const meta = roundMeta(postseason);
    const rawHome = Number.isFinite(postseason.homeWins)
      ? postseason.homeWins
      : (Array.isArray(postseason.wins) && Number.isFinite(postseason.wins[0]) ? postseason.wins[0] : 0);
    const rawAway = Number.isFinite(postseason.awayWins)
      ? postseason.awayWins
      : (Array.isArray(postseason.wins) && Number.isFinite(postseason.wins[1]) ? postseason.wins[1] : 0);
    const h = Math.max(0, Math.floor(rawHome));
    const a = Math.max(0, Math.floor(rawAway));
    const hi = Math.max(h, a);
    const lo = Math.min(h, a);
    const remain = Math.max(0, meta.winsNeeded - hi);

    if (h === 0 && a === 0) {
      return `0승 0패, ${meta.name} 개막`;
    }
    if (remain === 0) {
      return `${hi}승 ${lo}패, ${meta.goal} 확정`;
    }
    if (h === a) {
      if (remain === 1) {
        return `${h}승 ${a}패, 최종전 · ${meta.goal}까지 1승`;
      }
      return `${h}승 ${a}패, 팽팽한 승부`;
    }
    return `${hi}승 ${lo}패, ${meta.goal}까지 ${remain}승`;
  }

  /**
   * Pure: Format starting lineup array into broadcast ticker text.
   */
  function lineupText(lineup) {
    if (!Array.isArray(lineup) || lineup.length === 0) return '';
    const items = [];
    for (let i = 0; i < lineup.length && items.length < 9; i++) {
      const entry = lineup[i];
      if (!entry) continue;
      if (typeof entry === 'string') {
        const name = entry.trim();
        if (!name) continue;
        items.push(`${items.length + 1} ${name}`);
      } else if (typeof entry === 'object') {
        const name = String(entry.name || '').trim();
        if (!name) continue;
        const pos = String(entry.pos || '').trim();
        items.push(pos ? `${items.length + 1} ${name}(${pos})` : `${items.length + 1} ${name}`);
      }
    }
    return items.join(' · ');
  }

  /**
   * Pure: Pick intro playback mode ('full' | 'quick' | 'off') from settings and first-game flag.
   */
  function pickMode(settings, isFirstGame) {
    if (settings && typeof settings === 'object') {
      if (settings.skipIntro === true) return 'off';
      const raw = settings.introMode !== undefined
        ? settings.introMode
        : (settings.broadcastIntro !== undefined ? settings.broadcastIntro : settings.intro);
      if (raw === false || raw === 'off' || raw === 'none') return 'off';
      if (raw === 'full') return 'full';
      if (raw === 'quick' || raw === 'fast') return 'quick';
    }
    return isFirstGame ? 'full' : 'quick';
  }

  /**
   * Pure: Deterministic 4-note musical motif spec for a teamId.
   */
  function motifNotes(teamId) {
    const h1 = hashStr(String(teamId || 'star'));
    const h2 = hashStr(String(teamId || 'star') + ':motif:v1');
    const scale = MOTIF_SCALES[h1 % MOTIF_SCALES.length];
    const contour = MOTIF_CONTOURS[(h1 >>> 3) % MOTIF_CONTOURS.length];
    const rhythm = MOTIF_RHYTHMS[(h2 >>> 2) % MOTIF_RHYTHMS.length];
    const wave = MOTIF_WAVES[(h2 >>> 5) % MOTIF_WAVES.length];
    // Root MIDI between C4 (60) and G4 (67) so melodies sit brightly in stadium fanfare register
    const rootMidi = 60 + ((h1 >>> 7) % 8);
    const shift = (h2 >>> 9) % 2;

    return contour.map((deg, idx) => {
      const degreeIdx = clamp(deg + (idx === 3 ? shift : 0), 0, scale.length - 1);
      const midi = rootMidi + scale[degreeIdx];
      const freq = Math.round(440 * Math.pow(2, (midi - 69) / 12) * 100) / 100;
      const duration = idx === 3 ? 0.30 : 0.135;
      return {
        midi,
        freq,
        delay: rhythm[idx],
        duration,
        type: idx === 3 ? 'triangle' : wave,
        gain: idx === 3 ? 0.92 : (idx === 0 ? 0.85 : 0.72)
      };
    });
  }

  function resolveWeather(weather) {
    const raw = String(weather || '맑음').trim().toLowerCase();
    if (raw === 'rain' || raw === 'drizzle' || raw === '가랑비' || raw === '비') {
      return { code: 'rain', label: '가랑비', isRain: true };
    }
    if (raw === 'cloudy' || raw === 'overcast' || raw === '흐림' || raw === '구름') {
      return { code: 'cloudy', label: '흐림', isRain: false };
    }
    return { code: 'clear', label: '맑음', isRain: false };
  }

  function resolveDaypart(daypart) {
    const raw = String(daypart || 'night').trim().toLowerCase();
    if (raw === 'day' || raw === '낮') return { code: 'day', label: '낮 경기' };
    if (raw === 'dusk' || raw === 'evening' || raw === '저녁') return { code: 'dusk', label: '저녁 경기' };
    return { code: 'night', label: '야간 경기' };
  }

  function formatNumber(n) {
    const num = Math.round(Number(n) || 0);
    return num.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }

  function resolveStadiumInfo(info) {
    const safe = info && typeof info === 'object' ? info : {};
    const home = safe.home || {};
    const city = (safe.stadium && typeof safe.stadium === 'object' && safe.stadium.city)
      || home.city
      || '마구';
    let name;
    let capacity = null;
    let id = home.id || 'allstar';

    if (safe.stadium && typeof safe.stadium === 'object') {
      name = String(safe.stadium.name || '').trim() || `${city} 구장`;
      if (Number.isFinite(safe.stadium.capacity) && safe.stadium.capacity > 0) {
        capacity = Math.round(safe.stadium.capacity);
      }
      if (safe.stadium.id) id = safe.stadium.id;
    } else if (typeof safe.stadium === 'string' && safe.stadium.trim()) {
      name = safe.stadium.trim();
    } else {
      name = `${city} 구장`;
    }

    const weather = resolveWeather(safe.weather);
    const daypart = resolveDaypart(safe.daypart);
    const isPostseason = Boolean(safe.postseason);

    let attendance = Number.isFinite(safe.attendance) && safe.attendance > 0
      ? Math.round(safe.attendance)
      : null;
    if (attendance === null && capacity) {
      if (isPostseason) {
        attendance = capacity;
      } else {
        const seed = hashStr(`${id}:${safe.away?.id || ''}:${weather.code}:${daypart.code}`);
        const ratio = weather.isRain ? (0.64 + (seed % 18) * 0.01) : (0.78 + (seed % 19) * 0.01);
        attendance = Math.min(capacity, Math.round((capacity * ratio) / 10) * 10);
      }
    }

    let attendanceText = '';
    if (attendance && capacity) {
      attendanceText = attendance >= capacity
        ? `만석 ${formatNumber(capacity)}명`
        : `관중 ${formatNumber(attendance)} / ${formatNumber(capacity)}명`;
    } else if (attendance) {
      attendanceText = `관중 ${formatNumber(attendance)}명`;
    } else if (capacity) {
      attendanceText = `수용 ${formatNumber(capacity)}명`;
    } else {
      attendanceText = isPostseason ? '전석 매진' : '만원 관중';
    }

    return {
      id,
      name,
      city,
      capacity,
      attendance,
      attendanceText,
      weatherCode: weather.code,
      weatherLabel: weather.label,
      isRain: weather.isRain,
      daypartCode: daypart.code,
      daypartLabel: daypart.label
    };
  }

  function lookupSkillName(skillId) {
    if (!skillId) return null;
    const catalog = root.DATA && Array.isArray(root.DATA.skills) ? root.DATA.skills : null;
    if (catalog) {
      const found = catalog.find(s => s && s.id === skillId);
      if (found && found.name) return found.name;
    }
    return MAGIC_PITCH_NAMES[skillId] || null;
  }

  function deriveEra(starter) {
    if (!starter || typeof starter !== 'object') return 3.45;
    if (Number.isFinite(starter.era)) return starter.era;
    if (Number.isFinite(starter.seasonStats?.era)) return starter.seasonStats.era;
    if (Number.isFinite(starter.season?.era)) return starter.season.era;
    const st = starter.stats || {};
    const stuff = Number.isFinite(st.stuff) ? st.stuff : 72;
    const control = Number.isFinite(st.control) ? st.control : 72;
    const velo = Number.isFinite(st.velo) ? st.velo : 146;
    const score = (stuff * 0.45 + control * 0.40 + (velo - 130) * 0.55);
    const est = clamp(5.85 - (score - 50) * 0.085, 1.85, 5.40);
    return Math.round(est * 100) / 100;
  }

  function formatPitcherSummary(starter) {
    if (!starter || typeof starter !== 'object') {
      return {
        name: '미정',
        hand: '우완',
        eraText: 'ERA -.--',
        eraValue: '-.--',
        recordText: '',
        signatureLabel: '주무기',
        signatureName: '직구',
        isMagicPitch: false,
        veloText: '',
        portrait: ''
      };
    }
    const name = String(starter.name || '선발 투수');
    const hand = starter.throws === 'L' ? '좌완' : '우완';
    const eraNum = deriveEra(starter);
    const eraValue = eraNum.toFixed(2);
    const eraText = `평균자책점 ${eraValue}`;

    let recordText = '';
    if (typeof starter.record === 'string' && starter.record.trim()) {
      recordText = starter.record.trim();
    } else if (Number.isFinite(starter.wins) && Number.isFinite(starter.losses)) {
      recordText = `${starter.wins}승 ${starter.losses}패`;
    } else if (Number.isFinite(starter.seasonStats?.wins) && Number.isFinite(starter.seasonStats?.losses)) {
      recordText = `${starter.seasonStats.wins}승 ${starter.seasonStats.losses}패`;
    }

    const skills = Array.isArray(starter.skills) ? starter.skills : [];
    const magicId = skills.find(id => typeof id === 'string' && id.startsWith('mp_'));
    let signatureLabel = '주무기';
    let signatureName = '직구';
    let isMagicPitch = false;

    if (magicId) {
      signatureLabel = '대표 마구';
      signatureName = lookupSkillName(magicId) || magicId;
      isMagicPitch = true;
    } else if (Array.isArray(starter.pitches) && starter.pitches.length) {
      const sorted = starter.pitches.slice().sort((a, b) => {
        const diff = (b.lv || 0) - (a.lv || 0);
        if (diff !== 0) return diff;
        return (a.type === 'FB' ? 1 : 0) - (b.type === 'FB' ? 1 : 0);
      });
      const best = sorted[0];
      const pName = (root.DATA?.pitchTypes?.[best.type]?.name) || PITCH_NAMES[best.type] || best.type;
      signatureName = best.lv ? `${pName} Lv.${best.lv}` : pName;
    }

    const velo = starter.stats?.velo;
    const veloText = Number.isFinite(velo) ? `${Math.round(velo)}km/h` : '';

    return {
      name,
      hand,
      eraText,
      eraValue,
      recordText,
      signatureLabel,
      signatureName,
      isMagicPitch,
      veloText,
      portrait: starter.portrait || ''
    };
  }

  function formatTeamRecord(rec) {
    if (!rec) return '';
    if (typeof rec === 'string') return rec.trim();
    if (typeof rec === 'object') {
      const w = Number.isFinite(rec.wins) ? rec.wins : null;
      const l = Number.isFinite(rec.losses) ? rec.losses : null;
      const d = Number.isFinite(rec.draws) && rec.draws > 0 ? rec.draws : 0;
      const parts = [];
      if (w !== null && l !== null) {
        parts.push(d > 0 ? `${w}승 ${d}무 ${l}패` : `${w}승 ${l}패`);
      }
      if (Number.isFinite(rec.rank) && rec.rank > 0) {
        parts.push(`${rec.rank}위`);
      }
      if (typeof rec.streak === 'string' && rec.streak.trim()) {
        parts.push(rec.streak.trim());
      }
      return parts.join(' · ');
    }
    return '';
  }

  function formatHeadToHead(records, home, away) {
    if (!records || typeof records !== 'object') return '';
    const h2h = records.h2h ?? records.headToHead ?? records.versus;
    if (!h2h) return '';
    if (typeof h2h === 'string') return h2h.trim();
    if (typeof h2h === 'object') {
      const aw = Number.isFinite(h2h.awayWins) ? h2h.awayWins : (Number.isFinite(h2h.away) ? h2h.away : 0);
      const hw = Number.isFinite(h2h.homeWins) ? h2h.homeWins : (Number.isFinite(h2h.home) ? h2h.home : 0);
      const d = Number.isFinite(h2h.draws) && h2h.draws > 0 ? h2h.draws : 0;
      const awayShort = away?.short || away?.name || '원정';
      const homeShort = home?.short || home?.name || '홈';
      const core = d > 0 ? `${aw}승 ${d}무 ${hw}패` : `${awayShort} ${aw} : ${hw} ${homeShort}`;
      return `상대 전적 ${core}`;
    }
    return '';
  }

  function formatBatterStats(stats) {
    const s = stats && typeof stats === 'object' ? stats : {};
    let avgNum = Number.isFinite(s.avg) ? s.avg : null;
    if (avgNum === null && Number.isFinite(s.hits) && Number.isFinite(s.ab) && s.ab > 0) {
      avgNum = s.hits / s.ab;
    }
    let avgText = '.000';
    if (avgNum !== null) {
      const clamped = clamp(avgNum, 0, 1);
      avgText = clamped >= 1 ? '1.000' : clamped.toFixed(3).replace(/^0/, '');
    }
    const hr = Number.isFinite(s.hr) ? Math.max(0, Math.round(s.hr))
      : (Number.isFinite(s.homeRuns) ? Math.max(0, Math.round(s.homeRuns)) : 0);
    const rbi = Number.isFinite(s.rbi) ? Math.max(0, Math.round(s.rbi)) : null;
    const ops = Number.isFinite(s.ops) ? clamp(s.ops, 0, 5).toFixed(3) : null;
    return {
      avgText,
      hr,
      hrText: `${hr}홈런`,
      rbiText: rbi !== null ? `${rbi}타점` : '',
      opsText: ops !== null ? `OPS ${ops}` : ''
    };
  }

  function resolveCasterKey(postseason, manifest) {
    const caster = manifest && manifest.caster ? manifest.caster : null;
    if (!caster || typeof caster !== 'object') return null;
    const isPS = Boolean(postseason);
    const rKey = isPS ? normalizeRoundKey(postseason.round || postseason.id) : '';
    const candidates = isPS
      ? (rKey === 'KS'
        ? ['intro_ks', 'ks_start', 'intro', 'game_start']
        : ['intro_ps', 'intro_ks', 'ks_start', 'intro', 'game_start'])
      : ['intro', 'game_start'];
    for (let i = 0; i < candidates.length; i++) {
      const key = candidates[i];
      if (caster[key]) return key;
    }
    return null;
  }

  // =========================================================================
  // Web Audio — 4-note Team Motif
  // =========================================================================

  let motifCtx = null;

  function resolveEffectsVolume(opts) {
    if (opts && Number.isFinite(opts.volume)) return clamp(opts.volume, 0, 1);
    if (typeof window !== 'undefined') {
      if (typeof window.GameAudio?.getVolumes === 'function') {
        const v = window.GameAudio.getVolumes();
        if (v && Number.isFinite(v.effects)) return clamp(v.effects, 0, 1);
      }
      const stateVol = window.__game?.getState?.()?.settings?.volume;
      if (Number.isFinite(stateVol)) return clamp(stateVol, 0, 1);
      if (typeof window.GameSave?.loadSettings === 'function') {
        const saved = window.GameSave.loadSettings();
        if (saved && Number.isFinite(saved.volume)) return clamp(saved.volume, 0, 1);
      }
    }
    return 0.55;
  }

  function motif(teamId, opts) {
    const notes = motifNotes(teamId);
    if (typeof window === 'undefined' || typeof document === 'undefined') return notes;
    if (document.hidden) return notes;
    const vol = resolveEffectsVolume(opts);
    if (vol <= 0) return notes;
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) return notes;

    try {
      if (!motifCtx || motifCtx.state === 'closed') {
        motifCtx = new AudioCtor();
      }
      const scheduleNotes = () => {
        if (!motifCtx || motifCtx.state !== 'running' || document.hidden) return;
        const now = motifCtx.currentTime + 0.015;
        const master = motifCtx.createGain();
        const filter = motifCtx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(2400, now);
        master.gain.setValueAtTime(vol * 0.22, now);
        filter.connect(master);
        master.connect(motifCtx.destination);

        notes.forEach((n, idx) => {
          const osc = motifCtx.createOscillator();
          const env = motifCtx.createGain();
          const start = now + n.delay;
          const end = start + n.duration;
          osc.type = n.type;
          osc.frequency.setValueAtTime(n.freq, start);
          env.gain.setValueAtTime(0.0008, start);
          env.gain.exponentialRampToValueAtTime(n.gain, start + 0.018);
          env.gain.exponentialRampToValueAtTime(0.0008, end);
          osc.connect(env);
          env.connect(filter);
          osc.start(start);
          osc.stop(end + 0.02);

          // Add subtle fifth harmony on the final resolving note
          if (idx === notes.length - 1) {
            const harm = motifCtx.createOscillator();
            const hEnv = motifCtx.createGain();
            harm.type = 'triangle';
            harm.frequency.setValueAtTime(n.freq * 1.498, start);
            hEnv.gain.setValueAtTime(0.0008, start);
            hEnv.gain.exponentialRampToValueAtTime(n.gain * 0.36, start + 0.024);
            hEnv.gain.exponentialRampToValueAtTime(0.0008, end + 0.04);
            harm.connect(hEnv);
            hEnv.connect(filter);
            harm.start(start);
            harm.stop(end + 0.06);
          }
        });
      };

      if (motifCtx.state === 'running') {
        scheduleNotes();
      } else {
        motifCtx.resume().then(scheduleNotes).catch(() => {});
      }
    } catch (_) {
      // Ignore audio errors cleanly (headless / autoplay policy)
    }
    return notes;
  }

  // =========================================================================
  // Canvas Rendering (Stadium Flyover + Fallback + Postseason Fireworks)
  // =========================================================================

  function drawFallbackFlyover(ctx, w, h, progress, stadiumInfo, homeColors, t) {
    const p = clamp(progress, 0, 1);
    const ease = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
    const dp = stadiumInfo.daypartCode;
    const primary = (homeColors && homeColors[0]) || '#2563eb';
    const accent = (homeColors && homeColors[1]) || '#ffd24c';

    // Sky gradient
    const sky = ctx.createLinearGradient(0, 0, 0, h * 0.7);
    if (dp === 'day') {
      sky.addColorStop(0, '#1357a6');
      sky.addColorStop(0.55, '#4da1e8');
      sky.addColorStop(1, '#c6e8ff');
    } else if (dp === 'dusk') {
      sky.addColorStop(0, '#191438');
      sky.addColorStop(0.48, '#7a2f56');
      sky.addColorStop(0.85, '#e87a42');
      sky.addColorStop(1, '#ffd089');
    } else {
      sky.addColorStop(0, '#040814');
      sky.addColorStop(0.55, '#0b1834');
      sky.addColorStop(1, '#182f59');
    }
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);

    // Night stars
    if (dp === 'night') {
      ctx.fillStyle = 'rgba(225, 240, 255, 0.55)';
      for (let i = 0; i < 36; i++) {
        const sx = ((hashStr('sx' + i) % 1000) / 1000) * w;
        const sy = ((hashStr('sy' + i) % 1000) / 1000) * h * 0.42;
        const tw = 0.4 + 0.6 * Math.abs(Math.sin(t * 2 + i));
        ctx.globalAlpha = tw * 0.65;
        ctx.fillRect(sx, sy, 2, 2);
      }
      ctx.globalAlpha = 1;
    }

    // Horizon descends slightly as camera swoops toward home plate
    const horizonY = lerp(h * 0.34, h * 0.48, ease);

    // Stadium outer bowl silhouette
    const zoom = lerp(0.78, 1.18, ease);
    ctx.save();
    ctx.translate(w * 0.5, horizonY + h * 0.16);
    ctx.scale(zoom, zoom);

    // Light towers & beams
    const towerXs = [-w * 0.34, -w * 0.16, w * 0.16, w * 0.34];
    towerXs.forEach((tx, idx) => {
      const ty = -h * 0.25;
      ctx.fillStyle = '#1e2c48';
      ctx.fillRect(tx - 4, ty, 8, h * 0.22);
      ctx.fillStyle = dp === 'day' ? '#e2e8f0' : '#fff7d6';
      ctx.fillRect(tx - 16, ty - 6, 32, 10);
      if (dp !== 'day') {
        const beam = ctx.createRadialGradient(tx, ty, 4, tx, ty + h * 0.12, h * 0.42);
        beam.addColorStop(0, 'rgba(220, 242, 255, 0.28)');
        beam.addColorStop(1, 'rgba(220, 242, 255, 0)');
        ctx.fillStyle = beam;
        ctx.beginPath();
        ctx.moveTo(tx - 18, ty + 4);
        ctx.lineTo(tx + 18, ty + 4);
        ctx.lineTo(tx + (idx < 2 ? 170 : 60), h * 0.4);
        ctx.lineTo(tx + (idx < 2 ? -60 : -170), h * 0.4);
        ctx.closePath();
        ctx.fill();
      }
    });

    // Grandstand crescent
    ctx.beginPath();
    ctx.ellipse(0, h * 0.04, w * 0.48, h * 0.24, 0, Math.PI, Math.PI * 2);
    ctx.fillStyle = dp === 'day' ? '#1c2b4a' : '#0c162b';
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = primary;
    ctx.stroke();

    // Inner deck ribbon
    ctx.beginPath();
    ctx.ellipse(0, h * 0.07, w * 0.42, h * 0.17, 0, Math.PI, Math.PI * 2);
    ctx.strokeStyle = accent;
    ctx.lineWidth = 3;
    ctx.stroke();

    // Outfield grass bowl
    ctx.beginPath();
    ctx.ellipse(0, h * 0.18, w * 0.44, h * 0.26, 0, 0, Math.PI * 2);
    const grass = ctx.createLinearGradient(0, -h * 0.06, 0, h * 0.42);
    grass.addColorStop(0, dp === 'day' ? '#2c8f4b' : '#1b5e36');
    grass.addColorStop(1, dp === 'day' ? '#3cb35e' : '#247545');
    ctx.fillStyle = grass;
    ctx.fill();

    // Grass mowing stripes
    ctx.save();
    ctx.clip();
    ctx.fillStyle = 'rgba(255,255,255,0.06)';
    for (let sx = -w * 0.46; sx < w * 0.46; sx += 36) {
      ctx.fillRect(sx, -h * 0.1, 18, h * 0.6);
    }
    ctx.restore();

    // Infield dirt diamond
    ctx.beginPath();
    ctx.moveTo(0, h * 0.04);
    ctx.lineTo(w * 0.13, h * 0.17);
    ctx.lineTo(0, h * 0.31);
    ctx.lineTo(-w * 0.13, h * 0.17);
    ctx.closePath();
    ctx.fillStyle = dp === 'day' ? '#c58855' : '#96613b';
    ctx.fill();

    // Inner grass diamond
    ctx.beginPath();
    ctx.moveTo(0, h * 0.08);
    ctx.lineTo(w * 0.085, h * 0.17);
    ctx.lineTo(0, h * 0.26);
    ctx.lineTo(-w * 0.085, h * 0.17);
    ctx.closePath();
    ctx.fillStyle = dp === 'day' ? '#36a656' : '#216e3f';
    ctx.fill();

    // Pitcher's mound & foul lines
    ctx.beginPath();
    ctx.arc(0, h * 0.17, 7, 0, Math.PI * 2);
    ctx.fillStyle = '#c58855';
    ctx.fill();

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.72)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, h * 0.30);
    ctx.lineTo(-w * 0.34, -h * 0.02);
    ctx.moveTo(0, h * 0.30);
    ctx.lineTo(w * 0.34, -h * 0.02);
    ctx.stroke();

    ctx.restore();

    // Drizzle particles if raining
    if (stadiumInfo.isRain) {
      ctx.save();
      ctx.strokeStyle = 'rgba(186, 224, 255, 0.36)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      for (let i = 0; i < 70; i++) {
        const rx = ((hashStr('rx' + i) % 1000) / 1000 * w + t * 140) % w;
        const ry = ((hashStr('ry' + i) % 1000) / 1000 * h + t * 520) % h;
        ctx.moveTo(rx, ry);
        ctx.lineTo(rx - 4, ry + 16);
      }
      ctx.stroke();
      ctx.restore();
    }

    // Subtle cinematic vignette
    const vig = ctx.createRadialGradient(w * 0.5, h * 0.5, w * 0.2, w * 0.5, h * 0.5, w * 0.65);
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, 'rgba(4, 9, 20, 0.45)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, w, h);
  }

  /**
   * Deterministic time-based golden fireworks for postseason mode.
   * Works cleanly both in 60fps real-time playback and frozen-frame captures.
   */
  function drawFireworks(ctx, w, h, elapsedSec, teamColors, lowSpec) {
    if (lowSpec) return;
    const palette = [
      '#ffe580', '#ffd24c', '#fff4cc',
      (teamColors && teamColors[0]) || '#ff6b4a',
      (teamColors && teamColors[1]) || '#38e8ff'
    ];
    const bursts = [
      { cx: 0.15, cy: 0.21, period: 1.85, offset: 0.25, count: 24, rMax: 92 },
      { cx: 0.85, cy: 0.19, period: 1.95, offset: 0.85, count: 24, rMax: 96 },
      { cx: 0.34, cy: 0.15, period: 2.05, offset: 1.30, count: 26, rMax: 88 },
      { cx: 0.66, cy: 0.16, period: 1.75, offset: 0.55, count: 26, rMax: 94 },
      { cx: 0.22, cy: 0.31, period: 2.15, offset: 1.65, count: 20, rMax: 78 },
      { cx: 0.78, cy: 0.30, period: 1.90, offset: 1.10, count: 20, rMax: 82 }
    ];

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    bursts.forEach((b, bIdx) => {
      const cycle = (elapsedSec + b.offset) % b.period;
      const life = cycle / 1.45;
      if (life < 0 || life > 1) return;

      const x0 = b.cx * w;
      const y0 = b.cy * h;
      const expand = 1 - Math.pow(1 - life, 2.4);
      const alpha = life < 0.18 ? life / 0.18 : Math.pow(1 - (life - 0.18) / 0.82, 1.4);
      const color = palette[bIdx % palette.length];
      const scale = Math.min(w, h) / 720;

      // Central glow flash
      if (life < 0.32) {
        const g = ctx.createRadialGradient(x0, y0, 1, x0, y0, 36 * scale);
        g.addColorStop(0, `rgba(255, 246, 204, ${(alpha * 0.75).toFixed(3)})`);
        g.addColorStop(1, 'rgba(255, 210, 76, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(x0, y0, 36 * scale, 0, Math.PI * 2);
        ctx.fill();
      }

      // Sparks
      for (let i = 0; i < b.count; i++) {
        const ang = (Math.PI * 2 * i) / b.count + (bIdx * 0.27);
        const jitter = 0.72 + ((hashStr(`fw:${bIdx}:${i}`) % 40) / 100);
        const dist = b.rMax * scale * expand * jitter;
        const gravity = 26 * scale * life * life;
        const px = x0 + Math.cos(ang) * dist;
        const py = y0 + Math.sin(ang) * dist + gravity;
        const tailDist = Math.max(0, dist - 14 * scale * (1 - life * 0.5));
        const tx = x0 + Math.cos(ang) * tailDist;
        const ty = y0 + Math.sin(ang) * tailDist + gravity * 0.7;

        ctx.strokeStyle = i % 3 === 0 ? '#fff9db' : color;
        ctx.globalAlpha = clamp(alpha * 0.85, 0, 1);
        ctx.lineWidth = Math.max(1.2, 2.2 * scale * (1 - life * 0.4));
        ctx.beginPath();
        ctx.moveTo(tx, ty);
        ctx.lineTo(px, py);
        ctx.stroke();

        ctx.fillStyle = '#ffffff';
        ctx.globalAlpha = clamp(alpha, 0, 1);
        ctx.beginPath();
        ctx.arc(px, py, Math.max(1.2, 2.4 * scale * (1 - life * 0.5)), 0, Math.PI * 2);
        ctx.fill();
      }
    });

    ctx.restore();
  }

  function weatherSvg(code) {
    if (code === 'rain') {
      return '<svg viewBox="0 0 20 20" aria-hidden="true"><path fill="currentColor" d="M5.5 11.5h9a3 3 0 0 0 .4-5.97A4.5 4.5 0 0 0 6.3 4.8 3.2 3.2 0 0 0 5.5 11.5z"/><path stroke="currentColor" stroke-width="1.7" stroke-linecap="round" d="M6.5 14l-1 3m4.5-3l-1 3m4.5-3l-1 3"/></svg>';
    }
    if (code === 'cloudy') {
      return '<svg viewBox="0 0 20 20" aria-hidden="true"><path fill="currentColor" d="M5.5 14.5h9.2a3.3 3.3 0 0 0 .5-6.56A4.8 4.8 0 0 0 6 7.1a3.6 3.6 0 0 0-.5 7.4z"/></svg>';
    }
    return '<svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="4" fill="currentColor"/><path stroke="currentColor" stroke-width="1.7" stroke-linecap="round" d="M10 2.5v2m0 11v2M2.5 10h2m11 0h2M4.7 4.7l1.4 1.4m7.8 7.8l1.4 1.4M15.3 4.7l-1.4 1.4M6.1 13.9l-1.4 1.4"/></svg>';
  }

  function resolveAssetUrl(relPath, assetBase) {
    if (!relPath) return '';
    if (!assetBase || /^(https?:|data:|\/|\.\.\/)/.test(relPath)) return relPath;
    return assetBase + relPath;
  }

  // =========================================================================
  // Active Intro Playback — BroadcastIntro.play(...)
  // =========================================================================

  let activeSession = null;

  function stop() {
    if (activeSession && typeof activeSession.finish === 'function') {
      activeSession.finish(true);
    }
  }

  function buildTeamEmblemHtml(team, side, assetBase) {
    const short = escapeHtml(team?.short || team?.name?.slice(0, 2) || (side === 'home' ? '홈' : '원정'));
    const logo = resolveAssetUrl(team?.logo, assetBase);
    if (logo) {
      return `<img class="bi-emblem-img" src="${escapeHtml(logo)}" alt="${escapeHtml(team?.name || short)}" onerror="this.style.display='none';this.nextElementSibling.style.display='grid'">`
        + `<span class="bi-emblem-fallback" style="display:none">${short}</span>`;
    }
    return `<span class="bi-emblem-fallback">${short}</span>`;
  }

  function buildPitcherHtml(summary, team, side, assetBase) {
    const colorA = team?.colors?.[0] || (side === 'home' ? '#0284c7' : '#e8452c');
    const colorB = readableAccent(team?.colors, side === 'home' ? '#67e8f9' : '#ffd24c');
    const portraitUrl = resolveAssetUrl(summary.portrait, assetBase);
    const initial = escapeHtml(summary.name.slice(0, 1));
    const portraitMarkup = portraitUrl
      ? `<img class="bi-pitcher-img" src="${escapeHtml(portraitUrl)}" alt="${escapeHtml(summary.name)}" onerror="this.style.display='none';this.nextElementSibling.style.display='grid'"><span class="bi-pitcher-fallback" style="display:none">${initial}</span>`
      : `<span class="bi-pitcher-fallback">${initial}</span>`;

    return `
      <div class="bi-pitcher-card bi-pitcher-${side}" style="--bi-t1:${escapeHtml(colorA)};--bi-t2:${escapeHtml(colorB)}">
        <div class="bi-pitcher-avatar">${portraitMarkup}</div>
        <div class="bi-pitcher-meta">
          <div class="bi-pitcher-head">
            <span class="bi-pitcher-role">${side === 'away' ? 'AWAY 선발' : 'HOME 선발'}</span>
            <span class="bi-pitcher-hand">${escapeHtml(summary.hand)}${summary.veloText ? ' · ' + escapeHtml(summary.veloText) : ''}</span>
          </div>
          <div class="bi-pitcher-name">${escapeHtml(summary.name)}</div>
          <div class="bi-pitcher-stats">
            <span class="bi-pitcher-era"><b>ERA</b> ${escapeHtml(summary.eraValue)}</span>
            ${summary.recordText ? `<span class="bi-pitcher-rec">${escapeHtml(summary.recordText)}</span>` : ''}
            <span class="bi-pitcher-pitch ${summary.isMagicPitch ? 'is-magic' : ''}">
              <small>${escapeHtml(summary.signatureLabel)}</small>
              <strong>${escapeHtml(summary.signatureName)}</strong>
            </span>
          </div>
        </div>
      </div>`;
  }

  function play(container, info, options) {
    const opts = options && typeof options === 'object' ? options : {};
    const mode = opts.mode || 'full';
    const onDone = typeof opts.onDone === 'function' ? opts.onDone : null;

    if (mode === 'off' || typeof document === 'undefined' || !container) {
      const payload = { skipped: false, mode: mode === 'off' ? 'off' : mode, durationMs: 0 };
      if (onDone) onDone(payload);
      return Promise.resolve(payload);
    }

    // Cancel any previous intro running
    if (activeSession) activeSession.finish(true);

    const safeInfo = info && typeof info === 'object' ? info : {};
    const away = safeInfo.away || { id: 'away', name: '원정 팀', short: '원정', city: '원정', colors: ['#ef4444', '#fde047'] };
    const home = safeInfo.home || { id: 'home', name: '홈 팀', short: '홈', city: '서울', colors: ['#0284c7', '#67e8f9'] };
    const postseason = safeInfo.postseason || null;
    const isPostseason = Boolean(postseason);
    const pMeta = roundMeta(postseason);
    const seriesStatus = isPostseason ? seriesText(postseason) : '';
    const stadiumInfo = resolveStadiumInfo(safeInfo);
    const awayStarter = formatPitcherSummary(safeInfo.awayStarter);
    const homeStarter = formatPitcherSummary(safeInfo.homeStarter);
    const awayRecord = formatTeamRecord(safeInfo.records?.away);
    const homeRecord = formatTeamRecord(safeInfo.records?.home);
    const h2hText = formatHeadToHead(safeInfo.records, home, away);

    const awayLineup = safeInfo.awayLineup || safeInfo.lineups?.away || away.lineup || [];
    const homeLineup = safeInfo.homeLineup || safeInfo.lineups?.home || home.lineup || [];
    const awayLineupStr = lineupText(awayLineup);
    const homeLineupStr = lineupText(homeLineup);
    const assetBase = typeof opts.assetBase === 'string' ? opts.assetBase : '';
    const lowSpec = Boolean(opts.lowSpec);
    const isQuick = mode === 'quick';
    const totalMs = Number.isFinite(opts.durationMs) && opts.durationMs > 0
      ? opts.durationMs
      : (isQuick ? QUICK_DURATION_MS : FULL_DURATION_MS);
    const freezeAtMs = Number.isFinite(opts.freezeAtMs) ? clamp(opts.freezeAtMs, 0, totalMs) : null;

    const awayC1 = away.colors?.[0] || '#ef4444';
    const awayC2 = readableAccent(away.colors, '#fde047');
    const homeC1 = home.colors?.[0] || '#0284c7';
    const homeC2 = readableAccent(home.colors, '#67e8f9');

    // Ensure container can host positioned overlay cleanly
    const prevPosition = container.style.position;
    let restoredPosition = false;
    if (container !== document.body && typeof window.getComputedStyle === 'function') {
      const cs = window.getComputedStyle(container);
      if (cs && cs.position === 'static') {
        container.style.position = 'relative';
        restoredPosition = true;
      }
    }

    const overlay = document.createElement('div');
    overlay.className = [
      'bi-overlay',
      isQuick ? 'bi-mode-quick' : 'bi-mode-full',
      isPostseason ? 'bi-postseason' : '',
      lowSpec ? 'bi-low-spec' : '',
      container === document.body ? 'bi-fixed' : 'bi-contained'
    ].filter(Boolean).join(' ');
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-label', `${away.name} 대 ${home.name} 경기 방송 인트로`);
    overlay.style.setProperty('--bi-away-a', awayC1);
    overlay.style.setProperty('--bi-away-b', awayC2);
    overlay.style.setProperty('--bi-home-a', homeC1);
    overlay.style.setProperty('--bi-home-b', homeC2);

    const liveLabel = isPostseason
      ? `${pMeta.name}${postseason.game ? ' ' + postseason.game + '차전' : ''}`
      : '마구 리그 생중계';

    const tickerBlocks = [];
    if (awayLineupStr) {
      tickerBlocks.push(`<span class="bi-ticker-team" style="--bi-tc:${escapeHtml(awayC1)}">${escapeHtml(away.short || away.name)}</span><span class="bi-ticker-names">${escapeHtml(awayLineupStr)}</span>`);
    }
    if (homeLineupStr) {
      tickerBlocks.push(`<span class="bi-ticker-team" style="--bi-tc:${escapeHtml(homeC1)}">${escapeHtml(home.short || home.name)}</span><span class="bi-ticker-names">${escapeHtml(homeLineupStr)}</span>`);
    }
    const tickerInner = tickerBlocks.length
      ? tickerBlocks.join('<span class="bi-ticker-sep">◆</span>')
      : `<span class="bi-ticker-names">${escapeHtml(away.name)} VS ${escapeHtml(home.name)} · 곧 1회 초 경기가 시작됩니다</span>`;

    overlay.innerHTML = `
      <canvas class="bi-canvas" aria-hidden="true"></canvas>
      <div class="bi-scrim" aria-hidden="true"></div>
      <div class="bi-beams" aria-hidden="true"></div>
      ${isPostseason ? '<canvas class="bi-fx-canvas" aria-hidden="true"></canvas>' : ''}

      <div class="bi-topbar">
        <div class="bi-live-bug">
          <span class="bi-live-dot" aria-hidden="true"></span>
          <span class="bi-live-tag">${isPostseason ? 'POSTSEASON' : 'LIVE'}</span>
          <span class="bi-live-title">${escapeHtml(liveLabel)}</span>
        </div>
        <button type="button" class="bi-skip-btn" aria-label="인트로 넘기기">
          <span>넘기기</span>
          <kbd>SPACE</kbd>
        </button>
      </div>

      ${isPostseason && seriesStatus ? `
        <div class="bi-series-banner">
          <span class="bi-series-crown" aria-hidden="true">★</span>
          <span class="bi-series-round">${escapeHtml(pMeta.name)}</span>
          <span class="bi-series-divider" aria-hidden="true">|</span>
          <strong class="bi-series-status">${escapeHtml(seriesStatus)}</strong>
        </div>
      ` : ''}

      <section class="bi-stage bi-stage-flyover" aria-label="구장 안내">
        <div class="bi-stadium-card">
          <div class="bi-stadium-kicker">${escapeHtml(stadiumInfo.city)} · ${escapeHtml(stadiumInfo.daypartLabel)}</div>
          <h2 class="bi-stadium-name">${escapeHtml(stadiumInfo.name)}</h2>
          <div class="bi-stadium-pills">
            <span class="bi-pill bi-pill-weather">
              ${weatherSvg(stadiumInfo.weatherCode)}
              <span>${escapeHtml(stadiumInfo.weatherLabel)}</span>
            </span>
            <span class="bi-pill bi-pill-crowd">${escapeHtml(stadiumInfo.attendanceText)}</span>
            ${isPostseason && seriesStatus ? `<span class="bi-pill bi-pill-gold">${escapeHtml(seriesStatus)}</span>` : ''}
          </div>
        </div>
      </section>

      <section class="bi-stage bi-stage-matchup" aria-label="매치업 카드">
        <div class="bi-clash-row">
          <div class="bi-team-side bi-team-away">
            <div class="bi-emblem-wrap">${buildTeamEmblemHtml(away, 'away', assetBase)}</div>
            <div class="bi-team-copy">
              <span class="bi-team-tag">AWAY</span>
              <strong class="bi-team-name">${escapeHtml(away.name)}</strong>
              ${awayRecord ? `<span class="bi-team-rec">${escapeHtml(awayRecord)}</span>` : ''}
            </div>
          </div>

          <div class="bi-vs-core" aria-hidden="true">
            <div class="bi-vs-shock"></div>
            <div class="bi-vs-flash"></div>
            <div class="bi-vs-badge">VS</div>
            ${h2hText ? `<div class="bi-h2h-chip">${escapeHtml(h2hText)}</div>` : ''}
          </div>

          <div class="bi-team-side bi-team-home">
            <div class="bi-emblem-wrap">${buildTeamEmblemHtml(home, 'home', assetBase)}</div>
            <div class="bi-team-copy">
              <span class="bi-team-tag">HOME</span>
              <strong class="bi-team-name">${escapeHtml(home.name)}</strong>
              ${homeRecord ? `<span class="bi-team-rec">${escapeHtml(homeRecord)}</span>` : ''}
            </div>
          </div>
        </div>

        <div class="bi-pitcher-duel">
          <div class="bi-duel-label">STARTING PITCHERS · 선발 투수 맞대결</div>
          <div class="bi-duel-grid">
            ${buildPitcherHtml(awayStarter, away, 'away', assetBase)}
            ${buildPitcherHtml(homeStarter, home, 'home', assetBase)}
          </div>
        </div>
      </section>

      <section class="bi-stage bi-stage-lineup" aria-label="선발 라인업">
        <div class="bi-playball-callout">
          <span class="bi-playball-sub">${escapeHtml(stadiumInfo.name)} · ${escapeHtml(stadiumInfo.weatherLabel)}</span>
          <strong class="bi-playball-title">${isPostseason ? escapeHtml(pMeta.name) + ' PLAY BALL!' : 'PLAY BALL!'}</strong>
        </div>
        <div class="bi-ticker-bar">
          <div class="bi-ticker-badge">선발 라인업</div>
          <div class="bi-ticker-viewport">
            <div class="bi-ticker-track">
              <span class="bi-ticker-seg">${tickerInner}</span>
              <span class="bi-ticker-seg" aria-hidden="true">${tickerInner}</span>
            </div>
          </div>
        </div>
      </section>

      <div class="bi-progress-rail" aria-hidden="true"><div class="bi-progress-fill"></div></div>
    `;

    container.appendChild(overlay);

    const canvas = overlay.querySelector('.bi-canvas');
    const ctx = canvas.getContext('2d');
    const fxCanvas = overlay.querySelector('.bi-fx-canvas');
    const fxCtx = fxCanvas ? fxCanvas.getContext('2d') : null;
    const progressFill = overlay.querySelector('.bi-progress-fill');
    const skipBtn = overlay.querySelector('.bi-skip-btn');
    const tickerTrack = overlay.querySelector('.bi-ticker-track');

    function syncCanvasSize() {
      const rect = overlay.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, lowSpec ? 1 : 2);
      const cw = Math.max(320, Math.round(rect.width || window.innerWidth || 960));
      const ch = Math.max(200, Math.round(rect.height || window.innerHeight || 540));
      const pw = Math.round(cw * dpr);
      const ph = Math.round(ch * dpr);
      if (canvas.width !== pw || canvas.height !== ph) {
        canvas.width = pw;
        canvas.height = ph;
      }
      if (fxCanvas && (fxCanvas.width !== pw || fxCanvas.height !== ph)) {
        fxCanvas.width = pw;
        fxCanvas.height = ph;
      }
      return { cw, ch, dpr };
    }

    function applyPhase(elapsedMs) {
      const progress = clamp(elapsedMs / totalMs, 0, 1);
      if (progressFill) {
        progressFill.style.transform = `scaleX(${progress.toFixed(4)})`;
      }

      let phase;
      let flyProgress;
      if (isQuick) {
        phase = elapsedMs >= totalMs - 280 ? 'outro' : 'matchup';
        flyProgress = 0.86 + progress * 0.14;
      } else {
        if (elapsedMs < 2400) {
          phase = 'flyover';
          flyProgress = clamp(elapsedMs / 2500, 0, 0.92);
        } else if (elapsedMs < 5250) {
          phase = 'matchup';
          flyProgress = lerp(0.92, 1.0, clamp((elapsedMs - 2400) / 1400, 0, 1));
        } else if (elapsedMs < totalMs - 260) {
          phase = 'lineup';
          flyProgress = 1.0;
        } else {
          phase = 'outro';
          flyProgress = 1.0;
        }
      }

      overlay.dataset.phase = phase;
      if (phase === 'matchup' && (isQuick ? elapsedMs >= 260 : elapsedMs >= 2720)) {
        overlay.classList.add('bi-clashed');
      } else if (phase === 'flyover') {
        overlay.classList.remove('bi-clashed');
      }

      if (tickerTrack && phase === 'lineup') {
        const tickerT = clamp((elapsedMs - 5250) / Math.max(1, (totalMs - 5250)), 0, 1);
        tickerTrack.style.transform = `translate3d(${(-tickerT * 38).toFixed(2)}%, 0, 0)`;
      }

      // Draw stadium flyover (aspect-preserving cover fit so mobile portrait stays crisp)
      if (ctx) {
        const { cw, ch, dpr } = syncCanvasSize();
        const sec = elapsedMs / 1000;
        ctx.save();
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        const stadiumApi = root.Stadium;
        if (stadiumApi && typeof stadiumApi.drawFlyover === 'function') {
          const stadiumArg = safeInfo.stadium?.id || home.id || 'allstar';
          // Preserve 16:9 stadium proportions with cover-fit on tall/narrow viewports
          const refW = 960;
          const refH = 540;
          const scale = Math.max(cw / refW, ch / refH);
          const drawW = refW * scale;
          const drawH = refH * scale;
          const ox = (cw - drawW) * 0.5;
          const oy = (ch - drawH) * 0.5;
          ctx.translate(ox, oy);
          stadiumApi.drawFlyover(ctx, drawW, drawH, stadiumArg, {
            daypart: stadiumInfo.daypartCode,
            rain: stadiumInfo.isRain,
            lowSpec,
            t: sec,
            progress: flyProgress
          });
        } else {
          drawFallbackFlyover(ctx, cw, ch, flyProgress, stadiumInfo, home.colors, sec);
        }
        ctx.restore();

        if (isPostseason && fxCtx) {
          fxCtx.save();
          fxCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
          fxCtx.clearRect(0, 0, cw, ch);
          drawFireworks(fxCtx, cw, ch, sec, [homeC1, awayC1], lowSpec);
          fxCtx.restore();
        }
      }
    }

    // Audio hooks (caster voice + motif + postseason fireworks SFX)
    if (freezeAtMs === null && !opts.silent) {
      const casterKey = resolveCasterKey(postseason, root.AUDIO);
      if (casterKey && typeof root.GameAudio?.say === 'function') {
        try { root.GameAudio.say(casterKey, 3); } catch (_) { /* ignore */ }
      }
      if (isPostseason && typeof root.GameAudio?.play === 'function') {
        try { root.GameAudio.play('fireworks'); } catch (_) { /* ignore */ }
      }
      if (home.id && !opts.skipMotif) {
        motif(home.id);
      }
    }

    return new Promise(resolve => {
      let done = false;
      let rafId = 0;
      const startTime = typeof performance !== 'undefined' ? performance.now() : Date.now();

      function cleanup() {
        if (rafId) cancelAnimationFrame(rafId);
        window.removeEventListener('keydown', onKeyDown, true);
        window.removeEventListener('resize', onResize);
        overlay.removeEventListener('pointerdown', onPointerDown);
        skipBtn.removeEventListener('click', onSkipClick);
        if (overlay.parentNode) overlay.parentNode.removeChild(overlay);
        if (restoredPosition) container.style.position = prevPosition;
        if (activeSession && activeSession.overlay === overlay) {
          activeSession = null;
        }
      }

      function finish(skipped) {
        if (done) return;
        done = true;
        const elapsed = Math.round((typeof performance !== 'undefined' ? performance.now() : Date.now()) - startTime);
        cleanup();
        if (onDone) onDone({ skipped: Boolean(skipped), mode, durationMs: elapsed });
        resolve({ skipped: Boolean(skipped), mode, durationMs: elapsed });
      }

      function onSkipClick(e) {
        e.stopPropagation();
        finish(true);
      }

      function onPointerDown(e) {
        if (e.target && e.target.closest('.bi-skip-btn')) {
          finish(true);
          return;
        }
        const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
        if (now - startTime < 120) return;
        finish(true);
      }

      function onKeyDown(e) {
        if (e.key === 'Escape' || e.key === ' ' || e.key === 'Spacebar' || e.code === 'Space') {
          e.preventDefault();
          e.stopPropagation();
          finish(true);
        }
      }

      function onResize() {
        if (freezeAtMs !== null) applyPhase(freezeAtMs);
      }

      skipBtn.addEventListener('click', onSkipClick);
      overlay.addEventListener('pointerdown', onPointerDown);
      window.addEventListener('keydown', onKeyDown, true);
      window.addEventListener('resize', onResize);

      activeSession = { overlay, finish };

      if (freezeAtMs !== null) {
        overlay.classList.add('bi-frozen');
        applyPhase(freezeAtMs);
        // Resolve immediately for snapshot harness? No — keep mounted until stop() or skip,
        // unless opts.autoResolveFrozen is true.
        if (opts.autoResolveFrozen) {
          resolve({ skipped: false, mode, durationMs: freezeAtMs, frozen: true, stop: () => finish(true) });
        }
        return;
      }

      function tick(now) {
        if (done) return;
        const elapsed = now - startTime;
        if (elapsed >= totalMs) {
          finish(false);
          return;
        }
        applyPhase(elapsed);
        rafId = requestAnimationFrame(tick);
      }

      applyPhase(0);
      rafId = requestAnimationFrame(tick);
    });
  }

  // =========================================================================
  // First At-Bat Batter Card — BroadcastIntro.batterCard(container, player, stats)
  // =========================================================================

  let activeBatterCard = null;

  function batterCard(container, player, stats, options) {
    const opts = options && typeof options === 'object' ? options : {};
    const durationMs = Number.isFinite(opts.durationMs) && opts.durationMs > 0
      ? opts.durationMs
      : BATTER_CARD_DURATION_MS;
    const freeze = Boolean(opts.freeze);

    if (typeof document === 'undefined' || !container || !player) {
      return Promise.resolve({ shown: false });
    }

    if (activeBatterCard && typeof activeBatterCard.close === 'function') {
      activeBatterCard.close();
    }

    const teams = root.DATA && Array.isArray(root.DATA.teams) ? root.DATA.teams : [];
    const team = opts.team || teams.find(t => t.id === player.team) || null;
    const c1 = team?.colors?.[0] || '#0284c7';
    const c2 = readableAccent(team?.colors, '#67e8f9');
    const assetBase = typeof opts.assetBase === 'string' ? opts.assetBase : '';
    const formatted = formatBatterStats(stats || player.seasonStats || player.season);
    const posLabel = player.pos ? (POS_KO[player.pos] || player.pos) : '';
    const batsLabel = player.bats === 'L' ? '좌타' : (player.bats === 'S' ? '스위치' : '우타');
    const orderPrefix = Number.isInteger(opts.order) ? `${opts.order}번 타자 · ` : '첫 타석 · ';
    const portraitUrl = resolveAssetUrl(player.portrait, assetBase);
    const logoUrl = resolveAssetUrl(team?.logo, assetBase);

    const card = document.createElement('aside');
    card.className = 'bi-batter-card' + (freeze ? ' bi-batter-frozen' : '');
    card.setAttribute('role', 'status');
    card.setAttribute('aria-live', 'polite');
    card.style.setProperty('--bi-t1', c1);
    card.style.setProperty('--bi-t2', c2);

    card.innerHTML = `
      <div class="bi-bc-accent" aria-hidden="true"></div>
      <div class="bi-bc-portrait">
        ${portraitUrl
          ? `<img src="${escapeHtml(portraitUrl)}" alt="${escapeHtml(player.name)}" onerror="this.style.display='none';this.nextElementSibling.style.display='grid'"><span class="bi-bc-fallback" style="display:none">${escapeHtml(String(player.name || '?').slice(0, 1))}</span>`
          : `<span class="bi-bc-fallback">${escapeHtml(String(player.name || '?').slice(0, 1))}</span>`}
      </div>
      <div class="bi-bc-body">
        <div class="bi-bc-kicker">
          ${logoUrl ? `<img class="bi-bc-logo" src="${escapeHtml(logoUrl)}" alt="" onerror="this.style.display='none'">` : ''}
          <span>${escapeHtml(orderPrefix)}${escapeHtml(posLabel || batsLabel)}</span>
          ${posLabel ? `<span class="bi-bc-hand">${escapeHtml(batsLabel)}</span>` : ''}
        </div>
        <div class="bi-bc-name">${escapeHtml(player.name || '타자')}</div>
      </div>
      <div class="bi-bc-metrics">
        <div class="bi-bc-metric">
          <small>타율</small>
          <strong>${escapeHtml(formatted.avgText)}</strong>
        </div>
        <div class="bi-bc-metric bi-bc-metric-hr">
          <small>홈런</small>
          <strong>${escapeHtml(String(formatted.hr))}</strong>
        </div>
        ${formatted.rbiText ? `
          <div class="bi-bc-metric bi-bc-metric-extra">
            <small>타점</small>
            <strong>${escapeHtml(formatted.rbiText.replace('타점', ''))}</strong>
          </div>
        ` : ''}
      </div>
    `;

    // Ensure non-static container if not body
    const prevPosition = container.style.position;
    let restoredPosition = false;
    if (container !== document.body && typeof window.getComputedStyle === 'function') {
      const cs = window.getComputedStyle(container);
      if (cs && cs.position === 'static') {
        container.style.position = 'relative';
        restoredPosition = true;
      }
    }

    container.appendChild(card);

    if (!freeze && !opts.silent && opts.playMotif !== false && player.team) {
      motif(player.team);
    }

    return new Promise(resolve => {
      let closed = false;
      let fadeTimer = 0;
      let doneTimer = 0;

      function close() {
        if (closed) return;
        closed = true;
        clearTimeout(fadeTimer);
        clearTimeout(doneTimer);
        if (card.parentNode) card.parentNode.removeChild(card);
        if (restoredPosition) container.style.position = prevPosition;
        if (activeBatterCard && activeBatterCard.card === card) activeBatterCard = null;
        resolve({ shown: true, durationMs });
      }

      activeBatterCard = { card, close };

      if (freeze) {
        card.classList.add('is-visible');
        resolve({ shown: true, frozen: true, close });
        return;
      }

      requestAnimationFrame(() => {
        if (!closed) card.classList.add('is-visible');
      });

      fadeTimer = setTimeout(() => {
        if (!closed) card.classList.add('is-leaving');
      }, Math.max(200, durationMs - 240));

      doneTimer = setTimeout(close, durationMs);
    });
  }

  const BroadcastIntro = {
    play,
    stop,
    batterCard,
    motif,
    // Pure functions
    seriesText,
    lineupText,
    pickMode,
    motifNotes,
    resolveStadiumInfo,
    formatPitcherSummary,
    formatTeamRecord,
    formatHeadToHead,
    formatBatterStats,
    resolveCasterKey,
    // Constants
    FULL_DURATION_MS,
    QUICK_DURATION_MS,
    BATTER_CARD_DURATION_MS
  };

  root.BroadcastIntro = BroadcastIntro;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = BroadcastIntro;
  }
})(typeof window !== 'undefined' ? window : globalThis);
