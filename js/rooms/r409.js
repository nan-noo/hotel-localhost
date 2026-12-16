// 409호 복사본 — 복사·붙여넣기(Ctrl/⌘+C, V). 좌우가 똑같은 방. 무엇이든 골라 복사하면 마우스 자리에서 복제품이 떨어진다.
// 옷장 두 문의 손잡이 구멍에 손잡이 둘을 꽂으면 열린다. 복제품 더미는 저장하지 않는다(꽂은 손잡이는 저장).
(function () {
  'use strict';
  var L = H.logic.r409;
  var ID = '409';
  var BOUNDS = { min: [-1.96, 0, -1.97], max: [1.96, 2.58, -0.12] };   // 앞쪽은 화면 아래로 빠지지 않게 막는다
  var CAM = { pos: [0, 1.5, 1.3], target: [0, 0.82, -1.4] };
  var CAM_IN = { pos: [0, 1.38, 0.95], target: [0, 0.78, -1.7] };
  var HOLE_Y = 1.02, WARD_Z = -1.69;

  var world, rctx = null, nodes = {}, objs = [], selected = null, clip = null, nextId = 1, hovered = null;
  var ta, tagEl, tagCv, antsEl, styleEl, edgeBtn, offs = [], ghostEls = [];
  var holeNodes = [], plugNodes = [], wardrobe, guest, guest2, orphanTag, stamp = null, busy = false, camK = 0, camGoal = 0;
  var lastCopyKey = 0, pasteHandled = 0, flashT = {}, tagFlash = null, dragInfo = null, pasted = [];
  var tex = {};

  // ---------- 소리 ----------
  H.audio.define('snap409', function (t, o, k) {
    k.noise(t, 0.001, 0.35, 0.03, { f: 2200, q: 2 }, { rev: 0.3 });
    k.noise(t + 0.045, 0.001, 0.22, 0.04, { f: 1500, q: 2 }, { rev: 0.4 });
    k.tone('sine', 1180, t, 0.001, 0.06, 0.06, { rev: 0.4 });
  });
  H.audio.define('paste409', function (t, o, k) {
    k.tone('sine', 520, t, 0.003, 0.16, 0.12, { to: 900, pan: o.pan });
    k.noise(t, 0.02, 0.05, 0.12, { f: 700, to: 1500, q: 0.8 }, { pan: o.pan, rev: 0.6 });
  });
  H.audio.define('thud409', function (t, o, k) {
    var v = H.clamp(o.v || 0.5, 0.05, 1), f = o.f || 220;
    k.tone('sine', f, t, 0.002, 0.32 * v, 0.09 + 0.08 * v, { to: Math.max(105, f * 0.62), pan: o.pan, rev: 0.6 });
    k.noise(t, 0.001, 0.22 * v, 0.05, { type: 'lowpass', f: 500 + f * 2 }, { pan: o.pan, rev: 0.5 });
  });
  H.audio.define('plug409', function (t, o, k) {
    k.noise(t, 0.001, 0.4, 0.03, { f: 1400, q: 3 }, { rev: 0.4, pan: o.pan });
    k.tone('sine', 330, t, 0.002, 0.25, 0.12, { to: 220, pan: o.pan });
    k.tone('triangle', 660, t + 0.06, 0.003, 0.08, 0.25, { rev: 1, pan: o.pan });
  });
  H.audio.define('poof409', function (t, o, k) { k.noise(t, 0.005, 0.12, 0.18, { f: 900, to: 400, q: 0.7 }, { pan: o.pan, rev: 0.8 }); });
  H.audio.define('squeak409', function (t, o, k) {
    k.tone('triangle', 520, t, 0.01, 0.06, 0.14, { to: 640, pan: o.pan }); k.tone('triangle', 600, t + 0.16, 0.01, 0.05, 0.12, { to: 480, pan: o.pan });
  });

  // ---------- 텍스처 ----------
  function makeTex() {
    if (tex.floor) return;
    tex.floor = H.pattern(32, 32, function (c, w, h) {
      c.fillStyle = '#fff'; c.fillRect(0, 0, w, h); c.fillStyle = '#9a9a9a';
      for (var y = 0; y < h; y += 8) c.fillRect(0, y, w, 1);
      c.fillRect(7, 0, 1, 8); c.fillRect(23, 8, 1, 8); c.fillRect(15, 16, 1, 8); c.fillRect(31, 24, 1, 8);
    });
    tex.paper = H.pattern(32, 32, function (c, w, h) {
      c.fillStyle = '#fff'; c.fillRect(0, 0, w, h); c.fillStyle = '#c4c4c4';
      // 좌우 대칭 무늬
      for (var i = 0; i < 4; i++) { c.fillRect(8 - i, 8 + i, 1, 1); c.fillRect(8 + i, 8 + i, 1, 1); c.fillRect(24 - i, 24 - i, 1, 1); c.fillRect(24 + i, 24 - i, 1, 1); }
    });
    tex.blanket = H.pattern(32, 32, function (c, w, h) {
      c.fillStyle = '#ddd'; c.fillRect(0, 0, w, h); c.fillStyle = '#999';
      for (var x = 0; x < w; x += 8) c.fillRect(x, 0, 2, h);
      for (var y = 0; y < h; y += 8) c.fillRect(0, y, w, 2);
    });
    tex.picture = H.tex(H.canvas(24, 18, function (c, w, h) {
      // 똑같은 그림: 언덕 위 집 한 채
      c.fillStyle = '#ddd'; c.fillRect(0, 0, w, h); c.fillStyle = '#888'; c.fillRect(0, 12, w, 6);
      c.fillStyle = '#333'; c.fillRect(9, 7, 7, 6); c.fillRect(8, 6, 9, 1); c.fillRect(10, 5, 5, 1); c.fillRect(11, 4, 3, 1);
      c.fillStyle = '#ddd'; c.fillRect(12, 10, 2, 3); c.fillStyle = '#fff'; c.beginPath(); c.arc(19, 4, 2, 0, 7); c.fill();
    }));
    tex.rug = H.tex(H.canvas(48, 32, function (c, w, h) {
      c.fillStyle = '#777'; c.fillRect(0, 0, w, h); c.fillStyle = '#bbb'; c.fillRect(3, 3, w - 6, h - 6); c.fillStyle = '#777'; c.fillRect(6, 6, w - 12, h - 12);
      c.fillStyle = '#bbb'; c.fillRect(23, 6, 2, h - 12);
      for (var i = 0; i < 5; i++) { c.fillRect(12 - i, 16 - i, 1, 1); c.fillRect(12 - i, 16 + i, 1, 1); c.fillRect(35 + i, 16 - i, 1, 1); c.fillRect(35 + i, 16 + i, 1, 1); }
    }));
    // 꼬리표: 왼쪽이 뾰족하고 구멍이 뚫린 밝은 종이(글자는 올리면 뜨는 DOM 꼬리표가 맡는다).
    // 글줄 흉내 대신 '손잡이 하나 + 큰 더하기'(손잡이 - 복사본)를 그린다(2026-12-16 평가: 실제 크기에서 무엇인지 안 보임).
    // 텍셀 하나 ≈ 화면 도트 1.5개(배율 1, 1280x720). 기호는 둘만, 획 2텍셀, 기호 사이 3텍셀(디더에 섞여 한 덩어리가 되지 않게).
    // 뾰족한 끝은 투명 → 실루엣과 외곽선으로 보인다
    tex.tag = H.tex(H.canvas(24, 12, function (c, w, h) {
      c.fillStyle = '#fff';
      c.fillRect(3, 0, 21, 12); c.fillRect(2, 1, 1, 10); c.fillRect(1, 3, 1, 6); c.fillRect(0, 5, 1, 2);   // 몸통 + 뾰족한 끝
      c.fillStyle = '#111';
      c.fillRect(6, 2, 4, 1); c.fillRect(5, 3, 6, 6); c.fillRect(4, 4, 8, 4); c.fillRect(6, 9, 4, 1);       // 손잡이(둥근 머리, 8x8)
      c.fillRect(17, 2, 2, 8); c.fillRect(14, 5, 8, 2);                                                       // 큰 더하기(8x8, 획 2)
    }));
  }

  // ---------- 물건 종류: 모양과 상자 크기(가운데가 원점) ----------
  var KINDS = {
    lamp: { name: '램프', half: [0.13, 0.23, 0.13], f: 520, build: function (g) {
      g.add(H.cyl(0.1, 0.11, 0.03, 14, { pos: [0, -0.215, 0], albedo: 0.35 }));
      g.add(H.cyl(0.012, 0.012, 0.26, 6, { pos: [0, -0.07, 0], albedo: 0.4 }));
      g.add(H.cyl(0.13, 0.07, 0.17, 16, { name: 'shade', pos: [0, 0.14, 0], albedo: 0.95, glow: 0.55, emissive: 0.5, twoSided: true, caps: false }));
    } },
    frame: { name: '액자', half: [0.25, 0.2, 0.025], f: 600, build: function (g) {
      g.add(H.box(0.5, 0.4, 0.04, { albedo: 0.3 }));
      g.add(H.plane(0.42, 0.32, { pos: [0, 0, 0.021], albedo: 0.9, map: tex.picture }));
    } },
    bed: { name: '침대', half: [0.48, 0.25, 0.95], f: 140, build: function (g) {
      g.add(H.box(0.96, 0.26, 1.9, { pos: [0, -0.12, 0], albedo: 0.4, map: H.door.woodTexture() }));
      var mt = H.box(0.9, 0.22, 1.84, { pos: [0, 0.12, 0.0], albedo: 0.85, uv: 'world', uvScale: 0.5 }); mt.mat.map = tex.blanket; g.add(mt);
      g.add(H.box(0.96, 0.85, 0.07, { pos: [0, 0.18, -0.95], albedo: 0.42, map: H.door.woodTexture() }));
      [-0.42, 0.42].forEach(function (x) { g.add(H.box(0.07, 0.12, 0.07, { pos: [x, -0.24, 0.89], albedo: 0.3 })); });
    } },
    pillow: { name: '베개', half: [0.22, 0.07, 0.14], f: 300, build: function (g) {
      g.add(H.box(0.44, 0.12, 0.28, { albedo: 0.95, emissive: 0.05 }));
      g.add(H.box(0.36, 0.03, 0.22, { pos: [0, 0.065, 0], albedo: 0.98 }));
    } },
    nightstand: { name: '협탁', half: [0.15, 0.27, 0.16], f: 260, build: function (g) {
      g.add(H.box(0.3, 0.5, 0.32, { pos: [0, -0.02, 0], albedo: 0.45, map: H.door.woodTexture() }));
      g.add(H.box(0.32, 0.04, 0.34, { pos: [0, 0.25, 0], albedo: 0.55 }));
      g.add(H.box(0.24, 0.005, 0.01, { pos: [0, 0.05, 0.165], albedo: 0.15 }));
      g.add(H.sphere(0.018, 8, 6, { pos: [0, -0.04, 0.17], albedo: 0.85 }));
    } },
    wardrobe: { name: '옷장', half: [0.66, 1.0, 0.28], f: 120, build: function (g, o) {
      // 속이 빈 장: 뒤판·옆판·위아래
      g.add(H.box(1.32, 2.0, 0.04, { pos: [0, 0, -0.26], albedo: 0.18 }));
      [-1, 1].forEach(function (s) { g.add(H.box(0.04, 2.0, 0.5, { pos: [s * 0.64, 0, -0.03], albedo: 0.42, map: H.door.woodTexture() })); });
      g.add(H.box(1.4, 0.07, 0.56, { pos: [0, 1.0, 0], albedo: 0.5 }));
      g.add(H.box(1.36, 0.06, 0.54, { pos: [0, -0.97, 0], albedo: 0.3 }));
      // 안: 옷걸이 봉과 똑같은 셔츠 두 벌
      g.add(H.cyl(0.012, 0.012, 1.2, 6, { rot: [0, 0, Math.PI / 2], pos: [0, 0.78, -0.05], albedo: 0.6 }));
      [-0.38, 0.38].forEach(function (x) {
        g.add(H.extrude([[-0.16, 0], [0.16, 0], [0.16, 0.42], [0.24, 0.34], [0.28, 0.44], [0.08, 0.56], [-0.08, 0.56], [-0.28, 0.44], [-0.24, 0.34], [-0.16, 0.42]], 0.04, { pos: [x, 0.16, -0.08], albedo: 0.8 }));
        g.add(H.cyl(0.006, 0.006, 0.1, 4, { pos: [x, 0.74, -0.06], albedo: 0.4, outline: false }));
      });
      [-1, 1].forEach(function (s) {
        var hinge = H.group({ name: s < 0 ? 'doorL' : 'doorR', pos: [s * 0.64, 0, 0.25] });
        var leaf = H.group({ pos: [-s * 0.315, 0, 0] });
        leaf.add(H.box(0.62, 1.86, 0.03, { albedo: 0.58, map: H.door.woodTexture() }));
        leaf.add(H.box(0.5, 0.7, 0.01, { pos: [0, 0.45, 0.018], albedo: 0.5 }));
        leaf.add(H.box(0.5, 0.7, 0.01, { pos: [0, -0.45, 0.018], albedo: 0.5 }));
        // 손잡이 구멍
        var hx = -s * 0.2;
        leaf.add(H.cyl(0.046, 0.046, 0.012, 14, { name: 'holeRim', rot: [Math.PI / 2, 0, 0], pos: [hx, HOLE_Y - 1.0, 0.02], albedo: 0.75 }));
        leaf.add(H.cyl(0.028, 0.028, 0.014, 12, { name: 'hole', rot: [Math.PI / 2, 0, 0], pos: [hx, HOLE_Y - 1.0, 0.022], albedo: 0.02, unlit: true }));
        var plug = knobMesh(); plug.name = 'plug'; plug.pos = [hx, HOLE_Y - 1.0, 0.075]; plug.rot = [Math.PI / 2, 0, 0]; plug.visible = false;
        leaf.add(plug);
        hinge.add(leaf); hinge.data.leaf = leaf; hinge.data.plug = plug;
        hinge.data.hole = leaf.children[leaf.children.length - 2];
        g.add(hinge);
      });
    } },
    table: { name: '탁자', half: [0.42, 0.15, 0.26], f: 200, build: function (g) {
      g.add(H.box(0.84, 0.05, 0.52, { pos: [0, 0.125, 0], albedo: 0.55, map: H.door.woodTexture() }));
      [[-0.37, -0.21], [0.37, -0.21], [-0.37, 0.21], [0.37, 0.21]].forEach(function (p) { g.add(H.box(0.05, 0.26, 0.05, { pos: [p[0], -0.02, p[1]], albedo: 0.35 })); });
    } },
    // 옆으로 눕혀 받침·목·둥근 머리가 옆모습으로 보이게(앞에서 보면 공 하나로만 보였다, 2026-12-16 평가)
    knob: { name: '손잡이', half: [0.065, 0.065, 0.065], f: 760, build: function (g) { var k = knobMesh(); k.rot = [0, 0, -Math.PI / 2]; k.pos = [-0.028, 0, 0]; g.add(k); } },
    rug: { name: '깔개', half: [0.7, 0.012, 0.45], f: 180, build: function (g) {
      var r = H.box(1.4, 0.02, 0.9, { albedo: 0.7 }); r.mat.map = tex.rug; g.add(r);
    } },
    tag: { name: '꼬리표', half: [0.13, 0.065, 0.012], f: 900, build: function (g) {
      var p = H.plane(0.26, 0.13, { albedo: 1.2, unlit: true, twoSided: true }); p.mat.map = tex.tag; g.add(p);
    } },
    stamp: { name: '고무도장', half: [0.06, 0.08, 0.06], f: 400, build: function (g) {
      g.add(H.box(0.12, 0.04, 0.09, { pos: [0, -0.06, 0], albedo: 0.3 }));
      g.add(H.cyl(0.02, 0.025, 0.08, 10, { pos: [0, 0.0, 0], albedo: 0.55 }));
      g.add(H.sphere(0.04, 12, 8, { pos: [0, 0.06, 0], albedo: 0.9, glow: 0.4, emissive: 0.3 }));
    } }
  };
  // 받침·목·둥근 머리를 같은 밝기로, 목은 굵게 이어 붙인다: 옆으로 눕힌 탁자 위 손잡이가 '막대 + 공'이 아니라 한 덩어리 손잡이로 읽히게
  function knobMesh() {
    var k = H.group({ scl: 1.35 });
    k.add(H.cyl(0.034, 0.034, 0.016, 14, { pos: [0, -0.03, 0], albedo: 0.85, emissive: 0.2 }));
    k.add(H.cyl(0.02, 0.026, 0.05, 10, { pos: [0, -0.004, 0], albedo: 0.9, emissive: 0.25 }));
    k.add(H.sphere(0.042, 14, 10, { pos: [0, 0.035, 0], scl: [1, 0.85, 1], albedo: 0.97, emissive: 0.3 }));
    return k;
  }
  function makeKind(kind, o) {
    var K = KINDS[kind], g = H.group({ name: o && o.name || kind });
    var inner = H.group({ name: 'inner' });
    K.build(inner, o || {});
    g.add(inner); g.data.inner = inner; g.data.kind = kind;
    return g;
  }

  // ---------- 이름 ----------
  // 이미 쓰인 이름들. 주인 없는 꼬리표의 이름은 빈 이름으로 친다(첫 손잡이 복사본이 그 이름을 받는다)
  function takenNames() { return objs.filter(function (o) { return !o.data.empty; }).map(function (o) { return o.data.tagName; }); }

  // ---------- 방 물건 ----------
  function addObj(kind, pos, opts) {
    opts = opts || {};
    var g = makeKind(kind, opts);
    g.pos = pos.slice(); if (opts.rot) g.rot = opts.rot.slice();
    g.data.tagName = opts.tag || KINDS[kind].name;
    g.data.original = !opts.clone;
    g.label = g.data.tagName; g.pickable = true;
    g.onClick = function () { if (!busy) { select(g); react(g); } };
    H.scene.add(g); objs.push(g);
    return g;
  }
  function staticBox(pos, half) { world.statics.push({ min: [pos[0] - half[0], pos[1] - half[1], pos[2] - half[2]], max: [pos[0] + half[0], pos[1] + half[1], pos[2] + half[2]] }); }

  // 원래 물건을 눌렀을 때 작은 반응
  function react(g) {
    var k = g.data.kind, inner = g.data.inner, pan = H.clamp(g.worldPos()[0] / 2.5, -1, 1);
    if (k === 'lamp') {
      H.sfx('click', { pan: pan });
      var shade = inner.find('shade'), l = g.data.light;
      if (shade) { shade.mat.glow = 0; H.after(0.09, function () { shade.mat.glow = 0.55; }); }
      if (l) { var i0 = l.intensity; l.intensity = 0.1; H.after(0.09, function () { l.intensity = i0; }); }
    } else if (k === 'bed') {
      H.sfx('squeak409', { pan: pan });
      squash(g, 0.06);
    } else if (k === 'frame') {
      H.sfx('swing', { pan: pan });
      H.anim(0.9, function (kk, r) { inner.rot[2] = Math.sin(r * 16) * 0.12 * (1 - r); }, { ease: 'linear', group: 'room' });
    } else if (k === 'wardrobe') {
      if (!L.isOpen(rctx.state)) {
        H.sfx('blocked', { pan: 0 });
        ['doorL', 'doorR'].forEach(function (n, i) { var d = g.find(n); H.anim(0.3, function (kk, r) { d.rot[1] = (i ? -1 : 1) * Math.sin(r * Math.PI * 5) * 0.025 * (1 - r); }, { ease: 'linear', group: 'room' }); });
      }
    } else if (k === 'pillow' || k === 'rug') { H.sfx('paper', { pan: pan }); squash(g, 0.12); }
    else if (k === 'tag') { H.sfx('swing', { pan: pan }); H.anim(0.7, function (kk, r) { inner.rot[2] = Math.sin(r * 14) * 0.4 * (1 - r); }, { ease: 'linear', group: 'room' }); }
    else { H.sfx('thud409', { f: KINDS[k].f, v: 0.35, pan: pan }); squash(g, 0.06); }
  }
  function squash(g, a) {
    var inner = g.data.inner;
    H.anim(0.28, function (kk, r) { var s = Math.sin(r * Math.PI) * a * (1 - r * 0.3); inner.scl = [1 + s, 1 - s, 1 + s]; }, { ease: 'linear', group: 'room' })
      .then(function () { inner.scl = [1, 1, 1]; });
  }

  // ---------- 고르기·꼬리표 ----------
  function select(g) {
    if (selected === g) { H.sfx('tick'); return; }
    selected = g;
    H.sfx('tick');
    if (antsEl) { antsEl.style.display = 'block'; antsEl.classList.remove('in'); void antsEl.offsetWidth; antsEl.classList.add('in'); }
    syncTa();
  }
  function deselect() { selected = null; if (antsEl) antsEl.style.display = 'none'; syncTa(); }
  function rectOf(g) { H.scene.root.updateWorld(null); return H.screenRect(g); }
  function drawTag(name) {
    var ctx = tagCv.getContext('2d');
    var tw = Math.ceil(H.measure(ctx, name, 12)), w = tw + 20, h = 17;
    tagCv.width = w; tagCv.height = h;
    ctx = tagCv.getContext('2d'); ctx.imageSmoothingEnabled = false;
    var ink = H.toHex(H.palette.ink), pap = H.toHex(H.palette.paper);
    ctx.fillStyle = ink; ctx.fillRect(4, 0, w - 4, h); ctx.fillRect(0, 4, 4, h - 8); ctx.fillRect(1, 3, 3, 1); ctx.fillRect(1, h - 4, 3, 1); ctx.fillRect(2, 2, 2, 1); ctx.fillRect(2, h - 3, 2, 1);
    ctx.fillStyle = pap; ctx.fillRect(5, 1, w - 6, h - 2); ctx.fillRect(1, 5, 4, h - 10); ctx.fillRect(2, 4, 3, 1); ctx.fillRect(2, h - 5, 3, 1);
    ctx.fillStyle = ink; ctx.fillRect(5, 7, 3, 3);
    H.text(ctx, name, 12, 2, { color: ink });
    tagCv.dataset.name = name;
  }
  function showTag(g, now) {
    if (!g || !g.data.tagName) { tagEl.style.display = 'none'; return; }
    var r = rectOf(g); if (!r) { tagEl.style.display = 'none'; return; }
    if (tagCv.dataset.name !== g.data.tagName) drawTag(g.data.tagName);
    var s = Math.max(2, Math.round(Math.min(innerWidth, innerHeight) / 100 * 0.32));
    var w = tagCv.width * s, h = tagCv.height * s;
    tagEl.style.display = 'block';
    tagCv.style.width = w + 'px'; tagCv.style.height = h + 'px';
    var x = H.clamp(r.cx - w / 2, 4, innerWidth - w - 4), y = H.clamp(r.y - h - 8, 4, innerHeight - h - 4);
    tagEl.style.transform = 'translate(' + x.toFixed(0) + 'px,' + y.toFixed(0) + 'px)';
  }
  function placeAnts() {
    if (!antsEl || !selected) return;
    if (objs.indexOf(selected) < 0 || !H.isVisible(selected)) { deselect(); return; }
    var r = rectOf(selected); if (!r) { antsEl.style.display = 'none'; return; }
    antsEl.style.display = 'block';
    var pad = 6;
    antsEl.style.transform = 'translate(' + (r.x - pad).toFixed(0) + 'px,' + (r.y - pad).toFixed(0) + 'px)';
    antsEl.style.width = (r.w + pad * 2).toFixed(0) + 'px'; antsEl.style.height = (r.h + pad * 2).toFixed(0) + 'px';
  }

  // ---------- 복사·붙여넣기 ----------
  function copyText() { return clip ? L.copyName(clip.name, takenNames()) : (selected ? L.copyName(selected.data.tagName, takenNames()) : ''); }
  function syncTa() {
    if (!ta) return;
    var t = selected ? L.copyName(selected.data.tagName, takenNames()) : '';
    if (ta.value !== t) ta.value = t;
    if (document.activeElement === ta) ta.select();
  }
  function focusTa() {
    if (!ta) return;
    var a = document.activeElement;
    if (a && a !== document.body && a !== ta && a.closest && !a.closest('#stage')) return;   // 단추 등 다른 곳에 있으면 두기
    try { ta.focus({ preventScroll: true }); ta.select(); } catch (e) {}
  }
  function doCopy() {
    if (busy) return false;
    var g = selected;
    if (!g && H.input.hover && objs.indexOf(H.input.hover) >= 0) { g = H.input.hover; select(g); }
    if (!g) { H.sfx('tick'); return false; }
    clip = { kind: g.data.kind, name: g.data.tagName, src: g };
    H.sfx('snap409', { pan: H.clamp(g.worldPos()[0] / 2.5, -1, 1) });
    ghost(g);
    // 물건이 번쩍
    flash(g);
    if (ta) { ta.value = L.copyName(clip.name, takenNames()); try { ta.focus({ preventScroll: true }); ta.select(); } catch (e) {} }
    H.progressed();
    return true;
  }
  function ghost(g) {
    var r = rectOf(g); if (!r) return;
    var el = H.el('div', 'ghost409', document.getElementById('overlay'));
    el.style.cssText = 'left:' + (r.x - 4) + 'px;top:' + (r.y - 4) + 'px;width:' + (r.w + 8) + 'px;height:' + (r.h + 8) + 'px;';
    ghostEls.push(el);
    setTimeout(function () { el.remove(); var i = ghostEls.indexOf(el); if (i >= 0) ghostEls.splice(i, 1); }, 520);
  }
  function flash(g) {
    var saved = [];
    g.walk(function (n) { if (n.geo) { saved.push([n, n.mat.emissive]); n.mat.emissive = Math.min(1, n.mat.emissive + 0.7); } });
    H.after(0.1, function () { saved.forEach(function (s) { s[0].mat.emissive = s[1]; }); });
  }
  // 마우스 자리(방 안의 한 점)
  function spawnPoint(half) {
    var r = H.camera.ray(H.input.nx, H.input.ny), hit = H.raycast(r);
    var z = H.clamp(hit ? hit.point[2] + 0.15 : -0.6, -1.3, -0.18);
    if (Math.abs(r.d[2]) < 1e-4) return [0, 1.5, z];
    var t = (z - r.o[2]) / r.d[2];
    var p = [r.o[0] + r.d[0] * t, r.o[1] + r.d[1] * t, z];
    p[1] = Math.max(p[1], half[1] + 0.45);
    p[1] = Math.min(p[1], BOUNDS.max[1] - half[1] - 0.05);
    return p;
  }
  function doPaste(text) {
    if (busy) return false;
    var c = clip;
    if (!c && text) {
      // 다른 데서 복사해 온 글자가 방의 물건 이름이면 그것을
      var t = String(text).trim();
      for (var k in KINDS) if (t === KINDS[k].name || t.indexOf(KINDS[k].name + ' - ') === 0) { c = { kind: k, name: KINDS[k].name }; break; }
    }
    if (!c) { H.sfx('blocked', { pan: 0 }); return false; }
    var K = KINDS[c.kind], name = L.copyName(c.name, takenNames());
    var pos = L.pasteSpot(srcBox(c.src), K.half, spawnPoint(K.half), BOUNDS);
    var g = spawnClone(c.kind, name, pos, [(Math.random() - 0.5) * 0.8, 1.4, (Math.random() - 0.5) * 0.4]);
    pasted.push(g.data.body);
    return true;
  }
  // 복사해 둔 원본의 상자(아직 방에 보이면). 옷장 복제본이 원본 바로 앞에 떨어져 원본과 구멍을 가렸다(2026-12-16 평가 2회차)
  function srcBox(g) {
    if (!g || !H.isVisible(g) || (objs.indexOf(g) < 0 && plugNodes.indexOf(g) < 0)) return null;
    H.scene.root.updateWorld(null);
    return { pos: g.worldPos(), half: KINDS[g.data.kind].half };
  }
  // Ctrl+Z(⌘Z): 마지막으로 붙여 넣은 복제품부터 지운다
  function undoPaste() {
    if (busy) return;
    var r = L.undoPaste(pasted, Object.keys(nodes).map(Number));
    pasted = r.stack;
    if (r.id == null) { H.sfx('tick'); return; }
    removeClone(r.id);
  }
  function spawnClone(kind, name, pos, vel) {
    var K = KINDS[kind], id = nextId++;
    var r = L.spawn(world, { id: id, half: K.half, pos: pos, vel: vel });
    var g = addObj(kind, r.body.pos, { clone: true, tag: name });
    g.data.body = id; nodes[id] = g;
    g.data.spin = [(Math.random() - 0.5) * 6, (Math.random() - 0.5) * 8, (Math.random() - 0.5) * 6];
    g.drag = dragFor(g); g.pickable = true;
    // 쑥 커지며 나타남
    var inner = g.data.inner; inner.scl = [0.4, 0.4, 0.4];
    H.anim(0.22, function (k) { var f = 0.4 + 0.6 * H.ease.back(k); inner.scl = [f, f, f]; }, { ease: 'linear', group: 'room' });
    H.sfx('paste409', { pan: H.clamp(pos[0] / 2.5, -1, 1) });
    tagFlash = { g: g, t: 1.3 };
    if (r.removed != null) removeClone(r.removed, true);
    // 주인 없는 꼬리표가 첫 손잡이 복사본에게 날아가 붙는다
    if (kind === 'knob' && name === '손잡이 - 복사본' && orphanTag && orphanTag.visible) attachOrphan(g);
    H.progressed();
    return g;
  }
  function removeClone(id, quiet) {
    var g = nodes[id]; if (!g) return;
    delete nodes[id]; L.remove(world, id);
    var i = objs.indexOf(g); if (i >= 0) objs.splice(i, 1);
    if (selected === g) deselect();
    H.sfx('poof409', { pan: H.clamp(g.pos[0] / 2.5, -1, 1) });
    var inner = g.data.inner;
    H.anim(0.18, function (k) { var f = 1 - k; inner.scl = [f, f * (1 + k), f]; }, { ease: 'in', group: 'room' }).then(function () { g.remove(); });
  }
  // 주인 없는 꼬리표 '손잡이 - 복사본'은 이름표일 뿐 손잡이가 아니다(구멍에 안 들어간다).
  // 끌어 놓으면 무반응 대신: 손잡이 옆 빈자리로 날아가 붙어 보고(그 자리가 점선으로 깜빡), 제자리로 돌아온다 → 복사본이 하나 더 있어야 한다
  function tagDrag(t) {
    var home = null;
    return {
      plane: 'xy',
      start: function () { if (!busy) home = { pos: t.pos.slice(), rot: t.rot.slice() }; },
      constrain: function (w) {
        var K = KINDS.tag;
        for (var a = 0; a < 3; a++) w[a] = H.clamp(w[a], BOUNDS.min[a] + K.half[a], BOUNDS.max[a] - K.half[a]);
        return w;
      },
      drop: function () {
        var h = home; home = null;
        if (!h || busy || t !== orphanTag) return;
        if (Math.hypot(t.pos[0] - h.pos[0], t.pos[1] - h.pos[1], t.pos[2] - h.pos[2]) < 0.04) return;   // 끌지 않고 누르기만 함
        // 구멍에 놓았으면 그 자리에서 튕기며 문이 덜컹(이름표는 손잡이가 아니다), 그다음 손잡이 옆 빈자리를 보여 준다
        var d = holeNear(t);
        if (d) {
          rattleDoor(d);
          H.wobble(t, 'pos', 1, 0.3, function (r) { return Math.sin(r * Math.PI) * 0.1; });
          H.after(0.35, function () { if (t === orphanTag) tagSeekOwner(t, h); });
          return;
        }
        tagSeekOwner(t, h);
      }
    };
  }
  // 화면에서 그 물건 가까이에 있는 옷장 구멍(원본·복제, 찼든 비었든) → 그 문
  function holeNear(n) {
    var p = H.camera.toScreen(n.worldPos()); if (!p) return null;
    H.scene.root.updateWorld(null);
    var doors = [], pts = [];
    objs.forEach(function (o) {
      if (o.data.kind !== 'wardrobe' || !H.isVisible(o)) return;
      ['doorL', 'doorR'].forEach(function (nm) { var d = o.find(nm); if (d && d.data.hole) { doors.push(d); pts.push(H.camera.toScreen(d.data.hole.worldPos())); } });
    });
    var i = L.freeHole(pts.map(function () { return false; }), pts, p, Math.min(innerWidth, innerHeight) * 0.09);
    return i >= 0 ? doors[i] : null;
  }
  function tagSeekOwner(t, h) {
    var knob = null;
    objs.forEach(function (o) { if (!knob && o.data.kind === 'knob' && H.isVisible(o)) knob = o; });
    var p0 = t.pos.slice(), r0 = t.rot.slice(), back = function () {
      if (t !== orphanTag) return;
      var p1 = t.pos.slice(), r1 = t.rot.slice();
      H.anim(0.45, function (k) { t.pos = [H.lerp(p1[0], h.pos[0], k), H.lerp(p1[1], h.pos[1], k) + Math.sin(k * Math.PI) * 0.12, H.lerp(p1[2], h.pos[2], k)]; t.rot = H.v3.lerp(r1, h.rot, k); }, { ease: 'inOut', group: 'room' });
    };
    H.sfx('swing', { pan: H.clamp(p0[0] / 2.5, -1, 1) });
    if (!knob) { back(); return; }
    H.scene.root.updateWorld(null);
    var kp = knob.worldPos(), to = [kp[0] + 0.2, kp[1] + 0.16, kp[2] + 0.05];
    H.anim(0.5, function (k) { t.pos = [H.lerp(p0[0], to[0], k), H.lerp(p0[1], to[1], k) + Math.sin(k * Math.PI) * 0.25, H.lerp(p0[2], to[2], k)]; t.rot = H.v3.lerp(r0, [-0.2, 0, 0], k); }, { ease: 'inOut', group: 'room' })
      .then(function () {
        if (t !== orphanTag) return;
        // 손잡이가 번쩍, 그 옆 빈자리(복사본이 놓일 곳)가 점선으로 깜빡
        flash(knob); slotBeside(knob); H.sfx('tick');
        H.wobble(t.data.inner, 'rot', 2, 0.9, function (r) { return Math.sin(r * 12) * 0.35 * (1 - r); });
        return H.after(1.4, back);
      });
  }
  function slotBeside(g) {
    var r = rectOf(g); if (!r) return;
    var sz = Math.max(r.w, r.h, Math.min(innerWidth, innerHeight) * 0.06);   // 구멍에 꽂힌 작은 손잡이 옆에서도 보이게
    var el = H.el('div', 'slot409', document.getElementById('overlay'));
    el.style.cssText = 'left:' + (r.x + r.w + 6).toFixed(0) + 'px;top:' + (r.cy - sz / 2).toFixed(0) + 'px;width:' + sz.toFixed(0) + 'px;height:' + sz.toFixed(0) + 'px;';
    ghostEls.push(el);
    setTimeout(function () { el.remove(); var i = ghostEls.indexOf(el); if (i >= 0) ghostEls.splice(i, 1); }, 1700);
  }
  function attachOrphan(g) {
    var t = orphanTag; orphanTag = null;
    var i = objs.indexOf(t); if (i >= 0) objs.splice(i, 1);
    t.pickable = false;
    H.sfx('swing');
    var p0 = t.pos.slice();
    H.anim(0.5, function (k) { var p = g.pos; t.pos = [H.lerp(p0[0], p[0], k), H.lerp(p0[1], p[1] + 0.12, k) + Math.sin(k * Math.PI) * 0.35, H.lerp(p0[2], p[2] + 0.06, k)]; t.rot[2] = k * 6; }, { ease: 'inOut', group: 'room' })
      .then(function () {
        t.remove();
        var mini = H.plane(0.1, 0.05, { pos: [0.06, 0.07, 0.03], rot: [0, 0, -0.5], albedo: 0.95, emissive: 0.15, twoSided: true }); mini.mat.map = tex.tag;
        g.data.inner.add(mini);
        H.sfx('pop');
        tagFlash = { g: g, t: 1.5 };
      });
  }

  // ---------- 끌기·던지기·꽂기 ----------
  function dragFor(g) {
    return {
      plane: 'xy',
      start: function () {
        if (busy) return;
        var b = L.get(world, g.data.body); if (!b) return;
        b.held = true; L.wake(b);
        dragInfo = { g: g, start: g.pos.slice(), samples: [{ t: performance.now() / 1000, p: g.pos.slice() }] };
        select(g);
        H.sfx('tick');
      },
      constrain: function (w) {
        var K = KINDS[g.data.kind];
        for (var a = 0; a < 3; a++) w[a] = H.clamp(w[a], BOUNDS.min[a] + K.half[a], BOUNDS.max[a] - K.half[a]);
        return w;
      },
      move: function (w) {
        var b = L.get(world, g.data.body); if (!b) return;
        b.pos = w.slice();
        if (dragInfo) { dragInfo.samples.push({ t: performance.now() / 1000, p: w.slice() }); var now = dragInfo.samples[dragInfo.samples.length - 1].t; dragInfo.samples = dragInfo.samples.filter(function (s) { return now - s.t < 0.12; }); }
      },
      drop: function (w) {
        var b = L.get(world, g.data.body); dragInfo = dragInfo || { samples: [] };
        if (!b) return;
        b.held = false; L.wake(b);
        if (g.data.kind === 'knob' && tryPlug(g)) { dragInfo = null; return; }
        // 복제 옷장의 구멍이나 이미 찬 구멍에 놓으면: 문이 덜컹, 손잡이는 끌기 시작한 자리로 튕겨 돌아간다(바닥에 떨어지지 않게)
        var wrong = g.data.kind === 'knob' && wrongHole(g);
        if (wrong && dragInfo.start) { rattleDoor(wrong); bounceBack(g, b, dragInfo.start); dragInfo = null; return; }
        var v = L.throwVel(dragInfo.samples);
        b.vel = v; dragInfo = null;
        g.data.spin = [v[1] * 1.5, (Math.random() - 0.5) * 4, -v[0] * 1.5];
        if (Math.hypot(v[0], v[1], v[2]) > 2) H.sfx('whoosh', { pan: H.clamp(b.pos[0] / 2.5, -1, 1) });
      }
    };
  }
  function holeScreens() {
    H.scene.root.updateWorld(null);
    return holeNodes.map(function (h) { return H.camera.toScreen(h.worldPos()); });
  }
  function nearHole(g) {
    var p = H.camera.toScreen(g.worldPos()); if (!p) return -1;
    var rad = Math.min(innerWidth, innerHeight) * 0.07;
    return L.freeHole(rctx.state.holes, holeScreens(), p, rad);
  }
  // 놓은 자리 가까이에 있는 '받지 않는 구멍'(복제 옷장의 구멍, 이미 꽂힌 구멍) → 그 문. 없으면 null
  function wrongHole(g) {
    var p = H.camera.toScreen(g.worldPos()); if (!p) return null;
    H.scene.root.updateWorld(null);
    var doors = [], pts = [];
    objs.forEach(function (o) {
      if (o.data.kind !== 'wardrobe' || !H.isVisible(o)) return;
      ['doorL', 'doorR'].forEach(function (n, i) {
        var d = o.find(n); if (!d || !d.data.hole) return;
        if (o === wardrobe && !(rctx.state.holes || [])[i]) return;   // 진짜 빈 구멍은 tryPlug가 받는다
        doors.push(d); pts.push(H.camera.toScreen(d.data.hole.worldPos()));
      });
    });
    var i = L.freeHole(pts.map(function () { return false; }), pts, p, Math.min(innerWidth, innerHeight) * 0.07);
    return i >= 0 ? doors[i] : null;
  }
  function rattleDoor(d) {
    H.sfx('blocked', { pan: H.clamp(d.worldPos()[0] / 2.5, -1, 1) });
    var s = d.name === 'doorR' ? -1 : 1;
    H.wobble(d, 'rot', 1, 0.35, function (r) { return s * Math.sin(r * Math.PI * 5) * 0.05 * (1 - r); });
  }
  // 몸체를 잠시 잡고(held) 끌기 시작한 자리로 폴짝 돌아가 내려놓는다
  function bounceBack(g, b, to) {
    b.held = true; b.vel = [0, 0, 0];
    var p0 = g.pos.slice();
    H.anim(0.32, function (k) { var p = [H.lerp(p0[0], to[0], k), H.lerp(p0[1], to[1], k) + Math.sin(k * Math.PI) * 0.18, H.lerp(p0[2], to[2], k)]; b.pos = p.slice(); g.pos = p; }, { ease: 'inOut', group: 'room' })
      .then(function () { var bb = L.get(world, g.data.body); if (bb) { bb.held = false; L.wake(bb); } squashLand(g, 0.12); });
  }
  function tryPlug(g) {
    var i = nearHole(g); if (i < 0) return false;
    // 꽂힌다: 몸체를 빼고 구멍 쪽으로 날아가 박힌다
    var b = L.get(world, g.data.body); delete nodes[g.data.body]; L.remove(world, g.data.body);
    var k = objs.indexOf(g); if (k >= 0) objs.splice(k, 1);
    if (selected === g) deselect();
    g.drag = null; g.pickable = false;
    rctx.state = L.plug(rctx.state, i); rctx.save(); H.progressed();
    var p0 = g.pos.slice(), to = holeNodes[i].worldPos(); to = [to[0], to[1], to[2] + 0.06];
    var unlock = H.input.lock();
    H.anim(0.22, function (kk) { g.pos = H.v3.lerp(p0, to, kk); g.data.inner.rot = [0, 0, 0]; }, { ease: 'in', group: 'room' }).then(function () {
      g.remove(); setPlug(i, true);
      H.sfx('plug409', { pan: i ? 0.1 : -0.1 });
      var d = wardrobe.find(i ? 'doorR' : 'doorL');
      H.anim(0.25, function (kk, r) { d.rot[1] = (i ? -1 : 1) * Math.sin(r * Math.PI * 3) * 0.03 * (1 - r); }, { ease: 'linear', group: 'room' });
      unlock();
      if (L.isOpen(rctx.state)) openWardrobe();
    });
    return true;
  }

  // 꽂힌 손잡이도 고르고 복사할 수 있다(새로고침 뒤 탁자에 손잡이가 없을 때의 길)
  function setPlug(i, on) {
    var pl = plugNodes[i]; if (!pl) return;
    pl.visible = on;
    var k = objs.indexOf(pl);
    if (on && k < 0) {
      pl.data.kind = 'knob'; pl.data.tagName = '손잡이'; pl.data.original = true; pl.data.inner = pl.children[2];
      pl.label = '손잡이'; pl.pickable = true;
      pl.onClick = function () { if (!busy) { select(pl); H.sfx('click'); } };
      objs.push(pl);
    } else if (!on && k >= 0) { objs.splice(k, 1); pl.pickable = false; if (selected === pl) deselect(); }
  }

  // ---------- 옷장 열림·손님 ----------
  function setDoors(k) {
    wardrobe.find('doorL').rot[1] = -k * 1.7;
    wardrobe.find('doorR').rot[1] = k * 1.7;
  }
  function openWardrobe() {
    if (busy) return;
    busy = true; deselect();
    var unlock = H.input.lock();
    H.after(0.35, function () {
      H.sfx('creak', { dur: 1.3 }); camGoal = 1;
      return H.anim(1.2, function (k) { setDoors(k); }, { ease: 'inOut', group: 'room' });
    }).then(function () { unlock(); return guestScene(); });
  }
  function guestScene() {
    if (H.progress.isSolved(H.hotel.state(), ID)) { busy = false; return; }
    busy = true; camGoal = 1;
    var unlock = H.input.lock();
    guest.visible = false; guest.pos = [0, 0.05, WARD_Z + 0.02];
    return H.after(0.3, function () { return H.folk.appear(guest); })
      .then(function () { return H.folk.walkTo(guest, [-0.05, 0, -1.08], 0.8); })
      .then(function () { H.folk.hop(guest); unlock(); return H.say([{ who: '복사본', text: '하나 더 있어야 마음이 놓여서요.' }]); })
      .then(function () {
        // 손잡이 둘이 옷장 문에서 쏙 빠진다(손잡이 한 쌍)
        plugNodes.forEach(function (p, i) { H.after(i * 0.12, function () { H.sfx('pop', { pan: i ? 0.1 : -0.1 }); setPlug(i, false); }); });
        return H.say([{ who: '복사본', text: '둘 다 가져가세요. 저는 원본이 있어요.' }]);
      })
      .then(function () {
        // 손님도 하나 더
        guest2.visible = false; guest2.pos = [0.42, 0, -1.08];
        return H.folk.appear(guest2).then(function () { H.sfx('snap409'); return H.after(0.35); });
      })
      .then(function () {
        H.folk.walkOut(guest2, [1, 0.35], 2.4, 1.6);
        return H.folk.walkOut(guest, [1, 0.35], 2.6, 1.8);
      })
      .then(function () { busy = false; return H.solve(ID); });
  }

  // ---------- 키·클립보드 ----------
  function onKey(e) {
    if (H.nav.id !== ID) return;
    var t = e.target, typing = t && t !== ta && t.closest && t.closest('input,textarea,[contenteditable]');
    if (typing) return;
    var KS = H.logic.keys.shortcut, k = (e.key || '').toLowerCase();   // ⌘·Ctrl 모두, 한글 입력 중이어도
    if (KS(e, 'c')) { if (doCopy()) lastCopyKey = performance.now(); return; }   // 기본 동작(화면 밖 칸 복사)은 그대로 둔다
    if (KS(e, 'x')) {
      if (selected && !selected.data.original) { doCopy(); lastCopyKey = performance.now(); removeClone(selected.data.body); }
      else if (selected) { H.sfx('blocked'); squash(selected, 0.05); }
      return;
    }
    if (KS(e, 'v')) {
      focusTa();
      var at = performance.now();
      // 붙여넣기 사건이 오지 않는 환경(자동 확인 등)을 위해 잠시 뒤 직접 처리
      setTimeout(function () { if (pasteHandled < at) { pasteHandled = performance.now(); doPaste(null); } }, 90);
      return;
    }
    if (KS(e, 'z') && !e.shiftKey) { e.preventDefault(); undoPaste(); return; }   // 마지막 붙여넣기 되돌리기
    if ((k === 'delete' || k === 'backspace') && selected && !selected.data.original) { e.preventDefault(); removeClone(selected.data.body); return; }
    if ((e.key === 'Enter' || e.key === ' ') && t === ta && H.say.busy()) { e.preventDefault(); H.ui.advanceSay(); }
  }
  function onCopyEv(e) {
    if (H.nav.id !== ID) return;
    var t = e.target; if (t && t !== ta && t.closest && t.closest('input,[contenteditable]')) return;
    if (performance.now() - lastCopyKey > 400) { if (!doCopy()) return; }   // 편집 메뉴에서 온 복사
    var text = clip ? L.copyName(clip.name, takenNames()) : '';
    try { e.clipboardData.setData('text/plain', text); e.preventDefault(); } catch (er) {}
  }
  function onPasteEv(e) {
    if (H.nav.id !== ID) return;
    var t = e.target; if (t && t !== ta && t.closest && t.closest('input,[contenteditable]')) return;
    e.preventDefault();
    pasteHandled = performance.now();
    var text = ''; try { text = e.clipboardData.getData('text/plain'); } catch (er) {}
    doPaste(text);
  }

  // ---------- 장면 ----------
  var CSS = [
    '.ta409{position:fixed;left:-9999px;top:0;width:10px;height:10px;opacity:0;}',
    '.tag409{position:absolute;left:0;top:0;pointer-events:none !important;display:none;filter:drop-shadow(.4vmin .4vmin 0 var(--ink));}',
    '.tag409 canvas{display:block;image-rendering:pixelated;}',
    '.ants409{position:absolute;left:0;top:0;pointer-events:none !important;display:none;--d:calc(var(--u)*.45);',
    ' background:linear-gradient(90deg,var(--ink) 50%,var(--paper) 50%) 0 0/calc(var(--u)*1.6) var(--d) repeat-x,',
    ' linear-gradient(90deg,var(--ink) 50%,var(--paper) 50%) 0 100%/calc(var(--u)*1.6) var(--d) repeat-x,',
    ' linear-gradient(0deg,var(--ink) 50%,var(--paper) 50%) 0 0/var(--d) calc(var(--u)*1.6) repeat-y,',
    ' linear-gradient(0deg,var(--ink) 50%,var(--paper) 50%) 100% 0/var(--d) calc(var(--u)*1.6) repeat-y;',
    ' animation:ants409 .5s steps(4) infinite;}',
    '@keyframes ants409{to{background-position:calc(var(--u)*1.6) 0,calc(var(--u)*-1.6) 100%,0 calc(var(--u)*-1.6),100% calc(var(--u)*1.6);}}',
    '.ants409.in{animation:ants409 .5s steps(4) infinite,antsIn409 .16s steps(3) 1;}',
    '@keyframes antsIn409{from{outline:calc(var(--u)*.4) solid var(--paper);outline-offset:calc(var(--u)*1.2);}to{outline:0 solid transparent;outline-offset:0;}}',
    '.ghost409{position:absolute;pointer-events:none !important;border:calc(var(--u)*.5) solid var(--paper);box-shadow:0 0 0 calc(var(--u)*.3) var(--ink);animation:ghost409 .5s steps(5) forwards;}',
    '@keyframes ghost409{0%{transform:scale(1);opacity:1;}100%{transform:scale(1.25) translate(2%,-4%);opacity:0;}}',
    '.slot409{position:absolute;pointer-events:none !important;border:calc(var(--u)*.45) dashed var(--paper);box-shadow:0 0 0 calc(var(--u)*.25) var(--ink);animation:slot409 .32s steps(1) 5;}',
    '@keyframes slot409{50%{opacity:0;}}',
    '.edge409{position:absolute;left:30%;right:30%;bottom:0;height:9vh;background:transparent;border:0;cursor:pointer;padding:0;}',
    '.edge409 canvas{width:3vmin;height:auto;margin:auto;opacity:0;transition:opacity .2s steps(3);}',
    '.edge409:hover canvas,.edge409:focus-visible canvas{opacity:.9;}'
  ].join('\n');

  function buildDom() {
    var ov = document.getElementById('overlay');
    styleEl = H.el('style', null, document.head); styleEl.textContent = CSS;
    ta = H.el('textarea', 'ta409', document.body);
    ta.setAttribute('aria-hidden', 'true'); ta.tabIndex = -1; ta.spellcheck = false; ta.autocomplete = 'off';
    ta.addEventListener('input', function () { syncTa(); });
    tagEl = H.el('div', 'tag409', ov); tagCv = H.canvas(10, 10); tagEl.appendChild(tagCv);
    antsEl = H.el('div', 'ants409', ov);
    edgeBtn = H.el('button', 'edge409', ov);
    edgeBtn.type = 'button'; edgeBtn.setAttribute('aria-label', '복도');
    var cv = H.canvas(14, 8, function (c) { c.fillStyle = '#fff'; for (var i = 0; i < 6; i++) { c.fillRect(1 + i, 1 + i, 1, 1); c.fillRect(12 - i, 1 + i, 1, 1); } });
    cv.className = 'px'; cv.style.filter = 'drop-shadow(0 0 0 var(--ink))'; edgeBtn.appendChild(cv);
    edgeBtn.addEventListener('click', function () {
      if (H.input.locks || busy) return;
      H.sfx('step', { pan: -0.2 }); H.sfx('step', { pan: 0.2, delay: 0.22 });
      H.go('hall', { focus: ID });
    });
  }

  function build(ctx) {
    makeTex();
    rctx = ctx;
    var S = H.scene;
    var solved = H.progress.isSolved(H.hotel.state(), ID), open = L.isOpen(ctx.state);
    objs = []; nodes = {}; selected = null; clip = null; nextId = 1; busy = false; holeNodes = []; plugNodes = []; tagFlash = null; dragInfo = null; pasted = [];
    world = L.world({ min: BOUNDS.min, max: BOUNDS.max, max_bodies: 40 });

    S.ambient = [0.36, 0.42, 0.38]; S.fog = 0.02;
    S.look = { exposure: 1.05, gamma: 1, ao: 0.72, darkEdge: 0.35, bg: 0 };
    S.lamp = { on: true, intensity: 0.65, range: 3.0, color: [0.95, 1, 0.95], accent: 0.03, offset: 0.55, follow: 10 };
    S.shadow = { pos: [0, 2.7, 0.6], target: [0, 0.3, -1.4], fov: 110, range: 7, intensity: 0.9, color: [0.95, 1, 0.92], accent: 0.02 };

    // 방: 바닥·벽·천장(좌우 대칭)
    var floor = H.plane(4.0, 3.6, { up: true, name: 'floor', pos: [0, 0, -0.2], albedo: 0.58, repeat: [6, 5] }); floor.mat.map = tex.floor; S.add(floor);
    S.add(H.plane(4.0, 3.6, { name: 'ceiling', pos: [0, 2.6, -0.2], rot: [Math.PI / 2, 0, 0], albedo: 0.4 }));
    var back = H.plane(4.0, 2.6, { name: 'wallBack', pos: [0, 1.3, -2.0], albedo: 0.66, repeat: [7, 5] }); back.mat.map = tex.paper; S.add(back);
    [-1, 1].forEach(function (s) {
      var wl = H.plane(3.6, 2.6, { pos: [s * 2.0, 1.3, -0.2], rot: [0, -s * Math.PI / 2, 0], albedo: 0.6, repeat: [6, 5] }); wl.mat.map = tex.paper; S.add(wl);
      S.add(H.box(0.04, 0.08, 3.6, { pos: [s * 1.98, 0.04, -0.2], albedo: 0.3 }));
    });
    S.add(H.box(4.0, 0.08, 0.04, { pos: [0, 0.04, -1.98], albedo: 0.3 }));
    // 가운데 줄(대칭 축) 몰딩
    S.add(H.box(0.04, 2.6, 0.03, { pos: [0, 1.3, -1.985], albedo: 0.5 }));

    // 옷장(가운데)
    wardrobe = addObj('wardrobe', [0, 1.0, WARD_Z], { holes: true });
    ['doorL', 'doorR'].forEach(function (n, i) {
      var d = wardrobe.find(n);
      holeNodes[i] = d.data.hole; plugNodes[i] = d.data.plug;
      setPlug(i, !!ctx.state.holes[i] && !solved);
    });
    staticBox(wardrobe.pos, KINDS.wardrobe.half);
    if (open || solved) setDoors(1);

    // 좌우: 침대·베개·협탁·램프·액자
    [-1, 1].forEach(function (s) {
      var copy = s > 0 ? ' - 복사본' : '';
      addObj('bed', [s * 1.48, 0.25, -1.0], { tag: '침대' + copy });
      staticBox([s * 1.48, 0.25, -1.0], KINDS.bed.half);
      staticBox([s * 1.48, 0.6, -1.92], [0.48, 0.18, 0.04]);
      addObj('pillow', [s * 1.48, 0.57, -1.68], { tag: '베개' + copy });
      var ns = addObj('nightstand', [s * 0.83, 0.27, -1.78], { tag: '협탁' + copy });
      staticBox(ns.pos, KINDS.nightstand.half);
      var lamp = addObj('lamp', [s * 0.83, 0.75, -1.78], { tag: '램프' + copy });
      lamp.data.light = S.light({ pos: [s * 0.83, 0.98, -1.6], intensity: 0.7, range: 2.2, accent: 0.25, color: [1, 1, 0.85] });
      addObj('frame', [s * 1.48, 1.5, -1.97], { tag: '액자' + copy });
    });
    S.light({ pos: [0, 2.35, -0.5], intensity: 0.55, range: 4.0, accent: 0.04, color: [0.95, 1, 0.95] });
    // 천장 등(가운데)
    var ceil = H.group({ name: 'ceilLamp', pos: [0, 2.54, -0.5] });
    ceil.add(H.cyl(0.18, 0.1, 0.08, 16, { albedo: 0.9, glow: 0.3, emissive: 0.6 }));
    S.add(ceil);

    // 깔개·탁자·손잡이·주인 없는 꼬리표
    addObj('rug', [0, 0.012, -0.5], {});
    var table = addObj('table', [0, 0.15, -0.42], {});
    staticBox(table.pos, KINDS.table.half);
    if (!solved && !open && L.tableKnob(ctx.state)) {
      var kb = L.spawn(world, { id: 0, half: KINDS.knob.half, pos: [-0.17, 0.367, -0.42], keep: true }).body;
      kb.sleep = true;
      var knob = addObj('knob', kb.pos, {});
      knob.data.body = 0; nodes[0] = knob; knob.drag = dragFor(knob); knob.data.spin = [0, 0, 0];
    }
    orphanTag = null;
    if (!solved && !open) {
      orphanTag = addObj('tag', [0.17, 0.355, -0.4], { tag: '손잡이 - 복사본', rot: [-0.55, 0.3, 0] });
      orphanTag.data.empty = true;
      orphanTag.drag = tagDrag(orphanTag);
    }

    // 손님(옷장 안)
    guest = H.folk.make('copy', { scale: 1.0, name: 'guest', label: '복사본', onClick: function () { if (!busy && L.isOpen(rctx.state)) guestScene(); else H.folk.hop(guest); } });
    guest.pos = [0, 0.05, WARD_Z]; guest.visible = false; H.folk.idle(guest); S.add(guest);
    guest2 = H.folk.make('copy', { scale: 1.0, name: 'guest2' });
    guest2.visible = false; H.folk.idle(guest2); S.add(guest2);

    H.camera.set({ pos: CAM.pos, target: CAM.target, fov: 58, parallax: 0.08 });
    camK = camGoal = 0;
    buildDom();
    window.addEventListener('keydown', onKey, true);
    document.addEventListener('copy', onCopyEv);
    document.addEventListener('paste', onPasteEv);
    offs.push(H.on('emptyClick', function () { if (selected) { deselect(); H.sfx('tick'); } focusTa(); }));
    var stage = document.getElementById('stage');
    stage.addEventListener('pointerup', onStageUp);
    if (H.touch) H.hint.unsupported('touch');
  }
  function onStageUp() { setTimeout(focusTa, 0); }

  function update(dt, t) {
    if (!world) return;
    // 물리
    var evs = L.step(world, Math.min(dt, 1 / 30));
    evs.forEach(function (e) {
      var g = nodes[e.id]; if (!g) return;
      var K = KINDS[g.data.kind], v = H.clamp(e.speed / 6, 0.08, 1);
      H.sfx('thud409', { f: K.f, v: v, pan: H.clamp(g.pos[0] / 2.5, -1, 1) });
      if (e.speed > 2) squashLand(g, Math.min(0.22, e.speed * 0.03));
    });
    world.bodies.forEach(function (b) {
      var g = nodes[b.id]; if (!g) return;
      g.pos = b.pos.slice();
      var inner = g.data.inner, sp = g.data.spin || [0, 0, 0];
      if (!b.ground && !b.held && !b.sleep) {
        inner.rot = [inner.rot[0] + sp[0] * dt, inner.rot[1] + sp[1] * dt, inner.rot[2] + sp[2] * dt];
      } else {
        // 내려앉으면 똑바로(아래로 기울기만 풀고, 돌아간 방향은 반직각 단위로 맞춘다)
        var k = Math.min(1, dt * 14);
        inner.rot[0] += (0 - wrapA(inner.rot[0])) * k; inner.rot[0] = wrapA(inner.rot[0]);
        inner.rot[2] += (0 - wrapA(inner.rot[2])) * k; inner.rot[2] = wrapA(inner.rot[2]);
        var ty = Math.round(inner.rot[1] / Math.PI) * Math.PI;
        inner.rot[1] += (ty - inner.rot[1]) * k;
        if (b.ground) g.data.spin = [sp[0] * 0.5, sp[1] * 0.5, sp[2] * 0.5];
      }
    });
    // 끄는 손잡이가 빈 구멍 가까이 오면 구멍이 빛난다
    var nh = -1;
    if (dragInfo && dragInfo.g.data.kind === 'knob') nh = nearHole(dragInfo.g);
    holeNodes.forEach(function (h, i) {
      var want = i === nh ? 0.9 : 0, rim = h.parent.find('holeRim');
      rim.mat.glow += (want - rim.mat.glow) * Math.min(1, dt * 12);
    });
    // 꼬리표: 올린 것(또는 방금 붙여넣은 것)
    var hov = H.input.hover && objs.indexOf(H.input.hover) >= 0 ? H.input.hover : null;
    if (tagFlash) { tagFlash.t -= dt; if (tagFlash.t <= 0 || objs.indexOf(tagFlash.g) < 0) tagFlash = null; }
    if (tagFlash && (!hov || tagFlash.t > 0.5)) hov = tagFlash.g;   // 방금 붙여넣은 것의 이름을 먼저 보여 준다
    if (dragInfo) hov = dragInfo.g;
    if (H.input.locks && !dragInfo) hov = null;
    showTag(hov);
    placeAnts();
    // 카메라
    camK += (camGoal - camK) * Math.min(1, dt * 1.5);
    H.camera.pos = H.v3.lerp(CAM.pos, CAM_IN.pos, H.smooth(camK));
    H.camera.target = H.v3.lerp(CAM.target, CAM_IN.target, H.smooth(camK));
    if (guest && guest.visible) H.folk.look(guest, H.clamp(H.input.nx * 0.7, -1, 1));
  }
  function wrapA(a) { while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; return a; }
  function squashLand(g, a) {
    var inner = g.data.inner;
    if (g.data.squashing) return; g.data.squashing = true;
    H.anim(0.22, function (k, r) { var s = Math.sin(r * Math.PI) * a * (1 - r * 0.4); inner.scl = [1 + s * 0.7, 1 - s, 1 + s * 0.7]; }, { ease: 'linear', group: 'room' })
      .then(function () { inner.scl = [1, 1, 1]; g.data.squashing = false; });
  }

  function leave() {
    window.removeEventListener('keydown', onKey, true);
    document.removeEventListener('copy', onCopyEv);
    document.removeEventListener('paste', onPasteEv);
    var stage = document.getElementById('stage'); if (stage) stage.removeEventListener('pointerup', onStageUp);
    offs.forEach(function (f) { f(); }); offs = [];
    [ta, tagEl, antsEl, styleEl, edgeBtn].forEach(function (e) { if (e) e.remove(); });
    ghostEls.forEach(function (e) { e.remove(); }); ghostEls = [];
    ta = tagEl = antsEl = styleEl = edgeBtn = null;
    world = null; objs = []; nodes = {}; selected = null; dragInfo = null; busy = false; rctx = null; stamp = null;
  }

  // ---------- 힌트·대체 도구 ----------
  var isMac = H.isMac;
  function knobIcon(c, x, y, col) { c.fillStyle = col.ink; c.fillRect(x - 4, y - 4, 9, 9); c.fillStyle = col.paper; c.fillRect(x - 2, y - 2, 3, 3); c.fillStyle = col.ink; c.fillRect(x - 1, y + 5, 3, 4); c.fillRect(x - 3, y + 9, 7, 2); }
  var hints = [
    { draw: function (c, w, h, t, col) { // 1. 빈 구멍 둘과 손잡이 하나
      c.fillStyle = col.ink; c.fillRect(8, 6, 40, 50); c.fillStyle = col.paper; c.fillRect(10, 8, 17, 46); c.fillRect(29, 8, 17, 46);
      c.fillStyle = col.ink; c.fillRect(22, 28, 4, 4); c.fillRect(30, 28, 4, 4);
      c.strokeStyle = col.ink; c.lineWidth = 1; c.strokeRect(19.5, 25.5, 9, 9); c.strokeRect(27.5, 25.5, 9, 9);
      knobIcon(c, 62, 40, col);
      c.fillStyle = col.ink; c.fillRect(54, 52, 18, 2);
    } },
    { draw: function (c, w, h, t, col) { // 2. ⌘/Ctrl+C → V
      var m = isMac ? '⌘' : 'Ctrl', y1 = 6, y2 = 36, x = 4;
      x += H.glyph.key(c, x, y1, m, { ink: col.ink, fill: col.paper }) + 2; H.glyph.key(c, x, y1, 'C', { ink: col.ink, fill: col.paper });
      H.glyph.arrow(c, 38, 24, 38, 34, { ink: col.ink, head: 4 });
      x = 4; x += H.glyph.key(c, x, y2, m, { ink: col.ink, fill: col.paper }) + 2; H.glyph.key(c, x, y2, 'V', { ink: col.ink, fill: col.paper });
      // 오른쪽: 손잡이 둘
      knobIcon(c, 60, 14, col); knobIcon(c, 66, 40 + Math.round(Math.abs(Math.sin(t * 3)) * -6), col);
    } },
    { draw: function (c, w, h, t, col) { // 3. 고무도장
      var d = Math.max(0, Math.sin(t * 3)) * 6;
      c.fillStyle = col.ink; c.beginPath(); c.arc(38, 12 + d, 7, 0, 7); c.fill();
      c.fillRect(35, 18 + d, 6, 12); c.fillRect(26, 30 + d, 24, 8);
      c.fillStyle = col.paper; c.fillRect(36, 9 + d, 3, 3);
      c.fillStyle = col.ink; c.fillRect(20, 50, 36, 2);
      if (d > 5) { knobIcon(c, 16, 40, col); knobIcon(c, 60, 40, col); }
    } }
  ];
  function fallback() {
    if (stamp || !world) return;
    var p = [0.3, 0.38, -0.5];
    stamp = addObj('stamp', p, { tag: '고무도장' });
    stamp.label = '고무도장';
    stamp.onClick = function () {
      if (busy) return;
      var inner = stamp.data.inner;
      H.anim(0.2, function (k, r) { inner.pos[1] = -Math.sin(r * Math.PI) * 0.05; }, { ease: 'linear', group: 'room' });
      H.sfx('stamp');
      var g = selected && selected !== stamp ? selected : null;
      if (!g) { H.sfx('blocked', { delay: 0.05 }); return; }
      var K = KINDS[g.data.kind], wp = g.worldPos();
      clip = { kind: g.data.kind, name: g.data.tagName, src: g };
      ghost(g); flash(g);
      var pos = [H.clamp(wp[0] + 0.25, -2, 2), Math.min(BOUNDS.max[1] - K.half[1], wp[1] + K.half[1] * 2 + 0.5), H.clamp(wp[2] + 0.3, -2.2, 0.8)];
      pos = L.pasteSpot(srcBox(g), K.half, pos, BOUNDS);
      pasted.push(spawnClone(g.data.kind, L.copyName(g.data.tagName, takenNames()), pos, [(Math.random() - 0.5) * 0.6, 1.2, 0.3]).data.body);
    };
    staticBox(p, KINDS.stamp.half);
    H.sfx('pop');
  }

  H.room({
    id: ID,
    palette: { ink: '#0b1410', paper: '#bfe3c6', accent: '#f4ff8a' },
    cursor: 'copy',
    initialState: function () { return L.create(); },
    hints: hints,
    fallback: fallback,
    ambient: H.audio.roomTone(560, 0.011),
    build: build,
    enter: function (ctx) {
      setTimeout(focusTa, 50);
      var solved = H.progress.isSolved(H.hotel.state(), ID);
      if (L.isOpen(ctx.state) && !solved) H.after(0.6, function () { if (rctx === ctx) { camGoal = 1; guestScene(); } });
    },
    update: update,
    leave: leave
  });
})();
