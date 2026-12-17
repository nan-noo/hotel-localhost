// 호텔 로컬호스트 게임 설정. 엔진(js/engine)은 이 파일이 주는 H.game만 보고 움직인다.
// 손님 명단·단계 규칙은 js/logic/progress.js, 화면 구성(숙박부·퇴실 연출)은 여기.
(function () {
  'use strict';
  var P = H.progress;
  var state = null;
  var now = function () { return Date.now(); };

  var PAL = {
    home: { ink: '#0b0b0e', paper: '#d9d2c0', accent: '#ffd98a' },
    lobby: { ink: '#14100d', paper: '#e6d5ae', accent: '#ffb347' },
    hall: { ink: '#14100d', paper: '#e6d5ae', accent: '#ffb347' },
    '403': { ink: '#170b0b', paper: '#e8c3b4', accent: '#ff5a3c' },
    '409': { ink: '#0b1410', paper: '#bfe3c6', accent: '#f4ff8a' },
    '304': { ink: '#1a120a', paper: '#f3d9a0', accent: '#ffcf5c' },
    '301': { ink: '#0a0f1c', paper: '#b9c9ec', accent: '#ffe08a' },
    '1004': { ink: '#0a0f1c', paper: '#b9c9ec', accent: '#ffe08a' },
    '408': { ink: '#100d18', paper: '#cbbfe6', accent: '#ffd27a' },
    '413': { ink: '#0a1516', paper: '#b5dcdc', accent: '#ff9d5c' },
    '451': { ink: '#111111', paper: '#e9e9e4', accent: '#ffffff' },
    '503': { ink: '#14120a', paper: '#e6dc9c', accent: '#7dff9a' },
    '418': { ink: '#160f0a', paper: '#f0cda0', accent: '#ff8f5c' },
    '404': { ink: '#000000', paper: '#ffffff', accent: '#ffff00', mode: 'web216' },
    ending: { ink: '#0a0f1c', paper: '#d9d2c0', accent: '#ffd98a' }
  };
  // 손님이 나갈 때 오르골 8음 조각(404호에서 한 곡이 된다). 방 제작자가 바꿔도 된다.
  var PHRASE = {
    '403': ['E5', 'G5', 'A5', 'G5', 'E5', 'D5', 'C5', null],
    '409': ['C5', 'C5', 'G5', 'G5', 'A5', 'A5', 'G5', null],
    '304': ['G4', 'C5', 'E5', 'D5', 'C5', 'A4', 'G4', null],
    '301': ['C5', 'E5', 'G5', 'C6', 'B5', 'G5', 'E5', null],
    '408': ['A4', null, 'C5', null, 'E5', 'D5', 'C5', null],
    '413': ['F5', 'E5', 'D5', 'C5', 'D5', 'E5', 'F5', null],
    '451': ['E5', null, null, 'E5', 'G5', null, 'C5', null],
    '503': ['C5', 'D5', 'E5', 'G5', 'E5', 'D5', 'C5', null],
    '404': ['C5', 'E5', 'G5', 'E5', 'F5', 'D5', 'C5', null]
  };
  var KNOWN = ['403', '409', '304', '301', '1004', '408', '413', '451', '503', '404', '418', 'ending'];

  function save() { H.store.set('progress', P.serialize(state)); }
  function load() { state = P.deserialize(H.store.get('progress', null), now()); }

  // 만든 사람(엔딩 영수증 "담당", 일시정지 메뉴 맨 아래)
  var MAKER = 'nan-noo';
  // 게임 주소(영수증 맨 아래 웹사이트 줄). 파일로 열어도 같은 글자
  var SITE = 'nan-noo.github.io/hotel-localhost';
  // 영수증 "지배인에게 차 한 잔" 후원 주소(새 탭으로 열림). 비어 있으면 그 줄을 숨긴다.
  // 바꾸면 python3 tools/make_qr.py로 그 아래 QR(js/game/tip-qr.js)도 다시 만든다(안 하면 QR 없이 줄만 나온다)
  var TIP_URL = 'https://buymeacoffee.com/nannoo';

  var hotel = H.hotel = { PAL: PAL, PHRASE: PHRASE, KNOWN: KNOWN, MAKER: MAKER, SITE: SITE, TIP_URL: TIP_URL };
  hotel.state = function () { return state; };
  hotel.set = function (s) { state = s; save(); H.title.refresh(); };
  hotel.remaining = function () { return P.remaining(state); };

  H.game = {
    saveKey: 'hotel-localhost',
    router: { mode: 'hash' },
    startRoom: 'home',
    defaultRoute: 'lobby',
    fallbackRoom: 'lobby',
    forbiddenText: ['공사중'],
    controlsText: '마우스: 비추기, 누르기, 끌기\n스크롤·방향키: 복도 걷기(멀리 있는 문을 누르면 그 앞까지)\nTab·Enter: 키보드로 누르기\nEsc: 이 화면\n왼쪽 위 문: 복도로 나가기\n오른쪽 아래 종: 룸서비스',
    credit: '만든 사람 ' + MAKER,
    init: function () { load(); installKnock(); },
    flush: function () { if (state) save(); },
    reset: function () { state = P.create(now()); save(); H.store.session.remove('direct'); },
    title: function (route, id) {
      if (!state) return '';
      // 엔딩과, 엔딩 뒤 첫 화면(#home): 문 너머 주소(#404)가 아니라 인사가 남는다
      if (state.finishedAt && P.remaining(state) === 0 && (id === 'ending' || id === 'home')) return '찾아주셔서 감사합니다';
      var r = route;
      if (id === 'home' || !r) r = H.nav.target || 'lobby';
      return '남은 손님 ' + P.remaining(state) + ' · #' + r;
    },
    favicon: function (c, s) {
      var ink = '#14100d', pap = '#e6d5ae', acc = '#ffb347';
      c.fillStyle = ink; c.fillRect(0, 0, s, s);
      c.fillStyle = pap; c.fillRect(9, 4, 14, 26); c.fillStyle = ink; c.fillRect(11, 6, 10, 24);
      c.fillStyle = pap; c.fillRect(12, 7, 8, 23); c.fillStyle = ink; c.fillRect(15, 7, 1, 23);
      c.fillStyle = acc; c.fillRect(18, 18, 2, 2);
    },
    resolve: function (id, sub, o) {
      if (id === '' || id == null) return { route: 'lobby' };
      if (id === 'home' || id === 'lobby' || id === 'hall') return null;
      if (KNOWN.indexOf(id) >= 0) {
        // 잠긴 방: 복도의 그 문 앞으로 데려가 덜컹(복도에 있었어도 복도를 새로 지어 문 앞으로. 2026-12-16 평가 3회차: 복도에서 #301 → 소리 없이 #hall)
        if (!P.isOpen(state, id)) return { route: 'hall', opts: { focus: id, locked: true, rebuild: true } };
        return null;
      }
      if (H.rooms[id]) return null;
      return { route: 'lobby' };
    },
    placeholder: function (id) { return KNOWN.indexOf(id) >= 0 ? placeholderRoom(id) : null; },
    roomState: function (id) { return P.roomState(state, id); },
    setRoomState: function (id, obj) { state = P.setRoomState(state, id, obj); save(); },
    visited: function (id) { return !!state.flags['v:' + id]; },
    onEnter: function (id, ctx) {
      state = P.enter(state, id, now());
      if (!state.flags['v:' + id]) state = P.setFlag(state, 'v:' + id, true);
      save();
    },
    useHint: function (id) { var r = P.useHint(state, id); state = r.state; save(); return r.level; },
    hintLevel: function (id) { return P.hintLevel(state, id); },
    isStuck: function (id, ms) {
      // 로비·복도: 손님이 남아 있는데 진전 없이 ms가 지나면(길을 못 찾는 중)
      // 손님이 다 나갔어도 엔딩 전이면(현관을 아직 안 나감) 마찬가지(2026-12-16)
      if (id === 'lobby' || id === 'hall') return (P.remaining(state) > 0 || !state.finishedAt) && now() - (state.lastProgressAt || now()) >= ms;
      return P.isStuck(state, now(), ms);
    },
    // 종이 흔들리기까지 기다리는 시간: 로비·복도 45초, 방 3분
    stuckMs: function (id) { return id === 'lobby' || id === 'hall' ? 45000 : 180000; },
    // 늘 보이는 "나가기" 단추가 데려갈 곳(없으면 단추를 숨긴다)
    exitRoute: function (id) {
      if (id === '1004') return { route: 'hall', opts: { focus: '301' } };
      if (id === '404') return { route: 'hall', opts: { focus: 'wall' } };
      if (P.GUEST_ROOMS.indexOf(id) >= 0 || id === '418' || (KNOWN.indexOf(id) >= 0 && id !== 'ending')) return { route: 'hall', opts: { focus: id } };
      return null;
    },
    markProgress: function () { state = P.markProgress(state, now()); },
    setFlag: function (k, v) { state = P.setFlag(state, k, v); save(); },
    getFlag: function (k) { return state.flags[k]; },
    // 처음 화면 기록까지 뒤로 갔을 때
    onBackToStart: function (cur) {
      if (cur === 'lobby') H.emit('bumpEntrance'); else H.sfx('thud');
    }
  };
  H.game.palette = function (id) { return PAL[id] || PAL.lobby; };

  // ---------- 손님 내보내기 ----------
  // H.solve(roomId, { stay, noCheckout }) : 진행 저장 → 오르골 → 퇴실 연출 → 복도로
  H.solve = function (id, o) {
    o = o || {};
    id = String(id);
    var before = state;
    var r = P.solve(state, id, now());
    if (r.state === before) return Promise.resolve(false);
    state = r.state; save(); H.title.refresh();
    H.emit('solved', id, r);
    if (id === '418') state = P.addTea(state);
    var p = Promise.resolve();
    if (PHRASE[id]) p = H.wait(H.audio.phrase(PHRASE[id], 140) * 1000 * 0.6);
    if (!o.noCheckout && PHRASE[id]) p = p.then(function () { return H.checkout(id); });
    return p.then(function () {
      if (!o.stay && P.GUEST_ROOMS.indexOf(id) >= 0 && id !== '404') return H.go('hall', { focus: id });
    }).then(function () { return true; });
  };

  // ---------- 숙박부 ----------
  var LW = 216, LH = 196;
  // stamped: 도장이 찍힌 방 목록(없으면 상태대로), anim: { room, k(0~1) } 찍히는 중
  hotel.drawLedger = function (ctx, opts) {
    opts = opts || {};
    var ink = '#2a1d12', paper = '#efe2bf', red = H.toHex(H.palette.accent);
    var rows = P.ledger(opts.state || state);
    ctx.fillStyle = paper; ctx.fillRect(0, 0, LW, LH);
    // 종이 결(디더)
    ctx.fillStyle = '#e2d2a8';
    for (var y = 0; y < LH; y += 2) for (var x = (y >> 1) % 4; x < LW; x += 7) ctx.fillRect(x, y, 1, 1);
    // 테두리
    ctx.fillStyle = ink; ctx.fillRect(4, 4, LW - 8, 1); ctx.fillRect(4, LH - 5, LW - 8, 1); ctx.fillRect(4, 4, 1, LH - 8); ctx.fillRect(LW - 5, 4, 1, LH - 8);
    ctx.fillRect(6, 6, LW - 12, 1); ctx.fillRect(6, LH - 7, LW - 12, 1); ctx.fillRect(6, 6, 1, LH - 12); ctx.fillRect(LW - 7, 6, 1, LH - 12);
    H.text(ctx, '숙 박 부', LW / 2, 10, { color: ink, align: 'center' });
    var top = 28, rh = 15, c1 = 14, c2 = 62, c3 = 160;
    H.text(ctx, '호실', c1 + 6, top, { color: ink }); H.text(ctx, '성함', c2 + 20, top, { color: ink }); H.text(ctx, '퇴실', c3 + 8, top, { color: ink });
    ctx.fillRect(10, top + 14, LW - 20, 1); ctx.fillRect(10, top + 16, LW - 20, 1);
    ctx.fillRect(c2 - 6, top - 2, 1, rh * 9 + 20); ctx.fillRect(c3 - 6, top - 2, 1, rh * 9 + 20);
    rows.forEach(function (row, i) {
      var yy = top + 19 + i * rh;
      if (opts.highlight === row.room) { ctx.fillStyle = '#e6d39c'; ctx.fillRect(11, yy - 2, LW - 22, rh); }
      H.text(ctx, row.room, c1 + 4, yy, { color: ink });
      H.text(ctx, row.name, c2 + 6, yy, { color: ink });
      ctx.fillStyle = '#b8a77e'; for (var x2 = 10; x2 < LW - 10; x2 += 2) ctx.fillRect(x2, yy + rh - 3, 1, 1);
      var stamped = opts.stamped ? opts.stamped.indexOf(row.room) >= 0 : row.out;
      var anim = opts.anim && opts.anim.room === row.room;
      if (stamped || anim) drawStamp(ctx, c3 + 22, yy + 5, anim ? opts.anim.k : 1, red);
    });
  };
  function drawStamp(ctx, cx, cy, k, red) {
    if (k <= 0) return;
    var s = k < 1 ? 1 + (1 - k) * 1.5 : 1;
    ctx.save(); ctx.translate(cx, cy); ctx.rotate(-0.12); ctx.scale(s, s);
    ctx.globalAlpha = k < 1 ? 0.5 + k * 0.5 : 1;
    ctx.fillStyle = red;
    ctx.fillRect(-17, -7, 34, 1); ctx.fillRect(-17, 6, 34, 1); ctx.fillRect(-17, -7, 1, 14); ctx.fillRect(16, -7, 1, 14);
    H.text(ctx, '퇴실', 0, -6, { color: red, align: 'center' });
    // 잉크 빠진 곳
    ctx.fillStyle = '#efe2bf'; ctx.fillRect(-9, 2, 2, 1); ctx.fillRect(6, -4, 1, 1); ctx.fillRect(12, 6, 3, 1);
    ctx.restore();
  }
  hotel.ledgerCanvas = function (opts) { return H.canvas(LW, LH, function (c) { hotel.drawLedger(c, opts); }); };
  // 숙박부 펼쳐 보기(로비 데스크에서)
  hotel.showLedger = function () {
    var cv = hotel.ledgerCanvas();
    var sh = H.ui.sheet(cv, { width: 74, label: '숙박부' });
    return sh.done;
  };

  // ---------- 퇴실 연출 ----------
  // 숙박부 펼침 → 도장 → 계수기 넘어감. 클릭으로 건너뛰기. 새로 열린 방의 걸개는 복도에서 떨어진다.
  H.checkout = function (id) {
    id = String(id);
    var after = state, before = JSON.parse(JSON.stringify(state)); delete before.solved[id];
    var stampedBefore = P.ledger(before).filter(function (r) { return r.out; }).map(function (r) { return r.room; });
    var cv = hotel.ledgerCanvas({ stamped: stampedBefore, highlight: id, state: after });
    var skip = false, sh;
    var flap = H.ui.flap(P.remaining(before), { height: 16 });
    sh = H.ui.sheet(cv, { width: 66, label: '숙박부', onClick: function () { skip = true; } });
    sh.sheet.style.display = 'flex'; sh.sheet.style.alignItems = 'center'; sh.sheet.style.gap = '3vmin';
    flap.el.style.padding = '1vmin'; flap.el.style.background = 'var(--ink)';
    sh.sheet.appendChild(flap.el);
    var unlock = H.input.lock();
    function redraw(k) { var c = cv.getContext('2d'); hotel.drawLedger(c, { stamped: stampedBefore, highlight: id, state: after, anim: { room: id, k: k } }); }
    function step(ms) { return skip ? Promise.resolve() : H.wait(H.prefs.reduceMotion ? Math.min(ms, 200) : ms); }
    return step(650).then(function () {
      if (skip) { redraw(1); return; }
      return H.anim(0.16, function (k) { redraw(k); }, { ease: 'in', keep: true }).then(function () {
        H.sfx('stamp');
        sh.sheet.animate && !H.prefs.reduceMotion && sh.sheet.animate([{ transform: 'translate(0,0)' }, { transform: 'translate(0,0.8vmin)' }, { transform: 'translate(0,0)' }], { duration: 160 });
      });
    }).then(function () { redraw(1); return step(500); })
      .then(function () { return skip ? flap.set(P.remaining(after), false) : flap.set(P.remaining(after), true); })
      .then(function () { return step(1000); })
      .then(function () { sh.close(); unlock(); return sh.done; });
  };

  // ---------- 찾기(Ctrl/⌘+F) 복선: 8명이 나가기 전에는 똑똑 ----------
  function installKnock() {
    window.addEventListener('keydown', function (e) {
      var findKey = H.logic.keys.shortcut(e, 'f');   // ⌘F·Ctrl+F(한글 입력 중이어도)
      if (findKey && state && P.remaining(state) > 1) {
        H.sfx('knock', { pan: 0.4 });
        H.emit('findKnock');
      } else if (findKey && state && P.remaining(state) === 1 && H.nav.id === 'lobby' && !H.say.busy()) {
        // 한 분 남았을 때 로비에서 찾으면: 여기가 아니라 복도
        H.sfx('knock', { pan: 0.7 });
        H.say({ who: '오케이', text: '여기에는 안 계신 것 같은데요. 복도 쪽에서 소리가 났습니다.' });
      }
    });
  }

  // ---------- 아직 없는 방: 자리표시 방(문 하나와 나가기 + 손님) ----------
  var phCache = {};
  function placeholderRoom(id) {
    if (phCache[id]) return phCache[id];
    var g = P.guest(id);
    var def = {
      id: id, placeholder: true,
      palette: PAL[id] || PAL.lobby,
      cursor: g ? g.cursor : 'default',
      hints: [
        { draw: function (c, w, h, t, col) { H.text(c, '#' + id, w / 2, h / 2 - 6, { color: col.ink, align: 'center' }); } },
        { draw: function (c, w, h, t, col) { H.glyph.arrow(c, 10, h / 2, w - 10, h / 2, { ink: col.ink }); } },
        { draw: function (c, w, h, t, col) { H.glyph.cross(c, 10, 10, w - 20, h - 20, { ink: col.ink }); } }
      ],
      build: function (ctx) {
        var S = H.scene;
        S.ambient = 0.42; S.look.ao = 0.7;
        S.add(H.plane(6, 6, { up: true, albedo: 0.55, name: 'floor' }));
        S.add(H.plane(6, 3, { pos: [0, 1.5, -2], albedo: 0.7, name: 'wall' }));
        S.add(H.plane(4, 3, { pos: [-3, 1.5, 0], rot: [0, Math.PI / 2, 0], albedo: 0.62 }));
        S.add(H.plane(4, 3, { pos: [3, 1.5, 0], rot: [0, -Math.PI / 2, 0], albedo: 0.62 }));
        var door = H.door.build({ name: 'exit', pos: [-1.4, 0, -1.99], plateText: ['#' + id], lampOn: true, label: '복도로', onClick: function () { H.door.open(door, 1.2, 0.6); H.go('hall', { focus: id }); } });
        door.pickable = true; S.add(door);
        S.light({ pos: [-1.4, 2.4, -1.4], intensity: 0.6, range: 3, accent: 0.4 });
        S.shadow = { pos: [1.5, 2.9, 1.8], target: [0.3, 0, -1], fov: 75, range: 9, intensity: 1.0 };
        if (g && !P.isSolved(state, id) && g.cursor !== 'none') {
          var f = H.folk.make(g.cursor, { scale: 0.7, name: 'guest', label: g.name === '공사중' ? '손님' : g.name, onClick: function () { H.folk.hop(f).then(function () { H.solve(id); }); } });
          f.pos = [0.8, 0.1, -0.6]; H.folk.idle(f); S.add(f);
        }
        H.camera.set({ pos: [0, 1.5, 3.2], target: [0, 1.0, -1] });
      }
    };
    phCache[id] = def;
    return def;
  }

  // ---------- 디버그(게임 쪽) ----------
  // H.debug.progress(['403','409']): 그 방들을 마친 상태로 만든다
  H.gameDebug = {
    progress: function (ids) {
      var s = P.create(now());
      (ids || []).forEach(function (id) { s = P.solve(s, id, now()).state; });
      s = P.takeAnnouncements(s).state;
      state = s; save(); H.title.refresh();
      return P.remaining(s);
    },
    state: function () { return JSON.parse(JSON.stringify(state)); },
    finish: function () { state = P.finish(state, now()); save(); }
  };
})();

// 방 상태 초기화(방 제작자용): 저장된 방 상태를 비운다. 다음 입장 때 initialState()부터.
H.resetRoom = function (id) { H.game.setRoomState(String(id), {}); if (H.nav.ctx && H.nav.ctx.id === String(id)) H.nav.ctx.state = {}; };
