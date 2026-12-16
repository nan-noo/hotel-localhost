// 418호 주전자 — 숨은 방. 차를 따르면 김이 화면에 서리고, 마우스로 문질러 닦거나 그릴 수 있다.
// 손님 수에 들어가지 않는다(직원). H.solve를 부르지 않고, 마신 잔 수만 ctx.state와 플래그('tea')에 남긴다(영수증용).
(function () {
  'use strict';
  var T = H.logic.r418;
  var PAL = { ink: '#160f0a', paper: '#f0cda0', accent: '#ff8f5c' };

  // 개발자 도구를 연 손님에게 지배인이 남긴 쪽지(이 파일이 실릴 때 한 번)
  try {
    console.log('%c지배인 오케이 올림%c\n개발자 도구까지 열어 보시다니, 꼼꼼한 손님이시군요.\n숙박부에 없는 방이 하나 있습니다. 주소 끝에 #418 이라고 적어 보세요.\n주전자 씨가 따뜻한 차를 끓여 두었습니다.',
      'font-weight:bold;color:#b8742a', 'color:inherit');
  } catch (e) { /* 콘솔이 없으면 그만 */ }

  var CELL = 6;            // 김 격자 한 칸 = 화면 6px
  var FADE = 1 / 50;       // TODO(design): 김이 저절로 걷히는 속도(초당)
  var BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map(function (v) { return (v + 0.5) / 16; });

  var guest, pot, cup, stream, tea, steam = [], lineIdx = 0, busy = false;
  var fog = null, fogCv = null, fogAmt = 0, textMask = null, textAge = -1, lastP = null, offs = [];
  var C = null;

  var tex = {};
  function makeTex() {
    if (tex.paper) return;
    tex.paper = H.pattern(32, 32, function (c, w, h) {
      c.fillStyle = '#fff'; c.fillRect(0, 0, w, h); c.fillStyle = '#bbb';
      for (var y = 4; y < h; y += 16) for (var x = (y % 32 < 16 ? 4 : 20); x < w; x += 32) { c.fillRect(x + 2, y, 2, 1); c.fillRect(x + 1, y + 1, 4, 1); c.fillRect(x + 2, y + 2, 2, 2); c.fillRect(x + 3, y + 4, 1, 2); }
      c.fillStyle = '#d6d6d6'; c.fillRect(0, 0, 1, h);
    });
    tex.floor = H.pattern(64, 16, function (c, w, h) {
      c.fillStyle = '#fff'; c.fillRect(0, 0, w, h); c.fillStyle = '#9a9a9a'; c.fillRect(0, 0, w, 1); c.fillRect(0, 8, w, 1);
      c.fillRect(24, 0, 1, 8); c.fillRect(48, 8, 1, 8);
    });
  }
  function rgb(h) { h = h.replace('#', ''); return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)]; }

  // ---------- 김 ----------
  function startFog() {
    var W = innerWidth, Hh = innerHeight, gw = Math.ceil(W / CELL), gh = Math.ceil(Hh / CELL);
    if (!fogCv) {
      fogCv = document.createElement('canvas');
      fogCv.className = 'r418-fog';
      fogCv.setAttribute('aria-hidden', 'true');
      fogCv.style.cssText = 'position:absolute;left:0;top:0;width:100%;height:100%;pointer-events:none;image-rendering:pixelated;';
      document.getElementById('overlay').appendChild(fogCv);
    }
    fogCv.width = gw; fogCv.height = gh;
    fog = T.fog(gw, gh);
    // 먼저 다녀간 손가락 글씨(캔버스라 찾기에 걸리지 않는다)
    var big = gw >= 160 ? 24 : 12;
    var lines = big === 24 || gw < 140 ? ['찾으러 와', '줘서 고마워'] : ['찾으러 와 줘서 고마워'];
    var mc = H.canvas(gw, gh, function (c) {
      lines.forEach(function (l, i) { H.text(c, l, gw / 2, Math.round(gh * 0.3) + i * (big + 4), { color: '#fff', align: 'center', size: big }); });
    });
    var md = mc.getContext('2d').getImageData(0, 0, gw, gh).data;
    textMask = new Float32Array(gw * gh);
    for (var i = 0; i < textMask.length; i++) textMask[i] = md[i * 4 + 3] > 100 ? 1 : 0;
    textAge = 0; fogAmt = 0; lastP = null;
  }
  function stopFog() { if (fogCv) fogCv.remove(); fogCv = null; fog = null; textMask = null; }
  function drawFog() {
    if (!fog) return;
    var gw = fog.w, gh = fog.h, c = fogCv.getContext('2d'), img = c.createImageData(gw, gh), d = img.data, P = rgb(PAL.paper);
    // 글씨는 처음 1.5초 또렷하다가 4초에 걸쳐 다시 김에 덮인다
    var tc = textAge < 0 ? 0 : textAge < 1.5 ? 0.9 : Math.max(0, 0.9 * (1 - (textAge - 1.5) / 4));
    for (var y = 0; y < gh; y++) for (var x = 0; x < gw; x++) {
      var i = y * gw + x, v = fog.d[i] * fogAmt * (1 - tc * textMask[i]) * 0.85;
      if (v > BAYER[((y & 3) << 2) | (x & 3)]) { var o = i * 4; d[o] = P[0]; d[o + 1] = P[1]; d[o + 2] = P[2]; d[o + 3] = 238; }
    }
    c.putImageData(img, 0, 0);
  }
  function onMove(e) {
    if (!fog || fogAmt < 0.3) return;
    var x = e.clientX / CELL, y = e.clientY / CELL, r = e.buttons ? 3.2 : 1.6;
    var n = lastP ? T.wipeLine(fog, lastP[0], lastP[1], x, y, r) : T.wipe(fog, x, y, r);
    lastP = [x, y];
    if (n > 0) {
      var now = performance.now();
      if (!onMove.t || now - onMove.t > 90) { onMove.t = now; H.sfx('paper', { pan: H.clamp(e.clientX / innerWidth * 2 - 1, -1, 1) }); }
    }
  }
  function onLeaveWin() { lastP = null; }

  // ---------- 차 따르기 ----------
  function pour() {
    if (busy) return;
    busy = true;
    H.progressed();
    var r = T.pour(C.state);
    C.state.cups = r.state.cups; C.save();
    H.game.setFlag('tea', r.state.cups);
    var tilt = H.tween(pot.rot, { 2: 0.75 }, 0.5, { ease: 'inOut', group: 'room' });
    tilt.then(function () {
      stream.visible = true;
      H.sfx('pour', { pan: 0.1 });
      return H.anim(1.3, function (k) { tea.visible = true; tea.pos[1] = 0.02 + k * 0.075; tea.scl = [0.8 + k * 0.2, 1, 0.8 + k * 0.2]; }, { ease: 'out', group: 'room' });
    }).then(function () {
      stream.visible = false;
      steam.forEach(function (s) { s.visible = true; });
      return H.tween(pot.rot, { 2: 0 }, 0.4, { group: 'room' });
    }).then(function () {
      startFog();
      return H.anim(2.4, function (k) { fogAmt = k; }, { ease: 'out', group: 'room' });
    }).then(function () {
      busy = false;
      if (r.first) { H.folk.hop(guest); return H.say([{ who: '주전자', text: '커피는 없어요. 저는 주전자라서.' }]); }
    }).catch(function () { busy = false; });
  }

  H.audio.define('pour', function (t, o, k) {
    k.noise(t, 0.08, 0.12, 1.2, { f: 900, q: 0.8, to: 600 }, { pan: o.pan });
    k.noise(t + 0.1, 0.05, 0.05, 1.0, { f: 1700, q: 2, to: 1200 }, { pan: o.pan });
  });

  function talk() {
    if (busy || H.say.busy()) return;
    var pool = [
      ['…따뜻하죠?'],
      ['저는 손님이 아니라 직원이에요. 숙박부엔 없어요.'],
      ['커피는 없어요. 저는 주전자라서.'],
      ['다들 바빠서 여기까진 잘 안 와요.']
    ];
    H.folk.hop(guest);
    H.say(pool[(lineIdx++) % pool.length].map(function (t) { return { who: '주전자', text: t }; }));
  }

  H.room({
    id: '418',
    palette: PAL,
    cursor: 'help',
    initialState: function () { return { cups: 0 }; },
    hints: [
      { draw: function (c, w, h, t, col) { // 찻주전자
        c.fillStyle = col.ink; c.beginPath(); c.ellipse(38, 36, 16, 12, 0, 0, 7); c.fill();
        c.fillRect(52, 28, 12, 3); c.fillRect(34, 20, 8, 4); c.fillRect(18, 30, 4, 10);
      } },
      { draw: function (c, w, h, t, col) { // 김
        c.fillStyle = col.ink; c.fillRect(26, 40, 24, 12); c.fillRect(50, 43, 5, 5);
        for (var i = 0; i < 3; i++) { var y = 34 - ((t * 12 + i * 8) % 26); c.fillRect(32 + i * 6 + Math.round(Math.sin(t * 3 + i) * 2), y, 2, 4); }
      } },
      { draw: function (c, w, h, t, col) { // 문지르기
        c.fillStyle = col.ink; ui(c);
        function ui(cc) { for (var y = 8; y < 54; y += 2) for (var x = 8 + (y & 2); x < 68; x += 4) cc.fillRect(x, y, 1, 1); }
        var x0 = 18 + Math.round(Math.sin(t * 2) * 14);
        c.fillStyle = col.paper; c.fillRect(x0 - 6, 22, 40, 14);
        H.glyph.arrow(c, x0, 44, x0 + 26, 44, { ink: col.ink, head: 5 });
      } }
    ],
    ambient: H.audio.roomTone(380, 0.01),
    build: function (ctx) {
      C = ctx; busy = false;
      var S = H.scene;
      S.ambient = [0.4, 0.33, 0.26]; S.fog = 0.05; S.look = { exposure: 1.05, gamma: 1, ao: 0.75, darkEdge: 0.35, bg: 0 };
      S.lamp = { on: true, intensity: 0.65, range: 2.8, color: [1, 0.85, 0.65], accent: 0.05, offset: 0.6 };
      S.shadow = { pos: [0.2, 2.6, 0.3], target: [0, 0.6, -1], fov: 90, range: 6, intensity: 1.1, color: [1, 0.85, 0.6], accent: 0.08 };
      makeTex();
      var fl = H.plane(5, 5, { up: true, albedo: 0.5, pos: [0, 0, -0.5], repeat: [5, 10] }); fl.mat.map = tex.floor; S.add(fl);
      function wall(w, pos, rot) {
        var gr = H.group({ pos: pos, rot: rot });
        var up = H.plane(w, 1.7, { pos: [0, 1.75, 0], albedo: 0.7, repeat: [w / 0.6, 1] }); up.mat.map = tex.paper; gr.add(up);
        gr.add(H.box(w, 0.9, 0.04, { pos: [0, 0.45, 0.02], albedo: 0.42 }));
        gr.add(H.box(w, 0.05, 0.07, { pos: [0, 0.92, 0.035], albedo: 0.6 }));
        return gr;
      }
      S.add(wall(5, [0, 0, -2.5], [0, 0, 0]));
      S.add(wall(5, [-2.2, 0, -0.5], [0, Math.PI / 2, 0]));
      S.add(wall(5, [2.2, 0, -0.5], [0, -Math.PI / 2, 0]));
      S.add(H.plane(5, 5, { pos: [0, 2.6, -0.5], rot: [Math.PI / 2, 0, 0], albedo: 0.3 }));
      // 따뜻한 등
      var lamp = H.group({ name: 'lamp', label: '등', pos: [0, 2.6, -0.9], onClick: function () {
        H.sfx('click');
        H.anim(0.6, function (k, r) { lamp.rot[2] = Math.sin(r * Math.PI * 4) * 0.2 * (1 - r); }, { ease: 'linear', group: 'room' });
      } });
      lamp.add(H.cyl(0.006, 0.006, 0.7, 6, { pos: [0, -0.35, 0], albedo: 0.3 }));
      lamp.add(H.cyl(0.08, 0.26, 0.2, 16, { pos: [0, -0.8, 0], albedo: 0.7, twoSided: true, caps: false }));
      lamp.add(H.sphere(0.06, 10, 8, { pos: [0, -0.86, 0], albedo: 1, glow: 0.9, emissive: 1 }));
      S.add(lamp);
      S.light({ pos: [0, 1.7, -0.9], intensity: 1.0, range: 3.2, color: [1, 0.82, 0.6], accent: 0.3 });
      // 탁자
      var table = H.group({ name: 'table', pos: [0, 0, -0.9] });
      table.add(H.cyl(0.6, 0.6, 0.05, 24, { pos: [0, 0.72, 0], albedo: 0.72 }));
      table.add(H.cyl(0.05, 0.08, 0.7, 10, { pos: [0, 0.35, 0], albedo: 0.35 }));
      table.add(H.cyl(0.3, 0.3, 0.03, 16, { pos: [0, 0.015, 0], albedo: 0.35 }));
      S.add(table);
      // 찻주전자
      pot = H.group({ name: 'teapot', label: '찻주전자', pos: [-0.22, 0.745, -0.95], onClick: function () { pour(); } });
      pot.add(H.lathe([[0, 0], [0.1, 0.0], [0.13, 0.06], [0.12, 0.12], [0.06, 0.16], [0, 0.16]], 16, { albedo: 0.85, emissive: 0.05 }));
      pot.add(H.sphere(0.02, 8, 6, { pos: [0, 0.175, 0], albedo: 0.6 }));
      pot.add(H.cyl(0.015, 0.025, 0.13, 8, { pos: [0.15, 0.09, 0], rot: [0, 0, -0.9], albedo: 0.85 }));
      pot.add(H.box(0.02, 0.1, 0.02, { pos: [-0.14, 0.08, 0], albedo: 0.7 }));
      stream = H.cyl(0.006, 0.006, 0.12, 6, { pos: [0.24, 0.03, 0], albedo: 1, glow: 0.4, emissive: 0.6 });
      stream.visible = false;
      S.add(pot);
      // 찻잔(차가 담긴다)
      cup = H.group({ name: 'cup', label: '찻잔', pos: [0.08, 0.745, -0.85], onClick: function () {
        H.sfx('click', { pan: 0.1 });
        H.anim(0.3, function (k, r) { cup.rot[2] = Math.sin(r * Math.PI * 3) * 0.08; }, { ease: 'linear', group: 'room' });
      } });
      cup.add(H.lathe([[0, 0], [0.045, 0], [0.06, 0.08], [0.055, 0.085]], 14, { albedo: 0.9, twoSided: true }));
      cup.add(H.cyl(0.09, 0.09, 0.01, 16, { pos: [0, 0.005, 0], albedo: 0.75 }));
      tea = H.cyl(0.05, 0.05, 0.006, 14, { pos: [0, 0.02, 0], albedo: 0.3, glow: 0.2 });
      tea.visible = (ctx.state.cups || 0) > 0; if (tea.visible) tea.pos[1] = 0.095;
      cup.add(tea);
      steam = [];
      for (var i = 0; i < 3; i++) {
        var s = H.sphere(0.018, 6, 4, { pos: [0, 0.12 + i * 0.06, 0], albedo: 1, emissive: 0.5, outline: false, castShadow: false });
        s.visible = tea.visible; s.data.i = i; steam.push(s); cup.add(s);
      }
      S.add(cup);
      // 주둥이 아래로 흐르는 물줄기는 잔 위에
      stream.pos = [0.06, 0.2, 0]; cup.add(stream);
      // 커피 깡통(비어 있다)
      var tin = H.group({ name: 'tin', label: '커피 깡통', pos: [0.4, 0.745, -1.1], onClick: function () {
        H.sfx('blocked');
        H.anim(0.4, function (k, r) { tin.rot[2] = Math.sin(r * Math.PI * 5) * 0.12 * (1 - r); }, { ease: 'linear', group: 'room' });
        if (guest && !busy) H.anim(0.6, function (k, r) { guest.rot[1] = Math.sin(r * Math.PI * 4) * 0.3; }, { ease: 'linear', group: 'room' });
      } });
      tin.add(H.cyl(0.05, 0.05, 0.12, 12, { pos: [0, 0.06, 0], albedo: 0.55 }));
      tin.add(H.cyl(0.052, 0.052, 0.015, 12, { pos: [0, 0.125, 0], albedo: 0.75 }));
      S.add(tin);
      // 주전자 씨
      guest = H.folk.make('help', { scale: 1.3, name: 'guest', label: '주전자', onClick: talk });
      guest.pos = [0.95, 0, -1.25]; guest.rot = [0, -0.5, 0]; H.folk.idle(guest); S.add(guest);
      // 나가는 문
      var door = H.door.build({ name: 'door', parts: ['frame', 'panel', 'knob', 'plate'], plateText: ['#418'], pos: [-1.5, 0, -2.48], label: '나가기',
        onClick: function () { H.sfx('creak', { dur: 0.6 }); H.go('hall'); } });
      S.add(door);
      H.camera.set({ pos: [0.1, 1.5, 1.7], target: [0.2, 0.95, -1.1], fov: 52, parallax: 0.1 });
    },
    enter: function () {
      var self = this;
      self._m = onMove; self._l = onLeaveWin;
      window.addEventListener('pointermove', self._m);
      window.addEventListener('pointerleave', self._l);
      document.addEventListener('mouseleave', self._l);
      offs.push(H.on('pointerleave', onLeaveWin));
    },
    update: function (dt, t) {
      steam.forEach(function (s) {
        if (!s.visible) return;
        var k = ((t * 0.5 + s.data.i / 3) % 1);
        s.pos = [Math.sin(t * 2 + s.data.i) * 0.015, 0.11 + k * 0.2, 0]; s.scl = 1 - k * 0.6;
      });
      if (fog) {
        if (textAge >= 0) textAge += dt;
        if (fogAmt >= 1) T.fade(fog, dt, FADE);
        if (fogAmt >= 1 && T.coverage(fog) < 0.01) stopFog(); else drawFog();
      }
    },
    leave: function () {
      window.removeEventListener('pointermove', this._m);
      window.removeEventListener('pointerleave', this._l);
      document.removeEventListener('mouseleave', this._l);
      offs.forEach(function (f) { f(); }); offs = [];
      stopFog(); busy = false; C = null;
    }
  });
})();
