// 408호 오지연 — 탭 떠나기. 보고 있으면 절대 움직이지 않는다.
// 위치 계산은 js/logic/r408.js(떠난 시각부터 흐른 시간). 이 파일은 장면·제목 생중계·소리만.
(function () {
  'use strict';
  var L = H.logic.r408;
  var PZ = L.PATH_Z;
  function X(c) { return -1.45 + c * 0.55; }            // 칸 → 월드 x
  var HIDE = [-2.05, 0, PZ], GS = 1.12;                  // 숨은 자리, 손님 크기

  var R = null;   // 방 안 상태(들어올 때마다 새로)

  H.audio.define('scrape408', function (t, o, k) { k.noise(t, 0.01, 0.07, 0.14, { f: 520, q: 1.5 }, { rev: 0.4 }); });
  H.audio.define('gasp408', function (t, o, k) { k.tone('sine', 520, t, 0.004, 0.14, 0.12, { to: 880 }); });
  H.audio.define('bump408', function (t, o, k) { k.tone('sine', 150, t, 0.003, 0.35, 0.16, { to: 105 }); k.noise(t, 0.002, 0.3, 0.1, { type: 'lowpass', f: 700 }, {}); });

  // ---------- 그림 ----------
  function drawHourglass(c, x, y, s, col) {
    c.fillStyle = col;
    for (var i = 0; i < s; i++) { var w = Math.max(1, Math.round((s - i) * 0.9)); c.fillRect(x - w / 2, y + i, w, 1); c.fillRect(x - w / 2, y + s * 2 - 1 - i, w, 1); }
    c.fillRect(x - s / 2 - 1, y - 1, s + 2, 1); c.fillRect(x - s / 2 - 1, y + s * 2, s + 2, 1);
  }
  function drawBellIcon(c, x, y, s, col) {
    c.fillStyle = col;
    for (var i = 0; i < s; i++) { var w = Math.round(Math.sqrt(1 - Math.pow(1 - i / s, 2)) * s * 1.6); c.fillRect(x - w / 2, y + i, w, 1); }
    c.fillRect(x - s, y + s, s * 2, 2); c.fillRect(x - 1, y - 2, 2, 2);
  }
  function favicon(s) {
    return function (c, n) {
      var pal = H.palette, ink = H.toHex(pal.ink), pap = H.toHex(pal.paper), acc = H.toHex(pal.accent);
      c.fillStyle = ink; c.fillRect(0, 0, n, n);
      c.fillStyle = pap; c.fillRect(1, 27, 30, 1);
      if (R && R.awayChair) { c.fillStyle = pap; c.fillRect(17, 18, 5, 2); c.fillRect(17, 20, 1, 7); c.fillRect(21, 20, 1, 7); c.fillRect(21, 12, 1, 6); }
      drawBellIcon(c, 27, 17, 5, s.phase === 'hold' ? acc : pap);
      var gx = 4 + Math.round(s.x / L.CELLS * 20), gy = s.phase === 'hold' ? 6 : 13;
      drawHourglass(c, gx, gy, 6, pap);
      if (s.phase === 'hold') { c.fillStyle = acc; c.fillRect(22, 4, 2, 2); c.fillRect(29, 6, 2, 2); }
    };
  }

  function bellNode(name) {
    var g = H.group({ name: name });
    // 둥근 덩어리(돌·거북이)로 읽혔다 → 넓고 납작한 받침 + 작은 종 + 위로 솟은 꼭지로 실루엣을 나눈다
    g.add(H.cyl(0.11, 0.115, 0.03, 18, { albedo: 0.6 }));                                                       // 받침
    g.add(H.sphere(0.062, 16, 8, { hemi: true, pos: [0, 0.015, 0], albedo: 0.85, emissive: 0.12 }));             // 종
    var btn = H.cyl(0.018, 0.018, 0.045, 8, { name: 'btn', pos: [0, 0.1, 0], albedo: 0.9, emissive: 0.2 });       // 꼭지 대(누르면 내려감). 어두운 방에서 끊겨 보이지 않게 밝고 굵게
    btn.add(H.sphere(0.026, 10, 8, { name: 'btnTop', pos: [0, 0.025, 0], albedo: 0.95, emissive: 0.3, glow: 0.6 }));   // 꼭지 머리(강조색)
    g.add(btn);
    return g;
  }

  // ---------- 손님 자세 ----------
  function guestUpdate(g) {
    var idle = g.update;
    g.update = function (dt, t) { if (!g.data.frozen) idle(dt, t); };
  }
  // 숨은 자리·고개 내밀기(peek 0~1)·길 위(x칸)
  function poseHidden(peek) {
    var g = R.guest;
    g.pos = [H.lerp(HIDE[0], -1.5, peek), 0, PZ];
    g.scl = [1, H.lerp(0.42, 0.62, peek), 1];
    g.rot = [0, H.lerp(0.4, -0.2, peek), H.lerp(0, -0.42, peek)];
    R.skirt.rot[0] = 0; R.skirtFlap.rot[0] = -peek * 0.5 - (R.flapK || 0);
  }
  function poseOnPath(x, phase) {
    var g = R.guest;
    g.pos = [X(x), 0, PZ]; g.scl = [1, 1, 1]; g.rot = [0, phase === 'back' ? -0.5 : 0.5, 0];
    R.skirtFlap.rot[0] = 0;
  }
  function holdBell(on) {
    var b = R.bell;
    if (on) { R.guest.add(b); b.pos = [0.05, GS * 1.04 / 1, 0]; b.rot = [0, 0, 0.15]; }
    else { R.scene.add(b); b.pos = R.bellHome.slice(); b.rot = [0, 0, 0]; }
  }

  // ---------- 떠나기·돌아오기 ----------
  function chairBlocks() { return L.chairBlocks(R.chair.pos); }
  function goAway(kind) {
    if (!R || R.away || R.busy || R.done) return;
    R.away = { at: Date.now(), kind: kind, cell: 0, rings: 0, bump: false, phase: 'hide' };
    R.awayChair = chairBlocks();
    clearMarks();
    R.peek = 0;
    tickAway();
    R.timer = setInterval(tickAway, 250);
    if (!R.ctx.state.left) { R.ctx.state.left = true; R.ctx.save(); }
    H.progressed();
  }
  function tickAway() {
    if (!R || !R.away) return;
    var a = R.away, e = (Date.now() - a.at) / 1000, s = L.at(e, R.awayChair);
    var t = L.title(s, R.awayChair);
    if (t !== a.title) { a.title = t; H.title.override(t); H.favicon.set(favicon(s)); if (R.maskTitle) R.maskTitle(t, s); }
    var pan = H.clamp(X(s.x) / 3, -1, 1);
    if (s.cell !== a.cell && (s.phase === 'go' || s.phase === 'back')) H.sfx('step', { pan: pan });
    if (s.phase === 'bump' && !a.bump) { a.bump = true; H.sfx('bump408', { pan: pan }); chairBumped(); }
    if (s.rings > a.rings) H.sfx('dingdong', { pan: 0.6 });
    a.cell = s.cell; a.rings = s.rings; a.phase = s.phase;
    // 안대를 쓰고 있으면 화면 뒤에서도 자리를 맞춘다
    if (s.phase === 'hide') poseHidden(0); else poseOnPath(s.x, s.phase);
    holdBell(s.phase === 'hold');
  }
  function comeBack() {
    if (!R || !R.away) return;
    clearInterval(R.timer); R.timer = null;
    var a = R.away, e = (Date.now() - a.at) / 1000, s = L.at(e, R.awayChair);
    R.away = null;
    H.title.restore(); H.favicon.restore();
    sandTrail(L.reach(e, R.awayChair));
    var what = L.onReturn(s);
    if (what === 'none') { poseHidden(0); holdBell(false); return; }
    if (s.phase === 'hide') poseHidden(0); else poseOnPath(s.x, s.phase);
    holdBell(s.phase === 'hold');
    if (what === 'caught') caught(); else freeze(s);
  }

  // 오가다 들킴: 그 자리에서 굳었다가 후다닥 숨는다
  function freeze(s) {
    var g = R.guest, d = g.data, my = R;
    R.busy = true; var unlock = H.input.lock();
    d.frozen = true; d.lift = s.phase === 'bump' ? 0 : 0.07; d.tilt = s.phase === 'bump' ? 0.22 : -0.18;
    d.body.pos[1] = d.lift; d.body.rot[2] = d.tilt;
    if (s.phase === 'bump') { g.scl = [1.08, 0.9, 1]; }
    if (d.eyes) d.eyes.scl = [1.5, 1.6, 1];
    H.anim(1.1, function () {}, { group: 'room' }).then(function () {
      if (R !== my) return;
      // 고개만 슬쩍 돌려 본다
      return H.anim(0.35, function (k) { g.rot[1] = H.lerp(g.rot[1], 0, k); }, { group: 'room' });
    }).then(function () {
      if (R !== my) return;
      return H.anim(0.5, function () {}, { group: 'room' });
    }).then(function () {
      if (R !== my) return;
      H.sfx('gasp408');
      d.frozen = false; d.lift = 0; d.tilt = 0; if (d.eyes) d.eyes.scl = [1, 1, 1]; g.scl = [1, 1, 1];
      H.sfx('whoosh', { pan: -0.4 });
      var from = g.pos.slice(), hops = 6;
      for (var i = 0; i < hops; i++) H.sfx('step', { delay: i * 0.07, pan: -0.5 });
      return H.anim(0.45, function (k, r) {
        g.pos[0] = H.lerp(from[0], HIDE[0], k); g.rot[1] = -1.2; g.rot[2] = 0.25;
        d.lift = Math.abs(Math.sin(r * hops * Math.PI)) * 0.08;
      }, { ease: 'in', group: 'room' });
    }).then(function () {
      if (R !== my) return;
      poseHidden(0); d.lift = 0; bedShake();
      R.busy = false; unlock();
      if (s.phase === 'bump') { R.ctx.state.bumped = (R.ctx.state.bumped || 0) + 1; R.ctx.save(); }
    });
  }

  // 초인종을 들고 있다 들킴
  function caught() {
    var g = R.guest, d = g.data, my = R;
    R.busy = true; var unlock = H.input.lock();
    d.frozen = true; d.lift = 0.04; d.tilt = 0;
    if (d.eyes) d.eyes.scl = [1.6, 1.7, 1];
    g.rot = [0, 0, 0];
    H.anim(1.4, function () {}, { group: 'room' }).then(function () {
      if (R !== my) return;
      // 초인종을 아주 천천히 내린다(안 들킨 척)
      var b = R.bell, y0 = b.pos[1];
      return H.anim(1.2, function (k) { b.pos[1] = H.lerp(y0, 0.55, k); b.pos[0] = H.lerp(0.05, 0.32, k); }, { ease: 'inOut', group: 'room' });
    }).then(function () {
      if (R !== my) return;
      d.frozen = false; if (d.eyes) d.eyes.scl = [1, 1, 1];
      H.folk.hop(g, 0.06);
      return H.say([{ who: '오지연', text: '…보고 있었어요?' }, { who: '오지연', text: '나갈게요, 나갈게요. 조금만 있다가.' }]);
    }).then(function () {
      if (R !== my) return;
      R.ctx.state.done = true; R.ctx.save(); R.done = true;
      // 초인종은 탁자에 두고 간다
      holdBell(false); H.sfx('bell', { f: 988, pan: 0.6 });
      return H.folk.walkTo(g, [R.doorX + 0.05, 0, -1.6], 1.6);
    }).then(function () {
      if (R !== my) return;
      return H.door.open(R.door, 1.3, 0.7);
    }).then(function () {
      if (R !== my) return;
      return H.folk.walkOut(g, [0, -1], 0.9, 0.9);
    }).then(function () {
      if (R !== my) return;
      unlock(); R.busy = false;
      return H.solve('408');
    });
  }

  // 쿵(침대 밑 손님)은 소리만이 아니라 화면에도: 침대가 들썩, 길 쪽 천 자락이 펄럭, 밑에서 먼지가 퍼진다
  // (2026-12-16 평가 2회차: '안 볼 때 움직인다' 단서가 소리뿐, 기획 9절 '소리로만 주는 단서는 없다')
  function bedShake() {
    var b = R.bed, y0 = 0;
    H.sfx('thud', { pan: -0.7 });
    H.anim(0.45, function (k, r) { b.pos[1] = y0 + Math.sin(r * Math.PI * 5) * 0.03 * (1 - r); b.rot[2] = Math.sin(r * Math.PI * 4) * 0.018 * (1 - r); }, { ease: 'linear', group: 'room' });
    var my = R;   // 천 자락 들썩(poseHidden이 매 프레임 자세를 정하므로 거기에 더한다)
    H.anim(0.5, function (k, r) { if (R === my) R.flapK = Math.sin(r * Math.PI) * 0.45; }, { ease: 'linear', group: 'room' }).then(function () { if (R === my) R.flapK = 0; });
    dust([-1.36, 0.05, PZ + 0.05], 10, 1);
  }
  // 먼지 구름: 둥근 덩어리들이 부풀며 뭉게뭉게 퍼졌다 사그라든다(외곽선이 있어 만화 먼지처럼). dir 1이면 길 쪽(+x)으로.
  // 바깥 검토(2026-12-16): 작은 조각이 튀는 모양은 덜 만든 것처럼 보였다
  function dust(p, n, dir) {
    for (var i = 0; i < n; i++) (function (i) {
      var d = H.sphere(0.1, 12, 8, { pos: p.slice(), albedo: 0.95, unlit: true, castShadow: false });
      d.scl = [0.2, 0.2, 0.2]; R.scene.add(d);
      var a = (i / Math.max(1, n - 1) - 0.5) * 2.2, reach = 0.18 + (i % 3) * 0.08;
      var vx = dir ? reach + Math.cos(a) * 0.08 : Math.sin(a) * reach, vz = dir ? Math.sin(a) * reach : Math.cos(a) * reach * 0.6;
      var big = 0.75 + (i % 3) * 0.25, up = 0.06 + (i % 2) * 0.08;
      H.anim(1.2, function (k) {
        var grow = k < 0.35 ? k / 0.35 : 1 - (k - 0.35) / 0.65 * 0.9, f = big * (0.25 + 0.75 * Math.sin(Math.min(1, grow) * Math.PI / 2)) * (k < 0.35 ? 1 : grow);
        d.pos = [p[0] + vx * Math.sqrt(k), p[1] + up * k + 0.04, p[2] + vz * Math.sqrt(k)];
        d.scl = [f, f * 0.8, f];
      }, { ease: 'linear', delay: i * 0.03, group: 'room' }).then(function () { d.remove(); });
    })(i);
  }
  // 자국(끌린 자국): 다음에 떠날 때 지운다
  function mark(pos, w, d, alb) {
    var m = H.box(w, 0.006, d, { pos: pos, albedo: alb, emissive: alb > 0.5 ? 0.35 : 0, unlit: alb > 0.5, outline: false, castShadow: false });
    R.scene.add(m); R.marks.push(m); return m;
  }
  function clearMarks() { (R.marks || []).forEach(function (m) { m.remove(); }); R.marks = []; }
  // 발자국 한 짝(타원, 투명 바탕). 밝은 모래색
  var footTex = null;
  function foot(pos, ang) {
    if (!footTex) footTex = H.tex(H.canvas(8, 12, function (c) { c.fillStyle = '#fff'; for (var y = 0; y < 12; y++) for (var x = 0; x < 8; x++) { var u = (x + 0.5 - 4) / 4, v = (y + 0.5 - 6) / 6; if (u * u + v * v <= 1) c.fillRect(x, y, 1, 1); } }));
    var f = H.plane(0.085, 0.13, { up: true, pos: pos, rot: [0, ang, 0], albedo: 0.92, unlit: true, outline: false, castShadow: false });
    f.mat.map = footTex; R.scene.add(f); R.marks.push(f); return f;
  }
  // 손님이 간 길에 남은 모래 발자국(번갈아 찍힌 왼발·오른발): 침대 밑에서 가장 멀리 간 칸까지
  function sandTrail(reach) {
    if (!R || reach < 0.3) return;
    var x0 = -1.45, x1 = X(reach);
    for (var x = x0 + 0.12, i = 0; x < x1; x += 0.17, i++) foot([x, 0.007, PZ + (i % 2 ? 0.07 : -0.07)], Math.PI / 2);
  }
  // 쿵: 의자가 조금 밀리고(길은 여전히 막힘) 다리 뒤에 끌린 자국 + 먼지
  function chairBumped() {
    var c = R.chair; if (!c) return;
    R.nudge = R.nudge || 0;
    var dx = R.nudge < 0.15 ? 0.05 : 0, p0 = c.pos.slice();
    R.nudge += dx;
    c.pos = [p0[0] + dx, 0, p0[2]]; c.rot[1] += dx ? 0.12 : 0;
    [-0.2, 0.2].forEach(function (z) { mark([p0[0] - 0.24, 0.007, p0[2] + z], 0.14, 0.03, 0.75); });   // 바닥이 어두워 밝은 긁힌 자국
    dust([p0[0] - 0.25, 0.04, p0[2]], 7, 0);
  }

  // ---------- 안대(대체 도구) ----------
  function wearMask() {
    if (!R || R.away || R.busy || R.done || R.maskEl) return;
    H.sfx('paper');
    var ov = document.getElementById('overlay');
    var el = H.el('div', 'r408-mask', ov);
    el.setAttribute('role', 'button'); el.setAttribute('aria-label', '안대 벗기');
    el.style.cssText = 'position:absolute;inset:0;background:var(--ink);cursor:pointer;z-index:4;';
    var tab = H.el('div', '', el);
    tab.style.cssText = 'position:absolute;left:50%;top:calc(var(--u)*6);transform:translateX(-50%);display:flex;align-items:center;gap:calc(var(--u)*1.4);' +
      'padding:calc(var(--u)*1) calc(var(--u)*2.4);border:calc(var(--u)*0.5) solid var(--paper);border-bottom:0;color:var(--paper);font-size:calc(var(--u)*3.4);white-space:nowrap;';
    var fav = H.canvas(32, 32); fav.className = 'px'; fav.style.cssText = 'width:calc(var(--u)*4);height:calc(var(--u)*4);';
    var txt = H.el('span', '', tab); tab.insertBefore(fav, txt);
    R.maskEl = el;
    R.maskTitle = function (t, s) { txt.textContent = t; favicon(s)(fav.getContext('2d'), 32); };
    el.addEventListener('click', function () { removeMask(); });
    goAway('mask');
    H.ui.showChrome(false);
  }
  function removeMask() {
    if (!R || !R.maskEl) return;
    R.maskEl.remove(); R.maskEl = null; R.maskTitle = null;
    H.ui.showChrome(true);
    H.sfx('paper');
    comeBack();
  }

  // ---------- 장면 ----------
  function build(ctx) {
    var S = H.scene, st = ctx.state;
    R = { marks: [], ctx: ctx, scene: S, peek: 0, peekT: 0, away: null, busy: false, done: !!st.done || H.progress.isSolved(H.hotel.state(), '408'), offs: [] };
    S.ambient = [0.4, 0.38, 0.47]; S.fog = 0.03;
    S.look = { exposure: 1.2, gamma: 1, ao: 0.7, darkEdge: 0.45, bg: 0 };
    S.light({ pos: [-0.4, 2.7, -0.4], intensity: 0.5, range: 5, color: [0.85, 0.85, 1] });
    S.lamp = { on: true, intensity: 0.75, range: 3.0, color: [0.95, 0.92, 1], accent: 0.04, offset: 0.6, follow: 9 };
    S.shadow = { pos: [-1.2, 2.9, 1.6], target: [0, 0, -1], fov: 95, range: 8, intensity: 0.8, color: [0.8, 0.82, 1] };

    var floorT = H.pattern(32, 32, function (c, w, h) { c.fillStyle = '#fff'; c.fillRect(0, 0, w, h); c.fillStyle = '#9a9a9a'; for (var y = 0; y < h; y += 8) c.fillRect(0, y, w, 1); c.fillRect(9, 0, 1, 8); c.fillRect(25, 8, 1, 8); c.fillRect(3, 16, 1, 8); c.fillRect(19, 24, 1, 8); });
    var wallT = H.pattern(32, 64, function (c, w, h) { c.fillStyle = '#fff'; c.fillRect(0, 0, w, h); c.fillStyle = '#c4c4c4'; for (var y = 4; y < h; y += 16) for (var x = (y / 16 & 1) * 8 + 4; x < w; x += 16) { c.fillRect(x, y, 1, 1); c.fillRect(x - 1, y + 1, 3, 1); c.fillRect(x, y + 2, 1, 1); } });
    var fl = H.plane(7, 6, { up: true, pos: [0, 0, -0.5], albedo: 0.3, repeat: [7, 6] }); fl.mat.map = floorT; S.add(fl);
    function wall(w, pos, rot) { var p = H.plane(w, 3, { pos: pos, rot: rot, albedo: 0.36, repeat: [w / 0.8, 3 / 1.6] }); p.mat.map = wallT; S.add(p); S.add(H.box(w, 0.12, 0.04, { pos: [pos[0], 0.06, pos[2]], rot: rot, albedo: 0.3 })); }
    wall(6, [0, 1.5, -2.2], [0, 0, 0]);
    wall(4, [-2.95, 1.5, -0.2], [0, Math.PI / 2, 0]);
    wall(4, [2.95, 1.5, -0.2], [0, -Math.PI / 2, 0]);
    S.add(H.plane(6, 4, { pos: [0, 3, -0.2], rot: [Math.PI / 2, 0, 0], albedo: 0.3 }));
    // 길 위 깔개
    var rug = H.canvasPlane(48, 12, function (c, w, h) { c.fillStyle = '#888'; c.fillRect(0, 0, w, h); c.fillStyle = '#bbb'; c.fillRect(1, 1, w - 2, 1); c.fillRect(1, h - 2, w - 2, 1); for (var x = 4; x < w - 2; x += 6) c.fillRect(x, 5, 2, 2); }, { up: true, scale: 0.075, pos: [0.15, 0.006, PZ], albedo: 0.55 });
    S.add(rug);

    // 침대(왼쪽). 오른쪽 옆과 발치에 늘어진 천, 그 밑에 손님
    var bed = R.bed = H.group({ name: 'bed', label: '침대', onClick: clickBed });
    var wood = H.door.woodTexture();
    [[-2.75, -2.1], [-1.55, -2.1], [-2.75, -0.2], [-1.55, -0.2]].forEach(function (p) { bed.add(H.box(0.07, 0.55, 0.07, { pos: [p[0], 0.275, p[1]], albedo: 0.3 })); });
    bed.add(H.box(1.32, 0.08, 2.02, { pos: [-2.15, 0.57, -1.15], albedo: 0.35, map: wood }));
    bed.add(H.box(1.26, 0.17, 1.96, { pos: [-2.15, 0.69, -1.15], albedo: 0.95 }));
    bed.add(H.box(1.34, 0.1, 1.3, { pos: [-2.15, 0.8, -0.82], albedo: 0.85 }));       // 이불
    bed.add(H.box(0.9, 0.12, 0.36, { pos: [-2.15, 0.84, -1.88], albedo: 0.92, emissive: 0.04 }));  // 베개
    bed.add(H.box(1.4, 1.15, 0.08, { pos: [-2.15, 0.62, -2.17], albedo: 0.33, map: wood }));        // 머리판
    var skirt = R.skirt = H.plane(2.0, 0.52, { pos: [-1.49, 0.3, -1.15], rot: [0, Math.PI / 2, 0], albedo: 0.8, twoSided: true });
    var skirtT = H.pattern(16, 16, function (c, w, h) { c.fillStyle = '#fff'; c.fillRect(0, 0, w, h); c.fillStyle = '#aaa'; c.fillRect(0, 0, 1, h); c.fillRect(8, 0, 1, h); });
    skirt.mat.map = skirtT; bed.add(skirt);
    // 길 쪽 천 자락(손님이 고개를 내밀면 들린다)
    var flapHinge = R.skirtFlap = H.group({ pos: [-1.47, 0.56, PZ] });
    var flap = H.plane(0.62, 0.52, { pos: [0, -0.26, 0], rot: [0, Math.PI / 2, 0], albedo: 0.8, twoSided: true }); flap.mat.map = skirtT;
    flapHinge.add(flap); bed.add(flapHinge);
    bed.add(H.plane(1.3, 0.52, { pos: [-2.15, 0.3, -0.13], albedo: 0.78, twoSided: true }));
    S.add(bed);

    // 탁자와 초인종(오른쪽)
    var table = H.group({ name: 'table', pos: [2.3, 0, PZ] });
    table.add(H.box(0.66, 0.05, 0.6, { pos: [0, 0.72, 0], albedo: 0.8, map: wood }));
    [[-0.27, -0.24], [0.27, -0.24], [-0.27, 0.24], [0.27, 0.24]].forEach(function (p) { table.add(H.box(0.05, 0.7, 0.05, { pos: [p[0], 0.35, p[1]], albedo: 0.3 })); });
    S.add(table);
    R.bellHome = [2.15, 0.745, PZ + 0.05];
    var bell = R.bell = bellNode('bell');
    bell.label = '초인종'; bell.onClick = clickBell; bell.pickable = true; bell.pos = R.bellHome.slice(); bell.scl = [1.6, 1.6, 1.6];
    S.add(bell);
    // 탁상 등(눌러 켜고 끔)
    var lamp = H.group({ name: 'lamp', label: '등', pos: [2.45, 0.745, PZ - 0.18], onClick: function () {
      R.lampOn = !R.lampOn; H.sfx('click'); R.lampLight.intensity = R.lampOn ? 0.75 : 0; shade.mat.glow = R.lampOn ? 0.55 : 0; shade.mat.emissive = R.lampOn ? 0.45 : 0.05;
    } });
    lamp.add(H.cyl(0.07, 0.08, 0.02, 12, { albedo: 0.3 }));
    lamp.add(H.cyl(0.01, 0.01, 0.28, 6, { pos: [0, 0.15, 0], albedo: 0.35 }));
    var shade = H.cyl(0.06, 0.13, 0.12, 14, { pos: [0, 0.32, 0], albedo: 0.9, glow: 0.55, emissive: 0.45, twoSided: true, caps: false });
    lamp.add(shade); S.add(lamp);
    R.lampOn = true;
    R.lampLight = S.light({ pos: [2.4, 1.1, PZ - 0.1], intensity: 0.75, range: 2.6, accent: 0.25, color: [1, 0.85, 0.6] });

    // 의자(길 한가운데). 끌어서 치운다
    var chair = R.chair = H.group({ name: 'chair', label: '의자', pos: (st.chair || [X(L.CHAIR) + 0.12, 0, PZ]).slice(), rot: [0, 0.25, 0],
      drag: {
        plane: 'xz',
        start: function () { H.sfx('scrape408'); R.dragAcc = 0; R.dragLast = chair.pos.slice(); },
        constrain: function (w) { w[1] = 0; w[0] = H.clamp(w[0], -1.3, 2.5); w[2] = H.clamp(w[2], -1.9, 0.25); return w; },
        move: function () {
          var d = Math.hypot(chair.pos[0] - R.dragLast[0], chair.pos[2] - R.dragLast[2]); R.dragLast = chair.pos.slice();
          R.dragAcc += d; if (R.dragAcc > 0.14) { R.dragAcc = 0; H.sfx('scrape408', { pan: H.clamp(chair.pos[0] / 3, -1, 1) }); }
        },
        drop: function () {
          chair.pos[1] = 0; H.sfx('thud', { pan: H.clamp(chair.pos[0] / 3, -1, 1) });
          var was = st.chair ? L.chairBlocks(st.chair) : true;
          st.chair = [chair.pos[0], 0, chair.pos[2]]; ctx.save();
          if (was && !chairBlocks()) H.progressed();
        }
      }, onClick: function () { H.sfx('creak', { dur: 0.3 }); H.anim(0.25, function (k, r) { chair.rot[2] = Math.sin(r * Math.PI * 3) * 0.05 * (1 - r); }, { ease: 'linear', group: 'room' }); } });
    chair.add(H.box(0.46, 0.05, 0.44, { pos: [0, 0.45, 0], albedo: 0.9, map: wood }));
    [[-0.2, -0.18], [0.2, -0.18], [-0.2, 0.18], [0.2, 0.18]].forEach(function (p) { chair.add(H.box(0.04, 0.45, 0.04, { pos: [p[0], 0.225, p[1]], albedo: 0.7 })); });
    chair.add(H.box(0.04, 0.5, 0.04, { pos: [-0.2, 0.72, -0.2], albedo: 0.7 }));
    chair.add(H.box(0.04, 0.5, 0.04, { pos: [0.2, 0.72, -0.2], albedo: 0.7 }));
    chair.add(H.box(0.44, 0.12, 0.03, { pos: [0, 0.9, -0.2], albedo: 0.9, map: wood }));
    chair.add(H.box(0.44, 0.04, 0.03, { pos: [0, 0.68, -0.2], albedo: 0.45 }));
    S.add(chair);

    // 나가는 문(뒷벽)
    R.doorX = 0.95;
    var door = R.door = H.door.build({ name: 'exit', pos: [R.doorX, 0, -2.17], plateText: ['#408'], lampOn: true, label: '복도로', panelAlbedo: 0.42, frameAlbedo: 0.28,
      onClick: function () { if (R.busy) return; H.door.open(door, 1.2, 0.6); H.go('hall', { focus: '408' }); } });
    door.pickable = true; S.add(door);

    // 늦게 가는 벽시계(장난)
    var clock = H.group({ name: 'clock', label: '시계', pos: [-0.55, 2.05, -2.16], onClick: function () {
      H.sfx('tick'); H.sfx('tick', { delay: 0.15 }); H.sfx('tick', { delay: 0.3 });
      var m0 = R.clockM;
      H.anim(0.9, function (k) { R.clockM = m0 - k * Math.PI * 2; }, { ease: 'inOut', group: 'room' });
    } });
    clock.add(H.cyl(0.24, 0.24, 0.04, 22, { rot: [Math.PI / 2, 0, 0], albedo: 0.85, emissive: 0.06 }));
    clock.add(H.cyl(0.27, 0.27, 0.03, 22, { rot: [Math.PI / 2, 0, 0], pos: [0, 0, -0.012], albedo: 0.25 }));
    var hh = H.group({ pos: [0, 0, 0.028] }); hh.add(H.box(0.02, 0.11, 0.008, { pos: [0, 0.045, 0], albedo: 0.05 })); clock.add(hh);
    var mh = H.group({ pos: [0, 0, 0.034] }); mh.add(H.box(0.013, 0.17, 0.008, { pos: [0, 0.075, 0], albedo: 0.05 })); clock.add(mh);
    R.clockM = 0;
    clock.update = function (dt) { R.clockM += dt * 0.02; mh.rot[2] = -R.clockM; hh.rot[2] = -R.clockM / 12 - 2.1; };
    S.add(clock);
    // 창문(달빛)
    var win = H.canvasPlane(40, 48, function (c, w, h) {
      c.fillStyle = '#222'; c.fillRect(0, 0, w, h); c.fillStyle = '#5a5a66'; c.fillRect(3, 3, w - 6, h - 6);
      c.fillStyle = '#eee'; c.beginPath(); c.arc(28, 14, 5, 0, 7); c.fill(); c.fillStyle = '#5a5a66'; c.beginPath(); c.arc(26, 12, 4.5, 0, 7); c.fill();
      c.fillStyle = '#222'; c.fillRect(19, 3, 2, h - 6); c.fillRect(3, 23, w - 6, 2);
    }, { scale: 0.025, pos: [-2.93, 1.75, -0.5], rot: [0, Math.PI / 2, 0], albedo: 0.9, emissive: 0.2 });
    S.add(win);

    // 손님
    var g = R.guest = H.folk.make('wait', { scale: GS, name: 'guest', label: '오지연', onClick: clickGuest });
    H.folk.idle(g, { bob: 0.02, speed: 1.3 }); guestUpdate(g);
    S.add(g);
    if (R.done) g.visible = false; else poseHidden(0);
    if (R.done) bell.pos = R.bellHome.slice();

    H.camera.set({ pos: [0.1, 1.35, 2.05], target: [-0.05, 0.72, -0.9], fov: 56, parallax: 0.1 });
  }

  // ---------- 누르기 반응 ----------
  function clickBed() {
    if (R.busy) return;
    bedShake();
    if (R.done) return;
    R.bedClicks = (R.bedClicks || 0) + 1;
    if (R.bedClicks === 2) H.say({ who: '오지연', text: '…없어요. 아무도 없어요.' });
  }
  function clickBell() {
    if (R.busy) return;
    H.sfx('bell', { f: 988, pan: 0.6 });
    var b = R.bell.find('btn');
    H.anim(0.18, function (k, r) { b.pos[1] = 0.1 - Math.sin(r * Math.PI) * 0.014; }, { ease: 'linear', group: 'room' });
    if (!R.done) H.after(0.25, function () { if (R && !R.busy) bedShake(); });
  }
  function clickGuest() { if (R.busy) return; H.folk.hop(R.guest, 0.05); bedShake(); }

  function fallback() {
    if (!R || R.mask || R.done) return;
    var m = R.mask = H.group({ name: 'mask', label: '안대', pos: [-2.0, 0.92, -1.75], rot: [0, 0.3, 0], onClick: wearMask });
    m.add(H.box(0.3, 0.025, 0.12, { albedo: 0.12 }));
    m.add(H.box(0.3, 0.03, 0.012, { pos: [0, 0, -0.07], albedo: 0.55 }));
    m.add(H.box(0.08, 0.03, 0.06, { pos: [-0.07, 0.015, 0.0], albedo: 0.2 }));
    m.add(H.box(0.08, 0.03, 0.06, { pos: [0.07, 0.015, 0.0], albedo: 0.2 }));
    H.scene.add(m);
  }

  H.room({
    id: '408',
    palette: { ink: '#100d18', paper: '#cbbfe6', accent: '#ffd27a' },
    cursor: 'wait',
    initialState: function () { return { chair: null, left: false, done: false }; },
    hints: [
      { draw: function (c, w, h, t, col) {   // 눈 감은 그림과 손님
        c.strokeStyle = col.ink; c.lineWidth = 2; c.beginPath(); c.arc(24, 22, 13, 0.15 * Math.PI, 0.85 * Math.PI); c.stroke();
        c.fillStyle = col.ink; for (var i = 0; i < 5; i++) { var a = (0.25 + i * 0.125) * Math.PI; c.fillRect(24 + Math.cos(a) * 13, 22 + Math.sin(a) * 13, 1, 4); }
        drawHourglass(c, 56, 18 + Math.round(Math.sin(t * 6) * 1), 9, col.ink);
        if ((t * 2 | 0) % 2) { c.fillRect(66, 44, 2, 1); c.fillRect(70, 44, 2, 1); }
      } },
      { draw: function (c, w, h, t, col) {   // 탭 두 개, 옆 탭으로
        H.glyph.browser(c, 3, 8, 70, 46, { tabs: 2, ink: col.ink, fill: col.paper });
        c.fillStyle = col.ink; c.fillRect(8, 12, 20, 2);
        var k = (t % 2) / 2; H.glyph.arrow(c, 18, 30, 18 + 34 * Math.min(1, k * 1.5), 12, { ink: col.ink, head: 4 });
      } },
      { draw: function (c, w, h, t, col) {   // 안대
        c.fillStyle = col.ink; c.fillRect(6, 30, 64, 2);
        c.beginPath(); c.ellipse(26, 31, 13, 9, 0, 0, 7); c.fill(); c.beginPath(); c.ellipse(50, 31, 13, 9, 0, 0, 7); c.fill();
        drawHourglass(c, 64, 6 + Math.round((t % 3) * 4), 5, col.ink);
      } }
    ],
    fallback: function () { fallback(); },
    ambient: H.audio.roomTone(420, 0.01),
    build: build,
    enter: function (ctx) {
      var my = R;
      function on(t, ev, fn, o) { t.addEventListener(ev, fn, o); R.offs.push(function () { t.removeEventListener(ev, fn, o); }); }
      on(document, 'visibilitychange', function () { if (document.hidden) goAway('tab'); else if (R && R.away && R.away.kind === 'tab') comeBack(); });
      R.offs.push(H.on('mouseoutwindow', function () { if (R && !R.away && !R.busy) R.peekT = 1; }));
      on(window, 'pointermove', function () { if (R && R.peekT === 1 && !R.busy) { R.peekT = R.blur ? 0.45 : 0; if (!R.away && !R.done) H.sfx('pop', { pan: -0.7 }); } });
      on(window, 'blur', function () { if (R) { R.blur = true; if (R.peekT < 0.45) R.peekT = 0.45; } });
      on(window, 'focus', function () { if (R) { R.blur = false; if (R.peekT === 0.45) R.peekT = 0; } });
      if (document.hidden) goAway('tab');
      if (!R.done && ctx.first) H.after(0.8, function () { if (R === my && !R.away) bedShake(); });
    },
    update: function (dt) {
      if (!R || R.away || R.busy || R.done) return;
      var target = R.peekT;
      R.peek += (target - R.peek) * Math.min(1, dt * (target > R.peek ? 7 : 14));
      if (Math.abs(R.peek - target) < 0.002) R.peek = target;
      poseHidden(R.peek);
      if (R.guest.data.eyes) H.folk.look(R.guest, R.peek > 0.5 ? 0.8 : 0.3);
    },
    leave: function () {
      if (!R) return;
      if (R.timer) clearInterval(R.timer);
      if (R.maskEl) { R.maskEl.remove(); H.ui.showChrome(true); }
      R.offs.forEach(function (f) { f(); });
      R = null;
    }
  });
})();
