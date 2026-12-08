(() => {
  'use strict';
  const ink = '#363750';
  const paper = '#fff6e6';
  const keyColor = '#00C2C7';
  const teams = [
    { name: '웨이브', main: keyColor, shade: '#087c91', light: '#a1f7dc' },
    { name: '코멧', main: '#ff805a', shade: '#c24853', light: '#ffd3a1' },
    { name: '오빗', main: '#9a78f3', shade: '#603bb3', light: '#e0cdff' }
  ];
  const faces = [
    { name: '하루', skin: '#ffc580', blush: '#ef956e', hair: '#33314c', style: 0 },
    { name: '모아', skin: '#eaa66e', blush: '#ce795d', hair: '#693836', style: 1 },
    { name: '루리', skin: '#ffdbab', blush: '#f5a19a', hair: '#785432', style: 2 }
  ];
  const mix = (a, b, t) => a + (b - a) * t;
  const cap = (n, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, n));
  const P = (x, y) => [x, y];

  // [hips x,y; shoulders x,y; lead knee+foot; rear knee+foot; grip x,y; bat degrees].
  const batting = {
    idle: [
      [0,-28,0,-56, 14,-16,15,-3,-12,-17,-15,-3, -16,-39,-128],
      [0,-27,-1,-55,14,-16,15,-3,-12,-17,-15,-3, -17,-38,-125],
      [-1,-29,-2,-57,13,-17,15,-3,-12,-18,-15,-3, -17,-40,-130]
    ],
    swing: [
      [0,-28,0,-56, 14,-16,15,-3,-12,-17,-15,-3, -16,-39,-128],
      [-5,-28,-8,-55,10,-17,18,-6,-15,-16,-15,-3, -13,-42,-146],
      [-3,-29,-5,-56,16,-18,24,-3,-15,-17,-15,-3, 10,-48,-172],
      [4,-28,7,-54,20,-17,24,-3,-8,-17,-14,-5, 23,-43,0],
      [11,-28,17,-54,20,-18,24,-3,-1,-18,-10,-7, 32,-44,41],
      [12,-31,15,-56,20,-18,24,-3,2,-20,-8,-8, 28,-53,102],
      [11,-31,12,-58,20,-18,24,-3,3,-20,-8,-8, 19,-61,165],
      [9,-29,10,-56,20,-17,24,-3,0,-17,-8,-4, 15,-58,181]
    ],
    bunt: [
      [0,-28,0,-56,14,-16,15,-3,-12,-17,-15,-3, -16,-39,-128],
      [0,-28,4,-55,15,-16,18,-3,-14,-17,-17,-3, 22,-56,-55],
      [3,-26,6,-51,19,-12,24,-3,-12,-15,-19,-3, 24,-46,-24],
      [3,-24,7,-48,21,-13,25,-3,-12,-13,-19,-3, 24,-40,-4],
      [2,-24,5,-47,21,-13,25,-3,-12,-13,-19,-3, 22,-39,-1],
      [3,-25,5,-50,19,-14,23,-3,-12,-14,-18,-3, 21,-42,-10],
      [1,-27,3,-53,16,-16,19,-3,-12,-16,-17,-3, 18,-49,-53],
      [0,-28,0,-56,14,-16,15,-3,-12,-17,-15,-3, -16,-39,-128]
    ]
  };
  batting.miss = batting.swing.map((row, i) => i < 4 ? row : row.map((v, j) =>
    v + ([0, 2, 12].includes(j) ? (i - 3) * 2.5 : j === 13 ? (i - 3) * 3.5 :
      j === 14 ? (i - 3) * 8 : j === 3 ? 5 : 0)));

  // Same body channels, followed by throwing hand x,y and glove x,y.
  const run = [
    [1,-30,7,-57,17,-22,29,-7,-9,-18,-24,-12, -10,-40,24,-48],
    [2,-30,8,-57,23,-17,30,-3,-11,-23,-20,-16, -7,-41,23,-43],
    [3,-27,9,-54,16,-13,21,-3,-5,-20,-15,-17, 2,-44,19,-43],
    [3,-27,10,-54,8,-13,8,-4,8,-20,-4,-18, 11,-46,12,-44],
    [1,-30,7,-57,-9,-18,-24,-12,17,-22,29,-7, 24,-48,-10,-40],
    [2,-30,8,-57,-11,-23,-20,-16,23,-17,30,-3, 23,-43,-7,-41],
    [3,-27,9,-54,-5,-20,-15,-17,16,-13,21,-3, 19,-43,2,-44],
    [3,-27,10,-54,8,-20,-4,-18,8,-13,8,-4, 12,-44,11,-46]
  ];
  const set = [0,-28,0,-55,12,-17,13,-3,-12,-17,-14,-3, 12,-34,17,-37];
  const overhand = [
    set,
    [-2,-31,0,-57,15,-25,11,-15,-9,-17,-11,-3, 12,-55,14,-56],
    [-6,-30,-5,-56,17,-32,15,-23,-12,-17,-14,-3, -14,-52,23,-58],
    [-8,-28,-6,-53,14,-23,22,-13,-17,-17,-18,-3, -26,-72,29,-58],
    [1,-29,8,-52,22,-18,31,-3,-14,-18,-23,-4, -26,-92,26,-50],
    [10,-29,20,-53,24,-17,31,-3,-6,-21,-20,-10, 48,-71,21,-41],
    [13,-31,28,-48,24,-17,31,-3,0,-27,-15,-17, 36,-30,20,-42],
    [8,-29,16,-53,21,-17,27,-3,1,-21,-9,-9, 18,-36,11,-42]
  ];
  const catchFrames = [
    set,
    [1,-29,5,-56,15,-16,19,-3,-12,-17,-17,-3, 15,-54,21,-61],
    [3,-30,8,-57,16,-17,20,-3,-12,-18,-17,-3, 20,-63,39,-66],
    [2,-30,7,-57,16,-17,20,-3,-12,-18,-17,-3, 23,-71,47,-76],
    [0,-28,4,-54,16,-16,20,-3,-13,-17,-17,-3, 19,-64,40,-64],
    [-1,-26,1,-52,16,-15,20,-3,-13,-16,-17,-3, 14,-56,18,-61],
    [0,-27,1,-54,14,-16,17,-3,-13,-17,-16,-3, 12,-52,16,-54],
    set
  ];
  const poses = {
    idle: batting.idle, swing: batting.swing, miss: batting.miss, bunt: batting.bunt,
    run, set: [set, set.map((v, i) => [1,3,13,15].includes(i) ? v + 1.5 : v), set],
    pitch: overhand, chase: run, catch: catchFrames,
    throw: [set, overhand[2], overhand[3], overhand[4], overhand[5], overhand[6], overhand[7], set]
  };
  const moves = [
    ['idle','타자 대기','bat'], ['swing','스윙','bat'], ['miss','헛스윙','bat'], ['bunt','번트','bat'],
    ['run','1루 질주','run'], ['set','투수 세트','pitch'], ['pitch','오버핸드 투구','pitch'],
    ['chase','야수 달리기','field'], ['catch','포구','field'], ['throw','송구','field']
  ];
  const duration = { idle: 1.3, swing: .59, miss: .65, bunt: .66, run: .53, set: 1.1,
    pitch: .79, chase: .53, catch: .43, throw: .46, runnerReady: 1.1 };
  const loop = new Set(['idle', 'set', 'run', 'chase', 'runnerReady']);

  function sampleFrames(frames, t) {
    const f = cap(t) * (frames.length - 1);
    const a = frames[Math.floor(f)];
    const b = frames[Math.ceil(f)];
    return a.map((value, i) => mix(value, b[i], f % 1));
  }
  for (const move of ['idle','set']) {
    const frames = poses[move];
    poses[move] = Array.from({ length:8 }, (_,i) => sampleFrames(frames,
      move === 'idle' ? 1 - Math.abs(2*i/7-1) : i/7));
  }
  const sample = (move,t) => sampleFrames(poses[move],t);
  poses.runnerReady = [
    [0,-28,0,-55,12,-17,13,-3,-12,-17,-14,-3, 16,-34,-13,-36],
    [0,-27,1,-54,12,-16,13,-3,-12,-17,-14,-3, 17,-33,-13,-35],
    [0,-28,0,-55,12,-17,13,-3,-12,-17,-14,-3, 16,-34,-13,-36]
  ];

  const raised = [0,-26,0,-50,11,-15,13,-3,-11,-15,-13,-3, 24,-76,-24,-76];
  const palm = [0,-26,4,-51,11,-16,15,-3,-9,-16,-14,-3, 34,-79,-11,-37];
  const slide = [-9,-12,-25,-30,14,-9,32,-4,4,-16,20,-7, -10,-47,-37,-17];
  const fist = [0,-26,0,-51,12,-16,14,-3,-12,-16,-13,-3, 27,-58,-20,-29];
  Object.assign(poses,{
    cheer:[raised,raised.map((v,i) => [13,15].includes(i) ? v - 6 : v),raised],
    highFive:[palm,palm.map((v,i) => i === 12 ? v + 7 : i === 13 ? v - 4 : v),palm],
    slide:[run[1],slide,slide,slide],
    fist:[set,fist,fist],
    thumb:[set,fist,fist]
  });
  for (const [name,label,role] of [
    ['slide','슬라이딩','run'],['cheer','안타 세리머니','run'],['highFive','점프 하이파이브','run'],
    ['fist','삼진 세리머니','pitch'],['thumb','아웃 엄지척','field']
  ]) {
    const frames = poses[name];
    poses[name] = Array.from({length:8},(_,i) => sampleFrames(frames,i/7));
    moves.push([name,label,role]);
    duration[name] = .65;
  }

  const signal = (right, up, left, down) => [...set.slice(0, 12), right, up, left, down];
  poses.umpireSafe = [signal(11, -50, -11, -50), signal(41, -55, -41, -55)];
  poses.umpireOut = [set, signal(33, -88, -18, -36), signal(32, -66, -18, -36)];

  function batRig(move, row, offset = P(0, 0), contact = null, chest = 0) {
    const grip = P(row[12] + offset[0], row[13] + offset[1]);
    let angle = row[14] * Math.PI / 180;
    if (contact) angle = Math.atan2(contact[1] - grip[1], contact[0] - grip[0]);
    const axis = P(Math.cos(angle), Math.sin(angle));
    if (contact) {
      grip[0] = contact[0] - axis[0] * 51;
      grip[1] = contact[1] - axis[1] * 51;
      angle = Math.atan2(axis[1], axis[0]);
    }
    const at = n => P(grip[0] + axis[0] * n, grip[1] + axis[1] * n);
    const spread = move === 'bunt' ? mix(7, 25, chest) : 7;
    return { at, angle, hands: [at(0), at(spread)], barrel: at(51) };
  }

  function ellipse(c, x, y, rx, ry, fill, stroke, weight = 2.5, turn = 0) {
    c.beginPath();
    c.ellipse(x, y, rx, ry, turn, 0, Math.PI * 2);
    c.fillStyle = fill;
    c.fill();
    if (stroke) {
      c.strokeStyle = stroke;
      c.lineWidth = weight;
      c.stroke();
    }
  }

  function shape(c, d, fill, stroke = ink, weight = 2.6) {
    const path = typeof d === 'string' ? new Path2D(d) : d;
    c.fillStyle = fill;
    c.fill(path);
    if (stroke) {
      c.strokeStyle = stroke;
      c.lineWidth = weight;
      c.stroke(path);
    }
  }

  function line(c, points, color, weight) {
    c.beginPath();
    c.moveTo(...points[0]);
    points.slice(1).forEach(p => c.lineTo(...p));
    c.strokeStyle = color;
    c.lineWidth = weight;
    c.stroke();
  }

  function limb(c, points, fill, width) {
    line(c, points, ink, width + 4.5);
    line(c, points, fill, width);
  }

  function hand(c, p, fill, mitt = false) {
    const [x, y] = p;
    if (!mitt) {
      ellipse(c, x, y, 5.7, 5.3, fill, ink, 2);
      return;
    }
    c.save();
    c.translate(x, y);
    shape(c, 'M-8 5 Q-12 1 -7 -5 L-5 -9 Q-2 -12 1 -7 Q9 -9 10 -1 Q10 6 3 8 Q-3 8 -8 5Z', '#af6947', ink, 2.2);
    line(c, [P(-3,-5), P(2,-2), P(6,-4)], '#ffd1a0', 1.4);
    line(c, [P(-3,4), P(1,5), P(4,3)], '#693e42', 1.3);
    c.restore();
  }

  function arm(c, shoulder, wrist, team, skin, bend) {
    const dx = wrist[0] - shoulder[0];
    const dy = wrist[1] - shoulder[1];
    const d = Math.hypot(dx, dy) || 1;
    const curve = Math.min(12, d * .4, Math.sqrt(Math.max(4, 21 ** 2 - (d / 2) ** 2))) * bend;
    const elbow = P((shoulder[0] + wrist[0]) / 2 - dy / d * curve,
      (shoulder[1] + wrist[1]) / 2 + dx / d * curve);
    const hem = P(mix(shoulder[0], elbow[0], .74), mix(shoulder[1], elbow[1], .74));
    limb(c, [shoulder, elbow, wrist], skin, 8);
    line(c, [shoulder, hem], team.shade, 10);
    line(c, [shoulder, hem], team.main, 7.5);
  }

  function boot(c, p, team, forward) {
    c.save();
    c.translate(...p);
    c.rotate(forward);
    shape(c, 'M-8 1 Q-10 -8 -2 -7 Q3 -7 9 -4 Q16 1 10 5 Q-4 8 -8 1Z', '#30324b', ink, 2.4);
    line(c, [P(-4,1.8), P(8,1.8)], '#fff0db', 1.5);
    line(c, [P(-1,-4), P(4,-3)], team.light, 1.8);
    c.restore();
  }

  function star(c,x,y,r,fill = '#ffd46f', stroke = ink, points = 5) {
    const path = new Path2D();
    for (let i=0;i<points*2;i++) {
      const a = (i/points-.5)*Math.PI;
      const d = r*(i%2 ? .46 : 1);
      if (i) path.lineTo(x+Math.cos(a)*d,y+Math.sin(a)*d);
      else path.moveTo(x+Math.cos(a)*d,y+Math.sin(a)*d);
    }
    path.closePath();
    shape(c,path,fill,stroke,1.35);
  }

  function reaction(c,x,y,emotion) {
    c.save();
    c.translate(x,y);
    shape(c,'M-9 8 Q-17 4 -15 -6 Q-14 -16 0 -16 Q15 -16 16 -4 Q17 9 3 11 L-6 16 L-5 10Z','#fffaf1',ink,1.65);
    if (emotion === 'shock') {
      shape(c,'M0 -11 Q4 -4 6 -1 Q10 7 1 8 Q-7 9 -6 2 Q-5 -2 0 -11Z','#8cd9f5',ink,1.35);
      ellipse(c,-2,1,1.4,2.4,'#f1fcff');
    } else if (emotion === 'sad' || emotion === 'thumb') {
      line(c,[[0,-9],[-1,0]],emotion === 'sad' ? '#77759a' : '#d8686e',3.4);
      ellipse(c,-1,5,1.8,1.8,emotion === 'sad' ? '#77759a' : '#d8686e');
    } else {
      line(c,[[0,4],[0,-9],[6,-6]],'#9272c6',2.8);
      ellipse(c,-3,4,4,2.8,'#9272c6',null,0,-.22);
    }
    c.restore();
  }

  function head(c, x, y, team, f, helmet, tilt, blink, emotion, mask) {
    c.save();
    c.translate(x, y);
    c.rotate(tilt);
    c.scale(1.13,1.08);
    if (f.style === 1) {
      ellipse(c, -23, -5, 11, 14, f.hair, ink);
      ellipse(c, -26, -16, 7, 6, team.shade, ink, 2);
    }
    if (f.style === 2) ellipse(c, -21, 1, 9, 16, f.hair, ink);
    shape(c, 'M-28 -8 C-27 -22 -12 -26 4 -24 C23 -24 30 -13 30 3 C31 20 19 28 3 28 C-16 28 -31 16 -28 -8Z', f.skin);
    ellipse(c, -23, 5, 7, 8, f.skin, ink, 2);
    line(c, [P(-25,6),P(-23,3),P(-21,5)], f.blush, 1.6);
    const fringe = [
      'M-23 1 Q-27 -7 -20 -17 Q-3 -25 20 -16 L26 -6 Q18 -4 11 -10 Q10 -5 1 -4 L2 -9 Q-7 -2 -14 -3 L-15 5Z',
      'M-23 2 Q-27 -12 -17 -18 Q-3 -25 19 -17 L26 -8 Q20 -2 13 -6 Q7 -1 0 -5 Q-8 0 -15 -5 L-16 5Z',
      'M-23 2 Q-26 -13 -18 -18 Q-3 -24 21 -17 L27 -7 L19 -8 L17 -2 L10 -8 L5 -3 L-3 -7 L-6 0 L-14 -5 L-16 5Z'
    ];
    shape(c, fringe[f.style], f.hair, ink, 1.5);
    if (helmet) {
      shape(c, 'M-28 5 Q-32 -3 -28 -14 Q-27 -31 -8 -35 Q15 -41 26 -25 Q31 -20 30 -13 L-13 -9 L-15 6 Q-18 16 -25 12Z', team.main);
      shape(c, 'M-28 -9 Q-23 -15 -14 -17 L-14 -10 L-15 6 Q-18 16 -25 12 L-28 5Z', team.shade, null);
      ellipse(c, -21, 4, 3.4, 4.6, ink);
    } else {
      shape(c, 'M-28 -8 Q-32 -20 -18 -31 Q-7 -39 8 -35 Q27 -33 29 -14 L-10 -11Z', team.main);
      line(c, [P(-9,-31), P(-13,-23), P(-12,-14)], team.shade, 1.5);
    }
    shape(c, 'M-12 -12 Q9 -21 28 -17 Q39 -16 39 -12 Q33 -8 20 -9 Q8 -9 -10 -8Z', team.shade, ink, 2);
    line(c, [P(-21,-22), P(-15,-27), P(-8,-29)], team.light, 2.7);
    shape(c, 'M13 -29 L21 -24 L15 -19 L8 -24Z', paper, ink, 1.35);
    const shock = emotion === 'shock';
    const sad = emotion === 'sad';
    for (const [i,ex] of [-5,15].entries()) {
      const wink = emotion === 'wink' && i === 1;
      if (sad) line(c,[[ex-4,-3],[ex+3,-6]],f.hair,1.7);
      if (emotion === 'star') {
        star(c,ex,7,8);
      } else if (wink || blink || sad) {
        const arch = sad ? 2 : -2.9;
        line(c,[[ex-5,8],[ex,8+arch],[ex+5,8]],ink,2.3);
      } else {
        ellipse(c,ex,5.2,6.9,shock ? 9 : 8,'#fffdf6',ink,1.25);
        ellipse(c,ex+.35,5.7,shock ? 2.6 : 5.4,shock ? 4.5 : 7.2,'#393451');
        ellipse(c,ex+.8,9,shock ? 1.5 : 3.5,2.35,'#70668e');
        ellipse(c,ex-1.4,3,1.9,2.25,'#fffefa');
        ellipse(c,ex+2.1,7.4,1,1,'#fffefa');
      }
    }
    for (const x of [-15,23]) {
      ellipse(c,x,15,5.4,3.1,f.blush);
      for (const d of [-2,1]) line(c,[[x+d,16],[x+d+1,14]],'#c66f765f',1.05);
    }
    if (shock) ellipse(c,5,19,3,3.65,'#8f485d',ink,1);
    else if (sad) shape(c,'M1 22 Q5 14 10 22 Q5 20 1 22Z','#965d6f',ink,1);
    else if (emotion) {
      shape(c,'M-2 16 Q6 17 13 15 Q12 26 5 25 Q0 25 -2 16Z','#883c56',ink,1.2);
      ellipse(c,6,22,3.3,1.8,'#ff9ca9');
    } else shape(c,'M1 17 Q6 20 11 17 Q7 24 1 17Z','#a95468',ink,1.1);
    if (mask) {
      shape(c, 'M-21 -8 Q5 -17 27 -8 L23 17 Q7 32 -13 23Z', '#24405b26', '#34455c', 2.5);
      for (const y of [0, 10, 19]) line(c, [P(-16,y), P(22,y)], '#53647d', 1.6);
    }
    c.restore();
  }

  function draw(c, x, y, { move = 'idle', t = 0, scale = 1, facing = 1, team = 0, face = 0,
    batContact, groundCatch = false, heldBall = false, mitt = false, emotion, bounce = true, helmet = false,
    number, role, shadow = true, attach, marker = 'glove', geometryOnly = false, sparkles = true } = {}) {
    const palette = teams[team] || team;
    const f = faces[face];
    let row = sample(move, t);
    if (role === 'catcher') row = row.map((value, i) => [1, 3, 5, 9, 13, 15].includes(i) ? value + 12 : value);
    const [hx, hy, sx, sy, kx, ky, fx, fy, jx, jy, gx, gy, handX, handY, gloveX, gloveY] = row;
    const hasBat = Object.hasOwn(batting, move);
    const bend = move === 'catch' && groundCatch ? Math.sin(Math.PI * cap(t)) : 0;
    const shoulder = P(sx + bend * 5, sy + bend * 13);
    const far = P(shoulder[0] - 9, shoulder[1] + 6);
    const near = P(shoulder[0] + 8, shoulder[1] + 5);
    const buntSpread = move === 'bunt' ? Math.sin(Math.PI * t) ** .54 : 0;
    const running = move === 'run' || move === 'chase';
    const jumping = move === 'cheer' || move === 'highFive';
    const jumpingArc = jumping ? Math.sin(Math.PI*t) : 0;
    const squash = !bounce ? 0 : running ? Math.cos(t*Math.PI*4)*.055 :
      jumping ? .09 - .20*jumpingArc : move === 'catch' ? .12*Math.sin(t*Math.PI*2)**2 :
      move === 'swing' || move === 'miss' ? .11*Math.sin(Math.PI*cap((t-3/7)*1.75)) : 0;
    const stretchX = 1 + squash;
    const stretchY = 1 - squash;
    const hop = bounce ? jumpingArc*(move === 'highFive' ? 21 : 12) : 0;
    const target = batContact && [batContact[0]/stretchX,(batContact[1]+hop)/stretchY];
    const grip = hasBat ? batRig(move, row, P(0, 0), target, buntSpread) : null;
    const [front, back] = hasBat ? grip.hands : [P(handX,handY), P(gloveX,gloveY + bend * 69)];
    const toWorld = p => P(x + facing * scale * p[0]*stretchX, y + scale * (p[1]*stretchY-hop));

    const toe = fx > gx ? P(fx+7,fy) : P(gx+7,gy);
    if (attach) {
      const joint = toWorld(marker === 'foot' ? toe : back);
      x += attach[0] - joint[0];
      y += attach[1] - joint[1];
    }
    const anchors = { hand: toWorld(front), glove: toWorld(back), foot: toWorld(toe), barrel: grip && toWorld(grip.barrel) };
    if (geometryOnly) return anchors;

    c.save();
    if (shadow) ellipse(c, x + scale * 2, y + scale * 4, scale * 27, scale * 5.7, '#18293844');
    c.translate(x, y-scale*hop);
    c.scale(scale * facing*stretchX, scale*stretchY);
    c.lineCap = 'round';
    c.lineJoin = 'round';
    if (move === 'slide') {
      for (let i=0;i<5;i++) {
        const air = cap(t*1.5-i*.08);
        ellipse(c,-22-i*11*air, -2-i*1.9*air,4+8*air,3+5*air,'#f8ddbbab');
      }
    }
    limb(c, [P(hx-7,hy+4),P(jx,jy),P(gx,gy)], '#cdd4ed', 11.8);
    line(c, [P(mix(jx,gx,.7),mix(jy,gy,.7)), P(gx,gy)], palette.shade, 8);
    boot(c, P(gx,gy), palette, -.14);
    limb(c, [P(hx+7,hy+4),P(kx,ky),P(fx,fy)], '#fff8ef', 12.6);
    line(c, [P(mix(kx,fx,.72),mix(ky,fy,.72)), P(fx,fy)], palette.main, 8);
    boot(c, P(fx,fy), palette, .12);
    arm(c, far, back, palette, f.skin, -1);
    shape(c, `M${shoulder[0]-14} ${shoulder[1]-2} Q${shoulder[0]} ${shoulder[1]-11} ${shoulder[0]+14} ${shoulder[1]-2} L${hx+13} ${hy+4} Q${hx} ${hy+8} ${hx-12} ${hy+3}Z`, paper);
    line(c, [P(shoulder[0]+4,shoulder[1]-4), P(hx+4,hy+3)], '#d1cadb', 1.6);
    line(c, [P(hx-10,hy+2),P(hx+11,hy+3)], palette.shade, 3);
    shape(c, `M${shoulder[0]-5} ${shoulder[1]+5} l5 4 -5 5 -5 -5Z`, palette.main, ink, 1.25);
    if (role === 'catcher' || role === 'umpire') {
      shape(c, `M${shoulder[0]-11} ${shoulder[1]} h22 l-4 23 q-7 7 -14 0Z`, palette.shade, ink, 1.7);
    }
    if (number != null) {
      c.save();
      c.translate(shoulder[0]+7, shoulder[1]+10);
      c.scale(facing, 1);
      c.font = '900 10px system-ui, sans-serif';
      c.textAlign = 'center';
      c.fillStyle = role === 'catcher' ? paper : ink;
      c.fillText(number, 0, 0);
      c.restore();
    }
    arm(c, near, front, palette, f.skin, 1);
    if (hasBat) {
      limb(c, [grip.at(-5),grip.at(21),grip.at(52)], '#b76d4a', 5.9);
      limb(c, [grip.at(25),grip.at(52)], '#ffd485', 8);
      line(c, [grip.at(29),grip.at(49)], '#fff1b9', 2);
      line(c, [grip.at(-4),grip.at(9)], '#404360', 6.4);
      hand(c, back, '#fff1e0');
      hand(c, front, '#fff9ed');
    } else {
      hand(c, back, f.skin, mitt || ['set','pitch','catch','throw','chase'].includes(move));
      hand(c, front, f.skin);
      if (move === 'thumb' && t > .3) {
        shape(c,`M${front[0]-4} ${front[1]-2} q-1 -8 2 -9 q4 -1 4 7 q9 -1 7 6 q-1 4 -7 3Z`,f.skin,ink,1.7);
      }
      if (heldBall) ellipse(c, front[0]+2,front[1]-2,4.3,4.3,'#fff8e9',ink,1.35);
    }
    const idle = move === 'idle' || move === 'set' || move === 'runnerReady';
    const faceMood = emotion ?? (move === 'miss' && t > .44 ? 'shock' : move === 'swing' && t > .43 ? 'happy' :
      move === 'fist' ? 'wink' : move === 'thumb' ? 'thumb' : jumping ? 'happy' : '');
    const headY = shoulder[1]-21+(bounce ? running ? Math.cos(t*Math.PI*4)*3.8 :
      idle ? Math.sin(t*Math.PI*2)*1.8 : faceMood === 'sad' ? 4 : 0 : 0);
    head(c,shoulder[0]-2,headY,palette,f,
      helmet || hasBat || ['run','runnerReady','slide'].includes(move),
      (shoulder[0]-hx)*.008 + (faceMood === 'sad' ? -.12 : running ? .11 : 0),
      bounce && idle && t > .79 && t < .87,faceMood,role === 'catcher' || role === 'umpire');
    if (sparkles && ['happy', 'star'].includes(faceMood)) {
      star(c, shoulder[0]+43, headY-25, 8, '#ffe19a', ink, 4);
      star(c, shoulder[0]-33, headY-42, 5, '#fff1b2', ink, 4);
    } else if (sparkles && faceMood && move !== 'highFive') {
      reaction(c,shoulder[0]+43,headY-29,faceMood);
    }
    c.restore();
    return anchors;
  }

  const fieldScale = .72;
  const highlightScale = 1.12;
  const height = 117;
  const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)');
  const palettes = new Map();
  function paletteFor(colors) {
    const [main = '#5489ba', accent = '#bcdbe8'] = colors || [];
    const key = main + '/' + accent;
    if (!palettes.has(key)) palettes.set(key, {
      main, shade: main, light: accent
    });
    return palettes.get(key);
  }

  const clips = {
    bat_idle: 'idle', bat_bunt: 'bunt', swing: 'swing', swing_contact_flip: 'swing', swing_miss: 'miss',
    ready: 'set', field_run: 'chase', hr_trot: 'run', slide_feet: 'slide', slide_head: 'slide',
    field_ground: 'catch', dive: 'catch', catch_high: 'catch', first_catch: 'catch', jump_catch: 'catch',
    tag_base: 'catch', tag: 'catch', catcher_mitt: 'catch', high_five: 'highFive', walkoff_jump: 'highFive',
    fist_pump: 'fist'
  };
  function athlete(c, x, y, clip, time, options) {
    const { colors, number, facing = 1, runner = false, size, role,
      emotion, marker, attach, speed = 1, shadow, hideBall, geometryOnly, contact } = options;
    const move = clip === 'ready' && runner ? 'runnerReady' :
      clip === 'run' && !runner ? 'chase' : clips[clip] || (poses[clip] ? clip : 'set');
    const progress = cap(time / (1000 * duration[move]) * speed, 0, Infinity);
    const t = loop.has(move) ? progress % 1 : cap(progress);
    const hop = clip === 'hr_trot' && !reduced?.matches ? 10 * Math.abs(Math.sin(t * Math.PI * 2)) : 0;
    const jersey = Number.isFinite(number) ? number : undefined;
    const face = (jersey ?? 0) % faces.length;
    const anchors = draw(c, x, y - hop * size / height, {
      move, t, scale: size / height, facing, team: paletteFor(colors), face,
      emotion: emotion ?? (clip === 'hr_trot' ? 'star' : undefined),
      number: jersey, helmet: runner, role, mitt: !runner && role !== 'umpire',
      groundCatch: ['field_ground', 'dive'].includes(clip), heldBall: !hideBall && clip === 'throw' && t < 4/7,
      bounce: !reduced?.matches, shadow, marker, attach, geometryOnly,
      batContact: contact && [(contact[0] - x) / (size / height * facing), (contact[1] - y) / (size / height)],
      sparkles: size >= 68 || move === 'cheer' || move === 'thumb'
    });
    return marker ? anchors[marker] : anchors;
  }

  function timingRing(c, x, y, progress, inZone, ballRadius = 6, impact = 1) {
    const r = ballRadius + mix(29, 3, cap((progress - .24) / (impact - .24)));
    const now = Math.abs(progress - impact) < .08;
    c.save();
    c.globalAlpha = inZone ? 1 : .52;
    if (!inZone) c.setLineDash([4, 4]);
    ellipse(c, x, y, r, r, '#fff9e11a', '#33354e', now ? 5 : 4);
    ellipse(c, x, y, r, r, '#fff9e100', now && inZone ? '#ffdd70' : '#fff9e8', now ? 3 : 2.2);
    c.restore();
  }

  window.SD = { teams, faces, moves, poses, duration, loop, sample, batRig, draw, ellipse, shape, line, star, cap, mix, paletteFor, athlete, timingRing, fieldScale, highlightScale, height };
})();
