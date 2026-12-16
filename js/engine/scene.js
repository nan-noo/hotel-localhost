// 장면과 물체(노드), 카메라, 광선 검사.
(function () {
  'use strict';
  var m4 = H.m4, v3 = H.v3;
  var nextId = 1;

  // 물체. o에 넣을 수 있는 것은 docs/engine-api.md "물체" 참고.
  function Node(o) {
    o = o || {};
    this.id = nextId++; if (nextId > 60000) nextId = 1;
    this.name = o.name || '';
    this.pos = (o.pos || [0, 0, 0]).slice();
    this.rot = (o.rot || [0, 0, 0]).slice();
    this.scl = typeof o.scl === 'number' ? [o.scl, o.scl, o.scl] : (o.scl || [1, 1, 1]).slice();
    this.geo = o.geo || null;
    this.mat = {
      albedo: o.albedo != null ? o.albedo : 0.8,   // 밝기(0~1) 또는 [r,g,b](색 모드에서 씀)
      emissive: o.emissive || 0,                    // 스스로 빛남(0~1)
      glow: o.glow || 0,                            // 강조색으로 빛남(0~1)
      map: o.map || null,                           // H.tex 결과(캔버스 텍스처)
      mapGlow: !!o.mapGlow,                         // 텍스처 밝기만큼 glow
      unlit: !!o.unlit, twoSided: !!o.twoSided,
      outline: o.outline !== false, castShadow: o.castShadow !== false
    };
    this.visible = o.visible !== false;
    this.children = []; this.parent = null;
    this.onClick = o.onClick || null; this.onHover = o.onHover || null;
    this.pickable = o.pickable != null ? o.pickable : !!(o.onClick || o.drag);
    this.label = o.label || '';          // 키보드 접근용 이름(aria-label)
    this.cursor = o.cursor || null;      // 이 물체 위 커서(기본 pointer, 끌기면 grab)
    this.drag = o.drag || null;
    this.update = o.update || null;      // function(dt, t) 매 프레임
    this.hover = 0;                      // 올림 반응(0~1, 엔진이 바꿈)
    this.hoverOutline = o.hoverOutline !== false; // false면 올려도 외곽선 강조 없이 살짝 밝아지기만
    this.world = m4.ident();
    this.data = o.data || {};
    if (o.children) o.children.forEach(this.add, this);
  }
  Node.prototype.add = function (c) {
    if (Array.isArray(c)) { c.forEach(this.add, this); return this; }
    if (c.parent) c.parent.remove(c);
    c.parent = this; this.children.push(c); return this;
  };
  Node.prototype.remove = function (c) {
    if (!c) { if (this.parent) this.parent.remove(this); return this; }
    var i = this.children.indexOf(c); if (i >= 0) this.children.splice(i, 1); c.parent = null; return this;
  };
  Node.prototype.find = function (name) {
    if (this.name === name) return this;
    for (var i = 0; i < this.children.length; i++) { var r = this.children[i].find(name); if (r) return r; }
    return null;
  };
  Node.prototype.walk = function (fn) { fn(this); for (var i = 0; i < this.children.length; i++) this.children[i].walk(fn); };
  Node.prototype.set = function (o) {
    for (var k in o) {
      if (k === 'albedo' || k === 'emissive' || k === 'glow' || k === 'map' || k === 'unlit' || k === 'outline') this.mat[k] = o[k];
      else if (k === 'scl' && typeof o[k] === 'number') this.scl = [o[k], o[k], o[k]];
      else this[k] = o[k];
    }
    return this;
  };
  // 자식까지 같은 재질 값을 바꾼다
  Node.prototype.setAll = function (o) { this.walk(function (n) { for (var k in o) n.mat[k] = o[k]; }); return this; };
  Node.prototype.worldPos = function () { return [this.world[12], this.world[13], this.world[14]]; };
  Node.prototype.updateWorld = function (pm) {
    var l = m4.trs(this.pos, this.rot, this.scl);
    this.world = pm ? m4.mul(pm, l) : l;
    for (var i = 0; i < this.children.length; i++) this.children[i].updateWorld(this.world);
  };
  H.Node = Node;

  // ---------- 만들기 지름길 ----------
  H.obj = function (o) { return new Node(o); };
  H.group = function (o, kids) { var n = new Node(o); if (kids) n.add(kids); return n; };
  function mk(geo, o) { o = o || {}; o.geo = geo; return new Node(o); }
  H.box = function (w, h, d, o) { return mk(H.geo.box(w, h, d, o), o); };
  H.cyl = function (r0, r1, h, seg, o) { return mk(H.geo.cylinder(r0, r1, h, seg, o), o); };
  H.sphere = function (r, seg, rings, o) { return mk(H.geo.sphere(r, seg, rings, o), o); };
  H.plane = function (w, h, o) { return mk(H.geo.plane(w, h, o), o); };
  H.lathe = function (pts, seg, o) { return mk(H.geo.lathe(pts, seg, o), o); };
  H.extrude = function (shape, depth, o) { return mk(H.geo.extrude(shape, depth, o), o); };

  // ---------- 장면 ----------
  // H.scene: 지금 방의 장면. 방이 바뀔 때 엔진이 비운다.
  var scene = H.scene = {
    root: new Node({ name: 'root' }),
    lights: [],           // 점광 목록 { pos, color, intensity, range, accent }
    ambient: 0.25,        // 주변광(숫자 또는 [r,g,b])
    fog: 0,               // 거리 어둡게(0이면 없음)
    shadow: null,         // { pos, target, fov, range, intensity, color, accent } 그림자 드리우는 스포트 빛 하나
    lamp: { on: true, intensity: 1.0, range: 4.5, color: [1, 0.95, 0.85], accent: 0, offset: 0.7, follow: 10 },
    look: { exposure: 1, gamma: 1, ao: 0.6, darkEdge: 0.35, bg: 0 },
    add: function (n) { scene.root.add(n); return n; },
    remove: function (n) { scene.root.remove(n); },
    find: function (name) { return scene.root.find(name); },
    light: function (o) {
      var l = { pos: o.pos || [0, 2, 0], color: o.color || [1, 0.95, 0.85], intensity: o.intensity != null ? o.intensity : 1, range: o.range || 6, accent: o.accent || 0, on: o.on !== false };
      scene.lights.push(l); return l;
    },
    clear: function () {
      scene.root = new Node({ name: 'root' }); scene.lights = []; scene.ambient = 0.25; scene.fog = 0; scene.shadow = null;
      scene.lamp = { on: true, intensity: 1.0, range: 4.5, color: [1, 0.95, 0.85], accent: 0, offset: 0.7, follow: 10 };
      scene.look = { exposure: 1, gamma: 1, ao: 0.6, darkEdge: 0.35, bg: 0 };
      scene.lampPos = [0, 1.5, 2];
    },
    lampPos: [0, 1.5, 2]
  };

  // ---------- 카메라 ----------
  // pos/target을 바꾸면 된다. parallax: 마우스를 따라 움직이는 양(미터)
  var cam = H.camera = {
    pos: [0, 1.6, 4], target: [0, 1.4, 0], fov: 50, near: 0.05, far: 80, parallax: 0.08, up: [0, 1, 0],
    view: m4.ident(), proj: m4.ident(), vp: m4.ident(), inv: m4.ident(), eye: [0, 1.6, 4], aspect: 1,
    mouse: [0, 0], _m: [0, 0],
    set: function (o) { for (var k in o) cam[k] = Array.isArray(o[k]) ? o[k].slice() : o[k]; },
    // 화면 좌표(-1~1)에서 나가는 광선
    ray: function (nx, ny) {
      var a = m4.point(cam.inv, [nx, ny, -1]), b = m4.point(cam.inv, [nx, ny, 1]);
      return { o: a, d: v3.norm(v3.sub(b, a)) };
    },
    // 월드 좌표 → 화면(CSS 픽셀). 뒤에 있으면 null
    toScreen: function (p) {
      var c = m4.point(cam.vp, p);
      var w = cam.vp[3] * p[0] + cam.vp[7] * p[1] + cam.vp[11] * p[2] + cam.vp[15];
      if (w <= 0) return null;
      return { x: (c[0] * 0.5 + 0.5) * H.view.cssW, y: (1 - (c[1] * 0.5 + 0.5)) * H.view.cssH, z: c[2] };
    }
  };
  cam.update = function (dt) {
    var k = H.prefs.reduceMotion ? 0 : 1;
    var soft = H.softLevel ? H.softLevel() : null;           // 화면 부드럽게 단계(render.js H.SOFT_LEVELS)
    var f = 1 - Math.exp(-dt * 4);
    var mx = cam.mouse[0] * k, my = cam.mouse[1] * k;
    cam._m[0] += (mx - cam._m[0]) * f; cam._m[1] += (my - cam._m[1]) * f;
    // 마우스가 멈추면 카메라도 딱 멈춘다(끝없이 조금씩 다가가며 디더 점이 자글거리지 않게). 남은 차이는 도트 하나보다 훨씬 작다
    if (soft && soft.still && Math.abs(mx - cam._m[0]) < 0.004 && Math.abs(my - cam._m[1]) < 0.004) { cam._m[0] = mx; cam._m[1] = my; }
    var par = cam.parallax * (soft ? soft.parallax : 1);
    var fwd = v3.norm(v3.sub(cam.target, cam.pos));
    var right = v3.norm(v3.cross(fwd, cam.up)), up = v3.cross(right, fwd);
    var off = v3.add(v3.scale(right, cam._m[0] * par), v3.scale(up, cam._m[1] * par * 0.6));
    cam.eye = v3.add(cam.pos, off);
    cam.view = m4.lookAt(cam.eye, v3.add(cam.target, v3.scale(off, 0.3)), cam.up);
    cam.proj = m4.perspective(H.deg(cam.fov), cam.aspect, cam.near, cam.far);
    cam.vp = m4.mul(cam.proj, cam.view);
    cam.inv = m4.invert(cam.vp);
  };

  // ---------- 광선 검사 ----------
  function rayBox(o, d, min, max) {
    var t0 = -1e9, t1 = 1e9;
    for (var a = 0; a < 3; a++) {
      if (Math.abs(d[a]) < 1e-12) { if (o[a] < min[a] || o[a] > max[a]) return -1; continue; }
      var u = (min[a] - o[a]) / d[a], v = (max[a] - o[a]) / d[a];
      if (u > v) { var tt = u; u = v; v = tt; }
      if (u > t0) t0 = u; if (v < t1) t1 = v; if (t0 > t1) return -1;
    }
    return t1 < 0 ? -1 : Math.max(t0, 0);
  }
  function rayMesh(o, d, g, best) {
    var p = g.p, ix = g.i, hit = null;
    for (var k = 0; k < ix.length; k += 3) {
      var a = ix[k] * 3, b = ix[k + 1] * 3, c = ix[k + 2] * 3;
      var e1x = p[b] - p[a], e1y = p[b + 1] - p[a + 1], e1z = p[b + 2] - p[a + 2];
      var e2x = p[c] - p[a], e2y = p[c + 1] - p[a + 1], e2z = p[c + 2] - p[a + 2];
      var hx = d[1] * e2z - d[2] * e2y, hy = d[2] * e2x - d[0] * e2z, hz = d[0] * e2y - d[1] * e2x;
      var det = e1x * hx + e1y * hy + e1z * hz;
      if (Math.abs(det) < 1e-12) continue;
      var f = 1 / det, sx = o[0] - p[a], sy = o[1] - p[a + 1], sz = o[2] - p[a + 2];
      var u = f * (sx * hx + sy * hy + sz * hz); if (u < 0 || u > 1) continue;
      var qx = sy * e1z - sz * e1y, qy = sz * e1x - sx * e1z, qz = sx * e1y - sy * e1x;
      var v = f * (d[0] * qx + d[1] * qy + d[2] * qz); if (v < 0 || u + v > 1) continue;
      var t = f * (e2x * qx + e2y * qy + e2z * qz);
      if (t > 1e-5 && t < best) { best = t; hit = { t: t, n: v3.norm([e1y * e2z - e1z * e2y, e1z * e2x - e1x * e2z, e1x * e2y - e1y * e2x]) }; }
    }
    return hit;
  }
  // 광선이 처음 닿는 물체. filter(node)가 false면 건너뜀
  H.raycast = function (ray, filter) {
    var best = { t: 1e9, node: null };
    scene.root.walk(function (n) {
      if (!n.geo || !isVisible(n) || n.noPick || (filter && !filter(n))) return;
      var inv = m4.invert(n.world);
      var lo = m4.point(inv, ray.o), ld = m4.dir(inv, ray.d);
      var dl = v3.len(ld); if (!dl) return;
      var ldn = v3.scale(ld, 1 / dl);
      if (rayBox(lo, ldn, n.geo.min, n.geo.max) < 0) return;
      var h = rayMesh(lo, ldn, n.geo, best.t * dl);
      if (h) {
        var lp = v3.add(lo, v3.scale(ldn, h.t));
        var wp = m4.point(n.world, lp);
        var t = v3.dist(wp, ray.o);
        if (t < best.t) {
          var nm = m4.normal(n.world), nn = h.n;
          var wn = v3.norm([nm[0] * nn[0] + nm[3] * nn[1] + nm[6] * nn[2], nm[1] * nn[0] + nm[4] * nn[1] + nm[7] * nn[2], nm[2] * nn[0] + nm[5] * nn[1] + nm[8] * nn[2]]);
          if (v3.dot(wn, ray.d) > 0) wn = v3.scale(wn, -1);
          best = { t: t, node: n, point: wp, normal: wn };
        }
      }
    });
    return best.node ? best : null;
  };
  function isVisible(n) { while (n) { if (!n.visible) return false; n = n.parent; } return true; }
  H.isVisible = isVisible;
  // 누를 수 있는 가장 가까운 조상(자기 포함)
  H.pickTarget = function (n) { while (n) { if (n.pickable) return n; n = n.parent; } return null; };
})();
