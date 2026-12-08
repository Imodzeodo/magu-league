'use strict';

require('./league.js');
require('./teams.js');
require('./skills.js');
require('./players.js');
require('./events.js');
require('./story.js');

const D = globalThis.DATA;
const errors = [];

function check(cond, msg) {
  if (!cond) errors.push(msg);
}

// 1. Top-level presence & counts
check(D && typeof D === 'object', 'globalThis.DATA missing');
check(D.league && D.league.name === '코리아 마구 리그', 'DATA.league missing or wrong name');
check(Array.isArray(D.teams) && D.teams.length === 10, `Expected 10 teams, got ${D.teams && D.teams.length}`);
check(Array.isArray(D.players) && D.players.length === 176, `Expected 176 players, got ${D.players && D.players.length}`);
check(Array.isArray(D.skills) && D.skills.length >= 40, `Expected 40+ skills, got ${D.skills && D.skills.length}`);
check(Array.isArray(D.events) && D.events.length >= 25, `Expected 25+ events, got ${D.events && D.events.length}`);
check(Array.isArray(D.trainings) && D.trainings.length === 9, `Expected 9 trainings, got ${D.trainings && D.trainings.length}`);
check(Array.isArray(D.managerCards) && D.managerCards.length >= 6, `Expected 6+ managerCards, got ${D.managerCards && D.managerCards.length}`);
check(Array.isArray(D.levels) && D.levels.length === 30, `Expected 30 levels, got ${D.levels && D.levels.length}`);

// 2. League structure
const lg = D.league;
check(Array.isArray(lg.seasonGames.options) && lg.seasonGames.options.join(',') === '18,36,72', 'league.seasonGames.options mismatch');
check(lg.seasonGames.default === 36, 'league.seasonGames.default must be 36');
check(Array.isArray(lg.postseason) && lg.postseason.length === 4, 'league.postseason must have 4 stages');
check(Array.isArray(lg.awards) && lg.awards.length === 4, 'league.awards must have 4 items');

// 3. Teams
const expectedTeams = {
  star: { name: '서울 유니콘스', style: 'speed' },
  knight: { name: '서울 나이츠', style: 'balance' },
  wolf: { name: '서울 울브스', style: 'pitching' },
  gull: { name: '인천 시걸스', style: 'power' },
  rocket: { name: '수원 로켓츠', style: 'power' },
  thunder: { name: '대전 호크스', style: 'pitching' },
  forest: { name: '대구 그리즐리즈', style: 'balance' },
  flame: { name: '광주 피닉스', style: 'power' },
  wave: { name: '부산 샤크스', style: 'speed' },
  iron: { name: '창원 골렘즈', style: 'balance' }
};
const teamIds = new Set();
const teamShorts = new Set();
for (const t of D.teams) {
  check(!teamIds.has(t.id), `Duplicate team id: ${t.id}`);
  teamIds.add(t.id);
  check(!teamShorts.has(t.short), `Duplicate team short: ${t.short}`);
  teamShorts.add(t.short);
  const exp = expectedTeams[t.id];
  check(!!exp, `Unexpected team id: ${t.id}`);
  if (exp) {
    check(t.name === exp.name, `Team ${t.id} name mismatch: ${t.name} !== ${exp.name}`);
    check(t.style === exp.style, `Team ${t.id} style mismatch: ${t.style} !== ${exp.style}`);
  }
  check(Array.isArray(t.colors) && t.colors.length === 2, `Team ${t.id} must have 2 colors`);
  check(t.logo === `img/teams/${t.id}.png`, `Team ${t.id} bad logo: ${t.logo}`);
  check(typeof t.desc === 'string' && t.desc.length > 0, `Team ${t.id} missing desc`);
  check(typeof t.cheer === 'string' && t.cheer.length > 0, `Team ${t.id} missing cheer`);
}

// 4. Pitch types
const validPitchKeys = ['FB', 'FT', 'SI', 'CT', 'SL', 'SW', 'CB', 'KC', 'CH', 'SP', 'FK', 'KN'];
const pitchKeys = Object.keys(D.pitchTypes || {});
check(pitchKeys.length === validPitchKeys.length && validPitchKeys.every(key => {
  const { name, speed, breakX, breakY, onset, difficulty, spin } = D.pitchTypes?.[key] || {};
  return name && [speed, breakX, breakY, onset, difficulty, spin].every(Number.isFinite) &&
    speed > 0 && speed <= 1 && onset >= 0 && onset < 1 && difficulty >= 0 && difficulty <= 1;
}), 'Pitch types require velocity, break, onset, difficulty and spin for all twelve profiles');

