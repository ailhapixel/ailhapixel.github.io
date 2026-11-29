"use strict";
if (window.top !== window.self) window.top.location = window.self.location.href;
// Passeio pela ilha: o boneco anda pelas ruas, calçadas e praia; na praia dá para pegar o barquinho.
(async function () {
  const ESC = 3;                       // mapa.png tem 3 pixels por pixel do mundo
  const tela = document.getElementById("tela"), ctx = tela.getContext("2d");
  const $ = id => document.getElementById(id);
  const carregarImg = src => new Promise((ok, erro) => { const i = new Image(); i.onload = () => ok(i); i.onerror = erro; i.src = src; });
  const [dados, mapa, col] = await Promise.all([
    fetch("dados.json", { cache: "no-store" }).then(r => r.json()),
    carregarImg("mapa.png?" + Date.now()), carregarImg("colisao.png?" + Date.now())]);
  const W = col.width, H = col.height;
  const cc = document.createElement("canvas"); cc.width = W; cc.height = H;
  const cx2 = cc.getContext("2d"); cx2.drawImage(col, 0, 0);
  const px = cx2.getImageData(0, 0, W, H).data;
  const chao = (x, y) => { x |= 0; y |= 0; if (x < 0 || y < 0 || x >= W || y >= H) return 0; return Math.round(px[(y * W + x) * 4] / 80); };

  // ---------- visual do boneco (fica guardado no aparelho) ----------
  const PELES = ["#f0c8a0", "#d2a078", "#aa7850", "#785037"], CABELOS = ["#281e14", "#5a3c1e", "#c8aa5a", "#141414", "#8c3c1e"];
  const ROUPAS = ["#dc5046", "#468cdc", "#f0c846", "#5abe6e", "#c86ec8", "#f0f0f0", "#ff8c28", "#2a2a3a"];
  let vis = JSON.parse(localStorage.getItem("ilha_visual") || "null") || { pele: 0, cabelo: 0, roupa: 1 };
  const salvarVis = () => localStorage.setItem("ilha_visual", JSON.stringify(vis));
  ROUPAS.forEach((c, k) => { const b = document.createElement("button"); b.className = "c"; b.style.background = c;
    b.onclick = () => { vis.roupa = k; salvarVis(); }; $("cores").appendChild(b); });
  $("visual").onclick = () => { vis.pele = (vis.pele + 1 + (Math.random() * 3 | 0)) % PELES.length;
    vis.cabelo = (vis.cabelo + 1 + (Math.random() * 4 | 0)) % CABELOS.length; salvarVis(); };

  // ---------- nome: apelido do fórum ou, com boneco aprovado, o nome do morador ----------
  let nome = "Visitante", cargo = "", sb = null, eu = null, apelido = null, vinc = null;
  const porInsta = {}; dados.moradores.forEach(m => { if (m.insta) porInsta[m.insta.toLowerCase()] = m; });
  try {
    sb = window.supabase.createClient("https://jzejikkxjgrjzijqvycg.supabase.co", "sb_publishable_6tbWZtiXOW5ENWrURkn2WQ_40z2LzJ1",
      { auth: { flowType: "pkce", detectSessionInUrl: false, persistSession: true } });
    const s = (await sb.auth.getSession()).data.session;
    if (s) eu = s.user;
  } catch (e) { /* sem login: segue como visitante */ }

  const mostrar = id => ["b-entrar", "b-pedir", "b-pendente", "b-ok"].forEach(k => $(k).hidden = k !== id);
  async function atualizarConta() {
    nome = "Visitante"; cargo = ""; apelido = null; vinc = null;
    if (eu) {
      const [p, v] = await Promise.all([sb.from("perfis").select("apelido").eq("id", eu.id).maybeSingle(),
        sb.from("vinculos").select("insta,codigo,status").eq("user_id", eu.id).maybeSingle()]);
      apelido = p.data && p.data.apelido; vinc = v.data;
      if (apelido) nome = apelido;
    }
    const mor = vinc && vinc.status === "aprovado" && porInsta[vinc.insta];
    if (mor) { nome = mor.nome; cargo = mor.cargo || mor.profissao || ""; }
    $("eu").textContent = mor ? "✅ " + nome : apelido ? "🚶 " + apelido : "🚶 Visitante";
    if (!eu || !apelido) mostrar("b-entrar");
    else if (mor) { mostrar("b-ok"); $("ok-insta").textContent = vinc.insta; }
    else if (vinc && vinc.status === "pendente") { mostrar("b-pendente"); $("codigo").textContent = vinc.codigo; $("pend-insta").textContent = vinc.insta; }
    else { mostrar("b-pedir"); $("recusado").hidden = !(vinc && vinc.status === "recusado"); }
  }
  await atualizarConta();
  // demonstração para gravar tutoriais (só funciona no PC, em localhost)
  const demo = new URLSearchParams(location.search).get("demo");
  if (demo && ["localhost", "127.0.0.1"].includes(location.hostname)) {
    [nome, cargo = ""] = demo.split("|"); $("eu").textContent = "✅ " + nome; }
  $("meu").onclick = () => { $("janela").hidden = false; atualizarConta(); };
  $("fechar").onclick = () => $("janela").hidden = true;
  $("pedir").onclick = async () => {
    let i = $("insta").value.trim().toLowerCase().replace(/\s/g, "");
    if (i && !i.startsWith("@")) i = "@" + i;
    $("erro-pedido").textContent = "";
    if (!porInsta[i]) return $("erro-pedido").textContent = "Não achei esse @ entre os moradores. Primeiro comente NOME + PROFISSÃO + BAIRRO num episódio e espere aparecer no mapa.";
    if (vinc) await sb.from("vinculos").delete().eq("user_id", eu.id);
    const { error } = await sb.from("vinculos").insert({ insta: i });
    if (error) return $("erro-pedido").textContent = String(error.message).includes("JA_TEM_DONO")
      ? "Esse boneco já está ligado a outra conta. Fale com a moderação." : "Não deu certo: " + error.message;
    atualizarConta();
  };
  $("cancelar").onclick = async () => { if (!confirm("Cancelar o pedido do boneco?")) return;
    await sb.from("vinculos").delete().eq("user_id", eu.id); atualizarConta(); };
  $("copiar").onclick = () => navigator.clipboard && navigator.clipboard.writeText($("codigo").textContent).then(() => $("copiar").textContent = "✔ copiado");

  // ---------- estado do jogador ----------
  const inicio = { x: 123, y: 132 };                 // saída da ponte, na ilha
  let pos = JSON.parse(localStorage.getItem("ilha_pos") || "null");
  let barco = false;
  if (!pos || chao(pos.x, pos.y) !== 1) pos = { ...inicio };
  const ok = v => barco ? (v === 2 || v === 3) : (v === 1 || v === 3);
  const anda = (x, y) => ok(chao(x - 1, y)) && ok(chao(x + 1, y)) && ok(chao(x, y - 1));
  let dir = { x: 0, y: 0 }, alvo = null, passo = 0, olhando = 1;
  const VEL = 26;                                     // pixels do mundo por segundo

  // teclado
  const teclas = {};
  const T = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0], w: [0, -1], s: [0, 1], a: [-1, 0], d: [1, 0] };
  addEventListener("keydown", e => { if (e.target.tagName === "INPUT") return; if (T[e.key]) { teclas[e.key] = 1; alvo = null; e.preventDefault(); } });
  addEventListener("keyup", e => { delete teclas[e.key]; });
  // setas na tela (segurar = continuar andando)
  const botoes = {};
  document.querySelectorAll(".dpad button").forEach(b => {
    const liga = e => { e.preventDefault(); botoes[b.dataset.d] = 1; b.classList.add("on"); alvo = null; };
    const desliga = () => { delete botoes[b.dataset.d]; b.classList.remove("on"); };
    b.addEventListener("pointerdown", liga); b.addEventListener("pointerup", desliga);
    b.addEventListener("pointerleave", desliga); b.addEventListener("pointercancel", desliga);
  });

  // câmera e escala
  let F = 5, camX = 0, camY = 0;
  function redimensionar() {
    tela.width = innerWidth; tela.height = innerHeight;
    F = Math.max(4, Math.round(Math.min(innerWidth / 70, innerHeight / 110)));
    ctx.imageSmoothingEnabled = false;
  }
  addEventListener("resize", redimensionar); redimensionar();

  // tocar no mapa = andar até lá
  tela.addEventListener("pointerdown", e => { alvo = { x: camX + e.clientX / F, y: camY + e.clientY / F }; });

  // ---------- lugares e casas perto ----------
  const casas = dados.moradores.filter(m => m.x != null).map(m => ({ ...m, bx: m.x / ESC, by: m.y / ESC }));
  const lugares = (dados.lugares || []).map(l => ({ ...l, x0: l.x0 / ESC, y0: l.y0 / ESC, x1: l.x1 / ESC, y1: l.y1 / ESC }));
  function infoPerto() {
    if (barco) return "⛵ Navegando no mar da ilha";
    let melhor = null, dm = 9;
    for (const c of casas) { const d = Math.hypot(c.bx - pos.x, c.by - pos.y); if (d < dm) { dm = d; melhor = c; } }
    const lu = lugares.filter(l => pos.x >= l.x0 - 3 && pos.x <= l.x1 + 3 && pos.y >= l.y0 - 3 && pos.y <= l.y1 + 3)
      .sort((a, b) => (b.prioridade || 0) - (a.prioridade || 0) || (a.x1 - a.x0) * (a.y1 - a.y0) - (b.x1 - b.x0) * (b.y1 - b.y0))[0];
    if (lu && lu.prioridade) return "📍 " + lu.nome + " · " + lu.desc;
    if (melhor) return "🏠 Casa de " + melhor.nome + " · " + melhor.profissao;
    if (lu) return "📍 " + lu.nome + " · " + lu.desc;
    return "";
  }

  // ---------- barquinho ----------
  function pertoDe(tipo, raio) {
    for (let r = 2; r <= raio; r++)
      for (const [dx, dy] of [[r, 0], [-r, 0], [0, r], [0, -r]])
        if (chao(pos.x + dx, pos.y + dy) === tipo && chao(pos.x + dx - 1, pos.y + dy) === tipo && chao(pos.x + dx + 1, pos.y + dy) === tipo)
          return { x: pos.x + dx + Math.sign(dx) * 2, y: pos.y + dy + Math.sign(dy) * 2 };
    return null;
  }
  let destinoAcao = null;
  $("acao").onclick = () => {
    if (!destinoAcao) return;
    barco = !barco; pos = { x: destinoAcao.x, y: destinoAcao.y }; alvo = null;
    if (!anda(pos.x, pos.y)) { barco = !barco; return; }
  };

  // ---------- desenho do boneco (5 x 9 quadradinhos) ----------
  function boneco(sx, sy, c) {       // sx, sy = pés na tela
    const p = (a, b, cor) => { ctx.fillStyle = cor; ctx.fillRect(sx + (a - 2.5) * c, sy + (b - 9) * c, c, c); };
    const pele = PELES[vis.pele], cab = CABELOS[vis.cabelo], roupa = ROUPAS[vis.roupa], calca = "#28325a";
    for (let a = 1; a < 4; a++) { p(a, 0, cab); p(a, 1, pele); p(a, 2, pele); }
    p(olhando > 0 ? 1 : 3, 1, cab);
    for (let a = 0; a < 5; a++) { p(a, 3, roupa); p(a, 4, roupa); }
    p(0, 5, pele); p(4, 5, pele); for (let a = 1; a < 4; a++) p(a, 5, roupa);
    if (barco) return;
    p(1, 6, calca); p(2, 6, calca); p(3, 6, calca);
    const perna = (passo | 0) % 2;
    p(1, 7 + (perna ? 0 : 0), calca); p(3, 7, calca);
    p(perna ? 1 : 3, 8, "#1e1414"); p(perna ? 3 : 1, 8, (passo > 0 && dir.x | dir.y) ? calca : "#1e1414");
  }
  function desenharBarco(sx, sy, t) {
    const b = Math.sin(t * 3) * F * 0.3;
    ctx.fillStyle = "#8c5a32"; ctx.fillRect(sx - 4 * F, sy - F + b, 8 * F, 2 * F);
    ctx.fillStyle = "#5a3a1e"; ctx.fillRect(sx - 3 * F, sy + F + b, 6 * F, F * 0.6);
    ctx.fillStyle = "#eef0ff"; ctx.beginPath(); ctx.moveTo(sx + F * 0.5, sy - 9 * F + b); ctx.lineTo(sx + F * 0.5, sy - 2 * F + b);
    ctx.lineTo(sx + 4 * F, sy - 2 * F + b); ctx.closePath(); ctx.fill();
    ctx.fillStyle = "#6e4a2a"; ctx.fillRect(sx, sy - 9 * F + b, F * 0.5, 8 * F);
    return b;
  }
  function etiqueta(sx, sy, txt) {
    ctx.font = "bold 12px ui-monospace, Consolas, monospace"; const w = ctx.measureText(txt).width + 10; sx = Math.max(w / 2 + 2, Math.min(tela.width - w / 2 - 2, sx));
    ctx.fillStyle = "#08080ee0"; ctx.fillRect(sx - w / 2, sy - 18, w, 17);
    ctx.strokeStyle = "#ffcd50"; ctx.lineWidth = 1; ctx.strokeRect(sx - w / 2 + .5, sy - 17.5, w - 1, 16);
    ctx.fillStyle = "#eef0ff"; ctx.textAlign = "center"; ctx.fillText(txt, sx, sy - 5);
  }

  // ---------- bichinhos do Parque da Lagoa (andam sozinhos; dá para fazer carinho) ----------
  const SPR = {   // desenhos virados para a direita; # corpo, e orelha/detalhe, o olho/nariz, b bico, l pata
    cachorro: { cor: "#d29a4a", esc: "#8a5a22", px: ["......e.", "#....##o", ".######.", ".######.", ".l.l..l."] },
    cachorro2: { cor: "#3a3030", esc: "#f0f0f0", px: ["......e.", "#....##o", ".######.", ".#eeee#.", ".l.l..l."] },
    gato: { cor: "#9a9aa8", esc: "#5a5a68", px: ["#....e.e", "#....###", ".#####o#", ".#####..", ".l.l.l.."] },
    capivara: { cor: "#8a5a32", esc: "#5a3a1e", px: ["......ee.", "..######o", ".#######.", ".#######.", "..l.l.l.."] },
    pato: { cor: "#f4f4f4", esc: "#3a8a4a", px: ["...ee", "...#ob", "####.", ".###."] },
  };
  const bichos = (dados.animais || []).map((a, k) => { const ar = a.area.map(v => v / ESC);
    return { ...a, ar, x: (ar[0] + ar[2]) / 2 + k, y: (ar[1] + ar[3]) / 2, alvo: null, espera: Math.random() * 2, lado: 1, carinho: 0, passo: 0 }; });
  const EMOJI = { cachorro: "🐕", cachorro2: "🐕", gato: "🐈", capivara: "🦫", pato: "🦆" };
  let carinhos = +(localStorage.getItem("ilha_carinhos") || 0), pertoBicho = null;
  function moverBichos(dt) {
    for (const b of bichos) {
      if (b.carinho > 0) { b.carinho -= dt; continue; }
      if (b.espera > 0) { b.espera -= dt; b.passo = 0; continue; }
      if (!b.alvo) b.alvo = { x: b.ar[0] + Math.random() * (b.ar[2] - b.ar[0]), y: b.ar[1] + Math.random() * (b.ar[3] - b.ar[1]) };
      const dx = b.alvo.x - b.x, dy = b.alvo.y - b.y, d = Math.hypot(dx, dy), v = b.tipo === "capivara" ? 4 : 7;
      if (d < 0.5) { b.alvo = null; b.espera = 1 + Math.random() * 3; continue; }
      const nx = b.x + dx / d * v * dt, ny = b.y + dy / d * v * dt;
      if (b.agua || chao(nx, ny) === 1) { b.x = nx; b.y = ny; b.passo += dt * 6; } else { b.alvo = null; b.espera = 0.5; }
      if (Math.abs(dx) > 0.2) b.lado = dx > 0 ? 1 : -1;
    }
  }
  function desenharBicho(b, agora) {
    const s = SPR[b.tipo], c = Math.max(2, Math.round(F * (b.tipo === "pato" ? 0.6 : 0.75))), w = s.px[0].length, h = s.px.length;
    const pula = b.carinho > 0 ? Math.abs(Math.sin(agora / 90)) * c * 1.5 : 0;
    const bx = Math.round((b.x - camX) * F), by = Math.round((b.y - camY) * F - pula);
    const pernaAlt = (b.passo | 0) % 2;
    for (let r = 0; r < h; r++) for (let q = 0; q < w; q++) {
      let ch = s.px[r][q]; if (ch === ".") continue;
      if (ch === "l" && pernaAlt && q % 2 === 0) continue;
      ctx.fillStyle = ch === "#" || ch === "l" ? s.cor : ch === "e" ? s.esc : ch === "b" ? "#f0a030" : "#141414";
      const qq = b.lado > 0 ? q : w - 1 - q;
      ctx.fillRect(bx + (qq - w / 2) * c, by + (r - h) * c, c, c);
    }
    if (b.carinho > 0) {          // coraçõezinhos subindo
      ctx.font = `${Math.max(14, F * 3)}px sans-serif`; ctx.textAlign = "center";
      for (let k = 0; k < 3; k++) { const t = (1.6 - b.carinho + k * 0.4) % 1.6;
        ctx.globalAlpha = Math.max(0, 1 - t / 1.6); ctx.fillText("❤️", bx + (k - 1) * F * 2.5, by - h * c - t * F * 8); }
      ctx.globalAlpha = 1;
    }
    return { bx, by: by - h * c };
  }
  $("carinho").onclick = () => {
    if (!pertoBicho) return;
    pertoBicho.carinho = 1.6; pertoBicho.alvo = null; pertoBicho.espera = 1.5;
    carinhos++; localStorage.setItem("ilha_carinhos", carinhos);
    $("info").textContent = `${EMOJI[pertoBicho.tipo]} ${pertoBicho.nome} adorou o carinho! ❤️ (você já fez ${carinhos} carinho${carinhos > 1 ? "s" : ""})`;
    ultimaInfo = $("info").textContent; infoAte = performance.now() + 2500;
  };
  let infoAte = 0;

  // ---------- laço do jogo ----------
  let antes = performance.now(), guardado = 0, ultimaInfo = "";
  function quadro(agora) {
    const dt = Math.min(0.05, (agora - antes) / 1000); antes = agora;
    let vx = 0, vy = 0;
    for (const k in teclas) { vx += T[k][0]; vy += T[k][1]; }
    for (const k in botoes) { const [a, b] = k.split(",").map(Number); vx += a; vy += b; }
    if (!vx && !vy && alvo) {
      const dx = alvo.x - pos.x, dy = alvo.y - pos.y, d = Math.hypot(dx, dy);
      if (d < 1) alvo = null; else { vx = dx / d; vy = dy / d; }
    }
    const m = Math.hypot(vx, vy); if (m > 1) { vx /= m; vy /= m; }
    dir = { x: vx, y: vy };
    if (vx || vy) {
      const nx = pos.x + vx * VEL * dt, ny = pos.y + vy * VEL * dt;
      let moveu = false;
      if (anda(nx, ny)) { pos.x = nx; pos.y = ny; moveu = true; }
      else if (vx && anda(nx, pos.y)) { pos.x = nx; moveu = true; }
      else if (vy && anda(pos.x, ny)) { pos.y = ny; moveu = true; }
      if (!moveu && alvo) alvo = null;
      if (vx) olhando = vx > 0 ? 1 : -1;
      passo += dt * 7;
    } else passo = 0;

    // botão do barco
    destinoAcao = barco ? pertoDe(1, 8) : pertoDe(2, 14);
    $("acao").hidden = !destinoAcao;
    if (destinoAcao) $("acao").textContent = barco ? "🏝️ Descer em terra" : "⛵ Entrar no barquinho";
    moverBichos(dt);
    pertoBicho = null; let dB = Infinity;
    if (!barco) for (const b of bichos) { const d = Math.hypot(b.x - pos.x, b.y - pos.y);
      if (d < (b.agua ? 22 : 7) && d < dB) { dB = d; pertoBicho = b; } }
    $("carinho").hidden = !pertoBicho;
    if (pertoBicho) $("carinho").textContent = `❤️ Fazer carinho ${pertoBicho.art || "no"} ${pertoBicho.nome}`;
    const inf = pertoBicho && agora > infoAte ? `${EMOJI[pertoBicho.tipo]} ${pertoBicho.nome} · morador do Parque da Lagoa` : infoPerto();
    if (agora > infoAte && inf !== ultimaInfo) { $("info").textContent = inf; ultimaInfo = inf; }

    // câmera
    camX = Math.max(0, Math.min(W - tela.width / F, pos.x - tela.width / F / 2));
    camY = Math.max(0, Math.min(H - tela.height / F, pos.y - tela.height / F / 2));
    ctx.fillStyle = "#0b0d1c"; ctx.fillRect(0, 0, tela.width, tela.height);
    ctx.drawImage(mapa, camX * ESC, camY * ESC, tela.width / F * ESC, tela.height / F * ESC, 0, 0, tela.width, tela.height);
    const sx = Math.round((pos.x - camX) * F), sy = Math.round((pos.y - camY) * F);
    const c = Math.max(2, Math.round(F * 0.6));
    if (alvo) { ctx.strokeStyle = "#ffcd50"; ctx.lineWidth = 2; ctx.strokeRect((alvo.x - camX) * F - 4, (alvo.y - camY) * F - 4, 8, 8); }
    const naTela = bichos.filter(b => Math.abs(b.x - pos.x) < tela.width / F && Math.abs(b.y - pos.y) < tela.height / F);
    naTela.filter(b => b.y <= pos.y).forEach(b => desenharBicho(b, agora));
    let topo = sy - 9 * c;
    if (barco) { const b = desenharBarco(sx, sy, agora / 1000); boneco(sx - 1.5 * F, sy - F + b, c); topo = sy - 9 * F + b; }
    else { ctx.fillStyle = "#0006"; ctx.fillRect(sx - 2 * c, sy - c * 0.3, 4 * c, c * 0.6); boneco(sx, sy, c); }
    naTela.filter(b => b.y > pos.y).forEach(b => desenharBicho(b, agora));
    etiqueta(sx, topo - 4, nome);
    if (cargo) etiqueta(sx, topo - 22, cargo);

    if (agora - guardado > 2000 && !barco) { localStorage.setItem("ilha_pos", JSON.stringify(pos)); guardado = agora; }
    requestAnimationFrame(quadro);
  }
  requestAnimationFrame(quadro);
})();
