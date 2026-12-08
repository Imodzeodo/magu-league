(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./league'), require('./sim'));
  } else root.Career = factory(root.League, root.Sim);
})(globalThis, function (League, Sim) {
  'use strict';
  const WEEKS = 20;
  const STATS = {
    contact: '컨택', power: '파워', eye: '선구안', speed: '주력', field: '수비',
    arm: '송구', velo: '구속', control: '제구', stamina: '체력', stuff: '변화구'
  };

  const roleMatches = (item, player) => item.role === 'both' || item.role === player.role;
  const statLimit = key => key === 'velo' ? 165 : 99;
  const growthCost = (key, value) => key === 'velo' ? 70 : 40 + Math.max(0, value - 45);
  const emptyReport = () => ({ gains: {}, trainingXP: {}, xp: 0, levels: [], training: null, event: null });
  const hash = (number, text) => [...String(text)].reduce((value, char) => Math.imul(value ^ char.charCodeAt(0), 16777619), number) >>> 0;
  const roll = (state, tag) => Sim.seededRandom(hash(state.seed, state.season + ':' + state.week + ':' + tag));
  const formatName = name => String(name || '').trim().slice(0, 14);

  function grade(key, value) {
    const score = key === 'velo' ? (value - 113) * 2 : value;
    return score >= 90 ? 'S' : score >= 78 ? 'A' : score >= 64 ? 'B' :
      score >= 50 ? 'C' : score >= 37 ? 'D' : 'E';
  }

  function rarity(skill) {
    if (!skill) return 'common';
    if (skill.rarity) return skill.rarity;
    if (Object.values(skill.effect || {}).some(value => typeof value === 'number' && value < 0)) return 'weakness';
    if (skill.unlock?.event || (skill.unlock?.level ?? 0) >= 22) return 'legendary';
    return skill.kind !== 'passive' || (skill.unlock?.level ?? 0) >= 10 ? 'rare' : 'common';
  }

  function risk(fatigue) {
    return fatigue < 70 ? 0 : Math.min(0.35, 0.08 + (fatigue - 70) * 0.009);
  }

  function create({ starter, name, team, seed = 1, id, gamesPerTeam }, data) {
    const teamIds = data.teams.map(club => club.id);
    if (!starter?.starter || !teamIds.includes(team) || !formatName(name || starter.name)) {
      throw new Error('Select a starter and a club');
    }
    const skills = (starter.skills || []).filter(key => data.skills.some(skill => skill.id === key));
    const isPassive = key => data.skills.find(skill => skill.id === key).kind === 'passive';
    const player = {
      ...starter, name: formatName(name || starter.name), team, rookie: true,
      stats: { ...(starter.role === 'batter' ? { stamina: 48 } : {}), ...starter.stats }, skills: []
    };
    return {
      version: 1, id: id || starter.id + '-' + seed, seed, season: 1, week: 1, phase: 'training',
      gamesPerTeam: gamesPerTeam ?? data.league.seasonGames.default, player,
      xp: 0, level: 1, points: 0, skillCredits: 0, known: skills,
      slots: { special: skills.find(key => !isPassive(key)) || null, passive: skills.filter(isPassive).slice(0, 4) },
      statXp: {}, fatigue: 18, mood: 65, money: 0, injured: false,
      seen: [], eventUnlocks: [], offer: [], cutin: null, report: emptyReport(),
      growth: [{ week: 0, level: 1, stats: { ...player.stats } }],
      results: [], records: {}, bracket: null, postseasonRecords: {}, finalRecords: {}, history: [], match: null
    };
  }

  function canLearn(state, skill) {
    const unlock = skill.unlock || {};
    return roleMatches(skill, state.player) && !state.known.includes(skill.id) &&
      state.level >= Math.max(1, (unlock.level || 1) - (state.story?.hints?.[skill.id] || 0) * 3) &&
      Object.entries(unlock.stat || {}).every(([key, value]) => (state.player.stats[key] || 0) >= value) &&
      (!unlock.event || state.eventUnlocks.includes(unlock.event));
  }

  function chooseOffers(state, data) {
    if (!state.skillCredits || state.offer.length) return;
    const eligible = data.skills.filter(skill => canLearn(state, skill));
    if (eligible.length < 3) return;
    const random = roll(state, 'offer-' + state.known.length);
    if (state.story) {
      const hints = state.story.hints || {};
      const picks = [];
      while (picks.length < 3) {
        const total = eligible.reduce((sum, skill) => sum + (hints[skill.id] ? 3 : 1), 0);
        let draw = random() * total;
        const index = eligible.findIndex(skill => (draw -= hints[skill.id] ? 3 : 1) < 0);
        picks.push(eligible.splice(index, 1)[0].id);
      }
      state.offer = picks;
      return;
    }
    for (let i = eligible.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [eligible[i], eligible[j]] = [eligible[j], eligible[i]];
    }
    state.offer = eligible.slice(0, 3).map(skill => skill.id);
  }

  function gainXP(state, amount, data) {
    state.xp += amount;
    state.report.xp += amount;
    for (const level of data.levels) {
      if (level.level <= state.level || level.xp > state.xp) continue;
      state.level = level.level;
      state.points = (Number.isFinite(state.points) ? state.points : 0) + level.statPoints;
      state.skillCredits = (Number.isFinite(state.skillCredits) ? state.skillCredits : 0) + 1;
      state.report.levels.push(level.level);
    }
    chooseOffers(state, data);
  }

  function statXpCost(state, key) {
    const value = state.player.stats[key];
    const cost = growthCost(key, value);
    if (state.story?.act !== 'pro' || state.season !== 1 || value < (key === 'velo' ? 158 : 88)) return cost;
    const multiplier = { velo: 2, control: 3.65 }[key] ?? 3.15;
    return Math.round(cost * multiplier);
  }

  function addStatXP(state, attributes, scale) {
    for (const [key, amount] of Object.entries(attributes || {})) {
      if (!Object.hasOwn(state.player.stats, key)) continue;
      const xp = Math.round(amount * scale);
      state.report.trainingXP[key] = (state.report.trainingXP[key] || 0) + xp;
      state.statXp[key] = (state.statXp[key] || 0) + xp;
      while (state.player.stats[key] < statLimit(key) &&
          state.statXp[key] >= statXpCost(state, key)) {
        state.statXp[key] -= statXpCost(state, key);
        state.player.stats[key]++;
        state.report.gains[key] = (state.report.gains[key] || 0) + 1;
      }
    }
  }

  function reward(state, value, scale = 1) {
    addStatXP(state, value.xp, scale);
    state.fatigue = Sim.clamp(state.fatigue + (value.fatigue || 0), 0, 100);
    state.mood = Sim.clamp(state.mood + (value.mood || 0), 0, 100);
    state.money = Math.max(0, state.money + (value.money || 0));
  }

  function train(state, id, data) {
    if (state.phase !== 'training') throw new Error('Training has already been selected');
    const plan = data.trainings.find(item => item.id === id && roleMatches(item, state.player));
    if (!plan) throw new RangeError('Unknown training');
    const next = structuredClone(state);
    const successChance = Sim.clamp(0.89 + (state.mood - 50) * 0.002 - state.fatigue * 0.0034, 0.48, 0.98);
    const rested = plan.fatigue < 0;
    const success = rested || roll(state, 'training')() < successChance;
    reward(next, plan, success ? 1 : 0.55);
    next.report.training = { id, name: plan.name, success, fatigue: next.fatigue - state.fatigue, chance: successChance };
    next.injured = roll(state, 'injury')() < risk(next.fatigue);
    let events = data.events.filter(event => roleMatches(event, state.player) &&
      (next.injured ? event.category === 'injury' : event.category !== 'injury') &&
      (!['secret_pitch_lab', 'legend_clinic'].includes(event.id) || next.level >= 8));
    if (next.story?.act === 'pro' && next.season === 1 && !next.injured) {
      const linked = data.storyEvents.find(event => event.condition.act === 'pro' && event.condition.week === next.week &&
        !next.story.seen.includes(event.id));
      if (linked) events = [linked];
      reward(next, { xp: plan.xp }, 1.4);
    }
    const fresh = events.filter(event => !state.seen.includes(event.id));
    if (fresh.length) events = fresh;
    next.event = events[Math.floor(roll(state, 'event')() * events.length)]?.id || null;
    next.phase = next.event ? 'event' : 'match';
    gainXP(next, rested ? 10 : success ? 24 : 14, data);
    return next;
  }

  function learn(state, skill) {
    if (state.known.includes(skill.id)) return;
    state.known.push(skill.id);
    state.cutin = skill.id;
    if (skill.kind === 'passive' && state.slots.passive.length < 4) state.slots.passive.push(skill.id);
    if (skill.kind !== 'passive' && !state.slots.special) state.slots.special = skill.id;
  }

  function pickEvent(state, index, data) {
    if (state.phase !== 'event') throw new Error('No event to choose');
    const event = data.events.find(item => item.id === state.event);
    const choice = event?.choices[index];
    if (!choice) throw new RangeError('Unknown event choice');
    const next = structuredClone(state);
    reward(next, choice.reward);
    next.seen.push(event.id);
    next.report.event = { id: event.id, title: event.title, choice: choice.label };
    if (choice.reward.skill) {
      const skill = data.skills.find(item => item.id === choice.reward.skill && roleMatches(item, state.player));
      if (skill) {
        if (!next.eventUnlocks.includes(event.id)) next.eventUnlocks.push(event.id);
        learn(next, skill);
      }
    }
    gainXP(next, 8, data);
    next.event = null;
    next.phase = 'match';
    return next;
  }

  function pickSkill(state, id, data) {
    const skill = data.skills.find(value => value.id === id);
    if (!state.offer.includes(id) || !skill || !state.skillCredits || !canLearn(state, skill)) {
      throw new RangeError('Skill is unavailable');
    }
    const next = structuredClone(state);
    next.skillCredits--;
    next.offer = [];
    learn(next, skill);
    chooseOffers(next, data);
    return next;
  }

  function equip(state, id, data) {
    if (state.match) throw new Error('Finish the current game to update equipment');
    const skill = data.skills.find(value => value.id === id);
    if (!skill || !state.known.includes(id)) throw new RangeError('Skill is not owned');
    const next = structuredClone(state);
    if (skill.kind !== 'passive') next.slots.special = next.slots.special === id ? null : id;
    else if (next.slots.passive.includes(id)) next.slots.passive = next.slots.passive.filter(key => key !== id);
    else {
      if (next.slots.passive.length >= 4) throw new RangeError('Unequip a passive skill first');
      next.slots.passive.push(id);
    }
    return next;
  }

  function spendPoint(state, key, data) {
    if (state.match || !state.points || !Object.hasOwn(state.player.stats, key) ||
        state.player.stats[key] >= statLimit(key)) throw new RangeError('Unable to spend a stat point');
    const next = structuredClone(state);
    next.points--;
    next.player.stats[key]++;
    const last = next.growth.at(-1);
    if (last.week === next.week) last.stats[key]++;
    chooseOffers(next, data);
    return next;
  }

  function calendar(state, data) {
    const ids = data.teams.map(team => team.id);
    return League.weeks(League.schedule(ids, state.gamesPerTeam), WEEKS);
  }

  function fixtures(state, data) {
    const all = calendar(state, data)[state.week - 1];
    const clubGames = all.filter(game => [game.away, game.home].includes(state.player.team));
    const featured = clubGames.find(game => game.id === state.match?.fixture.id) ||
      clubGames.find(game => playsFixture(state, game)) || clubGames[0];
    return { all, featured };
  }

  function rotationSlot(fixture) {
    return (fixture.series?.game ? fixture.series.game - 1 : roundIndex(fixture)) % 5;
  }

  function roundIndex(fixture) {
    return Number(/^r(\d+)g/.exec(fixture.id)?.[1] || 1) - 1;
  }

  function nextStartWeek(state, data) {
    const weeks = calendar(state, data);
    const index = weeks.findIndex((games, week) => week >= state.week && games.some(game =>
      [game.home, game.away].includes(state.player.team) && rotationSlot(game) === 0));
    return index < 0 ? null : index + 1;
  }

  const reliefSurnames = ['김', '이', '박', '최', '정', '강', '조', '윤', '장', '임'];
  const reliefProfiles = [
    { name: '유건', throws: 'R', stats: { velo: 147, control: 62, stamina: 46, stuff: 60 }, type: 'SL' },
    { name: '정후', throws: 'L', stats: { velo: 141, control: 67, stamina: 44, stuff: 59 }, type: 'CH' },
    { name: '재원', throws: 'R', stats: { velo: 145, control: 59, stamina: 49, stuff: 64 }, type: 'CB' }
  ];

  function planBullpen(state, data, club, fixture) {
    const index = data.teams.findIndex(team => team.id === club.id);
    const staff = data.players.filter(player => player.team === club.id && player.role === 'pitcher');
    const closer = club.relief?.pitcherRole === 'CL' ? club.relief : staff.find(player => player.pitcherRole === 'CL');
    const relievers = staff.filter(player => player.pitcherRole === 'RP');
    const template = relievers[0];
    if (template) {
      for (const [slot, profile] of reliefProfiles.entries()) {
        relievers.push({
          ...template, id: club.id + '-reserve-rp-' + (slot + 1), name: reliefSurnames[index] + profile.name,
          foreign: false, bats: profile.throws, throws: profile.throws, stats: profile.stats, skills: [],
          pitches: [{ type: 'FB', lv: 3 }, { type: profile.type, lv: 3 }]
        });
      }
    }
    if (relievers.length < 4) return null;
    const game = fixture.series
      ? state.gamesPerTeam + (state.bracket?.history.reduce((sum, series) => sum +
        series.games.filter(result => result.home === club.id || result.away === club.id).length, 0) || 0) + fixture.series.game - 1
      : roundIndex(fixture);
    // Two disjoint groups get alternating game days. Within a group, the lead arm alternates.
    const first = (game + index) % 4;
    return { arms: [relievers[first], relievers[(first + 2) % 4]], closer: game % 2 === index % 2 ? closer : null };
  }

  function playsFixture(state, fixture) {
    if (!fixture || state.injured || ![fixture.away, fixture.home].includes(state.player.team)) return false;
    if (state.story?.act === 'pro' && state.season === 1 && state.week < (state.story.callupWeek || 1)) return false;
    return state.match?.fixture.id === fixture.id || state.player.role !== 'pitcher' ||
      ['RP', 'CL'].includes(state.player.pitcherRole) || rotationSlot(fixture) === 0;
  }

  function playerForMatch(state) {
    return {
      ...state.player, stats: Object.fromEntries(Object.entries(state.player.stats).map(([key,value]) =>
        [key, value + (state.story?.nextBoost?.[key] || 0)])), skills: [state.slots.special, ...state.slots.passive].filter(Boolean),
      rookie: state.season === 1
    };
  }

  function rosters(state, data, base, fixture) {
    const clubs = { ...base };
    const slot = fixture ? rotationSlot(fixture) : 0;
    const available = data.teams.map(team => team.id).filter(id => id !== state.player.team);
    const rookies = data.players.filter(player => player.starter && player.id !== state.player.id);
    for (const [index, id] of available.entries()) {
      const rookie = rookies[index];
      if (rookie && (rookie.role !== 'pitcher' || slot === 0)) {
        const club = clubs[id];
        clubs[id] = League.withPlayer(club, { ...rookie, team: id, rookie: state.season === 1 });
        if (rookie.role === 'pitcher' && club.relief) clubs[id].relief = club.relief;
      }
    }
    if (!state.injured && (!fixture || playsFixture(state, fixture))) {
      const club = clubs[state.player.team];
      clubs[state.player.team] = League.withPlayer(club, playerForMatch(state));
      if (state.player.role === 'pitcher' && club.relief) clubs[state.player.team].relief = club.relief;
    }
    if (fixture) {
      for (const id of [fixture.away, fixture.home]) {
        const club = clubs[id];
        const pitcher = club.pitcher.id === state.player.id || club.pitcher.starter ? club.pitcher :
          club.rotation?.[slot] || club.pitcher;
        clubs[id] = { ...club, pitcher, reliefPlan: planBullpen(state, data, club, fixture) };
      }
    }
    const rivalTeam = state.season === 1 && state.story?.draft?.rivalTeamId;
    if (fixture && rivalTeam && [fixture.away,fixture.home].includes(rivalTeam)) {
      const club = clubs[rivalTeam];
      const stamp = player => ({ ...player, id:'story-rival-' + rivalTeam, name:'류건우',
        skills:[...new Set([...(player.skills || []),'rival_spark'])] });
      if (state.player.role === 'batter') {
        const index = club.lineup.findIndex((player,index) => index >= 3 && player.id !== state.player.id);
        if (index >= 0) clubs[rivalTeam] = { ...club, lineup:club.lineup.map((player,i)=>i===index?stamp(player):player) };
      } else if (club.pitcher.id !== state.player.id && slot === (rivalTeam === state.player.team ? 1 : 0)) {
        clubs[rivalTeam] = { ...club, pitcher:stamp(club.pitcher) };
      }
    }
    return clubs;
  }

  function prepare(state, fixture, data, base) {
    const match = League.createMatch(fixture, rosters(state, data, base, fixture), hash(state.seed, state.season + ':' + fixture.id));
    if (state.player.role === 'batter') match.careerPlayer = state.player.id;
    return match;
  }

  function isFeatured(state, match) {
    if (state.injured || match.state.finished) return false;
    const current = League.context(match);
    if (state.story?.act === 'pro' && state.season === 1 && state.week < (state.story.callupWeek || 1)) return false;
    if (state.player.role === 'pitcher') {
      const game = match.state;
      const close = Math.abs(game.scores[0] - game.scores[1]) <= 2;
      const leverage = close && (game.bases[1] || game.bases[2] || game.inning >= 6);
      const used = match.manualPlays;
      return current.pitcher.id === state.player.id && used < (game.inning >= 5 ? 10 : 5) &&
        (game.strikes === 2 || game.balls === 3 || leverage || game.inning >= 6 && used < 8);
    }
    return current.batter.id === state.player.id && match.manualPA <
      (match.fixture.series || (match.state.inning >= 7 && Math.abs(match.state.scores[0] - match.state.scores[1]) <= 2) ? 4 : 3);
  }

  function shortResult(result) {
    const { box, decisions, ...summary } = result;
    return summary;
  }

  function gameXP(line, won) {
    if (!line) return 20;
    if (line.role === 'pitcher') {
      return 35 + (won ? 8 : 0) + line.outs * 2 + line.strikeouts * 4 + (line.earned === 0 ? 8 : 0);
    }
    return 34 + (won ? 8 : 0) + line.hits * 7 + line.hr * 9 + line.walks * 3 + line.rbi * 3 + line.steals * 4 + (line.manualRuns || 0) * 7;
  }

  function finishWeek(state, played, data, base) {
    const { all, featured } = fixtures(state, data);
    if (state.phase !== 'match' || (played && featured?.id !== played.id)) throw new Error('Unexpected featured game');
    const next = structuredClone(state);
    next.match = null;
    let own = null;
    let won = false;
    let featureResult = null;
    for (const fixture of all) {
      const result = played?.id === fixture.id ? played :
        League.result(League.playUntil(prepare(state, fixture, data, base), data.skills));
      next.results.push(shortResult(result));
      next.records = League.addBox(next.records, result.box);
      if (fixture.id === featured?.id) {
        own = result.box[state.player.id];
        featureResult = shortResult(result);
        won = (result.home === state.player.team) === (result.homeRuns > result.awayRuns);
      }
    }
    next.report.game = featureResult;
    next.report.line = own || null;
    next.report.recovery = next.injured ? '부상으로 이번 주 결장 · 다음 주 복귀' : null;
    if (next.story?.act === 'pro' && next.season === 1) {
      const keys = Object.keys(next.player.stats);
      reward(next, { xp: Object.fromEntries(keys.map(key => [key, key === 'velo' ? 11 : 32])) });
      if (own) next.story.nextBoost = {};
    }
    gainXP(next, gameXP(own, won), data);
    next.fatigue = Sim.clamp(next.fatigue + (next.injured ? -27 : own ? -8 : -14), 0, 100);
    next.injured = false;
    next.growth.push({ week: state.week, level: next.level, stats: { ...next.player.stats } });
    next.phase = 'review';
    return next;
  }

  function advanceWeek(state, data) {
    if (state.phase !== 'review' || state.offer.length || state.cutin) throw new Error('Finish the weekly report');
    const next = structuredClone(state);
    if (state.week === WEEKS) {
      next.phase = 'playoffs';
      next.bracket = League.beginPostseason(standing(next, data), data.league.postseason);
    } else {
      next.week++;
      next.phase = 'training';
      next.report = emptyReport();
    }
    return next;
  }

  function standing(state, data) {
    return League.standings(data.teams.map(team => team.id), state.results, hash(state.seed, state.season));
  }

  function postseasonGame(state, played, data, base) {
    if (state.phase !== 'playoffs') throw new Error('The postseason has not started');
    const fixture = League.nextFixture(state.bracket);
    const result = played || League.result(League.playUntil(prepare(state, fixture, data, base), data.skills));
    const next = structuredClone(state);
    next.match = null;
    const summary = shortResult(result);
    next.bracket = League.recordPostseason(next.bracket, summary);
    next.postseasonRecords = League.addBox(next.postseasonRecords, result.box);
    if (fixture.id.startsWith('ks-')) next.finalRecords = League.addBox(next.finalRecords, result.box);
    const own = result.box[state.player.id];
    if (own) {
      next.report = emptyReport();
      gainXP(next, gameXP(own, (result.home === state.player.team) === (result.homeRuns > result.awayRuns)), data);
    }
    if (next.bracket.champion) {
      next.phase = 'season';
      next.awards = League.awards(next.records, next.finalRecords, next.bracket.champion);
    }
    return next;
  }

  const archiveLeaders = [
    { key: 'hr', label: '홈런', role: 'batter', unit: '개' },
    { key: 'strikeouts', label: '탈삼진', role: 'pitcher', unit: '개' },
    { key: 'hits', label: '안타', role: 'batter', unit: '개' },
    { key: 'wins', label: '승리', role: 'pitcher', unit: '승' }
  ];

  function archive(state) {
    if (state.phase !== 'season') throw new Error('Finish the season first');
    const { player, season, records, postseasonRecords, awards, bracket, level, known, slots } = state;
    const leagueLeaders = {};
    for (const { key, role } of archiveLeaders) {
      const [leader] = League.topPlayers(records, line => line[key], line => line.role === role && line[key] > 0, 1);
      if (leader) leagueLeaders[key] = { name: leader.name, team: leader.team, value: leader[key] };
    }
    return {
      id: state.id + ':' + season, careerId: state.id, season, team: player.team, level,
      player: { ...player, starter: false, rookie: false, skills: [slots.special, ...slots.passive].filter(Boolean) },
      ...(state.story?.ending && state.season === 1 && { storySummary: { ending: state.story.ending, draft: state.story.draft,
        hsRecord: state.story.hsRecord, bonds: state.story.bonds, chains: state.story.chains,
        graduationStats: state.growth.find(entry => entry.week === 0)?.stats || player.stats } }),
      known: [...known], regular: records[player.id] || null, postseason: postseasonRecords[player.id] || null,
      champion: bracket.champion === player.team, championTeam: bracket.champion, leagueLeaders,
      awards: [awards.mvp?.id === player.id && 'MVP', awards.rookie?.id === player.id && '신인왕',
        awards.gloves.some(value => value.id === player.id) && '골든글러브',
        awards.seriesMvp?.id === player.id && '한국시리즈 MVP'].filter(Boolean)
    };
  }

  function nextSeason(state) {
    const record = archive(state);
    return {
      ...state, season: state.season + 1, week: 1, phase: 'training', fatigue: 18,
      seen: [], results: [], records: {}, bracket: null, postseasonRecords: {}, finalRecords: {}, awards: null,
      report: emptyReport(), growth: [{ week: 0, level: state.level, stats: { ...state.player.stats } }],
      history: [...state.history, record],
      ...(state.story && { story: { ...state.story, act: 'pro' } })
    };
  }

  return {
    WEEKS, STATS, statLimit, grade, rarity, risk, create, roleMatches, canLearn, gainXP, reward, learn,
    train, pickEvent, pickSkill, equip, spendPoint, calendar, fixtures, playsFixture, nextStartWeek, isFeatured, prepare, standing,
    finishWeek, advanceWeek, postseasonGame, archiveLeaders, archive, nextSeason
  };
});
