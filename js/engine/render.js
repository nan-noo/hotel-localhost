// WebGL2 렌더러: 그림자 → 낮은 해상도 G버퍼 → 디더·외곽선 후처리 → 정수배 확대.
(function () {
  'use strict';
  var m4 = H.m4, v3 = H.v3;
  var gl, canvas, progG, progS, progP, quadVao;
  var gbuf = null, post = null, shadow = null, dummyTex = null;
  var MAX_LIGHTS = 8;
  var view = H.view = { scale: 1, w: 320, h: 288, cssW: 1, cssH: 1, dpr: 1 };

  // ---------- 팔레트 ----------
  // ink(잉크)·paper(종이)·accent(강조). mode: 'duo'(두 색) | 'web216'(웹 안전색 디더)
  var pal = H.palette = {
    ink: H.hex('#14100d'), paper: H.hex('#e6d5ae'), accent: H.hex('#ffb347'), color: 0,
    _from: null, _to: null, _t: 1, _dur: 0.8
  };
  // 팔레트를 부드럽게 바꾼다. p: { ink, paper, accent, mode }
  H.setPalette = function (p, dur) {
    var to = { ink: H.hex(p.ink || '#000'), paper: H.hex(p.paper || '#fff'), accent: H.hex(p.accent || p.paper || '#fff'), color: p.mode === 'web216' ? 1 : 0 };
    if (!dur || H.prefs.reduceMotion) { pal.ink = to.ink; pal.paper = to.paper; pal.accent = to.accent; pal.color = to.color; pal._t = 1; syncCss(); return; }
    pal._from = { ink: pal.ink.slice(), paper: pal.paper.slice(), accent: pal.accent.slice(), color: pal.color };
    pal._to = to; pal._t = 0; pal._dur = dur;
  };
  function tickPalette(dt) {
    if (pal._t >= 1 || !pal._to) return;
    pal._t = Math.min(1, pal._t + dt / pal._dur);
    var k = H.smooth(pal._t), f = pal._from, t = pal._to;
    pal.ink = v3.lerp(f.ink, t.ink, k); pal.paper = v3.lerp(f.paper, t.paper, k); pal.accent = v3.lerp(f.accent, t.accent, k);
    pal.color = H.lerp(f.color, t.color, k);
    syncCss();
  }
  function syncCss() {
    var s = document.documentElement.style;
    s.setProperty('--ink', H.toHex(H.inkShown())); s.setProperty('--paper', H.toHex(H.paperShown())); s.setProperty('--accent', H.toHex(pal.accent));
  }

  // ---------- 화면 부드럽게(눈 피로 줄이기) ----------
  // H.prefs.soft: 0 끔 · 1 조금 · 2 많이(일시정지 메뉴에서 고른다). 단계별 수치:
  //  parallax: 마우스 시차 배율(카메라가 마우스를 따라 움직이는 양) · still: 마우스가 멈추면 카메라도 딱 멈춤
  //  blend: 디더 점에 원래 밝기를 섞는 비율(밝은 점·어두운 점 사이 대비가 그만큼 줄어든다) · paperDim: 종이색 어둡게
  //  inkLift: 잉크색을 종이색 쪽으로 올리는 비율(순검정보다 옅게)
  // 조금의 inkLift 0.08·paperDim 0.20 = 사용자 결정(2026-12-16, 대비 낮춘 색 시안). 이웃 도트 밝기 차 약 -24%, 평균 밝기 그대로, 글자 대비 약 7:1.
  // 많이는 조금보다 한 걸음 더(inkLift 0.10·paperDim 0.24, 글자 대비 최저 약 5.7:1, 403)
  H.SOFT_LEVELS = [
    { parallax: 1, still: false, blend: 0, paperDim: 0, inkLift: 0 },
    { parallax: 0.5, still: true, blend: 0.2, paperDim: 0.20, inkLift: 0.08 },
    { parallax: 0.2, still: true, blend: 0.35, paperDim: 0.24, inkLift: 0.10 }
  ];
  H.softLevel = function () {
    var s = H.prefs && H.prefs.soft;
    return H.SOFT_LEVELS[s === 0 || s === 2 ? s : 1];   // 값이 없으면 "조금"(기본값 = 사용자 결정 2026-12-16, ui.js SOFT_DEFAULT)
  };
  // 화면에 실제로 칠해지는 종이색(단계만큼 어둡게)
  H.paperShown = function () { var k = 1 - H.softLevel().paperDim; return [pal.paper[0] * k, pal.paper[1] * k, pal.paper[2] * k]; };
  // 화면에 실제로 칠해지는 잉크색(단계만큼 종이색 쪽으로 올림. 원래 종이색 기준)
  H.inkShown = function () { var a = H.softLevel().inkLift || 0, i = pal.ink, p = pal.paper; return [i[0] + (p[0] - i[0]) * a, i[1] + (p[1] - i[1]) * a, i[2] + (p[2] - i[2]) * a]; };
  var shownSoft = null;
  H.fade = 0;      // 0~1: 화면을 잉크색으로 디더 페이드
  H.flash = 0;     // 0~1: 화면을 종이색으로(감전 등)

  // ---------- 셰이더 ----------
  var VS_G = '#version 300 es\n' +
    'layout(location=0) in vec3 aPos; layout(location=1) in vec3 aNrm; layout(location=2) in vec2 aUV;\n' +
    'uniform mat4 uModel, uVP; uniform mat3 uNM;\n' +
    'out vec3 vW; out vec3 vN; out vec2 vUV;\n' +
    'void main(){ vec4 w = uModel*vec4(aPos,1.); vW=w.xyz; vN=normalize(uNM*aNrm); vUV=aUV; gl_Position=uVP*w; }';
  var FS_G = '#version 300 es\nprecision highp float;\n' +
    'in vec3 vW; in vec3 vN; in vec2 vUV;\n' +
    'layout(location=0) out vec4 oCol; layout(location=1) out vec4 oNrm; layout(location=2) out vec4 oExt;\n' +
    'uniform vec3 uAlbedo; uniform float uEmissive, uGlow, uHover, uId, uOutline, uUnlit, uTwo, uFull;\n' +
    'uniform sampler2D uMap; uniform int uMapMode;\n' +
    'uniform vec3 uAmbient; uniform vec3 uCam; uniform float uFog;\n' +
    'uniform int uNL; uniform vec4 uLP[' + MAX_LIGHTS + ']; uniform vec4 uLC[' + MAX_LIGHTS + ']; uniform float uLA[' + MAX_LIGHTS + '];\n' +
    'uniform int uSpotOn; uniform vec3 uSpotPos, uSpotDir, uSpotCol; uniform float uSpotCos, uSpotRange, uSpotAcc;\n' +
    'uniform mat4 uSVP; uniform sampler2D uShadow;\n' +
    'float att(float d, float r){ float x=clamp(1.-d/r,0.,1.); return x*x; }\n' +
    'void main(){\n' +
    '  vec3 n = normalize(vN); if(uTwo>0.5 && !gl_FrontFacing) n=-n;\n' +
    '  vec3 alb = uAlbedo; float glow = uGlow;\n' +
    '  if(uMapMode>0){ vec4 t=texture(uMap,vUV,-0.5); if(t.a<0.5) discard; alb*=t.rgb; if(uMapMode==2) glow*=dot(t.rgb,vec3(.333)); }\n' +
    '  vec3 lit = uAmbient*(0.78+0.22*n.y); float acc=0.;\n' +
    '  for(int i=0;i<' + MAX_LIGHTS + ';i++){ if(i>=uNL) break; vec3 L=uLP[i].xyz-vW; float d=length(L); L/=d;\n' +
    '    float nl=max(dot(n,L)*0.85+0.15,0.); float a=att(d,uLP[i].w)*nl; lit+=uLC[i].rgb*uLC[i].a*a; acc+=uLA[i]*a*uLC[i].a; }\n' +
    '  if(uSpotOn==1){ vec3 L=uSpotPos-vW; float d=length(L); L/=d; float cs=dot(-L,uSpotDir);\n' +
    '    float cone=smoothstep(uSpotCos, uSpotCos+0.08, cs); float nl=max(dot(n,L),0.);\n' +
    '    vec4 sp=uSVP*vec4(vW+n*0.02,1.); vec3 sc=sp.xyz/sp.w*0.5+0.5; float sh=1.;\n' +
    '    if(sc.x>0.&&sc.x<1.&&sc.y>0.&&sc.y<1.&&sc.z<1.){ sh=0.; vec2 ts=1./vec2(textureSize(uShadow,0));\n' +
    '      for(int x=-1;x<=1;x++) for(int y=-1;y<=1;y++){ float z=texture(uShadow,sc.xy+vec2(x,y)*ts).r; sh+= sc.z-0.0015 > z ? 0. : 1.; } sh/=9.; }\n' +
    '    float a=cone*nl*att(d,uSpotRange)*sh; lit+=uSpotCol*a; acc+=uSpotAcc*a; }\n' +
    '  vec3 col = uUnlit>0.5 ? alb : alb*lit + alb*uEmissive;\n' +
    '  if(uUnlit<0.5) glow += acc*dot(alb,vec3(.333));\n' +   // 빛을 안 받는(unlit) 글자판에는 등의 강조색 점도 안 찍는다(304 달력 글자 옆 노란 점 격자, 2026-12-16)
    '  if(uFog>0.){ float f=exp(-uFog*length(vW-uCam)); col*=f; glow*=f; }\n' +
    '  oCol=vec4(col,1.); oNrm=vec4(n*0.5+0.5, uId); oExt=vec4(clamp(glow,0.,1.), uHover, uOutline, uFull>0.5 ? 0.5 : 1.);\n' +
    '}';
  var VS_S = '#version 300 es\nlayout(location=0) in vec3 aPos; uniform mat4 uModel, uVP; void main(){ gl_Position=uVP*uModel*vec4(aPos,1.); }';
  var FS_S = '#version 300 es\nprecision mediump float; out vec4 o; void main(){ o=vec4(1.); }';
  var VS_P = '#version 300 es\nlayout(location=0) in vec2 aP; void main(){ gl_Position=vec4(aP,0.,1.); }';
  var FS_P = '#version 300 es\nprecision highp float; out vec4 o;\n' +
    'uniform sampler2D uCol, uNrm, uExt, uDepth; uniform vec3 uInk, uPaper, uAcc, uInk0, uPaper0; uniform float uColor, uExposure, uGamma, uAO, uDarkEdge, uFade, uFlash, uNear, uFar, uTime, uSoft;\n' +
    'float lin(float z){ z=z*2.-1.; return 2.*uNear*uFar/(uFar+uNear-z*(uFar-uNear)); }\n' +
    'float bayer(ivec2 p){ int x=p.x&7, y=p.y&7, xy=x^y; int v=((xy&1)<<5)|((x&1)<<4)|((xy&2)<<2)|((x&2)<<1)|((xy&4)>>1)|((x&4)>>2); return (float(v)+0.5)/64.; }\n' +
    'float D(ivec2 p){ return lin(texelFetch(uDepth,p,0).r); }\n' +
    'void main(){\n' +
    '  ivec2 p=ivec2(gl_FragCoord.xy); ivec2 sz=textureSize(uCol,0);\n' +
    '  vec3 col=texelFetch(uCol,p,0).rgb; vec4 nr=texelFetch(uNrm,p,0); vec4 ex=texelFetch(uExt,p,0);\n' +
    '  float raw=texelFetch(uDepth,p,0).r; float d=lin(raw); bool bg = raw>=0.99999;\n' +
    '  vec3 n=nr.xyz*2.-1.; float id=nr.w;\n' +
    // 주변 가림(AO 비슷하게)
    '  float occ=0.; if(!bg && uAO>0.){ float r=clamp(5./d,1.,6.);\n' +
    '    for(int k=0;k<8;k++){ float a=float(k)*0.785+0.3; ivec2 q=clamp(p+ivec2(cos(a)*r, sin(a)*r), ivec2(0), sz-1); float dq=D(q); float dd=d-dq; occ+= (dd>0.03 && dd<0.6) ? 1. : 0.; }\n' +
    '    occ/=8.; }\n' +
    // 외곽선: 물체 번호·깊이·법선이 달라지는 곳, 가까운 쪽에만
    '  float edge=0.; float hovEdge=0.;\n' +
    '  if(ex.b>0.5 || bg){ ivec2 o4[4]=ivec2[4](ivec2(1,0),ivec2(-1,0),ivec2(0,1),ivec2(0,-1));\n' +
    '    for(int k=0;k<4;k++){ ivec2 q=clamp(p+o4[k],ivec2(0),sz-1); vec4 nq=texelFetch(uNrm,q,0); vec4 eq=texelFetch(uExt,q,0); float rq=texelFetch(uDepth,q,0).r; float dq=lin(rq); bool qbg=rq>=0.99999;\n' +
    '      if(bg) continue; if(eq.b<0.5 && !qbg) continue;\n' +
    '      bool nearer = qbg || d<=dq+0.0001;\n' +
    '      bool e = qbg || abs(nq.w-id)>0.002 || abs(d-dq)>0.06*d || (k<2 && dot(nq.xyz*2.-1.,n)<0.75 && abs(d-dq)<0.06*d);\n' +
    '      if(e && nearer){ edge=1.; if(ex.g>0.5) hovEdge=1.; } } }\n' +
    '  float lum=dot(col,vec3(.3,.59,.11));\n' +
    '  lum = pow(max(lum*uExposure,0.),uGamma)*(1.-occ*uAO*0.6);\n' +
    '  if(ex.g>0.) lum += 0.12*ex.g;\n' +
    '  float t=bayer(p);\n' +
    '  float glow=ex.r;\n' +
    '  vec3 outc;\n' +
    '  if(uColor>0.5){ vec3 c=col*uExposure*(1.-occ*uAO*0.5)+ex.g*0.1; c=pow(max(c,0.),vec3(uGamma)); vec3 cs=clamp(c,0.,1.); c=floor(cs*5.+t)/5.; outc=mix(c,cs,uSoft); if(edge>0.) outc=vec3(0.); if(hovEdge>0.) outc=vec3(1.,1.,.4); }\n' +
    '  else {\n' +
    // 제목 간판처럼 또렷해야 하는 면(재질 fullContrast → G버퍼 ext.a 0.5)은 "화면 부드럽게"의 잉크 올림·종이 어둡게 없이 원래 색으로
    '    bool full = ex.a>0.25 && ex.a<0.75; vec3 ink = full ? uInk0 : uInk, pap = full ? uPaper0 : uPaper;\n' +
    '    outc = lum>t ? pap : ink;\n' +
    '    if(uSoft>0.) outc=mix(outc, mix(ink,pap,clamp(lum,0.,1.)), uSoft);\n' +
    '    if(glow>bayer(p+ivec2(3,5))*0.98+0.01) outc=uAcc;\n' +
    '    if(edge>0.){ if(lum>0.22 || glow>0.3) outc=uInk; else { float ch=float((p.x+p.y)&1); if(ch<uDarkEdge*2. && uDarkEdge>0. && bayer(p+ivec2(1,2))<uDarkEdge) outc=mix(uInk,uPaper,0.75); } }\n' +
    '    if(hovEdge>0. && ((p.x+p.y)&1)==0) outc=uAcc;\n' +
    '  }\n' +
    '  if(uFade>0. && uFade>=bayer(p+ivec2(2,7))) outc=uInk;\n' +
    '  if(uFlash>0. && uFlash>=bayer(p+ivec2(5,1))) outc=uPaper;\n' +
    '  o=vec4(outc,1.);\n' +
    '}';

  function compile(vs, fs) {
    function sh(type, src) {
      var s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
      return s;
    }
    var p = gl.createProgram();
    gl.attachShader(p, sh(gl.VERTEX_SHADER, vs)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, fs));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    p.u = {};
    var n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (var i = 0; i < n; i++) { var info = gl.getActiveUniform(p, i); var nm = info.name.replace('[0]', ''); p.u[nm] = gl.getUniformLocation(p, info.name); }
    return p;
  }

  function texTarget(w, h, fmt, ifmt, type, filter) {
    var t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, ifmt, w, h, 0, fmt, type, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter || gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter || gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
  }
  function makeGbuf(w, h) {
    if (gbuf) { gl.deleteFramebuffer(gbuf.fb); gbuf.tex.forEach(function (t) { gl.deleteTexture(t); }); gl.deleteFramebuffer(post.fb); gl.deleteTexture(post.tex); }
    var fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    var t0 = texTarget(w, h, gl.RGBA, gl.RGBA8, gl.UNSIGNED_BYTE), t1 = texTarget(w, h, gl.RGBA, gl.RGBA8, gl.UNSIGNED_BYTE), t2 = texTarget(w, h, gl.RGBA, gl.RGBA8, gl.UNSIGNED_BYTE);
    var td = texTarget(w, h, gl.DEPTH_COMPONENT, gl.DEPTH_COMPONENT24, gl.UNSIGNED_INT);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t0, 0);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT1, gl.TEXTURE_2D, t1, 0);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT2, gl.TEXTURE_2D, t2, 0);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, td, 0);
    gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1, gl.COLOR_ATTACHMENT2]);
    gbuf = { fb: fb, tex: [t0, t1, t2, td], w: w, h: h };
    var pf = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, pf);
    var pt = texTarget(w, h, gl.RGBA, gl.RGBA8, gl.UNSIGNED_BYTE);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, pt, 0);
    post = { fb: pf, tex: pt };
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }
  function makeShadow(size) {
    var fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    var td = texTarget(size, size, gl.DEPTH_COMPONENT, gl.DEPTH_COMPONENT24, gl.UNSIGNED_INT, gl.NEAREST);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, td, 0);
    gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE);
    shadow = { fb: fb, tex: td, size: size };
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  // ---------- 도형 올리기(캐시) ----------
  function vaoFor(g) {
    if (g._vao && g._gl === gl) return g._vao;
    var vao = gl.createVertexArray(); gl.bindVertexArray(vao);
    function buf(data, loc, size) {
      var b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
      gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 0, 0);
    }
    buf(g.p, 0, 3); buf(g.n, 1, 3); buf(g.uv, 2, 2);
    var ib = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, g.i, gl.STATIC_DRAW);
    gl.bindVertexArray(null);
    g._vao = vao; g._gl = gl; g._type = g.i instanceof Uint32Array ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT;
    return vao;
  }

  // ---------- 캔버스 텍스처 ----------
  // H.tex(canvas) → 텍스처. 캔버스를 다시 그렸으면 t.dirty = true
  // t.mip: 줄여 그릴 때 밉맵(획이 군데군데 빠지지 않게). 정하지 않으면 처음 올릴 때 불투명한 캔버스만 켠다
  //  (투명한 곳이 있는 그림은 밉맵이 가장자리를 깎아 먹으므로 예전처럼 최근접만)
  H.tex = function (cv) { return { canvas: cv, gl: null, dirty: true }; };
  function isOpaque(cv) {
    try {
      if (!cv.getContext || !cv.width || !cv.height) return false;
      var d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data;
      for (var i = 3; i < d.length; i += 4) if (d[i] < 255) return false;
      return true;
    } catch (e) { return false; }
  }
  function bindTex(t, unit) {
    gl.activeTexture(gl.TEXTURE0 + unit);
    if (!t.gl || t._ctx !== gl) { t.gl = gl.createTexture(); t._ctx = gl; t.dirty = true; }
    gl.bindTexture(gl.TEXTURE_2D, t.gl);
    if (t.dirty) {
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, t.canvas);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
      if (t.mip == null) t.mip = isOpaque(t.canvas);
      if (t.mip) gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, t.mip ? gl.LINEAR_MIPMAP_LINEAR : gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      var wrap = t.repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE;
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
      t.dirty = false;
    }
  }

  // ---------- 시작·크기 ----------
  H.renderer = {
    ok: false,
    init: function (cv) {
      canvas = cv;
      gl = cv.getContext('webgl2', { antialias: false, alpha: false, depth: true, preserveDrawingBuffer: false, powerPreference: 'high-performance' });
      if (!gl) return false;
      progG = compile(VS_G, FS_G); progS = compile(VS_S, FS_S); progP = compile(VS_P, FS_P);
      quadVao = gl.createVertexArray(); gl.bindVertexArray(quadVao);
      var b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      gl.bindVertexArray(null);
      makeShadow(1024);
      // 텍스처 없는 물체용 1x1 흰 텍스처(그리는 대상 텍스처가 묶인 채 남아 있지 않게)
      dummyTex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, dummyTex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([255, 255, 255, 255]));
      this.resize(); this.ok = true; syncCss();
      cv.addEventListener('webglcontextlost', function (e) { e.preventDefault(); H.renderer.ok = false; });
      return true;
    },
    // 기기 픽셀 기준으로 도트 크기를 정한다(브라우저 확대에도 도트 크기 유지)
    resize: function () {
      var dpr = window.devicePixelRatio || 1;
      var cssW = window.innerWidth, cssH = window.innerHeight;
      var devW = Math.round(cssW * dpr), devH = Math.round(cssH * dpr);
      var s = Math.max(1, Math.floor(devH / 270));
      var w = Math.ceil(devW / s), h = Math.ceil(devH / s);
      view.scale = s; view.dpr = dpr; view.cssW = cssW; view.cssH = cssH;
      if (w !== view.w || h !== view.h || !gbuf) { view.w = w; view.h = h; makeGbuf(w, h); }
      canvas.width = w * s; canvas.height = h * s;
      canvas.style.width = (w * s / dpr) + 'px'; canvas.style.height = (h * s / dpr) + 'px';
      H.camera.aspect = (w * s / dpr) / (h * s / dpr);
    },
    frame: function (dt, t) {
      if (!this.ok) return;
      tickPalette(dt);
      var soft = H.softLevel();
      if (shownSoft !== soft) { shownSoft = soft; syncCss(); }
      var sc = H.scene, cam = H.camera;
      sc.root.updateWorld(null);
      var draws = [];
      sc.root.walk(function (n) { if (n.geo && H.isVisible(n)) draws.push(n); });

      // 1) 그림자
      var sp = sc.shadow, svp = null;
      if (sp && sp.on !== false) {
        var sv = m4.lookAt(sp.pos, sp.target, Math.abs(sp.pos[0] - sp.target[0]) + Math.abs(sp.pos[2] - sp.target[2]) < 1e-4 ? [0, 0, 1] : [0, 1, 0]);
        svp = m4.mul(m4.perspective(H.deg(sp.fov || 70), 1, 0.1, sp.range || 15), sv);
        gl.bindFramebuffer(gl.FRAMEBUFFER, shadow.fb); gl.viewport(0, 0, shadow.size, shadow.size);
        gl.enable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); gl.clear(gl.DEPTH_BUFFER_BIT);
        gl.useProgram(progS); gl.uniformMatrix4fv(progS.u.uVP, false, svp);
        draws.forEach(function (n) {
          if (!n.mat.castShadow || n.mat.unlit) return;
          gl.uniformMatrix4fv(progS.u.uModel, false, n.world);
          gl.bindVertexArray(vaoFor(n.geo)); gl.drawElements(gl.TRIANGLES, n.geo.i.length, n.geo._type, 0);
        });
      }

      // 2) G버퍼
      gl.bindFramebuffer(gl.FRAMEBUFFER, gbuf.fb); gl.viewport(0, 0, gbuf.w, gbuf.h);
      gl.clearBufferfv(gl.COLOR, 0, [sc.look.bg, sc.look.bg, sc.look.bg, 1]);
      gl.clearBufferfv(gl.COLOR, 1, [0.5, 0.5, 1, 0]);
      gl.clearBufferfv(gl.COLOR, 2, [0, 0, 0, 0]);
      gl.clearBufferfv(gl.DEPTH, 0, [1]);
      gl.enable(gl.DEPTH_TEST); gl.enable(gl.CULL_FACE); gl.cullFace(gl.BACK);
      var u = progG.u; gl.useProgram(progG);
      gl.uniformMatrix4fv(u.uVP, false, cam.vp);
      var amb = typeof sc.ambient === 'number' ? [sc.ambient, sc.ambient, sc.ambient] : sc.ambient;
      gl.uniform3fv(u.uAmbient, amb); gl.uniform3fv(u.uCam, cam.eye); gl.uniform1f(u.uFog, sc.fog || 0);
      // 점광 + 등불
      var LP = new Float32Array(MAX_LIGHTS * 4), LC = new Float32Array(MAX_LIGHTS * 4), LA = new Float32Array(MAX_LIGHTS), nl = 0;
      function addL(pos, color, inten, range, acc) {
        if (nl >= MAX_LIGHTS) return;
        LP.set([pos[0], pos[1], pos[2], range], nl * 4); LC.set([color[0], color[1], color[2], inten], nl * 4); LA[nl] = acc || 0; nl++;
      }
      var lp = sc.lamp;
      if (lp.on && lp.intensity > 0) addL(sc.lampPos, lp.color, lp.intensity, lp.range, lp.accent);
      sc.lights.forEach(function (l) { if (l.on !== false && l.intensity > 0) addL(l.pos, l.color, l.intensity, l.range, l.accent); });
      gl.uniform1i(u.uNL, nl); gl.uniform4fv(u.uLP, LP); gl.uniform4fv(u.uLC, LC); gl.uniform1fv(u.uLA, LA);
      gl.uniform1i(u.uSpotOn, svp ? 1 : 0);
      if (svp) {
        var dir = v3.norm(v3.sub(sp.target, sp.pos));
        gl.uniform3fv(u.uSpotPos, sp.pos); gl.uniform3fv(u.uSpotDir, dir);
        var sc0 = sp.color || [1, 1, 1], si = sp.intensity != null ? sp.intensity : 1;
        gl.uniform3fv(u.uSpotCol, [sc0[0] * si, sc0[1] * si, sc0[2] * si]);
        gl.uniform1f(u.uSpotCos, Math.cos(H.deg((sp.fov || 70) / 2))); gl.uniform1f(u.uSpotRange, sp.range || 15); gl.uniform1f(u.uSpotAcc, (sp.accent || 0) * si);
        gl.uniformMatrix4fv(u.uSVP, false, svp);
        gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, shadow.tex); gl.uniform1i(u.uShadow, 1);
      } else { gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, shadow.tex); gl.uniform1i(u.uShadow, 1); }
      gl.uniform1i(u.uMap, 0);
      [0, 2, 3].forEach(function (k) { gl.activeTexture(gl.TEXTURE0 + k); gl.bindTexture(gl.TEXTURE_2D, dummyTex); });
      var two = false;
      draws.forEach(function (n) {
        var m = n.mat, a = m.albedo;
        var alb = typeof a === 'number' ? [a, a, a] : a;
        gl.uniformMatrix4fv(u.uModel, false, n.world);
        gl.uniformMatrix3fv(u.uNM, false, m4.normal(n.world));
        gl.uniform3fv(u.uAlbedo, alb);
        gl.uniform1f(u.uEmissive, m.emissive); gl.uniform1f(u.uGlow, m.glow);
        var hv = 0, q = n; while (q) { if (q.hover > hv) hv = q.pickable && !q.hoverOutline ? Math.min(q.hover, 0.45) : q.hover; q = q.parent; }
        gl.uniform1f(u.uHover, hv);
        gl.uniform1f(u.uId, (n.id % 251) / 255 + 1 / 255);
        gl.uniform1f(u.uOutline, m.outline ? 1 : 0); gl.uniform1f(u.uUnlit, m.unlit ? 1 : 0);
        gl.uniform1f(u.uTwo, m.twoSided ? 1 : 0); gl.uniform1f(u.uFull, m.fullContrast ? 1 : 0);
        if (m.twoSided !== two) { two = m.twoSided; if (two) gl.disable(gl.CULL_FACE); else gl.enable(gl.CULL_FACE); }
        if (m.map) { bindTex(m.map, 0); gl.uniform1i(u.uMapMode, m.mapGlow ? 2 : 1); } else { gl.uniform1i(u.uMapMode, 0); }
        gl.bindVertexArray(vaoFor(n.geo)); gl.drawElements(gl.TRIANGLES, n.geo.i.length, n.geo._type, 0);
      });
      gl.enable(gl.CULL_FACE);

      // 3) 후처리(낮은 해상도) → 4) 정수배 확대
      gl.bindFramebuffer(gl.FRAMEBUFFER, post.fb); gl.viewport(0, 0, gbuf.w, gbuf.h);
      gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE);
      var pu = progP.u; gl.useProgram(progP);
      [0, 1, 2, 3].forEach(function (k) { gl.activeTexture(gl.TEXTURE0 + k); gl.bindTexture(gl.TEXTURE_2D, gbuf.tex[k]); });
      gl.uniform1i(pu.uCol, 0); gl.uniform1i(pu.uNrm, 1); gl.uniform1i(pu.uExt, 2); gl.uniform1i(pu.uDepth, 3);
      gl.uniform3fv(pu.uInk, H.inkShown()); gl.uniform3fv(pu.uPaper, H.paperShown()); gl.uniform3fv(pu.uAcc, pal.accent);
      gl.uniform3fv(pu.uInk0, pal.ink); gl.uniform3fv(pu.uPaper0, pal.paper);   // 원래 색(재질 fullContrast용)
      gl.uniform1f(pu.uSoft, soft.blend);
      gl.uniform1f(pu.uColor, pal.color > 0.5 ? 1 : 0);
      gl.uniform1f(pu.uExposure, sc.look.exposure); gl.uniform1f(pu.uGamma, sc.look.gamma); gl.uniform1f(pu.uAO, sc.look.ao);
      gl.uniform1f(pu.uDarkEdge, sc.look.darkEdge); gl.uniform1f(pu.uFade, H.fade); gl.uniform1f(pu.uFlash, H.flash);
      gl.uniform1f(pu.uNear, cam.near); gl.uniform1f(pu.uFar, cam.far); gl.uniform1f(pu.uTime, t);
      gl.bindVertexArray(quadVao); gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, post.fb); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, null);
      gl.blitFramebuffer(0, 0, gbuf.w, gbuf.h, 0, 0, gbuf.w * view.scale, gbuf.h * view.scale, gl.COLOR_BUFFER_BIT, gl.NEAREST);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      H.stats.draws = draws.length;
    }
  };
  H.stats = { draws: 0, fps: 0 };
})();
