// 글꼴 싣기, 캔버스 그림 도구, 글자 텍스처, 힌트용 그림문자.
(function () {
  'use strict';
  H.FONT = 'Galmuri11';
  H.fontReady = false;
  // font-data.js(base64)에서 글꼴을 싣는다. file://에서도 된다.
  H.loadFont = function () {
    if (!H.FONT_B64 || !window.FontFace) return Promise.resolve(false);
    try {
      var bin = atob(H.FONT_B64), buf = new Uint8Array(bin.length);
      for (var i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i);
      var ff = new FontFace(H.FONT, buf.buffer);
      return ff.load().then(function (f) { document.fonts.add(f); H.fontReady = true; return true; }).catch(function () { return false; });
    } catch (e) { return Promise.resolve(false); }
  };

  // 새 캔버스. 그리기 함수 draw(ctx, w, h)를 바로 부른다
  H.canvas = function (w, h, draw) {
    var c = document.createElement('canvas'); c.width = w; c.height = h;
    var ctx = c.getContext('2d'); ctx.imageSmoothingEnabled = false;
    if (draw) draw(ctx, w, h);
    return c;
  };
  // 픽셀 글꼴 글자. size는 12의 배수가 가장 또렷하다(Galmuri11은 12px 격자)
  // 가운데·오른쪽 맞춤은 폭을 재서 왼쪽 끝을 정수 자리로 맞춘 뒤 왼쪽 맞춤으로 그린다.
  // canvas의 align center는 글줄 폭이 홀수면 반 칸에 걸려 획 전체가 회색이 되고, 회색은 화면에서 디더 점이 된다(1배에서 안 읽힘, 2026-12-16 서버 평가)
  H.text = function (ctx, str, x, y, o) {
    o = o || {};
    ctx.font = (o.size || 12) + 'px ' + H.FONT;
    ctx.textBaseline = o.baseline || 'top';
    var al = o.align || 'left';
    if (al === 'center' || al === 'right' || al === 'end') { var tw = ctx.measureText(str).width; x = al === 'center' ? x - tw / 2 : x - tw; }
    ctx.textAlign = 'left';
    ctx.fillStyle = o.color || '#000';
    ctx.fillText(str, Math.round(x), Math.round(y));
  };
  H.measure = function (ctx, str, size) { ctx.font = (size || 12) + 'px ' + H.FONT; return ctx.measureText(str).width; };

  // 글자만 있는 판(투명 바탕은 잘라낸다). 돌려주는 값: 평면 노드
  // o: { size, color, bg, pad, scale(미터/픽셀), glow, albedo, name, align }
  H.textPlane = function (str, o) {
    o = o || {};
    var size = o.size || 12, pad = o.pad != null ? o.pad : 2;
    var tmp = H.canvas(4, 4);
    var lines = String(str).split('\n');
    var w = Math.ceil(Math.max.apply(null, lines.map(function (l) { return H.measure(tmp.getContext('2d'), l, size); }))) + pad * 2;
    var h = lines.length * (size + 2) + pad * 2;
    var cv = H.canvas(w, h, function (ctx) {
      if (o.bg) { ctx.fillStyle = o.bg; ctx.fillRect(0, 0, w, h); }
      lines.forEach(function (l, i) { H.text(ctx, l, o.align === 'center' ? w / 2 : pad, pad + i * (size + 2), { size: size, color: o.color || '#000', align: o.align === 'center' ? 'center' : 'left' }); });
    });
    var s = o.scale || 0.01;
    var n = H.plane(w * s, h * s, { name: o.name, albedo: o.albedo != null ? o.albedo : 1, glow: o.glow || 0, mapGlow: !!o.glow, unlit: o.unlit, outline: o.outline === true });
    n.mat.map = H.tex(cv); n.data.canvas = cv;
    return n;
  };

  // 캔버스에 그린 판(그림·글자 무엇이든). draw(ctx,w,h). scale: 미터/픽셀
  H.canvasPlane = function (w, h, draw, o) {
    o = o || {};
    var cv = H.canvas(w, h, draw);
    var s = o.scale || 0.01;
    var n = H.plane(w * s, h * s, o);
    n.mat.map = H.tex(cv); n.mat.mapGlow = !!o.mapGlow; n.data.canvas = cv;
    n.redraw = function (fn) { var ctx = cv.getContext('2d'); ctx.clearRect(0, 0, w, h); (fn || draw)(ctx, w, h); n.mat.map.dirty = true; };
    return n;
  };

  // 반복 무늬 텍스처(바닥·벽지)
  H.pattern = function (w, h, draw) { var t = H.tex(H.canvas(w, h, draw)); t.repeat = true; return t; };

  // ---------- 힌트·UI용 그림문자(검은 선, 투명 바탕) ----------
  var g = H.glyph = {};
  // 키보드 키 모양. label 예: '⌘', 'Ctrl', 'F'
  g.key = function (ctx, x, y, label, o) {
    o = o || {}; var s = o.size || 12, w = Math.max(s * 1.6, H.measure(ctx, label, s) + s * 0.8), h = s * 1.7;
    ctx.fillStyle = o.fill || '#fff'; ctx.fillRect(x, y, w, h);
    ctx.fillStyle = o.ink || '#000';
    ctx.fillRect(x, y, w, 1); ctx.fillRect(x, y + h - 1, w, 1); ctx.fillRect(x, y, 1, h); ctx.fillRect(x + w - 1, y, 1, h);
    ctx.fillRect(x + 1, y + h - 3, w - 2, 2);
    H.text(ctx, label, x + w / 2, y + 2, { size: s, color: o.ink || '#000', align: 'center' });
    return w;
  };
  // 화살표(굵은 선)
  g.arrow = function (ctx, x0, y0, x1, y1, o) {
    o = o || {}; ctx.strokeStyle = o.ink || '#000'; ctx.lineWidth = o.width || 2; ctx.fillStyle = o.ink || '#000';
    ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
    var a = Math.atan2(y1 - y0, x1 - x0), L = o.head || 6;
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x1 - Math.cos(a - 0.5) * L, y1 - Math.sin(a - 0.5) * L); ctx.lineTo(x1 - Math.cos(a + 0.5) * L, y1 - Math.sin(a + 0.5) * L); ctx.closePath(); ctx.fill();
  };
  // 빗금(금지 표시)
  g.cross = function (ctx, x, y, w, h, o) {
    o = o || {}; ctx.strokeStyle = o.ink || '#000'; ctx.lineWidth = o.width || 3;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + w, y + h); ctx.stroke();
  };
  // 브라우저 창 틀(탭·주소창). o.tabs: 탭 수, o.url: 주소 글자
  g.browser = function (ctx, x, y, w, h, o) {
    o = o || {}; var ink = o.ink || '#000';
    ctx.fillStyle = o.fill || '#fff'; ctx.fillRect(x, y, w, h);
    ctx.fillStyle = ink; ctx.fillRect(x, y, w, 1); ctx.fillRect(x, y + h - 1, w, 1); ctx.fillRect(x, y, 1, h); ctx.fillRect(x + w - 1, y, 1, h);
    var tabs = o.tabs || 1;
    for (var i = 0; i < tabs; i++) { ctx.fillRect(x + 4 + i * 34, y + 3, 30, 1); ctx.fillRect(x + 4 + i * 34, y + 3, 1, 8); ctx.fillRect(x + 33 + i * 34, y + 3, 1, 8); }
    ctx.fillRect(x, y + 11, w, 1);
    ctx.fillRect(x + 4, y + 14, w - 8, 1); ctx.fillRect(x + 4, y + 24, w - 8, 1); ctx.fillRect(x + 4, y + 14, 1, 10); ctx.fillRect(x + w - 5, y + 14, 1, 10);
    if (o.url) H.text(ctx, o.url, x + 7, y + 13, { size: 12, color: ink });
    ctx.fillRect(x, y + 27, w, 1);
  };
  // 뒤로·앞으로 단추
  g.navButtons = function (ctx, x, y, o) {
    o = o || {}; var ink = o.ink || '#000';
    g.arrow(ctx, x + 14, y + 6, x + 2, y + 6, { ink: ink, head: 5 });
    g.arrow(ctx, x + 20, y + 6, x + 32, y + 6, { ink: ink, head: 5 });
  };
  // 와이파이 부채꼴
  g.wifi = function (ctx, cx, cy, r, o) {
    o = o || {}; ctx.strokeStyle = o.ink || '#000'; ctx.lineWidth = 2;
    for (var i = 1; i <= 3; i++) { ctx.beginPath(); ctx.arc(cx, cy, r * i / 3, -Math.PI * 0.75, -Math.PI * 0.25); ctx.stroke(); }
    ctx.fillStyle = o.ink || '#000'; ctx.fillRect(cx - 1, cy - 1, 3, 3);
  };
})();
