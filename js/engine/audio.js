// Web Audio 합성 소리. 음원 파일 없음. AudioContext는 첫 클릭·키 입력에서 시작한다.
// 규칙: 2.5kHz 넘는 날카로운 소리, 100Hz 아래로 오래 깔리는 소리 금지.
(function () {
  'use strict';
  var ac = null, master, dry, wet, conv, ambStop = null, ambFn = null, noiseBuf = null;
  var A = H.audio = { ready: false, volume: 0.8 };

  A.start = function () {
    if (ac) { if (ac.state === 'suspended') ac.resume(); return; }
    var C = window.AudioContext || window.webkitAudioContext; if (!C) return;
    try { ac = new C(); } catch (e) { return; }
    master = ac.createGain(); master.gain.value = H.prefs.sound ? A.volume : 0; master.connect(ac.destination);
    dry = ac.createGain(); dry.gain.value = 1; dry.connect(master);
    conv = ac.createConvolver(); conv.buffer = impulse(1.3, 2.6); wet = ac.createGain(); wet.gain.value = 0.22;
    conv.connect(wet); wet.connect(master);
    noiseBuf = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate);
    var d = noiseBuf.getChannelData(0); for (var i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    A.ready = true; A.ctx = ac;
    if (ambFn) A.ambient(ambFn);
  };
  // 작은 홀 울림(잔향)
  function impulse(sec, decay) {
    var n = Math.floor(ac.sampleRate * sec), b = ac.createBuffer(2, n, ac.sampleRate);
    for (var c = 0; c < 2; c++) {
      var d = b.getChannelData(c), lp = 0;
      for (var i = 0; i < n; i++) { lp += ((Math.random() * 2 - 1) - lp) * 0.25; d[i] = lp * Math.pow(1 - i / n, decay); }
    }
    return b;
  }
  A.setMuted = function (m) { H.prefs.sound = !m; if (master) master.gain.setTargetAtTime(m ? 0 : A.volume, ac.currentTime, 0.05); };

  // 출력: 마른 소리 + 울림. pan: -1~1, rev: 울림 양
  function out(node, o) {
    o = o || {};
    var p = ac.createStereoPanner ? ac.createStereoPanner() : null;
    if (p) { p.pan.value = H.clamp(o.pan || 0, -1, 1); node.connect(p); node = p; }
    node.connect(dry);
    var s = ac.createGain(); s.gain.value = o.rev != null ? o.rev : 1; node.connect(s); s.connect(conv);
  }
  function env(g, t, a, peak, d) {
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
  }
  function tone(type, f, t, a, peak, d, o) {
    var os = ac.createOscillator(), g = ac.createGain(); os.type = type; os.frequency.setValueAtTime(f, t);
    if (o && o.to) os.frequency.exponentialRampToValueAtTime(o.to, t + a + d);
    env(g, t, a, peak, d); os.connect(g); out(g, o); os.start(t); os.stop(t + a + d + 0.05); return os;
  }
  function noise(t, a, peak, d, filt, o) {
    var s = ac.createBufferSource(); s.buffer = noiseBuf; s.loop = true;
    var f = ac.createBiquadFilter(); f.type = filt.type || 'bandpass'; f.frequency.value = filt.f; f.Q.value = filt.q || 1;
    if (filt.to) f.frequency.exponentialRampToValueAtTime(filt.to, t + a + d);
    var g = ac.createGain(); env(g, t, a, peak, d);
    s.connect(f); f.connect(g); out(g, o); s.start(t, Math.random()); s.stop(t + a + d + 0.05);
    return g;
  }

  var S = {
    step: function (t, o) { noise(t, 0.005, 0.25, 0.09, { f: 420, q: 1.2 }, o); tone('sine', 140, t, 0.004, 0.12, 0.07, { to: 100, pan: o.pan, rev: 0.6 }); },
    creak: function (t, o) {
      var dur = o.dur || 1.3, os = ac.createOscillator(), lfo = ac.createOscillator(), lg = ac.createGain();
      os.type = 'sawtooth'; os.frequency.setValueAtTime(150, t); os.frequency.linearRampToValueAtTime(210, t + dur * 0.6); os.frequency.linearRampToValueAtTime(170, t + dur);
      lfo.frequency.value = 23; lg.gain.value = 35; lfo.connect(lg); lg.connect(os.frequency);
      var f = ac.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 700; f.Q.value = 5;
      var g = ac.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.16, t + 0.12);
      g.gain.setValueAtTime(0.16, t + dur * 0.7); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      os.connect(f); f.connect(g); out(g, o); os.start(t); lfo.start(t); os.stop(t + dur + 0.1); lfo.stop(t + dur + 0.1);
    },
    slam: function (t, o) { noise(t, 0.003, 0.7, 0.35, { type: 'lowpass', f: 600 }, { rev: 1.6, pan: o.pan }); tone('sine', 130, t, 0.003, 0.5, 0.3, { to: 70, rev: 1.2 }); },
    bell: function (t, o) { var f = o.f || 880; [[1, 0.35], [2.0, 0.07], [2.76, 0.03]].forEach(function (p) { tone('sine', f * p[0], t, 0.003, p[1], 1.4 / p[0] + 0.3, { rev: 1.2, pan: o.pan }); }); },
    stamp: function (t, o) { tone('sine', 160, t, 0.002, 0.6, 0.16, { to: 70 }); noise(t, 0.002, 0.4, 0.08, { type: 'lowpass', f: 1400 }, o); noise(t + 0.05, 0.01, 0.08, 0.2, { f: 1200, q: 0.8 }, o); },
    paper: function (t, o) {
      for (var i = 0; i < 5; i++) noise(t + i * 0.045 + Math.random() * 0.02, 0.01, 0.06 + Math.random() * 0.05, 0.06, { f: 1300 + Math.random() * 600, q: 0.7 }, o);
    },
    click: function (t, o) { noise(t, 0.001, 0.3, 0.02, { f: 1800, q: 2 }, { rev: 0.3, pan: o.pan }); tone('sine', 900, t, 0.001, 0.08, 0.03, { rev: 0.2 }); },
    tick: function (t, o) { noise(t, 0.001, 0.05, 0.015, { f: 1600, q: 2 }, { rev: 0.1 }); },
    static: function (t, o) {
      var dur = o.dur || 0.4;
      for (var i = 0; i < dur * 40; i++) if (Math.random() < 0.5) noise(t + i / 40, 0.001, 0.05 + Math.random() * 0.08, 0.012, { f: 1500 + Math.random() * 800, q: 1.5 }, { rev: 0.2, pan: o.pan });
    },
    dingdong: function (t, o) {
      [[659, 0], [523, 0.45]].forEach(function (n) { tone('sine', n[0], t + n[1], 0.004, 0.3, 1.1, { rev: 1.2, pan: o.pan }); tone('triangle', n[0] * 2, t + n[1], 0.004, 0.04, 0.5, { rev: 1 }); });
    },
    blocked: function (t, o) { noise(t, 0.002, 0.45, 0.12, { type: 'lowpass', f: 320 }, { rev: 0.7, pan: o.pan }); tone('sine', 150, t, 0.002, 0.3, 0.12, { to: 110, rev: 0.5 }); },
    knock: function (t, o) {
      [0, 0.17].forEach(function (d) { noise(t + d, 0.002, 0.18, 0.07, { f: 520, q: 2.5 }, { rev: 1.8, pan: o.pan }); tone('sine', 240, t + d, 0.002, 0.1, 0.06, { to: 180, rev: 1.5, pan: o.pan }); });
    },
    musicbox: function (t, o) { var f = o.f || 784; tone('sine', f, t, 0.002, 0.22, 1.2, { rev: 1.4, pan: o.pan }); tone('sine', f * 3, t, 0.001, 0.025, 0.25, { rev: 1 }); },
    whoosh: function (t, o) { noise(t, 0.15, 0.12, 0.35, { f: 400, to: 1300, q: 0.8 }, { rev: 0.8, pan: o.pan }); },
    flap: function (t, o) { [0, 0.06].forEach(function (d) { noise(t + d, 0.001, 0.2, 0.025, { f: 1400, q: 3 }, { rev: 0.4 }); }); },
    hall: function (t, o) { noise(t, 0.3, 0.05, 1.5, { f: 500, q: 0.5 }, { rev: 2 }); },
    pop: function (t, o) { tone('sine', 420, t, 0.003, 0.18, 0.12, { to: 760, pan: o.pan }); },
    thud: function (t, o) { tone('sine', 120, t, 0.003, 0.4, 0.2, { to: 80, rev: 1 }); noise(t, 0.002, 0.25, 0.12, { type: 'lowpass', f: 400 }, o); },
    swing: function (t, o) { noise(t, 0.002, 0.12, 0.04, { f: 900, q: 3 }, o); noise(t + 0.12, 0.002, 0.08, 0.04, { f: 800, q: 3 }, o); }
  };
  A.names = Object.keys(S);

  // 소리 내기. 예: H.sfx('creak', { pan: -0.3, dur: 1.5 })
  H.sfx = A.play = function (name, o) {
    if (!ac || !A.ready || !H.prefs.sound) return;
    var fn = S[name]; if (!fn) { console.warn('없는 소리: ' + name); return; }
    o = o || {};
    try { fn(ac.currentTime + (o.delay || 0), o); } catch (e) { console.error(e); }
  };
  // 방에서 소리를 더하고 싶을 때(이름 겹치면 덮어씀). fn(t, o, tools) tools: { tone, noise, ctx }
  A.define = function (name, fn) { S[name] = function (t, o) { fn(t, o, { tone: tone, noise: noise, ctx: ac }); }; A.names = Object.keys(S); };

  // 음 이름 → 주파수. 'C5', 'F#4'
  A.freq = function (n) {
    if (typeof n === 'number') return n;
    var m = /^([A-G])(#|b)?(\d)$/.exec(n); if (!m) return 440;
    var k = { C: -9, D: -7, E: -5, F: -4, G: -2, A: 0, B: 2 }[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) + (Number(m[3]) - 4) * 12;
    return 440 * Math.pow(2, k / 12);
  };
  // 오르골 악구. notes: ['E5','G5',...] 또는 null(쉼). 돌려주는 값: 길이(초)
  A.phrase = function (notes, bpm) {
    var step = 60 / (bpm || 132) / 2;
    notes.forEach(function (n, i) { if (n) H.sfx('musicbox', { f: A.freq(n), delay: i * step }); });
    return notes.length * step;
  };

  // 방 배경음. fn(ctx, out) → 멈추는 함수. 방을 떠나면 엔진이 멈춘다. null이면 끔
  A.ambient = function (fn) {
    if (ambStop) { try { ambStop(); } catch (e) {} ambStop = null; }
    ambFn = fn;
    if (!fn || !ac) return;
    var g = ac.createGain(); g.gain.value = 0; g.connect(master);
    var s2 = ac.createGain(); s2.gain.value = 0.5; g.connect(s2); s2.connect(conv);
    g.gain.setTargetAtTime(1, ac.currentTime, 0.6);
    var stop = null;
    try { stop = fn(ac, g); } catch (e) { console.error(e); }
    ambStop = function () { g.gain.setTargetAtTime(0, ac.currentTime, 0.3); setTimeout(function () { try { stop && stop(); g.disconnect(); } catch (e) {} }, 1500); };
  };
  // 흔히 쓰는 배경: 아주 작은 공기 소리(높이 f Hz 둘레의 걸러진 잡음)
  A.roomTone = function (f, gain) {
    return function (ac2, outN) {
      var s = ac2.createBufferSource(); s.buffer = noiseBuf; s.loop = true;
      var fl = ac2.createBiquadFilter(); fl.type = 'bandpass'; fl.frequency.value = f || 500; fl.Q.value = 0.6;
      var g = ac2.createGain(); g.gain.value = gain || 0.015;
      s.connect(fl); fl.connect(g); g.connect(outN); s.start();
      return function () { s.stop(); };
    };
  };

  function first() { A.start(); }
  window.addEventListener('pointerdown', first, true);
  window.addEventListener('keydown', first, true);
})();
