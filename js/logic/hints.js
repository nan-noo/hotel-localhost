// 룸서비스 힌트: 방마다 "지금 막힌 단계(stage)"를 고르는 순수 함수. 단계별 문구·그림은 js/game/hints.js(H.hintBook).
// i: { state(그 방의 저장 상태), remaining(남은 손님), find(복도 찾기 훅이 켜짐), knobs(409 방 안 손잡이 수, 구멍에 꽂힌 것 포함),
//      year(304 지금 시대), dark(503 어둠), rooms({ id: 상태 }) }
var H = globalThis.H || (globalThis.H = {});
H.logic = H.logic || {};
(function () {
  'use strict';
  function curtainOpen(s, y) { return H.logic.r304 ? H.logic.r304.curtainOpen(s, y) : !!(s.curtain && s.curtain[y]); }
  var PICK = {
    // 손님이 다 나가면(404 뒤) 로비는 현관, 복도는 로비를 가리킨다(2026-12-16)
    lobby: function (i) { return i.remaining === 0 ? 'leave' : i.remaining === 1 ? 'last' : 'go'; },
    hall: function (i) { return i.find ? 'find' : i.remaining === 0 ? 'out' : 'walk'; },
    '403': function () { return 'read'; },
    '409': function (i, s) {
      // 손잡이가 둘(꽂힌 것 포함)이 되어야 '꽂기'. 하나뿐인 손잡이를 먼저 꽂아도 아직 '복사' 단계(2026-12-16 평가)
      var holes = s.holes || [];
      return ((i.knobs || 0) >= 2 || (holes[0] && holes[1])) ? 'plug' : 'knob';
    },
    '304': function (i, s) {
      if (!s.seed) return i.year === '2026' ? 'drawer' : 'seed';   // 이미 마지막 장이면 달력 말고 서랍
      if (s.planted !== '2006') return 'past';
      var alive = curtainOpen(s, '2006') || curtainOpen(s, '2016');
      return alive && s.saw ? 'cut' : 'grow';
    },
    '301': function (i, s) { return s.arrived ? 'address' : 'chase'; },
    '1004': function (i) { var r = (i.rooms && i.rooms['301']) || {}; return r.arrived ? 'ring' : 'early'; },
    '408': function (i, s) {
      if (!s.left) return 'shy';
      var blocks = s.chair == null || (H.logic.r408 ? H.logic.r408.chairBlocks(s.chair) : true);
      return blocks ? 'chair' : 'catch';
    },
    '413': function (i, s) { return s.bolt ? 'shrink' : 'latch'; },
    '451': function (i, s) { return s.photo ? 'spot' : 'photo'; },
    '503': function (i, s) { return s.removed ? 'reboot' : (i.dark ? 'dark' : 'live'); },
    '404': function (i, s) {
      var d = s.door || {};
      if (!d.blueprint) return 'plan';
      return H.logic.r404 && H.logic.r404.isComplete(d) ? 'open' : 'build';
    },
    '418': function () { return 'tea'; }
  };
  H.logic.hints = {
    // 방 id와 지금 정보 → stage 이름(모르는 방이면 null)
    stage: function (id, i) { var f = PICK[String(id)]; i = i || {}; return f ? f(i, i.state || {}) : null; },
    // 힌트 횟수를 세는 이름: stage마다 따로(stage가 바뀌면 1단계부터)
    countKey: function (key, stage) { return key + ':' + stage; }
  };
})();
