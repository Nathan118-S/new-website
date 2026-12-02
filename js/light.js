/* ==========================================================================
   SoftLight: the single "living light" behind the whole page.
   Raw WebGL fragment shader: drifting gradient orbs that lean toward the cursor,
   a dot grid that brightens near it, and film grain to prevent banding.
   Theme values (background, orb strength/position, etc.) are pushed in from
   main.js every frame as a pure function of scroll position.
   ========================================================================== */
(function () {
  'use strict';

  var VERT = 'attribute vec2 a_pos;void main(){gl_Position=vec4(a_pos,0.0,1.0);}';

  var FRAG = [
    'precision highp float;',
    'uniform vec2 u_res;',        // canvas size in device px
    'uniform float u_dpr;',
    'uniform float u_time;',
    'uniform vec2 u_mouse;',      // 0..1, top-left origin
    'uniform float u_mouseOn;',
    'uniform vec3 u_bg;',
    'uniform vec3 u_fg;',
    'uniform float u_orb;',       // orb strength
    'uniform vec2 u_center;',     // 0..1, top-left origin
    'uniform float u_spread;',
    'uniform float u_dots;',      // dot grid alpha
    'uniform float u_dark;',      // 0 = light theme, 1 = dark theme
    'uniform float u_intro;',     // 0..1 bloom on load
    'const vec3 C1 = vec3(0.482, 0.486, 1.000);', // iris
    'const vec3 C2 = vec3(0.369, 0.769, 1.000);', // sky
    'const vec3 C3 = vec3(0.557, 0.906, 0.784);', // mint
    'const vec3 C4 = vec3(1.000, 0.722, 0.604);', // peach
    'float blob(vec2 p, vec2 c, float r){ vec2 d = p - c; return exp(-dot(d, d) / (r * r)); }',
    'float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }',
    'void main(){',
    '  vec2 frag = gl_FragCoord.xy;',
    '  float aspect = u_res.x / u_res.y;',
    '  vec2 uv = frag / u_res;',
    '  vec2 p = vec2(uv.x * aspect, uv.y);',
    '  vec2 c = vec2(u_center.x * aspect, 1.0 - u_center.y);',
    '  vec2 m = vec2(u_mouse.x * aspect, 1.0 - u_mouse.y);',
    '  float t = u_time;',
    '  float s = u_spread;',
    '  vec2 o1 = c + s * vec2(-0.20 + 0.06 * sin(t * 0.21), 0.10 + 0.07 * cos(t * 0.17));',
    '  vec2 o2 = c + s * vec2( 0.18 + 0.07 * cos(t * 0.19), -0.06 + 0.06 * sin(t * 0.23));',
    '  vec2 o3 = c + s * vec2( 0.02 + 0.08 * sin(t * 0.15 + 1.0), -0.24 + 0.05 * cos(t * 0.27));',
    '  vec2 o4 = c + s * vec2( 0.24 + 0.06 * sin(t * 0.13 + 2.0), 0.22 + 0.05 * cos(t * 0.20));',
    '  o1 = mix(o1, m, 0.16 * u_mouseOn);',
    '  o2 = mix(o2, m, 0.10 * u_mouseOn);',
    '  o3 = mix(o3, m, 0.22 * u_mouseOn);',
    '  o4 = mix(o4, m, 0.07 * u_mouseOn);',
    '  float k = u_orb * u_intro;',
    '  float r = 0.30 * s;',
    '  float a1 = blob(p, o1, r * 1.10) * 0.60;',
    '  float a2 = blob(p, o2, r * 0.95) * 0.55;',
    '  float a3 = blob(p, o3, r * 0.80) * 0.55;',
    '  float a4 = blob(p, o4, r * 0.75) * 0.50;',
    '  vec3 col = u_bg;',
    '  col = mix(col, C1, clamp(a1 * k, 0.0, 0.85));',
    '  col = mix(col, C2, clamp(a2 * k, 0.0, 0.85));',
    '  col = mix(col, C3, clamp(a3 * k, 0.0, 0.85));',
    '  col = mix(col, C4, clamp(a4 * k, 0.0, 0.85));',
    // soft cursor spotlight: brightens on light themes, glows iris on dark
    '  float spot = blob(p, m, 0.16) * u_mouseOn;',
    '  col = mix(col, mix(vec3(1.0), C1, u_dark), spot * mix(0.16, 0.10, u_dark) * u_intro);',
    // dot grid (22 css px), visible around the light and the cursor
    '  float sp = 22.0 * u_dpr;',
    '  vec2 g = mod(frag, sp) - sp * 0.5;',
    '  float dr = 0.9 * u_dpr;',
    '  float dotMask = 1.0 - smoothstep(dr - 0.7, dr + 0.7, length(g));',
    '  float near = blob(p, m, 0.20) * u_mouseOn;',
    '  float region = clamp(blob(p, c, 0.55 * s) * 0.8 + near * 1.6, 0.0, 1.0);',
    '  col = mix(col, u_fg, dotMask * u_dots * (0.35 + 2.2 * near) * region * u_intro);',
    // grain
    '  col += (hash(frag + fract(t) * 91.0) - 0.5) * (2.2 / 255.0);',
    '  gl_FragColor = vec4(col, 1.0);',
    '}'
  ].join('\n');

  var canvas, gl, prog, U = {};
  var dpr = 1, W = 0, H = 0;
  var time = 0, paused = false, dirty = true, ready = false;
  var coarse = window.matchMedia('(pointer: coarse)').matches;

  // Current theme (set from main.js)
  var theme = { bg: [0.965, 0.965, 0.953], fg: [0.047, 0.047, 0.055], orb: 1, cx: 0.7, cy: 0.46, spread: 1, dots: 0.14, dark: 0 };
  var intro = { v: 0 };
  var mouse = { x: 0.7, y: 0.46, tx: 0.7, ty: 0.46, on: 0, ton: 0 };

  function compile(type, src) {
    var sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      console.warn('[SoftLight] shader error', gl.getShaderInfoLog(sh));
      return null;
    }
    return sh;
  }

  function init(el) {
    canvas = el;
    try {
      gl = canvas.getContext('webgl', { antialias: false, alpha: false, depth: false, stencil: false, powerPreference: 'low-power', preserveDrawingBuffer: false });
    } catch (e) { gl = null; }
    if (!gl) return false;

    var vs = compile(gl.VERTEX_SHADER, VERT), fs = compile(gl.FRAGMENT_SHADER, FRAG);
    if (!vs || !fs) return false;
    prog = gl.createProgram();
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return false;
    gl.useProgram(prog);

    var buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    var loc = gl.getAttribLocation(prog, 'a_pos');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

    ['u_res', 'u_dpr', 'u_time', 'u_mouse', 'u_mouseOn', 'u_bg', 'u_fg', 'u_orb', 'u_center', 'u_spread', 'u_dots', 'u_dark', 'u_intro']
      .forEach(function (n) { U[n] = gl.getUniformLocation(prog, n); });

    canvas.addEventListener('webglcontextlost', function (e) { e.preventDefault(); ready = false; }, false);

    resize();
    window.addEventListener('resize', resize, { passive: true });
    ready = true;
    return true;
  }

  function resize() {
    if (!canvas) return;
    dpr = Math.min(window.devicePixelRatio || 1, coarse ? 1 : 1.5);
    W = canvas.clientWidth || window.innerWidth;
    H = canvas.clientHeight || window.innerHeight;
    var w = Math.round(W * dpr), h = Math.round(H * dpr);
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
      if (gl) gl.viewport(0, 0, w, h);
    }
    dirty = true;
  }

  // dt in seconds
  function tick(dt) {
    if (!ready) return;
    if (!paused) time += dt;

    // smooth the pointer (frame-rate independent)
    var f = 1 - Math.pow(0.0025, dt);
    var g = 1 - Math.pow(0.05, dt);
    var mx = mouse.x, my = mouse.y, mo = mouse.on;
    mouse.x += (mouse.tx - mouse.x) * f;
    mouse.y += (mouse.ty - mouse.y) * f;
    mouse.on += (mouse.ton - mouse.on) * g;
    if (Math.abs(mouse.x - mx) + Math.abs(mouse.y - my) + Math.abs(mouse.on - mo) > 0.0002) dirty = true;

    if (paused && !dirty) return;
    draw();
    dirty = false;
  }

  function draw() {
    gl.uniform2f(U.u_res, canvas.width, canvas.height);
    gl.uniform1f(U.u_dpr, dpr);
    gl.uniform1f(U.u_time, time);
    gl.uniform2f(U.u_mouse, mouse.x, mouse.y);
    gl.uniform1f(U.u_mouseOn, mouse.on);
    gl.uniform3f(U.u_bg, theme.bg[0], theme.bg[1], theme.bg[2]);
    gl.uniform3f(U.u_fg, theme.fg[0], theme.fg[1], theme.fg[2]);
    gl.uniform1f(U.u_orb, theme.orb);
    gl.uniform2f(U.u_center, theme.cx, theme.cy);
    gl.uniform1f(U.u_spread, theme.spread);
    gl.uniform1f(U.u_dots, theme.dots);
    gl.uniform1f(U.u_dark, theme.dark);
    gl.uniform1f(U.u_intro, intro.v);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  window.SoftLight = {
    init: init,
    tick: tick,
    resize: resize,
    intro: intro, // tween intro.v 0 → 1 with GSAP
    isReady: function () { return ready; },
    setTheme: function (t) {
      theme.bg = t.bg; theme.fg = t.fg; theme.orb = t.orb; theme.cx = t.cx; theme.cy = t.cy;
      theme.spread = t.spread; theme.dots = t.dots; theme.dark = t.dark;
      dirty = true;
    },
    setPointer: function (x, y) { mouse.tx = x; mouse.ty = y; mouse.ton = 1; },
    pointerOut: function () { mouse.ton = 0; },
    setPaused: function (p) { paused = !!p; dirty = true; },
    markDirty: function () { dirty = true; }
  };
})();
