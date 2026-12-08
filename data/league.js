(function(g) {
  g.DATA = g.DATA || {};

  g.DATA.league = {
    name: '코리아 마구 리그',
    seasonGames: {
      options: [18, 36, 72],
      default: 36
    },
    postseason: [
      { id: 'wc',   name: '와일드카드 결정전', seeds: [4, 5], bestOf: 2, advantage: { seed: 4, wins: 1 } },
      { id: 'semi', name: '준플레이오프',      bestOf: 5 },
      { id: 'po',   name: '플레이오프',        bestOf: 5 },
      { id: 'ks',   name: '한국시리즈',        bestOf: 7 }
    ],
    awards: ['MVP', '신인왕', '골든글러브', '한국시리즈 MVP']
  };
})(typeof window !== 'undefined' ? window : globalThis);
