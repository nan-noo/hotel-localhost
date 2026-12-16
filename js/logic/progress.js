// 진행 상태 순수 로직. DOM·시간·난수를 직접 쓰지 않는다(시간은 now로 받는다).
// 모든 함수는 받은 상태를 고치지 않고 새 상태를 돌려준다.
var H = globalThis.H || (globalThis.H = {});
(function () {
  var VERSION = 1;
  var STUCK_MS = 240000;

  // 손님 방(9명). part는 두고 가는 문 부품.
  var GUESTS = {
    '301': { name: '이사감', cursor: 'move', part: 'plate' },
    '304': { name: '고대로', cursor: 'default', part: 'panel' },
    '403': { name: '금지한', cursor: 'not-allowed', part: 'lock' },
    '404': { name: '공사중', cursor: 'pointer', part: null },
    '408': { name: '오지연', cursor: 'wait', part: 'bell' },
    '409': { name: '복사본', cursor: 'copy', part: 'knobs' },
    '413': { name: '한아름', cursor: 'zoom-in', part: 'frame' },
    '451': { name: '한가림', hiddenName: '■■■', cursor: 'none', part: 'blueprint' },
    '503': { name: '고장난', cursor: 'progress', part: 'lamp' }
  };
  var STAFF = {
    lobby: { name: '오케이', cursor: 'text' },
    '418': { name: '주전자', cursor: 'help' }
  };
  var LEDGER_ORDER = ['301', '304', '403', '404', '408', '409', '413', '451', '503'];
  var STAGE1 = ['403', '409'];
  var STAGE12 = ['403', '409', '304', '301'];
  var BEFORE503 = ['403', '409', '304', '301', '408', '413', '451'];
  var EIGHT = BEFORE503.concat(['503']);
  var ALWAYS = { home: 1, lobby: 1, hall: 1, '418': 1 };

  function clone(o) { return JSON.parse(JSON.stringify(o)); }

  function create(now) {
    return {
      v: VERSION, startedAt: now, finishedAt: null,
      solved: {}, parts: [], hints: {}, hintCount: 0,
      time: {}, cur: null, curAt: null, lastProgressAt: now,
      rooms: {}, announced: ['403', '409'], tea: 0, flags: {}
    };
  }

  function isSolved(s, id) { return !!(s.solved && s.solved[id]); }
  function countSolved(s, ids) { var n = 0; for (var i = 0; i < ids.length; i++) if (isSolved(s, ids[i])) n++; return n; }

  function isOpen(s, id) {
    id = String(id);
    if (ALWAYS[id]) return true;
    switch (id) {
      case '403': case '409': return true;
      case '304': case '301': case '1004': return countSolved(s, STAGE1) >= 1;
      case '408': case '413': case '451': return countSolved(s, STAGE12) >= 3;
      case '503': return countSolved(s, BEFORE503) === BEFORE503.length;
      case '404': return countSolved(s, EIGHT) === EIGHT.length;
      case 'ending': return !!s.finishedAt;   // 2026-12-16 사용자 결정: 404 뒤 로비 현관을 나가야 엔딩
    }
    return false;
  }

  var ALL_IDS = ['403', '409', '304', '301', '1004', '408', '413', '451', '503', '404', 'ending'];
  function openRooms(s) { return ALL_IDS.filter(function (id) { return isOpen(s, id); }); }

  function solve(s, id, now) {
    id = String(id);
    if (isSolved(s, id) || !isOpen(s, id) || !(GUESTS[id] || id === '418')) return { state: s, opened: [], part: null };
    var before = openRooms(s);
    var n = clone(s);
    n.solved[id] = now;
    var part = GUESTS[id] ? GUESTS[id].part : null;
    if (part && n.parts.indexOf(part) < 0) n.parts.push(part);
    n.lastProgressAt = now;
    var after = openRooms(n);
    var opened = after.filter(function (x) { return before.indexOf(x) < 0; });
    return { state: n, opened: opened, part: part };
  }

  function remaining(s) { return 9 - countSolved(s, LEDGER_ORDER); }
  function parts(s) { return (s.parts || []).slice(); }

  function ledger(s) {
    return LEDGER_ORDER.map(function (id) {
      var g = GUESTS[id], out = isSolved(s, id);
      return { room: id, name: (g.hiddenName && !out) ? g.hiddenName : g.name, out: out };
    });
  }

  function useHint(s, id) {
    var n = clone(s);
    var lv = n.hints[id] || 0;
    if (lv < 3) { lv++; n.hints[id] = lv; n.hintCount++; }
    return { state: n, level: lv };
  }
  function hintLevel(s, id) { return (s.hints && s.hints[id]) || 0; }
  function hintCount(s) { return s.hintCount || 0; }

  function enter(s, id, now) {
    var n = clone(s);
    if (n.cur != null && n.curAt != null) n.time[n.cur] = (n.time[n.cur] || 0) + Math.max(0, now - n.curAt);
    n.cur = id; n.curAt = now; n.lastProgressAt = now;
    return n;
  }
  function timeIn(s, id, now) {
    var t = (s.time && s.time[id]) || 0;
    if (s.cur === id && s.curAt != null) t += Math.max(0, now - s.curAt);
    return t;
  }

  function markProgress(s, now) { var n = clone(s); n.lastProgressAt = now; return n; }
  // limitMs: 방이 정한 기다림 시간(없으면 4분)
  function isStuck(s, now, limitMs) {
    var id = s.cur;
    if (!id || !(GUESTS[id]) || isSolved(s, id)) return false;
    return now - (s.lastProgressAt || now) >= (limitMs || STUCK_MS);
  }

  function roomState(s, id) { return clone((s.rooms && s.rooms[id]) || {}); }
  function setRoomState(s, id, obj) { var n = clone(s); n.rooms[id] = clone(obj || {}); return n; }
  function resetRoom(s, id) { var n = clone(s); delete n.rooms[id]; return n; }

  function takeAnnouncements(s) {
    var open = openRooms(s).filter(function (id) { return GUESTS[id] || id === 'ending'; });
    var fresh = open.filter(function (id) { return s.announced.indexOf(id) < 0 && id !== 'ending'; });
    if (!fresh.length) return { state: s, rooms: [] };
    var n = clone(s);
    n.announced = n.announced.concat(fresh);
    return { state: n, rooms: fresh };
  }

  function addTea(s) { var n = clone(s); n.tea = (n.tea || 0) + 1; return n; }
  function finish(s, now) { if (s.finishedAt) return s; var n = clone(s); n.finishedAt = now; return n; }
  function setFlag(s, k, v) { var n = clone(s); n.flags[k] = v; return n; }

  // 손님이 다 나간 뒤(404까지 9명) 문이 데려갈 곳(2026-12-16 사용자 결정): 첫 화면 문 → 로비, 404호 문 → 로비,
  // 로비 현관 → 첫 화면. 엔딩을 보기 전에도 같다. 그 밖의 방이나 손님이 남았으면 null
  var LEAVE = { home: 'lobby', '404': 'lobby', lobby: 'home' };
  function leaveRoute(s, from) {
    if (!s || remaining(s) !== 0) return null;
    return LEAVE[from] || null;
  }
  // 손님이 다 나갔는데 엔딩을 아직 안 봤다 → 로비 현관을 나가면 엔딩
  function endingDue(s) { return !!s && remaining(s) === 0 && !s.finishedAt; }

  function serialize(s) { return JSON.stringify(s); }
  function deserialize(str, now) {
    var o;
    try { o = JSON.parse(str); } catch (e) { return create(now); }
    if (!o || typeof o !== 'object' || o.v !== VERSION) return create(now);
    var base = create(o.startedAt != null ? o.startedAt : now);
    for (var k in base) if (o[k] !== undefined && o[k] !== null) base[k] = o[k];
    if (o.finishedAt) base.finishedAt = o.finishedAt;
    ['solved', 'hints', 'time', 'rooms', 'flags'].forEach(function (k) { if (typeof base[k] !== 'object' || Array.isArray(base[k])) base[k] = {}; });
    ['parts', 'announced'].forEach(function (k) { if (!Array.isArray(base[k])) base[k] = []; });
    return base;
  }

  function guest(id) {
    var g = GUESTS[id] || (id === '418' ? STAFF[id] : null);
    return g ? { name: g.name, cursor: g.cursor, part: g.part || null } : null;
  }

  H.progress = {
    VERSION: VERSION, STUCK_MS: STUCK_MS, LEDGER_ORDER: LEDGER_ORDER,
    GUEST_ROOMS: LEDGER_ORDER.slice(),
    create: create, isOpen: isOpen, openRooms: openRooms, isSolved: isSolved,
    solve: solve, remaining: remaining, parts: parts, ledger: ledger,
    useHint: useHint, hintLevel: hintLevel, hintCount: hintCount,
    enter: enter, timeIn: timeIn, markProgress: markProgress, isStuck: isStuck,
    roomState: roomState, setRoomState: setRoomState, resetRoom: resetRoom,
    takeAnnouncements: takeAnnouncements, addTea: addTea, finish: finish, setFlag: setFlag, leaveRoute: leaveRoute, endingDue: endingDue,
    serialize: serialize, deserialize: deserialize, guest: guest,
    staff: function (id) { var g = STAFF[id]; return g ? { name: g.name, cursor: g.cursor } : null; }
  };
})();
