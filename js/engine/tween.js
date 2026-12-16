// 트윈(시간에 따른 값 바꾸기). 모두 Promise를 돌려준다.
(function () {
  'use strict';
  var jobs = [];
  H.ease = {
    linear: function (t) { return t; },
    in: function (t) { return t * t; },
    out: function (t) { return 1 - (1 - t) * (1 - t); },
    inOut: function (t) { return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2; },
    back: function (t) { var c = 1.7; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); },
    bounce: function (t) {
      var n = 7.5625, d = 2.75;
      if (t < 1 / d) return n * t * t; if (t < 2 / d) return n * (t -= 1.5 / d) * t + 0.75;
      if (t < 2.5 / d) return n * (t -= 2.25 / d) * t + 0.9375; return n * (t -= 2.625 / d) * t + 0.984375;
    }
  };
  // fn(k, raw) 를 dur초 동안 매 프레임 부른다. o: { ease, delay, group }
  H.anim = function (dur, fn, o) {
    o = o || {};
    if (H.prefs.reduceMotion && !o.keep) dur = Math.min(dur, 0.15);
    return new Promise(function (res) {
      jobs.push({ t: -(o.delay || 0), dur: Math.max(dur, 1e-4), fn: fn, ease: H.ease[o.ease || 'inOut'] || o.ease, res: res, group: o.group || null });
    });
  };
  // obj의 숫자·배열 속성을 to 값으로. 예: H.tween(door, { rot: [0, -1.2, 0] }, 0.8)
  H.tween = function (obj, to, dur, o) {
    var from = {};
    for (var k in to) from[k] = Array.isArray(obj[k]) ? obj[k].slice() : obj[k];
    return H.anim(dur, function (e) {
      for (var k in to) {
        if (Array.isArray(to[k])) for (var i = 0; i < to[k].length; i++) obj[k][i] = from[k][i] + (to[k][i] - from[k][i]) * e;
        else obj[k] = from[k] + (to[k] - from[k]) * e;
      }
    }, o);
  };
  // 물건 흔들기. 연타해도 어긋나지 않는다: 흔들리는 동안 다시 부르면 처음의 쉬는 자세를 기준으로 새로 흔든다.
  // node[key][axis] = 쉬는 값 + fn(raw). key: 'rot' | 'pos' | 'scl'. 끝나면 정확히 쉬는 값으로 돌아온다.
  H.wobble = function (node, key, axis, dur, fn) {
    if (!node) return Promise.resolve();
    var id = key + axis, all = node.data._wob || (node.data._wob = {}), w = all[id] || (all[id] = { n: 0, live: false, rest: 0 });
    if (!w.live) w.rest = node[key][axis] || 0;
    w.live = true;
    var my = ++w.n;
    return H.anim(dur, function (k, r) { if (my !== w.n) return; node[key][axis] = w.rest + (r >= 1 ? 0 : fn(r)); if (r >= 1) w.live = false; }, { ease: 'linear', group: 'room' })
      .then(function (ok) { if (my === w.n && w.live) { node[key][axis] = w.rest; w.live = false; } return ok; });
  };
  H.after = function (sec, fn) { return H.anim(sec, function () {}, { ease: 'linear', keep: true }).then(fn); };
  // 그룹 이름으로 진행 중인 트윈을 멈춘다(방을 떠날 때 엔진이 'room'을 멈춘다)
  H.stopAnims = function (group) {
    jobs = jobs.filter(function (j) { if (!group || j.group === group) { j.res(false); return false; } return true; });
  };
  H.tickAnims = function (dt) {
    var list = jobs; jobs = [];
    var keep = [];
    list.forEach(function (j) {
      j.t += dt;
      if (j.t < 0) { keep.push(j); return; }
      var r = Math.min(1, j.t / j.dur);
      try { j.fn(j.ease(r), r); } catch (e) { console.error(e); r = 1; }
      if (r >= 1) j.res(true); else keep.push(j);
    });
    jobs = keep.concat(jobs);
  };
  H.animCount = function () { return jobs.length; };
})();
