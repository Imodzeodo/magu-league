(function () {
  'use strict';

  const achievements = {
    '첫 타석과 마운드': [
      ['first-hit', '안타 신고식', '직접 조작 경기에서 첫 안타를 때린다'],
      ['double', '2루까지', '직접 조작 경기에서 2루타를 때린다'],
      ['triple', '한 베이스 더', '직접 조작 경기에서 3루타를 때린다'],
      ['walk', '볼 넷', '직접 조작 경기에서 볼넷을 고른다'],
      ['home-run', '담장을 넘겨라', '직접 조작 경기에서 홈런을 때린다'],
      ['slam', '주자가 모두 들어옵니다', '직접 조작 경기에서 만루 홈런을 때린다'],
      ['walkoff', '오늘의 마지막 스윙', '끝내기 홈런을 때린다'],
      ['just', '저스트 미트', '한 번의 스윙에서 타이밍과 커서를 모두 맞춘다'],
      ['strikeout', '세 번째 스트라이크', '직접 던져 첫 삼진을 잡는다'],
      ['command', '미트 한가운데', '조준한 코스에 공을 정확하게 보낸다'],
      ['special', '비장의 타법', '특수타법을 발동한다'],
      ['magic', '마구 해금', '마구를 발동한다']
    ],
    '빠른 대결': [
      ['quick-finish', '마지막 아웃까지', '빠른 대결을 끝까지 진행한다'],
      ['quick-win', '적지의 환호', '빠른 대결에서 승리한다'],
      ['quick-shutout', '한 점도 없다', '빠른 대결에서 무실점 승리를 거둔다'],
      ['quick-extra', '아직 끝나지 않았다', '빠른 대결에서 연장전에 돌입한다'],
      ['quick-multi', '멀티 홈런', '빠른 대결 한 경기에서 홈런을 두 개 이상 때린다']
    ],
    '수비 연습장': [
      ['practice-complete', '첫 수비 훈련', '수비 연습장에서 한 단계를 마친다'],
      ['practice-three-stars', '연습장의 별', '수비 연습장 한 단계에서 별 세 개를 얻는다'],
      ['great-play', '그걸 잡았다고?', '직접 조작 경기에서 다이빙으로 안타성 타구를 잡는다']
    ],
    '도전 시나리오': [
      ['challenge-first','첫 도전 클리어','시나리오 기본 목표를 달성한다'],
      ['challenge-15','승부사','도전 별 15개를 모은다'],
      ['challenge-35','가을의 남자','도전 별 35개를 모은다'],
      ['challenge-60','야간 폭죽','도전 별 60개를 모아 도전 구장의 야간 연출을 연다'],
      ['challenge-80','코리아 마구 리그 전설','도전 별 80개를 모은다']
    ],
    '마이 스타': [
      ['debut', '프로 유니폼', '육성 선수를 처음 등록한다'],
      ['trained', '첫 훈련', '주간 훈련을 한 번 마친다'],
      ['level-five', '기대주', '선수 레벨 5에 도달한다'],
      ['level-ten', '팀의 중심', '선수 레벨 10에 도달한다'],
      ['five-skills', '다재다능', '한 선수로 스킬 다섯 개를 배운다'],
      ['ten-skills', '내가 고른 야구', '한 선수로 스킬 열 개를 배운다'],
      ['career-first-win', '선발승', '육성 투수로 정규시즌 1승을 기록한다'],
      ['career-post', '가을 예약', '육성 선수 소속 구단이 포스트시즌에 진출한다'],
      ['career-end', '한 시즌을 달리다', '육성 모드에서 한 시즌을 마친다'],
      ['career-title', '우승 반지', '육성 선수 소속 구단으로 한국시리즈에서 우승한다'],
      ['career-mvp', '우리 팀의 별', '육성 선수가 시즌 MVP를 받는다']
    ],
    '감독실': [
      ['manager-debut', '더그아웃에 오신 것을', '감독으로 처음 부임한다'],
      ['manager-win', '감독의 첫 승', '감독 구단으로 정규시즌 1승을 거둔다'],
      ['manager-ten', '10승 감독', '한 정규시즌에서 10승을 거둔다'],
      ['manager-train', '오늘의 특훈', '감독 훈련 포인트를 사용한다'],
      ['manager-sign', '계약 성사', '자유계약 선수를 영입한다'],
      ['manager-legend', '다시 그라운드로', '레전드 기록실에서 선수를 영입한다'],
      ['manager-card', '승부수', '경기 중 감독 카드를 사용한다'],
      ['manager-steal', '달려!', '도루 작전을 성공시킨다'],
      ['manager-post', '가을의 감독', '감독 구단으로 포스트시즌에 진출한다'],
      ['manager-end', '시즌 결산', '감독 모드에서 포스트시즌을 마친다'],
      ['manager-title', '트로피를 들어라', '감독 구단으로 한국시리즈에서 우승한다']
    ]
  };
  const all = Object.values(achievements).flat();
  let timer;
  let lastManagerWins = null;

  function showNotice(text) {
    const notice = document.getElementById('achievement-notice');
    if (!notice || !text) return;
    notice.textContent = text;
    notice.hidden = false;
    clearTimeout(timer);
    timer = setTimeout(() => { notice.hidden = true; }, 3500);
  }

  function emit(eventName, amount = 1, opts = {}) {
    if (!eventName || typeof window === 'undefined' || !window.Daily || !window.GameSave) return null;
    try {
      const state = GameSave.loadDaily();
      const res = Daily.recordEvent(state, eventName, amount, {
        data: { ...(window.DATA || {}), challenge: window.Challenge },
        ...opts
      });
      GameSave.saveDaily(res.state);
      if (res.newlyCompletedDaily.length) {
        showNotice('일일 도전 달성! 도전 탭에서 별(★) 보상을 수령하세요.');
      } else if (res.newlyCompletedWeekly.length) {
        showNotice('주간 목표 달성! 도전 탭에서 진행도를 확인하세요.');
      }
      return res;
    } catch (_) {
      return null;
    }
  }

  function emitFromAchievementIds(ids) {
    for (const id of ids) {
      if (!id) continue;
      if (id === 'home-run') emit('homeRun', 1);
      else if (id === 'first-hit') emit('hit', 1);
      else if (id === 'great-play') emit('greatPlay', 1);
      else if (id === 'just') emit('justMeet', 1);
      else if (id === 'strikeout') emit('strikeout', 1);
      else if (id === 'magic') emit('magicPitch', 1);
      else if (id === 'manager-steal') emit('steal', 1);
    }
  }

  function el(tag, className, content) {
    const item = document.createElement(tag);
    if (className) item.className = className;
    if (content) item.textContent = content;
    return item;
  }

  function unlock(...ids) {
    emitFromAchievementIds(ids);
    const saved = GameSave.loadAchievements();
    const fresh = all.filter(([id]) => ids.includes(id) && !saved[id]);
    if (!fresh.length || !GameSave.saveAchievements(Object.fromEntries(fresh.map(([id]) => [id, Date.now()])))) return;
    showNotice('업적 달성 · ' + fresh.map(([, name]) => name).join(' · '));
  }

  function pickQuickMvpId(game, plays) {
    const scores = new Map();
    const bump = (id, pts) => { if (id) scores.set(id, (scores.get(id) || 0) + pts); };
    for (const p of (plays || [])) {
      if (p.side === game.winner) {
        if (p.kind === 'homeRun') bump(p.batter, 5 + (p.runs || 1));
        else if (p.hitKind) bump(p.batter, 2 + (p.runs || 0));
      } else if (p.kind === 'strikeout') {
        bump(p.pitcher, 1.5);
      }
    }
    let bestId = null;
    let bestPts = -1;
    for (const [id, pts] of scores.entries()) {
      if (pts > bestPts) { bestPts = pts; bestId = id; }
    }
    return bestId;
  }

  function quick(game, plays, mvpId) {
    unlock('quick-finish', game.winner === 0 && 'quick-win',
      game.winner === 0 && !game.scores[1] && 'quick-shutout', game.inning > game.innings && 'quick-extra',
      plays.filter(play => play.side === 0 && play.kind === 'homeRun').length >= 2 && 'quick-multi');
    if (game.winner === 0) {
      emit('gameWin', 1);
      emit('quickWin', 1);
    }
    const steals = (plays || []).filter(p => p.side === 0 && p.kind === 'steal').length;
    if (steals > 0) emit('steal', steals);
    const magicKs = (plays || []).filter(p => p.side === 1 && p.kind === 'strikeout' && p.skill).length;
    if (magicKs > 0) emit('magicStrikeout', magicKs);

    grantMvp(mvpId || pickQuickMvpId(game, plays), document.getElementById('result-report'));
  }

  function grantMvp(playerId, report) {
    if (!playerId || !window.Album) return;
    const result = Album.grantMvpCard(GameSave.loadAlbum(), playerId, { data: window.DATA, legends: GameSave.loadLegends() });
    if (!result.ok || !GameSave.saveAlbum(result.state)) return;
    const label = result.isNew ? '신규 MVP 카드 획득 · ' + result.card.name : 'MVP 중복 카드 · 추억 조각 +' + result.shardsGained;
    const notice = el('p', 'daily-toast daily-mvp-note', '🃏 ' + label);
    const host = report && (report.querySelector('.result-feature > div') || report);
    if (host) host.append(notice);
    return notice;
  }

  function career(state, previous) {
    const line = state.records[state.player.id];
    unlock((!state.story || ['pro', 'epilogue'].includes(state.story.act)) && 'debut', state.report.training && 'trained', state.level >= 5 && 'level-five', state.level >= 10 && 'level-ten',
      state.known.length >= 5 && 'five-skills', state.known.length >= 10 && 'ten-skills', line?.wins && 'career-first-win',
      state.bracket?.seeds?.includes(state.player.team) && 'career-post', state.phase === 'season' && 'career-end',
      state.bracket?.champion === state.player.team && 'career-title', state.awards?.mvp?.id === state.player.id && 'career-mvp');

    if (previous?.id === state.id && previous) {
      const week = value => value.story?.act === 'hs' ? value.story.hsWeek : value.week;
      if (week(state) > week(previous)) emit('storyWeek', week(state) - week(previous));
      const seen = new Set(previous.story?.seen || previous.seen || []);
      const events = (state.story?.seen || state.seen || []).filter(id => !seen.has(id)).length;
      if (events) emit('storyEvent', events);
    }
  }

  function manager(state) {
    const wins = state.results.filter(game => game.away === state.team && game.awayRuns > game.homeRuns ||
      game.home === state.team && game.homeRuns > game.awayRuns).length;
    unlock('manager-debut', wins > 0 && 'manager-win', wins >= 10 && 'manager-ten',
      state.bracket?.seeds.includes(state.team) && 'manager-post', state.phase === 'summary' && 'manager-end',
      state.bracket?.champion === state.team && 'manager-title');
    if (lastManagerWins !== null && wins > lastManagerWins) {
      const delta = wins - lastManagerWins;
      emit('managerWin', delta);
      emit('gameWin', delta);
    }
    lastManagerWins = wins;
  }

  function render(root, view, data, show) {
    const page = el('div', 'collection-wrap');
    const tabs = el('nav', 'mg-tabs');
    for (const [id, label] of [['achievements', '업적'], ['skills', '스킬 도감']]) {
      const button = el('button', 'button mg-tab', label);
      if (id === view) button.setAttribute('aria-current', 'page');
      button.onclick = () => { render(root, id, data, show); window.scrollTo(0, 0); };
      tabs.append(button);
    }
    const back = el('button', 'button subtle', '모드 선택');
    back.onclick = () => show('modes');
    tabs.append(back);
    page.append(tabs);
    if (view === 'achievements') {
      const saved = GameSave.loadAchievements();
      page.append(el('h1', 'mg-title', '업적 · ' + all.filter(([id]) => saved[id]).length + ' / ' + all.length));
      for (const [category, entries] of Object.entries(achievements)) {
        const section = el('section', 'mg-panel');
        const list = el('ul', 'collection-grid');
        for (const [id, name, description] of entries) {
          const item = el('li', 'collection-entry');
          item.append(el('strong', '', name), el('p', '', description), el('small', saved[id] ? 'unlocked' : '', saved[id] ? '달성' : '미달성'));
          list.append(item);
        }
        section.append(el('h2', '', category), list);
        page.append(section);
      }
    } else {
      page.append(el('h1', 'mg-title', '스킬 도감'));
      const select = el('select');
      select.setAttribute('aria-label', '스킬 종류');
      const kinds = { all: '전체', passive: '패시브', special_bat: '특수타법', magic_pitch: '마구' };
      for (const [id, label] of Object.entries(kinds)) select.add(new Option(label, id));
      const search = el('input');
      search.type = 'search';
      search.placeholder = '스킬 이름 검색';
      search.setAttribute('aria-label', search.placeholder);
      const filter = el('div', 'collection-filters');
      filter.append(select, search);
      const list = el('ul', 'collection-grid');
      const count = el('p', 'collection-count');
      count.setAttribute('role', 'status');
      function refresh() {
        const entries = (data.skills || []).filter(skill => (select.value === 'all' || skill.kind === select.value) &&
          skill.name.toLocaleLowerCase().includes(search.value.trim().toLocaleLowerCase()));
        count.textContent = entries.length + '개 스킬';
        list.replaceChildren(...entries.map(skill => {
          const rarity = Career.rarity(skill);
          const item = el('li', 'collection-entry mg-rarity-' + rarity);
          const icon = new Image();
          icon.alt = '';
          icon.loading = 'lazy';
          icon.onerror = () => icon.replaceWith(el('span', '', '✦'));
          icon.src = skill.icon;
          const tag = el('small', 'mg-rarity-tag', { common: '일반', rare: '희귀', legendary: '전설', weakness: '약점' }[rarity]);
          const labels = el('div', 'collection-skill-header');
          labels.append(icon, el('strong', '', skill.name), tag);
          const requirements = skill.unlock || {};
          const conditions = [requirements.level && 'Lv.' + requirements.level,
            ...Object.entries(requirements.stat || {}).map(([key, value]) => (Career.STATS[key] || key) + ' ' + value),
            requirements.event && '이벤트 · ' + (data.events.find(event => event.id === requirements.event)?.title || '주간 이벤트')].filter(Boolean);
          item.append(labels, el('small', '', kinds[skill.kind] + ' · ' + ({ pitcher: '투수', batter: '타자', both: '공통' }[skill.role] || '공통')),
            el('p', '', skill.desc), conditions.length ? el('small', '', '획득 조건 · ' + conditions.join(' · ')) : el('small'));
          return item;
        }));
      }
      select.onchange = search.oninput = refresh;
      refresh();
      page.append(filter, count, list);
    }
    root.replaceChildren(page);
  }

  // Apply saved unlocked club uniform theme on startup (cosmetic only)
  if (typeof document !== 'undefined') {
    document.addEventListener('DOMContentLoaded', () => {
      try { if (window.GameSave && GameSave.loadAlbum) GameSave.loadAlbum(); } catch (_) { /* ignore */ }
    });
  }

  window.GameProgress = { unlock, emit, quick, grantMvp, career, manager, render };
})();
