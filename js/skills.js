(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.Skills = api;
})(globalThis, function () {
  'use strict';
  const definitions = [
    ['ghost', '유령 포크', 'magic_pitch', '공이 타석 앞에서 사라집니다', { stuff: 10 }],
    ['clone', '분신구', 'magic_pitch', '두 개의 잔상이 타자의 시야를 가립니다', { stuff: 13 }],
    ['lightning', '번개 직구', 'magic_pitch', '공이 더 빠르게 도착합니다', { velo: 18, stuff: 6 }],
    ['butterfly', '나비 너클', 'magic_pitch', '공이 좌우로 크게 흔들립니다', { stuff: 12 }],
    ['gravity', '중력 커브', 'magic_pitch', '홈 앞에서 공이 급격히 떨어집니다', { stuff: 11 }],
    ['reverse', '역회전 슬라이더', 'magic_pitch', '공이 평소와 반대로 휘어집니다', { stuff: 10, control: 6 }],
    ['hawkeye', '매의 눈', 'special_bat', '공이 느려지고 궤적이 표시됩니다', { contact: 14, eye: 16 }],
    ['giant', '거인 스윙', 'special_bat', '타격 커서가 두 배 커집니다', { power: 25, contact: 8 }],
    ['blaze', '불꽃 장타', 'special_bat', '화염 타구의 장타 확률이 높아집니다', { power: 28 }],
    ['bolt', '번개 주루', 'special_bat', '주루가 빨라지고 내야 안타가 늘어납니다', { speed: 30 }],
    ['wind', '바람 타법', 'special_bat', '빗맞은 공도 안타가 될 수 있습니다', { contact: 24 }],
    ['sniper', '저격 타법', 'special_bat', '커서가 작아지고 맞으면 강한 타구가 나갑니다', { power: 22 }]
  ];
  const specials = Object.fromEntries(definitions.map(([fx, name, kind, desc, bonus]) =>
    [fx, { id: fx, fx, name, kind, desc, bonus, icon: 'img/skills/fx-' + fx + '.png' }]));

  function special(key, catalog = []) {
    const entry = catalog.find(skill => skill.id === key && specials[skill.fx]);
    return entry ? { ...specials[entry.fx], ...entry } : specials[key];
  }

  function equipped(player, catalog = []) {
    const kind = player.role === 'pitcher' ? 'magic_pitch' : 'special_bat';
    return (player.skills || []).map(key => special(key, catalog)).find(skill => skill?.kind === kind);
  }

  function matches(when, context, pitcher) {
    const { game, streak = 0, fatigue = 0 } = context;
    const [away = 0, home = 0] = game?.scores || [];
    const inning = game?.inning || 1;
    const late = inning >= (game?.innings || 9);
    const close = Math.abs(away - home) <= 2;
    const side = (game?.half === 'bottom' ? 1 : 0) ^ Number(pitcher);
    const margin = side === 0 ? away - home : home - away;
    switch (when) {
      case undefined:
      case 'always': return true;
      case 'risp': return !!(game?.bases[1] || game?.bases[2]);
      case 'runner_on': return !!game?.bases.some(Boolean);
      case 'bases_loaded': return !!game?.bases.every(Boolean);
      case 'bases_empty': return !!game && !game.bases.some(Boolean);
      case 'full_count': return game?.balls === 3 && game?.strikes === 2;
      case 'home': return !!game && side === 1;
      case 'ahead': return margin > 0;
      case 'behind': return margin < 0;
      case 'late': return late;
      case 'lateClose': return late && close;
      case 'hitStreak': return streak >= 2;
      case 'two_strikes': return game?.strikes === 2;
      case 'aheadCount': return game && game.strikes > game.balls;
      case 'first_pitch': return game?.balls === 0 && game?.strikes === 0;
      case 'highFatigue': return fatigue >= 0.45;
      default: return false;
    }
  }

  function stats(player, catalog = [], context = {}, activeFx) {
    const isPitcher = player.role === 'pitcher';
    const values = isPitcher
      ? { velo: 145, control: 55, stamina: 60, stuff: 55, ...player.stats }
      : { contact: 55, power: 55, eye: 55, speed: 55, ...player.stats };

    function add(bonus) {
      for (const key of Object.keys(values)) {
        if (Number.isFinite(bonus[key])) values[key] += bonus[key];
      }
    }
    for (const key of player.skills || []) {
      const passive = catalog.find(skill => skill.id === key && skill.kind === 'passive');
      if (passive?.effect && matches(passive.effect.when, context, isPitcher)) add(passive.effect);
    }
    const active = specials[activeFx];
    if (active && active.kind === (isPitcher ? 'magic_pitch' : 'special_bat')) {
      const equippedSkill = equipped(player, catalog);
      add({ ...active.bonus, ...(equippedSkill?.fx === activeFx ? equippedSkill.effect : {}) });
    }
    for (const key of Object.keys(values)) {
      values[key] = key === 'velo' ? Math.max(100, Math.min(190, values[key])) : Math.max(1, Math.min(99, values[key]));
    }
    return values;
  }

  function gaugeGain(kind, just) {
    if (kind === 'homeRun' || kind === 'triple') return 30;
    if (kind === 'double' || just) return 24;
    if (kind === 'strikeout') return 23;
    if (['single', 'groundOut', 'flyOut', 'doublePlay'].includes(kind)) return 11;
    if (['walk', 'strike', 'swingMiss', 'foul'].includes(kind)) return 4;
    return 0;
  }

  return { specials, equipped, special, stats, gaugeGain };
});
