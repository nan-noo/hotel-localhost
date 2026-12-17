// 엔딩의 순수 규칙: 쪽지 인코딩(#note= base64url), 숙박 영수증 계산, 커서 떼(boids).
// DOM·시간·난수를 직접 쓰지 않는다(시간·난수는 인자로). tests/ending.test.js
var H = globalThis.H || (globalThis.H = {});
(function () {
  var MAX = 60;
  var B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

  // ---------- 쪽지 ----------
  function cleanNote(s) {
    s = String(s == null ? '' : s).replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]+/g, ' ').replace(/\s+/g, ' ').trim();
    var cps = Array.from(s);
    if (cps.length > MAX) s = cps.slice(0, MAX).join('').trim();
    return s;
  }
  function utf8(s) {
    var out = [];
    Array.from(s).forEach(function (ch) {
      var c = ch.codePointAt(0);
      if (c < 0x80) out.push(c);
      else if (c < 0x800) out.push(0xc0 | (c >> 6), 0x80 | (c & 63));
      else if (c < 0x10000) out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
      else out.push(0xf0 | (c >> 18), 0x80 | ((c >> 12) & 63), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
    });
    return out;
  }
  function fromUtf8(b) {
    var s = '', i = 0;
    while (i < b.length) {
      var c = b[i], n = 0, cp;
      if (c < 0x80) { cp = c; } else if ((c & 0xe0) === 0xc0) { cp = c & 31; n = 1; } else if ((c & 0xf0) === 0xe0) { cp = c & 15; n = 2; } else if ((c & 0xf8) === 0xf0) { cp = c & 7; n = 3; } else return null;
      for (var k = 1; k <= n; k++) { var d = b[i + k]; if (d == null || (d & 0xc0) !== 0x80) return null; cp = (cp << 6) | (d & 63); }
      if (cp > 0x10ffff || (cp >= 0xd800 && cp <= 0xdfff)) return null;
      s += String.fromCodePoint(cp); i += n + 1;
    }
    return s;
  }
  function b64(bytes) {
    var s = '';
    for (var i = 0; i < bytes.length; i += 3) {
      var a = bytes[i], b = bytes[i + 1], c = bytes[i + 2];
      var n = (a << 16) | ((b || 0) << 8) | (c || 0);
      s += B64[(n >> 18) & 63] + B64[(n >> 12) & 63];
      if (b != null) s += B64[(n >> 6) & 63];
      if (c != null) s += B64[n & 63];
    }
    return s;
  }
  function unb64(s) {
    if (!/^[A-Za-z0-9_-]+$/.test(s) || s.length % 4 === 1) return null;
    var out = [], buf = 0, bits = 0;
    for (var i = 0; i < s.length; i++) {
      buf = (buf << 6) | B64.indexOf(s[i]); bits += 6;
      if (bits >= 8) { bits -= 8; out.push((buf >> bits) & 255); }
    }
    return out;
  }
  // raw=true면 길이를 자르지 않는다(시험용)
  function encodeNote(text, raw) { return b64(utf8(raw ? String(text) : cleanNote(text))); }
  function decodeNote(str) {
    if (!str) return null;
    var bytes = unb64(String(str)); if (!bytes || !bytes.length) return null;
    var s = fromUtf8(bytes); if (s == null) return null;
    s = cleanNote(s);
    return s || null;
  }
  function noteFromHash(hash) {
    var m = /^#?note=([A-Za-z0-9_-]+)/.exec(String(hash || ''));
    return m ? decodeNote(m[1]) : null;
  }
  function noteLink(base, text) {
    var t = cleanNote(text); if (!t) return null;
    return String(base).replace(/#.*$/, '') + '#note=' + encodeNote(t);
  }

  // ---------- 영수증 ----------
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function formatTime(ts, offsetMin) {
    var d = new Date(ts + (offsetMin || 0) * 60000);
    return d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1) + '-' + pad(d.getUTCDate()) + ' ' + pad(d.getUTCHours()) + ':' + pad(d.getUTCMinutes());
  }
  function formatDuration(ms) {
    var m = Math.floor(Math.max(0, ms) / 60000), h = Math.floor(m / 60);
    return h ? h + '시간 ' + (m % 60) + '분' : m + '분';
  }
  var ROOM_ORDER = ['403', '409', '304', '301', '408', '413', '451', '503', '418', '404'];
  // names: { '403': '금지한', ... }. 방별 머문 시간은 손님 방만(로비·복도 제외)
  function receipt(st, now, names) {
    var end = st.finishedAt || now;
    var rooms = [];
    ROOM_ORDER.forEach(function (id) {
      var t = (st.time && st.time[id]) || 0;
      if (st.cur === id && st.curAt != null) t += Math.max(0, end - st.curAt);
      if (id === '301' && st.time && st.time['1004']) t += st.time['1004'];
      if (t > 0) rooms.push({ room: id, name: (names && names[id]) || '', ms: t });
    });
    return { checkIn: st.startedAt, checkOut: end, stayMs: Math.max(0, end - st.startedAt), hints: st.hintCount || 0, tea: st.tea || 0, rooms: rooms };
  }
  // 영수증 "지배인에게 차 한 잔" 후원 줄의 주소. http(s) 주소일 때만 돌려주고, 비었거나 다른 형식이면 null(줄을 숨긴다)
  function tipLink(url) {
    var s = String(url == null ? '' : url).trim();
    return /^https?:\/\/[^\s\/]+/i.test(s) ? s : null;
  }
  // 후원 줄 아래 QR의 모듈 줄(위에서부터, '1' = 검은 모듈). qr: js/game/tip-qr.js의 H.TIP_QR(tools/make_qr.py가 만듦)
  // qr이 지금 후원 주소로 만든 것이고 모양(정사각형, 크기 21 + 4의 배수, 0·1만)이 맞을 때만 돌려준다. 아니면 null(QR을 그리지 않는다)
  function tipQr(url, qr) {
    var u = tipLink(url);
    if (!u || !qr || qr.url !== u || !Array.isArray(qr.rows)) return null;
    var n = qr.size;
    if (typeof n !== 'number' || n < 21 || n > 177 || (n - 21) % 4 !== 0 || qr.rows.length !== n) return null;
    for (var i = 0; i < n; i++) if (typeof qr.rows[i] !== 'string' || qr.rows[i].length !== n || /[^01]/.test(qr.rows[i])) return null;
    return qr.rows;
  }

  // ---------- 커서 떼 ----------
  function flock(n, rnd, w, h, kinds) {
    var out = [];
    for (var i = 0; i < n; i++) {
      var a = rnd() * Math.PI * 2, sp = 30 + rnd() * 40;
      out.push({ x: rnd() * w, y: rnd() * h, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, kind: Math.floor(rnd() * kinds) % kinds });
    }
    return out;
  }
  var DEF = { radius: 26, sepRadius: 9, cohesion: 0.9, align: 1.6, separation: 70, seek: 1.4, maxSpeed: 150, minSpeed: 35, maxForce: 260 };
  // 격자로 이웃을 찾는다(수백 마리 60fps). target: {x,y} 또는 null. 배열을 고쳐서 돌려준다
  function step(b, target, dt, o) {
    var p = {}; for (var k in DEF) p[k] = o && o[k] != null ? o[k] : DEF[k];
    var cell = p.radius, grid = {}, i, j;
    for (i = 0; i < b.length; i++) {
      var key = Math.floor(b[i].x / cell) + ',' + Math.floor(b[i].y / cell);
      (grid[key] || (grid[key] = [])).push(i);
    }
    var acc = [];
    for (i = 0; i < b.length; i++) {
      var me = b[i], gx = Math.floor(me.x / cell), gy = Math.floor(me.y / cell);
      var cx = 0, cy = 0, ax = 0, ay = 0, sx = 0, sy = 0, n = 0;
      for (var dx = -1; dx <= 1; dx++) for (var dy = -1; dy <= 1; dy++) {
        var list = grid[(gx + dx) + ',' + (gy + dy)]; if (!list) continue;
        for (j = 0; j < list.length; j++) {
          var q = b[list[j]]; if (q === me) continue;
          var ddx = q.x - me.x, ddy = q.y - me.y, d = Math.hypot(ddx, ddy);
          if (d > p.radius) continue;
          n++; cx += q.x; cy += q.y; ax += q.vx; ay += q.vy;
          if (d < p.sepRadius) { var s = (p.sepRadius - d) / p.sepRadius / Math.max(d, 0.5); sx -= ddx * s; sy -= ddy * s; if (d === 0) sx -= 1; }
        }
      }
      var fx = 0, fy = 0;
      if (n) { fx += ((cx / n) - me.x) * p.cohesion + ((ax / n) - me.vx) * p.align * 0.5; fy += ((cy / n) - me.y) * p.cohesion + ((ay / n) - me.vy) * p.align * 0.5; }
      fx += sx * p.separation; fy += sy * p.separation;
      if (target) { var tx = target.x - me.x, ty = target.y - me.y, tl = Math.hypot(tx, ty) || 1; fx += (tx / tl * p.maxSpeed - me.vx) * p.seek; fy += (ty / tl * p.maxSpeed - me.vy) * p.seek; }
      var fl = Math.hypot(fx, fy); if (fl > p.maxForce) { fx *= p.maxForce / fl; fy *= p.maxForce / fl; }
      acc.push([fx, fy]);
    }
    for (i = 0; i < b.length; i++) {
      var m = b[i];
      m.vx += acc[i][0] * dt; m.vy += acc[i][1] * dt;
      var v = Math.hypot(m.vx, m.vy);
      if (v > p.maxSpeed) { m.vx *= p.maxSpeed / v; m.vy *= p.maxSpeed / v; }
      else if (v < p.minSpeed && v > 0) { m.vx *= p.minSpeed / v; m.vy *= p.minSpeed / v; }
      m.x += m.vx * dt; m.y += m.vy * dt;
    }
    return b;
  }

  H.logic = H.logic || {};
  H.logic.ending = { MAX: MAX, cleanNote: cleanNote, encodeNote: encodeNote, decodeNote: decodeNote, noteFromHash: noteFromHash, noteLink: noteLink,
    formatTime: formatTime, formatDuration: formatDuration, receipt: receipt, tipLink: tipLink, tipQr: tipQr, flock: flock, step: step };
})();
