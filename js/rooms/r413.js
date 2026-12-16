// 413호 한아름 — 브라우저 확대·축소. 배율 판정은 js/logic/r413.js(실제 배율, 100% = 1).
// 확대하면 문틀이 벽을 밀며 커지고(빗장·말풍선이 보임), 축소하면 문틀이 줄어 문을 통과한다.
(function () {
  'use strict';
  var L = H.logic.r413;
  var FX = 1.72, FY = 1.3, FZ = -0.35;      // 문틀 기본 크기(문 부품 배율)
  var DOOR_Z = -2.2, AJAR = 0.16;
  var R = null;

  H.audio.define('strain413', function (t, o, k) { k.tone('sawtooth', 120 + (o.f || 0), t, 0.05, 0.05, 0.35, { to: 150 + (o.f || 0) }); k.noise(t, 0.02, 0.06, 0.3, { f: 600, q: 2 }, {}); });
  H.audio.define('crack413', function (t, o, k) { k.noise(t, 0.001, 0.22, 0.05, { f: 1500, q: 1.2 }, { rev: 0.6 }); k.noise(t + 0.04, 0.001, 0.12, 0.04, { f: 1100, q: 1.5 }, { rev: 0.6 }); });
  H.audio.define('bolt413', function (t, o, k) { k.noise(t, 0.003, 0.2, 0.12, { f: 900, to: 1500, q: 3 }, {}); k.tone('square', 330, t + 0.12, 0.001, 0.05, 0.04, {}); });

  function smooth01(a, b, x) { return H.smooth((x - a) / (b - a)); }
  // 배율 → 문틀 배수: 확대 쪽은 벽에 막혀 조금만, 축소 쪽은 제곱으로 빨리
  function frameMul(r) { return r >= 1 ? Math.min(1.42, 1 + (r - 1) * 0.42) : r * r; }

  function sample() {
    var vv = window.visualViewport;
    return { dpr: window.devicePixelRatio || 1, innerW: window.innerWidth, outerW: window.outerWidth || 0, vv: vv ? vv.scale : 1 };
  }
  function ratio() { return L.effective(R.zoom, R.ctx.state.dial || 0); }
  // 손님의 한마디(겹치지 않게, 같은 말을 연달아 하지 않게)
  function mutter(lines) {
    if (!R || R.busy || R.done || H.say.busy()) return;
    R.mut = (R.mut || 0) + 1;
    if (R.mut > lines.length && R.mut % 4) return;   // 연달아 눌러도 대사가 계속 막지 않게
    H.say({ who: '한아름', text: lines[(R.mut - 1) % lines.length] });
  }

  function bubbleCanvas(c, w, h) {
    c.fillStyle = '#000'; c.fillRect(0, 0, w, h - 6);
    c.fillStyle = '#fff'; c.fillRect(1, 1, w - 2, h - 8);
    c.fillStyle = '#000'; for (var i = 0; i < 6; i++) c.fillRect(14 + i, h - 7 + i, 6 - i, 1);
    var free = R && R.ctx.state.bolt;   // 빗장이 풀린 뒤에는 말이 바뀐다
    H.text(c, free ? '빗장은 풀렸고…' : '빗장은 너무 작고…', w / 2, 3, { color: '#000', align: 'center' });
    H.text(c, free ? '저만 작아지면…' : '저는 너무 크고…', w / 2, 17, { color: '#000', align: 'center' });
  }
  function crackCanvas(seed) {
    return function (c, w, h) {
      c.clearRect(0, 0, w, h); c.fillStyle = '#000';
      var r = H.rng(seed);
      for (var b = 0; b < 4; b++) {
        var x = w / 2, y = h / 2, a = r() * 6.28;
        for (var i = 0; i < 26; i++) { a += (r() - 0.5) * 0.9; x += Math.cos(a) * 1.2; y += Math.sin(a) * 1.2; c.fillRect(Math.round(x), Math.round(y), 1, 1); }
      }
    };
  }

  function build(ctx) {
    var S = H.scene, st = ctx.state;
    var s0 = sample(), t0 = L.track(null, s0);
    R = { ctx: ctx, track: t0, zoom: L.measure(t0, s0), m: 1, offs: [], busy: false, cracked: 0, lastStrain: 0, fitShown: false,
      done: H.progress.isSolved(H.hotel.state(), '413') };
    S.ambient = [0.42, 0.47, 0.47]; S.fog = 0.03;
    S.look = { exposure: 1.15, gamma: 1, ao: 0.7, darkEdge: 0.4, bg: 0 };
    S.lamp = { on: true, intensity: 0.7, range: 3.2, color: [1, 0.96, 0.9], accent: 0.03, offset: 0.6, follow: 9 };
    S.shadow = { pos: [0.9, 2.8, 1.6], target: [0, 0.6, -1.2], fov: 90, range: 8, intensity: 0.85 };
    S.light({ pos: [0, 2.6, -1.4], intensity: 0.55, range: 4.5, color: [1, 0.95, 0.85] });

    var wallT = H.pattern(32, 32, function (c, w, h) { c.fillStyle = '#fff'; c.fillRect(0, 0, w, h); c.fillStyle = '#bdbdbd'; c.fillRect(0, 0, 1, h); c.fillRect(16, 0, 1, h); c.fillStyle = '#d4d4d4'; c.fillRect(8, 6, 1, 3); c.fillRect(24, 22, 1, 3); });
    var floorT = H.pattern(32, 32, function (c, w, h) { c.fillStyle = '#fff'; c.fillRect(0, 0, w, h); c.fillStyle = '#999'; c.fillRect(0, 0, 16, 1); c.fillRect(16, 16, 16, 1); c.fillRect(0, 0, 1, 16); c.fillRect(16, 16, 1, 16); c.fillStyle = '#bbb'; c.fillRect(16, 0, 16, 16); });
    var fl = H.plane(3, 6, { up: true, pos: [0, 0, -0.6], albedo: 0.42, repeat: [3, 6] }); fl.mat.map = floorT; S.add(fl);
    function wall(w, h, pos, rot, name) { var p = H.plane(w, h, { name: name, pos: pos, rot: rot, albedo: 0.55, repeat: [w / 0.6, h / 0.6] }); p.mat.map = wallT; S.add(p); return p; }
    wall(3, 3, [0, 1.5, DOOR_Z], [0, 0, 0], 'back');
    wall(6, 3, [-1.2, 1.5, -0.6], [0, Math.PI / 2, 0], 'wallL');
    wall(6, 3, [1.2, 1.5, -0.6], [0, -Math.PI / 2, 0], 'wallR');
    S.add(H.plane(3, 6, { pos: [0, 2.95, -0.6], rot: [Math.PI / 2, 0, 0], albedo: 0.35 }));
    [-1.18, 1.18].forEach(function (x) { S.add(H.box(0.04, 0.12, 6, { pos: [x, 0.06, -0.6], albedo: 0.25 })); });

    // 벽의 금(확대하면 생긴다)
    R.cracks = [[-1.19, 1.6, FZ, Math.PI / 2, 3], [1.19, 1.4, FZ, -Math.PI / 2, 5], [-1.19, 0.6, FZ + 0.1, Math.PI / 2, 8], [1.19, 2.4, FZ - 0.1, -Math.PI / 2, 9]].map(function (c) {
      var n = H.canvasPlane(40, 40, crackCanvas(c[4]), { scale: 0.02, pos: [c[0], c[1], c[2]], rot: [0, c[3], 0], albedo: 1, outline: false, castShadow: false });
      n.visible = false; S.add(n); return n;
    });
    var ceilCrack = H.canvasPlane(48, 40, crackCanvas(13), { scale: 0.022, pos: [0, 2.94, FZ], rot: [Math.PI / 2, 0, 0], albedo: 1, outline: false, castShadow: false });
    ceilCrack.visible = false; S.add(ceilCrack); R.cracks.push(ceilCrack);

    // 나가는 문(뒷벽)과 깨알만 한 빗장
    var door = R.door = H.door.build({ name: 'exit', parts: ['frame', 'panel', 'knob', 'plate', 'lamp'], pos: [0, 0, DOOR_Z + 0.02], plateText: ['#413'], lampOn: true, label: '문',
      panelAlbedo: 0.55, frameAlbedo: 0.35, onClick: clickDoor });
    door.pickable = true; S.add(door);
    var leaf = door.data.parts.panel.data.leaf;
    var bolt = R.bolt = H.group({ name: 'bolt', label: '빗장', pos: [0.33, 1.05, 0.05], onClick: clickBolt });
    // 150%에서도 도트 몇 개뿐이라 깨져 보였다: 막대·손잡이를 두껍게, 고리를 밝게
    bolt.add(H.box(0.17, 0.08, 0.02, { albedo: 0.85, emissive: 0.15 }));                 // 받침
    var bar = R.boltBar = H.box(0.2, 0.042, 0.035, { name: 'boltBar', pos: [0.05, 0, 0.022], albedo: 0.98, emissive: 0.25, glow: 0.4 });
    bolt.add(bar);
    bolt.add(H.box(0.026, 0.05, 0.03, { pos: [-0.02, 0.04, 0.035], albedo: 0.98, emissive: 0.25 }));  // 손잡이 대
    bolt.add(H.sphere(0.024, 10, 8, { pos: [-0.02, 0.07, 0.035], albedo: 0.98, emissive: 0.25 }));    // 손잡이 머리
    bolt.add(H.box(0.06, 0.1, 0.045, { pos: [0.2, 0, 0.0], albedo: 0.7 }));               // 문틀 쪽 고리
    leaf.add(bolt);
    // 빗장을 끌어도(밀어 열려는 손짓) 누른 것과 같게: 작으면 손가락이 미끄러지고, 크면 풀린다(2026-12-16 평가 3회차: 끌면 무반응)
    var boltHome = null;
    bolt.drag = {
      plane: 'view',
      start: function () { boltHome = bolt.worldPos(); },
      constrain: function () { return boltHome ? boltHome.slice() : bolt.worldPos(); },
      drop: function (w, below, node, dg) { boltHome = null; if (dg && dg.moved) clickBolt(); }
    };
    // 1배에서는 빗장이 깨알이라 대개 문을 잡고 끈다: 문을 끌어도 누른 것과 같게(빗장 바로 옆이면 빗장, 아니면 덜컹)
    var doorDown = null;
    door.drag = {
      plane: 'view',
      start: function (n, hit) { doorDown = { home: door.worldPos(), hit: hit }; },
      constrain: function () { return doorDown ? doorDown.home.slice() : door.worldPos(); },
      drop: function (w, below, node, dg) { var d0 = doorDown; doorDown = null; if (dg && dg.moved) clickDoor(d0 && d0.hit); }
    };
    bolt.cursor = door.cursor = 'pointer';   // 끌 수 있어도 손 모양은 누르기 그대로(문이 움직이는 물건처럼 보이지 않게)
    if (st.bolt) { bar.visible = false; door.data.parts.panel.rot[1] = AJAR; }   // 풀린 뒤: 막대는 떨어졌고 문이 살짝 열려 있다

    // 거대한 문틀(손님이 산 것)
    var frame = R.frame = H.group({ name: 'bigFrame', label: '문틀', pos: [0, 0, FZ], onClick: clickFrame });
    var fp = H.door.part('frame', { frameAlbedo: 0.62 });
    frame.add(fp);
    S.add(frame);

    // 손님(문틀 사이에 낌)
    var g = R.guest = H.folk.make('zoom-in', { scale: 1.0, name: 'guest', label: '한아름', onClick: clickGuest });
    g.pos = [-0.25, 0, FZ + 0.12]; g.rot = [0, 0.25, 0]; H.folk.idle(g, { bob: 0.015, speed: 1.1 });
    S.add(g);
    // 깨알만 한 말풍선(캔버스)
    var bub = R.bubble = H.canvasPlane(112, 34, bubbleCanvas, { name: 'bubble', scale: 0.0085, pos: [0.15, 1.45, FZ + 0.2], albedo: 1, emissive: 0.35, outline: false, castShadow: false });
    S.add(bub);

    // 장난: 벽에 걸린 아주 큰 가격표
    var tag = H.group({ name: 'tag', label: '가격표', pos: [-1.17, 1.7, -1.5], rot: [0, Math.PI / 2, 0], onClick: function () {
      H.sfx('paper'); H.anim(0.5, function (k, r) { tag.rot[2] = Math.sin(r * Math.PI * 4) * 0.2 * (1 - r); }, { ease: 'linear', group: 'room' });
      if (!R.busy && !R.done) { H.folk.hop(R.guest, 0.05); if (!R.saidSale) { R.saidSale = true; H.say({ who: '한아름', text: '세일하길래 제일 큰 걸로 샀거든요.' }); } }
    } });
    tag.add(H.cyl(0.004, 0.004, 0.2, 6, { pos: [0, 0.1, 0], albedo: 0.3 }));
    tag.add(H.canvasPlane(24, 34, function (c, w, h) {
      c.fillStyle = '#fff'; c.fillRect(0, 0, w, h); c.fillStyle = '#000'; c.fillRect(0, 0, w, 1); c.fillRect(0, h - 1, w, 1); c.fillRect(0, 0, 1, h); c.fillRect(w - 1, 0, 1, h);
      c.beginPath(); c.arc(12, 5, 2, 0, 7); c.fill(); c.fillRect(5, 12, 14, 2); c.fillRect(4, 18, 16, 6); c.fillStyle = '#fff'; c.fillRect(6, 20, 12, 2);
      c.fillStyle = '#000'; c.fillRect(3, 26, 18, 1); c.fillRect(6, 28, 4, 3); c.fillRect(13, 28, 4, 3);
    }, { scale: 0.012, pos: [0, -0.2, 0], albedo: 0.95, emissive: 0.08, twoSided: true }));
    S.add(tag);

    if (R.done) { g.visible = false; frame.visible = false; bub.visible = false; bar.visible = false; }
    H.camera.set({ pos: [0, 1.35, 2.4], target: [0, 1.15, -1.2], fov: 54, parallax: 0.08 });
    applyScale(1, 0);
  }

  // 배율 m(문틀 배수)에 맞춰 장면을 바꾼다
  function applyScale(r, dt) {
    var target = frameMul(r);
    R.m += (target - R.m) * Math.min(1, dt * 8 || 1);
    var m = R.m;
    if (!R.carry) {
      R.frame.scl = [FX * m, FY * m, Math.min(1.4, 1.2 * m)];
      R.frame.pos[1] = 0;
    }
    // 확대: 벽이 갈라지고 손님이 눌린다
    var push = H.clamp((m - 1) / 0.4, 0, 1);
    R.cracks.forEach(function (c, i) { c.visible = push > 0.12 + i * 0.12; var s = 0.6 + push; c.scl = [s, s, s]; });
    var g = R.guest;
    if (!R.carry && !R.done) {
      g.scl = [1 + push * 0.12, 1 - push * 0.14, 1];
      g.pos[0] = -0.25 * Math.max(m, 0.45) + (push > 0 ? Math.sin(performance.now() / 45) * 0.006 * push : 0);
    }
    // 빗장과 말풍선: 150% 가까이 가면 커진다(1배에서는 점)
    var big = smooth01(1.04, 1.5, r);
    var bs = 0.1 + big * 2.4; R.bolt.scl = [bs, bs, bs];
    R.bolt.pickable = !R.ctx.state.bolt;   // 작을 때도 눌린다(너무 작다고 반응한다)
    var bb = 0.035 + smooth01(1.08, 1.5, r) * 0.965; R.bubble.scl = [bb, bb, 1];
    R.bubble.visible = !R.done && !R.carry;
    R.bubble.pos = [0.15 + 0.35 * bb, 1.25 + 0.35 * bb, FZ + 0.25];
  }

  // ---------- 반응 ----------
  function bumpFrame() {
    var f = R.frame, z0 = FZ;
    H.anim(0.3, function (k, r) { f.pos[2] = z0 + Math.sin(r * Math.PI * 3) * 0.02 * (1 - r); }, { ease: 'linear', group: 'room' });
  }
  function clickFrame() {
    if (R.busy || R.done) return;
    var r = ratio();
    if (L.fits(r)) { tryExit(); return; }
    H.sfx(r > 1.1 ? 'strain413' : 'thud'); bumpFrame(); H.folk.hop(R.guest, 0.08);
    mutter(R.ctx.state.bolt ? ['확 작아지기만 하면 나갈 수 있는데…', '이 문틀, 조금만 작았어도요.'] : ['큰 문이 좋은 문이죠.', '너무 커서 꼼짝을 못 하겠어요.']);
  }
  function clickGuest() {
    if (R.busy || R.done) return;
    var r = ratio();
    if (L.fits(r)) { tryExit(); return; }
    H.folk.hop(R.guest, 0.12); H.sfx('strain413', { f: 30 });
    mutter(R.ctx.state.bolt ? ['빗장은 풀렸어요! 이제 제가 확 작아지면 되는데…', '작게… 더 작게 보이면 나갈 수 있을 것 같아요.'] : ['끼었어요. 저 뒤 문에 빗장도 걸려 있고요.', '빗장이 깨알만 해서 안 보여요. 크게 보이면 좋을 텐데…']);
  }
  function clickDoor(hit) {
    if (R.busy) return;
    // 빗장 바로 옆을 눌렀으면 빗장을 누른 것으로 본다
    if (!R.done && !R.ctx.state.bolt && hit && hit.point) {
      var b = R.bolt.worldPos();
      if (Math.hypot(hit.point[0] - b[0], hit.point[1] - b[1]) < 0.24) { clickBolt(); return; }
    }
    var r = ratio();
    if (R.done) { H.door.open(R.door, 1.2, 0.6); H.go('hall', { focus: '413' }); return; }
    if (L.fits(r)) { tryExit(); return; }
    if (R.ctx.state.bolt) {   // 빗장은 풀렸다: 문은 열리는데 문틀이 커서 못 나간다
      H.sfx('creak', { dur: 0.4 });
      H.wobble(R.door.data.parts.panel, 'rot', 1, 0.7, function (q) { return Math.sin(q * Math.PI) * 0.5; });
      H.after(0.4, function () { if (R && !R.busy) { H.sfx('thud'); bumpFrame(); } });
      mutter(['문은 열리는데, 제 짐이 문보다 커요.', '저를 확 줄여 주실래요?']);
      return;
    }
    H.door.rattle(R.door); H.sfx('thud'); bumpFrame();
    mutter(['빗장이 걸려 있어요. 깨알만 한 거요.', '크게 보이면 풀 수 있을 텐데…']);
  }
  function clickBolt() {
    if (R.busy || R.ctx.state.bolt) return;
    if (!L.canUnbolt(ratio())) {   // 아직 작다: 손가락이 미끄러진다
      H.sfx('tick'); H.sfx('tick', { delay: 0.09 });
      H.wobble(R.bolt, 'rot', 2, 0.35, function (q) { return Math.sin(q * Math.PI * 6) * 0.3 * (1 - q); });
      mutter(['앗, 너무 작아서 손이 안 들어가요.', '더 크게 보이면 풀 수 있겠어요!']);
      return;
    }
    R.ctx.state.bolt = true; R.ctx.save(); H.progressed();
    H.sfx('bolt413'); R.bubble.redraw();
    // 막대가 옆으로 빠지고 → 바닥에 떨어지고 → 문이 살짝 열린다
    var my = R, bar = R.boltBar, drop = 1.02 / (R.bolt.scl[1] || 1), x0 = bar.pos[0];
    H.anim(0.28, function (k) { bar.pos[0] = x0 - k * 0.16; }, { ease: 'out', group: 'room' }).then(function () {
      if (R !== my) return;
      H.sfx('click', { delay: 0.42 }); H.sfx('tick', { delay: 0.62 });
      return H.anim(0.75, function (k, q) { bar.pos[1] = -H.ease.bounce(q) * drop; bar.pos[2] = 0.02 + q * 0.12; bar.rot[2] = q * 4.2; }, { ease: 'linear', group: 'room' });
    }).then(function () {
      if (R !== my) return;
      bar.visible = false;
      H.sfx('creak', { dur: 0.6 });
      return H.tween(R.door.data.parts.panel.rot, { 1: AJAR }, 0.6, { ease: 'out', group: 'room' });
    }).then(function () {
      if (R !== my || R.busy || R.done) return;
      H.folk.hop(R.guest, 0.14); H.folk.look(R.guest, 0.8);
      R.mut = 0; mutter(['풀렸다! …그런데 이번엔 제가 너무 커요.']);
    });
  }

  // 문틀이 문을 통과할 크기일 때: 안고 문으로
  function tryExit() {
    if (R.busy || R.done) return;
    var res = L.exit(R.ctx.state, ratio()), my = R, g = R.guest, f = R.frame;
    if (res === 'stuck') return;
    R.busy = true; R.carry = true; var unlock = H.input.lock();
    // 손님이 문틀을 들어 올린다
    var held = f.scl.slice();
    H.sfx('pop');
    H.anim(0.35, function (k) { f.pos = [H.lerp(0, -0.05, k), H.lerp(0, 0.12, k), H.lerp(FZ, FZ + 0.25, k)]; }, { group: 'room' }).then(function () {
      if (R !== my) return;
      var p0 = g.pos.slice();
      return H.folk.walkTo(g, [0, 0, DOOR_Z + 0.55], 1.1).then(function () { return p0; });
    }).then(function (p0) {
      if (R !== my) return;
      if (res === 'locked') {
        // 빗장에 걸려 쿵
        H.sfx('thud'); H.door.rattle(R.door); H.sfx('blocked', { delay: 0.05 });
        var b = R.bolt;
        H.anim(0.5, function (k, r) { b.rot[2] = Math.sin(r * Math.PI * 6) * 0.25 * (1 - r); }, { ease: 'linear', group: 'room' });
        return H.anim(0.35, function (k, r) { g.pos[2] = DOOR_Z + 0.55 + Math.sin(r * Math.PI) * 0.12; g.data.tilt = -Math.sin(r * Math.PI) * 0.2; }, { ease: 'out', group: 'room' })
          .then(function () { return H.after(0.3, function () {}); })
          .then(function () { if (R !== my) return; return H.folk.walkTo(g, p0, 0.9); })
          .then(function () {
            if (R !== my) return;
            f.pos = [0, 0, FZ]; R.carry = false; R.busy = false; unlock();
            R.ctx.state.bumped = (R.ctx.state.bumped || 0) + 1; R.ctx.save();
          });
      }
      // 나간다
      R.ctx.state.done = true; R.ctx.save(); R.done = true;
      return H.door.open(R.door, 1.35, 0.7).then(function () {
        if (R !== my) return;
        return H.say([{ who: '한아름', text: '세일하길래 제일 큰 걸로 샀거든요.' }, { who: '한아름', text: '…작은 것도 괜찮네요.' }]);
      }).then(function () {
        if (R !== my) return;
        var fz0 = f.pos[2];
        H.anim(1.1, function (k) { f.pos[2] = fz0 - k * 1.4; }, { ease: 'linear', group: 'room' });
        return H.folk.walkOut(g, [0, -1], 1.4, 1.1);
      }).then(function () {
        if (R !== my) return;
        f.visible = false; unlock(); R.busy = false;
        return H.solve('413');
      });
    });
    // f.scl 은 들고 있는 동안 그대로(배율이 바뀌어도)
    R.heldScl = held;
  }

  function fallback() {
    if (!R || R.dial || R.done) return;
    // 벽에 붙은 돋보기 손잡이: 위(+)·아래(−)
    var d = R.dial = H.group({ name: 'dial', pos: [1.17, 1.2, 0.75], rot: [0, -Math.PI / 2, 0] });
    d.add(H.box(0.2, 0.5, 0.04, { albedo: 0.3 }));
    function lens(name, y, sign) {
      var n = H.group({ name: name, label: sign > 0 ? '돋보기 +' : '돋보기 −', pos: [0, y, 0.04], onClick: function () {
        var st = R.ctx.state, res = L.turnDial(st.dial, sign);
        if (res.blocked) { H.sfx('blocked'); H.wobble(d, 'pos', 1, 0.3, function (q) { return Math.sin(q * Math.PI * 6) * 0.012 * (1 - q); }); return; }   // 끝까지 돌림
        st.dial = res.dial; R.ctx.save(); H.progressed();
        H.sfx('click'); H.sfx('strain413', { f: sign * 20 });
        H.wobble(n, 'rot', 2, 0.35, function (q) { return -sign * Math.sin(q * Math.PI) * 0.8; });
      } });
      n.add(H.cyl(0.075, 0.075, 0.03, 18, { rot: [Math.PI / 2, 0, 0], albedo: 0.9, emissive: 0.15 }));
      n.add(H.cyl(0.06, 0.06, 0.032, 18, { rot: [Math.PI / 2, 0, 0], pos: [0, 0, 0.004], albedo: 0.55 }));
      n.add(H.box(0.07, 0.014, 0.01, { pos: [0, 0, 0.024], albedo: 0.05 }));
      if (sign > 0) n.add(H.box(0.014, 0.07, 0.01, { pos: [0, 0, 0.024], albedo: 0.05 }));
      d.add(n);
    }
    lens('dialPlus', 0.13, 1); lens('dialMinus', -0.13, -1);
    H.scene.add(d);
  }

  H.room({
    id: '413',
    palette: { ink: '#0a1516', paper: '#b5dcdc', accent: '#ff9d5c' },
    cursor: 'zoom-in',
    initialState: function () { return { bolt: false, dial: 0, done: false }; },
    hints: [
      { draw: function (c, w, h, t, col) {   // 문틀 > 문
        c.fillStyle = col.ink; c.fillRect(6, 6, 34, 50); c.fillStyle = col.paper; c.fillRect(11, 11, 24, 45);
        c.fillStyle = col.ink; c.fillRect(48, 22, 20, 34); c.fillStyle = col.paper; c.fillRect(51, 25, 14, 31);
        c.fillStyle = col.ink; c.fillRect(60, 40, 2, 2);
        H.glyph.arrow(c, 36, 30, 54, 30, { ink: col.ink, head: 4 });
      } },
      { draw: function (c, w, h, t, col) {   // ⌘/Ctrl 와 +, −
        var ph = (t % 4) < 2;
        H.glyph.key(c, 4, 10, '⌘', { ink: col.ink, fill: col.paper }); H.glyph.key(c, 4, 34, 'Ctrl', { ink: col.ink, fill: col.paper });
        H.glyph.key(c, 46, 22, ph ? '+' : '−', { ink: col.ink, fill: col.paper });
        c.fillStyle = col.ink; c.fillRect(37, 30, 6, 2);
      } },
      { draw: function (c, w, h, t, col) {   // 돋보기 손잡이
        c.fillStyle = col.ink; c.fillRect(30, 6, 16, 50);
        [18, 42].forEach(function (y, i) { c.fillStyle = col.paper; c.beginPath(); c.arc(38, y, 7, 0, 7); c.fill(); c.fillStyle = col.ink; c.fillRect(34, y - 1, 9, 2); if (!i) c.fillRect(37, y - 4, 2, 9); });
      } }
    ],
    fallback: function () { fallback(); },
    ambient: H.audio.roomTone(380, 0.01),
    build: build,
    enter: function (ctx) {
      if (R.done) return;
      // 터치 기기면 처음부터 대체 도구
      if (H.touch) H.hint.unsupported('touch');
      if (ctx.first) H.after(1.0, function () { if (R && !R.busy) { H.sfx('strain413'); H.folk.hop(R.guest, 0.04); } });
    },
    update: function (dt) {
      if (!R) return;
      var sm = sample(); R.track = L.track(R.track, sm); R.zoom = L.measure(R.track, sm);
      var r = ratio();
      if (R.carry) { R.frame.scl = R.heldScl || R.frame.scl; applyScale(r, dt); return; }
      applyScale(r, dt);
      if (R.done || R.busy) return;
      // 중간 반응: 커질 때 삐걱·금 가는 소리, 처음 들어갈 만해지면 덜컹
      var push = H.clamp((R.m - 1) / 0.4, 0, 1);
      if (push > R.cracked + 0.25) { R.cracked = push; H.sfx('crack413', { pan: R.cracked > 0.5 ? 0.6 : -0.6 }); H.progressed(); }
      if (push < 0.05) R.cracked = 0;
      if (L.canUnbolt(r) && !R.sawBig) { R.sawBig = true; H.progressed(); H.sfx('pop', { pan: 0.2 }); }
      if (L.fits(r)) {
        if (!R.fitShown) { R.fitShown = true; H.progressed(); H.after(0.6, function () { if (R && !R.busy && !R.done && L.fits(ratio())) tryExit(); }); }
      } else if (r > L.FIT + 0.05) R.fitShown = false;
    },
    leave: function () { if (R) R.offs.forEach(function (f) { f(); }); R = null; }
  });
})();
