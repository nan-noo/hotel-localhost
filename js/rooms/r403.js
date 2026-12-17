// 403호 금지한: 선택(Ctrl/⌘+A, 드래그). 문 앞 복도, 금지 안내문(진짜 DOM 글자), 편지 구멍 암호.
// 숨은 글자만 ::selection이 반전된다. 복사하면 숨은 글자만 클립보드에. 오른쪽 클릭은 게임이 그린 옛날 알림창.
(function () {
  'use strict';
  var L = H.logic.r403;
  var ID = '403';
  var BOARD = { x0: 0.95, x1: 2.37, y0: 0.5, y1: 2.1, z: 0.12 };   // 안내문 종이(세계 좌표)
  var CAM = { pos: [0, 1.42, 3.95], target: [0, 1.2, 0] }, CAM_FOV = 52;
  // 낮은 화면(가로로 든 휴대폰): 그대로면 안내문 글자가 11px라서 카메라를 안내문 쪽으로 옮기고 시야를 좁힌다.
  // 높이 500 CSS px 미만만(가로 휴대폰은 360~430, PC 1280x720 등은 그대로). 기울기는 그대로 두고 옆·아래로 평행 이동만:
  // dx는 단추 판 왼쪽 끝(-1.71)과 안내문 틀 오른쪽 끝(2.41)의 가운데, dy는 위(안내문 틀)·아래(발판) 여백이 함께 꽉 차서 시야가 가장 좁아지는 값(세로 시야 약 39도)
  var SHORT = { h: 500, dx: 0.35, dy: -0.37 };
  // 낮은 화면에서도 화면 안에 남아야 하는 점: 안내문 틀 네 귀, 누르지 마시오 판 왼쪽 위·아래, 발판 앞 모서리 둘
  var FIT = [[0.91, 2.14, 0.105], [2.41, 2.14, 0.105], [0.91, 0.46, 0.105], [2.41, 0.46, 0.105], [-1.71, 1.61, 0.02], [-1.71, 0.89, 0.02], [-0.45, 0, 0.87], [0.45, 0, 0.87]];

  var door, guest, slotFlap, slotPlate, lockNode, boardLight, roomLight, insideG, notice, spans = [], styleEl, inputWrap, input, edgeBtn;
  var alerts = [], offs = [], litNow = [], litQueue = [], litTimer = 0, litShown = [], allLitT = -1, slotOpen = false, busy = false, camK = 0, camGoal = 0;
  var doNotPress = 0, rctx = null;
  var tex = {};

  // ---------- 소리 ----------
  var NOTES = ['C5', 'D5', 'E5', 'G5', 'A5', 'C6', 'D6', 'E6'];
  H.audio.define('lit403', function (t, o, k) {
    var f = H.audio.freq(NOTES[o.i % 8]);
    k.tone('triangle', f, t, 0.003, 0.13, 0.32, { rev: 1.1, pan: o.pan });
    k.tone('sine', f * 2, t, 0.002, 0.035, 0.18, { rev: 0.8, pan: o.pan });
    k.noise(t, 0.001, 0.05, 0.02, { f: 1800, q: 3 }, { rev: 0.2, pan: o.pan });
  });
  H.audio.define('chord403', function (t, o, k) {
    ['C5', 'E5', 'G5', 'C6'].forEach(function (n, i) { k.tone('sine', H.audio.freq(n), t + i * 0.05, 0.01, 0.12, 1.2, { rev: 1.5 }); });
  });
  // 2000년대 알림창 "띵"
  H.audio.define('ding98', function (t, o, k) {
    k.tone('square', 784, t, 0.002, 0.05, 0.12, { rev: 0.6 });
    k.tone('sine', 1047, t + 0.06, 0.002, 0.12, 0.5, { rev: 0.8 });
    k.tone('sine', 523, t + 0.06, 0.002, 0.08, 0.4, { rev: 0.8 });
  });
  H.audio.define('buzz403', function (t, o, k) {
    k.tone('square', 196, t, 0.003, 0.07, 0.22, { rev: 0.4 });
    k.tone('square', 207, t, 0.003, 0.05, 0.22, { rev: 0.4 });
  });

  // ---------- 텍스처 ----------
  function makeTex() {
    if (tex.carpet) return;
    tex.carpet = H.pattern(32, 32, function (c, w, h) {
      c.fillStyle = '#8a8a8a'; c.fillRect(0, 0, w, h); c.fillStyle = '#b8b8b8';
      for (var i = 0; i < 8; i++) { c.fillRect(16 - i, 8 + i, 1, 1); c.fillRect(16 + i, 8 + i, 1, 1); c.fillRect(16 - i, 24 - i, 1, 1); c.fillRect(16 + i, 24 - i, 1, 1); }
    });
    tex.paper = H.pattern(32, 64, function (c, w, h) {
      c.fillStyle = '#fff'; c.fillRect(0, 0, w, h); c.fillStyle = '#cfcfcf';
      for (var x = 0; x < w; x += 8) c.fillRect(x, 0, 1, h);
    });
    tex.panel = H.pattern(64, 32, function (c, w, h) {
      c.fillStyle = '#fff'; c.fillRect(0, 0, w, h); c.fillStyle = '#999';
      c.fillRect(4, 4, 56, 1); c.fillRect(4, 27, 56, 1); c.fillRect(4, 4, 1, 24); c.fillRect(59, 4, 1, 24);
    });
    // 금지 표지(동그라미에 빗금)
    tex.sign = H.tex(H.canvas(32, 32, function (c) {
      c.fillStyle = '#000'; c.beginPath(); c.arc(16, 16, 15.5, 0, 7); c.fill();
      c.fillStyle = '#fff'; c.beginPath(); c.arc(16, 16, 11.5, 0, 7); c.fill();
      c.strokeStyle = '#000'; c.lineWidth = 4; c.beginPath(); c.moveTo(8, 8); c.lineTo(24, 24); c.stroke();
    }));
    tex.plaque = H.tex(H.canvas(40, 18, function (c, w, h) {
      c.fillStyle = '#000'; c.fillRect(0, 0, w, h); c.fillStyle = '#fff'; c.fillRect(2, 2, w - 4, h - 4);
      H.text(c, '금지', w / 2, 3, { color: '#000', align: 'center' });
    }));
    tex.rug = H.tex(H.canvas(48, 32, function (c, w, h) {
      c.fillStyle = '#666'; c.fillRect(0, 0, w, h); c.fillStyle = '#ccc'; c.fillRect(3, 3, w - 6, h - 6); c.fillStyle = '#888'; c.fillRect(6, 6, w - 12, h - 12);
      c.fillStyle = '#ddd'; for (var i = 0; i < 6; i++) c.fillRect(10 + i * 5, 14, 2, 4);
    }));
  }
  // 안내문 판(그림 부분: 머리글·번호·테두리). 글자는 DOM이 위에 얹힌다
  function boardCanvas(c, w, h) {
    c.fillStyle = '#fff'; c.fillRect(0, 0, w, h);
    c.fillStyle = '#000'; c.fillRect(0, 0, w, 2); c.fillRect(0, h - 2, w, 2); c.fillRect(0, 0, 2, h); c.fillRect(w - 2, 0, 2, h);
    c.fillRect(4, 4, w - 8, 1); c.fillRect(4, h - 5, w - 8, 1); c.fillRect(4, 4, 1, h - 8); c.fillRect(w - 5, 4, 1, h - 8);
    // 머리글: 금지 표시 + "금지 사항"
    c.beginPath(); c.arc(17, 18, 8, 0, 7); c.fill(); c.fillStyle = '#fff'; c.beginPath(); c.arc(17, 18, 5, 0, 7); c.fill();
    c.strokeStyle = '#000'; c.lineWidth = 2.5; c.beginPath(); c.moveTo(13, 14); c.lineTo(21, 22); c.stroke();
    H.text(c, '금지 사항', 29, 7, { color: '#000', size: 24 });
    c.fillStyle = '#000'; c.fillRect(8, 34, w - 16, 2);
    // 줄 번호(그림이라 선택되지 않는다)
    var top = 42, lh = (h - top - 8) / 8;
    for (var i = 0; i < 8; i++) H.text(c, String(i + 1), 9, Math.round(top + lh * i + (lh - 12) / 2), { color: '#000' });
  }

  // ---------- 안내문 DOM ----------
  var CSS = [
    '.n403{position:absolute;left:0;top:0;color:var(--ink);font-family:Galmuri11,monospace;-webkit-user-select:text;user-select:text;cursor:text;',
    ' white-space:nowrap;box-sizing:border-box;overflow:visible;-webkit-font-smoothing:none;font-smooth:never;}',
    '.n403 .ln{display:block;}',
    '.n403 *::selection,.n403::selection{background:transparent;color:inherit;}',
    '.n403 .h{display:inline-block;}',
    '.n403 .h.on::selection{background:var(--ink);color:var(--paper);text-shadow:0 0 .35em var(--accent);}',
    // 아이폰 사파리는 ::selection 색을 무시한다(2026-12-16 사용자: 글자만 커지고 배경이 안 채워져 안 보임) → 켜진 글자(.on) 자체에도 같은 반전색
    '.n403 .h.on{background:var(--ink);color:var(--paper);text-shadow:0 0 .35em var(--accent);}',
    '.n403 .h.pop{animation:pop403 .26s steps(3) 1;}',
    '@keyframes pop403{0%{transform:scale(1.45) translateY(-.12em);}100%{transform:none;}}',
    '.n403 .h.blink{animation:blink403 3.2s steps(1) infinite;}',
    '@keyframes blink403{0%,12%{background:var(--ink);color:var(--paper);}12.01%,100%{background:transparent;color:var(--ink);}}',
    '.slot403{position:absolute;left:0;top:0;transform-origin:50% 0;}',
    '.slot403 input{font-family:Galmuri11,monospace;font-size:calc(var(--u)*3.2);width:calc(var(--u)*30);padding:calc(var(--u)*.8) calc(var(--u)*1.2);',
    ' background:var(--paper);color:var(--ink);border:calc(var(--u)*.5) solid var(--ink);outline:none;box-shadow:calc(var(--u)*.6) calc(var(--u)*.6) 0 0 var(--ink);',
    ' -webkit-user-select:text;user-select:text;caret-color:var(--ink);border-radius:0;}',
    '.slot403 input::selection{background:var(--ink);color:var(--paper);}',
    '.slot403 .ok{position:absolute;left:0;top:0;pointer-events:none;font-family:Galmuri11,monospace;}',
    '.slot403.shake{animation:shake403 .32s steps(6) 1;}',
    '@keyframes shake403{0%,100%{translate:0 0;}25%{translate:-.8vmin 0;}50%{translate:.8vmin 0;}75%{translate:-.4vmin 0;}}',
    '.alert403{position:absolute;pointer-events:auto;image-rendering:pixelated;filter:drop-shadow(.6vmin .6vmin 0 var(--ink));}',
    '.alert403 canvas{display:block;width:100%;height:auto;image-rendering:pixelated;}',
    '.alert403 button{position:absolute;background:transparent;border:0;padding:0;cursor:pointer;}',
    '.alert403 button:focus-visible{outline:calc(var(--u)*.4) dashed var(--accent);}',
    '.alert403 .bar{position:absolute;left:0;right:0;top:0;cursor:move;}',
    '.edge403{position:absolute;left:30%;right:30%;bottom:0;height:9vh;background:transparent;border:0;cursor:pointer;padding:0;}',
    '.edge403 canvas{width:3vmin;height:auto;margin:auto;opacity:0;transition:opacity .2s steps(3);}',
    '.edge403:hover canvas,.edge403:focus-visible canvas{opacity:.9;}'
  ].join('\n');

  function buildNotice() {
    var ov = document.getElementById('overlay');
    styleEl = H.el('style', null, document.head); styleEl.textContent = CSS;
    notice = H.el('div', 'n403', ov);
    notice.setAttribute('role', 'document');
    spans = [];
    var lines = L.lines(), hi = 0;
    lines.forEach(function (line) {
      var ln = H.el('span', 'ln', notice);
      var plain = '';
      function flush() { if (plain) { ln.appendChild(document.createTextNode(plain)); plain = ''; } }
      line.forEach(function (c) {
        if (c.hidden) { flush(); var s = H.el('span', 'h', ln); s.textContent = c.ch; s.dataset.i = String(hi++); spans.push(s); }
        else plain += c.ch;
      });
      flush();
      ln.appendChild(document.createTextNode('\n'));
    });
    notice.addEventListener('contextmenu', function () {});
  }

  function isShort() { return H.view.cssH < SHORT.h; }
  // 낮은 화면에서 FIT 점이 모두 들어오는 가장 좁은 세로 시야(도).
  // 남기는 여백: 위 1.5%, 옆 3%(마우스·손가락 시차로 몇 px 움직임), 아래 10.5%(복도로 나가는 투명 단추 9vh 위로 발판이 나오게)
  function shortFov(pos, tgt, aspect) {
    var v3 = H.v3, f = v3.norm(v3.sub(tgt, pos)), r = v3.norm(v3.cross(f, [0, 1, 0])), u = v3.cross(r, f), need = 0;
    FIT.forEach(function (p) {
      var d = v3.sub(p, pos), z = v3.dot(d, f), x = v3.dot(d, r) / z, y = v3.dot(d, u) / z;
      need = Math.max(need, y > 0 ? y / 0.97 : -y / 0.79, Math.abs(x) / 0.94 / aspect);
    });
    return 2 * Math.atan(need) * 180 / Math.PI;
  }

  // PC(낮은 화면이 아닐 때): 문이 열려 한 발 다가가면 발판 앞 모서리가 복도로 나가는 투명 단추(아래 9vh) 밑으로 들어가
  // 발판을 누르면 복도로 나갔다. 그만큼만 고개를 숙여 발판 앞 모서리를 화면 아래 12%(단추 9% + 여유 3%) 위에 둔다.
  // 세로 시야가 고정이라 화면 비율과 상관없이 같다. 닫혀 있을 때(k 0)는 그대로 두고 문이 열리는 만큼 숙인다
  var MAT_FRONT = [0, 0, 0.87], MAT_NDC = 1 - 2 * 0.12;
  function tiltForMat(pos, tgt, fov, k) {
    var dx = tgt[0] - pos[0], dy = tgt[1] - pos[1], dz = tgt[2] - pos[2];
    var hd = Math.sqrt(dx * dx + dz * dz), len = Math.sqrt(hd * hd + dy * dy);
    var pitch = Math.atan2(dy, hd);
    var mx = MAT_FRONT[0] - pos[0], mz = MAT_FRONT[2] - pos[2];
    var lowest = Math.atan2(MAT_FRONT[1] - pos[1], Math.sqrt(mx * mx + mz * mz)) + Math.atan(MAT_NDC * Math.tan(fov * Math.PI / 360));
    if (pitch <= lowest) return tgt;
    var p = pitch + (lowest - pitch) * k, s = Math.cos(p) * len / hd;
    return [pos[0] + dx * s, pos[1] + Math.sin(p) * len, pos[2] + dz * s];
  }

  // 화면에서 안내문 종이 자리
  function placeNotice() {
    if (!notice) return;
    var a = H.camera.toScreen([BOARD.x0, BOARD.y1, BOARD.z]), b = H.camera.toScreen([BOARD.x1, BOARD.y0, BOARD.z]);
    if (!a || !b) { notice.style.visibility = 'hidden'; return; }
    notice.style.visibility = '';
    var w = b.x - a.x, h = b.y - a.y;
    // 캔버스 판: 144x162 픽셀(머리글 42px, 줄 8개)
    var top = h * 42 / 162, lh = (h - top - h * 8 / 162) / 8;
    var avail = w * (1 - 24 / 144 - 8 / 144), raw = Math.min(lh * 0.86, avail / 9.4);
    // Galmuri11은 12px 격자에서 또렷하다: 들어가면 12의 배수로
    var fs = raw >= 12 ? Math.floor(raw / 12) * 12 : Math.max(8, Math.floor(raw));
    // 낮은 화면은 당겨서 15~16px가 되는데 12px로 내리면 당긴 보람이 없다: 12px부터 그대로 쓴다
    if (fs < 24 && raw >= (isShort() ? 12 : 18)) fs = Math.floor(raw);
    notice.style.transform = 'translate(' + a.x.toFixed(1) + 'px,' + (a.y + top).toFixed(1) + 'px)';
    notice.style.width = w.toFixed(1) + 'px';
    notice.style.height = (h - top).toFixed(1) + 'px';
    notice.style.paddingLeft = (w * 24 / 144).toFixed(1) + 'px';
    notice.style.fontSize = fs.toFixed(1) + 'px';
    notice.style.lineHeight = lh.toFixed(2) + 'px';
  }

  // 지금 선택된 숨은 글자 번호
  function selectedHidden() {
    var sel = window.getSelection && window.getSelection();
    if (!sel || sel.rangeCount === 0 || sel.isCollapsed) return [];
    var out = [];
    spans.forEach(function (s, i) { try { if (sel.containsNode(s.firstChild || s, true)) out.push(i); } catch (e) {} });
    // 글자 경계에서 끝난 선택이 바로 옆 글자를 '부분 포함'으로 세지 않도록 범위로 다시 확인
    var r = sel.getRangeAt(0);
    return out.filter(function (i) {
      var t = spans[i].firstChild; if (!t) return false;
      try { return r.comparePoint(t, 0) <= 0 && r.comparePoint(t, 1) >= 0 && !(r.comparePoint(t, 1) === 0 && r.endContainer === t && r.endOffset === 0) && !(r.startContainer === t && r.startOffset === 1); } catch (e) { return true; }
    });
  }

  function onSelChange() {
    if (!notice) return;
    var now = selectedHidden();
    // 꺼진 글자
    litShown.slice().forEach(function (i) {
      if (now.indexOf(i) < 0) { spans[i].classList.remove('on'); litShown.splice(litShown.indexOf(i), 1); var q = litQueue.indexOf(i); if (q >= 0) litQueue.splice(q, 1); }
    });
    litQueue = litQueue.filter(function (i) { return now.indexOf(i) >= 0; });
    L.newlyLit(litShown.concat(litQueue), now).forEach(function (i) { litQueue.push(i); });
    litNow = now;
  }
  // 줄을 서서 하나씩 켠다(소리·빛)
  function tickLit(dt) {
    litTimer -= dt;
    if (litTimer > 0 || !litQueue.length) return;
    var i = litQueue.shift();
    litShown.push(i);
    var s = spans[i];
    s.classList.add('on');
    if (!H.prefs.reduceMotion) { s.classList.remove('pop'); void s.offsetWidth; s.classList.add('pop'); }
    H.sfx('lit403', { i: litShown.length - 1, pan: 0.45 });
    litTimer = 0.075;
    if (rctx) {
      var n = litShown.length;
      if (n > (rctx.state.best || 0)) { rctx.state = L.select(rctx.state, n); rctx.save(); H.progressed(); }
      if (n === 8 && !litQueue.length) { H.sfx('chord403', { delay: 0.12 }); allLitT = 0; }
    }
  }

  // Ctrl/⌘+A: 안내문만 고른다
  function selectNotice() {
    var sel = window.getSelection(); if (!sel || !notice) return;
    var r = document.createRange(); r.selectNodeContents(notice);
    sel.removeAllRanges(); sel.addRange(r);
  }
  function onKey(e) {
    if (H.nav.id !== ID) return;
    if (H.logic.keys.shortcut(e, 'a')) {                // ⌘A·Ctrl+A(한글 입력 중이어도)
      if (document.activeElement === input) return;     // 입력칸 안에서는 그 칸 전체 선택
      e.preventDefault(); selectNotice();
    }
    if ((e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') && alerts.length) { e.preventDefault(); e.stopPropagation(); closeAlert(); }
  }
  // 복사: 숨은 글자만
  function onCopy(e) {
    if (H.nav.id !== ID || !notice) return;
    var sel = window.getSelection(); if (!sel || sel.rangeCount === 0 || sel.isCollapsed) return;
    var r = sel.getRangeAt(0);
    if (!notice.contains(r.commonAncestorContainer) && !r.intersectsNode(notice)) return;
    var list = selectedHidden().map(function (i) { return { ch: spans[i].textContent, hidden: true }; });
    var text = L.copyText(list);
    try { e.clipboardData.setData('text/plain', text); e.preventDefault(); } catch (er) {}
    H.sfx('click');
  }

  // ---------- 오른쪽 클릭: 옛날 알림창 ----------
  function alertCanvas() {
    return H.canvas(168, 76, function (c, w, h) {
      var ink = H.toHex(H.palette.ink), pap = H.toHex(H.palette.paper);
      c.fillStyle = pap; c.fillRect(0, 0, w, h);
      c.fillStyle = ink; c.fillRect(0, 0, w, 1); c.fillRect(0, h - 1, w, 1); c.fillRect(0, 0, 1, h); c.fillRect(w - 1, 0, 1, h);
      c.fillRect(1, 1, w - 2, 15);
      H.text(c, '웹 페이지 메시지', 5, 2, { color: pap });
      // 닫기 단추
      c.fillStyle = pap; c.fillRect(w - 15, 3, 11, 10); c.fillStyle = ink;
      for (var i = 0; i < 5; i++) { c.fillRect(w - 12 + i, 6 + i, 1, 1); c.fillRect(w - 8 - i, 6 + i, 1, 1); }
      // 경고 삼각형
      c.fillStyle = ink; for (var y = 0; y < 18; y++) { var hw = Math.round(y * 0.62); c.fillRect(20 - hw, 24 + y, hw * 2 + 1, 1); }
      c.fillStyle = pap; c.fillRect(19, 29, 3, 7); c.fillRect(19, 38, 3, 2);
      H.text(c, '오른쪽 버튼 금지', 40, 28, { color: ink });
      // 확인 단추(볼록)
      c.fillStyle = ink; c.fillRect(64, 52, 42, 18); c.fillStyle = pap; c.fillRect(65, 53, 39, 15);
      c.fillStyle = ink; c.fillRect(66, 66, 39, 1); c.fillRect(104, 54, 1, 13);
      H.text(c, '확인', 85, 54, { color: ink, align: 'center' });
    });
  }
  function showAlert(x, y) {
    if (alerts.length >= 7) { H.sfx('ding98'); shakeAlert(alerts[alerts.length - 1]); return; }
    var ov = document.getElementById('overlay');
    var el = H.el('div', 'alert403', ov);
    el.setAttribute('role', 'alertdialog'); el.setAttribute('aria-label', '오른쪽 버튼 금지');
    var cv = alertCanvas(); el.appendChild(cv);
    var vmin = Math.min(innerWidth, innerHeight) / 100, wPx = 168 * Math.max(2, Math.round(vmin * 0.34 * 10) / 10);
    el.style.width = wPx + 'px';
    var k = alerts.length, hPx = wPx * 76 / 168;
    var left = (innerWidth - wPx) / 2 + k * 14, top = (innerHeight - hPx) / 2 - innerHeight * 0.08 + k * 14;
    el.style.left = left + 'px'; el.style.top = top + 'px';
    var ok = H.el('button', '', el); ok.type = 'button'; ok.setAttribute('aria-label', '확인');
    ok.style.cssText = 'left:' + (64 / 168 * 100) + '%;top:' + (52 / 76 * 100) + '%;width:' + (42 / 168 * 100) + '%;height:' + (18 / 76 * 100) + '%;';
    var x2 = H.el('button', '', el); x2.type = 'button'; x2.setAttribute('aria-label', '닫기');
    x2.style.cssText = 'left:' + ((168 - 15) / 168 * 100) + '%;top:' + (3 / 76 * 100) + '%;width:' + (11 / 168 * 100) + '%;height:' + (10 / 76 * 100) + '%;';
    ok.addEventListener('click', function (e) { e.stopPropagation(); closeAlert(el); });
    x2.addEventListener('click', function (e) { e.stopPropagation(); closeAlert(el); });
    // 제목 줄을 끌면 창이 움직인다(그 시절 그대로)
    var bar = H.el('div', 'bar', el); bar.style.height = (15 / 76 * 100) + '%'; bar.style.right = (17 / 168 * 100) + '%';
    bar.addEventListener('pointerdown', function (e) {
      e.preventDefault(); var sx = e.clientX, sy = e.clientY, l0 = parseFloat(el.style.left), t0 = parseFloat(el.style.top);
      function mv(ev) { el.style.left = (l0 + ev.clientX - sx) + 'px'; el.style.top = (t0 + ev.clientY - sy) + 'px'; }
      function up() { window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); }
      window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up);
    });
    el.addEventListener('pointerdown', function (e) { e.stopPropagation(); });
    alerts.push(el);
    H.sfx('ding98');
    setTimeout(function () { try { ok.focus({ preventScroll: true }); } catch (e) {} }, 0);
    if (guestReady()) H.folk.hop(guest, 0.08);
  }
  function shakeAlert(el) {
    if (!el) return; var l0 = parseFloat(el.style.left);
    H.anim(0.3, function (k, r) { el.style.left = (l0 + Math.sin(r * 30) * 6 * (1 - r)) + 'px'; }, { ease: 'linear', group: 'room' });
  }
  function closeAlert(el) {
    el = el || alerts[alerts.length - 1]; if (!el) return;
    var i = alerts.indexOf(el); if (i >= 0) alerts.splice(i, 1);
    el.remove(); H.sfx('click');
    var top = alerts[alerts.length - 1];
    if (top) { var b = top.querySelector('button'); b && b.focus({ preventScroll: true }); }
  }
  function onContext(e) {
    if (H.nav.id !== ID) return;
    e.preventDefault();
    showAlert(e.clientX, e.clientY);
  }

  // ---------- 편지 구멍 ----------
  function slotScreen() {
    if (!slotPlate) return null;
    H.scene.root.updateWorld(null);
    return H.camera.toScreen(slotPlate.worldPos());
  }
  function openSlot() {
    if (slotOpen || busy) return;
    slotOpen = true;
    H.sfx('click'); H.sfx('swing', { delay: 0.04 });
    H.tween(slotFlap.rot, { 0: -1.25 }, 0.18, { ease: 'out', group: 'room' });
    H.say({ who: '금지한', text: '암호.' });
    var ov = document.getElementById('overlay');
    inputWrap = H.el('div', 'slot403', ov);
    input = H.el('input', '', inputWrap);
    input.type = 'text'; input.maxLength = 24; input.autocomplete = 'off'; input.spellcheck = false;
    input.setAttribute('aria-label', '암호');
    input.value = rctx.state.draft || '';
    input.addEventListener('keydown', function (e) {
      e.stopPropagation();
      if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); submit(); }
      else if (e.key === 'Escape') { e.preventDefault(); closeSlot(); }
    });
    input.addEventListener('pointerdown', function (e) { e.stopPropagation(); });
    input.addEventListener('contextmenu', function (e) { e.stopPropagation(); e.preventDefault(); showAlert(e.clientX, e.clientY); });
    placeSlot();
    setTimeout(function () { if (input) { input.focus({ preventScroll: true }); var n = input.value.length; input.setSelectionRange(n, n); } }, 30);
  }
  function placeSlot() {
    if (!inputWrap) return;
    var p = slotScreen(); if (!p) return;
    var w = inputWrap.offsetWidth || 200;
    inputWrap.style.transform = 'translate(' + (p.x - w / 2).toFixed(0) + 'px,' + (p.y + 6).toFixed(0) + 'px)';
  }
  function closeSlot(slam) {
    if (!slotOpen) return;
    slotOpen = false;
    if (inputWrap) { inputWrap.remove(); inputWrap = null; input = null; }
    H.tween(slotFlap.rot, { 0: 0 }, slam ? 0.08 : 0.16, { ease: 'in', group: 'room' }).then(function () { H.sfx(slam ? 'thud' : 'click'); });
    skipSay();
  }
  function skipSay() { for (var i = 0; i < 6 && H.say.busy(); i++) H.ui.advanceSay(); }
  function submit() {
    if (!input) return;
    var val = input.value;
    var r = L.submit(rctx.state, val);
    if (r.ok) {
      rctx.state = r.state; rctx.state.draft = ''; rctx.save(); H.progressed();
      closeSlot(false);
      unlockSequence();
      return;
    }
    // 틀림: 맞은 앞부분만 남기고 탁 닫힌다
    var keep = L.normalize(val).slice(0, r.match);
    rctx.state = r.state; rctx.state.draft = keep; rctx.save();
    if (r.match > 0) H.progressed();
    var wrap = inputWrap; wrap.classList.add('shake'); input.readOnly = true;
    if (r.match > 0) { input.value = keep; input.style.background = 'var(--ink)'; input.style.color = 'var(--paper)'; H.sfx('lit403', { i: r.match - 1, pan: 0 }); }
    H.sfx('blocked');
    skipSay();
    H.say({ who: '금지한', text: '금지.' });
    setTimeout(function () { if (inputWrap === wrap) closeSlot(true); }, 650);
  }

  // ---------- 풀림 ----------
  function guestReady() { return guest && guest.visible; }
  function unlockSequence() {
    busy = true;
    var unlock = H.input.lock();
    H.after(0.25, function () {
      H.sfx('click'); H.sfx('stamp', { delay: 0.12 });
      // 자물쇠가 떨어진다
      if (lockNode) {
        var p0 = lockNode.pos.slice();
        H.anim(0.55, function (k, r) { lockNode.pos = [p0[0] + r * 0.05, p0[1] - H.ease.bounce(r) * 0.82, p0[2] + r * 0.14]; lockNode.rot[2] = r * 1.4; }, { ease: 'linear', group: 'room' });
      }
      return H.after(0.5, function () { H.sfx('thud', { pan: 0.1 }); });
    }).then(function () { return H.door.turnKnob(door, 0.2); })
      .then(function () { setInside(1); camGoal = 1; return H.door.open(door, 1.4, 1.5); })
      .then(function () { unlock(); return guestScene(); });
  }
  function setInside(k) {
    if (roomLight) roomLight.intensity = 0.15 + 0.85 * k;
    if (door) door.data.setLeak(k > 0.5 ? 0 : 0.55);
  }
  function guestScene() {
    if (H.progress.isSolved(H.hotel.state(), ID)) { busy = false; return; }
    busy = true;
    var unlock = H.input.lock();
    guest.visible = false; guest.pos = [0.0, 0, -0.55];
    return H.after(0.3, function () { return H.folk.appear(guest); })
      .then(function () { return H.folk.walkTo(guest, [0.0, 0, 0.42], 0.9); })
      .then(function () { H.folk.hop(guest); unlock(); return H.say([{ who: '금지한', text: '…읽었어요?' }, { who: '금지한', text: '자물쇠, 이제 필요 없어요.' }]); })
      .then(function () {
        if (lockNode) { H.sfx('pop'); lockNode.visible = false; }
        return H.folk.walkOut(guest, [-1, 0.25], 2.6, 1.8);
      })
      .then(function () { busy = false; return H.solve(ID); });
  }

  // ---------- 방 ----------
  function build(ctx) {
    makeTex();
    rctx = ctx;
    var S = H.scene;
    var solved = H.progress.isSolved(H.hotel.state(), ID), unlocked = !!ctx.state.unlocked;
    S.ambient = [0.44, 0.38, 0.36]; S.fog = 0.015;
    S.look = { exposure: 1.05, gamma: 1, ao: 0.72, darkEdge: 0.35, bg: 0 };
    S.lamp = { on: true, intensity: 0.7, range: 3.0, color: [1, 0.92, 0.82], accent: 0.04, offset: 0.55, follow: 10 };
    S.shadow = { pos: [-1.2, 2.9, 2.2], target: [0.3, 0.6, 0], fov: 95, range: 8, intensity: 0.95, color: [1, 0.9, 0.8], accent: 0.02 };

    // 복도 바닥·천장·옆벽
    var floor = H.plane(6, 5, { up: true, name: 'floor', pos: [0, 0, 2.3], albedo: 0.55, repeat: [8, 7] }); floor.mat.map = tex.carpet; S.add(floor);
    S.add(H.plane(6, 5, { name: 'ceiling', pos: [0, 3.0, 2.3], rot: [Math.PI / 2, 0, 0], albedo: 0.35 }));
    [-1, 1].forEach(function (s) {
      var wl = H.plane(5, 3.0, { pos: [s * 2.7, 1.5, 2.3], rot: [0, -s * Math.PI / 2, 0], albedo: 0.6, repeat: [6, 3] }); wl.mat.map = tex.paper; S.add(wl);
    });
    // 앞벽(문 구멍을 비운다)
    var hole = H.door.W / 2 + 0.13, top = H.door.H + 0.16;
    function wallPiece(x0, x1, y0, y1) {
      var up = H.box(x1 - x0, y1 - y0, 0.12, { pos: [(x0 + x1) / 2, (y0 + y1) / 2, -0.06], albedo: 0.64, uv: 'world', uvScale: 0.8 });
      up.mat.map = tex.paper; S.add(up);
    }
    wallPiece(-2.7, -hole, 0, 3); wallPiece(hole, 2.7, 0, 3); wallPiece(-hole, hole, top, 3);
    // 징두리 판
    [[-2.7, -hole], [hole, 2.7]].forEach(function (r) {
      var lo = H.box(r[1] - r[0], 0.9, 0.04, { pos: [(r[0] + r[1]) / 2, 0.45, 0.02], albedo: 0.45, uv: 'world', uvScale: 1.1 }); lo.mat.map = tex.panel; S.add(lo);
      S.add(H.box(r[1] - r[0], 0.05, 0.07, { pos: [(r[0] + r[1]) / 2, 0.92, 0.03], albedo: 0.35 }));
    });

    // 문
    door = H.door.build({ name: 'door', parts: ['frame', 'panel', 'knob', 'lock', 'plate', 'lamp'], plateText: ['#403'], lampOn: true, label: '문', onClick: clickDoor });
    door.pickable = true;
    S.add(door);
    var leaf = door.data.parts.panel.data.leaf;
    lockNode = door.data.parts.lock;
    if (door.data.inside) door.data.inside.visible = false;   // 문 안쪽은 진짜 방을 보여 준다
    // 판자 사이 틈으로 클릭이 빠지지 않게 뒷판
    leaf.add(H.box(H.door.W - 0.03, H.door.H - 0.04, 0.012, { pos: [0, H.door.H / 2 + 0.01, -0.022], albedo: 0.25 }));
    // 편지 구멍
    slotPlate = H.box(0.3, 0.09, 0.014, { name: 'slotPlate', pos: [0, 1.24, 0.045], albedo: 0.78, emissive: 0.05 }); leaf.add(slotPlate);
    leaf.add(H.box(0.22, 0.022, 0.01, { pos: [0, 1.24, 0.05], albedo: 0.02, unlit: true }));
    slotFlap = H.group({ name: 'slotFlap', pos: [0, 1.272, 0.056] });
    slotFlap.add(H.box(0.25, 0.058, 0.01, { name: 'flap', pos: [0, -0.029, 0], albedo: 0.82, emissive: 0.05 }));
    leaf.add(slotFlap);
    S.light({ pos: [0, 2.45, 0.55], intensity: 0.55, range: 2.6, accent: 0.3, color: [1, 0.86, 0.66] });
    S.light({ pos: [0.2, 1.5, 1.5], intensity: 0.45, range: 2.6, accent: 0.03, color: [1, 0.9, 0.8] });
    if (unlocked || solved) {
      door.data.parts.panel.rot[1] = 1.4;
      lockNode.visible = false;
    }

    // 문 안쪽: 금지 표지판이 가득, 그 너머 아늑한 방
    buildInside(S);
    roomLight = S.light({ pos: [0.2, 1.7, -1.6], intensity: 0.15, range: 3.2, accent: 0.22, color: [1, 0.78, 0.5] });
    setInside(unlocked || solved ? 1 : 0);

    // 안내문 판(그림). 글자는 DOM
    var bw = BOARD.x1 - BOARD.x0, bh = BOARD.y1 - BOARD.y0;
    var bframe = H.group({ name: 'notice', label: '안내문', onClick: function () { H.sfx('paper'); wobble(bframe, 0.02); } });
    bframe.add(H.box(bw + 0.08, bh + 0.08, 0.03, { pos: [(BOARD.x0 + BOARD.x1) / 2, (BOARD.y0 + BOARD.y1) / 2, BOARD.z - 0.03], albedo: 0.3 }));
    bframe.add(H.box(bw - 0.2, bh - 0.3, BOARD.z - 0.04, { pos: [(BOARD.x0 + BOARD.x1) / 2, (BOARD.y0 + BOARD.y1) / 2, (BOARD.z - 0.04) / 2], albedo: 0.2 }));
    var face = H.canvasPlane(144, 162, boardCanvas, { scale: bw / 144, pos: [(BOARD.x0 + BOARD.x1) / 2, (BOARD.y0 + BOARD.y1) / 2, BOARD.z - 0.008], albedo: 1, unlit: true });
    face.scl = [1, bh / (162 * bw / 144), 1];
    bframe.add(face);
    // 압정 네 개
    [[BOARD.x0 + 0.03, BOARD.y1 - 0.03], [BOARD.x1 - 0.03, BOARD.y1 - 0.03], [BOARD.x0 + 0.03, BOARD.y0 + 0.03], [BOARD.x1 - 0.03, BOARD.y0 + 0.03]].forEach(function (p) {
      bframe.add(H.sphere(0.016, 8, 6, { pos: [p[0], p[1], BOARD.z + 0.005], albedo: 0.5 }));
    });
    S.add(bframe);
    boardLight = S.light({ pos: [1.5, 1.45, 0.9], intensity: 0.32, range: 2.2, accent: 0.05, color: [1, 0.9, 0.8] });

    // 누르지 마시오 단추(장난)
    var btnG = H.group({ name: 'dontPress', label: '단추', pos: [-1.35, 1.2, 0.0], onClick: pressButton });
    // 판 글자가 줄여 그려지면 1도트 가로획이 빠져 "누드시 다시오"로 읽혔다 → 텍셀 하나가 화면 도트 하나 이상이 되게
    // (방 카메라에서 360도트 높이일 때 약 1.35도트, 270도트 높이 화면에서도 1도트) 판을 키우고 여백을 없앤다. 빛 없이 밝게(바탕에 디더 점 없음)
    var pm = H.canvas(1, 1).getContext('2d'), pw = Math.ceil(Math.max(H.measure(pm, '누르지', 12), H.measure(pm, '마시오', 12))) + 6;
    var plate = H.canvasPlane(pw, 29, function (c, w, h) {
      c.fillStyle = '#fff'; c.fillRect(0, 0, w, h); c.fillStyle = '#000';
      c.fillRect(0, 0, w, 1); c.fillRect(0, h - 1, w, 1); c.fillRect(0, 0, 1, h); c.fillRect(w - 1, 0, 1, h);
      H.text(c, '누르지', w / 2, 2, { color: '#000', align: 'center' }); H.text(c, '마시오', w / 2, 15, { color: '#000', align: 'center' });
    }, { scale: 0.0147, pos: [0, 0.16, 0.012], albedo: 1.2, unlit: true });
    plate.mat.map.mip = false;
    btnG.add(H.box(pw * 0.0147 + 0.08, 0.72, 0.02, { pos: [0, 0.05, 0.0], albedo: 0.35 }));
    btnG.add(plate);
    btnG.add(H.cyl(0.055, 0.06, 0.03, 16, { rot: [Math.PI / 2, 0, 0], pos: [0, -0.15, 0.02], albedo: 0.3 }));
    var cap = H.cyl(0.04, 0.04, 0.03, 16, { name: 'cap', rot: [Math.PI / 2, 0, 0], pos: [0, -0.15, 0.045], albedo: 0.9, glow: 0.6, emissive: 0.4 });
    btnG.add(cap); btnG.data.cap = cap; btnG.data.plate = plate;
    S.add(btnG);
    doNotPress = 0;

    // 발판
    var mat = H.group({ name: 'mat', label: '발판', pos: [0, 0.006, 0.62], onClick: function () {
      H.sfx('thud', { pan: 0 }); H.anim(0.25, function (k, r) { mat.scl = [1 + Math.sin(r * Math.PI) * 0.04, 1, 1 + Math.sin(r * Math.PI) * 0.04]; }, { ease: 'linear', group: 'room' });
    } });
    var mp = H.plane(0.9, 0.5, { up: true, albedo: 0.6 }); mp.mat.map = H.tex(H.canvas(36, 20, function (c, w, h) {
      c.fillStyle = '#555'; c.fillRect(0, 0, w, h); c.fillStyle = '#aaa'; c.fillRect(2, 2, w - 4, h - 4); c.fillStyle = '#555';
      for (var y = 4; y < h - 3; y += 2) c.fillRect(4, y, w - 8, 1);
      // 빗금 친 동그라미
      c.fillStyle = '#222'; c.beginPath(); c.arc(w / 2, h / 2, 6, 0, 7); c.fill(); c.fillStyle = '#aaa'; c.beginPath(); c.arc(w / 2, h / 2, 4, 0, 7); c.fill();
      c.fillStyle = '#222'; for (var i = -3; i <= 3; i++) c.fillRect(w / 2 + i, h / 2 + i, 1, 1);
    }));
    mat.add(mp); S.add(mat);

    // 손님
    guest = H.folk.make('not-allowed', { scale: 1.0, name: 'guest', label: '금지한', onClick: function () {
      if (busy) { H.folk.hop(guest); return; }
      guestScene();
    } });
    guest.pos = [0, 0, -0.55]; guest.visible = false; H.folk.idle(guest); S.add(guest);

    H.camera.set({ pos: CAM.pos, target: CAM.target, fov: CAM_FOV, parallax: 0.07 });
    camK = camGoal = (unlocked || solved) ? 1 : 0;

    // DOM
    buildNotice();
    buildEdge();
    offs.push(H.on('pointerleave', function () {}));
    document.addEventListener('selectionchange', onSelChange);
    document.addEventListener('copy', onCopy);
    window.addEventListener('keydown', onKey, true);
    window.addEventListener('contextmenu', onContext);
    litShown = []; litQueue = []; litNow = []; allLitT = -1; slotOpen = false; busy = false; alerts = [];
    if (!window.getSelection) H.hint.unsupported('selection');
  }

  function buildInside(S) {
    insideG = H.group({ name: 'inside' });
    var g = insideG;
    var fl = H.plane(2.8, 2.6, { up: true, pos: [0, 0.002, -1.3], albedo: 0.5 }); fl.mat.map = tex.carpet; g.add(fl);
    g.add(H.plane(2.8, 3, { pos: [0, 1.5, -2.6], albedo: 0.6, repeat: [3, 3], map: tex.paper }));
    g.add(H.plane(2.6, 3, { pos: [-1.4, 1.5, -1.3], rot: [0, Math.PI / 2, 0], albedo: 0.55, repeat: [3, 3], map: tex.paper }));
    g.add(H.plane(2.6, 3, { pos: [1.4, 1.5, -1.3], rot: [0, -Math.PI / 2, 0], albedo: 0.55, repeat: [3, 3], map: tex.paper }));
    g.add(H.plane(2.8, 2.6, { pos: [0, 2.9, -1.3], rot: [Math.PI / 2, 0, 0], albedo: 0.3 }));
    // 아늑한 것들: 안락의자, 스탠드, 깔개, 찻잔, 액자
    var rug = H.plane(1.4, 0.9, { up: true, pos: [0.2, 0.008, -1.7], albedo: 0.7 }); rug.mat.map = tex.rug; g.add(rug);
    var chair = H.group({ pos: [0.45, 0, -2.1], rot: [0, -0.35, 0] });
    chair.add(H.box(0.75, 0.42, 0.7, { pos: [0, 0.21, 0], albedo: 0.55 }));
    chair.add(H.box(0.75, 0.6, 0.18, { pos: [0, 0.65, -0.28], albedo: 0.55 }));
    chair.add(H.box(0.14, 0.26, 0.66, { pos: [-0.33, 0.55, 0], albedo: 0.5 }));
    chair.add(H.box(0.14, 0.26, 0.66, { pos: [0.33, 0.55, 0], albedo: 0.5 }));
    chair.add(H.box(0.4, 0.1, 0.35, { pos: [0.05, 0.47, 0.05], rot: [0, 0.3, 0.1], albedo: 0.85 })); // 쿠션
    g.add(chair);
    var lamp = H.group({ pos: [-0.35, 0, -2.25] });
    lamp.add(H.cyl(0.14, 0.16, 0.03, 12, { albedo: 0.3 }));
    lamp.add(H.cyl(0.012, 0.012, 1.3, 6, { pos: [0, 0.65, 0], albedo: 0.35 }));
    lamp.add(H.cyl(0.13, 0.2, 0.24, 14, { pos: [0, 1.36, 0], albedo: 0.95, glow: 0.7, emissive: 0.6, twoSided: true, caps: false }));
    g.add(lamp);
    var tbl = H.group({ pos: [-0.15, 0, -1.55] });
    tbl.add(H.cyl(0.22, 0.22, 0.03, 16, { pos: [0, 0.45, 0], albedo: 0.6 }));
    tbl.add(H.cyl(0.03, 0.03, 0.45, 8, { pos: [0, 0.22, 0], albedo: 0.4 }));
    tbl.add(H.lathe([[0, 0], [0.035, 0], [0.045, 0.06], [0.04, 0.065]], 12, { pos: [0.05, 0.465, 0], albedo: 0.95 }));
    g.add(tbl);
    g.add(H.box(0.5, 0.38, 0.03, { pos: [0.2, 1.75, -2.58], albedo: 0.4 }));
    g.add(H.box(0.42, 0.3, 0.01, { pos: [0.2, 1.75, -2.56], albedo: 0.85 }));
    // 금지 표지판: 문 바로 안쪽에 빽빽이
    var r = H.rng(403);
    for (var i = 0; i < 30; i++) {
      var plaque = r() < 0.3, s = plaque ? 0.24 + r() * 0.1 : 0.17 + r() * 0.17;
      var near = i < 22;   // 대부분 문 바로 안쪽, 문틀로 보이는 자리에
      var x = near ? (r() - 0.5) * 1.15 : (r() - 0.5) * 2.4, y = near ? 0.3 + r() * 1.85 : 0.3 + r() * 2.3, z = near ? -0.12 - r() * 0.55 : -0.7 - r() * 0.7;
      // 가운데 조금은 비워 둔다(그 너머 아늑한 방이 살짝 보이게)
      if (Math.abs(x) < 0.2 && y < 1.45 && y > 0.75) y += 0.75;
      var p = H.plane(s, plaque ? s * 0.45 : s, { pos: [x, y, z], rot: [(r() - 0.5) * 0.3, (r() - 0.5) * 0.9, (r() - 0.5) * 0.7], albedo: 0.92, emissive: 0.05, twoSided: true });
      p.mat.map = plaque ? tex.plaque : tex.sign;
      g.add(p);
      if (y > 1.4) g.add(H.cyl(0.003, 0.003, 2.9 - y - s / 2, 4, { pos: [x, (2.9 + y + s / 2) / 2, z], albedo: 0.3, outline: false }));
    }
    S.add(g);
  }

  function wobble(n, a) {
    H.wobble(n, 'rot', 2, 0.45, function (r) { return Math.sin(r * 18) * a * (1 - r); });
  }

  function pressButton(hit, node) {
    var cap = node.data.cap;
    doNotPress++;
    H.sfx('click'); H.sfx('buzz403', { delay: 0.05 });
    H.anim(0.2, function (k, r) { cap.pos[2] = 0.045 - Math.sin(r * Math.PI) * 0.025; }, { ease: 'linear', group: 'room' });
    // 눌렀다는 게 화면에서 보이게(2026-12-16 평가 3회차: 화면 반응 거의 없음): 단추가 번쩍, 판이 부르르, 화면이 찌릿, 문 위 등이 두 번 깜빡
    cap.set({ glow: 1.6, emissive: 1 });
    H.after(0.3, function () { cap.set({ glow: 0.6, emissive: 0.4 }); });
    H.wobble(node, 'rot', 2, 0.4, function (r) { return Math.sin(r * Math.PI * 8) * 0.05 * (1 - r); });
    H.anim(0.25, function (k, r) { H.flash = (1 - r) * 0.35 * (Math.sin(r * 30) > 0 ? 1 : 0.3); }, { ease: 'linear', group: 'room' }).then(function () { H.flash = 0; });
    var lamp = door.data.parts.lamp;
    [0, 0.24].forEach(function (t0) {
      H.after(t0, function () { H.door.setLamp(lamp, false); });
      H.after(t0 + 0.12, function () { H.door.setLamp(lamp, true); });
    });
    if (doNotPress === 5) {
      // 팻말이 한쪽 못이 빠져 기울어진다
      H.sfx('swing', { delay: 0.1 });
      var pl = node.data.plate, p0 = pl.pos.slice();
      H.anim(1.2, function (k, r) { pl.rot[2] = -0.5 * H.ease.bounce(Math.min(1, r * 1.4)) + Math.sin(r * 12) * 0.08 * (1 - r); pl.pos[0] = p0[0] - Math.sin(pl.rot[2]) * 0.08; }, { ease: 'linear', group: 'room' });
    }
    if (doNotPress === 9 && guest && !H.progress.isSolved(H.hotel.state(), ID)) H.sfx('knock', { pan: 0 });
  }

  function clickDoor() {
    if (busy) return;
    var solved = H.progress.isSolved(H.hotel.state(), ID);
    if (rctx.state.unlocked || solved) {
      if (!solved && !guest.visible) { guestScene(); return; }
      H.sfx('creak', { dur: 0.4 });
      return;
    }
    if (slotOpen) { closeSlot(false); return; }
    openSlot();
  }

  function buildEdge() {
    var ov = document.getElementById('overlay');
    edgeBtn = H.el('button', 'edge403', ov);
    edgeBtn.type = 'button'; edgeBtn.setAttribute('aria-label', '복도');
    var cv = H.canvas(14, 8, function (c) { c.fillStyle = '#fff'; for (var i = 0; i < 6; i++) { c.fillRect(1 + i, 1 + i, 1, 1); c.fillRect(12 - i, 1 + i, 1, 1); } });
    cv.className = 'px'; cv.style.filter = 'drop-shadow(0 0 0 var(--ink))';
    edgeBtn.appendChild(cv);
    edgeBtn.addEventListener('click', function () {
      if (H.input.locks || busy) return;
      H.sfx('step', { pan: -0.2 }); H.sfx('step', { pan: 0.2, delay: 0.22 });
      H.go('hall', { focus: ID });
    });
  }

  function update(dt, t) {
    tickLit(dt);
    // 숨은 글자가 켜질수록 안내문 둘레가 따뜻해진다
    var n = litShown.length;
    if (boardLight) {
      var want = 0.32 + n * 0.05, acc = 0.05 + n * 0.04;
      boardLight.intensity += (want - boardLight.intensity) * Math.min(1, dt * 8);
      boardLight.accent += (acc - boardLight.accent) * Math.min(1, dt * 8);
    }
    // 여덟 글자가 다 켜지면 편지 구멍이 손짓한다
    if (slotFlap && !rctx.state.unlocked) {
      var f = slotFlap.children[0];
      var beckon = (rctx.state.best >= 8 && !slotOpen) ? 0.35 + Math.sin(t * 4) * 0.25 : 0;
      f.mat.glow += (beckon - f.mat.glow) * Math.min(1, dt * 6);
      if (allLitT >= 0) {
        allLitT += dt;
        if (!slotOpen) slotFlap.rot[0] = -Math.abs(Math.sin(allLitT * 22)) * 0.18 * Math.max(0, 1 - allLitT / 0.6);
        if (allLitT > 0.6) { allLitT = -1; if (!slotOpen) slotFlap.rot[0] = 0; H.sfx('swing', { pan: 0 }); }
      }
    }
    // 문이 열리면 카메라가 한 발 다가가 안을 들여다본다
    camK += (camGoal - camK) * Math.min(1, dt * 1.6);
    var pos = [CAM.pos[0], CAM.pos[1] - camK * 0.08, CAM.pos[2] - camK * 0.55];
    var tgt = [CAM.target[0], CAM.target[1] - camK * 0.05, CAM.target[2] - camK * 0.6];
    if (isShort()) {
      pos[0] += SHORT.dx; tgt[0] += SHORT.dx; pos[1] += SHORT.dy; tgt[1] += SHORT.dy;
      // 문이 열려 한 발 다가가도(시야 약 47도) 누를 것이 다 보이게 매 프레임 다시 맞춘다. 좁은 4:3 창도 넉넉히 70도까지
      H.camera.fov = Math.min(70, shortFov(pos, tgt, H.camera.aspect));
    } else {
      H.camera.fov = CAM_FOV;
      tgt = tiltForMat(pos, tgt, CAM_FOV, camK);
    }
    H.camera.pos = pos;
    H.camera.target = tgt;
    if (guest && guest.visible) H.folk.look(guest, H.clamp(H.input.nx * 0.7, -1, 1));
    placeNotice();
    placeSlot();
  }

  function leave() {
    document.removeEventListener('selectionchange', onSelChange);
    document.removeEventListener('copy', onCopy);
    window.removeEventListener('keydown', onKey, true);
    window.removeEventListener('contextmenu', onContext);
    offs.forEach(function (f) { f(); }); offs = [];
    try { var sel = window.getSelection(); if (sel && notice && sel.rangeCount && notice.contains(sel.anchorNode)) sel.removeAllRanges(); } catch (e) {}
    [notice, styleEl, inputWrap, edgeBtn].forEach(function (e) { if (e) e.remove(); });
    alerts.forEach(function (a) { a.remove(); }); alerts = [];
    notice = styleEl = inputWrap = input = edgeBtn = null; spans = [];
    slotOpen = false; busy = false; rctx = null;
  }

  // ---------- 힌트(그림만) ----------
  function miniBoard(c, x, y, w, h, col, blinkIdx) {
    c.fillStyle = col.ink; c.fillRect(x, y, w, h); c.fillStyle = col.paper; c.fillRect(x + 1, y + 1, w - 2, h - 2);
    c.fillStyle = col.ink; c.fillRect(x + 3, y + 3, 5, 5); c.fillRect(x + 10, y + 4, w - 14, 3); c.fillRect(x + 3, y + 10, w - 6, 1);
    var lens = [9, 6, 8, 9, 8, 8, 8, 9], cols = [2, 1, 1, 0, 0, 2, 1, 0];
    for (var i = 0; i < 8; i++) {
      var ly = y + 13 + i * ((h - 15) / 8);
      for (var j = 0; j < lens[i]; j++) {
        var on = blinkIdx === i && j === cols[i];
        c.fillStyle = col.ink;
        if (on) { c.fillRect(x + 4 + j * 4 - 1, Math.round(ly) - 1, 5, 4); c.fillStyle = col.paper; c.fillRect(x + 4 + j * 4, Math.round(ly), 3, 2); }
        else c.fillRect(x + 4 + j * 4, Math.round(ly), 3, 2);
      }
    }
  }
  var isMac = H.isMac;
  var hints = [
    { draw: function (c, w, h, t, col) { // 1. 안내문
      miniBoard(c, 14, 3, 48, 56, col, -1);
    } },
    { draw: function (c, w, h, t, col) { // 2. 점선 상자와 ⌘/Ctrl + A
      miniBoard(c, 4, 4, 40, 40, col, -1);
      c.fillStyle = col.ink; var ph = Math.floor(t * 8) % 4;
      for (var i = 0; i < 44; i++) {
        if (((i + ph) >> 1) % 2) continue;
        c.fillRect(2 + i, 2, 1, 1); c.fillRect(2 + i, 45, 1, 1);
        if (i < 44) { c.fillRect(2, 2 + i, 1, 1); c.fillRect(45, 2 + i, 1, 1); }
      }
      var kx = 4, ky = 48;
      kx += H.glyph.key(c, kx, ky - 2, isMac ? '⌘' : 'Ctrl', { ink: col.ink, fill: col.paper, size: 12 }) + 2;
      H.text(c, '+', kx + 1, ky, { color: col.ink }); kx += 9;
      H.glyph.key(c, kx, ky - 2, 'A', { ink: col.ink, fill: col.paper, size: 12 });
      // 오른쪽: 반전된 글자 하나
      c.fillStyle = col.ink; c.fillRect(54, 14, 16, 16); c.fillStyle = col.paper; c.fillRect(58, 18, 8, 2); c.fillRect(61, 18, 2, 8); c.fillRect(57, 24, 10, 2);
    } },
    { draw: function (c, w, h, t, col) { // 3. 숨은 글자가 하나씩 깜빡
      miniBoard(c, 14, 3, 48, 56, col, Math.floor(t * 2.5) % 9);
    } }
  ];
  // 대체 도구: 실제 안내문의 숨은 글자가 차례로 깜빡인다
  function fallback() {
    spans.forEach(function (s, i) { s.classList.add('blink'); s.style.animationDelay = (i * 0.4) + 's'; });
  }

  H.room({
    id: ID,
    palette: { ink: '#170b0b', paper: '#e8c3b4', accent: '#ff5a3c' },
    cursor: 'not-allowed',
    initialState: function () { var s = L.create(); s.draft = ''; return s; },
    hints: hints,
    fallback: fallback,
    ambient: H.audio.roomTone(420, 0.012),
    build: build,
    enter: function (ctx) {
      var solved = H.progress.isSolved(H.hotel.state(), ID);
      if (ctx.state.unlocked && !solved) H.after(0.6, function () { if (rctx === ctx) guestScene(); });
    },
    update: update,
    leave: leave
  });
})();
