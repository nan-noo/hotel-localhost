// 409호 복사본: 복사 이름 짓기, 복제품 물리(상자 충돌·중력·튕김·쌓임), 옷장 손잡이 구멍(순수 로직).
var H = globalThis.H || (globalThis.H = {});
H.logic = H.logic || {};
(function () {
  'use strict';
  var SUFFIX = ' - 복사본';
  var L = H.logic.r409 = {};

  // 윈도 탐색기식 이름: 램프 → 램프 - 복사본 → 램프 - 복사본 (2) …
  L.copyName = function (base, taken) {
    var n = base + SUFFIX;
    if (taken.indexOf(n) < 0) return n;
    for (var i = 2; ; i++) { var c = n + ' (' + i + ')'; if (taken.indexOf(c) < 0) return c; }
  };

  // ---------- 물리 ----------
  // o: { min, max(방 안쪽 경계), max_bodies, gravity, bounce }
  L.world = function (o) {
    return { min: o.min.slice(), max: o.max.slice(), statics: (o.statics || []).slice(), bodies: [],
      maxBodies: o.max_bodies || 40, g: o.gravity != null ? o.gravity : -9.8, bounce: o.bounce != null ? o.bounce : 0.38 };
  };
  function clampIn(w, b) {
    for (var a = 0; a < 3; a++) {
      var lo = w.min[a] + b.half[a], hi = w.max[a] - b.half[a];
      if (lo > hi) lo = hi = (w.min[a] + w.max[a]) / 2;
      b.pos[a] = Math.min(hi, Math.max(lo, b.pos[a]));
    }
  }
  // b: { id, half:[x,y,z], pos, vel, keep }. 넘치면 가장 오래된 것을 뺀다 → { removed: id|null }
  L.spawn = function (w, b) {
    var body = { id: b.id, half: b.half.slice(), pos: b.pos.slice(), vel: (b.vel || [0, 0, 0]).slice(), sleep: false, held: false, still: 0, ground: false, hitT: 0, keep: !!b.keep };
    clampIn(w, body);
    w.bodies.push(body);
    var removed = null, free = w.bodies.filter(function (x) { return !x.keep; });
    // 고정(keep) 몸체는 세지도 빼지도 않는다(방에 원래 있던 손잡이)
    if (free.length > w.maxBodies) { removed = free[0].id; w.bodies.splice(w.bodies.indexOf(free[0]), 1); }
    return { removed: removed, body: body };
  };
  L.remove = function (w, id) {
    for (var i = 0; i < w.bodies.length; i++) if (w.bodies[i].id === id) { w.bodies.splice(i, 1); return true; }
    return false;
  };
  L.get = function (w, id) { for (var i = 0; i < w.bodies.length; i++) if (w.bodies[i].id === id) return w.bodies[i]; return null; };
  L.wake = function (b) { b.sleep = false; b.still = 0; };

  var IMPACT = 1.4;  // 이보다 빠르게 부딪치면 소리 사건
  function landed(w, b, speed, evs) {
    if (speed > IMPACT && b.hitT <= 0) { evs.push({ id: b.id, speed: speed }); b.hitT = 0.08; }
    b.vel[1] = speed > 1.0 ? speed * w.bounce : 0;
    b.ground = true;
  }
  // 정적 상자와 겹침 풀기
  function solveStatic(w, b, s, dt, evs) {
    var pen = [], axis = -1, best = 1e9, sign = 0;
    for (var a = 0; a < 3; a++) {
      var d1 = (s.max[a]) - (b.pos[a] - b.half[a]), d2 = (b.pos[a] + b.half[a]) - s.min[a];
      if (d1 <= 0 || d2 <= 0) return;
      var p = Math.min(d1, d2), sg = d1 < d2 ? 1 : -1;
      // 위로 밀어 올리기를 조금 더 좋아한다(쌓임이 안정적)
      var cost = a === 1 && sg > 0 ? p * 0.6 : p;
      if (cost < best) { best = cost; axis = a; sign = sg; pen[a] = p; }
    }
    b.pos[axis] += sign * pen[axis];
    var v = b.vel[axis];
    if (axis === 1 && sign > 0) { if (v < 0) landed(w, b, -v, evs); friction(b, dt, [0, 0, 0]); }
    else if (v * sign < 0) { if (Math.abs(v) > IMPACT && b.hitT <= 0) { evs.push({ id: b.id, speed: Math.abs(v) }); b.hitT = 0.08; } b.vel[axis] = -v * w.bounce; }
  }
  function friction(b, dt, base) {
    var k = Math.max(0, 1 - 9 * dt);
    b.vel[0] = base[0] + (b.vel[0] - base[0]) * k; b.vel[2] = base[2] + (b.vel[2] - base[2]) * k;
  }
  function solvePair(w, a, b, dt, evs) {
    var best = 1e9, axis = -1, pen = 0;
    for (var k = 0; k < 3; k++) {
      var d = (a.half[k] + b.half[k]) - Math.abs(a.pos[k] - b.pos[k]);
      if (d <= 0) return;
      var cost = k === 1 ? d * 0.6 : d;
      if (cost < best) { best = cost; axis = k; pen = d; }
    }
    var aFix = a.held, bFix = b.held;
    if (aFix && bFix) return;
    if (axis === 1) {
      // 위에 있는 것만 밀어 올린다(아래 것은 받침)
      var up = a.pos[1] > b.pos[1] ? a : b, dn = up === a ? b : a;
      if (up.held) { dn.pos[1] -= pen; L.wake(dn); return; }
      up.pos[1] += pen;
      var rel = up.vel[1] - dn.vel[1];
      if (rel < 0) { up.ground = true; if (-rel > 1.0) { landed(w, up, -rel, evs); up.vel[1] += dn.vel[1]; } else up.vel[1] = Math.max(0, dn.vel[1]); }
      friction(up, dt, dn.vel);
      return;
    }
    var s = a.pos[axis] < b.pos[axis] ? -1 : 1; // a가 b의 어느 쪽인가
    var wa = aFix ? 0 : bFix ? 1 : 0.5, wb = 1 - wa;
    if (aFix) wb = 1;
    a.pos[axis] += s * pen * wa; b.pos[axis] -= s * pen * wb;
    var va = a.vel[axis], vb = b.vel[axis], relv = (va - vb) * s;
    if (relv < 0) {
      if (!aFix && !bFix) { var m = (va + vb) / 2; a.vel[axis] = m - (va - m) * w.bounce; b.vel[axis] = m - (vb - m) * w.bounce; }
      else if (aFix) b.vel[axis] = va - (vb - va) * w.bounce;
      else a.vel[axis] = vb - (va - vb) * w.bounce;
      if (Math.abs(relv) > 0.3) { if (!aFix) L.wake(a); if (!bFix) L.wake(b); }
    }
  }

  // 한 걸음. 돌려주는 값: 부딪힘 사건 [{ id, speed }]
  L.step = function (w, dt) {
    var evs = [], n = Math.max(1, Math.ceil(dt / (1 / 120))), h = dt / n;
    for (var s = 0; s < n; s++) {
      var bs = w.bodies;
      for (var i = 0; i < bs.length; i++) {
        var b = bs[i];
        if (b.hitT > 0) b.hitT -= h;
        if (b.held || b.sleep) continue;
        b.ground = false;
        b.vel[1] += w.g * h;
        for (var a = 0; a < 3; a++) b.pos[a] += b.vel[a] * h;
      }
      for (var it = 0; it < 3; it++) {
        for (i = 0; i < bs.length; i++) {
          b = bs[i]; if (b.held) continue;
          // 바닥·벽
          if (b.pos[1] - b.half[1] < w.min[1]) { b.pos[1] = w.min[1] + b.half[1]; if (b.vel[1] < 0) landed(w, b, -b.vel[1], evs); friction(b, h, [0, 0, 0]); b.ground = true; }
          for (a = 0; a < 3; a += 2) {
            if (b.pos[a] - b.half[a] < w.min[a]) { b.pos[a] = w.min[a] + b.half[a]; if (b.vel[a] < 0) { if (-b.vel[a] > IMPACT && b.hitT <= 0) { evs.push({ id: b.id, speed: -b.vel[a] }); b.hitT = 0.08; } b.vel[a] = -b.vel[a] * w.bounce; } }
            if (b.pos[a] + b.half[a] > w.max[a]) { b.pos[a] = w.max[a] - b.half[a]; if (b.vel[a] > 0) { if (b.vel[a] > IMPACT && b.hitT <= 0) { evs.push({ id: b.id, speed: b.vel[a] }); b.hitT = 0.08; } b.vel[a] = -b.vel[a] * w.bounce; } }
          }
          if (b.pos[1] + b.half[1] > w.max[1]) { b.pos[1] = w.max[1] - b.half[1]; if (b.vel[1] > 0) b.vel[1] = 0; }
          for (var k = 0; k < w.statics.length; k++) solveStatic(w, b, w.statics[k], h, evs);
        }
        for (i = 0; i < bs.length; i++) for (var j = i + 1; j < bs.length; j++) {
          if (bs[i].sleep && bs[j].sleep) continue;
          solvePair(w, bs[i], bs[j], h, evs);
        }
      }
      // 잠들기: 받침 위에서 거의 안 움직이면
      for (i = 0; i < bs.length; i++) {
        b = bs[i]; if (b.held || b.sleep) continue;
        var sp = Math.abs(b.vel[0]) + Math.abs(b.vel[1]) + Math.abs(b.vel[2]);
        if (b.ground && sp < 0.12) { b.still += h; if (b.still > 0.3) { b.sleep = true; b.vel = [0, 0, 0]; } }
        else b.still = 0;
      }
    }
    // 받침이 사라진 잠든 것 깨우기
    for (i = 0; i < w.bodies.length; i++) {
      b = w.bodies[i]; if (!b.sleep) continue;
      if (!supported(w, b)) L.wake(b);
    }
    return evs;
  };
  function supported(w, b) {
    var y = b.pos[1] - b.half[1];
    if (y <= w.min[1] + 0.01) return true;
    function under(o, min, max) {
      return Math.abs(max[1] - y) < 0.02 && min[0] < b.pos[0] + b.half[0] && max[0] > b.pos[0] - b.half[0] && min[2] < b.pos[2] + b.half[2] && max[2] > b.pos[2] - b.half[2];
    }
    for (var k = 0; k < w.statics.length; k++) if (under(null, w.statics[k].min, w.statics[k].max)) return true;
    for (k = 0; k < w.bodies.length; k++) {
      var o = w.bodies[k]; if (o === b) continue;
      if (under(o, [o.pos[0] - o.half[0], o.pos[1] - o.half[1], o.pos[2] - o.half[2]], [o.pos[0] + o.half[0], o.pos[1] + o.half[1], o.pos[2] + o.half[2]])) return true;
    }
    return false;
  }

  // 끌던 물건을 놓을 때 던지는 속도: 최근 위치 기록 [{ t, p }]의 처음과 끝. 최대 8m/s
  L.throwVel = function (samples) {
    if (!samples || samples.length < 2) return [0, 0, 0];
    var a = samples[0], b = samples[samples.length - 1], dt = b.t - a.t;
    if (dt <= 0) return [0, 0, 0];
    var v = [(b.p[0] - a.p[0]) / dt, (b.p[1] - a.p[1]) / dt, (b.p[2] - a.p[2]) / dt], m = Math.hypot(v[0], v[1], v[2]);
    if (m > 8) v = v.map(function (x) { return x * 8 / m; });
    return v;
  };

  // ---------- 붙여넣기 자리·되돌리기 ----------
  // 복제품이 원본을 가리면(x·y 상자가 겹치면) 원본 옆으로 비켜 놓는다. 마우스 쪽(같으면 오른쪽)이 먼저, 방에 안 들어가면 반대쪽.
  // src: { pos, half }(원본 상자, 없으면 그대로), half: 복제품 반크기, pos: 놓으려던 자리, b: { min, max } 방 안쪽
  var GAP = 0.06;
  L.pasteSpot = function (src, half, pos, b) {
    var p = pos.slice();
    if (!src) return p;
    var over = Math.abs(p[0] - src.pos[0]) < half[0] + src.half[0] && Math.abs(p[1] - src.pos[1]) < half[1] + src.half[1];
    if (!over) return p;
    var d = src.half[0] + half[0] + GAP, lo = b.min[0] + half[0], hi = b.max[0] - half[0];
    var first = p[0] < src.pos[0] ? -1 : 1, sides = [first, -first];
    for (var i = 0; i < 2; i++) {
      var x = src.pos[0] + sides[i] * d;
      if (x >= lo - 1e-9 && x <= hi + 1e-9) { p[0] = x; return p; }
    }
    // 어느 쪽도 다 안 들어가면 넓은 쪽 벽에 붙인다
    p[0] = (src.pos[0] - b.min[0]) > (b.max[0] - src.pos[0]) ? lo : hi;
    return p;
  };
  // Ctrl+Z: 붙여 넣은 순서(stack)에서 아직 있는(alive) 마지막 것 → { id(없으면 null), stack(남은 것) }
  L.undoPaste = function (stack, alive) {
    var st = stack.slice();
    while (st.length) { var id = st.pop(); if (alive.indexOf(id) >= 0) return { id: id, stack: st }; }
    return { id: null, stack: st };
  };

  // ---------- 옷장 ----------
  L.create = function () { return { holes: [false, false], open: false }; };
  L.plug = function (s, i) {
    var holes = (s.holes || [false, false]).slice(); holes[i] = true;
    return { holes: holes, open: holes[0] && holes[1] };
  };
  L.isOpen = function (s) { return !!(s.holes && s.holes[0] && s.holes[1]); };
  // 탁자 위 원래 손잡이: 아무 구멍도 안 찼을 때만(새로고침으로 손잡이가 늘지 않게)
  L.tableKnob = function (s) { return !(s.holes && (s.holes[0] || s.holes[1])); };
  // 놓은 화면 위치에서 가까운 빈 구멍 번호(없으면 -1)
  L.freeHole = function (filled, holes, pt, radius) {
    var best = -1, bd = radius;
    for (var i = 0; i < holes.length; i++) {
      if (filled[i] || !holes[i]) continue;
      var d = Math.hypot(holes[i].x - pt.x, holes[i].y - pt.y);
      if (d <= bd) { bd = d; best = i; }
    }
    return best;
  };
})();