// 5. Events map & validation
const eventIds = new Set();
const validRewardKeys = new Set(['xp', 'fatigue', 'skill', 'money', 'mood']);
const validStatKeys = new Set(['contact', 'power', 'eye', 'speed', 'field', 'arm', 'velo', 'control', 'stamina', 'stuff']);
for (const ev of D.events) {
  check(!eventIds.has(ev.id), `Duplicate event id: ${ev.id}`);
  eventIds.add(ev.id);
  check(Array.isArray(ev.choices) && ev.choices.length >= 2 && ev.choices.length <= 3,
    `Event ${ev.id} must have 2~3 choices`);
}

check(D.storyChars.length === 9 && new Set(D.storyChars.map(char => char.id)).size === 9, 'Expected nine unique story characters');
check(D.storyPlaces.length === 4 && new Set(D.storyPlaces.map(place => place.id)).size === 4, 'Expected four unique story locations');
check(D.storyEndings.length === 6 && new Set(D.storyEndings.map(ending => ending.id)).size === 6, 'Expected six unique endings');
check(D.storyEvents.length >= 124 && new Set(D.storyEvents.map(event => event.id)).size === D.storyEvents.length, 'Expected 124+ unique story events');
for (const event of D.storyEvents) {
  check(!eventIds.has(event.id), 'Duplicate event: ' + event.id);
  eventIds.add(event.id);
}
const storyChars = new Set(D.storyChars.map(char => char.id));
const storyPlaces = new Set(D.storyPlaces.map(place => place.id));
const storyEndings = new Set(D.storyEndings.map(ending => ending.id));
const storyFlags = new Set(['flag_national_champ', ...D.storyEvents.flatMap(event => event.choices.flatMap(choice =>
  Object.keys(choice.reward.setFlags || {})))]);
const storySpeakers = new Set([...storyChars, 'narrator', 'announcer']);
for (const char of D.storyChars) {
  check(char.places.every(place => storyPlaces.has(place)), 'Unknown character location: ' + char.id);
  check(char.hintPool.every(id => D.skills.some(skill => skill.id === id)), 'Unknown character skill: ' + char.id);
}
for (const event of D.storyEvents) {
  check(event.lines.length >= 1 && event.choices.length >= 2 && (event.trigger === 'ending' || event.choices.length <= 3), 'Incomplete event: ' + event.id);
  for (const line of [...event.lines, ...event.choices.flatMap(choice => choice.reply || [])]) {
    check(storySpeakers.has(line.speaker) && line.text.length && (!line.ending || storyEndings.has(line.ending)), 'Invalid speaker or ending: ' + event.id);
  }
  check(!event.condition.place || storyPlaces.has(event.condition.place), 'Unknown event location: ' + event.id);
  check(!event.condition.roleBond || storyChars.has(event.condition.roleBond), 'Unknown condition character: ' + event.id);
  for (const choice of event.choices) {
    const reward = choice.reward;
    check(choice.label.length > 0, 'Empty choice: ' + event.id);
    check(Object.keys(reward.xp || {}).every(key => validStatKeys.has(key)), 'Unknown reward stat: ' + event.id);
    check(Object.keys(reward.bonds || {}).every(id => storyChars.has(id)), 'Unknown reward bond: ' + event.id);
    for (const [id, step] of Object.entries(reward.setChain || {})) {
      check(D.storyChars.some(char => char.id === id && step <= char.maxChain && step === event.condition.previousChain + 1), 'Invalid chapter: ' + event.id);
    }
    check([...(reward.skill || []), ...(reward.skillHint || [])].every(id => D.skills.some(skill => skill.id === id)), 'Unknown reward skill: ' + event.id);
    check(!choice.requires?.roleBond || storyChars.has(choice.requires.roleBond), 'Unknown choice condition character: ' + event.id);
  }
}
for (const ending of D.storyEndings) {
  const rule = ending.requires;
  check([...(rule.flagsAny || []), ...(rule.flagsAll || [])].every(flag => storyFlags.has(flag)), 'Unknown ending flag: ' + ending.id);
  check(Object.keys(rule.chains || rule.chainsAny || {}).every(char => storyChars.has(char)), 'Unknown ending character: ' + ending.id);
  check(!ending.legacyBonus.hintSkill || D.skills.some(skill => skill.id === ending.legacyBonus.hintSkill), 'Unknown legacy skill: ' + ending.id);
}

