// 단축키 판정(⌘/Ctrl + 글자). 맥은 ⌘(metaKey), 윈도우·리눅스·크롬북은 Ctrl(ctrlKey). 어느 쪽이든 받는다.
// 한글 입력기가 켜져 있으면 e.key가 'Process'(윈도우)나 한글 자모(맥)가 되므로, 라틴 글자가 아닐 때만 자판 자리(e.code)로 본다.
// AltGr(= Ctrl+Alt)로 치는 글자는 단축키가 아니다.
var H = globalThis.H || (globalThis.H = {});
H.logic = H.logic || {};
H.logic.keys = (function () {
  'use strict';
  function shortcut(e, letter) {
    if (!e || !(e.ctrlKey || e.metaKey) || e.altKey) return false;
    var want = String(letter).toLowerCase(), k = String(e.key || '');
    if (/^[a-z]$/i.test(k)) return k.toLowerCase() === want;
    return e.code === 'Key' + want.toUpperCase();
  }
  return { shortcut: shortcut };
})();
