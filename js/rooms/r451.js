// 451호 ■■■(한가림) — 인쇄. 커서도 손님도 눈에 안 보이는 기록 보관실.
// 인쇄 미리보기에만 "지금 이 방의 기록 사진"이 나오고, 거기에 손님이 찍혀 있다.
// 인쇄용 사진은 손님이 자리를 옮길 때마다 미리 2D 캔버스에 그려 두고, @media print에서는 그것만 보인다.
// 규칙(숨는 자리·사진·달아나기)은 js/logic/r451.js.
(function () {
  'use strict';
  var L = H.logic.r451;
  var rnd = H.rng(Date.now() % 100000);     // 방 연출용 난수(로직에는 함수로 넘긴다)
  var PW = 480, PH = 320;                    // 인쇄 사진 크기(픽셀)

  // 숨는 자리: 사진 속 손님 위치(발밑), 크기, 사진에서 겹치는 물건, 누를 물건 이름
  var SPOT = {
    curtain: { pos: [-0.3, 0, -1.95], scale: 1.4, node: 'curtain' },
    cabinetTop: { pos: [1.32, 1.36, -1.82], scale: 0.56, node: 'boxes' },
    cabinetSide: { pos: [1.72, 0, -1.9], scale: 0.95, node: 'cabinet' },
    plant: { pos: [-1.66, 0, -1.78], scale: 1.25, node: 'plant' },
    underDesk: { pos: [0.18, 0, -0.95], scale: 0.62, node: 'desk' },
    coat: { pos: [1.88, 0, -0.5], scale: 1.0, node: 'coat' },
    underPrinter: { pos: [-1.3, 0, -0.42], scale: 0.55, node: 'stand' }
  };

  var R = {}, ctxRef = null, gen = 0, styleEl = null, printBox = null, photo = null, paper = null;
  var photoDirty = true, catching = false, giggleT = 8, unEvents = [], fbOn = false, printedOnce = false;

  H.audio.define('r451giggle', function (t, o, k) {
    [0, 0.13, 0.24].forEach(function (d, i) { k.tone('triangle', 880 - i * 60, t + d, 0.005, 0.05, 0.08, { to: 700 - i * 40, pan: o.pan }); });
  });
  H.audio.define('r451rustle', function (t, o, k) {
    for (var i = 0; i < 7; i++) k.noise(t + i * 0.05 + Math.random() * 0.03, 0.01, 0.07, 0.07, { f: 900 + Math.random() * 700, q: 0.8 }, { pan: o.pan });
  });
  H.audio.define('r451print', function (t, o, k) {
    for (var i = 0; i < 10; i++) k.noise(t + i * 0.09, 0.01, 0.06, 0.06, { f: 600, q: 3 }, { pan: o.pan });
    k.tone('square', 220, t, 0.02, 0.02, 0.9, { to: 260, pan: o.pan });
  });
  H.audio.define('r451shutter', function (t, o, k) {
    k.noise(t, 0.001, 0.3, 0.03, { f: 1800, q: 2 }, o); k.noise(t + 0.07, 0.001, 0.2, 0.04, { f: 1200, q: 2 }, o);
    k.tone('sine', 1400, t + 0.12, 0.02, 0.04, 0.5, { to: 2000 });
  });

  // ---------- 인쇄 CSS(방을 나가면 지운다) ----------
  var CSS = [
    '#r451-print{display:none;}',
    '@media print{',
    '  @page{margin:15mm;}',
    '  html,body{background:#fff!important;height:auto!important;overflow:visible!important;}',
    '  body>*:not(#r451-print){display:none!important;}',
    '  #r451-print{display:block!important;position:static!important;margin:10mm auto 0;width:120mm;break-inside:avoid;page-break-after:avoid;}',
    '  #r451-print canvas{display:block;width:120mm;height:80mm;image-rendering:pixelated;}',
    '}',
    '.doc451{position:absolute;left:0;top:0;transform-origin:0 0;font-family:Galmuri11,monospace;color:#111;',
    '  -webkit-user-select:text;user-select:text;cursor:text;white-space:pre;overflow:hidden;box-sizing:border-box;}',
    '.doc451{pointer-events:none!important;cursor:none;}',
    '.doc451.near{pointer-events:auto!important;cursor:text;}',
    '.doc451 .r{background:#111;color:#111;}',
    '.doc451 ::selection{background:#111;color:#e9e9e4;}',
    '.doc451 .r::selection{background:#fff;color:#111;}'
  ].join('\n');
  var DOC = [
    [['기록 보관실 이용 수칙', 0]],
    [['', 0]],
    [['1. ', 0], ['그는 눈에는 안 보여도', 1]],
    [['   ', 0], ['사진에는 찍힌다.', 1]],
    [['2. ', 0], ['사진은 종이로만', 1]],
    [['   ', 0], ['볼 수 있다.', 1]],
    [['3. 담당자 ', 0], ['비밀', 1]]
  ];

  // ---------- 사진 그리기(장면을 펜 그림으로) ----------
  function hull(pts) {
    pts = pts.slice().sort(function (a, b) { return a[0] - b[0] || a[1] - b[1]; });
    function cross(o, a, b) { return (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]); }
    var lo = [], up = [], i;
    for (i = 0; i < pts.length; i++) { while (lo.length >= 2 && cross(lo[lo.length - 2], lo[lo.length - 1], pts[i]) <= 0) lo.pop(); lo.push(pts[i]); }
    for (i = pts.length - 1; i >= 0; i--) { while (up.length >= 2 && cross(up[up.length - 2], up[up.length - 1], pts[i]) <= 0) up.pop(); up.push(pts[i]); }
    up.pop(); lo.pop(); return lo.concat(up);
  }
  function visibleChain(n) { while (n) { if (n.visible === false) return false; n = n.parent; } return true; }
  var ARROW = [[0, 0], [0, 16], [4, 12.5], [7, 18.5], [9.5, 17.5], [6.5, 11.5], [11.5, 11.5]];
  function drawPhoto(spot) {
    if (!photo || !R.room) return;
    var c = photo.getContext('2d'), cam = H.camera;
    if (camK > 0) return;   // 가까이 본 동안은 미뤘다가 돌아오면 그린다
    // 방의 update는 카메라 갱신보다 먼저 돈다: 들어온 첫 프레임에는 카메라 행렬이 아직 복도(앞 방) 것이라 사진이 하얗게 비었다
    // (2026-12-16 평가 2회차: 즉석 사진·인쇄 미리보기가 빈 틀). 지금 카메라 자리로 행렬부터 맞춘다
    cam.update(0);
    H.scene.root.updateWorld(null);
    var vw = H.view.cssW, vh = H.view.cssH, cw = Math.min(vw, vh * 1.5), ch = cw / 1.5;
    var ox = (vw - cw) / 2, oy = (vh - ch) / 2, sc = PW / cw;
    function P(p) { var s = cam.toScreen(p); if (!s) return null; return [(s.x - ox) * sc, (s.y - oy) * sc]; }
    var eye = cam.eye || cam.pos;
    function dist(p) { var dx = p[0] - eye[0], dy = p[1] - eye[1], dz = p[2] - eye[2]; return Math.sqrt(dx * dx + dy * dy + dz * dz); }
    c.fillStyle = '#fff'; c.fillRect(0, 0, PW, PH);
    // 방 모서리 선
    c.strokeStyle = '#000'; c.lineWidth = 1;
    var RB = R.box;   // [x0, x1, y1, zBack, zFront]
    function line(a, b) { var A = P(a), B = P(b); if (!A || !B) return; c.beginPath(); c.moveTo(Math.round(A[0]) + 0.5, Math.round(A[1]) + 0.5); c.lineTo(Math.round(B[0]) + 0.5, Math.round(B[1]) + 0.5); c.stroke(); }
    line([RB[0], 0, RB[3]], [RB[1], 0, RB[3]]); line([RB[0], RB[2], RB[3]], [RB[1], RB[2], RB[3]]);
    line([RB[0], 0, RB[3]], [RB[0], RB[2], RB[3]]); line([RB[1], 0, RB[3]], [RB[1], RB[2], RB[3]]);
    line([RB[0], 0, RB[3]], [RB[0], 0, RB[4]]); line([RB[1], 0, RB[3]], [RB[1], 0, RB[4]]);
    line([RB[0], RB[2], RB[3]], [RB[0], RB[2], RB[4]]); line([RB[1], RB[2], RB[3]], [RB[1], RB[2], RB[4]]);
    // 물건들: 각 부품의 상자를 화면에 옮긴 윤곽(먼 것부터)
    var items = [];
    R.room.walk(function (n) {
      if (!n.geo || !visibleChain(n) || n.data.noPhoto) return;
      var a = n.geo.min, b = n.geo.max, pts = [], cen = [0, 0, 0];
      for (var i = 0; i < 8; i++) {
        var w = H.m4.point(n.world, [i & 1 ? b[0] : a[0], i & 2 ? b[1] : a[1], i & 4 ? b[2] : a[2]]);
        cen[0] += w[0] / 8; cen[1] += w[1] / 8; cen[2] += w[2] / 8;
        var s = P(w); if (s) pts.push(s);
      }
      if (pts.length < 3) return;
      var alb = typeof n.mat.albedo === 'number' ? n.mat.albedo : 0.6;
      items.push({ d: dist(cen), hull: hull(pts), dark: alb < 0.32 });
    });
    // 손님(사진에만 찍힌다)
    if (spot && SPOT[spot]) {
      var sp = SPOT[spot], foot = sp.pos, top = [foot[0], foot[1] + sp.scale, foot[2]];
      var F = P(foot), T = P(top);
      if (F && T) items.push({ d: dist([foot[0], foot[1] + sp.scale / 2, foot[2]]) - 0.05, guest: true, F: F, T: T });
    }
    items.sort(function (p, q) { return q.d - p.d; });
    items.forEach(function (it) {
      if (it.guest) { drawGuest(c, it.F, it.T); return; }
      var h = it.hull; c.beginPath(); c.moveTo(h[0][0], h[0][1]); for (var i = 1; i < h.length; i++) c.lineTo(h[i][0], h[i][1]); c.closePath();
      c.fillStyle = '#fff'; c.fill();
      if (it.dark) {    // 어두운 물건은 성긴 빗금(잉크 절약)
        c.save(); c.clip(); c.strokeStyle = '#000'; c.lineWidth = 1;
        var minx = 1e9, maxx = -1e9, miny = 1e9, maxy = -1e9;
        h.forEach(function (p) { minx = Math.min(minx, p[0]); maxx = Math.max(maxx, p[0]); miny = Math.min(miny, p[1]); maxy = Math.max(maxy, p[1]); });
        var step = 6;
        c.beginPath(); for (var x = minx - (maxy - miny); x < maxx; x += step) { c.moveTo(x, maxy); c.lineTo(x + (maxy - miny), miny); } c.stroke();
        c.restore();
      }
      c.strokeStyle = '#000'; c.lineWidth = 1; c.stroke();
    });
    // 테두리와 기록 번호(캔버스 글자: 찾기에 안 걸린다)
    c.strokeStyle = '#000'; c.lineWidth = 2; c.strokeRect(1, 1, PW - 2, PH - 2);
    c.fillStyle = '#fff'; c.fillRect(PW - 74, PH - 20, 70, 16);
    H.text(c, '#451 기록', PW - 8, PH - 19, { color: '#000', align: 'right' });
  }
  function drawGuest(c, F, T) {
    var hgt = F[1] - T[1]; if (hgt < 4) return;
    var u = hgt / 19, x0 = F[0] - 5 * u, y0 = T[1];
    c.beginPath();
    ARROW.forEach(function (p, i) { var x = x0 + p[0] * u, y = y0 + p[1] * u; if (i) c.lineTo(x, y); else c.moveTo(x, y); });
    // 흰 선 그림 사이에서 바로 보이게 손님만 까맣게 칠한다(평가 2회차: 인쇄 사진 속 손님이 작고 안 보임)
    c.closePath(); c.fillStyle = '#000'; c.fill();
    c.strokeStyle = '#000'; c.lineWidth = Math.max(1, Math.round(u * 0.6)); c.stroke();
    // 눈 두 개(흰 눈)
    c.fillStyle = '#fff';
    var ew = Math.max(1, Math.round(u)), eh = Math.max(2, Math.round(u * 1.6));
    c.fillRect(Math.round(x0 + 2.0 * u), Math.round(y0 + 8 * u), ew, eh); c.fillRect(Math.round(x0 + 4.6 * u), Math.round(y0 + 8 * u), ew, eh);
    // 움직임 선(찍히는 순간 움찔)
    c.lineWidth = 1;
    for (var i = 0; i < 3; i++) { c.beginPath(); c.moveTo(x0 - (2 + i * 1.5) * u, y0 + (4 + i * 4) * u); c.lineTo(x0 - (0.6 + i * 1.5) * u, y0 + (4 + i * 4) * u); c.stroke(); }
  }
  function refreshPhoto() {
    if (camK > 0) return;
    var st = ctxRef && ctxRef.state;
    var guestIn = st && !st.caught && !H.progress.isSolved(H.hotel.state(), '451');
    drawPhoto(guestIn ? st.spot : null);
    photoDirty = false;
  }

  // ---------- 짓기 ----------
  function shake(node, amt) {
    if (!node) return;
    return H.wobble(node, 'rot', 2, 0.4, function (r) { return Math.sin(r * Math.PI * 5) * (1 - r) * (amt || 0.05); });
  }
  function dustPuff(pos) {
    for (var i = 0; i < 7; i++) (function (i) {
      var d = H.box(0.03, 0.03, 0.03, { pos: pos.slice(), albedo: 0.85, emissive: 0.3, outline: false, castShadow: false });
      d.data.noPhoto = true; H.scene.add(d);
      var a = i / 7 * H.TAU, vx = Math.cos(a) * 0.3, vz = Math.sin(a) * 0.2;
      H.anim(0.8, function (k) { d.pos = [pos[0] + vx * k, pos[1] + 0.4 * Math.sin(k * Math.PI) + 0.2 * k, pos[2] + vz * k]; d.scl = [1 - k, 1 - k, 1 - k]; }, { ease: 'out', group: 'room' }).then(function () { d.remove(); });
    })(i);
  }
  // 안 보이는 손님이 숨은 자리를 떠나는 모습: 바닥에 발자국 세 개만 찍히고 사라진다.
  // 사용자 결정(2026-12-16): 떠나는 것만 보인다. 발자국이 새 자리까지 이어지면 따라가 잡을 수 있어서(사용자 제보),
  // 방향은 새 자리와 상관없이 숨은 물건 앞(방 가운데 쪽)으로 나온다. 어디로 갔는지는 다시 찍어야 안다.
  // 발자국은 사진에 찍히지 않고(noPhoto) 몇 초 뒤 사라진다
  var OUT_TO = [0, 0.9], LEAVE_STEPS = 3, LEAVE_GAP = 0.22;
  function leaveTrail(from, delay) {
    var A = SPOT[from], g = gen; if (!A) return;
    var a = [A.pos[0], A.pos[2] + 0.15];
    var len = Math.hypot(OUT_TO[0] - a[0], OUT_TO[1] - a[1]) || 1;
    var dir = [(OUT_TO[0] - a[0]) / len, (OUT_TO[1] - a[1]) / len], side = [-dir[1], dir[0]], ang = Math.atan2(dir[0], dir[1]);
    a = [a[0] + dir[0] * 0.25, a[1] + dir[1] * 0.25];     // 물건 바로 앞에서 시작(물건에 가리지 않게)
    var step = 0.2;
    for (var i = 0; i < LEAVE_STEPS; i++) (function (i) {
      var sd = (i % 2 ? 1 : -1) * 0.05;
      var p = [a[0] + dir[0] * LEAVE_GAP * i + side[0] * sd, 0.004, a[1] + dir[1] * LEAVE_GAP * i + side[1] * sd];
      H.after((delay || 0) + i * step, function () {
        if (g !== gen || !R.room) return;
        // 바깥 검토(2026-12-16): 실제 크기에서 안 보였다 → 크게, 밝은 속 + 검은 테(밝은 바닥·어두운 구석 어디서나 보이게)
        var fp = H.plane(0.12, 0.18, { up: true, pos: p, rot: [0, ang, 0], albedo: 1, unlit: true, castShadow: false });
        fp.mat.map = footTex(); fp.data.noPhoto = true; H.scene.add(fp);
        // 걸음마다 바닥에서 먼지가 뭉게, 방 안쪽(책상·서랍장 뒤)이면 책상 위 높이에서도(가려지지 않게)
        if (i % 2 === 0) { kick([p[0], 0.1, p[2]]); if (p[2] < -0.6) kick([p[0], 0.95, p[2]]); }
        if (i % 2 === 0) H.sfx('step', { pan: H.clamp(p[0] / 2.2, -1, 1), v: 0.25 });
        H.anim(3.2, function (kk) { var f = kk < 0.75 ? 1 : 1 - (kk - 0.75) / 0.25; fp.scl = [f, 1, f]; }, { ease: 'linear', group: 'room' }).then(function () { fp.remove(); });
      });
    })(i);
  }
  // 지나가며 이는 먼지 구름: 둥근 덩어리 셋이 부풀며 위로 퍼졌다 사그라든다(밝은 속 + 검은 테). 사진에는 안 찍힌다
  function kick(pos) {
    for (var i = 0; i < 3; i++) (function (i) {
      var d = H.sphere(0.08, 12, 8, { pos: pos.slice(), albedo: 1, unlit: true, castShadow: false });
      d.data.noPhoto = true; d.scl = [0.2, 0.2, 0.2]; H.scene.add(d);
      var a = i / 3 * H.TAU + 0.5, vx = Math.cos(a) * 0.14, vz = Math.sin(a) * 0.08, big = 0.8 + i * 0.2;
      H.anim(0.9, function (k) {
        var f = big * (k < 0.3 ? 0.3 + 0.7 * k / 0.3 : 1 - (k - 0.3) / 0.7 * 0.95);
        d.pos = [pos[0] + vx * Math.sqrt(k), pos[1] + 0.22 * k, pos[2] + vz * Math.sqrt(k)]; d.scl = [f, f * 0.85, f];
      }, { ease: 'linear', delay: i * 0.05, group: 'room' }).then(function () { d.remove(); });
    })(i);
  }
  // 발자국 무늬(타원, 투명 바탕)
  var footT = null;
  function footTex() {
    if (!footT) footT = H.tex(H.canvas(8, 12, function (c) { c.fillStyle = '#fff'; for (var y = 0; y < 12; y++) for (var x = 0; x < 8; x++) { var u = (x + 0.5 - 4) / 4, v = (y + 0.5 - 6) / 6; if (u * u + v * v <= 1) c.fillRect(x, y, 1, 1); } }));
    return footT;
  }
  // 물건 밑·뒤의 빈 곳도 누를 수 있게: 보이지 않는(텍스처가 모두 투명한) 판
  var clearTex = null;
  function hitPlane(name, w, h, pos, rot) {
    if (!clearTex) clearTex = H.tex(H.canvas(2, 2, function () {}));
    var n = H.plane(w, h, { name: name, pos: pos, rot: rot, outline: false, castShadow: false, twoSided: true, map: clearTex });
    n.data.noPhoto = true; return n;
  }
  function spotClick(place) {
    return function (hit) { if (zoomed) { zoomDoc(false); return; } guess(photoPlace(hit) || place); };
  }
  // 사진 속 손님 윤곽의 화면 상자. 사진은 이 카메라 그대로 그리므로(drawPhoto) 화면에서도 같은 자리다
  function guestBox(spot) {
    var sp = SPOT[spot]; if (!sp) return null;
    H.scene.root.updateWorld(null);
    var F = H.camera.toScreen(sp.pos), T = H.camera.toScreen([sp.pos[0], sp.pos[1] + sp.scale, sp.pos[2]]);
    if (!F || !T || F.y - T.y < 4) return null;
    var u = (F.y - T.y) / 19;
    return { x: F.x - 5 * u, y: T.y, w: 11.5 * u, h: 18.5 * u, m: u * 1.5 };
  }
  // 사진을 찍은 뒤에는 사진 속 손님 자리를 누르면 그 자리를 누른 것으로 친다.
  // 숨은 물건 뒤로 삐져나온 윤곽은 화면에서 벽·커튼·프린터 위에 겹치므로(2026-12-16 평가: 화분 뒤 손님을 프린터 위에서 눌러도 무반응), 물건만 보지 않는다
  function photoPlace(hit) {
    var st = ctxRef && ctxRef.state;
    if (!st || !st.photo || st.caught || camK > 0 || (hit && hit.keyboard)) return null;
    var b = guestBox(st.photo); if (!b) return null;
    var x = H.input.x, y = H.input.y;
    return x >= b.x - b.m && x <= b.x + b.w + b.m && y >= b.y - b.m && y <= b.y + b.h + b.m ? st.photo : null;
  }
  // 사진 속 손님 자리면 잡기, 아니면 원래 하던 일
  function orGuest(fn) { return function (hit) { var pp = zoomed ? null : photoPlace(hit); if (pp) guess(pp); else fn(hit); }; }
  // 서류 들여다보기(가까이 가면 진짜 글자를 고를 수 있다)
  var CAM_FAR = { pos: [0, 1.55, 2.5], target: [0, 1.0, -1.0] }, CAM_NEAR = { pos: [0.02, 1.24, 0.12], target: [0.02, 0.92, -0.66] };
  var zoomed = false, camK = 0;
  function zoomDoc(on) {
    if (zoomed === on) return;
    zoomed = on; H.sfx(on ? 'paper' : 'step');
    if (paper) paper.classList.toggle('near', on);
    var from = camK, to = on ? 1 : 0;
    H.anim(0.5, function (k) { camK = from + (to - from) * k; setCam(); }, { ease: 'inOut', group: 'room' });
    if (!on) { try { var sel = window.getSelection(); if (sel) sel.removeAllRanges(); } catch (e) {} }
  }
  function setCam() {
    var a = CAM_FAR, b = CAM_NEAR, k = camK;
    H.camera.set({ pos: [H.lerp(a.pos[0], b.pos[0], k), H.lerp(a.pos[1], b.pos[1], k), H.lerp(a.pos[2], b.pos[2], k)],
      target: [H.lerp(a.target[0], b.target[0], k), H.lerp(a.target[1], b.target[1], k), H.lerp(a.target[2], b.target[2], k)], fov: 54, parallax: 0.06 * (1 - k) + 0.01 });
  }

  function build(ctx) {
    gen++; ctxRef = ctx; R = {};
    var S = H.scene;
    S.ambient = [0.5, 0.5, 0.5]; S.fog = 0.03; S.look = { exposure: 1.25, gamma: 1, ao: 0.65, darkEdge: 0.35, bg: 0 };
    S.lamp = { on: true, intensity: 0.85, range: 3.2, color: [1, 1, 1], accent: 0.08, offset: 0.5, follow: 9 };
    S.shadow = { pos: [0.4, 2.8, 1.2], target: [0, 0.4, -1.4], fov: 100, range: 8, intensity: 0.9, color: [1, 1, 0.97], accent: 0.02 };
    var X0 = -2.4, X1 = 2.4, Y1 = 2.8, ZB = -2.1, ZF = 2.6;
    R.box = [X0, X1, Y1, ZB, ZF];
    var room = R.room = H.group({ name: 'archive' });
    S.add(room);
    function shell(n) { n.data.noPhoto = true; S.add(n); return n; }
    shell(H.plane(X1 - X0, ZF - ZB, { up: true, name: 'floor', pos: [0, 0, (ZB + ZF) / 2], albedo: 0.55, repeat: [6, 6], map: H.pattern(16, 16, function (c) { c.fillStyle = '#ccc'; c.fillRect(0, 0, 16, 16); c.fillStyle = '#999'; c.fillRect(0, 0, 16, 1); c.fillRect(0, 0, 1, 16); }) }));
    shell(H.plane(X1 - X0, ZF - ZB, { name: 'ceiling', pos: [0, Y1, (ZB + ZF) / 2], rot: [Math.PI / 2, 0, 0], albedo: 0.5 }));
    var wallMap = H.pattern(32, 32, function (c) { c.fillStyle = '#ddd'; c.fillRect(0, 0, 32, 32); c.fillStyle = '#bbb'; c.fillRect(0, 0, 32, 1); c.fillRect(0, 16, 32, 1); c.fillRect(0, 0, 1, 16); c.fillRect(16, 16, 1, 16); });
    shell(H.plane(X1 - X0, Y1, { name: 'wallB', pos: [0, Y1 / 2, ZB], albedo: 0.75, repeat: [6, 3.5], map: wallMap }));
    shell(H.plane(ZF - ZB, Y1, { name: 'wallL', pos: [X0, Y1 / 2, (ZB + ZF) / 2], rot: [0, Math.PI / 2, 0], albedo: 0.7, repeat: [6, 3.5], map: wallMap }));
    shell(H.plane(ZF - ZB, Y1, { name: 'wallR', pos: [X1, Y1 / 2, (ZB + ZF) / 2], rot: [0, -Math.PI / 2, 0], albedo: 0.7, repeat: [6, 3.5], map: wallMap }));
    // 천장 등
    var pend = H.group({ pos: [0, Y1, 0.2] });
    pend.add(H.cyl(0.005, 0.005, 0.4, 5, { pos: [0, -0.2, 0], albedo: 0.3 }));
    pend.add(H.cyl(0.06, 0.2, 0.14, 14, { pos: [0, -0.46, 0], albedo: 0.85, emissive: 0.4, caps: false, twoSided: true }));
    room.add(pend);
    S.light({ pos: [0, 2.2, 0.2], intensity: 0.6, range: 5.5, accent: 0.03, color: [1, 1, 0.96] });

    // 커튼(창 앞, 바닥까지)
    var cur = H.group({ name: 'curtain', label: '커튼', onClick: spotClick('curtain') });
    var cmap = H.pattern(16, 16, function (c) { c.fillStyle = '#ddd'; c.fillRect(0, 0, 16, 16); c.fillStyle = '#999'; c.fillRect(0, 0, 2, 16); c.fillStyle = '#bbb'; c.fillRect(8, 0, 2, 16); });
    [-1.38, -0.66].forEach(function (x, i) { cur.add(H.box(0.72, 2.45, 0.06, { name: 'curtainP' + i, pos: [x, 1.27, ZB + 0.14], albedo: 0.62, uv: 'world', uvScale: 0.22, map: cmap })); });
    cur.add(H.cyl(0.015, 0.015, 1.7, 6, { pos: [-1.02, 2.52, ZB + 0.12], rot: [0, 0, Math.PI / 2], albedo: 0.3 }));
    room.add(cur); R.curtain = cur;
    // 서랍장(기록 캐비닛)과 그 위 상자
    var cab = H.group({ name: 'cabinet', label: '서랍장', pos: [1.22, 0, -1.78], onClick: spotClick('cabinetSide') });
    cab.add(H.box(0.72, 1.34, 0.56, { pos: [0, 0.67, 0], albedo: 0.5 }));
    for (var i = 0; i < 4; i++) {
      cab.add(H.box(0.64, 0.28, 0.02, { pos: [0, 0.2 + i * 0.32, 0.285], albedo: 0.62 }));
      cab.add(H.box(0.16, 0.03, 0.03, { pos: [0, 0.27 + i * 0.32, 0.3], albedo: 0.2 }));
      cab.add(H.box(0.1, 0.05, 0.01, { pos: [0, 0.2 + i * 0.32, 0.3], albedo: 0.95 }));
    }
    cab.add(hitPlane('cabinetHit', 0.8, 1.4, [0.8, 0.7, 0.05], [0, 0, 0]));
    room.add(cab); R.cabinet = cab;
    var boxes = H.group({ name: 'boxes', label: '상자', pos: [1.22, 1.34, -1.8], onClick: spotClick('cabinetTop') });
    boxes.add(H.box(0.3, 0.24, 0.36, { pos: [-0.17, 0.12, 0], rot: [0, 0.1, 0], albedo: 0.7 }));
    boxes.add(H.box(0.26, 0.2, 0.32, { pos: [0.2, 0.1, 0.02], rot: [0, -0.15, 0], albedo: 0.66 }));
    boxes.add(H.box(0.24, 0.16, 0.3, { pos: [-0.12, 0.32, 0.0], rot: [0, 0.3, 0], albedo: 0.75 }));
    room.add(boxes); R.boxes = boxes;
    // 큰 화분
    var plant = H.group({ name: 'plant', label: '화분', pos: [-1.95, 0, -1.35], onClick: spotClick('plant') });
    plant.add(H.lathe([[0, 0], [0.2, 0], [0.26, 0.42], [0.29, 0.46], [0, 0.46]], 14, { albedo: 0.45 }));
    var pr = H.rng(12);
    for (i = 0; i < 12; i++) {
      var a = i / 12 * H.TAU, tilt = 0.25 + pr() * 0.55, len = 0.7 + pr() * 0.7;
      plant.add(H.extrude([[0, 0], [0.09, len * 0.45], [0, len], [-0.09, len * 0.45]], 0.012, { pos: [Math.cos(a) * 0.06, 0.44, Math.sin(a) * 0.06], rot: [tilt * Math.sin(a), -a, tilt * Math.cos(a) * 0.4], albedo: 0.55 }));
    }
    plant.add(hitPlane('plantHit', 0.8, 1.4, [0, 0.9, -0.05], [0, 0, 0]));
    room.add(plant); R.plant = plant;
    // 책상과 서류
    var desk = H.group({ name: 'desk', label: '책상', pos: [0.12, 0, -0.75], onClick: spotClick('underDesk') });
    desk.add(H.box(1.5, 0.06, 0.75, { pos: [0, 0.75, 0], albedo: 0.55, map: H.door.woodTexture() }));
    [[-0.7, -0.33], [0.7, -0.33], [-0.7, 0.33], [0.7, 0.33]].forEach(function (p) { desk.add(H.box(0.06, 0.72, 0.06, { pos: [p[0], 0.36, p[1]], albedo: 0.35 })); });
    desk.add(H.box(1.42, 0.14, 0.02, { pos: [0, 0.65, -0.34], albedo: 0.4 }));
    desk.add(hitPlane('deskHit', 1.36, 0.68, [0, 0.36, 0.3], [0, 0, 0]));
    room.add(desk); R.desk = desk;
    // 서류(받침대에 세운 종이: 위에 진짜 글자를 올린다)
    R.docStand = H.group({ name: 'docs', label: '서류', pos: [0.02, 0.78, -0.62], rot: [-0.32, 0, 0], onClick: orGuest(function () { zoomDoc(!zoomed); }) });
    R.docStand.add(H.box(0.5, 0.36, 0.02, { pos: [0, 0.18, -0.012], albedo: 0.3 }));
    R.docPlane = H.plane(0.46, 0.33, { name: 'docPaper', pos: [0, 0.18, 0.001], albedo: 0.98, emissive: 0.2 });
    R.docStand.add(R.docPlane);
    room.add(R.docStand);
    // 탁상 등(장난: 켜고 끄기)
    R.deskLamp = H.group({ name: 'deskLamp', label: '탁상 등', pos: [0.62, 0.78, -0.88], onClick: orGuest(function () {
      R.lampOn = !R.lampOn; H.sfx('click');
      R.lampShade.mat.glow = R.lampOn ? 0.5 : 0; R.lampShade.mat.emissive = R.lampOn ? 0.5 : 0.02; R.lampLight.intensity = R.lampOn ? 0.5 : 0;
    }) });
    R.deskLamp.add(H.cyl(0.07, 0.08, 0.02, 12, { albedo: 0.3 }));
    R.deskLamp.add(H.cyl(0.01, 0.01, 0.32, 6, { pos: [0, 0.16, 0], rot: [0, 0, 0.2], albedo: 0.35 }));
    R.lampShade = H.cyl(0.04, 0.1, 0.1, 12, { pos: [-0.05, 0.34, 0], albedo: 0.9, emissive: 0.5, glow: 0.5, caps: false, twoSided: true }); R.deskLamp.add(R.lampShade);
    room.add(R.deskLamp); R.lampOn = true;
    R.lampLight = S.light({ pos: [0.55, 1.05, -0.85], intensity: 0.5, range: 1.8, accent: 0.1, color: [1, 1, 0.95] });
    // 옷걸이와 코트
    var coat = H.group({ name: 'coat', label: '옷걸이', pos: [1.9, 0, -0.42], onClick: spotClick('coat') });
    coat.add(H.cyl(0.18, 0.2, 0.04, 12, { albedo: 0.3 }));
    coat.add(H.cyl(0.02, 0.02, 1.85, 6, { pos: [0, 0.93, 0], albedo: 0.35 }));
    [0, 1.6, 3.2].forEach(function (a) { coat.add(H.cyl(0.012, 0.008, 0.2, 5, { pos: [Math.cos(a) * 0.07, 1.78, Math.sin(a) * 0.07], rot: [Math.sin(a) * 0.9, 0, -Math.cos(a) * 0.9], albedo: 0.3 })); });
    R.coatBody = H.group({ name: 'coatBody', pos: [-0.02, 0, 0.1] });
    R.coatBody.add(H.lathe([[0.0, 0.75], [0.28, 0.75], [0.25, 1.2], [0.2, 1.6], [0.08, 1.74], [0, 1.76]], 12, { albedo: 0.4, scl: [1, 1, 0.55] }));
    R.coatBody.add(H.sphere(0.13, 10, 6, { pos: [0, 1.88, 0.02], scl: [1, 0.45, 1], albedo: 0.35 }));
    coat.add(R.coatBody);
    room.add(coat); R.coat = coat;
    // 프린터와 받침대
    var stand = H.group({ name: 'stand', label: '받침대', pos: [-1.3, 0, -0.25], onClick: spotClick('underPrinter') });
    stand.add(H.box(0.66, 0.05, 0.48, { pos: [0, 0.62, 0], albedo: 0.5 }));
    [[-0.3, -0.2], [0.3, -0.2], [-0.3, 0.2], [0.3, 0.2]].forEach(function (p) { stand.add(H.box(0.04, 0.6, 0.04, { pos: [p[0], 0.3, p[1]], albedo: 0.35 })); });
    stand.add(H.box(0.6, 0.03, 0.42, { pos: [0, 0.12, 0], albedo: 0.45 }));
    stand.add(hitPlane('standHit', 0.58, 0.46, [0, 0.37, 0.22], [0, 0, 0]));
    room.add(stand); R.stand = stand;
    R.printer = H.group({ name: 'printer', label: '프린터', pos: [-1.3, 0.645, -0.27], onClick: orGuest(function () { doPrint(); }) });
    R.printer.add(H.box(0.5, 0.2, 0.36, { pos: [0, 0.1, 0], albedo: 0.8 }));
    R.printer.add(H.box(0.42, 0.08, 0.04, { pos: [0, 0.24, -0.15], rot: [-0.5, 0, 0], albedo: 0.9 }));   // 뒤 종이 칸
    R.printer.add(H.box(0.36, 0.015, 0.14, { pos: [0, 0.06, 0.23], albedo: 0.6 }));                    // 앞 받침
    R.printer.add(H.box(0.06, 0.02, 0.02, { pos: [0.17, 0.205, 0.12], albedo: 0.2 }));
    R.printLed = H.box(0.025, 0.015, 0.02, { pos: [0.08, 0.205, 0.12], albedo: 1, glow: 0.8, emissive: 0.8 }); R.printer.add(R.printLed);
    R.printOut = H.group({ name: 'printOut', visible: false });
    R.printOut.add(H.box(0.3, 0.006, 0.36, { albedo: 1, emissive: 0.2 }));
    R.printOut.add(H.box(0.2, 0.008, 0.14, { pos: [0, 0.002, -0.04], albedo: 0.35 }));
    R.printer.add(R.printOut);
    room.add(R.printer);
    // 즉석 사진기(대체 도구, 처음엔 없음)
    R.cam = H.group({ name: 'instantCam', label: '사진기', pos: [-0.38, 0.78, -0.55], rot: [0, 0.4, 0], visible: false, pickable: false, onClick: function () { instantPhoto(); } });
    R.cam.add(H.box(0.2, 0.14, 0.12, { pos: [0, 0.07, 0], albedo: 0.85 }));
    R.cam.add(H.cyl(0.045, 0.045, 0.04, 14, { pos: [0, 0.07, 0.07], rot: [Math.PI / 2, 0, 0], albedo: 0.15 }));
    R.cam.add(H.box(0.04, 0.03, 0.02, { pos: [0.06, 0.12, 0.065], albedo: 1, emissive: 0.6, glow: 0.4 }));
    room.add(R.cam);

    // 손님(눈에 안 보인다). 잡히면 천이 덮인다
    R.guest = H.folk.make('none', { scale: 1.1, prop: false, name: 'guest' });
    R.guest.visible = false;
    R.sheet = H.group({ name: 'sheet' });
    R.sheet.add(H.lathe([[0, 0], [0.34, 0], [0.33, 0.1], [0.28, 0.45], [0.24, 0.72], [0.17, 0.9], [0.08, 0.98], [0, 1.0]], 16, { albedo: 0.95, emissive: 0.2 }));
    R.sheet.add(H.box(0.05, 0.08, 0.02, { name: 'eyeL', pos: [-0.07, 0.72, 0.25], albedo: 0.03, unlit: true }));
    R.sheet.add(H.box(0.05, 0.08, 0.02, { name: 'eyeR', pos: [0.07, 0.72, 0.25], albedo: 0.03, unlit: true }));
    R.guest.data.body.add(R.sheet); R.guest.data.body.visible = true;
    H.folk.idle(R.guest, { bob: 0.02, speed: 1.4 });
    R.guest.data.noPhoto = true;
    S.add(R.guest);

    // 인쇄 준비: 스타일과 인쇄 상자
    styleEl = H.el('style', null, document.head); styleEl.id = 'r451-style'; styleEl.textContent = CSS;
    printBox = H.el('div', null, document.body); printBox.id = 'r451-print'; printBox.setAttribute('aria-hidden', 'true');
    photo = document.createElement('canvas'); photo.width = PW; photo.height = PH; printBox.appendChild(photo);
    buildDoc();
    // 커서가 보이지 않는 방: 누를 물건 위에서도 커서를 숨긴다
    S.root.walk(function (n) { if (n.onClick || n.drag) n.cursor = 'none'; });
    zoomed = false; camK = 0; setCam();
    photoDirty = true; catching = false; giggleT = 6 + rnd() * 6; fbOn = false;
  }

  function buildDoc() {
    var ov = document.getElementById('overlay');
    paper = H.el('div', 'doc451', ov);
    paper.setAttribute('role', 'document');
    DOC.forEach(function (line) {
      var ln = H.el('div', 'ln', paper);
      line.forEach(function (seg) {
        if (seg[1]) { var sp = H.el('span', 'r', ln); sp.textContent = seg[0]; }
        else ln.appendChild(document.createTextNode(seg[0]));
      });
      if (!line[0][0]) ln.appendChild(document.createElement('br'));
    });
  }
  function placeDoc() {
    if (!paper || !R.docPlane) return;
    var r = H.screenRect(R.docPlane);
    if (!r) { paper.style.visibility = 'hidden'; return; }
    paper.style.visibility = '';
    var padX = r.w * 0.07, padY = r.h * 0.08;
    paper.style.transform = 'translate(' + r.x.toFixed(1) + 'px,' + r.y.toFixed(1) + 'px)';
    paper.style.width = r.w.toFixed(1) + 'px'; paper.style.height = r.h.toFixed(1) + 'px';
    paper.style.padding = padY.toFixed(1) + 'px 0';
    for (var i = 0; i < paper.children.length; i++) paper.children[i].style.paddingLeft = padX.toFixed(1) + 'px';
    var lh = (r.h - padY * 2) / DOC.length, fs = Math.min(lh * 0.82, (r.w - padX * 2) / 11.5);
    paper.style.fontSize = fs.toFixed(1) + 'px'; paper.style.lineHeight = lh.toFixed(2) + 'px';
  }

  // ---------- 규칙 연결 ----------
  function solvedAlready() { return H.progress.isSolved(H.hotel.state(), '451'); }
  function guestPan() { var s = SPOT[ctxRef.state.spot]; return s ? H.clamp(s.pos[0] / 2.2, -1, 1) : 0; }
  function onBeforePrint() {
    if (!ctxRef || H.nav.id !== '451') return;
    if (photoDirty) refreshPhoto();
    if (!ctxRef.state.caught && !solvedAlready()) {
      ctxRef.state = L.print(ctxRef.state); ctxRef.save(); H.progressed();
    }
    printedOnce = true;
  }
  function onAfterPrint() {
    if (!ctxRef || H.nav.id !== '451') return;
    // 프린터에서 종이가 나온다(화면 속 종이엔 아무것도 안 보인다)
    printOutAnim();
    if (!solvedAlready() && !ctxRef.state.caught) H.after(0.9, function () { if (H.nav.id === '451') H.sfx('r451giggle', { pan: guestPan() }); });
  }
  function printOutAnim() {
    if (!R.printOut) return;
    H.sfx('r451print', { pan: -0.5 });
    R.printOut.visible = true;
    H.anim(1.0, function (k) { R.printOut.pos = [0, 0.08, 0.05 + k * 0.2]; }, { ease: 'out', group: 'room' });
  }
  function doPrint() {
    if (zoomed) { zoomDoc(false); return; }
    H.sfx('click', { pan: -0.5 });
    R.printLed.mat.glow = 0.2;
    H.after(0.2, function () { if (R.printLed) R.printLed.mat.glow = 0.8; });
    if (typeof window.print !== 'function') { H.hint.unsupported('print'); return; }
    if (photoDirty) refreshPhoto();
    try { window.print(); } catch (e) { H.hint.unsupported('print'); }
  }
  function instantPhoto() {
    // 대체 도구: 화면 안에서 사진이 나온다(인쇄와 같은 판정). 화면에 바로 보이므로 늘 지금 모습으로 새로 그린다
    refreshPhoto();
    H.sfx('r451shutter'); H.flash = 0.6;
    H.anim(0.4, function (k) { H.flash = 0.6 * (1 - k); }, { ease: 'out', group: 'room' });
    onBeforePrint();
    var cv = document.createElement('canvas'); cv.width = PW; cv.height = PH;
    cv.getContext('2d').drawImage(photo, 0, 0);
    H.after(0.45, function () { if (H.nav.id === '451') H.ui.sheet(cv, { width: 70, label: '사진' }); });
  }
  function guess(place) {
    if (catching) return;
    var node = R[SPOT[place].node];
    if (solvedAlready() || ctxRef.state.caught) { shake(node); H.sfx('tick'); return; }
    var before = ctxRef.state;
    var r = L.guess(before, place, rnd);
    ctxRef.state = r.state; ctxRef.save();
    if (r.result === 'caught') { catchGuest(place); return; }
    if (r.result === 'flee') {
      // 맞혔지만 사진이 없다: 부스럭 + 먼지, 발자국 몇 개만 남기고 달아난다(어디로 갔는지는 다시 찍어야 안다)
      H.sfx('r451rustle', { pan: H.clamp(SPOT[place].pos[0] / 2.2, -1, 1) }); shake(node, 0.08);
      dustPuff([SPOT[place].pos[0], SPOT[place].pos[1] + 0.5, SPOT[place].pos[2] + 0.2]);
      leaveTrail(place, 0.35);
      photoDirty = true; H.progressed();
      return;
    }
    if (r.result === 'moved') {
      // 사진을 보고도 틀렸다: 숨어 있던 자리가 들썩이고 발자국 몇 개가 그 자리를 떠난다(사진은 이제 옛날 것).
      // 2026-12-16 평가 2회차: 힌트의 '틀리면 자리를 옮긴다'가 화면에 안 보였다(틀린 물건만 잠깐 흔들림).
      // 새 자리까지 이어지던 발자국은 사용자 결정(2026-12-16)으로 뺐다: 떠나는 것만 보인다
      shake(node, 0.04); H.sfx('blocked');
      var from = before.spot;
      H.after(0.35, function () {
        if (H.nav.id !== '451' || !R.room) return;
        H.sfx('r451rustle', { pan: H.clamp(SPOT[from].pos[0] / 2.2, -1, 1) }); shake(R[SPOT[from].node], 0.08);
        dustPuff([SPOT[from].pos[0], SPOT[from].pos[1] + 0.5, SPOT[from].pos[2] + 0.2]);
        leaveTrail(from, 0.25);
      });
      photoDirty = true;
      return;
    }
    shake(node, 0.04); H.sfx('tick');
  }
  function catchGuest(place) {
    catching = true; H.progressed();
    var unlock = H.input.lock(), g = gen, sp = SPOT[place];
    H.sfx('r451rustle', { pan: H.clamp(sp.pos[0] / 2.2, -1, 1) });
    shake(R[sp.node], 0.1);
    // 천이 덮여 모양이 드러난다
    var out = [H.clamp(sp.pos[0] * 0.75, -1.4, 1.4), 0, Math.max(sp.pos[2] + 0.55, -0.2)];
    R.guest.pos = [sp.pos[0], sp.pos[1], sp.pos[2]];
    H.flash = 0.4;
    H.anim(0.35, function (k) { H.flash = 0.4 * (1 - k); }, { ease: 'out', group: 'room' });
    H.folk.appear(R.guest, 0.45).then(function () {
      if (g !== gen) return;
      return H.folk.walkTo(R.guest, out, 0.9);
    }).then(function () {
      if (g !== gen) return;
      return H.folk.hop(R.guest, 0.1).then(function () { return H.say([{ who: '■■■', text: '앗. 인쇄는 반칙이죠.' }, { who: '■■■', text: '이것도 가려 뒀었는데.' }]); });
    }).then(function () {
      if (g !== gen) return;
      unlock();
      return H.folk.walkOut(R.guest, [1, 0.5], 2.2, 1.6).then(function () { if (g === gen) return H.solve('451'); });
    }).then(function () { unlock(); catching = false; }, function (e) { unlock(); catching = false; console.error(e); });
  }

  H.room({
    id: '451',
    palette: { ink: '#111111', paper: '#e9e9e4', accent: '#ffffff' },
    cursor: 'none',
    initialState: function () { return L.create(rnd); },
    ambient: H.audio.roomTone(240, 0.009),
    hints: [
      { draw: function (c, w, h, t, col) {    // 프린터
        c.fillStyle = col.ink; c.fillRect(14, 22, 48, 22); c.fillStyle = col.paper; c.fillRect(16, 24, 44, 18);
        c.fillStyle = col.ink; c.fillRect(22, 10, 32, 13); c.fillStyle = col.paper; c.fillRect(24, 12, 28, 11);
        var k = (t % 2) / 2; c.fillStyle = col.ink; c.fillRect(22, 40, 32, 4 + Math.round(k * 12)); c.fillStyle = col.paper; c.fillRect(24, 42, 28, 2 + Math.round(k * 12));
      } },
      { draw: function (c, w, h, t, col) {    // 인쇄된 사진 속 윤곽
        c.fillStyle = col.ink; c.fillRect(8, 6, 60, 50); c.fillStyle = col.paper; c.fillRect(10, 8, 56, 46);
        c.fillStyle = col.ink; c.fillRect(14, 12, 14, 30); c.fillRect(46, 20, 14, 22); c.fillRect(10, 42, 56, 1);
        var u = 1.3, x0 = 31, y0 = 18; c.beginPath();
        ARROW.forEach(function (p, i) { var x = x0 + p[0] * u, y = y0 + p[1] * u; if (i) c.lineTo(x, y); else c.moveTo(x, y); });
        c.closePath(); c.fillStyle = col.paper; c.fill(); c.strokeStyle = col.ink; c.lineWidth = 1; c.stroke();
        c.fillStyle = col.ink; c.fillRect(33, 28, 1, 2); c.fillRect(36, 28, 1, 2);
      } },
      { draw: function (c, w, h, t, col) {    // 즉석 사진기
        c.fillStyle = col.ink; c.fillRect(16, 14, 44, 30); c.fillStyle = col.paper; c.fillRect(18, 16, 40, 26);
        c.fillStyle = col.ink; for (var a = -7; a <= 7; a++) { var hw = Math.round(Math.sqrt(49 - a * a)); c.fillRect(38 - hw, 29 + a, hw * 2, 1); }
        c.fillStyle = col.paper; c.fillRect(36, 27, 3, 3);
        var k = (t % 2) / 2; c.fillStyle = col.ink; c.fillRect(22, 44, 32, Math.round(k * 14)); c.fillStyle = col.paper; c.fillRect(24, 44, 28, Math.max(0, Math.round(k * 14) - 2));
      } }
    ],
    fallback: function () {
      fbOn = true;
      if (R.cam) { R.cam.visible = true; R.cam.pickable = true; }
    },
    build: build,
    enter: function (ctx) {
      ctx.state = L.normalize(ctx.state, rnd); ctx.save();
      var done = solvedAlready() || ctx.state.caught;
      unEvents.push(function () { window.removeEventListener('beforeprint', onBeforePrint); window.removeEventListener('afterprint', onAfterPrint); });
      window.addEventListener('beforeprint', onBeforePrint);
      window.addEventListener('afterprint', onAfterPrint);
      if (typeof window.print !== 'function') H.hint.unsupported('print');
      unEvents.push(H.on('emptyClick', function (hit) { if (zoomed) { zoomDoc(false); return; } var pp = photoPlace(hit); if (pp) guess(pp); }));
      if (!done && ctx.first) H.after(1.5, function () { if (H.nav.id === '451') H.sfx('r451giggle', { pan: guestPan() }); });
    },
    update: function (dt, t) {
      if (!R.room) return;
      if (photoDirty) refreshPhoto();
      placeDoc();
      if (!catching && ctxRef && !ctxRef.state.caught && !solvedAlready()) {
        giggleT -= dt;
        if (giggleT <= 0) { giggleT = 14 + rnd() * 10; H.sfx('r451giggle', { pan: guestPan() }); }
      }
    },
    // 확인용: 그 자리에 손님이 찍힌 사진(data URL). 화면에는 쓰이지 않는다
    _photoOf: function (spot) { if (!photo) return null; drawPhoto(spot); var u = photo.toDataURL(); photoDirty = true; return u; },
    leave: function () {
      gen++;
      unEvents.forEach(function (f) { f(); }); unEvents = [];
      if (styleEl) { styleEl.remove(); styleEl = null; }
      if (printBox) { printBox.remove(); printBox = null; }
      if (paper) { paper.remove(); paper = null; }
      photo = null; H.flash = 0;
      try { var sel = window.getSelection(); if (sel) sel.removeAllRanges(); } catch (e) {}
    }
  });
})();
