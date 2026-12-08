(function () {
  'use strict';

  function node(tag, css, content) {
    const el = document.createElement(tag);
    if (css) el.className = css;
    if (content) el.textContent = content;
    return el;
  }

  function section(title, ...children) {
    const el = node('section', 'extra-panel mg-panel');
    el.append(node('h2', '', title), ...children);
    return el;
  }

  function action(title, click, id, primary = false) {
    const el = node('button', 'button ' + (primary ? 'primary' : 'subtle'), title);
    el.type = 'button';
    el.id = id;
    el.onclick = click;
    return el;
  }

  function header(title, description) {
    const el = node('header', 'extra-heading');
    el.append(node('h1', '', title), node('p', '', description));
    return el;
  }

  function actions(...items) {
    const el = node('div', 'extra-actions');
    el.append(...items);
    return el;
  }

  function stats(rows) {
    const el = node('div', 'extra-stats');
    for (const [label, number] of rows) {
      const cell = node('div', 'extra-stat');
      cell.append(node('small', '', label), node('strong', 'mg-num', String(number)));
      el.append(cell);
    }
    return el;
  }

  function derbyPicker(root, players, clubs, record, begin, back) {
    const selector = node('select', 'extra-select');
    selector.id = 'derby-player';
    selector.setAttribute('aria-label', '출전 타자');
    selector.replaceChildren(...players.map(p => new Option(p.name + ' · ' + (p.legend ? '레전드 기록실' :
      clubs.find(t => t.id === p.team)?.short || p.team) + ' · 파워 ' + p.stats.power, p.id)));
    const label = node('label', '', '출전 타자');
    label.htmlFor = selector.id;
    const launch = action('더비 시작', () => begin(players.find(p => p.id === selector.value)), 'derby-play', true);
    launch.disabled = players.length < 4;
    root.replaceChildren(header('홈런 더비', '10아웃제 · 예선 두 라운드와 결승'), section('출전 등록',
      actions(label, selector), stats([['최고 홈런', record.homers || 0], ['최장 비거리', record.distance ? record.distance + 'm' : '—']]),
      actions(action('모드 선택', back, 'derby-back'), launch)));
  }

  function derbyRound(root, state, result, next, restart, back) {
    const score = state.completed.at(-1);
    if (score && score.homers > 0 && window.GameProgress && GameProgress.emit) {
      GameProgress.emit('derbyHomeRun', score.homers);
      GameProgress.emit('homeRun', score.homers);
    }
    const rivals = score.rivals.map(p => [p.name, p.homers + '개']);
    root.replaceChildren(header(result.done ? result.won ? '더비 우승!' : '더비 종료' : Derby.ROUNDS[state.round] + ' 종료',
      state.batter.name + ' · ' + (result.done ? result.won ? '결승 승리' : '이번 대회 기록' : '다음 라운드 진출')),
      section('라운드 성적', stats([['홈런', score.homers], ['최장 비거리', score.distance ? score.distance + 'm' : '—'], ...rivals]),
        actions(action('모드 선택', back, 'derby-menu'),
          result.done ? action('다시 출전', restart, 'derby-restart', true) :
            action('다음 라운드', next, 'derby-next', true))));
  }

  function openAlbumView(root, onBack, initialClub, backLabel) {
    if (!window.DailyUI || !window.Album || !window.Daily || !window.GameSave) return;
    const data = window.DATA || { teams: [], players: [], skills: [] };
    const legends = GameSave.loadLegends ? GameSave.loadLegends() : [];
    const catalog = Album.catalog(data, legends);
    let activeClub = initialClub || (data.teams && data.teams[0] ? data.teams[0].id : 'star');
    let toast = '';

    function paint() {
      const dailyState = GameSave.loadDaily();
      const albumState = GameSave.loadAlbum();
      const host = node('div', 'daily-album-host');
      const topBar = actions(action(backLabel || '← 도전 목록', onBack, 'album-back'));
      const slot = node('div', '');
      const handleExchange = cardId => {
        const res = Album.exchangeCard(GameSave.loadAlbum(), cardId, { catalog });
        if (res.ok) {
          GameSave.saveAlbum(res.state);
          toast = `✨ ${res.card.name} 카드를 추억 조각 ${Album.EXCHANGE_COST}개로 교환했습니다!`;
        } else {
          toast = `교환 불가 (${res.reason})`;
        }
        paint();
      };
      DailyUI.renderAlbum(slot, {
        dailyState,
        albumState,
        data,
        catalog,
        legends,
        activeClub,
        onSelectClub: cid => { activeClub = cid; toast = ''; paint(); },
        onOpenPack: () => {
          const curDaily = GameSave.loadDaily();
          const curAlbum = GameSave.loadAlbum();
          const res = Album.openPack(curAlbum, { catalog, dailyState: curDaily });
          if (!res.ok) {
            toast = res.reason === 'not_enough_stars' ? '별(★)이 부족합니다. 일일 도전으로 별을 모아보세요!' : res.reason;
            paint();
            return;
          }
          GameSave.saveAlbum(res.state);
          if (res.dailyState) GameSave.saveDaily(res.dailyState);
          toast = '';
          paint();
          DailyUI.openPackModal(res, {
            albumState: res.state,
            data,
            onExchange: handleExchange
          });
        },
        onExchange: handleExchange,
        onSelectTheme: tid => {
          const res = Album.setActiveTheme(GameSave.loadAlbum(), tid);
          if (res.ok) {
            GameSave.saveAlbum(res.state);
            toast = tid ? '🎨 구단 유니폼 색 테마를 적용했습니다!' : '기본 테마로 복원했습니다.';
          }
          paint();
        }
      });
      host.append(topBar);
      if (toast) host.append(node('div', 'daily-toast', toast));
      host.append(slot);
      root.replaceChildren(host);
    }

    paint();
  }

  function challengeList(root, records, select, back) {
    const total = Challenge.total(records);
    const groups = Challenge.tiers.map((tier,i) => {
      const list = node('div','challenge-grid');
      const entries = Challenge.scenarios.filter(s => s.tier === i);
      const locked = total < entries[0].unlockStars;
      for (const scenario of entries) {
        const stars = Math.min(3, Math.max(0, Number.isInteger(records[scenario.id]?.stars) ? records[scenario.id].stars : 0));
        const button = action(scenario.title, () => select(scenario), 'scenario-' + scenario.id);
        button.disabled = locked;
        button.append(node('small','', Challenge.labels[scenario.mode] + ' · 난이도 ' + scenario.difficulty +
          ' · ' + '★'.repeat(stars) + '☆'.repeat(3-stars)));
        list.append(button);
      }
      const requirement = i ? ' · 별 ' + entries[0].unlockStars + '개' + (locked ? ' 필요' : ' 달성') : '';
      return section(tier + requirement,list);
    });

    const dailySlot = node('div', 'daily-challenge-slot');
    dailySlot.id = 'daily-top-card';
    if (window.DailyUI && window.Daily && window.GameSave) {
      const renderDaily = toastMsg => {
        const data = { ...(window.DATA || {}), challenge: window.Challenge };
        const dState = GameSave.loadDaily();
        const aState = window.Album ? GameSave.loadAlbum() : null;
        const inner = node('div', '');
        DailyUI.renderTopCard(inner, {
          dailyState: dState,
          albumState: aState,
          data,
          onOpenAlbum: () => openAlbumView(root, () => challengeList(root, records, select, back)),
          onStartChallenge: ch => {
            if (ch.scenario) {
              select(ch.scenario);
            } else {
              back();
            }
          },
          onClaimDaily: id => {
            const res = Daily.claimDaily(GameSave.loadDaily(), id, { data });
            if (res.ok) GameSave.saveDaily(res.state);
            renderDaily(res.ok
              ? `★ +${res.starsAwarded}${res.streakBonus ? ` (+연속 보너스 ★${res.streakBonus})` : ''} 수령 완료!`
              : `수령 불가 (${res.reason})`);
          },
          onClaimWeekly: () => {
            const res = Daily.claimWeekly(GameSave.loadDaily(), {});
            if (res.ok) GameSave.saveDaily(res.state);
            renderDaily(res.ok ? `🏆 「${res.title}」 칭호 + ★${res.starsAwarded} 획득!` : `수령 불가 (${res.reason})`);
          }
        });
        dailySlot.replaceChildren();
        if (toastMsg) dailySlot.append(node('div', 'daily-toast', toastMsg));
        dailySlot.append(inner);
      };
      renderDaily('');
    }

    root.replaceChildren(
      header('도전 시나리오','누적 별 ' + total + '/90'),
      dailySlot,
      ...groups,
      actions(action('모드 선택', back,'challenge-back'))
    );
  }

  function challengeBrief(root, scenario, match, begin, back) {
    const { setup:s } = scenario;
    const inning = s.inning + '회' + (s.half === 'top' ? '초' : '말');
    const bases = match.state.bases.flatMap((r,i) => r ? [String(i+1)] : []);
    const situation = inning + ' ' + (s.outs ? s.outs + '사' : '무사') + ' ' +
      (bases.length === 3 ? '만루' : bases.length ? bases.join('·') + '루' : '주자 없음') + ', ' + scenario.goals[0].label;
    const side = s.half === 'top' ? 0 : 1;
    root.replaceChildren(header(scenario.title,situation),
      section(s.series || '경기 상황',
        stats([[match.teams[0].name,s.scores[0]],[match.teams[1].name,s.scores[1]],['카운트',s.balls+'B-'+s.strikes+'S']]),
        node('p','',match.teams[side].lineup[0].name + ' vs ' + match.teams[1-side].pitcher.name)),
      section('별 조건',...scenario.goals.map(({ label },i) => node('p','challenge-goal','★'.repeat(i+1) + ' · ' + label))),
      actions(action('도전 목록',back,'challenge-list'),action('도전 시작',begin,'challenge-play',true)));
  }

  function challengeResult(root, scenario, outcome, match, retry, back) {
    const rewardCards = [];
    if (window.Daily && window.GameSave) {
      const data = { ...(window.DATA || {}), challenge: window.Challenge };
      if (scenario.dailyKind === 'situation' || (scenario.variant && scenario.dailyKind !== 'magic')) {
        const res = Daily.recordSituationResult(GameSave.loadDaily(), outcome, {});
        GameSave.saveDaily(res.state);
        const msg = res.starsAwarded > 0
          ? `일일 상황극 보상 ★ +${res.starsAwarded}${res.streakBonus ? ` (+연속 보너스 ★${res.streakBonus})` : ''} · 최고 점수 ${res.bestScore.toLocaleString()}`
          : res.blocked === 'clock_rollback'
            ? '이전 날짜 감지로 중복 보상은 지급되지 않았습니다.'
            : `최고 점수 ${res.bestScore.toLocaleString()} · 누적 ★ ${res.state.stars}`;
        rewardCards.push(section('오늘의 일일 도전 보상', node('p', 'daily-toast', msg)));
      } else if (scenario.dailyKind === 'magic' && outcome.cleared) {
        let dState = GameSave.loadDaily();
        dState = Daily.recordEvent(dState, scenario.dailyMagicEvent || 'magicStrikeout', scenario.dailyMagicTarget || 3, { data }).state;
        const claimed = Daily.claimDaily(dState, 'magic', { data });
        GameSave.saveDaily(claimed.state);
        const msg = claimed.ok
          ? `오늘의 마구 완료! ★ +${claimed.starsAwarded}${claimed.streakBonus ? ` (+연속 보너스 ★${claimed.streakBonus})` : ''}`
          : `오늘의 마구 완료 (누적 ★ ${claimed.state.stars})`;
        rewardCards.push(section('오늘의 일일 도전 보상', node('p', 'daily-toast', msg)));
      } else if (!scenario.variant && outcome.cleared) {
        if (window.GameProgress && GameProgress.emit) GameProgress.emit('challengeClear', 1);
        if (window.Album) {
          const hero = Album.grantChallengeHeroCard(GameSave.loadAlbum(), scenario, {
            data: window.DATA,
            legends: GameSave.loadLegends ? GameSave.loadLegends() : []
          });
          if (hero.ok) {
            GameSave.saveAlbum(hero.state);
            const hMsg = hero.isNew
              ? `🃏 첫 클리어 영웅 카드 획득 · ${hero.card.name} (${Album.RARITY_META[hero.card.rarity]?.label || hero.card.rarity})`
              : `🃏 첫 클리어 영웅 카드 중복 → 추억 조각 +${hero.shardsGained}`;
            rewardCards.push(section('앨범 영웅 카드 보상', node('p', 'daily-toast', hMsg)));
          }
        }
      }
    }

    root.replaceChildren(header(outcome.cleared ? '도전 성공' : '도전 실패',scenario.title),
      section('★'.repeat(outcome.stars) + '☆'.repeat(3-outcome.stars),
        stats([[match.teams[0].name,match.state.scores[0]], [match.teams[1].name,match.state.scores[1]]]),
        ...scenario.goals.map(({ label },i) => node('p','challenge-goal',(outcome.checks[i] && outcome.cleared ? '충족' : '미달성') + ' · ' + label))),
      ...rewardCards,
      actions(action('도전 목록',back,'challenge-list'),action('다시 도전',retry,'challenge-retry',true)));
  }

  window.ModesUI = { node, section, action, header, actions, stats, derbyPicker, derbyRound, challengeList, challengeBrief, challengeResult, openAlbumView };
})();
