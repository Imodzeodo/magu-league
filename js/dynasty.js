(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./sim'));
  else root.Dynasty = factory(root.Sim);
})(globalThis, function (Sim) {
  'use strict';

  const { clamp } = Sim;
  const ACTIVE = 26;
  const MINORS = 20;
  const SALARY_CAP = 6000;
  const SOFT_CAP = 6800;
  const STANDARD_GAMES = 36;
  const seasonScale = state => (state.games || STANDARD_GAMES) / STANDARD_GAMES;
  const BUDGETS = [100, 250, 450];
  const GROUPS = [['speed','velo','stamina','arm'], ['contact','power','stuff'], ['eye','control','field']];
  const TOTALS = ['games','ab','hits','hr','rbi','steals','wins','saves','outs','earned','strikeouts'];
  const hash = (seed, key) => {
    let value = seed;
    for (let i = 0; i < key.length; i++) value = Math.imul(value ^ key.charCodeAt(i), 16777619);
    return value >>> 0;
  };
  const random = (state, key) => Sim.seededRandom(hash(state.seed, state.season + ':' + key));
  const range = (rng, min, max) => min + Math.floor(rng() * (max - min + 1));
  const positionNames = { SP:'선발', RP:'불펜', CL:'마무리', P:'투수', C:'포수', '1B':'1루수',
    '2B':'2루수', '3B':'3루수', SS:'유격수', LF:'좌익수', CF:'중견수', RF:'우익수', DH:'지명타자' };
  const positionName = pos => positionNames[pos] || pos || '—';
  const money = amount => (Number(amount || 0) / 100).toLocaleString('ko-KR', { maximumFractionDigits:2 }) + '억 원';
  const roleName = { starter: '주전', rotation: '로테이션', backup: '백업' };
  const rating = player => {
    const s = player.stats;
    return player.role === 'pitcher' ? (s.velo - 105) / .65 * .30 + s.control * .28 + s.stuff * .27 + s.stamina * .15 :
      s.contact * .43 + s.power * .31 + s.eye * .16 + s.speed * .10;
  };
  const ranked = (a, b) => rating(b) - rating(a) || a.id.localeCompare(b.id);
  const fairSalary = ovr => Math.max(60, Math.round(Math.max(0, ovr - 45) ** 1.45 * 1.8));
  const desiredSalary = player => Math.max(50, Math.round(fairSalary(rating(player)) / 5) * 5);
  const contract = (salary, years, signedSeason, rolePromise = 'rotation') => ({ salary, years, signedSeason, rolePromise });
  const roster = (state, team, tier) => Object.values(state.players).filter(p => p.team === team && (!tier || p.rosterTier === tier));
  const payroll = (state, team) => roster(state, team).reduce((sum, p) => sum + (p.contract?.salary || 0), 0);
  const fitsForeign = (players, incoming) => {
    const foreign = players.filter(p => p.foreign).concat(incoming.filter(p => p.foreign));
    return foreign.length <= 3 && foreign.filter(p => p.role === 'pitcher').length <= 2 &&
      foreign.filter(p => p.role === 'batter').length <= 2;
  };

  function player(source, state, defaults = {}) {
    const rng = random(state, 'metadata:' + source.id);
    const age = source.age ?? defaults.age ?? range(rng, 20, 34);
    const ovr = rating(source);
    const type = rng();
    return {
      xp: 0, level: 1, learned: [...(source.skills || [])], workload: 0, injured: 0, editedStats: {},
      ...source, age, rookie: source.rookie ?? age <= 21, foreign: Boolean(source.foreign),
      potential: source.potential ?? clamp(Math.round(ovr + range(rng, 4, age <= 25 ? 15 : 9)), 48, 96),
      growthType: source.growthType ?? (type < .2 ? 'early' : type < .8 ? 'normal' : 'late'),
      origin: source.origin ?? 'base', rosterTier: source.rosterTier ?? defaults.tier ?? (source.team ? 'active' : 'free'),
      contract: source.contract ?? contract(defaults.salary ?? Math.round(clamp(150 + (ovr - 63) * 9.4, 95, 420)), range(rng, 1, 5), state.season),
      clubSeasons: source.clubSeasons ?? 0, clubHonors: source.clubHonors ?? 0,
      number: source.number ?? range(rng, 1, 99),
      ilDays: source.ilDays ?? 0, demoteCooldown: source.demoteCooldown ?? 0, scouted: source.scouted ?? {}
    };
  }

  function initialize(state, teams, allowStory = true) {
    if (state.dynasty) return false;
    state.version = 2;
    state.dynasty = {
      salaryCap: SALARY_CAP, softCap: SOFT_CAP, tradeDeadlineRound: Math.round(state.games * .7), allowStory,
      financeVersion: 1,
      clubs: Object.fromEntries(teams.map(({ id }) => [id, {
        funds: id === state.team ? state.funds : 1500, fanMood: 60, scoutBudget: 100, devBudget: 100,
        stance: 'neutral', streak: 0, scoutPoints: 8, retirements: [], retiredNumbers: [], tradeRejections: {}
      }])),
      draftPicks: {}, offseason: null, leagueHistory: state.history.map(entry => ({
        season: entry.season, champion: entry.champion, myRank: entry.rank, clubs: {}
      })), careerArchive: {}, clubRecords: {}, names: Object.fromEntries(Object.values(state.players).map(p => [p.name, true])),
      usedLegends: [], balance: 0
    };
    for (const [id, source] of Object.entries(state.players)) state.players[id] = player(source, state);
    return true;
  }

  function normalize(state) {
    const d = state?.dynasty;
    if (!d || typeof d !== 'object') return false;
    if (!Number.isFinite(d.salaryCap)) d.salaryCap = SALARY_CAP;
    if (!Number.isFinite(d.softCap)) d.softCap = SOFT_CAP;
    if (!Number.isFinite(d.tradeDeadlineRound)) d.tradeDeadlineRound = Math.round((state.games || 36) * .7);
    if (d.allowStory === undefined) d.allowStory = true;
    if (!d.clubs || typeof d.clubs !== 'object') d.clubs = {};
    for (const [id, club] of Object.entries(d.clubs)) {
      if (!club || typeof club !== 'object') continue;
      if (!Number.isFinite(club.funds)) club.funds = id === state.team ? (state.funds || 0) : 1500;
      if (!Number.isFinite(club.fanMood)) club.fanMood = 60;
      if (!BUDGETS.includes(club.scoutBudget)) club.scoutBudget = 100;
      if (!BUDGETS.includes(club.devBudget)) club.devBudget = 100;
      if (!club.goal) club.goal = 'playoffs';
      if (!club.stance) club.stance = 'neutral';
      if (!Number.isFinite(club.gate)) club.gate = 0;
      // Older saves accumulated home receipts using an inverse season-length multiplier.
      if (!d.financeVersion) club.gate = Math.round(club.gate * seasonScale(state));
      if (!Number.isFinite(club.streak)) club.streak = 0;
      if (!Number.isFinite(club.injuries)) club.injuries = 0;
      if (!Array.isArray(club.retiredNumbers)) club.retiredNumbers = [];
      if (!club.tradeRejections || typeof club.tradeRejections !== 'object') club.tradeRejections = {};
    }
    d.financeVersion ||= 1;
    if (!d.draftPicks || typeof d.draftPicks !== 'object') d.draftPicks = {};
    if (!Array.isArray(d.leagueHistory)) d.leagueHistory = [];
    for (const entry of d.leagueHistory) {
      if (!entry || typeof entry !== 'object') continue;
      if (!entry.clubs || typeof entry.clubs !== 'object') entry.clubs = {};
      if (!entry.balance || !Number.isFinite(entry.balance.ovr)) entry.balance = { ovr: 70.3, age: 27 };
    }
    if (!d.careerArchive || typeof d.careerArchive !== 'object') d.careerArchive = {};
    if (!d.clubRecords || typeof d.clubRecords !== 'object') d.clubRecords = {};
    if (!d.names || typeof d.names !== 'object') {
      d.names = Object.fromEntries(Object.values(state.players || {}).filter(p => p?.name).map(p => [p.name, true]));
    }
    if (!Array.isArray(d.usedLegends)) d.usedLegends = [];
    if (!Number.isFinite(d.balance)) d.balance = 0;
    if (d.offseason && typeof d.offseason === 'object') {
      const off = d.offseason;
      if (!Array.isArray(off.retired)) off.retired = [];
      if (!Array.isArray(off.faPool)) off.faPool = [];
      if (!Number.isFinite(off.faRound)) off.faRound = 0;
      if (!off.offers || typeof off.offers !== 'object') off.offers = {};
      if (!off.negotiations || typeof off.negotiations !== 'object') off.negotiations = {};
      if (!Array.isArray(off.draftPool)) off.draftPool = [];
      if (!Array.isArray(off.draftOrder)) off.draftOrder = [];
      if (!Number.isFinite(off.draftPickIndex)) off.draftPickIndex = 0;
      if (!Array.isArray(off.picks)) off.picks = [];
      if (!Array.isArray(off.growthReport)) off.growthReport = [];
    }
    return true;
  }

  function growth(player, rng, efficiency = 1) {
    const next = { ...player, age: player.age + 1, stats: { ...player.stats } };
    const age = next.age - ({ early: -2, normal: 0, late: 2 }[player.growthType] || 0);
    const talent = rng() < .04 ? (rng() < .55 ? range(rng, 3, 6) : -range(rng, 3, 5)) : 0;
    next.potential = clamp(player.potential + talent, 48, 96);
    for (const [index, keys] of GROUPS.entries()) for (const key of keys) {
      if (!Object.hasOwn(next.stats, key)) continue;
      const velocity = key === 'velo';
      const value = velocity ? (player.stats.velo - 105) / .65 : player.stats[key];
      const effective = age + (['C','SP'].includes(player.pitcherRole || player.pos) && ['stamina','field'].includes(key) ? 1 : 0);
      const gap = Math.max(0, next.potential - value);
      let change;
      if (effective <= 26) {
        const factor = (effective <= 22 ? [.26,.24,.20] : [.16,.18,.16])[index];
        change = Math.min(effective <= 22 ? (index === 2 ? 4 : 5) : 3, gap * factor * clamp(efficiency, .85, 1.2));
      } else if (effective <= 30) {
        change = index === 0 ? range(rng,-1,1) : range(rng,0,1) * Number(gap >= 3);
      } else if (effective <= 33) {
        change = index === 0 ? -range(rng,1,2) : index === 1 ? -range(rng,0,1) : 0;
      } else if (effective <= 36) {
        change = -range(rng, ...[[2,4],[1,3],[1,2]][index]);
      } else {
        change = -range(rng, ...[[3,5],[2,4],[2,3]][index]);
      }
      if (effective <= 26 && change > 0 && velocity) {
        const step = change * .65;
        change = (Math.floor(step) + Number(rng() < step % 1)) / .65;
      }
      next.stats[key] = clamp(Math.round(velocity ? player.stats.velo + change * .65 : value + change), velocity ? 105 : 1, velocity ? 170 : 99);
    }
    return { player: next, talent, delta: Math.round(rating(next) - rating(player)) };
  }

  function retirementChance(player, appearances, games, honored) {
    if (!player.team && (player.freeSeasons || 0) >= 2) return 1;
    const { age } = player;
    if (age >= 42) return 1;
    if (age < 31) return 0;
    // Give each player a stable retirement tendency across seasons and save reloads.
    const tendency = Sim.seededRandom(hash(2166136261, 'retirement:' + player.id))();
    const years = Math.max(0, age + (2 * tendency - 1) * 1.6 - 31.5);
    const ovr = rating(player);
    const activityTarget = games * (player.role === 'pitcher' ? .15 : .30);
    const inactive = clamp(1 - appearances / Math.max(1, activityTarget), 0, 1);
    const adjustment = .08 * inactive + .08 * clamp((68 - ovr) / 8, 0, 1) - (honored ? .12 : 0);
    const individual = clamp(.0035 * years ** 2.3 + adjustment * Math.min(1, years / 6), 0, 1);
    const lateCareer = (Math.max(0, age - 35) / 7) ** 1.2;
    return individual + (1 - individual) * lateCareer;
  }

  function honors(player) {
    const c = player.career || {};
    return player.clubSeasons >= 5 && (c.hits >= 300 || c.hr >= 50 || c.wins >= 40 || c.saves >= 60 || player.clubHonors >= 2);
  }

  const depthTargets = { C:1, '1B':1, '2B':1, '3B':1, SS:1, LF:1, CF:1, RF:1, DH:1, SP:4, RP:2, CL:1 };
  const positionOf = p => p.pitcherRole || p.pos;
  const availableRoster = (state, team) => roster(state, team, 'active').filter(p => !p.injured);
  const averageRating = players => players.length ? players.reduce((sum, p) => sum + rating(p), 0) / players.length : 0;

  function positionGroups(active) {
    const groups = Object.fromEntries(Object.keys(depthTargets).map(pos => [pos, []]));
    for (const player of active) groups[positionOf(player)]?.push(player);
    if (!groups.DH.length) {
      const availableHitters = Object.entries(groups).filter(([pos]) => !['DH','SP','RP','CL'].includes(pos))
        .flatMap(([, players]) => [...players].sort(ranked).slice(1)).sort(ranked);
      groups.DH = availableHitters.slice(0, 1);
    }
    return groups;
  }

  function rosterOutlook(state, team) {
    const groups = positionGroups(availableRoster(state, team));
    const offseason = Boolean(state.dynasty.offseason);
    const awarded = new Set([state.awards?.mvp, state.awards?.seriesMvp, ...(state.awards?.gloves || [])].map(p => p?.id));
    const retirementRisks = roster(state, team).map(player => ({
      player,
      chance: retirementChance(offseason ? { ...player, age: player.age + 1 } : player,
        state.records?.[player.id]?.games || 0, state.games, !offseason && awarded.has(player.id))
    })).filter(entry => entry.chance >= .3).sort((a, b) => b.chance - a.chance);
    const vacancies = Object.entries(depthTargets).map(([pos, target]) => ({
      pos, count: target - groups[pos].length
    })).filter(entry => entry.count > 0);
    const salaries = payroll(state, team);
    return { vacancies, retirementRisks, budget: state.dynasty.salaryCap - salaries,
      renewalBudget: state.dynasty.softCap - salaries };
  }

  function leaguePower(state, team) {
    const clubs = Object.keys(state.dynasty.clubs).map(id => {
      const active = availableRoster(state, id);
      const positions = Object.fromEntries(Object.entries(positionGroups(active)).map(([pos, players]) => [pos, averageRating(players)]));
      return { id, ovr: averageRating(active), positions };
    }).sort((a, b) => b.ovr - a.ovr);
    const own = clubs.find(club => club.id === team);
    const weaknesses = Object.entries(own.positions).map(([pos, ovr]) => {
      const values = clubs.map(club => club.positions[pos]);
      return { pos, ovr, rank: 1 + values.filter(value => value > ovr).length, gap: Math.max(...values) - ovr };
    }).filter(entry => entry.rank > 1).sort((a, b) => b.rank - a.rank || b.gap - a.gap);
    return { rank: 1 + clubs.filter(club => club.ovr > own.ovr).length, size: clubs.length,
      ovr: own.ovr, gap: clubs[0].ovr - own.ovr, weakness: weaknesses[0] };
  }

  const BATTER_TOTALS = ['games','ab','hits','hr','rbi','steals'];
  const PITCHER_TOTALS = ['games','wins','saves','outs','earned','strikeouts'];

  function lifetime(player, line) {
    const totals = player.career ||= {};
    const keys = player.role === 'pitcher' ? PITCHER_TOTALS : BATTER_TOTALS;
    for (const key of keys) totals[key] = (totals[key] || 0) + (line[key] || 0);
  }

  function fan(state, team, delta) {
    const club = state.dynasty.clubs[team];
    club.fanMood = clamp(club.fanMood + delta, 0, 100);
  }

  function recordResult(state, result, regular) {
    if (!regular) return;
    const d = state.dynasty;
    for (const line of Object.values(result.box)) {
      const p = state.players[line.id];
      if (!p) continue;
      const key = line.team + ':' + line.id;
      const entry = d.careerArchive[key] ||= { id: p.id, name: p.name, role: p.role, team: line.team, pos: p.pos };
      entry.name = p.name;
      const season = (d.clubRecords ||= {})[key] ||= { ab: 0, hits: 0, outs: 0, earned: 0 };
      const keys = p.role === 'pitcher' ? PITCHER_TOTALS : BATTER_TOTALS;
      for (const stat of keys) if (line[stat]) entry[stat] = (entry[stat] || 0) + line[stat];
      season.ab += line.ab;
      season.hits += line.hits;
      season.outs += line.outs;
      season.earned += line.earned;
    }
    for (const [team, other] of [['home','away'], ['away','home']]) {
      const id = result[team];
      const club = state.dynasty.clubs[id];
      const outcome = Math.sign(result[team + 'Runs'] - result[other + 'Runs']);
      club.streak = outcome === Math.sign(club.streak) ? club.streak + outcome : outcome;
      fan(state, id, outcome + (club.streak === 5 ? 4 : club.streak === -5 ? -5 : 0));
      if (team === 'home') club.gate = (club.gate || 0) + Math.round(90 + club.fanMood * 1.4);
    }
  }

  function finance(state, id, { rank, champion, runnerUp, reachedPlayoffs }) {
    const club = state.dynasty.clubs[id];
    const bonus = champion ? 1200 : runnerUp ? 700 : reachedPlayoffs ? 400 : 0;
    fan(state, id, (reachedPlayoffs ? 10 : 0) + (champion ? 18 : 0) - (rank === 10 ? 10 : 0));
    const annualPayroll = payroll(state, id);
    const scale = seasonScale(state);
    const line = { gate: club.gate || 0, broadcast: Math.round(2000 * scale), bonus: Math.round(bonus * scale),
      salary: Math.round(annualPayroll * scale), investment: club.scoutBudget + club.devBudget,
      tax: Math.round(Math.max(0, annualPayroll - state.dynasty.salaryCap) * .5 * scale) };
    line.support = Math.max(0, line.salary + line.investment + line.tax - (club.funds + line.gate + line.broadcast + line.bonus));
    line.net = line.gate + line.broadcast + line.bonus + line.support - line.salary - line.investment - line.tax;
    club.funds += line.net;
    club.finance = line;
    club.gate = 0;
    club.streak = 0;
    if (id === state.team) state.funds = club.funds;
    return line;
  }

  function counts(players) {
    const bats = players.filter(p => p.role === 'batter').length;
    return { bats, arms: players.length - bats };
  }

  function report(state) {
    const active = Object.values(state.players).filter(p => p.rosterTier === 'active' && p.team);
    const average = read => active.reduce((sum, p) => sum + read(p), 0) / (active.length || 1);
    return { ovr: average(rating), age: average(p => p.age) };
  }

  return { ACTIVE, MINORS, SALARY_CAP, SOFT_CAP, BUDGETS, roleName, positionName, money, hash, random, range, rating, ranked,
    fairSalary, desiredSalary, contract, roster, payroll, fitsForeign, player, initialize, normalize, growth, retirementChance, honors,
    lifetime, fan, recordResult, finance, counts, report, rosterOutlook, leaguePower };
});
