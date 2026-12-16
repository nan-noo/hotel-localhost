// 화면 UI(DOM): 대사창, 룸서비스 종·쟁반·카드, 나가기 단추, 들고 있는 물건, 펼침 종이, 넘김식 계수기, 일시정지, 탭 제목·파비콘.
// 모든 UI는 선택되지 않는다(user-select:none). 글자는 최소.
(function () {
  'use strict';
  var ui = H.ui = {};
  var root;
  function col(k) { return H.toHex(H.palette[k]); }
  // 2색 체크 무늬(디더 50%)
  function checker(ctx, x, y, w, h, c) {
    ctx.fillStyle = c;
    for (var j = 0; j < h; j++) for (var i = (j & 1); i < w; i += 2) ctx.fillRect(x + i, y + j, 1, 1);
  }
  ui.checker = checker;

  // ---------- 탭 제목·파비콘 ----------
  var titleOverride = null;
  H.title = {
    refresh: function () {
      if (titleOverride != null) { document.title = titleOverride; return; }
      var t = H.game && H.game.title ? H.game.title(H.nav.route, H.nav.id) : '';
      if (t != null) document.title = t;
    },
    // 방이 제목을 잠시 가져간다(408 생중계 등). restore()로 돌려준다
    override: function (s) { titleOverride = String(s); document.title = titleOverride; },
    restore: function () { titleOverride = null; H.title.refresh(); }
  };
  var favLink = null, favDefault = null;
  H.favicon = {
    // draw(ctx, 32) 또는 data URL 문자열
    set: function (d) {
      var url = d;
      if (typeof d === 'function') url = H.canvas(32, 32, function (c) { d(c, 32); }).toDataURL();
      if (!favLink) { favLink = document.querySelector('link[rel="icon"]') || H.el('link', null, document.head); favLink.rel = 'icon'; }
      favLink.href = url;
    },
    restore: function () {
      if (!favDefault && H.game && H.game.favicon) favDefault = H.canvas(32, 32, function (c) { H.game.favicon(c, 32); }).toDataURL();
      if (favDefault) H.favicon.set(favDefault);
    }
  };

  // ---------- 대사창 ----------
  var curBlock = null, say, sayWho, sayTxt, sayQ = [], sayBusy = false, sayResolve = null, typing = null;
  // H.say('글') / H.say({ who, text }) / H.say([...]) → 모두 넘기면 끝나는 Promise
  // 한 번에 한두 줄. 클릭·Enter·Space로 넘긴다.
  H.say = function (lines, o) {
    o = o || {};
    if (!Array.isArray(lines)) lines = [lines];
    lines = lines.map(function (l) { return typeof l === 'string' ? { who: o.who, text: l } : l; });
    checkForbidden(lines.map(function (l) { return l.text; }).join(' '));
    return new Promise(function (res) {
      sayQ.push({ lines: lines, res: res });
      if (!sayBusy) nextBlock();
    });
  };
  H.say.busy = function () { return sayBusy; };
  // 방을 떠날 때: 남은 대사를 모두 끝낸 것으로 친다
  ui.clearSay = function () {
    var q = sayQ; sayQ = [];
    if (curBlock) { curBlock.res(); curBlock = null; }
    q.forEach(function (b) { b.res(); });
    if (typing) { var nx = typing.next; typing = null; }
    if (sayBusy) { sayBusy = false; say.classList.remove('show'); }
  };
  function checkForbidden(s) {
    var f = H.game && H.game.forbiddenText;
    if (f && f.some(function (w) { return s.indexOf(w) >= 0; })) console.warn('DOM 글자에 쓰면 안 되는 말이 있습니다.');
  }
  function nextBlock() {
    var b = sayQ.shift(); curBlock = b;
    if (!b) { sayBusy = false; say.classList.remove('show'); say.classList.remove('on'); return; }
    sayBusy = true; say.classList.add('show');
    var i = 0;
    function line() {
      if (i >= b.lines.length) { b.res(); nextBlock(); return; }
      var l = b.lines[i++];
      showLine(l, line);
    }
    line();
  }
  function showLine(l, done) {
    say.classList.remove('done');
    if (l.onShow) { try { l.onShow(); } catch (e) { console.error(e); } }   // 이 줄이 뜰 때 연출(몸짓·소리)
    sayWho.parentNode.style.display = l.who ? '' : 'none';
    if (l.who) {
      var cv = H.canvas(Math.ceil(H.measure(H.canvas(1, 1).getContext('2d'), l.who, 12)) + 4, 16, function (c) { H.text(c, l.who, 2, 2, { color: col('paper') }); });
      cv.className = 'px'; sayWho.replaceWith(cv); sayWho = cv;
    }
    var full = String(l.text), n = 0, acc = 0;
    var cps = H.prefs.reduceMotion ? 1e9 : (l.speed || 38);
    sayTxt.textContent = '';
    typing = { full: full, finish: function () { n = full.length; sayTxt.textContent = full; say.classList.add('done'); typing.done = true; }, done: false, next: done };
    typing.step = function (dt) {
      if (typing.done) return;
      acc += dt * cps;
      var k = Math.min(full.length, Math.floor(acc));
      if (k > n) { if ((k >> 1) !== (n >> 1)) H.sfx('tick'); n = k; sayTxt.textContent = full.slice(0, n); }
      if (n >= full.length) typing.finish();
    };
  }
  function advance() {
    if (!typing) return;
    if (!typing.done) { typing.finish(); return; }
    var nx = typing.next; typing = null; nx();
  }
  ui.advanceSay = advance;

  // ---------- 들고 있는 물건 ----------
  // hold(item) 하나, hold([item, item]) 여럿(칸이 옆으로 늘어난다. 304 씨앗·톱이 한 칸에 번갈아 보이던 문제, 2026-12-16 평가 2회차).
  // 칸을 누르면 그 물건을 고르고(get) 'handclick'(item). 칸에서 끌어 장면에 놓으면 'handdrop'(d = { item, node, hit, x, y, used }):
  // 받는 쪽이 쓰면 d.used = true. 아무도 안 쓰면 칸으로 튕겨 돌아오며 칸이 흔들린다.
  var handEl, handCv, held = null, items = [], slots = [], sel = 0, picked = false, hdrag = null, noClick = 0;
  function drawSlot(i) {
    var s = slots[i], it = items[i], c = s.cv.getContext('2d'); c.clearRect(0, 0, 48, 48);
    if (it && it.draw) it.draw(c, 48, 48);
    s.el.classList.toggle('show', !!it); s.el.classList.toggle('on', !!it);
    s.el.classList.toggle('sel', !!it && items.length > 1 && i === sel && picked);   // 직접 눌러 골랐을 때만 테
    s.el.setAttribute('aria-label', it ? (it.label || '들고 있는 물건') : '');
  }
  function ensureSlot(i) {
    if (slots[i]) return slots[i];
    var el = H.el('div', 'px-box hand-slot', root); el.setAttribute('role', 'img');
    el.style.left = 'calc(var(--u) * ' + (2.5 + 13 * i) + ')';
    var cv = H.canvas(48, 48); cv.className = 'px'; el.appendChild(cv);
    slots[i] = { el: el, cv: cv }; bindSlot(i);
    return slots[i];
  }
  H.hand = {
    // item: { id, label, draw(ctx, w, h), keep(방을 옮겨도 유지) } 또는 그 배열
    hold: function (item) {
      var list = Array.isArray(item) ? item.filter(Boolean) : (item ? [item] : []);
      var was = held && held.id;
      items = list; sel = 0;
      var kept = false;
      for (var k = 0; k < list.length; k++) if (list[k].id === was) { sel = k; kept = true; }
      picked = picked && kept;
      held = list[sel] || null;
      for (var i = 0; i < Math.max(list.length, slots.length); i++) { ensureSlot(i); drawSlot(i); }
      if (list.length) H.sfx('pop');
    },
    get: function () { return held; },
    is: function (id) { return items.some(function (it) { return it.id === id; }); },
    clear: function () { H.hand.hold(null); }
  };
  function pick(i) {
    if (!items[i]) return;
    sel = i; held = items[i]; picked = true;
    for (var k = 0; k < slots.length; k++) drawSlot(k);
  }
  function bindSlot(i) {
    var el = slots[i].el;
    el.style.touchAction = 'none';
    el.addEventListener('click', function () {
      if (performance.now() - noClick < 300) return;   // 끌어 놓은 뒤 따라오는 click
      pick(i); H.emit('handclick', items[i] || null);
    });
    el.addEventListener('pointerdown', function (e) {
      if (e.button !== 0 || !items[i] || H.input.locks) return;
      e.preventDefault();
      hdrag = { i: i, x: e.clientX, y: e.clientY, on: false, ghost: null };
    });
  }
  function ghostFor(d) {
    var s = slots[d.i], r = s.cv.getBoundingClientRect();
    var g = H.el('canvas', 'px hand-ghost', root); g.width = 48; g.height = 48;
    if (items[d.i] && items[d.i].draw) items[d.i].draw(g.getContext('2d'), 48, 48);
    g.style.width = r.width + 'px'; g.style.height = r.height + 'px';
    d.ghost = g; d.home = r; s.el.classList.add('lift');
    return g;
  }
  function moveGhost(d, x, y) { var r = d.home; d.ghost.style.left = (x - r.width / 2) + 'px'; d.ghost.style.top = (y - r.height / 2) + 'px'; }
  window.addEventListener('pointermove', function (e) {
    var d = hdrag; if (!d) return;
    if (!d.on && Math.hypot(e.clientX - d.x, e.clientY - d.y) > 6) { d.on = true; ghostFor(d); }
    if (d.on) moveGhost(d, e.clientX, e.clientY);
  });
  window.addEventListener('pointerup', function (e) {
    var d = hdrag; hdrag = null; if (!d || !d.on) return;
    noClick = performance.now();
    dropItem(d, e.clientX, e.clientY);
  });
  window.addEventListener('pointercancel', function () { var d = hdrag; hdrag = null; if (d && d.on) bounceBack(d); });
  function dropItem(d, x, y) {
    var item = items[d.i], ev = { item: item, node: null, hit: null, x: x, y: y, used: false };
    var under = document.elementFromPoint(x, y);
    // 장면 위(화면 UI·입력칸·단추가 아닌 곳)에 놓았을 때만
    if (item && !H.input.locks && under && under.closest && !under.closest('#ui,button,input,textarea,select,a,[contenteditable]')) {
      var cw = parseFloat(H.view.canvas.style.width) || H.view.cssW, ch = parseFloat(H.view.canvas.style.height) || H.view.cssH;
      var hit = H.raycast(H.camera.ray((x / cw) * 2 - 1, 1 - (y / ch) * 2));
      ev.hit = hit; ev.node = hit ? H.pickTarget(hit.node) : null;
      H.emit('handdrop', ev);
    }
    if (ev.used) { d.ghost.remove(); slots[d.i].el.classList.remove('lift'); return; }
    bounceBack(d);
  }
  // 못 쓰는 곳: 칸으로 튕겨 돌아오고 칸이 흔들린다
  function bounceBack(d) {
    var g = d.ghost, el = slots[d.i] && slots[d.i].el, r = d.home;
    H.sfx('blocked');
    function done() { g.remove(); if (el) { el.classList.remove('lift'); el.classList.remove('nope'); void el.offsetWidth; el.classList.add('nope'); } }
    if (H.prefs && H.prefs.reduceMotion) { done(); return; }
    g.classList.add('back');
    g.style.left = r.left + 'px'; g.style.top = r.top + 'px';
    setTimeout(done, 230);
  }

  // ---------- 룸서비스 ----------
  // 종을 누르면 쟁반이 올라오고 뚜껑이 열리며 큰 카드가 나온다(한 번의 클릭).
  // 카드 = 그림(장면 사진 또는 움직이는 그림) + 지배인의 말 + 점 3개 + "하나 더"·"닫기".
  // 내용: H.hintBook[방].stages[stage] (게임이 H.hintSource로 고른다). 없으면 방의 예전 hints(draw)를 그대로 쓴다.
  var AW = 200, AH = 120;                                     // 카드 그림 캔버스(도트)
  var bellEl, bellCv, trayEl, cardEl, artCv, platCv, sayLine, sayWhoCv, dotsEl, moreBtn, closeBtn;
  var trayOpen = false, cloche = 0, hintT = 0, stuckTimer = 0;
  var cur = null;          // 지금 카드: { key, stage, steps, lv, photo, focusNode, actionDone }
  var lastSeen = {};       // key → 마지막으로 본 단계
  var photoReq = null, photoCv = H.canvas(AW, AH);
  function drawBell(ctx, w) {
    ctx.clearRect(0, 0, w, w);
    var ink = col('ink'), pap = col('paper');
    ctx.fillStyle = ink; ctx.fillRect(3, 18, 18, 3); ctx.fillStyle = pap; ctx.fillRect(4, 18, 16, 1);
    ctx.fillStyle = ink; for (var y = 0; y < 9; y++) { var r = Math.round(Math.sqrt(81 - (8 - y) * (8 - y)) * 0.95); ctx.fillRect(12 - r - 1, 9 + y, r * 2 + 2, 1); }
    ctx.fillStyle = pap; for (y = 1; y < 9; y++) { r = Math.round(Math.sqrt(81 - (8 - y) * (8 - y)) * 0.95) - 1; if (r > 0) ctx.fillRect(12 - r, 9 + y, r * 2, 1); }
    checker(ctx, 13, 12, 5, 5, ink);
    ctx.fillStyle = pap; ctx.fillRect(7, 12, 1, 3);
    ctx.fillStyle = ink; ctx.fillRect(11, 5, 3, 4); ctx.fillRect(10, 4, 5, 2);
  }
  // 쟁반과 뚜껑(뚜껑은 cloche 0→1로 들려 사라진다)
  function drawPlatter() {
    var ctx = platCv.getContext('2d'), W = platCv.width, Hh = platCv.height, ink = col('ink'), pap = col('paper');
    ctx.clearRect(0, 0, W, Hh);
    var cx = W / 2, by = Hh - 8;
    ctx.fillStyle = ink; ellipse(ctx, cx, by, 46, 7); ctx.fillStyle = pap; ellipse(ctx, cx, by - 1, 44, 5);
    checker(ctx, cx - 38, by + 1, 76, 3, ink);
    if (cloche < 0.98) {
      var y0 = by - 2 - cloche * 60, a = 1 - cloche;
      ctx.save(); ctx.globalAlpha = a < 0.3 ? a / 0.3 : 1;
      ctx.fillStyle = ink; for (var y = 0; y < 26; y++) { var r = Math.round(Math.sqrt(26 * 26 - (26 - y) * (26 - y)) * 1.45); ctx.fillRect(cx - r - 1, y0 - 26 + y, r * 2 + 2, 1); }
      ctx.fillStyle = pap; for (y = 2; y < 25; y++) { r = Math.round(Math.sqrt(26 * 26 - (26 - y) * (26 - y)) * 1.45) - 1; if (r > 0) ctx.fillRect(cx - r, y0 - 26 + y, r * 2, 1); }
      checker(ctx, cx + 6, y0 - 18, 18, 16, ink);
      ctx.fillStyle = ink; ctx.fillRect(cx - 4, y0 - 31, 8, 5);
      ctx.restore();
    }
  }
  function ellipse(ctx, cx, cy, rx, ry) { for (var y = -ry; y <= ry; y++) { var w = Math.round(rx * Math.sqrt(1 - (y * y) / (ry * ry))); ctx.fillRect(cx - w, cy + y, w * 2, 1); } }

  // 힌트 횟수를 세는 이름(방이 hintId를 주면 그것)
  function hintKey() { var r = H.nav.room; return (r && r.hintId) || H.nav.id; }
  // 지금 방의 힌트 묶음: { key(횟수 이름), stage, steps:[...] } 또는 null
  function source() {
    var room = H.nav.room; if (!room) return null;
    var s = H.hintSource ? H.hintSource(H.nav.id, H.nav.ctx, hintKey()) : null;
    if (s && s.steps && s.steps.length) return s;
    if (room.hints && room.hints.length) return { key: hintKey(), stage: null, steps: room.hints, old: true };
    return null;
  }
  function lvOf(key) { return H.game && H.game.hintLevel ? H.game.hintLevel(key) : 0; }
  function useHint(key) { return H.game && H.game.useHint ? H.game.useHint(key) : 1; }
  function step() { return cur && cur.steps[cur.lv - 1]; }

  function openTray() {
    var src = source(); if (!src) return;
    var key = src.old ? src.key : src.key + ':' + src.stage;
    var have = lvOf(key);
    if (have < 1) have = useHint(key);
    cur = { src: src, key: key, steps: src.steps, lv: Math.min(lastSeen[key] || have, src.steps.length), actionDone: false };
    trayOpen = true; bellEl.classList.remove('wiggle');
    trayEl.classList.add('show', 'on'); trayEl.classList.remove('reveal', 'flip');
    H.sfx('bell');
    cloche = 0;
    showStep(false);
    H.anim(0.45, function (k) { cloche = k; }, { ease: 'out', keep: true, delay: 0.3 }).then(function () {
      if (!trayOpen) return;
      trayEl.classList.add('reveal'); H.sfx('whoosh');
    });
    H.sfx('click', { delay: 0.3 });
  }
  function showStep(sound) {
    var s = step(); if (!s) return;
    lastSeen[cur.key] = cur.lv;
    // 장면 사진(그 물체가 화면에 있으면)
    cur.focusNode = s.focus && H.hintFocus ? H.hintFocus(s.focus) : null;
    cur.photo = false;
    if (cur.focusNode) photoReq = cur.focusNode;
    // 말
    sayLine.textContent = s.say || '';
    sayLine.parentNode.style.display = s.say ? '' : 'none';
    // 점과 단추
    Array.prototype.forEach.call(dotsEl.children, function (d, i) {
      d.style.display = i < cur.steps.length ? '' : 'none';
      d.classList.toggle('seen', i < lvOf(cur.key)); d.classList.toggle('cur', i + 1 === cur.lv);
    });
    moreBtn.style.visibility = cur.lv < cur.steps.length ? '' : 'hidden';
    if (sound) H.sfx('paper');
    if (s.tool || (cur.src.old && cur.lv >= 3)) giveFallback(true);
    if (s.action && !cur.actionDone) {
      var my = cur;
      H.after(2.4, function () { if (cur === my && trayOpen) closeTray(); });
    }
    placeTray();
  }
  // 카드가 가리키는 물건을 덮으면 카드를 반대쪽으로(2026-12-16 정적 평가 3회차: 404 마지막 부품이 카드 밑에 깔려 못 끌었음).
  // 카드를 연 동안에는 자리를 그대로 둔다: 단계가 바뀌어도 새로 가리키는 물건이 **지금 카드 밑**에 들어가고 반대쪽엔 안 걸릴 때만 옮긴다.
  // 단계마다 오른쪽 기준으로 다시 정하면 카드가 왼쪽·오른쪽을 오가 '닫기'를 헛눌렀다(2026-12-16 서버 평가 2회차).
  // 가리키는 물건이 없는 단계도 자리 그대로. 열 때는 openTray가 오른쪽(기본 자리)으로 돌려놓고 여기서 한 번 정한다
  function placeTray() {
    var n = cur && cur.focusNode, r = n && H.screenRect(n);
    if (!r) return;
    var par = trayEl.offsetParent, W = par ? par.clientWidth : H.view.cssW;
    var tw = trayEl.offsetWidth, th = trayEl.offsetHeight, tt = trayEl.offsetTop;
    var x = trayEl.offsetLeft, other = W - tw - x;   // 지금 자리와 반대쪽 자리(가장자리와의 틈은 양쪽 같음). 자리는 실제 위치로 잰다
    function covers(x0) { return r.x < x0 + tw && r.x + r.w > x0 && r.y < tt + th && r.y + r.h > tt; }
    if (covers(x) && !covers(other)) trayEl.classList.toggle('flip');
  }
  function more() {
    if (!cur || cur.lv >= cur.steps.length) return;
    var have = lvOf(cur.key);
    if (have <= cur.lv) have = useHint(cur.key);
    cur.lv = Math.min(cur.lv + 1, have, cur.steps.length);
    showStep(true);
  }
  function closeTray() {
    if (!trayOpen) return;
    trayOpen = false; trayEl.classList.remove('show', 'on', 'reveal');
    var c = cur; photoReq = null;
    if (!c) return;
    var s = c.steps[c.lv - 1] || {};
    if (c.focusNode && H.input.highlight) H.input.highlight(c.focusNode, 5);
    if (s.action && !c.actionDone) {
      c.actionDone = true;
      var fn = H.hintActions && H.hintActions[s.action];
      if (fn) H.after(0.3, function () { try { fn(); } catch (e) { console.error(e); } });
    }
  }
  function giveFallback(fromHint) {
    var room = H.nav.room;
    if (fromHint && H.game && H.game.setFlag && !H.game.getFlag('fallback:' + hintKey())) H.game.setFlag('fallback:' + hintKey(), 'hint');
    if (room && room.fallback && !H.nav.ctx._fallbackGiven) { H.nav.ctx._fallbackGiven = true; try { room.fallback(H.nav.ctx); } catch (e) { console.error(e); } }
  }
  // 장면 사진: 렌더 직후(같은 프레임)에 WebGL 캔버스에서 그 물체 둘레를 오린다
  function takePhoto(node) {
    var r = H.screenRect(node), vw = H.view.cssW, vh = H.view.cssH;
    if (!r || r.x > vw || r.y > vh || r.x + r.w < 0 || r.y + r.h < 0) return false;
    // 렌더 도트 격자 그대로 오린다(작은 물체는 2배로). 뭉개지지 않게 최근접 확대
    var cv = H.view.canvas, dev = cv.width / vw, s = H.view.scale || 1;   // CSS px → 캔버스 px, 도트 하나 = s 캔버스 px
    var k = (r.w * dev / s < AW * 0.42 && r.h * dev / s < AH * 0.42) ? 2 : 1;
    var cw = AW / k * s, ch = AH / k * s;                                  // 캔버스 px로 오릴 크기
    cw = Math.min(cw, cv.width); ch = Math.min(ch, cv.height);
    var x = H.clamp(r.cx * dev - cw / 2, 0, cv.width - cw), y = H.clamp(r.cy * dev - ch / 2, 0, cv.height - ch);
    x = Math.round(x / s) * s; y = Math.round(y / s) * s;
    var c = photoCv.getContext('2d'); c.imageSmoothingEnabled = false;
    c.drawImage(cv, x, y, cw, ch, 0, 0, AW, AH);
    cur.photoAt = { x: (r.cx * dev - x) / cw * AW, y: (r.cy * dev - y) / ch * AH, w: r.w * dev / cw * AW, h: r.h * dev / ch * AH };
    return true;
  }
  function drawCard(t) {
    var c = artCv.getContext('2d'), s = step(); if (!s) return;
    var pal = { ink: col('ink'), paper: col('paper'), accent: col('accent') };
    c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1;
    c.fillStyle = pal.paper; c.fillRect(0, 0, AW, AH);
    try {
      if (s.draw) {   // 예전 방식(76x62) → 가운데 크게
        var k = Math.floor(Math.min(AW / 76, AH / 62));
        c.save(); c.translate((AW - 76 * k) / 2, (AH - 62 * k) / 2); c.scale(k, k);
        c.beginPath(); c.rect(0, 0, 76, 62); c.clip();
        s.draw(c, 76, 62, t, pal); c.restore();
      } else if (H.hintArt) H.hintArt(c, AW, AH, t, pal, s, cur.photo ? photoCv : null, cur.photoAt);
    } catch (e) { console.error(e); }
  }
  // 힌트·대체 도구 API
  H.hint = {
    // 이 브라우저에서 방의 기능을 못 쓸 때: 대체 도구를 처음부터 놓는다(저장됨)
    unsupported: function (why) {
      if (H.game && H.game.setFlag) H.game.setFlag('fallback:' + hintKey(), why || true);
      giveFallback();
    },
    open: openTray, close: closeTray, more: more,
    isOpen: function () { return trayOpen; },
    // 지금 단계(stage)에서 열어 본 힌트 수
    level: function () { var s = source(); if (!s) return 0; return lvOf(s.old ? s.key : s.key + ':' + s.stage); },
    current: function () { return cur && trayOpen ? { key: cur.key, lv: cur.lv, stage: cur.src.stage, say: (step() || {}).say || '' } : null }
  };
  // 방에서 의미 있는 진전이 있었을 때 부른다(종 흔들림 타이머를 늦춘다)
  H.progressed = function () { if (H.game && H.game.markProgress) H.game.markProgress(); bellEl && bellEl.classList.remove('wiggle'); };

  // ---------- 펼침 종이 ----------
  // H.ui.sheet(canvas, { width(vmin), onClick }) → { close(), el } . 클릭하면 닫힘(기본)
  ui.sheet = function (cv, o) {
    o = o || {};
    var wrap = H.el('div', 'sheet-wrap on', root);
    wrap.setAttribute('role', 'dialog'); if (o.label) wrap.setAttribute('aria-label', o.label);
    var sh = H.el('div', 'sheet px-box', wrap);
    cv.className = 'px'; cv.style.width = (o.width || 80) + 'vmin'; cv.style.height = 'auto';
    sh.appendChild(cv);
    var closed = false, res;
    var api = {
      el: wrap, sheet: sh, canvas: cv,
      done: new Promise(function (r) { res = r; }),
      close: function () {
        if (closed) return; closed = true; wrap.classList.remove('show');
        H.sfx('paper'); setTimeout(function () { wrap.remove(); res(); }, H.prefs.reduceMotion ? 0 : 320);
      }
    };
    wrap.addEventListener('click', function (e) { if (o.onClick) o.onClick(e, api); else api.close(); });
    requestAnimationFrame(function () { requestAnimationFrame(function () { wrap.classList.add('show'); }); });
    H.sfx('paper');
    return api;
  };

  // ---------- 넘김식 계수기 ----------
  // 캔버스에 숫자판 하나를 그린다. from→to로 넘어가는 중(t: 0~1)
  H.drawFlap = function (ctx, x, y, w, h, from, to, t, c) {
    c = c || { ink: col('ink'), paper: col('paper') };
    var half = Math.floor(h / 2);
    function digit(str, clipTop, sy) {
      ctx.save(); ctx.beginPath(); ctx.rect(x, clipTop ? y : y + half, w, half); ctx.clip();
      ctx.fillStyle = c.ink; ctx.fillRect(x, y, w, h);
      var size = Math.max(12, Math.floor(h / 12) * 12);
      ctx.translate(x + w / 2, y + half); ctx.scale(1, sy); ctx.translate(-(x + w / 2), -(y + half));
      H.text(ctx, String(str), x + w / 2, y + (h - size) / 2 + 1, { size: size, color: c.paper, align: 'center' });
      ctx.restore();
    }
    if (t <= 0 || from === to) { digit(to, true, 1); digit(to, false, 1); }
    else if (t < 0.5) { digit(to, true, 1); digit(from, false, 1); digit(from, true, Math.max(0.02, 1 - t * 2)); }
    else { digit(to, true, 1); digit(from, false, 1); digit(to, false, Math.max(0.02, (t - 0.5) * 2)); }
    ctx.fillStyle = c.paper; ctx.fillRect(x, y + half, w, 1);
  };
  // DOM 계수기. H.ui.flap(9) → { el, set(n, animate) }
  ui.flap = function (n, o) {
    o = o || {};
    var cv = H.canvas(24, 36); cv.className = 'px';
    var box = H.el('div', 'flap'); box.appendChild(cv);
    cv.style.height = (o.height || 14) + 'vmin'; cv.style.width = 'auto';
    var cur = n;
    function draw(a, b, t) { var c = cv.getContext('2d'); c.clearRect(0, 0, 24, 36); H.drawFlap(c, 0, 0, 24, 36, a, b, t); }
    draw(n, n, 0);
    return {
      el: box, value: function () { return cur; },
      set: function (v, anim) {
        var from = cur; cur = v;
        if (!anim) { draw(v, v, 0); return Promise.resolve(); }
        H.sfx('flap');
        return H.anim(0.5, function (k) { draw(from, v, k); }, { ease: 'in', keep: true });
      }
    };
  };

  // ---------- 일시정지 ----------
  var pauseEl, paused = false;
  function buildPause() {
    pauseEl = H.el('div', '', root); pauseEl.id = 'pause';
    pauseEl.setAttribute('role', 'dialog'); pauseEl.setAttribute('aria-label', '멈춤');
    var panel = H.el('div', 'panel px-box', pauseEl);
    function btn(label, fn) { var b = H.el('button', 'ui-btn', panel); b.type = 'button'; b.textContent = label; b.addEventListener('click', function (e) { e.stopPropagation(); fn(b); }); return b; }
    var bs = btn('', function (b) { H.audio.setMuted(H.prefs.sound); savePrefs(); label(); });
    var bm = btn('', function (b) { H.prefs.reduceMotion = !H.prefs.reduceMotion; savePrefs(); label(); });
    // 화면 부드럽게: 끔 → 조금 → 많이 (단계별 수치는 render.js H.SOFT_LEVELS). 바로 화면에 반영되고 저장된다
    var bv = btn('', function (b) { H.prefs.soft = (ui.softValue(H.prefs.soft) + 1) % 3; savePrefs(); label(); });
    var br = btn('처음부터', function (b) {
      if (!b.dataset.sure) { b.dataset.sure = '1'; b.textContent = '정말 처음부터? (한 번 더)'; return; }
      if (H.game && H.game.reset) H.game.reset();
      try { history.replaceState(null, '', H.router.href('')); } catch (e) {}
      location.reload();
    });
    btn('계속', function () { ui.pause(false); });
    var help = H.el('div', 'help', panel);
    var credit = H.el('div', 'credit', panel);   // 맨 아래 작게: H.game.credit이 있을 때만
    function label() {
      bs.textContent = '소리: ' + (H.prefs.sound ? '켬' : '끔');
      bm.textContent = '움직임 줄이기: ' + (H.prefs.reduceMotion ? '켬' : '끔');
      bv.textContent = '화면 부드럽게: ' + SOFT_NAMES[ui.softValue(H.prefs.soft)];
      br.textContent = '처음부터'; delete br.dataset.sure;
      help.textContent = (H.game && H.game.controlsText) || '';
      credit.textContent = (H.game && H.game.credit) || '';
      credit.style.display = credit.textContent ? '' : 'none';
    }
    pauseEl.addEventListener('click', function (e) { if (e.target === pauseEl) ui.pause(false); });
    ui._pauseLabel = label;
  }
  var SOFT_NAMES = ['끔', '조금', '많이'];
  var SOFT_DEFAULT = 1;   // 기본값 "조금" = 사용자 결정(2026-12-16)
  // 저장된 "화면 부드럽게" 값 읽기: 0·1·2만 받고 나머지(없음·깨진 값)는 기본값
  ui.softValue = function (v) { return v === 0 || v === 1 || v === 2 ? v : SOFT_DEFAULT; };
  function savePrefs() { H.store.set('prefs', JSON.stringify({ sound: H.prefs.sound, reduceMotion: H.prefs.reduceMotion, soft: ui.softValue(H.prefs.soft) })); }
  ui.loadPrefs = function () {
    H.prefs.soft = ui.softValue(H.prefs.soft);
    try { var p = JSON.parse(H.store.get('prefs', 'null')); if (p) { H.prefs.sound = p.sound !== false; if (typeof p.reduceMotion === 'boolean') H.prefs.reduceMotion = p.reduceMotion; H.prefs.soft = ui.softValue(p.soft); } } catch (e) {}
  };
  ui.pause = function (on) {
    if (on == null) on = !paused;
    paused = on; pauseEl.classList.toggle('show', on); ui._pauseLabel();
    if (on) { var f = pauseEl.querySelector('button'); f && f.focus(); }
    H.emit(on ? 'pause' : 'resume');
  };
  ui.isPaused = function () { return paused; };

  // ---------- 조립 ----------
  ui.init = function () {
    root = document.getElementById('ui');
    say = H.el('div', 'px-box', root); say.id = 'say';
    var who = H.el('div', 'who', say); sayWho = H.el('canvas', 'px', who);
    sayTxt = H.el('div', 'txt', say); H.el('div', 'more', say);
    say.setAttribute('aria-live', 'polite');
    say.addEventListener('click', function (e) { e.stopPropagation(); advance(); });
    // 대사 중에는 화면 어디를 눌러도 넘어간다(종·멈춤·나가기·카드·입력칸 위는 빼고). 장면은 그 누름을 받지 않는다
    window.addEventListener('pointerdown', function (e) {
      if (!sayBusy || e.button !== 0 || paused) return;
      var tg = e.target;
      if (tg && tg.closest && tg.closest('#say,#bell,#pauseBtn,#exitBtn,#tray,#pause,#hand,.hand-slot,.sheet-wrap,input,textarea,select,[contenteditable],button')) return;
      e.stopPropagation(); e.preventDefault();
      advance();
    }, true);

    handEl = H.el('div', 'px-box', root); handEl.id = 'hand'; handEl.setAttribute('role', 'img');
    handCv = H.canvas(48, 48); handCv.className = 'px'; handEl.appendChild(handCv);
    slots[0] = { el: handEl, cv: handCv }; bindSlot(0);

    bellEl = H.el('button', '', root); bellEl.id = 'bell'; bellEl.type = 'button'; bellEl.setAttribute('aria-label', '룸서비스');
    bellCv = H.canvas(24, 24); bellCv.className = 'px'; bellEl.appendChild(bellCv);
    bellEl.addEventListener('click', function () { if (trayOpen) closeTray(); else openTray(); });
    // 쟁반 + 카드
    trayEl = H.el('div', '', root); trayEl.id = 'tray'; trayEl.setAttribute('role', 'dialog'); trayEl.setAttribute('aria-label', '룸서비스');
    cardEl = H.el('div', 'card px-box', trayEl);
    artCv = H.canvas(AW, AH); artCv.className = 'px art'; cardEl.appendChild(artCv);
    var line = H.el('div', 'line', cardEl);
    var tag = H.el('div', 'tag', line);
    sayWhoCv = H.canvas(Math.ceil(H.measure(H.canvas(1, 1).getContext('2d'), '오케이', 12)) + 4, 16); sayWhoCv.className = 'px'; tag.appendChild(sayWhoCv);
    sayLine = H.el('div', 'said', line);
    var foot = H.el('div', 'foot', cardEl);
    dotsEl = H.el('div', 'dots', foot);
    [0, 1, 2].forEach(function (i) {
      var d = H.el('button', 'dot', dotsEl); d.type = 'button'; d.setAttribute('aria-label', (i + 1) + '번째');
      d.addEventListener('click', function (e) { e.stopPropagation(); if (cur && i < lvOf(cur.key)) { cur.lv = i + 1; showStep(true); } });
    });
    moreBtn = H.el('button', 'ui-btn more', foot); moreBtn.type = 'button'; moreBtn.textContent = '하나 더';
    moreBtn.addEventListener('click', function (e) { e.stopPropagation(); more(); });
    closeBtn = H.el('button', 'ui-btn close', foot); closeBtn.type = 'button'; closeBtn.textContent = '닫기';
    closeBtn.addEventListener('click', function (e) { e.stopPropagation(); closeTray(); });
    platCv = H.canvas(100, 44); platCv.className = 'px plat'; trayEl.appendChild(platCv);

    var pb = H.el('button', '', root); pb.id = 'pauseBtn'; pb.type = 'button'; pb.setAttribute('aria-label', '멈춤');
    var pc = H.canvas(16, 16, function (c) {
      c.fillStyle = '#fff'; c.fillRect(3, 3, 3, 10); c.fillRect(10, 3, 3, 10);
    }); pc.className = 'px'; pb.appendChild(pc); ui._pauseIcon = pc;
    pb.addEventListener('click', function () { ui.pause(); });
    ui._pauseBtn = pb;
    // 나가기(모든 객실 같은 자리·같은 모양): 작은 문 그림, 올리면 "복도로"
    exitEl = H.el('button', '', root); exitEl.id = 'exitBtn'; exitEl.type = 'button'; exitEl.setAttribute('aria-label', '복도로');
    exitCv = H.canvas(16, 16); exitCv.className = 'px'; exitEl.appendChild(exitCv);
    var tip = H.el('span', 'tip', exitEl); tip.textContent = '복도로';
    exitEl.addEventListener('click', function (e) {
      e.stopPropagation();
      if (H.input.locks || !exitTo) return;
      H.sfx('creak', { dur: 0.4 }); H.go(exitTo.route, exitTo.opts || {});
    });
    buildPause();

    window.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') {
        if (e.defaultPrevented) return;   // 방(또는 입력칸)이 Esc를 이미 썼다(닫기·멈춤 등)
        if (trayOpen) { closeTray(); return; }
        if (document.querySelector('.sheet-wrap')) { document.querySelector('.sheet-wrap').click(); return; }
        ui.pause(); return;
      }
      if ((e.key === 'Enter' || e.key === ' ') && sayBusy && !e.target.closest('button,input,textarea')) { e.preventDefault(); advance(); }
    });
    ui.loadPrefs();
  };
  var exitEl, exitCv, exitTo = null;
  function drawExit() {
    var c = exitCv.getContext('2d'), p = col('paper'), a = col('accent');
    c.clearRect(0, 0, 16, 16); c.fillStyle = p;
    c.fillRect(3, 1, 10, 1); c.fillRect(3, 1, 1, 14); c.fillRect(12, 1, 1, 14); c.fillRect(1, 14, 14, 1);   // 문틀
    c.fillRect(5, 3, 1, 11); c.fillRect(5, 3, 5, 1); c.fillRect(9, 3, 1, 11);                                // 반쯤 열린 문짝
    c.fillStyle = a; c.fillRect(10, 4, 2, 10);                                                                // 문틈 빛
    c.fillStyle = p; c.fillRect(8, 8, 1, 1);
  }

  // 방이 바뀔 때
  ui.roomChanged = function (room, ctx) {
    closeTray(); cloche = 0; cur = null;
    if (!(held && held.keep)) H.hand.clear();
    var noUI = !!room.noUI;
    var hasHints = !!(room.hints || (H.hintBook && H.hintBook[ctx.id]));
    bellEl.style.display = (!noUI && hasHints) ? '' : 'none';
    ui._pauseBtn.style.display = noUI ? 'none' : '';
    exitTo = !noUI && room.exit !== false && H.game && H.game.exitRoute ? H.game.exitRoute(ctx.id, room) : null;
    exitEl.style.display = exitTo ? '' : 'none';
    bellEl.classList.remove('wiggle');
    // 이미 대체 도구를 받았거나 기능이 없다고 표시된 방이면 처음부터 놓는다
    setTimeout(function () {
      if (H.nav.ctx !== ctx) return;
      var lv = H.game && H.game.hintLevel ? H.game.hintLevel(hintKey()) : 0;
      var fb = H.game && H.game.getFlag ? H.game.getFlag('fallback:' + hintKey()) : false;
      if ((lv >= 3 || fb) && room.fallback) giveFallback();
    }, 0);
  };
  ui.showChrome = function (on) { var v = on ? '' : 'hidden'; bellEl.style.visibility = v; ui._pauseBtn.style.visibility = v; exitEl.style.visibility = v; };

  // 매 프레임
  ui.tick = function (dt, t) {
    if (typing && typing.step) typing.step(dt);
    hintT += dt;
    drawBell(bellCv.getContext('2d'), 24);
    if (exitTo) drawExit();
    if (trayOpen) {
      if (photoReq) { cur.photo = takePhoto(photoReq); photoReq = null; }
      drawPlatter(); drawCard(hintT);
    }
    var pc = ui._pauseIcon.getContext('2d'); pc.clearRect(0, 0, 16, 16); pc.fillStyle = col('paper'); pc.fillRect(3, 3, 3, 10); pc.fillRect(10, 3, 3, 10);
    if (sayWhoCv && sayWhoCv._pal !== col('paper')) { var wc = sayWhoCv.getContext('2d'); wc.clearRect(0, 0, sayWhoCv.width, 16); H.text(wc, '오케이', 2, 2, { color: col('paper') }); sayWhoCv._pal = col('paper'); }
    stuckTimer -= dt;
    if (stuckTimer <= 0) {
      stuckTimer = 5;
      var room = H.nav.room, id = H.nav.id;
      var ms = (H.game && H.game.stuckMs ? H.game.stuckMs(id, room) : 0) || room && room.stuckMs || 180000;
      if (room && bellEl.style.display !== 'none' && !trayOpen && H.game && H.game.isStuck && H.game.isStuck(id, ms)) {
        bellEl.classList.remove('wiggle'); void bellEl.offsetWidth; bellEl.classList.add('wiggle');
        if (H.game.markProgress) H.game.markProgress(); // 한 번 흔들고 다시 기다린다
      }
    }
  };
  // 종을 한 번 흔든다(로비 첫 대사 등)
  ui.wiggleBell = function () { bellEl.classList.remove('wiggle'); void bellEl.offsetWidth; bellEl.classList.add('wiggle'); };
})();
