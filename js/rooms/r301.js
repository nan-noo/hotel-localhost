// 301호 이사감 — 창문 옮기기(진짜 브라우저 창) + 주소창. 1004(이사감 씨 새집)도 여기서 등록한다.
// 창문을 누르면 작은 진짜 창(about:blank 팝업)이 열리고, 그 창의 화면 위 위치만큼 밤 도시가 보인다.
// 팝업이 막히거나 터치 기기거나 좌표가 안 변하면 화면 속 옛날식 창(제목줄 끌기)으로 같은 도시를 본다.
(function () {
  'use strict';
  var L = H.logic.r301;
  var PAL = { ink: '#0a0f1c', paper: '#b9c9ec', accent: '#ffe08a' };

  // ---------- 데이터 ----------
  var PX = 3;               // 도시 픽셀 하나 = 화면 3px
  var TRUCK_K = 2;          // 트럭 그림 배율(도시 픽셀 기준, 정수)
  var PARK_DX = 28;         // 도착한 트럭이 집 옆으로 비켜 서는 거리(도시 픽셀): 집 반폭 11 + 트럭 반폭 약 15(테 포함) + 2
  var SPEED = 80;           // TODO(design): 트럭 속도(화면 px/초). 1440x900 화면에서 약 40초 길
  var HONK_EVERY = 2.6;     // TODO(design): 안 보일 때 빵빵 간격(초)
  var POP_CHROME = { side: 8, top: 64 };   // 팝업 창틀 짐작(윈도우의 보이지 않는 테두리 약 8, 제목줄+주소줄 약 64). 도시 크기를 유리가 닿는 범위로 줄일 때만 쓴다
  // 길(화면 비율): 호텔 앞길 → 다리 → 시장 골목 → 달동네 언덕길 지그재그 → 꼭대기 새집
  var ROUTE = [[0.08, 0.90], [0.36, 0.90], [0.55, 0.90], [0.62, 0.90], [0.62, 0.74], [0.46, 0.74], [0.46, 0.62],
    [0.70, 0.62], [0.90, 0.52], [0.70, 0.42], [0.90, 0.32], [0.74, 0.22], [0.86, 0.15]];
  var BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map(function (v) { return (v + 0.5) / 16; });
  var MARK = '#ff0000';     // 강조색(빛나는 것) 표시용 빨강. 디더할 때 강조색으로 바뀐다

  var C = null;             // 지금 301 방 ctx
  var winPlane = null, winLights = null;

  function g(l) { var v = Math.round(H.clamp(l, 0, 1) * 255); return 'rgb(' + v + ',' + v + ',' + v + ')'; }
  function st301() { return C && C.id === '301' ? C.state : (H.game.roomState('301') || {}); }

  // ---------- 도시(2D, 같은 디더 그림체) ----------
  var worlds = {};
  function world(W, Hh) {
    W = Math.max(320, Math.round(W)); Hh = Math.max(240, Math.round(Hh));
    var key = W + 'x' + Hh + (H.fontReady ? 'f' : '');
    if (worlds[key]) return worlds[key];
    var wd = { W: W, H: Hh, cw: Math.ceil(W / PX), ch: Math.ceil(Hh / PX), route: L.buildRoute(ROUTE, W, Hh), s: {} };
    wd.U = function (u) { return Math.round(u * wd.cw); };
    wd.V = function (v) { return Math.round(v * wd.ch); };
    wd.layer = H.canvas(wd.cw, wd.ch, function (c) { drawLayer(c, wd); });
    worlds[key] = wd;
    return wd;
  }

  var starTile = null;
  function stars() {
    if (starTile) return starTile;
    var r = H.rng(7);
    starTile = H.canvas(128, 128, function (c) {
      for (var i = 0; i < 70; i++) { c.fillStyle = g(0.35 + r() * 0.6); c.fillRect(Math.floor(r() * 128), Math.floor(r() * 128), 1, 1); }
      c.fillStyle = g(1); [[20, 30], [90, 70], [60, 110]].forEach(function (p) { c.fillRect(p[0], p[1], 1, 1); c.fillStyle = g(0.5); c.fillRect(p[0] - 1, p[1], 3, 1); c.fillRect(p[0], p[1] - 1, 1, 3); c.fillStyle = g(1); c.fillRect(p[0], p[1], 1, 1); });
    });
    return starTile;
  }

  function nearRoute(wd, x, y, dist) {
    var p = wd.route.pts;
    for (var i = 1; i < p.length; i++) {
      var ax = p[i - 1][0] / PX, ay = p[i - 1][1] / PX, bx = p[i][0] / PX, by = p[i][1] / PX;
      var dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy || 1;
      var k = H.clamp(((x - ax) * dx + (y - ay) * dy) / l2, 0, 1);
      var ex = ax + dx * k - x, ey = ay + dy * k - y;
      if (ex * ex + ey * ey < dist * dist) return true;
    }
    return false;
  }
  function hillTop(wd, x) {   // 언덕 윗선(도시 픽셀)
    var u = x / wd.cw, pts = [[0.63, 0.60], [0.70, 0.55], [0.78, 0.30], [0.84, 0.13], [0.88, 0.11], [0.93, 0.15], [1.0, 0.24]];
    if (u < pts[0][0]) return wd.ch;
    for (var i = 1; i < pts.length; i++) if (u <= pts[i][0]) { var k = (u - pts[i - 1][0]) / (pts[i][0] - pts[i - 1][0]); return (pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * k) * wd.ch; }
    return pts[pts.length - 1][1] * wd.ch;
  }

  function drawLayer(c, wd) {
    var U = wd.U, V = wd.V, cw = wd.cw, ch = wd.ch, r = H.rng(301), x, y, i, k;
    function windows(x0, top, w, bottom, lit, acc) {
      for (var yy = top + 3; yy < bottom - 2; yy += 4) for (var xx = x0 + 2; xx < x0 + w - 2; xx += 3) {
        var q = r();
        if (q < lit) { c.fillStyle = g(1); c.fillRect(xx, yy, 1, 2); }
        else if (q < lit + acc) { c.fillStyle = MARK; c.fillRect(xx, yy, 1, 2); }
      }
    }
    // 건물: 어두운 몸통 + 달빛 받은 윗선·왼선 + 불 켜진 창
    function building(x0, w, top, bottom, lum) {
      c.fillStyle = g(lum); c.fillRect(x0, top, w, bottom - top);
      c.fillStyle = g(1); c.fillRect(x0, top, w, 1);
      c.fillStyle = g(0.55); c.fillRect(x0, top + 1, 1, bottom - top - 1);
      windows(x0, top, w, bottom, 0.22, 0.04);
      var q = r();
      if (q < 0.3) { c.fillStyle = g(0.06); c.fillRect(x0 + 2, top - 3, 3, 3); c.fillStyle = g(0.9); c.fillRect(x0 + 2, top - 4, 3, 1); }   // 물탱크
      else if (q < 0.5) { c.fillStyle = g(0.7); c.fillRect(x0 + w - 3, top - 6, 1, 6); c.fillStyle = MARK; c.fillRect(x0 + w - 3, top - 7, 1, 1); } // 안테나
    }
    // 강 건너 먼 동네
    for (x = U(0.355); x < U(0.56);) { var fw = 3 + Math.floor(r() * 6), fh = 3 + Math.floor(r() * 9); c.fillStyle = g(0.03); c.fillRect(x, V(0.885) - fh, fw, fh + 4); c.fillStyle = g(0.4); c.fillRect(x, V(0.885) - fh, fw, 1); if (r() < 0.5) { c.fillStyle = g(0.9); c.fillRect(x + 1, V(0.885) - fh + 2, 1, 1); } x += fw; }
    // 강과 물빛
    c.fillStyle = g(0.0); c.fillRect(U(0.36), V(0.905), U(0.55) - U(0.36), ch - V(0.905));
    for (i = 0; i < 40; i++) { c.fillStyle = g(0.6 + r() * 0.4); c.fillRect(U(0.37) + Math.floor(r() * (U(0.54) - U(0.37))), V(0.935) + Math.floor(r() * (ch - V(0.935))), 2 + Math.floor(r() * 5), 1); }
    // 시내 건물
    for (x = U(0.15); x < U(0.355);) { var w = 7 + Math.floor(r() * 10); building(x, w, V(0.44 + r() * 0.34), ch, 0.04 + r() * 0.04); x += w + (r() < 0.3 ? 1 : 0); }
    for (x = U(0.555); x < U(0.645);) { w = 6 + Math.floor(r() * 8); building(x, w, V(0.66 + r() * 0.14), ch, 0.04 + r() * 0.04); x += w; }
    for (x = U(0.44); x < U(0.64);) { w = 6 + Math.floor(r() * 8); building(x, w, V(0.42 + r() * 0.14), V(0.75), 0.04 + r() * 0.04); x += w; }
    // 빨래 옥상
    wd.s.laundry = [U(0.50), V(0.42) - 2];
    c.fillStyle = g(0.05); c.fillRect(U(0.48), V(0.42), U(0.535) - U(0.48), V(0.75) - V(0.42));
    c.fillStyle = g(1); c.fillRect(U(0.48), V(0.42), U(0.535) - U(0.48), 1);
    windows(U(0.48), V(0.42), U(0.535) - U(0.48), V(0.75), 0.25, 0.03);
    c.fillStyle = g(0.8); c.fillRect(U(0.485), V(0.42) - 8, 1, 8); c.fillRect(U(0.53), V(0.42) - 8, 1, 8);
    // 춤추는 창문 건물
    wd.s.dancer = [U(0.19) + 3, V(0.70)];
    c.fillStyle = g(0.05); c.fillRect(U(0.19), V(0.62), 12, ch - V(0.62));
    c.fillStyle = g(1); c.fillRect(U(0.19), V(0.62), 12, 1);
    // 전광판 건물과 전광판 "따뜻한 차 #418"
    var bx = U(0.235), by = V(0.52);
    c.fillStyle = g(0.05); c.fillRect(bx, by, 20, ch - by); c.fillStyle = g(1); c.fillRect(bx, by, 20, 1);
    windows(bx, by, 20, ch, 0.18, 0.02);
    var bw = 66, bh = 30, bl = bx + 10 - bw / 2, bt = by - bh - 6;
    c.fillStyle = g(0.7); c.fillRect(bl + 8, bt + bh, 1, 6); c.fillRect(bl + bw - 9, bt + bh, 1, 6);
    c.fillStyle = g(0.0); c.fillRect(bl, bt, bw, bh); c.fillStyle = g(0.8); c.fillRect(bl, bt, bw, 1); c.fillRect(bl, bt + bh - 1, bw, 1); c.fillRect(bl, bt, 1, bh); c.fillRect(bl + bw - 1, bt, 1, bh);
    textCrisp(c, '따뜻한 차', bl + bw / 2, bt + 2);
    textCrisp(c, '#418', bl + bw / 2, bt + 15);
    wd.s.board = [bl, bt, bw, bh];
    // 호텔(출발점)
    var hx = U(0.01), hw = Math.max(30, U(0.13)), ht = V(0.36);
    c.fillStyle = g(0.1); c.fillRect(hx, ht, hw, ch - ht);
    c.fillStyle = g(1); c.fillRect(hx, ht, hw, 1); c.fillRect(hx + hw - 1, ht, 1, ch - ht);
    c.fillStyle = g(0.6); c.fillRect(hx, ht, 1, ch - ht);
    c.fillStyle = g(0.9); c.fillRect(hx - 1, ht - 2, hw + 2, 1);
    textCrisp(c, '호텔', hx + hw / 2, ht - 15);
    var floors = [];
    for (y = V(0.885) - 6; y > ht + 4; y -= 5) {
      floors.push(y);
      for (x = hx + 3; x < hx + hw - 3; x += 4) { c.fillStyle = r() < 0.3 ? g(1) : g(0.25); c.fillRect(x, y, 2, 3); }
    }
    var f3 = floors[2] || floors[0];
    wd.s.hotel = [hx + 3 + 8 + 1, f3 + 1];             // 3층 창(301호): 지금 이 방이라 불이 꺼져 있다
    c.fillStyle = g(0.0); c.fillRect(hx + 3 + 8, f3, 2, 3);
    c.fillStyle = g(1); c.fillRect(hx + hw / 2 - 6, V(0.885) - 4, 12, 1); c.fillStyle = MARK; c.fillRect(hx + hw / 2 - 1, V(0.885) - 3, 2, 2);
    // 언덕(달동네)
    c.fillStyle = g(0.02);
    for (x = U(0.62); x < cw; x++) { var top = Math.round(hillTop(wd, x)); c.fillRect(x, top, 1, ch - top); }
    c.fillStyle = g(0.85);
    for (x = U(0.63); x < cw; x++) c.fillRect(x, Math.round(hillTop(wd, x)), 1, 1);
    // 언덕 집들
    var homeX = U(0.86), homeY = V(0.15);
    wd.s.home = [homeX, homeY];
    var catHouse = [U(0.955), V(0.40)];
    var houses = [catHouse];
    for (i = 0; i < 300 && houses.length < 46; i++) {
      x = U(0.64) + Math.floor(r() * (cw - U(0.64) - 6)); y = Math.floor(hillTop(wd, x) + 6 + r() * (V(0.66) - hillTop(wd, x)));
      if (y > ch - 4 || y < hillTop(wd, x) + 5) continue;
      if (nearRoute(wd, x + 3, y - 2, 6) || Math.abs(x - homeX) < 18 && Math.abs(y - homeY) < 16) continue;
      if (houses.some(function (h) { return Math.abs(h[0] - x) < 9 && Math.abs(h[1] - y) < 7; })) continue;
      houses.push([x, y]);
    }
    houses.sort(function (a, b) { return a[1] - b[1]; });
    houses.forEach(function (h) {
      var w2 = 6 + Math.floor(r() * 3), h2 = 4 + Math.floor(r() * 2);
      c.fillStyle = g(0.02); c.fillRect(h[0] - 1, h[1] - h2 - 3, w2 + 2, h2 + 3);
      c.fillStyle = g(0.5); c.fillRect(h[0], h[1] - h2, 1, h2);
      c.fillStyle = g(0.95); for (var kk = 0; kk < 3; kk++) { c.fillRect(h[0] - 1 + kk, h[1] - h2 - 1 - kk, 1, 1); c.fillRect(h[0] + w2 - kk, h[1] - h2 - 1 - kk, 1, 1); }
      c.fillRect(h[0] + 2, h[1] - h2 - 3, w2 - 4, 1);
      var q = r();
      if (q < 0.45) { c.fillStyle = g(1); c.fillRect(h[0] + 2, h[1] - h2 + 1, 2, 2); }
      else if (q < 0.55) { c.fillStyle = MARK; c.fillRect(h[0] + 2, h[1] - h2 + 1, 2, 2); }
      if (h === catHouse) wd.s.cat = [h[0] + Math.floor(w2 / 2), h[1] - h2 - 3];   // 고양이가 앉는 용마루 가운데
    });
    // 길
    var p = wd.route.pts.map(function (q) { return [Math.round(q[0] / PX), Math.round(q[1] / PX)]; });
    for (i = 1; i < p.length; i++) {
      var a = p[i - 1], b = p[i];
      if (a[1] === b[1]) {
        var x0 = Math.min(a[0], b[0]), x1 = Math.max(a[0], b[0]);
        c.fillStyle = g(0.28); c.fillRect(x0 - 1, a[1], x1 - x0 + 3, 3);
        c.fillStyle = g(1); c.fillRect(x0 - 1, a[1], x1 - x0 + 3, 1);
        c.fillStyle = g(0.0); for (x = x0; x < x1; x += 4) c.fillRect(x, a[1] + 1, 2, 1);
        for (x = x0 + 6; x < x1 - 2; x += 18) { c.fillStyle = g(0.8); c.fillRect(x, a[1] - 6, 1, 6); c.fillRect(x, a[1] - 6, 2, 1); c.fillStyle = MARK; c.fillRect(x + 1, a[1] - 5, 1, 1); }
      } else if (a[0] === b[0]) {
        var y0 = Math.min(a[1], b[1]), y1 = Math.max(a[1], b[1]);
        c.fillStyle = g(0.05); c.fillRect(a[0] - 2, y0, 5, y1 - y0 + 3);
        c.fillStyle = g(0.9); for (y = y0; y < y1 + 2; y += 2) c.fillRect(a[0] - 2, y, 5, 1);
      } else {
        c.strokeStyle = g(0.25); c.lineWidth = 3; c.beginPath(); c.moveTo(a[0], a[1] + 1); c.lineTo(b[0], b[1] + 1); c.stroke();
        c.strokeStyle = g(1); c.lineWidth = 1; c.beginPath(); c.moveTo(a[0], a[1] + 0.5); c.lineTo(b[0], b[1] + 0.5); c.stroke();
      }
    }
    // 다리
    var b0 = U(0.36), b1 = U(0.55), dy = V(0.90);
    c.strokeStyle = g(0.9); c.lineWidth = 1; c.beginPath(); c.moveTo(b0, dy + 3);
    c.quadraticCurveTo((b0 + b1) / 2, dy + 26, b1, dy + 3); c.stroke();
    c.fillStyle = g(0.5); for (x = b0 + 3; x < b1; x += 6) { var ah = Math.round(1 + 11 * (1 - Math.pow((x - (b0 + b1) / 2) / ((b1 - b0) / 2), 2))); c.fillRect(x, dy + 3, 1, Math.max(1, ah)); }
    c.fillStyle = g(0.9); c.fillRect(b0, dy - 3, b1 - b0, 1); for (x = b0; x <= b1; x += 3) c.fillRect(x, dy - 3, 1, 3);
    wd.s.river = [U(0.375), U(0.535), V(0.955)];
    // 시장 골목 차양
    var mY = V(0.74);
    for (x = U(0.465); x < U(0.615); x += 9) {
      c.fillStyle = g(0.04); c.fillRect(x, mY + 3, 8, 7);
      for (k = 0; k < 8; k++) { c.fillStyle = k % 2 ? g(1) : g(0.15); c.fillRect(x + k, mY + 3, 1, 3); }
      c.fillStyle = g(1); c.fillRect(x + 2, mY + 8, 1, 1); c.fillStyle = MARK; c.fillRect(x + 5, mY + 8, 1, 1);
    }
    wd.s.market = [U(0.465), U(0.615), mY - 4];
    // 새집 자리(불은 움직이는 쪽에서)
    c.fillStyle = g(0.06); c.fillRect(homeX - 11, homeY - 13, 22, 13);
    c.fillStyle = g(0.6); c.fillRect(homeX - 11, homeY - 13, 1, 13);
    c.fillStyle = g(1); for (k = 0; k < 7; k++) { c.fillRect(homeX - 13 + k * 2, homeY - 14 - k, 2, 1); c.fillRect(homeX + 11 - k * 2, homeY - 14 - k, 2, 1); }
    c.fillStyle = g(0.0); c.fillRect(homeX - 2, homeY - 7, 4, 7);
    c.fillStyle = g(0.3); c.fillRect(homeX - 8, homeY - 10, 4, 3); c.fillRect(homeX + 4, homeY - 10, 4, 3);
    c.fillStyle = g(0.7); c.fillRect(homeX - 22, homeY - 12, 1, 12);
  }
  // 픽셀 글자를 번지지 않게(반투명 가장자리 없이) 강조색으로
  function textCrisp(c, str, x, y) {
    var tw = Math.ceil(H.measure(c, str, 12)) + 4, tmp = H.canvas(tw, 16, function (t) { H.text(t, str, tw / 2, 1, { color: '#fff', align: 'center', size: 12 }); });
    var d = tmp.getContext('2d').getImageData(0, 0, tw, 16).data;
    c.fillStyle = MARK;
    for (var j = 0; j < 16; j++) for (var i = 0; i < tw; i++) if (d[(j * tw + i) * 4 + 3] > 110) c.fillRect(Math.round(x - tw / 2) + i, y - 1 + j, 1, 1);
  }

  // 1004 문패(작은 그림)
  var plateCv = null;
  function plate() {
    if (plateCv && plateCv._f === H.fontReady) return plateCv;
    plateCv = H.canvas(40, 16, function (c) {
      c.fillStyle = g(0); c.fillRect(0, 0, 40, 16); c.fillStyle = MARK; c.fillRect(0, 0, 40, 1); c.fillRect(0, 15, 40, 1); c.fillRect(0, 0, 1, 16); c.fillRect(39, 0, 1, 16);
      textCrisp(c, '#1004', 20, 2);
    });
    plateCv._f = H.fontReady;
    return plateCv;
  }

  // ---------- 움직이는 것들 ----------
  var dyn = { t: 0, catJump: -9, ufoZip: -99, boatBlink: -9, boardFlick: -9, gust: -9, dance: -9, moonWink: -9, hotelBlink: -9, honkT: -9, lightT: -1, shoot: null, nextShoot: 6 };

  // 고양이 모양(도시 픽셀, B 몸·E 눈). 꼬리는 따로(밝은 선), 3가지 자세
  var CAT = ['B...B', 'BB.BB', 'BBBBB', 'BEBEB', 'BBBBB', '.BBB.', 'BBBBB', 'BBBBBB', 'BBBBBB', 'BBBBBBB'];
  var CAT_TAIL = [[[8, 9], [9, 8], [9, 7], [9, 6], [8, 5]], [[8, 9], [9, 8], [10, 7], [10, 6], [10, 5]], [[8, 9], [9, 8], [10, 7], [10, 6], [9, 5]]];   // 몸 테두리와 한 칸 떨어진 밝은 꼬리
  var catCells = null;
  function catRim() {
    if (catCells) return catCells;
    var body = [], eyes = [], rim = [], H2 = CAT.length;
    function at(x, y) { return y >= 0 && y < H2 && x >= 0 && CAT[y].charAt(x) !== '' && CAT[y].charAt(x) !== '.'; }
    for (var y = -1; y < H2; y++) for (var x = -1; x <= 7; x++) {
      var ch = y >= 0 ? CAT[y].charAt(x) : '';
      if (ch === 'B' || ch === 'E') { body.push([x, y]); if (ch === 'E') eyes.push([x, y]); }
      else if (at(x - 1, y) || at(x + 1, y) || at(x, y - 1) || at(x, y + 1)) rim.push([x, y]);   // 발밑(아래)은 지붕이라 테두리 없음
    }
    catCells = { body: body, eyes: eyes, rim: rim };
    return catCells;
  }

  function drawTruck(c, wd, t) {
    var s = st301(), r = wd.route, p = L.at(r, (s.f || 0) * r.len);
    var x = p.x / PX, y = p.y / PX - 0.5;
    var face = p.dx < -0.01 ? -1 : p.dx > 0.01 ? 1 : (dyn.face || 1);
    dyn.face = face;
    var ang = Math.abs(p.dx) > 0.01 ? Math.atan2(p.dy, p.dx * face) * face : 0;
    // 도착하면 0.6초 동안 집 오른쪽 옆으로 비켜 서서 평평하게 선다: 커진 트럭이 집 불·문·#1004 문패를 가리지 않게
    if (s.arrived) { var park = H.clamp((dyn.lightT < 0 ? 9 : dyn.lightT) / 0.6, 0, 1); x += park * PARK_DX * face; ang *= 1 - park; }
    var moving = dyn.moving && !s.arrived;
    // 2배로 그린다(도시 픽셀 약 32x30 = 화면 약 96x90px, 테 포함). 1배는 화면 약 20px라 쫓을 것이 안 보였다(2026-12-16 평가)
    c.save(); c.translate(Math.round(x), Math.round(y)); c.rotate(ang); c.scale(face * TRUCK_K, TRUCK_K);
    if (moving || s.arrived && dyn.lightT >= 0 && dyn.lightT < 2) {   // 전조등 빛
      c.globalCompositeOperation = 'lighter';
      for (var i = 0; i < 22; i++) { c.fillStyle = 'rgba(255,255,255,' + (0.16 * (1 - i / 22)) + ')'; c.fillRect(8 + i, -6 - i * 0.18, 1, 2 + i * 0.36); }
      c.globalCompositeOperation = 'source-over';
    }
    // 바깥 검토(2026-12-16): 2배로도 '파란 덩어리'로 보였다 → 둘레에 검은 테(밝은 길·문패 위에서도 떨어져 보이게).
    // 평가 2회차(2026-12-16): 불 켜진 창이 빽빽한 도시 무늬에 섞여 놓쳤다 → 테를 두 겹으로, 짐칸을 강조색(노란 이삿짐 트럭)으로,
    // 달릴 때는 뒤로 배기 연기·속도 줄(가는 방향). 2회차 바깥 검토: '노란 네모 두 덩어리'로 보였다 →
    // 짐칸은 한 덩어리, 운전석은 짐칸보다 낮고 비스듬한 앞창이 있는 앞머리, 바퀴 둘은 밝은 테 + 검은 속의 둥근 바퀴
    function cab(ox, oy) { c.fillRect(2 + ox, -9 + oy, 4, 1); c.fillRect(2 + ox, -8 + oy, 5, 1); c.fillRect(2 + ox, -7 + oy, 6, 3); }
    function wheel(cx, ox, oy, fill) { for (var wy = -2; wy <= 2; wy++) for (var wx = -2; wx <= 2; wx++) { var d2 = wx * wx + wy * wy; if (d2 <= 5 && fill(d2)) c.fillRect(cx + wx + ox, -2 + wy + oy, 1, 1); } }
    var WHEELS = [-6, 4];
    function solid(ox, oy) {   // 트럭 실루엣(테 두르기용): 짐칸·운전석·차대·바퀴
      c.fillRect(-9 + ox, -13 + oy, 10, 9); cab(ox, oy); c.fillRect(-9 + ox, -4 + oy, 17, 1);
      WHEELS.forEach(function (wx) { wheel(wx, ox, oy, function () { return true; }); });
    }
    c.fillStyle = g(0.0);
    for (var ox = -2; ox <= 2; ox++) for (var oy = -2; oy <= 2; oy++) if (Math.abs(ox) + Math.abs(oy) <= 3 && (ox || oy)) solid(ox, oy);
    solid(0, 0);
    if (moving) {
      var ph = (t * 6) % 1;
      for (var q = 0; q < 3; q++) {                                         // 배기 연기: 뒤로 흘러가며 작아진다
        var age = (q + ph) / 3, px = Math.round(-12 - age * 9), py = Math.round(-4 - age * 4), sz = age < 0.5 ? 2 : 1;
        c.fillStyle = g(0.0); c.fillRect(px - 1, py - 1, sz + 2, sz + 2); c.fillStyle = g(0.8 - age * 0.3); c.fillRect(px, py, sz, sz);
      }
      c.fillStyle = g(0.75);                                                // 속도 줄
      for (var sl = 0; sl < 3; sl++) { var sx0 = Math.round(-16 - sl * 2 - ((t * 20 + sl * 3) % 5)); c.fillRect(sx0, -12 + sl * 3, 3, 1); }
    }
    c.fillStyle = MARK; c.fillRect(-8, -12, 8, 7);                           // 짐칸: 검은 테 안의 노란 한 덩어리
    c.fillStyle = g(0.85); cab(0, 0);                                         // 운전석(짐칸보다 낮고 앞이 비스듬)
    c.fillStyle = g(0.08); c.fillRect(3, -8, 2, 2);                           // 옆 창
    c.fillStyle = g(0.0); c.fillRect(2, -5, 6, 1);                            // 운전석 아랫선
    c.fillStyle = g(1); c.fillRect(7, -6, 1, 1);                              // 전조등
    var spin = moving && Math.floor(t * 10) % 2;
    WHEELS.forEach(function (wx) {
      c.fillStyle = g(1); wheel(wx, 0, 0, function (d2) { return d2 >= 4; });              // 밝은 테
      c.fillStyle = g(0.0); wheel(wx, 0, 0, function (d2) { return d2 <= 2; });            // 검은 속
      c.fillStyle = g(0.7); c.fillRect(wx + (spin ? -1 : 1), spin ? -3 : -1, 1, 1);        // 굴러가는 표시
    });
    if (!moving && !s.arrived && Math.floor(t * 2.4) % 2 === 0) {        // 비상등
      c.fillStyle = MARK; c.fillRect(7, -6, 1, 2); c.fillRect(-10, -6, 1, 2);
      c.globalCompositeOperation = 'lighter'; c.fillStyle = 'rgba(200,0,0,0.5)'; c.fillRect(6, -8, 4, 5); c.fillRect(-12, -8, 4, 5); c.globalCompositeOperation = 'source-over';
    }
    c.restore();
    return { x: x, y: y };
  }

  function drawDyn(c, wd, t) {
    var s = wd.s, i, k;
    // UFO
    var ux = wd.U(0.30) + Math.sin(t * 0.13) * wd.U(0.14), uy = wd.V(0.13) + Math.sin(t * 0.7) * 3;
    var zt = t - dyn.ufoZip;
    if (zt >= 0 && zt < 8) ux += zt < 4 ? zt * zt * 30 : (8 - zt) * (8 - zt) * 30;
    s.ufo = [ux, uy];
    if ((t % 14) < 3 && (zt < 0 || zt > 8)) {
      c.globalCompositeOperation = 'lighter'; c.fillStyle = 'rgba(255,255,255,0.13)';
      for (i = 0; i < 26; i++) c.fillRect(Math.round(ux - 3 - i * 0.25), Math.round(uy + 2 + i), Math.round(6 + i * 0.5), 1);
      c.globalCompositeOperation = 'source-over';
    }
    c.fillStyle = g(0.35); c.fillRect(ux - 3, uy - 3, 6, 2); c.fillStyle = g(0.7); c.fillRect(ux - 6, uy - 1, 12, 2); c.fillStyle = g(0.45); c.fillRect(ux - 4, uy + 1, 8, 1);
    for (i = 0; i < 4; i++) if ((Math.floor(t * 6) + i) % 4 === 0) { c.fillStyle = MARK; c.fillRect(ux - 5 + i * 3, uy, 1, 1); }
    // 별똥별
    if (t > dyn.nextShoot && !dyn.shoot) { var rr = H.rng(Math.floor(t)); dyn.shoot = { x: rr() * wd.cw, y: rr() * wd.ch * 0.3, t0: t }; }
    if (dyn.shoot) {
      var st = t - dyn.shoot.t0;
      if (st > 0.9) { dyn.shoot = null; dyn.nextShoot = t + 5 + (t * 7.3) % 6; }
      else for (i = 0; i < 9; i++) { c.fillStyle = g(1 - i / 9); c.fillRect(Math.round(dyn.shoot.x + st * 90 - i * 2), Math.round(dyn.shoot.y + st * 40 - i), 1, 1); }
    }
    // 옥상 빨래
    var lx = s.laundry[0], ly = s.laundry[1] - 5, gust = Math.max(0, 1 - (t - dyn.gust) / 2);
    c.fillStyle = g(0.5); c.fillRect(lx - 4, ly, Math.round(s.laundry[0] * 0 + 22), 1);
    [[0, 3, 3], [5, 2, 5], [9, 3, 3], [14, 2, 2], [17, 3, 4]].forEach(function (q, j) {
      var sw = Math.round(Math.sin(t * 3 + j) * (0.6 + gust * 2.5));
      c.fillStyle = g(j % 2 ? 0.95 : 0.75); c.fillRect(lx - 3 + q[0] + sw, ly + 1, q[1], q[2]);
    });
    // 춤추는 창문
    var dx0 = s.dancer[0], dy0 = s.dancer[1], fast = t - dyn.dance < 3;
    c.fillStyle = fast && Math.floor(t * 8) % 2 ? MARK : g(0.92); c.fillRect(dx0 - 1, dy0, 7, 8);
    var fr = Math.floor(t * (fast ? 6 : 2.5)) % 4;
    c.fillStyle = g(0.02);
    c.fillRect(dx0 + 2, dy0 + 2, 1, 1); c.fillRect(dx0 + 2, dy0 + 3, 1, 3);
    c.fillRect(fr % 2 ? dx0 + 1 : dx0 + 3, dy0 + 6, 1, 2); c.fillRect(fr % 2 ? dx0 + 3 : dx0 + 1, dy0 + 6, 1, 1);
    if (fr === 0) { c.fillRect(dx0, dy0 + 1, 2, 1); c.fillRect(dx0 + 3, dy0 + 1, 2, 1); }
    else if (fr === 1) { c.fillRect(dx0, dy0 + 3, 2, 1); c.fillRect(dx0 + 3, dy0 + 1, 2, 1); }
    else if (fr === 2) { c.fillRect(dx0, dy0 + 1, 2, 1); c.fillRect(dx0 + 3, dy0 + 3, 2, 1); }
    else { c.fillRect(dx0 + 1, dy0, 1, 2); c.fillRect(dx0 + 3, dy0, 1, 2); }
    // 전광판 깜빡임
    var b = s.board, ft = t - dyn.boardFlick;
    if ((ft >= 0 && ft < 1 && Math.floor(ft * 14) % 2) || (t % 7 > 6.85)) { c.fillStyle = g(0.04); c.fillRect(b[0] + 2, b[1] + 2, b[2] - 4, b[3] - 4); }
    else if ((t % 5) > 4.8) { c.fillStyle = g(0.04); c.fillRect(b[0] + 2, b[1] + 2, 12, 12); }
    // 시장 등불(흔들림)
    var m = s.market;
    c.fillStyle = g(0.3); c.fillRect(m[0], m[2] - 2, m[1] - m[0], 1);
    for (k = m[0] + 3; k < m[1]; k += 7) {
      var sx = Math.round(Math.sin(t * 1.7 + k) * 0.8);
      c.fillStyle = g(0.3); c.fillRect(k, m[2] - 1, 1, 1);
      c.fillStyle = MARK; c.fillRect(k - 1 + sx, m[2], 2, 2);
    }
    // 강 위 배
    var rv = s.river, bxp = rv[0] + (rv[1] - rv[0]) * (0.5 + 0.5 * Math.sin(t * 0.08)), byp = rv[2];
    s.boat = [bxp, byp];
    c.fillStyle = g(0.45); c.fillRect(bxp - 4, byp, 9, 1); c.fillRect(bxp - 3, byp + 1, 7, 1);
    c.fillStyle = g(0.3); c.fillRect(bxp, byp - 4, 1, 4);
    c.fillStyle = (t - dyn.boatBlink < 1.5 ? Math.floor(t * 8) % 2 : 1) ? MARK : g(0.1); c.fillRect(bxp + 1, byp - 4, 1, 1);
    c.fillStyle = g(0.25); c.fillRect(bxp - 8 - Math.round(t * 2) % 3, byp + 2, 3, 1);
    // 지붕 고양이: 용마루에 앉아 이쪽을 보는 검은 고양이. 달빛 테두리로 귀·몸 윤곽, 빛나는 눈, 꼬리 살랑
    var jt = t - dyn.catJump, jy = jt >= 0 && jt < 0.6 ? Math.round(Math.sin(jt / 0.6 * Math.PI) * 6) : 0;
    var ox = s.cat[0] - 2, oy = s.cat[1] - CAT.length - jy, cr = catRim();
    c.fillStyle = g(1); cr.rim.forEach(function (q) { c.fillRect(ox + q[0], oy + q[1], 1, 1); });
    CAT_TAIL[[0, 1, 0, 2][Math.floor(t * 1.5) % 4]].forEach(function (q) { c.fillRect(ox + q[0], oy + q[1], 1, 1); });
    c.fillStyle = g(0.0); cr.body.forEach(function (q) { c.fillRect(ox + q[0], oy + q[1], 1, 1); });
    if (Math.floor(t * 0.5) % 6 !== 0 || jt < 1) { c.fillStyle = MARK; cr.eyes.forEach(function (q) { c.fillRect(ox + q[0], oy + q[1], 1, 1); }); }
    // 호텔 301호 창
    if (t - dyn.hotelBlink < 1.2 && Math.floor(t * 6) % 2) { c.fillStyle = MARK; c.fillRect(s.hotel[0] - 1, s.hotel[1] - 1, 2, 3); }
    // 새집 불
    var hs = s.home, sv = st301();
    // 문패 #1004: 집 왼쪽 위. 도시가 낮아(작은 화면) 위가 잘리면 그만큼 내리고 집과 안 겹치게 왼쪽으로
    var pd = Math.max(0, 1 - (hs[1] - 30)), ppx = hs[0] - 42 - pd, ppy = hs[1] - 30 + pd;
    if (sv.arrived) {
      var lt = dyn.lightT < 0 ? 9 : dyn.lightT;
      c.fillStyle = MARK;
      if (lt > 0.3) c.fillRect(hs[0] - 8, hs[1] - 10, 4, 3);
      if (lt > 0.7) c.fillRect(hs[0] + 4, hs[1] - 10, 4, 3);
      if (lt > 1.1) { c.fillStyle = g(0.9); c.fillRect(hs[0] - 2, hs[1] - 7, 4, 7); c.fillStyle = MARK; c.fillRect(hs[0] - 1, hs[1] - 9, 2, 1); }
      if (lt > 1.6) c.drawImage(plate(), ppx, ppy);
      if (lt > 1.6 && hs[1] - ppy - 16 > 0) { c.fillStyle = g(0.7); c.fillRect(ppx + 20, ppy + 16, 1, hs[1] - ppy - 16); }
      if (lt > 0.3) {   // 집 둘레 불빛
        c.globalCompositeOperation = 'lighter';
        for (var hr = 22; hr > 0; hr -= 3) { c.fillStyle = 'rgba(120,0,0,' + (0.05 + (22 - hr) * 0.004) + ')'; c.beginPath(); c.arc(hs[0], hs[1] - 8, hr, 0, 7); c.fill(); }
        c.globalCompositeOperation = 'source-over';
      }
    } else {
      c.fillStyle = g(0.25); c.fillRect(ppx, ppy, 40, 1); c.fillRect(ppx, ppy + 15, 40, 1);
    }
    return drawTruck(c, wd, t);
  }

  // ---------- 그리기(디더) ----------
  var frameCv = null;
  var palRGB = null;
  function pal() {
    if (palRGB) return palRGB;
    var f = function (h) { h = h.replace('#', ''); return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)]; };
    palRGB = { ink: f(PAL.ink), paper: f(PAL.paper), accent: f(PAL.accent) };
    return palRGB;
  }
  // wd: 세계, v: 보이는 곳(세계 안 화면 px), target: 보여 줄 캔버스(팝업 또는 화면 속 창)
  function render(wd, v, target, t) {
    var ox = Math.floor(v.x / PX), oy = Math.floor(v.y / PX);
    var fw = Math.ceil(v.w / PX) + 2, fh = Math.ceil(v.h / PX) + 2;
    if (!frameCv) frameCv = document.createElement('canvas');
    if (frameCv.width !== fw || frameCv.height !== fh) { frameCv.width = fw; frameCv.height = fh; }
    var c = frameCv.getContext('2d', { willReadFrequently: true });
    c.globalCompositeOperation = 'source-over';
    c.fillStyle = '#000'; c.fillRect(0, 0, fw, fh);
    // 별(먼 것이라 천천히 지나간다)
    var sx = -(((Math.floor(ox * 0.6) % 128) + 128) % 128), sy = -(((Math.floor(oy * 0.6) % 128) + 128) % 128);
    for (var yy = sy; yy < fh; yy += 128) for (var xx = sx; xx < fw; xx += 128) c.drawImage(stars(), xx, yy);
    // 달은 창을 따라온다(달리는 차에서 보는 달처럼)
    var mx = Math.round(fw * 0.8), my = 9, wink = t - dyn.moonWink < 1.2;
    c.fillStyle = g(0.92); c.beginPath(); c.arc(mx, my, 6, 0, 7); c.fill();
    c.fillStyle = g(0.62); c.fillRect(mx - 3, my + 1, 2, 2); c.fillRect(mx + 2, my - 3, 1, 1); c.fillRect(mx + 1, my + 3, 2, 1);
    if (wink) { c.fillStyle = g(0.1); c.fillRect(mx - 3, my - 2, 2, 1); c.fillRect(mx + 1, my - 1, 2, 1); c.fillRect(mx - 1, my + 2, 3, 1); }
    dyn.moon = [ox + mx, oy + my];
    c.drawImage(wd.layer, -ox, -oy);
    c.save(); c.translate(-ox, -oy);
    var tp = drawDyn(c, wd, t);
    c.restore();
    // 트럭이 안 보이면 그쪽 가장자리에 빛이 번진다(비상등·전조등). 창틀에도 비친다(돌려주는 값)
    var s = st301(), cueOut = null;
    var tv = { x: tp.x * PX, y: tp.y * PX };
    if (!s.arrived && !L.visible(tv, v, 0)) {
      var cue = L.cue(tv, v, wd.W), on = Math.floor(t * 2.4) % 2 === 0;
      cueOut = { side: cue.side, on: on, strength: cue.strength };
      c.globalCompositeOperation = 'lighter';
      var depth = 26, st = Math.max(0.55, cue.strength);
      for (var i = 0; i < depth; i++) {
        var a = st * (1 - i / depth) * (on ? 0.95 : 0.3);
        c.fillStyle = on ? 'rgba(255,30,30,' + a + ')' : 'rgba(255,255,255,' + a + ')';
        var ty = H.clamp(tp.y - oy, 4, fh - 4), tx = H.clamp(tp.x - ox, 4, fw - 4), span = 26 + i * 3;
        if (cue.side === 'right') c.fillRect(fw - 1 - i, ty - span / 2, 1, span);
        else if (cue.side === 'left') c.fillRect(i, ty - span / 2, 1, span);
        else if (cue.side === 'top') c.fillRect(tx - span / 2, i, span, 1);
        else c.fillRect(tx - span / 2, fh - 1 - i, span, 1);
      }
      c.globalCompositeOperation = 'source-over';
    }
    // 디더(화면 좌표에 고정된 무늬라 창을 옮겨도 무늬가 헤엄치지 않는다)
    var img = c.getImageData(0, 0, fw, fh), d = img.data, P = pal();
    for (var y = 0; y < fh; y++) {
      var wy = ((oy + y) % 4 + 4) % 4;
      for (var x = 0; x < fw; x++) {
        var o = (y * fw + x) * 4, rr = d[o], gg = d[o + 1];
        var th = BAYER[(wy << 2) | (((ox + x) % 4 + 4) % 4)], col;
        if (rr - gg > 60) col = rr / 255 > th ? P.accent : P.ink;
        else col = gg / 255 > th ? P.paper : P.ink;
        d[o] = col[0]; d[o + 1] = col[1]; d[o + 2] = col[2]; d[o + 3] = 255;
      }
    }
    if (target.width !== fw || target.height !== fh) { target.width = fw; target.height = fh; }
    target.getContext('2d').putImageData(img, 0, 0);
    target.style.left = (ox * PX - v.x) + 'px'; target.style.top = (oy * PX - v.y) + 'px';
    target.style.width = (fw * PX) + 'px'; target.style.height = (fh * PX) + 'px';
    return cueOut;
  }

  // ---------- 시뮬레이션(트럭·소리) ----------
  var saveT = 0, lastView = null;
  function step(wd, v, dt) {
    if (!C || C.id !== '301') return;
    dyn.t += dt;
    var s = C.state, r = wd.route;
    var res = L.advance({ d: (s.f || 0) * r.len, arrived: s.arrived }, dt, v, r, SPEED);
    dyn.moving = res.moving;
    if (!s.arrived) s.f = res.d / r.len;
    if (res.moving && !s.started) { s.started = true; H.progressed(); C.save(); }
    if (res.justArrived) { s.arrived = true; s.f = 1; C.save(); onArrive(); }
    if (dyn.lightT >= 0) dyn.lightT += dt;
    var p = L.at(r, (s.f || 0) * r.len), vis = L.visible(p, v, 0);
    if (!s.arrived && L.honkDue(dyn.honkT, dyn.t, HONK_EVERY, vis)) {
      dyn.honkT = dyn.t;
      var cue = L.cue(p, v, wd.W);
      H.sfx('honk', { pan: cue.pan, f: 0.5 + cue.strength * 0.5 });
    }
    s.vu = (v.x + v.w / 2) / wd.W; s.vv = (v.y + v.h / 2) / wd.H;
    saveT += dt;
    if (saveT > 1) { saveT = 0; C.save(); }
    lastView = { wd: wd, v: v };
  }
  function onArrive() {
    H.progressed();
    dyn.lightT = 0;
    H.after(0.3, function () { H.sfx('dingdong', { pan: 0.4 }); });
    if (winPlane) drawWindowView();
    if (note301 && C && C.state.fb) note301.visible = true;
  }

  // 도시 안을 눌렀을 때(볼거리마다 작은 반응)
  function clickCity(px, py) {
    if (!lastView) return;
    var wd = lastView.wd, v = lastView.v, s = wd.s, t = dyn.t;
    var x = (v.x + px) / PX, y = (v.y + py) / PX;
    function near(p, r) { return p && Math.abs(p[0] - x) <= r && Math.abs(p[1] - y) <= r; }
    var sp = st301(), tr = L.at(wd.route, (sp.f || 0) * wd.route.len);
    var pan = H.clamp((px / v.w) * 2 - 1, -1, 1);
    if (near([tr.x / PX, tr.y / PX - 4], 9)) { H.sfx('honk', { pan: pan }); dyn.honkT = t; return; }
    if (near([s.cat[0] + 1, s.cat[1] - 5], 7)) { dyn.catJump = t; H.sfx('meow', { pan: pan }); return; }
    if (near(s.ufo, 9)) { if (t - dyn.ufoZip > 8) { dyn.ufoZip = t; H.sfx('ufo', { pan: pan }); } return; }
    if (near(s.boat, 7)) { dyn.boatBlink = t; H.sfx('bell', { pan: pan, f: 520 }); return; }
    if (near(s.laundry, 12)) { dyn.gust = t; H.sfx('whoosh', { pan: pan }); return; }
    if (near(s.dancer, 7)) { dyn.dance = t; H.audio.phrase(['C5', 'E5', 'G5', 'E5', 'C6'], 110); return; }
    var b = s.board;
    if (x >= b[0] && x <= b[0] + b[2] && y >= b[1] && y <= b[1] + b[3]) { dyn.boardFlick = t; H.sfx('static', { pan: pan }); return; }
    if (near(dyn.moon, 8)) { dyn.moonWink = t; H.sfx('pop', { pan: pan }); return; }
    if (near(s.hotel, 6)) { dyn.hotelBlink = t; H.sfx('knock', { pan: pan }); return; }
    if (near([s.home[0], s.home[1] - 8], 14)) { H.sfx(sp.arrived ? 'dingdong' : 'knock', { pan: pan }); return; }
    H.sfx('tick', { pan: pan });
  }

  // ---------- 작은 유리창 공통 ----------
  // 도시는 늘 작은 유리(약 380x260)만큼만 보인다. 창을 늘려도 유리는 그대로, 나머지는 벽.
  var WOOD = '#6b5a44', FRAME = 14, PAD = 18;
  function glass() { return L.glassSize(screen.availWidth || screen.width || 1280); }
  // 유리 밖으로 나간 트럭 쪽 창틀에 비상등이 비친다
  function frameCue(el, cue) {
    var sides = ['Top', 'Right', 'Bottom', 'Left'];
    sides.forEach(function (sd) { el.style['border' + sd + 'Color'] = WOOD; });
    el.style.boxShadow = '0 0 0 2px ' + PAL.ink;
    if (!cue) return;
    var sd = cue.side.charAt(0).toUpperCase() + cue.side.slice(1);
    if (cue.on) {
      el.style['border' + sd + 'Color'] = PAL.accent;
      var gx = { left: -1, right: 1, top: 0, bottom: 0 }[cue.side] * 14, gy = { top: -1, bottom: 1, left: 0, right: 0 }[cue.side] * 14;
      el.style.boxShadow = '0 0 0 2px ' + PAL.ink + ',' + gx + 'px ' + gy + 'px 18px 4px ' + PAL.accent;
    } else el.style['border' + sd + 'Color'] = '#8a7a64';
  }
  // 창이 저절로 트럭을 따라 스르륵 옮겨 가는 방향(트럭 진행 방향)
  var INTRO_DELAY = 0.8, INTRO_DIST = 140;   // 열고 0.8초 뒤, 창이 트럭을 따라 140px 저절로 옮겨 간다

  // ---------- 진짜 창(팝업) ----------
  var pop = null, popCv = null, popGlass = null, popFrame = null, popInfo = null;
  function availL() { return screen.availLeft || 0; }
  function availT() { return screen.availTop || 0; }
  // 팝업 도시 = 창이 화면 안에 있는 동안 유리가 닿는 범위(작은 화면에서도 새집·출발점이 유리에 들어온다)
  function screenWorld() {
    var gs = glass(), ps = popSize();
    var b = L.popupWorld(screen.availWidth || screen.width || 1280, screen.availHeight || screen.height || 800, gs, { w: ps.iw, h: ps.ih }, POP_CHROME);
    return world(b.W, b.H);
  }
  function startView(wd, w, h) {
    var s = st301();
    var tp = L.at(wd.route, (s.f || 0) * wd.route.len);   // 처음엔 트럭이 유리 왼쪽 30% 자리에
    var cx = s.vu != null && s.introSeen ? s.vu * wd.W : tp.x + w * 0.2, cy = s.vv != null && s.introSeen ? s.vv * wd.H : tp.y - h * 0.2;
    return { x: H.clamp(cx - w / 2, 0, wd.W - w), y: H.clamp(cy - h / 2, 0, wd.H - h), w: w, h: h };
  }
  // 도시에서 보는 곳 = 창 바깥 위치 + 유리가 창 안 제자리에서 옮겨 간 만큼(창을 늘리면 유리가 가운데로 간다).
  // 창틀 두께(바깥·안쪽 크기 차이)는 맥·윈도우·배율마다 달라 쓰지 않는다
  function popView() {
    var r = popGlass.getBoundingClientRect();
    return L.glassView({ screenX: pop.screenX, screenY: pop.screenY, availLeft: availL(), availTop: availT() },
      { left: Math.round(r.left), top: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height) }, glassHome());
  }
  function popSize() { var gs = glass(); return { iw: gs.w + (FRAME + PAD) * 2, ih: gs.h + (FRAME + PAD) * 2 + 10 }; }
  // 요청한 크기로 열린 팝업 안에서 유리 왼쪽 위 자리(창틀이 가운데 놓인다)
  function glassHome() { var gs = glass(), ps = popSize(); return { left: (ps.iw - gs.w) / 2, top: (ps.ih - gs.h - FRAME * 2) / 2 + FRAME }; }
  // resizeTo는 바깥 크기를 받는다: 안쪽을 요청 크기로 맞추려면 지금 창틀만큼 더한다
  function fitSize(w) { var ps = popSize(); return [ps.iw + Math.max(0, w.outerWidth - w.innerWidth), ps.ih + Math.max(0, w.outerHeight - w.innerHeight)]; }
  function tooBig(w) {
    var ps = popSize();
    return L.popupTooBig({ innerWidth: w.innerWidth, innerHeight: w.innerHeight, reqW: ps.iw, reqH: ps.ih, screenW: screen.availWidth || screen.width, screenH: screen.availHeight || screen.height });
  }
  function openPopup() {
    // 본 창이 전체화면이면 작은 창이 안 뜨기 쉽다: 처음부터 화면 속 창
    if (isFullscreen()) { unsupported('fullscreen'); return; }
    var wd = screenWorld(), gs = glass(), ps = popSize();
    var sv = startView(wd, gs.w, gs.h);   // 도시가 곧 유리가 닿는 범위라 창은 화면 안에 놓인다
    var left = Math.round(sv.x + availL()), top = Math.round(sv.y + availT());
    var w = null;
    try { w = window.open('about:blank', 'hl301city', 'popup=yes,width=' + ps.iw + ',height=' + ps.ih + ',left=' + left + ',top=' + top); } catch (e) { w = null; }
    if (L.mode({ touch: H.touch, popup: !!w, outerWidth: w ? (w.outerWidth || 1) : 0 }) === 'inpage') {
      if (w) try { w.close(); } catch (e) { /* 무시 */ }
      unsupported('blocked');
      return;
    }
    pop = w;
    try {
      var d = w.document;
      d.title = '창밖';
      var css = d.createElement('style');
      css.textContent = 'html,body{margin:0;height:100%;overflow:hidden}' +
        'body{display:flex;align-items:center;justify-content:center;cursor:move;background:' + PAL.ink + ';' +
        'background-image:repeating-linear-gradient(90deg,#1a2238 0 2px,transparent 2px 14px),repeating-linear-gradient(0deg,rgba(185,201,236,.05) 0 1px,transparent 1px 7px)}' +
        '.frame{position:relative;border:' + FRAME + 'px solid ' + WOOD + ';box-shadow:0 0 0 2px ' + PAL.ink + ';transition:border-color .08s steps(1)}' +
        '.frame:after{content:"";position:absolute;left:-' + (FRAME + 8) + 'px;right:-' + (FRAME + 8) + 'px;bottom:-' + (FRAME + 8) + 'px;height:8px;background:' + WOOD + ';box-shadow:0 2px 0 ' + PAL.ink + '}' +
        '.glass{position:relative;overflow:hidden;background:' + PAL.ink + '}' +
        '.bar{position:absolute;background:' + WOOD + ';pointer-events:none}' +
        'canvas{position:absolute;left:0;top:0;image-rendering:pixelated;image-rendering:crisp-edges}';
      (d.head || d.documentElement).appendChild(css);
      while (d.body.firstChild) d.body.removeChild(d.body.firstChild);
      popFrame = d.createElement('div'); popFrame.className = 'frame';
      popGlass = d.createElement('div'); popGlass.className = 'glass';
      popGlass.style.width = gs.w + 'px'; popGlass.style.height = gs.h + 'px';
      popCv = d.createElement('canvas');
      popGlass.appendChild(popCv);
      var mv = d.createElement('div'); mv.className = 'bar'; mv.style.cssText = 'left:50%;top:0;bottom:0;width:6px;margin-left:-3px';
      var mh = d.createElement('div'); mh.className = 'bar'; mh.style.cssText = 'top:42%;left:0;right:0;height:6px';
      popGlass.appendChild(mv); popGlass.appendChild(mh);
      popFrame.appendChild(popGlass); d.body.appendChild(popFrame);
      popGlass.addEventListener('pointerdown', function (e) { var r = popGlass.getBoundingClientRect(); clickCity(e.clientX - r.left, e.clientY - r.top); });
      w.addEventListener('keydown', function (e) { if (e.key === 'Escape') w.close(); });
      w.addEventListener('resize', function () { if (pop && tooBig(pop) && !popInfo.resizeTried) { popInfo.resizeTried = true; try { var fs = fitSize(pop); pop.resizeTo(fs[0], fs[1]); } catch (e) { /* 무시 */ } } });
    } catch (e) { try { w.close(); } catch (e2) { /* 무시 */ } pop = null; unsupported('error'); return; }
    closeInpage();   // 전체화면 때문에 띄운 화면 속 창이 있으면 새 창이 이어받는다(트럭 위치는 저장 상태 그대로)
    popInfo = { opened: performance.now(), sx0: null, sy0: null, everMoved: false, moveIgnored: false, phase: 'check' };
    var intro = !st301().introSeen && !st301().arrived;
    // 1) 크기: 작게 안 열렸으면(화면만 한 창·탭) 한 번 줄여 보고, 그래도 크면 화면 속 창으로
    function fit() {
      if (!pop || pop.closed) return;
      if (tooBig(pop)) {
        try { var fs = fitSize(pop); pop.resizeTo(fs[0], fs[1]); pop.moveTo(left, top); } catch (e) { /* 무시 */ }
        setTimeout(function () {
          if (!pop || pop.closed) return;
          if (tooBig(pop)) { closePopup(); unsupported('tooBig'); return; }
          afterFit();
        }, 400);
      } else {
        try { pop.moveTo(left, top); } catch (e) { /* 무시 */ }   // 열 때 위치를 무시하는 브라우저도 있다
        setTimeout(function () { if (pop && !pop.closed) afterFit(); }, 150);
      }
    }
    // 2) 창이 스스로 움직이는 것을 한 번 보여 준다. moveTo가 무시되면 화면 속 창으로
    function afterFit() {
      popInfo.sx0 = pop.screenX; popInfo.sy0 = pop.screenY;
      if (!intro) { popInfo.phase = 'run'; popInfo.moveIgnored = pop.screenX === 0 && pop.screenY === 0 && (left > 40 || top > 40); return; }
      // 창이 트럭을 따라 간 만큼 저절로 옮겨 간다(트럭은 유리 속 제자리, 풍경만 흐른다). 그다음 창이 멈추면 트럭만 나간다
      var x0 = pop.screenX, y0 = pop.screenY, t0 = performance.now(), p0 = null, want = [0, 0];
      popInfo.phase = 'intro';
      var iv = setInterval(function () {
        if (!pop || pop.closed) { clearInterval(iv); return; }
        var t = (performance.now() - t0) / 1000, wd = screenWorld();
        var tp = L.at(wd.route, (st301().f || 0) * wd.route.len);
        if (t < INTRO_DELAY) return;
        if (!p0) p0 = [tp.x, tp.y];
        var o = L.introFollow(p0, [tp.x, tp.y], INTRO_DIST);
        if (o.dx !== want[0] || o.dy !== want[1]) { want = [o.dx, o.dy]; try { pop.moveTo(x0 + o.dx, y0 + o.dy); } catch (e) { /* 무시 */ } }
        if (o.done || t > INTRO_DELAY + 4) {
          clearInterval(iv);
          setTimeout(function () {
            if (!pop || pop.closed) return;
            var moved = Math.sqrt(want[0] * want[0] + want[1] * want[1]);
            if (moved > 20 && !L.followed([x0, y0], [pop.screenX, pop.screenY], moved)) { closePopup(); unsupported('noFollow'); return; }
            popInfo.everMoved = moved > 20; popInfo.phase = 'run';
            if (C) { C.state.introSeen = true; C.save(); }
          }, 300);
        }
      }, 40);
    }
    setTimeout(fit, 250);
    setTimeout(function () { H.sfx('creak', { dur: 0.5 }); }, 0);
    popTickAt = 0;
    w.requestAnimationFrame(popLoop);
  }
  var popTickAt = 0;
  // 팝업의 rAF로 돈다. 팝업 rAF가 멈추면(창이 가려짐 등) 본 창의 update가 대신 부른다
  function popTick() {
    if (!pop || pop.closed) { pop = null; return false; }
    var now = performance.now();
    var dt = popTickAt ? Math.min(0.1, (now - popTickAt) / 1000) : 0.016; popTickAt = now;
    if (popInfo.phase === 'run') {
      if (popInfo.sx0 != null && (pop.screenX !== popInfo.sx0 || pop.screenY !== popInfo.sy0)) popInfo.everMoved = true;
      if (L.coordsStuck({ moveIgnored: popInfo.moveIgnored, everMoved: popInfo.everMoved, openMs: now - popInfo.opened })) { closePopup(); unsupported('stuck'); return false; }
    }
    try {
      var wd = screenWorld(), v = popView();
      if (popInfo.phase !== 'check') step(wd, v, dt);
      frameCue(popFrame, render(wd, v, popCv, dyn.t));
    } catch (e) { console.error(e); closePopup(); return false; }
    return true;
  }
  function popLoop() {
    if (popTick()) pop.requestAnimationFrame(popLoop);
  }
  function closePopup() { if (pop) { try { pop.close(); } catch (e) { /* 무시 */ } } pop = null; }
  function isFullscreen() { return L.mainFullscreen({ innerWidth: innerWidth, innerHeight: innerHeight, screenW: screen.width, screenH: screen.height }); }
  // 새 창을 못 써서 화면 속 창으로. 이유를 기억할 때만 저장하고 대체 도구 표시(힌트 단계)도 맞춘다.
  // 본 창 전체화면 때문이면 이번만 화면 속 창(저장·표시 안 함): 전체화면을 끄고 창문을 다시 누르거나 다시 들어오면 새 창
  function unsupported(cause) {
    var why = L.inpageWhy(cause, isFullscreen());
    if (L.keepInpage(why)) {
      if (C) { C.state.inpage = true; C.state.inpageWhy = why; C.save(); }
      H.hint.unsupported('popup');
    }
    openInpage();
  }

  // ---------- 화면 속 옛날식 창 ----------
  var BAR = 22, BORDER = 3;
  var inp = null;
  function openInpage() {
    if (inp) { inp.el.animate && inp.el.animate([{ transform: 'translate(0,-6px)' }, { transform: 'none' }], { duration: 200 }); return; }
    var ov = document.getElementById('overlay');
    var W = innerWidth, Hh = innerHeight;
    var gs = L.glassSize(W), w = gs.w, h = gs.h;
    var el = H.el('div', 'r301-win', ov);
    el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', '창밖');
    el.style.cssText = 'position:absolute;left:0;top:0;width:' + (w + BORDER * 2) + 'px;height:' + (h + BAR + BORDER * 2) + 'px;background:' + PAL.ink +
      ';border:' + BORDER + 'px solid ' + PAL.paper + ';box-shadow:6px 6px 0 0 ' + PAL.ink + ';overflow:hidden;box-sizing:border-box;touch-action:none;';
    var bar = H.el('div', 'r301-bar', el);
    bar.tabIndex = 0; bar.setAttribute('role', 'button'); bar.setAttribute('aria-label', '창 옮기기');
    bar.style.cssText = 'position:absolute;left:0;right:0;top:0;height:' + BAR + 'px;cursor:move;touch-action:none;background:' + PAL.paper +
      ';background-image:repeating-linear-gradient(' + PAL.ink + ' 0 1px, transparent 1px 3px);background-size:100% 13px;background-repeat:no-repeat;background-position:0 5px;border-bottom:' + BORDER + 'px solid ' + PAL.paper + ';box-sizing:border-box;';
    var x = H.el('button', 'r301-close', bar);
    x.type = 'button'; x.setAttribute('aria-label', '창 닫기');
    x.style.cssText = 'position:absolute;left:8px;top:3px;width:15px;height:15px;border:2px solid ' + PAL.ink + ';background:' + PAL.paper + ';padding:0;cursor:pointer;';
    var body = H.el('div', 'r301-body', el);
    body.style.cssText = 'position:absolute;left:0;right:0;top:' + BAR + 'px;bottom:0;overflow:hidden;cursor:move;';
    var cv = document.createElement('canvas');
    cv.style.cssText = 'position:absolute;image-rendering:pixelated;';
    body.appendChild(cv);
    var wd = world(W, Hh), sv = startView(wd, w, h);
    inp = { el: el, bar: bar, body: body, cv: cv, x: sv.x - BORDER, y: sv.y - BAR - BORDER, w: w, h: h, intro: null, drag: false };
    place();
    // 창이 스스로 트럭을 따라 스르륵(한 번)
    if (!st301().introSeen && !st301().arrived) inp.intro = { t: 0, x0: inp.x, y0: inp.y, p0: null };
    var drag = null;
    bar.addEventListener('pointerdown', function (e) {
      if (e.target === x) return;
      if (inp.intro) { inp.intro = null; if (C) { C.state.introSeen = true; C.save(); } }
      drag = { px: e.clientX, py: e.clientY, x: inp.x, y: inp.y, id: e.pointerId };
      try { bar.setPointerCapture(e.pointerId); } catch (er) { /* 무시 */ }
      bar.style.cursor = 'grabbing'; e.preventDefault();
    });
    bar.addEventListener('pointermove', function (e) {
      if (!drag) return;
      inp.x = drag.x + e.clientX - drag.px; inp.y = drag.y + e.clientY - drag.py; place();
    });
    function end() { drag = null; bar.style.cursor = 'move'; }
    bar.addEventListener('pointerup', end); bar.addEventListener('pointercancel', end);
    bar.addEventListener('keydown', function (e) {
      var k = { ArrowLeft: [-24, 0], ArrowRight: [24, 0], ArrowUp: [0, -24], ArrowDown: [0, 24] }[e.key];
      if (k) { inp.intro = null; inp.x += k[0]; inp.y += k[1]; place(); e.preventDefault(); e.stopPropagation(); }
    });
    x.addEventListener('click', function (e) { e.stopPropagation(); closeInpage(); H.sfx('click'); });
    body.addEventListener('pointerdown', function (e) { var r = body.getBoundingClientRect(); clickCity(e.clientX - r.left, e.clientY - r.top); });
    H.sfx('creak', { dur: 0.5 });
  }
  function place() {
    var W = innerWidth, Hh = innerHeight, ow = inp.w + BORDER * 2;
    inp.x = H.clamp(inp.x, -ow * 0.6, W - ow * 0.4); inp.y = H.clamp(inp.y, 0, Hh - BAR);
    inp.el.style.transform = 'translate(' + Math.round(inp.x) + 'px,' + Math.round(inp.y) + 'px)';
  }
  function closeInpage() { if (inp) { inp.el.remove(); inp = null; } }
  function inpageTick(dt) {
    if (!inp) return;
    if (inp.intro) {
      var it = inp.intro; it.t += dt;
      var iw = world(innerWidth, innerHeight), tp = L.at(iw.route, (st301().f || 0) * iw.route.len);
      if (it.t >= INTRO_DELAY) {
        if (!it.p0) it.p0 = [tp.x, tp.y];
        var o = L.introFollow(it.p0, [tp.x, tp.y], INTRO_DIST);
        inp.x = it.x0 + o.dx; inp.y = it.y0 + o.dy; place();
        if (o.done || it.t > INTRO_DELAY + 4) { inp.intro = null; if (C) { C.state.introSeen = true; C.save(); } }
      }
    }
    var wd = world(innerWidth, innerHeight);
    var v = { x: Math.round(inp.x) + BORDER, y: Math.round(inp.y) + BAR + BORDER, w: inp.w, h: inp.h };
    step(wd, v, dt);
    frameCue(inp.el, render(wd, v, inp.cv, dyn.t));
  }

  // ---------- 소리 ----------
  H.audio.define('honk', function (t, o, k) {
    var g0 = 0.07 * (o.f || 1);
    k.tone('square', 370, t, 0.01, g0, 0.16, { pan: o.pan, rev: 0.5 }); k.tone('square', 466, t, 0.01, g0 * 0.8, 0.16, { pan: o.pan, rev: 0.5 });
    k.tone('square', 370, t + 0.24, 0.01, g0, 0.22, { pan: o.pan, rev: 0.5 }); k.tone('square', 466, t + 0.24, 0.01, g0 * 0.8, 0.22, { pan: o.pan, rev: 0.5 });
  });
  H.audio.define('meow', function (t, o, k) {
    k.tone('triangle', 520, t, 0.04, 0.12, 0.18, { to: 820, pan: o.pan });
    k.tone('triangle', 820, t + 0.2, 0.02, 0.1, 0.25, { to: 480, pan: o.pan });
  });
  H.audio.define('ufo', function (t, o, k) {
    for (var i = 0; i < 6; i++) k.tone('sine', 300 + i * 60, t + i * 0.07, 0.01, 0.06, 0.08, { to: 700 + i * 80, pan: o.pan });
  });

  // ---------- 방 창문 풍경(트럭 도착 뒤 #1004) ----------
  // 창밖 바로 아래 길: 아직 출발 안 한 이삿짐 트럭(비상등이 깜빡여 창문으로 눈이 간다)
  var winBlink = false, winBlinkT = 0;
  function truckWaiting() { var s = st301(); return !s.arrived && (s.f || 0) < 0.04; }
  function drawWinTruck(c, h) {
    var x = 10, y = h - 12;
    c.fillStyle = '#ddd'; c.fillRect(x, y - 9, 14, 9); c.fillStyle = '#999'; c.fillRect(x + 14, y - 6, 6, 6);
    c.fillStyle = '#333'; c.fillRect(x + 16, y - 5, 3, 2); c.fillStyle = '#000'; c.fillRect(x + 2, y, 3, 2); c.fillRect(x + 15, y, 3, 2);
    c.fillStyle = '#fff'; c.fillRect(x + 1, y - 12, 5, 3); c.fillRect(x + 7, y - 11, 4, 2);
  }
  function drawWindowView() {
    var arrived = !!st301().arrived, waiting = truckWaiting();
    winPlane.redraw(function (c, w, h) {
      c.fillStyle = '#111'; c.fillRect(0, 0, w, h);
      var r = H.rng(3);
      for (var i = 0; i < 40; i++) { c.fillStyle = r() < 0.3 ? '#fff' : '#777'; c.fillRect(Math.floor(r() * w), Math.floor(r() * h * 0.6), 1, 1); }
      c.fillStyle = '#e8e8e8'; c.beginPath(); c.arc(22, 16, 7, 0, 7); c.fill(); c.fillStyle = '#999'; c.fillRect(19, 17, 2, 2);
      // 언덕과 먼 집
      c.fillStyle = '#2a2a2a'; c.beginPath(); c.moveTo(0, h); c.lineTo(30, h - 22); c.lineTo(70, h - 44); c.lineTo(92, h - 52); c.lineTo(112, h - 40); c.lineTo(w, h - 30); c.lineTo(w, h); c.fill();
      for (i = 0; i < 26; i++) { var x = 6 + Math.floor(r() * (w - 12)), y = h - 4 - Math.floor(r() * 26); c.fillStyle = r() < 0.4 ? '#ddd' : '#444'; c.fillRect(x, y, 1, 1); }
      c.fillStyle = '#555'; c.fillRect(84, h - 61, 14, 9); c.fillStyle = '#777'; for (i = 0; i < 4; i++) c.fillRect(82 + i * 2, h - 62 - i, 18 - i * 4, 1);
      c.fillStyle = arrived ? '#fff' : '#222'; c.fillRect(86, h - 59, 3, 2); c.fillRect(93, h - 59, 3, 2);
      if (arrived) { c.fillStyle = '#fff'; H.text(c, '#1004', 91, h - 80, { color: '#fff', align: 'center', size: 12 }); }
      // 길과 트럭
      c.fillStyle = '#666'; c.fillRect(0, h - 10, 46, 1);
      if (waiting) drawWinTruck(c, h);
      // 창살
      c.fillStyle = '#000'; c.fillRect(w / 2 - 1, 0, 2, h); c.fillRect(0, h * 0.42, w, 2);
    });
    if (winLights) winLights.redraw(function (c, w, h) {
      c.clearRect(0, 0, w, h);
      if (waiting && winBlink) { c.fillStyle = '#fff'; c.fillRect(9, h - 17, 2, 3); c.fillRect(30, h - 15, 2, 3); }
      if (!arrived) return;
      c.fillStyle = '#fff'; c.fillRect(86, h - 59, 3, 2); c.fillRect(93, h - 59, 3, 2);
      H.text(c, '#1004', 91, h - 80, { color: '#fff', align: 'center', size: 12 });
    });
  }

  // ---------- 301호 ----------
  var tex = {};
  function makeTex() {
    if (tex.paper) return;
    tex.paper = H.pattern(32, 64, function (c, w, h) {
      c.fillStyle = '#fff'; c.fillRect(0, 0, w, h); c.fillStyle = '#c6c6c6';
      for (var y = 0; y < h; y += 8) for (var x = (y / 8 % 2) * 8; x < w; x += 16) { c.fillRect(x + 3, y + 2, 2, 2); }
      c.fillRect(0, 0, 1, h);
    });
    tex.siding = H.pattern(16, 16, function (c, w, h) { c.fillStyle = '#fff'; c.fillRect(0, 0, w, h); c.fillStyle = '#aaa'; c.fillRect(0, h - 2, w, 1); c.fillStyle = '#ddd'; c.fillRect(0, h - 1, w, 1); });
    tex.floor = H.pattern(64, 16, function (c, w, h) {
      c.fillStyle = '#fff'; c.fillRect(0, 0, w, h); c.fillStyle = '#9a9a9a'; c.fillRect(0, 0, w, 1); c.fillRect(0, 8, w, 1);
      c.fillRect(20, 0, 1, 8); c.fillRect(52, 8, 1, 8); c.fillStyle = '#ccc'; c.fillRect(30, 3, 9, 1); c.fillRect(8, 12, 7, 1);
    });
  }
  // 가구가 있던 자국(벽지가 덜 바랜 자리)
  function mark(w, h, draw, o) {
    return H.canvasPlane(w, h, function (c) { c.clearRect(0, 0, w, h); draw(c, w, h); }, o);
  }

  var box301, flaps = [], cord, note301;
  function buildRoom(ctx) {
    makeTex();
    var S = H.scene;
    S.ambient = [0.3, 0.32, 0.38]; S.fog = 0.04; S.look = { exposure: 1.05, gamma: 1, ao: 0.75, darkEdge: 0.35, bg: 0 };
    S.lamp = { on: true, intensity: 0.7, range: 3, color: [0.85, 0.9, 1], accent: 0.03, offset: 0.6 };
    S.shadow = { pos: [0.9, 2.4, -4.6], target: [0, 0, 0.3], fov: 70, range: 9, intensity: 1.1, color: [0.75, 0.85, 1], accent: 0 };
    var floor = H.plane(5.4, 5, { up: true, name: 'floor', albedo: 0.34, repeat: [5, 10], pos: [0, 0, -0.3] }); floor.mat.map = tex.floor; S.add(floor);
    S.add(H.plane(5.4, 5, { name: 'ceiling', pos: [0, 2.8, -0.3], rot: [Math.PI / 2, 0, 0], albedo: 0.4 }));
    function wall(w, pos, rot, name) {
      var gr = H.group({ name: name, pos: pos, rot: rot });
      var p = H.plane(w, 2.8, { pos: [0, 1.4, 0], albedo: 0.62, repeat: [w / 0.8, 2.8 / 1.6] }); p.mat.map = tex.paper; gr.add(p);
      gr.add(H.box(w, 0.1, 0.04, { pos: [0, 0.05, 0.02], albedo: 0.35 }));
      return gr;
    }
    // 뒷벽(창문 구멍을 비운다)
    var back = H.group({ name: 'back', pos: [0, 0, -2.6] });
    var WX = 0.3, WY = 1.55, WW = 1.7, WH = 1.3;
    function piece(w, h, x, y) { var p = H.plane(w, h, { pos: [x, y, 0], albedo: 0.62, repeat: [w / 0.8, h / 1.6] }); p.mat.map = tex.paper; back.add(p); }
    piece(2.7 + WX - WW / 2, 2.8, (-2.7 + WX - WW / 2) / 2, 1.4);
    piece(2.7 - WX - WW / 2, 2.8, (2.7 + WX + WW / 2) / 2, 1.4);
    piece(WW, WY - WH / 2, WX, (WY - WH / 2) / 2);
    piece(WW, 2.8 - WY - WH / 2, WX, (2.8 + WY + WH / 2) / 2);
    back.add(H.box(5.4, 0.1, 0.04, { pos: [0, 0.05, 0.02], albedo: 0.35 }));
    S.add(back);
    S.add(wall(5, [-2.7, 0, -0.3], [0, Math.PI / 2, 0], 'wallL'));
    S.add(wall(5, [2.7, 0, -0.3], [0, -Math.PI / 2, 0], 'wallR'));
    S.add(wall(5.4, [0, 0, 2.2], [0, Math.PI, 0], 'wallF'));

    // 창문(누르면 진짜 창이 열린다)
    var win = H.group({ name: 'window', label: '창문', pos: [WX, WY, -2.6], onClick: function () { openWindow(); } });
    winPlane = H.canvasPlane(120, 92, function () {}, { scale: WW / 120, pos: [0, 0, -0.08], albedo: 1, unlit: true, outline: false, castShadow: false });
    win.add(winPlane);
    winLights = H.canvasPlane(120, 92, function () {}, { scale: WW / 120, pos: [0, 0, -0.075], albedo: 1, unlit: true, glow: 1, mapGlow: true, outline: false, castShadow: false });
    win.add(winLights);
    var fa = 0.75;
    win.add(H.box(WW + 0.16, 0.08, 0.16, { pos: [0, WH / 2 + 0.04, 0], albedo: fa }));
    win.add(H.box(WW + 0.26, 0.07, 0.3, { name: 'sill', pos: [0, -WH / 2 - 0.035, 0.06], albedo: fa }));
    win.add(H.box(0.08, WH, 0.16, { pos: [-WW / 2 - 0.04, 0, 0], albedo: fa }));
    win.add(H.box(0.08, WH, 0.16, { pos: [WW / 2 + 0.04, 0, 0], albedo: fa }));
    win.add(H.box(0.05, WH, 0.06, { pos: [0, 0, -0.03], albedo: fa }));
    win.add(H.box(WW, 0.04, 0.06, { pos: [0, WH * 0.08, -0.03], albedo: fa }));
    S.add(win);
    drawWindowView();
    S.light({ pos: [WX, WY - 0.2, -2.0], intensity: 0.6, range: 3.2, color: [0.8, 0.88, 1], accent: 0.02 });

    // 가구 자국: 옷장(왼쪽 벽), 액자(뒷벽), 시계(오른쪽 벽)
    var wardrobe = mark(48, 90, function (c, w, h) {
      c.fillStyle = '#fff'; c.fillRect(0, 0, w, h); c.fillStyle = '#b5b5b5'; c.fillRect(0, 0, w, 1); c.fillRect(0, 0, 1, h); c.fillRect(w - 1, 0, 1, h);
      c.fillStyle = '#ddd'; for (var y = 4; y < h; y += 9) c.fillRect(2, y, w - 4, 1);
    }, { scale: 0.024, pos: [-2.69, 1.08, -1.3], rot: [0, Math.PI / 2, 0], albedo: 0.85, outline: false });
    S.add(wardrobe);
    S.add(mark(26, 20, function (c, w, h) {
      c.fillStyle = '#fff'; c.fillRect(0, 0, w, h); c.fillStyle = '#b0b0b0'; c.fillRect(0, 0, w, 1); c.fillRect(0, h - 1, w, 1); c.fillRect(0, 0, 1, h); c.fillRect(w - 1, 0, 1, h);
      c.fillRect(w / 2 - 1, -1, 2, 2);
    }, { scale: 0.022, pos: [-1.7, 1.75, -2.59], albedo: 0.85, outline: false }));
    var clockMark = mark(22, 22, function (c) {
      c.fillStyle = '#fff'; c.beginPath(); c.arc(11, 11, 10, 0, 7); c.fill(); c.strokeStyle = '#aaa'; c.lineWidth = 1; c.beginPath(); c.arc(11, 11, 10, 0, 7); c.stroke();
      c.fillStyle = '#888'; c.fillRect(10, 0, 2, 2);
    }, { scale: 0.016, pos: [2.69, 2.0, -1.0], rot: [0, -Math.PI / 2, 0], albedo: 0.85, outline: false, name: 'clockMark', label: '시계 자국',
      onClick: function () { for (var i = 0; i < 4; i++) H.sfx('tick', { delay: i * 0.5, pan: 0.6 }); H.anim(2, function () {}, { group: 'room' }); } });
    S.add(clockMark);

    // 상자(누르면 뽁뽁이가 터진다)
    box301 = H.group({ name: 'box', label: '상자', pos: [1.05, 0, -1.5], rot: [0, -0.35, 0], onClick: function () {
      H.sfx('paper');
      flaps.forEach(function (f, i) { H.tween(f.rot, { 0: (i ? -1 : 1) * 1.9 }, 0.25, { group: 'room', ease: 'out' }).then(function () { return H.tween(f.rot, { 0: 0 }, 0.3, { group: 'room', delay: 0.8 }); }); });
      for (var k = 0; k < 3; k++) H.sfx('pop', { delay: 0.3 + k * 0.13 + Math.random() * 0.05, pan: 0.5 });
    } });
    box301.add(H.box(0.6, 0.42, 0.45, { pos: [0, 0.21, 0], albedo: 0.62 }));
    box301.add(H.box(0.6, 0.03, 0.08, { pos: [0, 0.3, 0.225], albedo: 0.85 }));
    flaps = [];
    [[-1, 0.1125], [1, -0.1125]].forEach(function (q) {
      var f = H.group({ pos: [0, 0.42, q[0] * 0.225] });
      f.add(H.box(0.6, 0.015, 0.225, { pos: [0, 0, -q[0] * 0.1125], albedo: 0.66 }));
      box301.add(f); flaps.push(f);
    });
    var wrap = H.box(0.5, 0.05, 0.38, { pos: [0, 0.4, 0], albedo: 0.9, emissive: 0.05 });
    box301.add(wrap);
    S.add(box301);
    // 전구 없는 전등 줄
    cord = H.group({ name: 'cord', label: '전등 줄', pos: [0, 2.8, -0.9], onClick: function () {
      H.sfx('click');
      H.anim(1.6, function (k, r) { cord.rot[2] = Math.sin(r * Math.PI * 5) * 0.35 * (1 - r); }, { ease: 'linear', group: 'room' });
    } });
    cord.add(H.cyl(0.006, 0.006, 0.7, 6, { pos: [0, -0.35, 0], albedo: 0.3 }));
    cord.add(H.cyl(0.035, 0.03, 0.06, 10, { pos: [0, -0.72, 0], albedo: 0.45 }));
    cord.add(H.cyl(0.08, 0.08, 0.02, 12, { pos: [0, -0.01, 0], albedo: 0.5 }));
    S.add(cord);

    // 대체 도구: 창턱의 #1004 쪽지(누르면 그 주소로)
    note301 = H.canvasPlane(40, 24, function (c, w, h) {
      c.fillStyle = '#fff'; c.fillRect(0, 0, w, h); c.fillStyle = '#999'; c.fillRect(0, h - 1, w, 1); c.fillRect(w - 1, 0, 1, h);
      H.text(c, '#1004', w / 2, 5, { color: '#000', align: 'center', size: 12 });
    }, { name: 'note1004', label: '#1004 쪽지', scale: 0.006, pos: [WX + 0.55, WY - WH / 2 + 0.005, -2.5], rot: [-Math.PI / 2 + 0.25, 0, 0.12], albedo: 0.95, emissive: 0.15,
      onClick: function () { H.sfx('paper'); H.go('1004'); } });
    note301.visible = !!(ctx.state.fb && ctx.state.arrived);
    S.add(note301);

    H.camera.set({ pos: [-0.15, 1.5, 0.9], target: [0.2, 1.3, -2.6], fov: 56, parallax: 0.1 });
  }

  function openWindow() {
    H.sfx('click');
    H.progressed();
    if (!C) return;
    if (H.touch && !C.state.inpage) { C.state.inpage = true; C.state.inpageWhy = 'touch'; C.save(); H.hint.unsupported('touch'); }
    if (L.windowMode(C.state, { touch: H.touch }) === 'inpage') { openInpage(); return; }
    if (pop && !pop.closed) { try { pop.focus(); } catch (e) { /* 무시 */ } return; }
    openPopup();
  }

  function hintTruck(c, w, h, t, col) {
    c.fillStyle = col.ink; c.fillRect(8, 10, 40, 30); c.fillStyle = col.paper; c.fillRect(10, 12, 36, 26);
    var x = 14 + (t * 8) % 26;
    c.fillStyle = col.ink; c.fillRect(x, 28, 9, 6); c.fillRect(x + 9, 30, 4, 4); c.fillRect(x + 1, 34, 2, 2); c.fillRect(x + 9, 34, 2, 2);
    c.fillStyle = col.ink; for (var i = 0; i < 6; i++) c.fillRect(50 + i * 3, 36 - i * 4, 2, 1);
    c.fillRect(64, 8, 9, 6); c.fillRect(63, 7, 11, 1); c.fillRect(66, 5, 5, 1);
  }
  function hintAddr(c, w, h, t, col) {
    H.glyph.browser(c, 2, 12, 72, 36, { ink: col.ink, fill: col.paper });
    H.text(c, '#301', 9, 25, { color: col.ink, size: 12 });
    c.fillStyle = col.ink; c.fillRect(8, 31, 28, 2);
    if (Math.floor(t * 2) % 2) c.fillRect(38, 26, 1, 10);
  }
  function hintNote(c, w, h, t, col) {
    c.fillStyle = col.paper; c.fillRect(10, 14, 56, 30); c.fillStyle = col.ink; c.fillRect(10, 14, 56, 1); c.fillRect(10, 43, 56, 1); c.fillRect(10, 14, 1, 30); c.fillRect(65, 14, 1, 30);
    H.text(c, '#1004', 38, 22, { color: col.ink, align: 'center', size: 12 });
  }

  H.room({
    id: '301',
    palette: PAL,
    cursor: 'move',
    initialState: function () { return { f: 0, arrived: false, started: false, inpage: false, fb: false, introSeen: false }; },
    hints: [{ draw: hintTruck }, { draw: hintAddr }, { draw: hintNote }],
    fallback: function (ctx) {
      ctx.state.fb = true; ctx.state.inpage = true; if (!ctx.state.inpageWhy) ctx.state.inpageWhy = 'fallback'; ctx.save();
      if (note301 && ctx.state.arrived) { note301.visible = true; H.anim(0.4, function (k) { note301.mat.emissive = 0.15 + (1 - k) * 0.6; }, { group: 'room' }); }
    },
    ambient: H.audio.roomTone(420, 0.01),
    build: function (ctx) {
      C = ctx;
      // 예전 저장: 이유 없이 남은 화면 속 창(전체화면 때문이었을 수 있음) → 새 창을 한 번 다시 시도. 안 되면 그때 이유와 함께 다시 저장된다
      if (H.game && H.game.getFlag && L.legacyRetry(ctx.state, H.game.getFlag('fallback:301'))) {
        ctx.state.inpage = false; ctx.state.fb = false; H.game.setFlag('fallback:301', false); ctx.save();
      }
      dyn.lightT = -1;
      buildRoom(ctx);
    },
    enter: function (ctx) {
      this._hide = function () { closePopup(); };
      window.addEventListener('pagehide', this._hide);
      if (ctx.state.fb && ctx.state.arrived && note301) note301.visible = true;
    },
    update: function (dt) {
      if (pop && pop.closed) pop = null;
      if (pop && performance.now() - popTickAt > 250) popTick();
      if (inp) inpageTick(Math.min(dt, 0.1));
      if (winPlane && truckWaiting()) {
        winBlinkT += dt;
        if (winBlinkT > 0.42) { winBlinkT = 0; winBlink = !winBlink; drawWindowView(); }
      } else if (winPlane && (winBlink || this._waited)) { winBlink = false; drawWindowView(); }
      this._waited = winPlane ? truckWaiting() : false;
    },
    leave: function (ctx) {
      closePopup(); closeInpage();
      if (this._hide) window.removeEventListener('pagehide', this._hide);
      ctx.save();
      C = null; winPlane = null; winLights = null; lastView = null;
    }
  });

  // ---------- 1004 이사감 씨 새집 ----------
  var g1004, door1004, sky1004, house1004, busy = false;
  function houseMode() { return L.house(H.game.roomState('301'), H.progress.isSolved(H.hotel.state(), '301')); }
  function drawSky(blink) {
    var mode = houseMode();
    sky1004.redraw(function (c, w, h) {
      c.fillStyle = '#0d0d0d'; c.fillRect(0, 0, w, h);
      var r = H.rng(1004);
      for (var i = 0; i < 70; i++) { c.fillStyle = r() < 0.3 ? '#fff' : '#666'; c.fillRect(Math.floor(r() * w), Math.floor(r() * h * 0.55), 1, 1); }
      c.fillStyle = '#eee'; c.beginPath(); c.arc(w * 0.8, 14, 6, 0, 7); c.fill();
      // 아래로 내려다보는 도시 불빛
      c.fillStyle = '#1c1c1c'; c.fillRect(0, h * 0.62, w, h);
      for (i = 0; i < 160; i++) { var x = Math.floor(r() * w), y = Math.floor(h * 0.64 + r() * h * 0.36); c.fillStyle = r() < 0.45 ? '#cfcfcf' : '#444'; c.fillRect(x, y, 1, 1); }
      // 먼 호텔
      c.fillStyle = '#333'; c.fillRect(14, h * 0.6, 10, h * 0.4); c.fillStyle = '#bbb'; c.fillRect(16, h * 0.68, 1, 1); c.fillRect(20, h * 0.72, 1, 1);
      // 아직 오는 중인 트럭의 비상등
      if (mode === 'dark' && blink) { c.fillStyle = '#fff'; c.fillRect(Math.floor(w * 0.36), Math.floor(h * 0.8), 2, 1); }
    });
  }
  function build1004(ctx) {
    makeTex();
    var S = H.scene, mode = houseMode(), lit = mode !== 'dark';
    S.ambient = [0.3, 0.32, 0.4]; S.fog = 0.02; S.look = { exposure: 1.05, gamma: 1, ao: 0.7, darkEdge: 0.35, bg: 0 };
    S.lamp = { on: true, intensity: 0.75, range: 3.2, color: [0.85, 0.9, 1], accent: 0.03, offset: 0.6 };
    S.shadow = { pos: [-2.5, 4, 2], target: [0, 0, -1.8], fov: 80, range: 10, intensity: 0.8, color: [0.7, 0.8, 1], accent: 0 };
    var ground = H.plane(12, 8, { up: true, albedo: 0.4, pos: [0, 0, -1], repeat: [12, 32] }); ground.mat.map = tex.floor; S.add(ground);
    sky1004 = H.canvasPlane(160, 80, function () {}, { scale: 0.11, pos: [0, 3.2, -7.5], albedo: 1, unlit: true, outline: false, castShadow: false });
    S.add(sky1004);
    drawSky(true);
    // 집
    house1004 = H.group({ name: 'house', pos: [0, 0, -2.2] });
    var wallP = H.plane(4.6, 2.9, { pos: [0, 1.45, 0], albedo: 0.6, repeat: [1, 12] }); wallP.mat.map = tex.siding; house1004.add(wallP);
    house1004.add(H.extrude([[-2.6, 0], [2.6, 0], [0, 1.3]], 0.6, { pos: [0, 2.9, -0.2], albedo: 0.35 }));
    house1004.add(H.box(4.8, 0.12, 0.7, { pos: [0, 2.92, 0.1], albedo: 0.45 }));
    [-1.5, 1.5].forEach(function (x, i) {
      var wnd = H.group({ name: 'win' + i, pos: [x, 1.55, 0.02] });
      wnd.add(H.box(0.82, 0.72, 0.05, { albedo: 0.7 }));
      wnd.add(H.plane(0.7, 0.6, { name: 'glass', pos: [0, 0, 0.03], albedo: lit ? 1 : 0.08, emissive: lit ? 0.9 : 0, glow: lit ? 0.7 : 0 }));
      wnd.add(H.box(0.04, 0.6, 0.02, { pos: [0, 0, 0.04], albedo: 0.6 }));
      house1004.add(wnd);
    });
    S.add(house1004);
    // 문(#1004 문패, 문등)
    door1004 = H.door.build({ name: 'door', parts: ['frame', 'panel', 'knob', 'plate', 'lamp'], plateText: ['#1004'], lampOn: lit, pos: [0, 0, -2.17], label: '문',
      onClick: function () { knock(); } });
    S.add(door1004);
    S.light({ pos: [0, 2.4, -1.6], intensity: lit ? 0.9 : 0.25, range: 3.2, color: lit ? [1, 0.9, 0.7] : [0.7, 0.8, 1], accent: lit ? 0.25 : 0 });
    // 초인종
    var bell = H.group({ name: 'doorbell', label: '초인종', pos: [0.78, 1.25, -2.16], onClick: function () { ring(); } });
    // 어두운 밤 문 옆에서 실제 크기로 안 보였다(2026-12-16 평가): 판을 빛 없이 밝게, 판·단추를 키운다
    // 단추는 빛나지 않는 흰 반구(둥글게 튀어나온 실루엣) + 검은 고리: 노란 점 하나는 켜진 등·창과 구별이 안 됐다(바깥 검토)
    bell.add(H.box(0.2, 0.28, 0.03, { albedo: 1.1, unlit: true }));
    bell.add(H.cyl(0.07, 0.07, 0.012, 18, { rot: [Math.PI / 2, 0, 0], pos: [0, 0.02, 0.018], albedo: 0.04, unlit: true }));
    bell.add(H.sphere(0.052, 16, 10, { name: 'btn', pos: [0, 0.02, 0.03], scl: [1, 1, 0.75], albedo: 1, emissive: 0.45 }));
    S.add(bell);
    // 우편함
    var mbox = H.group({ name: 'mailbox', label: '우편함', pos: [-1.0, 0.95, -2.1], onClick: function () {
      H.sfx('click');
      H.tween(flap.rot, { 0: -1.2 }, 0.18, { group: 'room' }).then(function () { return H.tween(flap.rot, { 0: 0 }, 0.2, { group: 'room', delay: 0.5 }); }).then(function () { H.sfx('tick'); });
    } });
    mbox.add(H.box(0.3, 0.22, 0.12, { albedo: 0.5 }));
    var flap = H.group({ pos: [0, 0.06, 0.065] }); flap.add(H.box(0.22, 0.03, 0.01, { pos: [0, -0.015, 0], albedo: 0.8 })); mbox.add(flap);
    S.add(mbox);
    // 이삿짐 트럭과 상자(도착했을 때만)
    if (lit) {
      var truck = H.group({ name: 'truck', label: '이삿짐 트럭', pos: [2.9, 0, -1.2], rot: [0, -0.5, 0], onClick: function () { H.sfx('honk', { pan: 0.7 }); } });
      truck.add(H.box(1.6, 1.3, 1.2, { pos: [-0.3, 0.95, 0], albedo: 0.8 }));
      truck.add(H.box(0.8, 0.9, 1.15, { pos: [0.9, 0.75, 0], albedo: 0.6 }));
      truck.add(H.box(0.05, 0.35, 0.9, { pos: [1.31, 0.95, 0], albedo: 0.15 }));
      [[-0.7, 0.6], [-0.7, -0.6], [0.9, 0.6], [0.9, -0.6]].forEach(function (q) { truck.add(H.cyl(0.25, 0.25, 0.12, 12, { pos: [q[0], 0.25, q[1]], rot: [Math.PI / 2, 0, 0], albedo: 0.1 })); });
      S.add(truck);
      [[1.1, 0, -1.6, 0.2], [1.3, 0.4, -1.55, -0.1], [-1.7, 0, -1.7, 0.4]].forEach(function (q) { S.add(H.box(0.45, 0.4, 0.4, { pos: [q[0], q[1] + 0.2, q[2]], rot: [0, q[3], 0], albedo: 0.66 })); });
    }
    // 내리막길(호텔로)
    var down = H.group({ name: 'downhill', label: '내리막길', pos: [-2.6, 0, -0.4], onClick: function () { H.sfx('step'); H.sfx('step', { delay: 0.25 }); H.go('hall', { focus: '301' }); } });
    down.add(H.box(0.06, 1.1, 0.06, { pos: [0, 0.55, 0], albedo: 0.4 }));
    down.add(H.canvasPlane(32, 16, function (c) {
      c.fillStyle = '#ddd'; c.fillRect(0, 0, 32, 16); c.fillStyle = '#222';
      c.fillRect(4, 10, 4, 4); c.fillRect(8, 8, 4, 6); c.fillRect(12, 6, 4, 8);   // 내려가는 계단
      H.glyph.arrow(c, 28, 3, 19, 12, { ink: '#222', head: 4, width: 2 });
    }, { scale: 0.016, pos: [0.02, 1.1, 0.04], rot: [0, 0.6, 0], albedo: 0.9 }));
    S.add(down);
    // 이사감 씨(문 안쪽에 숨어 있다)
    g1004 = H.folk.make('move', { scale: 1.4, name: 'guest', label: '이사감', onClick: function () { if (!busy) { H.folk.hop(g1004); } } });
    g1004.pos = [0, 0, -2.75]; g1004.visible = false; H.folk.idle(g1004); S.add(g1004);
    H.camera.set({ pos: [0.2, 1.5, 2.4], target: [0, 1.5, -2.2], fov: 56, parallax: 0.1 });
  }
  function knock() {
    if (busy) return;
    H.sfx('knock'); H.sfx('knock', { delay: 0.22 });
    H.door.rattle(door1004);
    if (houseMode() === 'lit') H.after(0.6, answer);
    else if (houseMode() === 'dark') H.after(0.7, nobodyHome);
  }
  // 아직 아무도 안 사는 집(트럭 도착 전): 무반응 대신 옆집이 한마디(2026-12-16 평가 2회차)
  function nobodyHome() {
    if (busy || H.nav.id !== '1004' || H.say.busy()) return;
    H.say({ who: '옆집', text: '거기 아직 아무도 안 살아요.' });   // 대사: 사용자 확정(2026-12-16)
  }
  function ring() {
    if (busy) return;
    var b = H.scene.find('btn');
    if (b) H.anim(0.2, function (k, r) { b.pos[2] = 0.03 - Math.sin(r * Math.PI) * 0.016; }, { ease: 'linear', group: 'room' });
    H.sfx('dingdong');
    var what = L.bell(houseMode());
    if (what === 'answer') H.after(0.9, answer);
    else if (what === 'nobody') { H.after(0.8, nobodyHome); H.after(1.4, function () { H.sfx('honk', { pan: -0.5, f: 0.35 }); }); }   // 저 아래에서 아직 오는 중
    else H.after(0.8, function () {   // 다 끝난 뒤: 창 불이 깜빡(손 흔들기)
      var gl = house1004.find('win0') && house1004.find('win0').find('glass');
      if (gl) H.anim(1.2, function (k, r) { gl.mat.glow = Math.floor(r * 6) % 2 ? 0 : 0.7; }, { ease: 'linear', group: 'room' }).then(function () { gl.mat.glow = 0.7; });
    });
  }
  function answer() {
    if (busy || houseMode() !== 'lit') return;
    busy = true;
    var unlock = H.input.lock();
    H.progressed();
    H.door.turnKnob(door1004).then(function () { return H.door.open(door1004, null, 1.0); })
      .then(function () { g1004.pos = [0, 0, -1.75]; g1004.visible = true; return H.folk.walkTo(g1004, [0, 0, -1.0], 0.6); })
      .then(function () { H.folk.hop(g1004); return H.say([{ who: '이사감', text: '아니, 여기까지 어떻게 찾아오셨어요?' }]); })
      .then(function () { return H.say([{ who: '이사감', text: '옛날 문패는 두고 갈게요.' }]); })
      .then(function () { H.folk.face(g1004, Math.PI); return H.folk.walkTo(g1004, [0, 0, -2.7], 0.8); })
      .then(function () { g1004.visible = false; return H.door.close(door1004, 0.4); })
      .then(function () { unlock(); busy = false; return H.solve('301'); })
      .catch(function (e) { unlock(); busy = false; console.error(e); });
  }
  H.room({
    id: '1004',
    palette: PAL,
    cursor: 'move',
    initialState: function () { return {}; },
    hints: [{ draw: hintTruck }, { draw: hintAddr }, { draw: hintNote }],
    ambient: H.audio.roomTone(300, 0.008),
    build: function (ctx) { busy = false; build1004(ctx); },
    enter: function () { this._blinkT = 0; this._blink = true; },
    update: function (dt) {
      if (!sky1004 || houseMode() !== 'dark') return;
      this._blinkT += dt;
      if (this._blinkT > 0.42) { this._blinkT = 0; this._blink = !this._blink; drawSky(this._blink); }
    },
    leave: function () { busy = false; sky1004 = null; }
  });

  // 확인 도구(자동 플레이가 읽는다): 트럭·보이는 곳·모드
  H.r301 = {
    // 도시 전체(또는 일부)를 한 장으로 그려 본다: 그림 확인용
    snapshot: function (W, Hh, v, f, arrived) {
      var wd = world(W, Hh), cv = document.createElement('canvas');
      var keep = C; C = { id: '301', state: { f: f || 0, arrived: !!arrived }, save: function () {} };
      dyn.t += 0.016; render(wd, v || { x: 0, y: 0, w: W, h: Hh }, cv, dyn.t);
      C = keep;
      var out = document.createElement('canvas'); out.width = cv.width * PX; out.height = cv.height * PX;
      var c = out.getContext('2d'); c.imageSmoothingEnabled = false; c.drawImage(cv, 0, 0, out.width, out.height);
      return out.toDataURL();
    },
    info: function () {
      var s = st301(), wd = lastView ? lastView.wd : (inp ? world(innerWidth, innerHeight) : screenWorld());
      var p = L.at(wd.route, (s.f || 0) * wd.route.len);
      return { mode: inp ? 'inpage' : pop && !pop.closed ? 'popup' : 'none', f: s.f || 0, arrived: !!s.arrived, truck: { x: p.x, y: p.y, dx: p.dx, dy: p.dy },
        view: lastView ? lastView.v : null, world: { W: wd.W, H: wd.H }, availLeft: availL(), availTop: availT(),
        inpage: inp ? { x: inp.x, y: inp.y, w: inp.w, h: inp.h, bar: BAR, border: BORDER } : null,
        pop: pop && !pop.closed ? { sx: pop.screenX, sy: pop.screenY, ow: pop.outerWidth, iw: pop.innerWidth, oh: pop.outerHeight, ih: pop.innerHeight,
          phase: popInfo && popInfo.phase, glass: popGlass ? (function (r) { return { left: r.left, top: r.top, w: r.width, h: r.height }; })(popGlass.getBoundingClientRect()) : null } : null,
        introSeen: !!s.introSeen, intro: !!(inp && inp.intro), saved: { inpage: !!s.inpage, why: s.inpageWhy || null, fb: !!s.fb },
        sights: lastView ? lastView.wd.s : null, px: PX };
    }
  };
})();
