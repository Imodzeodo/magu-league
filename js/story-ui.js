(function () {
  'use strict';
  function node(tag, cls = '', text = '') {
    const item = document.createElement(tag);
    if (cls) item.className = cls;
    if (text) item.textContent = text;
    return item;
  }
  function add(element, ...children) {
    element.append(...children.filter(Boolean));
    return element;
  }
  function button(label, fn, id, primary = false) {
    const item = node('button', 'button ' + (primary ? 'primary' : 'subtle'), label);
    item.type = 'button';
    if (id) item.id = id;
    item.onclick = fn;
    return item;
  }
  const article = (title, ...items) => add(node('section', 'story-panel'), node('h2', '', title), ...items);
  const miniNames = { mg_batting_cage:'배팅 케이지 타이밍', mg_pitch_target:'9분할 과녁 빙고', mg_base_dash:'주루 반응 대시' };
  const flagLabels = {
    all_in_pro:'프로 도전 전념', captain_heir:'주장 완장 계승', captain_style:'주장으로서의 태도',
    draft_done:'드래프트 준비 완료', draft_radar:'스카우트의 관심', family_bond:'가족과의 유대',
    family_promise:'가족과의 약속', final_showdown:'마지막 승부', final_summer:'고교 마지막 여름',
    finale_catcher:'재민과의 고별', finale_family:'가족과의 고별', finale_pcoach:'투수 코치와의 고별',
    finale_scout:'스카우트와의 고별', finale_senior:'선배와의 고별', finale_trainer:'트레이너와의 고별',
    first_pro_ball:'프로 첫 공', goal_champ:'전국대회 우승 목표', goal_pro:'프로 진출 목표',
    graduated:'청운고 졸업', injury_overcome:'부상 극복', intrasquad_bold:'청백전 과감한 승부',
    iron_rookie:'신인 체력 단련', kind_mentor:'후배 돌보기', legacy_captain:'선배의 주장 정신',
    legacy_mastered:'선배의 기술 연마', legacy_oath:'선배의 노트 서약', legacy_passed:'선배의 기억 계승',
    legacy_trial:'합숙 야간 특훈 돌파', local_rolemodel:'지역 선수의 본보기', manager_bond:'최서연과의 유대',
    met_rival:'류건우와의 만남', national_champ:'전국대회 우승', pref_team:'희망 구단 결정',
    pro_analytics:'프로 전력 분석', pro_asked_manager:'최서연에게 조언 요청', pro_callup:'프로 콜업',
    pro_camp:'프로 캠프', pro_home_game:'프로 홈 경기', pro_in_plan:'프로 구단 전력 구상',
    pro_manager_data:'최서연의 분석 자료', pro_manager_visit:'최서연의 방문', pro_midseason:'프로 시즌 중반',
    pro_my_baseball:'나의 야구', pro_overwork:'프로 시즌 과훈련', pro_ps_oath:'가을야구 결의',
    pro_recovery:'프로 재활', pro_rival_duel:'프로 라이벌 승부', pro_rival_meet:'프로에서 라이벌과 재회',
    pro_senior_meet:'프로에서 선배와 재회', pro_veteran_note:'베테랑의 조언', rival_care:'라이벌 격려',
    rival_promise:'류건우와의 약속', rival_same_team:'류건우와 같은 팀', scout_s:'스카우트 S 평가',
    senior_pro:'선배의 프로 진출', showcase_mvp:'평가전 MVP', signature_awake:'비전 기술 각성',
    slump_break:'슬럼프 극복', spring_debut:'봄 대회 데뷔', story_complete:'이야기 완주',
    trainer_bond:'트레이너와의 유대', y1_autumn_play:'1학년 가을 경기', y1_exam_pass:'1학년 시험 통과',
    y1_humble:'겸손한 태도', y1_observer:'관찰하며 배우기', y1_roster:'1학년 엔트리 등록',
    y1_summer_play:'1학년 여름 경기', y1_vs_taesan:'태산고와의 경기', y1_winter_focus:'겨울 집중 훈련',
    y2_autumn_star:'2학년 가을 활약', y2_camp_done:'2학년 합숙 완료', y2_festival:'2학년 축제',
    y2_mentor:'2학년 후배 지도', y2_rooftop_vow:'옥상에서 한 다짐', y2_study_lead:'후배 시험 지도',
    y2_summer_oath:'2학년 여름의 다짐', y3_body_reset:'몸 상태 회복', y3_final_camp:'마지막 합숙',
    y3_media_calm:'차분한 인터뷰', y3_media_fire:'자신감 있는 인터뷰', y3_semifinal_rally:'준결승 팀 격려'
  };
  const flagValues = { same:'같은 팀', versus:'상대 팀', care:'배려', compete:'경쟁', dialogue:'대화',
    inherit:'계승', study:'연구', surpass:'뛰어넘기', brave:'과감함', craft:'기술', team:'팀워크',
    family:'가족', rival:'라이벌', show:'무대' };

  function artwork(data, key) {
    const filename = key + '.png';
    return data.storyArtwork?.[key] || (data.storyArtworkFiles?.includes(filename) ? 'img/story/' + filename : null);
  }

  function portrait(char, data, expression) {
    const host = node('div', 'story-portrait');
    if (!char) return host;
    host.style.setProperty('--ink-char', char.color);
    const svgNS = 'http://www.w3.org/2000/svg';
    const variant = ['coach','pcoach','rival','catcher','senior','manager','trainer','scout','family'].indexOf(char.id.slice(4));
    const svg = document.createElementNS(svgNS, 'svg');
    svg.setAttribute('viewBox', '0 0 160 195');
    svg.setAttribute('aria-hidden', 'true');
    const shape = (d, fill, stroke = 'none') => {
      const path = document.createElementNS(svgNS, 'path');
      path.setAttribute('d', d); path.setAttribute('fill', fill); path.setAttribute('stroke', stroke);
      path.setAttribute('stroke-width', '2'); svg.append(path);
    };
    const hair = ['#33434d','#292c3d','#262c42','#644337','#302537','#36283e','#9a5844','#4f3b3a','#96948d'][variant];
    if (variant === 5 || variant === 6) shape('M37 102Q23 20 76 21Q135 16 123 126L139 173H25Z',hair);
    shape('M9 195Q14 149 58 139L71 132H90L105 139Q149 149 153 195Z',char.color);
    shape('M61 138L79 159L100 139L94 122H67Z','#dca887');
    shape('M44 61Q42 31 77 32Q121 34 118 68L113 108Q95 139 79 138Q59 137 46 108Z','#ebba94','#473d43');
    const styles = [
      'M42 78L37 56Q41 22 79 23Q111 23 122 48L113 76L101 55Q72 61 50 65Z',
      'M41 80L33 58L48 37L76 23L93 32L110 27L126 49L116 82L106 58L82 68L74 49L49 64Z',
      'M39 83L28 56L52 44L44 31L91 19L120 40L127 62L115 81L109 50L79 72L85 52L52 72Z',
      'M41 79Q29 58 47 43Q63 21 86 30Q112 25 123 50L115 73L99 52Q76 67 50 59Z',
      'M42 80Q28 48 52 31Q95 16 120 48L120 69L104 46L91 61L72 49L53 75Z',
      'M38 90Q22 27 76 24Q132 26 124 87L112 92L107 58Q80 68 60 48L50 91Z',
      'M39 85Q25 37 63 25Q111 17 125 57L117 76L104 58L73 49L55 73Z',
      'M40 76L38 52Q55 22 86 27L121 42L123 67L107 54L52 58Z',
      'M40 74L42 48Q61 23 84 29Q112 28 118 57L117 75L107 56Q80 45 52 68Z'
    ];
    shape(styles[variant],hair);
    shape('M57 88h10m25 0h10M69 112q10 7 22 0','none','#573d42');
    if ([1,5,7].includes(variant)) shape('M49 78h26v16H49Zm38 0h25v16H87ZM75 83h12',variant === 7 ? '#28283a' : 'none','#2c354c');
    host.append(svg);
    const path = (expression && artwork(data, char.id + '_' + expression)) || artwork(data, char.id) ||
      (data.storyPortraits?.includes(char.id) && char.portrait);
    if (path) {
      const show = image => host.replaceChildren(image.cloneNode());
      GameFX.asset(path, show);
    }
    return host;
  }

  function create(data, actions) {
    let sceneKey = '', cursor = 0, fast = false, seenAutoFast = false, shown = false, voiced = -1;
    let activeFrame = null, activeProgress = null;
    const art = new Map(data.storyChars.map(char => [char.id, char]));
    const character = id => art.get(id);
    const displayName = id => character(id)?.name || (id === 'announcer' ? '아나운서' : '내레이션');
    const allStoryEvents = () => [...(data.storyEvents || []), ...(data.storyLegacyEvents || [])];
    const loadMemoir = () => (typeof window !== 'undefined' && window.GameSave?.loadStoryMemoir)
      ? window.GameSave.loadStoryMemoir() : { events: {}, chains: {}, endings: [] };
    const recordMemoir = patch => (typeof window !== 'undefined' && window.GameSave?.recordStoryMemoir)
      ? window.GameSave.recordStoryMemoir(patch) : loadMemoir();

    if (typeof window !== 'undefined') {
      window.addEventListener('keydown', event => {
        if (!['Space', 'Enter'].includes(event.code)) return;
        if (!activeFrame || !activeFrame.isConnected || activeFrame.hidden || !activeProgress) return;
        if (document.querySelector('dialog[open]')) return;
        const target = event.target;
        if (target?.closest?.('input, select, textarea, summary, details')) return;
        if (target?.tagName === 'BUTTON' && target.id !== 'story-next') return;
        const box = activeFrame.querySelector('.story-dialogue');
        if (!box || box.hidden) return;
        event.preventDefault();
        activeProgress();
      });
    }
    const skillName = id => data.skills.find(skill => skill.id === id)?.name || id;
    const translate = (state, text) => {
      const info = state.story.legacyInfo;
      const senior = info?.name || state.story.legacy || '';
      const base = String(text || '');
      const withSenior = senior ? base.replaceAll('{선배}', senior) : base.replaceAll('{선배} 선배', '전설의 선배').replaceAll('{선배}', '전설의 선배');
      return withSenior
        .replaceAll('{이름}', state.player.name)
        .replaceAll('{포지션}', League.positionName(state.player.pos))
        .replaceAll('{선배칭호}', info?.endingTitle || '청운고의 전설')
        .replaceAll('{선배스킬}', info?.signatureSkill ? skillName(info.signatureSkill) : '비전 기술');
    };
    const meter = (value, max, label) => {
      const item = document.createElement('progress');
      item.max = max;
      item.value = value;
      item.setAttribute('aria-label', label);
      return item;
    };
    const signed = value => (value > 0 ? '+' : '') + value;
    const statLabel = key => Career.STATS[key] || key;
    const effectTags = (state, reward) => {
      const tags = Object.entries(reward.xp || {}).filter(([key, value]) => value && Object.hasOwn(state.player.stats,key))
        .map(([key,value]) => statLabel(key) + ' XP ' + signed(value));
      if (reward.allXp) tags.push('전체 XP ' + signed(reward.allXp));
      if (reward.mainXp) tags.push(statLabel(state.player.role === 'pitcher' ? 'control' : 'contact') + ' XP ' + signed(reward.mainXp));
      for (const [id,value] of Object.entries(reward.bonds || {})) tags.push(displayName(id) + ' 친밀도 ' + signed(value));
      if (reward.allBonds) tags.push('전체 친밀도 ' + signed(reward.allBonds));
      if (reward.fatigue) tags.push('피로 ' + signed(reward.fatigue));
      if (reward.mood) tags.push('기분 ' + signed(reward.mood));
      if (reward.skill) tags.push('습득 ' + [].concat(reward.skill).map(skillName).join(', '));
      if (reward.legacySkill && state.story.legacyInfo?.signatureSkill) tags.push('전수 습득 ' + skillName(state.story.legacyInfo.signatureSkill));
      if (reward.skillHint) tags.push('힌트 ' + reward.skillHint.map(skillName).join(', '));
      if (reward.legacyHint && state.story.legacyInfo?.signatureSkill) tags.push('선배 힌트 ' + skillName(state.story.legacyInfo.signatureSkill) + ' +' + reward.legacyHint);
      if (reward.randomHint) tags.push('스킬 힌트');
      if (reward.scout) tags.push('스카우트 ' + signed(reward.scout));
      if (reward.minigame) tags.push('실전 훈련');
      if (reward.matchBoost) tags.push('다음 경기 주력 능력 +' + reward.matchBoost);
      if (reward.boost) tags.push(...Object.entries(reward.boost).map(([key,value]) => '다음 경기 ' + statLabel(key) + ' ' + signed(value)));
      return tags.join(' · ');
    };

    function playerGrowth(state) {
      const stats = node('div','story-stats');
      for (const [key, value] of Object.entries(state.player.stats)) {
        const grade = Career.grade(key,value).replace('E','D');
        stats.append(add(node('div'), node('span','',statLabel(key)), node('strong','',value + (key === 'velo' ? ' km/h' : '')),
          node('b','mg-grade mg-grade-' + grade,grade)));
      }
      const known = state.known.map(skillName);
      const hints = Object.entries(state.story.hints || {}).filter(([id]) => !state.known.includes(id));
      const panel = article('선수 성장 · Lv.' + state.level, stats,
        node('p','story-skill-list','보유 기술 · ' + (known.join(', ') || '아직 없음')),
        node('p','story-skill-list','힌트 · ' + (hints.map(([id, level]) => skillName(id) + ' Lv.' + level).join(', ') || '아직 없음')));
      panel.classList.add('story-growth');
      return panel;
    }

    function skillPanel(state) {
      const eligible = Story.highSchoolSkills(state,data,Career);
      const panel = article('스킬 습득', node('p','','습득 포인트 ' + state.skillCredits +
        ' · 경험치로 레벨이 오르면 1개를 얻습니다. 힌트 1단계마다 필요 레벨이 3 내려갑니다.'));
      if (!eligible.length) panel.append(node('p','','현재 습득 조건을 충족한 기술이 없습니다.'));
      const options = node('div','story-options');
      for (const skill of eligible) {
        const item = button(skill.name,()=>actions.learn(skill.id),'story-learn-' + skill.id);
        item.disabled = !state.skillCredits;
        item.append(node('small','',skill.desc));
        options.append(item);
      }
      panel.append(options);
      return panel;
    }

    function review(state) {
      const stats = node('div','story-deltas');
      for (const {key, before, value, delta} of Story.weekGains(state)) {
        const track = node('div','story-delta-track');
        track.style.setProperty('--before', (before / Career.statLimit(key) * 100) + '%');
        track.style.setProperty('--after', (value / Career.statLimit(key) * 100) + '%');
        track.append(node('span'));
        stats.append(add(node('div'), node('strong','',statLabel(key)), track,
          node('span','',before + ' → ' + value + ' (' + signed(delta) + ')')));
      }
      const result = state.story.lastDrill === state.story.hsWeek && state.story.drillResult;
      const choices = state.story.log.filter(entry => entry.act === 'hs' && entry.week === state.story.hsWeek).slice(0, 3);
      const consequences = choices.length && add(node('section', 'story-choice-result story-choice-review'),
        node('h3', '', '이번 주 선택이 남긴 것'),
        ...choices.map(entry => {
          const effects = [...entry.changes.filter(change => change.kind === 'flag'),
            ...entry.changes.filter(change => change.kind !== 'flag')].map(changeText).filter(Boolean);
          return node('p', '', (Story.eventById(data, entry.event)?.title || '이야기 선택') + ' · ' +
            (effects.slice(0, 2).join(' · ') || '변화 없음') + (effects.length > 2 ? ' 외 ' + (effects.length - 2) + '건' : ''));
        }));
      return add(node('div','story-grid story-review'),
        article(Story.grade(state.story.hsWeek) + '학년 ' + Story.localWeek(state.story.hsWeek) + '주차 결산',
          node('p','',state.story.latest), result && node('p','',result.rank + '등급 · ' + result.score + '점 · 최고 ' +
            (state.story.minigames?.[result.id] ?? result.score) + '점'),
          consequences, stats.childElementCount ? stats : node('p','','이번 주 능력치 변화 없음'), board(state),
          button('다음 주',actions.advance,'story-advance',true)),
        skillPanel(state));
    }

    function recordCard(title, state, stats, context) {
      const line = stats || {};
      const details = state.player.role === 'pitcher' ?
        [['승',line.wins || 0],['세이브',line.saves || 0],['탈삼진',line.strikeouts || 0],
          ['평균자책점',line.outs ? ((line.earned || 0) * 27 / line.outs).toFixed(2) : '—']] :
        [['타율',line.ab ? (line.hits / line.ab).toFixed(3) : '—'],['안타',line.hits || 0],['홈런',line.hr || 0],['타점',line.rbi || 0]];
      return article(title, node('p','',context), add(node('dl','story-record'),
        ...details.map(([label,value]) => add(node('div'), node('dt','',label), node('dd','',String(value))))));
    }

    function schoolRecord(state) {
      const {box, results, championships} = state.story.hsRecord;
      return recordCard('청운고 성적', state, box[state.player.id],
        results.length + '경기 · 팀 ' + results.filter(match => match.won).length + '승 · 대회 우승 ' + championships + '회');
    }

    const contract = value => value.toLocaleString('ko-KR') + '만 원';

    function routinePanel(state) {
      return article('비등판 주 루틴', add(node('div','story-options'), ...Story.routines.map((plan,i) => {
        const item = button(plan.name,()=>actions.routine(i),'story-routine-' + i);
        item.append(node('small','',effectTags(state,plan)));
        return item;
      })));
    }

    function changeText({ kind, key, previous, value }) {
      const delta = signed(value - previous);
      switch (kind) {
        case 'bond': return displayName(key) + ' 친밀도 ' + delta;
        case 'flag': {
          if (key.startsWith('buff_')) return '';
          const label = flagLabels[key.slice(5)] || key;
          return '이야기 분기 · ' + label + (value === true ? '' : ' (' + (flagValues[value] || value) + ')');
        }
        case 'chain': return displayName(key) + ' 이야기 ' + value + '장';
        case 'boost': return '다음 경기 ' + statLabel(key) + ' ' + delta;
        case 'hint': return skillName(key) + ' 힌트 ' + delta;
        case 'stat': return statLabel(key) + ' ' + delta + (key === 'velo' ? ' km/h' : '');
        case 'xp': return statLabel(key) + ' XP ' + delta;
        case 'condition':
          return ({ mood:'기분', fatigue:'피로', money:'보유금', scout:'스카우트' })[key] + ' ' + delta + (key === 'money' ? '만 원' : '');
        case 'activity': return key === 'heldOut' ? '이번 주 경기 결장' : value ? miniNames[value] + ' 해금' : '미니게임 건너뛰기';
        case 'skill': return skillName(key) + ' 습득';
        default: return '';
      }
    }

    function choiceResult(entry) {
      if (!entry?.changes) return null;
      const list = node('ul', 'story-choice-effects');
      for (const change of entry.changes) {
        const text = changeText(change);
        if (!text) continue;
        const bond = change.kind === 'bond';
        const item = node('li', bond ? 'story-bond-pop' : '', text + (bond ? ' ♥' : ''));
        if (bond) {
          item.dataset.sign = change.value > change.previous ? 'up' : 'down';
          item.dataset.bondPop = change.key;
          item.style.setProperty('--bond-color', character(change.key)?.color || '#d0deed');
        }
        list.append(item);
      }
      const panel = add(node('section', 'story-choice-result'), node('h3', '', '선택 결과'),
        list.childElementCount ? list : node('p', '', '변화 없음'));
      panel.setAttribute('aria-live', 'polite');
      return panel;
    }

    function eventBucket(ev, meta) {
      if (ev.trigger === 'legacy') return 'legacy';
      const act = ev.condition?.act || meta?.act || 'hs';
      if (act === 'pro' || act === 'epilogue') return 'pro';
      const week = ev.condition?.week || ev.condition?.minWeek || meta?.week || 1;
      return week <= 12 ? 'y1' : week <= 24 ? 'y2' : 'y3';
    }

    function eventWeekLabel(ev, meta) {
      if (ev.trigger === 'legacy') return '2회차 · ' + (ev.condition?.week ? Story.grade(ev.condition.week) + '학년 ' + Story.localWeek(ev.condition.week) + '주' : '선배의 기억');
      if (ev.condition?.act === 'epilogue') return '에필로그';
      if (ev.condition?.act === 'pro') return '프로 ' + (ev.condition?.week || meta?.week || 1) + '주';
      const week = ev.condition?.week || meta?.week || ev.condition?.minWeek || 1;
      return Story.grade(week) + '학년 ' + Story.localWeek(week) + '주';
    }

    // 본편과 회상록이 같은 기준으로 대사를 고른다(P8-02)
    function lineVisible(state, line) {
      const sameTeam = state.story.flags.flag_rival_same_team || state.story.flags.flag_rival_promise === 'same';
      const hsWins = state.story.hsRecord.results.filter(result => result.won).length;
      return (!line.rivalPath || line.rivalPath === (sameTeam ? 'same' : 'versus')) &&
        (!line.ending || line.ending === state.story.ending?.id) &&
        (!line.legacyType || line.legacyType === state.story.legacyInfo?.type) &&
        (!line.legacyRole || line.legacyRole === state.story.legacyInfo?.role) &&
        (!line.role || line.role === state.player.role) &&
        (!line.flag || Boolean(state.story.flags[line.flag])) &&
        (!line.noFlag || !state.story.flags[line.noFlag]) &&
        (!line.minBond || (state.story.bonds[line.bondChar || line.speaker] || 0) >= line.minBond) &&
        (!line.minWins || hsWins >= line.minWins) &&
        (!line.minScout || state.story.scout >= line.minScout);
    }
    function openMemoir(state) {
      recordMemoir({ seen: state.story.seen, chains: state.story.chains, endingId: state.story.ending?.id });
      const memoir = loadMemoir();
      let dialog = document.getElementById('story-memoir-dialog');
      if (!dialog) {
        dialog = document.createElement('dialog');
        dialog.id = 'story-memoir-dialog';
        dialog.className = 'story-memoir';
        dialog.setAttribute('aria-labelledby', 'story-memoir-heading');
        let downOnBackdrop = false;
        dialog.addEventListener('pointerdown', e => { downOnBackdrop = e.target === dialog; });
        dialog.addEventListener('click', e => {
          if (downOnBackdrop && e.target === dialog) dialog.close();
          downOnBackdrop = false;
        });
        document.body.append(dialog);
      }
      const catalog = allStoryEvents();
      const recorded = window.GameSave?.loadStoryChoices() || {};
      for (const entry of state.story.log) {
        const key = entry.event + ':' + entry.index;
        if (!recorded[key]?.changes || entry.changes) recorded[key] = entry;
      }
      const seenEntries = catalog.filter(ev => Object.hasOwn(memoir.events, ev.id))
        .map(ev => ({ ev, meta: memoir.events[ev.id], speakers: [...new Set((ev.lines || []).map(l => l.speaker).filter(s => art.has(s)))] }));
      const totalChains = data.storyChars.reduce((sum, c) => sum + Math.min(c.maxChain, memoir.chains[c.id] || 0), 0);
      const maxChains = data.storyChars.reduce((sum, c) => sum + c.maxChain, 0);

      let tab = 'events';
      let bucketFilter = 'all';
      let charFilter = 'all';

      const form = node('form');
      form.method = 'dialog';
      const head = add(node('header', 'story-memoir-head'),
        node('h2', '', '회상록'),
        node('p', 'story-memoir-summary', '발견한 이야기 ' + seenEntries.length + ' / ' + catalog.length +
          ' · 인물 체인 ' + totalChains + ' / ' + maxChains + ' · 결말 ' + memoir.endings.length + ' / ' + data.storyEndings.length));
      head.querySelector('h2').id = 'story-memoir-heading';

      const tabs = node('div', 'story-memoir-tabs');
      tabs.setAttribute('role', 'tablist');
      const body = node('div', 'story-memoir-body');

      function renderBody() {
        for (const btn of tabs.querySelectorAll('button')) {
          btn.setAttribute('aria-selected', String(btn.dataset.tab === tab));
        }
        body.replaceChildren();
        if (tab === 'events') {
          const filters = node('div', 'story-memoir-filters');
          const bucketSel = document.createElement('select');
          bucketSel.id = 'story-memoir-bucket';
          bucketSel.setAttribute('aria-label', '주차 구간 필터');
          for (const [val, label] of [['all','전체 구간'],['y1','1학년'],['y2','2학년'],['y3','3학년'],['pro','프로 1년차'],['legacy','2회차 선배']]) {
            const opt = node('option', '', label); opt.value = val; bucketSel.append(opt);
          }
          bucketSel.value = bucketFilter;
          bucketSel.onchange = () => { bucketFilter = bucketSel.value; renderBody(); };

          const charSel = document.createElement('select');
          charSel.id = 'story-memoir-char';
          charSel.setAttribute('aria-label', '인물별 필터');
          const allOpt = node('option', '', '전체 인물'); allOpt.value = 'all'; charSel.append(allOpt);
          for (const c of data.storyChars) {
            const opt = node('option', '', c.name); opt.value = c.id; charSel.append(opt);
          }
          charSel.value = charFilter;
          charSel.onchange = () => { charFilter = charSel.value; renderBody(); };
          filters.append(bucketSel, charSel);

          const filtered = seenEntries.filter(({ ev, meta, speakers }) =>
            (bucketFilter === 'all' || eventBucket(ev, meta) === bucketFilter) &&
            (charFilter === 'all' || speakers.includes(charFilter)));

          const list = node('div', 'story-memoir-list');
          if (!filtered.length) {
            list.append(node('p', 'story-memoir-empty', seenEntries.length ? '선택한 필터에 해당하는 이야기가 없습니다.' : '아직 기록된 이야기가 없습니다. 이벤트를 진행하면 자동으로 모입니다.'));
          } else {
            for (const { ev, meta, speakers } of filtered) {
              const details = node('details', 'story-memoir-event');
              const summary = add(node('summary'),
                node('span', 'story-memoir-week', eventWeekLabel(ev, meta)),
                node('strong', '', ev.title),
                node('small', '', (speakers.map(displayName).join(', ') || '내레이션') + (meta.count > 1 ? ' · ' + meta.count + '회' : '')));
              const script = node('div', 'story-memoir-script');
              for (const line of (ev.lines || []).filter(l => !l.ending && !l.legacyType && lineVisible(state, l)).slice(0, 8)) {
                script.append(node('p', '', displayName(line.speaker) + ' · ' + translate(state, line.text)));
              }
              details.append(summary, script);
              list.append(details);
            }
          }
          body.append(filters, list);
        } else if (tab === 'choices') {
          const list = node('div', 'story-memoir-list');
          for (const ev of catalog) {
            const chosen = ev.choices.map((_, i) => recorded[ev.id + ':' + i]);
            if (!chosen.some(Boolean)) continue;
            const details = add(node('details', 'story-memoir-event'),
              add(node('summary'), node('strong', '', ev.title)));
            const options = node('ol', 'story-memoir-choices');
            chosen.forEach((entry, i) => {
              options.append(entry ? add(node('li'), node('strong', '', entry.label || translate(state, ev.choices[i].label)),
                choiceResult(entry) || node('p', '', '결과 기록 없음')) : node('li', 'story-unknown-choice', '???'));
            });
            details.append(options);
            list.append(details);
          }
          body.append(list.childElementCount ? list : node('p', 'story-memoir-empty', '이야기에서 선택을 하면 여기에 기록됩니다.'));
        } else if (tab === 'chars') {
          const grid = node('div', 'story-memoir-chars');
          for (const c of data.storyChars) {
            const ch = Math.min(c.maxChain, memoir.chains[c.id] || 0);
            const card = add(node('article', 'story-memoir-char-card'),
              portrait(c, data),
              add(node('div', 'story-memoir-char-info'),
                node('strong', '', c.name),
                node('small', '', c.title),
                meter(ch, c.maxChain, c.name + ' 체인 진행'),
                node('span', '', '체인 ' + ch + ' / ' + c.maxChain + (ch >= c.maxChain ? ' · 완결' : ''))));
            card.dataset.complete = String(ch >= c.maxChain);
            grid.append(card);
          }
          body.append(grid);
        } else {
          const grid = node('div', 'story-memoir-endings');
          for (const ending of data.storyEndings) {
            const unlocked = memoir.endings.includes(ending.id);
            const card = add(node('article', 'story-memoir-ending-card'),
              node('span', 'story-memoir-ending-state', unlocked ? ending.badge : '미도달 결말'),
              node('strong', '', unlocked ? ending.title : '???'),
              node('p', '', unlocked ? (ending.conditionText || '프로 첫 시즌 결말 달성') : '??? · 새로운 선택과 인연으로 해금됩니다.'));
            card.dataset.unlocked = String(unlocked);
            grid.append(card);
          }
          body.append(grid);
        }
      }

      for (const [id, label] of [['events', '이야기 목록'], ['choices', '내 선택'], ['chars', '인물 체인 (' + data.storyChars.length + ')'], ['endings', '결말 도감 (' + memoir.endings.length + '/6)']]) {
        const tabBtn = button(label, () => { tab = id; renderBody(); }, 'story-memoir-tab-' + id);
        tabBtn.dataset.tab = id;
        tabBtn.setAttribute('role', 'tab');
        tabs.append(tabBtn);
      }

      const closeBtn = node('button', 'button primary', '닫기');
      closeBtn.type = 'submit';
      form.append(head, tabs, body, add(node('div', 'story-memoir-actions'), closeBtn));
      dialog.replaceChildren(form);
      renderBody();
      if (!dialog.open) dialog.showModal();
    }

    function scene(state, event, continuation, reply = null) {
      const id = event?.id || 'response';
      const key = [state.id, state.story.hsWeek, state.week, id, state.story.log.length, Boolean(reply), state.story.stage].join('/');
      if (key !== sceneKey) {
        sceneKey = key;
        cursor = 0;
        shown = false;
        voiced = -1;
        seenAutoFast = false;
        if (!reply && event?.id) {
          const memoir = loadMemoir();
          if (event.trigger !== 'ending' && Object.hasOwn(memoir.events, event.id)) {
            seenAutoFast = true;
          }
          recordMemoir({
            eventId: event.id,
            week: state.story.act === 'pro' ? state.week : state.story.hsWeek,
            act: state.story.act,
            increment: true
          });
        }
      }
      const source = reply ? [reply] : (event?.lines || []).filter(line => lineVisible(state, line));
      const allChoices = !reply && event?.trigger !== 'ending' && event ? Story.choiceStates(state, event, data) : [];
      const frame = node('section', 'story-scene');
      frame.dataset.setting = state.story.act === 'hs' ? Story.seasonTag(state.story.hsWeek) : 'pro';
      const setting = event?.setting || ({roof:'rooftop', shop:'snack', center:'clubroom', river:'riverside'})[event?.condition?.place] ||
        (event?.id === 'ev_main_24' ? 'draft' : 'school_field');
      const background = (state.story.ending && artwork(data, state.story.ending.id)) || artwork(data, 'bg_' + setting) ||
        data.storyBackgrounds?.[event?.id] || data.storyBackgrounds?.[frame.dataset.setting];
      if (background) GameFX.asset(background, image => {
        frame.style.setProperty('--story-scene-art', 'url(' + JSON.stringify(image.src) + ')');
        frame.classList.add('story-scene-art');
      });
      const portraits = node('div', 'story-cast');
      const box = node('div', 'story-dialogue');
      const choiceBox = node('div', 'story-options');
      const lines = node('div', 'story-log-list');
      const log = add(node('details','story-log'), node('summary','','대화 기록'), lines);
      function updateCast(line) {
        const current = line?.speaker;
        const speakers = [...new Set([current, ...source.slice(0,cursor + 1).reverse().map(item => item.speaker),
          ...source.map(item => item.speaker)].filter(name => art.has(name)))].slice(0,2);
        portraits.replaceChildren(...speakers.map(id => {
          const person = character(id);
          const active = id === current;
          const actor = add(node('div','story-actor'), portrait(person,data,active && line.expression), node('b','',person.name));
          actor.dataset.active = String(active);
          return actor;
        }));
      }
      const who = node('div', 'story-speaker');
      const message = node('p', 'story-line');
      const lineCount = node('span', 'story-line-count');
      const next = button('다음', progress, 'story-next', true);
      const isFastNow = () => fast || seenAutoFast;
      const skipLabel = () => isFastNow() ? '▶▶ 빠른 넘김 켜짐' : '▶▶ 빠르게 넘기기';
      const skip = button(skipLabel(), () => {
        if (isFastNow()) { fast = false; seenAutoFast = false; }
        else { fast = true; }
        skip.textContent = skipLabel();
        if (isFastNow()) GameAudio.stopVoice();
        cursor = isFastNow() ? source.length : 0; shown = false; voiced = -1; paint();
      }, 'story-skip');
      const memoirBtn = button('회상록', () => openMemoir(state), 'story-memoir-open');
      let animation;
      function paint() {
        cancelAnimationFrame(animation);
        lines.replaceChildren(...source.slice(0, cursor + 1).map(line =>
          node('p','',displayName(line.speaker) + ' · ' + translate(state,line.text))));
        const line = source[cursor];
        box.hidden = !line;
        choiceBox.hidden = Boolean(line);
        updateCast(line);
        if (!line) return;
        const person = character(line.speaker);
        const speakerColor = person ? person.color : (line.speaker === 'announcer' ? '#8c6b2a' : '#354b63');
        who.dataset.kind = person ? 'npc' : (line.speaker === 'announcer' ? 'announcer' : 'narrator');
        who.style.setProperty('--speaker-color', speakerColor);
        box.style.setProperty('--speaker-color', speakerColor);
        who.replaceChildren(
          node('strong', '', displayName(line.speaker)),
          person && node('small', '', person.title)
        );
        lineCount.textContent = (cursor + 1) + ' / ' + source.length;
        const text = translate(state,line.text);
        message.textContent = '';
        message.dataset.done = 'false';
        if (!isFastNow() && voiced !== cursor) {
          voiced = cursor;
          const original = event?.lines || [];
          const index = reply ? original.length + state.story.log.at(-1).index : original.indexOf(line);
          const recordings = [...original, ...(event?.choices || []).map(choice => choice.reply)];
          const ordinal = recordings.slice(0, index).filter(prior => prior?.speaker === line.speaker).length;
          GameAudio.storyLine?.(id, line.speaker, index, ordinal);
        }
        const started = performance.now();
        if (shown || isFastNow() || matchMedia('(prefers-reduced-motion: reduce)').matches) {
          message.textContent = text;
          message.dataset.done = 'true';
          shown = true;
          return;
        }
        function type(now) {
          if (!frame.isConnected) return;
          const count = Math.min(text.length, 1 + Math.floor((now - started) / 18));
          message.textContent = text.slice(0,count);
          shown = count >= text.length;
          message.dataset.done = String(shown);
          if (!shown) animation = requestAnimationFrame(type);
        }
        animation = requestAnimationFrame(type);
      }
      function progress() {
        if (frame.hidden) return;
        if (shown || isFastNow()) { cursor++; shown = false; }
        else shown = true;
        paint();
      }
      activeFrame = frame;
      activeProgress = progress;
      box.addEventListener('click', event => { if (event.target.tagName !== 'BUTTON') progress(); });
      add(box, who, message, add(node('div','story-dialogue-actions'), lineCount, next));
      if (allChoices.length) {
        for (const choice of allChoices) {
          if (choice.locked) {
            const lockedItem = node('button', 'button subtle story-choice-locked');
            lockedItem.type = 'button';
            lockedItem.disabled = true;
            lockedItem.id = 'story-choice-locked-' + choice.index;
            lockedItem.dataset.locked = 'true';
            lockedItem.append(
              node('span', 'story-choice-label', '🔒 ' + translate(state, choice.label)),
              node('small', 'story-lock-reason', choice.lockReason)
            );
            choiceBox.append(lockedItem);
            continue;
          }
          const item = button(translate(state, choice.label), () => actions.choose(choice.index), 'story-choice-' + choice.index);
          if (choice.requires?.legacy || event?.trigger === 'legacy') item.dataset.legacy = 'true';
          const hint = effectTags(state,choice.reward);
          if (hint) item.append(node('small','',hint));
          choiceBox.append(item);
        }
        if (id === 'ev_main_22') choiceBox.prepend(preferences(state));
      } else if (event?.trigger === 'ending') {
        choiceBox.append(button(event.choices[0].label,actions.epilogue,'story-continue',true),
          button(event.choices[1].label,actions.epilogueArchive,'story-archive'));
      } else if (continuation) choiceBox.append(button('계속', continuation, 'story-continue', true));
      if (isFastNow()) cursor = source.length;
      paint();
      const result = reply ? choiceResult(state.story.log.at(-1)) : null;
      const heading = add(node('div','story-scene-heading'),
        node('h1','',event?.title || '선택의 결과'),
        seenAutoFast && node('span', 'story-seen-badge', '이미 본 이야기 · 자동 빠르게'),
        add(node('div', 'story-scene-tools'), memoirBtn, skip));
      return add(frame, heading, portraits, box, result, choiceBox, log);
    }

    function preferences(state) {
      const dropdown = document.createElement('select');
      dropdown.id = 'story-preference';
      for (const [value,label] of [['','희망 구단 없음'], ...data.teams.map(team=>[team.id,team.name])]) {
        const option = node('option','',label); option.value = value; dropdown.append(option);
      }
      dropdown.value = state.story.preference;
      dropdown.onchange = () => actions.preference(dropdown.value);
      return add(node('label','story-preference','희망 구단 '), dropdown);
    }

    function calendar(state) {
      const list = node('ol', 'story-calendar');
      const week = state.story.hsWeek;
      for (let i=1;i<=36;i++) {
        const info = Story.schedules[i];
        const tile = node('li','',String(Story.localWeek(i)));
        if (i === week) tile.setAttribute('aria-current','date');
        tile.dataset.season = Story.seasonTag(i);
        if (info) { tile.classList.add('story-game-week'); tile.title = info[0]; }
        list.append(tile);
      }
      const next = Object.keys(Story.schedules).map(Number).find(value => value >= week);
      return article('청운고 야구부 달력', list, node('p','',next ? Story.schedules[next][0] + (next === week ? ' · 이번 주' : ' · ' + (next-week) + '주 후') : '신인 드래프트까지 ' + (36-week) + '주'));
    }

    function bonds(state) {
      const panel = article('함께 뛰는 사람들');
      const rows = node('div', 'story-bonds');
      for (const char of data.storyChars) {
        const value = state.story.bonds[char.id];
        rows.append(add(node('div'), node('span','',char.name), meter(value,100,char.name + ' 친밀도'),
          node('small','',value + ' · ' + state.story.chains[char.id] + '/' + char.maxChain + '장')));
      }
      panel.append(rows);
      return panel;
    }

    function board(state) {
      const games = state.story.hsRecord.results;
      const current = Story.fixture(state);
      const items = node('ol', 'story-bracket');
      for (const game of [...games.slice(-4), ...(current && !games.some(game => game.id === current.id) ? [current] : [])]) {
        const record = typeof game.won === 'boolean';
        items.append(add(node('li'), node('b','',game.title + (game.round && !game.consolation ? ' · ' + game.round + ' / ' + game.total + '라운드' : '')),
          node('span','',Story.schools[game.away] + (record ? ' · ' + game.awayRuns + ' : ' + game.homeRuns : ''))));
      }
      return items;
    }

    function hub(state) {
      const story = state.story;
      const week = story.hsWeek;
      const drills = article('이번 주 행동');
      const train = node('div','story-training');
      for (const slot of Story.rollWeekSlots(state,data)) {
        const item = button(slot.name, () => actions.action({type:'train',index:slot.index}), 'story-train-' + slot.index);
        item.dataset.friend = String(Boolean(slot.partners));
        if (slot.camp) item.dataset.camp = 'true';
        item.append(node('small','', (slot.camp ? '합숙 시설 Lv.5 (×1.35)' : '시설 Lv.' + slot.level) +
          ' · 실패 ' + slot.risk + '% · 피로 ' + (slot.fatigue > 0 ? '+' : '') + slot.fatigue));
        const preview = Story.trainingPreview(state,slot,data,Career);
        const gains = Object.entries(preview.success)
          .filter(([key, value]) => value > 0 || (preview.failure?.[key] ?? 0) > 0)
          .map(([key, value]) => {
            const lower = preview.failure?.[key] ?? value;
            return statLabel(key) + ' ' + (lower === value ? '+' + value : '+' + lower + '–' + value) + (key === 'velo' ? ' km/h' : '');
          });
        item.append(node('small','story-preview',gains.length ? gains.join(' · ') : '경험치 누적'));
        if (slot.allies.length) {
          const allies = node('span','story-training-allies');
          for (const { char, hint } of slot.allies) {
            const head = portrait(char,data);
            head.title = char.name + (hint ? ' · 스킬 힌트' : '');
            allies.append(add(node('span'), head, char.name + (hint ? ' !' : '')));
          }
          item.append(allies);
        }
        train.append(item);
      }
      const trips = node('div','story-outings');
      for (const { place: location, candidates, defaultChar, effects } of Story.outingChoices(state, data)) {
        const select = document.createElement('select');
        select.setAttribute('aria-label', location.name + '에서 만날 사람');
        for (const item of candidates) {
          const option = node('option','',item.char.name + (item.ready ? ' ★' : ''));
          option.value = item.char.id;
          select.append(option);
        }
        if (defaultChar) select.value = defaultChar.id;
        const bondRow = node('div', 'story-outing-bond');
        const renderBond = () => {
          const picked = candidates.find(item => item.char.id === select.value) || candidates[0];
          if (!picked) return;
          bondRow.replaceChildren(
            meter(picked.bond, 100, picked.char.name + ' 친밀도'),
            node('small', '', '친밀도 ' + picked.bond + ' · ' + picked.chain + '/' + picked.char.maxChain + '장')
          );
        };
        select.onchange = renderBond;
        renderBond();
        const effectParts = [];
        if (effects.mainXp) effectParts.push(statLabel(state.player.role === 'pitcher' ? 'control' : 'contact') + ' XP +' + effects.mainXp);
        effectParts.push('피로 ' + signed(effects.fatigue), '기분 ' + signed(effects.mood), '친밀도 +' + effects.bond);
        const card = add(node('div', 'story-outing-card'),
          node('b','',location.name),
          node('small', 'story-outing-effect', effectParts.join(' · ')),
          add(node('div', 'story-outing-row'), select,
            button('외출',()=>actions.action({type:'outing',id:location.id,char:select.value}),'story-outing-'+location.id)),
          bondRow);
        trips.append(card);
      }
      if (state.injured) drills.append(node('p','','이번 주는 재활에 집중합니다.'));
      else drills.append(train,trips);
      const other = add(node('div','story-options'), button(state.injured?'재활하기':'휴식',()=>actions.action({type:'rest'}),'story-rest'),
        Story.canPractice(state) && button('연습경기 자청',()=>actions.action({type:'practice'}),'story-practice'));
      if (Story.canDrill(state)) for (const id of Object.values(Story.mini)) {
        const item = button(miniNames[id],()=>actions.action({type:'minigame',id}),'story-mini-'+id);
        if (story.minigames && Object.hasOwn(story.minigames,id)) item.append(node('small','','최고 ' + story.minigames[id] + '점'));
        other.append(item);
      }
      drills.append(other);
      const isCamp = Story.camps.includes(week);
      const badges = (isCamp || story.legacyInfo) ? add(node('div', 'story-header-badges'),
        isCamp && node('span', 'story-camp-badge', '합숙 특훈 주간 · 전 시설 Lv.5 (효율 ×1.35)'),
        story.legacyInfo && node('span', 'story-legacy-pill', '선배의 기억 · ' + story.legacyInfo.name +
          (story.legacyInfo.signatureSkill ? ' · 전수 ' + skillName(story.legacyInfo.signatureSkill) : ''))
      ) : null;
      const progress = add(node('div','story-header'),
        add(node('div', 'story-header-top'),
          node('span','',Story.grade(week) + '학년 · ' + Story.localWeek(week) + '주차'),
          button('회상록', () => openMemoir(state), 'story-memoir-open')),
        node('h1','',state.player.name + '의 청운고'),
        node('p','', '피로 ' + state.fatigue + ' · 기분 ' + state.mood + ' · 스카우트 ' + story.scout),
        badges);
      return add(node('div','story-hub'), progress, add(node('div','story-grid'), drills,
        add(node('aside','story-aside'), playerGrowth(state), skillPanel(state), calendar(state), bonds(state))));
    }

    function draft(state) {
      const offer = state.story.draft;
      const calls = node('ol','story-draft-teams');
      const options = node('div','story-options');
      const heading = node('h1','', '코리아 마구 리그 신인 드래프트');
      const reveal = node('strong','story-draft-name','지명 순서');
      const clubs = Story.draftOrder(offer).slice(0, offer.pick);
      const seen = new Set();
      function call(index) {
        if (index >= clubs.length || seen.has(index)) return;
        seen.add(index);
        const club = data.teams.find(team => team.id === clubs[index]);
        calls.append(add(node('li'), LeagueUI.clubBadge(club),node('span','',club.short)));
        if (index + 1 < clubs.length) setTimeout(() => { if (calls.isConnected) call(index+1); }, 130);
        else {
          reveal.textContent = state.player.name + ' · ' + (offer.round === 6 ? '육성선수' : offer.round + '라운드 ' + offer.pick + '순위');
          options.hidden = false;
        }
      }
      options.hidden = true;
      const id = Story.draftClub(offer);
      const club = data.teams.find(team => team.id === id);
      options.append(add(button(club.name,()=>actions.draft(id),'story-draft-'+id,true),
        LeagueUI.clubBadge(club), node('small','','계약금 ' + contract(offer.money))));
      queueMicrotask(() => { if (calls.isConnected) call(0); });
      const skip = button('지명 결과 보기', () => {
        for(let i=0;i<clubs.length;i++) call(i);
      }, 'story-draft-skip');
      return add(node('section','story-panel story-draft'), heading, node('p','', '드래프트 평가 ' + offer.score + '점'),
        calls,reveal,skip,options,schoolRecord(state));
    }

    function render(state) {
      const story = state.story;
      recordMemoir({ seen: story.seen, chains: story.chains, endingId: story.ending?.id });
      if (story.act === 'pro' && state.phase === 'match') return routinePanel(state);
      if (story.act === 'pro' && state.phase === 'season') {
        return article('첫 프로 시즌의 마지막 페이지', ...Story.endingCandidates(state,data)
          .map(item => add(node('section','story-ending-option'),
            button(item.title,()=>actions.end(item.id),'story-'+item.id,true), node('p','',item.conditionText))));
      }
      if (story.act === 'epilogue') {
        const panel = scene(state,Story.eventById(data,'ev_pro_12'),()=>actions.epilogue());
        panel.prepend(node('p','story-ending-badge',story.ending.title + ' · ' + story.ending.badge));
        return add(node('div'), panel, add(node('div','story-grid story-ending-records'), schoolRecord(state),
          recordCard('프로 첫 시즌 성적',state,state.records[state.player.id], '정규 시즌 ' + state.results.length + '경기')));
      }
      if (state.phase === 'story_reply' || story.stage === 'reply') {
        const entry = story.log.at(-1);
        const event = Story.eventById(data,story.act==='pro'?state.event:story.active);
        if (entry?.changes && entry.event === event?.id) {
          window.GameSave?.recordStoryChoice({ ...entry, label: translate(state, event.choices[entry.index].label) });
        }
        return story.reply ? scene(state,event,actions.continue,story.reply) :
          article('선택을 기록했습니다',choiceResult(entry),button('계속',actions.continue,'story-continue',true));
      }
      if (state.phase === 'event' || story.stage === 'event') return scene(state,Story.eventById(data,story.act==='pro'?state.event:story.active));
      switch (story.stage) {
        case 'hub': return hub(state);
        case 'match': {
          const match = Story.fixture(state);
          return article(match.title, node('p','','청운고 vs ' + Story.schools[match.away]), board(state),
            button('경기 입장',()=>actions.match(false),'story-match',true),
            button('경기 자동 진행',()=>actions.match(true),'story-match-auto'));
        }
        case 'routine': return routinePanel(state);
        case 'review': return review(state);
        case 'drill': return StoryMini.render(story.drill, state.seed ^ story.hsWeek, story.minigames?.[story.drill], actions.drill);
        case 'draft': return draft(state);
        case 'sign': {
          const club = data.teams.find(team => team.id === story.draft.teamId);
          return article('프로 입단', add(node('div','story-contract'), LeagueUI.clubBadge(club),
            node('strong','',club.name),node('span','','계약금 ' + contract(story.draft.money))),
            schoolRecord(state), button('프로 시즌 시작',actions.sign,'story-sign',true));
        }
        default: return article('이야기 진행');
      }
    }
    return { render };
  }
  window.StoryUI = { create };
})();
