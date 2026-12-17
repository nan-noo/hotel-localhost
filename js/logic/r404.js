// 404호(공사중)의 순수 규칙: 문 부품 붙이기 순서, 찾기 대체 입력 판정, 방문자 수.
// DOM·시간·난수를 직접 쓰지 않는다. tests/r404.test.js
var H = globalThis.H || (globalThis.H = {});
(function () {
  var PARTS = ['frame', 'panel', 'knob', 'lock', 'bell', 'plate', 'lamp'];
  var FROM_PROGRESS = { frame: 'frame', panel: 'panel', knobs: 'knob', lock: 'lock', bell: 'bell', plate: 'plate', lamp: 'lamp' };

  function create() { return { blueprint: false, attached: [] }; }
  function copy(s) { return { blueprint: !!s.blueprint, attached: (s.attached || []).slice() }; }
  function unroll(s) { var n = copy(s); n.blueprint = true; return n; }

  // 진행 상태의 부품 목록(knobs, blueprint 포함) → 문 부품 이름
  function doorParts(list) {
    var out = [];
    (list || []).forEach(function (p) { var d = FROM_PROGRESS[p]; if (d && out.indexOf(d) < 0) out.push(d); });
    return out;
  }
  function has(s, p) { return (s.attached || []).indexOf(p) >= 0; }
  // 지금 붙일 수 있는 부품: 문틀 → 문짝 → 나머지 아무 순서
  function next(s) {
    if (!has(s, 'frame')) return ['frame'];
    if (!has(s, 'panel')) return ['panel'];
    return PARTS.filter(function (p) { return !has(s, p); });
  }
  function check(s, part) {
    if (PARTS.indexOf(part) < 0) return 'unknown';
    if (!s.blueprint) return 'noplan';
    if (has(s, part)) return 'dup';
    return next(s).indexOf(part) >= 0 ? 'ok' : 'early';
  }
  function attach(s, part) {
    var r = check(s, part);
    if (r !== 'ok') return { state: s, result: r };
    var n = copy(s); n.attached.push(part);
    return { state: n, result: 'ok' };
  }
  function isComplete(s) { return PARTS.every(function (p) { return has(s, p); }); }
  function layers(s) { return (s.attached || []).length; }

  // 놓은 자리가 목표 근처인가(벽과 나란한 x·y만 본다)
  function near(p, target, tol) { return Math.hypot(p[0] - target[0], p[1] - target[1]) <= tol; }

  // 찾기 막대 대체 입력: 공사중, 공 사중, 공사중씨/님
  function findAnswer(text) {
    var t = String(text == null ? '' : text).replace(/\s+/g, '');
    t = t.replace(/(씨|님)$/, '');
    return t === '공사중';
  }

  // ⌘/Ctrl+F를 누른 뒤 벽의 찾기 칸을 대신 켤 것인가.
  // focused: 페이지가 아직 초점을 갖고 있다(= 브라우저 찾기 창이 안 떴다). returns: 찾기 창에 갔다가 못 찾고 돌아온 횟수
  function findAssist(o) { return o.fromReturn ? o.returns >= 2 : !!o.focused; }

  // 방문자 수(엔딩 뒤 404호에 들어올 때마다). dayKey: 'YYYY-MM-DD'
  // endedDay: 처음 엔딩한 날. 주면 엔딩의 0→1을 첫 방문으로 쳐서, 기록이 없을 때 다음은 2가 된다
  function countVisit(v, dayKey, endedDay) {
    v = v || (endedDay ? { total: 1, today: 1, day: endedDay } : { total: 0, today: 0, day: null });
    return { total: (v.total || 0) + 1, today: v.day === dayKey ? (v.today || 0) + 1 : 1, day: dayKey };
  }

  H.logic = H.logic || {};
  H.logic.r404 = { PARTS: PARTS, create: create, unroll: unroll, doorParts: doorParts, next: next, check: check, attach: attach,
    isComplete: isComplete, layers: layers, near: near, findAnswer: findAnswer, findAssist: findAssist, countVisit: countVisit };
})();
