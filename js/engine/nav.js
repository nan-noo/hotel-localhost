// 방 등록, 이동(주소·히스토리), 방 바꾸기 연출, 저장.
// 엔진은 방 번호나 이야기를 모른다. 게임 쪽 설정 H.game이 규칙을 알려 준다(docs/engine-api.md).
(function () {
  'use strict';
  H.rooms = {};
  // 방 등록
  H.room = function (def) {
    if (!def || !def.id) throw new Error('방에는 id가 있어야 합니다');
    H.rooms[String(def.id)] = def;
    return def;
  };

  // ---------- 저장(localStorage, 예외 안전) ----------
  H.store = {
    key: function (k) { return ((H.game && H.game.saveKey) || 'game') + ':' + k; },
    get: function (k, def) { try { var v = localStorage.getItem(H.store.key(k)); return v == null ? def : v; } catch (e) { return def; } },
    set: function (k, v) { try { localStorage.setItem(H.store.key(k), v); return true; } catch (e) { return false; } },
    remove: function (k) { try { localStorage.removeItem(H.store.key(k)); } catch (e) {} },
    session: {
      get: function (k) { try { return sessionStorage.getItem(H.store.key(k)); } catch (e) { return null; } },
      set: function (k, v) { try { sessionStorage.setItem(H.store.key(k), v); } catch (e) {} },
      remove: function (k) { try { sessionStorage.removeItem(H.store.key(k)); } catch (e) {} }
    }
  };

  // ---------- 주소 ----------
  // H.game.router = { mode: 'hash' | 'path', base: '/' }
  var R = H.router = {
    cfg: function () { return (H.game && H.game.router) || { mode: 'hash' }; },
    parse: function (loc) {
      loc = loc || location;
      var c = R.cfg();
      if (c.mode === 'path') {
        var base = c.base || '/', p = decodeURIComponent(loc.pathname);
        if (p.indexOf(base) === 0) p = p.slice(base.length);
        return p.replace(/^\/+|\/+$/g, '');
      }
      return decodeURIComponent((loc.hash || '').replace(/^#/, ''));
    },
    href: function (route) {
      var c = R.cfg();
      if (c.mode === 'path') return (c.base || '/') + route + location.search;
      return location.pathname + location.search + (route ? '#' + route : '');
    },
    split: function (route) { route = String(route || ''); var i = route.indexOf('/'); return i < 0 ? { id: route, sub: null } : { id: route.slice(0, i), sub: route.slice(i + 1) }; }
  };

  var nav = H.nav = { route: null, id: null, sub: null, room: null, ctx: null, busy: false, started: false, target: null, history: [] };
  var hist = 0;

  function fade(v, dur) { var from = H.fade; return H.anim(dur, function (k) { H.fade = from + (v - from) * k; }, { ease: 'linear', keep: true }); }

  // 방 상태(저장되는 객체). 게임 설정이 보관한다.
  function loadRoomState(id, room) {
    var s = H.game && H.game.roomState ? H.game.roomState(id) : {};
    if (room.initialState) {
      var init = room.initialState();
      for (var k in init) if (!(k in s)) s[k] = init[k];
    }
    return s;
  }
  H.saveRoom = function () {
    if (nav.ctx && H.game && H.game.setRoomState) H.game.setRoomState(nav.ctx.id, nav.ctx.state);
  };

  // 이동. route 예: 'lobby', '403', '304/2006'. o: { replace, instant, from, focus, noHistory }
  H.go = function (route, o) {
    o = o || {};
    route = String(route == null ? '' : route);
    if (!o.noHistory) {
      var url = R.href(route), st = { route: route, n: ++hist };
      try { if (o.replace) history.replaceState(st, '', url); else history.pushState(st, '', url); } catch (e) {}
    }
    return switchTo(route, o);
  };
  H.back = function () { history.back(); };

  // 지금 방에서 하위 상태만 바꾼다(예: 304/2016). 히스토리 한 칸을 만든다
  H.nav.setSub = function (sub, o) {
    o = o || {};
    var route = nav.id + (sub != null && sub !== '' ? '/' + sub : '');
    try {
      var st = { route: route, n: ++hist };
      if (o.replace) history.replaceState(st, '', R.href(route)); else history.pushState(st, '', R.href(route));
    } catch (e) {}
    nav.sub = sub; nav.route = route; H.title.refresh();
  };

  var queue = Promise.resolve(), lastAsk = { route: null, t: -1e9 };
  function switchTo(route, o) {
    lastAsk = { route: route, t: performance.now() };
    queue = queue.then(function () { return doSwitch(route, o); }).catch(function (e) { console.error(e); });
    return queue;
  }

  function doSwitch(route, o) {
    var sp = R.split(route);
    // 게임 규칙으로 갈 수 있는지(못 가면 다른 곳으로)
    if (H.game && H.game.resolve) {
      var r = H.game.resolve(sp.id, sp.sub, o);
      if (r && r.route != null && r.route !== route) {
        o = Object.assign({}, o, r.opts || {});
        if (r.replaceUrl !== false) try { history.replaceState({ route: r.route, n: ++hist }, '', R.href(r.route)); } catch (e) {}
        route = r.route; sp = R.split(route);
      }
    }
    var room = H.rooms[sp.id] || (H.game && H.game.placeholder ? H.game.placeholder(sp.id) : null) || H.rooms[(H.game && H.game.fallbackRoom) || ''];
    if (!room) { console.warn('방 없음: ' + sp.id); return; }

    // 같은 방이면 하위 상태만
    if (nav.room === room && nav.id === sp.id && !o.rebuild) {
      if (nav.sub !== sp.sub) {
        var prev = nav.sub; nav.sub = sp.sub; nav.route = route;
        if (room.onSub) { try { room.onSub(sp.sub, { from: prev }); } catch (e) { console.error(e); } }
        H.title.refresh();
      }
      return;
    }
    var from = nav.id;
    var unlock = H.input.lock();
    var p = Promise.resolve();
    if (nav.room && !o.instant) p = fade(1, H.prefs.reduceMotion ? 0.05 : 0.25);
    return p.then(function () {
      leaveCurrent();
      nav.room = room; nav.id = sp.id; nav.sub = sp.sub; nav.route = route;
      var state = loadRoomState(sp.id, room);
      var ctx = nav.ctx = {
        id: sp.id, sub: sp.sub, from: from, state: state, focus: o.focus || null, opts: o,
        first: !(H.game && H.game.visited && H.game.visited(sp.id)),
        save: H.saveRoom
      };
      if (H.game && H.game.onEnter) H.game.onEnter(sp.id, ctx);
      H.scene.clear();
      H.camera.set({ pos: [0, 1.6, 4], target: [0, 1.4, 0], fov: 50, parallax: 0.08 });
      H.input.clearA11y();
      H.input.setCursor(room.cursor || 'default');
      if (room.palette) H.setPalette(room.palette, from == null ? 0 : 0.8);
      var sc = typeof room.scroll === 'function' ? room.scroll(ctx) : (room.scroll || 0);
      H.setScroll(sc);
      if (!o.keepScroll) window.scrollTo(0, 0);
      H.ui.roomChanged(room, ctx);
      try { if (room.build) room.build(ctx); } catch (e) { console.error(e); }
      try { if (room.enter) room.enter(ctx); } catch (e) { console.error(e); }
      if (room.ambient && H.audio) H.audio.ambient(room.ambient);
      H.title.refresh();
      H.emit('roomenter', sp.id, ctx);
      unlock();
      if (!o.instant || H.fade > 0) return fade(0, H.prefs.reduceMotion ? 0.05 : 0.35);
    });
  }
  function leaveCurrent() {
    if (!nav.room) return;
    try { if (nav.room.leave) nav.room.leave(nav.ctx); } catch (e) { console.error(e); }
    H.saveRoom();
    H.stopAnims('room');
    H.input.unlockAll();
    H.ui.clearSay();
    if (H.audio) H.audio.ambient(null);
    H.emit('roomleave', nav.id);
    H.title.restore(); H.favicon.restore();
  }

  // 문서 스크롤 길이(복도처럼 실제 스크롤로 걷는 방). px
  H.setScroll = function (px) {
    var s = document.getElementById('scroller');
    if (s) s.style.height = px ? (window.innerHeight + px) + 'px' : '0px';
    H.scrollMax = px || 0;
  };

  // ---------- 히스토리 ----------
  function onPop(e) {
    var st = e.state;
    if (st && st.start && nav.started) {
      // 처음 화면 기록에 닿음: 게임이 연출하고 앞으로 되돌린다
      if (H.game && H.game.onBackToStart) { try { H.game.onBackToStart(nav.id); } catch (er) { console.error(er); } }
      history.forward();
      return;
    }
    var route = R.parse();
    // 아직 첫 화면이면 주소만 기억한다(문을 열면 그리로 간다)
    if (!nav.started) { nav.target = route || nav.target; H.title.refresh(); return; }
    if (route === nav.route) return;
    switchTo(route, { from: nav.id, pop: true });
  }
  window.addEventListener('popstate', onPop);
  window.addEventListener('hashchange', function () {
    if (R.cfg().mode !== 'hash') return;
    var route = R.parse();
    // 주소창에서 #을 고치면 popstate와 hashchange가 잇달아 온다. popstate가 방금 같은 주소로 보냈으면 또 보내지 않는다
    // (두 번 보내면 304처럼 들어올 때 주소를 고치는 방에서 주소와 화면이 어긋난다)
    if (route === lastAsk.route && performance.now() - lastAsk.t < 1000) return;
    if (route !== nav.route && nav.started) switchTo(route, { from: nav.id });
  });

  // ---------- 시작 ----------
  // 새로 열면 늘 시작 방(첫 화면)부터. 단 H.hooks.boot(route)가 true를 돌려주면 그 방으로 바로 간다.
  H.bootNav = function () {
    var route = R.parse();
    var direct = false;
    if (H.hooks.boot) { try { direct = H.hooks.boot(route) === true; } catch (e) { console.error(e); } }
    var start = H.game && H.game.startRoom;
    if (direct || !start) {
      nav.started = true;
      return H.go(route || (H.game && H.game.defaultRoute) || '', { replace: true, instant: true });
    }
    nav.target = route || (H.game && H.game.defaultRoute) || '';
    try { history.replaceState({ start: true, route: nav.target }, '', R.href(nav.target)); } catch (e) {}
    return switchTo(start, { instant: true, start: true });
  };
  // 시작 방에서 게임으로 들어간다(첫 화면 문을 열었을 때)
  H.enterGame = function (o) {
    nav.started = true;
    return H.go(nav.target, Object.assign({ from: nav.id }, o || {}));
  };
  window.addEventListener('pagehide', function () { H.saveRoom(); if (H.game && H.game.flush) H.game.flush(); });
  document.addEventListener('visibilitychange', function () { if (document.hidden) { H.saveRoom(); if (H.game && H.game.flush) H.game.flush(); } });
})();
