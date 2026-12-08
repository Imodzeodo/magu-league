(function () {
  'use strict';
  // P8-08: 화면 안에서 구단 이름을 「서울 유니콘스 / 유니콘스」로 통일(데이터 short는 좁은 타일용으로 유지)
  const nick = team => (team?.name || '').split(' ').pop() || team?.short || '';

  function node(tag, className, value) {
    const item = document.createElement(tag);
    item.className = className;
    if (value) item.textContent = value;
    return item;
  }

  function clubBadge(club) {
    const badge = node('span', 'mg-club-badge', club?.short || '');
    if (club?.logo) {
      const img = new Image();
      img.alt = '';
      img.onload = () => badge.replaceChildren(img);
      img.src = club.logo;
    }
    return badge;
  }

  function clubLabel(club) {
    const label = node('span', 'mg-club-name');
    label.append(clubBadge(club), club?.name || '미정');
    return label;
  }

  const clubStyles = { speed: '기동력', power: '장타력', pitching: '투수력', balance: '균형' };

  function clubGrid(teams, { selected, choose, members, compact = false, excluded, label, random }) {
    const wrapper = node('div', 'club-picker' + (compact ? ' club-picker-compact' : ''));
    const heading = node('div', 'club-picker-heading');
    const caption = node('strong', '', label);
    const randomButton = node('button', 'button subtle club-random', '랜덤');
    randomButton.type = 'button';
    const grid = node('div', 'club-picker-grid');
    grid.setAttribute('role', 'group');
    grid.setAttribute('aria-label', label || '구단 선택');
    const tiles = teams.map(club => {
      const tile = node('button', 'club-tile');
      tile.type = 'button';
      tile.dataset.club = club.id;
      tile.dataset.team = club.id;
      tile.style.setProperty('--club-color', club.colors[0]);
      tile.style.setProperty('--club-light', club.colors[1]);
      tile.append(clubBadge(club), node('strong', '', compact ? club.short : club.name));
      if (!compact) {
        tile.append(node('small', '', clubStyles[club.style]), node('span', 'club-tile-check', '✓'));
        tile.lastChild.setAttribute('aria-hidden', 'true');
        const chart = node('span', 'club-strength');
        for (const [name, value] of Object.entries(Manager.strength(members(club)))) {
          const bar = node('progress', '');
          bar.max = 100;
          bar.value = Number.isFinite(value) ? value : 0;
          bar.setAttribute('aria-label', name + ' ' + bar.value);
          const metric = node('span', '');
          metric.append(node('small', '', name), bar, node('b', '', String(bar.value)));
          chart.append(metric);
        }
        tile.append(chart);
      }
      tile.onclick = () => choose(club.id);
      return tile;
    });
    function update(value, blocked = excluded) {
      excluded = blocked;
      for (const tile of tiles) {
        tile.setAttribute('aria-pressed', String(tile.dataset.club === value));
        tile.disabled = tile.dataset.club === excluded;
      }
      const selectedClub = teams.find(club => club.id === value);
      caption.textContent = (label || '구단 선택') + ' · ' + (selectedClub?.name || '무작위');
    }
    randomButton.onclick = () => {
      const available = teams.filter(club => club.id !== excluded);
      if (random) random();
      else choose(available[Math.floor(Math.random() * available.length)].id);
    };
    heading.append(caption, randomButton);
    grid.append(...tiles);
    wrapper.append(heading, grid);
    update(selected);
    return { node: wrapper, update };
  }

  function bracket(bracket, teams) {
    if (!bracket) return null;
    const chart = node('ol', 'mg-bracket');
    const findTeam = id => teams.find(team => team.id === id);
    for (const [index, format] of bracket.formats.entries()) {
      const series = bracket.history.find(stage => stage.id === format.id) ||
        (bracket.current?.id === format.id ? bracket.current : null);
      const ids = series?.teams || [bracket.seeds[3 - index], null];
      const stage = node('li', 'mg-panel mg-bracket-stage' + (format.id === 'ks' ? ' mg-panel-gold' : ''));
      stage.append(node('h3', '', format.name));
      for (const [side, id] of ids.entries()) {
        const club = findTeam(id);
        const row = node('div', 'mg-bracket-team');
        if (club) row.dataset.team = club.id;
        if (series?.state.winner === side) row.classList.add('mg-bracket-winner');
        row.append(clubLabel(club), node('b', 'mg-num', String(series?.state.wins[side] ?? '—')));
        stage.append(row);
      }
      if (series && !series.state.finished) stage.append(node('small', '', '다음 경기 · ' + (series.games.length + 1) + '차전'));
      chart.append(stage);
    }
    return chart;
  }

  function champion(club, series, mvp, players = [], honors = []) {
    const banner = node('section', 'mg-champion mg-panel-gold');
    banner.dataset.team = club.id;
    const prize = node('div', 'mg-champion-prize');
    const trophy = new Image();
    trophy.alt = '우승 트로피';
    trophy.onerror = () => trophy.replaceWith(node('span', '', '🏆'));
    trophy.src = 'img/fx/trophy.png';
    prize.append(clubBadge(club), trophy);
    banner.append(node('span', 'mg-champion-kicker', '한국시리즈 챔피언'), prize,
      node('h2', 'mg-title', club.name + ' 우승!'));
    if (series) banner.append(node('p', 'mg-num', '시리즈 전적 ' + series.state.wins[series.state.winner] +
      '승 ' + series.state.wins[1 - series.state.winner] + '패'));
    const awards = node('div', 'mg-champion-awards');
    if (mvp) {
      const card = node('article', 'mg-panel mg-panel-gold mg-mvp-card');
      const player = players.find(player => player.id === mvp.id);
      if (player?.portrait) {
        const photo = new Image();
        photo.alt = '';
        photo.src = player.portrait;
        photo.onerror = () => photo.remove();
        card.append(photo);
      }
      const copy = node('div', 'mg-mvp-copy');
      const stats = mvp.role === 'pitcher' ?
        [['승리', mvp.wins], ['평균자책', mvp.outs ? (mvp.earned * 27 / mvp.outs).toFixed(2) : '—'], ['탈삼진', mvp.strikeouts]] :
        [['타율', mvp.ab ? (mvp.hits / mvp.ab).toFixed(3).replace(/^0/, '') : '—'], ['홈런', mvp.hr], ['타점', mvp.rbi]];
      const strip = node('div', 'mg-mvp-stats');
      for (const [label, value] of stats) {
        const metric = node('div', '');
        metric.append(node('small', '', label), node('strong', 'mg-num', String(value)));
        strip.append(metric);
      }
      copy.append(node('small', 'mg-ribbon', '한국시리즈 MVP'), node('h3', '', mvp.name), strip);
      card.append(copy);
      awards.append(card);
    }
    const side = node('div', 'mg-champion-honors');
    for (const [label, player] of honors) {
      if (!player) continue;
      const row = node('div', 'mg-panel');
      row.append(node('small', '', label), node('strong', '', player.name), node('small', '', League.statSummary(player)));
      side.append(row);
    }
    if (side.childElementCount) awards.append(side);
    if (awards.childElementCount) banner.append(awards);
    return banner;
  }

  function lineScore(game, teams) {
    const table = node('table', 'line-score broadcast-line-score');
    table.setAttribute('aria-label', '이닝별 득점, 안타, 실책');
    const innings = Math.max(game.innings, game.inning);
    const head = table.createTHead().insertRow();
    for (const label of ['구단', ...Array.from({ length: innings }, (_, i) => i + 1), 'R', 'H', 'E']) {
      const cell = node('th', '', label);
      cell.scope = 'col';
      if (!game.finished && label === game.inning) cell.classList.add('current-inning');
      head.append(cell);
    }
    const body = table.createTBody();
    teams.forEach((team, side) => {
      const row = body.insertRow();
      const label = node('th', '', nick(team));
      label.scope = 'row';
      label.title = team.name;
      row.append(label);
      for (let i = 0; i < innings; i++) {
        const cell = row.insertCell();
        cell.textContent = game.lines[side][i] ?? '–';
        if (!game.finished && i + 1 === game.inning && Rules.battingSide(game) === side) cell.classList.add('current-inning');
      }
      for (const value of [game.scores[side], game.hits[side], game.errors?.[side] || 0]) row.insertCell().textContent = value;
    });
    return table;
  }

  function probabilityChart(game, teams, broadcast) {
    const panel = node('section', 'broadcast-chance');
    const home = League.homeWinProbability(game);
    const chart = document.createElement('canvas');
    chart.width = 560;
    chart.height = 127;
    chart.setAttribute('role', 'img');
    chart.setAttribute('aria-label', '이닝별 승리 확률. 금색은 원정, 하늘색은 홈, 흰 점은 승부처');
    const labels = node('div', 'broadcast-chance-labels');
    labels.append(node('span', 'chance-away', nick(teams[0]) + ' ' + (100 - home) + '%'),
      node('span', 'chance-home', nick(teams[1]) + ' ' + home + '%'));
    const header = node('div', 'broadcast-chance-header');
    header.append(node('h3', '', '승리 확률'), labels);
    panel.append(header, chart);
    const ctx = chart.getContext('2d');
    const at = League.gameProgress(game);
    const end = Math.max(game.innings * 6, at);
    const x = n => 32 + 510 * n / end;
    const y = n => 9 + (100 - n) * .94;
    const points = [...(broadcast?.points || [{ at: 0, home: 50 }]), ...(broadcast?.moments || []), { at, home, sequence: Number.MAX_SAFE_INTEGER }]
      .sort((a, b) => a.at - b.at || (a.sequence || 0) - (b.sequence || 0));
    ctx.font = '12px system-ui';
    ctx.fillStyle = '#aabbd7';
    for (const tick of [100, 50, 0]) {
      ctx.fillText(String(tick), 2, y(tick) + 4);
      ctx.strokeStyle = tick === 50 ? '#647491' : '#344460';
      ctx.beginPath();
      ctx.moveTo(x(0), y(tick));
      ctx.lineTo(x(end), y(tick));
      ctx.stroke();
    }
    ctx.textAlign = 'center';
    const intervals = Math.max(game.innings, game.inning);
    for (let inning = 1; inning <= intervals; inning++) {
      if ((inning - 1) % Math.ceil(intervals / 10) !== 0 && inning !== intervals) continue;
      ctx.fillText(inning + '회', x(Math.min(end, (inning - 1) * 6 + 2)), 122);
    }
    for (const [color, probability] of [['#ffce77', value => 100 - value], ['#7ddfff', value => value]]) {
      ctx.strokeStyle = color;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      points.forEach((point, i) => {
        if (i) ctx.lineTo(x(point.at), y(probability(point.home)));
        else ctx.moveTo(x(point.at), y(probability(point.home)));
      });
      ctx.stroke();
    }
    for (const key of broadcast?.keys || []) GameFX.circle(ctx, x(key.at), y(key.home), 3.5, '#fff8df');
    for (const moment of broadcast?.moments || []) {
      if (Math.abs(moment.change) < 7 && !moment.greatPlay) continue;
      const batting = moment.side ?? Number(moment.half === 'bottom');
      const side = moment.change ? Number(moment.change > 0) : moment.greatPlay ? 1 - batting : batting;
      const value = side === 0 ? 100 - moment.home : moment.home;
      GameFX.circle(ctx, x(moment.at), y(value), 4.7, side === 0 ? '#ffce77' : '#7ddfff');
      GameFX.circle(ctx, x(moment.at), y(value), 2.1, '#fff8df');
    }
    return panel;
  }

  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  function gameReport(report, player, quick = false, replayFor) {
    const { game, teams, broadcast, pitchers, mvp } = report;
    const winner = teams[game.winner];
    const panel = node('article', 'broadcast-result');
    const heading = node('h1', '', winner.name + ' 승리!');
    if (quick) heading.id = 'result-heading';
    const emblem = clubBadge(winner);
    emblem.classList.add('broadcast-winner-logo');
    const top = node('header', 'broadcast-result-hero');
    const score = node('p', 'final-score', '');
    if (quick) score.id = 'final-score';
    const paintScore = progress => {
      score.textContent = teams[0].name + '  ' + Math.round(game.scores[0] * progress) + ' : ' +
        Math.round(game.scores[1] * progress) + '  ' + teams[1].name;
    };
    paintScore(1);
    if (!reduceMotion.matches) requestAnimationFrame(start => {
      const frame = now => {
        if (!panel.isConnected || !panel.getClientRects().length) return;
        const t = Math.min(1, (now - start) / 610);
        paintScore(1 - (1 - t) ** 2);
        if (t < 1) requestAnimationFrame(frame);
      };
      frame(start);
    });
    const title = node('div', '');
    title.append(heading, score);
    top.append(emblem, title);
    const line = node('div', 'line-scroll');
    const table = lineScore(game, teams);
    if (quick) table.id = 'line-score';
    line.append(table);
    const feature = node('section', 'result-feature broadcast-result-feature');
    if (quick) feature.id = 'result-feature';
    if (mvp) {
      const portrait = document.createElement('canvas');
      portrait.width = portrait.height = 176;
      portrait.setAttribute('aria-hidden', 'true');
      const paint = () => GameFX.portrait(portrait.getContext('2d'), player, 0, 0, 176, 176, winner.colors[0]);
      paint();
      GameFX.asset(player?.portrait, paint);
      const copy = node('div', '');
      copy.append(node('span', 'mg-ribbon', '경기 MVP'), node('h2', '', mvp.name), node('p', '', League.statSummary(mvp)));
      feature.append(portrait, copy);
    }
    const decisions = node('dl', 'broadcast-decisions');
    ['승리 투수', '패전 투수', '세이브'].forEach((title, i) => {
      const row = node('div', '');
      row.append(node('dt', '', title), node('dd', '', pitchers[i] || '—'));
      decisions.append(row);
    });
    feature.append(decisions);
    const highlights = node('section', 'broadcast-highlights');
    const list = node('ol', '');
    for (const moment of broadcast?.moments || []) {
      const item = node('li', '');
      const label = moment.inning + '회 ' + (moment.half === 'top' ? '초' : '말') + ' · ' + moment.name;
      const fieldLabel = { diveCatch: '다이빙 캐치', homePlate: '홈 크로스플레이', closeOut: '접전 아웃' }[moment.fieldReplay];
      const play = [fieldLabel || (moment.greatPlay ? '호수비!' : moment.walkOff ? '끝내기' : moment.goAhead ? '역전' : ''), moment.runs ? moment.runs + '점' : '',
        Rules.LABELS[moment.kind]].filter(Boolean).join(' ');
      const side = moment.change >= 0 ? 1 : 0;
      const swing = moment.change ? nick(teams[side]) + ' +' + Math.abs(moment.change) + '%p' : '—';
      item.append(node('div', 'highlight-copy'));
      item.firstChild.append(node('small', '', label), node('strong', '', play));
      item.append(node('b', side ? 'chance-home' : 'chance-away', swing));
      const replay = replayFor?.(moment);
      if (replay) {
        const button = node('button', 'button subtle', '다시 보기');
        button.type = 'button';
        button.onclick = replay;
        item.append(button);
      }
      list.append(item);
    }
    highlights.append(node('h3', '', '명장면'), list);
    if (!list.children.length) highlights.append(node('p', '', '기록된 명장면이 없습니다.'));
    const analysis = node('div', 'broadcast-result-analysis');
    analysis.append(probabilityChart(game, teams, broadcast), highlights);
    panel.append(top, line, feature, analysis);
    return panel;
  }

  function stadiums(home, records) {
    const venues = Stadium.list();
    const panel = node('section', 'manager-stack stadium-catalog');
    const head = node('header', 'mg-panel');
    const picker = node('select');
    picker.id = 'league-stadium';
    picker.setAttribute('aria-label', '구장 선택');
    picker.replaceChildren(...venues.map(park => new Option(park.name, park.id)));
    picker.value = Stadium.get(home)?.id || '';
    head.append(node('h2', '', '리그 구장'), picker);
    const contents = node('section', 'mg-panel stadium-catalog-content');
    const canvas = node('canvas');
    canvas.width = 720;
    canvas.height = 405;
    canvas.setAttribute('role', 'img');
    const details = node('div', 'stadium-catalog-details');
    contents.append(canvas, details);
    panel.append(head, contents);
    function paint() {
      const park = Stadium.get(picker.value);
      if (!park) return;
      const entries = [['좌측', park.fence.lf], ['좌중간', park.fence.lcf], ['중앙', park.fence.cf],
        ['우중간', park.fence.rcf], ['우측', park.fence.rf]];
      canvas.setAttribute('aria-label', park.name + ' 외야 펜스 · ' + entries.map(([label, metres]) => label + ' ' + metres + 'm').join(', '));
      Stadium.drawTop(canvas.getContext('2d'), canvas.width, canvas.height, park, { daypart: 'day', lowSpec: true });
      const table = node('dl', 'stadium-figures');
      const record = records[park.id];
      for (const [label, value] of [...entries.map(([label, value]) => [label + ' 펜스', value + 'm']),
        ['담장 높이', park.wallH + 'm'], ['홈런 친화 지수', (Stadium.hrFactor(park) * 100).toFixed(1)],
        ['최장 홈런', record?.homeRun ? record.homeRun + 'm' : '기록 없음'],
        ['최다 관중', record?.attendance ? record.attendance.toLocaleString('ko-KR') + '명' : '기록 없음']]) {
        const row = node('div');
        row.append(node('dt', '', label), node('dd', '', value));
        table.append(row);
      }
      details.replaceChildren(node('h3', '', park.name), node('p', '', park.desc), table);
    }
    picker.onchange = paint;
    paint();
    return panel;
  }

  window.LeagueUI = { clubBadge, clubLabel, clubGrid, bracket, champion, lineScore, probabilityChart, gameReport, stadiums };
})();
