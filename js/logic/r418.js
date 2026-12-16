// 418호(주전자)의 순수 규칙: 차 따르기 기록, 화면에 서린 김(격자 밀도). DOM·시간·난수를 직접 쓰지 않는다.
var H = globalThis.H || (globalThis.H = {});
(function () {
  'use strict';
  var T = {};
  // 차 한 잔 → { state, first }
  T.pour = function (st) {
    var n = JSON.parse(JSON.stringify(st || {}));
    n.cups = (n.cups || 0) + 1;
    return { state: n, first: n.cups === 1 };
  };
  // 김 격자(0~1 밀도). 처음엔 가득
  T.fog = function (w, h) {
    var d = new Float32Array(w * h);
    for (var i = 0; i < d.length; i++) d[i] = 1;
    return { w: w, h: h, d: d };
  };
  T.coverage = function (f) {
    var s = 0;
    for (var i = 0; i < f.d.length; i++) s += f.d[i];
    return f.d.length ? s / f.d.length : 0;
  };
  // 동그랗게 닦기 → 닦인 칸 수
  T.wipe = function (f, cx, cy, r) {
    var n = 0, r2 = r * r;
    var x0 = Math.max(0, Math.floor(cx - r)), x1 = Math.min(f.w - 1, Math.ceil(cx + r));
    var y0 = Math.max(0, Math.floor(cy - r)), y1 = Math.min(f.h - 1, Math.ceil(cy + r));
    for (var y = y0; y <= y1; y++) for (var x = x0; x <= x1; x++) {
      var dx = x - cx, dy = y - cy;
      if (dx * dx + dy * dy <= r2) { var i = y * f.w + x; if (f.d[i] > 0) { f.d[i] = 0; n++; } }
    }
    return n;
  };
  // 선으로 닦기(마우스가 빨리 움직여도 끊기지 않게)
  T.wipeLine = function (f, x0, y0, x1, y1, r) {
    var dx = x1 - x0, dy = y1 - y0, len = Math.sqrt(dx * dx + dy * dy), steps = Math.max(1, Math.ceil(len / Math.max(0.5, r * 0.5)));
    var n = 0;
    for (var i = 0; i <= steps; i++) n += T.wipe(f, x0 + dx * i / steps, y0 + dy * i / steps, r);
    return n;
  };
  // 시간이 지나면 엷어진다(rate: 초당 줄어드는 양)
  T.fade = function (f, dt, rate) {
    var k = dt * rate;
    for (var i = 0; i < f.d.length; i++) f.d[i] = f.d[i] > k ? f.d[i] - k : 0;
  };
  // 표시된 칸(mask 값 > 0)을 엷게: 먼저 다녀간 손가락 글씨
  T.stamp = function (f, mask, level) {
    for (var i = 0; i < f.d.length && i < mask.length; i++) if (mask[i] > 0 && f.d[i] > level) f.d[i] = level;
  };
  H.logic = H.logic || {};
  H.logic.r418 = T;
})();
