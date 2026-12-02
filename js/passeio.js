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
  const chao = (x, y) => { x |= 0; y |= 0; if (x < 0 || y < 0 || x >= W || y >= H) return 0; return Math.round(px[(y * W + x) * 4] / 60); };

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
  let nome = "Visitante", cargo = "", profissao = "", profChave = "", minhaCasa = null, sb = null, eu = null, apelido = null, vinc = null;
  const porInsta = {}; dados.moradores.forEach(m => { if (m.insta) porInsta[m.insta.toLowerCase()] = m; });
  try {
    sb = window.supabase.createClient("https://jzejikkxjgrjzijqvycg.supabase.co", "sb_publishable_6tbWZtiXOW5ENWrURkn2WQ_40z2LzJ1",
      { auth: { flowType: "pkce", detectSessionInUrl: false, persistSession: true } });
    const s = (await sb.auth.getSession()).data.session;
    if (s) eu = s.user;
  } catch (e) { /* sem login: segue como visitante */ }

  const mostrar = id => ["b-entrar", "b-pedir", "b-pendente", "b-ok"].forEach(k => $(k).hidden = k !== id);
  async function atualizarConta() {
    nome = "Visitante"; cargo = ""; profissao = ""; profChave = ""; minhaCasa = null; apelido = null; vinc = null;
    if (eu) {
      const [p, v] = await Promise.all([sb.from("perfis").select("apelido").eq("id", eu.id).maybeSingle(),
        sb.from("vinculos").select("insta,codigo,status").eq("user_id", eu.id).maybeSingle()]);
      apelido = p.data && p.data.apelido; vinc = v.data;
      if (apelido) nome = apelido;
    }
    const mor = vinc && vinc.status === "aprovado" && porInsta[vinc.insta];
    if (mor) { nome = mor.nome; cargo = mor.cargo || mor.profissao || ""; profissao = mor.profissao || ""; profChave = mor.prof || "";
      if (mor.x != null) minhaCasa = { x: mor.x / ESC, y: mor.y / ESC }; }
    $("eu").textContent = mor ? "✅ " + nome : apelido ? "🚶 " + apelido : "🚶 Visitante";
    if (!eu || !apelido) mostrar("b-entrar");
    else if (mor) { mostrar("b-ok"); $("ok-insta").textContent = vinc.insta; }
    // pedido antigo "pendente" (sistema de código) vira pedido novo: ativa na hora
    else if (vinc && vinc.status === "pendente") { mostrar("b-pedir"); $("insta").value = vinc.insta; $("recusado").hidden = true; }
    else { mostrar("b-pedir"); $("recusado").hidden = !(vinc && vinc.status === "recusado"); }
  }
  await atualizarConta();
  if (eu && apelido && !(vinc && vinc.status === "aprovado") && !sessionStorage.getItem("ilha_ofereceu_boneco")) {
    sessionStorage.setItem("ilha_ofereceu_boneco", "1"); $("janela").hidden = false; }
  // demonstração para gravar tutoriais (só funciona no PC, em localhost)
  const demo = new URLSearchParams(location.search).get("demo");
  if (demo && ["localhost", "127.0.0.1"].includes(location.hostname)) {
    [nome, cargo = "", profissao = ""] = demo.split("|"); $("eu").textContent = "✅ " + nome; }
  $("meu").onclick = async () => { $("janela").hidden = false; await atualizarConta(); const t = meuTrabalho();
    $("ok-trab").textContent = t ? `${t.emoji} Seu trabalho: ${t.acao} (${t.nome}). Vá até lá e toque em Trabalhar: ${t.salario} 🪙 a cada 1 minuto.` : ""; lerMoedas(); };
  $("fechar").onclick = () => $("janela").hidden = true;
  $("pedir").onclick = async () => {
    let i = $("insta").value.trim().toLowerCase().replace(/\s/g, "");
    if (i && !i.startsWith("@")) i = "@" + i;
    $("erro-pedido").textContent = "";
    if (!porInsta[i]) return $("erro-pedido").textContent = "Não achei esse @ entre os moradores. Primeiro comente NOME + PROFISSÃO + BAIRRO num episódio e espere aparecer no mapa.";
    if (vinc) await sb.from("vinculos").delete().eq("user_id", eu.id);
    const { error } = await sb.from("vinculos").insert({ insta: i });
    if (error) { const m = String(error.message);
      return $("erro-pedido").textContent = m.includes("JA_TEM_DONO") ? "Esse boneco já está ligado a outra conta. Fale com a moderação."
        : m.includes("NAO_MORADOR") ? "Esse @ ainda não é morador. Comente NOME + PROFISSÃO + BAIRRO num episódio e espere aparecer no mapa."
        : "Não deu certo: " + m; }
    await atualizarConta(); if (typeof lerMoedas === "function") lerMoedas();
    if (vinc && vinc.status === "aprovado") { $("janela").hidden = true; avisar(`✅ Boneco ativado! Agora você é ${nome}. Vá trabalhar, pescar e ganhar moedas! 🪙`, 5000); }
  };
  $("cancelar").onclick = async () => { if (!confirm("Cancelar o pedido do boneco?")) return;
    await sb.from("vinculos").delete().eq("user_id", eu.id); atualizarConta(); };
  $("copiar").onclick = () => navigator.clipboard && navigator.clipboard.writeText($("codigo").textContent).then(() => $("copiar").textContent = "✔ copiado");

  // ---------- estado do jogador ----------
  const inicio = { x: 123, y: 132 };                 // saída da ponte, na ilha
  let pos = JSON.parse(localStorage.getItem("ilha_pos") || "null");
  let barco = false;
  if (!pos || ![1, 3].includes(chao(pos.x, pos.y))) pos = { ...inicio };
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
  function boneco(sx, sy, c, o) {    // sx, sy = pés na tela; o = estado de outro jogador (opcional)
    o = o || { v: vis, ol: olhando, b: barco, ps: passo, an: !!(dir.x || dir.y) };
    const p = (a, b, cor) => { ctx.fillStyle = cor; ctx.fillRect(sx + (a - 2.5) * c, sy + (b - 9) * c, c, c); };
    const pele = PELES[o.v.pele], cab = CABELOS[o.v.cabelo], roupa = ROUPAS[o.v.roupa], calca = "#28325a";
    for (let a = 1; a < 4; a++) { p(a, 0, cab); p(a, 1, pele); p(a, 2, pele); }
    p(o.ol > 0 ? 1 : 3, 1, cab);
    for (let a = 0; a < 5; a++) { p(a, 3, roupa); p(a, 4, roupa); }
    p(0, 5, pele); p(4, 5, pele); for (let a = 1; a < 4; a++) p(a, 5, roupa);
    if (o.b) return;
    p(1, 6, calca); p(2, 6, calca); p(3, 6, calca);
    const perna = (o.ps | 0) % 2;
    p(1, 7 + (perna ? 0 : 0), calca); p(3, 7, calca);
    p(perna ? 1 : 3, 8, "#1e1414"); p(perna ? 3 : 1, 8, (o.ps > 0 && o.an) ? calca : "#1e1414");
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

  // ---------- avisos rápidos na faixa de cima ----------
  function avisar(msg, ms = 3500) { $("info").textContent = msg; ultimaInfo = msg; infoAte = performance.now() + ms; }

  // ---------- moedas e peixes ----------
  let moedas = 0, online = false, peixes = +(localStorage.getItem("ilha_peixes") || 0);
  const fmt = v => Number(v).toLocaleString("pt-BR", { minimumFractionDigits: Number(v) % 1 ? 2 : 0, maximumFractionDigits: 2 });
  // fome e sede: caem com o tempo (fome -1 a cada 3 min, sede -1 a cada 2 min), igual ao banco
  let vit = null;   // { fome, sede, em }
  const vitAgora = () => { if (!vit) return null; const s = (Date.now() - vit.em) / 1000;
    return { fome: Math.max(0, vit.fome - Math.floor(s / 180)), sede: Math.max(0, vit.sede - Math.floor(s / 120)) }; };
  function vitDemoSalvar() { localStorage.setItem("ilha_vitais_demo", JSON.stringify(vit)); }
  let avisouFome = false;
  const hud = () => { const n = (typeof itens !== "undefined" ? itens : []).reduce((a, x) => a + x.qtd, 0);
    const v = vitAgora(), alerta = x => x < 20 ? "⚠️" : "";
    $("hud").textContent = (v ? `🍗 ${alerta(v.fome)}${v.fome} 💧 ${alerta(v.sede)}${v.sede} · ` : "")
      + (logado() || modoDemo() ? `🎒 ${n}` : `🐟 ${peixes}`) + (profissao || moedas ? ` · 🪙 ${fmt(moedas)}` : "")
      + (nOnline() ? ` · 👥 ${nOnline() + (souId() ? 1 : 0)} online` : "");
    if (v && (v.fome === 0 || v.sede === 0) && !avisouFome) { avisouFome = true;
      setTimeout(() => avisar(`${v.fome === 0 ? "🍗 Você está com fome" : "💧 Você está com sede"}! Passe na Padaria ou na Bella Pizza. Assim você trabalha pela metade do salário.`, 6000), 1500); }
    if (v && v.fome > 0 && v.sede > 0) avisouFome = false; };
  async function lerMoedas() {
    online = false;
    if (sb && eu && apelido) {
      const r = await sb.rpc("meus_vitais");
      if (!r.error) { online = true; moedas = Number(r.data.moedas || 0); vit = { fome: r.data.fome, sede: r.data.sede, em: Date.now() }; }
    } else if (modoDemo()) { moedas = +(localStorage.getItem("ilha_moedas_demo") || 0);
      vit = JSON.parse(localStorage.getItem("ilha_vitais_demo") || "null") || { fome: 100, sede: 100, em: Date.now() }; }
    hud();
  }

  // ---------- trabalho: cada profissão trabalha num lugar da ilha ----------
  const sem = t => t.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
  function meuTrabalho() {
    if (!profissao) return null;
    const P = dados.profissoes || [];
    const pr = P.find(x => x.chave === profChave) || P.find(x => x.padrao && new RegExp(x.padrao).test(sem(profissao)))
      || P.find(x => x.chave === "outros");
    if (!pr) return null;
    const base = { emoji: pr.emoji, acao: pr.acao, salario: pr.salario, profNome: pr.nome };
    if (pr.lugar !== "casa") { const ls = lugares.filter(l => l.nome.includes(pr.lugar)); if (ls.length) return { ...base, onde: ls, nome: ls[0].nome }; }
    if (minhaCasa) return { ...base, onde: [{ x0: minhaCasa.x - 7, y0: minhaCasa.y - 7, x1: minhaCasa.x + 7, y1: minhaCasa.y + 7 }], nome: "sua casa" };
    return null;
  }
  const dentro = ls => ls.some(l => pos.x >= l.x0 - 3 && pos.x <= l.x1 + 3 && pos.y >= l.y0 - 3 && pos.y <= l.y1 + 3);
  let trab = null, pagando = false;
  const MINUTO = 60000;
  const erroTrab = e => { const m = String(e.message || e);
    return m.includes("SEM_BONECO") ? "Só moradores com boneco aprovado trabalham." : m.includes("CEDO") ? "Ainda não deu 1 minuto."
      : m.includes("SEM_TURNO") ? "Toque em Trabalhar de novo." : m.includes("function") ? "O trabalho ainda não está ligado no servidor." : m; };
  $("trabalhar").onclick = async () => {
    if (trab) { trab = null; return avisar("Você parou de trabalhar. Até a próxima! 👋"); }
    const info = meuTrabalho(); if (!info || !dentro(info.onde)) return;
    if (online) { const { error } = await sb.rpc("comecar_trabalho"); if (error) return avisar("⚠️ " + erroTrab(error)); }
    trab = { t0: performance.now(), info }; alvo = null;
    avisar(`${info.emoji} Trabalhando! Salário de ${info.profNome}: ${info.salario} 🪙 a cada 1 minuto`);
  };
  async function pagar() {
    if (pagando || !trab) return; pagando = true;
    try {
      const antes = moedas;
      if (online) { const { data, error } = await sb.rpc("trabalhar");
        if (error) { trab = null; return avisar("⚠️ " + erroTrab(error)); }
        moedas = Number(data); }
      else { const v = vitAgora(), meia = v && (v.fome === 0 || v.sede === 0);
        moedas = Math.round((moedas + trab.info.salario / (meia ? 2 : 1)) * 100) / 100; localStorage.setItem("ilha_moedas_demo", moedas); }
      if (trab) { trab.t0 = performance.now(); hud(); const v2 = vitAgora(), meia2 = v2 && (v2.fome === 0 || v2.sede === 0);
        avisar(`${trab.info.emoji} +${fmt(moedas - antes)} 🪙 por 1 minuto ${trab.info.acao}!` + (meia2 ? " (metade: coma e beba algo!)" : "") + ` Você tem ${fmt(moedas)} 🪙`, 4500);
        if (/bichinhos/.test(trab.info.acao)) bichos.forEach(b => { if (Math.hypot(b.x - pos.x, b.y - pos.y) < 25) b.carinho = 1.6; }); }
    } finally { pagando = false; }
  }

  // ---------- pesca: na lagoa e na ponte ----------
  const PEIXES = { lagoa: ["Tilápia", "Traíra", "Carpa", "Lambari", "Bagre"], mar: ["Tainha", "Robalo", "Anchova", "Corvina", "Sardinha"],
    altomar: ["Atum", "Cavala", "Badejo", "Dourado", "Polvo"] };
  const RARO = { lagoa: "Tucunaré dourado ✨", mar: "Garoupa gigante ✨", altomar: "Marlim azul ✨" };
  const LIXO = { lagoa: "uma bota velha 👢", mar: "um chinelo perdido 🩴", altomar: "uma garrafa com bilhete 🍾" };
  const LIXO_ITEM = { lagoa: ["Bota velha", "👢"], mar: ["Chinelo perdido", "🩴"], altomar: ["Garrafa com bilhete", "🍾"] };
  // preço na Barraca do Peixe (igual ao banco): bem baixinho para não virar fábrica de moedas
  const precoPeixe = nome => /^(Tucunaré dourado|Garoupa gigante|Marlim azul)$/.test(nome) ? 0.5
    : [...PEIXES.lagoa, ...PEIXES.mar, ...PEIXES.altomar].includes(nome) ? 0.15 : 0;
  let pesca = null;
  function lugarPesca() {
    if (trab) return null;
    if (barco) return { tipo: pos.y < 124 ? "mar" : "altomar", bx: pos.x + 9 * olhando, by: pos.y + 1 };
    const tp = lugares.find(l => l.nome === "Trapiche");
    if (tp && pos.x >= tp.x0 - 1 && pos.x <= tp.x1 + 1 && pos.y >= tp.y0 - 3 && pos.y <= tp.y1 + 3)
      return { tipo: "altomar", bx: Math.min(W - 10, pos.x + 9), by: pos.y + 3 };
    if (chao(pos.x, pos.y) === 3) return { tipo: "mar", bx: pos.x + 8 * olhando, by: pos.y + 2 };
    // qualquer beira de água: lagoa (4), mar da praia e canal (2)
    for (let r = 2; r <= 8; r++) for (const [dx, dy] of [[r, 0], [-r, 0], [0, r], [0, -r]]) {
      const v = chao(pos.x + dx, pos.y + dy);
      if (v === 4 || v === 2) return { tipo: v === 4 ? "lagoa" : "mar",
        bx: pos.x + Math.sign(dx) * (r + 3), by: pos.y + Math.sign(dy) * (r + 3) + (dy ? 0 : 1) };
    }
    return null;
  }
  $("pescar").onclick = () => {
    const l = lugarPesca(); if (!l || pesca) return;
    if (l.bx !== pos.x) olhando = l.bx < pos.x ? -1 : 1; alvo = null;
    pesca = { ...l, t0: performance.now() };
    avisar(l.tipo === "altomar" ? "🎣 Pescando em alto mar! Mais chance de peixe raro ✨" : "🎣 Jogou a linha... espera o peixe morder!", 3000);
  };
  async function terminarPesca() {
    const p = pesca; pesca = null;
    if (p.req) {                                   // logado: o banco sorteia e guarda na mochila
      const { data, error } = await p.req;
      if (error) return avisar("⚠️ " + erroLoja(error), 4000);
      await lerMochila();
      const lixo = /Bota|Chinelo|Garrafa/.test(data.nome);
      return avisar(lixo ? `${data.emoji} Puxou: ${data.nome}! Foi para a mochila (dá para descartar) 😅`
        : `${data.emoji} Você pescou: ${data.nome}! Está na sua mochila 🎒`, 4500);
    }
    const alto = p.tipo === "altomar";            // bônus do alto mar: menos lixo e mais peixe raro
    const r = Math.random(), lixo = r < (alto ? 0.05 : 0.08), raro = !lixo && r < (alto ? 0.20 : 0.15);
    const nomeP = lixo ? LIXO[p.tipo] : raro ? RARO[p.tipo] : PEIXES[p.tipo][Math.random() * 5 | 0];
    const limpo = lixo ? LIXO_ITEM[p.tipo][0] : nomeP.replace(" ✨", "");
    if (modoDemo()) { try { demoDar(limpo, lixo ? LIXO_ITEM[p.tipo][1] : raro ? "🐠" : limpo === "Polvo" ? "🐙" : "🐟"); } catch (e) { return avisar("⚠️ " + erroLoja(e)); } await lerMochila(); }
    else if (!lixo) { peixes++; localStorage.setItem("ilha_peixes", peixes); hud(); }
    avisar(lixo ? `Puxou ${nomeP}! Não foi dessa vez 😅` : `🐟 Você pescou: ${nomeP}!` + (modoDemo() ? " Está na mochila 🎒" : " (entre no fórum para guardar na mochila)"), 4500);
  }
  function desenharPesca(sx, sy, c, agora) {
    const el = agora - pesca.t0, bx = (pesca.bx - camX) * F, by = (pesca.by - camY) * F;
    const mao = { x: sx + olhando * 3 * c, y: sy - 6 * c }, ponta = { x: mao.x + olhando * 4 * c, y: mao.y - 5 * c };
    ctx.strokeStyle = "#6e4a2a"; ctx.lineWidth = Math.max(2, c * 0.6);
    ctx.beginPath(); ctx.moveTo(mao.x, mao.y); ctx.lineTo(ponta.x, ponta.y); ctx.stroke();
    const fisgou = el > 3000, puxa = Math.min(1, Math.max(0, (el - 3000) / 700));
    const boia = { x: bx + (ponta.x - bx) * puxa,
      y: by + Math.sin(agora / (fisgou ? 60 : 300)) * c * (fisgou ? 1 : 0.4) + (ponta.y - by) * puxa };
    ctx.strokeStyle = "#eef0ff"; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(ponta.x, ponta.y); ctx.lineTo(boia.x, boia.y); ctx.stroke();
    if (!fisgou) { ctx.fillStyle = "#e04040"; ctx.fillRect(boia.x - c / 2, boia.y - c / 2, c, c * 0.5);
      ctx.fillStyle = "#fff"; ctx.fillRect(boia.x - c / 2, boia.y, c, c * 0.5); }
    else { ctx.font = `${Math.max(16, F * 3.5)}px sans-serif`; ctx.textAlign = "center"; ctx.fillText("🐟", boia.x, boia.y);
      ctx.fillStyle = "#ffcd50"; ctx.font = `bold ${Math.max(14, F * 3)}px monospace`; ctx.fillText("!", sx, sy - 14 * c); }
    if (el > 3000 && pesca.req === undefined) pesca.req = logado() ? sb.rpc("pescar", { p_local: pesca.tipo }) : null;
    if (el > 3800) terminarPesca();
  }

  // ---------- mochila e lojas (no servidor; em localhost com ?demo= guarda só no aparelho, para testes) ----------
  const logado = () => !!(sb && eu && apelido);
  const modoDemo = () => !!demo && ["localhost", "127.0.0.1"].includes(location.hostname);
  let itens = [], produtos = null;
  const demoMochila = () => JSON.parse(localStorage.getItem("ilha_mochila_demo") || "[]");
  const salvarDemo = l => localStorage.setItem("ilha_mochila_demo", JSON.stringify(l));
  function demoDar(item, emoji) { const l = demoMochila(), i = l.find(x => x.item === item);
    if (l.reduce((a, x) => a + x.qtd, 0) >= 60) throw new Error("MOCHILA_CHEIA");
    if (i) i.qtd++; else l.push({ item, emoji, qtd: 1 }); salvarDemo(l); }
  const erroLoja = e => { const m = String(e && e.message || e);
    return m.includes("SEM_MOEDAS") ? "Moedas insuficientes. Trabalhe mais um pouco! 💼" : m.includes("MOCHILA_CHEIA") ? "Sua mochila está cheia (60 itens). Descarte alguma coisa 🎒"
      : m.includes("ENTRE") ? "Entre no fórum primeiro." : m.includes("CEDO") ? "Calma, o peixe ainda não mordeu." : m.includes("function") || m.includes("relation") ? "A loja ainda não está ligada no servidor." : m; };
  async function lerMochila() {
    if (logado()) { const r = await sb.from("inventario").select("item,emoji,qtd").eq("user_id", eu.id).order("item"); itens = r.error ? [] : r.data; }
    else if (modoDemo()) itens = demoMochila();
    else itens = [];
    hud();
  }
  async function lerProdutos() {
    if (produtos) return produtos;
    let r = await sb.from("produtos").select("id,loja,nome,emoji,preco,fome,sede").order("ordem");
    if (r.error) r = await sb.from("produtos").select("id,loja,nome,emoji,preco").order("ordem");   // banco ainda sem fome/sede
    produtos = !r.error ? r.data : modoDemo() ? [        // só para testar no PC antes de rodar o SQL
      { id: "pao_frances", loja: "padaria", nome: "Pão francês", emoji: "🥖", preco: 2, fome: 10, sede: 0 },
      { id: "agua", loja: "padaria", nome: "Garrafa de água", emoji: "💧", preco: 2, fome: 0, sede: 25 },
      { id: "sonho", loja: "padaria", nome: "Sonho", emoji: "🍩", preco: 5, fome: 15, sede: 0 },
      { id: "fatia_pizza", loja: "pizzaria", nome: "Fatia de pizza", emoji: "🍕", preco: 6, fome: 20, sede: 0 },
      { id: "refri", loja: "pizzaria", nome: "Refrigerante", emoji: "🥤", preco: 4, fome: 0, sede: 25 },
      { id: "grande_calabresa", loja: "pizzaria", nome: "Pizza grande de calabresa", emoji: "🍕", preco: 40, fome: 80, sede: 0 }] : [];
    if (modoDemo() && !produtos.some(p => p.loja === "carros"))      // só para testar no PC
      produtos = produtos.concat([["bicicleta", "Bicicleta", "🚲", 60], ["moto", "Moto", "🛵", 200], ["fusca", "Fusca", "🚗", 400], ["esportivo", "Carro esportivo", "🏎️", 900]]
        .map(([id, nome, emoji, preco]) => ({ id, loja: "carros", nome, emoji, preco, fome: 0, sede: 0 })));
    return produtos;
  }
  const comidas = () => new Set((produtos || []).filter(p => p.fome === undefined || p.fome > 0 || p.sede > 0).filter(p => p.loja !== "carros").map(p => p.nome));
  const LOJAS = { padaria: { lugar: "Padaria", titulo: "🥖 Padaria da Ilha", botao: "🛒 Cardápio da Padaria" },
    pizzaria: { lugar: "Bella Pizza", titulo: "🍕 Bella Pizza do Júlio", botao: "🛒 Cardápio da Bella Pizza" },
    carros: { lugar: "Concessionária", titulo: "🚗 Concessionária da Ilha", botao: "🚗 Ver carros à venda" },
    livraria: { lugar: "Livraria Café da Bruna", titulo: "📚 Livraria Café da Bruna", botao: "📚 Entrar na livraria-café" },
    pub: { lugar: "Pub de Rock do Marcos", titulo: "🤘 Pub de Rock do Marcos", botao: "🤘 Entrar no pub de rock" } };
  const DONOS = { pizzaria: ["🍕", "o dono, o Júlio"], livraria: ["📚", "a dona, a Bruna"], pub: ["🤘", "o dono, o Marcos"] };
  function lojaAqui() {
    if (barco || pesca || trab) return null;
    for (const [id, L] of Object.entries(LOJAS)) { const ls = lugares.filter(l => l.nome === L.lugar); if (ls.length && dentro(ls)) return id; }
    return null;
  }
  const j2 = (titulo, rodape) => { $("j2-titulo").textContent = titulo; $("j2-erro").textContent = ""; $("j2-rodape").textContent = rodape || "";
    $("j2-moedas").textContent = (logado() || modoDemo()) ? `Você tem ${fmt(moedas)} 🪙 · mochila ${itens.reduce((a, x) => a + x.qtd, 0)}/60` : ""; $("janela2").hidden = false; };
  $("fechar2").onclick = () => $("janela2").hidden = true;
  let acaoEmAndamento = false, refazerJanela = null;
  function linha(rotulo, botoes) {
    const li = document.createElement("li"); const s = document.createElement("span"); s.textContent = rotulo; li.append(s);
    const d = document.createElement("div"); d.className = "bts";
    for (const [txt, fn] of botoes) { const b = document.createElement("button"); b.className = "bt mini-bt"; b.textContent = txt;
      b.onclick = async () => {
        if (acaoEmAndamento) return; acaoEmAndamento = true; b.disabled = true;
        try { await fn(); }
        catch (e) { const m = String(e && e.message || e);
          if (m.includes("SEM_ITEM")) { await lerMochila(); if (refazerJanela) await refazerJanela(); }   // já tinha sido feito
          else $("j2-erro").textContent = erroLoja(e); }
        finally { acaoEmAndamento = false; b.disabled = false; } }; d.append(b); }
    li.append(d); return li;
  }
  async function abrirMochila() {
    refazerJanela = abrirMochila;
    await lerProdutos(); await lerMochila();
    j2("🎒 Minha mochila", "Cabem até 60 itens. Peixes vêm da pesca; comidas, da Padaria e da Bella Pizza.");
    const ul = $("j2-lista"); ul.replaceChildren();
    if (!logado() && !modoDemo()) { ul.append(linha("Entre no fórum com o Google para ter sua mochila.", [["💬 Entrar", () => location.href = "forum.html"]])); return; }
    if (!itens.length) { ul.append(linha("Mochila vazia. Vá pescar ou passe na Padaria! 🎣🥖", [])); return; }
    const com = comidas();
    for (const it of itens) {
      const bt = [];
      if (com.has(it.item)) { const pr = produtos.find(x => x.nome === it.item), beber = pr && pr.sede > pr.fome;
        bt.push([beber ? "🥤 Beber" : "🍽️ Comer", () => comer(it, pr)]); }
      bt.push(["🗑️ Descartar", async () => { if (!confirm(`Descartar 1 ${it.item}?`)) return; await tirar(it.item); avisar(`🗑️ Você descartou: ${it.item}`); }]);
      ul.append(linha(`${it.emoji} ${it.item} ×${it.qtd}`, bt));
    }
  }
  async function comer(it, pr) {
    if (logado()) { const { data, error } = await sb.rpc("comer", { p_item: it.item }); if (error) throw error;
      vit = { fome: data.fome, sede: data.sede, em: Date.now() }; }
    else { const v = vitAgora() || { fome: 100, sede: 100 };
      vit = { fome: Math.min(100, v.fome + (pr.fome || 0)), sede: Math.min(100, v.sede + (pr.sede || 0)), em: Date.now() }; vitDemoSalvar();
      const l = demoMochila(), i = l.find(x => x.item === it.item); if (i && --i.qtd <= 0) l.splice(l.indexOf(i), 1); salvarDemo(l); }
    avisar(`${it.emoji} Que delícia! ${it.item} · 🍗 ${vit.fome} 💧 ${vit.sede}`, 4000);
    await abrirMochila();
  }
  async function tirar(item) {
    if (logado()) { const { error } = await sb.rpc("descartar", { p_item: item, p_qtd: 1 }); if (error) throw error; }
    else { const l = demoMochila(), i = l.find(x => x.item === item); if (i && --i.qtd <= 0) l.splice(l.indexOf(i), 1); salvarDemo(l); }
    await abrirMochila();
  }
  async function abrirLoja(id) {
    refazerJanela = () => abrirLoja(id);
    const ps = (await lerProdutos()).filter(p => p.loja === id); await lerMochila();
    j2(LOJAS[id].titulo, "Cada profissão ganha um salário por minuto de trabalho. O que você compra vai para a mochila 🎒");
    if (sb) sb.from("donos_loja").select("pct_dono,pct_moderador,aluguel_dia").eq("loja", id).maybeSingle().then(r => {
      if (r.data) $("j2-rodape").textContent = `${(DONOS[id] || ["🛒", "o dono"])[0]} ${Math.round(r.data.pct_dono * 100)}% de cada venda vai para ${(DONOS[id] || ["🛒", "o dono"])[1]} (que paga ${fmt(r.data.aluguel_dia)} 🪙 de aluguel por dia), e ${Math.round(r.data.pct_moderador * 100)}% para a moderação. O que você compra vai para a mochila 🎒`; });
    const ul = $("j2-lista"); ul.replaceChildren();
    if (!ps.length) { ul.append(linha("A loja abre em breve!", [])); return; }
    for (const p of ps) ul.append(linha(`${p.emoji} ${p.nome} · ${p.preco} 🪙` + (p.fome ? ` · 🍗+${p.fome}` : "") + (p.sede ? ` · 💧+${p.sede}` : "")
        + (VEIC[p.nome] ? ` · ${VEIC[p.nome].toFixed(1).replace(".", ",")}x mais rápido` : ""), [["Comprar", async () => {
      if (logado()) { const { data, error } = await sb.rpc("comprar", { p_id: p.id }); if (error) throw error; moedas = Number(data); }
      else if (modoDemo()) { if (moedas < p.preco) throw new Error("SEM_MOEDAS"); demoDar(p.nome, p.emoji); moedas -= p.preco; localStorage.setItem("ilha_moedas_demo", moedas); }
      else throw new Error("ENTRE");
      avisar(`🛍️ Você comprou: ${p.emoji} ${p.nome}! Está na sua mochila 🎒`); await abrirLoja(id); }]]));
  }
  function naBarraca() { if (barco || pesca || trab) return false; const ls = lugares.filter(l => l.nome === "Barraca do Peixe");
    return ls.some(l => pos.x >= l.x0 - 7 && pos.x <= l.x1 + 7 && pos.y >= l.y0 - 7 && pos.y <= l.y1 + 7); }
  async function abrirBarraca() {
    refazerJanela = abrirBarraca;
    await lerMochila();
    j2("🐟 Barraca do Peixe", "A barraca paga 0,15 🪙 por peixe e 0,50 🪙 pelos raros ✨. Bota, chinelo e garrafa ela não compra 😅");
    const ul = $("j2-lista"); ul.replaceChildren();
    if (!logado() && !modoDemo()) { ul.append(linha("Entre no fórum com o Google para vender seus peixes.", [["💬 Entrar", () => location.href = "forum.html"]])); return; }
    const venda = itens.filter(it => precoPeixe(it.item) > 0);
    if (!venda.length) { ul.append(linha("Você não tem peixe na mochila. Vá pescar! 🎣", [])); return; }
    const total = venda.reduce((a, it) => a + precoPeixe(it.item) * it.qtd, 0), qtdT = venda.reduce((a, it) => a + it.qtd, 0);
    if (venda.length > 1) ul.append(linha(`🧺 Todos os peixes (${qtdT})`, [[`Vender tudo por ${fmt(total)}`, async () => {
      for (const it of venda) {
        if (logado()) { const { data, error } = await sb.rpc("vender_peixe", { p_item: it.item }); if (error && !String(error.message).includes("SEM_ITEM")) throw error; if (data !== null && data !== undefined) moedas = Number(data); }
        else { salvarDemo(demoMochila().filter(x => x.item !== it.item)); moedas = Math.round((moedas + precoPeixe(it.item) * it.qtd) * 100) / 100; localStorage.setItem("ilha_moedas_demo", moedas); }
      }
      avisar(`🧺 Vendeu ${qtdT} peixes por ${fmt(total)} 🪙! Você tem ${fmt(moedas)} 🪙`, 4000); await abrirBarraca(); }]]));
    for (const it of venda) { const pr = precoPeixe(it.item);
      ul.append(linha(`${it.emoji} ${it.item} ×${it.qtd} · ${fmt(pr)} 🪙 cada`, [[`Vender por ${fmt(pr * it.qtd)}`, async () => {
        if (logado()) { const { data, error } = await sb.rpc("vender_peixe", { p_item: it.item }); if (error) throw error; moedas = Number(data); }
        else { const l = demoMochila().filter(x => x.item !== it.item); salvarDemo(l); moedas = Math.round((moedas + pr * it.qtd) * 100) / 100; localStorage.setItem("ilha_moedas_demo", moedas); }
        avisar(`🐟 Vendeu ${it.qtd} ${it.item} por ${fmt(pr * it.qtd)} 🪙! Você tem ${fmt(moedas)} 🪙`, 4000); await abrirBarraca(); }]])); }
  }
  $("vender").onclick = () => { if (naBarraca()) abrirBarraca(); };
  $("b-mochila").onclick = abrirMochila;
  $("loja").onclick = () => { const id = lojaAqui(); if (id) abrirLoja(id); };

  // ---------- outros moradores online (Supabase Realtime, canal de broadcast) ----------
  // Para gastar poucas mensagens: cada um avisa só quando muda de direção/destino (e um "estou aqui" de vez em quando);
  // a tela de quem assiste completa o movimento sozinha.
  const TESTE = modoDemo();
  const EMOS = ["👋", "😂", "❤️", "🎣", "🍕", "😎"];
  const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
  const outros = new Map(), nomesOn = {};
  let banidos = new Set(), canal = null, conectado = false, ultimoEnvio = 0, ultimoEstado = "", forcar = false, meuEmo = null;
  const souId = () => (eu && apelido) ? eu.id
    : TESTE ? (sessionStorage.getItem("ilha_teste_id") || (sessionStorage.setItem("ilha_teste_id", "teste-" + Math.random().toString(36).slice(2, 8)), sessionStorage.getItem("ilha_teste_id"))) : null;
  async function resolverNome(id, m) {
    if (id in nomesOn) return;
    nomesOn[id] = null;                                          // buscando
    if (TESTE && id.startsWith("teste-")) { nomesOn[id] = { nome: String(m.n || "Teste").slice(0, 20), cargo: String(m.c || "").slice(0, 30) }; return; }
    const [p, v] = await Promise.all([sb.from("perfis").select("apelido").eq("id", id).maybeSingle(),
      sb.from("vinculos").select("insta").eq("user_id", id).eq("status", "aprovado").maybeSingle()]);
    if (!p.data) { nomesOn[id] = false; return; }                // não é do fórum: não aparece
    const mor = v.data && porInsta[v.data.insta];
    nomesOn[id] = mor ? { nome: mor.nome, cargo: mor.cargo || mor.profissao || "" } : { nome: p.data.apelido, cargo: "" };
  }
  function receber(m) {
    if (!m || typeof m.id !== "string" || !(TESTE ? m.id.startsWith("teste-") || UUID.test(m.id) : UUID.test(m.id))) return;
    if (m.id === souId() || banidos.has(m.id)) return;
    const num = (v, a, b) => typeof v === "number" && isFinite(v) && v >= a && v <= b;
    if (!num(m.x, 0, W) || !num(m.y, 0, H)) return;
    resolverNome(m.id, m);
    const o = outros.get(m.id) || { rx: m.x, ry: m.y, passo: 0 };
    const agoraR = performance.now(), eraP = !!o.p;
    if (!eraP && m.p) o.pIni = agoraR;
    if (eraP && !m.p) o.pegouEm = agoraR;               // terminou de pescar: mostra o peixe pulando
    o.bx = num(m.bx, 0, W) ? m.bx : null; o.by = num(m.by, 0, H) ? m.by : null;
    Object.assign(o, { id: m.id, x: m.x, y: m.y, vx: num(m.vx, -1, 1) ? m.vx : 0, vy: num(m.vy, -1, 1) ? m.vy : 0,
      ax: num(m.ax, 0, W) ? m.ax : null, ay: num(m.ay, 0, H) ? m.ay : null, b: !!m.b, p: !!m.p,
      t: typeof m.t === "string" ? m.t.slice(0, 4) : "", ol: m.ol === -1 ? -1 : 1,
      ve: typeof m.ve === "string" && ["🚲", "🛵", "🚗", "🏎️"].includes(m.ve) ? m.ve : "", vm: num(m.vm, 1, 2.5) ? m.vm : 1,
      v: Array.isArray(m.v) ? { pele: (m.v[0] | 0) % PELES.length, cabelo: (m.v[1] | 0) % CABELOS.length, roupa: (m.v[2] | 0) % ROUPAS.length } : { pele: 0, cabelo: 0, roupa: 1 },
      ts: performance.now() });
    outros.set(m.id, o);
  }
  if (sb) {
    sb.rpc("ids_banidos").then(r => { if (!r.error && Array.isArray(r.data)) banidos = new Set(r.data.map(x => x.ids_banidos || x)); });
    canal = sb.channel(TESTE ? "ilha-passeio-teste" : "ilha-passeio", { config: { broadcast: { self: false } } });
    canal.on("broadcast", { event: "pos" }, ({ payload }) => receber(payload))
      .on("broadcast", { event: "emo" }, ({ payload: m }) => { const o = m && outros.get(m.id);
        if (o && EMOS.includes(m.e)) { o.emo = m.e; o.emoAte = performance.now() + 3500; } })
      .on("broadcast", { event: "fruta" }, ({ payload: m }) => aoReceberFruta(m))
      .on("broadcast", { event: "pombo" }, ({ payload: m }) => aoReceberPombo(m))
      .on("broadcast", { event: "casa" }, () => setTimeout(() => lerCasas(), 800))
      .on("broadcast", { event: "sai" }, ({ payload: m }) => { if (m && typeof m.id === "string") outros.delete(m.id); })
      .on("broadcast", { event: "oi" }, () => { forcar = true; })      // alguém chegou: todo mundo se apresenta
      .subscribe(st => { if (st === "SUBSCRIBED") { conectado = true; forcar = true; canal.send({ type: "broadcast", event: "oi", payload: {} }); } });
    addEventListener("pagehide", () => { const id = souId(); if (conectado && id) canal.send({ type: "broadcast", event: "sai", payload: { id } }); });
  }
  function enviarPosicao(agora) {
    const id = souId(); if (!canal || !conectado || !id) return;
    const andando = !!(dir.x || dir.y);
    const est = [Math.round(dir.x * 4), Math.round(dir.y * 4), alvo ? Math.round(alvo.x) + "," + Math.round(alvo.y) : "",
      barco, !!pesca, trab ? trab.info.emoji : "", vis.pele, vis.cabelo, vis.roupa, nome, cargo, dirigindo].join("|");
    if (agora - ultimoEnvio < 300) return;                                    // no máximo ~3 por segundo
    if (!forcar && est === ultimoEstado && agora - ultimoEnvio < (andando ? 3000 : 20000)) return;
    forcar = false; ultimoEstado = est; ultimoEnvio = agora;
    const r1 = v => Math.round(v * 10) / 10, r2 = v => Math.round(v * 100) / 100;
    const m = { id, x: r1(pos.x), y: r1(pos.y), vx: r2(dir.x), vy: r2(dir.y), ax: alvo ? r1(alvo.x) : null, ay: alvo ? r1(alvo.y) : null,
      b: barco ? 1 : 0, p: pesca ? 1 : 0, t: trab ? trab.info.emoji : "", v: [vis.pele, vis.cabelo, vis.roupa], ol: olhando };
    if (pesca) { m.bx = r1(pesca.bx); m.by = r1(pesca.by); }
    const vm = dirigindo ? meuVeiculo() : null; if (vm) { m.ve = vm.emoji; m.vm = VEIC[vm.item]; }
    if (TESTE) { m.n = nome; m.c = cargo; }
    canal.send({ type: "broadcast", event: "pos", payload: m });
  }
  function moverOutros(dt, agora) {
    for (const [id, o] of outros) {
      if (agora - o.ts > 30000) { outros.delete(id); continue; }
      let vx = o.vx, vy = o.vy;
      if (o.ax !== null) { const dx = o.ax - o.x, dy = o.ay - o.y, d = Math.hypot(dx, dy); if (d < 1) { o.ax = null; vx = vy = 0; } else { vx = dx / d; vy = dy / d; } }
      else if (agora - o.ts > 4000) vx = vy = 0;                             // sem notícia: para
      if (o.p) vx = vy = 0;
      const ok2 = v => o.b ? (v === 2 || v === 3) : (v === 1 || v === 3);
      const pode = (x, y) => ok2(chao(x - 1, y)) && ok2(chao(x + 1, y)) && ok2(chao(x, y - 1));
      if (vx || vy) { const vo = VEL * (o.ve ? o.vm || 1 : 1), nx = o.x + vx * vo * dt, ny = o.y + vy * vo * dt;
        if (pode(nx, ny)) { o.x = nx; o.y = ny; } else if (vx && pode(nx, o.y)) o.x = nx; else if (vy && pode(o.x, ny)) o.y = ny; else o.ax = null;
        if (vx) o.ol = vx > 0 ? 1 : -1; o.passo += dt * 7; } else o.passo = 0;
      const k = Math.min(1, dt * 8); o.rx += (o.x - o.rx) * k; o.ry += (o.y - o.ry) * k;
      if (Math.hypot(o.x - o.rx, o.y - o.ry) > 30) { o.rx = o.x; o.ry = o.y; }
    }
  }
  function desenharOutros(agora, c, filtro) {
    for (const o of outros.values()) {
      const nm = nomesOn[o.id]; if (!nm || !filtro(o)) continue;
      if (Math.abs(o.rx - pos.x) > tela.width / F || Math.abs(o.ry - pos.y) > tela.height / F) continue;
      const sx = Math.round((o.rx - camX) * F), sy = Math.round((o.ry - camY) * F);
      const est = { v: o.v, ol: o.ol, b: o.b, ps: o.passo, an: o.passo > 0 };
      let topo = sy - 9 * c;
      if (o.b) { const b = desenharBarco(sx, sy, agora / 1000 + 1.3); boneco(sx - 1.5 * F, sy - F + b, c, est); topo = sy - 9 * F + b; }
      else { ctx.fillStyle = "#0006"; ctx.fillRect(sx - 2 * c, sy - c * 0.3, 4 * c, c * 0.6); boneco(sx, sy, c, est);
        if (o.ve) { ctx.font = `${Math.max(18, F * 4.5)}px sans-serif`; ctx.textAlign = "center"; ctx.fillText(o.ve, sx, sy + c * 1.5); } }
      const hx = o.b ? Math.round(sx - 1.5 * F) : sx, hy = o.b ? sy - F : sy;
      if (o.p && o.bx !== null) desenharPescaOutro(o, hx, hy, c, agora);
      if (o.pegouEm && agora - o.pegouEm < 900) { const t = (agora - o.pegouEm) / 900;
        ctx.font = `${Math.max(16, F * 3.5)}px sans-serif`; ctx.textAlign = "center";
        ctx.fillText("🐟", hx + o.ol * (1 - t) * F * 6, hy - 9 * c - Math.sin(t * Math.PI) * F * 6); }
      const icone = o.emo && agora < o.emoAte ? o.emo : o.t;
      if (icone) { ctx.font = `${Math.max(16, F * 3.5)}px sans-serif`; ctx.textAlign = "center";
        ctx.fillText(icone, sx, topo - 26 - (nm.cargo ? 18 : 0) - Math.abs(Math.sin(agora / 250)) * F * 1.5); }
      etiqueta(sx, topo - 4, nm.nome);
      if (nm.cargo) etiqueta(sx, topo - 22, nm.cargo);
    }
  }
  function desenharPescaOutro(o, sx, sy, c, agora) {
    const el = agora - (o.pIni || agora), ol = o.ol || 1;
    const mao = { x: sx + ol * 3 * c, y: sy - 6 * c }, ponta = { x: mao.x + ol * 4 * c, y: mao.y - 5 * c };
    ctx.strokeStyle = "#6e4a2a"; ctx.lineWidth = Math.max(2, c * 0.6);
    ctx.beginPath(); ctx.moveTo(mao.x, mao.y); ctx.lineTo(ponta.x, ponta.y); ctx.stroke();
    const fisgou = el > 3000, bx = (o.bx - camX) * F, by = (o.by - camY) * F + Math.sin(agora / (fisgou ? 60 : 300)) * c * (fisgou ? 1 : 0.4);
    ctx.strokeStyle = "#eef0ff"; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(ponta.x, ponta.y); ctx.lineTo(bx, by); ctx.stroke();
    ctx.fillStyle = "#e04040"; ctx.fillRect(bx - c / 2, by - c / 2, c, c * 0.5);
    ctx.fillStyle = "#fff"; ctx.fillRect(bx - c / 2, by, c, c * 0.5);
    if (fisgou) { ctx.fillStyle = "#ffcd50"; ctx.font = `bold ${Math.max(14, F * 3)}px monospace`; ctx.textAlign = "center"; ctx.fillText("!", sx, sy - 14 * c); }
  }
  const nOnline = () => [...outros.values()].filter(o => nomesOn[o.id]).length;
  // emojis prontos (sem chat aberto)
  EMOS.forEach(e => { const b = document.createElement("button"); b.className = "bt emo"; b.textContent = e;
    b.onclick = () => { const id = souId(), agora = performance.now(); if (!id || (meuEmo && agora - meuEmo.t < 2000)) return;
      meuEmo = { e, t: agora }; if (conectado) canal.send({ type: "broadcast", event: "emo", payload: { id, e } }); };
    $("emos").appendChild(b); });
  lerProdutos().then(lerMochila); lerMoedas();

  // ---------- árvores frutíferas: o banco controla (a fruta colhida some para todos e volta em 30-40 min) ----------
  const ARV = dados.arvores || [];
  let frutasN = {};
  const FRUTA_COR = { Manga: "#f0a030", Banana: "#f4dc40", Laranja: "#ff8c28", Abacate: "#6aa84a" };
  async function lerFrutas() {
    if (sb) { const r = await sb.rpc("frutas_agora");
      if (!r.error && Array.isArray(r.data)) { const n = {}; r.data.forEach(x => n[x.id] = x.frutas); frutasN = n; return; } }
    if (modoDemo()) { const d = JSON.parse(localStorage.getItem("ilha_frutas_demo") || "{}"), n = {};
      ARV.forEach(a => { const e = d[a.id]; n[a.id] = !e ? 3 : (e.n === 0 && Date.now() >= e.volta ? 3 : e.n); }); frutasN = n; }
  }
  function aoReceberFruta(m) { if (m && typeof m.id === "string" && ARV.some(a => a.id === m.id) && Number.isInteger(m.n) && m.n >= 0 && m.n <= 3) frutasN[m.id] = m.n; }
  lerFrutas(); setInterval(lerFrutas, 60000);
  function arvorePerto() {
    if (barco || pesca || trab) return null;
    let m = null, dm = 8;
    for (const a of ARV) { const d = Math.hypot(a.x - pos.x, a.y - pos.y); if (d < dm) { dm = d; m = a; } }
    return m;
  }
  $("colher").onclick = async () => {
    const a = arvorePerto(); if (!a) return;
    if (!(frutasN[a.id] > 0)) return avisar("🌱 Essa árvore está sem frutas. Ela volta a dar fruta em 30 a 40 minutos!", 4000);
    let resta;
    try {
      if (logado()) { const { data, error } = await sb.rpc("colher", { p_arvore: a.id }); if (error) throw error; resta = data.frutas; }
      else if (modoDemo()) { demoDar(a.fruta, a.emoji); resta = frutasN[a.id] - 1;
        const d = JSON.parse(localStorage.getItem("ilha_frutas_demo") || "{}");
        d[a.id] = { n: resta, volta: resta === 0 ? Date.now() + (30 + Math.random() * 10) * 60000 : 0 }; localStorage.setItem("ilha_frutas_demo", JSON.stringify(d)); }
      else return avisar("Entre no fórum com o Google para colher frutas 🍃", 4000);
    } catch (e) { const m = String(e.message || e); if (m.includes("SEM_FRUTA")) { frutasN[a.id] = 0; }
      return avisar("⚠️ " + (m.includes("SEM_FRUTA") ? "Alguém colheu antes! Essa árvore está sem frutas agora 🌱" : erroLoja(e)), 4000); }
    frutasN[a.id] = resta; await lerMochila();
    if (conectado) canal.send({ type: "broadcast", event: "fruta", payload: { id: a.id, n: resta } });
    avisar(`${a.emoji} Você colheu: ${a.fruta}! Está na mochila 🎒` + (resta ? ` (restam ${resta} nessa árvore)` : " Era a última, a árvore volta em 30-40 min 🌱"), 4500);
  };
  function desenharFrutas() {
    const c = Math.max(2, Math.round(F * 0.7));
    for (const a of ARV) {
      const n = frutasN[a.id] || 0; if (!n) continue;
      const sx = (a.x - camX) * F, sy = (a.y - camY) * F;
      if (sx < -20 || sy < -20 || sx > tela.width + 20 || sy > tela.height + 20) continue;
      ctx.fillStyle = FRUTA_COR[a.fruta] || "#e04040";
      [[-2, -2], [2, -1], [0, 2]].slice(0, n).forEach(([dx, dy]) => ctx.fillRect(sx + dx * F - c / 2, sy + dy * F - c / 2, c, c));
    }
  }

  // ---------- pombos da Praça: capturar e entregar na Prefeitura (limpeza da cidade) ----------
  const POMBOS = (dados.pombos || []).map((p, k) => ({ ...p, fase: k * 1.7 }));
  let pombosLivres = {};
  async function lerPombos() {
    if (sb) { const r = await sb.rpc("pombos_agora");
      if (!r.error && Array.isArray(r.data)) { const n = {}; r.data.forEach(x => n[x.id] = x.livre); pombosLivres = n; return; } }
    if (modoDemo()) { const d = JSON.parse(localStorage.getItem("ilha_pombos_demo") || "{}"), n = {};
      POMBOS.forEach(p => n[p.id] = !(d[p.id] && Date.now() < d[p.id])); pombosLivres = n; }
  }
  function aoReceberPombo(m) { if (m && typeof m.id === "string" && POMBOS.some(p => p.id === m.id)) pombosLivres[m.id] = false; }
  lerPombos(); setInterval(lerPombos, 45000);
  const posPombo = (p, agora) => ({ x: p.x + Math.sin(agora / 1300 + p.fase) * 2.5, y: p.y + Math.cos(agora / 1700 + p.fase) * 1.5 });
  function pomboPerto() {
    if (barco || pesca || trab) return null;
    const agora = performance.now(); let m = null, dm = 7;
    for (const p of POMBOS) { if (!pombosLivres[p.id]) continue; const q = posPombo(p, agora), d = Math.hypot(q.x - pos.x, q.y - pos.y); if (d < dm) { dm = d; m = p; } }
    return m;
  }
  const qtdPombos = () => (itens.find(x => x.item === "Pombo") || { qtd: 0 }).qtd;
  function naPrefeitura() { if (barco || pesca || trab) return false; const ls = lugares.filter(l => l.nome.includes("Prefeitura")); return ls.length && dentro(ls); }
  $("pombo").onclick = async () => {
    const p = pomboPerto(); if (!p || acaoEmAndamento) return; acaoEmAndamento = true;
    try {
      if (logado()) { const { error } = await sb.rpc("capturar_pombo", { p_id: p.id }); if (error) throw error; }
      else if (modoDemo()) { demoDar("Pombo", "🐦"); const d = JSON.parse(localStorage.getItem("ilha_pombos_demo") || "{}");
        d[p.id] = Date.now() + (10 + Math.random() * 5) * 60000; localStorage.setItem("ilha_pombos_demo", JSON.stringify(d)); }
      else return avisar("Entre no fórum com o Google para ajudar na limpeza da cidade 🐦", 4000);
      pombosLivres[p.id] = false; await lerMochila();
      if (conectado) canal.send({ type: "broadcast", event: "pombo", payload: { id: p.id } });
      avisar(`🐦 Pombo capturado! Leve até a Prefeitura para receber pela limpeza da cidade (${qtdPombos()} na mochila)`, 4500);
    } catch (e) { const m = String(e.message || e);
      if (m.includes("SEM_POMBO")) { pombosLivres[p.id] = false; avisar("🐦 Alguém capturou esse pombo antes de você!", 3500); }
      else avisar("⚠️ " + erroLoja(e), 4000);
    } finally { acaoEmAndamento = false; }
  };
  $("entregar").onclick = async () => {
    if (!naPrefeitura() || acaoEmAndamento) return; const q = qtdPombos(); if (!q) return; acaoEmAndamento = true;
    try {
      let ganho;
      if (logado()) { const { data, error } = await sb.rpc("entregar_pombos"); if (error) throw error; ganho = Number(data.ganho); moedas = Number(data.moedas); }
      else { const pr = /pombo/i.test(profissao) ? 0.4 : 0.2; ganho = q * pr; salvarDemo(demoMochila().filter(x => x.item !== "Pombo"));
        moedas = Math.round((moedas + ganho) * 100) / 100; localStorage.setItem("ilha_moedas_demo", moedas); }
      await lerMochila();
      avisar(`🏛️ A Prefeitura agradece a limpeza! ${q} pombo${q > 1 ? "s" : ""} = +${fmt(ganho)} 🪙 · Você tem ${fmt(moedas)} 🪙`, 5000);
    } catch (e) { if (!String(e.message || e).includes("SEM_ITEM")) avisar("⚠️ " + erroLoja(e), 4000); await lerMochila(); }
    finally { acaoEmAndamento = false; }
  };
  function desenharPombos(agora) {
    const c = Math.max(2, Math.round(F * 0.45));
    for (const p of POMBOS) {
      if (!pombosLivres[p.id]) continue;
      const q = posPombo(p, agora), sx = (q.x - camX) * F, sy = (q.y - camY) * F;
      if (sx < -20 || sy < -20 || sx > tela.width + 20 || sy > tela.height + 20) continue;
      const pulo = Math.abs(Math.sin(agora / 180 + p.fase)) * c * 0.8, lado = Math.cos(agora / 1300 + p.fase) > 0 ? 1 : -1;
      const px = (a, b, cor) => { ctx.fillStyle = cor; ctx.fillRect(sx + (lado > 0 ? a : 3 - a) * c - 2 * c, sy - pulo + b * c - 3 * c, c, c); };
      px(3, 0, "#8a8a98"); px(4, 0, "#e0a040");                        // cabeça e bico
      px(0, 1, "#8a8a98"); px(1, 1, "#a0a0b0"); px(2, 1, "#a0a0b0"); px(3, 1, "#7a9a8a");
      px(1, 2, "#8a8a98"); px(2, 2, "#8a8a98");
    }
  }

  // ---------- veículos (comprados na Concessionária): andam mais rápido ----------
  const VEIC = { "Bicicleta": 1.3, "Moto": 1.6, "Fusca": 1.8, "Carro esportivo": 2.2 };
  let dirigindo = false;
  const meuVeiculo = () => { let m = null; for (const it of itens) if (VEIC[it.item] && (!m || VEIC[it.item] > VEIC[m.item])) m = it; return m; };
  $("dirigir").onclick = () => { const v = meuVeiculo(); if (!v) return; dirigindo = !dirigindo;
    avisar(dirigindo ? `${v.emoji} Bora de ${v.item}! ${VEIC[v.item].toFixed(1).replace(".", ",")}x mais rápido` : "🚶 Andando a pé", 3000); forcar = true; };
  const velAgora = () => { const v = dirigindo && !barco ? meuVeiculo() : null; return v ? VEL * VEIC[v.item] : VEL; };

  // ---------- Lixão: reciclar o lixo da pesca ----------
  const LIXOS = ["Bota velha", "Chinelo perdido", "Garrafa com bilhete"];
  const qtdLixo = () => itens.filter(x => LIXOS.includes(x.item)).reduce((a, x) => a + x.qtd, 0);
  function noLixao() { if (barco || pesca || trab) return false; const ls = lugares.filter(l => l.nome === "Lixão"); return ls.length && dentro(ls); }
  $("reciclar").onclick = async () => {
    if (!noLixao() || acaoEmAndamento) return; const q = qtdLixo(); if (!q) return; acaoEmAndamento = true;
    try { let ganho;
      if (logado()) { const { data, error } = await sb.rpc("reciclar"); if (error) throw error; ganho = Number(data.ganho); moedas = Number(data.moedas); }
      else { ganho = q * 0.1; salvarDemo(demoMochila().filter(x => !LIXOS.includes(x.item))); moedas = Math.round((moedas + ganho) * 100) / 100; localStorage.setItem("ilha_moedas_demo", moedas); }
      await lerMochila(); avisar(`♻️ Reciclou ${q} ${q > 1 ? "itens" : "item"} de lixo: +${fmt(ganho)} 🪙. A ilha agradece!`, 4500);
    } catch (e) { if (!String(e.message || e).includes("SEM_ITEM")) avisar("⚠️ " + erroLoja(e), 4000); await lerMochila(); }
    finally { acaoEmAndamento = false; }
  };

  // ---------- entrar só com o @ (login anônimo do Supabase + boneco na hora) ----------
  $("entrar-rapido").onclick = async () => {
    let i = $("insta-rapido").value.trim().toLowerCase().replace(/\s/g, "");
    if (i && !i.startsWith("@")) i = "@" + i;
    const erro = t => { $("erro-rapido").textContent = t; $("entrar-rapido").disabled = false; };
    $("erro-rapido").textContent = "";
    if (!porInsta[i]) return erro("Não achei esse @ entre os moradores. Comente NOME + PROFISSÃO + BAIRRO num episódio do @ilhapixel e espere aparecer no mapa.");
    if (!sb) return erro("Sem conexão com a ilha agora. Tente de novo em instantes.");
    $("entrar-rapido").disabled = true;
    try {
      if (!eu) { const { data, error } = await sb.auth.signInAnonymously(); if (error) throw error; eu = data.user; }
      const p = await sb.from("perfis").select("apelido").eq("id", eu.id).maybeSingle();
      if (!p.data) {
        const nomeM = porInsta[i].nome.slice(0, 20);
        let r = await sb.from("perfis").insert({ id: eu.id, apelido: nomeM });
        if (r.error && /duplicate|unique/i.test(r.error.message))
          r = await sb.from("perfis").insert({ id: eu.id, apelido: (porInsta[i].nome.slice(0, 11) + " " + i.slice(1, 9)).slice(0, 20) });
        if (r.error) throw r.error;
      }
      const v = await sb.from("vinculos").select("status").eq("user_id", eu.id).maybeSingle();
      if (v.data && v.data.status !== "aprovado") await sb.from("vinculos").delete().eq("user_id", eu.id);
      if (!(v.data && v.data.status === "aprovado")) { const { error } = await sb.from("vinculos").insert({ insta: i }); if (error) throw error; }
      await atualizarConta(); lerMoedas(); lerMochila(); lerCasas(); forcar = true;
      $("janela").hidden = true; $("entrar-rapido").disabled = false;
      avisar(`✅ Bem-vindo, ${nome}! Seu boneco já está ativo: trabalhe, pesque e ganhe moedas 🪙`, 5000);
    } catch (e) { const m = String(e && e.message || e);
      erro(/anonymous/i.test(m) ? "A entrada rápida ainda está sendo ligada. Por enquanto, entre pelo fórum com o Google."
        : m.includes("JA_TEM_DONO") ? "Esse @ já está ligado a outra pessoa. Se é você, fale com a moderação no grupo do WhatsApp."
        : m.includes("NAO_MORADOR") ? "Esse @ ainda não é morador da ilha."
        : m.includes("PALAVRAO") ? "Não deu para criar o seu nome. Fale com a moderação."
        : "Não deu certo: " + m); }
  };

  // ---------- casa que melhora com moedas: casa → sobrado (150) → prédio (500) ----------
  let niveis = {};
  const CUSTO_CASA = { 1: 150, 2: 500 }, NOME_NIVEL = { 1: "casa", 2: "sobrado", 3: "prédio" };
  async function lerCasas() {
    if (!sb) return;
    const r = await sb.from("casas").select("insta,nivel");
    if (!r.error) { const n = {}; r.data.forEach(c => n[c.insta.toLowerCase()] = c.nivel); niveis = n; }
    if (modoDemo()) { const d = JSON.parse(localStorage.getItem("ilha_casa_demo") || "null"); if (d) niveis["@demo"] = d; }
    const qs2 = new URLSearchParams(location.search);       // teste no PC: ?demo=...&casa=@insta&nivel=3
    if (modoDemo() && qs2.get("casa")) qs2.get("casa").split(",").forEach(c => niveis[c.toLowerCase()] = +qs2.get("nivel") || 2);
  }
  lerCasas(); setInterval(lerCasas, 90000);
  const meuInsta = () => vinc && vinc.status === "aprovado" ? vinc.insta.toLowerCase() : modoDemo() ? "@demo" : null;
  const nivelMeu = () => niveis[meuInsta()] || 1;
  function pertoDeCasa() {
    if (!minhaCasa && !modoDemo()) return false; if (barco || pesca || trab) return false;
    const c = minhaCasa || { x: pos.x, y: pos.y };
    return Math.hypot(c.x - pos.x, c.y - pos.y) < 12;
  }
  $("casa").onclick = async () => {
    const n = nivelMeu(); if (n >= 3 || acaoEmAndamento) return;
    const custo = CUSTO_CASA[n];
    if (!confirm(`Transformar sua ${NOME_NIVEL[n]} em ${NOME_NIVEL[n + 1]} por ${custo} 🪙?`)) return;
    acaoEmAndamento = true;
    try {
      if (logado()) { const { data, error } = await sb.rpc("melhorar_casa"); if (error) throw error; moedas = Number(data.moedas); niveis[meuInsta()] = data.nivel; }
      else { if (moedas < custo) throw new Error("SEM_MOEDAS"); moedas -= custo; localStorage.setItem("ilha_moedas_demo", moedas); niveis["@demo"] = n + 1; localStorage.setItem("ilha_casa_demo", n + 1); }
      hud(); avisar(`🏗️ Parabéns! Sua ${NOME_NIVEL[n]} virou ${NOME_NIVEL[n + 1]}! Todo mundo vê no mapa 🏠✨`, 5000);
      if (conectado) canal.send({ type: "broadcast", event: "casa", payload: {} });
    } catch (e) { avisar("⚠️ " + erroLoja(e), 4000); } finally { acaoEmAndamento = false; }
  };
  function desenharCasas() {
    for (const m of casas) {
      const nv = niveis[(m.insta || "").toLowerCase()] || 1; if (nv < 2) continue;
      const x = m.bx - 4, y = m.by - 3, sx = (x - camX) * F, sy = (y - camY) * F;
      if (sx < -60 || sy < -90 || sx > tela.width + 20 || sy > tela.height + 20) continue;
      const r = (a, b, w, h, cor) => { ctx.fillStyle = cor; ctx.fillRect(sx + a * F, sy + b * F, w * F, h * F); };
      if (nv === 2) {        // sobrado: dois andares, telhado vermelho
        r(-1, -6, 10, 14, "#f0e0c0"); r(-1, -8, 10, 3, "#c0503c"); r(-1, -6, 10, 1, "#963a2c");
        for (const [a, b] of [[1, -4], [5, -4], [1, 1], [5, 1]]) r(a, b, 2, 2, "#ffe080");
        r(3, 4, 2, 4, "#6e4a2a");
      } else {               // prédio: torre com janelas
        r(-1, -16, 10, 24, "#8a94a8"); r(-1, -17, 10, 2, "#5a6478");
        for (let b = -14; b < 5; b += 3) for (const a of [1, 4, 7]) r(a - 0.5, b, 1.5, 1.5, (a + b) % 2 ? "#ffe080" : "#a8d0f0");
        r(3, 5, 3, 3, "#3a3f4c");
      }
    }
  }

  // ---------- ranking da semana ----------
  async function abrirRanking() {
    let d = null;
    if (sb) { const r = await sb.rpc("ranking_semana"); if (!r.error) d = r.data; }
    j2("🏆 Ranking da semana", "Só aparece quem tem boneco ativo. Pesca e trabalho zeram toda segunda-feira. No vídeo de cada semana mostramos os campeões!");
    const ul = $("j2-lista"); ul.replaceChildren();
    if (!d) { ul.append(linha("O ranking abre em breve!", [])); return; }
    const nomeDe = i => (porInsta[(i || "").toLowerCase()] || {}).nome || i;
    const med = k => ["🥇", "🥈", "🥉", "4º", "5º"][k];
    for (const [tit, lista, fmtV] of [["💰 Mais ricos", d.ricos, x => `${fmt(x.moedas)} 🪙`], ["🎣 Maiores pescadores", d.pescadores, x => `${x.peixes} peixes`],
                                      ["💼 Mais trabalhadores", d.trabalhadores, x => `${x.minutos} min`]]) {
      ul.append(linha(tit, []));
      if (!lista.length) ul.append(linha("   ninguém ainda: seja o primeiro!", []));
      lista.forEach((x, k) => ul.append(linha(`${med(k)} ${nomeDe(x.insta)} · ${fmtV(x)}`, [])));
    }
  }
  $("b-ranking").onclick = abrirRanking;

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
    if (pesca) { vx = vy = 0; alvo = null; }
    if (trab && (vx || vy)) { trab = null; avisar("Você saiu do trabalho. 👋"); }
    if (trab && performance.now() - trab.t0 >= MINUTO) pagar();
    const m = Math.hypot(vx, vy); if (m > 1) { vx /= m; vy /= m; }
    dir = { x: vx, y: vy };
    if (vx || vy) {
      const vv = velAgora(), nx = pos.x + vx * vv * dt, ny = pos.y + vy * vv * dt;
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
    $("acao").hidden = !destinoAcao || !!pesca;
    if (destinoAcao) $("acao").textContent = barco ? "🏝️ Descer em terra" : "⛵ Entrar no barquinho";
    moverBichos(dt); moverOutros(dt, agora); enviarPosicao(agora);
    pertoBicho = null; let dB = Infinity;
    if (!barco) for (const b of bichos) { const d = Math.hypot(b.x - pos.x, b.y - pos.y);
      if (d < (b.agua ? 22 : 12) && d < dB) { dB = d; pertoBicho = b; } }
    $("carinho").hidden = !pertoBicho || !!pesca || !!trab;
    $("pescar").hidden = !!pesca || !lugarPesca();
    const lj = lojaAqui(); $("loja").hidden = !lj;
    $("vender").hidden = !naBarraca();
    $("reciclar").hidden = !(noLixao() && qtdLixo() > 0);
    if (!$("reciclar").hidden) $("reciclar").textContent = `♻️ Reciclar ${qtdLixo()} lixo${qtdLixo() > 1 ? "s" : ""}`;
    const pc = pertoDeCasa() && (logado() && vinc && vinc.status === "aprovado" || modoDemo()) && nivelMeu() < 3;
    $("casa").hidden = !pc;
    if (pc) $("casa").textContent = `🏗️ Virar ${NOME_NIVEL[nivelMeu() + 1]} (${CUSTO_CASA[nivelMeu()]} 🪙)`;
    const mv = meuVeiculo(); if (!mv) dirigindo = false;
    $("dirigir").hidden = !mv || barco || !!pesca || !!trab;
    if (mv) $("dirigir").textContent = dirigindo ? "🚶 Andar a pé" : `${mv.emoji} Ir de ${mv.item}`;
    $("pombo").hidden = !pomboPerto();
    $("entregar").hidden = !(naPrefeitura() && qtdPombos() > 0);
    if (!$("entregar").hidden) $("entregar").textContent = `🏛️ Entregar ${qtdPombos()} pombo${qtdPombos() > 1 ? "s" : ""} na Prefeitura`;
    const arv = arvorePerto(); $("colher").hidden = !arv;
    if (arv) $("colher").textContent = frutasN[arv.id] > 0 ? `${arv.emoji} Colher ${arv.fruta.toLowerCase()} (${frutasN[arv.id]})` : "🌱 Árvore sem frutas";
    if (Math.floor(agora / 1000) !== Math.floor((agora - 17) / 1000)) hud();
    if (lj) $("loja").textContent = LOJAS[lj].botao;
    const infoT = !barco && !pesca ? meuTrabalho() : null;
    $("trabalhar").hidden = !(trab || (infoT && dentro(infoT.onde)));
    if (trab) { const seg = Math.max(0, Math.ceil((MINUTO - (performance.now() - trab.t0)) / 1000));
      $("trabalhar").textContent = `⏹ Parar · +${trab.info.salario} 🪙 em ${seg}s`; }
    else if (infoT) $("trabalhar").textContent = `${infoT.emoji} Trabalhar: ${infoT.acao} (${infoT.salario} 🪙/min)`;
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
    desenharCasas(); desenharFrutas(); desenharPombos(agora);
    desenharOutros(agora, c, () => true);
    let topo = sy - 9 * c;
    if (barco) { const b = desenharBarco(sx, sy, agora / 1000); boneco(sx - 1.5 * F, sy - F + b, c); topo = sy - 9 * F + b; }
    else { ctx.fillStyle = "#0006"; ctx.fillRect(sx - 2 * c, sy - c * 0.3, 4 * c, c * 0.6); boneco(sx, sy, c);
      const mv2 = dirigindo ? meuVeiculo() : null;
      if (mv2) { ctx.font = `${Math.max(18, F * 4.5)}px sans-serif`; ctx.textAlign = "center"; ctx.fillText(mv2.emoji, sx, sy + c * 1.5); } }
    naTela.filter(b => b.y > pos.y).forEach(b => desenharBicho(b, agora));
    if (pesca) barco ? desenharPesca(Math.round(sx - 1.5 * F), sy - F, c, agora) : desenharPesca(sx, sy, c, agora);
    if (trab) { ctx.font = `${Math.max(16, F * 3.5)}px sans-serif`; ctx.textAlign = "center";
      ctx.fillText(trab.info.emoji, sx, topo - 26 - Math.abs(Math.sin(agora / 250)) * F * 2 - (cargo ? 18 : 0)); }
    if (meuEmo && agora - meuEmo.t < 3500) { ctx.font = `${Math.max(16, F * 3.5)}px sans-serif`; ctx.textAlign = "center";
      ctx.fillText(meuEmo.e, sx, topo - 26 - (cargo ? 18 : 0) - (trab ? 24 : 0) - Math.abs(Math.sin(agora / 250)) * F * 1.5); }
    etiqueta(sx, topo - 4, nome);
    if (cargo) etiqueta(sx, topo - 22, cargo);
    $("emos").hidden = !souId();

    if (agora - guardado > 2000 && !barco) { localStorage.setItem("ilha_pos", JSON.stringify(pos)); guardado = agora; }
    requestAnimationFrame(quadro);
  }
  requestAnimationFrame(quadro);
})();
