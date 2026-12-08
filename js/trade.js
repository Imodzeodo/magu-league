(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./dynasty'), require('./draft'), require('./sim'));
  else root.Trade = factory(root.Dynasty, root.Draft, root.Sim);
})(globalThis, function (D, Draft, Sim) {
  'use strict';

  const weights = { contender: [1.25, .62], neutral: [1, 1], rebuilder: [.87, 1.35] };
  const label = { contender: '우승 도전', neutral: '중립', rebuilder: '리빌딩' };
  const scarce = { C: 1.15, SS: 1.12, CF: 1.08, SP: 1.18, CL: 1.08 };
  const pos = p => p.pitcherRole || p.pos;
  const limit = p => pos(p) === 'SP' ? 5 : pos(p) === 'RP' ? 4 : 2;
  const depth = (players, position) => players.filter(p => pos(p) === position && D.rating(p) >= 63).length;
  const need = (players, p) => depth(players, pos(p)) < (pos(p) === 'SP' ? 4 : pos(p) === 'RP' ? 2 : 1);
  const logjam = (players, p) => depth(players, pos(p)) >= limit(p);
  const pickYear = state => state.season + (['off_draft', 'off_camp'].includes(state.phase) ? 2 : 1);
  const pickId = (orig, round) => 'pick:' + orig + ':' + round;
  const effectiveRound = state => state.phase === 'regular' ? state.round : state.games + (state.dynasty.offseason?.faRound || 0);
  const available = state => !state.live && (state.phase === 'regular' && state.round < state.dynasty.tradeDeadlineRound ||
    ['off_fa', 'off_draft', 'off_camp'].includes(state.phase));
  const marketOpen = (state, team) => available(state) &&
    (state.dynasty.clubs[state.team]?.tradeRejections?.[team]?.until || 0) <= effectiveRound(state);

  function stance(state, rows, team) {
    const rank = rows.findIndex(row => row.id === team);
    const age = D.roster(state, team, 'active').reduce((sum, p, _, list) => sum + p.age / list.length, 0);
    const behind = rank === 4 ? (rows[3].wins - rows[4].wins + rows[4].losses - rows[3].losses) / 2 : Infinity;
    if (rank >= 0 && rank <= 3 || behind <= 2) return 'contender';
    if ((rank >= 7 && state.round >= state.games * .4) || age >= 30) return 'rebuilder';
    return 'neutral';
  }

  function tradeValue(p, team, type, players, star) {
    const ovr = D.rating(p);
    const current = Math.max(0, ovr - 42) ** 1.65 * 1.15;
    const scouting = Draft.scout(p, team).potential;
    const estimated = p.team === team ? p.potential : (scouting[0] + scouting[1]) / 2;
    const ageFactor = p.age <= 23 ? 1.35 : p.age <= 26 ? 1.05 : p.age <= 29 ? .65 : .25;
    const future = Math.max(0, estimated - 48) ** 1.55 * .70 * ageFactor;
    const adjustment = Sim.clamp((D.fairSalary(ovr) - p.contract.salary) * p.contract.years * .22, -160, 140);
    const [currentWeight, futureWeight] = weights[type];
    const demand = p.team === team ? 1 : need(players, p) ? 1.18 : logjam(players, p) ? .78 : 1;
    const ageWeight = type === 'rebuilder' && p.age >= 30 && p.contract.salary > 260 ? .65 :
      type === 'contender' && p.age <= 31 && p.age >= 25 ? 1.06 : 1;
    return Math.max(1, ((current * currentWeight + future * futureWeight) * (scarce[pos(p)] || 1) * demand + adjustment) *
      ageWeight * (star ? 1.25 : 1) * (p.rosterTier === 'il' || p.injured >= 5 ? .55 : 1));
  }

  function assets(state, team) {
    const overrides = (state.dynasty.draftPicks ||= {})[pickYear(state)] || [];
    const picks = Object.keys(state.dynasty.clubs).flatMap(orig => [1,2,3].map(round => ({
      id: pickId(orig, round), orig, round, owner: overrides.find(p => p.orig === orig && p.round === round)?.owner || orig
    }))).filter(p => p.owner === team);
    return [...D.roster(state, team).filter(p => !(p.acquiredSeason >= state.season)).map(player => ({ id: player.id, player })), ...picks];
  }

  function packageValue(values) {
    return [...values].sort((a,b) => b - a).reduce((sum, value, i) => sum + value * [1, .82, .65][i], 0);
  }

  function packageFor(state, rows, list, team, lineup) {
    const type = state.dynasty.clubs[team].stance;
    const star = lineup.slice().sort(D.ranked)[0];
    return packageValue(list.map(asset => {
      if (asset.player) return tradeValue(asset.player, team, type, lineup, star?.id === asset.id && D.rating(star) >= 85);
      const rank = rows.findIndex(row => row.id === asset.orig);
      const [min,max] = { 1: [260,420], 2: [150,220], 3: [80,120] }[asset.round];
      return min + (max - min) * Math.max(0, rank) / 9;
    }));
  }

  function offer(state, rows, from, to, sending, asking, verifyBoth = false) {
    const fail = (reason, text) => ({ accepted: false, reason, text });
    if (!available(state)) return fail('closed','트레이드 기간이 종료됐거나 경기가 진행 중입니다.');
    if (from === to || !state.dynasty.clubs[from] || !state.dynasty.clubs[to]) return fail('club','교환할 구단을 확인하세요.');
    if (!Array.isArray(sending) || !Array.isArray(asking) || [sending,asking].some(ids =>
      ids.length < 1 || ids.length > 3 || new Set(ids).size !== ids.length)) {
      return fail('size','각 구단에서 선수 또는 지명권을 1~3개 선택하세요.');
    }
    const pick = (team, ids) => {
      const available = assets(state, team);
      return ids.map(id => available.find(asset => asset.id === id));
    };
    const outgoing = pick(from, sending), incoming = pick(to, asking);
    if ([...outgoing,...incoming].some(asset => !asset)) return fail('unavailable','이 제안에 포함할 수 없는 선수나 지명권이 있습니다.');
    const mine = D.roster(state, from), theirs = D.roster(state, to);
    const star = theirs.slice().sort(D.ranked)[0];
    const kind = state.dynasty.clubs[to].stance;
    if (kind === 'contender' && star && D.rating(star) >= 85 && asking.includes(star.id)) {
      return fail('franchise', star.name + ' 선수는 우리 구단의 얼굴입니다. 팬들이 절대 용납하지 않을 겁니다.');
    }
    for (const [team, list, leave, join] of [[to,theirs,asking,outgoing],[from,mine,sending,incoming]]) {
      const added = join.map(asset => asset.player).filter(Boolean);
      const projected = list.filter(p => !leave.includes(p.id)).concat(added);
      const healthy = projected.filter(p => !p.injured);
      const { bats, arms } = D.counts(healthy);
      if (bats < 9 || arms < 5 || projected.length > D.ACTIVE + D.MINORS || !D.fitsForeign(projected, [])) {
        return fail('roster','교환 뒤 1군 최소 인원과 구단 정원, 외국인 보유 한도를 맞춰 주세요.');
      }
      const cap = state.dynasty.salaryCap;
      if (projected.reduce((total, p) => total + p.contract.salary, 0) > cap) {
        return fail('cap', team === to ? '이 트레이드를 받으면 저희 구단 연봉 총액이 상한(' + D.money(cap) + ')을 초과합니다.' :
          '이 트레이드를 받으면 귀 구단의 연봉 총액이 상한(' + D.money(cap) + ')을 초과합니다.');
      }
    }
    const offered = packageFor(state,rows,outgoing,to,theirs);
    const wanted = packageFor(state,rows,incoming,to,theirs);
    const outgoingPlayers = outgoing.map(a => a.player).filter(Boolean);
    const essential = outgoingPlayers.some(p => need(theirs,p) && D.rating(p) >= 68);
    const mySides = !verifyBoth || packageFor(state,rows,incoming,from,mine) >= packageFor(state,rows,outgoing,from,mine) * .91;
    const weakPackage = outgoingPlayers.length >= 2 && outgoingPlayers.every(p => D.rating(p) < 65) &&
      incoming.some(a => a.player && D.rating(a.player) >= 83);
    if (offered >= wanted * (essential ? 1 : 1.04) && mySides && !weakPackage) {
      return { accepted: true, text: '트레이드에 합의했습니다.', incoming, outgoing };
    }
    const costly = outgoingPlayers.find(p => (p.contract.salary - D.fairSalary(D.rating(p))) * p.contract.years > 340);
    if (costly) return fail('contract', costly.name + ' 선수의 잔여 연봉(' + D.money(costly.contract.salary) + ' × ' +
      costly.contract.years + '년)이 현재 기량 대비 너무 무겁습니다.');
    if (outgoingPlayers.length >= 2 && outgoingPlayers.every(p => D.rating(p) < 65) &&
        incoming.some(a => a.player && D.rating(a.player) >= 75)) {
      return fail('package','후보 선수 여럿보다 확실한 핵심 선수 한 명을 포함한 제안을 원합니다.');
    }
    const veteran = outgoingPlayers.find(p => p.age >= 30);
    if (kind === 'rebuilder' && veteran && !outgoingPlayers.some(p => p.age <= 24)) {
      return fail('rebuild','저희는 지금 세대교체 중입니다. ' + veteran.age + '세 베테랑보다 24세 이하 유망주가 필요합니다.');
    }
    if (kind === 'contender' && outgoingPlayers.length && outgoingPlayers.every(p => D.rating(p) < 72)) {
      return fail('compete','가을야구를 노리는 상황이라 당장 주전으로 뛸 선수가 필요합니다.');
    }
    const excess = outgoingPlayers.find(p => logjam(theirs,p));
    const needed = ['C','SS','CF','SP','RP'].find(position => need(theirs, { pos: position }));
    if (excess && needed) return fail('position', D.positionName(pos(excess)) + '는 이미 주전층이 두텁습니다. ' + D.positionName(needed) + ' 자원을 포함해 주세요.');
    const diff = Math.max(1, Math.round((wanted - offered) / wanted * 100));
    return fail('value', '제안하신 패키지 가치가 저희 평가보다 약 ' + diff + '% 부족합니다. 유망주나 지명권을 더해 주세요.');
  }

  function execute(state, rows, from, to, sending, asking, verifyBoth = false) {
    D.normalize(state);
    const club = state.dynasty.clubs[from];
    const attempts = club ? (club.tradeRejections ||= {}) : null;
    const past = attempts?.[to];
    const round = effectiveRound(state);
    if (past?.until > round) return { accepted: false, reason: 'cooldown', text: '이 구단과 협상을 재개하기까지 ' + (past.until - round) + '경기 남았습니다.' };
    const deal = offer(state,rows,from,to,sending,asking,verifyBoth);
    if (!deal.accepted) {
      if (attempts && ['value','rebuild','compete','position','cap','contract','franchise','package'].includes(deal.reason)) {
        const count = (past?.count || 0) + 1;
        attempts[to] = count >= 2 ? { count: 0, until: round + 3 } : { count, until: 0 };
      }
      return deal;
    }
    if (attempts) delete attempts[to];
    const year = pickYear(state);
    const picks = (state.dynasty.draftPicks ||= {})[year] ||= [];
    for (const [list, oldTeam, newTeam] of [[deal.outgoing,from,to],[deal.incoming,to,from]]) {
      const star = D.roster(state,oldTeam).slice().sort(D.ranked)[0];
      if (star && D.rating(star) >= 80 && list.some(a => a.id === star.id)) D.fan(state,oldTeam,-12);
      for (const { player, orig, round } of list) {
        if (player) {
          player.team = newTeam;
          player.clubSeasons = player.clubHonors = 0;
          player.acquiredSeason = ['off_draft','off_fa','off_camp'].includes(state.phase) ? state.season + 1 : state.season;
          player.demoteCooldown = 0;
          if (D.rating(player) >= 80) D.fan(state,newTeam,6);
        } else {
          const index = picks.findIndex(p => p.orig === orig && p.round === round);
          const pick = { orig, round, owner: newTeam };
          if (index < 0) picks.push(pick);
          else picks[index] = pick;
        }
      }
    }
    return deal;
  }

  return { label, stance, tradeValue, packageValue, assets, marketOpen, offer, execute };
});
