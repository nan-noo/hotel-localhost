// 로비: 한 화면에 왼쪽 = 닫힌 현관과 계수기, 가운데 = 지배인과 데스크·숙박부, 오른쪽 = 불 켜진 복도 입구.
// (2026-12-16 사용자 피드백 "로비부터 막혔다": 복도 입구가 등 뒤·옆이라 안 보였음 → 돌아보기를 없애고 한 시점에 모두 보이게)
(function () {
  'use strict';
  var okay, counterPlane, counterVal = 9, entrance, outside = null, lineIdx = 0, talking = false, housing = null, keys = [], closeReceipt = null;
  var hallMats = [], hallLights = [], hallOn = false, idleT = -1, flickered = false, leaving = false, offDown = null, lean = 0;
  var CAM = [0, 1.62, 1.9], TGT = [0, 1.32, -3], HFOV = 0.72;   // HFOV: tan(가로 시야/2). 넓은 화면·4:3 모두 같은 가로 폭을 보여 준다
  var OPEN = { x0: 1.9, x1: 3.7, h: 2.5, z: -3.8, zEnd: -10 };     // 복도 입구(뒷벽 오른쪽)

  var tex = {};
  function makeTex() {
    if (tex.floor) return;
    tex.floor = H.pattern(32, 32, function (c, w, h) {
      c.fillStyle = '#fff'; c.fillRect(0, 0, w, h); c.fillStyle = '#8c8c8c'; c.fillRect(0, 0, 16, 16); c.fillRect(16, 16, 16, 16);
      c.fillStyle = '#666'; c.fillRect(0, 0, w, 1); c.fillRect(0, 0, 1, h); c.fillRect(0, 16, w, 1); c.fillRect(16, 0, 1, h);
    });
    tex.paper = H.pattern(32, 64, function (c, w, h) {
      c.fillStyle = '#fff'; c.fillRect(0, 0, w, h); c.fillStyle = '#c8c8c8';
      c.fillRect(0, 0, 3, h); c.fillRect(16, 0, 1, h);
      for (var y = 4; y < h; y += 16) { c.fillRect(8, y, 1, 3); c.fillRect(7, y + 1, 3, 1); c.fillRect(24, y + 8, 1, 3); c.fillRect(23, y + 9, 3, 1); }
    });
    tex.panel = H.pattern(64, 32, function (c, w, h) {
      c.fillStyle = '#fff'; c.fillRect(0, 0, w, h); c.fillStyle = '#999';
      c.fillRect(4, 4, 24, 1); c.fillRect(4, 27, 24, 1); c.fillRect(4, 4, 1, 24); c.fillRect(27, 4, 1, 24);
      c.fillRect(36, 4, 24, 1); c.fillRect(36, 27, 24, 1); c.fillRect(36, 4, 1, 24); c.fillRect(59, 4, 1, 24);
      c.fillStyle = '#ddd'; c.fillRect(5, 5, 22, 1); c.fillRect(37, 5, 22, 1);
    });
    tex.book = H.tex(H.canvas(64, 40, function (c, w, h) {
      c.fillStyle = '#fff'; c.fillRect(0, 0, w, h); c.fillStyle = '#888';
      for (var y = 6; y < h - 2; y += 4) { c.fillRect(3, y, 26, 1); c.fillRect(35, y, 26, 1); }
      c.fillStyle = '#555'; c.fillRect(31, 0, 2, h);
      c.fillStyle = '#333'; for (y = 7; y < h - 4; y += 4) { c.fillRect(4, y - 2, 4 + (y * 7) % 9, 1); c.fillRect(36, y - 2, 6 + (y * 5) % 11, 1); }
    }));
    tex.rug = H.tex(H.canvas(64, 40, function (c, w, h) {
      c.fillStyle = '#777'; c.fillRect(0, 0, w, h); c.fillStyle = '#bbb'; c.fillRect(3, 3, w - 6, h - 6); c.fillStyle = '#777'; c.fillRect(6, 6, w - 12, h - 12);
      c.fillStyle = '#aaa'; for (var i = 0; i < 5; i++) { c.fillRect(32 - i * 3, 20 - 6 + i, i * 6 + 1, 1); c.fillRect(32 - i * 3, 20 + 6 - i, i * 6 + 1, 1); }
    }));
  }

  function counterCanvas(from, to, k) {
    var cv = counterPlane.data.canvas, c = cv.getContext('2d');
    c.fillStyle = '#000'; c.fillRect(0, 0, cv.width, cv.height);
    H.drawFlap(c, 4, 4, 24, 32, from, to, k, { ink: '#000', paper: '#fff' });
    // 넘김판 이음선이 숫자를 지우지 않게: 가운데 줄은 윗줄을 복사하고 양 끝에만 이음 자국
    c.drawImage(cv, 4, 19, 24, 1, 4, 20, 24, 1);
    c.fillStyle = '#555'; c.fillRect(4, 20, 3, 1); c.fillRect(25, 20, 3, 1);
    counterPlane.mat.map.dirty = true;
  }

  // 열쇠 걸이: 보이는 숫자(남은 손님)에 맞춰 나간 손님 수만큼 열쇠를 건다
  function setKeys(remain) { keys.forEach(function (k, i) { k.visible = i < 9 - remain; }); }
  // 숫자판이 넘어갈 때 나간 손님 수만큼 열쇠가 하나씩 내려와 걸이에 걸린다(찰칵). 사용자 결정(2026-12-16).
  // 움직임 줄이기 켬이면 H.anim이 짧게 줄인다
  function hangKeys(from, to) {
    for (var i = Math.max(0, 9 - from); i < Math.min(9, 9 - to); i++) (function (k, n) {
      var y0 = -0.47, up = 0.28;
      k.pos[1] = y0 + up;
      H.anim(0.35, function (e) { k.visible = true; k.pos[1] = y0 + up * (1 - e); }, { ease: 'in', delay: n * 0.18, group: 'room' }).then(function () {
        k.pos[1] = y0;
        H.sfx('click', { pan: -0.5 }); H.sfx('tick', { pan: -0.5, delay: 0.05 });
        H.wobble(k, 'rot', 2, 0.7, function (r) { return Math.sin(r * Math.PI * 4) * (1 - r) * 0.3; });
      });
    })(keys[i], i - Math.max(0, 9 - from));
  }
  function say(lines) {
    talking = true;
    return H.say(lines.map(function (l) { return typeof l === 'string' ? { who: '오케이', text: l } : Object.assign({ who: '오케이' }, l); })).then(function () { talking = false; });
  }
  function okayLines() {
    var st = H.hotel.state(), rem = H.hotel.remaining();
    if (rem === 0) return ['…찾으셨군요. 고맙습니다.'];
    if (rem === 1) return ['한 분이 남았는데… 아무리 봐도 찾을 수가 없네요.'];
    var pool = [
      ['객실은 저쪽 불 켜진 복도입니다.'],
      ['손님이 나가실 때마다 저 계수기가 넘어갑니다.'],
      ['막히시면 종을 울리세요. 룸서비스가 갑니다.'],
      ['저는 여기 서 있겠습니다. 늘 그랬듯이요.']
    ];
    if (st.flags.sawLedger && !st.flags.said404) { H.game.setFlag('said404', true); return ['404호요?', '…404호는 찾을 수 없습니다.']; }
    return pool[(lineIdx++) % pool.length];
  }

  // 복도 불(딸깍 켜짐·깜빡임)
  function setHall(on) {
    hallOn = on;
    hallMats.forEach(function (m) { m.mat.emissive = on ? m.on : 0.03; if (m.glow != null) m.mat.glow = on ? m.glow : 0; });
    hallLights.forEach(function (l) { l.intensity = on ? l.data_on : 0; });
  }
  function flickerHall() {
    [0, 1, 0, 1].forEach(function (v, i) { H.after(0.09 * i, function () { setHall(!!v); if (v) H.sfx('click', { pan: 0.6 }); }, { group: 'room' }); });
  }
  // 지배인이 복도 쪽으로 몸을 기울인다
  function leanToHall() {
    H.anim(1.6, function (k, r) { lean = Math.sin(Math.min(1, r * 2.2) * Math.PI / 2) * (r < 0.75 ? 1 : (1 - r) / 0.25); }, { ease: 'linear', group: 'room' });
  }

  H.room({
    id: 'lobby',
    cursor: 'text',
    palette: { ink: '#14100d', paper: '#e6d5ae', accent: '#ffb347' },
    build: function (ctx) {
      makeTex();
      var S = H.scene;
      hallMats = []; hallLights = []; leaving = false; idleT = -1; flickered = false; lean = 0;
      S.ambient = [0.34, 0.31, 0.27]; S.fog = 0.04; S.look = { exposure: 1.05, gamma: 1, ao: 0.75, darkEdge: 0.35, bg: 0 };
      S.lamp = { on: true, intensity: 0.75, range: 3.2, color: [1, 0.93, 0.8], accent: 0.05, offset: 0.6, follow: 9 };
      S.shadow = { pos: [0.4, 3.0, -0.6], target: [0, 0.5, -2.8], fov: 100, range: 8, intensity: 1.0, color: [1, 0.92, 0.78], accent: 0.03 };

      // 바닥·천장·벽
      var floor = H.plane(8, 8, { up: true, name: 'floor', albedo: 0.62, repeat: [8, 8] }); floor.mat.map = tex.floor; S.add(floor);
      S.add(H.plane(8, 8, { name: 'ceiling', pos: [0, 3.3, 0], rot: [Math.PI / 2, 0, 0], albedo: 0.4 }));
      function wall(w, pos, rot, name) {
        var g = H.group({ name: name, pos: pos, rot: rot });
        var up = H.plane(w, 2.2, { pos: [0, 2.2, 0], albedo: 0.66, repeat: [w / 0.8, 2.2 / 1.6] }); up.mat.map = tex.paper; g.add(up);
        var lo = H.box(w, 1.1, 0.06, { pos: [0, 0.55, 0.03], albedo: 0.45, uv: 'world', uvScale: 1.1 }); lo.mat.map = tex.panel; g.add(lo);
        g.add(H.box(w, 0.06, 0.1, { pos: [0, 1.12, 0.05], albedo: 0.35 }));
        g.add(H.box(w, 0.1, 0.08, { pos: [0, 3.25, 0.04], albedo: 0.55 }));
        return g;
      }
      // 뒷벽: 오른쪽에 복도 입구 자리를 비운다
      var bw = OPEN.x0 + 4;
      S.add(wall(bw, [-4 + bw / 2, 0, OPEN.z], [0, 0, 0], 'wallBack'));
      S.add(wall(4 - OPEN.x1, [(OPEN.x1 + 4) / 2, 0, OPEN.z], [0, 0, 0], 'wallBackR'));
      var hdr = H.plane(OPEN.x1 - OPEN.x0, 3.3 - OPEN.h, { pos: [(OPEN.x0 + OPEN.x1) / 2, (3.3 + OPEN.h) / 2, OPEN.z], albedo: 0.62, repeat: [2, 1] }); hdr.mat.map = tex.paper; S.add(hdr);
      S.add(wall(7.6, [0, 0, 3.4], [0, Math.PI, 0], 'wallFront'));
      S.add(wall(7.6, [-4, 0, -0.1], [0, Math.PI / 2, 0], 'wallL'));
      S.add(wall(7.6, [4, 0, -0.1], [0, -Math.PI / 2, 0], 'wallR'));

      // ---------- 오른쪽: 불 켜진 복도(누르면 복도로) ----------
      var hall = H.group({ name: 'toHall', label: '복도', onClick: function () { goHall(); } });
      var cx = (OPEN.x0 + OPEN.x1) / 2, cw = OPEN.x1 - OPEN.x0, len = OPEN.z - OPEN.zEnd, cz = (OPEN.z + OPEN.zEnd) / 2;
      function lit(n, on, glow) { hallMats.push({ mat: n.mat, on: on, glow: glow }); return n; }
      // 입구 틀
      hall.add(H.box(0.12, OPEN.h + 0.1, 0.16, { pos: [OPEN.x0 - 0.04, (OPEN.h + 0.1) / 2, OPEN.z + 0.04], albedo: 0.3 }));
      hall.add(H.box(0.12, OPEN.h + 0.1, 0.16, { pos: [OPEN.x1 + 0.04, (OPEN.h + 0.1) / 2, OPEN.z + 0.04], albedo: 0.3 }));
      hall.add(H.box(cw + 0.2, 0.12, 0.16, { pos: [cx, OPEN.h + 0.04, OPEN.z + 0.04], albedo: 0.3 }));
      var cf = hall.add(lit(H.plane(cw, len, { up: true, pos: [cx, 0.004, cz], albedo: 0.72, repeat: [cw / 0.5, len / 0.5] }), 0.25)); cf.children[cf.children.length - 1].mat.map = tex.floor;
      hall.add(lit(H.plane(0.7, len, { up: true, pos: [cx, 0.01, cz], albedo: 0.55, emissive: 0.2 }), 0.2));
      hall.add(lit(H.plane(len, OPEN.h, { pos: [OPEN.x0, OPEN.h / 2, cz], rot: [0, Math.PI / 2, 0], albedo: 0.8 }), 0.45));
      hall.add(lit(H.plane(len, OPEN.h, { pos: [OPEN.x1, OPEN.h / 2, cz], rot: [0, -Math.PI / 2, 0], albedo: 0.8 }), 0.45));
      hall.add(lit(H.plane(cw, len, { pos: [cx, OPEN.h, cz], rot: [Math.PI / 2, 0, 0], albedo: 0.6 }), 0.3));
      hall.add(lit(H.plane(cw, OPEN.h, { pos: [cx, OPEN.h / 2, OPEN.zEnd], albedo: 0.85 }), 0.55));
      for (var li = 0; li < 3; li++) hall.add(lit(H.box(0.36, 0.05, 0.36, { pos: [cx, OPEN.h - 0.03, OPEN.z - 1.2 - li * 2], albedo: 1, outline: false }), 1, 0.9));
      // 복도 안 객실 문 둘(불 켜진 문 등)
      [-5.4, -8.0].forEach(function (z, i) {
        var d = H.door.build({ name: 'hallDoor' + i, parts: ['frame', 'panel', 'knob', 'plate', 'lamp'], plateText: ['#30' + (i * 3 + 1)], lampOn: true, pos: [OPEN.x1 - 0.02, 0, z], rot: [0, -Math.PI / 2, 0], panelAlbedo: 0.5, frameAlbedo: 0.3 });
        hall.add(d);
      });
      // 입구 왼쪽 위 벽에서 내민 걸이 표지: 글자 없이 화살표만(불 켜진 판). 2026-12-16 사용자 결정(시안 다)
      hall.add(H.box(0.6, 0.03, 0.03, { pos: [OPEN.x0 - 0.3, 2.55, OPEN.z + 0.2], albedo: 0.3 }));
      hall.add(H.box(0.012, 0.16, 0.012, { pos: [OPEN.x0 - 0.5, 2.46, OPEN.z + 0.2], albedo: 0.3 }));
      hall.add(H.box(0.012, 0.16, 0.012, { pos: [OPEN.x0 - 0.1, 2.46, OPEN.z + 0.2], albedo: 0.3 }));
      var sign = H.canvasPlane(24, 12, function (c, w, h) {
        c.fillStyle = '#000'; c.fillRect(0, 0, w, h); c.fillStyle = '#fff';
        c.fillRect(3, 5, 14, 2); for (var k = 0; k < 5; k++) c.fillRect(16 + k, 1 + k, 1, 10 - 2 * k);
      }, { scale: 0.022, pos: [OPEN.x0 - 0.3, 2.25, OPEN.z + 0.2], albedo: 1, unlit: true, twoSided: true });
      hall.add(sign);
      // 입구 앞 바닥에 새어 나온 빛
      hall.add(lit(H.plane(cw + 0.4, 1.6, { up: true, pos: [cx - 0.1, 0.008, OPEN.z + 0.8], albedo: 0.9, outline: false, castShadow: false }), 0.22, 0.18));
      S.add(hall);
      var l1 = S.light({ pos: [cx, 2.2, OPEN.z - 3], intensity: 1.3, range: 6, accent: 0.2, color: [1, 0.88, 0.65] }); l1.data_on = 1.3; hallLights.push(l1);
      var l2 = S.light({ pos: [cx - 0.2, 2.0, OPEN.z + 0.2], intensity: 0.9, range: 3.4, accent: 0.3, color: [1, 0.86, 0.6] }); l2.data_on = 0.9; hallLights.push(l2);

      // ---------- 가운데: 데스크·지배인 ----------
      var desk = H.group({ name: 'desk', pos: [-0.2, 0, -2.3] });
      var front = H.box(2.6, 1.0, 0.1, { pos: [0, 0.5, 0.3], albedo: 0.42, uv: 'world', uvScale: 1.25 }); front.mat.map = tex.panel; desk.add(front);
      desk.add(H.box(0.1, 1.0, 0.6, { pos: [-1.25, 0.5, 0], albedo: 0.42 }));
      desk.add(H.box(0.1, 1.0, 0.6, { pos: [1.25, 0.5, 0], albedo: 0.42 }));
      desk.add(H.box(2.8, 0.07, 0.8, { name: 'deskTop', pos: [0, 1.035, 0.05], albedo: 0.6, map: H.door.woodTexture() }));
      desk.add(H.box(2.7, 0.05, 0.12, { pos: [0, 0.03, 0.34], albedo: 0.25 }));
      S.add(desk);
      // 탁상 등
      var lamp = H.group({ name: 'deskLamp', pos: [0.85, 1.07, -2.45] });
      lamp.add(H.cyl(0.09, 0.11, 0.03, 14, { albedo: 0.35 }));
      lamp.add(H.cyl(0.012, 0.012, 0.32, 8, { pos: [0, 0.17, 0], albedo: 0.4 }));
      lamp.add(H.cyl(0.07, 0.16, 0.12, 16, { name: 'shade', pos: [0, 0.36, 0], albedo: 0.9, glow: 0.55, emissive: 0.45, twoSided: true, caps: false }));
      S.add(lamp);
      S.light({ pos: [0.85, 1.32, -2.35], intensity: 0.9, range: 2.4, accent: 0.25, color: [1, 0.85, 0.6] });
      // 종(누르면 딩)
      var bell = H.group({ name: 'deskBell', label: '종', pos: [-0.95, 1.07, -2.1], onClick: function () {
        H.sfx('bell', { f: 988 });
        H.anim(0.18, function (k, r) { btn.pos[1] = 0.095 - Math.sin(r * Math.PI) * 0.012; }, { ease: 'linear', group: 'room' });
        if (okay) H.folk.hop(okay, 0.1);
      } });
      bell.add(H.cyl(0.075, 0.08, 0.02, 16, { albedo: 0.35 }));
      bell.add(H.sphere(0.065, 16, 8, { hemi: true, pos: [0, 0.01, 0], albedo: 0.92, emissive: 0.1 }));
      var btn = H.cyl(0.008, 0.008, 0.03, 8, { pos: [0, 0.095, 0], albedo: 0.5 }); bell.add(btn);
      S.add(bell);
      // 숙박부(펼친 책)
      var book = H.group({ name: 'ledger', label: '숙박부', pos: [-0.35, 1.075, -2.05], rot: [0, 0.1, 0], onClick: function () {
        H.sfx('paper');
        // 엔딩 뒤: 숙박부 대신 그때의 영수증(밤하늘 없이, 닫으면 로비). 2026-12-16 사용자 결정
        if (H.hotel.state().finishedAt && H.ending) {
          if (!closeReceipt) closeReceipt = H.ending.receipt(function () { closeReceipt = null; });
          return;
        }
        H.game.setFlag('sawLedger', true);
        H.hotel.showLedger().then(function () {
          if (!H.hotel.state().flags.said404 && H.hotel.remaining() > 1) { H.folk.hop(okay); say(okayLines()); }
        });
      } });
      book.add(H.box(0.5, 0.03, 0.34, { albedo: 0.22 }));
      var pages = H.plane(0.46, 0.3, { up: true, pos: [0, 0.03, 0], albedo: 0.95, emissive: 0.08 }); pages.mat.map = tex.book; book.add(pages);
      book.add(H.box(0.012, 0.004, 0.3, { pos: [0.12, 0.034, 0.0], albedo: 0.7 }));
      S.add(book);
      S.add(H.cyl(0.03, 0.03, 0.08, 10, { pos: [0.35, 1.11, -2.25], albedo: 0.3 }));
      S.add(H.cyl(0.004, 0.004, 0.16, 6, { pos: [0.36, 1.17, -2.25], rot: [0.2, 0, 0.15], albedo: 0.1 }));

      // 열쇠·편지함 선반(뒷벽, 데스크 뒤)
      var shelf = H.group({ name: 'cubbies', pos: [-0.2, 1.85, -3.7] });
      var cols = 6, rows = 3, cw2 = 0.3, ch = 0.26;
      shelf.add(H.box(cols * cw2 + 0.08, rows * ch + 0.08, 0.22, { pos: [0, 0, -0.04], albedo: 0.3 }));
      var r = H.rng(4);
      for (var i = 0; i < cols; i++) for (var j = 0; j < rows; j++) {
        var x = (i - (cols - 1) / 2) * cw2, y = (j - (rows - 1) / 2) * ch;
        shelf.add(H.box(cw2 - 0.03, ch - 0.03, 0.04, { pos: [x, y, 0.08], albedo: 0.12 }));
        if (r() < 0.45) shelf.add(H.box(cw2 * 0.6, 0.05, 0.12, { pos: [x, y - 0.06, 0.06], rot: [0, 0, (r() - 0.5) * 0.2], albedo: 0.9, emissive: 0.05 }));
        if (j < 2 && r() < 0.7) {
          var key = H.group({ pos: [x, y - ch / 2 - 0.02, 0.15], rot: [0, 0, (r() - 0.5) * 0.3] });
          key.add(H.cyl(0.004, 0.004, 0.05, 6, { pos: [0, -0.025, 0], albedo: 0.4 }));
          key.add(H.box(0.035, 0.05, 0.006, { pos: [0, -0.07, 0], albedo: 0.85, emissive: 0.1 }));
          key.add(H.box(0.01, 0.04, 0.006, { pos: [0, -0.115, 0], albedo: 0.55 }));
          shelf.add(key);
        }
      }
      S.add(shelf);
      // 시계(선반 위)
      var clock = H.group({ name: 'clock', pos: [-0.2, 2.72, -3.74] });
      clock.add(H.cyl(0.2, 0.2, 0.05, 24, { rot: [Math.PI / 2, 0, 0], albedo: 0.85, emissive: 0.08 }));
      clock.add(H.cyl(0.22, 0.22, 0.04, 24, { rot: [Math.PI / 2, 0, 0], pos: [0, 0, -0.01], albedo: 0.25 }));
      clock.add(H.box(0.02, 0.1, 0.01, { pos: [0, 0.04, 0.03], albedo: 0.05, rot: [0, 0, 0.6] }));
      var mh = H.box(0.014, 0.15, 0.01, { pos: [0, 0.07, 0.035], albedo: 0.05 }); clock.add(mh);
      clock.update = function (dt, t) { mh.rot[2] = -t * 0.05; mh.pos = [Math.sin(t * 0.05) * 0.07, Math.cos(t * 0.05) * 0.07, 0.035]; };
      S.add(clock);
      // 천장 등
      var chand = H.group({ name: 'chandelier', pos: [-0.2, 2.75, -1.2] });
      chand.add(H.cyl(0.006, 0.006, 0.6, 6, { pos: [0, 0.3, 0], albedo: 0.3 }));
      chand.add(H.lathe([[0.02, 0.1], [0.08, 0.05], [0.25, -0.12], [0.26, -0.14]], 18, { albedo: 0.5, twoSided: true }));
      chand.add(H.sphere(0.07, 12, 8, { pos: [0, -0.13, 0], albedo: 1, glow: 0.9, emissive: 1 }));
      S.add(chand);
      S.light({ pos: [-0.2, 2.45, -1.2], intensity: 0.75, range: 5.5, accent: 0.06, color: [1, 0.9, 0.75] });
      // 화분과 의자
      function plant(pos) {
        var g = H.group({ pos: pos });
        g.add(H.lathe([[0, 0], [0.16, 0], [0.2, 0.3], [0.22, 0.34], [0, 0.34]], 14, { albedo: 0.4 }));
        var rr = H.rng(pos[0] * 10 + 3);
        for (var k = 0; k < 9; k++) {
          var a = k / 9 * H.TAU, tilt = 0.5 + rr() * 0.5;
          g.add(H.extrude([[0, 0], [0.06, 0.25], [0, 0.55], [-0.06, 0.25]], 0.01, { pos: [Math.cos(a) * 0.05, 0.32, Math.sin(a) * 0.05], rot: [tilt * Math.sin(a), -a, tilt * Math.cos(a) * 0.3], albedo: 0.5 }));
        }
        return g;
      }
      S.add(plant([-1.75, 0, -3.35])); S.add(plant([1.45, 0, -3.4]));
      var bench = H.group({ name: 'bench', pos: [-3.55, 0, -0.6], rot: [0, Math.PI / 2, 0] });
      bench.add(H.box(1.4, 0.08, 0.45, { pos: [0, 0.45, 0], albedo: 0.55, map: H.door.woodTexture() }));
      bench.add(H.box(1.4, 0.45, 0.06, { pos: [0, 0.75, -0.2], albedo: 0.5, map: H.door.woodTexture() }));
      [-0.6, 0.6].forEach(function (x) { bench.add(H.box(0.06, 0.45, 0.4, { pos: [x, 0.22, 0], albedo: 0.3 })); });
      S.add(bench);
      var rug = H.plane(2.2, 1.4, { up: true, pos: [-0.2, 0.006, -0.6], albedo: 0.7 }); rug.mat.map = tex.rug; S.add(rug);

      // 지배인 오케이
      okay = H.folk.make('text', { scale: 1.45, name: 'okay', label: '지배인', onClick: function () {
        if (talking) return;
        H.folk.hop(okay); say(okayLines());
      } });
      okay.pos = [-0.2, 0.45, -2.95]; H.folk.idle(okay, { bob: 0.025, speed: 1.2 });
      S.add(okay);

      // ---------- 왼쪽: 굳게 닫힌 현관과 계수기 ----------
      entrance = H.door.build({ name: 'entrance', parts: ['frame', 'panel', 'knob', 'lock'], pos: [-3.15, 0, OPEN.z + 0.04], label: '현관', panelAlbedo: 0.55, frameAlbedo: 0.35, leak: 0.45, onClick: function () {
        if (exitTo()) { leaveHotel(); return; }
        H.door.rattle(entrance);
        if (H.hotel.remaining() > 0 && !talking) { H.folk.hop(okay); say(['손님이 모두 나가셔야 저 문도 열려요.']); }
      } });
      entrance.pickable = true;
      S.add(entrance);
      // 현관 위 쇠사슬 빗장(굳게 닫힘). 손님이 다 나가면(404 뒤) 풀려 있다
      outside = null;
      if (!exitTo()) {
        S.add(H.box(1.12, 0.06, 0.05, { pos: [-3.15, 1.05, OPEN.z + 0.13], albedo: 0.2 }));
        S.add(H.box(0.12, 0.14, 0.06, { pos: [-3.15, 1.05, OPEN.z + 0.16], albedo: 0.5, emissive: 0.05 }));
      } else {
        // 문짝 뒤 바깥 밤(열 때만 보인다. 벽 허리띠보다 앞). 문은 로비 쪽으로 당겨 연다
        outside = H.canvasPlane(48, 104, function (c, w, h) {
          c.fillStyle = '#050505'; c.fillRect(0, 0, w, h);
          c.fillStyle = '#fff'; [[6, 8], [33, 14], [19, 27], [41, 38], [10, 47], [28, 58], [38, 70], [15, 66], [24, 9], [44, 24]].forEach(function (p) { c.fillRect(p[0], p[1], 1, 1); });
        }, { name: 'outsideNight', scale: 0.02, pos: [-3.15, H.door.H / 2, OPEN.z + 0.11], albedo: 1, unlit: true, outline: false, castShadow: false });
        outside.noPick = true; outside.visible = false;
        S.add(outside);
      }
      // 넘김식 계수기(현관 오른쪽 벽): 글자 없이 놋쇠 테 숫자판 + 아래 열쇠 걸이 9칸(나간 손님 수만큼 열쇠가 걸림).
      // 2026-12-16 사용자 결정(시안 다: "남은 손님" 글자가 호텔 분위기를 해침). 숫자 한 획은 1배에서 화면 2도트 안팎
      housing = H.group({ name: 'counter', label: '남은 손님', pos: [-1.85, 2.15, OPEN.z + 0.05] });
      housing.add(H.box(0.56, 0.66, 0.05, { pos: [0, 0.05, 0], albedo: 0.85, glow: 0.35, emissive: 0.15 }));
      housing.add(H.box(0.5, 0.6, 0.06, { pos: [0, 0.05, 0.005], albedo: 0.12 }));
      counterPlane = H.canvasPlane(32, 40, function () {}, { scale: 0.0136, pos: [0, 0.05, 0.04], albedo: 1, unlit: true });
      housing.add(counterPlane);
      housing.add(H.box(1.06, 0.4, 0.04, { pos: [0, -0.6, 0], albedo: 0.45, map: H.door.woodTexture() }));
      housing.add(H.box(1.0, 0.04, 0.05, { pos: [0, -0.44, 0.01], albedo: 0.9, glow: 0.45, emissive: 0.25 }));
      keys = [];
      for (var ki = 0; ki < 9; ki++) {
        var kx = -0.44 + ki * 0.11;
        housing.add(H.cyl(0.012, 0.012, 0.05, 6, { rot: [Math.PI / 2, 0, 0], pos: [kx, -0.47, 0.04], albedo: 0.9, glow: 0.4 }));
        // 놋쇠 열쇠(고리 + 몸 + 이) + 밝은 꼬리표
        var kg = H.group({ pos: [kx, -0.47, 0.05] });
        kg.add(H.box(0.036, 0.036, 0.008, { pos: [0, -0.03, 0], albedo: 0.9, glow: 0.45, emissive: 0.2 }));
        kg.add(H.box(0.012, 0.07, 0.008, { pos: [0, -0.08, 0], albedo: 0.9, glow: 0.45, emissive: 0.2 }));
        kg.add(H.box(0.02, 0.012, 0.008, { pos: [0.014, -0.105, 0], albedo: 0.9, glow: 0.45, emissive: 0.2 }));
        kg.add(H.box(0.06, 0.08, 0.006, { pos: [0, -0.17, 0], albedo: 1.2, unlit: true }));
        housing.add(kg); keys.push(kg);
      }
      S.add(housing);
      // 현관 위 작은 등: 첫 화면의 그 문임을 알아보게(문틈 빛 + 위에서 비춤)
      S.add(H.box(0.3, 0.1, 0.12, { pos: [-3.15, 2.42, OPEN.z + 0.08], albedo: 1, glow: 0.7, emissive: 0.9 }));
      S.light({ pos: [-3.15, 2.3, OPEN.z + 0.7], intensity: 1.1, range: 2.6, accent: 0.25, color: [1, 0.88, 0.65] });
      var sf = H.game.getFlag('counterSeen'), seen = sf == null ? 9 : Number(sf), rem = H.hotel.remaining();   // 0도 본 값(|| 9이면 손님 0일 때마다 9→0이 다시 넘어감)
      counterVal = seen; counterCanvas(seen, seen, 0); setKeys(seen);
      housing.data.pending = seen !== rem ? rem : null;
      S.light({ pos: [-2.5, 2.8, OPEN.z + 1.3], intensity: 1.0, range: 3.6, accent: 0.05, color: [1, 0.92, 0.8] });

      setHall(!ctx.first);
      H.camera.set({ pos: CAM.slice(), target: TGT.slice(), fov: 56, parallax: 0.05 });
    },
    enter: function (ctx) {
      var st = H.hotel.state();
      if (ctx.from === 'home' || ctx.first) {
        H.after(0.25, function () { H.sfx('slam', { pan: -0.5 }); if (!exitTo()) H.door.rattle(entrance); });
      }
      if (ctx.first) {
        var unlock = H.input.lock();
        H.after(1.1, function () {
          H.folk.hop(okay);
          return say([
            '어서 오세요, 호텔 로컬호스트입니다.',
            '…아, 죄송합니다. 오늘로 영업이 끝났습니다.',
            { text: '손님이 모두 나가셔야 저 문도 열려요.', onShow: function () { H.door.rattle(entrance); H.sfx('thud', { pan: -0.6 }); } },
            { text: '객실은 저쪽 복도입니다. 막히시면 종을 울려 주세요.', onShow: function () {
              leanToHall();
              H.after(0.35, function () { setHall(true); H.sfx('click', { pan: 0.6 }); }, { group: 'room' });
              H.after(0.9, function () { if (H.ui.wiggleBell) H.ui.wiggleBell(); H.sfx('bell', { f: 1320, pan: 0.8 }); }, { group: 'room' });
            } }
          ]);
        }).then(function () { unlock(); idleT = 0; });
      } else {
        idleT = H.hotel.remaining() > 0 ? 0 : -1;
        if (H.hotel.remaining() === 1 && !st.flags.saidOneLeft) {
          H.game.setFlag('saidOneLeft', true);
          H.after(0.6, function () { H.folk.hop(okay); return say(['한 분이 남았는데… 아무리 봐도 찾을 수가 없네요.']); });
        }
      }
      // 계수기 넘김(손님이 나간 뒤 처음 로비에 오면)
      if (housing.data.pending != null) {
        H.after(ctx.first ? 1.0 : 0.9, function () {
          if (housing.data.pending == null) return;
          var to = housing.data.pending; housing.data.pending = null;
          H.sfx('flap', { pan: -0.4 });
          hangKeys(counterVal, to);
          H.anim(0.6, function (k) { counterCanvas(counterVal, to, k); }, { ease: 'in', group: 'room' }).then(function () { counterVal = to; H.game.setFlag('counterSeen', to); });
        }, { group: 'room' });
      }
      // 아무것도 안 누르고 있으면 복도 불이 한 번 더 깜빡인다
      offDown = function () { if (idleT >= 0) idleT = 0; };
      window.addEventListener('pointerdown', offDown, true);
      window.addEventListener('keydown', offDown, true);
      this._bump = H.on('bumpEntrance', bump);
    },
    update: function (dt, t) {
      var c = H.camera;
      // 가로 시야를 고정한다(넓은 화면·4:3 모두 현관부터 복도 입구까지)
      var fov = 2 * Math.atan(HFOV / Math.max(0.3, c.aspect)) * 180 / Math.PI;
      c.fov = H.clamp(fov, 38, 78);
      if (!leaving) { c.pos = CAM.slice(); c.target = TGT.slice(); }
      if (okay) { H.folk.look(okay, lean > 0.05 ? 1 : H.clamp(H.input.nx * 0.8, -1, 1)); okay.rot[2] = -lean * 0.22; }
      if (idleT >= 0 && !talking && !H.say.busy() && !leaving) {
        idleT += dt;
        if (idleT > 6 && !flickered) { flickered = true; flickerHall(); }
      }
    },
    leave: function () {
      if (closeReceipt) { closeReceipt(); closeReceipt = null; }
      if (this._bump) this._bump();
      if (offDown) { window.removeEventListener('pointerdown', offDown, true); window.removeEventListener('keydown', offDown, true); offDown = null; }
    }
  });

  // 복도로 걸어 들어간다
  function goHall() {
    if (leaving) return;
    leaving = true;
    var unlock = H.input.lock();
    var cx = (OPEN.x0 + OPEN.x1) / 2;
    H.sfx('step', { pan: 0.4 }); H.sfx('step', { pan: 0.6, delay: 0.3 }); H.sfx('step', { pan: 0.7, delay: 0.6 });
    var p0 = H.camera.pos.slice(), t0 = H.camera.target.slice();
    H.anim(0.85, function (k) {
      H.camera.pos = H.v3.lerp(p0, [cx - 0.3, 1.58, OPEN.z + 1.2], k);
      H.camera.target = H.v3.lerp(t0, [cx, 1.4, OPEN.z - 4], k);
    }, { ease: 'in', group: 'room' }).then(function () { unlock(); H.go('hall'); });
  }
  H.lobby = { goHall: goHall, leaveHotel: function () { leaveHotel(); } };

  // 손님이 다 나가면(남은 0, 404 뒤) 현관이 열린다: 지배인 인사(처음 한 번) → 문을 당겨 열고 → 걸어 나가면 첫 화면(처음이면 엔딩)
  function exitTo() { var st = H.hotel.state(); return st ? H.progress.leaveRoute(st, 'lobby') : null; }
  function leaveHotel() {
    var to = exitTo();
    if (leaving || talking || !to) return;
    leaving = true;
    var unlock = H.input.lock(), quick = H.prefs.reduceMotion;
    var ex = entrance.pos[0], ez = entrance.pos[2];
    function openDoor() {
      if (outside) outside.visible = true;
      H.door.turnKnob(entrance, 0.25);
      H.after(0.3, function () { H.door.open(entrance, -1.25, quick ? 0.6 : 1.3); });
    }
    // 현관 쪽으로 돌아본다(두어 걸음 다가가며): 열린 문과 바깥 밤이 화면 가운데쯤. 사용자 결정(2026-12-16)
    var p0 = H.camera.pos.slice(), t0 = H.camera.target.slice();
    H.sfx('step', { pan: -0.3 });
    H.anim(quick ? 0.15 : 0.8, function (k) {
      H.camera.pos = H.v3.lerp(p0, [-1.2, 1.6, 0.6], k);
      H.camera.target = H.v3.lerp(t0, [ex, 1.15, ez], k);
    }, { ease: 'inOut', group: 'room' }).then(function () {
      if (!H.hotel.state().flags.saidBye) {
        H.game.setFlag('saidBye', true);
        H.folk.hop(okay);
        // 사용자 확정(2026-12-16)
        return say([{ text: '약속대로 열렸습니다. 살펴 가십시오.', onShow: openDoor }]);
      }
      openDoor();
      return H.after(quick ? 0.7 : 1.4, function () {});
    }).then(function () {
      var p1 = H.camera.pos.slice(), t1 = H.camera.target.slice();
      H.sfx('step', { pan: -0.4 }); H.sfx('step', { pan: -0.6, delay: 0.3 }); H.sfx('step', { pan: -0.7, delay: 0.6 });
      return H.anim(quick ? 0.3 : 1.0, function (k) {
        H.camera.pos = H.v3.lerp(p1, [ex + 0.1, 1.5, OPEN.z + 0.8], k);
        H.camera.target = H.v3.lerp(t1, [ex, 1.35, OPEN.z - 4], k);
      }, { ease: 'in', group: 'room' });
    }).then(function () {
      unlock();
      // 엔딩을 아직 안 봤으면 첫 화면 문 앞에서 엔딩(home.js runFinale), 본 뒤면 그냥 첫 화면
      H.go(to, H.progress.endingDue(H.hotel.state()) ? { finale: true } : {});
    });
  }
  // 첫 화면 기록까지 뒤로 갔을 때: 닫힌 현관에 쿵
  function bump() {
    if (exitTo()) { H.after(0.3, function () { if (H.nav.id === 'lobby') leaveHotel(); }); return; }   // 엔진이 앞으로 되돌린 뒤에 나간다
    H.after(0.2, function () {
      H.sfx('thud', { pan: -0.6 }); H.door.rattle(entrance);
      var c0 = CAM.slice();
      H.anim(0.3, function (k, r) { CAM[0] = c0[0] - Math.sin(r * Math.PI) * 0.18; CAM[2] = c0[2] - Math.sin(r * Math.PI) * 0.12; }, { ease: 'linear', group: 'room' }).then(function () { CAM[0] = c0[0]; CAM[2] = c0[2]; });
      if (!H.hotel.state().flags.saidNoExit) { H.game.setFlag('saidNoExit', true); H.after(0.6, function () { say(['아직은 나가실 수 없습니다.']); }); }
    });
  }
})();
