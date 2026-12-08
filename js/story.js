(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./sim'), require('./league'), require('./rules'));
  else root.Story = factory(root.Sim, root.League, root.Rules);
})(globalThis, function (Sim, League, Rules) {
  'use strict';
  const WEEKS = 36;
  const allEvents = data => [...data.storyEvents, ...(data.storyLegacyEvents || [])];
  const events = (data, trigger) => allEvents(data).filter(event => event.trigger === trigger);
  const eventById = (data, id) => allEvents(data).find(event => event.id === id);
  const LEGACY_TYPES = {
    end_first_pick_star: 'star',
    end_underdog_miracle: 'underdog',
    end_phoenix_comeback: 'phoenix',
    end_rival_destiny: 'rival',
    end_bluecloud_promise: 'bluecloud',
    end_craftsman_path: 'craftsman'
  };
  const rng = (state, tag) => Sim.seededRandom([...tag].reduce(
    (hash, c) => Math.imul(hash ^ c.charCodeAt(0), 16777619), state.seed ^ Math.imul(state.story.hsWeek + state.week, 0x9e3779b1)) >>> 0);
  const bounded = value => Sim.clamp(value, 0, 100);
  const skillsFor = (state, data, ids) => ids.map(id => data.skills.find(skill =>
    skill.id === id && (skill.role === 'both' || skill.role === state.player.role))).filter(Boolean);
  const role = state => state.player.role;
  const line = (state, result) => result.box[state.player.id];

  const training = {
    batter: [
      ['타격 케이지', 13, { contact: 30, eye: 8 }], ['파워 웨이트', 14, { power: 32, arm: 8 }],
      ['주루·수비 펑고', 13, { speed: 26, field: 18 }], ['선구·전술 분석', -5, { eye: 24, contact: 10 }],
      ['체력·멘탈 러닝', 14, { stamina: 28, field: 10, speed: 8 }]
    ],
    pitcher: [
      ['구속 폭발 특훈', 13, { velo: 28, stuff: 10 }], ['제구 코너워크', 11, { control: 32, stuff: 6 }],
      ['변화구 연마', 13, { stuff: 32, control: 8 }], ['전력 분석·볼배합', -5, { control: 20, stuff: 14 }],
      ['체력·하체 러닝', 14, { stamina: 32, velo: 8 }]
    ]
  };
  const camps = [6, 13, 25];
  const mini = { batting: 'mg_batting_cage', pitching: 'mg_pitch_target', running: 'mg_base_dash' };
  const schedules = {
    3: ['교내 청백전', 'reserve'], 4: ['춘계 연습경기', 'seohae'],
    7: ['청랑기', 'haeseong', 1, 2], 8: ['청랑기', 'taesan', 2, 2],
    11: ['백호기', 'namsan', 1, 2], 12: ['백호기', 'seorak', 2, 2],
    15: ['춘계 시범경기', 'haneul'],
    18: ['청랑기', 'baegun', 1, 3], 19: ['청랑기', 'haeseong', 2, 3], 20: ['청랑기', 'taesan', 3, 3],
    23: ['백호기', 'seorak', 1, 2], 24: ['백호기', 'donghae', 2, 2],
    26: ['스카우트 연합 평가전', 'namsan'],
    30: ['청랑기', 'haneul', 1, 3], 31: ['청랑기', 'seohae', 2, 3], 32: ['청랑기', 'taesan', 3, 3],
    33: ['백호기 고별전', 'donghae']
  };
  const schools = {
    bluecloud: '청운고', reserve: '청운고 백팀', seohae: '서해고', taesan: '태산고', namsan: '남산고',
    haeseong: '해성고', seorak: '설악고', haneul: '한울고', baegun: '백운고', donghae: '동해고'
  };
  const grade = week => Math.ceil(week / 12);
  const localWeek = week => (week - 1) % 12 + 1;
  const seasonTag = week => localWeek(week) <= 4 ? 'spring' : localWeek(week) <= 8 ? 'summer' : 'autumn';
  const maxSkills = (data, level) => data.levels.find(item => item.level === level)?.xp || 0;

  function create(options, data, Career) {
    const state = Career.create({ ...options, team: data.teams[0].id }, data);
    state.mode = 'story';
    state.player.team = 'bluecloud';
    state.story = {
      act: 'hs', stage: 'hub', hsWeek: 1, scout: 4, exposure: 0, draft: null, ending: null, preference: options.preference || '',
      bonds: Object.fromEntries(data.storyChars.map(char => [char.id, char.id === 'npc_family' ? 15 : 8])),
      chains: Object.fromEntries(data.storyChars.map(char => [char.id, 0])), flags: {}, hints: {}, seen: [], log: [], queue: [],
      hsRecord: { results: [], box: {}, best: 25, championships: 0 }, matches: {}, facility: [0, 0, 0, 0, 0],
      minigames: {}, extra: {}, nextBoost: {}, match: null
    };
    const legacy = options.legacy?.storySummary?.ending && data.storyEndings.find(item => item.id === options.legacy.storySummary.ending.id);
    if (legacy) {
      const key = role(state) === 'pitcher' ? 'control' : 'contact';
      state.player.stats[key] = Math.min(Career.statLimit(key), state.player.stats[key] + legacy.legacyBonus.statBoost);
      const sigSkill = pickLegacySkill(options.legacy, legacy, state, data);
      hint(state, data, legacy.legacyBonus.hintSkill ? [legacy.legacyBonus.hintSkill] : []);
      state.story.legacy = options.legacy.player.name;
      state.story.legacyInfo = {
        name: options.legacy.player.name,
        endingId: legacy.id,
        endingTitle: legacy.title,
        type: LEGACY_TYPES[legacy.id] || 'craftsman',
        role: options.legacy.player.role || role(state),
        signatureSkill: sigSkill ? sigSkill.id : null
      };
    }
    state.growth[0].stats = { ...state.player.stats };
    syncSkills(state);
    prepareWeek(state, data);
    return state;
  }

  function pickLegacySkill(record, legacyEnding, state, data) {
    const owned = [...new Set([...(record?.player?.skills || []), ...(record?.known || [])])];
    const compatible = skillsFor(state, data, owned).filter(skill => !state.known.includes(skill.id));
    const active = compatible.find(skill => skill.kind === 'special_bat' || skill.kind === 'magic_pitch');
    if (active) return active;
    if (compatible.length) return compatible[0];
    if (legacyEnding?.legacyBonus?.hintSkill) {
      const bonus = skillsFor(state, data, [legacyEnding.legacyBonus.hintSkill]).find(skill => !state.known.includes(skill.id));
      if (bonus) return bonus;
    }
    const fallbackIds = role(state) === 'pitcher'
      ? ['mp_ghost_fork', 'mp_lightning_fb', 'pinpoint_command', 'iron_heart']
      : ['sb_hawkeye', 'sb_blaze_drive', 'clutch', 'contact_craft'];
    return skillsFor(state, data, fallbackIds).find(skill => !state.known.includes(skill.id)) ||
      skillsFor(state, data, fallbackIds)[0] || null;
  }

  function available(state, condition = {}) {
    const story = state.story;
    const week = story.act === 'pro' ? state.week : story.hsWeek;
    if (condition.legacy && !story.legacy) return false;
    if (condition.flag && !story.flags[condition.flag]) return false;
    if (condition.noFlag && story.flags[condition.noFlag]) return false;
    if (condition.legacyType && story.legacyInfo?.type !== condition.legacyType) return false;
    if (condition.act && ![story.act, 'either'].includes(condition.act)) return false;
    if (condition.role && condition.role !== role(state)) return false;
    if (condition.week && condition.week !== week || week < (condition.minWeek || 1) || week > (condition.maxWeek || WEEKS)) return false;
    if (condition.roleBond && story.bonds[condition.roleBond] < condition.minBond) return false;
    if (condition.previousChain != null && story.chains[condition.roleBond] !== condition.previousChain) return false;
    if (condition.minFatigue && state.fatigue < condition.minFatigue || condition.gameWeek && !schedules[week]) return false;
    if (condition.minWins && story.hsRecord.results.filter(result => result.won).length < condition.minWins) return false;
    if (condition.minScout && story.scout < condition.minScout) return false;
    if (condition.minLevel && state.level < condition.minLevel) return false;
    if (condition.seasonTag === 'rain' ? week % 7 !== 3 : condition.seasonTag && condition.seasonTag !== seasonTag(week)) return false;
    if (condition.slump && story.hsRecord.results.slice(-2).filter(result => !result.won).length < 2) return false;
    return true;
  }

  function fixture(state) {
    const story = state.story, week = story.hsWeek;
    const row = schedules[week] || (story.extraWeek === week && ['연습경기', 'haeseong']);
    if (!row) return null;
    const [name, other, round, total] = row;
    const tournament = round && grade(week) + ':' + name;
    const prior = story.hsRecord.results.find(game => game.tournament === tournament && !game.won);
    const consolation = Boolean(tournament && prior);
    return { id: 'hs-' + week, title: consolation ? name + ' 교류전' : name, round, total, tournament, consolation,
      away: consolation ? 'reserve' : other, home: 'bluecloud', week };
  }

  function prepareWeek(state, data) {
    const story = state.story;
    if (story.hsWeek === 36) {
      story.act = 'draft';
      story.stage = 'draft';
      story.draft = runDraft(state, data);
      return;
    }
    story.stage = 'hub';
    story.weekStart = { ...state.player.stats };
    story.queue = [];
    story.active = null;
    const fixed = events(data, 'fixed').find(event => available(state, event.condition) && !story.seen.includes(event.id));
    const legacyEv = events(data, 'legacy').find(event => available(state, event.condition) && !story.seen.includes(event.id));
    if (fixed) {
      if (legacyEv) story.queue.push(legacyEv.id);
      enterEvent(state, fixed.id, 'hub');
    } else if (legacyEv) {
      enterEvent(state, legacyEv.id, 'hub');
    }
  }

  function enterEvent(state, id, next) {
    state.story.active = id;
    state.story.afterEvent = next;
    state.story.stage = 'event';
  }

  function openNext(state, data) {
    const story = state.story;
    if (story.queue.length) {
      enterEvent(state, story.queue.shift(), 'week');
    } else if (fixture(state)) story.stage = 'match';
    else finishHighWeek(state, data);
  }

  function rollWeekSlots(state, data) {
    const random = rng(state, 'placements');
    const shuffled = data.storyChars.map(char => [random(), char]).sort((a, b) => a[0] - b[0]).slice(0, 2 + Math.floor(random() * 3));
    const bySlot = training[role(state)].map(() => []);
    for (const [, char] of shuffled) {
      const preferred = [char.favTrainings[role(state)]];
      const index = random() < .65 ? preferred[Math.floor(random() * preferred.length)] : Math.floor(random() * bySlot.length);
      bySlot[index].push({ char, hint: random() < (state.story.bonds[char.id] >= 40 ? .28 : .2) });
    }
    const camp = camps.includes(state.story.hsWeek);
    return training[role(state)].map(([name, fatigue, xp], index) => {
      const allies = bySlot[index];
      const partners = allies.filter(({ char }) => state.story.bonds[char.id] >= 75 && char.favTrainings[role(state)] === index).length;
      const level = camp ? 5 : Math.min(5, 1 + Math.floor(state.story.facility[index] / 4));
      const multiplier = (1 + (level - 1) * .1) * (camp ? 1.35 : 1) *
        (partners >= 2 ? 1.6 : partners ? 1.35 : 1);
      return { index, name, fatigue, xp, allies, partners, level, camp, multiplier, risk: trainingRisk(state.fatigue, index) };
    });
  }

  function outingChoices(state, data) {
    const used = new Set();
    const hasChain = char => events(data, 'chain').some(event =>
      event.condition.roleBond === char.id && !state.story.seen.includes(event.id) && available(state, event.condition));
    return data.storyPlaces.map(place => {
      const candidates = data.storyChars.filter(char => char.places.includes(place.id))
        .map(char => ({ char, bond: state.story.bonds[char.id] || 0, chain: state.story.chains[char.id] || 0, ready: hasChain(char) }));
      const preferred = candidates.find(item => item.ready && !used.has(item.char.id))
        || candidates.find(item => !used.has(item.char.id))
        || candidates.find(item => item.ready)
        || candidates[0];
      if (preferred) used.add(preferred.char.id);
      return {
        place,
        candidates,
        defaultChar: preferred ? preferred.char : null,
        effects: { fatigue: place.fatigue, mood: place.mood, bond: 12, mainXp: place.id === 'center' ? 14 : 0 }
      };
    });
  }

  function trainingRisk(fatigue, index) {
    if (index === 3 || fatigue < 50) return 0;
    return fatigue < 70 ? Math.round((fatigue - 48) * .7) : Math.min(45, Math.round(16 + (fatigue - 70) * .95));
  }

  function trainingReward(slot, failed = false) {
    return Object.fromEntries(Object.entries(slot.xp).map(([key,value]) =>
      [key, value * slot.multiplier * (failed ? .4 : 1)]));
  }

  function trainingPreview(state, slot, data, Career) {
    const gains = failed => {
      const simulation = structuredClone(state);
      applyReward(simulation, data, Career, { xp: trainingReward(slot, failed) });
      return Object.fromEntries(Object.keys(slot.xp).map(key =>
        [key, (simulation.player.stats[key] || 0) - (state.player.stats[key] || 0)]));
    };
    return { success: gains(false), failure: slot.risk ? gains(true) : null };
  }

  function syncSkills(state) {
    state.player.skills = [state.slots.special, ...state.slots.passive].filter(Boolean);
  }

  function highSchoolSkills(state, data, Career) {
    const hints = state.story.hints || {};
    return data.skills.filter(skill => Career.canLearn(state, skill))
      .sort((a, b) => (hints[b.id] || 0) - (hints[a.id] || 0));
  }

  function learnHighSchool(state, id, data, Career) {
    const skill = highSchoolSkills(state, data, Career).find(item => item.id === id);
    if (state.story.act !== 'hs' || !['hub', 'review'].includes(state.story.stage) ||
        !state.skillCredits || !skill) throw new RangeError('Skill unavailable');
    const next = structuredClone(state);
    next.skillCredits--;
    Career.learn(next, skill);
    next.cutin = null;
    next.offer = [];
    syncSkills(next);
    return next;
  }

  function weekGains(state) {
    const before = state.story.weekStart || state.growth.at(-1)?.stats || state.player.stats;
    return Object.entries(state.player.stats).map(([key, value]) => ({
      key, value, before: before[key] ?? value, delta: value - (before[key] ?? value)
    })).filter(stat => stat.delta);
  }

  function bond(state, id, amount) {
    if (Object.hasOwn(state.story.bonds, id)) state.story.bonds[id] = bounded(state.story.bonds[id] + amount);
  }

  function hint(state, data, ids) {
    const skill = skillsFor(state, data, ids).find(item => !state.known.includes(item.id));
    if (skill) {
      state.story.hints ||= {};
      state.story.hints[skill.id] = Math.min(3, (state.story.hints[skill.id] || 0) + 1);
    }
  }

  function applyReward(state, data, Career, reward, tag) {
    const story = state.story;
    const high = story.act === 'hs' || story.act === 'draft';
    const statKeys = Object.keys(state.player.stats);
    const primary = role(state) === 'pitcher' ? 'control' : 'contact';
    const xp = Object.fromEntries(statKeys.map(key => [key, reward.allXp || 0]));
    for (const [key, value] of Object.entries(reward.xp || {})) {
      if (Object.hasOwn(xp, key)) xp[key] += value;
    }
    xp[primary] += reward.mainXp || 0;
    if (high && xp.velo) xp.velo *= .72;
    Career.reward(state, { ...reward, xp }, high ? 2.35 : 2.05);
    story.scout = bounded(story.scout + (reward.scout || 0));
    const beforeBonds = { ...story.bonds };
    for (const id of Object.keys(story.bonds)) bond(state, id, (reward.bonds?.[id] || 0) + (reward.allBonds || 0));
    const bondDeltas = Object.keys(story.bonds)
      .map(id => ({ id, delta: story.bonds[id] - (beforeBonds[id] || 0) }))
      .filter(item => item.delta !== 0);
    if (bondDeltas.length) story.lastBonds = bondDeltas;
    Object.assign(story.chains, reward.setChain);
    Object.assign(story.flags, reward.setFlags);
    story.nextBoost ||= {};
    if (reward.matchBoost) story.nextBoost[primary] = reward.matchBoost;
    if (reward.setFlags?.buff_next_control) story.nextBoost.control = 6;
    if (reward.setFlags?.buff_next_stuff) story.nextBoost.stuff = 6;
    if (reward.skillHint) hint(state, data, reward.skillHint);
    if (reward.legacyHint && story.legacyInfo?.signatureSkill) {
      const sigId = story.legacyInfo.signatureSkill;
      const steps = Math.max(1, Number(reward.legacyHint) || 1);
      for (let i = 0; i < steps; i++) hint(state, data, [sigId]);
    }
    if (reward.randomHint) {
      const char = data.storyChars.slice().sort((a, b) => story.bonds[b.id] - story.bonds[a.id])[0];
      hint(state, data, char.hintPool);
    }
    const grantSkills = [...(reward.skill || [])];
    if (reward.legacySkill && story.legacyInfo?.signatureSkill) grantSkills.push(story.legacyInfo.signatureSkill);
    for (const skill of skillsFor(state, data, grantSkills)) {
      if (skill.unlock?.event && !state.eventUnlocks.includes(skill.unlock.event)) state.eventUnlocks.push(skill.unlock.event);
      if (!state.known.includes(skill.id)) Career.learn(state, skill);
    }
    if (grantSkills.length) {
      state.cutin = null;
      if (high) syncSkills(state);
    }
    if (tag) story.latest = tag;
  }

  function encounter(state, data, action, friends) {
    const story = state.story;
    const pick = rng(state, 'encounter-' + action.type);
    const relevant = event => available(state, event.condition) && !story.seen.includes(event.id);
    const readyChains = events(data, 'chain').filter(relevant);
    const directChain = readyChains.filter(event => friends.includes(event.condition.roleBond));
    if (directChain.length) return directChain[0].id;
    if (readyChains.length && pick() < .28) {
      readyChains.sort((a, b) => (story.bonds[b.condition.roleBond] || 0) - (story.bonds[a.condition.roleBond] || 0));
      return readyChains[0].id;
    }
    const crisis = events(data, state.injured ? 'injury' : 'crisis').filter(relevant);
    if (crisis.length && (state.injured || pick() < .38)) return crisis[Math.floor(pick() * crisis.length)].id;
    const pool = action.type === 'outing' ? [
      ...events(data, 'outing').filter(event => event.condition.place === action.id), ...events(data, 'random')
    ] : [...events(data, 'training'), ...events(data, 'random')];
    const applicable = pool.filter(relevant);
    return applicable.length && pick() < .86 ? applicable[Math.floor(pick() * applicable.length)].id : null;
  }

  function doAction(state, action, data, Career) {
    if (state.story.stage !== 'hub') throw new Error('The current turn already has an action');
    const next = structuredClone(state), story = next.story, week = story.hsWeek;
    const random = rng(next, 'action-' + action.type);
    let friends = [];
    story.latest = '';
    story.lastBonds = [];
    const preBonds = { ...story.bonds };
    delete next.event;
    if (next.injured) {
      next.injured = false;
      applyReward(next, data, Career, { fatigue: -28, mood: 6 }, '재활 훈련');
      story.heldOut = true;
    } else if (action.type === 'train') {
      const slot = rollWeekSlots(next, data)[action.index];
      if (!slot) throw new RangeError('Unknown training');
      const failed = random() * 100 < slot.risk;
      const xp = trainingReward(slot, failed);
      const fatigue = next.fatigue;
      applyReward(next, data, Career, { xp, fatigue: slot.fatigue + (failed ? 4 : 0),
        mood: failed ? -6 : slot.index === 4 ? 4 : 0 }, slot.name + (failed ? ' · 훈련 실패' : ' · 훈련 완료'));
      next.injured = failed && fatigue >= 70 && random() * 100 < Math.min(30, 8 + (fatigue - 70) * .75);
      if (next.injured) { story.heldOut = true; story.recoverNext = true; }
      if (!failed) story.exposure += 1;
      story.facility[action.index]++;
      friends = slot.allies.map(({ char, hint: found }) => {
        bond(next, char.id, story.bonds[char.id] >= 75 && slot.partners ? 11 : 7);
        if (found) hint(next, data, char.hintPool);
        return char.id;
      });
    } else if (action.type === 'rest') {
      const mood = random();
      applyReward(next, data, Career, { fatigue: mood < .2 ? -46 : mood < .3 ? -22 : -34,
        allXp: 8, mood: mood < .2 ? 12 : 6, xp: mood >= .2 && mood < .3 ? { eye: 10, control: 10 } : {} }, '휴식');
    } else if (action.type === 'outing') {
      const place = data.storyPlaces.find(item => item.id === action.id);
      const resident = data.storyChars.find(char => char.id === action.char && char.places.includes(action.id));
      if (!place || !resident) throw new RangeError('Unknown outing');
      friends = [resident.id];
      bond(next, resident.id, 12);
      applyReward(next, data, Career, { ...place, mainXp: place.id === 'center' ? 14 : 0 }, place.name + ' · ' + resident.name);
    } else if (action.type === 'minigame') {
      if (!canDrill(next) || !Object.values(mini).includes(action.id)) throw new RangeError('Training drill unavailable');
      story.lastDrill = week;
      story.exposure += 1;
      story.drill = action.id;
      const event = events(data, 'minigame').find(item => item.choices.some(choice => choice.reward.minigame === action.id));
      if (event && !story.seen.includes(event.id)) enterEvent(next, event.id, 'week');
      else story.stage = 'drill';
      return next;
    } else if (action.type === 'practice') {
      if (!canPractice(next)) throw new RangeError('Practice game unavailable');
      story.extra ||= {};
      story.extra[grade(week)] = (story.extra[grade(week)] || 0) + 1;
      story.extraWeek = week;
      story.exposure += 1;
      applyReward(next, data, Career, { fatigue: 7, scout: 2 }, '연습경기 자청');
    } else throw new RangeError('Unknown weekly action');
    const actionDeltas = Object.keys(story.bonds)
      .map(id => ({ id, delta: story.bonds[id] - (preBonds[id] || 0) }))
      .filter(item => item.delta !== 0);
    if (actionDeltas.length) story.lastBonds = actionDeltas;
    const event = encounter(next, data, action, friends);
    if (event) story.queue.push(event);
    if (role(next) === 'pitcher' && !fixture(next)) story.stage = 'routine';
    else openNext(next, data);
    return next;
  }

  const FLAG_LABELS = {
    flag_legacy_trial: '합숙 야간 특훈 돌파',
    flag_legacy_oath: '선배의 노트 서약',
    flag_national_champ: '전국대회 우승',
    flag_rival_promise: '류건우와의 약속',
    flag_captain_heir: '주장 완장 계승',
    flag_y1_exam_pass: '1학년 시험 통과'
  };

  function describeRequirement(req, data) {
    if (!req) return '';
    const parts = [];
    if (req.legacy) parts.push('2회차 「선배의 기억」 필요');
    if (req.roleBond && req.minBond) {
      const name = data?.storyChars?.find(c => c.id === req.roleBond)?.name || req.roleBond;
      parts.push(name + ' 친밀도 ' + req.minBond + '+ 필요');
    }
    if (req.flag) parts.push((FLAG_LABELS[req.flag] || '특정 분기 달성') + ' 필요');
    if (req.minWins) parts.push('고교 ' + req.minWins + '승+ 필요');
    if (req.minScout) parts.push('스카우트 ' + req.minScout + '+ 필요');
    if (req.minLevel) parts.push('Lv.' + req.minLevel + '+ 필요');
    if (req.role) parts.push(req.role === 'pitcher' ? '투수 전용' : '타자 전용');
    return parts.join(' · ') || '조건 미달';
  }

  function choiceStates(state, event, data) {
    const same = state.story.flags.flag_rival_promise === 'same' || state.story.flags.flag_rival_same_team;
    return (event?.choices || [])
      .map((choice, index) => ({ ...choice, index }))
      .filter(choice => !choice.rivalPath || choice.rivalPath === (same ? 'same' : 'versus'))
      .map(choice => {
        const locked = Boolean(choice.requires && !available(state, choice.requires));
        return { ...choice, locked, lockReason: locked ? describeRequirement(choice.requires, data) : '' };
      });
  }

  function choices(state, event) {
    return choiceStates(state, event).filter(choice => !choice.locked);
  }

  function choiceChanges(before, after) {
    const changes = [];
    const record = (kind, prior, current) => {
      for (const [key, value] of Object.entries(current || {})) {
        const previous = prior?.[key] ?? (typeof value === 'number' ? 0 : null);
        if (value !== previous) changes.push({ kind, key, previous, value });
      }
    };
    for (const [kind, key] of [['bond','bonds'], ['flag','flags'], ['chain','chains'],
      ['boost','nextBoost'], ['hint','hints']]) {
      record(kind, before.story[key], after.story[key]);
    }
    record('stat', before.player.stats, after.player.stats);
    record('xp', before.report.trainingXP, after.report.trainingXP);
    for (const key of ['mood', 'fatigue', 'money']) record('condition', { [key]: before[key] }, { [key]: after[key] });
    record('condition', { scout: before.story.scout }, { scout: after.story.scout });
    record('activity', { drill: before.story.drill || null, heldOut: Boolean(before.story.heldOut) },
      { drill: after.story.drill || null, heldOut: Boolean(after.story.heldOut) });
    for (const key of after.known.filter(id => !before.known.includes(id))) {
      changes.push({ kind: 'skill', key, previous: false, value: true });
    }
    return changes;
  }

  function choose(state, index, data, Career) {
    const story = state.story, isPro = story.act === 'pro';
    const event = eventById(data, isPro ? state.event : story.active);
    const choice = event && choices(state, event).find(item => item.index === index);
    if (!choice || (isPro ? state.phase !== 'event' : story.stage !== 'event')) throw new RangeError('Unknown story choice');
    const next = structuredClone(state);
    next.story.lastBonds = [];
    applyReward(next, data, Career, choice.reward);
    next.story.seen.push(event.id);
    next.story.reply = choice.reply || null;
    if (choice.reward.minigame) {
      next.story.drill = choice.reward.minigame === 'role' ? mini[role(state) === 'pitcher' ? 'pitching' : 'batting'] : choice.reward.minigame;
      next.story.lastDrill = story.hsWeek;
    } else if (event.trigger === 'minigame') next.story.drill = null;
    if (event.id === 'ev_crisis_01') next.story.heldOut = true;
    next.story.log.push({ event: event.id, index, act: story.act,
      week: isPro ? state.week : story.hsWeek, changes: choiceChanges(state, next) });
    if (isPro) {
      next.report.event = { id: event.id, title: event.title, choice: choice.label };
      next.phase = 'story_reply';
    } else next.story.stage = 'reply';
    return next;
  }

  function continueEvent(state, data) {
    const next = structuredClone(state), story = next.story;
    story.reply = null;
    if (story.act === 'pro') {
      next.event = null;
      next.phase = 'match';
      return next;
    }
    if (story.drill) story.stage = 'drill';
    else if (story.afterEvent === 'hub') {
      if (story.queue.length) enterEvent(next, story.queue.shift(), 'hub');
      else story.stage = 'hub';
    }
    else if (story.afterEvent === 'draft') story.stage = 'sign';
    else openNext(next, data);
    return next;
  }

  const canDrill = state => !state.injured && (camps.includes(state.story.hsWeek) || state.story.hsWeek >= 4 &&
    state.story.hsWeek - (state.story.lastDrill || 0) >= 4);
  const canPractice = state => !state.injured && !fixture(state) && (state.story.extra?.[grade(state.story.hsWeek)] || 0) < 2;

  function drillRank(id, score, bingos = 0) {
    const levels = id === mini.batting ? [900,650,400] : [950,700,450];
    const level = levels.findIndex((min,index) => score >= min && (id !== mini.pitching || index !== 0 || bingos >= 2));
    return 'SABC'[level < 0 ? 3 : level];
  }

  function drillResult(state, score, data, Career, detail = {}) {
    if (state.story.stage !== 'drill' || !Number.isFinite(score)) throw new Error('No active drill');
    const next = structuredClone(state), story = next.story;
    const id = story.drill;
    const rank = drillRank(id,score,detail.bingos);
    const index = 'SABC'.indexOf(rank);
    const primary = [48,34,22,12][index], secondary=[36,24,14,0][index];
    const xp = id === mini.batting ? { contact: primary, power: secondary } :
      id === mini.pitching ? { control: primary, stuff: secondary } : { speed: primary, field: secondary, stamina: secondary / 2 };
    story.minigames ||= {};
    story.minigames[id] = Math.max(story.minigames[id] || 0, score);
    story.drill = null;
    story.drillResult = { id, score, rank };
    applyReward(next, data, Career, { xp, fatigue: rank === 'C' ? 8 : 4,
      skillHint: rank === 'S' ? [id === mini.batting ? 'contact_craft' : id === mini.pitching ? 'pinpoint_command' : 'base_burner'] : [] },
    rank + '등급 · ' + score + '점');
    openNext(next, data);
    return next;
  }

  const routines = [
    { name: '불펜 피칭 점검', xp: { control:22, stuff:18 }, fatigue:6, boost:{control:6} },
    { name: '상대 타선 영상 분석', xp:{stuff:16}, fatigue:-4, boost:{stuff:6}, skillHint:['full_count_nerve'] },
    { name: '선배·트레이너 케어', fatigue:-18, mood:8 }
  ];
  function nonStart(state, data, Career) {
    return state.story.act === 'pro' && state.season === 1 && role(state) === 'pitcher' &&
      !state.injured && state.story.routineWeek !== state.week && !Career.playsFixture(state, Career.fixtures(state, data).featured);
  }
  function routine(state, index, data, Career) {
    const plan = routines[index];
    const pro = state.story.act === 'pro';
    if (!plan || (pro ? !nonStart(state, data, Career) : state.story.stage !== 'routine')) throw new RangeError('Unknown routine');
    const next = structuredClone(state), story = next.story;
    applyReward(next, data, Career, plan, plan.name);
    story.nextBoost ||= {};
    Object.assign(story.nextBoost, plan.boost);
    const followUps = [[4,9],[5,8],[6,7]][index];
    const event = followUps.map(number => eventById(data, 'ev_train_' + String(number).padStart(2,'0')))
      .find(item => !story.seen.includes(item.id) && available(next,item.condition));
    if (pro) {
      story.routineWeek = next.week;
      next.event = event?.id || null;
      next.phase = event ? 'event' : 'match';
    } else if (event) enterEvent(next,event.id,'week');
    else openNext(next, data);
    return next;
  }

  function finishHighWeek(state, data) {
    const story = state.story;
    story.stage = 'review';
    state.injured = Boolean(story.recoverNext);
    story.recoverNext = false;
    story.heldOut = false;
    state.fatigue = bounded(state.fatigue - 6);
  }

  function advance(state, data, Career) {
    if (state.story.stage !== 'review') throw new Error('Finish the current week');
    const next = structuredClone(state), story = next.story;
    const week = story.hsWeek;
    const level = Math.min(18, 1 + Math.floor(week * .47));
    Career.gainXP(next, Math.max(0, maxSkills(data, level) - next.xp), data);
    if ([7,14,21,28,35].includes(week) && next.known.length < 6) {
      const all = [...Object.keys(story.hints || {}), ...data.skills.filter(skill => skill.unlock?.level <= next.level && skill.kind !== 'passive').map(skill => skill.id),
        ...data.skills.filter(skill => skill.unlock?.level <= next.level).map(skill => skill.id)];
      const learned = skillsFor(next, data, all).find(skill => !next.known.includes(skill.id));
      if (learned) { Career.learn(next, learned); next.cutin = null; next.offer = []; }
    }
    syncSkills(next);
    story.hsWeek++;
    next.growth.push({ week, level: next.level, stats: { ...next.player.stats } });
    prepareWeek(next, data);
    return next;
  }

  const positions = ['C','1B','2B','3B','SS','LF','CF','RF','DH'];
  const surnames = ['김','박','윤','서','한','권','최','남','정'];
  const given = ['준혁','동주','태건','정민','찬기','석현','진호','민준','태은'];
  function createHsOpponent(id, tier, seed, rivalRole) {
    const random = Sim.seededRandom(seed);
    const measure = base => Math.round(base + tier * 5 + random() * 11);
    const make = (position, index) => ({
      id: id + '-' + position, name: surnames[index % 9] + given[(index + tier) % 9], role: position === 'P' ? 'pitcher' : 'batter',
      team: id, pos: position, bats: 'R', throws: 'R', skills: [],
      stats: position === 'P' ? { velo: 125 + tier * 5, control: measure(39), stamina: measure(40), stuff: measure(39) } :
        { contact: measure(39), power: measure(36), eye: measure(38), speed: measure(43),
          field: measure(40), arm: measure(42), stamina: measure(42) }
    });
    const lineup = positions.map(make), pitcher = make('P', 7);
    pitcher.pitches = [{type:'FB',lv:3},{type:'SL',lv:3},{type:'CH',lv:2}];
    if (id === 'taesan') {
      const rival = rivalRole === 'pitcher' ? pitcher : lineup[3];
      rival.name = '류건우';
      rival.skills = ['rival_spark'];
      for (const key of Object.keys(rival.stats)) rival.stats[key] += key === 'velo' ? 4 : 7;
    }
    return { id, name: schools[id], short: schools[id], colors: id === 'bluecloud' ? ['#145d88','#71d5ff'] : ['#943f46','#ffc0b5'],
      lineup, pitcher };
  }

  function prepare(state, data) {
    const match = state.story.match;
    if (match) return match;
    const field = fixture(state);
    const tier = grade(field.week);
    const team = createHsOpponent('bluecloud', tier, state.seed + 11, role(state));
    const opponent = createHsOpponent(field.away, tier + Number(Boolean(field.tournament)) - Number(field.consolation), state.seed + field.week, role(state));
    if (!state.story.heldOut && !state.injured) {
      const stats = { ...state.player.stats };
      for (const [key, value] of Object.entries(state.story.nextBoost || {})) if (Object.hasOwn(stats, key)) stats[key] += value;
      const player = { ...state.player, stats, skills: [state.slots.special, ...state.slots.passive].filter(Boolean) };
      if (role(state) === 'pitcher') team.pitcher = player;
      else team.lineup[2] = player;
    }
    return League.createMatch(field, { [team.id]: team, [opponent.id]: opponent }, state.seed + field.week * 31, 5);
  }

  function featured(state, match) {
    const context = League.context(match);
    if (role(state) === 'pitcher') return context.pitcher.id === state.player.id && match.manualPlays < (match.fixture.week === 3 ? 7 : 12) &&
      (context.game.inning >= 3 || context.game.bases[1] || context.game.strikes === 2);
    return context.batter.id === state.player.id && match.manualPA < (match.fixture.week === 3 ? 2 : 4);
  }

  function finishGame(state, result, data, Career) {
    if (state.story.stage !== 'match' || result.id !== fixture(state)?.id) throw new Error('Unexpected high school result');
    const next = structuredClone(state), story = next.story, field = fixture(state), won = result.homeRuns > result.awayRuns;
    story.hsRecord.results.push({ ...field, won, homeRuns: result.homeRuns, awayRuns: result.awayRuns });
    story.hsRecord.box = League.addBox(story.hsRecord.box, result.box);
    if (field.tournament && !field.consolation) {
      const final = field.round === field.total;
      story.hsRecord.best = Math.max(story.hsRecord.best, won && final ? (field.week >= 30 ? 100 : 80) :
        Math.min(final ? 80 : 60, 25 + field.round * 15));
      if (final && won) {
        story.hsRecord.championships++;
        story.flags.flag_national_champ = true;
      }
    }
    if (line(state, result)) {
      story.nextBoost = {};
      story.scout = bounded(story.scout + (won ? 4 : 2) + Math.min(4, line(state, result).hits + line(state, result).strikeouts));
    }
    applyReward(next, data, Career, { allXp: won ? 11 : 15, fatigue: won ? 8 : 5, mood: won ? 6 : -2 },
      field.title + ' · ' + (won ? '승리' : '경기 종료'));
    story.match = null;
    finishHighWeek(next, data);
    return next;
  }

  function runDraft(state, data) {
    const story = state.story, random = rng(state, 'draft'), stats = state.player.stats;
    const ratings = role(state) === 'pitcher' ? [(stats.velo - 112) * 2, stats.control, stats.stuff, stats.stamina] :
      [stats.contact,stats.power,stats.eye,stats.speed,stats.field];
    const visibility = Math.min(1, .08 + (story.exposure || 0) * .05);
    const scout = bounded(story.scout * visibility + story.bonds.npc_scout * .13);
    const score = Math.round(scout * .45 + ratings.reduce((a,b) => a+b,0) / ratings.length * .3 + story.hsRecord.best * .25);
    const round = score >= 72 ? 1 : score >= 65 ? 2 : score >= 58 ? 3 : score >= 50 ? 4 : score >= 42 ? 5 : 6;
    const shuffled = data.teams.map(team => [random(),team.id]).sort((a,b)=>a[0]-b[0]).map(([,team])=>team);
    const preferred = story.preference;
    const favored = preferred && (story.flags.flag_pref_team || score >= 85 || random() < .75);
    if (favored && shuffled.includes(preferred)) shuffled.unshift(...shuffled.splice(shuffled.indexOf(preferred),1));
    const pick = score >= 85 ? 1 + Math.floor(random() * 3) : round === 1 ? 4 + Math.floor(random() * 7) : 1 + Math.floor(random() * 10);
    const selected = shuffled.shift();
    shuffled.splice(pick - 1, 0, selected);
    return { score, round, pick, clubs: [selected], order: shuffled,
      money: score >= 85 ? 1200 : round === 1 ? 850 : round <= 3 ? 500 : round <= 5 ? 300 : 150 };
  }

  function draftClub(draft) {
    // Older saves already put the intended club first in their offer list.
    return draft.clubs[0];
  }

  function draftOrder(draft) {
    const selected = draftClub(draft);
    const order = draft.order.filter(id => id !== selected);
    order.splice(draft.pick - 1, 0, selected);
    return order;
  }

  function revealDraft(state, id) {
    if (state.story.stage !== 'draft' || id !== draftClub(state.story.draft)) throw new Error('Unknown draft offer');
    const next = structuredClone(state);
    next.story.draft.teamId = id;
    enterEvent(next, 'ev_main_24', 'draft');
    return next;
  }

  function sign(state, data, Career) {
    if (state.story.stage !== 'sign') throw new Error('No contract to sign');
    const next = structuredClone(state), story = next.story;
    const draft = story.draft;
    story.act = 'pro';
    story.stage = null;
    next.player.team = draft.teamId;
    next.week = 1;
    next.phase = 'training';
    next.money += draft.money;
    story.callupWeek = draft.round === 1 ? 1 : 2;
    if (story.flags.flag_rival_promise || story.flags.flag_rival_same_team) {
      draft.rivalTeamId = story.flags.flag_rival_promise === 'same' || story.flags.flag_rival_same_team ? draft.teamId :
        draft.order.find(team => team !== draft.teamId);
    }
    next.injured = false;
    next.fatigue = Math.min(next.fatigue, 25);
    next.growth = [{ week:0, level:next.level, stats:{...next.player.stats} }];
    next.points = 0;
    next.skillCredits = 0;
    next.offer = [];
    if (draft.round === 6) { Career.learn(next, data.skills.find(skill => skill.id === 'underdog_fire')); next.cutin = null; }
    syncSkills(next);
    return next;
  }

  function endingCandidates(state, data) {
    if (state.phase !== 'season') return [];
    const story = state.story, player = state.player;
    const regular = state.records[player.id] || {};
    const post = state.postseasonRecords[player.id];
    const honors = state.awards.mvp?.id === player.id || state.awards.rookie?.id === player.id || state.bracket.champion === player.team;
    const has = entries => Object.entries(entries || {}).every(([id, n]) => story.chains[id] >= n);
    return data.storyEndings.filter(({ requires:r }) => {
      if (r.draftRound && (story.draft.round !== r.draftRound || !honors)) return false;
      const average = regular.pa >= state.gamesPerTeam * 3.1 && regular.hits / (regular.ab || 1) >= r.avgMin;
      if (r.draftRoundMin && (story.draft.round < r.draftRoundMin || !(average || regular.wins >= r.winsMin ||
        regular.saves >= r.savesMin || post && (post.hits >= 3 || post.outs >= 15)))) return false;
      if (r.flagsAny && !r.flagsAny.some(flag => story.flags[flag]) || r.flagsAll && !r.flagsAll.every(flag => story.flags[flag])) return false;
      if (r.chainsAny && !Object.entries(r.chainsAny).some(([id,n]) => story.chains[id] >= n)) return false;
      return has(r.chains) && (!r.levelMin || state.level >= r.levelMin) && (!r.roleBond || story.bonds[r.roleBond] >= r.minBond);
    });
  }

  function end(state, id, data) {
    const ending = endingCandidates(state, data).find(item => item.id === id);
    if (!ending || state.story.ending) throw new RangeError('Ending unavailable');
    const next = structuredClone(state);
    next.story.ending = { id, title: ending.title, badge: ending.badge,
      variant: id === 'end_rival_destiny' && (next.story.flags.flag_rival_promise || 'versus') };
    next.story.act = 'epilogue';
    next.story.flags.flag_story_complete = true;
    return next;
  }

  return { WEEKS, mini, schools, schedules, camps, grade, localWeek, seasonTag, eventById, available, fixture,
    create, rollWeekSlots, outingChoices, doAction, choices, choiceStates, choose, continueEvent, canDrill, canPractice, drillRank, drillResult, routines, nonStart,
    routine, advance, prepare, featured, finishGame, draftClub, draftOrder, revealDraft, sign, endingCandidates, end, createHsOpponent,
    trainingPreview, highSchoolSkills, learnHighSchool, weekGains };
});
