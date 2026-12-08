(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    let Challenge = null;
    try { Challenge = require('./challenge'); } catch (_) { /* optional */ }
    module.exports = factory(Challenge);
  } else {
    root.Daily = factory(root.Challenge || null);
  }
})(typeof globalThis !== 'undefined' ? globalThis : window, function (Challenge) {
  'use strict';

  const STORAGE_KEY = 'magu-league:v1:daily';
  const WEEKLY_REWARD_STARS = 5;
  const WEEKLY_TITLE = '주간 MVP';
  const STREAK_MILESTONES = [3, 7];

  const FALLBACK_MAGIC_PITCHES = [
    { id: 'mp_lightning_fb', name: '번개 직구', fx: 'lightning', desc: '초강속 섬광 직구' },
    { id: 'mp_ghost_fork', name: '유령 포크', fx: 'ghost', desc: '사라졌다 떨어지는 포크' },
    { id: 'mp_butterfly_knuckle', name: '나비 너클', fx: 'butterfly', desc: '예측 불가 무회전 너클' },
    { id: 'mp_clone_ball', name: '분신구', fx: 'clone', desc: '세 개로 갈라지는 환혹구' },
    { id: 'mp_gravity_curve', name: '중력 커브', fx: 'gravity', desc: '급낙하 수직 커브' },
    { id: 'mp_reverse_slider', name: '역회전 슬라이더', fx: 'reverse', desc: '반대로 휘는 슬라이더' },
    { id: 'mp_phantom_zero', name: '제로 미라지', fx: 'ghost', desc: '궁극의 유령구' },
    { id: 'mp_thunder_nova', name: '천둥 노바', fx: 'lightning', desc: '전설의 낙뢰 강속구' }
  ];

  const MAGIC_CONDITIONS = [
    { key: 'magic_k', event: 'magicStrikeout', target: 3, label: name => `「${name}」로 삼진 3개 달성 (3이닝 빠른 대결)` },
    { key: 'magic_use', event: 'magicPitch', target: 4, label: name => `「${name}」 4회 발동하며 경기 완주 (3이닝)` },
    { key: 'magic_shutout', event: 'magicScorelessInning', target: 2, label: name => `「${name}」 장착 후 무실점 이닝 2회 (3이닝)` },
    { key: 'magic_whiff', event: 'magicWhiff', target: 5, label: name => `「${name}」로 헛스윙 5회 유도 (3이닝)` }
  ];

  const DAILY_MISSIONS = [
    { key: 'hr2', event: 'homeRun', target: 2, rewardStars: 2, title: '오늘의 장타포', desc: '아무 모드에서 홈런 2개 달성' },
    { key: 'great1', event: 'greatPlay', target: 1, rewardStars: 2, title: '오늘의 명수비', desc: '직접 수비에서 호수비 1회 성공' },
    { key: 'steal2', event: 'steal', target: 2, rewardStars: 2, title: '오늘의 대도', desc: '아무 모드에서 도루 2회 성공' },
    { key: 'story1', event: 'storyWeek', target: 1, rewardStars: 1, title: '오늘의 청춘 일지', desc: '이야기 모드 1주 진행 완료' },
    { key: 'k5', event: 'strikeout', target: 5, rewardStars: 2, title: '오늘의 닥터K', desc: '아무 모드에서 삼진 5개 기록' },
    { key: 'just3', event: 'justMeet', target: 3, rewardStars: 1, title: '오늘의 정타 감각', desc: '저스트 미트 타격 3회 달성' },
    { key: 'win1', event: 'gameWin', target: 1, rewardStars: 1, title: '오늘의 승리', desc: '아무 모드에서 1승 거두기' },
    { key: 'derby5', event: 'derbyHomeRun', target: 5, rewardStars: 2, title: '오늘의 더비 워밍업', desc: '홈런 더비에서 홈런 5개 치기' },
    { key: 'hit4', event: 'hit', target: 4, rewardStars: 1, title: '오늘의 안타 행진', desc: '아무 모드에서 안타 4개 기록' }
  ];

  const WEEKLY_GOAL_POOL = [
    { id: 'wk_hr10', event: 'homeRun', target: 10, label: '이번 주 홈런 10개 달성' },
    { id: 'wk_mgr5', event: 'managerWin', target: 5, label: '감독 모드 5승 거두기' },
    { id: 'wk_story8', event: 'storyEvent', target: 8, label: '이야기 이벤트 8개 완료' },
    { id: 'wk_derby15', event: 'derbyHomeRun', target: 15, label: '홈런 더비 합산 15홈런' },
    { id: 'wk_chal3', event: 'challengeClear', target: 3, label: '도전 시나리오 3개 클리어' },
    { id: 'wk_k25', event: 'strikeout', target: 25, label: '투구 삼진 누적 25개 기록' },
    { id: 'wk_steal6', event: 'steal', target: 6, label: '도루 6회 성공하기' },
    { id: 'wk_great4', event: 'greatPlay', target: 4, label: '호수비 4회 성공하기' },
    { id: 'wk_quick4', event: 'quickWin', target: 4, label: '빠른 대결 4승 달성' },
    { id: 'wk_hits25', event: 'hit', target: 25, label: '누적 안타 25개 기록' }
  ];

  const WEEKDAYS_KO = ['일', '월', '화', '수', '목', '금', '토'];

  // ---- Deterministic hashing & PRNG ----

  function seedFromKey(str) {
    let h = 2166136261 >>> 0;
    const s = String(str);
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619) >>> 0;
    }
    return h >>> 0;
  }

  function createRng(seed) {
    let a = (seed >>> 0) || 1;
    return function () {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function pick(rng, list) {
    return list[Math.floor(rng() * list.length) % list.length];
  }

  function pickUnique(rng, list, count) {
    const pool = list.slice();
    const out = [];
    const n = Math.min(count, pool.length);
    for (let i = 0; i < n; i++) {
      const idx = Math.floor(rng() * pool.length) % pool.length;
      out.push(pool.splice(idx, 1)[0]);
    }
    return out;
  }

  // ---- Local Date & ISO Week Keys (Monday-based ISO 8601) ----

  function isValidDateKey(str) {
    return typeof str === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(str);
  }

  function isValidWeekKey(str) {
    return typeof str === 'string' && /^\d{4}-W\d{2}$/.test(str);
  }

  function localDateKey(input) {
    if (isValidDateKey(input)) return input;
    if (input === undefined && typeof globalThis !== 'undefined') {
      if (isValidDateKey(globalThis.__dailyDate)) return globalThis.__dailyDate;
      try {
        const search = globalThis.location && globalThis.location.search;
        if (search) {
          const override = new URLSearchParams(search).get('dailyDate');
          if (isValidDateKey(override)) return override;
        }
      } catch (_) { /* ignore */ }
    }
    const d = input instanceof Date ? input : (typeof input === 'number' ? new Date(input) : new Date());
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  function parseDateKey(dateKey) {
    const key = localDateKey(dateKey);
    const [y, m, d] = key.split('-').map(Number);
    return new Date(y, m - 1, d);
  }

  function shiftDateKey(dateKey, deltaDays) {
    const d = parseDateKey(dateKey);
    d.setDate(d.getDate() + deltaDays);
    return localDateKey(d);
  }

  function daysBetween(olderKey, newerKey) {
    const a = parseDateKey(olderKey);
    const b = parseDateKey(newerKey);
    const utcA = Date.UTC(a.getFullYear(), a.getMonth(), a.getDate());
    const utcB = Date.UTC(b.getFullYear(), b.getMonth(), b.getDate());
    return Math.round((utcB - utcA) / 86400000);
  }

  function isoWeekKey(input) {
    if (isValidWeekKey(input)) return input;
    const d = isValidDateKey(input)
      ? parseDateKey(input)
      : (input instanceof Date ? new Date(input.getFullYear(), input.getMonth(), input.getDate()) : new Date());
    // Convert to UTC midnight to avoid DST skew
    const utc = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
    const dayNum = utc.getUTCDay() || 7; // Monday=1 .. Sunday=7
    utc.setUTCDate(utc.getUTCDate() + 4 - dayNum); // nearest Thursday determines ISO year
    const isoYear = utc.getUTCFullYear();
    const yearStart = new Date(Date.UTC(isoYear, 0, 1));
    const weekNo = Math.ceil((((utc - yearStart) / 86400000) + 1) / 7);
    return `${isoYear}-W${String(weekNo).padStart(2, '0')}`;
  }

  function last7Days(dateKey) {
    const today = localDateKey(dateKey);
    const out = [];
    for (let offset = -6; offset <= 0; offset++) {
      const k = shiftDateKey(today, offset);
      const dt = parseDateKey(k);
      out.push({
        dateKey: k,
        day: dt.getDate(),
        month: dt.getMonth() + 1,
        weekday: WEEKDAYS_KO[dt.getDay()],
        isToday: offset === 0
      });
    }
    return out;
  }

  // ---- Scenario Variant Adapter (reads js/challenge.js without modifying it) ----

  function getChallengeModule(data) {
    return (data && data.challenge) || Challenge || (typeof globalThis !== 'undefined' && globalThis.Challenge) || null;
  }

  function adaptChallenge(baseScenario, seed, data) {
    const ch = getChallengeModule(data);
    // Future hook: if js/challenge.js later exports `variant(base, seed, data)`, prefer it automatically!
    if (ch && typeof ch.variant === 'function') {
      return ch.variant(baseScenario, seed, data);
    }

    const rng = createRng(seed ^ 0x5f3759df);
    const base = baseScenario || {
      id: 'ch_01',
      tier: 0,
      title: '오늘의 클러치 승부',
      mode: 'bat',
      difficulty: 2,
      setup: {
        away: 'wave', home: 'flame', inning: 9, half: 'bottom',
        scores: [3, 3], outs: 1, balls: 1, strikes: 1, mask: 4,
        batterId: 'p120', pitcherId: 'p153', userSide: 1
      },
      endCondition: 'half',
      goals: [
        { label: '1득점 이상 승리', rule: 'win' },
        { label: '안타로 득점', rule: 'win walkHit' },
        { label: '장타로 마무리', rule: 'win walkXbh' }
      ]
    };

    const s = Object.assign({}, base.setup);
    const isAttackMode = ['bat', 'run', 'tactics'].includes(base.mode);

    // Mutate inning (7~9) while keeping end-game walkoff rules sensible
    const inningsPool = base.endCondition === 'game' ? [7, 8, 9] : [6, 7, 8, 9];
    const newInning = pick(rng, inningsPool);

    // Mutate score differential realistically for the scenario mode
    const baseScore = 1 + Math.floor(rng() * 5); // 1..5
    let awayScore = baseScore;
    let homeScore = baseScore;
    if (isAttackMode) {
      const deficit = Math.floor(rng() * 3); // 0, 1, or 2 runs behind
      if (s.userSide === 1) {
        awayScore = baseScore + deficit;
        homeScore = baseScore;
      } else {
        awayScore = baseScore;
        homeScore = baseScore + deficit;
      }
    } else {
      const lead = Math.floor(rng() * 2); // tied or +1 run lead
      if (s.userSide === 1) {
        awayScore = baseScore;
        homeScore = baseScore + lead;
      } else {
        awayScore = baseScore + lead;
        homeScore = baseScore;
      }
    }

    // Mutate outs (0..2) and runners mask (0..7; preserve non-zero if base had runners/steal)
    const newOuts = Math.floor(rng() * 3);
    const needsRunners = base.mode === 'run' || (s.mask > 0 && rng() < 0.75);
    const newMask = needsRunners ? (1 + Math.floor(rng() * 7)) : Math.floor(rng() * 8);

    // Mutate opposing pitcher from same opposing club in data.players if available
    let newPitcherId = s.pitcherId;
    const players = (data && Array.isArray(data.players) && data.players) ||
      (typeof globalThis !== 'undefined' && globalThis.DATA && globalThis.DATA.players) || [];
    const battingSide = s.half === 'top' ? 0 : 1;
    const pitchTeam = battingSide === 0 ? s.home : s.away;
    const clubPitchers = players.filter(p => p.team === pitchTeam && p.role === 'pitcher');
    if (clubPitchers.length) {
      const chosen = pick(rng, clubPitchers);
      newPitcherId = chosen.id;
    }

    const mutatedSetup = Object.assign({}, s, {
      inning: newInning,
      scores: [awayScore, homeScore],
      outs: newOuts,
      mask: newMask,
      pitcherId: newPitcherId,
      balls: Math.floor(rng() * 3),
      strikes: Math.floor(rng() * 3)
    });

    // Build human-readable summary string
    const baseLabels = [];
    if (newMask & 1) baseLabels.push('1');
    if (newMask & 2) baseLabels.push('2');
    if (newMask & 4) baseLabels.push('3');
    const runnersText = baseLabels.length === 3 ? '만루' : (baseLabels.length ? baseLabels.join('·') + '루' : '주자 없음');
    const pitcherObj = players.find(p => p.id === newPitcherId);
    const halfText = mutatedSetup.half === 'top' ? '초' : '말';
    const outsText = newOuts === 0 ? '무사' : `${newOuts}사`;

    return {
      id: `daily_${base.id}_${seed >>> 0}`,
      baseId: base.id,
      variant: true,
      tier: base.tier,
      title: `오늘의 상황극 · ${base.title}`,
      baseTitle: base.title,
      mode: base.mode,
      difficulty: base.difficulty,
      setup: mutatedSetup,
      endCondition: base.endCondition,
      goals: base.goals.map(g => Object.assign({}, g)),
      summary: `${newInning}회${halfText} ${outsText} ${runnersText} · ${awayScore}:${homeScore}` +
        (pitcherObj ? ` · 상대 투수 ${pitcherObj.name}` : '')
    };
  }

  // ---- Deterministic Daily (3) & Weekly (5) Generation ----

  function forDate(dateInput, data) {
    const dateKey = localDateKey(dateInput);
    const seed = seedFromKey('daily:' + dateKey);
    const rng = createRng(seed);
    const ch = getChallengeModule(data);

    // ① 오늘의 상황극
    const scenarios = (ch && Array.isArray(ch.scenarios) && ch.scenarios.length) ? ch.scenarios : [null];
    const baseScenario = pick(rng, scenarios);
    const scenario = adaptChallenge(baseScenario, seedFromKey('daily-sit:' + dateKey), data);

    const situationChallenge = {
      id: 'situation',
      kind: 'situation',
      order: 1,
      title: '오늘의 상황극',
      subtitle: scenario.baseTitle || scenario.title,
      desc: scenario.summary,
      scenario,
      target: 1,
      maxStars: 3,
      rewardStars: 2, // default when cleared; actual stars 1~3 from evaluation
      unlimitedRetry: true,
      cta: '상황극 도전'
    };

    // ② 오늘의 마구
    const allSkills = (data && Array.isArray(data.skills) && data.skills) ||
      (typeof globalThis !== 'undefined' && globalThis.DATA && globalThis.DATA.skills) || [];
    const magicPool = allSkills.filter(s => s.kind === 'magic_pitch');
    const chosenMagic = pick(rng, magicPool.length ? magicPool : FALLBACK_MAGIC_PITCHES);
    const cond = pick(rng, MAGIC_CONDITIONS);

    // Build a directly playable 3-inning scenario (7th~9th) featuring a pitcher with this magic pitch
    const players = (data && Array.isArray(data.players) && data.players) ||
      (typeof globalThis !== 'undefined' && globalThis.DATA && globalThis.DATA.players) || [];
    const magicPitcher = players.find(p => p.role === 'pitcher' && p.team && Array.isArray(p.skills) && p.skills.includes(chosenMagic.id)) ||
      players.find(p => p.role === 'pitcher' && p.team && Array.isArray(p.skills) && p.skills.some(s => s.startsWith('mp_'))) ||
      players.find(p => p.role === 'pitcher' && p.team);
    const homeTeam = magicPitcher ? magicPitcher.team : 'star';
    const awayTeam = homeTeam === 'star' ? 'knight' : 'star';
    const awayBatter = players.find(p => p.team === awayTeam && p.role === 'batter');
    const magicScenario = {
      id: `daily_magic_${dateKey}`,
      variant: true,
      dailyKind: 'magic',
      dailyMagicSkill: chosenMagic.id,
      dailyMagicEvent: cond.event,
      dailyMagicTarget: cond.target,
      tier: 0,
      title: `오늘의 마구 · ${chosenMagic.name}`,
      baseTitle: chosenMagic.name,
      mode: 'pitch',
      difficulty: 2,
      setup: {
        away: awayTeam,
        home: homeTeam,
        inning: 7,
        half: 'top',
        scores: [0, 0],
        outs: 0,
        balls: 0,
        strikes: 0,
        mask: 0,
        batterId: awayBatter ? awayBatter.id : 'p018',
        pitcherId: magicPitcher ? magicPitcher.id : 'p011',
        userSide: 1,
        gauge: 100,
        end: 'game',
        capped: 9
      },
      endCondition: 'game',
      goals: [
        { label: '3이닝 투구 경기 완주 (승리 또는 동점)', rule: 'allow:2' },
        { label: `「${chosenMagic.name}」 발동 후 삼진`, rule: 'magicK' },
        { label: '삼진 3개 이상 기록', rule: 'k:3' }
      ],
      summary: cond.label(chosenMagic.name)
    };

    const magicChallenge = {
      id: 'magic',
      kind: 'magic',
      order: 2,
      title: '오늘의 마구',
      subtitle: chosenMagic.name,
      desc: cond.label(chosenMagic.name),
      skillId: chosenMagic.id,
      skillName: chosenMagic.name,
      fx: chosenMagic.fx || 'lightning',
      event: cond.event,
      target: cond.target,
      innings: 3,
      rewardStars: 2,
      scenario: magicScenario,
      cta: '마구 대결'
    };

    // ③ 오늘의 미션
    const mission = pick(rng, DAILY_MISSIONS);
    const missionChallenge = {
      id: 'mission',
      kind: 'mission',
      order: 3,
      title: '오늘의 미션',
      subtitle: mission.title,
      desc: mission.desc,
      missionKey: mission.key,
      event: mission.event,
      target: mission.target,
      rewardStars: mission.rewardStars,
      cta: '진행 중'
    };

    return {
      dateKey,
      weekKey: isoWeekKey(dateKey),
      seed,
      challenges: [situationChallenge, magicChallenge, missionChallenge]
    };
  }

  function forWeek(dateOrWeekInput) {
    const weekKey = isoWeekKey(dateOrWeekInput);
    const seed = seedFromKey('weekly:' + weekKey);
    const rng = createRng(seed);
    const goals = pickUnique(rng, WEEKLY_GOAL_POOL, 5).map((g, idx) => Object.assign({}, g, { order: idx + 1 }));
    return {
      weekKey,
      seed,
      title: WEEKLY_TITLE,
      rewardStars: WEEKLY_REWARD_STARS,
      goals
    };
  }

  // ---- Storage & State Management ----

  function createMemoryStorage(initial) {
    const map = new Map(Object.entries(initial || {}));
    return {
      getItem: k => (map.has(k) ? map.get(k) : null),
      setItem: (k, v) => { map.set(k, String(v)); },
      removeItem: k => { map.delete(k); },
      dump: () => Object.fromEntries(map.entries())
    };
  }

  function defaultStorage() {
    try {
      if (typeof localStorage !== 'undefined' && localStorage) return localStorage;
    } catch (_) { /* ignore */ }
    return null;
  }

  function createEmptyState() {
    return {
      version: 1,
      stars: 0,
      totalStarsEarned: 0,
      lastClaimDate: null,
      lastClaimWeek: null,
      lastSeenDate: null,
      claimedDates: {},
      claimedWeeks: {},
      history: {},
      weekly: {},
      streak: { count: 0, lastDate: null, best: 0 },
      titles: []
    };
  }

  function normalizeState(raw) {
    const base = createEmptyState();
    if (!raw || typeof raw !== 'object') return base;
    return {
      version: 1,
      stars: Number.isInteger(raw.stars) && raw.stars >= 0 ? raw.stars : 0,
      totalStarsEarned: Number.isInteger(raw.totalStarsEarned) && raw.totalStarsEarned >= 0 ? raw.totalStarsEarned : 0,
      lastClaimDate: isValidDateKey(raw.lastClaimDate) ? raw.lastClaimDate : null,
      lastClaimWeek: isValidWeekKey(raw.lastClaimWeek) ? raw.lastClaimWeek : null,
      lastSeenDate: isValidDateKey(raw.lastSeenDate) ? raw.lastSeenDate : null,
      claimedDates: raw.claimedDates && typeof raw.claimedDates === 'object' ? Object.assign({}, raw.claimedDates) : {},
      claimedWeeks: raw.claimedWeeks && typeof raw.claimedWeeks === 'object' ? Object.assign({}, raw.claimedWeeks) : {},
      history: raw.history && typeof raw.history === 'object' ? Object.assign({}, raw.history) : {},
      weekly: raw.weekly && typeof raw.weekly === 'object' ? Object.assign({}, raw.weekly) : {},
      streak: raw.streak && typeof raw.streak === 'object'
        ? {
            count: Number.isInteger(raw.streak.count) && raw.streak.count >= 0 ? raw.streak.count : 0,
            lastDate: isValidDateKey(raw.streak.lastDate) ? raw.streak.lastDate : null,
            best: Number.isInteger(raw.streak.best) && raw.streak.best >= 0 ? raw.streak.best : 0
          }
        : base.streak,
      titles: Array.isArray(raw.titles) ? raw.titles.filter(t => typeof t === 'string') : []
    };
  }

  function load(storage) {
    const store = storage || defaultStorage();
    if (!store) return createEmptyState();
    try {
      const txt = store.getItem(STORAGE_KEY);
      if (!txt) return createEmptyState();
      return normalizeState(JSON.parse(txt));
    } catch (_) {
      return createEmptyState();
    }
  }

  function save(state, storage) {
    const store = storage || defaultStorage();
    if (!store) return false;
    try {
      store.setItem(STORAGE_KEY, JSON.stringify(normalizeState(state)));
      return true;
    } catch (_) {
      return false;
    }
  }

  function cloneState(state) {
    return JSON.parse(JSON.stringify(normalizeState(state)));
  }

  function ensureDayRecord(s, dateKey) {
    if (!s.history[dateKey]) {
      s.history[dateKey] = {
        completedIds: [],
        progress: { situation: 0, magic: 0, mission: 0 },
        situationBest: 0,
        situationStars: 0,
        attempts: 0
      };
    }
    if (!s.lastSeenDate || dateKey > s.lastSeenDate) {
      s.lastSeenDate = dateKey;
    }
    return s.history[dateKey];
  }

  function ensureWeekRecord(s, weekKey) {
    if (!s.weekly[weekKey]) {
      s.weekly[weekKey] = { progress: {}, completedIds: [] };
    }
    return s.weekly[weekKey];
  }

  function isClockRollback(state, dateKey) {
    return Boolean(state.lastClaimDate && dateKey < state.lastClaimDate);
  }

  function isWeekClockRollback(state, weekKey) {
    return Boolean(state.lastClaimWeek && weekKey < state.lastClaimWeek);
  }

  function updateStreakOnActivity(s, dateKey) {
    let bonusStars = 0;
    if (s.streak.lastDate === dateKey) return 0;
    if (s.streak.lastDate && dateKey < s.streak.lastDate) {
      // Clock rollback: never advance streak or award streak bonus
      return 0;
    }
    const gap = s.streak.lastDate ? daysBetween(s.streak.lastDate, dateKey) : null;
    if (gap === 1) {
      s.streak.count += 1;
    } else {
      // Missed day(s): reset gently to 1 with zero penalty
      s.streak.count = 1;
    }
    s.streak.lastDate = dateKey;
    if (s.streak.count > s.streak.best) s.streak.best = s.streak.count;

    // 3-day or 7-day streak bonus (+1 ★ once per day, no penalty if missed)
    const hitMilestone = STREAK_MILESTONES.includes(s.streak.count) ||
      (s.streak.count > 7 && s.streak.count % 7 === 0);
    s.claimedDates[dateKey] = s.claimedDates[dateKey] || {};
    if (hitMilestone && !s.claimedDates[dateKey].streakBonus && !isClockRollback(s, dateKey)) {
      s.claimedDates[dateKey].streakBonus = true;
      s.stars += 1;
      s.totalStarsEarned += 1;
      bonusStars = 1;
    }
    return bonusStars;
  }

  // Record ① 오늘의 상황극 attempt (unlimited retries; keeps best score; star rewards guarded against rollback)
  function recordSituationResult(state, outcome, opts) {
    const o = opts || {};
    const dateKey = localDateKey(o.date);
    const s = cloneState(state);
    const rec = ensureDayRecord(s, dateKey);
    rec.attempts = (rec.attempts || 0) + 1;

    const score = Number.isFinite(outcome?.bestScore) ? Math.max(0, Math.round(outcome.bestScore)) : 0;
    const earnedStars = outcome?.cleared ? Math.max(1, Math.min(3, Number(outcome.stars) || 1)) : 0;

    if (score > (rec.situationBest || 0)) rec.situationBest = score;
    if (earnedStars > (rec.situationStars || 0)) rec.situationStars = earnedStars;

    if (earnedStars > 0) {
      rec.progress.situation = 1;
      if (!rec.completedIds.includes('situation')) rec.completedIds.push('situation');
    }

    let starsAwarded = 0;
    let streakBonus = 0;
    let blocked = null;

    if (earnedStars > 0) {
      if (isClockRollback(s, dateKey)) {
        blocked = 'clock_rollback';
      } else {
        s.claimedDates[dateKey] = s.claimedDates[dateKey] || {};
        const prevClaimed = Number(s.claimedDates[dateKey].situation) || 0;
        if (earnedStars > prevClaimed) {
          starsAwarded = earnedStars - prevClaimed;
          s.claimedDates[dateKey].situation = earnedStars;
          s.stars += starsAwarded;
          s.totalStarsEarned += starsAwarded;
          if (!s.lastClaimDate || dateKey > s.lastClaimDate) s.lastClaimDate = dateKey;
          streakBonus = updateStreakOnActivity(s, dateKey);
        } else {
          blocked = 'already_claimed';
        }
      }
    }

    if (o.storage) save(s, o.storage);
    return {
      state: s,
      dateKey,
      cleared: earnedStars > 0,
      bestScore: rec.situationBest,
      starsAwarded,
      streakBonus,
      blocked
    };
  }

  // Record gameplay event for ② 오늘의 마구, ③ 오늘의 미션, and Weekly 5 goals
  function recordEvent(state, eventName, amount, opts) {
    const o = opts || {};
    const amt = Number.isFinite(amount) && amount > 0 ? amount : 1;
    const dateKey = localDateKey(o.date);
    const weekKey = isoWeekKey(dateKey);
    const s = cloneState(state);
    const dayPlan = forDate(dateKey, o.data);
    const weekPlan = forWeek(weekKey);
    const dayRec = ensureDayRecord(s, dateKey);
    const weekRec = ensureWeekRecord(s, weekKey);

    const newlyCompletedDaily = [];
    const newlyCompletedWeekly = [];

    for (const ch of dayPlan.challenges) {
      if (ch.kind === 'situation') continue;
      if (ch.event !== eventName) continue;
      const next = Math.min(ch.target, (dayRec.progress[ch.id] || 0) + amt);
      dayRec.progress[ch.id] = next;
      if (next >= ch.target && !dayRec.completedIds.includes(ch.id)) {
        dayRec.completedIds.push(ch.id);
        newlyCompletedDaily.push(ch.id);
      }
    }

    for (const g of weekPlan.goals) {
      if (g.event !== eventName) continue;
      const next = Math.min(g.target, (weekRec.progress[g.id] || 0) + amt);
      weekRec.progress[g.id] = next;
      if (next >= g.target && !weekRec.completedIds.includes(g.id)) {
        weekRec.completedIds.push(g.id);
        newlyCompletedWeekly.push(g.id);
      }
    }

    if (o.storage) save(s, o.storage);
    return {
      state: s,
      dateKey,
      weekKey,
      newlyCompletedDaily,
      newlyCompletedWeekly
    };
  }

  // Claim star reward for a completed daily challenge (idempotent + anti-clock-rollback)
  function claimDaily(state, challengeId, opts) {
    const o = opts || {};
    const dateKey = localDateKey(o.date);
    const s = cloneState(state);
    const dayPlan = forDate(dateKey, o.data);
    const ch = dayPlan.challenges.find(c => c.id === challengeId);
    if (!ch) return { ok: false, reason: 'not_found', starsAwarded: 0, streakBonus: 0, state: s };

    const dayRec = ensureDayRecord(s, dateKey);
    if (!dayRec.completedIds.includes(challengeId)) {
      return { ok: false, reason: 'not_completed', starsAwarded: 0, streakBonus: 0, state: s };
    }
    if (isClockRollback(s, dateKey)) {
      return { ok: false, reason: 'clock_rollback', starsAwarded: 0, streakBonus: 0, state: s };
    }

    s.claimedDates[dateKey] = s.claimedDates[dateKey] || {};
    if (s.claimedDates[dateKey][challengeId]) {
      return { ok: false, reason: 'already_claimed', starsAwarded: 0, streakBonus: 0, state: s };
    }

    const reward = ch.kind === 'situation'
      ? Math.max(1, Math.min(3, dayRec.situationStars || ch.rewardStars))
      : ch.rewardStars;

    s.claimedDates[dateKey][challengeId] = reward;
    s.stars += reward;
    s.totalStarsEarned += reward;
    if (!s.lastClaimDate || dateKey > s.lastClaimDate) s.lastClaimDate = dateKey;
    const streakBonus = updateStreakOnActivity(s, dateKey);

    if (o.storage) save(s, o.storage);
    return { ok: true, reason: null, starsAwarded: reward, streakBonus, state: s };
  }

  // Claim Weekly MVP title + ★5 when all 5 weekly goals are completed (idempotent + anti-clock-rollback)
  function claimWeekly(state, opts) {
    const o = opts || {};
    const dateKey = localDateKey(o.date);
    const weekKey = o.weekKey ? isoWeekKey(o.weekKey) : isoWeekKey(dateKey);
    const s = cloneState(state);
    const plan = forWeek(weekKey);
    const weekRec = ensureWeekRecord(s, weekKey);

    const allDone = plan.goals.every(g => (weekRec.progress[g.id] || 0) >= g.target);
    if (!allDone) {
      return { ok: false, reason: 'not_completed', starsAwarded: 0, title: null, state: s };
    }
    if (isWeekClockRollback(s, weekKey) || isClockRollback(s, dateKey)) {
      return { ok: false, reason: 'clock_rollback', starsAwarded: 0, title: null, state: s };
    }
    if (s.claimedWeeks[weekKey]) {
      return { ok: false, reason: 'already_claimed', starsAwarded: 0, title: null, state: s };
    }

    s.claimedWeeks[weekKey] = { title: WEEKLY_TITLE, claimedAt: dateKey, stars: WEEKLY_REWARD_STARS };
    s.stars += WEEKLY_REWARD_STARS;
    s.totalStarsEarned += WEEKLY_REWARD_STARS;
    if (!s.lastClaimWeek || weekKey > s.lastClaimWeek) s.lastClaimWeek = weekKey;
    if (!s.lastClaimDate || dateKey > s.lastClaimDate) s.lastClaimDate = dateKey;
    if (!s.titles.includes(WEEKLY_TITLE)) s.titles.push(WEEKLY_TITLE);

    if (o.storage) save(s, o.storage);
    return { ok: true, reason: null, starsAwarded: WEEKLY_REWARD_STARS, title: WEEKLY_TITLE, state: s };
  }

  function spendStars(state, amount, opts) {
    const o = opts || {};
    const cost = Number(amount) || 0;
    const s = cloneState(state);
    if (cost <= 0 || !Number.isInteger(cost)) return { ok: false, reason: 'invalid_amount', state: s };
    if (s.stars < cost) return { ok: false, reason: 'not_enough_stars', state: s };
    s.stars -= cost;
    if (o.storage) save(s, o.storage);
    return { ok: true, reason: null, stars: s.stars, state: s };
  }

  function calendar7(state, dateInput) {
    const s = normalizeState(state);
    const days = last7Days(dateInput);
    return days.map(d => {
      const rec = s.history[d.dateKey];
      const completedCount = rec && Array.isArray(rec.completedIds) ? rec.completedIds.length : 0;
      return Object.assign({}, d, {
        completedCount,
        total: 3,
        full: completedCount >= 3,
        any: completedCount > 0
      });
    });
  }

  function snapshot(state, dateInput, data) {
    const dateKey = localDateKey(dateInput);
    const weekKey = isoWeekKey(dateKey);
    const s = normalizeState(state);
    const dayPlan = forDate(dateKey, data);
    const weekPlan = forWeek(weekKey);
    const dayRec = s.history[dateKey] || { completedIds: [], progress: {}, situationBest: 0, situationStars: 0, attempts: 0 };
    const weekRec = s.weekly[weekKey] || { progress: {}, completedIds: [] };
    const dayClaims = s.claimedDates[dateKey] || {};

    return {
      dateKey,
      weekKey,
      stars: s.stars,
      totalStarsEarned: s.totalStarsEarned,
      streak: s.streak,
      titles: s.titles,
      clockRollback: isClockRollback(s, dateKey),
      challenges: dayPlan.challenges.map(ch => {
        const progress = ch.kind === 'situation'
          ? (dayRec.completedIds.includes('situation') ? 1 : 0)
          : Math.min(ch.target, dayRec.progress[ch.id] || 0);
        const completed = dayRec.completedIds.includes(ch.id);
        const claimed = Boolean(dayClaims[ch.id]);
        return Object.assign({}, ch, {
          progress,
          completed,
          claimed,
          bestScore: ch.kind === 'situation' ? (dayRec.situationBest || 0) : undefined,
          earnedStars: ch.kind === 'situation' ? (dayRec.situationStars || 0) : (claimed ? ch.rewardStars : 0)
        });
      }),
      weekly: {
        weekKey,
        title: weekPlan.title,
        rewardStars: weekPlan.rewardStars,
        claimed: Boolean(s.claimedWeeks[weekKey]),
        goals: weekPlan.goals.map(g => {
          const progress = Math.min(g.target, weekRec.progress[g.id] || 0);
          return Object.assign({}, g, { progress, done: progress >= g.target });
        }),
        allDone: weekPlan.goals.every(g => (weekRec.progress[g.id] || 0) >= g.target)
      },
      calendar: calendar7(s, dateKey)
    };
  }

  return {
    STORAGE_KEY,
    WEEKLY_REWARD_STARS,
    WEEKLY_TITLE,
    STREAK_MILESTONES,
    localDateKey,
    isoWeekKey,
    shiftDateKey,
    last7Days,
    seedFromKey,
    adaptChallenge,
    forDate,
    forWeek,
    createMemoryStorage,
    createEmptyState,
    load,
    save,
    isClockRollback,
    recordSituationResult,
    recordEvent,
    claimDaily,
    claimWeekly,
    spendStars,
    calendar7,
    snapshot
  };
});
