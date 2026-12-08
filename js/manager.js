(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./rules'), require('./sim'), require('./league'), require('./dynasty'), require('./draft'), require('./trade'));
  } else root.Manager = factory(root.Rules, root.Sim, root.League, root.Dynasty, root.Draft, root.Trade);
})(globalThis, function (Rules, Sim, League, Dynasty, Draft, Trade) {
  'use strict';
  const POSITIONS = ['C', '1B', '2B', '3B', 'SS', 'LF', 'CF', 'RF', 'DH'];
  const LENGTHS = [18, 36, 72];
  const OFFSEASON = ['off_retire', 'off_fa', 'off_draft', 'off_camp'];
  const SPEEDS = { normal: 1050, fast: 440, turbo: 140 };
  const TACTICS = {
    swingAway: '강공', bunt: '번트', steal: '도루', hitAndRun: '히트앤런',
    pinchHit: '대타', pinchRun: '대주자', pitcherChange: '투수 교체', intentionalWalk: '고의사구'
  };
  const EFFECTS = {
    contact: '컨택', power: '파워', eye: '선구', speed: '주루', field: '수비', arm: '송구',
    velo: '구속', control: '제구', stamina: '체력', stuff: '구위', fatigueRecover: '피로 회복',
    xbhBonus: '장타 보정', infieldHitBonus: '내야안타 보정', whiffBonus: '헛스윙 보정'
  };

  const hash = (seed, key) => [...String(key)].reduce((value, char) =>
    Math.imul(value ^ char.charCodeAt(0), 16777619), seed) >>> 0;
  const statCap = key => key === 'velo' ? 170 : 99;
  const minStat = key => key === 'velo' ? 105 : 1;
  const ability = (player, key, value) => Sim.clamp(Math.round(value), minStat(key), statCap(key));
  const owned = (state, team) => Object.values(state.players).filter(player => player.team === team);
  const firstTeam = (state, team) => state.dynasty ? Dynasty.roster(state, team, 'active') : owned(state, team);
  const batterRating = p => p.stats.contact * .43 + p.stats.power * .31 + p.stats.eye * .16 + p.stats.speed * .10;
  const pitcherRating = p => (p.stats.velo - 105) * (100 / 65) * .30 +
    p.stats.control * .28 + p.stats.stuff * .27 + p.stats.stamina * .15;
  const clubIndex = (state, live = state.live) => live.match.teams.findIndex(club => club.id === state.team);
  const trainingCost = (player, key) => (key === 'velo' ? 2 : 1) + Number(player.stats[key] >= (key === 'velo' ? 156 : 84));
  const innings = outs => Math.floor(outs / 3) + ['','⅓','⅔'][outs % 3];

  function makePlayer(source, seed) {
    // Smooth bell-shaped age curve (21..34, peaking 26..29) prevents early multi-player retirement cliffs
    const h = hash(seed, source.id);
    const randomizedAge = 21 + Math.floor(((h % 14) + ((h >>> 8) % 15)) / 2);
    const age = source.age || (source.starter ? 20 : randomizedAge);
    const rookie = source.rookie ?? age <= 21;
    return { ...structuredClone(source), age, rookie, xp: 0, level: 1, injured: 0, workload: source.team ? 34 : 0,
      learned: [...(source.skills || [])], editRevision: null, editedStats: {} };
  }

  function autoRoster(players) {
    const bats = players.filter(p => p.role === 'batter').sort((a, b) => batterRating(b) - batterRating(a));
    const arms = players.filter(p => p.role === 'pitcher');
    if (bats.length < 9 || arms.length < 5) throw new Error('A club needs nine hitters and five pitchers');
    const used = new Set();
    const field = POSITIONS.map(pos => {
      const available = bats.filter(p => !used.has(p.id));
      const player = available.find(p => p.pos === pos) || available[0];
      used.add(player.id);
      return { id: player.id, pos, player };
    });
    const lineup = field.sort((a, b) => batterRating(b.player) - batterRating(a.player));
    const [slugger] = lineup.splice(0, 1);
    const leadoff = lineup.reduce((best, item, i) => item.player.stats.speed + item.player.stats.eye >
      lineup[best].player.stats.speed + lineup[best].player.stats.eye ? i : best, 0);
    lineup.unshift(...lineup.splice(leadoff, 1));
    lineup.splice(3, 0, slugger);
    const starters = arms.slice().sort((a, b) => Number(b.pitcherRole === 'SP') - Number(a.pitcherRole === 'SP') ||
      pitcherRating(b) - pitcherRating(a)).map(p => p.id);
    const rotationCount = Math.min(5, Math.max(arms.length - 2, Math.min(3, arms.length - 1)));
    const rotation = starters.slice(0, rotationCount);
    const bullpen = arms.filter(p => !rotation.includes(p.id)).sort((a, b) =>
      Number(a.pitcherRole === 'CL') - Number(b.pitcherRole === 'CL') || pitcherRating(b) - pitcherRating(a)).map(p => p.id);
    return { lineup: lineup.map(({ id, pos }) => ({ id, pos })), rotation, bullpen };
  }

  function create({ team, games = 36, seed = 1, dynasty = false, allowStory = true }, data, edits = {}) {
    if (!data.teams.some(club => club.id === team) || !LENGTHS.includes(games)) throw new RangeError('Unknown club or season length');
    const players = Object.fromEntries(data.players.map(p => [p.id, makePlayer(p, seed)]));
    const state = {
      version: 1, team, games, seed, season: 1, phase: 'regular', round: 0, funds: 1500, training: 12,
      players, orders: {}, results: [], records: {}, bracket: null, postRecords: {}, finalRecords: {},
      awards: null, lastResult: null, live: null, history: [], news: [], adjustments: { speed: 'normal', pauseAtKey: true }
    };
    if (dynasty) migrateDynasty(state, data, allowStory);
    else refreshMarket(state);
    applyEdits(state, edits);
    for (const club of data.teams) state.orders[club.id] = autoRoster(firstTeam(state, club.id));
    return state;
  }

  function migrateDynasty(state, data, allowStory = true) {
    if (state.live) throw new Error('진행 중인 경기를 마친 뒤 왕조 모드로 전환하세요.');
    if (!Dynasty.initialize(state, data.teams, allowStory)) return false;
    for (const { id } of data.teams) {
      for (const existing of Dynasty.roster(state, id)) {
        if (existing.injured >= 3) {
          existing.rosterTier = 'il';
          existing.ilDays = existing.injured;
        }
      }
      for (const prospect of Draft.reserves(state, id)) state.players[prospect.id] = prospect;
    }
    for (const player of Object.values(state.players)) {
      if (!player.team) delete state.players[player.id];
      if (player.source === 'legend') state.dynasty.usedLegends.push(player.id);
    }
    for (const { id } of data.teams) {
      rebuildDynastyOrder(state, id);
      assignClubNumbers(state, id);
    }
    if (state.results.length) {
      const d = state.dynasty;
      for (const line of Object.values(state.records)) {
        const p = state.players[line.id];
        if (!p?.team) continue;
        const key = line.team + ':' + line.id;
        d.careerArchive[key] = { ...line };
        d.clubRecords[key] = { ab:line.ab, hits:line.hits, outs:line.outs, earned:line.earned };
      }
      for (const result of state.results) Dynasty.recordResult(state, { ...result, box:{} }, true);
    }
    return true;
  }

  function assignClubNumbers(state, team) {
    Dynasty.normalize(state);
    const taken = new Set((state.dynasty.clubs[team]?.retiredNumbers || []).map(entry => entry.number));
    for (const p of Dynasty.roster(state, team)) {
      let number = p.number ?? 1;
      for (let tries = 0; tries < 100 && taken.has(number); tries++) number = (number + 1) % 100;
      p.number = taken.has(number) ? null : number;
      if (p.number !== null) taken.add(p.number);
    }
  }

  function recoverDynastyPlayer(state, player) {
    if (Dynasty.roster(state, player.team, 'active').length < Dynasty.ACTIVE) {
      player.rosterTier = 'active';
    } else {
      const minors = Dynasty.roster(state, player.team, 'minors').sort(Dynasty.ranked);
      player.rosterTier = 'minors';
      if (minors.length >= Dynasty.MINORS) {
        const released = minors.at(-1);
        released.prevTeam = released.team;
        released.team = null;
        released.rosterTier = 'free';
      }
    }
  }

  function dynastyRosterMove(state, id, tier) {
    const p = state.players[id];
    if (!state.dynasty || state.live || !p || p.team !== state.team ||
        !['regular','postseason','off_camp'].includes(state.phase)) throw new Error('경기와 오프시즌 진행 상태를 확인하세요.');
    const active = Dynasty.roster(state, state.team, 'active');
    const minors = Dynasty.roster(state, state.team, 'minors');
    const healthy = active.filter(member => member.role === p.role && !member.injured && member.id !== id);
    const minimum = p.role === 'batter' ? 9 : 5;
    if (tier === 'active' && p.rosterTier === 'minors') {
      const replacement = active.some(member => member.role === p.role && member.injured) ||
        Dynasty.roster(state, state.team, 'il').some(member => member.role === p.role);
      if (active.length >= Dynasty.ACTIVE || p.injured || p.demoteCooldown && !replacement) {
        throw new Error('1군 정원이나 강등 후 3경기 대기를 확인하세요.');
      }
      p.rosterTier = 'active';
      p.demoteCooldown = 0;
    } else if (tier === 'minors' && p.rosterTier === 'active') {
      if (minors.length >= Dynasty.MINORS || healthy.length < minimum) throw new Error('2군 정원 또는 1군 최소 인원을 확인하세요.');
      p.rosterTier = 'minors';
      p.demoteCooldown = 3;
    } else if (tier === 'il' && p.rosterTier === 'active' && p.injured >= 3) {
      p.rosterTier = 'il';
      p.ilDays = p.injured;
    } else if (tier === 'free' && p.rosterTier === 'minors' && !p.injured && state.phase === 'off_camp') {
      p.prevTeam = p.team;
      p.team = null;
      p.rosterTier = 'free';
    } else {
      throw new Error('선수의 현재 등록 상태에서 이동할 수 없습니다.');
    }
    addNews(state, p.name + ' · ' + ({ active:'1군 콜업', minors:'2군 강등', il:'부상자 명단 등록', free:'방출' }[tier]));
    rebuildDynastyOrder(state, state.team);
  }

  function matchBonuses(dynasty) {
    return dynasty ? { field: 24 + (dynasty.defense || 0), arm: 7, whiffBonus: 8 } : { field: 2 };
  }

  function unattendedMatch(state, data, game) {
    const rosters = matchRosters(state, data, game);
    const match = League.createMatch(game, rosters, hash(state.seed, state.season + ':' + game.id));
    if (state.dynasty) {
      for (const club of match.teams) {
        club.reliefPlan = { arms: club.pen, closer: club.pen.find(p => p.pitcherRole === 'CL') };
        club.reliefAtFatigue = true;
        club.bonuses = matchBonuses(state.dynasty);
      }
    }
    return match;
  }

  function rebuildDynastyOrder(state, team) {
    const members = Dynasty.roster(state, team);
    let active = members.filter(p => p.rosterTier === 'active');
    let bench;
    for (const [role, minimum] of [['batter', 9], ['pitcher', 5]]) {
      const required = minimum - active.filter(p => p.role === role && !p.injured).length;
      if (required <= 0) continue;
      bench ||= members.filter(p => p.rosterTier === 'minors' && !p.injured).sort(Dynasty.ranked);
      for (const player of bench.filter(p => p.role === role).slice(0, required)) {
        if (active.length >= Dynasty.ACTIVE) {
          const extra = [...active].sort(Dynasty.ranked).reverse().find(p =>
            active.filter(member => member.role === p.role && !member.injured && member.id !== p.id).length >=
            (p.role === 'batter' ? 9 : 5));
          if (!extra) break;
          extra.rosterTier = 'minors';
          active = active.filter(p => p.id !== extra.id);
        }
        player.rosterTier = 'active';
        player.demoteCooldown = 0;
        active.push(player);
      }
    }
    const order = state.orders[team];
    if (order && [...order.lineup.map(row => row.id), ...order.rotation, ...order.bullpen]
      .every(id => state.players[id]?.team === team && state.players[id].rosterTier === 'active') &&
      order.rotation.length + order.bullpen.length === active.filter(p => p.role === 'pitcher').length) return;
    state.orders[team] = autoRoster(active);
  }

  function applyEdits(state, edits) {
    let changed = false;
    for (const [id, edit] of Object.entries(edits)) {
      const player = state.players[id];
      if (!player || player.editRevision === edit.rev) continue;
      if (edit.name && player.name !== edit.name) {
        player.name = edit.name;
        changed = true;
      }
      player.editedStats ||= {};
      for (const [key, value] of Object.entries(edit.stats || {})) {
        if (Object.hasOwn(player.stats, key) && Number.isFinite(value) && player.editedStats[key] !== value) {
          const next = ability(player, key, value);
          changed ||= player.stats[key] !== next;
          player.stats[key] = next;
          player.editedStats[key] = value;
        }
      }
      player.editRevision = edit.rev;
    }
    return changed;
  }

  function rosterEdit(state, area, index, value) {
    if (state.live) throw new Error('경기 종료 후 편성할 수 있습니다.');
    const roster = state.orders[state.team];
    if (area === 'position') {
      const selected = roster.lineup[index];
      const other = roster.lineup.find(slot => slot.pos === value);
      if (!selected || !other) throw new RangeError('잘못된 수비 위치입니다.');
      [selected.pos, other.pos] = [other.pos, selected.pos];
      return;
    }
    if (area === 'lineup') {
      const row = roster.lineup[index];
      const player = state.players[value];
      if (!row || player?.team !== state.team || player.role !== 'batter' || (state.dynasty && player.rosterTier !== 'active')) throw new RangeError('타자를 선택하세요.');
      const other = roster.lineup.find(slot => slot.id === value);
      if (other) other.id = row.id;
      row.id = value;
      return;
    }
    const player = state.players[value];
    if (!['rotation', 'bullpen'].includes(area) || !roster[area][index] || player?.team !== state.team ||
        player.role !== 'pitcher') throw new RangeError('투수를 선택하세요.');
    const source = roster.rotation.includes(value) ? roster.rotation : roster.bullpen;
    const at = source.indexOf(value);
    if (at < 0) throw new RangeError('등록된 투수가 아닙니다.');
    [source[at], roster[area][index]] = [roster[area][index], value];
  }

  function autoLineup(state) {
    if (state.live) throw new Error('경기 종료 후 편성할 수 있습니다.');
    state.orders[state.team] = autoRoster(firstTeam(state, state.team));
  }

  const schedules = new Map();

  function calendar(state, data) {
    const ids = data.teams.map(team => team.id);
    if (!state.dynasty) return League.schedule(ids, state.games);
    const key = ids.join('|') + ':' + state.games;
    if (!schedules.has(key)) schedules.set(key, League.schedule(ids, state.games));
    return schedules.get(key);
  }

  function standings(state, data) {
    return League.standings(data.teams.map(team => team.id), state.results, hash(state.seed, state.season));
  }

  function fixture(state, data) {
    if (state.phase === 'postseason') return League.nextFixture(state.bracket);
    if (state.phase !== 'regular') return null;
    return calendar(state, data)[state.round]?.find(game => [game.home, game.away].includes(state.team)) || null;
  }

  function callup(team, pos) {
    const pitcher = pos === 'P';
    return {
      id: team + '-callup-' + pos, name: '긴급 콜업 ' + League.positionName(pos), role: pitcher ? 'pitcher' : 'batter',
      team, pos, rookie: false, skills: [], bats: 'R', throws: 'R',
      stats: pitcher ? { velo: 132, control: 44, stamina: 50, stuff: 43 } :
        { contact: 43, power: 37, eye: 45, speed: 52, field: 44, arm: 43 }
    };
  }

  function availableLineup(state, team) {
    const order = state.orders[team];
    const reserves = firstTeam(state, team).filter(p => p.role === 'batter' && !order.lineup.some(slot => slot.id === p.id) && !p.injured);
    return order.lineup.map(slot => {
      const current = state.players[slot.id];
      return { ...(current.injured ? reserves.shift() || callup(team, slot.pos) : current), pos: slot.pos };
    });
  }

  function matchRosters(state, data, field) {
    const build = id => {
      const team = data.teams.find(club => club.id === id);
      const setup = state.orders[id];
      const gameNumber = field.series ? (field.series.game - 1) % 2 : state.round;
      const offset = gameNumber % setup.rotation.length;
      const order = [...setup.rotation.slice(offset), ...setup.rotation.slice(0, offset)];
      const playable = ids => ids.map(id => state.players[id]).filter(p => !p.injured);
      const pool = playable([...order, ...setup.bullpen]);
      const pitcher = pool[0] || callup(id, 'P');
      const pen = [...playable(setup.bullpen), ...pool].filter((p, i, all) =>
        p.id !== pitcher.id && all.findIndex(member => member.id === p.id) === i);
      const lineup = availableLineup(state, id);
      const bench = firstTeam(state, id).filter(p => p.role === 'batter' && !p.injured && !lineup.some(hitter => hitter.id === p.id));
      return { ...team, lineup, pitcher, bench, pen, relief: pen.find(p => p.pitcherRole === 'CL') || pen[0], reliefAfter: 7 };
    };
    return { [field.away]: build(field.away), [field.home]: build(field.home) };
  }

  function startGame(state, data) {
    if (state.live || !['regular', 'postseason'].includes(state.phase)) throw new Error('경기를 시작할 수 없습니다.');
    const field = fixture(state, data);
    if (!field) throw new Error('남은 경기가 없습니다.');
    const rosters = structuredClone(matchRosters(state, data, field));
    const match = League.createMatch({ ...field }, rosters, hash(state.seed, state.season + ':' + field.id));
    // Manager changes are explicit. The staff shares the league's pitching and box score.
    match.pitchers = match.teams.map(club => club.pitcher);
    state.live = { match, log: [], dismissed: [], pauseCount: 0, cards: [], remainingCards: field.series ? 2 : 1,
      used: match.teams.map(club => [club.pitcher.id]), recovery: {}, last: null };
    return field;
  }

  function strengthen(player, effect) {
    const stats = { ...player.stats };
    for (const [key, amount] of Object.entries(effect)) {
      if (Object.hasOwn(stats, key)) stats[key] = ability(player, key, stats[key] + amount);
    }
    return { ...player, stats };
  }

  function context(state, data) {
    const { live } = state;
    const original = League.context(live.match, data.skills);
    const { side, game } = original;
    const mine = clubIndex(state);
    const batting = mine === side;
    const bonuses = matchBonuses(state.dynasty);
    let current = { ...original, fatigueRecover: live.recovery[original.pitcher.id] || 0 };
    for (const card of live.cards) {
      if (game.inning < card.inning || game.inning >= card.inning + card.effect.duration) continue;
      const { effect } = card;
      if (batting && ['team_bat', 'team_all'].includes(effect.scope)) {
        current.batter = strengthen(current.batter, effect);
        if (effect.speed) current.runners = current.runners.map(p => strengthen(p, effect));
        for (const key of ['xbhBonus', 'infieldHitBonus']) bonuses[key] = (bonuses[key] || 0) + (effect[key] || 0);
      }
      if (!batting && ['pitcher', 'team_all'].includes(effect.scope) && (!card.pitcher || card.pitcher === current.pitcher.id)) {
        current.pitcher = strengthen(current.pitcher, effect);
        bonuses.whiffBonus = (bonuses.whiffBonus || 0) + (effect.whiffBonus || 0);
      }
      if (!batting && effect.scope === 'team_field') {
        bonuses.field = (bonuses.field || 0) + effect.field;
        bonuses.arm = (bonuses.arm || 0) + effect.arm;
      }
    }
    return { ...current, bonuses, batting, mine };
  }

  function keyMoment(state, data) {
    if (!state.live || !state.adjustments.pauseAtKey) return null;
    const { match } = state.live;
    const { inning } = match.state;
    const limit = state.adjustments.keyLimit ?? 3;
    const used = state.live.pauseCount || 0;
    const available = inning < 7 ? Math.max(0, limit - 2) : inning < 9 ? Math.max(0, limit - 1) : limit;
    if (match.state.finished || clubIndex(state) < 0 || used >= available) return null;
    const options = context(state, data);
    const { game, batting } = options;
    const gap = Math.abs(game.scores[0] - game.scores[1]);
    const risp = Boolean(game.bases[1] || game.bases[2]);
    const fatigue = Sim.matchup(options).fatigue;
    const alerts = [
      [match.fixture.series && ((game.inning >= 7 && gap <= 2) || (risp && gap <= 1)), 'post', '포스트시즌 승부처'],
      [!batting && fatigue > 0.7, 'fatigue-' + options.pitcher.id, '투수 체력 30% 미만'],
      [risp && gap <= 2, 'risp', '득점권 · 2점 차 이내'],
      [game.inning >= 7 && gap <= 1, 'close', '7회 이후 · 동점 또는 1점 차'],
      [game.inning >= game.innings, 'final', '마지막 이닝 · 승부처']
    ];
    const half = game.inning + ':' + game.half + ':';
    const active = alerts.filter(([condition]) => condition).map(([, kind, title]) => ({ id: half + kind, title }));
    const cue = state.live.dismissed.some(id => id.startsWith(half)) ? null : active[0];
    return cue ? { ...cue, ids: active.map(item => item.id) } : null;
  }

  function dismiss(state, data, counted = false) {
    const cue = keyMoment(state, data);
    if (cue && counted) state.live.pauseCount = (state.live.pauseCount || 0) + 1;
    if (cue) for (const id of cue.ids) {
      if (!state.live.dismissed.includes(id)) state.live.dismissed.push(id);
    }
  }

  function optionsFor(state, data) {
    const { live } = state;
    if (!live || live.match.state.finished || clubIndex(state) < 0) return {};
    const { game, batting, mine, batter } = context(state, data);
    const club = live.match.teams[mine];
    const bench = club.bench.filter(player => !live.used[mine].includes(player.id));
    return {
      swingAway: batting, bunt: batting && game.bases.some(Boolean) && game.outs < 2,
      steal: batting && Boolean(Sim.stealTarget(game)),
      hitAndRun: batting && game.outs < 2 && Boolean(Sim.stealTarget(game)),
      pinchHit: batting ? bench : [],
      pinchRun: batting && game.bases.some(id => id && id !== batter.id) ? bench : [],
      pitcherChange: !batting ? club.pen.filter(player => !live.used[mine].includes(player.id)) : [],
      intentionalWalk: !batting
    };
  }

  function line(live, text, extra = {}) {
    live.log.push({ text, ...extra });
    if (live.log.length > 60) live.log.shift();
  }

  function cardAllowed(card, options) {
    const scope = card.effect.scope;
    return options.mine >= 0 && (card.id !== 'miracle_ninth' || options.game.inning >= 9) &&
      (options.batting ? !['pitcher', 'team_field'].includes(scope) : scope !== 'team_bat');
  }

  function useCard(state, id, data) {
    const live = state.live;
    const card = data.managerCards.find(value => value.id === id);
    if (!live || !live.remainingCards || !card || live.match.state.finished) throw new Error('작전 카드를 사용할 수 없습니다.');
    const options = context(state, data);
    const effect = card.effect;
    if (!cardAllowed(card, options)) throw new Error('이닝과 공수에 맞는 카드를 고르세요.');
    live.remainingCards--;
    const arm = effect.scope === 'pitcher' ? options.pitcher.id : null;
    live.cards.push({ id, inning: live.match.state.inning, pitcher: arm, effect });
    if (effect.fatigueRecover) live.recovery[options.pitcher.id] = (live.recovery[options.pitcher.id] || 0) + effect.fatigueRecover;
    const details = Object.keys(effect).filter(key => EFFECTS[key]).map(key => EFFECTS[key] + ' +' + effect[key]).join(' · ');
    line(live, '[작전 성공!] ' + card.name + ' · ' + details, { tactical: true });
  }

  function replace(state, tactic, id, base, data) {
    const live = state.live;
    const choices = optionsFor(state, data)[tactic];
    const player = choices?.find(p => p.id === id);
    if (!player) throw new Error('교체 가능한 선수를 고르세요.');
    const { match } = live;
    const { mine, pitcher } = context(state, data);
    let previous;
    if (tactic === 'pitcherChange') {
      League.changePitcher(match, mine, player);
      previous = pitcher.name;
    } else {
      const order = match.teams[mine].lineup;
      const slot = tactic === 'pinchHit' ? match.order[mine] % order.length :
        order.findIndex(p => p.id === match.state.bases[base]);
      if (slot < 0 || (tactic === 'pinchRun' && (!Number.isInteger(base) || base < 0 || base > 2))) {
        throw new RangeError('교체할 주자를 고르세요.');
      }
      previous = order[slot].name;
      League.replaceBatter(match, mine, slot, player, tactic === 'pinchRun' ? base : null);
    }
    live.used[mine].push(player.id);
    line(live, '[작전 성공!] ' + TACTICS[tactic] + ' · ' + previous + ' → ' + player.name +
      (tactic === 'pinchRun' ? ' · 주력 ' + player.stats.speed :
        tactic === 'pitcherChange' ? ' · 제구 ' + player.stats.control : ' · 컨택 ' + player.stats.contact), { tactical: true });
  }

  function play(state, options, result, { pitch = true, manual = false, tactic } = {}) {
    const live = state.live;
    const current = League.applyPlay(live.match, options, result, { pitch, manual });
    if (live.brief) return current;
    const { play, previous } = current;
    const fielders = live.match.teams[1 - options.side].lineup;
    const featured = result.greatPlay ? [options.pitcher, ...fielders].find(player => player.id === result.fielder) :
      !pitch && options.runners.find(player => player.id === play.actions[0]?.runner);
    League.trackBroadcast(live.match, current, featured?.name || options.batter.name);
    if (play.plateEnded || play.halfEnded || !pitch || manual) live.last = {
      inning: previous.inning, half: previous.half, kind: play.kind, batter: options.batter.name,
      runs: play.runs, finished: play.state.finished, actions: play.actions, bases: previous.bases, sequence: live.match.plays,
      outs: (play.halfEnded ? 3 : play.state.outs) - previous.outs
    };
    if (!play.plateEnded && !play.halfEnded && pitch && !tactic) return current;
    const successful = tactic === 'intentionalWalk' || tactic === 'steal' && play.kind === 'steal' ||
      tactic === 'bunt' && ['sacrificeBunt', 'single'].includes(play.kind) ||
      ['swingAway', 'hitAndRun'].includes(tactic) && (Object.hasOwn(Rules.HITS, play.kind) || play.runs);
    const rates = tactic === 'bunt' && Sim.buntRates(options);
    const bonus = {
      swingAway: '장타 확률↑ · 헛스윙 확률↑', bunt: rates && '진루 ' + Math.round(rates.advance * 100) + '% · 안타 ' + Math.round(rates.hit * 100) + '%',
      steal: tactic === 'steal' && '성공률 ' + Math.round(Sim.stealRate(options) * 100) + '%',
      hitAndRun: '단타 때 1→3루 +42%p · 추격 스윙 증가', intentionalWalk: '1루 강제 진루'
    }[tactic];
    const tag = tactic ? (successful ? '[작전 성공!] ' : '[작전 결과] ') + TACTICS[tactic] + ' · ' : '';
    const runner = tactic === 'steal' && options.runners.find(player => player.id === play.actions[0]?.runner);
    const description = previous.inning + '회 ' + (previous.half === 'top' ? '초' : '말') + ' · ' +
      (runner?.name || options.batter.name) + ' · ';
    line(live, tag + description + Rules.LABELS[play.kind] + (play.runs ? ' · ' + play.runs + '득점' : '') +
      (bonus ? ' · ' + bonus : ''), { kind: play.kind, tactical: !!tactic });
    return current;
  }

  function autoRelief(state, data, unattended) {
    const live = state.live;
    const { match } = live;
    const side = Rules.battingSide(match.state);
    const defense = 1 - side;
    const game = match.state;
    const mine = clubIndex(state);
    const pitcher = League.pitcherAt(match, defense);
    const club = match.teams[defense];
    const candidates = club.pen.filter(p => !live.used[defense].includes(p.id));
    if (!candidates.length) return;
    const pitches = match.pitches[pitcher.id] || 0;
    const fatigue = live.cards.length ? Sim.matchup(context(state, data)).fatigue :
      Math.max(0, Sim.fatigueLevel(pitches, pitcher.stats.stamina) - (live.recovery[pitcher.id] || 0) / 100);
    const target = (unattended || mine !== defense) &&
      (fatigue >= 0.90 || (mine !== defense && game.inning >= 8 && pitches >= 65));
    if (target) {
      const next = game.inning >= 8 ? candidates.find(p => p.pitcherRole === 'CL') || candidates[0] : candidates[0];
      League.changePitcher(match, defense, next);
      live.used[defense].push(next.id);
      line(live, club.short + ' 투수 교체 · ' + pitcher.name + ' → ' + next.name);
    }
  }

  function step(state, data, tactic = null, { unattended = false } = {}) {
    const { live } = state;
    if (!live || live.match.state.finished) return null;
    if (tactic && optionsFor(state, data)[tactic] !== true) throw new Error('현재 상황에서 이 작전을 지시할 수 없습니다.');
    if (tactic) dismiss(state, data);
    if (!tactic) autoRelief(state, data, unattended);
    const { match } = live;
    let outcome;
    for (let n = 0; n < 120; n++) {
      if (match.plays >= 6000) throw new Error('경기 진행 한도를 초과했습니다.');
      const current = { ...context(state, data), tactic, pitcherFx: match.activePitch?.fx, batterFx: match.activeBat?.skill.fx };
      const rng = League.randomForPlay(match);
      const instruction = tactic ? Sim.tacticPlay(current, rng) : null;
      if (instruction) return play(state, current, instruction, { pitch: tactic === 'bunt', tactic });
      const ratings = Sim.matchup(current);
      const pitch = Sim.makeRecordedPitch(current, rng, ratings);
      delete match.activePitch;
      const result = Sim.resolvePitch({ ...current, pitch }, rng, ratings);
      outcome = play(state, current, result, { tactic: undefined });
      if (outcome.play.plateEnded || outcome.play.halfEnded || match.state.finished) {
        if (tactic) {
          // Only the completed plate appearance receives a tactic call.
          const success = Object.hasOwn(Rules.HITS, outcome.play.kind) || outcome.play.runs > 0;
          const entry = live.log.at(-1);
          entry.text = (success ? '[작전 성공!] ' : '[작전 결과] ') + TACTICS[tactic] + ' · ' + entry.text +
            (tactic === 'hitAndRun' ? ' · 단타 때 1→3루 +42%p · 추격 스윙 증가' : ' · 장타 확률↑ · 헛스윙 확률↑');
          entry.tactical = true;
        }
        return outcome;
      }
    }
    throw new RangeError('타석 진행 한도를 초과했습니다.');
  }

  function manualPlay(state, result, data, options = {}) {
    return play(state, context(state, data), result, { ...options, manual: options.pitch !== false });
  }

  function recordGame(state, result, data, regular) {
    const { box, decisions, ...summary } = result;
    if (state.dynasty) Dynasty.recordResult(state, result, regular);
    if (regular) {
      state.results.push(summary);
      state.records = League.addBox(state.records, box);
    } else {
      state.postRecords = League.addBox(state.postRecords, box);
      if (state.bracket.current.id === 'ks') state.finalRecords = League.addBox(state.finalRecords, box);
      state.bracket = League.recordPostseason(state.bracket, summary);
    }
    for (const current of Object.values(state.players)) {
      if (current.team !== result.home && current.team !== result.away) continue;
      current.injured = Math.max(0, current.injured - 1);
      if (state.dynasty) {
        current.workload = Math.max(0, current.workload - (current.role === 'pitcher' ? 24 : 10));
        current.demoteCooldown = Math.max(0, current.demoteCooldown - 1);
        if (current.rosterTier === 'il') {
          current.ilDays = current.injured;
          if (!current.ilDays) recoverDynastyPlayer(state, current);
        } else if (current.rosterTier === 'minors' && current.age <= 25 && regular) {
          current.farmGames = (current.farmGames || 0) + 1;
          gainXP(state, current, 18, data);
        }
      } else {
        current.workload = Math.max(0, current.workload - (current.role === 'pitcher' ? 20 : 8 + Math.max(0, current.workload - 55) * 0.20));
      }
    }
    for (const value of Object.values(box)) {
      const player = state.players[value.id];
      if (!player) continue;
      const pitcher = player.role === 'pitcher';
      gainXP(state, player, 10 + (pitcher ? value.outs + value.strikeouts * 2 : value.hits * 4 + value.hr * 5 + value.pa), data);
      const work = state.dynasty ? (pitcher ? value.outs * 2.8 : value.pa * 1.65) : (pitcher ? value.outs * 3.4 : value.pa * 2.45);
      player.workload = Sim.clamp(player.workload + work, 0, 100);
      const risk = state.dynasty ? .0038 + (player.workload >= 72 ? .015 + (player.workload - 72) * .0012 : 0) :
        (player.workload >= 54 ? .028 + (player.workload - 54) * .0004 : 0);
      const rng = Sim.seededRandom(hash(state.seed, state.season + ':' + result.id + ':' + player.id));
      if (rng() < risk) {
        if (state.dynasty) {
          const severity = rng();
          player.injured = severity < .71 ? Dynasty.range(rng, 2, 4) :
            severity < .96 ? Dynasty.range(rng, 5, 10) : Dynasty.range(rng, 12, 20);
          const club = state.dynasty.clubs[player.team];
          club.injuries = (club.injuries || 0) + 1;
          if (player.injured >= 5) {
            player.rosterTier = 'il';
            player.ilDays = player.injured;
          }
        } else player.injured = 2 + Math.floor(rng() * 2);
        if (player.team === state.team) addNews(state, player.name + ' 부상 · ' + player.injured + '경기 회복');
      }
    }
    if (state.dynasty) for (const id of [result.away,result.home]) rebuildDynastyOrder(state, id);
    if ([result.away, result.home].includes(state.team)) {
      const won = (result.home === state.team) === (result.homeRuns > result.awayRuns);
      if (!state.dynasty) state.funds += won ? 120 : 75;
      state.training += 3;
      state.lastResult = summary;
    }
  }

  function gainXP(state, player, amount, data) {
    player.xp += amount;
    const levels = data.levels || [];
    for (let next = player.level; next < levels.length && levels[next].xp <= player.xp; next++) {
      const level = levels[next];
      player.level = level.level;
      const eligible = data.skills.filter(skill => !player.learned.includes(skill.id) &&
        (skill.role === player.role || skill.role === 'both') && !skill.unlock?.event &&
        (skill.unlock?.level || 1) <= player.level &&
        Object.entries(skill.unlock?.stat || {}).every(([key, required]) => player.stats[key] >= required));
      if (!eligible.length) continue;
      const acquired = eligible[hash(state.seed, player.id + ':' + level.level) % eligible.length];
      player.learned.push(acquired.id);
      const equipped = player.skills.map(id => data.skills.find(skill => skill.id === id)).filter(Boolean);
      if (acquired.kind === 'passive' ? equipped.filter(skill => skill.kind === 'passive').length < 4 :
        !equipped.some(skill => skill.kind !== 'passive')) player.skills.push(acquired.id);
      if (player.team === state.team) addNews(state, player.name + ' Lv.' + player.level + ' · ' + acquired.name + ' 획득');
    }
  }

  function addNews(state, text) {
    state.news.unshift(text);
    state.news.length = Math.min(18, state.news.length);
  }

  function complete(state, data) {
    const live = state.live;
    if (!live?.match.state.finished) throw new Error('경기를 먼저 마치세요.');
    const result = League.result(live.match);
    const regular = state.phase === 'regular';
    if (regular) {
      for (const game of calendar(state, data)[state.round]) {
        const outcome = game.id === result.id ? result : League.result(League.playUntil(
          unattendedMatch(state, data, game), data.skills));
        recordGame(state, outcome, data, true);
      }
      state.round++;
      if (state.round === state.games) {
        state.phase = 'postseason';
        for (const player of Object.values(state.players)) {
          player.injured = Math.max(0, player.injured - 2);
          if (state.dynasty && player.rosterTier === 'il') {
            player.ilDays = player.injured;
            if (!player.ilDays) recoverDynastyPlayer(state, player);
          }
          player.workload = Math.max(0, player.workload - 35);
        }
        state.bracket = League.beginPostseason(standings(state, data), data.league.postseason);
      }
    } else {
      recordGame(state, result, data, false);
      if (state.bracket.champion) {
        state.phase = 'summary';
        state.awards = League.awards(state.records, state.finalRecords, state.bracket.champion);
        if (state.dynasty) settleDynasty(state, data);
      }
    }
    state.latestResult = { id: result.id, away: result.away, home: result.home, awayRuns: result.awayRuns, homeRuns: result.homeRuns };
    state.lastBroadcast = live.log.slice(-12);
    state.lastGameReport = live.brief ? null : League.broadcastReport(live.match, result);
    state.live = null;
    if (regular && state.dynasty && state.phase === 'regular' && state.round <= state.dynasty.tradeDeadlineRound) updateTradeMarket(state, data);
    return result;
  }

  function finishGame(state, data, { brief = false } = {}) {
    if (!state.live) startGame(state, data);
    if (brief && state.dynasty) state.live.brief = true;
    while (!state.live.match.state.finished) step(state, data, null, { unattended: true });
    return complete(state, data);
  }

  function train(state, id, key, data) {
    const player = state.players[id];
    const cost = player && trainingCost(player, key);
    if (state.live || !player || player.team !== state.team || !Object.hasOwn(player.stats, key) ||
        player.stats[key] >= statCap(key) || state.training < cost) throw new Error('훈련 포인트나 능력치를 확인하세요.');
    state.training -= cost;
    player.stats[key]++;
    gainXP(state, player, 14, data);
    addNews(state, player.name + ' · ' + EFFECTS[key] + ' +1');
  }

  function refreshMarket(state) {
    const free = Object.values(state.players).filter(player => !player.team);
    const levels = [55, 62, 68, 74, 80, 84];
    if (hash(state.seed, 'FA:' + state.season) % 5 === 0) levels.push(92);
    const templates = (state.marketTemplates ||= free.map(player => ({ ...player })));
    if (!templates.length) return;
    for (const index of levels.keys()) {
      const template = templates[index % templates.length];
      const id = 'free-' + state.season + '-' + index;
      const rng = Sim.seededRandom(hash(state.seed, id));
      const center = levels[index];
      const stats = Object.fromEntries(Object.keys(template.stats).map(key => [key,
        ability(template, key, key === 'velo' ? 105 + center * 0.65 + rng() * 4 : center + rng() * 10 - 5)]));
      state.players[id] = makePlayer({ ...template, id,
        name: index >= templates.length ? '윤재헌' : template.name, stats, age: 22 + Math.floor(rng() * 12), voiceSource: template.voiceSource || template.id, starter: false }, state.seed);
    }
    for (const player of free) delete state.players[player.id];
  }

  function legendId(record) {
    return 'legend-' + (record.careerId || record.id);
  }

  function market(state, legends = []) {
    if (state.dynasty) {
      const off = state.dynasty.offseason;
      const entries = [...(off?.faPool || []).map(id => state.players[id]).filter(p => p && !p.team)];
      const known = new Set(entries.map(p => p.id));
      if (state.dynasty.allowStory) for (const record of legends) {
        const player = Draft.injectLegend(state, record);
        if (player && !known.has(player.id)) {
          entries.push(player);
          known.add(player.id);
        }
      }
      return entries.map(player => ({ id: player.id, player, cost: Draft.desired(player).salary }));
    }
    const free = Object.values(state.players).filter(player => !player.team).map(player => ({
      id: player.id, player, cost: 250 + Math.round((player.role === 'pitcher' ? pitcherRating(player) : batterRating(player)) * 7)
    }));
    const available = new Map();
    for (const record of legends) {
      const player = record?.player;
      if (!player?.stats || !record.id || !['batter', 'pitcher'].includes(player.role) ||
          !Object.values(player.stats).every(Number.isFinite)) continue;
      const id = legendId(record);
      if (state.players[id] || available.has(id)) continue;
      const level = Number.isInteger(record.level) && record.level > 0 ? record.level : 1;
      const skills = Array.isArray(player.skills) ? player.skills : [];
      available.set(id, { id, player: { ...player, skills }, record, level, cost: 540 + Math.min(540, level * 20) });
    }
    return [...free, ...available.values()];
  }

  function sign(state, id, legends, data) {
    if (state.dynasty) throw new Error('왕조 선수는 오프시즌 FA 협상에서 계약하세요.');
    const contract = market(state, legends).find(entry => entry.id === id);
    if (state.live || !contract || !Number.isFinite(state.funds) || state.funds < contract.cost) throw new Error('영입 자금과 선수 상태를 확인하세요.');
    const player = contract.record ? makePlayer({ ...contract.player, id, starter: false, rookie: false,
      age: 22 + (contract.record.season || 1) }, state.seed) : contract.player;
    if (contract.record) {
      player.level = Math.min(data.levels.at(-1).level, contract.level);
      player.xp = data.levels.find(level => level.level === player.level)?.xp || 0;
      player.learned = Array.isArray(contract.record.known) ? [...contract.record.known] : [...player.skills];
      player.source = 'legend';
    }
    player.team = state.team;
    state.players[id] = player;
    state.funds -= contract.cost;
    if (player.role === 'pitcher') state.orders[state.team].bullpen.unshift(id);
    addNews(state, player.name + ' 영입 · ' + contract.cost + '만 원');
  }

  function nextSeason(state, data, games = state.games) {
    if (state.dynasty) {
      if (state.phase !== 'off_camp' || !LENGTHS.includes(games)) throw new Error('스프링캠프를 먼저 마치세요.');
      openDynastySeason(state, data, games);
      return;
    }
    if (state.phase !== 'summary' || !LENGTHS.includes(games)) throw new Error('시즌 결산 후 다음 시즌을 시작하세요.');
    state.history.push({ season: state.season, champion: state.bracket.champion,
      rank: standings(state, data).findIndex(row => row.id === state.team) + 1 });
    state.season++;
    refreshMarket(state);
    state.games = games;
    state.phase = 'regular';
    state.round = 0;
    state.funds += 450;
    state.training += 10;
    for (const player of Object.values(state.players)) {
      player.age++;
      if (state.records[player.id]?.games || state.postRecords[player.id]?.games) player.rookie = false;
      player.injured = player.workload = 0;
      const random = Sim.seededRandom(hash(state.seed, state.season + ':' + player.id));
      for (const key of Object.keys(player.stats)) {
        const growth = random();
        const change = player.age <= 25 && growth < 0.54 ? 1 : player.age >= 34 && growth < 0.54 ? -1 : 0;
        player.stats[key] = ability(player, key, player.stats[key] + change);
      }
    }
    Object.assign(state, { results: [], records: {}, bracket: null, postRecords: {}, finalRecords: {}, awards: null,
      lastResult: null, latestResult: null, lastBroadcast: [], lastGameReport: null, live: null });
  }

  function settleDynasty(state, data) {
    Dynasty.normalize(state);
    const d = state.dynasty;
    if (d.leagueHistory.some(entry => entry.season === state.season)) return;
    const rows = standings(state, data);
    const champion = state.bracket.champion;
    const runnerUp = state.bracket.history.at(-1)?.teams.find(id => id !== champion);
    const winners = new Set([state.awards.mvp?.id, state.awards.seriesMvp?.id]);
    const clubs = {};
    for (const [index, row] of rows.entries()) {
      const id = row.id;
      const outcome = id === champion ? '우승' : id === runnerUp ? '준우승' :
        state.bracket.history.find(series => series.teams.includes(id) &&
          !state.bracket.history[series.index + 1]?.teams.includes(id))?.name || '정규시즌';
      const rank = index + 1;
      clubs[id] = { rank, wins: row.wins, losses: row.losses, ties: row.ties, outcome,
        injuries: d.clubs[id].injuries || 0 };
      d.clubs[id].injuries = 0;
      Dynasty.finance(state, id, { rank, champion: id === champion, runnerUp: id === runnerUp, reachedPlayoffs: rank <= 5 });
    }
    for (const player of Object.values(state.players)) {
      if (!player.team) continue;
      if (state.records[player.id]) Dynasty.lifetime(player, state.records[player.id]);
      player.clubSeasons++;
      player.clubHonors += Number(player.team === champion) + Number(winners.has(player.id));
    }
    for (const [key, line] of Object.entries(d.clubRecords || {})) {
      const entry = d.careerArchive[key];
      if (!entry) continue;
      if (line.ab >= state.games * 2) entry.bestAvg = Math.round(Math.max(entry.bestAvg || 0, line.hits / line.ab) * 10000) / 10000;
      if (line.outs >= state.games * 2) entry.bestEra = Math.round(Math.min(entry.bestEra ?? Infinity, line.earned * 27 / line.outs) * 100) / 100;
    }
    d.clubRecords = {};
    const stats = Object.values(state.records);
    const atBats = stats.reduce((sum, line) => sum + line.ab, 0);
    const batting = stats.reduce((sum, line) => sum + line.hits, 0) / (atBats || 1);
    if (atBats) d.defense = Sim.clamp(Math.round((batting - .268) * 340), 0, 9);
    const myRank = clubs[state.team].rank;
    const balance = Dynasty.report(state);
    d.balance = Sim.clamp(Math.round((70.3 - balance.ovr) * 4.5) / 2, -4.5, 3.5);
    d.leagueHistory.push({ season: state.season, champion, runnerUp, clubs, myRank, balance,
      mvp: state.awards.mvp?.name, rookie: state.awards.rookie?.name, seriesMvp: state.awards.seriesMvp?.name });
    state.history.push({ season: state.season, rank: myRank, champion });
  }

  function compactCareerArchive(state) {
    const d = state.dynasty;
    const archive = d?.careerArchive;
    if (!archive) return;
    const keep = new Set();
    for (const club of Object.values(d.clubs)) {
      for (const item of club.retiredNumbers || []) keep.add(item.playerId);
    }
    const statDefs = [
      ['hits', 'batter', false], ['hr', 'batter', false], ['rbi', 'batter', false], ['steals', 'batter', false], ['bestAvg', 'batter', false],
      ['wins', 'pitcher', false], ['saves', 'pitcher', false], ['strikeouts', 'pitcher', false], ['bestEra', 'pitcher', true]
    ];
    const byClub = {};
    for (const [key, entry] of Object.entries(archive)) {
      const clubId = entry.team || key.split(':')[0];
      (byClub[clubId] ||= []).push([key, entry]);
    }
    for (const list of Object.values(byClub)) {
      for (const [stat, role, asc] of statDefs) {
        const leaders = list.filter(([, e]) => e.role === role && Number.isFinite(e[stat]))
          .sort((a, b) => (a[1][stat] - b[1][stat]) * (asc ? 1 : -1)).slice(0, 8);
        for (const [key] of leaders) keep.add(key);
      }
    }
    for (const [key, entry] of Object.entries(archive)) {
      const pid = entry.id || key.split(':').at(-1);
      const active = state.players[pid];
      const games = entry.games || 0;
      const sameClub = active && active.team === entry.team;
      if (!sameClub && !keep.has(key) && !keep.has(pid) && games < 60) {
        delete archive[key];
        continue;
      }
      for (const stat of ['games','ab','hits','hr','rbi','steals','wins','saves','outs','earned','strikeouts']) {
        if (entry[stat] === 0) delete entry[stat];
      }
    }
  }

  function numberRetirement(state, id) {
    Dynasty.normalize(state);
    const club = state.dynasty?.clubs[state.team];
    const retired = state.dynasty?.offseason?.retired.find(p => p.id === id);
    const list = club ? (club.retiredNumbers ||= []) : [];
    if (state.phase !== 'off_retire' || !retired?.eligible || retired.team !== state.team ||
        list.some(item => item.playerId === id)) throw new Error('영구결번 자격을 확인하세요.');
    const number = retired.number;
    if (list.some(item => item.number === number)) throw new Error('이미 헌액된 등번호입니다.');
    list.push({ number, playerId: id, name: retired.name, pos: retired.pos, season: state.season,
      career: retired.career, honors: retired.honors, portrait: retired.portrait });
    Dynasty.fan(state, state.team, 5);
    addNews(state, retired.name + ' · 등번호 ' + number + ' 영구결번');
  }

  function openRetirement(state, data) {
    settleDynasty(state, data);
    const d = state.dynasty;
    d.offseason = {
      retired: [], faPool: [], faRound: 0, offers: {}, negotiations: {},
      draftPool: [], draftOrder: [], draftPickIndex: 0, picks: [], growthReport: []
    };
    const honorees = new Set([state.awards.mvp, state.awards.seriesMvp, ...state.awards.gloves].filter(Boolean).map(line => line.id));
    for (const player of Object.values(state.players)) {
      const games = state.records[player.id]?.games || 0;
      const chance = Dynasty.retirementChance(player, games, state.games, honorees.has(player.id));
      if (Dynasty.random(state, 'retire:' + player.id)() >= chance) continue;
      // Only club players and genuine veterans (34+) enter the retirement hall list; young unsigned FAs exit quietly.
      if (player.team || player.age >= 34) {
        d.offseason.retired.push({ id: player.id, name: player.name, team: player.team, pos: player.pos, number: player.number,
          age: player.age, portrait: player.portrait, eligible: Number.isInteger(player.number) && Dynasty.honors(player),
          career: player.career, honors: player.clubHonors });
      }
      delete state.players[player.id];
    }
    compactCareerArchive(state);
    state.phase = 'off_retire';
    const mine = d.offseason.retired.filter(p => p.team === state.team);
    if (mine.length) addNews(state, mine.map(p => p.name).join(', ') + ' 은퇴');
  }

  function openFreeAgency(state, legends) {
    Dynasty.normalize(state);
    const off = state.dynasty.offseason;
    for (const player of Object.values(state.players)) {
      if (!player.team) {
        if ((player.freeSeasons || 0) >= 2 || ((player.freeSeasons || 0) >= 1 && Dynasty.rating(player) < 65)) {
          delete state.players[player.id];
          continue;
        }
        off.faPool.push(player.id);
        continue;
      }
      // Expiring players keep their previous club for loyalty and renewal rights.
      if (--player.contract.years > 0) continue;
      player.prevTeam = player.team;
      player.team = null;
      player.rosterTier = 'free';
      off.faPool.push(player.id);
    }
    for (const prospect of Draft.marketSupply(state)) {
      state.players[prospect.id] = prospect;
      off.faPool.push(prospect.id);
    }
    if (state.dynasty.allowStory) {
      for (const record of legends) {
        const prospect = Draft.injectLegend(state, record);
        if (!prospect) continue;
        state.players[prospect.id] = prospect;
        off.faPool.push(prospect.id);
      }
    }
    state.phase = 'off_fa';
  }

  function canSign(state, player, team, salary, members = Dynasty.roster(state, team), automated = false) {
    const d = state.dynasty;
    const club = d.clubs[team];
    const renewal = player.prevTeam === team;
    const userManual = team === state.team && !automated;
    const cap = renewal && userManual ? d.softCap : userManual ? d.salaryCap : Math.floor(d.salaryCap * .92);
    if (members.length >= Dynasty.ACTIVE + Dynasty.MINORS) return '구단 정원이 찼습니다.';
    if (!Dynasty.fitsForeign(members, [player])) return '외국인 보유 한도를 확인하세요.';
    if (members.reduce((sum, p) => sum + p.contract.salary, salary) > cap) return '연봉 상한을 초과합니다.';
    if (club.funds < Math.round(salary * .1) && userManual) return '계약금이 부족합니다.';
    return '';
  }

  function employ(state, player, team, terms) {
    const club = state.dynasty.clubs[team];
    if (player.prevTeam !== team) {
      player.clubSeasons = 0;
      player.clubHonors = 0;
      if (Dynasty.rating(player) >= 80) Dynasty.fan(state, team, 6);
      player.acquiredSeason = state.season + 1;
    }
    Object.assign(player, { team, rosterTier: 'minors', freeSeasons: 0,
      contract: Dynasty.contract(terms.salary, terms.years, state.season + 1, terms.rolePromise) });
    const usedLegends = state.dynasty.usedLegends ||= [];
    if (player.origin === 'story' && !usedLegends.includes(player.id)) usedLegends.push(player.id);
    club.funds = Math.max(0, club.funds - Math.round(terms.salary * .1));
    state.funds = state.dynasty.clubs[state.team].funds;
    if (team === state.team) addNews(state, player.name + ' · ' + terms.years + '년, 연봉 ' + Dynasty.money(terms.salary) + ' 계약');
  }

  function aiTerms(state, player, team) {
    const want = Draft.desired(player);
    const rng = Dynasty.random(state, 'bid:' + player.id + ':' + team + ':' + state.dynasty.offseason.faRound);
    const salary = Math.max(50, Math.round(want.salary * (player.prevTeam === team ? .92 : .83 + rng() * .25)));
    return { ...want, salary };
  }

  function offerContract(state, id, input) {
    Dynasty.normalize(state);
    const off = state.dynasty?.offseason;
    const player = state.players[id];
    if (state.phase !== 'off_fa' || !off?.faPool.includes(id) || !player || player.team) throw new Error('FA 협상 대상을 확인하세요.');
    if (!Number.isInteger(input.salary) || input.salary < 50 || input.salary > 1200 || !Number.isInteger(input.years) ||
        input.years < 1 || input.years > 5 || !Object.hasOwn(Dynasty.roleName, input.rolePromise)) throw new Error('계약 조건을 확인하세요.');
    const attempts = off.negotiations[id] || 0;
    if (attempts >= 3) throw new Error('이 선수와의 세 차례 협상이 모두 끝났습니다.');
    const failure = canSign(state, player, state.team, input.salary);
    if (failure) throw new Error(failure);
    off.negotiations[id] = attempts + 1;
    const history = state.dynasty.leagueHistory.at(-1);
    const teams = Object.keys(state.dynasty.clubs);
    const evaluate = (terms, id) => Draft.offerScore(player, terms, state.dynasty.clubs[id], history.clubs[id]?.rank || 10, id);
    const score = evaluate(input, state.team);
    const rival = teams.filter(id => id !== state.team).map(team => ({ team, terms: aiTerms(state, player, team) }))
      .filter(bid => !canSign(state, player, bid.team, bid.terms.salary) &&
        (bid.team === player.prevTeam || Dynasty.random(state, 'interest:' + id + ':' + bid.team)() < .22))
      .map(bid => ({ ...bid, score: evaluate(bid.terms, bid.team) })).sort((a,b) => b.score - a.score)[0];
    if (score >= 75 && (!rival || score >= rival.score)) {
      employ(state, player, state.team, input);
      delete off.offers[id];
      return { accepted: true, text: player.name + ' 계약에 합의했습니다.' };
    }
    const text = rival?.score > score && rival.score >= 75 ?
      '타 구단에서 ' + rival.terms.years + '년, 연봉 ' + Dynasty.money(rival.terms.salary) + '을 제시했습니다.' :
      '희망 조건은 ' + Draft.desired(player).years + '년, ' + Dynasty.roleName[Draft.desired(player).rolePromise] +
      ' 역할입니다. 연봉이나 역할을 다시 제안해 주세요.';
    off.offers[id] = text;
    return { accepted: false, text };
  }

  function autoRenew(state) {
    if (state.phase !== 'off_fa') throw new Error('재계약 기간에만 위임할 수 있습니다.');
    const d = state.dynasty;
    const off = d.offseason;
    const capBudget = Math.floor(d.salaryCap * .90);
    let count = 0;
    for (const p of off.faPool.map(id => state.players[id]).filter(p => p?.prevTeam === state.team && !p.team).sort(Dynasty.ranked)) {
      const members = Dynasty.roster(state, state.team);
      const rating = Dynasty.rating(p);
      const room = members.filter(player => player.role === p.role).length < (p.role === 'batter' ? 15 : 12);
      const terms = aiTerms(state, p, state.team);
      const projected = members.reduce((sum, player) => sum + player.contract.salary, terms.salary);
      if (!room || rating < 64 || (p.age >= 35 && rating < 72)) continue;
      if (projected > (rating >= 74 ? d.salaryCap : capBudget)) continue;
      if (canSign(state, p, state.team, terms.salary, members)) continue;
      employ(state, p, state.team, terms);
      count++;
    }
    return count;
  }

  function nextFaRound(state, finish = false, options = {}) {
    if (state.phase !== 'off_fa') throw new Error('FA 시장이 열려 있지 않습니다.');
    Dynasty.normalize(state);
    const d = state.dynasty;
    const off = d.offseason;
    const includeUser = Boolean(options.includeUser);
    const teams = Object.keys(d.clubs);
    const history = d.leagueHistory.at(-1);
    const candidates = off.faPool.map(id => state.players[id]).filter(p => p && !p.team).sort(Dynasty.ranked);
    for (const p of candidates) {
      const bids = [];
      for (const team of teams) {
        if (team === state.team && !includeUser) continue;
        const members = Dynasty.roster(state, team);
        const previous = p.prevTeam === team;
        const room = members.filter(player => player.role === p.role).length < (p.role === 'batter' ? 15 : 12);
        const rating = Dynasty.rating(p);
        if (!room || (p.age >= 34 && !previous) || rating < (previous ? 64 : 70) ||
            (!previous && Dynasty.random(state, 'fa-demand:' + p.id + ':' + team)() > (finish ? .32 : .22))) continue;
        const terms = aiTerms(state, p, team);
        if (canSign(state, p, team, terms.salary, members, true)) continue;
        const score = Draft.offerScore(p, terms, d.clubs[team], history.clubs[team]?.rank || 10, team);
        if (score >= 75) bids.push({ team, terms, score });
      }
      bids.sort((a, b) => b.score - a.score);
      if (bids.length) employ(state, p, bids[0].team, bids[0].terms);
    }
    off.faRound = finish ? 3 : off.faRound + 1;
    if (off.faRound >= 3) openDynastyDraft(state);
  }

  function openDynastyDraft(state) {
    Dynasty.normalize(state);
    const d = state.dynasty;
    const off = d.offseason;
    const season = d.leagueHistory.at(-1);
    const clubEntries = Object.entries(season?.clubs || {});
    const order = clubEntries.length ? clubEntries.sort((a,b) => a[1].rank - b[1].rank).map(([id]) => ({ id })) :
      Object.keys(d.clubs).map(id => ({ id }));
    const ovr = season?.balance?.ovr ?? 70.3;
    d.balance = Sim.clamp(Math.round((70.3 - ovr) * 4.5) / 2, -4.5, 3.5);
    const pool = Draft.generate(state);
    if (d.allowStory) {
      const legends = off.faPool.map(id => state.players[id]).filter(p => p?.origin === 'story' && !p.team);
      if (legends.length) pool.splice(pool.length - 1, 1, Draft.storyProspect(legends[0], state.season + 1));
    }
    for (const p of pool) state.players[p.id] = p;
    off.draftPool = pool.map(p => p.id);
    off.pressOrder = Draft.mediaBoard(pool,state.seed);
    off.draftOrder = Draft.draftOrder(order, state.season + 1, d.draftPicks);
    for (const club of Object.values(d.clubs)) club.scoutPoints = { 100: 8, 250: 14, 450: 22 }[club.scoutBudget];
    state.phase = 'off_draft';
    draftSelect(state);
  }

  function scoutProspect(state, id) {
    const club = state.dynasty?.clubs[state.team];
    const p = state.players[id];
    if (state.phase !== 'off_draft' || !p || !state.dynasty.offseason.draftPool.includes(id) ||
        (p.scouted[state.team] || 0) >= 2 || !club.scoutPoints) throw new Error('조사 횟수와 지명 대상인지 확인하세요.');
    p.scouted[state.team] = (p.scouted[state.team] || 0) + 1;
    club.scoutPoints--;
  }

  function assignDraftPick(state, id, team) {
    const off = state.dynasty.offseason;
    const p = state.players[id];
    const roster = Dynasty.roster(state, team);
    if (roster.length >= Dynasty.ACTIVE + Dynasty.MINORS || Dynasty.payroll(state, team) + 50 > state.dynasty.softCap) {
      const replacement = roster.filter(player => player.rosterTier === 'minors' && !player.injured).sort(Dynasty.ranked).at(-1);
      if (!replacement) throw new Error('드래프트 전에 2군 정리와 연봉 여유가 필요합니다.');
      replacement.prevTeam = team;
      replacement.team = null;
      replacement.rosterTier = 'free';
    }
    p.team = team;
    p.rosterTier = 'minors';
    p.contract = Dynasty.contract(50, 3, state.season + 1, 'backup');
    p.acquiredSeason = state.season + 1;
    if (p.origin === 'story') (state.dynasty.usedLegends ||= []).push(id);
    off.draftPool.splice(off.draftPool.indexOf(id), 1);
    off.picks.push({ ...off.draftOrder[off.draftPickIndex++], id, name: p.name, pos: p.pitcherRole || p.pos });
    if (team === state.team) addNews(state, off.picks.at(-1).round + '라운드 · ' + p.name + ' 지명');
  }

  function draftSelect(state, id = null, delegate = false, options = {}) {
    if (state.phase !== 'off_draft') throw new Error('드래프트가 진행 중이 아닙니다.');
    const off = state.dynasty.offseason;
    const current = () => off.draftOrder[off.draftPickIndex];
    if (id) {
      if (!off.draftPool.includes(id) || current()?.owner !== state.team) throw new Error('현재 지명 순서와 선수를 확인하세요.');
      assignDraftPick(state, id, state.team);
    }
    while (current() && (delegate || current().owner !== state.team)) {
      const { owner, round } = current();
      const owned = Dynasty.roster(state, owner);
      const { bats, arms } = Dynasty.counts(owned);
      const merit = p => {
        const { potential, current } = Draft.scout(p, owner);
        return (current[0] + current[1]) * .22 + (potential[0] + potential[1]) * .28 +
          (p.role === 'pitcher' && arms < bats * .83 ? 4 : 0) + (round === 1 && p.origin === 'story' ? 15 : 0);
      };
      const pool = off.draftPool.map(key => state.players[key]);
      const first = pool.reduce((best, p) => merit(p) > merit(best) ? p : best);
      assignDraftPick(state, first.id, owner);
    }
    if (!current()) openCamp(state, Boolean(options.includeUser));
  }

  function openCamp(state, includeUser = false) {
    Dynasty.normalize(state);
    const d = state.dynasty;
    const off = d.offseason;
    delete d.draftPicks[state.season + 1];
    const draftPrefix = 'draft-' + (state.season + 1) + '-';
    for (const p of Object.values(state.players)) {
      if (!p.team) {
        p.freeSeasons = (p.freeSeasons || 0) + 1;
        if (p.id.startsWith(draftPrefix) || (p.origin === 'market' && p.foreign) || p.origin === 'story' ||
            p.freeSeasons >= 2 || (p.freeSeasons >= 1 && Dynasty.rating(p) < 66) || p.age >= 35) {
          delete state.players[p.id];
        }
        continue;
      }
      if (p.scouted && Object.keys(p.scouted).length) p.scouted = {};
      if (p.amateurLine) delete p.amateurLine;
      p.injured = p.ilDays = p.workload = p.demoteCooldown = 0;
      if (p.rosterTier === 'il') p.rosterTier = 'minors';
      const introduced = p.id.startsWith(draftPrefix) ||
        p.id.startsWith('market-' + (state.season + 1) + '-') || p.origin === 'story' && p.age === 19;
      if (introduced) continue;
      const { devBudget } = d.clubs[p.team];
      const played = state.records[p.id]?.games || 0;
      const grown = Dynasty.growth(p, Dynasty.random(state, 'growth:' + p.id),
        .85 + (devBudget - 100) / 350 * .15 + Math.min(.20, played / state.games * .2 + (p.farmGames || 0) * .004));
      if (played || state.postRecords[p.id]?.games) grown.player.rookie = false;
      grown.player.farmGames = 0;
      state.players[p.id] = grown.player;
      if (p.team === state.team) {
        off.growthReport.push({ id:p.id,name:p.name,age:grown.player.age,pos:p.pitcherRole || p.pos,
          before:Math.round(Dynasty.rating(p)),after:Math.round(Dynasty.rating(grown.player)),delta:grown.delta,talent:grown.talent,
          stats:Object.fromEntries(Object.keys(p.stats).map(key => [key,grown.player.stats[key]-p.stats[key]])) });
        if (grown.talent > 0) addNews(state, p.name + ' 스프링캠프에서 급성장');
      }
    }
    state.phase = 'off_camp';
    for (const team of Object.keys(d.clubs)) {
      optimizeDynastyRoster(state, team);
      assignClubNumbers(state, team);
    }
    promoteLeagueProspects(state, includeUser);
    const lingering = Object.values(state.players).filter(p => !p.team).sort(Dynasty.ranked);
    for (const p of lingering.slice(18)) delete state.players[p.id];
    compactCareerArchive(state);
  }

  function promoteLeagueProspects(state, includeUser = false) {
    // Give ready prospects bench spots when veteran-heavy rosters crowd out development.
    const room = {};
    let active = 0, total = 0;
    for (const team of Object.keys(state.dynasty.clubs)) {
      const members = Dynasty.roster(state, team, 'active');
      active += members.length;
      total += members.reduce((sum, p) => sum + Dynasty.rating(p), 0);
      room[team] = Dynasty.ACTIVE - members.length;
    }
    if (total <= 71.5 * active) return;
    const candidates = Object.values(state.players).filter(p => (includeUser || p.team !== state.team) && room[p.team] > 0 &&
      p.rosterTier === 'minors' && !p.injured && p.age <= 25 && Dynasty.rating(p) >= 62 && Dynasty.rating(p) <= 70)
      .sort(Dynasty.ranked);
    const changed = new Set();
    for (const p of candidates) {
      if (total <= 71.5 * active) break;
      if (!room[p.team]) continue;
      p.rosterTier = 'active';
      active++;
      total += Dynasty.rating(p);
      room[p.team]--;
      changed.add(p.team);
    }
    for (const team of changed) rebuildDynastyOrder(state, team);
  }

  function optimizeDynastyRoster(state, team) {
    const members = Dynasty.roster(state, team);
    const choose = (role, min, max) => {
      const merit = p => Dynasty.rating(p) + Math.max(0, 27 - p.age) * 1.45;
      const eligible = members.filter(p => p.role === role && !p.injured).sort((a,b) => merit(b) - merit(a));
      return eligible.slice(0, Math.min(max, Math.max(min + 1, eligible.filter(p => Dynasty.rating(p) >= 63).length)));
    };
    const selected = [...choose('batter', 10, 14), ...choose('pitcher', 6, 12)];
    const have = Dynasty.counts(selected);
    if (have.bats < 10 || have.arms < 6) {
      const free = Object.values(state.players).filter(p => !p.team && !p.foreign && p.origin !== 'story').sort(Dynasty.ranked);
      const needs = [['batter', 10 - have.bats], ['pitcher', 6 - have.arms]];
      const fresh = Draft.reserves(state, team, true);
      for (const [role, amount] of needs) {
        if (amount <= 0) continue;
        for (const [pick, original] of [...free.filter(p => p.role === role && Dynasty.rating(p) >= 63),
            ...fresh.filter(p => p.role === role)].slice(0, amount).entries()) {
          const player = original.team ? { ...original, id: 'replacement-' + state.season + '-' + team + '-' + role + '-' + pick } : original;
          player.team = team;
          player.contract = Dynasty.contract(50, 1, state.season + 1, 'backup');
          player.clubSeasons = player.clubHonors = 0;
          state.players[player.id] = player;
          members.push(player);
          selected.push(player);
        }
      }
    }
    const ids = new Set(selected.map(p => p.id));
    const reserves = members.filter(p => !ids.has(p.id) && !p.injured).sort(Dynasty.ranked);
    for (const [index, p] of reserves.entries()) {
      p.rosterTier = index < Dynasty.MINORS ? 'minors' : 'free';
      if (p.rosterTier === 'free') {
        p.prevTeam = team;
        p.team = null;
      }
    }
    for (const p of selected) p.rosterTier = 'active';
    state.orders[team] = autoRoster(selected);
  }

  function campPlan(state, options) {
    if (state.phase !== 'off_camp') throw new Error('스프링캠프에서 계획을 설정하세요.');
    const club = state.dynasty.clubs[state.team];
    const { scoutBudget, devBudget, goal, allowStory } = options;
    if (!Dynasty.BUDGETS.includes(scoutBudget) || !Dynasty.BUDGETS.includes(devBudget) ||
        !['playoffs','title','development'].includes(goal)) throw new Error('예산과 시즌 목표를 확인하세요.');
    Object.assign(club, { scoutBudget, devBudget, goal });
    state.dynasty.allowStory = Boolean(allowStory);
  }

  function campStatCap(player, key) {
    if (!player || !Object.hasOwn(player.stats, key)) return 0;
    return Math.min(statCap(key), key === 'velo' ? Math.round(105 + player.potential * .65) : player.potential);
  }

  function isCampStatCapped(player, key) {
    if (!player || !Object.hasOwn(player.stats, key)) return false;
    return player.stats[key] >= campStatCap(player, key);
  }

  function setCampFocus(state,id,stat) {
    const player = state.players[id];
    if (state.phase !== 'off_camp' || player?.team !== state.team || player.age > 25 ||
        stat && !Object.hasOwn(player.stats,stat)) throw new Error('육성 대상과 능력치를 확인하세요.');
    const focus = state.dynasty.offseason.focus ||= {};
    if (!stat) { delete focus[id]; return; }
    if (isCampStatCapped(player, stat)) throw new Error(player.name + '의 ' + (EFFECTS[stat] || stat) + ' 능력치는 이미 잠재력 상한에 도달했습니다.');
    if (!Object.hasOwn(focus,id) && Object.keys(focus).length >= 3) throw new Error('중점 육성은 세 명까지 지정할 수 있습니다.');
    focus[id] = stat;
  }

  function toggleCampInvite(state,id) {
    const player = state.players[id];
    if (state.phase !== 'off_camp' || player?.team !== state.team || player.rosterTier !== 'minors') {
      throw new Error('2군 소속 선수만 1군 캠프에 초청할 수 있습니다.');
    }
    const invites = state.dynasty.offseason.invites ||= [];
    const index = invites.indexOf(id);
    if (index >= 0) invites.splice(index,1);
    else invites.push(id);
  }

  function applyCampChoices(state) {
    const off = state.dynasty.offseason;
    for (const [id,key] of Object.entries(off.focus || {})) {
      const player = state.players[id];
      if (player?.team !== state.team || !Object.hasOwn(player.stats,key)) continue;
      const before = player.stats[key];
      player.stats[key] = Math.max(before,Math.min(statCap(key), key === 'velo' ? Math.round(105 + player.potential * .65) :
        player.potential,before + 2));
      if (player.stats[key] > before) addNews(state,player.name + ' 캠프 중점 육성 · ' + EFFECTS[key] + ' +' + (player.stats[key]-before));
    }
    let room = Dynasty.ACTIVE - Dynasty.roster(state,state.team,'active').length;
    for (const id of off.invites || []) {
      const player = state.players[id];
      if (room <= 0 || player?.team !== state.team || player.rosterTier !== 'minors') continue;
      player.rosterTier = 'active';
      player.demoteCooldown = 0;
      room--;
      addNews(state,player.name + ' 캠프 초청 후 개막 1군 등록');
    }
  }

  function openDynastySeason(state, data, games) {
    applyCampChoices(state);
    state.season++;
    state.games = games;
    state.dynasty.tradeDeadlineRound = Math.round(games * .7);
    state.dynasty.seasonTrades = 0;
    state.dynasty.offseason = null;
    state.phase = 'regular';
    state.round = 0;
    state.training = Math.min(25, state.training + 10);
    for (const club of Object.values(state.dynasty.clubs)) club.tradeRejections = {};
    for (const team of data.teams) rebuildDynastyOrder(state, team.id);
    Object.assign(state, { results: [], records: {}, bracket: null, postRecords: {}, finalRecords: {}, awards: null,
      lastResult: null, latestResult: null, lastBroadcast: [], lastGameReport: null, live: null });
    addNews(state, state.season + '시즌 개막 · ' + games + '경기');
  }

  function advanceOffseason(state, data, legends = [], options = {}) {
    if (!state.dynasty || state.live) throw new Error('오프시즌 진행 상태를 확인하세요.');
    Dynasty.normalize(state);
    if (state.phase === 'summary') openRetirement(state, data);
    else if (state.phase === 'off_retire') openFreeAgency(state, legends);
    else if (state.phase === 'off_fa') nextFaRound(state, true, options);
    else if (state.phase === 'off_draft') draftSelect(state, null, true, options);
    else if (state.phase === 'off_camp') openDynastySeason(state, data, state.games);
    else throw new Error('시즌 종료 후 오프시즌을 진행하세요.');
  }

  function delegateOffseason(state, data, legends = []) {
    if (!state.dynasty || !['summary', ...OFFSEASON].includes(state.phase)) throw new Error('오프시즌 진행 상태를 확인하세요.');
    Dynasty.normalize(state);
    while (state.phase !== 'regular') {
      advanceOffseason(state, data, legends, { includeUser: true });
    }
  }

  function trade(state, data, to, sending, asking, from = state.team, automated = false) {
    if (!state.dynasty) throw new Error('왕조 모드에서만 트레이드할 수 있습니다.');
    Dynasty.normalize(state);
    const rows = standings(state, data);
    const label = asset => asset.player?.name || data.teams.find(team => team.id === asset.orig).short + ' ' + asset.round + 'R 지명권';
    const deal = Trade.execute(state, rows, from, to, sending, asking, automated);
    if (deal.accepted) {
      const clubs = [from,to].map(id => data.teams.find(team => team.id === id).short);
      addNews(state, clubs.join(' ↔ ') + ' 트레이드 · ' + deal.outgoing.map(label).join(', ') + ' ↔ ' + deal.incoming.map(label).join(', '));
      for (const id of [from,to]) {
        if (state.phase === 'regular' || state.phase === 'off_camp') {
          const members = Dynasty.roster(state, id, 'active').sort(Dynasty.ranked);
          while (members.length > Dynasty.ACTIVE) members.pop().rosterTier = 'minors';
          const reserves = Dynasty.roster(state, id, 'minors').sort(Dynasty.ranked);
          while (reserves.length > Dynasty.MINORS) {
            if (members.length < Dynasty.ACTIVE) {
              const promotion = reserves.shift();
              promotion.rosterTier = 'active';
              members.push(promotion);
            } else {
              const released = reserves.pop();
              released.team = null;
              released.prevTeam = id;
              released.rosterTier = 'free';
            }
          }
          rebuildDynastyOrder(state,id);
          assignClubNumbers(state,id);
        }
      }
    }
    return deal;
  }

  function updateTradeMarket(state, data) {
    Dynasty.normalize(state);
    const rows = standings(state,data);
    for (const row of rows) state.dynasty.clubs[row.id].stance = Trade.stance(state, rows, row.id);
    const deadline = state.dynasty.tradeDeadlineRound;
    if (state.round === deadline - 3) addNews(state, '트레이드 마감까지 3경기 남았습니다.');
    if (state.round === deadline) addNews(state, '정규시즌 트레이드가 마감됐습니다.');
    const done = state.dynasty.seasonTrades || 0;
    const windowRounds = Math.max(1, deadline - 4);
    const rng = Dynasty.random(state, 'ai-trades:' + state.round);
    if (state.round < 4 || state.round >= deadline || done >= 6) return;
    let chance = Math.min(.72, 5.4 / windowRounds);
    if (state.round >= deadline - 4 && done < 4) chance = Math.min(.9, chance * 1.6);
    if (rng() >= chance) return;

    const ids = rows.map(row => row.id).filter(id => id !== state.team);
    const shuffled = list => {
      const copy = [...list];
      for (let i = copy.length - 1; i > 0; i--) {
        const j = Dynasty.range(rng, 0, i);
        [copy[i], copy[j]] = [copy[j], copy[i]];
      }
      return copy;
    };
    const posKey = p => p.pitcherRole || p.pos;
    const depth = (roster, pos) => roster.filter(p => posKey(p) === pos && Dynasty.rating(p) >= 63).length;
    const needPos = (roster, pos) => depth(roster, pos) < (pos === 'SP' ? 4 : pos === 'RP' ? 2 : 1);
    const valOf = (asset, team, roster) => {
      if (asset.player) {
        const star = roster.slice().sort(Dynasty.ranked)[0];
        return Trade.tradeValue(asset.player, team, state.dynasty.clubs[team].stance, roster,
          star?.id === asset.id && Dynasty.rating(star) >= 85);
      }
      const rank = rows.findIndex(r => r.id === asset.orig);
      const [min, max] = { 1: [260, 420], 2: [150, 220], 3: [80, 120] }[asset.round];
      return min + (max - min) * Math.max(0, rank) / 9;
    };
    const tryDeal = (from, to, send, ask) => {
      if (!Trade.offer(state, rows, from, to, send, ask, true).accepted) return false;
      if (!trade(state, data, to, send, ask, from, true).accepted) return false;
      state.dynasty.seasonTrades = done + 1;
      return true;
    };

    const buyers = shuffled(ids.filter(id => state.dynasty.clubs[id].stance === 'contender'));
    const sellers = shuffled(ids.filter(id => state.dynasty.clubs[id].stance === 'rebuilder'));
    const neutrals = shuffled(ids.filter(id => state.dynasty.clubs[id].stance === 'neutral'));

    // 1. Contender <-> Rebuilder (or bottom neutral): veteran contributor for prospect (+ optional round 2/3 pick)
    const sellerPool = sellers.length ? sellers : neutrals.slice(-3);
    for (const buyer of buyers.slice(0, 4)) {
      const bRoster = Dynasty.roster(state, buyer);
      const bAssets = Trade.assets(state, buyer);
      const bProspects = bAssets.filter(a => a.player && !a.player.injured && a.player.age <= 24 && a.player.potential >= 70)
        .sort((a, b) => b.player.potential - a.player.potential).slice(0, 5);
      const bPicks = bAssets.filter(a => !a.player && a.round >= 2).sort((a, b) => b.round - a.round);
      if (!bProspects.length && !bPicks.length) continue;
      for (const seller of sellerPool.slice(0, 4)) {
        if (seller === buyer) continue;
        const sRoster = Dynasty.roster(state, seller);
        const sStar = sRoster.slice().sort(Dynasty.ranked)[0]?.id;
        const sVets = Trade.assets(state, seller).filter(a => a.player && !a.player.injured &&
          a.player.id !== sStar && a.player.age >= 25 && Dynasty.rating(a.player) >= 68 && Dynasty.rating(a.player) <= 83)
          .sort((a, b) => (Number(needPos(bRoster, posKey(b.player))) - Number(needPos(bRoster, posKey(a.player)))) ||
            (Dynasty.rating(b.player) - Dynasty.rating(a.player))).slice(0, 4);
        for (const vet of sVets) {
          const targetVal = valOf(vet, seller, sRoster);
          for (const pros of bProspects) {
            const pVal = valOf(pros, seller, sRoster);
            if (pVal >= targetVal * .85 && pVal <= targetVal * 1.4 && tryDeal(buyer, seller, [pros.id], [vet.id])) return;
            for (const pick of bPicks) {
              const combo = pVal + valOf(pick, seller, sRoster) * .82;
              if (combo >= targetVal * .92 && combo <= targetVal * 1.5 && tryDeal(buyer, seller, [pros.id, pick.id], [vet.id])) return;
            }
          }
          if (bProspects.length >= 2 && tryDeal(buyer, seller, [bProspects[0].id, bProspects[1].id], [vet.id])) return;
        }
      }
    }

    // 2. Need / value matched 1:1 or player+pick swap among AI teams (includes active & upper minors)
    const pairs = shuffled(ids);
    for (let i = 0; i < Math.min(pairs.length, 6); i++) {
      const from = pairs[i];
      const to = pairs[(i + 1 + Dynasty.range(rng, 0, Math.max(0, pairs.length - 2))) % pairs.length];
      if (from === to) continue;
      const fRoster = Dynasty.roster(state, from), tRoster = Dynasty.roster(state, to);
      const fStar = fRoster.slice().sort(Dynasty.ranked)[0]?.id;
      const tStar = tRoster.slice().sort(Dynasty.ranked)[0]?.id;
      const fAssets = Trade.assets(state, from);
      const tAssets = Trade.assets(state, to);
      const fPicks = fAssets.filter(a => !a.player && a.round >= 2);
      const fPool = fAssets.filter(a => a.player && !a.player.injured && a.player.id !== fStar && Dynasty.rating(a.player) >= 64)
        .sort((a, b) => (Number(needPos(tRoster, posKey(b.player))) - Number(needPos(tRoster, posKey(a.player)))) ||
          (Dynasty.rating(b.player) - Dynasty.rating(a.player))).slice(0, 6);
      const tPool = tAssets.filter(a => a.player && !a.player.injured && a.player.id !== tStar && Dynasty.rating(a.player) >= 64)
        .sort((a, b) => (Number(needPos(fRoster, posKey(b.player))) - Number(needPos(fRoster, posKey(a.player)))) ||
          (Dynasty.rating(b.player) - Dynasty.rating(a.player))).slice(0, 6);
      for (const a of fPool) {
        const av = valOf(a, to, tRoster);
        for (const b of tPool) {
          const bv = valOf(b, to, tRoster);
          if (av >= bv * .82 && av <= bv * 1.35 && tryDeal(from, to, [a.id], [b.id])) return;
          if (fPicks.length && av < bv && av + valOf(fPicks[0], to, tRoster) * .82 >= bv * .95 &&
              tryDeal(from, to, [a.id, fPicks[0].id], [b.id])) return;
        }
      }
    }
  }

  function strength(players) {
    const batters = players.filter(p => p.role === 'batter');
    const pitchers = players.filter(p => p.role === 'pitcher');
    const average = (list, read) => Math.round(list.reduce((total, p) => total + read(p), 0) / (list.length || 1));
    return {
      '타격': average(batters, batterRating), '장타': average(batters, p => p.stats.power),
      '기동력': average(batters, p => p.stats.speed), '수비': average(batters, p => p.stats.field),
      '투수력': average(pitchers, pitcherRating)
    };
  }

  const LEADERS = {
    avg: ['타율', p => p.hits / (p.ab || 1), p => p.ab >= Math.max(6, p.games * 2)],
    hr: ['홈런', p => p.hr, p => p.role === 'batter'],
    rbi: ['타점', p => p.rbi, p => p.role === 'batter'],
    steals: ['도루', p => p.steals, p => p.role === 'batter'],
    era: ['평균자책', p => -p.earned * 27 / p.outs, p => p.outs >= 9],
    wins: ['승리', p => p.wins, p => p.role === 'pitcher'],
    saves: ['세이브', p => p.saves, p => p.role === 'pitcher'],
    strikeouts: ['탈삼진', p => p.strikeouts, p => p.role === 'pitcher']
  };

  return {
    POSITIONS, LENGTHS, OFFSEASON, SPEEDS, TACTICS, LEADERS, EFFECTS, innings, statCap, minStat, trainingCost,
    create, applyEdits, autoRoster, rosterEdit, autoLineup, strength, owned, calendar, standings, fixture, matchRosters,
    startGame, context, keyMoment, dismiss, cardAllowed, optionsFor, useCard, replace, step, manualPlay, complete, finishGame,
    train, market, sign, nextSeason, migrateDynasty, dynastyRosterMove, optimizeDynastyRoster, advanceOffseason, numberRetirement, offerContract,
    nextFaRound, autoRenew, draftSelect, scoutProspect, campPlan, campStatCap, isCampStatCapped, setCampFocus, toggleCampInvite, delegateOffseason, trade
  };
});
