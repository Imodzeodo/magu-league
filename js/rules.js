(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.Rules = api;
})(globalThis, function () {
  'use strict';
  const HITS = { single: 1, double: 2, triple: 3, homeRun: 4 };
  const LABELS = {
    ball: '볼', strike: '스트라이크', swingMiss: '헛스윙', foul: '파울',
    walk: '볼넷', intentionalWalk: '고의사구', hitByPitch: '몸에 맞는 공',
    strikeout: '삼진', groundOut: '땅볼 아웃', flyOut: '뜬공 아웃',
    doublePlay: '병살타', sacrificeFly: '희생플라이', sacrificeBunt: '희생번트',
    single: '안타', double: '2루타', triple: '3루타', homeRun: '홈런',
    steal: '도루 성공', caughtStealing: '도루 실패', pickoff: '견제 아웃',
    error: '실책', fieldersChoice: '야수 선택', thrownOut: '송구 아웃', tagUp: '태그업'
  };

  function createGame({ innings = 9 } = {}) {
    if (!Number.isInteger(innings) || innings < 1) throw new RangeError('innings must be a positive integer');
    return {
      innings, inning: 1, half: 'top', balls: 0, strikes: 0, outs: 0,
      bases: [null, null, null], scores: [0, 0], hits: [0, 0], errors: [0, 0],
      lines: [[0], [null]], finished: false, winner: null
    };
  }

  function battingSide(state) {
    return state.half === 'top' ? 0 : 1;
  }

  // Advancements are indexed by the runner's old base. Destinations 1–3 hold
  // runners and 4 scores them. Omitted runners use the play's default advancement.
  function applyPlay(previous, input) {
    const play = typeof input === 'string' ? { kind: input } : input;
    const state = {
      ...previous, bases: [...previous.bases], scores: [...previous.scores],
      hits: [...previous.hits], errors: [...(previous.errors || [0, 0])], lines: previous.lines.map(line => [...line])
    };
    let kind = play.kind;
    const side = battingSide(state);
    const actions = [];
    let plateEnded = false;
    let halfEnded = false;
    let runs = 0;
    let hitKind = null;
    const batter = play.batter ?? true;
    const walkoffHalf = side === 1 && state.inning >= state.innings;
    const hasHomeLead = () => state.scores[1] > state.scores[0];

    function score(runner, from) {
      if (kind !== 'homeRun' && walkoffHalf && hasHomeLead()) return;
      runs++;
      state.scores[side]++;
      state.lines[side][state.inning - 1]++;
      actions.push({ runner, from, to: 4 });
    }

    function put(runner, from, to) {
      if (to >= 4) score(runner, from);
      else {
        state.bases[to - 1] = runner;
        if (from !== to) actions.push({ runner, from, to });
      }
    }

    function advance(hit, destinations = {}) {
      const old = state.bases;
      state.bases = [null, null, null];
      for (let base = 3; base >= 1; base--) {
        if (old[base - 1] !== null) put(old[base - 1], base, destinations[base] ?? base + hit);
      }
    }

    function fieldOutcome() {
      const old = state.bases;
      const hit = HITS[play.hitKind] || 0;
      const safeBatter = play.batterTo ?? (kind === 'thrownOut' && !hit ? null : hit || 1);
      const out = kind === 'error' ? null : Object.hasOwn(play, 'from') ? play.from : kind === 'fieldersChoice' ? 1 : 0;
      const runner = out === 0 ? batter : old[out - 1];
      const retired = out != null && runner != null;
      if (retired) state.outs++;
      if (play.catchOut) state.outs++;
      const suppressRuns = retired && state.outs >= 3 && (out === 0 && !hit || (play.force ?? (kind === 'fieldersChoice')));
      state.bases = [null, null, null];
      let ceiling = 4;
      for (let base = 3; base >= 1; base--) {
        if (base === out || old[base - 1] == null) continue;
        const forced = safeBatter && old.slice(0, base).every(value => value !== null);
        const desired = play.advances?.[base] ?? (hit ? base + hit : forced ? base + 1 : base);
        const to = Math.max(base, Math.min(desired, ceiling));
        if (to < 4 || !suppressRuns) put(old[base - 1], base, to);
        if (to < 4) ceiling = to - 1;
      }
      if (out !== 0 && safeBatter) {
        const to = Math.min(safeBatter, ceiling);
        if (to >= 1 && (to < 4 || !suppressRuns)) put(batter, 0, to);
      }
      if (retired) actions.push({ runner, from: out, to: null });
      if (kind === 'error') state.errors[1 - side]++;
      if (hit) { hitKind = play.hitKind; state.hits[side]++; }
      plateEnded = true;
    }

    function liveOutcome() {
      const old = state.bases;
      const byTime = play.liveRunners.slice().sort((a, b) => a.at - b.at);
      const retired = byTime.filter(move => move.to === null);
      const third = retired[2 - state.outs];
      const noRun = third && (third.force || third.from === 0 && !play.hitKind);
      state.bases = [null, null, null];
      for (const move of byTime) {
        const runner = move.from ? old[move.from - 1] : batter;
        if (runner == null) continue;
        if (move.to === null) {
          if (state.outs < 3) {
            state.outs++;
            actions.push({ runner, from: move.from, to: null });
          }
        } else if (move.to !== 4 || (!noRun && (!third || move.at < third.at))) {
          put(runner, move.from, move.to);
        }
      }
      plateEnded = true;
      hitKind = play.hitKind;
      if (hitKind && walkoffHalf && hasHomeLead()) {
        const winning = actions.findLast(action => action.to === 4);
        if (winning) {
          const credit = Math.min(HITS[hitKind], 4 - winning.from);
          hitKind = Object.keys(HITS).find(key => HITS[key] === credit);
          if (Object.hasOwn(HITS, kind)) kind = hitKind;
        }
      }
      if (hitKind) state.hits[side]++;
    }

    function forceAdvance() {
      if (state.bases[0] !== null) {
        if (state.bases[1] !== null) {
          if (state.bases[2] !== null) score(state.bases[2], 3);
          put(state.bases[1], 2, 3);
        }
        put(state.bases[0], 1, 2);
      }
      put(batter, 0, 1);
    }

    function stealBase(from = play.from ?? 1, call = kind) {
      if (from < 1 || from > 3 || state.bases[from - 1] === null ||
          (from < 3 && state.bases[from] !== null)) return;
      const runner = state.bases[from - 1];
      state.bases[from - 1] = null;
      if (call === 'steal' || call === 'tagUp') put(runner, from, from + 1);
      else {
        state.outs++;
        actions.push({ runner, from, to: null });
      }
    }

    function finish() {
      state.finished = true;
      state.winner = hasHomeLead() ? 1 : 0;
    }

    if (!state.finished) {
      if (kind === 'ball' && ++state.balls === 4) kind = 'walk';
      if ((kind === 'strike' || kind === 'swingMiss') && ++state.strikes === 3) kind = 'strikeout';
      if (kind === 'foul') state.strikes = Math.min(2, state.strikes + 1);

      if (play.liveRunners) liveOutcome();
      else if (Object.hasOwn(HITS, kind)) {
        let hit = HITS[kind];
        advance(hit, play.advances);
        if (kind !== 'homeRun' && walkoffHalf && hasHomeLead()) {
          hit = Math.min(hit, 4 - actions.findLast(action => action.to === 4).from);
          kind = Object.keys(HITS).find(key => HITS[key] === hit);
        }
        const available = state.bases.findIndex((runner, index) => index + 1 >= hit && runner != null);
        const maximum = available === -1 ? 4 : available;
        put(batter, 0, Math.max(hit, Math.min(maximum, play.batterTo ?? hit)));
        state.hits[side]++;
        hitKind = kind;
        plateEnded = true;
      } else {
        switch (kind) {
          case 'walk':
          case 'intentionalWalk':
          case 'hitByPitch':
            forceAdvance();
            plateEnded = true;
            break;
          case 'strikeout':
          case 'groundOut':
          case 'flyOut':
          case 'sacrificeBunt':
          case 'sacrificeFly':
          case 'doublePlay':
            state.outs++;
            if (kind === 'doublePlay' && state.outs < 3 && state.bases[0] !== null) {
              state.outs++;
              actions.push({ runner: state.bases[0], from: 1, to: null });
              state.bases[0] = null;
            }
            if (state.outs < 3 && kind === 'sacrificeBunt') advance(1);
            if (state.outs < 3 && kind === 'sacrificeFly') advance(0, play.advances || { 3: 4 });
            if (state.outs < 3 && kind === 'groundOut' && play.advances) advance(0, play.advances);
            if (state.outs < 3 && kind === 'flyOut' && play.tagUp) advance(0, play.advances);
            plateEnded = true;
            break;
          case 'error':
          case 'fieldersChoice':
          case 'thrownOut':
            fieldOutcome();
            break;
          case 'steal':
          case 'caughtStealing':
            if (play.stealResults) {
              for (const attempt of play.stealResults.slice().sort((a, b) => b.from - a.from)) {
                if (state.outs >= 3 || walkoffHalf && hasHomeLead()) break;
                stealBase(attempt.from, attempt.kind);
              }
            } else stealBase();
            break;
          case 'tagUp':
            stealBase();
            break;
          case 'pickoff': {
            const from = play.from ?? 1;
            const runner = state.bases[from - 1];
            if (runner != null) {
              state.bases[from - 1] = null;
              state.outs++;
              actions.push({ runner, from, to: null });
            }
            break;
          }
          case 'ball':
          case 'strike':
          case 'swingMiss':
          case 'foul':
            break;
          default:
            throw new RangeError('Unknown play: ' + kind);
        }
      }
      if (plateEnded) state.balls = state.strikes = 0;
      if (walkoffHalf && hasHomeLead()) finish();

      if (state.outs >= 3) {
        halfEnded = true;
        if (state.inning >= state.innings &&
            ((side === 0 && hasHomeLead()) || (side === 1 && state.scores[0] !== state.scores[1]))) {
          finish();
        }
        if (!state.finished) {
          state.outs = state.balls = state.strikes = 0;
          state.bases = [null, null, null];
          if (side === 0) {
            state.half = 'bottom';
            state.lines[1][state.inning - 1] = 0;
          } else {
            state.inning++;
            state.half = 'top';
            state.lines[0].push(0);
            state.lines[1].push(null);
          }
        }
      }
    }
    return { state, kind, hitKind, runs, actions, plateEnded, halfEnded };
  }

  function countedAtBat(kind) {
    return Object.hasOwn(HITS, kind) ||
      ['groundOut', 'flyOut', 'doublePlay', 'strikeout', 'error', 'fieldersChoice', 'thrownOut'].includes(kind);
  }

  function replayCleanPlay(clean, actual, play) {
    const cleanBase = from => {
      const runner = actual.bases[from - 1];
      return runner == null ? 0 : clean.bases.indexOf(runner) + 1;
    };
    if (play.stealResults) {
      const stealResults = play.stealResults.flatMap(attempt => {
        const from = cleanBase(attempt.from);
        return from ? [{ ...attempt, from }] : [];
      });
      return applyPlay(clean, { ...play, stealResults });
    }
    if (play.liveRunners) {
      const liveRunners = play.liveRunners.flatMap(move => {
        if (!move.from) return [move];
        const from = cleanBase(move.from);
        if (!from) return [];
        const to = move.to === null ? null : Math.min(4, from + move.to - move.from);
        return [{ ...move, from, to }];
      });
      return applyPlay(clean, { ...play, liveRunners });
    }
    const from = play.from === undefined && play.kind === 'fieldersChoice' ? 1 : play.from;
    if (play.kind === 'doublePlay' && cleanBase(1) !== 1) {
      const at = cleanBase(1);
      if (at) return applyPlay(clean, { ...play, kind: 'thrownOut', from: at, catchOut: true, batterTo: 0, force: true });
      return applyPlay(clean, { ...play, kind: clean.bases[0] != null ? 'doublePlay' : 'groundOut' });
    }
    const base = from > 0 ? cleanBase(from) : from;
    const advances = play.advances && Object.fromEntries(Object.entries(play.advances).flatMap(([start, end]) => {
      const at = cleanBase(Number(start));
      return at ? [[at, Math.min(at + Math.max(0, end - Number(start)), 4)]] : [];
    }));
    if (from > 0 && !base) {
      if (play.kind === 'fieldersChoice' || play.kind === 'thrownOut') {
        const kind = play.hitKind || (play.catchOut ? 'flyOut' : 'groundOut');
        const hasAdvances = advances && Object.keys(advances).length > 0;
        return applyPlay(clean, { batter: play.batter, kind, advances, ...(kind === 'flyOut' && hasAdvances ? { tagUp: true } : {}) });
      }
      if (['steal', 'caughtStealing', 'pickoff', 'tagUp'].includes(play.kind)) return { state: clean, actions: [] };
    }
    return applyPlay(clean, { ...play, ...(from === undefined ? {} : { from: base }), advances });
  }

  function createSeries({ bestOf = 7, winsNeeded = Math.floor(bestOf / 2) + 1, advantage = [0, 0] } = {}) {
    if (!Number.isInteger(bestOf) || bestOf < 1 || !Number.isInteger(winsNeeded) || winsNeeded < 1 ||
        advantage.length !== 2 || advantage.some(wins => !Number.isInteger(wins) || wins < 0 || wins >= winsNeeded)) {
      throw new RangeError('Invalid series format');
    }
    return { bestOf, winsNeeded, wins: [...advantage], played: 0, finished: false, winner: null };
  }

  // bestOf counts games on the field. An awarded win counts toward clinching.
  function recordSeriesGame(series, winner) {
    if (winner !== 0 && winner !== 1) throw new RangeError('A postseason game must have a winner');
    if (series.finished) return series;
    const wins = [...series.wins];
    wins[winner]++;
    const played = series.played + 1;
    const clinched = wins.findIndex(value => value >= series.winsNeeded);
    const seriesWinner = clinched >= 0 ? clinched : null;
    return {
      ...series, wins, played, winner: seriesWinner,
      finished: seriesWinner !== null || played >= series.bestOf
    };
  }

  // Results are ordered chronologically and use team ids. A tie leaves streaks intact.
  function standings(teamIds, results, seed = 1) {
    const totals = new Map(teamIds.map(id => [id, { scored: 0, allowed: 0 }]));
    const draw = id => {
      let value = [...id].reduce((hash, char) => Math.imul(hash ^ char.charCodeAt(0), 16777619), seed);
      value = Math.imul(value ^ value >>> 16, 0x21f0aaad);
      return (value ^ value >>> 15) >>> 0;
    };
    const records = new Map(teamIds.map(id => [id, { id, wins: 0, losses: 0, ties: 0, streak: 0 }]));
    for (const game of results) {
      const away = records.get(game.away);
      const home = records.get(game.home);
      if (!away || !home || away === home) throw new RangeError('Invalid standings matchup');
      totals.get(away.id).scored += game.awayRuns;
      totals.get(away.id).allowed += game.homeRuns;
      totals.get(home.id).scored += game.homeRuns;
      totals.get(home.id).allowed += game.awayRuns;
      if (game.awayRuns === game.homeRuns) {
        away.ties++;
        home.ties++;
        continue;
      }
      const [winner, loser] = game.awayRuns > game.homeRuns ? [away, home] : [home, away];
      winner.wins++;
      loser.losses++;
      winner.streak = Math.max(0, winner.streak) + 1;
      loser.streak = Math.min(0, loser.streak) - 1;
    }
    const groups = new Map();
    for (const row of records.values()) {
      const percentage = row.wins / (row.wins + row.losses || 1);
      if (!groups.has(percentage)) groups.set(percentage, []);
      groups.get(percentage).push(row.id);
    }
    const rows = [...groups.entries()].sort(([a], [b]) => b - a).flatMap(([percentage, ids]) => {
      const headToHead = new Map(ids.map(id => [id, { wins: 0, games: 0 }]));
      for (const game of results) {
        if (!headToHead.has(game.away) || !headToHead.has(game.home) || game.awayRuns === game.homeRuns) continue;
        headToHead.get(game.away).games++;
        headToHead.get(game.home).games++;
        headToHead.get(game.awayRuns > game.homeRuns ? game.away : game.home).wins++;
      }
      const rate = id => headToHead.get(id).wins / (headToHead.get(id).games || 1);
      const diff = id => totals.get(id).scored - totals.get(id).allowed;
      return ids.sort((a, b) => rate(b) - rate(a) || diff(b) - diff(a) ||
        totals.get(b).scored - totals.get(a).scored || draw(a) - draw(b) || a.localeCompare(b))
        .map(id => ({ ...records.get(id), percentage }));
    });
    const leader = rows[0];
    return rows.map(row => ({
      ...row, gamesBack: (leader.wins - row.wins + row.losses - leader.losses) / 2
    }));
  }

  return { createGame, applyPlay, replayCleanPlay, battingSide, countedAtBat, createSeries, recordSeriesGame, standings, HITS, LABELS };
});
