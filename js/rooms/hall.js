// 복도: 실제 문서 스크롤로 걷는다. 문 순서는 기획서 6절.
// 빈 벽(404 자리)은 H.hooks.hallWall(info)로 나중에 채울 수 있다. 좌표는 H.hall.wall.
(function () {
  'use strict';
  // 문은 벽감에 비스듬히 앉아 걸어오는 쪽을 본다. 문 간격 STEP(좌우 번갈아), 같은 쪽은 2*STEP.
  var STEP = 2.3, ZF = -2.4, FOCUS = 2.4, SCROLL = 3400;
  // side: -1 왼쪽 벽, 1 오른쪽 벽, 0 끝 정면. z는 문(벽감) 가운데
  var LAYOUT = ['301', '304', '403', 'wall', '408', '409', '413', '451'].map(function (id, i) {
    return { id: id, side: i % 2 ? 1 : -1, z: +(ZF - i * STEP).toFixed(2) };
  });
  var ZEND = ZF - 7 * STEP - 2.9;                // 끝 벽
  LAYOUT.push({ id: '503', side: 0, z: ZEND + 0.12 });
  var Z0 = 1.6, Z1 = ZEND + 3.1;                 // 걷는 범위(카메라 z). 끝에서 503이 정면
  var HW = 1.9;                                   // 복도 반폭(벽 선)
  var TILT = 0.55, WP = 1.55;                     // 문 판: 걸어오는 쪽으로 돌린 각(라디안)·폭. 먼 끝이 sin(TILT)*WP만큼 나온다
  var doors = {}, behind = {}, lights = [], chunks = [], camZ = Z0, yaw = 0, lastStepZ = Z0, stepSide = 1, pendingDrop = [], entering = false, slot = null, dustParts = [];
  // 방에서 나오면 그 방 문 쪽으로 고개를 더 돌린 채 선다(걸어서 벗어나면 풀림). 2026-12-16 평가 2회차: 408에서 나오면 409 간판이 커서 밑에 있어 409 앞인 줄 앎
  var facing = null, FACE_YAW = 0.3;   // TODO(design): 돌리는 각(라디안) 확인
  var tex = {};

  function makeTex() {
    if (tex.carpet) return;
    tex.carpet = H.pattern(32, 32, function (c, w, h) {
      c.fillStyle = '#888'; c.fillRect(0, 0, w, h); c.fillStyle = '#bbb';
      for (var i = 0; i < 8; i++) { c.fillRect(16 - i, 8 + i, 1, 1); c.fillRect(16 + i, 8 + i, 1, 1); c.fillRect(16 - i, 24 - i, 1, 1); c.fillRect(16 + i, 24 - i, 1, 1); }
      c.fillStyle = '#666'; c.fillRect(0, 0, 2, h); c.fillRect(w - 2, 0, 2, h);
    });
    tex.paper = H.pattern(32, 64, function (c, w, h) {
      c.fillStyle = '#fff'; c.fillRect(0, 0, w, h); c.fillStyle = '#cfcfcf';
      for (var x = 0; x < w; x += 8) c.fillRect(x, 0, 1, h);
      c.fillStyle = '#bbb'; for (var y = 6; y < h; y += 16) { c.fillRect(4, y, 1, 2); c.fillRect(20, y + 8, 1, 2); }
    });
    tex.board = H.pattern(64, 32, function (c, w, h) {
      c.fillStyle = '#fff'; c.fillRect(0, 0, w, h); c.fillStyle = '#9a9a9a';
      c.fillRect(3, 4, 58, 1); c.fillRect(3, 27, 58, 1); c.fillRect(3, 4, 1, 24); c.fillRect(60, 4, 1, 24);
    });
    tex.floor = H.pattern(32, 32, function (c, w, h) { c.fillStyle = '#fff'; c.fillRect(0, 0, w, h); c.fillStyle = '#999'; for (var y = 0; y < h; y += 8) c.fillRect(0, y, w, 1); c.fillRect(11, 0, 1, 8); c.fillRect(27, 8, 1, 8); c.fillRect(5, 16, 1, 8); c.fillRect(19, 24, 1, 8); });
  }

  // 걸개 "방해하지 마세요": 문 앞에서는 화면 도트 20여 개라 글자가 깨진다 → 카드를 채우는 굵은 그림(초승달 + Z = 자는 중)
  function hanger() {
    var g = H.group({ name: 'hanger' });
    var cv = H.canvas(48, 64, function (c, w, h) {
      c.fillStyle = '#fff'; c.fillRect(0, 0, w, h);
      c.fillStyle = '#000'; c.fillRect(0, 0, w, 2); c.fillRect(0, h - 2, w, 2); c.fillRect(0, 0, 2, h); c.fillRect(w - 2, 0, 2, h);
      c.beginPath(); c.arc(24, 9, 6, 0, 7); c.fill(); c.fillStyle = '#fff'; c.beginPath(); c.arc(24, 9, 3.5, 0, 7); c.fill();   // 손잡이 구멍
      c.fillStyle = '#000'; c.beginPath(); c.arc(19, 42, 15, 0, 7); c.fill();                                                  // 초승달
      c.fillStyle = '#fff'; c.beginPath(); c.arc(27, 35, 12, 0, 7); c.fill();
      c.fillStyle = '#000'; var zx = 29, zy = 17, zs = 14, zt = 4;                                                               // Z
      c.fillRect(zx, zy, zs, zt); c.fillRect(zx, zy + zs - zt, zs, zt);
      for (var i = 0; i < zs; i++) c.fillRect(Math.round(zx + (zs - zt) * (1 - i / (zs - 1))), zy + i, zt, 1);
    });
    var card = H.plane(0.24, 0.32, { pos: [0, -0.16, 0.012], albedo: 0.95, emissive: 0.5, twoSided: true }); card.mat.map = H.tex(cv);
    g.add(card);
    return g;
  }

  function plateLines(id) {
    var g = H.progress.guest(id), st = H.hotel.state();
    if (!g) return ['#' + id];
    var name = g.name;
    if (id === '451' && !H.progress.isSolved(st, '451')) name = '■■■';
    return ['#' + id, name];
  }

  function scrollFor(z) { return H.clamp((Z0 - (z + FOCUS)) / (Z0 - Z1), 0, 1) * SCROLL; }

  // 문 판: 가까운 끝은 벽 선, 먼 끝은 복도 안쪽으로 나와(톱니) 걸어오는 쪽을 본다. c 가운데, n 법선(복도 쪽), t 축(+z 쪽)
  function alcove(L) {
    var s = L.side, n = [-s * Math.cos(TILT), 0, Math.sin(TILT)], t = [s * Math.sin(TILT), 0, Math.cos(TILT)];
    return { c: [s * HW - t[0] * WP / 2, 0, L.z], n: n, t: t, near: [s * HW, 0, L.z + t[2] * WP / 2], far: [s * HW - t[0] * WP, 0, L.z - t[2] * WP / 2], rotY: Math.atan2(n[0], n[2]) };
  }
  // 벽 한 토막: p0→p1(바닥 위 x,z), n = 복도 쪽 법선
  function wallSeg(p0, p1, n) {
    var dx = p1[0] - p0[0], dz = p1[2] - p0[2], len = Math.hypot(dx, dz);
    if (len < 0.01) return null;
    var g = H.group({ pos: [(p0[0] + p1[0]) / 2, 0, (p0[2] + p1[2]) / 2], rot: [0, Math.atan2(n[0], n[2]), 0] });
    var up = H.plane(len, 1.95, { pos: [0, 1.925, 0], albedo: 0.62, repeat: [len / 0.5, 1.95] }); up.mat.map = tex.paper; g.add(up);
    var lo = H.box(len, 1.0, 0.04, { pos: [0, 0.5, 0.02], albedo: 0.42, uv: 'world', uvScale: 1 }); lo.mat.map = tex.board; g.add(lo);
    g.add(H.box(len, 0.05, 0.07, { pos: [0, 1.02, 0.035], albedo: 0.3 }));
    g.add(H.box(len, 0.08, 0.05, { pos: [0, 2.86, 0.025], albedo: 0.5 }));
    H.scene.add(g);
    chunks.push({ node: g, z0: Math.min(p0[2], p1[2]), z1: Math.max(p0[2], p1[2]) });
    return g;
  }
  // 문이 앉는 벽: 문 자리는 실제로 뚫려 있다(문이 안쪽으로 열릴 때 벽에 파묻히지 않게). 양옆 조각 + 문 위 조각
  function wallSegDoor(p0, p1, n) {
    var dx = p1[0] - p0[0], dz = p1[2] - p0[2], len = Math.hypot(dx, dz), ux = dx / len, uz = dz / len;
    var half = H.door.W / 2 + 0.05, m = len / 2;
    function at(d) { return [p0[0] + ux * d, 0, p0[2] + uz * d]; }
    wallSeg(p0, at(m - half), n);
    wallSeg(at(m + half), p1, n);
    var top = H.door.H + 0.06, h = 2.9 - top;
    var g = H.group({ pos: [(p0[0] + p1[0]) / 2, 0, (p0[2] + p1[2]) / 2], rot: [0, Math.atan2(n[0], n[2]), 0] });
    var up = H.plane(half * 2, h, { pos: [0, top + h / 2, 0], albedo: 0.62, repeat: [half * 2 / 0.5, h] }); up.mat.map = tex.paper; g.add(up);
    g.add(H.box(half * 2, 0.08, 0.05, { pos: [0, 2.86, 0.025], albedo: 0.5 }));
    H.scene.add(g);
    chunks.push({ node: g, z0: Math.min(p0[2], p1[2]), z1: Math.max(p0[2], p1[2]) });
  }
  // 문 안쪽 공간(문틀 뒤로 움푹 들어간 상자의 안쪽 면). lit: 손님이 있는 방은 따뜻한 빛, 아니면 어둠
  function recess() {
    var W = H.door.W + 0.08, HT = H.door.H + 0.04, D = 1.05, z = -0.1, g = H.group({ name: 'recess' });
    var o = function (x) { x.albedo = 0; x.unlit = true; x.outline = false; x.castShadow = false; return x; };
    g.add(H.plane(W, HT, o({ name: 'back', pos: [0, HT / 2, z - D] })));
    g.add(H.plane(D, HT, o({ name: 'sideL', pos: [-W / 2, HT / 2, z - D / 2], rot: [0, Math.PI / 2, 0] })));
    g.add(H.plane(D, HT, o({ name: 'sideR', pos: [W / 2, HT / 2, z - D / 2], rot: [0, -Math.PI / 2, 0] })));
    g.add(H.plane(W, D, o({ name: 'top', pos: [0, HT, z - D / 2], rot: [Math.PI / 2, 0, 0] })));
    g.add(H.plane(W, D, o({ name: 'bottom', pos: [0, 0.012, z - D / 2], rot: [-Math.PI / 2, 0, 0] })));
    return g;
  }
  function lightRecess(g) {
    g.find('back').set({ albedo: 1, emissive: 1, glow: 1 });
    ['sideL', 'sideR', 'top', 'bottom'].forEach(function (k) { g.find(k).set({ albedo: 0.55, emissive: 0.3, glow: 0.55 }); });
  }
  // 한쪽 벽: 문 자리마다 비스듬한 판(톱니), 빈 벽 자리는 평평하게
  function buildSide(side, zNear, zFar) {
    var x = side * HW, nWall = [-side, 0, 0], z = zNear;
    LAYOUT.filter(function (L) { return L.side === side && L.id !== 'wall'; }).forEach(function (L) {
      var A = alcove(L);
      wallSeg([x, 0, z], A.near, nWall);                                      // 곧은 벽
      wallSegDoor(A.near, A.far, A.n);                                         // 문이 앉는 판
      // 톱니 뒷면과 그 바로 뒤 벽 조각: 문에 가려 안 보이는 자리. 문을 열 때는 안쪽 공간을 가로지르므로 끈다
      var b1 = wallSeg(A.far, [x, 0, A.far[2]], [0, 0, -1]), zb = Math.max(A.far[2] - 0.55, zFar);
      var b2 = wallSeg([x, 0, A.far[2]], [x, 0, zb], nWall);
      behind[L.id] = [b1, b2].filter(Boolean);
      z = zb;
    });
    wallSeg([x, 0, z], [x, 0, zFar], nWall);
  }

  var LAMP_I = 2.2;   // 열린 방 문 앞 등 세기
  var VIEW = 13;      // 그리는 거리(m)
  function makeDoor(L) {
    var st = H.hotel.state(), P = H.progress;
    var open = P.isOpen(st, L.id), solved = P.isSolved(st, L.id);
    var A = L.side ? alcove(L) : { c: [0, 0, L.z], n: [0, 0, 1], rotY: 0 };
    var g = H.group({ name: 'door' + L.id, pos: [A.c[0] + A.n[0] * 0.1, 0, A.c[2] + A.n[2] * 0.1], rot: [0, A.rotY, 0] });
    var d = H.door.build({ name: 'd' + L.id, parts: ['frame', 'panel', 'knob', 'lock', 'plate', 'lamp'], plateText: plateLines(L.id), lampOn: open && !solved, label: '#' + L.id, panelAlbedo: 0.36, frameAlbedo: 0.24,
      onClick: function () { clickDoor(L.id); } });
    d.pickable = true;
    g.add(d);
    // 문 뒤 어둠(열리면 보임)
    var inside = recess(); d.add(inside);   // 문의 자식으로: 판자 틈으로 들어간 클릭도 문을 누른 것이 된다
    var leak = d.find('leak'); if (leak) leak.visible = false;   // 문 부품의 얇은 뒷판 대신 움푹 들어간 공간을 쓴다
    H.scene.add(g);
    // 벽 선에서 복도로 튀어나온 돌출 간판(걸어오는 쪽을 정면으로 본다). 벽감의 먼 끝 위
    var sg = null, bulb = null;
    if (L.side) {
      var lines = plateLines(L.id);
      sg = H.group({ name: 'sign' + L.id, label: '#' + L.id, pos: [A.far[0] - L.side * 0.34, 2.46, A.far[2] + 0.04], onClick: function () { clickDoor(L.id); } });
      // 번호만 크게(이름은 문패에). 멀리서도 읽히게 불 켠 듯 밝은 판
      var face = H.canvasPlane(36, 16, function (c, w, h) {
        c.fillStyle = '#f3ead0'; c.fillRect(0, 0, w, h); c.fillStyle = '#1a140e';
        c.fillRect(1, 1, w - 2, 1); c.fillRect(1, h - 2, w - 2, 1); c.fillRect(1, 1, 1, h - 2); c.fillRect(w - 2, 1, 1, h - 2);
        H.text(c, lines[0], w / 2, 2, { color: '#1a140e', align: 'center' });
      }, { scale: 0.02, albedo: 1.5, unlit: true });
      face.pos = [0, 0, 0.026]; sg.add(face);
      sg.add(H.box(0.78, 0.38, 0.045, { albedo: 0.22 }));
      sg.add(H.box(0.03, 0.26, 0.03, { pos: [L.side * 0.26, 0.31, 0], albedo: 0.2 })); sg.add(H.box(0.03, 0.26, 0.03, { pos: [-L.side * 0.26, 0.31, 0], albedo: 0.2 }));   // 천장에 거는 줄
      bulb = H.sphere(0.05, 10, 6, { name: 'signBulb', pos: [0, 0.24, 0.03], albedo: 0.4 });
      sg.add(bulb);
      H.scene.add(sg);
    }
    var info = { id: L.id, g: g, door: d, open: open, solved: solved, L: L, hanger: null, bulb: bulb, sign: sg, n: A.n, inside: inside };
    setBulb(info, open && !solved && !L.drop);
    if (!open || L.drop) {
      var h = hanger(); h.pos = [H.door.W / 2 - 0.12, 1.0 + 0.04, 0.12]; d.data.parts.panel.data.leaf.add(h); info.hanger = h;
      if (L.drop) { D_lamp(info, false); }
    }
    if (solved) d.data.parts.panel.rot[1] = 0.42;   // 손님이 나간 방: 살짝 열린 채 어둡다
    // 문 앞 바닥에 떨어지는 등 빛
    info.light = H.scene.light({ pos: H.m4.point(H.m4.trs(g.pos, g.rot, [1, 1, 1]), [0, 1.15, 0.85]), intensity: open && !solved && !L.drop ? LAMP_I : 0, range: 1.9, accent: 1, color: [1, 0.86, 0.6] });
    doors[L.id] = info;
    chunks.push({ node: g, z0: L.z - 1, z1: L.z + 1, door: info });
    if (sg) chunks.push({ node: sg, z0: L.z - 1, z1: L.z + 1 });
    return g;
  }
  // 벽에서 튀어나온 찾기 문패(404 자리)가 가까이 오면 다 보이게 고개를 돌린다(2026-12-16 평가 3회차: 폭 900에서 문패 오른쪽 절반이 잘림).
  // pts: 문패 양 끝(월드). 앞쪽 3m 안에서만, 0.35m보다 가까워지면(바로 옆을 지나감) 풀린다
  function keepYaw(yt, pts, cam) {
    var half = Math.atan(Math.tan(cam.fov * Math.PI / 360) * Math.max(0.3, cam.aspect || 16 / 9)) - 0.07;   // 가로 시야 절반 - 가장자리 여유
    var lo = -1e9, hi = 1e9, w = 1;
    for (var i = 0; i < pts.length; i++) {
      var p = pts[i], dz = camZ - p[2];
      if (dz < 0.35 || dz > 3) return yt;
      w = Math.min(w, H.clamp((dz - 0.35) / 0.15, 0, 1), H.clamp((3 - dz) / 0.6, 0, 1));
      var a = Math.atan2(p[0], dz);
      lo = Math.max(lo, a - half); hi = Math.min(hi, a + half);
    }
    if (lo > hi) return yt;
    return yt + (H.clamp(yt, lo, hi) - yt) * w;
  }
  // 잠긴 문: 걸개만 흔들리던 것을 문짝이 문틀 안에서 덜컹·손잡이가 걸림·간판 흔들림까지(2026-12-16 평가 3회차: 불 꺼진 301 문 무반응)
  function rattleLocked(info) {
    var d = info.door, P = d.data.parts;
    H.door.rattle(d); H.sfx('thud', { delay: 0.04 });
    if (P.knob) { H.sfx('click'); H.wobble(P.knob, 'rot', 2, 0.45, function (r) { return -Math.abs(Math.sin(r * Math.PI * 3)) * 0.45 * (1 - r); }); }
    if (P.panel) H.wobble(P.panel, 'pos', 2, 0.45, function (r) { return Math.sin(r * Math.PI * 6) * 0.025 * (1 - r); });
    if (info.sign) H.wobble(info.sign, 'rot', 2, 0.8, function (r) { return Math.sin(r * Math.PI * 5) * 0.07 * (1 - r); });
    if (info.hanger) { H.sfx('swing'); H.anim(1.2, function (k, r) { info.hanger.rot[2] = Math.sin(r * 14) * 0.35 * (1 - r); }, { ease: 'linear', group: 'room' }); }
  }
  function D_lamp(info, on) { H.door.setLamp(info.door.data.parts.lamp, on); setBulb(info, on); }
  function setBulb(info, on) { if (!info.bulb) return; info.bulb.mat.glow = on ? 1 : 0; info.bulb.mat.emissive = on ? 1 : 0; info.bulb.mat.albedo = on ? 1 : 0.3; }

  // 스크롤로 걷기(실제 문서 스크롤 값을 움직인다)
  var PXM = SCROLL / (Z0 - Z1), walkAnim = 0;
  function walkTo(y, speed) {
    y = H.clamp(y, 0, SCROLL);
    var y0 = window.scrollY || 0, d = Math.abs(y - y0);
    if (d < 2) return Promise.resolve();
    var my = ++walkAnim, dur = H.clamp(d / PXM / (speed || 2.6), 0.35, 2.6);
    return H.anim(dur, function (k) { if (my === walkAnim) window.scrollTo(0, y0 + (y - y0) * k); }, { ease: 'inOut', group: 'room' });
  }
  function doorY(info) { return scrollFor(info.L.z); }
  function nearDoor(info) { return Math.abs((window.scrollY || 0) - doorY(info)) < 0.9 * PXM || (doorY(info) >= SCROLL - 1 && (window.scrollY || 0) > SCROLL - 0.9 * PXM); }
  function clickDoor(id, o) {
    var info = doors[id]; if (!info || entering) return;
    // 멀리 있는 문(또는 간판)을 누르면 그 앞까지 걸어간다. 앞에서 한 번 더 누르면 들어간다
    if (!(o && o.here) && !nearDoor(info)) { walkTo(doorY(info)); return; }
    if (!info.open) { rattleLocked(info); return; }
    entering = true;
    var unlock = H.input.lock();
    (behind[id] || []).forEach(function (n) { n.data.off = true; n.visible = false; });
    if (!info.solved) lightRecess(info.inside);   // 손님이 있는 방은 문틈으로 빛이 새어 나온다
    H.door.turnKnob(info.door, 0.2);
    H.after(0.25, function () { H.door.open(info.door, 1.05, 0.9); });
    // 카메라가 문 쪽으로
    var wp = info.g.pos, n = info.n;
    var tgt = [wp[0] - n[0] * 2, 1.3, wp[2] - n[2] * 2];
    var p0 = H.camera.pos.slice(), t0 = H.camera.target.slice();
    var p1 = [wp[0] + n[0] * 0.9, 1.5, wp[2] + n[2] * 0.9];
    H.anim(1.1, function (k) { H.camera.pos = H.v3.lerp(p0, p1, k); H.camera.target = H.v3.lerp(t0, tgt, k); }, { ease: 'inOut', delay: 0.35, group: 'room' })
      .then(function () { unlock(); H.go(id).then(function () { entering = false; }); });   // 방이 바뀌는 동안(어두워지는 0.25초)에도 카메라는 문 앞에
    for (var i = 0; i < 3; i++) H.sfx('step', { delay: 0.35 + i * 0.3, pan: (i % 2 ? 0.2 : -0.2) });
  }

  function dropHanger(info) {
    var h = info.hanger; if (!h) return;
    info.hanger = null;
    H.sfx('swing');
    var p0 = h.pos.slice();
    H.anim(0.9, function (k, r) {
      h.pos = [p0[0], p0[1] - H.ease.bounce(r) * 1.0, p0[2] + r * 0.1];
      h.rot[2] = r * 1.4; h.rot[0] = -r * 0.3;
    }, { ease: 'linear', group: 'room' }).then(function () {
      H.sfx('paper');
      // 전등이 깜빡이며 켜진다
      var seq = [1, 0, 1, 0, 1];
      seq.forEach(function (v, i) { H.after(0.12 * i, function () { D_lamp(info, !!v); info.light.intensity = v ? LAMP_I : 0; if (v) H.sfx('click'); }); });
      H.after(1.4, function () { h.visible = false; });
    });
  }

  function wallSlot(scrollY) {
    // 404 자리에 맞춘 문서 속 빈 칸(찾기 기능 같은 DOM이 들어갈 자리)
    var sc = document.getElementById('scroller');
    slot = H.el('div', 'hall-wall-slot', sc);
    slot.style.cssText = 'position:absolute;left:0;width:100%;height:' + Math.round(window.innerHeight) + 'px;top:' + Math.round(scrollY) + 'px;pointer-events:none;';
    sc.style.position = 'relative';
    return slot;
  }

  // 힌트용: 가장 가까운 불 켜진 방(손님이 남은 방)
  function nearestOpen() {
    var best = null, bd = 1e9, sy = window.scrollY || 0;
    for (var id in doors) { var d = doors[id]; if (!d.open || d.solved || d.hanger) continue; var dist = Math.abs(doorY(d) - sy) + (doorY(d) < sy - 10 ? 400 : 0); if (dist < bd) { bd = dist; best = d; } }
    return best;
  }
  H.hall = { LAYOUT: LAYOUT, SCROLL: SCROLL, scrollFor: scrollFor, doors: doors, wall: null,
    walkTo: walkTo,
    nearestOpen: function () { var d = nearestOpen(); return d ? d.door : null; },
    walkToOpen: function () { var d = nearestOpen(); if (d) walkTo(doorY(d)); } };

  var hallDef = H.room({
    id: 'hall',
    cursor: 'default',
    palette: { ink: '#14100d', paper: '#e6d5ae', accent: '#ffb347' },
    scroll: SCROLL,
    baseHints: [
      { draw: function (c, w, h, t, col) { // 열린 문(불 켜진 문)
        c.fillStyle = col.ink; c.fillRect(28, 14, 20, 40); c.fillStyle = col.paper; c.fillRect(30, 16, 16, 38);
        c.fillStyle = col.accent; c.fillRect(34, 6, 8, 4); c.fillStyle = col.ink; c.fillRect(42, 34, 2, 2);
      } },
      { draw: function (c, w, h, t, col) { // 스크롤
        c.fillStyle = col.ink; c.fillRect(30, 10, 16, 26); c.fillStyle = col.paper; c.fillRect(31, 11, 14, 24); c.fillStyle = col.ink; c.fillRect(37, 13, 2, 6);
        var y = 40 + (Math.floor(t * 3) % 3) * 4; H.glyph.arrow(c, 38, y - 4, 38, y + 6, { ink: col.ink, head: 4 });
      } },
      { draw: function (c, w, h, t, col) { c.fillStyle = col.accent; c.fillRect(30, 20, 16, 30); } }
    ],
    build: function (ctx) {
      makeTex();
      var S = H.scene, P = H.progress;
      doors = H.hall.doors = {}; dustParts = []; entering = false; camZ = Z0; lastStepZ = Z0;
      S.ambient = [0.24, 0.215, 0.19]; S.fog = 0.055; S.look = { exposure: 1.08, gamma: 1, ao: 0.75, darkEdge: 0.35, bg: 0 };
      S.lamp = { on: true, intensity: 0.85, range: 3.4, color: [1, 0.93, 0.8], accent: 0.04, offset: 0.6, follow: 9 };
      S.shadow = { pos: [0, 2.7, 0], target: [0, 0, -3], fov: 110, range: 9, intensity: 0.55, color: [1, 0.9, 0.75], accent: 0.02 };
      chunks = [];
      var zBack = Z0 + 1.6, len = zBack - ZEND, zc = (zBack + ZEND) / 2, FW = HW + 0.3;
      // 바닥·카펫·천장(벽감까지 덮는 폭)
      var fl = H.plane(FW * 2, len, { up: true, pos: [0, 0, zc], albedo: 0.4, repeat: [FW * 2 / 0.5, len / 0.5] }); fl.mat.map = tex.floor; S.add(fl);
      var cp = H.plane(1.3, len, { up: true, pos: [0, 0.006, zc], albedo: 0.58, repeat: [1, len / 0.6] }); cp.mat.map = tex.carpet; S.add(cp);
      S.add(H.plane(FW * 2, len, { pos: [0, 2.9, zc], rot: [Math.PI / 2, 0, 0], albedo: 0.35 }));
      // 양쪽 벽(문마다 벽감)
      buildSide(-1, zBack, ZEND); buildSide(1, zBack, ZEND);
      // 끝 벽과 시작(로비 쪽) 벽
      // 끝 벽(503 자리는 뚫려 있다)
      var eh = H.door.W / 2 + 0.05, et = H.door.H + 0.06;
      [-1, 1].forEach(function (k) { S.add(H.plane(HW - eh, 2.9, { pos: [k * (HW + eh) / 2, 1.45, ZEND], albedo: 0.55 })); });
      S.add(H.plane(eh * 2, 2.9 - et, { pos: [0, (2.9 + et) / 2, ZEND], albedo: 0.55 }));
      var back = H.plane(HW * 2, 2.9, { pos: [0, 1.45, zBack], rot: [0, Math.PI, 0], albedo: 0.4 }); S.add(back);
      // 천장 등
      lights = [];
      for (var z = 0; z > ZEND; z -= 3.45) {
        var lg = H.group({ pos: [0, 2.9, z] });
        lg.add(H.cyl(0.18, 0.12, 0.08, 14, { pos: [0, -0.06, 0], albedo: 0.9, glow: 0.7, emissive: 0.8 }));
        lg.add(H.cyl(0.2, 0.2, 0.02, 14, { pos: [0, -0.01, 0], albedo: 0.4 }));
        S.add(lg);
        lights.push(S.light({ pos: [0, 2.6, z], intensity: 0.4, range: 4.0, accent: 0.05, color: [1, 0.9, 0.75] }));
      }
      // 로비로 돌아가는 표지(복도 시작, 오른쪽)
      var post = H.group({ name: 'toLobby', label: '로비', pos: [0.85, 0, 0.6], onClick: function () { H.go('lobby'); } });
      post.add(H.cyl(0.02, 0.02, 1.3, 8, { pos: [0, 0.65, 0], albedo: 0.3 }));
      post.add(H.cyl(0.15, 0.18, 0.04, 12, { pos: [0, 0.02, 0], albedo: 0.3 }));
      post.add(H.canvasPlane(32, 20, function (c) {
        c.fillStyle = '#eee'; c.fillRect(0, 0, 32, 20); c.fillStyle = '#222'; c.fillRect(1, 1, 30, 1); c.fillRect(1, 18, 30, 1); c.fillRect(1, 1, 1, 18); c.fillRect(30, 1, 1, 18);
        // 종 그림 + 뒤 화살표
        c.fillRect(16, 12, 11, 2); for (var i = 0; i < 5; i++) c.fillRect(17 + i - 0, 11 - i, 9 - i * 2 > 0 ? 9 - i * 2 : 1, 1); c.fillRect(21, 5, 1, 2);
        for (i = 0; i < 6; i++) c.fillRect(4 + i, 10, 1, 1); c.fillRect(5, 8, 1, 5); c.fillRect(4, 9, 1, 3);
      }, { scale: 0.012, pos: [0, 1.38, 0.01], albedo: 1, emissive: 0.15, twoSided: true }));
      S.add(post);

      // 문들
      var drops = [];
      var ann = H.progress.takeAnnouncements(H.hotel.state());
      if (ann.rooms.length) { H.hotel.set(ann.state); drops = ann.rooms; }
      LAYOUT.forEach(function (L) {
        if (L.id === 'wall') return;
        L.drop = drops.indexOf(L.id) >= 0;
        makeDoor(L);
        if (L.drop) pendingDrop.push(L.id);
      });
      pendingDrop = drops.slice();
      // 빈 벽과 입간판(404 자리)
      var W = LAYOUT[3];
      var wallInfo = { center: [W.side * HW, 1.3, W.z], normal: [-W.side, 0, 0], scrollY: scrollFor(W.z), width: 1.6, height: 2.6 };
      var sign = H.group({ name: 'sign', pos: [W.side * (HW - 0.75), 0, W.z - 0.1], rot: [0, -W.side * 0.5, 0] });
      var signCv = H.canvas(44, 52, function (c) {
        c.fillStyle = '#f2e8c8'; c.fillRect(0, 0, 44, 52);
        c.fillStyle = '#111'; for (var i = -48; i < 44; i += 8) { c.beginPath(); c.moveTo(i, 0); c.lineTo(i + 4, 0); c.lineTo(i + 4 + 8, 8); c.lineTo(i + 8, 8); c.fill(); }
        c.fillRect(0, 8, 44, 1); c.fillRect(0, 0, 1, 52); c.fillRect(43, 0, 1, 52); c.fillRect(0, 51, 44, 1);
        H.text(c, '공사중', 22, 14, { color: '#111', align: 'center' });
        // 삽 든 사람 그림
        c.fillRect(19, 40, 1, 6); c.fillRect(17, 41, 5, 1); c.fillRect(19, 38, 2, 2); c.fillRect(24, 39, 1, 7); c.fillRect(23, 46, 3, 2);
      });
      var face = H.plane(0.55, 0.65, { pos: [0, 0.66, 0.12], rot: [-0.2, 0, 0], albedo: 0.95, emissive: 0.1 }); face.mat.map = H.tex(signCv);
      sign.add(face);
      sign.add(H.box(0.6, 0.7, 0.02, { pos: [0, 0.66, 0.1], rot: [-0.2, 0, 0], albedo: 0.4 }));
      sign.add(H.box(0.6, 0.7, 0.02, { pos: [0, 0.66, -0.1], rot: [0.2, 0, 0], albedo: 0.4 }));
      S.add(sign);
      // 벽 액자 몇 개(빈 벽은 비워 둔다)
      [[-1, LAYOUT[1].z], [1, LAYOUT[6].z], [-1, LAYOUT[5].z]].forEach(function (fz, i) {
        var s = fz[0], z = fz[1], fr = H.group({ pos: [s * (HW - 0.03), 1.7, z], rot: [0, -s * Math.PI / 2, 0] });
        fr.add(H.box(0.5, 0.38, 0.03, { albedo: 0.3 }));
        fr.add(H.canvasPlane(24, 18, function (c) {
          c.fillStyle = '#ccc'; c.fillRect(0, 0, 24, 18); c.fillStyle = '#555';
          if (i % 2) { c.fillRect(0, 12, 24, 6); c.beginPath(); c.arc(16, 6, 3, 0, 7); c.fill(); }
          else { c.beginPath(); c.moveTo(0, 18); c.lineTo(9, 6); c.lineTo(14, 12); c.lineTo(18, 8); c.lineTo(24, 18); c.fill(); }
        }, { scale: 0.0185, pos: [0, 0, 0.017], albedo: 0.85 }));
        S.add(fr); chunks.push({ node: fr, z0: z - 0.3, z1: z + 0.3 });
      });
      var wallGroup = H.group({ name: 'hallWall', pos: wallInfo.center });
      S.add(wallGroup);
      wallInfo.group = wallGroup;
      wallInfo.slot = wallSlot(wallInfo.scrollY);
      H.hall.wall = wallInfo;
      if (H.hooks.hallWall) { try { H.hooks.hallWall(wallInfo); } catch (e) { console.error(e); } }

      // 들어온 곳에 맞춰 스크롤
      var focus = ctx.focus || (ctx.from && doors[ctx.from] ? ctx.from : null);
      if (ctx.from === '404' && !ctx.focus) focus = 'wall';
      var y0 = 0;
      if (focus && doors[focus]) y0 = scrollFor(doors[focus].L.z);
      else if (focus === 'wall') y0 = wallInfo.scrollY;
      camZ = Z0 - (y0 / SCROLL) * (Z0 - Z1);
      lastStepZ = camZ;
      facing = null;
      if (focus && doors[focus] && doors[focus].L.side) {
        facing = { side: doors[focus].L.side, y: y0 };
        yaw = facing.side * (0.22 + FACE_YAW);   // 첫 장면부터 문을 본다(돌아가는 모습 없이)
      }
      requestAnimationFrame(function () { window.scrollTo(0, y0); });
      H.camera.set({ pos: [0, 1.55, camZ], target: [0, 1.45, camZ - 3], fov: 58, parallax: 0.06 });
      this._focus = focus; this._locked = ctx.opts && ctx.opts.locked;
      this._knock = H.on('findKnock', wallDust);
    },
    enter: function (ctx) {
      if (this._locked && this._focus && doors[this._focus]) {
        var id = this._focus;
        H.after(0.5, function () { clickDoor(id, { here: true }); });
      }
      // 처음 들어오면 카메라가 저절로 두세 걸음 걸어간다(스크롤 = 걷기를 보여 준다)
      if (ctx.first && !this._focus) {
        H.after(0.7, function () { if (H.nav.id === 'hall' && (window.scrollY || 0) < 5) walkTo(2.6 * PXM, 1.6); });
      }
      // 방향키·PageDown·PageUp으로 걷기
      this._keys = function (e) {
        if (H.input.locks || entering || H.say.busy() || (e.target && e.target.closest && e.target.closest('input,textarea,[contenteditable]'))) return;
        if (H.ui.isPaused && H.ui.isPaused()) return;
        var k = e.key, d = 0;
        if (k === 'ArrowDown' || k === 'ArrowUp') d = (k === 'ArrowDown' ? 1 : -1) * STEP * PXM;
        else if (k === 'PageDown' || k === 'PageUp') d = (k === 'PageDown' ? 1 : -1) * STEP * 2 * PXM;
        else if (k === 'End' || k === 'Home') d = (k === 'End' ? 1 : -1) * SCROLL;
        if (!d) return;
        e.preventDefault();
        walkTo((window.scrollY || 0) + d);
      };
      window.addEventListener('keydown', this._keys);
      this._wheel = function () { walkAnim++; };   // 사용자가 휠을 굴리면 자동 걷기를 멈춘다
      window.addEventListener('wheel', this._wheel, { passive: true });
    },
    update: function (dt, t) {
      var S = H.scene;
      var sy = H.clamp(window.scrollY || 0, 0, SCROLL);
      var want = Z0 - (sy / SCROLL) * (Z0 - Z1);
      camZ += (want - camZ) * Math.min(1, dt * 8);
      // 발소리
      if (Math.abs(camZ - lastStepZ) > 0.75) { stepSide = -stepSide; H.sfx('step', { pan: stepSide * 0.3 }); lastStepZ = camZ; }
      // 가까운 문 쪽으로 고개를 살짝 돌린다
      var yt = 0;
      LAYOUT.forEach(function (L) { if (!L.side || L.id === 'wall') return; var d = (L.z + FOCUS) - camZ; yt += L.side * 0.22 * Math.exp(-d * d / 1.0); });
      if (facing) { if (Math.abs(sy - facing.y) > 0.4 * PXM) facing = null; else yt += facing.side * FACE_YAW; }
      // 창이 16:9보다 좁으면 16:9의 가로 시야를 지킨다(로비와 같은 방식). 좁은 창에서 벽의 찾기 칸·옆 문이 화면 밖으로 잘리지 않게
      var cam = H.camera, asp = Math.max(0.3, cam.aspect || 16 / 9);
      cam.fov = asp < 16 / 9 ? H.clamp(2 * Math.atan(Math.tan(29 * Math.PI / 180) * (16 / 9) / asp) * 180 / Math.PI, 58, 78) : 58;
      if (H.hall.wall && H.hall.wall.keepInView) yt = keepYaw(yt, H.hall.wall.keepInView, cam);
      yaw += (yt - yaw) * Math.min(1, dt * 3);
      if (!entering) {
        H.camera.pos = [0, 1.55 + Math.sin(camZ * 3.2) * 0.012, camZ];
        H.camera.target = [Math.sin(yaw) * 3, 1.42, camZ - Math.cos(yaw) * 3];
      }
      S.shadow.pos = [0.2, 2.75, camZ - 0.6]; S.shadow.target = [0, 0, camZ - 3.6];
      // 보이는 것만 그린다: 카메라 앞 VIEW m, 뒤 1.5m 안
      chunks.forEach(function (c) { c.node.visible = !c.node.data.off && c.z0 < camZ + 1.5 && c.z1 > camZ - VIEW; });
      // 가까운 천장 등만 켠다(빛 개수 제한)
      var sorted = lights.slice().sort(function (a, b) { return Math.abs(a.pos[2] - camZ + 2.5) - Math.abs(b.pos[2] - camZ + 2.5); });
      lights.forEach(function (l) { l.on = false; }); sorted.slice(0, 2).forEach(function (l) { l.on = true; });
      // 앞쪽 문 등 빛(최대 3)
      var dl = []; for (var id in doors) { var lt = doors[id].light; lt.on = false; if (lt.intensity > 0 && lt.pos[2] < camZ + 0.5) dl.push(lt); }
      dl.sort(function (a, b) { return Math.abs(a.pos[2] - camZ + 2) - Math.abs(b.pos[2] - camZ + 2); }).slice(0, 3).forEach(function (l) { l.on = true; });
      // 새로 열린 문: 보이는 거리에 오면 걸개가 떨어진다
      if (pendingDrop.length) {
        pendingDrop = pendingDrop.filter(function (id) {
          var info = doors[id]; if (!info) return false;
          var d = camZ - info.L.z;
          if (d > 1.2 && d < 7.5) { H.after(0.3, function () { dropHanger(info); }); info.open = true; return false; }
          return true;
        });
      }
      // 먼지
      dustParts = dustParts.filter(function (p) {
        p.data.v[1] -= dt * 0.6; p.pos[1] += p.data.v[1] * dt; p.pos[0] += p.data.v[0] * dt;
        if (p.pos[1] < 0.02) { p.remove(); return false; } return true;
      });
    },
    leave: function () {
      if (this._knock) this._knock();
      if (this._keys) window.removeEventListener('keydown', this._keys);
      if (this._wheel) window.removeEventListener('wheel', this._wheel);
      if (slot) { slot.remove(); slot = null; }
      H.hall.wall = null;
    }
  });

  // 찾기 키(8명 전): 빈 벽에서 먼지가 떨어진다
  function wallDust() {
    var w = LAYOUT[3], r = H.rng(Date.now() & 0xffff);
    for (var i = 0; i < 26; i++) {
      var p = H.box(0.014, 0.014, 0.014, { albedo: 0.9, emissive: 0.3, outline: false, castShadow: false, pos: [w.side * (HW - 0.03 - r() * 0.05), 2.4 + r() * 0.4, w.z + (r() - 0.5) * 1.4] });
      p.noPick = true; p.data.v = [-w.side * r() * 0.05, -r() * 0.3]; H.scene.add(p); dustParts.push(p);
    }
    H.sfx('paper', { pan: w.side * 0.5 });
  }

  // 404 담당이 복도 힌트를 바꿀 수 있는 훅: H.hooks.hallHints() → { hints, fallback, hintId } 또는 null
  function hook() { try { return H.hooks.hallHints ? H.hooks.hallHints() : null; } catch (e) { console.error(e); return null; } }
  Object.defineProperty(hallDef, 'hints', { configurable: true, get: function () { var h = hook(); return (h && h.hints) || hallDef.baseHints; } });
  Object.defineProperty(hallDef, 'fallback', { configurable: true, get: function () { var h = hook(); return (h && h.fallback) || null; } });
  Object.defineProperty(hallDef, 'hintId', { configurable: true, get: function () { var h = hook(); return (h && h.hintId) || null; } });
})();
