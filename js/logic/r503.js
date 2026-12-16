// 503호 고장난의 순수 규칙: 오프라인 확인, 정전(오프라인·재부팅), 전등 돌리기.
var H = globalThis.H || (globalThis.H = {});
H.logic = H.logic || {};
H.logic.r503 = (function () {
  'use strict';
  var BOOT_MS = 15000, REAL = 0, BREAKER_IDLE = 120, STUCK_MS = 8000;

  // 자기 주소 확인 결과를 쌓는다. 두 번 잇달아 실패하면 오프라인
  function probe(p, ok) {
    var fails = ok ? 0 : ((p && p.fails) || 0) + 1;
    return { fails: fails, offline: fails >= 2 };
  }
  // 캄캄한가: 오프라인이거나 재부팅(두꺼비집 포함) 15초 안
  function dark(st, now) { return !!st.offline || (st.bootAt != null && now - st.bootAt < BOOT_MS); }
  function boot(bootAt, now) { return Math.max(0, Math.min(1, (now - bootAt) / BOOT_MS)); }
  // 전등 돌리기: shock(불 켜진 채) | out(진짜가 빠짐) | spin(헛돎) | none
  function twist(st, i, isDark) {
    if (st.removed) return 'none';
    if (!isDark) return 'shock';
    return i === REAL ? 'out' : 'spin';
  }
  // 불이 다시 들어올 때
  function powerBack(st) { return st.removed ? 'solved' : 'relight'; }
  function breakerOpens(idleSec) { return idleSec >= BREAKER_IDLE; }
  // 전등은 뺐는데 인터넷이 안 돌아와 계속 캄캄함 → 두꺼비집으로 손님을 깨운다
  function stuckOffline(st, now) { return !!(st.removed && st.offline && st.removedAt != null && now - st.removedAt >= STUCK_MS); }
  // 재부팅(퇴실 연출) 도중 페이지가 닫혀 저장은 done인데 아직 안 나간 손님 → 다시 들어오면 이어서 내보낸다
  function resumeReboot(st, solved) { return !!(st && st.done && st.removed && !solved); }

  return { BOOT_MS: BOOT_MS, REAL: REAL, probe: probe, dark: dark, boot: boot, twist: twist, powerBack: powerBack, breakerOpens: breakerOpens, stuckOffline: stuckOffline, resumeReboot: resumeReboot };
})();
