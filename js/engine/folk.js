// 커서 손님 3D 모델. 커서 모양 다각형을 두께 있게 압출하고 작은 눈 두 개와 소품을 붙인다.
// H.folk.make(kind, { scale, prop }) → 그룹 노드(발밑이 원점). 높이는 대략 scale 미터.
(function () {
  'use strict';
  var F = H.folk = {};
  var U = 1 / 20;            // 격자 한 칸 = 1/20 (높이 20칸 ≈ 1)
  var BODY = 0.96, INK = 0.05, DEPTH = 3;

  // 격자(위가 0, 아래로 증가) 점 목록 → 위가 +y인 좌표. ox: 가로 중심, h: 전체 높이
  function pts(list, ox, h) { return list.map(function (p) { return [(p[0] - ox) * U, (h - p[1]) * U]; }); }
  function body(shape, o) {
    o = o || {};
    return H.extrude(shape, (o.depth || DEPTH) * U, { holes: o.holes, albedo: o.albedo != null ? o.albedo : BODY, emissive: o.emissive != null ? o.emissive : 0.22, name: o.name || 'shape' });
  }
  function eyes(x0, x1, y, z, o) {
    o = o || {};
    var g = H.group({ name: 'eyes', pos: [0, y, z] });
    var w = (o.w || 1.0) * U, h = (o.h || 1.5) * U;
    g.add(H.box(w, h, 0.6 * U, { name: 'eyeL', pos: [x0, 0, 0], albedo: INK, unlit: true }));
    g.add(H.box(w, h, 0.6 * U, { name: 'eyeR', pos: [x1, 0, 0], albedo: INK, unlit: true }));
    g.data.base = [x0, x1];
    return g;
  }
  var zf = DEPTH / 2 * U + 0.2 * U; // 앞면 바로 앞

  // ---------- 모양 ----------
  var ARROW = [[0, 0], [0, 16], [4, 12.5], [7, 18.5], [9.5, 17.5], [6.5, 11.5], [11.5, 11.5]];
  function arrow(g, o) {
    var b = body(pts(ARROW, 5, 19));
    g.add(b);
    g.add(eyes(-2.6 * U, 0.2 * U, (19 - 8.6) * U, zf));
    return { top: [(0 - 5) * U, 19 * U], h: 19 };
  }
  var HAND = [[5, 1], [6, 0], [7, 0], [8, 1], [8, 7], [9, 6], [10, 6], [11, 7], [11, 8], [12, 7], [13, 7], [14, 8], [14, 9], [15, 9], [16, 10], [16, 16], [15, 19], [14, 21], [6, 21], [5, 19], [2, 15], [0, 12], [0, 11], [1, 10], [2, 10], [5, 13]];
  var SHAPES = {
    'default': arrow,
    text: function (g) {
      var I = [[0, 0], [8, 0], [8, 2], [5.6, 2], [5.6, 22], [8, 22], [8, 24], [0, 24], [0, 22], [2.4, 22], [2.4, 2], [0, 2]];
      g.add(body(pts(I, 4, 24)));
      g.add(eyes(-0.75 * U, 0.75 * U, (24 - 8) * U, zf, { w: 0.8, h: 1.3 }));
      return { h: 24, top: [0, 24 * U] };
    },
    move: function (g) {
      var M = [[11, 0], [15.5, 4.5], [12.5, 4.5], [12.5, 9.5], [17.5, 9.5], [17.5, 6.5], [22, 11], [17.5, 15.5], [17.5, 12.5], [12.5, 12.5], [12.5, 17.5], [15.5, 17.5], [11, 22], [6.5, 17.5], [9.5, 17.5], [9.5, 12.5], [4.5, 12.5], [4.5, 15.5], [0, 11], [4.5, 6.5], [4.5, 9.5], [9.5, 9.5], [9.5, 4.5], [6.5, 4.5]];
      g.add(body(pts(M, 11, 22)));
      g.add(H.cyl(3.6 * U, 3.6 * U, (DEPTH + 0.6) * U, 20, { name: 'hub', pos: [0, 11 * U, 0], rot: [Math.PI / 2, 0, 0], albedo: BODY, emissive: 0.22 }));
      g.add(eyes(-1.2 * U, 1.2 * U, 11.6 * U, zf + 0.3 * U, { w: 0.9, h: 1.3 }));
      return { h: 22, top: [0, 22 * U] };
    },
    'not-allowed': function (g) {
      var R = 10, r = 7.4, cy = 10;
      var ring = H.extrude(H.geo.circle(R * U, 32), DEPTH * U, { holes: [H.geo.circle(r * U, 32)], albedo: 0.3, emissive: 0.1, name: 'shape' });
      ring.pos = [0, cy * U, 0]; g.add(ring);
      var face = H.cyl(r * U, r * U, (DEPTH - 0.8) * U, 32, { name: 'face', pos: [0, cy * U, 0], rot: [Math.PI / 2, 0, 0], albedo: BODY, emissive: 0.22 });
      g.add(face);
      g.add(H.box(2.6 * U, 15.6 * U, (DEPTH + 0.2) * U, { name: 'slash', pos: [0, cy * U, 0], rot: [0, 0, Math.PI / 4], albedo: 0.3, emissive: 0.1 }));
      g.add(eyes(1.4 * U, 4.2 * U, (cy + 3.6) * U, zf - 0.2 * U, { w: 1.0, h: 1.4 }));
      return { h: 20, top: [0, 20 * U] };
    },
    wait: function (g) {
      var prof = [[0, 1.6], [5, 1.6], [5.2, 3.5], [3.8, 7], [1.3, 9.6], [1.3, 10.4], [3.8, 13], [5.2, 16.5], [5, 18.4], [0, 18.4]].map(function (p) { return [p[0] * U, p[1] * U]; });
      g.add(H.lathe(prof, 20, { name: 'shape', albedo: BODY, emissive: 0.22 }));
      g.add(H.cyl(6.4 * U, 6.4 * U, 1.6 * U, 20, { name: 'capB', pos: [0, 0.8 * U, 0], albedo: 0.28, emissive: 0.05 }));
      g.add(H.cyl(6.4 * U, 6.4 * U, 1.6 * U, 20, { name: 'capT', pos: [0, 19.2 * U, 0], albedo: 0.28, emissive: 0.05 }));
      g.add(H.cyl(4.2 * U, 0.6 * U, 3 * U, 16, { name: 'sand', pos: [0, 3.4 * U, 0], albedo: 0.5, glow: 0.0, castShadow: false }));
      g.add(eyes(-1.4 * U, 1.4 * U, 14.4 * U, 4.65 * U, { w: 0.9, h: 1.3 }));
      return { h: 20, top: [0, 20 * U] };
    },
    'zoom-in': function (g) {
      var cx = 0, cy = 13;
      var ring = H.extrude(H.geo.circle(7 * U, 32), DEPTH * U, { holes: [H.geo.circle(5.2 * U, 32)], albedo: 0.3, emissive: 0.1, name: 'shape' });
      ring.pos = [cx, cy * U, 0]; g.add(ring);
      g.add(H.cyl(5.2 * U, 5.2 * U, (DEPTH - 1) * U, 32, { name: 'lens', pos: [cx, cy * U, 0], rot: [Math.PI / 2, 0, 0], albedo: BODY, emissive: 0.25 }));
      g.add(H.box(2.8 * U, 8 * U, (DEPTH + 0.4) * U, { name: 'handle', pos: [4.3 * U, 3.6 * U, 0], rot: [0, 0, 0.72], albedo: 0.3, emissive: 0.08 }));
      var plus = H.group({ name: 'plus', pos: [0, (cy - 2.2) * U, zf - 0.4 * U] });
      plus.add(H.box(3.4 * U, 0.9 * U, 0.5 * U, { albedo: INK, unlit: true }));
      plus.add(H.box(0.9 * U, 3.4 * U, 0.5 * U, { albedo: INK, unlit: true }));
      g.add(plus);
      g.add(eyes(-1.5 * U, 1.5 * U, (cy + 2) * U, zf - 0.4 * U, { w: 0.9, h: 1.3 }));
      return { h: 20, top: [0, 20 * U] };
    },
    pointer: function (g) {
      g.add(body(pts(HAND, 8, 21)));
      g.add(eyes(0.6 * U, 3.2 * U, (21 - 14) * U, zf));
      return { h: 21, top: [(6.5 - 8) * U, 21 * U] };
    },
    copy: function (g) {
      var r = arrow(g);
      var badge = H.group({ name: 'badge', pos: [5.5 * U, 2.8 * U, 0.6 * U] });
      badge.add(H.cyl(3.4 * U, 3.4 * U, (DEPTH + 0.4) * U, 20, { rot: [Math.PI / 2, 0, 0], albedo: 0.3, emissive: 0.1 }));
      badge.add(H.box(3.6 * U, 1.1 * U, 0.6 * U, { pos: [0, 0, (DEPTH / 2 + 0.4) * U], albedo: BODY, emissive: 0.3 }));
      badge.add(H.box(1.1 * U, 3.6 * U, 0.6 * U, { pos: [0, 0, (DEPTH / 2 + 0.4) * U], albedo: BODY, emissive: 0.3 }));
      g.add(badge);
      return r;
    },
    progress: function (g) {
      var r = arrow(g);
      var sp = H.group({ name: 'spinner', pos: [6.8 * U, 3.2 * U, 0] });
      for (var i = 0; i < 8; i++) {
        var a = i / 8 * H.TAU;
        sp.add(H.box(1.4 * U, 1.4 * U, 1.4 * U, { pos: [Math.cos(a) * 3 * U, Math.sin(a) * 3 * U, 0], albedo: 0.2 + 0.75 * (i / 7), emissive: 0.15 }));
      }
      g.add(sp);
      g.data.spin = sp;
      return r;
    },
    help: function (g) {
      var r = arrow(g);
      // 물음표: 굵은 호 + 줄기 + 점
      var arc = [], cx = 13.5, cy = 13.5, R0 = 2, R1 = 4.2;
      for (var k = 0; k <= 12; k++) { var a = Math.PI * 1.05 - k / 12 * Math.PI * 1.45; arc.push([cx + Math.cos(a) * R1, cy + Math.sin(a) * R1]); }
      for (k = 12; k >= 0; k--) { a = Math.PI * 1.05 - k / 12 * Math.PI * 1.45; arc.push([cx + Math.cos(a) * R0, cy + Math.sin(a) * R0]); }
      var q = H.group({ name: 'question', pos: [-5 * U, 0, 0] });
      q.add(H.extrude(arc.map(function (p) { return [p[0] * U, (p[1] - 6) * U]; }), DEPTH * U, { albedo: BODY, emissive: 0.22 }));
      q.add(H.box(2.2 * U, 3 * U, DEPTH * U, { pos: [14.5 * U, 4.6 * U, 0], albedo: BODY, emissive: 0.22 }));
      q.add(H.box(2.2 * U, 2.2 * U, DEPTH * U, { pos: [14.5 * U, 1.4 * U, 0], albedo: BODY, emissive: 0.22 }));
      g.add(q);
      return r;
    },
    none: function (g) { return { h: 20, top: [0, 20 * U] }; }
  };

  // ---------- 소품 ----------
  var PROPS = {
    bowtie: function (g, info) {
      var b = H.group({ name: 'prop', pos: [0, (24 - 4.4) * U, zf + 0.2 * U] });
      var wing = [[0, 0], [3.4, 1.8], [3.4, -1.8]];
      b.add(H.extrude(wing.map(function (p) { return [p[0] * U, p[1] * U]; }), 0.8 * U, { albedo: 0.12 }));
      b.add(H.extrude(wing.map(function (p) { return [-p[0] * U, p[1] * U]; }), 0.8 * U, { albedo: 0.12 }));
      b.add(H.box(1.3 * U, 1.5 * U, 1.1 * U, { albedo: 0.12 }));
      g.add(b);
    },
    armband: function (g) {
      var a = H.group({ name: 'prop', pos: [-8.7 * U, 10 * U, 0] });
      a.add(H.box(3.6 * U, 3.4 * U, (DEPTH + 1) * U, { albedo: 0.75, emissive: 0.1 }));
      a.add(H.box(3.7 * U, 0.9 * U, (DEPTH + 1.1) * U, { albedo: 0.1 }));
      g.add(a);
    },
    twoHats: function (g, info) {
      function hat(pos, rot) {
        var prof = [[0, 0], [3.2, 0], [3.2, 0.5], [2.1, 0.6], [2.1, 2.6], [1.6, 3.5], [0, 3.7]].map(function (p) { return [p[0] * U, p[1] * U]; });
        return H.lathe(prof, 18, { pos: pos, rot: rot, albedo: 0.18, emissive: 0.03 });
      }
      var p = H.group({ name: 'prop' });
      p.add(hat([-4.6 * U, 18.6 * U, 0], [0, 0, 0.35]));
      p.add(hat([5.5 * U, 6.0 * U, 0.6 * U], [0, 0, -0.15]));
      g.add(p);
    },
    nightcap: function (g) {
      var p = H.group({ name: 'prop', pos: [-4.2 * U, 18.4 * U, 0], rot: [0, 0, 0.5] });
      p.add(H.cyl(2.9 * U, 2.9 * U, 1.2 * U, 16, { albedo: 0.95, emissive: 0.15 }));
      var cone = H.group({ pos: [0, 0.6 * U, 0], rot: [0, 0, -0.9] });
      cone.add(H.cyl(2.7 * U, 0.4 * U, 6.5 * U, 16, { pos: [0, 3.2 * U, 0], albedo: 0.45 }));
      cone.add(H.sphere(1.1 * U, 10, 6, { pos: [0, 6.6 * U, 0], albedo: 0.95, emissive: 0.2 }));
      p.add(cone);
      g.add(p);
    },
    luggage: function (g) {
      var p = H.group({ name: 'prop', pos: [-9 * U, 4 * U, 1 * U] });
      p.add(H.box(7 * U, 5.4 * U, 2.6 * U, { albedo: 0.42 }));
      p.add(H.box(7.1 * U, 0.8 * U, 2.7 * U, { pos: [0, 1 * U, 0], albedo: 0.15 }));
      p.add(H.box(2.6 * U, 0.7 * U, 0.7 * U, { pos: [0, 3.1 * U, 0], albedo: 0.15 }));
      p.add(H.box(4.4 * U, 3.4 * U, 3.4 * U, { pos: [0.6 * U, 4.4 * U + 0.1 * U, 0], albedo: 0.7, rot: [0, 0.2, 0] }));
      p.add(H.box(4.5 * U, 0.5 * U, 3.5 * U, { pos: [0.6 * U, 5.0 * U, 0], albedo: 0.2, rot: [0, 0.2, 0] }));
      g.add(p);
    },
    scarf: function (g) {
      var p = H.group({ name: 'prop', pos: [0, 10 * U, 0] });
      p.add(H.cyl(2.3 * U, 2.3 * U, 1.8 * U, 16, { albedo: 0.35 }));
      var tail = H.box(1.6 * U, 5 * U, 0.6 * U, { pos: [1.6 * U, -2.4 * U, 2.1 * U], rot: [0.15, 0, 0.25], albedo: 0.35 });
      p.add(tail);
      p.add(H.box(1.7 * U, 0.5 * U, 0.7 * U, { pos: [1.9 * U, -3.6 * U, 2.15 * U], rot: [0.15, 0, 0.25], albedo: 0.9 }));
      g.add(p);
    },
    bigBag: function (g) {
      var p = H.group({ name: 'prop', pos: [-8 * U, 5 * U, 1.5 * U], rot: [0, 0.2, 0.05] });
      p.add(H.box(9 * U, 10 * U, 6 * U, { albedo: 0.6 }));
      p.add(H.box(9.1 * U, 1 * U, 6.1 * U, { albedo: 0.12 }));
      p.add(H.box(1 * U, 10.1 * U, 6.1 * U, { albedo: 0.12 }));
      p.add(H.box(3 * U, 1.6 * U, 1.6 * U, { pos: [0, 5.6 * U, 0], rot: [0, 0, 0.5], albedo: 0.12 }));
      g.add(p);
    },
    bandage: function (g) {
      var p = H.group({ name: 'prop', pos: [-2.4 * U, 13.6 * U, zf + 0.3 * U] });
      p.add(H.box(4.6 * U, 1.3 * U, 0.4 * U, { rot: [0, 0, 0.6], albedo: 0.85, emissive: 0.15 }));
      p.add(H.box(4.6 * U, 1.3 * U, 0.4 * U, { rot: [0, 0, -0.6], albedo: 0.85, emissive: 0.15 }));
      p.add(H.box(0.5 * U, 0.5 * U, 0.6 * U, { pos: [0, 0, 0.1 * U], albedo: 0.2 }));
      g.add(p);
    },
    teapot: function (g) {
      var p = H.group({ name: 'prop', pos: [-8.6 * U, 0, 1.5 * U] });
      var prof = [[0, 0], [3, 0], [3.9, 1.6], [4, 3], [3.2, 4.4], [1.6, 5], [0, 5.1]].map(function (q) { return [q[0] * U, q[1] * U]; });
      p.add(H.lathe(prof, 18, { albedo: 0.85, emissive: 0.1 }));
      p.add(H.sphere(0.8 * U, 8, 5, { pos: [0, 5.5 * U, 0], albedo: 0.3 }));
      p.add(H.cyl(0.8 * U, 0.5 * U, 4 * U, 10, { pos: [-4.3 * U, 3.4 * U, 0], rot: [0, 0, 0.9], albedo: 0.85 }));
      p.add(H.extrude(H.geo.circle(2 * U, 16), 0.9 * U, { holes: [H.geo.circle(1.1 * U, 16)], pos: [4 * U, 2.6 * U, 0], albedo: 0.85 }));
      g.add(p);
    },
    hardhat: function (g) {
      var p = H.group({ name: 'prop', pos: [-1.5 * U, 20.4 * U, 0], rot: [0, 0, 0.12] });
      var yellow = [1, 0.84, 0.12];
      p.add(H.sphere(3.6 * U, 16, 6, { hemi: true, albedo: yellow, emissive: 0.15 }));
      p.add(H.cyl(4.6 * U, 4.6 * U, 0.6 * U, 18, { pos: [0.6 * U, 0, 0], albedo: yellow, emissive: 0.15 }));
      p.add(H.box(0.9 * U, 0.6 * U, 7.4 * U, { pos: [0, 3.1 * U, 0], albedo: [0.9, 0.7, 0.05] }));
      g.add(p);
    }
  };
  var DEFAULT_PROP = { text: 'bowtie', 'not-allowed': 'armband', copy: 'twoHats', 'default': 'nightcap', move: 'luggage', wait: 'scarf', 'zoom-in': 'bigBag', progress: 'bandage', help: 'teapot', pointer: 'hardhat' };
  // 새 손님 모양·소품 등록(다른 게임용). shapeFn(bodyGroup, o) → { h, top }. 격자 한 칸 = F.U
  F.U = U; F.DEPTH = DEPTH;
  F.tools = { pts: pts, body: body, eyes: eyes, front: zf };
  F.define = function (kind, shapeFn, defaultProp) { SHAPES[kind] = shapeFn; if (defaultProp !== undefined) DEFAULT_PROP[kind] = defaultProp; if (F.KINDS.indexOf(kind) < 0) F.KINDS.push(kind); };
  F.defineProp = function (name, fn) { PROPS[name] = fn; F.PROPS = Object.keys(PROPS); };
  F.KINDS = ['text', 'not-allowed', 'copy', 'default', 'move', 'wait', 'zoom-in', 'progress', 'help', 'pointer'];
  F.PROPS = Object.keys(PROPS);

  // 손님 만들기. o: { scale(높이 미터, 기본 0.6), prop(소품 이름|false), name, onClick, label }
  F.make = function (kind, o) {
    o = o || {};
    var root = H.group({ name: o.name || ('folk-' + kind), onClick: o.onClick, label: o.label, pickable: !!o.onClick, pos: o.pos, rot: o.rot });
    var s = o.scale || 0.6;
    var bodyG = H.group({ name: 'body', scl: s });
    var sh = SHAPES[kind] || SHAPES['default'];
    var info = sh(bodyG, o) || {};
    var pn = o.prop === undefined ? DEFAULT_PROP[kind] : o.prop;
    if (pn && PROPS[pn]) PROPS[pn](bodyG, info);
    root.add(bodyG);
    root.data.kind = kind; root.data.body = bodyG; root.data.eyes = bodyG.find('eyes'); root.data.scale = s;
    root.data.t = H.rand() * 10; root.data.bob = 0; root.data.blinkT = 2 + H.rand() * 3;
    if (kind === 'none') bodyG.visible = false;
    return root;
  };

  // ---------- 공통 움직임 ----------
  // 둥실거림 + 눈 깜빡임(+ 빙글빙글). 매 프레임 g.update로 돈다. o: { bob(미터), speed }
  F.idle = function (g, o) {
    o = o || {};
    var amp = o.bob != null ? o.bob : 0.03, sp = o.speed || 1.6;
    var prev = g.update;
    g.update = function (dt, t) {
      if (prev && prev !== g.update) prev(dt, t);
      var d = g.data; d.t += dt;
      var b = d.body, rm = H.prefs.reduceMotion ? 0 : 1;
      b.pos[1] = (Math.sin(d.t * sp) * 0.5 + 0.5) * amp * rm + (d.lift || 0);
      b.rot[2] = Math.sin(d.t * sp * 0.5) * 0.04 * rm + (d.tilt || 0);
      // 깜빡임
      d.blinkT -= dt;
      if (d.eyes) d.eyes.scl[1] = d.blinkT < 0.12 && d.blinkT > 0 ? 0.15 : 1;
      if (d.blinkT <= 0) d.blinkT = 2.2 + H.rand() * 3.5;
      if (d.spin) d.spin.rot[2] -= dt * 4 * (rm || 0.3);
    };
    return g;
  };
  // 눈 돌리기(-1~1)
  F.look = function (g, dx, dy) {
    var e = g.data.eyes; if (!e) return;
    e.pos[0] = (dx || 0) * 0.6 * U; e.pos[1] = e.pos[1] + 0; e.data.dy = dy;
  };
  // 폴짝. 높이(미터)
  F.hop = function (g, h, dur) {
    h = h || 0.12; dur = dur || 0.32;
    var b = g.data;
    return H.anim(dur, function (k, r) { b.lift = Math.sin(r * Math.PI) * h; b.body.scl[1] = b.scale * (1 + Math.sin(r * Math.PI) * 0.08); }, { ease: 'linear', group: 'room' })
      .then(function () { b.lift = 0; b.body.scl[1] = b.scale; });
  };
  // 걸어서(뒤뚱 폴짝) 목표 위치로
  F.walkTo = function (g, to, dur, o) {
    o = o || {};
    dur = dur || 1.2;
    var from = g.pos.slice(), d = g.data, hops = Math.max(2, Math.round(dur / 0.28));
    if (o.face !== false) { var dx = to[0] - from[0], dz = to[2] - from[2]; if (Math.abs(dx) + Math.abs(dz) > 1e-3) g.rot[1] = Math.atan2(dx, dz) * 0.4; }
    if (o.sound !== false) for (var i = 0; i < hops; i++) H.sfx('step', { delay: i * dur / hops, pan: H.clamp(from[0] / 3, -1, 1) });
    return H.anim(dur, function (k, r) {
      for (var a = 0; a < 3; a++) g.pos[a] = from[a] + (to[a] - from[a]) * k;
      var ph = r * hops * Math.PI;
      d.lift = Math.abs(Math.sin(ph)) * 0.05; d.tilt = Math.sin(ph) * 0.12;
    }, { ease: 'linear', group: 'room' }).then(function () { d.lift = 0; d.tilt = 0; });
  };
  // 걸어 나가기: 방향(dir [x,z])으로 dist만큼 가며 작아지다 사라짐
  F.walkOut = function (g, dir, dist, dur) {
    dir = dir || [1, 0]; dist = dist || 2; dur = dur || 1.6;
    var to = [g.pos[0] + dir[0] * dist, g.pos[1], g.pos[2] + dir[1] * dist];
    var s0 = g.scl.slice();
    var p = F.walkTo(g, to, dur);
    H.anim(dur, function (k) { var f = k < 0.7 ? 1 : 1 - (k - 0.7) / 0.3; g.scl = [s0[0] * f, s0[1] * f, s0[2] * f]; }, { ease: 'linear', group: 'room' });
    return p.then(function () { g.visible = false; g.scl = s0; });
  };
  // 나타나기(있던 자리에서 쑥 커짐)
  F.appear = function (g, dur) {
    g.visible = true; var s0 = g.scl.slice(); dur = dur || 0.4;
    H.sfx('pop');
    return H.anim(dur, function (k) { var f = H.ease.back(k); g.scl = [s0[0] * f, s0[1] * f, s0[2] * f]; }, { ease: 'linear', group: 'room' });
  };
  // 사라지기(쏙)
  F.vanish = function (g, dur) {
    var s0 = g.scl.slice(); dur = dur || 0.3;
    return H.anim(dur, function (k) { var f = 1 - k; g.scl = [s0[0] * f, s0[1] * f * (1 + k), s0[2] * f]; }, { ease: 'in', group: 'room' }).then(function () { g.visible = false; g.scl = s0; });
  };
  // 고개(몸) 돌리기
  F.face = function (g, yaw, dur) { return H.tween(g.rot, { 1: yaw }, dur || 0.3, { group: 'room' }); };
})();
