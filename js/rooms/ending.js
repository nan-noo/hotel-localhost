// 엔딩: 현관이 열리고 손님 커서 떼가 밤하늘로(마우스를 따라 무리 짓는 boids) → 숙박 영수증(PNG 저장·인쇄) → 쪽지 링크.
// 쪽지 링크(#note=…)로 들어온 첫 화면에는 문 밑에 쪽지가 끼워진다(H.hooks.homeNote). 규칙은 js/logic/ending.js.
(function () {
  'use strict';
  var E = H.logic.ending;
  var NAME = '공사중';

  // ---------- 쪽지 링크로 들어왔을 때(첫 화면보다 먼저 실행된다) ----------
  (function () {
    var note = E.noteFromHash(location.hash);
    if (/^#?note=/.test(location.hash)) {
      try { history.replaceState(null, '', location.pathname + location.search); } catch (e) {}
    }
    if (note) H.store.session.set('note', note);
  })();
  H.hooks.homeNote = function () { var n = H.store.session.get('note'); return n ? E.cleanNote(n) : null; };
  // 이미 열린 탭의 주소창에 쪽지 링크를 붙여 넣으면 문서는 그대로이고 #만 바뀐다(위 코드는 안 돈다).
  // 그 주소(note=…)로 가려 하면 쪽지를 받아 두고 첫 화면으로 보낸다(2026-12-16 평가 2회차: 같은 브라우저에서 쪽지가 안 보임)
  var baseResolve = H.game.resolve;
  H.game.resolve = function (id, sub, o) {
    if (/^note=/.test(String(id || ''))) {
      var n = E.noteFromHash('#' + id);
      if (n) H.store.session.set('note', n);
      if (/^note=/.test(String(H.nav.target || ''))) H.nav.target = null;   // 첫 화면 문 너머가 다시 쪽지 주소가 되지 않게
      return { route: 'home', opts: { rebuild: true } };   // 첫 화면 문을 열다 온 경우에도 첫 화면을 새로 짓는다
    }
    return baseResolve.apply(this, arguments);
  };

  // ---------- 커서 그림(낮은 해상도 픽셀) ----------
  var SPR = {
    'default': ['#', '##', '#o#', '#oo#', '#ooo#', '#oooo#', '#ooooo#', '#oo###', '#o#o#', '##.#o#', '....##'],
    text: ['###.###', '...#', '...#', '...#', '...#', '...#', '...#', '...#', '###.###'],
    pointer: ['..##', '.#oo#', '.#oo#', '.#oo###', '##oo#oo##', '#ooooooo#', '#ooooooo#', '.#ooooo#', '..#####'],
    wait: ['#######', '#ooooo#', '.#ooo#', '..#o#', '...#', '..#o#', '.#ooo#', '#ooooo#', '#######'],
    move: ['....#', '...#o#', '..#ooo#', '#..#o#..#', '#ooo#ooo#', '#..#o#..#', '..#ooo#', '...#o#', '....#'],
    'not-allowed': ['..####', '.#oooo#', '#oo##oo#', '#o#.##o#', '#o##.#o#', '#oo##oo#', '.#oooo#', '..####'],
    'zoom-in': ['.####', '#oooo#', '#o##o#', '#oooo#', '.####o#', '.....#o#', '......##'],
    help: ['#', '##..###', '#o#....#', '#oo#..#', '#ooo#.#', '#oooo#', '#o##', '##', '......#'],
    copy: ['#', '##', '#o#', '#oo#', '#ooo#', '#oo###.#', '#o#..###', '##....#'],
    progress: ['#', '##', '#o#', '#oo#', '#ooo#', '#oo###', '#o#.###', '##.#.#.#', '.....###']
  };
  var KINDS = Object.keys(SPR);
  var FILL = { 'default': '#ffffff', text: '#ffcc66', pointer: '#ffff33', wait: '#cc99ff', move: '#99ccff', 'not-allowed': '#ff6666', 'zoom-in': '#66ffcc', help: '#ff9966', copy: '#99ff99', progress: '#ffccff' };
  var sprites = null;
  function makeSprites() {
    if (sprites) return sprites;
    sprites = {};
    KINDS.forEach(function (k) {
      var rows = SPR[k], w = Math.max.apply(null, rows.map(function (r) { return r.length; }));
      [1, 2].forEach(function (s) {
        sprites[k + s] = H.canvas(w * s + 2, rows.length * s + 2, function (c) {
          rows.forEach(function (r, j) {
            for (var i = 0; i < r.length; i++) {
              if (r[i] === '#') c.fillStyle = '#000000'; else if (r[i] === 'o') c.fillStyle = FILL[k]; else continue;
              c.fillRect(1 + i * s, 1 + j * s, s, s);
            }
          });
        });
      });
    });
    return sprites;
  }

  var R = {};

  function skyTex() {
    return H.tex(H.canvas(128, 64, function (c, w, h) {
      var g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#000033'); g.addColorStop(1, '#003366');
      c.fillStyle = g; c.fillRect(0, 0, w, h);
      var r = H.rng(2006);
      for (var i = 0; i < 90; i++) { c.fillStyle = r() < 0.15 ? '#ffff99' : '#ffffff'; c.fillRect(Math.floor(r() * w), Math.floor(r() * h * 0.9), 1, 1); }
    }));
  }

  function buildScene(short) {
    var S = H.scene;
    S.ambient = [0.3, 0.3, 0.42]; S.fog = 0.0; S.look = { exposure: 1.05, gamma: 1, ao: 0.6, darkEdge: 0.3, bg: 0 };
    S.lamp = { on: true, intensity: 0.5, range: 3, color: [1, 0.95, 0.85], accent: 0, offset: 0.6, follow: 10 };
    S.shadow = { pos: [0, 2.8, 3], target: [0, 0.5, 0], fov: 90, range: 9, intensity: 0.6, color: [1, 0.9, 0.75], accent: 0 };
    // 밤하늘과 언덕(현관 밖)
    var sky = H.plane(90, 45, { name: 'sky', pos: [0, 14, -30], albedo: 1, unlit: true, outline: false, castShadow: false });
    sky.mat.map = skyTex(); S.add(sky);
    S.add(H.sphere(1.2, 16, 10, { name: 'moon', pos: [-7, 11, -28], albedo: [1, 1, 0.75], unlit: true, glow: 0.6 }));
    S.add(H.plane(80, 40, { up: true, pos: [0, -0.01, -18], albedo: [0.1, 0.15, 0.3] }));
    [[-9, -16, 5], [6, -20, 7], [16, -14, 4]].forEach(function (h) { S.add(H.sphere(h[2], 16, 8, { hemi: true, pos: [h[0], -0.5, h[1]], albedo: [0.05, 0.1, 0.25] })); });
    // 로비 현관 벽과 두 짝 문
    var top = 2.5, hw = 0.95;
    S.add(H.box(6, 3.2, 0.25, { pos: [-(hw + 3), 1.6, 0], albedo: [0.55, 0.45, 0.35] }));
    S.add(H.box(6, 3.2, 0.25, { pos: [hw + 3, 1.6, 0], albedo: [0.55, 0.45, 0.35] }));
    S.add(H.box(hw * 2, 3.2 - top, 0.25, { pos: [0, top + (3.2 - top) / 2, 0], albedo: [0.55, 0.45, 0.35] }));
    S.add(H.plane(8, 6, { up: true, pos: [0, 0, 3], albedo: [0.5, 0.3, 0.2] }));
    R.leaves = [-1, 1].map(function (s) {
      var hinge = H.group({ pos: [s * hw, 0, 0] });
      var leaf = H.group({ pos: [-s * hw / 2, 0, 0] });
      leaf.add(H.box(hw - 0.02, top - 0.02, 0.06, { pos: [0, top / 2, 0], albedo: [0.45, 0.3, 0.18] }));
      leaf.add(H.box(hw - 0.3, top - 0.8, 0.07, { pos: [0, top / 2 + 0.15, 0], albedo: [0.4, 0.6, 0.8], emissive: 0.15 }));
      leaf.add(H.box(0.04, 0.3, 0.1, { pos: [s * (-hw / 2 + 0.15), 1.05, 0.05], albedo: [1, 0.85, 0.3] }));
      hinge.add(leaf); S.add(hinge);
      return { hinge: hinge, s: s };
    });
    // 넘김식 계수기: 0
    var flap = H.canvasPlane(24, 36, function (c) { H.drawFlap(c, 0, 0, 24, 36, 0, 0, 0, { ink: '#111', paper: '#eee' }); }, { name: 'flap0', scale: 0.012, pos: [1.6, 1.6, 0.14], albedo: 1, emissive: 0.4 });
    S.add(H.box(0.34, 0.5, 0.06, { pos: [1.6, 1.6, 0.12], albedo: 0.3 })); S.add(flap);
    S.light({ pos: [0, 2.6, 2.2], intensity: 0.6, range: 4, accent: 0.1, color: [1, 0.85, 0.6] });
    R.night = S.light({ pos: [0, 2, -3], intensity: 0.0, range: 7, accent: 0.2, color: [0.6, 0.7, 1] });
    if (short) {
      R.leaves.forEach(function (l) { l.hinge.rot[1] = l.s * 1.4; });
      R.night.intensity = 0.8;
      H.camera.set({ pos: [0, 1.6, -4], target: [0, 9, -28], fov: 58, parallax: 0.2 });
    } else {
      // 처음 엔딩: 현관 밖, 밤하늘 아래 지평선을 보다가 올려다본다(현관 두 짝 문은 등 뒤)
      R.leaves.forEach(function (l) { l.hinge.rot[1] = l.s * 1.4; });
      R.night.intensity = 0.8;
      H.camera.set({ pos: [0, 1.6, -4], target: [0, 2.2, -28], fov: 52, parallax: 0.1 });
    }
  }

  // ---------- 커서 떼 ----------
  function startFlock(short) {
    makeSprites();
    var cv = H.el('canvas', 'flock', document.getElementById('overlay'));
    cv.style.cssText = 'position:fixed;inset:0;width:100vw;height:100vh;pointer-events:none;image-rendering:pixelated;z-index:1;';
    var w = H.view.w, h = H.view.h, n = 360;
    var rnd = H.rng(404);
    var flock = E.flock(n, rnd, w, h, KINDS.length);
    flock.forEach(function (b, i) {
      b.born = short ? 0 : 0.2 + (i / n) * 2.6;   // 차례로 날아든다
      if (!short) { b.x = w * (0.1 + rnd() * 0.8); b.y = h + 10 + rnd() * 40; b.vx = (w / 2 - b.x) * 0.5; b.vy = -60 - rnd() * 60; }
    });
    R.flock = { cv: cv, b: flock, t: 0, wander: 0 };
  }
  function tickFlock(dt) {
    var F = R.flock; if (!F) return;
    var cv = F.cv, w = H.view.w, h = H.view.h;
    if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
    F.t += dt;
    var sx = w / H.view.cssW, sy = h / H.view.cssH, target;
    if (R.phase === 'door') {
      var p = H.camera.toScreen([0, 1.4, -2]); target = p ? { x: p.x * sx, y: p.y * sy } : { x: w / 2, y: h / 2 };
    } else if (H.input.inside) target = { x: H.input.x * sx, y: H.input.y * sy };
    else { F.wander += dt * 0.5; target = { x: w * (0.5 + Math.sin(F.wander) * 0.32), y: h * (0.38 + Math.sin(F.wander * 1.7) * 0.18) }; }
    var live = F.b.filter(function (b) { return b.born <= F.t; });
    E.step(live, target, Math.min(dt, 1 / 30), R.phase === 'door' ? { seek: 2.4, maxSpeed: 190 } : null);
    var c = cv.getContext('2d'); c.clearRect(0, 0, w, h);
    live.forEach(function (b) {
      // 화면 밖으로 너무 멀리 가면 반대편에서
      if (R.phase !== 'door') { if (b.x < -30) b.x = w + 20; if (b.x > w + 30) b.x = -20; if (b.y < -30) b.y = h + 20; if (b.y > h + 30) b.y = -20; }
      var big = R.phase === 'door' && b.y > h * 0.7 ? 2 : 1;
      var img = sprites[KINDS[b.kind] + big];
      c.drawImage(img, Math.round(b.x), Math.round(b.y));
    });
    // 날갯짓 소리(가끔)
    if (Math.random() < dt * 3) H.sfx('flap', { pan: (Math.random() - 0.5) });
  }

  // ---------- 영수증 ----------
  function names() {
    var o = {};
    ['403', '409', '304', '301', '408', '413', '451', '503', '404'].forEach(function (id) { var g = H.progress.guest(id); if (g) o[id] = g.name; });
    o['418'] = '주전자';
    return o;
  }
  function receiptData() {
    var s = H.hotel.state();
    var d = E.receipt(s, Date.now(), names());
    d.staff = H.hotel.MAKER || '';           // "담당" 줄(js/game/hotel.js MAKER)
    d.site = H.hotel.SITE || '';             // 맨 아래 웹사이트 줄(js/game/hotel.js SITE)
    d.tip = E.tipLink(H.hotel.TIP_URL);      // "지배인에게 차 한 잔" 후원 줄(js/game/hotel.js TIP_URL). 없으면 숨김
    d.tipQr = E.tipQr(d.tip, H.TIP_QR);      // 그 아래 QR 모듈 줄(js/game/tip-qr.js, tools/make_qr.py). 지금 주소용이 아니면 null(QR 없이 줄만)
    return d;
  }
  var RW = 176;
  // 후원 QR: 네모 모듈 흑백, 로고 없음. 후원 줄 바로 아래 가운데
  var QR_MOD = 2;     // TODO(design): QR 한 모듈 = 캔버스 2픽셀(인쇄 62mm 폭에서 약 0.7mm, QR 한 변 약 20mm)
  var QR_QUIET = 4;   // TODO(design): QR 둘레 밝은 여백(모듈 수). QR 규격의 최소값
  // 후원 줄(13) + QR 칸(여백 포함). 주소가 없으면 0, QR이 없으면 줄만
  function tipHeight(d) { return d.tip ? 13 + (d.tipQr ? (d.tipQr.length + QR_QUIET * 2) * QR_MOD : 0) : 0; }
  // tip: 후원 줄과 QR을 넣을지. 화면·저장 PNG·인쇄 모두 넣는다(2026-12-17 사용자 결정: 종이·그림에서는 링크를 못 누르니 QR로 찍게)
  //   'link' = 화면에 띄우는 영수증(위에 <a>를 덮어 눌린다: 파란 글씨·밑줄), true = 저장 PNG·인쇄(잉크색, 밑줄 없음)
  function receiptHeight(d, tip) { return 214 + (d.staff ? 13 : 0) + (d.site ? 13 : 0) + (tip ? tipHeight(d) : 0) + d.rooms.length * 13 + 66; }
  function drawReceipt(c, d, mode, k, tip) {
    // mode: 'screen'(검은 줄) | 'print'(손글씨). k: 검은 줄이 걷힌 정도(0~1). 돌려주는 값: 후원 줄의 y(없으면 null)
    var w = RW, h = receiptHeight(d, tip), ink = '#222222', off = -new Date().getTimezoneOffset(), tipY = null;
    c.fillStyle = '#fbfaf4'; c.fillRect(0, 0, w, h);
    // 톱니 가장자리
    c.fillStyle = mode === 'print' ? '#ffffff' : '#0a0f1c';
    for (var x = 0; x < w; x += 6) { c.fillRect(x, 0, 3, 2); c.fillRect(x + 3, h - 2, 3, 2); }
    var y = 8;
    function line(l, r, col) { H.text(c, l, 10, y, { color: col || ink }); if (r != null) H.text(c, r, w - 10, y, { color: col || ink, align: 'right' }); y += 13; }
    function rule() { c.fillStyle = '#999'; for (var x2 = 10; x2 < w - 10; x2 += 3) c.fillRect(x2, y + 4, 2, 1); y += 10; }
    H.text(c, '호텔 로컬호스트', w / 2, y, { color: ink, align: 'center' }); y += 13;
    H.text(c, 'HOTEL LOCALHOST', w / 2, y, { color: '#777', align: 'center' }); y += 15;
    rule();
    H.text(c, '숙 박 영 수 증', w / 2, y, { color: ink, align: 'center' }); y += 16;
    line('체크인', E.formatTime(d.checkIn, off).slice(5));
    line('체크아웃', E.formatTime(d.checkOut, off).slice(5));
    line('머문 시간', E.formatDuration(d.stayMs));
    rule();
    d.rooms.forEach(function (r) { line('#' + r.room + ' ' + r.name, E.formatDuration(r.ms)); });
    rule();
    line('룸서비스', d.hints + '회');
    line('따뜻한 차', d.tea + '잔');
    if (tip && d.tip) {
      tipY = y; drawTip(c, y, w, tip === 'link' ? '#2a3a8a' : ink, tip === 'link'); y += 13;
      if (d.tipQr) { y += QR_QUIET * QR_MOD; drawQr(c, d.tipQr, Math.round((w - d.tipQr.length * QR_MOD) / 2), y, ink); y += (d.tipQr.length + QR_QUIET) * QR_MOD; }
    }
    line('남은 손님', '0');
    rule();
    line('합계', '0원');
    if (d.staff) line('담당: ' + d.staff, null, '#777');
    y += 2;
    // 바코드
    c.fillStyle = ink; var r = H.rng(d.checkIn & 0xffff);
    for (x = 24; x < w - 24; x += 2) if (r() < 0.6) c.fillRect(x, y, r() < 0.3 ? 2 : 1, 16);
    y += 24;
    var by = y;
    if (d.site) tinyText(c, d.site, w / 2, h - 15, '#777');   // 진짜 영수증의 웹사이트 줄처럼 작게
    if (mode === 'print') drawNote(c, by, w);
    else {
      if (k > 0) { c.save(); c.globalAlpha = Math.min(1, k * 1.5); drawNote(c, by, w); c.restore(); }
      c.fillStyle = '#000000';
      [[12, 0], [12, 15], [12, 30]].forEach(function (b, i) { var len = (w - 24) * (1 - H.clamp(k * 1.3 - i * 0.15, 0, 1)); if (len > 0) c.fillRect(b[0] + (w - 24 - len), by + b[1], len, 11); });
    }
    return tipY;
  }
  // 영수증 맨 아래 주소 줄용 작은 도트 글자(폭 3, 높이 x=4·위 2·아래 2). Galmuri 12px로는 영수증 폭을 넘는다
  var TINY = {
    a: ['', '', '.##', '#.#', '#.#', '.##'], b: ['#', '#', '##.', '#.#', '#.#', '##.'], c: ['', '', '.##', '#', '#', '.##'],
    e: ['', '', '.#.', '###', '#', '.##'], g: ['', '', '.##', '#.#', '#.#', '.##', '..#', '##.'], h: ['#', '#', '##.', '#.#', '#.#', '#.#'],
    i: ['#', '', '#', '#', '#', '#'], l: ['#', '#', '#', '#', '#', '#'], n: ['', '', '##.', '#.#', '#.#', '#.#'], o: ['', '', '.#.', '#.#', '#.#', '.#.'],
    s: ['', '', '.##', '#', '..#', '##.'], t: ['', '.#', '###', '.#', '.#', '.##'], u: ['', '', '#.#', '#.#', '#.#', '.##'],
    '-': ['', '', '', '', '##'], '.': ['', '', '', '', '', '#'], '/': ['..#', '..#', '.#', '.#', '#', '#']
  };
  function tinyW(ch) { return ch === '.' || ch === 'i' || ch === 'l' ? 1 : ch === '-' ? 2 : 3; }
  function tinyText(c, str, cx, y, col) {
    var chars = Array.from(str);
    if (chars.some(function (ch) { return !TINY[ch]; })) { H.text(c, str, cx, y - 4, { color: col, align: 'center' }); return; }
    var tw = chars.reduce(function (a, ch) { return a + tinyW(ch) + 1; }, -1), x = Math.round(cx - tw / 2);
    c.fillStyle = col;
    chars.forEach(function (ch) {
      TINY[ch].forEach(function (row, j) { for (var i = 0; i < row.length; i++) if (row[i] === '#') c.fillRect(x + i, y + j, 1, 1); });
      x += tinyW(ch) + 1;
    });
  }
  // 후원 줄: "지배인에게 차 한 잔"(점선 밑줄) + 김 나는 찻잔. 누르는 자리는 영수증 위의 <a>(showReceipt)
  // col: 글씨·찻잔 색. underline: 점선 밑줄(눌리는 화면에서만. 저장 PNG·인쇄는 눌리지 않으니 링크처럼 보이지 않게 뺀다)
  function drawTip(c, y, w, col, underline) {
    H.text(c, '지배인에게 차 한 잔', 10, y, { color: col });
    c.fillStyle = col;
    if (underline) {
      var tw = Math.ceil(H.measure(c, '지배인에게 차 한 잔', 12));
      for (var x = 10; x < 10 + tw; x += 2) c.fillRect(x, y + 12, 1, 1);
    }
    var cx = w - 22;
    c.fillRect(cx + 2, y + 1, 1, 2); c.fillRect(cx + 5, y, 1, 2);                 // 김
    c.fillRect(cx, y + 4, 8, 1); c.fillRect(cx, y + 4, 1, 5); c.fillRect(cx + 7, y + 4, 1, 5); c.fillRect(cx + 1, y + 9, 6, 1);   // 잔
    c.fillRect(cx + 8, y + 5, 2, 1); c.fillRect(cx + 9, y + 5, 1, 3); c.fillRect(cx + 8, y + 7, 2, 1);   // 손잡이
    c.fillRect(cx - 2, y + 11, 12, 1);                                              // 받침
  }
  // 후원 QR: '1' 모듈을 잉크색 네모로. 둘레 여백은 종이색 그대로(자리는 tipHeight가 둔다)
  function drawQr(c, rows, x, y, col) {
    c.fillStyle = col;
    rows.forEach(function (row, j) { for (var i = 0; i < row.length; i++) if (row[i] === '1') c.fillRect(x + i * QR_MOD, y + j * QR_MOD, QR_MOD, QR_MOD); });
  }
  // 공사중의 손글씨(인쇄에서만 보인다)
  function drawNote(c, y, w) {
    var lines = ['문 달아 줘서 고마워요!', '또 놀러 오세요 ~', '- ' + NAME + ' ☞'], r = H.rng(17);
    lines.forEach(function (l, j) {
      var x = 14 + j * 6;
      Array.from(l).forEach(function (ch) {
        c.save(); c.translate(x, y + j * 15 + (r() - 0.5) * 2); c.rotate((r() - 0.5) * 0.12 - 0.03);
        H.text(c, ch, 0, 0, { color: '#2a3a8a' }); c.restore();
        x += H.measure(c, ch, 12) + 0.5;
      });
    });
    // 안전모 쓴 손가락 낙서
    c.fillStyle = '#2a3a8a'; c.fillRect(w - 26, y + 26, 10, 1); c.fillRect(w - 24, y + 22, 6, 4);
    c.fillRect(w - 23, y + 28, 2, 7); c.fillRect(w - 23, y + 35, 6, 1); c.fillRect(w - 18, y + 31, 1, 4);
  }

  function icon(draw) { return H.canvas(16, 16, function (c) { c.fillStyle = '#000'; draw(c); }); }
  var ICON = {
    save: function (c) { c.fillRect(2, 2, 12, 12); c.fillStyle = '#fff'; c.fillRect(4, 3, 8, 4); c.fillRect(5, 10, 6, 4); c.fillStyle = '#000'; c.fillRect(9, 4, 2, 2); },
    print: function (c) { c.fillRect(4, 1, 8, 5); c.fillRect(1, 6, 14, 6); c.fillStyle = '#fff'; c.fillRect(5, 2, 6, 4); c.fillRect(4, 10, 8, 5); c.fillStyle = '#000'; c.fillRect(5, 12, 6, 1); c.fillRect(4, 10, 8, 1); c.fillRect(4, 14, 8, 1); c.fillRect(4, 10, 1, 5); c.fillRect(11, 10, 1, 5); },
    door: function (c) { c.fillRect(3, 1, 10, 15); c.fillStyle = '#fff'; c.fillRect(5, 3, 6, 13); c.fillStyle = '#000'; c.fillRect(9, 9, 1, 1); c.fillStyle = '#c90'; c.fillRect(7, 0, 2, 1); },
    link: function (c) { c.fillRect(1, 6, 7, 1); c.fillRect(1, 10, 7, 1); c.fillRect(1, 6, 1, 5); c.fillRect(8, 6, 7, 1); c.fillRect(8, 10, 7, 1); c.fillRect(15, 6, 1, 5); c.fillRect(5, 8, 6, 1); },
    copy: function (c) { c.fillRect(1, 1, 9, 11); c.fillStyle = '#fff'; c.fillRect(2, 2, 7, 9); c.fillStyle = '#000'; c.fillRect(6, 5, 9, 11); c.fillStyle = '#fff'; c.fillRect(7, 6, 7, 9); },
    pen: function (c) { for (var i = 0; i < 10; i++) c.fillRect(3 + i, 12 - i, 2, 2); c.fillRect(2, 13, 2, 2); },
    check: function (c) { for (var i = 0; i < 4; i++) c.fillRect(2 + i, 7 + i, 3, 3); for (i = 0; i < 8; i++) c.fillRect(6 + i, 9 - i, 3, 3); },
    close: function (c) { for (var i = 0; i < 11; i++) { c.fillRect(2 + i, 2 + i, 2, 2); c.fillRect(12 - i, 2 + i, 2, 2); } }
  };
  function btn(parent, ic, label, fn) {
    var b = H.el('button', 'rc-btn', parent); b.type = 'button'; b.setAttribute('aria-label', label);
    var cv = icon(ICON[ic]); cv.className = 'px'; b.appendChild(cv);
    b.addEventListener('click', function (e) { e.stopPropagation(); H.sfx('click'); fn(b); });
    return b;
  }

  // C: 영수증 상태를 담을 곳(엔딩 방은 R, 로비에서 다시 볼 때는 따로). o.close가 있으면 '처음 화면' 대신 '닫기' 단추
  function showReceipt(C, o) {
    C = C || R; o = o || {};
    if (C.panel) return;
    var d = receiptData(), hh = receiptHeight(d, true);
    var st = H.el('style', '', document.head); st.id = 'rc-style';
    st.textContent =
      '.rc{position:fixed;z-index:3;right:4vmin;top:50%;transform:translate(130%,-50%);transition:transform .5s steps(8);display:flex;gap:2vmin;align-items:flex-start;pointer-events:auto;font-family:Galmuri11,monospace;}' +
      '.rc.show{transform:translate(0,-50%);}' +
      '.rc canvas.paper{height:84vh;width:auto;image-rendering:pixelated;display:block;box-shadow:1vmin 1vmin 0 0 rgba(0,0,0,.5);}' +
      '.rc .paper-wrap{position:relative;} .rc .tip{position:absolute;left:0;width:100%;display:block;cursor:pointer;}' +
      '.rc .tip:hover{background:#ffff99;mix-blend-mode:multiply;} .rc .tip:focus-visible{outline:.4vmin dashed #ffd98a;}' +
      '.rc .side{display:flex;flex-direction:column;gap:1.4vmin;}' +
      '.rc-btn{width:8vmin;height:8vmin;padding:1.2vmin;background:#fbfaf4;border:.5vmin solid #000;cursor:pointer;box-shadow:.5vmin .5vmin 0 0 #000;}' +
      '.rc-btn:hover{background:#ffff99;} .rc-btn:focus-visible{outline:.4vmin dashed #ffd98a;} .rc-btn canvas{width:100%;height:100%;}' +
      '.rc .note{display:flex;flex-direction:column;gap:1vmin;width:48vmin;background:#fbfaf4;border:.5vmin solid #000;padding:1.2vmin;box-shadow:.5vmin .5vmin 0 0 #000;}' +
      '.rc .note input{font:inherit;font-size:2.6vmin;border:0;border-bottom:.3vmin dashed #888;background:transparent;color:#222;padding:.6vmin;outline:none;user-select:text;-webkit-user-select:text;cursor:text;}' +
      '.rc .note .row{display:flex;gap:1vmin;align-items:center;} .rc .note .row input{flex:1;min-width:0;}' +
      '.rc .note .rc-btn{width:6vmin;height:6vmin;padding:.8vmin;flex:none;}' +
      '.rc .note input::placeholder{color:#8a8a8a;opacity:1;} .rc .note .cap{font-size:2vmin;line-height:1.5;color:#555;}' +
      // 세로 화면(휴대폰 등): 가로로 늘어놓으면 영수증 왼쪽이 화면 밖으로 잘린다(2026-12-16 사용자 요청) →
      // 영수증을 위, 단추·쪽지를 아래로 쌓고 영수증 폭을 화면에 맞춘다. 누를 것·글자는 손가락 크기 이상으로
      '@media (max-aspect-ratio:1/1){' +
      '.rc{right:auto;left:50%;transform:translate(-50%,150vh);flex-direction:column;align-items:center;gap:1.6vmin;}' +
      '.rc.show{transform:translate(-50%,-50%);}' +
      '.rc canvas.paper{height:auto;width:min(86vw,calc(' + (RW / hh).toFixed(4) + ' * 62vh));}' +
      '.rc .side{flex-direction:row;flex-wrap:wrap;justify-content:center;align-items:center;width:92vw;}' +
      '.rc-btn{width:max(8vmin,44px);height:max(8vmin,44px);}' +
      '.rc .note{width:auto;flex-basis:100%;box-sizing:border-box;}' +
      '.rc .note input{font-size:max(2.6vmin,16px);} .rc .note .cap{font-size:max(2vmin,12px);}' +
      '.rc .note .rc-btn{width:max(6vmin,40px);height:max(6vmin,40px);} .rc .note .px{width:max(3vmin,16px)!important;height:max(3vmin,16px)!important;}' +
      '}' +
      '.rc-print{display:none;}' +
      '@media print{body>*:not(#overlay){display:none!important;} #overlay>*:not(.rc-print){display:none!important;} #overlay{position:static!important;} html,body{background:#fff!important;}' +
      '.rc-print{display:block!important;width:62mm;image-rendering:pixelated;margin:0 auto;} @page{margin:10mm;}}';
    var ov = document.getElementById('overlay');
    var panel = H.el('div', 'rc', ov); panel.setAttribute('role', 'dialog'); panel.setAttribute('aria-label', '숙박 영수증');
    var wrap = H.el('div', 'paper-wrap', panel);
    var cv = H.canvas(RW, hh); cv.className = 'paper';
    wrap.appendChild(cv);
    C.reveal = 0;
    function paint() { return drawReceipt(cv.getContext('2d'), d, 'screen', C.reveal, 'link'); }
    var tipY = paint();
    // 후원 줄과 그 아래 QR을 함께 누르는 자리(새 탭). 주소가 없으면 만들지 않는다
    if (tipY != null) {
      var tip = H.el('a', 'tip', wrap); tip.href = d.tip; tip.target = '_blank'; tip.rel = 'noopener';
      tip.setAttribute('aria-label', '지배인에게 차 한 잔');
      tip.style.top = ((tipY - 1) / hh * 100) + '%'; tip.style.height = ((tipHeight(d) + 1) / hh * 100) + '%';
      tip.addEventListener('click', function (e) { e.stopPropagation(); H.sfx('click'); });
    }
    // 인쇄용(검은 줄 대신 손글씨, 후원 줄·QR 포함). 미리 그려 둔다
    var pc = H.canvas(RW * 4, hh * 4, function (c) { c.imageSmoothingEnabled = false; var t = H.canvas(RW, hh, function (cc) { drawReceipt(cc, d, 'print', 1, true); }); c.drawImage(t, 0, 0, RW * 4, hh * 4); });
    var img = H.el('img', 'rc-print', ov); img.alt = ''; img.src = pc.toDataURL('image/png');
    var side = H.el('div', 'side', panel);
    btn(side, 'save', '저장', function () {
      var plain = H.canvas(RW, hh, function (cc) { drawReceipt(cc, d, 'screen', C.reveal, true); });   // 후원 줄·QR 포함
      var big = H.canvas(RW * 4, hh * 4, function (c) { c.imageSmoothingEnabled = false; c.drawImage(plain, 0, 0, RW * 4, hh * 4); });
      var a = document.createElement('a'); a.download = 'hotel-localhost-receipt.png'; a.href = big.toDataURL('image/png');
      document.body.appendChild(a); a.click(); a.remove();
    });
    btn(side, 'print', '인쇄', function () { try { window.print(); } catch (e) {} });
    if (o.close) btn(side, 'close', '닫기', function () { o.close(); });
    else btn(side, 'door', '처음 화면', function () { goHome(); });
    // 쪽지(파일로 열었으면 숨김)
    if (location.protocol !== 'file:') {
      var note = H.el('div', 'note', side);
      var row = H.el('div', 'row', note);
      var pen = icon(ICON.pen); pen.className = 'px'; pen.style.width = '3vmin'; pen.style.height = '3vmin'; row.appendChild(pen);
      var inp = H.el('input', '', row); inp.type = 'text'; inp.maxLength = 60; inp.setAttribute('aria-label', '쪽지'); inp.autocomplete = 'off';
      // 무엇을 하는 칸인지(2026-12-16 사용자 요청: 연필·빈칸만으로는 뭔지 모름. 문구는 사용자가 고름)
      inp.placeholder = '다음 손님에게 남길 쪽지';
      inp.addEventListener('keydown', function (e) {
        e.stopPropagation();
        if (H.logic.keys.shortcut(e, 'a')) { e.preventDefault(); inp.select(); return; }   // ⌘A·Ctrl+A = 칸 안 전체 선택
        if (e.key === 'Enter') make();
      });
      btn(row, 'link', '쪽지 링크 만들기', function () { make(); });
      var out = H.el('div', 'row', note); out.style.display = 'none';
      var link = H.el('input', '', out); link.type = 'text'; link.readOnly = true; link.setAttribute('aria-label', '쪽지 링크');
      btn(out, 'copy', '복사', function (b) {
        link.select();
        // 복사했다는 표시: 누르자마자 단추 그림이 체크로 바뀌고 초록, 링크 칸이 노랗게 1.6초(2026-12-16 평가 3회차: 0.6초 초록뿐이라 못 봄).
        // 클립보드가 막혀도 링크는 선택된 채라 ⌘C·Ctrl+C로 복사할 수 있다
        var cv = b.querySelector('canvas'), cx = cv.getContext('2d');
        cx.clearRect(0, 0, 16, 16); cx.fillStyle = '#000'; ICON.check(cx);
        b.style.background = '#99ff99'; link.style.background = '#ffff99';
        if (b.animate && !H.prefs.reduceMotion) b.animate([{ transform: 'translateY(0)' }, { transform: 'translateY(-0.8vmin)' }, { transform: 'translateY(0)' }], { duration: 200, easing: 'steps(3)' });
        clearTimeout(b._t);
        b._t = setTimeout(function () { cx.clearRect(0, 0, 16, 16); cx.fillStyle = '#000'; ICON.copy(cx); b.style.background = ''; link.style.background = ''; }, 1600);
        if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(link.value).catch(function () { try { document.execCommand('copy'); } catch (e) {} });
        else { try { document.execCommand('copy'); } catch (e) {} }
      });
      var cap = H.el('div', 'cap', note); cap.textContent = '이 링크로 오는 손님 문 밑에 끼워져요'; cap.style.display = 'none';
      function make() {
        var url = E.noteLink(location.href, inp.value);
        if (!url) { H.sfx('blocked'); inp.focus(); return; }
        H.sfx('paper'); link.value = url; out.style.display = ''; cap.style.display = ''; C.noteLink = url;
      }
      C.noteInput = inp;
    }
    C.panel = panel; C.style = st; C.printImg = img; C.paint = paint;
    requestAnimationFrame(function () { requestAnimationFrame(function () { panel.classList.add('show'); }); });
    H.sfx('paper');
    // 인쇄하고 나면 화면의 검은 줄도 걷힌다
    C.afterPrint = function () {
      if (C.reveal >= 1) return;
      H.sfx('paper');
      H.anim(1.4, function (k) { C.reveal = k; paint(); }, { ease: 'out', group: 'room' });
    };
    window.addEventListener('afterprint', C.afterPrint);
  }

  function closeReceipt(C) {
    if (!C) return;
    if (C.panel) C.panel.remove();
    if (C.printImg) C.printImg.remove();
    if (C.style) C.style.remove();
    if (C.afterPrint) window.removeEventListener('afterprint', C.afterPrint);
    C.panel = C.printImg = C.style = C.afterPrint = null;
  }
  // 엔딩 뒤 로비 숙박부를 누르면 영수증만 다시(밤하늘 없이). 닫으면 로비. 돌려주는 함수로 닫는다(2026-12-16 사용자 결정)
  H.ending = {
    receipt: function (onClose) {
      var C = {};
      function close() { if (!C.panel) return; H.sfx('paper'); closeReceipt(C); if (onClose) onClose(); }
      showReceipt(C, { close: close });
      return function () { closeReceipt(C); };
    }
  };

  function goHome() {
    H.nav.target = 'lobby';
    H.go('home');
  }

  // ---------- 연출 ----------
  function play(short) {
    var unlock = H.input.lock();
    if (short) { R.phase = 'sky'; startFlock(true); unlock(); H.after(0.6, function () { if (H.nav.id === 'ending') showReceipt(); }); return; }
    // 처음 엔딩(2026-12-16 사용자 결정): 첫 화면 문 앞에서 "찾아주셔서 감사합니다." 뒤 → 밤하늘 아래에서 커서 손님들이 날아오른다 → 영수증
    R.phase = 'fly';
    H.after(0.5, function () { if (H.nav.id !== 'ending') return; startFlock(false); H.sfx('whoosh'); H.sfx('whoosh', { delay: 0.6 }); });
    var cam = H.camera, t0 = cam.target.slice();
    H.anim(4.2, function (k) {
      cam.target = H.v3.lerp(t0, [0, 9, -28], H.ease.inOut(k));
      cam.fov = 52 + k * 6;
    }, { ease: 'linear', delay: 1.4, group: 'room' }).then(function () {
      R.phase = 'sky'; unlock();
      H.audio.phrase(['C5', 'E5', 'G5', 'C6', 'G5', 'E5', 'F5', 'D5', 'C5', null], 150);
      return H.after(3.5, function () { if (H.nav.id === 'ending') showReceipt(); });
    });
  }

  H.room({
    id: 'ending',
    palette: { ink: '#0a0f1c', paper: '#d9d2c0', accent: '#ffd98a', mode: 'web216' },
    cursor: 'default',
    ambient: H.audio.roomTone(420, 0.01),
    build: function (ctx) {
      R = {};
      R.short = ctx.sub === 'receipt' || (ctx.from === 'home' && !(ctx.opts && ctx.opts.first));
      buildScene(R.short);
      this._click = H.on('emptyClick', function () { if (R.phase === 'sky' && !R.panel) showReceipt(); });
    },
    enter: function () { play(R.short); },
    update: function (dt) { tickFlock(dt); },
    leave: function () {
      if (this._click) this._click();
      if (R.flock) R.flock.cv.remove();
      closeReceipt(R);
      R = {};
    }
  });
})();
