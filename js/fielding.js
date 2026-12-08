(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./rules'), require('./sim'), require('./skills'));
  } else root.Fielding = factory(root.Rules, root.Sim, root.Skills);
})(globalThis, function (Rules, Sim, Skills) {
  'use strict';

  const BASES = [{ x: 0, y: 0 }, { x: 19.4, y: 19.4 }, { x: 0, y: 38.8 }, { x: -19.4, y: 19.4 }, { x: 0, y: 0 }];
  const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const lerp = (a, b, t) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
  const contested = ball => ball && ['tough', 'spectacular'].includes(ball.contest);
  const directBall = (ball, kind) => Boolean(ball && kind !== 'homeRun');
  const outfield = ball => ball.landing.y >= 49 || ball.distance >= 65;
  const timing = (elapsed, expected) => {
    const error = Math.abs(elapsed - expected);
    return error <= 60 ? 'perfect' : error <= 140 ? 'good' : 'miss';
  };
  const catchWindow = (ball, direct) => ball.contest === 'routine' ? 245 : direct && ball.contest === 'tough' ? 190 : 140;
  const fielderSpeed = stats => 6.5 + stats.speed * .055;
  const runnerSpeed = speed => 6.15 + speed * .043;
  const scoreChance = (margin, width = .27) => Sim.clamp(.5 + margin / width, 0, 1);

  function defender(ball, options = {}) {
    const players = [options.pitcher, ...(options.fielders || [])].filter(Boolean);
    const roster = Object.entries(Sim.FIELD_POSITIONS).map(([pos, [x, y]]) => ({
      player: players.find(player => pos === 'P' ? player.role === 'pitcher' : player.pos === pos),
      pos, point: { x, y }
    }));
    const selected = roster.reduce((closest, current) =>
      distance(current.point, ball.landing) < distance(closest.point, ball.landing) ? current : closest);
    const stats = { field: 55, speed: 55, arm: 55,
      ...(selected.player && Skills.stats(selected.player, options.catalog || [], { game: options.game })) };
    const catchTime = Sim.clamp(Math.round(ball.hang * .72), 540, 1330);
    // The camera opens after the fielder's first reaction. Carry over an
    // approach position that remains harder for a deep gap than a routine hop.
    const gap = distance(selected.point, ball.landing);
    const reach = catchTime / 1000 * fielderSpeed(stats);
    const reaction = (Math.abs(ball.spray) * .31 + ball.hang * .0061) % 1;
    const startGap = ball.contest === 'tough' ? Math.min(gap, reach + .7) : ball.contest === 'spectacular' ?
      reach + 2.92 + reaction * 4.85 + (options.directFielding ? .3 : 0) : Math.min(gap, reach * .70);
    const start = lerp(ball.landing, selected.point, gap ? startGap / gap : 0);
    return { ...selected, stats, start, catchTime, direct: options.directFielding };
  }

  function move(point, target, metres) {
    const gap = distance(point, target);
    return lerp(point, target, gap ? Math.min(1, Math.max(0, metres) / gap) : 0);
  }

  function catchBall(ball, selected, point, elapsed, dive = false) {
    const gap = distance(ball.landing, point);
    const error = Math.abs(elapsed - selected.catchTime);
    const grade = error <= 60 ? 'perfect' : error <= catchWindow(ball, selected.direct) ? 'good' : 'miss';
    const radius = 1.25 + (selected.stats.field || 55) * .014 + (dive ? 2 : 0);
    const spectacular = ball.contest === 'spectacular';
    const caught = gap <= radius && (spectacular ? grade === 'perfect' && dive : grade !== 'miss');
    return { caught, grade, gap, greatPlay: caught && spectacular };
  }

  function missedBall(result, ball, selected, catchResult, direct) {
    if (Object.hasOwn(Rules.HITS, result.kind) || (!direct && (ball.contest !== 'tough' || (ball.mishandle ?? 0) > .15))) return result;
    const { advances, ...contact } = result;
    if (catchResult.gap < 2.8 && (!direct || (ball.mishandle ?? 0) < .6)) {
      return { ...contact, kind: 'error', fielder: selected.player?.id, withoutError: result };
    }
    return { ...contact, kind: ball.type === 'grounder' || ball.distance < (direct ? 90 : 85) ? 'single' : 'double',
      infieldHit: ball.type === 'grounder' };
  }

  function throwGrade(value) {
    if (value > .90 || value < .42) return 'error';
    if (value >= .72 && value <= .84) return 'perfect';
    return value >= .61 ? 'good' : 'weak';
  }

  function automaticThrowGrade(ball, selected, meter) {
    return meter > .90 || (ball.mishandle ?? 1) < (100 - (selected.stats.arm ?? 55)) / 600 ? 'error' : 'weak';
  }

  function throwTime(from, target, arm = 55, grade = 'good') {
    const multiplier = { perfect: 1.12, good: 1, weak: .73, error: .63 }[grade];
    return .25 + distance(from, target) / ((21 + arm * .24) * multiplier);
  }

  function race({ from, target, arm, speed = 55, grade = 'good', headStart = 0, lead = 0 }) {
    const throwSeconds = throwTime(from, BASES[target], arm, grade);
    const runSeconds = Math.max(0, (27.43 - lead) / runnerSpeed(speed) - headStart);
    return { throwSeconds, runSeconds, margin: runSeconds - throwSeconds, out: throwSeconds < runSeconds };
  }

  function forceRunner(game, target) {
    if (target === 1) return 0;
    return game.bases.slice(0, target - 1).every(runner => runner != null) ? target - 1 : null;
  }

  function throwRunner(game, base) {
    return forceRunner(game, base) ?? (game.bases[base - 2] != null ? base - 1 :
      base < 4 && game.bases[base - 1] != null ? base : null);
  }

  function wantedBase(game, ball) {
    if (ball.type !== 'grounder' && game.outs < 2 && game.bases[2] != null) return 4;
    return ball.type === 'grounder' && game.outs < 2 && game.bases[0] != null ? 2 : 1;
  }

  function playerSpeed(options, from) {
    const player = from ? options.runners?.find(player => player.id === options.game.bases[from - 1]) : options.batter;
    return player ? Sim.runnerSpeed(options, player) : 55;
  }

  function defend(result, ball, selected, catchResult, options, target, grade = 'good') {
    if (!catchResult) return result;
    if (!catchResult.caught) return missedBall(result, ball, selected, catchResult, options.directFielding || options.mustCatch);
    if (ball.contest === 'none') return result;
    if (ball.type !== 'grounder') {
      if (ball.contest === 'spectacular') return {
        ...result, kind: 'flyOut', advances: undefined, greatPlay: true, fielder: selected.player?.id
      };
      if (result.kind === 'sacrificeFly' && target === 4 && options.game.outs < 2 && options.game.bases[2] != null) {
        const finish = race({ from: ball.landing, target, arm: selected.stats.arm, speed: playerSpeed(options, 3),
          grade: grade === 'error' ? 'good' : grade, headStart: .75 });
        if (finish.out) {
          const clean = { kind: 'thrownOut', from: 3, catchOut: true };
          return grade === 'error' ? { ...result, kind: 'error', batterTo: 0, catchOut: true, fielder: selected.player?.id,
            advances: { 3: 4 }, withoutError: clean } : { ...result, ...clean, closePlay: finish };
        }
        return { ...result, closePlay: finish };
      }
      return { ...result, greatPlay: catchResult.greatPlay };
    }
    const { game } = options;
    const base = target != null && throwRunner(game, target) != null ? target : wantedBase(game, ball);
    const from = throwRunner(game, base);
    const tag = forceRunner(game, base) == null;
    const bunt = options.directFielding && result.kind === 'sacrificeBunt';
    const turnsTwo = base === 2 && game.outs < 2 && (options.directFielding ?
      result.kind === 'doublePlay' && ['perfect', 'good'].includes(grade) : grade === 'perfect');
    const clean = tag ? { kind: 'thrownOut', from, batterTo: 1, force: false } :
      from === 0 ? { kind: bunt ? 'sacrificeBunt' : 'groundOut' } : turnsTwo ? { kind: 'doublePlay' } :
        { kind: 'fieldersChoice', from };
    const finish = race({ from: ball.landing, target: base, arm: selected.stats.arm, grade: grade === 'error' && tag ? 'good' : grade,
      speed: playerSpeed(options, from), headStart: from === base ? 0 : selected.catchTime / 1000 + .32,
      lead: from === base ? 21 : from ? 1.8 : 0 });
    const tagSafe = { kind: 'fieldersChoice', from: null, batterTo: 1, advances: { [from]: base } };
    if (grade === 'error') return {
      ...result, kind: 'error', fielder: selected.player?.id, withoutError: tag && !finish.out ? tagSafe : clean,
      advances: Object.fromEntries(game.bases.flatMap((runner, i) => runner == null ? [] : [[i + 1, Math.min(4, i + 3)]]))
    };
    if (tag) return { ...result, ...(finish.out ? clean : tagSafe), closePlay: finish, fielder: selected.player?.id };
    const kind = finish.out ? clean.kind : 'single';
    return { ...result, ...clean, kind, infieldHit: !finish.out, greatPlay: catchResult.greatPlay && finish.out,
      fielder: selected.player?.id, closePlay: finish };
  }

  function extraTargets(result, options) {
    const { game, batter } = options;
    if (game.outs >= 2 && !Object.hasOwn(Rules.HITS, result.kind)) return [];
    if (['flyOut', 'sacrificeFly'].includes(result.kind)) {
      const base = [3, 2, 1].find(base => game.bases[base - 1] != null && (base === 3 || game.bases[base] == null));
      return base ? [{ runner: game.bases[base - 1], from: base, at: base, target: base + 1, tag: true }] : [];
    }
    if (!Object.hasOwn(Rules.HITS, result.kind) || result.kind === 'homeRun') return [];
    const preview = Rules.applyPlay(game, { ...result, batter: batter.id });
    if (preview.state.finished) return [];
    return preview.actions.filter(action => action.to && action.to < 4 &&
      (action.to === 3 || preview.state.bases[action.to] == null)).map(action => ({
      runner: action.runner, from: action.from, at: action.to, target: action.to + 1, tag: false
    }));
  }

  function advanceRace(ball, contender, options, grade = 'good') {
    const selected = defender(ball, options);
    const speed = playerSpeed(options, contender.from);
    const depth = distance(ball.landing, BASES[contender.target]);
    const headStart = contender.tag ? .12 : Sim.clamp(depth / 100 + .44 - (contender.at - contender.from) * .19, .18, 1.4);
    return race({ from: ball.landing, target: contender.target, arm: selected.stats.arm, speed, grade,
      headStart, lead: contender.tag ? 0 : 4 });
  }

  function advanceChance(ball, contender, options) {
    return Sim.clamp(scoreChance(-advanceRace(ball, contender, options).margin, .8), .05, .95);
  }

  function advanceRunner(result, ball, contender, options, rng, finish = advanceRace(ball, contender, options)) {
    const success = rng() < Sim.clamp(scoreChance(-finish.margin, .8), .05, .95);
    const preview = Rules.applyPlay(options.game, { ...result, batter: options.batter.id });
    const advances = Object.fromEntries(preview.actions.filter(action => action.from && action.to != null)
      .map(action => [action.from, action.to]));
    if (contender.tag) {
      return success ? { ...result, kind: contender.target === 4 ? 'sacrificeFly' : 'flyOut', tagUp: true, advances: { ...advances, [contender.from]: contender.target },
        manualRun: true, closePlay: { ...finish, out: false } } : {
        ...result, kind: 'thrownOut', from: contender.from, batterTo: null, catchOut: true,
        advances, closePlay: { ...finish, out: true }
      };
    }
    if (!success) return { ...result, kind: 'thrownOut', from: contender.from, hitKind: result.kind,
      advances, closePlay: { ...finish, out: true } };
    if (contender.from === 0) return { ...result, batterTo: contender.target, manualRun: true, closePlay: { ...finish, out: false } };
    return { ...result, advances: { ...advances, [contender.from]: contender.target },
      manualRun: true, closePlay: { ...finish, out: false } };
  }

  function relayRunner(result, ball, options, rng) {
    const runner = extraTargets(result, options).reduce((lead, current) => !lead || current.at > lead.at ? current : lead, null);
    return runner && rng() < advanceChance(ball, runner, options) * .35 ? runner : null;
  }

  function relayPlay(result, ball, runner, options, rng, grade) {
    if (!runner) return result;
    if (grade === 'error') {
      const { manualRun, closePlay, ...record } = advanceRunner(result, ball, runner, options, () => 0);
      if (!advanceRace(ball, runner, options).out) return record;
      return { ...record, kind: 'error', hitKind: result.kind, withoutError: result, fielder: defender(ball, options).player?.id };
    }
    const finish = advanceRace(ball, runner, options, grade);
    const { manualRun, closePlay, ...record } = advanceRunner(result, ball, runner, options, grade ? rng : () => 0, finish);
    return grade ? { ...record, closePlay } : record;
  }

  function steal(options, start, lead, rng, from = Sim.stealTarget(options.game), expected = 180) {
    if (!from) return null;
    const grade = start == null ? 'good' : timing(start, expected);
    const adjustment = grade === 'perfect' ? .15 : grade === 'good' ? .04 : -.14;
    const success = rng() < Sim.clamp(Sim.stealRate(options, from) + adjustment + lead * .034, .05, .98);
    return { kind: success ? 'steal' : 'caughtStealing', from, manualRun: success };
  }

  function stealChance(options, from, lead, pitch, deliveryMs) {
    const catcher = options.fielders?.find(player => player.pos === 'C');
    const arm = catcher ? Skills.stats(catcher, options.catalog || [], { game: options.game }).arm : 55;
    const pop = throwTime(BASES[0], BASES[from + 1], arm);
    const neutral = throwTime(BASES[0], BASES[from + 1], 55);
    const motion = (deliveryMs - 550) / 1000;
    const flight = 66.38 / (pitch?.velocity ?? 141) - .47;
    return Sim.clamp(Sim.stealRate(options, from) - .075 + lead * .053 + (pop - neutral + motion + flight) * .50 -
      (pitch?.pitchout ? .29 : 0) - (from === 3 ? .34 : 0), .05, .97);
  }

  function liveSteal(options, from, lead, pitch, deliveryMs, rng) {
    const chance = stealChance(options, from, lead, pitch, deliveryMs);
    const roll = rng();
    const out = roll >= chance;
    return { kind: out ? 'caughtStealing' : 'steal', from, chance, margin: (roll - chance) * .90, manualRun: !out };
  }

  function pickoffRisk(lead) {
    return [0, .06, .16, .30][lead] || 0;
  }

  return { BASES, contested, directBall, outfield, timing, catchWindow, defender, fielderSpeed, move, lerp, catchBall, throwGrade,
    automaticThrowGrade, throwRunner,
    runnerSpeed, throwTime, race, wantedBase, defend, extraTargets, advanceRace, advanceChance, advanceRunner, relayRunner, relayPlay,
    scoreChance, steal, stealChance, liveSteal, pickoffRisk };
});
