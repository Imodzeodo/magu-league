(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  // P8-05: 실제 터치 입력이 들어오면 키보드 배지 숨김(미디어 쿼리를 못 잡는 기기 대비), 마우스로 돌아오면 다시 표시
  window.addEventListener('pointerdown', event => {
    document.documentElement.classList.toggle('touch-input', event.pointerType === 'touch');
  }, { capture: true, passive: true });
  if (navigator.maxTouchPoints > 0 && !matchMedia('(hover: hover)').matches) document.documentElement.classList.add('touch-input');
  const data = window.DATA || {};
  const params = new URLSearchParams(location.search);
  const debug = params.get('debug') === '1';
  const debugCuts = debug && params.get('cuts') === '1';
  const liveControls = !debug || params.get('controls') === '1';
  const debugSeed = /^\d{1,10}$/.test(params.get('seed') || '') ? Number(params.get('seed')) >>> 0 : 20261204;
  const fallback = [
    ['star', '서울 유니콘스', '유니콘스', '#8b5cf6', '#f472b6', 'speed'],
    ['knight', '서울 나이츠', '나이츠', '#2d4c92', '#eef4ff', 'balance'],
    ['wolf', '서울 울브스', '울브스', '#912d6a', '#cad1e1', 'pitching'],
    ['gull', '인천 시걸스', '시걸스', '#178586', '#f2fbf9', 'power'],
    ['rocket', '수원 로켓츠', '로켓츠', '#383944', '#ff514e', 'power'],
    ['thunder', '대전 호크스', '호크스', '#dfae37', '#252337', 'pitching'],
    ['forest', '대구 그리즐리즈', '그리즐리즈', '#36834d', '#a88254', 'balance'],
    ['flame', '광주 피닉스', '피닉스', '#ec5239', '#ffe275', 'power'],
    ['wave', '부산 샤크스', '샤크스', '#097bc2', '#7cdeff', 'speed'],
    ['iron', '창원 골렘즈', '골렘즈', '#71809a', '#ff9b48', 'balance']
  ].map(([id, name, short, color, light, style]) => ({
    id, name, short, colors: [color, light], style, logo: 'img/teams/' + id + '.png'
  }));
  const teams = Array.isArray(data.teams) && data.teams.length >= 2 ? data.teams : fallback;
  const catalog = data.skills || [];
  const pitchName = type => data.pitchTypes?.[type]?.name || Sim.PITCHES[type]?.name || type;
  const difficulties = { easy: 1, normal: 0, hard: -1 };

  const commentary = {
    ball: ['존 바깥으로 빠졌습니다.', '타자가 공을 골라냅니다.', '포수 미트가 바깥으로 흐릅니다.', '유인구에 방망이가 따라 나오지 않습니다.'],
    strike: ['스트라이크를 잡습니다.', '타자가 바라본 공이 존 안에 들어갑니다.', '미트에 꽂히는 스트라이크!', '심판의 오른손이 올라갑니다.'],
    swingMiss: ['방망이가 허공을 가릅니다.', '타이밍이 어긋났습니다.', '공이 배트를 스치듯 지나갑니다.', '투수가 헛스윙을 이끌어냅니다.'],
    foul: ['라인 밖으로 벗어납니다.', '배트 끝에 걸린 파울입니다.', '타자가 공을 걷어냅니다.', '관중석 쪽으로 넘어가는 파울입니다.'],
    walk: ['타자가 걸어서 1루에 나갑니다.', '공 네 개를 골라냈습니다.', '볼넷으로 주자가 나갑니다.', '승부가 길어졌고 타자가 웃습니다.'],
    strikeout: ['세 번째 스트라이크, 삼진입니다!', '투수가 삼진으로 승부를 끝냅니다.', '타자는 더그아웃으로 돌아갑니다.', '미트가 울리고 삼진이 선언됩니다.'],
    groundOut: ['땅볼을 잡아 1루로 던집니다.', '내야수가 타구를 처리합니다.', '낮게 깔린 타구, 1루에서 아웃입니다.', '수비가 빠르게 송구합니다.'],
    flyOut: ['수비수가 낙구 지점에 들어갑니다.', '뜬공을 잡았습니다.', '높이 뜬 공이 글러브에 들어갑니다.', '외야 위로 뜬 타구를 잡아냅니다.'],
    doublePlay: ['아웃 두 개를 한 번에 잡습니다!', '내야에서 깔끔한 병살 플레이!', '2루를 찍고 1루까지 연결합니다.', '병살타로 주자와 타자를 모두 잡습니다.'],
    sacrificeFly: ['3루 주자가 태그업해 홈으로 들어옵니다.', '깊은 뜬공, 주자가 여유 있게 득점합니다.', '타자는 물러나지만 주자가 홈을 밟습니다.', '희생플라이로 점수를 얻습니다.'],
    single: ['타구가 수비 사이를 빠져나갑니다.', '깔끔한 안타를 때려냅니다.', '타구가 잔디에 떨어집니다.', '타자가 1루를 밟습니다.'],
    double: ['타구가 외야 사이를 가릅니다!', '타자가 1루를 돌아 2루까지!', '장타 한 방에 수비가 바빠집니다.', '2루에 서서 안착합니다.'],
    triple: ['타자가 2루를 돌아 전력 질주합니다!', '외야 깊은 곳, 타자는 3루까지 갑니다.', '중계 플레이보다 주자가 빨랐습니다!', '장타와 빠른 발로 3루를 밟습니다.'],
    homeRun: ['담장 너머로 넘어갑니다!', '이 타구는 돌아오지 않습니다!', '관중이 일제히 일어납니다. 홈런!', '배트에 맞는 순간 알 수 있었습니다!']
  };

  let current = 'title';
  let musicStarted = false;
  let quickSkillSeen = GameSave.loadQuickSkillIntro();
  let settings = GameSave.loadSettings();
  const settingsKey = 'magu-league:v1:settings';
  const readDisplaySettings = () => {
    try {
      const raw = JSON.parse(localStorage.getItem(settingsKey));
      return { pitchCamera: raw?.pitchCamera === 'broadcast' ? 'broadcast' : 'catcher',
        hitFeedback: raw?.hitFeedback !== false, liveSpeed: [.5, .75, 1].includes(raw?.liveSpeed) ? raw.liveSpeed : .75,
        raceBars: raw?.raceBars !== false, keyHints: raw?.keyHints !== false };
    } catch { return { pitchCamera: 'catcher', hitFeedback: true, liveSpeed: .75, raceBars: true, keyHints: true }; }
  };
  const persistSettings = value => {
    const ok = GameSave.saveSettings(value);
    if (!ok) return false;
    try {
      const stored = JSON.parse(localStorage.getItem(settingsKey)) || {};
      stored.pitchCamera = value.pitchCamera === 'broadcast' ? 'broadcast' : 'catcher';
      stored.hitFeedback = value.hitFeedback !== false;
      stored.liveSpeed = value.liveSpeed;
      stored.raceBars = value.raceBars !== false;
      stored.keyHints = value.keyHints !== false;
      localStorage.setItem(settingsKey, JSON.stringify(stored));
      return true;
    } catch { return false; }
  };
  Object.assign(settings, readDisplaySettings());
  const playerArtKey = 'magu-league:v1:player-art';
  try { settings.playerArt = localStorage.getItem(playerArtKey); } catch { /* Storage can be disabled. */ }
  if (!['animated', 'low', 'classic'].includes(settings.playerArt)) settings.playerArt = 'sd';
  FieldView.setPlayerArt(settings.playerArt);
  let game;
  let quickMatch;
  let pair;
  let rng;
  let flavor;
  let gauges;
  let order;
  let pitchCounts;
  let battingStats;
  let eventLog;
  let lastCaption;
  let postedPitch;
  let announcedInning;
  let introSeen;
  let pending;
  let auto = { swing: false, pitch: false };
  let autoFrame;
  let driving = false;
  let activeMatch = 0;
  let turnKey;
  let careerScene = null;
  let fieldIntroSeen = GameSave.loadFieldIntro();
  let liveCoachSeen = GameSave.loadLiveCoach();
  let seenTips = GameSave.loadTips();
  let activeTip = null;
  let activeTipScreen = null;
  const ONBOARDING_TIPS = {
    fielding: {
      title: '수비 직접 조작 · 보조 안내',
      body: '방향키·드래그로 낙구 원에 맞춰 Space(포구)·Shift(다이빙)로 잡으세요. 잡은 뒤 1~4번 또는 베이스 버튼을 길게 눌러 송구합니다(설정에서 자동·보조 변경 가능).'
    },
    running: {
      title: '주루 · 도루 예약 안내',
      body: 'L(리드)로 발을 빼고 R(도루 예약)을 눌러 두면 다음 투구와 함께 출발합니다. 투수 견제가 오면 빠르게 귀루 버튼(Space)을 누르세요.'
    },
    broadcast: {
      title: '방송 연출 · 화면 안내',
      body: '첫 경기는 전체 방송 인트로가 재생되며 다음 경기부터 자동으로 빨라집니다. 설정의 화면·연출에서 인트로와 클래식 그림·저사양을 언제든 바꿀 수 있습니다.'
    },
    daily: {
      title: '일일 도전 · 카드 앨범 안내',
      body: '매일 바뀌는 일일 도전 3종과 주간 목표로 별(★)을 모아 카드 앨범에서 팩을 열 수 있습니다. 구단 페이지를 100% 완성하면 구단 유니폼 테마가 열립니다.'
    },
    story_ng: {
      title: '이야기 2회차 「선배의 기억」 안내',
      body: '레전드 기록실 선배를 고르면 전용 회상 이벤트 3편과 2회차 선택지가 열립니다. 합숙 특훈을 통과하면 드래프트 직전 선배의 시그니처 스킬을 전수받습니다.'
    }
  };
  const pendingTips = new Set();
  function flushPendingTips() {
    if (current !== 'game' || activeTip) return;
    for (const id of pendingTips) {
      pendingTips.delete(id);
      if (!seenTips[id]) { showTip(id, 'game'); break; }
    }
  }
  function hideTip() {
    activeTip = null;
    activeTipScreen = null;
    const el = $('onboarding-tip');
    if (el) el.hidden = true;
  }
  function showTip(id, screenScope = current) {
    const spec = ONBOARDING_TIPS[id];
    const el = $('onboarding-tip');
    if (!spec || !el || seenTips[id] || activeTip === id) return;
    activeTip = id;
    activeTipScreen = screenScope;
    $('onboarding-tip-title').textContent = spec.title;
    $('onboarding-tip-body').textContent = spec.body;
    el.dataset.tip = id;
    el.hidden = false;
  }
  function dismissTip() {
    if (!activeTip) return;
    seenTips = { ...seenTips, [activeTip]: true };
    GameSave.markTip(activeTip);
    hideTip();
  }
  let practice = null;
  let modeGame = null;
  let derbyClock;
  let watchTimer;
  let stadiumPark;
  let seenBatters = new Set();
  const highlightClips = new Map();
  const managedHighlights = new Map();
  let featuredMatch;
  const introEnabled = () => (!debug || params.get('intro') === '1') && settings.introMode !== 'off';
  let localPick = false;
  const defaultFieldMode = { easy: 'catch', normal: 'assist', hard: 'manual' };
  const defaultRunMode = { easy: 'auto', normal: 'advance', hard: 'manual' };
  const fieldMode = () => settings.fieldMode === 'assist' ? 'catch' : settings.fieldMode === 'assistThrow' ? 'assist' :
    (settings.fieldMode && settings.fieldMode !== 'default' ? settings.fieldMode : defaultFieldMode[settings.difficulty]);
  const runMode = () => settings.runMode && settings.runMode !== 'default' ? settings.runMode : defaultRunMode[settings.difficulty];
  const eventFieldMode = () => modeGame?.scenario?.mode === 'field' ? 'manual' : fieldMode();
  const eventRunMode = () => modeGame?.type === 'derby' ? 'auto' : modeGame?.scenario?.mode === 'run' ? 'manual' : runMode();
  let rosterEdits = GameSave.loadRosterEdits();
  function updateVisibleHeight() {
    const viewport = window.visualViewport;
    const height = viewport && Math.abs(viewport.scale - 1) < 0.02 ? viewport.height : window.innerHeight;
    document.documentElement.style.setProperty('--visible-height', Math.round(height) + 'px');
  }

  updateVisibleHeight();
  window.addEventListener('resize', updateVisibleHeight);
  window.visualViewport?.addEventListener('resize', updateVisibleHeight);
  $('game').addEventListener('contextmenu', event => event.preventDefault());

  const touch = matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 0;
  const stadium = new AtBat($('diamond'), {
    status: updateControls, liveControls: updateLiveControls,
    liveHint: message => {
      $('live-status').dataset.coach = 'false';
      $('live-status').textContent = message;
      $('live-controls').hintUntil = performance.now() + 1600;
    },
    countdown: updateCountdown, spendGauge, resolve, advance, present, skill: announceSkill,
    replay: clip => {
      if (careerScene?.mode === 'manager') {
        const match = careerScene.match;
        if (featuredMatch !== match) {
          featuredMatch = match;
          managedHighlights.clear();
        }
        managedHighlights.set(match.plays, clip);
      } else if (quickMatch && !careerScene && !practice) highlightClips.set(quickMatch.plays, clip);
    },
    stealCue: ready => { $('runner-steal').dataset.timing = String(ready); },
    fieldMeter: value => {
      $('throw-meter').value = value;
      $('throw-gauge').style.setProperty('--throw-position', (value * 100) + '%');
    }
  });
  const career = CareerUI.create({
    root: $('career'), data: { ...data, teams }, show, startScene,
    base: () => Object.fromEntries(teams.map(team => [team.id, makeLeagueRoster(team)])),
    seed: () => debug ? debugSeed : Date.now() ^ Math.floor(Math.random() * 4294967296),
    runScene: runLiveGame
  });
  const manager = ManagerUI.create({
    root: $('manager'), editor: $('roster-editor'), data: { ...data, teams }, show, startScene,
    seed: () => debug ? debugSeed : Date.now() ^ Math.floor(Math.random() * 4294967296), runScene: runLiveGame,
    edits: () => structuredClone(rosterEdits),
    keyLimit: () => settings.keyLimit,
    launchAllStar: (match,event) => beginEventMatch(match,{ type:'allstar',...event }), broadcast: playBroadcast,
    batterCard: showBatterCard, highlight: (report, moment) => {
      if (featuredMatch?.state !== report.game) return null;
      const clip = managedHighlights.get(moment.sequence);
      return clip && (() => openHighlight(clip));
    },
    saveEdits(next) {
      if (!GameSave.saveRosterEdits(next)) return false;
      rosterEdits = next;
      return true;
    }
  });

  function show(screen) {
    if (current === 'manager' && screen !== 'manager') manager.leave();
    if (current !== screen) {
      GameSave.notify('');
      if (activeTip && activeTipScreen && activeTipScreen !== screen) hideTip();
    }
    current = screen;
    if (!['game', 'manager'].includes(screen)) BroadcastIntro.stop();
    document.body.dataset.screen = screen;
    if (screen === 'modes') renderResume();
    GameAudio.setScene(screen);
    const track = { title: 'title', modes: 'menu', extras: 'menu', teams: 'menu', collection: 'menu', career: 'career', manager: 'manager', game: 'game' }[screen];
    if (musicStarted) GameAudio.score(track, screen === 'title' || screen === 'game' ? 600 : 500);
    $('home-button').disabled = screen === 'game';
    $('leave-game').hidden = screen !== 'game';
    document.querySelectorAll('.screen').forEach(section => { section.hidden = section.id !== screen; });
    window.scrollTo(0, 0);
  }

  function renderDailyEntry() {
    if (!window.Daily || !window.DailyUI || !window.GameSave?.loadDaily) return;
    const quickLinks = document.querySelector('#modes .mode-quick .mode-links');
    const archiveLinks = document.querySelector('#modes .mode-archive .mode-links');
    let daily = $('mode-daily');
    if (!daily && quickLinks) {
      daily = document.createElement('button');
      daily.id = 'mode-daily'; daily.type = 'button'; daily.className = 'button subtle mode-daily-entry';
      daily.onclick = openChallenges;
      quickLinks.prepend(daily);
    }
    let album = $('mode-album');
    if (!album && archiveLinks && window.Album) {
      album = document.createElement('button');
      album.id = 'mode-album'; album.type = 'button'; album.className = 'button subtle';
      album.onclick = () => {
        modeGame = null;
        ModesUI.openAlbumView($('extra-content'), () => show('modes'), undefined, '← 모드 선택');
        show('extras');
      };
      archiveLinks.prepend(album);
    }
    let snap = null;
    try { snap = Daily.snapshot(GameSave.loadDaily(), new Date(), { ...data, challenge: window.Challenge }); } catch (error) { snap = null; }
    const done = snap ? snap.challenges.filter(ch => ch.completed).length : 0;
    const total = snap ? snap.challenges.length : 3;
    if (daily) {
      daily.replaceChildren(document.createTextNode('오늘의 일일 도전'));
      const note = document.createElement('small');
      note.textContent = '오늘 ' + done + '/' + total + (snap ? ' · ★' + snap.stars : '');
      daily.append(note);
      daily.classList.toggle('has-new', done < total);
    }
    if (album) {
      let owned = 0, all = 0;
      try {
        const st = GameSave.loadAlbum();
        all = Album.catalog(data, GameSave.loadLegends()).length;
        owned = Object.keys(st.owned || st.cards || {}).length;
      } catch (error) { /* ignore */ }
      album.replaceChildren(document.createTextNode('카드 앨범'));
      const note = document.createElement('small');
      note.textContent = all ? owned + '/' + all + '장' : '';
      album.append(note);
    }
  }

  function renderResume() {
    const slots = ['career', 'manager'].flatMap(mode => [1, 2, 3].map(slot => ({
      mode, slot, record: GameSave.openSlot(mode, slot).value
    }))).filter(entry => entry.record).sort((a, b) => (b.record.savedAt || 0) - (a.record.savedAt || 0));
    const latest = slots[0];
    const league = slots.find(entry => entry.mode === 'manager');
    $('mode-skill-count').textContent = catalog.length + '개 기술';
    $('mode-achievement-count').textContent = Object.keys(GameSave.loadAchievements()).length + '개 달성';
    $('mode-legend-count').textContent = new Set(GameSave.loadLegends().map(record => record.careerId || record.id)).size + '명';
    $('mode-standings-note').textContent = league ? league.record.season + '시즌 · ' + teams.length + '구단' : '감독 슬롯 선택';
    $('mode-standings').onclick = () => league ? manager.resume(league.slot, 'standings') : manager.open();
    $('mode-legends').onclick = career.openArchive;
    renderDailyEntry();
    const banner = $('resume-banner');
    banner.hidden = !latest;
    if (!latest) return;
    const record = latest.record;
    const info = document.createElement('strong');
    info.textContent = (record.player?.name || teams.find(team => team.id === record.team)?.name || '감독 모드') +
      ' · ' + record.season + '시즌 · ' + (record.player ? record.week + '주차' : record.round + '/' + record.games + '경기');
    const resume = document.createElement('button');
    resume.className = 'button primary mg-btn-primary';
    resume.textContent = '이어하기';
    resume.onclick = () => (latest.mode === 'career' ? career : manager).resume(latest.slot);
    const details = document.createElement('div');
    const label = document.createElement('small');
    label.textContent = '최근 저장 · ' + (latest.mode === 'career' ? '마이 스타' : '감독 모드');
    details.append(label, info);
    banner.replaceChildren(LeagueUI.clubBadge(teams.find(team => team.id === (record.player?.team || record.team))), details, resume);
  }

  function selectTeam() {
    return teams.find(team => team.id === $('away-team').value);
  }

  function showScoreTeams() {
    ['away', 'home'].forEach((which, side) => {
      const entry = $('score-' + which);
      entry.querySelector('span').textContent = pair[side].short || pair[side].name;
      entry.style.setProperty('--team', pair[side].colors[0]);
    });
  }

  function makeRoster(team, quick = true) {
    const members = (data.players || []).filter(player => player.team === team.id).map(editPlayer);
    const batting = members.filter(player => player.role === 'batter');
    const pitcher = members.find(player => player.role === 'pitcher');
    const firsts = ['지훈', '서준', '준호', '민석', '현우', '도윤', '태현', '지호', '건우'];
    const last = ['문', '오', '한', '백', '유', '조', '윤', '서', '이', '강'][fallback.findIndex(value => value.id === team.id)] || '김';
    const battingFX = ['hawkeye', 'giant', 'blaze', 'bolt', 'wind', 'sniper'];
    const pitchingFX = ['lightning', 'ghost', 'gravity', 'clone', 'butterfly', 'reverse'];
    const index = Math.max(0, teams.indexOf(team));
    const equipForQuickMatch = (player, fx) => !quick || Skills.equipped(player, catalog) ? player : {
      ...player, skills: [...(player.skills || []), fx]
    };
    return {
      ...team,
      lineup: batting.length ? batting.slice(0, 9).map((player, slot) =>
        equipForQuickMatch(player, battingFX[(slot + index) % battingFX.length])) : firsts.map((name, slot) => ({
        id: team.id + '-b' + slot, name: last + name, role: 'batter',
        bats: slot % 4 === 2 ? 'L' : 'R',
        stats: {
          contact: 53 + slot % 3 * 5,
          power: (team.style === 'power' ? 66 : 54) + slot % 4 * 3,
          speed: team.style === 'speed' ? 74 - slot : 56,
          eye: 56 + slot % 3 * 7, field: 54 + slot % 4 * 4
        },
        skills: [battingFX[(slot + index) % battingFX.length]]
      })),
      pitcher: pitcher ? equipForQuickMatch(pitcher, pitchingFX[index % pitchingFX.length]) : {
        id: team.id + '-p', name: last + '시온', role: 'pitcher', throws: index % 3 === 1 ? 'L' : 'R',
        stats: { velo: team.style === 'pitching' ? 153 : 147, control: 58, stamina: 64, stuff: 56 },
        skills: [pitchingFX[index % pitchingFX.length]],
        pitches: [{ type: 'FB', lv: 4 }, { type: 'SL', lv: 3 }, { type: index % 2 ? 'CB' : 'FK', lv: 3 }]
      }
    };
  }

  let choosingSide = 'away';
  let quickClubGrid;
  function updateTeamPick() {
    $('teams-heading').textContent = localPick ? '2P 대전' : '빠른 대결';
    $('quick-single').setAttribute('aria-pressed',String(!localPick));
    $('quick-local').setAttribute('aria-pressed',String(localPick));
    $('local-keyboard-option').hidden = !localPick;
    $('away-card').querySelector('small').textContent = localPick ? '원정 · 1P' : '원정 · 내 팀';
    $('home-card').querySelector('small').textContent = localPick ? '홈 · 2P' : '홈 · 상대 팀';
    for (const side of ['away', 'home']) {
      const team = teams.find(value => value.id === $(side + '-team').value);
      const card = $(side + '-card');
      card.style.setProperty('--club-color', team.colors[0]);
      card.setAttribute('aria-pressed', String(side === choosingSide));
      card.querySelector('strong').textContent = team.name;
    }
    const other = choosingSide === 'away' ? 'home' : 'away';
    quickClubGrid.update($(choosingSide + '-team').value, $(other + '-team').value);
    const same = $('away-team').value === $('home-team').value;
    $('team-error').hidden = !same;
    $('play').disabled = same;
  }

  function makeLeagueRoster(team) {
    const staff = (data.players || []).filter(player => player.team === team.id && player.role === 'pitcher').map(editPlayer);
    return { ...makeRoster(team, false), rotation: staff.filter(player => player.pitcherRole === 'SP'),
      relief: staff.find(player => player.pitcherRole === 'CL'), reliefAfter: 7 };
  }

  function editPlayer(player) {
    const edit = rosterEdits[player.id];
    return edit ? { ...player, name: edit.name || player.name, stats: { ...player.stats, ...edit.stats } } : player;
  }

  function startGame() {
    const away = selectTeam();
    const home = teams.find(team => team.id === $('home-team').value);
    if (!away || !home || away.id === home.id) return;
    const clubs = [makeRoster(away), makeRoster(home)];
    const seed = eventSeed();
    const match = League.createMatch({ id: 'quick', away: away.id, home: home.id },
      Object.fromEntries(clubs.map(team => [team.id, team])), seed, 3);
    beginEventMatch(match,localPick ? { type:'local',duel:$('local-keyboard').checked,
      seats:[{ bat:82,pitch:82 },{ bat:82,pitch:82 }] } : null);
    if (!localPick && !introEnabled()) caption(GameAudio.say('game_start', 3));
  }

  const eventSeed = () => debug ? debugSeed : Date.now() ^ Math.floor(Math.random() * 4294967296);
  const humanAttack = state => modeGame?.type === 'local' || Rules.battingSide(state) === (modeGame?.userSide ?? 0);

  function beginEventMatch(match, event = null) {
    cancelAnimationFrame(autoFrame);
    clearTimeout(watchTimer);
    activeMatch++;
    stadium.stop();
    careerScene = null;
    clearInterval(derbyClock);
    modeGame = event;
    highlightClips.clear();
    if (['allstar', 'derby'].includes(event?.type)) match.fixture.stadiumId = 'allstar';
    stadiumPark = parkFor(match, event?.night);
    seenBatters = new Set();
    $('game').dataset.event = event?.type || '';
    $('game').setAttribute('aria-label',({ derby:'홈런 더비',challenge:'도전 시나리오',local:'2P 대전',allstar:'올스타전' })[event?.type] || '빠른 대결 경기');
    $('game').dataset.watch = String(Boolean(event?.watch));
    $('allstar-fast-watch').hidden = !event?.watch;
    $('game').querySelector('.controls').inert = Boolean(event?.watch);
    $('event-tactics').hidden = true;
    $('game').dataset.challengeNight = String(Boolean(event?.night));
    $('mode-event-hud').hidden = !event;
    $('career-game-banner').hidden = true;
    $('career-skip-game').hidden = true;
    $('game').classList.toggle('postseason-game', Boolean(match.fixture.series));
    $('rematch').hidden = false;
    pair = match.teams;
    rng = Sim.seededRandom(match.seed);
    flavor = Sim.seededRandom(match.seed ^ 0xA1139CDE);
    quickMatch = match;
    game = quickMatch.state;
    gauges = match.gauges || { bat: 82, pitch: 82 };
    order = [...match.order];
    pitchCounts = pair.map(team => match.pitches[team.pitcher.id] || 0);
    battingStats = {};
    eventLog = [];
    introSeen = { bat: false, pitch: false };
    lastCaption = '';
    announcedInning = null;
    postedPitch = null;
    pending = null;
    turnKey = '';
    $('broadcast').textContent = '';
    showScoreTeams();
    show('game');
    updateScore(game);
    const start = () => event?.type === 'local' ? localHandoff() : nextPitch();
    if (!event || event.type === 'allstar' || event.type === 'local') playBroadcast(match, start, event);
    else start();
  }

  function parkFor(match, night) {
    const id = match.fixture.stadiumId || match.fixture.home;
    const park = Stadium.environment(id, match.seed, { night, postseason: Boolean(match.fixture.series) });
    return park && (park.stadium.id === id || park.stadium.teamId === id) ? park : null;
  }

  function playBroadcast(match, start, event) {
    const park = parkFor(match, event?.night);
    if (park) GameSave.recordStadium(park.stadium.id, park);
    if (!introEnabled() || !park) { start(); return; }
    const [away, home] = match.teams;
    const mode = BroadcastIntro.pickMode(settings, !GameSave.loadBroadcastIntro());
    const screen = current;
    const matchId = activeMatch;
    const starter = team => {
      const line = event?.seasonRecords?.[team.pitcher.id] || team.pitcher.seasonStats;
      return { ...team.pitcher, seasonStats: line,
        era: line?.outs ? 27 * line.earned / line.outs : team.pitcher.era };
    };
    const series = match.fixture.series;
    const postseason = series && { ...series,
      homeWins: series.wins[series.teams.indexOf(home.id)], awayWins: series.wins[series.teams.indexOf(away.id)] };
    GameSave.saveBroadcastIntro();
    BroadcastIntro.play(document.body, { ...park, weather: park.rain ? 'rain' : 'clear', away, home,
      awayStarter: starter(away), homeStarter: starter(home), awayLineup: away.lineup, homeLineup: home.lineup,
      records: event?.records, postseason }, { mode, lowSpec: FieldView.lowSpec(), onDone() {
      if (current === screen && activeMatch === matchId) {
        start();
        if (current === 'game') showTip('broadcast', 'game');
      }
    } });
  }

  const localKeys = [
    { KeyW:'ArrowUp',KeyA:'ArrowLeft',KeyS:'ArrowDown',KeyD:'ArrowRight',KeyF:'Space',KeyQ:'KeyE' },
    { ArrowUp:'ArrowUp',ArrowLeft:'ArrowLeft',ArrowDown:'ArrowDown',ArrowRight:'ArrowRight',Enter:'Space',KeyE:'KeyE' }
  ];

  function showBatterCard(container, batter, season, team, order, cheer = true) {
    if (!introEnabled()) return;
    BroadcastIntro.batterCard(container, batter, season, { team, order });
    if (cheer) GameAudio.chant(team.id);
  }

  function localHandoff() {
    const side = Rules.battingSide(game);
    const hitter = (side + 1) + 'P ' + pair[side].name;
    const defender = (2 - side) + 'P ' + pair[1 - side].name;
    pending = null;
    stadium.stop();
    updateScore(game);
    $('local-handoff-title').textContent = modeGame.duel ? '공수 교대' : '기기를 넘기세요';
    $('local-handoff-line').textContent = $('inning').textContent + ' · ' + hitter + ' 타격' + (modeGame.duel ? ' · ' + defender + ' 투구' : '');
    $('local-handoff').showModal();
    $('local-ready').focus();
  }

  function openDerby() {
    clearInterval(derbyClock);
    modeGame = null;
    const candidates = Derby.candidates((data.players || []).map(editPlayer),GameSave.loadLegends());
    ModesUI.derbyPicker($('extra-content'),candidates,teams,GameSave.loadDerby(), batter => {
      const opponents = candidates.filter(p => p.id !== batter.id && p.team !== batter.team);
      startDerby(Derby.create(batter,opponents,eventSeed()));
    }, () => show('modes'));
    show('extras');
  }

  function startDerby(derby) {
    const club = teams.find(t => t.id === derby.batter.team) || teams[0];
    const another = teams.find(t => t.id !== club.id);
    const hitter = { ...makeRoster(club), lineup:[derby.batter] };
    const pitcher = makeRoster(another);
    pitcher.pitcher = { ...pitcher.pitcher, skills:[], fx:null, pitches:[{ type:'FB', lv:3 }] };
    const seed = eventSeed() ^ Math.imul(derby.round + 1, 0x9e3779b1);
    const match = League.createMatch({ id:'derby', away:hitter.id, home:pitcher.id },
      { [hitter.id]:hitter, [pitcher.id]:pitcher },seed,9);
    beginEventMatch(match,{ type:'derby', derby });
    $('score-away').querySelector('span').textContent = derby.batter.name;
    $('score-home').querySelector('span').textContent = 'AI 선두';
    let previous = performance.now();
    derbyClock = setInterval(() => {
      const now = performance.now();
      if (current === 'game' && modeGame?.derby === derby && !$('settings').open && !document.hidden) {
        if (stadium.phase !== 'broadcastCut') derby.time = Math.max(0, derby.time - (now - previous) / 1000);
        updateDerbyHUD();
        if (derby.time === 0 && ['batReady','release','flight'].includes(stadium.phase)) endDerbyRound(derby);
      }
      previous = now;
    },250);
  }

  function updateDerbyHUD() {
    const { derby } = modeGame;
    GameAudio.derbyClock(derby.time);
    $('mode-event-hud').textContent = '아웃 ' + derby.outs + '/' + Derby.OUT_LIMIT + ' · ' + Math.ceil(derby.time) +
      '초 · 연속 ' + derby.streak + (derby.distance ? ' · ' + derby.distance + 'm' : '') + (derby.bonus ? ' · +5초' : '');
  }

  function advanceDerby() {
    const { derby } = modeGame;
    if (derby.outs >= Derby.OUT_LIMIT || derby.time <= 0) return endDerbyRound(derby);
    if (pending?.play.plateEnded) {
      game = quickMatch.state = Rules.createGame({ innings:9 });
      game.scores[0] = game.lines[0][0] = derby.homers;
      // Keep the same hitter and the contest count across each new plate appearance.
      order[0] = quickMatch.order[0];
    }
    pending = null;
    nextPitch();
  }

  function endDerbyRound(derby) {
    clearInterval(derbyClock);
    cancelAnimationFrame(autoFrame);
    stadium.stop();
    pending = null;
    const result = Derby.finishRound(derby);
    const saved = GameSave.loadDerby();
    const homers = Math.max(saved.homers || 0, derby.homers);
    const distance = Math.max(saved.distance || 0, derby.bestDistance);
    GameSave.saveDerby({ homers, distance });
    ModesUI.derbyRound($('extra-content'),derby,result,() => {
      Derby.nextRound(derby);
      startDerby(derby);
    },openDerby,() => show('modes'));
    show('extras');
    if (result.won) GameAudio.play('victory');
  }

  function openChallenges() {
    modeGame = null;
    ModesUI.challengeList($('extra-content'),GameSave.loadChallenges(),briefChallenge,() => show('modes'));
    show('extras');
    showTip('daily', 'extras');
  }

  function briefChallenge(scenario) {
    const match = Challenge.createMatch(scenario,{ ...data,players:data.players.map(editPlayer) },eventSeed());
    ModesUI.challengeBrief($('extra-content'),scenario,match,() => {
      beginEventMatch(match,{ type:'challenge',scenario,userSide:scenario.setup.userSide,
        cards:scenario.setup.cards || 0, used:0, replacements:new Set(), night:Challenge.total(GameSave.loadChallenges()) >= 60 });
      if (modeGame.night) stadium.fx.fireworks();
    },openChallenges);
    show('extras');
  }

  function updateChallengeHUD() {
    const { scenario } = modeGame;
    $('mode-event-hud').textContent = scenario.title + ' · ' + scenario.goals[0].label;
  }

  function challengeContext() {
    const { scenario, bonus, tactic, aiUsed } = modeGame;
    const { side, batter, pitcher, ...rest } = League.context(quickMatch,catalog);
    const attack = humanAttack(game);
    const enabled = bonus && game.inning < bonus.until && (!bonus.pitcher || bonus.pitcher === pitcher.id) &&
      (bonus.effect.scope === 'team_all' || attack && bonus.effect.scope === 'team_bat' ||
        !attack && ['team_field','pitcher'].includes(bonus.effect.scope));
    modeGame.liveCard = enabled ? bonus : null;
    const buff = p => ({ ...p, stats:Object.fromEntries(Object.entries(p.stats).map(([key,value]) =>
      [key,value + (bonus.effect[key] || 0)])) });
    const opponentFx = attack && !aiUsed && scenario.setup.aiGauge === 100 && Skills.equipped(pitcher,catalog)?.fx;
    return { ...rest,side,tactic,batter:enabled && attack ? buff(batter) : batter,
      pitcher:enabled && !attack ? buff(pitcher) : pitcher,
      bonuses:enabled ? bonus.effect : undefined, opponentFx:opponentFx || undefined,
      fatigueRecover:Challenge.fatigueRecovery(scenario,pitcher,rest.pitchCount),
      type:eventLog.length === 0 ? scenario.setup.firstPitch : undefined };
  }

  function renderTactics(atBat) {
    const { scenario, cards, replacements } = modeGame;
    const dock = $('event-tactics');
    const attack = atBat.context.attack;
    const isTactical = scenario.mode === 'tactics';
    dock.hidden = !isTactical && scenario.id !== 'ch_20';
    if (dock.hidden) return;
    const ready = ['batReady','choose'].includes(atBat.phase);
    dock.replaceChildren();
    const append = (label,id,fn) => {
      const control = ModesUI.action(label,fn,id);
      control.disabled = !ready;
      dock.append(control);
    };
    if (attack && isTactical) {
      append('번트','challenge-bunt',() => {
        modeGame.tactic = 'bunt';
        stadium.launch({ bunt: true }, true);
      });
      append('히트앤런','challenge-hit-run',() => {
        modeGame.tactic = 'hitAndRun';
        stadium.context.tactic = modeGame.tactic;
        stadium.action();
      });
    }
    if (cards) {
      const card = (data.managerCards || []).find(c => attack ? c.effect.scope === 'team_bat' : c.effect.scope === 'pitcher');
      if (card) append(card.name + ' · ' + cards + '장','challenge-card',() => {
        modeGame.cards--;
        const context = League.context(quickMatch,catalog);
        modeGame.bonus = { serial:++modeGame.used,effect:card.effect,until:game.inning + (card.effect.duration || 1),
          pitcher:card.effect.scope === 'pitcher' ? context.pitcher.id : null };
        nextPitch();
        caption(card.name + ' 발동');
      });
    }
    const club = quickMatch.teams[modeGame.userSide];
    const inGame = attack ? club.lineup : [League.pitcherAt(quickMatch,modeGame.userSide)];
    for (const p of (attack ? club.bench : club.pen).filter(p => !inGame.includes(p) && !replacements.has(p.id))) {
      append((attack ? '대타 ' : '투수 교체 ') + p.name,'challenge-sub-' + p.id,() => {
        replacements.add(p.id);
        if (attack) {
          modeGame.pinch = p.id;
          League.replaceBatter(quickMatch,modeGame.userSide,quickMatch.order[modeGame.userSide] % club.lineup.length,p);
        } else League.changePitcher(quickMatch,modeGame.userSide,p);
        turnKey = '';
        nextPitch();
      });
    }
  }

  function advanceChallenge() {
    const { scenario } = modeGame;
    const ended = Challenge.completed(scenario,game,pending?.play);
    if (pending?.play.plateEnded) modeGame.tactic = null;
    pending = null;
    if (!ended) return nextPitch();
    stadium.stop();
    const result = Challenge.evaluate(scenario,game,eventLog);
    const records = GameSave.saveChallenge(scenario.id,result);
    const total = Challenge.total(records);
    if (result.cleared) {
      GameProgress.unlock('challenge-first',total >= 15 && 'challenge-15',total >= 35 && 'challenge-35',
        total >= 60 && 'challenge-60',total >= 80 && 'challenge-80');
      GameAudio.play('victory');
    }
    ModesUI.challengeResult($('extra-content'),scenario,result,quickMatch,() => briefChallenge(scenario),openChallenges);
    show('extras');
  }

  const drillStages = [
    { id: 'infield', name: '내야 땅볼', kinds: Array(5).fill('groundOut') },
    { id: 'outfield', name: '외야 뜬공', kinds: ['flyOut', 'double', 'flyOut', 'double', 'flyOut'] },
    { id: 'close', name: '접전 송구', kinds: Array(5).fill('groundOut'), close: true }
  ];
  const starsFor = score => [2, 4, 5].filter(limit => score >= limit).length;
  const starText = score => '★'.repeat(starsFor(score)) + '☆'.repeat(3 - starsFor(score));
  const ballName = { groundOut: '땅볼', single: '안타성 땅볼 또는 직선타', flyOut: '뜬공', double: '외야 안타성 타구' };

  function startPractice(stageIndex = 0) {
    cancelAnimationFrame(autoFrame);
    activeMatch++;
    stadium.stop();
    careerScene = null;
    modeGame = null;
    $('event-tactics').hidden = $('mode-event-hud').hidden = $('allstar-fast-watch').hidden = true;
    $('game').querySelector('.controls').inert = false;
    $('game').dataset.watch = 'false';
    $('game').dataset.event = '';
    $('game').setAttribute('aria-label','수비 연습 경기');
    pair = [makeRoster(teams[0]), makeRoster(teams[1])];
    stadiumPark = Stadium.environment('allstar', 53);
    practice = { stageIndex, index: 0, score: 0, combo: 0 };
    eventLog = [];
    pending = null;
    introSeen = { bat: true, pitch: true };
    $('game').classList.remove('postseason-game');
    $('game').classList.add('field-practice');
    $('practice-panel').hidden = false;
    $('practice-complete').hidden = true;
    $('career-game-banner').hidden = true;
    $('career-skip-game').hidden = true;
    $('broadcast').textContent = '';
    show('game');
    nextDrill();
  }

  function renderDrill(stage, done = false) {
    const { index, score, stageIndex } = practice;
    const best = GameSave.practiceBest(stage.id, done ? score : undefined);
    $('practice-stage').textContent = (stageIndex + 1) + '단계 · ' + stage.name;
    $('practice-progress').textContent = done ? '단계 완료 · ' + score + ' / ' + stage.kinds.length + '점 · ' + starText(score) :
      '펑고 ' + (index + 1) + ' / ' + stage.kinds.length;
    $('practice-best').textContent = best + '점';
    paintDrillScore(stage);
    const next = stage.kinds[index + 1];
    $('practice-next-ball').textContent = next ? '다음 타구 · ' + ballName[next] : '마지막 타구';
    $('practice-next-ball').hidden = done;
    $('practice-stages').replaceChildren(...drillStages.map((value, i) => {
      const item = document.createElement('li');
      item.textContent = value.name + ' ' + starText(GameSave.practiceBest(value.id));
      if (i === stageIndex) item.setAttribute('aria-current', 'step');
      return item;
    }));
  }

  function paintDrillScore(stage) {
    const { score, combo } = practice;
    $('practice-score').textContent = score + '점';
    $('practice-combo').textContent = combo + '연속';
    $('practice-stars').textContent = starText(score);
    $('practice-meter').max = stage.kinds.length;
    $('practice-meter').value = score;
  }

  function nextDrill() {
    const stage = drillStages[practice.stageIndex];
    const index = practice.index;
    if (index >= stage.kinds.length) {
      stadium.stop();
      $('field-controls').hidden = true;
      $('action').closest('.plate-dock').hidden = true;
      renderDrill(stage, true);
      $('practice-complete').hidden = false;
      $('practice-next').hidden = !drillStages[practice.stageIndex + 1];
      GameProgress.unlock('practice-complete', practice.score === stage.kinds.length && 'practice-three-stars');
      return;
    }
    const fieldSeed = 761 + Math.imul(index + 1 + practice.stageIndex * 5, 0x2c9277b5);
    const rng = Sim.seededRandom(fieldSeed);
    game = Rules.createGame({ innings: 1 });
    const opponent = pair[1].lineup[index % pair[1].lineup.length];
    const batter = stage.close ? { ...opponent, stats: { ...opponent.stats, speed: 94 } } : opponent;
    const pitcher = pair[0].pitcher;
    renderDrill(stage);
    stadium.startTurn({
      game, attack: false, batter, pitcher, fieldSeed, fieldMode: fieldMode() === 'manual' ? 'manual' : 'assist',
      runMode: 'auto', fielders: pair[0].lineup, runners: pair[1].lineup, gauge: 0, pitchCount: 0,
      catalog, rng, speed: settings.speed, battingControl: settings.battingControl, difficulty: difficulties[settings.difficulty],
      batColor: pair[1].colors[0], pitchColor: pair[0].colors[0], batColors: pair[1].colors, pitchColors: pair[0].colors,
      park: stadiumPark, camera: settings.pitchCamera, cutMode: !debug || debugCuts ? settings.cutMode || 'full' : null
    });
    stadium.startDrill(stage.kinds[index], stage.close);
  }

  function leavePractice() {
    practice = null;
    stadium.stop();
    $('game').classList.remove('field-practice');
    $('practice-panel').hidden = true;
    show('title');
  }

  function updateScore(state) {
    $('inning').textContent = state.inning + '회 ' + (state.half === 'top' ? '초' : '말');
    const attack = careerScene ? careerScene.role === 'batter' : humanAttack(state);
    $('role').textContent = modeGame?.type === 'local' ? (Rules.battingSide(state) + 1) + 'P 공격' :
      attack ? '내 공격' : '내 수비';
    $('score-away').querySelector('strong').textContent = state.scores[0];
    $('score-home').querySelector('strong').textContent = state.scores[1];
    $('counts').setAttribute('aria-label', state.balls + '볼 ' + state.strikes + '스트라이크 ' + state.outs + '아웃');
    document.querySelectorAll('[data-count]').forEach(group => {
      group.querySelectorAll('i').forEach((dot, index) => dot.classList.toggle('active', index < state[group.dataset.count]));
    });
    const on = [];
    document.querySelectorAll('[data-base]').forEach(base => {
      const index = Number(base.dataset.base);
      const occupied = state.bases[index - 1] !== null;
      base.classList.toggle('active', occupied);
      if (occupied) on.push(index + '루');
    });
    $('bases').setAttribute('aria-label', on.length ? '주자 ' + on.join(', ') : '주자 없음');
    $('score-detail').textContent = state.finished ? '경기 종료' :
      (postedPitch ? pitchName(postedPitch.type) + ' · ' + postedPitch.velocity + ' km/h' :
        (modeGame?.type === 'derby' ? '홈런 더비 · 10아웃' : state.inning > state.innings ? '연장전' : state.innings + '이닝 경기'));
    if (modeGame?.type === 'derby') {
      $('inning').textContent = Derby.ROUNDS[modeGame.derby.round];
      $('role').textContent = '홈런 더비';
      $('score-away').querySelector('strong').textContent = modeGame.derby.homers;
      $('score-home').querySelector('strong').textContent = Math.max(...modeGame.derby.opponents.map(p => p.scores[modeGame.derby.round]));
      updateDerbyHUD();
    }
  }

  function paintCard(id, player, note, color) {
    const card = $(id);
    card.dataset.player = player.id;
    card.querySelector('strong').textContent = player.name;
    card.querySelector('small').textContent = note;
    const ctx = card.querySelector('canvas').getContext('2d');
    const paint = () => {
      if (card.dataset.player !== player.id) return;
      ctx.clearRect(0, 0, 88, 88);
      GameFX.portrait(ctx, player, 0, 0, 88, 88, color);
    };
    paint();
    GameFX.asset(player.portrait, paint);
    const skill = Skills.equipped(player, catalog);
    const badge = card.querySelector('.player-skill');
    badge.textContent = skill ? '✦' : '';
    badge.title = skill?.name || '';
    badge.setAttribute('aria-label', skill?.name || '');
    if (skill) GameFX.asset(skill.icon || 'img/skills/fx-' + skill.fx + '.png', image => {
      if (card.dataset.player !== player.id) return;
      const icon = image.cloneNode();
      icon.alt = skill.name;
      badge.replaceChildren(icon);
    });
  }

  function nextPitch() {
    flushPendingTips();
    const side = Rules.battingSide(game);
    if (turnKey && !turnKey.startsWith(game.inning + ':' + side + ':')) postedPitch = null;
    updateScore(game);
    const live = careerScene ? (careerScene.context ? careerScene.context() : League.context(careerScene.match, catalog)) :
      modeGame?.type === 'challenge' ? challengeContext() : modeGame?.type === 'allstar' ? League.context(quickMatch,catalog) : null;
    const attack = careerScene ? careerScene.role === 'batter' : humanAttack(game) && !modeGame?.duel;
    if (modeGame?.type === 'local') gauges = modeGame.seats[attack ? side : 1 - side];
    const batter = live?.batter || pair[side].lineup[order[side] % pair[side].lineup.length];
    const pitcher = live?.pitcher || pair[1 - side].pitcher;
    const line = careerScene?.match.box[batter.id];
    const stats = live ? { ab: line?.ab || 0, h: line?.hits || 0, streak: line?.streak || 0 } :
      battingStats[batter.id] || { ab: 0, h: 0, streak: 0 };
    const demo = !careerScene && !modeGame && !attack && !quickSkillSeen && !!Skills.equipped(pitcher, catalog);
    if (demo) gauges.pitch = 100;
    const gauge = gauges[attack ? 'bat' : 'pitch'];
    const key = game.inning + ':' + side + ':' + (careerScene?.match.order[side] ?? order[side]);
    const pressure = GameAudio.updateCrowd(game, !driving, {
      park: stadiumPark?.stadium, home: pair[1].id, newBatter: turnKey !== key, derby: modeGame?.type === 'derby'
    });
    GameAudio.score(pressure ? 'clutch' : 'game', 450);
    if (turnKey !== key) {
      turnKey = key;
      paintCard('batter-card', batter, '오늘 ' + stats.ab + '타수 ' + stats.h + '안타', pair[side].colors[0]);
      const card = $('batter-card');
      card.classList.remove('player-enter');
      void card.offsetWidth;
      card.classList.add('player-enter');
      const inningKey = game.inning + ':' + side;
      if (!driving) {
        const finalInning = game.inning >= game.innings;
        if (announcedInning !== inningKey && finalInning) {
          const line = game.inning >= 9 ? GameAudio.say('ninth_inning', 2) : null;
          if (line) caption(line);
          else if (game.inning === game.innings) caption('마지막 이닝입니다.');
        } else if (game.bases[1] && game.bases[2] && game.bases[0]) {
          const line = GameAudio.say('bases_loaded', 2);
          if (line) caption(line);
        } else caption(GameAudio.batterIntro(batter, careerScene?.match.order[side] ?? order[side]));
      }
      announcedInning = inningKey;
    }
    const pitchCount = live?.pitchCount ?? pitchCounts[1 - side];
    paintCard('pitcher-card', pitcher, pitchCount + '구 투구', pair[1 - side].colors[0]);
    const match = careerScene?.match || quickMatch;
    if (introEnabled() && !driving && !modeGame?.watch && !['derby', 'challenge'].includes(modeGame?.type) && !seenBatters.has(batter.id)) {
      seenBatters.add(batter.id);
      const season = batter.seasonStats || careerScene?.seasonRecords?.[batter.id] || match.box[batter.id];
      showBatterCard($('diamond').parentElement, batter, season, pair[side], match.order[side] % 9 + 1, false);
    }
    stadium.startTurn({
      ...live, fieldMode:eventFieldMode(), runMode:eventRunMode(),
      derbyAudio: modeGame?.type === 'derby',
      liveControls: liveControls && !modeGame?.watch && !modeGame?.duel,
      liveSpeed: settings.liveSpeed, raceBars: settings.raceBars,
      park: stadiumPark, stadiumId: stadiumPark?.stadium.id,
      fielders: pair[1 - side].lineup, runners: live?.runners || pair[side].lineup,
      fieldSeed: (match.seed ^ Math.imul(match.plays + 1, 0x2c9277b5)) >>> 0,
      runnerId: careerScene?.mode === 'career' ? match.careerPlayer : null, game, attack, batter, pitcher, catalog, gauge,
      plateKey: key,
      retainedSkill: attack
        ? (careerScene?.match.activeBat?.plateKey === key ? careerScene.match.activeBat.skill : null)
        : careerScene?.match.activePitch || null,
      rng: careerScene ? League.randomForPlay(careerScene.match) : rng,
      streak: stats.streak, pitchCount, speed: settings.speed,
      difficulty: difficulties[settings.difficulty],
      autoDelivery: settings.autoDelivery, battingControl: settings.battingControl,
      cursorAssist: settings.cursorAssist, pathAssist: settings.pathAssist, hitFeedback: settings.hitFeedback,
      camera: settings.pitchCamera,
      cutMode: !modeGame?.watch && (!debug || debugCuts)
        ? settings.cutMode || 'full' : null,
      teamNames: pair.map(team => team.short),
      batColor: pair[side].colors[0], pitchColor: pair[1 - side].colors[0],
      batColors: pair[side].colors, pitchColors: pair[1 - side].colors, batAway: side === 0, pitchAway: side === 1
    });
    updatePlateNotes(batter, pitcher);
    if (modeGame?.type === 'challenge') updateChallengeHUD();
    if (modeGame?.type === 'allstar') $('mode-event-hud').textContent = modeGame.watch ? '올스타전 · 자동 관전' : '올스타전 · 이벤트 경기';
    if (modeGame?.type === 'local') $('mode-event-hud').textContent = modeGame.duel
      ? (2 - side) + 'P 투구 준비 · ' + (side + 1) + 'P 타격'
      : (side + 1) + 'P 타격 · 수비 자동';
    if (demo) stadium.activate();
    scheduleAuto();
  }

  function spendGauge(attack) {
    gauges[attack ? 'bat' : 'pitch'] = 0;
  }

  function caption(line) {
    if (!line || line === lastCaption) return;
    lastCaption = line;
    $('broadcast').textContent = line;
  }

  function announceSkill(skill, player) {
    if (!careerScene && !quickSkillSeen) {
      quickSkillSeen = true;
      GameSave.saveQuickSkillIntro();
    }
    GameProgress.unlock(skill.kind === 'magic_pitch' ? 'magic' : 'special');
    caption(GameAudio.skillVoice(skill) || player.name + ' · ' + skill.name + ' 발동!');
    if (careerScene) {
      if (stadium.context.attack) careerScene.match.activeBat = { plateKey: stadium.context.plateKey, skill };
      else careerScene.match.activePitch = skill;
      careerScene.checkpoint();
    }
  }

  function startScene(match, options) {
    $('achievement-notice').hidden = true;
    cancelAnimationFrame(autoFrame);
    activeMatch++;
    stadium.stop();
    modeGame = null;
    $('mode-event-hud').hidden = true;
    $('game').dataset.event = '';
    $('game').setAttribute('aria-label',options.label || '직접 조작 경기');
    $('event-tactics').hidden = $('allstar-fast-watch').hidden = true;
    $('game').querySelector('.controls').inert = false;
    $('game').dataset.watch = 'false';
    careerScene = { ...options, match };
    pair = match.teams;
    stadiumPark = parkFor(match);
    seenBatters = new Set();
    gauges = match.gauges || { bat: 82, pitch: 82 };
    match.gauges = gauges;
    flavor = Sim.seededRandom(match.seed ^ 0xA1139CDE);
    introSeen = { bat: false, pitch: false };
    lastCaption = '';
    announcedInning = null;
    postedPitch = null;
    pending = null;
    turnKey = '';
    eventLog = [];
    showScoreTeams();
    $('broadcast').textContent = '';
    $('career-game-banner').textContent = options.label;
    $('career-game-banner').hidden = false;
    $('career-skip-game').hidden = false;
    $('career-skip-game').textContent = options.mode === 'manager' ? '이 타석 자동 진행' : '남은 장면 자동 진행';
    $('game').classList.toggle('postseason-game', Boolean(match.fixture.series));
    show('game');
    const start = () => {
      advanceCareer();
      if (!introEnabled() && match.fixture.series?.name === '한국시리즈' && match.fixture.series.game === 1) caption(GameAudio.say('ks_start', 3));
    };
    if (!match.plays) { updateScore(match.state); playBroadcast(match, start, options); } else start();
  }

  function advanceCareer(skip = false) {
    const { match, pause, checkpoint, complete, mode } = careerScene;
    if (mode === 'manager') {
      if (skip && !match.state.finished && pause(match)) careerScene.skip();
      if (skip || match.state.finished || !pause(match)) {
        careerScene = null;
        pending = null;
        stadium.stop();
        complete();
        return;
      }
    } else {
      const stopAtRunner = !driving && runMode() === 'manual' && match.careerPlayer;
      League.playUntil(match, catalog, skip ? undefined : current => {
        if (pause(current)) return true;
        const base = stopAtRunner && Sim.stealTarget(current.state);
        return Boolean(base && current.state.bases[base - 1] === match.careerPlayer &&
          current.runnerPrompt !== current.state.inning + ':' + current.state.half + ':' + current.order[Rules.battingSide(current.state)]);
      });
    }
    game = match.state;
    pending = null;
    if (game.finished) {
      careerScene = null;
      stadium.stop();
      complete(League.result(match));
      return;
    }
    checkpoint();
    $('career-skip-game').disabled = false;
    if (mode === 'career' && !pause(match)) match.runnerPrompt = game.inning + ':' + game.half + ':' + match.order[Rules.battingSide(game)];
    nextPitch();
  }

  function resolveCareer(result, pitch, automated) {
    const { match, checkpoint, role, apply } = careerScene;
    const context = careerScene.context ? careerScene.context() : League.context(match, catalog);
    const { batter, pitcher } = context;
    pending = apply ? apply(result, { pitch: Boolean(pitch) }) :
      League.applyPlay(match, { ...context, pitch }, result, { manual: Boolean(pitch), pitch: Boolean(pitch) });
    const { play } = pending;
    const attack = role === 'batter';
    recordGameMoment(match, pending, pitch, !attack);
    const good = attack ? !['ball', 'strike', 'strikeout', 'swingMiss'].includes(play.kind) :
      !Object.hasOwn(Rules.HITS, play.kind) && !['walk', 'ball'].includes(play.kind);
    const mode = attack ? 'bat' : 'pitch';
    if (good && pitch) gauges[mode] = Math.min(100, gauges[mode] + Skills.gaugeGain(play.kind, result.just));
    stadium.context.gauge = gauges[mode];
    game = play.state;
    $('career-skip-game').disabled = Boolean(pitch);
    const line = match.box[batter.id];
    if (pitch) {
      match.seenPitchTypes ||= {};
      const counts = match.seenPitchTypes[pitcher.id] ||= {};
      counts[pitch.type] = (counts[pitch.type] || 0) + 1;
    }
    pending.view = { pitch, pitchCount: match.pitches[pitcher.id] || 0, ab: line?.ab || 0, hits: line?.hits || 0 };
    if (play.plateEnded || play.halfEnded) delete match.activeBat;
    if (!attack && pitch) delete match.activePitch;
    if (automated) $('broadcast').textContent = '';
    checkpoint();
    return pending;
  }

  function recordGameMoment(match, { play, previous, result }, pitch, pitching) {
    if (play.kind === 'homeRun' && stadiumPark && modeGame?.type !== 'derby') {
      GameSave.recordStadium(stadiumPark.stadium.id, { homeRun: Sim.homeRunDistance(result, pitch) });
    }
    if (!pitching || modeGame?.watch || modeGame?.type === 'local') return;
    const half = previous.inning + ':' + previous.half;
    if (pitch?.fx) {
      match.magicHalf = half;
      if (result.kind === 'swingMiss') GameProgress.emit('magicWhiff');
      if (play.kind === 'strikeout' && (modeGame || careerScene)) GameProgress.emit('magicStrikeout');
    }
    if (play.halfEnded && match.magicHalf === half) {
      if (play.state.lines[Rules.battingSide(previous)][previous.inning - 1] === 0) GameProgress.emit('magicScorelessInning');
      delete match.magicHalf;
    }
  }

  function updateCountdown(atBat) {
    const display = $('pitch-countdown');
    // 12-08 사용자 요청: 투구까지 남은 시간은 보여주지 않는다(버튼 위치가 흔들림).
    display.hidden = true;
    if (display.hidden) return;
    const text = (Math.ceil(atBat.deliveryRemaining() / atBat.context.speed / 100) / 10).toFixed(1) + '초';
    if (display.firstElementChild.textContent !== text) display.firstElementChild.textContent = text;
  }

  function updatePlateNotes(batter, pitcher) {
    const match = careerScene?.match;
    const line = match?.box[batter.id];
    const batterEvents = match ? [] : eventLog.filter(event => event.batter === batter.id);
    const stats = battingStats?.[batter.id];
    const ab = match ? line?.ab || 0 : stats?.ab || 0;
    const hits = match ? line?.hits || 0 : stats?.h || 0;
    const walks = match ? line?.walks || 0 : batterEvents.filter(event => event.kind === 'walk').length;
    const homeRuns = match ? line?.hr || 0 : batterEvents.filter(event => event.kind === 'homeRun').length;
    $('today-batting').textContent = ab + '타수 ' + hits + '안타 · 홈런 ' + homeRuns + ' · 볼넷 ' + walks;
    const counts = { ...match?.seenPitchTypes?.[pitcher.id] };
    if (!match) for (const event of eventLog) {
      if (event.pitch && event.pitcher === pitcher.id) counts[event.pitch] = (counts[event.pitch] || 0) + 1;
    }
    const total = Object.values(counts).reduce((sum, count) => sum + count, 0);
    const types = new Set([...stadium.pitches.map(pitch => pitch.type), ...Object.keys(counts)]);
    const rows = Array.from(types, type => {
      const row = document.createElement('li');
      const label = document.createElement('span');
      label.textContent = pitchName(type);
      const bar = document.createElement('progress');
      bar.max = 100;
      bar.value = total ? Math.round((counts[type] || 0) / total * 100) : 0;
      bar.setAttribute('aria-label', label.textContent + ' ' + bar.value + '%');
      const count = document.createElement('b');
      count.textContent = (counts[type] || 0) + '구';
      row.append(label, bar, count);
      return row;
    });
    $('today-pitches').replaceChildren(...rows);
  }

  const liveRunnerNames = ['타자', '1루 주자', '2루 주자', '3루 주자'];
  const liveBaseNames = ['홈', '1루', '2루', '3루', '홈'];
  const liveBases = [1, 2, 3, 4];
  const risk = race => !race ? '' : race.margin > .25 ? 'out' : race.margin < -.25 ? 'safe' : 'close';
  const textOf = (element, text) => { if (element.textContent !== text) element.textContent = text; };

  function liveButton(label, action, key) {
    const button = Object.assign(document.createElement('button'), { type: 'button', className: 'button', textContent: label });
    if (key) button.append(Object.assign(document.createElement('kbd'), { textContent: key }));
    button.onclick = event => {
      action();
      if (event.detail) button.blur();
      updateLiveControls(stadium, true);
    };
    return button;
  }

  function chooseThrowLabel(button, race, recommended, label) {
    const detail = race ? liveRunnerNames[race.runner?.from ?? race.from] + ' · ' +
      (risk(race) === 'close' ? '접전' : race.margin > 0 ? '아웃 가능' : '늦음') : '경합 없음';
    button.dataset.risk = risk(race);
    button.dataset.recommended = String(recommended);
    textOf(button.querySelector('.throw-label'), (recommended ? '★ ' : '') + label);
    textOf(button.querySelector('small'), detail);
  }

  function updateLiveControls(atBat, force = false) {
    const panel = $('live-controls');
    const sequence = atBat.liveCut;
    const timeline = sequence?.timeline;
    const live = timeline?.live;
    panel.hidden = !live;
    $('game').dataset.liveControl = String(Boolean(live));
    if (!live) {
      panel.sequence = null;
      return;
    }
    const status = $('live-status');
    const actions = $('live-actions');
    const summary = $('live-summary');
    const call = $('live-call');
    const { attack, liveSpeed } = atBat.context;
    const now = performance.now();
    if (panel.sequence !== sequence) {
      panel.sequence = sequence;
      panel.hintUntil = attack && !liveCoachSeen ? now + 3800 : 0;
      panel.lastCall = null;
      panel.nextPaint = 0;
      call.textContent = '';
      panel.dataset.side = attack ? 'attack' : 'defense';
      summary.hidden = true;
      status.dataset.coach = String(Boolean(panel.hintUntil));
      if (panel.hintUntil) {
        status.textContent = '주자 버튼으로 하나씩 보낼 수 있어요.';
        liveCoachSeen = true;
        GameSave.saveLiveCoach();
      }
      if (attack) {
        actions.replaceChildren(...timeline.runners.filter(runner => live.eligible(runner)).map(runner => {
          const { from } = runner;
          const row = document.createElement('div');
          row.className = 'live-runner';
          row.dataset.from = from;
          const info = document.createElement('div');
          const label = Object.assign(document.createElement('strong'), { textContent: liveRunnerNames[from] });
          label.append(Object.assign(document.createElement('kbd'), { textContent: from || 'Q' }));
          info.append(label, document.createElement('small'));
          const controls = [ [-1, '◀ 귀루'], [0, '■ 멈춤'], [1, '진루 ▶'] ].map(([direction, text]) =>
            liveButton(text, () => { if (!atBat.paused) live.command(from, direction); }));
          const reset = liveButton('↺ 자동', () => { if (!atBat.paused) live.restoreAuto(from); });
          reset.setAttribute('aria-label', liveRunnerNames[from] + ' 자동으로');
          reset.title = '자동으로';
          reset.classList.add('live-auto');
          row.append(info, ...controls, reset);
          return row;
        }));
      } else {
        actions.replaceChildren(...[...liveBases, 'C'].map(base => {
          const button = liveButton('', () => {
            if (!atBat.paused) base === 'C' ? live.cutoff() : live.throwTo(base);
          }, String(base));
          button.prepend(Object.assign(document.createElement('span'), { className: 'throw-label',
            textContent: base === 'C' ? '컷오프' : liveBaseNames[base] }));
          button.append(document.createElement('small'));
          button.dataset.base = base;
          return button;
        }));
      }
    }
    const latest = sequence.visibleVerdicts.at(-1);
    if (latest && panel.lastCall !== latest) {
      panel.lastCall = latest;
      force = true;
      call.textContent = liveBaseNames[latest.base] + ' ' + liveRunnerNames[latest.from] + (latest.out ? ' 아웃!' : ' 세이프!');
    }
    if (live.outcome && atBat.transition) {
      if (!summary.hidden) return;
      const { play, previous } = atBat.transition;
      const outs = previous.outs + play.actions.filter(action => action.to == null).length;
      status.dataset.coach = 'false';
      textOf(status, '주루 결과  ·  아웃 ' + previous.outs + ' → ' + outs);
      summary.replaceChildren(...timeline.runners.map(runner => {
        const action = play.actions.find(action => action.from === runner.from);
        const retired = live.verdicts.find(event => event.out && event.from === runner.from);
        const base = action?.to ?? play.state.bases.indexOf(runner.id) + 1;
        const out = action?.to === null;
        const disallowed = base !== 4 && runner.scoredAt !== undefined;
        const result = out ? (retired?.base ? liveBaseNames[retired.base] + ' 아웃' : '뜬공 아웃') :
          base === 4 ? '득점' : disallowed ? '득점 미인정' : base ? liveBaseNames[base] + ' 세이프' : '이닝 종료';
        const item = document.createElement('div');
        item.dataset.outcome = out ? 'out' : base && !disallowed ? 'safe' : '';
        item.append(liveRunnerNames[runner.from], Object.assign(document.createElement('strong'), { textContent: result }));
        return item;
      }));
      actions.hidden = true;
      summary.hidden = false;
      return;
    }
    actions.hidden = false;
    if (!force && now < panel.nextPaint) return;
    panel.nextPaint = now + 75;
    if (attack) {
      if (now >= panel.hintUntil || live.selected != null && status.dataset.coach === 'false') {
        status.dataset.coach = 'false';
        textOf(status, '주루 조작');
      }
      for (const row of actions.children) {
        const runner = timeline.runners.find(item => item.from === Number(row.dataset.from));
        const active = live.eligible(runner);
        const race = live.prediction(runner);
        row.dataset.risk = runner.out ? 'out' : risk(race?.run > .01 ? race : null);
        row.dataset.selected = String(live.selected === runner.from && active);
        row.dataset.mode = runner.manual ? '수동' : '자동';
        for (const button of row.querySelectorAll('button')) button.disabled = !active;
        row.querySelector('.live-auto').disabled = !active || !runner.manual;
        textOf(row.querySelector('small'), runner.out ? '아웃' : runner.position >= 4 ? '홈 도착' :
          row.dataset.mode + ' · ' + (runner.waiting ? '멈춤' : race ?
            liveBaseNames[race.base] + (race.run > .01 ? ' ' + race.run.toFixed(1) + '초' : ' 도착') : '대기'));
      }
    } else {
      const { holder, inFlight, target, available, choices, recommended, left, relayBase, relayRace } = live.defense;
      textOf(status, inFlight ? liveBaseNames[target] + ' 송구 중' : !holder ? '타구 추적 · 포구 대기' :
        !available ? '송구 종료' : PlaySim.names[holder] + ' 포구 · ' + (recommended ?
          '자동 → ' + liveBaseNames[recommended] + ' ' + (left / (liveSpeed ?? .75)).toFixed(1) + '초' : '공 유지'));
      for (const button of actions.children) {
        const base = Number(button.dataset.base);
        button.disabled = !available;
        if (base) chooseThrowLabel(button, choices[base - 1], base === recommended, liveBaseNames[base]);
        else chooseThrowLabel(button, relayRace, false, relayBase ? '컷오프 · ' + liveBaseNames[relayBase] : '컷오프');
      }
    }
  }

  function updateFieldControls(atBat) {
    const { phase, fieldScene: scene, context } = atBat;
    const active = ['fieldCatch', 'fieldThrow', 'fieldRun', 'pickoff'].includes(phase);
    const fieldControls = $('field-controls');
    fieldControls.hidden = !active;
    fieldControls.dataset.phase = phase;
    const container = phase === 'fieldThrow' ? $('live-controls').parentElement : $('diamond').parentElement;
    if (fieldControls.parentElement !== container) container.prepend(fieldControls);
    $('action').closest('.plate-dock').hidden = active;
    $('running-dock').hidden = !atBat.canRun() || !['batReady', 'release'].includes(phase);
    if (!$('running-dock').hidden && current === 'game' && !context.liveControls) showTip('running', 'game');
    $('runner-lead').disabled = phase !== 'batReady';
    $('runner-lead').firstElementChild.textContent = '리드 ' + atBat.lead;
    $('runner-steal').disabled = phase === 'release' && Boolean(atBat.stealAttempt?.timed);
    $('runner-steal').firstElementChild.textContent = phase === 'batReady' ? '도루 예약' :
      atBat.stealAttempt?.timed ? '도루 출발!' : '공을 놓을 때 누르기';
    $('runner-steal').setAttribute('aria-pressed', String(atBat.stealQueued || Boolean(atBat.stealAttempt)));
    const bases = context.liveControls ? atBat.occupiedBases() : [];
    const batting = context.liveControls && context.attack && phase === 'batReady' && bases.length > 0;
    const pitching = context.liveControls && !context.attack && phase === 'choose' && bases.length > 0;
    $('runner-select').hidden = $('runner-lead-down').hidden = !batting;
    $('runner-double').hidden = !batting || bases.length < 2;
    $('pickoff-dock').hidden = !pitching;
    $('pickoff-bases').hidden = !pitching || !atBat.pickoffArmed;
    $('arm-pickoff').setAttribute('aria-pressed', String(atBat.pickoffArmed || false));
    $('runner-steal').querySelector('kbd').textContent = context.liveControls ? 'S' : 'R';
    if (batting) {
      const select = $('runner-select');
      if (select.dataset.bases !== bases.join()) {
        select.dataset.bases = bases.join();
        select.replaceChildren(...bases.map(from => new Option(from + '루 주자', from)));
      }
      const from = atBat.leadBase();
      select.value = from;
      $('runner-lead').firstElementChild.textContent = '리드 + ' + atBat.baseLead(from);
      $('runner-steal').setAttribute('aria-pressed', String(atBat.queuedSteals.includes(from)));
      if (atBat.queuedSteals.length) $('runner-steal').firstElementChild.textContent = atBat.queuedSteals.join('·') + '루 예약';
    }
    if (pitching && atBat.pickoffArmed) {
      $('pickoff-bases').replaceChildren(...bases.map(from => {
        const button = Object.assign(document.createElement('button'),
          { type: 'button', className: 'button subtle', textContent: from + '루 · 리드 ' + atBat.baseLead(from) });
        button.onclick = () => atBat.pickoff(from);
        return button;
      }));
    }
    if (context.liveControls && phase === 'release') $('running-dock').hidden = true;
    $('bases').dataset.stealing = atBat.liveSteals?.join(',') || atBat.stealAttempt?.from || '';
    $('throw-gauge').hidden = phase !== 'fieldThrow';
    $('throw-gauge').dataset.active = String(Boolean(scene?.targetBase));
    if (phase === 'release' && atBat.stealAttempt) caption(atBat.stealAttempt.from + '루 주자 출발!');
    if (atBat.runningCut && !atBat.runningCut.sequence.called) caption('포수가 도루를 막기 위해 송구합니다!');
    if (!active && pendingTips.size) flushPendingTips();
    if (!active) return;

    const buttons = $('field-buttons');
    const control = (id, label, key, activate) => {
      const button = Object.assign(document.createElement('button'), { id, textContent: label, type: 'button', className: 'button' });
      button.append(Object.assign(document.createElement('kbd'), { textContent: key }));
      button.onclick = activate;
      return button;
    };
    if (buttons.dataset.phase !== phase || buttons.scene !== scene) {
      buttons.dataset.phase = phase;
      buttons.scene = scene;
      switch (phase) {
        case 'fieldCatch':
          caption(League.positionName(scene.selected.pos) + ' 쪽 ' + ({ grounder: '땅볼!', popup: '짧은 뜬공!',
            liner: '빠른 직선 타구!', fly: '높이 뻗는 타구!' }[scene.ball.type] || '타구!'));
          $('field-instruction').textContent = scene.ball.contest === 'none' ? '낙구 지점으로 이동해 타구를 처리하세요.' : fieldIntroSeen ? '공이 원에 닿을 때 포구하세요.' :
            '낙구 원에 맞춰 포구하세요. 다이빙은 먼 타구에 닿을 때 씁니다.';
          if (!fieldIntroSeen) {
            fieldIntroSeen = true;
            GameSave.saveFieldIntro();
          }
          pendingTips.add('fielding');
          if (context.fieldMode === 'manual') $('field-instruction').textContent += ' 드래그·방향키로 이동.';
          buttons.replaceChildren(control('field-catch', scene.ball.contest === 'none' ? '처리' : '포구', 'Space', () => atBat.attemptCatch()),
            control('field-dive', '다이빙', 'Shift', () => atBat.attemptCatch(true)));
          break;
        case 'fieldThrow': {
          caption(scene.relay ? '외야 안타! 주자가 ' + ['2루', '3루', '홈'][scene.relayRunner.target - 2] + '으로 달립니다!' :
            '공을 잡았습니다. 송구할 베이스를 고릅니다.');
          const previews = liveBases.map(base => ({ base, race: atBat.throwPreview(base) }));
          const preferred = scene.relay ? scene.relayRunner.target : Fielding.wantedBase(scene.options.game, scene.ball);
          const recommended = previews.filter(item => item.race).sort((a, b) =>
            b.race.margin - a.race.margin || Number(b.base === preferred) - Number(a.base === preferred))[0]?.base ?? preferred;
          const picks = previews.flatMap(({ base, race }) => {
            const label = liveBaseNames[base];
            if (scene.relay && base === 1) return [];
            const button = control('field-base-' + base, '', String(base), event => {
              if (!event.detail) atBat.chooseThrow(base);
            });
            button.classList.add('field-base-button');
            button.prepend(Object.assign(document.createElement('span'), { className: 'throw-label' }));
            button.append(document.createElement('small'));
            chooseThrowLabel(button, race, recommended === base, label);
            button.disabled = !atBat.canThrowTo(base);
            let pressedAt;
            let alreadySelected;
            button.onpointerdown = event => {
              if (event.button !== 0) return;
              pressedAt = performance.now();
              button.setPointerCapture(event.pointerId);
              alreadySelected = scene.targetBase === base;
              if (!alreadySelected) atBat.chooseThrow(base);
            };
            button.onpointerup = () => {
              if (pressedAt != null && (alreadySelected || performance.now() - pressedAt >= 160)) atBat.releaseThrow();
              pressedAt = null;
              button.blur();
            };
            button.onpointercancel = () => { pressedAt = null; };
            button.onlostpointercapture = () => { pressedAt = null; };
            return button;
          });
          buttons.replaceChildren(...picks, control('field-throw', '송구', 'Space', () => atBat.releaseThrow()));
          break;
        }
        case 'fieldRun':
          caption(scene.runners.some(runner => runner.tag) ? '뜬공을 잡았습니다. 주자가 태그업을 노립니다.' : '안타! 주자가 다음 베이스를 노립니다.');
          $('field-instruction').textContent = '다음 루를 노릴 주자를 선택하세요.';
          buttons.replaceChildren(...scene.runners.map((runner, index) => {
            const label = runner.tag ? '태그업' : '한 베이스 더!';
            const base = ['타자', '1루 주자', '2루 주자', '3루 주자'][runner.from];
            const chance = context.difficulty > 0 ? ' · ' + Math.round(Fielding.advanceChance(scene.ball, runner, scene.options) * 100) + '%' : '';
            return control('field-run-' + index, base + ' · ' + label + chance, String(index + 1), () => atBat.sendRunner(index));
          }));
          break;
        case 'pickoff':
          caption(scene.from + '루 견제! 야수가 베이스를 커버합니다.');
          $('field-instruction').textContent = '견제! 공이 베이스에 닿기 전에 귀루하세요.';
          buttons.replaceChildren(control('field-return', '귀루', 'Space', () => atBat.returnRunner()));
          break;
      }
    }
    if (phase === 'fieldThrow') {
      $('field-instruction').textContent = scene.targetBase ? '초록 구간에서 송구하세요. 빨간 구간은 악송구입니다.' : '송구할 베이스를 고르세요.';
      $('field-throw').disabled = !scene.targetBase;
      for (const button of buttons.querySelectorAll('.field-base-button')) {
        button.setAttribute('aria-pressed', String(button.id === 'field-base-' + scene.targetBase));
      }
      $('throw-meter').value = atBat.throwMeter();
    }
    if (phase === 'pickoff') {
      $('field-return').disabled = scene.returnAt != null;
      if (scene.returnAt != null) $('field-instruction').textContent = '주자가 베이스로 돌아갑니다.';
    }
  }

  function showGameKeys(atBat) {
    const { phase, context } = atBat;
    const hints = $('game-key-hints');
    const aim = !atBat.simpleBatting();
    const keys = {
      batReady: context.liveControls && atBat.canRun() ? '1–3 주자 · L/K 리드 · S 도루 · Space 진행 · B 번트' :
        (aim ? '방향키·WASD 조준 · ' : '') + 'Space 진행 · B 번트 · E 특수타법',
      release: context.attack && aim ? '방향키·WASD 조준 · B 번트' : '',
      flight: context.attack && aim ? '방향키·WASD 조준 · Space 스윙 · B 번트' : '',
      choose: atBat.pickoffArmed ? '1–3 견제 베이스 · P 취소' :
        '1–5 구종 · 방향키·WASD 조준 · Space 투구 · Shift 전력' +
        (context.liveControls && atBat.occupiedBases().length ? ' · P 견제 · O 피치아웃' : ''),
      fieldCatch: '방향키·WASD 이동 · Space 포구 · Shift 다이빙',
      fieldThrow: '1–4 베이스 선택 · Space 송구',
      fieldRun: '1–4 주자 선택',
      pickoff: 'Space 귀루',
      broadcastCut: atBat.liveBall ? (context.attack ? 'Q·1–3 주자 · ←→ 이동 · Shift+←→ 전체' : (context.fieldMode === 'manual' ? '방향키·WASD 야수 · ' : '') + '1–4 송구 · C 컷오프') +
        ' · [ ] ' + settings.liveSpeed + '배 · Space 건너뛰기' : 'Space 건너뛰기',
      replay: 'Space 건너뛰기',
      celebration: 'Space 진행'
    };
    hints.hidden = !settings.keyHints || !keys[phase] || modeGame?.watch || modeGame?.duel;
    hints.textContent = keys[phase] || '';
  }

  function updateControls(atBat) {
    const { phase, context, skill, activeSkill, pitch } = atBat;
    if (!context) return;
    if (modeGame?.duel && phase === 'release' && !context.attack) {
      context.attack = true;
      context.opponentFx = activeSkill?.fx;
      atBat.activeSkill = null;
      gauges = modeGame.seats[Rules.battingSide(game)];
      context.gauge = gauges.bat;
      $('mode-event-hud').textContent = (Rules.battingSide(game) + 1) + 'P 스윙 준비';
    }
    updateFieldControls(atBat);
    updateLiveControls(atBat, true);
    showGameKeys(atBat);
    // 번트 칸은 공격 중 계속 자리를 지켜 스윙 버튼 크기·위치가 바뀌지 않게 한다.
    $('bunt').hidden = !context.attack || modeGame?.type === 'derby';
    $('bunt').disabled = atBat.pitchBunt || !['batReady', 'release', 'flight'].includes(phase);
    if (modeGame?.type === 'challenge') renderTactics(atBat);
    $('game').dataset.phase = phase;
    if (phase === 'broadcastCut') $('game').dataset.cutCalled = String(atBat.revealed);
    $('game').dataset.fieldCut = String(Boolean(atBat.fieldFinish || atBat.runningCut || phase === 'celebration'));
    $('game').dataset.fieldRace = String(Boolean(atBat.fieldFinish?.cut?.race && ['field', 'replay'].includes(phase)));
    const { attack, gauge } = context;
    const mode = attack ? 'bat' : 'pitch';
    const start = phase === 'batReady' || phase === 'choose';
    const simple = atBat.simpleBatting();
    const swingHint = simple ? 'Space(탭)로 치기' : '공이 타격 원에 들어올 때 스윙하세요.';
    const instructions = {
      batReady: simple ? context.autoDelivery ? 'Space(탭)로 치기' : 'Space(탭)로 투구 시작' :
        context.autoDelivery ? '타격 원을 조준하세요.' : '조준 후 화면을 누르면 투구합니다.',
      choose: touch ? '구종을 고르고 원하는 코스를 탭하세요.' : '코스를 조준하고 클릭 또는 Space로 투구하세요.',
      release: attack ? swingHint : '투구 동작',
      flight: attack ? swingHint : '투구 중',
      impact: pitch ? pitchName(pitch.type) + '  ·  ' + pitch.velocity + ' km/h' : '',
      field: '타구를 쫓아갑니다.',
      broadcastCut: atBat.liveBall ? attack ? (touch ? '주자와 베이스를 눌러 이동' : '1·2·3·Q 주자 선택 · ← → 귀루·진루') :
        (touch ? '포구 후 베이스를 눌러 송구' : '포구 후 1–4 송구 · C 컷오프') :
        (touch ? '화면을 탭해 건너뛰기' : '클릭·스페이스로 건너뛰기'),
      replay: atBat.replayMoment ? '명장면 리플레이' : '홈런 리플레이', celebration: '세리머니'
    };
    const actions = {
      batReady: '투구 시작', choose: '투구',
      release: attack ? '스윙' : '투구 중', flight: attack ? '스윙' : '투구 중',
      impact: '판정 중', field: '인플레이', broadcastCut: '중계 건너뛰기', replay: '다시 보기 건너뛰기', celebration: '세리머니 건너뛰기'
    };
    $('instruction').textContent = atBat.fx.cutin ? (touch ? '화면을 탭해 건너뛰기' : '클릭·스페이스로 건너뛰기') :
      instructions[phase] || '';
    updateCountdown(atBat);
    const action = $('action');
    const secondary = phase === 'batReady' && context.autoDelivery;
    action.textContent = secondary ? (context.attack ? '스윙' : '바로 투구') : actions[phase] || '';
    action.classList.toggle('early-pitch', false);
    $('action').disabled = !start && !['broadcastCut', 'replay', 'celebration'].includes(phase) && !(phase === 'flight' && attack);
    const note = $('pitch-info');
    note.hidden = attack || !['choose', 'release', 'impact'].includes(phase);
    const fatigue = Sim.matchup(atBat.situation()).fatigue;
    note.textContent = !attack ? (atBat.pitchMix?.count >= 2 ?
      '볼배합 주의 · 같은 구종·코스 ' + atBat.pitchMix.count + '회' :
      '투수 체력 ' + Math.round((1 - Math.max(fatigue, Math.min(0.14, context.pitchCount * 0.006))) * 100) + '%') : '';
    $('pitch-types').hidden = attack || ['fieldCatch', 'fieldThrow', 'fieldRun', 'pickoff', 'broadcastCut'].includes(phase);
    const pitchTypes = $('pitch-types');
    const pitchKey = atBat.pitches.map(value => value.type).join(' ');
    if (!attack && pitchTypes.dataset.key !== pitchKey) {
      pitchTypes.dataset.key = pitchKey;
      pitchTypes.replaceChildren(...atBat.pitches.map(({ type }) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'pitch-button';
        button.dataset.type = type;
        button.textContent = pitchName(type);
        button.onclick = event => {
          stadium.setPitchType(type);
          if (event.detail) button.blur();
        };
        return button;
      }));
    }
    pitchTypes.querySelectorAll('button').forEach(button => {
      button.setAttribute('aria-pressed', String(button.dataset.type === atBat.pitchType));
      button.disabled = phase !== 'choose';
    });
    $('skill').closest('.special-box').hidden = !skill && !activeSkill;
    $('skill-name').textContent = activeSkill?.name || skill?.name || '특수 게이지';
    $('skill-percent').textContent = activeSkill ? '발동 중' : Math.round(gauge) + '%';
    $('skill-meter').value = gauge;
    $('skill').disabled = !start || !skill || gauge < 100 || Boolean(activeSkill);
    $('skill').firstChild.textContent = attack ? '특수타법 ' : '마구 발동 ';
    $('skill').querySelector('kbd').hidden = touch;
    $('intro').hidden = introSeen[mode] || !start || (attack && simple && !modeGame?.duel);
    if (!$('intro').hidden && modeGame?.duel) {
      const seat = attack ? Rules.battingSide(game) : 1 - Rules.battingSide(game);
      const key = seat ? 'Enter' : 'F';
      $('intro').textContent = (seat + 1) + 'P · ' + (attack && simple ? key + '로 스윙' :
        (seat ? '방향키로 조준, ' : 'WASD로 조준, ') + key + (attack ? '로 스윙' : '로 투구'));
    } else if (!$('intro').hidden) {
      $('intro').textContent = attack ? (touch ? '끌어 조준하고 공에 맞춰 손을 떼거나 탭' :
        '마우스·방향키로 조준, 클릭·스페이스로 스윙') : '예상 탄착 원을 보고 투구하세요. Shift를 누르면 전력 투구입니다.';
    }
    if (phase === 'release') introSeen[mode] = true;
  }

  function present({ play, previous, result, view }) {
    if (practice) {
      paintDrillScore(drillStages[practice.stageIndex]);
      $('broadcast').textContent = result.greatPlay ? '호수비! +1점' : result.drillOut ? '아웃! +1점' : '다음 타구를 준비하세요.';
      return;
    }
    if (view.pitch) postedPitch = view.pitch;
    const kind = play.kind;
    const side = Rules.battingSide(previous);
    if (!modeGame?.watch) {
      if (result.greatPlay) GameProgress.unlock('great-play');
      const own = careerScene ? (stadium.context.attack ? side : 1 - side) : modeGame?.type === 'local' ? side : modeGame?.userSide ?? 0;
      if (side === own) {
        if (play.hitKind) GameProgress.unlock('first-hit');
        if (kind === 'double') GameProgress.unlock('double');
        if (kind === 'triple') GameProgress.unlock('triple');
        if (kind === 'walk') GameProgress.unlock('walk');
        if (kind === 'homeRun') GameProgress.unlock('home-run', play.runs === 4 && 'slam', play.state.finished && side === 1 && 'walkoff');
        if (result.just) GameProgress.unlock('just');
      } else if (kind === 'strikeout') GameProgress.unlock('strikeout');
      if (!stadium.context.attack && view.pitch?.aim && Math.hypot(view.pitch.x - view.pitch.aim.x, view.pitch.y - view.pitch.aim.y) <= .04) GameProgress.unlock('command');
    }
    const recorded = result.greatPlay ? GameAudio.say('great_play', 3) : GameAudio.call(kind, { game: play.state, just: result.just, runs: play.runs });
    const options = (commentary[kind] || [Rules.LABELS[kind]]).filter(value => value !== lastCaption);
    const distinct = recorded && recorded !== lastCaption ? recorded : options[Math.floor(flavor() * options.length)];
    caption(result.greatPlay ? recorded || '호수비!' : distinct || (play.halfEnded ? '공수 교대합니다.' : Rules.LABELS[kind]));
    if (stadium.phase === 'broadcastCut') $('game').dataset.cutCalled = 'true';
    $('pitcher-card').querySelector('small').textContent = view.pitchCount + '구 투구';
    $('batter-card').querySelector('small').textContent = '오늘 ' + view.ab + '타수 ' + view.hits + '안타';
    updatePlateNotes(stadium.context.batter, stadium.context.pitcher);
    if (modeGame?.type === 'derby' && modeGame.derby.distance && kind === 'homeRun') {
      GameAudio.play('derbyHomer', { distance: modeGame.derby.distance });
      caption('홈런 · 비거리 ' + modeGame.derby.distance + 'm' + (modeGame.derby.bonus ? ' · 연속 홈런 보너스 +5초' : ''));
    } else if (play.runs) GameAudio.chant(stadiumPark?.stadium || pair[1].id, { away: side === 0 });
    const visible = play.halfEnded && !play.state.finished
      ? { ...play.state, inning: previous.inning, half: previous.half, outs: 3, bases: previous.bases } : play.state;
    updateScore(visible);
  }

  function resolve(result, pitch, automated) {
    if (practice) {
      const previous = game;
      const play = Rules.applyPlay(game, { ...result, batter: stadium.context.batter.id });
      const drillOut = Boolean(stadium.fieldScene?.catchResult?.caught || result.drillOut) &&
        (play.state.outs > previous.outs || play.halfEnded);
      if (drillOut) practice.score++;
      practice.combo = drillOut ? practice.combo + 1 : 0;
      practice.index++;
      return { play, previous, result: { ...result, drillOut } };
    }
    if (careerScene) return resolveCareer(result, pitch, automated);
    const previous = game;
    const side = Rules.battingSide(previous);
    const { batter, pitcher } = stadium.context;
    const outcome = League.applyPlay(quickMatch, { batter, pitcher, side, pitch }, result, { pitch: Boolean(pitch) });
    recordGameMoment(quickMatch, outcome, pitch, !stadium.context.attack);
    const action = outcome.play.actions[0];
    const featured = result.greatPlay ? [pitcher, ...pair[1 - side].lineup].find(player => player.id === result.fielder) :
      !pitch && pair[side].lineup.find(player => player.id === action?.runner);
    League.trackBroadcast(quickMatch, outcome, featured?.name || batter.name);
    const { play } = outcome;
    const plateAlreadyEnded = !pitch && previous === pending?.play.state && pending.play.plateEnded;
    pending = { play: plateAlreadyEnded ? { ...play, plateEnded: true } : play, previous, result };
    if (pitch) pitchCounts[1 - side]++;
    eventLog.push({
      inning: previous.inning, half: previous.half, kind: play.kind, runs: play.runs, pitch: pitch?.type,
      velocity: pitch?.velocity, just: !!result.just, automated, skill: stadium.activeSkill?.fx || null,
      batter: batter.id, pitcher: pitcher.id, side,
      ...(modeGame?.type === 'challenge' && {
        plateEnded:play.plateEnded, halfEnded:play.halfEnded, hitKind:play.hitKind, actions:play.actions,
        score:play.state.scores, outsBefore:previous.outs, outsAfter:play.state.outs,
        ballsBefore:previous.balls, strikesBefore:previous.strikes, command:pitch?.command, greatPlay:result.greatPlay,
        opponentFx:stadium.context.opponentFx, card:modeGame.liveCard?.serial, pinch:modeGame.pinch === batter.id, tactic:modeGame.tactic
      })
    });
    if (modeGame?.type === 'challenge' && pitch && stadium.context.opponentFx) modeGame.aiUsed = true;
    const stat = battingStats[batter.id] ||= { ab: 0, h: 0, streak: 0 };
    if (play.plateEnded) {
      order[side]++;
      if (Rules.countedAtBat(play.kind)) stat.ab++;
      if (play.hitKind) {
        stat.h++;
        stat.streak++;
      } else stat.streak = Math.max(0, stat.streak - 1);
    }
    if (pitch && humanAttack(previous) && !['ball', 'strike', 'strikeout', 'swingMiss'].includes(play.kind)) {
      gauges.bat = Math.min(100, gauges.bat + Skills.gaugeGain(play.kind, result.just));
    }
    if (pitch && !humanAttack(previous) && !Object.hasOwn(Rules.HITS, play.kind) && !['walk', 'ball'].includes(play.kind)) {
      gauges.pitch = Math.min(100, gauges.pitch + Skills.gaugeGain(play.kind));
    }
    stadium.context.gauge = gauges[humanAttack(previous) ? 'bat' : 'pitch'];
    game = play.state;
    if (modeGame?.type === 'derby' && play.plateEnded) {
      Derby.strike(modeGame.derby,play.kind,result.quality,quickMatch.seed ^ quickMatch.plays);
    }
    pending.view = { pitch, pitchCount: pitchCounts[1 - side], ab: stat.ab, hits: stat.h };
    if (automated) $('broadcast').textContent = '';
    return pending;
  }

  function advance() {
    if (practice) return nextDrill();
    if (careerScene) return advanceCareer();
    if (modeGame?.type === 'derby') return advanceDerby();
    if (modeGame?.type === 'challenge') return advanceChallenge();
    if (modeGame?.watch && pending) present(pending);
    if (modeGame?.type === 'local' && pending?.play.halfEnded && !game.finished) return localHandoff();
    pending = null;
    if (game.finished) finishGame();
    else nextPitch();
  }

  function finishGame() {
    stadium.stop();
    const report = League.broadcastReport(quickMatch, League.result(quickMatch));
    const winner = pair[game.winner];
    const player = [...winner.lineup, winner.pitcher].find(member => member.id === report.mvp?.id);
    $('result-report').replaceChildren(LeagueUI.gameReport(report, player, true, moment => {
      const clip = highlightClips.get(moment.sequence);
      return clip && (() => openHighlight(clip));
    }));
    if (['allstar', 'local'].includes(modeGame?.type)) GameProgress.grantMvp(report.mvp?.id, $('result-report'));
    if (modeGame?.type === 'allstar') {
      modeGame.finish(report);
      $('rematch').hidden = true;
      $('result-report').prepend(ModesUI.header('올스타전 결과','올스타 MVP · ' + (report.mvp?.name || '—')));
    }
    if (modeGame?.type === 'local') $('result-report').prepend(ModesUI.header(
      '2P 대전 · ' + (game.winner + 1) + 'P 승리',winner.name));
    $('result').classList.toggle('your-win', game.winner === 0 || modeGame?.type === 'local');
    show('result');
    GameAudio.play(game.winner === 0 ? 'victory' : 'crowd');
    if (!modeGame) GameProgress.quick(game,eventLog,report.mvp?.id);
    if (game.winner === 0 || modeGame?.type === 'local') GameAudio.score('victory', 120);
    const line = GameAudio.say(game.winner === 0 || modeGame?.type === 'local' ? 'game_win' : 'game_lose', 3, { awayWin: game.winner === 0 });
    if (line) $('result-feature').append(Object.assign(document.createElement('p'), { className: 'result-call', textContent: line }));
  }

  const highlightView = $('highlight-view');
  let highlightFrame;
  highlightView.addEventListener('close', () => {
    if (highlightView.open) return;
    cancelAnimationFrame(highlightFrame);
    GameAudio.replay(false);
  });

  function openHighlight(clip) {
    const dialog = highlightView;
    const canvas = dialog.querySelector('canvas');
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const duration = clip.cutSpec ? CutReel.timeline(clip.cutSpec, { reduced }).duration : clip.kind === 'homeRun' ? 1440 : 1430;
    cancelAnimationFrame(highlightFrame);
    dialog.showModal();
    GameAudio.replay(true);
    const start = performance.now();
    const paint = now => {
      if (!dialog.open) return;
      const time = Math.min(duration, clip.cutSpec ? now - start : AtBat.replayTime(now - start));
      if (clip.cutSpec) CutReel.sample(canvas.getContext('2d'), clip.cutSpec, time, { reduced, replay: true });
      else AtBat.paintReplay(canvas, clip, time);
      if (time < duration) highlightFrame = requestAnimationFrame(paint);
      else GameAudio.replay(false);
    };
    paint(start);
  }

  function scheduleAuto() {
    if (driving || practice || careerScene || current !== 'game' || $('settings').open) return;
    if (modeGame?.watch) {
      clearTimeout(watchTimer);
      watchTimer = setTimeout(() => {
        if (current === 'game' && modeGame?.watch && !$('settings').open) stadium.autoStep();
      }, modeGame.fast ? 8 : 110);
      return;
    }
    const scriptedDefense = modeGame?.type === 'challenge' && modeGame.scenario.id === 'ch_18' && !humanAttack(game);
    if (!scriptedDefense && !(debug && (humanAttack(game) ? auto.swing : auto.pitch))) return;
    cancelAnimationFrame(autoFrame);
    autoFrame = requestAnimationFrame(() => stadium.autoStep());
  }

  function state() {
    return structuredClone({
      screen: current, settings, seed: debug ? debugSeed : null, game, gauges, pitches: pitchCounts,
      park: stadiumPark && { id: stadiumPark.stadium.id, daypart: stadiumPark.daypart, attendance: stadiumPark.attendance },
      replayKind: stadium.phase === 'replay' ? stadium.replayMoment || 'homeRun' : null,
      phase: stadium.phase, role: stadium.context?.attack ? 'bat' : stadium.context ? 'pitch' : null,
      ball: stadium.pitch, lastPlay: pending?.play.kind, events: eventLog,
      teams: pair?.map(team => team.id), fps: Math.round(stadium.fps || 0),
      phaseTime: stadium.elapsed,
      cutDuration: stadium.liveCut?.duration,
      baseRace: stadium.liveCut?.timeline?.baseRace,
      queuedSteals: stadium.queuedSteals, runnerLead: stadium.context && stadium.baseLead(stadium.leadBase()),
      live: stadium.liveCut?.timeline?.live && {
        time: stadium.liveCut.timeline.live.time, selected: stadium.liveCut.timeline.live.selected,
        decision: stadium.liveCut.timeline.live.decision,
        runners: stadium.liveCut.timeline.runners.map(({ from, position, out, goal }) => ({ from, position, out, goal })),
        route: stadium.liveCut.timeline.route.map(({ receiver, release, end }) => ({ receiver, release, end }))
      },
      progress: stadium.phase === 'flight' ? stadium.elapsed / stadium.flightDuration : null,
      aim: stadium.phase === 'choose' ? { ...stadium.target, ...stadium.pitchPreview() } : null,
      cutin: stadium.fx.cutin?.skill.fx || null, cutinDuration: stadium.fx.cutin?.duration,
      activeSkill: stadium.activeSkill?.fx, cursor: stadium.cursor, target: stadium.target,
      revealed: stadium.revealed,
      field: stadium.fieldScene && {
        catchTime: stadium.fieldScene.selected?.catchTime, type: stadium.fieldScene.ball?.type,
        contest: stadium.fieldScene.ball?.contest, target: stadium.fieldScene.targetBase, throwMeter: stadium.throwMeter(),
        zoom: stadium.fieldCamera?.zoom, returnTime: stadium.fieldScene.returnTime
      },
      fieldFinish: stadium.fieldFinish && {
        target: stadium.fieldFinish.target, close: stadium.fieldFinish.close, great: stadium.fieldFinish.result.greatPlay,
        release: stadium.fieldFinish.release, ballTime: stadium.fieldFinish.ballTime, callTime: stadium.fieldFinish.callTime
      },
      careerMatch: Boolean(careerScene && careerScene.mode !== 'manager'),
      managerMatch: careerScene?.mode === 'manager',
      eventMode: modeGame?.type || null, derby: modeGame?.derby, challenge:modeGame?.scenario?.id
    });
  }

  async function runLiveGame() {
    const match = activeMatch;
    if (driving) throw new Error('An automatic run is already active');
    cancelAnimationFrame(autoFrame);
    driving = true;
    let steps = 0;
    try {
      if (!stadium.paused) stadium.liveCut?.skip();
      while (current === 'game' && match === activeMatch) {
        if (steps++ > 2500) throw new Error('Game exceeded the debug pitch limit');
        const wasReady = stadium.autoStep();
        if (!wasReady || steps % 20 === 0) await new Promise(requestAnimationFrame);
      }
      return state();
    } finally {
      driving = false;
    }
  }

  if (debug) {
    $('debug').hidden = false;
    setInterval(() => {
      if (current !== 'game') return;
      const match = careerScene?.match;
      $('debug').textContent = Math.round(stadium.fps || 0) + ' FPS · seed ' + (match?.seed ?? debugSeed) + ' · ' +
        stadium.phase + ' · ' + (match?.plays ?? eventLog.length) + (match ? ' plays' : ' pitches');
    }, 200);
    window.__game = {
      getState: state,
      setAuto(options = {}) {
        auto = { ...auto, ...options };
        scheduleAuto();
      },
      forceCutResult(result, ball) {
        if (!debugCuts || current !== 'game' || modeGame || careerScene || practice || stadium.paused ||
            !['batReady', 'choose'].includes(stadium.phase)) return false;
        stadium.launch({}, true);
        stadium.elapsed = stadium.flightDuration;
        stadium.settle(result, ball);
        return true;
      },
      autoSwing: () => stadium.context?.attack === true && stadium.autoStep(),
      autoPitch: () => stadium.context?.attack === false && stadium.autoStep(),
      async runToEnd() {
        if (current !== 'game' && current !== 'result') throw new Error('Start a quick match first');
        return runLiveGame();
      },
      getCareerState: career.getState,
      careerStep: career.autoStep,
      runCareerToEnd: career.runToEnd,
      getManagerState: manager.getState,
      managerStep: manager.resultsStep,
      runManagerToEnd: manager.runToEnd
    };
  }

  ['away', 'home'].forEach(side => {
    const select = $(side + '-team');
    select.replaceChildren(...teams.map(team => new Option(team.name, team.id)));
    select.addEventListener('change', updateTeamPick);
  });
  $('away-team').value = teams.find(team => team.id === 'flame')?.id || teams[0].id;
  $('home-team').value = teams.find(team => team.id === 'wave' && team.id !== $('away-team').value)?.id ||
    teams.find(team => team.id !== $('away-team').value).id;
  function prepareQuickPicker() {
    quickClubGrid = LeagueUI.clubGrid(teams, {
      label: '대결 구단', members(club) {
        const actual = (data.players || []).filter(player => player.team === club.id).map(editPlayer);
        if (actual.length) return actual;
        const roster = makeRoster(club, false);
        return [...roster.lineup, roster.pitcher];
      }, choose(id) {
        $(choosingSide + '-team').value = id;
        updateTeamPick();
      }
    });
    $('quick-club-grid').replaceChildren(quickClubGrid.node);
  }
  prepareQuickPicker();
  updateTeamPick();
  for (const side of ['away', 'home']) $(side + '-card').onclick = () => {
    choosingSide = side;
    updateTeamPick();
  };
  $('title-league-label').textContent = teams.length + '개 구단 · 한국시리즈';
  $('title-clubs').replaceChildren(...teams.map(team => {
    const item = LeagueUI.clubBadge(team);
    item.title = team.name;
    return item;
  }));
  $('mode-manager-art').replaceChildren(...[teams.find(team => team.id === 'flame'), teams.find(team => team.id === 'star')]
    .filter(Boolean).map(LeagueUI.clubBadge));
  GameFX.asset(data.players?.find(player => player.starter && player.role === 'batter')?.portrait, image => {
    $('mode-career-art').append(image.cloneNode());
  });
  $('live-skip').onclick = () => stadium.action();
  $('home-button').onclick = () => show('title');
  $('leave-game').onclick = () => {
    if (practice) return leavePractice();
    const scene = careerScene;
    if (!window.confirm(scene ? '현재 진행을 저장하고 경기에서 나갈까요?' : '빠른 대결을 중단하고 나갈까요?')) return;
    cancelAnimationFrame(autoFrame);
    activeMatch++;
    stadium.stop();
    careerScene = null;
    pending = null;
    if (scene) scene.exit();
    else if (modeGame?.type === 'derby') openDerby();
    else if (modeGame?.type === 'challenge') openChallenges();
    else if (modeGame?.type === 'allstar') modeGame.back();
    else show('modes');
  };
  function enableMusic() {
    if (musicStarted) return;
    musicStarted = true;
    GameAudio.score(current === 'title' ? 'title' : 'menu', 600);
  }
  window.addEventListener('pointerdown', enableMusic, { capture: true, once: true });
  window.addEventListener('keydown', enableMusic, { capture: true, once: true });
  $('achievement-mode').onclick = () => { GameProgress.render($('collection'), 'achievements', data, show); show('collection'); };
  $('catalog-mode').onclick = () => { GameProgress.render($('collection'), 'skills', data, show); show('collection'); };
  $('start').onclick = () => {
    show('modes');
  };
  const openQuick = local => {
    localPick = local;
    choosingSide = 'away';
    prepareQuickPicker();
    updateTeamPick();
    show('teams');
  };
  $('quick-mode').onclick = $('title-quick').onclick = () => openQuick(false);
  $('mode-local').onclick = () => openQuick(true);
  $('quick-single').onclick = () => { localPick = false; updateTeamPick(); };
  $('quick-local').onclick = () => { localPick = true; updateTeamPick(); };
  $('local-ready').onclick = () => { $('local-handoff').close(); nextPitch(); };
  $('local-exit').onclick = () => { $('local-handoff').close(); modeGame = null; show('modes'); };
  $('local-handoff').addEventListener('cancel',event => event.preventDefault());
  $('mode-challenge').onclick = openChallenges;
  $('title-derby').onclick = $('mode-derby').onclick = openDerby;
  $('title-practice').onclick = $('mode-practice').onclick = () => startPractice();
  $('practice-again').onclick = () => startPractice(practice.stageIndex);
  $('practice-next').onclick = () => startPractice(practice.stageIndex + 1);
  $('practice-back').onclick = leavePractice;
  $('title-career').onclick = career.open;
  $('career-mode').onclick = () => career.open('pro');
  $('mode-story').onclick = () => career.open('story');
  $('title-manager').onclick = $('manager-mode').onclick = manager.open;
  $('mode-dynasty').onclick = () => manager.open('dynasty');
  $('career-skip-game').onclick = () => advanceCareer(true);
  $('teams-back').onclick = () => show('modes');
  $('result-menu').onclick = () => modeGame?.type === 'allstar' ? modeGame.back() : show('modes');
  $('allstar-fast-watch').onclick = () => {
    modeGame.fast = !modeGame.fast;
    $('allstar-fast-watch').textContent = modeGame.fast ? '일반 속도' : '빠르게 관전';
    scheduleAuto();
  };
  $('play').onclick = $('rematch').onclick = startGame;
  $('action').onclick = event => stadium.action(event.shiftKey);
  $('bunt').onclick = event => {
    stadium.bunt();
    if (event.detail) event.currentTarget.blur();
  };
  $('runner-select').onchange = () => stadium.chooseRunner(Number($('runner-select').value));
  $('runner-lead-down').onclick = () => stadium.adjustLead(-1);
  $('runner-double').onclick = () => stadium.queueSteals(true);
  $('arm-pickoff').onclick = () => {
    stadium.pickoffArmed = !stadium.pickoffArmed;
    updateControls(stadium);
  };
  $('pitchout').onclick = () => stadium.pitchOut();
  $('runner-lead').onclick = event => {
    stadium.cycleLead();
    if (event.detail) event.currentTarget.blur();
  };
  $('runner-steal').onclick = event => {
    stadium.stealRunner();
    if (event.detail) event.currentTarget.blur();
  };
  $('skill').onclick = () => stadium.activate();
  $('onboarding-tip-dismiss').onclick = dismissTip;
  const careerScreenEl = $('career');
  if (careerScreenEl && typeof MutationObserver !== 'undefined') {
    new MutationObserver(() => {
      if (current === 'career' && document.getElementById('story-legacy')) showTip('story_ng', 'career');
    }).observe(careerScreenEl, { childList: true, subtree: true });
  }
  function openHelpDialog() {
    if (current === 'manager') manager.pauseLive();
    stadium.paused = true;
    stadium.held.clear();
    cancelAnimationFrame(autoFrame);
    hideTip();
    $('help-dialog').showModal();
  }
  $('open-help').onclick = openHelpDialog;
  $('title-help').onclick = openHelpDialog;
  $('settings-open-help').onclick = () => {
    $('settings').close();
    openHelpDialog();
  };
  $('help-open-settings').onclick = () => {
    $('help-dialog').close();
    $('open-settings').click();
  };
  $('reset-onboarding-tips').onclick = () => {
    GameSave.resetTips();
    seenTips = {};
    fieldIntroSeen = liveCoachSeen = false;
    quickSkillSeen = false;
    const notice = $('settings-save-notice');
    if (notice) {
      notice.textContent = '처음 안내를 초기화했습니다. 각 기능을 만날 때 안내가 다시 표시됩니다.';
      notice.hidden = false;
    }
  };
  for (const dialogId of ['help-dialog', 'settings']) {
    const dlg = $(dialogId);
    let downOnBackdrop = false;
    dlg.addEventListener('pointerdown', event => { downOnBackdrop = event.target === dlg; });
    dlg.addEventListener('click', event => {
      if (downOnBackdrop && event.target === dlg) dlg.close();
      downOnBackdrop = false;
    });
  }
  $('open-settings').onclick = () => {
    if (current === 'manager') manager.pauseLive();
    stadium.paused = true;
    stadium.held.clear();
    cancelAnimationFrame(autoFrame);
    hideTip();
    $('settings').showModal();
  };
  function resumeAfterDialog() {
    stadium.paused = $('settings').open || $('roster-editor').open || $('help-dialog').open;
    if (!stadium.paused) scheduleAuto();
  }
  $('settings').addEventListener('close', () => { GameSave.notify(''); resumeAfterDialog(); });
  $('help-dialog').addEventListener('close', resumeAfterDialog);
  $('roster-editor').addEventListener('close', resumeAfterDialog);
  $('open-roster-editor').onclick = () => {
    $('settings').close();
    manager.openEditor();
  };
  for (const id of ['volume', 'voice', 'crowd', 'music']) {
    $(id).value = Math.round(settings[id] * 100);
    $(id + '-value').value = $(id).value + '%';
  }
  $('speed').value = settings.speed;
  $('difficulty').value = settings.difficulty;
  $('key-limit').value = settings.keyLimit;
  $('field-mode').value = settings.fieldMode || 'default';
  $('run-mode').value = settings.runMode || 'default';
  $('intro-mode').value = settings.introMode || 'auto';
  $('intro-mode').oninput = () => {
    settings.introMode = $('intro-mode').value;
    GameSave.notify(persistSettings(settings) ? '' : 'unavailable');
  };
  $('cut-mode').value = settings.cutMode || 'full';
  $('cut-mode').oninput = () => {
    settings.cutMode = $('cut-mode').value;
    GameSave.notify(persistSettings(settings) ? '' : 'unavailable');
    if (stadium.context?.cutMode) stadium.context.cutMode = settings.cutMode;
  };
  $('live-speed').value = settings.liveSpeed;
  $('race-bars').checked = settings.raceBars;
  function setLiveSpeed(speed) {
    settings.liveSpeed = speed;
    $('live-speed').value = speed;
    if (stadium.context) {
      stadium.context.liveSpeed = speed;
      showGameKeys(stadium);
    }
    GameSave.notify(persistSettings(settings) ? '' : 'unavailable');
  }
  $('live-speed').onchange = () => setLiveSpeed(Number($('live-speed').value));
  $('key-hints').checked = settings.keyHints;
  $('key-hints').onchange = () => {
    settings.keyHints = $('key-hints').checked;
    if (stadium.context) showGameKeys(stadium);
    GameSave.notify(persistSettings(settings) ? '' : 'unavailable');
  };
  $('race-bars').onchange = () => {
    settings.raceBars = $('race-bars').checked;
    if (stadium.context) stadium.context.raceBars = settings.raceBars;
    GameSave.notify(persistSettings(settings) ? '' : 'unavailable');
  };
  $('pitch-camera').value = settings.pitchCamera;
  $('pitch-camera').oninput = () => {
    settings.pitchCamera = $('pitch-camera').value === 'broadcast' ? 'broadcast' : 'catcher';
    GameSave.notify(persistSettings(settings) ? '' : 'unavailable');
    if (stadium.context) {
      stadium.context.camera = settings.pitchCamera;
      if (settings.pitchCamera === 'broadcast') stadium.loadBroadcastArt();
    }
  };
  $('batting-control').value = settings.battingControl;
  $('batting-control').onchange = () => {
    settings.battingControl = $('batting-control').value;
    GameSave.notify(persistSettings(settings) ? '' : 'unavailable');
    if (stadium.context) {
      stadium.context.battingControl = settings.battingControl;
      updateControls(stadium);
    }
  };
  $('player-art').value = settings.playerArt;
  $('player-art').addEventListener('input', () => {
    settings.playerArt = $('player-art').value;
    FieldView.setPlayerArt(settings.playerArt);
    try {
      localStorage.setItem(playerArtKey, settings.playerArt);
      GameSave.notify('');
    } catch { GameSave.notify('unavailable'); }
  });
  const toggles = { 'auto-delivery': 'autoDelivery', 'cursor-assist': 'cursorAssist', 'path-assist': 'pathAssist',
    'hit-feedback': 'hitFeedback' };
  for (const [id, key] of Object.entries(toggles)) $(id).checked = settings[key];
  for (const id of ['volume', 'voice', 'crowd', 'music', 'speed', 'difficulty', 'key-limit', 'field-mode', 'run-mode', ...Object.keys(toggles)]) {
    $(id).addEventListener('input', () => {
      settings = { ...settings, speed: Number($('speed').value), difficulty: $('difficulty').value, keyLimit: Number($('key-limit').value) };
      for (const key of ['volume', 'voice', 'crowd', 'music']) {
        settings[key] = Number($(key).value) / 100;
        $(key + '-value').value = $(key).value + '%';
      }
      for (const [element, key] of Object.entries(toggles)) settings[key] = $(element).checked;
      if (id === 'field-mode') settings.fieldMode = $('field-mode').value;
      if (id === 'run-mode') settings.runMode = $('run-mode').value;
      GameAudio.setVolumes(settings);
      GameSave.notify(persistSettings(settings) ? '' : 'unavailable');
      if (id === 'key-limit' && current === 'manager') manager.settingsChanged();
      if (stadium.context) {
        stadium.context.speed = settings.speed;
        stadium.context.difficulty = difficulties[settings.difficulty];
        stadium.context.fieldMode = practice && fieldMode() !== 'manual' ? 'assist' : eventFieldMode();
        stadium.context.runMode = eventRunMode();
        for (const key of Object.values(toggles)) stadium.context[key] = settings[key];
        updateControls(stadium);
      }
    });
  }
  GameAudio.setVolumes(settings);

  window.addEventListener('keydown', event => {
    if (current !== 'game' || modeGame?.watch || event.altKey || event.ctrlKey || event.metaKey) return;
    if (document.querySelector('dialog[open]') || event.target.isContentEditable ||
        event.target.closest?.('input, select, textarea, .story-dialogue')) return;
    if (event.code === 'Escape' && !event.repeat) {
      $('open-settings').click();
      event.preventDefault();
      return;
    }
    if (stadium.paused) return;
    if ((event.code === 'F1' || event.key === '?') && !event.repeat) {
      openHelpDialog();
      event.preventDefault();
      return;
    }
    if (['BracketLeft', 'BracketRight'].includes(event.code)) {
      if (!event.repeat) {
        const rates = [.5, .75, 1];
        const step = event.code === 'BracketLeft' ? -1 : 1;
        setLiveSpeed(rates[Sim.clamp(rates.indexOf(settings.liveSpeed) + step, 0, rates.length - 1)]);
      }
      event.preventDefault();
      return;
    }
    if (!modeGame?.duel && event.target.closest?.('button:not(#action)') &&
        (event.code === 'Enter' || event.code === 'Space' && (!stadium.liveCut || event.target.closest('#live-controls')))) return;
    if (modeGame?.duel) {
      const player = stadium.context?.attack ? Rules.battingSide(game) : 1 - Rules.battingSide(game);
      const code = localKeys[player][event.code] || (/^Digit[1-5]$/.test(event.code) ? event.code : null);
      if (code && stadium.keyDown({ code, repeat: event.repeat, shiftKey: event.shiftKey })) event.preventDefault();
    } else if (stadium.keyDown(event)) event.preventDefault();
  });
  window.addEventListener('keyup', event => stadium.keyUp({
    code:modeGame?.duel ? localKeys[0][event.code] || localKeys[1][event.code] || event.code : event.code
  }));
  window.addEventListener('blur', () => {
    stadium.held.clear();
    stadium.pointer = null;
  });
  GameFX.asset('img/title/logo.png', image => {
    const logo = image.cloneNode();
    logo.alt = '마구 리그';
    $('title-heading').replaceChildren(logo);
  });
  GameFX.asset('img/title/bg.png', image => {
    const background = 'url(' + JSON.stringify(image.src) + ')';
    document.documentElement.style.setProperty('--title-art', background);
  });
  GameFX.asset('img/fx/confetti-bg.png', image => {
    document.documentElement.style.setProperty('--victory-art', 'url(' + JSON.stringify(image.src) + ')');
  });
})();
