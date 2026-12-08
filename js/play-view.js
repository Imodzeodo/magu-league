(function (root) {
  'use strict';

  const { PlaySim, Fielding, FieldView } = root;
  const { BASES } = Fielding;
  const width = 960, height = 540;
  const chalk = '#f8ecd2';
  const clamp = (n, low, high) => Math.max(low, Math.min(high, n));
  const names = ['홈', '1루', '2루', '3루', '홈'];
  const runnerNames = ['타자', '1루 주자', '2루 주자', '3루 주자'];
  const riskColor = race => !race ? '#e5edf9' : race.margin < -.25 ? '#8befac' : race.margin > .25 ? '#ff9b9e' : '#ffe182';
  const map = ({ x, y }) => ({ x: 878 + x * .65, y: 474 - y * .58 });

  function project({ x, y }, z = 0) {
    const depth = 1 + Math.max(-12, y) / 300;
    return { x: 480 + x * 5.5 / depth, y: 471 - (y * 3.91 + z * 5.1) / depth };
  }

  function shape(ctx, points, color, lineWidth) {
    ctx.beginPath();
    points.forEach((p, i) => i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y));
    if (lineWidth) {
      ctx.lineWidth = lineWidth;
      ctx.strokeStyle = color;
      ctx.stroke();
    } else {
      ctx.closePath();
      ctx.fillStyle = color;
      ctx.fill();
    }
  }

  function disk(ctx, { x, y }, radius, stretch, color) {
    ctx.beginPath();
    ctx.ellipse(x, y, radius, radius * stretch, 0, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
  }

  const edge = (radius, degrees) => {
    const radians = degrees * Math.PI / 180;
    return { x: Math.sin(radians) * radius, y: Math.cos(radians) * radius };
  };
  const playerHeight = position => 29 / (1 + Math.max(0, position.y) / 320);
  const crowdColors = ['#fff3d1', '#9cdcf5', '#e6a461', '#e78691', '#bed4a8', '#a3afd4'];
  let lastGround;

  function fan(ctx, { x, y, color }, rise = 0) {
    disk(ctx, { x, y: y + .7 }, 1.55, .65, color);
    disk(ctx, { x, y: y - .35 - rise }, 1.03, .95, '#f7cba1');
    if (!rise) return;
    shape(ctx, [{ x: x - 2.3, y: y - rise - .8 }, { x, y }, { x: x + 2.3, y: y - rise - 1.1 }], color, 1);
  }

  function terrain(park, lowSpec) {
    const key = [park?.stadium?.id, park?.daypart, lowSpec].join('/');
    if (lastGround?.key === key) return lastGround;
    const surface = document.createElement('canvas');
    const density = lowSpec ? 2 : 4;
    surface.width = width * density;
    surface.height = height * density;
    const ctx = surface.getContext('2d');
    ctx.scale(density, density);
    const { grassA, grassB, dirt, standA, standB, wall, trim, board } =
      root.Stadium.liveBackdrop(ctx, width, 258, park, lowSpec);
    const fence = angle => root.Stadium.fenceDistance(park?.stadium, angle);
    const wallHeight = park?.stadium?.wallH ?? 3.2;
    const angles = Array.from({ length: 49 }, (_, i) => (i - 24) * 2.5);
    const perimeter = (offset, z = 0) => angles.map(angle => project(edge(fence(angle) + offset, angle), z));
    const warning = perimeter(-5);
    const rim = perimeter(0);
    const wallTop = perimeter(0, wallHeight);

    shape(ctx, [...rim, { x: width, y: 217 }, { x: width, y: height }, { x: 0, y: height }, { x: 0, y: 217 }], dirt);
    const turf = ctx.createLinearGradient(0, 110, 0, height);
    turf.addColorStop(0, grassB);
    turf.addColorStop(.48, grassA);
    turf.addColorStop(1, grassB);
    shape(ctx, [...warning, { x: width, y: 279 }, { x: width, y: height }, { x: 0, y: height }, { x: 0, y: 279 }], turf);
    ctx.save();
    ctx.clip();
    for (let x = -144; x < 144; x += 24) {
      shape(ctx, [{ x, y: -20 }, { x: x + 11, y: -20 }, { x: x + 34, y: 156 }, { x: x + 23, y: 156 }].map(p => project(p)),
        '#efff9525');
    }
    texture(ctx, 9500, '#ffeebb45', '#214b2e52', 0, height, true);
    ctx.restore();

    shape(ctx, [...rim, ...warning.slice().reverse()], dirt);
    shape(ctx, [...rim, ...perimeter(-1.8).reverse()], '#16223438');
    const infield = [{ x: 0, y: -7 }, { x: 26, y: 19.4 }, { x: 21, y: 36 },
      { x: 10, y: 45 }, { x: 0, y: 48 }, { x: -10, y: 45 }, { x: -21, y: 36 }, { x: -26, y: 19.4 }].map(p => project(p));
    shape(ctx, infield, dirt);
    ctx.save();
    ctx.clip();
    texture(ctx, 7400, '#ffe6ba53', '#63342139', 292, 510);
    ctx.restore();
    const infieldGrass = [{ x: 0, y: 5.4 }, { x: 14.1, y: 19.4 }, { x: 0, y: 33.4 }, { x: -14.1, y: 19.4 }].map(p => project(p));
    shape(ctx, infieldGrass, turf);
    ctx.save();
    ctx.clip();
    texture(ctx, 1500, '#ffeebb45', '#214b2e52', 343, 454, true);
    ctx.restore();
    const mound = project({ x: 0, y: 18.44 });
    disk(ctx, { x: mound.x + 2, y: mound.y + 2 }, 17, .68, '#39281452');
    disk(ctx, mound, 16, .65, dirt);
    disk(ctx, { x: mound.x - 1.2, y: mound.y - 1.1 }, 12.8, .57, '#ffe1b735');
    ctx.fillStyle = chalk;
    ctx.fillRect(mound.x - 2.2, mound.y - 2.3, 4.4, 1.35);

    const crowd = [];
    for (let row = 9; row >= 0; row--) {
      const distance = row * 5.5 + 5;
      const rise = wallHeight + row * .68;
      const back = perimeter(distance + 4.9, rise + .57);
      const front = perimeter(distance, rise);
      shape(ctx, [...back, ...front.slice().reverse()], row % 2 ? standA : standB);
      shape(ctx, front, '#eef4ff51', .8);
      for (let section = 0; section < front.length - 1; section++) {
        if (section % 8 === 0) {
          shape(ctx, [front[section], front[section + 1], back[section + 1], back[section]], '#c2d5d966');
          continue;
        }
        const seats = lowSpec ? 3 : 5;
        for (let seat = 0; seat < seats; seat++) {
          const u = (seat + .5 + (row % 2) * .2) / seats;
          const point = Fielding.lerp(Fielding.lerp(front[section], front[section + 1], u),
            Fielding.lerp(back[section], back[section + 1], u), .45);
          const spectator = { ...point, color: crowdColors[(section * 13 + seat * 7 + row * 5) % crowdColors.length] };
          fan(ctx, spectator);
          crowd.push(spectator);
        }
      }
    }
    shape(ctx, [...wallTop, ...rim.slice().reverse()], wall);
    for (let i = 0; i < rim.length; i += 2) shape(ctx, [wallTop[i], rim[i]], '#101e385c', .75);
    shape(ctx, wallTop, trim, 1.8);
    board(480, 10);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '800 7px system-ui';
    for (const angle of [-45, -22.5, 0, 22.5, 45]) {
      const r = fence(angle);
      const label = project(edge(r, angle), wallHeight * .44);
      ctx.fillStyle = '#132131c4';
      ctx.fillRect(label.x - 12, label.y - 4, 24, 8);
      ctx.fillStyle = '#fff8d6';
      ctx.fillText(Math.round(r) + 'm', label.x, label.y);
      if (Math.abs(angle) < 45) continue;
      const pole = edge(r, angle);
      shape(ctx, [project(BASES[0]), project(pole)], chalk, 1.45);
      shape(ctx, [project(pole), project(pole, wallHeight + 10)], '#ffdf65', 2.5);
    }
    for (const [i, base] of BASES.slice(0, 4).entries()) {
      const size = i === 0 ? .53 : .46;
      const offsets = i === 0 ? [[-size, .39], [size, .39], [size, -.07], [0, -.55], [-size, -.07]] :
        [[0, size], [size, 0], [0, -size], [-size, 0]];
      const bag = offsets.map(([x, y]) => project({ x: base.x + x, y: base.y + y }));
      shape(ctx, bag.map(p => ({ x: p.x + .65, y: p.y + 1.15 })), '#453b33');
      shape(ctx, bag, '#fffaf1');
    }
    const outline = angles.filter((angle, i) => i % 4 === 0 && Math.abs(angle) <= 45)
      .map(angle => edge(fence(angle), angle));
    outline.unshift(edge(fence(-45), -45));
    outline.push(edge(fence(45), 45));
    lastGround = { key, surface, crowd, outline };
    return lastGround;
  }

  function texture(ctx, count, light, dark, top, bottom, grass = false) {
    let seed = 721;
    const random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
    for (const color of [light, dark]) {
      ctx.fillStyle = color;
      for (let i = 0; i < count; i++) {
        const x = random() * width, y = top + random() * (bottom - top);
        const size = (.32 + random() * .82) * (.62 + y / height * .6);
        ctx.fillRect(x, y, grass ? size * .55 : size, grass ? size * 1.55 : size * .64);
      }
    }
  }

  function drawPlayer(ctx, position, actor, options, t, runner, homeRun, reaction, active) {
    const p = project(position);
    const colors = runner ? options.batColors : options.pitchColors;
    const palette = runner ? options.batArt : options.pitchArt;
    const clip = homeRun && position.pose === 'run' ? 'hr_trot' : position.pose;
    const size = playerHeight(position);
    const artClip = clip === 'ready' ? runner ? 'hr_trot' : 'throw' : !runner && clip === 'run' ? 'field_run' : clip;
    const poseTime = (reaction ? t : position.poseTime ?? t) * 1000;
    if (FieldView.usesSD()) {
      return SD.athlete(ctx, p.x, p.y, reaction || clip, poseTime, {
        player: actor.player, colors, number: FieldView.jerseyNumber(actor.player, actor.pos || 'bat'),
        size: size * SD.fieldScale * (active ? SD.highlightScale : 1), facing: position.facing, runner,
        hideBall: true, role: actor.pos === 'C' ? 'catcher' : undefined
      });
    }
    const shade = options.park?.daypart === 'dusk' ? .72 : .31;
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(-.37);
    disk(ctx, { x: size * shade * .35, y: 1 }, size * shade, .28, '#13282838');
    ctx.restore();
    if (root.PlayerArt?.drawSide(ctx, { palette, clip: artClip,
      x: p.x, y: p.y, height: size, shadow: false, elapsed: clip === 'ready' ? runner ? 610 : 500 : poseTime,
      facing: position.facing })) return;
    const puppetClip = { catch_high: 'jump_catch', field_ground: 'dive', first_catch: 'jump_catch',
      tag_base: 'tag', ready: runner ? 'run' : 'tag' }[clip] || clip;
    FieldView.drawPlayer(ctx, p.x, p.y, puppetClip, poseTime, { player: actor.player,
      colors, number: null, scale: size / 88, facing: position.facing, away: runner ? options.batAway : options.pitchAway,
      hideBall: true, cached: true });
  }

  function panel(ctx, x, y, w, h) {
    ctx.fillStyle = '#101d2deb';
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 9);
    ctx.fill();
  }

  function write(ctx, content, x, y, size, color = '#f6f4e8', weight = 600) {
    ctx.fillStyle = color;
    ctx.font = weight + ' ' + size + 'px system-ui, sans-serif';
    ctx.fillText(content, x, y);
  }

  function minimap(ctx, actors, ball, outline) {
    panel(ctx, 810, 375, 134, 121);
    shape(ctx, [map(BASES[0]), ...outline.map(map)], '#21604d');
    shape(ctx, BASES.slice(0, 4).map(map), '#313f38');
    shape(ctx, BASES.map(map), '#dcebd0', 1.3);
    for (const base of BASES.slice(0, 4)) disk(ctx, map(base), 2.2, 1, '#fff4d5');
    for (const { position, runner } of actors) {
      disk(ctx, map(position), runner ? 3.2 : 2.6, 1, runner ? '#ffb25e' : '#69dcff');
    }
    const dot = map(ball);
    dot.x = clamp(dot.x, 817, 937);
    dot.y = clamp(dot.y, 382, 478);
    disk(ctx, dot, 4, 1, '#13213a');
    disk(ctx, dot, 2.8, 1, '#fff8e7');
    write(ctx, '주자', 829, 489, 12, '#ffb25e', 750);
    write(ctx, '수비', 867, 489, 12, '#69dcff', 750);
    write(ctx, '공', 908, 489, 12, '#fff8e7', 750);
  }

  function hud(ctx, p, t, ballTime, { spec, result, reduced }) {
    const landed = ballTime >= p.landAt;
    const title = t >= p.callAt ? spec.resultTitle : p.baseRace ? p.baseRace + ' · ' + names[p.target] : p.homeRun ? landed ? '홈런 주루' : '홈런 타구 추적' :
      p.live?.decision ? '판단' : t < p.air ? '타구 추적' : t < p.pickupAt ? '낙구 · 수비 추격' :
        t < (p.route.at(-1)?.end || 0) ? '송구 · 주루' : '주루 · 베이스 도착';
    const exitSpeed = result.exitSpeed ?? p.exitSpeed ?? p.ball.exitSpeed ??
      Math.round(clamp(p.ball.distance / p.air / Math.cos(p.exitAngle) * 3.6, 65, p.homeRun ? 190 : 172));
    const angle = Math.round(p.exitAngle * 180 / Math.PI);
    const sector = p.ball.spray < -24 ? '좌측' : p.ball.spray < -8 ? '좌중간' :
      p.ball.spray > 24 ? '우측' : p.ball.spray > 8 ? '우중간' : '중앙';
    panel(ctx, 16, 15, 235, 79);
    write(ctx, '●  ' + (reduced ? '빠른 중계' : '라이브 중계'), 29, 36, 13, '#a6e4ce');
    write(ctx, title, 29, 62, 23, '#fff4d5', 800);
    write(ctx, p.baseRace ? PlaySim.names[p.route[0].from.pos] + ' → ' + names[p.target] :
      '타구 ' + Math.round(exitSpeed) + ' km/h · 발사각 ' + angle + '°', 29, 83, 14);

    if (landed) {
      const race = !p.live && p.races.findLast(r => t >= r.readAt);
      panel(ctx, 777, 15, 167, race ? 79 : 61);
      const distance = p.baseRace || sector + ' ' + Math.round(p.ball.distance) + ' m';
      const location = p.baseRace ? '태그 경합' : p.homeRun ? '담장 너머' : p.wall ? '펜스 맞은 타구' : p.caught ? '뜬공 포구' : '타구 위치';
      write(ctx, race ? names[race.base] + (race.out ? ' 아웃' : ' 세이프') : distance,
        791, 41, 19, race ? race.out ? '#ffd3ae' : '#b3f1c7' : '#f6f4e8', 800);
      write(ctx, race ? distance : location, 791, 62, 14, '#bde5d6');
      if (race) {
        const gap = Math.abs(race.arrival - race.runnerArrival);
        write(ctx, (race.out ? '송구 ' : '주자 ') + (gap < .01 ? Math.round(gap * 1000) + 'ms' : gap.toFixed(2) + '초') + ' 먼저',
          791, 82, 13, '#bde5d6');
      }
    }
    const batter = p.runners[0];
    const arrival = batter.stopShort ? null : batter.legs.findLast(leg => t >= leg.at);
    const throwLeg = p.route.findLast(leg => t >= leg.end);
    if (arrival) {
      panel(ctx, 16, 464, 322, 61);
      const first = arrival.base === 1;
      const mark = names[arrival.base] + (arrival.back ? ' 귀루 ' : ' 도착 ') + (arrival.at - batter.start).toFixed(2) + '초';
      write(ctx, mark + ' · 최고 ' + Math.round(arrival.peakSpeed * 3.6) + 'km/h', 29, 491, 20, '#fff4d5', 800);
      if (first) write(ctx, '타자 주자', 29, 511, 13, '#a6e4ce');
      else write(ctx, '구간 ' + batter.legs.filter(leg => leg.at <= t).map(leg =>
        names[leg.base] + ' ' + leg.split.toFixed(2) + '초').join(' · '), 29, 511, 12, '#a6e4ce');
    }
    if (throwLeg) {
      const y = arrival ? 406 : 467;
      panel(ctx, 16, y, 205, 51);
      write(ctx, '송구 ' + Math.round(throwLeg.speed) + 'km/h', 29, y + 23, 19, '#b1ebff', 800);
      write(ctx, PlaySim.names[throwLeg.from.pos] + ' → ' + PlaySim.names[throwLeg.receiver], 29, y + 42, 13);
    }
  }

  function frameTarget(positions, limit) {
    const points = positions.map(point => project(point, point.z || 0));
    const xs = points.map(point => point.x), ys = points.map(point => point.y);
    const left = Math.min(...xs), right = Math.max(...xs), top = Math.min(...ys), bottom = Math.max(...ys);
    const zoom = clamp(Math.min(limit, 745 / (right - left + 30), 340 / (bottom - top + 25)), 1, limit);
    const centerX = (left + right) / 2;
    const centerY = (top + bottom) / 2 - 29 / zoom;
    return { x: clamp(centerX, width / (2 * zoom), width - width / (2 * zoom)),
      y: clamp(centerY, height / (2 * zoom), height - height / (2 * zoom)), zoom };
  }

  function aimCamera(p, t, shotTime, ball, actors, homeRun, verdicts) {
    if (verdicts.length) return frameTarget(verdicts.map(({ event }) => BASES[event.base]), verdicts.length === 1 ? 3.7 : 2.7);
    if (p.live?.decision) return frameTarget(BASES.slice(1), 2.05);
    if (shotTime < (FieldView.usesSD() && p.live ? .70 : .30)) return { x: width / 2, y: height / 2, zoom: 1 };
    const batter = actors.find(item => item.actor === p.runners[0]).position;
    if (p.live && p.live.selected !== null && t < p.callAt) {
      const active = actors.find(item => item.runner && item.actor.from === p.live.selected && !item.actor.out);
      if (active) return frameTarget([ball, active.position], 3.65);
    }
    const legs = p.route;
    // Hold both ends of the throw through the catch. The next shot can then
    // move toward the bag while the trailing runner completes the play.
    const leg = legs.find(leg => t >= leg.start - .13 && t <= leg.end + .08);
    if (leg) return frameTarget([leg.from.point, leg.to, ball], 3.85);
    if (homeRun) {
      if (shotTime < homeRun.flight + .26) return frameTarget([ball], 3.25);
      return frameTarget([batter], 3.95);
    }
    if (t < p.pickupAt + .16) {
      const handler = actors.find(item => item.actor.moves?.[0]?.to === p.pickup);
      return frameTarget(handler ? [handler.position, ball] : [ball], 4.2);
    }
    const race = p.races.findLast(r => t >= Math.min(r.arrival, r.runnerArrival) - .45);
    if (race) {
      const runner = actors.find(item => item.runner && item.actor.legs.some(
        leg => leg.base === race.base && leg.at === race.runnerArrival));
      return frameTarget(runner ? [BASES[race.base], runner.position] : [BASES[race.base]], 4.1);
    }
    if (p.live) {
      const active = actors.filter(item => item.runner && !item.actor.out && item.actor.position < 4);
      return frameTarget(active.length ? active.slice(-2).map(item => item.position) : [p.pickup], 3.4);
    }
    const active = actors.filter(item => item.runner && !item.actor.stopShort && item.actor.legs.length);
    const lead = active.findLast(item => t < item.actor.legs.at(-1).at) ||
      active.reduce((last, item) => !last || item.actor.legs.at(-1).at > last.actor.legs.at(-1).at ? item : last, null);
    return frameTarget([lead?.position || p.pickup], 3.95);
  }

  function liveOverlay(ctx, timeline, options, actors, camera, hasVerdict) {
    const { live } = timeline;
    if (!live) return;
    const { x, y, zoom } = camera;
    const toScreen = point => ({ x: (point.x - x) * zoom, y: (point.y - y) * zoom });
    ctx.save();
    ctx.textAlign = 'center';
    for (const { actor, position, runner } of actors) {
      if (!runner) continue;
      const selected = options.attack && live.selected === actor.from && live.eligible(actor);
      const p = toScreen(project(position));
      const height = playerHeight(position) * zoom * (FieldView.usesSD() ? SD.fieldScale * SD.highlightScale : 1);
      const badgeY = p.y - height - 12;
      if (selected) {
        disk(ctx, { x: p.x, y: p.y + 1 }, 19, .36, '#fff3ac');
        disk(ctx, { x: p.x, y: p.y + 1 }, 15, .28, '#284659');
        panel(ctx, p.x - 42, badgeY - 42, 84, 26);
        write(ctx, runnerNames[actor.from], p.x, badgeY - 23, 17, '#fff3ac', 900);
      }
      const direction = position.pose === 'run' ? position.direction : 0;
      const scored = options.scored?.(actor.from);
      if (!actor.out && !scored && !options.attack && !direction) continue;
      const color = actor.out ? '#ff9b9e' : scored ? '#ffe182' : riskColor(direction && live.prediction(actor));
      disk(ctx, { x: p.x, y: badgeY }, 14, 1, '#142236');
      write(ctx, actor.out ? '×' : scored ? '★' : direction > 0 ? '↑' : direction < 0 ? '↓' : String(actor.from || 'Q'),
        p.x, badgeY + 7, 22, color, 900);
    }
    const focus = timeline.runners.find(runner => (live.selected == null || runner.from === live.selected) &&
      !runner.out && runner.position < 4 && (runner.goal !== runner.position || runner.retouch));
    if (focus && !live.decision && !live.outcome && !hasVerdict && options.raceBars?.() !== false) {
      const race = live.targetRace || live.prediction(focus);
      if (race) {
        const longest = Math.max(.3, race.run, race.arrival);
        ctx.textAlign = 'left';
        panel(ctx, 16, 105, 178, 60);
        write(ctx, names[race.base] + ' 도착 예상', 27, 122, 12);
        write(ctx, '주자 ' + race.run.toFixed(1) + '초', 27, 139, 11, '#ffde8b');
        write(ctx, '송구 ' + race.arrival.toFixed(1) + '초', 27, 154, 11, '#a1ecff');
        ctx.fillStyle = '#ffcc66';
        ctx.fillRect(99, 132, 82 * race.run / longest, 6);
        ctx.fillStyle = '#8ce6ff';
        ctx.fillRect(99, 147, 82 * race.arrival / longest, 6);
      }
    }
    if (!options.attack && options.fieldMode === 'manual' && live.time < timeline.pickupAt) {
      const fielder = actors.find(item => item.actor.pos === live.fielding);
      if (fielder) {
        const p = toScreen(project(fielder.position));
        disk(ctx, { x: p.x, y: p.y + 3 }, 12, .38, '#83e8ffbd');
      }
    }
    if (!options.attack && live.decision) {
      for (const base of [1, 2, 3, 4]) {
        const point = toScreen(project(BASES[base]));
        disk(ctx, point, 19, 1, '#172b42');
        ctx.textAlign = 'center';
        write(ctx, base === 4 ? '홈' : base, point.x, point.y + 7, 21, '#aff1ff', 850);
      }
    }
    ctx.restore();
  }

  function drawVerdicts(ctx, verdicts, camera, reduced) {
    const { x, y, zoom } = camera;
    const occupied = [];
    for (const { event, age } of verdicts.slice().reverse()) {
      const point = project(BASES[event.base]);
      const bag = { x: (point.x - x) * zoom, y: (point.y - y) * zoom };
      const badgeX = clamp(bag.x, 145, width - 145);
      let badgeY = clamp(bag.y - 94, 111, height - 98);
      const clashes = y => occupied.some(point => Math.abs(point.x - badgeX) < 268 && Math.abs(point.y - y) < 86);
      if (clashes(badgeY)) badgeY = [badgeY - 90, badgeY + 90, 111, 201, 291, 381].find(y =>
        y >= 95 && y <= height - 90 && !clashes(y)) ?? badgeY;
      occupied.push({ x: badgeX, y: badgeY });
      const color = event.out ? '#ff9b9e' : '#8befac';
      const gap = event.gap <= .25 ? '간발의 차 ' + event.gap.toFixed(2) + '초' : '';
      if (FieldView.usesSD() && occupied.length === 1) {
        const side = badgeX < width / 2 ? 1 : -1;
        SD.draw(ctx, clamp(badgeX + side * 163, 32, width - 32), clamp(bag.y - 9, 97, height - 20), {
          role: 'umpire', team: { main: '#526a84', shade: '#35495e', light: '#9eb6cd' },
          scale: .56, move: event.out ? 'umpireOut' : 'umpireSafe', bounce: false,
          t: reduced ? 1 : clamp(age / 250, 0, 1), sparkles: false
        });
      }
      ctx.save();
      ctx.textAlign = 'center';
      shape(ctx, [{ x: badgeX, y: badgeY + 58 }, bag], color, 3);
      const pop = reduced ? 1 : 1 + Math.sin(clamp(age / 260, 0, 1) * Math.PI) * .12;
      ctx.translate(badgeX, badgeY);
      ctx.scale(pop, pop);
      if (!reduced && event.out) ctx.rotate(Math.sin(age / 28) * Math.max(0, 1 - age / 280) * .052);
      panel(ctx, -130, -23, 260, gap ? 95 : 71);
      write(ctx, names[event.base] + ' · ' + runnerNames[event.from], 0, 1, 23, '#f4f5ff', 800);
      write(ctx, event.out ? '아웃!' : '세이프!', 0, 42, 43, color, 950);
      if (gap) write(ctx, gap, 0, 67, 25, '#fff3c8', 850);
      ctx.restore();
    }
  }

  function play(ctx, timeline, options) {
    const { surface, crowd, outline } = terrain(options.park, FieldView.lowSpec());
    const rate = () => options.playbackRate?.() ?? options.rate;
    const start = options.start || 0;
    const clock = timeline.homeRun ? PlaySim.homeRunClock(timeline) : null;
    const landing = project(timeline.landing, timeline.landingZ);
    const cheering = clock ? crowd.filter(person => Math.hypot(person.x - landing.x, person.y - landing.y) < 54) : [];
    const camera = { x: width / 2, y: height / 2, zoom: 1 };
    let elapsed = 0, step = 0, called = false, done = false, framed = false;
    let shotTime = 0;
    let fieldScreen;
    let liveActors;
    let wasDecision = false;
    let routeStep = 0;
    let mitt = false;
    let nextVerdict = 0, freeze = 0, summaryAge = 0;
    let visibleVerdicts = [];
    const duration = () => (clock ? clock.finish : timeline.duration - start) * 1000 / rate();
    const events = clock || timeline.live ? [] : [...(timeline.baseRace ? [] : [[timeline.pickupAt, 'mitt']]),
      ...timeline.route.flatMap(leg => [[leg.release, 'throw'], [leg.end, 'mitt']])]
      .filter(([t]) => t >= start).sort((a, b) => a[0] - b[0]);

    function frame(t, shotTime, dt) {
      const p = timeline;
      const ballTime = clock ? shotTime * p.air / clock.flight : t;
      const ball = PlaySim.ballAt(p, ballTime);
      let ballScreen = project(ball, ball.z);
      const actors = p.fielders.map(actor => ({ actor, position: PlaySim.fielderAt(p, actor, t), runner: false }))
        .concat(p.runners.map(actor => ({ actor, position: PlaySim.runnerAt(actor, t), runner: true })));
      const target = aimCamera(p, t, shotTime + start, ball, actors, clock, visibleVerdicts.filter(item => item.age < 480));
      const deciding = Boolean(p.live?.decision);
      const ease = !framed || deciding && !wasDecision && !visibleVerdicts.length ? 1 :
        1 - Math.exp(-dt / (options.reduced ? 85 : 108));
      wasDecision = deciding;
      for (const key of ['x', 'y', 'zoom']) camera[key] += (target[key] - camera[key]) * ease;
      framed = true;
      const zoom = camera.zoom;
      const left = clamp(camera.x - width / (2 * zoom), 0, width - width / zoom);
      const top = clamp(camera.y - height / (2 * zoom), 0, height - height / zoom);
      fieldScreen = { x: left, y: top, zoom };
      liveActors = actors;
      ctx.save();
      ctx.scale(zoom, zoom);
      ctx.translate(-left, -top);
      ctx.drawImage(surface, 0, 0, width, height);
      if (clock) {
        const cheer = shotTime - clock.flight;
        if (cheer > -.32 && cheer < 1.2) {
          for (const person of cheering) {
            const delay = Math.hypot(person.x - landing.x, person.y - landing.y) / 255;
            const rise = clamp((cheer + .32 - delay) / .23, 0, 1) * clamp((1.2 - cheer) / .38, 0, 1);
            if (rise) fan(ctx, person, rise * 2.95);
          }
        }
      } else if (t >= p.landAt && t < p.pickupAt + .6) {
        const spot = project(p.ground ? Fielding.lerp(BASES[0], p.landing, .25) : p.landing);
        disk(ctx, spot, 5.5, .57, '#ffec7caa');
        disk(ctx, spot, 2.0, .7, '#fff3c9');
      }
      if (ball.leg && t >= ball.leg.release) {
        const { leg } = ball;
        ctx.setLineDash([4, 4]);
        const points = Array.from({ length: 9 }, (_, i) => {
          const u = i / 8;
          return project(Fielding.lerp(leg.from.point, leg.to, u), 1.35 + .1 * u + 7.2 * u * (1 - u));
        });
        shape(ctx, points, '#c2fbffbd', 1.1);
        ctx.setLineDash([]);
      }
      actors.sort((a, b) => b.position.y - a.position.y);
      const hands = new Map();
      const poseTime = clock ? shotTime + Math.max(0, shotTime - clock.firstShot) : t;
      for (const { actor, position, runner } of actors) {
        const sd = FieldView.usesSD();
        const bagRadius = sd ? 6 : .15;
        const bag = !runner && p.route.findLast(leg => leg.receiver === actor.pos &&
          Math.hypot(position.x - leg.to.x, position.y - leg.to.y) < bagRadius);
        const homeCatcher = actor.pos === 'C' && (clock || sd && position.pose === 'ready');
        const offset = !sd ? -1.05 : actor.pos === '1B' ? 4.4 : -3.7;
        const gap = bag && (sd ? clamp((bagRadius - Math.hypot(position.x - bag.to.x, position.y - bag.to.y)) / 3, 0, 1) : 1);
        let display = homeCatcher ? { ...position, x: sd ? -6 : -4, y: -3 } : gap ?
          { ...position, x: position.x + offset * gap, y: position.y + .65 * gap } : position;
        if (sd && bag) {
          const runnerAtBag = actors.find(item => item.runner &&
            Math.hypot(item.position.x - bag.to.x, item.position.y - bag.to.y) < 8);
          if (runnerAtBag) {
            const facing = actor.pos === '1B' ? 1 : -1;
            const overlap = Math.max(0, 4.2 - facing * (display.x - runnerAtBag.position.x));
            const proximity = clamp((8 - Math.hypot(runnerAtBag.position.x - bag.to.x, runnerAtBag.position.y - bag.to.y)) / 3, 0, 1);
            display = { ...display, x: display.x + overlap * facing * proximity * gap };
          }
        }
        const point = project(display);
        if (point.x < left - 28 || point.x > left + width / zoom + 28 ||
            point.y < top - 4 || point.y > top + height / zoom + 40) continue;
        const handler = !runner && actor.moves.some(move => move.to === p.pickup);
        const active = runner ? !actor.out && (p.live?.selected === actor.from || p.baseRace && actor.legs.at(-1)?.base === p.target) :
          handler && t < p.pickupAt || p.live?.holder === actor.pos;
        const lastLeg = runner && actor.legs.at(-1);
        const stands = runner && actor === p.runners[0] && !actor.out && !p.homeRun && lastLeg?.base === 1 &&
          position.pose === 'ready' && t >= p.callAt && t >= lastLeg.at && t - lastLeg.at < .9 &&
          ['single', 'infieldHit'].includes(p.live?.outcome?.kind || options.result?.kind);
        const out = !runner && t >= p.callAt && t - p.callAt < .9 &&
          (handler && p.caught || actor.pos === p.route.at(-1)?.receiver && p.races.at(-1)?.out);
        const anchors = drawPlayer(ctx, display, actor, options, stands ? t - lastLeg.at : out ? t - p.callAt : poseTime,
          runner, runner && p.homeRun, stands ? 'cheer' : out ? 'thumb' : undefined, active);
        if (!runner && anchors) hands.set(actor.pos, anchors);
      }
      let ballHeld = false;
      if (hands.size && !clock) {
        const leg = ball.leg;
        const previous = p.route.findLast(throwing => throwing.end <= t);
        const handler = actors.find(({ actor, runner }) => !runner && actor.moves.some(move => move.to === p.pickup));
        const hold = hands.get(previous?.receiver || (p.baseRace ? p.route[0]?.from.pos :
          t >= p.pickupAt ? handler?.actor.pos : null));
        const thrower = hands.get(leg?.from.pos);
        const receiver = hands.get(leg?.receiver);
        if (leg && thrower && t < leg.release + .13) {
          const transfer = clamp((t - leg.start) / Math.max(.01, leg.release - leg.start), 0, 1);
          const hand = Fielding.lerp({ x: thrower.glove[0], y: thrower.glove[1] },
            { x: thrower.hand[0], y: thrower.hand[1] }, transfer);
          ballScreen = Fielding.lerp(hand, ballScreen, clamp((t - leg.release) / .13, 0, 1));
          ballHeld = t < leg.release;
        } else if (leg && receiver && t > leg.end - .13) {
          ballScreen = Fielding.lerp({ x: receiver.glove[0], y: receiver.glove[1] }, ballScreen, clamp((leg.end - t) / .13, 0, 1));
        } else if (!leg && hold) {
          ballScreen = { x: hold.glove[0], y: hold.glove[1] };
          ballHeld = true;
        }
      }
      if (!clock || shotTime < clock.firstShot) {
        if (!ballHeld && (!clock || ballTime < p.air)) disk(ctx, project(ball), 3.8, .41, '#0a172e65');
        for (let i = ballHeld ? 0 : 5; i > 0; i--) {
          const prev = PlaySim.ballAt(p, Math.max(0, ballTime - i * .025));
          disk(ctx, project(prev, prev.z), (5.2 - i * .54) / zoom, 1, 'rgba(255,242,191,' + (6 - i) * .11 + ')');
        }
        disk(ctx, ballScreen, 5.4 / zoom, 1, '#283845');
        disk(ctx, ballScreen, 3.9 / zoom, 1, '#fffcef');
      }
      ctx.restore();
      if (!p.live?.decision && !visibleVerdicts.length) minimap(ctx, actors, ball, outline);
      hud(ctx, p, t, ballTime, options);
      liveOverlay(ctx, p, options, actors, fieldScreen, Boolean(visibleVerdicts.length));
      drawVerdicts(ctx, visibleVerdicts, fieldScreen, options.reduced);
    }
    function call() {
      if (called) return;
      called = true;
      const text = options.onCall(timeline.live?.outcome);
      if (text) options.spec.resultTitle = text;
    }
    function finish(skipped) {
      if (done) return false;
      done = true;
      call();
      options.onEnd(skipped);
      return true;
    }
    function click(point) {
      const { live } = timeline;
      if (!live || !fieldScreen || done) return false;
      const { x, y, zoom } = fieldScreen;
      const screen = p => ({ x: (p.x - x) * zoom, y: (p.y - y) * zoom });
      const hitRadius = clamp(22 * width / ctx.canvas.getBoundingClientRect().width, 25, 58);
      const mini = !live.decision && !visibleVerdicts.length && point.x >= 810 && point.y >= 375 && point.y <= 486;
      const targets = [1, 2, 3, 4].map(base => {
        const p = mini ? map(BASES[base]) : screen(project(BASES[base]));
        return { base, gap: Math.hypot(point.x - p.x, point.y - p.y) };
      }).sort((a, b) => a.gap - b.gap);
      const base = targets[0].gap < (mini ? 12 : hitRadius) ? targets[0].base : null;
      if (options.attack) {
        const runner = liveActors.filter(item => item.runner && live.eligible(item.actor))
          .map(item => {
            const height = playerHeight(item.position) * (FieldView.usesSD() ? SD.fieldScale : 1);
            const p = mini ? map(item.position) : screen(project(item.position, height / 10));
            return { actor: item.actor, gap: Math.hypot(point.x - p.x, point.y - p.y) };
          }).sort((a, b) => a.gap - b.gap)[0];
        if (base && live.selected != null && (!runner || runner.actor.from === live.selected || runner.gap > 23)) live.run(1, base);
        else if (runner && runner.gap < (mini ? 11 : hitRadius)) live.select(runner.actor.from);
      } else if (base) live.throwTo(base);
      return true;
    }

    function fieldTarget(point) {
      if (!fieldScreen) return null;
      const { zoom, x, y } = fieldScreen;
      const depth = 471 - (point.y / zoom + y);
      const worldY = clamp(depth / Math.max(1, 3.91 - depth / 300), 0, 114);
      return { x: (point.x / zoom + x - 480) * (1 + worldY / 300) / 5.5, y: worldY, absolute: true };
    }

    return {
      timeline, click, fieldTarget,
      get duration() { return duration(); },
      get elapsed() { return elapsed; },
      get visibleVerdicts() { return visibleVerdicts.map(({ event }) => event); },
      advance(dt) {
        if (done) return;
        elapsed += dt;
        for (const visible of visibleVerdicts) visible.age += dt;
        visibleVerdicts = visibleVerdicts.filter(item => item.age < 1050);
        const hold = Math.min(freeze, dt);
        freeze -= hold;
        const previous = shotTime + start;
        const slow = !timeline.live && !timeline.verdicts && !options.reduced && timeline.races.some(r =>
          Math.abs(r.arrival - r.runnerArrival) <= .25 && previous >= r.readAt - .29 && previous <= r.readAt + .13);
        shotTime += (dt - hold) / 1000 * rate() * (slow ? .58 : 1);
        const t = clock ? clock.toTimeline(shotTime) : shotTime + start;
        const { live } = timeline;
        live?.advance(t, options.reduced ? undefined : nextVerdict);
        const verdicts = live?.verdicts ?? timeline.verdicts ?? [];
        while (nextVerdict < verdicts.length && verdicts[nextVerdict].at <= t) {
          const event = verdicts[nextVerdict++];
          if (event.base == null) continue;
          visibleVerdicts.push({ event, age: 0 });
          if (!options.reduced) freeze = 490;
        }
        // Stop on the simulation tick that produced the call.
        if (live && !live.outcome && freeze) shotTime = live.time - start;
        if (live) {
          if (!mitt && t >= timeline.pickupAt) {
            root.GameAudio.play('mitt');
            mitt = true;
          }
          while (timeline.route[routeStep >> 1] &&
              t >= timeline.route[routeStep >> 1][routeStep % 2 ? 'end' : 'release']) {
            root.GameAudio.play(routeStep++ % 2 ? 'mitt' : 'throw');
          }
        }
        if (t >= timeline.callAt) call();
        if (called) summaryAge += dt;
        const renderTime = timeline.live && !timeline.live.outcome ? timeline.live.time : t;
        frame(renderTime, shotTime, dt);
        if (clock && !step && shotTime >= clock.flight) {
          root.GameAudio.play('crowd');
          step++;
        }
        while (step < events.length && t >= events[step][0]) root.GameAudio.play(events[step++][1]);
        if (clock ? shotTime >= clock.finish :
          t >= timeline.duration && !visibleVerdicts.length && (!timeline.live || summaryAge >= 1400)) finish(false);
      },
      skip() {
        timeline.live?.finish();
        return finish(true);
      },
      cancel() { done = true; }
    };

  }

  root.PlayView = { play };
})(window);
