// 304호 고대로의 순수 로직: 세 시대(2006·2016·2026)에 걸친 씨앗·커튼·톱·화분 상태 기계.
// DOM·시간·난수를 쓰지 않는다. act는 받은 상태를 고치지 않고 새 상태를 돌려준다.
var H = globalThis.H || (globalThis.H = {});
(function () {
  var YEARS = ['2006', '2016', '2026'];

  function create() {
    // seed: 씨앗 봉투를 가졌나(없어지지 않음), planted: 심은 해, curtain: 해마다 직접 바꾼 커튼(열림 true)
    // sawTaken: 새 톱을 챙긴 해, sawDust: 2026 녹슨 톱이 가루가 됐나, cut: 큰 나무를 베었나
    return { seed: false, planted: null, curtain: {}, saw: false, sawTaken: null, sawDust: false, drawerBroken: false, cut: false };
  }
  function copy(s) {
    var c = {}; for (var k in s) c[k] = s[k];
    c.curtain = {}; for (var y in (s.curtain || {})) c.curtain[y] = s.curtain[y];
    return c;
  }
  // 저장된 상태를 고친다(빠진 값 채우기)
  function normalize(s) {
    var base = create(), out = copy(s || {});
    for (var k in base) if (!(k in out) || out[k] === undefined) out[k] = base[k];
    if (typeof out.curtain !== 'object' || !out.curtain) out.curtain = {};
    if (out.planted != null && YEARS.indexOf(out.planted) < 0) out.planted = null;
    if (out.sawTaken != null && YEARS.indexOf(out.sawTaken) < 0) out.sawTaken = null;
    return out;
  }
  function idx(y) { return YEARS.indexOf(y); }
  function next(y) { var i = idx(y); return i >= 0 && i < YEARS.length - 1 ? YEARS[i + 1] : null; }
  function prev(y) { var i = idx(y); return i > 0 ? YEARS[i - 1] : null; }
  function normYear(y) { return idx(y) >= 0 ? y : YEARS[0]; }

  // 그 해의 커튼: 그 해까지 마지막으로 바꾼 값(기본 닫힘)
  function curtainOpen(s, year) {
    var open = false, c = s.curtain || {};
    for (var i = 0; i <= idx(year); i++) if (YEARS[i] in c) open = !!c[YEARS[i]];
    return open;
  }
  // 2006에 심은 싹이 2016까지 살아남았나(2006이나 2016에 볕이 들었으면)
  function alive(s) { return s.planted === '2006' && (curtainOpen(s, '2006') || curtainOpen(s, '2016')); }

  function potView(s, year) {
    var p = s.planted;
    if (year === '2006') return p === '2006' ? 'seed' : 'empty';
    if (year === '2016') {
      if (p === '2006') return alive(s) ? 'young' : 'wilted';
      return p === '2016' ? 'seed' : 'empty';
    }
    if (p === '2006') return alive(s) ? (s.cut ? 'stump' : 'big') : 'dead';
    if (p === '2016') return 'thin';
    return p === '2026' ? 'seed' : 'empty';
  }
  function sawView(s, year) {
    if (s.sawTaken && idx(s.sawTaken) <= idx(year)) return 'gone';
    if (year === '2006') return 'new';
    if (year === '2016') return 'old';
    return s.sawDust ? 'dust' : 'rusty';
  }
  // 그 해에 보이는 것
  function view(s, year) {
    return {
      pot: potView(s, year), curtain: curtainOpen(s, year), saw: sawView(s, year),
      drawer: year === '2026' && s.drawerBroken ? 'broken' : 'locked'
    };
  }

  // 그 해에 물건 하나를 누른다 → { state, fx }
  function act(s, year, target) {
    s = normalize(s); year = normYear(year);
    var n = copy(s), fx = 'none';
    if (target === 'drawer') {
      if (year !== '2026') fx = 'locked';
      else if (!s.drawerBroken) { n.drawerBroken = true; n.seed = true; fx = 'breakLock'; }
      else { n.seed = true; fx = 'empty'; }
    } else if (target === 'saw') {
      var sv = sawView(s, year);
      if (sv === 'gone') fx = 'emptyHook';
      else if (sv === 'rusty') { n.sawDust = true; fx = 'crumble'; }
      else if (sv === 'dust') fx = 'dust';
      else { n.saw = true; n.sawTaken = year; fx = 'takeSaw'; }
    } else if (target === 'curtain') {
      var open = !curtainOpen(s, year);
      n.curtain[year] = open;
      for (var i = idx(year) + 1; i < YEARS.length; i++) delete n.curtain[YEARS[i]];
      fx = open ? 'open' : 'close';
    } else if (target === 'pot') {
      var pv = potView(s, year);
      if (pv === 'empty') {
        if (s.seed) { n.planted = year; fx = 'plant'; } else fx = 'dig';
      } else if (pv === 'big') {
        if (s.saw) { n.cut = true; fx = 'cut'; } else fx = 'rustle';
      } else if (pv === 'thin') fx = s.saw ? 'bend' : 'rustle';
      else if (pv === 'young') fx = 'rustle';
      else if (pv === 'wilted' || pv === 'dead') fx = 'droop';
      else fx = 'touch';
    } else if (target === 'guest') fx = 'snore';
    return { state: n, fx: fx };
  }
  function solved(s) { return !!(s && s.cut); }
  // 들고 있는 물건을 끌어다 놓기: 그 물건이 쓰이는 곳이면 act와 같은 결과, 아니면 null(제자리로 튕겨 돌아간다)
  // 씨앗 → 빈 화분(심기), 톱 → 다 자란 나무·가느다란 나무(베기·휘청). 2026-12-16 평가 2회차(끌어 놓기 무반응)
  function use(s, year, item, target) {
    s = normalize(s); year = normYear(year);
    if (target !== 'pot') return null;
    var pv = potView(s, year);
    if (item === 'seed' && s.seed && pv === 'empty') return act(s, year, 'pot');
    if (item === 'saw' && s.saw && (pv === 'big' || pv === 'thin')) return act(s, year, 'pot');
    return null;
  }

  H.logic = H.logic || {};
  H.logic.r304 = {
    YEARS: YEARS, create: create, normalize: normalize, next: next, prev: prev, normYear: normYear,
    curtainOpen: curtainOpen, view: view, act: act, use: use, solved: solved
  };
})();
