// 503호 고장난 — 껐다 켜기. 진짜 오프라인, 새로고침(재부팅), 두꺼비집 셋 다 정답.
// 규칙은 js/logic/r503.js. 확인 요청은 이 방에 있을 때만, 자기 주소로만 보낸다.
(function () {
  'use strict';
  var L = H.logic.r503;
  var BX = [-0.95, 0, 0.95], BY = 1.95, BZ = -0.7;     // 전등 셋
  var R = null;

  // 새로고침하면 첫 화면 문을 거치지 않고 캄캄한 503호로(이 방만 예외)
  var prevBoot = H.hooks.boot;
  H.hooks.boot = function (route) {
    if (route === '503' && H.store.session.get('503') === '1') return true;
    return prevBoot ? prevBoot(route) : false;
  };

  H.audio.define('zap503', function (t, o, k) { k.noise(t, 0.001, 0.3, 0.18, { f: 1800, q: 0.8 }, { rev: 0.4, pan: o.pan }); k.tone('square', 180, t, 0.001, 0.08, 0.15, { to: 120 }); });
  H.audio.define('down503', function (t, o, k) { k.tone('sine', 420, t, 0.005, 0.22, 0.9, { to: 110, rev: 1 }); k.noise(t, 0.002, 0.2, 0.15, { type: 'lowpass', f: 500 }, {}); });
  H.audio.define('up503', function (t, o, k) { k.tone('sine', 160, t, 0.05, 0.16, 0.6, { to: 520, rev: 1 }); });
  H.audio.define('star503', function (t, o, k) { k.tone('sine', o.f || 1040, t, 0.03, 0.035, 1.2, { rev: 1.6, pan: o.pan }); });
  H.audio.define('screw503', function (t, o, k) { for (var i = 0; i < 4; i++) k.noise(t + i * 0.09, 0.001, 0.09, 0.03, { f: 1300 + i * 80, q: 3 }, { pan: o.pan }); });

  // 기계실 웅웅(100Hz 위)과 지직
  function hum(ac, out) {
    var o = ac.createOscillator(), g = ac.createGain(), f = ac.createBiquadFilter();
    o.type = 'sawtooth'; o.frequency.value = 120; f.type = 'lowpass'; f.frequency.value = 380; g.gain.value = 0.012;
    o.connect(f); f.connect(g); g.connect(out); o.start();
    return function () { o.stop(); };
  }

  function stateNow() { return { offline: R.offline, bootAt: R.bootAt }; }
  function isDark() { return L.dark(stateNow(), Date.now()); }

  // ---------- 장면 ----------
  function bulbNode(i) {
    var g = H.group({ name: 'bulb' + i, label: '전등', pos: [BX[i], BY, BZ], onClick: function () { twist(i); } });
    g.add(H.cyl(0.006, 0.006, 0.66, 6, { pos: [0, 0.37, 0], albedo: 0.2 }));              // 전선
    g.add(H.cyl(0.045, 0.045, 0.09, 12, { pos: [0, 0.0, 0], albedo: 0.3 }));                // 소켓
    var screw = H.group({ name: 'screw' });
    for (var k = 0; k < 3; k++) screw.add(H.cyl(0.034, 0.034, 0.012, 10, { pos: [0, -0.06 - k * 0.018, 0], albedo: 0.7 }));
    var glass = H.sphere(0.085, 14, 10, { name: 'glass' + i, pos: [0, -0.17, 0], albedo: 1, emissive: 1, glow: 0.65 });
    screw.add(glass);
    screw.add(H.cyl(0.003, 0.003, 0.08, 4, { pos: [0, -0.15, 0], albedo: 0.1, outline: false }));   // 필라멘트
    g.add(screw);
    g.data.screw = screw; g.data.glass = glass;
    return g;
  }

  function build(ctx) {
    var S = H.scene, st = ctx.state;
    R = { ctx: ctx, offs: [], busy: false, offline: false, bootAt: null, probe: null, idle: 0, dark: false, starK: 0, sparkT: 0,
      done: H.progress.isSolved(H.hotel.state(), '503'), stars: [], lights: [] };
    S.fog = 0.03;
    S.shadow = { pos: [0, 2.55, 0.4], target: [0, 0, -1], fov: 110, range: 7, intensity: 0.9, color: [1, 0.97, 0.85] };

    var conc = H.pattern(32, 32, function (c, w, h) { c.fillStyle = '#fff'; c.fillRect(0, 0, w, h); var r = H.rng(5); c.fillStyle = '#c0c0c0'; for (var i = 0; i < 40; i++) c.fillRect(r() * w | 0, r() * h | 0, 1, 1); c.fillStyle = '#9a9a9a'; c.fillRect(0, 15, w, 1); c.fillRect(15, 0, 1, 15); c.fillRect(31, 16, 1, 16); });
    var fl = H.plane(5, 5, { up: true, pos: [0, 0, -0.3], albedo: 0.38, repeat: [5, 5] }); fl.mat.map = conc; S.add(fl);
    function wall(w, h, pos, rot) { var p = H.plane(w, h, { pos: pos, rot: rot, albedo: 0.5, repeat: [w / 0.7, h / 0.7] }); p.mat.map = conc; S.add(p); return p; }
    wall(4.4, 2.7, [0, 1.35, -1.8], [0, 0, 0]);
    wall(4, 2.7, [-2.2, 1.35, 0.1], [0, Math.PI / 2, 0]);
    wall(4, 2.7, [2.2, 1.35, 0.1], [0, -Math.PI / 2, 0]);
    var ceil = H.plane(4.4, 4, { pos: [0, 2.7, 0.1], rot: [Math.PI / 2, 0, 0], albedo: 0.32 }); S.add(ceil);
    // 배관
    S.add(H.cyl(0.06, 0.06, 4.4, 10, { pos: [0, 2.5, -1.7], rot: [0, 0, Math.PI / 2], albedo: 0.45 }));
    S.add(H.cyl(0.04, 0.04, 2.5, 8, { pos: [2.1, 1.25, -1.7], albedo: 0.45 }));

    // 전등 셋
    R.bulbs = [0, 1, 2].map(function (i) { var b = bulbNode(i); S.add(b); return b; });
    R.lights = BX.map(function (x, i) { return S.light({ pos: [x, BY - 0.25, BZ + 0.1], intensity: i === 1 ? 1.0 : 0.7, range: 3.6, accent: 0.05, color: [1, 0.96, 0.82] }); });
    if (st.removed) { R.bulbs[L.REAL].data.screw.visible = false; R.lights[L.REAL].intensity = 0; }
    // 가운데 전등에서 튀는 불꽃
    R.sparks = [];
    for (var k = 0; k < 5; k++) { var sp = H.box(0.012, 0.05, 0.012, { albedo: 1, glow: 1, emissive: 1, outline: false, castShadow: false }); sp.visible = false; S.add(sp); R.sparks.push(sp); }

    // 야광별(천장). 진짜 전등 위에 셋이 모여 있다.
    // 2026-12-16 평가 2회차: 가는 + 모양이 천장에 눌려(비스듬히 보여) 금·벌레처럼 보였다 →
    // 굵은 도트 오각별(11x11, 획 2텍셀 이상), 빛 없이 밝게(unlit), 카메라 쪽으로 기울여 붙이고, 셋이 안 겹치게 벌린다
    var STAR = ['.....#.....', '....###....', '....###....', '###########', '.#########.', '..#######..', '...#####...', '..#######..', '..###.###..', '.###...###.', '.##.....##.'];
    var starPos = [[BX[0] - 0.29, BZ + 0.06], [BX[0] + 0.01, BZ - 0.18], [BX[0] + 0.3, BZ + 0.08],
      [0.25, -1.4], [-0.3, 0.5], [1.4, -1.3], [0.7, 0.6], [1.7, 0.2], [-1.6, -1.4]];
    starPos.forEach(function (p, i) {
      var s = H.canvasPlane(11, 11, function (c) { c.fillStyle = '#fff'; STAR.forEach(function (row, y) { for (var x = 0; x < 11; x++) if (row.charAt(x) === '#') c.fillRect(x, y, 1, 1); }); },
        { scale: i < 3 ? 0.02 : 0.017, pos: [p[0], 2.6, p[1]], rot: [Math.PI / 2 - 0.75, 0, 0], albedo: 0.3, unlit: true, outline: false, castShadow: false });
      s.data.delay = [0.2, 0.9, 1.6, 2.4, 3.0, 3.5, 4.1, 4.5, 4.9][i]; s.data.on = false;
      S.add(s); R.stars.push(s);
    });
    // 모인 별 셋이 그 아래 전등을 비춘다(2026-12-16 평가 3회차: 어두울 때 맞는 전등이 거의 안 보였음). 어두울 때만 별빛을 따라 켜짐
    R.starLight = S.light({ pos: [BX[0], BY + 0.35, BZ + 0.12], intensity: 0, range: 1.1, accent: 0.6, color: [0.55, 1, 0.68] });

    // 공유기(와이파이 무늬가 빛남) — 전선이 가운데 전등으로 이어진다
    var router = R.router = H.group({ name: 'router', label: '공유기', pos: [0.75, 0.95, -1.62], onClick: clickRouter });
    router.add(H.box(0.5, 0.1, 0.3, { albedo: 0.82 }));
    [-0.18, 0.18].forEach(function (x, i) { router.add(H.cyl(0.012, 0.012, 0.32, 6, { pos: [x, 0.2, -0.1], rot: [0, 0, i ? -0.25 : 0.25], albedo: 0.3 })); });
    var wifi = R.wifi = H.canvasPlane(24, 16, function (c) { c.clearRect(0, 0, 24, 16); H.glyph.wifi(c, 12, 14, 12, { ink: '#fff' }); }, { scale: 0.012, pos: [0, 0.0, 0.152], albedo: 1, glow: 1, mapGlow: true, outline: false });
    router.add(wifi);
    for (var j = 0; j < 4; j++) router.add(H.box(0.02, 0.012, 0.005, { name: 'led' + j, pos: [-0.2 + j * 0.04, -0.03, 0.152], albedo: 1, glow: 0.8, emissive: 1, outline: false }));
    S.add(router);
    S.add(H.box(0.9, 0.04, 0.4, { pos: [0.75, 0.88, -1.6], albedo: 0.4 }));                // 선반
    S.add(H.box(0.04, 0.3, 0.04, { pos: [0.4, 0.72, -1.45], albedo: 0.3 })); S.add(H.box(0.04, 0.3, 0.04, { pos: [1.1, 0.72, -1.45], albedo: 0.3 }));
    // 전선: 가운데 전등 → 천장 → 벽 → 공유기
    S.add(H.box(0.015, 0.015, 1.05, { pos: [0, 2.66, -1.22], albedo: 0.15 }));
    S.add(H.box(0.015, 1.7, 0.015, { pos: [0.55, 1.8, -1.76], albedo: 0.15 }));
    S.add(H.box(0.55, 0.015, 0.015, { pos: [0.28, 2.66, -1.76], albedo: 0.15 }));

    // 부러진 벽 스위치(장난)
    var sw = H.group({ name: 'switch', label: '스위치', pos: [-1.45, 1.25, -1.78], onClick: function () {
      H.sfx('click'); var t = sw.find('toggle'); H.anim(0.4, function (k, r) { t.rot[0] = 0.9 + Math.sin(r * Math.PI * 3) * 0.3 * (1 - r); }, { ease: 'linear', group: 'room' });
      if (!R.done && !R.saidSwitch) { R.saidSwitch = true; H.folk.hop(R.guest, 0.04); H.say({ who: '고장난', text: '그거 부러졌어요. 저처럼요.' }); }
    } });
    sw.add(H.box(0.12, 0.18, 0.02, { albedo: 0.85 }));
    sw.add(H.box(0.03, 0.06, 0.03, { name: 'toggle', pos: [0, -0.02, 0.025], rot: [0.9, 0, 0], albedo: 0.6 }));
    S.add(sw);

    // 두꺼비집(처음엔 잠김)
    var bk = R.breaker = H.group({ name: 'breaker', label: '두꺼비집', pos: [-1.0, 1.25, -1.76], onClick: clickBreaker });
    bk.add(H.box(0.4, 0.5, 0.08, { albedo: 0.5 }));
    var lid = R.lid = H.group({ name: 'lid', pos: [-0.2, 0, 0.045] });
    lid.add(H.box(0.4, 0.5, 0.02, { pos: [0.2, 0, 0], albedo: 0.62 }));
    // 번개: 가는 선이 "ㄲ/?" 같은 얼룩으로 보였다 → 굵은 번개를 뚜껑 가득(테두리 세모 = 전기 조심)
    lid.add(H.canvasPlane(24, 24, function (c) {
      c.fillStyle = '#fff'; c.fillRect(0, 0, 24, 24); c.fillStyle = '#000';
      c.beginPath(); c.moveTo(14, 1); c.lineTo(4, 13); c.lineTo(11, 13); c.lineTo(8, 23); c.lineTo(20, 9); c.lineTo(13, 9); c.lineTo(16, 1); c.closePath(); c.fill();
    }, { scale: 0.013, pos: [0.2, 0.06, 0.012], albedo: 0.95, emissive: 0.2 }));
    bk.add(lid);
    var lever = R.lever = H.group({ name: 'lever', pos: [0, -0.02, 0.03] });
    lever.add(H.box(0.16, 0.06, 0.04, { albedo: 0.3 }));
    lever.add(H.box(0.04, 0.16, 0.04, { name: 'handle', pos: [0, 0.08, 0.02], albedo: 0.85, emissive: 0.1 }));
    bk.add(lever);
    S.add(bk);
    if (st.breakerOpen) lid.rot[1] = -1.9;

    // 부팅 막대(재부팅 동안 빛남)
    R.bar = H.canvasPlane(66, 10, function () {}, { name: 'bootBar', scale: 0.016, pos: [0, 2.25, -1.78], albedo: 1, mapGlow: true, glow: 1, outline: false });
    R.bar.visible = false; S.add(R.bar);

    // 나가는 문(왼쪽 벽)
    var door = R.door = H.door.build({ name: 'exit', pos: [-2.18, 0, -0.2], rot: [0, Math.PI / 2, 0], plateText: ['#503'], lampOn: true, label: '복도로', panelAlbedo: 0.45, frameAlbedo: 0.3,
      onClick: function () { if (R.busy) return; H.door.open(door, 1.2, 0.6); H.go('hall', { focus: '503' }); } });
    door.pickable = true; S.add(door);

    // 손님(빙글빙글)
    var g = R.guest = H.folk.make('progress', { scale: 1.05, name: 'guest', label: '고장난', onClick: clickGuest });
    g.pos = [1.35, 0, -0.55]; g.rot = [0, -0.35, 0]; H.folk.idle(g, { bob: 0.02, speed: 1.4 });
    S.add(g);
    if (R.done) { g.visible = false; R.bulbs[L.REAL].data.screw.visible = false; R.lights[L.REAL].intensity = 0; }

    H.camera.set({ pos: [0, 1.3, 2.35], target: [0, 1.5, -1.0], fov: 58, parallax: 0.08 });
    setLit(true, true);
  }

  // ---------- 밝음·어둠 ----------
  function setLit(on, instant) {
    var S = H.scene;
    R.dark = !on;
    S.ambient = on ? [0.36, 0.35, 0.27] : [0.035, 0.035, 0.03];
    S.look = on ? { exposure: 1.15, gamma: 1, ao: 0.7, darkEdge: 0.4, bg: 0 } : { exposure: 1.1, gamma: 1, ao: 0.4, darkEdge: 0.15, bg: 0 };
    S.lamp = on ? { on: true, intensity: 0.55, range: 3, color: [1, 0.96, 0.85], accent: 0, offset: 0.6, follow: 9 } : { on: true, intensity: 0.0, range: 1.6, color: [0.8, 1, 0.85], accent: 0.15, offset: 0.4, follow: 6 };
    S.shadow.intensity = on ? 0.9 : 0;
    R.bulbs.forEach(function (b, i) {
      var lit = on && b.data.screw.visible;
      b.data.glass.mat.emissive = lit ? 1 : 0.16; b.data.glass.mat.glow = lit ? (i === 1 ? 0.45 : 0.2) : 0; b.data.glass.mat.albedo = lit ? 1 : 0.55;
      R.lights[i].intensity = lit ? (i === 1 ? 1.0 : 0.7) : 0;
    });
    var dl = R.door.find('lamp'); if (dl) H.door.setLamp(dl, on);
    R.wifi.mat.glow = on ? 1 : 0; R.wifi.mat.albedo = on ? 1 : 0.2;
    R.router.walk(function (n) { if (/^led/.test(n.name)) { n.mat.glow = on ? 0.8 : 0; n.mat.emissive = on ? 1 : 0; } });
    R.sparks.forEach(function (s) { s.visible = false; });
    if (on) { R.stars.forEach(function (s) { s.mat.glow = 0; s.mat.emissive = 0; s.mat.albedo = 0.3; s.data.on = false; }); R.starK = 0; }
    else R.starK = 0;
    if (R.starLight) R.starLight.intensity = 0;
    if (glowText()) glowText().style.display = on ? 'none' : '';
    H.audio.ambient(on && !R.done ? hum : null);
  }

  function goDark(cause) {
    if (R.dark || R.done) return;
    setLit(false);
    H.sfx('down503'); H.flash = 0;
    R.ctx.state.darkened = (R.ctx.state.darkened || 0) + 1; R.ctx.save();
    H.progressed(); R.idle = 0;
    R.darkAt = performance.now();
    if (cause === 'boot') { R.bar.visible = true; }
    followHint();
  }
  // 룸서비스 카드가 열린 채 어둠·밝음·전등 빼기로 단계가 바뀌면 카드도 새 단계로(2026-12-16 평가 3회차: 밝을 때 연 카드가 어둠 단계로 안 넘어감)
  function followHint() {
    if (!H.hint || !H.hint.isOpen() || !H.hintSource) return;
    var now = H.hint.current(), src = H.hintSource('503', R.ctx);
    if (now && src && now.stage !== src.stage) H.hint.open();
  }
  function powerBack() {
    if (!R.dark || R.busy) return;
    var res = L.powerBack(R.ctx.state);
    R.bar.visible = false; R.bootAt = null;
    if (res === 'solved') { reboot(); return; }
    H.sfx('up503');
    setLit(true);
    followHint();
  }

  // 손님 재부팅 → 퇴실
  function reboot() {
    var my = R, g = R.guest;
    R.busy = true; var unlock = H.input.lock();
    R.ctx.state.done = true; R.ctx.save(); R.done = true;
    H.store.session.remove('503');
    H.sfx('up503');
    setLit(true);
    H.audio.ambient(null);
    H.anim(0.5, function (k) { H.flash = (1 - k) * 0.6; }, { group: 'room' });
    H.folk.vanish(g, 0.25).then(function () { return H.after(0.5, function () {}); }).then(function () {
      if (R !== my) return;
      g.scl = [1, 1, 1];
      return H.folk.appear(g, 0.45);
    }).then(function () {
      if (R !== my) return;
      H.folk.hop(g, 0.12);
      return H.say([{ who: '고장난', text: '껐다 켜니까 되네요.' }, { who: '고장난', text: '이 전등은 이제 쉬어도 돼요.' }]);
    }).then(function () {
      if (R !== my) return;
      return H.folk.walkTo(g, [-1.6, 0, -0.2], 1.6);
    }).then(function () {
      if (R !== my) return;
      return H.door.open(R.door, 1.3, 0.7);
    }).then(function () {
      if (R !== my) return;
      return H.folk.walkOut(g, [-1, 0], 0.9, 0.9);
    }).then(function () {
      if (R !== my) return;
      unlock(); R.busy = false;
      return H.solve('503');
    });
  }

  // ---------- 누르기 ----------
  function twist(i) {
    if (R.busy) return;
    var b = R.bulbs[i], st = R.ctx.state, res = L.twist(st, i, isDark()), my = R;
    if (res === 'none') { H.sfx('tick'); return; }
    if (res === 'shock') {
      H.sfx('zap503', { pan: BX[i] / 2 }); H.sfx('static', { dur: 0.3 });
      H.anim(0.35, function (k, r) { H.flash = (1 - r) * 0.85 * (Math.sin(r * 40) > 0 ? 1 : 0.4); }, { ease: 'linear', group: 'room' }).then(function () { H.flash = 0; });
      var c0 = H.camera.pos.slice();
      H.anim(0.3, function (k, r) { H.camera.pos = [c0[0] + Math.sin(r * 60) * 0.03 * (1 - r), c0[1] + Math.cos(r * 47) * 0.02 * (1 - r), c0[2]]; }, { ease: 'linear', group: 'room' }).then(function () { H.camera.pos = c0; });
      H.folk.hop(R.guest, 0.08);
      R.shocks = (R.shocks || 0) + 1;
      if (R.shocks === 2) H.say({ who: '고장난', text: '전기부터 끊어야 할 텐데요…' });
      return;
    }
    R.busy = true;
    var s = b.data.screw, a0 = s.rot[1];
    H.sfx('screw503', { pan: BX[i] / 2 });
    if (res === 'spin') {
      // 헛돈다: 나사가 도는 것은 어둠 속에서 안 보여서(2026-12-16 평가 3회차: 틀린 전등 무반응) 전구가 소켓에서 흔들리고 딸깍딸깍 헛도는 소리
      H.sfx('tick', { delay: 0.25, pan: BX[i] / 2 }); H.sfx('tick', { delay: 0.5, pan: BX[i] / 2 });
      H.wobble(s, 'rot', 2, 0.8, function (r) { return Math.sin(r * Math.PI * 5) * 0.35 * (1 - r); });   // 소켓에서 헐겁게 덜걱
      H.anim(0.9, function (k) { s.rot[1] = a0 + k * Math.PI * 4; }, { ease: 'inOut', group: 'room' }).then(function () { if (R === my) R.busy = false; });
      return;
    }
    // 진짜: 돌아서 빠진다
    H.anim(0.9, function (k) { s.rot[1] = a0 + k * Math.PI * 4; s.pos[1] = -k * 0.07; }, { ease: 'inOut', group: 'room' }).then(function () {
      if (R !== my) return;
      s.visible = false; H.sfx('pop');
      st.removed = true; st.removedAt = Date.now(); R.ctx.save(); H.progressed();
      R.removedAt = Date.now();
      if (R.starLight) R.starLight.intensity = 0;
      H.hand.hold({ id: 'bulb503', label: '전등', draw: function (c) {
        c.fillStyle = '#fff'; c.beginPath(); c.arc(24, 18, 12, 0, 7); c.fill(); c.fillStyle = '#000'; c.fillRect(18, 30, 12, 3); c.fillRect(19, 34, 10, 2); c.fillRect(20, 37, 8, 2);
        c.fillStyle = '#888'; c.fillRect(23, 12, 2, 10);
      } });
      R.busy = false;
      followHint();
    });
  }
  function clickRouter() {
    if (R.busy) return;
    H.sfx('static', { dur: 0.25, pan: 0.4 });
    var w = R.wifi, on = !R.dark;
    H.anim(0.4, function (k, r) { w.mat.glow = on ? (Math.sin(r * 30) > 0 ? 1 : 0.2) : 0; }, { ease: 'linear', group: 'room' }).then(function () { w.mat.glow = R && !R.dark ? 1 : 0; });
  }
  function clickGuest() {
    if (R.busy || R.done) return;
    H.folk.hop(R.guest, 0.06);
    R.guestClicks = (R.guestClicks || 0) + 1;
    if (R.guestClicks % 2 === 1) H.say({ who: '고장난', text: R.dark ? '…조용하네요. 좋다.' : '잠시만요… 아직 로딩 중이에요.' });
  }
  function openBreaker(silent) {
    var st = R.ctx.state;
    if (st.breakerOpen) return;
    st.breakerOpen = true; R.ctx.save();
    if (!silent) H.sfx('creak', { dur: 0.5, pan: -0.4 });
    H.tween(R.lid.rot, { 1: -1.9 }, 0.5, { ease: 'out', group: 'room' });
  }
  function rattleBreaker() {
    var b = R.breaker; H.sfx('blocked', { pan: -0.4 });
    H.anim(0.45, function (k, r) { b.rot[2] = Math.sin(r * Math.PI * 7) * 0.04 * (1 - r); }, { ease: 'linear', group: 'room' });
  }
  function clickBreaker() {
    if (R.busy || R.done) return;
    var st = R.ctx.state;
    if (!st.breakerOpen && !(st.removed && R.dark)) { rattleBreaker(); return; }
    if (!st.breakerOpen) openBreaker();
    var h = R.lever;
    H.sfx('thud', { pan: -0.4 });
    H.anim(0.2, function (k) { h.rot[0] = k * Math.PI; }, { ease: 'out', group: 'room' }).then(function () { H.anim(0.3, function (k) { h.rot[0] = Math.PI * (1 - k); }, { ease: 'inOut', group: 'room', delay: 0.4 }); });
    if (R.dark) {
      // 캄캄한데 전등을 뺐다 → 비상 전원으로 손님을 깨운다. 아직이면 재부팅 시간을 처음부터
      if (st.removed) { R.offline = false; R.dark = true; R.bootAt = null; powerBack(); return; }
      R.bootAt = Date.now(); R.bar.visible = true; return;
    }
    R.bootAt = Date.now();
    goDark('boot');
  }

  // ---------- 야광 글씨(DOM, 선택하면 켜짐) ----------
  function glowText() { return R && R.textEl; }
  function makeGlowText() {
    var ov = document.getElementById('overlay');
    var el = R.textEl = H.el('div', 'r503-glow', ov);
    el.textContent = '가운데 말고, 별이 세 개 모인 쪽.';
    el.style.cssText = 'position:absolute;left:0;top:0;transform-origin:0 0;user-select:text;-webkit-user-select:text;cursor:text;font-family:Galmuri11;' +
      'font-size:calc(var(--u)*3.2);line-height:1.4;color:rgba(125,255,154,0.035);white-space:nowrap;display:none;';
    var css = R.css = H.el('style', '', document.head);
    css.textContent = '.r503-glow::selection{color:#7dff9a;background:transparent;text-shadow:0 0 calc(var(--u)*0.8) #7dff9a;}';
    // 글씨 판은 전등 셋보다 아래 벽에(2026-12-16 평가 3회차: 1.95m에 있을 때 보이지 않는 글씨 층이 가운데 전등을 덮어 어둠 속에서 눌리지 않았다)
    R.wallAnchor = H.box(1.4, 0.2, 0.01, { pos: [-0.55, 1.6, -1.79], albedo: 0.5, outline: false, castShadow: false });
    R.wallAnchor.visible = true; R.wallAnchor.mat.albedo = 0.5; H.scene.add(R.wallAnchor);
    var onSel = function () {
      var s = window.getSelection && window.getSelection();
      if (s && !s.isCollapsed && s.containsNode && s.containsNode(el, true) && R.dark && !R.readText) { R.readText = true; H.progressed(); H.sfx('star503', { f: 880 }); }
    };
    document.addEventListener('selectionchange', onSel);
    R.offs.push(function () { document.removeEventListener('selectionchange', onSel); el.remove(); css.remove(); });
  }

  // ---------- 연결 확인 ----------
  function selfUrl() { return location.href.split('#')[0]; }
  function startProbe() {
    var http = /^https?:$/.test(location.protocol);
    var on = function () { recheck(); }, off = function () { recheck(); };
    window.addEventListener('online', on); window.addEventListener('offline', off);
    R.offs.push(function () { window.removeEventListener('online', on); window.removeEventListener('offline', off); });
    if (!http) return;
    var my = R;
    var timer = setInterval(function () {
      if (R !== my || navigator.onLine === false) return;   // 브라우저가 이미 오프라인이라고 하면 묻지 않는다
      var u = selfUrl();
      fetch(u, { method: 'HEAD', cache: 'no-store' }).then(function (r) { if (R === my) { R.probe = L.probe(R.probe, true); recheck(); } })
        .catch(function () { if (R === my) { R.probe = L.probe(R.probe, false); recheck(); } });
    }, 3000);
    R.offs.push(function () { clearInterval(timer); });
  }
  function recheck() {
    if (!R) return;
    var off = navigator.onLine === false || !!(R.probe && R.probe.offline);
    if (off === R.offline) return;
    R.offline = off;
    if (off) { R.bootAt = null; R.bar.visible = false; goDark('offline'); }
    else if (!isDark()) powerBack();
  }

  function fallback() { if (R && !R.done) openBreaker(); }

  H.room({
    id: '503',
    palette: { ink: '#14120a', paper: '#e6dc9c', accent: '#7dff9a' },
    cursor: 'progress',
    initialState: function () { return { removed: false, breakerOpen: false, done: false }; },
    hints: [
      { draw: function (c, w, h, t, col) {   // 전선이 이어진 공유기
        c.fillStyle = col.ink; c.fillRect(6, 4, 2, 12); c.beginPath(); c.arc(7, 20, 5, 0, 7); c.fill();
        c.fillRect(7, 2, 50, 2); c.fillRect(56, 2, 2, 34);
        c.fillRect(40, 36, 32, 10); c.fillRect(44, 28, 2, 8); c.fillRect(66, 28, 2, 8);
        H.glyph.wifi(c, 56, 34, 12, { ink: col.ink });
      } },
      { draw: function (c, w, h, t, col) {   // 와이파이에 빗금
        H.glyph.wifi(c, 38, 44, 30, { ink: col.ink });
        if ((t % 2) < 1.3) H.glyph.cross(c, 16, 10, 44, 40, { ink: col.ink, width: 4 });
      } },
      { draw: function (c, w, h, t, col) {   // 벽의 두꺼비집이 열림
        c.fillStyle = col.ink; c.fillRect(24, 8, 30, 44); c.fillStyle = col.paper; c.fillRect(27, 11, 24, 38);
        c.fillStyle = col.ink; c.fillRect(34, 22 + ((t * 2 | 0) % 2) * 8, 10, 6);
        c.fillRect(10, 8, 12, 44);
      } }
    ],
    fallback: function () { fallback(); },
    build: build,
    enter: function (ctx) {
      if (R.done) { setLit(true); H.audio.ambient(null); return; }
      // 퇴실 연출 도중 페이지가 닫혔던 경우(예: 연결이 돌아오자마자 새로고침): 불 켜진 채 이어서 내보낸다
      if (L.resumeReboot(ctx.state, R.done)) { reboot(); return; }
      H.store.session.set('503', '1');
      makeGlowText();
      startProbe();
      // 새로고침으로 들어왔으면 껐다 켠 것: 캄캄한 채 15초 부팅
      var reload = ctx.from == null;
      R.offline = navigator.onLine === false;
      if (R.offline) goDark('offline');
      else if (reload) { R.bootAt = Date.now(); goDark('boot'); }
      if (ctx.state.breakerOpen) R.lid.rot[1] = -1.9;
    },
    update: function (dt, t) {
      if (!R) return;
      var now = Date.now();
      // 부팅 막대
      if (R.bootAt != null) {
        var k = L.boot(R.bootAt, now);
        R.bar.redraw(function (c, w, h) { c.fillStyle = '#000'; c.fillRect(0, 0, w, h); c.fillStyle = '#fff'; c.fillRect(0, 0, w, 1); c.fillRect(0, h - 1, w, 1); c.fillRect(0, 0, 1, h); c.fillRect(w - 1, 0, 1, h); c.fillRect(2, 2, Math.round((w - 4) * k), h - 4); });
        if (!isDark() && !R.offline) powerBack();
      }
      if (R.done && !R.busy) return;
      // 어둠: 정적 뒤 야광별이 하나씩
      if (R.dark) {
        var since = (performance.now() - (R.darkAt || 0)) / 1000 - 1.4;
        R.stars.forEach(function (s, i) {
          var a = H.clamp((since - s.data.delay) / 2.2, 0, 1);
          s.mat.glow = a; s.mat.emissive = a * 0.8; s.mat.albedo = 0.3 + a * 0.7;
          if (a > 0 && !s.data.on) { s.data.on = true; H.sfx('star503', { f: [1046, 1175, 1318, 988, 880, 1175, 1046, 784, 988][i], pan: s.pos[0] / 2 }); }
        });
        H.scene.lamp.intensity = H.clamp(since / 6, 0, 1) * 0.45;
        // 모인 별 셋의 빛이 그 아래 전등 유리에 비친다
        var ck = (R.stars[0].mat.glow + R.stars[1].mat.glow + R.stars[2].mat.glow) / 3, real = R.bulbs[L.REAL];
        if (real.data.screw.visible) {
          R.starLight.intensity = ck * 0.9;
          real.data.glass.mat.emissive = 0.16 + ck * 0.3; real.data.glass.mat.albedo = 0.55 + ck * 0.35;
        }
        if (R.ctx.state.removed && R.offline && L.stuckOffline({ removed: true, removedAt: R.ctx.state.removedAt, offline: true }, now)) {
          R.stuckT = (R.stuckT || 0) - dt;
          if (R.stuckT <= 0) { R.stuckT = 3; openBreaker(); rattleBreaker(); }
        }
      } else if (!R.done) {
        // 가운데 전등의 불꽃과 지직
        R.sparkT -= dt;
        if (R.sparkT <= 0) {
          R.sparkT = 1.2 + Math.random() * 2.2; H.sfx('zap503', { pan: 0 });
          var c = R.bulbs[1].worldPos();
          R.sparks.forEach(function (s, i) {
            var a = i / 5 * H.TAU + Math.random(), v = 0.15 + Math.random() * 0.2;
            s.visible = true; s.pos = [c[0], c[1] - 0.17, c[2]]; s.data.v = [Math.cos(a) * v, 0.2 + Math.random() * 0.3, Math.sin(a) * v]; s.data.life = 0.35 + Math.random() * 0.2;
          });
        }
        R.sparks.forEach(function (s) {
          if (!s.visible) return; s.data.life -= dt; if (s.data.life <= 0) { s.visible = false; return; }
          s.data.v[1] -= dt * 2.5; for (var a = 0; a < 3; a++) s.pos[a] += s.data.v[a] * dt;
        });
        var gl = R.bulbs[1].data.glass; gl.mat.glow = 0.35 + Math.sin(t * 37) * 0.1 + (R.sparkT > 1 ? 0 : 0.25);
        // 2분 동안 진전이 없으면 두꺼비집이 덜컹
        R.idle += dt;
        if (L.breakerOpens(R.idle) && !R.ctx.state.breakerOpen) { openBreaker(); rattleBreaker(); }
      }
      // 야광 글씨 자리 맞추기
      if (R.textEl && R.dark) {
        var r = H.screenRect(R.wallAnchor);
        if (r) { R.textEl.style.transform = 'translate(' + r.x.toFixed(0) + 'px,' + r.y.toFixed(0) + 'px)'; R.textEl.style.width = r.w.toFixed(0) + 'px'; }
      }
    },
    leave: function () {
      if (!R) return;
      R.offs.forEach(function (f) { f(); });
      if (R.wallAnchor) R.wallAnchor.remove();
      H.store.session.remove('503');
      H.flash = 0;
      R = null;
    }
  });
})();
