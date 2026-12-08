(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.PitchProfiles = factory();
})(globalThis, function () {
  'use strict';
  return {
    FB: { name: '포심', speed: 1.00, breakX: .02, breakY: -.10, onset: .15, difficulty: .07, spin: 19 },
    FT: { name: '투심', speed: .98, breakX: -.35, breakY: .13, onset: .28, difficulty: .17, spin: -15 },
    SI: { name: '싱커', speed: .97, breakX: -.33, breakY: .37, onset: .38, difficulty: .24, spin: -16 },
    CT: { name: '커터', speed: .98, breakX: .28, breakY: .05, onset: .58, difficulty: .20, spin: 17 },
    SL: { name: '슬라이더', speed: .95, breakX: .43, breakY: .17, onset: .48, difficulty: .37, spin: 24 },
    SW: { name: '스위퍼', speed: .92, breakX: .66, breakY: .10, onset: .32, difficulty: .52, spin: 21 },
    CB: { name: '커브', speed: .89, breakX: .21, breakY: .66, onset: .18, difficulty: .61, spin: -19 },
    KC: { name: '너클커브', speed: .91, breakX: .12, breakY: .73, onset: .43, difficulty: .66, spin: -27 },
    CH: { name: '체인지업', speed: .88, breakX: -.24, breakY: .31, onset: .27, difficulty: .31, spin: -10 },
    SP: { name: '스플리터', speed: .95, breakX: -.13, breakY: .54, onset: .63, difficulty: .46, spin: -7 },
    FK: { name: '포크', speed: .93, breakX: .04, breakY: .75, onset: .68, difficulty: .72, spin: -4 },
    KN: { name: '너클볼', speed: .86, breakX: .21, breakY: .21, onset: .24, difficulty: .88, spin: 1 }
  };
});
