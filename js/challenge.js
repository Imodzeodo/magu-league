(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./rules'), require('./league'), require('./manager'), require('./sim'));
  else root.Challenge = factory(root.Rules, root.League, root.Manager, root.Sim);
})(globalThis, function (Rules, League, Manager, Sim) {
  'use strict';

  const unlocks = [0,6,16,28,42];
  const tiers = ['입문','전술·클러치','역전 드라마','포스트시즌 혈투','한국시리즈 전설'];
  const labels = { bat:'타격', pitch:'투구', both:'공수복합', tactics:'작전', run:'타격·주루', field:'수비·투구' };

  // Each row follows the design sheet: situation, then the three star conditions.
  const rows = [
    ['첫 끝내기의 짜릿함','bat',1,'wave flame','9b',3,3,1,'11',4,120,153,{},[
      ['1득점 이상 끝내기', 'win'], ['안타로 끝내기', 'win walkHit'], ['저스트 미트 장타로 끝내기','win walkXbh walkJust']]],
    ['마지막 아웃카운트 하나','pitch',1,'gull knight','9t',2,3,2,'01',2,54,34,{},[
      ['무실점 승리','allow:0'],['5구 이내 아웃 처리','pitches:5'],['삼진으로 경기 종료','lastK']]],
    ['발로 만드는 결승점','run',1,'iron star','8b',1,1,1,'00',1,2,169,{ runners:[1] },[
      ['이번 이닝 1득점','run:1'],['도루한 주자 득점','stealScore'],['도루와 안타 포함 2득점','steal:1 hit:1 run:2']]],
    ['특수타법 개방: 매의 눈','bat',2,'wolf knight','7b',4,2,1,'02',3,19,50,{ gauge:100 },[
      ['동점 이상','run:2'],['특수타법 발동 후 장타','skillXbh'],['역전 3점 홈런','threeRunHr']]],
    ['마구 시험대: 분신구','pitch',2,'rocket star','6t',1,2,1,'00',6,71,11,{ gauge:100 },[
      ['무실점 방어','allow:0'],['마구 발동 후 삼진','magicK'],['두 타자 연속 삼진','kStreak:2']]],
    ['수비로 지키는 1점 차','field',2,'flame forest','8t',3,4,1,'11',3,121,118,{},[
      ['무실점 방어','allow:0'],['병살 또는 송구 아웃','fieldOut'],['무피안타·6구 이내','hitsAllowed:0 pitches:6']]],
    ['풀카운트 승부의 미학','bat',2,'thunder forest','8b',2,1,2,'32',6,105,101,{ end:'plate' },[
      ['역전 2타점 적시타','run:2 hit:1'],['2구 이내 정타 안타','pitches:2 justHit'],['저스트 미트 장타 역전','justXbh']]],
    ['완벽한 스퀴즈 작전','tactics',2,'wolf wave','9b',2,2,0,'00',5,137,51,{ cards:1, end:'game' },[
      ['9회말 끝내기 승리','win walkIn:9'],['번트 또는 히트앤런 끝내기','win walkTactic'],['무사 상태 첫 타석 끝내기','win walkNoOut plate:1']]],
    ['불을 끄는 소방수','pitch',2,'gull iron','7t',4,5,0,'00',6,53,169,{ sequence:[53,54,55] },[
      ['최대 1실점 이내','allow:1'],['무실점 방어','allow:0'],['무실점과 삼진 2개','allow:0 k:2']]],
    ['초구 직구 사냥꾼','bat',3,'knight rocket','7b',3,2,0,'00',1,70,28,{ firstPitch:'FB' },[
      ['이번 이닝 2득점','run:2'],['첫 타석 초구 안타','firstHit'],['초구 역전 투런 홈런','firstTwoHr']]],
    ['좌완 원포인트의 칼날','pitch',3,'star thunder','8t',3,4,1,'00',5,2,102,{ sequence:[2,3] },[
      ['무실점 방어','allow:0'],['무피안타·무실점','hitsAllowed:0'],['완벽 제구로 두 타자 삼진','commandK:2']]],
    ['감독의 한 수: 8회 대타 역전','tactics',3,'forest flame','8b',4,3,2,'00',3,120,119,{ cards:1, end:'game', capped:9 },[
      ['8회말 역전 후 승리','win startRun:2'],['감독 카드 또는 대타 적시타로 역전','cardOrPinch'],['2점 차 이상 승리','margin:2']]],
    ['9회말 2사 만루의 기적','bat',3,'thunder gull','9b',6,3,2,'12',7,55,102,{ runners:[52,53,54], gauge:60, aiGauge:40 },[
      ['3득점 이상','run:3'],['역전 끝내기','win'],['끝내기 만루 홈런','win walkHr walkRuns:4']]],
    ['8회 대역전 빅이닝','bat',3,'knight rocket','8b',5,1,1,'00',1,70,33,{ sequence:[70,71,72,73] },[
      ['8회말 4득점 이상','run:4'],['5득점 이상 역전','run:5'],['연속 안타 4개 포함 역전','run:5 hitStreak:4']]],
    ['에이스의 완봉 도장','pitch',3,'wave iron','9t',0,2,0,'00',0,137,164,{ pitchCount:104, fatigue:.65, sequence:[137,138,139] },[
      ['무실점 완봉승','allow:0 win'],['피안타 1개 이하','hitsAllowed:1'],['삼자범퇴','reach:0']]],
    ['연장 11회 혈투의 종지부','both',3,'star wolf','11t',4,4,0,'00',1,2,51,{ end:'game',capped:11 },[
      ['11회말 끝내기','win walkIn:11'],['11회초 무실점 후 끝내기','allow:0'],['삼진 2개와 11회말 끝내기 장타','k:2 walkXbh']]],
    ['3타자 연속 KKK 쇼','pitch',3,'flame wolf','8t',3,3,0,'00',0,120,45,{ sequence:[120,121,122] },[
      ['8회초 무실점','allow:0'],['삼진 2개 포함 삼자범퇴','k:2 reach:0'],['전원 삼진','kStreak:3']]],
    ['홈런 두 방으로 뒤집어라','bat',3,'iron flame','7b',4,1,0,'00',0,121,165,{ end:'game', sequence:[121,122] },[
      ['경기 종료 시 역전 승리','win'],['팀 홈런 2개 이상','hr:2'],['백투백 홈런','hrStreak:2']]],
    ['와일드카드 업셋: 5위의 반란','both',4,'wave forest','8t',3,4,0,'00',0,137,116,{ series:'와일드카드 2차전', side:0, end:'game' },[
      ['역전 승리','win'],['8·9회 무실점으로 역전','allow:0'],['2점 차 이상 역전 승리','margin:2']]],
    ['준PO 5차전: 절체절명 무사 1·2루','pitch',4,'rocket thunder','9t',4,5,0,'00',3,70,96,{ series:'준플레이오프 5차전',sequence:[70,71,72] },[
      ['리드 지켜 승리','win'],['무실점 세이브','allow:0'],['무피안타·삼진 2개 이상','hitsAllowed:0 k:2']]],
    ['마구 vs 특수타법: 정면 충돌','bat',4,'star knight','8b',3,2,2,'00',2,19,11,{ series:'플레이오프 3차전', gauge:100, aiGauge:100, end:'game',capped:9 },[
      ['8회말 동점 이상 후 9회 승리','win startRun:1'],['서태현 첫 타석 안타','anchorHit'],['마구 공략 역전 투런','magicTwoHr']]],
    ['PO 5차전: 감독의 총력전','tactics',4,'gull forest','7t',5,3,1,'00',1,54,116,{ series:'플레이오프 5차전',runners:[52], cards:2, end:'game' },[
      ['역전 승리 및 한국시리즈 진출','win'],['감독 카드 2장 적중','cardsLanded:2'],['추가 실점 없이 역전','allow:0']]],
    ['사직의 밤: 기동력 대폭발','run',4,'wolf wave','9b',4,2,0,'00',0,137,51,{ series:'플레이오프 4차전',sequence:[137,138,139,140] },[
      ['9회말 3득점 끝내기','win'],['도루 포함 끝내기','steal:1'],['홈런 없이 안타와 도루로 끝내기','noHr hit:2 steal:1']]],
    ['0-2 카운트, 벼랑 끝 구출','pitch',4,'flame iron','8t',3,3,1,'31',7,122,170,{ series:'플레이오프 2차전',sequence:[122,123] },[
      ['8회초 무실점','allow:0'],['첫 타자 볼넷 없이 아웃','anchorOut'],['병살 또는 연속 삼진','dpOrKs']]],
    ['노히트노런: 마지막 세 타자','pitch',5,'rocket wolf','9t',0,1,0,'00',0,69,45,{ pitchCount:106, fatigue:.70, gauge:80, aiGauge:50,sequence:[69,70,71] },[
      ['피안타 0개로 노히트노런','allow:0 hitsAllowed:0 win'],['삼자범퇴','reach:0'],['마지막 타자 삼진·12구 이내','reach:0 lastK pitches:12']]],
    ['한국시리즈 6차전: 9회말 2사 동점포','bat',5,'thunder flame','9b',5,3,2,'02',1,121,102,{ series:'한국시리즈 6차전', aiGauge:100, end:'game' },[
      ['동점 후 연장 승리','win startTie extra'],['도민혁 타석 동점 홈런','tieHr'],['동점 홈런과 연장 10회 끝내기','tieHr walkIn:10']]],
    ['무사 만루 무실점의 기적','pitch',5,'gull knight','8t',2,2,0,'00',7,53,34,{ series:'한국시리즈 5차전',sequence:[53,54,55] },[
      ['무사 만루 무실점','allow:0'],['15구 이내 위기 탈출','pitches:15'],['삼진 2개 이상','k:2']]],
    ['5점 차 대역전: 기적의 9회말','bat',5,'iron star','9b',7,2,0,'00',0,1,170,{ series:'한국시리즈 4차전' },[
      ['9회말 6득점 끝내기','win'],['1아웃 이하에서 동점 도달','lowOutTie'],['홈런 2개 이상 포함 끝내기','hr:2']]],
    ['한국시리즈 7차전: 연장 12회 혈투','both',5,'knight flame','12t',5,5,1,'00',2,19,136,{ series:'한국시리즈 7차전', end:'game' },[
      ['한국시리즈 우승','win'],['12회초 무실점과 12회말 끝내기','startAllow:0 walkIn:12'],['12회초 삼진 2개와 저스트 미트 끝내기','startK:2 walkIn:12 walkJust']]],
    ['코리아 마구 리그 최후의 1구','both',5,'wave gull','9t',4,3,2,'11',7,139,68,{ series:'한국시리즈 7차전',runners:[137,138,140], bottom:[53,54,55],gauge:100,aiGauge:100,end:'game',capped:9 },[
      ['9회말 역전 우승','win'],['9회초 무실점 후 끝내기','startAllow:0'],['삼진 탈출 후 2점 이상 끝내기 홈런','startLastK walkHr walkRuns:2']]]
  ];

  const id = number => 'p' + String(number).padStart(3,'0');
  const scenarios = rows.map(([title,mode,difficulty,clubs,when,awayScore,homeScore,outs,count,mask,batter,pitcher,config,goals],index) => {
    const tier = Math.floor(index/6);
    const [away,home] = clubs.split(' ');
    return {
      id:'ch_' + String(index + 1).padStart(2,'0'), tier, unlockStars:unlocks[tier], title, mode, difficulty,
      setup:{ away,home, inning:parseInt(when,10), half:when.endsWith('t') ? 'top' : 'bottom',
        scores:[awayScore,homeScore],outs,balls:Number(count[0]),strikes:Number(count[1]),mask,
        batterId:id(batter), pitcherId:id(pitcher),userSide:config.side ?? 1, ...config },
      endCondition:config.end || 'half', goals:goals.map(([label,rule]) => ({ label,rule }))
    };
  });

  function createMatch(scenario, data, seed = 1) {
    const s = scenario.setup;
    const batting = s.half === 'top' ? 0 : 1;
    const rosters = [s.away,s.home].map((teamId,side) => {
      const team = data.teams.find(t => t.id === teamId);
      const members = data.players.filter(p => p.team === teamId);
      const order = Manager.autoRoster(members);
      const lookup = new Map(members.map(p => [p.id, p]));
      const hitters = members.filter(p => p.role === 'batter');
      const anchor = hitters.findIndex(p => p.id === s.batterId);
      const rotated = anchor < 0 ? hitters : [...hitters.slice(anchor),...hitters.slice(0,anchor)];
      const forced = side === batting ? [s.batterId,...(s.sequence || []).map(id)] : (s.bottom || []).map(id);
      const runners = side === batting ? (s.runners || []).map(id) : [];
      const defaults = (side === batting ? rotated.map(p => p.id) : order.lineup.map(p => p.id))
        .filter(key => !runners.includes(key));
      const starters = new Set([...new Set([...forced,...defaults])].slice(0,9-runners.length).concat(runners));
      const lineup = [...starters].slice(0,9).map(key => lookup.get(key));
      const pitcher = lookup.get(side !== batting ? s.pitcherId : order.rotation[0]);
      const pen = [...order.bullpen, ...order.rotation].map(key => lookup.get(key)).filter(p => p.id !== pitcher.id);
      return { ...team,lineup,pitcher,pen,bench:hitters.filter(p => !lineup.some(b => b.id === p.id)) };
    });
    const match = League.createMatch({ id:scenario.id,away:s.away,home:s.home,
      ...(s.series && { series:{ id:'challenge',name:s.series,game:1 } }) },Object.fromEntries(rosters.map(t => [t.id,t])),seed,9);
    const bases = Array(3).fill(null);
    const lineup = rosters[batting].lineup;
    const required = s.runners?.map(id) || [];
    const candidates = [...required,...[...lineup].reverse().map(p => p.id).filter(key => key !== s.batterId && !required.includes(key))];
    for (let base=0; base<3; base++) if (s.mask & 1 << base) bases[base] = candidates.shift();
    Object.assign(match.state,{ inning:s.inning,half:s.half,scores:[...s.scores],outs:s.outs,balls:s.balls,strikes:s.strikes,bases,
      lines:s.scores.map((score,side) => {
        const line = Array(s.inning).fill(0);
        line[s.inning-2] = score;
        if (side === 1 && s.half === 'top') line[s.inning-1] = null;
        return line;
      })
    });
    if (s.pitchCount) match.pitches[s.pitcherId] = s.pitchCount;
    match.gauges = { bat:s.gauge ?? 65,pitch:s.gauge ?? 65 };
    return match;
  }

  function fatigueRecovery(scenario, pitcher, pitches) {
    const s = scenario.setup;
    if (!s.fatigue || pitcher.id !== s.pitcherId) return 0;
    const initial = Sim.fatigueLevel(s.pitchCount,pitcher.stats.stamina);
    const current = Sim.fatigueLevel(pitches,pitcher.stats.stamina);
    return (current - Math.min(1,s.fatigue + current - initial)) * 100;
  }

  function completed(scenario, game, last) {
    if (game.finished) return true;
    if (scenario.setup.capped && game.inning > scenario.setup.capped) return true;
    if (scenario.endCondition === 'game') return false;
    if (scenario.endCondition === 'plate') return Boolean(last?.plateEnded || last?.halfEnded);
    return game.inning !== scenario.setup.inning || game.half !== scenario.setup.half;
  }

  function streak(plays, predicate) {
    let longest = 0, consecutive = 0;
    for (const play of plays.filter(p => p.plateEnded)) {
      consecutive = predicate(play) ? consecutive + 1 : 0;
      longest = Math.max(longest,consecutive);
    }
    return longest;
  }

  function evaluate(scenario,game,events) {
    if (!completed(scenario,game,events.at(-1))) return { cleared:false,stars:0,checks:[false,false,false],bestScore:0 };
    const s = scenario.setup;
    const own = s.userSide;
    const attack = events.filter(p => p.side === own);
    const defense = events.filter(p => p.side !== own);
    const start = (p => p.inning === s.inning && p.half === s.half);
    const startOffense = attack.filter(p => p.inning === s.inning);
    const startDefense = defense.filter(start);
    const plates = events.filter(p => p.plateEnded);
    const last = plates.at(-1);
    const walk = game.finished && game.winner === own && last?.side === own && last.runs > 0 && last.half === 'bottom' ? last : null;
    const xbh = p => ['double','triple','homeRun'].includes(p?.hitKind);
    const sumRuns = plays => plays.reduce((n,p) => n + p.runs,0);
    const outs = p => p?.halfEnded || p?.outsAfter > p?.outsBefore;
    const reaches = p => p.hitKind || ['walk','intentionalWalk','error','fieldersChoice'].includes(p.kind);
    const starts = p => p.pitch && !p.ballsBefore && !p.strikesBefore;
    const stolen = new Set(attack.filter(p => p.kind === 'steal').flatMap(p => p.actions.map(a => a.runner)));
    const win = game.winner === own;
    const lead = game.scores[own] - game.scores[1-own];
    let stars = 0;
    const rules = {
      win: () => win, extra: () => game.inning > 9,
      margin: n => lead >= n, run: n => sumRuns(attack) >= n, startRun: n => sumRuns(startOffense) >= n,
      allow: n => sumRuns(defense) <= n, startAllow: n => sumRuns(startDefense) <= n,
      startTie: () => s.scores[own] + sumRuns(startOffense) >= s.scores[1-own],
      pitches: n => events.filter(p => p.pitch).length <= n,
      plate: n => plates.length <= n,
      k: n => defense.filter(p => p.kind === 'strikeout').length >= n,
      startK: n => startDefense.filter(p => p.kind === 'strikeout').length >= n,
      lastK: () => last?.kind === 'strikeout',
      startLastK: () => startDefense.filter(p => p.plateEnded).at(-1)?.kind === 'strikeout',
      kStreak: n => streak(defense,p => p.kind === 'strikeout') >= n,
      hitsAllowed: n => defense.filter(p => p.hitKind).length <= n,
      reach: n => defense.filter(reaches).length <= n,
      fieldOut: () => defense.some(p => ['doublePlay','thrownOut'].includes(p.kind) || p.greatPlay),
      dpOrKs: () => defense.some(p => p.kind === 'doublePlay') || streak(defense,p => p.kind === 'strikeout') >= 2,
      hit: n => attack.filter(p => p.hitKind).length >= n,
      hitStreak: n => streak(attack,p => Boolean(p.hitKind)) >= n,
      justHit: () => attack.some(p => p.hitKind && p.just), justXbh: () => attack.some(p => xbh(p) && p.just),
      anchorHit: () => Boolean(attack.find(p => p.plateEnded)?.hitKind),
      anchorOut: () => outs(defense.find(p => p.plateEnded)),
      firstHit: () => starts(attack[0] || {}) && Boolean(attack[0].hitKind),
      firstTwoHr: () => starts(attack[0] || {}) && attack[0].kind === 'homeRun' && attack[0].runs >= 2,
      tieHr: () => attack[0] && attack.find(p => p.plateEnded)?.batter === s.batterId &&
        attack.some(p => p.batter === s.batterId && p.inning === s.inning && p.kind === 'homeRun' && p.score[0] === p.score[1]),
      hr: n => attack.filter(p => p.kind === 'homeRun').length >= n,
      noHr: () => attack.every(p => p.kind !== 'homeRun'),
      hrStreak: n => streak(attack,p => p.kind === 'homeRun') >= n,
      threeRunHr: () => attack.some(p => p.kind === 'homeRun' && p.runs >= 3 && p.score[own] > p.score[1-own]),
      magicTwoHr: () => attack.some(p => p.opponentFx && p.kind === 'homeRun' && p.runs >= 2 && p.score[own] > p.score[1-own]),
      skillXbh: () => attack.some(p => p.skill && xbh(p)),
      magicK: () => defense.some((p,i) => p.kind === 'strikeout' && (p.skill || defense.slice(0,i).reverse().find(prior => prior.plateEnded || prior.skill)?.skill)),
      commandK: n => defense.filter(p => p.kind === 'strikeout' && p.command === 1).length >= n,
      steal: n => attack.filter(p => p.kind === 'steal').length >= n,
      stealScore: () => attack.some(p => p.actions.some(a => a.to === 4 && stolen.has(a.runner))),
      walkIn: n => walk?.inning === n,
      walkHit: () => Boolean(walk?.hitKind), walkXbh: () => xbh(walk), walkJust: () => Boolean(walk?.just),
      walkHr: () => walk?.kind === 'homeRun', walkRuns: n => walk?.runs >= n,
      walkTactic: () => ['bunt','hitAndRun'].includes(walk?.tactic),
      walkNoOut: () => walk?.outsBefore === 0,
      lowOutTie: () => attack.some(p => p.outsBefore <= 1 && p.score[own] >= p.score[1-own]),
      cardOrPinch: () => startOffense.some(p => p.runs && (p.card || p.pinch)),
      cardsLanded: n => new Set(events.filter(p => p.card && (p.side === own ? p.hitKind || p.runs : outs(p) && p.runs === 0)).map(p => p.card)).size >= n
    };
    const checks = scenario.goals.map(({ rule }) => rule.split(' ').every(token => {
      const [key,threshold] = token.split(':');
      return Boolean(rules[key](Number(threshold)));
    }));
    if (checks[0]) stars = checks[2] ? 3 : checks[1] ? 2 : 1;
    return { cleared:stars > 0, stars, checks, bestScore:stars > 0 ? stars * 1000 + sumRuns(attack) * 10 + defense.filter(p => p.kind === 'strikeout').length : 0 };
  }

  function variantRng(seed) {
    let a = ((seed | 0) ^ 0x5f3759df) >>> 0 || 1;
    return () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function variant(baseScenario, seed = 1, data = null) {
    const base = baseScenario || scenarios[0];
    const rng = variantRng(seed);
    const pick = list => list[Math.floor(rng() * list.length) % list.length];
    const s = { ...base.setup };
    const isAttackMode = ['bat', 'run', 'tactics'].includes(base.mode);
    const inningsPool = base.endCondition === 'game' ? [7, 8, 9] : [6, 7, 8, 9];
    const newInning = pick(inningsPool);
    const baseScore = 1 + Math.floor(rng() * 5);
    let awayScore = baseScore;
    let homeScore = baseScore;
    if (isAttackMode) {
      const deficit = Math.floor(rng() * 3);
      if (s.userSide === 1) awayScore = baseScore + deficit;
      else homeScore = baseScore + deficit;
    } else {
      const lead = Math.floor(rng() * 2);
      if (s.userSide === 1) homeScore = baseScore + lead;
      else awayScore = baseScore + lead;
    }
    const newOuts = Math.floor(rng() * 3);
    const needsRunners = base.mode === 'run' || (s.mask > 0 && rng() < 0.75);
    const newMask = needsRunners ? (1 + Math.floor(rng() * 7)) : Math.floor(rng() * 8);

    const players = (data && Array.isArray(data.players) && data.players) ||
      (typeof globalThis !== 'undefined' && globalThis.DATA && globalThis.DATA.players) || [];
    const battingSide = s.half === 'top' ? 0 : 1;
    const pitchTeam = battingSide === 0 ? s.home : s.away;
    const clubPitchers = players.filter(p => p.team === pitchTeam && p.role === 'pitcher');
    const chosenPitcher = clubPitchers.length ? pick(clubPitchers) : null;
    const newPitcherId = chosenPitcher ? chosenPitcher.id : s.pitcherId;

    const mutatedSetup = {
      ...s,
      inning: newInning,
      scores: [awayScore, homeScore],
      outs: newOuts,
      mask: newMask,
      pitcherId: newPitcherId,
      balls: Math.floor(rng() * 3),
      strikes: Math.floor(rng() * 3)
    };
    const baseLabels = [];
    if (newMask & 1) baseLabels.push('1');
    if (newMask & 2) baseLabels.push('2');
    if (newMask & 4) baseLabels.push('3');
    const runnersText = baseLabels.length === 3 ? '만루' : (baseLabels.length ? baseLabels.join('·') + '루' : '주자 없음');
    const halfText = mutatedSetup.half === 'top' ? '초' : '말';
    const outsText = newOuts === 0 ? '무사' : `${newOuts}사`;

    return {
      id: `daily_${base.id}_${seed >>> 0}`,
      baseId: base.id,
      variant: true,
      dailyKind: 'situation',
      tier: base.tier,
      title: `오늘의 상황극 · ${base.title}`,
      baseTitle: base.title,
      mode: base.mode,
      difficulty: base.difficulty,
      setup: mutatedSetup,
      endCondition: base.endCondition,
      goals: base.goals.map(g => ({ ...g })),
      summary: `${newInning}회${halfText} ${outsText} ${runnersText} · ${awayScore}:${homeScore}` +
        (chosenPitcher ? ` · 상대 투수 ${chosenPitcher.name}` : '')
    };
  }

  function total(records) {
    return scenarios.reduce((sum,{ id }) => sum + Math.max(0,Math.min(3,Number.isInteger(records[id]?.stars) ? records[id].stars : 0)),0);
  }

  return { scenarios, tiers, labels, variant, createMatch, fatigueRecovery, completed, evaluate, total };
});
