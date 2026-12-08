(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.Album = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : window, function () {
  'use strict';

  const STORAGE_KEY = 'magu-league:v1:album';
  const PACK_COST = 3;        // ★ 3 per pack
  const PACK_SIZE = 3;        // 3 cards per pack
  const PITY_LIMIT = 10;      // Guaranteed star+ on every 10th pack
  const EXCHANGE_COST = 10;   // 10 memory shards -> exchange for any unowned card

  // Transparent published drop rates (sum = 1.000). Cards are purely collectible/cosmetic (no stat boosts).
  const PACK_RATES = Object.freeze({
    common: 0.62,
    rare: 0.26,
    star: 0.095,
    legend: 0.025
  });

  const PITY_STAR_PLUS_RATES = Object.freeze({
    star: 0.80,
    legend: 0.20
  });

  const DUPLICATE_SHARDS = Object.freeze({
    common: 1,
    rare: 2,
    star: 4,
    legend: 5
  });

  const RARITY_META = Object.freeze({
    common: { key: 'common', label: '일반', order: 0, color: '#94a3b8' },
    rare: { key: 'rare', label: '레어', order: 1, color: '#2dd4bf' },
    star: { key: 'star', label: '스타', order: 2, color: '#fbbf24' },
    legend: { key: 'legend', label: '레전드', order: 3, color: '#c084fc' }
  });

  function computeOvr(player) {
    const s = (player && player.stats) || {};
    let base;
    if (player && player.role === 'pitcher') {
      const veloScore = ((Number(s.velo) || 140) - 125) * 2.5;
      base =
        veloScore * 0.25 +
        (Number(s.control) || 50) * 0.28 +
        (Number(s.stuff) || 50) * 0.32 +
        (Number(s.stamina) || 50) * 0.15;
    } else {
      base =
        (Number(s.contact) || 50) * 0.26 +
        (Number(s.power) || 50) * 0.26 +
        (Number(s.eye) || 50) * 0.18 +
        (Number(s.speed) || 50) * 0.12 +
        (Number(s.field) || 50) * 0.10 +
        (Number(s.arm) || 50) * 0.08;
    }
    const skills = Array.isArray(player && player.skills) ? player.skills : [];
    const hasSignature = skills.some(id => typeof id === 'string' && (id.startsWith('mp_') || id.startsWith('sb_')));
    return Math.round((base + (hasSignature ? 2.5 : 0)) * 10) / 10;
  }

  // Automatic 4-tier rarity classification from player stats / Legend Hall flag
  function gradePlayer(player) {
    if (!player) return 'common';
    if (player.legend === true || player.isLegend === true || player.source === 'legend') return 'legend';
    const ovr = computeOvr(player);
    if (ovr >= 80.0) return 'legend';
    if (ovr >= 74.0) return 'star';
    if (ovr >= 69.5) return 'rare';
    return 'common';
  }

  function normalizeLegendRecord(rec) {
    if (!rec || !rec.player) return null;
    const p = rec.player;
    const id = rec.id.startsWith('leg_') ? rec.id : 'leg_' + rec.id;
    return {
      id,
      name: p.name,
      team: 'legend',
      originTeam: p.team || null,
      role: p.role || 'batter',
      pos: p.pos || (p.role === 'pitcher' ? 'P' : 'DH'),
      bats: p.bats || 'R',
      throws: p.throws || 'R',
      portrait: p.portrait || 'img/portraits/s1.png',
      stats: Object.assign({}, p.stats),
      pitches: Array.isArray(p.pitches) ? p.pitches.slice() : [],
      skills: Array.isArray(p.skills) ? p.skills.slice() : [],
      bio: p.bio || `레전드 기록실 헌액 선수 (Lv.${rec.level || 1})`,
      legend: true,
      level: rec.level || 1,
      ovr: computeOvr(p),
      rarity: 'legend',
      balanceEffect: false
    };
  }

  // Build full card catalog: 176 players from data/players.js + archived legends
  function catalog(data, legends) {
    const players = (data && Array.isArray(data.players) && data.players) ||
      (typeof globalThis !== 'undefined' && globalThis.DATA && Array.isArray(globalThis.DATA.players) ? globalThis.DATA.players : []);
    const cards = players.map(p => {
      const ovr = computeOvr(p);
      const rarity = gradePlayer(p);
      return {
        id: p.id,
        name: p.name,
        team: p.team || 'rookie',
        role: p.role,
        pos: p.pos,
        pitcherRole: p.pitcherRole || null,
        bats: p.bats,
        throws: p.throws,
        foreign: Boolean(p.foreign),
        starter: Boolean(p.starter),
        portrait: p.portrait,
        stats: Object.assign({}, p.stats),
        pitches: Array.isArray(p.pitches) ? p.pitches.slice() : [],
        skills: Array.isArray(p.skills) ? p.skills.slice() : [],
        bio: p.bio || '',
        legend: false,
        ovr,
        rarity,
        balanceEffect: false
      };
    });

    const seen = new Set(cards.map(c => c.id));
    if (Array.isArray(legends)) {
      for (const rec of legends) {
        const card = normalizeLegendRecord(rec);
        if (card && !seen.has(card.id)) {
          seen.add(card.id);
          cards.push(card);
        }
      }
    }
    return cards;
  }

  // ---- Storage & State ----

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
      owned: {},                // { cardId: count }
      shards: 0,                // 추억 조각
      packsOpened: 0,
      pityCounter: 0,           // packs since last star/legend (0..9)
      unlockedThemes: [],       // teamIds completed 100%
      activeTheme: null,        // selected teamId accent theme (cosmetic only)
      claimedHeroScenarios: {}  // { ch_01: cardId }
    };
  }

  function normalizeState(raw) {
    const base = createEmptyState();
    if (!raw || typeof raw !== 'object') return base;
    const owned = {};
    if (raw.owned && typeof raw.owned === 'object') {
      for (const [k, v] of Object.entries(raw.owned)) {
        if (Number.isInteger(v) && v > 0) owned[k] = v;
      }
    }
    return {
      version: 1,
      owned,
      shards: Number.isInteger(raw.shards) && raw.shards >= 0 ? raw.shards : 0,
      packsOpened: Number.isInteger(raw.packsOpened) && raw.packsOpened >= 0 ? raw.packsOpened : 0,
      pityCounter: Number.isInteger(raw.pityCounter) && raw.pityCounter >= 0 ? raw.pityCounter : 0,
      unlockedThemes: Array.isArray(raw.unlockedThemes) ? Array.from(new Set(raw.unlockedThemes.filter(t => typeof t === 'string'))) : [],
      activeTheme: typeof raw.activeTheme === 'string' ? raw.activeTheme : null,
      claimedHeroScenarios: raw.claimedHeroScenarios && typeof raw.claimedHeroScenarios === 'object'
        ? Object.assign({}, raw.claimedHeroScenarios)
        : {}
    };
  }

  function cloneState(state) {
    return JSON.parse(JSON.stringify(normalizeState(state)));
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

  // ---- Collection Progress & Club Theme Unlock ----

  function clubProgress(state, teamId, cards) {
    const s = normalizeState(state);
    const list = cards.filter(c => c.team === teamId);
    const owned = list.filter(c => (s.owned[c.id] || 0) > 0).length;
    const total = list.length;
    const complete = total > 0 && owned === total;
    return {
      teamId,
      owned,
      total,
      percent: total ? Math.round((owned / total) * 100) : 0,
      complete,
      themeUnlocked: complete || s.unlockedThemes.includes(teamId)
    };
  }

  function checkClubUnlocks(s, cards) {
    const newlyUnlocked = [];
    const clubIds = Array.from(new Set(cards.map(c => c.team).filter(t => t && t !== 'rookie' && t !== 'legend')));
    for (const tid of clubIds) {
      if (s.unlockedThemes.includes(tid)) continue;
      const prog = clubProgress(s, tid, cards);
      if (prog.complete) {
        s.unlockedThemes.push(tid);
        newlyUnlocked.push(tid);
      }
    }
    return newlyUnlocked;
  }

  function addCardToState(s, card, cards) {
    const wasOwned = (s.owned[card.id] || 0) > 0;
    s.owned[card.id] = (s.owned[card.id] || 0) + 1;
    let shardsGained = 0;
    if (wasOwned) {
      shardsGained = DUPLICATE_SHARDS[card.rarity] || 1;
      s.shards += shardsGained;
    }
    const unlockedThemes = checkClubUnlocks(s, cards);
    return {
      card,
      isNew: !wasOwned,
      duplicate: wasOwned,
      shardsGained,
      unlockedThemes
    };
  }

  // ---- Pack Opening (3 cards, transparent rates, 10-pack Star+ guarantee) ----

  function rollRarity(rng, guaranteedStarPlus) {
    const u = rng();
    if (guaranteedStarPlus) {
      return u < PITY_STAR_PLUS_RATES.legend ? 'legend' : 'star';
    }
    if (u < PACK_RATES.legend) return 'legend';
    if (u < PACK_RATES.legend + PACK_RATES.star) return 'star';
    if (u < PACK_RATES.legend + PACK_RATES.star + PACK_RATES.rare) return 'rare';
    return 'common';
  }

  function pickCardOfRarity(rarity, cards, rng) {
    let pool = cards.filter(c => c.rarity === rarity);
    if (!pool.length) {
      // Fallback downward/nearest if custom mini catalog lacks a tier
      pool = cards.filter(c => c.rarity === 'star' || c.rarity === 'legend');
      if (!pool.length) pool = cards;
    }
    return pool[Math.floor(rng() * pool.length) % pool.length];
  }

  function openPack(state, opts) {
    const o = opts || {};
    const cards = Array.isArray(o.catalog) && o.catalog.length ? o.catalog : catalog(o.data, o.legends);
    if (!cards.length) {
      return { ok: false, reason: 'empty_catalog', pulls: [], state: cloneState(state) };
    }
    const rng = typeof o.rng === 'function' ? o.rng : Math.random;
    const s = cloneState(state);

    // Optional integrated star deduction when dailyState provided
    let dailyState = o.dailyState || null;
    if (dailyState && !o.free) {
      if ((dailyState.stars || 0) < PACK_COST) {
        return { ok: false, reason: 'not_enough_stars', pulls: [], state: s, dailyState };
      }
      dailyState = Object.assign({}, dailyState, { stars: dailyState.stars - PACK_COST });
    }

    const pityTriggered = s.pityCounter >= PITY_LIMIT - 1;
    const rarities = [];
    for (let i = 0; i < PACK_SIZE; i++) {
      rarities.push(rollRarity(rng, false));
    }

    let hasStarPlus = rarities.some(r => r === 'star' || r === 'legend');
    if (pityTriggered && !hasStarPlus) {
      rarities[PACK_SIZE - 1] = rollRarity(rng, true);
      hasStarPlus = true;
    }

    const pulls = [];
    const unlockedThemes = [];
    let totalShardsGained = 0;
    for (const r of rarities) {
      const card = pickCardOfRarity(r, cards, rng);
      const res = addCardToState(s, card, cards);
      pulls.push(res);
      totalShardsGained += res.shardsGained;
      for (const tid of res.unlockedThemes) {
        if (!unlockedThemes.includes(tid)) unlockedThemes.push(tid);
      }
    }

    s.packsOpened += 1;
    s.pityCounter = hasStarPlus ? 0 : (s.pityCounter + 1);

    if (o.storage) save(s, o.storage);
    return {
      ok: true,
      reason: null,
      pulls,
      pityTriggered,
      packsUntilPity: PITY_LIMIT - s.pityCounter,
      totalShardsGained,
      unlockedThemes,
      state: s,
      dailyState
    };
  }

  // Exchange 10 Memory Shards for ANY chosen unowned card
  function exchangeCard(state, cardId, opts) {
    const o = opts || {};
    const cards = Array.isArray(o.catalog) && o.catalog.length ? o.catalog : catalog(o.data, o.legends);
    const s = cloneState(state);
    const card = cards.find(c => c.id === cardId);
    if (!card) return { ok: false, reason: 'not_found', state: s };
    if ((s.owned[cardId] || 0) > 0) return { ok: false, reason: 'already_owned', state: s };
    if (s.shards < EXCHANGE_COST) return { ok: false, reason: 'not_enough_shards', state: s };

    s.shards -= EXCHANGE_COST;
    const res = addCardToState(s, card, cards);
    if (o.storage) save(s, o.storage);
    return {
      ok: true,
      reason: null,
      card,
      shardsRemaining: s.shards,
      unlockedThemes: res.unlockedThemes,
      state: s
    };
  }

  // Automatic card award for Match MVP
  function grantMvpCard(state, playerId, opts) {
    const o = opts || {};
    const cards = Array.isArray(o.catalog) && o.catalog.length ? o.catalog : catalog(o.data, o.legends);
    const s = cloneState(state);
    const card = cards.find(c => c.id === playerId);
    if (!card) return { ok: false, reason: 'not_found', state: s };
    const res = addCardToState(s, card, cards);
    if (o.storage) save(s, o.storage);
    return Object.assign({ ok: true, reason: null, state: s }, res);
  }

  // Automatic first-clear hero card for Challenge scenario
  function grantChallengeHeroCard(state, scenario, opts) {
    const o = opts || {};
    const cards = Array.isArray(o.catalog) && o.catalog.length ? o.catalog : catalog(o.data, o.legends);
    const s = cloneState(state);
    if (!scenario || !scenario.id || !scenario.setup) return { ok: false, reason: 'invalid_scenario', state: s };
    if (s.claimedHeroScenarios[scenario.id]) return { ok: false, reason: 'already_claimed', state: s };

    const isPitchHero = ['pitch', 'field'].includes(scenario.mode);
    const heroId = isPitchHero ? scenario.setup.pitcherId : scenario.setup.batterId;
    const card = cards.find(c => c.id === heroId);
    if (!card) return { ok: false, reason: 'not_found', state: s };

    s.claimedHeroScenarios[scenario.id] = card.id;
    const res = addCardToState(s, card, cards);
    if (o.storage) save(s, o.storage);
    return Object.assign({ ok: true, reason: null, state: s }, res);
  }

  function setActiveTheme(state, teamIdOrNull, opts) {
    const o = opts || {};
    const s = cloneState(state);
    if (teamIdOrNull === null) {
      s.activeTheme = null;
      if (o.storage) save(s, o.storage);
      return { ok: true, activeTheme: null, state: s };
    }
    if (!s.unlockedThemes.includes(teamIdOrNull)) {
      return { ok: false, reason: 'theme_locked', activeTheme: s.activeTheme, state: s };
    }
    s.activeTheme = teamIdOrNull;
    if (o.storage) save(s, o.storage);
    return { ok: true, activeTheme: teamIdOrNull, state: s };
  }

  function summary(state, cards) {
    const s = normalizeState(state);
    const total = cards.length;
    const owned = cards.filter(c => (s.owned[c.id] || 0) > 0).length;
    const byRarity = {};
    for (const r of ['common', 'rare', 'star', 'legend']) {
      const sub = cards.filter(c => c.rarity === r);
      byRarity[r] = {
        total: sub.length,
        owned: sub.filter(c => (s.owned[c.id] || 0) > 0).length
      };
    }
    return {
      owned,
      total,
      percent: total ? Math.round((owned / total) * 100) : 0,
      shards: s.shards,
      packsOpened: s.packsOpened,
      pityCounter: s.pityCounter,
      packsUntilPity: PITY_LIMIT - s.pityCounter,
      unlockedThemes: s.unlockedThemes.slice(),
      activeTheme: s.activeTheme,
      byRarity
    };
  }

  return {
    STORAGE_KEY,
    PACK_COST,
    PACK_SIZE,
    PITY_LIMIT,
    EXCHANGE_COST,
    PACK_RATES,
    PITY_STAR_PLUS_RATES,
    DUPLICATE_SHARDS,
    RARITY_META,
    computeOvr,
    gradePlayer,
    catalog,
    createMemoryStorage,
    createEmptyState,
    load,
    save,
    clubProgress,
    openPack,
    exchangeCard,
    grantMvpCard,
    grantChallengeHeroCard,
    setActiveTheme,
    summary
  };
});
