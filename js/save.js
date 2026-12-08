(function () {
  'use strict';
  const defaults = { volume: 0.55, speed: 1, difficulty: 'normal' };
  const prefix = 'magu-league:v1:';

  function read(key) {
    try {
      return JSON.parse(localStorage.getItem(prefix + key));
    } catch {
      return null;
    }
  }

  function write(key, value) {
    try {
      localStorage.setItem(prefix + key, JSON.stringify(value));
      return true;
    } catch {
      return false;
    }
  }

  function settings(value) {
    const level = (number, fallback) => Number.isFinite(number) ? Math.max(0, Math.min(1, number)) : fallback;
    return {
      volume: level(value?.volume, defaults.volume),
      voice: level(value?.voice, 0.72),
      crowd: level(value?.crowd, 0.45),
      music: level(value?.music, 0.56),
      speed: [0.8, 1, 1.25].includes(value?.speed) ? value.speed : defaults.speed,
      difficulty: ['easy', 'normal', 'hard'].includes(value?.difficulty) ? value.difficulty : defaults.difficulty,
      battingControl: value?.battingControl === 'aim' ? 'aim' : 'simple',
      autoDelivery: value?.autoDelivery !== false,
      cursorAssist: value?.cursorAssist === true,
      pathAssist: value?.pathAssist === true,
      meterAssist: value?.meterAssist === true,
      ...(['full', 'short', 'off'].includes(value?.cutMode) ? { cutMode: value.cutMode } : {}),
      ...(value?.introMode && ['auto', 'full', 'quick', 'off'].includes(value.introMode) ? { introMode: value.introMode } : {}),
      ...(value?.fieldMode && ['default', 'auto', 'assist', 'assistThrow', 'manual'].includes(value.fieldMode) ? { fieldMode: value.fieldMode } : {}),
      ...(value?.runMode && ['default', 'auto', 'advance', 'manual'].includes(value.runMode) ? { runMode: value.runMode } : {}),
      keyLimit: Number.isInteger(value?.keyLimit) && value.keyLimit >= 0 && value.keyLimit <= 5 ? value.keyLimit : 3
    };
  }

  function slotKey(mode, slot) {
    if (!['career', 'manager', 'quick'].includes(mode) || ![1, 2, 3].includes(slot)) {
      throw new RangeError('Invalid save slot');
    }
    return mode + ':' + slot;
  }

  const object = value => Boolean(value && typeof value === 'object' && !Array.isArray(value));
  const validMatch = match => object(match) && object(match.state) && Array.isArray(match.teams) &&
    match.teams.length === 2 && Array.isArray(match.order) && object(match.fixture) && object(match.box);

  const readObject = key => {
    const value = read(key);
    return object(value) ? value : {};
  };

  const validSeries = series => object(series) && Array.isArray(series.games) && Array.isArray(series.teams) &&
    object(series.state) && Array.isArray(series.state.wins);

  const validBracket = bracket => object(bracket) && Array.isArray(bracket.formats) && bracket.formats.every(object) &&
    Array.isArray(bracket.history) && bracket.history.every(validSeries) && Array.isArray(bracket.seeds);
  const completeBracket = bracket => validBracket(bracket) && typeof bracket.champion === 'string' &&
    (!window.DATA?.teams || window.DATA.teams.some(team => team.id === bracket.champion));
  const validAwards = awards => object(awards) && Array.isArray(awards.gloves) && awards.gloves.every(object);
  const validStats = stats => object(stats) && Object.keys(stats).length > 0 && Object.values(stats).every(Number.isFinite);
  const validGrowthEntry = (entry, stats) => object(entry) && validStats(entry.stats) &&
    Object.keys(stats).every(key => Number.isFinite(entry.stats[key]));
  const validGrowth = (growth, stats) => Array.isArray(growth) && growth.length > 0 &&
    growth.every(entry => validGrowthEntry(entry, stats));
  const validReport = report => object(report) && object(report.gains) && object(report.trainingXP) &&
    Array.isArray(report.levels) && Number.isFinite(report.xp);

  function validCareerPhase(value) {
    if (value.phase === 'event') {
      return typeof value.event === 'string' && value.event.length > 0 &&
        (!window.DATA?.events || window.DATA.events.some(event => event.id === value.event) ||
          (value.story?.act === 'pro' && window.DATA.storyEvents?.some(event => event.id === value.event)));
    }
    if (value.phase === 'playoffs') return validBracket(value.bracket) && validSeries(value.bracket.current);
    if (value.phase === 'season') return completeBracket(value.bracket) && validAwards(value.awards);
    return true;
  }

  function normalizeSlot(mode, value) {
    if (!object(value)) return value;
    if (mode === 'career') {
      if (!Number.isFinite(value.points)) value.points = 0;
      if (!Number.isFinite(value.skillCredits)) value.skillCredits = 0;
      if (object(value.story)) {
        if (!object(value.story.hints)) value.story.hints = {};
        if (!object(value.story.nextBoost)) value.story.nextBoost = {};
        if (!object(value.story.extra)) value.story.extra = {};
        if (!object(value.story.minigames)) value.story.minigames = {};
        if (!Array.isArray(value.story.log)) value.story.log = [];
        if (typeof value.story.preference !== 'string') value.story.preference = '';
        if (!Number.isFinite(value.story.exposure)) value.story.exposure = 0;
      }
    }
    return value;
  }

  function validStory(value) {
    if (!value.story) return value.mode !== 'story';
    const story = value.story;
    return value.mode === 'story' && ['hs', 'draft', 'pro', 'epilogue'].includes(story.act) &&
      Number.isInteger(story.hsWeek) && story.hsWeek >= 1 && story.hsWeek <= 36 &&
      ['bonds','chains','flags','hints','hsRecord','nextBoost','extra','minigames'].every(key => object(story[key])) &&
      Array.isArray(story.hsRecord.results) && Array.isArray(story.seen) && Array.isArray(story.queue) &&
      Array.isArray(story.facility) && story.facility.length === 5 &&
      (!story.match || validMatch(story.match)) &&
      (story.act !== 'hs' || ['hub','event','reply','match','review','routine','drill'].includes(story.stage)) &&
      (story.act === 'hs' || object(story.draft));
  }

  const managerOffseason = ['off_retire', 'off_fa', 'off_draft', 'off_camp'];
  const knownVersion = (mode, value) => value.version === 1 || (mode === 'manager' && value.version === 2);

  function validManagerPhase(value) {
    if (value.version === 2 && (!object(value.dynasty) || !object(value.dynasty.clubs?.[value.team]) ||
        !Array.isArray(value.dynasty.leagueHistory) || !object(value.dynasty.careerArchive))) return false;
    if (managerOffseason.includes(value.phase)) return value.version === 2 && object(value.dynasty.offseason) &&
      completeBracket(value.bracket) && validAwards(value.awards);
    if (value.phase === 'postseason') return validBracket(value.bracket) && validSeries(value.bracket.current);
    if (value.phase === 'summary') return completeBracket(value.bracket) && validAwards(value.awards);
    return true;
  }

  const validLegend = record => object(record) && typeof record.id === 'string' &&
    Number.isInteger(record.level) && record.level > 0 && object(record.player) &&
    typeof record.player.name === 'string' && validStats(record.player.stats);

  function legendRecords() {
    const records = read('career:legends');
    return Array.isArray(records) ? records : [];
  }

  function loadLegends() {
    return legendRecords().filter(validLegend);
  }

  function validSlot(mode, value) {
    const arrays = mode === 'career' ? ['results', 'known', 'offer', 'history', 'seen', 'eventUnlocks'] :
      ['results', 'history', 'news'];
    const objects = mode === 'career' ? ['player', 'slots', 'records', 'statXp', 'postseasonRecords', 'finalRecords'] :
      ['players', 'orders', 'adjustments', 'records', 'postRecords', 'finalRecords'];
    const common = arrays.every(field => Array.isArray(value[field])) && objects.every(field => object(value[field])) &&
      Number.isInteger(value.season) && Number.isInteger(value.seed);
    if (!common) return false;
    if (mode === 'career') {
      return typeof value.player.name === 'string' && validStats(value.player.stats) &&
        typeof value.player.team === 'string' && Array.isArray(value.slots.passive) &&
        Number.isInteger(value.week) && ['training', 'event', 'match', 'review', 'playoffs', 'season', 'story_reply'].includes(value.phase) &&
        validReport(value.report) && validGrowth(value.growth, value.player.stats) && validCareerPhase(value) && validStory(value) &&
        (!value.match || validMatch(value.match));
    }
    return typeof value.team === 'string' && object(value.orders[value.team]) && Number.isFinite(value.funds) &&
      [18, 36, 72].includes(value.games) && ['regular', 'postseason', 'summary', ...managerOffseason].includes(value.phase) &&
      validManagerPhase(value) &&
      (!value.live || validMatch(value.live.match) && Array.isArray(value.live.log) && Array.isArray(value.live.cards));
  }

  function openSlot(mode, slot) {
    const key = slotKey(mode, slot);
    let raw;
    try {
      raw = localStorage.getItem(prefix + key);
      if (raw == null) return { key, raw, status: 'empty' };
      const value = JSON.parse(raw);
      if (!object(value) || !Number.isInteger(value.version)) return { key, raw, status: 'damaged' };
      if (!knownVersion(mode, value)) return { key, raw, status: 'unsupported' };
      normalizeSlot(mode, value);
      return validSlot(mode, value) ? { key, raw, status: 'ready', value } : { key, raw, status: 'damaged' };
    } catch {
      return { key, raw, status: raw === undefined ? 'unavailable' : 'damaged' };
    }
  }

  function saveProgress(session, value) {
    if (!['empty', 'ready'].includes(session.status)) return session.status;
    try {
      if (localStorage.getItem(prefix + session.key) !== session.raw) return 'conflict';
      const { savedAt: previousStamp, ...progress } = value;
      const content = JSON.stringify(progress);
      if (session.content === undefined && session.raw != null) {
        const { savedAt, ...saved } = JSON.parse(session.raw);
        session.content = JSON.stringify(saved);
      }
      if (content === session.content) return '';
      const stamp = Math.max(Date.now(), (session.savedAt || session.value?.savedAt || 0) + 1);
      const raw = JSON.stringify({ ...progress, savedAt: stamp });
      localStorage.setItem(prefix + session.key, raw);
      session.raw = raw;
      session.content = content;
      session.savedAt = stamp;
      session.status = 'ready';
      return '';
    } catch {
      return 'unavailable';
    }
  }

  function deleteSlot(session) {
    try {
      if (localStorage.getItem(prefix + session.key) !== session.raw) return 'conflict';
      localStorage.removeItem(prefix + session.key);
      return '';
    } catch {
      return 'unavailable';
    }
  }

  function recoverSlot(session) {
    if (session.status !== 'damaged') return session.status;
    try {
      if (localStorage.getItem(prefix + session.key) !== session.raw) return 'conflict';
    } catch {
      return 'unavailable';
    }
    const mode = session.key.split(':')[0];
    let value;
    try {
      value = JSON.parse(session.raw);
      if (!object(value) || !knownVersion(mode, value)) return 'unrecoverable';
      normalizeSlot(mode, value);
      if (mode === 'career') {
        const report = object(value.report) ? value.report : {};
        value.report = { ...report, gains: object(report.gains) ? report.gains : {},
          trainingXP: object(report.trainingXP) ? report.trainingXP : {},
          levels: Array.isArray(report.levels) ? report.levels : [],
          xp: Number.isFinite(report.xp) ? report.xp : 0 };
        const stats = value.player?.stats;
        if (validStats(stats) && !validGrowth(value.growth, stats)) {
          const intact = Array.isArray(value.growth) ? value.growth.filter(entry => object(entry) && validStats(entry.stats)) : [];
          value.growth = intact.length ? intact.map(entry => ({ ...entry, stats: { ...stats, ...entry.stats } })) :
            [{ week: value.week, level: value.level, stats: { ...stats } }];
        }
      }
      if (['season', 'summary', ...managerOffseason].includes(value.phase) && completeBracket(value.bracket) && !validAwards(value.awards) &&
          object(value.records) && object(value.finalRecords) && window.League) {
        value.awards = window.League.awards(value.records, value.finalRecords, value.bracket.champion);
      }
      if (!validSlot(mode, value)) return 'unrecoverable';
    } catch {
      return 'unrecoverable';
    }
    return saveProgress({ ...session, status: 'ready' }, value);
  }

  function downloadSlot(session) {
    const link = window.document.createElement('a');
    const url = URL.createObjectURL(new Blob([session.raw], { type: 'application/json' }));
    link.href = url;
    link.download = 'magu-' + session.key.replace(':', '-') + '-backup.json';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  const messages = {
    conflict: '다른 탭에서 저장 슬롯이 바뀌었습니다. 슬롯 선택에서 최신 저장을 다시 여세요.',
    unavailable: '저장 공간을 사용할 수 없습니다.',
    unsupported: '다른 버전의 저장 데이터입니다.',
    damaged: '손상된 저장',
    unrecoverable: '자동 복구에 필요한 데이터가 없습니다. 원본을 내려받거나 슬롯을 삭제할 수 있습니다.',
    recovered: '저장 슬롯을 복구했습니다.'
  };
  function notify(error) {
    const document = window.document;
    const settingsOpen = document?.getElementById('settings')?.open;
    for (const id of ['save-notice', 'settings-save-notice']) {
      const notice = document?.getElementById(id);
      if (!notice) continue;
      const text = (id === 'settings-save-notice') === Boolean(settingsOpen) ? messages[error] || '' : '';
      notice.textContent = text;
      notice.hidden = !text;
    }
    return messages[error] || '';
  }

  function practiceBest(stage, score) {
    const key = 'practice:best';
    const scores = readObject(key);
    const previous = Object.hasOwn(scores, stage) && Number.isInteger(scores[stage]) && scores[stage] >= 0 ? scores[stage] : 0;
    if (!Number.isInteger(score) || score <= previous) return previous;
    return write(key, { ...scores, [stage]: score }) ? score : previous;
  }

  function applyClubTheme(teamId) {
    if (typeof document === 'undefined' || !document.documentElement) return;
    const rootEl = document.documentElement;
    const teams = (typeof window !== 'undefined' && window.DATA && window.DATA.teams) || [];
    const team = teamId ? teams.find(t => t.id === teamId) : null;
    if (team && Array.isArray(team.colors) && team.colors.length >= 2) {
      rootEl.dataset.clubTheme = team.id;
      rootEl.style.setProperty('--club-theme-a', team.colors[0]);
      rootEl.style.setProperty('--club-theme-b', team.colors[1]);
    } else {
      delete rootEl.dataset.clubTheme;
      rootEl.style.removeProperty('--club-theme-a');
      rootEl.style.removeProperty('--club-theme-b');
    }
  }

  function loadDaily() {
    if (typeof window !== 'undefined' && window.Daily) return window.Daily.load();
    return readObject('daily');
  }

  function saveDaily(value) {
    if (typeof window !== 'undefined' && window.Daily) return window.Daily.save(value);
    return write('daily', value);
  }

  function loadAlbum() {
    const state = (typeof window !== 'undefined' && window.Album) ? window.Album.load() : readObject('album');
    if (state && state.activeTheme) applyClubTheme(state.activeTheme);
    return state;
  }

  function saveAlbum(value) {
    const ok = (typeof window !== 'undefined' && window.Album) ? window.Album.save(value) : write('album', value);
    if (ok && value) applyClubTheme(value.activeTheme || null);
    return ok;
  }

  window.GameSave = {
    practiceBest,
    loadDaily,
    saveDaily,
    loadAlbum,
    saveAlbum,
    applyClubTheme,
    loadChallenges() {
      try {
        const save = JSON.parse(localStorage.getItem('magu_challenges_v1'));
        return object(save) ? save : {};
      } catch { return {}; }
    },
    saveChallenge(id, result) {
      const records = this.loadChallenges();
      if (!result.cleared || (typeof id === 'string' && id.startsWith('daily_'))) return records;
      const last = records[id] || {};
      records[id] = { cleared:true, stars:Math.max(last.stars || 0,result.stars),
        bestScore:Math.max(last.bestScore || 0,result.bestScore) };
      try { localStorage.setItem('magu_challenges_v1', JSON.stringify(records)); } catch {}
      return records;
    },
    loadDerby: () => readObject('derby:best'),
    saveDerby: value => write('derby:best', value),
    openSlot, normalizeSlot, saveProgress, deleteSlot, recoverSlot, downloadSlot, notify, messages,
    loadLiveCoach: () => read('live:coach') === true,
    saveLiveCoach: () => write('live:coach', true),
    loadFieldIntro: () => read('field:intro') === true,
    saveFieldIntro: () => write('field:intro', true),
    loadQuickSkillIntro: () => read('quick:skill-intro') === true,
    saveQuickSkillIntro: () => write('quick:skill-intro', true),
    loadBroadcastIntro: () => read('broadcast:intro') === true,
    saveBroadcastIntro: () => write('broadcast:intro', true),
    loadStoryChoices: () => readObject('story:choices'),
    recordStoryChoice(entry) {
      const choices = this.loadStoryChoices();
      const key = entry.event + ':' + entry.index;
      if (JSON.stringify(choices[key]) !== JSON.stringify(entry)) {
        choices[key] = entry;
        write('story:choices', choices);
      }
    },
    loadAlbumPreviewSeen: () => read('album:preview') === true,
    saveAlbumPreviewSeen: () => write('album:preview', true),
    loadStoryMemoir() {
      const src = readObject('story:memoir');
      return {
        events: object(src.events) ? src.events : {},
        chains: object(src.chains) ? src.chains : {},
        endings: Array.isArray(src.endings) ? [...new Set(src.endings.filter(id => typeof id === 'string'))] : []
      };
    },
    saveStoryMemoir(value) {
      const src = object(value) ? value : {};
      return write('story:memoir', {
        events: object(src.events) ? src.events : {},
        chains: object(src.chains) ? src.chains : {},
        endings: Array.isArray(src.endings) ? [...new Set(src.endings.filter(id => typeof id === 'string'))] : []
      });
    },
    recordStoryMemoir(patch) {
      const cur = this.loadStoryMemoir();
      let changed = false;
      if (patch?.eventId && typeof patch.eventId === 'string') {
        const prev = object(cur.events[patch.eventId]) ? cur.events[patch.eventId] : null;
        if (!prev || patch.increment) {
          cur.events[patch.eventId] = {
            seenAt: prev?.seenAt || Date.now(),
            count: (Number.isInteger(prev?.count) ? prev.count : 0) + 1,
            week: patch.week ?? prev?.week ?? 1,
            act: patch.act ?? prev?.act ?? 'hs'
          };
          changed = true;
        }
      }
      if (Array.isArray(patch?.seen)) {
        for (const id of patch.seen) {
          if (typeof id === 'string' && !object(cur.events[id])) {
            cur.events[id] = { seenAt: Date.now(), count: 1, week: 1, act: 'hs' };
            changed = true;
          }
        }
      }
      if (object(patch?.chains)) {
        for (const [id, step] of Object.entries(patch.chains)) {
          if (Number.isInteger(step) && step > (cur.chains[id] || 0)) {
            cur.chains[id] = step;
            changed = true;
          }
        }
      }
      if (typeof patch?.endingId === 'string' && patch.endingId && !cur.endings.includes(patch.endingId)) {
        cur.endings.push(patch.endingId);
        changed = true;
      }
      if (changed) this.saveStoryMemoir(cur);
      return cur;
    },
    loadTips: () => readObject('onboarding:tips'),
    markTip: id => write('onboarding:tips', { ...readObject('onboarding:tips'), [id]: true }),
    resetTips: () => {
      write('live:coach', false);
      write('onboarding:tips', {});
      write('field:intro', false);
      write('quick:skill-intro', false);
      write('broadcast:intro', false);
      return true;
    },
    loadStadiumRecords: () => readObject('stadium:records'),
    recordStadium(id, { attendance = 0, homeRun = 0 } = {}) {
      const records = readObject('stadium:records');
      const prior = records[id];
      const next = { attendance: Math.max(prior?.attendance || 0, attendance), homeRun: Math.max(prior?.homeRun || 0, homeRun) };
      if (next.attendance !== prior?.attendance || next.homeRun !== prior?.homeRun) write('stadium:records', { ...records, [id]: next });
    },
    loadAchievements: () => readObject('achievements'),
    saveAchievements: value => write('achievements', { ...readObject('achievements'), ...value }),
    loadSettings: () => settings(read('settings')),
    saveSettings: value => write('settings', settings(value)),
    loadSlot: (mode, slot) => read(slotKey(mode, slot)),
    saveSlot: (mode, slot, value) => write(slotKey(mode, slot), value),
    loadRosterEdits: () => readObject('roster:edits'),
    saveRosterEdits: value => write('roster:edits', value),
    loadLegends,
    saveLegend(value) {
      if (!validLegend(value)) return false;
      return write('career:legends', [value, ...legendRecords().filter(record => record?.id !== value.id)]);
    }
  };
})();
