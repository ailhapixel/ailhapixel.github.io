"use strict";
// MODO 3D do passeio da @ilhapixel: a MESMA ilha do 2D, montada em blocos (WebGL puro, sem biblioteca).
// Aqui só tem DESENHO. Andar, pescar, trabalhar, entrar nas salas etc. continuam no passeio.js, iguais ao 2D.
// Coordenadas: X = x do mundo, Z = y do mundo (sul = +Z), Y = altura. 1 unidade = 1 pixel do mundo.
window.Ilha3D = (function () {
  const AGUA = -0.6;                                   // nível do mar
  const COPA = 3.2;                                    // altura onde começa a copa das árvores
  const U = 0.6;                                       // tamanho do "quadradinho" do boneco (igual ao 2D)
  const L = (v => { const l = Math.hypot(...v); return v.map(a => a / l); })([0.4, 0.8, 0.45]);   // direção do sol
  const luz = (nx, ny, nz) => 0.62 + 0.38 * (nx * L[0] + ny * L[1] + nz * L[2]);
  const CORES = {};
  const rgb = c => { if (typeof c !== "string") return c; if (CORES[c]) return CORES[c];
    let h = c.slice(1); if (h.length === 3) h = h.split("").map(x => x + x).join("");
    return (CORES[c] = [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)]); };
  const escurece = (c, k) => [c[0] * k, c[1] * k, c[2] * k];
  const mistura = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
  const DIA = new Uint8Array(256); for (let i = 0; i < 256; i++) DIA[i] = Math.min(255, Math.round(255 * Math.pow(i / 255, 0.78)));  // o mapa 2D é noturno: clareia para o dia
  // cores principais do mapa 2D (noite) trocadas por cores de dia
  const TROCA = { "30,66,40": [92, 164, 74], "40,86,50": [104, 178, 82], "52,104,58": [116, 190, 90], "26,70,40": [52, 128, 58], "40,98,54": [72, 152, 72],
    "22,56,34": [46, 112, 52], "58,60,70": [96, 99, 110], "72,74,86": [112, 115, 128], "110,108,112": [178, 175, 172], "16,40,86": [42, 116, 196],
    "24,58,118": [78, 150, 222], "40,86,156": [64, 140, 214], "150,190,230": [235, 245, 255], "214,190,130": [238, 214, 156], "186,160,100": [214, 188, 128],
    "84,74,50": [150, 128, 92], "70,62,44": [128, 108, 78], "54,80,52": [90, 140, 80], "120,95,60": [168, 136, 92], "104,84,56": [150, 120, 82] };
  const diaCor = (r, g, b) => TROCA[r + "," + g + "," + b] || [DIA[r], DIA[g], DIA[b]];

  // ---------- geometria (triângulos com cor por vértice) ----------
  function Geo(cap) { this.cap = cap || 8192; this.p = new Float32Array(this.cap * 3); this.c = new Uint8Array(this.cap * 4); this.n = 0; this.buf = null; }
  Geo.prototype.v = function (x, y, z, r, g, b, a) {
    if (this.n >= this.cap) { this.cap *= 2; const p = new Float32Array(this.cap * 3), c = new Uint8Array(this.cap * 4); p.set(this.p); c.set(this.c); this.p = p; this.c = c; }
    const i = this.n++; this.p[i * 3] = x; this.p[i * 3 + 1] = y; this.p[i * 3 + 2] = z;
    this.c[i * 4] = r; this.c[i * 4 + 1] = g; this.c[i * 4 + 2] = b; this.c[i * 4 + 3] = a;
  };
  // quadrilátero a-b-c-d com cor já sombreada
  function quad(g, a, b, c, d, cor, k, al) {
    const r = Math.min(255, cor[0] * k), gg = Math.min(255, cor[1] * k), bb = Math.min(255, cor[2] * k), A = al === undefined ? 255 : al;
    g.v(a[0], a[1], a[2], r, gg, bb, A); g.v(b[0], b[1], b[2], r, gg, bb, A); g.v(c[0], c[1], c[2], r, gg, bb, A);
    g.v(a[0], a[1], a[2], r, gg, bb, A); g.v(c[0], c[1], c[2], r, gg, bb, A); g.v(d[0], d[1], d[2], r, gg, bb, A);
  }
  // caixa alinhada aos eixos
  function caixa(g, x0, y0, z0, x1, y1, z1, cor, al) {
    cor = rgb(cor);
    quad(g, [x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1], cor, luz(0, 1, 0), al);
    quad(g, [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], cor, luz(0, 0, 1), al);
    quad(g, [x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], cor, luz(0, 0, -1), al);
    quad(g, [x1, y0, z0], [x1, y0, z1], [x1, y1, z1], [x1, y1, z0], cor, luz(1, 0, 0), al);
    quad(g, [x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], cor, luz(-1, 0, 0), al);
    if (y0 > 0.05) quad(g, [x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], cor, luz(0, -1, 0), al);
  }
  // caixa girada no eixo Y (ang = 0: frente para +Z), medidas locais em volta de (ox, oy, oz)
  function caixaR(g, ox, oy, oz, ang, x0, y0, z0, x1, y1, z1, cor) {
    cor = rgb(cor);
    const cs = Math.cos(ang), sn = Math.sin(ang);
    const P = (x, y, z) => [ox + x * cs + z * sn, oy + y, oz - x * sn + z * cs];
    const N = (x, z) => [x * cs + z * sn, -x * sn + z * cs];
    const a = P(x0, y0, z0), b = P(x1, y0, z0), c = P(x1, y0, z1), d = P(x0, y0, z1), e = P(x0, y1, z0), f = P(x1, y1, z0), h = P(x1, y1, z1), i = P(x0, y1, z1);
    let n;
    quad(g, e, f, h, i, cor, luz(0, 1, 0));
    n = N(0, 1); quad(g, d, c, h, i, cor, luz(n[0], 0, n[1]));
    n = N(0, -1); quad(g, a, b, f, e, cor, luz(n[0], 0, n[1]));
    n = N(1, 0); quad(g, b, c, h, f, cor, luz(n[0], 0, n[1]));
    n = N(-1, 0); quad(g, a, d, i, e, cor, luz(n[0], 0, n[1]));
  }

  // ---------- matrizes (coluna por coluna, como o WebGL) ----------
  function persp(fov, asp, n, f) { const t = 1 / Math.tan(fov / 2), nf = 1 / (n - f); return [t / asp, 0, 0, 0, 0, t, 0, 0, 0, 0, (f + n) * nf, -1, 0, 0, 2 * f * n * nf, 0]; }
  function olhar(e, c) {
    let z = [e[0] - c[0], e[1] - c[1], e[2] - c[2]]; let l = Math.hypot(...z); z = z.map(v => v / l);
    let x = [z[2], 0, -z[0]]; l = Math.hypot(...x) || 1; x = x.map(v => v / l);       // up = (0,1,0)
    const y = [z[1] * x[2] - z[2] * x[1], z[2] * x[0] - z[0] * x[2], z[0] * x[1] - z[1] * x[0]];
    return [x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0,
      -(x[0] * e[0] + x[1] * e[1] + x[2] * e[2]), -(y[0] * e[0] + y[1] * e[1] + y[2] * e[2]), -(z[0] * e[0] + z[1] * e[1] + z[2] * e[2]), 1];
  }
  function mult(a, b) { const o = new Array(16); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + j] * b[i * 4 + k]; o[i * 4 + j] = s; } return o; }
  function inverter(m) {
    const [a00, a01, a02, a03, a10, a11, a12, a13, a20, a21, a22, a23, a30, a31, a32, a33] = m;
    const b00 = a00 * a11 - a01 * a10, b01 = a00 * a12 - a02 * a10, b02 = a00 * a13 - a03 * a10, b03 = a01 * a12 - a02 * a11,
      b04 = a01 * a13 - a03 * a11, b05 = a02 * a13 - a03 * a12, b06 = a20 * a31 - a21 * a30, b07 = a20 * a32 - a22 * a30,
      b08 = a20 * a33 - a23 * a30, b09 = a21 * a32 - a22 * a31, b10 = a21 * a33 - a23 * a31, b11 = a22 * a33 - a23 * a32;
    const det = 1 / (b00 * b11 - b01 * b10 + b02 * b09 + b03 * b08 - b04 * b07 + b05 * b06);
    return [(a11 * b11 - a12 * b10 + a13 * b09) * det, (a02 * b10 - a01 * b11 - a03 * b09) * det, (a31 * b05 - a32 * b04 + a33 * b03) * det, (a22 * b04 - a21 * b05 - a23 * b03) * det,
      (a12 * b08 - a10 * b11 - a13 * b07) * det, (a00 * b11 - a02 * b08 + a03 * b07) * det, (a32 * b02 - a30 * b05 - a33 * b01) * det, (a20 * b05 - a22 * b02 + a23 * b01) * det,
      (a10 * b10 - a11 * b08 + a13 * b06) * det, (a01 * b08 - a00 * b10 - a03 * b06) * det, (a30 * b04 - a31 * b02 + a33 * b00) * det, (a21 * b02 - a20 * b04 - a23 * b00) * det,
      (a11 * b07 - a10 * b09 - a12 * b06) * det, (a00 * b09 - a01 * b07 + a02 * b06) * det, (a31 * b01 - a30 * b03 - a32 * b00) * det, (a20 * b03 - a21 * b01 + a22 * b00) * det];
  }

  // ---------- WebGL ----------
  const VS = `attribute vec3 p; attribute vec4 c; uniform mat4 m; uniform vec4 fixa;
    varying vec3 vc; varying float va; varying vec3 vt; varying float vy; varying vec3 vw; varying float vag;
    void main() { float ag = c.a < 0.01 ? 1.0 : 0.0;
      gl_Position = m * vec4(p, 1.0); vt = gl_Position.xyw; vy = p.y; vw = p; vag = ag;
      vc = fixa.a > 0.0 ? fixa.rgb : c.rgb;
      va = ag > 0.5 ? 1.0 : c.a; }`;
  const FS = `#ifdef GL_FRAGMENT_PRECISION_HIGH
    precision highp float;
    #else
    precision mediump float;
    #endif
    varying vec3 vc; varying float va; varying vec3 vt; varying float vy; varying vec3 vw; varying float vag;
    uniform vec3 ceu; uniform float alfa; uniform vec4 furo; uniform vec2 furo2; uniform float t; uniform vec3 olho; uniform vec2 nev; uniform vec3 tinta; uniform float tex;
    void main() {
      if (furo.w > 0.0 && vy > furo2.y && vt.z < furo.z) {
        vec2 d = vt.xy / vt.z - furo.xy; d.x *= furo2.x; float r = length(d) / furo.w;
        if (r < 0.8) discard;
        if (r < 1.0 && mod(floor(gl_FragCoord.x) + floor(gl_FragCoord.y), 2.0) < 1.0) discard;   // borda pontilhada
      }
      vec3 col = vc;
      if (vag > 0.5) {                                   // água: ondinhas em blocos que se mexem + brilho do sol
        vec2 q = floor(vw.xz);
        float w1 = sin(q.x * 0.31 + t * 1.6) * cos(q.y * 0.23 - t * 1.1), w2 = sin((q.x + q.y) * 0.17 - t * 0.9);
        col *= 0.9 + 0.07 * w1 + 0.05 * w2;
        float br = step(0.988, fract(sin(dot(q + floor(t * 1.3), vec2(12.9898, 78.233))) * 43758.5453));
        col = mix(col, vec3(0.93, 0.97, 1.0), br * 0.75);
      }
      else if (tex > 0.0) {                              // textura de bloquinho: cada bloco com um tom levemente diferente
        vec3 b = floor(vw + 0.001);
        col *= 0.93 + 0.13 * fract(sin(dot(b, vec3(12.9898, 78.233, 37.719))) * 43758.5453);
      }
      col *= tinta;
      float vn = clamp((distance(vw, olho) - nev.x) / (nev.y - nev.x), 0.0, 1.0);   // neblina do horizonte (por ponto)
      gl_FragColor = vec4(mix(col, ceu, vn), va * alfa); }`;
  let gl = null, cv = null, prog = null, U_ = {}, A_ = {};
  function compilar(tipo, src) { const s = gl.createShader(tipo); gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; }
  function iniciarGL(canvas) {
    cv = canvas;
    gl = canvas.getContext("webgl", { antialias: true, alpha: false, preserveDrawingBuffer: false }) || canvas.getContext("experimental-webgl");
    if (!gl) return false;
    prog = gl.createProgram(); gl.attachShader(prog, compilar(gl.VERTEX_SHADER, VS)); gl.attachShader(prog, compilar(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return false;
    gl.useProgram(prog);
    for (const u of ["m", "t", "olho", "nev", "fixa", "ceu", "alfa", "furo", "furo2", "tinta", "tex"]) U_[u] = gl.getUniformLocation(prog, u);
    A_.p = gl.getAttribLocation(prog, "p"); A_.c = gl.getAttribLocation(prog, "c");
    gl.enableVertexAttribArray(A_.p); gl.enableVertexAttribArray(A_.c);
    gl.enable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    return true;
  }
  function subir(g, dinamico) {         // manda a geometria para a placa de vídeo
    if (!g.buf) g.buf = { p: gl.createBuffer(), c: gl.createBuffer() };
    gl.bindBuffer(gl.ARRAY_BUFFER, g.buf.p); gl.bufferData(gl.ARRAY_BUFFER, g.p.subarray(0, g.n * 3), dinamico ? gl.DYNAMIC_DRAW : gl.STATIC_DRAW);
    gl.bindBuffer(gl.ARRAY_BUFFER, g.buf.c); gl.bufferData(gl.ARRAY_BUFFER, g.c.subarray(0, g.n * 4), dinamico ? gl.DYNAMIC_DRAW : gl.STATIC_DRAW);
    g.subiu = g.n;
  }
  function desenhar(g) {
    if (!g.n) return;
    gl.bindBuffer(gl.ARRAY_BUFFER, g.buf.p); gl.vertexAttribPointer(A_.p, 3, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, g.buf.c); gl.vertexAttribPointer(A_.c, 4, gl.UNSIGNED_BYTE, true, 0, 0);
    gl.drawArrays(gl.TRIANGLES, 0, g.subiu);
  }

  // ---------- a ilha (blocos fixos, montados uma vez) ----------
  let W = 0, H = 0, topoA = null, tipoA = null, pedacos = [], mar = null, deckA = null;
  const PEDACO = 48;                                    // linhas por pedaço (só desenha os pedaços perto da câmera)
  // ---------- casas, prédios e árvores de bloquinhos ----------
  const PEDRA = [138, 138, 142], TABUA = [[156, 108, 62], [142, 96, 54]], TORA = [92, 62, 34], VIDRO_ESC = [44, 62, 84], MOLDURA = [232, 226, 210];
  // casa: base de pedra, paredes de tábua, janelas, porta e telhado em degraus (frente para +Z)
  function casaBloco(g, x0, z0, x1, z1, andares, telha) {
    telha = rgb(telha); const tEsc = escurece(telha, 0.72), cx = (x0 + x1) / 2, Ht = 1 + 3.6 * andares;
    caixa(g, x0 - 0.15, 0, z0 - 0.15, x1 + 0.15, 1, z1 + 0.15, PEDRA);
    for (let y = 1, k = 0; y < Ht - 0.01; y += 0.6, k++) caixa(g, x0, y, z0, x1, Math.min(Ht, y + 0.6), z1, TABUA[k % 2]);
    for (const [a, b] of [[x0, z0], [x1, z0], [x0, z1], [x1, z1]]) caixa(g, a - 0.35, 1, b - 0.35, a + 0.35, Ht, b + 0.35, TORA);
    for (let f = 0; f < andares; f++) { const y = 1 + f * 3.6 + 1;
      const jan = (a, b, frente) => { if (frente) { caixa(g, a - 0.15, y - 0.15, z1, b + 0.15, y + 1.55, z1 + 0.08, MOLDURA); caixa(g, a, y, z1 + 0.08, b, y + 1.4, z1 + 0.12, VIDRO_ESC);
          caixa(g, a - 0.15, y - 0.15, z0 - 0.08, b + 0.15, y + 1.55, z0, MOLDURA); caixa(g, a, y, z0 - 0.12, b, y + 1.4, z0 - 0.08, VIDRO_ESC); } };
      if (f === 0) { jan(x0 + 1, x0 + 2.4, true); jan(x1 - 2.4, x1 - 1, true); } else { jan(x0 + 1, x0 + 2.4, true); jan(cx - 0.7, cx + 0.7, true); jan(x1 - 2.4, x1 - 1, true); }
      for (const xx of [x0, x1]) { const s = xx === x0 ? -1 : 1, mz = (z0 + z1) / 2;
        caixa(g, xx + (s < 0 ? -0.08 : 0), y - 0.15, mz - 0.85, xx + (s < 0 ? 0 : 0.08), y + 1.55, mz + 0.85, MOLDURA);
        caixa(g, xx + (s < 0 ? -0.12 : 0.08), y, mz - 0.7, xx + (s < 0 ? -0.08 : 0.12), y + 1.4, mz + 0.7, VIDRO_ESC); } }
    caixa(g, cx - 0.9, 1, z1, cx + 0.9, 3.5, z1 + 0.14, [96, 60, 30]); caixa(g, cx + 0.4, 2.1, z1 + 0.14, cx + 0.6, 2.3, z1 + 0.2, [230, 190, 60]);   // porta
    caixa(g, cx - 1.2, 0.0, z1 + 0.15, cx + 1.2, 0.35, z1 + 1.1, PEDRA);                                   // degrau
    const meio = (z0 + z1) / 2, larg = (z1 - z0) / 2 + 0.8;
    for (let k = 0, y = Ht; ; k++, y += 0.6) { const d = larg - k * 0.75; if (d <= 0.3) { caixa(g, x0 - 0.7, y, meio - 0.4, x1 + 0.7, y + 0.4, meio + 0.4, tEsc); break; }
      caixa(g, x0 - 0.6, y, meio - d, x1 + 0.6, y + 0.6, meio + d, k % 2 ? telha : mistura(telha, tEsc, 0.35));
      if (k > 0) caixa(g, x0, y - 0.6, meio - d - 0.2, x1, y, meio + d + 0.2, TABUA[1]); }       // oitão de tábua por baixo do telhado
    caixa(g, x1 - 2.2, Ht + 0.5, meio - 1.6, x1 - 1.0, Ht + 4.2, meio - 0.4, PEDRA);                       // chaminé
  }
  // prédio: torre de pedra clara com janelas em grade e beiral no topo
  function predioBloco(g, x0, z0, x1, z1, h) {
    const PAR = [196, 194, 188], FAIXA = [150, 146, 140];
    caixa(g, x0 - 0.2, 0, z0 - 0.2, x1 + 0.2, 1.4, z1 + 0.2, PEDRA);
    caixa(g, x0, 1.4, z0, x1, h, z1, PAR);
    for (let y = 4.4; y < h - 1; y += 3.6) caixa(g, x0 - 0.12, y, z0 - 0.12, x1 + 0.12, y + 0.35, z1 + 0.12, FAIXA);
    for (let y = 2.2; y + 1.6 < h - 0.6; y += 3.6) {
      for (let a = x0 + 1; a + 1.4 <= x1 - 0.6; a += 2.6) { caixa(g, a, y, z1, a + 1.4, y + 1.6, z1 + 0.1, VIDRO_ESC); caixa(g, a, y, z0 - 0.1, a + 1.4, y + 1.6, z0, VIDRO_ESC); }
      for (let b = z0 + 1; b + 1.4 <= z1 - 0.6; b += 2.6) { caixa(g, x1, y, b, x1 + 0.1, y + 1.6, b + 1.4, VIDRO_ESC); caixa(g, x0 - 0.1, y, b, x0, y + 1.6, b + 1.4, VIDRO_ESC); } }
    const cx = (x0 + x1) / 2; caixa(g, cx - 1.3, 1.4, z1, cx + 1.3, 4, z1 + 0.15, [70, 90, 110]);
    caixa(g, x0 - 0.4, h, z0 - 0.4, x1 + 0.4, h + 0.7, z1 + 0.4, FAIXA); caixa(g, x0 + 1.5, h + 0.7, z0 + 1.5, x0 + 4, h + 2.4, z0 + 4, PAR);
  }
  // árvore: tronco + copa em cubos (dois andares) com folhas soltas
  function arvoreBloco(g, x, z, s, seed) {
    const r = (k) => { const v = Math.sin(seed * 12.9898 + k * 78.233) * 43758.5453; return v - Math.floor(v); };
    const verde = [[58, 132, 52], [66, 146, 58], [52, 120, 48]][Math.floor(r(1) * 3)], claro = mistura(verde, [150, 210, 90], 0.25), esc = escurece(verde, 0.8);
    const tr = Math.max(0.6, s * 0.14), ht = 1.8 + s * 0.3;
    caixa(g, x - tr, 0, z - tr, x + tr, ht + 0.5, z + tr, [104, 72, 42]);
    const a = s / 2, y0 = ht, y1 = ht + s * 0.62;
    caixa(g, x - a, y0, z - a, x + a, y1, z + a, verde);
    const b = Math.max(1, a - 1.2); caixa(g, x - b, y1, z - b, x + b, y1 + s * 0.3, z + b, claro);
    for (let k = 0; k < 4; k++) { const lado = k % 2 ? 1 : -1, eixoX = k < 2, off = (r(k + 3) - 0.5) * a, yy = y0 + r(k + 7) * (y1 - y0 - 1.2);
      if (eixoX) caixa(g, x + lado * a - (lado < 0 ? 0.9 : 0), yy, z + off - 0.6, x + lado * a + (lado > 0 ? 0.9 : 0), yy + 1.2, z + off + 0.6, esc);
      else caixa(g, x + off - 0.6, yy, z + lado * a - (lado < 0 ? 0.9 : 0), x + off + 0.6, yy + 1.2, z + lado * a + (lado > 0 ? 0.9 : 0), esc); }
  }

  function montarIlha(alt, cor, w, h, troncos, casasL) {
    W = w; H = h;
    const N = W * H; topoA = new Float32Array(N); tipoA = new Uint8Array(N); deckA = new Float32Array(N);
    const corTopo = new Array(N);
    const GRAMA = TROCA["40,86,50"];
    const MAR = [46, 128, 206], LAGOA = [64, 150, 214];
    for (let i = 0; i < N; i++) {
      const hh = alt[i * 4] / 4, t = alt[i * 4 + 1]; tipoA[i] = t;
      topoA[i] = t === 3 || t === 4 ? AGUA : t === 2 ? 0 : hh;
      deckA[i] = t === 5 ? hh : 0;
      corTopo[i] = t === 2 ? GRAMA : t === 3 || t === 4 ? (cor[i * 4] === 150 && cor[i * 4 + 1] === 190 ? [236, 246, 255] : t === 3 ? MAR : LAGOA)   // água lisa (sem as listras do 2D), só a espuma da praia
        : diaCor(cor[i * 4], cor[i * 4 + 1], cor[i * 4 + 2]);
    }
    const casasB = [];
    for (const [bx, by, nv] of casasL || []) {
      const x0 = Math.round(bx) - 4, z0 = Math.round(by) - 3, ic = (z0 + 3) * W + x0 + 4;
      if (x0 < 0 || z0 < 0 || x0 + 8 > W || z0 + 7 > H || tipoA[ic] !== 6) continue;
      const telha = [[204, 62, 46], [186, 54, 40], [212, 92, 54], [204, 62, 46], [70, 102, 170], [196, 70, 52]][(x0 * 7 + z0 * 13) % 6];   // telhados vivos como no vídeo
      for (let z = z0 - 1; z < z0 + 8; z++) for (let x = x0 - 1; x < x0 + 9; x++) { const i = z * W + x; if (tipoA[i] !== 6) continue; topoA[i] = 0; tipoA[i] = 0; corTopo[i] = [150, 150, 152]; }   // o lote inteiro (10 x 9)
      if (!(nv >= 2)) casasB.push([x0 - 0.4, z0 - 0.4, x0 + 8.4, z0 + 7.2, telha]);
    }
    // árvores: cada mancha de copa vira árvores de cubos
    const arvB = [], visto = new Uint8Array(N);
    for (const [tx, tz, ts] of troncos) arvB.push([tx, tz, ts || 7]);
    for (let i = 0; i < N; i++) { if (tipoA[i] !== 2 || visto[i]) continue;
      const fila = [i], cel = []; visto[i] = 1;
      while (fila.length) { const j = fila.pop(); cel.push(j); const x = j % W, z = (j / W) | 0;
        for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const xx = x + dx, zz = z + dz, k = zz * W + xx;
          if (xx >= 0 && zz >= 0 && xx < W && zz < H && !visto[k] && tipoA[k] === 2) { visto[k] = 1; fila.push(k); } } }
      let mx = 0, mz = 0, x0 = W, x1 = 0, z0 = H, z1 = 0;
      for (const j of cel) { const x = j % W, z = (j / W) | 0; mx += x; mz += z; x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
      mx = mx / cel.length + 0.5; mz = mz / cel.length + 0.5;
      const bw = x1 - x0 + 1, bh = z1 - z0 + 1;
      if (cel.length < 70) { if (!arvB.some(a => Math.hypot(a[0] - mx, a[1] - mz) < 4)) arvB.push([mx, mz, Math.max(4, Math.min(9, Math.min(bw, bh) + 1))]); continue; }
      for (let z = z0 + 3; z <= z1 - 2; z += 7) for (let x = x0 + 3 + ((z / 7 | 0) % 2) * 3; x <= x1 - 2; x += 7) {
        if (tipoA[z * W + x] !== 2 || arvB.some(a => Math.hypot(a[0] - x, a[1] - z) < 5)) continue; arvB.push([x + 0.5, z + 0.5, 6.5]); }
    }
    const T = (x, z) => x < 0 || z < 0 || x >= W || z >= H ? AGUA : topoA[z * W + x];
    const PAREDE_CASA = [232, 220, 198], LUZ_J = [255, 216, 120], VIDRO = [150, 205, 240], MATA = [34, 88, 48];
    const corParede = (i) => { const t = tipoA[i], c = corTopo[i];
      return t === 6 ? PAREDE_CASA : t === 1 ? mistura(c, [240, 236, 228], 0.25) : t === 7 ? MATA : t === 5 ? escurece(c, 0.75) : escurece(c, 0.8); };
    pedacos = [];
    for (let z0 = 0; z0 < H; z0 += PEDACO) {
      const g = new Geo(65536);
      for (let z = z0; z < Math.min(H, z0 + PEDACO); z++) {
        // topo: junta quadradinhos iguais lado a lado (fica bem mais leve)
        let x = 0;
        while (x < W) {
          const i = z * W + x, tp = topoA[i], c = corTopo[i], ag = tipoA[i] === 3 || tipoA[i] === 4;
          let x2 = x + 1;
          while (x2 < W) { const j = z * W + x2; if (topoA[j] !== tp || corTopo[j][0] !== c[0] || corTopo[j][1] !== c[1] || corTopo[j][2] !== c[2]) break; x2++; }
          quad(g, [x, tp, z], [x2, tp, z], [x2, tp, z + 1], [x, tp, z + 1], c, ag ? 1 : luz(0, 1, 0), ag ? 0 : 255);
          if (tp >= 1.5) quad(g, [x, 0.02, z], [x2, 0.02, z], [x2, 0.02, z + 1], [x, 0.02, z + 1], escurece(corParede(i), 0.5), 1);   // chão por dentro (aparece no furo em volta do boneco)
          x = x2;
        }
        for (let x = 0; x < W; x++) {
          const i = z * W + x, tp = topoA[i], t = tipoA[i];
          // paredes (onde o vizinho é mais baixo)
          for (const [dx, dz, nx, nz] of [[1, 0, 1, 0], [-1, 0, -1, 0], [0, 1, 0, 1], [0, -1, 0, -1]]) {
            const tv = T(x + dx, z + dz); if (tv >= tp) continue;
            const pc = corParede(i), k = luz(nx, 0, nz);
            let a, b; if (dx === 1) { a = [x + 1, z]; b = [x + 1, z + 1]; } else if (dx === -1) { a = [x, z + 1]; b = [x, z]; } else if (dz === 1) { a = [x + 1, z + 1]; b = [x, z + 1]; } else { a = [x, z]; b = [x + 1, z]; }
            quad(g, [a[0], tv, a[1]], [b[0], tv, b[1]], [b[0], tp, b[1]], [a[0], tp, a[1]], pc, k);
            // janelas nas paredes dos prédios e casas
            if ((t === 1 || t === 6) && tp >= 4 && tv < 1) {
              const ao = dz !== 0 ? x : z;
              if (ao % 3 !== 1) continue;
              const ox = nx * 0.04, oz = nz * 0.04;
              for (let yy = 1.6; yy + 1.2 < tp - 0.5; yy += 3) {
                const cj = t === 6 || ((x * 7 + z * 13 + yy * 3) | 0) % 3 ? LUZ_J : VIDRO;
                quad(g, [a[0] + ox, yy, a[1] + oz], [b[0] + ox, yy, b[1] + oz], [b[0] + ox, yy + 1.2, b[1] + oz], [a[0] + ox, yy + 1.2, a[1] + oz], cj, 0.95);
              }
            }
          }
          // copa das árvores (flutua em cima do tronco)
          if (false) {
            const hc = alturaCopa[i], cc = diaCor(cor[i * 4], cor[i * 4 + 1], cor[i * 4 + 2]);
            quad(g, [x, hc, z], [x + 1, hc, z], [x + 1, hc, z + 1], [x, hc, z + 1], cc, luz(0, 1, 0));
            quad(g, [x, COPA, z], [x + 1, COPA, z], [x + 1, COPA, z + 1], [x, COPA, z + 1], cc, 0.45);
            for (const [dx, dz, nx, nz] of [[1, 0, 1, 0], [-1, 0, -1, 0], [0, 1, 0, 1], [0, -1, 0, -1]]) {
              const xx = x + dx, zz = z + dz, j = zz * W + xx, dentro = xx >= 0 && zz >= 0 && xx < W && zz < H;
              const hv = dentro && tipoA[j] === 2 ? alturaCopa[j] : COPA; if (hv >= hc) continue;
              const lo = Math.max(COPA, hv);
              let a, b; if (dx === 1) { a = [x + 1, z]; b = [x + 1, z + 1]; } else if (dx === -1) { a = [x, z + 1]; b = [x, z]; } else if (dz === 1) { a = [x + 1, z + 1]; b = [x, z + 1]; } else { a = [x, z]; b = [x + 1, z]; }
              quad(g, [a[0], lo, a[1]], [b[0], lo, b[1]], [b[0], hc, b[1]], [a[0], hc, a[1]], escurece(cc, 0.85), luz(nx, 0, nz));
            }
          }
        }
      }
      for (const [tx, tz, ts] of arvB) if (tz >= z0 && tz < z0 + PEDACO) arvoreBloco(g, tx, tz, ts, tx * 7 + tz);
      for (const [a, b, c, d, te] of casasB) if (b >= z0 && b < z0 + PEDACO) casaBloco(g, a, b, c, d, 1, te);
      subir(g, false); g.p = g.c = null;            // já está na placa de vídeo
      pedacos.push({ g, z0, z1: z0 + PEDACO });
    }
    mar = new Geo(64);
    quad(mar, [-700, AGUA - 0.05, -700], [W + 700, AGUA - 0.05, -700], [W + 700, AGUA - 0.05, H + 700], [-700, AGUA - 0.05, H + 700], [46, 128, 206], 1, 0);
    subir(mar, false);
  }

  // ---------- salas por dentro (montadas a partir das mesmas medidas do 2D) ----------
  const salasProntas = new WeakMap();
  function montarSala(d) {
    if (salasProntas.has(d)) return salasProntas.get(d);
    const g = new Geo(16384), P = d.parede, w = d.w, h = d.h, solidos = [];
    const chao = d.chao.map(rgb), cor = rgb(d.cor), faixa = rgb(d.faixa);
    for (let y = P; y < h; y += 2) for (let x = 0; x < w; x += 2) {
      const c = chao[Math.floor((x + y) / 2) % 2] || chao[0], y2 = Math.min(h, y + 2), x2 = Math.min(w, x + 2);
      quad(g, [x, 0, y], [x2, 0, y], [x2, 0, y2], [x, 0, y2], c, luz(0, 1, 0));
    }
    caixa(g, -0.8, -1.5, P - 0.8, w + 0.8, -0.03, h + 0.8, escurece(cor, 0.45));                     // base
    caixa(g, -0.8, 0, P - 0.8, w + 0.8, P, P, cor);                                             // parede do fundo
    caixa(g, 0, 0, P, w, 1, P + 0.06, faixa);                                                   // rodapé
    caixa(g, -0.8, 0, P, 0, 4, h + 0.8, escurece(cor, 0.85)); caixa(g, w, 0, P, w + 0.8, 4, h + 0.8, escurece(cor, 0.85));   // paredes dos lados
    caixa(g, 0, 0, h, w / 2 - 4, 0.8, h + 0.8, escurece(cor, 0.85)); caixa(g, w / 2 + 4, 0, h, w, 0.8, h + 0.8, escurece(cor, 0.85)); // frente baixa
    caixa(g, w / 2 - 4, 0, h - 1, w / 2 + 4, 0.06, h + 0.4, [58, 42, 30]);                      // tapetinho da porta
    const naParede = [];
    const topoEm = (x0, y0, x1, y1) => { let t = 0; for (const s of solidos) if (x0 < s.x1 && x1 > s.x0 && y0 < s.y1 && y1 > s.y0) t = Math.max(t, s.t); return t; };
    for (const m of d.moveis) {
      const x0 = m.x, x1 = m.x + m.w; let y0 = m.y, y1 = m.y + m.h;
      if (y0 < P) {                                       // parte que fica na parede do fundo (o 2D desenha a parede "de frente")
        const ya = Math.min(y1, P), camada = naParede.filter(o => x0 < o.x1 && x1 > o.x0 && y0 < o.y1 && ya > o.y0).length;
        const z = P + 0.06 + camada * 0.07;
        caixa(g, x0, P - ya, P - 0.1, x1, P - y0, z + 0.25, m.c);
        naParede.push({ x0, x1, y0, y1: ya });
        if (y1 <= P) continue;
        y0 = P;
      }
      if (m.cerca) {                                      // cerquinha de madeira: postes e duas tábuas
        const deitada = x1 - x0 >= y1 - y0, cm = [176, 128, 78], ce = [140, 98, 58];
        if (deitada) { const zc = (y0 + y1) / 2; for (let a = x0; a <= x1 + 0.01; a += 2) caixa(g, Math.min(a, x1 - 0.5), 0, zc - 0.3, Math.min(a, x1 - 0.5) + 0.5, 1.9, zc + 0.3, ce);
          caixa(g, x0, 0.6, zc - 0.15, x1, 0.95, zc + 0.15, cm); caixa(g, x0, 1.3, zc - 0.15, x1, 1.65, zc + 0.15, cm); }
        else { const xc = (x0 + x1) / 2; for (let b = y0; b <= y1 + 0.01; b += 2) caixa(g, xc - 0.3, 0, Math.min(b, y1 - 0.5), xc + 0.3, 1.9, Math.min(b, y1 - 0.5) + 0.5, ce);
          caixa(g, xc - 0.15, 0.6, y0, xc + 0.15, 0.95, y1, cm); caixa(g, xc - 0.15, 1.3, y0, xc + 0.15, 1.65, y1, cm); }
        continue;
      }
      const area = (x1 - x0) * (y1 - y0);
      let base = 0, alt;
      if (m.s) alt = m.a || (area <= 3 ? P : 2.5);       // pilares finos vão até o teto
      else { base = topoEm(x0, y0, x1, y1); alt = m.a || (base > 0 ? 0.08 : area <= 6 ? 1.2 : 0.08); }
      caixa(g, x0, base, y0, x1, base + alt, y1, m.c);
      if (m.s || base > 0 || alt > 0.5) solidos.push({ x0, x1, y0, y1, t: base + alt });
    }
    subir(g, false);
    const s = { g, topoEm, P, w, h };
    salasProntas.set(d, s);
    return s;
  }

  // ---------- câmera ----------
  const cam = { yaw: 0, yawAlvo: 0, pitch: 0.72, zoom: 1, alvo: [0, 0, 0], ok: false, emSala: null };
  let VP = null, INV = null, olho = [0, 0, 0], larg = 1, alt_ = 1, dpr = 1, tempo = 0;
  function tamanho(w, h) { larg = w; alt_ = h; dpr = Math.min(window.devicePixelRatio || 1, 1.25); if (!cv) return; cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
  function proj(x, y, z) {
    if (!VP) return null; const m = VP;
    const cx = m[0] * x + m[4] * y + m[8] * z + m[12], cy = m[1] * x + m[5] * y + m[9] * z + m[13], cw = m[3] * x + m[7] * y + m[11] * z + m[15];
    if (cw <= 0.1) return null;
    return { x: (cx / cw * 0.5 + 0.5) * larg, y: (1 - (cy / cw * 0.5 + 0.5)) * alt_ };
  }
  function tocar(sx, sy, planoY) {          // ponto da tela -> ponto no chão (x, z)
    if (!INV) return null;
    const nx = sx / larg * 2 - 1, ny = 1 - sy / alt_ * 2, m = INV;
    const un = (z) => { const x = m[0] * nx + m[4] * ny + m[8] * z + m[12], y = m[1] * nx + m[5] * ny + m[9] * z + m[13], zz = m[2] * nx + m[6] * ny + m[10] * z + m[14], w = m[3] * nx + m[7] * ny + m[11] * z + m[15]; return [x / w, y / w, zz / w]; };
    const a = un(-1), b = un(1), py = planoY || 0;
    if (Math.abs(b[1] - a[1]) < 1e-6) return null;
    const t = (py - a[1]) / (b[1] - a[1]); if (t < 0) return null;
    return { x: a[0] + (b[0] - a[0]) * t, z: a[2] + (b[2] - a[2]) * t };
  }

  // ---------- coisas que mudam a cada quadro ----------
  const dyn = new Geo(32768), eu = new Geo(4096), sombras = new Geo(2048);
  const brilho = new Geo(8192), casasD = new Geo(16384);   // casasD: sobrados e prédios dos moradores (com textura)           // luzes, feixes e poeirinha (transparentes, somados à cena)
  let fila = [];                            // objetos de bloquinhos (emojis que viraram 3D)
  function comecar() { dyn.n = 0; eu.n = 0; sombras.n = 0; brilho.n = 0; casasD.n = 0; fila = []; }
  function luzCaixa(x0, y0, z0, x1, y1, z1, cor, al) { caixa(brilho, x0, y0, z0, x1, y1, z1, cor, Math.max(3, al | 0)); }
  // poça de luz redonda no chão: forte no meio e sumindo na borda
  function poca(x, z, r, cor, al, y) { cor = rgb(cor); const yy = (y || 0) + 0.05, n = 14;
    for (let k = 0; k < n; k++) { const a = k / n * 6.2832, b = (k + 1) / n * 6.2832;
      brilho.v(x, yy, z, cor[0], cor[1], cor[2], al); brilho.v(x + Math.cos(a) * r, yy, z + Math.sin(a) * r, cor[0], cor[1], cor[2], 3); brilho.v(x + Math.cos(b) * r, yy, z + Math.sin(b) * r, cor[0], cor[1], cor[2], 3); } }
  // feixe de luz: do ponto (ax, ay, az) até um círculo no chão em (bx, bz)
  function feixe(ax, ay, az, bx, bz, r, cor, al, y) { cor = rgb(cor); const n = 10, r0 = r * 0.18, yb = (y || 0) + 0.05, a2 = Math.max(3, al * 0.35);
    for (let k = 0; k < n; k++) { const a = k / n * 6.2832, b = (k + 1) / n * 6.2832, ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b);
      const p1 = [ax + ca * r0, ay, az + sa * r0], p2 = [ax + cb * r0, ay, az + sb * r0], p3 = [bx + cb * r, yb, bz + sb * r], p4 = [bx + ca * r, yb, bz + sa * r];
      for (const [q, A] of [[p1, al], [p2, al], [p3, a2], [p1, al], [p3, a2], [p4, a2]]) brilho.v(q[0], q[1], q[2], cor[0], cor[1], cor[2], A); }
    poca(bx, bz, r * 1.1, cor, al * 1.4, y); }
  // emoji -> objeto de bloquinhos com volume (desenha o emoji pequeno e transforma cada pontinho em bloco)
  const modelos = new Map();
  function modeloEmoji(e) {
    if (modelos.has(e)) return modelos.get(e);
    const N = 16, cv2 = document.createElement("canvas"); cv2.width = cv2.height = N;
    const x = cv2.getContext("2d", { willReadFrequently: true });
    x.textAlign = "center"; x.textBaseline = "middle"; x.font = `${N - 2}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`;
    x.fillText(e, N / 2, N / 2 + 1);
    const d = x.getImageData(0, 0, N, N).data, on = (i, j) => i >= 0 && j >= 0 && i < N && j < N && d[(j * N + i) * 4 + 3] > 110;
    let x0 = N, x1 = -1, y0 = N, y1 = -1;
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) if (on(i, j)) { x0 = Math.min(x0, i); x1 = Math.max(x1, i); y0 = Math.min(y0, j); y1 = Math.max(y1, j); }
    if (y1 < 0) { modelos.set(e, null); return null; }
    const g = new Geo(8192), cx = (x0 + x1 + 1) / 2;
    const prof = (i, j) => { let k = 1; while (k < 4 && on(i + k, j) && on(i - k, j) && on(i, j + k) && on(i, j - k)) k++; return k; };   // mais grosso no meio, fino na borda
    const q = (i, j) => { const p = (j * N + i) * 4; return (d[p] >> 4) * 256 + (d[p + 1] >> 4) * 16 + (d[p + 2] >> 4); };
    for (let j = y0; j <= y1; j++) { let i = x0;
      while (i <= x1) { if (!on(i, j)) { i++; continue; }
        const k = prof(i, j), c = q(i, j), p = (j * N + i) * 4; let i2 = i + 1;
        while (i2 <= x1 && on(i2, j) && q(i2, j) === c && prof(i2, j) === k) i2++;
        const yy = y1 - j, zz = 0.35 + k * 0.4;
        caixa(g, i - cx, yy, -zz, i2 - cx, yy + 1, zz, [d[p], d[p + 1], d[p + 2]]);
        i = i2; } }
    subir(g, false); g.p = g.c = null;
    const m = { g, h: y1 - y0 + 1 }; modelos.set(e, m); return m;
  }
  function objeto(e, x, y, z, tam, ang) { const m = modeloEmoji(e); if (m) fila.push({ m, x, y, z, s: tam / 14, ang: ang || 0 }); }
  function sombra(x, y, z, r) { const c = [0, 0, 0], yy = y + 0.04;
    quad(sombras, [x - r, yy, z - r * 0.7], [x + r, yy, z - r * 0.7], [x + r, yy, z + r * 0.7], [x - r, yy, z + r * 0.7], c, 1, 70); }

  // boneco em blocos, a partir do mesmo desenho 5 x 9 do 2D
  // o = { pele, cab, roupa, calca, ps (passo), an (andando), ac (acessório), tt (cor da tatuagem), sem: true = sem pernas (sentado/barco) }
  function boneco(x, y, z, ang, o, souEu) {
    const g = souEu ? eu : dyn, B = (x0, y0, z0, x1, y1, z1, c) => caixaR(g, x, y, z, ang, x0 * U, y0 * U, z0 * U, x1 * U, y1 * U, z1 * U, c);
    const bal = o.an ? Math.sin(o.ps * Math.PI / 1.0) * 0.9 : 0;          // balanço de braços e pernas
    if (!o.sem) {
      B(-1.5, 2, -0.9, 1.5, 3, 0.9, o.calca);                                      // quadril
      B(-1.5, 1, -0.6 + bal, -0.5, 2, 0.6 + bal, o.calca); B(0.5, 1, -0.6 - bal, 1.5, 2, 0.6 - bal, o.calca);   // pernas
      B(-1.5, 0, -0.7 + bal, -0.5, 1, 0.8 + bal, "#1e1414"); B(0.5, 0, -0.7 - bal, 1.5, 1, 0.8 - bal, "#1e1414");  // sapatos
    } else B(-1.5, 2, -0.9, 1.5, 3, 1.6, o.calca);                                 // sentado: coxas para a frente
    B(-1.5, 3, -0.9, 1.5, 6, 0.9, o.roupa);                                         // tronco
    B(-2.5, 4, -0.5 - bal, -1.5, 6, 0.5 - bal, o.roupa); B(1.5, 4, -0.5 + bal, 2.5, 6, 0.5 + bal, o.roupa);   // mangas
    B(-2.5, 3, -0.5 - bal, -1.5, 4, 0.5 - bal, o.pele); B(1.5, 3, -0.5 + bal, 2.5, 4, 0.5 + bal, o.pele);     // mãos
    if (o.tt) B(2.5, 4.4, -0.3 + bal, 2.56, 5.1, 0.3 + bal, o.tt);                  // tatuagem no braço
    B(-1.5, 6, -1.5, 1.5, 8, 1.5, o.pele);                                          // cabeça
    B(-1.5, 8, -1.5, 1.5, 9, 1.5, o.cab);                                           // cabelo
    B(-1.55, 6.6, -1.55, 1.55, 8, -0.6, o.cab);                                     // cabelo atrás
    B(-0.9, 6.9, 1.5, -0.35, 7.5, 1.56, "#141418"); B(0.35, 6.9, 1.5, 0.9, 7.5, 1.56, "#141418");   // olhos
    const ac = o.ac;
    if (ac === "🧢") { B(-1.6, 8, -1.6, 1.6, 9.2, 1.6, "#d83030"); B(-1.2, 8, 1.6, 1.2, 8.35, 2.6, "#d83030"); }
    else if (ac === "🕶️") B(-1.4, 6.8, 1.5, 1.4, 7.6, 1.66, "#141418");
    else if (ac === "👒") { B(-2.6, 8.7, -2.6, 2.6, 9.1, 2.6, "#e8c878"); B(-1.5, 9.1, -1.5, 1.5, 10, 1.5, "#e8c878"); B(-1.55, 9.1, -1.55, 1.55, 9.45, 1.55, "#d84a8a"); }
    else if (ac === "🎧") { B(-1.9, 6.5, -0.5, -1.5, 7.7, 0.5, "#30303c"); B(1.5, 6.5, -0.5, 1.9, 7.7, 0.5, "#30303c"); B(-1.7, 9, -0.3, 1.7, 9.4, 0.3, "#30303c"); }
    else if (ac === "👑") { B(-1.5, 9, -1.5, 1.5, 9.6, 1.5, "#f0c030"); for (const [a, b] of [[-1.5, -1.5], [1, -1.5], [-1.5, 1], [1, 1]]) B(a, 9.6, b, a + 0.5, 10.4, b + 0.5, "#f0c030"); B(-0.3, 9.1, 1.5, 0.3, 9.6, 1.6, "#e84040"); }
    if (!o.sem) sombra(x, y, z, 1.6);
  }
  function barco(x, y, z, ang, t) {
    const b = Math.sin(t * 3) * 0.25, B = (x0, y0, z0, x1, y1, z1, c) => caixaR(dyn, x, y + b, z, ang, x0, y0, z0, x1, y1, z1, c);
    B(-1.8, -0.4, -4, 1.8, 0.9, 4, "#8c5a32"); B(-1.3, 0.5, -3.4, 1.3, 0.95, 3.4, "#5a3a1e"); B(-1.0, -0.4, 4, 1.0, 0.9, 5, "#8c5a32");   // casco e proa
    B(-0.2, 0.9, -0.4, 0.2, 8, 0, "#6e4a2a");                                        // mastro
    for (let k = 0; k < 6; k++) B(-0.06, 2 + k, 0.1, 0.06, 3 + k, 0.1 + (6 - k) * 0.55, "#eef0ff");   // vela
    return b;
  }
  const VEIC = { 1.3: ["#2a8a4a", "bici"], 1.6: ["#d83c3c", "moto"], 1.8: ["#3a7ac8", "carro"], 2.2: ["#e83030", "esporte"] };
  function veiculo(mult, x, y, z, ang, souEu) {          // souEu: vai junto com o boneco (não é cortado pelo furo)
    const g = souEu ? eu : dyn, v = VEIC[mult] || VEIC[1.3], B = (x0, y0, z0, x1, y1, z1, c) => caixaR(g, x, y, z, ang, x0, y0, z0, x1, y1, z1, c);
    const roda = (zz, r) => B(-0.35, 0, zz - r, 0.35, r * 2, zz + r, "#18181c");
    if (v[1] === "bici" || v[1] === "moto") {
      roda(-2, v[1] === "moto" ? 0.8 : 0.7); roda(2, v[1] === "moto" ? 0.8 : 0.7);
      B(-0.2, 0.9, -2, 0.2, 1.4, 2, v[0]); if (v[1] === "moto") B(-0.6, 1.1, -1.4, 0.6, 2.0, 0.8, v[0]);
      B(-0.15, 1.2, 1.8, 0.15, 3.2, 2.1, "#888898"); B(-1.0, 3.0, 1.8, 1.0, 3.25, 2.1, "#888898");   // guidão
      return v[1] === "moto" ? 1.2 : 1.1;
    }
    const alto = v[1] === "carro" ? 1.9 : 1.4;
    for (const [a, b] of [[-1.9, -2.6], [1.9, -2.6], [-1.9, 2.6], [1.9, 2.6]]) B(a - 0.4, 0, b - 0.8, a + 0.4, 1.6, b + 0.8, "#18181c");
    B(-2, 0.6, -3.8, 2, alto, 3.8, v[0]); B(-2, alto, -3.8, 2, alto + 0.5, -2.2, v[0]); B(-2, alto, 2.6, 2, alto + 0.4, 3.8, v[0]);
    B(-1.8, alto, 1.9, 1.8, alto + 1.4, 2.1, "#bfe6ff");                              // para-brisa
    B(-1.6, 0.9, 3.8, -0.9, 1.4, 3.9, "#fff6c0"); B(0.9, 0.9, 3.8, 1.6, 1.4, 3.9, "#fff6c0");   // faróis
    return alto - 1.5;
  }
  // bichinho / pombo: o desenho de lado do 2D vira blocos com profundidade
  function sprite(px, cores, x, y, z, s, lado, prof, pernaAlt) {
    const w = px[0].length, h = px.length;
    for (let r = 0; r < h; r++) for (let q = 0; q < w; q++) {
      const ch = px[r][q]; if (ch === ".") continue;
      if (ch === "l" && pernaAlt && q % 2 === 0) continue;
      const c = cores[ch] || cores["#"], qq = lado > 0 ? q : w - 1 - q, xa = x + (qq - w / 2) * s, ya = y + (h - 1 - r) * s;
      const pz = ch === "o" || ch === "b" ? prof * 0.5 + 0.05 : prof * 0.5;
      caixa(dyn, xa, ya, z - pz, xa + s, ya + s, z + pz, c);
    }
    sombra(x, y, z, w * s * 0.45);
  }

  // ---------- desenhar o quadro ----------
  function render(o) {           // o = { alvo: [x,y,z], sala: def|null, t, mostrarEu }
    tempo = o.t;
    const emSala = o.sala || null;
    let s = null;
    if (emSala) s = montarSala(emSala);
    if (cam.emSala !== emSala) {
      if (emSala && !cam.emSala) cam.yawIlha = cam.yawAlvo;
      if (emSala) { cam.yaw = cam.yawAlvo = 0; cam.zoomIlha = cam.zoomIlha || cam.zoom; }
      else if (cam.yawIlha !== undefined) cam.yaw = cam.yawAlvo = cam.yawIlha;
      cam.emSala = emSala; cam.ok = false; }
    if (s && o.seguir && o.atras !== undefined) {     // sala: a câmera vai para trás do boneco enquanto ele anda
      let d = o.atras + Math.PI - cam.yawAlvo; d = Math.atan2(Math.sin(d), Math.cos(d)); cam.yawAlvo += d * 0.035; }
    // câmera
    cam.yaw += (cam.yawAlvo - cam.yaw) * 0.15;
    const alvo = o.alvo;
    if (!cam.ok) { cam.alvo = alvo.slice(); cam.ok = true; }
    else for (let k = 0; k < 3; k++) cam.alvo[k] += (alvo[k] - cam.alvo[k]) * 0.12;
    const asp = larg / alt_, fov = 0.9;
    let dist, pitch;
    let ch;
    if (s) {             // sala: câmera de perto, atrás do boneco (sem sair pela parede do fundo nem pelos lados)
      dist = 42 * cam.zoom; pitch = 0.55; ch = Math.cos(pitch) * dist;
      const sy = Math.sin(cam.yaw), cy = Math.cos(cam.yaw), A = cam.alvo;
      if (cy < -0.01) ch = Math.min(ch, (A[2] - (s.P + 1.5)) / -cy);
      if (sy > 0.01) ch = Math.min(ch, (s.w - 1.5 - A[0]) / sy); else if (sy < -0.01) ch = Math.min(ch, (A[0] - 1.5) / -sy);
      ch = Math.max(2.5, ch);
    } else { dist = 46 * cam.zoom; pitch = cam.pitch; ch = Math.cos(pitch) * dist; }
    olho = [cam.alvo[0] + Math.sin(cam.yaw) * ch, cam.alvo[1] + Math.sin(pitch) * dist, cam.alvo[2] + Math.cos(cam.yaw) * ch];
    VP = mult(persp(fov, asp, 0.5, 900), olhar(olho, cam.alvo)); INV = inverter(VP);
    gl.viewport(0, 0, cv.width, cv.height);
    const ceu = s ? (o.clima && o.clima.ceu) || [0.043, 0.051, 0.11] : [0.62, 0.83, 0.98], tn = s && o.clima && o.clima.tinta || [1, 1, 1];
    gl.clearColor(ceu[0], ceu[1], ceu[2], 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.useProgram(prog);
    gl.uniformMatrix4fv(U_.m, false, new Float32Array(VP)); gl.uniform1f(U_.t, tempo); gl.uniform3fv(U_.olho, olho);
    gl.uniform2f(U_.nev, s ? 1e5 : 110 + dist, s ? 1e5 + 1 : 260 + dist * 1.5); gl.uniform3fv(U_.ceu, ceu); gl.uniform3fv(U_.tinta, tn);
    gl.uniform4f(U_.fixa, 0, 0, 0, 0); gl.uniform1f(U_.alfa, 1);
    gl.uniform4f(U_.furo, 0, 0, 0, 0);
    if (o.eu) {                                        // furo em volta do boneco (na ilha e nas salas)
      const m = VP, [x, y, z] = o.eu, cl = (yy) => [m[0] * x + m[4] * yy + m[8] * z + m[12], m[1] * x + m[5] * yy + m[9] * z + m[13], m[3] * x + m[7] * yy + m[11] * z + m[15]];
      const pe = cl(y), ca = cl(y + 6), cy = (pe[1] / pe[2] + ca[1] / ca[2]) / 2, alto = Math.abs(ca[1] / ca[2] - pe[1] / pe[2]);
      gl.uniform4f(U_.furo, (pe[0] / pe[2] + ca[0] / ca[2]) / 2, cy, pe[2] - 1.5, Math.max(0.12, alto * 1.35));
      gl.uniform2f(U_.furo2, asp, y + 0.35);
    }
    gl.disable(gl.BLEND); gl.depthMask(true); gl.depthFunc(gl.LESS);
    gl.uniform1f(U_.tex, 1);
    if (s) desenhar(s.g);
    else {
      desenhar(mar);
      const lim = 140 + dist * 2.2;
      for (const p of pedacos) if (p.z1 > cam.alvo[2] - lim && p.z0 < cam.alvo[2] + lim) desenhar(p.g);
    }
    subir(casasD, true); desenhar(casasD);
    gl.uniform1f(U_.tex, 0);
    subir(dyn, true); desenhar(dyn);
    for (const f of fila) {                            // objetos de bloquinhos: cada um com sua posição, giro e tamanho
      const c = Math.cos(f.ang) * f.s, n = Math.sin(f.ang) * f.s;
      gl.uniformMatrix4fv(U_.m, false, new Float32Array(mult(VP, [c, 0, -n, 0, 0, f.s, 0, 0, n, 0, c, 0, f.x, f.y, f.z, 1]))); desenhar(f.m.g); }
    gl.uniformMatrix4fv(U_.m, false, new Float32Array(VP));
    subir(eu, true);
    gl.uniform4f(U_.furo, 0, 0, 0, 0);                 // o próprio boneco nunca é cortado
    gl.enable(gl.BLEND); gl.depthMask(false);
    if (o.mostrarEu !== false && eu.n) {                // boneco aparece em dourado quando fica atrás dos prédios
      gl.depthFunc(gl.GREATER); gl.uniform4f(U_.fixa, 1, 0.8, 0.31, 1); gl.uniform1f(U_.alfa, 0.55); desenhar(eu);
      gl.depthFunc(gl.LESS); gl.uniform4f(U_.fixa, 0, 0, 0, 0); gl.uniform1f(U_.alfa, 1);
    }
    subir(sombras, true); desenhar(sombras);
    if (brilho.n) { gl.blendFunc(gl.SRC_ALPHA, gl.ONE); gl.uniform3f(U_.tinta, 1, 1, 1); subir(brilho, true); desenhar(brilho); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); }
    gl.depthMask(true); gl.disable(gl.BLEND);
    desenhar(eu);
  }

  // altura do chão onde dá para andar (ponte e trapiche são mais altos)
  function chao(x, z) { x |= 0; z |= 0; if (!deckA || x < 0 || z < 0 || x >= W || z >= H) return 0; return deckA[z * W + x]; }
  function aguaEm() { return AGUA; }
  // pontos do mar com água em volta (raio r) para os bichos do mar
  function pontosMar(r) { const out = [], mar_ = (x, z) => x < 0 || z < 0 || x >= W || z >= H || tipoA[z * W + x] === 3;
    for (let z = 6; z < H - 6; z += 6) for (let x = 6; x < W - 6; x += 6) { if (!mar_(x, z)) continue; let ok = true;
      for (let k = 0; k < 16 && ok; k++) { const a = k / 16 * 6.2832; for (const f of [0.5, 1]) if (!mar_(Math.round(x + Math.cos(a) * r * f), Math.round(z + Math.sin(a) * r * f))) ok = false; }
      if (ok) out.push([x, z]); }
    return out; }
  return {
    iniciar(canvas) { try { return iniciarGL(canvas); } catch (e) { console.warn("3D indisponível", e); return false; } },
    casa: (x0, z0, x1, z1, andares, telha) => casaBloco(casasD, x0, z0, x1, z1, andares, telha),
    predio: (x0, z0, x1, z1, h) => predioBloco(casasD, x0, z0, x1, z1, h),
    montarIlha, tamanho, proj, tocar, comecar, boneco, barco, veiculo, sprite, render, chao, aguaEm, pontosMar, objeto, luzCaixa, poca, feixe,
    caixa: (x0, y0, z0, x1, y1, z1, c) => caixa(dyn, x0, y0, z0, x1, y1, z1, c),
    caixaR: (ox, oy, oz, ang, x0, y0, z0, x1, y1, z1, c) => caixaR(dyn, ox, oy, oz, ang, x0, y0, z0, x1, y1, z1, c),
    sombra, alturaSala: (d, x, z) => montarSala(d).topoEm(x - 0.3, z - 0.3, x + 0.3, z + 0.3),
    escala(x, y, z) { const a = proj(x, y, z), b = proj(x, y + 1, z); return a && b ? Math.abs(a.y - b.y) : 5; },
    girar(d) { cam.yawAlvo += d; }, zoom(f) { cam.zoom = Math.max(0.35, Math.min(2.4, cam.zoom * f)); },
    get yaw() { return cam.yaw; }, U,
  };
})();
