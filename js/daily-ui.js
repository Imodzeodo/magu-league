(function (root) {
  'use strict';
  const POS_KO = { P: '투수', SP: '선발', RP: '불펜', CL: '마무리', C: '포수', '1B': '1루수', '2B': '2루수', '3B': '3루수', SS: '유격수', LF: '좌익수', CF: '중견수', RF: '우익수', DH: '지명타자' };
  const HAND_KO = { R: '우', L: '좌', S: '양' };
  const posKo = pos => POS_KO[pos] || pos || '';
  const handKo = h => HAND_KO[h] || h || '';

  const STAT_LABELS = {
    contact: '컨택',
    power: '파워',
    eye: '선구안',
    speed: '주력',
    field: '수비',
    arm: '송구',
    velo: '구속',
    control: '제구',
    stuff: '구위',
    stamina: '체력'
  };

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = String(text);
    return node;
  }

  function applyTheme(container, teamId, teams) {
    if (!container) return;
    const team = teamId && Array.isArray(teams) ? teams.find(t => t.id === teamId) : null;
    if (team && Array.isArray(team.colors) && team.colors.length >= 2) {
      container.style.setProperty('--daily-accent', team.colors[1] === '#f8fafc' ? '#f0c969' : team.colors[1]);
      container.style.setProperty('--daily-accent2', team.colors[0]);
      container.dataset.clubTheme = team.id;
    } else {
      container.style.removeProperty('--daily-accent');
      container.style.removeProperty('--daily-accent2');
      delete container.dataset.clubTheme;
    }
  }

  function portraitBox(card, assetPrefix, cls) {
    const wrap = el('div', cls || 'album-portrait');
    const src = (assetPrefix || '') + (card.portrait || '');
    if (card.portrait) {
      const img = document.createElement('img');
      img.src = src;
      img.alt = card.name;
      img.loading = 'lazy';
      img.onerror = () => {
        img.remove();
        wrap.append(el('span', 'album-portrait-fallback', card.name.slice(0, 1)));
      };
      wrap.append(img);
    } else {
      wrap.append(el('span', 'album-portrait-fallback', card.name.slice(0, 1)));
    }
    return wrap;
  }

  function buildCardNode(card, ownedCount, assetPrefix, onClick) {
    const locked = !ownedCount;
    const rarity = Album.RARITY_META[card.rarity] || Album.RARITY_META.common;
    const btn = el('button', `album-card rarity-${card.rarity}${locked ? ' locked' : ''}`);
    btn.type = 'button';
    btn.dataset.cardId = card.id;

    const head = el('div', 'album-card-head');
    head.append(
      el('span', `rarity-badge ${card.rarity}`, rarity.label),
      el('span', 'album-ovr', `OVR ${Math.round(card.ovr)}`)
    );

    const pBox = portraitBox(card, assetPrefix, 'album-portrait');
    if (ownedCount > 1) {
      pBox.append(el('span', 'album-count', `×${ownedCount}`));
    } else if (locked) {
      pBox.append(el('span', 'album-count', '미보유'));
    }

    const name = el('div', 'album-card-name', card.name);
    const sub = el('div', 'album-card-sub');
    sub.append(
      el('span', '', card.pitcherRole && card.pos === 'P' ? posKo(card.pitcherRole) : posKo(card.pos) + (card.pitcherRole ? ` · ${posKo(card.pitcherRole)}` : '')),
      el('span', '', card.legend ? '레전드' : (locked ? '교환 가능' : '보유'))
    );

    btn.append(head, pBox, name, sub);
    if (onClick) btn.onclick = () => onClick(card);
    return btn;
  }

  function mountModal(backdrop, modal) {
    const existing = document.querySelector('.daily-modal-backdrop');
    if (existing) {
      if (typeof existing._closeModal === 'function') existing._closeModal();
      else existing.remove();
    }
    let closed = false;
    let downOnBackdrop = false;
    const onKeyDown = e => {
      if (!backdrop.isConnected) {
        document.removeEventListener('keydown', onKeyDown);
        return;
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        close();
        return;
      }
      // P8-01: Tab 포커스를 모달 안에 가둔다
      if (e.key === 'Tab') {
        const items = [...modal.querySelectorAll('button:not([disabled]), [href], input, select, [tabindex]:not([tabindex="-1"])')]
          .filter(item => item.offsetParent !== null && getComputedStyle(item).visibility !== 'hidden');
        if (!items.length) { e.preventDefault(); modal.focus(); return; }
        const first = items[0], last = items[items.length - 1];
        if (!modal.contains(document.activeElement)) { e.preventDefault(); first.focus(); }
        else if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    };
    const previousFocus = document.activeElement;
    const close = () => {
      if (closed) return;
      closed = true;
      document.removeEventListener('keydown', onKeyDown);
      backdrop.remove();
      if (previousFocus && previousFocus.isConnected && typeof previousFocus.focus === 'function') previousFocus.focus();
    };
    backdrop._closeModal = close;
    backdrop.addEventListener('pointerdown', e => {
      downOnBackdrop = e.target === backdrop;
    });
    backdrop.addEventListener('mousedown', e => {
      if (e.target !== backdrop) downOnBackdrop = false;
    });
    backdrop.addEventListener('click', e => {
      const shouldClose = downOnBackdrop && e.target === backdrop;
      downOnBackdrop = false;
      if (shouldClose) close();
    });
    document.addEventListener('keydown', onKeyDown);
    backdrop.append(modal);
    document.body.append(backdrop);
    if (!modal.hasAttribute('tabindex')) modal.tabIndex = -1;
    const firstButton = modal.querySelector('button:not([disabled])');
    (firstButton || modal).focus({ preventScroll: true });
    return close;
  }

  function openCardDetail(card, ctx) {
    const ownedCount = ctx.albumState.owned[card.id] || 0;
    const rarity = Album.RARITY_META[card.rarity] || Album.RARITY_META.common;
    const team = (ctx.data.teams || []).find(t => t.id === card.team);
    const skillsMap = Object.fromEntries((ctx.data.skills || []).map(s => [s.id, s]));

    const backdrop = el('div', 'daily-modal-backdrop');
    const modal = el('div', 'daily-modal');
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.setAttribute('aria-label', `${card.name} 카드 상세`);
    let closeModal = () => backdrop.remove();

    const top = el('div', 'daily-panel-head');
    const titleWrap = el('div');
    const h2 = el('h2');
    h2.append(el('span', `rarity-badge ${card.rarity}`, rarity.label), document.createTextNode(' ' + card.name));
    titleWrap.append(h2, el('p', 'daily-panel-sub',
      `${team ? team.name : (card.legend ? '레전드 기록실' : '육성 신인')} · ${card.pitcherRole && card.pos === 'P' ? posKo(card.pitcherRole) : posKo(card.pos)} · ${handKo(card.bats)}타 ${handKo(card.throws)}투 · OVR ${card.ovr.toFixed(1)}`));
    const closeBtn = el('button', 'daily-btn', '닫기');
    closeBtn.type = 'button';
    closeBtn.onclick = () => closeModal();
    top.append(titleWrap, closeBtn);

    const hero = el('div', 'detail-hero');
    hero.append(portraitBox(card, ctx.assetPrefix, 'detail-portrait'));

    const statsGrid = el('div', 'detail-stats');
    for (const [key, val] of Object.entries(card.stats || {})) {
      const row = el('div', 'detail-stat-row');
      const label = STAT_LABELS[key] || key;
      const pct = key === 'velo' ? Math.max(10, Math.min(100, ((val - 125) / 40) * 100)) : Math.max(5, Math.min(100, val));
      const headLine = el('span');
      headLine.append(el('span', '', label), el('strong', '', key === 'velo' ? `${val}km/h` : String(val)));
      const bar = el('div', 'daily-bar');
      const fill = el('div', 'daily-bar-fill');
      fill.style.width = pct + '%';
      bar.append(fill);
      row.append(headLine, bar);
      statsGrid.append(row);
    }
    hero.append(statsGrid);

    const skillBox = el('div', 'detail-skills');
    const skillIds = Array.isArray(card.skills) ? card.skills : [];
    if (skillIds.length) {
      for (const sid of skillIds) {
        const sk = skillsMap[sid];
        const isMagic = sid.startsWith('mp_') || sid.startsWith('sb_');
        skillBox.append(el('span', `detail-skill-chip${isMagic ? ' magic' : ''}`, sk ? sk.name : sid));
      }
    } else {
      skillBox.append(el('span', 'detail-skill-chip', '기본기 충실'));
    }

    const bio = el('p', 'detail-bio', card.bio || '마구 리그 공식 선수 카드');
    const note = el('p', 'detail-cosmetic-note', '※ 선수 카드는 수집·꾸미기 전용이며 경기 능력치에는 영향을 주지 않습니다.');

    const actions = el('div', 'daily-quest-foot');
    actions.append(el('span', 'daily-pill shard', ownedCount > 0 ? `보유 중 (${ownedCount}장)` : `추억 조각 보유: ${ctx.albumState.shards} / ${Album.EXCHANGE_COST}`));

    if (ownedCount === 0) {
      const exBtn = el('button', 'daily-btn primary', `추억 조각 ${Album.EXCHANGE_COST}개로 교환`);
      exBtn.type = 'button';
      exBtn.disabled = ctx.albumState.shards < Album.EXCHANGE_COST;
      exBtn.onclick = () => {
        if (ctx.onExchange) ctx.onExchange(card.id);
        closeModal();
      };
      actions.append(exBtn);
    }

    modal.append(top, hero, skillBox, bio, note, actions);
    closeModal = mountModal(backdrop, modal);
  }

  function openPackModal(result, ctx) {
    const backdrop = el('div', 'daily-modal-backdrop');
    const modal = el('div', 'daily-modal pack-modal');
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.setAttribute('aria-label', '선수 카드 팩 개봉 결과');
    let closeModal = () => backdrop.remove();

    const title = el('h2', '', result.pityTriggered ? '✨ 10팩 스타 이상 확정! 팩 개봉' : '🃏 선수 카드 팩 개봉 (3장)');
    title.style.margin = '0';
    title.style.color = '#ffe49b';

    const sub = el('p', 'daily-panel-sub',
      result.totalShardsGained > 0
        ? `중복 카드는 추억 조각 +${result.totalShardsGained}개로 자동 변환되었습니다.`
        : '새로운 선수 카드를 앨범에 등록했습니다!');

    const grid = el('div', 'pack-reveal-grid');
    const reduced = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    const flipTimers = [];
    const flip = wrap => {
      if (wrap.classList.contains('flipped')) return;
      wrap.classList.add('flipped');
      const rarity = wrap.dataset.rarity;
      const audio = root.GameAudio;
      if (audio && typeof audio.play === 'function') {
        try { audio.play(rarity === 'legend' ? 'fireworks' : rarity === 'star' ? 'skill' : 'meter'); } catch (e) { /* 소리 없음 */ }
      }
    };
    result.pulls.forEach((pull, index) => {
      const wrap = el('div', `pack-pull-wrap pack-flip rarity-${pull.card.rarity}`);
      wrap.dataset.rarity = pull.card.rarity;
      const inner = el('div', 'pack-flip-inner');
      const back = el('button', 'pack-card-back');
      back.type = 'button';
      back.setAttribute('aria-label', `${index + 1}번째 카드 뒤집기`);
      back.append(el('span', 'pack-card-back-mark', '마구'), el('span', 'pack-card-back-sub', 'MAGU LEAGUE'));
      back.onclick = () => flip(wrap);
      const cardNode = buildCardNode(pull.card, ctx.albumState.owned[pull.card.id] || 1, ctx.assetPrefix, c => {
        closeModal();
        openCardDetail(c, ctx);
      });
      cardNode.classList.add('pack-card-front');
      inner.append(back, cardNode);
      const flag = el('div', `pack-pull-flag ${pull.isNew ? 'is-new' : 'is-dup'}`,
        pull.isNew ? 'NEW! 신규 획득' : `중복 → 추억 조각 +${pull.shardsGained}`);
      wrap.append(inner, flag);
      grid.append(wrap);
      if (reduced) wrap.classList.add('flipped');
      else flipTimers.push(setTimeout(() => flip(wrap), 450 + index * 520));
    });

    const extras = [];
    if (result.unlockedThemes && result.unlockedThemes.length) {
      const names = result.unlockedThemes.map(tid => (ctx.data.teams || []).find(t => t.id === tid)?.name || tid);
      extras.push(el('div', 'daily-toast', `🎨 구단 앨범 완성! 유니폼 색 테마 해금: ${names.join(', ')}`));
    }

    const foot = el('div', 'daily-quest-foot');
    foot.style.justifyContent = 'center';
    const okBtn = el('button', 'daily-btn primary', '앨범에 담기');
    okBtn.type = 'button';
    okBtn.onclick = () => {
      const pending = [...grid.querySelectorAll('.pack-flip:not(.flipped)')];
      if (pending.length) { pending.forEach(flip); return; }
      closeModal();
    };
    foot.append(okBtn);

    modal.append(title, sub, grid, ...extras, foot);
    const unmount = mountModal(backdrop, modal);
    closeModal = () => { flipTimers.forEach(clearTimeout); unmount(); };
  }

  // Render the Challenge-tab Top Card (3 Daily Challenges + 7-Day Calendar + 5 Weekly Goals)
  function collectionGoal(teams, cards, album) {
    return teams.map(team => {
      const page = cards.filter(card => card.team === team.id);
      return { team, total: page.length, missing: page.filter(card => !album.owned[card.id]).length };
    }).filter(page => page.missing > 0).sort((a, b) => a.missing - b.missing)[0];
  }

  function renderTopCard(root, opts) {
    const o = opts || {};
    const snap = Daily.snapshot(o.dailyState || Daily.createEmptyState(), o.date, o.data);
    const wrap = el('div', 'daily-root');
    if (o.albumState && o.data && o.data.teams) {
      applyTheme(wrap, o.albumState.activeTheme, o.data.teams);
    }

    // 1. Today's 3 Daily Challenges Panel
    const dayPanel = el('section', 'daily-panel');
    const head = el('div', 'daily-panel-head');
    const left = el('div');
    left.append(
      el('h2', '', `오늘의 일일 도전 · ${snap.dateKey}`),
      el('p', 'daily-panel-sub', '매일 3가지 도전 완료 → ★ 모아 선수 카드 팩 열기 (연속 3·7일 +★1, 놓쳐도 벌칙 없음)')
    );
    const headRight = el('div', 'daily-wallet');
    headRight.append(
      el('span', 'daily-pill star', `★ ${snap.stars}`),
      el('span', 'daily-pill streak', `🔥 ${snap.streak.count}일 연속`)
    );
    if (snap.titles.length) {
      headRight.append(el('span', 'daily-pill title', `🏆 ${snap.titles[0]}`));
    }
    if (o.onOpenAlbum) {
      const albBtn = el('button', 'daily-btn accent', '카드 앨범 →');
      albBtn.type = 'button';
      albBtn.id = 'daily-open-album';
      albBtn.onclick = o.onOpenAlbum;
      headRight.append(albBtn);
    }
    head.append(left, headRight);
    dayPanel.append(head);
    const progress = el('div', 'daily-collection-goal');
    const needed = Math.max(0, Album.PACK_COST - snap.stars);
    progress.append(el('strong', '', needed ? `다음 팩까지 ★${needed}` : '선수 카드 팩 개봉 가능'));
    const teams = o.data?.teams || [];
    if (o.albumState && teams.length) {
      const goal = collectionGoal(teams, o.catalog || Album.catalog(o.data), o.albumState);
      progress.append(el('span', '', goal
        ? `가장 가까운 구단 완성 · ${goal.team.name} ${goal.total - goal.missing}/${goal.total}`
        : '모든 구단 페이지 완성'));
    }
    dayPanel.append(progress);

    if (snap.clockRollback) {
      dayPanel.append(el('div', 'daily-toast', '⏱ 이전 날짜가 감지되었습니다. 중복 보상 방지를 위해 해당 날짜 보상은 지급되지 않습니다.'));
    }

    const qGrid = el('div', 'daily-grid');
    for (const ch of snap.challenges) {
      const card = el('article', `daily-quest kind-${ch.kind}${ch.completed ? ' is-done' : ''}`);
      card.dataset.dailyId = ch.id;

      const top = el('div', 'daily-quest-top');
      const tagLabel = ch.kind === 'situation' ? '① 상황극 변형' : ch.kind === 'magic' ? '② 마구 3이닝' : '③ 전 모드 미션';
      const starText = ch.kind === 'situation'
        ? (ch.earnedStars ? '★'.repeat(ch.earnedStars) + '☆'.repeat(3 - ch.earnedStars) : '★ 1~3')
        : `★ +${ch.rewardStars}`;
      top.append(el('span', 'daily-tag', tagLabel), el('span', 'daily-reward', starText));

      const title = el('h3', '', `${ch.title} · ${ch.subtitle}`);
      const desc = el('p', '', ch.desc);

      const progWrap = el('div');
      const meta = el('div', 'daily-meta-row');
      if (ch.kind === 'situation') {
        meta.append(
          el('span', '', ch.bestScore ? `최고 점수 ${ch.bestScore.toLocaleString()}` : '재시도 무제한'),
          el('span', '', ch.completed ? '클리어' : '미달성')
        );
      } else {
        meta.append(
          el('span', '', '진행도'),
          el('span', '', `${ch.progress} / ${ch.target}`)
        );
      }
      const bar = el('div', 'daily-bar');
      const fill = el('div', 'daily-bar-fill');
      fill.style.width = `${Math.round((ch.progress / Math.max(1, ch.target)) * 100)}%`;
      bar.append(fill);
      progWrap.append(meta, bar);

      const foot = el('div', 'daily-quest-foot');
      let btn;
      if (ch.completed && !ch.claimed && ch.kind !== 'situation') {
        btn = el('button', 'daily-btn claim', `★${ch.rewardStars} 수령`);
        btn.onclick = () => o.onClaimDaily && o.onClaimDaily(ch.id);
      } else if (ch.claimed && ch.kind !== 'situation') {
        btn = el('button', 'daily-btn claimed', '보상 수령 완료');
        btn.disabled = true;
      } else {
        btn = el('button', `daily-btn ${ch.kind === 'situation' ? 'primary' : ''}`,
          ch.kind === 'situation' ? (ch.completed ? '기록 경신 재도전' : '상황극 시작') :
          ch.kind === 'magic' ? '마구 대결 시작' : '플레이로 달성');
        btn.onclick = () => o.onStartChallenge && o.onStartChallenge(ch);
      }
      btn.type = 'button';
      btn.id = 'daily-btn-' + ch.id;
      foot.append(btn);

      card.append(top, title, desc, progWrap, foot);
      qGrid.append(card);
    }
    dayPanel.append(qGrid);

    // 7-Day Calendar Strip
    const calWrap = el('div', 'daily-cal-wrap');
    const calTitle = el('div', 'daily-cal-title');
    const completedDays = snap.calendar.filter(d => d.any).length;
    calTitle.append(
      el('span', '', '지난 7일 도전 기록'),
      el('span', '', `${completedDays}/7일 참여`)
    );
    const calGrid = el('div', 'daily-cal-grid');
    for (const d of snap.calendar) {
      const cell = el('div', `daily-cal-day${d.isToday ? ' is-today' : ''}${d.full ? ' is-full' : ''}`);
      cell.title = `${d.dateKey} (${d.completedCount}/3 완료)`;
      cell.append(
        el('span', 'daily-cal-wd', d.isToday ? '오늘' : d.weekday),
        el('span', 'daily-cal-num', `${d.month}/${d.day}`)
      );
      const pips = el('div', 'daily-cal-pips');
      for (let i = 0; i < 3; i++) {
        pips.append(el('span', `daily-cal-pip${i < d.completedCount ? ' on' : ''}`));
      }
      cell.append(pips);
      calGrid.append(cell);
    }
    calWrap.append(calTitle, calGrid);
    dayPanel.append(calWrap);
    wrap.append(dayPanel);

    // 2. Weekly Goals (5) Panel
    const wkPanel = el('section', 'daily-panel');
    const wkHead = el('div', 'daily-panel-head');
    const wkLeft = el('div');
    const wkDoneCount = snap.weekly.goals.filter(g => g.done).length;
    wkLeft.append(
      el('h2', '', `주간 목표 · ${snap.weekly.weekKey} (${wkDoneCount}/5)`),
      el('p', 'daily-panel-sub', '매주 월요일 초기화 · 5개 모두 달성 시 「주간 MVP」 칭호 + ★5 보상')
    );
    wkHead.append(wkLeft);
    wkPanel.append(wkHead);

    const wkList = el('div', 'weekly-list');
    for (const g of snap.weekly.goals) {
      const item = el('div', `weekly-item${g.done ? ' done' : ''}`);
      item.append(
        el('div', 'weekly-item-label', g.label),
        el('div', 'weekly-item-num', g.done ? `완료 (${g.target}/${g.target})` : `${g.progress} / ${g.target}`)
      );
      const bar = el('div', 'daily-bar');
      const fill = el('div', 'daily-bar-fill');
      fill.style.width = `${Math.round((g.progress / Math.max(1, g.target)) * 100)}%`;
      bar.append(fill);
      item.append(bar);
      wkList.append(item);
    }
    wkPanel.append(wkList);

    const wkBanner = el('div', 'weekly-banner');
    wkBanner.append(el('span', '', `🏆 전체 달성 보상: 「${snap.weekly.title}」 칭호 + ★${snap.weekly.rewardStars}`));
    const wkBtn = el('button', `daily-btn ${snap.weekly.claimed ? 'claimed' : (snap.weekly.allDone ? 'claim' : '')}`,
      snap.weekly.claimed ? '이번 주 보상 수령 완료' : (snap.weekly.allDone ? '주간 MVP 보상 받기 (+★5)' : `남은 목표 ${5 - wkDoneCount}개`));
    wkBtn.type = 'button';
    wkBtn.id = 'daily-claim-weekly';
    wkBtn.disabled = snap.weekly.claimed || !snap.weekly.allDone;
    wkBtn.onclick = () => o.onClaimWeekly && o.onClaimWeekly();
    wkBanner.append(wkBtn);
    wkPanel.append(wkBanner);

    wrap.append(wkPanel);

    if (root) root.replaceChildren(wrap);
    return wrap;
  }

  // Render the Player Card Album Screen
  function renderAlbum(root, opts) {
    const o = opts || {};
    const data = o.data || (root && window.DATA) || { teams: [], players: [], skills: [] };
    const cards = o.catalog || Album.catalog(data, o.legends || []);
    const albumState = o.albumState || Album.createEmptyState();
    const dailyState = o.dailyState || Daily.createEmptyState();
    const sum = Album.summary(albumState, cards);
    const activePage = o.activeClub || (data.teams && data.teams[0] ? data.teams[0].id : 'rookie');

    const wrap = el('div', 'daily-root');
    applyTheme(wrap, albumState.activeTheme, data.teams || []);

    const panel = el('section', 'daily-panel');

    // Header + Collection summary
    const head = el('div', 'daily-panel-head');
    const left = el('div');
    left.append(
      el('h2', '', `선수 카드 앨범 · ${sum.owned} / ${sum.total} (${sum.percent}%)`),
      el('p', 'daily-panel-sub', '구단 페이지를 완성하면 해당 구단 유니폼 색 테마가 해금됩니다 · 능력치 영향 없음')
    );
    const wallet = el('div', 'daily-wallet');
    wallet.append(
      el('span', 'daily-pill star', `★ ${dailyState.stars}`),
      el('span', 'daily-pill shard', `✨ 추억 조각 ${sum.shards}`)
    );
    head.append(left, wallet);
    panel.append(head);
    const example = data.teams?.find(team => team.id === activePage) || data.teams?.[0];
    if (example) {
      const preview = el('details', 'album-theme-preview');
      preview.open = !window.GameSave?.loadAlbumPreviewSeen();
      if (preview.open) window.GameSave?.saveAlbumPreviewSeen();
      const swatch = el('div', 'album-theme-swatch');
      swatch.setAttribute('aria-hidden', 'true');
      swatch.style.setProperty('--theme-primary', example.colors[0]);
      swatch.style.setProperty('--theme-secondary', example.colors[1]);
      swatch.append(el('span', ''), el('i'));
      const content = el('div', 'album-theme-example');
      content.append(swatch, el('p', '', `${example.name} 테마 예시 · 유니폼 색이 타이틀과 메뉴 강조색에 적용됩니다.`));
      preview.append(el('summary', '', '구단 페이지 완성 → 유니폼 색 테마'), content);
      panel.append(preview);
    }

    // Pack Opening Banner + Transparent Drop Rates
    const packBar = el('div', 'album-pack-bar');
    const pInfo = el('div', 'album-pack-info');
    pInfo.append(el('h3', '', `선수 카드 팩 (3장 · ★${Album.PACK_COST})`));
    const rates = el('div', 'album-rates');
    for (const [k, prob] of Object.entries(Album.PACK_RATES)) {
      const m = Album.RARITY_META[k];
      const item = el('span', 'rate-dot');
      const dot = el('i');
      dot.style.background = m.color;
      item.append(dot, document.createTextNode(`${m.label} ${(prob * 100).toFixed(prob * 100 % 1 === 0 ? 0 : 1)}%`));
      rates.append(item);
    }
    pInfo.append(rates, el('div', 'album-pity',
      `10팩마다 스타 이상 1장 확정 보장 (남은 팩: ${sum.packsUntilPity}회) · 중복 카드 → 추억 조각 변환 (${Album.EXCHANGE_COST}개로 교환)`));

    const openBtn = el('button', 'daily-btn primary', `팩 열기 (★${Album.PACK_COST})`);
    openBtn.type = 'button';
    openBtn.id = 'album-open-pack';
    openBtn.disabled = dailyState.stars < Album.PACK_COST;
    openBtn.onclick = () => o.onOpenPack && o.onOpenPack();
    packBar.append(pInfo, openBtn);
    panel.append(packBar);

    // Club Page Tabs (10 clubs + 신인/레전드)
    const tabBar = el('div', 'album-club-tabs');
    tabBar.setAttribute('role', 'tablist');
    const clubPages = (data.teams || []).map(t => ({
      id: t.id,
      label: t.name || t.short,
      fullName: t.name,
      colors: t.colors
    }));
    clubPages.push({ id: 'special', label: '신인·레전드', fullName: '육성 신인 & 레전드 기록실', colors: ['#c084fc', '#fbbf24'] });

    for (const page of clubPages) {
      const pageCards = page.id === 'special'
        ? cards.filter(c => c.team === 'rookie' || c.team === 'legend')
        : cards.filter(c => c.team === page.id);
      const ownedInPage = pageCards.filter(c => (albumState.owned[c.id] || 0) > 0).length;
      const done = pageCards.length > 0 && ownedInPage === pageCards.length;

      const btn = el('button', 'album-club-btn');
      btn.type = 'button';
      btn.setAttribute('role', 'tab');
      btn.setAttribute('aria-selected', String(page.id === activePage));
      btn.style.setProperty('--club-a', page.colors[0]);
      const sw = el('span', 'club-swatch');
      sw.style.background = page.colors[0];
      btn.append(sw, document.createTextNode(`${page.label} ${ownedInPage}/${pageCards.length}${done ? ' ★' : ''}`));
      btn.onclick = () => o.onSelectClub && o.onSelectClub(page.id);
      tabBar.append(btn);
    }
    panel.append(tabBar);

    // Active Club Page Status & Theme Switcher
    const currentPage = clubPages.find(p => p.id === activePage) || clubPages[0];
    const pageCards = currentPage.id === 'special'
      ? cards.filter(c => c.team === 'rookie' || c.team === 'legend')
      : cards.filter(c => c.team === currentPage.id);
    const ownedCount = pageCards.filter(c => (albumState.owned[c.id] || 0) > 0).length;
    const pct = pageCards.length ? Math.round((ownedCount / pageCards.length) * 100) : 0;

    const status = el('div', 'album-club-status');
    status.style.setProperty('--club-a', currentPage.colors[0]);
    const stLeft = el('div');
    stLeft.append(
      el('strong', '', `${currentPage.fullName} (${ownedCount}/${pageCards.length} · ${pct}%)`),
      el('div', 'daily-panel-sub', currentPage.id === 'special'
        ? '육성 시작 캐릭터 6명과 레전드 기록실 헌액 선수'
        : (pct === 100 ? '🎉 구단 완성! 유니폼 색 테마를 적용할 수 있습니다.' : '구단 카드 100% 수집 시 타이틀 강조색 테마 해금'))
    );
    status.append(stLeft);

    if (currentPage.id !== 'special') {
      const unlocked = albumState.unlockedThemes.includes(currentPage.id) || pct === 100;
      const isApplied = albumState.activeTheme === currentPage.id;
      const themeBtn = el('button', `daily-btn ${isApplied ? 'claim' : (unlocked ? 'primary' : '')}`,
        isApplied ? '테마 적용 중 (해제)' : (unlocked ? '🎨 구단 테마 적용' : '🔒 완성 시 테마 해금'));
      themeBtn.type = 'button';
      themeBtn.disabled = !unlocked;
      themeBtn.onclick = () => o.onSelectTheme && o.onSelectTheme(isApplied ? null : currentPage.id);
      status.append(themeBtn);
    }
    panel.append(status);

    // Card Grid (sorted legend -> star -> rare -> common, then OVR desc)
    const sorted = pageCards.slice().sort((a, b) =>
      (Album.RARITY_META[b.rarity].order - Album.RARITY_META[a.rarity].order) || (b.ovr - a.ovr)
    );
    const grid = el('div', 'album-grid');
    const detailCtx = {
      albumState,
      data,
      assetPrefix: o.assetPrefix || '',
      onExchange: o.onExchange
    };
    for (const card of sorted) {
      grid.append(buildCardNode(card, albumState.owned[card.id] || 0, o.assetPrefix || '', c => openCardDetail(c, detailCtx)));
    }
    panel.append(grid);

    wrap.append(panel);
    if (root) root.replaceChildren(wrap);
    return wrap;
  }

  // Combined Interactive Hub (Daily + Weekly + Album tabs)
  function renderHub(root, opts) {
    const o = opts || {};
    const state = {
      tab: o.initialTab || 'daily',
      club: o.initialClub || (o.data?.teams?.[0]?.id || 'star'),
      daily: o.dailyState || Daily.load(o.dailyStorage),
      album: o.albumState || Album.load(o.albumStorage),
      toast: ''
    };
    const data = o.data || (typeof window !== 'undefined' && window.DATA) || { teams: [], players: [], skills: [] };
    const catalog = Album.catalog(data, o.legends || []);

    function rerender() {
      const shell = el('div', 'daily-root');
      applyTheme(shell, state.album.activeTheme, data.teams || []);

      const nav = el('nav', 'daily-nav');
      const tabs = el('div', 'daily-nav-tabs');
      for (const [id, label] of [['daily', '일일 · 주간 도전'], ['album', '선수 카드 앨범']]) {
        const btn = el('button', 'daily-tab-btn', label);
        btn.type = 'button';
        btn.setAttribute('aria-selected', String(state.tab === id));
        btn.onclick = () => { state.tab = id; state.toast = ''; rerender(); };
        tabs.append(btn);
      }
      const wallet = el('div', 'daily-wallet');
      wallet.append(
        el('span', 'daily-pill star', `★ ${state.daily.stars}`),
        el('span', 'daily-pill shard', `✨ 조각 ${state.album.shards}`)
      );
      if (o.onBack) {
        const back = el('button', 'daily-btn', '모드 선택');
        back.type = 'button';
        back.onclick = o.onBack;
        wallet.append(back);
      }
      nav.append(tabs, wallet);
      shell.append(nav);

      if (state.toast) {
        shell.append(el('div', 'daily-toast', state.toast));
      }

      const body = el('div');
      if (state.tab === 'daily') {
        renderTopCard(body, {
          dailyState: state.daily,
          albumState: state.album,
          date: o.date,
          data,
          catalog,
          onOpenAlbum: () => { state.tab = 'album'; state.toast = ''; rerender(); },
          onStartChallenge: ch => {
            if (o.onStartChallenge) {
              o.onStartChallenge(ch, api);
            } else {
              state.toast = `▶ 「${ch.title}: ${ch.subtitle}」 실행 훅 준비됨 (연결 시 경기 화면으로 이동)`;
              rerender();
            }
          },
          onClaimDaily: id => {
            const res = Daily.claimDaily(state.daily, id, { date: o.date, data, storage: o.dailyStorage });
            state.daily = res.state;
            state.toast = res.ok
              ? `★ +${res.starsAwarded}${res.streakBonus ? ` (+연속 보너스 ★${res.streakBonus})` : ''} 수령 완료!`
              : `수령 불가 (${res.reason})`;
            rerender();
          },
          onClaimWeekly: () => {
            const res = Daily.claimWeekly(state.daily, { date: o.date, storage: o.dailyStorage });
            state.daily = res.state;
            state.toast = res.ok ? `🏆 「${res.title}」 칭호 + ★${res.starsAwarded} 획득!` : `수령 불가 (${res.reason})`;
            rerender();
          }
        });
      } else {
        renderAlbum(body, {
          dailyState: state.daily,
          albumState: state.album,
          data,
          catalog,
          legends: o.legends,
          activeClub: state.club,
          assetPrefix: o.assetPrefix || '',
          onSelectClub: cid => { state.club = cid; state.toast = ''; rerender(); },
          onOpenPack: () => {
            const prevAlbum = state.album;
            const prevDaily = state.daily;
            const res = Album.openPack(state.album, {
              catalog,
              dailyState: state.daily,
              rng: o.rng
            });
            if (!res.ok) {
              state.toast = res.reason === 'not_enough_stars' ? '별(★)이 부족합니다. 일일 도전으로 별을 모아보세요!' : res.reason;
              rerender();
              return;
            }
            try {
              if (res.dailyState && o.dailyStorage) {
                if (!Daily.save(res.dailyState, o.dailyStorage)) throw new Error('daily_save_failed');
              }
              if (o.albumStorage) {
                if (!Album.save(res.state, o.albumStorage)) throw new Error('album_save_failed');
              }
            } catch (_) {
              try { if (o.dailyStorage) Daily.save(prevDaily, o.dailyStorage); } catch (__) { /* ignore */ }
              try { if (o.albumStorage) Album.save(prevAlbum, o.albumStorage); } catch (__) { /* ignore */ }
              state.toast = '저장 공간이 부족해 팩 개봉을 저장하지 못했습니다.';
              rerender();
              return;
            }
            state.album = res.state;
            if (res.dailyState) state.daily = res.dailyState;
            state.toast = '';
            rerender();
            openPackModal(res, {
              albumState: state.album,
              data,
              assetPrefix: o.assetPrefix || '',
              onExchange: handleExchange
            });
          },
          onExchange: handleExchange,
          onSelectTheme: tid => {
            const res = Album.setActiveTheme(state.album, tid, { storage: o.albumStorage });
            state.album = res.state;
            state.toast = tid ? '🎨 구단 유니폼 색 테마가 적용되었습니다!' : '기본 테마로 복원했습니다.';
            rerender();
          }
        });
      }

      shell.append(body);
      root.replaceChildren(shell);
    }

    function handleExchange(cardId) {
      const res = Album.exchangeCard(state.album, cardId, { catalog, storage: o.albumStorage });
      state.album = res.state;
      state.toast = res.ok
        ? `✨ ${res.card.name} 카드를 추억 조각 ${Album.EXCHANGE_COST}개로 교환했습니다!`
        : `교환 실패 (${res.reason})`;
      rerender();
    }

    const api = {
      rerender,
      getState: () => ({ daily: state.daily, album: state.album }),
      setStates: (nextDaily, nextAlbum, toast) => {
        if (nextDaily) state.daily = nextDaily;
        if (nextAlbum) state.album = nextAlbum;
        if (toast !== undefined) state.toast = toast;
        rerender();
      },
      openCard: cardId => {
        const card = catalog.find(c => c.id === cardId);
        if (card) openCardDetail(card, { albumState: state.album, data, assetPrefix: o.assetPrefix || '', onExchange: handleExchange });
      },
      openPackNow: () => {
        const res = Album.openPack(state.album, { catalog, dailyState: state.daily, storage: o.albumStorage, rng: o.rng });
        if (res.ok) {
          state.album = res.state;
          if (res.dailyState) state.daily = res.dailyState;
          rerender();
          openPackModal(res, { albumState: state.album, data, assetPrefix: o.assetPrefix || '', onExchange: handleExchange });
        }
        return res;
      }
    };

    rerender();
    return api;
  }

  root.DailyUI = {
    renderTopCard,
    renderAlbum,
    renderHub,
    openCardDetail,
    openPackModal
  };
})(typeof window !== 'undefined' ? window : globalThis);
