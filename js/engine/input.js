// 입력: 마우스 광선, 올리기·누르기·끌기, 등불 위치, 커서, 키보드 접근(투명 버튼).
(function () {
  'use strict';
  var v3 = H.v3, m4 = H.m4;
  var stage, a11y;
  var I = H.input = {
    x: 0, y: 0, nx: 0, ny: 0, inside: false, hit: null, hover: null, dragging: null,
    cursor: 'default', locks: 0, lastMove: 0
  };
  var down = null, hovered = [];

  // 방의 빈 공간 커서. CSS cursor 값('not-allowed', 'none' 등)
  I.setCursor = function (c) { I.cursor = c || 'default'; applyCursor(); };
  // 연출 중에 입력을 막는다. 돌려주는 함수를 부르면 풀린다
  I.lock = function () { I.locks++; var done = false; return function () { if (!done) { done = true; I.locks = Math.max(0, I.locks - 1); } }; };
  I.unlockAll = function () { I.locks = 0; };

  function applyCursor() {
    if (!stage) return;
    var c = I.cursor;
    if (I.dragging) c = 'grabbing';
    else if (I.hover && I.locks === 0) c = I.hover.cursor || (I.hover.drag ? 'grab' : 'pointer');
    if (stage.style.cursor !== c) stage.style.cursor = c;
  }

  function updateRay() {
    var r = H.camera.ray(I.nx, I.ny);
    I.ray = r;
    var hit = H.raycast(r);
    I.hit = hit;
    // 등불: 닿은 면에서 카메라 쪽으로 조금 앞
    var lp = H.scene.lamp, tgt;
    if (hit) tgt = v3.add(hit.point, v3.add(v3.scale(r.d, -lp.offset), v3.scale(hit.normal, lp.offset * 0.5)));
    else tgt = v3.add(r.o, v3.scale(r.d, 5));
    I.lampTarget = tgt;
    var t = null;
    if (hit && I.locks === 0 && !I.dragging) t = H.pickTarget(hit.node);
    if (t !== I.hover) {
      var old = I.hover; I.hover = t;
      if (old && old.onHover) try { old.onHover(false); } catch (e) { console.error(e); }
      if (t && t.onHover) try { t.onHover(true, hit); } catch (e) { console.error(e); }
    }
    applyCursor();
  }
  // 지금 바로 다시 재기. 마우스가 무대 위에 있으면(inside) tick이 매 프레임 다시 재므로 따로 부를 일은 드물다
  I.refresh = function () { if (I.inside) updateRay(); };

  // still: 마우스가 움직이지 않은 이벤트(휠·pointerover)라 lastMove는 그대로
  function setPos(e, still) {
    I.x = e.clientX; I.y = e.clientY; if (!still) I.lastMove = performance.now();
    var cw = parseFloat(H.view.canvas.style.width) || H.view.cssW, ch = parseFloat(H.view.canvas.style.height) || H.view.cssH;
    I.nx = (e.clientX / cw) * 2 - 1; I.ny = 1 - (e.clientY / ch) * 2;
    H.camera.mouse = [H.clamp(I.nx, -1, 1), H.clamp(I.ny, -1, 1)];
  }

  // 끌기 평면과 광선의 교점
  function planeHit(ray, pl) {
    var dn = v3.dot(ray.d, pl.n); if (Math.abs(dn) < 1e-6) return null;
    var t = v3.dot(v3.sub(pl.p, ray.o), pl.n) / dn; if (t < 0) return null;
    return v3.add(ray.o, v3.scale(ray.d, t));
  }
  function dragPlane(node, d) {
    var wp = node.worldPos();
    if (d.plane && d.plane.n) return { n: v3.norm(d.plane.n), p: d.plane.p || wp };
    if (d.plane === 'xy') return { n: [0, 0, 1], p: wp };
    if (d.plane === 'yz') return { n: [1, 0, 0], p: wp };
    if (d.plane === 'view') return { n: v3.norm(v3.sub(H.camera.eye, wp)), p: wp };
    return { n: [0, 1, 0], p: wp }; // 'xz' 기본: 바닥과 나란한 평면
  }
  function toParent(node, w) { return node.parent ? m4.point(m4.invert(node.parent.world), w) : w; }

  function onMove(e) {
    I.inside = true; setPos(e);
    if (I.dragging) {
      var dg = I.dragging, r = H.camera.ray(I.nx, I.ny), p = planeHit(r, dg.plane);
      if (p) {
        var w = v3.add(p, dg.off);
        if (dg.node.drag.constrain) w = dg.node.drag.constrain(w) || w;
        dg.node.pos = toParent(dg.node, w); dg.node.updateWorld(dg.node.parent ? dg.node.parent.world : null);
        dg.moved = true;
        if (dg.node.drag.move) try { dg.node.drag.move(w, dg.node); } catch (er) { console.error(er); }
      }
    }
    if (down && Math.hypot(e.clientX - down.x, e.clientY - down.y) > 6) down.far = true;
  }
  function onDown(e) {
    if (e.button !== 0) return;
    setPos(e); updateRay();
    if (I.locks) return;
    var t = I.hover;
    down = { x: e.clientX, y: e.clientY, t: performance.now(), node: t, hit: I.hit, far: false };
    if (t && t.drag) {
      var pl = dragPlane(t, t.drag), p = planeHit(I.ray, pl) || I.hit.point;
      I.dragging = { node: t, plane: pl, off: v3.sub(t.worldPos(), p), start: t.pos.slice(), moved: false };
      if (t.drag.start) try { t.drag.start(t, I.hit); } catch (er) { console.error(er); }
      try { stage.setPointerCapture(e.pointerId); } catch (er) {}
      applyCursor();
    }
  }
  function onUp(e) {
    if (e.button !== 0) return;
    var dg = I.dragging;
    if (dg) {
      I.dragging = null;
      // 놓은 자리 아래에 있는 물체(끌던 물체 빼고)
      var below = H.raycast(H.camera.ray(I.nx, I.ny), function (n) { var q = n; while (q) { if (q === dg.node) return false; q = q.parent; } return true; });
      if (dg.node.drag.drop) try { dg.node.drag.drop(dg.node.worldPos(), below, dg.node, dg); } catch (er) { console.error(er); }
      if (!dg.moved && dg.node.onClick) fire(dg.node, down && down.hit);
      down = null; updateRay(); return;
    }
    // 누른 뒤 거의 안 움직였으면(6px 이내, down.far) 누를 때의 물체로 보낸다. 움직이는 물체(손님 등)의 가장자리를 누르면
    // 떼는 순간 물체가 비켜 마우스 아래가 바뀌어 클릭이 사라졌다(서버 담당 제보). 그 사이 사라진·못 누르게 된 물체는 뺀다
    if (down && !down.far && down.node && down.node.pickable && inScene(down.node) && I.locks === 0) fire(down.node, down.hit);
    else if (down && !down.far && !down.node && I.locks === 0) H.emit('emptyClick', down.hit);
    down = null;
  }
  function inScene(n) { while (n) { if (!n.visible) return false; if (n === H.scene.root) return true; n = n.parent; } return false; }
  function fire(node, hit) {
    if (!node.onClick) return;
    try { node.onClick(hit || {}, node); } catch (er) { console.error(er); }
  }
  I.click = fire;

  I.init = function (st) {
    stage = st; H.view.canvas = st.querySelector('canvas') || st;
    st.addEventListener('pointermove', onMove);
    st.addEventListener('pointerdown', onDown);
    window.addEventListener('pointerup', onUp);
    st.addEventListener('pointerleave', function () { I.inside = false; if (I.hover && I.hover.onHover) I.hover.onHover(false); I.hover = null; H.emit('pointerleave'); });
    st.addEventListener('pointerenter', function () { H.emit('pointerenter'); });
    // 마우스가 움직이지 않아도 무대 위에 있다는 것을 아는 때. 매 프레임 다시 재기(tick)는 inside일 때만 도는데,
    // 페이지를 새로 연 뒤·대사창 같은 UI가 마우스 밑에서 사라진 뒤에는 pointermove가 오기 전까지 inside가 false라
    // 휠로 걷거나 카메라가 움직여도 커서·hover가 그대로였다(2026-12-16 서버 평가: 복도 안내판 위 기본 화살표인데 눌림)
    st.addEventListener('pointerover', function (e) { I.inside = true; setPos(e, true); });
    window.addEventListener('wheel', function (e) { if (stage.contains(e.target)) { I.inside = true; setPos(e, true); } }, { passive: true, capture: true });
    document.addEventListener('mouseleave', function () { H.emit('mouseoutwindow'); });
    a11y = document.getElementById('a11y');
  };

  // 매 프레임: 등불 따라가기, 올림 반응, (가끔) 접근 버튼 위치
  var a11yT = 0, buttons = new Map(), highlights = [], hlT = 0;
  // 물체를 몇 초 동안 반짝이게 한다(룸서비스 힌트를 닫은 뒤 등)
  I.highlight = function (node, secs) { if (!node) return; highlights = highlights.filter(function (h) { return h.node !== node; }); highlights.push({ node: node, left: secs || 5 }); };
  I.tick = function (dt) {
    if (I.inside && (I.locks === 0 || true)) updateRay();
    var lp = H.scene.lamp;
    if (I.lampTarget) {
      var k = 1 - Math.exp(-dt * (lp.follow || 10));
      H.scene.lampPos = v3.lerp(H.scene.lampPos, I.lampTarget, k);
    }
    H.scene.root.walk(function (n) {
      if (!n.pickable) return;
      var want = (n === I.hover || n === I.focusNode) ? 1 : 0;
      n.hover += (want - n.hover) * Math.min(1, dt * 14);
      if (n.hover < 0.01) n.hover = 0;
    });
    // 힌트 강조: 은은하게 밝아졌다 어두워지기(외곽선 포함)
    hlT += dt;
    highlights = highlights.filter(function (h) {
      h.left -= dt;
      if (h.left <= 0 || !h.node.parent && h.node !== H.scene.root) { if (!h.node.pickable) h.node.hover = 0; return false; }
      var k = 0.35 + 0.35 * (0.5 + 0.5 * Math.sin(hlT * 5));
      h.node.hover = Math.max(h.node.pickable ? h.node.hover : 0, k * Math.min(1, h.left));
      return true;
    });
    a11yT -= dt;
    if (a11yT <= 0) { a11yT = 0.2; layoutA11y(); }
  };

  // 화면 위 크기(CSS 픽셀 상자). 뒤에 있거나 안 보이면 null
  H.screenRect = function (node) {
    var minx = 1e9, miny = 1e9, maxx = -1e9, maxy = -1e9, any = false;
    node.walk(function (n) {
      if (!n.geo || !H.isVisible(n)) return;
      var a = n.geo.min, b = n.geo.max;
      for (var i = 0; i < 8; i++) {
        var p = m4.point(n.world, [i & 1 ? b[0] : a[0], i & 2 ? b[1] : a[1], i & 4 ? b[2] : a[2]]);
        var s = H.camera.toScreen(p); if (!s) continue;
        any = true; minx = Math.min(minx, s.x); maxx = Math.max(maxx, s.x); miny = Math.min(miny, s.y); maxy = Math.max(maxy, s.y);
      }
    });
    if (!any) return null;
    return { x: minx, y: miny, w: maxx - minx, h: maxy - miny, cx: (minx + maxx) / 2, cy: (miny + maxy) / 2 };
  };

  function layoutA11y() {
    if (!a11y) return;
    var seen = new Set();
    H.scene.root.walk(function (n) {
      if (!n.pickable || !n.label || !H.isVisible(n) || !(n.onClick || n.drag)) return;
      var r = H.screenRect(n);
      if (!r || r.x > H.view.cssW || r.y > H.view.cssH || r.x + r.w < 0 || r.y + r.h < 0) return;
      seen.add(n);
      var b = buttons.get(n);
      if (!b) {
        b = document.createElement('button'); b.type = 'button'; b.className = 'a11y-btn';
        b.addEventListener('focus', function () { I.focusNode = n; });
        b.addEventListener('blur', function () { if (I.focusNode === n) I.focusNode = null; });
        b.addEventListener('click', function (e) { e.preventDefault(); if (I.locks === 0) fire(n, { keyboard: true, point: n.worldPos() }); });
        a11y.appendChild(b); buttons.set(n, b);
      }
      if (b.getAttribute('aria-label') !== n.label) b.setAttribute('aria-label', n.label);
      var x = Math.max(0, r.x), y = Math.max(0, r.y), w = Math.min(H.view.cssW, r.x + r.w) - x, h = Math.min(H.view.cssH, r.y + r.h) - y;
      b.style.transform = 'translate(' + x.toFixed(0) + 'px,' + y.toFixed(0) + 'px)';
      b.style.width = Math.max(8, w).toFixed(0) + 'px'; b.style.height = Math.max(8, h).toFixed(0) + 'px';
    });
    buttons.forEach(function (b, n) { if (!seen.has(n)) { if (document.activeElement === b) b.blur(); b.remove(); buttons.delete(n); } });
  }
  I.clearA11y = function () { buttons.forEach(function (b) { b.remove(); }); buttons.clear(); I.focusNode = null; I.hover = null; I.dragging = null; highlights = []; };
})();
