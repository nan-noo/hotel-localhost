// 408호 오지연의 순수 규칙. 시간은 "탭을 떠난 뒤 흐른 초"를 인자로 받는다(백그라운드 타이머 제한 대비).
var H = globalThis.H || (globalThis.H = {});
H.logic = H.logic || {};
H.logic.r408 = (function () {
  'use strict';
  var START = 1;            // 떠나고 나서 꾸물대는 시간(초)
  var CELLS = 6;            // 침대(0) → 초인종(6). 1초에 한 칸
  var HOLD = 5;             // 초인종을 들고 있는 시간
  var REST = 2;             // 돌아가서 숨어 있는 시간
  var CHAIR = 3;            // 의자가 놓인 칸
  var CYCLE = START + CELLS + HOLD + CELLS + REST;
  var PATH_Z = -0.8, PATH_X0 = -1.5, PATH_X1 = 1.5, PATH_HALF = 0.5;   // 방 안 길(미터)

  // e: 떠난 뒤 흐른 초, chair: 의자가 길을 막고 있는가
  // 돌려주는 값: { phase: hide|go|bump|hold|back, cell(정수 칸), x(소수 칸), rings(지금까지 딩동 수) }
  function at(e, chair) {
    e = Math.max(0, e || 0);
    if (chair) {
      var d = e - START;
      if (d < 0) return { phase: 'hide', cell: 0, x: 0, rings: 0 };
      if (d >= CHAIR) return { phase: 'bump', cell: CHAIR - 1, x: CHAIR - 0.62, rings: 0 };
      return { phase: 'go', cell: Math.floor(d), x: d, rings: 0 };
    }
    var n = Math.floor(e / CYCLE), u = e - n * CYCLE;
    var rings = n + (u >= START + CELLS ? 1 : 0);
    if (u < START) return { phase: 'hide', cell: 0, x: 0, rings: rings };
    u -= START;
    if (u < CELLS) return { phase: 'go', cell: Math.floor(u), x: u, rings: rings };
    u -= CELLS;
    if (u < HOLD) return { phase: 'hold', cell: CELLS, x: CELLS, rings: rings };
    u -= HOLD;
    if (u < CELLS) return { phase: 'back', cell: CELLS - Math.floor(u), x: CELLS - u, rings: rings };
    return { phase: 'hide', cell: 0, x: 0, rings: rings };
  }

  // 탭 제목 생중계
  function title(s, chair) {
    if (s.phase === 'hold') return '딩동! ⌛🔔';
    var out = '';
    for (var i = 0; i < CELLS; i++) out += i === s.cell ? '⌛' : (chair && i === CHAIR ? '🪑' : '·');
    out += '🔔';
    if (s.phase === 'bump') out += ' 쿵';
    return out;
  }

  // 돌아왔을 때: caught(초인종을 들고 있다 들킴) | freeze(오가다 얼어붙음) | none(숨어 있음)
  function onReturn(s) {
    if (s.phase === 'hold') return 'caught';
    if (s.phase === 'hide' || s.x < 0.3) return 'none';
    return 'freeze';
  }

  // 떠난 동안 가장 멀리 간 칸(소수). 돌아왔을 때 바닥에 남은 모래 자국 길이
  function reach(e, chair) {
    e = Math.max(0, e || 0);
    if (!chair && e >= START + CELLS) return CELLS;
    return at(e, chair).x;
  }

  // 의자 위치(월드 [x,y,z])가 길을 막는가
  function chairBlocks(p) {
    return Math.abs(p[2] - PATH_Z) < PATH_HALF && p[0] > PATH_X0 && p[0] < PATH_X1;
  }

  return { START: START, CELLS: CELLS, HOLD: HOLD, REST: REST, CHAIR: CHAIR, CYCLE: CYCLE, PATH_Z: PATH_Z,
    at: at, reach: reach, title: title, onReturn: onReturn, chairBlocks: chairBlocks };
})();
