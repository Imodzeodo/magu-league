(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./rules'), require('./skills'), require('./stadium'), require('./pitch-profiles'));
  } else root.Sim = factory(root.Rules, root.Skills, root.Stadium, root.PitchProfiles);
})(globalThis, function (Rules, Skills, Stadium, PITCHES) {
  'use strict';
  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
  const EMPTY_BATTER = { role: 'batter', stats: {} };
  const EMPTY_PITCHER = { role: 'pitcher', stats: {} };
  const MAGIC_TYPES = { ghost: 'FK', lightning: 'FB', butterfly: 'CB', gravity: 'CB', reverse: 'SL' };
  const TACTICS = ['swingAway', 'bunt', 'steal', 'hitAndRun', 'intentionalWalk'];

  function seededRandom(seed) {
    let state = seed >>> 0;
    return function () {
      state = (state + 0x6D2B79F5) >>> 0;
      let value = Math.imul(state ^ state >>> 15, state | 1);
      value ^= value + Math.imul(value ^ value >>> 7, value | 61);
      return ((value ^ value >>> 14) >>> 0) / 4294967296;
    };
  }

  function pick(weights, rng) {
    let roll = rng();
    for (const [kind, chance] of Object.entries(weights)) {
      roll -= chance;
      if (roll < 0) return kind;
    }
    return Object.keys(weights).at(-1);
  }

  function fatigueLevel(pitches, stamina) {
    return clamp((pitches - (28 + stamina * 0.65)) / 70, 0, 1);
  }

  function matchup({
    batter = EMPTY_BATTER, pitcher = EMPTY_PITCHER, catalog = [],
    game, batterFx, pitcherFx, pitchCount = 0, streak = 0, fatigueRecover = 0, exertion = 0
  } = {}) {
    const fatigue = clamp(fatigueLevel(pitchCount + exertion, pitcher.stats?.stamina ?? 60) + exertion * .005 - fatigueRecover / 100, 0, 1);
    return {
      bat: Skills.stats(batter, catalog, { game, streak }, batterFx),
      arm: Skills.stats(pitcher, catalog, { game, fatigue }, pitcherFx),
      fatigue
    };
  }

  function repertoire(pitcher = EMPTY_PITCHER) {
    const pitches = pitcher.pitches?.filter(pitch => Object.hasOwn(PITCHES, pitch.type)) || [];
    const fallback = ['FB', 'SL', 'CH'].filter(type => !pitches.some(pitch => pitch.type === type));
    return [...pitches, ...fallback.slice(0, Math.max(0, 3 - pitches.length)).map(type => ({ type, lv: 3 }))];
  }

  function inZone(x, y) {
    return Math.abs(x) <= 0.53 && Math.abs(y) <= 0.53;
  }

  function pitchPreview(options = {}, ratings = matchup(options)) {
    const { target = { x: 0, y: 0 }, game, fullEffort } = options;
    const { arm, fatigue } = ratings;
    const type = MAGIC_TYPES[options.pitcherFx] || options.type;
    const profile = PITCHES[type] || PITCHES.FB;
    const level = repertoire(options.pitcher).find(pitch => pitch.type === type)?.lv ?? 3;
    const pressure = (game?.bases?.filter(Boolean).length ?? 0) * .019 + (game?.balls === 3 ? .037 : 0);
    const edge = clamp(Math.max(Math.abs(target.x), Math.abs(target.y)) / .65, 0, 1);
    const control = clamp(arm.control, 1, 99);
    const radius = .052 + (100 - control) * .0028 + profile.difficulty * .15 +
      (3 - level) * .009 + fatigue * .22 + pressure + edge * .040 + (fullEffort ? .11 : 0);
    const velocity = arm.velo * profile.speed - fatigue * 8 + (fullEffort ? 4.5 : 0);
    return { radius, velocity, concentration: .52 + control / 100 };
  }

  function aiTarget(options, ratings, profile, rng) {
    const { game } = options;
    const { arm, bat, fatigue } = ratings;
    const zoneRate = clamp(.52 + (arm.control - 55) * .0011 - fatigue * .12 +
      (game?.balls === 3 ? .22 : 0) - (game?.strikes === 2 ? .09 : 0), .28, .82);
    const attackZone = rng() < zoneRate;
    const side = (options.batter?.bats === 'L' ? 1 : -1) * (rng() < .68 ? 1 : -1);
    const protect = game?.balls === 3;
    const chase = bat.eye < 65 && game?.strikes === 2;
    const edge = attackZone ? (protect ? .18 : bat.power > 73 ? .30 : .26) + rng() * .12 :
      (chase ? .62 : .72) + rng() * .19;
    const cross = (rng() * 2 - 1) * .38;
    return rng() < .42 ? { x: side * edge, y: cross } :
      { x: cross, y: edge * (profile.breakY > .25 || rng() < .62 ? 1 : -1) };
  }

  function makePitch(options = {}, rng = seededRandom(1), ratings = matchup(options)) {
    const { pitcher, pitcherFx, fullEffort, command = .75 } = options;
    const power = options.power ?? (fullEffort ? 1 : .65);
    const pitches = repertoire(pitcher);
    const typeOverride = MAGIC_TYPES[pitcherFx];
    const preferred = typeOverride || options.type;
    const chosen = pitches.find(pitch => pitch.type === preferred) || (typeOverride && { type: typeOverride, lv: 4 });
    const { type, lv = 3 } = chosen || pitches[Math.floor(rng() * pitches.length)];
    const profile = PITCHES[type];
    const aim = options.target || aiTarget(options, ratings, profile, rng);
    const preview = pitchPreview({ ...options, type, target: aim }, ratings);
    // Preserve exact locations for callers supplying scripted command.
    const scripted = options.target && options.command !== undefined;
    const radius = scripted ? preview.radius * (command >= 1 ? 0 : 1 + (1 - command) * .5) : preview.radius;
    const distance = radius * rng() ** preview.concentration;
    const angle = rng() * Math.PI * 2;
    const x = aim.x + Math.cos(angle) * distance;
    const y = aim.y + Math.sin(angle) * distance;
    const velocity = preview.velocity + (options.power === undefined || fullEffort ? 0 : (power - .65) * 11);
    const duration = clamp(920 * 145 / (velocity * profile.speed), 630, 1500);
    const shape = .88 + lv * .055;
    const hand = pitcher?.throws === 'L' ? -1 : 1;
    return {
      type, x, y, aim, radius, zone: inZone(x, y), velocity: Math.round(velocity), duration, power, command, fullEffort: !!fullEffort,
      breakX: profile.breakX * shape * hand, breakY: profile.breakY * shape, onset: profile.onset,
      spin: profile.spin * hand, hand,
      quality: power * 12 + lv * 1.75 + (velocity - 140) * .21,
      fx: pitcherFx, release: -hand
    };
  }

  // Off-screen fixture playback retains the original random draws so saved
  // seasons, career events and story training replay from their stored seeds.
  const RECORD_TIMES = { FB: 920, SL: 1020, CB: 1170, CH: 1190, FK: 1070, SI: 975, CT: 965 };
  function makeRecordedPitch(options, rng, ratings = matchup(options)) {
    const { pitcher, pitcherFx, game } = options;
    const { arm, fatigue } = ratings;
    const original = pitcher?.pitches?.slice(0, pitcher.originalPitchCount ?? pitcher.pitches.length)
      .filter(pitch => Object.hasOwn(PITCHES, pitch.type));
    const pitches = original?.length ? original : [{ type: 'FB', lv: 3 }, { type: 'SL', lv: 3 }];
    const preferred = MAGIC_TYPES[pitcherFx] || options.type;
    const chosen = pitches.find(pitch => pitch.type === preferred) || (MAGIC_TYPES[pitcherFx] && { type: preferred, lv: 4 });
    const { type, lv = 3 } = chosen || pitches[Math.floor(rng() * pitches.length)];
    const zoneRate = clamp(.52 + (arm.control - 55) * .0011 - fatigue * .12 +
      (game?.balls === 3 ? .22 : 0) - (game?.strikes === 2 ? .09 : 0), .28, .82);
    let x = (rng() * 2 - 1) * .51;
    let y = (rng() * 2 - 1) * .51;
    if (rng() > zoneRate) {
      const miss = (.56 + rng() * .40) * (rng() < .5 ? -1 : 1);
      if (rng() < .5) x = miss;
      else y = miss;
    }
    const velocity = arm.velo - ((RECORD_TIMES[type] ?? 920 / PITCHES[type].speed) - 920) * .064 - fatigue * 5;
    return { type, x, y, zone: inZone(x, y), velocity: Math.round(velocity), power: .65, command: .75,
      quality: .65 * 12 + lv * 1.75 + (velocity - 140) * .21, fx: pitcherFx };
  }

  function pitchPoint(pitch, progress) {
    const t = clamp(progress, 0, 1);
    const onset = pitch.onset ?? 0;
    const bend = clamp((t - onset) / (1 - onset), 0, 1);
    const curve = bend ** .93 * (1 - t) * 2.5;
    const atPlate = 1 - t;
    let x = pitch.x * t + (pitch.release ?? -1) * 0.18 * atPlate + pitch.breakX * curve;
    let y = pitch.y * t - 0.24 * atPlate - pitch.breakY * curve;
    if (pitch.type === 'KN') {
      x += Math.sin(31 * t) * Math.sin(Math.PI * t) * .14 * pitch.hand;
      y += Math.sin(23 * t) * Math.sin(Math.PI * t) * .09;
    }
    let alpha = 1;
    switch (pitch.fx) {
      case 'ghost': alpha = 1 - 0.94 * Math.sin(Math.PI * t) ** 4; break;
      case 'butterfly': x += 0.31 * Math.sin(28 * t) * Math.sin(Math.PI * t); break;
      case 'gravity': y -= 0.50 * Math.sin(Math.PI * t ** 3); break;
      case 'reverse': x -= 2.35 * pitch.breakX * curve; break;
    }
    return { x, y, alpha };
  }

  function hitProbabilities(options = {}, quality = 0.5, ratings = matchup(options)) {
    const { bat, arm, fatigue } = ratings;
    const { tactic, batterFx, pitch, timing = 0, bonuses = {} } = options;
    const contact = (bat.contact - 55) - (arm.stuff - 55) * 0.52 +
      fatigue * 15 - ((pitch?.quality || 14) - 14) * 0.60 - (bonuses.field || 0) * 0.6;
    const baseHitRate = clamp(0.323 + contact * 0.0029 + (quality - 0.5) * 0.49 +
      (batterFx === 'wind' ? 0.09 : 0) +
      (tactic === 'hitAndRun' ? 0.024 : 0), 0.09, 0.88);
    const hitRate = options.just ? Math.max(0.68, baseHitRate) : baseHitRate;
    const park = options.stadiumId != null && Stadium?.get(options.stadiumId);
    const parkFactor = park && (park.id === options.stadiumId || park.teamId === options.stadiumId) ? Stadium.hrFactor(park) : 1;
    const hr = clamp(0.084 + (bat.power - 55) * 0.00165 + (quality - 0.5) * 0.18 +
      (tactic === 'swingAway' ? 0.024 : 0) + (batterFx === 'blaze' ? 0.10 : 0) + (batterFx === 'sniper' ? 0.075 : 0) +
      ((bonuses.xbhBonus || 0) - (bonuses.arm || 0)) * 0.0017, 0.025, 0.46) * parkFactor;
    const double = clamp(0.18 + (tactic === 'swingAway' ? 0.018 : 0) + (bat.power - 55) * 0.0015 + (batterFx === 'sniper' ? 0.18 : 0) +
      ((bonuses.xbhBonus || 0) - (bonuses.arm || 0)) * 0.002, 0.09, 0.41);
    const triple = clamp(0.023 + (bat.speed - 55) * 0.0006, 0.008, 0.06);
    const ground = clamp(0.54 - (quality - 0.5) * 0.35 + timing * 0.21, 0.24, 0.78);
    return {
      homeRun: hitRate * hr, triple: hitRate * triple,
      double: hitRate * double, single: hitRate * (1 - hr - double - triple),
      groundOut: (1 - hitRate) * ground, flyOut: (1 - hitRate) * (1 - ground)
    };
  }

  function homeRunDistance(result, pitch) {
    return Math.round(105 + (result.quality ?? .52) * 37 - Math.abs(pitch?.x || 0) * 8);
  }

  function fairBall(options, quality, rng, ratings) {
    const { game, tactic } = options;
    let kind = pick(hitProbabilities(options, quality, ratings), rng);
    const { bat } = ratings;
    const extras = {};
    const infield = (options.batterFx === 'bolt' ? 0.30 : 0) + (options.bonuses?.infieldHitBonus || 0) / 100;
    if (kind === 'groundOut' && infield > 0 && rng() < infield) {
      kind = 'single';
      extras.infieldHit = true;
    }
    if (kind === 'groundOut' && game?.bases[0] && game.outs < 2 && tactic !== 'hitAndRun' &&
        rng() < clamp(0.27 - (bat.speed - 55) * 0.003, 0.09, 0.48)) kind = 'doublePlay';
    if (kind === 'flyOut' && game?.bases[2] && game.outs < 2 && rng() < 0.51) kind = 'sacrificeFly';
    if (kind === 'single' || kind === 'double') {
      // Decide the lead runner first so trailing runners can never pass it.
      const fromSecond = kind === 'double' || (game?.bases[1] && rng() < (tactic === 'hitAndRun' ? 0.94 : 0.73));
      const fromFirst = kind === 'double'
        ? (rng() < 0.52 ? 4 : 3)
        : (!game?.bases[1] || fromSecond) && rng() < (tactic === 'hitAndRun' ? 0.64 : 0.22) ? 3 : 2;
      extras.advances = { 1: fromFirst, 2: fromSecond ? 4 : 3 };
    }
    return { kind, ...extras };
  }

  // Field coordinates are metres from home, with positive x toward first base.
  const FIELD_POSITIONS = {
    P: [0, 18.4], '1B': [18, 23], '2B': [12, 34], SS: [-12, 34], '3B': [-18, 23],
    LF: [-42, 68], CF: [0, 88], RF: [42, 68]
  };
  const BATTED_PROFILES = {
    single: [['grounder', 27, 49, 530, 980], ['liner', 51, 79, 720, 1220]],
    double: [['liner', 78, 105, 1000, 1710], ['fly', 89, 111, 1450, 2300]],
    triple: [['liner', 98, 121, 1260, 1900], ['fly', 104, 124, 1600, 2390]],
    groundOut: [['grounder', 23, 44, 630, 1120]],
    doublePlay: [['grounder', 24, 39, 650, 1050]],
    sacrificeBunt: [['grounder', 5, 17, 520, 790]],
    flyOut: [['fly', 62, 102, 1220, 2290], ['popup', 21, 42, 1080, 1910]],
    sacrificeFly: [['fly', 68, 101, 1400, 2330]],
    homeRun: [['fly', 118, 146, 1730, 2660]]
  };
  const FIELD_CONTESTS = { groundOut: .20, flyOut: .20, single: .18, double: .25, triple: .30 };

  // Called with an independent random stream after resolving the pitch.
  function battedBall(kind, options = {}, rng = seededRandom(1)) {
    const profiles = BATTED_PROFILES[kind];
    if (!profiles) return null;
    const [type, near, far, short, long] = profiles[rng() < (kind === 'flyOut' ? .87 : .62) ? 0 : profiles.length - 1];
    let spray = (rng() * 2 - 1) * 45;
    if (kind === 'double' || kind === 'triple') spray = Math.sign(spray || 1) * (16 + Math.abs(spray) * .62);
    if (Number.isFinite(options.spray)) spray = options.spray;
    const distance = (near + (far - near) * rng()) * (options.distanceScale ?? 1);
    const hang = Math.round(short + (long - short) * rng());
    const angle = spray * Math.PI / 180;
    const landing = { x: Math.sin(angle) * distance, y: Math.cos(angle) * distance };
    const nearest = options.fielders?.reduce((best, player) => {
      const point = FIELD_POSITIONS[player.pos];
      if (!point) return best;
      const distance = Math.hypot(landing.x - point[0], landing.y - point[1]);
      return !best || distance < best.distance ? { player, distance } : best;
    }, null);
    const fielder = options.fielder || nearest?.player;
    const stats = fielder ? Skills.stats(fielder, options.catalog || [], { game: options.game }) : {};
    const field = stats.field ?? fielder?.stats?.fielding ?? 55;
    const speed = stats.speed ?? 55;
    const ability = (field - 55) * .0014 + (speed - 55) * .0007;
    const difficulty = (options.difficulty || 0) * .025;
    const hit = Object.hasOwn(Rules.HITS, kind);
    const chance = FIELD_CONTESTS[kind];
    const contest = chance && rng() < clamp(chance + (hit ? ability + difficulty : -ability - difficulty), .07, .44)
      ? (hit ? 'spectacular' : 'tough') : hit ? 'none' : 'routine';
    return { spray, distance, hang, type, landing, contest, mishandle: rng() };
  }

  function stealTarget(game) {
    return [2, 1].find(base => game?.bases[base - 1] != null && game.bases[base] === null) || null;
  }

  function buntRates(options) {
    const { bat } = matchup(options);
    const hit = clamp(0.075 + bat.speed * 0.0012 + (bat.contact - 55) * 0.0006, 0.06, 0.23);
    const advance = options.game?.bases.some(Boolean) && options.game.outs < 2
      ? clamp(0.77 + (bat.contact - 55) * 0.002, 0.60, 0.90) : hit;
    return { hit, advance };
  }

  function runnerSpeed(options, runner) {
    return Skills.stats(runner, options.catalog, { game: options.game }).speed + (options.bonuses?.runnerSpeed || 0);
  }

  function stealRate(options, from = stealTarget(options.game)) {
    if (!from || !options.game) return 0;
    const { bat, arm } = matchup(options);
    const runner = options.runners?.find(player => player.id === options.game.bases[from - 1]);
    const speed = runner ? runnerSpeed(options, runner) : bat.speed;
    return clamp(0.72 + (speed - 55) * 0.006 - (arm.control - 55) * 0.0018 -
      (options.bonuses?.arm || 0) * 0.003 - (from === 2 ? 0.08 : 0), 0.32, 0.92);
  }

  function tacticPlay(options, rng = seededRandom(1)) {
    const { tactic, game } = options;
    if (tactic === 'intentionalWalk') return { kind: 'intentionalWalk' };
    if (tactic === 'bunt') {
      const roll = rng();
      const { hit, advance } = buntRates(options);
      if (roll < hit) return { kind: 'single' };
      if (roll < advance) return { kind: 'sacrificeBunt' };
      return { kind: roll < 0.92 ? 'groundOut' : 'strikeout' };
    }
    const from = tactic === 'steal' && stealTarget(game);
    if (from) return { kind: rng() < stealRate(options, from) ? 'steal' : 'caughtStealing', from };
    return null;
  }

  function autoSteal(options, rng) {
    const from = stealTarget(options.game);
    const runner = from && options.runners?.find(player => player.id === options.game.bases[from - 1]);
    if (!runner) return null;
    const speed = runnerSpeed(options, runner);
    if (speed < 64 || rng() >= (speed - 55) / (from === 2 ? 1050 : 620)) return null;
    return tacticPlay({ ...options, tactic: 'steal' }, rng);
  }

  function resolvePitch(options, rng = seededRandom(1), ratings = matchup(options)) {
    const { pitch, game, tactic, batterFx, difficulty = 0, swing } = options;
    const { bat, arm, fatigue } = ratings;
    if (swing === false) return { kind: pitch.zone ? 'strike' : 'ball' };
    if (swing) {
      const cursor = swing.radius;
      const zone = clamp(0.205 + (bat.contact - 55) * 0.0016 + (bat.eye - 55) * 0.00045 +
        difficulty * 0.023 - (arm.stuff - 55) * 0.00085, 0.13, 0.3);
      const timing = Math.abs(swing.timing) / zone;
      const distance = swing.distance / cursor;
      const error = Math.hypot(timing, distance);
      if (error > (batterFx === 'wind' ? 1.63 : 1.35)) return { kind: 'swingMiss' };
      if (error > 1.0 && batterFx !== 'wind') return { kind: 'foul' };
      const just = error < 0.36;
      const reach = Math.max(0, Math.abs(pitch.x) - 0.53, Math.abs(pitch.y) - 0.53);
      const quality = clamp(1.13 - error * 0.65 - reach * 0.44, batterFx === 'sniper' ? 0.88 : 0.22, 1);
      const result = fairBall({ ...options, just, timing: swing.timing }, quality, rng, ratings);
      return { ...result, just, quality };
    }

    const strikes = game?.strikes ?? 0;
    const chase = clamp(0.30 - (bat.eye - 55) * 0.0033 + strikes * 0.025 + (tactic === 'hitAndRun' ? 0.17 : 0), 0.08, 0.76);
    const attacksFirstPitch = strikes === 0 && game?.balls === 0 && options.catalog?.some(
      skill => skill.effect?.when === 'first_pitch' && options.batter?.skills?.includes(skill.id));
    const swingChance = pitch.zone
      ? 0.67 + strikes * 0.046 + (tactic === 'hitAndRun' ? 0.10 : 0) + (attacksFirstPitch ? 0.08 : 0)
      : chase;
    if (rng() >= swingChance) return { kind: pitch.zone ? 'strike' : 'ball' };
    const opposed = (bat.contact - 55) - (arm.stuff - 55) * 0.57 + (options.predictability || 0);
    const contact = clamp((pitch.zone ? 0.85 : 0.63) + opposed * 0.0027 - (options.bonuses?.whiffBonus || 0) * 0.002 +
      (bat.contact - 55) * 0.001 + fatigue * 0.051 - ((pitch.quality || 14) - 14) * 0.004 + difficulty * 0.055 - (tactic === 'swingAway' ? 0.022 : 0), 0.34, 0.98);
    if (rng() >= contact) return { kind: 'swingMiss' };
    if (rng() < (pitch.zone ? 0.38 : 0.49)) return { kind: 'foul' };
    return fairBall(options, batterFx === 'sniper' ? 0.88 : pitch.zone ? 0.54 : 0.35, rng, ratings);
  }

  function simulateGame({ away, home, seed = 1, innings = 9, catalog = [], decide = () => ({}), fielding, maxPlays = 6000 } = {}) {
    const rng = seededRandom(seed);
    const teams = [away, home];
    const battingOrder = [0, 0];
    const stats = teams.map(() => ({ plateAppearances: 0, atBats: 0, hits: 0, walks: 0, strikeouts: 0, pitches: 0 }));
    const streaks = new Map();
    const log = [];
    let game = Rules.createGame({ innings });
    while (!game.finished) {
      if (log.length >= maxPlays) throw new RangeError('Game exceeded the configured play limit');
      const side = Rules.battingSide(game);
      const lineup = teams[side]?.lineup;
      const batter = lineup?.[battingOrder[side] % lineup.length] || EMPTY_BATTER;
      const pitcher = teams[1 - side]?.pitcher || EMPTY_PITCHER;
      const context = {
        game, batter, pitcher, side, runners: lineup, catalog, stadiumId: home?.id,
        streak: streaks.get(batter) || 0, pitchCount: stats[1 - side].pitches
      };
      const selected = decide(context) || {};
      const options = typeof selected === 'string' ? { ...context, tactic: selected } : { ...context, ...selected };
      let result = tacticPlay(options, rng);
      if (!result) {
        const pitch = makePitch(options, rng);
        stats[1 - side].pitches++;
        result = resolvePitch({ ...options, pitch }, rng);
      }
      if (fielding && Object.hasOwn(BATTED_PROFILES, result.kind)) {
        const fielders = teams[1 - side]?.lineup || [];
        const fieldOptions = { ...options, fielders };
        const fieldRandom = seededRandom(seed ^ Math.imul(log.length + 1, 0x2eb0a617));
        const ball = battedBall(result.kind, fieldOptions, fieldRandom);
        result = fielding(result, ball, fieldOptions) || result;
      }
      const play = Rules.applyPlay(game, { ...result, batter: batter.id ?? true });
      log.push({ inning: game.inning, half: game.half, side, ...result, kind: play.kind, runs: play.runs });
      game = play.state;
      if (play.plateEnded) {
        const batting = stats[side];
        battingOrder[side]++;
        batting.plateAppearances++;
        if (Rules.countedAtBat(play.kind)) batting.atBats++;
        if (play.hitKind) {
          batting.hits++;
          streaks.set(batter, (streaks.get(batter) || 0) + 1);
        } else streaks.set(batter, 0);
        if (play.kind === 'walk' || play.kind === 'intentionalWalk') batting.walks++;
        if (play.kind === 'strikeout') batting.strikeouts++;
      }
    }
    return { state: game, stats, log };
  }

  function simulateSeries({ teams, bestOf = 7, winsNeeded, advantage, seed = 1, innings = 9,
    catalog = [], homeOrder = [0, 0, 1, 1, 0, 1, 0] }) {
    const rng = seededRandom(seed);
    let series = Rules.createSeries({ bestOf, winsNeeded, advantage });
    const games = [];
    while (!series.finished) {
      const home = homeOrder[series.played % homeOrder.length] ?? 0;
      const away = 1 - home;
      const game = simulateGame({ away: teams[away], home: teams[home], innings, catalog, seed: rng() * 4294967296 });
      series = Rules.recordSeriesGame(series, game.state.winner === 1 ? home : away);
      games.push({ away, home, ...game });
    }
    return { state: series, games };
  }

  return {
    PITCHES, TACTICS, FIELD_POSITIONS, battedBall, clamp, seededRandom, matchup, repertoire, inZone, pitchPreview, makePitch, makeRecordedPitch, pitchPoint,
    fatigueLevel, buntRates, runnerSpeed, stealRate, stealTarget, tacticPlay, autoSteal, hitProbabilities, homeRunDistance,
    resolvePitch, simulateGame, simulateSeries
  };
});
