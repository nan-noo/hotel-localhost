// 도형 만들기. 모든 도형은 원점 중심, 단위는 미터 느낌(문 높이 약 2).
// 돌려주는 값: { p: 위치, n: 법선, uv, i: 색인, min, max }
(function () {
  'use strict';
  var v3 = H.v3;

  function Builder() { this.p = []; this.n = []; this.uv = []; this.i = []; }
  Builder.prototype.vert = function (p, n, uv) {
    this.p.push(p[0], p[1], p[2]); this.n.push(n[0], n[1], n[2]); this.uv.push(uv ? uv[0] : 0, uv ? uv[1] : 0);
    return this.p.length / 3 - 1;
  };
  Builder.prototype.tri = function (a, b, c) { this.i.push(a, b, c); };
  // 네 꼭짓점(반시계 방향이 앞면)으로 평평한 면
  Builder.prototype.quad = function (a, b, c, d, uvs) {
    var n = v3.norm(v3.cross(v3.sub(b, a), v3.sub(d, a)));
    uvs = uvs || [[0, 0], [1, 0], [1, 1], [0, 1]];
    var i0 = this.vert(a, n, uvs[0]), i1 = this.vert(b, n, uvs[1]), i2 = this.vert(c, n, uvs[2]), i3 = this.vert(d, n, uvs[3]);
    this.tri(i0, i1, i2); this.tri(i0, i2, i3);
  };
  Builder.prototype.done = function () {
    var p = new Float32Array(this.p), min = [1e9, 1e9, 1e9], max = [-1e9, -1e9, -1e9];
    for (var k = 0; k < p.length; k += 3) for (var a = 0; a < 3; a++) { if (p[k + a] < min[a]) min[a] = p[k + a]; if (p[k + a] > max[a]) max[a] = p[k + a]; }
    if (!p.length) { min = [0, 0, 0]; max = [0, 0, 0]; }
    var big = p.length / 3 > 65535;
    return { p: p, n: new Float32Array(this.n), uv: new Float32Array(this.uv), i: big ? new Uint32Array(this.i) : new Uint16Array(this.i), min: min, max: max };
  };

  var geo = H.geo = { Builder: Builder };

  // 상자. opts.uv: 'face'(면마다 0~1, 기본) | 'world'(크기에 비례, 반복 무늬용)
  geo.box = function (w, h, d, opts) {
    opts = opts || {};
    var b = new Builder(), x = w / 2, y = h / 2, z = d / 2;
    var world = opts.uv === 'world', s = opts.uvScale || 1;
    function uv(u, v) { return [[0, 0], [u * s, 0], [u * s, v * s], [0, v * s]]; }
    function f(a, b2, c, dd, u, v) { b.quad(a, b2, c, dd, world ? uv(u, v) : null); }
    f([-x, -y, z], [x, -y, z], [x, y, z], [-x, y, z], w, h);       // 앞 +z
    f([x, -y, -z], [-x, -y, -z], [-x, y, -z], [x, y, -z], w, h);   // 뒤
    f([x, -y, z], [x, -y, -z], [x, y, -z], [x, y, z], d, h);       // 오른쪽
    f([-x, -y, -z], [-x, -y, z], [-x, y, z], [-x, y, -z], d, h);   // 왼쪽
    f([-x, y, z], [x, y, z], [x, y, -z], [-x, y, -z], w, d);       // 위
    f([-x, -y, -z], [x, -y, -z], [x, -y, z], [-x, -y, z], w, d);   // 아래
    return b.done();
  };

  // 평면. 기본은 +z를 보는 벽. opts.up이면 +y를 보는 바닥. opts.repeat: [u, v] 무늬 반복
  geo.plane = function (w, h, opts) {
    opts = opts || {};
    var b = new Builder(), x = w / 2, y = h / 2, r = opts.repeat || [1, 1];
    var uvs = [[0, 0], [r[0], 0], [r[0], r[1]], [0, r[1]]];
    if (opts.up) b.quad([-x, 0, y], [x, 0, y], [x, 0, -y], [-x, 0, -y], uvs);
    else b.quad([-x, -y, 0], [x, -y, 0], [x, y, 0], [-x, y, 0], uvs);
    return b.done();
  };

  // 원기둥(원뿔대). r0 아래 반지름, r1 위 반지름. opts.flat: 각진 면, opts.caps=false: 뚜껑 없음
  geo.cylinder = function (r0, r1, h, seg, opts) {
    opts = opts || {}; seg = seg || 16;
    var b = new Builder(), y0 = -h / 2, y1 = h / 2, slope = (r0 - r1) / h;
    var a0 = opts.arc0 || 0, a1 = opts.arc1 != null ? opts.arc1 : H.TAU;
    for (var k = 0; k < seg; k++) {
      var t0 = a0 + (a1 - a0) * k / seg, t1 = a0 + (a1 - a0) * (k + 1) / seg;
      var c0 = Math.cos(t0), s0 = Math.sin(t0), c1 = Math.cos(t1), s1 = Math.sin(t1);
      var p00 = [c0 * r0, y0, s0 * r0], p10 = [c1 * r0, y0, s1 * r0], p11 = [c1 * r1, y1, s1 * r1], p01 = [c0 * r1, y1, s0 * r1];
      if (opts.flat) b.quad(p10, p00, p01, p11, [[(k + 1) / seg, 0], [k / seg, 0], [k / seg, 1], [(k + 1) / seg, 1]]);
      else {
        var n0 = v3.norm([c0, slope, s0]), n1 = v3.norm([c1, slope, s1]);
        var i0 = b.vert(p00, n0, [k / seg, 0]), i1 = b.vert(p10, n1, [(k + 1) / seg, 0]), i2 = b.vert(p11, n1, [(k + 1) / seg, 1]), i3 = b.vert(p01, n0, [k / seg, 1]);
        b.tri(i1, i0, i3); b.tri(i1, i3, i2);
      }
    }
    if (opts.caps !== false) {
      [[y1, r1, 1], [y0, r0, -1]].forEach(function (c) {
        if (c[1] <= 0) return;
        var ctr = b.vert([0, c[0], 0], [0, c[2], 0], [0.5, 0.5]);
        for (var k = 0; k < seg; k++) {
          var t0 = a0 + (a1 - a0) * k / seg, t1 = a0 + (a1 - a0) * (k + 1) / seg;
          var i0 = b.vert([Math.cos(t0) * c[1], c[0], Math.sin(t0) * c[1]], [0, c[2], 0], [0.5 + Math.cos(t0) / 2, 0.5 + Math.sin(t0) / 2]);
          var i1 = b.vert([Math.cos(t1) * c[1], c[0], Math.sin(t1) * c[1]], [0, c[2], 0], [0.5 + Math.cos(t1) / 2, 0.5 + Math.sin(t1) / 2]);
          if (c[2] > 0) b.tri(ctr, i1, i0); else b.tri(ctr, i0, i1);
        }
      });
    }
    return b.done();
  };

  // 구. opts.hemi: 위쪽 반구만
  geo.sphere = function (r, seg, rings, opts) {
    opts = opts || {}; seg = seg || 16; rings = rings || 10;
    var b = new Builder(), top = opts.hemi ? rings : rings;
    var maxPhi = opts.hemi ? Math.PI / 2 : Math.PI;
    var idx = [];
    for (var j = 0; j <= top; j++) {
      var ph = maxPhi * j / top, row = [];
      for (var k = 0; k <= seg; k++) {
        var th = H.TAU * k / seg;
        var n = [Math.sin(ph) * Math.cos(th), Math.cos(ph), Math.sin(ph) * Math.sin(th)];
        row.push(b.vert(v3.scale(n, r), n, [k / seg, 1 - j / top]));
      }
      idx.push(row);
    }
    for (j = 0; j < top; j++) for (k = 0; k < seg; k++) {
      var a = idx[j][k], c = idx[j][k + 1], d = idx[j + 1][k], e = idx[j + 1][k + 1];
      b.tri(a, c, e); b.tri(a, e, d);
    }
    if (opts.hemi) {
      var ctr = b.vert([0, 0, 0], [0, -1, 0], [0.5, 0.5]);
      for (k = 0; k < seg; k++) {
        var t0 = H.TAU * k / seg, t1 = H.TAU * (k + 1) / seg;
        var i0 = b.vert([Math.cos(t0) * r, 0, Math.sin(t0) * r], [0, -1, 0], [0, 0]);
        var i1 = b.vert([Math.cos(t1) * r, 0, Math.sin(t1) * r], [0, -1, 0], [0, 0]);
        b.tri(ctr, i0, i1);
      }
    }
    return b.done();
  };

  // 회전체. pts: [[반지름, 높이], ...] 아래에서 위로. opts.flat이면 각진 띠
  geo.lathe = function (pts, seg, opts) {
    opts = opts || {}; seg = seg || 20;
    var b = new Builder(), rows = [];
    // 윤곽 법선(2D): 진행 방향에 수직
    var pn = pts.map(function (p, j) {
      var a = pts[Math.max(0, j - 1)], c = pts[Math.min(pts.length - 1, j + 1)];
      var dx = c[0] - a[0], dy = c[1] - a[1], l = Math.hypot(dx, dy) || 1;
      return [dy / l, -dx / l];
    });
    for (var j = 0; j < pts.length; j++) {
      var row = [];
      for (var k = 0; k <= seg; k++) {
        var th = H.TAU * k / seg, c = Math.cos(th), s = Math.sin(th);
        row.push(b.vert([c * pts[j][0], pts[j][1], s * pts[j][0]], v3.norm([c * pn[j][0], pn[j][1], s * pn[j][0]]), [k / seg, j / (pts.length - 1)]));
      }
      rows.push(row);
    }
    for (j = 0; j < pts.length - 1; j++) for (k = 0; k < seg; k++) {
      var a = rows[j][k], cc = rows[j][k + 1], d = rows[j + 1][k], e = rows[j + 1][k + 1];
      b.tri(cc, a, d); b.tri(cc, d, e);
    }
    var out = b.done();
    if (opts.flat) out = geo.flatten(out);
    return out;
  };

  // ---------- 다각형 삼각분할(귀 자르기, 구멍 지원) ----------
  function area(pts) { var s = 0; for (var i = 0, j = pts.length - 1; i < pts.length; j = i++) s += (pts[j][0] - pts[i][0]) * (pts[j][1] + pts[i][1]); return s / 2; }
  function inTri(p, a, b, c) {
    var d1 = (p[0] - b[0]) * (a[1] - b[1]) - (a[0] - b[0]) * (p[1] - b[1]);
    var d2 = (p[0] - c[0]) * (b[1] - c[1]) - (b[0] - c[0]) * (p[1] - c[1]);
    var d3 = (p[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (p[1] - a[1]);
    var neg = d1 < 0 || d2 < 0 || d3 < 0, pos = d1 > 0 || d2 > 0 || d3 > 0;
    return !(neg && pos);
  }
  function same(a, b) { return Math.abs(a[0] - b[0]) < 1e-9 && Math.abs(a[1] - b[1]) < 1e-9; }
  // 구멍을 바깥 윤곽에 다리로 이어 하나의 다각형으로
  function bridge(outer, hole) {
    var mi = 0;
    for (var i = 1; i < hole.length; i++) if (hole[i][0] > hole[mi][0]) mi = i;
    var M = hole[mi], best = -1, bestD = 1e18;
    for (i = 0; i < outer.length; i++) {
      var P = outer[i];
      if (P[0] < M[0]) continue;
      // 다리가 바깥 윤곽의 다른 변을 지나지 않는지
      var okk = true;
      for (var j = 0; j < outer.length && okk; j++) {
        var a = outer[j], b2 = outer[(j + 1) % outer.length];
        if (j === i || (j + 1) % outer.length === i) continue;
        if (segX(M, P, a, b2)) okk = false;
      }
      var d = (P[0] - M[0]) * (P[0] - M[0]) + (P[1] - M[1]) * (P[1] - M[1]);
      if (okk && d < bestD) { bestD = d; best = i; }
    }
    if (best < 0) best = 0;
    var res = outer.slice(0, best + 1);
    for (i = 0; i <= hole.length; i++) res.push(hole[(mi + i) % hole.length]);
    res.push(outer[best]);
    return res.concat(outer.slice(best + 1));
  }
  function segX(p1, p2, p3, p4) {
    function o(a, b, c) { return (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]); }
    var d1 = o(p3, p4, p1), d2 = o(p3, p4, p2), d3 = o(p1, p2, p3), d4 = o(p1, p2, p4);
    return ((d1 > 1e-12 && d2 < -1e-12) || (d1 < -1e-12 && d2 > 1e-12)) && ((d3 > 1e-12 && d4 < -1e-12) || (d3 < -1e-12 && d4 > 1e-12));
  }
  // 돌려주는 값: { pts: 합쳐진 점 목록, tris: [i,j,k...] } (반시계)
  geo.triangulate = function (outer, holes) {
    outer = outer.slice(); if (area(outer) < 0) outer.reverse();
    (holes || []).slice().sort(function (a, b) {
      return Math.max.apply(null, b.map(function (p) { return p[0]; })) - Math.max.apply(null, a.map(function (p) { return p[0]; }));
    }).forEach(function (h) { h = h.slice(); if (area(h) > 0) h.reverse(); outer = bridge(outer, h); });
    var pts = outer, idx = pts.map(function (_, i) { return i; }), tris = [], guard = 0;
    while (idx.length > 3 && guard++ < 10000) {
      var cut = false;
      for (var k = 0; k < idx.length; k++) {
        var ia = idx[(k + idx.length - 1) % idx.length], ib = idx[k], ic = idx[(k + 1) % idx.length];
        var a = pts[ia], b = pts[ib], c = pts[ic];
        var cr = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
        if (cr <= 1e-12) continue;
        var inside = false;
        for (var m = 0; m < idx.length; m++) {
          var q = pts[idx[m]];
          if (idx[m] === ia || idx[m] === ib || idx[m] === ic || same(q, a) || same(q, b) || same(q, c)) continue;
          if (inTri(q, a, b, c)) { inside = true; break; }
        }
        if (inside) continue;
        tris.push(ia, ib, ic); idx.splice(k, 1); cut = true; break;
      }
      if (!cut) { // 막히면 하나 억지로 자른다
        tris.push(idx[idx.length - 1], idx[0], idx[1]); idx.splice(0, 1);
      }
    }
    if (idx.length === 3) tris.push(idx[0], idx[1], idx[2]);
    return { pts: pts, tris: tris };
  };

  // 2D 다각형 압출. shape: [[x,y],...], depth: 두께(z 방향, 가운데 정렬). opts.holes: 구멍 목록
  geo.extrude = function (shape, depth, opts) {
    opts = opts || {};
    var b = new Builder(), z = depth / 2;
    var t = geo.triangulate(shape, opts.holes);
    var minx = 1e9, miny = 1e9, maxx = -1e9, maxy = -1e9;
    shape.forEach(function (p) { minx = Math.min(minx, p[0]); maxx = Math.max(maxx, p[0]); miny = Math.min(miny, p[1]); maxy = Math.max(maxy, p[1]); });
    function uv(p) { return [(p[0] - minx) / ((maxx - minx) || 1), (p[1] - miny) / ((maxy - miny) || 1)]; }
    var front = t.pts.map(function (p) { return b.vert([p[0], p[1], z], [0, 0, 1], uv(p)); });
    var back = t.pts.map(function (p) { return b.vert([p[0], p[1], -z], [0, 0, -1], uv(p)); });
    for (var k = 0; k < t.tris.length; k += 3) {
      b.tri(front[t.tris[k]], front[t.tris[k + 1]], front[t.tris[k + 2]]);
      b.tri(back[t.tris[k]], back[t.tris[k + 2]], back[t.tris[k + 1]]);
    }
    function sides(loop, outerLoop) {
      var l = loop.slice(), ar = area(l);
      if ((outerLoop && ar < 0) || (!outerLoop && ar > 0)) l.reverse();
      for (var i = 0; i < l.length; i++) {
        var p = l[i], q = l[(i + 1) % l.length];
        b.quad([p[0], p[1], z], [p[0], p[1], -z], [q[0], q[1], -z], [q[0], q[1], z]);
      }
    }
    sides(shape, true);
    (opts.holes || []).forEach(function (h) { sides(h, false); });
    return b.done();
  };

  // 원 모양 점 목록(압출용)
  geo.circle = function (r, seg, cx, cy) {
    var out = []; seg = seg || 24;
    for (var k = 0; k < seg; k++) { var t = H.TAU * k / seg; out.push([(cx || 0) + Math.cos(t) * r, (cy || 0) + Math.sin(t) * r]); }
    return out;
  };

  // 같은 법선을 공유하지 않게 쪼갠다(각진 느낌)
  geo.flatten = function (g) {
    var b = new Builder();
    for (var k = 0; k < g.i.length; k += 3) {
      var ps = [0, 1, 2].map(function (j) { var ii = g.i[k + j]; return [g.p[ii * 3], g.p[ii * 3 + 1], g.p[ii * 3 + 2]]; });
      var uvs = [0, 1, 2].map(function (j) { var ii = g.i[k + j]; return [g.uv[ii * 2], g.uv[ii * 2 + 1]]; });
      var n = v3.norm(v3.cross(v3.sub(ps[1], ps[0]), v3.sub(ps[2], ps[0])));
      b.tri(b.vert(ps[0], n, uvs[0]), b.vert(ps[1], n, uvs[1]), b.vert(ps[2], n, uvs[2]));
    }
    return b.done();
  };

  // 여러 도형을 행렬로 옮겨 하나로 합친다. list: [{ g, m }] (m은 H.m4.trs 결과)
  geo.merge = function (list) {
    var b = new Builder();
    list.forEach(function (it) {
      var g = it.g, m = it.m || H.m4.ident(), nm = H.m4.normal(m), base = b.p.length / 3;
      for (var k = 0; k < g.p.length; k += 3) {
        var p = H.m4.point(m, [g.p[k], g.p[k + 1], g.p[k + 2]]);
        var n = [g.n[k], g.n[k + 1], g.n[k + 2]];
        n = v3.norm([nm[0] * n[0] + nm[3] * n[1] + nm[6] * n[2], nm[1] * n[0] + nm[4] * n[1] + nm[7] * n[2], nm[2] * n[0] + nm[5] * n[1] + nm[8] * n[2]]);
        b.vert(p, n, [g.uv[k / 3 * 2], g.uv[k / 3 * 2 + 1]]);
      }
      for (k = 0; k < g.i.length; k++) b.i.push(base + g.i[k]);
    });
    return b.done();
  };
})();