// 6. Skills validation
const skillMap = new Map();
const magicFx = new Set();
const batFx = new Set();
const reqMagicFx = ['ghost', 'clone', 'lightning', 'butterfly', 'gravity', 'reverse'];
const reqBatFx = ['hawkeye', 'giant', 'blaze', 'bolt', 'wind', 'sniper'];
const validPassiveIcons = new Set([
  'img/skills/passive-contact.png',
  'img/skills/passive-power.png',
  'img/skills/passive-speed.png',
  'img/skills/passive-control.png',
  'img/skills/passive-stamina.png',
  'img/skills/passive-mental.png'
]);

let magicCount = 0;
let specialBatCount = 0;
let passiveCount = 0;

for (const s of D.skills) {
  check(!skillMap.has(s.id), `Duplicate skill id: ${s.id}`);
  skillMap.set(s.id, s);
  check(['magic_pitch', 'special_bat', 'passive'].includes(s.kind), `Invalid skill kind: ${s.id}`);
  check(['batter', 'pitcher', 'both'].includes(s.role), `Invalid skill role: ${s.id}`);
  check(s.effect && typeof s.effect === 'object' && !Array.isArray(s.effect), `Skill ${s.id} missing effect`);
  for (const [k, v] of Object.entries(s.effect)) {
    check(typeof v !== 'object' || v === null, `Skill ${s.id} effect.${k} must be flat primitive`);
  }
  if (s.kind === 'magic_pitch') {
    magicCount++;
    check(s.role === 'pitcher', `Magic pitch ${s.id} must be pitcher role`);
    check(reqMagicFx.includes(s.fx), `Magic pitch ${s.id} invalid fx: ${s.fx}`);
    check(s.icon === `img/skills/fx-${s.fx}.png`, `Magic pitch ${s.id} bad icon: ${s.icon}`);
    magicFx.add(s.fx);
  } else if (s.kind === 'special_bat') {
    specialBatCount++;
    check(s.role === 'batter', `Special bat ${s.id} must be batter role`);
    check(reqBatFx.includes(s.fx), `Special bat ${s.id} invalid fx: ${s.fx}`);
    check(s.icon === `img/skills/fx-${s.fx}.png`, `Special bat ${s.id} bad icon: ${s.icon}`);
    batFx.add(s.fx);
  } else {
    passiveCount++;
    check(s.fx === 'none', `Passive ${s.id} must have fx:'none'`);
    check(validPassiveIcons.has(s.icon), `Passive ${s.id} invalid icon: ${s.icon}`);
  }
  check(s.unlock && typeof s.unlock === 'object', `Skill ${s.id} missing unlock`);
  if (s.unlock && s.unlock.event) {
    check(eventIds.has(s.unlock.event), `Skill ${s.id} references unknown event: ${s.unlock.event}`);
  }
  if (s.unlock && s.unlock.level !== undefined) {
    check(s.unlock.level >= 2 && s.unlock.level <= 30, `Skill ${s.id} unlock level out of 2..30: ${s.unlock.level}`);
  }
}
check(magicCount >= 6, `Need 6+ magic_pitch, got ${magicCount}`);
check(specialBatCount >= 6, `Need 6+ special_bat, got ${specialBatCount}`);
for (const fx of reqMagicFx) check(magicFx.has(fx), `Missing magic_pitch fx: ${fx}`);
for (const fx of reqBatFx) check(batFx.has(fx), `Missing special_bat fx: ${fx}`);

// Cross-check event reward references
for (const ev of D.events) {
  for (const ch of ev.choices) {
    check(ch.reward && typeof ch.reward === 'object', `Event ${ev.id} choice missing reward`);
    for (const [rk, rv] of Object.entries(ch.reward)) {
      check(validRewardKeys.has(rk), `Event ${ev.id} invalid reward key: ${rk}`);
      if (rk === 'skill') {
        check(skillMap.has(rv), `Event ${ev.id} references unknown skill: ${rv}`);
      }
      if (rk === 'xp') {
        for (const sk of Object.keys(rv)) {
          check(validStatKeys.has(sk), `Event ${ev.id} invalid xp stat key: ${sk}`);
        }
      }
    }
  }
}

