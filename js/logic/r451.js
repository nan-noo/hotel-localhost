// 451호 한가림의 순수 로직: 일곱 자리 숨바꼭질과 인쇄 사진.
// 난수는 rnd(0~1을 돌려주는 함수)로 받는다. 받은 상태를 고치지 않는다.
var H = globalThis.H || (globalThis.H = {});
(function () {
  // 숨는 자리(물건 뒤·위·아래)
  var SPOTS = ['curtain', 'cabinetTop', 'cabinetSide', 'plant', 'underDesk', 'coat', 'underPrinter'];

  function pick(rnd, avoid) {
    var pool = SPOTS.filter(function (p) { return avoid.indexOf(p) < 0; });
    var i = Math.floor(rnd() * pool.length);
    return pool[Math.max(0, Math.min(pool.length - 1, i))];
  }
  function copy(s) { return { spot: s.spot, photo: s.photo, caught: !!s.caught, moves: s.moves || 0 }; }
  // spot: 지금 숨은 자리, photo: 마지막 인쇄 사진에 찍힌 자리(그 뒤로 옮기면 null)
  function create(rnd) { return { spot: pick(rnd, []), photo: null, caught: false, moves: 0 }; }
  function normalize(s, rnd) {
    s = s || {};
    var n = copy(s);
    if (SPOTS.indexOf(n.spot) < 0) n.spot = pick(rnd, []);
    if (n.photo !== n.spot) n.photo = null;
    return n;
  }
  // 인쇄(사진 찍기): 지금 자리가 찍힌다
  function print(s) { var n = copy(s); if (!n.caught) n.photo = n.spot; return n; }
  // 자리를 누른다 → { state, result: 'caught' | 'flee' | 'moved' | 'miss' }
  function guess(s, place, rnd) {
    var n = copy(s);
    if (n.caught) return { state: n, result: 'caught' };
    if (place === n.spot) {
      if (n.photo === n.spot) { n.caught = true; return { state: n, result: 'caught' }; }
      n.spot = pick(rnd, [s.spot]); n.photo = null; n.moves++;
      return { state: n, result: 'flee' };
    }
    if (n.photo != null && SPOTS.indexOf(place) >= 0) {
      n.spot = pick(rnd, [s.spot, place]); n.photo = null; n.moves++;
      return { state: n, result: 'moved' };
    }
    return { state: n, result: 'miss' };
  }

  H.logic = H.logic || {};
  H.logic.r451 = { SPOTS: SPOTS, create: create, normalize: normalize, print: print, guess: guess };
})();
