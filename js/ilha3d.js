"use strict";
// MODO 3D do passeio da @ilhapixel: a MESMA ilha do 2D, montada em blocos (WebGL puro, sem biblioteca).
// Aqui só tem DESENHO. Andar, pescar, trabalhar, entrar nas salas etc. continuam no passeio.js, iguais ao 2D.
// Coordenadas: X = x do mundo, Z = y do mundo (sul = +Z), Y = altura. 1 unidade = 1 pixel do mundo.
window.Ilha3D = (function () {
  const AGUA = -0.6;                                   // nível do mar
  const COPA = 3.2;                                    // altura onde começa a copa das árvores
  const U = 0.6;                                       // tamanho do "quadradinho" do boneco (igual ao 2D)
  const L = (v => { const l = Math.hypot(...v); return v.map(a => a / l); })([0.42, 0.78, 0.46]);   // direção do sol
  const luz = () => 1;                                  // a luz e a sombra agora são calculadas no shader (sol de verdade)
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
  // estilo novo (cartoon liso): cada tipo de chão vira UMA cor limpa
  const LIMPA = { "30,66,40": [128, 202, 98], "40,86,50": [128, 202, 98], "52,104,58": [128, 202, 98], "40,98,54": [118, 192, 92], "54,80,52": [118, 192, 92],
    "26,70,40": [104, 178, 84], "22,56,34": [104, 178, 84], "58,60,70": [96, 100, 112], "72,74,86": [96, 100, 112], "110,108,112": [232, 231, 226],
    "214,190,130": [246, 228, 178], "186,160,100": [238, 216, 166], "220,200,120": [250, 250, 250] };
  const corLimpa = (r, g, b) => LIMPA[r + "," + g + "," + b] || diaCor(r, g, b);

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
  function caixaR(g, ox, oy, oz, ang, x0, y0, z0, x1, y1, z1, cor, al) {
    cor = rgb(cor);
    const cs = Math.cos(ang), sn = Math.sin(ang);
    const P = (x, y, z) => [ox + x * cs + z * sn, oy + y, oz - x * sn + z * cs];
    const N = (x, z) => [x * cs + z * sn, -x * sn + z * cs];
    const a = P(x0, y0, z0), b = P(x1, y0, z0), c = P(x1, y0, z1), d = P(x0, y0, z1), e = P(x0, y1, z0), f = P(x1, y1, z0), h = P(x1, y1, z1), i = P(x0, y1, z1);
    let n;
    quad(g, e, f, h, i, cor, luz(0, 1, 0), al);
    n = N(0, 1); quad(g, d, c, h, i, cor, luz(n[0], 0, n[1]), al);
    n = N(0, -1); quad(g, a, b, f, e, cor, luz(n[0], 0, n[1]), al);
    n = N(1, 0); quad(g, b, c, h, f, cor, luz(n[0], 0, n[1]), al);
    n = N(-1, 0); quad(g, a, d, i, e, cor, luz(n[0], 0, n[1]), al);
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
  const VS = `attribute vec3 p; attribute vec4 c; uniform mat4 m; uniform mat4 mdl; uniform mat4 lm; uniform vec4 fixa;
    varying vec3 vc; varying float va; varying vec3 vt; varying float vy; varying vec3 vw; varying float vag; varying vec4 vs; varying float vem; varying float vpis;
    void main() { float ag = c.a < 0.01 ? 1.0 : 0.0; vem = c.a > 0.99 && c.a < 0.999 ? 1.0 : 0.0; vpis = abs(c.a - 0.99216) < 0.0015 ? 1.0 : 0.0;
      vec4 w = mdl * vec4(p, 1.0);
      gl_Position = m * w; vt = gl_Position.xyw; vy = w.y; vw = w.xyz; vag = ag; vs = lm * w;
      vc = fixa.a > 0.0 ? fixa.rgb : c.rgb;
      va = ag > 0.5 || vem > 0.5 ? 1.0 : c.a; }`;
  const FS = `#extension GL_OES_standard_derivatives : enable
    #ifdef GL_FRAGMENT_PRECISION_HIGH
    precision highp float;
    #else
    precision mediump float;
    #endif
    varying vec3 vc; varying float va; varying vec3 vt; varying float vy; varying vec3 vw; varying float vag; varying vec4 vs; varying float vem; varying float vpis;
    uniform vec2 dn;
    uniform vec3 ceu; uniform float alfa; uniform vec4 furo; uniform vec2 furo2; uniform float t; uniform vec3 olho; uniform vec2 nev; uniform vec3 tinta; uniform float tex;
    uniform sampler2D smap; uniform sampler2D prof; uniform vec2 profT; uniform float semLuz; uniform vec3 sol; uniform float stam;
    float unpack(vec4 c) { return dot(c, vec4(1.0, 1.0 / 255.0, 1.0 / 65025.0, 1.0 / 16581375.0)); }
    float sombraEm(vec3 sp, float bias) {
      if (sp.x < 0.0 || sp.y < 0.0 || sp.x > 1.0 || sp.y > 1.0 || sp.z > 1.0) return 1.0;
      float s = 0.0, o = 1.0 / stam;
      s += sp.z - bias > unpack(texture2D(smap, sp.xy + vec2(-o, -o))) ? 0.0 : 1.0;
      s += sp.z - bias > unpack(texture2D(smap, sp.xy + vec2(o, -o))) ? 0.0 : 1.0;
      s += sp.z - bias > unpack(texture2D(smap, sp.xy + vec2(-o, o))) ? 0.0 : 1.0;
      s += sp.z - bias > unpack(texture2D(smap, sp.xy + vec2(o, o))) ? 0.0 : 1.0;
      return s * 0.25; }
    void main() {
      if (furo.w > 0.0 && vy > furo2.y && vt.z < furo.z) {
        vec2 d = vt.xy / vt.z - furo.xy; d.x *= furo2.x; float r = length(d) / furo.w;
        if (r < 0.8) discard;
        if (r < 1.0 && mod(floor(gl_FragCoord.x) + floor(gl_FragCoord.y), 2.0) < 1.0) discard;   // borda pontilhada
      }
      vec3 col = vc;
      if (semLuz < 0.5) {
        vec3 n = normalize(cross(dFdx(vw), dFdy(vw)));
        vec3 ver = normalize(olho - vw);
        if (dot(n, ver) < 0.0) n = -n;
        float raso = 0.0, molh = 0.0;
        if (vag > 0.5) {                                   // mar: cor pela distância da areia (lisa), ondas, espuma de verdade e carneirinhos
          vec2 q = vw.xz; vec2 uv = q / max(profT, vec2(1.0));
          float fora = max(max(-q.x, q.x - profT.x), max(-q.y, q.y - profT.y));             // fora do mapa: continua o degradê até o fundo
          float d = profT.x < 1.0 ? 1.0 : min(1.0, texture2D(prof, clamp(uv, 0.0, 1.0)).r + max(0.0, fora) / 40.0);
          float wob = sin(q.x * 0.15 + q.y * 0.12 + t * 0.4) * 0.012 + sin(q.x * 0.41 - q.y * 0.33 - t * 0.7) * 0.006;
          d = max(0.0, d + wob * smoothstep(0.0, 0.2, d));
          raso = 1.0 - smoothstep(0.0, 0.35, d);
          col = mix(vec3(0.50, 0.93, 0.85), vec3(0.18, 0.74, 0.86), smoothstep(0.0, 0.1, d));
          col = mix(col, vec3(0.08, 0.47, 0.78), smoothstep(0.08, 0.38, d));
          col = mix(col, vec3(0.04, 0.27, 0.58), smoothstep(0.4, 1.0, d));
          float a1 = q.x * 0.21 + t * 1.1, a2 = q.y * 0.17 - t * 0.8, a3 = (q.x + q.y) * 0.11 + t * 0.6;
          float a4 = dot(q, vec2(0.8, -0.6)) * 0.55 + t * 2.1, a5 = dot(q, vec2(-0.3, 0.95)) * 0.9 - t * 2.7, a6 = dot(q, vec2(0.6, 0.8)) * 1.7 + t * 3.3;
          float fo = mix(1.0, 0.5, raso);
          n = normalize(vec3((cos(a1) * 0.12 + cos(a3) * 0.07 + cos(a4) * 0.06 + cos(a5) * 0.035 + cos(a6) * 0.02) * fo, 1.0,
                             (sin(a2) * 0.12 + cos(a3) * 0.07 + sin(a4) * 0.05 + sin(a5) * 0.035 + sin(a6) * 0.02) * fo));
          float pat = sin(q.x * 0.045 + t * 0.05) * sin(q.y * 0.05 - t * 0.04) + 0.5 * sin((q.x - q.y) * 0.09 + t * 0.1);
          col *= 1.0 + pat * 0.08 * smoothstep(0.2, 0.6, d);                             // manchas no fundo
          col = mix(col, col * 1.12 + 0.03, (0.5 + 0.5 * sin(a1) * cos(a2)) * 0.5);
          float c1 = sin(q.x * 1.3 + t * 1.7 + sin(q.y * 1.1 + t)) * sin(q.y * 1.4 - t * 1.3 + sin(q.x * 0.9 - t));
          col += vec3(0.85, 1.0, 1.0) * smoothstep(0.5, 0.95, c1) * 0.2 * raso;           // luz dançando no fundo do raso
          float onda = sin(d * 95.0 - t * 2.3 + sin(q.x * 0.13 + q.y * 0.1) * 2.0);        // ondas chegando na areia
          float faixa = smoothstep(0.82, 0.97, onda) * (1.0 - smoothstep(0.03, 0.15, d));
          float borda = 1.0 - smoothstep(0.006, 0.026 + 0.012 * sin(t * 1.4 + q.x * 0.3 + q.y * 0.21), d);   // espuma na beira, vai e volta
          float wc = sin(q.x * 0.9 + t * 1.3 + sin(q.y * 0.7)) * sin(q.y * 0.8 - t * 1.1 + sin(q.x * 0.5));
          float esp = max(borda, faixa * 0.85);
          esp = max(esp, smoothstep(0.92, 0.99, wc) * smoothstep(0.25, 0.6, d) * 0.7);     // carneirinhos no mar aberto
          col = mix(col, vec3(0.97, 0.99, 1.0), esp);
          if (esp > 0.5) n = vec3(0.0, 1.0, 0.0);
        } else if (profT.x > 0.5 && n.y > 0.9 && vw.y < 0.25) {   // areia: grãos, marcas do vento, areia molhada e brilhando perto da água
          vec2 q = vw.xz, uv = q / profT;
          if (uv.x > 0.0 && uv.y > 0.0 && uv.x < 1.0 && uv.y < 1.0) { float a = texture2D(prof, uv).a;
            if (a > 0.3) { float sa = smoothstep(0.3, 0.45, a), wet = smoothstep(0.8, 0.93, a + sin(t * 0.9 + q.y * 0.15) * 0.025);
              float gr = fract(sin(dot(floor(q * 7.0), vec2(12.9898, 78.233))) * 43758.5453), gr2 = fract(sin(dot(floor(q * 2.0), vec2(39.3, 11.7))) * 1758.5);
              float rip = sin(q.y * 2.4 + sin(q.x * 0.7) * 1.6 + sin(q.y * 0.27) * 2.2);
              vec3 sc = col * (0.94 + gr * 0.09 + gr2 * 0.04) * (1.0 - 0.06 * smoothstep(0.4, 1.0, rip) * (1.0 - wet));
              sc = mix(sc, sc * vec3(0.76, 0.69, 0.58), wet);
              col = mix(col, sc, sa); molh = wet * sa; } } }
        vec3 sp = vs.xyz / vs.w * 0.5 + 0.5;
        float dif = max(dot(n, sol), 0.0);
        float sh = dif > 0.0 ? sombraEm(sp, 0.0018 + 0.004 * (1.0 - dif)) : 0.0;
        vec3 amb = mix(vec3(0.58, 0.55, 0.52), vec3(0.78, 0.84, 0.92), n.y * 0.5 + 0.5);
        amb = mix(amb, amb * vec3(1.0, 0.82, 0.72), dn.y);                                     // pôr do sol
        amb = mix(amb, mix(vec3(0.12, 0.13, 0.22), vec3(0.22, 0.27, 0.44), n.y * 0.5 + 0.5), dn.x);   // noite
        vec3 cs = mix(mix(vec3(1.0, 0.96, 0.88), vec3(1.0, 0.6, 0.36), dn.y), vec3(0.32, 0.4, 0.62), dn.x) * mix(0.5, 0.22, dn.x);
        vec3 base = col;
        col = col * (amb + cs * dif * sh);
        if (molh > 0.0) { float sp3 = pow(max(dot(reflect(-sol, n), ver), 0.0), 30.0); col += vec3(1.0, 0.95, 0.85) * sp3 * 0.3 * molh * sh * (1.0 - dn.x * 0.6); }
        if (vag > 0.5) { float sp2 = pow(max(dot(reflect(-sol, n), ver), 0.0), 80.0); col += mix(vec3(1.0, 0.97, 0.9), vec3(0.5, 0.6, 0.9), dn.x) * sp2 * 0.9 * sh * (1.0 - dn.x * 0.6);
          float fr = pow(1.0 - max(dot(n, ver), 0.0), 3.0); col = mix(col, ceu * mix(1.0, 0.8, dn.x), fr * 0.45);   // reflexo do céu de longe
          float br = sin(vw.x * 3.1 + t * 4.0) * sin(vw.z * 2.7 - t * 3.3) * sin((vw.x - vw.z) * 1.9 + t * 2.0);
          col += mix(vec3(1.0, 0.98, 0.9), vec3(0.7, 0.8, 1.0), dn.x) * smoothstep(0.82, 0.98, br) * 0.35 * (1.0 - raso * 0.5) * (1.0 - dn.x * 0.5); }   // brilhinhos
        if (vem > 0.5) { float sat = max(base.r, max(base.g, base.b)) - min(base.r, min(base.g, base.b));   // luz colorida (cruz, giroflex) mantém a cor
          col = mix(col, mix(base, vec3(1.0, 0.84, 0.48), 0.75 * (1.0 - smoothstep(0.45, 0.65, sat))) * 1.15, max(dn.x, dn.y * 0.5)); }   // janelas e lâmpadas acesas
        if (vpis > 0.5) { float k = 0.5 + 0.5 * sin(t * 2.6 + vw.x * 1.7 + vw.z * 1.3);       // luzinhas de Natal piscando
          col = base * (0.55 + 0.75 * k) * mix(1.05, 1.5, max(dn.x, dn.y)); }
      }
      col *= tinta;
      float vn = clamp((distance(vw, olho) - nev.x) / (nev.y - nev.x), 0.0, 1.0);   // neblina do horizonte (por ponto)
      gl_FragColor = vec4(mix(col, ceu, vn), va * alfa); }`;
  // programa da sombra: desenha a cena vista do sol e guarda a distância em cores
  const VS_S = `attribute vec3 p; attribute vec4 c; uniform mat4 lm; uniform mat4 mdl;
    void main() { gl_Position = lm * mdl * vec4(p, 1.0); }`;
  const FS_S = `precision highp float;
    void main() { vec4 e = fract(gl_FragCoord.z * vec4(1.0, 255.0, 65025.0, 16581375.0)); e -= e.yzww * vec4(1.0 / 255.0, 1.0 / 255.0, 1.0 / 255.0, 0.0); gl_FragColor = e; }`;
  let progS = null, US = {}, fbS = null, texS = null, TAM_S = 2048, profDados = null, texP = null;
  const IDENT = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
  let gl = null, cv = null, prog = null, U_ = {}, A_ = {};
  function compilar(tipo, src) { const s = gl.createShader(tipo); gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; }
  function iniciarGL(canvas) {
    cv = canvas;
    gl = canvas.getContext("webgl", { antialias: true, alpha: false, preserveDrawingBuffer: false }) || canvas.getContext("experimental-webgl");
    if (!gl) return false;
    if (!gl.getExtension("OES_standard_derivatives")) return false;
    const ligar = (vs, fs) => { const pr = gl.createProgram(); gl.attachShader(pr, compilar(gl.VERTEX_SHADER, vs)); gl.attachShader(pr, compilar(gl.FRAGMENT_SHADER, fs));
      gl.bindAttribLocation(pr, 0, "p"); gl.bindAttribLocation(pr, 1, "c"); gl.linkProgram(pr);
      if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(pr)); return pr; };
    prog = ligar(VS, FS); progS = ligar(VS_S, FS_S);
    for (const u of ["lm", "mdl"]) US[u] = gl.getUniformLocation(progS, u);
    gl.useProgram(prog);
    for (const u of ["m", "t", "olho", "nev", "fixa", "ceu", "alfa", "furo", "furo2", "tinta", "tex", "mdl", "lm", "smap", "prof", "profT", "semLuz", "sol", "stam", "dn"]) U_[u] = gl.getUniformLocation(prog, u);
    A_.p = 0; A_.c = 1;
    gl.enableVertexAttribArray(0); gl.enableVertexAttribArray(1);
    TAM_S = Math.min(window.__hd ? 4096 : 2048, gl.getParameter(gl.MAX_TEXTURE_SIZE), window.__hd ? 4096 : (window.innerWidth || 800) < 700 ? 1536 : 2048);
    texS = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, texS);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, TAM_S, TAM_S, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    const rb = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, rb); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, TAM_S, TAM_S);
    fbS = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fbS);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texS, 0); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, rb);
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) fbS = null;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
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
  let postesL = [], pocasL = [];
  const natal = (() => { const d = new Date(), m = d.getMonth() + 1, dia = d.getDate(); return (m === 12 && dia >= 1) || (m === 1 && dia <= 6) || /natal=1/.test(location.search); })();   // decoração de Natal: 1º/12 até Reis (6/1)
  let W = 0, H = 0, topoA = null, tipoA = null, pedacos = [], mar = null, deckA = null;
  const PEDACO = 48;                                    // linhas por pedaço (só desenha os pedaços perto da câmera)
  // ---------- peças lisas (estilo cartoon low poly) ----------
  function tri(g, a, b, c, cor, al) { cor = rgb(cor); const A = al === undefined ? 255 : al;
    for (const q of [a, b, c]) g.v(q[0], q[1], q[2], cor[0], cor[1], cor[2], A); }
  // cilindro (n lados) em pé
  function cil(g, x, z, y0, y1, r, n, cor, r2) { cor = rgb(cor); r2 = r2 === undefined ? r : r2;
    for (let k = 0; k < n; k++) { const a = k / n * 6.2832, b = (k + 1) / n * 6.2832;
      const p0 = [x + Math.cos(a) * r, y0, z + Math.sin(a) * r], p1 = [x + Math.cos(b) * r, y0, z + Math.sin(b) * r],
        p2 = [x + Math.cos(b) * r2, y1, z + Math.sin(b) * r2], p3 = [x + Math.cos(a) * r2, y1, z + Math.sin(a) * r2];
      quad(g, p0, p1, p2, p3, cor, 1); tri(g, [x, y1, z], p3, p2, cor); } }
  // bola low poly (icosaedro com cantinhos tortos): copa de árvore, morros, arbustos
  const ICO = (() => { const t = (1 + Math.sqrt(5)) / 2, v = [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]]
    .map(a => { const l = Math.hypot(...a); return a.map(b => b / l); });
    const f = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
    return { v, f }; })();
  function bola(g, x, y, z, r, sy, cor, seed) { cor = rgb(cor);
    const vv = ICO.v.map((a, k) => { const j = 1 + (Math.sin(seed * 7.13 + k * 3.7) * 0.5) * 0.18; return [x + a[0] * r * j, y + a[1] * r * sy * j, z + a[2] * r * j]; });
    for (const [a, b, c] of ICO.f) tri(g, vv[a], vv[b], vv[c], cor); }
  // elipsoide liso (bola esticada e girada): corpo e cabeça dos bichos
  const ICO2 = (() => { const v = ICO.v.map(a => a.slice()), f = []; const meio = new Map(), m = (a, b) => { const k = a < b ? a + "_" + b : b + "_" + a; if (meio.has(k)) return meio.get(k);
      const p = v[a].map((x, i) => (x + v[b][i]) / 2), l = Math.hypot(...p); v.push(p.map(x => x / l)); meio.set(k, v.length - 1); return v.length - 1; };
    for (const [a, b, c] of ICO.f) { const ab = m(a, b), bc = m(b, c), ca = m(c, a); f.push([a, ab, ca], [b, bc, ab], [c, ca, bc], [ab, bc, ca]); } return { v, f }; })();
  function elip(g, x, y, z, rx, ry, rz, ang, cor, pit) { cor = rgb(cor); const cs = Math.cos(ang), sn = Math.sin(ang), cp = Math.cos(pit || 0), sp = Math.sin(pit || 0);
    const vv = ICO2.v.map(a => { const lx = a[0] * rx, ly0 = a[1] * ry, lz0 = a[2] * rz, ly = ly0 * cp + lz0 * sp, lz = lz0 * cp - ly0 * sp;
      return [x + lx * cs + lz * sn, y + ly, z - lx * sn + lz * cs]; });
    for (const [a, b, c] of ICO2.f) tri(g, vv[a], vv[b], vv[c], cor); }
  const hashN = (a, b) => { const v = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return v - Math.floor(v); };
  const PAREDES = [[246, 214, 120], [150, 210, 140], [134, 196, 232], [242, 164, 160], [248, 242, 228], [200, 170, 232], [248, 186, 120], [120, 200, 190]];
  const TELHAS = [[186, 72, 58], [92, 100, 120], [150, 92, 64], [64, 126, 140], [196, 96, 70]];
  const BRANCO = [250, 250, 246], VIDRO = [150, 204, 236], BASE = [206, 200, 190];
  // casinha colorida: parede lisa, cantos brancos, janelas com moldura, porta, telhado de duas águas e chaminé (frente para +Z)
  function casaBloco(g, x0, z0, x1, z1, andares, telha, parede) {
    const sd = x0 * 3.1 + z0 * 1.7; parede = parede || PAREDES[Math.floor(hashN(sd, 1) * PAREDES.length)];
    telha = rgb(telha); const cx = (x0 + x1) / 2, mz = (z0 + z1) / 2, Ht = 0.5 + 3.4 * andares;
    caixa(g, x0 - 0.25, 0, z0 - 0.25, x1 + 0.25, 0.5, z1 + 0.25, BASE);
    caixa(g, x0, 0.5, z0, x1, Ht, z1, parede);
    for (const [a, b] of [[x0, z0], [x1, z0], [x0, z1], [x1, z1]]) caixa(g, a - 0.22, 0.5, b - 0.22, a + 0.22, Ht, b + 0.22, BRANCO);
    for (let f = 1; f < andares; f++) caixa(g, x0 - 0.12, 0.5 + f * 3.4 - 0.15, z0 - 0.12, x1 + 0.12, 0.5 + f * 3.4 + 0.15, z1 + 0.12, BRANCO);
    const jw = x1 - x0 < 8 ? 0.8 : 1, jx = x1 - x0 < 8 ? 1.5 : 1.9;      // casa mais estreita (com jardim em volta): janelas um pouco menores
    const janZ = (a, y, z, s) => { caixa(g, a - 1.0 * jw, y - 0.2, z - (s < 0 ? 0.12 : 0), a + 1.0 * jw, y + 1.8, z + (s > 0 ? 0.12 : 0), BRANCO);
      caixa(g, a - 0.75 * jw, y + 0.05, z - (s < 0 ? 0.16 : 0), a + 0.75 * jw, y + 1.55, z + (s > 0 ? 0.16 : 0), VIDRO, 254);
      caixa(g, a - 0.03, y + 0.05, z - (s < 0 ? 0.18 : 0), a + 0.03, y + 1.55, z + (s > 0 ? 0.18 : 0), BRANCO);
      caixa(g, a - 1.15 * jw, y - 0.35, z - (s < 0 ? 0.35 : 0), a + 1.15 * jw, y - 0.15, z + (s > 0 ? 0.35 : 0), BRANCO); };
    const janX = (b, y, x, s) => { caixa(g, x - (s < 0 ? 0.12 : 0), y - 0.2, b - 1.0, x + (s > 0 ? 0.12 : 0), y + 1.8, b + 1.0, BRANCO);
      caixa(g, x - (s < 0 ? 0.16 : 0), y + 0.05, b - 0.75, x + (s > 0 ? 0.16 : 0), y + 1.55, b + 0.75, VIDRO, 254); };
    for (let f = 0; f < andares; f++) { const y = 0.5 + f * 3.4 + 1.1;
      if (f === 0) { janZ(x0 + jx, y, z1, 1); janZ(x1 - jx, y, z1, 1); } else { janZ(x0 + jx, y, z1, 1); if (jw === 1) janZ(cx, y, z1, 1); janZ(x1 - jx, y, z1, 1); }
      janZ(x0 + jx + 0.3, y, z0, -1); janZ(x1 - jx - 0.3, y, z0, -1); janX(mz, y, x0, -1); janX(mz, y, x1, 1); }
    const porta = [[92, 62, 40], [60, 110, 120], [150, 60, 50]][Math.floor(hashN(sd, 2) * 3)];
    caixa(g, cx - 1.05, 0.5, z1, cx + 1.05, 3.2, z1 + 0.14, BRANCO); caixa(g, cx - 0.8, 0.5, z1 + 0.14, cx + 0.8, 3.0, z1 + 0.2, porta);
    caixa(g, cx + 0.35, 1.6, z1 + 0.2, cx + 0.55, 1.8, z1 + 0.28, [236, 196, 80]);
    caixa(g, cx - 1.5, 3.25, z1, cx + 1.5, 3.45, z1 + 1.1, telha);                                       // toldinho
    caixa(g, cx - 1.3, 0, z1 + 0.25, cx + 1.3, 0.3, z1 + 1.4, BASE);                                       // degrau
    if (andares >= 2) { caixa(g, cx - 2.2, 3.85, z1, cx + 2.2, 4.05, z1 + 1.3, BRANCO);                     // sacada
      for (let a = cx - 2.1; a <= cx + 2.11; a += 0.6) caixa(g, a - 0.05, 4.05, z1 + 1.2, a + 0.05, 5.0, z1 + 1.3, BRANCO);
      caixa(g, cx - 2.2, 4.95, z1 + 1.15, cx + 2.2, 5.1, z1 + 1.3, BRANCO); }
    const quatro = hashN(sd, 6) < 0.6;                    // 60% das casas: telhado de 4 águas com telha de barro (estilo brasileiro)
    if (quatro) { telhadoQuatro(g, x0, z0, x1, z1, Ht, hashN(sd, 7) < 0.35, hashN(sd, 8) < 0.5); return; }
    // telhado de duas águas (cumeeira ao longo do X), com beiral
    const ox = 0.6, oz = 0.75, hr = Math.min(3.4, (z1 - z0) * 0.42), xa = x0 - ox, xb = x1 + ox, za = z0 - oz, zb = z1 + oz, yr = Ht + hr, esc = escurece(telha, 0.8);
    quad(g, [xa, Ht - 0.15, zb], [xb, Ht - 0.15, zb], [xb, yr, mz], [xa, yr, mz], telha, 1); quad(g, [xa, Ht - 0.15, za], [xb, Ht - 0.15, za], [xb, yr, mz], [xa, yr, mz], telha, 1);
    quad(g, [xa, Ht - 0.45, zb], [xb, Ht - 0.45, zb], [xb, yr - 0.3, mz], [xa, yr - 0.3, mz], esc, 1); quad(g, [xa, Ht - 0.45, za], [xb, Ht - 0.45, za], [xb, yr - 0.3, mz], [xa, yr - 0.3, mz], esc, 1);
    for (const xx of [xa, xb]) { quad(g, [xx, Ht - 0.45, zb], [xx, Ht - 0.15, zb], [xx, yr, mz], [xx, yr - 0.3, mz], esc, 1); quad(g, [xx, Ht - 0.45, za], [xx, Ht - 0.15, za], [xx, yr, mz], [xx, yr - 0.3, mz], esc, 1); }
    for (const xx of [x0 + 0.05, x1 - 0.05]) tri(g, [xx, Ht, z0], [xx, Ht, z1], [xx, yr - 0.3, mz], parede);   // oitão
    caixa(g, xa - 0.05, yr - 0.25, mz - 0.25, xb + 0.05, yr + 0.15, mz + 0.25, esc);                       // cumeeira
    caixa(g, x1 - 2.4, Ht + 0.5, z0 + 0.6, x1 - 1.4, yr + 1.0, z0 + 1.6, [196, 120, 100]); caixa(g, x1 - 2.55, yr + 1.0, z0 + 0.45, x1 - 1.25, yr + 1.25, z0 + 1.75, [150, 150, 150]);
  }
  const TELHA_BARRO = [204, 104, 66], TELHA_RISCO = [168, 80, 50];
  function telhadoQuatro(g, x0, z0, x1, z1, Ht, solar, caixaDagua) {
    const o = 0.7, xa = x0 - o, xb = x1 + o, za = z0 - o, zb = z1 + o, mz = (za + zb) / 2, r = (zb - za) / 2, hr = r * 0.55, yr = Ht + hr;
    const ra = Math.min(r, (xb - xa) / 2 - 0.3), P = (t, lado, ex) => [ex, Ht - 0.1 + hr * t, lado < 0 ? za + (mz - za) * t : zb - (zb - mz) * t];
    const A = [xa, Ht - 0.1, za], B = [xb, Ht - 0.1, za], C = [xb, Ht - 0.1, zb], D = [xa, Ht - 0.1, zb], E = [xa + ra, yr, mz], F = [xb - ra, yr, mz];
    quad(g, A, B, F, E, TELHA_BARRO, 1); quad(g, D, C, F, E, TELHA_BARRO, 1); tri(g, A, D, E, TELHA_BARRO); tri(g, B, C, F, TELHA_BARRO);
    for (let t = 0.08; t < 0.95; t += 0.13) for (const lado of [-1, 1]) {            // fileiras de telha (canal de barro)
      const t2 = t + 0.035, p1 = P(t, lado, xa + ra * t + 0.05), p2 = P(t, lado, xb - ra * t - 0.05), p3 = P(t2, lado, xb - ra * t2 - 0.05), p4 = P(t2, lado, xa + ra * t2 + 0.05);
      for (const q of [p1, p2, p3, p4]) q[1] += 0.06; quad(g, p1, p2, p3, p4, TELHA_RISCO, 1); }
    caixa(g, xa + ra - 0.1, yr - 0.1, mz - 0.22, xb - ra + 0.1, yr + 0.18, mz + 0.22, TELHA_RISCO);
    caixa(g, xa, Ht - 0.45, za, xb, Ht - 0.1, za + 0.25, [240, 236, 228]); caixa(g, xa, Ht - 0.45, zb - 0.25, xb, Ht - 0.1, zb, [240, 236, 228]);   // beiral
    if (solar) { const t0 = 0.22, t1 = 0.72, xs0 = xa + ra * t1 + 0.4, xs1 = Math.min(xb - ra * t1 - 0.4, xs0 + 4.2);
      if (xs1 > xs0 + 1) { const p1 = P(t0, 1, xs0), p2 = P(t0, 1, xs1), p3 = P(t1, 1, xs1), p4 = P(t1, 1, xs0); for (const q of [p1, p2, p3, p4]) q[1] += 0.14;
        quad(g, p1, p2, p3, p4, [34, 56, 120], 1);
        for (let k = 1; k < 3; k++) { const xm = xs0 + (xs1 - xs0) * k / 3, a = P(t0, 1, xm), b = P(t1, 1, xm); a[1] += 0.16; b[1] += 0.16;
          quad(g, [a[0] - 0.05, a[1], a[2]], [a[0] + 0.05, a[1], a[2]], [b[0] + 0.05, b[1], b[2]], [b[0] - 0.05, b[1], b[2]], [190, 200, 215], 1); }
        const m1 = P((t0 + t1) / 2, 1, xs0), m2 = P((t0 + t1) / 2, 1, xs1); m1[1] += 0.16; m2[1] += 0.16;
        quad(g, [m1[0], m1[1], m1[2] - 0.05], [m2[0], m2[1], m2[2] - 0.05], [m2[0], m2[1], m2[2] + 0.05], [m1[0], m1[1], m1[2] + 0.05], [190, 200, 215], 1); } }
    if (caixaDagua) { const cx = x0 + 1.6, cz = z0 + 1.6; caixa(g, cx - 0.9, Ht, cz - 0.9, cx + 0.9, yr - 0.2, cz + 0.9, [214, 206, 196]);
      cil(g, cx, cz, yr - 0.2, yr + 1.3, 1.0, 10, [50, 110, 200], 0.95); cil(g, cx, cz, yr + 1.3, yr + 1.55, 0.95, 10, [40, 90, 170], 0.5); }
  }
  // 🏡 lote da casa: cercadinho em volta (portão aberto na frente), floreiras, arbustos e caixa de correio
  function cercadoCasa(g, x0, z0, bloquear) {
    const sd = x0 * 7.3 + z0 * 1.9, branca = hashN(sd, 3) < 0.6, C = branca ? [248, 246, 240] : [176, 128, 78], P2 = branca ? [230, 226, 218] : [140, 98, 58];
    const fx0 = x0 + 0.3, fx1 = x0 + 7.7, fz0 = z0 + 0.25, fz1 = z0 + 7.6, g0 = x0 + 2.9, g1 = x0 + 5.1;   // 11/12: cerca colada no lote (corredores largos entre as casas)
    const lado = (a, b, c, d) => { const n = Math.max(1, Math.round(Math.hypot(c - a, d - b) / 1.5));
      for (let k = 0; k <= n; k++) { const px = a + (c - a) * k / n, pz = b + (d - b) * k / n; caixa(g, px - 0.12, 0, pz - 0.12, px + 0.12, 1.25, pz + 0.12, P2); }
      for (const y of [0.45, 0.95]) caixa(g, Math.min(a, c) - 0.05, y, Math.min(b, d) - 0.05, Math.max(a, c) + 0.05, y + 0.12, Math.max(b, d) + 0.05, C);
      if (bloquear) bloqA(Math.min(a, c) - 0.2, Math.min(b, d) - 0.2, Math.max(a, c) + 0.2, Math.max(b, d) + 0.2); };
    lado(fx0, fz0, fx1, fz0); lado(fx0, fz0, fx0, fz1); lado(fx1, fz0, fx1, fz1);
    for (const [a, b] of [[fx0, g0], [g1, fx1]]) { for (let x = a; x <= b + 0.01; x += 0.55) caixa(g, x - 0.07, 0, fz1 - 0.07, x + 0.07, 1.2, fz1 + 0.07, C);   // ripas da frente
      caixa(g, a, 0.35, fz1 - 0.05, b, 0.47, fz1 + 0.05, C); caixa(g, a, 0.85, fz1 - 0.05, b, 0.97, fz1 + 0.05, C);
      if (bloquear) bloqA(a - 0.2, fz1 - 0.25, b + 0.2, fz1 + 0.25); }
    for (const x of [g0, g1]) { caixa(g, x - 0.2, 0, fz1 - 0.2, x + 0.2, 1.6, fz1 + 0.2, P2); caixa(g, x - 0.26, 1.6, fz1 - 0.26, x + 0.26, 1.72, fz1 + 0.26, C); }
    for (const [a, b] of [[fx0 + 0.4, g0 - 0.4], [g1 + 0.4, fx1 - 0.4]]) {                       // floreiras de dentro da cerca
      caixa(g, a, 0, fz1 - 1.0, b, 0.55, fz1 - 0.35, [92, 160, 72]);
      for (let x = a + 0.3; x < b - 0.1; x += 0.6) caixa(g, x - 0.13, 0.55, fz1 - 0.8, x + 0.13, 0.8, fz1 - 0.55, [[240, 80, 110], [250, 210, 70], [250, 250, 250], [180, 110, 230]][Math.floor(hashN(x, sd) * 4)]); }
    const mx = g1 + 0.7; caixa(g, mx - 0.07, 0, fz1 + 0.25, mx + 0.07, 1.1, fz1 + 0.39, FERRO); caixa(g, mx - 0.3, 1.1, fz1 + 0.1, mx + 0.3, 1.5, fz1 + 0.6, branca ? [210, 60, 50] : [60, 110, 190]);   // caixa de correio
  }
  // muro baixo na frente do lote, com pilares e portão de grade
  function muroCasa(g, x0, z0, x1, z1, sd) {
    const cor = [[236, 230, 218], [214, 206, 192], [200, 200, 204], [232, 214, 190]][Math.floor(hashN(sd, 9) * 4)], z = z1 + 1.55, cx = (x0 + x1) / 2;
    caixa(g, x0 - 0.5, 0, z - 0.15, cx - 1.6, 1.3, z + 0.15, cor); caixa(g, cx + 1.6, 0, z - 0.15, x1 + 0.5, 1.3, z + 0.15, cor);
    for (const a of [x0 - 0.5, cx - 1.6, cx + 1.3, x1 + 0.2]) caixa(g, a, 0, z - 0.25, a + 0.35, 1.6, z + 0.25, [176, 96, 66]);
    for (let a = cx - 1.2; a < cx + 1.25; a += 0.32) caixa(g, a, 0.1, z - 0.04, a + 0.07, 1.4, z + 0.04, [60, 64, 74]);
    caixa(g, cx - 1.25, 1.3, z - 0.05, cx + 1.25, 1.42, z + 0.05, [60, 64, 74]);
  }
  // prédio residencial: paredes claras, varandas em todos os andares, telhado com caixa d'água
  function predioBloco(g, x0, z0, x1, z1, h) {
    const sd = x0 * 2.3 + z0, PAR = PAREDES[Math.floor(hashN(sd, 3) * PAREDES.length)], cx = (x0 + x1) / 2;
    caixa(g, x0 - 0.3, 0, z0 - 0.3, x1 + 0.3, 0.6, z1 + 0.3, BASE);
    caixa(g, x0, 0.6, z0, x1, h, z1, PAR);
    for (const [a, b] of [[x0, z0], [x1, z0], [x0, z1], [x1, z1]]) caixa(g, a - 0.25, 0.6, b - 0.25, a + 0.25, h, b + 0.25, BRANCO);
    for (let y = 3.6; y < h - 1; y += 3.4) {
      caixa(g, x0 - 0.1, y - 0.12, z0 - 0.1, x1 + 0.1, y + 0.12, z1 + 0.1, BRANCO);
      for (const a of [x0 + 2.2, x1 - 2.2]) { caixa(g, a - 1.6, y + 0.5, z1, a + 1.6, y + 2.6, z1 + 0.1, VIDRO, 254);
        caixa(g, a - 1.8, y + 0.1, z1, a + 1.8, y + 0.3, z1 + 1.2, BRANCO); caixa(g, a - 1.8, y + 0.3, z1 + 1.1, a + 1.8, y + 1.2, z1 + 1.2, [200, 230, 245]);
        caixa(g, a - 1.4, y + 0.5, z0 - 0.1, a + 1.4, y + 2.4, z0, VIDRO, 254); }
      for (const b of [z0 + 2, z1 - 2]) { caixa(g, x1, y + 0.5, b - 1, x1 + 0.1, y + 2.4, b + 1, VIDRO, 254); caixa(g, x0 - 0.1, y + 0.5, b - 1, x0, y + 2.4, b + 1, VIDRO, 254); } }
    caixa(g, cx - 1.4, 0.6, z1, cx + 1.4, 3.4, z1 + 0.15, [80, 110, 130]);
    caixa(g, x0 - 0.3, h, z0 - 0.3, x1 + 0.3, h + 0.6, z1 + 0.3, BRANCO);
    caixa(g, x0 + 1, h + 0.6, z0 + 1, x0 + 3.6, h + 2.6, z0 + 3, [70, 120, 200]); cil(g, x1 - 2.2, z0 + 2.2, h + 0.6, h + 2.2, 1.1, 8, [230, 230, 230]);
  }
  // 🎄 luzinhas de Natal (alfa 253 = pisca no shader) espalhadas numa bola (copa)
  const PISCA = 253, CORES_NATAL = [[255, 60, 60], [255, 210, 60], [70, 140, 255], [80, 230, 110], [255, 255, 255], [255, 110, 200]];
  function luzinhas(g, cx, cy, cz, r, n, seed) {
    for (let k = 0; k < n; k++) { const yy = 1 - (k + 0.5) / n * 1.35, rr = Math.sqrt(Math.max(0, 1 - yy * yy)), a = k * 2.39996 + seed;
      const px = cx + Math.cos(a) * rr * r * 1.02, py = cy + yy * r * 0.95, pz = cz + Math.sin(a) * rr * r * 1.02, q = 0.17 + r * 0.012;
      caixa(g, px - q, py - q, pz - q, px + q, py + q, pz + q, CORES_NATAL[(k + Math.floor(seed)) % CORES_NATAL.length], PISCA); } }
  // árvore redonda: tronco + copa de bolas low poly
  function arvoreBloco(g, x, z, s, seed) {
    const verdes = [[100, 178, 72], [84, 162, 64], [122, 192, 80], [72, 150, 70]], v = verdes[Math.floor(hashN(seed, 1) * 4)];
    const ht = 1.4 + s * 0.28, r = s * 0.48;
    cil(g, x, z, 0, ht + r * 0.4, Math.max(0.35, s * 0.08), 6, [128, 90, 58], Math.max(0.25, s * 0.06));
    bola(g, x, ht + r * 0.85, z, r, 0.92, v, seed);
    if (s > 5) { bola(g, x + r * 0.55, ht + r * 0.55, z + r * 0.2, r * 0.6, 0.9, escurece(v, 0.9), seed + 1); bola(g, x - r * 0.45, ht + r * 1.25, z - r * 0.25, r * 0.55, 0.9, mistura(v, [180, 220, 120], 0.2), seed + 2); }
    if (natal) luzinhas(g, x, ht + r * 0.85, z, r * 1.05, Math.round(10 + r * 3.5), seed);
  }
  // 🏖️ coisas da praia
  function coisaPraia(g, tp, x, z, sd) {
    const h = hashN(sd, 5), COR = [[230, 60, 60], [250, 200, 50], [60, 150, 230], [240, 120, 170], [80, 190, 120], [250, 140, 50]], c1 = COR[Math.floor(h * 6)], c2 = COR[Math.floor(h * 6 + 3) % 6];
    if (tp === "guardasol") {
      cil(g, x, z, 0, 3.4, 0.07, 6, [240, 240, 240]); bloqA(x - 0.3, z - 0.3, x + 0.3, z + 0.3);
      for (let k = 0; k < 8; k++) { const a0 = k / 8 * Math.PI * 2, a1 = (k + 1) / 8 * Math.PI * 2, R = 2.3;   // gomos listrados
        tri(g, [x, 3.9, z], [x + Math.cos(a0) * R, 3.1, z + Math.sin(a0) * R], [x + Math.cos(a1) * R, 3.1, z + Math.sin(a1) * R], k % 2 ? c1 : [250, 250, 250]);
        tri(g, [x, 3.9, z], [x + Math.cos(a1) * R, 3.1, z + Math.sin(a1) * R], [x + Math.cos(a0) * R, 3.1, z + Math.sin(a0) * R], k % 2 ? c1 : [250, 250, 250]); }
      for (const s of [-1, 1]) { const cx = x + s * 1.0, cz = z + 0.8;                                   // espreguiçadeiras
        caixa(g, cx - 0.4, 0.35, cz - 0.6, cx + 0.4, 0.45, cz + 0.9, c2); caixaR(g, cx, 0.4, cz - 0.6, 0, -0.4, 0, -0.08, 0.4, 0.9, 0.04, c2);
        for (const [dx, dz] of [[-0.35, -0.5], [0.35, -0.5], [-0.35, 0.8], [0.35, 0.8]]) caixa(g, cx + dx - 0.04, 0, cz + dz - 0.04, cx + dx + 0.04, 0.35, cz + dz + 0.04, [200, 200, 205]); }
      caixa(g, x - 0.35, 0, z - 1.4, x + 0.35, 0.55, z - 0.9, [60, 130, 220]); caixa(g, x - 0.37, 0.55, z - 1.42, x + 0.37, 0.65, z - 0.88, [250, 250, 250]);   // isopor
    } else if (tp === "toalha") {
      caixa(g, x - 0.8, 0, z - 1.3, x + 0.8, 0.04, z + 1.3, c1); for (let k = -1; k <= 1; k++) caixa(g, x - 0.8, 0.04, z + k * 0.8 - 0.12, x + 0.8, 0.05, z + k * 0.8 + 0.12, [250, 250, 250]);
      bola(g, x + 1.6, 0.4, z + 0.6, 0.4, 1, [[250, 250, 250], c2][Math.floor(h * 2)], sd);                  // bola de praia
      caixa(g, x - 0.6, 0.04, z - 1.25, x + 0.6, 0.3, z - 0.95, [250, 250, 250]);                             // travesseiro
    } else if (tp === "castelo") {
      const A = [222, 196, 140]; caixa(g, x - 1, 0, z - 1, x + 1, 0.6, z + 1, A);
      for (const [dx, dz] of [[-0.8, -0.8], [0.8, -0.8], [-0.8, 0.8], [0.8, 0.8]]) { cil(g, x + dx, z + dz, 0, 1.1, 0.32, 8, A); cil(g, x + dx, z + dz, 1.1, 1.5, 0.32, 8, A, 0.02); }
      cil(g, x, z, 0.6, 1.6, 0.4, 8, A); cil(g, x, z, 1.6, 2.1, 0.4, 8, A, 0.02); cil(g, x, z, 2.1, 2.7, 0.025, 3, [120, 90, 60]); tri(g, [x, 2.7, z], [x + 0.5, 2.55, z], [x, 2.4, z], c1);
      caixa(g, x + 1.3, 0, z - 0.2, x + 1.6, 0.4, z + 0.2, c2);                                               // baldinho
    } else if (tp === "concha") {
      if (h < 0.5) { const R = 0.32; for (let k = 0; k < 5; k++) { const a = k / 5 * Math.PI * 2 + h; tri(g, [x, 0.06, z], [x + Math.cos(a - 0.35) * 0.12, 0.06, z + Math.sin(a - 0.35) * 0.12], [x + Math.cos(a) * R, 0.06, z + Math.sin(a) * R], [240, 110, 60]);
        tri(g, [x, 0.06, z], [x + Math.cos(a) * R, 0.06, z + Math.sin(a) * R], [x + Math.cos(a + 0.35) * 0.12, 0.06, z + Math.sin(a + 0.35) * 0.12], [240, 110, 60]); } }   // estrela-do-mar
      else elip(g, x, 0.05, z, 0.2, 0.08, 0.16, h * 6, h < 0.75 ? [250, 236, 226] : [244, 190, 200]);
    } else if (tp === "restinga") {
      const V = [96, 160, 70], V2 = [130, 180, 80];
      for (let k = 0; k < 6; k++) { const a = k * 1.1 + h * 5, r = 0.15 + (k % 3) * 0.18, hh = 0.5 + hashN(sd, k) * 0.6;
        tri(g, [x + Math.cos(a) * r - 0.06, 0, z + Math.sin(a) * r], [x + Math.cos(a) * r + 0.06, 0, z + Math.sin(a) * r], [x + Math.cos(a) * (r + 0.25), hh, z + Math.sin(a) * (r + 0.25)], k % 2 ? V : V2);
        tri(g, [x + Math.cos(a) * r + 0.06, 0, z + Math.sin(a) * r], [x + Math.cos(a) * r - 0.06, 0, z + Math.sin(a) * r], [x + Math.cos(a) * (r + 0.25), hh, z + Math.sin(a) * (r + 0.25)], k % 2 ? V : V2); }
      if (h > 0.7) bola(g, x + 0.3, 0.25, z + 0.2, 0.35, 0.7, [110, 170, 80], sd);
    } else if (tp === "posto") {                                                                                // posto de salva-vidas
      const B = [250, 250, 250], V = [220, 50, 40];
      for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) caixa(g, x + dx - 0.1, 0, z + dz - 0.1, x + dx + 0.1, 3, z + dz + 0.1, B);
      caixa(g, x - 1.3, 3, z - 1.3, x + 1.3, 3.2, z + 1.5, [170, 120, 80]); caixa(g, x - 1.1, 3.2, z - 1.1, x + 1.1, 5, z + 1.0, V);
      caixa(g, x - 0.8, 3.7, z + 1.0, x + 0.8, 4.6, z + 1.05, [150, 205, 240], 254); caixa(g, x - 1.4, 5, z - 1.4, x + 1.4, 5.25, z + 1.4, B);
      for (let k = 0; k < 6; k++) caixa(g, x - 0.5, 0.4 + k * 0.5, z + 1.6 + k * 0.25, x + 0.5, 0.48 + k * 0.5, z + 1.75 + k * 0.25, [170, 120, 80]);   // escadinha
      cil(g, x + 1.2, z - 1.2, 5.2, 7.6, 0.05, 4, [200, 200, 205]); caixa(g, x + 1.25, 6.8, z - 1.22, x + 2.4, 7.5, z - 1.18, V);
      caixa(g, x - 1.2, 0, z - 2.6, x + 1.2, 0.12, z - 2.3, [250, 140, 50]);                                     // prancha de resgate
      bloqA(x - 1.2, z - 1.2, x + 1.2, z + 1.2);
    } else if (tp === "chuveiro") {
      caixa(g, x - 0.6, 0, z - 0.6, x + 0.6, 0.12, z + 0.6, [190, 190, 196]); cil(g, x, z, 0, 2.8, 0.07, 6, [190, 196, 205]);
      caixa(g, x - 0.05, 2.7, z - 0.05, x + 0.6, 2.8, z + 0.05, [190, 196, 205]); cil(g, x + 0.55, z, 2.5, 2.7, 0.16, 8, [160, 166, 176], 0.08);
      bloqA(x - 0.2, z - 0.2, x + 0.2, z + 0.2);
    }
  }
  // coqueiro: tronco curvado em gomos, folhas caídas e cocos
  function coqueiro(g, x, z, seed) {
    const inc = (hashN(seed, 4) - 0.5) * 2, dir = hashN(seed, 5) * 6.28, dx = Math.cos(dir), dz = Math.sin(dir); let px = x, pz = z, py = 0;
    for (let k = 0; k < 6; k++) { const nx = px + dx * inc * 0.25 * k * 0.4, nz = pz + dz * inc * 0.25 * k * 0.4;
      cil(g, nx, nz, py, py + 1.6, 0.42 - k * 0.03, 6, k % 2 ? [150, 112, 70] : [168, 128, 82], 0.38 - k * 0.03); px = nx; pz = nz; py += 1.55; }
    const VF = [[70, 160, 60], [90, 176, 70]];
    for (let k = 0; k < 7; k++) { const a = k / 7 * 6.2832 + seed, ca = Math.cos(a), sa = Math.sin(a), L1 = 3.4, w = 0.75;
      const m1 = [px + ca * L1 * 0.5, py + 0.5, pz + sa * L1 * 0.5], ponta = [px + ca * L1, py - 1.2, pz + sa * L1];
      tri(g, [px, py + 0.2, pz], [m1[0] - sa * w, m1[1], m1[2] + ca * w], m1, VF[k % 2]); tri(g, [px, py + 0.2, pz], m1, [m1[0] + sa * w, m1[1], m1[2] - ca * w], VF[(k + 1) % 2]);
      tri(g, [m1[0] - sa * w, m1[1], m1[2] + ca * w], ponta, m1, VF[k % 2]); tri(g, m1, ponta, [m1[0] + sa * w, m1[1], m1[2] - ca * w], VF[(k + 1) % 2]); }
    for (let k = 0; k < 3; k++) { const a = k * 2.1; caixa(g, px + Math.cos(a) * 0.5 - 0.3, py - 0.6, pz + Math.sin(a) * 0.5 - 0.3, px + Math.cos(a) * 0.5 + 0.3, py, pz + Math.sin(a) * 0.5 + 0.3, [110, 84, 50]); }
    if (natal) for (let k = 0; k < 16; k++) { const a = k * 1.3, yy = 0.6 + k * 0.55, q = 0.16;                  // luzinhas enroladas no tronco
      caixa(g, x + Math.cos(a) * 0.5 - q, yy - q, z + Math.sin(a) * 0.5 - q, x + Math.cos(a) * 0.5 + q, yy + q, z + Math.sin(a) * 0.5 + q, CORES_NATAL[k % CORES_NATAL.length], PISCA); }
  }

  // ---------- prédios públicos com modelo próprio (no lugar do "mapa 2D esticado") ----------
  // cada modelo recebe a área do prédio no mapa (bx0, bz0, bx1, bz1), com a frente para +Z (sul, a rua)
  // alfa 254 = acende de noite (janelas, lâmpadas, letreiros)
  const ACESO = 254, FERRO = [64, 68, 78];
  let blocos = [], alvoB = null;                                  // pedaços sólidos dos modelos (o passeio.js não deixa atravessar no 3D)
  function bloqA(x0, z0, x1, z1) { (alvoB || blocos).push([Math.min(x0, x1), Math.min(z0, z1), Math.max(x0, x1), Math.max(z0, z1)]); }
  function bloqR(x, z, ang, a, b, c, d) { const cs = Math.cos(ang), sn = Math.sin(ang), P = (lx, lz) => [x + lx * cs + lz * sn, z - lx * sn + lz * cs];
    const q = [P(a, b), P(c, b), P(c, d), P(a, d)]; bloqA(Math.min(...q.map(v => v[0])), Math.min(...q.map(v => v[1])), Math.max(...q.map(v => v[0])), Math.max(...q.map(v => v[1]))); }
  function lampadaParede(g, x, y, z) { caixa(g, x - 0.22, y, z, x + 0.22, y + 0.7, z + 0.3, FERRO); caixa(g, x - 0.3, y + 0.05, z + 0.3, x + 0.3, y + 0.6, z + 0.75, [255, 232, 160], ACESO); }
  function posteJardim(g, x, z) { bloqA(x - 0.3, z - 0.3, x + 0.3, z + 0.3); cil(g, x, z, 0, 3.6, 0.1, 6, FERRO); caixa(g, x - 0.38, 3.6, z - 0.38, x + 0.38, 4.2, z + 0.38, [255, 238, 180], ACESO); caixa(g, x - 0.5, 4.2, z - 0.5, x + 0.5, 4.4, z + 0.5, FERRO); }
  function arbustoF(g, x, z, r, seed) { bola(g, x, r * 0.62, z, r, 0.72, [86, 164, 70], seed);
    for (let k = 0; k < 3; k++) { const a = k * 2.1 + seed, px = x + Math.cos(a) * r * 0.7, pz = z + Math.sin(a) * r * 0.7, py = r * 0.85 + (k % 2) * 0.25;
      caixa(g, px - 0.16, py, pz - 0.16, px + 0.16, py + 0.32, pz + 0.16, [[240, 90, 120], [250, 210, 70], [250, 250, 250]][k]); } }
  function canteiroF(g, x0, z0, x1, z1, seed) {                    // floreira de tijolo com flores
    bloqA(x0, z0, x1, z1);
    caixa(g, x0, 0, z0, x1, 0.8, z1, [178, 98, 66]); caixa(g, x0 + 0.15, 0.8, z0 + 0.15, x1 - 0.15, 0.9, z1 - 0.15, [110, 80, 54]);
    for (let x = x0 + 0.6; x < x1 - 0.3; x += 0.9) { const k = Math.floor(hashN(x, seed) * 4); bola(g, x, 1.15, (z0 + z1) / 2, 0.42, 0.8, [76, 150, 64], x + seed);
      caixa(g, x - 0.15, 1.35, (z0 + z1) / 2 - 0.15, x + 0.15, 1.6, (z0 + z1) / 2 + 0.15, [[240, 80, 110], [250, 210, 70], [250, 250, 250], [180, 110, 230]][k]); } }
  function banco(g, x, z) { bloqA(x - 1.4, z - 0.45, x + 1.4, z + 0.4); caixa(g, x - 1.4, 0.7, z - 0.4, x + 1.4, 0.85, z + 0.4, [150, 96, 56]); caixa(g, x - 1.4, 0.85, z - 0.45, x + 1.4, 1.7, z - 0.3, [150, 96, 56]);
    for (const s of [-1, 1]) caixa(g, x + s * 1.1 - 0.1, 0, z - 0.4, x + s * 1.1 + 0.1, 0.7, z + 0.4, FERRO); }
  // ambulância / carro de resgate (frente para +Z no ang 0)
  function ambulancia(g, x, z, ang, corpo, faixa) {
    bloqR(x, z, ang, -1.7, -3.8, 1.7, 4.1);
    const B = (a, b, c, d, e, f, k, al) => caixaR(g, x, 0, z, ang, a, b, c, d, e, f, k, al);
    for (const [a, b] of [[-1.5, -2.4], [1.5, -2.4], [-1.5, 2.5], [1.5, 2.5]]) { B(a - 0.32, 0, b - 0.62, a + 0.32, 1.24, b + 0.62, [30, 30, 36]); B(a * 1.24 - 0.03, 0.4, b - 0.3, a * 1.24 + 0.03, 0.85, b + 0.3, [200, 204, 210]); }
    B(-1.6, 0.55, -3.7, 1.6, 4.0, 1.4, corpo);                                                   // baú
    B(-1.5, 0.55, 1.4, 1.5, 3.4, 3.0, corpo); B(-1.5, 0.55, 3.0, 1.5, 1.9, 3.9, corpo);           // cabine e capô
    B(-1.3, 2.05, 2.98, 1.3, 3.2, 3.06, VIDRO, ACESO); B(-1.53, 2.1, 1.6, 1.53, 3.1, 2.8, VIDRO, ACESO);
    B(-1.62, 1.45, -3.72, 1.62, 1.85, 3.92, faixa);                                               // faixa em volta
    B(-1.4, 1.2, 3.88, -0.8, 1.6, 3.96, [255, 244, 190], ACESO); B(0.8, 1.2, 3.88, 1.4, 1.6, 3.96, [255, 244, 190], ACESO);
    B(-1.62, 0.5, 3.85, 1.62, 0.85, 4.05, [200, 204, 210]);
    if (faixa[0] > 200 && faixa[1] < 90) { B(-1.63, 2.35, -1.75, 1.63, 3.55, -1.35, faixa); B(-1.63, 2.75, -2.15, 1.63, 3.15, -0.95, faixa); }   // cruz vermelha
    B(-1.0, 2.4, -3.74, 1.0, 3.5, -3.68, VIDRO);
    B(-1.2, 4.0, 0.5, -0.08, 4.38, 1.15, [255, 50, 50], ACESO); B(0.08, 4.0, 0.5, 1.2, 4.38, 1.15, [60, 110, 255], ACESO);   // giroflex
  }
  // caminhão de bombeiro: cabine, carroceria com compartimentos, escada no teto, giroflex
  function caminhaoBombeiro(g, x, z, ang) {
    bloqR(x, z, ang, -2, -6.2, 2, 5.9);
    const B = (a, b, c, d, e, f, k, al) => caixaR(g, x, 0, z, ang, a, b, c, d, e, f, k, al), V = [212, 34, 30], CR = [206, 210, 216];
    for (const zz of [-3.7, -2.2, 3.5]) for (const s of [-1, 1]) { B(s * 1.55 - 0.4, 0, zz - 0.78, s * 1.55 + 0.4, 1.56, zz + 0.78, [30, 30, 34]); B(s * 1.97 - 0.03, 0.5, zz - 0.36, s * 1.97 + 0.03, 1.06, zz + 0.36, CR); }
    B(-1.8, 0.75, -5.7, 1.8, 1.15, 5.6, [56, 56, 62]);                                             // chassi
    B(-1.9, 1.15, -5.7, 1.9, 3.9, 2.3, V);                                                        // carroceria
    B(-1.86, 1.15, 2.4, 1.86, 4.3, 5.4, V);                                                       // cabine
    B(-1.6, 2.65, 5.38, 1.6, 3.95, 5.46, VIDRO, ACESO); B(-1.89, 2.75, 3.0, 1.89, 3.95, 5.0, VIDRO, ACESO);
    B(-1.93, 2.0, -5.72, 1.93, 2.32, 5.44, [250, 250, 250]);                                       // faixa branca
    for (let zz = -5.3; zz < 1.8; zz += 1.8) B(-1.93, 2.5, zz, 1.93, 3.7, zz + 1.6, [190, 194, 202]);   // portas de enrolar dos compartimentos
    B(-1.97, 0.6, 5.4, 1.97, 1.35, 5.85, CR);                                                     // para-choque
    B(-1.6, 1.55, 5.4, -0.95, 2.05, 5.5, [255, 246, 200], ACESO); B(0.95, 1.55, 5.4, 1.6, 2.05, 5.5, [255, 246, 200], ACESO);
    B(-0.8, 1.5, 5.4, 0.8, 2.4, 5.47, [170, 170, 176]);                                           // grade
    B(-1.4, 3.9, -5.5, 1.4, 4.4, -3.6, CR);                                                       // base giratória da escada
    for (const s of [-1, 1]) B(s * 0.95 - 0.12, 4.45, -6.2, s * 0.95 + 0.12, 4.72, 4.2, CR);     // escada
    for (let zz = -6.0; zz < 4.1; zz += 0.75) B(-0.85, 4.5, zz, 0.85, 4.64, zz + 0.12, CR);
    B(-1.1, 4.3, 3.6, 1.1, 4.45, 4.1, [90, 90, 96]);
    B(-1.45, 4.3, 4.55, -0.2, 4.7, 5.05, [255, 40, 40], ACESO); B(0.2, 4.3, 4.55, 1.45, 4.7, 5.05, [255, 40, 40], ACESO);   // giroflex
    B(1.93, 1.4, -0.4, 2.15, 2.0, 1.8, [236, 236, 236]);                                          // mangueira enrolada
  }
  // toldo listrado inclinado (x0..x1, preso na parede em z, desce "queda" até z + prof)
  function toldo(g, x0, x1, y, z, prof, queda, c1, c2) {
    const n = Math.max(2, Math.round((x1 - x0) / 0.7)), s = (x1 - x0) / n;
    for (let k = 0; k < n; k++) { const a = x0 + k * s, b = a + s, c = rgb(k % 2 ? c2 : c1);
      quad(g, [a, y, z], [b, y, z], [b, y - queda, z + prof], [a, y - queda, z + prof], c, 1);
      caixa(g, a, y - queda - 0.55, z + prof - 0.03, b, y - queda, z + prof + 0.03, c); }
    caixa(g, x0 - 0.06, y - 0.08, z, x1 + 0.06, y + 0.08, z + 0.12, FERRO);
  }
  function mesaGuardaSol(g, x, z, cor) {
    bloqA(x - 2.1, z - 0.6, x + 2.1, z + 0.6);
    cil(g, x, z, 0, 1.5, 0.12, 6, FERRO); cil(g, x, z, 1.5, 1.62, 1.0, 10, [250, 250, 250]);
    for (const s of [-1, 1]) { caixa(g, x + s * 1.55 - 0.4, 0, z - 0.4, x + s * 1.55 + 0.4, 0.95, z + 0.4, [132, 80, 44]);
      caixa(g, x + s * 1.95 - 0.08, 0.95, z - 0.4, x + s * 1.95 + 0.08, 2.0, z + 0.4, [132, 80, 44]); }
    cil(g, x, z, 1.62, 4.3, 0.07, 4, [226, 226, 226]); cil(g, x, z, 3.45, 4.55, 2.5, 8, cor, 0.08);
  }

  // 🏥 HOSPITAL: duas alas brancas com faixas verdes, torre central de vidro com cruz vermelha acesa, marquise, heliponto, ambulância e jardim
  function hospitalM(g, bx0, bz0, bx1, bz1, placas) {
    const cx = (bx0 + bx1) / 2, zb = bz0 + 1, zf = bz1 - 14, WB = [246, 246, 242], VERDE = [52, 168, 136], CZ = [198, 202, 208], VERM = [226, 38, 46];
    caixa(g, cx - 7.5, 0, zf, cx + 7.5, 0.06, bz1, [226, 224, 218]);                                   // caminho até a rua
    for (const [x0, x1, h, alt] of [[bx0 + 1, cx - 8, 11.4, 0], [cx + 8, bx1 - 1, 11.4, 1], [cx - 8, cx + 8, 16, 2]]) {
      const z1 = alt === 2 ? zf + 1 : zf;
      caixa(g, x0 - 0.2, 0, zb - 0.2, x1 + 0.2, 0.7, z1 + 0.2, CZ);
      caixa(g, x0, 0.7, zb, x1, h, z1, WB);
      caixa(g, x0 - 0.25, h, zb - 0.25, x1 + 0.25, h + 0.7, z1 + 0.25, [228, 230, 234]);             // platibanda
      for (let y = 4.0; y < h - 1; y += 3.6) caixa(g, x0 - 0.12, y, zb - 0.12, x1 + 0.12, y + 0.42, z1 + 0.12, VERDE);
      if (alt < 2) {
        for (let y = 1.6; y < h - 1.5; y += 3.6) {
          for (let x = x0 + 1.3; x + 1.9 < x1 - 0.6; x += 3.1) { caixa(g, x, y, z1, x + 1.9, y + 1.8, z1 + 0.12, VIDRO, ACESO); caixa(g, x, y, zb - 0.12, x + 1.9, y + 1.8, zb, VIDRO, ACESO); }
          const xs = alt === 0 ? x0 - 0.12 : x1;
          for (let z = zb + 1.5; z + 1.9 < z1 - 1; z += 3.1) caixa(g, xs, y, z, xs + 0.12, y + 1.8, z + 1.9, VIDRO, ACESO); }
        for (const [a, b] of [[x0 + 2, zb + 3], [x1 - 4.5, zb + 9]]) caixa(g, a, h, b, a + 2.4, h + 1.3, b + 1.8, [186, 190, 198]);   // ar-condicionado
      } else {
        caixa(g, cx - 5.5, 1.0, z1, cx + 5.5, 11.6, z1 + 0.14, [128, 196, 226], ACESO);              // fachada de vidro
        for (let x = cx - 5.5; x <= cx + 5.6; x += 2.75) caixa(g, x - 0.1, 1.0, z1, x + 0.1, 11.6, z1 + 0.2, WB);
        for (let y = 4.0; y < 12; y += 3.6) caixa(g, cx - 5.5, y, z1, cx + 5.5, y + 0.3, z1 + 0.2, WB);
        for (let y = 1.6; y < 15; y += 3.6) caixa(g, cx - 6, y, zb - 0.12, cx + 6, y + 1.8, zb, VIDRO, ACESO);
        caixa(g, cx - 0.65, 12.2, z1, cx + 0.65, 15.5, z1 + 0.36, VERM, ACESO); caixa(g, cx - 1.95, 13.2, z1, cx + 1.95, 14.5, z1 + 0.36, VERM, ACESO);   // cruz
      }
    }
    // heliponto no alto da torre
    const hz = (zb + zf + 1) / 2;
    cil(g, cx, hz, 16, 16.25, 6, 16, [74, 78, 88]); cil(g, cx, hz, 16.25, 16.3, 5.4, 16, [244, 200, 60]); cil(g, cx, hz, 16.3, 16.34, 4.9, 16, [74, 78, 88]);
    for (const s of [-1, 1]) caixa(g, cx + s * 1.5 - 0.35, 16.34, hz - 2.2, cx + s * 1.5 + 0.35, 16.4, hz + 2.2, [250, 250, 250]);
    caixa(g, cx - 1.5, 16.34, hz - 0.35, cx + 1.5, 16.4, hz + 0.35, [250, 250, 250]);
    // marquise da entrada
    caixa(g, cx - 7, 4.3, zf + 1, cx + 7, 4.9, zf + 7, WB); caixa(g, cx - 7.06, 4.3, zf + 6.9, cx + 7.06, 4.9, zf + 7.08, VERM);
    caixa(g, cx - 6.6, 4.2, zf + 1.4, cx + 6.6, 4.3, zf + 6.6, [255, 240, 200], ACESO);
    for (const s of [-1, 1]) cil(g, cx + s * 6.3, zf + 6.3, 0.06, 4.3, 0.32, 8, WB);
    caixa(g, cx - 2.7, 0.7, zf + 1.15, cx + 2.7, 3.9, zf + 1.22, [70, 80, 96]); caixa(g, cx - 2.5, 0.7, zf + 1.2, cx + 2.5, 3.7, zf + 1.28, [150, 214, 236], ACESO);
    caixa(g, cx - 0.06, 0.7, zf + 1.28, cx + 0.06, 3.7, zf + 1.32, [70, 80, 96]);
    caixa(g, cx - 7.2, 4.9, zf + 6.55, cx + 7.2, 7.1, zf + 7.0, VERDE); caixa(g, cx - 7.4, 7.1, zf + 6.5, cx + 7.4, 7.3, zf + 7.05, WB);
    placas.push({ txt: "HOSPITAL", x: cx, y: 5.3, z: zf + 7.2, larg: 14.4, cor: "#ffffff" });
    ambulancia(g, cx - 12, zf + 7.5, Math.PI / 2, [250, 250, 250], VERM);
    // jardim: arbustos na frente das alas, canteiros, bancos, postes e arvorezinhas
    for (const [a, b] of [[bx0 + 1, cx - 8], [cx + 8, bx1 - 1]]) for (let x = a + 1.5; x < b - 1; x += 3.2) arbustoF(g, x, zf + 1.4, 1.05, x);
    canteiroF(g, cx + 9.5, zf + 4, cx + 16.5, zf + 5.6, 3);
    banco(g, cx + 11, zf + 9); banco(g, cx + 15, zf + 9);
    for (const s of [-1, 1]) { posteJardim(g, cx + s * 8.5, bz1 - 2); arvoreBloco(g, cx + s * 16, bz1 - 3.5, 4.5, cx + s * 7); }
  }

  // 🥖 PADARIA: sobrado amarelo com vitrines e toldos listrados, janelas com venezianas verdes, letreiro com o pão gigante e mesinhas na calçada
  function padariaM(g, bx0, bz0, bx1, bz1, placas) {
    const x0 = bx0 + 2, x1 = bx1 - 2, z0 = bz0 + 2, zf = bz1 - 15, cx = (x0 + x1) / 2, PAR = [246, 204, 110], BR = [250, 248, 240], VERDE = [44, 124, 86], H1 = 5.4, Ht = 10;
    caixa(g, x0 - 0.3, 0, z0 - 0.3, x1 + 0.3, 0.55, zf + 0.3, [178, 98, 66]);                       // rodapé de cerâmica
    caixa(g, x0, 0.55, z0, x1, Ht, zf, PAR);
    caixa(g, x0 - 0.2, H1 - 0.2, z0 - 0.2, x1 + 0.2, H1 + 0.25, zf + 0.2, BR);                       // friso entre andares
    for (const [a, b] of [[x0, z0], [x1, z0], [x0, zf], [x1, zf]]) caixa(g, a - 0.3, 0.55, b - 0.3, a + 0.3, Ht, b + 0.3, BR);
    caixa(g, x0 - 0.45, Ht, z0 - 0.45, x1 + 0.45, Ht + 0.5, zf + 0.45, BR);                          // cornija
    telhadoQuatro(g, x0, z0, x1, zf, Ht + 0.45, false, false);
    caixa(g, x1 - 6, Ht + 1, z0 + 2.5, x1 - 4, Ht + 6, z0 + 4.5, [178, 98, 66]); caixa(g, x1 - 6.25, Ht + 6, z0 + 2.25, x1 - 3.75, Ht + 6.4, z0 + 4.75, [120, 120, 126]);   // chaminé do forno
    // térreo: 4 vitrines com toldo listrado + porta no meio
    for (const a of [x0 + 3.6, x0 + 10.2, x1 - 10.2, x1 - 3.6]) {
      caixa(g, a - 2.6, 0.55, zf, a + 2.6, 4.2, zf + 0.12, BR); caixa(g, a - 2.2, 1.2, zf, a + 2.2, 3.9, zf + 0.17, [255, 224, 156], ACESO);
      caixa(g, a - 0.05, 1.2, zf, a + 0.05, 3.9, zf + 0.22, BR);
      caixa(g, a - 2.4, 0.55, zf + 0.12, a + 2.4, 1.2, zf + 0.75, BR);                               // balcão da vitrine com pães
      for (let k = 0; k < 4; k++) elip(g, a - 1.6 + k * 1.07, 1.42, zf + 0.45, 0.45, 0.24, 0.28, 0.3, [212, 146, 66]);
      toldo(g, a - 2.8, a + 2.8, H1 - 0.35, zf + 0.12, 2.2, 1.1, [214, 52, 48], [250, 246, 238]);
    }
    caixa(g, cx - 1.9, 0.55, zf, cx + 1.9, 4.3, zf + 0.12, BR); caixa(g, cx - 1.5, 0.55, zf + 0.12, cx + 1.5, 3.95, zf + 0.2, [132, 76, 40]);
    for (const s of [-1, 1]) caixa(g, cx + s * 0.75 - 0.5, 2.1, zf + 0.2, cx + s * 0.75 + 0.5, 3.6, zf + 0.25, [255, 224, 156], ACESO);
    for (const s of [-1, 1]) lampadaParede(g, cx + s * 2.6, 3.4, zf);
    caixa(g, cx - 2.4, 0, zf + 0.2, cx + 2.4, 0.3, zf + 1.4, [214, 206, 192]);                       // degrau
    // 1º andar: janelas com venezianas verdes; a do meio com sacadinha
    for (let a = x0 + 3.4; a < x1 - 2; a += 6.15) {
      caixa(g, a - 1.25, 6.2, zf, a + 1.25, 9.1, zf + 0.12, BR); caixa(g, a - 0.95, 6.4, zf, a + 0.95, 8.9, zf + 0.16, VIDRO, ACESO);
      for (const s of [-1, 1]) caixa(g, a + s * 1.7 - 0.42, 6.3, zf, a + s * 1.7 + 0.42, 9.0, zf + 0.22, VERDE);
      caixa(g, a - 1.55, 5.95, zf, a + 1.55, 6.2, zf + 0.55, BR);
      if (Math.abs(a - cx) < 3) { caixa(g, a - 2.2, 5.95, zf, a + 2.2, 6.15, zf + 1.3, BR);
        for (let b = a - 2.1; b <= a + 2.11; b += 0.35) caixa(g, b - 0.04, 6.15, zf + 1.2, b + 0.04, 7.1, zf + 1.28, FERRO);
        caixa(g, a - 2.2, 7.05, zf + 1.18, a + 2.2, 7.18, zf + 1.3, FERRO); } }
    for (const xs of [x0, x1]) for (const b of [z0 + 4, zf - 4]) { const s = xs === x0 ? -1 : 1;
      caixa(g, xs + (s < 0 ? -0.14 : 0), 6.4, b - 0.95, xs + (s > 0 ? 0.14 : 0), 8.9, b + 0.95, VIDRO, ACESO);
      caixa(g, xs + (s < 0 ? -0.14 : 0), 1.6, b - 0.95, xs + (s > 0 ? 0.14 : 0), 3.9, b + 0.95, [255, 224, 156], ACESO); }
    // letreiro em cima com o pão francês gigante
    const ly = Ht + 0.5, lz = zf + 0.9;
    for (const s of [-1, 1]) caixa(g, cx + s * 5.5 - 0.15, ly, lz - 0.15, cx + s * 5.5 + 0.15, ly + 1.2, lz + 0.15, FERRO);
    caixa(g, cx - 7.2, ly + 1.0, lz - 0.25, cx + 7.2, ly + 3.6, lz + 0.05, [214, 170, 70]); caixa(g, cx - 6.9, ly + 1.25, lz - 0.2, cx + 6.9, ly + 3.35, lz + 0.12, [126, 62, 32]);
    elip(g, cx, ly + 4.7, lz - 0.1, 3.4, 1.15, 1.5, 0, [212, 146, 66]);
    for (let k = -1; k <= 1; k++) elip(g, cx + k * 1.5, ly + 5.6, lz - 0.1, 0.75, 0.2, 0.42, 0.5, [242, 204, 136]);
    placas.push({ txt: "PADARIA", x: cx, y: ly + 1.6, z: lz + 0.4, larg: 13.8 });
    // calçada com mesinhas e guarda-sóis, floreiras e um quadro de cardápio
    let k = 0; for (const mz of [zf + 6.2, zf + 11.5]) for (const mx of [x0 + 4, x0 + 11, x1 - 11, x1 - 4]) mesaGuardaSol(g, mx, mz, k++ % 2 ? [44, 124, 86] : [214, 52, 48]);
    for (const a of [x0 - 1, cx - 3.5, x1 - 6]) if (Math.abs(a + 2.5 - cx) > 3) canteiroF(g, a, bz1 - 1.6, a + 5, bz1 - 0.6, a);
    caixaR(g, cx + 3.4, 0, zf + 2.2, 0.3, -0.7, 0, -0.12, 0.7, 1.9, 0.12, [40, 44, 48]); caixaR(g, cx + 3.4, 0, zf + 2.2, 0.3, -0.55, 0.3, 0.12, 0.55, 1.7, 0.16, [250, 250, 250]);
  }

  // 🚒 BOMBEIROS: quartel de tijolo com 3 portões (um aberto), torre de treino com sirene, letreiro, caminhão de bombeiro e carro de resgate no pátio
  function bombeirosM(g, bx0, bz0, bx1, bz1, placas) {
    const TIJ = [190, 62, 48], BR = [248, 246, 240], x0 = bx0 + 0.5, x1 = bx1 - 0.5, z0 = bz0 + 0.5, zf = bz1 - 0.5, xt = x1 - 8.5, H1 = 6.4, Ht = 10.6, VERM = [214, 36, 32];
    caixa(g, x0 - 0.2, 0, z0 - 0.2, x1 + 0.2, 0.5, zf + 0.2, [176, 176, 180]);
    caixa(g, x0, 0.5, z0, x1, Ht, zf, TIJ);
    caixa(g, x0 - 0.2, H1 - 0.2, z0 - 0.2, x1 + 0.2, H1 + 0.25, zf + 0.2, BR);
    for (const [a, b] of [[x0, z0], [x1, z0], [x0, zf], [x1, zf], [xt, zf]]) caixa(g, a - 0.3, 0.5, b - 0.3, a + 0.3, Ht, b + 0.3, BR);
    caixa(g, x0 - 0.4, Ht, z0 - 0.4, x1 + 0.4, Ht + 0.7, zf + 0.4, BR);
    // 3 portões
    const wP = (xt - x0) / 3, portas = [];
    for (let k = 0; k < 3; k++) { const a = x0 + wP * (k + 0.5); portas.push(a);
      caixa(g, a - 3.2, 0, zf, a + 3.2, 5.7, zf + 0.15, BR);
      if (k === 1) { caixa(g, a - 2.8, 0.04, zf + 0.15, a + 2.8, 5.3, zf + 0.2, [36, 32, 38]); caixa(g, a - 2.8, 4.5, zf + 0.2, a + 2.8, 5.3, zf + 0.28, [226, 228, 234]);
        caixa(g, a - 2.6, 5.0, zf + 0.28, a + 2.6, 5.15, zf + 0.32, [255, 238, 190], ACESO); }
      else for (let y = 0.1, r = 0; y < 5.2; y += 0.75, r++) caixa(g, a - 2.8, y, zf + 0.15, a + 2.8, y + 0.72, zf + 0.2 + (r % 2) * 0.04, r === 4 ? VIDRO : r % 2 ? [214, 216, 222] : [236, 236, 240], r === 4 ? ACESO : undefined);
      caixa(g, a - 0.9, 5.75, zf + 0.15, a + 0.9, 6.15, zf + 0.25, [244, 200, 40]);                  // plaquinha com número
      caixa(g, a - 3.2, 0.06, zf + 0.6, a - 3.0, 0.1, bz1 + 14, [244, 200, 40]); caixa(g, a + 3.0, 0.06, zf + 0.6, a + 3.2, 0.1, bz1 + 14, [244, 200, 40]);   // faixas no pátio
    }
    // escritório (porta e janelas) do lado da torre
    const xo = (xt + x1) / 2;
    caixa(g, xo - 1.4, 0.5, zf, xo + 1.4, 4.0, zf + 0.12, BR); caixa(g, xo - 1.1, 0.5, zf + 0.12, xo + 1.1, 3.7, zf + 0.2, [120, 70, 40]); lampadaParede(g, xo + 2.2, 3.2, zf);
    // janelas do 1º andar
    for (let a = x0 + 2.4; a < x1 - 1.5; a += 3.6) { caixa(g, a - 1.1, 7.0, zf, a + 1.1, 9.6, zf + 0.12, BR); caixa(g, a - 0.85, 7.2, zf, a + 0.85, 9.4, zf + 0.16, VIDRO, ACESO);
      caixa(g, a - 1.1, 7.0, z0 - 0.12, a + 1.1, 9.6, z0, VIDRO, ACESO); }
    for (const xs of [x0 - 0.12, x1]) for (let b = z0 + 2.5; b < zf - 1.5; b += 4) caixa(g, xs, 7.2, b - 0.85, xs + 0.12, 9.4, b + 0.85, VIDRO, ACESO);
    // letreiro vermelho no alto
    const gx = (x0 + xt) / 2;
    caixa(g, gx - 8.5, Ht + 0.7, zf - 0.3, gx + 8.5, Ht + 3.2, zf + 0.05, BR); caixa(g, gx - 8.2, Ht + 0.95, zf - 0.25, gx + 8.2, Ht + 2.95, zf + 0.12, VERM, ACESO);
    placas.push({ txt: "BOMBEIROS", x: gx, y: Ht + 1.3, z: zf + 0.5, larg: 16.4, cor: "#ffffff" });
    // torre de treino com mirante e sirene
    const tx0 = xt + 0.8, tx1 = x1 - 0.6, tz0 = z0 + 0.6, tz1 = z0 + 7.2, tcx = (tx0 + tx1) / 2, tcz = (tz0 + tz1) / 2, TH = 21;
    caixa(g, tx0, Ht, tz0, tx1, TH, tz1, TIJ);
    for (const [a, b] of [[tx0, tz0], [tx1, tz0], [tx0, tz1], [tx1, tz1]]) caixa(g, a - 0.25, Ht, b - 0.25, a + 0.25, TH, b + 0.25, BR);
    for (let y = Ht + 1.5; y < TH - 1.5; y += 3) { caixa(g, tcx - 0.8, y, tz1, tcx + 0.8, y + 1.8, tz1 + 0.14, VIDRO, ACESO); caixa(g, tx1, y, tcz - 0.8, tx1 + 0.14, y + 1.8, tcz + 0.8, VIDRO, ACESO); }
    caixa(g, tx0 - 0.5, TH, tz0 - 0.5, tx1 + 0.5, TH + 0.4, tz1 + 0.5, BR);
    for (const [a, b] of [[tx0, tz0], [tx1, tz0], [tx0, tz1], [tx1, tz1]]) caixa(g, a - 0.18, TH + 0.4, b - 0.18, a + 0.18, TH + 2.8, b + 0.18, BR);
    caixa(g, tx0 - 0.4, TH + 0.4, tz1 + 0.3, tx1 + 0.4, TH + 1.4, tz1 + 0.4, FERRO);
    const yt = TH + 2.8, A = [tx0 - 0.8, yt, tz0 - 0.8], Bq = [tx1 + 0.8, yt, tz0 - 0.8], Cq = [tx1 + 0.8, yt, tz1 + 0.8], D = [tx0 - 0.8, yt, tz1 + 0.8], P = [tcx, yt + 2.4, tcz];
    tri(g, A, Bq, P, VERM); tri(g, Bq, Cq, P, [180, 30, 28]); tri(g, Cq, D, P, VERM); tri(g, D, A, P, [180, 30, 28]);
    caixa(g, tcx - 0.45, TH + 0.4, tcz - 0.45, tcx + 0.45, TH + 1.3, tcz + 0.45, [255, 50, 40], ACESO);   // sirene
    caixa(g, tx0 + 0.3, Ht + 0.5, tz1, tx0 + 0.5, TH - 1, tz1 + 0.5, [236, 236, 236]);                   // mangueira pendurada secando
    // mastro com bandeira
    cil(g, x1 + 1.2, zf + 3, 0, 13, 0.13, 6, [216, 216, 220]); caixa(g, x1 + 1.35, 10.6, zf + 2.95, x1 + 4.9, 12.8, zf + 3.05, VERM); caixa(g, x1 + 2.5, 11.3, zf + 2.9, x1 + 3.7, 12.1, zf + 3.1, [250, 250, 250]);
    // veículos e detalhes do pátio
    caminhaoBombeiro(g, portas[1], zf + 7.6, 0);
    ambulancia(g, portas[2], zf + 6.2, 0, VERM, [250, 250, 250]);
    for (const [a, b] of [[x0 + 1.2, bz1 + 20.5], [x1 - 1.2, bz1 + 20.5]]) { bloqA(a - 0.5, b - 0.5, a + 0.5, b + 0.5); cil(g, a, b, 0, 1.15, 0.34, 8, VERM); bola(g, a, 1.2, b, 0.36, 0.7, VERM, 2);
      caixa(g, a - 0.62, 0.55, b - 0.13, a + 0.62, 0.8, b + 0.13, [236, 236, 236]); }                  // hidrantes
    for (const a of [portas[0] - 1.5, portas[0], portas[0] + 1.5]) { cil(g, a, zf + 9, 0, 1.0, 0.42, 6, [244, 112, 32], 0.07); caixa(g, a - 0.45, 0, zf + 8.55, a + 0.45, 0.12, zf + 9.45, [244, 112, 32]); }   // cones
  }
  // ---------- peças extras dos prédios ----------
  // telhado de 4 águas em qualquer direção (cumeeira no lado mais comprido)
  function telhado4(g, x0, z0, x1, z1, y, cor, k, o) {
    cor = rgb(cor || TELHA_BARRO); k = k || 0.55; o = o === undefined ? 0.6 : o; const esc = escurece(cor, 0.82);
    const xa = x0 - o, xb = x1 + o, za = z0 - o, zb = z1 + o, A = [xa, y, za], B = [xb, y, za], C = [xb, y, zb], D = [xa, y, zb];
    if (xb - xa >= zb - za) { const r = (zb - za) / 2, yr = y + r * k, mz = (za + zb) / 2, E = [xa + r, yr, mz], F = [xb - r, yr, mz];
      quad(g, A, B, F, E, cor, 1); quad(g, D, C, F, E, cor, 1); tri(g, A, D, E, esc); tri(g, B, C, F, esc);
      if (F[0] > E[0]) caixa(g, E[0], yr - 0.1, mz - 0.2, F[0], yr + 0.15, mz + 0.2, esc); }
    else { const r = (xb - xa) / 2, yr = y + r * k, mx = (xa + xb) / 2, E = [mx, yr, za + r], F = [mx, yr, zb - r];
      quad(g, A, D, F, E, cor, 1); quad(g, B, C, F, E, cor, 1); tri(g, A, B, E, esc); tri(g, D, C, F, esc);
      if (F[2] > E[2]) caixa(g, mx - 0.2, yr - 0.1, E[2], mx + 0.2, yr + 0.15, F[2], esc); }
  }
  // disco em pé virado para +Z (relógio, rosácea); cores = lista (fatias alternadas)
  function disco(g, cx, cy, z, r, n, cores, al) { cores = cores.map(rgb);
    for (let k = 0; k < n; k++) { const a = k / n * 6.2832, b = (k + 1) / n * 6.2832;
      tri(g, [cx, cy, z], [cx + Math.cos(a) * r, cy + Math.sin(a) * r, z], [cx + Math.cos(b) * r, cy + Math.sin(b) * r, z], cores[k % cores.length], al); } }
  // meia-lua (topo de arco) virada para +Z
  function arcoZ(g, cx, y, z, r, cor, al) { cor = rgb(cor); for (let k = 0; k < 8; k++) { const a = k / 8 * Math.PI, b = (k + 1) / 8 * Math.PI;
    tri(g, [cx, y, z], [cx + Math.cos(a) * r, y + Math.sin(a) * r, z], [cx + Math.cos(b) * r, y + Math.sin(b) * r, z], cor, al); } }
  function relogio(g, cx, cy, z, r) { disco(g, cx, cy, z, r + 0.25, 16, [[200, 160, 60]]); disco(g, cx, cy, z + 0.03, r, 16, [[252, 250, 240]]);
    caixa(g, cx - 0.06, cy, z + 0.05, cx + 0.06, cy + r * 0.75, z + 0.1, [40, 40, 46]); caixa(g, cx, cy - 0.06, z + 0.05, cx + r * 0.55, cy + 0.06, z + 0.1, [40, 40, 46]); }
  function bandeira(g, x, z, h, cores) {                         // mastro com bandeira (cores: [fundo, meio])
    cil(g, x, z, 0, h, 0.13, 6, [216, 216, 220]); caixa(g, x + 0.15, h - 2.4, z - 0.05, x + 3.7, h - 0.2, z + 0.05, cores[0]);
    if (cores[1]) caixa(g, x + 1.1, h - 1.8, z - 0.08, x + 2.75, h - 0.8, z + 0.08, cores[1]); if (cores[2]) caixa(g, x + 1.6, h - 1.55, z - 0.1, x + 2.25, h - 1.05, z + 0.1, cores[2]); }
  const BRASIL = [[0, 150, 60], [250, 214, 30], [30, 60, 160]], AVAI = [[30, 90, 200], [250, 250, 250]];
  // carro simples (frente para +Z); giro = cores do giroflex (viatura)
  function carroF(g, x, z, ang, cor, faixa, giro) {
    bloqR(x, z, ang, -1.7, -3.5, 1.7, 3.5);
    const B = (a, b, c, d, e, f, k, al) => caixaR(g, x, 0, z, ang, a, b, c, d, e, f, k, al);
    for (const [a, b] of [[-1.5, -2.2], [1.5, -2.2], [-1.5, 2.2], [1.5, 2.2]]) B(a - 0.32, 0, b - 0.62, a + 0.32, 1.24, b + 0.62, [30, 30, 36]);
    B(-1.65, 0.45, -3.4, 1.65, 1.6, 3.4, cor); B(-1.45, 1.6, -1.9, 1.45, 2.75, 1.3, cor);
    B(-1.3, 1.7, 1.28, 1.3, 2.65, 1.36, VIDRO, ACESO); B(-1.3, 1.7, -1.98, 1.3, 2.65, -1.9, VIDRO); B(-1.48, 1.75, -1.6, 1.48, 2.6, 1.0, VIDRO);
    if (faixa) B(-1.68, 0.9, -3.42, 1.68, 1.25, 3.42, faixa);
    B(-1.5, 0.9, 3.38, -0.8, 1.3, 3.45, [255, 246, 200], ACESO); B(0.8, 0.9, 3.38, 1.5, 1.3, 3.45, [255, 246, 200], ACESO);
    B(-1.5, 0.9, -3.45, -0.8, 1.3, -3.38, [220, 40, 40]); B(0.8, 0.9, -3.45, 1.5, 1.3, -3.38, [220, 40, 40]);
    if (giro) { B(-1.1, 2.75, -0.5, -0.05, 3.1, 0.1, giro[0], ACESO); B(0.05, 2.75, -0.5, 1.1, 3.1, 0.1, giro[1], ACESO); }
  }
  function onibusEscolar(g, x, z, ang) {
    bloqR(x, z, ang, -2, -6, 2, 6.3);
    const B = (a, b, c, d, e, f, k, al) => caixaR(g, x, 0, z, ang, a, b, c, d, e, f, k, al), AM = [250, 196, 30];
    for (const zz of [-3.8, 3.6]) for (const s of [-1, 1]) B(s * 1.6 - 0.4, 0, zz - 0.75, s * 1.6 + 0.4, 1.5, zz + 0.75, [30, 30, 34]);
    B(-1.9, 0.6, -5.8, 1.9, 4.3, 4.6, AM); B(-1.8, 0.6, 4.6, 1.8, 2.4, 6.2, AM); B(-1.92, 1.5, -5.8, 1.92, 1.8, 6.2, [30, 30, 34]);
    for (let zz = -5.2; zz < 4.2; zz += 1.6) B(-1.93, 2.4, zz, 1.93, 3.6, zz + 1.25, VIDRO, ACESO);
    B(-1.6, 2.5, 4.58, 1.6, 4.0, 4.65, VIDRO, ACESO); B(-1.5, 1.1, 6.18, -0.9, 1.6, 6.25, [255, 246, 200], ACESO); B(0.9, 1.1, 6.18, 1.5, 1.6, 6.25, [255, 246, 200], ACESO);
    B(-0.9, 4.3, -1.0, 0.9, 4.7, 1.0, [250, 250, 250]);
  }
  function moto(g, x, z, ang, cor) { bloqR(x, z, ang, -0.5, -1.6, 0.5, 1.5); const B = (a, b, c, d, e, f, k) => caixaR(g, x, 0, z, ang, a, b, c, d, e, f, k);
    B(-0.15, 0, -1.3, 0.15, 0.9, -0.5, [30, 30, 34]); B(-0.15, 0, 0.6, 0.15, 0.9, 1.4, [30, 30, 34]); B(-0.35, 0.7, -1.1, 0.35, 1.35, 1.0, cor);
    B(-0.3, 1.35, -0.9, 0.3, 1.55, 0.1, [40, 40, 46]); B(-0.7, 1.6, 0.9, 0.7, 1.7, 1.0, [60, 60, 66]); B(-0.6, 1.3, -1.6, 0.6, 2.2, -0.8, [240, 120, 30]); }   // baú de entrega
  function alambrado(g, x0, z0, x1, z1, h) {                     // cerca de tela em volta de uma quadra (com portão de 4 no lado de cima)
    const P = [120, 126, 136], T = [168, 176, 186], cx = (x0 + x1) / 2;
    for (const [a, b, c, d] of [[x0, z0, cx - 2, z0], [cx + 2, z0, x1, z0], [x0, z1, x1, z1], [x0, z0, x0, z1], [x1, z0, x1, z1]]) {
      bloqA(a - 0.3, b - 0.3, c + 0.3, d + 0.3);
      const n = Math.max(1, Math.round(Math.hypot(c - a, d - b) / 3));
      for (let k = 0; k <= n; k++) { const px = a + (c - a) * k / n, pz = b + (d - b) * k / n; caixa(g, px - 0.1, 0, pz - 0.1, px + 0.1, h, pz + 0.1, P); }
      caixa(g, Math.min(a, c) - 0.06, h - 0.12, Math.min(b, d) - 0.06, Math.max(a, c) + 0.06, h, Math.max(b, d) + 0.06, P);
      for (let y = 0.6; y < h - 0.2; y += 0.6) caixa(g, Math.min(a, c) - 0.02, y, Math.min(b, d) - 0.02, Math.max(a, c) + 0.02, y + 0.04, Math.max(b, d) + 0.02, T); }
  }
  function cesta(g, x, z, s) {                                    // tabela de basquete (s = lado que olha: +1/-1 em Z)
    caixa(g, x - 0.15, 0, z - 0.15, x + 0.15, 5.4, z + 0.15, [80, 84, 92]); caixa(g, x - 1.4, 4.4, z + s * 0.6, x + 1.4, 6.2, z + s * 0.75, [250, 250, 250]);
    caixa(g, x - 0.6, 4.7, z + s * 0.62, x + 0.6, 5.5, z + s * 0.78, [220, 60, 50]); caixa(g, x - 0.45, 4.55, z + s * 0.8, x + 0.45, 4.62, z + s * 1.6, [240, 110, 30]); }
  function linhasQuadra(g, x0, z0, x1, z1, cor) { const L = (a, b, c, d) => caixa(g, a, 0.07, b, c, 0.1, d, cor);
    L(x0, z0, x1, z0 + 0.15); L(x0, z1 - 0.15, x1, z1); L(x0, z0, x0 + 0.15, z1); L(x1 - 0.15, z0, x1, z1); L(x0, (z0 + z1) / 2 - 0.08, x1, (z0 + z1) / 2 + 0.08);
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2; for (let k = 0; k < 14; k++) { const a = k / 14 * 6.283; L(cx + Math.cos(a) * 2.2 - 0.12, cz + Math.sin(a) * 2.2 - 0.12, cx + Math.cos(a) * 2.2 + 0.12, cz + Math.sin(a) * 2.2 + 0.12); } }
  function letreiro(g, placas, cx, y, z, larg, fundo, borda, txt, aceso) {     // placa colorida com o nome por cima
    caixa(g, cx - larg / 2 - 0.25, y - 0.25, z - 0.3, cx + larg / 2 + 0.25, y + 2.35, z + 0.02, borda);
    caixa(g, cx - larg / 2, y, z - 0.25, cx + larg / 2, y + 2.1, z + 0.1, fundo, aceso ? ACESO : undefined);
    placas.push({ txt, x: cx, y: y + 0.45, z: z + 0.35, larg, nx: 0, nz: 1 });
  }
  function janelasFrente(g, x0, x1, z, ys, passo, larg, alt, moldura) {
    for (const y of ys) for (let x = x0; x + larg <= x1; x += passo) { if (moldura) caixa(g, x - 0.2, y - 0.2, z, x + larg + 0.2, y + alt + 0.2, z + 0.12, moldura); caixa(g, x, y, z, x + larg, y + alt, z + 0.17, VIDRO, ACESO); } }
  function janelasLado(g, xs, z0, z1, ys, passo, larg, alt) { for (const y of ys) for (let z = z0; z + larg <= z1; z += passo) caixa(g, xs - 0.12, y, z, xs + 0.12, y + alt, z + larg, VIDRO, ACESO); }

  // 🏛️ MERCADO PÚBLICO: prédio amarelo em volta de um pátio, torreões nos cantos com telhado de pirâmide, arcos no térreo e portal na frente
  function mercadoM(g, bx0, bz0, bx1, bz1, placas) {
    const OC = [240, 192, 92], BR = [252, 248, 236], x0 = bx0 + 0.5, x1 = bx1 - 0.5, z0 = bz0 + 0.5, z1 = bz1 - 0.5, A = 7, H = 7.6, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    caixa(g, x0 + A, 0, z0 + A, x1 - A, 0.06, z1 - A, [204, 198, 186]);
    for (const [a, b, c, d] of [[x0, z0, x1, z0 + A], [x0, z1 - A, x1, z1], [x0, z0 + A, x0 + A, z1 - A], [x1 - A, z0 + A, x1, z1 - A]]) {
      caixa(g, a, 0, b, c, 0.6, d, [178, 98, 66]); caixa(g, a, 0.6, b, c, H, d, OC);
      caixa(g, a - 0.15, 3.8, b - 0.15, c + 0.15, 4.2, d + 0.15, BR); caixa(g, a - 0.3, H, b - 0.3, c + 0.3, H + 0.5, d + 0.3, BR);
      telhado4(g, a, b, c, d, H + 0.45, TELHA_BARRO, 0.5); }
    // arcos no térreo e janelas em cima (frente e fundos)
    for (let x = x0 + 12; x < x1 - 11; x += 4.4) { if (Math.abs(x - cx) < 5) continue;
      for (const [z, s] of [[z1, 1], [z0, -1]]) { const zz = s > 0 ? z + 0.02 : z - 0.14;
        caixa(g, x - 1.15, 0.6, zz, x + 1.15, 2.6, zz + 0.12, [96, 62, 40]); arcoZ(g, x, 2.6, s > 0 ? zz + 0.12 : zz, 1.15, [96, 62, 40]);
        caixa(g, x - 0.75, 4.8, zz, x + 0.75, 6.6, zz + 0.12, BR); caixa(g, x - 0.55, 5.0, zz, x + 0.55, 6.4, zz + 0.16, VIDRO, ACESO); } }
    janelasLado(g, x0, z0 + 11, z1 - 11, [4.8], 4.4, 1.2, 1.8); janelasLado(g, x1, z0 + 11, z1 - 11, [4.8], 4.4, 1.2, 1.8);
    // torreões
    for (const [a, b] of [[x0 - 1, z0 - 1], [x1 - 9, z0 - 1], [x0 - 1, z1 - 9], [x1 - 9, z1 - 9]]) {
      caixa(g, a, 0, b, a + 10, 0.6, b + 10, [178, 98, 66]); caixa(g, a + 0.2, 0.6, b + 0.2, a + 9.8, 11, b + 9.8, OC);
      for (const y of [3.8, 7.6]) caixa(g, a, y, b, a + 10, y + 0.45, b + 10, BR); caixa(g, a - 0.3, 11, b - 0.3, a + 10.3, 11.6, b + 10.3, BR);
      for (const y of [4.8, 8.4]) { caixa(g, a + 3.6, y, b + 9.8, a + 6.4, y + 2.2, b + 9.95, VIDRO, ACESO); caixa(g, a + 9.8, y, b + 3.6, a + 9.95, y + 2.2, b + 6.4, VIDRO, ACESO); caixa(g, a + 0.05, y, b + 3.6, a + 0.2, y + 2.2, b + 6.4, VIDRO, ACESO); }
      telhado4(g, a + 0.2, b + 0.2, a + 9.8, b + 9.8, 11.55, [196, 92, 60], 0.95, 0.5); cil(g, a + 5, b + 5, 16, 17.4, 0.12, 4, [200, 160, 60]); }
    // portal da frente
    caixa(g, cx - 5, 0, z1 - 0.4, cx + 5, H + 3, z1 + 0.6, BR); caixa(g, cx - 4.5, 0.6, z1 - 0.3, cx + 4.5, H + 2.6, z1 + 0.65, OC);
    caixa(g, cx - 2.2, 0.02, z1 + 0.6, cx + 2.2, 3.6, z1 + 0.72, [70, 46, 30]); arcoZ(g, cx, 3.6, z1 + 0.72, 2.2, [70, 46, 30]);
    tri(g, [cx - 5.4, H + 3, z1 + 0.62], [cx + 5.4, H + 3, z1 + 0.62], [cx, H + 5.6, z1 + 0.62], BR); tri(g, [cx - 5.4, H + 3, z1 - 0.4], [cx + 5.4, H + 3, z1 - 0.4], [cx, H + 5.6, z1 - 0.4], BR);
    quad(g, [cx - 5.4, H + 3, z1 - 0.4], [cx - 5.4, H + 3, z1 + 0.62], [cx, H + 5.6, z1 + 0.62], [cx, H + 5.6, z1 - 0.4], rgb([196, 92, 60]), 1);
    quad(g, [cx + 5.4, H + 3, z1 - 0.4], [cx + 5.4, H + 3, z1 + 0.62], [cx, H + 5.6, z1 + 0.62], [cx, H + 5.6, z1 - 0.4], rgb([196, 92, 60]), 1);
    relogio(g, cx, H + 3.9, z1 + 0.68, 0.9);
    letreiro(g, placas, cx, 5.0, z1 + 0.95, 9.6, [120, 62, 32], [214, 170, 70], "MERCADO PÚBLICO");
    // bancas no pátio
    const cores = [[214, 52, 48], [44, 124, 86], [40, 110, 200], [240, 150, 40]];
    [[cx - 7, cz - 5], [cx + 7, cz - 5], [cx - 7, cz + 5], [cx + 7, cz + 5]].forEach(([a, b], k) => {
      bloqA(a - 2.6, b - 1.2, a + 2.6, b + 1); caixa(g, a - 2.4, 0, b - 1, a + 2.4, 1.3, b + 1, [150, 96, 56]); for (let q = 0; q < 4; q++) bola(g, a - 1.8 + q * 1.2, 1.5, b, 0.45, 0.7, [[230, 80, 60], [250, 200, 60], [120, 190, 70], [240, 140, 40]][(q + k) % 4], q + k);
      for (const s of [-1, 1]) caixa(g, a + s * 2.2 - 0.08, 0, b - 0.9, a + s * 2.2 + 0.08, 3.4, b - 0.75, FERRO);
      toldo(g, a - 2.6, a + 2.6, 3.6, b - 1.2, 2.6, 0.6, cores[k], [250, 246, 238]); });
    for (const s of [-1, 1]) for (const zz of [z1 + 2.2]) { posteJardim(g, cx + s * 8, zz); }
  }

  // ⛪ CATEDRAL: nave com telhado de duas águas, vitrais coloridos, fachada com frontão, rosácea, torre com relógio e cruz dourada
  function catedralM(g, bx0, bz0, bx1, bz1, placas, R) {
    const CR = [246, 234, 204], BR = [252, 250, 244], x0 = bx0 + 1.5, x1 = bx1 - 1.5, z0 = bz0 + 1, zf = bz1 - 5, cx = (x0 + x1) / 2, H = 11, TE = [150, 74, 58];
    caixa(g, x0 - 0.4, 0, z0 - 0.4, x1 + 0.4, 0.8, zf, [214, 206, 190]);
    caixa(g, x0, 0.8, z0, x1, H, zf, CR); caixa(g, x0 - 0.3, H, z0 - 0.3, x1 + 0.3, H + 0.5, zf, BR);
    const ya = H + 0.45, yr = H + 6;
    quad(g, [x0 - 0.8, ya, z0 - 0.8], [x0 - 0.8, ya, zf], [cx, yr, zf], [cx, yr, z0 - 0.8], rgb(TE), 1); quad(g, [x1 + 0.8, ya, z0 - 0.8], [x1 + 0.8, ya, zf], [cx, yr, zf], [cx, yr, z0 - 0.8], rgb(TE), 1);
    tri(g, [x0, ya, z0 - 0.05], [x1, ya, z0 - 0.05], [cx, yr - 0.3, z0 - 0.05], CR);
    const VIT = [[220, 60, 60], [60, 110, 220], [240, 196, 50], [70, 170, 90]];
    for (let z = z0 + 2.5, k = 0; z < zf - 3; z += 4.4, k++) {
      for (const [xs, s] of [[x0, -1], [x1, 1]]) { caixa(g, xs + (s < 0 ? -0.9 : 0), 0.8, z - 0.5, xs + (s > 0 ? 0.9 : 0), 7.5, z + 0.5, BR);   // contraforte
        caixa(g, xs + (s < 0 ? -0.14 : 0), 3, z + 1.1, xs + (s > 0 ? 0.14 : 0), 8.6, z + 3.1, [60, 56, 80]);
        for (let q = 0; q < 3; q++) caixa(g, xs + (s < 0 ? -0.2 : 0), 3.3 + q * 1.8, z + 1.3, xs + (s > 0 ? 0.2 : 0), 4.9 + q * 1.8, z + 2.9, VIT[(k + q) % 4], ACESO); } }
    // fachada
    const zF = zf, zF1 = zf + 1.3;
    caixa(g, x0 - 1.2, 0.8, zF, x1 + 1.2, H + 2.5, zF1, BR); caixa(g, x0 - 0.7, 0.8, zF + 0.2, x1 + 0.7, H + 2.2, zF1 + 0.05, CR);
    for (const x of [x0 - 0.7, x0 + 3, x1 - 3.6, x1 + 0.1]) caixa(g, x, 0.8, zF1, x + 0.6, H + 2.2, zF1 + 0.2, BR);   // pilastras
    tri(g, [x0 - 1.6, H + 2.5, zF1 + 0.1], [x1 + 1.6, H + 2.5, zF1 + 0.1], [cx, H + 6.3, zF1 + 0.1], BR); tri(g, [x0 - 1.6, H + 2.5, zF], [x1 + 1.6, H + 2.5, zF], [cx, H + 6.3, zF], BR);
    quad(g, [x0 - 1.6, H + 2.5, zF], [x0 - 1.6, H + 2.5, zF1 + 0.1], [cx, H + 6.3, zF1 + 0.1], [cx, H + 6.3, zF], rgb(TE), 1);
    quad(g, [x1 + 1.6, H + 2.5, zF], [x1 + 1.6, H + 2.5, zF1 + 0.1], [cx, H + 6.3, zF1 + 0.1], [cx, H + 6.3, zF], rgb(TE), 1);
    caixa(g, cx - 2.1, 0.8, zF1 + 0.05, cx + 2.1, 5.2, zF1 + 0.15, [110, 64, 36]); arcoZ(g, cx, 5.2, zF1 + 0.15, 2.1, [110, 64, 36]);
    caixa(g, cx - 0.05, 0.8, zF1 + 0.15, cx + 0.05, 5.2, zF1 + 0.2, [70, 40, 24]);
    for (const s of [-1, 1]) { const a = cx + s * 5.2; caixa(g, a - 1.1, 0.8, zF1 + 0.05, a + 1.1, 3.8, zF1 + 0.15, [110, 64, 36]); arcoZ(g, a, 3.8, zF1 + 0.15, 1.1, [110, 64, 36]);
      caixa(g, a - 0.7, 6.0, zF1 + 0.05, a + 0.7, 8.6, zF1 + 0.15, VIT[s > 0 ? 1 : 2], ACESO); arcoZ(g, a, 8.6, zF1 + 0.15, 0.7, VIT[s > 0 ? 1 : 2], ACESO); }
    disco(g, cx, 9.0, zF1 + 0.12, 2.0, 16, [[200, 160, 60]]); disco(g, cx, 9.0, zF1 + 0.16, 1.7, 12, VIT, ACESO); disco(g, cx, 9.0, zF1 + 0.2, 0.45, 8, [[250, 230, 150]], ACESO);
    // torre central com sino, relógio e cruz
    const tz0 = zF - 4.5, tz1 = zF1, tx0 = cx - 3, tx1 = cx + 3, Tt = H + 13;
    caixa(g, tx0, H + 2.5, tz0, tx1, Tt, tz1, CR); for (const [a, b] of [[tx0, tz0], [tx1, tz0], [tx0, tz1], [tx1, tz1]]) caixa(g, a - 0.25, H + 2.5, b - 0.25, a + 0.25, Tt, b + 0.25, BR);
    relogio(g, cx, H + 8.2, tz1 + 0.05, 1.5);
    caixa(g, cx - 1.1, H + 10.3, tz1 - 0.02, cx + 1.1, Tt - 1.2, tz1 + 0.08, [50, 44, 50]); arcoZ(g, cx, Tt - 1.2, tz1 + 0.08, 1.1, [50, 44, 50]);
    caixa(g, tx0 - 0.4, Tt, tz0 - 0.4, tx1 + 0.4, Tt + 0.5, tz1 + 0.4, BR);
    cil(g, cx, (tz0 + tz1) / 2, Tt + 0.5, Tt + 6.5, 3.0, 8, [92, 116, 138], 0.12);
    caixa(g, cx - 0.12, Tt + 6.3, (tz0 + tz1) / 2 - 0.12, cx + 0.12, Tt + 9.2, (tz0 + tz1) / 2 + 0.12, [224, 180, 60]); caixa(g, cx - 0.9, Tt + 7.9, (tz0 + tz1) / 2 - 0.12, cx + 0.9, Tt + 8.2, (tz0 + tz1) / 2 + 0.12, [224, 180, 60]);
    // escadaria, postes e jardim
    for (let k = 0; k < 3; k++) caixa(g, x0 - 1.5 + k * 0.4, 0, zF1 + k * 0.9, x1 + 1.5 - k * 0.4, 0.8 - k * 0.27, zF1 + 0.9 + k * 0.9, k % 2 ? [232, 226, 214] : [222, 216, 204]);
    for (const s of [-1, 1]) { posteJardim(g, cx + s * 9.5, bz1 - 1); canteiroF(g, cx + s * 9.5 - 2.5, z0 + 2, cx + s * 9.5 + 2.5, z0 + 3.2, s + 5); }
    // jardim da igreja: árvores nos gramados dos lados, bancos de praça e postes
    if (R) { const [rx0, rz0, rx1, rz1] = R, xe = rx0 + 6, xd = rx1 - 6;
      for (const [x, z, t] of [[xe, rz0 + 8, 6], [xe, rz0 + 27, 5.5], [xd, rz0 + 8, 6], [xd, rz0 + 27, 5.5], [xe + 1, rz1 - 6, 4.5], [xd - 1, rz1 - 6, 4.5]]) {
        arvoreBloco(g, x, z, t, x * 3 + z); bloqA(x - 0.6, z - 0.6, x + 0.6, z + 0.6); }
      for (const [x, z] of [[xe, rz0 + 17.5], [xd, rz0 + 17.5], [xe, rz0 + 36], [xd, rz0 + 36]]) banco(g, x, z);
      for (const [x, z] of [[xe + 3.5, rz0 + 13], [xd - 3.5, rz0 + 13], [xe + 3.5, rz0 + 31], [xd - 3.5, rz0 + 31]]) posteJardim(g, x, z); }
  }

  // 🏫 ESCOLAS: prédio de 2 andares com faixa azul, entrada com relógio, bandeira do Brasil, quadra com alambrado e ônibus escolar
  function escolaF(nome) { return function (g, bx0, bz0, bx1, bz1, placas, R) {
    const AM = [248, 224, 150], AZ = [56, 104, 200], BR = [252, 250, 242], x0 = bx0 + 0.5, x1 = bx1 - 0.5, z0 = bz0 + 0.5, zf = bz1 - 0.5, cx = (x0 + x1) / 2, Ht = 8;
    caixa(g, x0 - 0.2, 0, z0 - 0.2, x1 + 0.2, 1.2, zf + 0.2, AZ); caixa(g, x0, 1.2, z0, x1, Ht, zf, AM);
    caixa(g, x0 - 0.15, 4.2, z0 - 0.15, x1 + 0.15, 4.6, zf + 0.15, AZ); caixa(g, x0 - 0.3, Ht, z0 - 0.3, x1 + 0.3, Ht + 0.45, zf + 0.3, BR);
    telhado4(g, x0, z0, x1, zf, Ht + 0.4, TELHA_BARRO, 0.5);
    janelasFrente(g, x0 + 1.5, cx - 4, zf, [1.9, 5.3], 3.2, 2.0, 1.9, BR); janelasFrente(g, cx + 4.5, x1 - 1, zf, [1.9, 5.3], 3.2, 2.0, 1.9, BR);
    janelasFrente(g, x0 + 1.5, x1 - 1, z0 - 0.17, [1.9, 5.3], 3.2, 2.0, 1.9, null);
    janelasLado(g, x0, z0 + 2, zf - 1, [1.9, 5.3], 3.4, 2.0, 1.9); janelasLado(g, x1, z0 + 2, zf - 1, [1.9, 5.3], 3.4, 2.0, 1.9);
    // bloco da entrada com frontão e relógio
    caixa(g, cx - 4, 0, zf, cx + 4, Ht + 2.4, zf + 1.6, BR); caixa(g, cx - 3.6, 1.2, zf + 0.2, cx + 3.6, Ht + 2.1, zf + 1.7, AM);
    tri(g, [cx - 4.4, Ht + 2.4, zf + 1.7], [cx + 4.4, Ht + 2.4, zf + 1.7], [cx, Ht + 4.6, zf + 1.7], BR); tri(g, [cx - 4.4, Ht + 2.4, zf], [cx + 4.4, Ht + 2.4, zf], [cx, Ht + 4.6, zf], BR);
    quad(g, [cx - 4.4, Ht + 2.4, zf], [cx - 4.4, Ht + 2.4, zf + 1.7], [cx, Ht + 4.6, zf + 1.7], [cx, Ht + 4.6, zf], rgb(TELHA_BARRO), 1); quad(g, [cx + 4.4, Ht + 2.4, zf], [cx + 4.4, Ht + 2.4, zf + 1.7], [cx, Ht + 4.6, zf + 1.7], [cx, Ht + 4.6, zf], rgb(TELHA_BARRO), 1);
    relogio(g, cx, Ht + 0.9, zf + 1.75, 1.1);
    caixa(g, cx - 1.8, 1.2, zf + 1.7, cx + 1.8, 4.0, zf + 1.8, [70, 90, 150]); caixa(g, cx - 1.5, 1.2, zf + 1.8, cx + 1.5, 3.8, zf + 1.86, VIDRO, ACESO);
    caixa(g, cx - 3, 4.2, zf + 1.7, cx + 3, 4.5, zf + 3.4, AZ);
    letreiro(g, placas, cx, 4.8, zf + 1.75 + 0.3, 7.6, AZ, BR, nome);
    for (const s of [-1, 1]) lampadaParede(g, cx + s * 2.6, 2.8, zf + 1.7);
    // pátio: quadra, alambrado, cestas, ônibus, bandeira
    const zq0 = bz1 + 3, zq1 = Math.min(R[3] - 3, zq0 + 22), qx0 = x0 + 10, qx1 = x1 - 0.5, qcx = (qx0 + qx1) / 2;
    caixa(g, qx0, 0, zq0, qx1, 0.06, zq1, [62, 120, 200]); caixa(g, qx0 + 1.5, 0.02, zq0 + 1.5, qx1 - 1.5, 0.07, zq1 - 1.5, [74, 140, 214]);
    linhasQuadra(g, qx0 + 1.5, zq0 + 1.5, qx1 - 1.5, zq1 - 1.5, [250, 250, 250]);
    cesta(g, qcx, zq0 + 0.6, 1); cesta(g, qcx, zq1 - 0.6, -1); alambrado(g, qx0 - 0.3, zq0 - 0.3, qx1 + 0.3, zq1 + 0.3, 3.2);
    onibusEscolar(g, x0 + 4, zq0 + 8, 0);
    bandeira(g, x0 + 1.5, zf + 3, 11, BRASIL);
  }; }

  // 🚔 DELEGACIA: prédio branco com faixa azul, letreiro, entrada de vidro, antena, bandeira e viaturas no estacionamento
  function delegaciaM(g, bx0, bz0, bx1, bz1, placas, R) {
    const BR = [246, 248, 252], AZ = [36, 74, 160], x0 = bx0 + 0.5, x1 = bx1 - 0.5, z0 = bz0 + 0.5, zf = bz1 - 0.5, cx = (x0 + x1) / 2, Ht = 8.4;
    caixa(g, x0 - 0.2, 0, z0 - 0.2, x1 + 0.2, 0.6, zf + 0.2, [150, 156, 168]); caixa(g, x0, 0.6, z0, x1, Ht, zf, BR);
    caixa(g, x0 - 0.12, 3.9, z0 - 0.12, x1 + 0.12, 4.6, zf + 0.12, AZ); caixa(g, x0 - 0.35, Ht, z0 - 0.35, x1 + 0.35, Ht + 1.0, zf + 0.35, AZ);
    janelasFrente(g, x0 + 1.5, cx - 5, zf, [1.6, 5.2], 3.0, 2.0, 1.9, [200, 206, 218]); janelasFrente(g, cx + 5.5, x1 - 1, zf, [1.6, 5.2], 3.0, 2.0, 1.9, [200, 206, 218]);
    janelasFrente(g, x0 + 1.5, x1 - 1, z0 - 0.17, [1.6, 5.2], 3.0, 2.0, 1.9, null); janelasLado(g, x0, z0 + 2, zf - 1, [1.6, 5.2], 3.4, 2, 1.9); janelasLado(g, x1, z0 + 2, zf - 1, [1.6, 5.2], 3.4, 2, 1.9);
    caixa(g, cx - 4.5, 0.6, zf, cx + 4.5, Ht, zf + 0.1, [100, 160, 210], ACESO); for (let x = cx - 4.5; x <= cx + 4.6; x += 2.25) caixa(g, x - 0.1, 0.6, zf, x + 0.1, Ht, zf + 0.18, AZ);
    caixa(g, cx - 5.5, 3.6, zf, cx + 5.5, 4.1, zf + 3.2, AZ); for (const s of [-1, 1]) cil(g, cx + s * 5, zf + 2.8, 0.06, 3.6, 0.2, 6, BR);
    letreiro(g, placas, cx, Ht + 1.3, zf + 0.2, 10, AZ, BR, "DELEGACIA");
    caixa(g, x1 - 6, Ht + 1, z0 + 2, x1 - 2, Ht + 2.4, z0 + 5, [190, 194, 200]);                                   // máquina do ar
    for (let y = Ht + 1; y < Ht + 12; y += 1.5) caixa(g, x0 + 3 - 0.06, y, z0 + 3 - 0.06, x0 + 3 + 0.06, y + 1.5, z0 + 3 + 0.06, [170, 174, 182]);   // antena
    caixa(g, x0 + 2.7, Ht + 11, z0 + 2.7, x0 + 3.3, Ht + 11.6, z0 + 3.3, [230, 40, 40], ACESO);
    bandeira(g, x1 - 1, zf + 3, 11, BRASIL); bandeira(g, x1 - 4.5, zf + 3, 11, [[250, 250, 250], [200, 40, 40], [40, 140, 70]]);
    // estacionamento
    const zp = bz1 + 3; for (let k = 0; k < 5; k++) { const a = x0 + 2 + k * 6.5; caixa(g, a, 0.06, zp, a + 0.2, 0.1, zp + 8.5, [250, 250, 250]); }
    carroF(g, x0 + 5.3, zp + 4.4, Math.PI, [250, 250, 250], AZ, [[255, 40, 40], [40, 90, 255]]); carroF(g, x0 + 11.8, zp + 4.4, Math.PI, [30, 32, 40], [250, 250, 250], [[255, 40, 40], [40, 90, 255]]);
    carroF(g, x0 + 24.8, zp + 4.4, Math.PI, [250, 250, 250], AZ, [[255, 40, 40], [40, 90, 255]]);
    for (const s of [-1, 1]) posteJardim(g, cx + s * 7, zf + 6);
    caixa(g, cx + 6, 0, zf + 9, cx + 6.4, 1.2, zf + 9.4, [60, 60, 66]); caixa(g, cx + 6.2, 1.0, zf + 9.05, cx + 13, 1.25, zf + 9.35, [230, 40, 40]);   // cancela
  }

  // ⚽ BAR DO AVAÍ: bar azul e branco com toldo listrado, letreiro, bandeiras e mesas na frente
  function avaiM(g, bx0, bz0, bx1, bz1, placas, R) {
    const BR = [250, 250, 250], AZ = [34, 96, 204], x0 = bx0 + 0.5, x1 = bx1 - 0.5, z0 = bz0 + 0.5, zf = bz1 - 0.5, cx = (x0 + x1) / 2, Ht = 6.4;
    caixa(g, x0 - 0.2, 0, z0 - 0.2, x1 + 0.2, 0.6, zf + 0.2, AZ); caixa(g, x0, 0.6, z0, x1, Ht, zf, BR);
    for (let x = x0 + 1; x < x1; x += 3) caixa(g, x, 0.6, zf, x + 1.2, Ht, zf + 0.06, [226, 236, 252]);
    caixa(g, x0 - 0.3, Ht, z0 - 0.3, x1 + 0.3, Ht + 0.6, zf + 0.3, AZ); telhado4(g, x0, z0, x1, zf, Ht + 0.55, [92, 100, 120], 0.35);
    caixa(g, x0 + 2, 1.1, zf, x1 - 2, 3.8, zf + 0.14, [255, 224, 156], ACESO); for (let x = x0 + 2; x <= x1 - 1.9; x += 3) caixa(g, x - 0.1, 0.6, zf, x + 0.1, 3.8, zf + 0.2, AZ);
    caixa(g, x0 + 2.2, 0.6, zf + 0.14, x1 - 2.2, 1.3, zf + 0.9, [140, 90, 50]);                                     // balcão pra rua
    toldo(g, x0 + 0.5, x1 - 0.5, 5.2, zf + 0.12, 3.4, 1.4, AZ, BR);
    letreiro(g, placas, cx, Ht + 1.0, zf + 0.3, 12, AZ, BR, "BAR DO AVAÍ");
    caixa(g, x1 - 5, 4.0, zf + 0.12, x1 - 1.5, 5.2, zf + 0.3, [20, 22, 28]); caixa(g, x1 - 4.8, 4.1, zf + 0.3, x1 - 1.7, 5.1, zf + 0.34, [80, 200, 110], ACESO);   // TV com jogo
    let k = 0; for (const mz of [bz1 + 5, bz1 + 12]) for (const mx of [x0 + 5, x0 + 13, x1 - 9]) mesaGuardaSol(g, mx, mz, k++ % 2 ? BR : AZ);
    bandeira(g, x1 - 1, bz1 + 18, 9, AVAI); bandeira(g, x0 + 1, bz1 + 18, 9, AVAI);
    bloqA(x0 + 1, bz1 + 1.5, x0 + 3.4, bz1 + 3); caixa(g, x0 + 1, 0, bz1 + 1.5, x0 + 3.4, 1.6, bz1 + 3, [30, 96, 204]); caixa(g, x0 + 1.05, 1.6, bz1 + 1.55, x0 + 3.35, 1.75, bz1 + 2.95, BR);   // freezer
  }

  // 🚗 CONCESSIONÁRIA: vitrine de vidro, faixa cinza, letreiro, carros dentro e bandeirolas
  function concessionariaM(g, bx0, bz0, bx1, bz1, placas, R) {
    const CZ = [170, 176, 186], x0 = bx0 + 0.5, x1 = bx1 - 0.5, z0 = bz0 + 0.5, zf = bz1 - 0.5, cx = (x0 + x1) / 2, Ht = 7.6;
    caixa(g, x0, 0, z0, x1, 0.4, zf, [226, 228, 232]); caixa(g, x0, 0.4, z0, x1, Ht, z0 + 1, CZ);
    caixa(g, x0 - 0.3, Ht, z0 - 0.3, x1 + 0.3, Ht + 1.6, zf + 0.6, [44, 50, 62]); caixa(g, x0 - 0.35, Ht + 0.5, zf + 0.6, x1 + 0.35, Ht + 1.1, zf + 0.66, [40, 120, 220], ACESO);
    for (const [a, b, c, d] of [[x0, z0, x0 + 0.15, zf], [x1 - 0.15, z0, x1, zf], [x0, zf - 0.15, x1, zf]]) caixa(g, a, 0.4, b, c, Ht, d, [150, 205, 236], ACESO);
    for (let x = x0; x <= x1 + 0.01; x += (x1 - x0) / 6) caixa(g, x - 0.15, 0.4, zf - 0.25, x + 0.15, Ht, zf + 0.05, [60, 66, 78]);
    for (let z = z0; z <= zf; z += 4) for (const xs of [x0, x1]) caixa(g, xs - 0.15, 0.4, z - 0.15, xs + 0.15, Ht, z + 0.15, [60, 66, 78]);
    carroF(g, x0 + 7, (z0 + zf) / 2 + 1, 0.5, [220, 40, 40]); carroF(g, cx, (z0 + zf) / 2 + 1, -0.3, [250, 250, 250]); carroF(g, x1 - 7, (z0 + zf) / 2 + 1, 0.4, [30, 34, 44]);
    letreiro(g, placas, cx, Ht + 1.9, zf + 0.3, 14, [40, 120, 220], [250, 250, 250], "CONCESSIONÁRIA", true);
    const zp = bz1 + 3; for (let x = x0 + 1; x < x1; x += 11) { cil(g, x, zp - 1.5, 0, 7, 0.1, 6, [220, 220, 224]); caixa(g, x + 0.1, 4.2, zp - 1.55, x + 1.0, 6.8, zp - 1.45, [40, 120, 220]); }
    for (let x = x0 + 1.5; x < x1 - 1; x += 1.4) caixa(g, x, 6.2 - Math.abs(((x - x0) % 11) - 5.5) * 0.12, zp - 1.52, x + 0.6, 6.7 - Math.abs(((x - x0) % 11) - 5.5) * 0.12, zp - 1.48, [[240, 60, 60], [250, 210, 40], [60, 140, 240]][Math.floor(x) % 3]);
  }

  // 🚜 FAZENDA: celeiro vermelho, silo, moinho, cerca de madeira, plantação, fardos de feno e trator
  function fazendaM(g, bx0, bz0, bx1, bz1, placas, R) {
    const VE = [196, 54, 44], BR = [250, 248, 240], x0 = bx0 + 0.5, x1 = bx1 - 0.5, z0 = bz0 + 0.5, zf = bz1 - 0.5, cx = (x0 + x1) / 2, H = 6.5, MA = [170, 120, 72];
    caixa(g, x0, 0, z0, x1, H, zf, VE); for (const [a, b] of [[x0, z0], [x1, z0], [x0, zf], [x1, zf]]) caixa(g, a - 0.2, 0, b - 0.2, a + 0.2, H, b + 0.2, BR);
    const w = (x1 - x0) / 2, m1 = [x0 - 0.6, H, 0], m2 = [x0 + w * 0.35, H + 3.2, 0], m3 = [cx, H + 4.6, 0], P = (p, z) => [p[0], p[1], z], Q = (p, z) => [2 * cx - p[0], p[1], z];
    const T = [[120, 60, 50], [140, 70, 58]];
    for (const [a, b, k] of [[m1, m2, 0], [m2, m3, 1]]) { quad(g, P(a, z0 - 0.6), P(a, zf + 0.6), P(b, zf + 0.6), P(b, z0 - 0.6), rgb(T[k]), 1); quad(g, Q(a, z0 - 0.6), Q(a, zf + 0.6), Q(b, zf + 0.6), Q(b, z0 - 0.6), rgb(T[k]), 1); }
    for (const z of [zf + 0.02, z0 - 0.02]) { tri(g, [x0, H, z], [x0 + w * 0.35, H + 3.0, z], [x1, H, z], VE); tri(g, [x0 + w * 0.35, H + 3.0, z], [2 * cx - x0 - w * 0.35, H + 3.0, z], [x1, H, z], VE);
      tri(g, [x0 + w * 0.35, H + 3.0, z], [cx, H + 4.4, z], [2 * cx - x0 - w * 0.35, H + 3.0, z], VE); }
    caixa(g, cx - 2.6, 0, zf, cx + 2.6, 4.8, zf + 0.12, BR); caixa(g, cx - 2.3, 0, zf + 0.12, cx + 2.3, 4.5, zf + 0.18, [150, 40, 34]);
    for (const s of [-1, 1]) quad(g, [cx - s * 2.3, 0, zf + 0.22], [cx - s * 1.7, 0, zf + 0.22], [cx + s * 2.3, 4.5, zf + 0.22], [cx + s * 1.7, 4.5, zf + 0.22], rgb(BR), 1);
    caixa(g, cx - 1.2, 6.6, zf, cx + 1.2, 8.4, zf + 0.14, BR); caixa(g, cx - 0.95, 6.8, zf + 0.14, cx + 0.95, 8.2, zf + 0.2, [60, 40, 30]);
    // silo e moinho
    const sx = x1 + 3.5, sz = z0 + 4; bloqA(sx - 2.5, sz - 2.5, sx + 2.5, sz + 2.5); cil(g, sx, sz, 0, 12, 2.4, 12, [206, 210, 214]); bola(g, sx, 12, sz, 2.45, 0.6, [170, 176, 184], 2);
    for (let y = 2; y < 12; y += 2.5) cil(g, sx, sz, y, y + 0.2, 2.5, 12, [160, 166, 174]);
    const mx = R[2] - 6, mz = R[1] + 7; bloqA(mx - 1.4, mz - 1.4, mx + 1.4, mz + 1.4); for (const [a, b] of [[-1.2, -1.2], [1.2, -1.2], [-1.2, 1.2], [1.2, 1.2]]) caixaR(g, mx + a, 0, mz + b, 0, -0.12, 0, -0.12, 0.12, 13, 0.12, [200, 200, 206]);
    for (let y = 2; y < 13; y += 2.6) caixa(g, mx - 1.2, y, mz - 1.2, mx + 1.2, y + 0.12, mz + 1.2, [200, 200, 206]);
    caixa(g, mx - 0.6, 13, mz - 0.6, mx + 0.6, 14, mz + 0.8, [180, 60, 50]);
    for (let k = 0; k < 6; k++) { const a = k / 6 * 6.283 + 0.3, ca = Math.cos(a), sa = Math.sin(a), P2 = (r, w) => [mx + ca * r - sa * w, 13.5 + sa * r + ca * w, mz + 0.95];
      quad(g, P2(0.3, -0.25), P2(3.4, -0.35), P2(3.4, 0.35), P2(0.3, 0.25), rgb([236, 236, 236]), 1); }
    // cerca em volta do lote
    const [rx0, rz0, rx1, rz1] = R, X0 = rx0 + 1, X1 = rx1 - 1, Z0 = rz0 + 1, Z1 = rz1 - 1;
    for (const [a, b, c, d] of [[X0, Z0, X1, Z0], [X0, Z1, X1, Z1], [X0, Z0, X0, Z1], [X1, Z0, X1, Z1]]) { const n = Math.round(Math.hypot(c - a, d - b) / 2.5);
      const segs = d === Z1 && b === Z1 ? [[a, (X0 + X1) / 2 - 3], [(X0 + X1) / 2 + 3, c]] : null;      // porteira aberta no meio do lado da rua
      for (let k = 0; k <= n; k++) { const px = a + (c - a) * k / n, pz = b + (d - b) * k / n; if (segs && Math.abs(px - (X0 + X1) / 2) < 3) continue; caixa(g, px - 0.2, 0, pz - 0.2, px + 0.2, 1.9, pz + 0.2, [140, 98, 58]); }
      for (const [sa, sc] of segs || [[Math.min(a, c), Math.max(a, c)]]) { bloqA(segs ? sa : Math.min(a, c) - 0.3, Math.min(b, d) - 0.3, segs ? sc : Math.max(a, c) + 0.3, Math.max(b, d) + 0.3);
        for (const y of [0.7, 1.4]) caixa(g, (segs ? sa : Math.min(a, c)) - 0.08, y, Math.min(b, d) - 0.08, (segs ? sc : Math.max(a, c)) + 0.08, y + 0.25, Math.max(b, d) + 0.08, MA); } }
    // plantação: canteiros de terra com pés de milho e alface
    for (let r = 0; r < 4; r++) { const zz = zf + 5 + r * 4.2; if (zz > Z1 - 10) break; bloqA(X0 + 3, zz, X1 - 14, zz + 2.4); caixa(g, X0 + 3, 0, zz, X1 - 14, 0.35, zz + 2.4, [120, 84, 52]);
      for (let x = X0 + 4; x < X1 - 14.5; x += 1.6) { if (r % 2) bola(g, x, 0.75, zz + 1.2, 0.55, 0.6, [110, 190, 80], x + r);
        else { cil(g, x, zz + 1.2, 0.35, 2.6, 0.12, 4, [90, 160, 60]); bola(g, x, 2.6, zz + 1.2, 0.5, 1.3, [100, 170, 66], x); caixa(g, x + 0.1, 1.6, zz + 1.0, x + 0.4, 2.1, zz + 1.4, [240, 200, 60]); } } }
    for (const [a, b] of [[X1 - 10, Z1 - 6], [X1 - 7, Z1 - 4.5], [X1 - 4.5, Z1 - 7]]) { bloqA(a - 1.1, b - 1.1, a + 1.1, b + 1.1); cil(g, a, b, 0, 1.6, 1.1, 10, [230, 196, 100]); cil(g, a, b, 1.6, 1.7, 1.0, 10, [214, 180, 86]); }
    // trator
    bloqR(X1 - 8, zf + 8, 0, -1.9, -2.3, 1.9, 2.8); const tx = X1 - 8, tz = zf + 8, B = (a, b, c, d, e, f, k, al) => caixaR(g, tx, 0, tz, 0, a, b, c, d, e, f, k, al), VD = [60, 150, 60];
    for (const s of [-1, 1]) { B(s * 1.4 - 0.4, 0, -2.2, s * 1.4 + 0.4, 2.6, -0.2, [30, 30, 34]); B(s * 1.2 - 0.3, 0, 1.0, s * 1.2 + 0.3, 1.3, 2.2, [30, 30, 34]); }
    B(-0.9, 0.9, -1.2, 0.9, 2.2, 2.6, VD); B(-1.1, 2.2, -2.2, 1.1, 2.5, -0.2, VD); B(-0.9, 2.5, -2.0, 0.9, 4.4, -0.4, VIDRO, ACESO); B(-1.0, 4.4, -2.1, 1.0, 4.6, -0.3, VD);
    B(0.4, 2.2, 1.6, 0.6, 3.6, 1.8, [60, 60, 64]); B(-0.5, 1.5, 2.6, 0.5, 2.0, 2.7, [255, 246, 200], ACESO);
    placas.push({ txt: "FAZENDA DA ILHA", x: cx, y: H + 5.4, z: zf + 0.4 });
  }

  // 🥋 ACADEMIA DE LUTAS: galpão com telhado curvo, janelões acesos, letreiro e tatame ao ar livre com sacos de pancada
  function academiaM(g, bx0, bz0, bx1, bz1, placas, R) {
    const PA = [52, 62, 112], VM = [206, 40, 40], x0 = bx0 + 0.5, x1 = bx1 - 0.5, z0 = bz0 + 0.5, zf = bz1 - 0.5, cx = (x0 + x1) / 2, H = 6.5;
    caixa(g, x0 - 0.2, 0, z0 - 0.2, x1 + 0.2, 0.6, zf + 0.2, [40, 42, 52]); caixa(g, x0, 0.6, z0, x1, H, zf, PA);
    const n = 8, rr = (zf - z0) / 2 + 0.4, mz = (z0 + zf) / 2, arc = k => { const a = Math.PI * k / n; return [mz - Math.cos(a) * rr, H + Math.sin(a) * rr * 0.55]; };
    for (let k = 0; k < n; k++) { const [za, ya] = arc(k), [zb, yb] = arc(k + 1);
      quad(g, [x0 - 0.5, ya, za], [x1 + 0.5, ya, za], [x1 + 0.5, yb, zb], [x0 - 0.5, yb, zb], rgb(k % 2 ? [188, 194, 204] : [170, 178, 190]), 1);
      for (const xs of [x0, x1]) tri(g, [xs, H, mz], [xs, ya, za], [xs, yb, zb], PA); }
    janelasFrente(g, x0 + 1.5, x1 - 1, zf, [1.6], 3.2, 2.6, 3.2, [30, 32, 40]);
    caixa(g, cx - 2, 0.6, zf, cx + 2, 4.6, zf + 0.12, [30, 32, 40]); caixa(g, cx - 1.7, 0.6, zf + 0.12, cx + 1.7, 4.3, zf + 0.2, VM);
    letreiro(g, placas, cx, H + 1.2, zf + 0.6, 14, VM, [30, 32, 40], "ACADEMIA DE LUTAS");
    janelasLado(g, x0, z0 + 2, zf - 1, [2], 3.4, 2.2, 3); janelasLado(g, x1, z0 + 2, zf - 1, [2], 3.4, 2.2, 3);
    const tz0 = bz1 + 5, tz1 = Math.min(R[3] - 4, tz0 + 16), tx0 = x0 + 5, tx1 = x1 - 5;
    caixa(g, tx0, 0, tz0, tx1, 0.35, tz1, [44, 96, 200]); caixa(g, tx0 + 2, 0.02, tz0 + 2, tx1 - 2, 0.4, tz1 - 2, [246, 210, 60]);
    for (const [a, b] of [[tx0 - 3, tz0 + 3], [tx1 + 3, tz0 + 3]]) { bloqA(a - 1.7, b - 0.6, a + 1.7, b + 0.6); caixa(g, a - 1.6, 0, b - 0.2, a - 1.4, 5, b + 0.2, [60, 60, 66]); caixa(g, a + 1.4, 0, b - 0.2, a + 1.6, 5, b + 0.2, [60, 60, 66]);
      caixa(g, a - 1.6, 4.8, b - 0.2, a + 1.6, 5.1, b + 0.2, [60, 60, 66]); caixa(g, a - 0.04, 3.9, b - 0.04, a + 0.04, 4.8, b + 0.04, [60, 60, 66]); cil(g, a, b, 1.0, 3.9, 0.7, 10, VM); }
  }

  // 🛡️ CENTRAL DE SEGURANÇA: prédio de vidro escuro, radar, antenas, câmeras, heliponto e carros pretos
  function centralM(g, bx0, bz0, bx1, bz1, placas, R) {
    const PR = [36, 40, 52], x0 = bx0 + 0.5, x1 = bx1 - 0.5, z0 = bz0 + 0.5, zf = bz1 - 0.5, cx = (x0 + x1) / 2, Ht = 11;
    caixa(g, x0 - 0.2, 0, z0 - 0.2, x1 + 0.2, 0.6, zf + 0.2, [90, 96, 110]); caixa(g, x0, 0.6, z0, x1, Ht, zf, PR);
    for (let y = 1.2; y < Ht - 0.5; y += 3.3) { caixa(g, x0 + 0.8, y, zf, x1 - 0.8, y + 2.4, zf + 0.12, [70, 150, 220], ACESO); caixa(g, x0 + 0.8, y, z0 - 0.12, x1 - 0.8, y + 2.4, z0, [70, 150, 220], ACESO);
      caixa(g, x0 - 0.12, y, z0 + 0.8, x0, y + 2.4, zf - 0.8, [70, 150, 220], ACESO); caixa(g, x1, y, z0 + 0.8, x1 + 0.12, y + 2.4, zf - 0.8, [70, 150, 220], ACESO); }
    for (let x = x0 + 0.8; x <= x1 - 0.7; x += 3) caixa(g, x - 0.08, 0.6, zf, x + 0.08, Ht, zf + 0.18, [20, 22, 30]);
    caixa(g, x0 - 0.3, Ht, z0 - 0.3, x1 + 0.3, Ht + 0.7, zf + 0.3, [24, 26, 34]);
    letreiro(g, placas, cx, Ht + 1.0, zf + 0.2, 16, [30, 34, 46], [60, 200, 255], "CENTRAL DE SEGURANÇA");
    const rx = x1 - 6, rz = z0 + 6; cil(g, rx, rz, Ht + 0.7, Ht + 3.5, 0.4, 6, [200, 204, 210]); caixaR(g, rx, Ht + 3.5, rz, 0.6, -2.6, 0, -0.2, 2.6, 2.6, 0.2, [236, 238, 242]);
    for (const [a, b, h] of [[x0 + 3, z0 + 3, 7], [x0 + 6, z0 + 4, 5]]) { cil(g, a, b, Ht + 0.7, Ht + 0.7 + h, 0.1, 4, [200, 200, 206]); caixa(g, a - 0.2, Ht + 0.6 + h, b - 0.2, a + 0.2, Ht + 1 + h, b + 0.2, [255, 50, 40], ACESO); }
    const hz = (z0 + zf) / 2; cil(g, cx - 4, hz, Ht + 0.7, Ht + 0.85, 4.5, 16, [70, 74, 84]); for (const s of [-1, 1]) caixa(g, cx - 4 + s * 1.2 - 0.3, Ht + 0.85, hz - 1.8, cx - 4 + s * 1.2 + 0.3, Ht + 0.9, hz + 1.8, [250, 250, 250]); caixa(g, cx - 5.2, Ht + 0.85, hz - 0.3, cx - 2.8, Ht + 0.9, hz + 0.3, [250, 250, 250]);
    const zp = bz1 + 3; for (let k = 0; k < 6; k++) caixa(g, x0 + 2 + k * 6, 0.06, zp, x0 + 2.2 + k * 6, 0.1, zp + 8.5, [244, 200, 40]);
    carroF(g, x0 + 5, zp + 4.4, Math.PI, [24, 26, 32]); carroF(g, x0 + 11, zp + 4.4, Math.PI, [24, 26, 32], null, [[255, 40, 40], [40, 90, 255]]); carroF(g, x0 + 23, zp + 4.4, Math.PI, [24, 26, 32]);
    for (const [a, b] of [[x0 - 0.5, zf + 2], [x1 + 0.5, zf + 2], [x1 + 0.5, R[3] - 3]]) { cil(g, a, b, 0, 6, 0.12, 6, [60, 64, 74]); caixa(g, a - 0.3, 5.6, b - 0.2, a + 0.3, 6.1, b + 0.8, [230, 232, 236]); caixa(g, a - 0.15, 5.7, b + 0.8, a + 0.15, 6.0, b + 0.9, [255, 40, 40], ACESO); }
  }

  // 📦 ESCRITÓRIO DE ENTREGAS: galpão laranja com docas de carga, letreiro, motos de entrega, van e paletes de caixas
  function entregasM(g, bx0, bz0, bx1, bz1, placas, R) {
    const LA = [242, 140, 40], x0 = bx0 + 0.5, x1 = bx1 - 0.5, z0 = bz0 + 0.5, zf = bz1 - 0.5, cx = (x0 + x1) / 2, H = 7;
    caixa(g, x0, 0, z0, x1, H, zf, LA); caixa(g, x0 - 0.2, 0, z0 - 0.2, x1 + 0.2, 1.2, zf + 0.2, [110, 80, 50]);
    telhado4(g, x0, z0, x1, zf, H, [200, 204, 210], 0.3, 0.4); caixa(g, x0 - 0.2, H - 1.1, zf, x1 + 0.2, H, zf + 0.15, [30, 50, 110]);
    for (let k = 0; k < 3; k++) { const a = x0 + 6 + k * 9; caixa(g, a - 3, 0, zf, a + 3, 5, zf + 0.12, [250, 250, 250]);
      for (let y = 0.1, r = 0; y < 4.7; y += 0.55, r++) caixa(g, a - 2.7, y, zf + 0.12, a + 2.7, y + 0.52, zf + 0.18, r % 2 ? [200, 204, 212] : [226, 228, 234]);
      caixa(g, a - 3.2, 0, zf + 0.18, a + 3.2, 1.2, zf + 2, [140, 144, 150]); caixa(g, a - 3.2, 0.9, zf + 1.95, a + 3.2, 1.2, zf + 2.1, [244, 200, 40]); }
    caixa(g, x1 - 6, 0, zf, x1 - 3, 3.8, zf + 0.12, [250, 250, 250]); caixa(g, x1 - 5.7, 0, zf + 0.12, x1 - 3.3, 3.5, zf + 0.18, VIDRO, ACESO);
    placas.push({ txt: "ENTREGAS DA ILHA", x: cx, y: H - 0.85, z: zf + 0.4 });
    const zp = bz1 + 4; for (let k = 0; k < 5; k++) moto(g, x0 + 4 + k * 3, zp + 2, Math.PI, [220, 50, 40]);
    bloqR(x1 - 6, zp + 6, Math.PI, -1.7, -3.8, 1.7, 4); const vx = x1 - 6, vz = zp + 6, B = (a, b, c, d, e, f, k, al) => caixaR(g, vx, 0, vz, Math.PI, a, b, c, d, e, f, k, al);
    for (const [a, b] of [[-1.5, -2.4], [1.5, -2.4], [-1.5, 2.5], [1.5, 2.5]]) B(a - 0.32, 0, b - 0.62, a + 0.32, 1.24, b + 0.62, [30, 30, 36]);
    B(-1.6, 0.55, -3.7, 1.6, 4.0, 2.4, [250, 250, 250]); B(-1.5, 0.55, 2.4, 1.5, 2.4, 3.9, [250, 250, 250]); B(-1.3, 2.0, 2.38, 1.3, 3.4, 2.45, VIDRO, ACESO); B(-1.62, 1.4, -3.72, 1.62, 2.0, 3.92, LA);
    for (const [a, b] of [[x0 + 20, zp + 3], [x0 + 23, zp + 3], [x0 + 20, zp + 6]]) { bloqA(a - 1.2, b - 1.2, a + 1.2, b + 1.2); caixa(g, a - 1.2, 0, b - 1.2, a + 1.2, 0.35, b + 1.2, [176, 136, 86]);
      for (let k = 0; k < 3; k++) caixa(g, a - 1 + (k % 2) * 0.1, 0.35 + k * 0.8, b - 1, a + 1, 1.1 + k * 0.8, b + 1, k % 2 ? [204, 160, 104] : [190, 146, 92]); }
  }

  // 🐟 BARRACA DO PEIXE: quiosque de madeira com telhado de palha, balcão com peixes, caixa de gelo, peixes pendurados e um barquinho
  function barracaM(g, bx0, bz0, bx1, bz1, placas) {
    const MA = [150, 104, 62], x0 = bx0 + 0.4, x1 = bx1 - 0.4, z0 = bz0 + 0.4, zf = bz1 - 0.4, cx = (x0 + x1) / 2;
    caixa(g, x0, 0, z0, x1, 0.3, zf, [170, 126, 80]);
    for (const [a, b] of [[x0, z0], [x1, z0], [x0, zf], [x1, zf]]) caixa(g, a - 0.25, 0, b - 0.25, a + 0.25, 4.4, b + 0.25, MA);
    caixa(g, x0, 0.3, z0, x1, 4.2, z0 + 0.3, [180, 130, 80]); caixa(g, x0, 0.3, z0, x0 + 0.3, 2, zf, [180, 130, 80]); caixa(g, x1 - 0.3, 0.3, z0, x1, 2, zf, [180, 130, 80]);
    caixa(g, x0 + 0.3, 0.3, zf - 1.6, x1 - 0.3, 1.6, zf, [120, 84, 50]); caixa(g, x0 + 0.2, 1.6, zf - 1.7, x1 - 0.2, 1.75, zf + 0.1, [236, 240, 244]);
    for (let k = 0; k < 6; k++) elip(g, x0 + 1.2 + k * 1.3, 1.95, zf - 0.8, 0.55, 0.2, 0.22, 0, k % 2 ? [150, 170, 190] : [210, 120, 100]);
    telhado4(g, x0, z0, x1, zf, 4.3, [214, 184, 110], 0.8, 0.9); telhado4(g, x0 + 0.2, z0 + 0.2, x1 - 0.2, zf - 0.2, 4.1, [190, 160, 90], 0.8, 0.9);
    for (let k = 0; k < 4; k++) { const a = x0 + 1 + k * 1.9; caixa(g, a - 0.03, 2.9, zf + 0.6, a + 0.03, 3.9, zf + 0.66, [80, 80, 80]); elip(g, a, 2.5, zf + 0.63, 0.18, 0.55, 0.12, 0, [150, 170, 190]); }
    bloqA(x0 - 2.4, zf - 3, x0 - 0.6, zf - 0.8); caixa(g, x0 - 2.4, 0, zf - 3, x0 - 0.6, 1.3, zf - 0.8, [250, 250, 250]); caixa(g, x0 - 2.45, 1.3, zf - 3.05, x0 - 0.55, 1.45, zf - 0.75, [40, 120, 200]);
    placas.push({ txt: "PEIXE FRESCO", x: cx, y: 4.9, z: zf + 0.95 });
    bloqR(x1 + 4.5, (z0 + zf) / 2, 0.15, -1.2, -3.1, 1.2, 3.7); const B = (a, b, c, d, e, f, k) => caixaR(g, x1 + 4.5, 0, (z0 + zf) / 2, 0.15, a, b, c, d, e, f, k);
    B(-1.1, 0, -3, 1.1, 0.9, 3, [250, 250, 250]); B(-1.15, 0.6, -3.05, 1.15, 1.0, 3.05, [40, 120, 200]); B(-0.9, 0.9, -2.6, 0.9, 1.0, 2.6, [176, 128, 78]); B(-0.6, 0, 3, 0.6, 0.7, 3.6, [250, 250, 250]);
  }

  // lojinhas pequenas (pizzaria, confeitaria, livraria, pub, tattoo): fachada, vitrine, toldo, letreiro e um detalhe próprio
  function lojinhaF(cfg) { return function (g, bx0, bz0, bx1, bz1, placas) {
    const x0 = bx0 + 1.3, x1 = bx1 - 1.3, z0 = bz0 + 1.3, zf = bz1 - 0.6, cx = (x0 + x1) / 2, H = 6.4, BR = [250, 248, 240];
    caixa(g, x0 - 0.2, 0, z0 - 0.2, x1 + 0.2, 0.5, zf + 0.2, cfg.base || [178, 98, 66]); caixa(g, x0, 0.5, z0, x1, H, zf, cfg.parede);
    for (const [a, b] of [[x0, zf], [x1, zf], [x0, z0], [x1, z0]]) caixa(g, a - 0.25, 0.5, b - 0.25, a + 0.25, H, b + 0.25, cfg.canto || BR);
    caixa(g, x0 - 0.35, H, z0 - 0.35, x1 + 0.35, H + 0.6, zf + 0.35, cfg.canto || BR);
    const fac = (g, placas) => {                                           // fachada: vitrines, porta, toldo, letreiro e luminárias
      caixa(g, x0 + 0.8, 1.0, zf, cx - 1.6, 3.9, zf + 0.14, cfg.luz || [255, 224, 156], ACESO); caixa(g, cx + 1.6, 1.0, zf, x1 - 0.8, 3.9, zf + 0.14, cfg.luz || [255, 224, 156], ACESO);
      caixa(g, cx - 1.3, 0.5, zf, cx + 1.3, 3.8, zf + 0.12, cfg.canto || BR); caixa(g, cx - 1.05, 0.5, zf + 0.12, cx + 1.05, 3.6, zf + 0.2, cfg.porta || [120, 70, 40]);
      toldo(g, x0 + 0.4, x1 - 0.4, 4.8, zf + 0.12, 1.9, 0.9, cfg.toldo[0], cfg.toldo[1]);
      letreiro(g, placas, cx, H + 0.75, zf + 0.3, x1 - x0 - 0.8, cfg.placa, cfg.borda || BR, cfg.txt, cfg.neon);
      for (const s of [-1, 1]) lampadaParede(g, cx + s * 1.9, 2.9, zf); };
    fac(g, placas);
    { const tg = new Geo(4096), pl = [], zz = z0 + zf; fac(tg, pl);        // a mesma fachada nos fundos (loja no meio das casas aparece de qualquer lado)
      for (let i = 0; i < tg.n; i++) g.v(tg.p[i * 3], tg.p[i * 3 + 1], zz - tg.p[i * 3 + 2], tg.c[i * 4], tg.c[i * 4 + 1], tg.c[i * 4 + 2], tg.c[i * 4 + 3]);
      for (const p of pl) placas.push({ ...p, z: zz - p.z, nz: -(p.nz || 1), costas: true }); }
    janelasLado(g, x0, z0 + 1.5, zf - 1, [2.2], 3.5, 1.6, 1.8); janelasLado(g, x1, z0 + 1.5, zf - 1, [2.2], 3.5, 1.6, 1.8);
    if (cfg.extra) cfg.extra(g, x0, z0, x1, zf, cx, H);
  }; }
  const LOJINHAS = {
    pizzaria: lojinhaF({ txt: "BELLA PIZZA", parede: [196, 92, 66], canto: [240, 230, 214], placa: [40, 130, 70], toldo: [[40, 140, 70], [250, 250, 250]], extra: (g, x0, z0, x1, zf, cx, H) => {
      caixa(g, x1 - 2.8, H, z0 + 1, x1 - 1.2, H + 4, z0 + 2.6, [160, 76, 52]); caixa(g, x1 - 3, H + 4, z0 + 0.8, x1 - 1, H + 4.3, z0 + 2.8, [90, 90, 96]);
      elip(g, cx, H + 4.2, zf - 0.6, 2.0, 0.35, 2.0, 0, [236, 184, 92]); elip(g, cx, H + 4.45, zf - 0.6, 1.7, 0.2, 1.7, 0, [214, 60, 44]);
      for (let k = 0; k < 5; k++) caixa(g, cx - 1.1 + (k * 0.53) % 2.2, H + 4.6, zf - 1.5 + ((k * 0.79) % 1.8), cx - 0.8 + (k * 0.53) % 2.2, H + 4.75, zf - 1.2 + ((k * 0.79) % 1.8), [250, 240, 200]);
      cil(g, cx, zf - 0.6, H + 0.6, H + 4.0, 0.1, 4, [70, 70, 76]); } }),
    confeitaria: lojinhaF({ txt: "CONFEITARIA", parede: [250, 200, 216], canto: [255, 250, 252], placa: [230, 90, 140], toldo: [[240, 120, 160], [255, 250, 252]], luz: [255, 230, 240], extra: (g, x0, z0, x1, zf, cx, H) => {
      cil(g, cx, (z0 + zf) / 2, H + 0.6, H + 2.4, 1.6, 10, [214, 160, 100], 1.9); bola(g, cx, H + 2.9, (z0 + zf) / 2, 2.0, 0.65, [255, 170, 200], 4); bola(g, cx, H + 4.1, (z0 + zf) / 2, 0.45, 1, [220, 30, 50], 1);
      for (let k = 0; k < 6; k++) { const a = k * 1.05; caixa(g, cx + Math.cos(a) * 1.2 - 0.1, H + 3.4, (z0 + zf) / 2 + Math.sin(a) * 1.2 - 0.1, cx + Math.cos(a) * 1.2 + 0.1, H + 3.6, (z0 + zf) / 2 + Math.sin(a) * 1.2 + 0.1, [[120, 200, 255], [250, 220, 60], [140, 230, 140]][k % 3]); } } }),
    livraria: lojinhaF({ txt: "LIVRARIA CAFÉ", parede: [64, 110, 84], canto: [236, 224, 196], placa: [110, 70, 40], toldo: [[110, 70, 40], [236, 224, 196]], extra: (g, x0, z0, x1, zf, cx, H) => {
      for (let k = 0; k < 7; k++) caixa(g, x0 + 1 + k * 0.4, 1.05, zf + 0.15, x0 + 1.3 + k * 0.4, 2.0 + (k % 3) * 0.25, zf + 0.5, [[200, 60, 60], [60, 110, 200], [240, 190, 60], [80, 160, 90]][k % 4]);
      for (let k = 0; k < 7; k++) caixa(g, x1 - 3.8 + k * 0.4, 1.05, zf + 0.15, x1 - 3.5 + k * 0.4, 2.0 + (k % 2) * 0.3, zf + 0.5, [[80, 160, 90], [200, 60, 60], [240, 190, 60]][k % 3]);
      cil(g, x1 + 1.6, zf + 2.2, 0, 1.4, 0.1, 6, FERRO); cil(g, x1 + 1.6, zf + 2.2, 1.4, 1.5, 0.8, 10, [250, 250, 250]); cil(g, x1 + 1.6, zf + 2.2, 1.5, 1.9, 0.2, 8, [250, 250, 250]);
      caixa(g, cx - 1.5, H + 2.9, zf - 0.5, cx + 1.5, H + 4.2, zf - 0.1, [240, 236, 220]); caixa(g, cx - 1.5, H + 2.9, zf - 0.5, cx - 1.3, H + 4.2, zf - 0.1, [110, 70, 40]); } }),
    pub: lojinhaF({ txt: "PUB DE ROCK", parede: [34, 30, 38], canto: [60, 56, 64], placa: [200, 30, 40], borda: [20, 20, 24], toldo: [[20, 20, 24], [200, 30, 40]], luz: [255, 120, 90], neon: true, porta: [20, 20, 24], base: [20, 20, 24], extra: (g, x0, z0, x1, zf, cx, H) => {
      caixaR(g, cx, H + 4.6, zf - 0.2, 0, -0.4, -1.6, -0.05, 0.4, 1.0, 0.05, [255, 60, 60], ACESO); caixaR(g, cx, H + 4.6, zf - 0.2, 0, -0.9, -2.8, -0.05, 0.9, -1.4, 0.05, [255, 60, 60], ACESO);
      caixaR(g, cx, H + 4.6, zf - 0.2, 0, -0.12, 1.0, -0.05, 0.12, 2.6, 0.05, [255, 220, 80], ACESO); cil(g, cx, zf - 0.2, H + 0.6, H + 2.0, 0.1, 4, [60, 60, 66]);
      for (const s of [-1, 1]) caixa(g, cx + s * 3 - 0.5, 0, zf + 1.2, cx + s * 3 + 0.5, 1.1, zf + 2.2, [60, 50, 40]); } }),
    tattoo: lojinhaF({ txt: "TATTOO TOKYO", parede: [60, 40, 90], canto: [30, 24, 44], placa: [30, 24, 44], borda: [255, 80, 200], toldo: [[30, 24, 44], [200, 60, 180]], luz: [200, 120, 255], neon: true, porta: [30, 24, 44], base: [30, 24, 44], extra: (g, x0, z0, x1, zf, cx, H) => {
      disco(g, cx, H + 4, zf - 0.2, 1.6, 12, [[255, 80, 200]], ACESO); disco(g, cx, H + 4, zf - 0.15, 1.2, 12, [[30, 24, 44]]); caixa(g, cx - 0.2, H + 3.2, zf - 0.12, cx + 0.2, H + 4.8, zf - 0.08, [80, 220, 255], ACESO);
      cil(g, cx, zf - 0.2, H + 0.6, H + 2.4, 0.1, 4, [60, 60, 66]); } }),
  };
  // 🎄 árvore de Natal gigante: pinheiro em camadas, festão dourado, bolas, luzinhas piscando, estrela e presentes
  function arvoreNatal(g, x, z, h) {
    bloqA(x - 3.6, z - 3.6, x + 3.6, z + 3.6);
    cil(g, x, z, 0, 0.8, 3.4, 10, [176, 128, 78]); cil(g, x, z, 0.8, 2.2, 0.6, 6, [110, 76, 46]);
    const camadas = 5, verdes = [[30, 110, 60], [36, 124, 66], [30, 110, 60], [42, 134, 72], [36, 124, 66]];
    for (let k = 0; k < camadas; k++) { const y0 = 1.8 + k * (h - 4) / camadas, y1 = y0 + (h - 4) / camadas + 1.6, r = 3.6 * (1 - k / (camadas + 0.6));
      cil(g, x, z, y0, y1, r, 12, verdes[k], r * 0.25); }
    for (let k = 0; k < 70; k++) { const t = k / 70, yy = 2 + t * (h - 5), r = 3.5 * (1 - (yy - 1.8) / (h - 1.6)) + 0.15, a = k * 0.95, q = 0.2;
      caixa(g, x + Math.cos(a) * r - q, yy - q, z + Math.sin(a) * r - q, x + Math.cos(a) * r + q, yy + q, z + Math.sin(a) * r + q, CORES_NATAL[k % CORES_NATAL.length], PISCA); }
    for (let k = 0; k < 120; k++) { const t = k / 120, yy = 2.4 + t * (h - 6), r = 3.55 * (1 - (yy - 1.8) / (h - 1.6)) + 0.1, a = t * 6.283 * 4, q = 0.11;   // festão dourado em espiral
      caixa(g, x + Math.cos(a) * r - q, yy - q, z + Math.sin(a) * r - q, x + Math.cos(a) * r + q, yy + q, z + Math.sin(a) * r + q, [236, 196, 70], ACESO); }
    for (let k = 0; k < 14; k++) { const yy = 2.6 + (k * 0.61 % 1) * (h - 7), r = 3.6 * (1 - (yy - 1.8) / (h - 1.6)) + 0.3, a = k * 2.2;
      bola(g, x + Math.cos(a) * r, yy, z + Math.sin(a) * r, 0.42, 1, [[220, 40, 50], [240, 200, 60], [60, 110, 220]][k % 3], k); }
    const ys = h - 1.2; caixa(g, x - 0.12, h - 2.4, z - 0.12, x + 0.12, ys, z + 0.12, [236, 196, 70]);
    for (let k = 0; k < 5; k++) { const a = k / 5 * 6.283 + 1.5708, b = a + 0.6283;                                       // estrela
      tri(g, [x, ys, z], [x + Math.cos(a) * 1.4, ys + Math.sin(a) * 1.4, z], [x + Math.cos(b) * 0.55, ys + Math.sin(b) * 0.55, z], [255, 220, 80], ACESO);
      tri(g, [x, ys, z], [x + Math.cos(a) * 1.4, ys + Math.sin(a) * 1.4, z], [x + Math.cos(a - 0.6283) * 0.55, ys + Math.sin(a - 0.6283) * 0.55, z], [255, 220, 80], ACESO); }
    [[-2.4, 3.2, 1.3, [220, 50, 60], [250, 220, 80]], [1.0, 3.5, 1.0, [60, 120, 220], [250, 250, 250]], [2.9, 2.0, 1.2, [60, 170, 90], [220, 50, 60]], [-3.3, 0.2, 0.9, [250, 210, 60], [220, 50, 60]], [0.2, -3.6, 1.1, [170, 80, 200], [250, 220, 80]]]
      .forEach(([dx, dz, s, c1, c2]) => { const px = x + dx, pz = z + dz; caixa(g, px - s, 0, pz - s, px + s, s * 1.4, pz + s, c1);
        caixa(g, px - 0.15, 0, pz - s - 0.02, px + 0.15, s * 1.4 + 0.03, pz + s + 0.02, c2); caixa(g, px - s - 0.02, 0, pz - 0.15, px + s + 0.02, s * 1.4 + 0.03, pz + 0.15, c2);
        caixa(g, px - 0.4, s * 1.4, pz - 0.15, px + 0.4, s * 1.4 + 0.5, pz + 0.15, c2); });
    pocasL.push([x, z, 10, [255, 200, 120]]);
  }
  // varal de luzinhas entre dois pontos (com uma barriguinha no meio)
  function varal(g, ax, az, bx, bz, y) { const n = Math.round(Math.hypot(bx - ax, bz - az) / 1.1);
    for (let k = 0; k <= n; k++) { const t = k / n, px = ax + (bx - ax) * t, pz = az + (bz - az) * t, py = y - Math.sin(t * Math.PI) * 1.1, q = 0.15;
      caixa(g, px - q, py - q, pz - q, px + q, py + q, pz + q, CORES_NATAL[k % CORES_NATAL.length], PISCA); } }
  // 🎄 Praça da Figueira no Natal: árvore gigante num canto, postes nos 4 cantos com varais de luz em volta
  function pracaNatalM(g, bx0, bz0, bx1, bz1, placas, R) {
    if (!natal) return;
    const [x0, z0, x1, z1] = R, a = 4.5, c = [[x0 + a, z0 + a], [x1 - a, z0 + a], [x1 - a, z1 - a], [x0 + a, z1 - a]];
    for (const [px, pz] of c) { cil(g, px, pz, 0, 5.4, 0.14, 6, FERRO); caixa(g, px - 0.45, 5.4, pz - 0.45, px + 0.45, 6.1, pz + 0.45, [255, 236, 170], ACESO); caixa(g, px - 0.6, 6.1, pz - 0.6, px + 0.6, 6.3, pz + 0.6, FERRO);
      bloqA(px - 0.3, pz - 0.3, px + 0.3, pz + 0.3); pocasL.push([px, pz, 7, [255, 220, 150]]); }
    for (let k = 0; k < 4; k++) varal(g, c[k][0], c[k][1], c[(k + 1) % 4][0], c[(k + 1) % 4][1], 5.2);
    arvoreNatal(g, x0 + 9.5, z1 - 9.5, 17);
    placas.push({ txt: "FELIZ NATAL!", x: x0 + 9.5, y: 19.5, z: z1 - 9.5 });
  }
  // 🎤 ESPAÇO DE EVENTOS: palco com treliça (box truss), telão de LED aceso, caixas de som, luzes coloridas, grade, tenda da mesa de som, food truck, bar e bandeirolas
  function eventosM(g, bx0, bz0, bx1, bz1, placas, R) {
    const x0 = bx0 + 0.5, x1 = bx1 - 0.5, z0 = bz0 + 0.5, zf = bz1 - 0.5, cx = (x0 + x1) / 2, D = 1.8, PR = [34, 32, 42], AL = [200, 204, 212], ROXO = [120, 60, 200];
    caixa(g, x0, 0, z0, x1, D, zf, PR); caixa(g, x0 - 0.05, 0.2, zf - 0.05, x1 + 0.05, D - 0.2, zf + 0.05, [24, 22, 30]);
    for (let k = 0; k < 3; k++) caixa(g, cx - 3 + k * 0.4 - 0.4, 0, zf + k * 0.6, cx + 3 - k * 0.4 + 0.4, D - k * 0.6, zf + 0.6 + k * 0.6, [60, 58, 70]);   // escadinha
    // telão de LED
    const tl0 = cx - 9, tl1 = cx + 9; caixa(g, tl0 - 0.4, D, z0 + 0.2, tl1 + 0.4, D + 8.4, z0 + 0.9, [20, 20, 26]);
    const LED = [[255, 60, 180], [140, 70, 255], [60, 140, 255], [60, 220, 255], [255, 210, 70]];
    for (let i = 0; i < 9; i++) for (let j = 0; j < 4; j++) caixa(g, tl0 + i * 2 + 0.05, D + 0.3 + j * 1.95, z0 + 0.9, tl0 + i * 2 + 1.95, D + 2.2 + j * 1.95, z0 + 1.0, LED[(i + j * 2) % LED.length], PISCA);
    // treliça: 4 torres e quadro em cima com cobertura
    const tz1 = zf - 0.3, TH = 12, tor = [[x0 + 0.4, z0 + 0.4], [x1 - 0.4, z0 + 0.4], [x0 + 0.4, tz1], [x1 - 0.4, tz1]];
    const trelica = (a, b, c, d, y) => { caixa(g, Math.min(a, c) - 0.35, y - 0.35, Math.min(b, d) - 0.35, Math.max(a, c) + 0.35, y - 0.25, Math.max(b, d) + 0.35, AL);
      caixa(g, Math.min(a, c) - 0.35, y + 0.25, Math.min(b, d) - 0.35, Math.max(a, c) + 0.35, y + 0.35, Math.max(b, d) + 0.35, AL); };
    for (const [a, b] of tor) { for (const [dx, dz] of [[-0.35, -0.35], [0.35, -0.35], [-0.35, 0.35], [0.35, 0.35]]) caixa(g, a + dx - 0.07, 0, b + dz - 0.07, a + dx + 0.07, TH, b + dz + 0.07, AL);
      for (let y = 1; y < TH; y += 1.2) caixa(g, a - 0.42, y, b - 0.42, a + 0.42, y + 0.08, b + 0.42, AL); }
    trelica(x0 + 0.4, z0 + 0.4, x1 - 0.4, z0 + 0.4, TH); trelica(x0 + 0.4, tz1, x1 - 0.4, tz1, TH); trelica(x0 + 0.4, z0 + 0.4, x0 + 0.4, tz1, TH); trelica(x1 - 0.4, z0 + 0.4, x1 - 0.4, tz1, TH);
    quad(g, [x0 - 0.6, TH + 0.4, z0 - 0.6], [x1 + 0.6, TH + 0.4, z0 - 0.6], [x1 + 0.6, TH + 1.6, tz1 + 0.8], [x0 - 0.6, TH + 1.6, tz1 + 0.8], rgb([28, 26, 36]), 1);   // cobertura
    for (let x = x0 + 2; x < x1 - 1; x += 2.2) { const c = LED[Math.floor(x) % LED.length];                                   // refletores na treliça da frente
      caixa(g, x - 0.35, TH - 1.2, tz1 - 0.35, x + 0.35, TH - 0.4, tz1 + 0.35, [40, 40, 48]); caixa(g, x - 0.25, TH - 1.35, tz1 - 0.25, x + 0.25, TH - 1.2, tz1 + 0.25, c, PISCA); }
    caixa(g, cx - 8, TH + 0.4, tz1 + 0.3, cx + 8, TH + 2.8, tz1 + 0.6, ROXO);
    placas.push({ txt: "ESPAÇO DE EVENTOS", x: cx, y: TH + 1.1, z: tz1 + 0.9, larg: 16, cor: "#ff9cf0" });
    // caixas de som (PA) dos dois lados e no palco: bateria e microfone
    for (const s of [-1, 1]) { const px = s < 0 ? x0 - 2.2 : x1 + 2.2, pz = zf - 2;
      for (let k = 0; k < 3; k++) { caixa(g, px - 1.5, k * 2.2, pz - 1.3, px + 1.5, k * 2.2 + 2.1, pz + 1.3, PR); disco(g, px, k * 2.2 + 1.05, pz + 1.31, 0.75, 10, [[80, 80, 92]]); }
      bloqA(px - 1.6, pz - 1.4, px + 1.6, pz + 1.4); }
    cil(g, cx + 4, z0 + 4, D, D + 0.9, 0.9, 10, [220, 40, 50]); cil(g, cx + 5.6, z0 + 4.6, D, D + 0.7, 0.6, 10, [220, 220, 230]); cil(g, cx + 2.6, z0 + 4.6, D, D + 0.7, 0.6, 10, [220, 220, 230]);
    cil(g, cx, zf - 2, D, D + 3.2, 0.06, 4, [120, 120, 130]); bola(g, cx, D + 3.3, zf - 2, 0.2, 1, [60, 60, 66], 1);
    // pista: grade na frente do palco, tenda da mesa de som, food truck, bar, torres de luz, bandeirolas e cerca com entrada
    const [rx0, rz0, rx1, rz1] = R, fz = bz1 + 2;
    for (let x = x0 + 1; x < x1 - 1; x += 1.6) { caixa(g, x, 0, fz - 0.06, x + 1.5, 1.25, fz + 0.06, [210, 214, 222]); for (let k = 1; k < 5; k++) caixa(g, x + k * 0.3, 0.1, fz - 0.03, x + k * 0.3 + 0.05, 1.2, fz + 0.03, [150, 154, 162]); }
    bloqA(x0 + 1, fz - 0.3, x1 - 1, fz + 0.3);
    const tx = cx, tz = bz1 + 18; for (const [a, b] of [[-2.5, -2], [2.5, -2], [-2.5, 2], [2.5, 2]]) cil(g, tx + a, tz + b, 0, 3.2, 0.1, 4, [220, 220, 226]);
    quad(g, [tx - 3, 3.2, tz - 2.5], [tx + 3, 3.2, tz - 2.5], [tx, 4.4, tz], [tx, 4.4, tz], rgb([250, 250, 250]), 1); quad(g, [tx - 3, 3.2, tz + 2.5], [tx + 3, 3.2, tz + 2.5], [tx, 4.4, tz], [tx, 4.4, tz], rgb([235, 235, 240]), 1);
    quad(g, [tx - 3, 3.2, tz - 2.5], [tx - 3, 3.2, tz + 2.5], [tx, 4.4, tz], [tx, 4.4, tz], rgb([245, 245, 248]), 1); quad(g, [tx + 3, 3.2, tz - 2.5], [tx + 3, 3.2, tz + 2.5], [tx, 4.4, tz], [tx, 4.4, tz], rgb([245, 245, 248]), 1);
    caixa(g, tx - 2, 0, tz - 0.6, tx + 2, 1.5, tz + 0.6, PR); caixa(g, tx - 1.8, 1.5, tz - 0.5, tx + 1.8, 1.7, tz + 0.3, [60, 60, 70]);
    for (let k = 0; k < 8; k++) caixa(g, tx - 1.6 + k * 0.45, 1.7, tz - 0.3, tx - 1.4 + k * 0.45, 1.8, tz + 0.1, LED[k % LED.length], PISCA);
    bloqA(tx - 2.7, tz - 2.2, tx + 2.7, tz + 2.2);
    { const fx = rx0 + 4.5, fzz = bz1 + 12, B = (a, b, c, d, e, f, k, al) => caixaR(g, fx, 0, fzz, Math.PI / 2, a, b, c, d, e, f, k, al);   // food truck
      bloqR(fx, fzz, Math.PI / 2, -1.9, -4, 1.9, 4);
      for (const [a, b] of [[-1.5, -2.6], [1.5, -2.6], [-1.5, 2.6], [1.5, 2.6]]) B(a - 0.35, 0, b - 0.65, a + 0.35, 1.3, b + 0.65, [30, 30, 36]);
      B(-1.8, 0.6, -3.8, 1.8, 4.2, 3.8, [250, 200, 60]); B(1.8, 1.8, -2.5, 1.86, 3.4, 1.5, [255, 230, 170], ACESO); B(1.8, 3.4, -2.7, 3.0, 3.55, 1.7, [220, 60, 50]);
      B(-1.6, 2.0, 3.78, 1.6, 3.4, 3.86, VIDRO, ACESO); B(-1.0, 4.2, -2, 1.0, 5.2, 0, [220, 60, 50]); placas.push({ txt: "LANCHES", x: fx, y: 5.6, z: fzz }); }
    { const bx = rx1 - 6, bz = bz1 + 12; for (const [a, b] of [[-3, -2], [3, -2], [-3, 2], [3, 2]]) cil(g, bx + a, bz + b, 0, 3, 0.1, 4, [220, 220, 226]);   // bar (tenda)
      toldo(g, bx - 3.2, bx + 3.2, 3.6, bz - 2.4, 4.8, 0.7, ROXO, [250, 250, 250]); caixa(g, bx - 2.6, 0, bz + 1.2, bx + 2.6, 1.6, bz + 2, [110, 70, 40]);
      for (let k = 0; k < 5; k++) caixa(g, bx - 2 + k, 1.6, bz + 1.4, bx - 1.75 + k, 2.2, bz + 1.65, [[60, 160, 70], [200, 80, 60], [240, 200, 60]][k % 3]);
      bloqA(bx - 3.2, bz - 2.2, bx + 3.2, bz + 2.2); placas.push({ txt: "BAR", x: bx, y: 4.6, z: bz + 2.6 }); }
    for (const [a, b] of [[rx0 + 2.5, rz1 - 3], [rx1 - 2.5, rz1 - 3]]) { for (let y = 0; y < 9; y += 1.5) caixa(g, a - 0.5, y, b - 0.5, a + 0.5, y + 0.12, b + 0.5, AL);
      for (const [dx, dz] of [[-0.45, -0.45], [0.45, -0.45], [-0.45, 0.45], [0.45, 0.45]]) caixa(g, a + dx - 0.06, 0, b + dz - 0.06, a + dx + 0.06, 9, b + dz + 0.06, AL);
      caixa(g, a - 1.2, 9, b - 0.6, a + 1.2, 10, b + 0.6, [40, 40, 48]); caixa(g, a - 1, 9.1, b - 0.7, a + 1, 9.9, b - 0.6, [255, 240, 200], ACESO); bloqA(a - 0.6, b - 0.6, a + 0.6, b + 0.6);
      pocasL.push([a, b - 8, 8, [200, 160, 255]]); }
    for (let k = 0; k < 3; k++) { const zz = bz1 + 6 + k * 7, n = Math.round((rx1 - rx0 - 4) / 1.2);                                 // bandeirolas
      for (let i = 0; i < n; i++) { const t = i / n, x = rx0 + 2 + t * (rx1 - rx0 - 4), y = 6.5 - Math.sin(t * Math.PI) * 1.4;
        tri(g, [x, y, zz], [x + 0.9, y, zz], [x + 0.45, y - 0.9, zz], [[255, 80, 80], [255, 210, 60], [80, 180, 255], [120, 220, 120], [200, 120, 255]][(i + k) % 5]); } }
    for (const [a, b] of [[rx0 + 1, rz0 + 1], [rx1 - 1, rz0 + 1]]) cil(g, a, b + 4, 0, 7, 0.08, 4, AL);
    alambradoLote(g, rx0 + 0.8, bz1 + 1, rx1 - 0.8, rz1 - 0.8, (rx0 + rx1) / 2);
  }
  // ♻️ LIXÃO DA ILHA (centro de reciclagem): galpão de triagem com esteira, caçambas coloridas, montanhas de lixo, fardos, caminhão compactador, escavadeira e gaivotas
  function lixaoM(g, bx0, bz0, bx1, bz1, placas, R) {
    const [rx0, rz0, rx1, rz1] = R, cx = (rx0 + rx1) / 2, L = rx1 - rx0, D = rz1 - rz0, AM = [240, 196, 40], PR = [40, 40, 46];
    const hs = (a, b) => { const x = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return x - Math.floor(x); };
    // piso de concreto na frente do galpão e caminho até o portão
    caixa(g, rx0 + 2, 0, rz0 + 2, rx0 + L * 0.55, 0.06, rz0 + 17, [170, 170, 174]); caixa(g, cx - 3, 0, rz0 + 17, cx + 3, 0.05, rz1 - 1, [150, 140, 120]);
    // galpão de triagem (estrutura de ferro, telhado curvo verde, aberto na frente)
    { const x0 = rx0 + 3, x1 = rx0 + L * 0.55, z0 = rz0 + 3, z1 = rz0 + 13, Hh = 5;
      for (let x = x0; x <= x1 + 0.01; x += (x1 - x0) / 4) for (const z of [z0, z1]) caixa(g, x - 0.18, 0, z - 0.18, x + 0.18, Hh, z + 0.18, [90, 96, 104]);
      caixa(g, x0, 0, z0, x1, Hh, z0 + 0.2, [200, 206, 196]); caixa(g, x0, 0, z0, x0 + 0.2, Hh, z1, [200, 206, 196]); caixa(g, x1 - 0.2, 0, z0, x1, Hh, z1, [200, 206, 196]);
      for (let k = 0; k < 8; k++) { const a0 = k / 8 * Math.PI, a1 = (k + 1) / 8 * Math.PI, rz = (z1 - z0) / 2 + 0.6, cz = (z0 + z1) / 2;   // telhado em arco
        quad(g, [x0 - 0.4, Hh + Math.sin(a0) * 2.2, cz - Math.cos(a0) * rz], [x1 + 0.4, Hh + Math.sin(a0) * 2.2, cz - Math.cos(a0) * rz],
                [x1 + 0.4, Hh + Math.sin(a1) * 2.2, cz - Math.cos(a1) * rz], [x0 - 0.4, Hh + Math.sin(a1) * 2.2, cz - Math.cos(a1) * rz], rgb(k % 2 ? [60, 150, 90] : [70, 165, 100]), 1);
        quad(g, [x0 - 0.4, Hh + Math.sin(a1) * 2.2, cz - Math.cos(a1) * rz], [x1 + 0.4, Hh + Math.sin(a1) * 2.2, cz - Math.cos(a1) * rz],
                [x1 + 0.4, Hh + Math.sin(a0) * 2.2, cz - Math.cos(a0) * rz], [x0 - 0.4, Hh + Math.sin(a0) * 2.2, cz - Math.cos(a0) * rz], rgb([50, 120, 70]), 1); }
      caixa(g, x0 + 1.5, 1.0, z0 + 4, x1 - 1.5, 1.25, z0 + 5.6, PR);                                               // esteira
      for (let x = x0 + 1.5; x < x1 - 1.5; x += 1.2) caixa(g, x, 0, z0 + 4.1, x + 0.15, 1.0, z0 + 4.25, [120, 124, 130]);
      for (let x = x0 + 2; x < x1 - 2; x += 0.9) { const c = [[220, 60, 50], [60, 120, 210], [240, 210, 70], [80, 170, 90], [250, 250, 250]][Math.floor(hs(x, 3) * 5)];
        caixa(g, x, 1.25, z0 + 4.4 + hs(x, 1) * 0.6, x + 0.45, 1.6, z0 + 4.8 + hs(x, 1) * 0.6, c); }
      for (const xx of [x0 + 3, x1 - 3]) caixa(g, xx - 0.6, 0, z0 + 6.4, xx + 0.6, 1.4, z0 + 7.4, [240, 200, 60]);   // tambores de triagem
      caixa(g, x0 + 0.5, Hh - 1.6, z1 + 0.05, x1 - 0.5, Hh - 0.2, z1 + 0.25, [60, 150, 90]);
      placas.push({ txt: "♻️ TRIAGEM", x: (x0 + x1) / 2, y: Hh - 1.2, z: z1 + 0.5 });
      bloqA(x0 - 0.2, z0 - 0.2, x1 + 0.2, z0 + 0.4); bloqA(x0 - 0.2, z0, x0 + 0.4, z1); bloqA(x1 - 0.4, z0, x1 + 0.2, z1); bloqA(x0 + 1.5, z0 + 4, x1 - 1.5, z0 + 5.6); }
    // caçambas de coleta seletiva com tampa e símbolo
    { const C = [[[40, 150, 70], "VIDRO"], [[40, 100, 200], "PAPEL"], [[230, 190, 30], "METAL"], [[210, 50, 45], "PLÁSTICO"]], x0 = rx0 + L * 0.6, z = rz0 + 5;
      C.forEach(([c], k) => { const x = x0 + k * 3.4;
        caixa(g, x, 0.3, z, x + 2.8, 2.2, z + 2.2, c); caixa(g, x - 0.1, 2.2, z - 0.1, x + 2.9, 2.45, z + 2.3, escurece(c, 0.75));
        caixa(g, x + 0.9, 1.0, z + 2.2, x + 1.9, 1.7, z + 2.25, [250, 250, 250]); for (const xx of [x + 0.4, x + 2.4]) cil(g, xx, z + 1.1, 0, 0.3, 0.25, 8, PR); });
      bloqA(x0 - 0.2, z - 0.2, x0 + 13.6, z + 2.4); }
    // montanhas de lixo: terra, sacos coloridos, pneus, caixas e garrafas
    const montes = [[rx0 + L * 0.28, rz0 + D * 0.5, 5.5], [rx0 + L * 0.75, rz0 + D * 0.42, 4.8], [rx0 + L * 0.7, rz0 + D * 0.7, 4.2]];
    montes.forEach(([mx, mz, r], k) => {
      bola(g, mx, -r * 0.35, mz, r, 0.55, [120, 104, 80], k + 3); bola(g, mx + r * 0.35, -r * 0.3, mz - r * 0.2, r * 0.7, 0.6, [104, 92, 72], k + 9);
      for (let i = 0; i < 26; i++) { const a = hs(i, k) * Math.PI * 2, d = Math.sqrt(hs(k, i)) * r * 0.85, x = mx + Math.cos(a) * d, z = mz + Math.sin(a) * d * 0.9;
        const y = Math.max(0.2, (1 - (d / r) ** 2) * r * 0.5) - 0.15, t = hs(i * 3, k);
        if (t < 0.45) bola(g, x, y + 0.3, z, 0.45 + hs(i, 7) * 0.25, 0.8, [[30, 30, 34], [50, 110, 60], [60, 90, 170], [200, 60, 50], [230, 230, 230]][Math.floor(hs(i, 2) * 5)], i);   // sacos
        else if (t < 0.6) { cil(g, x, z, y, y + 0.35, 0.55, 10, [34, 34, 38]); cil(g, x, z, y + 0.35, y + 0.36, 0.25, 8, [70, 70, 74]); }                                         // pneu
        else if (t < 0.8) caixaR(g, x, y, z, hs(i, 5) * 3, -0.4, 0, -0.3, 0.4, 0.55, 0.3, [190, 150, 100]);                                                              // caixa de papelão
        else cil(g, x, z, y, y + 0.5, 0.1, 6, [[120, 200, 120], [140, 190, 230], [230, 230, 230]][Math.floor(hs(i, 4) * 3)]); }                                          // garrafa
      for (let b = 0; b < 3; b++) { const a = b * 2.1 + k, bx = mx + Math.cos(a) * r * 0.3, bz = mz + Math.sin(a) * r * 0.3, by = r * 0.5;                           // gaivotas pousadas
        elip(g, bx, by + 0.25, bz, 0.35, 0.2, 0.18, a, [250, 250, 250]); bola(g, bx + Math.cos(a) * 0.3, by + 0.45, bz - Math.sin(a) * 0.3, 0.14, 1, [250, 250, 250], b);
        caixa(g, bx - 0.25, by + 0.28, bz - 0.04, bx + 0.25, by + 0.34, bz + 0.04, [160, 166, 176]); }
      bloqA(mx - r * 0.8, mz - r * 0.7, mx + r * 0.8, mz + r * 0.7); });
    // escavadeira amarela no pé do monte grande
    { const ex = montes[0][0] + 6.5, ez = montes[0][1] + 2.5;
      caixa(g, ex - 1.6, 0, ez - 1.3, ex + 1.6, 0.7, ez + 1.3, PR); caixa(g, ex - 1.2, 0.7, ez - 1.0, ex + 1.2, 1.9, ez + 1.0, AM);
      caixa(g, ex - 1.1, 1.9, ez - 0.9, ex + 0.2, 3.1, ez + 0.4, AM); caixa(g, ex - 1.05, 2.1, ez + 0.4, ex + 0.15, 2.9, ez + 0.45, [150, 205, 240], 254);
      caixaR(g, ex - 1.2, 2.2, ez, 0, -3.2, -0.2, -0.25, 0, 0.2, 0.25, AM); caixaR(g, ex - 4.2, 0.3, ez, 0, -0.4, 0, -0.6, 0.4, 2.1, 0.6, AM);
      caixa(g, ex - 5.1, 0, ez - 0.7, ex - 3.9, 0.7, ez + 0.7, [90, 90, 96]); bloqA(ex - 5.2, ez - 1.4, ex + 1.7, ez + 1.4); }
    // fardos de recicláveis prensados
    for (let k = 0; k < 6; k++) { const fx = rx0 + 4 + (k % 3) * 2.2, fz = rz0 + D * 0.72 + Math.floor(k / 3) * 2.2, c = [[60, 110, 200], [200, 60, 50], [180, 180, 186], [240, 200, 60], [80, 160, 90], [150, 110, 70]][k];
      caixa(g, fx, 0, fz, fx + 2, 1.5, fz + 2, c); caixa(g, fx - 0.02, 0.45, fz - 0.02, fx + 2.02, 0.55, fz + 2.02, [40, 40, 40]); caixa(g, fx - 0.02, 1.0, fz - 0.02, fx + 2.02, 1.1, fz + 2.02, [40, 40, 40]);
      if (k < 3) caixa(g, fx + 0.2, 1.5, fz + 0.2, fx + 1.8, 2.8, fz + 1.8, c); }
    bloqA(rx0 + 3.8, rz0 + D * 0.72 - 0.2, rx0 + 10.6, rz0 + D * 0.72 + 4.6);
    // caminhão de lixo compactador perto do portão
    { const tx = cx + 7, tz = rz1 - 9, B = (a, b, c, d, e, f, k, al) => caixaR(g, tx, 0, tz, 0, a, b, c, d, e, f, k, al);
      for (const [a, b] of [[-1.2, -2.6], [1.2, -2.6], [-1.2, 0], [1.2, 0], [-1.2, 2.4], [1.2, 2.4]]) B(a - 0.3, 0, b - 0.55, a + 0.3, 1.1, b + 0.55, PR);
      B(-1.3, 0.6, -3.3, 1.3, 3.8, 1.4, [250, 250, 250]); B(-1.32, 2.2, -3.3, 1.32, 2.6, 1.4, [70, 170, 90]); B(-1.2, 0.6, 1.4, 1.2, 3.0, 3.4, [240, 140, 40]);
      B(-1.0, 1.8, 3.38, 1.0, 2.7, 3.45, [150, 205, 240], 254); B(-1.4, 0.4, -3.6, 1.4, 3.6, -3.3, [120, 124, 130]);
      bloqA(tx - 1.5, tz - 3.7, tx + 1.5, tz + 3.5); placas.push({ txt: "COLETA", x: tx + 1.5, y: 3.1, z: tz - 1 }); }
    // pátio de compostagem (leiras de terra escura com plantinhas) no canto
    for (let k = 0; k < 3; k++) { const lz = rz1 - 6 - k * 3, lx0 = rx0 + 3, lx1 = rx0 + L * 0.35;
      for (let x = lx0; x < lx1; x += 1.2) bola(g, x, -0.1, lz, 0.9, 0.7, [84, 64, 44], x * 7 + k); if (k === 0) for (let x = lx0; x < lx1; x += 1.5) bola(g, x, 0.5, lz - 0.3, 0.25, 1, [90, 170, 80], x); }
    placas.push({ txt: "🌱 COMPOSTAGEM", x: rx0 + 3 + L * 0.16, y: 2.2, z: rz1 - 4 });
    // portão com letreiro, cerca e postes
    for (const s of [-1, 1]) caixa(g, cx + s * 5 - 0.35, 0, rz1 - 1.15, cx + s * 5 + 0.35, 4.2, rz1 - 0.45, [90, 150, 100]);
    letreiro(g, placas, cx, 4.2, rz1 - 0.5, 10.4, [40, 120, 70], [250, 250, 250], "♻️ LIXÃO DA ILHA", true);
    for (const [px, pz] of [[rx0 + L * 0.58, rz0 + 15], [rx1 - 3, rz0 + D * 0.55], [rx0 + 3, rz0 + D * 0.62]]) posteJardim(g, px, pz);
    alambradoLote(g, rx0 + 0.8, rz0 + 0.8, rx1 - 0.8, rz1 - 0.8, cx);
    caixa(g, rx0 + 0.8, 1.5, rz0 + 0.75, rx1 - 0.8, 1.55, rz0 + 0.85, [150, 154, 162]);
    for (let k = 0; Math.round((rx1 - rx0 - 2) / 2) > k; k++) { const px = rx0 + 0.8 + k * 2; caixa(g, px - 0.1, 0, rz0 + 0.7, px + 0.1, 1.5, rz0 + 0.9, [150, 154, 162]); }
    bloqA(rx0 + 0.6, rz0 + 0.5, rx1 - 0.6, rz0 + 1.1);
  }
  // 🏛️ PREFEITURA: palácio claro com pórtico de colunas, frontão com brasão e relógio, cúpula verde com mastro, alas com janelões em arco, escadaria, chafariz, jardins e bandeiras
  function prefeituraM(g, bx0, bz0, bx1, bz1, placas, R) {
    const [rx0, rz0, rx1, rz1] = R, cx = (bx0 + bx1) / 2, PAR = [246, 238, 216], BR = [252, 250, 244], PEDRA = [196, 188, 172], TEL = [92, 108, 130], OURO = [214, 172, 60];
    const x0 = bx0 + 0.5, x1 = bx1 - 0.5, z0 = bz0 + 0.5, zf = bz1 - 3.5, hc = Math.min(9, (x1 - x0) * 0.22);   // hc = meia largura do bloco central
    caixa(g, x0 - 0.6, 0, z0 - 0.6, x1 + 0.6, 1.0, zf + 0.6, PEDRA);                                                  // embasamento
    // alas
    for (const [a, b] of [[x0, cx - hc], [cx + hc, x1]]) { const Hw = 8.5;
      caixa(g, a, 1, z0 + 1, b, Hw, zf - 1.5, PAR); caixa(g, a - 0.3, Hw - 0.6, z0 + 0.7, b + 0.3, Hw, zf - 1.2, BR); caixa(g, a - 0.2, 4.4, zf - 1.6, b + 0.2, 4.7, zf - 1.3, BR);
      telhado4(g, a, z0 + 1, b, zf - 1.5, Hw, TEL, 0.45, 0.5);
      for (let x = a + 1.6; x < b - 1.4; x += 3.1) for (const y of [1.9, 5.3]) {                                       // janelões com arco e moldura
        caixa(g, x - 0.85, y - 0.25, zf - 1.5, x + 0.85, y + 2.4, zf - 1.38, BR); caixa(g, x - 0.6, y, zf - 1.5, x + 0.6, y + 2.0, zf - 1.3, VIDRO, ACESO);
        arcoZ(g, x, y + 2.0, zf - 1.28, 0.6, VIDRO, ACESO); caixa(g, x - 0.9, y - 0.45, zf - 1.5, x + 0.9, y - 0.25, zf - 1.15, BR); }
      janelasLado(g, a, z0 + 2, zf - 2.5, [2, 5.4], 3, 1.2, 2); janelasLado(g, b, z0 + 2, zf - 2.5, [2, 5.4], 3, 1.2, 2); }
    // bloco central
    const Hc = 11; caixa(g, cx - hc, 1, z0, cx + hc, Hc, zf, PAR); caixa(g, cx - hc - 0.35, Hc - 0.7, z0 - 0.3, cx + hc + 0.35, Hc, zf + 0.3, BR);
    telhado4(g, cx - hc, z0, cx + hc, zf, Hc, TEL, 0.35, 0.4);
    for (let x = cx - hc + 2; x < cx + hc - 1.5; x += 3) caixa(g, x - 0.6, 7.2, zf, x + 0.6, 9.3, zf + 0.15, VIDRO, ACESO);
    // pórtico: colunas, frontão com brasão/relógio, letreiro
    const pz = zf + 4.2, cw = hc - 0.6;
    caixa(g, cx - cw - 0.5, 1, zf, cx + cw + 0.5, 1.25, pz + 0.3, PEDRA);
    for (let k = 0; k < 6; k++) { const x = cx - cw + 0.6 + k * (2 * cw - 1.2) / 5;
      caixa(g, x - 0.75, 1.25, pz - 0.75, x + 0.75, 1.75, pz + 0.75, BR); cil(g, x, pz, 1.75, 8.2, 0.52, 10, BR); caixa(g, x - 0.8, 8.2, pz - 0.8, x + 0.8, 8.7, pz + 0.8, BR); bloqA(x - 0.6, pz - 0.6, x + 0.6, pz + 0.6); }
    caixa(g, cx - cw - 0.5, 8.7, zf, cx + cw + 0.5, 10.2, pz + 0.9, BR); caixa(g, cx - cw - 0.5, 8.9, pz + 0.9, cx + cw + 0.5, 9.9, pz + 0.95, OURO);
    tri(g, [cx - cw - 0.6, 10.2, pz + 0.9], [cx + cw + 0.6, 10.2, pz + 0.9], [cx, 13.6, pz + 0.9], BR);                // frontão
    tri(g, [cx + cw + 0.6, 10.2, pz + 0.9], [cx - cw - 0.6, 10.2, pz + 0.9], [cx, 13.6, pz + 0.9], BR);
    quad(g, [cx - cw - 0.6, 10.2, pz + 0.9], [cx, 13.6, pz + 0.9], [cx, 13.6, zf], [cx - cw - 0.6, 10.2, zf], rgb(TEL), 1);
    quad(g, [cx + cw + 0.6, 10.2, zf], [cx, 13.6, zf], [cx, 13.6, pz + 0.9], [cx + cw + 0.6, 10.2, pz + 0.9], rgb(TEL), 1);
    relogio(g, cx, 11.6, pz + 0.95, 0.95);
    placas.push({ txt: "PREFEITURA DA ILHA", x: cx, y: 9.0, z: pz + 1.2, larg: 2 * cw, cor: "#ffd870", nx: 0, nz: 1 });
    caixa(g, cx - 1.4, 1.25, zf - 0.05, cx + 1.4, 5.2, zf + 0.12, [120, 76, 44]); arcoZ(g, cx, 5.2, zf + 0.1, 1.4, [120, 76, 44]);   // porta principal
    for (const s of [-1, 1]) { caixa(g, cx + s * 4 - 0.8, 2, zf, cx + s * 4 + 0.8, 5, zf + 0.15, VIDRO, ACESO); lampadaParede(g, cx + s * 2.2, 4, zf); }
    // cúpula com tambor, lanternim e bandeira
    { const dz = (z0 + zf) / 2, yb = Hc + 2.2; cil(g, cx, dz, Hc, yb + 2.4, 3.6, 16, PAR); cil(g, cx, dz, yb + 2.2, yb + 2.6, 3.9, 16, BR);
      for (let k = 0; k < 8; k++) { const a = k / 8 * Math.PI * 2; caixa(g, cx + Math.cos(a) * 3.55 - 0.3, yb, dz + Math.sin(a) * 3.55 - 0.3, cx + Math.cos(a) * 3.55 + 0.3, yb + 1.8, dz + Math.sin(a) * 3.55 + 0.3, VIDRO, ACESO); }
      bola(g, cx, yb + 2.5, dz, 3.6, 0.85, [92, 168, 150], 3); cil(g, cx, dz, yb + 5.4, yb + 6.6, 0.7, 8, BR); bola(g, cx, yb + 6.8, dz, 0.75, 0.9, OURO, 5);
      bandeira(g, cx, dz, yb + 10.5, BRASIL); }
    // escadaria
    for (let k = 0; k < 4; k++) caixa(g, cx - cw - 0.5 + k * 0.2, 0, pz + 0.3 + k * 0.7, cx + cw + 0.5 - k * 0.2, 1.25 - k * 0.3, pz + 1.0 + k * 0.7, PEDRA);
    // jardim da frente: chafariz, canteiros, postes e mastros (Brasil, Santa Catarina e Ilha)
    const fz = Math.min(rz1 - 7, pz + 10), fx = cx - 9;
    cil(g, fx, fz, 0, 0.7, 3.2, 16, PEDRA); cil(g, fx, fz, 0.5, 0.72, 2.8, 16, [90, 170, 220]); cil(g, fx, fz, 0.7, 2.2, 0.35, 8, BR);
    cil(g, fx, fz, 2.2, 2.4, 1.2, 12, BR); cil(g, fx, fz, 2.35, 2.45, 1.0, 12, [120, 190, 230]); bola(g, fx, 2.9, fz, 0.35, 1.4, [170, 220, 250], 1);
    bloqA(fx - 3.2, fz - 3.2, fx + 3.2, fz + 3.2);
    for (const s of [-1, 1]) { canteiroF(g, cx + s * (cw + 3) - 3, pz - 1, cx + s * (cw + 3) + 3, pz + 1.2, s + 3); posteJardim(g, cx + s * (cw + 1.5), pz + 4.5); }
    for (const [k, cores] of [[0, BRASIL], [1, [[250, 250, 250], [210, 40, 40], [40, 140, 70]]], [2, [[40, 100, 200], [250, 250, 250], [250, 200, 40]]]]) {
      const bx = cx + 6 + k * 3.2; bandeira(g, bx, rz1 - 3.5, 12, cores); bloqA(bx - 0.3, rz1 - 3.8, bx + 0.3, rz1 - 3.2); }
    for (let x = rx0 + 2.5; x < rx1 - 2; x += 7) if (Math.abs(x - cx) > cw + 2) arbustoF(g, x, rz1 - 2.2, 0.9, x);
  }
  function alambradoLote(g, x0, z0, x1, z1, porta) {          // grade baixa em volta da pista, com entrada larga na frente
    const P = [150, 154, 162];
    for (const [a, b, c, d] of [[x0, z0, x0, z1], [x1, z0, x1, z1], [x0, z1, porta - 5, z1], [porta + 5, z1, x1, z1]]) {
      const n = Math.max(1, Math.round(Math.hypot(c - a, d - b) / 2));
      for (let k = 0; k <= n; k++) { const px = a + (c - a) * k / n, pz = b + (d - b) * k / n; caixa(g, px - 0.1, 0, pz - 0.1, px + 0.1, 1.5, pz + 0.1, P); }
      for (const y of [0.5, 1.35]) caixa(g, Math.min(a, c) - 0.05, y, Math.min(b, d) - 0.05, Math.max(a, c) + 0.05, y + 0.1, Math.max(b, d) + 0.05, P);
      bloqA(Math.min(a, c) - 0.2, Math.min(b, d) - 0.2, Math.max(a, c) + 0.2, Math.max(b, d) + 0.2); }
  }
  const PISO = [214, 206, 192], ESTAC = [150, 154, 162], GRAMA_M = [128, 202, 98], CALC = [236, 226, 206];
  const MODELOS = { hospital: { f: hospitalM, chao: GRAMA_M }, padaria: { f: padariaM, chao: CALC }, bombeiros: { f: bombeirosM, chao: [206, 204, 198], patio: true },
    mercado: { f: mercadoM, chao: [204, 198, 186] }, catedral: { f: catedralM, chao: GRAMA_M },
    escola: { f: escolaF("ESCOLA DA ILHA"), chao: PISO, patio: true }, escola2: { f: escolaF("ESCOLA CENTRAL"), chao: PISO, patio: true },
    delegacia: { f: delegaciaM, chao: ESTAC, patio: true }, avai: { f: avaiM, chao: PISO, patio: true }, concessionaria: { f: concessionariaM, chao: ESTAC, patio: true },
    fazenda: { f: fazendaM, chao: GRAMA_M, lote: true }, academia: { f: academiaM, chao: PISO, patio: true }, central: { f: centralM, chao: ESTAC, patio: true },
    entregas: { f: entregasM, chao: ESTAC, patio: true }, barraca: { f: barracaM, chao: [238, 216, 166], auto: true }, praca: { f: pracaNatalM, semPredio: true }, eventos: { f: eventosM, chao: [186, 182, 196], lote: true }, lixao: { f: lixaoM, chao: [168, 146, 108], lote: true, semPredio: true }, prefeitura: { f: prefeituraM, chao: GRAMA_M, patio: true } };
  for (const k in LOJINHAS) MODELOS[k] = { f: LOJINHAS[k], chao: CALC };   // lojinhas sempre de frente para o sul (a câmera olha para o norte); os fundos têm a mesma fachada
  // monta o modelo; se a frente não é para o sul, monta virado e gira (a casa olha para a rua mais perto)
  function construirModelo(g, m) {
    const [bx0, bz0, bx1, bz1] = m.b;
    if (!m.dir) return m.f(g, bx0, bz0, bx1, bz1, placasM, m.R);
    const cx = (bx0 + bx1) / 2, cz = (bz0 + bz1) / 2, imp = m.dir % 2, lw = imp ? bz1 - bz0 : bx1 - bx0, ld = imp ? bx1 - bx0 : bz1 - bz0, tg = new Geo(8192), pl = [];
    alvoB = []; m.f(tg, cx - lw / 2, cz - ld / 2, cx + lw / 2, cz + ld / 2, pl, m.R); const bl = alvoB; alvoB = null;
    const rot = (x, z) => { const dx = x - cx, dz = z - cz; return m.dir === 1 ? [cx + dz, cz - dx] : m.dir === 2 ? [cx - dx, cz - dz] : [cx - dz, cz + dx]; };
    for (let i = 0; i < tg.n; i++) { const [x, z] = rot(tg.p[i * 3], tg.p[i * 3 + 2]); g.v(x, tg.p[i * 3 + 1], z, tg.c[i * 4], tg.c[i * 4 + 1], tg.c[i * 4 + 2], tg.c[i * 4 + 3]); }
    const rv = (vx, vz) => m.dir === 1 ? [vz, -vx] : m.dir === 2 ? [-vx, -vz] : [-vz, vx];
    for (const p of pl) { const [x, z] = rot(p.x, p.z), [ax, az] = rv(p.ax === undefined ? 1 : p.ax, p.az || 0); const nn = p.nz === undefined ? null : rv(p.nx || 0, p.nz); placasM.push({ ...p, x, z, ax, az, ...(nn ? { nx: nn[0], nz: nn[1] } : {}) }); }
    for (const [a, b, c, d] of bl) { const q = [rot(a, b), rot(c, d)]; bloqA(q[0][0], q[0][1], q[1][0], q[1][1]); }
  }
  let placasM = [];

  function montarIlha(alt, cor, w, h, troncos, casasL, modelos) {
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
        : corLimpa(cor[i * 4], cor[i * 4 + 1], cor[i * 4 + 2]);
      if (t === 0 && corTopo[i][0] === 232 && corTopo[i][1] === 231) { topoA[i] = 0.3; deckA[i] = 0.3; }   // calçada com meio-fio
    }
    // água: mais clara (turquesa) perto da areia e azul forte no fundo
    { const dist = new Uint8Array(N).fill(255), fila = [];
      for (let i = 0; i < N; i++) if (tipoA[i] !== 3 && tipoA[i] !== 4) { dist[i] = 0; fila.push(i); }
      for (let q = 0; q < fila.length; q++) { const j = fila[q], x = j % W, z = (j / W) | 0, d = dist[j]; if (d >= 9) continue;
        for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const xx = x + dx, zz = z + dz, k = zz * W + xx;
          if (xx >= 0 && zz >= 0 && xx < W && zz < H && dist[k] > d + 1) { dist[k] = d + 1; fila.push(k); } } }
      const ESC = [[126, 218, 214], [104, 206, 220], [84, 190, 224], [70, 174, 224], [60, 160, 220], [54, 148, 216], [48, 136, 210]];
      for (let i = 0; i < N; i++) { if (tipoA[i] !== 3 && tipoA[i] !== 4) continue; if (corTopo[i][0] === 236) continue;   // espuma da praia fica branca
        const d = Math.min(ESC.length - 1, Math.max(0, dist[i] - 1)); corTopo[i] = tipoA[i] === 4 ? mistura(ESC[Math.min(d, 3)], [120, 200, 230], 0.3) : ESC[d]; } }
    { const D = new Float32Array(N).fill(40), fila = [];
      for (let i = 0; i < N; i++) if (tipoA[i] !== 3 && tipoA[i] !== 4) { D[i] = 0; fila.push(i); }
      for (let q = 0; q < fila.length; q++) { const j = fila[q], x = j % W, z = (j / W) | 0, d = D[j]; if (d >= 40) continue;
        for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const xx = x + dx, zz = z + dz, k = zz * W + xx;
          if (xx >= 0 && zz >= 0 && xx < W && zz < H && D[k] > d + 1) { D[k] = d + 1; fila.push(k); } } }
      let A = D;
      for (let pass = 0; pass < 2; pass++) { const B = new Float32Array(N);                // suaviza (sem mexer na beira)
        for (let z = 0; z < H; z++) for (let x = 0; x < W; x++) { const i = z * W + x; if (A[i] <= 1) { B[i] = A[i]; continue; } let sm = 0, c = 0;
          for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) { const xx = Math.min(W - 1, Math.max(0, x + dx)), zz = Math.min(H - 1, Math.max(0, z + dz)); sm += A[zz * W + xx]; c++; }
          B[i] = Math.max(1, sm / c); } A = B; }
      profDados = new Uint8Array(N * 2); for (let i = 0; i < N; i++) profDados[i * 2] = Math.round(Math.min(40, A[i]) / 40 * 255);
      const ehAreia = i => tipoA[i] === 0 && corTopo[i][0] >= 238 && corTopo[i][2] < 190, dw = new Uint8Array(N).fill(99), f2 = [];
      for (let i = 0; i < N; i++) if (tipoA[i] === 3 || tipoA[i] === 4) { dw[i] = 0; f2.push(i); }
      for (let q = 0; q < f2.length; q++) { const j = f2[q], x = j % W, z = (j / W) | 0, d = dw[j]; if (d >= 6) continue;
        for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const xx = x + dx, zz = z + dz, k = zz * W + xx;
          if (xx >= 0 && zz >= 0 && xx < W && zz < H && dw[k] > d + 1 && ehAreia(k)) { dw[k] = d + 1; f2.push(k); } } }
      for (let i = 0; i < N; i++) if (ehAreia(i)) profDados[i * 2 + 1] = 255 - Math.min(6, dw[i]) * 25;
      texP = null; }
    const casasB = [], enfeites = [], casaM = new Uint8Array(N), lotes = [];
    for (const rx of [8, 62, 116, 170]) for (let k = 0; k < 15; k++) { const rz = 140 + 56 * k;     // postes nas esquinas (ruas do mundo.py)
      for (const [px, pz] of [[rx - 1.2, rz - 1.2], [rx + 7.2, rz + 7.2]]) enfeites.push(["poste", px, pz, 0]); }
    for (const [bx, by, nv] of casasL || []) {
      const x0 = Math.round(bx) - 4, z0 = Math.round(by) - 3, ic = (z0 + 3) * W + x0 + 4;
      if (x0 < 0 || z0 < 0 || x0 + 8 > W || z0 + 7 > H || tipoA[ic] !== 6) continue;
      for (let z = z0 - 1; z < z0 + 9; z++) for (let x = x0 - 1; x < x0 + 9; x++) casaM[z * W + x] = 1;      // onde tem casa de verdade (as lojas olham para onde não tem)
      const telha = TELHAS[Math.floor(hashN(x0, z0) * TELHAS.length)];
      for (let z = z0 - 1; z < z0 + 8; z++) for (let x = x0 - 1; x < x0 + 9; x++) { const i = z * W + x; if (tipoA[i] !== 6) continue; topoA[i] = 0; tipoA[i] = 0;
        corTopo[i] = Math.abs(x - (x0 + 4)) <= 1 && z >= z0 + 7 ? [236, 226, 206] : [128, 202, 98]; }   // lote com gramado e caminho até a porta
      for (let z = z0 + 7; z < z0 + 10; z++) for (let x = x0 + 3; x < x0 + 6; x++) { const i = z * W + x; if (tipoA[i] === 0 && topoA[i] < 0.1) corTopo[i] = [236, 226, 206]; }
      if (!(nv >= 2)) casasB.push([x0 + 0.6, z0 + 0.2, x0 + 7.4, z0 + 6.4, telha]);
      lotes.push([x0, z0]);
    }
    // prédios com modelo próprio: o bloco do mapa 2D some (vira chão) e o modelo é montado no lugar
    const modelosB = []; placasM = []; blocos = []; pocasL = [];
    for (const [tp, rx0, rz0, rx1, rz1] of modelos || []) { const M = MODELOS[tp]; if (!M) continue;
      const X0 = Math.max(0, Math.floor(rx0)), X1 = Math.min(W - 1, Math.ceil(rx1)), Z0 = Math.max(0, Math.floor(rz0)), Z1 = Math.min(H - 1, Math.ceil(rz1));
      let bx0 = W, bx1 = -1, bz0 = H, bz1 = -1;
      for (let z = Z0; z <= Z1; z++) for (let x = X0; x <= X1; x++) if (tipoA[z * W + x] === 1) { bx0 = Math.min(bx0, x); bx1 = Math.max(bx1, x); bz0 = Math.min(bz0, z); bz1 = Math.max(bz1, z); }
      if (bx1 < bx0) { if (!M.semPredio) continue; bx0 = X0; bx1 = X1 - 1; bz0 = Z0; bz1 = Z1 - 1; } bx1++; bz1++;
      let xA = bx0, xB = bx1, zA = bz0, zB = M.patio ? Z1 - 1 : bz1;
      if (M.lote) { xA = X0 + 1; xB = X1; zA = Z0 + 1; zB = Z1; }
      const dentroLote = (x, z) => x > X0 + 1 && x < X1 - 1 && z > Z0 + 1 && z < Z1 - 1;   // no meio do lote, até o "piso de calçada" pintado no 2D vira chão
      if (M.chao) for (let z = zA; z < zB; z++) for (let x = xA; x < xB; x++) { const i = z * W + x; if (tipoA[i] !== 1 && (tipoA[i] !== 0 || (topoA[i] > 0.1 && !((M.patio || M.lote) && dentroLote(x, z) && topoA[i] < 0.5)))) continue;
        tipoA[i] = 0; topoA[i] = 0; deckA[i] = 0; corTopo[i] = M.chao; }
      let dir = 0;
      if (M.auto) {   // a frente vira para o lado que tem espaço livre até a rua (sem casa na frente); empate: sul, leste, oeste, norte
        let melhor = -1; const mx = (bx0 + bx1) >> 1, mz = (bz0 + bz1) >> 1;
        for (const [d, sx, sz, dx, dz] of [[0, mx, bz1, 0, 1], [1, bx1, mz, 1, 0], [3, bx0 - 1, mz, -1, 0], [2, mx, bz0 - 1, 0, -1]]) {
          let nota = 0;
          for (let k = 0; k < 22; k++) { let bate = false, rua = false;
            for (const l of [-2, 0, 2]) { const x = sx + dx * k + (dz ? l : 0), z = sz + dz * k + (dx ? l : 0); if (x < 0 || z < 0 || x >= W || z >= H) { bate = true; break; } const i = z * W + x;
              if (casaM[i] || tipoA[i] === 1 || tipoA[i] === 6 || tipoA[i] === 3) bate = true;
              if ((corTopo[i][0] === 96 && corTopo[i][1] === 100) || Math.abs(topoA[i] - 0.3) < 0.01) rua = true; }
            if (bate) { nota = k; break; } if (rua) { nota = 100 - k + (d === 0 ? 30 : d === 2 ? 0 : 10); break; } nota = k + 1; }   // a câmera olha para o norte: fachada para o sul aparece mais
          if (nota > melhor) { melhor = nota; dir = d; } } }
      modelosB.push({ f: M.f, b: [bx0, bz0, bx1, bz1], R: [rx0, rz0, rx1, rz1], dir }); }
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
    const coqs = [], areia = (x, z) => x >= 0 && z >= 0 && x < W && z < H && tipoA[z * W + x] === 0 && corTopo[z * W + x][0] >= 238 && corTopo[z * W + x][2] < 190;
    for (let z = 8; z < H - 8; z += 13) for (let x = 4; x < W - 4; x += 9)
      if (areia(x, z) && areia(x - 3, z) && areia(x + 3, z) && areia(x, z - 3) && areia(x, z + 3) && hashN(x, z) > 0.3) coqs.push([x + 0.5, z + 0.5]);
    const praiaL = [];                                                                 // guarda-sóis, cadeiras, toalhas, castelinhos, salva-vidas, chuveiros, conchas, restinga
    { const livre = z => ![[135, 11], [220, 13], [298, 9], [418, 10]].some(([c, r]) => Math.abs(z - c) < r), POSTOS = [185, 355, 515, 690, 860];
      for (let z = 128; z < H - 4; z++) { if (!livre(z)) continue;
        let wx = -1; for (let x = 206; x < W; x++) if (tipoA[z * W + x] === 3 && areia(x - 1, z)) { wx = x; break; }   // só a faixa de areia colada no mar
        if (wx < 0) continue; let sx = wx - 1; while (sx > 0 && areia(sx - 1, z)) sx--;
        if (wx - sx < 8) continue; const L = wx - sx, h = hashN(z, 77), longe = (x) => !coqs.some(c => Math.hypot(c[0] - x, c[1] - z) < 3.2);
        if (POSTOS.includes(z)) { praiaL.push(["posto", sx + L * 0.45, z, z]); praiaL.push(["chuveiro", sx + 1.4, z + 6, z]); continue; }
        if (POSTOS.some(p => Math.abs(p - z) < 6)) continue;
        if (z % 9 === 0) { const x = sx + L * (0.35 + h * 0.3); if (longe(x) && h < 0.55) praiaL.push(["guardasol", x, z + h * 2, z]);
          else if (h < 0.7 && longe(sx + L * 0.5)) praiaL.push(["toalha", sx + L * 0.5, z, z]);
          else if (h < 0.85) praiaL.push(["castelo", wx - 2.6, z, z]); }
        if (z % 4 === 1 && h > 0.45) praiaL.push(["concha", wx - 1.2 - h * 2.2, z + h, z]);
        if (z % 3 === 0 && h > 0.35) praiaL.push(["restinga", sx + 0.6 + h * 1.2, z, z]); } }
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
                quad(g, [a[0] + ox, yy, a[1] + oz], [b[0] + ox, yy, b[1] + oz], [b[0] + ox, yy + 1.2, b[1] + oz], [a[0] + ox, yy + 1.2, a[1] + oz], cj, 0.95, 254);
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
      for (const [cx_, cz_] of coqs) if (cz_ >= z0 && cz_ < z0 + PEDACO) coqueiro(g, cx_, cz_, cx_ * 3 + cz_);
      for (const [tp, px, pz, sd] of praiaL) if (pz >= z0 && pz < z0 + PEDACO && areia(Math.floor(px), Math.floor(pz)) && (tp === "restinga" || tp === "concha" || tp === "chuveiro" || (areia(Math.floor(px - 1), Math.floor(pz)) && areia(Math.floor(px + 1), Math.floor(pz))))) coisaPraia(g, tp, px, pz, sd);
      for (const [tp, ex, ez, hs] of enfeites) { if (ez < z0 || ez >= z0 + PEDACO) continue; const xi = ex | 0, zi = ez | 0;
        if (xi < 0 || zi < 0 || xi >= W || zi >= H) continue; const y0 = topoA[zi * W + xi]; if (y0 < 0 || y0 > 0.5) continue;
        if (tp === "arbusto") { bola(g, ex, y0 + 0.7, ez, 1.1, 0.75, [86, 164, 70], ex + ez);
          for (let k = 0; k < 4; k++) { const a = k * 1.7 + hs * 6; caixa(g, ex + Math.cos(a) * 0.8 - 0.18, y0 + 0.9 + (k % 2) * 0.3, ez + Math.sin(a) * 0.8 - 0.18, ex + Math.cos(a) * 0.8 + 0.18, y0 + 1.25 + (k % 2) * 0.3, ez + Math.sin(a) * 0.8 + 0.18, [[240, 90, 120], [250, 210, 70], [250, 250, 250], [190, 110, 230]][(k + Math.floor(hs * 4)) % 4]); } }
        else { cil(g, ex, ez, y0, y0 + 7, 0.18, 6, [70, 76, 90], 0.14); caixa(g, ex - 0.12, y0 + 6.8, ez - 0.12, ex + 1.3, y0 + 7.05, ez + 0.12, [70, 76, 90]);
          caixa(g, ex + 0.8, y0 + 6.4, ez - 0.35, ex + 1.6, y0 + 6.85, ez + 0.35, [250, 240, 200], 254); postesL.push([ex + 1.2, ez]); } }
      // faixa branca tracejada no meio das ruas (mesmas ruas do mundo.py: RUAS_V e RUAS_H, 6 de largura)
      const asf = (x, z) => x >= 0 && z >= 0 && x < W && z < H && corTopo[z * W + x][0] === 96 && corTopo[z * W + x][1] === 100;
      for (const rx of [8, 62, 116, 170]) for (let z = z0; z < Math.min(H, z0 + PEDACO); z += 6) if (asf(rx + 3, z) && asf(rx + 3, z + 3) && asf(rx + 3, z + 1))
        quad(g, [rx + 2.85, 0.03, z], [rx + 3.15, 0.03, z], [rx + 3.15, 0.03, z + 3], [rx + 2.85, 0.03, z + 3], [250, 250, 250], 1);
      for (let k = 0; k < 15; k++) { const rz = 140 + 56 * k + 3; if (rz < z0 || rz >= z0 + PEDACO) continue;
        for (let x = 0; x < W; x += 6) if (asf(x, rz) && asf(x + 3, rz) && asf(x + 1, rz)) quad(g, [x, 0.03, rz - 0.15], [x + 3, 0.03, rz - 0.15], [x + 3, 0.03, rz + 0.15], [x, 0.03, rz + 0.15], [250, 250, 250], 1); }
      for (const [a, b, c, d, te] of casasB) if (b >= z0 && b < z0 + PEDACO) casaBloco(g, a, b, c, d, 1, te);
      for (const [lx, lz] of lotes) if (lz >= z0 && lz < z0 + PEDACO) cercadoCasa(g, lx, lz, true);
      for (const m of modelosB) { const mz = (m.b[1] + m.b[3]) / 2; if (mz >= z0 && mz < z0 + PEDACO) construirModelo(g, m); }
      subir(g, false); g.p = g.c = null;            // já está na placa de vídeo
      pedacos.push({ g, z0, z1: z0 + PEDACO });
    }
    mar = new Geo(64);
    quad(mar, [-700, AGUA - 0.05, -700], [W + 9900, AGUA - 0.05, -700], [W + 9900, AGUA - 0.05, H + 700], [-700, AGUA - 0.05, H + 700], [48, 136, 210], 1, 0);   // vai até Terra Nova
    ilhotas.length = 0;
    for (const [hx, hz, hr, hs, k] of [[-30, -60, 55, 0.6, 0], [70, -105, 70, 0.7, 1], [175, -75, 50, 0.55, 2], [290, -120, 85, 0.65, 3], [-140, 180, 70, 0.5, 4],
      [W + 170, 260, 90, 0.55, 5], [W + 150, 640, 80, 0.6, 6], [-150, 560, 75, 0.5, 7], [-120, 900, 70, 0.55, 8], [W + 140, 980, 95, 0.6, 9]]) {
      bola(mar, hx, AGUA - hr * 0.15, hz, hr, hs, k % 3 === 2 ? [150, 160, 140] : [96, 166, 84], k + 1);
      bola(mar, hx + hr * 0.4, AGUA - hr * 0.1, hz + hr * 0.3, hr * 0.6, hs * 0.9, [110, 178, 92], k + 11);
      ilhotas.push([hx, hz, hr * 0.97 + 2], [hx + hr * 0.4, hz + hr * 0.3, hr * 0.6 + 2]); }
    const ehMar = (x, z) => x >= 0 && z >= 0 && x < W && z < H && tipoA[Math.round(z) * W + Math.round(x)] === 3;
    // pedras (costão) com espuma em volta
    for (const [px, pz, pr] of [[249, 252, 2.6], [253, 258, 1.6], [251, 520, 3.0], [255, 527, 1.8], [247, 705, 2.4], [252, 880, 3.2], [257, 873, 1.9], [262, 380, 2.2]]) {
      if (!ehMar(px, pz)) continue;
      bola(mar, px, AGUA - pr * 0.25, pz, pr, 0.75, [128, 120, 112], px + pz); bola(mar, px + pr * 0.6, AGUA - pr * 0.2, pz - pr * 0.4, pr * 0.6, 0.8, [150, 142, 132], px * 3);
      cil(mar, px, pz, AGUA - 0.02, AGUA + 0.05, pr * 1.4, 14, [236, 246, 255]); bloqA(px - pr, pz - pr, px + pr, pz + pr); }
    // boias vermelhas e brancas marcando a área de banho
    for (let z = 160; z < 940; z += 70) { const x = 244 + (z % 3); if (!ehMar(x, z)) continue;
      cil(mar, x, z, AGUA - 0.2, AGUA + 0.35, 0.45, 8, [230, 60, 50]); cil(mar, x, z, AGUA + 0.35, AGUA + 0.6, 0.45, 8, [250, 250, 250]); bola(mar, x, AGUA + 0.75, z, 0.18, 1, [255, 220, 80], z); }
    // 🏄 Praia dos Surfistas (minijogo do surf): pranchas fincadas na areia, bandeira e guarda-sol
    { const sx = 230, sz = 420, CORES = [[255, 138, 58], [74, 200, 240], [250, 220, 70], [240, 90, 150], [120, 220, 120]];
      for (let k = 0; k < 5; k++) { const x = sx - 4 + k * 1.6, z = sz - 3; elip(mar, x, 1.6, z, 0.45, 1.8, 0.12, 0, CORES[k]); caixa(mar, x - 0.05, 0.4, z + 0.1, x + 0.05, 3.2, z + 0.16, [250, 250, 250]); }
      caixa(mar, sx - 5, 0, sz - 3.6, sx + 3.5, 0.6, sz - 3.3, [150, 110, 70]);
      cil(mar, sx + 5, sz - 2, 0, 5.5, 0.08, 6, [220, 220, 226]); caixa(mar, sx + 5.08, 4.2, sz - 2.05, sx + 7.6, 5.4, sz - 1.95, [74, 200, 240]);
      cil(mar, sx + 3, sz + 2, 0, 2.6, 0.06, 6, [240, 240, 240]); cil(mar, sx + 3, sz + 2, 2.6, 3.2, 2.2, 10, [255, 120, 60], 0.05);
      placasM.push({ txt: "🏄 PRAIA DOS SURFISTAS", x: sx, y: 6, z: sz - 2.6 });
      bloqA(sx - 5, sz - 3.7, sx + 3.6, sz - 2.8); }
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
    if (d.aberto) {                                                                           // ao ar livre (Terra Nova): sem paredes, mar em volta
      caixa(g, -0.6, -1.2, -0.6, w + 0.6, -0.03, h + 0.6, [196, 176, 120]);
      caixa(g, -140, -0.9, -140, w + 140, -0.6, h + 140, [36, 118, 180]);
    } else {
    caixa(g, -0.8, -1.5, P - 0.8, w + 0.8, -0.03, h + 0.8, escurece(cor, 0.45));                     // base
    caixa(g, -0.8, 0, P - 0.8, w + 0.8, P, P, cor);                                             // parede do fundo
    caixa(g, 0, 0, P, w, 1, P + 0.06, faixa);                                                   // rodapé
    const claro = mistura(cor, [255, 255, 255], 0.45);
    caixa(g, 0, 1, P, w, 3.4, P + 0.04, escurece(cor, 0.93)); caixa(g, 0, 3.4, P, w, 3.65, P + 0.14, claro);   // lambri e guarda-cadeira
    caixa(g, -0.8, P - 0.55, P - 0.8, w + 0.8, P, P + 0.4, claro);                                // roda-teto
    for (const xs of [-0.9, w - 0.1]) caixa(g, xs, 4, P, xs + 1, 4.25, h + 0.8, claro);          // acabamento em cima das paredes dos lados
    caixa(g, -0.8, 0, P, 0, 4, h + 0.8, escurece(cor, 0.85)); caixa(g, w, 0, P, w + 0.8, 4, h + 0.8, escurece(cor, 0.85));   // paredes dos lados
    caixa(g, 0, 0, h, w / 2 - 4, 0.8, h + 0.8, escurece(cor, 0.85)); caixa(g, w / 2 + 4, 0, h, w, 0.8, h + 0.8, escurece(cor, 0.85)); // frente baixa
    caixa(g, w / 2 - 4, 0, h - 1, w / 2 + 4, 0.06, h + 0.4, [58, 42, 30]);                      // tapetinho da porta
    }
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
      if (m.ban) { const cx = (x0 + x1) / 2, cz = (y0 + y1) / 2, hb = m.a || 6.5;                // mastro com bandeira (ban = [fundo, meio])
        cil(g, cx, cz, 0, hb, 0.14, 6, [216, 216, 220]); bola(g, cx, hb + 0.1, cz, 0.25, 1, [216, 180, 60], 1);
        caixa(g, cx + 0.15, hb - 2.3, cz - 0.04, cx + 3.4, hb - 0.3, cz + 0.04, m.ban[0]); if (m.ban[1]) caixa(g, cx + 1.0, hb - 1.8, cz - 0.07, cx + 2.55, hb - 0.8, cz + 0.07, m.ban[1]);
        if (m.ban[2]) caixa(g, cx + 1.45, hb - 1.55, cz - 0.09, cx + 2.1, hb - 1.05, cz + 0.09, m.ban[2]);
        solidos.push({ x0, x1, y0, y1, t: hb }); continue; }
      const area = (x1 - x0) * (y1 - y0), menor = Math.min(x1 - x0, y1 - y0);
      let base = 0, alt;
      if (m.s) alt = m.a || (area <= 3 ? P : 2.5);       // pilares finos vão até o teto
      else { base = topoEm(x0, y0, x1, y1); alt = m.a || (base > 0 ? 0.08 : area <= 6 ? 1.2 : 0.08); }
      if (m.s && alt >= 0.9 && alt <= 3 && menor >= 1.5 && area > 3) {          // móvel: tampo + corpo mais escuro e recuado + base (fica com cara de móvel, não de caixote)
        const c = rgb(m.c), k = Math.min(0.3, alt * 0.14);
        caixa(g, x0 + 0.22, base + 0.16, y0 + 0.22, x1 - 0.22, base + alt - k, y1 - 0.22, escurece(c, 0.8));
        caixa(g, x0, base + alt - k, y0, x1, base + alt, y1, c); caixa(g, x0 + 0.12, base + alt - k - 0.06, y0 + 0.12, x1 - 0.12, base + alt - k, y1 - 0.12, escurece(c, 0.6));
        caixa(g, x0 + 0.1, base, y0 + 0.1, x1 - 0.1, base + 0.16, y1 - 0.1, escurece(c, 0.55));
      } else if (m.s && menor <= 1.2 && Math.max(x1 - x0, y1 - y0) >= 4 && alt >= 2) {   // parede/divisória: com rodapé e acabamento em cima
        const c = rgb(m.c); caixa(g, x0, base, y0, x1, base + alt, y1, c);
        caixa(g, x0 - 0.08, base + alt, y0 - 0.08, x1 + 0.08, base + alt + 0.18, y1 + 0.08, mistura(c, [255, 255, 255], 0.5));
        caixa(g, x0 - 0.06, 0, y0 - 0.06, x1 + 0.06, 0.45, y1 + 0.06, escurece(c, 0.6));
      } else caixa(g, x0, base, y0, x1, base + alt, y1, m.c);
      if (m.s || base > 0 || alt > 0.5) solidos.push({ x0, x1, y0, y1, t: base + alt });
    }
    // janelas com cortina na parede do fundo, onde ela está livre (não em salas a céu aberto)
    if (!d.semJanela && !/Fazenda|Horta|Piscina|Estádio/.test(d.nome || "")) {
      const enfeites = (d.deco || []).filter(o => o.y <= P).map(o => ({ x0: o.x - (o.tam || 3) * 0.6, x1: o.x + (o.tam || 3) * 0.6, y0: 2, y1: 8 }));
      const livre = (a, b) => ![...naParede, ...enfeites].some(o => a - 1 < o.x1 && b + 1 > o.x0 && o.y0 < P - 3.6 && o.y1 > P - 10.4);
      const cort = escurece(faixa, 0.95);
      for (let x = 5; x + 5 <= w - 4; x += 12) { if (!livre(x - 1.2, x + 6.2)) continue;
        caixa(g, x - 0.3, 3.6, P, x + 5.3, 10.4, P + 0.12, [250, 250, 246]); caixa(g, x, 3.9, P, x + 5, 10.1, P + 0.16, [176, 218, 244], 254);
        caixa(g, x + 2.45, 3.9, P, x + 2.55, 10.1, P + 0.2, [250, 250, 246]); caixa(g, x, 6.95, P, x + 5, 7.05, P + 0.2, [250, 250, 246]);
        caixa(g, x - 0.6, 3.4, P, x + 5.6, 3.65, P + 0.5, [250, 250, 246]);
        caixa(g, x - 1.2, 2.6, P + 0.1, x - 0.1, 10.8, P + 0.45, cort); caixa(g, x + 5.1, 2.6, P + 0.1, x + 6.2, 10.8, P + 0.45, cort);
        caixa(g, x - 1.5, 10.8, P + 0.2, x + 6.5, 11.0, P + 0.4, [120, 90, 60]); } }
    // vasos de planta nos cantos da frente (se o canto está livre)
    if (!d.semPlantas) for (const px of [2.6, w - 2.6]) { const pz = h - 2.6; if (topoEm(px - 1.2, pz - 1.2, px + 1.2, pz + 1.2) > 0) continue;
      cil(g, px, pz, 0, 1.4, 0.9, 8, [196, 110, 70], 1.1); bola(g, px, 2.4, pz, 1.3, 1.0, [76, 150, 64], px); bola(g, px + 0.6, 3.2, pz - 0.3, 0.8, 1.0, [96, 170, 74], px + 1); }
    subir(g, false);
    const s = { g, topoEm, P, w, h };
    salasProntas.set(d, s);
    return s;
  }

  // ---------- câmera ----------
  const cam = { yaw: 0, yawAlvo: 0, pitch: 0.72, zoom: 1, alvo: [0, 0, 0], ok: false, emSala: null };
  let VP = null, INV = null, olho = [0, 0, 0], larg = 1, alt_ = 1, dpr = 1, tempo = 0;
  function tamanho(w, h) { larg = w; alt_ = h; dpr = Math.min(window.devicePixelRatio || 1, window.__hd ? 3 : 1.25); if (!cv) return; cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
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
  function sombra(x, y, z, r) { return; const c = [0, 0, 0], yy = y + 0.04;
    quad(sombras, [x - r, yy, z - r * 0.7], [x + r, yy, z - r * 0.7], [x + r, yy, z + r * 0.7], [x - r, yy, z + r * 0.7], c, 1, 70); }

  // boneco em blocos, a partir do mesmo desenho 5 x 9 do 2D
  // o = { pele, cab, roupa, calca, ps (passo), an (andando), ac (acessório), tt (cor da tatuagem), sem: true = sem pernas (sentado/barco) }
  const lookDe = ac => { if (!ac) return {}; if (!ac.includes(";")) return ac === "🕶️" ? { ros: ac } : { cab: ac };
    const [cab, ros, pes, rp, ge] = ac.split(";"); return { cab, ros, pes, rp, ge }; };
  const ROUPA3D = { regata: "#f0a030", avai: "#f4f4f4", havaiana: "#f08030", moletom: "#7a7a86", vestido: "#e86aa0", jaqueta: "#3a6aa8", terno: "#202028", sueter: "#c8282e" };
  function boneco(x, y, z, ang, o, souEu) {
    const g = souEu ? eu : dyn, B = (x0, y0, z0, x1, y1, z1, c) => caixaR(g, x, y, z, ang, x0 * U, y0 * U, z0 * U, x1 * U, y1 * U, z1 * U, c);
    const bal = o.an ? Math.sin(o.ps * Math.PI / 1.0) * 0.9 : 0;          // balanço de braços e pernas
    const L = lookDe(o.ac), rp = o.distintivo ? "" : L.rp, roupa = rp && ROUPA3D[rp] ? ROUPA3D[rp] : o.roupa, calca = rp === "terno" ? "#202028" : o.calca;
    const vest = rp === "vestido", manga = rp === "regata" ? o.pele : roupa;
    if (!o.sem) {
      B(-1.5, 2, -0.9, 1.5, 3, 0.9, vest ? roupa : calca);                                      // quadril
      B(-1.5, 1, -0.6 + bal, -0.5, 2, 0.6 + bal, vest ? o.pele : calca); B(0.5, 1, -0.6 - bal, 1.5, 2, 0.6 - bal, vest ? o.pele : calca);   // pernas
      B(-1.5, 0, -0.7 + bal, -0.5, 1, 0.8 + bal, "#1e1414"); B(0.5, 0, -0.7 - bal, 1.5, 1, 0.8 - bal, "#1e1414");  // sapatos
      if (vest) { B(-2.0, 1.5, -1.3, 2.0, 2.6, 1.3, roupa); B(-2.02, 1.5, 1.0, 2.02, 1.75, 1.32, "#fff0a0"); }   // saia rodada
    } else { B(-1.5, 2, -0.9, 1.5, 3, 1.6, vest ? roupa : calca); if (vest) B(-1.9, 2.2, -1.1, 1.9, 3.0, 2.0, roupa); }   // sentado: coxas para a frente
    B(-1.5, 3, -0.9, 1.5, 6, 0.9, roupa);                                         // tronco
    B(-2.5, 4, -0.5 - bal, -1.5, 6, 0.5 - bal, manga); B(1.5, 4, -0.5 + bal, 2.5, 6, 0.5 + bal, manga);   // mangas
    B(-2.5, 3, -0.5 - bal, -1.5, 4, 0.5 - bal, o.pele); B(1.5, 3, -0.5 + bal, 2.5, 4, 0.5 + bal, o.pele);     // mãos
    if (rp === "avai") for (const s of [-1, 1]) for (const xx of [-1.05, 0.45]) B(xx, 3, s * 0.9 - 0.04, xx + 0.6, 6, s * 0.9 + 0.04, "#1a5ac8");   // listras do Avaí
    else if (rp === "jaqueta") { B(-0.45, 3.05, 0.9, 0.45, 5.95, 0.96, "#f4f4f4"); B(-1.5, 2.95, -0.95, 1.5, 3.2, 0.95, "#2a4a80"); }
    else if (rp === "terno") { B(-0.5, 4.4, 0.9, 0.5, 5.95, 0.96, "#f4f4f4"); B(-0.15, 3.6, 0.96, 0.15, 5.9, 1.0, "#d02030"); }
    else if (rp === "moletom") { B(-1.3, 5.5, -1.75, 1.3, 7.0, -0.9, "#6a6a74"); B(-0.9, 3.3, 0.9, 0.9, 4.2, 0.97, "#5e5e68"); B(-0.5, 5.2, 0.9, -0.38, 6, 0.98, "#f4f4f4"); B(0.38, 5.2, 0.9, 0.5, 6, 0.98, "#f4f4f4"); }
    else if (rp === "havaiana") for (const [a, b, c] of [[-1.1, 5.0, "#ffe060"], [0.4, 4.1, "#ffe060"], [0.6, 5.3, "#2a9a5a"], [-0.6, 3.5, "#2a9a5a"]]) B(a, b, 0.9, a + 0.5, b + 0.5, 0.97, c);
    else if (vest) { B(-1.0, 5.0, 0.9, -0.5, 5.5, 0.97, "#fff0a0"); B(0.4, 4.0, 0.9, 0.9, 4.5, 0.97, "#f4f4f4"); }
    else if (rp === "sueter") { B(-1.5, 4.6, -0.95, 1.5, 5.0, 0.95, "#f4f4f4"); for (const xx of [-1.1, -0.2, 0.7]) B(xx, 3.6, 0.9, xx + 0.4, 4.0, 0.97, "#2a8a4a");   // suéter de Natal
      B(-0.3, 5.2, 0.9, 0.3, 5.7, 0.97, "#2a8a4a"); B(-2.52, 4.0, -0.52 - bal, -1.48, 4.3, 0.52 - bal, "#f4f4f4"); B(1.48, 4.0, -0.52 + bal, 2.52, 4.3, 0.52 + bal, "#f4f4f4"); }
    if (o.tt) B(2.5, 4.4, -0.3 + bal, 2.56, 5.1, 0.3 + bal, o.tt);                  // tatuagem no braço
    B(-1.5, 6, -1.5, 1.5, 8, 1.5, o.pele);                                          // cabeça
    B(-1.5, 8, -1.5, 1.5, 9, 1.5, o.cab);                                           // cabelo
    B(-1.55, 6.6, -1.55, 1.55, 8, -0.6, o.cab);                                     // cabelo atrás
    if (L.ge === "f") { B(-1.65, 4.8, -1.65, 1.65, 8.2, -0.7, o.cab); B(-1.65, 5.6, -1.4, -1.5, 8.6, 0.9, o.cab); B(1.5, 5.6, -1.4, 1.65, 8.6, 0.9, o.cab);   // cabelo comprido
      B(-1.5, 8.6, 1.2, 1.5, 9, 1.6, o.cab); B(-0.4, 6.3, 1.5, 0.4, 6.48, 1.56, "#c84a5a"); }                                  // franja e boca
    B(-0.9, 6.9, 1.5, -0.35, 7.5, 1.56, "#141418"); B(0.35, 6.9, 1.5, 0.9, 7.5, 1.56, "#141418");   // olhos
    if (L.ge === "f") { B(-0.95, 7.5, 1.5, -0.3, 7.62, 1.58, "#141418"); B(0.3, 7.5, 1.5, 0.95, 7.62, 1.58, "#141418"); }      // cílios
    const ac = L.cab;
    if (o.distintivo) B(0.5, 4.8, 0.9, 1.1, 5.4, 0.98, o.distintivo);               // farda: distintivo no peito
    if (o.distintivo) B(-1.55, 2.85, -0.95, 1.55, 3.2, 0.95, "#101014");              // cinto
    if (L.pes === "cachecol") { B(-1.6, 5.6, -1.0, 1.6, 6.2, 1.05, "#d02a30"); B(-1.62, 5.75, -1.02, 1.62, 5.95, 1.07, "#2a8a4a"); B(0.5, 3.8, 0.95, 1.1, 5.7, 1.2, "#d02a30"); B(0.5, 3.8, 0.95, 1.1, 4.0, 1.22, "#f4f4f4"); }   // cachecol de Natal
    if (L.pes === "cordao") { B(-0.85, 5.8, 0.9, 0.85, 5.95, 0.99, "#f0c030"); B(-0.18, 5.25, 0.92, 0.18, 5.8, 1.02, "#f0c030"); }
    if (L.ros === "🕶️") B(-1.4, 6.8, 1.5, 1.4, 7.6, 1.66, "#141418");
    else if (L.ros === "grau") { for (const s of [-1, 1]) { const a = s < 0 ? -1.35 : 0.25; B(a, 7.45, 1.55, a + 1.1, 7.6, 1.66, "#202028"); B(a, 6.75, 1.55, a + 1.1, 6.88, 1.66, "#202028"); B(a, 6.75, 1.55, a + 0.12, 7.6, 1.66, "#202028"); B(a + 0.98, 6.75, 1.55, a + 1.1, 7.6, 1.66, "#202028"); }
      B(-0.25, 7.2, 1.55, 0.25, 7.32, 1.66, "#202028"); }
    if (ac === "quepe") { B(-1.65, 8, -1.65, 1.65, 9.3, 1.65, "#16204a"); B(-1.3, 8, 1.65, 1.3, 8.3, 2.5, "#0e1430"); B(-0.35, 8.5, 1.66, 0.35, 9.0, 1.72, "#f0c030"); }
    else if (ac === "bone_seg") { B(-1.6, 8, -1.6, 1.6, 9.2, 1.6, "#0e0e12"); B(-1.2, 8, 1.6, 1.2, 8.35, 2.6, "#0e0e12"); B(-0.5, 8.4, 1.61, 0.5, 8.9, 1.66, "#d8d8e0"); }
    else if (ac === "capacete") { B(-1.7, 8.4, -1.7, 1.7, 9.5, 1.7, "#f4c818"); B(-1.9, 8.4, -1.9, 1.9, 8.7, 2.3, "#f4c818"); B(-1.75, 7.9, -1.75, 1.75, 8.4, -1.4, "#f08a20"); }
    else if (ac === "🧢") { B(-1.6, 8, -1.6, 1.6, 9.2, 1.6, "#d83030"); B(-1.2, 8, 1.6, 1.2, 8.35, 2.6, "#d83030"); }
    else if (ac === "👒") { B(-2.6, 8.7, -2.6, 2.6, 9.1, 2.6, "#e8c878"); B(-1.5, 9.1, -1.5, 1.5, 10, 1.5, "#e8c878"); B(-1.55, 9.1, -1.55, 1.55, 9.45, 1.55, "#d84a8a"); }
    else if (ac === "🎧") { B(-1.9, 6.5, -0.5, -1.5, 7.7, 0.5, "#30303c"); B(1.5, 6.5, -0.5, 1.9, 7.7, 0.5, "#30303c"); B(-1.7, 9, -0.3, 1.7, 9.4, 0.3, "#30303c"); }
    else if (ac === "👑") { B(-1.5, 9, -1.5, 1.5, 9.6, 1.5, "#f0c030"); for (const [a, b] of [[-1.5, -1.5], [1, -1.5], [-1.5, 1], [1, 1]]) B(a, 9.6, b, a + 0.5, 10.4, b + 0.5, "#f0c030"); B(-0.3, 9.1, 1.5, 0.3, 9.6, 1.6, "#e84040"); }
    else if (ac === "touca") { B(-1.65, 8, -1.65, 1.65, 9.6, 1.65, "#d03a4a"); B(-1.7, 7.9, -1.7, 1.7, 8.4, 1.7, "#f4f4f4"); B(-0.4, 9.6, -0.4, 0.4, 10.3, 0.4, "#f4f4f4"); }
    else if (ac === "laco") { B(0.6, 8.7, -0.3, 1.0, 9.3, 0.3, "#f04890"); B(1.0, 8.5, -0.5, 1.9, 9.5, 0.5, "#f04890"); B(-0.3, 8.5, -0.5, 0.6, 9.5, 0.5, "#f04890"); }
    else if (ac === "noel") { B(-1.7, 7.9, -1.7, 1.7, 8.5, 1.7, "#f4f4f4"); B(-1.5, 8.5, -1.5, 1.5, 9.4, 1.5, "#d0202a"); B(-1.0, 9.4, -1.4, 1.0, 10.1, 0.6, "#d0202a");   // gorro do Noel
      B(-0.6, 10.1, -1.9, 0.6, 10.5, -0.6, "#d0202a"); B(-0.5, 9.7, -2.6, 0.5, 10.6, -1.7, "#f4f4f4"); }
    else if (ac === "rena") { for (const s of [-1, 1]) { const a = s * 1.1; B(a - 0.15, 9, -0.15, a + 0.15, 10.6, 0.15, "#8a5a2a"); B(a - 0.15 + s * 0.2, 10.0, -0.15, a + s * 0.9, 10.25, 0.15, "#8a5a2a");   // tiara de rena
        B(a + s * 0.6 - 0.12, 10.25, -0.12, a + s * 0.6 + 0.12, 10.9, 0.12, "#8a5a2a"); }
      B(-1.6, 8.95, -0.25, 1.6, 9.2, 0.25, "#6a3a1a"); B(-0.3, 6.9, 1.5, 0.3, 7.4, 1.85, "#e8202a"); }
    else if (ac === "floco") { const t = performance.now() / 1000, yy = 15 + Math.sin(t * 2) * 0.5;   // floco de neve brilhante flutuando
      for (let k = 0; k < 3; k++) caixaR(g, x, y, z, ang + t, -0.35 * U, yy * U - 2.1 * U, -0.3 * U, 0.35 * U, yy * U + 2.1 * U, 0.3 * U, "#bfe8ff", 254) || 0,
        caixaR(g, x, y + 0 * k, z, ang + t + k * 1.047, -2.1 * U, yy * U - 0.3 * U, -0.3 * U, 2.1 * U, yy * U + 0.3 * U, 0.3 * U, "#e8f8ff", 254); }
    else if (ac === "estrela") { const t = performance.now() / 1000, yy = 15 + Math.sin(t * 2) * 0.5, r = t * 1.5;   // estrela dourada flutuando (brilha à noite)
      caixaR(g, x, y, z, ang + r, -0.55 * U, yy * U - 2.1 * U, -0.4 * U, 0.55 * U, yy * U + 2.1 * U, 0.4 * U, "#ffd23a", 254);
      caixaR(g, x, y, z, ang + r, -2.1 * U, yy * U - 0.55 * U, -0.4 * U, 2.1 * U, yy * U + 0.55 * U, 0.4 * U, "#ffd23a", 254);
      caixaR(g, x, y, z, ang + r + 0.785, -1.2 * U, yy * U - 1.2 * U, -0.36 * U, 1.2 * U, yy * U + 1.2 * U, 0.36 * U, "#fff0a0", 254); }
    else if (ac === "cowboy") { B(-2.7, 8.6, -2.4, 2.7, 8.95, 2.4, "#8a5a2a"); B(-1.55, 8.95, -1.45, 1.55, 10.3, 1.45, "#a06a34"); B(-1.58, 8.95, -1.48, 1.58, 9.3, 1.48, "#3a2414");
      B(-2.7, 8.95, -2.4, -2.3, 9.4, 2.4, "#8a5a2a"); B(2.3, 8.95, -2.4, 2.7, 9.4, 2.4, "#8a5a2a"); }
    if (!o.sem) sombra(x, y, z, 1.6);
  }
  function barco(x, y, z, ang, t, tipo) {
    const b = Math.sin(t * 3) * (tipo === "traineira" ? 0.15 : 0.25), B = (x0, y0, z0, x1, y1, z1, c) => caixaR(dyn, x, y + b, z, ang, x0, y0, z0, x1, y1, z1, c);
    if (tipo === "bote") {                                                            // bote a motor: casco de alumínio e motor de popa
      B(-1.6, -0.4, -3.4, 1.6, 0.8, 3.4, "#d8dce4"); B(-1.62, 0.2, -3.4, 1.62, 0.5, 3.4, "#d83c3c"); B(-1.1, 0.4, -2.8, 1.1, 0.85, 2.8, "#8a8a94");
      B(-0.9, -0.4, 3.4, 0.9, 0.8, 4.3, "#d8dce4"); B(-0.5, 0.3, -4.4, 0.5, 2.0, -3.4, "#26262e"); B(-0.15, -0.8, -4.2, 0.15, 0.3, -3.9, "#26262e");
      return b; }
    if (tipo === "lancha") {                                                          // lancha: casco branco, faixa azul, cabine com para-brisa
      B(-2.0, -0.5, -4.6, 2.0, 1.1, 4.6, "#f4f4f8"); B(-2.02, 0.3, -4.6, 2.02, 0.7, 4.6, "#2a64d0"); B(-1.2, -0.5, 4.6, 1.2, 1.1, 5.8, "#f4f4f8");
      B(-1.6, 1.1, -0.6, 1.6, 2.6, 2.0, "#f4f4f8"); B(-1.5, 1.6, 2.0, 1.5, 2.4, 2.1, "#7ac8f0"); B(-1.62, 1.6, -0.4, 1.62, 2.4, 1.8, "#7ac8f0");
      B(-1.7, 2.6, -0.8, 1.7, 2.8, 2.2, "#2a64d0"); B(-1.5, 1.1, -4.2, 1.5, 1.4, -1.0, "#c8a070");
      return b; }
    if (tipo === "traineira") {                                                       // traineira de pesca: casco grande, casaria, mastro e redes
      B(-3.0, -0.6, -7.0, 3.0, 1.0, 7.0, "#c83a3a"); B(-3.02, 1.0, -7.0, 3.02, 1.8, 7.0, "#f4f4f8"); B(-2.0, -0.6, 7.0, 2.0, 1.8, 8.6, "#c83a3a");
      B(-2.6, 1.0, -6.6, 2.6, 1.2, 6.6, "#b08860");                                   // convés de madeira
      B(-2.4, 1.2, -6.8, 2.4, 4.6, -4.0, "#f4f4f8"); B(-2.42, 3.0, -6.6, 2.42, 4.0, -4.2, "#7ac8f0"); B(-2.6, 4.6, -7.0, 2.6, 4.9, -3.8, "#2a64d0");   // casaria
      B(-0.25, 1.2, 1.6, 0.25, 11, 2.1, "#6e4a2a"); B(-4.5, 7.5, 1.7, 4.5, 7.8, 2.0, "#6e4a2a");   // mastro e verga das redes
      B(-0.06, 10.4, 2.1, 0.06, 11, 3.4, "#2a64d0");                                // bandeirinha
      B(-4.3, 2.0, 1.75, -4.1, 7.5, 1.95, "#d8d0a0"); B(4.1, 2.0, 1.75, 4.3, 7.5, 1.95, "#d8d0a0");   // redes penduradas
      for (const zz of [-2.2, 4.6]) B(-2.0, 1.2, zz, 2.0, 1.9, zz + 1.2, "#e8a030");  // caixas de peixe
      B(-0.6, 4.9, -5.6, 0.6, 5.6, -5.0, "#f0c030");                                  // luz no teto
      return b; }
    B(-1.8, -0.4, -4, 1.8, 0.9, 4, "#8c5a32"); B(-1.3, 0.5, -3.4, 1.3, 0.95, 3.4, "#5a3a1e"); B(-1.0, -0.4, 4, 1.0, 0.9, 5, "#8c5a32");   // casco e proa
    B(-0.2, 0.9, -0.4, 0.2, 8, 0, "#6e4a2a");                                        // mastro
    for (let k = 0; k < 6; k++) B(-0.06, 2 + k, 0.1, 0.06, 3 + k, 0.1 + (6 - k) * 0.55, "#eef0ff");   // vela
    return b;
  }
  // faróis sempre acesos: dois fachos de luz para a frente do carro (e um na moto)
  function farois(x, y, z, ang, lados, frente = 3.9) {
    const s = Math.sin(ang), c = Math.cos(ang);
    for (const l of lados) { const ax = x + s * frente + c * l, az = z + c * frente - s * l;
      feixe(ax, y + 1.15, az, ax + s * 9, az + c * 9, 2.0, "#fff0b8", 70, y);
      luzCaixa(ax - 0.35, y + 0.85, az - 0.35, ax + 0.35, y + 1.45, az + 0.35, "#fff6d0", 170); }
  }
  const VEIC = { 1.3: ["#2a8a4a", "bici"], 1.6: ["#d83c3c", "moto"], 1.8: ["#3a7ac8", "carro"], 2.2: ["#e83030", "esporte"],
    1.45: ["#f08a20", "trator"], 1.95: ["#f4f4f8", "viatura_gcm"], 1.96: ["#1c1c22", "viatura_seg"], 1.97: ["#f4f4f8", "viatura_pm"], 2.4: ["#1a1a22", "moto_rocam"] };
  function veiculo(mult, x, y, z, ang, souEu) {          // souEu: vai junto com o boneco (não é cortado pelo furo)
    const g = souEu ? eu : dyn, v = VEIC[mult] || VEIC[1.3], B = (x0, y0, z0, x1, y1, z1, c) => caixaR(g, x, y, z, ang, x0, y0, z0, x1, y1, z1, c);
    const roda = (zz, r) => B(-0.35, 0, zz - r, 0.35, r * 2, zz + r, "#18181c");
    if (v[1] === "moto_rocam") {                                                  // 🏍️ moto da ROCAM: preta e branca, baús, para-brisa e giroflex vermelho/azul
      const t = performance.now() / 1000;
      roda(-2.1, 0.85); roda(2.1, 0.85);
      B(-0.25, 0.9, -2.1, 0.25, 1.4, 2.1, "#2a2a32"); B(-0.65, 1.1, -1.5, 0.65, 2.1, 0.9, "#f4f4f8"); B(-0.67, 1.5, -1.5, 0.67, 1.75, 0.9, "#c81e28");   // tanque branco com faixa vermelha
      B(-0.55, 1.9, -2.3, 0.55, 2.4, -0.4, "#141418");                                                        // banco
      for (const sx of [-1, 1]) B(sx * 0.65, 1.0, -2.8, sx * 1.2, 2.0, -1.6, "#f4f4f8");                          // baús laterais
      B(-0.15, 1.2, 1.8, 0.15, 3.2, 2.1, "#888898"); B(-1.1, 3.0, 1.8, 1.1, 3.25, 2.1, "#2a2a32");                 // guidão
      B(-0.6, 2.6, 2.05, 0.6, 3.9, 2.2, "#9ad0f0");                                                            // para-brisa
      B(-0.3, 1.6, 2.15, 0.3, 2.1, 2.3, "#fff6c0"); farois(x, y + 0.6, z, ang, [0], 1.8);
      B(-0.08, 2.0, -2.8, 0.08, 3.6, -2.6, "#30303a"); B(-0.5, 3.6, -3.2, 0.5, 3.75, -2.2, "#2a2a30");       // haste e base do giroflex
      // giroflex GIRATÓRIO: cúpula vermelha/azul girando e dois fachos varrendo a rua
      const gira = t * 8, px = x + Math.sin(ang) * -2.7, pz = z + Math.cos(ang) * -2.7, wy = y + 4.1;
      for (let k = 0; k < 4; k++) { const a = gira + k * Math.PI / 2;
        caixaR(g, px, y + 3.75, pz, ang + a, -0.2, 0, 0.06, 0.2, 0.45, 0.45, k % 2 ? "#3a3a44" : k === 0 ? "#ff2030" : "#2060ff", 254); }
      for (const [k, cor] of [[0, "#ff2030"], [2, "#2060ff"]]) { const a = ang + gira + k * Math.PI / 2;
        feixe(px, wy, pz, px + Math.sin(a) * 9, pz + Math.cos(a) * 9, 3.0, cor, 120, y);
        poca(px + Math.sin(a) * 6, pz + Math.cos(a) * 6, 2.8, cor, 150, y);
        luzCaixa(px - 0.6, wy - 0.3, pz - 0.6, px + 0.6, wy + 0.4, pz + 0.6, cor, 160); }
      return 1.25;
    }
    if (v[1] === "bici" || v[1] === "moto") {
      roda(-2, v[1] === "moto" ? 0.8 : 0.7); roda(2, v[1] === "moto" ? 0.8 : 0.7);
      B(-0.2, 0.9, -2, 0.2, 1.4, 2, v[0]); if (v[1] === "moto") B(-0.6, 1.1, -1.4, 0.6, 2.0, 0.8, v[0]);
      B(-0.15, 1.2, 1.8, 0.15, 3.2, 2.1, "#888898"); B(-1.0, 3.0, 1.8, 1.0, 3.25, 2.1, "#888898");   // guidão
      if (v[1] === "moto") { B(-0.3, 1.6, 2.1, 0.3, 2.1, 2.2, "#fff6c0"); farois(x, y + 0.6, z, ang, [0], 1.7); }
      return v[1] === "moto" ? 1.2 : 1.1;
    }
    if (v[1] === "trator") {                                                      // 🚜 trator limpa-neve: rodas grandes atrás, cabine, lâmina na frente, giroflex âmbar
      const t = performance.now() / 1000;
      for (const s of [-1, 1]) { B(s * 1.7 - 0.5, 0, -2.2, s * 1.7 + 0.5, 2.6, -0.6, "#18181c"); B(s * 1.6 - 0.4, 0, 1.0, s * 1.6 + 0.4, 1.6, 2.2, "#18181c"); }
      B(-1.2, 1.0, -2.0, 1.2, 2.4, 2.6, v[0]); B(-1.3, 2.4, -2.1, 1.3, 4.6, -0.2, v[0]); B(-1.15, 2.9, -2.0, 1.15, 4.2, -0.3, "#9ad0f0");
      B(-1.4, 4.6, -2.2, 1.4, 4.85, -0.1, "#2a2a30"); B(-2.6, 0.1, 3.0, 2.6, 1.7, 3.4, "#ffd23a"); B(-2.6, 0.1, 3.0, 2.6, 0.4, 3.6, "#c8c8d0");
      B(-0.3, 1.0, 2.5, 0.3, 1.4, 3.0, "#30303a"); B(0.4, 2.4, 1.4, 0.7, 3.6, 1.7, "#30303a");
      caixaR(g, x, y, z, ang, -0.35, 4.85, -1.3, 0.35, 5.4, -0.8, Math.sin(t * 8) > 0 ? "#ffb020" : "#ff6010", 254);
      farois(x, y + 0.4, z, ang, [-0.9, 0.9], 3.0);
      return 2.4;
    }
    if (v[1] === "viatura_gcm" || v[1] === "viatura_seg" || v[1] === "viatura_pm") {   // viatura da patrulha: pintura, faixa, giroflex piscando
      const pm = v[1] === "viatura_pm", gcm = v[1] === "viatura_gcm" || pm, alto = 1.9, t = performance.now() / 1000;
      for (const [a, b] of [[-1.9, -2.6], [1.9, -2.6], [-1.9, 2.6], [1.9, 2.6]]) B(a - 0.4, 0, b - 0.8, a + 0.4, 1.6, b + 0.8, "#18181c");
      B(-2, 0.6, -3.8, 2, alto, 3.8, v[0]);                                                     // carroceria
      B(-2.02, 1.0, -3.0, 2.02, 1.45, 3.0, pm ? "#c82828" : gcm ? "#1e3a78" : "#f0c030");      // faixa lateral
      B(-2, alto, -2.2, 2, alto + 1.5, 1.9, pm ? "#2a2a30" : gcm ? "#1e3a78" : "#1c1c22"); B(-1.9, alto + 0.3, -2.0, 1.9, alto + 1.2, 1.7, "#bfe6ff");   // cabine e vidros
      B(-2, alto, 1.9, 2, alto + 0.4, 3.8, v[0]); B(-2, alto, -3.8, 2, alto + 0.4, -2.2, v[0]);  // capô e porta-malas
      // sirene luminosa GIRATÓRIA: a base, a cúpula que gira e dois fachos de luz varrendo a rua em volta do carro
      const c1 = gcm ? "#ff2030" : "#ffb000", c2 = gcm ? "#2060ff" : "#ffb000", gira = t * 7, topo = alto + 1.5;
      B(-1.3, topo, -0.45, 1.3, topo + 0.25, 0.45, "#2a2a30");
      for (let k = 0; k < 4; k++) { const a = gira + k * Math.PI / 2, aceso = k % 2 === 0;
        caixaR(g, x, y + topo + 0.25, z, ang + a, -0.4, 0, 0.12, 0.4, 0.7, 0.85, aceso ? (k === 0 ? c1 : c2) : "#3a3a44"); }
      const wy = y + topo + 0.55;
      for (const [k, cor] of [[0, c1], [2, c2]]) { const a = ang + gira + k * Math.PI / 2;
        feixe(x, wy, z, x + Math.sin(a) * 10, z + Math.cos(a) * 10, 3.4, cor, 120, y);
        poca(x + Math.sin(a) * 7, z + Math.cos(a) * 7, 3.2, cor, 150, y);
        luzCaixa(x - 0.9, wy - 0.4, z - 0.9, x + 0.9, wy + 0.5, z + 0.9, cor, 160); }
      B(-1.6, 0.9, 3.8, -0.9, 1.4, 3.9, "#fff6c0"); B(0.9, 0.9, 3.8, 1.6, 1.4, 3.9, "#fff6c0");   // faróis
      farois(x, y, z, ang, [-1.25, 1.25]);
      return alto - 1.5;
    }
    const alto = v[1] === "carro" ? 1.9 : 1.4;
    for (const [a, b] of [[-1.9, -2.6], [1.9, -2.6], [-1.9, 2.6], [1.9, 2.6]]) B(a - 0.4, 0, b - 0.8, a + 0.4, 1.6, b + 0.8, "#18181c");
    B(-2, 0.6, -3.8, 2, alto, 3.8, v[0]); B(-2, alto, -3.8, 2, alto + 0.5, -2.2, v[0]); B(-2, alto, 2.6, 2, alto + 0.4, 3.8, v[0]);
    B(-1.8, alto, 1.9, 1.8, alto + 1.4, 2.1, "#bfe6ff");                              // para-brisa
    B(-1.6, 0.9, 3.8, -0.9, 1.4, 3.9, "#fff6c0"); B(0.9, 0.9, 3.8, 1.6, 1.4, 3.9, "#fff6c0");   // faróis
    farois(x, y, z, ang, [-1.25, 1.25]);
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
    { const dx = alvo[0] - cam.alvo[0], dz = alvo[2] - cam.alvo[2], d = Math.hypot(dx, dz);   // barco rápido: a câmera não fica para trás
      if (d > 12) { cam.alvo[0] = alvo[0] - dx / d * 12; cam.alvo[2] = alvo[2] - dz / d * 12; } }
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
    if (!s && topoA) {   // câmera bem de perto não entra em prédio (antes aparecia o "lado de dentro", tudo de uma cor só)
      let hm = 0; const ox = olho[0] | 0, oz = olho[2] | 0;
      for (let z = oz - 3; z <= oz + 3; z++) for (let x = ox - 3; x <= ox + 3; x++) if (x >= 0 && z >= 0 && x < W && z < H) hm = Math.max(hm, topoA[z * W + x]);
      if (olho[1] < hm + 2.5) olho[1] = hm + 2.5; }
    VP = mult(persp(fov, asp, 0.5, 900), olhar(olho, cam.alvo)); INV = inverter(VP);
    // ---- sombra: a cena vista do sol (mapa de profundidade) ----
    subir(dyn, true); subir(eu, true); subir(casasD, true); subir(brilho, true);
    const R = s ? Math.max(s.w, s.h - s.P) * 0.75 + 8 : 48 + dist * 0.85;
    const c0 = s ? [s.w / 2, 0, (s.P + s.h) / 2] : [Math.round(cam.alvo[0] / 2) * 2, 0, Math.round(cam.alvo[2] / 2) * 2];
    const LM = fbS ? mult([1 / R, 0, 0, 0, 0, 1 / R, 0, 0, 0, 0, -2 / 399, 0, 0, 0, -401 / 399, 1], olhar([c0[0] + L[0] * 200, c0[1] + L[1] * 200, c0[2] + L[2] * 200], c0))
      : [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, -1, 1];
    const LMf = new Float32Array(LM), lim = 140 + dist * 2.2;
    const perto = p => p.z1 > cam.alvo[2] - lim && p.z0 < cam.alvo[2] + lim;
    const modelo = f => { const c = Math.cos(f.ang) * f.s, n = Math.sin(f.ang) * f.s; return new Float32Array([c, 0, -n, 0, 0, f.s, 0, 0, n, 0, c, 0, f.x, f.y, f.z, 1]); };
    gl.disable(gl.BLEND); gl.depthMask(true); gl.depthFunc(gl.LESS);
    if (fbS) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbS); gl.viewport(0, 0, TAM_S, TAM_S);
      gl.clearColor(1, 1, 1, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.useProgram(progS); gl.uniformMatrix4fv(US.lm, false, LMf); gl.uniformMatrix4fv(US.mdl, false, IDENT);
      if (s) desenhar(s.g);
      else { const ls = R + 30; for (const p of pedacos) if (p.z1 > c0[2] - ls && p.z0 < c0[2] + ls) desenhar(p.g); }
      desenhar(casasD); desenhar(dyn); desenhar(eu);
      for (const f of fila) { gl.uniformMatrix4fv(US.mdl, false, modelo(f)); desenhar(f.m.g); }
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }
    // ---- a cena de verdade ----
    gl.viewport(0, 0, cv.width, cv.height);
    // dia e noite (hora de Brasília): noite 0..1 e crepúsculo 0..1
    const hr = o.hora === undefined ? 12 : o.hora, rampa = (a, b) => Math.max(0, Math.min(1, (hr - a) / (b - a)));
    const noite = s ? 0 : Math.max(rampa(18.3, 19.6) * (hr < 24 ? 1 : 0), hr < 6.5 ? 1 - rampa(5.0, 6.4) : 0);
    const crep = s ? 0 : Math.max(0, 1 - Math.abs(hr - 18.6) / 1.1) * (1 - noite * 0.6) + (hr > 5 && hr < 6.8 ? 0.5 * (1 - Math.abs(hr - 5.9) / 0.9) : 0);
    const mixC = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);
    const ceuDia = mixC(mixC([0.70, 0.86, 0.98], [0.98, 0.64, 0.46], Math.min(1, crep)), [0.05, 0.07, 0.17], noite);
    const ceu = s ? (o.clima && o.clima.ceu) || [0.043, 0.051, 0.11] : ceuDia, tn = s && o.clima && o.clima.tinta || [1, 1, 1];
    if (noite > 0.25 && !s) for (const [px, pz] of postesL) if (Math.abs(px - cam.alvo[0]) < 120 && Math.abs(pz - cam.alvo[2]) < 160) poca(px, pz, 6, [255, 214, 140], 70 * noite, 0.3);
    if ((noite > 0.2 || crep > 0.4) && !s) for (const [px, pz, r, c] of pocasL) if (Math.abs(px - cam.alvo[0]) < 140 && Math.abs(pz - cam.alvo[2]) < 180) poca(px, pz, r, c, 80 * Math.max(noite, crep * 0.5), 0.3);
    if (brilho.n) subir(brilho, true);
    gl.clearColor(ceu[0], ceu[1], ceu[2], 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.useProgram(prog);
    gl.uniformMatrix4fv(U_.m, false, new Float32Array(VP)); gl.uniformMatrix4fv(U_.mdl, false, IDENT); gl.uniformMatrix4fv(U_.lm, false, LMf);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, texS); gl.uniform1i(U_.smap, 0);
    if (profDados && !texP) { texP = gl.createTexture(); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, texP); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.LUMINANCE_ALPHA, W, H, 0, gl.LUMINANCE_ALPHA, gl.UNSIGNED_BYTE, profDados); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
      for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); }
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, texP); gl.uniform1i(U_.prof, 1); gl.uniform2f(U_.profT, texP && !s ? W : 0, texP && !s ? H : 0); gl.activeTexture(gl.TEXTURE0);
    gl.uniform3fv(U_.sol, L); gl.uniform1f(U_.stam, TAM_S); gl.uniform1f(U_.semLuz, 0); gl.uniform2f(U_.dn, noite, Math.min(1, crep));
    gl.uniform1f(U_.t, tempo); gl.uniform3fv(U_.olho, olho);
    gl.uniform2f(U_.nev, s ? 1e5 : 120 + dist, s ? 1e5 + 1 : 300 + dist * 1.6); gl.uniform3fv(U_.ceu, ceu); gl.uniform3fv(U_.tinta, tn);
    gl.uniform4f(U_.fixa, 0, 0, 0, 0); gl.uniform1f(U_.alfa, 1); gl.uniform1f(U_.tex, 0);
    gl.uniform4f(U_.furo, 0, 0, 0, 0);
    if (o.eu && o.furo) {                              // furo em volta do boneco: DESLIGADO (o usuário não gostou do círculo transparente)
      const m = VP, [x, y, z] = o.eu, cl = (yy) => [m[0] * x + m[4] * yy + m[8] * z + m[12], m[1] * x + m[5] * yy + m[9] * z + m[13], m[3] * x + m[7] * yy + m[11] * z + m[15]];
      const pe = cl(y), ca = cl(y + 6), cy = (pe[1] / pe[2] + ca[1] / ca[2]) / 2, alto = Math.abs(ca[1] / ca[2] - pe[1] / pe[2]);
      gl.uniform4f(U_.furo, (pe[0] / pe[2] + ca[0] / ca[2]) / 2, cy, pe[2] - 1.5, Math.max(0.12, alto * 1.35));
      gl.uniform2f(U_.furo2, asp, y + 0.35);
    }
    if (s) desenhar(s.g);
    else { desenhar(mar); for (const p of pedacos) if (perto(p)) desenhar(p.g); }
    desenhar(casasD); desenhar(dyn);
    for (const f of fila) { gl.uniformMatrix4fv(U_.mdl, false, modelo(f)); desenhar(f.m.g); }
    gl.uniformMatrix4fv(U_.mdl, false, IDENT);
    gl.uniform4f(U_.furo, 0, 0, 0, 0);                 // o próprio boneco nunca é cortado
    gl.enable(gl.BLEND); gl.depthMask(false);
    if (o.mostrarEu !== false && eu.n && !window.__semOuro) {   // boneco aparece em dourado quando fica atrás dos prédios (gravação de vídeo desliga)
      gl.uniform1f(U_.semLuz, 1);
      gl.depthFunc(gl.GREATER); gl.uniform4f(U_.fixa, 1, 0.8, 0.31, 1); gl.uniform1f(U_.alfa, 0.55); desenhar(eu);
      gl.depthFunc(gl.LESS); gl.uniform4f(U_.fixa, 0, 0, 0, 0); gl.uniform1f(U_.alfa, 1);
      gl.uniform1f(U_.semLuz, 0);
    }
    if (brilho.n) { gl.uniform1f(U_.semLuz, 1); gl.blendFunc(gl.SRC_ALPHA, gl.ONE); gl.uniform3f(U_.tinta, 1, 1, 1); desenhar(brilho); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.uniform1f(U_.semLuz, 0); gl.uniform3fv(U_.tinta, tn); }
    gl.depthMask(true); gl.disable(gl.BLEND);
    desenhar(eu);
  }

  // altura do chão onde dá para andar (ponte e trapiche são mais altos)
  function chao(x, z) { x |= 0; z |= 0; if (!deckA || x < 0 || z < 0 || x >= W || z >= H) return 0; return deckA[z * W + x]; }
  function aguaEm() { return AGUA; }
  // pontos do mar com água em volta (raio r) para os bichos do mar
  const ilhotas = [];                                   // ilhas de enfeite no mar: sólidas para o barco
  const ilhota = (x, z) => ilhotas.some(([a, b, r]) => (x - a) * (x - a) + (z - b) * (z - b) < r * r);
  function pontosMar(r) { const out = [], mar_ = (x, z) => x < 0 || z < 0 || x >= W || z >= H || tipoA[z * W + x] === 3;
    for (let z = 6; z < H - 6; z += 6) for (let x = 6; x < W - 6; x += 6) { if (!mar_(x, z)) continue; let ok = true;
      for (let k = 0; k < 16 && ok; k++) { const a = k / 16 * 6.2832; for (const f of [0.5, 1]) if (!mar_(Math.round(x + Math.cos(a) * r * f), Math.round(z + Math.sin(a) * r * f))) ok = false; }
      if (ok) out.push([x, z]); }
    return out; }
  return {
    iniciar(canvas) { try { return iniciarGL(canvas); } catch (e) { console.warn("3D indisponível", e); return false; } },
    casa: (x0, z0, x1, z1, andares, telha) => casaBloco(casasD, x0, z0, x1, z1, andares, telha),
    predio: (x0, z0, x1, z1, h) => predioBloco(casasD, x0, z0, x1, z1, h), cercado: (x0, z0) => cercadoCasa(casasD, x0, z0, false),
    placas: () => placasM, blocos: () => blocos,
    montarIlha, tamanho, proj, tocar, comecar, boneco, barco, veiculo, sprite, render, chao, aguaEm, pontosMar, ilhota, objeto, luzCaixa, poca, feixe,
    caixa: (x0, y0, z0, x1, y1, z1, c) => caixa(dyn, x0, y0, z0, x1, y1, z1, c),
    caixaR: (ox, oy, oz, ang, x0, y0, z0, x1, y1, z1, c) => caixaR(dyn, ox, oy, oz, ang, x0, y0, z0, x1, y1, z1, c),
    elip: (x, y, z, rx, ry, rz, ang, c, pit) => elip(dyn, x, y, z, rx, ry, rz, ang || 0, c, pit),
    cil: (x, z, y0, y1, r, n, c, r2) => cil(dyn, x, z, y0, y1, r, n, c, r2), bola: (x, y, z, r, sy, c, seed) => bola(dyn, x, y, z, r, sy, c, seed || 1),
    tri: (a, b, c, cor) => tri(dyn, a, b, c, cor), arvore: (x, z, s, seed) => arvoreBloco(dyn, x, z, s, seed || 1),
    sombra, alturaSala: (d, x, z) => montarSala(d).topoEm(x - 0.3, z - 0.3, x + 0.3, z + 0.3),
    escala(x, y, z) { const a = proj(x, y, z), b = proj(x, y + 1, z); return a && b ? Math.abs(a.y - b.y) : 5; },
    girar(d) { cam.yawAlvo += d; }, zoom(f) { cam.zoom = Math.max(0.35, Math.min(2.4, cam.zoom * f)); },
    get yaw() { return cam.yaw; }, U,
  };
})();
