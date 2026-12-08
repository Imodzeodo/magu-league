(function () {
  'use strict';
  const roleName = player => player.role === 'pitcher' ? '투수' : '타자';
  const rarityName = { common: '일반', rare: '희귀', legendary: '전설', weakness: '약점' };
  const statName = key => Career.STATS[key] || key;

  function node(tag, className, value) {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (value !== undefined) element.textContent = value;
    return element;
  }

  function add(parent, ...children) {
    parent.append(...children.filter(Boolean));
    return parent;
  }

  function button(label, action, { kind = 'subtle', id, disabled = false } = {}) {
    const control = node('button', 'button ' + kind, label);
    control.type = 'button';
    if (id) control.id = id;
    control.disabled = disabled;
    control.onclick = action;
    return control;
  }

  function image(path, alt, fallback, style = '') {
    const holder = node('span', 'career-image ' + style, fallback);
    GameFX.asset(path, loaded => {
      const resource = loaded.cloneNode();
      resource.alt = alt;
      holder.replaceChildren(resource);
    });
    return holder;
  }

  function portrait(player, color, style = '') {
    const canvas = node('canvas', 'career-portrait ' + style);
    canvas.width = canvas.height = 184;
    canvas.setAttribute('aria-hidden', 'true');
    const draw = () => GameFX.portrait(canvas.getContext('2d'), player, 0, 0, 184, 184, color);
    draw();
    GameFX.asset(player.portrait, draw);
    return canvas;
  }

  function select(options, value, id) {
    const control = node('select');
    control.id = id;
    control.replaceChildren(...options.map(([key, label]) => new Option(label, key)));
    control.value = value;
    return control;
  }

  function table(headers, rows) {
    const wrap = node('div', 'career-table-wrap');
    const grid = node('table', 'career-table');
    const head = grid.createTHead().insertRow();
    for (const header of headers) {
      const label = node('th', '', header);
      label.scope = 'col';
      head.append(label);
    }
    const body = grid.createTBody();
    for (const { values, highlighted } of rows) {
      const row = body.insertRow();
      if (highlighted) row.className = 'my-row';
      for (const value of values) row.insertCell().append(value ?? '—');
    }
    return add(wrap, grid);
  }

  function rate(number) {
    const fixed = number.toFixed(3);
    return fixed.startsWith('0') ? fixed.slice(1) : fixed;
  }

  function inningText(outs) {
    const fraction = ['', '⅓', '⅔'][outs % 3];
    return (Math.floor(outs / 3) || (fraction ? '' : '0')) + fraction;
  }

  function summary(line) {
    if (!line) return '기록 없음';
    if (line.role === 'pitcher') {
      return [line.games + '경기', inningText(line.outs) + '이닝', line.strikeouts + '탈삼진',
        line.earned + '자책', line.wins + '승', 'ERA ' + (line.outs ? (line.earned * 27 / line.outs).toFixed(2) : '—')].join(' · ');
    }
    return [line.games + '경기', rate(line.hits / (line.ab || 1)), line.hits + '안타',
      line.hr + '홈런', line.rbi + '타점', line.steals + '도루'].join(' · ');
  }

  function create({ root, data, show, base, seed, startScene, runScene }) {
    const ready = ['players', 'skills', 'trainings', 'events', 'levels'].every(key => data[key]?.length) &&
      data.teams.length >= 5 && data.league?.postseason?.length;
    const starters = (data.players || []).filter(player => player.starter);
    let career = null;
    let slot = null;
    let session;
    let view = 'slots';
    let tab = 'week';
    let selected = null;
    let flipped = null;
    let previousPage;
    let preferredTeam = '';
    let draftName = '';
    let saveFailed = false;
    let automatic = false;
    let inScene = false;
    let leadersBy = 'avg';
    let previousFocus;
    let lastCutin;
    const canStory = (data.storyEvents?.length || 0) >= 124;
    let entryMode = canStory ? 'story' : 'pro';
    let legacyId = '';
    const storyUI = canStory && StoryUI.create(data, {
      learn: id => update(Story.learnHighSchool(career, id, data, Career)),
      action: action => update(Story.doAction(career, action, data, Career)),
      choose: index => update(Story.choose(career, index, data, Career)),
      continue: () => update(Story.continueEvent(career, data)),
      routine: index => update(Story.routine(career, index, data, Career)),
      advance: () => update(Story.advance(career, data, Career)),
      match: playHighSchool,
      drill: (score, detail) => update(Story.drillResult(career, score, data, Career, detail)),
      draft: id => update(Story.revealDraft(career, id)),
      sign: () => update(Story.sign(career, data, Career)),
      end: id => update(Story.end(career, id, data)),
      epilogueArchive: () => { archiveFromModes = false; view = 'archive'; render(); },
      epilogue: () => {
        const next = Career.nextSeason(career);
        tab = 'week';
        update(next);
      },
      preference: id => update({ ...career, story: { ...career.story, preference: id } })
    });

    const club = id => data.teams.find(team => team.id === id);
    const clubName = id => club(id)?.name || id;
    const skill = id => data.skills?.find(item => item.id === id);

    function persist() {
      let error = GameSave.saveProgress(session, career);
      if (!error && career.phase === 'season' && (!career.story || career.story.ending) && !GameSave.saveLegend(Career.archive(career))) error = 'unavailable';
      saveFailed = GameSave.notify(error);
    }

    function update(next, draw = true) {
      const previous = career;
      const lastLevel = career?.level;
      const wasSeason = career?.phase === 'season';
      const newCutin = next.cutin && next.cutin !== career?.cutin;
      career = next;
      persist();
      if (!saveFailed) GameProgress.career(career, previous);
      if (!automatic && !inScene && !newCutin && lastLevel && career.level > lastLevel && career.phase !== 'season') {
        GameAudio.score('levelup', 60, 'career');
      }
      if (draw) render();
      if (!wasSeason && career.phase === 'season' && career.bracket.champion === career.player.team) {
        GameAudio.score('champion', 400);
        if (!automatic) GameAudio.say('ks_win', 3);
      }
    }

    let archiveFromModes = false;

    function open(mode) {
      if (mode === 'story' || mode === 'pro') entryMode = mode;
      view = 'slots';
      tab = 'week';
      render();
      show('career');
    }

    function selectSlot(index) {
      slot = index;
      session = GameSave.openSlot('career', index);
      if (!['ready', 'empty'].includes(session.status)) { render(); return; }
      saveFailed = GameSave.notify('');
      if (session.status === 'ready') {
        career = session.value;
        if (career.player.role === 'pitcher' && career.match) {
          const team = career.match.teams.find(club => club.pitcher.id === career.player.id);
          if (team?.reliefAfter === 2 && !career.match.box[team.relief?.id]) team.reliefAtFatigue = true;
        }
        GameProgress.career(career);
        if (career.phase === 'season' && career.bracket.champion === career.player.team) GameAudio.score('champion', 400);
        view = 'dashboard';
        tab = 'week';
      } else {
        view = 'setup';
        selected = starters[0];
        draftName = selected.name;
        preferredTeam = '';
        flipped = null;
        legacyId = '';
      }
      render();
    }

    function newCareer() {
      const number = seed();
      const id = preferredTeam || data.teams[Math.floor(Sim.seededRandom(number ^ 0xCA1234)() * data.teams.length)].id;
      const careerId = 'slot' + slot + '-' + Date.now().toString(36) + '-' + (number >>> 0).toString(36);
      view = 'dashboard';
      const options = { starter: selected, name: draftName, team: id, seed: number, id: careerId };
      update(entryMode === 'story' && canStory ? Story.create({ ...options, preference: preferredTeam,
        legacy: GameSave.loadLegends().find(record => record.id === legacyId) }, data, Career) : Career.create(options, data));
    }

    function playHighSchool(skip) {
      const match = Story.prepare(career, data);
      if (skip || career.story.heldOut || career.injured) {
        update(Story.finishGame(career, League.result(League.playUntil(match, data.skills)), data, Career));
        return;
      }
      career.story.match = match;
      inScene = true;
      persist();
      startScene(match, {
        mode: 'story', role: career.player.role, label: '청운고 · ' + match.fixture.title + ' · ' +
          Story.schools[match.fixture.away] + '전',
        pause: current => Story.featured(career, current),
        checkpoint: persist,
        exit: () => { inScene = false; persist(); render(); show('career'); },
        complete: result => {
          inScene = false;
          show('career');
          update(Story.finishGame(career, result, data, Career));
        }
      });
    }

    function matchLabel(fixture) {
      if (!fixture.series) return '정규시즌 · ' + career.week + '주차 · ' + career.player.name + '의 ' +
        (career.player.role === 'pitcher' ? '선발 등판' : '핵심 타석');
      const { name, teams, wins, game } = fixture.series;
      return name + ' ' + game + '차전 · ' + club(teams[0]).short + ' ' + wins[0] + '승 / ' + club(teams[1]).short + ' ' + wins[1] + '승';
    }

    function play() {
      if (inScene) return;
      const post = career.phase === 'playoffs';
      const fixture = post ? League.nextFixture(career.bracket) : Career.fixtures(career, data).featured;
      const rosters = base();
      if (!post && !Career.playsFixture(career, fixture)) {
        update(Career.finishWeek(career, null, data, rosters));
        return;
      }
      const mine = [fixture.away, fixture.home].includes(career.player.team);
      if (post && !mine) {
        const start = career.bracket.current.id;
        let next = career;
        do {
          next = Career.postseasonGame(next, null, data, rosters);
        } while (next.bracket.current?.id === start);
        update(next);
        return;
      }
      if (post && !Career.playsFixture(career, fixture)) {
        update(Career.postseasonGame(career, null, data, rosters));
        return;
      }
      career.match ||= Career.prepare(career, fixture, data, rosters);
      if (career.player.role === 'batter') career.match.careerPlayer = career.player.id;
      inScene = true;
      persist();
      startScene(career.match, {
        mode: 'career', role: career.player.role, seasonRecords: career.records,
        label: matchLabel(fixture),
        pause: match => Career.isFeatured(career, match),
        checkpoint: persist,
        exit: () => { inScene = false; persist(); render(); show('career'); },
        complete: result => {
          inScene = false;
          show('career');
          update(post ? Career.postseasonGame(career, result, data, rosters) : Career.finishWeek(career, result, data, rosters));
        }
      });
    }

    function selectTab(key) {
      tab = key;
      render();
    }

    function statCards(player, allocate = false, keys = null) {
      const body = node('div', 'career-stat-grid');
      for (const [key, value] of Object.entries(player.role === 'batter' ? { stamina: 48, ...player.stats } : player.stats)) {
        if (keys && !keys.includes(key)) continue;
        const label = Career.grade(key, value);
        const item = node('div', 'career-stat');
        const content = add(node('span'), node('small', '', statName(key)),
          node('strong', '', value + (key === 'velo' ? ' km/h' : '')));
        add(item, content, node('b', 'mg-grade mg-grade-' + label, label));
        if (allocate) {
          const increase = button('+', () => update(Career.spendPoint(career, key, data)), {
            disabled: !career.points || value >= Career.statLimit(key) || Boolean(career.match)
          });
          increase.title = statName(key) + ' 1 올리기';
          increase.setAttribute('aria-label', increase.title);
          item.append(increase);
        }
        body.append(item);
      }
      return body;
    }

    function slots() {
      const body = node('div', 'career-slots');
      for (const n of [1, 2, 3]) {
        const entry = GameSave.openSlot('career', n);
        const record = entry.value;
        const active = entry.status === 'ready';
        const empty = entry.status === 'empty';
        const item = node('article', 'career-panel career-slot');
        add(item, node('span', 'career-eyebrow', '저장 슬롯 ' + n),
          node('h2', '', active ? record.player.name : empty ? '빈 슬롯' : entry.status === 'damaged' ? '손상된 저장' : '확인 필요'),
          node('p', '', active ? record.story?.act === 'hs' ? '청운고 · ' + record.story.hsWeek + '주차 · Lv.' + record.level : clubName(record.player.team) + ' · ' + record.season + '시즌 ' +
            record.week + '주차 · Lv.' + record.level : empty ? (entryMode === 'story' ? '고교 1학년부터 이야기를 시작합니다.' : '신인 선수를 만들어 프로에 데뷔합니다.') : GameSave.messages[entry.status]),
          button(active ? '이어하기' : '새 선수 만들기', () => selectSlot(n), { id: 'career-slot-' + n, kind: n === 1 ? 'primary' : 'subtle', disabled: !ready || !(active || empty) }),
          entry.status === 'damaged' && button('슬롯 복구', () => {
            GameSave.notify(GameSave.recoverSlot(entry) || 'recovered');
            render();
          }),
          entry.status === 'damaged' && button('원본 내려받기', () => GameSave.downloadSlot(entry)),
          !empty && entry.status !== 'unavailable' && button('슬롯 삭제', () => {
            if (window.confirm(n + '번 육성 슬롯을 삭제할까요?')) {
              GameSave.notify(GameSave.deleteSlot(entry));
              render();
            }
          }));
        body.append(item);
      }
      const modes = node('div','story-entry-choices');
      for (const [id,label] of [['story','이야기 모드 · 고교부터'],['pro','프로 바로 시작']]) {
        const pick = button(label, () => { entryMode = id; render(); }, { id:'career-mode-' + id });
        pick.setAttribute('aria-pressed',String(entryMode === id));
        modes.append(pick);
      }
      return add(node('div'), node('h1', '', '마이 스타'), canStory && modes,
        !ready && node('p', 'career-error', '육성 데이터를 불러올 수 없습니다.'), body,
        add(node('div', 'career-actions'),
          button('모드 선택', () => show('modes')), button('레전드 기록실', () => { archiveFromModes = false; view = 'archive'; render(); })));
    }

    function setup() {
      const screen = add(node('div'), node('span', 'career-eyebrow', entryMode === 'story' ? '마이 스타 · 청운고 입학' : '마이 스타 · 프로 데뷔'),
        node('h1', '', '육성 시작 캐릭터 선택'), node('p', 'career-setup-intro', '선수 카드를 눌러 프로필을 확인하세요.'));
      const list = node('div', 'career-starters');
      for (const player of starters) {
        const card = node('button', 'career-starter mg-panel mg-panel-cut');
        card.type = 'button';
        card.dataset.starter = player.id;
        card.dataset.team = player.role === 'pitcher' ? 'wave' : 'flame';
        card.setAttribute('aria-pressed', String(selected.id === player.id));
        card.onclick = () => {
          if (selected.id !== player.id) draftName = player.name;
          selected = player;
          flipped = flipped === player.id ? null : player.id;
          render();
          root.querySelector('[data-starter="' + player.id + '"]').focus();
        };
        card.classList.toggle('is-flipped', flipped === player.id);
        card.setAttribute('aria-label', player.name + ' · 선수 카드 뒤집기');
        const signature = skill(player.skills?.[0]);
        const front = add(node('span', 'career-starter-face'), starterPortrait(player),
          add(node('span', 'career-starter-name'), node('strong', '', player.name),
            node('small', '', League.positionName(player.role === 'pitcher' ? player.pitcherRole || 'P' : player.pos))),
          node('span', 'career-scout-line', player.role === 'pitcher' ? player.stats.velo + ' km/h · 제구 ' + player.stats.control :
            '컨택 ' + player.stats.contact + ' · 파워 ' + player.stats.power));
        if (signature) front.append(image(signature.icon, '', '✦', 'career-starter-skill'));
        front.setAttribute('aria-hidden', 'true');
        const back = add(node('span', 'career-starter-face career-starter-back'),
          node('strong', '', player.name), node('small', '', player.bio),
          signature && node('small', 'career-eyebrow', signature.name));
        back.setAttribute('aria-hidden', 'true');
        card.append(add(node('span', 'career-starter-inner'), front, back));
        list.append(card);
      }
      const profile = node('article', 'career-panel career-profile mg-panel mg-panel-accent');
      profile.dataset.team = selected.role === 'pitcher' ? 'wave' : 'flame';
      const name = node('input');
      name.id = 'career-name';
      name.value = draftName;
      name.maxLength = 14;
      name.autocomplete = 'off';
      name.oninput = () => { draftName = name.value; };
      const team = select([['', '무작위 구단'], ...data.teams.map(team => [team.id, team.name])], preferredTeam, 'career-team');
      team.hidden = true;
      const chart = radar(selected, club(preferredTeam)?.colors[1]);
      const setTeam = id => {
        preferredTeam = id;
        team.value = id;
        clubs.update(id);
        profile.dataset.team = id || (selected.role === 'pitcher' ? 'wave' : 'flame');
        drawRadar(chart, selected, club(id)?.colors[1]);
      };
      team.onchange = () => setTeam(team.value);
      const clubs = LeagueUI.clubGrid(data.teams, {
        label: entryMode === 'story' ? '희망 구단' : '소속 구단', selected: preferredTeam, compact: true, choose: setTeam,
        random: () => setTeam('')
      });
      const nameLabel = node('label', '', '선수 이름');
      nameLabel.htmlFor = name.id;
      profile.dataset.team = preferredTeam || profile.dataset.team;
      const signature = skill(selected.skills?.[0]);
      const memories = GameSave.loadLegends().filter(record => record.storySummary?.ending);
      const inheritance = entryMode === 'story' && memories.length ? select([
        ['', '계승 없이 시작'], ...memories.map(record => [record.id, record.player.name + ' · ' + record.storySummary.ending.title])
      ], legacyId, 'story-legacy') : null;
      if (inheritance) inheritance.onchange = () => { legacyId = inheritance.value; };
      profile.classList.toggle('story-create-profile', entryMode === 'story');
      const details = entryMode === 'story' ? node('div','story-create-body') : profile;
      add(details, add(node('header', 'career-scout-title'), portrait(selected, '#42c8ed'),
        add(node('div'), node('h2', '', selected.name), node('p', '', selected.bio))),
        add(node('div', 'career-scout'), chart, statCards(selected)),
        signature && add(node('div', 'career-scout-skill'), image(signature.icon, '', '✦'),
          add(node('div'), node('strong', '', signature.name), node('p', '', signature.desc))),
        add(node('div', 'career-draft-fields'), add(node('div', 'career-draft-name'), nameLabel, name), entryMode === 'story' && inheritance && add(node('label','story-legacy-field','선배의 기억'),inheritance), clubs.node, team));
      add(profile, details === profile ? null : details,
        add(node('div', 'career-actions'), button('슬롯 선택', open), button(entryMode === 'story' ? '청운고 입학' : '입단하기', newCareer, { id: 'career-debut', kind: 'primary' })));
      return add(screen, add(node('div', 'career-setup'), list, profile));
    }

    function starterPortrait(player) {
      const holder = node('span', 'career-starter-portrait');
      const fallback = portrait(player, player.role === 'pitcher' ? '#83cce8' : '#f5bd73');
      holder.append(fallback);
      GameFX.asset(player.portrait, loaded => {
        const photo = loaded.cloneNode();
        photo.className = 'career-portrait';
        photo.alt = '';
        holder.replaceChildren(photo);
      });
      return holder;
    }

    function radar(player, color) {
      const chart = node('canvas', 'career-radar');
      chart.width = 340;
      chart.height = 220;
      chart.setAttribute('role', 'img');
      drawRadar(chart, player, color);
      return chart;
    }

    function drawRadar(chart, player, color = '#ffd775') {
      const { stats, pitches = [] } = player;
      const axes = player.role === 'batter'
        ? ['contact', 'power', 'eye', 'speed', 'field', 'arm'].map(key => [statName(key), stats[key], stats[key]])
        : [
          ['구속', stats.velo + 'km/h', (stats.velo - 105) * 1.54], ['제구', stats.control, stats.control],
          ['구위', stats.stuff, stats.stuff], ['체력', stats.stamina, stats.stamina],
          ['구종 수', pitches.length, pitches.length * 20],
          ['최고 구종', 'Lv.' + Math.max(0, ...pitches.map(pitch => pitch.lv)), Math.max(0, ...pitches.map(pitch => pitch.lv)) * 20]
        ];
      chart.setAttribute('aria-label', axes.map(([name, value]) => name + ' ' + value).join(', '));
      const ctx = chart.getContext('2d');
      ctx.clearRect(0, 0, chart.width, chart.height);
      const point = (index, radius) => {
        const angle = index * Math.PI / 3 - Math.PI / 2;
        return [170 + Math.cos(angle) * radius, 110 + Math.sin(angle) * radius];
      };
      function polygon(radius, read) {
        ctx.beginPath();
        for (const [i, axis] of axes.entries()) {
          const at = point(i, radius * read(axis));
          if (i) ctx.lineTo(...at);
          else ctx.moveTo(...at);
        }
        ctx.closePath();
      }
      ctx.lineWidth = 1.4;
      ctx.strokeStyle = '#8dadcf73';
      for (const radius of [25, 50, 75]) {
        polygon(radius, () => 1);
        ctx.stroke();
      }
      for (const [i, [label, value]] of axes.entries()) {
        const [x, y] = point(i, 75);
        ctx.beginPath();
        ctx.moveTo(170, 110);
        ctx.lineTo(x, y);
        ctx.stroke();
        const [tx, ty] = point(i, i % 3 === 0 ? 87 : 102);
        ctx.textAlign = i === 0 || i === 3 ? 'center' : i < 3 ? 'left' : 'right';
        ctx.fillStyle = '#f3f5fa';
        ctx.font = 'bold 17px system-ui';
        ctx.fillText(label, tx, ty - 1);
        ctx.fillStyle = '#ffe3a6';
        ctx.font = 'bold 16px system-ui';
        ctx.fillText(value, tx, ty + 16);
      }
      polygon(75, axis => Math.min(1, axis[2] / 100));
      ctx.globalAlpha = .27;
      ctx.fillStyle = color;
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.strokeStyle = color;
      ctx.lineWidth = 3;
      ctx.stroke();
    }

    function hero() {
      const team = club(career.player.team);
      const xpBand = data.levels.find(entry => entry.level === career.level);
      const status = node('div', 'career-hero mg-panel mg-panel-accent');
      status.dataset.team = team.id;
      status.style.setProperty('--club', team.colors[0]);
      const title = add(node('div', 'career-identity'),
        add(node('div', 'career-hero-art'), LeagueUI.clubBadge(team), portrait(career.player, team.colors[0])),
        add(node('div'), node('span', 'career-eyebrow', team.name + ' · ' + roleName(career.player)),
          node('h1', '', career.player.name), node('p', '', career.season + '시즌 · ' + career.week + ' / ' + Career.WEEKS + '주차')));
      const meters = node('div', 'career-meters mg-num');
      const xp = node('progress');
      xp.max = xpBand.nextXp || 1;
      xp.value = xpBand.nextXp ? career.xp - xpBand.xp : 1;
      xp.setAttribute('aria-label', '레벨 경험치');
      const fatigue = node('progress', Career.risk(career.fatigue) ? 'fatigue-risk' : '');
      fatigue.max = 100;
      fatigue.value = career.fatigue;
      fatigue.setAttribute('aria-label', '피로도');
      const chance = Career.risk(career.fatigue);
      add(meters, add(node('div'), node('strong', '', 'Lv.' + career.level),
        node('span', '', xpBand.nextXp ? xp.value + ' / ' + xp.max + ' XP' : '최고 레벨')), xp,
        add(node('div'), node('strong', '', '피로 ' + career.fatigue + '%'),
          chance ? node('span', 'career-risk', '부상 위험 ' + Math.round(chance * 100) + '%') : node('span', '', '컨디션 ' + career.mood)), add(node('div', 'career-fatigue-track'), fatigue, node('i', 'career-fatigue-tick')));
      meters.lastChild.title = '부상 위험 경계 70%';
      const skills = add(node('div', 'career-hero-skills'), node('h3', '', '장착 기술'));
      const slots = node('div', 'career-hero-slots');
      [career.slots.special, ...Array.from({ length: 4 }, (_, index) => career.slots.passive[index])].forEach((id, index) => {
        const entry = skill(id);
        const cell = node('span', 'career-hero-skill' + (index === 0 ? ' career-special-slot' : '') +
          (entry ? ' mg-rarity-' + Career.rarity(entry) : ' career-empty-skill'));
        add(cell, entry && image(entry.icon, '', '✦'), add(node('span'), node('small', '', index === 0 ? '특수 기술' : '패시브 ' + index),
          node('b', '', entry?.name || '비어 있음')));
        slots.append(cell);
      });
      skills.append(slots);
      const keys = career.player.role === 'pitcher' ? ['velo', 'control', 'stamina', 'stuff'] : ['contact', 'power', 'eye', 'speed'];
      return add(status, title, add(node('div', 'career-hero-stats'), statCards(career.player, false, keys)), meters, skills);
    }

    function miniReport(report) {
      const block = node('div', 'career-notes');
      if (report.training) {
        const { name, success, fatigue } = report.training;
        block.append(node('p', '', name + ' · ' + (success ? '성공' : '부분 성공') +
          ' · 피로 ' + (fatigue > 0 ? '+' : '') + fatigue));
      }
      const xp = Object.entries(report.trainingXP).map(([key, value]) => statName(key) + ' +' + value + ' XP');
      if (xp.length) block.append(node('p', '', xp.join(' · ')));
      const growth = Object.entries(report.gains).map(([key, value]) => statName(key) + ' +' + value);
      if (growth.length) block.append(node('p', 'career-gain', growth.join(' · ')));
      return block;
    }

    function skillCard(entry, action, label, options = {}) {
      const tone = Career.rarity(entry);
      const card = node(options.full ? 'button' : 'article', 'career-skill mg-rarity-' + tone + ' rarity-' + tone);
      if (options.full) {
        card.type = 'button';
        card.onclick = action;
      }
      add(card, image(entry.icon, '', '✦'), node('span', 'career-rarity mg-rarity-tag', rarityName[tone]),
        node('h3', '', entry.name), node('p', '', entry.desc),
        action && (options.full ? node('span', 'mg-btn mg-btn-ghost career-choice-label', label) : button(label, action, options)));
      return card;
    }

    function offers() {
      const featured = add(node('section', 'career-panel career-offer mg-panel-gold'), node('span', 'career-eyebrow', '레벨업 보상'),
        node('h2', 'mg-title', '새 기술을 선택하세요'), node('p', '', career.player.name + ' · Lv.' + career.level + ' · 후보 중 한 기술을 배울 수 있습니다.'));
      const last = skill(career.known.at(-1));
      if (last) {
        const preview = add(node('div', 'career-skill-summary mg-rarity-' + Career.rarity(last)), image(last.icon, '', '✦'),
          add(node('div'), node('small', '', '최근 습득 기술'), node('strong', '', last.name), node('p', '', last.desc)));
        featured.prepend(preview);
      }
      const list = node('div', 'career-skill-grid');
      for (const id of career.offer) {
        list.append(skillCard(skill(id), () => update(Career.pickSkill(career, id, data)), '이 기술 획득', { full: true }));
      }
      return add(featured, list);
    }

    function rotationNote() {
      const week = Career.nextStartWeek(career, data);
      return week ? week + '주차 등판 예정' : '정규시즌 남은 선발 등판 없음';
    }

    function renderWeek() {
      const report = career.report;
      switch (career.phase) {
        case 'training': {
          const list = node('div', 'career-training-grid');
          const compatible = data.trainings.filter(plan => Career.roleMatches(plan, career.player));
          const recommended = Career.risk(career.fatigue + 11) ? 'rest' :
            compatible.filter(plan => plan.fatigue > 0).sort((a, b) => {
              const weakness = plan => Object.keys(plan.xp).filter(key => key in career.player.stats)
                .map(key => key === 'velo' ? (career.player.stats[key] - 105) * 1.54 : career.player.stats[key])[0] ?? 100;
              return weakness(a) - weakness(b);
            })[0]?.id;
          const icons = { bat: '◈', power: '✦', speed: '➤', eye: '◎', velo: '↗', control: '⊕', break: '↝', stamina: '♥', rest: '↺' };
          for (const item of data.trainings) {
            const allowed = Career.roleMatches(item, career.player);
            const stats = Object.entries(item.xp || {}).filter(([key]) => Object.hasOwn(career.player.stats, key))
              .map(([key, value]) => statName(key) + ' +' + value + ' XP');
            const card = add(node('button', 'career-training-card'),
              add(node('span', 'career-training-top'), node('strong', 'career-training-icon', icons[item.id]),
                node('small', 'career-training-tag', item.role === 'both' ? '공통' : item.role === 'batter' ? '타자' : '투수'),
                item.id === recommended && node('small', 'career-training-recommend', '추천')),
              node('h3', '', item.name), node('p', '', item.desc),
              node('span', 'career-training-xp', [...stats, '피로 ' + (item.fatigue > 0 ? '+' : '') + item.fatigue].join(' · ')));
            card.type = 'button';
            card.id = 'career-train-' + item.id;
            card.dataset.training = item.id;
            card.dataset.role = item.role;
            card.disabled = !allowed;
            if (!allowed) {
              card.title = '다른 포지션 전용 훈련';
              card.querySelector('.career-training-xp').textContent = '포지션 전용 · 선택 불가';
            }
            card.onclick = () => update(Career.train(career, item.id, data));
            list.append(card);
          }
          const calendar = Career.calendar(career, data);
          const fixture = Career.fixtures(career, data).featured;
          const start = Math.max(1, Math.min(career.week - 1, Career.WEEKS - 3));
          const weeks = add(node('div', 'career-week-steps'), ...Array.from({ length: 4 }, (_, index) => {
            const week = start + index;
            const games = calendar[week - 1].filter(game => [game.home, game.away].includes(career.player.team));
            const complete = games.every(game => career.results.some(result => result.id === game.id));
            const current = week === career.week;
            return add(node('div', 'career-week-step' + (current ? ' is-current' : '')),
              node('small', '', week + '주차'),
              node('strong', '', current ? (games.length ? '훈련 → 경기' : '훈련 · 경기 없음') :
                !games.length ? '경기 없음' : complete ? '경기 완료' : games.length + '경기 예정'));
          }));
          return add(node('div', 'career-week-panels'),
            add(node('section', 'career-panel career-week-fixture mg-panel-gold'),
              add(node('div'), node('h2', 'mg-ribbon', '이번 주 일정'), weeks),
              add(node('div', 'career-next-fixture'), node('small', '', '주간 경기'),
                fixture ? matchup(fixture) : node('p', '', '이번 주 예정된 경기가 없습니다.'),
                career.player.role === 'pitcher' && !Career.playsFixture(career, fixture) && node('p', '', rotationNote()))),
            add(node('section', 'career-panel career-training-panel'), node('h2', 'mg-ribbon', '이번 주 훈련 · ' + data.trainings.length + '종'), list));
        }
        case 'event': {
          const event = data.events.find(item => item.id === career.event);
          const panel = add(node('section', 'career-panel career-event'), miniReport(report),
            node('span', 'career-eyebrow', '주간 이벤트'), node('h2', '', event.title), node('p', 'career-event-text', event.text));
          event.choices.forEach((choice, index) => panel.append(button(choice.label,
            () => update(Career.pickEvent(career, index, data)), { id: 'career-event-' + index })));
          return panel;
        }
        case 'match': {
          const fixture = Career.fixtures(career, data).featured;
          const plays = Career.playsFixture(career, fixture);
          const panel = add(node('section', 'career-panel'), node('h2', '', '주간 경기'), miniReport(report),
            report.event && node('p', 'career-event-choice', report.event.title + ' · ' + report.event.choice));
          if (fixture) panel.append(matchup(fixture));
          return add(panel,
            node('p', '', career.injured ? '부상으로 이번 주 경기에 결장합니다.' :
              !plays ? '이번 주는 로테이션 휴식입니다. ' + rotationNote() + '.' :
                career.player.role === 'pitcher' ? '선발 등판 · 승부처에서 최대 10구를 직접 던집니다.' : '주요 타석 3~4개에서 직접 스윙합니다.'),
            button(!plays ? '경기 결과 확인' : career.match ? '경기 이어하기' : '경기 입장', play, { id: 'career-play', kind: 'primary' }));
        }
        case 'review':
          return add(node('section', 'career-panel career-review'),
            report.levels.length && node('p', 'career-level-up', '레벨업!  Lv.' + career.level),
            node('h2', '', career.week + '주차 결산'), miniReport(report),
            node('p', 'career-gain', '경험치 +' + report.xp + ' XP'),
            report.game && matchup(report.game, true),
            node('p', '', report.recovery || summary(report.line)),
            career.skillCredits > 0 && !career.offer.length &&
              node('p', 'career-event-choice', '선택권 ' + career.skillCredits + '개 보유 · 해금 후보가 3개 모이면 기술을 선택할 수 있습니다.'),
            button(career.week === Career.WEEKS ? '포스트시즌 보기' : '다음 주', () => update(Career.advanceWeek(career, data)), {
              id: 'career-next-week', kind: 'primary', disabled: Boolean(career.offer.length || career.cutin)
            }));
        case 'playoffs': return renderBracket();
        case 'season': return renderSeason();
      }
      return node('div');
    }

    function matchup(fixture, final = false) {
      const line = node('div', 'career-matchup');
      for (const [index, id] of [fixture.away, fixture.home].entries()) {
        if (index) line.append(node('span', 'career-vs', final ? '–' : 'VS'));
        const team = club(id);
        const logo = team.logo || 'img/teams/' + team.id + '.png';
        line.append(add(node('div'), image(logo, '', team.short, 'club-badge'), node('strong', '', team.name),
          final && node('b', '', index ? fixture.homeRuns : fixture.awayRuns)));
      }
      return line;
    }

    function renderStandings() {
      const rows = Career.standing(career, data);
      const panel = add(node('section', 'career-panel'), node('h2', '', data.league.name + ' 순위표'),
        table(['순위', '구단', '경기', '승', '패', '무', '승률', '게임차', '연승·연패'],
          rows.map((row, index) => ({
            highlighted: row.id === career.player.team,
            values: [index + 1, LeagueUI.clubLabel(club(row.id)), row.wins + row.losses + row.ties, row.wins, row.losses, row.ties,
              rate(row.percentage), row.gamesBack || '–', row.streak ? Math.abs(row.streak) + (row.streak > 0 ? '승' : '패') : '–']
          }))));
      panel.querySelectorAll('tbody tr')[4]?.classList.add('mg-playoff-cut');
      return panel;
    }

    function renderLeaders() {
      const measures = {
        avg: ['타율', line => line.hits / (line.ab || 1), line => line.ab >= Math.max(6, line.games * 2), rate],
        hr: ['홈런', line => line.hr, line => line.role === 'batter'],
        rbi: ['타점', line => line.rbi, line => line.role === 'batter'],
        steals: ['도루', line => line.steals, line => line.role === 'batter'],
        era: ['평균자책', line => -(line.earned * 27 / line.outs), line => line.outs >= 9, value => (-value).toFixed(2)],
        wins: ['승리', line => line.wins, line => line.role === 'pitcher'],
        saves: ['세이브', line => line.saves, line => line.role === 'pitcher'],
        strikeouts: ['탈삼진', line => line.strikeouts, line => line.role === 'pitcher']
      };
      const [label, score, qualifies, format = value => value] = measures[leadersBy];
      const filter = select(Object.entries(measures).map(([key, [name]]) => [key, name]), leadersBy, 'career-measure');
      filter.setAttribute('aria-label', '개인 기록 종목');
      filter.onchange = () => { leadersBy = filter.value; render(); root.querySelector('#career-measure').focus(); };
      const entries = League.topPlayers(career.records, score, qualifies, 10);
      return add(node('section', 'career-panel'), node('h2', '', '개인 기록'), filter,
        node('p', '', summary(career.records[career.player.id])),
        !entries.length && node('p', '', leadersBy === 'avg' ? '규정 타수(최소 6타수)를 채운 선수가 없습니다.' : '아직 집계된 기록이 없습니다.'),
        entries.length && table(['순위', '선수', '구단', label], entries.map((value, index) => ({
          highlighted: value.id === career.player.id, values: [index + 1, value.name, clubName(value.team), format(score(value))]
        }))));
    }

    function renderDevelopment() {
      const page = add(node('section', 'career-panel'), node('h2', '', '능력치와 기술'),
        node('p', 'career-gain', '사용 가능한 능력치 포인트 ' + career.points), statCards(career.player, true));
      const special = skill(career.slots.special);
      const passives = career.slots.passive.map(skill);
      const loadout = node('div', 'career-loadout');
      add(loadout, node('strong', '', '특수 1칸'), node('p', '', special?.name || '비어 있음'),
        node('strong', '', '패시브 ' + passives.length + ' / 4칸'), node('p', '', passives.map(value => value.name).join(' · ') || '비어 있음'));
      const cards = node('div', 'career-skill-grid');
      for (const id of career.known) {
        const entry = skill(id);
        const equipped = career.slots.special === id || career.slots.passive.includes(id);
        cards.append(skillCard(entry, () => update(Career.equip(career, id, data)), equipped ? '해제' : '장착', {
          disabled: Boolean(career.match) || (!equipped && entry.kind === 'passive' && career.slots.passive.length === 4)
        }));
      }
      return add(page, loadout, cards);
    }

    function renderBracket() {
      const bracket = career.bracket;
      const fixture = League.nextFixture(bracket);
      const panels = add(node('div', 'career-bracket'), LeagueUI.bracket(bracket, data.teams));
      if (!fixture) return panels;
      const current = bracket.current;
      const mine = [fixture.away, fixture.home].includes(career.player.team);
      const plays = Career.playsFixture(career, fixture);
      const card = add(node('article', 'career-series'), node('span', 'career-eyebrow', '포스트시즌'),
        node('h2', '', current.name + ' ' + fixture.series.game + '차전'),
        node('p', 'career-series-count', matchLabel(fixture).split(' · ')[1]), matchup(fixture),
        node('p', '', !mine ? '다른 구단의 시리즈를 시뮬레이션합니다.' : plays ?
          '내 선수가 이번 경기에 출전합니다.' : career.injured ? '이번 경기는 부상으로 쉽니다.' : '이번 경기는 로테이션 휴식입니다.'),
        button(!mine ? '시리즈 진행' : plays ? '경기 입장' : '경기 결과 확인', play, { id: 'career-playoff', kind: 'primary' }));
      if (current.games.length) {
        card.append(table(['경기', '원정', '점수', '홈'], current.games.map((game, index) => ({
          values: [index + 1, clubName(game.away), game.awayRuns + '–' + game.homeRuns, clubName(game.home)]
        }))));
      }
      return add(panels, card);
    }

    function growth() {
      const keys = Object.keys(career.player.stats);
      const initial = career.growth[0].stats;
      const focus = keys.reduce((a, b) => career.player.stats[a] - initial[a] >= career.player.stats[b] - initial[b] ? a : b);
      const metric = select(keys.map(key => [key, statName(key)]), focus, 'career-graph-stat');
      metric.setAttribute('aria-label', '그래프에 표시할 능력치');
      const canvas = node('canvas', 'career-graph');
      canvas.width = 820;
      canvas.height = 225;
      const draw = () => {
        const points = career.growth.map(entry => entry.stats[metric.value]);
        const min = Math.max(0, Math.min(...points) - 2);
        const max = Math.max(...points) + 2;
        const ctx = canvas.getContext('2d');
        const x = i => 50 + i * 735 / Career.WEEKS;
        const y = value => 174 - (value - min) / (max - min) * 148;
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.font = '17px system-ui';
        ctx.fillStyle = '#c8d5ec';
        ctx.textAlign = 'right';
        for (let i = 0; i <= 4; i++) {
          const value = Math.round(min + i * (max - min) / 4);
          ctx.fillText(value, 42, y(value) + 5);
          ctx.beginPath();
          ctx.moveTo(51, y(value));
          ctx.lineTo(790, y(value));
          ctx.strokeStyle = '#374663';
          ctx.stroke();
        }
        ctx.textAlign = 'center';
        for (const week of [0, 5, 10, 15, 20]) ctx.fillText(week ? week + '주' : '시작', x(week), 208);
        ctx.strokeStyle = '#ffcf67';
        ctx.lineWidth = 4;
        ctx.lineJoin = 'round';
        ctx.beginPath();
        points.forEach((value, i) => i ? ctx.lineTo(x(i), y(value)) : ctx.moveTo(x(i), y(value)));
        ctx.stroke();
        points.forEach((value, i) => {
          ctx.beginPath();
          ctx.arc(x(i), y(value), 4, 0, Math.PI * 2);
          ctx.fillStyle = '#ffe3a5';
          ctx.fill();
        });
        const description = statName(metric.value) + ' ' + points[0] + ' → ' + points.at(-1);
        canvas.setAttribute('aria-label', description);
        canvas.setAttribute('role', 'img');
        note.textContent = description;
      };
      const note = node('p', 'career-gain');
      metric.onchange = draw;
      draw();
      return add(node('section', 'career-panel'), node('h2', '', '시즌 성장 그래프'), metric, note, canvas);
    }

    function renderSeason() {
      const awards = career.awards;
      const banner = LeagueUI.champion(club(career.bracket.champion), career.bracket.history.at(-1), awards.seriesMvp,
        [career.player, ...data.players], [['시즌 MVP', awards.mvp], ['신인왕', awards.rookie]]);
      const names = [awards.mvp, awards.rookie, awards.seriesMvp];
      const prizeList = [
        ...['MVP', '신인왕', '한국시리즈 MVP'].map((label, index) => ({
          values: [label, names[index]?.name || '해당 선수 없음', names[index] ? clubName(names[index].team) : '–', League.statSummary(names[index])]
        })),
        ...awards.gloves.map(player => ({ values: ['골든글러브 · ' + League.positionName(player.pos), player.name, clubName(player.team), League.statSummary(player)] }))
      ];
      return add(node('div', 'career-season'), banner,
        add(node('section', 'career-panel'), node('h2', '', '내 시즌 기록'),
          node('p', '', '정규시즌 · ' + summary(career.records[career.player.id])),
          node('p', '', '포스트시즌 · ' + summary(career.postseasonRecords[career.player.id]))),
        growth(),
        add(node('section', 'career-panel'), node('h2', '', '시즌 시상'), table(['부문', '선수', '구단', '주요 성적'], prizeList)),
        renderBracket(),
        add(node('div', 'career-actions'),
          button('레전드 기록실', () => selectTab('archive')),
          button('다음 시즌 시작', () => {
            tab = 'week';
            update(Career.nextSeason(career));
          }, { id: 'career-next-season', kind: 'primary', disabled: Boolean(career.offer.length || career.cutin || saveFailed) })));
    }

    function legendRoom() {
      const seasons = GameSave.loadLegends();
      const players = new Map();
      const titles = new Map();
      const records = {};
      for (const season of seasons) {
        const id = season.careerId || season.id;
        if (!players.has(id)) players.set(id, { recent: season, best: season, career: {}, titles: 0, awards: new Map() });
        const player = players.get(id);
        if (season.regular) {
          const best = player.best.regular;
          if (!best || League.performance(season.regular) > League.performance(best)) player.best = season;
          player.career = League.addBox(player.career, { [id]: season.regular });
        }
        if (Array.isArray(season.awards)) {
          for (const award of new Set(season.awards)) {
            if (typeof award === 'string') player.awards.set(award, (player.awards.get(award) || 0) + 1);
          }
        }
        if (season.champion) player.titles++;
        const champion = season.championTeam || (season.champion ? season.team : null);
        if (champion) titles.set(champion, (titles.get(champion) || 0) + 1);
        for (const { key } of Career.archiveLeaders) {
          const entry = season.leagueLeaders?.[key];
          if (entry && (!records[key] || entry.value > records[key].value)) records[key] = { ...entry, season: season.season };
        }
      }

      const listing = node('div', 'career-legend-grid');
      for (const [id, { recent, best, career: totals, titles: wins, awards }] of players) {
        const color = club(recent.team)?.colors[0] || '#eaba68';
        const card = add(node('article', 'career-panel career-legend'),
          add(node('div', 'career-legend-name'), portrait(recent.player, color),
            add(node('div'), node('span', 'career-eyebrow', clubName(recent.team)), node('h2', '', recent.player.name))),
          add(node('div', 'career-legend-stats'),
            node('h3', '', '최고 시즌 · ' + best.season + '시즌'),
            node('p', '', summary(best.regular)),
            node('h3', '', '통산 정규시즌'),
            node('p', '', summary(totals[id]))),
          (recent.storySummary?.ending && node('p','story-ending-badge',recent.storySummary.ending.title)),
          add(node('div', 'career-legend-honors'),
            wins > 0 && add(node('span', 'career-legend-trophy'), image('img/fx/trophy.png', '', '🏆'), '한국시리즈 ' + wins + '회 우승'),
            ...Array.from(awards, ([award, count]) => node('span', 'career-legend-award', award + (count > 1 ? ' ' + count + '회' : '')))));
        card.style.setProperty('--legend-club', color);
        listing.append(card);
      }
      listing.append(add(node('article', 'career-legend-empty'), portrait({}, '#b5bed3'),
        node('h3', '', '다음 전설의 자리'),
        !seasons.length && node('p', '', '한 시즌을 완주하면 이곳에 기록됩니다.')));

      const clubs = node('ul', 'career-legend-clubs');
      for (const team of data.teams) {
        clubs.append(add(node('li'), LeagueUI.clubBadge(team),
          add(node('div'), node('span', '', team.name), node('b', '', (titles.get(team.id) || 0) + '회'))));
      }
      const board = node('dl', 'career-legend-records');
      for (const { key, label, unit } of Career.archiveLeaders) {
        const entry = records[key];
        board.append(add(node('div'), node('dt', '', '시즌 최다 ' + label),
          add(node('dd'), node('strong', '', entry ? entry.value + unit : '—'),
            entry && node('span', '', entry.name + ' · ' + clubName(entry.team) + ' · ' + entry.season + '시즌'))));
      }
      return add(node('section', 'career-legend-room'), node('h2', '', '레전드 기록실'), listing,
        add(node('section', 'career-panel career-legend-board'), node('h3', '', '구단별 한국시리즈 우승'), clubs),
        add(node('section', 'career-panel career-legend-board'), node('h3', '', '저장된 시즌 리그 최고 기록'), board));
    }

    function acknowledge() {
      const next = { ...career, cutin: null };
      update(next);
      previousFocus?.focus();
      previousFocus = null;
    }

    function cutin() {
      const current = skill(career.cutin);
      if (!current) return null;
      const dialog = node('dialog', 'mg-enter career-acquired mg-panel-gold mg-rarity-' + Career.rarity(current) + ' rarity-' + Career.rarity(current));
      dialog.dataset.team = career.player.team;
      dialog.setAttribute('aria-label', '스킬 획득');
      dialog.oncancel = event => { event.preventDefault(); acknowledge(); };
      const content = node('div', 'career-acquired-card');
      add(dialog, add(content, image(current.icon, '', '✦', 'career-acquired-icon'),
          add(node('div'), node('span', 'career-eyebrow', '스킬 획득! · ' + rarityName[Career.rarity(current)]),
            node('h2', '', current.name), node('p', '', current.desc),
            button('확인', acknowledge, { kind: 'primary', id: 'career-skill-confirm' }))));
      return dialog;
    }

    function dashboard() {
      const area = node('div', 'career-dashboard');
      const nav = node('nav', 'career-nav mg-tabs');
      nav.setAttribute('aria-label', '육성 화면');
      const tabs = [['week', '진행'], ['standings', '순위표'], ['leaders', '개인 기록'], ['growth', '능력치·기술'], ['archive', '레전드 기록실']];
      for (const [id, label] of tabs) {
        const item = button('', () => selectTab(id));
        item.classList.add('mg-tab');
        item.append(node('span', '', label));
        if (id === tab) item.setAttribute('aria-current', 'page');
        nav.append(item);
      }
      if (career.offer.length && tab === 'week') {
        return add(area, nav, offers(), add(node('div', 'career-actions'), button('슬롯 선택', open)));
      }
      const pages = { week: renderWeek, standings: renderStandings, leaders: renderLeaders, growth: renderDevelopment, archive: legendRoom };
      const content = add(node('div', 'career-dashboard-content'), nav,
        saveFailed && add(node('p', 'career-error', saveFailed), button('다시 저장', () => { persist(); render(); })),
        pages[tab](), add(node('div', 'career-actions'), button('슬롯 선택', open)));
      if (career.offer.length && tab !== 'archive') area.append(offers());
      const overview = tab === 'standings' && career.bracket
        ? add(node('div', 'career-league-layout'), content, LeagueUI.bracket(career.bracket, data.teams)) : content;
      add(area, add(node('div', 'career-dashboard-layout' + (career.phase === 'season' ? ' career-dashboard-season' : '')),
        hero(), overview));
      return area;
    }

    function storyScreen() {
      const story = career?.story;
      if (!story || !storyUI) return false;
      if (story.act !== 'pro') return true;
      return career.season === 1 && (career.phase === 'season' && !story.ending ||
        career.phase === 'story_reply' || career.phase === 'event' && Boolean(Story.eventById(data, career.event)) ||
        career.phase === 'match' && Story.nonStart(career, data, Career));
    }

    function render() {
      const layout = view === 'slots' ? slots() : view === 'setup' ? setup() : view === 'archive' ?
        add(node('div'), node('h1', '', '마이 스타'), legendRoom(),
          archiveFromModes ? button('모드 선택', () => show('modes')) : button('슬롯 선택', open)) :
        storyScreen() ? add(node('div','story-shell'), storyUI.render(career),
          saveFailed && node('p','career-error',saveFailed), button('슬롯 선택',open,{ id:'story-save-back' })) : dashboard();
      root.dataset.team = view === 'dashboard' ? career.player.team : '';
      const page = [view, tab, career?.phase, career?.week, Boolean(career?.offer.length)].join(':');
      root.replaceChildren(add(node('div', 'career-shell' + (page !== previousPage ? ' mg-enter' : '')), layout));
      previousPage = page;
      const modal = view === 'dashboard' && career.cutin && !storyScreen() && cutin();
      if (!modal) lastCutin = null;
      if (modal) {
        previousFocus = document.activeElement;
        root.append(modal);
        modal.showModal();
        if (!automatic && career.cutin !== lastCutin) {
          GameAudio.play('skill');
          GameAudio.score('skill', 60, 'career');
        }
        lastCutin = career.cutin;
      }
    }

    function getState() {
      return structuredClone({ slot, view, tab, inScene, career });
    }

    async function autoStep() {
      if (!career) throw new Error('Open a career slot first');
      if (inScene) return runScene();
      if (career.story?.act === 'hs' || career.story?.act === 'draft') {
        const story = career.story;
        switch (story.stage) {
          case 'hub': update(Story.doAction(career, career.fatigue > 49 ? { type:'rest' } :
            { type:'train', index:(story.hsWeek - 1) % 5 }, data, Career)); break;
          case 'event': update(Story.choose(career, Story.choices(career, Story.eventById(data, story.active))[0].index, data, Career)); break;
          case 'reply': update(Story.continueEvent(career, data)); break;
          case 'routine': update(Story.routine(career, 1, data, Career)); break;
          case 'review': update(Story.advance(career, data, Career)); break;
          case 'match': playHighSchool(true); break;
          case 'drill': update(Story.drillResult(career, 720, data, Career)); break;
          case 'draft': update(Story.revealDraft(career, story.draft.clubs[0])); break;
          case 'sign': update(Story.sign(career, data, Career)); break;
        }
        return;
      }
      if (career.story?.act === 'pro' && career.season === 1) {
        if (career.phase === 'story_reply') { update(Story.continueEvent(career, data)); return; }
        if (career.phase === 'event') {
          const event = Story.eventById(data, career.event);
          if (event) { update(Story.choose(career, Story.choices(career, event)[0].index, data, Career)); return; }
        }
        if (career.phase === 'season' && !career.story.ending) {
          update(Story.end(career, Story.endingCandidates(career, data)[0].id, data)); return;
        }
        if (career.phase === 'match' && Story.nonStart(career, data, Career)) {
          update(Story.routine(career, 1, data, Career)); return;
        }
      }

      if (career.cutin) { acknowledge(); return; }
      if (career.offer.length) { update(Career.pickSkill(career, career.offer[0], data)); return; }
      switch (career.phase) {
        case 'training': {
          const plan = career.fatigue >= 55 ? 'rest' :
            career.player.role === 'pitcher' ? (career.week % 2 ? 'control' : 'velo') :
              (career.week % 2 ? 'bat' : 'power');
          update(Career.train(career, plan, data));
          break;
        }
        case 'event': {
          const event = data.events.find(item => item.id === career.event);
          const index = career.fatigue >= 56 ? event.choices.reduce((best, current, i) =>
            (current.reward.fatigue || 0) < (event.choices[best].reward.fatigue || 0) ? i : best, 0) : 0;
          update(Career.pickEvent(career, index, data));
          break;
        }
        case 'match':
        case 'playoffs':
          play();
          if (inScene) await runScene();
          break;
        case 'review':
          if (career.points > 0) {
            const stat = career.player.role === 'pitcher' ? 'control' : 'contact';
            if (career.player.stats[stat] < (career.story && career.season === 1 ? 88 : Career.statLimit(stat))) {
              update(Career.spendPoint(career, stat, data));
              break;
            }
          }
          update(Career.advanceWeek(career, data));
          break;
      }
    }

    async function runToEnd() {
      if (automatic) throw new Error('Career is already running');
      if (!career) throw new Error('Open a career slot first');
      automatic = true;
      try {
        let steps = 0;
        while (career.phase !== 'season' || career.cutin || career.offer.length || career.story && !career.story.ending) {
          if (steps++ > 700) throw new Error('Career exceeded the transition limit');
          await autoStep();
          await new Promise(requestAnimationFrame);
        }
        return getState();
      } finally {
        automatic = false;
      }
    }

    return { open, openArchive: () => { archiveFromModes = true; view = 'archive'; render(); show('career'); }, resume: index => { show('career'); selectSlot(index); }, getState, autoStep, runToEnd };
  }

  window.CareerUI = { create };
})();
