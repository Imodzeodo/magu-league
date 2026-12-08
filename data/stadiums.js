(function (g) {
  'use strict';

  g.DATA = g.DATA || {};

  function clamp(v, lo, hi) {
    return Math.max(lo, Math.min(hi, v));
  }

  // Compute park home-run factor (0.90 ~ 1.10) from asymmetric fence dimensions (m) and wall height (m).
  // Baseline calibrated so the 10 league home parks average ~1.000.
  function computeHrFactor(fence, wallH) {
    const weighted =
      fence.lf * 0.16 +
      fence.lcf * 0.22 +
      fence.cf * 0.24 +
      fence.rcf * 0.22 +
      fence.rf * 0.16;
    const raw = 1 + (111.0 - weighted) * 0.0115 - (wallH - 3.2) * 0.016;
    return Math.round(clamp(raw, 0.90, 1.10) * 1000) / 1000;
  }

  const RAW_STADIUMS = [
    {
      id: 'star',
      teamId: 'star',
      name: '유니콘 돔',
      city: '서울',
      desc: '거대한 천장 링과 쌍둥이 전광판이 빛나는 전천후 돔 구장',
      fence: { lf: 100, lcf: 114, cf: 121, rcf: 114, rf: 100 },
      wallH: 3.4,
      palette: {
        standA: '#35205e',
        standB: '#5c3499',
        roof: '#271746',
        grassA: '#30a668',
        grassB: '#258f57',
        mowPattern: 'checker',
        dirt: '#ba7d54',
        wall: '#45247a',
        wallTrim: '#f472b6'
      },
      landmark: 'dome_ring',
      roof: 'dome',
      capacity: 22000
    },
    {
      id: 'knight',
      teamId: 'knight',
      name: '나이츠 시타델',
      city: '서울',
      desc: '외야 성곽과 쌍둥이 망루가 위용을 뽐내는 명문 구장',
      fence: { lf: 102, lcf: 118, cf: 124, rcf: 115, rf: 101 },
      wallH: 3.3,
      palette: {
        standA: '#1a3266',
        standB: '#2f4f8f',
        roof: '#cbd5e1',
        grassA: '#389949',
        grassB: '#2c7f3d',
        mowPattern: 'stripe',
        dirt: '#bf7f4f',
        wall: '#1e3a8a',
        wallTrim: '#f8fafc'
      },
      landmark: 'castle_wall',
      roof: 'partial',
      capacity: 26500
    },
    {
      id: 'wolf',
      teamId: 'wolf',
      name: '울브스 포레스트 파크',
      city: '서울',
      desc: '깊은 외야 너머 울창한 침엽수림이 감싸는 투수 친화 구장',
      fence: { lf: 105, lcf: 120, cf: 125, rcf: 119, rf: 104 },
      wallH: 3.8,
      palette: {
        standA: '#4a1528',
        standB: '#7a203e',
        roof: '#475569',
        grassA: '#2d874a',
        grassB: '#216e3b',
        mowPattern: 'fan',
        dirt: '#a86b49',
        wall: '#6d1330',
        wallTrim: '#cbd5e1'
      },
      landmark: 'forest_silhouette',
      roof: 'open',
      capacity: 24000
    },
    {
      id: 'gull',
      teamId: 'gull',
      name: '시걸스 하버 필드',
      city: '인천',
      desc: '낮은 외야 관중석과 항구 등대가 바닷바람을 맞이하는 타자 친화 구장',
      fence: { lf: 96, lcf: 107, cf: 116, rcf: 107, rf: 95 },
      wallH: 2.3,
      palette: {
        standA: '#0f5c57',
        standB: '#16857d',
        roof: '#e2e8f0',
        grassA: '#3ea65b',
        grassB: '#318c4c',
        mowPattern: 'stripe',
        dirt: '#cc905d',
        wall: '#0d7a72',
        wallTrim: '#fef08a'
      },
      landmark: 'lighthouse',
      roof: 'open',
      capacity: 23000
    },
    {
      id: 'rocket',
      teamId: 'rocket',
      name: '로켓츠 런치 패드',
      city: '수원',
      desc: '외야 발사대 위 거대 로켓 조형물이 홈런을 반기는 화력 구장',
      fence: { lf: 97, lcf: 108, cf: 117, rcf: 108, rf: 96 },
      wallH: 2.4,
      palette: {
        standA: '#242429',
        standB: '#3f3f46',
        roof: '#dc2626',
        grassA: '#3aa34e',
        grassB: '#2d883f',
        mowPattern: 'checker',
        dirt: '#ba754d',
        wall: '#1b1b20',
        wallTrim: '#ef4444'
      },
      landmark: 'rocket_tower',
      roof: 'partial',
      capacity: 21000
    },
    {
      id: 'thunder',
      teamId: 'thunder',
      name: '호크스 스카이 아레나',
      city: '대전',
      desc: '우뚝 솟은 좌측 담장 「호크 월」이 장타를 가로막는 개성파 구장',
      fence: { lf: 95, lcf: 113, cf: 123, rcf: 120, rf: 108 },
      wallH: 5.8,
      palette: {
        standA: '#1d283a',
        standB: '#334155',
        roof: '#eab308',
        grassA: '#3c9847',
        grassB: '#2f803b',
        mowPattern: 'stripe',
        dirt: '#c4834b',
        wall: '#1e3248',
        wallTrim: '#facc15'
      },
      landmark: 'hawk_wall',
      roof: 'open',
      capacity: 20500
    },
    {
      id: 'forest',
      teamId: 'forest',
      name: '그리즐리즈 헥사 파크',
      city: '대구',
      desc: '독특한 육각형 지붕과 각진 외야 라인이 어우러진 구장',
      fence: { lf: 99, lcf: 110, cf: 120, rcf: 110, rf: 99 },
      wallH: 3.1,
      palette: {
        standA: '#1b4d2e',
        standB: '#296e43',
        roof: '#854d0e',
        grassA: '#3ea84d',
        grassB: '#2f8d3d',
        mowPattern: 'fan',
        dirt: '#b67546',
        wall: '#155e31',
        wallTrim: '#f59e0b'
      },
      landmark: 'hex_roof',
      roof: 'partial',
      capacity: 24500
    },
    {
      id: 'flame',
      teamId: 'flame',
      name: '피닉스 플레임 필드',
      city: '광주',
      desc: '불꽃 형상 조명탑과 짧은 우측 담장이 열기를 더하는 구장',
      fence: { lf: 103, lcf: 112, cf: 118, rcf: 106, rf: 95 },
      wallH: 2.5,
      palette: {
        standA: '#782118',
        standB: '#b83222',
        roof: '#f59e0b',
        grassA: '#43a349',
        grassB: '#34893c',
        mowPattern: 'checker',
        dirt: '#c77a48',
        wall: '#9c2317',
        wallTrim: '#ffd23f'
      },
      landmark: 'flame_towers',
      roof: 'open',
      capacity: 22500
    },
    {
      id: 'wave',
      teamId: 'wave',
      name: '샤크스 마린 스타디움',
      city: '부산',
      desc: '외야 담장 너머 푸른 바다와 갈매기가 펼쳐지는 해안 구장',
      fence: { lf: 102, lcf: 117, cf: 124, rcf: 118, rf: 104 },
      wallH: 3.6,
      palette: {
        standA: '#0c4a6e',
        standB: '#0369a1',
        roof: '#38bdf8',
        grassA: '#369e59',
        grassB: '#288249',
        mowPattern: 'fan',
        dirt: '#c68c58',
        wall: '#075985',
        wallTrim: '#67e8f9'
      },
      landmark: 'ocean_gulls',
      roof: 'open',
      capacity: 27000
    },
    {
      id: 'iron',
      teamId: 'iron',
      name: '골렘즈 기어 파크',
      city: '창원',
      desc: '맞물려 돌아가는 톱니바퀴 전광판과 철골 지붕이 상징인 구장',
      fence: { lf: 106, lcf: 115, cf: 121, rcf: 111, rf: 97 },
      wallH: 3.2,
      palette: {
        standA: '#334155',
        standB: '#475569',
        roof: '#64748b',
        grassA: '#389650',
        grassB: '#2a7c41',
        mowPattern: 'stripe',
        dirt: '#b0724c',
        wall: '#2c394b',
        wallTrim: '#f97316'
      },
      landmark: 'gear_board',
      roof: 'partial',
      capacity: 21500
    },
    {
      id: 'allstar',
      teamId: null,
      name: '마구 스타디움',
      city: '올스타',
      desc: '별 장식 아치가 외야를 수놓는 리그 대표 중립·올스타 구장',
      fence: { lf: 100, lcf: 113, cf: 122, rcf: 113, rf: 100 },
      wallH: 3.2,
      palette: {
        standA: '#1d2b5c',
        standB: '#364b96',
        roof: '#f59e0b',
        grassA: '#3ca853',
        grassB: '#2d8e44',
        mowPattern: 'fan',
        dirt: '#c2834e',
        wall: '#1d3269',
        wallTrim: '#fbbf24'
      },
      landmark: 'star_arch',
      roof: 'partial',
      capacity: 30000
    }
  ];

  const stadiums = RAW_STADIUMS.map(s => Object.assign({}, s, {
    hrFactor: computeHrFactor(s.fence, s.wallH)
  }));

  g.DATA.stadiums = stadiums;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = stadiums;
    module.exports.computeHrFactor = computeHrFactor;
  }
})(typeof window !== 'undefined' ? window : globalThis);
