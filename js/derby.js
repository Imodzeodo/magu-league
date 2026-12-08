(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./sim'));
  else root.Derby = factory(root.Sim);
})(globalThis, function (Sim) {
  'use strict';

  const OUT_LIMIT = 10;
  const ROUND_TIME = 120;
  const ROUNDS = ['1라운드', '2라운드', '결승'];

  function candidates(players, legends) {
    const power = (a, b) => b.stats.power - a.stats.power;
    const hitters = players.filter(p => p.team && p.role === 'batter').sort(power);
    const counts = new Map();
    const roster = hitters.filter(p => {
      const count = (counts.get(p.team) || 0) + 1;
      counts.set(p.team, count);
      return count <= 2;
    });
    const archived = new Map();
    for (const record of legends) {
      const p = record.player;
      if (p.role !== 'batter' || !Number.isFinite(p.stats.power)) continue;
      const id = 'derby-legend-' + (record.careerId || record.id);
      if (!archived.has(id)) archived.set(id, { ...p, id, legend: true });
    }
    return [...roster, ...archived.values()].sort(power);
  }

  function create(batter, opponents, seed) {
    const rng = Sim.seededRandom(seed);
    return {
      batter, round: 0, completed: [],
      opponents: opponents.slice(0, 3).map(p => ({
        name: p.name, scores: ROUNDS.map(() => Math.max(1, Math.round((p.stats.power - 55) / 9 + rng() * 5)))
      })),
      outs: 0, homers: 0, streak: 0, bestDistance: 0, distance: 0, time: ROUND_TIME, bonus: 0
    };
  }

  function strike(state, kind, quality, seed) {
    if (kind !== 'homeRun') {
      state.outs++;
      state.streak = 0;
      state.distance = 0;
      state.bonus = 0;
      return;
    }
    state.homers++;
    state.streak++;
    const ball = Sim.battedBall('homeRun', {}, Sim.seededRandom(seed));
    state.distance = Math.round(ball.distance + ((quality ?? .6) - .6) * 14 + (state.batter.stats.power - 70) * .11);
    state.bestDistance = Math.max(state.bestDistance, state.distance);
    state.bonus = state.streak >= 2 ? 5 : 0;
    state.time += state.bonus;
  }

  function finishRound(state) {
    const score = { homers: state.homers, outs: state.outs, distance: state.bestDistance,
      rivals: state.opponents.map(p => ({ name:p.name,homers:p.scores[state.round] })) };
    state.completed.push(score);
    if (state.round === ROUNDS.length - 1) {
      return { done: true, won: state.homers >= state.opponents[0].scores[state.round] };
    }
    const total = state.completed.reduce((sum, current) => sum + current.homers, 0);
    const aiTotal = rival => rival.scores.slice(0, state.round + 1).reduce((sum, count) => sum + count, 0);
    state.opponents.sort((a, b) => aiTotal(b) - aiTotal(a));
    if (total < aiTotal(state.opponents.at(-1))) return { done: true, won: false };
    state.opponents.pop();
    return { done: false, won: false };
  }

  function nextRound(state) {
    state.round++;
    Object.assign(state, { outs: 0, homers: 0, streak: 0, bestDistance: 0, distance: 0, time: ROUND_TIME, bonus: 0 });
  }

  return { OUT_LIMIT, ROUND_TIME, ROUNDS, candidates, create, strike, finishRound, nextRound };
});
