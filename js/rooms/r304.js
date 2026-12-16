// 304호 고대로 — 뒤로 가기·앞으로 가기(시간 여행).
// 같은 방이 2006 → 2016 → 2026으로 낡아 간다. 달력을 뜯으면 앞으로(히스토리 한 칸), 과거로는 브라우저 뒤로 가기로만.
// 규칙(씨앗·커튼·톱·화분)은 js/logic/r304.js. 이 파일은 화면과 연출만.
(function () {
  'use strict';
  var L = H.logic.r304;
  var PAL = {
    '2006': { ink: '#1a120a', paper: '#f3d9a0', accent: '#ffcf5c' },
    '2016': { ink: '#14130f', paper: '#cfc7ad', accent: '#ffcf5c' },
    '2026': { ink: '#101214', paper: '#a9b2b5', accent: '#ffcf5c' }
  };
  var YI = { '2006': 0, '2016': 1, '2026': 2 };
  var WIN = [-0.4, 1.58, -1.79];          // 창 가운데
  var POT = [-0.4, 0, -1.15];              // 화분
  var CAL = [0.68, 1.6, -1.77];           // 달력
  var CHAIR = [-1.38, 0, -0.25];

  var R = {};          // 이 방 물체들
  var year = '2006', ctxRef = null, gen = 0, trans = 0, fbOn = false, sleeping = true, solving = false, lampOn = true;
  var wallTex = {}, unWheel = null;

  // ---------- 소리(방 전용) ----------
  H.audio.define('r304rewind', function (t, o, k) {      // 테이프 되감기: 내려가는 사각파 + 바람
    k.tone('square', 1100, t, 0.02, 0.035, 0.9, { to: 180 });
    k.tone('square', 740, t + 0.05, 0.02, 0.025, 0.85, { to: 130 });
    k.noise(t, 0.05, 0.08, 0.9, { f: 1600, to: 300, q: 1.2 });
  });
  H.audio.define('r304ff', function (t, o, k) {          // 빨리 감기: 올라가는 소리
    k.tone('square', 180, t, 0.02, 0.03, 0.8, { to: 1100 });
    k.noise(t, 0.05, 0.07, 0.8, { f: 300, to: 1600, q: 1.2 });
  });
  H.audio.define('r304saw', function (t, o, k) {
    for (var i = 0; i < 6; i++) k.noise(t + i * 0.16, 0.01, 0.16, 0.12, { f: i % 2 ? 1500 : 1100, q: 2.5 }, { pan: o.pan });
  });
  H.audio.define('r304crumble', function (t, o, k) {
    for (var i = 0; i < 8; i++) k.noise(t + i * 0.035 + Math.random() * 0.02, 0.003, 0.08, 0.05, { f: 700 + Math.random() * 900, q: 1 }, { pan: o.pan });
  });
  H.audio.define('r304snore', function (t, o, k) {
    k.noise(t, 0.4, 0.05, 0.6, { type: 'lowpass', f: 420 }, { pan: o.pan });
    k.tone('sine', 190, t + 0.1, 0.3, 0.03, 0.5, { to: 160, pan: o.pan });
  });

  // ---------- 텍스처 ----------
  function rgb(v) { v = Math.round(H.clamp(v, 0, 1) * 255); return 'rgb(' + v + ',' + v + ',' + v + ')'; }
  function drawWall(c, w, h, y, seed) {
    var r = H.rng(seed), Y = YI[y];
    c.fillStyle = rgb([0.95, 0.8, 0.62][Y]); c.fillRect(0, 0, w, h);
    // 줄무늬 + 작은 꽃
    for (var x = 0; x < w; x += 16) {
      c.fillStyle = rgb([0.72, 0.64, 0.5][Y]); c.fillRect(x, 0, 2, h); c.fillRect(x + 5, 0, 1, h);
      for (var yy = (x / 16 % 2) * 8 + 4; yy < h; yy += 16) {
        c.fillStyle = rgb([0.5, 0.52, 0.45][Y]);
        c.fillRect(x + 10, yy, 1, 3); c.fillRect(x + 9, yy + 1, 3, 1);
      }
    }
    if (Y >= 1) {     // 빛바램·얼룩·물자국
      for (var i = 0; i < 7 * Y; i++) {
        var sx = r() * w, sy = r() * h, rr = 3 + r() * 7;
        c.fillStyle = 'rgba(0,0,0,' + (0.08 + 0.05 * Y) + ')';
        for (var a = -rr; a <= rr; a++) { var hw = Math.round(Math.sqrt(rr * rr - a * a) * (0.7 + r() * 0.4)); c.fillRect(sx - hw, sy + a, hw * 2, 1); }
      }
      for (i = 0; i < 3 * Y; i++) { var wx = r() * w; c.fillStyle = 'rgba(0,0,0,0.12)'; c.fillRect(wx, 0, 2, 10 + r() * h * 0.4); }
    }
    if (Y === 2) {    // 벗겨진 벽지 + 금
      for (i = 0; i < 12; i++) {
        var px = r() * (w - 30), py = r() * (h - 30), pw = 14 + r() * 26, ph = 12 + r() * 26;
        c.fillStyle = rgb(0.5); c.fillRect(px, py, pw, ph);
        c.fillStyle = rgb(0.95); c.fillRect(px + pw, py, 2, ph * 0.7); c.fillRect(px, py + ph, pw * 0.6, 2);   // 말려 올라간 끝
        c.fillStyle = rgb(0.15); c.fillRect(px + pw + 2, py + 1, 1, ph * 0.6);
      }
      c.fillStyle = rgb(0.1);
      for (i = 0; i < 4; i++) { var cx = r() * w, cy = r() * h * 0.5; for (var s = 0; s < 18; s++) { c.fillRect(cx, cy, 1, 1); cx += (r() - 0.5) * 3; cy += 1; } }
    }
  }
  function makeTex() {
    if (wallTex.floor) return;
    wallTex.floor = H.pattern(32, 32, function (c, w, h) {
      c.fillStyle = '#bbb'; c.fillRect(0, 0, w, h); c.fillStyle = '#888';
      for (var y = 0; y < h; y += 8) { c.fillRect(0, y, w, 1); c.fillRect((y * 5) % w, y, 1, 8); }
      c.fillStyle = '#aaa'; c.fillRect(6, 3, 5, 1); c.fillRect(20, 19, 6, 1);
    });
    wallTex.curtain = H.pattern(16, 16, function (c, w, h) {
      c.fillStyle = '#ddd'; c.fillRect(0, 0, w, h); c.fillStyle = '#999'; c.fillRect(0, 0, 2, h); c.fillRect(8, 0, 1, h);
      c.fillStyle = '#bbb'; c.fillRect(4, 0, 2, h); c.fillRect(12, 0, 2, h);
    });
    wallTex.web = H.tex(H.canvas(32, 32, function (c) {
      c.fillStyle = '#eee';
      for (var a = 0; a < 6; a++) { var ang = a / 6 * Math.PI / 2; for (var d = 0; d < 32; d++) c.fillRect(Math.round(Math.cos(ang) * d), Math.round(Math.sin(ang) * d), 1, 1); }
      for (var rr = 6; rr < 32; rr += 6) for (var q = 0; q < 40; q++) { var an = q / 40 * Math.PI / 2; c.fillRect(Math.round(Math.cos(an) * rr), Math.round(Math.sin(an) * rr), 1, 1); }
    }));
    // 톱날: 멀리서도 보이게 큰 이빨 8개. 이빨 사이는 투명이라 날 아래 선이 톱니 모양이 된다
    wallTex.teeth = H.tex(H.canvas(32, 10, function (c) {
      c.fillStyle = '#fff'; c.fillRect(0, 0, 32, 6); c.fillStyle = '#ccc'; c.fillRect(0, 1, 32, 1);
      c.fillStyle = '#fff'; for (var x = 0; x < 32; x += 4) for (var r = 0; r < 4; r++) c.fillRect(x, 6 + r, 4 - r, 1);
    }));
    wallTex.rust = H.tex(H.canvas(40, 8, function (c) {
      c.fillStyle = '#666'; c.fillRect(0, 0, 40, 8); var r = H.rng(7);
      for (var i = 0; i < 60; i++) { c.fillStyle = r() < 0.5 ? '#333' : '#999'; c.fillRect(r() * 40, r() * 8, 1 + r() * 3, 1 + r() * 2); }
      c.fillStyle = '#222'; for (var x = 0; x < 40; x += 4) c.fillRect(x, 7, 2, 1);
    }));
    wallTex.page = H.tex(H.canvas(20, 26, function (c) {
      c.fillStyle = '#fff'; c.fillRect(0, 0, 20, 26); c.fillStyle = '#444'; c.fillRect(0, 0, 20, 4);
      c.fillStyle = '#888'; c.fillRect(6, 9, 8, 8); c.fillStyle = '#bbb'; for (var y = 19; y < 25; y += 2) c.fillRect(3, y, 14, 1);
    }));
  }
  function drawView(c, w, h, y, bird) {
    var Y = YI[y];
    c.fillStyle = '#f4f4f4'; c.fillRect(0, 0, w, h);
    // 해 / 2026은 흐린 하늘 줄무늬
    if (Y === 0) { c.fillStyle = '#fff'; for (var a = -5; a <= 5; a++) { var hw = Math.round(Math.sqrt(25 - a * a)); c.fillRect(48 - hw, 12 + a, hw * 2, 1); } c.fillStyle = '#ccc'; c.fillRect(40, 12, 1, 1); }
    else { c.fillStyle = Y === 1 ? '#ddd' : '#c4c4c4'; for (var sy = 4; sy < 28; sy += 5) c.fillRect(0, sy, w, 1); }
    var r = H.rng(11);
    if (Y === 0) {   // 낮은 집들과 어린 나무
      for (var x = 0; x < w; x += 12) { var hh = 8 + Math.floor(r() * 6); c.fillStyle = '#777'; c.fillRect(x, h - hh, 11, hh); c.fillStyle = '#555'; for (var q = 0; q < 6; q++) c.fillRect(x + 5 - q, h - hh - 6 + q, 2 + q * 2, 1); c.fillStyle = '#eee'; c.fillRect(x + 4, h - hh + 3, 3, 3); }
      c.fillStyle = '#666'; c.fillRect(30, h - 22, 2, 10); c.fillStyle = '#999'; for (var t = 0; t < 5; t++) c.fillRect(26 + t, h - 26 + t, 10 - t * 2 + 6, 1);
    } else if (Y === 1) {   // 아파트와 크레인
      for (x = 0; x < w; x += 10) { hh = 18 + Math.floor(r() * 14); c.fillStyle = '#6a6a6a'; c.fillRect(x, h - hh, 9, hh); c.fillStyle = '#cfcfcf'; for (var wy = h - hh + 3; wy < h - 2; wy += 4) { c.fillRect(x + 2, wy, 2, 2); c.fillRect(x + 6, wy, 1, 2); } }
      c.fillStyle = '#333'; c.fillRect(8, 6, 1, h - 6); c.fillRect(2, 6, 30, 1); c.fillRect(28, 7, 1, 6);
    } else {    // 빽빽한 탑들
      for (x = -2; x < w; x += 7) { hh = 30 + Math.floor(r() * 26); c.fillStyle = r() < 0.5 ? '#4a4a4a' : '#5c5c5c'; c.fillRect(x, h - hh, 7, hh); c.fillStyle = '#8a8a8a'; for (wy = h - hh + 2; wy < h; wy += 3) c.fillRect(x + 2, wy, 3, 1); }
      c.fillStyle = '#222'; c.fillRect(20, 3, 1, 8);
    }
    if (bird != null) {   // 지나가는 새(2006·2016) / 드론(2026)
      var bx = Math.round(bird), by = 14;
      c.fillStyle = '#111';
      if (Y < 2) { c.fillRect(bx, by, 2, 1); c.fillRect(bx + 2, by + 1, 2, 1); c.fillRect(bx + 4, by, 2, 1); c.fillRect(bx - 1, by - 1, 1, 1); c.fillRect(bx + 6, by - 1, 1, 1); }
      else { c.fillRect(bx, by, 6, 2); c.fillRect(bx - 2, by - 1, 3, 1); c.fillRect(bx + 5, by - 1, 3, 1); c.fillRect(bx + 2, by + 2, 2, 2); }
    }
  }
  // 굵은 도트 숫자(3x5 칸을 PU배, door.js 문패 숫자와 같은 방식): 1텍셀 획이 줄여 그릴 때 빠져서 연도가 안 읽혔다(2026-12-16 평가)
  var DIG = { '0': ['111', '101', '101', '101', '111'], '1': ['010', '110', '010', '010', '111'], '2': ['111', '001', '111', '100', '111'],
    '6': ['111', '100', '111', '101', '111'] };
  function dotNum(c, str, x, y, pu) {
    for (var j = 0; j < str.length; j++) {
      var gl = DIG[str[j]]; if (!gl) continue;
      for (var r = 0; r < 5; r++) for (var q = 0; q < 3; q++) if (gl[r][q] === '1') c.fillRect(x + (j * 4 + q) * pu, y + r * pu, pu, pu);
    }
  }
  function drawPage(c, w, h, y) {
    c.fillStyle = '#fff'; c.fillRect(0, 0, w, h);
    // 윗띠는 얇게(4텍셀 ≈ 화면 2도트, 주변 선 굵기에 맞춤). 1텍셀 획이라 안 읽히던 달 숫자 '12'는 뺐다
    c.fillStyle = '#333'; c.fillRect(0, 0, w, 4);
    H.text(c, '15', w / 2, 7, { color: '#111', align: 'center', size: 24 });
    // 연도: 가장 중요한 글자라 굵은 도트로(4자리 × 2배 = 30x10 텍셀)
    c.fillStyle = '#111'; dotNum(c, String(y), Math.round((w - 30) / 2), 37, 2);
  }
  function drawFrame(c, w, h, glow) {
    c.fillStyle = glow ? '#fff' : '#e8e8e8'; c.fillRect(0, 0, w, h);
    c.strokeStyle = '#111'; c.fillStyle = '#111'; c.lineWidth = 2;
    [[11, -1], [29, 1]].forEach(function (p) {     // 둥근 화살표 두 개(← →)
      var cx = p[0], cy = 15, rr = 7, dir = p[1];
      c.beginPath();
      if (dir < 0) c.arc(cx, cy, rr, Math.PI * 1.85, Math.PI * 1.05, true); else c.arc(cx, cy, rr, Math.PI * 1.15, Math.PI * 0.95 + Math.PI * 1.0, false);
      c.stroke();
      var ax = dir < 0 ? cx - rr : cx + rr, ay = cy - 1;
      c.beginPath(); c.moveTo(ax - 3, ay - 2); c.lineTo(ax + 3, ay - 2); c.lineTo(ax, ay + 3); c.closePath(); c.fill();
    });
  }
  // 칸 그림(48x48). 바깥 검토(2026-12-16): 떡잎이 커서 '화분 싹'으로, 톱은 막대 + 네모라 슬라이더로 읽혔다
  // 씨앗: 줄무늬 씨앗 세 알이 먼저 보이고, 가운데 알에서만 작은 떡잎
  function blobFill(c, cx, cy, rx, ry, a, col) {   // 기울어진 타원을 도트로(번짐 없이)
    c.fillStyle = col; var ca = Math.cos(a), sa = Math.sin(a);
    for (var y = 0; y < 48; y++) for (var x = 0; x < 48; x++) {
      var dx = x + 0.5 - cx, dy = y + 0.5 - cy, u = dx * ca + dy * sa, v = -dx * sa + dy * ca;
      if (u * u / (rx * rx) + v * v / (ry * ry) <= 1) c.fillRect(x, y, 1, 1);
    }
  }
  function seedIcon(c, w, h) {
    var ink = '#111', pap = '#eee';
    [[11, 30, -0.55], [37, 30, 0.55], [24, 36, 0]].forEach(function (q) {
      blobFill(c, q[0], q[1], 6.2, 9, q[2], ink);          // 씨앗 테
      blobFill(c, q[0], q[1], 4.2, 7, q[2], pap);          // 씨앗 속
      blobFill(c, q[0], q[1], 1, 5.6, q[2], ink);          // 가운데 줄무늬(해바라기씨)
    });
    c.fillStyle = ink; c.fillRect(23, 15, 2, 13);           // 가운데 알에서 돋은 작은 싹
    blobFill(c, 19.5, 13.5, 4.6, 2.6, 0.5, ink); blobFill(c, 28.5, 12.5, 4.6, 2.6, -0.5, ink);
  }
  // 톱: 방 안의 톱처럼 끝으로 갈수록 좁아지는 날 + 아래 톱니 + 구멍 뚫린 D자 손잡이
  function sawIcon(c, w, h) {
    var ink = '#111', pap = '#eee', x, r;
    for (x = 2; x <= 32; x++) {
      var yt = 15 + Math.round((32 - x) * 7 / 30);                      // 윗변: 손잡이 쪽이 높고 끝으로 내려간다
      c.fillStyle = ink; c.fillRect(x, yt, 1, 28 - yt + 1);
      if (x > 2) { c.fillStyle = pap; c.fillRect(x, yt + 1, 1, 28 - yt - 1); }
    }
    c.fillStyle = ink;
    for (x = 2; x <= 29; x += 4) for (r = 0; r < 4; r++) c.fillRect(x + r, 29, 1, 4 - r);   // 톱니(아랫변 아래로 비스듬히)
    // 손잡이: 검은 D자, 손이 들어가는 구멍은 비움
    c.fillRect(31, 12, 12, 24); c.fillRect(43, 13, 2, 22); c.fillRect(45, 15, 1, 18);
    c.clearRect(31, 12, 1, 1); c.clearRect(31, 35, 1, 1);
    c.clearRect(35, 17, 6, 13); c.clearRect(41, 19, 1, 9);
    c.fillStyle = pap; c.fillRect(32, 19, 2, 2); c.fillRect(32, 25, 2, 2);   // 날을 잡은 못
  }

  // ---------- 짓기 ----------
  function wallPlane(name, w, pos, rot, seed) {
    var cv = H.canvas(Math.round(w * 40), 108, function () {});
    var t = H.tex(cv);
    var p = H.plane(w, 2.7, { name: name, pos: pos, rot: rot, albedo: 0.85, map: t });
    p.data.cv = cv; p.data.seed = seed;
    return p;
  }
  function chairParts() {
    var g = H.group({ name: 'chair', pos: CHAIR, rot: [0, 0.55, 0], label: '안락의자', onClick: function () { poke(R.chair, 0.03); H.sfx('thud'); if (sleeping && R.guest.visible) H.folk.hop(R.guest, 0.04); } });
    g.add(H.box(0.95, 0.2, 0.75, { name: 'seat', pos: [0, 0.36, 0.02], albedo: 0.6 }));
    g.add(H.box(0.95, 1.0, 0.2, { name: 'back', pos: [0, 0.82, -0.32], albedo: 0.55 }));
    [-0.5, 0.5].forEach(function (x) { g.add(H.box(0.16, 0.34, 0.8, { pos: [x, 0.58, 0], albedo: 0.5 })); g.add(H.box(0.07, 0.26, 0.07, { pos: [x * 0.85, 0.13, 0.3], albedo: 0.3 })); g.add(H.box(0.07, 0.26, 0.07, { pos: [x * 0.85, 0.13, -0.32], albedo: 0.3 })); });
    var patch = H.box(0.26, 0.22, 0.02, { name: 'patch', pos: [0.18, 0.95, -0.21], rot: [0, 0, 0.12], albedo: 0.85 }); g.add(patch);
    var torn = H.group({ name: 'torn' });
    torn.add(H.box(0.36, 0.05, 0.02, { pos: [-0.1, 0.36, 0.4], albedo: 0.05 }));
    torn.add(H.sphere(0.07, 8, 6, { pos: [-0.16, 0.42, 0.36], albedo: 0.95 }));
    torn.add(H.sphere(0.05, 8, 6, { pos: [-0.02, 0.44, 0.34], albedo: 0.95 }));
    var coil = H.group({ pos: [0.2, 0.46, 0.25] });
    for (var i = 0; i < 4; i++) coil.add(H.cyl(0.035, 0.035, 0.012, 10, { pos: [0, i * 0.035, 0], albedo: 0.3, caps: false, twoSided: true }));
    torn.add(coil);
    torn.add(H.box(0.3, 0.3, 0.02, { pos: [-0.25, 1.0, -0.21], rot: [0, 0, -0.3], albedo: 0.12 }));
    g.add(torn);
    return g;
  }
  function potParts() {
    var g = H.group({ name: 'pot', pos: POT, label: '화분', onClick: function () { act('pot'); } });
    g.add(H.lathe([[0, 0], [0.17, 0], [0.24, 0.32], [0.27, 0.36], [0.25, 0.38], [0, 0.38]], 16, { name: 'potBody', albedo: 0.6 }));
    g.add(H.cyl(0.19, 0.19, 0.02, 14, { pos: [0, 0.34, 0], albedo: 0.15 }));
    var v = {};
    // 심은 자리: 볼록 솟은 흙 + 떡잎 둘. 2026-12-16 평가 3회차 "심어도 변화가 거의 없음"(떡잎 5cm = 화면 도트 5개) →
    // 흙더미를 키우고 줄기 20cm·떡잎 13cm로. 싹 부분은 g.data.sprout(심을 때 솟아오름)
    v.seed = H.group({ name: 'v-seed' });
    v.seed.add(H.sphere(0.13, 12, 5, { hemi: true, pos: [0, 0.345, 0], scl: [1, 0.42, 1], albedo: 0.32 }));
    [[0.07, 0.03], [-0.08, -0.02], [0.02, -0.08], [-0.03, 0.08]].forEach(function (q) { v.seed.add(H.box(0.025, 0.02, 0.025, { pos: [q[0], 0.37, q[1]], albedo: 0.5 })); });   // 흙 알갱이
    var sp = H.group({ name: 'sprout', pos: [0, 0.37, 0] });   // v에 넣지 않는다(setPot이 v의 모든 것을 끄고 켬)
    // 화분 뒤가 밝은 벽지라 싹은 어둡게(잉크색 실루엣). 떡잎은 카메라를 보는 납작한 타원(옆으로 누운 판은 선 하나로만 보였음)
    sp.add(H.cyl(0.016, 0.02, 0.2, 6, { pos: [0, 0.1, 0], albedo: 0.1 }));
    sp.add(H.sphere(0.07, 10, 6, { pos: [0.062, 0.215, 0], rot: [0, 0, 0.45], scl: [1, 0.45, 0.2], albedo: 0.1 }));
    sp.add(H.sphere(0.07, 10, 6, { pos: [-0.062, 0.215, 0], rot: [0, 0, -0.45], scl: [1, 0.45, 0.2], albedo: 0.1 }));
    v.seed.add(sp);
    v.young = H.group({ name: 'v-young' });
    v.young.add(H.cyl(0.03, 0.022, 0.85, 8, { pos: [0, 0.78, 0], albedo: 0.35 }));
    [[0, 1.32, 0, 0.24], [-0.18, 1.18, 0.05, 0.17], [0.18, 1.2, -0.04, 0.18], [0.05, 1.12, 0.15, 0.14]].forEach(function (p) { v.young.add(H.sphere(p[3], 10, 7, { pos: [p[0], p[1], p[2]], albedo: 0.62 })); });
    v.wilted = H.group({ name: 'v-wilted' });
    v.wilted.add(H.cyl(0.008, 0.008, 0.25, 6, { pos: [0.03, 0.46, 0], rot: [0, 0, -0.5], albedo: 0.3 }));
    v.wilted.add(H.box(0.07, 0.01, 0.03, { pos: [0.1, 0.5, 0], rot: [0, 0, -1.1], albedo: 0.3 }));
    v.wilted.add(H.box(0.06, 0.01, 0.03, { pos: [0.08, 0.38, 0.02], rot: [0, 0, -0.2], albedo: 0.25 }));
    v.dead = H.group({ name: 'v-dead' });
    v.dead.add(H.cyl(0.012, 0.006, 0.45, 6, { pos: [0, 0.57, 0], rot: [0, 0, 0.2], albedo: 0.2 }));
    v.dead.add(H.cyl(0.005, 0.003, 0.15, 5, { pos: [0.06, 0.7, 0], rot: [0, 0, -0.8], albedo: 0.2 }));
    v.thin = H.group({ name: 'v-thin' });
    v.thin.add(H.cyl(0.03, 0.018, 2.0, 8, { pos: [0, 1.35, 0], albedo: 0.4 }));
    [[0.08, 2.1], [-0.08, 1.9], [0.06, 1.65]].forEach(function (p) { v.thin.add(H.sphere(0.09, 8, 6, { pos: [p[0], p[1], 0], albedo: 0.6 })); });
    // 큰 나무: 줄기가 천장을 뚫고, 가지가 방을 덮는다
    v.big = H.group({ name: 'v-big' });
    v.big.add(H.cyl(0.17, 0.14, 1.2, 12, { name: 'trunkLow', pos: [0, 0.9, 0], albedo: 0.4 }));
    var upper = H.group({ name: 'upper' });
    upper.add(H.cyl(0.14, 0.12, 1.25, 12, { pos: [0, 2.12, 0], albedo: 0.4 }));
    [[0.55, 1.9, 0.6, 0.9], [-0.6, 2.1, -0.5, 0.85], [0.3, 2.3, 0.2, 0.7], [-0.25, 1.75, 0.15, 0.6]].forEach(function (b) {
      var ang = Math.atan2(b[0], 0.6);
      upper.add(H.cyl(0.06, 0.035, b[3], 8, { pos: [b[0] * 0.5, b[1], b[2] * 0.3], rot: [b[2] * 0.6, 0, -ang], albedo: 0.4 }));
    });
    [[0.9, 2.35, 0.2, 0.42], [-0.95, 2.4, -0.1, 0.45], [0.35, 2.5, 0.35, 0.4], [-0.35, 2.45, 0.4, 0.38], [0.6, 2.05, -0.25, 0.32], [-0.7, 2.0, 0.3, 0.3], [0.05, 2.6, -0.2, 0.4]].forEach(function (p) {
      upper.add(H.sphere(p[3], 9, 6, { pos: [p[0], p[1], p[2]], scl: [1.35, 0.6, 1.1], rot: [0, p[0] * 2, p[2]], albedo: 0.52 }));
    });
    v.big.add(upper);
    v.stump = H.group({ name: 'v-stump' });
    v.stump.add(H.cyl(0.17, 0.16, 0.22, 12, { pos: [0, 0.45, 0], albedo: 0.4 }));
    v.stump.add(H.cyl(0.15, 0.15, 0.01, 12, { pos: [0, 0.565, 0], albedo: 0.95 }));
    for (var k in v) { v[k].visible = false; g.add(v[k]); }
    g.data.v = v; g.data.sprout = sp;
    return g;
  }

  function build(ctx) {
    gen++; ctxRef = ctx; makeTex();
    var S = H.scene;
    S.ambient = [0.5, 0.46, 0.4]; S.fog = 0.03; S.look = { exposure: 1.2, gamma: 1, ao: 0.6, darkEdge: 0.35, bg: 0 };
    S.lamp = { on: true, intensity: 0.7, range: 3.0, color: [1, 0.93, 0.8], accent: 0.05, offset: 0.5, follow: 9 };
    S.shadow = { pos: [0.5, 2.62, 1.0], target: [-0.3, 0.5, -1.5], fov: 105, range: 7, intensity: 1.0, color: [1, 0.94, 0.82], accent: 0.03 };
    R = {};
    // 방 껍데기
    var floor = H.plane(4.4, 4.8, { up: true, name: 'floor', pos: [0, 0, 0.6], albedo: 0.55, repeat: [5, 5] }); floor.mat.map = wallTex.floor; S.add(floor);
    S.add(H.plane(4.4, 4.8, { name: 'ceiling', pos: [0, 2.7, 0.6], rot: [Math.PI / 2, 0, 0], albedo: 0.55 }));
    R.walls = [wallPlane('wallB', 4.4, [0, 1.35, -1.8], [0, 0, 0], 3), wallPlane('wallL', 4.8, [-2.2, 1.35, 0.6], [0, Math.PI / 2, 0], 5), wallPlane('wallR', 4.8, [2.2, 1.35, 0.6], [0, -Math.PI / 2, 0], 9)];
    R.walls.forEach(function (w) { S.add(w); });
    S.add(H.box(4.4, 0.14, 0.04, { pos: [0, 0.07, -1.78], albedo: 0.3 }));
    S.add(H.box(0.04, 0.14, 4.8, { pos: [-2.18, 0.07, 0.6], albedo: 0.3 }));
    S.add(H.box(0.04, 0.14, 4.8, { pos: [2.18, 0.07, 0.6], albedo: 0.3 }));
    S.add(H.box(4.4, 0.08, 0.06, { pos: [0, 2.66, -1.77], albedo: 0.45 }));
    var pend = H.group({ name: 'pendant', pos: [0.5, 2.7, 1.0] });
    pend.add(H.cyl(0.005, 0.005, 0.3, 5, { pos: [0, -0.15, 0], albedo: 0.3 }));
    pend.add(H.cyl(0.05, 0.16, 0.12, 14, { pos: [0, -0.34, 0], albedo: 0.8, emissive: 0.3, caps: false, twoSided: true }));
    S.add(pend);
    R.ceilLight = S.light({ pos: [0.3, 2.3, 0.2], intensity: 0.55, range: 5, accent: 0.03, color: [1, 0.93, 0.8] });
    // 천장 구멍(큰 나무)
    R.hole = H.canvasPlane(40, 32, function (c, w, h) {
      var r = H.rng(5); c.fillStyle = '#111';
      for (var y = 0; y < h; y++) { var hw = Math.round(Math.sqrt(Math.max(0, 1 - Math.pow((y - 16) / 15, 2))) * 17 + (r() - 0.5) * 4); c.fillRect(20 - hw, y, hw * 2, 1); }
      c.fillStyle = '#fff'; for (var i = 0; i < 10; i++) c.fillRect(14 + r() * 12, 10 + r() * 12, 2, 2);
    }, { name: 'hole', scale: 0.03, pos: [POT[0], 2.69, POT[2]], rot: [Math.PI / 2, 0, 0], albedo: 1, outline: false });
    S.add(R.hole);
    R.debris = H.group({ name: 'debris' });
    [[0.5, 0.6], [-0.45, 0.4], [0.2, 0.9]].forEach(function (p, i) { R.debris.add(H.box(0.14, 0.04, 0.1, { pos: [POT[0] + p[0], 0.02, POT[2] + p[1] * 0.6], rot: [0, i, 0], albedo: 0.75 })); });
    S.add(R.debris);

    // 창과 바깥 풍경
    R.view = H.canvasPlane(64, 60, function (c, w, h) { drawView(c, w, h, year); }, { name: 'view', scale: 0.0156, pos: WIN, albedo: 1, emissive: 0.55 });
    var win = H.group({ name: 'window', label: '창', onClick: function () { birdPass(); } });
    win.add(R.view);
    [[0, 0.5, 1.08, 0.06], [0, -0.5, 1.08, 0.06]].forEach(function (b) { win.add(H.box(b[2], b[3], 0.06, { pos: [WIN[0] + b[0], WIN[1] + b[1], WIN[2] + 0.02], albedo: 0.7 })); });
    [-0.52, 0.52].forEach(function (x) { win.add(H.box(0.06, 1.06, 0.06, { pos: [WIN[0] + x, WIN[1], WIN[2] + 0.02], albedo: 0.7 })); });
    win.add(H.box(0.03, 0.96, 0.03, { pos: [WIN[0], WIN[1], WIN[2] + 0.02], albedo: 0.7 }));
    win.add(H.box(1.0, 0.03, 0.03, { pos: [WIN[0], WIN[1] + 0.05, WIN[2] + 0.02], albedo: 0.7 }));
    win.add(H.box(1.2, 0.05, 0.16, { pos: [WIN[0], WIN[1] - 0.55, WIN[2] + 0.06], albedo: 0.65 }));
    S.add(win);
    R.winLight = S.light({ pos: [WIN[0], WIN[1], WIN[2] + 0.5], intensity: 0.2, range: 3.2, accent: 0.05, color: [1, 0.96, 0.85] });
    // 커튼
    S.add(H.cyl(0.015, 0.015, 1.9, 6, { pos: [WIN[0], WIN[1] + 0.66, WIN[2] + 0.1], rot: [0, 0, Math.PI / 2], albedo: 0.3 }));
    // 커튼: 천 둘·가운데·옆 줄 어디를 눌러도, 어느 쪽으로 끌어도 열고 닫는다(2026-12-16 평가 2회차: 가운데 줄·끌기 무반응)
    R.curtain = H.group({ name: 'curtain', label: '커튼', onClick: function () { pullCurtain(); }, drag: curtainDrag() });
    R.curL = H.box(0.58, 1.28, 0.05, { name: 'curtainL', pos: [WIN[0] - 0.28, WIN[1] - 0.02, WIN[2] + 0.12], albedo: 0.7, uv: 'world', uvScale: 0.25 }); R.curL.mat.map = wallTex.curtain;
    R.curR = H.box(0.58, 1.28, 0.05, { pos: [WIN[0] + 0.28, WIN[1] - 0.02, WIN[2] + 0.12], albedo: 0.7, uv: 'world', uvScale: 0.25 }); R.curR.mat.map = wallTex.curtain;
    R.curtain.add(R.curL); R.curtain.add(R.curR);
    R.curCord = H.group({ name: 'curtainCord', pos: [WIN[0] + 0.62, WIN[1] + 0.62, WIN[2] + 0.16] });
    // 바깥 검토(2026-12-16): 가는 줄은 실제 크기에서 안 보였다 → 굵고 어두운 줄 + 밝은 술(테두리)
    R.curCord.add(H.cyl(0.016, 0.016, 0.7, 6, { pos: [0, -0.35, 0], albedo: 0.18 }));
    R.curCord.add(H.cyl(0.03, 0.05, 0.14, 10, { pos: [0, -0.76, 0], albedo: 0.95, emissive: 0.2 }));
    R.curCord.add(H.sphere(0.03, 10, 6, { pos: [0, -0.68, 0], albedo: 0.95, emissive: 0.2 }));
    R.curCord.add(H.box(0.14, 0.86, 0.04, { name: 'cordHit', pos: [0, -0.42, 0], albedo: 1, map: clearTex(), outline: false, castShadow: false }));
    R.curtain.add(R.curCord);
    S.add(R.curtain);
    R.curK = 0;

    // 달력(누르면 한 장 뜯김 = 10년 앞으로)
    R.cal = H.group({ name: 'calendar', label: '달력', onClick: tear });
    R.cal.add(H.box(0.33, 0.45, 0.02, { pos: [CAL[0], CAL[1] - 0.01, CAL[2]], albedo: 0.5 }));   // 뒤판: 달력 장 둘레 약 1도트만 보이게(두꺼운 검은 테가 따로 놀았다)
    R.pad = H.box(0.31, 0.39, 0.05, { name: 'pad', pos: [CAL[0], CAL[1] - 0.03, CAL[2] + 0.035], albedo: 0.9 }); R.cal.add(R.pad);
    R.page = H.canvasPlane(40, 52, function (c, w, h) { drawPage(c, w, h, year); }, { name: 'page', scale: 0.0075, pos: [CAL[0], CAL[1] - 0.03, CAL[2] + 0.062], albedo: 1.15, unlit: true });   // 글자판은 빛 없이 밝게(바탕 디더 점이 획을 묻지 않게)
    R.page.mat.map.mip = false;   // 굵은 도트 숫자는 최근접으로(밉맵이면 번진다)
    R.cal.add(R.page);
    [-0.08, 0.08].forEach(function (x) { R.cal.add(H.cyl(0.012, 0.012, 0.03, 6, { pos: [CAL[0] + x, CAL[1] + 0.17, CAL[2] + 0.07], rot: [Math.PI / 2, 0, 0], albedo: 0.2 })); });
    R.cal.add(H.cyl(0.006, 0.006, 0.02, 6, { pos: [CAL[0], CAL[1] + 0.27, CAL[2] + 0.02], rot: [Math.PI / 2, 0, 0], albedo: 0.2 }));
    S.add(R.cal);
    // 날리는 종이(뜯김·도로 붙음)
    R.flyers = [];
    for (var i = 0; i < 9; i++) { var f = H.plane(0.3, 0.39, { name: 'flyer', albedo: 1, emissive: 0.1, twoSided: true, castShadow: false, visible: false }); f.mat.map = wallTex.page; S.add(f); R.flyers.push(f); }

    // 시계
    R.clock = H.group({ name: 'clock', label: '시계', pos: [CAL[0], 2.24, -1.76], onClick: function () { H.sfx('tick'); H.sfx('tick', { delay: 0.25 }); poke(R.clock, 0.04, true); } });
    R.clock.add(H.cyl(0.16, 0.16, 0.04, 22, { rot: [Math.PI / 2, 0, 0], albedo: 0.85, emissive: 0.08 }));
    R.clock.add(H.cyl(0.175, 0.175, 0.03, 22, { rot: [Math.PI / 2, 0, 0], pos: [0, 0, -0.01], albedo: 0.25 }));
    R.crack = H.box(0.006, 0.22, 0.005, { pos: [0.04, 0.02, 0.026], rot: [0, 0, 0.5], albedo: 0.05 }); R.clock.add(R.crack);
    R.hh = H.group({ pos: [0, 0, 0.03] }); R.hh.add(H.box(0.018, 0.08, 0.008, { pos: [0, 0.04, 0], albedo: 0.05 })); R.clock.add(R.hh);
    R.mh = H.group({ pos: [0, 0, 0.034] }); R.mh.add(H.box(0.012, 0.125, 0.008, { pos: [0, 0.062, 0], albedo: 0.05 })); R.clock.add(R.mh);
    R.hAng = 2.1; R.mAng = 0.4; R.spin = 0;
    S.add(R.clock);

    // 액자(둥근 화살표 둘). 대체 도구일 때 왼쪽·오른쪽이 단추가 된다
    R.frame = H.group({ name: 'frame', label: '액자', pos: [1.27, 1.72, -1.77], onClick: function (hit) { frameClick(hit); } });
    R.frame.add(H.box(0.36, 0.28, 0.025, { albedo: 0.3 }));
    R.framePic = H.canvasPlane(40, 30, function (c, w, h) { drawFrame(c, w, h, false); }, { scale: 0.0078, pos: [0, 0, 0.014], albedo: 1, emissive: 0.1 });
    R.frame.add(R.framePic);
    S.add(R.frame);

    // 서랍장과 자물쇠
    R.chest = H.group({ name: 'drawer', label: '서랍', pos: [1.45, 0, -1.42], onClick: function () { act('drawer'); } });
    R.chest.add(H.box(0.82, 0.86, 0.48, { pos: [0, 0.43, 0], albedo: 0.45, map: H.door.woodTexture() }));
    R.drawers = [];
    for (i = 0; i < 3; i++) {
      var d = H.group({ pos: [0, 0.18 + i * 0.25, 0.245] });
      d.add(H.box(0.74, 0.21, 0.02, { albedo: 0.55 }));
      d.add(H.box(0.12, 0.025, 0.03, { pos: [0, 0, 0.02], albedo: 0.2 }));
      R.chest.add(d); R.drawers.push(d);
    }
    R.lock = H.group({ name: 'lock', pos: [0.24, 0.68, 0.27] });
    R.lock.add(H.box(0.07, 0.08, 0.02, { albedo: 0.8, emissive: 0.08 }));
    R.lock.add(H.box(0.012, 0.03, 0.025, { pos: [0, -0.005, 0], albedo: 0.05 }));
    R.lock.add(H.cyl(0.026, 0.026, 0.012, 10, { pos: [0, 0.05, 0], rot: [Math.PI / 2, 0, 0], caps: false, twoSided: true, albedo: 0.7 }));
    R.chest.add(R.lock);
    R.seedBag = H.group({ name: 'seedBag', pos: [0.0, 0.72, 0.18], visible: false });
    R.seedBag.add(H.box(0.12, 0.02, 0.16, { albedo: 0.95, emissive: 0.1 }));
    R.seedBag.add(H.box(0.12, 0.022, 0.04, { pos: [0, 0, -0.06], albedo: 0.2 }));
    R.chest.add(R.seedBag);
    R.dustPile = H.sphere(0.1, 10, 4, { hemi: true, name: 'dustPile', pos: [0.12, 0.86, -0.1], scl: [1.4, 0.25, 0.8], albedo: 0.5, visible: false }); R.chest.add(R.dustPile);
    S.add(R.chest);

    // 벽의 톱
    R.saw = H.group({ name: 'saw', label: '톱', pos: [1.42, 1.2, -1.76], onClick: function () { act('saw'); } });
    R.saw.add(H.cyl(0.008, 0.008, 0.04, 6, { pos: [0.18, 0.06, 0.02], rot: [Math.PI / 2, 0, 0], albedo: 0.2 }));
    R.sawBody = H.group({ name: 'sawBody' });
    R.blade = H.box(0.48, 0.14, 0.008, { pos: [-0.04, -0.01, 0.02], albedo: 0.85, emissive: 0.1 }); R.blade.mat.map = wallTex.teeth; R.sawBody.add(R.blade);
    // 손잡이: 가운데가 뚫린 D자(손이 들어가는 구멍으로 톱인 줄 안다)
    R.handle = H.group({ name: 'handle', pos: [0.25, 0.02, 0.02] });
    [[0, 0.065, 0.16, 0.04], [0, -0.065, 0.16, 0.04], [0.06, 0, 0.04, 0.17], [-0.06, 0, 0.04, 0.17]].forEach(function (b) { R.handle.add(H.box(b[2], b[3], 0.03, { pos: [b[0], b[1], 0], albedo: 0.35 })); });
    R.sawBody.add(R.handle);
    R.saw.add(R.sawBody);
    R.sawMark = H.box(0.5, 0.15, 0.002, { pos: [0, 0, 0.004], albedo: 0.95, visible: false }); R.saw.add(R.sawMark);   // 톱이 걸려 있던 자리(벽지가 덜 바램)
    S.add(R.saw);

    // 화분과 나무
    R.pot = potParts(); S.add(R.pot);

    // 스탠드(장난: 줄을 당기면 켜고 끔. 2026에는 고장)
    R.stand = H.group({ name: 'standLamp', label: '스탠드', pos: [1.75, 0, -0.35], onClick: pullLamp });
    R.stand.add(H.cyl(0.16, 0.18, 0.03, 14, { albedo: 0.3 }));
    R.stand.add(H.cyl(0.015, 0.015, 1.45, 6, { pos: [0, 0.73, 0], albedo: 0.35 }));
    R.shade = H.cyl(0.13, 0.22, 0.24, 14, { name: 'shade', pos: [0, 1.52, 0], albedo: 0.9, emissive: 0.4, glow: 0.4, caps: false, twoSided: true }); R.stand.add(R.shade);
    R.cord = H.box(0.006, 0.2, 0.006, { pos: [0.08, 1.3, 0.05], albedo: 0.1 }); R.stand.add(R.cord);
    S.add(R.stand);
    R.standLight = S.light({ pos: [1.75, 1.45, -0.3], intensity: 0.5, range: 2.6, accent: 0.18, color: [1, 0.88, 0.65] });

    // 거미줄(구석)
    R.webs = [];
    [[-1.55, 2.36, -1.765, 1], [1.88, 2.36, -1.765, -1], [-2.17, 2.36, -1.2, 0]].forEach(function (p, i) {
      var wv = H.plane(0.7, 0.7, { name: 'web' + i, pos: [p[0], p[1], p[2]], rot: [0, p[3] === 0 ? Math.PI / 2 : 0, 0], scl: [p[3] || 1, 1, 1], albedo: 0.15, twoSided: true, outline: false, castShadow: false });
      wv.mat.map = wallTex.web; S.add(wv); R.webs.push(wv);
    });

    // 의자와 손님
    R.chair = chairParts(); S.add(R.chair);
    var solved = H.progress.isSolved(H.hotel.state(), '304');
    R.guest = H.folk.make('default', { scale: 1.0, name: 'guest', label: '손님', onClick: function () { act('guest'); } });
    R.guest.pos = [CHAIR[0] + 0.04, 0.47, CHAIR[2] + 0.02]; R.guest.rot = [0, 0.3, -0.06];
    H.folk.idle(R.guest, { bob: 0.012, speed: 0.9 });
    var idleUpd = R.guest.update;
    R.guest.update = function (dt, t) { idleUpd(dt, t); if (sleeping && R.guest.data.eyes) R.guest.data.eyes.scl[1] = 0.12; };
    // 손님 위 먼지와 거미줄(시대마다 쌓인다)
    R.dust1 = H.group({ name: 'dust1' }); R.dust2 = H.group({ name: 'dust2' });
    [[-0.2, 0.9], [-0.06, 0.76], [0.08, 0.62], [0.22, 0.48]].forEach(function (p) { R.dust1.add(H.box(0.1, 0.035, 0.09, { pos: [p[0], p[1], 0], rot: [0, 0, -0.78], albedo: 0.3 })); });
    R.dust2.add(H.box(0.62, 0.07, 0.12, { pos: [0.02, 0.69, 0], rot: [0, 0, -0.78], albedo: 0.28 }));
    R.dust2.add(H.sphere(0.1, 8, 4, { hemi: true, pos: [-0.25, 0.98, 0], scl: [1.2, 0.6, 0.9], albedo: 0.28 }));
    R.guest.add(R.dust1); R.guest.add(R.dust2);
    R.gweb = H.plane(0.8, 0.8, { name: 'guestWeb', pos: [-0.5, 1.1, -0.05], rot: [0, 0, Math.PI / 2], albedo: 0.15, twoSided: true, outline: false, castShadow: false });
    R.gweb.mat.map = wallTex.web; R.guest.add(R.gweb);
    R.zs = [];
    for (i = 0; i < 3; i++) { var z = H.textPlane('z', { size: 12, scale: 0.012 + i * 0.003, color: '#fff', name: 'z' }); z.visible = false; z.castShadow = false; S.add(z); R.zs.push(z); }
    R.zT = 0;
    S.add(R.guest);
    R.guest.visible = !solved;
    R.sun = S.light({ pos: [CHAIR[0] + 0.1, 2.2, CHAIR[2]], intensity: 0, range: 2.6, accent: 0.6, color: [1, 0.95, 0.8] });

    H.camera.set({ pos: [0.05, 1.45, 2.2], target: [-0.05, 1.2, -1.2], fov: 56, parallax: 0.08 });
    fbOn = false; sleeping = true; solving = false; trans = 0; lampOn = true;
  }

  // ---------- 시대 그리기 ----------
  function setPot(v) { var map = R.pot.data.v; for (var k in map) map[k].visible = (k === v); }
  function apply(y) {
    var Y = YI[y], st = ctxRef.state, vw = L.view(st, y);
    R.walls.forEach(function (w) { var c = w.data.cv.getContext('2d'); drawWall(c, w.data.cv.width, w.data.cv.height, y, w.data.seed); w.mat.map.dirty = true; });
    R.view.redraw(function (c, w, h) { drawView(c, w, h, y); });
    R.page.redraw(function (c, w, h) { drawPage(c, w, h, y); });
    R.pad.scl = [1, 1, [1, 0.55, 0.12][Y]]; R.pad.pos[2] = CAL[2] + 0.035 - [0, 0.011, 0.022][Y];
    R.page.pos[2] = CAL[2] + 0.062 - [0, 0.023, 0.044][Y];
    // 의자: 2006 새것, 2016 덧댄 천, 2026 찢어지고 용수철
    R.chair.find('patch').visible = Y >= 1; R.chair.find('torn').visible = Y === 2;
    var ca = [0.62, 0.5, 0.38][Y];
    R.chair.walk(function (n) { if (n.geo && n.name !== 'patch' && !isIn(n, R.chair.find('torn'))) n.mat.albedo = n.name === 'back' ? ca - 0.05 : ca; });
    // 손님 위 먼지·거미줄, 방 구석 거미줄
    R.dust1.visible = Y >= 1; R.dust2.visible = Y === 2; R.gweb.visible = Y === 2;
    R.webs.forEach(function (w, i) { w.visible = Y >= 1; var k = Y === 2 ? 1 : 0.55, sx = w.scl[0] < 0 ? -1 : 1; w.scl = [sx * k, k, 1]; });
    // 시계: 2026은 금이 가고 멈춤
    R.crack.visible = Y === 2;
    // 스탠드
    R.shade.rot = Y === 2 ? [0, 0, 0.5] : [0, 0, 0];
    setLamp(lampOn && Y < 2, Y === 1 ? 0.7 : 1);
    // 서랍
    var broken = vw.drawer === 'broken';
    R.lock.visible = true;
    R.lock.pos = broken ? [0.3, 0.03, 0.4] : [0.24, 0.68, 0.27]; R.lock.rot = broken ? [Math.PI / 2, 0, 0.6] : [0, 0, 0];
    R.lock.walk(function (n) { if (n.geo) n.mat.albedo = Y === 2 ? 0.3 : (n.mat.albedo < 0.1 ? 0.05 : 0.8); });
    R.drawers[2].pos[2] = broken ? 0.42 : 0.245;
    R.seedBag.visible = false;
    R.chest.walk(function (n) { if (n.geo && n.mat.map) n.mat.albedo = [0.5, 0.42, 0.34][Y]; });
    // 톱
    R.sawBody.visible = vw.saw !== 'gone' && vw.saw !== 'dust';
    R.sawMark.visible = vw.saw === 'gone' || vw.saw === 'dust';
    R.dustPile.visible = vw.saw === 'dust';
    R.blade.mat.map = vw.saw === 'rusty' ? wallTex.rust : wallTex.teeth;
    R.blade.mat.albedo = { 'new': 0.9, old: 0.7, rusty: 0.55 }[vw.saw] || 0.8; R.blade.mat.emissive = vw.saw === 'new' ? 0.15 : 0;
    R.handle.setAll({ albedo: vw.saw === 'rusty' ? 0.2 : 0.35 });
    // 커튼
    setCurtain(vw.curtain ? 1 : 0);
    // 화분
    setPot(vw.pot);
    var bigNow = vw.pot === 'big' || vw.pot === 'stump';
    R.hole.visible = bigNow; R.debris.visible = bigNow;
    R.pot.find('potBody').mat.albedo = [0.55, 0.45, 0.35][Y];
    // 다 풀린 뒤라면 2026에 햇살
    var done = L.solved(st) && y === '2026';
    R.sun.intensity = done ? 0.9 : 0; R.hole.mat.glow = done ? 0.6 : 0; R.hole.mat.emissive = done ? 0.6 : 0;
    H.scene.ambient = [[0.5, 0.46, 0.4], [0.5, 0.48, 0.44], [0.5, 0.51, 0.54]][Y];
  }
  function isIn(n, g) { while (n) { if (n === g) return true; n = n.parent; } return false; }
  function setCurtain(k) {
    R.curK = k;
    var w = 0.58, sx = 1 - k * 0.62;
    R.curL.scl = [sx, 1, 1]; R.curR.scl = [sx, 1, 1];
    R.curL.pos[0] = WIN[0] - 0.28 - k * 0.46;   // 닫히면 가운데가 맞닿는다(열린 자리는 그대로)
    R.curR.pos[0] = WIN[0] + 0.28 + k * 0.46;
    R.winLight.intensity = 0.15 + k * 0.75;
  }
  // 투명한 판(줄 둘레를 누르기 쉽게)
  var clearT = null;
  function clearTex() { if (!clearT) clearT = H.tex(H.canvas(2, 2, function () {})); return clearT; }
  function pullCurtain() {
    if (R.curCord) { R.curCord.scl = [1, 1.18, 1]; H.after(0.15, function () { if (R.curCord) R.curCord.scl = [1, 1, 1]; }); }
    act('curtain');
  }
  // 끌어도 커튼은 제자리(천만 열리고 닫힘). 조금이라도 끌었으면 놓을 때 한 번 열고 닫는다
  function curtainDrag() {
    var home = null;
    return {
      plane: 'xy',
      start: function () { home = R.curtain.worldPos(); },
      constrain: function () { return home ? home.slice() : R.curtain.worldPos(); },
      drop: function (w, below, node, dg) { home = null; if (dg && dg.moved) pullCurtain(); }
    };
  }
  function setLamp(on, k) {
    R.shade.mat.glow = on ? 0.45 * k : 0; R.shade.mat.emissive = on ? 0.45 * k : 0.02;
    R.standLight.intensity = on ? 0.5 * k : 0;
  }

  // ---------- 연출 ----------
  function wait(s) { var g = gen; return H.anim(s, function () {}, { ease: 'linear', group: 'room' }).then(function (ok) { return ok !== false && g === gen; }); }
  function poke(node, amt, spin) {
    return H.wobble(node, 'rot', 2, 0.35, function (r) { return Math.sin(r * Math.PI * 4) * (1 - r) * amt * (spin ? 4 : 2); });
  }
  function birdPass() {
    H.sfx(YI[year] < 2 ? 'flap' : 'static', { dur: 0.3 });
    var y0 = year;
    H.anim(1.3, function (k) { if (year === y0) R.view.redraw(function (c, w, h) { drawView(c, w, h, y0, -8 + k * 76); }); }, { ease: 'linear', group: 'room' })
      .then(function () { if (year === y0 && R.view) R.view.redraw(function (c, w, h) { drawView(c, w, h, year); }); });
  }
  function pullLamp() {
    R.cord.scl = [1, 1.3, 1]; H.after(0.15, function () { if (R.cord) R.cord.scl = [1, 1, 1]; });
    H.sfx('click');
    if (year === '2026') {    // 고장: 지직 깜빡
      H.sfx('static', { dur: 0.25 });
      H.anim(0.4, function (k, r) { setLamp(Math.sin(r * 40) > 0.3, 0.6); }, { ease: 'linear', group: 'room' }).then(function () { if (year === '2026') setLamp(false, 1); });
      return;
    }
    lampOn = !lampOn; setLamp(lampOn, year === '2016' ? 0.7 : 1);
  }
  function frameClick(hit) {
    if (!fbOn) { poke(R.frame, 0.06); H.sfx('tick'); return; }
    // 대체 도구: 왼쪽 반은 뒤로, 오른쪽 반은 앞으로(진짜 브라우저 기록을 움직인다)
    var left = true;
    if (hit && hit.point) left = hit.point[0] < R.frame.worldPos()[0];
    else if (hit && hit.keyboard) left = true;
    H.sfx('click');
    var before = H.nav.route;
    if (left) history.back(); else history.forward();
    H.after(0.4, function () { if (H.nav.route === before && H.nav.id === '304') { poke(R.frame, 0.05); H.sfx('blocked'); } });
  }
  function flyPages(dir) {
    // dir 1: 앞으로(종이가 뜯겨 떨어짐), -1: 뒤로(바닥의 종이가 날아올라 도로 붙음)
    var base = [CAL[0], CAL[1] - 0.03, CAL[2] + 0.07], r = H.rng(Math.floor(Math.random() * 1000));
    R.flyers.forEach(function (f, i) {
      var end = [base[0] - 0.3 + r() * 1.4, 0.02 + r() * 0.05, CAL[2] + 0.4 + r() * 1.4], spinA = (r() - 0.5) * 6, delay = i * 0.06;
      f.visible = false;
      H.anim(0.85, function (k) {
        var t = dir > 0 ? k : 1 - k;
        f.visible = true;
        f.pos = [H.lerp(base[0], end[0], t) + Math.sin(t * 9 + i) * 0.12 * t, H.lerp(base[1], end[1], t) + Math.sin(t * Math.PI) * 0.35, H.lerp(base[2], end[2], t)];
        f.rot = [-t * 1.45, spinA * t, Math.sin(t * 7 + i) * 0.6 * t];
        var s = 1 - t * 0.25; f.scl = [s, s, s];
      }, { ease: dir > 0 ? 'in' : 'out', delay: delay, group: 'room' }).then(function () { f.visible = false; });
    });
  }
  // 시대를 바꾸는 순간: 시계가 빨리(거꾸로) 돌고, 종이가 뜯기거나 도로 붙고, 팔레트가 바뀐다
  function travel(to, dir) {
    var my = ++trans, g = gen;
    year = to;
    H.progressed();
    var unlock = H.input.lock();
    H.sfx(dir < 0 ? 'r304rewind' : 'r304ff');
    if (dir > 0) H.sfx('paper'); else H.sfx('paper', { delay: 0.45 });
    flyPages(dir);
    H.setPalette(PAL[to], 1.0);
    R.spin = dir;
    var swapped = false;
    return H.anim(1.15, function (k, r) {
      if (g !== gen) return;
      H.flash = Math.max(0, 0.45 - Math.abs(r - 0.5) * 1.6);
      if (!swapped && r >= 0.5 && my === trans) { swapped = true; apply(to); }
    }, { ease: 'linear', group: 'room' }).then(function () {
      H.flash = 0; unlock();
      if (g !== gen) return;
      if (my === trans) { R.spin = 0; if (!swapped) apply(to); }
    });
  }
  function tear() {
    var nx = L.next(year);
    if (!nx) {   // 마지막 장: 더 뜯기지 않는다
      H.sfx('paper'); poke(R.cal, 0.03);
      H.wobble(R.page, 'rot', 0, 0.4, function (r) { return -Math.sin(r * Math.PI) * 0.5; });
      return;
    }
    H.nav.setSub(nx);           // 클릭 처리 안에서 히스토리 한 칸
    travel(nx, 1);
  }
  // 씨앗·톱을 칸 하나에 번갈아 보이던 것을 칸 둘로(2026-12-16 평가 2회차). 끌어다 화분·나무에 놓아도 쓰인다(onHandDrop)
  function holdItem() {
    var st = ctxRef.state;
    if (L.solved(st)) return;
    var list = [];
    if (st.seed) list.push({ id: 'seed', label: '씨앗', draw: seedIcon });
    if (st.saw) list.push({ id: 'saw', label: '톱', draw: sawIcon });
    if (list.length) H.hand.hold(list);
  }
  function onHandDrop(d) {
    if (H.nav.id !== '304' || solving || !d.item || !ctxRef) return;
    var target = d.node === R.pot ? 'pot' : null;
    var r = target && L.use(ctxRef.state, year, d.item.id, target);
    // 못 쓰는 곳(톱을 의자에 등): 칸으로 튕겨 돌아가는 것과 함께 놓인 물건이 덜컹(2026-12-16 평가 3회차: 무반응으로 보였음)
    if (!r) { if (d.node) { poke(d.node, 0.06); H.sfx('thud'); } return; }
    d.used = true;
    doFx(r);
  }

  // 물건 누르기 → 규칙 → 반응
  function act(target) {
    if (solving) return;
    doFx(L.act(ctxRef.state, year, target));
  }
  function doFx(r) {
    ctxRef.state = r.state; ctxRef.save();
    var fx = r.fx;
    switch (fx) {
      case 'locked':
        H.sfx('blocked'); poke(R.lock, 0.08, true);
        H.anim(0.3, function (k, rr) { R.drawers[2].pos[2] = 0.245 + Math.sin(rr * Math.PI * 4) * 0.008; }, { ease: 'linear', group: 'room' });
        break;
      case 'breakLock':
        H.progressed(); H.sfx('r304crumble'); H.sfx('thud', { delay: 0.25 });
        H.anim(0.45, function (k) { R.lock.pos = [0.24 + k * 0.06, 0.68 - k * 0.65, 0.27 + k * 0.13]; R.lock.rot = [k * Math.PI / 2, 0, k * 0.6]; }, { ease: 'in', group: 'room' });
        H.anim(0.4, function (k) { R.drawers[2].pos[2] = 0.245 + k * 0.175; }, { ease: 'out', delay: 0.3, group: 'room' }).then(function () {
          R.seedBag.visible = true; R.seedBag.pos = [0, 0.72, 0.18];
          return H.anim(0.45, function (k) { R.seedBag.pos[1] = 0.72 + Math.sin(k * Math.PI) * 0.25; R.seedBag.scl = [1 - k * 0.7, 1 - k * 0.7, 1 - k * 0.7]; }, { ease: 'linear', group: 'room' });
        }).then(function () { if (R.seedBag) { R.seedBag.visible = false; R.seedBag.scl = [1, 1, 1]; } holdItem(); });
        break;
      case 'empty': H.sfx('creak', { dur: 0.4 }); break;
      case 'crumble':
        H.sfx('r304crumble');
        H.anim(0.6, function (k) { R.sawBody.scl = [1, 1 - k, 1]; R.sawBody.pos[1] = -k * 0.3; }, { ease: 'in', group: 'room' }).then(function () {
          if (!R.sawBody) return; R.sawBody.scl = [1, 1, 1]; R.sawBody.pos[1] = 0; apply(year);
        });
        break;
      case 'dust': H.sfx('r304crumble'); poke(R.dustPile, 0.02); break;
      case 'emptyHook': H.sfx('tick'); poke(R.saw, 0.05, true); break;
      case 'takeSaw':
        H.progressed(); H.sfx('swing');
        H.anim(0.35, function (k) { R.sawBody.pos = [0, k * 0.1, k * 0.25]; R.sawBody.scl = [1 - k * 0.8, 1 - k * 0.8, 1]; }, { ease: 'in', group: 'room' }).then(function () {
          if (!R.sawBody) return; R.sawBody.pos = [0, 0, 0]; R.sawBody.scl = [1, 1, 1]; apply(year); holdItem();
        });
        break;
      case 'open': case 'close':
        H.sfx('swing'); H.progressed();
        var from = R.curK, to = fx === 'open' ? 1 : 0;
        H.anim(0.5, function (k) { setCurtain(from + (to - from) * k); }, { ease: 'out', group: 'room' }).then(function () { apply(year); });
        break;
      case 'dig': H.sfx('step'); poke(R.pot, 0.02); break;
      case 'plant':
        H.progressed(); H.sfx('pop');
        var seed = H.sphere(0.03, 6, 4, { pos: [POT[0], 1.0, POT[2]], albedo: 0.2 }); H.scene.add(seed);
        H.anim(0.4, function (k) { seed.pos[1] = 1.0 - k * 0.62; }, { ease: 'in', group: 'room' }).then(function () {
          seed.remove(); H.sfx('step'); apply(year);
          // 흙이 들썩(화분 흔들림 + 흙 알갱이가 튐) → 싹이 쏙 솟아 살랑(2026-12-16 평가 3회차)
          poke(R.pot, 0.04); dirtPop();
          var sd = R.pot.data.v.seed, sp = R.pot.data.sprout; sd.scl = [0.6, 0.6, 0.6]; sp.scl = [1, 0.01, 1];
          H.anim(0.25, function (k) { var s = 0.6 + 0.4 * H.ease.back(k); sd.scl = [s, s, s]; }, { ease: 'linear', group: 'room' });
          return H.anim(0.55, function (k) { var s = H.ease.back(k); sp.scl = [Math.max(0.3, s), Math.max(0.01, s), Math.max(0.3, s)]; }, { ease: 'linear', delay: 0.25, group: 'room' }).then(function () {
            if (!sp) return; sp.scl = [1, 1, 1]; H.sfx('tick');
            return H.wobble(sp, 'rot', 2, 0.9, function (r) { return Math.sin(r * Math.PI * 4) * 0.25 * (1 - r); });
          });
        });
        break;
      case 'rustle': H.sfx('paper'); poke(R.pot, 0.03); break;
      case 'droop': H.sfx('tick'); poke(R.pot, 0.015); break;
      case 'bend':     // 가느다란 나무: 톱날이 휘청거리는 줄기에 안 든다
        H.sfx('swing'); H.sfx('blocked', { delay: 0.2 });
        var th = R.pot.data.v.thin;
        H.anim(0.8, function (k, rr) { th.rot[2] = Math.sin(rr * Math.PI * 5) * 0.25 * (1 - rr); }, { ease: 'linear', group: 'room' }).then(function () { if (th) th.rot = [0, 0, 0]; });
        break;
      case 'cut': cutTree(); break;
      case 'snore': snore(); break;
      default: H.sfx('tick');
    }
  }
  // 심을 때 흙 알갱이가 튀어 오른다
  function dirtPop() {
    var r = H.rng(7);
    for (var i = 0; i < 7; i++) (function () {
      var d = H.box(0.03, 0.03, 0.03, { albedo: 0.35, outline: false, castShadow: false, pos: [POT[0], 0.4, POT[2]] }); d.noPick = true; H.scene.add(d);
      var a = r() * Math.PI * 2, sp = 0.18 + r() * 0.2, vy = 0.9 + r() * 0.6;
      H.anim(0.5, function (k, q) { d.pos = [POT[0] + Math.cos(a) * sp * q, 0.4 + vy * q - 2.2 * q * q, POT[2] + Math.sin(a) * sp * q]; }, { ease: 'linear', group: 'room' }).then(function () { d.remove(); });
    })();
  }
  function snore() {
    if (!R.guest.visible) return;
    H.sfx('r304snore', { pan: -0.5 }); H.folk.hop(R.guest, 0.03, 0.6);
    R.zT = 0; puffZ();
  }
  function puffZ() {
    if (!R.guest.visible || !sleeping) return;
    R.zs.forEach(function (z, i) {
      var p0 = R.guest.worldPos();
      H.anim(1.6, function (k) { z.visible = k > 0.02 && k < 0.98; z.pos = [p0[0] + 0.1 + k * 0.25 + Math.sin(k * 6) * 0.04, p0[1] + 1.05 + k * 0.5, p0[2] + 0.1]; }, { ease: 'out', delay: i * 0.5, group: 'room' })
        .then(function () { z.visible = false; });
    });
  }
  // 정답: 톱으로 큰 나무를 베면 문짝이 나오고, 가지 사이로 햇살이 들어 손님이 깬다
  function cutTree() {
    solving = true; H.progressed();
    var unlock = H.input.lock(), g = gen;
    H.hand.clear();
    H.sfx('r304saw', { pan: -0.2 });
    var v = R.pot.data.v, big = v.big, upper = big.find('upper'), low = big.find('trunkLow');
    var plank = H.group({ name: 'plank', pos: [POT[0], 0.9, POT[2] + 0.05] });
    plank.add(H.box(0.5, 0.95, 0.06, { albedo: 0.6, map: H.door.woodTexture() }));
    plank.add(H.box(0.38, 0.32, 0.01, { pos: [0, 0.2, 0.035], albedo: 0.45 }));
    plank.add(H.box(0.38, 0.32, 0.01, { pos: [0, -0.2, 0.035], albedo: 0.45 }));
    plank.visible = false; H.scene.add(plank);
    H.anim(1.0, function (k, r) { big.pos[0] = Math.sin(r * 50) * 0.012; }, { ease: 'linear', group: 'room' }).then(function () {
      if (g !== gen) return;
      big.pos[0] = 0; low.visible = false; plank.visible = true; H.sfx('thud');
      // 줄기 토막이 넘어지며 문짝이 된다
      H.anim(0.6, function (k) { plank.rot = [k * -1.45, 0, 0]; plank.pos = [POT[0] + 0.2 * k, 0.9 - k * 0.83, POT[2] + 0.05 + k * 0.55]; }, { ease: 'bounce', group: 'room' });
      // 남은 위쪽 가지가 들썩이고 천장 구멍으로 햇살
      H.anim(0.9, function (k, r) { upper.pos[1] = Math.sin(r * Math.PI) * 0.12; upper.rot[2] = Math.sin(r * Math.PI * 3) * 0.05 * (1 - r); }, { ease: 'linear', group: 'room' });
      return wait(0.6);
    }).then(function (ok) {
      if (!ok) return;
      H.sfx('whoosh');
      return H.anim(1.0, function (k) { R.sun.intensity = k * 0.9; R.hole.mat.glow = k * 0.6; R.hole.mat.emissive = k * 0.6; H.flash = Math.sin(k * Math.PI) * 0.2; }, { ease: 'out', group: 'room' });
    }).then(function (ok) {
      if (ok === false || g !== gen) return;
      H.flash = 0;
      // 손님이 깬다
      sleeping = false;
      R.dust1.visible = false; R.dust2.visible = false; R.gweb.visible = false;
      H.sfx('r304crumble', { pan: -0.5 });
      return H.folk.hop(R.guest, 0.12).then(function () { H.folk.look(R.guest, 0.6); return H.say([{ who: '고대로', text: '…몇 시예요?' }, { who: '고대로', text: '나만 그대로네.' }]); });
    }).then(function () {
      if (g !== gen) return;
      unlock();
      return H.folk.walkOut(R.guest, [1, 0.6], 2.2, 1.8).then(function () { if (g === gen) return H.solve('304'); });
    }).then(function () { unlock(); solving = false; }, function (e) { unlock(); solving = false; console.error(e); });
  }

  H.room({
    id: '304',
    palette: PAL['2006'],
    cursor: 'default',
    initialState: function () { return L.create(); },
    stuckMs: 240000,
    ambient: H.audio.roomTone(330, 0.01),
    hints: [
      { draw: function (c, w, h, t, col) {   // 달력과 화분
        c.fillStyle = col.ink; c.fillRect(8, 8, 24, 30); c.fillStyle = col.paper; c.fillRect(10, 14, 20, 22); c.fillStyle = col.ink; c.fillRect(14, 20, 12, 2); c.fillRect(14, 26, 12, 2);
        c.fillStyle = col.ink; c.beginPath(); c.moveTo(44, 40); c.lineTo(66, 40); c.lineTo(62, 56); c.lineTo(48, 56); c.closePath(); c.fill();
        c.fillRect(54, 22, 2, 18); c.fillRect(48, 24, 6, 2); c.fillRect(56, 20, 6, 2);
      } },
      { draw: function (c, w, h, t, col) {   // 브라우저 ← →
        H.glyph.browser(c, 4, 8, 68, 46, { ink: col.ink, fill: col.paper });
        var on = Math.floor(t * 2) % 2 === 0;
        c.fillStyle = on ? col.ink : col.paper; c.fillRect(6, 21, 12, 9);
        H.glyph.navButtons(c, 6, 20, { ink: on ? col.paper : col.ink });
      } },
      { draw: function (c, w, h, t, col) {   // 액자의 화살표를 누른다
        c.fillStyle = col.ink; c.fillRect(10, 10, 56, 40); c.fillStyle = col.paper; c.fillRect(13, 13, 50, 34);
        H.glyph.navButtons(c, 22, 24, { ink: col.ink });
        var k = (t % 1.2) / 1.2, px = 26 + Math.round(k * 4), py = 36 - Math.round(k * 6);
        c.fillStyle = col.ink; for (var i = 0; i < 8; i++) c.fillRect(px, py + i, Math.max(1, 6 - Math.abs(i - 4)), 1);
      } }
    ],
    fallback: function () {
      fbOn = true;
      if (R.framePic) { R.framePic.redraw(function (c, w, h) { drawFrame(c, w, h, true); }); R.framePic.mat.glow = 0.35; R.framePic.mat.mapGlow = true; }
    },
    build: build,
    enter: function (ctx) {
      // 들어오면 언제나 2006에서 시작(바꿔 놓은 것은 남는다)
      ctx.state = L.normalize(ctx.state); ctx.save();
      year = '2006';
      if (H.nav.sub !== '2006') H.nav.setSub('2006', { replace: true });
      apply('2006');
      holdItem();
      unWheel = H.on('handdrop', onHandDrop);
      if (!(window.history && history.pushState)) H.hint.unsupported('history');
      if (R.guest.visible && ctx.first) H.after(1.2, function () { if (H.nav.id === '304') snore(); });
    },
    onSub: function (sub, info) {
      var y = L.normYear(sub);
      if (y !== sub) { H.nav.setSub(y, { replace: true }); }
      if (y === year) return;
      travel(y, YI[y] < YI[year] ? -1 : 1);
    },
    update: function (dt, t) {
      if (!R.clock) return;
      // 시계: 평소엔 천천히(2026은 멈춤), 시대가 바뀔 땐 빨리 감기/되감기
      var rate = year === '2026' ? 0 : 0.02;
      if (R.spin) rate = R.spin * 28;
      R.mAng += rate * dt; R.hAng += rate * dt / 12;
      R.mh.rot[2] = -R.mAng; R.hh.rot[2] = -R.hAng;
      if (R.guest.visible && sleeping && !solving) { R.zT += dt; if (R.zT > 4.5) { R.zT = 0; puffZ(); } }
    },
    leave: function () {
      gen++;
      if (unWheel) { unWheel(); unWheel = null; }
      H.flash = 0;
    }
  });
})();
