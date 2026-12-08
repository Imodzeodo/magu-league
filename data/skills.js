(function(g) {
  g.DATA = g.DATA || {};

  g.DATA.pitchTypes = typeof module === 'object' && module.exports ? require('../js/pitch-profiles') : g.PitchProfiles;

  g.DATA.skills = [
    // ===================== 마구 (magic_pitch, 8종) =====================
    {
      id: 'mp_lightning_fb',
      name: '번개 직구',
      kind: 'magic_pitch',
      role: 'pitcher',
      desc: '푸른 섬광 잔상과 함께 구속이 대폭 상승하는 초강속 마구',
      effect: { when: 'active', velo: 14, stuff: 20, whiffBonus: 25 },
      unlock: { level: 3 },
      icon: 'img/skills/fx-lightning.png',
      fx: 'lightning'
    },
    {
      id: 'mp_ghost_fork',
      name: '유령 포크',
      kind: 'magic_pitch',
      role: 'pitcher',
      desc: '비행 중간 투명해졌다가 홈 앞에서 갑자기 나타나 떨어지는 환상 포크',
      effect: { when: 'active', stuff: 22, control: 8, whiffBonus: 30, invisible: 1 },
      unlock: { level: 4 },
      icon: 'img/skills/fx-ghost.png',
      fx: 'ghost'
    },
    {
      id: 'mp_butterfly_knuckle',
      name: '나비 너클',
      kind: 'magic_pitch',
      role: 'pitcher',
      desc: '나비처럼 좌우로 예측 불가능하게 흔들리며 날아오는 무회전 마구',
      effect: { when: 'active', stuff: 24, control: 6, whiffBonus: 28, wobble: 1 },
      unlock: { level: 5 },
      icon: 'img/skills/fx-butterfly.png',
      fx: 'butterfly'
    },
    {
      id: 'mp_clone_ball',
      name: '분신구',
      kind: 'magic_pitch',
      role: 'pitcher',
      desc: '공이 세 개로 갈라져 날아오고 그중 하나만 진짜인 환혹 마구',
      effect: { when: 'active', stuff: 25, control: 8, whiffBonus: 32, clones: 3 },
      unlock: { level: 8 },
      icon: 'img/skills/fx-clone.png',
      fx: 'clone'
    },
    {
      id: 'mp_gravity_curve',
      name: '중력 커브',
      kind: 'magic_pitch',
      role: 'pitcher',
      desc: '홈 플레이트 직전에서 중력이 배가된 듯 수직으로 급낙하하는 마구',
      effect: { when: 'active', stuff: 26, control: 10, dropBonus: 35, groundballBonus: 20 },
      unlock: { level: 11 },
      icon: 'img/skills/fx-gravity.png',
      fx: 'gravity'
    },
    {
      id: 'mp_reverse_slider',
      name: '역회전 슬라이더',
      kind: 'magic_pitch',
      role: 'pitcher',
      desc: '타자의 예상을 깨고 반대 방향으로 급격히 휘어 나가는 역궤적 마구',
      effect: { when: 'active', stuff: 28, control: 12, whiffBonus: 30, reverseBreak: 1 },
      unlock: { level: 14 },
      icon: 'img/skills/fx-reverse.png',
      fx: 'reverse'
    },
    {
      id: 'mp_phantom_zero',
      name: '제로 미라지',
      kind: 'magic_pitch',
      role: 'pitcher',
      desc: '릴리스 직후 자취를 감췄다 스트라이크존 구석에 꽂히는 궁극의 유령구',
      effect: { when: 'active', velo: 6, stuff: 34, control: 14, whiffBonus: 40, invisible: 1 },
      unlock: { level: 22, stat: { stuff: 78 } },
      icon: 'img/skills/fx-ghost.png',
      fx: 'ghost'
    },
    {
      id: 'mp_thunder_nova',
      name: '천둥 노바',
      kind: 'magic_pitch',
      role: 'pitcher',
      desc: '낙뢰 같은 굉음과 섬광을 동반해 타자를 압도하는 전설의 강속 마구',
      effect: { when: 'active', velo: 18, stuff: 32, control: 8, whiffBonus: 38 },
      unlock: { event: 'secret_pitch_lab' },
      icon: 'img/skills/fx-lightning.png',
      fx: 'lightning'
    },

    // ===================== 특수타법 (special_bat, 8종) =====================
    {
      id: 'sb_hawkeye',
      name: '매의 눈',
      kind: 'special_bat',
      role: 'batter',
      desc: '투구가 느리게 보이며 공의 최종 궤적선이 선명하게 표시된다',
      effect: { when: 'active', contact: 18, eye: 30, slowMotion: 0.65, showPath: 1 },
      unlock: { level: 3 },
      icon: 'img/skills/fx-hawkeye.png',
      fx: 'hawkeye'
    },
    {
      id: 'sb_bolt_dash',
      name: '번개 주루',
      kind: 'special_bat',
      role: 'batter',
      desc: '타격 직후 번개처럼 폭발적으로 가속해 내야안타와 추가 진루 확률 대폭 상승',
      effect: { when: 'active', contact: 14, speed: 30, infieldHitBonus: 32 },
      unlock: { level: 4 },
      icon: 'img/skills/fx-bolt.png',
      fx: 'bolt'
    },
    {
      id: 'sb_giant_swing',
      name: '거인 스윙',
      kind: 'special_bat',
      role: 'batter',
      desc: '타격 커서가 크게 확대되고 거인의 완력으로 파워가 크게 상승한다',
      effect: { when: 'active', contact: 16, power: 22, cursorScale: 1.7 },
      unlock: { level: 5 },
      icon: 'img/skills/fx-giant.png',
      fx: 'giant'
    },
    {
      id: 'sb_blaze_drive',
      name: '불꽃 장타',
      kind: 'special_bat',
      role: 'batter',
      desc: '불꽃 궤적을 그리며 정타 시 장타 및 홈런 확률이 대폭 상승한다',
      effect: { when: 'active', contact: 10, power: 30, xbhBonus: 30, hrBonus: 25 },
      unlock: { level: 8 },
      icon: 'img/skills/fx-blaze.png',
      fx: 'blaze'
    },
    {
      id: 'sb_wind_cut',
      name: '바람 타법',
      kind: 'special_bat',
      role: 'batter',
      desc: '빗맞은 타구도 바람을 타고 야수 사이로 절묘하게 떨어지는 안타 제조 기술',
      effect: { when: 'active', contact: 26, eye: 12, bloopBonus: 30 },
      unlock: { level: 11 },
      icon: 'img/skills/fx-wind.png',
      fx: 'wind'
    },
    {
      id: 'sb_sniper_shot',
      name: '저격 타법',
      kind: 'special_bat',
      role: 'batter',
      desc: '타격 커서는 작아지지만 맞추기만 하면 총알 같은 강습 타구를 날린다',
      effect: { when: 'active', contact: 8, power: 34, cursorScale: 0.72, hardHitBonus: 38 },
      unlock: { level: 14 },
      icon: 'img/skills/fx-sniper.png',
      fx: 'sniper'
    },
    {
      id: 'sb_phoenix_meteor',
      name: '불사조 메테오',
      kind: 'special_bat',
      role: 'batter',
      desc: '유성처럼 솟구치는 초대형 화염 타구로 담장을 가르는 궁극 타법',
      effect: { when: 'active', contact: 15, power: 40, xbhBonus: 35, hrBonus: 35 },
      unlock: { level: 22, stat: { power: 78 } },
      icon: 'img/skills/fx-blaze.png',
      fx: 'blaze'
    },
    {
      id: 'sb_tempest_sniper',
      name: '질풍 저격',
      kind: 'special_bat',
      role: 'batter',
      desc: '찰나의 틈을 포착해 외야 깊숙이 꿰뚫는 전설의 정밀 강타법',
      effect: { when: 'active', contact: 24, power: 34, eye: 16, hardHitBonus: 40 },
      unlock: { event: 'legend_clinic' },
      icon: 'img/skills/fx-sniper.png',
      fx: 'sniper'
    },

    // ===================== 타자 패시브 (passive, batter, 14종) =====================
    {
      id: 'clutch',
      name: '찬스에 강함',
      kind: 'passive',
      role: 'batter',
      desc: '득점권(2·3루 주자) 상황에서 컨택 +15, 파워 +8',
      effect: { when: 'risp', contact: 15, power: 8 },
      unlock: { level: 2 },
      icon: 'img/skills/passive-contact.png',
      fx: 'none'
    },
    {
      id: 'first_ball_hunter',
      name: '초구 사냥꾼',
      kind: 'passive',
      role: 'batter',
      desc: '타석 초구 공략 시 컨택 +12, 파워 +10',
      effect: { when: 'first_pitch', contact: 12, power: 10 },
      unlock: { level: 6 },
      icon: 'img/skills/passive-power.png',
      fx: 'none'
    },
    {
      id: 'two_strike_grit',
      name: '끈질긴 커트',
      kind: 'passive',
      role: 'batter',
      desc: '2스트라이크로 몰렸을 때 컨택 +14, 선구 +12',
      effect: { when: 'two_strikes', contact: 14, eye: 12 },
      unlock: { level: 7 },
      icon: 'img/skills/passive-contact.png',
      fx: 'none'
    },
    {
      id: 'eagle_discipline',
      name: '선구안의 달인',
      kind: 'passive',
      role: 'batter',
      desc: '볼과 스트라이크 판별력이 뛰어나 항상 선구 +12',
      effect: { when: 'always', eye: 12 },
      unlock: { level: 9 },
      icon: 'img/skills/passive-mental.png',
      fx: 'none'
    },
    {
      id: 'base_burner',
      name: '쾌속 도루왕',
      kind: 'passive',
      role: 'batter',
      desc: '주자가 있을 때 주루 +15로 공격적인 베이스 러닝을 펼친다',
      effect: { when: 'runner_on', speed: 15 },
      unlock: { level: 10 },
      icon: 'img/skills/passive-speed.png',
      fx: 'none'
    },
    {
      id: 'leadoff_spark',
      name: '선두타자 기세',
      kind: 'passive',
      role: 'batter',
      desc: '주자가 없을 때 출루 본능이 살아나 컨택 +10, 주루 +8',
      effect: { when: 'bases_empty', contact: 10, speed: 8 },
      unlock: { level: 12 },
      icon: 'img/skills/passive-speed.png',
      fx: 'none'
    },
    {
      id: 'comeback_king',
      name: '역전의 사나이',
      kind: 'passive',
      role: 'batter',
      desc: '팀이 뒤지고 있을 때 집중력이 올라 컨택 +12, 파워 +14',
      effect: { when: 'behind', contact: 12, power: 14 },
      unlock: { level: 13 },
      icon: 'img/skills/passive-power.png',
      fx: 'none'
    },
    {
      id: 'grand_slam_aura',
      name: '만루의 제왕',
      kind: 'passive',
      role: 'batter',
      desc: '만루 기회에서 압도적인 파괴력으로 컨택 +18, 파워 +20',
      effect: { when: 'bases_loaded', contact: 18, power: 20 },
      unlock: { level: 15 },
      icon: 'img/skills/passive-power.png',
      fx: 'none'
    },
    {
      id: 'late_hero',
      name: '9회의 영웅',
      kind: 'passive',
      role: 'batter',
      desc: '경기 후반 승부처에서 컨택 +14, 파워 +14',
      effect: { when: 'late', contact: 14, power: 14 },
      unlock: { level: 17 },
      icon: 'img/skills/passive-mental.png',
      fx: 'none'
    },
    {
      id: 'full_count_focus',
      name: '풀카운트 집중력',
      kind: 'passive',
      role: 'batter',
      desc: '풀카운트 승부에서 냉정함을 유지해 컨택 +16, 선구 +16',
      effect: { when: 'full_count', contact: 16, eye: 16 },
      unlock: { level: 19 },
      icon: 'img/skills/passive-mental.png',
      fx: 'none'
    },
    {
      id: 'power_surge',
      name: '장타 본능',
      kind: 'passive',
      role: 'batter',
      desc: '타고난 손목 힘으로 항상 파워 +10',
      effect: { when: 'always', power: 10 },
      unlock: { stat: { power: 68 } },
      icon: 'img/skills/passive-power.png',
      fx: 'none'
    },
    {
      id: 'contact_craft',
      name: '정교한 배트 컨트롤',
      kind: 'passive',
      role: 'batter',
      desc: '어떤 코스도 정확히 맞혀내어 항상 컨택 +10',
      effect: { when: 'always', contact: 10 },
      unlock: { stat: { contact: 68 } },
      icon: 'img/skills/passive-contact.png',
      fx: 'none'
    },
    {
      id: 'golden_glove',
      name: '황금 글러브',
      kind: 'passive',
      role: 'batter',
      desc: '넓은 수비 범위와 정확한 송구로 항상 수비 +14, 송구 +10',
      effect: { when: 'always', field: 14, arm: 10 },
      unlock: { stat: { field: 70 } },
      icon: 'img/skills/passive-speed.png',
      fx: 'none'
    },
    {
      id: 'batting_emperor',
      name: '타격의 제왕',
      kind: 'passive',
      role: 'batter',
      desc: '타격의 경지에 도달해 항상 컨택 +14, 파워 +14, 선구 +10',
      effect: { when: 'always', contact: 14, power: 14, eye: 10 },
      unlock: { level: 30 },
      icon: 'img/skills/passive-power.png',
      fx: 'none'
    },

    // ===================== 투수 패시브 (passive, pitcher, 14종) =====================
    {
      id: 'iron_heart',
      name: '강심장',
      kind: 'passive',
      role: 'pitcher',
      desc: '경기 후반 긴박한 순간에 제구 +14, 구위 +10',
      effect: { when: 'late', control: 14, stuff: 10 },
      unlock: { level: 2 },
      icon: 'img/skills/passive-mental.png',
      fx: 'none'
    },
    {
      id: 'crisis_escape',
      name: '위기 탈출',
      kind: 'passive',
      role: 'pitcher',
      desc: '득점권 위기에서 한층 예리한 투구로 제구 +12, 구위 +14',
      effect: { when: 'risp', control: 12, stuff: 14 },
      unlock: { level: 6 },
      icon: 'img/skills/passive-control.png',
      fx: 'none'
    },
    {
      id: 'strikeout_doctor',
      name: '탈삼진 닥터',
      kind: 'passive',
      role: 'pitcher',
      desc: '2스트라이크 이후 결정구가 살아나 구위 +16, 구속 +4',
      effect: { when: 'two_strikes', stuff: 16, velo: 4 },
      unlock: { level: 7 },
      icon: 'img/skills/passive-control.png',
      fx: 'none'
    },
    {
      id: 'marathon_arm',
      name: '철완 이닝이터',
      kind: 'passive',
      role: 'pitcher',
      desc: '지치지 않는 어깨로 항상 체력 +15',
      effect: { when: 'always', stamina: 15 },
      unlock: { level: 9 },
      icon: 'img/skills/passive-stamina.png',
      fx: 'none'
    },
    {
      id: 'first_strike',
      name: '초구 스트라이크',
      kind: 'passive',
      role: 'pitcher',
      desc: '초구에 유리한 카운트를 선점해 제구 +15',
      effect: { when: 'first_pitch', control: 15 },
      unlock: { level: 10 },
      icon: 'img/skills/passive-control.png',
      fx: 'none'
    },
    {
      id: 'lead_guardian',
      name: '리드 수호자',
      kind: 'passive',
      role: 'pitcher',
      desc: '팀이 앞서고 있을 때 안정적인 피칭으로 제구 +10, 구위 +10',
      effect: { when: 'ahead', control: 10, stuff: 10 },
      unlock: { level: 12 },
      icon: 'img/skills/passive-mental.png',
      fx: 'none'
    },
    {
      id: 'groundball_artisan',
      name: '땅볼 유도 장인',
      kind: 'passive',
      role: 'pitcher',
      desc: '주자가 있을 때 낮게 제구해 병살과 땅볼을 유도한다 (제구 +10, 구위 +12)',
      effect: { when: 'runner_on', control: 10, stuff: 12, groundballBonus: 18 },
      unlock: { level: 13 },
      icon: 'img/skills/passive-control.png',
      fx: 'none'
    },
    {
      id: 'full_count_nerve',
      name: '승부사 배짱',
      kind: 'passive',
      role: 'pitcher',
      desc: '풀카운트에서도 과감히 존을 찔러 제구 +16, 구위 +12',
      effect: { when: 'full_count', control: 16, stuff: 12 },
      unlock: { level: 15 },
      icon: 'img/skills/passive-mental.png',
      fx: 'none'
    },
    {
      id: 'bases_loaded_ice',
      name: '얼음 심장',
      kind: 'passive',
      role: 'pitcher',
      desc: '만루 절체절명의 위기에서 냉철해져 제구 +18, 구위 +18',
      effect: { when: 'bases_loaded', control: 18, stuff: 18 },
      unlock: { level: 17 },
      icon: 'img/skills/passive-mental.png',
      fx: 'none'
    },
    {
      id: 'complete_game_spirit',
      name: '완투 본능',
      kind: 'passive',
      role: 'pitcher',
      desc: '경기 후반에도 구위가 떨어지지 않아 체력 +16, 구속 +4, 구위 +8',
      effect: { when: 'late', stamina: 16, velo: 4, stuff: 8 },
      unlock: { level: 19 },
      icon: 'img/skills/passive-stamina.png',
      fx: 'none'
    },
    {
      id: 'pinpoint_command',
      name: '송곳 제구',
      kind: 'passive',
      role: 'pitcher',
      desc: '스트라이크존 모서리를 찌르는 정밀함으로 항상 제구 +10',
      effect: { when: 'always', control: 10 },
      unlock: { stat: { control: 68 } },
      icon: 'img/skills/passive-control.png',
      fx: 'none'
    },
    {
      id: 'heavy_fastball',
      name: '묵직한 구위',
      kind: 'passive',
      role: 'pitcher',
      desc: '공 끝의 회전력이 뛰어나 항상 구위 +10, 구속 +3',
      effect: { when: 'always', stuff: 10, velo: 3 },
      unlock: { stat: { stuff: 68 } },
      icon: 'img/skills/passive-power.png',
      fx: 'none'
    },
    {
      id: 'velocity_boost',
      name: '광속 엔진',
      kind: 'passive',
      role: 'pitcher',
      desc: '강력한 하체 추진력으로 항상 구속 +6, 구위 +6',
      effect: { when: 'always', velo: 6, stuff: 6 },
      unlock: { stat: { velo: 150 } },
      icon: 'img/skills/passive-speed.png',
      fx: 'none'
    },
    {
      id: 'mound_emperor',
      name: '마운드의 황제',
      kind: 'passive',
      role: 'pitcher',
      desc: '투구의 정점에 올라 항상 구속 +6, 제구 +12, 구위 +14, 체력 +10',
      effect: { when: 'always', velo: 6, control: 12, stuff: 14, stamina: 10 },
      unlock: { level: 30 },
      icon: 'img/skills/passive-stamina.png',
      fx: 'none'
    },

    // ===================== 공통 패시브 (passive, both, 6종) =====================
    {
      id: 'hot_streak',
      name: '연승 기운',
      kind: 'passive',
      role: 'both',
      desc: '팀이 리드할 때 기세가 올라 타격·투구 핵심 능력 +6~8',
      effect: { when: 'ahead', contact: 8, power: 6, control: 8, stuff: 6 },
      unlock: { level: 16 },
      icon: 'img/skills/passive-mental.png',
      fx: 'none'
    },
    {
      id: 'underdog_fire',
      name: '투지 폭발',
      kind: 'passive',
      role: 'both',
      desc: '팀이 뒤처질 때 불타는 투지로 컨택·파워·구위 +10, 구속 +3',
      effect: { when: 'behind', contact: 10, power: 10, stuff: 10, velo: 3 },
      unlock: { level: 18 },
      icon: 'img/skills/passive-mental.png',
      fx: 'none'
    },
    {
      id: 'iron_body',
      name: '강철 체력',
      kind: 'passive',
      role: 'both',
      desc: '단련된 신체로 항상 체력 +10, 주루 +6, 수비 +6',
      effect: { when: 'always', stamina: 10, speed: 6, field: 6 },
      unlock: { level: 20 },
      icon: 'img/skills/passive-stamina.png',
      fx: 'none'
    },
    {
      id: 'league_legend',
      name: '리그의 전설',
      kind: 'passive',
      role: 'both',
      desc: '리그를 대표하는 슈퍼스타의 품격으로 주요 능력치 전반 상승',
      effect: { when: 'always', contact: 10, power: 10, eye: 10, velo: 4, control: 10, stuff: 10 },
      unlock: { level: 25 },
      icon: 'img/skills/passive-mental.png',
      fx: 'none'
    },
    {
      id: 'home_crowd',
      name: '홈 구장의 함성',
      kind: 'passive',
      role: 'both',
      desc: '홈 팬들의 응원을 등에 업고 컨택·선구·제구·체력 +8',
      effect: { when: 'home', contact: 8, eye: 8, control: 8, stamina: 8 },
      unlock: { event: 'fan_signing' },
      icon: 'img/skills/passive-stamina.png',
      fx: 'none'
    },
    {
      id: 'rival_spark',
      name: '라이벌 의식',
      kind: 'passive',
      role: 'both',
      desc: '경기 후반 승부욕이 폭발해 컨택·파워·제구·구위 +10',
      effect: { when: 'late', contact: 10, power: 10, control: 10, stuff: 10 },
      unlock: { event: 'rival_duel' },
      icon: 'img/skills/passive-mental.png',
      fx: 'none'
    }
  ];

  const storyPassives = [
    ['coach_trust', '감독의 신뢰', 'ev_coach_05', 'mental', { when:'late', contact:10, power:10, control:10, stuff:10 }, '경기 후반 컨택·파워·제구·변화구 +10'],
    ['data_read', '볼배합 간파', 'ev_pcoach_04', 'control', { when:'two_strikes', eye:14, control:14, contact:8, stuff:8 }, '2스트라이크에서 선구안·제구 +14, 컨택·변화구 +8'],
    ['battery_bond', '황금 배터리', 'ev_catcher_04', 'contact', { when:'risp', contact:12, control:14, stuff:10 }, '득점권에서 컨택 +12, 제구 +14, 변화구 +10'],
    ['victory_note', '승리의 기록지', 'ev_manager_05', 'contact', { when:'first_pitch', eye:12, control:12, contact:8 }, '초구에서 선구안·제구 +12, 컨택 +8'],
    ['elastic_body', '유연한 탄성', 'ev_trainer_04', 'speed', { when:'always', speed:10, field:10, stamina:12 }, '주력·수비 +10, 체력 +12'],
    ['big_stage', '큰 무대 체질', 'ev_scout_04', 'mental', { when:'late', contact:14, power:12, velo:4, control:12, stuff:12 }, '경기 후반 컨택 +14, 구속 +4, 파워·제구·변화구 +12'],
    ['worn_glove', '기워낸 글러브', 'ev_family_04', 'stamina', { when:'behind', contact:12, power:12, control:12, stuff:12, field:10 }, '뒤질 때 컨택·파워·제구·변화구 +12, 수비 +10']
  ];
  g.DATA.skills.push(...storyPassives.map(([id, name, event, icon, effect, desc]) => ({
    id, name, kind: 'passive', role: 'both', desc, effect, unlock: { event }, icon: 'img/skills/passive-' + icon + '.png', fx: 'none'
  })));
})(typeof window !== 'undefined' ? window : globalThis);
