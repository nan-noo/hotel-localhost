// 룸서비스 힌트 카드 그리기(정적·서버 두 버전이 같이 쓴다). 엔진 ui.js가 H.hintArt·H.hintFocus를 부른다.
// 게임 쪽이 줄 것: H.hintBook(문구), H.hintSource(지금 stage 고르기), H.hintActions(데려다주기), H.hintAlias(focus 이름 바꾸기, 선택).
// 게임 전용 그림은 H.hintcard.art(이름, function (c, x, y, w, h, t, pal, art, step) {})로 더한다. art[이름]이 있으면 그 그림을 쓴다.
(function () {
  'use strict';
  var H = window.H;
  var isMac = H.isMac != null ? H.isMac : /Mac|iPhone|iPad|iPod/.test(navigator.platform || navigator.userAgent || '');   // OS 판정은 core.js(H.isMac)
  var EXTRA = {};
  H.hintAlias = H.hintAlias || {};
  // 브라우저 그림의 주소창에 보일 지금 자리
  function here() {
    var r = H.game && H.game.router;
    if (r && r.mode === 'path') return location.pathname.replace(/^\//, '');
    return '#' + (H.nav.id || 'lobby');
  }

  function visible(n) { return n && H.isVisible(n) && H.screenRect(n); }
  function findBy(test) { var out = null; H.scene.root.walk(function (n) { if (!out && test(n) && H.isVisible(n)) out = n; }); return out; }
  // 장면에서 힌트가 가리키는 물체
  H.hintFocus = function (name) {
    var id = H.nav.id;
    if (name === 'openDoor') return H.hall && H.hall.nearestOpen ? H.hall.nearestOpen() : null;
    var al = H.hintAlias || {};
    var a = (al[id] && al[id][name]) || name;
    if (a.indexOf('kind:') === 0) { var k = a.slice(5); return findBy(function (n) { return n.data && n.data.kind === k; }); }
    if (a.indexOf('prefix:') === 0) { var p = a.slice(7); return findBy(function (n) { return n.name && n.name.indexOf(p) === 0 && n.pickable; }); }
    var n = H.scene.find(a);
    return n && H.isVisible(n) ? n : null;
  };

  // ---------- 카드 그림 ----------
  // 화살표 커서(도트). X 잉크, . 종이
  var CUR = ['X', 'XX', 'X.X', 'X..X', 'X...X', 'X....X', 'X.....X', 'X......X', 'X.......X', 'X........X', 'X.....XXXXX', 'X..X..X', 'X.X X..X', 'XX  X..X', 'X    X..X', '     X..X', '      XX'];
  var HAND = ['   XX', '  X..X', '  X..X', '  X..X', '  X..XXX', '  X..X..XXX', 'XXX..X..X..XX', 'X.X.....X..X.X', 'X..X.........X', ' X...........X', '  X..........X', '  X.........X', '   X........X', '    X......X', '    X......X'];
  function bitmap(c, rows, x, y, s, pal) {
    x = Math.round(x); y = Math.round(y);
    rows.forEach(function (r, j) { for (var i = 0; i < r.length; i++) { var ch = r[i]; if (ch === ' ') continue; c.fillStyle = ch === 'X' ? pal.ink : pal.paper; c.fillRect(x + i * s, y + j * s, s, s); } });
  }
  function cursor(c, x, y, pal, s) { bitmap(c, CUR, x, y, s || 2, pal); }
  function hand(c, x, y, pal, s) { bitmap(c, HAND, x, y, s || 2, pal); }
  function rect(c, x, y, w, h, col) { c.fillStyle = col; c.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); }
  function box(c, x, y, w, h, pal, fill, b) { b = b || 2; rect(c, x, y, w, h, pal.ink); rect(c, x + b, y + b, w - b * 2, h - b * 2, fill || pal.paper); }
  function ring(c, x, y, r, col, w) { c.strokeStyle = col; c.lineWidth = w || 2; c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.stroke(); }
  function txt(c, s, x, y, col, size, align) { H.text(c, s, x, y, { color: col, size: size || 12, align: align || 'center' }); }
  function blink(t, f) { return Math.floor(t * (f || 2.5)) % 2 === 0; }
  function keyLabel(k) { return k === 'mod' ? (isMac ? '⌘' : 'Ctrl') : k; }

  // 누르기: 커서가 다가와 꾹 누르고 동그라미가 퍼진다
  function clickAnim(c, x, y, t, pal) {
    var p = (t % 2.2) / 2.2, cx = x, cy = y;
    var ax = cx + 36 * Math.max(0, 1 - p / 0.35), ay = cy + 28 * Math.max(0, 1 - p / 0.35);
    var press = p > 0.4 && p < 0.55;
    if (p > 0.45) { var rr = 4 + (p - 0.45) * 60; if (rr < 26) { ring(c, cx, cy, rr, pal.accent, 3); ring(c, cx, cy, rr, pal.ink, 1); } }
    hand(c, ax - 6, ay - 1 + (press ? 3 : 0), pal, 2);
  }
  // 누르고 있기: 손이 내려와 꾹 누른 채, 둘레 고리가 천천히 차오른다(놓지 않기)
  function holdAnim(c, x, y, t, pal) {
    var p = (t % 3.2) / 3.2, down = p > 0.12 && p < 0.92;
    c.strokeStyle = pal.ink; c.lineWidth = 3; c.beginPath(); c.arc(x, y, 18, 0, Math.PI * 2); c.stroke();
    if (down) { c.strokeStyle = pal.accent; c.lineWidth = 5; c.beginPath(); c.arc(x, y, 18, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.min(1, (p - 0.12) / 0.78)); c.stroke(); }
    hand(c, x - 8, y - (down ? 4 : 16), pal, 2);
  }
  // 끌기: 손이 x0,y0에서 x1,y1로 끌고 간다(trail = 지나간 자리 칠하기)
  function dragAnim(c, x0, y0, x1, y1, t, pal, trail, carry) {
    var p = (t % 2.6) / 2.6, k = H.clamp((p - 0.15) / 0.6, 0, 1); k = k * k * (3 - 2 * k);
    var x = x0 + (x1 - x0) * k, y = y0 + (y1 - y0) * k;
    if (trail && k > 0) { c.globalAlpha = 0.55; rect(c, Math.min(x0, x), y0 - 7, Math.abs(x - x0), 14, pal.accent); c.globalAlpha = 1; }
    if (carry) { box(c, x - 8, y - 8, 16, 16, pal, pal.accent); }
    if (p < 0.15 || p > 0.8) cursor(c, x - 1, y - 1, pal, 2); else hand(c, x - 6, y - 4, pal, 2);
  }

  // maxW(선택)보다 넓으면 긴 이름(윈도우의 Ctrl)만 작은 글씨로 줄이고(키 크기는 그대로), 그래도 넘치면 전체를 반 크기로 그린다.
  function drawKeys(c, keys, cx, cy, t, pal, size, maxW) {
    // 'then'으로 나눈 묶음을 차례로 누른다
    var groups = [[]]; keys.forEach(function (k) { if (k === 'then') groups.push([]); else groups[groups.length - 1].push(k); });
    size = size || 24;
    var mc = H.canvas(1, 1).getContext('2d');
    function plan(sz, narrow) {
      var kh = sz + 14, ws = [], ls = [], total = 0;
      groups.forEach(function (g, gi) {
        g.forEach(function (k) {
          var lab = keyLabel(k), s = narrow && lab.length > 1 ? Math.round(sz / 2) : sz;
          var w = Math.max(kh, H.measure(mc, lab, s) + (s < sz ? 12 : 16)); ws.push(w); ls.push(s); total += w + 6;
        });
        if (gi < groups.length - 1) total += 22;
      });
      return { kh: kh, ws: ws, ls: ls, total: total - 6 };
    }
    var pl = plan(size, false);
    if (maxW && pl.total > maxW) pl = plan(size, true);
    if (maxW && pl.total > maxW) pl = plan(Math.round(size / 2), false);
    var kh = pl.kh, gap = 6, ws = pl.ws, total = pl.total;
    var x = Math.round(cx - total / 2), y = Math.round(cy - kh / 2), wi = 0;
    var per = 1.4, cycle = per * groups.length + 0.6, tt = t % cycle;
    groups.forEach(function (g, gi) {
      var g0 = gi * per;
      g.forEach(function (k, ki) {
        var ls = pl.ls[wi], w = ws[wi++], down = tt > g0 + ki * 0.3 && tt < g0 + per - 0.15;
        var dy = down ? 3 : 0;
        rect(c, x, y + 4, w, kh, pal.ink);                                     // 키 옆면
        box(c, x, y + dy, w, kh, pal, down ? pal.accent : pal.paper, 2);
        txt(c, keyLabel(k), x + w / 2, y + dy + Math.round((kh - ls) / 2), pal.ink, ls);
        x += w + gap;
        if (ki < g.length - 1) { txt(c, '+', x - gap / 2, y + kh / 2 - 6, pal.ink, 12); }
      });
      if (gi < groups.length - 1) { H.glyph.arrow(c, x - 2, y + kh / 2, x + 14, y + kh / 2, { ink: pal.ink, head: 5, width: 2 }); x += 22; }
    });
  }

  // 브라우저 윗부분: 탭 줄 + 뒤로·앞으로·새로고침 + 주소창. hi: 'back'|'forward'|'reload'|'address'|'tabs'
  function drawBrowser(c, x, y, w, h, t, pal, art) {
    var hi = art.browser, on = blink(t, 2.2);
    rect(c, x, y, w, h, pal.ink); rect(c, x + 2, y + 2, w - 4, h - 4, pal.paper);
    // 탭 줄
    var th = 22, tw = Math.min(84, (w - 16) / 2);
    rect(c, x + 2, y + 2, w - 4, th, pal.ink);
    var tabs = hi === 'tabs' ? 2 : 1;
    for (var i = 0; i < tabs; i++) {
      var tx = x + 6 + i * (tw + 4), active = i === (hi === 'tabs' ? 1 : 0);
      rect(c, tx, y + 5, tw, th - 3, active ? pal.paper : pal.ink); rect(c, tx, y + 5, tw, 1, pal.paper); rect(c, tx, y + 5, 1, th - 3, pal.paper); rect(c, tx + tw - 1, y + 5, 1, th - 3, pal.paper);
      var title = '호텔';
      if (hi === 'tabs' && i === 0 && art.title && (t % 3) > 1.4) title = art.title;
      if (hi === 'tabs' && i === 1) title = '새 탭';
      rect(c, tx + 5, y + 10, 8, 8, active ? pal.ink : pal.paper);
      txt(c, title, tx + 17, y + 8, active ? pal.ink : (hi === 'tabs' && i === 0 && art.title && (t % 3) > 1.4 ? pal.accent : pal.paper), 12, 'left');
    }
    if (hi === 'tabs') { var bx = x + 6 + tw * 0.5; if (on) { c.strokeStyle = pal.accent; c.lineWidth = 2; c.strokeRect(x + 6, y + 4, tw, th); } H.glyph.arrow(c, x + 6 + tw + 4 + tw / 2, y + th + 18, bx, y + th + 18, { ink: pal.ink, head: 5 }); }
    // 도구 줄
    var ty = y + th + 6, bs = 22;
    var btns = [['back', '←'], ['forward', '→'], ['reload', '↻']];
    btns.forEach(function (b, i) {
      var bx = x + 8 + i * (bs + 4), lit = hi === b[0] || (hi === 'stop' && b[0] === 'reload');
      if (lit && on) { rect(c, bx - 2, ty - 2, bs + 4, bs + 4, pal.accent); }
      if (lit) { box(c, bx, ty, bs, bs, pal, on ? pal.accent : pal.paper, 2); }
      if (b[0] === 'reload' && hi === 'stop') {
        // 로딩 중: 새로고침 자리에 ✕(로딩 중지)
        c.strokeStyle = pal.ink; c.lineWidth = 2; c.beginPath(); c.moveTo(bx + 6, ty + 6); c.lineTo(bx + bs - 6, ty + bs - 6); c.moveTo(bx + bs - 6, ty + 6); c.lineTo(bx + 6, ty + bs - 6); c.stroke();
      } else if (b[0] === 'reload') {
        var a0 = lit ? t * 4 : 0; c.strokeStyle = pal.ink; c.lineWidth = 2; c.beginPath(); c.arc(bx + bs / 2, ty + bs / 2, 6, a0, a0 + 4.8); c.stroke();
        rect(c, bx + bs / 2 + Math.cos(a0 + 4.8) * 6 - 2, ty + bs / 2 + Math.sin(a0 + 4.8) * 6 - 2, 4, 4, pal.ink);
      } else H.glyph.arrow(c, b[0] === 'back' ? bx + 17 : bx + 5, ty + bs / 2, b[0] === 'back' ? bx + 5 : bx + 17, ty + bs / 2, { ink: pal.ink, head: 5, width: 2 });
    });
    // 주소창
    var ax = x + 8 + 3 * (bs + 4) + 4, aw = x + w - 8 - ax;
    var lit2 = hi === 'address';
    if (aw < 60) { rect(c, x + 2, ty + bs + 6, w - 4, 1, pal.ink); var tg0 = hi === 'back' ? 0 : hi === 'forward' ? 1 : (hi === 'reload' || hi === 'stop') ? 2 : -1; if (tg0 >= 0) clickAnim(c, x + 8 + tg0 * (bs + 4) + bs / 2, ty + bs / 2, t, pal); return; }
    box(c, ax, ty, aw, bs, pal, pal.paper, lit2 && on ? 3 : 1);
    // 칸보다 길면 앞쪽 주소 이름을 통째로 줄인다(localhost/ → …/). 한 글자만 잘려 'ocalhost/'처럼 보이지 않게.
    // 그래도 넘치면 끝이 보이게 왼쪽으로 민다(실제 주소창처럼). 칸 밖은 잘라 낸다
    var enterW = lit2 && art.to ? 14 : 0, room = aw - 10 - enterW;
    var longest = lit2 && art.to ? (art.from.length > art.to.length ? art.from : art.to) : (art.from || here());   // 바꾸는 동안 글자가 흔들리지 않게 긴 쪽에 맞춤
    var host = H.measure(c, 'localhost/' + longest, 12) > room ? '…/' : 'localhost/';
    var url = host + (art.from || here());
    if (lit2 && art.to) {
      var p = t % 4;
      if (p < 1.6) url = host + art.from;   // 1~1.6초: 선택 표시는 아래에서(밀린 만큼 같이)
      else { var n = Math.min(art.to.length, Math.floor((p - 1.6) * 6)); url = host + art.to.slice(0, n) + (blink(t, 4) ? '|' : ''); }
    }
    var shift = Math.max(0, Math.ceil(H.measure(c, host + longest, 12)) - room);
    c.save(); c.beginPath(); c.rect(ax + 2, ty + 1, aw - 4 - enterW, bs - 2); c.clip();
    if (lit2 && art.to && (t % 4) >= 1 && (t % 4) < 1.6) rect(c, ax + 4 + H.measure(c, host, 12) - shift, ty + 5, H.measure(c, art.from, 12), 13, pal.accent);
    txt(c, url, ax + 5 - shift, ty + 5, pal.ink, 12, 'left');
    c.restore();
    if (lit2 && art.to && (t % 4) > 3.2) { txt(c, '↵', ax + aw - 14, ty + 5, pal.accent, 12); }   // ⏎는 Galmuri에 없어 OS 글꼴로 바뀐다
    // 아래 내용 자리
    rect(c, x + 2, ty + bs + 6, w - 4, 1, pal.ink);
    // 손가락이 강조한 곳을 누른다
    var tgt = null;
    if (hi === 'back') tgt = [x + 8 + bs / 2, ty + bs / 2];
    if (hi === 'forward') tgt = [x + 8 + bs + 4 + bs / 2, ty + bs / 2];
    if (hi === 'reload' || hi === 'stop') tgt = [x + 8 + 2 * (bs + 4) + bs / 2, ty + bs / 2];
    if (hi === 'address') tgt = [ax + 12, ty + bs / 2];   // 왼쪽 끝을 누른다(오른쪽의 새 주소 #1004를 손·동그라미가 가리지 않게)
    if (tgt) clickAnim(c, tgt[0], tgt[1], t, pal);
  }

  // 마우스 휠: 굴리면 복도가 다가온다
  function drawWheel(c, x, y, w, h, t, pal) {
    var mx = x + w * 0.25, my = y + h / 2;
    // 복도(오른쪽): 원근 사각형이 다가온다
    var vx = x + w * 0.68, vy = y + h * 0.48;
    for (var i = 0; i < 4; i++) {
      var z = ((i + (t * 0.9) % 1) / 4), s = 0.15 + z * 0.85;
      c.strokeStyle = pal.ink; c.lineWidth = 1; c.strokeRect(Math.round(vx - 52 * s), Math.round(vy - 40 * s), Math.round(104 * s), Math.round(80 * s));
      if (i % 2 === 0) rect(c, vx - 52 * s + 3, vy - 30 * s, 10 * s + 1, 70 * s, z > 0.5 ? pal.accent : pal.ink);
    }
    box(c, vx - 7, vy - 7, 14, 14, pal, pal.ink, 1);
    // 마우스
    var bw = 46, bh = 66;
    c.fillStyle = pal.ink; c.beginPath(); c.ellipse(mx, my, bw / 2 + 2, bh / 2 + 2, 0, 0, Math.PI * 2); c.fill();
    c.fillStyle = pal.paper; c.beginPath(); c.ellipse(mx, my, bw / 2, bh / 2, 0, 0, Math.PI * 2); c.fill();
    rect(c, mx - 1, my - bh / 2, 2, bh * 0.42, pal.ink);
    rect(c, mx - 6, my - 25, 12, 22, pal.ink); rect(c, mx - 4, my - 23, 8, 18, pal.accent);
    var off = Math.floor(t * 14) % 6;
    for (var j = -1; j < 4; j++) { var yy = my - 23 + j * 6 + off; if (yy > my - 24 && yy < my - 5) rect(c, mx - 4, yy, 8, 2, pal.ink); }
    H.glyph.arrow(c, mx + 30, my - 18, mx + 30, my + 10, { ink: pal.ink, head: 6, width: 3 });
  }
  // 작은 창 끌기
  function drawWindowDrag(c, x, y, w, h, t, pal) {
    rect(c, x, y, w, h, pal.ink); rect(c, x + 2, y + 2, w - 4, h - 4, pal.paper);
    ui_checker(c, x + 2, y + 2, w - 4, h - 4, pal);
    var p = (t % 3) / 3, k = H.clamp((p - 0.1) / 0.7, 0, 1); k = k * k * (3 - 2 * k);
    var ww = 70, wh = 48, wx = x + 10 + (w - ww - 20) * k, wy = y + 14 + Math.sin(k * Math.PI) * 18;
    rect(c, wx + 3, wy + 3, ww, wh, pal.ink);
    box(c, wx, wy, ww, wh, pal, pal.paper, 2); rect(c, wx, wy, ww, 10, pal.ink); rect(c, wx + ww - 9, wy + 2, 6, 6, pal.paper);
    // 창 속 풍경(창이 움직이면 풍경도 다르게 보인다): 길과 트럭
    var sx = wx - x;
    rect(c, wx + 2, wy + 34, ww - 4, 2, pal.ink);
    var tx = wx + 12 + ((60 - sx * 0.4) % 40 + 40) % 40;
    rect(c, Math.min(tx, wx + ww - 22), wy + 24, 18, 10, pal.accent); rect(c, Math.min(tx, wx + ww - 22), wy + 24, 18, 2, pal.ink);
    if (p < 0.1 || p > 0.8) cursor(c, wx + 30, wy + 3, pal, 2); else hand(c, wx + 24, wy - 2, pal, 2);
  }
  function ui_checker(c, x, y, w, h, pal) { c.globalAlpha = 0.25; c.fillStyle = pal.ink; for (var j = 0; j < h; j += 2) for (var i = (j >> 1) % 2 * 2; i < w; i += 4) c.fillRect(x + i, y + j, 1, 1); c.globalAlpha = 1; }
  // 와이파이 켬/끔
  function drawWifi(c, cx, cy, t, pal, mode) {
    var p = (t % 3) / 3, on = mode === 'off' ? p < 0.45 : p > 0.55;
    c.lineWidth = 6; c.strokeStyle = on ? pal.ink : pal.ink;
    c.globalAlpha = on ? 1 : 0.25;
    for (var i = 1; i <= 3; i++) { c.beginPath(); c.arc(cx, cy + 18, i * 14, -Math.PI * 0.75, -Math.PI * 0.25); c.stroke(); }
    rect(c, cx - 4, cy + 14, 8, 8, pal.ink);
    c.globalAlpha = 1;
    if (!on) { c.strokeStyle = pal.accent; c.lineWidth = 5; c.beginPath(); c.moveTo(cx - 30, cy - 28); c.lineTo(cx + 30, cy + 24); c.stroke(); c.strokeStyle = pal.ink; c.lineWidth = 1; c.beginPath(); c.moveTo(cx - 30, cy - 28); c.lineTo(cx + 30, cy + 24); c.stroke(); }
    // 스위치
    var sx = cx - 20, sy = cy + 32;
    box(c, sx, sy, 40, 18, pal, on ? pal.accent : pal.paper, 2);
    rect(c, on ? sx + 22 : sx + 4, sy + 4, 14, 10, pal.ink);
    clickAnim(c, sx + 20, sy + 9, (t % 3) + (mode === 'off' ? 0.9 : 2.2) - 1.35, pal);
  }
  // 지배인(글자 커서 손님) 얼굴
  function drawManager(c, cx, cy, t, pal) {
    var b = Math.round(Math.sin(t * 2.4) * 2);
    rect(c, cx - 26, cy - 44 + b, 52, 10, pal.ink); rect(c, cx - 7, cy - 36 + b, 14, 74, pal.ink); rect(c, cx - 26, cy + 34 + b, 52, 10, pal.ink);
    rect(c, cx - 5, cy - 34 + b, 10, 70, pal.paper);
    rect(c, cx - 3, cy - 22 + b, 2, 4, pal.ink); rect(c, cx + 2, cy - 22 + b, 2, 4, pal.ink);
    if (blink(t, 0.6) || (t % 1.6) > 0.15) {} else { rect(c, cx - 3, cy - 22 + b, 7, 4, pal.paper); rect(c, cx - 3, cy - 20 + b, 7, 1, pal.ink); }
    // 나비넥타이
    c.fillStyle = pal.accent; c.beginPath(); c.moveTo(cx, cy - 8 + b); c.lineTo(cx - 12, cy - 15 + b); c.lineTo(cx - 12, cy - 1 + b); c.closePath(); c.fill();
    c.beginPath(); c.moveTo(cx, cy - 8 + b); c.lineTo(cx + 12, cy - 15 + b); c.lineTo(cx + 12, cy - 1 + b); c.closePath(); c.fill();
    rect(c, cx - 3, cy - 11 + b, 6, 6, pal.ink);
  }
  function drawTool(c, cx, cy, t, pal) {
    // 쟁반 위 선물 상자(대체 도구)
    var b = Math.round(Math.abs(Math.sin(t * 3)) * -4);
    c.fillStyle = pal.ink; c.beginPath(); c.ellipse(cx, cy + 30, 52, 9, 0, 0, Math.PI * 2); c.fill();
    c.fillStyle = pal.paper; c.beginPath(); c.ellipse(cx, cy + 28, 50, 7, 0, 0, Math.PI * 2); c.fill();
    box(c, cx - 24, cy - 14 + b, 48, 40, pal, pal.paper, 2); rect(c, cx - 3, cy - 14 + b, 6, 40, pal.accent); rect(c, cx - 24, cy - 2 + b, 48, 6, pal.accent);
    rect(c, cx - 14, cy - 24 + b, 10, 10, pal.accent); rect(c, cx + 4, cy - 24 + b, 10, 10, pal.accent);
    for (var i = 0; i < 4; i++) { var a = t * 2 + i * 1.6, r = 40 + (i % 2) * 8; if (blink(t + i * 0.3, 3)) rect(c, cx + Math.cos(a) * r - 2, cy - 4 + Math.sin(a) * 22 - 2, 4, 4, pal.accent); }
  }
  function drawWalk(c, x, y, w, h, t, pal) {
    // 발자국이 오른쪽으로
    for (var i = 0; i < 5; i++) {
      var on = ((t * 3) % 6) > i;
      if (!on) continue;
      var fx = x + 22 + i * 30, fy = y + h / 2 + (i % 2 ? 10 : -10);
      c.fillStyle = pal.ink; c.beginPath(); c.ellipse(fx, fy, 9, 5, 0, 0, Math.PI * 2); c.fill();
      rect(c, fx + 9, fy - 4, 4, 3, pal.ink); rect(c, fx + 9, fy + 1, 4, 3, pal.ink);
    }
    H.glyph.arrow(c, x + w - 40, y + h / 2, x + w - 8, y + h / 2, { ink: pal.accent, head: 10, width: 6 });
  }
  function extraKey(art) { for (var k in EXTRA) if (art[k]) return k; return null; }
  function drawArtOnly(c, x, y, w, h, t, pal, art, s) {
    var ek = extraKey(art);
    if (ek) { EXTRA[ek](c, x, y, w, h, t, pal, art, s); return; }
    if (art.browser && art.wifi) { drawWifi(c, x + w * 0.24, y + h * 0.42, t, pal, art.wifi); drawBrowser(c, x + w * 0.5, y + 14, w * 0.46, 62, t, pal, art); return; }
    if (art.browser) { drawBrowser(c, x + 6, y + 10, w - 12, Math.min(h - 20, 66), t, pal, art); return; }
    if (art.wifi) { drawWifi(c, x + w / 2, y + h * 0.42, t, pal, art.wifi); return; }
    if (art.wheel) { drawWheel(c, x, y, w, h, t, pal); return; }
    if (art.windowDrag) { drawWindowDrag(c, x + 6, y + 6, w - 12, h - 12, t, pal); return; }
    if (art.keys) { drawKeys(c, art.keys, x + w / 2, y + h / 2, t, pal, 24, w - 8); return; }
    if (art.click) { box(c, x + w / 2 - 34, y + h / 2 - 22, 68, 44, pal, pal.paper, 2); clickAnim(c, x + w / 2, y + h / 2, t, pal); return; }
    if (art.hold) { box(c, x + w / 2 - 34, y + h / 2 - 22, 68, 44, pal, pal.paper, 2); holdAnim(c, x + w / 2, y + h / 2, t, pal); return; }
    if (art.drag || art.dragTo) { dragAnim(c, x + 30, y + h / 2, x + w - 40, y + h / 2, t, pal, false, true); return; }
  }

  // 카드 그림 그리기(ui.js가 매 프레임 부른다). photo: 지금 화면에서 오린 사진(없으면 null), at: 사진 속 물체 자리
  H.hintArt = function (c, W, Hh, t, pal, s, photo, at) {
    var art = s.art || {};
    var ek = extraKey(art);
    var hasArt = !!(art.keys || art.browser || art.wifi || art.wheel || art.windowDrag || ek);
    if (photo) {
      var split = art.browser || art.wifi || art.wheel || art.windowDrag || ek;
      var pw = split ? Math.round(W * 0.46) : W;
      c.imageSmoothingEnabled = false;
      c.drawImage(photo, (W - pw) / 2, 0, pw, Hh, 0, 0, pw, Hh);
      var ax = at ? at.x - (W - pw) / 2 : pw / 2, ay = at ? at.y : Hh / 2;
      // 물체 둘레 반짝 테두리
      if (at && blink(t, 1.8)) { c.strokeStyle = pal.accent; c.lineWidth = 2; c.strokeRect(Math.round(ax - at.w / 2 - 4), Math.round(ay - at.h / 2 - 4), Math.round(at.w + 8), Math.round(at.h + 8)); }
      if (art.click) clickAnim(c, ax, ay, t, pal);
      if (art.hold) holdAnim(c, ax, ay, t, pal);
      if (art.drag) dragAnim(c, ax - Math.min(60, (at ? at.w : 60) / 2), ay, ax + Math.min(60, (at ? at.w : 60) / 2), ay, t, pal, art.drag === 'notice', false);
      if (art.dragTo) dragAnim(c, Math.max(14, ax - 60), Math.min(Hh - 16, ay + 30), ax, ay, t, pal, false, true);
      rect(c, pw, 0, 2, Hh, pal.ink);
      if (split) { rect(c, pw + 2, 0, W - pw - 2, Hh, pal.paper); drawArtOnly(c, pw + 2, 0, W - pw - 2, Hh, t, pal, art, s); }
      else if (art.keys) {
        c.globalAlpha = 0.85; rect(c, 0, Hh - 46, W, 46, pal.paper); c.globalAlpha = 1; rect(c, 0, Hh - 46, W, 2, pal.ink);
        drawKeys(c, art.keys, W / 2, Hh - 24, t, pal, 24, W - 8);
      }
      return;
    }
    if (hasArt || art.click || art.hold || art.drag || art.dragTo) { drawArtOnly(c, 0, 0, W, Hh, t, pal, art, s); return; }
    if (s.tool) { drawTool(c, W / 2, Hh / 2, t, pal); return; }
    if (s.action) { drawWalk(c, 0, 0, W, Hh, t, pal); return; }
    drawManager(c, W / 2, Hh / 2 + 4, t, pal);
  };

  // ---------- 서버 버전에서 쓰는 그림(어느 게임이나 쓸 수 있다) ----------
  // 브라우저 자체 로그인 창: 두 칸은 비워 두고 '취소'를 누른다
  EXTRA.dialogCancel = function (c, x, y, w, h, t, pal) {
    var dw = Math.min(w - 20, 230), dh = Math.min(h - 16, 120), dx = x + (w - dw) / 2, dy = y + (h - dh) / 2;
    box(c, dx, dy, dw, dh, pal, pal.paper, 2);
    rect(c, dx + 2, dy + 2, dw - 4, 18, pal.ink); txt(c, '로그인', dx + 10, dy + 4, pal.paper, 12, 'left');
    box(c, dx + 14, dy + 28, dw - 28, 18, pal, pal.paper, 1); box(c, dx + 14, dy + 52, dw - 28, 18, pal, pal.paper, 1);
    var bw = 62, by = dy + dh - 30, okx = dx + dw - 14 - bw, cx = okx - 8 - bw;
    box(c, okx, by, bw, 22, pal, pal.paper, 1); txt(c, '확인', okx + bw / 2, by + 5, pal.ink, 12);
    var on = blink(t, 2.2);
    box(c, cx, by, bw, 22, pal, on ? pal.accent : pal.paper, 2); txt(c, '취소', cx + bw / 2, by + 5, pal.ink, 12);
    clickAnim(c, cx + bw / 2, by + 11, t, pal);
  };
  // 시크릿 창(모자와 안경)으로 같은 주소 열기
  EXTRA.incognito = function (c, x, y, w, h, t, pal) {
    var ww = Math.min(150, w * 0.46), wh = Math.min(h - 24, 100);
    function win(px, py, dark) {
      box(c, px, py, ww, wh, pal, pal.paper, 2); rect(c, px + 2, py + 2, ww - 4, 16, dark ? pal.ink : pal.paper); rect(c, px + 2, py + 18, ww - 4, 2, pal.ink);
      box(c, px + 8, py + 26, ww - 16, 16, pal, pal.paper, 1); txt(c, '/206/…', px + 12, py + 28, pal.ink, 12, 'left');
    }
    var lx = x + w * 0.06, rx = x + w * 0.94 - ww, wy = y + (h - wh) / 2;
    win(lx, wy, false); win(rx, wy, true);
    // 모자와 안경 아이콘
    var ix = rx + ww / 2, iy = wy + wh * 0.68;
    rect(c, ix - 16, iy - 10, 32, 3, pal.ink); rect(c, ix - 9, iy - 20, 18, 10, pal.ink);
    ring(c, ix - 8, iy + 4, 5, pal.ink, 2); ring(c, ix + 8, iy + 4, 5, pal.ink, 2); rect(c, ix - 3, iy + 3, 6, 2, pal.ink);
    if (blink(t, 1.5)) H.glyph.arrow(c, lx + ww + 6, wy + wh / 2, rx - 6, wy + wh / 2, { ink: pal.accent, head: 8, width: 4 });
  };

  H.hintcard = {
    art: function (name, fn) { EXTRA[name] = fn; },
    tools: { rect: rect, box: box, ring: ring, txt: txt, blink: blink, cursor: cursor, hand: hand, clickAnim: clickAnim, holdAnim: holdAnim, dragAnim: dragAnim, browser: drawBrowser, keyLabel: keyLabel }
  };
})();
