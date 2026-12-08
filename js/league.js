(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./rules'), require('./sim'));
  } else root.League = factory(root.Rules, root.Sim);
})(globalThis, function (Rules, Sim) {
  'use strict';
  const SERIES = [
    { id: 'wc', name: '와일드카드 결정전', bestOf: 2, advantage: { seed: 4, wins: 1 } },
    { id: 'semi', name: '준플레이오프', bestOf: 5 },
    { id: 'po', name: '플레이오프', bestOf: 5 },
    { id: 'ks', name: '한국시리즈', bestOf: 7 }
  ];

  function schedule(ids, gamesPerTeam) {
    if (ids.length < 2 || ids.length % 2 || new Set(ids).size !== ids.length ||
        !Number.isInteger(gamesPerTeam) || gamesPerTeam < 1 || gamesPerTeam % (ids.length - 1)) {
      throw new RangeError('A balanced schedule needs an even number of clubs and whole round robins');
    }
    const rotation = [...ids];
    const half = ids.length / 2;
    const rounds = [];
    const legs = gamesPerTeam / (ids.length - 1);
    for (let leg = 0; leg < legs; leg++) {
      for (let round = 0; round < ids.length - 1; round++) {
        const roundIndex = rounds.length;
        rounds.push(Array.from({ length: half }, (_, i) => {
          const rivals = [rotation[i], rotation.at(-1 - i)];
          const flip = (leg + (i === 0 ? round % 2 : i % 2)) % 2;
          return { id: 'r' + (roundIndex + 1) + 'g' + (i + 1), away: rivals[flip], home: rivals[1 - flip] };
        }));
        rotation.splice(1, 0, rotation.pop());
      }
    }
    return rounds;
  }

  function weeks(rounds, count) {
    return Array.from({ length: count }, (_, i) =>
      rounds.slice(Math.floor(i * rounds.length / count), Math.floor((i + 1) * rounds.length / count)).flat());
  }

  function beginPostseason(standings, formats = SERIES) {
    if (standings.length < 5) throw new RangeError('Five clubs are required for this postseason');
    const seeds = standings.slice(0, 5).map(row => row.id);
    return openSeries({ seeds, formats, history: [], champion: null }, 0, seeds[4]);
  }

  function openSeries(bracket, index, challenger) {
    const format = bracket.formats[index];
    if (!format) return { ...bracket, current: null, champion: challenger };
    const topSeed = 4 - index;
    const ids = [bracket.seeds[topSeed - 1], challenger];
    return {
      ...bracket,
      current: {
        index, id: format.id, name: format.name, teams: ids, games: [],
        state: Rules.createSeries({ bestOf: format.bestOf, winsNeeded: format.winsNeeded,
          advantage: [format.advantage?.seed === topSeed ? format.advantage.wins : 0, 0] })
      }
    };
  }

  function nextFixture(bracket) {
    if (!bracket.current) return null;
    const { games, id, teams, index, name, state } = bracket.current;
    const homeIndex = index === 0 ? 0 : [0, 0, 1, 1, 0, 1, 0][games.length] ?? 0;
    return {
      id: id + '-' + (games.length + 1), home: teams[homeIndex], away: teams[1 - homeIndex],
      series: { name, teams, wins: state.wins, game: games.length + 1 }
    };
  }

  function recordPostseason(bracket, result) {
    const fixture = nextFixture(bracket);
    if (!fixture || fixture.id !== result.id || fixture.home !== result.home || fixture.away !== result.away ||
        result.homeRuns === result.awayRuns) throw new RangeError('Unexpected postseason result');
    const winner = result.homeRuns > result.awayRuns ? result.home : result.away;
    const current = {
      ...bracket.current, games: [...bracket.current.games, result],
      state: Rules.recordSeriesGame(bracket.current.state, bracket.current.teams.indexOf(winner))
    };
    if (!current.state.finished) return { ...bracket, current };
    return openSeries({ ...bracket, history: [...bracket.history, current] }, current.index + 1, winner);
  }

  function withPlayer(roster, player) {
    if (!player || roster.id !== player.team) return roster;
    if (player.role === 'pitcher') {
      return { ...roster, pitcher: player, relief: roster.pitcher, reliefAtFatigue: true };
    }
    const position = roster.lineup.findIndex(member => member.pos === player.pos);
    const lineup = roster.lineup.filter((_, index) => index !== (position === -1 ? roster.lineup.length - 1 : position));
    lineup.splice(2, 0, player);
    return { ...roster, lineup };
  }

  function createMatch(fixture, rosters, seed, innings = 9) {
    return {
      fixture, teams: [rosters[fixture.away], rosters[fixture.home]], seed: seed >>> 0,
      state: Rules.createGame({ innings }), order: [0, 0], pitches: {}, box: {},
      owners: {}, lastPitcher: [null, null], decisions: [null, null], plays: 0, manualPlays: 0, manualPA: 0, manualOuts: 0
    };
  }

  function pitcherAt(match, side) {
    if (match.pitchers?.[side]) return match.pitchers[side];
    const club = match.teams[side];
    return !club.reliefPlan && club.relief && !club.reliefAtFatigue && match.state.inning > club.reliefAfter ? club.relief : club.pitcher;
  }

  function careerRelief(match, side) {
    const club = match.teams[side];
    const plan = club.reliefPlan;
    if (!plan) return;
    const game = match.state;
    const pitcher = pitcherAt(match, side);
    const starter = pitcher.id === club.pitcher.id;
    const fatigue = Sim.fatigueLevel(match.pitches[pitcher.id] || 0, pitcher.stats.stamina);
    const lead = game.scores[side] - game.scores[1 - side];
    const ninth = game.inning === game.innings && game.outs === 0 && game.bases.every(runner => runner == null);
    const close = ninth && lead >= 1 && lead <= 3 && plan.closer && !match.box[plan.closer.id];
    if (close) {
      changePitcher(match, side, plan.closer);
      return;
    }
    const ready = starter ? game.inning >= 8 || (club.reliefAtFatigue && fatigue >= .65) :
      fatigue >= .65 || (match.box[pitcher.id]?.outs || 0) >= 6;
    if (!ready) return;
    const next = plan.arms.find(arm => arm.id !== pitcher.id && !match.box[arm.id]);
    if (next) changePitcher(match, side, next);
  }

  function context(match, catalog = []) {
    const side = Rules.battingSide(match.state);
    const lineup = match.teams[side].lineup;
    const batter = lineup[match.order[side] % lineup.length];
    const pitcher = pitcherAt(match, 1 - side);
    return {
      game: match.state, batter, pitcher, side, runners: lineup, catalog, stadiumId: match.fixture.stadiumId || match.fixture.home,
      streak: match.box[batter.id]?.streak || 0, pitchCount: match.pitches[pitcher.id] || 0
    };
  }

  const statKeys = ['games', 'pa', 'ab', 'hits', 'doubles', 'triples', 'hr', 'rbi', 'runs', 'walks',
    'steals', 'manualRuns', 'outs', 'earned', 'runsAllowed', 'errors', 'allowedHR', 'batters', 'strikeouts', 'wins', 'saves'];
  function statLine(player, team) {
    return {
      id: player.id, name: player.name, role: player.role, pos: player.pos || (player.role === 'pitcher' ? 'P' : 'DH'),
      field: player.stats?.field ?? player.stats?.control ?? 55, arm: player.stats?.arm ?? 55,
      rookie: Boolean(player.rookie), team,
      ...Object.fromEntries(statKeys.map(key => [key, 0]))
    };
  }

  function matchLine(match, player, side) {
    if (!match.box[player.id]) {
      const line = statLine(player, match.teams[side].id);
      line.games = 1;
      line.streak = 0;
      match.box[player.id] = line;
    }
    return match.box[player.id];
  }

  function lastPitcherId(match, side) {
    const club = match.teams[side];
    if (match.lastPitcher) return match.lastPitcher[side] || club.pitcher.id;
    // Older live saves have the pitching order in the first appearances in the box score.
    return Object.values(match.box).findLast(line => line.role === 'pitcher' && line.team === club.id &&
      (match.pitches[line.id] || line.outs))?.id || club.pitcher.id;
  }

  function changePitcher(match, side, player) {
    match.pitchers ||= [null, null];
    match.pitchers[side] = player;
  }

  function replaceBatter(match, side, slot, player, base = null) {
    const lineup = match.teams[side].lineup;
    const prior = lineup[slot];
    const replacement = { ...player, pos: prior.pos };
    if (base !== null) {
      if (match.state.bases[base] !== prior.id) throw new Error('The runner has moved');
      const bases = [...match.state.bases];
      bases[base] = replacement.id;
      match.state = { ...match.state, bases };
      if (match.cleanHalf?.game?.bases.includes(prior.id)) {
        match.cleanHalf.game = { ...match.cleanHalf.game, bases: match.cleanHalf.game.bases.map(id => id === prior.id ? replacement.id : id) };
      }
      if (match.cleanHalf?.scored[prior.id]) {
        match.cleanHalf.scored[replacement.id] = true;
        delete match.cleanHalf.scored[prior.id];
      }
      match.owners[replacement.id] = match.owners[prior.id];
      matchLine(match, replacement, side);
    }
    lineup[slot] = replacement;
    return replacement;
  }

  function scoreRuns(match, options, play, previous, result, arm) {
    const scoring = play.actions.filter(action => action.to === 4);
    if (play.kind === 'error' && !match.cleanHalf) {
      match.cleanHalf = { game: { ...previous, innings: Number.MAX_SAFE_INTEGER }, scored: {}, pending: {} };
    }
    const clean = match.cleanHalf;
    if (clean?.game) {
      const cleanInput = play.kind === 'error' ? result.withoutError || { kind: 'groundOut' } : result;
      const replay = Rules.replayCleanPlay(clean.game, previous, { ...cleanInput, batter: options.batter.id });
      for (const action of replay.actions) {
        if (action.to === 4) clean.scored[action.runner] = true;
      }
      clean.game = replay.halfEnded ? null : replay.state;
    }
    for (const action of scoring) {
      const runner = match.box[action.runner];
      const responsible = match.box[match.owners[action.runner]] || arm;
      if (runner) runner.runs++;
      responsible.runsAllowed = (responsible.runsAllowed ?? responsible.earned) + 1;
      if (clean) clean.pending[action.runner] = responsible.id;
      else responsible.earned++;
    }
    if (!clean) return;
    for (const [runner, pitcher] of Object.entries(clean.pending)) {
      if (!Object.hasOwn(clean.scored, runner)) continue;
      match.box[pitcher].earned++;
      delete clean.pending[runner];
      delete clean.scored[runner];
    }
    if (play.halfEnded || play.state.finished) delete match.cleanHalf;
  }

  // Match instances belong to one game. The ledger stores only finished box scores.
  function applyPlay(match, options, result, { pitch = true, manual = false } = {}) {
    const { batter, pitcher, side } = options;
    const club = match.teams[1 - side];
    const previous = match.state;
    const play = Rules.applyPlay(previous, { ...result, batter: batter.id });
    match.lastPitcher ||= [lastPitcherId(match, 0), lastPitcherId(match, 1)];
    const hitter = pitch || play.plateEnded ? matchLine(match, batter, side) : match.box[batter.id];
    const arm = matchLine(match, pitcher, 1 - side);
    if (arm.entryLead == null) {
      arm.entryLead = previous.scores[1 - side] - previous.scores[side];
      arm.entryTyingRun = arm.entryLead <= previous.bases.filter(Boolean).length + 2;
    }
    if (pitch) match.pitches[pitcher.id] = (match.pitches[pitcher.id] || 0) + 1;
    const outs = (play.halfEnded ? 3 : play.state.outs) - previous.outs;
    if (pitch || outs > 0) match.lastPitcher[1 - side] = pitcher.id;
    arm.outs += outs;
    if (play.plateEnded) {
      match.order[side]++;
      hitter.pa++;
      arm.batters++;
      if (Rules.countedAtBat(play.kind)) hitter.ab++;
      const hit = Boolean(play.hitKind);
      hitter.streak = hit ? hitter.streak + 1 : 0;
      if (hit) hitter.hits++;
      if (play.hitKind === 'double') hitter.doubles++;
      if (play.hitKind === 'triple') hitter.triples++;
      if (play.hitKind === 'homeRun') {
        hitter.hr++;
        arm.allowedHR++;
        const distance = Sim.homeRunDistance(result, options.pitch);
        match.longestHomeRun = Math.max(match.longestHomeRun || 0, distance);
      }
      if (['walk', 'intentionalWalk'].includes(play.kind)) hitter.walks++;
      if (play.kind === 'strikeout') arm.strikeouts++;
      if (!['doublePlay', 'error'].includes(play.kind)) hitter.rbi += play.runs;
      match.owners[batter.id] = pitcher.id;
    }
    if (play.kind === 'error' && result.fielder) {
      const player = [pitcher, ...club.lineup].find(member => member.id === result.fielder);
      if (player) {
        const line = matchLine(match, player, 1 - side);
        line.errors = (line.errors || 0) + 1;
      }
    }
    scoreRuns(match, options, play, previous, result, arm);
    if (result.manualRun && result.runner) {
      const runner = match.box[result.runner];
      if (runner) runner.manualRuns = (runner.manualRuns || 0) + 1;
    }
    for (const action of play.actions) {
      if (action.to != null && (play.kind === 'steal' || result.stealResults) && match.box[action.runner]) match.box[action.runner].steals++;
    }
    if (previous.scores[side] <= previous.scores[1 - side] && play.state.scores[side] > play.state.scores[1 - side]) {
      match.decisions[side] = lastPitcherId(match, side);
      match.lossDecisions ||= [null, null];
      const decisive = play.actions.filter(action => action.to === 4)[previous.scores[1 - side] - previous.scores[side]];
      match.lossDecisions[side] = match.owners[decisive?.runner] || pitcher.id;
    }
    match.state = play.state;
    if (play.plateEnded || play.halfEnded) delete match.activeBat;
    if (!play.state.finished && play.halfEnded) careerRelief(match, 1 - Rules.battingSide(match.state));
    if (!play.state.finished && play.plateEnded && !play.halfEnded && club.reliefPlan) careerRelief(match, 1 - side);
    if (!club.reliefPlan && club.reliefAtFatigue && club.relief && !match.pitchers?.[1 - side] && !play.state.finished &&
        (play.plateEnded || play.halfEnded)) {
      const fatigue = Sim.fatigueLevel(match.pitches[pitcher.id] || 0, pitcher.stats.stamina);
      if (fatigue >= 0.65) {
        changePitcher(match, 1 - side, club.relief);
      }
    }
    match.plays++;
    if (manual) {
      match.manualPlays++;
      if (play.plateEnded) match.manualPA++;
      match.manualOuts += outs;
    }
    return { play, previous, result };
  }

  function randomForPlay(match) {
    return Sim.seededRandom(match.seed + Math.imul(match.plays, 0x9E3779B1));
  }

  function autoPlay(match, catalog, { tactics = true } = {}) {
    if (match.plays >= 6000) throw new RangeError('Match exceeded the play limit');
    const options = context(match, catalog);
    const defense = match.teams[1 - options.side];
    if (defense.pen) options.bonuses = defense.bonuses || { field: 2 };
    const rng = randomForPlay(match);
    if (tactics && typeof match.state.bases[0] === 'string' && !match.state.bases[1]) {
      const club = match.teams[options.side];
      const runner = club.lineup.find(player => player.id === match.state.bases[0]);
      const speed = runner?.stats.speed || 55;
      const regularAttempt = speed >= 68 && rng() < (speed - 50) / 900;
      const featured = runner && runner.id === match.careerPlayer;
      const chance = featured ? Sim.clamp(0.045 + (Sim.runnerSpeed(options, runner) - 42) * 0.002, 0.025, 0.16) :
        runner?.starter && speed >= 62 ? (speed - 52) / 850 : 0;
      const featuredAttempt = chance > 0 &&
        Sim.seededRandom(match.seed ^ Math.imul(match.plays + 1, 0x4cf5ad43))() < chance;
      if (regularAttempt || featuredAttempt) {
        const outcome = Sim.tacticPlay({ ...options, tactic: 'steal' }, rng);
        if (outcome) return applyPlay(match, options, outcome, { pitch: false });
      }
    }
    if (match.activePitch) options.pitcherFx = match.activePitch.fx;
    if (match.activeBat) options.batterFx = match.activeBat.skill.fx;
    const ratings = Sim.matchup(options);
    const pitch = Sim.makeRecordedPitch(options, rng, ratings);
    const result = Sim.resolvePitch({ ...options, pitch }, rng, ratings);
    delete match.activePitch;
    return applyPlay(match, options, result);
  }

  function playUntil(match, catalog, pause = () => false) {
    while (!match.state.finished && !pause(match)) autoPlay(match, catalog);
    return match;
  }

  const BASE_RUNS = [
    [.47, .85, 1.10, 1.43, 1.34, 1.80, 2.00, 2.30],
    [.25, .51, .68, .90, .95, 1.15, 1.38, 1.57],
    [.10, .22, .32, .44, .37, .53, .59, .76]
  ];

  function homeWinProbability(game) {
    if (game.finished) return game.winner === 1 ? 100 : 0;
    const side = Rules.battingSide(game);
    const outs = Math.min(2, game.outs);
    const occupied = game.bases.reduce((mask, runner, base) => mask | (runner == null ? 0 : 1 << base), 0);
    const halfRuns = BASE_RUNS[outs][occupied];
    const inningsLeft = Math.max(0, game.innings - game.inning);
    const awayRuns = inningsLeft * .47 + (side === 0 ? halfRuns : 0);
    const homeRuns = inningsLeft * .47 + (side === 1 ? halfRuns : .47);
    const edge = game.scores[1] - game.scores[0] + homeRuns - awayRuns + .08;
    const variation = Math.max(.42, Math.sqrt(homeRuns + awayRuns) * .71);
    return Math.round(Math.max(1, Math.min(99, 100 / (1 + Math.exp(-edge / variation)))));
  }

  const gameProgress = game => (game.inning - 1) * 6 + Rules.battingSide(game) * 3 + game.outs;

  function markBroadcastKey(match) {
    const at = gameProgress(match.state);
    const home = homeWinProbability(match.state);
    const broadcast = match.broadcast ||= { points: [{ at, home }], moments: [] };
    const keys = broadcast.keys ||= [];
    if (keys.at(-1)?.at === at && keys.at(-1)?.home === home) return;
    keys.push({ at, home });
    if (keys.length > 16) keys.shift();
  }

  function trackBroadcast(match, { play, previous, result }, name) {
    if (!play.plateEnded && !play.halfEnded && !play.actions.length) return;
    const before = homeWinProbability(previous);
    const home = homeWinProbability(play.state);
    const broadcast = match.broadcast ||= { points: [{ at: gameProgress(previous), home: before }], moments: [] };
    const at = gameProgress(play.state);
    const sequence = match.plays;
    const side = Rules.battingSide(previous);
    if (play.halfEnded || play.state.finished) broadcast.points.push({ at, home, sequence });
    if (broadcast.points.length > 81) broadcast.points.splice(1, 1);
    const change = home - before;
    const closeOut = result?.closePlay?.out && Math.abs(result.closePlay.margin) <= .25;
    const fieldReplay = result?.replayKind;
    if (!change && !play.runs && !play.state.finished && !result?.greatPlay && !closeOut && !fieldReplay) return;
    broadcast.moments.push({ at, home, change, sequence, name, inning: previous.inning, half: previous.half,
      kind: play.kind, greatPlay: Boolean(result?.greatPlay), closeOut: Boolean(closeOut), fieldReplay, runs: play.runs, goAhead: previous.scores[side] < previous.scores[1 - side] &&
        play.state.scores[side] > play.state.scores[1 - side],
      walkOff: play.state.finished && play.runs > 0 && side === 1, side });
    const importance = moment => Math.abs(moment.change) + (moment.greatPlay ? 8 : 0) + (moment.closeOut || moment.fieldReplay ? 6 : 0);
    broadcast.moments.sort((a, b) => importance(b) - importance(a) || b.runs - a.runs || b.at - a.at);
    broadcast.moments.length = Math.min(3, broadcast.moments.length);
  }

  function broadcastReport(match, outcome) {
    const winner = match.teams[match.state.winner].id;
    const [mvp] = topPlayers(outcome.box, performance, line => line.team === winner, 1);
    const { wins, losses, saves } = outcome.decisions;
    return {
      game: match.state, broadcast: match.broadcast, teams: match.teams.map(({ id, name, short, logo, colors }) =>
        ({ id, name, short, logo, colors })),
      mvp, pitchers: [wins, losses, saves].map(id => outcome.box[id]?.name || null)
    };
  }

  function result(match) {
    if (!match.state.finished) throw new Error('A match is still in progress');
    const { id, away, home } = match.fixture;
    const { winner, scores, inning } = match.state;
    const club = match.teams[winner];
    const box = Object.fromEntries(Object.entries(match.box).map(([key, value]) => [key, { ...value }]));
    const starter = box[club.pitcher.id];
    const last = lastPitcherId(match, winner);
    const finisher = last !== club.pitcher.id ? box[last] : null;
    let winning = box[match.decisions[winner]] || starter;
    if (!winning || (match.state.innings >= 5 && winning === starter && starter.outs < 15)) {
      const bullpen = Object.values(box).filter(line => line.role === 'pitcher' && line.team === club.id &&
        line.id !== club.pitcher.id && (match.pitches[line.id] || line.outs || line.batters));
      winning = bullpen.sort((a, b) => b.outs - a.outs || a.earned - b.earned)[0] || winning;
    }
    if (!winning) winning = box[club.pitcher.id] = statLine(club.pitcher, club.id);
    winning.wins++;
    const saved = finisher && finisher !== winning && finisher.entryLead > 0 && finisher.outs >= 1 &&
      (finisher.outs >= 9 || (finisher.entryTyingRun ?? finisher.entryLead <= 2) ||
        (finisher.entryLead <= 3 && finisher.outs >= 3));
    if (saved) finisher.saves++;
    const losingClub = match.teams[1 - winner];
    const loser = match.lossDecisions?.[winner] || losingClub.pitcher.id;
    return {
      id, away, home, awayRuns: scores[0], homeRuns: scores[1], inning, box,
      decisions: { wins: winning.id, losses: loser, saves: saved ? finisher.id : null },
      manualPA: match.manualPA, manualOuts: match.manualOuts, manualPlays: match.manualPlays
    };
  }

  function addBox(previous, box) {
    const records = { ...previous };
    for (const [id, line] of Object.entries(box)) {
      const totals = { ...(records[id] || line), field: line.field, arm: line.arm };
      for (const key of statKeys) totals[key] = (records[id]?.[key] || 0) + (line[key] || 0);
      records[id] = totals;
    }
    return records;
  }

  function performance(player) {
    if (player.role === 'pitcher') {
      return player.outs * 0.12 + player.strikeouts * 0.43 + player.wins * 2.1 + player.saves * 2 - player.earned * 1.28;
    }
    return player.hits + 0.5 * player.doubles + player.triples + 2.6 * player.hr +
      player.rbi * 0.52 + player.runs * 0.50 + player.steals * 0.62 + player.walks * 0.48 - (player.ab - player.hits) * 0.19;
  }

  function topPlayers(records, measure, filter = () => true, limit = 5) {
    return Object.values(records).filter(filter).sort((a, b) => measure(b) - measure(a)).slice(0, limit);
  }

  const positions = {
    P: '투수', SP: '선발', RP: '중간계투', CL: '마무리', C: '포수',
    '1B': '1루수', '2B': '2루수', '3B': '3루수', SS: '유격수',
    LF: '좌익수', CF: '중견수', RF: '우익수', DH: '지명타자'
  };
  const positionName = id => positions[id] || '미정';

  function statSummary(player) {
    if (!player) return '—';
    return player.role === 'pitcher' ?
      player.wins + '승 · ERA ' + (player.outs ? (player.earned * 27 / player.outs).toFixed(2) : '—') +
        ' · ' + player.strikeouts + '탈삼진' :
      '타율 ' + (player.hits / (player.ab || 1)).toFixed(3).replace(/^0/, '') +
        ' · ' + player.hr + '홈런 · ' + player.rbi + '타점';
  }

  function awards(records, seriesRecords = {}, champion = null) {
    const top = filter => topPlayers(records, performance, filter, 1)[0] || null;
    const glove = player => player.role === 'pitcher' ? performance(player) :
      player.field + player.arm * 0.27 + Math.min(player.games, 30) * 0.35;
    return {
      mvp: top(), rookie: top(player => player.rookie),
      gloves: ['P', 'C', '1B', '2B', '3B', 'SS', 'LF', 'CF', 'RF'].map(pos =>
        topPlayers(records, glove, player => player.pos === pos, 1)[0]).filter(Boolean),
      seriesMvp: topPlayers(seriesRecords, performance, player => player.team === champion, 1)[0] || null
    };
  }

  return {
    schedule, weeks, standings: Rules.standings, beginPostseason, nextFixture, recordPostseason,
    withPlayer, createMatch, pitcherAt, changePitcher, replaceBatter, context, randomForPlay, applyPlay, playUntil, result, broadcastReport, trackBroadcast, markBroadcastKey, homeWinProbability, gameProgress, addBox, performance, topPlayers, positionName, statSummary, awards
  };
});
