// 301호(이사감)·1004(새집)의 순수 규칙. DOM·시간·난수를 직접 쓰지 않는다.
// 좌표는 화면(모니터) 픽셀. 길은 화면 크기에 대한 비율 점으로 정하고 buildRoute로 픽셀로 바꾼다.
var H = globalThis.H || (globalThis.H = {});
(function () {
  'use strict';
  var L = {};
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

  // 비율 점 목록 → { pts, cum(누적 길이), len }
  L.buildRoute = function (ratioPts, W, Hh) {
    var pts = ratioPts.map(function (p) { return [Math.round(p[0] * W), Math.round(p[1] * Hh)]; });
    var cum = [0];
    for (var i = 1; i < pts.length; i++) {
      var dx = pts[i][0] - pts[i - 1][0], dy = pts[i][1] - pts[i - 1][1];
      cum.push(cum[i - 1] + Math.sqrt(dx * dx + dy * dy));
    }
    return { pts: pts, cum: cum, len: cum[cum.length - 1] };
  };

  // 길 위 거리 d의 점과 진행 방향(단위 벡터)
  L.at = function (r, d) {
    d = clamp(d, 0, r.len);
    var i = 1;
    while (i < r.pts.length - 1 && r.cum[i] < d) i++;
    var a = r.pts[i - 1], b = r.pts[i], sl = r.cum[i] - r.cum[i - 1] || 1;
    var k = (d - r.cum[i - 1]) / sl;
    var dx = (b[0] - a[0]) / sl, dy = (b[1] - a[1]) / sl;
    return { x: a[0] + (b[0] - a[0]) * k, y: a[1] + (b[1] - a[1]) * k, dx: dx, dy: dy, seg: i - 1 };
  };

  // 점이 보이는 창(view = { x, y, w, h }) 안에 있는가. margin만큼 안쪽이어야 한다
  L.visible = function (p, v, margin) {
    if (!v) return false;
    margin = margin || 0;
    return p.x >= v.x + margin && p.x <= v.x + v.w - margin && p.y >= v.y + margin && p.y <= v.y + v.h - margin;
  };

  // 트럭은 창 안에 보일 때만 달린다. st = { d, arrived } → 새 상태(+ moving, justArrived)
  L.advance = function (st, dt, view, r, speed) {
    var d = st.d || 0, arrived = !!st.arrived;
    if (arrived) return { d: r.len, arrived: true, moving: false, justArrived: false };
    var p = L.at(r, d);
    var moving = L.visible(p, view, 0);
    if (moving) d = Math.min(r.len, d + speed * clamp(dt, 0, 0.25));
    var now = d >= r.len;
    return { d: d, arrived: now, moving: moving && !now, justArrived: now };
  };

  // 트럭이 안 보일 때 창 가장자리에 줄 단서: 어느 쪽, 세기(가까울수록 셈), 좌우 소리 방향
  L.cue = function (p, v, worldW) {
    var ox = p.x < v.x ? v.x - p.x : p.x > v.x + v.w ? p.x - (v.x + v.w) : 0;
    var oy = p.y < v.y ? v.y - p.y : p.y > v.y + v.h ? p.y - (v.y + v.h) : 0;
    var side;
    if (ox >= oy) side = p.x < v.x ? 'left' : 'right';
    else side = p.y < v.y ? 'top' : 'bottom';
    var dist = Math.sqrt(ox * ox + oy * oy);
    var strength = clamp(1 - dist / (worldW * 0.6), 0.15, 1);
    var pan = clamp((p.x - (v.x + v.w / 2)) / (worldW / 2), -1, 1);
    return { side: side, strength: strength, pan: pan, dist: dist };
  };

  // 팝업 창 정보 → 화면 위 내용 영역(도시에서 보이는 곳)
  L.viewFromWindow = function (m) {
    var bx = Math.max(0, (m.outerWidth - m.innerWidth) / 2);
    var top = Math.max(0, m.outerHeight - m.innerHeight - bx);
    return { x: m.screenX + bx - (m.availLeft || 0), y: m.screenY + top - (m.availTop || 0), w: m.innerWidth, h: m.innerHeight };
  };

  // 진짜 창을 쓸 수 있는가: 'popup' | 'inpage'(화면 속 옛날식 창)
  L.mode = function (o) {
    if (o.touch || !o.popup || !(o.outerWidth > 0)) return 'inpage';
    return 'popup';
  };

  // 창을 옮겨도 좌표가 안 변하는 환경: 처음 위치 요청이 무시됐고, 오래 열려 있었는데 한 번도 안 움직였다
  L.coordsStuck = function (o) { return !!(o.moveIgnored && !o.everMoved && o.openMs >= 20000); };

  // 새집 모습: 'dark'(아직 이사 중) | 'lit'(도착, 손님 있음) | 'done'(손님 내보냄)
  L.house = function (st, solved) {
    if (!st || !st.arrived) return 'dark';
    return solved ? 'done' : 'lit';
  };
  // 초인종을 눌렀을 때
  L.bell = function (house) { return house === 'lit' ? 'answer' : house === 'done' ? 'empty' : 'nobody'; };

  // 트럭이 안 보이면 period초마다 빵빵
  L.honkDue = function (last, now, period, visible) { return !visible && now - last >= period; };


  // 도시를 보는 유리 크기: 늘 작게(380x260), 화면 폭의 1/3을 넘지 않게
  L.glassSize = function (screenW) {
    var w = Math.min(380, Math.floor(screenW / 3));
    return { w: w, h: Math.round(w * 260 / 380) };
  };
  // 팝업이 작게 열리지 않았다(화면만 한 창·탭): 요청보다 훨씬 크거나 화면 폭에 가깝다
  L.popupTooBig = function (o) {
    return o.innerWidth > o.reqW * 1.6 || o.innerHeight > o.reqH * 1.6 || o.innerWidth >= o.screenW * 0.9;
  };
  // 본 창이 전체화면이다(팝업이 작은 창으로 안 뜰 가능성이 크다)
  L.mainFullscreen = function (o) { return o.innerWidth >= o.screenW - 4 && o.innerHeight >= o.screenH - 4; };
  // 열린 뒤 창이 트럭을 따라 옮겨 가는 양: 트럭이 간 만큼(최대 dist). 다 갔으면 done
  L.introFollow = function (p0, p, dist) {
    var dx = p[0] - p0[0], dy = p[1] - p0[1], l = Math.sqrt(dx * dx + dy * dy);
    if (l > dist) { dx = dx / l * dist; dy = dy / l * dist; }
    return { dx: Math.round(dx), dy: Math.round(dy), done: l >= dist };
  };
  // 창을 옮기라고 했는데 실제로 따라왔는가(절반 이상 움직였으면 따라온 것)
  L.followed = function (before, after, dist) {
    var dx = after[0] - before[0], dy = after[1] - before[1];
    return Math.sqrt(dx * dx + dy * dy) >= dist * 0.5;
  };

  // 유리가 보는 곳(도시 좌표) = 창 바깥 위치(screenX/Y) + 유리가 창 안 제자리(g0)에서 옮겨 간 만큼.
  // 바깥·안쪽 크기 차이(창틀 두께·제목줄 높이)는 운영체제·배율마다 달라 쓰지 않는다. 창을 화면 맨 위 왼쪽에 붙이면 도시 (0, 0)
  L.glassView = function (m, g, g0) {
    return { x: m.screenX - (m.availLeft || 0) + (g.left - g0.left), y: m.screenY - (m.availTop || 0) + (g.top - g0.top), w: g.w, h: g.h };
  };
  // 팝업 도시 크기 = 창이 화면 안에 있는 동안 유리가 닿는 범위. 창틀(chrome.side 테두리, chrome.top 제목줄·주소줄)은 넉넉히 짐작
  L.popupWorld = function (availW, availH, glass, inner, chrome) {
    return { W: availW - (inner.w - glass.w) - chrome.side * 2, H: availH - (inner.h - glass.h) - chrome.top - chrome.side };
  };

  // 화면 속 창으로 바꾼 이유를 기억할지: 본 창 전체화면 때문이면 그때뿐(끄고 다시 오면 새 창을 다시 시도).
  // 나머지(팝업 막힘 blocked·너무 크게 열림 tooBig·첫 장면에 안 따라옴 noFollow·좌표 멈춤 stuck·오류 error·터치 touch·대체 도구 fallback)는 기억
  L.keepInpage = function (why) { return why !== 'fullscreen'; };
  // 바뀐 이유: 본 창이 전체화면일 때 팝업 크기·이동이 안 된 것은 전체화면 탓. 팝업 차단·오류는 그대로
  L.inpageWhy = function (cause, fullscreen) {
    return fullscreen && (cause === 'fullscreen' || cause === 'tooBig' || cause === 'noFollow' || cause === 'stuck') ? 'fullscreen' : cause;
  };
  // 창문을 눌렀을 때 쓸 창: 'popup' | 'inpage'
  L.windowMode = function (st, o) {
    if (o.touch) return 'inpage';
    return st.inpage && (!st.inpageWhy || L.keepInpage(st.inpageWhy)) ? 'inpage' : 'popup';
  };
  // 이유 없이 저장된 예전 화면 속 창(대체 도구 표시가 'popup')은 전체화면 때문이었을 수 있어 새 창을 한 번 다시 시도
  L.legacyRetry = function (st, flag) { return !!(st.inpage && !st.inpageWhy && flag === 'popup'); };

  H.logic = H.logic || {};
  H.logic.r301 = L;
})();
