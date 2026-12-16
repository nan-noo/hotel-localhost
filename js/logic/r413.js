// 413호 한아름의 순수 규칙: 브라우저 배율 재기, 빗장·문틀 판정.
// 배율은 실제 값(100% = 1)을 쓴다. 알 수 없을 때만(개발자 도구가 옆에 열림 등) 방에 들어온 때 기준 상대값.
var H = globalThis.H || (globalThis.H = {});
H.logic = H.logic || {};
H.logic.r413 = (function () {
  'use strict';
  var UNBOLT = 1.49, FIT = 0.68, MAX = 5, MIN = 0.25, DIAL = 1.3, DIAL_MAX = 2;
  var SCALES = [1, 1.25, 1.5, 1.75, 2, 2.25, 2.5, 3];   // 흔한 기기 배율

  // 표본 s: { dpr, innerW, outerW, vv(visualViewport.scale) }. st는 이전 결과(처음엔 null)
  // 기기 배율이 바뀌면 그 비율, 아니면 outerW가 그대로인데 innerW가 바뀐 비율. 확대 쪽은 핀치도 인정.
  // 창 크기만 바꾸면(outerW도 바뀜) 그대로. 다른 화면으로 옮겨 기기 배율만 바뀌면(innerW 그대로) 그대로.
  function track(st, s) {
    var vv = s.vv || 1;
    if (!st) return { base: { dpr: s.dpr, vv: vv }, last: s, css: 1, dprBase: s.dpr, ratio: 1 };
    var last = st.last, css = st.css, dprBase = st.dprBase;
    if (s.dpr !== last.dpr && s.innerW === last.innerW) dprBase *= s.dpr / last.dpr;
    else if (s.innerW !== last.innerW && last.innerW > 0 && s.outerW > 0 && Math.abs(s.outerW - last.outerW) < 2) css *= last.innerW / s.innerW;
    var dr = s.dpr / dprBase;
    var r = Math.abs(dr - 1) > 0.01 ? dr : css;
    r *= Math.max(1, vv / (st.base.vv || 1));
    return { base: st.base, last: s, css: css, dprBase: dprBase, ratio: r };
  }

  // 실제 확대 배율. 창 바깥폭/안쪽폭이 기기 배율로 설명되면 그 값, 아니면 null
  function absolute(s) {
    if (!(s.outerW > 0 && s.innerW > 0 && s.dpr > 0)) return null;
    var q = s.outerW / s.innerW, best = null, err = 0.03;
    SCALES.forEach(function (d) { var z = s.dpr / d, e = Math.abs(Math.log(z / q)); if (e < err) { err = e; best = z; } });
    return best;
  }
  // 지금 배율: 실제 값이 있으면 그것(핀치 확대 포함), 없으면 들어온 때 기준
  function measure(st, s) { var a = absolute(s); return a == null ? st.ratio : a * Math.max(1, s.vv || 1); }

  function canUnbolt(r) { return r >= UNBOLT; }
  function fits(r) { return r <= FIT; }
  // 문으로 나가기: out | locked(작아졌지만 빗장) | stuck(아직 큼)
  function exit(state, r) { if (!fits(r)) return 'stuck'; return state.bolt ? 'out' : 'locked'; }
  // 들어올 때의 절대 배율로 더 확대·축소할 여지가 있는가
  function room(abs) { return { zoomIn: abs * 1.5 <= MAX + 1e-6, zoomOut: abs * 0.67 >= MIN - 1e-6 }; }
  function absZoom(outerW, innerW) { return outerW > 0 && innerW > 0 ? outerW / innerW : 1; }
  // 대체 도구(돋보기 손잡이)를 돌렸으면 브라우저 배율과 상관없이 손잡이 눈금만 따른다
  function effective(r, dial) { return dial ? Math.pow(DIAL, dial) : r; }
  function turnDial(dial, dir) { var n = Math.max(-DIAL_MAX, Math.min(DIAL_MAX, (dial || 0) + dir)); return { dial: n, blocked: n === (dial || 0) }; }

  return { UNBOLT: UNBOLT, FIT: FIT, track: track, canUnbolt: canUnbolt, fits: fits, exit: exit, room: room, absZoom: absZoom, absolute: absolute, measure: measure, effective: effective, turnDial: turnDial };
})();