// 7. Players validation
const playerIds = new Set();
const playerNames = new Set();
const validBatPos = new Set(['C', '1B', '2B', '3B', 'SS', 'LF', 'CF', 'RF']);
const validPitcherRoles = new Set(['SP', 'RP', 'CL']);
const teamBuckets = new Map();
for (const tid of teamIds) teamBuckets.set(tid, { batters: [], pitchers: [], foreign: 0, stars: 0 });
const starters = [];

function batterOvr(s) {
  return (s.contact + s.power + s.eye + s.speed + s.field + s.arm) / 6;
}
function pitcherOvr(s) {
  const veloScore = Math.max(30, Math.min(99, 50 + (s.velo - 140) * 2.5));
  return (veloScore + s.control + s.stamina + s.stuff) / 4;
}

for (const p of D.players) {
  check(!playerIds.has(p.id), `Duplicate player id: ${p.id}`);
  playerIds.add(p.id);
  check(!playerNames.has(p.name), `Duplicate player name: ${p.name}`);
  playerNames.add(p.name);
  check(['batter', 'pitcher'].includes(p.role), `Player ${p.id} invalid role: ${p.role}`);
  check(['L', 'R', 'S'].includes(p.bats) && ['L', 'R'].includes(p.throws), `Player ${p.id} invalid bats/throws`);

  if (p.starter) {
    starters.push(p);
    check(p.team === null, `Starter ${p.id} must have team:null`);
    check(/^img\/portraits\/s[1-6]\.png$/.test(p.portrait), `Starter ${p.id} bad portrait: ${p.portrait}`);
  } else {
    check(teamIds.has(p.team), `Player ${p.id} references unknown team: ${p.team}`);
    check(/^img\/portraits\/g(0[1-9]|1[0-2])\.png$/.test(p.portrait), `Player ${p.id} bad portrait: ${p.portrait}`);
  }

  let isStar = false;
  if (p.role === 'batter') {
    check(validBatPos.has(p.pos), `Batter ${p.id} invalid pos: ${p.pos}`);
    const req = ['contact', 'power', 'eye', 'speed', 'field', 'arm'];
    for (const k of req) {
      const v = p.stats && p.stats[k];
      check(Number.isInteger(v) && v >= 1 && v <= 99, `Batter ${p.id} bad stat ${k}: ${v}`);
      if (v >= 80) isStar = true;
    }
  } else {
    check(p.pos === 'P', `Pitcher ${p.id} must have pos:'P'`);
    check(validPitcherRoles.has(p.pitcherRole), `Pitcher ${p.id} invalid pitcherRole: ${p.pitcherRole}`);
    check(Number.isInteger(p.stats.velo) && p.stats.velo >= 120 && p.stats.velo <= 165, `Pitcher ${p.id} bad velo: ${p.stats.velo}`);
    for (const k of ['control', 'stamina', 'stuff']) {
      const v = p.stats && p.stats[k];
      check(Number.isInteger(v) && v >= 1 && v <= 99, `Pitcher ${p.id} bad stat ${k}: ${v}`);
      if (v >= 80) isStar = true;
    }
    if (p.stats.velo >= 153) isStar = true;
    check(Array.isArray(p.pitches) && p.pitches.length >= 3 && p.pitches.length <= 5 &&
      new Set(p.pitches.map(pitch => pitch.type)).size === p.pitches.length,
      `Pitcher ${p.id} must have 3~5 distinct pitches`);
    const seenPitches = new Set();
    for (const pt of p.pitches) {
      check(!!D.pitchTypes[pt.type], `Pitcher ${p.id} unknown pitch type: ${pt.type}`);
      check(!seenPitches.has(pt.type), `Pitcher ${p.id} duplicate pitch type: ${pt.type}`);
      seenPitches.add(pt.type);
      check(Number.isInteger(pt.lv) && pt.lv >= 1 && pt.lv <= 10, `Pitcher ${p.id} bad pitch lv: ${pt.lv}`);
    }
  }

  check(Array.isArray(p.skills), `Player ${p.id} missing skills array`);
  for (const sid of p.skills) {
    const sk = skillMap.get(sid);
    check(!!sk, `Player ${p.id} references unknown skill: ${sid}`);
    if (sk) {
      check(sk.role === 'both' || sk.role === p.role,
        `Player ${p.id} (${p.role}) has mismatched skill ${sid} (${sk.role})`);
    }
  }

  if (!p.starter && teamBuckets.has(p.team)) {
    const b = teamBuckets.get(p.team);
    if (p.role === 'batter') b.batters.push(p);
    else b.pitchers.push(p);
    if (p.foreign) b.foreign++;
    if (isStar) b.stars++;
  }
}

