// 첫 화면: 어두운 곳에 문 하나. 문을 누르면 열리고 로비로 들어간다.
// 매개변수(엔딩 뒤 모습, 쪽지)는 H.rooms.home.options 또는 진행 상태에서 정한다.
(function () {
  'use strict';
  var hoverK = 0, hoverV = 0, rims = [], door, dust = [], floorGlow, inLight, shadowT = 6, shadowX = -1, leakTex, opening = false, t0 = 0, noteText = null, opts;
  var NOTE_TILT = 0.75, noteFlap = -1;   // 쪽지 기울기(라디안, 뒤쪽 끝이 들림)·다음 팔랑까지 남은 초
  var sign = null, signLight = null, lampLight = null, finale = false;   // 문 위 간판(엔딩부터)·처음 엔딩 연출 중

  // 쪽지: 주소의 ?note= (60자, 글자로만 표시)
  function readNote() {
    if (H.hooks.homeNote) { try { return H.hooks.homeNote(); } catch (e) { return null; } }
    try {
      var q = new URLSearchParams(location.search).get('note');
      return q ? String(q).slice(0, 60) : null;
    } catch (e) { return null; }
  }
  function options() {
    var room = H.rooms.home;
    if (room.options) return room.options;
    var st = H.hotel && H.hotel.state();
    var done = !!(st && st.finishedAt);
    return { ended: done, visitors: done ? (st.flags.visitors || 1) : null, note: readNote() };
  }
  // 터치 기기(휴대폰·태블릿)에서만 첫 화면 아래에 모니터 그림 + 'PC 권장'(2026-12-16 사용자 결정: 퍼즐 상당수가 PC 브라우저 기능이라 모바일은 불편).
  // 화면에 띄우는 글은 이 두 단어뿐. PC에서는 안 보인다
  var pcNote = null;
  function showPcNote() {
    if (pcNote || !(window.matchMedia && matchMedia('(pointer: coarse)').matches)) return;
    pcNote = H.el('div', 'pc-note', document.getElementById('ui'));
    pcNote.innerHTML = '<svg viewBox="0 0 12 11" shape-rendering="crispEdges" fill="currentColor" aria-hidden="true">' +
      '<rect x="0" y="0" width="12" height="1"/><rect x="0" y="7" width="12" height="1"/><rect x="0" y="0" width="1" height="8"/><rect x="11" y="0" width="1" height="8"/>' +
      '<rect x="5" y="8" width="2" height="2"/><rect x="3" y="10" width="6" height="1"/></svg><span>PC 권장</span>';
  }
  function dayKey(t) { var d = new Date(t); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); }   // r404.js와 같은 꼴

  // 문 위 간판: 게임 제목 'Hotel Localhost'. 처음 엔딩에서 "찾아주셔서 감사합니다."와 함께 불이 들어오고, 그 뒤 첫 화면에 늘 켜져 있다(2026-12-16 사용자 결정)
  var SIGN_TXT = 'Hotel Localhost';
  function makeSign(on) {
    var mc = H.canvas(1, 1).getContext('2d'), tw = Math.ceil(H.measure(mc, SIGN_TXT, 12));
    var w = tw + 10, h = 18;
    var g = H.group({ name: 'titleSign', pos: [0, H.door.H + 0.64, 0.12] });   // 전등 바로 위. 카메라를 조금 올려 화면 위 끝에서 50도트쯤 아래
    g.add(H.box(w * 0.012 + 0.08, h * 0.012 + 0.06, 0.05, { pos: [0, 0, -0.03], albedo: 0.16 }));
    var face = H.canvasPlane(w, h, function () {}, { name: 'titleFace', scale: 0.012, pos: [0, 0, 0.0], albedo: 1, unlit: true, outline: false });
    face.noPick = true; g.add(face);
    face.mat.fullContrast = true;   // 게임 제목은 "화면 부드럽게"(잉크 올림·종이 어둡게)와 관계없이 원래 잉크·종이색으로 또렷하게(2026-12-16 사용자 의견)
    g.data.set = function (k) {   // k: 0 꺼짐 ~ 1 켜짐
      face.redraw(function (c) {
        c.fillStyle = '#0c0c0c'; c.fillRect(0, 0, w, h);
        var v = Math.round(30 + k * 225), col = 'rgb(' + v + ',' + v + ',' + v + ')';
        c.fillStyle = col; c.fillRect(1, 1, w - 2, 1); c.fillRect(1, h - 2, w - 2, 1); c.fillRect(1, 1, 1, h - 2); c.fillRect(w - 2, 1, 1, h - 2);
        H.text(c, SIGN_TXT, w / 2, 3, { color: col, align: 'center' });
      });
      face.mat.glow = k * 0.3; face.mat.albedo = 1 + k * 0.9;   // 첫 화면 안개(fog) 속에서도 또렷하게(번짐은 적게)
      if (signLight) signLight.intensity = k * 0.7;
    };
    g.data.set(on ? 1 : 0);
    return g;
  }

  function boardTex() {
    return H.pattern(64, 64, function (c, w, h) {
      c.fillStyle = '#fff'; c.fillRect(0, 0, w, h); c.fillStyle = '#aaa';
      for (var y = 0; y < h; y += 8) c.fillRect(0, y, w, 1);
      var r = H.rng(9); for (y = 0; y < h; y += 8) c.fillRect(Math.floor(r() * w), y, 1, 8);
    });
  }

  // 문 윤곽: 부품 앞면 가장자리에 1픽셀 굵기 선을 붙여 어둠 속에서도 또렷하게 한다(평소 종이색, 올리면 강조색)
  var RIM = 0.012;
  function rimRect(parent, x0, y0, x1, y1, z) {
    var w = RIM;
    var n = H.extrude([[x0, y0], [x1, y0], [x1, y1], [x0, y1]], 0.002, { name: 'rim', pos: [0, 0, z], albedo: 2.2, unlit: true, outline: false, castShadow: false,
      holes: [[[x0 + w, y0 + w], [x0 + w, y1 - w], [x1 - w, y1 - w], [x1 - w, y0 + w]]] });
    n.noPick = true; parent.add(n); rims.push(n); return n;
  }
  function rimBox(node) {
    if (!node || !node.geo) return;
    var a = node.geo.min, b = node.geo.max;
    rimRect(node, a[0], a[1], b[0], b[1], b[2] + 0.0015);
  }
  function rimRing(parent, r0, r1, z) {
    var n = H.extrude(H.geo.circle(r1, 20), 0.002, { name: 'rim', pos: [0, 0, z], albedo: 2.2, unlit: true, outline: false, castShadow: false, holes: [H.geo.circle(r0, 20)] });
    n.noPick = true; parent.add(n); rims.push(n);
  }
  function outlineDoor(d) {
    var P = d.data.parts;
    if (P.frame) P.frame.children.forEach(rimBox);
    if (P.panel) {
      var leaf = P.panel.data.leaf, x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9, zf = 0;
      leaf.children.forEach(function (c) {
        if (!c.geo) return;
        if (/^plank/.test(c.name)) {
          x0 = Math.min(x0, c.pos[0] + c.geo.min[0]); x1 = Math.max(x1, c.pos[0] + c.geo.max[0]);
          y0 = Math.min(y0, c.pos[1] + c.geo.min[1]); y1 = Math.max(y1, c.pos[1] + c.geo.max[1]); zf = c.pos[2] + c.geo.max[2];
        } else rimBox(c);   // 가로대·빗장대·경첩
      });
      rimRect(leaf, x0, y0, x1, y1, zf + 0.0015);
    }
    if (P.plate) P.plate.children.forEach(function (c) { if (c.geo && c.geo.max[2] - c.geo.min[2] > 0.005) rimBox(c); });   // 문패·방문자 수 판
    if (P.lock) rimBox(P.lock.children[0]);
    if (P.bell) rimBox(P.bell.children[0]);
    if (P.knob) rimRing(P.knob, 0.033, 0.045, 0.0135);
    // 나뭇결은 옅게: 윤곽을 흐리지 않을 만큼만
    var wt = H.door.woodTexture();
    var soft = H.tex(H.canvas(wt.canvas.width, wt.canvas.height, function (c, w, h) {
      c.fillStyle = '#fff'; c.fillRect(0, 0, w, h); c.globalAlpha = 0.4; c.drawImage(wt.canvas, 0, 0);
    }));
    d.walk(function (n) { if (n.mat && n.mat.map === wt) n.mat.map = soft; });
  }
  function setRims(glow, show) { rims.forEach(function (r) { r.visible = show; r.mat.glow = glow; }); }

  H.room({
    id: 'home',
    noUI: true,
    cursor: 'default',
    palette: { ink: '#0b0b0e', paper: '#d9d2c0', accent: '#ffd98a' },
    build: function (ctx) {
      var S = H.scene;
      opts = options();
      opening = false; t0 = 0; dust = []; rims = []; sign = null; signLight = null; lampLight = null;
      // 처음 엔딩: 로비 현관을 걸어 나와 돌아본 바깥 = 첫 화면 문(404호에서 단 그 문). 문은 막 나온 채 열려 있다
      var st0 = H.hotel && H.hotel.state();
      finale = !!(ctx.opts && ctx.opts.finale && st0 && H.progress.endingDue(st0));
      S.ambient = 0.035; S.fog = 0.18; S.look = { exposure: 1.15, gamma: 1.05, ao: 0.8, darkEdge: 0.6, bg: 0 };
      S.lamp = { on: false, intensity: 0, range: 3, color: [1, 0.9, 0.75], accent: 0, offset: 0.9, follow: 7 };
      S.lampPos = [0.4, 1.2, 1.6];
      // 마우스 등불 = 그림자 드리우는 빛
      S.shadow = { pos: [0.4, 1.2, 1.6], target: [0, 1, 0], fov: 95, range: 4.4, intensity: 1.45, color: [1, 0.92, 0.8], accent: 0.04 };

      // 벽(문 자리만 뚫림)과 바닥. 어둠 속에 문 하나만 보이도록 벽은 한 덩어리(이음선 없음), 바닥은 외곽선 없이
      var ow = H.door.W / 2 + 0.13, top = H.door.H + 0.18;
      S.add(H.extrude([[-4.5, 0], [-ow, 0], [-ow, top], [ow, top], [ow, 0], [4.5, 0], [4.5, 3.6], [-4.5, 3.6]], 0.2, { name: 'wall', pos: [0, 0, -0.12], albedo: 0.42 }));
      var fl = H.plane(9, 6, { up: true, name: 'floor', pos: [0, 0, 2.6], albedo: 0.4, repeat: [6.75, 4.5], outline: false }); fl.mat.map = boardTex(); S.add(fl);
      // 문 안쪽(열면 보이는 따뜻한 복도 느낌)
      S.add(H.box(1.3, 0.05, 2.4, { name: 'inFloor', pos: [0, -0.02, -1.4], albedo: 0.6 }));
      S.add(H.box(0.05, 2.4, 2.4, { pos: [-0.66, 1.2, -1.4], albedo: 0.5 }));
      S.add(H.box(0.05, 2.4, 2.4, { pos: [0.66, 1.2, -1.4], albedo: 0.5 }));

      door = H.door.build({
        name: 'door', label: '문', leak: 0.55, lampOn: opts.ended, note: finale ? null : opts.note,
        plateText: opts.ended || finale ? ['공사중'] : [''], visitors: opts.ended ? opts.visitors : finale ? 0 : null,
        // 엔딩 뒤 문패: 첫 화면은 안개(fog 0.18, 3.3m에서 약 0.55배)가 짙어 빛 없는 글자판도 회색이 되어 디더 점에 획이 섞였다 →
        // 글자판을 더 밝게(바탕이 종이색 그대로). 처음 엔딩 감사 장면(finale)은 그대로
        plateAlbedo: opts.ended && !finale ? 1.25 : undefined,
        onClick: function () { open(); },
        onHover: function (on) {
          hoverK = on ? 1 : 0;
          var k = door.data.parts.knob;
          if (on && k && !opening) H.anim(0.35, function (e, r) { k.rot[2] = -Math.sin(r * Math.PI) * 0.25; }, { ease: 'linear', group: 'room' });
        }
      });
      door.pickable = true;
      S.add(door);
      // 엔딩 뒤 문패: 3.3m 떨어진 첫 화면에서 글자판 텍셀(0.007m)이 화면 도트(약 0.0084m, 640x360)보다 작아 획이 빠졌다 →
      // 문패(아래 방문자 수 포함)를 1.3배로(텍셀 ≈ 도트 1.1개). 처음 엔딩 감사 장면은 그대로
      if (opts.ended && !finale && door.data.parts.plate) door.data.parts.plate.scl = [1.3, 1.3, 1.3];
      outlineDoor(door);
      // 쪽지는 따로 누른다
      var note = door.data.parts.note;
      if (note) {
        noteText = opts.note; note.pickable = true; note.label = '쪽지'; note.onClick = showNote;
        // 2026-12-16 평가 3회차: 어두운 바닥에 납작하게 누운 흰 판이 디더에 묻혀 "쪽지가 없다"고 봄 →
        // 조금 키워 문 밑에서 비스듬히 세우고(카메라 쪽을 보게), 빛 없이 밝은 종이 + 어두운 접힌 줄. 문틈 바람에 가끔 팔랑인다
        note.scl = [1.25, 1.25, 1.25];
        note.rot = [NOTE_TILT, 0.2, 0];
        note.pos = [0.2, 0.0875 * 1.25 * Math.sin(NOTE_TILT) + 0.006, 0.12];
        if (note.children[0]) note.children[0].set({ albedo: 1.5, unlit: true });
        if (note.children[1]) note.children[1].set({ albedo: 0.2, unlit: true });
        noteFlap = 2.2;
      } else noteFlap = -1;
      // 문틈 바닥에 번지는 빛
      floorGlow = S.light({ pos: [0, 0.04, 0.12], intensity: 0.5, range: 0.75, accent: 1.4, color: [1, 0.85, 0.55] });
      inLight = S.light({ pos: [0, 1.3, -1.2], intensity: 0, range: 4.5, accent: 0.6, color: [1, 0.85, 0.6] });
      if (opts.ended || finale) lampLight = S.light({ pos: [0, H.door.H + 0.3, 0.35], intensity: finale ? 0 : 0.9, range: 2.6, accent: 0.5, color: [1, 0.9, 0.7] });
      if (opts.ended || finale) {
        signLight = S.light({ pos: [0, H.door.H + 0.64, 0.6], intensity: 0, range: 2.2, accent: 0.5, color: [1, 0.9, 0.7] });
        sign = makeSign(opts.ended); S.add(sign);
      }
      if (finale) {
        door.data.parts.panel.rot[1] = 0.95; door.data.setLeak(1);
        door.data.inside.mat.glow = 1; door.data.inside.mat.albedo = 1; inLight.intensity = 2.2;
      }
      // 문 아래 빛판에 그림자 무늬를 넣는다
      var leakB = door.find('leakB');
      leakTex = H.tex(H.canvas(48, 1, function (c) { c.fillStyle = '#fff'; c.fillRect(0, 0, 48, 1); }));
      leakB.mat.map = leakTex; leakB.mat.mapGlow = true;
      // 먼지
      var r = H.rng(31);
      for (var i = 0; i < 34; i++) {
        var d = H.box(0.012, 0.012, 0.012, { name: 'dust', albedo: 1, emissive: 0.25, outline: false, castShadow: false, pos: [(r() - 0.5) * 1.6, r() * 1.6, 0.15 + r() * 1.1] });
        d.data.v = [(r() - 0.5) * 0.03, (r() - 0.5) * 0.02, (r() - 0.5) * 0.02]; d.data.ph = r() * 10;
        d.noPick = true; dust.push(d); S.add(d);
      }
      // 간판이 있으면 조금 올려다본다(간판까지 화면 안)
      H.camera.set({ pos: [0, 1.3, 3.3], target: [0, sign ? 1.45 : 1.2, 0], fov: 50, parallax: 0.14 });
    },
    enter: function () {
      showPcNote();
      if (finale) { runFinale(); return; }
      // 처음에는 문 쪽으로 천천히 다가간다
      if (!H.prefs.reduceMotion) { H.camera.pos = [0, 1.3, 3.7]; H.tween(H.camera.pos, { 2: 3.3 }, 2.4, { ease: 'out', group: 'room' }); }
    },
    update: function (dt, t) {
      var S = H.scene; t0 += dt;
      // 등불(그림자 빛)이 마우스를 따라간다
      var lp = S.lampPos;
      S.shadow.pos = [lp[0], lp[1], Math.max(lp[2], 0.5)];
      var tg = H.input.hit ? H.input.hit.point : [0, 1, 0];
      S.shadow.target = H.v3.lerp(S.shadow.target, tg, Math.min(1, dt * 6));
      if (!H.input.inside && !opening) {
        // 마우스가 없으면 등불이 문 앞에서 천천히 흔들린다
        var idle = [Math.sin(t * 0.4) * 0.5, 1.15 + Math.sin(t * 0.7) * 0.15, 1.5];
        S.lampPos = H.v3.lerp(S.lampPos, idle, Math.min(1, dt * 1.5));
      }
      // 문틈 빛 일렁임
      if (!opening && !finale) {
        hoverV += (hoverK - hoverV) * Math.min(1, dt * 6);
        var fl = 0.5 + Math.sin(t * 2.1) * 0.04 + Math.sin(t * 5.3) * 0.02 + hoverV * 0.35;
        door.data.setLeak(fl);
        setRims(hoverV * 2, true);
        floorGlow.intensity = 0.45 + Math.sin(t * 2.1) * 0.05 + hoverV * 0.45;
      }
      // 가끔 안에서 누가 지나간다(문틈 빛이 가려짐)
      shadowT -= dt;
      if (shadowT <= 0 && shadowX < -0.5) { shadowX = 0; shadowT = 7 + Math.random() * 9; }
      var c = leakTex.canvas.getContext('2d');
      c.fillStyle = '#fff'; c.fillRect(0, 0, 48, 1);
      if (shadowX >= 0) {
        shadowX += dt * 0.45;
        var x = shadowX * 70 - 11;
        c.fillStyle = '#000'; c.fillRect(Math.round(x), 0, 4, 1); c.fillRect(Math.round(x + 7 + Math.sin(shadowX * 30) * 1), 0, 4, 1);
        c.fillStyle = '#777'; c.fillRect(Math.round(x - 2), 0, 2, 1); c.fillRect(Math.round(x + 11), 0, 2, 1);
        floorGlow.intensity *= 0.7;
        if (shadowX > 1) shadowX = -1;
      }
      leakTex.dirty = true;
      // 쪽지가 문틈 바람에 가끔 팔랑(움직임으로 눈이 가게)
      if (noteFlap >= 0 && !opening && !H.prefs.reduceMotion) {
        noteFlap -= dt;
        if (noteFlap <= 0) {
          noteFlap = 3 + Math.random() * 2.5;
          var nt = door.data.parts.note;
          if (nt) H.wobble(nt, 'rot', 0, 0.7, function (r) { return Math.sin(r * Math.PI * 4) * 0.18 * (1 - r); });
        }
      }
      // 먼지 떠다니기. 문틈·등불 가까이에서만 반짝
      dust.forEach(function (d) {
        var v = d.data.v, p = d.pos;
        p[0] += (v[0] + Math.sin(t * 0.3 + d.data.ph) * 0.01) * dt; p[1] += (v[1] + Math.sin(t * 0.5 + d.data.ph) * 0.006) * dt; p[2] += v[2] * dt;
        if (p[1] < 0.02) p[1] = 1.6; if (p[1] > 1.7) p[1] = 0.03;
        if (Math.abs(p[0]) > 0.9) v[0] *= -1; if (p[2] < 0.12 || p[2] > 1.4) v[2] *= -1;
        var dl = H.v3.dist(p, S.lampPos), gap = Math.max(0, 1 - Math.hypot(p[0] * 0.8, p[1] * 2.4, p[2] - 0.15));
        d.mat.emissive = Math.max(0, 1.4 - dl * 1.6) + gap * 0.8;
        d.mat.glow = gap * 0.9;
      });
    },
    leave: function () { opening = false; finale = false; if (pcNote) { pcNote.remove(); pcNote = null; } }
  });

  function showNote() {
    H.sfx('paper');
    var cv = H.canvas(160, 64, function (c, w, h) {
      c.fillStyle = '#efe6cf'; c.fillRect(0, 0, w, h); c.fillStyle = '#d8ccae'; c.fillRect(0, h / 2, w, 1);
      var s = String(noteText || ''), lines = [], cur = '';
      for (var i = 0; i < s.length; i++) { cur += s[i]; if (H.measure(c, cur, 12) > w - 16) { lines.push(cur.slice(0, -1)); cur = s[i]; } }
      lines.push(cur);
      lines.slice(0, 4).forEach(function (l, i) { H.text(c, l, 8, 6 + i * 14, { color: '#2a2018' }); });
    });
    H.ui.sheet(cv, { width: 60, label: '쪽지' });
  }

  // 처음 엔딩(2026-12-16 사용자 결정): 문이 천천히 닫힘 → 쾅 → 전등 → 방문자 수 0→1 → "찾아주셔서 감사합니다."와 함께 간판 불
  // → 엔딩(커서 손님들이 밤하늘로 → 영수증). 예전에는 404호 안에서 하던 것(r404.js finale)
  function runFinale() {
    var unlock = H.input.lock(), S = H.scene;
    S.look.exposure = 1.25;
    H.sfx('creak', { dur: 2.4, delay: 0.6 });
    H.anim(2.6, function (k) {
      door.data.parts.panel.rot[1] = 0.95 * (1 - k);
      door.data.setLeak(1 - k * 0.45); door.data.inside.mat.glow = 1 - k; door.data.inside.mat.albedo = 1 - k;
      inLight.intensity = 2.2 * (1 - k); S.look.exposure = 1.25 - k * 0.1;
    }, { ease: 'inOut', delay: 0.6, group: 'room' }).then(function () {
      H.sfx('slam'); return H.after(0.9, function () {});
    }).then(function () {
      // 전등이 깜빡이며 켜진다
      var lamp = door.data.parts.lamp;
      [1, 0, 1, 0, 1].forEach(function (v, i) { H.after(0.12 * i, function () { if (!finale) return; H.door.setLamp(lamp, !!v); if (lampLight) lampLight.intensity = v ? 0.9 : 0; if (v) H.sfx('click'); }); });
      return H.after(1.2, function () {});
    }).then(function () {
      // 방문자 수 0 → 1
      var vp = door.find('visitors'), cv = vp && vp.mat.map && vp.mat.map.canvas;
      H.sfx('flap');
      return H.anim(0.6, function (k) {
        if (!cv) return; var c = cv.getContext('2d');
        c.fillStyle = '#fff'; c.fillRect(0, 0, cv.width, cv.height);
        H.drawFlap(c, 1, 1, cv.width - 2, cv.height - 2, 0, 1, k, { ink: '#111', paper: '#fff' });
        vp.mat.map.dirty = true;
      }, { ease: 'in', group: 'room' });
    }).then(function () {
      H.setPalette({ ink: '#000000', paper: '#ffffff', accent: '#ff3333', mode: 'web216' }, 1.4);
      return H.after(1.0, function () {});
    }).then(function () {
      unlock();
      return H.say({ who: '공사중', text: '찾아주셔서 감사합니다.', onShow: function () {
        // 이 순간 문 위 간판에 불이 들어온다(지직 깜빡 → 켜짐)
        if (!sign) return;
        H.sfx('click'); H.sfx('static', { dur: 0.5 });
        [0.6, 0, 0.9, 0.2, 1].forEach(function (v, i) { H.after(0.09 * i, function () { if (sign) sign.data.set(v); }); });
      } });
    }).then(function () {
      if (H.nav.id !== 'home') return;
      var lk = H.input.lock();
      var s = H.progress.finish(H.hotel.state(), Date.now());
      s = H.progress.setFlag(s, 'visitors', 1);
      s = H.progress.setFlag(s, 'visit404', { total: 1, today: 1, day: dayKey(Date.now()) });
      H.hotel.set(s);
      lk();
      return H.go('ending', { first: true });
    });
  }

  function open() {
    if (opening || finale) return;
    opening = true;
    var unlock = H.input.lock();
    var S = H.scene, cam = H.camera;
    var st = H.hotel && H.hotel.state();
    // 손님이 다 나간 뒤(엔딩 전·뒤): 손님이 다 떠난 로비로(2026-12-16 사용자 결정. 404호는 복도 빈 벽 자리로 찾아가야 "또 찾아 주셨네요.")
    var after = st && H.progress.leaveRoute(st, 'home');
    if (after) H.nav.target = after;
    setRims(0, false);
    H.door.turnKnob(door, 0.3);
    H.after(0.45, function () {
      H.door.open(door, 0.95, 2.0);
      // 빛이 쏟아진다
      H.anim(2.0, function (k) {
        door.data.setLeak(0.6 + k * 0.4);
        door.data.inside.mat.glow = k; door.data.inside.mat.albedo = k;
        inLight.intensity = k * 2.2; floorGlow.intensity = 0.5 + k * 1.5; floorGlow.range = 0.75 + k * 2.5;
        S.look.exposure = 1.15 + k * 0.25;
      }, { ease: 'in', keep: true });
    });
    // 카메라가 문 안으로
    var p0 = cam.pos.slice(), t0p = cam.target.slice();
    H.anim(2.6, function (k) {
      var e = H.ease.inOut(k);
      cam.pos = [p0[0] + (0.0 - p0[0]) * e, p0[1] + (1.25 - p0[1]) * e, p0[2] + (-0.7 - p0[2]) * e];
      cam.target = [t0p[0] * (1 - e), 1.1 + 0.1 * e, -3 * e];
      cam.fov = 50 + e * 14;
    }, { ease: 'linear', delay: 1.3, keep: true }).then(function () {
      return H.anim(0.45, function (k) { H.flash = k; }, { ease: 'linear', keep: true });
    }).then(function () {
      unlock();
      return H.enterGame({ instant: true });
    }).then(function () {
      H.anim(0.9, function (k) { H.flash = 1 - k; }, { ease: 'out', keep: true });
    });
  }
})();
