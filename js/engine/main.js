// 시작과 매 프레임 루프. 모든 스크립트(defer)가 실린 뒤 돈다.
(function () {
  'use strict';
  var booted = false;
  function boot() {
    if (booted) return; booted = true;
    var stage = document.getElementById('stage'), cv = document.getElementById('gl');
    var ok = false;
    try { ok = H.renderer.init(cv); } catch (e) { console.error(e); ok = false; }
    if (!ok) { document.getElementById('nogl').style.display = 'flex'; return; }
    H.input.init(stage);
    H.ui.init();
    if (H.game && H.game.init) H.game.init();
    H.title.refresh(); H.favicon.restore();
    window.addEventListener('resize', function () { H.renderer.resize(); });
    var last = performance.now(), acc = 0, frames = 0, t = 0;
    function loop(now) {
      requestAnimationFrame(loop);
      var dt = Math.min(0.1, Math.max(0, (now - last) / 1000)); last = now; t += dt;
      acc += dt; frames++; if (acc >= 1) { H.stats.fps = Math.round(frames / acc); acc = 0; frames = 0; }
      // 브라우저 확대로 기기 배율이 바뀌면 크기 다시
      if (window.devicePixelRatio !== H.view.dpr || window.innerWidth !== H.view.cssW || window.innerHeight !== H.view.cssH) H.renderer.resize();
      H.tickAnims(dt);
      var room = H.nav.room;
      if (room && room.update) { try { room.update(dt, t, H.nav.ctx); } catch (e) { console.error(e); } }
      H.scene.root.walk(function (n) { if (n.update) { try { n.update(dt, t); } catch (e) { console.error(e); n.update = null; } } });
      H.camera.update(dt);
      H.scene.root.updateWorld(null);
      H.input.tick(dt);
      H.renderer.frame(dt, t);
      H.ui.tick(dt, t);
    }
    H.loadFont().then(function () {
      H.bootNav();
      requestAnimationFrame(loop);
    });
  }
  // window.H_BOOT_NOW = true 이면 문서가 끝나기 전에도 바로 시작(#stage 등 화면 틀이 스크립트보다 앞에 있어야 함)
  if (window.H_BOOT_NOW || document.readyState !== 'loading') boot(); else document.addEventListener('DOMContentLoaded', boot);
})();
