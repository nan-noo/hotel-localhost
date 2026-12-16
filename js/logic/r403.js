// 403호 금지한: 금지 안내문 속 숨은 글자와 편지 구멍 암호(순수 로직, DOM·시간·난수 없음).
var H = globalThis.H || (globalThis.H = {});
H.logic = H.logic || {};
(function () {
  'use strict';
  // 안내문 줄. [앞, 숨은 글자, 뒤]
  var NOTICE = [
    ['복도 ', '사', '진 촬영 금지'],
    ['객', '실', ' 흡연 금지'],
    ['짐 ', '들', '고 뛰기 금지'],
    ['', '어', '른끼리 장난 금지'],
    ['', '와', '플 굽기 금지'],
    ['새벽 ', '도', '시락 금지'],
    ['꿀', '돼', '지 흉내 금지'],
    ['', '요', '란한 노크 금지']
  ];
  var ANSWER = '사실들어와도돼요';

  function chars(s, hidden) { return s.split('').map(function (ch) { return { ch: ch, hidden: hidden }; }); }

  var L = H.logic.r403 = {
    ANSWER: ANSWER,
    // 줄마다 글자 목록 [{ ch, hidden }]
    lines: function () {
      return NOTICE.map(function (l) { return chars(l[0], false).concat(chars(l[1], true), chars(l[2], false)); });
    },
    // 복사할 때 클립보드에 들어갈 글자: 고른 글자 중 숨은 글자만
    copyText: function (list) {
      return list.filter(function (c) { return c.hidden; }).map(function (c) { return c.ch; }).join('');
    },
    // 공백·줄바꿈·마침표 무시
    normalize: function (s) { return String(s == null ? '' : s).replace(/[\s.。·]/g, ''); },
    isAnswer: function (s) { return L.normalize(s) === ANSWER; },
    // 앞에서부터 맞은 글자 수(편지 구멍 불빛)
    matchCount: function (s) {
      var n = L.normalize(s), k = 0;
      while (k < n.length && k < ANSWER.length && n[k] === ANSWER[k]) k++;
      return k;
    },
    create: function () { return { unlocked: false, best: 0, wrong: 0 }; },
    // 숨은 글자를 n개 고른 적이 있다
    select: function (s, n) { var o = copy(s); o.best = Math.max(o.best || 0, n); return o; },
    // 편지 구멍에 넣은 말
    submit: function (s, input) {
      var o = copy(s), ok = L.isAnswer(input);
      if (ok) o.unlocked = true; else if (!o.unlocked) o.wrong = (o.wrong || 0) + 1;
      return { state: o, ok: ok, match: L.matchCount(input) };
    },
    // 새로 켜진 숨은 글자 번호(작은 번호부터)
    newlyLit: function (before, now) {
      return now.filter(function (i) { return before.indexOf(i) < 0; }).sort(function (a, b) { return a - b; });
    }
  };
  function copy(s) { var o = {}; for (var k in s) o[k] = s[k]; return o; }
})();