check(starters.length === 6, `Expected 6 starters, got ${starters.length}`);
const starterBatters = starters.filter(s => s.role === 'batter').length;
const starterPitchers = starters.filter(s => s.role === 'pitcher').length;
check(starterBatters === 3 && starterPitchers === 3, `Expected 3 batter + 3 pitcher starters, got ${starterBatters}/${starterPitchers}`);

// Team composition & balance summary
const teamTotals = [];
console.log('=== 팀별 로스터 & 전력 요약 ===');
for (const t of D.teams) {
  const b = teamBuckets.get(t.id);
  check(b.batters.length === 10, `Team ${t.id} expected 10 batters, got ${b.batters.length}`);
  check(b.pitchers.length === 7, `Team ${t.id} expected 7 pitchers, got ${b.pitchers.length}`);
  const posSet = new Set(b.batters.map(p => p.pos));
  for (const pos of validBatPos) check(posSet.has(pos), `Team ${t.id} missing batter pos: ${pos}`);
  const spCount = b.pitchers.filter(p => p.pitcherRole === 'SP').length;
  const rpCount = b.pitchers.filter(p => p.pitcherRole === 'RP').length;
  const clCount = b.pitchers.filter(p => p.pitcherRole === 'CL').length;
  check(spCount === 5, `Team ${t.id} expected 5 SP, got ${spCount}`);
  check(rpCount + clCount >= 2 && clCount >= 1, `Team ${t.id} expected 2+ bullpen/closer, got RP=${rpCount}, CL=${clCount}`);
  check(b.foreign >= 2 && b.foreign <= 3, `Team ${t.id} expected 2~3 foreign players, got ${b.foreign}`);
  check(b.stars >= 1, `Team ${t.id} expected 1+ stars (80+), got ${b.stars}`);

  const bAvg = b.batters.reduce((a, p) => a + batterOvr(p.stats), 0) / b.batters.length;
  const pAvg = b.pitchers.reduce((a, p) => a + pitcherOvr(p.stats), 0) / b.pitchers.length;
  const total = (bAvg + pAvg) / 2;
  teamTotals.push(total);
  console.log(
    `${t.id.padEnd(8)} ${t.name.padEnd(10)} (${t.style.padEnd(8)}) | 타10/투7(SP${spCount}/RP${rpCount}/CL${clCount}) | 외인:${b.foreign} | 스타:${b.stars} | 타격:${bAvg.toFixed(1)} 투구:${pAvg.toFixed(1)} 종합:${total.toFixed(1)}`
  );
}

const minOvr = Math.min(...teamTotals);
const maxOvr = Math.max(...teamTotals);
console.log(`팀 종합 전력 범위: ${minOvr.toFixed(1)} ~ ${maxOvr.toFixed(1)} (편차 ${(maxOvr - minOvr).toFixed(1)})`);
check(maxOvr - minOvr <= 4.0, `Team balance spread too wide: ${(maxOvr - minOvr).toFixed(1)}`);

// 8. Levels validation
for (let i = 0; i < D.levels.length; i++) {
  const lv = D.levels[i];
  check(lv.level === i + 1, `Level index ${i} has level ${lv.level}`);
  if (i > 0) check(lv.xp > D.levels[i - 1].xp, `Level ${lv.level} xp not strictly increasing`);
}

// Summary
console.log('\n=== 데이터 카운트 ===');
console.log(`리그: ${D.league.name} | 팀: ${D.teams.length} | 선수: ${D.players.length} (구단 ${D.players.length - starters.length} + 시작 ${starters.length})`);
console.log(`구종: ${pitchKeys.length} | 스킬: ${D.skills.length} (마구 ${magicCount} + 특수타법 ${specialBatCount} + 패시브 ${passiveCount})`);
console.log(`이벤트: ${D.events.length} | 훈련: ${D.trainings.length} | 감독카드: ${D.managerCards.length} | 레벨: ${D.levels.length}`);

if (errors.length > 0) {
  console.error(`\n❌ 검사 실패 (${errors.length}건):`);
  for (const e of errors) console.error(' -', e);
  process.exit(1);
}
console.log('\n✅ 모든 스키마·참조·밸런스 검사 통과!');
