// 확인용 도구 H.debug. 화면에는 아무것도 보이지 않는다(콘솔·자동 확인 스크립트에서만 쓴다).
(function () {
  'use strict';
  H.debug = {
    // 첫 화면을 건너뛰고 바로 그 장소로
    go: function (route, o) { H.nav.started = true; return H.go(route, Object.assign({ instant: true }, o || {})); },
    // 진행 상태 만들기(게임 쪽 도구가 있으면)
    progress: function (ids) { return H.gameDebug ? H.gameDebug.progress(ids) : null; },
    state: function () { return H.gameDebug ? H.gameDebug.state() : null; },
    // 이름으로 물체 찾기
    find: function (name) { return H.scene.find(name); },
    // 물체의 화면 위치(CSS 픽셀, 가운데). 안 보이면 null
    screenPos: function (name) {
      var n = typeof name === 'string' ? H.scene.find(name) : name; if (!n) return null;
      H.scene.root.updateWorld(null);
      var r = H.screenRect(n); return r ? { x: Math.round(r.cx), y: Math.round(r.cy), w: Math.round(r.w), h: Math.round(r.h) } : null;
    },
    // 누를 수 있는 물체 이름 목록
    pickables: function () { var out = []; H.scene.root.walk(function (n) { if (n.pickable && H.isVisible(n)) out.push(n.name || ('#' + n.id)); }); return out; },
    // 지금 상태 요약
    info: function () { return { route: H.nav.route, room: H.nav.id, fps: H.stats.fps, draws: H.stats.draws, anims: H.animCount(), scale: H.view.scale, low: [H.view.w, H.view.h], title: document.title }; },
    // 연출이 다 끝날 때까지
    idle: function () { return new Promise(function (res) { (function w() { if (H.animCount() === 0 && !H.say.busy()) res(true); else setTimeout(w, 50); })(); }); },
    // 손님 10종 줄세우기(확인용 방 '_lineup')
    lineup: function (kinds) {
      kinds = kinds || H.folk.KINDS;
      H.room({ id: '_lineup', cursor: 'default', palette: H.nav.room && H.nav.room.palette || { ink: '#14100d', paper: '#e6d5ae', accent: '#ffb347' },
        build: function () {
          var S = H.scene; S.ambient = 0.5; S.look.ao = 0.6;
          S.add(H.plane(14, 6, { up: true, albedo: 0.55 })); S.add(H.plane(14, 4, { pos: [0, 2, -1.5], albedo: 0.7 }));
          S.shadow = { pos: [2, 4, 4], target: [0, 0.3, 0], fov: 60, range: 12, intensity: 0.9 };
          kinds.forEach(function (k, i) { var f = H.folk.make(k, { scale: 0.62, name: 'folk-' + k }); f.pos = [(i - (kinds.length - 1) / 2) * 0.95, 0.12, 0]; H.folk.idle(f); S.add(f); });
          if (kinds.length === 1) H.camera.set({ pos: [0, 0.4, 1.05], target: [0, 0.36, 0], fov: 50, parallax: 0 });
          else H.camera.set({ pos: [0, 0.9, 5.6], target: [0, 0.45, 0], fov: 50, parallax: 0 });
        } });
      return H.debug.go('_lineup');
    },
    // 대사 모두 넘기기
    skipSay: function () { for (var i = 0; i < 40 && H.say.busy(); i++) H.ui.advanceSay(); }
  };
})();
