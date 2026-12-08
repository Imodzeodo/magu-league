(function () {
  'use strict';

  function el(tag, className, value) {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (value !== undefined) element.textContent = value;
    return element;
  }

  function add(parent, ...children) {
    parent.append(...children.filter(Boolean));
    return parent;
  }

  function action(label, click, { id, primary = false, disabled = false } = {}) {
    const button = el('button', 'button ' + (primary ? 'primary' : 'subtle'), label);
    button.type = 'button';
    button.disabled = disabled;
    if (id) button.id = id;
    button.onclick = click;
    return button;
  }

  function scrollWindow(rail, label) {
    const frame = el('div', 'manager-scroll-window');
    const arrows = [-1, 1].map(direction => {
      const control = action(direction < 0 ? '‹' : '›', () =>
        rail.scrollBy({ left: direction * rail.clientWidth * .8 }), { disabled: true });
      control.classList.add('manager-scroll-arrow', direction < 0 ? 'manager-scroll-back' : 'manager-scroll-next');
      control.setAttribute('aria-label', label + (direction < 0 ? ' 이전 보기' : ' 더 보기'));
      return control;
    });
    const sync = () => {
      const start = rail.scrollLeft > 2;
      const end = rail.scrollLeft + rail.clientWidth < rail.scrollWidth - 2;
      frame.classList.toggle('can-scroll-back', start);
      frame.classList.toggle('can-scroll-next', end);
      arrows[0].disabled = !start;
      arrows[1].disabled = !end;
    };
    rail.addEventListener('scroll', sync, { passive: true });
    frame.addEventListener('measure', sync);
    requestAnimationFrame(sync);
    return add(frame, rail, ...arrows);
  }

  window.addEventListener('resize', () => {
    for (const frame of document.querySelectorAll('.manager-scroll-window')) frame.dispatchEvent(new Event('measure'));
  });

  function picker(id, options, value, label, changed) {
    const input = el('select');
    input.id = id;
    input.setAttribute('aria-label', label);
    input.replaceChildren(...options.map(([key, text]) => new Option(text, key)));
    input.value = value;
    if (changed) input.onchange = () => changed(input.value);
    return input;
  }

  function table(headers, rows, highlighted = () => false) {
    const box = el('div', 'manager-table-wrap');
    const grid = el('table', 'manager-table');
    const header = grid.createTHead().insertRow();
    headers.forEach(value => {
      const th = el('th', '', value);
      th.scope = 'col';
      header.append(th);
    });
    const body = grid.createTBody();
    rows.forEach((values, index) => {
      const row = body.insertRow();
      row.classList.toggle('manager-highlight', highlighted(index));
      values.forEach(value => row.insertCell().append(value ?? '—'));
    });
    return add(box, grid);
  }

  function art(path, label, style) {
    const holder = el('span', 'manager-art ' + (style || ''), label || '');
    GameFX.asset(path, image => {
      const copy = image.cloneNode();
      copy.alt = '';
      holder.replaceChildren(copy);
    });
    return holder;
  }

  function personality(player) {
    const icon = el('canvas', 'manager-portrait');
    icon.width = icon.height = 96;
    icon.setAttribute('aria-hidden', 'true');
    const paint = () => GameFX.portrait(icon.getContext('2d'), player, 0, 0, 96, 96, '#e7b668');
    paint();
    GameFX.asset(player.portrait, paint);
    return icon;
  }

  function card(title, ...elements) {
    return add(el('section', 'manager-panel mg-panel'), el('h2', '', title), ...elements);
  }

  const rate = value => value.toFixed(3).replace(/^0/, '');
  const statLabel = key => Career.STATS[key] || Manager.EFFECTS[key] || key;
  const homeLabel = game => game.half === 'top' ? '초' : '말';
  const styleName = { speed: '기동력', power: '장타력', pitching: '투수력', balance: '균형' };

  const FIELD_WIDTH = 720;
  const FIELD_HEIGHT = 426;
  const BASES = [[360, 374], [445, 289], [360, 209], [275, 289], [360, 374]];
  const FIELDERS = [[245, 145], [360, 110], [478, 145], [308, 231], [418, 231], [279, 271], [441, 271], [360, 286]];
  const FIELD_POSITIONS = ['LF', 'CF', 'RF', 'SS', '2B', '3B', '1B', 'P'];
  const HIT_TARGETS = {
    single: [[275, 185], [315, 166], [400, 169], [449, 183]],
    double: [[214, 127], [291, 99], [428, 99], [505, 124]],
    triple: [[265, 85], [455, 85]], homeRun: [[292, 40], [360, 19], [430, 40]],
    strikeout: [BASES[0]], groundOut: [[309, 237], [421, 251]],
    flyOut: [[249, 152], [367, 118], [484, 151]], sacrificeFly: [[250, 154], [366, 121], [478, 151]],
    sacrificeBunt: [[349, 319], [374, 320]], doublePlay: [[308, 237], [421, 251]]
  };
  const BATTER_RUNS = new Set(['groundOut', 'doublePlay', 'sacrificeBunt']);
  const CAPTIONS = {
    single: ['외야 앞에 떨어지는 안타!', '수비 사이를 빠져나가는 안타!'],
    double: ['외야 깊숙이 빠집니다. 2루타!', '펜스 쪽으로 굴러갑니다. 타자 주자 2루까지!'],
    triple: ['깊은 외야를 가르는 3루타!', '타자 주자, 3루까지 내달립니다!'],
    walk: ['볼넷으로 1루에 나갑니다.', '볼넷. 타자가 공을 잘 골라냈습니다.'],
    groundOut: ['땅볼, 1루 송구로 아웃.', '내야수가 땅볼을 잡아 타자를 처리합니다.'],
    flyOut: ['외야수가 뜬공을 잡습니다.', '뜬공이 글러브에 들어갑니다.'],
    doublePlay: ['한 타구로 아웃 두 개! 병살타입니다.', '2루에서 1루로 이어지는 병살 플레이!'],
    sacrificeBunt: ['희생번트를 댑니다.', '번트로 주자의 진루를 노립니다.'],
    sacrificeFly: ['희생플라이를 때립니다.', '주자가 뜬공을 보고 태그업합니다.'],
    strikeout: ['삼진으로 물러납니다.', '투수가 삼진을 잡아냅니다.'],
    homeRun: ['담장을 넘깁니다! 홈런!', '크게 뻗은 타구가 관중석에 떨어집니다!'],
    steal: ['한 베이스를 훔칩니다!', '송구보다 빠릅니다. 도루 성공!'],
    caughtStealing: ['도루를 시도했지만 태그 아웃!', '수비가 달리는 주자를 잡았습니다.'],
    pickoff: ['견제로 주자를 잡습니다.', '주자가 베이스로 돌아오지 못합니다.'],
    intentionalWalk: ['고의사구로 주자를 보냅니다.', '이 타자는 고의사구로 1루에 나갑니다.'],
    hitByPitch: ['몸에 맞는 공. 타자는 1루로 갑니다.', '공이 타자에게 맞아 출루합니다.'],
    error: ['수비 실책으로 출루합니다.', '수비가 타구를 처리하지 못했습니다.'],
    fieldersChoice: ['수비가 앞선 주자를 잡습니다.', '선행 주자는 아웃, 타자는 1루로 갑니다.'],
    thrownOut: ['송구가 주자보다 먼저 도착합니다.', '진루를 노렸지만 태그 아웃입니다.']
  };

  const still = window.matchMedia('(prefers-reduced-motion: reduce)');
  let fieldSurface;
  let fieldArt;

  function fieldCanvas() {
    const canvas = el('canvas', 'manager-field');
    canvas.width = FIELD_WIDTH;
    canvas.height = FIELD_HEIGHT;
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', '경기장, 타구 궤적과 주자 위치');
    return canvas;
  }

  function stadiumSurface() {
    const art = GameFX.asset('img/stadium/field-top.png');
    if (fieldSurface && fieldArt === art) return fieldSurface;
    fieldArt = art;
    fieldSurface = fieldCanvas();
    const ctx = fieldSurface.getContext('2d');
    const bg = ctx.createRadialGradient(360, 157, 25, 360, 190, 390);
    bg.addColorStop(0, '#46667a');
    bg.addColorStop(1, '#10192d');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, FIELD_WIDTH, FIELD_HEIGHT);
    for (let row = 0; row < 10; row++) {
      const rx = 223 + row * 9;
      const ry = 173 + row * 6;
      ctx.beginPath();
      ctx.ellipse(360, 211, rx, ry, 0, 0, Math.PI * 2);
      ctx.strokeStyle = row % 3 === 0 ? '#748ba3' : '#182b47';
      ctx.lineWidth = row % 3 === 0 ? 2 : 5;
      ctx.stroke();
      for (let seat = 0; seat < 152; seat++) {
        if (seat % 19 < 2) continue;
        const angle = (seat + row * .4) * Math.PI / 76;
        const colors = ['#5583a2', '#b9cede', '#d3a86a', '#328a9b', '#a96a66'];
        GameFX.circle(ctx, 360 + Math.cos(angle) * rx, 211 + Math.sin(angle) * ry, 1.45, colors[(seat * 7 + row) % 5]);
      }
    }
    if (art) ctx.drawImage(art, 150, 6, 420, 420);
    else {
      ctx.fillStyle = '#427c57';
      ctx.beginPath();
      ctx.ellipse(360, 215, 195, 185, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#bd805a';
      ctx.beginPath();
      BASES.forEach(([x, y], index) => index ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
      ctx.fill();
    }
    for (const [x, y] of [[87, 93], [633, 93], [94, 335], [626, 335]]) {
      const light = ctx.createRadialGradient(x, y, 0, x, y, 62);
      light.addColorStop(0, '#e5f9ffab');
      light.addColorStop(1, '#bcecff00');
      ctx.fillStyle = light;
      ctx.fillRect(x - 62, y - 62, 124, 124);
      for (let i = -2; i <= 2; i++) GameFX.circle(ctx, x + i * 6, y, 2.6, '#edf9ff');
    }
    return fieldSurface;
  }

  function paintField(canvas, match, recent, time) {
    const ctx = canvas.getContext('2d');
    const park = Stadium.environment(match.fixture.stadiumId || match.fixture.home, match.seed, { postseason: Boolean(match.fixture.series) });
    if (park) Stadium.drawBroadcast(ctx, FIELD_WIDTH, FIELD_HEIGHT, park.stadium, { ...park, lowSpec: FieldView.lowSpec(), t: performance.now() / 1000 });
    else ctx.drawImage(stadiumSurface(), 0, 0);
    const game = match.state;
    const active = recent && time < 1;
    const side = active ? (recent.half === 'top' ? 0 : 1) : Rules.battingSide(game);
    const batting = match.teams[side];
    const defending = match.teams[1 - side];
    const color = batting.colors[1];
    const animated = FieldView.usesAnimation();
    const hash = active ? recent.sequence ?? [...(recent.batter || '')].reduce(
      (value, letter) => Math.imul(value, 31) + letter.charCodeAt(0), recent.inning) >>> 0 : 0;
    const zones = active && HIT_TARGETS[recent.kind];
    const target = zones && zones[hash % zones.length];
    const travel = Math.min(1, time / .73);
    const nearestTo = ([x, y]) => FIELDERS.reduce((nearest, point) =>
      Math.hypot(point[0] - x, point[1] - y) < Math.hypot(nearest[0] - x, nearest[1] - y) ? point : nearest);
    const chase = target && !['homeRun', 'strikeout'].includes(recent.kind) ? nearestTo(target) : null;
    const pickoff = animated && active && recent.kind === 'pickoff';
    const tagged = animated && active && ['pickoff', 'caughtStealing', 'thrownOut'].includes(recent.kind) &&
      recent.actions.find(action => action.to == null && action.from > 0);
    const tagBase = tagged && BASES[pickoff ? tagged.from : Math.min(4, tagged.from + 1)];
    const tagger = tagBase && nearestTo(tagBase);
    FIELDERS.forEach((point, index) => {
      let [x, y] = point;
      if (point === tagger) {
        x += (tagBase[0] + 8 - x) * travel;
        y += (tagBase[1] - y) * travel;
      } else if (point === chase) {
        x += (target[0] - x) * travel * .8;
        y += (target[1] - y) * travel * .8;
      }
      if (animated) {
        const position = FIELD_POSITIONS[index];
        const player = position === 'P' ? defending.pitcher : defending.lineup.find(member => member.pos === position);
        const fly = ['flyOut', 'sacrificeFly'].includes(recent?.kind);
        let clip = 'ready';
        if (point === tagger) clip = time < .57 ? 'run' : 'tag';
        else if (point === chase) clip = time < .57 ? 'run' : fly ? 'jump_catch' : BATTER_RUNS.has(recent.kind) ? 'throw' : 'dive';
        FieldView.athlete(ctx, x, y, { player, number: FieldView.jerseyNumber(player, position), colors: defending.colors,
          pose: clip, time: clip === 'run' ? time * 760 : (time - .57) * 850 + 90, facing: (tagBase || target || BASES[0])[0] < x ? -1 : 1,
          size: .72, away: side === 1 });
      } else {
        GameFX.circle(ctx, x, y, 7, '#15243a');
        GameFX.circle(ctx, x, y, 4.9, '#9bdef1');
      }
    });
    const runner = (x, y, id, pose = 'ready', facing = 1, ms = 0) => {
      if (animated) {
        const player = batting.lineup.find(member => member.id === id);
        FieldView.athlete(ctx, x, y, { player, number: FieldView.jerseyNumber(player, id || 'runner'), colors: batting.colors,
          pose, time: ms, facing, runner: true, away: side === 0, size: .80 });
        return;
      }
      GameFX.circle(ctx, x, y, 10, '#142234');
      GameFX.circle(ctx, x, y, 7, color);
      GameFX.circle(ctx, x - 1.6, y - 2, 2.2, '#fff5d6');
    };
    const bases = active ? recent.bases : game.bases;
    bases.forEach((id, index) => {
      if (id != null && (!active || !recent.actions.some(action => action.from === index + 1))) runner(...BASES[index + 1], id);
    });
    if (!active) return;
    const run = Math.max(0, Math.min(1, (time - .1) / .82));
    const actions = BATTER_RUNS.has(recent.kind) && !recent.actions.some(action => action.from === 0)
      ? [...recent.actions, { from: 0, to: null }] : recent.actions;
    for (const action of actions) {
      const returning = pickoff && action === tagged;
      const destination = action.to ?? (returning ? action.from : Math.min(4, action.from + 1));
      if (action.to == null && run > (action === tagged ? .94 : .69)) continue;
      const progress = action.to == null && action.from === 0 ? Math.min(1, run / .69) : run;
      const origin = action.from + (returning ? .23 : 0);
      const leg = origin + (destination - origin) * progress;
      const i = Math.min(3, Math.floor(leg));
      const [x, y] = BASES[i];
      const dx = BASES[i + 1][0] - x;
      const pose = recent.kind === 'homeRun' ? 'hr_trot' : action.from && destination < 4 && run > .76 ? 'slide_feet' : 'run';
      runner(x + dx * (leg - i), y + (BASES[i + 1][1] - y) * (leg - i), action.runner || recent.batter,
        pose, (returning ? dx > 0 : dx < 0) ? -1 : 1, pose === 'slide_feet' ? (run - .76) * 1550 : time * 760);
    }
    if (target) {
      const pitch = recent.kind === 'strikeout';
      const origin = pitch ? FIELDERS.at(-1) : BASES[0];
      const arc = pitch || BATTER_RUNS.has(recent.kind) ? 8 : recent.kind === 'homeRun' ? 82 : 42;
      const trajectory = t => [
        origin[0] + (target[0] - origin[0]) * t,
        origin[1] + (target[1] - origin[1]) * t - Math.sin(Math.PI * t) * arc
      ];
      ctx.save();
      ctx.shadowColor = '#ffad49';
      ctx.shadowBlur = 10;
      ctx.strokeStyle = '#ffe4a0';
      ctx.lineWidth = 3;
      ctx.beginPath();
      for (let i = 0; i <= 15; i++) {
        const position = trajectory(travel * i / 15);
        if (i) ctx.lineTo(...position);
        else ctx.moveTo(...position);
      }
      ctx.stroke();
      GameFX.circle(ctx, ...trajectory(travel), 5, '#fffae8');
      ctx.restore();
    }
    if (recent.runs && time > .65) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = (1 - time) * 2.7;
      const [x, y] = BASES[0];
      const light = ctx.createRadialGradient(x, y, 2, x, y, 51);
      light.addColorStop(0, '#fff1b4');
      light.addColorStop(1, '#ffc95600');
      ctx.fillStyle = light;
      ctx.fillRect(x - 51, y - 51, 102, 102);
      ctx.restore();
    }
  }

  function animateField(ui, match, recent, speed) {
    const { canvas } = ui;
    cancelAnimationFrame(ui.fieldFrame);
    const duration = { normal: 760, fast: 355, turbo: 115 }[speed];
    if (still.matches || !recent?.bases || !recent.actions || (!HIT_TARGETS[recent.kind] && !recent.actions.length)) {
      paintField(canvas, match, null, 1);
      return;
    }
    const start = performance.now();
    const draw = now => {
      if (!canvas.isConnected) return;
      const time = Math.min(1, (now - start) / duration);
      paintField(canvas, match, recent, time);
      if (time < 1) ui.fieldFrame = requestAnimationFrame(draw);
    };
    ui.fieldFrame = requestAnimationFrame(draw);
  }

  function create({ root, editor, data, show, startScene, runScene, seed, edits, saveEdits, keyLimit, launchAllStar, broadcast, batterCard, highlight }) {
    const ready = data.teams?.length === 10 && data.players?.length && data.skills?.length && data.managerCards?.length && data.league;
    const byClub = Object.fromEntries(data.teams.map(team => [team.id, team]));
    const skills = Object.fromEntries((data.skills || []).map(skill => [skill.id, skill]));
    let model = null;
    let slot = null;
    let session;
    let view = 'slots';
    let tab = 'roster';
    let team = data.teams[0]?.id;
    let games = data.league?.seasonGames.default || 36;
    let stat = 'avg';
    let focusPlayer;
    let playing = false;
    let timer;
    let direct = false;
    let batch = null;
    const driving = () => batch !== null;
    let warning = '';
    let dynastyPreferred = false;
    let spoken = '';
    let announcedPlate;
    let clickSwap = null;
    let pausedCue = null;
    let previousPage;
    let rosterTab = 'lineup';
    let lastCheckpoint = 0;
    let liveTab = 'broadcast';
    let mvpReward;
    let faTarget = null;
    let faTrigger;
    let draftFilter = 'all';
    let offseasonTradeOpen = false;
    let dynastyMessage = '';
    let tradeClub = null;
    let tradeReply = '';
    const tradeSend = new Set();
    const tradeAsk = new Set();
    const compareSelections = { roster: new Set(), fa: new Set(), draft: new Set() };
    const offseason = () => Manager.OFFSEASON.includes(model?.phase);
    const playable = () => ['regular', 'postseason'].includes(model?.phase);
    const captionChoices = new Map();
    const name = id => byClub[id]?.name || id;
    const short = id => (byClub[id]?.name || '').split(' ').pop() || byClub[id]?.short || id;

    function checkpoint() {
      if (model.phase === 'regular' && model.round >= AllStar.midpoint(model.games) && model.season !== model.allStar?.season) {
        model.allStar = AllStar.select(model,data);
      }
      const error = GameSave.notify(GameSave.saveProgress(session, model));
      if (error) warning = error;
      lastCheckpoint = performance.now();
      return error;
    }

    function change(update, save = true) {
      if (driving()) return;
      warning = '';
      try {
        update();
        if (save && model) checkpoint();
      } catch (error) {
        warning = error.message;
      }
      render();
    }

    function stop() {
      playing = false;
      clearTimeout(timer);
    }

    function enter(next) {
      view = next;
      show('manager');
      if (next === 'live') {
        GameAudio.setScene('game');
        syncGameMusic();
        if (!driving()) introduceBatter();
      } else if (next === 'hub' && model?.phase === 'summary' && model.bracket.champion === model.team) {
        GameAudio.score('champion', 400);
      }
      if (next !== 'live') { clickSwap = null; pausedCue = null; announcedPlate = null; }
      render();
    }

    function open(mode) {
      dynastyPreferred = mode === 'dynasty';
      leave();
      model = slot = session = null;
      warning = '';
      enter('slots');
    }

    function selectSlot(number, targetTab = null) {
      const selected = GameSave.openSlot('manager', number);
      if (!['ready', 'empty'].includes(selected.status)) { render(); return; }
      leave();
      slot = number;
      clickSwap = null;
      faTarget = null;
      draftFilter = 'all';
      offseasonTradeOpen = false;
      dynastyMessage = '';
      tradeClub = null;
      tradeReply = '';
      tradeSend.clear();
      tradeAsk.clear();
      Object.values(compareSelections).forEach(selection => selection.clear());
      warning = '';
      session = selected;
      GameSave.notify('');
      if (session.status === 'empty') {
        model = null;
        enter('choose');
        return;
      }
      model = session.value;
      if (model?.dynasty) Dynasty.normalize(model);
      const changed = Manager.applyEdits(model, edits());
      if (changed || model.phase === 'regular' && model.round >= AllStar.midpoint(model.games) && model.season !== model.allStar?.season) checkpoint();
      tab = targetTab || (model.phase === 'summary' ? 'postseason' : 'roster');
      enter(model.live && !targetTab ? 'live' : 'hub');
    }

    function slotsPage() {
      const grid = el('div', 'manager-grid manager-slots');
      for (const number of [1, 2, 3]) {
        const entry = GameSave.openSlot('manager', number);
        const save = entry.value;
        const empty = entry.status === 'empty';
        grid.append(card('저장 슬롯 ' + number,
          el('p', '', save ? (save.dynasty ? '왕조 · ' : '') + name(save.team) + ' · ' + save.season + '시즌 · ' + save.round + '/' + save.games + '경기' : empty ? '새 감독을 등록합니다.' : GameSave.messages[entry.status]),
          action(save ? '이어하기' : '새 시즌', () => selectSlot(number), { id: 'manager-slot-' + number, primary: number === 1, disabled: !ready || !(save || empty) }),
          entry.status === 'damaged' && action('슬롯 복구', () => {
            GameSave.notify(GameSave.recoverSlot(entry) || 'recovered');
            render();
          }),
          entry.status === 'damaged' && action('원본 내려받기', () => GameSave.downloadSlot(entry)),
          !empty && entry.status !== 'unavailable' && action('슬롯 삭제', () => {
            if (window.confirm(number + '번 감독 슬롯을 삭제할까요?')) {
              GameSave.notify(GameSave.deleteSlot(entry));
              render();
            }
          })));
      }
      return add(el('div'), el('h1', '', '감독 모드'), !ready && el('p', '', '리그 데이터를 불러오지 못했습니다.'), grid,
        action('모드 선택', () => show('modes')));
    }

    function choosePage() {
      const edited = edits();
      const bio = el('p', 'manager-club-bio', byClub[team].desc);
      const grid = LeagueUI.clubGrid(data.teams, {
        label: '부임 구단', selected: team,
        members: club => data.players.filter(player => player.team === club.id).map(player => ({
          ...player, stats: { ...player.stats, ...edited[player.id]?.stats }
        })),
        choose(id) {
          team = id;
          grid.update(id);
          bio.textContent = byClub[id].desc;
        }
      });
      const season = picker('manager-season-length', Manager.LENGTHS.map(value => [value, value + '경기']), String(games),
        '정규시즌 경기 수', value => { games = Number(value); });
      const label = el('label', '', '정규시즌 길이');
      label.htmlFor = season.id;
      const story = el('input');
      story.type = 'checkbox';
      story.checked = true;
      const start = dynasty => {
        model = Manager.create({ team, games, seed: seed(), dynasty, allowStory: story.checked }, data, edited);
        tab = 'roster';
        checkpoint();
        GameProgress.manager(model);
        enter('hub');
      };
      return add(el('div'), el('h1', '', '감독으로 부임할 구단'), bio, grid.node,
        add(el('div', 'manager-actions'), label, season, action('슬롯 선택', open),
          action('클래식 감독 부임', () => start(false), { id: 'manager-debut',primary: !dynastyPreferred }),
          action('왕조 감독 부임', () => start(true), { id: 'manager-dynasty-debut', primary: dynastyPreferred }),
          add(el('label', 'dynasty-check'), story, ' 이야기 모드 선수 등장')));
    }

    function playerCard(player, pos = player.pitcherRole || player.pos) {
      const result = el('article', 'manager-player');
      const grades = el('div', 'manager-grades');
      for (const [key, value] of Object.entries(player.stats)) {
        const grade = Career.grade(key, value);
        add(grades, add(el('span'), el('small', '', statLabel(key)), el('strong', 'grade grade-' + grade, grade + ' ' + value)));
      }
      const badges = el('div', 'manager-skill-icons');
      for (const id of player.skills) {
        const skill = skills[id];
        if (!skill) continue;
        const icon = art(skill.icon, '✦', 'manager-skill-icon');
        icon.title = skill.name;
        icon.setAttribute('aria-label', skill.name);
        badges.append(add(el('span', 'manager-skill-label'), icon, el('small', '', skill.name)));
      }
      const details = add(el('div', 'manager-player-data'), el('strong', '', player.name),
        el('small', '', Dynasty.positionName(pos) + (player.age ? ' · ' + player.age + '세' : '') + ' · Lv.' + player.level + (player.injured ? ' · 부상 ' + player.injured + '경기' : '')),
        grades, badges);
      return add(result, personality(player), details);
    }

    function lineupRows() {
      const roster = model.orders[model.team];
      const own = model.dynasty ? Dynasty.roster(model, model.team, 'active') : Manager.owned(model, model.team);
      const lineup = el('div', 'manager-lineup');
      const swap = (from, to) => {
        clickSwap = null;
        change(() => {
          [roster.lineup[from], roster.lineup[to]] = [roster.lineup[to], roster.lineup[from]];
        });
      };
      for (const [index, selected] of roster.lineup.entries()) {
        const batter = model.players[selected.id];
        const currentOrder = action(String(index + 1) + '번', () => {
          if (clickSwap == null) { clickSwap = index; render(); return; }
          swap(clickSwap, index);
        }, { disabled: !!model.live });
        currentOrder.setAttribute('aria-pressed', String(clickSwap === index));
        const row = add(el('article', 'manager-lineup-row'), currentOrder,
          playerCard(batter, selected.pos),
          add(el('div', 'manager-roster-controls'),
            picker('manager-hitter-' + index, own.filter(p => p.role === 'batter').map(p => [p.id, p.name]), selected.id, '타자 교체',
              id => change(() => Manager.rosterEdit(model, 'lineup', index, id))),
            picker('manager-pos-' + index, Manager.POSITIONS.map(pos => [pos, Dynasty.positionName(pos)]), selected.pos, '수비 위치',
              pos => change(() => Manager.rosterEdit(model, 'position', index, pos)))));
        currentOrder.draggable = !model.live;
        currentOrder.ondragstart = event => {
          event.dataTransfer.setData('application/x-magu-order', String(index));
          event.dataTransfer.effectAllowed = 'move';
        };
        row.ondragover = event => {
          if (event.dataTransfer.types.includes('application/x-magu-order')) event.preventDefault();
        };
        row.ondrop = event => {
          event.preventDefault();
          const source = event.dataTransfer.getData('application/x-magu-order');
          if (/^[0-8]$/.test(source) && !model.live) swap(Number(source), index);
        };
        lineup.append(row);
      }
      return lineup;
    }

    function staffRows(area, title) {
      const pool = Manager.owned(model, model.team).filter(p => p.role === 'pitcher').map(p => [p.id, p.name]);
      return card(title, add(el('div', 'manager-grid manager-staff'), ...model.orders[model.team][area].map((id, index) =>
        add(el('div', 'manager-staff-row'), el('small', '', area === 'rotation' ? (index + 1) + '선발' : (index + 1) + '번 계투'),
          playerCard(model.players[id], model.players[id].pitcherRole || 'P'),
          picker('manager-' + area + '-' + index, pool, id, title + ' 교체',
            target => change(() => Manager.rosterEdit(model, area, index, target)))))));
    }

    function rosterPage() {
      const lineup = model.orders[model.team].lineup;
      const groups = [['lineup', '주전 타선 (' + lineup.length + ')'],
        ['pitchers', '선발·불펜'], ['bench', '벤치 타자']];
      if (model.dynasty) groups.push(['active', '1군'], ['minors', '2군'], ['il', '부상자 명단']);
      const tabs = add(el('nav', 'mg-tabs'), ...groups.map(([id, title]) => {
        const control = action(title, () => { rosterTab = id; clickSwap = null; render(); }, { id: 'manager-roster-' + id });
        control.classList.add('mg-tab');
        if (rosterTab === id) control.setAttribute('aria-current', 'page');
        return control;
      }));
      const bench = (model.dynasty ? Dynasty.roster(model, model.team, 'active') : Manager.owned(model, model.team)).filter(player => player.role === 'batter' && !lineup.some(row => row.id === player.id));
      const roster = model.dynasty && ['active','minors','il'].includes(rosterTab) ? dynastyRosterPage(rosterTab) : rosterTab === 'pitchers' ? add(el('div', 'manager-stack'),
        staffRows('rotation', '선발 로테이션'), staffRows('bullpen', '불펜')) :
        rosterTab === 'bench' ? add(el('div', 'manager-grid manager-staff'), ...bench.map(player => playerCard(player))) :
          add(el('div', 'manager-stack'), el('p', 'manager-hint', clickSwap === null ? '타순 버튼을 끌거나 두 개를 차례로 눌러 순서를 바꿉니다.' :
            (clickSwap + 1) + '번 선택 · 교환할 타순을 누르세요.'), lineupRows());
      const commands = add(el('div', 'manager-actions manager-roster-commands'), tabs,
        action('자동 편성', () => change(() => { clickSwap = null; Manager.autoLineup(model); }),
          { id: 'manager-auto-lineup', disabled: Boolean(model.live) }));
      const members = model.dynasty ? Dynasty.roster(model, model.team) : Manager.owned(model, model.team);
      const compare = playerComparison(members, 'roster');
      const candidates = add(el('details', 'manager-compare-picker'),
        el('summary', '', '비교할 선수 선택'),
        add(el('div', 'manager-compare-options'), ...[...members].sort(Dynasty.ranked).map(p =>
          add(el('label'), compare.check(p), el('span', '', p.name + ' · ' + Dynasty.positionName(p.pitcherRole || p.pos))))));
      candidates.open = compareSelections.roster.size > 0;
      const panel = card('구단 로스터', model.dynasty && outlookStrip(), commands, candidates, compare.panel, roster);
      panel.classList.add('manager-roster-panel');
      return panel;
    }

    function allStarPage() {
      const event = model.allStar;
      const result = event.result;
      const play = watch => {
        const own = event.teams.findIndex(team => team.clubs.includes(model.team));
        launchAllStar(AllStar.createMatch(event,seed() ^ event.season),{
          watch,userSide:own,
          finish(report) {
            event.result = { scores:report.game.scores,winner:report.game.winner,mvp:report.mvp?.name || '—' };
            checkpoint();
          },
          back() { tab = 'allstar'; enter('hub'); }
        });
      };
      return add(el('div','manager-stack allstar-page'),
        card(event.season + '시즌 올스타전 · 팬 투표 결과',
          el('p','manager-hint','정규시즌 ' + event.round + '경기 기준 · 정규시즌 개인·구단 기록 제외'),
          result ? el('p','dynasty-message',event.teams[result.winner].name + ' 승리 · ' + result.scores.join('–') +
            ' · MVP ' + result.mvp) :
            add(el('div','manager-actions'),action('직접 플레이',() => play(false),{ id:'allstar-play',primary:true,disabled:Boolean(model.live) }),
              action('자동 관전',() => play(true),{ id:'allstar-watch',disabled:Boolean(model.live) }))),
        add(el('div','allstar-rosters'),...event.teams.map(team => card(team.name,
          table(['선수','구단','포지션','득표'],[...team.lineup,...team.staff].map(entry => [
            entry.player.name,short(entry.player.team),Dynasty.positionName(entry.player.pitcherRole || entry.player.pos),
            entry.votes.toLocaleString('ko-KR')]))))));
    }

    function standingPage() {
      const entries = Manager.standings(model, data);
      const standings = card('순위표', table(['순위','구단','경기','승','패','무','승률','게임차','연승·연패'],
        entries.map((line, i) => [i + 1, LeagueUI.clubLabel(byClub[line.id]), line.wins + line.losses + line.ties, line.wins, line.losses, line.ties,
          rate(line.percentage), line.gamesBack || '—', line.streak ? Math.abs(line.streak) + (line.streak > 0 ? '승' : '패') : '—']),
        i => entries[i].id === model.team));
      const rows = standings.querySelectorAll('tbody tr');
      if (rows[4]) {
        rows[4].classList.add('mg-playoff-cut');
        const divider = el('tr', 'mg-cutoff-row');
        const cell = el('td', '', '포스트시즌 진출 · 상위 5개 구단');
        cell.colSpan = 9;
        divider.append(cell);
        rows[4].after(divider);
      }
      return model.bracket ? add(el('div', 'manager-standings-layout'), standings, LeagueUI.bracket(model.bracket, data.teams)) : standings;
    }

    function leadersPage() {
      const [label, measure, filter] = Manager.LEADERS[stat];
      const entries = League.topPlayers(model.records, measure, filter, 10);
      return card('개인 기록 순위',
        picker('manager-leader-type', Object.entries(Manager.LEADERS).map(([id, value]) => [id, value[0]]), stat,
          '기록 종류', value => { stat = value; render(); root.querySelector('#manager-leader-type').focus(); }),
        table(['순위', '선수', '구단', label], entries.map((player, i) =>
          [i + 1, player.name, name(player.team), stat === 'avg' ? rate(measure(player)) :
            stat === 'era' ? (-measure(player)).toFixed(2) : measure(player)]), i => entries[i].team === model.team));
    }

    function schedulePage() {
      const results = new Map(model.results.map(game => [game.id, game]));
      const entries = Manager.calendar(model, data).map((round, index) => {
        const game = round.find(match => [match.away, match.home].includes(model.team));
        const result = results.get(game.id);
        return [index + 1, name(game.away), result ? result.awayRuns + '–' + result.homeRuns : '예정', name(game.home)];
      });
      const recent = model.lastBroadcast?.length && add(el('details'), el('summary', '', '지난 경기 중계'),
        add(el('ol', 'manager-broadcast'), ...model.lastBroadcast.map(event =>
          el('li', event.tactical ? 'manager-tactical' : '', event.text))));
      return card('정규시즌 일정', recent, table(['경기', '원정', '결과', '홈'], entries, i => i === model.round));
    }

    function trainingPage() {
      const players = Manager.owned(model, model.team);
      const current = players.find(player => player.id === focusPlayer) || players[0];
      const rows = Object.entries(current.stats).map(([key, value]) => {
        const cost = Manager.trainingCost(current, key);
        return add(el('div', 'manager-training-row'), el('strong', '', statLabel(key) + ' ' + value),
          action('+' + 1 + ' · ' + cost + 'P', () => change(() => { Manager.train(model, current.id, key, data); GameProgress.unlock('manager-train'); }), {
            id: 'manager-train-' + key, disabled: model.training < cost || value >= Manager.statCap(key) || !!model.live
          }));
      });
      return card('훈련 포인트 ' + model.training + 'P',
        picker('manager-training-player', players.map(p => [p.id, p.name]), current.id, '훈련 선수',
          value => { focusPlayer = value; render(); root.querySelector('#manager-training-player').focus(); }),
        playerCard(current), add(el('div', 'manager-grid manager-training'), ...rows),
        el('h3', '', '구단 소식'), add(el('ul', 'manager-news'), ...model.news.map(text =>
          el('li', '', text.replace(/ · (\w+) \+1$/, (_, key) => ' · ' + statLabel(key) + ' +1')))));
    }

    function marketPage() {
      const legends = GameSave.loadLegends();
      const available = Manager.market(model, legends);
      const grid = el('div', 'manager-grid manager-market');
      for (const entry of available) {
        const player = model.players[entry.id] || { ...entry.player, age: entry.player.age || (entry.record ? 22 + (entry.record.season || 1) : null), level: entry.record?.level || 1 };
        grid.append(add(el('article', 'manager-contract'), playerCard(player),
          el('p', '', (entry.record ? '레전드 기록실 · ' : '자유계약 · ') + entry.cost + '만 원'),
          action('영입', () => change(() => {
            Manager.sign(model, entry.id, legends, data);
            GameProgress.unlock('manager-sign', entry.record && 'manager-legend');
            tab = 'roster';
          }),
            { disabled: model.funds < entry.cost || !!model.live, id: 'manager-sign-' + entry.id })));
      }
      return card('선수 시장 · ' + model.funds.toLocaleString('ko-KR') + '만 원',
        available.length ? grid : el('p', '', '영입할 수 있는 선수가 없습니다.'));
    }

    const money = Dynasty.money;
    const growthName = { early: '조숙', normal: '표준', late: '대기만성' };

    function outlookStrip(showRenewal = false) {
      const outlook = Dynasty.rosterOutlook(model, model.team);
      const vacancies = outlook.vacancies.map(({ pos, count }) => Dynasty.positionName(pos) + ' ' + count + '명');
      const risks = outlook.retirementRisks.map(({ player, chance }) =>
        Dynasty.positionName(player.pitcherRole || player.pos) + ' ' + player.name + ' ' + Math.round(chance * 100) + '%');
      const budget = amount => amount < 0 ? money(-amount) + ' 초과' : money(amount);
      const label = (title, value) => add(el('span'), el('strong', '', title), ' ' + value);
      return add(el('div', 'manager-outlook'),
        label('주전 공백', vacancies.join(' · ') || '없음'),
        label('다음 시즌 은퇴 예상', risks.join(' · ') || '없음'),
        label('예산 여유', budget(outlook.budget) + (showRenewal ? ' · 재계약 ' + budget(outlook.renewalBudget) : '')));
    }

    function playerComparison(players, source) {
      const output = el('div', 'manager-compare-output');
      const status = el('p', 'manager-hint', '두 선수를 체크해 비교하세요.');
      status.setAttribute('role', 'status');
      const panel = add(el('section', 'manager-comparison'), el('h3', '', '선수 비교'), status, output);
      const selected = compareSelections[source];
      for (const id of selected) if (!players.some(p => p.id === id)) selected.delete(id);
      const controls = new Map();
      const position = p => Dynasty.positionName(p.pitcherRole || p.pos);
      const range = ([low, high]) => low === high ? low : low + '–' + high;
      function update() {
        const pair = [...selected].map(id => players.find(p => p.id === id));
        for (const [id, control] of controls) control.disabled = selected.size === 2 && !selected.has(id);
        status.textContent = pair.length === 2 ? '두 선수 비교 중' : pair.length ? pair[0].name + ' 선택 · 한 명 더 체크하세요.' : '두 선수를 체크해 비교하세요.';
        output.replaceChildren();
        if (pair.length < 2) return;
        const scouting = pair.map(p => source === 'draft' || source === 'fa' && p.prevTeam !== model.team ? Draft.scout(p, model.team) : null);
        const tools = pair.map((p, index) => scouting[index] ? Object.fromEntries(Draft.toolGrades(p, model.team)) : p.stats);
        const salary = p => source === 'fa' ? Draft.desired(p).salary : source === 'draft' ? 50 : p.contract?.salary;
        const rows = [
          ['포지션', ...pair.map(position)],
          ['OVR', ...pair.map((p, i) => scouting[i] ? range(scouting[i].current) : Math.round(Dynasty.rating(p)))],
          [source === 'fa' ? '희망 연봉' : source === 'draft' ? '입단 연봉' : '연봉',
            ...pair.map(p => salary(p) == null ? '—' : money(salary(p)))],
          ['잠재력', ...pair.map((p, i) => scouting[i] ? range(scouting[i].potential) :
            p.potential != null && model.dynasty ? range(Draft.clubPotential(p, model.dynasty.clubs[model.team].scoutBudget)) : '—')],
          ...[...new Set(tools.flatMap(stats => Object.keys(stats)))].map(key =>
            [statLabel(key), ...tools.map(stats => stats[key] ?? '—')])
        ];
        output.append(table(['항목', ...pair.map(p => p.name)], rows));
      }
      function check(p) {
        const control = el('input');
        control.type = 'checkbox';
        control.checked = selected.has(p.id);
        control.disabled = selected.size === 2 && !control.checked;
        control.setAttribute('aria-label', p.name + ' 비교');
        control.dataset.compare = p.id;
        controls.set(p.id, control);
        control.onchange = () => {
          if (control.checked && selected.size < 2) selected.add(p.id);
          else selected.delete(p.id);
          control.checked = selected.has(p.id);
          update();
        };
        return control;
      }
      update();
      return { panel, check };
    }

    function powerCard() {
      const power = Dynasty.leaguePower(model, model.team);
      const weakness = power.weakness;
      const position = weakness && Dynasty.positionName(weakness.pos);
      const metrics = [
        ['우리 팀', power.rank + '위 / ' + power.size + '구단'],
        ['1군 OVR', power.ovr.toFixed(1)],
        ['1위와 OVR 차', power.gap.toFixed(1)],
        ['약점 포지션', position || '없음']
      ];
      return add(el('section', 'manager-power mg-panel'), el('h2', '', '리그 전력 순위'),
        add(el('dl'), ...metrics.map(([label, value]) => add(el('div'), el('dt', '', label), el('dd', '', value)))),
        el('p', '', weakness ? position + ' OVR 리그 ' + weakness.rank + '위 — FA ' + position + ' 보강 추천' : '포지션별 전력 리그 선두 — 현재 전력 유지 추천'));
    }

    function finances() {
      const club = model.dynasty.clubs[model.team];
      const line = club.finance;
      const financials = line ? [['입장 수입', line.gate], ['중계권·스폰서', line.broadcast],
        ['포스트시즌 상금', line.bonus], ['리그 운영 지원', line.support], ['연봉', -line.salary], ['스카우트·육성', -line.investment],
        ['사치세', -line.tax], ['시즌 수지', line.net]] : [];
      return card('구단 재정', el('p', 'manager-hint', '보유 자금 ' + money(club.funds) + ' · 팬 만족도 ' + club.fanMood + '/100'),
        el('p', 'manager-hint', '연봉 총액 ' + money(Dynasty.payroll(model, model.team)) + ' / ' + money(model.dynasty.salaryCap)),
        financials.length && table(['항목','금액'], financials.map(([label, value]) => [label, money(value)])));
    }

    function offButton(label, id) {
      return action(label, () => change(() => {
        Manager.advanceOffseason(model, data, GameSave.loadLegends());
        faTarget = null;
        dynastyMessage = '';
        if (model.phase === 'regular') tab = 'roster';
        window.scrollTo(0, 0);
      }), { id, primary: true });
    }

    function retirementPage(off) {
      const mine = off.retired.filter(p => p.team === model.team);
      const others = off.retired.filter(p => p.team !== model.team);
      const retired = model.dynasty.clubs[model.team].retiredNumbers || [];
      return add(el('div', 'manager-stack'),
        card('우리 구단 은퇴', mine.length ? table(['선수','나이','통산 성적','헌액'], mine.map(p => [
          p.name, p.age + '세', League.statSummary(p.career && { ...p.career, role: p.pos === 'P' ? 'pitcher' : 'batter' }),
          p.eligible ? action(retired.some(entry => entry.playerId === p.id) ? '헌액 완료' : '#' + p.number + ' 영구결번',
            () => change(() => Manager.numberRetirement(model, p.id)), { id: 'dynasty-retire-' + p.id,
              disabled: retired.some(entry => entry.playerId === p.id || entry.number === p.number) }) : '—'
        ])) : el('p', '', '올해 은퇴한 우리 구단 선수는 없습니다.')),
        card('리그 은퇴', others.length ? table(['구단','선수','나이'], others.map(p => [p.team ? short(p.team) : '무소속',p.name,p.age+'세'])) :
          el('p', '', '올해 은퇴한 리그 선수는 없습니다.')), offButton('다음 · 재계약과 FA', 'dynasty-next-fa'));
    }

    function freeAgencyPage(off) {
      const all = Manager.market(model, GameSave.loadLegends()).map(entry => entry.player).sort(Dynasty.ranked);
      const allOwned = off.faPool.map(id => model.players[id]).filter(p => p?.team === model.team);
      const entries = all.filter(p => off.faPool.includes(p.id));
      const renewed = entries.filter(p => p.prevTeam === model.team);
      const market = entries.filter(p => p.prevTeam !== model.team);
      const target = entries.find(p => p.id === faTarget);
      const compare = playerComparison(entries, 'fa');
      const lists = (title, members, id) => card(title, members.length ? table(['선수','포지션','나이','추정 기량','희망 연봉',''],
        members.map(p => [add(el('label', 'manager-compare-check'), compare.check(p),
          el('span', '', p.name + (p.origin === 'story' ? ' · 마이 스타' : p.foreign ? ' · 외국인' : ''))),
          Dynasty.positionName(p.pitcherRole || p.pos), p.age + '세',
          p.prevTeam === model.team ? Math.round(Dynasty.rating(p)) : Draft.scout(p, model.team).current.join('–'),
          money(Draft.desired(p).salary), action('협상', () => {
            faTarget = p.id;
            faTrigger = 'dynasty-' + id + '-' + p.id;
            dynastyMessage = '';
            render();
          }, { id: 'dynasty-' + id + '-' + p.id, disabled: (off.negotiations[p.id] || 0) >= 3 })])) :
        el('p', '', '현재 협상할 선수가 없습니다.'));
      let negotiation;
      if (target) {
        const desired = Draft.desired(target);
        const salary = el('input');
        salary.type = 'number';
        salary.id = 'dynasty-offer-salary';
        salary.min = 50;
        salary.max = 1200;
        salary.step = 1;
        salary.value = desired.salary;
        const slider = el('input');
        slider.type = 'range';
        slider.min = salary.min;
        slider.max = salary.max;
        slider.step = salary.step;
        slider.value = salary.value;
        const amount = el('output','','제안 연봉 ' + money(desired.salary));
        amount.htmlFor = salary.id;
        slider.setAttribute('aria-label','연봉 조정');
        const showSalary = () => { amount.value = '제안 연봉 ' + money(Number(salary.value)); };
        slider.oninput = () => { salary.value = slider.value; showSalary(); };
        salary.oninput = () => { if (salary.value) slider.value = salary.value; showSalary(); };
        const years = picker('dynasty-offer-years', [1,2,3,4,5].map(n => [n,n + '년']), String(desired.years), '계약 기간');
        const role = picker('dynasty-offer-role', Object.entries(Dynasty.roleName), desired.rolePromise, '역할 약속');
        negotiation = el('dialog','manager-panel dynasty-dialog dynasty-fa-dialog');
        negotiation.id = 'dynasty-fa-dialog';
        negotiation.setAttribute('aria-labelledby','dynasty-fa-heading');
        const close = () => {
          faTarget = null;
          render();
          root.querySelector('#' + faTrigger)?.focus();
        };
        negotiation.oncancel = event => { event.preventDefault(); close(); };
        const renewing = target.prevTeam === model.team;
        const cap = renewing ? model.dynasty.softCap : model.dynasty.salaryCap;
        const remaining = cap - Dynasty.payroll(model,model.team);
        const title = el('h2','',target.name + ' · 계약 협상');
        title.id = 'dynasty-fa-heading';
        add(negotiation,add(el('header','dynasty-fa-profile'), title,playerCard(target),
          el('p','', '현재 기량 ' + Math.round(Dynasty.rating(target)) + ' · 희망 연봉 ' + money(desired.salary) +
            ' · ' + desired.years + '년 · ' + Dynasty.roleName[desired.rolePromise]),
          el('p','', '잔여 샐러리캡 ' + money(remaining) + ' / ' + money(cap) + (renewing ? ' · 재계약 소프트캡' : '')),
          action('협상 닫기',close,{ id:'dynasty-fa-close' })),
          el('p', 'manager-hint', '협상 ' + (off.negotiations[target.id] || 0) + '/3회'),
          dynastyMessage && el('p','dynasty-message',dynastyMessage),
          add(el('div', 'dynasty-controls'), add(el('label'), '연봉 입력 (100 = 1억 원)', salary), slider, amount,
            add(el('label'), '계약 기간', years), add(el('label'), '역할 약속', role),
            action('계약 제안', () => change(() => {
              const result = Manager.offerContract(model, target.id, {
                salary: Number(salary.value), years: Number(years.value), rolePromise: role.value
              });
              dynastyMessage = result.text;
              if (result.accepted) faTarget = null;
            }), { id: 'dynasty-offer-submit', primary: true, disabled: (off.negotiations[target.id] || 0) >= 3 })));
      }
      return add(el('div', 'manager-stack'), outlookStrip(true), finances(), negotiation, compare.panel,
        card('계약 완료 ' + allOwned.length + '명', allOwned.length && el('p', '', allOwned.map(p => p.name).join(' · '))),
        lists('우리 구단 재계약 대상', renewed, 'renew'), lists('리그 자유계약 시장', market, 'fa'),
        add(el('div', 'manager-actions'),
          action('AI 자동 재계약', () => change(() => { dynastyMessage = Manager.autoRenew(model) + '명 재계약을 마쳤습니다.'; }),
            { id: 'dynasty-auto-renew', disabled: !renewed.length }),
          action('FA 다음 라운드', () => change(() => {
            Manager.nextFaRound(model);
            dynastyMessage = '';
            faTarget = null;
          }), { id: 'dynasty-fa-round' }), offButton('FA 마감 · 신인 드래프트', 'dynasty-next-draft')));
    }

    function draftPage(off) {
      const pick = off.draftOrder[off.draftPickIndex];
      const club = model.dynasty.clubs[model.team];
      const press = off.pressOrder || Draft.mediaBoard(off.draftPool.map(id => model.players[id]),model.seed);
      const available = new Set(off.draftPool);
      const pool = press.map((id,index) => ({ p:model.players[id],rank:index + 1 })).filter(({ p }) =>
        p && available.has(p.id) && (draftFilter === 'all' || p.role === draftFilter));
      const compare = playerComparison(pool.map(({p}) => p), 'draft');
      const members = Dynasty.roster(model,model.team);
      const positions = ['C','1B','2B','3B','SS','LF','CF','RF','SP','RP','CL'];
      const missing = new Set(positions.filter(pos => members.filter(p => (p.pitcherRole || p.pos) === pos && Dynasty.rating(p) >= 65).length <
        (pos === 'SP' ? 4 : pos === 'RP' ? 2 : 1)));
      const filter = picker('dynasty-draft-filter', [['all','전체'],['batter','야수'],['pitcher','투수']], draftFilter,
        '포지션 필터', value => { draftFilter = value; render(); });
      const translate = { school: '고교', college: '대학', independent: '독립·해외', story: '마이 스타' };
      return add(el('div', 'manager-stack'), outlookStrip(), card('신인 드래프트 · ' + pick.round + '라운드',
        el('p', 'manager-hint', (off.draftPickIndex + 1) + '번째 지명 · ' + name(pick.owner) + ' · 정밀 조사 ' + club.scoutPoints + '회 남음'),
        add(el('div', 'manager-actions'), filter, offButton('남은 라운드 자동 지명', 'dynasty-draft-auto')),
        el('p','manager-hint','언론 예상 순위 · 구단 보강 우선 ' + ([...missing].map(Dynasty.positionName).join(' · ') || '없음')),
        compare.panel,
        table(['예상','유망주','현재 / 잠재','세부 툴 추정','아마추어 성적','조사','지명'], pool.map(({ p,rank }) => {
          const report = Draft.scout(p,model.team);
          return [rank,add(el('div'),add(el('label', 'manager-compare-check'), compare.check(p), el('strong','',p.name)),
            el('span','',' · ' + Dynasty.positionName(p.pitcherRole || p.pos) + ' · ' + translate[p.origin] + ' · ' + p.age + '세'),
            missing.has(p.pitcherRole || p.pos) && el('small','dynasty-need','보강 우선')),
            report.current.join('–') + ' / ' + report.potential.join('–') +
            (report.grade ? ' · ' + report.grade + ' · ' + growthName[report.growthType] : ''),
            Draft.toolGrades(p,model.team).map(([key,grade]) => statLabel(key) + ' ' + grade).join(' · '),
            p.amateurLine,action('조사',() => change(() => Manager.scoutProspect(model,p.id)),
              { id:'dynasty-scout-' + p.id,disabled:!club.scoutPoints || report.times === 2 }),
            action('지명',() => change(() => Manager.draftSelect(model,p.id)), { id:'dynasty-pick-' + p.id,primary:p.origin === 'story' })];
        }))), card('지명 기록', off.picks.length ? table(['라운드','구단','선수'], [...off.picks].reverse().map(p =>
          [p.round, short(p.owner), p.name + ' · ' + Dynasty.positionName(p.pos)])) : el('p', '', '첫 지명을 기다립니다.')));
    }

    function campPage(off) {
      const club = model.dynasty.clubs[model.team];
      const options = Dynasty.BUDGETS.map(n => [n, money(n)]);
      const scouts = picker('dynasty-scout-budget', options, String(club.scoutBudget), '스카우트 예산');
      const development = picker('dynasty-dev-budget', options, String(club.devBudget), '육성 예산');
      const goal = picker('dynasty-season-goal', [['playoffs','포스트시즌'],['title','한국시리즈 우승'],['development','유망주 육성']],
        club.goal || 'playoffs', '시즌 목표');
      const story = el('input');
      story.type = 'checkbox';
      story.checked = model.dynasty.allowStory;
      story.id = 'dynasty-camp-story';
      const save = () => Manager.campPlan(model, { scoutBudget: Number(scouts.value), devBudget: Number(development.value),
        goal: goal.value, allowStory: story.checked });
      for (const control of [scouts,development,goal,story]) control.addEventListener('change', () => change(save));
      const length = picker('dynasty-next-length', Manager.LENGTHS.map(n => [n, n + '경기']), String(model.games), '다음 시즌 경기 수');
      const opener = Manager.calendar(model, data)[0].find(game => [game.home,game.away].includes(model.team));
      const changes = [...off.growthReport].sort((a,b) => b.delta - a.delta);
      const transition = p => p.before === undefined ? String(p.delta) : p.before + ' → ' + p.after;
      const signed = n => (n > 0 ? '+' : '') + n;
      const shortReport = (title,rows) => card(title,rows.length ? table(['선수','기량','변화'],rows.map(p =>
        [p.name,transition(p),signed(p.delta)])) : el('p','','해당 선수 없음'));
      const focus = off.focus || {};
      const invites = off.invites || [];
      const candidates = Dynasty.roster(model,model.team).filter(p => p.rosterTier === 'minors' || p.age <= 25);
      return add(el('div', 'manager-stack'),
        add(el('div','dynasty-camp-open'),card('개막전 · ' + short(opener.away) + ' vs ' + short(opener.home),
          add(el('div','manager-actions'),length,action((model.season + 1) + '시즌 개막',() => change(() => {
            Manager.nextSeason(model,data,Number(length.value));
            tab = 'roster';
            dynastyMessage = '';
            window.scrollTo(0,0);
          }),{ id:'dynasty-opening-day',primary:true })))),
        add(el('div','dynasty-camp-summary'),shortReport('급성장 TOP 3',changes.filter(p => p.delta > 0).slice(0,3)),
          shortReport('노화 주의',changes.filter(p => p.delta < 0).slice(-3).reverse())),
        add(el('details','manager-card'),el('summary','','성장과 노화 리포트 전체'),
          table(['선수','포지션','나이','전 → 후','세부 능력 변화'],changes.map(p => [
            p.name,Dynasty.positionName(p.pos),p.age + '세',transition(p),
            Object.entries(p.stats || {}).filter(([,n]) => n).map(([key,n]) => statLabel(key) + ' ' + signed(n)).join(' · ') || '—'
          ]))),
        card('중점 육성과 1군 캠프 초청',el('p','manager-hint','중점 육성 ' + Object.keys(focus).length +
          '/3명 · 선택 능력 최대 +2 · 초청 선수는 개막 시 1군 빈자리에 등록'),
          table(['선수','포지션','중점 육성','캠프 초청'],candidates.map(p => [
            p.name + ' · ' + p.age + '세',Dynasty.positionName(p.pitcherRole || p.pos),
            p.age <= 25 ? picker('dynasty-focus-' + p.id,[['','선택 없음'],...Object.keys(p.stats).map(key => [key,statLabel(key)])],
              focus[p.id] || '','중점 능력',key => change(() => Manager.setCampFocus(model,p.id,key))) : '—',
            p.rosterTier === 'minors' ? action(invites.includes(p.id) ? '초청 취소' : '1군 캠프 초청',
              () => change(() => Manager.toggleCampInvite(model,p.id)),{ id:'dynasty-invite-' + p.id,primary:invites.includes(p.id) }) : '—'
          ]))),
        card('개막 로스터', add(el('div','manager-actions'), action('자동 로스터 최적화', () => change(() =>
          Manager.optimizeDynastyRoster(model, model.team)), { id:'dynasty-optimize' })),
          add(el('details'), el('summary','','1군'), dynastyRosterPage('active')),
          add(el('details'), el('summary','','2군'), dynastyRosterPage('minors'))),
        card('시즌 계획', add(el('div','dynasty-controls'), add(el('label'),'스카우트 예산',scouts), add(el('label'),'육성 예산',development),
          add(el('label'),'시즌 목표',goal), add(el('label','dynasty-check'),story,'이야기 모드 선수 등장'))));
    }

    function offseasonPage() {
      const pages = [
        ['off_retire','은퇴와 영구결번',retirementPage], ['off_fa','재계약과 자유계약',freeAgencyPage],
        ['off_draft','신인 드래프트',draftPage], ['off_camp','스프링캠프',campPage]
      ];
      const phase = pages.find(([id]) => id === model.phase);
      const off = model.dynasty.offseason;
      let trade;
      if (model.phase !== 'off_retire') {
        trade = add(el('details','manager-card'), el('summary','','오프시즌 트레이드'), tradePage());
        trade.open = offseasonTradeOpen;
        trade.ontoggle = () => { if (trade.isConnected) offseasonTradeOpen = trade.open; };
      }
      return add(el('div','manager-stack dynasty-page'),
        add(el('header','manager-header mg-panel mg-panel-accent'), art(byClub[model.team].logo, short(model.team), 'manager-emblem'),
          add(el('div'), el('small','mg-ribbon',model.season + '시즌 오프시즌'), el('h1','',phase[1]))),
        add(el('ol','dynasty-steps'), ...pages.map(([id,label]) => {
          const step = el('li','',label);
          if (id === model.phase) step.setAttribute('aria-current','step');
          return step;
        })),
        dynastyMessage && el('p','dynasty-message',dynastyMessage), phase[2](off),
        trade,
        add(el('div','manager-actions'), action('슬롯 선택',open), action('남은 오프시즌 위임 후 개막',() => change(() => {
          Manager.delegateOffseason(model,data,GameSave.loadLegends());
          tab = 'roster';
          dynastyMessage = '';
        }), { id: 'dynasty-delegate' })));
    }

    function dynastyRosterPage(tier) {
      const team = model.team;
      const active = Dynasty.roster(model, team, 'active');
      const minors = Dynasty.roster(model, team, 'minors');
      const players = Dynasty.roster(model, team, tier).sort(Dynasty.ranked);
      const options = { active: ['minors','2군 강등'], minors: ['active','1군 콜업'] };
      const command = (p, to, title) => action(title, () => change(() => Manager.dynastyRosterMove(model,p.id,to)),
        { id: 'dynasty-roster-' + to + '-' + p.id, disabled: Boolean(model.live) });
      return add(el('div','manager-stack'),
        el('p','manager-hint','1군 ' + active.length + '/' + Dynasty.ACTIVE + ' · 2군 ' + minors.length + '/' + Dynasty.MINORS),
        players.length ? table(['선수','포지션','기량 / 잠재','계약','상태','등록'], players.map(p => {
          const [low,high] = Draft.clubPotential(p,model.dynasty.clubs[team].scoutBudget);
          const potential = low === high ? low : low + '–' + high;
          return [p.name + ' · ' + p.age + '세', Dynasty.positionName(p.pitcherRole || p.pos),
            Math.round(Dynasty.rating(p)) + ' / ' + potential, money(p.contract.salary) + ' · ' + p.contract.years + '년',
            p.injured ? '부상 ' + p.injured + '경기' : p.demoteCooldown ? '콜업 대기 ' + p.demoteCooldown + '경기' : '등록',
            add(el('div','manager-actions'), options[tier] && command(p,...options[tier]),
              tier === 'active' && p.injured >= 3 && command(p,'il','IL 등록'),
              tier === 'minors' && model.phase === 'off_camp' && command(p,'free','방출'))];
        })) : el('p','','해당 명단에 선수가 없습니다.'));
    }

    function showTradeProfile(player, info, trigger) {
      const dialog = el('dialog','dynasty-dialog');
      dialog.id = 'dynasty-trade-detail';
      dialog.setAttribute('aria-labelledby','dynasty-trade-detail-title');
      const title = el('h2','',player.name + ' · 선수 상세');
      title.id = 'dynasty-trade-detail-title';
      add(dialog,title,el('p','manager-hint',info.join(' · ')),playerCard(player),
        action('닫기',() => dialog.close(),{ id:'dynasty-close-profile' }));
      dialog.onclose = () => { dialog.remove(); trigger.focus(); };
      root.append(dialog);
      dialog.showModal();
    }

    function tradePage() {
      const others = data.teams.filter(club => club.id !== model.team);
      tradeClub ||= others[0].id;
      const deadline = model.dynasty.tradeDeadlineRound;
      const status = model.phase === 'regular' ?
        (model.round < deadline ? '정규시즌 ' + deadline + '경기 종료 시 마감 · ' + (deadline - model.round) + '경기 남음' : '정규시즌 트레이드 마감') :
        offseason() ? '오프시즌 선수 시장' : '트레이드 기간 종료';
      const club = picker('dynasty-trade-club', others.map(t => [t.id,t.name]), tradeClub, '협상 구단', value => {
        tradeClub = value;
        tradeAsk.clear();
        tradeReply = '';
        render();
      });
      const isOpen = Trade.marketOpen(model,tradeClub);
      const assetOptions = (team, selection, side) => {
        const items = Trade.assets(model,team).sort((a,b) => {
          if (a.player && b.player) return Dynasty.ranked(a.player,b.player);
          return Number(Boolean(b.player)) - Number(Boolean(a.player));
        });
        for (const id of selection) if (!items.some(item => item.id === id)) selection.delete(id);
        const list = el('fieldset','dynasty-trade-assets');
        list.append(el('legend','',short(team)));
        for (const { id,player,orig,round } of items) {
          const input = el('input');
          input.type = 'checkbox';
          input.id = 'dynasty-trade-' + side + '-' + id;
          input.checked = selection.has(id);
          input.disabled = !isOpen;
          input.onchange = () => {
            if (input.checked && selection.size >= 3) {
              input.checked = false;
              warning = '한 구단에서 세 자산까지 선택하세요.';
              render();
              return;
            }
            if (input.checked) selection.add(id);
            else selection.delete(id);
          };
          if (!player) {
            list.append(add(el('label'),input,short(orig) + ' ' + round + '라운드 지명권'));
            continue;
          }
          const own = team === model.team;
          const report = Draft.scout(player,model.team);
          const potential = own ? Draft.clubPotential(player,model.dynasty.clubs[team].scoutBudget) : report.potential;
          const grade = Draft.grade((potential[0]+potential[1])/2);
          input.setAttribute('aria-label',player.name + ' 교환 자산 선택');
          const info = [Dynasty.positionName(player.pitcherRole || player.pos),player.age + '세',
            '기량 ' + (own ? Math.round(Dynasty.rating(player)) : report.current.join('–')),
            '잠재 ' + grade + (own ? '' : ' 추정'),money(player.contract.salary) + ' · 잔여 ' + player.contract.years + '년'];
          if (player.rosterTier === 'il') info.push('부상자 명단');
          const detail = action(player.name,event => showTradeProfile(player,info,event.currentTarget),
            { id:'dynasty-trade-profile-' + id });
          list.append(add(el('div','dynasty-trade-row'),input,add(el('div'),detail,el('small','',info.join(' · ')))));
        }
        return list;
      };
      const attitude = model.dynasty.clubs[tradeClub].stance;
      const waiting = model.phase === 'regular' && (model.dynasty.clubs[model.team]?.tradeRejections?.[tradeClub]?.until || 0) > model.round;
      const deal = card('트레이드',
        el('p','manager-hint',status + (waiting ? ' · 이 구단과 협상 대기 중' : '')),
        add(el('div','manager-actions'),club,el('strong','',Trade.label[attitude])),
        add(el('div','dynasty-trade-columns'),assetOptions(model.team,tradeSend,'send'),assetOptions(tradeClub,tradeAsk,'ask')),
        tradeReply && el('p','dynasty-message',tradeReply),
        action('트레이드 제안', () => change(() => {
          const result = Manager.trade(model,data,tradeClub,[...tradeSend],[...tradeAsk]);
          tradeReply = result.text;
          if (result.accepted) { tradeSend.clear(); tradeAsk.clear(); }
        }), { id: 'dynasty-trade-submit', primary:true, disabled:!isOpen }));
      return deal;
    }

    function dynastyHistoryPage() {
      const { leagueHistory = [], clubs, careerArchive = {} } = model.dynasty;
      const mine = clubs[model.team];
      const won = season => season.champion === model.team;
      const trophies = leagueHistory.filter(won);
      const dynasty = leagueHistory.some((_,i) => leagueHistory.slice(Math.max(0,i-4),i+1).filter(won).length >= 3);
      const retired = mine.retiredNumbers || [];
      const statistics = [
        ['안타','hits'],['홈런','hr'],['타점','rbi'],['도루','steals'],['최고 시즌 타율','bestAvg',rate],
        ['승리','wins'],['세이브','saves'],['탈삼진','strikeouts'],['최저 시즌 ERA','bestEra',n => n.toFixed(2),true]
      ];
      const career = new Map(Object.entries(careerArchive).filter(([key,p]) => p.team === model.team ||
        key.startsWith(model.team + ':')).map(([key,p]) => [p.id || key.split(':').at(-1),p]));
      for (const p of Dynasty.roster(model,model.team)) {
        if (p.career && !career.has(p.id)) career.set(p.id,{ ...p.career,name:p.name,role:p.role });
      }
      const history = [...leagueHistory].reverse();
      return add(el('div','manager-stack'),
        card('구단 역사 · 우승 ' + trophies.length + '회',
          dynasty && el('strong','dynasty-award','왕조 달성'),
          trophies.length ? add(el('div','dynasty-trophies'), ...trophies.map(s => add(el('div','dynasty-trophy'),
            art(byClub[model.team].logo,short(model.team),'manager-emblem'),el('strong','',s.season + '시즌 우승')))) :
            el('p','','우승 트로피가 아직 없습니다.'),
          history.length && table(['시즌','정규 순위','승패','결과','리그 우승'], history.map(s => {
            const row = s.clubs[model.team];
            return [s.season, s.myRank + '위', row ? row.wins + '승 ' + row.losses + '패 ' + row.ties + '무' : '—',
              row?.outcome || '—',name(s.champion)];
          }))),
        finances(), card('영구결번', retired.length ? add(el('div','dynasty-trophies'), ...retired.map(p =>
          add(el('article','dynasty-trophy'), personality({ ...p,id:p.playerId,role:p.pos === 'P' ? 'pitcher' : 'batter' }),
            el('strong','','#' + p.number + ' ' + p.name),
            el('small','',p.season + '시즌 · ' + Dynasty.positionName(p.pos) + ' · 우승·수상 ' + p.honors + '회'),
            el('small','',League.statSummary(p.career && { ...p.career,role:p.pos === 'P' ? 'pitcher' : 'batter' }))))) :
          el('p','','헌액된 선수가 없습니다.')),
        card('구단 통산 기록', ...statistics.map(([label,key,format = n => String(n),ascending = false]) => {
          const pitching = ['wins','saves','strikeouts','bestEra'].includes(key);
          const leaders = [...career.values()].filter(p => p.role === (pitching ? 'pitcher' : 'batter') && Number.isFinite(p[key]) && (key !== 'steals' || p[key] > 0))
            .sort((a,b) => (a[key]-b[key]) * (ascending ? 1 : -1)).slice(0,5);
          const summary = leaders.length ? label + ' · ' + leaders[0].name + ' ' + format(leaders[0][key]) : label;
          return add(el('details'),el('summary','',summary),leaders.length ?
            table(['선수',label],leaders.map(p => [p.name,format(p[key])])) : el('p','','기록된 선수가 없습니다.'));
        })),
        card('리그 시즌 연감', history.length ? table(['시즌','우승','MVP','신인왕','한국시리즈 MVP'], history.map(s =>
          [s.season,name(s.champion),s.mvp || '—',s.rookie || '—',s.seriesMvp || '—'])) : el('p','','완료된 시즌이 없습니다.')),
        card('리그 소식', model.news.length ? add(el('ul','dynasty-news'),...model.news.map(item => el('li','',item))) :
          el('p','','아직 새 소식이 없습니다.')));
    }

    function bracketPage() {
      if (!model.bracket) return card('포스트시즌', el('p', '', '정규시즌 종료 시 상위 5개 구단이 진출합니다.'));
      const result = card('포스트시즌 대진표', LeagueUI.bracket(model.bracket, data.teams));
      if (model.latestResult || model.lastResult) {
        const recent = model.latestResult || model.lastResult;
        result.append(el('p', '', '최근 경기 · ' + short(recent.away) + ' ' + recent.awayRuns + '–' + recent.homeRuns + ' ' + short(recent.home)));
      }
      for (const stage of [...model.bracket.history, model.bracket.current].filter(Boolean)) {
        if (!stage.games.length) continue;
        const detail = el('details');
        add(detail, el('summary', '', stage.name + ' 경기별 기록'), table(['경기', '원정', '점수', '홈'],
          stage.games.map((game, i) => [i + 1, name(game.away), game.awayRuns + '–' + game.homeRuns, name(game.home)])));
        result.append(detail);
      }
      return result;
    }

    function seasonPage() {
      if (model.phase !== 'summary') return bracketPage();
      const champion = model.bracket.champion;
      const awards = model.awards;
      const celebrate = LeagueUI.champion(byClub[champion], model.bracket.history.at(-1), awards.seriesMvp, Object.values(model.players), [['시즌 MVP', awards.mvp], ['신인왕', awards.rookie]]);
      const winners = [
        ['MVP', awards.mvp], ['신인왕', awards.rookie], ['한국시리즈 MVP', awards.seriesMvp],
        ...awards.gloves.map(winner => ['골든글러브 · ' + Dynasty.positionName(winner.pos), winner])
      ];
      const list = table(['부문', '선수', '구단', '주요 성적'], winners.map(([label, player]) =>
        [label, player?.name || '해당 선수 없음', player ? name(player.team) : '—', League.statSummary(player)]));
      const length = picker('manager-next-length', Manager.LENGTHS.map(n => [n, n + '경기']), String(model.games), '다음 시즌 경기 수');
      if (model.dynasty) {
        return add(el('div', 'manager-stack'), celebrate, finances(), card('시즌 시상', list),
          add(el('div', 'manager-actions'), offButton('오프시즌 시작', 'manager-offseason-start'),
            action('오프시즌 위임 후 개막', () => change(() => {
              Manager.delegateOffseason(model, data, GameSave.loadLegends());
              tab = 'roster';
            }), { id: 'manager-offseason-skip' })), bracketPage());
      }
      return add(el('div', 'manager-stack'), celebrate,
        add(el('div', 'manager-actions manager-champion-actions'), length, action('다음 시즌 시작', () => change(() => {
          Manager.nextSeason(model, data, Number(length.value));
          tab = 'roster';
          window.scrollTo(0, 0);
        }), { id: 'manager-next-season', primary: true })), card('시즌 시상', list), bracketPage());
    }

    function finishResults(state, { brief = false } = {}) {
      if (!state.live) Manager.startGame(state, data);
      if (brief && state.dynasty) state.live.brief = true;
      const { match } = state.live;
      while (!match.state.finished) {
        const current = Manager.context(state, data);
        // The decision stream stays separate from pitch and batted-ball rolls.
        const runnerRng = Sim.seededRandom(match.seed ^ Math.imul(match.plays + 1, 0x4cf5ad43));
        const steal = Sim.autoSteal(current, runnerRng);
        if (steal) Manager.manualPlay(state, steal, data, { pitch: false });
        else Manager.step(state, data, null, { unattended: true });
      }
      const park = Stadium.environment(match.fixture.stadiumId || match.fixture.home, match.seed, { postseason: Boolean(match.fixture.series) });
      if (park) GameSave.recordStadium(park.stadium.id, { ...park, homeRun: match.longestHomeRun });
      return Manager.complete(state, data);
    }

    function beginGame(resultsOnly = false) {
      if (!playable()) return;
      const fresh = !model.live;
      if (!model.live) Manager.startGame(model, data);
      model.adjustments.keyLimit = keyLimit();
      spoken = '';
      if (resultsOnly) {
        finishResults(model);
        checkpoint();
        finishView(!driving());
        return;
      }
      checkpoint();
      playing = false;
      enter('live');
      const match = model.live.match;
      const start = () => {
        if (view !== 'live' || model?.live?.match !== match) return;
        playing = true;
        if (match.fixture.series) GameAudio.play('crowd');
        render();
        reschedule();
      };
      if (fresh && broadcast) {
        const [away, home] = match.teams;
        const standings = Manager.standings(model, data);
        const teamRecord = id => {
          const rank = standings.findIndex(row => row.id === id);
          const row = standings[rank];
          return row && { ...row, rank: rank + 1, draws: row.ties };
        };
        const h2h = { awayWins: 0, homeWins: 0, draws: 0 };
        for (const game of model.results) {
          if (![game.away, game.home].includes(away.id) || ![game.away, game.home].includes(home.id)) continue;
          if (game.awayRuns === game.homeRuns) h2h.draws++;
          else {
            const winner = game.awayRuns > game.homeRuns ? game.away : game.home;
            if (winner === away.id) h2h.awayWins++;
            else h2h.homeWins++;
          }
        }
        broadcast(match, start, { seasonRecords: model.records,
          records: { away: teamRecord(away.id), home: teamRecord(home.id), h2h } });
      } else start();
    }

    function latestResult() {
      const game = model.latestResult || model.bracket?.current?.games.at(-1) ||
        model.bracket?.history.at(-1)?.games.at(-1) || model.lastResult;
      return game ? name(game.away) + ' ' + game.awayRuns + '–' + game.homeRuns + ' ' + name(game.home) : '';
    }

    function finishView(audio = true) {
      stop();
      const finished = model.phase === 'summary';
      tab = finished ? 'postseason' : audio && model.lastGameReport ? 'result' :
        model.phase === 'postseason' ? 'postseason' : 'schedule';
      if (audio && model.lastGameReport?.mvp) {
        const report = model.lastGameReport;
        mvpReward = { report, notice: GameProgress.grantMvp(report.mvp.id) };
      }
      enter('hub');
      GameProgress.manager(model);
      if (audio && !finished && model.lastResult?.id === model.latestResult?.id) {
        const result = model.lastResult;
        const winner = result.homeRuns > result.awayRuns ? result.home : result.away;
        if (winner === model.team) GameAudio.score('victory', 120, 'manager');
      }
      if (audio && finished && model.bracket.champion === model.team) {
        GameAudio.play('victory');
        GameAudio.say('ks_win', 3);
      }
    }

    function syncGameMusic(cue = null) {
      const { state } = model.live.match;
      const pressure = GameAudio.updateCrowd(state, !driving());
      GameAudio.score(cue || pressure ? 'clutch' : 'game', 450);
    }

    function introduceBatter() {
      const { match } = model.live;
      const current = Manager.context(model, data);
      const order = match.order[current.side];
      const key = match.fixture.id + ':' + current.side + ':' + order + ':' + current.batter.id;
      if (key === announcedPlate || model.adjustments.speed === 'turbo') return;
      const introduction = GameAudio.batterIntro(current.batter, order);
      if (introduction) {
        announcedPlate = key;
        if (!spoken) spoken = introduction;
      }
    }

    function announcePlay(outcome) {
      if (!outcome || driving()) return;
      const { play } = outcome;
      const match = model.live.match;
      if (play.kind === 'homeRun') {
        const park = Stadium.get(match.fixture.stadiumId || match.fixture.home);
        if (park) GameSave.recordStadium(park.id, { homeRun: match.longestHomeRun });
      }
      if (play.kind === 'steal' && model.live.match.teams[Rules.battingSide(outcome.previous)].id === model.team) {
        GameProgress.unlock('manager-steal');
      }
      const voice = GameAudio.call(play.kind, { game: play.state, runs: play.runs });
      const pool = CAPTIONS[play.kind];
      const index = captionChoices.get(play.kind) || 0;
      if (pool) captionChoices.set(play.kind, (index + 1) % pool.length);
      const fallback = pool?.[index] || (Rules.LABELS[play.kind] || '플레이 종료') + '.';
      const score = play.runs ? ' ' + play.runs + '득점.' : '';
      const change = play.halfEnded && !play.state.finished ? ' ' + play.state.inning + '회 ' + homeLabel(play.state) + ' 시작.' : '';
      spoken = (voice && voice !== spoken ? voice : fallback + score) + change;
      if (play.kind === 'strikeout') GameAudio.play('mitt');
      else if (Object.hasOwn(Rules.HITS, play.kind)) GameAudio.play('hit');
      if (play.kind === 'homeRun') { GameAudio.play('fireworks'); GameAudio.play('crowd'); }
      if (play.runs) GameAudio.chant(model.live.match.teams[Rules.battingSide(outcome.previous)].id);
    }

    function runStep(tactic, { honorPause = false, resume = false } = {}) {
      const cue = Manager.keyMoment(model, data);
      if (honorPause && cue) {
        stop();
        pausedCue = cue;
        League.markBroadcastKey(model.live.match);
        syncGameMusic(cue);
        Manager.dismiss(model, data, true);
        checkpoint();
        if (!driving()) {
          GameAudio.play('tension');
          const game = model.live.match.state;
          const code = game.inning >= game.innings ? 'ninth_inning' : 'risp_crisis';
          spoken = GameAudio.say(code, 2) || cue.title;
        }
        render();
        return;
      }
      pausedCue = null;
      if (resume) Manager.dismiss(model, data);
      introduceBatter();
      const result = Manager.step(model, data, tactic);
      announcePlay(result);
      if (model.live.match.state.finished) {
        Manager.complete(model, data);
        checkpoint();
        finishView();
      } else {
        if (!honorPause || performance.now() - lastCheckpoint >= 1200) checkpoint();
        syncGameMusic();
        render();
      }
    }

    function reschedule() {
      clearTimeout(timer);
      if (!playing || direct || view !== 'live') return;
      timer = setTimeout(() => {
        try {
          runStep(null, { honorPause: true });
          reschedule();
        } catch (error) {
          warning = error.message;
          stop();
          render();
        }
      }, Manager.SPEEDS[model.adjustments.speed]);
    }

    function startDirect() {
      if (direct || driving() || !model.live) return;
      stop();
      pausedCue = null;
      Manager.dismiss(model, data);
      const live = model.live;
      const options = Manager.context(model, data);
      const match = live.match;
      const half = options.game.half;
      const inning = options.game.inning;
      const order = match.order[options.side];
      direct = true;
      checkpoint();
      startScene(match, {
        mode: 'manager', role: options.batting ? 'batter' : 'pitcher', seasonRecords: model.records,
        label: '감독 모드 · ' + (options.batting ? '직접 타격' : '직접 투구') + ' · ' + inning + '회 ' + homeLabel(options.game),
        context: () => Manager.context(model, data),
        pause: current => current.state.half === half && current.state.inning === inning && current.order[options.side] === order,
        apply: (result, options) => Manager.manualPlay(model, result, data, options),
        skip: () => Manager.step(model, data),
        checkpoint,
        exit: () => { direct = false; checkpoint(); enter('hub'); },
        complete: () => {
          direct = false;
          spoken = model.live.log.at(-1)?.text || '';
          if (match.state.half !== half || match.state.inning !== inning) spoken = match.state.inning + '회 ' + homeLabel(match.state) + ' 시작';
          if (model.live.match.state.finished) {
            Manager.complete(model, data);
            checkpoint();
            finishView();
          } else {
            checkpoint();
            enter('live');
          }
        }
      });
    }

    function scoreboard(match) {
      const game = match.state;
      const halves = ['원정', '홈'];
      const score = el('div', 'manager-scoreboard');
      for (const [side, team] of match.teams.entries()) {
        const box = add(el('div', 'manager-scoreclub'), art(team.logo, team.short), add(el('span'), el('small', '', halves[side]),
          add(el('strong', 'manager-score-name'), el('span', 'manager-score-full', team.name),
            el('span', 'manager-score-short', (team.name || '').split(' ').pop() || team.short))), el('b', '', game.scores[side]));
        box.style.setProperty('--manager-club', team.colors[0]);
        score.append(box);
      }
      const bases = el('span', 'manager-bases');
      bases.setAttribute('role', 'img');
      const occupied = game.bases.flatMap((runner, index) => runner == null ? [] : [index + 1 + '루']);
      bases.setAttribute('aria-label', occupied.length ? '주자 ' + occupied.join(', ') : '주자 없음');
      game.bases.forEach(runner => bases.append(el('i', runner == null ? '' : 'occupied')));
      return add(score, add(el('div', 'manager-scorestate'), bases,
        add(el('div', 'manager-count'), el('strong', '', game.inning + '회 ' + homeLabel(game)),
          el('span', '', 'B ' + game.balls + ' · S ' + game.strikes + ' · O ' + game.outs))));
    }

    const tacticKeys = ['swingAway', 'bunt', 'steal', 'hitAndRun', 'intentionalWalk'];
    const subKeys = ['pinchHit', 'pinchRun', 'pitcherChange'];
    const cardArt = {
      comeback_roar: ['passive-contact', 'rare'], shutout_will: ['passive-stamina', 'rare'],
      all_out_swing: ['passive-power', 'rare'], speed_storm: ['passive-speed', 'rare'],
      iron_defense: ['passive-control', 'common'], ace_awakening: ['passive-stamina', 'legendary'],
      patient_eye: ['passive-contact', 'common'], miracle_ninth: ['passive-mental', 'legendary']
    };
    let liveUI;

    function cardArtwork(skill) {
      const [icon, rarity] = cardArt[skill.id] || ['passive-mental', 'common'];
      const tile = el('article', 'manager-card-option');
      tile.dataset.rarity = rarity;
      tile.append(art('img/skills/' + icon + '.png', '✦', 'manager-deck-icon'));
      return tile;
    }

    function duelCard(player, label, stats, keys, custom = '') {
      const badges = el('div', 'manager-skill-icons');
      for (const id of player.skills || []) {
        const skill = skills[id];
        if (!skill) continue;
        const icon = art(skill.icon, '✦', 'manager-skill-icon');
        icon.title = skill.name;
        badges.append(icon);
      }
      const grades = add(el('span', 'manager-duel-grades'), ...keys.map(key => {
        const value = player.stats[key];
        const grade = Career.grade(key, value);
        return el('span', 'grade grade-' + grade, statLabel(key) + ' ' + grade + ' ' + value);
      }));
      return add(el('span', 'manager-duel-player ' + custom), personality(player),
        add(el('span', 'manager-duel-meta'), el('small', 'mg-ribbon', label), el('strong', '', player.name),
          stats && add(el('small', 'manager-duel-stats'), ...stats.split(' · ').map(
            (text, index) => el('span', '', (index ? ' · ' : '') + text))), grades, badges));
    }

    function substitutionRow(key, players, runners) {
      const pitchers = key === 'pitcherChange';
      const row = el('section', 'manager-sub-row');
      const list = el('div', 'manager-sub-list');
      list.setAttribute('aria-label', Manager.TACTICS[key] + ' 후보');
      const apply = action('교체', () => {
        stop();
        change(() => Manager.replace(model, key, row.dataset.player, runners.length ? Number(row.dataset.base) : null, data));
      }, { id: 'manager-apply-' + key, disabled: true });
      if (!players.length) { row.hidden = true; return row; }
      const pick = (container, kind, value, control) => {
        stop();
        row.dataset[kind] = value;
        for (const item of container.children) item.setAttribute('aria-pressed', String(item === control));
        apply.disabled = !row.dataset.player || (runners.length > 0 && row.dataset.base === undefined);
        refreshLive();
      };
      for (const player of players) {
        const control = action('', () => pick(list, 'player', player.id, control));
        control.dataset.player = player.id;
        control.setAttribute('aria-pressed', 'false');
        control.append(duelCard(player, Dynasty.positionName(player.pos), '', pitchers ? ['velo', 'control'] :
          key === 'pinchRun' ? ['speed', 'field'] : ['contact', 'power'], 'manager-sub-player'));
        list.append(control);
      }
      const bases = el('div', 'manager-sub-bases');
      for (const [i, name] of runners) {
        const control = action(name, () => pick(bases, 'base', i, control));
        control.setAttribute('aria-pressed', 'false');
        bases.append(control);
      }
      return add(row, el('strong', '', Manager.TACTICS[key]), runners.length && bases, scrollWindow(list, Manager.TACTICS[key]), apply);
    }

    function tacticsPanel(ui) {
      const controls = el('div', 'manager-actions manager-tactics');
      ui.tactics = tacticKeys.map(key => [key, action(Manager.TACTICS[key], () => {
        stop();
        change(() => runStep(key), false);
      }, { id: 'manager-tactic-' + key })]);
      controls.append(...ui.tactics.map(([, control]) => control));
      ui.subs = el('div', 'manager-substitutions');
      ui.subKeys = new Map();
      const limited = el('div', 'manager-cards');
      limited.tabIndex = 0;
      limited.setAttribute('aria-label', '감독 카드 가로 목록');
      ui.cards = data.managerCards.map(skill => {
        let held = false;
        let press;
        const control = action(skill.name, () => {
          if (held) { held = false; return; }
          stop();
          change(() => { Manager.useCard(model, skill.id, data); GameProgress.unlock('manager-card'); });
        }, { id: 'manager-card-' + skill.id });
        const details = el('small', '', (skill.id === 'miracle_ninth' ? '9회 이후 · ' : '') + skill.desc);
        const count = el('span', 'manager-card-count');
        const wrapper = add(cardArtwork(skill), control, details, count);
        wrapper.onpointerdown = event => {
          held = false;
          if (event.pointerType !== 'touch') return;
          press = setTimeout(() => {
            held = true;
            wrapper.classList.toggle('manager-card-highlight');
          }, 450);
        };
        for (const event of ['pointerup', 'pointercancel', 'pointerleave']) wrapper.addEventListener(event, () => clearTimeout(press));
        wrapper.oncontextmenu = event => event.preventDefault();
        limited.append(wrapper);
        return { skill, wrapper, control, count };
      });
      ui.cardHeading = el('h3', 'mg-ribbon');
      add(ui.cardRail, ui.cardHeading, scrollWindow(limited, '감독 카드'));
      return card('작전 지시', controls, ui.subs);
    }

    function refreshLive() {
      const ui = liveUI;
      const { match, log, last } = model.live;
      const game = match.state;
      ui.result.dataset.speed = model.adjustments.speed;
      model.adjustments.keyLimit = keyLimit();
      const current = Manager.context(model, data);
      const previousScore = ui.scores;
      const score = game.scores.join(':');
      ui.scores = score;
      ui.score.querySelectorAll('.manager-scoreclub > b').forEach((value, side) => { value.textContent = game.scores[side]; });
      ui.score.querySelector('.manager-count strong').textContent = game.inning + '회 ' + homeLabel(game);
      ui.score.querySelector('.manager-count span').textContent = 'B ' + game.balls + ' · S ' + game.strikes + ' · O ' + game.outs;
      const bases = ui.score.querySelector('.manager-bases');
      const occupied = game.bases.flatMap((runner, index) => runner == null ? [] : [index + 1 + '루']);
      bases.setAttribute('aria-label', occupied.length ? '주자 ' + occupied.join(', ') : '주자 없음');
      bases.querySelectorAll('i').forEach((base, i) => base.classList.toggle('occupied', game.bases[i] != null));
      if (previousScore !== undefined && previousScore !== score) {
        ui.score.classList.remove('manager-score-flash');
        ui.flash.classList.remove('manager-play-flash-on');
        void ui.score.offsetWidth;
        ui.score.classList.add('manager-score-flash');
        ui.flash.textContent = last?.kind === 'homeRun' ? '홈런!' : '득점!';
        ui.flash.classList.add('manager-play-flash-on');
      }
      if (ui.logEntry !== log.at(-1)) {
        ui.logEntry = log.at(-1);
        ui.notes.replaceChildren(...log.slice(-9).reverse().map(event => el('li', event.tactical ? 'manager-tactical' : '', event.text)));
      }
      if (!ui.game || ui.last !== last || ui.game.inning !== game.inning || ui.game.half !== game.half) {
        ui.line.replaceChildren(LeagueUI.lineScore(game, match.teams));
        ui.chance.replaceChildren(LeagueUI.probabilityChart(game, match.teams, match.broadcast));
        if (ui.last !== last && last?.outs) {
          const count = ui.score.querySelector('.manager-count span');
          count.classList.remove('broadcast-out-flash');
          void count.offsetWidth;
          count.classList.add('broadcast-out-flash');
        }
        animateField(ui, match, last, model.adjustments.speed);
        ui.last = last;
      }
      ui.game = game;
      if (playing && !driving() && model.adjustments.speed !== 'turbo' && !ui.batters.has(current.batter.id)) {
        ui.batters.add(current.batter.id);
        batterCard?.(ui.canvas.parentElement, current.batter, model.records[current.batter.id], match.teams[current.side],
          match.order[current.side] % 9 + 1);
      }
      ui.spoken.textContent = spoken || log.at(-1)?.text || '경기가 시작됩니다.';
      const hitter = match.box[current.batter.id];
      const arm = match.box[current.pitcher.id];
      const at = (match.order[current.side] % 9 + 1) + '번 타자';
      const hitLine = '오늘 ' + (hitter?.ab || 0) + '타수 ' + (hitter?.hits || 0) + '안타 · ' + (hitter?.hr || 0) + '홈런';
      const armLine = '오늘 ' + current.pitchCount + '구 · ' + (arm?.strikeouts || 0) + '탈삼진 · ' + (arm?.earned || 0) + '자책점';
      const duelKey = [current.batter.id, current.pitcher.id, at, hitLine, armLine].join('|');
      if (duelKey !== ui.duelKey) {
        ui.duelKey = duelKey;
        ui.duel.replaceChildren(duelCard(current.batter, at, hitLine, ['contact', 'power']),
          el('b', 'manager-duel-vs', 'VS'), duelCard(current.pitcher, '투수', armLine, ['velo', 'control']));
      }
      ui.toggle.textContent = playing ? '일시 정지' : '계속 진행';
      ui.stopOnKey.checked = model.adjustments.pauseAtKey && model.adjustments.keyLimit > 0;
      ui.stopOnKey.disabled = model.adjustments.keyLimit === 0;
      ui.keyCount.textContent = ' 자동 정지 ' + (model.live.pauseCount || 0) + '/' + model.adjustments.keyLimit;
      const chanceKey = match.broadcast?.keys?.at(-1);
      if (pausedCue && ui.chanceKey !== chanceKey) {
        ui.chanceKey = chanceKey;
        ui.chance.replaceChildren(LeagueUI.probabilityChart(game, match.teams, match.broadcast));
      }
      ui.key.hidden = !pausedCue || playing;
      ui.key.textContent = pausedCue ? '승부처 · ' + pausedCue.title : '';
      ui.direct.textContent = current.batting ? '직접 쳐 보기' : '직접 던져 보기';
      ui.panels.dataset.tab = liveTab;
      for (const button of ui.tabs.children) button.setAttribute('aria-pressed', String(liveTab === button.dataset.tab));
      if (current.mine < 0) return;
      const available = Manager.optionsFor(model, data);
      for (const [key, control] of ui.tactics) control.disabled = !available[key];
      const remaining = model.live.remainingCards;
      ui.cardHeading.textContent = '감독 카드 · ' + remaining + '회 남음';
      for (const { skill, wrapper, control, count } of ui.cards) {
        const active = model.live.cards.some(card => card.id === skill.id && game.inning < card.inning + card.effect.duration);
        control.disabled = !remaining || !Manager.cardAllowed(skill, current) || active;
        wrapper.classList.toggle('is-active', active);
        count.textContent = active ? '발동 중' : '공용 ' + remaining + '회 남음';
      }
      for (const [index, key] of subKeys.entries()) {
        const players = available[key] || [];
        const runners = key === 'pinchRun' && players.length ? game.bases.flatMap((id, i) => !id ? [] :
          [[i, (i + 1) + '루 · ' + (model.players[id]?.name || current.runners.find(r => r.id === id)?.name || id)]]) : [];
        const signature = JSON.stringify([players.map(player => player.id), runners]);
        if (ui.subKeys.get(key) === signature) continue;
        ui.subKeys.set(key, signature);
        const row = substitutionRow(key, players, runners);
        if (ui.subs.children[index]) ui.subs.children[index].replaceWith(row);
        else ui.subs.append(row);
      }
    }

    function livePage() {
      const { match } = model.live;
      const fixture = match.fixture;
      const mine = Manager.context(model, data).mine >= 0;
      const result = el('div', 'manager-live' + (fixture.series ? ' manager-playoffs' : ''));
      const ui = liveUI = {
        result, match, batters: new Set(), score: scoreboard(match), key: el('p', 'manager-key'), notes: el('ul', 'manager-broadcast'),
        canvas: fieldCanvas(), spoken: el('p', 'manager-spoken'), duel: el('div', 'manager-duel'),
        flash: el('p', 'manager-play-flash'), cardRail: el('section', 'manager-live-card-rail mg-panel'),
        line: el('div', 'line-scroll manager-live-line'), chance: el('div', 'manager-live-chance')
      };
      ui.notes.setAttribute('aria-label', '문자 중계');
      GameFX.asset('img/stadium/field-top.png', () => {
        if (ui.canvas.isConnected && liveUI === ui) paintField(ui.canvas, match, null, 1);
      });
      const speed = picker('manager-match-speed', [['normal','기본'],['fast','빠르게'],['turbo','매우 빠르게']],
        model.adjustments.speed, '진행 속도', value => change(() => { model.adjustments.speed = value; reschedule(); }));
      ui.stopOnKey = el('input');
      ui.stopOnKey.type = 'checkbox';
      ui.stopOnKey.onchange = () => change(() => { model.adjustments.pauseAtKey = ui.stopOnKey.checked; });
      ui.keyCount = el('span');
      ui.toggle = action('', () => {
        if (driving()) return;
        if (playing) { stop(); checkpoint(); refreshLive(); return; }
        pausedCue = null;
        Manager.dismiss(model, data);
        playing = true;
        checkpoint();
        refreshLive();
        reschedule();
      }, { id: 'manager-toggle', primary: true });
      ui.direct = action('', startDirect, { id: 'manager-direct', primary: true });
      const keyToggle = add(el('label'), ui.stopOnKey, ui.keyCount);
      keyToggle.hidden = !mine;
      const commands = add(el('div', 'manager-actions manager-live-controls'), speed, keyToggle,
        ui.toggle, action('한 타석 진행', () => { stop(); change(() => runStep(null, { resume: true }), false); }, { id: 'manager-one-plate' }),
        action('결과만 보기', () => { stop(); change(() => { finishResults(model); checkpoint(); finishView(); }, false); },
          { id: 'manager-skip-game' }), mine && ui.direct,
        action('허브로', () => { leave(); checkpoint(); enter('hub'); }, { id: 'manager-live-back' }), ui.key);
      ui.tabs = add(el('nav', 'manager-live-tabs'), ...[['broadcast', '중계'], ['tactics', mine ? '작전' : '다른 구장']].map(([id, title]) => {
        const control = action(title, () => {
          liveTab = id;
          refreshLive();
          requestAnimationFrame(() => {
            for (const frame of ui.panels.querySelectorAll('.manager-scroll-window')) frame.dispatchEvent(new Event('measure'));
          });
        });
        control.dataset.tab = id;
        return control;
      }));
      const otherGames = (model.bracket?.history.flatMap(series => series.games) || []).concat(
        (model.bracket?.current?.games || []));
      const ticker = (otherGames.length ? otherGames : model.results).filter(game => game.id !== fixture.id &&
        !(game.away === fixture.away && game.home === fixture.home)).slice(-4).reverse();
      ui.panels = add(el('div', 'manager-stack manager-live-panels'), ui.tabs,
        add(el('div', 'manager-live-broadcast'), card('문자 중계', ui.notes)),
        add(el('div', 'manager-live-tactics'), mine ? tacticsPanel(ui) : card('다른 구장 · 최근 결과',
          ticker.length ? add(el('ul', 'manager-score-ticker'), ...ticker.map(game => el('li', '',
            short(game.away) + ' ' + game.awayRuns + ' : ' + game.homeRuns + ' ' + short(game.home)))) :
            el('p', '', '다른 구장의 완료 경기 없음'))));
      const field = add(el('div', 'manager-field-wrap'), add(el('div', 'manager-field-image'), ui.canvas, ui.flash), ui.spoken);
      add(result, fixture.series && el('p', 'manager-series-banner', fixture.series.name + ' ' + fixture.series.game +
        '차전 · ' + fixture.series.teams.map((id, i) => short(id) + ' ' + fixture.series.wins[i] + '승').join(' / ')),
        ui.score, ui.line, commands, add(el('div', 'manager-match-layout'),
          add(el('div', 'manager-stack manager-field-side'), field, mine && ui.cardRail),
          add(el('div', 'manager-stack manager-broadcast-side'), ui.duel, ui.chance, ui.panels)));
      refreshLive();
      return result;
    }

    function hubPage() {
      const next = Manager.fixture(model, data);
      const club = byClub[model.team];
      const standing = Manager.standings(model, data);
      const rank = standing.findIndex(row => row.id === club.id);
      const record = standing[rank];
      const teamLines = Object.values(model.records).filter(line => line.team === club.id);
      const total = key => teamLines.reduce((sum, line) => sum + (line[key] || 0), 0);
      const stats = add(el('div', 'manager-club-stats'), ...[
        ['리그 순위', model.round ? rank + 1 + '위' : '—'],
        ['시즌 전적', record.wins + '승 ' + record.losses + '패 ' + record.ties + '무'],
        ['팀 타율 / 평균자책', (total('ab') ? rate(total('hits') / total('ab')) : '—') +
          ' / ' + (total('outs') ? (total('earned') * 27 / total('outs')).toFixed(2) : '—')],
        ['구단 자금 / 훈련', (model.dynasty ? money(model.funds) : model.funds.toLocaleString('ko-KR') + '만 원') + ' · ' + model.training + 'P']
      ].map(([label, value]) => add(el('div', 'manager-club-stat'), el('small', '', label), el('strong', 'mg-num', value))));
      const banner = add(el('header', 'manager-header mg-panel mg-panel-accent'), art(club.logo, club.short, 'manager-emblem'),
        add(el('div'), el('small', 'mg-ribbon', model.season + '시즌 · ' + styleName[club.style] + ' · ' + model.round + '/' + model.games + '경기'),
          el('h1', '', club.name), stats));
      banner.dataset.team = club.id;
      const nav = el('nav', 'manager-nav mg-tabs');
      for (const [id, title] of Object.entries({ roster:'로스터', standings:'순위표', stadiums:'구장', leaders:'개인 기록', schedule:'일정',
        training:'훈련', ...(model.dynasty ? { trade:'트레이드', history:'구단 역사' } : { market:'영입' }), postseason:'포스트시즌',
        ...(model.allStar?.season === model.season && { allstar:'올스타전' }), ...(model.lastGameReport && { result: '경기 결과' }) })) {
        const item = action('', () => { clickSwap = null; tab = id; render(); }, { id: 'manager-tab-' + id });
        item.classList.add('mg-tab');
        item.append(el('span', '', title));
        if (tab === id) item.setAttribute('aria-current', 'page');
        nav.append(item);
      }
      const pages = { roster: rosterPage, allstar: allStarPage, standings: standingPage,
        stadiums: () => LeagueUI.stadiums(model.team, GameSave.loadStadiumRecords()), leaders: leadersPage, schedule: schedulePage,
        training: trainingPage, market: marketPage, postseason: seasonPage, trade: tradePage, history: dynastyHistoryPage };
      const eliminated = model.phase === 'postseason' &&
        !model.bracket.current.teams.includes(model.team) &&
        !model.bracket.seeds.slice(0, 3 - model.bracket.current.index).includes(model.team);
      const commands = add(el('div', 'manager-actions'),
        !model.dynasty && !model.live && action('왕조 모드로 전환', () => change(() => {
          Manager.migrateDynasty(model, data);
          dynastyMessage = '기존 성적과 선수를 이어서 왕조를 시작합니다.';
        }), { id: 'manager-convert-dynasty' }),
        eliminated && el('strong', '', '정규시즌 ' + (Manager.standings(model, data).findIndex(row => row.id === model.team) + 1) +
          '위 · 포스트시즌 우승 경쟁 종료'),
        eliminated && action('남은 포스트시즌 한 번에 넘기기', () => {
          const started = session;
          runToEnd().catch(error => {
            if (session !== started) return;
            warning = error.message;
            render();
          });
        }, { id: 'manager-run-postseason', disabled: driving() }),
        next && el('span', '', (next.series ? next.series.name + ' ' + next.series.game + '차전 · ' : '다음 경기 · ') +
          short(next.away) + ' vs ' + short(next.home)),
        latestResult() && el('span', 'manager-hint', '최근 · ' + latestResult()),
        next && action('경기 시작', () => change(() => beginGame(), false), { id: 'manager-start-game', primary: true }),
        next && action('결과만 보기', () => change(() => beginGame(true), false), { id: 'manager-results-only' }),
        action('슬롯 선택', open));
      if (tab === 'standings') {
        return add(el('div', 'manager-stack manager-league-page'), nav,
          add(el('div', 'manager-league-heading'), el('span', 'mg-ribbon', model.season + '시즌 · ' + model.round + '/' + model.games + '경기'),
            el('h1', '', '정규리그 순위표 & 가을야구 대진표')), pages[tab](),
          model.allStar?.season === model.season && action('올스타 팬 투표 결과', () => {
            tab = 'allstar';
            render();
          }, { id:'league-allstar' }), commands);
      }
      if (tab === 'allstar') return add(el('div','manager-stack'),nav,allStarPage(),commands);
      if (tab === 'postseason' && model.phase === 'summary') {
        return add(el('div', 'manager-stack manager-champion-page'), nav, pages[tab](), commands);
      }
      const history = model.history.length && add(el('details', 'manager-card'),
        el('summary', '', '역대 시즌 · 우승 ' + model.history.filter(record => record.champion === model.team).length + '회'),
        table(['시즌', '정규 순위', '우승 구단'], model.history.map(record =>
          [record.season, record.rank + '위', name(record.champion)])));
      const starters = next && (model.live ? Object.fromEntries(model.live.match.teams.map(team => [team.id, team])) :
        Manager.matchRosters(model, data, next));
      const matchupSide = (id, home) => {
        const starter = starters[id].pitcher;
        const line = model.records[starter.id];
        const era = line?.outs ? ' · 평균자책 ' + (line.earned * 27 / line.outs).toFixed(2) : '';
        return add(el('div', 'manager-match-side'), LeagueUI.clubLabel(byClub[id]),
          el('small', '', (home ? '홈' : '원정') + ' · 선발 ' + starter.name + era));
      };
      const nextCard = next && add(el('section', 'manager-next mg-panel mg-panel-gold'),
        el('h2', 'mg-ribbon', model.live ? '진행 중인 경기' : '다음 경기'),
        el('small', 'manager-hint', '승부처 자동 정지 · ' + (model.adjustments.pauseAtKey && keyLimit() ? '최대 ' + keyLimit() + '회' : '꺼짐')),
        add(el('div', 'manager-next-match'), matchupSide(next.away, false), el('b', '', 'VS'), matchupSide(next.home, true)),
        commands);
      if (tab === 'result' && model.lastGameReport) {
        const report = model.lastGameReport;
        const player = model.players[report.mvp?.id] || data.players.find(member => member.id === report.mvp?.id);
        const recap = LeagueUI.gameReport(report, player, false, moment => highlight?.(report, moment));
        if (mvpReward?.report === report && mvpReward.notice) recap.append(mvpReward.notice);
        return add(el('div', 'manager-stack'), nav, recap, nextCard || commands);
      }
      const deck = card('감독 작전 카드 · ' + data.managerCards.length + '종',
        add(el('div', 'manager-hub-deck'), ...data.managerCards.map(entry => {
          const tile = add(cardArtwork(entry), el('strong', '', entry.name), el('small', '', entry.desc));
          tile.title = entry.desc;
          return tile;
        })));
      const featured = nextCard ? add(el('div', 'manager-hub-commands'), nextCard, deck) : commands;
      return add(el('div', 'manager-stack'), banner, featured, model.dynasty && powerCard(), nav, pages[tab](), history);
    }

    function render() {
      if (model?.dynasty) Dynasty.normalize(model);
      const existing = view === 'live' && liveUI?.match === model.live.match && root.contains(liveUI.result);
      if (existing) {
        const notice = root.querySelector('.manager-error');
        notice.textContent = warning;
        notice.hidden = !warning;
        refreshLive();
        return;
      }
      if (view !== 'live') liveUI = null;
      const page = view === 'slots' ? slotsPage() : view === 'choose' ? choosePage() : view === 'live' ? livePage() : offseason() ? offseasonPage() : hubPage();
      root.dataset.team = model?.team || '';
      const pageKey = view + ':' + tab + ':' + rosterTab + ':' + model?.phase;
      const notice = el('p', 'manager-error', warning);
      notice.hidden = !warning;
      root.replaceChildren(add(el('div', 'manager-shell' + (pageKey !== previousPage ? ' mg-enter' : '')), notice, page));
      const negotiation = root.querySelector('#dynasty-fa-dialog');
      if (negotiation) negotiation.showModal();
      previousPage = pageKey;
    }

    function pauseLive() {
      if (view === 'live' && playing) { stop(); checkpoint(); render(); }
    }

    function openEditor() {
      pauseLive();
      if (!ready) {
        editor.replaceChildren(el('p', '', '로스터 데이터를 불러오지 못했습니다.'), action('닫기', () => editor.close()));
        editor.showModal();
        return;
      }
      let currentTeam = model?.team || data.teams[0].id;
      let currentPlayer = null;
      function refresh() {
        const members = data.players.filter(player => player.team === currentTeam);
        const player = members.find(p => p.id === currentPlayer) || members[0];
        const patches = edits();
        const patch = patches[player.id] || {};
        const form = el('form');
        form.method = 'dialog';
        const club = picker('roster-edit-team', data.teams.map(team => [team.id, team.name]), currentTeam, '구단', id => {
          currentTeam = id;
          currentPlayer = null;
          refresh();
          editor.querySelector('#roster-edit-team').focus();
        });
        const who = picker('roster-edit-player', members.map(item => [item.id, patches[item.id]?.name || item.name]), player.id,
          '선수', id => { currentPlayer = id; refresh(); editor.querySelector('#roster-edit-player').focus(); });
        const nameInput = el('input');
        nameInput.id = 'roster-edit-name';
        nameInput.value = patch.name || player.name;
        nameInput.required = true;
        nameInput.maxLength = 22;
        const nameLabel = el('label', '', '이름');
        nameLabel.htmlFor = nameInput.id;
        const numbers = el('div', 'manager-editor-grid');
        const fields = Object.entries(player.stats).map(([key, value]) => {
          const label = el('label', '', statLabel(key));
          const input = el('input');
          input.type = 'number';
          input.id = 'roster-edit-' + key;
          input.min = Manager.minStat(key);
          input.max = Manager.statCap(key);
          input.required = true;
          input.value = patch.stats?.[key] ?? value;
          label.htmlFor = input.id;
          numbers.append(add(el('div'), label, input));
          return [key, input];
        });
        const notice = el('p', 'manager-hint');
        notice.setAttribute('role', 'status');
        const submit = el('button', 'button primary', '저장');
        submit.id = 'roster-edit-save';
        submit.type = 'submit';
        form.onsubmit = event => {
          event.preventDefault();
          const update = edits();
          const trimmed = nameInput.value.trim();
          if (!trimmed) { notice.textContent = '선수 이름을 입력하세요.'; return; }
          const stats = Object.fromEntries(fields.map(([key, input]) => [key, Number(input.value)]));
          const before = update[player.id] || { name: player.name, stats: player.stats };
          const changes = Object.fromEntries(Object.entries(stats).filter(([key, value]) => (before.stats[key] ?? player.stats[key]) !== value));
          if (trimmed === before.name && !Object.keys(changes).length) { notice.textContent = '현재 값으로 저장되어 있습니다.'; return; }
          update[player.id] = { name: trimmed, stats: { ...update[player.id]?.stats, ...changes },
            rev: Date.now().toString(36) + ':' + Math.random() };
          if (!saveEdits(update)) { notice.textContent = '저장 공간을 확인하세요.'; return; }
          if (model && Manager.applyEdits(model, update)) {
            checkpoint();
            if (view === 'hub') render();
          }
          who.selectedOptions[0].textContent = trimmed;
          notice.textContent = model?.live ? '저장했습니다. 감독 모드의 다음 경기부터 반영됩니다.' : '로스터에 저장했습니다.';
        };
        add(form, el('h2', '', '로스터 편집'), club, who, nameLabel, nameInput, numbers, notice,
          add(el('div', 'manager-actions'), action('닫기', () => editor.close()), submit));
        editor.replaceChildren(form);
      }
      refresh();
      editor.showModal();
    }

    function getState() {
      return structuredClone({ slot, view, tab, playing, direct, manager: model });
    }

    function leave() {
      batch = null;
      pauseLive();
    }

    function settingsChanged() {
      if (model && (view === 'live' || view === 'hub')) render();
    }

    function runToEnd() {
      if (batch) return batch.promise;
      if (!model) return Promise.reject(new Error('감독 슬롯을 먼저 선택하세요.'));
      if (!playable()) return Promise.resolve(getState());
      stop();
      const run = { model, session };
      batch = run;
      const current = () => batch === run && model === run.model && session === run.session;
      const skip = root.querySelector('#manager-run-postseason');
      if (skip) skip.disabled = true;
      run.promise = (async () => {
        if (direct) await runScene();
        let count = 0;
        while (current() && run.model.phase !== 'summary') {
          if (++count > 120) throw new Error('시즌 진행 한도를 초과했습니다.');
          finishResults(run.model, { brief: count > 1 && !run.model.live });
          if (checkpoint()) break;
          if (count % 5 === 0) await new Promise(requestAnimationFrame);
        }
        if (current()) finishView(false);
        return getState();
      })().finally(() => {
        if (batch !== run) return;
        batch = null;
        const control = root.querySelector('#manager-run-postseason');
        if (control) control.disabled = false;
      });
      return run.promise;
    }

    function resultsStep() {
      if (!model || direct || driving() || !playable()) return getState();
      beginGame(true);
      return getState();
    }

    document.addEventListener('visibilitychange', () => {
      if (document.hidden) pauseLive();
    });

    return { open, resume: selectSlot, openEditor, pauseLive, leave, settingsChanged, getState, runToEnd, resultsStep };
  }

  window.ManagerUI = { create };
})();
