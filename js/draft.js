(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./dynasty'), require('./sim'));
  else root.Draft = factory(root.Dynasty, root.Sim);
})(globalThis, function (D, Sim) {
  'use strict';

  const { clamp } = Sim;
  const { range } = D;
  const LAST = [...'김이박최정강조윤장임한오서신권황안송전홍유고문양손배백허남심노하곽성차주우구민진지엄채원천'];
  const FIRST = [...'민서도하지현우태시유건준재성동승영호규진찬율혁빈훈수연아윤원석경철기상은'];
  const EN_FIRST = 'Alec Arden Ashton Beau Blaine Blake Brock Callum Camden Cecil Clyde Dean Drew Ellis Evan Felix Finn Fraser Grant Heath Ian Jasper Kieran Lane Miles Nolan Reed Rhys Seth Wade'.split(' ').map((latin, index) => [latin, ('앨릭 아든 애슈턴 보 블레인 블레이크 브록 캘럼 캠던 세실 클라이드 딘 드루 엘리스 에번 펠릭스 핀 프레이저 그랜트 히스 이언 재스퍼 키런 레인 마일스 놀런 리드 리스 세스 웨이드').split(' ')[index]]);
  const EN_LAST = 'Arkwright Ashmore Barlow Beckett Bellamy Bristow Carver Colter Copeland Denham Easton Fairburn Farraday Fenwick Frostwick Granger Harwell Hathaway Ingram Kingsley Langford Lockwood Marlowe Merrick Northcott Oakley Parrish Prescott Ridley Selwyn Stroud Talbot Vance Wakefield Winthrop'.split(' ').map((latin, index) => [latin, ('아크라이트 애슈모어 발로 베킷 벨러미 브리스토 카버 콜터 코플런드 덴햄 이스턴 페어번 패러데이 펜윅 프로스트윅 그레인저 하웰 해서웨이 잉그램 킹즐리 랭퍼드 록우드 말로 메릭 노스콧 오클리 패리시 프레스콧 리들리 셀윈 스트라우드 탤벗 밴스 웨이크필드 윈스럽').split(' ')[index]]);
  const ES_FIRST = 'Abel Adrián Aldo Alonso Amaro Andrés Ángel Bruno Camilo César Damián Darío Edmundo Elías Emiliano Fabio Federico Felipe Gaspar Hugo Ignacio Iván Jacobo Julián Leandro Mauro Nicolás Rafael Santos Teo'.split(' ').map((latin, index) => [latin, ('아벨 아드리안 알도 알론소 아마로 안드레스 앙헬 브루노 카밀로 세사르 다미안 다리오 에드문도 엘리아스 에밀리아노 파비오 페데리코 펠리페 가스파르 우고 이그나시오 이반 하코보 훌리안 레안드로 마우로 니콜라스 라파엘 산토스 테오').split(' ')[index]]);
  const ES_LAST = 'Alarcón Aldana Amador Aranda Barajas Belmonte Briceño Calderón Carrasco Cedillo Cifuentes Collado Cortés Delmar Escalante Falero Ferrás Galván Godoy Granada Haro Ibarrola Jurado Linares Loyola Maldonado Mengual Montalbán Nájera Olmedo Padrón Real Salcedo Tamayo Valdano'.split(' ').map((latin, index) => [latin, ('알라르콘 알다나 아마도르 아란다 바라하스 벨몬테 브리세뇨 칼데론 카라스코 세디요 시푸엔테스 코야도 코르테스 델마르 에스칼란테 팔레로 페라스 갈반 고도이 그라나다 아로 이바롤라 후라도 리나레스 로욜라 말도나도 멩괄 몬탈반 나헤라 올메도 파드론 레알 살세도 타마요 발다노').split(' ')[index]]);
  const normalized = name => name.normalize('NFD').replace(/\p{M}|\s|[.'-]/gu, '').toLowerCase();
  const blocked = new Set((
    '이승엽 이대호 추신수 류현진 김광현 오승환 이정후 김하성 김혜성 고우석 정우영 문동주 김도영 강백호 양의지 최정 양현종 김현수 박병호 손아섭 나성범 박건우 허경민 정수빈 박해민 홍창기 강민호 구자욱 원태인 박세웅 전준우 손호영 황재균 장성우 고영표 소형준 엄상백 곽빈 배영수 송진우 정민철 박찬호 서재응 김병현 김선우 최희섭 김태균 정근우 이용규 이종범 선동열 장종훈 이만수 장효조 최동원 유희관 김원형 박경완 진갑용 정성훈 이병규 봉중근 양준혁 박재홍 정민태 조계현 이강철 김상수 고종욱 송성문 최형우 윤석민 임창용 이종욱 민병헌 박민우 안치홍 이택근 김재환 김재호 김재윤' +
    '|Babe Ruth|Hank Aaron|Willie Mays|Ted Williams|Barry Bonds|Mike Trout|Aaron Judge|Shohei Ohtani|Mookie Betts|Freddie Freeman|Juan Soto|Jose Ramirez|Bryce Harper|Corey Seager|Bo Bichette|Jose Altuve|Max Scherzer|Justin Verlander|Clayton Kershaw|Nick Castellanos|Tim Wakefield|Nelson Cruz|Adrian Beltre|Felix Hernandez|Julio Rodriguez|Francisco Lindor|Carlos Correa|Pedro Martinez|Albert Pujols|David Ortiz'
  ).split('|').flatMap((list, index) => index ? [list] : list.split(' ')).map(normalized));
  const positions = [
    ...Array(4).fill('C'), ...['1B','2B','3B','SS'].flatMap(pos => Array(4).fill(pos)),
    ...Array(5).fill('LF'), ...Array(5).fill('CF'), ...Array(4).fill('RF'),
    ...Array(16).fill('SP'), ...Array(8).fill('RP'), ...Array(2).fill('CL')
  ];

  function shuffle(items, rng) {
    const result = [...items];
    for (let i = result.length - 1; i > 0; i--) {
      const j = range(rng, 0, i);
      [result[j], result[i]] = [result[i], result[j]];
    }
    return result;
  }

  function name(state, rng, foreign = false) {
    const { names } = state.dynasty;
    const pick = array => array[range(rng, 0, array.length - 1)];
    for (let attempt = 0; attempt < 2000; attempt++) {
      let candidate;
      let spelling;
      if (foreign) {
        const english = rng() < .6;
        const [first, given] = pick(english ? EN_FIRST : ES_FIRST);
        const [last, family] = pick(english ? EN_LAST : ES_LAST);
        spelling = first + ' ' + last;
        candidate = given + ' ' + family;
      } else {
        const first = pick(FIRST), second = pick(FIRST);
        if (first === second || ['우우','의의','오오','아아'].includes(first + second)) continue;
        const surname = rng() < .58 ? pick(LAST.slice(0, 7)) : pick(LAST);
        candidate = surname + first + second;
      }
      if (Object.hasOwn(names, candidate) || (spelling && Object.hasOwn(names, spelling)) ||
          blocked.has(normalized(spelling || candidate))) continue;
      names[candidate] = true;
      return candidate;
    }
    throw new Error('새 선수 이름을 생성할 수 없습니다.');
  }

  function newPlayer(state, rng, id, position, age, center, peak, origin, foreign = false) {
    const pitcher = ['SP','RP','CL'].includes(position);
    const all = pitcher ? ['velo','control','stamina','stuff'] : ['contact','power','eye','speed','field','arm'];
    const stats = Object.fromEntries(all.map(key => {
      const value = center + range(rng, -5, 5) + (key === 'stamina' && pitcher ? (position === 'SP' ? 5 : -9) : 0);
      return [key, key === 'velo' ? clamp(Math.round(105 + value * .65), 105, 170) : clamp(value, 1, 99)];
    }));
    return D.player({ id, name: name(state, rng, foreign), team: null, age, role: pitcher ? 'pitcher' : 'batter',
      pos: pitcher ? 'P' : position, ...(pitcher && { pitcherRole: position }), origin, foreign, stats, rookie: age <= 23,
      potential: clamp(peak, 48, 96), skills: [], bats: rng() < .25 ? 'L' : 'R', throws: rng() < .22 ? 'L' : 'R'
    }, state, { salary: 50 });
  }

  function generate(state) {
    const rng = D.random(state, 'draft');
    const origins = shuffle([...Array(36).fill('school'), ...Array(21).fill('college'), ...Array(3).fill('independent')], rng);
    let elite = 0;
    const shift = state.dynasty.balance || 0;
    const centerShift = Math.round(shift * .35);
    return positions.map((pos, i) => {
      const origin = origins[i];
      const [age, center, potential] = origin === 'school' ?
        [19, range(rng, 46, 56), elite++ < 2 ? range(rng, 90, 94) : range(rng, 65, 89)] :
        origin === 'college' ? [22, range(rng, 56, 66), range(rng, 68, 86)] :
          [range(rng, 23, 25), range(rng, 60, 68), range(rng, 70, 82)];
      const prospect = newPlayer(state, rng, 'draft-' + (state.season + 1) + '-' + i, pos, age,
        clamp(center + centerShift, 42, 74), potential + shift, origin);
      prospect.amateurLine = prospect.role === 'pitcher' ?
        '평균자책 ' + (4.8 - center * .043 + rng()).toFixed(2) + ' · ' + prospect.stats.velo + 'km/h' :
        '타율 .' + (210 + center * 2 + range(rng, 0, 32)) + ' · ' + range(rng, 3, 12) + '홈런';
      return prospect;
    });
  }

  function reserves(state, team, shortage = false) {
    const rng = D.random(state, 'reserve:' + team);
    const base = 'reserve-' + state.season + '-' + team + '-';
    return ['C','SS','2B','1B','CF','RF','SP','SP','RP','CL'].map((pos, i) => {
      const age = range(rng, 20, 25);
      const center = range(rng, shortage ? 62 : 61, shortage ? 72 : 71);
      const p = newPlayer(state, rng, base + i, pos, age, center, range(rng, 70, 84), 'farm');
      return { ...p, team, rosterTier: 'minors', contract: D.contract(95, range(rng, 2, 4), state.season, 'backup') };
    });
  }

  function marketSupply(state) {
    const rng = D.random(state, 'fa');
    const shift = Math.round((state.dynasty.balance || 0) * 1.1);
    return [...Array(7).fill(false), ...Array(8).fill(true)].map((foreign, i) => {
      const age = range(rng, 25, 32);
      const pos = ['C','1B','3B','SS','CF','RF','SP','SP','SP','RP','CL','LF','CF','1B','SS'][i];
      const base = (foreign ? [67,71,73,76,78,80,81,83] : [59,64,68,71,74,76,80])[foreign ? i - 7 : i];
      const center = clamp(base + shift, 56, 85);
      return newPlayer(state, rng, 'market-' + (state.season + 1) + '-' + i, pos, age, center, range(rng, center, Math.min(95, center + 6)), 'market', foreign);
    });
  }

  function grade(value) {
    return value >= 90 ? 'S' : value >= 80 ? 'A' : value >= 70 ? 'B' : value >= 60 ? 'C' : 'D';
  }

  function bounds(value, bias, error) {
    const offset = bias % (error + 1) - Math.floor(error / 2);
    const center = Math.round(value) + offset;
    return [clamp(center - error, 1, 99), clamp(center + error, 1, 99)];
  }

  function scout(player, team) {
    const times = player.scouted?.[team] || 0;
    const error = [14, 6, 2][Math.min(times, 2)];
    const seed = D.hash(2166136261, player.id + ':' + team);
    return { times, error, current: bounds(D.rating(player), seed, error), potential: bounds(player.potential, seed >>> 8, error),
      ...(times === 2 && { grade: grade(player.potential), growthType: player.growthType }) };
  }

  function clubPotential(player, budget) {
    const error = player.age >= 25 ? 0 : { 100:6, 250:4, 450:3 }[budget];
    const current = Math.round(D.rating(player));
    return bounds(player.potential,D.hash(2166136261,player.id + ':own'),error).map(value => Math.max(value,current));
  }

  function mediaBoard(players, seed) {
    const prediction = player => {
      const noise = D.range(Sim.seededRandom(D.hash(seed, 'press:' + player.id)), -11, 11);
      const publicResult = Number((player.amateurLine || '').match(/타율 \.(\d+)/)?.[1] || 0);
      return Math.round(D.rating(player)) + publicResult / 160 + noise + (player.origin === 'story' ? 12 : 0);
    };
    return [...players].sort((a,b) => prediction(b) - prediction(a) || a.id.localeCompare(b.id)).map(p => p.id);
  }

  function toolGrades(player, team) {
    const { error } = scout(player,team);
    return Object.entries(player.stats).map(([key,value]) => {
      const normalized = key === 'velo' ? (value - 105) / .65 : value;
      const range = bounds(normalized,D.hash(2166136261,player.id + ':' + team + ':' + key),error);
      return [key, [...new Set(range.map(grade))].join('–')];
    });
  }

  function draftOrder(standings, season, draftPicks) {
    const reverse = standings.map(row => row.id).reverse();
    return Array.from({ length: 5 }, (_, i) => reverse.map(orig => ({
      round: i + 1, orig,
      owner: draftPicks[season]?.find(pick => pick.round === i + 1 && pick.orig === orig)?.owner || orig
    }))).flat();
  }

  function injectLegend(state, record, asProspect = false) {
    const p = record?.player;
    if (!record?.storySummary?.ending || !record.id || !p?.name || !['batter','pitcher'].includes(p.role) ||
        !(p.role === 'pitcher' ? ['velo','control','stuff','stamina'] : ['contact','power','eye','speed','field','arm'])
          .every(key => Number.isFinite(p.stats?.[key]))) return null;
    const id = 'legend-' + (record.careerId || record.id);
    if (state.players[id] || state.dynasty.usedLegends.includes(id)) return null;
    const legend = D.player({ ...structuredClone(p), id, team: null, age: 22 + (record.season || 1),
      rookie: false, foreign: false, origin: 'story', rosterTier: 'free', growthType: 'normal',
      potential: clamp(Math.max(Math.round(D.rating(p)) + 4, 88), 48, 96), starter: false,
      level: record.level || 1, clubSeasons: 0,
      ...(record.storySummary.graduationStats && { graduationStats: structuredClone(record.storySummary.graduationStats) })
    }, state, { salary: D.desiredSalary(p) });
    return asProspect ? storyProspect(legend, state.season + 1) : legend;
  }

  function storyProspect(legend, season) {
    const stats = legend.graduationStats || legend.stats;
    return { ...legend, stats: { ...stats }, age: 19, rookie: true, level: 1, xp: 0, amateurLine: '청운고 졸업 · 마이 스타',
      potential: Math.max(92, legend.potential), contract: D.contract(50, 3, season, 'backup') };
  }

  function desired(player) {
    return { salary: D.desiredSalary(player), years: player.age >= 30 ? 4 : player.age <= 24 ? 2 : 3,
      rolePromise: D.rating(player) >= 75 ? 'starter' : D.rating(player) >= 65 ? 'rotation' : 'backup' };
  }

  function offerScore(player, offer, club, rank, team) {
    const want = desired(player);
    return clamp(clamp(offer.salary / want.salary * 55, 0, 65) + 20 - Math.abs(offer.years - want.years) * 6 +
      (11 - rank) + club.fanMood / 10 + (player.prevTeam === team ? 8 : 0) +
      (offer.rolePromise === want.rolePromise ? 5 : -8), 0, 100);
  }

  return { name, generate, reserves, marketSupply, scout, grade, clubPotential, mediaBoard, toolGrades, draftOrder, injectLegend, storyProspect, desired, offerScore };
});
