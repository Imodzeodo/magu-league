(function(g) {
  g.DATA = g.DATA || {};

  // ===========================================================================
  // 1. 육성 랜덤 이벤트 (28종)
  // ===========================================================================
  g.DATA.events = [
    // --- 코치 조언 (4종) ---
    {
      id: 'coach_form',
      title: '코치의 원포인트 레슨',
      role: 'both',
      category: 'coach',
      text: '훈련이 끝난 뒤 타격·투구 코치가 조용히 다가와 하체 중심 이동을 교정해 주겠다고 제안했다.',
      choices: [
        { label: '땀을 뻘뻘 흘리며 반복 교정한다', reward: { xp: { contact: 28, control: 28 }, fatigue: 10, mood: 6 } },
        { label: '이론 설명만 집중해서 메모한다', reward: { xp: { eye: 18, stuff: 18 }, fatigue: 2, mood: 4 } },
        { label: '컨디션 관리를 위해 정중히 다음을 기약한다', reward: { fatigue: -10, mood: 2 } }
      ]
    },
    {
      id: 'coach_power_tip',
      title: '폭발력의 비밀',
      role: 'both',
      category: 'coach',
      text: '수석 코치가 영상을 함께 보며 릴리스와 임팩트 순간에 힘을 모으는 비결을 알려 주었다.',
      choices: [
        { label: '곧바로 웨이트장에서 실전 적용한다', reward: { xp: { power: 30, velo: 30 }, fatigue: 12, mood: 5 } },
        { label: '가볍게 섀도우 동작으로 감각만 익힌다', reward: { xp: { power: 16, velo: 16 }, fatigue: 3, mood: 5 } }
      ]
    },
    {
      id: 'coach_defense_drill',
      title: '수비 코치의 지옥 펑고',
      role: 'both',
      category: 'coach',
      text: '수비 코치가 방망이를 들고 그라운드 한가운데서 미소 짓고 있다. "오늘 100개만 받아 볼까?"',
      choices: [
        { label: '전력으로 몸을 날려 전부 받아낸다', reward: { xp: { field: 32, stamina: 28, speed: 12 }, fatigue: 14, mood: 8 } },
        { label: '기본 스텝 위주로 50개만 집중한다', reward: { xp: { field: 18, stamina: 16 }, fatigue: 6, mood: 4 } },
        { label: '스트레칭과 보강 운동으로 대체한다', reward: { fatigue: -8, mood: 3 } }
      ]
    },
    {
      id: 'coach_mental_talk',
      title: '감독실 차 한 잔',
      role: 'both',
      category: 'coach',
      text: '감독님이 불러 조용히 차를 건네며 "큰 경기일수록 자기 리듬을 믿어야 한다"고 조언해 주었다.',
      choices: [
        { label: '승부처 마인드셋에 대해 깊이 질문한다', reward: { xp: { eye: 22, control: 22 }, mood: 12 } },
        { label: '편하게 쉬며 긴장을 푼다', reward: { fatigue: -12, mood: 10 } }
      ]
    },

    // --- 라이벌 (3종) ---
    {
      id: 'rival_duel',
      title: '라이벌과의 1대1 정면 승부',
      role: 'both',
      category: 'rival',
      text: '다른 팀 유망주가 연습장을 찾아와 "다음 경기 전에 자존심 한 판 붙어 보자!"며 도전장을 내밀었다.',
      choices: [
        { label: '전력으로 승부를 받아들여 끝장을 본다', reward: { xp: { contact: 20, power: 20, stuff: 20, velo: 20 }, fatigue: 14, mood: 12, skill: 'rival_spark' } },
        { label: '서로의 약점을 분석하며 가볍게 겨룬다', reward: { xp: { eye: 24, control: 24 }, fatigue: 6, mood: 8 } },
        { label: '정규 경기에서 보여주겠다며 도발을 넘긴다', reward: { fatigue: -6, mood: 6 } }
      ]
    },
    {
      id: 'rival_news',
      title: '라이벌의 맹활약 기사',
      role: 'both',
      category: 'rival',
      text: '스포츠 신문 1면에 라이벌의 맹활약 기사가 실렸다. 가슴 한편에서 뜨거운 승부욕이 끓어오른다.',
      choices: [
        { label: '자극을 원동력 삼아 야간 특훈에 돌입한다', reward: { xp: { power: 26, stuff: 26 }, fatigue: 10, mood: 6 } },
        { label: '라이벌의 경기 영상을 꼼꼼히 분석한다', reward: { xp: { eye: 22, control: 22 }, fatigue: 2, mood: 5 } }
      ]
    },
    {
      id: 'rival_respect',
      title: '경기장 밖의 라이벌',
      role: 'both',
      category: 'rival',
      text: '우연히 헬스장에서 마주친 라이벌이 "네 플레이 보고 나도 더 열심히 하게 됐다"며 훈련 노하우를 나눠 주었다.',
      choices: [
        { label: '함께 합동 트레이닝을 진행한다', reward: { xp: { speed: 22, stamina: 24, contact: 14 }, fatigue: 10, mood: 10 } },
        { label: '커피를 마시며 서로의 목표를 이야기한다', reward: { fatigue: -8, mood: 14 } }
      ]
    },

    // --- 슬럼프 (3종) ---
    {
      id: 'slump_wall',
      title: '갑작스러운 타격·투구 밸런스 난조',
      role: 'both',
      category: 'slump',
      text: '며칠째 감각이 어긋나 공이 마음대로 맞지 않고 손끝 감각도 무뎌졌다. 작은 슬럼프가 찾아온 듯하다.',
      choices: [
        { label: '기본기로 돌아가 천천히 폼을 점검한다', reward: { xp: { contact: 24, control: 24 }, fatigue: 6, mood: 8 } },
        { label: '야구 생각을 비우고 하루 푹 쉰다', reward: { fatigue: -18, mood: 12 } },
        { label: '억지로라도 스윙과 투구 수를 늘려 돌파한다', reward: { xp: { power: 28, stuff: 28 }, fatigue: 16, mood: -4 } }
      ]
    },
    {
      id: 'slump_pressure',
      title: '기대감이라는 무게',
      role: 'both',
      category: 'slump',
      text: '주변의 관심이 커질수록 실수하면 안 된다는 압박감이 어깨를 짓누른다.',
      choices: [
        { label: '명상과 호흡법으로 마음을 다스린다', reward: { xp: { eye: 20, control: 20 }, fatigue: -6, mood: 10 } },
        { label: '동료들에게 솔직하게 털어놓고 웃는다', reward: { fatigue: -10, mood: 14 } }
      ]
    },
    {
      id: 'slump_breakthrough',
      title: '비 온 뒤 맑음',
      role: 'both',
      category: 'slump',
      text: '부진했던 경기 영상을 돌려보던 중 결정적인 버릇 하나를 발견했다! 당장 수정하면 한 단계 올라설 수 있다.',
      choices: [
        { label: '즉시 실내 연습장으로 달려가 교정한다', reward: { xp: { contact: 25, eye: 15, control: 25, stuff: 15 }, fatigue: 8, mood: 12 } },
        { label: '노트에 정리해 두고 내일 훈련에 적용한다', reward: { xp: { eye: 20, control: 20 }, fatigue: -4, mood: 8 } }
      ]
    },

    // --- 팬 (3종) ---
    {
      id: 'fan_signing',
      title: '주말 팬 사인회',
      role: 'both',
      category: 'fan',
      text: '구단에서 마련한 팬 사인회에 수많은 팬들이 유니폼을 들고 줄을 섰다. 뜨거운 응원이 마음을 울린다.',
      choices: [
        { label: '한 명 한 명 눈을 맞추며 끝까지 사인해 준다', reward: { fatigue: 8, mood: 16, money: 200, skill: 'home_crowd' } },
        { label: '어린이 팬들과 캐치볼 미니 이벤트를 연다', reward: { xp: { arm: 18, control: 18 }, fatigue: 6, mood: 15, money: 120 } },
        { label: '짧고 정중하게 인사한 뒤 컨디션을 아낀다', reward: { fatigue: -4, mood: 6, money: 100 } }
      ]
    },
    {
      id: 'fan_letter',
      title: '꼬마 팬의 손편지',
      role: 'both',
      category: 'fan',
      text: '라커룸에 "형·누나처럼 멋진 야구선수가 되고 싶어요!"라고 적힌 삐뚤빼뚤한 손편지가 도착했다.',
      choices: [
        { label: '답장과 사인볼을 챙겨 보내며 다짐을 새긴다', reward: { xp: { contact: 16, stuff: 16 }, mood: 16 } },
        { label: '편지를 글러브 가방에 넣고 휴식하며 힘을 얻는다', reward: { fatigue: -10, mood: 14 } }
      ]
    },
    {
      id: 'fan_banner',
      title: '외야에 걸린 응원 현수막',
      role: 'both',
      category: 'fan',
      text: '경기 전 워밍업 중 외야 관중석에 내 이름이 적힌 커다란 응원 현수막이 걸린 것을 보았다.',
      choices: [
        { label: '관중석을 향해 힘차게 손을 흔들며 기합을 넣는다', reward: { xp: { power: 18, velo: 18 }, mood: 14 } },
        { label: '보답하기 위해 수비·견제 훈련에 더 집중한다', reward: { xp: { field: 20, control: 20 }, fatigue: 4, mood: 10 } }
      ]
    },

    // --- 부상 위기 (3종) ---
    {
      id: 'injury_shoulder',
      title: '어깨에 느껴지는 뻐근함',
      role: 'both',
      category: 'injury',
      text: '훈련 도중 어깨 뒤쪽에서 묵직한 피로감이 올라왔다. 무리하면 부상으로 번질 수 있다.',
      choices: [
        { label: '즉시 훈련을 멈추고 아이싱과 물리치료를 받는다', reward: { fatigue: -20, mood: 6, money: -100 } },
        { label: '트레이너 지시에 따라 가벼운 재활 스트레칭을 한다', reward: { xp: { stamina: 14, field: 12 }, fatigue: -10, mood: 4 } },
        { label: '참고 끝까지 훈련을 밀어붙인다', reward: { xp: { power: 24, velo: 24 }, fatigue: 18, mood: -8 } }
      ]
    },
    {
      id: 'injury_ankle',
      title: '베이스 러닝 중 발목 삐끗',
      role: 'both',
      category: 'injury',
      text: '주루·수비 훈련 중 베이스를 밟다 발목이 살짝 접질렸다. 다행히 큰 통증은 아니지만 조심해야 한다.',
      choices: [
        { label: '테이핑을 감고 하루 완전히 휴식한다', reward: { fatigue: -16, mood: 4 } },
        { label: '상체 웨이트와 영상 분석으로 훈련을 대체한다', reward: { xp: { power: 16, eye: 16, control: 16 }, fatigue: 2, mood: 5 } }
      ]
    },
    {
      id: 'injury_blister',
      title: '손바닥 물집 주의보',
      role: 'both',
      category: 'injury',
      text: '연이은 강훈련 탓에 손끝과 손바닥에 물집이 잡혔다. 공을 쥐거나 배트를 잡을 때 살짝 따갑다.',
      choices: [
        { label: '전문 연고를 바르고 하루 손목을 쉬어 준다', reward: { fatigue: -14, mood: 6, money: -60 } },
        { label: '하체 러닝과 코어 강화 훈련으로 전환한다', reward: { xp: { speed: 24, stamina: 24 }, fatigue: 8, mood: 4 } }
      ]
    },

    // --- 스카우트 & 미디어 (3종) ---
    {
      id: 'scout_visit',
      title: '상위 리그 스카우트 방문',
      role: 'both',
      category: 'scout',
      text: '관중석 뒤편에 스피드건과 노트를 든 스카우트들이 자리 잡았다. 지금이 눈도장을 찍을 절호의 기회다.',
      choices: [
        { label: '가장 자신 있는 파워와 구위를 마음껏 뽐낸다', reward: { xp: { power: 26, velo: 26, stuff: 14 }, fatigue: 10, mood: 10, money: 250 } },
        { label: '침착하게 정교한 컨택과 제구력을 보여 준다', reward: { xp: { contact: 24, eye: 14, control: 26 }, fatigue: 6, mood: 10, money: 200 } }
      ]
    },
    {
      id: 'media_interview',
      title: '스포츠 매거진 단독 인터뷰',
      role: 'both',
      category: 'scout',
      text: '화제의 유망주로 주목받으며 스포츠 매거진에서 단독 인터뷰와 화보 촬영을 요청해 왔다.',
      choices: [
        { label: '당당한 우승 각오를 밝히며 촬영에 임한다', reward: { fatigue: 6, mood: 14, money: 350 } },
        { label: '짧게 서면 인터뷰만 진행하고 훈련에 집중한다', reward: { xp: { contact: 18, control: 18 }, fatigue: 2, mood: 6, money: 150 } }
      ]
    },
    {
      id: 'sponsor_gear',
      title: '스포츠 브랜드 후원 제의',
      role: 'both',
      category: 'scout',
      text: '국내 스포츠 용품사에서 최신형 배트와 글러브 후원을 제안했다. 계약금도 쏠쏠하다.',
      choices: [
        { label: '후원 계약을 맺고 맞춤형 장비를 지급받는다', reward: { xp: { contact: 14, field: 14, stuff: 14 }, money: 400, mood: 10 } },
        { label: '테스트용 장비로 바로 실전 감각을 점검한다', reward: { xp: { power: 20, arm: 16, velo: 20 }, fatigue: 6, mood: 8, money: 200 } }
      ]
    },

    // --- 특훈 & 전설 (5종) ---
    {
      id: 'secret_pitch_lab',
      title: '비밀 투구 연구소 초대',
      role: 'pitcher',
      category: 'training',
      text: '전설의 은퇴 투수가 운영하는 초고속 카메라 투구 연구소에서 특별 초청장이 도착했다.',
      choices: [
        { label: '밤늦도록 회전축을 교정해 전설의 마구를 연마한다', reward: { xp: { velo: 24, stuff: 28 }, fatigue: 15, mood: 12, skill: 'mp_thunder_nova' } },
        { label: '제구 안정 데이터만 정밀 분석해 돌아온다', reward: { xp: { control: 32, stamina: 16 }, fatigue: 6, mood: 8 } },
        { label: '체력 회복 프로그램만 가볍게 체험한다', reward: { fatigue: -14, mood: 8 } }
      ]
    },
    {
      id: 'legend_clinic',
      title: '전설의 타격왕 클리닉',
      role: 'batter',
      category: 'training',
      text: '리그 통산 최다 안타 기록을 보유한 전설의 타격왕이 단 하루 특별 클리닉을 열었다.',
      choices: [
        { label: '손바닥이 까지도록 스윙해 비전의 타법을 전수받는다', reward: { xp: { contact: 26, power: 26 }, fatigue: 15, mood: 12, skill: 'sb_tempest_sniper' } },
        { label: '투수별 노림수와 선구안 비법을 집중 학습한다', reward: { xp: { eye: 34, contact: 16 }, fatigue: 5, mood: 10 } },
        { label: '사인을 받고 가볍게 몸을 풀며 영감을 얻는다', reward: { fatigue: -10, mood: 12 } }
      ]
    },
    {
      id: 'midnight_cage',
      title: '한밤중의 실내 연습장',
      role: 'both',
      category: 'training',
      text: '모두가 퇴근한 밤 10시, 불 꺼진 실내 연습장이 유독 끌린다. 오늘 밤 조금만 더 땀을 흘려 볼까?',
      choices: [
        { label: '조명을 켜고 집중적으로 약점을 보완한다', reward: { xp: { contact: 26, power: 18, control: 26, stuff: 18 }, fatigue: 14, mood: 6 } },
        { label: '가볍게 스트레칭만 하고 일찍 잠자리에 든다', reward: { fatigue: -16, mood: 8 } }
      ]
    },
    {
      id: 'hill_sprint',
      title: '새벽 언덕 질주 특훈',
      role: 'both',
      category: 'training',
      text: '체력 코치가 새벽 안개가 깔린 공원 언덕에서 하체 강화 러닝 특훈을 소집했다.',
      choices: [
        { label: '선두로 언덕을 10회 왕복 완주한다', reward: { xp: { speed: 30, stamina: 34 }, fatigue: 15, mood: 10 } },
        { label: '자기 페이스대로 호흡을 맞추며 완주한다', reward: { xp: { speed: 18, stamina: 20 }, fatigue: 7, mood: 6 } }
      ]
    },
    {
      id: 'rainy_indoor',
      title: '장대비 내리는 휴일',
      role: 'both',
      category: 'training',
      text: '밖에는 억수 같은 비가 쏟아져 야외 훈련이 취소되었다. 뜻밖의 자유 시간을 어떻게 보낼까?',
      choices: [
        { label: '실내에서 동체 시력과 반응속도 훈련을 한다', reward: { xp: { eye: 26, field: 16, control: 22 }, fatigue: 4, mood: 6 } },
        { label: '따뜻한 반신욕과 낮잠으로 피로를 말끔히 씻는다', reward: { fatigue: -22, mood: 12 } }
      ]
    },

    // --- 팀 동료 & 일상 (4종) ---
    {
      id: 'teammate_dinner',
      title: '팀 동료들과의 회식 자리',
      role: 'both',
      category: 'team',
      text: '베테랑 선배가 선수단을 모아 보양식을 쏘겠다고 한다. 화기애애한 분위기가 이어진다.',
      choices: [
        { label: '베테랑 선배 옆에 앉아 프로의 비결을 듣는다', reward: { xp: { eye: 18, control: 18, stamina: 14 }, fatigue: -8, mood: 12 } },
        { label: '동기들과 실컷 웃고 먹으며 스트레스를 푼다', reward: { fatigue: -15, mood: 16 } }
      ]
    },
    {
      id: 'custom_equipment',
      title: '장인의 커스텀 장비 상점',
      role: 'both',
      category: 'life',
      text: '구장 근처 유명 장비 장인이 내 손에 딱 맞는 맞춤형 배트·글러브를 제작해 주겠다고 한다.',
      choices: [
        { label: '비용을 투자해 최고급 맞춤 장비를 맞춘다', reward: { xp: { contact: 24, power: 20, control: 24, stuff: 20 }, money: -250, mood: 12 } },
        { label: '기존 장비만 정성껏 손질해 달라고 부탁한다', reward: { xp: { field: 14, control: 14 }, money: -50, mood: 6 } },
        { label: '구경만 하고 다음을 기약한다', reward: { mood: 2 } }
      ]
    },
    {
      id: 'nutrition_plan',
      title: '구단 영양사의 특별 식단',
      role: 'both',
      category: 'life',
      text: '구단 영양사가 체성분 검사 결과를 들고 와 맞춤형 벌크업·회복 식단을 제안했다.',
      choices: [
        { label: '근력 강화용 고단백 벌크업 식단을 따른다', reward: { xp: { power: 22, velo: 22, stamina: 14 }, fatigue: -6, mood: 6 } },
        { label: '피로 회복과 민첩성 중심 식단을 선택한다', reward: { xp: { speed: 18, stamina: 18 }, fatigue: -16, mood: 8 } }
      ]
    },
    {
      id: 'veteran_secret',
      title: '은퇴 앞둔 베테랑의 선물',
      role: 'both',
      category: 'team',
      text: '팀의 최고참 선배가 낡은 야구 노트를 건네며 "상대 타자와 투수의 습관을 적어 둔 보물"이라고 웃었다.',
      choices: [
        { label: '노트를 밤새 정독해 경기 운영 감각을 흡수한다', reward: { xp: { eye: 28, contact: 16, control: 28, stuff: 16 }, fatigue: 6, mood: 12 } },
        { label: '감사 인사를 전하고 선배와 캐치볼을 나눈다', reward: { xp: { arm: 20, control: 20 }, fatigue: -4, mood: 14 } }
      ]
    }
  ];

  // ===========================================================================
  // 2. 육성 훈련 9종 (기획서 3절: 타격/파워/주루/선구/구속/제구/변화구/체력/휴식)
  // ===========================================================================
  g.DATA.trainings = [
    {
      id: 'bat',
      name: '타격 훈련',
      role: 'batter',
      xp: { contact: 32, eye: 8 },
      fatigue: 12,
      desc: '티배팅과 라이브 배팅으로 정확한 배트 중심 타격 감각을 기른다.'
    },
    {
      id: 'power',
      name: '파워 훈련',
      role: 'batter',
      xp: { power: 34, arm: 6 },
      fatigue: 15,
      desc: '웨이트 트레이닝과 풀스윙 훈련으로 담장을 넘기는 장타력을 키운다.'
    },
    {
      id: 'speed',
      name: '주루·수비 훈련',
      role: 'batter',
      xp: { speed: 28, field: 16 },
      fatigue: 13,
      desc: '단거리 대시와 펑고 훈련으로 주력과 수비 범위를 끌어올린다.'
    },
    {
      id: 'eye',
      name: '선구안 훈련',
      role: 'batter',
      xp: { eye: 32, contact: 10 },
      fatigue: 9,
      desc: '변화구 판별 훈련으로 스트라이크와 볼을 정확히 골라내는 눈을 기른다.'
    },
    {
      id: 'velo',
      name: '구속 훈련',
      role: 'pitcher',
      xp: { velo: 30, stuff: 12 },
      fatigue: 16,
      desc: '하체 추진력과 롱토스로 최고 구속과 직구의 위력을 끌어올린다.'
    },
    {
      id: 'control',
      name: '제구 훈련',
      role: 'pitcher',
      xp: { control: 34, stuff: 6 },
      fatigue: 11,
      desc: '코너워크 타겟 투구로 원하는 지점에 꽂히는 제구력을 단련한다.'
    },
    {
      id: 'break',
      name: '변화구 훈련',
      role: 'pitcher',
      xp: { stuff: 34, control: 8 },
      fatigue: 13,
      desc: '손목 각도와 회전축을 교정해 변화구의 낙차와 예리함을 극대화한다.'
    },
    {
      id: 'stamina',
      name: '체력 훈련',
      role: 'both',
      xp: { stamina: 32, speed: 10, field: 12 },
      fatigue: 14,
      desc: '인터벌 러닝과 코어 단련으로 경기 끝까지 지치지 않는 체력을 만든다.'
    },
    {
      id: 'rest',
      name: '휴식 및 회복',
      role: 'both',
      xp: {},
      fatigue: -30,
      mood: 10,
      desc: '충분한 수면과 마사지로 피로를 풀고 컨디션을 최상으로 되돌린다.'
    }
  ];

  // ===========================================================================
  // 3. 감독 작전 카드 (8종)
  // ===========================================================================
  g.DATA.managerCards = [
    {
      id: 'comeback_roar',
      name: '역전의 함성',
      desc: '이번 이닝 팀 전체 타자의 컨택 +15, 파워 +10 상승',
      effect: { when: 'active', scope: 'team_bat', duration: 1, contact: 15, power: 10 }
    },
    {
      id: 'shutout_will',
      name: '완봉 의지',
      desc: '등판 투수의 피로도를 25 회복하고 이번 이닝 제구 +12, 체력 +15',
      effect: { when: 'active', scope: 'pitcher', duration: 1, fatigueRecover: 25, control: 12, stamina: 15 }
    },
    {
      id: 'all_out_swing',
      name: '전원 강공 지시',
      desc: '이번 이닝 팀 전체 타자의 파워 +20, 장타 확률 대폭 상승',
      effect: { when: 'active', scope: 'team_bat', duration: 1, power: 20, xbhBonus: 25 }
    },
    {
      id: 'speed_storm',
      name: '기동력 폭풍',
      desc: '이번 이닝 팀 전체 주루 +22, 도루 및 내야안타 확률 상승',
      effect: { when: 'active', scope: 'team_bat', duration: 1, speed: 22, infieldHitBonus: 20 }
    },
    {
      id: 'iron_defense',
      name: '철벽 수비진',
      desc: '이번 이닝 팀 전체 수비 +20, 송구 +15로 실책과 장타를 억제',
      effect: { when: 'active', scope: 'team_field', duration: 1, field: 20, arm: 15 }
    },
    {
      id: 'ace_awakening',
      name: '에이스 각성',
      desc: '이번 이닝 등판 투수의 구속 +6, 구위 +18, 탈삼진 확률 대폭 상승',
      effect: { when: 'active', scope: 'pitcher', duration: 1, velo: 6, stuff: 18, whiffBonus: 25 }
    },
    {
      id: 'patient_eye',
      name: '참을성의 미학',
      desc: '이번 이닝 팀 전체 타자의 선구 +20, 컨택 +10으로 출루율 극대화',
      effect: { when: 'active', scope: 'team_bat', duration: 1, eye: 20, contact: 10 }
    },
    {
      id: 'miracle_ninth',
      name: '9회의 기적',
      desc: '이번 이닝 팀 전체 타격·투구 핵심 능력치 +14 상승',
      effect: { when: 'active', scope: 'team_all', duration: 1, contact: 14, power: 14, control: 14, stuff: 14 }
    }
  ];

  // ===========================================================================
  // 4. 레벨 1~30 필요 경험치 표
  // ===========================================================================
  g.DATA.levels = [
    { level: 1,  xp: 0,    nextXp: 60,  statPoints: 0 },
    { level: 2,  xp: 60,   nextXp: 70,  statPoints: 3 },
    { level: 3,  xp: 130,  nextXp: 80,  statPoints: 3 },
    { level: 4,  xp: 210,  nextXp: 90,  statPoints: 3 },
    { level: 5,  xp: 300,  nextXp: 100, statPoints: 4 },
    { level: 6,  xp: 400,  nextXp: 110, statPoints: 3 },
    { level: 7,  xp: 510,  nextXp: 120, statPoints: 3 },
    { level: 8,  xp: 630,  nextXp: 130, statPoints: 3 },
    { level: 9,  xp: 760,  nextXp: 140, statPoints: 3 },
    { level: 10, xp: 900,  nextXp: 150, statPoints: 5 },
    { level: 11, xp: 1050, nextXp: 160, statPoints: 3 },
    { level: 12, xp: 1210, nextXp: 170, statPoints: 3 },
    { level: 13, xp: 1380, nextXp: 180, statPoints: 3 },
    { level: 14, xp: 1560, nextXp: 190, statPoints: 3 },
    { level: 15, xp: 1750, nextXp: 200, statPoints: 5 },
    { level: 16, xp: 1950, nextXp: 220, statPoints: 4 },
    { level: 17, xp: 2170, nextXp: 240, statPoints: 4 },
    { level: 18, xp: 2410, nextXp: 260, statPoints: 4 },
    { level: 19, xp: 2670, nextXp: 280, statPoints: 4 },
    { level: 20, xp: 2950, nextXp: 320, statPoints: 6 },
    { level: 21, xp: 3270, nextXp: 350, statPoints: 4 },
    { level: 22, xp: 3620, nextXp: 380, statPoints: 4 },
    { level: 23, xp: 4000, nextXp: 420, statPoints: 4 },
    { level: 24, xp: 4420, nextXp: 460, statPoints: 4 },
    { level: 25, xp: 4880, nextXp: 500, statPoints: 6 },
    { level: 26, xp: 5380, nextXp: 550, statPoints: 5 },
    { level: 27, xp: 5930, nextXp: 600, statPoints: 5 },
    { level: 28, xp: 6530, nextXp: 660, statPoints: 5 },
    { level: 29, xp: 7190, nextXp: 730, statPoints: 5 },
    { level: 30, xp: 7920, nextXp: 0,   statPoints: 8 }
  ];
})(typeof window !== 'undefined' ? window : globalThis);
