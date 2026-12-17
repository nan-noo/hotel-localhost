// 404호 공사중: 찾기(Ctrl/⌘+F)로 복도 빈 벽에서 방을 찾고, 손님들이 두고 간 부품으로 문을 단다.
// 두 부분: (1) 복도 빈 벽 훅(H.hooks.hallWall, H.hooks.hallHints) (2) 404호 방.
// 규칙(부품 순서·대체 입력 판정·방문자 수)은 js/logic/r404.js.
// 주의: "공사중"이라는 글자는 캔버스에만 그린다. DOM에 두는 것은 8명이 나간 뒤 찾기용 글자(data-findable) 하나뿐.
(function () {
  'use strict';
  var L = H.logic.r404;
  var NAME = '공사중';            // 손님 이름(캔버스·대사 이름표에만 쓴다)
  var PAL = { ink: '#000000', paper: '#ffffff', accent: '#ffff00', mode: 'web216' };
  var W = H.door.W, DH = H.door.H;

  function st() { return H.hotel.state(); }
  function flag(k) { return H.game.getFlag(k); }
  function ended() { var s = st(); return !!(s && s.finishedAt); }
  function solved() { var s = st(); return !!(s && H.progress.isSolved(s, '404')); }   // 문을 달고 나갔다(엔딩 전이어도)
  // 복도 빈 벽의 단계: none(8명 전) | find(찾는 중) | open(찾음) | door(문을 달고 나간 뒤)
  function wallStage() {
    var s = st(); if (!s) return 'none';
    if (s.finishedAt || H.progress.isSolved(s, '404')) return 'door';
    if (!H.progress.isOpen(s, '404')) return 'none';
    return flag('found404') ? 'open' : 'find';
  }
  function dayKey(t) { var d = new Date(t); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); }

  // 화면 위 네 점(좌상·우상·우하·좌하)으로 w×h 상자를 옮기는 CSS matrix3d
  function quadMatrix(w, h, q) {
    var x0 = q[0][0], y0 = q[0][1], x1 = q[1][0], y1 = q[1][1], x2 = q[2][0], y2 = q[2][1], x3 = q[3][0], y3 = q[3][1];
    var dx1 = x1 - x2, dx2 = x3 - x2, dy1 = y1 - y2, dy2 = y3 - y2, sx = x0 - x1 + x2 - x3, sy = y0 - y1 + y2 - y3;
    var den = dx1 * dy2 - dx2 * dy1; if (Math.abs(den) < 1e-9) return null;
    var g = (sx * dy2 - dx2 * sy) / den, hh = (dx1 * sy - sx * dy1) / den;
    var a = x1 - x0 + g * x1, b = x3 - x0 + hh * x3, c = x0, d = y1 - y0 + g * y1, e = y3 - y0 + hh * y3, f = y0;
    a /= w; d /= w; g /= w; b /= h; e /= h; hh /= h;
    return 'matrix3d(' + [a, d, 0, g, b, e, 0, hh, 0, 0, 1, 0, c, f, 0, 1].map(function (v) { return +v.toFixed(6); }).join(',') + ')';
  }
  // 평면 노드의 네 귀퉁이 화면 좌표. 하나라도 카메라 뒤면 null
  function planeQuad(node, w, h) {
    var pts = [[-w / 2, h / 2, 0], [w / 2, h / 2, 0], [w / 2, -h / 2, 0], [-w / 2, -h / 2, 0]], out = [];
    for (var i = 0; i < 4; i++) { var s = H.camera.toScreen(H.m4.point(node.world, pts[i])); if (!s) return null; out.push([s.x, s.y]); }
    return out;
  }

  // ---------- 작은 그림들 ----------
  function pointerIcon(c, x, y, col, ink) {
    var rows = ['  ##', ' #..#', ' #..#', ' #..###', ' #..#..##', '##..#..#.#', '#...#..#..#', '#.........#', ' #........#', '  #......#', '   ######'];
    rows.forEach(function (r, j) { for (var i = 0; i < r.length; i++) { if (r[i] === '#') { c.fillStyle = ink; c.fillRect(x + i, y + j, 1, 1); } else if (r[i] === '.') { c.fillStyle = col; c.fillRect(x + i, y + j, 1, 1); } } });
  }
  // 찾기 막대 문패(브라우저 찾기 막대 모양). text: 칸 안 글자(캔버스) 또는 '', count: '0/0'
  function drawFindBar(c, w, h, text, count, warn) {
    c.clearRect(0, 0, w, h);
    c.fillStyle = '#3a3a3a'; c.fillRect(0, 0, w, h);
    c.fillStyle = '#f1f1f1'; c.fillRect(1, 1, w - 2, h - 2);
    c.fillStyle = '#cfcfcf'; c.fillRect(1, h - 3, w - 2, 2);
    // 사람(손가락) 아이콘
    pointerIcon(c, 4, 6, '#ffd84a', '#1a1a1a');
    // 칸
    c.fillStyle = '#9a9a9a'; c.fillRect(19, 4, 82, h - 8);
    c.fillStyle = '#ffffff'; c.fillRect(20, 5, 80, h - 10);
    if (text) H.text(c, text, 23, 6, { color: '#111' });
    H.text(c, count, 104, 6, { color: warn ? '#c00' : '#555' });
    c.fillStyle = '#9a9a9a'; c.fillRect(126, 5, 1, h - 10);
    // ˄ ˅ ✕
    c.fillStyle = '#333';
    for (var i = 0; i < 4; i++) { c.fillRect(134 - i, 10 + i, 1 + i * 2, 1); c.fillRect(146 - (3 - i), 10 + i, 1 + (3 - i) * 2, 1); }
    for (i = 0; i < 7; i++) { c.fillRect(155 + i, 8 + i, 1, 1); c.fillRect(161 - i, 8 + i, 1, 1); }
  }
  // 숙박부 마지막 줄 그림(힌트 1)
  function hintLedger(c, w, h, t, col) {
    c.fillStyle = col.paper; c.fillRect(6, 4, w - 12, h - 8); c.fillStyle = col.ink;
    c.fillRect(6, 4, w - 12, 1); c.fillRect(6, h - 5, w - 12, 1); c.fillRect(6, 4, 1, h - 8); c.fillRect(w - 7, 4, 1, h - 8);
    for (var y = 10; y < 34; y += 6) c.fillRect(10, y, w - 20, 1);
    c.fillStyle = col.accent; c.fillRect(9, 37, w - 18, 17);
    H.text(c, '404', 11, 39, { color: col.ink }); H.text(c, NAME, 34, 39, { color: col.ink });
    if (Math.floor(t * 2) % 2) { c.fillStyle = col.ink; c.fillRect(33, 52, 36, 1); }
  }
  function hintKeys(c, w, h, t, col) {
    var x = H.glyph.key(c, 6, 8, H.modLabel, { ink: col.ink, fill: col.paper });
    H.text(c, '+', 10 + x, 11, { color: col.ink });
    H.glyph.key(c, 22 + x, 8, 'F', { ink: col.ink, fill: col.paper });
    var cv = H.canvas(168, 26, function (cc) { drawFindBar(cc, 168, 26, '', Math.floor(t) % 2 ? '0/0' : '', false); });
    c.drawImage(cv, 0, 0, 168, 26, 4, 36, 68, 11);
  }
  function hintInput(c, w, h, t, col) {
    var cv = H.canvas(168, 26, function (cc) { drawFindBar(cc, 168, 26, '', '0/0', false); });
    c.drawImage(cv, 0, 0, 168, 26, 2, 18, 72, 11);
    if (Math.floor(t * 2.5) % 2) { c.fillStyle = col.ink; c.fillRect(13, 20, 1, 7); }
    H.glyph.arrow(c, 38, 50, 20, 32, { ink: col.ink, head: 4 });
  }

  // =====================================================================
  // (1) 복도 빈 벽
  // =====================================================================
  var hw = null;   // 지금 복도에 만든 것들

  H.hooks.hallHints = function () {
    if (H.nav.id !== 'hall' || wallStage() !== 'find') return null;
    return { hintId: '404find', hints: [{ draw: hintLedger }, { draw: hintKeys }, { draw: hintInput }], fallback: giveFindInput };
  };

  H.hooks.hallWall = function (info) {
    hw = null;
    var stage = wallStage();
    if (stage === 'none') return;
    var face = H.group({ name: 'w404', rot: [0, -Math.PI / 2, 0], pos: [-0.012, 0, 0] });
    info.group.add(face);
    hw = { info: info, face: face, stage: stage, found: stage !== 'find', alive: true };
    // 문패(찾기 막대): 다른 방 간판처럼 벽에서 튀어나와 걸어오는 쪽을 정면으로 본다. 입간판 위
    var SC = 0.0058;
    var barG = H.group({ name: 'findSign', pos: [-0.72, 0.6, 0.5] });
    info.group.add(barG);
    var bar = H.canvasPlane(168, 26, function (c, w, h) { drawFindBar(c, w, h, stage === 'find' ? '' : NAME, stage === 'find' ? '0/0' : '1/1'); },
      { name: 'findBar', scale: SC, pos: [0, 0, 0.026], albedo: 1, emissive: 0.6 });
    barG.add(bar);
    barG.add(H.box(168 * SC + 0.05, 26 * SC + 0.05, 0.045, { albedo: 0.22 }));
    barG.add(H.box(0.03, 0.03, 0.62, { pos: [0.42, 0.12, -0.3], albedo: 0.2 }));   // 벽에 거는 팔
    hw.bar = bar; hw.barG = barG;
    // 문패 양 끝(월드). 복도가 가까이 섰을 때 이 둘이 다 보이게 고개를 돌린다(hall.js keepYaw, 좁은 창에서 문패가 잘리지 않게)
    var c0 = info.center, hwid = (168 * SC + 0.05) / 2;
    info.keepInView = [[c0[0] + barG.pos[0] - hwid, c0[1] + barG.pos[1], c0[2] + barG.pos[2]], [c0[0] + barG.pos[0] + hwid, c0[1] + barG.pos[1], c0[2] + barG.pos[2]]];
    // 칸(찾은 글자가 놓일 자리). 문패 캔버스 좌표 (20,5)-(100,21)
    var fw = 80 * SC, fh = 16 * SC;
    var field = H.plane(fw, fh, { name: 'findField', pos: [(60 - 84) * SC, 0, 0.028], albedo: 1, emissive: 0.6, outline: false, castShadow: false });
    field.noPick = true;
    field.mat.map = H.tex(H.canvas(4, 4, function (c) { c.clearRect(0, 0, 4, 4); }));   // 투명(문패 그림이 보인다)
    barG.add(field); hw.field = field; hw.fw = fw; hw.fh = fh;
    hw.light = H.scene.light({ pos: [info.center[0] - 0.62, 2.5, info.center[2] + 1.0], intensity: stage === 'find' ? 0.6 : 0.4, range: 1.8, accent: 0.2, color: [1, 0.95, 0.8] });

    buildHole(face, stage);
    if (stage === 'find') { makeFindDom(info); watchFindKey(); }
    field.update = function () { if (hw && hw.alive) trackDom(); };
    var off = H.on('roomleave', function () { if (hw) { hw.alive = false; if (hw.unwatch) hw.unwatch(); } hw = null; off(); });
  };

  // 벽 구멍(찾은 뒤) 또는 문(엔딩 뒤)
  function buildHole(face, stage) {
    var y0 = -1.3;
    var hole = H.group({ name: 'hole404', pos: [-0.85, y0, 0.08], visible: stage !== 'find', label: '#404',
      onClick: function () { enter404(); } });
    hole.pickable = true;
    if (stage === 'door') {
      var d = H.door.build({ name: 'd404', plateText: ['#404', NAME], lampOn: true, panelAlbedo: 0.36, frameAlbedo: 0.24, leak: 0.5 });
      d.scl = [0.92, 0.92, 0.92];
      hole.add(d);
      hole.data.door = d;
    } else {
      // 들쭉날쭉한 구멍: 안에서 빛이 샌다
      var pts = [[-0.5, 0], [0.48, 0], [0.52, 0.6], [0.44, 1.1], [0.55, 1.5], [0.38, 1.9], [0.2, 2.05], [-0.05, 1.95], [-0.25, 2.1], [-0.45, 1.8], [-0.52, 1.3], [-0.44, 0.8], [-0.56, 0.4]];
      var glowP = H.extrude(pts, 0.02, { name: 'holeGlow', pos: [0, 0, -0.005], albedo: 1, glow: 0.55, emissive: 1, unlit: true });
      hole.add(glowP);
      var r = H.rng(404);
      for (var i = 0; i < 9; i++) {
        var a = r() * Math.PI * 2;
        hole.add(H.box(0.06 + r() * 0.12, 0.04 + r() * 0.07, 0.05 + r() * 0.1, { pos: [(r() - 0.5) * 1.3, 0.03, 0.08 + r() * 0.5], rot: [0, a, 0], albedo: 0.55 }));
      }
      hole.data.glow = glowP;
    }
    face.add(hole);
    hw.hole = hole;
    hw.holeLight = H.scene.light({ pos: [hw.info.center[0] - 0.45, 1.0, hw.info.center[2] - 0.85], intensity: stage === 'find' ? 0 : 0.8, range: 2.4, accent: 0.6, color: [1, 0.85, 0.55] });
  }

  function enter404() {
    if (!hw || hw.entering) return;
    hw.entering = true;
    var unlock = H.input.lock();
    for (var i = 0; i < 3; i++) H.sfx('step', { delay: i * 0.3, pan: 0.3 });
    if (hw.hole.data.door) { H.door.turnKnob(hw.hole.data.door, 0.2); H.after(0.25, function () { if (hw && hw.hole.data.door) H.door.open(hw.hole.data.door, 1.05, 0.9); }); }
    else H.sfx('whoosh');
    H.after(0.9, function () { unlock(); H.go('404'); });
  }

  // ---------- 찾기 DOM ----------
  var BOX_W = 320, BOX_H = 64, FONT = 40;
  function makeFindDom(info) {
    var wrap = H.el('div', 'find404', info.slot);
    wrap.setAttribute('data-findable', '');
    wrap.style.cssText = 'position:absolute;left:0;top:0;width:0;height:0;pointer-events:none;';
    function box(text, real) {
      var b = H.el('div', '', wrap);
      b.style.cssText = 'position:absolute;left:0;top:0;width:' + BOX_W + 'px;height:' + BOX_H + 'px;transform-origin:0 0;font-family:Galmuri11,monospace;' +
        'font-size:' + FONT + 'px;line-height:' + BOX_H + 'px;padding-left:10px;white-space:nowrap;color:transparent;user-select:text;-webkit-user-select:text;overflow:hidden;';
      if (real) {
        var sp = H.el('span', '', b);
        sp.textContent = text;
        return { box: b, span: sp };
      }
      b.textContent = text;
      return { box: b };
    }
    // 미끼(투명한 일반 글자)가 문서에서 먼저 온다. 한 글자만 쳐도 벽 앞으로 걸어가지만 풀리지는 않는다.
    var d1 = box('공'), d2 = box('공사');
    var real = box(NAME, true);
    hw.dom = { wrap: wrap, boxes: [d1.box, d2.box, real.box], real: real };
    var supported = 'onbeforematch' in document.body || typeof document.body.onbeforematch !== 'undefined';
    hw.dom.supported = supported;
    if (supported) {
      real.box.setAttribute('hidden', 'until-found');
      real.box.addEventListener('beforematch', function () { found('find'); });
    } else {
      // 지원하지 않는 브라우저: 넘치는 상자 안 아래쪽에 두고, 찾기가 상자를 스크롤하면 찾은 것으로 본다
      real.box.style.overflow = 'hidden';
      var spacer = H.el('div', '', real.box); spacer.style.height = (BOX_H * 3) + 'px';
      real.box.insertBefore(spacer, real.span);
      real.span.style.display = 'block';
      real.box.addEventListener('scroll', function () { if (real.box.scrollTop > BOX_H) found('find'); });
    }
  }
  // 문서 속 글자를 벽 문패 칸 위에 맞춘다(원근 그대로)
  function trackDom() {
    if (!hw || !hw.dom) return;
    var slotTop = hw.info.scrollY, sy = window.scrollY || 0;
    var q = planeQuad(hw.field, hw.fw, hw.fh), tf = null;
    if (q) {
      var onScreen = q.every(function (p) { return p[0] > -50 && p[0] < H.view.cssW + 50 && p[1] > -50 && p[1] < H.view.cssH + 50; });
      if (onScreen) tf = quadMatrix(BOX_W, BOX_H, q.map(function (p) { return [p[0], p[1] + sy - slotTop]; }));
    }
    // 안 보이면 벽 앞(스크롤 값)의 화면 가운데에 둔다: 찾기가 그곳으로 스크롤하면 복도가 벽 앞으로 걷는다
    if (!tf) tf = 'translate(' + Math.round(H.view.cssW * 0.62) + 'px,' + Math.round(window.innerHeight / 2 - BOX_H / 2) + 'px)';
    if (tf !== hw.dom.tf) { hw.dom.tf = tf; hw.dom.boxes.forEach(function (b) { b.style.transform = tf; }); if (hw.input) hw.input.style.transform = tf; }
  }

  // ⌘/Ctrl+F: 브라우저 찾기 창이 뜨면 그대로 둔다. 안 뜨는 환경(찾기 기능이 없는 창)이면 벽의 찾기 칸이 켜진다.
  // 찾기 창에 두 번 다녀왔는데도 못 찾았을 때도 켜 준다. 문패를 직접 누르면 키 그림이 잠깐 보이고, 또 누르면 켜진다.
  function watchFindKey() {
    var my = hw, tried = false, returns = 0, clicks = 0;
    function key(e) {
      if (!(e.ctrlKey || e.metaKey) || e.altKey || e.code !== 'KeyF' && e.key !== 'f' && e.key !== 'F') return;
      tried = true;
      if (hw === my && !my.found && !my.input) wakeBar(my);   // 브라우저 검색창이 떠 있는 동안 벽의 검색 칸도 켜져 있다
      H.after(0.7, function () { if (hw === my && !my.found && L.findAssist({ focused: document.hasFocus(), returns: returns })) giveFindInput(); });
    }
    function back() {
      if (!tried || hw !== my || my.found) return;
      tried = false; returns++;
      H.after(1.2, function () { if (hw === my && !my.found && L.findAssist({ focused: true, returns: returns, fromReturn: true })) giveFindInput(); });
    }
    window.addEventListener('keydown', key, true); window.addEventListener('focus', back);
    my.unwatch = function () { window.removeEventListener('keydown', key, true); window.removeEventListener('focus', back); };
    my.barG.label = '찾기'; my.barG.pickable = true;
    my.barG.onClick = function () {
      if (hw !== my || my.found) return;
      clicks++; H.sfx('click');
      if (my.input) { my.input.focus(); return; }
      if (clicks >= 2) { giveFindInput(); return; }
      redrawBar((H.isMac ? '⌘' : 'Ctrl+') + 'F', '0/0');
      H.after(1.8, function () { if (hw === my && !my.found && !my.input) redrawBar('', '0/0'); });
    };
  }

  // ⌘/Ctrl+F를 누르면 벽의 검색 칸에도 불이 들어오고 커서가 깜빡인다(둘이 이어져 있다는 것을 보여 준다).
  // 2026-12-16 사용자: "게임 내 검색창이 활성화가 안 됐고, 실제 브라우저 검색창이 활성화됐어요"
  function wakeBar(my) {
    if (my.awake) return;
    my.awake = true; H.sfx('pop', { pan: 0.4 });
    try { window.scrollTo({ top: my.info.scrollY, behavior: 'smooth' }); } catch (e) { window.scrollTo(0, my.info.scrollY); }
    my.light.intensity = 1.5; my.light.accent = 0.9;
    H.wobble(my.barG, 'rot', 2, 0.5, function (q) { return Math.sin(q * Math.PI * 4) * 0.05 * (1 - q); });
    var on = false;
    (function blink() {
      if (!my.alive || my.found || my.input) return;
      on = !on; redrawBar(on ? '|' : '', '0/0');
      H.after(0.5, blink);
    })();
  }

  // 대체 도구(룸서비스 3단계): 문패 칸이 진짜 입력칸이 된다
  function giveFindInput() {
    if (!hw || hw.stage !== 'find' || hw.found) return;
    if (hw.input) { hw.input.focus(); return; }
    var inp = H.el('input', 'find404-input', hw.info.slot);
    inp.type = 'text'; inp.maxLength = 12; inp.autocomplete = 'off'; inp.spellcheck = false;
    inp.setAttribute('aria-label', '찾기');
    inp.style.cssText = 'position:absolute;left:0;top:0;width:' + BOX_W + 'px;height:' + BOX_H + 'px;transform-origin:0 0;font-family:Galmuri11,monospace;font-size:' + FONT + 'px;' +
      'padding:0 10px;border:3px solid #ffb347;background:rgba(255,255,255,0.92);color:#111;pointer-events:auto;outline:none;cursor:text;user-select:text;';
    hw.input = inp; hw.dom.tf = null;
    inp.addEventListener('input', function () { if (L.findAnswer(inp.value)) found('input'); });
    inp.addEventListener('keydown', function (e) {
      e.stopPropagation();
      // ⌘A·Ctrl+A는 칸 안 글자 전체 선택(맥 Ctrl+A는 줄 앞으로 가는 키라, 2026-12-16 평가 3회차: '404' 지우고 다시 치면 '40공사중')
      if (H.logic.keys.shortcut(e, 'a')) { e.preventDefault(); inp.select(); return; }
      if (e.key === 'Enter' && !L.findAnswer(inp.value)) { H.sfx('blocked'); redrawBar('', '0/0', true); H.after(0.6, function () { if (hw && !hw.found) redrawBar('', '0/0'); }); }
    });
    try { window.scrollTo({ top: hw.info.scrollY, behavior: 'smooth' }); } catch (e) { window.scrollTo(0, hw.info.scrollY); }
    H.sfx('pop');
    H.after(0.5, function () { if (hw && hw.input === inp && !hw.found) inp.focus({ preventScroll: true }); });
  }
  function redrawBar(text, count, warn) { if (hw && hw.bar) hw.bar.redraw(function (c, w, h) { drawFindBar(c, w, h, text, count, warn); }); }

  // 찾았다! 문패 1/1 → 벽에 금 → 부서지며 구멍
  function found(how) {
    if (!hw || hw.found) return;
    hw.found = true;
    H.game.setFlag('found404', how);
    H.progressed();
    var real = hw.dom && hw.dom.real;
    if (real) { real.box.removeAttribute('hidden'); real.box.style.color = '#111'; }
    if (hw.input) { hw.input.value = NAME; hw.input.blur(); hw.input.readOnly = true; }
    redrawBar('', '1/1');
    H.sfx('click');
    try { window.scrollTo({ top: hw.info.scrollY, behavior: 'smooth' }); } catch (e) { window.scrollTo(0, hw.info.scrollY); }
    var h = hw, unlock = H.input.lock();
    // 금
    var crack = H.canvasPlane(96, 120, function (c) { c.clearRect(0, 0, 96, 120); }, { name: 'crack', scale: 0.0125, pos: [-0.85, -0.2, 0.085], albedo: 0.05, outline: false, castShadow: false });
    crack.noPick = true; h.face.add(crack);
    var r = H.rng(7), lines = [];
    for (var i = 0; i < 9; i++) { var a = r() * Math.PI * 2, len = 20 + r() * 40; lines.push({ a: a, len: len, j: [r(), r(), r()] }); }
    function drawCrack(k) {
      crack.redraw(function (c) {
        c.clearRect(0, 0, 96, 120); c.fillStyle = '#000';
        lines.forEach(function (l) {
          var x = 48, y = 62, n = Math.floor(l.len * k);
          for (var s = 0; s < n; s++) { var aa = l.a + Math.sin(s * 0.4 + l.j[0] * 9) * 0.5; x += Math.cos(aa); y += Math.sin(aa); c.fillRect(Math.round(x), Math.round(y), 1, 1); }
        });
      });
    }
    H.sfx('knock', { pan: 0.4 });
    H.anim(1.4, function (k) { drawCrack(k); }, { ease: 'out', group: 'room', delay: 0.5 }).then(function () {
      H.sfx('blocked', { pan: 0.4 }); H.sfx('thud', { delay: 0.25 });
      return H.anim(0.5, function (k, raw) { h.face.pos[2] = Math.sin(raw * 40) * 0.01 * (1 - raw); }, { ease: 'linear', group: 'room' });
    }).then(function () {
      if (!h.alive) return;
      crack.visible = false;
      H.sfx('slam', { pan: 0.4 }); H.sfx('paper', { delay: 0.2 });
      h.hole.visible = true;
      // 벽 조각이 떨어진다
      var rr = H.rng(44);
      for (var i = 0; i < 16; i++) {
        (function () {
          var p = H.box(0.06 + rr() * 0.14, 0.05 + rr() * 0.1, 0.05, { albedo: 0.6, pos: [-0.85 + (rr() - 0.5) * 1.0, -0.2 + rr() * 1.6, 0.05] });
          p.noPick = true; h.face.add(p);
          var y0 = p.pos[1], vz = 0.2 + rr() * 0.8, spin = (rr() - 0.5) * 8, dur = 0.6 + rr() * 0.5;
          H.anim(dur, function (k, raw) { p.pos[1] = y0 + (-1.27 - y0) * H.ease.bounce(raw); p.pos[2] = 0.05 + vz * raw; p.rot[2] = spin * raw; }, { ease: 'linear', group: 'room' });
        })();
      }
      return H.anim(1.0, function (k) { h.holeLight.intensity = k * 0.8; if (h.hole.data.glow) h.hole.data.glow.mat.glow = 0.55 * k; }, { ease: 'out', group: 'room' });
    }).then(function () { unlock(); });
    // 찾은 그 자리 글자는 남아 형광 표시와 함께 벽의 일부가 된다(엔진 검사에서 빠지도록 data-findable)
  }

  // =====================================================================
  // (2) 404호
  // =====================================================================
  var R = {};   // 방 안 상태(화면)
  var TEX = {};
  function makeTex() {
    if (TEX.star) return;
    TEX.star = H.pattern(32, 32, function (c, w, h) {
      c.fillStyle = '#000066'; c.fillRect(0, 0, w, h);
      function star(x, y, col) { c.fillStyle = col; c.fillRect(x, y - 2, 1, 5); c.fillRect(x - 2, y, 5, 1); c.fillRect(x - 1, y - 1, 3, 3); }
      star(8, 8, '#ffff00'); star(24, 24, '#ffff00'); star(24, 7, '#ff99ff'); star(7, 24, '#66ffff');
      c.fillStyle = '#ffffff'; c.fillRect(16, 15, 1, 1); c.fillRect(3, 14, 1, 1); c.fillRect(29, 17, 1, 1);
    });
    TEX.floor = H.pattern(16, 16, function (c) { c.fillStyle = '#cc66ff'; c.fillRect(0, 0, 16, 16); c.fillStyle = '#ff99cc'; c.fillRect(0, 0, 8, 8); c.fillRect(8, 8, 8, 8); });
  }

  // 손님들이 나가는 길에 남긴 방명록(손님 성격대로, 부품을 왜 두고 갔는지)
  var BOOK = [
    { room: '403', name: '금지한', text: '자물쇠 두고 감. 이제 잠글 일 없음. 들어와도 됨.' },
    { room: '409', name: '복사본', text: '손잡이 두 개 놓고 가요. 하나는 혹시 몰라서요.' },
    { room: '304', name: '고대로', text: '문짝… 20년 쓴 건데… 그대로 잘 열릴 거예요… zZ' },
    { room: '301', name: '이사감', text: '옛 문패는 새 문에 다는 거래요. 새집에서 보내요.' },
    { room: '408', name: '오지연', text: '늦어서 미안. 초인종 두고 가요. 누가 오면 알 수 있게.' },
    { room: '413', name: '한아름', text: '문틀은 제가 제일 큰 걸로 놓고 가요!! 세일했어요' },
    { room: '451', name: '한가림', text: '설계도는 ■■ 그렸어요. 문 모양은 ■■■ 비밀.' },
    { room: '503', name: '고장난', text: '전등 놔두고 갑니다. 안 켜지면 껐다 켜세요. 로딩중…' }
  ];
  function drawBook(c, w, h, big) {
    var s = st();
    c.fillStyle = '#ffffcc'; c.fillRect(0, 0, w, h);
    c.fillStyle = '#ff66cc'; c.fillRect(0, 0, w, 2); c.fillRect(0, h - 2, w, 2); c.fillRect(0, 0, 2, h); c.fillRect(w - 2, 0, 2, h);
    // 제목 줄(무지개 글자)
    var title = '♡ 방 명 록 ♡', cols = ['#ff3333', '#ff9900', '#cccc00', '#33cc33', '#3399ff', '#9933ff'];
    var x = w / 2 - H.measure(c, title, 12) / 2;
    Array.from(title).forEach(function (ch, i) { H.text(c, ch, x, 5, { color: cols[i % cols.length] }); x += H.measure(c, ch, 12); });
    c.fillStyle = '#ff99cc'; c.fillRect(6, 20, w - 12, 1);
    var y = 24;
    BOOK.forEach(function (b, i) {
      if (!H.progress.isSolved(s, b.room)) return;
      var t = s.solved[b.room], d = new Date(t);
      var stamp = (d.getMonth() + 1) + '.' + d.getDate() + ' ' + ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2);
      c.fillStyle = i % 2 ? '#fff5e0' : '#ffffe6'; c.fillRect(4, y - 1, w - 8, big ? 28 : 14);
      H.text(c, b.name, 8, y, { color: '#3333cc' });
      H.text(c, stamp, w - 8, y, { color: '#999999', align: 'right' });
      if (big) { H.text(c, b.text, 14, y + 13, { color: '#333333' }); y += 30; }
      else y += 15;
    });
  }

  // ---------- 음악(미디풍). 부품 하나마다 악기 하나 ----------
  var music = { layers: 0, bump: 0 };
  var SONG_ORDER = ['403', '409', '304', '301', '408', '413', '451', '503'];
  var CHORDS = [['C4', 'E4', 'G4'], ['A3', 'C4', 'E4'], ['F3', 'A3', 'C4'], ['G3', 'B3', 'D4']];
  function song() {
    var mel = [];
    SONG_ORDER.forEach(function (id) { mel = mel.concat(H.hotel.PHRASE[id] || [null, null, null, null, null, null, null, null]); });
    return mel;
  }
  function midiAmbient(ac, out) {
    var mel = song(), step = 60 / 132 / 2, next = ac.currentTime + 0.1, i = 0, stopped = false;
    var bus = ac.createGain(); bus.gain.value = 0.9; bus.connect(out);
    var f = H.audio.freq;
    function note(type, fr, t, dur, gain, o) {
      var os = ac.createOscillator(), g = ac.createGain(); os.type = type; os.frequency.value = fr;
      if (o && o.vib) { var l = ac.createOscillator(), lg = ac.createGain(); l.frequency.value = 5.5; lg.gain.value = fr * 0.01; l.connect(lg); lg.connect(os.frequency); l.start(t); l.stop(t + dur + 0.1); }
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      var lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2200;
      os.connect(g); g.connect(lp); lp.connect(bus); os.start(t); os.stop(t + dur + 0.05);
    }
    function hat(t, gain) {
      var n = ac.createBufferSource(), len = Math.floor(ac.sampleRate * 0.05), b = ac.createBuffer(1, len, ac.sampleRate), d = b.getChannelData(0);
      for (var k = 0; k < len; k++) d[k] = (Math.random() * 2 - 1) * (1 - k / len);
      n.buffer = b; var bp = ac.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1800; bp.Q.value = 1.2;
      var g = ac.createGain(); g.gain.value = gain; n.connect(bp); bp.connect(g); g.connect(bus); n.start(t);
    }
    function sched() {
      if (stopped) return;
      while (next < ac.currentTime + 0.25) {
        var lv = music.layers, s = i % mel.length, bar = Math.floor(s / 8), beat = s % 8, ch = CHORDS[bar % 4];
        var m = mel[s];
        // 0: 오르골(처음부터, 드문드문)
        if (m && (lv >= 2 || beat % 2 === 0)) note('sine', f(m), next, 0.5, lv >= 2 ? 0.035 : 0.05);
        if (lv >= 1 && beat % 4 === 0) note('triangle', f(ch[0]) / 2 < 130 ? f(ch[0]) : f(ch[0]) / 2, next, step * 3.5, 0.09);       // 문틀: 베이스
        if (lv >= 2 && m) note('square', f(m), next, step * 0.9, 0.022);                                                         // 문짝: 멜로디
        if (lv >= 3 && beat === 0) ch.forEach(function (n) { note('triangle', f(n), next, step * 7.5, 0.025); });                // 화음
        if (lv >= 4 && beat % 2 === 1) hat(next, 0.05);                                                                          // 찰찰
        if (lv >= 5 && beat % 2 === 0) note('square', f(ch[(beat / 2) % 3]) * 2, next, step * 0.6, 0.012);                       // 아르페지오
        if (lv >= 6 && m && beat % 4 === 2) note('sine', f(m) * 2, next, 0.8, 0.02, { vib: true });                                // 종소리
        if (lv >= 7 && beat % 4 === 0) note('sine', 165, next, 0.18, 0.12);                                                       // 북
        next += step; i++;
      }
    }
    var timer = setInterval(sched, 60); sched();
    return function () { stopped = true; clearInterval(timer); try { bus.disconnect(); } catch (e) {} };
  }

  // ---------- 부품 ----------
  // 문 원점 기준 각 부품의 중심(끌 때 쥐는 곳)
  var PIVOT = { frame: [0, 1.1, 0], panel: [0, 1.03, 0], knob: [W / 2 - 0.12, 1.0, 0.05], lock: [W / 2 - 0.12, 0.84, 0.05], bell: [W / 2 + 0.24, 1.12, 0.03], plate: [0, 1.52, 0.05], lamp: [0, DH + 0.38, 0.1] };
  var MINI = { frame: 0.2, panel: 0.2, knob: 1.8, lock: 1.6, bell: 1.5, plate: 0.9, lamp: 0.9 };
  var TOL = { frame: 0.55, panel: 0.55, knob: 0.28, lock: 0.28, bell: 0.3, plate: 0.3, lamp: 0.35 };
  var SPOT = { frame: [0.62, 0.74, 1.25], panel: [0.95, 0.74, 1.25], knob: [0.55, 0.74, 1.6], lock: [0.8, 0.74, 1.6], bell: [1.05, 0.74, 1.6], plate: [1.58, 0.74, 1.06], lamp: [1.72, 0.74, 1.45], blueprint: [1.45, 0.78, 1.2] };
  // 문패는 설계도 뒤 오른쪽(탁자 안쪽, 초인종에 가리지 않게), 전등은 조금 오른쪽: 커진 문패·전등이 설계도 두루마리 앞을 가려 누르면 문패가 눌렸다(2026-12-16)
  var BASE_Y = { frame: 0, panel: 0, knob: 0, lock: 0, bell: 0, plate: 0, lamp: 0 };
  var SOUND = { frame: 'thud', panel: 'slam', knob: 'click', lock: 'click', bell: 'dingdong', plate: 'paper', lamp: 'click' };
  void BASE_Y;

  function partOpts() { return { plateText: [NAME], lampOn: false }; }
  function miniPart(name) {
    var p = H.door.part(name, partOpts());
    var pv = PIVOT[name], s = MINI[name];
    p.pos = [p.pos[0] - pv[0], p.pos[1] - pv[1], p.pos[2] - pv[2]];
    var g = H.group({ name: 'p_' + name, label: { frame: '문틀', panel: '문짝', knob: '손잡이', lock: '자물쇠', bell: '초인종', plate: '문패', lamp: '전등' }[name] });
    var sp = SPOT[name];
    var lift = name === 'frame' || name === 'panel' ? (DH / 2 + 0.1) * s : 0.06 * s + 0.03;
    g.data.home = [sp[0], sp[1] + lift, sp[2]]; g.data.s = s; g.data.part = name;
    g.pos = g.data.home.slice(); g.scl = [s, s, s];
    if (name === 'lamp') g.rot = [0, 0, 0];
    g.add(p);
    g.drag = {
      plane: 'xy',
      start: function () { if (R.busy) return; H.sfx('pop'); R.dragging = name; },
      move: function () { aimAt(name); },
      drop: function (wp, below, node, dg) { R.dragging = null; hideAim(); if (dg && dg.moved) tryAttach(name, wallPoint()); }
    };
    g.onClick = function (hit) {
      if (R.busy) return;
      if (hit && hit.keyboard) { tryAttach(name, null, true); return; }
      if (R.fallback && !R.dragged) { tryAttach(name, null, true); return; }
      // 마우스로 누르기만: 폴짝 + 갈 자리가 깜빡
      hopNode(g); H.sfx('pop'); blinkGhost(name);
    };
    g.pickable = true;
    return g;
  }
  function hopNode(g) {
    var y0 = g.data.home[1];
    return H.anim(0.3, function (k, r) { g.pos[1] = y0 + Math.sin(r * Math.PI) * 0.08; }, { ease: 'linear', group: 'room' });
  }
  // 마우스가 가리키는 벽(z=0) 위의 점
  function wallPoint() {
    var r = H.camera.ray(H.input.nx, H.input.ny);
    if (Math.abs(r.d[2]) < 1e-6) return null;
    var t = (0.05 - r.o[2]) / r.d[2]; if (t < 0) return null;
    return [r.o[0] + r.d[0] * t, r.o[1] + r.d[1] * t, 0.05];
  }
  function aimAt(name) {
    var p = wallPoint(); if (!p || !R.aim) return;
    var tg = PIVOT[name], near = L.near(p, tg, TOL[name]);
    R.aim.visible = near;
    if (near) { R.aim.pos = [tg[0], tg[1], 0.12]; var sc = name === 'frame' || name === 'panel' ? 3.2 : 1; R.aim.scl = [sc, sc * (name === 'frame' || name === 'panel' ? 1.6 : 1), 1]; }
    var g = R.parts[name];
    if (g) { var tgt = near ? 1 : 0; g.data.k = (g.data.k || 0) + (tgt - (g.data.k || 0)) * 0.3; }
  }
  function hideAim() { if (R.aim) R.aim.visible = false; }

  // 붙이기 시도. at: 놓은 벽 위의 점(키보드·대체 도구면 null + direct)
  function tryAttach(name, at, direct) {
    var g = R.parts[name]; if (!g || R.busy) return;
    if (!direct && (!at || !L.near(at, PIVOT[name], TOL[name]))) { missDrop(g, name); return; }
    var res = L.attach(R.s, name);
    var tg = PIVOT[name];
    R.busy = true;
    var from = g.pos.slice(), s0 = g.scl[0];
    if (res.result === 'ok') {
      var lock = H.input.lock();
      H.anim(0.22, function (k) {
        g.pos = H.v3.lerp(from, [tg[0], tg[1], tg[2]], k);
        var s = s0 + (1 - s0) * k; g.scl = [s, s, s]; g.rot = [0, 0, 0];
      }, { ease: 'in', group: 'room' }).then(function () {
        R.s = res.state; saveS();
        g.remove(); delete R.parts[name];
        thunk(name);
        rebuildDoor();
        R.busy = false; lock();
        H.progressed();
        afterAttach(name);
      });
    } else {
      // 너무 이름: 벽에 닿았다가 툭 떨어진다
      H.anim(0.2, function (k) { g.pos = H.v3.lerp(from, [tg[0], tg[1], 0.25], k); }, { ease: 'out', group: 'room' }).then(function () {
        H.sfx('blocked');
        var p1 = g.pos.slice(), floorY = 0.06 + (name === 'frame' || name === 'panel' ? (DH / 2) * s0 : 0.04);
        return H.anim(0.55, function (k, raw) { g.pos = [p1[0], p1[1] + (floorY - p1[1]) * H.ease.bounce(raw), p1[2] + 0.4 * raw]; g.rot[2] = raw * 0.5; }, { ease: 'linear', group: 'room' });
      }).then(function () {
        H.sfx('thud');
        if (res.result === 'noplan') wiggle(R.parts.blueprint || R.blueprintRoll); else blinkGhost(L.next(R.s)[0]);
        return H.after(0.5, function () {});
      }).then(function () { g.rot = [0, 0, 0]; goHome(g); R.busy = false; });
    }
  }
  // 점선 밖에 놓음: 덜컹 흔들리고 갈 자리(점선)가 깜빡인 뒤 탁자로 돌아간다(2026-12-16 평가 3회차: 무반응으로 보였음)
  function missDrop(g, name) {
    H.sfx('blocked');
    H.wobble(g, 'rot', 2, 0.35, function (r) { return Math.sin(r * Math.PI * 6) * 0.14 * (1 - r); });
    if (R.s && R.s.blueprint) blinkGhost(name); else wiggle(R.parts.blueprint || R.blueprintRoll);
    H.after(0.36, function () { if (R.parts[name] === g && R.dragging !== name) { goHome(g); H.sfx('swing'); } });
  }
  function goHome(g) {
    var from = g.pos.slice(), r0 = g.rot.slice();
    return H.anim(0.35, function (k, raw) { var p = H.v3.lerp(from, g.data.home, k); p[1] += Math.sin(raw * Math.PI) * 0.12; g.pos = p; g.rot = [r0[0] * (1 - k), r0[1] * (1 - k), r0[2] * (1 - k)]; }, { ease: 'inOut', group: 'room' });
  }
  function wiggle(n) {
    if (!n) return;
    H.anim(0.6, function (k, r) { n.rot[2] = Math.sin(r * 20) * 0.15 * (1 - r); }, { ease: 'linear', group: 'room' });
  }
  // 붙는 손맛: 쿵 + 흔들림 + 먼지 + 반짝 + 음악 층
  function thunk(name) {
    H.sfx('stamp'); H.sfx(SOUND[name], { delay: 0.04 });
    music.layers = L.layers(R.s); music.bump = 1;
    var c0 = H.camera.pos.slice(), amp = name === 'frame' || name === 'panel' ? 0.05 : 0.02;
    H.anim(0.35, function (k, r) { H.camera.pos = [c0[0] + Math.sin(r * 47) * amp * (1 - r), c0[1] + Math.sin(r * 61) * amp * (1 - r), c0[2]]; }, { ease: 'linear', group: 'room' })
      .then(function () { H.camera.pos = c0; });
    var tg = PIVOT[name], rr = H.rng(R.s.attached.length * 13 + 1);
    for (var i = 0; i < 14; i++) {
      (function () {
        var cols = [[1, 1, 0], [1, 0.4, 0.8], [0.4, 1, 1], [1, 1, 1]];
        var p = H.box(0.025, 0.025, 0.025, { albedo: cols[i % 4], emissive: 1, glow: 0.6, outline: false, castShadow: false, pos: [tg[0], tg[1], 0.15] });
        p.noPick = true; R.root.add(p);
        var a = rr() * Math.PI * 2, sp = 0.4 + rr() * 0.8, vx = Math.cos(a) * sp, vy = Math.sin(a) * sp + 0.4;
        H.anim(0.7, function (k, raw) { p.pos = [tg[0] + vx * raw, tg[1] + vy * raw - 1.2 * raw * raw, 0.15 + raw * 0.3]; var s = 1 - raw; p.scl = [s, s, s]; }, { ease: 'linear', group: 'room' }).then(function () { p.remove(); });
      })();
    }
    H.anim(0.5, function (k) { R.door.setAll({ glow: 0.5 * (1 - k) }); }, { ease: 'out', group: 'room' });
    // 새 악기를 혼자 한 번 들려준다
    var ph = H.hotel.PHRASE[SONG_ORDER[(R.s.attached.length - 1) % 8]];
    if (ph) H.audio.phrase(ph.slice(0, 4), 200);
  }
  function blinkGhost(name) {
    if (!name || !R.ghost) return;
    R.ghostBlink = { name: name, t: 1.2 };
  }

  function saveS() { var c = H.nav.ctx; if (c && c.id === '404') { c.state.door = R.s; c.save(); } }

  // ---------- 문 ----------
  function rebuildDoor() {
    if (R.door) R.door.remove();
    var parts = L.PARTS.filter(function (p) { return R.s.attached.indexOf(p) >= 0; });
    var done = L.isComplete(R.s);
    R.door = H.door.build({ name: 'door404', parts: parts, plateText: [NAME], lampOn: parts.indexOf('lamp') >= 0, rot: [0, 0, 0], pos: [0, 0, 0],
      label: done ? '문' : null, onClick: done ? function () { clickDoor(); } : null, hoverOutline: true });
    R.door.pickable = done;
    R.root.add(R.door);
    drawGhost();
  }
  // 벽의 문 윤곽(설계도). 아직 안 붙은 부품 자리만 점선
  function drawGhost() {
    if (!R.ghost) return;
    var on = R.s.blueprint;
    R.ghost.visible = on;
    if (!on) return;
    var att = R.s.attached, blink = R.ghostBlink && Math.floor(R.ghostBlink.t * 6) % 2 ? R.ghostBlink.name : null;
    R.ghost.redraw(function (c, w, h) {
      c.clearRect(0, 0, w, h);
      var sx = w / 1.6, sy = h / 2.8, ox = w / 2, oy = h;   // 미터 → 캔버스(원점: 문 아래 가운데)
      function X(x) { return Math.round(ox + x * sx); } function Y(y) { return Math.round(oy - y * sy); }
      function dash(x0, y0, x1, y1, col) { c.fillStyle = col; var n = Math.max(Math.abs(X(x1) - X(x0)), Math.abs(Y(y1) - Y(y0))); for (var i = 0; i <= n; i++) if ((i >> 1) % 2 === 0) c.fillRect(Math.round(X(x0) + (X(x1) - X(x0)) * i / n), Math.round(Y(y0) + (Y(y1) - Y(y0)) * i / n), 1, 1); }
      function rect(x0, y0, x1, y1, col) { dash(x0, y0, x1, y0, col); dash(x1, y0, x1, y1, col); dash(x1, y1, x0, y1, col); dash(x0, y1, x0, y0, col); }
      var cyan = '#66ffff', hi = '#ffff00';
      if (att.indexOf('frame') < 0) { var cf = blink === 'frame' ? hi : cyan; rect(-W / 2 - 0.13, 0, W / 2 + 0.13, DH + 0.13, cf); rect(-W / 2, 0.02, W / 2, DH, cf); }
      if (att.indexOf('panel') < 0) { var cp = blink === 'panel' ? hi : cyan; for (var k = 1; k < 4; k++) dash(-W / 2 + W * k / 4, 0.05, -W / 2 + W * k / 4, DH - 0.05, cp); }
      [['knob', 0.05], ['lock', 0.04], ['bell', 0.06], ['plate', 0.08], ['lamp', 0.1]].forEach(function (q) {
        if (att.indexOf(q[0]) >= 0) return;
        var p = PIVOT[q[0]], r = q[1], col = blink === q[0] ? hi : '#ff99ff';
        if (q[0] === 'plate') rect(p[0] - 0.18, p[1] - 0.085, p[0] + 0.18, p[1] + 0.085, col);
        else rect(p[0] - r, p[1] - r, p[0] + r, p[1] + r, col);
      });
    });
  }

  // ---------- 손님 ----------
  var GUEST_LINES = [
    '제 홈페이지 어때요? 2006년에 만들었어요.',
    '방문자 수는… 아직 0이에요.',
    '안전모는 엄마가 사 줬어요.',
    '저 별 벽지, 제가 고른 거예요.'
  ];

  function clickDoor() {
    if (R.busy || R.opening) return;
    if (solved()) { exitAfterEnding(); return; }
    finale();
  }

  // 문을 연다 → 안쪽 빛이 밖으로 → 카메라가 문을 지나 → 번쩍 → 퇴실(오르골·숙박부 도장) → 손님이 다 떠난 로비.
  // 2026-12-16 사용자 결정: 여기서 바로 엔딩으로 가지 않는다. 로비 현관을 나가면 첫 화면 문 앞에서 엔딩(home.js)
  function finale() {
    R.opening = true;
    var unlock = H.input.lock(), cam = H.camera, S = H.scene;
    H.door.turnKnob(R.door, 0.3);
    R.guest && H.folk.hop(R.guest);
    H.after(0.45, function () {
      H.door.open(R.door, 0.95, 2.0);
      H.anim(2.0, function (k) { R.door.data.setLeak(k); S.look.exposure = 1.1 + k * 0.3; }, { ease: 'in', group: 'room' });
    });
    var p0 = cam.pos.slice(), t0 = cam.target.slice();
    H.anim(2.6, function (k) {
      var e = H.ease.inOut(k);
      cam.pos = [p0[0] * (1 - e), p0[1] + (1.25 - p0[1]) * e, p0[2] + (-0.7 - p0[2]) * e];
      cam.target = [t0[0] * (1 - e), 1.1 + 0.1 * e, t0[2] + (-3 - t0[2]) * e];
      cam.fov = 52 + e * 12;
    }, { ease: 'linear', delay: 1.3, group: 'room' }).then(function () {
      return H.anim(0.45, function (k) { H.flash = k; }, { ease: 'linear', keep: true });
    }).then(function () {
      return H.solve('404', { stay: true });
    }).then(function () {
      unlock(); R.keepFlash = true;
      return H.go(H.progress.leaveRoute(st(), '404') || 'lobby', { instant: true });
    }).then(function () { H.anim(0.9, function (k) { H.flash = 1 - k; }, { ease: 'out', keep: true }); });
  }

  // 문을 달고 나간 뒤(엔딩 전·뒤): 문을 열고 나가면 손님이 다 떠난 로비(2026-12-16 사용자 결정)
  function exitAfterEnding() {
    R.opening = true;
    var unlock = H.input.lock(), cam = H.camera;
    H.door.turnKnob(R.door, 0.3);
    H.after(0.4, function () { H.door.open(R.door, 0.95, 1.4); });
    var p0 = cam.pos.slice();
    H.anim(1.8, function (k) { cam.pos = [p0[0] * (1 - k), p0[1] + (1.25 - p0[1]) * k, p0[2] + (-0.7 - p0[2]) * k]; cam.target = [0, 1.15, -3 * k]; }, { ease: 'inOut', delay: 0.9, group: 'room' })
      .then(function () { return H.anim(0.4, function (k) { H.flash = k; }, { ease: 'linear', keep: true }); })
      .then(function () { unlock(); R.keepFlash = true; return H.go(H.progress.leaveRoute(st(), '404') || 'lobby', { instant: true }); })
      .then(function () { H.anim(0.8, function (k) { H.flash = 1 - k; }, { ease: 'out', keep: true }); });
  }

  // ---------- 방 꾸미기 ----------
  function marqueePlane() {
    var txt = '★ 어서오세요 ★ 제 홈페이지에 놀러 와 주셔서 감사합니다 ~ ♡ 방명록 꼭 남겨 주세요 ♡ 문 다는 중 ~ ';
    var cv = H.canvas(256, 16), tw = 0, off = 0, dir = 1;
    var n = H.plane(2.56, 0.16, { name: 'marquee', label: '흐르는 글', pos: [0, 2.48, 0.02], albedo: 1, emissive: 0.9, outline: false,
      onClick: function () { dir = -dir; H.sfx('tick'); H.sfx('tick', { delay: 0.06 }); } });
    n.mat.map = H.tex(cv);
    n.update = function (dt) {
      var c = cv.getContext('2d'); if (!tw) tw = H.measure(c, txt, 12);
      off = (off + dt * 34 * dir + tw * 10) % tw;
      c.fillStyle = '#000000'; c.fillRect(0, 0, 256, 16);
      var cols = ['#ffff00', '#00ffff', '#ff66ff', '#66ff66'];
      for (var x = -off; x < 256; x += tw) H.text(c, txt, x, 2, { color: cols[Math.floor(x / tw + 50) % 4] });
      n.mat.map.dirty = true;
    };
    return n;
  }
  function rainbowPlane(y, name) {
    var cv = H.canvas(128, 4), sp = 1, off = 0;
    var n = H.plane(2.56, 0.06, { name: name, label: '무지개 선', pos: [0, y, 0.02], albedo: 1, emissive: 1, outline: false,
      onClick: function () { sp = sp > 3 ? 1 : sp * 2.5; H.sfx('whoosh'); } });
    n.mat.map = H.tex(cv);
    var cols = ['#ff0000', '#ff9900', '#ffff00', '#00ff00', '#0099ff', '#6633ff', '#ff00ff'];
    n.update = function (dt) {
      off += dt * 20 * sp; var c = cv.getContext('2d');
      for (var x = 0; x < 128; x++) { c.fillStyle = cols[Math.floor((x + off) / 6) % cols.length]; c.fillRect(x, 0, 1, 4); }
      n.mat.map.dirty = true;
    };
    return n;
  }
  function signPlane() {
    var cv = H.canvas(48, 40), t = 0, speed = 1;
    var n = H.plane(0.58, 0.48, { name: 'sign404', label: '표지판', pos: [-1.45, 1.95, 0.02], albedo: 1, emissive: 0.7,
      onClick: function () { speed = 6; H.sfx('click'); H.sfx('click', { delay: 0.1 }); H.after(1.2, function () { speed = 1; }); } });
    n.mat.map = H.tex(cv);
    n.update = function (dt) {
      t += dt * speed; var c = cv.getContext('2d'), f = Math.floor(t * 2) % 2;
      c.fillStyle = '#ffcc00'; c.fillRect(0, 0, 48, 40);
      c.fillStyle = '#000000';
      for (var i = -40; i < 48; i += 8) for (var k = 0; k < 4; k++) { c.fillRect(i + k + (f ? 4 : 0), k, 4, 1); c.fillRect(i + k + (f ? 0 : 4), 36 + k, 4, 1); }
      H.text(c, NAME, 24, 5, { color: '#000', align: 'center' });
      // 삽질하는 사람(두 장 번갈아)
      c.fillRect(17, 22, 3, 3); c.fillRect(18, 25, 1, 6); c.fillRect(16, 31, 1, 4); c.fillRect(20, 31, 1, 4);
      if (f) { c.fillRect(19, 26, 6, 1); c.fillRect(25, 26, 1, 6); c.fillRect(24, 32, 3, 2); }
      else { c.fillRect(19, 27, 5, 1); c.fillRect(24, 28, 1, 5); c.fillRect(23, 33, 3, 2); c.fillStyle = '#663300'; c.fillRect(28, 33, 2, 1); }
      n.mat.map.dirty = true;
    };
    return n;
  }
  function counterPlane() {
    var cv = H.canvas(64, 30), roll = 0;
    var n = H.plane(0.64, 0.3, { name: 'counter404', label: '방문자 수', pos: [1.38, 2.05, 0.02], albedo: 1, emissive: 0.8,
      onClick: function () { roll = 0.8; H.sfx('flap'); } });
    n.mat.map = H.tex(cv);
    n.update = function (dt) {
      var c = cv.getContext('2d'), v = ended() ? (flag('visit404') || { total: 1, today: 1 }) : { total: 0, today: 0 };
      roll = Math.max(0, roll - dt);
      c.fillStyle = '#000033'; c.fillRect(0, 0, 64, 30); c.fillStyle = '#6666ff'; c.fillRect(0, 0, 64, 1); c.fillRect(0, 29, 64, 1);
      function num(x) { return roll > 0 ? String(Math.floor(Math.random() * 9)) : String(x); }
      H.text(c, 'TODAY', 3, 2, { color: '#ff6666' }); H.text(c, num(v.today), 61, 2, { color: '#00ff00', align: 'right' });
      H.text(c, 'TOTAL', 3, 15, { color: '#ffff66' }); H.text(c, num(v.total), 61, 15, { color: '#00ff00', align: 'right' });
      n.mat.map.dirty = true;
    };
    return n;
  }
  function bookPlane() {
    var n = H.canvasPlane(120, 140, function (c, w, h) { drawBook(c, w, h, false); },
      { name: 'guestbook', label: '방명록', scale: 0.0052, pos: [1.4, 1.2, 0.02], albedo: 1, emissive: 0.6, cursor: 'zoom-in',
        onClick: function () { showBook(); } });
    return n;
  }
  function showBook() {
    H.sfx('paper');
    var cv = H.canvas(300, 270, function (c, w, h) { drawBook(c, w, h, true); });
    H.ui.sheet(cv, { width: 84, label: '방명록' });
  }
  // 2006년 홈페이지식 마우스 꼬리별(장난)
  function makeTrail() {
    var cv = H.el('canvas', 'trail404', document.getElementById('overlay'));
    cv.style.cssText = 'position:fixed;inset:0;width:100vw;height:100vh;pointer-events:none;image-rendering:pixelated;z-index:1;';
    var parts = [], lx = null, ly = null;
    R.trail = { cv: cv, tick: function (dt) {
      var w = H.view.w, h = H.view.h; if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
      var sx = w / H.view.cssW, sy = h / H.view.cssH, mx = H.input.x * sx, my = H.input.y * sy;
      if (H.input.inside && !R.opening && (lx == null || Math.hypot(mx - lx, my - ly) > 2)) {
        var cols = ['#ffff00', '#ff66ff', '#66ffff', '#ffffff'];
        parts.push({ x: mx + (Math.random() - 0.5) * 4, y: my + 2, vy: 6 + Math.random() * 10, life: 0.9, c: cols[parts.length % 4] });
        lx = mx; ly = my; if (parts.length > 60) parts.shift();
      }
      var c = cv.getContext('2d'); c.clearRect(0, 0, w, h);
      parts = parts.filter(function (p) {
        p.life -= dt; p.y += p.vy * dt; if (p.life <= 0) return false;
        c.fillStyle = p.c; var x = Math.round(p.x), y = Math.round(p.y);
        if (p.life > 0.45) { c.fillRect(x - 1, y, 3, 1); c.fillRect(x, y - 1, 1, 3); } else c.fillRect(x, y, 1, 1);
        return true;
      });
    } };
  }

  function buildRoom(ctx) {
    var S = H.scene, g = R.root = H.group({ name: 'room404' });
    S.add(g);
    S.ambient = [0.62, 0.58, 0.66]; S.fog = 0.02; S.look = { exposure: 1.05, gamma: 1, ao: 0.6, darkEdge: 0.3, bg: 0 };
    S.lamp = { on: true, intensity: 0.7, range: 3.2, color: [1, 1, 1], accent: 0, offset: 0.6, follow: 10 };
    S.shadow = { pos: [1.2, 2.8, 3.0], target: [0, 0.6, 0.4], fov: 80, range: 9, intensity: 0.7, color: [1, 1, 1], accent: 0 };
    var hw2 = W / 2 + 0.13, top = DH + 0.13, RW = 2.3, RD = 4.4;
    // 뒷벽(문 구멍)
    g.add(H.box(RW - hw2, 3.0, 0.2, { name: 'wallL', pos: [-(hw2 + (RW - hw2) / 2), 1.5, -0.1], albedo: 1, map: TEX.star, uv: 'world', uvScale: 1.6 }));
    g.add(H.box(RW - hw2, 3.0, 0.2, { name: 'wallR', pos: [hw2 + (RW - hw2) / 2, 1.5, -0.1], albedo: 1, map: TEX.star, uv: 'world', uvScale: 1.6 }));
    g.add(H.box(hw2 * 2, 3.0 - top, 0.2, { name: 'wallT', pos: [0, top + (3.0 - top) / 2, -0.1], albedo: 1, map: TEX.star, uv: 'world', uvScale: 1.6 }));
    // 옆벽·바닥·천장
    [-1, 1].forEach(function (s) { g.add(H.box(0.1, 3.0, RD, { pos: [s * RW, 1.5, RD / 2], albedo: 0.9, map: TEX.star, uv: 'world', uvScale: 1.6 })); });
    var fl = H.plane(RW * 2, RD, { up: true, pos: [0, 0, RD / 2], albedo: 0.85, repeat: [RW * 2 / 0.5, RD / 0.5] }); fl.mat.map = TEX.floor; g.add(fl);
    g.add(H.plane(RW * 2, RD, { pos: [0, 3.0, RD / 2], rot: [Math.PI / 2, 0, 0], albedo: [0.4, 0.3, 0.6] }));
    // 문 구멍 너머: 아무도 안 온 어둠
    var voidP = H.plane(1.6, 2.6, { name: 'void', label: '복도로', pos: [0, 1.3, -0.9], albedo: 0, unlit: true, outline: false, castShadow: false,
      onClick: function () {
        if (R.busy || R.opening || L.isComplete(R.s) || R.s.attached.indexOf('panel') >= 0) return;
        R.busy = true; for (var i = 0; i < 3; i++) H.sfx('step', { delay: i * 0.28 });
        H.tween(H.camera.pos, { 2: 0.6 }, 0.8, { ease: 'in', group: 'room' }).then(function () { H.go('hall', { focus: 'wall' }); });
      } });
    g.add(voidP);
    // 부서진 가장자리 조각
    var rr = H.rng(4040);
    for (var i = 0; i < 7; i++) g.add(H.box(0.08 + rr() * 0.1, 0.05 + rr() * 0.06, 0.08, { pos: [(rr() - 0.5) * 1.8, 0.03, 0.15 + rr() * 0.5], rot: [0, rr() * 3, 0], albedo: [0.4, 0.4, 0.8] }));
    // 꾸밈
    g.add(marqueePlane());
    g.add(rainbowPlane(2.6, 'rainbow1'));
    g.add(rainbowPlane(2.36, 'rainbow2'));
    g.add(signPlane());
    g.add(counterPlane());
    g.add(bookPlane());
    // 미디 재생기(누르면 처음부터, 장난)
    var midi = H.canvasPlane(40, 14, function (c) {
      c.fillStyle = '#c0c0c0'; c.fillRect(0, 0, 40, 14); c.fillStyle = '#808080'; c.fillRect(0, 13, 40, 1); c.fillRect(39, 0, 1, 14);
      c.fillStyle = '#000'; for (var k = 0; k < 4; k++) c.fillRect(4, 4 + k, 1 + k * 0, 1), c.fillRect(4 + k, 3 + k, 1, 8 - k * 2);
      c.fillStyle = '#008000'; c.fillRect(12, 6, 24, 2);
    }, { name: 'midi', label: '음악', scale: 0.008, pos: [-1.45, 1.45, 0.02], albedo: 1, emissive: 0.6,
      onClick: function () { H.sfx('click'); H.audio.phrase(H.hotel.PHRASE['404'], 180); } });
    g.add(midi);
    // 책상(부품 자리)
    g.add(H.box(1.5, 0.06, 0.75, { name: 'table', pos: [1.1, 0.71, 1.4], albedo: [1, 0.6, 0.2] }));
    [[0.42, 1.1], [1.78, 1.1], [0.42, 1.7], [1.78, 1.7]].forEach(function (p) { g.add(H.box(0.05, 0.7, 0.05, { pos: [p[0], 0.35, p[1]], albedo: [0.8, 0.4, 0.1] })); });
    // 조명
    S.light({ pos: [0, 2.7, 1.6], intensity: 0.7, range: 4.5, accent: 0.1, color: [1, 0.95, 0.9] });
    S.light({ pos: [-1.6, 2.2, 0.6], intensity: 0.5, range: 2.5, accent: 0.3, color: [1, 0.6, 1] });
    S.light({ pos: [1.6, 2.2, 0.6], intensity: 0.5, range: 2.5, accent: 0.3, color: [0.6, 1, 1] });
    // 설계도 윤곽
    R.ghost = H.canvasPlane(96, 168, function (c) { c.clearRect(0, 0, 96, 168); }, { name: 'ghost', scale: 1.6 / 96, pos: [0, 1.4, 0.03], albedo: 1, glow: 0.7, mapGlow: true, emissive: 1, unlit: true, outline: false, castShadow: false });
    R.ghost.noPick = true; g.add(R.ghost);
    R.aim = H.canvasPlane(16, 16, function (c) { c.clearRect(0, 0, 16, 16); c.fillStyle = '#ffff00'; [[0, 0], [12, 0], [0, 12], [12, 12]].forEach(function (p) { c.fillRect(p[0], p[1], 4, 1); c.fillRect(p[0], p[1], 1, 4); c.fillRect(p[0] + 3, p[1], 1, 4); c.fillRect(p[0], p[1] + 3, 4, 1); }); },
      { name: 'aim', scale: 0.02, albedo: 1, glow: 1, mapGlow: true, unlit: true, outline: false, castShadow: false, visible: false });
    R.aim.noPick = true; g.add(R.aim);
    // 손님
    var gu = H.folk.make('pointer', { scale: 0.9, name: 'guest404', label: '손님', onClick: function () { talk(); } });
    gu.pos = [-1.0, 0, 1.35]; gu.rot = [0, 0.35, 0]; gu.visible = !ctx.first || ended() || !!ctx.state.met;
    H.folk.idle(gu); g.add(gu); R.guest = gu;
  }

  function addParts() {
    R.parts = {};
    var have = L.doorParts(H.progress.parts(st()));
    // 진행 상태에 없는 부품(디버그로 들어온 경우 등)도 막다른 길이 없게 모두 놓는다
    L.PARTS.forEach(function (p) {
      if (R.s.attached.indexOf(p) >= 0) return;
      var m = miniPart(p); if (have.indexOf(p) < 0) m.data.extra = true;
      R.root.add(m); R.parts[p] = m;
    });
    if (!R.s.blueprint) {
      var roll = H.group({ name: 'blueprint', label: '설계도', pos: SPOT.blueprint.slice(), rot: [0, 0.3, 0], onClick: function () { unrollBlueprint(); } });
      roll.add(H.cyl(0.035, 0.035, 0.34, 12, { rot: [0, 0, Math.PI / 2], albedo: [0.3, 0.5, 1] }));
      roll.add(H.cyl(0.037, 0.037, 0.02, 12, { rot: [0, 0, Math.PI / 2], pos: [0.06, 0, 0], albedo: [1, 1, 1] }));
      roll.pickable = true; R.root.add(roll); R.blueprintRoll = roll;
    }
  }

  function unrollBlueprint() {
    if (R.s.blueprint || R.busy) return;
    R.busy = true;
    var roll = R.blueprintRoll, from = roll.pos.slice();
    H.sfx('paper'); H.sfx('whoosh', { delay: 0.1 });
    H.anim(0.5, function (k, r) { roll.pos = [from[0] + (0 - from[0]) * k, from[1] + (1.2 - from[1]) * k + Math.sin(r * Math.PI) * 0.3, from[2] + (0.1 - from[2]) * k]; roll.rot[1] = 0.3 + r * 6; }, { ease: 'inOut', group: 'room' })
      .then(function () {
        roll.visible = false;
        R.s = L.unroll(R.s); saveS(); H.progressed();
        R.ghost.visible = true; R.ghost.scl = [1, 0.02, 1];
        H.sfx('paper');
        return H.anim(0.6, function (k) { R.ghost.scl = [1, k, 1]; drawGhost(); }, { ease: 'out', group: 'room' });
      }).then(function () { R.busy = false; blinkGhost('frame'); if (R.guest) H.folk.hop(R.guest); });
  }

  function talk() {
    if (!R.guest || R.busy) return;
    H.folk.hop(R.guest);
    if (ended()) { H.say({ who: NAME, text: '또 찾아 주셨네요.' }); return; }
    if (L.isComplete(R.s)) { H.say([{ who: NAME, text: '저는 누가 뭔가를 찾았을 때만 나타나는 커서거든요.' }, { who: NAME, text: '…클릭해 보실래요?' }]); return; }
    R.talkN = ((R.talkN || 0) + 1) % GUEST_LINES.length;
    H.say({ who: NAME, text: GUEST_LINES[R.talkN] });
  }

  function afterAttach(name) {
    if (R.guest) { H.folk.hop(R.guest); H.folk.look(R.guest, 0.6); }
    if (name === 'frame') H.say({ who: NAME, text: '와… 문틀이다.' });
    if (L.isComplete(R.s)) {
      H.after(0.8, function () {
        if (H.nav.id !== '404') return;
        H.say([{ who: NAME, text: '저는 누가 뭔가를 찾았을 때만 나타나는 커서거든요.' }, { who: NAME, text: '…클릭해 보실래요?' }]);
      });
    }
  }

  H.room({
    id: '404',
    palette: PAL,
    cursor: 'pointer',
    initialState: function () { return { door: L.create(), met: false }; },
    ambient: midiAmbient,
    hints: [
      { draw: function (c, w, h, t, col) {   // 설계도 두루마리와 벽의 문 윤곽
        c.fillStyle = col.ink; c.fillRect(8, 40, 22, 6); c.fillRect(6, 41, 2, 4); c.fillRect(30, 41, 2, 4);
        H.glyph.arrow(c, 22, 36, 40, 22, { ink: col.ink, head: 4 });
        for (var y = 6; y < 58; y += 4) { c.fillRect(46, y, 1, 2); c.fillRect(68, y, 1, 2); }
        for (var x = 46; x < 69; x += 4) { c.fillRect(x, 6, 2, 1); }
      } },
      { draw: function (c, w, h, t, col) {   // 1 문틀 → 2 문짝 → 나머지
        c.fillStyle = col.ink;
        var k = Math.floor(t) % 3;
        c.fillRect(48, 6, 2, 52); c.fillRect(70, 6, 2, 52); c.fillRect(48, 6, 24, 2);
        if (k >= 1) { c.fillRect(51, 9, 18, 49); c.fillStyle = col.paper; c.fillRect(53, 11, 14, 45); c.fillStyle = col.ink; }
        if (k === 0) { c.fillRect(8, 30, 2, 20); c.fillRect(18, 30, 2, 20); c.fillRect(8, 30, 12, 2); H.glyph.arrow(c, 24, 40, 44, 32, { ink: col.ink, head: 4 }); }
        if (k === 1) { c.fillRect(8, 30, 12, 20); H.glyph.arrow(c, 24, 40, 48, 32, { ink: col.ink, head: 4 }); }
        if (k === 2) { c.fillStyle = col.accent; c.fillRect(64, 32, 3, 3); c.fillRect(58, 16, 8, 4); c.fillRect(74, 28, 2, 5); }
      } },
      { draw: function (c, w, h, t, col) {   // 부품이 반짝: 누르면 붙는다
        c.fillStyle = col.ink; c.fillRect(10, 40, 56, 3);
        var on = Math.floor(t * 3) % 2; c.fillStyle = on ? col.accent : col.ink;
        c.fillRect(16, 32, 8, 8); c.fillRect(32, 34, 6, 6); c.fillRect(48, 30, 10, 10);
        c.fillStyle = col.ink; c.fillRect(36, 12, 1, 14); c.fillRect(30, 18, 13, 1);
      } }
    ],
    fallback: function () {
      R.fallback = true;
      if (!R.s.blueprint) unrollBlueprint();
      Object.keys(R.parts || {}).forEach(function (k) { R.parts[k].setAll({ glow: 0.35 }); });
    },
    build: function (ctx) {
      makeTex();
      R = { s: (ctx.state.door && ctx.state.door.attached) ? ctx.state.door : L.create(), parts: {}, busy: false, opening: false };
      if (ended()) R.s = { blueprint: true, attached: L.PARTS.slice() };
      music.layers = L.layers(R.s);
      buildRoom(ctx);
      rebuildDoor();
      if (!ended()) addParts();
      H.camera.set({ pos: [0, 1.5, 3.6], target: [0, 1.05, 0], fov: 52, parallax: 0.12 });
      makeTrail();
    },
    enter: function (ctx) {
      // 찾지 않고 주소로 온 경우: 빈 벽 앞으로
      if (!ended() && !flag('found404') && !H.progress.isSolved(st(), '404')) {
        H.after(0.05, function () { if (H.nav.id === '404') H.go('hall', { focus: 'wall', replace: true }); });
        return;
      }
      if (ended()) {
        var v = L.countVisit(flag('visit404'), dayKey(Date.now()), dayKey(st().finishedAt));
        H.game.setFlag('visit404', v); H.game.setFlag('visitors', v.total);
        H.after(0.8, function () { if (H.nav.id === '404' && R.guest) { H.folk.hop(R.guest); H.say({ who: NAME, text: '또 찾아 주셨네요.' }); } });
        return;
      }
      if (!ctx.state.met) {
        ctx.state.met = true; ctx.save();
        H.after(0.9, function () {
          if (H.nav.id !== '404') return;
          H.folk.appear(R.guest).then(function () {
            return H.say([{ who: NAME, text: '…저를 찾으셨어요?' }, { who: NAME, text: '문을 못 달았어요. 문이 없으니 아무도 못 오고, 아무도 안 오니 문 달 일도 없고.' }]);
          }).then(function () { if (!R.s.blueprint) wiggle(R.blueprintRoll); });
        });
      } else if (L.isComplete(R.s)) {
        H.after(0.6, function () { if (H.nav.id === '404') talk(); });
      }
    },
    update: function (dt, t) {
      if (R.trail) R.trail.tick(dt);
      if (R.ghostBlink) { R.ghostBlink.t -= dt; drawGhost(); if (R.ghostBlink.t <= 0) { R.ghostBlink = null; drawGhost(); } }
      // 설계도가 아직이면 두루마리가 가끔 꿈틀
      if (R.blueprintRoll && !R.s.blueprint && !R.busy && Math.floor(t / 4) !== R._wig) { R._wig = Math.floor(t / 4); if (R._wig % 2 === 0) wiggle(R.blueprintRoll); }
      // 끄는 중이 아닐 때 부품 살짝 둥실
      if (R.parts) for (var k in R.parts) { var g = R.parts[k]; if (R.dragging !== k && !R.busy && H.input.dragging == null) { /* 제자리 */ } void g; }
      if (R.guest && H.input.hit && !R.opening) H.folk.look(R.guest, H.clamp(H.input.nx * 1.5, -1, 1));
      // 문 가까이에서 손잡이를 올리면 반짝
      if (R.door && L.isComplete(R.s) && !R.opening) R.door.data.setLeak(0.12 + Math.sin(t * 2) * 0.05 + (R.door.hover || 0) * 0.3);
    },
    leave: function () {
      if (R.trail && R.trail.cv) R.trail.cv.remove();
      R.trail = null;
      if (!R.keepFlash) H.flash = 0;   // 문을 지나 로비로 갈 때는 흰 번쩍이 로비에서 걷힌다
      H.ui.showChrome(true);
    }
  });
})();
