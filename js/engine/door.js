// 문과 부품. 첫 화면의 문 = 마지막에 조립하는 문이라, 부품별로 따로 만들 수 있다.
// 원점: 문 구멍의 아래 가운데. 문은 +z를 본다. 부품 이름: frame, panel, knob, lock, bell, plate, lamp
(function () {
  'use strict';
  var D = H.door = {};
  var W = 0.96, HH = 2.06, T = 0.06;     // 구멍 너비·높이, 문짝 두께
  D.W = W; D.H = HH;
  D.PARTS = ['frame', 'panel', 'knob', 'lock', 'bell', 'plate', 'lamp'];

  var woodTex = null;
  function wood() {
    if (woodTex) return woodTex;
    var r = H.rng(77);
    woodTex = H.tex(H.canvas(32, 128, function (c, w, h) {
      c.fillStyle = '#fff'; c.fillRect(0, 0, w, h);
      // 나뭇결: 세로로 흔들리는 가는 줄
      for (var k = 0; k < 9; k++) {
        var x = r() * w, ph = r() * 6, amp = 0.6 + r() * 1.4, g = 105 + Math.floor(r() * 60);
        c.fillStyle = 'rgb(' + g + ',' + g + ',' + g + ')';
        for (var y = 0; y < h; y++) c.fillRect(Math.round(x + Math.sin(y * 0.07 + ph) * amp), y, 1, 1);
      }
      // 옹이 하나
      c.fillStyle = '#999'; c.beginPath(); c.ellipse(10 + r() * 12, 30 + r() * 70, 2, 4, 0, 0, 7); c.fill();
    }));
    return woodTex;
  }
  D.woodTexture = wood;

  // 문패 캔버스. lines: ['#403', '고대로'] 처럼 줄 목록
  D.plateCanvas = function (lines, o) {
    o = o || {};
    lines = Array.isArray(lines) ? lines : (lines ? [lines] : []);
    return H.canvas(o.w || 64, o.h || 28, function (c, w, h) {
      c.fillStyle = o.bg || '#fff'; c.fillRect(0, 0, w, h);
      c.fillStyle = o.ink || '#000'; c.fillRect(1, 1, w - 2, 1); c.fillRect(1, h - 2, w - 2, 1); c.fillRect(1, 1, 1, h - 2); c.fillRect(w - 2, 1, 1, h - 2);
      var lh = 13, y0 = Math.round((h - lines.length * lh) / 2) + 1;
      lines.forEach(function (l, i) { H.text(c, l, w / 2, y0 + i * lh, { color: o.ink || '#000', align: 'center', size: 12 }); });
    });
  };

  // ---------- 문패 글자판 ----------
  // "#403" 같은 호수 줄은 3x5 도트 숫자를 PU배로 그린다(글꼴 한 칸 = 텍셀 PU개). 텍셀 PU개짜리 획은 PU배까지 줄여 그려도
  // 최근접 표본에서 빠지지 않는다 → 방 끝 문(413·408)에서도 숫자가 읽힌다.
  // 다른 글자 줄(이름 등)은 Galmuri 12px을 NU배로 키워(글꼴 한 칸 = 텍셀 NU개) 그린다. 1배로는 문 앞에서도 한 칸이 화면 1도트 남짓이라
  // 획이 빠져 이름이 안 읽혔다(2026-12-16 서버 평가). 키우기 전에 글꼴의 회색 테두리를 잉크·바탕으로 갈라 디더 점이 안 생기게 한다
  var PU = 3, NU = 2, PLATE_K = 0.007;   // PLATE_K: 미터/텍셀 → 숫자 높이 5*PU*PLATE_K = 0.105m, 이름 줄 높이 12*NU*PLATE_K = 0.168m
  // 글자 줄 하나를 흑백 도트로(글꼴 12px 크기 그대로). 돌려주는 캔버스 = 잉크가 있는 행·열만 남긴 크기, 흰 바탕 검은 점. .adv = 글자 폭(12px)
  // 예전에는 12px로 (0,-1)에 그려 문턱으로 잘랐다. 이 글꼴은 윗획이 그린 y보다 0.875도트 위에서 시작해 윗줄이 캔버스 밖으로 잘렸고
  // ('가'의 ㄱ 윗획, '대'→'내', '로'→'도'. 2026-12-16 서버 평가), 1/8도트 어긋남 때문에 획 가장자리가 회색이라 문턱에 따라 빠질 수도 있었다.
  // 이제 서버 client.js bits와 같은 방법: 8배로 둘레에 여유를 두고 그려 8x8 칸마다 잉크 비율을 내고, 칸 어긋남(가로·세로 0~7) 중
  // 애매한 칸(0.15~0.85)이 가장 적은 것을 골라 절반 이상 찬 칸만 점으로 찍은 뒤, 잉크가 있는 행·열만 남긴다
  var bitsCache = {};
  function nameBits(str) {
    if (bitsCache[str]) return bitsCache[str];
    var K = 8, M = 2, mc = H.canvas(1, 1).getContext('2d'), adv = Math.max(1, Math.ceil(H.measure(mc, str, 12)));
    var BW = (adv + 2 * M) * K, BH = (12 + 2 * M) * K;   // 둘레 M도트 여유(윗획·아래 꼬리가 잘리지 않게)
    var big = H.canvas(BW, BH, function (c) { c.fillStyle = '#fff'; c.fillRect(0, 0, BW, BH); H.text(c, str, M * K, M * K, { color: '#000', size: 12 * K }); });
    var d = big.getContext('2d').getImageData(0, 0, BW, BH).data, cov = new Float32Array(BW * BH);
    for (var i = 0; i < cov.length; i++) cov[i] = 1 - d[i * 4] / 255;
    function cell(ox, oy, cx, cy) {
      var s = 0;
      for (var yy = 0; yy < K; yy++) { var row = (oy + cy * K + yy) * BW + ox + cx * K; for (var xx = 0; xx < K; xx++) s += cov[row + xx]; }
      return s / (K * K);
    }
    var best = null, cw = BW / K - 1, ch = BH / K - 1;   // 어긋남이 있어도 칸이 그림 안에 들도록 한 칸 덜
    for (var oy = 0; oy < K; oy++) for (var ox = 0; ox < K; ox++) {
      var amb = 0;
      for (var cy = 0; cy < ch && (!best || amb < best.amb); cy++) for (var cx = 0; cx < cw; cx++) { var v = cell(ox, oy, cx, cy); if (v > 0.15 && v < 0.85) amb++; }
      if (!best || amb < best.amb) best = { amb: amb, ox: ox, oy: oy };
    }
    var on = [], x0 = 1e9, x1 = -1, y0 = 1e9, y1 = -1;
    for (cy = 0; cy < ch; cy++) for (cx = 0; cx < cw; cx++) if (cell(best.ox, best.oy, cx, cy) >= 0.5) { on.push([cx, cy]); x0 = Math.min(x0, cx); x1 = Math.max(x1, cx); y0 = Math.min(y0, cy); y1 = Math.max(y1, cy); }
    if (!on.length) x0 = x1 = y0 = y1 = 0;
    var w = x1 - x0 + 1, h = y1 - y0 + 1;
    var cv = H.canvas(w, h, function (c) { c.fillStyle = '#fff'; c.fillRect(0, 0, w, h); c.fillStyle = '#000'; on.forEach(function (q) { c.fillRect(q[0] - x0, q[1] - y0, 1, 1); }); });
    cv.adv = adv;
    bitsCache[str] = cv;
    return cv;
  }
  var DIGITS = {
    '#': ['101', '111', '101', '111', '101'], '0': ['111', '101', '101', '101', '111'], '1': ['010', '110', '010', '010', '111'],
    '2': ['111', '001', '111', '100', '111'], '3': ['111', '001', '111', '001', '111'], '4': ['101', '101', '111', '001', '001'],
    '5': ['111', '100', '111', '001', '111'], '6': ['111', '100', '111', '101', '111'], '7': ['111', '001', '001', '001', '001'],
    '8': ['111', '101', '111', '101', '111'], '9': ['111', '101', '111', '001', '111']
  };
  function isNum(s) { return /^[#0-9]+$/.test(s); }
  function plateFace(lines) {
    var sz = lines.map(function (l) {
      l = String(l);
      if (isNum(l)) return { w: (l.length * 4 - 1) * PU, h: 5 * PU, num: true };
      var bits = l ? nameBits(l) : null;
      return { w: bits ? bits.adv * NU : 0, h: 12 * NU, num: false, bits: bits };   // 줄 상자 = 글자 폭 x 12도트(문패 크기는 예전과 같다)
    });
    var w = Math.max(40, Math.max.apply(null, sz.map(function (s) { return s.w; })) + 12);
    var h = 5 + sz.reduce(function (a, s) { return a + s.h; }, 0) + (sz.length - 1) * 3 + 5;
    return H.canvas(w, h, function (c) {
      c.fillStyle = '#fff'; c.fillRect(0, 0, w, h);
      c.fillStyle = '#000'; c.fillRect(1, 1, w - 2, 2); c.fillRect(1, h - 3, w - 2, 2); c.fillRect(1, 1, 2, h - 2); c.fillRect(w - 3, 1, 2, h - 2);
      var y = 5;
      lines.forEach(function (l, i) {
        l = String(l); var s = sz[i], x0 = Math.round((w - s.w) / 2);
        if (s.num) {
          for (var j = 0; j < l.length; j++) {
            var gl = DIGITS[l[j]];
            for (var r = 0; r < 5; r++) for (var q = 0; q < 3; q++) if (gl[r][q] === '1') c.fillRect(x0 + (j * 4 + q) * PU, y + r * PU, PU, PU);
          }
        } else if (s.bits) {   // 잉크를 줄 상자 가운데에
          var bw = s.bits.width * NU, bh = s.bits.height * NU;
          c.imageSmoothingEnabled = false; c.drawImage(s.bits, x0 + Math.round((s.w - bw) / 2), y + Math.round((s.h - bh) / 2), bw, bh);
        }
        y += s.h + 3;
      });
    });
  }

  // ---------- 부품 ----------
  var P = {};
  P.frame = function (o) {
    var g = H.group({ name: 'frame' }), a = o.frameAlbedo || 0.55;
    var post = 0.13, depth = 0.2;
    g.add(H.box(post, HH + post, depth, { name: 'jambL', pos: [-W / 2 - post / 2, (HH + post) / 2, 0], albedo: a, map: wood() }));
    g.add(H.box(post, HH + post, depth, { name: 'jambR', pos: [W / 2 + post / 2, (HH + post) / 2, 0], albedo: a, map: wood() }));
    g.add(H.box(W + post * 2 + 0.12, post + 0.02, depth + 0.04, { name: 'lintel', pos: [0, HH + post / 2 + 0.01, 0.01], albedo: a }));
    g.add(H.box(W + post * 2 + 0.2, 0.05, depth + 0.06, { name: 'cap', pos: [0, HH + post + 0.045, 0.02], albedo: a * 0.8 }));
    g.add(H.box(W, 0.03, depth, { name: 'sill', pos: [0, 0.015, 0], albedo: a * 0.8 }));
    return g;
  };
  // 문짝: 경첩(왼쪽)을 축으로 도는 그룹. 판자 4장 + 가로대
  P.panel = function (o) {
    var hinge = H.group({ name: 'panel', pos: [-W / 2 + 0.005, 0, -0.02] });
    var leaf = H.group({ name: 'leaf', pos: [W / 2 - 0.005, 0, 0] });
    var n = 4, pw = (W - 0.02) / n, a = o.panelAlbedo || 0.62, tex = wood();
    for (var i = 0; i < n; i++) {
      leaf.add(H.box(pw - 0.012, HH - 0.03, T, { name: 'plank' + i, pos: [-W / 2 + 0.01 + pw * (i + 0.5), HH / 2 + 0.01, 0], albedo: a * (0.92 + 0.08 * ((i * 7) % 3) / 2), map: tex }));
    }
    // 앞면 가로대 두 개와 빗장대
    [0.42, HH - 0.42].forEach(function (y, k) {
      leaf.add(H.box(W - 0.08, 0.13, 0.025, { name: 'rail' + k, pos: [0, y, T / 2 + 0.012], albedo: a * 0.85, map: tex }));
    });
    var dl = Math.hypot(W - 0.2, HH - 0.84 - 0.13);
    leaf.add(H.box(0.11, dl, 0.02, { name: 'brace', pos: [0, HH / 2, T / 2 + 0.01], rot: [0, 0, -Math.atan2(W - 0.2, HH - 0.97)], albedo: a * 0.8, map: tex }));
    // 경첩 쇠
    [0.32, HH - 0.32].forEach(function (y) { leaf.add(H.box(0.2, 0.05, 0.012, { pos: [-W / 2 + 0.11, y, T / 2 + 0.03], albedo: 0.25 })); });
    hinge.add(leaf);
    hinge.data.leaf = leaf;
    return hinge;
  };
  P.knob = function (o) {
    var g = H.group({ name: 'knob', pos: [W / 2 - 0.12, 1.0, T / 2 + 0.01] });
    g.add(H.cyl(0.045, 0.045, 0.012, 16, { rot: [Math.PI / 2, 0, 0], pos: [0, 0, 0.006], albedo: 0.5 }));
    g.add(H.cyl(0.014, 0.018, 0.05, 10, { rot: [Math.PI / 2, 0, 0], pos: [0, 0, 0.035], albedo: 0.55 }));
    var ball = H.sphere(0.04, 14, 10, { name: 'ball', pos: [0, 0, 0.075], scl: [1, 1, 0.85], albedo: 0.85, emissive: 0.05 });
    g.add(ball);
    return g;
  };
  P.lock = function (o) {
    var g = H.group({ name: 'lock', pos: [W / 2 - 0.12, 0.84, T / 2 + 0.01] });
    g.add(H.box(0.07, 0.13, 0.014, { pos: [0, 0, 0.007], albedo: 0.6 }));
    g.add(H.cyl(0.011, 0.011, 0.01, 10, { rot: [Math.PI / 2, 0, 0], pos: [0, 0.018, 0.016], albedo: 0.02, unlit: true }));
    g.add(H.box(0.008, 0.03, 0.01, { pos: [0, -0.004, 0.016], albedo: 0.02, unlit: true }));
    return g;
  };
  P.bell = function (o) {
    var g = H.group({ name: 'bell', pos: [W / 2 + 0.24, 1.12, 0.03] });
    g.add(H.box(0.08, 0.12, 0.03, { albedo: 0.6 }));
    g.add(H.cyl(0.022, 0.022, 0.025, 14, { name: 'button', rot: [Math.PI / 2, 0, 0], pos: [0, 0.012, 0.02], albedo: 0.9, emissive: 0.05 }));
    return g;
  };
  P.plate = function (o) {
    var g = H.group({ name: 'plate', pos: [0, 1.52, T / 2 + 0.02] });
    var lines = Array.isArray(o.plateText) ? o.plateText : (o.plateText ? [o.plateText] : ['']);
    var cv = plateFace(lines), k = PLATE_K;
    var face = H.box(cv.width * k + 0.02, cv.height * k + 0.0075, 0.014, { name: 'plateFace', albedo: o.plateAlbedo || 0.75 });
    // 글자판은 빛을 받지 않고 밝게(unlit): 바탕이 디더 점 없이 종이색이어야 획이 점에 섞이지 않는다(복도 천장 간판과 같은 방식)
    var front = H.plane(cv.width * k, cv.height * k, { name: 'plateText', pos: [0, 0, 0.0075], albedo: (o.plateAlbedo || 0.75) * 1.6, unlit: true });
    front.mat.map = H.tex(cv); front.mat.map.mip = false; front.data.canvas = cv;
    g.add(face); g.add(front);
    g.data.front = front;
    // 방문자 수(엔딩 뒤): 문패 바로 아래 넘김판(흰 숫자, 빛 없이 밝게). 예전 자리(-0.12)는 문패가 커진 뒤 문패 뒤에 가려져 안 보였다(2026-12-16).
    // 캔버스는 H.drawFlap으로 그려 두어, 방에서 같은 캔버스에 넘김을 다시 그릴 수 있다(첫 화면 엔딩의 0→1)
    if (o.visitors != null) {
      var VW = 20, VH = 24, vk = 0.0085;
      var vc = H.canvas(VW, VH, function (c) {
        if (H.drawFlap) H.drawFlap(c, 0, 0, VW, VH, o.visitors, o.visitors, 0, { ink: '#111', paper: '#fff' });
        else { c.fillStyle = '#111'; c.fillRect(0, 0, VW, VH); H.text(c, String(o.visitors), VW / 2, 6, { color: '#fff', align: 'center' }); }
      });
      var vy = -(cv.height * k / 2 + 0.03 + VH * vk / 2);
      g.add(H.box(VW * vk + 0.02, VH * vk + 0.02, 0.01, { pos: [0, vy, -0.002], albedo: 0.6 }));
      var vp = H.plane(VW * vk, VH * vk, { name: 'visitors', pos: [0, vy, 0.004], albedo: (o.plateAlbedo || 0.75) * 1.6, unlit: true });
      vp.mat.map = H.tex(vc); vp.mat.map.mip = false; vp.data.canvas = vc; g.add(vp);
    }
    return g;
  };
  P.lamp = function (o) {
    var g = H.group({ name: 'lamp', pos: [0, HH + 0.38, 0.12] });
    g.add(H.box(0.05, 0.05, 0.16, { pos: [0, 0.07, -0.08], albedo: 0.3 }));
    g.add(H.box(0.1, 0.16, 0.03, { pos: [0, 0.06, -0.16], albedo: 0.35 }));
    var shade = H.lathe([[0.03, 0.1], [0.06, 0.06], [0.12, -0.04], [0.125, -0.05]].map(function (p) { return p; }), 16, { name: 'shade', albedo: 0.45, twoSided: true });
    shade.pos = [0, 0, 0]; g.add(shade);
    var bulb = H.sphere(0.05, 12, 8, { name: 'bulb', pos: [0, -0.04, 0], albedo: 0.5 });
    g.add(bulb);
    g.data.bulb = bulb;
    D.setLamp(g, !!o.lampOn);
    return g;
  };
  D.setLamp = function (lampNode, on, k) {
    var b = lampNode.data.bulb || lampNode.find('bulb'); if (!b) return;
    k = k == null ? 1 : k;
    b.mat.glow = on ? 0.9 * k : 0; b.mat.emissive = on ? 0.8 * k : 0; b.mat.albedo = on ? 1 : 0.35;
  };

  // 부품 하나. 문 원점 기준 제자리에 놓인다
  D.part = function (name, o) { return P[name] ? P[name](o || {}) : null; };

  // 문 전체. o: { parts(목록), plateText, visitors, lampOn, leak(문틈 빛 0~1), note(쪽지), name, onClick, label }
  D.build = function (o) {
    o = o || {};
    var parts = o.parts || D.PARTS;
    var g = H.group({ name: o.name || 'door', pos: o.pos, rot: o.rot, onClick: o.onClick, onHover: o.onHover, hoverOutline: o.hoverOutline, label: o.label, pickable: !!o.onClick });
    var map = {};
    parts.forEach(function (n) {
      var p = P[n](o);
      if (!p) return;
      map[n] = p;
      // 손잡이·자물쇠·문패는 문짝에 붙는다(같이 열린다)
      if ((n === 'knob' || n === 'lock' || n === 'plate') && map.panel) {
        var leaf = map.panel.data.leaf;
        p.pos = [p.pos[0], p.pos[1], p.pos[2] + 0.02];
        leaf.add(p);
      } else g.add(p);
    });
    // 문짝이 나중에 오면 다시 붙인다
    ['knob', 'lock', 'plate'].forEach(function (n) { if (map[n] && map.panel && map[n].parent === g) { g.remove(map[n]); map.panel.data.leaf.add(map[n]); } });
    // 문틈 빛: 문짝 뒤 얇은 빛판
    var leak = H.group({ name: 'leak', pos: [0, 0, -0.06] });
    leak.add(H.plane(W - 0.02, 0.06, { name: 'leakB', pos: [0, 0.035, 0], albedo: 1, unlit: true, glow: 0, outline: false, castShadow: false }));
    leak.add(H.plane(0.03, HH, { name: 'leakS', pos: [W / 2 - 0.012, HH / 2, 0], albedo: 1, unlit: true, glow: 0, outline: false, castShadow: false }));
    leak.add(H.plane(0.025, HH, { name: 'leakL', pos: [-W / 2 + 0.01, HH / 2, 0], albedo: 1, unlit: true, glow: 0, outline: false, castShadow: false }));
    // 안쪽(열렸을 때 보이는 따뜻한 빛)
    var inside = H.plane(W + 0.1, HH + 0.1, { name: 'inside', pos: [0, HH / 2, -0.4], albedo: 0, unlit: true, outline: false, castShadow: false });
    leak.add(inside);
    g.add(leak);
    if (o.note) {
      var note = H.group({ name: 'note', pos: [0.18, 0.012, 0.08], rot: [0, 0.25, 0] });
      note.add(H.box(0.2, 0.008, 0.14, { albedo: 0.95, emissive: 0.15 }));
      note.add(H.box(0.2, 0.004, 0.003, { pos: [0, 0.006, 0], albedo: 0.4 }));
      g.add(note); map.note = note;
    }
    g.data.parts = map;
    g.data.setLeak = function (v) {
      leak.children.forEach(function (c) { if (c.name !== 'inside') { c.mat.glow = v; c.mat.albedo = v > 0 ? 1 : 0; } });
    };
    g.data.setLeak(o.leak || 0);
    g.data.inside = inside;
    return g;
  };

  // 손잡이 돌리기
  D.turnKnob = function (door, dur) {
    var k = door.data.parts.knob; if (!k) return Promise.resolve();
    H.sfx('click');
    return H.tween(k.rot, { 2: -1.1 }, dur || 0.25, { group: 'room' }).then(function () { return H.tween(k.rot, { 2: 0 }, 0.3, { group: 'room', delay: 0.4 }); });
  };
  // 열기(각도 라디안, 안쪽으로)
  D.open = function (door, angle, dur, o) {
    var p = door.data.parts.panel; if (!p) return Promise.resolve();
    o = o || {};
    if (o.sound !== false) H.sfx('creak', { dur: (dur || 1.2) * 1.1 });
    return H.tween(p.rot, { 1: angle == null ? 1.35 : angle }, dur || 1.2, { ease: o.ease || 'inOut', group: 'room' });
  };
  D.close = function (door, dur, slam) {
    var p = door.data.parts.panel; if (!p) return Promise.resolve();
    return H.tween(p.rot, { 1: 0 }, dur || 0.4, { ease: 'in', group: 'room' }).then(function () { if (slam !== false) H.sfx('slam'); });
  };
  // 덜컹(잠김). 0.015rad는 1배에서 거의 안 보였다(2026-12-16 서버 평가) → 0.05rad. 지금 각도(살짝 열린 문 등)를 기준으로 흔든다
  D.rattle = function (door) {
    var p = door.data.parts.panel; if (!p) return Promise.resolve();
    H.sfx('blocked');
    return H.wobble(p, 'rot', 1, 0.45, function (r) { return Math.sin(r * Math.PI * 7) * 0.05 * (1 - r); });
  };
})();
