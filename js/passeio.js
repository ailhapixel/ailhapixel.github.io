"use strict";
if (window.top !== window.self) window.top.location = window.self.location.href;
// Passeio pela ilha: o boneco anda pelas ruas, calçadas e praia; na praia dá para pegar o barquinho.
(async function () {
  const ESC = 3;                       // mapa.png tem 3 pixels por pixel do mundo
  const PORTA = 6.5;                   // casa: o botão de entrar/melhorar só aparece colado na porta (a calçada da frente fica a ~6 do centro)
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
  window.__chao = (x, y) => chao(x, y);
  let neveMontes = [], neveCarroOK = false, avisoAtolou = 0;      // ❄️ montes de neve (neve.sql); altura 3 atola carro e moto
  let meuXP = { xp: 0, nivel: 1, camp: { cap: 1, c: {} }, passaporte: null };   // ⭐ nível e 🛂 campanha (passaporte.sql)
  const meuNivelTxt = () => meuXP.nivel > 1 ? " ⭐" + meuXP.nivel : "";
  let trav = null;                                                  // ⛴️ travessia em andamento (Terra Nova)
  let patins = false, gelV = { x: 0, y: 0 }, rastro = [];             // ⛸️ patinando no lago congelado
  const LAGO = { x0: 13, y0: 369, x1: 62, y1: 420 };
  const lagoCongelado = () => { const d = new Date(), m = d.getMonth() + 1, dia = d.getDate(); return (m === 12 && dia >= 10) || (m === 1 && dia <= 6) || /neve=|gelo=1/.test(location.search); };
  const naLagoaRet = (x, y) => x >= LAGO.x0 && x <= LAGO.x1 && y >= LAGO.y0 && y <= LAGO.y1;
  const gelo = (x, y) => naLagoaRet(x, y) && chao(x, y) >= 2;
  let tratorAte = 0;                                              // 🚜 trator limpa-neve alugado até (Date.now())
  function atolou(x, y) { if (!neveCarroOK || !dirigindo || barco || tratorAte > Date.now()) return false;
    for (const m of neveMontes) if (m.altura >= 3 && Math.abs(m.x - x) < 3 && Math.abs(m.y - y) < 3) { const t = performance.now();
      if (t > avisoAtolou) { avisoAtolou = t + 4000; avisar("🚗❄️ Atolou na neve! Desça do carro e limpe a rua com a pá.", 3500); } return true; }
    return false; }
  const MISTERIO = { x: 91.5, y: 394.5, rx: 21.5, rz: 22.5, h: 26 };        // ❓ caixa misteriosa no Parque da Lagoa (entre o lago e o Hospital; surpresa do usuário)
  const BLOQ = [[70, 372, 113, 417]]; let bloq3d = null;                  // bloq3d: mapa dos objetos sólidos do 3D (só vale no modo 3D)                                   // terrenos com prédio só no desenho (Estádio e Shopping prontos): ninguém atravessa, nem de carro
  const chao = (x, y) => { x |= 0; y |= 0; if (x < 0 || y < 0 || x >= W || y >= H) return 0;
    for (const r of BLOQ) if (x >= r[0] && x <= r[2] && y >= r[1] && y <= r[3]) return 0;
    if (bloq3d && bloq3d[y * W + x]) return 0;                    // no 3D: carros, mesas, bancas e cercas dos prédios novos são sólidos
    if (bloq3d && livre3d && livre3d[y * W + x]) return 1;        // no 3D: a faixa do lote fora da cerca vira corredor (11/12)
    return Math.round(px[(y * W + x) * 4] / 60); };

  // ---------- visual do boneco (fica guardado no aparelho) ----------
  const PELES = ["#f0c8a0", "#d2a078", "#aa7850", "#785037"], CABELOS = ["#281e14", "#5a3c1e", "#c8aa5a", "#141414", "#8c3c1e"];
  const ROUPAS = ["#dc5046", "#468cdc", "#f0c846", "#5abe6e", "#c86ec8", "#f0f0f0", "#ff8c28", "#2a2a3a"];
  let vis = JSON.parse(localStorage.getItem("ilha_visual") || "null") || { pele: 0, cabelo: 0, roupa: 1 };
  const salvarVis = () => localStorage.setItem("ilha_visual", JSON.stringify(vis));
  { const lb = document.querySelector(".cores .fraco");      // cores de roupa ficam recolhidas: toca em 👕 para abrir
    if (lb) { lb.textContent = "👕 roupa"; lb.className = "bt rotulo-roupa"; lb.onclick = () => document.querySelector(".cores").classList.toggle("aberta"); } }
  ROUPAS.forEach((c, k) => { const b = document.createElement("button"); b.className = "c"; b.style.background = c;
    b.onclick = () => { vis.roupa = k; salvarVis(); }; $("cores").appendChild(b); });
  if ($("guarda")) $("guarda").onclick = () => abrirGuardaRoupa();
  $("visual").onclick = () => { vis.pele = (vis.pele + 1 + (Math.random() * 3 | 0)) % PELES.length;
    vis.cabelo = (vis.cabelo + 1 + (Math.random() * 4 | 0)) % CABELOS.length; salvarVis(); };

  // ---------- nome: apelido do fórum ou, com boneco aprovado, o nome do morador ----------
  let profChave2 = "", profissao2 = "";
  let meuBairro = "";
  let nome = "Visitante", cargo = "", profissao = "", profChave = "", minhaCasa = null, sb = null, eu = null, apelido = null, vinc = null;
  // moradores que se cadastraram sozinhos (cadastro.sql): ganham o próximo terreno vago do bairro, até entrarem no moradores.json
  try {
    const r = await fetch("https://jzejikkxjgrjzijqvycg.supabase.co/rest/v1/rpc/moradores_novos_lista", { method: "POST",
      headers: { apikey: "sb_publishable_6tbWZtiXOW5ENWrURkn2WQ_40z2LzJ1", "Content-Type": "application/json" }, body: "{}", cache: "no-store" });
    const lst = r.ok ? await r.json() : [], ja = new Set(dados.moradores.map(m => (m.insta || "").toLowerCase()));
    if (Array.isArray(lst)) for (const n of lst) { if (!n || typeof n.insta !== "string" || ja.has(n.insta.toLowerCase())) continue;
      const v = ((dados.vagas || {})[n.bairro] || [])[n.vaga];
      dados.moradores.push({ nome: String(n.nome || "").slice(0, 20), profissao: String(n.profissao || "").slice(0, 40), bairro: n.bairro, insta: n.insta.toLowerCase(),
        cargo: "", prof: n.prof, novo: true, profissao2: n.profissao2 ? String(n.profissao2).slice(0, 40) : "", prof2: n.prof2 || "", x: v ? v[0] : null, y: v ? v[1] : null }); }
    dados.moradores_total = dados.moradores.length;
  } catch (e) { }
  const porInsta = {}; dados.moradores.forEach(m => { if (m.insta) porInsta[m.insta.toLowerCase()] = m; });
  try {
    sb = window.supabase.createClient("https://jzejikkxjgrjzijqvycg.supabase.co", "sb_publishable_6tbWZtiXOW5ENWrURkn2WQ_40z2LzJ1",
      { auth: { flowType: "pkce", detectSessionInUrl: false, persistSession: true } });
    window.__sb = sb;
    const s = (await sb.auth.getSession()).data.session;
    if (s) eu = s.user;
  } catch (e) { /* sem login: segue como visitante */ }

  const mostrar = id => ["b-entrar", "b-pedir", "b-pendente", "b-ok"].forEach(k => $(k).hidden = k !== id);
  async function atualizarConta() {
    nome = "Visitante"; cargo = ""; profissao = ""; profChave = ""; profChave2 = ""; profissao2 = ""; minhaCasa = null; apelido = null; vinc = null;
    if (eu) {
      const [p, v] = await Promise.all([sb.from("perfis").select("apelido").eq("id", eu.id).maybeSingle(),
        sb.from("vinculos").select("insta,codigo,status").eq("user_id", eu.id).maybeSingle()]);
      apelido = p.data && p.data.apelido; vinc = v.data;
      if (apelido) nome = apelido;
    }
    const mor = vinc && vinc.status === "aprovado" && porInsta[vinc.insta];
    if (mor) { nome = mor.nome; cargo = mor.cargo || mor.profissao || ""; profissao = mor.profissao || ""; profChave = mor.prof || ""; profChave2 = mor.prof2 || ""; profissao2 = mor.profissao2 || ""; meuBairro = mor.bairro || "";
      if (mor.x != null) minhaCasa = { x: mor.x / ESC, y: mor.y / ESC }; }
    $("eu").textContent = mor ? "✅ " + nome : apelido ? "🚶 " + apelido : "🚶 Visitante";
    if (!eu || !apelido) mostrar("b-entrar");
    else if (mor) { mostrar("b-ok"); $("ok-insta").textContent = vinc.insta; await mostrarSenha(); }
    // pedido antigo "pendente" (sistema de código) vira pedido novo: ativa na hora
    else if (vinc && vinc.status === "pendente") { mostrar("b-pedir"); $("insta").value = vinc.insta; $("recusado").hidden = true; }
    else { mostrar("b-pedir"); $("recusado").hidden = !(vinc && vinc.status === "recusado"); }
  }
  // ---------- 🔑 senha do boneco: com @ + senha, entra em qualquer celular/navegador e o boneco vem junto ----------
  let temSenha = null;
  async function mostrarSenha() {
    if (!sb || !eu) return;
    try { const r = await sb.rpc("tenho_senha"); temSenha = r.error ? null : !!r.data; } catch (e) { temSenha = null; }
    const box = $("senha-box"); box.hidden = temSenha === null; box.classList.toggle("ok", !!temSenha);
    $("senha-txt").innerHTML = temSenha ? "✅ Seu boneco tem senha. Em outro celular ou navegador, entre com o seu @ e a senha. Quer trocar? Digite uma nova:"
      : "⚠️ <b>Crie uma senha</b> para não perder o seu boneco! Com o @ e a senha você entra de <b>qualquer celular ou navegador</b> (Instagram, Chrome, Safari...) e tudo vem junto: moedas, casa e mochila.";
    $("salvar-senha").textContent = temSenha ? "🔑 TROCAR SENHA" : "🔑 CRIAR MINHA SENHA";
  }
  const msgSenha = (m, r) => m.includes("SENHA_ERRADA") ? `Senha errada.${r !== undefined ? ` Mais ${r} tentativa${r === 1 ? "" : "s"} antes de bloquear por 15 minutos.` : ""}`
    : m.includes("BLOQUEADO") ? "Muitas senhas erradas: " + m.split("BLOQUEADO:")[1].trim()
    : m.includes("SEM_SENHA") ? "Esse @ ainda não tem senha."
    : m.includes("JA_TEM") ? "Este navegador já está com outro boneco." : m.includes("CURTA") ? "A senha precisa ter pelo menos 4 letras ou números."
    : /function|schema cache/.test(m) ? "O login com senha está sendo ligado. Tente daqui a pouco!" : "Não deu certo: " + m;
  async function entrarComSenha(i, senha) {               // devolve true (entrou), "LIVRE" (ativar normal) ou lança erro com a mensagem
    const { data, error } = await sb.rpc("entrar_com_senha", { p_insta: i, p_senha: senha });
    const amigo = t => Object.assign(new Error(t), { amigavel: true });
    if (error) { if (String(error.message).includes("LIVRE")) return "LIVRE"; throw amigo(msgSenha(String(error.message))); }
    if (data && data.erro) throw amigo(msgSenha(data.erro, data.restam));
    setTimeout(() => avisarTroca(i), 1500);
    return true;
  }
  // entrou aqui com @ + senha: avisa os outros aparelhos. Ninguém confia no aviso: cada um só confere no servidor
  // se o boneco ainda é dele (conferirDono) e confere de novo quem é cada boneco na tela.
  function avisarTroca(ins) { try { if (canal && conectado) canal.send({ type: "broadcast", event: "trocou", payload: { id: souId(), ins: String(ins || "").toLowerCase().slice(0, 40) } }); } catch (e) { } }
  $("salvar-senha").onclick = async () => {
    const v = $("nova-senha").value; $("erro-senha").textContent = "";
    if (v.length < 4) return $("erro-senha").textContent = "A senha precisa ter pelo menos 4 letras ou números.";
    $("salvar-senha").disabled = true;
    try { const { error } = await sb.rpc("definir_senha", { p_senha: v }); if (error) throw new Error(msgSenha(String(error.message)));
      $("nova-senha").value = ""; await mostrarSenha(); avisar("🔑 Senha salva! Agora você entra de qualquer celular com o seu @ e essa senha.", 5000);
    } catch (e) { $("erro-senha").textContent = e.message; }
    finally { $("salvar-senha").disabled = false; }
  };
  await atualizarConta();
  if (eu && vinc && vinc.status === "aprovado" && temSenha === false && !sessionStorage.getItem("ilha_lembrou_senha")) {
    sessionStorage.setItem("ilha_lembrou_senha", "1"); setTimeout(() => { $("janela").hidden = false; }, 1500); }
  if (eu && apelido && !(vinc && vinc.status === "aprovado") && !sessionStorage.getItem("ilha_ofereceu_boneco")) {
    sessionStorage.setItem("ilha_ofereceu_boneco", "1"); $("janela").hidden = false; }
  // demonstração para gravar tutoriais (só funciona no PC, em localhost)
  const demo = new URLSearchParams(location.search).get("demo");
  if (demo && ["localhost", "127.0.0.1"].includes(location.hostname)) {
    [nome, cargo = "", profissao = ""] = demo.split("|"); $("eu").textContent = "✅ " + nome;
    profChave2 = new URLSearchParams(location.search).get("prof2") || ""; window.__lug = () => lugares.filter(l => margemLugar(l)).map(l => l.nome).join(" | "); window.__mt = (x, y) => { if (x != null) pos = { x, y }; const t = meuTrabalho(); return [t && t.profNome, t && t.nome, !!(t && t.p2), t && dentro(t.onde), pos, t && t.onde]; }; }
  // o boneco foi aberto em OUTRO celular/navegador (login com senha): este aqui vira visitante na hora (antes ficavam 2 bonecos iguais)
  let conferindo = false;
  async function conferirDono() {
    if (conferindo || !sb || !eu || !(vinc && vinc.status === "aprovado")) return;
    conferindo = true;
    try {
      const { data, error } = await sb.from("vinculos").select("insta,status").eq("user_id", eu.id).maybeSingle();
      if (error || (data && data.status === "aprovado")) return;
      if (typeof encerrarTrab === "function") encerrarTrab();
      const idVelho = souId(); try { if (canal && conectado && idVelho) canal.send({ type: "broadcast", event: "sai", payload: { id: idVelho } }); } catch (e) { }
      if (eu.is_anonymous) { try { await sb.auth.signOut({ scope: "local" }); } catch (e) { } eu = null; }   // conta só do passeio: sai de vez
      await atualizarConta(); if (typeof lerMoedas === "function") lerMoedas(); forcar = true;
      avisar("📱 Você entrou com o seu @ em outro aparelho, então este aqui saiu da conta. Para jogar aqui de novo, toque em 🔗 e entre com o seu @ e a senha.", 12000);
    } finally { conferindo = false; }
  }
  setInterval(conferirDono, 20000);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) conferirDono(); });
  $("meu").onclick = async () => { $("janela").hidden = false; await atualizarConta(); const t = meuTrabalho(), ts = profChave2 ? meusTrabalhos() : [];
    $("ok-trab").textContent = ts.length > 1 ? "Seus trabalhos: " + ts.map(x => `${x.emoji} ${x.profNome} em ${x.nome} (${x.salario} 🪙/min)`).join(" e ") + ". Vá até um deles e toque em Trabalhar."
      : t ? `${t.emoji} Seu trabalho: ${t.acao} (${t.nome}). Vá até lá e toque em Trabalhar: ${t.salario} 🪙 a cada 1 minuto.` : ""; lerMoedas(); };
  $("fechar").onclick = () => $("janela").hidden = true;
  $("pedir").onclick = async () => {
    let i = $("insta").value.trim().toLowerCase().replace(/\s/g, "");
    if (i && !i.startsWith("@")) i = "@" + i;
    $("erro-pedido").textContent = ""; esconderRecuperar();
    if (!porInsta[i]) { abrirCadastro(i); return $("cad-erro").textContent = "Esse @ ainda não mora na ilha: cadastre-se aqui e ganhe sua casa na hora!"; }
    const senhaP = $("senha-pedir").value;
    if (senhaP) { try { const ok = await entrarComSenha(i, senhaP);
        if (ok === true) { $("senha-pedir").value = ""; await atualizarConta(); lerMoedas(); lerMochila(); lerCasas(); forcar = true; $("janela").hidden = true;
          return avisar(`✅ Bem-vindo de volta, ${nome}! Seu boneco veio com tudo para este navegador 🔑`, 5000); }
      } catch (e) { if (/ainda não tem senha/.test(e.message)) { botaoRecuperar("erro-pedido", i); return $("erro-pedido").textContent = "Esse @ ainda não tem senha. Se o boneco é seu, toque em \"É meu!\": ele vem pra cá e a senha que você digitou vira a sua senha."; }
        return $("erro-pedido").textContent = e.message; } }
    if (vinc) await sb.from("vinculos").delete().eq("user_id", eu.id);
    const { error } = await sb.from("vinculos").insert({ insta: i });
    if (error) { const m = String(error.message);
      if (m.includes("JA_TEM_DONO")) botaoRecuperar("erro-pedido", i);
      return $("erro-pedido").textContent = m.includes("JA_TEM_DONO") ? "Esse boneco está em outro navegador. Se é seu: já tem senha? Digite no campo 🔑 e toque de novo. Ainda não tem? Digite uma senha NOVA no campo 🔑 e toque em \"É meu!\" aqui embaixo."
        : m.includes("NAO_MORADOR") ? "Esse @ ainda não é morador. Comente NOME + PROFISSÃO + BAIRRO num episódio e espere aparecer no mapa."
        : "Não deu certo: " + m; }
    await atualizarConta(); if (typeof lerMoedas === "function") lerMoedas();
    if (vinc && vinc.status === "aprovado") { if (temSenha) $("janela").hidden = true; avisar(`✅ Boneco ativado! Agora você é ${nome}.${temSenha ? "" : " Crie a sua senha aqui embaixo para entrar de qualquer celular 🔑"}`, 5000); }
  };
  // ---------- 🏠 CADASTRO SOZINHO: quem ainda não mora na ilha vira morador na hora (cadastro.sql) ----------
  function abrirCadastro(insta) {
    ["b-entrar", "b-pedir", "b-pendente", "b-ok"].forEach(k => $(k).hidden = true); $("b-cadastro").hidden = false; $("cad-erro").textContent = "";
    if (insta) $("cad-insta").value = insta;
    const lista = (dados.profissoes || []).filter(p => !NAO_ESCOLHE.includes(p.chave)).sort((x, y) => x.nome.localeCompare(y.nome, "pt"));
    const opcoes = vazio => [["", vazio], ...lista.map(p => [p.chave, `${p.emoji} ${p.nome} · ${p.salario} 🪙/min`])].map(([v, n]) => { const o = document.createElement("option"); o.value = v; o.textContent = n; return o; });
    $("cad-prof").replaceChildren(...opcoes("escolha a sua profissão"));
    $("cad-prof2").replaceChildren(...opcoes("2ª profissão (opcional)"));
    const usados = {}; dados.moradores.forEach(m => { if (m.novo) usados[m.bairro] = (usados[m.bairro] || 0) + 1; });
    const NOMES = { CENTRO: "Centro", CONTINENTE: "Continente", LAGOA: "Lagoa", PRAIA: "Praia", SUL: "Sul da Ilha" };
    $("cad-bairro").replaceChildren(...[["", "escolha o seu bairro"], ...Object.keys(NOMES).map(b => [b, NOMES[b]])].map(([b, n]) => {
      const o = document.createElement("option"); o.value = b; const livres = b ? ((dados.vagas || {})[b] || []).length - (usados[b] || 0) : 1;
      o.textContent = b ? `${n} · ${livres > 0 ? livres + " terreno" + (livres > 1 ? "s" : "") + " livre" + (livres > 1 ? "s" : "") : "lotado"}` : n; o.disabled = b && livres <= 0; return o; }));
  }
  const NAO_ESCOLHE = ["outros", "moderador", "rico", "novo", "gerente_pub"];       // cargos especiais não aparecem na lista
  $("cad-prof").onchange = () => { if ($("cad-prof2").value === $("cad-prof").value) $("cad-prof2").value = ""; };
  $("cad-prof2").onchange = () => { if ($("cad-prof2").value === $("cad-prof").value) { $("cad-prof2").value = ""; $("cad-erro").textContent = "Escolha uma 2ª profissão diferente da 1ª."; } else $("cad-erro").textContent = ""; };
  $("abrir-cadastro").onclick = () => abrirCadastro($("insta-rapido").value.trim());
  $("cad-voltar").onclick = e => { e.preventDefault(); $("b-cadastro").hidden = true; atualizarConta(); };
  const chaveDaProfissao = t => { const P = dados.profissoes || [], s2 = sem(t);
    const pr = P.find(x => sem(x.nome) === s2) || P.find(x => x.padrao && new RegExp(x.padrao).test(s2)); return pr ? pr.chave : "outros"; };
  $("cad-enviar").onclick = async () => {
    const erro = t => { $("cad-erro").textContent = t; $("cad-enviar").disabled = false; };
    let i = $("cad-insta").value.trim().toLowerCase().replace(/\s/g, ""); if (i && !i.startsWith("@")) i = "@" + i;
    const P = dados.profissoes || [], k1 = $("cad-prof").value, k2 = $("cad-prof2").value !== k1 ? $("cad-prof2").value : "";
    const p1 = P.find(x => x.chave === k1), p2 = k2 && P.find(x => x.chave === k2);
    const nm = $("cad-nome").value.trim(), pr = p1 ? p1.nome : "", b = $("cad-bairro").value, senha = $("cad-senha").value;
    if (!/^@[a-z0-9._]{1,30}$/.test(i)) return erro("Digite o seu @ do Instagram certinho (ex.: @maria.silva).");
    if (porInsta[i]) return erro("Esse @ já mora na ilha! Volte e entre com ele.");
    if (nm.length < 2) return erro("Digite o seu nome."); if (!p1) return erro("Escolha a sua profissão na lista.");
    if (!b) return erro("Escolha o seu bairro."); if (senha.length < 4) return erro("Crie uma senha com pelo menos 4 letras ou números.");
    if (!sb) return erro("Sem conexão com a ilha agora. Tente de novo em instantes.");
    $("cad-enviar").disabled = true;
    try {
      if (!eu) { const { data, error } = await sb.auth.signInAnonymously(); if (error) throw error; eu = data.user; }
      const p = await sb.from("perfis").select("apelido").eq("id", eu.id).maybeSingle();
      if (!p.data) { let r = await sb.from("perfis").insert({ id: eu.id, apelido: nm.slice(0, 20) });
        for (let k = 0; k < 6 && r.error && /duplicate|unique/i.test(r.error.message); k++) r = await sb.from("perfis").insert({ id: eu.id, apelido: nm.slice(0, 14) + " " + (100 + Math.floor(Math.random() * 900)) });
        if (r.error) throw r.error; }
      const { data, error } = await sb.rpc("cadastrar_morador", { p_insta: i, p_nome: nm, p_profissao: pr, p_prof: k1, p_bairro: b, p_senha: senha,
        p_profissao2: p2 ? p2.nome : null, p_prof2: p2 ? k2 : null });
      if (error) throw error;
      const v = ((dados.vagas || {})[data.bairro] || [])[data.vaga];
      if (v) localStorage.setItem("ilha_pos", JSON.stringify({ x: v[0] / ESC, y: v[1] / ESC + 6 }));
      sessionStorage.setItem("ilha_bemvindo", nm);
      $("cad-erro").textContent = "✅ Pronto! Abrindo a sua casa..."; setTimeout(() => location.reload(), 1200);
    } catch (e) { const m = String(e && e.message || e);
      erro(m.includes("JA_MORADOR") ? "Esse @ já mora na ilha! Volte e entre com ele (e a senha, se já criou)." : m.includes("JA_TEM") ? "Este navegador já está com um boneco."
        : m.includes("JA_CADASTROU") ? "Este navegador já cadastrou um morador hoje." : m.includes("LOTADO") ? "Esse bairro lotou. Escolha outro." : m.includes("PALAVRAO") ? "Tem palavra proibida no nome ou na profissão."
        : m.includes("BANIDO") ? "Você não pode se cadastrar." : /anonymous/i.test(m) ? "O cadastro está sendo ligado. Tente daqui a pouco!"
        : /function|schema cache/.test(m) ? "O cadastro está sendo ligado. Tente daqui a pouco!" : m.split(": ").slice(1).join(": ") || "Não deu certo: " + m); }
  };
  if (sessionStorage.getItem("ilha_bemvindo")) { const nb = sessionStorage.getItem("ilha_bemvindo"); sessionStorage.removeItem("ilha_bemvindo");
    setTimeout(() => avisar(`🏠 Bem-vindo à ilha, ${nb}! Essa é a sua casa. Seu boneco já está ativo: trabalhe, pesque e ganhe moedas 🪙`, 8000), 1500); }
  $("cancelar").onclick = async () => { if (!confirm("Cancelar o pedido do boneco?")) return;
    await sb.from("vinculos").delete().eq("user_id", eu.id); atualizarConta(); };
  $("copiar").onclick = () => navigator.clipboard && navigator.clipboard.writeText($("codigo").textContent).then(() => $("copiar").textContent = "✔ copiado");

  // ---------- estado do jogador ----------
  const inicio = { x: 123, y: 132 };                 // saída da ponte, na ilha
  let pos = JSON.parse(localStorage.getItem("ilha_pos") || "null");
  let barco = false, sala = null, sentado = null, atividade = null, fute = null, surf = null, obraAt = null, cctv = null, arcade = null, treinoT = null;   // sala = dentro de um lugar; fute = jogando futevôlei
  if (!pos || ![1, 3].includes(chao(pos.x, pos.y))) pos = { ...inicio };
  const ok = v => barco ? (v === 2 || v === 3) : (v === 1 || v === 3);
  const anda = (x, y) => sala ? salaAnda(x, y) : trav && barco ? navTrav(x, y) : (!barco && x >= W) ? tnAnda(x, y) : patins ? gelo(x - 1, y) && gelo(x + 1, y) && gelo(x, y - 1)
    : (barco && lagoCongelado() && naLagoaRet(x, y)) ? false : ok(chao(x - 1, y)) && ok(chao(x + 1, y)) && ok(chao(x, y - 1)) && !atolou(x, y);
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
  // ANALÓGICO no celular (toque): encostou o dedo na metade de baixo/esquerda da tela, o analógico aparece ali (longe das bordas,
  // que no iPhone são do sistema). Quanto mais longe puxa, mais rápido anda. Enquanto segura, a câmera 3D não gira sozinha.
  const joy = { x: 0, y: 0, id: null, bx: 0, by: 0 };
  (() => {
    const Z = $("joyz"), J = $("joy"), P = $("joy-p"); if (!Z || !J) return;
    if (matchMedia("(pointer: coarse)").matches || navigator.maxTouchPoints > 0) { document.body.classList.add("toque"); Z.hidden = J.hidden = false; }
    const MAX = 52, MORTA = 0.2;
    const mover = e => {
      let dx = e.clientX - joy.bx, dy = e.clientY - joy.by; const d = Math.hypot(dx, dy);
      if (d > MAX) { dx *= MAX / d; dy *= MAX / d; }
      P.style.transform = `translate(${dx}px, ${dy}px)`;
      const f = Math.min(1, d / MAX);
      if (f < MORTA) joy.x = joy.y = 0;
      else { const k = (f - MORTA) / (1 - MORTA), n = Math.hypot(dx, dy) || 1; joy.x = dx / n * k; joy.y = dy / n * k; alvo = null; }
    };
    const solta = e => { if (e.pointerId !== joy.id) return; joy.id = null; joy.x = joy.y = 0;
      P.style.transform = ""; J.style.left = J.style.top = J.style.bottom = ""; J.classList.remove("on"); };
    Z.addEventListener("pointerdown", e => {
      if (joy.id !== null) return; e.preventDefault(); joy.id = e.pointerId; try { Z.setPointerCapture(e.pointerId); } catch (x) { }
      const R = J.offsetWidth / 2, m = R + 14;                       // o analógico nasce onde o dedo encostou, sem sair da tela
      joy.bx = Math.max(m, Math.min(innerWidth - m, e.clientX)); joy.by = Math.max(m, Math.min(innerHeight - m - 10, e.clientY));
      J.style.left = (joy.bx - R) + "px"; J.style.top = (joy.by - R) + "px"; J.style.bottom = "auto"; J.classList.add("on"); mover(e); });
    Z.addEventListener("pointermove", e => { if (e.pointerId === joy.id) { e.preventDefault(); mover(e); } });
    for (const ev of ["pointerup", "pointercancel", "lostpointercapture"]) Z.addEventListener(ev, solta);
  })();

  // câmera e escala
  let F = 5, camX = 0, camY = 0;
  let tamAtual = "";
  function redimensionar() {
    const w = innerWidth, h = innerHeight; tamAtual = w + "x" + h;
    tela.width = w; tela.height = h;
    // o desenho segue SEMPRE o tamanho real da área visível (no iPhone o "100vh" do CSS muda com a barra de endereço e esticava a tela)
    for (const c of [tela, document.getElementById("tela3d")]) if (c) { c.style.width = w + "px"; c.style.height = h + "px"; }
    F = Math.max(4, Math.round(Math.min(w / 70, h / 110)));
    ctx.imageSmoothingEnabled = false;
    if (window.Ilha3D) window.Ilha3D.tamanho(w, h);
    if (typeof posAcoes === "function") setTimeout(posAcoes, 50);
  }
  function posAcoes() {                         // os botões de ação ficam SEMPRE acima da barra de status (ela pode quebrar em 2 linhas)
    const h = document.getElementById("hud"), a = document.querySelector(".acoes"); if (!h || !a) return;
    if (matchMedia("(orientation: landscape) and (max-height: 520px)").matches || (document.body.classList.contains("no-estadio") && innerWidth > innerHeight)) { a.style.bottom = ""; return; }
    const topo = h.getBoundingClientRect().top; if (topo > 0) a.style.bottom = Math.max(200, Math.round(innerHeight - topo + 10)) + "px";
  }
  const conferirTamanho = () => { if (innerWidth + "x" + innerHeight !== tamAtual) redimensionar(); };
  addEventListener("resize", redimensionar); redimensionar();
  addEventListener("orientationchange", () => [60, 300, 800].forEach(ms => setTimeout(redimensionar, ms)));   // ao girar o celular, o tamanho novo chega atrasado
  if (window.visualViewport) visualViewport.addEventListener("resize", conferirTamanho);
  setInterval(conferirTamanho, 700);                                                                         // rede de segurança: se mudou e ninguém avisou
  addEventListener("pageshow", redimensionar);
  document.addEventListener("gesturestart", e => e.preventDefault());                                       // iPhone: impede o zoom de pinça que "travava" a tela
  document.addEventListener("dblclick", e => e.preventDefault());

  // tocar no mapa = andar até lá
  let modo3d = false;                                  // modo 3D (opcional): mesma ilha em blocos, mesmo jogo
  const dedos = new Map(); let pinca = 0;              // dois dedos no 3D = zoom
  tela.addEventListener("pointerdown", e => {
    dedos.set(e.pointerId, [e.clientX, e.clientY]); if (modo3d && dedos.size > 1) alvo = null;
    if (fute) return toqueFute();
    if (surf) return toqueSurf();
    if (penal) return toquePenal();
    if (cctv) return toqueCCTV(e.clientX, e.clientY);
    if (modo3d) { if (dedos.size > 1) return; const p = window.Ilha3D.tocar(e.clientX, e.clientY, 0); if (p) alvo = { x: p.x, y: p.z }; return; }
    if (sala) { alvo = { x: (e.clientX - salaView.ox) / salaView.G, y: (e.clientY - salaView.oy) / salaView.G }; return; }
    alvo = { x: camX + e.clientX / F, y: camY + e.clientY / F }; });

  // ---------- lugares e casas perto ----------
  const casas = dados.moradores.filter(m => m.x != null).map(m => ({ ...m, bx: m.x / ESC, by: m.y / ESC }));
  const lugares = (dados.lugares || []).map(l => ({ ...l, x0: l.x0 / ESC, y0: l.y0 / ESC, x1: l.x1 / ESC, y1: l.y1 / ESC }));
  { const oe = lugares.find(l => l.nome === "Obra do Estádio"), osh = lugares.find(l => l.nome === "Obra do Shopping");   // mesmas medidas do estadio3D/shopping3D
    if (oe) BLOQ.push([oe.x0 + 3, oe.y0 + 3, oe.x1 - 3, oe.y1 - 3]); if (osh) BLOQ.push([osh.x0 + 6, osh.y0 + 6, osh.x1 - 6, osh.y1 - 10]);
    if (BLOQ.length && ![1, 3].includes(chao(pos.x, pos.y))) pos = { ...inicio }; }
  // lugares que ficam DENTRO de um quarteirão (Confeitaria, Bella Pizza, Livraria, Pub, Tattoo, Barraca do Peixe...): o boneco não pisa em cima,
  // então vale chegar na porta, pela rua (até PORTA = 6,5 passos do terreno). Os outros continuam: só em cima do lugar.
  function margemLugar(l) {
    if (l._m === undefined) { let n = 0;
      for (let x = Math.ceil(l.x0); x <= l.x1 && !n; x++) for (let y = Math.ceil(l.y0); y <= l.y1; y++) { const pe = (a, b) => { const v = chao(a, b); return v === 1 || v === 3; }; if (pe(x - 1, y) && pe(x + 1, y) && pe(x, y - 1) && pe(x, y)) { n = 1; break; } }   // mesmo teste do andar
      l._m = n ? 0 : 6.5; }
    return l._m;
  }
  function infoPerto() {
    if (!sala && Math.abs(pos.x - MISTERIO.x) < MISTERIO.rx + 8 && Math.abs(pos.y - MISTERIO.y) < MISTERIO.rz + 8) return "❓ Uma caixa misteriosa apareceu no parque... ninguém sabe o que tem dentro. Ainda.";
    if (sala) return "📍 " + sala.def.nome + (sentado ? "" : " · ande até os móveis para interagir");
    if (barco) return "⛵ Navegando no mar da ilha";
    let melhor = null, dm = 9;
    for (const c of casas) { const d = Math.hypot(c.bx - pos.x, c.by - pos.y); if (d < dm) { dm = d; melhor = c; } }
    const lu = lugares.filter(l => pos.x >= l.x0 - 3 && pos.x <= l.x1 + 3 && pos.y >= l.y0 - 3 && pos.y <= l.y1 + 3)
      .sort((a, b) => (b.prioridade || 0) - (a.prioridade || 0) || (a.x1 - a.x0) * (a.y1 - a.y0) - (b.x1 - b.x0) * (b.y1 - b.y0))[0];
    if (lu && lu.nome === "Obra do Shopping") return "📍 Shopping da Ilha · construído pelos moradores! 🛍️";
    if (lu && lu.nome === "Obra do Estádio") return true ? "📍 Estádio do Avaí · construído pelos moradores! 🏟️"
      : `📍 Canteiro de obras da Prefeitura · Estádio do Avaí${obraAt && obraAt.id === "estadio" ? ": " + obraPct() + "%" : ""} 🧱`;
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
  // procura, perto de p, um ponto onde dá para ficar (a pé ou de barco)
  function lugarValido(x, y, emBarco) { const b0 = barco; barco = emBarco; const r = anda(x, y); barco = b0; return r; }
  function acharLugar(p, emBarco, raio = 10) {
    for (let r = 0; r <= raio; r++)
      for (let dx = -r; dx <= r; dx++) for (let dy = -r; dy <= r; dy++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
        const x = Math.round(p.x) + dx, y = Math.round(p.y) + dy;
        if (lugarValido(x, y, emBarco)) return { x, y };
      }
    return null;
  }
  $("acao").onclick = () => {
    if (!destinoAcao) return;
    const novo = !barco, p = acharLugar(destinoAcao, novo);
    if (!p) return avisar(novo ? "⛵ Chegue mais perto da água para pegar o barco." : "🏝️ Chegue mais perto da areia para descer.", 3000);
    barco = novo; pos = p; alvo = null; pesca = null; forcar = true;
  };

  // roupas da loja no 2D: c = cor do tronco, calca = cor da calça, f = detalhes (p = pixel do boneco)
  const lookDe = ac => { if (!ac) return {}; if (!ac.includes(";")) return ac === "🕶️" ? { ros: ac } : { cab: ac };
    const [cab, ros, pes, rp, ge] = ac.split(";"); return { cab, ros, pes, rp, ge }; };
  const ROUPA2D = {
    regata: { c: "#f0a030", f: (p, pele) => { p(0, 3, pele); p(4, 3, pele); p(0, 4, pele); p(4, 4, pele); } },
    avai: { c: "#f4f4f4", f: p => { for (const a of [0, 2, 4]) { p(a, 3, "#1a5ac8"); p(a, 4, "#1a5ac8"); } p(2, 5, "#1a5ac8"); } },
    havaiana: { c: "#f08030", f: p => { p(1, 3, "#ffe060"); p(3, 4, "#ffe060"); p(0, 4, "#2a9a5a"); p(4, 3, "#2a9a5a"); } },
    moletom: { c: "#7a7a86", f: (p, pele, bk) => { p(bk, 2, "#6a6a74"); p(2, 4, "#5e5e68"); p(2, 5, "#5e5e68"); } },
    vestido: { c: "#e86aa0", f: p => { p(1, 3, "#fff0a0"); p(3, 4, "#f4f4f4"); } },
    jaqueta: { c: "#3a6aa8", f: p => { p(2, 3, "#f4f4f4"); p(2, 4, "#f4f4f4"); p(2, 5, "#f4f4f4"); } },
    terno: { c: "#202028", calca: "#202028", f: p => { p(2, 3, "#f4f4f4"); p(2, 4, "#d02030"); p(2, 5, "#d02030"); } },
    sueter: { c: "#c8282e", f: p => { for (const a of [0, 2, 4]) p(a, 4, "#f4f4f4"); p(1, 3, "#2a8a4a"); p(3, 3, "#2a8a4a"); p(2, 5, "#2a8a4a"); } },
  };
  // ---------- desenho do boneco (5 x 9 quadradinhos) ----------
  function boneco(sx, sy, c, o) {    // sx, sy = pés na tela; o = estado de outro jogador (opcional)
    o = o || { v: vis, ol: olhando, b: barco, ps: passo, an: !!(dir.x || dir.y), tt: minhaTattoo(), ac: meuAcessorio(), fa: minhaFarda() };
    const p = (a, b, cor) => { ctx.fillStyle = cor; ctx.fillRect(sx + (a - 2.5) * c, sy + (b - 9) * c, c, c); };
    const FA = o.fa && PATRULHA[o.fa];
    const L = lookDe(FA ? "" : o.ac), fem = (FA ? lookDe(o.ac).ge : L.ge) === "f", RP = L.rp ? ROUPA2D[L.rp] : null;
    const pele = PELES[o.v.pele], cab = CABELOS[o.v.cabelo], roupa = FA ? FA.roupa : RP ? RP.c : ROUPAS[o.v.roupa];
    let calca = FA ? FA.calca : RP && RP.calca ? RP.calca : "#28325a";
    if (FA) o = { ...o, ac: "" };
    const bk = o.ol > 0 ? 0 : 4;                                   // coluna de trás da cabeça (para onde vai o cabelo)
    for (let a = 1; a < 4; a++) { p(a, 0, cab); p(a, 1, pele); p(a, 2, pele); }
    p(o.ol > 0 ? 1 : 3, 1, cab);
    for (let a = 0; a < 5; a++) { p(a, 3, roupa); p(a, 4, roupa); }
    p(0, 5, pele); p(4, 5, pele); for (let a = 1; a < 4; a++) p(a, 5, roupa);
    if (RP && RP.f) RP.f(p, pele, bk);                              // detalhes da roupa da loja
    if (fem) { p(bk, 1, cab); p(bk, 2, cab); p(bk, 3, cab); p(o.ol > 0 ? 1 : 3, 2, cab); }   // cabelo comprido
    if (L.pes === "cachecol") { p(1, 3, "#d02a30"); p(2, 3, "#2a8a4a"); p(3, 3, "#d02a30"); p(o.ol > 0 ? 3 : 1, 4, "#d02a30"); }
    if (L.pes === "cordao") { ctx.fillStyle = "#f0c030"; ctx.fillRect(sx - 0.75 * c, sy - 5.95 * c, c * 1.5, c * 0.3); ctx.fillRect(sx - 0.15 * c, sy - 5.7 * c, c * 0.3, c * 0.4); }
    const ac = L.cab;
    if (ac) {                                                      // acessório de cabeça (loja do Shopping)
      const fr = o.ol > 0 ? 4 : 0;
      if (ac === "🧢") { for (let a = 1; a < 4; a++) p(a, 0, "#d83030"); p(fr, 0.6, "#d83030"); }
      else if (ac === "👒") { for (let a = 0; a < 5; a++) p(a, 0.4, "#e8c878"); for (let a = 1; a < 4; a++) p(a, -0.6, "#e8c878"); p(2, -0.6, "#d84a8a"); }
      else if (ac === "🎧") { p(0, 1, "#30303c"); p(4, 1, "#30303c"); for (let a = 1; a < 4; a++) p(a, -0.5, "#30303c"); }
      else if (ac === "👑") { for (let a = 1; a < 4; a++) p(a, -0.8, "#f0c030"); p(1, -1.6, "#f0c030"); p(3, -1.6, "#f0c030"); p(2, -1.8, "#e84040"); }
      else if (ac === "touca") { for (let a = 1; a < 4; a++) { p(a, 0, "#d03a4a"); p(a, -0.4, "#d03a4a"); } p(2, -1.1, "#f4f4f4"); for (let a = 1; a < 4; a++) p(a, 0.55, "#f4f4f4"); }
      else if (ac === "laco") { p(bk === 0 ? 1 : 3, -0.5, "#f04890"); ctx.fillStyle = "#f04890"; ctx.fillRect(sx + ((bk === 0 ? 1 : 3) - 2.5 + (bk === 0 ? -0.6 : 0.6)) * c, sy - 9.4 * c, c, c * 0.8); }
      else if (ac === "noel") { for (let a = 1; a < 4; a++) { p(a, 0.55, "#f4f4f4"); p(a, -0.3, "#d0202a"); } p(bk === 0 ? 1 : 3, -1.1, "#d0202a"); p(bk === 0 ? 0 : 4, -0.9, "#f4f4f4"); }
      else if (ac === "rena") { p(1, -0.6, "#8a5a2a"); p(3, -0.6, "#8a5a2a"); p(0.5, -1.4, "#8a5a2a"); p(3.5, -1.4, "#8a5a2a"); p(o.ol > 0 ? 3.6 : 1.4, 1.9, "#e8202a"); }
      else if (ac === "floco") { const yy = -2.2 + Math.sin(performance.now() / 300) * 0.3; ctx.font = `${Math.round(c * 2.6)}px sans-serif`; ctx.textAlign = "center"; ctx.fillText("❄️", sx, sy + (yy - 9) * c + c * 2); }
      else if (ac === "estrela") { const yy = -2.2 + Math.sin(performance.now() / 300) * 0.3; ctx.font = `${Math.round(c * 2.6)}px sans-serif`; ctx.textAlign = "center"; ctx.fillText("🌟", sx, sy + (yy - 9) * c + c * 2); }
      else if (ac === "cowboy") { for (let a = 0; a < 5; a++) p(a, 0.3, "#8a5a2a"); for (let a = 1; a < 4; a++) { p(a, -0.6, "#a06a34"); } p(2, -0.1, "#3a2414"); }
    }
    if (L.ros === "🕶️") { p(2, 1, "#141418"); p(o.ol > 0 ? 3 : 1, 1, "#141418"); }
    else if (L.ros === "grau") { ctx.strokeStyle = "#202028"; ctx.lineWidth = Math.max(1, c * 0.22); for (const a of [2, o.ol > 0 ? 3 : 1]) ctx.strokeRect(sx + (a - 2.5) * c + c * 0.1, sy - 8 * c + c * 0.15, c * 0.8, c * 0.7); }
    if (FA) { const fr = o.ol > 0 ? 4 : 0, cq = FA.ac === "quepe" ? "#16204a" : "#0e0e12";       // farda: quepe/boné, distintivo e cinto
      for (let a = 1; a < 4; a++) p(a, 0, cq); p(fr, 0.6, cq); p(2, 0.15, "#f0c030");
      ctx.fillStyle = FA.ac === "quepe" ? "#f0c030" : "#d8d8e0"; ctx.fillRect(sx + (o.ol > 0 ? 0.6 : -1.1) * c, sy - 5.6 * c, c * 0.5, c * 0.5);
      for (let a = 1; a < 4; a++) p(a, 5, "#101014"); }
    if (o.tt && corTattoo(o.tt)) { p(4, 4, pele); ctx.fillStyle = corTattoo(o.tt); ctx.fillRect(sx + 1.75 * c, sy - 4.75 * c, c / 2, c / 2); }   // tatuagem no braço
    if (L.rp === "vestido" && !o.b) {                                // vestido: saia rodada e pernas de fora
      for (let a = 0; a < 5; a++) p(a, 6, "#e86aa0"); p(1, 6, "#fff0a0"); p(3, 6, "#f4f4f4");
      const perna = (o.ps | 0) % 2; p(1, 7, pele); p(3, 7, pele);
      p(perna ? 1 : 3, 8, "#1e1414"); p(perna ? 3 : 1, 8, (o.ps > 0 && o.an) ? pele : "#1e1414"); return; }
    if (o.b) return;
    p(1, 6, calca); p(2, 6, calca); p(3, 6, calca);
    const perna = (o.ps | 0) % 2;
    p(1, 7 + (perna ? 0 : 0), calca); p(3, 7, calca);
    p(perna ? 1 : 3, 8, "#1e1414"); p(perna ? 3 : 1, 8, (o.ps > 0 && o.an) ? calca : "#1e1414");
  }
  function desenharBarco(sx, sy, t, tipo) {
    const b = Math.sin(t * 3) * F * 0.3, R = (x, y, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(sx + x * F, sy + y * F + b, w * F, h * F); };
    if (tipo === "bote") { R(-4, -1, 8, 2, "#e8e8f0"); R(-4, -0.2, 8, 0.6, "#d83c3c"); R(-3, 1, 6, 0.6, "#8a8a94"); R(-5.6, -2, 1.6, 2.6, "#30303a"); R(-5.2, 0.6, 0.5, 1.4, "#30303a"); return b; }
    if (tipo === "lancha") { R(-6, -1, 12, 2.2, "#f4f4f8"); R(-6, 0.2, 12, 0.6, "#2a64d0"); R(-5, 1.2, 10, 0.6, "#9aa4b8"); R(-1, -4, 5, 3, "#f4f4f8"); R(0, -3.4, 3.4, 1.4, "#7ac8f0"); R(5.4, -1.6, 0.8, 0.8, "#f4f4f8"); return b; }
    if (tipo === "traineira") { R(-9, -1.4, 18, 2.8, "#c83a3a"); R(-9, -1.8, 18, 0.8, "#f4f4f8"); R(-8, 1.4, 16, 0.6, "#7a2424"); R(-8.4, -6, 4.8, 4.4, "#f4f4f8"); R(-7.8, -5.2, 3.6, 1.6, "#7ac8f0");
      R(-8.6, -6.6, 5.2, 0.7, "#2a64d0"); R(2.6, -11, 0.5, 9.4, "#6e4a2a"); R(-1, -9, 7.6, 0.4, "#6e4a2a"); R(2.9, -11, 2.2, 1.3, "#2a64d0"); return b; }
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
  if (lagoCongelado()) for (let k = bichos.length - 1; k >= 0; k--) if (bichos[k].agua) bichos.splice(k, 1);   // lago congelado: o patinho foi passar o inverno longe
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
  let mochilaMax = 60;                                // tamanho da mochila (aumenta por moedas: mochila.sql)
  let moedas = 0, online = false, peixes = +(localStorage.getItem("ilha_peixes") || 0);
  const fmt = v => Number(v) >= 999999 ? "∞" : Number(v).toLocaleString("pt-BR", { minimumFractionDigits: Number(v) % 1 ? 2 : 0, maximumFractionDigits: 2 });
  // fome e sede: caem com o tempo (fome -1 a cada 3 min, sede -1 a cada 2 min), igual ao banco
  let vit = null;   // { fome, sede, em }
  const vitAgora = () => { if (!vit) return null; if (moedas >= 999999) return { fome: 100, sede: 100 };   // moderação: comida e água infinitas
    const s = (Date.now() - vit.em) / 1000;
    return { fome: Math.max(0, vit.fome - Math.floor(s / 180)), sede: Math.max(0, vit.sede - Math.floor(s / 120)) }; };
  function vitDemoSalvar() { localStorage.setItem("ilha_vitais_demo", JSON.stringify(vit)); }
  let avisouFome = false;
  const hud = () => { const n = (typeof itens !== "undefined" ? itens : []).reduce((a, x) => a + x.qtd, 0);
    const v = vitAgora(), alerta = x => x < 20 ? "⚠️" : "";
    $("hud").textContent = (v ? `🍗 ${alerta(v.fome)}${v.fome} 💧 ${alerta(v.sede)}${v.sede} · ` : "")
      + (logado() || modoDemo() ? `🎒 ${n}` : `🐟 ${peixes}`) + (profissao || moedas ? ` · 🪙 ${fmt(moedas)}` : "")
      + (nOnline() ? ` · 👥 ${nOnline() + (souId() ? 1 : 0)}` : "")
      + (obraAt && !obraAt.pronta ? ` · 🧱 ${Math.floor(100 * obraAt.tijolos / obraAt.meta)}%` : "");
    posAcoes();
    if (v && (v.fome === 0 || v.sede === 0) && !avisouFome) { avisouFome = true;
      setTimeout(() => avisar(`${v.fome === 0 ? "🍗 Você está com fome" : "💧 Você está com sede"}! Passe na Padaria ou na Bella Pizza. Assim você trabalha pela metade do salário.`, 6000), 1500); }
    if (v && v.fome > 0 && v.sede > 0) avisouFome = false; };
  async function lerMoedas() {
    online = false;
    if (sb && eu && apelido) {
      const r = await sb.rpc("meus_vitais");
      if (!r.error) { online = true; moedas = Number(r.data.moedas || 0); mochilaMax = Number(r.data.mochila_max || 60); vit = { fome: r.data.fome, sede: r.data.sede, em: Date.now() }; }
    } else if (modoDemo()) { moedas = +(localStorage.getItem("ilha_moedas_demo") || 0); mochilaMax = +(localStorage.getItem("ilha_mochila_tam_demo") || 60);
      vit = JSON.parse(localStorage.getItem("ilha_vitais_demo") || "null") || { fome: 100, sede: 100, em: Date.now() }; }
    hud();
  }

  // ---------- trabalho: cada profissão trabalha num lugar da ilha ----------
  const sem = t => t.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
  const souModerador = () => (logado() || modoDemo()) && moedas >= 999999;   // moderação (moeda infinita): trabalha em qualquer profissão
  // ---------- 🚨 PATRULHA (GCM e seguranças; a moderação também): começa DENTRO da Delegacia, farda + viatura só em serviço ----------
  const PATRULHA = {
    gcm: { nome: "GCM", roupa: "#1e3a78", calca: "#16204a", ac: "quepe", vm: 1.95, viatura: "Viatura da GCM", e: "🚓" },
    policial: { nome: "Polícia", roupa: "#5a6472", calca: "#262c36", ac: "quepe", vm: 1.97, viatura: "Viatura da Polícia", e: "🚓" },
    seguranca: { nome: "Segurança", roupa: "#1c1c22", calca: "#1c1c22", ac: "bone_seg", vm: 1.96, viatura: "Viatura da Segurança", e: "🚙" } };
  const naDelegacia = () => !!(sala && sala.lugar === "Delegacia");
  const minhaFarda = () => trab && trab.patrulha ? trab.patrulha.k : "";   // 11/12: em patrulha a farda fica em todo lugar (dentro dos lugares também)
  function rotaRonda() {                                   // 4 lugares da cidade sorteados, um de cada vez
    const dentroQ = new Set(lugares.filter(l => margemLugar(l) > 0).map(l => l.nome));   // lojinhas no meio do quarteirão: a viatura não chega (cercas das casas)
    const ls = listaLugares().filter(l => !/Minha casa|Rede de|Karaokê|Cinema|Delegacia|Lixão|Caixa Eletr/.test(l.nome) && !dentroQ.has(l.nome)), out = [];
    while (ls.length && out.length < 4) out.push(ls.splice(Math.random() * ls.length | 0, 1)[0]);
    return out;
  }
  function comecarPatrulha() {
    const k = trab.info.patrulha, P0 = PATRULHA[k];
    trab.patrulha = { k, rota: rotaRonda(), i: 0, andou: 0, ux: pos.x, uy: pos.y, rondas: 0 };
    dirigindo = true; forcar = true;
    avisar(`🚨 Em serviço! Farda vestida e ${P0.viatura} liberada ${P0.e} Saia da Delegacia e siga a seta pelos pontos de ronda. Patrulha parada não recebe.`, 6500);
    proximoPontoRonda(true);
  }
  function proximoPontoRonda(primeiro) {
    const pt = trab && trab.patrulha; if (!pt) return;
    if (!primeiro) { pt.i++;
      if (pt.i >= pt.rota.length) { pt.rondas++; pt.rota = rotaRonda(); pt.i = 0; avisar(`✅ Ronda ${pt.rondas} completa! Cidade segura 👮 Começando a próxima ronda...`, 4500); }
      else avisar(`📍 Ponto de ronda ${pt.i} de ${pt.rota.length} conferido! Próximo: ${pt.rota[pt.i].e} ${pt.rota[pt.i].nome}`, 4000); }
    const l = pt.rota[pt.i]; if (l) destino = { ...l, nome: "Ronda: " + l.nome, ronda: true };
  }
  function encerrarTrab() {
    if (trab && trab.patrulha) { dirigindo = false; if (destino && destino.ronda) destino = null; }
    trab = null; forcar = true;
  }
  function chaveProf() { const P = dados.profissoes || [];
    const pr = P.find(x => x.chave === profChave) || P.find(x => x.padrao && new RegExp(x.padrao).test(sem(profissao || ""))); return pr ? pr.chave : ""; }
  function meuTrabalho() {
    if (!profissao) return null;
    const P = dados.profissoes || [];
    const kp = PATRULHA[chaveProf()] ? chaveProf() : souModerador() ? "gcm" : "";
    if (kp && (PATRULHA[chaveProf()] || naDelegacia())) {             // GCM/segurança: o trabalho é patrulhar, e só começa dentro da Delegacia
      const pr = P.find(x => x.chave === kp) || {}, del = lugares.filter(l => l.nome === "Delegacia");
      return { emoji: "🚨", acao: "patrulhando a cidade", salario: pr.salario || 12, profNome: (pr.nome || "GCM") + (souModerador() && !PATRULHA[chaveProf()] ? " (moderação)" : ""),
        onde: del, nome: "Delegacia", patrulha: kp, soSala: true };
    }
    if (sala && sala.casa && (sala.casa.tipo === "escritorio" || sala.casa.tipo === "escritorio_fe") && sala.casa.insta === meuInsta()) {   // escritório em casa: a própria profissão
      const pr = P.find(x => x.chave === profChave) || P.find(x => x.padrao && new RegExp(x.padrao).test(sem(profissao))) || P.find(x => x.chave === "outros");
      if (pr) return { emoji: pr.emoji, acao: pr.acao + " (no escritório)", salario: pr.salario, profNome: pr.nome, onde: [{ escritorio: true }], nome: "seu escritório" };
    }
    if (sala && sala.id === "estadio" && (/^(jogador|presidente_clube)$/.test(chaveProf()) || souModerador())) {   // jogador e presidente de clube trabalham no estádio
      const pr = P.find(x => x.chave === (souModerador() && !/^(jogador|presidente_clube)$/.test(chaveProf()) ? "jogador" : chaveProf())) || {};
      return { emoji: pr.emoji || "⚽", acao: pr.chave === "presidente_clube" ? "comandando o clube no Estádio do Avaí" : "treinando no Estádio do Avaí", salario: pr.salario || 12,
        profNome: (pr.nome || "Jogador") + (souModerador() ? " (moderação)" : ""), onde: [{ nome: sala.lugar }], nome: "Estádio do Avaí" }; }
    if (souModerador()) {                                       // o trabalho do lugar onde ele está agora
      for (const pr of P) { if (!pr.lugar || pr.lugar === "casa") continue;
        const ls = lugares.filter(l => l.nome.includes(pr.lugar));
        if (ls.length && dentro(ls)) return { emoji: pr.emoji, acao: pr.acao, salario: pr.salario, profNome: pr.nome + " (moderação)", onde: ls, nome: ls[0].nome }; }
    }
    const pr = P.find(x => x.chave === profChave) || P.find(x => x.padrao && new RegExp(x.padrao).test(sem(profissao)))
      || P.find(x => x.chave === "outros");
    const a = pr && trabalhoDe(pr), p2 = profChave2 && profChave2 !== (pr && pr.chave) && P.find(x => x.chave === profChave2), b = p2 && trabalhoDe(p2);
    if (b) b.p2 = true;
    if (b && dentro(b.onde) && !(a && dentro(a.onde))) return b;          // 2ª profissão: vale quando está no lugar dela
    return a || b || null;
  }
  function trabalhoDe(pr) {
    const base = { emoji: pr.emoji, acao: pr.acao, salario: pr.salario, profNome: pr.nome };
    if (pr.lugar !== "casa") { const ls = lugares.filter(l => l.nome.includes(pr.lugar)); if (ls.length) return { ...base, onde: ls, nome: ls[0].nome }; }
    if (minhaCasa) return { ...base, onde: [{ x0: minhaCasa.x - 7, y0: minhaCasa.y - 7, x1: minhaCasa.x + 7, y1: minhaCasa.y + 7, casa: true }], nome: "sua casa" };
    return null;
  }
  function meusTrabalhos() {                    // texto do painel: as 1 ou 2 profissões
    const P = dados.profissoes || [], l = [];
    const pr = P.find(x => x.chave === profChave) || P.find(x => x.padrao && new RegExp(x.padrao).test(sem(profissao)));
    for (const x of [pr, profChave2 && profChave2 !== (pr && pr.chave) && P.find(y => y.chave === profChave2)]) { const t = x && trabalhoDe(x); if (t) l.push(t); }
    return l;
  }
  const dentro = ls => sala ? ls.some(l => l.escritorio || (l.nome && l.nome === sala.lugar) || (l.casa && sala.dono && sala.dono === meuInsta())) : ls.some(l => { const m = l.casa || l.escritorio ? 0 : margemLugar(l); return pos.x >= l.x0 - m && pos.x <= l.x1 + m && pos.y >= l.y0 - m && pos.y <= l.y1 + m; });   // só em cima do lugar (antes: 3 passos fora já mostrava o botão)
  let trab = null, pagando = false;
  const MINUTO = 60000;
  const erroTrab = e => { const m = String(e.message || e);
    return m.includes("SEM_BONECO") ? "Só moradores com boneco aprovado trabalham." : m.includes("CEDO") ? "Ainda não deu 1 minuto."
      : m.includes("SEM_TURNO") ? "Toque em Trabalhar de novo." : m.includes("function") ? "O trabalho ainda não está ligado no servidor." : m; };
  $("trabalhar").onclick = async () => {
    if (trab && trab.patrulha && !confirm("Encerrar a patrulha? A farda e a viatura serão devolvidas.")) return;   // evita encerrar sem querer
    if (trab) { const eraP = !!trab.patrulha; encerrarTrab(); return avisar(eraP ? "🚨 Patrulha encerrada: farda guardada e viatura devolvida. Bom descanso! 👮" : "Você parou de trabalhar. Até a próxima! 👋"); }
    const info = meuTrabalho(); if (!info || !dentro(info.onde) || (info.soSala && !naDelegacia())) return;
    if (online) { const { error } = await sb.rpc("comecar_trabalho"); if (error) return avisar("⚠️ " + erroTrab(error)); }
    trab = { t0: performance.now(), info }; alvo = null;
    if (info.patrulha) return comecarPatrulha();
    if (info.nome === "Canteiro de Obras" && obraAberta() && !sala) { trab.obra = true;
      return avisar(`🧱 Trabalhando na obra do ${obraAt.nome}: 2 tijolos por minuto + salário de ${info.salario} 🪙`, 4500); }
    if (sala && /^escola/.test(sala.id) && souProfessor() && minhaMateria === null) minhaMateria = Math.random() * MATERIAS.length | 0;
    avisar(`${info.emoji} Trabalhando! Salário de ${info.profNome}: ${info.salario} 🪙 a cada 1 minuto`);
  };
  // 💼 GABINETE DA PREFEITURA: prefeito, vice e vereadores ganham salário trabalhando no gabinete (forum\gabinete.sql)
  const SAL_CARGO = { prefeito: 15, vice: 13, vereador: 12 };
  const meuCargo = () => { const c = sem(cargo || ""); return /prefeit/.test(c) ? "prefeito" : /vice/.test(c) ? "vice" : /vereador/.test(c) ? "vereador" : ""; };
  async function trabalharGabinete(g) {
    if (trab) { encerrarTrab(); return avisar("Você parou de trabalhar no gabinete. 👋"); }
    const mc = meuCargo(), mod = souModerador();
    if (!mod && mc !== g) return avisar(g === "prefeito" ? "🏛️ Só o Prefeito trabalha neste gabinete." : g === "vice" ? "🏛️ Só o Vice-prefeito trabalha neste gabinete."
      : "🏛️ Os gabinetes são dos vereadores eleitos. Quer ser vereador? Fique de olho na próxima eleição!", 4500);
    if (online) { const { error } = await sb.rpc("comecar_trabalho"); if (error) return avisar("⚠️ " + erroTrab(error)); }
    const nomeC = { prefeito: "Prefeito", vice: "Vice-prefeito", vereador: "Vereador(a)" }[g];
    trab = { t0: performance.now(), info: { emoji: "💼", acao: "trabalhando no gabinete", salario: SAL_CARGO[g], profNome: nomeC, rpc: "trabalhar_cargo", gabinete: true, onde: [{ nome: "Prefeitura" }] } }; alvo = null;
    avisar(`💼 Trabalhando no gabinete! Salário de ${nomeC}: ${SAL_CARGO[g]} 🪙 a cada 1 minuto. Fique aqui na sala (andar pela sala não para o trabalho).`, 5500);
  }
  // no PC, com a aba em segundo plano o desenho para (e o salário parava junto): este relógio continua pagando o trabalho parado
  // aba escondida no PC: o navegador freia setTimeout/setInterval (1 vez por minuto) e para o desenho; um Worker continua batendo a cada 1 s
  function tickEscondido() {
    if (!document.hidden) return;
    if (trab && !trab.patrulha && performance.now() - trab.t0 >= MINUTO) (trab.obra ? pagarObra() : pagar());
    if (pesca) logicaPesca(performance.now());
    else if (pescaAuto && !terminandoPesca && performance.now() - ultimaPesca > 1300) jogarLinha(false);
  }
  try { new Worker("js/relogio.js").onmessage = tickEscondido; } catch (e) { setInterval(tickEscondido, 1000); }
  // 11/12: enquanto farma (trabalho ou pesca automática), segura uma "trava" (Web Lock): o Chrome/Edge não congela aba que tem trava
  let soltarTrava = null;
  setInterval(() => {
    const farmando = !!((trab && !trab.patrulha) || pescaAuto);
    if (farmando && !soltarTrava && navigator.locks) navigator.locks.request("ilha-farm", () => new Promise(r => { soltarTrava = r; })).catch(() => { });
    if (!farmando && soltarTrava) { soltarTrava(); soltarTrava = null; }
  }, 3000);
  // resumo do que rendeu com a aba escondida (para conferir se o farm em segundo plano funcionou)
  let escondidaDesde = null;
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) { if ((trab && !trab.patrulha) || pescaAuto) escondidaDesde = { t: Date.now(), m: moedas, p: pescados }; return; }
    const e = escondidaDesde; escondidaDesde = null; if (!e) return;
    const min = Math.floor((Date.now() - e.t) / 60000); if (min < 2) return;
    setTimeout(() => avisar(`⏱️ Em ${min} min com a aba escondida: +${fmt(Math.max(0, moedas - e.m))} 🪙` + (pescados > e.p ? ` · ${pescados - e.p} 🐟` : "") +
      (moedas - e.m < 1 && pescados === e.p ? " · ⚠️ o navegador pausou a aba (desligue a 'suspensão de guias' ou deixe a janela minimizada, sem fechar)" : ""), 9000), 1500);
  });
  async function pagar() {
    if (pagando || !trab) return;
    if (trab.patrulha && trab.patrulha.andou < 40) { trab.t0 = performance.now(); trab.patrulha.andou = 0;
      return avisar("🚨 Patrulha parada não recebe! Ande pela cidade (siga a seta da ronda) para ganhar o salário", 4500); }
    if (trab.patrulha) trab.patrulha.andou = 0;
    pagando = true;
    try {
      const antes = moedas;
      if (online) { const { data, error } = await sb.rpc(trab.info.rpc || (trab.info.p2 ? "trabalhar_prof2" : "trabalhar"));
        if (error) { trab = null; return avisar("⚠️ " + erroTrab(error)); }
        moedas = Number(data); }
      else { const v = vitAgora(), meia = v && (v.fome === 0 || v.sede === 0);
        moedas = Math.round((moedas + trab.info.salario / (meia ? 2 : 1)) * 100) / 100; localStorage.setItem("ilha_moedas_demo", moedas); }
      if (trab) { trab.t0 = performance.now(); hud(); bonusDoProdutor(); ganharXP("trabalho"); const v2 = vitAgora(), meia2 = v2 && (v2.fome === 0 || v2.sede === 0);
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
  const precoPeixe = nome => /^(Tucunaré dourado|Garoupa gigante|Marlim azul)$/.test(nome) ? 2.5
    : [...PEIXES.lagoa, ...PEIXES.mar, ...PEIXES.altomar].includes(nome) ? 0.6 : 0;
  let pesca = null;
  function lugarPesca() {
    if (trab || sala || fute) return null;
    if (barco) { const L = linhaBarco(); return { tipo: pos.y < 124 ? "mar" : "altomar", bx: L.x, by: L.y }; }   // pesca pela LATERAL do barco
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
  let pescaAuto = false, pescados = 0, pescaIni = 0, pescaBonus = 0;   // pesca seguida: +10% por minuto sem parar (até +100%), zera se parar
  const bonusLocal = () => Math.min(10, Math.floor((performance.now() - pescaIni) / 60000)) * 10;
  const textoBonus = (b, g) => b > 0 ? ` · 🔥 pesca seguida +${b}%${g > 0 ? ` (+${(+g).toFixed(2).replace(".", ",")} 🪙)` : ""}` : "";          // pesca automática: joga a linha de novo sozinho até tocar em "Parar"
  function jogarLinha(primeira) {
    const l = lugarPesca(); if (!l || pesca) { if (!l) pescaAuto = false; return; }
    if (l.bx !== pos.x) olhando = l.bx < pos.x ? -1 : 1; alvo = null;
    pesca = { ...l, t0: performance.now() };
    if (primeira) avisar(l.tipo === "altomar" ? "🎣 Pescando em alto mar! Mais chance de peixe raro ✨ (a linha volta sozinha)" : "🎣 Pescando! A linha volta sozinha depois de cada peixe", 3500);
  }
  function pararPesca(msg) { if (!pescaAuto) return; pescaAuto = false; avisar(msg || `🎣 Você parou de pescar${pescados ? ` (${pescados} nessa pescaria)` : ""}.`, 3500); }
  $("pescar").onclick = () => {
    if (pescaAuto) return pararPesca();
    if (!lugarPesca() || pesca) return;
    pescaAuto = true; pescados = 0; pescaIni = performance.now(); pescaBonus = 0; jogarLinha(true);
  };
  const repescar = () => { if (pescaAuto) setTimeout(() => { if (pescaAuto && !pesca) jogarLinha(false); }, 1300); };
  let terminandoPesca = false, ultimaPesca = 0;
  async function terminarPesca() { terminandoPesca = true; try { return await terminarPesca0(); } finally { terminandoPesca = false; ultimaPesca = performance.now(); } }
  async function terminarPesca0() {
    const p = pesca; pesca = null;
    if (p.req) {                                   // logado: o banco sorteia e guarda na mochila
      const { data, error } = await p.req;
      if (error) { const m = String(error.message || "");
        if (m.includes("CEDO")) return repescar();
        pescaAuto = false; return avisar("⚠️ " + erroLoja(error) + (m.includes("MOCHILA") ? " · a pesca parou" : ""), 4500); }
      await lerMochila();
      pescaBonus = data.bonus || 0; if (data.moedas !== undefined && data.moedas !== null) { moedas = Number(data.moedas); hud(); }
      let zerou = false;                                   // o banco é quem conta a pesca seguida: se ele zerou (30 s sem puxar, app em segundo plano), o botão acompanha
      if (typeof data.minutos === "number") { const loc = Math.floor((performance.now() - pescaIni) / 60000);
        if (data.minutos < loc) { zerou = loc >= 1; pescaIni = performance.now() - data.minutos * 60000; } }
      if (data.isca && equip.iscas) { equip.iscas[data.isca] = data.iscas_resto; if (data.iscas_resto === 0) setTimeout(() => avisar(`🪱 Acabou a isca (${catP(data.isca).nome.replace(" (20)", "")}). Compre mais na Barraca do Peixe 🛒`, 4000), 4600); }
      const lixo = /Bota|Chinelo|Garrafa/.test(data.nome); pescados++; ganharXP("pesca"); repescar();
      return avisar(lixo ? `${data.emoji} Puxou: ${data.nome}! Foi para a mochila (dá para descartar) 😅`
        : data.vendido ? `${data.emoji} ${data.nome}! Mochila cheia: vendido na hora (+${(+data.ganho).toFixed(2).replace(".", ",")} 🪙)${textoBonus(pescaBonus, 0)}`
        : `${data.emoji} Você pescou: ${data.nome}! Está na sua mochila 🎒${textoBonus(pescaBonus, data.ganho)}` + (zerou ? " · ⏱️ a pesca seguida zerou (ficou 30 s sem puxar peixe) e começou de novo" : ""), 4500);
    }
    const ch = chancesPesca(p.tipo);              // alto mar, vara, barco e isca: menos lixo e mais peixe raro (igual ao pesca_loja.sql)
    const r = Math.random(), lixo = r < ch.lixo, raro = !lixo && r < ch.lixo + ch.raro;
    const nomeP = lixo ? LIXO[p.tipo] : raro ? RARO[p.tipo] : PEIXES[p.tipo][Math.random() * 5 | 0];
    const limpo = lixo ? LIXO_ITEM[p.tipo][0] : nomeP.replace(" ✨", "");
    pescaBonus = bonusLocal(); let ganhoD = 0, vendidoD = false;
    if (modoDemo()) { const pr = lixo ? 0 : precoPeixe(limpo); ganhoD = Math.round(pr * pescaBonus) / 100;
      try { demoDar(limpo, lixo ? LIXO_ITEM[p.tipo][1] : raro ? "🐠" : limpo === "Polvo" ? "🐙" : "🐟"); }
      catch (e) { if (!pr || !String(e.message || e).includes("MOCHILA")) { pescaAuto = false; return avisar("⚠️ " + erroLoja(e) + " · a pesca parou"); } ganhoD += pr; vendidoD = true; }
      if (ganhoD) { moedas = Math.round((moedas + ganhoD) * 100) / 100; localStorage.setItem("ilha_moedas_demo", moedas); hud(); }
      await lerMochila(); }
    else if (!lixo) { peixes++; localStorage.setItem("ilha_peixes", peixes); hud(); }
    pescados++; ganharXP("pesca"); repescar();
    avisar(lixo ? `Puxou ${nomeP}! Não foi dessa vez 😅` : `🐟 Você pescou: ${nomeP}!` + (vendidoD ? " Mochila cheia: vendido na hora" : modoDemo() ? " Está na mochila 🎒" : " (entre com o seu @ para ganhar moedas)") + textoBonus(pescaBonus, ganhoD), 4500);
  }
  function desenharPesca(sx, sy, c, agora) {
    const el = agora - pesca.t0, bx = (pesca.bx - camX) * F, by = (pesca.by - camY) * F;
    const mao = { x: sx + olhando * 3 * c, y: sy - 6 * c }, ponta = { x: mao.x + olhando * 4 * c, y: mao.y - 5 * c };
    ctx.strokeStyle = "#6e4a2a"; ctx.lineWidth = Math.max(2, c * 0.6);
    ctx.beginPath(); ctx.moveTo(mao.x, mao.y); ctx.lineTo(ponta.x, ponta.y); ctx.stroke();
    const fis = fisgaMs(), fisgou = el > fis, puxa = Math.min(1, Math.max(0, (el - fis) / 700));
    const boia = { x: bx + (ponta.x - bx) * puxa,
      y: by + Math.sin(agora / (fisgou ? 60 : 300)) * c * (fisgou ? 1 : 0.4) + (ponta.y - by) * puxa };
    ctx.strokeStyle = "#eef0ff"; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(ponta.x, ponta.y); ctx.lineTo(boia.x, boia.y); ctx.stroke();
    if (!fisgou) { ctx.fillStyle = "#e04040"; ctx.fillRect(boia.x - c / 2, boia.y - c / 2, c, c * 0.5);
      ctx.fillStyle = "#fff"; ctx.fillRect(boia.x - c / 2, boia.y, c, c * 0.5); }
    else { ctx.font = `${Math.max(16, F * 3.5)}px sans-serif`; ctx.textAlign = "center"; ctx.fillText("🐟", boia.x, boia.y);
      ctx.fillStyle = "#ffcd50"; ctx.font = `bold ${Math.max(14, F * 3)}px monospace`; ctx.fillText("!", sx, sy - 14 * c); }
    logicaPesca(agora);
  }
  function logicaPesca(agora) {               // o banco sorteia o peixe e a linha volta (vale no 2D e no 3D)
    const el = agora - pesca.t0;
    if (el > fisgaMs() && pesca.req === undefined) pesca.req = logado() ? sb.rpc("pescar", { p_local: pesca.tipo, p_barco: modoBarcoPesca() })
      .then(r => r.error && /function|schema cache|p_barco/i.test(r.error.message || "") ? sb.rpc("pescar", { p_local: pesca.tipo }) : r) : null;   // banco ainda sem o pesca_loja.sql
    if (el > segVara() * 1000) terminarPesca();
  }

  // =====================================================================
  // ---------- 🛒 LOJA DE PESCA (pesca_loja.sql): barcos, varas e iscas, na Barraca do Peixe ----------
  // barco e vara SUBSTITUEM os de antes (não vão para a mochila); a isca gasta 1 por linha jogada
  // =====================================================================
  const PESCA_CAT = [
    { id: "bote", tipo: "barco", nome: "Bote a motor", e: "🚤", nivel: 1, preco: 300, raro: 0.03, menos: 0.2, vel: 1.5, d: "1,5x mais rápido no mar · +3% de peixe raro" },
    { id: "lancha", tipo: "barco", nome: "Lancha de pesca", e: "🛥️", nivel: 2, preco: 900, raro: 0.06, menos: 0.5, vel: 1.8, d: "1,8x mais rápido · +6% de raro · metade do lixo" },
    { id: "traineira", tipo: "barco", nome: "Traineira", e: "🚢", nivel: 3, preco: 2500, raro: 0.10, menos: 0.6, vel: 1.6, d: "Até 5 pessoas pescando juntas + 📻 rádio de voz · +10% de raro" },
    { id: "fibra", tipo: "vara", nome: "Vara de fibra", e: "🎣", nivel: 1, preco: 120, seg: 3.3, raro: 0.02, menos: 0.1, d: "O peixe morde mais rápido · +2% de raro" },
    { id: "carbono", tipo: "vara", nome: "Vara de carbono", e: "🎣", nivel: 2, preco: 400, seg: 2.8, raro: 0.04, menos: 0.25, d: "Mais rápida ainda · +4% de raro" },
    { id: "profissional", tipo: "vara", nome: "Vara profissional", e: "🎣", nivel: 3, preco: 1000, seg: 2.4, raro: 0.06, menos: 0.4, d: "A mais rápida da ilha · +6% de raro" },
    { id: "minhoca", tipo: "isca", nome: "Minhoca (20)", e: "🪱", nivel: 1, preco: 2, raro: 0.05, menos: 0.3, d: "+5% de raro · menos lixo" },
    { id: "camarao", tipo: "isca", nome: "Camarão (20)", e: "🦐", nivel: 2, preco: 4, raro: 0.10, menos: 0.6, d: "+10% de raro · bem menos lixo" },
    { id: "brilhante", tipo: "isca", nome: "Isca brilhante (20)", e: "✨", nivel: 3, preco: 8, raro: 0.18, menos: 1.0, d: "+18% de raro · sem lixo" }];
  const PADRAO_P = { barquinho: { id: "barquinho", nome: "Barquinho", e: "⛵", nivel: 0, raro: 0, menos: 0, vel: 1 }, simples: { id: "simples", nome: "Vara simples", e: "🎣", nivel: 0, seg: 3.8, raro: 0, menos: 0 } };
  const catP = id => PESCA_CAT.find(i => i.id === id) || PADRAO_P[id] || null;
  const equipVazio = () => ({ barco: "barquinho", vara: "simples", iscas: {}, isca_ativa: null });
  let equip = equipVazio(), equipLidoEm = 0;
  const demoEquip = () => JSON.parse(localStorage.getItem("ilha_pesca_demo") || "null") || equipVazio();
  async function lerEquip() {
    equipLidoEm = Date.now();
    if (logado()) { const { data, error } = await sb.rpc("meu_equip_pesca"); equip = !error && data ? data : equipVazio(); }
    else equip = modoDemo() ? demoEquip() : equipVazio();
    if (!equip.iscas) equip.iscas = {};
  }
  const segVara = () => (catP(equip.vara) || PADRAO_P.simples).seg || 3.8;
  const fisgaMs = () => (segVara() - 0.8) * 1000;               // o peixe morde 0,8 s antes de a linha voltar
  const VEL_BARCO = () => embarcado ? 1 : (catP(equip.barco) || PADRAO_P.barquinho).vel || 1;
  const modoBarcoPesca = () => embarcado ? "tripulante" : barco ? "meu" : "";
  function chancesPesca(tipo) {                                  // igual ao pescar() do pesca_loja.sql
    let lixo = tipo === "altomar" ? 0.05 : 0.08, raro = tipo === "altomar" ? 0.15 : 0.07, menos = 0;
    const v = catP(equip.vara) || PADRAO_P.simples; raro += v.raro; menos += v.menos;
    const mb = modoBarcoPesca();
    if (mb === "meu") { const b = catP(equip.barco) || PADRAO_P.barquinho; raro += b.raro; menos += b.menos; }
    else if (mb === "tripulante") { raro += 0.05; menos += 0.3; }
    const ia = equip.isca_ativa, resto = (equip.iscas || {})[ia] | 0;
    if (ia && resto > 0) { const i = catP(ia); raro += i.raro; menos += i.menos;
      if (modoDemo() && !logado()) { equip.iscas[ia] = resto - 1; localStorage.setItem("ilha_pesca_demo", JSON.stringify(equip)); } }
    return { lixo: lixo * Math.max(0, 1 - Math.min(menos, 1)), raro: Math.min(raro, 0.6) };
  }
  async function abrirLojaPesca() {
    refazerJanela = abrirLojaPesca; await lerEquip();
    const b = catP(equip.barco) || PADRAO_P.barquinho, v = catP(equip.vara) || PADRAO_P.simples, ia = equip.isca_ativa && catP(equip.isca_ativa);
    j2("🛒 Loja de pesca", `Seu barco: ${b.e} ${b.nome} · sua vara: ${v.nome} · isca: ${ia ? `${ia.e} ${ia.nome.replace(" (20)", "")} (${equip.iscas[equip.isca_ativa] | 0})` : "nenhuma"}. ` +
      "Barco e vara novos SUBSTITUEM os antigos e não ocupam a mochila. A isca gasta 1 cada vez que você joga a linha.");
    const ul = $("j2-lista"); ul.replaceChildren();
    if (!logado() && !modoDemo()) { ul.append(linha("Entre com o seu @ (botão 🔗) para comprar equipamento de pesca.", [])); return; }
    const comprar = async it => {
      if (it.tipo !== "isca" && !confirm(`Comprar ${it.e} ${it.nome} por ${fmt(it.preco)} 🪙? Ele substitui o seu ${it.tipo === "barco" ? "barco" : "vara"} atual.`)) return;
      if (logado()) { const { data, error } = await sb.rpc("comprar_pesca", { p_id: it.id }); if (error) throw error; equip = data; if (!souModerador()) { moedas = Number(data.moedas); hud(); } }
      else { if (moedas < it.preco) throw new Error("SEM_MOEDAS"); const e = demoEquip();
        if (it.tipo === "barco") e.barco = it.id; else if (it.tipo === "vara") e.vara = it.id; else { e.iscas[it.id] = (e.iscas[it.id] | 0) + 20; e.isca_ativa = e.isca_ativa || it.id; }
        moedas = Math.round((moedas - it.preco) * 100) / 100; localStorage.setItem("ilha_moedas_demo", moedas); localStorage.setItem("ilha_pesca_demo", JSON.stringify(e)); equip = e; hud(); }
      avisar(it.tipo === "isca" ? `${it.e} +20 ${it.nome.replace(" (20)", "")}! Já está na sua vara 🎣` : `${it.e} Você comprou: ${it.nome}! ${it.tipo === "barco" ? "Pegue o barco na beira da água ⛵" : "Já está na sua mão 🎣"}`, 4500);
      await abrirLojaPesca(); };
    for (const [tipo, titulo] of [["barco", "⛵ BARCOS"], ["vara", "🎣 VARAS"], ["isca", "🪱 ISCAS"]]) {
      ul.append(linha(titulo, []));
      const nivelAtual = tipo === "barco" ? b.nivel : tipo === "vara" ? v.nivel : -1;
      for (const it of PESCA_CAT.filter(i => i.tipo === tipo)) {
        const tem = tipo !== "isca" && it.nivel <= nivelAtual, qtd = tipo === "isca" ? equip.iscas[it.id] | 0 : 0;
        const bts = tem ? [] : [[`Comprar · ${fmt(it.preco)} 🪙`, () => comprar(it)]];
        if (tipo === "isca" && qtd > 0 && equip.isca_ativa !== it.id) bts.push(["Usar", async () => {
          if (logado()) { const { data, error } = await sb.rpc("usar_isca", { p_id: it.id }); if (error) throw error; equip = data; }
          else { const e = demoEquip(); e.isca_ativa = it.id; localStorage.setItem("ilha_pesca_demo", JSON.stringify(e)); equip = e; }
          await abrirLojaPesca(); }]);
        ul.append(linha(`${it.e} ${it.nome} · ${it.d}${tem ? (it.nivel === nivelAtual ? " · ✅ é o seu" : " · ✅ você tem um melhor") : ""}${tipo === "isca" ? ` · você tem ${qtd}${equip.isca_ativa === it.id ? " (em uso)" : ""}` : ""}`, bts));
      }
    }
  }

  // =====================================================================
  // ---------- 🚢 TRAINEIRA: até 5 pessoas no mesmo barco + 📻 rádio de voz (só pescando) ----------
  // O dono navega; quem está na areia perto pode embarcar (o capitão precisa estar na beira). Quem embarca vai junto e pesca de lá.
  // =====================================================================
  const LUGARES_TRAINEIRA = [[1.8, -3.0], [-1.8, 3.2], [-1.8, -3.0], [1.8, 3.2], [-1.8, 0.1]];   // [lado, frente] em relação ao barco; 0 = capitão (cada um na sua borda)
  function linhaBarco() {                                  // onde cai a boia: para fora da borda em que a pessoa está sentada
    const cap = embarcado && outros.get(embarcado.dono), ang = cap ? rumoDe(cap) : rumos.has(eu0Id()) ? rumos.get(eu0Id()) : (olhando === -1 ? -Math.PI / 2 : Math.PI / 2);
    const tr = !embarcado && equip.barco === "traineira", k = embarcado ? embarcado.lugar : 0;
    const lado = embarcado || tr ? Math.sign(LUGARES_TRAINEIRA[k][0]) : 1, base = tr ? posLugar(pos.x, pos.y, ang, 0) : pos;
    return { x: base.x + Math.cos(ang) * lado * 9, y: base.y - Math.sin(ang) * lado * 9 };
  }
  let embarcado = null;                                    // { dono, lugar, volta }
  const eu0Id = () => souId() || "eu";
  const rumoDe = o => rumos.has(o.id) ? rumos.get(o.id) : (o.ol === -1 ? -Math.PI / 2 : Math.PI / 2);
  const posLugar = (x, y, ang, k) => { const [lx, lz] = LUGARES_TRAINEIRA[k], s = Math.sin(ang), c = Math.cos(ang); return { x: x + s * lz + c * lx, y: y + c * lz - s * lx }; };
  const tripulantes = dono => [...outros.values()].filter(o => o.emb === dono && performance.now() - o.ts < 15000);
  const minhaTraineira = () => barco && !embarcado && equip.barco === "traineira";
  const naTraineira = () => !!(embarcado || minhaTraineira());
  function traineiraPerto() {                             // capitão com traineira na beira, com lugar livre
    if (embarcado || barco || sala || fute || pesca || trab || dirigindo) return null;
    for (const o of outros.values()) {
      if (!o.b || o.bt !== "traineira" || o.emb || o.sa || performance.now() - o.ts > 8000) continue;
      if (Math.hypot(o.rx - pos.x, o.ry - pos.y) > 20) continue;
      const usados = new Set(tripulantes(o.id).map(t => t.lg)); if (usados.size >= 4) continue;
      return { o, livre: [1, 2, 3, 4].find(k => !usados.has(k)), n: usados.size + 1 };
    }
    return null;
  }
  function embarcar() {
    const tp = traineiraPerto(); if (!tp) return;
    if (pescaAuto) pararPesca();
    embarcado = { dono: tp.o.id, lugar: tp.livre, volta: { x: pos.x, y: pos.y } };
    barco = true; alvo = null; dirigindo = false; forcar = true;
    avisar(`🚢 Você embarcou na traineira de ${nomeDe(tp.o.id)}! Toque em 🎣 Pescar quando ele parar · 📻 o rádio liga pescando`, 5500);
  }
  function desembarcar(msg, forca) {
    if (!embarcado) return;
    const terra = acharLugar(pos, false, forca ? 60 : 16);
    if (!terra && !forca) return avisar("🏝️ A traineira está longe da areia. Peça para o capitão chegar na beira para você descer.", 4000);
    if (pescaAuto) pararPesca(" "); pesca = null; desligarRadio(true);
    pos = terra || { ...embarcado.volta }; embarcado = null; barco = false; alvo = null; forcar = true;
    avisar(msg || "🏝️ Você desceu da traineira. Valeu pela pescaria!", 4000);
  }
  function seguirCapitao() {                               // a cada quadro: o tripulante vai junto com o barco do capitão
    if (!embarcado) return;
    const o = outros.get(embarcado.dono);
    if (!o || !o.b || o.bt !== "traineira" || performance.now() - o.ts > 25000) return desembarcar("🏝️ O capitão saiu da traineira: você voltou para a areia.", true);
    const p = posLugar(o.rx, o.ry, rumoDe(o), embarcado.lugar); pos.x = p.x; pos.y = p.y; barco = true;
  }
  // ---------- 📻 rádio da traineira: todos que estão pescando no mesmo barco se ouvem (WebRTC, um com cada) ----------
  let radio = null;                                        // { stream, pcs: Map(id -> {pc, audio}), visto: Map(id -> ts) }
  const radioPode = () => naTraineira() && pescaAuto && !!souId() && conectado;
  const meuBarcoId = () => embarcado ? embarcado.dono : souId();
  async function ligarRadio() {
    if (radio) return desligarRadio();
    if (!radioPode()) return avisar("📻 O rádio da traineira só funciona PESCANDO dentro dela (e com o seu @ entrado).", 4500);
    if (!confirm("Ligar o rádio da traineira? Quem está pescando com você no barco vai ouvir a sua voz AO VIVO, e você ouve eles. Nada é gravado.")) return;
    let stream;
    try {
      if (modoDemo() && qsDemo.get("micfake")) { const ac = new AudioContext(), os = ac.createOscillator(), dest = ac.createMediaStreamDestination(); os.frequency.value = 330; os.connect(dest); os.start(); stream = dest.stream; }
      else stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
    } catch (e) { return avisar("📻 Não deu para usar o microfone (permissão negada ou o aparelho não tem microfone).", 5000); }
    radio = { stream, pcs: new Map(), visto: new Map() }; forcar = true;
    mandarVoz("bv-on", { id: souId(), dono: meuBarcoId() });
    avisar("📻 Rádio LIGADO! A tripulação que está pescando ouve você ao vivo 🎣", 4500);
  }
  function fecharPeer(id) { const p = radio && radio.pcs.get(id); if (!p) return; try { p.pc.close(); } catch (e) { } if (p.audio) p.audio.srcObject = null; radio.pcs.delete(id); }
  function desligarRadio(quieto) {
    if (!radio) return; for (const id of [...radio.pcs.keys()]) fecharPeer(id);
    radio.stream.getTracks().forEach(t => t.stop()); radio = null; mandarVoz("bv-fim", { id: souId() }); forcar = true;
    if (!quieto) avisar("📻 Rádio desligado.", 2500);
  }
  function novoPeer(id) {
    const pc = new RTCPeerConnection({ iceServers: ICE_SERVIDORES }), audio = new Audio(); audio.autoplay = true;
    radio.stream.getTracks().forEach(t => pc.addTrack(t, radio.stream));
    pc.ontrack = e => { audio.srcObject = e.streams[0]; audio.play().catch(() => { }); };
    pc.onicecandidate = e => { if (e.candidate) mandarVoz("bv-ice", { de: souId(), para: id, c: e.candidate.toJSON() }); };
    pc.onconnectionstatechange = () => { if (["failed", "closed"].includes(pc.connectionState)) fecharPeer(id); };
    radio.pcs.set(id, { pc, audio }); return pc;
  }
  async function aoRadioOn(m) {                            // outro tripulante com o rádio ligado
    if (!radio || !m || !idValido(m.id) || m.id === souId() || banidos.has(m.id) || m.dono !== meuBarcoId()) return;
    radio.visto.set(m.id, Date.now());
    if (radio.pcs.has(m.id) || radio.pcs.size >= 4 || !(souId() < m.id)) return;      // quem tem o id menor chama
    const pc = novoPeer(m.id);
    try { await pc.setLocalDescription(await pc.createOffer()); mandarVoz("bv-oferta", { de: souId(), para: m.id, dono: meuBarcoId(), sdp: pc.localDescription.sdp }); } catch (e) { fecharPeer(m.id); }
  }
  async function aoRadioOferta(m) {
    if (!radio || !m || m.para !== souId() || !idValido(m.de) || banidos.has(m.de) || m.dono !== meuBarcoId() || typeof m.sdp !== "string" || m.sdp.length > 20000) return;
    fecharPeer(m.de); const pc = novoPeer(m.de); radio.visto.set(m.de, Date.now());
    try { await pc.setRemoteDescription({ type: "offer", sdp: m.sdp }); await pc.setLocalDescription(await pc.createAnswer());
      mandarVoz("bv-resposta", { de: souId(), para: m.de, sdp: pc.localDescription.sdp }); } catch (e) { fecharPeer(m.de); }
  }
  async function aoRadioResposta(m) {
    if (!radio || !m || m.para !== souId() || typeof m.sdp !== "string" || m.sdp.length > 20000) return;
    const p = radio.pcs.get(m.de); if (p) try { await p.pc.setRemoteDescription({ type: "answer", sdp: m.sdp }); } catch (e) { }
  }
  async function aoRadioIce(m) { if (!radio || !m || m.para !== souId() || !m.c) return; const p = radio.pcs.get(m.de); if (p) try { await p.pc.addIceCandidate(m.c); } catch (e) { } }
  function aoRadioFim(m) { if (radio && m && radio.pcs.has(m.id)) fecharPeer(m.id); }
  setInterval(() => {                                      // o rádio só vale pescando na traineira; quem sumiu sai da conversa
    if (!radio) return;
    if (!radioPode()) return desligarRadio(!naTraineira());
    mandarVoz("bv-on", { id: souId(), dono: meuBarcoId() });
    for (const [id, ts] of radio.visto) if (Date.now() - ts > 12000) { radio.visto.delete(id); fecharPeer(id); }
  }, 4000);
  function botoesTraineira() {
    const tp = traineiraPerto(), be = $("embarcar"), bd = $("desembarcar"), br = $("radio");
    be.hidden = !tp; if (tp) be.textContent = `🚢 Embarcar na traineira de ${nomeDe(tp.o.id)} (${tp.n}/5)`;
    bd.hidden = !embarcado || !!pesca;
    br.hidden = !(radio || radioPode());
    br.textContent = radio ? `📻 Desligar o rádio${radio.pcs.size ? ` (${radio.pcs.size} na linha)` : ""}` : "📻 Ligar o rádio da traineira";
  }
  $("embarcar").onclick = embarcar;
  $("desembarcar").onclick = () => desembarcar();
  $("radio").onclick = ligarRadio;
  $("lojapesca").onclick = () => { if (naBarraca()) abrirLojaPesca(); };

  // =====================================================================
  // ---------- 👮 ENQUADRO: o Policial e a GCM abordam alguém e pedem o documento (só na tela de quem participa) ----------
  // Polícia chega perto (até 20 passos) → "👮 Enquadro" → a pessoa fica de mãos na cabeça e mostra o documento (RG da ilha) →
  // o policial vê o documento e a revista da mochila, pode apreender até 5 itens (enquadro.sql) e libera. Proibido recusar (11/12).
  // =====================================================================
  // só Policial e GCM EM SERVIÇO (patrulha ligada na Delegacia); fora da rota, nem eles nem a moderação
  const souPolicia = () => !!(trab && trab.patrulha && ["policial", "gcm"].includes(trab.patrulha.k) && (["policial", "gcm"].includes(chaveProf()) || souModerador()));   // 11/12: moderação em patrulha também
  const enqFeitos = new Map(), enqStatus = new Map(), enqPend = new Map();   // enqPend: id -> { t, doc, rec } (para a prisão)         // enqStatus: id -> { ok, motivo } (a revista foi liberada no servidor?)                              // id -> quando abordei (1 vez por minuto por pessoa)
  let abordado = null, enqRecebidos = [];                    // abordado = { de, nome, ate }
  function suspeitoPerto() {
    if (!souPolicia() || barco || fute || pesca || !souId()) return null;
    let melhor = null, dm = sala ? 30 : 20;                      // 11/12: raio maior (antes 8) e também DENTRO dos lugares (mesma sala)
    for (const o of outros.values()) {
      if ((sala ? o.sa !== sala.id : !!o.sa) || o.emb || !nomesOn[o.id] || performance.now() - o.ts > 15000) continue;
      const d = Math.hypot(o.rx - pos.x, o.ry - pos.y); if (d < dm) { dm = d; melhor = o; }
    }
    return melhor;
  }
  function darEnquadro() {
    const o = suspeitoPerto(); if (!o) return;
    const t = enqFeitos.get(o.id); if (t && Date.now() - t < 60000) return avisar(`👮 Você já abordou ${nomeDe(o.id)} agora há pouco. Espere 1 minuto.`, 3500);
    enqFeitos.set(o.id, Date.now()); enqPend.set(o.id, { t: Date.now(), doc: false, rec: false });
    mandarVoz("enq", { de: souId(), para: o.id, n: nome });
    atividade = { e: "👮", ate: performance.now() + 8000 }; forcar = true;
    avisar(`👮 ENQUADRO! Você abordou ${nomeDe(o.id)} e pediu o documento. Aguarde ele mostrar 🪪`, 4500);
  }
  function aoEnquadro(m) {
    if (!m || m.para !== souId() || !idValido(m.de) || banidos.has(m.de)) return;
    const agora = Date.now(); enqRecebidos = enqRecebidos.filter(t => agora - t < 60000);
    if (enqRecebidos.length >= 3) return; enqRecebidos.push(agora);                       // contra abuso: no máximo 3 por minuto
    const nm = (nomesOn[m.de] && nomesOn[m.de].nome) || (typeof m.n === "string" ? m.n.slice(0, 20) : "Policial");
    abordado = { de: m.de, nome: nm, ate: agora + 90000 };
    atividade = { e: "🙌", ate: Infinity }; alvo = null; forcar = true;
    if (logado()) sb.rpc("aceitar_enquadro", { p_policial: m.de }).then(({ data, error }) =>       // libera a revista da mochila (enquadro.sql) e avisa o policial
      mandarVoz("enq-ok", { de: souId(), para: m.de, ok: !error && !!(data && data.ok), motivo: error ? "servidor" : data && data.motivo || "" }), () => { });
    else mandarVoz("enq-ok", { de: souId(), para: m.de, ok: false, motivo: modoDemo() ? "demo" : "visitante" });
    avisar(`🚨 ENQUADRO! ${nm} está te abordando: mãos na cabeça 🙌`, 7000);
    refazerJanela = null;
    j2("🚨 ENQUADRO!", `${nm} (polícia em serviço) está te abordando. 🙌 Mãos na cabeça! É PROIBIDO RECUSAR ENQUADRO: você fica parado até ser liberado e a mochila pode ser revistada.`);
    const ul = $("j2-lista"); ul.replaceChildren();
    ul.append(linha("🪪 Mostre o documento para o policial", [["🪪 Mostrar documento", () => { mostrarDocumento(); $("janela2").hidden = true; }]]));
    ul.append(linha("🙅 Recusar (o policial pode te PRENDER: fiança de 400 🪙)", [["🙅 Me recuso", () => recusarDocumento()]]));
  }
  function recusarDocumento() {
    if (!abordado || abordado.mostrou) return; abordado.recusou = true;
    if (logado()) sb.rpc("recusar_documento").then(() => { }, () => { });
    mandarVoz("enq-rec", { de: souId(), para: abordado.de });
    $("janela2").hidden = true; avisar(`🙅 Você se recusou a mostrar o documento. ${abordado.nome} pode te prender!`, 5000);
  }
  function mostrarDocumento() {
    if (!abordado || abordado.mostrou) return;
    const peixes = itens.filter(it => precoPeixe(it.item) > 0).reduce((a, it) => a + it.qtd, 0);
    const outrosItens = itens.filter(it => precoPeixe(it.item) <= 0).slice(0, 6).map(it => `${it.emoji} ${it.item}${it.qtd > 1 ? " ×" + it.qtd : ""}`);
    const mi = meuInsta(), num = mi ? dados.moradores.findIndex(x => (x.insta || "").toLowerCase() === mi) + 1 : 0, mr = mi && porInsta[mi];
    const doc = { nome, insta: mi || "", num, desde: mr && mr.desde ? mr.desde : mr && mr.novo ? "cadastro pelo site" : "", prof: profissao || "", prof2: profissao2 || "", cargo: cargo || "", bairro: (b => b ? b.charAt(0) + b.slice(1).toLowerCase() : "")(meuBairro || (mr && mr.bairro) || ""),
      peixes, itens: outrosItens, veic: dirigindo && meuVeiculo() ? meuVeiculo().item : "",
      mochila: itens.slice(0, 30).map(it => [String(it.item).slice(0, 40), String(it.emoji || "📦").slice(0, 8), it.qtd | 0]) };
    mandarVoz("doc", { de: souId(), para: abordado.de, doc });
    if (logado()) sb.rpc("mostrei_documento").then(() => { }, () => { });
    avisar(`🪪 Você mostrou o documento para ${abordado.nome}. Aguarde ser liberado 👮`, 4000);
    abordado.mostrou = true;
  }
  function aoDocumento(m) {
    if (!m || m.para !== souId() || !idValido(m.de) || !m.doc || typeof m.doc !== "object" || !enqFeitos.has(m.de)) return;
    const d = m.doc, tx = v => typeof v === "string" ? v.slice(0, 40) : "", nm = nomeDe(m.de);
    const pd = enqPend.get(m.de); if (pd) pd.doc = true;
    const lista = Array.isArray(d.itens) ? d.itens.slice(0, 6).map(tx) : [];
    j2(`🪪 Documento de ${tx(d.nome) || nm}`, "RG da Ilha Pixel · documento de brincadeira, só você está vendo");
    const ul = $("j2-lista"); ul.replaceChildren();
    ul.append(linha(`👤 Nome: ${tx(d.nome) || nm}${d.insta ? ` · ${tx(d.insta)}` : " · sem @ (visitante)"}`, []));
    if ((d.num | 0) > 0) ul.append(linha(`🆔 ${d.num | 0}º cidadão da ilha${d.desde ? ` · na cidade desde ${tx(d.desde)}` : ""}`, []));
    ul.append(linha(`💼 Profissão: ${tx(d.prof) || "não informada"}${d.prof2 ? ` e ${tx(d.prof2)}` : ""}${d.cargo && d.cargo !== d.prof ? ` · cargo: ${tx(d.cargo)}` : ""}`, []));
    ul.append(linha(`🏘️ Bairro: ${tx(d.bairro) || "não mora na ilha"}`, []));
    if (d.veic) { const lm = linha(`🚗 Dirigindo: ${tx(d.veic)}`, [["📸 Multa de velocidade · 30 🪙", () => multar(m.de, nm, lm)]]); ul.append(lm); }
    const st = enqStatus.get(m.de);
    if (st && !st.ok && st.motivo !== "demo") ul.append(linha(st.motivo === "recente" ? "⚠️ A mochila dessa pessoa já foi revistada há menos de 10 minutos: não dá para apreender agora."
      : st.motivo === "visitante" ? "⚠️ Essa pessoa é visitante (sem @): não dá para apreender." : "⚠️ O servidor não liberou a revista (o SQL do enquadro foi rodado?).", []));
    const moch = Array.isArray(d.mochila) ? d.mochila.slice(0, 30).filter(x => Array.isArray(x) && typeof x[0] === "string") : null;
    if (!moch) ul.append(linha(`🔍 Revista: ${(d.peixes | 0) ? `${d.peixes | 0} peixe(s)` : "nenhum peixe"}${lista.length ? ` · ${lista.join(", ")}` : ""}`, []));
    else {
      ul.append(linha(`🔍 Revista da mochila (${moch.length ? "toque em 🫳 para apreender, até 5 itens: vão para o depósito da Delegacia" : "vazia"})`, []));
      for (const [it, em, q] of moch) { const proib = /#/.test(it) || it === "Trator limpa-neve", li = linha(`${tx(em)} ${tx(it)}${(q | 0) > 1 ? " ×" + (q | 0) : ""}${proib ? " · não pode ser apreendido" : ""}`, proib ? [] : [["🫳 Apreender", () => apreender(m.de, it, em, nm, li, q | 0)]]);
        ul.append(li); } }
    ul.append(linha("Tudo certo?", [["✅ Liberar", () => { mandarVoz("lib", { de: souId(), para: m.de }); $("janela2").hidden = true; avisar(`✅ ${nm} foi liberado(a). Bom trabalho, policial! 👮`, 3500); }]]));
  }
  async function apreender(alvoId, item, em, nm, li, q) {        // 11/12: o policial leva 1 unidade do item para a mochila dele (enquadro.sql)
    const sp = li && li.querySelector("span"), bt = li && li.querySelector("button");
    const msg = (t, ok) => { $("j2-erro").textContent = t; $("j2-erro").style.color = ok ? "#7dff9a" : ""; avisar(t, 4000);   // aparece dentro da janela (o aviso do topo fica atrás dela)
      if (sp) { sp.textContent = t; sp.style.color = ok ? "#7dff9a" : "#ff8a8a"; sp.style.fontWeight = "bold"; } };
    msg("⏳ Apreendendo...", true);
    const feito = n => { li.apr = (li.apr || 0) + 1; const resta = (q || 1) - li.apr;
      msg(`✅ APREENDIDO: ${em} ${item}${li.apr > 1 ? " ×" + li.apr : ""} · foi para o depósito da Delegacia 🗃️${n ? ` (${n}/5)` : ""}`, true);
      if (bt && resta <= 0) bt.remove(); };
    try {
      if (logado()) { const { data, error } = await sb.rpc("apreender_item", { p_alvo: alvoId, p_item: item }); if (error) throw error;
        feito(data.levados); }
      else if (modoDemo()) feito(0);
      else throw new Error("ENTRE");
      mandarVoz("apr", { de: souId(), para: alvoId, item: String(item).slice(0, 40), em: String(em).slice(0, 8) });
    } catch (e) { const t = String(e && e.message || e); console.warn("[apreender]", e);
      msg("⚠️ " + (t.includes("RECENTE") ? "A mochila dessa pessoa já foi revistada há menos de 10 minutos." : t.includes("LIMITE") ? "Você já apreendeu 5 itens neste enquadro." : t.includes("SEM_ENQUADRO") ? "Esse enquadro já acabou (3 min) ou a pessoa não está no jogo com o @." : t.includes("MOCHILA") ? "Sua mochila está cheia." : t.includes("SEM_ITEM") ? "Ela não tem mais esse item." : t.includes("PROIBIDO") ? "Esse item não pode ser apreendido." : t.includes("function") ? "O SQL do enquadro ainda não foi rodado no servidor." : erroLoja(e))); }
  }
  async function aoApreendido(m) {
    if (!m || m.para !== souId() || !abordado || abordado.de !== m.de || typeof m.item !== "string") return;
    const veic = !!VEIC[m.item];
    avisar(`👮 ${abordado.nome} apreendeu: ${String(m.em || "").slice(0, 8)} ${m.item.slice(0, 40)} · foi para o depósito da Delegacia (retire lá por ${veic ? 50 : 40} 🪙)`, 7000);
    await lerMochila();
    if (veic && dirigindo && meuVeiculo() && meuVeiculo().item === m.item && !itens.some(it => it.item === m.item)) { dirigindo = false; forcar = true; }
  }
  async function multar(alvoId, nm, li) {
    const sp = li && li.querySelector("span"), bt = li && li.querySelector("button");
    const msg = (t, ok) => { $("j2-erro").textContent = t; $("j2-erro").style.color = ok ? "#7dff9a" : ""; avisar(t, 4000);
      if (sp) { sp.textContent = t; sp.style.color = ok ? "#7dff9a" : "#ff8a8a"; sp.style.fontWeight = "bold"; } };
    msg("⏳ Aplicando a multa...", true);
    try {
      let v = 30;
      if (logado()) { const { data, error } = await sb.rpc("multar", { p_alvo: alvoId }); if (error) throw error; v = Number(data.valor); }
      else if (!modoDemo()) throw new Error("ENTRE");
      mandarVoz("multa", { de: souId(), para: alvoId, v });
      msg(`✅ MULTA APLICADA: ${v} 🪙 para ${nm}. Até pagar na Delegacia, não pode dirigir 🚫🚗`, true); if (bt) bt.remove();
    } catch (e) { const t = String(e && e.message || e);
      msg("⚠️ " + (t.includes("JA_MULTOU") ? "Você já multou essa pessoa neste enquadro." : t.includes("PROIBIDO") ? "A moderação não leva multa." : t.includes("SEM_ENQUADRO") ? "Esse enquadro já acabou (3 min)." : t.includes("function") ? "O SQL do enquadro 2 ainda não foi rodado." : erroLoja(e))); }
  }
  function aoMulta(m) {
    if (!m || m.para !== souId() || !idValido(m.de)) return;
    const v = Math.max(0, Math.min(30, Number(m.v) || 0));
    if (logado()) lerMultas(); else if (modoDemo()) { multaPend += v; localStorage.setItem("ilha_multa_demo", multaPend); }
    if (dirigindo && !(trab && trab.patrulha)) { dirigindo = false; forcar = true; }
    $("janela2").hidden = true;
    avisar(`📸 MULTA DE VELOCIDADE de ${nomeDe(m.de)}: ${v} 🪙. Você não pode dirigir até pagar na Delegacia (🗃️ Depósito e multas)`, 8000);
  }
  // multas pendentes: sem pagar na Delegacia, não dirige (multas.sql)
  let multaPend = /[?&]demo=/.test(location.search) ? +(localStorage.getItem("ilha_multa_demo") || 0) : 0;   // (modoDemo ainda não existe aqui)
  async function lerMultas() { if (!logado()) return; const { data, error } = await sb.rpc("minhas_multas"); if (!error && data) multaPend = Number(data.total) || 0; }
  setTimeout(lerMultas, 3500); setInterval(lerMultas, 60000);
  // ---------- 🚔 PRISÃO: recusou o documento → cela da Delegacia; solto pagando 400 de fiança ou em 15 min (enquadro2.sql) ----------
  let presoAte = 0;
  async function lerPreso() {
    if (!logado()) return;
    const { data, error } = await sb.rpc("meu_preso"); if (error || !data) return;
    const era = estouPreso();
    presoAte = data.preso ? Date.now() + (Date.parse(data.ate) - Date.parse(data.agora)) : 0;
    if (era && !presoAte) soltar("🔓 Você foi solto(a)! Está livre 🏝️");
  }
  setTimeout(lerPreso, 3000); setInterval(lerPreso, 30000);
  const estouPreso = () => presoAte > Date.now();
  function irCela() {
    const def = SALAS.delegacia; if (!def) return;
    const lg = lugares.find(l => l.nome === "Delegacia");
    if (!sala || sala.id !== "delegacia") {
      if (sala) sairSala(true);
      sala = { id: "delegacia", def, lugar: "Delegacia", dono: null, mundo: lg ? { x: (lg.x0 + lg.x1) / 2, y: lg.y1 + 3 } : { ...pos } }; }
    if (trab) trab = null; dirigindo = false; sentado = null; abordado = null;
    pos = { x: def.cela.dentro[0], y: def.cela.dentro[1] }; alvo = null; atividade = { e: "🔒", ate: Infinity }; forcar = true;
  }
  async function prender(alvoId) {
    const nm = nomeDe(alvoId);
    try {
      if (logado()) { const { error } = await sb.rpc("prender", { p_alvo: alvoId }); if (error) throw error; }
      else if (!modoDemo()) throw new Error("ENTRE");
      enqPend.delete(alvoId); mandarVoz("preso", { de: souId(), para: alvoId });
      avisar(`🚔 ${nm} foi PRESO(A) por recusar o documento! Está na cela da Delegacia (fiança 400 🪙)`, 5000);
    } catch (e) { const t = String(e && e.message || e);
      avisar("⚠️ " + (t.includes("MOSTROU") ? "A pessoa mostrou o documento: não dá para prender." : t.includes("ESPERE") ? "Dê 15 segundos para a pessoa mostrar o documento." : t.includes("SEM_ENQUADRO") ? "Esse enquadro já acabou (3 min)." : t.includes("function") ? "O SQL do enquadro 2 ainda não foi rodado." : erroLoja(e)), 4500); }
  }
  async function aoPreso(m) {
    if (!m || m.para !== souId() || !idValido(m.de)) return;
    if (logado()) await lerPreso(); else if (modoDemo()) presoAte = Date.now() + 15 * 60000;
    if (!estouPreso()) return;
    $("janela2").hidden = true; irCela();
    avisar(`🚔 Você foi PRESO(A) por ${nomeDe(m.de)} (recusou o documento). Fiança: 400 🪙 ou espere 15 minutos.`, 8000);
  }
  async function pagarFianca() {
    if (!confirm("Pagar a fiança de 400 🪙 e sair da cela?")) return;
    try {
      if (logado()) { const { data, error } = await sb.rpc("pagar_fianca"); if (error) throw error; moedas = Number(data.moedas); }
      else if (modoDemo()) { if (moedas < 400) throw new Error("SEM_MOEDAS"); moedas -= 400; localStorage.setItem("ilha_moedas_demo", moedas); }
      presoAte = 0; hud(); soltar("💰 Fiança paga! Você está livre. Comporte-se 👮");
    } catch (e) { avisar("⚠️ " + (String(e && e.message || e).includes("SEM_MOEDAS") ? "A fiança é 400 🪙 e você não tem o suficiente. Espere o tempo acabar." : erroLoja(e)), 5000); }
  }
  function soltar(txt) {
    if (sala && sala.id === "delegacia") { pos = { x: sala.def.cela.fora[0], y: sala.def.cela.fora[1] }; }
    if (atividade && atividade.e === "🔒") atividade = null; forcar = true; avisar(txt, 5000);
  }
  function botoesPrisao() {
    const f = $("fianca");
    if (presoAte && !estouPreso()) { presoAte = 0; soltar("🔓 Você cumpriu a pena e foi solto(a)!"); }
    if (estouPreso() && (!sala || sala.id !== "delegacia")) irCela();
    f.hidden = !estouPreso();
    if (estouPreso()) { const s = Math.ceil((presoAte - Date.now()) / 1000); f.textContent = `🔒 Preso · solto em ${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")} · 💰 Pagar fiança 400 🪙`; }
    const tv = $("trocar-viatura"), pt = trab && trab.patrulha;      // 🏍️ patrulha de moto (Polícia e GCM)
    tv.hidden = !pt || !!sala || pt.k === "seguranca"; if (!tv.hidden) tv.textContent = pt.moto ? `${PATRULHA[pt.k].e} Trocar para a viatura` : "🏍️ Trocar para a moto (ROCAM)";
    const pb = $("prender"); let quem = null;                        // policial: a pessoa recusou ou não mostrou em 15 s
    for (const [id, p] of enqPend) { if (Date.now() - p.t > 180000 || p.doc) { enqPend.delete(id); continue; } if (p.rec || Date.now() - p.t > 15000) { quem = id; break; } }
    pb.hidden = !quem || !souPolicia(); if (!pb.hidden) { pb.textContent = `🚔 Prender ${nomeDe(quem)} (${enqPend.get(quem).rec ? "recusou" : "não mostrou"} o documento)`; pb.dataset.id = quem; }
  }
  $("prender").onclick = () => prender($("prender").dataset.id);
  $("trocar-viatura").onclick = () => { if (!(trab && trab.patrulha)) return; trab.patrulha.moto = !trab.patrulha.moto; dirigindo = true; forcar = true;
    avisar(trab.patrulha.moto ? "🏍️ Patrulha de MOTO (ROCAM): mais rápida e entra nas vielas!" : `${PATRULHA[trab.patrulha.k].e} De volta à ${PATRULHA[trab.patrulha.k].viatura}`, 3500); };
  $("fianca").onclick = pagarFianca;
  async function abrirPresos() {                                   // 🔑 só o moderador Juninho (soltar_presos.sql)
    refazerJanela = abrirPresos;
    j2("🔑 Presos da Delegacia", "Só o moderador Juninho vê esta lista. Toque em Soltar para liberar um preso na hora (sem fiança).");
    const ul = $("j2-lista"); ul.replaceChildren();
    if (!logado()) return ul.append(linha("Entre com o seu @ para ver os presos.", []));
    const { data, error } = await sb.rpc("lista_presos");
    if (error) return ul.append(linha("⚠️ " + (String(error.message).includes("SO_JUNINHO") ? "Só o moderador Juninho solta presos." : "Rode o soltar_presos.sql no Supabase."), []));
    if (!data.length) return ul.append(linha("✅ Nenhum preso agora.", []));
    for (const p of data) { const s = Math.max(0, Math.ceil((Date.parse(p.ate) - Date.now()) / 1000));
      ul.append(linha(`🔒 ${p.insta || "visitante"} · solto em ${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`, [["🔓 Soltar", async () => {
        const r = await sb.rpc("soltar_preso", { p_user: p.id }); if (r.error) throw r.error;
        mandarVoz("solto", { de: souId(), para: p.id }); avisar(`🔓 ${p.insta || "O preso"} foi solto(a) pela moderação`, 3500); await abrirPresos(); }]])); }
  }
  async function aoSolto(m) {
    if (!m || m.para !== souId() || !idValido(m.de)) return;
    await lerPreso();                                              // se saiu da lista, o lerPreso já solta e avisa
  }
  async function abrirDeposito() {
    refazerJanela = abrirDeposito;
    j2("🗃️ Depósito e multas", "Multas: pague para voltar a dirigir. Itens apreendidos pela polícia ficam aqui. Para retirar: veículo 50 🪙, outro item 40 🪙 (a pilha inteira). O dinheiro sai de circulação.");
    const ul = $("j2-lista"); ul.replaceChildren();
    if (!logado()) return ul.append(linha("Entre com o seu @ (botão 🔗) para ver seus itens apreendidos.", []));
    await lerMultas();
    if (multaPend > 0) ul.append(linha(`📸 Multas de velocidade: ${multaPend} 🪙 (sem pagar, não dá para dirigir)`, [[`Pagar ${multaPend} 🪙`, async () => {
      if (!confirm(`Pagar ${multaPend} 🪙 de multas?`)) return;
      const r = await sb.rpc("pagar_multas"); if (r.error) throw r.error;
      moedas = Number(r.data.moedas); multaPend = 0; hud(); avisar("✅ Multas pagas! Você já pode dirigir de novo 🚗", 4500); await abrirDeposito(); }]]));
    else ul.append(linha("✅ Nenhuma multa para pagar.", []));
    const { data, error } = await sb.rpc("meus_apreendidos"); if (error) return ul.append(linha("⚠️ O depósito ainda não está ligado no servidor.", []));
    if (!data.length) return ul.append(linha("✅ Nada seu foi apreendido. Continue andando na linha 😄", []));
    for (const a of data) ul.append(linha(`${a.emoji} ${a.item}${a.qtd > 1 ? " ×" + a.qtd : ""}`, [[`Retirar · ${a.preco} 🪙`, async () => {
      if (!confirm(`Retirar ${a.item}${a.qtd > 1 ? " ×" + a.qtd : ""} por ${a.preco} 🪙?`)) return;
      const r = await sb.rpc("retirar_apreendido", { p_id: a.id }); if (r.error) throw r.error;
      moedas = Number(r.data.moedas); hud(); await lerMochila(); avisar(`✅ ${a.emoji} ${a.item} voltou para a sua mochila 🎒`, 4000); await abrirDeposito(); }]]));
  }
  function aoLiberado(m) {
    if (!m || m.para !== souId() || !abordado || abordado.de !== m.de) return;
    avisar(`✅ ${abordado.nome} te liberou! Documento em ordem. Bom passeio 🏝️`, 4000);
    abordado = null; if (atividade && atividade.e === "🙌") atividade = null; forcar = true;
  }
  function fimAbordagem() { abordado = null; if (atividade && atividade.e === "🙌") atividade = null; forcar = true; avisar("✅ O enquadro terminou. Pode seguir 🏝️", 3500); }
  function botoesPolicia() {
    const sp = suspeitoPerto(), b = $("abordar"), md = $("mostrardoc");
    b.hidden = !sp; if (sp) b.textContent = `👮 Enquadro: pedir documento de ${nomeDe(sp.id)}`;
    if (abordado && Date.now() > abordado.ate) fimAbordagem();
    md.hidden = !abordado || !!abordado.mostrou; if (abordado) md.textContent = `🪪 Mostrar documento para ${abordado.nome}`;
  }
  $("abordar").onclick = darEnquadro;
  $("mostrardoc").onclick = mostrarDocumento;

  // ---------- mochila e lojas (no servidor; em localhost com ?demo= guarda só no aparelho, para testes) ----------
  const logado = () => !!(sb && eu && apelido);
  const modoDemo = () => !!demo && ["localhost", "127.0.0.1"].includes(location.hostname);
  if (modoDemo()) window.__avisar = avisar;
  if (modoDemo()) window.__outros = () => [...outros.values()].map(o => ({ id: o.id, b: o.b, bt: o.bt, emb: o.emb, lg: o.lg, x: Math.round(o.rx), y: Math.round(o.ry) }));   // só no PC (gravar tutoriais)
  let itens = [], produtos = null;
  const demoMochila = () => JSON.parse(localStorage.getItem("ilha_mochila_demo") || "[]");
  const salvarDemo = l => localStorage.setItem("ilha_mochila_demo", JSON.stringify(l));
  function demoDar(item, emoji) { const l = demoMochila(), i = l.find(x => x.item === item);
    if (l.reduce((a, x) => a + x.qtd, 0) >= mochilaMax) throw new Error("MOCHILA_CHEIA");
    if (i) i.qtd++; else l.push({ item, emoji, qtd: 1 }); salvarDemo(l); }
  const erroLoja = e => { const m = String(e && e.message || e);
    return m.includes("SEM_MOEDAS") ? "Moedas insuficientes. Trabalhe mais um pouco! 💼" : m.includes("MOCHILA_CHEIA") ? `Sua mochila está cheia (${mochilaMax} itens). Descarte alguma coisa ou aumente a mochila 🎒`
      : m.includes("ENTRE") ? "Entre no fórum primeiro." : m.includes("CEDO") ? "Calma, o peixe ainda não mordeu." : m.includes("function") || m.includes("relation") ? "A loja ainda não está ligada no servidor." : m; };
  async function lerMochila() {
    if (logado()) { const r = await sb.from("inventario").select("item,emoji,qtd").eq("user_id", eu.id).order("item"); itens = r.error ? [] : r.data; }
    else if (modoDemo()) itens = demoMochila();
    else itens = [];
    hud();
    if (Date.now() - equipLidoEm > 60000) lerEquip();
    if (logado() && !lerMochila.visual) { lerMochila.visual = true; lerVisual(); }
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
    if (modoDemo() && !produtos.some(p => p.loja === "shop_roupas"))      // só para testar no PC
      produtos = produtos.concat([["Boné vermelho", "🧢", 20], ["Óculos escuros", "🕶️", 25], ["Chapéu de praia", "👒", 30], ["Fone de ouvido", "🎧", 40], ["Coroa dourada", "👑", 150],
        ["Touca de lã", "🧶", 25], ["Laço de cabelo", "🎀", 20], ["Chapéu de cowboy", "🤠", 45], ["Óculos de grau", "👓", 20], ["Cordão de ouro", "📿", 80], ["Regata de praia", "🎽", 15],
        ["Camisa do Avaí", "👕", 35], ["Camisa havaiana", "🌺", 40], ["Moletom com capuz", "🧥", 50], ["Vestido florido", "👗", 55], ["Jaqueta jeans", "🥼", 60], ["Terno elegante", "🤵", 120]]
        .map(([nome, emoji, preco], k) => ({ id: "demo_rou" + k, loja: "shop_roupas", nome, emoji, preco, fome: 0, sede: 0 })));
    if (modoDemo() && !produtos.some(p => p.loja === "tattoo"))      // só para testar no PC
      produtos = produtos.concat([["tat_coracao", "Tatuagem de coração", "❤️", 15], ["tat_ancora", "Tatuagem de âncora", "⚓", 15], ["tat_caveira", "Tatuagem de caveira", "💀", 30], ["tat_dragao", "Tatuagem de dragão", "🐉", 60]]
        .map(([id, nome, emoji, preco]) => ({ id, loja: "tattoo", nome, emoji, preco, fome: 0, sede: 0 })));
    if (modoDemo() && !produtos.some(p => p.loja === "musica"))      // só para testar no PC
      produtos = produtos.concat(AULAS_MUSICA.map(([id, nome, emoji, preco]) => ({ id, loja: "musica", nome, emoji, preco, fome: 0, sede: 0 })));
    return produtos;
  }
  const FERNANDO = "@iam__fernando_lopes_99";
  const AULAS_MUSICA = [["mus_violao", "Certificado de violão", "🎸", 15], ["mus_teclado", "Certificado de teclado", "🎹", 15],
    ["mus_bateria", "Certificado de bateria", "🥁", 20], ["mus_canto", "Certificado de canto", "🎤", 20]];   // igual ao musica.sql
  const comidas = () => new Set((produtos || []).filter(p => p.fome === undefined || p.fome > 0 || p.sede > 0).filter(p => p.loja !== "carros").map(p => p.nome));
  const LOJAS = { padaria: { lugar: "Padaria", titulo: "🥖 Padaria da Ilha", botao: "🛒 Cardápio da Padaria" },
    pizzaria: { lugar: "Bella Pizza", titulo: "🍕 Bella Pizza do Júlio", botao: "🛒 Cardápio da Bella Pizza" },
    carros: { lugar: "Concessionária", titulo: "🚗 Concessionária da Ilha", botao: "🚗 Ver carros à venda" },
    livraria: { lugar: "Livraria Café da Bruna", titulo: "📚 Livraria Café da Bruna", botao: "📚 Entrar na livraria-café" },
    pub: { lugar: "Pub de Rock do Marcos", titulo: "🤘 Pub de Rock do Marcos", botao: "🤘 Entrar no pub de rock" },
    tattoo: { lugar: "(dentro do estúdio)", titulo: "🖋️ Estúdio de Tattoo da Tokyo", botao: "🖋️ Fazer uma tatuagem" },
    musica: { lugar: "(dentro da escola)", titulo: "🎵 Escola de Música do Fernando" },
    mercado_frutas: { lugar: "(mercado)", titulo: "🍎 Banca de frutas do Mercado" }, mercado_lanches: { lugar: "(mercado)", titulo: "🥪 Lanchonete do Mercado" },
    mercado_bebidas: { lugar: "(mercado)", titulo: "🥤 Bebidas do Mercado" }, mercado_peixaria: { lugar: "(mercado)", titulo: "🦐 Peixaria do Mercado" },
    mercado_doces: { lugar: "(mercado)", titulo: "🍫 Doceria do Mercado" }, mercado_emporio: { lugar: "(mercado)", titulo: "🧀 Empório do Mercado" },
    confeitaria: { lugar: "Confeitaria da Caroline", titulo: "🧁 Confeitaria da Caroline", botao: "🧁 Entrar na confeitaria" },
    fazenda: { lugar: "(fazenda)", titulo: "🧺 Barraca da Fazenda" },
    shop_roupas: { lugar: "(shopping)", titulo: "👕 Loja de Roupas · Shopping da Ilha" }, shop_comida: { lugar: "(shopping)", titulo: "🍔 Praça de Alimentação · Shopping" } };
  const DONOS = { pizzaria: ["🍕", "o dono, o Júlio"], livraria: ["📚", "a dona, a Bruna"], pub: ["🤘", "o dono, o Marcos"], tattoo: ["🖋️", "a tatuadora, a Tokyo"], musica: ["🎵", "o professor, o Fernando"], confeitaria: ["🧁", "a dona, a Caroline"] };
  function lojaAqui() {
    if (sala || fute || barco || pesca || trab) return null;
    for (const [id, L] of Object.entries(LOJAS)) { const ls = lugares.filter(l => l.nome === L.lugar); if (ls.length && dentro(ls)) return id; }
    return null;
  }
  const j2 = (titulo, rodape) => { $("j2-titulo").textContent = titulo; $("j2-erro").textContent = ""; $("j2-rodape").textContent = rodape || "";
    $("j2-moedas").textContent = (logado() || modoDemo()) ? `Você tem ${fmt(moedas)} 🪙 · mochila ${itens.reduce((a, x) => a + x.qtd, 0)}/${mochilaMax}` : ""; $("janela2").hidden = false; };
  $("fechar2").onclick = () => $("janela2").hidden = true;
  let acaoEmAndamento = false, refazerJanela = null;
  function linha(rotulo, botoes) {
    const li = document.createElement("li"); const s = document.createElement("span"); s.textContent = rotulo; li.append(s);
    const d = document.createElement("div"); d.className = "bts";
    for (const [txt, fn] of botoes) { const b = document.createElement("button"); b.className = "bt mini-bt"; b.textContent = txt;
      b.onclick = async () => {
        if (acaoEmAndamento) return; acaoEmAndamento = true; b.disabled = true;
        try { await fn(); }
        catch (e) { const m = String(e && e.message || e); console.warn("[ação]", e);
          if (m.includes("SEM_ITEM")) { await lerMochila(); if (refazerJanela) await refazerJanela(); }   // já tinha sido feito
          else $("j2-erro").textContent = erroLoja(e); }
        finally { acaoEmAndamento = false; b.disabled = false; } }; d.append(b); }
    li.append(d); return li;
  }
  async function abrirMochila() {
    refazerJanela = abrirMochila;
    await lerProdutos(); await lerMochila();
    j2("🎒 Minha mochila", `Cabem até ${mochilaMax} itens (máximo 200). Peixes vêm da pesca; comidas, da Padaria e da Bella Pizza; certificados, da sala de aula; tatuagens, do estúdio da Tokyo.`);
    const ul = $("j2-lista"); ul.replaceChildren();
    if (!logado() && !modoDemo()) { ul.append(linha("Entre no fórum com o Google para ter sua mochila.", [["💬 Entrar", () => location.href = "forum.html"]])); return; }
    const prox = MOCHILA_NIVEIS.find(n => n[0] > mochilaMax);
    if (prox) ul.append(linha(`🎒➕ Mochila maior: ${mochilaMax} → ${prox[0]} itens`, [[`${prox[1]} 🪙`, () => aumentarMochila(prox)]]));
    if (!itens.length) { ul.append(linha("Mochila vazia. Vá pescar ou passe na Padaria! 🎣🥖", [])); return; }
    const com = comidas();
    for (const it of itens) {
      const bt = [];
      if (com.has(it.item)) { const pr = produtos.find(x => x.nome === it.item), beber = pr && pr.sede > pr.fome;
        bt.push([beber ? "🥤 Beber" : "🍽️ Comer", () => comer(it, pr)]); }
      if (/^Tatuagem/.test(it.item)) bt.push(["🧽 Remover", async () => { if (!confirm(`Remover a ${it.item.toLowerCase()}?`)) return; await tirar(it.item); avisar(`🧽 Tatuagem removida`); }]);
      else bt.push(["🗑️ Descartar", async () => { if (!confirm(`Descartar 1 ${it.item}?`)) return; await tirar(it.item); avisar(`🗑️ Você descartou: ${it.item}`); }]);
      ul.append(linha(`${it.emoji} ${it.item} ×${it.qtd}`, bt));
    }
  }
  const MOCHILA_NIVEIS = [[100, 150], [150, 300], [200, 600]];   // [itens, preço] (igual ao mochila.sql)
  async function aumentarMochila(prox) {
    if (!confirm(`Aumentar a mochila para ${prox[0]} itens por ${prox[1]} 🪙?`)) return;
    if (logado()) { const { data, error } = await sb.rpc("aumentar_mochila"); if (error) throw error;
      mochilaMax = Number(data.mochila_max); moedas = Number(data.moedas); }
    else { if (moedas < prox[1]) throw new Error("SEM_MOEDAS"); moedas -= prox[1]; mochilaMax = prox[0];
      localStorage.setItem("ilha_moedas_demo", moedas); localStorage.setItem("ilha_mochila_tam_demo", mochilaMax); }
    hud(); avisar(`🎒 Mochila maior! Agora cabem ${mochilaMax} itens`, 4000); await abrirMochila();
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
      if (r.data && Number(r.data.pct_dono) === 0) $("j2-rodape").textContent = "🏛️ Tudo o que é vendido aqui vai para a moderação da ilha. O que você compra vai para a mochila 🎒";
      else if (r.data) $("j2-rodape").textContent = `${(DONOS[id] || ["🛒", "o dono"])[0]} ${Math.round(r.data.pct_dono * 100)}% de cada venda vai para ${(DONOS[id] || ["🛒", "o dono"])[1]}${Number(r.data.aluguel_dia) > 0 ? ` (que paga ${fmt(r.data.aluguel_dia)} 🪙 de aluguel por dia)` : ""}, e ${Math.round(r.data.pct_moderador * 100)}% para a moderação. ` + (id === "tattoo" ? "A tatuagem aparece no braço do seu boneco e no seu nome! 🖋️" : "O que você compra vai para a mochila 🎒"); });
    if (id === "shop_roupas") setTimeout(() => { $("j2-rodape").textContent = "🪞 Depois de comprar, vista no provador (ou no botão 👕 da paleta de cores). Todo mundo vê! · Vendas para a moderação da ilha"; }, 400);
    const ul = $("j2-lista"); ul.replaceChildren();
    if (!ps.length) { ul.append(linha("A loja abre em breve!", [])); return; }
    for (const p of ps) ul.append(linha(`${p.emoji} ${p.nome} · ${p.preco} 🪙` + (p.fome ? ` · 🍗+${p.fome}` : "") + (p.sede ? ` · 💧+${p.sede}` : "")
        + (VEIC[p.nome] ? ` · ${VEIC[p.nome].toFixed(1).replace(".", ",")}x mais rápido` : ""), [["Comprar", async () => {
      if (logado()) { const { data, error } = await sb.rpc("comprar", { p_id: p.id }); if (error) throw error; moedas = Number(data); }
      else if (modoDemo()) { if (moedas < p.preco) throw new Error("SEM_MOEDAS"); demoDar(p.nome, p.emoji); moedas -= p.preco; localStorage.setItem("ilha_moedas_demo", moedas); }
      else throw new Error("ENTRE");
      avisar(`🛍️ Você comprou: ${p.emoji} ${p.nome}! Está na sua mochila 🎒`); ganharXP("compra"); await abrirLoja(id); }]]));
  }
  function naBarraca() { if (sala || fute || barco || pesca || trab) return false; const ls = lugares.filter(l => l.nome === "Barraca do Peixe");
    return ls.some(l => pos.x >= l.x0 - 7 && pos.x <= l.x1 + 7 && pos.y >= l.y0 - 7 && pos.y <= l.y1 + 7); }
  async function abrirBarraca() {
    refazerJanela = abrirBarraca;
    await lerMochila();
    j2("🐟 Barraca do Peixe", "A barraca paga 0,60 🪙 por peixe e 2,50 🪙 pelos raros ✨. Pescando sem parar você ganha +10% por minuto (até +100%) na hora! Bota, chinelo e garrafa ela não compra 😅");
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
  // quem é cada conexão: confere de novo a cada 45 s (se o boneco foi aberto em outro navegador, a conexão antiga
  // perde o vínculo e some da tela). Só aparece quem tem boneco ativo, e 1 boneco por morador (o mais recente).
  const nomesT = {};
  async function resolverNome(id, m) {
    if (id in nomesOn && (nomesOn[id] === null || performance.now() - (nomesT[id] || 0) < 45000)) return;
    if (!(id in nomesOn)) nomesOn[id] = null;                    // buscando (na conferência de novo, o nome antigo fica até a resposta)
    nomesT[id] = performance.now();
    if (TESTE && id.startsWith("teste-")) { nomesOn[id] = { nome: String(m.n || "Teste").slice(0, 20), cargo: String(m.c || "").slice(0, 30) }; return; }
    const [p, v] = await Promise.all([sb.from("perfis").select("apelido").eq("id", id).maybeSingle(),
      sb.from("vinculos").select("insta").eq("user_id", id).eq("status", "aprovado").maybeSingle()]);
    if (p.error || v.error) { nomesT[id] = 0; if (nomesOn[id] === null) delete nomesOn[id]; return; }   // erro de rede: tenta de novo depois
    const ins = v.data && v.data.insta ? v.data.insta.toLowerCase() : "";
    if (!p.data || !ins || (vinc && vinc.insta && vinc.insta.toLowerCase() === ins && id !== souId())) {   // sem boneco, ou sou eu em outro aparelho
      nomesOn[id] = false; const o = outros.get(id); if (o) o.ins = ""; return; }
    const mor = porInsta[ins];
    nomesOn[id] = mor ? { nome: mor.nome, cargo: mor.cargo || mor.profissao || "" } : { nome: p.data.apelido, cargo: "" };
    const o = outros.get(id); if (o) o.ins = ins;
    for (const [id2, o2] of outros) if (id2 !== id && o2.ins === ins) { outros.delete(id2); nomesOn[id2] = false; }   // mesmo morador duas vezes: fica só o dono atual
  }
  function receber(m) {
    if (!m || typeof m.id !== "string" || !(TESTE ? m.id.startsWith("teste-") || UUID.test(m.id) : UUID.test(m.id))) return;
    if (m.id === souId() || banidos.has(m.id)) return;
    const num = (v, a, b) => typeof v === "number" && isFinite(v) && v >= a && v <= b;
    if (!num(m.x, 0, W + 9800) || !num(m.y, 0, H)) return;
    resolverNome(m.id, m);
    const o = outros.get(m.id) || { rx: m.x, ry: m.y, passo: 0 };
    const agoraR = performance.now(), eraP = !!o.p, eraEmb = o.emb;
    if (!eraP && m.p) o.pIni = agoraR;
    if (eraP && !m.p) o.pegouEm = agoraR;               // terminou de pescar: mostra o peixe pulando
    o.bx = num(m.bx, 0, W) ? m.bx : null; o.by = num(m.by, 0, H) ? m.by : null; o.nv = Number.isInteger(m.nv) && m.nv > 1 && m.nv <= 50 ? m.nv : 0;
    Object.assign(o, { id: m.id, x: m.x, y: m.y, vx: num(m.vx, -1, 1) ? m.vx : 0, vy: num(m.vy, -1, 1) ? m.vy : 0,
      ax: num(m.ax, 0, W) ? m.ax : null, ay: num(m.ay, 0, H) ? m.ay : null, b: !!m.b, p: !!m.p,
      t: typeof m.t === "string" ? m.t.slice(0, 4) : "", ol: m.ol === -1 ? -1 : 1,
      ve: typeof m.ve === "string" && ["🚲", "🛵", "🚗", "🏎️", "🚓", "🚙", "🏍️"].includes(m.ve) ? m.ve : "", vm: num(m.vm, 1, 2.5) ? m.vm : 1,
      fa: typeof m.fa === "string" && PATRULHA[m.fa] ? m.fa : "",
      bt: m.b && typeof m.bt === "string" && catP(m.bt) && catP(m.bt).tipo !== "vara" ? m.bt : "",
      emb: m.b && typeof m.emb === "string" && m.emb.length < 50 ? m.emb : "", lg: Number.isInteger(m.lg) && m.lg >= 1 && m.lg <= 4 ? m.lg : 0,
      sa: typeof m.sa === "string" && (Object.prototype.hasOwnProperty.call(window.SALAS || {}, m.sa) || /^casa:@[\w.]{1,30}:[0-4]$/.test(m.sa)) ? m.sa : "", st: !!m.st,
      tt: typeof m.tt === "string" && corTattoo(m.tt) ? m.tt : "", ac: typeof m.ac === "string" && ACESS.some(a => a[1] === m.ac) ? m.ac : "", lo: Number.isInteger(m.lo) && m.lo >= 0 && m.lo < MATERIAS.length ? m.lo : null,
      v: Array.isArray(m.v) ? { pele: (m.v[0] | 0) % PELES.length, cabelo: (m.v[1] | 0) % CABELOS.length, roupa: (m.v[2] | 0) % ROUPAS.length } : { pele: 0, cabelo: 0, roupa: 1 },
      ts: performance.now() });
    outros.set(m.id, o);
    if (o.emb && o.emb === souId() && eraEmb !== souId()) avisar(`🚢 ${nomeDe(m.id)} embarcou na sua traineira! (${tripulantes(souId()).length + 1}/5)`, 4000);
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
      .on("broadcast", { event: "obra" }, () => setTimeout(() => lerObra(), 800))
      .on("broadcast", { event: "voz-ao-vivo" }, ({ payload: m }) => aoVozAoVivo(m))
      .on("broadcast", { event: "kar" }, ({ payload: m }) => aoKaraoke(m))
      .on("broadcast", { event: "kar-fim" }, ({ payload: m }) => { if (m && karaokeSala && karaokeSala.id === m.id) karaokeSala = null; })
      .on("broadcast", { event: "voz-quero" }, ({ payload: m }) => aoVozQuero(m))
      .on("broadcast", { event: "voz-oferta" }, ({ payload: m }) => aoVozOferta(m))
      .on("broadcast", { event: "voz-resposta" }, ({ payload: m }) => aoVozResposta(m))
      .on("broadcast", { event: "voz-ice" }, ({ payload: m }) => aoVozIce(m))
      .on("broadcast", { event: "voz-fim" }, ({ payload: m }) => aoVozFim(m))
      .on("broadcast", { event: "bv-on" }, ({ payload: m }) => aoRadioOn(m))
      .on("broadcast", { event: "bv-oferta" }, ({ payload: m }) => aoRadioOferta(m))
      .on("broadcast", { event: "bv-resposta" }, ({ payload: m }) => aoRadioResposta(m))
      .on("broadcast", { event: "bv-ice" }, ({ payload: m }) => aoRadioIce(m))
      .on("broadcast", { event: "bv-fim" }, ({ payload: m }) => aoRadioFim(m))
      .on("broadcast", { event: "enq" }, ({ payload: m }) => aoEnquadro(m))
      .on("broadcast", { event: "doc" }, ({ payload: m }) => aoDocumento(m))
      .on("broadcast", { event: "lib" }, ({ payload: m }) => aoLiberado(m))
      .on("broadcast", { event: "apr" }, ({ payload: m }) => aoApreendido(m))
      .on("broadcast", { event: "multa" }, ({ payload: m }) => aoMulta(m))
      .on("broadcast", { event: "preso" }, ({ payload: m }) => aoPreso(m))
      .on("broadcast", { event: "solto" }, ({ payload: m }) => aoSolto(m))
      .on("broadcast", { event: "enq-rec" }, ({ payload: m }) => { if (m && m.para === souId() && enqPend.has(m.de)) { enqPend.get(m.de).rec = true; avisar(`🙅 ${nomeDe(m.de)} se recusou a mostrar o documento! Você pode prender.`, 5000); } })
      .on("broadcast", { event: "enq-ok" }, ({ payload: m }) => { if (m && m.para === souId() && idValido(m.de) && enqFeitos.has(m.de)) enqStatus.set(m.de, { ok: !!m.ok, motivo: String(m.motivo || "").slice(0, 20) }); })
      .on("broadcast", { event: "vela" }, ({ payload: m }) => { if (m && typeof m.s === "string" && Number.isInteger(m.i) && m.i >= 0 && m.i < 8 && (window.SALAS || {})[m.s]) velasAcesas[m.s + m.i] = performance.now() + 120000; })
      .on("broadcast", { event: "est" }, ({ payload: m }) => aoEstado(m))
      .on("broadcast", { event: "chute" }, ({ payload: m }) => aoChute(m))
      .on("broadcast", { event: "ola" }, ({ payload: m }) => aoOla(m))
      .on("broadcast", { event: "sai" }, ({ payload: m }) => { if (m && typeof m.id === "string") outros.delete(m.id); })
      .on("broadcast", { event: "trocou" }, ({ payload: m }) => { if (!m || typeof m.ins !== "string") return;
        if (vinc && vinc.insta && vinc.insta.toLowerCase() === m.ins && m.id !== souId()) conferirDono();
        for (const [id2, o2] of outros) if (id2 !== m.id && o2.ins === m.ins) { nomesT[id2] = 0; resolverNome(id2, o2); } })
      .on("broadcast", { event: "presente" }, ({ payload: m }) => { if (m && Number.isInteger(m.id)) presentes = presentes.filter(p => p.id !== m.id); })
      .on("broadcast", { event: "oi" }, () => { forcar = true; })      // alguém chegou: todo mundo se apresenta
      .subscribe(st => { if (st === "SUBSCRIBED") { conectado = true; forcar = true; canal.send({ type: "broadcast", event: "oi", payload: {} }); } });
    addEventListener("pagehide", () => { const id = souId(); if (conectado && id) canal.send({ type: "broadcast", event: "sai", payload: { id } }); });
  }
  function enviarPosicao(agora) {
    const id = souId(); if (!canal || !conectado || !id) return;
    const andando = !!(dir.x || dir.y);
    const est = [Math.round(dir.x * 4), Math.round(dir.y * 4), alvo ? Math.round(alvo.x) + "," + Math.round(alvo.y) : "",
      barco, embarcado ? embarcado.dono : equip.barco, !!pesca, trab ? trab.info.emoji : "", vis.pele, vis.cabelo, vis.roupa, nome, cargo, dirigindo,
      sala ? sala.id : "", !!sentado, minhaTattoo(), meuAcessorio(), trab ? minhaMateria : "", atividade && agora < atividade.ate ? atividade.e : ""].join("|");
    if (agora - ultimoEnvio < 300) return;                                    // no máximo ~3 por segundo
    if (!forcar && est === ultimoEstado && agora - ultimoEnvio < (andando ? 3000 : 20000)) return;
    forcar = false; ultimoEstado = est; ultimoEnvio = agora;
    const r1 = v => Math.round(v * 10) / 10, r2 = v => Math.round(v * 100) / 100;
    const m = { id, x: r1(pos.x), y: r1(pos.y), vx: r2(dir.x), vy: r2(dir.y), ax: alvo ? r1(alvo.x) : null, ay: alvo ? r1(alvo.y) : null,
      b: barco ? 1 : 0, p: pesca ? 1 : 0, t: trab ? trab.info.emoji : atividade && agora < atividade.ate ? atividade.e : "", v: [vis.pele, vis.cabelo, vis.roupa], ol: olhando };
    if (meuXP.nivel > 1) m.nv = meuXP.nivel; if (sala) m.sa = sala.id; if (sentado) m.st = 1; const tt = minhaTattoo(); if (tt) m.tt = tt; const ac = meuAcessorio(); if (ac) m.ac = ac;
    if (trab && sala && minhaMateria !== null) m.lo = minhaMateria;
    if (pesca) { m.bx = r1(pesca.bx); m.by = r1(pesca.by); }
    const vm = dirigindo ? meuVeiculo() : null; if (vm) { m.ve = vm.emoji; m.vm = VEIC[vm.item]; }
    if (trab && trab.patrulha) m.fa = trab.patrulha.k;              // farda também dentro dos lugares
    if (barco && !embarcado && equip.barco !== "barquinho") m.bt = equip.barco;
    if (embarcado) { m.emb = embarcado.dono; m.lg = embarcado.lugar; }
    if (TESTE) { m.n = nome; m.c = cargo; }
    canal.send({ type: "broadcast", event: "pos", payload: m });
  }
  function moverOutros(dt, agora) {
    for (const [id, o] of outros) {
      if (agora - o.ts > 30000) { outros.delete(id); continue; }
      let vx = o.vx, vy = o.vy;
      if (o.ax !== null) { const dx = o.ax - o.x, dy = o.ay - o.y, d = Math.hypot(dx, dy); if (d < 1) { o.ax = null; vx = vy = 0; } else { vx = dx / d; vy = dy / d; } }
      else if (agora - o.ts > 4000) vx = vy = 0;                             // sem notícia: para
      if (o.p || o.st) vx = vy = 0;
      const ok2 = v => o.b ? (v === 2 || v === 3) : (v === 1 || v === 3), sd = o.sa && ((window.SALAS || {})[o.sa] || (/^casa:/.test(o.sa) ? { w: 60, h: 48, parede: 12 } : null));
      const pode = sd ? (x, y) => x >= 1 && x <= sd.w - 1 && y >= sd.parede && y <= sd.h : (x, y) => ok2(chao(x - 1, y)) && ok2(chao(x + 1, y)) && ok2(chao(x, y - 1));
      if (vx || vy) { const vo = sd ? VEL * 0.6 : VEL * (o.ve ? o.vm || 1 : 1), nx = o.x + vx * vo * dt, ny = o.y + vy * vo * dt;
        if (pode(nx, ny)) { o.x = nx; o.y = ny; } else if (vx && pode(nx, o.y)) o.x = nx; else if (vy && pode(o.x, ny)) o.y = ny; else o.ax = null;
        if (vx) o.ol = vx > 0 ? 1 : -1; o.passo += dt * 7; } else o.passo = 0;
      const cap = o.emb && (o.emb === souId() ? { rx: pos.x, ry: pos.y, id: o.emb, ol: olhando } : outros.get(o.emb));
      if (cap && o.lg) { const p = posLugar(cap.rx, cap.ry, cap === outros.get(o.emb) ? rumoDe(cap) : (rumos.get(eu0Id()) ?? (olhando === -1 ? -Math.PI / 2 : Math.PI / 2)), o.lg); o.x = o.rx = p.x; o.y = o.ry = p.y; continue; }
      const k = Math.min(1, dt * 8); o.rx += (o.x - o.rx) * k; o.ry += (o.y - o.ry) * k;
      if (Math.hypot(o.x - o.rx, o.y - o.ry) > 30) { o.rx = o.x; o.ry = o.y; }
    }
  }
  function sirene2D(sx, sy, em, agora) {             // viatura em patrulha: sirene luminosa GIRATÓRIA (2D)
    if (em !== "🚓" && em !== "🚙") return;
    const tam = Math.max(18, F * 4.5), x = sx + tam * 0.05, y = sy + F * 1.5 - tam * 0.95, gira = agora / 1000 * 7, R = F * 11;
    const c1 = em === "🚓" ? "255,40,50" : "255,176,0", c2 = em === "🚓" ? "40,100,255" : "255,176,0";
    ctx.save(); ctx.globalCompositeOperation = "lighter";
    for (const [k, c] of [[0, c1], [1, c2]]) { const a = gira + k * Math.PI, g = ctx.createRadialGradient(x, y, 2, x, y, R);
      g.addColorStop(0, `rgba(${c},0.55)`); g.addColorStop(1, `rgba(${c},0)`); ctx.fillStyle = g;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.arc(x, y, R, a - 0.35, a + 0.35); ctx.closePath(); ctx.fill(); }
    ctx.restore();
    const lado = Math.cos(gira) > 0;
    ctx.fillStyle = "#2a2a30"; ctx.fillRect(x - tam * 0.22, y - tam * 0.02, tam * 0.44, tam * 0.1);
    ctx.fillStyle = lado ? `rgb(${c1})` : "#5a1018"; ctx.fillRect(x - tam * 0.2, y - tam * 0.14, tam * 0.18, tam * 0.13);
    ctx.fillStyle = lado ? "#40306a" : `rgb(${c2})`; ctx.fillRect(x + tam * 0.02, y - tam * 0.14, tam * 0.18, tam * 0.13);
  }
  function desenharOutros(agora, c, filtro) {
    for (const o of outros.values()) {
      const nm = nomesOn[o.id]; if (!nm || !filtro(o)) continue;
      if (Math.abs(o.rx - pos.x) > tela.width / F || Math.abs(o.ry - pos.y) > tela.height / F) continue;
      const sx = Math.round((o.rx - camX) * F), sy = Math.round((o.ry - camY) * F);
      const est = { v: o.v, ol: o.ol, b: o.b, ps: o.passo, an: o.passo > 0, tt: o.tt, ac: o.ac, fa: o.fa };
      let topo = sy - 9 * c;
      if (o.b && o.emb) { const b = Math.sin(agora / 1000 * 3) * F * 0.3; boneco(sx, sy - F + b, c, est); topo = sy - 9 * F + b; }
      else if (o.b) { const b = desenharBarco(sx, sy, agora / 1000 + 1.3, o.bt), pl = o.bt === "traineira" ? posLugar(0, 0, o.ol === -1 ? -Math.PI / 2 : Math.PI / 2, 0) : { x: -1.5, y: 0 };
        boneco(sx + pl.x * F, sy - F + b + pl.y * F, c, est); topo = sy - 9 * F + b; }
      else { ctx.fillStyle = "#0006"; ctx.fillRect(sx - 2 * c, sy - c * 0.3, 4 * c, c * 0.6); boneco(sx, sy, c, est);
        if (o.ve) { ctx.font = `${Math.max(18, F * 4.5)}px sans-serif`; ctx.textAlign = "center"; ctx.fillText(o.ve, sx, sy + c * 1.5); sirene2D(sx, sy, o.ve, agora); } }
      const plo = o.b && !o.emb && o.bt === "traineira" ? posLugar(0, 0, o.ol === -1 ? -Math.PI / 2 : Math.PI / 2, 0) : null;
      const hx = o.b && !o.emb ? Math.round(sx + (plo ? plo.x : -1.5) * F) : sx, hy = o.b ? sy - F + (plo ? plo.y * F : 0) : sy;
      if (o.p && o.bx !== null) desenharPescaOutro(o, hx, hy, c, agora);
      if (o.pegouEm && agora - o.pegouEm < 900) { const t = (agora - o.pegouEm) / 900;
        ctx.font = `${Math.max(16, F * 3.5)}px sans-serif`; ctx.textAlign = "center";
        ctx.fillText("🐟", hx + o.ol * (1 - t) * F * 6, hy - 9 * c - Math.sin(t * Math.PI) * F * 6); }
      const icone = o.emo && agora < o.emoAte ? o.emo : o.t;
      if (icone) { ctx.font = `${Math.max(16, F * 3.5)}px sans-serif`; ctx.textAlign = "center";
        ctx.fillText(icone, sx, topo - 26 - (nm.cargo ? 18 : 0) - Math.abs(Math.sin(agora / 250)) * F * 1.5); }
      etiqueta(sx, topo - 4, nm.nome + (o.tt ? " " + o.tt : "") + (o.nv ? " ⭐" + o.nv : ""));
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
    if (sala || fute || barco || pesca || trab) return null;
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
    if (sala || fute || barco || pesca || trab) return null;
    const agora = performance.now(); let m = null, dm = 7;
    for (const p of POMBOS) { if (!pombosLivres[p.id]) continue; const q = posPombo(p, agora), d = Math.hypot(q.x - pos.x, q.y - pos.y); if (d < dm) { dm = d; m = p; } }
    return m;
  }
  const qtdPombos = () => (itens.find(x => x.item === "Pombo") || { qtd: 0 }).qtd;
  function naPrefeitura() { if (sala || fute || barco || pesca || trab) return false; const ls = lugares.filter(l => l.nome.includes("Prefeitura")); return ls.length && dentro(ls); }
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
  const VEIC = { "Trator limpa-neve": 1.45, "Bicicleta": 1.3, "Moto": 1.6, "Fusca": 1.8, "Carro esportivo": 2.2, "Viatura da GCM": 1.95, "Viatura da Segurança": 1.96, "Viatura da Polícia": 1.97, "Moto da ROCAM": 2.4 };   // 11/12: moto de patrulha (estilo ROCAM de SP)
  let dirigindo = false;
  const meuVeiculo = () => { if (tratorAte > Date.now()) return { item: "Trator limpa-neve", emoji: "🚜" }; if (trab && trab.patrulha) { const P0 = PATRULHA[trab.patrulha.k]; return trab.patrulha.moto ? { item: "Moto da ROCAM", emoji: "🏍️" } : { item: P0.viatura, emoji: P0.e }; }
    let m = null; for (const it of itens) if (VEIC[it.item] && (!m || VEIC[it.item] > VEIC[m.item])) m = it; return m; };
  $("dirigir").onclick = () => { const v = meuVeiculo(); if (!v) return;
    if (!dirigindo && multaPend > 0 && !(trab && trab.patrulha)) return avisar(`🚫 Você tem ${multaPend} 🪙 de multa para pagar. Pague na Delegacia (🗃️ Depósito e multas) para voltar a dirigir.`, 6000);
    dirigindo = !dirigindo;
    avisar(dirigindo ? `${v.emoji} Bora de ${v.item}! ${VEIC[v.item].toFixed(1).replace(".", ",")}x mais rápido` : "🚶 Andando a pé", 3000); forcar = true; };
  const velAgora = () => { if (sala) return VEL * 0.6; if (trav && barco) return velTrav(); if (barco) return VEL * VEL_BARCO(); const v = dirigindo && !barco ? meuVeiculo() : null; return v ? VEL * VEIC[v.item] : VEL; };

  // ---------- Lixão: reciclar o lixo da pesca ----------
  const LIXOS = ["Bota velha", "Chinelo perdido", "Garrafa com bilhete"];
  const qtdLixo = () => itens.filter(x => LIXOS.includes(x.item)).reduce((a, x) => a + x.qtd, 0);
  function noLixao() { if (sala || fute || barco || pesca || trab) return false; const ls = lugares.filter(l => l.nome === "Lixão"); return ls.length && dentro(ls); }
  $("reciclar").onclick = async () => {
    if (!noLixao() || acaoEmAndamento) return; const q = qtdLixo(); if (!q) return; acaoEmAndamento = true;
    try { let ganho;
      if (logado()) { const { data, error } = await sb.rpc("reciclar"); if (error) throw error; ganho = Number(data.ganho); moedas = Number(data.moedas); }
      else { ganho = q * 0.1; salvarDemo(demoMochila().filter(x => !LIXOS.includes(x.item))); moedas = Math.round((moedas + ganho) * 100) / 100; localStorage.setItem("ilha_moedas_demo", moedas); }
      await lerMochila(); avisar(`♻️ Reciclou ${q} ${q > 1 ? "itens" : "item"} de lixo: +${fmt(ganho)} 🪙. A ilha agradece!`, 4500);
    } catch (e) { if (!String(e.message || e).includes("SEM_ITEM")) avisar("⚠️ " + erroLoja(e), 4000); await lerMochila(); }
    finally { acaoEmAndamento = false; }
  };

  // ---------- recuperar boneco: o @ já está ligado a outra conta (outro navegador) -> pede para a moderação passar tudo pra cá ----------
  function botaoRecuperar(idErro, insta) {
    const alvoP = $(idErro), idSenha = idErro === "erro-rapido" ? "senha-rapido" : "senha-pedir"; let b = document.getElementById("recuperar-" + idErro);
    if (!b) { b = document.createElement("button"); b.className = "bt"; b.id = "recuperar-" + idErro; alvoP.after(b); }
    b.hidden = false; b.disabled = false; b.textContent = "🆘 É meu! Trazer meu boneco pra cá";
    b.onclick = async () => {
      const senha = $(idSenha).value;
      if (senha.length < 4) { alvoP.textContent = "Digite uma SENHA NOVA no campo 🔑 acima (mínimo 4 letras ou números) e toque de novo neste botão. Ela vai proteger o seu boneco daqui pra frente."; $(idSenha).focus(); return; }
      b.disabled = true;
      const { error } = await sb.rpc("recuperar_sem_senha", { p_insta: insta, p_senha: senha });
      if (!error) { b.hidden = true; $(idSenha).value = ""; alvoP.textContent = "";
        await atualizarConta(); lerMoedas(); lerMochila(); lerCasas(); forcar = true; $("janela").hidden = true; setTimeout(() => avisarTroca(insta), 1500);
        return avisar(`✅ Boneco recuperado com tudo! E a sua senha já está criada: use o ${insta} e essa senha em qualquer celular 🔑`, 6500); }
      const m = String(error.message); b.disabled = false;
      if (m.includes("TEM_SENHA")) { b.hidden = true; return alvoP.textContent = "Esse boneco já tem senha: digite a senha certa no campo 🔑 e toque em entrar. Esqueceu? Fale com a moderação no grupo."; }
      if (m.includes("LIVRE")) return alvoP.textContent = "Esse boneco ficou livre: toque em entrar de novo (sem senha).";
      if (m.includes("JA_TEM")) return alvoP.textContent = "Este navegador já está com outro boneco.";
      if (m.includes("CURTA")) return alvoP.textContent = "A senha precisa ter pelo menos 4 letras ou números.";
      if (m.includes("PRAZO") || /function|schema cache/.test(m)) {                      // depois de 12/12 (ou SQL ainda não rodado): pede para a moderação, como antes
        const r = await sb.rpc("pedir_recuperacao", { p_insta: insta });
        if (r.error) { const m2 = String(r.error.message); return alvoP.textContent = m2.includes("LIVRE") ? "Esse boneco ficou livre: toque em ativar de novo." : m2.includes("JA_TEM") ? "Essa conta já tem um boneco." : "Não deu certo: " + m2; }
        b.hidden = true;
        return alvoP.textContent = `✅ Pedido enviado! Avise no grupo do WhatsApp que pediu para recuperar ${insta}. Quando a moderação aprovar, abra a ilha de novo neste navegador: suas moedas, casa e mochila voltam todas.`; }
      alvoP.textContent = "Não deu certo: " + m; };
  }
  const esconderRecuperar = () => document.querySelectorAll("[id^=recuperar-]").forEach(b => b.hidden = true);

  // ---------- entrar só com o @ (login anônimo do Supabase + boneco na hora) ----------
  $("entrar-rapido").onclick = async () => {
    let i = $("insta-rapido").value.trim().toLowerCase().replace(/\s/g, "");
    if (i && !i.startsWith("@")) i = "@" + i;
    const erro = t => { $("erro-rapido").textContent = t; $("entrar-rapido").disabled = false; };
    $("erro-rapido").textContent = ""; esconderRecuperar();
    if (!porInsta[i]) return erro("Esse @ ainda não mora na ilha. Toque em 🏠 QUERO ME CADASTRAR aqui embaixo e ganhe sua casa na hora!");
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
        for (let k = 0; k < 6 && r.error && /duplicate|unique/i.test(r.error.message); k++)    // nome já usado (ex.: entrou antes em outro navegador): põe um número
          r = await sb.from("perfis").insert({ id: eu.id, apelido: porInsta[i].nome.slice(0, 14) + " " + (100 + Math.floor(Math.random() * 900)) });
        if (r.error) throw r.error;
      }
      const senhaR = $("senha-rapido").value;
      if (senhaR) { let ok; try { ok = await entrarComSenha(i, senhaR); }
        catch (e) { if (/ainda não tem senha/.test(e.message)) { botaoRecuperar("erro-rapido", i); return erro("Esse @ ainda não tem senha. Se o boneco é seu, toque em \"É meu!\": ele vem pra cá e a senha que você digitou vira a sua senha."); } throw e; }
        if (ok === true) { $("senha-rapido").value = ""; await atualizarConta(); lerMoedas(); lerMochila(); lerCasas(); forcar = true;
          $("janela").hidden = true; $("entrar-rapido").disabled = false;
          return avisar(`✅ Bem-vindo de volta, ${nome}! Seu boneco veio com tudo para este navegador 🔑`, 5000); } }
      const v = await sb.from("vinculos").select("status").eq("user_id", eu.id).maybeSingle();
      if (v.data && v.data.status !== "aprovado") await sb.from("vinculos").delete().eq("user_id", eu.id);
      if (!(v.data && v.data.status === "aprovado")) { const { error } = await sb.from("vinculos").insert({ insta: i }); if (error) throw error; }
      await atualizarConta(); lerMoedas(); lerMochila(); lerCasas(); forcar = true;
      if (temSenha) $("janela").hidden = true; $("entrar-rapido").disabled = false;
      avisar(`✅ Bem-vindo, ${nome}! Seu boneco já está ativo.${temSenha ? " Trabalhe, pesque e ganhe moedas 🪙" : " Agora crie a sua senha aqui embaixo 🔑"}`, 5000);
    } catch (e) { const m = String(e && e.message || e);
      erro(e && e.amigavel ? m : /anonymous/i.test(m) ? "A entrada rápida ainda está sendo ligada. Por enquanto, entre pelo fórum com o Google."
        : m.includes("JA_TEM_DONO") ? (botaoRecuperar("erro-rapido", i), "Esse boneco está em outro navegador. Se é seu: já tem senha? Digite no campo 🔑 e toque em entrar. Ainda não tem? Digite uma senha NOVA no campo 🔑 e toque em \"É meu!\" aqui embaixo.")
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
  const meuInsta = () => vinc && vinc.status === "aprovado" ? vinc.insta.toLowerCase() : modoDemo() ? (new URLSearchParams(location.search).get("eu") || "@demo").toLowerCase() : null;
  const nivelMeu = () => niveis[meuInsta()] || 1;
  function pertoDeCasa() {
    if (!minhaCasa && !modoDemo()) return false; if (sala || fute || barco || pesca || trab) return false; if (pos.x >= W) return false;
    const c = minhaCasa || { x: pos.x, y: pos.y };
    return Math.hypot(c.x - pos.x, c.y - pos.y) < PORTA;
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
      const nv = niveis[(m.insta || "").toLowerCase()] || 1; if (nv < 2 && !m.novo) continue;
      const x = m.bx - 4, y = m.by - 3, sx = (x - camX) * F, sy = (y - camY) * F;
      if (sx < -60 || sy < -90 || sx > tela.width + 20 || sy > tela.height + 20) continue;
      const r = (a, b, w, h, cor) => { ctx.fillStyle = cor; ctx.fillRect(sx + a * F, sy + b * F, w * F, h * F); };
      if (nv < 2) {          // casa de quem se cadastrou sozinho (o mapa ainda mostra terreno vago ali)
        const tel = ["#b05434", "#8c3e2a", "#78463c", "#966e50", "#5a6e96"][(m.insta || "").length % 5];
        r(0, 0, 8, 7, tel); r(0, 3, 8, 0.6, "#00000033"); r(0, 7, 8, 1, "#1e1e24"); r(3, 7.4, 1, 0.8, "#ffd66e"); continue; }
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
    if (sb) { const r = await sb.rpc("ranking_semana"); if (!r.error) d = r.data;
      if (d) { const r2 = await sb.rpc("ranking_surf"); if (!r2.error) d.surf = r2.data; } }
    j2("🏆 Ranking da semana", "Só aparece quem tem boneco ativo. Pesca e trabalho zeram toda segunda-feira. No vídeo de cada semana mostramos os campeões!");
    const ul = $("j2-lista"); ul.replaceChildren();
    if (!d) { ul.append(linha("O ranking abre em breve!", [])); return; }
    const nomeDe = i => (porInsta[(i || "").toLowerCase()] || {}).nome || i;
    const med = k => ["🥇", "🥈", "🥉", "4º", "5º"][k];
    for (const [tit, lista, fmtV] of [["💰 Mais ricos", d.ricos, x => `${fmt(x.moedas)} 🪙`], ["🎣 Maiores pescadores", d.pescadores, x => `${x.peixes} peixes`],
                                      ["💼 Mais trabalhadores", d.trabalhadores, x => `${x.minutos} min`],
                                      ["🧱 Quem mais ajudou na obra", d.obra, x => `${x.tijolos} tijolos`], ["🏐 Recorde no futevôlei", d.futevolei, x => `${x.fute} toques`], ["🏄 Recorde no surf", d.surf, x => `${x.surf} pontos`],
                                      ["🕹️ Recorde no Desvie dos Pombos", d.games, x => `${x.games} s`], ["📜 Mais estudiosos", d.estudiosos, x => `${x.aulas} aulas`]].filter(r => Array.isArray(r[1]))) {
      ul.append(linha(tit, []));
      if (!lista.length) ul.append(linha("   ninguém ainda: seja o primeiro!", []));
      lista.forEach((x, k) => ul.append(linha(`${med(k)} ${nomeDe(x.insta)} · ${fmtV(x)}`, [])));
    }
  }
  $("b-ranking").onclick = abrirRanking;
  // ---------- 📋 MISSÕES DO DIA (o banco confere o progresso; missoes.sql) ----------
  let missoesAt = null;
  const DEMO_MISSOES = [["pesca", "Pescar 5 peixes", "🎣", 5], ["trabalho", "Trabalhar 5 minutos", "💼", 5], ["entregas", "Fazer 2 entregas", "📦", 2]];
  async function lerMissoes() {
    if (logado()) { const { data, error } = await sb.rpc("missoes_hoje"); missoesAt = error ? { erro: String(error.message || "") } : data; }
    else if (modoDemo()) { const dd = JSON.parse(localStorage.getItem("ilha_missoes_demo") || "null") || { resg: {}, seq: 2 };
      missoesAt = { seq: dd.seq, premio: 15, missoes: DEMO_MISSOES.map(([id, txt, emoji, meta], k) => ({ id, txt, emoji, meta, feito: [5, 3, 2][k], resgatada: !!dd.resg[id] })) }; }
    else missoesAt = null;
    const b = $("b-missoes"), pode = missoesAt && missoesAt.missoes && missoesAt.missoes.some(m => m.feito >= m.meta && !m.resgatada);
    b.textContent = pode ? "📋❗" : "📋";
  }
  async function abrirMissoes() {
    refazerJanela = abrirMissoes; await lerMissoes();
    j2("📋 Missões do dia", "Cada missão vale 15 🪙. Fez as 3 no mesmo dia: +1 na sequência 🔥 e bônus de 10 🪙 por dia seguido (até 70). As missões mudam à meia-noite (Brasília).");
    const ul = $("j2-lista"); ul.replaceChildren();
    if (!logado() && !modoDemo()) { ul.append(linha("Entre com o seu @ para fazer as missões", [["🔗 Entrar", () => { $("janela2").hidden = true; $("meu").onclick(); }]])); return; }
    if (!missoesAt || missoesAt.erro) { ul.append(linha(missoesAt && /SEM_CARTEIRA/.test(missoesAt.erro) ? "Trabalhe ou pesque uma vez para abrir sua carteira 💼" : "As missões abrem em breve! 📋", [])); return; }
    const seq = missoesAt.seq || 0;
    ul.append(linha(`🔥 Sequência: ${seq} dia${seq === 1 ? "" : "s"} seguido${seq === 1 ? "" : "s"}${missoesAt.completo ? " · hoje já está garantido ✅" : ""}`, []));
    for (const m of missoesAt.missoes || []) {
      const ok = m.feito >= m.meta, li = linha(`${m.emoji} ${m.txt} · ${m.feito}/${m.meta}`, m.resgatada ? [] : ok ? [[`🎁 Pegar ${missoesAt.premio || 15} 🪙`, () => resgatarMissao(m.id)]] : []);
      const barra = document.createElement("div"), cheio = document.createElement("div");
      barra.style.cssText = "flex:1;height:10px;border:2px solid #ffcd50;background:#0b0d1c;min-width:60px;max-width:90px";
      cheio.style.cssText = `height:100%;width:${Math.min(100, Math.round(100 * m.feito / m.meta))}%;background:${m.resgatada ? "#7ae05a" : "linear-gradient(90deg,#f0a030,#ffcd50)"}`;
      barra.append(cheio); li.prepend(barra); if (m.resgatada) li.querySelector("span").textContent += " ✅"; ul.append(li);
    }
  }
  async function resgatarMissao(id) {
    let r;
    if (logado()) { const { data, error } = await sb.rpc("resgatar_missao", { p_id: id });
      if (error) throw new Error(String(error.message || "").replace(/^[A-Z_]+: /, "")); r = data; moedas = Number(data.moedas); }
    else { const dd = JSON.parse(localStorage.getItem("ilha_missoes_demo") || "null") || { resg: {}, seq: 2 }; dd.resg[id] = 1;
      const todas = DEMO_MISSOES.every(([k]) => dd.resg[k]); r = { ganho: 15, bonus: todas ? 10 * Math.min(7, dd.seq + 1) : 0, seq: todas ? dd.seq + 1 : dd.seq, todas };
      if (todas) dd.seq++; localStorage.setItem("ilha_missoes_demo", JSON.stringify(dd)); moedas += r.ganho + r.bonus; localStorage.setItem("ilha_moedas_demo", moedas); }
    hud(); ganharXP("missao");
    avisar(r.todas && r.bonus ? `🔥 Missões do dia completas! Sequência de ${r.seq} dia${r.seq > 1 ? "s" : ""} · +${r.ganho + r.bonus} 🪙` : `🎁 Missão concluída! +${r.ganho} 🪙`, 4500);
    await abrirMissoes();
  }
  $("b-missoes").onclick = abrirMissoes;
  // =====================================================================
  // ---------- 🗳️ URNA DA PREFEITURA: eleição de prefeito (candidatos mais curtidos) ----------
  // =====================================================================
  let eleicaoAt = null;
  const demoEleicao = () => { const d = JSON.parse(localStorage.getItem("ilha_eleicao_demo") || "null"); if (d) return d;
    const agora = Date.now(); return { id: 1, cargo: "Prefeito(a)", status: "aberta", abre_em: new Date(agora - 3600e3).toISOString(), fecha_em: new Date(agora + 2.9 * 86400e3).toISOString(),
      agora: new Date(agora).toISOString(), total: 23, meu_voto: null, candidatos: [
        { insta: "@candidato_a", nome: "Ana", frase: "Vou construir o metrô da ilha!", votos: 9 },
        { insta: "@candidato_b", nome: "Beto", frase: "Pombo zero no Centro 🐦", votos: 8 },
        { insta: "@candidato_c", nome: "Carla", frase: "Praia limpa e futevôlei todo dia 🏐", votos: 6 }] }; };
  async function lerEleicao() {
    if (modoDemo() && qsDemo.get("eleicao")) { eleicaoAt = demoEleicao(); return eleicaoAt; }
    if (!sb) return eleicaoAt = { status: "em_breve" };
    const { data, error } = await sb.rpc("eleicao_atual");
    eleicaoAt = error ? { status: "em_breve" } : data; return eleicaoAt;
  }
  setTimeout(() => lerEleicao().catch(() => {}), 2500); setInterval(() => lerEleicao().catch(() => {}), 300000);
  const faltaTxt = ms => { if (ms <= 0) return "encerrada"; const h = Math.floor(ms / 3600e3), d = Math.floor(h / 24), m = Math.floor(ms / 60e3) % 60;
    return d ? `${d}d ${h % 24}h` : h ? `${h}h ${m}min` : `${m} min`; };
  async function votarEm(insta) {
    if (!confirm(`Confirmar seu voto em ${insta}? O voto não pode ser mudado.`)) return;
    if (modoDemo() && qsDemo.get("eleicao")) { const d = demoEleicao(); d.meu_voto = insta; d.total++; d.candidatos.find(c => c.insta === insta).votos++;
      localStorage.setItem("ilha_eleicao_demo", JSON.stringify(d)); }
    else { const { error } = await sb.rpc("votar", { p_candidato: insta }); if (error) throw new Error(String(error.message || "").replace(/^[A-Z_]+: /, "")); }
    atividade = { e: "🗳️", ate: performance.now() + 3000 }; avisar(`🗳️ Voto registrado em ${insta}! Obrigado por votar 🏛️`, 4000);
    await abrirUrna();
  }
  async function abrirUrna() {
    refazerJanela = abrirUrna; await lerEleicao(); const e = eleicaoAt || { status: "em_breve" };
    j2("🗳️ Urna da Prefeitura", "Regra: os comentários mais curtidos no reel do Dia 7 viraram candidatos. A votação dura até terça (08/12) às 19h e cada morador com boneco ativado vota UMA vez. Quem tiver mais votos vira Prefeito(a)!");
    const ul = $("j2-lista"); ul.replaceChildren();
    if (e.status === "em_breve" || !e.candidatos) {
      ul.append(linha("🏛️ A ilha chegou a 100 moradores: vem aí a ELEIÇÃO DE PREFEITO!", []));
      ul.append(linha("💬 Quer ser candidato? Comenta no reel do Dia 7 por que votar em você. Os 3 mais curtidos entram na urna!", []));
      return; }
    const tot = Math.max(1, e.total || 0), fim = new Date(e.fecha_em).getTime() - (new Date(e.agora).getTime() - Date.now()) - Date.now();
    const ordem = [...e.candidatos].sort((a, b) => b.votos - a.votos);
    if (e.status === "encerrada") {
      const top = ordem[0], empate = ordem[1] && ordem[1].votos === top.votos;
      ul.append(linha(empate ? `🤝 EMPATE com ${top.votos} votos! A moderação vai decidir o desempate.` : `🏆 ${top.nome} (${top.insta}) é o novo PREFEITO(A) da ilha com ${top.votos} votos!`, []));
    } else ul.append(linha(`⏳ Votação aberta · termina em ${faltaTxt(fim)} · ${e.total || 0} voto${e.total === 1 ? "" : "s"}`, []));
    const podeVotar = e.status === "aberta" && !e.meu_voto && (logado() || (modoDemo() && qsDemo.get("eleicao")));
    for (const c of e.candidatos) {
      const pct = Math.round(100 * (c.votos || 0) / tot), meu = e.meu_voto && e.meu_voto.toLowerCase() === c.insta.toLowerCase();
      const li = linha(`${meu ? "✅ " : ""}${c.nome} (${c.insta}) · ${c.votos || 0} votos (${pct}%)${c.frase ? ` · "${c.frase}"` : ""}`, podeVotar ? [["🗳️ Votar", () => votarEm(c.insta)]] : []);
      const barra = document.createElement("div"), cheio = document.createElement("div");
      barra.style.cssText = "flex:0 0 70px;height:10px;border:2px solid #ffcd50;background:#0b0d1c";
      cheio.style.cssText = `height:100%;width:${pct}%;background:${meu ? "#7ae05a" : "linear-gradient(90deg,#f0a030,#ffcd50)"}`;
      barra.append(cheio); li.prepend(barra); ul.append(li);
    }
    if (e.meu_voto) ul.append(linha(`✅ Você já votou em ${e.meu_voto}. Obrigado!`, []));
    else if (e.status === "aberta" && !logado() && !modoDemo()) ul.append(linha("Entre com o seu @ para votar", [["🔗 Entrar", () => { $("janela2").hidden = true; $("meu").onclick(); }]]));
  }
  if ($("urna")) $("urna").onclick = abrirUrna;

  // =====================================================================
  // ---------- 🏦 BANCO DA ILHA: conta ligada ao boneco, caixa eletrônico, PIX e extrato ----------
  // =====================================================================
  const PIX_MAX = 500, PIX_DIA = 1000;
  let bancoAt = null, verExtrato = false;
  const demoBanco = () => JSON.parse(localStorage.getItem("ilha_banco_demo") || "null") || { saldo: 0, movs: [], pix: 0 };
  const salvarBancoDemo = b => localStorage.setItem("ilha_banco_demo", JSON.stringify(b));
  const msgBanco = e => String(e && e.message || e).replace(/^[A-Z_]+: /, "");
  async function lerBanco() {
    if (logado()) { const { data, error } = await sb.rpc("banco_conta"); if (error) throw new Error(/function|relation|column/.test(error.message) ? "O banco abre em breve! 🏦" : msgBanco(error)); bancoAt = data; if (!data.moderacao) moedas = Number(data.carteira); }
    else { const b = demoBanco(); bancoAt = { carteira: moedas, banco: b.saldo, pix_hoje: b.pix, extrato: b.movs.slice(0, 12), rendeu: 0 }; }
    hud(); return bancoAt;
  }
  async function bancoOp(tipo, valor, para) {
    valor = Math.round(Number(valor) * 100) / 100;
    if (!(valor > 0)) throw new Error("Digite um valor maior que zero.");
    if (logado()) {
      const { data, error } = tipo === "pix" ? await sb.rpc("banco_pix", { p_insta: para, p_valor: valor }) : await sb.rpc(tipo === "dep" ? "banco_depositar" : "banco_sacar", { p_valor: valor });
      if (error) throw new Error(msgBanco(error)); if (!souModerador()) moedas = Number(data.carteira);
    } else {
      const b = demoBanco();
      if (tipo === "dep") { if (moedas < valor) throw new Error("Você não tem tudo isso na carteira."); moedas -= valor; b.saldo += valor; }
      else { if (b.saldo < valor) throw new Error("Saldo do banco insuficiente."); if (tipo === "pix" && valor > PIX_MAX) throw new Error(`O PIX vai até ${PIX_MAX} 🪙 por vez.`);
        if (tipo === "pix" && b.pix + valor > PIX_DIA) throw new Error(`Limite de PIX do dia: ${PIX_DIA} 🪙.`); b.saldo -= valor; if (tipo === "saq") moedas += valor; else b.pix += valor; }
      b.saldo = Math.round(b.saldo * 100) / 100; moedas = Math.round(moedas * 100) / 100;
      b.movs.unshift({ tipo, valor, outro: para || null, quando: new Date().toISOString() }); b.movs = b.movs.slice(0, 30);
      salvarBancoDemo(b); localStorage.setItem("ilha_moedas_demo", moedas);
    }
    hud(); atividade = { e: tipo === "pix" ? "💸" : "🏧", ate: performance.now() + 2500 };
    avisar(tipo === "dep" ? `🏦 Depositou ${fmt(valor)} 🪙 no banco` : tipo === "saq" ? `🏧 Sacou ${fmt(valor)} 🪙` : `💸 PIX de ${fmt(valor)} 🪙 enviado para ${para}!`, 3500);
    await abrirBanco();
  }
  const NOME_MOV = { dep: ["⬇️", "Depósito"], saq: ["⬆️", "Saque"], pix: ["💸", "PIX enviado"], pix_in: ["💰", "PIX recebido"], rend: ["📈", "Rendimento"] };
  async function abrirBanco() {
    refazerJanela = abrirBanco;
    j2("🏦 Banco da Ilha", `Dinheiro no banco fica guardado na sua conta (ligada ao seu boneco). PIX: até ${PIX_MAX} 🪙 por vez e ${fmt(PIX_DIA)} por dia. A poupança rende 0,5% ao dia (até 5 🪙).`);
    const ul = $("j2-lista"); ul.replaceChildren();
    if (!logado() && !modoDemo()) { ul.append(linha("Entre com o seu @ para abrir sua conta no banco", [["🔗 Entrar", () => { $("janela2").hidden = true; $("meu").onclick(); }]])); return; }
    const mod = souModerador();
    try { await lerBanco(); } catch (e) { ul.append(linha("⚠️ " + msgBanco(e), [])); return; }
    const b = bancoAt, ban = Number(b.banco) || 0, cart = Number(b.carteira) || 0;
    $("j2-moedas").textContent = `${mod ? "Farm" : "Carteira"} ${fmt(cart)} 🪙 · Banco ${fmt(ban)} 🪙`;
    if (mod) ul.append(linha("🛡️ Moderação: aqui a sua carteira é o seu FARM (tudo que você ganhou trabalhando, pescando etc.). Seu saldo do jogo continua ∞.", []));
    if (Number(b.rendeu) > 0) ul.append(linha(`📈 Sua poupança rendeu +${fmt(b.rendeu)} 🪙 hoje!`, []));
    ul.append(linha(mod ? `🌾 Seu farm: ${fmt(cart)} 🪙` : `👛 Na carteira: ${fmt(cart)} 🪙`, [["⬇️ 10", () => bancoOp("dep", 10)], ["⬇️ 50", () => bancoOp("dep", 50)], ["⬇️ Tudo", () => bancoOp("dep", cart)]]));
    ul.append(linha(`🏦 No banco: ${fmt(ban)} 🪙`, [["⬆️ 10", () => bancoOp("saq", 10)], ["⬆️ 50", () => bancoOp("saq", 50)], ["⬆️ Tudo", () => bancoOp("saq", ban)]]));
    ul.append(linha("✍️ Outro valor", [["⬇️ Depositar", () => { const v = prompt("Quanto quer DEPOSITAR no banco?", ""); if (v) return bancoOp("dep", v.replace(",", ".")); }],
      ["⬆️ Sacar", () => { const v = prompt("Quanto quer SACAR do banco?", ""); if (v) return bancoOp("saq", v.replace(",", ".")); }]]));
    if (!mod) ul.append(linha(`💸 PIX para um morador · hoje: ${fmt(b.pix_hoje || 0)}/${fmt(PIX_DIA)}`, [["💸 Fazer PIX", async () => {
      let para = (prompt("PIX para qual morador? Digite o @ do Instagram (ex.: @leandro_4q)", "") || "").trim().toLowerCase(); if (!para) return;
      if (!para.startsWith("@")) para = "@" + para;
      const v = prompt(`Quanto quer mandar para ${para}? (sai do seu saldo no banco)`, ""); if (!v) return;
      if (!confirm(`Confirmar PIX de ${v} 🪙 para ${para}?`)) return;
      return bancoOp("pix", v.replace(",", "."), para); }]]));
    ul.append(linha(verExtrato ? "📜 Extrato (últimos movimentos)" : "📜 Extrato", [[verExtrato ? "Esconder" : "Ver", () => { verExtrato = !verExtrato; return abrirBanco(); }]]));
    if (verExtrato) {
      const ex = b.extrato || []; if (!ex.length) ul.append(linha("Nenhum movimento ainda.", []));
      for (const m of ex) { const [e, n] = NOME_MOV[m.tipo] || ["•", m.tipo], d = new Date(m.quando);
        ul.append(linha(`${e} ${n}${m.outro ? (m.tipo === "pix_in" ? " de " : " para ") + m.outro : ""} · ${["pix", "saq"].includes(m.tipo) ? "-" : "+"}${fmt(m.valor)} 🪙 · ${d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" })} ${d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}`, [])); }
    }
  }
  async function verCofre() {
    let t = null;
    if (sb) { const { data, error } = await sb.rpc("banco_cofre"); if (!error && data) t = data; }
    if (!t && modoDemo()) t = { total: demoBanco().saldo + 12345, contas: 27 };
    atividade = { e: "🔐", ate: performance.now() + 3000 };
    return avisar(t ? `🔐 O cofre da ilha guarda ${fmt(t.total)} 🪙 de ${t.contas} conta${t.contas == 1 ? "" : "s"}. Tudo trancadinho! 💰` : "🔐 O cofre está trancado... volte mais tarde!", 5000);
  }
  const atmAqui = () => !sala && !barco && !pesca && !fute && lugares.some(l => l.nome === "Caixa Eletrônico 24h" && pos.x >= l.x0 - 1 && pos.x <= l.x1 + 1 && pos.y >= l.y0 - 1 && pos.y <= l.y1 + 1);
  if ($("atm")) $("atm").onclick = () => { atividade = { e: "🏧", ate: performance.now() + 2000 }; abrirBanco(); };

  setTimeout(lerMissoes, 4000); setInterval(lerMissoes, 90000);

  // =====================================================================
  // ---------- IMERSÃO: entrar nos lugares (salas por dentro) ----------
  // =====================================================================
  const SALAS = window.SALAS || {}, ENTRADAS = window.ENTRADAS || [];
  const MATERIAS = ["MATEMÁTICA", "PORTUGUÊS", "HISTÓRIA DE FLORIPA", "GEOGRAFIA", "CIÊNCIAS", "INGLÊS", "ED. FÍSICA", "ARTES"];
  let salaView = { G: 6, ox: 0, oy: 0 }, aulaT = null, minhaMateria = null, velasAcesas = {}, proxGol = 0;
  const dentroMundo = ls => ls.some(l => { const m = margemLugar(l); return pos.x >= l.x0 - m && pos.x <= l.x1 + m && pos.y >= l.y0 - m && pos.y <= l.y1 + m; });   // entrar: só em cima do lugar (ou na porta, se o lugar fica dentro do quarteirão)
  const souProfessor = () => /professor/.test(sem(profissao || ""));
  function salaAnda(x, y) {
    const d = sala.def;
    if (x < 2 || x > d.w - 2 || y < d.parede + 2 || y > d.h - 1) return false;
    for (const m of d.moveis) if (m.s && x + 1 > m.x && x - 1 < m.x + m.w && y > m.y && y - 1 < m.y + m.h) return false;
    return true;
  }
  function salaPerto() {
    if (sala || barco || pesca || fute) return null;
    const fe0 = SALAS.musica && casas.find(c => (c.insta || "").toLowerCase() === FERNANDO);   // a escola fica colada no pub do Marcos: na porta do Fernando, a escola tem prioridade
    if (fe0 && Math.hypot(fe0.bx - pos.x, fe0.by - pos.y) < PORTA)
      return { id: "musica", txt: meuInsta() === FERNANDO ? "🎵 Entrar na sua Escola de Música" : "🎵 Entrar na Escola de Música do Fernando", lugar: "", dono: FERNANDO };
    for (const [nomeL, id, txt] of ENTRADAS) {
      if (!SALAS[id]) continue;
      const ls = lugares.filter(l => l.nome === nomeL); if (ls.length && dentroMundo(ls)) return { id, txt, lugar: nomeL };
    }
    if (SALAS.shopping) {                                  // o Shopping ficou pronto (03/12): sempre aberto
      const ls = lugares.filter(l => l.nome === "Obra do Shopping"); if (ls.length && dentroMundo(ls)) return { id: "shopping", txt: "🛍️ Entrar no Shopping da Ilha", lugar: "Obra do Shopping" }; }
    if (SALAS.estadio) {                                   // o Estádio do Avaí ficou pronto (04/12): sempre aberto
      const ls = lugares.filter(l => l.nome === "Obra do Estádio"); if (ls.length && dentroMundo(ls)) return { id: "estadio", txt: "🏟️ Entrar no Estádio do Avaí", lugar: "Obra do Estádio" }; }
    const eu = meuInsta(), mod = souModerador();
    let perto = null, dp = PORTA;
    for (const c of casas) { const ins = (c.insta || "").toLowerCase(); if (!ins) continue;
      if (ins === "@o_tokyo__" && eu !== ins) continue;                        // na casa da Tokyo entra o estúdio
      if (ins === FERNANDO && SALAS.musica) continue;                          // na casa do Fernando entra a Escola de Música (ele vai pra casa por dentro)
      if (!(ins === eu || mod || convidadoDe.has(ins))) continue;
      const d = Math.hypot(c.bx - pos.x, c.by - pos.y); if (d < dp) { dp = d; perto = c; } }
    if (perto) { const ins = perto.insta.toLowerCase(), nv = niveis[ins] || 1, tipo = nv >= 3 ? "prédio" : nv === 2 ? "sobrado" : "casa";
      return { id: "casa", casa: ins, nomeDono: perto.nome, txt: ins === eu ? `🏠 Entrar no seu ${tipo}` : `🏠 Entrar no ${tipo} de ${perto.nome}` + (mod && !convidadoDe.has(ins) ? " (moderação)" : "") }; }
    const tk = casas.find(c => (c.insta || "").toLowerCase() === "@o_tokyo__");
    if (tk && SALAS.tattoo && Math.hypot(tk.bx - pos.x, tk.by - pos.y) < PORTA) return { id: "tattoo", txt: "🖋️ Entrar no Estúdio de Tattoo da Tokyo", lugar: "", dono: "@o_tokyo__" };
    const fe = casas.find(c => (c.insta || "").toLowerCase() === FERNANDO);
    if (fe && SALAS.musica && Math.hypot(fe.bx - pos.x, fe.by - pos.y) < PORTA)
      return { id: "musica", txt: eu === FERNANDO ? "🎵 Entrar na sua Escola de Música" : "🎵 Entrar na Escola de Música do Fernando", lugar: "", dono: FERNANDO };
    return null;
  }
  function entrarSala(s) {
    if (s.id === "casa") return irAndar(s.casa, s.nomeDono, 0, true);
    const def = SALAS[s.id]; if (!def) return;
    sala = { id: s.id, def, lugar: s.lugar, dono: s.dono || null, mundo: { x: pos.x, y: pos.y } };
    pos = { x: def.w / 2, y: def.h - 3 }; alvo = null; dirigindo = false; sentado = null; atividade = null; forcar = true;
    avisar(`🚪 Você entrou: ${def.nome}`, 2500);
  }
  function sairSala(forcado) {
    if (!sala) return; if (!forcado && estouPreso()) return avisar("🔒 Você está preso(a)! Pague a fiança de 400 🪙 ou espere o tempo acabar.", 4000); if (sala.id === "estadio") saiuDoEstadio(); if (cantando) desligarMic(); if (musT || somAula) pararSomAula(); pos = { ...sala.mundo }; sala = null; sentado = null; atividade = null; aulaT = null; treinoT = null; arcade = null; alvo = null; forcar = true;
    avisar("🚪 Você saiu", 1500);
  }
  function levantar() { if (musT) { avisar("Você parou a aula de música (o certificado continua na mochila) 🎵", 3000); pararSomAula(); }
    if (aulaT) avisar("Você levantou antes do fim da aula 📖", 2500); if (treinoT) avisar("Você parou o treino antes de 1 minuto 🏋️", 2500);
    sentado = null; atividade = null; aulaT = null; treinoT = null; forcar = true; }
  function sentar(p, emo) {
    const [a, b, y] = p.banco; pos = { x: Math.max(a, Math.min(b, pos.x)), y }; alvo = null;
    sentado = { acao: p.acao }; atividade = emo ? { e: emo, ate: Infinity } : null; forcar = true;
  }
  function pontoPerto() {
    if (!sala || fute || pelada || penal) return null;
    const naCela = sala.def.cela && pos.x > 37 && pos.y < 31;
    let m = null, dm = Infinity;
    for (const p of sala.def.pontos || []) {
      if (p.so === "professor" && !souProfessor()) continue;
      if (p.acao === "cela" && naCela) continue;
      if (p.acao === "sair_cela" && !naCela) continue;
      if (p.dono && !(sala.casa && sala.casa.insta === meuInsta())) continue;      // só o dono usa
      if (p.soDono && !(sala.dono === meuInsta() || souModerador())) continue;
      if (p.soJuninho && !(souModerador() && (meuInsta() === "@_junin02_" || modoDemo()))) continue;   // 11/12: só o Juninho solta presos    // só o dono da sala (ex.: porta da casa do Fernando)
      const d = Math.hypot(p.x - pos.x, p.y - pos.y); if (d < p.r && d < dm) { dm = d; m = p; }
    }
    return m;
  }
  const CAMERAS = ["📹 Câmera 2: tudo tranquilo no Mercado Público", "📹 Câmera 5: pombo suspeito na Praça 🐦", "📹 Câmera 1: capivara atravessando a rua 🦫",
    "📹 Câmera 7: o malandro tá vendendo coco sem água de novo 🥥", "📹 Câmera 3: movimento no Pub de Rock 🤘", "📹 Câmera 4: alguém pescou uma bota no Trapiche 👢"];
  let proxCamera = 0, entrega = null;
  async function pegarEntrega() {
    if (entrega) return avisar(`📦 Você já tem uma entrega para ${entrega.nome}. Siga a seta!`, 3500);
    let insta;
    if (logado()) { const { data, error } = await sb.rpc("comecar_entrega"); if (error) return avisar("⚠️ " + erroImersao(error), 4000); insta = data.insta; }
    else if (modoDemo()) { const cs = casas.filter(c => c.insta); insta = cs[Math.random() * cs.length | 0].insta; }
    else return avisar("Entre com o seu @ (botão 🔗) para fazer entregas 📦", 4000);
    const c = casas.find(x => (x.insta || "").toLowerCase() === String(insta || "").toLowerCase());
    if (!c) return avisar("⚠️ Não achei o endereço dessa entrega. Tente de novo.", 3500);
    entrega = { insta, nome: c.nome, bairro: c.bairro || "", x: c.bx + 3, y: c.by + 3, t0: performance.now() };
    irPara({ nome: "Entrega: casa de " + c.nome, x: entrega.x, y: entrega.y, e: "📦", entrega: true });
    avisar(`📦 Entrega para ${c.nome}${entrega.bairro ? " (" + entrega.bairro.toLowerCase() + ")" : ""}! Siga a seta amarela 🛵`, 5000);
  }
  async function fazerEntrega() {
    if (!entrega || acaoEmAndamento) return; acaoEmAndamento = true;
    try {
      let ganho;
      if (logado()) { const { data, error } = await sb.rpc("entregar"); if (error) throw error; ganho = Number(data.ganho); moedas = Number(data.moedas); }
      else { const falta = 35000 - (performance.now() - entrega.t0);
        if (falta > 0) throw new Error(`CEDO: chegou rápido demais! Espere ${Math.ceil(falta / 1000)} segundos.`);
        ganho = /entregador/.test(sem(profissao || "")) ? 5 : 2.5; moedas = Math.round((moedas + ganho) * 100) / 100; localStorage.setItem("ilha_moedas_demo", moedas); }
      avisar(`📦 Entregue para ${entrega.nome}! +${fmt(ganho)} 🪙 · Volte ao Escritório de Entregas para pegar outra`, 5500); ganharXP("entrega");
      entrega = null; destino = null; hud();
    } catch (e) { const m = String(e && e.message || e);
      if (m.includes("CEDO")) avisar("⏱️ " + m.replace(/^.*CEDO: /, ""), 3500);
      else if (m.includes("EXPIROU") || m.includes("SEM_ENTREGA")) { avisar("⚠️ " + m.replace(/^.*?(EXPIROU|SEM_ENTREGA): /, ""), 4500); entrega = null; destino = null; }
      else avisar("⚠️ " + erroImersao(e), 4000);
    } finally { acaoEmAndamento = false; }
  }
  const GOLS = ["⚽ GOOOOL do Avaí!!", "😱 Na trave! Quase!", "🟨 Cartão amarelo pro adversário!", "🦁 Vai, Avaí!", "🧤 Que defesa do goleiro!", "📣 A torcida canta alto!"];
  const BOS = ["📋 B.O. registrado: alguém roubou a pizza do Júlio 🍕", "📋 B.O.: um pombo fez cocô no seu carro 🐦", "📋 B.O.: barulho no pub de rock depois das 22h 🤘",
    "📋 B.O.: o malandro da praia vendeu um coco sem água 🥥", "📋 B.O.: capivara invadiu a lagoa de novo 🦫"];
  async function fazerPonto(p) {
    const def = sala.def;
    if (modo3d && !sentado) efeito3D(p);
    if (sentado) return levantar();
    switch (p.acao) {
      case "sentar": sentar(p, ""); return avisar("🪑 Você sentou. Pode comer o que tem na mochila 🎒", 3000);
      case "gabinete": return trabalharGabinete(p.g);
      case "rezar": sentar(p, "🙏"); return avisar("🙏 Você sentou para rezar. Paz na ilha! 🕊️", 3500);
      case "jogo": sentar(p, "📺"); proxGol = performance.now() + 4000; return avisar("📺 Avaí em campo! Vai começar o jogo ⚽", 3000);
      case "deitar": sentar(p, "💤"); return avisar("🛏️ Você deitou para descansar. Sinta-se em casa! 💤", 3500);
      case "aula":
        sentar(p, "📖");
        if (logado()) { const { error } = await sb.rpc("comecar_aula"); if (error) { levantar(); return avisar("⚠️ " + erroImersao(error), 4000); } }
        else if (!modoDemo()) { levantar(); return avisar("Entre com o seu @ (botão 🔗) para ganhar certificado 📜", 4000); }
        aulaT = { t0: performance.now(), pedindo: false };
        return avisar("📖 Aula começando! Fique sentado 1 minuto para ganhar um certificado 📜", 4000);
      case "vela": {
        const n = (def.velas || []).length, agora = performance.now();
        const k = [...Array(n).keys()].find(i => !(velasAcesas[sala.id + i] > agora));
        if (k === undefined) return avisar("🕯️ Todas as velas estão acesas. Volte daqui a pouco 🙏", 3000);
        velasAcesas[sala.id + k] = agora + 120000; atividade = { e: "🕯️", ate: agora + 3000 };
        if (conectado) canal.send({ type: "broadcast", event: "vela", payload: { s: sala.id, i: k } });
        return avisar("🕯️ Você acendeu uma vela. Faça um pedido! ✨", 3500); }
      case "loja": return abrirLoja(p.loja || def.loja);
      case "provador": return abrirGuardaRoupa();
      case "espelho": { const t = minhasTattoos();
        return avisar(t.length ? `🪞 Suas tatuagens: ${t.map(x => x[0]).join(" ")} · ficou estiloso!` : "🪞 Nenhuma tatuagem ainda... que tal a primeira? 🖋️", 4000); }
      case "aula_prof": return escolherMateria();
      case "treinar": atividade = { e: "🥋", ate: performance.now() + 8000 }; return avisar("🥋 Treino puxado no tatame! Oss! 💪", 3500);
      case "saco": atividade = { e: "💥", ate: performance.now() + 2500 }; return avisar(["💥 POW!", "🥊 Direto no saco!", "💥 Cruzado de direita!"][Math.random() * 3 | 0], 2000);
      case "bo": return avisar(BOS[Math.random() * BOS.length | 0], 4500);
      case "banco": return abrirBanco();
      case "cofre": return verCofre();
      case "cela": pos = { x: def.cela.dentro[0], y: def.cela.dentro[1] }; alvo = null; atividade = { e: "😅", ate: performance.now() + 5000 }; forcar = true;
        return avisar("🚔 Você foi preso... de brincadeira! 😅", 3500);
      case "deposito": return abrirDeposito();
      case "presos": return abrirPresos();
      case "sair_cela": if (estouPreso()) return pagarFianca();
        pos = { x: def.cela.fora[0], y: def.cela.fora[1] }; alvo = null; atividade = null; forcar = true;
        return avisar("🔓 Fiança paga (de mentira). Comporte-se, hein! 😄", 3500);
      case "palco": pos = { x: 30, y: 16 }; alvo = null; atividade = { e: "🎤", ate: performance.now() + 15000 }; forcar = true;
        return abrirKaraoke();
      case "cinema": return abrirCinema();
      case "fonte": atividade = { e: "🪙", ate: performance.now() + 3000 };
        return avisar(["🪙 Plim! Pedido feito: que a obra da Usina saia logo ⚡", "🪙 Plim! Você pediu um peixe raro ✨", "🪙 Plim! Pediu pra virar prefeito 🗳️", "🪙 Plim! A fonte guardou seu desejo 💫"][Math.random() * 4 | 0], 3500);
      case "show": atividade = { e: "🙌", ate: performance.now() + 8000 }; return avisar("🙌 Que show! 🎶", 2500);
      case "cameras": sentar(p, "📹"); cctv = { pag: 0, zoom: null }; return avisar("📹 Câmeras AO VIVO: quem estiver online aparece aqui. Toque numa câmera para ampliar.", 4000);
      case "alvo": atividade = { e: "🎯", ate: performance.now() + 5000 }; return avisar(["🎯 Na mosca!", "🎯 Quase no centro!", "🎯 Tiro certeiro!"][Math.random() * 3 | 0], 2500);
      case "caminhao": atividade = { e: "🚨", ate: performance.now() + 6000 }; return avisar("🚒 UÓÓÓ UÓÓÓ! O caminhão saiu pra um resgate... era um gato na árvore 🐈", 4500);
      case "mangueira": atividade = { e: "💦", ate: performance.now() + 5000 }; return avisar("🧯 Treino com a mangueira: fogo apagado! 💦", 3000);
      case "alarme": atividade = { e: "🔔", ate: performance.now() + 3000 }; return avisar("🔔 TRIM TRIM! Todo mundo pro caminhão! 🚒", 3000);
      case "pegar_entrega": return pegarEntrega();
      case "elevador": return abrirElevador();
      case "equip": return abrirEquip();
      case "pelada": return entrarPelada();
      case "penaltis": return comecarPenal();
      case "torcer": sentar(p, "📣"); return avisar("📣 Você está na torcida! Toque em 🌊 Puxar a OLA e a arquibancada inteira levanta", 4500);
      case "placa_estadio": return abrirPlacaEstadio();
      case "obra_tn": return entregarObraTN(p.obra);
      case "voltar_tn": return comecarTravessia();
      case "placa_tn": return abrirPlacaTN();
      case "aula_musica": return comecarAulaMusica(p);
      case "tabela_musica": j2("🎵 Escola de Música do Fernando", "Cada aula dura 1 minuto, com som de verdade, e dá um certificado na mochila 🎒. 90% de cada aula vai para o professor Fernando e 10% para a moderação. O Fernando pode dar aula AO VIVO no microfone 🎙️");
        $("j2-lista").replaceChildren(...AULAS_MUSICA.map(a => linha(`${a[2]} Aula de ${a[1].replace("Certificado de ", "")} · ${a[3]} 🪙`, [])));
        return;
      case "casa_dono": { const ins = sala.dono, nm = (porInsta[ins] || {}).nome || "Fernando", an = andaresDe[ins] || {};
        const ne = Object.keys(an).find(k => an[k] === "escola_musica");             // prédio com a escola num andar: abre o elevador
        sala.casa = sala.casa || { insta: ins, nome: nm, andar: ne && maxAndar(ins) >= +ne ? +ne : ins === FERNANDO ? 0 : -1, tipo: "escola_musica" };   // 11/12: sempre abre o elevador
        return abrirElevador(); }
      case "reformar": return abrirReforma();
      case "convidar": return abrirConvites();
      case "cozinhar": return abrirCozinha();
      case "horta": return colherHorta();
      case "cinema_casa": return abrirCinema(true);
      case "estudio": return abrirKaraoke();
      case "nadar": atividade = { e: "🏊", ate: performance.now() + 9000 }; forcar = true; return avisar("🏊 Tchibum! Que água gostosa 💦", 3000);
      case "festa": { const k = KARAOKE.find(x => /Dancing Queen/.test(x.nome)) || KARAOKE[0];
        return abrirTelao("🎧 DJ na cobertura", k.yt, "Festa na piscina! Quem estiver aqui vê você dançando 🎉", "🎉"); }
      case "arcade": return comecarArcade(p.jogo);
      case "galinhas": atividade = { e: "🐔", ate: performance.now() + 4000 }; forcar = true; return avisar("🐔 Có-có-ricó! As galinhas adoraram o milho 🌽", 3000);
      case "vaca": atividade = { e: "❤️", ate: performance.now() + 4000 }; forcar = true; return avisar("🐄 Muuu! A vaca gostou do carinho ❤️", 3000);
      case "cavalo": atividade = { e: "🐴", ate: performance.now() + 4000 }; forcar = true; return avisar("🐴 Iiirrí! O cavalo ficou brilhando depois da escovada ✨", 3000);
      case "ovelhas": atividade = { e: "🐑", ate: performance.now() + 4000 }; forcar = true; return avisar("🐑 Méééé! As ovelhas adoraram o carinho ☁️", 3000);
      case "colheita": atividade = { e: "🌽", ate: performance.now() + 6000 }; forcar = true; return avisar("🌽 Você ajudou na colheita! A barraca agradece 🧺", 3000);
      case "recordes_games": return abrirRanking();
      case "treinar_casa": return comecarTreino(p);
      case "escritorio": return $("trabalhar").onclick();
    }
  }
  function escolherMateria() {
    refazerJanela = null;
    j2("📚 Qual a matéria de hoje?", "A matéria aparece na lousa para todo mundo que estiver na sala. Depois é só ficar na sala dando aula: o salário cai a cada minuto.");
    const ul = $("j2-lista"); ul.replaceChildren();
    MATERIAS.forEach((m, k) => ul.append(linha(m, [["Escolher", async () => {
      minhaMateria = k; forcar = true; $("janela2").hidden = true;
      if (!trab) $("trabalhar").onclick(); else avisar(`📚 Na lousa: ${m}`, 2500); }]])));
  }
  const erroImersao = e => { const m = String(e && e.message || e);
    return m.includes("SEM_BONECO") ? "Ative seu boneco primeiro (botão 🔗)." : m.includes("DESCANSO") ? "A próxima aula começa daqui a pouco (1 certificado a cada 5 minutos)."
      : m.includes("PRONTA") ? "Essa obra já está pronta! 🎉" : m.includes("SEM_OBRA") ? "Nenhuma obra em andamento agora."
      : m.includes("CEDO") ? "Ainda não deu 1 minuto." : m.includes("SEM_TURNO") || m.includes("SEM_AULA") ? "Comece de novo." : m.includes("function") ? "Isso ainda não está ligado no servidor." : erroLoja(e); };
  async function terminarAula() {
    if (!aulaT || aulaT.pedindo) return; aulaT.pedindo = true;
    try {
      if (logado()) { const { data, error } = await sb.rpc("assistir_aula"); if (error) throw error;
        await lerMochila(); avisar(`📜 Aula concluída! Você ganhou um certificado (${data.aulas} esta semana) 🎓`, 5000); }
      else { demoDar("Certificado de aula", "📜"); await lerMochila(); avisar("📜 Aula concluída! Você ganhou um certificado 🎓", 5000); }
    } catch (e) { avisar("⚠️ " + erroImersao(e), 4500); }
    aulaT = null; sentado = null; atividade = null; forcar = true;
  }
  // ---------- 🎵 Escola de Música do Fernando: aula de 1 minuto com som gerado no navegador (sem música de ninguém) ----------
  let musT = null, somAula = null;
  async function comecarAulaMusica(p) {
    const a = AULAS_MUSICA.find(x => x[0] === p.aula); if (!a) return;
    const inst = a[1].replace("Certificado de ", "");
    if (!logado() && !modoDemo()) return avisar("Entre com o seu @ (botão 🔗) para fazer aula 🎵", 4000);
    if (!confirm(`Fazer a aula de ${inst} por ${a[3]} 🪙? A aula dura 1 minuto e você ganha o certificado. 90% vai para o professor Fernando.`)) return;
    try {
      if (logado()) { const { data, error } = await sb.rpc("comprar", { p_id: a[0] }); if (error) throw error; moedas = Number(data); }
      else { if (moedas < a[3]) throw new Error("SEM_MOEDAS"); demoDar(a[1], a[2]); moedas -= a[3]; localStorage.setItem("ilha_moedas_demo", moedas); }
    } catch (e) { return avisar("⚠️ " + erroLoja(e), 4500); }
    hud(); lerMochila();
    sentar(p, a[2]); musT = { t0: performance.now(), e: a[2], inst, id: a[0] };
    tocarAula(a[0]);
    avisar(`${a[2]} Aula de ${inst} começando! Fique 1 minuto e curta o som 🎶 (o certificado já está na mochila 🎒)`, 4500);
  }
  function terminarAulaMusica() {
    const m = musT; pararSomAula(); sentado = null; atividade = null; forcar = true;
    if (m) avisar(`🎓 Aula de ${m.inst} concluída! ${m.e} Certificado na sua mochila. Valeu, professor Fernando! 🎵`, 5000);
  }
  function pararSomAula() {
    musT = null;
    if (somAula) { clearInterval(somAula.iv); try { somAula.ac.close(); } catch (e) { } somAula = null; }
  }
  function tocarAula(id) {
    if (somAula) { clearInterval(somAula.iv); try { somAula.ac.close(); } catch (e) { } somAula = null; }
    let ac; try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return; }
    const vol = ac.createGain(); vol.gain.value = 0.22; vol.connect(ac.destination);
    const hz = n => 440 * Math.pow(2, (n - 69) / 12);
    const nota = (n, t, dur, tipo, g = 0.5, vib = 0) => {            // uma nota com ataque rápido e caída suave
      const o = ac.createOscillator(), e = ac.createGain(); o.type = tipo; o.frequency.setValueAtTime(hz(n), t);
      if (vib) { const l = ac.createOscillator(), lg = ac.createGain(); l.frequency.value = 5.5; lg.gain.value = vib; l.connect(lg); lg.connect(o.frequency); l.start(t); l.stop(t + dur + 0.05); }
      e.gain.setValueAtTime(0.0001, t); e.gain.exponentialRampToValueAtTime(g, t + 0.01); e.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(e); e.connect(vol); o.start(t); o.stop(t + dur + 0.05); };
    const ruido = (t, dur, g, corte) => {                            // caixa e chimbal da bateria
      const b = ac.createBuffer(1, ac.sampleRate * dur, ac.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      const s = ac.createBufferSource(), f = ac.createBiquadFilter(), e = ac.createGain(); s.buffer = b; f.type = "highpass"; f.frequency.value = corte;
      e.gain.setValueAtTime(g, t); e.gain.exponentialRampToValueAtTime(0.0001, t + dur); s.connect(f); f.connect(e); e.connect(vol); s.start(t); };
    const bumbo = t => { const o = ac.createOscillator(), e = ac.createGain(); o.frequency.setValueAtTime(140, t); o.frequency.exponentialRampToValueAtTime(45, t + 0.15);
      e.gain.setValueAtTime(0.9, t); e.gain.exponentialRampToValueAtTime(0.0001, t + 0.25); o.connect(e); e.connect(vol); o.start(t); o.stop(t + 0.3); };
    const ACORDES = [[60, 64, 67], [55, 59, 62], [57, 60, 64], [53, 57, 60]];   // Dó, Sol, Lá menor, Fá (a sequência mais famosa da música)
    const ESCALA = [60, 62, 64, 65, 67, 69, 71, 72, 71, 69, 67, 65, 64, 62, 60, 60];   // dó-ré-mi-fá-sol-lá-si-dó e volta
    let passo = 0; const bpm = 96, colc = 60 / bpm / 2;               // colcheia
    const tick = () => {
      const t = ac.currentTime + 0.05, k = passo++, ac0 = ACORDES[Math.floor(k / 8) % 4];
      if (id === "mus_violao") { const ord = [0, 1, 2, 1, 0, 2, 1, 2]; nota(ac0[ord[k % 8]] - (k % 8 === 0 ? 12 : 0), t, 0.9, "triangle", 0.45); }
      else if (id === "mus_teclado") { if (k % 4 === 0) ac0.forEach(n => nota(n, t, 1.0, "sine", 0.18)); nota(ESCALA[k % 16] + 12, t, 0.3, "square", 0.08); }
      else if (id === "mus_bateria") { if (k % 4 === 0 || k % 8 === 5) bumbo(t); if (k % 4 === 2) ruido(t, 0.18, 0.5, 1200); ruido(t, 0.05, 0.18, 7000); }
      else if (id === "mus_canto") { if (k % 2 === 0) nota(ESCALA[(k / 2) % 16], t, colc * 1.9, "sine", 0.4, 4); if (k % 8 === 0) ac0.forEach(n => nota(n - 12, t, 1.6, "triangle", 0.06)); }
    };
    somAula = { ac, iv: setInterval(tick, colc * 1000) }; tick();
  }
  // ---------- 🎛️ PRODUTOR DE EVENTOS: equipamentos do palco (eventos.sql) ----------
  const EQUIP = [["cob", "Refletor COB", "💡", "luz", 80, 0.3], ["parled", "Par LED", "🔦", "luz", 60, 0.2], ["moving", "Moving Head", "🎇", "luz", 250, 1.0],
    ["beam", "Beam", "🔆", "luz", 300, 1.2], ["caixa", "Caixa de som", "🔊", "som", 100, 0.4], ["sub", "Subwoofer", "📢", "som", 150, 0.6],
    ["q15", "Estrutura Q15", "🏗️", "estrutura", 120, 0.4], ["q30", "Estrutura Q30", "🏗️", "estrutura", 220, 0.8], ["q50", "Estrutura Q50", "🏗️", "estrutura", 400, 1.5],
    ["led_p3", "Painel de LED P3", "📺", "led", 200, 0.8], ["led_p2", "Painel de LED P2", "📺", "led", 350, 1.3], ["led_indoor", "Painel de LED indoor", "🖥️", "led", 300, 1.0],
    ["led_outdoor", "Painel de LED outdoor", "🌆", "led", 500, 2.0]];   // igual ao equip_catalogo
  let palco = {}, meusEquip = {}, palcoLido = -1e9;
  const souProdutor = () => chaveProf() === "produtor_eventos" && !souModerador();   // a moderação só olha a loja (não compra)
  async function lerPalco(forcarLer) {
    if (!forcarLer && performance.now() - palcoLido < 60000) return; palcoLido = performance.now();
    if (modoDemo() && !logado()) { palco = JSON.parse(localStorage.getItem("ilha_equip_demo") || "{}"); meusEquip = palco; return; }
    if (!sb) return;
    const r = await sb.rpc("equip_palco"); if (!r.error && r.data) palco = r.data;
    if (logado() && souProdutor()) { const m = await sb.rpc("meus_equip"); if (!m.error && m.data) meusEquip = m.data; }
  }
  const bonusEquip = () => Math.min(12, EQUIP.reduce((a, e) => a + (meusEquip[e[0]] || 0) * e[5], 0));
  async function abrirEquip() {
    refazerJanela = abrirEquip; await lerPalco(true);
    const pode = souProdutor(), mod = souModerador();
    j2("🎛️ Equipamentos do palco", mod ? "👀 Modo moderação: só para ver. Aqui está o catálogo com preços e bônus, e quanto o Produtor de Eventos já montou no palco (a moderação não compra)." : pode ? `Tudo que você compra aparece montado no palco para a ilha inteira ver, e cada equipamento aumenta seu salário trabalhando aqui. Seu bônus agora: +${fmt(bonusEquip())} 🪙 por minuto (máximo +12). Máximo de 4 de cada.`
      : "Equipamentos do Produtor de Eventos montados no palco. Quem compra é o produtor 🎛️");
    const ul = $("j2-lista"); ul.replaceChildren();
    const nomes = { luz: "💡 ILUMINAÇÃO", som: "🔊 SOM", estrutura: "🏗️ ESTRUTURAS", led: "📺 PAINÉIS DE LED" }; let ult = "";
    for (const e of EQUIP) {
      if (e[3] !== ult) { ult = e[3]; const li = document.createElement("li"); li.style.cssText = "color:#ffcd50;font-weight:bold;padding-top:10px"; li.textContent = nomes[e[3]]; ul.append(li); }
      const tenho = (pode ? meusEquip[e[0]] : palco[e[0]]) || 0;
      ul.append(linha(`${e[2]} ${e[1]} · ${tenho}/4` + (pode || mod ? ` · ${e[4]} 🪙 · +${String(e[5]).replace(".", ",")}/min` : ""),
        pode && tenho < 4 ? [["Comprar", () => comprarEquip(e)]] : []));
    }
  }
  async function comprarEquip(e) {
    if (!confirm(`Comprar ${e[1]} por ${e[4]} 🪙? Ele vai aparecer no palco do Espaço de Eventos.`)) return;
    if (logado()) { const { data, error } = await sb.rpc("comprar_equip", { p_id: e[0] }); if (error) throw error;
      moedas = Number(data.moedas); meusEquip = data.meus || {}; palco = data.palco || {}; }
    else { if (moedas < e[4]) throw new Error("SEM_MOEDAS"); moedas -= e[4]; localStorage.setItem("ilha_moedas_demo", moedas);
      meusEquip[e[0]] = (meusEquip[e[0]] || 0) + 1; palco = meusEquip; localStorage.setItem("ilha_equip_demo", JSON.stringify(meusEquip)); }
    hud(); avisar(`${e[2]} ${e[1]} montado no palco! 🎶`, 3500); await abrirEquip();
  }
  async function bonusDoProdutor() {
    if (!souProdutor() || souModerador() || !(trab && trab.info && /Espaço de Eventos/.test(trab.info.nome || ""))) return;
    try {
      if (logado()) { const { data, error } = await sb.rpc("bonus_produtor"); if (error) return;
        if (data.ganho > 0) { moedas = Number(data.moedas); hud(); setTimeout(() => avisar(`🎛️ +${fmt(data.ganho)} 🪙 de bônus pelos equipamentos do palco!`, 3500), 1800); } }
      else { const g = bonusEquip(); if (g > 0) { moedas = Math.round((moedas + g) * 100) / 100; localStorage.setItem("ilha_moedas_demo", moedas); hud();
        setTimeout(() => avisar(`🎛️ +${fmt(g)} 🪙 de bônus pelos equipamentos do palco!`, 3500), 1800); } }
    } catch (e) { }
  }
  // desenho do palco no 2D (por cima da sala)
  function palco2D(R, agora) {
    const q = k => palco[k] || 0, t = agora / 1000;
    const est = q("q50") ? 3 : q("q30") ? 2 : q("q15") ? 1 : 0;
    if (est) { const larg = 0.4 + est * 0.25, alt = 7 + est; R(8.5, 10 - alt + 9, larg, alt, "#9a9aa8"); R(51.2, 10 - alt + 9, larg, alt, "#9a9aa8"); R(8.5, 10 - alt + 9, 43.2, larg, "#b0b0bc"); }
    const led = q("led_outdoor") ? 4 : q("led_p2") ? 3 : q("led_indoor") ? 2 : q("led_p3") ? 1 : 0;
    if (led) { const x0 = 18 - led, w = 24 + led * 2, n = 6 + led * 3;
      for (let k = 0; k < n; k++) R(x0 + k * w / n, 2, w / n, 6, `hsl(${(k * 360 / n + t * 90) % 360},90%,${45 + 15 * Math.sin(t * 3 + k)}%)`); }
    for (let k = 0; k < q("caixa"); k++) { R(9.2, 16 - k * 1.6, 1.6, 1.4, "#1a1a1e"); R(49.2, 16 - k * 1.6, 1.6, 1.4, "#1a1a1e"); }
    for (let k = 0; k < q("sub"); k++) { R(4 + (k % 2) * 2.6, 17 + (k > 1 ? -2.6 : 0), 2.4, 2.4, "#101014"); R(53.4 - (k % 2) * 2.6, 17 + (k > 1 ? -2.6 : 0), 2.4, 2.4, "#101014"); }
    const cores = ["#ff3ad0", "#3ae8ff", "#ffe03a", "#7a5aff"];
    for (let k = 0; k < q("parled"); k++) R(14 + k * 9, 19.2, 1.2, 0.8, cores[(k + Math.floor(t * 2)) % 4]);
    const art = q("cob") ? artistaNoPalco() : null;
    if (art) { R(art.x - 3, art.y - 6, 6, 7, "rgba(255,246,208,0.22)"); R(art.x - 2, art.y - 5, 4, 5, "rgba(255,246,208,0.22)"); }   // canhão seguidor
    for (let k = 0; k < q("cob"); k++) R(29.3 + (k - (q("cob") - 1) / 2) * 8, 9.4, 1.4, 0.8, Math.floor(t * 3 + k) % 2 ? "#fff6d0" : "#806a40");
    for (let k = 0; k < q("moving") + q("beam"); k++) R(16 + k * 4, 9.2, 1, 1, "#e8e8f0");
  }
  // quem está em cima do palco (x 8 a 52, y 10 a 20 da sala): o refletor COB mira nessa pessoa, como canhão seguidor
  function artistaNoPalco() {
    const no = (x, y) => x >= 8 && x <= 52 && y >= 10 && y <= 20.5;
    if (sala && sala.id === "eventos" && no(pos.x, pos.y)) return { x: pos.x, y: pos.y };
    const agora = performance.now();
    for (const o of outros.values()) if (o.sa === "eventos" && agora - (o.ts || 0) < 30000 && no(o.rx, o.ry)) return { x: o.rx, y: o.ry };
    return null;
  }
  // desenho do palco no 3D
  function palco3D(d, t, P) {
    const q = k => palco[k] || 0, C = R3.caixa, art = q("cob") ? artistaNoPalco() : null;
    const est = q("q50") ? 3 : q("q30") ? 2 : q("q15") ? 1 : 0, topo = P + 11 + est * 2, gr = 0.25 + est * 0.12;
    if (est) { for (const x of [8.8, 51.2]) { C(x - gr, 0, 11 - gr, x + gr, topo, 11 + gr, "#a0a0ac"); for (let y = 1; y < topo; y += 1.5) C(x - gr - 0.05, y, 11 - gr - 0.05, x + gr + 0.05, y + 0.12, 11 + gr + 0.05, "#c0c0cc"); }
      C(8.8 - gr, topo - gr * 2, 11 - gr, 51.2 + gr, topo, 11 + gr, "#b0b0bc"); }
    const led = q("led_outdoor") ? 4 : q("led_p2") ? 3 : q("led_indoor") ? 2 : q("led_p3") ? 1 : 0;
    if (led) { const x0 = 18 - led, w = 24 + led * 2, n = 6 + led * 3, y0 = 1.5, h = 6 + led;
      C(x0 - 0.3, y0 - 0.3, 10.1, x0 + w + 0.3, y0 + h + 0.3, 10.4, "#18181c");
      for (let k = 0; k < n; k++) for (let r = 0; r < 3; r++) { const hue = (k * 360 / n + r * 40 + t * 90) % 360;
        C(x0 + k * w / n, y0 + r * h / 3, 10.45, x0 + (k + 0.92) * w / n, y0 + (r + 0.92) * h / 3, 10.55, `hsl(${hue},90%,${45 + 15 * Math.sin(t * 3 + k + r)}%)`); } }
    for (let k = 0; k < q("caixa"); k++) for (const x of [9.4, 49.4]) C(x, k * 1.7, 15, x + 1.6, k * 1.7 + 1.6, 16.6, "#1a1a1e");
    for (let k = 0; k < q("sub"); k++) for (const x of [4 + (k % 2) * 2.8, 53.4 - (k % 2) * 2.8]) C(x, k > 1 ? 2.6 : 0, 17, x + 2.5, (k > 1 ? 2.6 : 0) + 2.5, 19.5, "#101014");
    const cores = ["#ff3ad0", "#3ae8ff", "#ffe03a", "#7a5aff"], yT = est ? topo - 0.6 : P - 1.5;
    if (!est && q("cob") + q("parled") + q("moving") + q("beam")) {          // sem estrutura: vara de luz pendurada por 2 cabos
      C(9, yT, 12.2, 51, yT + 0.4, 12.6, "#3a3a44"); for (const x of [12, 48]) C(x, yT + 0.4, 12.3, x + 0.15, P + 14, 12.45, "#222228"); }
    for (let k = 0; k < q("parled"); k++) { const x = 14 + k * 9, c = cores[(k + Math.floor(t * 2)) % 4]; C(x, yT - 1, 12.4, x + 1.1, yT, 13.4, "#202028"); R3.feixe(x + 0.55, yT - 1, 12.9, x + 0.55 + Math.sin(t + k) * 3, 15, 3, c, 30); }   // banho de cor no palco
    for (let k = 0; k < q("cob"); k++) { const x = 29.1 + (k - (q("cob") - 1) / 2) * 8, on = !!art || Math.floor(t * 1.5 + k) % 3 !== 2;   // refletor COB: lata grande com lente que acende (fica acesa mirando quem está no palco)
      C(x - 0.3, yT - 2.2, 11.6, x + 2.1, yT, 13.6, "#2a2a32"); C(x + 0.8, yT - 0.1, 12.4, x + 1, yT + 0.4, 12.6, "#2a2a32");
      C(x - 0.1, yT - 2, 13.6, x + 1.9, yT - 0.2, 13.75, on ? "#fff8dc" : "#6a5a40");
      if (art) { R3.feixe(x + 0.9, yT - 1.1, 13.7, art.x, art.y, 2.8, "#fff2c0", 70, 1.2); R3.poca(art.x, art.y, 2.4, "#fff6d0", 90, 1.2); }   // mira no artista
      else if (on) { R3.feixe(x + 0.9, yT - 1.1, 13.7, x + 0.9, 17, 4.5, "#fff2c0", 55, 1.2); R3.poca(x + 0.9, 17, 3.5, "#fff6d0", 70, 1.2); } }
    for (let k = 0; k < q("moving"); k++) { const x = 16 + k * 8; C(x, yT - 1.4, 11, x + 1.2, yT, 12.2, "#e0e0ea"); R3.feixe(x + 0.6, yT - 1.4, 11.6, 30 + Math.sin(t * 1.3 + k * 1.7) * 22, 26 + Math.cos(t + k) * 10, 3.5, cores[k % 4], 44); }
    for (let k = 0; k < q("beam"); k++) { const x = 20 + k * 6; C(x, yT - 1.2, 11, x + 1, yT, 12, "#d0d0dc"); R3.feixe(x + 0.5, yT - 1.2, 11.5, x + 0.5 + Math.sin(t * 2 + k) * 14, 40, 1.2, cores[(k + 2) % 4], 60); }
  }
  function professorNaSala() {
    if (!sala || !/^escola/.test(sala.id)) return null;
    if (trab && minhaMateria !== null) return { nome, m: minhaMateria };
    for (const o of outros.values()) if (o.sa === sala.id && o.lo !== null && o.lo !== undefined && nomesOn[o.id]) return { nome: nomesOn[o.id].nome, m: o.lo };
    return null;
  }
  // ---------- tatuagens (compradas no estúdio da Tokyo, aparecem no boneco) ----------
  const TATU = [["Tatuagem de coração", "❤️", "#d02040"], ["Tatuagem de âncora", "⚓", "#2a3a8a"], ["Tatuagem de estrela", "⭐", "#e8b020"],
    ["Tatuagem de flor", "🌺", "#e04888"], ["Tatuagem de caveira", "💀", "#202020"], ["Tatuagem da ilha", "🏝️", "#2a9a5a"], ["Tatuagem de dragão", "🐉", "#3a8a3a"]];
  const minhasTattoos = () => TATU.filter(t => itens.some(x => x.item === t[0])).map(t => [t[1], t[2]]);
  const minhaTattoo = () => { const t = minhasTattoos(); return t.length ? t[t.length - 1][0] : ""; };
  const corTattoo = e => (TATU.find(t => t[1] === e) || [])[2];
  const ACESS = [["Boné vermelho", "🧢"], ["Óculos escuros", "🕶️"], ["Chapéu de praia", "👒"], ["Fone de ouvido", "🎧"], ["Coroa dourada", "👑"]];
  // 👕 LOJA DE ROUPAS (roupas.sql): o que dá para vestir. slot: cab (cabeça), ros (rosto), pes (pescoço), rp (roupa)
  const WEAR = { "Boné vermelho": ["cab", "🧢"], "Chapéu de praia": ["cab", "👒"], "Fone de ouvido": ["cab", "🎧"], "Coroa dourada": ["cab", "👑"],
    "Touca de lã": ["cab", "touca"], "Laço de cabelo": ["cab", "laco"], "Chapéu de cowboy": ["cab", "cowboy"],
    "Óculos escuros": ["ros", "🕶️"], "Óculos de grau": ["ros", "grau"], "Cordão de ouro": ["pes", "cordao"],
    "Regata de praia": ["rp", "regata"], "Camisa do Avaí": ["rp", "avai"], "Camisa havaiana": ["rp", "havaiana"], "Moletom com capuz": ["rp", "moletom"],
    "Vestido florido": ["rp", "vestido"], "Jaqueta jeans": ["rp", "jaqueta"], "Terno elegante": ["rp", "terno"],
    // 🎁 exclusivos da Caça aos Presentes (vêm numerados: "Gorro do Noel #07")
    "Gorro do Noel": ["cab", "noel"], "Tiara de Rena": ["cab", "rena"], "Estrela Dourada": ["cab", "estrela"], "Cachecol de Natal": ["pes", "cachecol"], "Suéter de Natal": ["rp", "sueter"], "Floco de Neve Brilhante": ["cab", "floco"] };
  const wearDe = n => n ? (WEAR[n] || WEAR[String(n).replace(/ #\d+$/, "")]) : null;
  const VSLOTS = [["cab", "🧢 Cabeça"], ["ros", "👓 Rosto"], ["pes", "📿 Pescoço"], ["rp", "👕 Roupa"]];
  let look = JSON.parse(localStorage.getItem("ilha_look") || "null");            // null = nunca abriu o guarda-roupa (veste o acessório mais caro, como antes)
  let genero = localStorage.getItem("ilha_genero") || "", generoInfo = { trocas: +(localStorage.getItem("ilha_genero_trocas") || 0), liberado: false };
  const tenho = n => !!n && itens.some(x => x.item === n);
  // o acessório vai junto no campo "ac" (cabeça;rosto;pescoço;roupa;gênero): quem tem versão antiga do site só vê o chapéu
  const meuAcessorio = () => { let cab = "", ros = "", pes = "", rp = "";
    if (look) { for (const [sl] of VSLOTS) if (tenho(look[sl]) && wearDe(look[sl])) { const k = wearDe(look[sl])[1]; if (sl === "cab") cab = k; else if (sl === "ros") ros = k; else if (sl === "pes") pes = k; else rp = k; } }
    else for (const [n, e] of ACESS) if (tenho(n)) { if (e === "🕶️") ros = e; else cab = e; }
    if (!ros && !pes && !rp && genero !== "f") return cab;
    return [cab, ros, pes, rp, genero === "f" ? "f" : ""].join(";"); };
  async function lerVisual() {
    if (!logado()) return;
    const { data, error } = await sb.rpc("meu_visual"); if (error || !data) return;
    genero = data.genero || ""; generoInfo = { trocas: data.trocas || 0, liberado: !!data.liberado };
    localStorage.setItem("ilha_genero", genero);
    if (data.look && Object.keys(data.look).length) { look = data.look; localStorage.setItem("ilha_look", JSON.stringify(look)); }
    forcar = true;
  }
  async function salvarLook() {
    localStorage.setItem("ilha_look", JSON.stringify(look)); forcar = true;
    if (logado()) { const { error } = await sb.rpc("salvar_look", { p_look: look }); if (error && !/function|SEM_BONECO/.test(error.message)) avisar("⚠️ " + error.message, 3000); }
  }
  async function escolherGenero(g) {
    if (g === genero) return;
    const livre = !genero, podeTrocar = livre || generoInfo.trocas < 1 || generoInfo.liberado || souModerador();
    if (!podeTrocar) return avisar("🔒 Você já trocou o gênero 1 vez. Peça para a moderação liberar outra troca.", 4500);
    if (!livre && !confirm("Trocar o gênero do boneco? Você só pode trocar 1 vez; depois, só a moderação libera.")) return;
    if (logado()) { const { data, error } = await sb.rpc("definir_genero", { p_genero: g });
      if (error) return avisar("⚠️ " + (/GENERO_TRAVADO/.test(error.message) ? "Você já trocou o gênero 1 vez. Peça para a moderação liberar." : /function/.test(error.message) ? "O gênero ainda não está ligado no servidor." : error.message), 4500);
      generoInfo = { trocas: data.trocas || 0, liberado: !!data.liberado }; }
    else if (modoDemo()) { if (!livre) { generoInfo.trocas++; localStorage.setItem("ilha_genero_trocas", generoInfo.trocas); } }
    else return avisar("Entre com o seu @ (botão 🔗) para escolher o gênero.", 3500);
    genero = g; localStorage.setItem("ilha_genero", g); forcar = true;
    avisar(g === "f" ? "♀️ Pronto! Seu boneco agora é feminino" : "♂️ Pronto! Seu boneco agora é masculino", 3000);
  }
  // guarda-roupa: gênero + vestir/tirar o que está na mochila (abre no provador do Shopping ou no botão 👕 da paleta)
  async function abrirGuardaRoupa() {
    await lerMochila();
    j2("🪞 Guarda-roupa", "Vista o que você comprou na Loja de Roupas do Shopping. Todo mundo vê!");
    const ul = $("j2-lista"); ul.replaceChildren();
    const resta = !genero ? "escolha livre" : (generoInfo.trocas < 1 || generoInfo.liberado || souModerador()) ? "pode trocar 1 vez" : "🔒 troca só com a moderação";
    ul.append(linha(`👤 Gênero: ${genero === "f" ? "feminino" : genero === "m" ? "masculino" : "não escolhido"} · ${resta}`,
      [["♂️ Masculino", () => escolherGenero("m").then(abrirGuardaRoupa)], ["♀️ Feminino", () => escolherGenero("f").then(abrirGuardaRoupa)]]));
    if (!look) { look = {}; for (const [n, e] of ACESS) if (tenho(n)) look[e === "🕶️" ? "ros" : "cab"] = n; }
    for (const [sl, tit] of VSLOTS) {
      const meus = [...new Set(Object.keys(WEAR).filter(n => WEAR[n][0] === sl && tenho(n)).concat(itens.map(x => x.item).filter(n => !WEAR[n] && wearDe(n) && wearDe(n)[0] === sl)))];
      ul.append(linha(`${tit}${meus.length ? "" : " · nada ainda"}`, look[sl] ? [["Tirar", async () => { delete look[sl]; await salvarLook(); abrirGuardaRoupa(); }]] : []));
      for (const n of meus) { const e = (itens.find(x => x.item === n) || {}).emoji || "";
        ul.append(linha(`   ${e} ${n}${look[sl] === n ? " ✅" : ""}`, look[sl] === n ? [] : [["Vestir", async () => { look[sl] = n; await salvarLook(); abrirGuardaRoupa(); }]])); }
    }
    $("j2-rodape").textContent = "🛍️ Roupas e acessórios: Loja de Roupas no Shopping da Ilha";
  }

  // =====================================================================
  // 🎁 CAÇA AOS PRESENTES DE NATAL (natal_presentes.sql): o banco sorteia onde e quando cada presente cai.
  // Dentro vem um item exclusivo e numerado (ex.: "Estrela Dourada #01"). até 3 presentes por pessoa por dia (15 caem por dia).
  let presentes = [], presentesVistos = new Set(), presenteOcupado = false;
  const demoPresente = () => { const q = qsDemo.get("presente"); if (!q) return [];
    const abertos = JSON.parse(localStorage.getItem("ilha_presentes_demo") || "[]");
    return q.split(";").map((t, k) => { const [x, y] = t.split(",").map(Number); return { id: 900 + k, x, y, dourado: k === 0 && qsDemo.get("dourado") !== "0" }; }).filter(p => !abertos.includes(p.id)); };
  function dicaPresente(p) {
    let m = null, dm = 1e9;
    for (const l of lugares) { const d = Math.hypot((l.x0 + l.x1) / 2 - p.x, (l.y0 + l.y1) / 2 - p.y); if (d < dm) { dm = d; m = l; } }
    let bm = null, db = 1e9; for (const c of casas) { const d = Math.hypot(c.bx - p.x, c.by - p.y); if (d < db) { db = d; bm = c; } }
    const bairro = bm && bm.bairro ? " (" + bm.bairro + ")" : "";
    return m && dm < 45 ? "perto de " + m.nome.replace(/^Obra d[oa] /, "") + (bm && bm.bairro && m.nome.toLowerCase().includes(bm.bairro.toLowerCase()) ? "" : bairro) : bairro ? "no bairro " + bm.bairro : "em algum canto da ilha";
  }
  function jingle() { let ac; try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return; }
    [659, 659, 659, 0, 659, 659, 659, 0, 659, 784, 523, 587, 659].forEach((f, k) => { if (!f) return; const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + k * 0.14;
      o.type = "triangle"; o.frequency.value = f; g.gain.setValueAtTime(0.12, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.13); o.connect(g).connect(ac.destination); o.start(t); o.stop(t + 0.14); }); }
  async function lerPresentes() {
    let lista;
    if (modoDemo()) lista = demoPresente();
    else if (sb) { const { data, error } = await sb.rpc("presentes_ativos"); if (error) return; lista = data || []; }
    else return;
    const novos = lista.filter(p => !presentesVistos.has(p.id));
    presentes = lista; lista.forEach(p => presentesVistos.add(p.id));
    if (novos.length && lerPresentes.ja) { const p = novos[0]; jingle();
      avisar(`${p.dourado ? "🌟 CAIU UM PRESENTE DOURADO" : "🎁 CAIU UM PRESENTE"} ${dicaPresente(p)}! Corre!`, 9000); }
    else if (lista.length && !lerPresentes.ja) avisar(`🎁 Tem ${lista.length} presente${lista.length > 1 ? "s" : ""} perdido${lista.length > 1 ? "s" : ""} na ilha! Um está ${dicaPresente(lista[0])}.`, 8000);
    lerPresentes.ja = true;
  }
  setTimeout(() => lerPresentes().catch(() => {}), 1500); setInterval(() => lerPresentes().catch(() => {}), 30000);
  const presentePerto = () => !sala && !barco && presentes.find(p => Math.hypot(p.x - pos.x, p.y - pos.y) < 7);
  function confete(dourado) {
    const box = document.createElement("div"); box.className = "confete";
    for (let k = 0; k < 46; k++) { const e = document.createElement("span"); e.textContent = (dourado ? ["🌟", "✨", "⭐", "🎉"] : ["🎉", "✨", "🎁", "❄️"])[k % 4];
      e.style.left = Math.random() * 100 + "%"; e.style.animationDelay = Math.random() * 0.9 + "s"; e.style.fontSize = 16 + Math.random() * 18 + "px"; box.append(e); }
    document.body.append(box); setTimeout(() => box.remove(), 4200);
  }
  async function abrirPresente() {
    const p = presentePerto(); if (!p || presenteOcupado) return;
    presenteOcupado = true;
    try {
      let r;
      if (modoDemo() && !logado()) { const nome = p.dourado ? "Estrela Dourada" : ["Gorro do Noel", "Tiara de Rena", "Cachecol de Natal", "Suéter de Natal"][p.id % 4];
        r = { item: nome + " #0" + (p.id % 9 + 1), emoji: p.dourado ? "🌟" : { "Gorro do Noel": "🎅", "Tiara de Rena": "🦌", "Cachecol de Natal": "🧣", "Suéter de Natal": "🎄" }[nome], dourado: p.dourado, insta: (demo || "você").split("|")[0] };
        const ab = JSON.parse(localStorage.getItem("ilha_presentes_demo") || "[]"); ab.push(p.id); localStorage.setItem("ilha_presentes_demo", JSON.stringify(ab));
        const l = demoMochila(); if (!l.some(x => x.item === r.item)) l.push({ item: r.item, emoji: r.emoji, qtd: 1 }); salvarDemo(l); }
      else if (!logado()) return avisar("🔗 Entre com o seu @ para abrir presentes!", 4000);
      else { const { data, error } = await sb.rpc("pegar_presente", { p_id: p.id, p_x: Math.round(pos.x), p_y: Math.round(pos.y) });
        if (error) { const m = error.message || "";
          if (/JA_PEGO:|SEM_PRESENTE/.test(m)) { presentes = presentes.filter(x => x.id !== p.id); return avisar("😱 Alguém abriu esse presente antes de você!", 5000); }
          return avisar("⚠️ " + (/function/.test(m) ? "A caça aos presentes ainda não começou." : m.replace(/^[A-Z_]+: /, "")), 5000); }
        r = data; }
      presentes = presentes.filter(x => x.id !== p.id);
      try { if (canal && conectado) canal.send({ type: "broadcast", event: "presente", payload: { id: p.id } }); } catch (e) { }
      await lerMochila(); confete(r.dourado); jingle(); ganharXP("presente");
      j2(r.dourado ? "🌟 PRESENTE DOURADO!" : "🎁 Você abriu um presente!", "Item exclusivo e numerado: não existe à venda e é só seu.");
      const ul = $("j2-lista"); ul.replaceChildren();
      const big = document.createElement("div"); big.className = "premio-presente";
      big.innerHTML = `<div class="e"></div><div class="n"></div><div class="d"></div>`;
      big.querySelector(".e").textContent = r.emoji; big.querySelector(".n").textContent = r.item;
      big.querySelector(".d").textContent = `Só existe 1 "${r.item}" no mundo inteiro, e é de ${r.insta}. Para sempre.`;
      ul.append(big);
      const w = wearDe(r.item);
      if (w) ul.append(linha("🪞 Quer usar agora?", [["Vestir agora", async () => { look = look || {}; look[w[0]] = r.item; await salvarLook(); $("janela2").hidden = true; avisar("✨ Todo mundo na ilha vai ver!", 3000); }]]));
      $("j2-rodape").textContent = "🎁 Amanhã caem mais presentes. Fique de olho!";
    } finally { presenteOcupado = false; }
  }
  async function abrirMuralPresentes() {
    let m;
    if (sb && !modoDemo()) { const { data, error } = await sb.rpc("presentes_mural"); if (!error) m = data; }
    if (!m) m = { achados: [], faltam_hoje: 6, faltam: 84, total: 84 };
    j2("🎁 Caça aos Presentes de Natal", `Até 24/12 caem 15 presentes por dia na ilha, em horários e lugares secretos. Faltam ${m.faltam_hoje} hoje.`);
    const ul = $("j2-lista"); ul.replaceChildren();
    ul.append(linha(`🎁 Já caíram ${m.total - m.faltam} de ${m.total} · ${presentes.length} perdido${presentes.length === 1 ? "" : "s"} agora`, []));
    if (!m.achados.length) ul.append(linha("Ninguém achou nenhum presente ainda. Será que vai ser você?", []));
    for (const a of m.achados.slice(0, 40)) ul.append(linha(`${a.emoji} ${a.item} · ${((porInsta[(a.insta || "").toLowerCase()] || {}).nome || a.insta)}${a.dourado ? " 🌟" : ""}`, []));
    ul.append(linha(`❄️ Montes de neve na cidade: ${neveMontes.length} · você já limpou ${neveMeu.metros} metros`, []));
    $("j2-rodape").textContent = "Dentro de cada presente vem um item exclusivo e numerado. Até 3 por pessoa por dia.";
  }
  $("b-presentes").onclick = abrirMuralPresentes;
  $("presente").onclick = abrirPresente;
  function desenharPresentes(agora) {
    for (const p of presentes) { const sx = (p.x - camX) * F, sy = (p.y - camY) * F;
      if (sx < -60 || sy < -200 || sx > tela.width + 60 || sy > tela.height + 60) continue;
      const pul = Math.abs(Math.sin(agora / 260)) * F * 0.8, g = ctx.createLinearGradient(0, sy - 160, 0, sy);
      g.addColorStop(0, "rgba(255,225,110,0)"); g.addColorStop(1, p.dourado ? "rgba(255,210,60,0.55)" : "rgba(255,255,255,0.45)");
      ctx.fillStyle = g; ctx.fillRect(sx - F * 1.2, sy - 160, F * 2.4, 160);
      ctx.font = `${Math.round(F * (p.dourado ? 4.2 : 3.4))}px sans-serif`; ctx.textAlign = "center"; ctx.textBaseline = "alphabetic";
      ctx.fillText(p.dourado ? "🌟" : "🎁", sx, sy - pul); if (p.dourado) { ctx.font = `${Math.round(F * 3)}px sans-serif`; ctx.fillText("🎁", sx, sy + F - pul * 0.5); } }
  }
  function presentes3D(agora) {
    const t = agora / 1000;
    for (const p of presentes) { if (Math.abs(p.x - pos.x) > 200 || Math.abs(p.y - pos.y) > 260) continue;
      const cx = p.x, cz = p.y, y = 0.4 + Math.abs(Math.sin(t * 2.4)) * 0.6, a = t * 1.2, cor = p.dourado ? "#f0c030" : "#d0202a", fita = p.dourado ? "#fff4c0" : "#f0c030";
      R3.caixaR(cx, y, cz, a, -1.1, 0, -1.1, 1.1, 1.9, 1.1, cor); R3.caixaR(cx, y, cz, a, -1.25, 1.9, -1.25, 1.25, 2.35, 1.25, cor);
      R3.caixaR(cx, y, cz, a, -0.22, 0, -1.28, 0.22, 2.4, 1.28, fita); R3.caixaR(cx, y, cz, a, -1.28, 0, -0.22, 1.28, 2.4, 0.22, fita);
      R3.caixaR(cx, y, cz, a + 0.7, -0.7, 2.35, -0.18, 0.7, 2.9, 0.18, fita); R3.caixaR(cx, y, cz, a - 0.7, -0.7, 2.35, -0.18, 0.7, 2.9, 0.18, fita);
      R3.luzCaixa(cx - 0.7, 0, cz - 0.7, cx + 0.7, 90, cz + 0.7, p.dourado ? "#ffd23a" : "#fff0b0", 70);
      R3.poca(cx, cz, 3.2, p.dourado ? "#ffd23a" : "#fff0b0", 120); }
  }

  // =====================================================================
  // ❄️ NEVE NA ILHA (neve.sql): de noite (19h-6h) neva; o banco cria montes nas ruas. Pá: cada pazada = 1 metro;
  // a cada 20 metros, presente na entrada da Prefeitura. Monte de altura 3 atola carro e moto.
  neveCarroOK = true;
  const temporadaNeve = () => { if (modoDemo() && qsDemo.get("neve")) return true; const d = new Date(), m = d.getMonth() + 1, dia = d.getDate(); return (m === 12 && dia >= 10) || (m === 1 && dia <= 6); };
  const nevando = () => temporadaNeve() && (() => { const h = horaBR(); return h >= 19 || h < 6; })();
  let neveMeu = { metros: 0, resgates: 0 }, paAuto = false, proxPa = 0, paOcupada = false, neveFx = [];
  async function lerNeve() {
    if (modoDemo()) { if (!lerNeve.demo) { lerNeve.demo = true; const n = +(qsDemo.get("neve") || 0);
        const salvo = JSON.parse(localStorage.getItem("ilha_neve_demo") || "null");
        if (salvo && !qsDemo.get("neveNova")) neveMontes = salvo;
        else { neveMontes = []; let id = 1; const R = n > 60 ? 220 : 90; for (let k = 0; k < 6000 && neveMontes.length < (n > 1 ? n : 30); k++) {
          const x = Math.round(pos.x + (Math.random() - 0.5) * R), y = Math.round(pos.y + (Math.random() - 0.5) * R);
          if (chao(x, y) === 1 && !neveMontes.some(m => Math.hypot(m.x - x, m.y - y) < 6)) neveMontes.push({ id: id++, x, y, altura: 1 + (Math.random() * 3 | 0) }); } }
        neveMeu = JSON.parse(localStorage.getItem("ilha_neve_meu_demo") || '{"metros":0,"resgates":0}'); } return; }
    if (!sb) return; const { data, error } = await sb.rpc("neve_lista"); if (!error && Array.isArray(data)) neveMontes = data;
  }
  async function lerNeveMeu() { if (!logado()) return; const { data, error } = await sb.rpc("neve_meus"); if (!error && data) neveMeu = data; }
  setTimeout(() => { lerNeve().catch(() => {}); lerNeveMeu().catch(() => {}); }, 1200); setInterval(() => lerNeve().catch(() => {}), 30000);
  const presentesNeve = () => Math.max(0, Math.floor(neveMeu.metros / 20) - neveMeu.resgates);
  const montePerto = () => (sala || barco || dirigindo || pesca || surf || fute || patins) ? null : neveMontes.reduce((b, m) => { const d = Math.hypot(m.x - pos.x, m.y - pos.y); return d < 6 && (!b || d < b.d) ? { m, d } : b; }, null);
  async function pazada() {
    const pm = montePerto(); if (!pm || paOcupada) { paAuto = false; return; }
    paOcupada = true; const m = pm.m;
    try {
      let r;
      if (modoDemo() && !logado()) { m.altura--; neveMeu.metros++; r = { metros: neveMeu.metros, resgates: neveMeu.resgates, altura: m.altura };
        if (m.altura <= 0) neveMontes = neveMontes.filter(x => x !== m);
        localStorage.setItem("ilha_neve_demo", JSON.stringify(neveMontes)); localStorage.setItem("ilha_neve_meu_demo", JSON.stringify(neveMeu)); }
      else if (!logado()) { paAuto = false; return avisar("🔗 Entre com o seu @ para limpar a neve e ganhar presentes!", 4000); }
      else { const { data, error } = await sb.rpc("limpar_neve", { p_id: m.id, p_x: Math.round(pos.x), p_y: Math.round(pos.y) });
        if (error) { const t = error.message || "";
          if (/SEM_MONTE/.test(t)) { neveMontes = neveMontes.filter(x => x.id !== m.id); return; }
          if (/CALMA/.test(t)) return;
          paAuto = false; return avisar("⚠️ " + (/function/.test(t) ? "A limpeza de neve ainda não está ligada." : t.replace(/^[A-Z_]+: /, "")), 4000); }
        r = data; neveMeu = { metros: r.metros, resgates: r.resgates };
        if (r.altura <= 0) neveMontes = neveMontes.filter(x => x.id !== m.id); else m.altura = r.altura; }
      ganharXP("neve");
      for (let k = 0; k < 14; k++) neveFx.push({ x: m.x + (Math.random() - 0.5) * 2, y: m.y + (Math.random() - 0.5) * 2, vx: (Math.random() - 0.5) * 8, vy: -4 - Math.random() * 6, t: 0 });
      const falta = 20 - (neveMeu.metros % 20), pres = presentesNeve();
      avisar(pres ? `❄️ +1 metro limpo! 🎁 Você tem ${pres} presente${pres > 1 ? "s" : ""} para buscar na Prefeitura!` : `❄️ +1 metro limpo · faltam ${falta} para o próximo presente na Prefeitura`, 3000);
    } finally { paOcupada = false; }
  }
  $("pa").onclick = () => { if (paAuto) { paAuto = false; return; } paAuto = true; proxPa = 0; };
  async function resgatarNeve() {
    if (!presentesNeve() || paOcupada) return; paOcupada = true;
    try {
      let r;
      if (modoDemo() && !logado()) { neveMeu.resgates++; localStorage.setItem("ilha_neve_meu_demo", JSON.stringify(neveMeu));
        r = { moedas: 20 + (Math.random() * 31 | 0), item: Math.random() < 0.5 ? "Floco de Neve Brilhante #0" + (1 + (Math.random() * 9 | 0)) : null, emoji: "❄️" };
        if (r.item) { const l = demoMochila(); l.push({ item: r.item, emoji: "❄️", qtd: 1 }); salvarDemo(l); } }
      else { const { data, error } = await sb.rpc("resgatar_neve"); if (error) return avisar("⚠️ " + (error.message || "").replace(/^[A-Z_]+: /, ""), 4000);
        r = data; neveMeu.resgates++; }
      await lerMochila(); lerMoedas(); confete(!!r.item); jingle(); ganharXP("resgate_neve");
      j2("🎁 Presente da Prefeitura", "Obrigado por limpar a neve da ilha! ❄️");
      const ul = $("j2-lista"); ul.replaceChildren();
      const big = document.createElement("div"); big.className = "premio-presente"; big.innerHTML = `<div class="e"></div><div class="n"></div><div class="d"></div>`;
      big.querySelector(".e").textContent = r.item ? "❄️" : "🪙"; big.querySelector(".n").textContent = (r.moedas ? `+${r.moedas} moedas` : "") + (r.item ? (r.moedas ? " e " : "") + r.item : "");
      big.querySelector(".d").textContent = r.item ? "Item exclusivo e numerado! Fica brilhando em cima da sua cabeça." : "Continue limpando: 1 em cada 5 presentes vem com o Floco de Neve Brilhante exclusivo.";
      ul.append(big);
      const w = r.item && wearDe(r.item);
      if (w) ul.append(linha("🪞 Quer usar agora?", [["Vestir agora", async () => { look = look || {}; look[w[0]] = r.item; await salvarLook(); $("janela2").hidden = true; avisar("✨ Todo mundo na ilha vai ver!", 3000); }]]));
      $("j2-rodape").textContent = `❄️ Você já limpou ${neveMeu.metros} metros de neve.`;
    } finally { paOcupada = false; }
  }
  $("resgate-neve").onclick = resgatarNeve;
  // 🚜 POSTO LIMPA-NEVE (neve_trator.sql): abre com 120+ montes; trator por 30 moedas e 5 min; passa por cima = limpa o monte inteiro
  const POSTO = { x: 20, y: 302 }, LIMITE_NEVE = 120;
  const postoAberto = () => neveMontes.length >= LIMITE_NEVE;
  const noPosto = () => !sala && !barco && Math.hypot(POSTO.x - pos.x, POSTO.y + 5 - pos.y) < 9;
  let avisoPosto = false, tratorOcupado = false, proxTrator = 0;
  async function alugarTrator() {
    if (tratorAte > Date.now()) { tratorAte = 0; dirigindo = false; forcar = true; if (logado()) sb.rpc("devolver_trator"); return avisar("🚜 Trator devolvido. Obrigado por ajudar a ilha!", 3000); }
    if (!postoAberto()) return avisar("🚜 O posto só abre quando a ilha passa de 120 montes de neve.", 3500);
    if (modoDemo() && !logado()) tratorAte = Date.now() + 5 * 60000;
    else if (!logado()) return avisar("🔗 Entre com o seu @ para dirigir o trator.", 3500);
    else { const { data, error } = await sb.rpc("pegar_trator"); if (error) return avisar("⚠️ " + (/function/.test(error.message) ? "O posto ainda não está ligado." : error.message.replace(/^[A-Z_]+: /, "")), 4000);
      tratorAte = new Date(data.ate).getTime(); lerMoedas(); }
    dirigindo = true; forcar = true; avisar("🚜 Trator ligado! Passe por cima dos montes de neve para limpar. 5 minutos!", 4000);
  }
  $("trator").onclick = alugarTrator;
  async function tratorLimpa(m) {
    tratorOcupado = true;
    try {
      let r;
      if (modoDemo() && !logado()) { neveMontes = neveMontes.filter(x => x !== m); neveMeu.metros += m.altura; r = { limpou: m.altura };
        localStorage.setItem("ilha_neve_demo", JSON.stringify(neveMontes)); localStorage.setItem("ilha_neve_meu_demo", JSON.stringify(neveMeu)); }
      else { const { data, error } = await sb.rpc("limpar_neve_trator", { p_id: m.id, p_x: Math.round(pos.x), p_y: Math.round(pos.y) });
        if (error) { if (/SEM_MONTE/.test(error.message)) neveMontes = neveMontes.filter(x => x.id !== m.id);
          else if (/SEM_TRATOR/.test(error.message)) { tratorAte = 0; dirigindo = false; avisar("🚜 O aluguel do trator acabou.", 3000); } return; }
        r = data; neveMeu = { metros: data.metros, resgates: data.resgates }; neveMontes = neveMontes.filter(x => x.id !== m.id); }
      for (let k = 0; k < 26; k++) neveFx.push({ x: m.x + (Math.random() - 0.5) * 3, y: m.y + (Math.random() - 0.5) * 3, vx: (Math.random() - 0.5) * 14, vy: -6 - Math.random() * 8, t: 0 });
      const pres = presentesNeve(); avisar(`🚜 +${r.limpou} metros! ${pres ? "🎁 " + pres + " presente(s) na Prefeitura" : "faltam " + (20 - neveMeu.metros % 20) + " para o próximo presente"}`, 2500);
    } finally { tratorOcupado = false; }
  }
  function botoesNeve(agora) {
    if (postoAberto() && !avisoPosto && temporadaNeve()) { avisoPosto = true; setTimeout(() => avisar(`🚨 NEVE DEMAIS NA ILHA (${neveMontes.length} montes)! A Prefeitura abriu o 🚜 Posto Limpa-Neve. Ajude a limpar!`, 8000), 4000); }
    const tr = tratorAte > Date.now();
    if (!tr && tratorAte) { tratorAte = 0; dirigindo = false; forcar = true; avisar("🚜 Acabou o tempo do trator. Valeu pela ajuda!", 3500); }
    $("trator").hidden = !(tr || (postoAberto() && noPosto()));
    if (tr) { const s = Math.max(0, Math.ceil((tratorAte - Date.now()) / 1000)); $("trator").textContent = `🚜 Trator ${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")} · devolver`; }
    else if (!$("trator").hidden) $("trator").textContent = "🚜 Alugar trator limpa-neve (30 🪙 · 5 min)";
    if (tr && !tratorOcupado && agora > proxTrator) { const m = neveMontes.find(m => Math.hypot(m.x - pos.x, m.y - pos.y) < 4.5);
      if (m) { proxTrator = agora + 900; tratorLimpa(m); } }
    const pm = montePerto();
    if (!pm && paAuto) { paAuto = false; avisar("❄️ Pá guardada. Ande até outro monte de neve para continuar.", 2500); }
    $("pa").hidden = !pm;
    if (pm) $("pa").textContent = paAuto ? `🧹 Limpando... ${"▮".repeat(pm.m.altura)} (toque para parar)` : `❄️ Limpar neve com a pá ${"▮".repeat(pm.m.altura)}`;
    if (paAuto && pm && agora > proxPa && !paOcupada) { proxPa = agora + 4300; pazada(); }
    const pr = presentesNeve(); $("resgate-neve").hidden = !(pr && naPrefeitura());
    if (pr) $("resgate-neve").textContent = `🎁 Resgatar presente da neve (${pr})`;
  }
  // flocos caindo NO MUNDO (não na tela): cada floco tem lugar na ilha, desce até o chão e deixa um pontinho que some
  const flocos = [], pousos = []; let flocosT = 0;
  const NF = 520, CX = 46, CZ = 56, ALT = 30;
  function novoFloco(f, emCima) { f.x = pos.x + (Math.random() - 0.5) * 2 * CX; f.z = pos.y + (Math.random() - 0.5) * 2 * CZ;
    f.h = emCima ? ALT * (0.8 + Math.random() * 0.2) : Math.random() * ALT; f.v = 3 + Math.random() * 3; f.f = Math.random() * 6; f.r = 0.6 + Math.random() * 0.8; return f; }
  function desenharFlocos(dt) {
    if (!nevando() || sala) return;
    if (!flocos.length) for (let k = 0; k < NF; k++) flocos.push(novoFloco({}, false));
    flocosT += dt;
    for (const f of flocos) { f.h -= f.v * dt; f.x += Math.sin(flocosT * 0.9 + f.f) * 0.6 * dt;
      if (f.h <= 0) { if (pousos.length < 300) pousos.push({ x: f.x, z: f.z, t: 0 }); novoFloco(f, true); }
      if (Math.abs(f.x - pos.x) > CX) f.x += Math.sign(pos.x - f.x) * 2 * CX;      // o mundo "anda" por baixo: quem sai de um lado entra do outro
      if (Math.abs(f.z - pos.y) > CZ) f.z += Math.sign(pos.y - f.z) * 2 * CZ; }
    for (const p of pousos) p.t += dt;
    while (pousos.length && pousos[0].t > 2.5) pousos.shift();
    if (modo3d) {
      for (const p of pousos) { const q = R3.proj(p.x, 0.05, p.z); if (!q) continue; ctx.fillStyle = `rgba(255,255,255,${0.7 * (1 - p.t / 2.5)})`; ctx.fillRect(q.x - 1.5, q.y - 1, 3, 2); }
      ctx.fillStyle = "rgba(255,255,255,0.9)";
      for (const f of flocos) { const q = R3.proj(f.x, f.h, f.z); if (!q || q.x < -5 || q.y < -5 || q.x > tela.width + 5 || q.y > tela.height + 5) continue;
        const e = Math.min(5, Math.max(1.3, (R3.escala(f.x, f.h, f.z) || 5) * 0.22 * f.r)); ctx.beginPath(); ctx.arc(q.x, q.y, e, 0, 6.283); ctx.fill(); }
    } else {                                                        // 2D (visto de cima): o floco cai na direção da câmera, desenhado um pouco acima do ponto onde vai pousar
      for (const p of pousos) { ctx.fillStyle = `rgba(255,255,255,${0.75 * (1 - p.t / 2.5)})`; ctx.fillRect((p.x - camX) * F - 1, (p.z - camY) * F - 1, Math.max(2, F * 0.35), Math.max(2, F * 0.35)); }
      ctx.fillStyle = "rgba(255,255,255,0.9)";
      for (const f of flocos) { const sx = (f.x - camX) * F, sy = (f.z - camY - f.h * 0.35) * F; if (sx < -5 || sy < -5 || sx > tela.width + 5 || sy > tela.height + 5) continue;
        ctx.beginPath(); ctx.arc(sx, sy, Math.max(1, F * 0.18 * f.r * (1 + f.h / ALT)), 0, 6.283); ctx.fill(); }
    }
  }

  function desenharPosto2D(agora) {
    if (!postoAberto()) return; const sx = (POSTO.x - camX) * F, sy = (POSTO.y - camY) * F; if (sx < -80 || sy < -80 || sx > tela.width + 80 || sy > tela.height + 80) return;
    ctx.fillStyle = "#c86a1a"; ctx.fillRect(sx - 4 * F, sy - 3 * F, 8 * F, 5 * F); ctx.fillStyle = "#2a2a30"; ctx.fillRect(sx - 3 * F, sy - 0.5 * F, 6 * F, 2.5 * F);
    ctx.fillStyle = Math.sin(agora / 150) > 0 ? "#ffd23a" : "#f08a20"; ctx.fillRect(sx - 0.6 * F, sy - 4 * F, 1.2 * F, F);
    ctx.font = `${Math.round(F * 3)}px sans-serif`; ctx.textAlign = "center"; ctx.fillText("🚜", sx + 6 * F, sy + 2 * F);
    ctx.font = `bold ${Math.max(9, Math.round(F * 1.4))}px monospace`; ctx.fillStyle = "#fff0a0"; ctx.fillText("POSTO LIMPA-NEVE", sx, sy - 5 * F);
  }
  function desenharNeve2D(dt) {
    desenharPosto2D(performance.now());
    for (const m of neveMontes) { const sx = (m.x - camX) * F, sy = (m.y - camY) * F; if (sx < -40 || sy < -40 || sx > tela.width + 40 || sy > tela.height + 40) continue;
      const r = F * (1.3 + m.altura * 0.55);
      ctx.fillStyle = "#c8d8ec"; ctx.beginPath(); ctx.ellipse(sx, sy + r * 0.15, r, r * 0.55, 0, 0, 6.283); ctx.fill();
      ctx.fillStyle = "#f4f8ff"; ctx.beginPath(); ctx.ellipse(sx - r * 0.1, sy, r * 0.9, r * 0.48, 0, 0, 6.283); ctx.fill();
      if (m.altura >= 2) { ctx.beginPath(); ctx.ellipse(sx + r * 0.2, sy - r * 0.3, r * 0.55, r * 0.35, 0, 0, 6.283); ctx.fill(); }
      if (m.altura >= 3) { ctx.beginPath(); ctx.ellipse(sx - r * 0.15, sy - r * 0.55, r * 0.35, r * 0.25, 0, 0, 6.283); ctx.fill(); } }
    for (const p of neveFx) { p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 18 * dt;
      ctx.fillStyle = "#ffffff"; ctx.fillRect((p.x - camX) * F, (p.y - camY) * F, F * 0.5, F * 0.5); }
    neveFx = neveFx.filter(p => p.t < 0.7);
  }
  function neve3D(dt) {
    if (postoAberto() && Math.abs(POSTO.x - pos.x) < 160 && Math.abs(POSTO.y - pos.y) < 200) { const x = POSTO.x, z = POSTO.y, t = performance.now() / 1000;
      R3.caixa(x - 5, 0, z - 4, x + 5, 4.5, z + 1, "#c86a1a"); R3.caixa(x - 5.3, 4.5, z - 4.3, x + 5.3, 5, z + 1.3, "#7a3a12");
      R3.caixa(x - 3.5, 0, z + 0.9, x + 3.5, 3.4, z + 1.05, "#2a2a30"); R3.caixa(x - 4.6, 5, z - 0.4, x + 4.6, 6.4, z - 0.2, "#ffd23a");
      R3.luzCaixa(x - 0.5, 5, z - 0.5, x + 0.5, 6, z + 0.5, Math.sin(t * 6) > 0 ? "#ffb020" : "#ff6010", 120);
      if (!(tratorAte > Date.now())) R3.veiculo(1.45, x + 8, 0, z + 2, Math.PI / 2, false);
      const p = R3.proj(x, 7.5, z); if (p) { ctx.font = "bold 12px ui-monospace, monospace"; ctx.textAlign = "center"; ctx.fillStyle = "#000c"; ctx.fillRect(p.x - 66, p.y - 13, 132, 18); ctx.fillStyle = "#ffd23a"; ctx.fillText("🚜 POSTO LIMPA-NEVE", p.x, p.y); } }
    for (const m of neveMontes) { if (Math.abs(m.x - pos.x) > 160 || Math.abs(m.y - pos.y) > 200) continue;
      const a = m.altura, k = m.id * 1.7;
      R3.elip(m.x, 0, m.y, 1.4 + a * 0.6, 0.45 + a * 0.4, 1.2 + a * 0.5, k, "#eef4fc");
      R3.elip(m.x + Math.cos(k) * 0.9, 0, m.y + Math.sin(k) * 0.9, 0.9 + a * 0.35, 0.35 + a * 0.3, 0.8 + a * 0.3, k + 1, "#f8fbff");
      if (a >= 3) R3.elip(m.x - 0.4, 0.9, m.y + 0.2, 1.1, 0.9, 1.0, k + 2, "#ffffff"); }
    for (const p of neveFx) { p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt * 0.3; p.vy += 18 * dt;
      R3.caixa(p.x - 0.15, 1.5 - p.t * 2, p.y - 0.15, p.x + 0.15, 1.8 - p.t * 2, p.y + 0.15, "#ffffff"); }
    neveFx = neveFx.filter(p => p.t < 0.7);
  }

  // ⛸️ LAGO CONGELADO (temporada de neve): patinar na Lagoa
  const pertoLago = () => !sala && !barco && !dirigindo && pos.x >= LAGO.x0 - 6 && pos.x <= LAGO.x1 + 6 && pos.y >= LAGO.y0 - 6 && pos.y <= LAGO.y1 + 6;
  function entrarPatins() {
    if (patins) { patins = false; gelV = { x: 0, y: 0 }; const p = acharLugar(pos, false, 20); if (p) pos = p; forcar = true; return avisar("⛸️ Patins guardados.", 2000); }
    let best = null, bd = 1e9;
    for (let y = LAGO.y0; y <= LAGO.y1; y++) for (let x = LAGO.x0; x <= LAGO.x1; x++)
      if (gelo(x - 1, y) && gelo(x + 1, y) && gelo(x, y - 1) && gelo(x, y + 1)) { const d = Math.hypot(x - pos.x, y - pos.y); if (d < bd) { bd = d; best = { x, y }; } }
    if (!best) return;
    pesca = null; patins = true; gelV = { x: 0, y: 0 }; pos = best; alvo = null; forcar = true;
    avisar("⛸️ Patins calçados! No gelo você desliza e fica bem mais rápido. Cuidado para frear!", 4000);
  }
  $("patins").onclick = entrarPatins;
  function botoesPatins() {
    const pode = lagoCongelado() && (patins || pertoLago());
    $("patins").hidden = !pode;
    if (pode) $("patins").textContent = patins ? "✕ Tirar os patins" : "⛸️ Patinar no lago congelado";
  }
  let geloSpans = null;
  function spansGelo() { if (geloSpans) return geloSpans; geloSpans = [];
    for (let y = LAGO.y0; y <= LAGO.y1; y++) { let a = null; for (let x = LAGO.x0; x <= LAGO.x1 + 1; x++) { const g = x <= LAGO.x1 && gelo(x, y);
      if (g && a === null) a = x; if (!g && a !== null) { geloSpans.push([a, y, x]); a = null; } } }
    return geloSpans; }
  function desenharGelo2D(agora) {
    if (!lagoCongelado()) return; if (LAGO.x1 < camX - 2 || LAGO.x0 > camX + tela.width / F + 2 || LAGO.y1 < camY - 2 || LAGO.y0 > camY + tela.height / F + 2) return;
    ctx.fillStyle = "rgba(214,236,250,0.92)";
    for (const [a, y, b] of spansGelo()) ctx.fillRect((a - camX) * F, (y - camY) * F, (b - a) * F + 1, F + 1);
    ctx.strokeStyle = "rgba(255,255,255,0.8)"; ctx.lineWidth = Math.max(1, F * 0.2);
    for (let k = 0; k < 9; k++) { const x = LAGO.x0 + 8 + (k * 37) % 34, y = LAGO.y0 + 8 + (k * 23) % 34, sx = (x - camX) * F, sy = (y - camY) * F;   // brilhos do gelo
      ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx + 3 * F, sy - 1.5 * F); ctx.stroke(); }
    ctx.strokeStyle = "rgba(150,190,220,0.7)"; ctx.lineWidth = 1;
    for (let k = 0; k < 5; k++) { const x = LAGO.x0 + 12 + (k * 13) % 26, y = LAGO.y0 + 14 + (k * 17) % 26, sx = (x - camX) * F, sy = (y - camY) * F;   // rachadurinhas
      ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx + 2 * F, sy + F); ctx.lineTo(sx + 3 * F, sy + 0.4 * F); ctx.stroke(); }
    const t = performance.now(); rastro = rastro.filter(r => t - r.t < 6000);
    ctx.fillStyle = "rgba(255,255,255,0.9)";
    for (const r of rastro) { const al = 1 - (t - r.t) / 6000; ctx.globalAlpha = al; ctx.fillRect((r.x - camX) * F - F * 0.25, (r.y - camY) * F - F * 0.1, F * 0.5, F * 0.2); }
    ctx.globalAlpha = 1;
  }
  function gelo3D() {
    if (!lagoCongelado() || Math.abs((LAGO.x0 + LAGO.x1) / 2 - pos.x) > 200 || Math.abs((LAGO.y0 + LAGO.y1) / 2 - pos.y) > 240) return;
    const y = R3.aguaEm() + 0.3;
    for (const [a, z, b] of spansGelo()) R3.caixa(a, y - 0.25, z, b, y, z + 1, (z % 7 === 0) ? "#e4f2fc" : "#d4eaf8");
    const t = performance.now(); rastro = rastro.filter(r => t - r.t < 6000);
    for (const r of rastro) R3.caixa(r.x - 0.25, y, r.y - 0.08, r.x + 0.25, y + 0.03, r.y + 0.08, "#ffffff");
  }

  // ❓ CAIXA MISTERIOSA (Parque da Lagoa): preta, laços vermelhos, ponto de interrogação dourado
  const PERGUNTA = [".###.", "#...#", "....#", "...#.", "..#..", ".....", "..#.."];
  function misterio2D(agora) {
    const M = MISTERIO, sx = (M.x - camX) * F, sy = (M.y - camY) * F, rx = M.rx * F, rz = M.rz * F;
    if (sx + rx < -40 || sy + rz < -40 || sx - rx > tela.width + 40 || sy - rz > tela.height + 40) return;
    ctx.fillStyle = "rgba(0,0,0,0.4)"; ctx.fillRect(sx - rx + F * 2, sy - rz + F * 2, rx * 2, rz * 2);
    ctx.fillStyle = "#121216"; ctx.fillRect(sx - rx, sy - rz, rx * 2, rz * 2);
    ctx.strokeStyle = "#26262e"; ctx.lineWidth = Math.max(2, F * 0.5); ctx.strokeRect(sx - rx + F, sy - rz + F, rx * 2 - 2 * F, rz * 2 - 2 * F);
    ctx.fillStyle = "#d0202a"; ctx.fillRect(sx - F * 2.5, sy - rz, F * 5, rz * 2); ctx.fillRect(sx - rx, sy - F * 2.5, rx * 2, F * 5);
    ctx.beginPath(); ctx.ellipse(sx - F * 5.5, sy - F * 2, F * 6, F * 3.4, -0.5, 0, 6.283); ctx.ellipse(sx + F * 5.5, sy - F * 2, F * 6, F * 3.4, 0.5, 0, 6.283); ctx.fill();
    ctx.fillStyle = "#a8141c"; ctx.beginPath(); ctx.ellipse(sx, sy - F * 0.5, F * 2.6, F * 2.6, 0, 0, 6.283); ctx.fill();
    ctx.font = `bold ${Math.round(F * 14)}px monospace`; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillStyle = "#ffd23a";
    ctx.shadowColor = "#ffd23a"; ctx.shadowBlur = 16 + Math.sin(agora / 300) * 8;
    ctx.fillText("?", sx - rx * 0.5, sy - rz * 0.5); ctx.fillText("?", sx + rx * 0.5, sy + rz * 0.5); ctx.fillText("?", sx + rx * 0.5, sy - rz * 0.5); ctx.fillText("?", sx - rx * 0.5, sy + rz * 0.5);
    ctx.shadowBlur = 0; ctx.textBaseline = "alphabetic";
  }
  function misterio3D(agora) {
    const M = MISTERIO; if (Math.abs(M.x - pos.x) > 220 || Math.abs(M.y - pos.y) > 260) return;
    const t = agora / 1000, x = M.x, z = M.y, rx = M.rx, rz = M.rz, h = M.h, f = 2.6;     // f = meia largura da fita
    R3.caixa(x - rx, 0, z - rz, x + rx, h, z + rz, "#131318");                                           // caixa preta
    R3.caixa(x - rx - 0.8, h, z - rz - 0.8, x + rx + 0.8, h + 3.2, z + rz + 0.8, "#1a1a20");            // tampa
    for (const s of [-1, 1]) {                                                                           // fitas vermelhas nos 4 lados e na tampa
      R3.caixa(x - f, 0, z + s * rz - 0.1, x + f, h, z + s * rz + s * 0.12, "#d0202a"); R3.caixa(x + s * rx - 0.1, 0, z - f, x + s * rx + s * 0.12, h, z + f, "#d0202a");
      R3.caixa(x - f, h, z + s * (rz + 0.8) - 0.1, x + f, h + 3.2, z + s * (rz + 0.8) + s * 0.12, "#d0202a"); R3.caixa(x + s * (rx + 0.8) - 0.1, h, z - f, x + s * (rx + 0.8) + s * 0.12, h + 3.2, z + f, "#d0202a"); }
    R3.caixa(x - f, h + 3.2, z - rz - 0.9, x + f, h + 3.5, z + rz + 0.9, "#d0202a"); R3.caixa(x - rx - 0.9, h + 3.2, z - f, x + rx + 0.9, h + 3.5, z + f, "#d0202a");
    R3.elip(x - 6.5, h + 6.5, z, 7, 3.6, 2.6, 0.45, "#e02a34"); R3.elip(x + 6.5, h + 6.5, z, 7, 3.6, 2.6, -0.45, "#e02a34");          // laço gigante
    R3.elip(x - 3, h + 4.5, z + 3, 2, 4, 1.2, 0.3, "#c81e28"); R3.elip(x + 3, h + 4.5, z + 3, 2, 4, 1.2, -0.3, "#c81e28");
    R3.elip(x, h + 5.2, z, 2.8, 2.8, 2.8, 0, "#b81822");
    // "?" dourado grande em cada face (nos quadrantes fora da fita)
    const P = 2.0;
    for (const [cu, cv] of [[-rx * 0.5, h * 0.55], [rx * 0.5, h * 0.55]])
      for (let j = 0; j < 7; j++) for (let i = 0; i < 5; i++) if (PERGUNTA[j][i] === "#") { const u = cu + (i - 2) * P, v = cv + (3 - j) * P;
        R3.caixa(x + u - P / 2, v - P / 2, z + rz + 0.05, x + u + P / 2, v + P / 2, z + rz + 0.4, "#ffd23a");
        R3.caixa(x - u - P / 2, v - P / 2, z - rz - 0.4, x - u + P / 2, v + P / 2, z - rz - 0.05, "#ffd23a");
        const w = u * rz / rx;
        R3.caixa(x + rx + 0.05, v - P / 2, z - w - P / 2, x + rx + 0.4, v + P / 2, z - w + P / 2, "#ffd23a");
        R3.caixa(x - rx - 0.4, v - P / 2, z + w - P / 2, x - rx - 0.05, v + P / 2, z + w + P / 2, "#ffd23a"); }
    // "?" gigante flutuando e girando em cima, com brilho
    const yy = h + 22 + Math.sin(t * 1.4) * 1.5, a = t * 0.7, Q = 2.6;
    for (let j = 0; j < 7; j++) for (let i = 0; i < 5; i++) if (PERGUNTA[j][i] === "#") { const u = (i - 2) * Q, v = yy + (3 - j) * Q;
      R3.caixaR(x, 0, z, a, u - Q / 2, v - Q / 2, -1.1, u + Q / 2, v + Q / 2, 1.1, "#ffd23a"); }
    R3.luzCaixa(x - 8, h + 10, z - 8, x + 8, yy + 12, z + 8, "#ffd23a", 35 + Math.sin(t * 3) * 12);
    R3.poca(x, z, Math.max(rx, rz) * 1.5, "#ffd23a", 45);
  }

  // =====================================================================
  // ⭐ NÍVEL DO MORADOR + 🛂 CAMPANHA DO PASSAPORTE (passaporte.sql). O Policial Federal (Emissão de Passaportes) dá as missões na Prefeitura.
  const nivelDe = x => Math.min(50, Math.floor((1 + Math.sqrt(1 + 8 * Math.max(0, x) / 100)) / 2));
  const xpDoNivel = n => 100 * n * (n - 1) / 2;
  const TITULOS = [[50, "Lenda da Ilha"], [40, "Ídolo da Ilha"], [30, "Lenda Local"], [20, "Figura da Ilha"], [15, "Veterano"], [10, "Trabalhador"], [6, "Cidadão"], [3, "Morador"], [1, "Novato"]];
  const tituloDe = n => TITULOS.find(t => n >= t[0])[1];
  const XP_DEMO = { pesca: 6, trabalho: 20, entrega: 30, missao: 40, compra: 4, gol: 15, surf: 10, neve: 5, presente: 120, resgate_neve: 30 };
  const CAPS = [null,
    { t: "Capítulo 1 · Recém-chegado", fala: "Bem-vindo à ilha! Antes de tudo, mostre que você sabe se virar por aqui.", tarefas: [["pesca", 5, "🎣 Pescar 5 peixes"], ["trabalho", 3, "💼 Trabalhar 3 minutos"], ["compra", 1, "🛍️ Comprar 1 coisa em qualquer loja"]], premio: "+50 🪙 e +200 XP" },
    { t: "Capítulo 2 · Cidadão", fala: "Agora você precisa do seu RG da Ilha. Chegue ao nível 3 e pague a taxa aqui na Prefeitura.", nivel: 3, taxa: 30, premio: "🪪 RG da Ilha e +150 XP" },
    { t: "Capítulo 3 · Trabalhador", fala: "Quem quer passaporte precisa provar que trabalha. Mostre serviço!", tarefas: [["trabalho", 15, "💼 Trabalhar 15 minutos"], ["pesca", 20, "🎣 Pescar 20 peixes"], ["entrega", 2, "📦 Fazer 2 entregas (Escritório de Entregas)"]], premio: "+100 🪙 e +500 XP" },
    { t: "Capítulo 4 · O Passaporte", fala: "Em breve teremos outras ilhas e cidades. A hora de tirar o passaporte já começou! Nível 10, taxa de 300 🪙 e uma entrevista.", nivel: 10, taxa: 300, quiz: true, premio: "🛂 Passaporte da Ilha numerado e +1000 XP" }];
  // perguntas fáceis (11/12): dá para responder olhando o próprio jogo, mesmo quem chegou agora. Respostas certas continuam [2,0,3,1,1] (só no SQL).
  const QUIZ = [["Qual é o nome desta ilha?", ["Ilha Bela", "Ilha Grande", "Ilha Pixel", "Ilha do Mel"]],
    ["Onde se tira o passaporte?", ["Com o Policial Federal, na frente da Prefeitura", "No Shopping", "Na Padaria", "Na praia"]],
    ["Qual é o dinheiro usado na ilha?", ["Real", "Dólar", "Euro", "Moedas da ilha 🪙"]],
    ["Como se chega em Terra Nova?", ["De avião", "De barco, saindo do Trapiche", "A pé", "De trem"]],
    ["Onde dá para pescar?", ["No Shopping", "Na Lagoa, na ponte e de barco", "No Hospital", "Na Delegacia"]]];
  const demoXP = () => JSON.parse(localStorage.getItem("ilha_xp_demo") || "null") || { xp: 0, camp: { cap: 1, c: {} }, passaporte: null };
  async function lerNivel() {
    if (modoDemo() && !logado()) { const d = demoXP(); meuXP = { ...d, nivel: nivelDe(d.xp) }; return; }
    if (!logado()) return; const { data, error } = await sb.rpc("meu_nivel"); if (!error && data) meuXP = { ...data, nivel: data.nivel || nivelDe(data.xp) };
  }
  // o login pode demorar: tenta de novo até estar logado (antes lia só 1x em 1,5 s e quem logava depois ficava "sem passaporte")
  (function tentarNivel(n) { setTimeout(() => { if (!logado() && !modoDemo() && n < 40) return tentarNivel(n + 1); lerNivel().catch(() => {}); }, 1500); })(0);
  setInterval(() => { if (logado()) lerNivel().catch(() => {}); }, 120000);
  function mostrarXP(g) { const d = document.createElement("div"); d.className = "xp-voa"; d.textContent = `+${g} XP`; document.body.append(d); setTimeout(() => d.remove(), 1400); }
  function subiuNivel(n) { confete(n % 5 === 0); jingle(); forcar = true;
    avisar(`⭐ SUBIU PARA O NÍVEL ${n}! Agora você é: ${tituloDe(n)}`, 6000); }
  async function ganharXP(acao) {
    try {
      const antes = meuXP.nivel;
      if (modoDemo() && !logado()) { const d = demoXP(), g = XP_DEMO[acao] || 0; d.xp += g; d.camp.c[acao] = (d.camp.c[acao] || 0) + 1;
        localStorage.setItem("ilha_xp_demo", JSON.stringify(d)); meuXP = { ...d, nivel: nivelDe(d.xp) }; if (g) mostrarXP(g); }
      else if (logado()) { const { data, error } = await sb.rpc("xp_acao", { p_acao: acao }); if (error || !data) return;
        meuXP = { ...meuXP, xp: data.xp, nivel: data.nivel, camp: data.camp, hoje: data.hoje, teto: data.teto }; if (data.ganho) mostrarXP(data.ganho);
        if (data.teto && data.hoje >= data.teto && !ganharXP.avisou) { ganharXP.avisou = true;     // limite de XP do dia (zera à meia-noite de Brasília)
          avisar(`⭐ Você bateu o limite de XP de hoje (${data.teto.toLocaleString("pt-BR")} XP)! Moedas e peixes continuam valendo; o XP volta à meia-noite (horário de Brasília).`, 8000); } }
      else return;
      if (meuXP.nivel > antes) subiuNivel(meuXP.nivel);
    } catch (e) { }
  }
  const capPronto = () => { const cap = (meuXP.camp || {}).cap || 1, C = CAPS[cap]; if (!C) return false; const k = (meuXP.camp || {}).c || {};
    return (!C.tarefas || C.tarefas.every(([a, n]) => (k[a] || 0) >= n)) && (!C.nivel || meuXP.nivel >= C.nivel); };
  async function concluirCap(resp) {
    const cap = (meuXP.camp || {}).cap || 1, C = CAPS[cap];
    let r;
    if (modoDemo() && !logado()) { const d = demoXP();
      if (C.quiz && JSON.stringify(resp) !== "[2,0,3,1,1]") return avisar("❌ REPROVADO na entrevista: alguma resposta está errada. Tente de novo em 5 minutos.", 5000);
      if (C.taxa) { if (moedas < C.taxa) return avisar(`🪙 A taxa é ${C.taxa} moedas.`, 3500); moedas -= C.taxa; localStorage.setItem("ilha_moedas_demo", moedas); }
      d.xp += [0, 200, 150, 500, 1000][cap]; d.camp = { cap: cap + 1, c: {} };
      if (cap === 2) demoDar("RG da Ilha", "🪪");
      if (cap === 4) { d.passaporte = 7; demoDar("Passaporte da Ilha Nº 007", "🛂"); }
      localStorage.setItem("ilha_xp_demo", JSON.stringify(d)); r = { premio: C.premio, passaporte: d.passaporte }; meuXP = { ...d, nivel: nivelDe(d.xp) }; }
    else { const { data, error } = await sb.rpc("concluir_capitulo", { p_resp: resp || null });
      if (error) return avisar("⚠️ " + (/function/.test(error.message) ? "A campanha ainda não está ligada." : error.message.replace(/^[A-Z_]+: /, "")), 5000);
      r = data; meuXP = { ...meuXP, xp: data.xp, nivel: data.nivel, camp: data.camp, passaporte: data.passaporte }; moedas = Number(data.moedas); }
    hud(); await lerMochila(); confete(cap === 4); jingle(); forcar = true;
    if (cap === 4) return abrirPassaporte();
    avisar(`🏛️ ${C.t} concluído! Você ganhou: ${r.premio}`, 6000); abrirCampanha();
  }
  function abrirPassaporte() {
    const n = String(meuXP.passaporte || 0).padStart(3, "0");
    j2("🛂 PASSAPORTE DA ILHA", "Você é um dos primeiros cidadãos com passaporte. Em breve: outras ilhas e cidades!");
    const ul = $("j2-lista"); ul.replaceChildren();
    const big = document.createElement("div"); big.className = "premio-presente passaporte";
    big.innerHTML = `<div class="e">🛂</div><div class="n"></div><div class="d"></div>`;
    big.querySelector(".n").textContent = `Passaporte da Ilha Nº ${n}`;
    big.querySelector(".d").textContent = `${nome} · ⭐ nível ${meuXP.nivel} (${tituloDe(meuXP.nivel)}) · ${meuInsta() || ""}`;
    ul.append(big);
    $("j2-rodape").textContent = "⛴️ O porto e as viagens abrem em breve. Só embarca quem tem passaporte!";
  }
  async function abrirCampanha() {
    await lerNivel();
    const cap = (meuXP.camp || {}).cap || 1, C = CAPS[cap], k = (meuXP.camp || {}).c || {}, n = meuXP.nivel;
    const prox = xpDoNivel(n + 1), atual = xpDoNivel(n), pct = n >= 50 ? 100 : Math.round(100 * (meuXP.xp - atual) / (prox - atual));
    j2("🛂 Campanha do Passaporte", "");
    const ul = $("j2-lista"); ul.replaceChildren();
    const teto = meuXP.teto || 3000, hj = Math.min(meuXP.hoje || 0, teto);
    ul.append(linha(`⭐ Nível ${n} · ${tituloDe(n)} · ${meuXP.xp} XP` + (n < 50 ? ` · faltam ${prox - meuXP.xp} para o nível ${n + 1}` : "") +
      ` (limite diário: ${hj.toLocaleString("pt-BR")} de ${teto.toLocaleString("pt-BR")})` + (hj >= teto ? " · ⏳ volta à meia-noite (Brasília)" : ""), []));
    const barra = document.createElement("div"); barra.className = "barra-xp"; barra.innerHTML = `<div style="width:${pct}%"></div>`; ul.append(barra);
    const tot = dados.moradores_total || dados.moradores.length;
    ul.append(linha(`✈️ Aeroporto: ${tot}/150 moradores${tot >= 150 ? " · LIBERADO!" : ` · faltam ${150 - tot}`} · ⛴️ Porto: viagens em breve`, []));
    if (!C) { ul.append(linha(`🎉 Campanha completa! Você tem o Passaporte Nº ${String(meuXP.passaporte || 0).padStart(3, "0")}`, [["🛂 Ver passaporte", abrirPassaporte]])); }
    else {
      ul.append(linha(`🏛️ ${C.t}`, []));
      ul.append(linha(`🗣️ Policial Federal: "${C.fala}"`, []));
      for (const [a, q, txt] of C.tarefas || []) ul.append(linha(`${(k[a] || 0) >= q ? "✅" : "⬜"} ${txt} · ${Math.min(q, k[a] || 0)}/${q}`, []));
      if (C.nivel) ul.append(linha(`${n >= C.nivel ? "✅" : "⬜"} ⭐ Chegar ao nível ${C.nivel} · você está no ${n}`, []));
      if (C.taxa) ul.append(linha(`🪙 Taxa: ${C.taxa} moedas (você tem ${fmt(moedas)})`, []));
      ul.append(linha(`🎁 Prêmio: ${C.premio}`, []));
      const sels = [];
      if (C.quiz && capPronto()) { ul.append(linha("🛃 Entrevista da imigração: responda certo as 5 perguntas", []));
        QUIZ.forEach(([pg, ops], i) => { const li = document.createElement("li"); li.className = "quiz";
          const lb = document.createElement("div"); lb.textContent = `${i + 1}. ${pg}`; const se = document.createElement("select");
          se.append(new Option("escolha...", "-1")); ops.forEach((o, j) => se.append(new Option(o, j))); sels.push(se); li.append(lb, se); ul.append(li); }); }
      const perto = naPrefeitura() || pertoPrefeito();
      if (capPronto()) ul.append(linha(perto ? "Tudo pronto! Conclua aqui com o Policial Federal:" : "Tudo pronto! Vá até o Policial Federal (Emissão de Passaportes) na frente da Prefeitura 🛂❗",
        perto ? [[C.quiz ? "🛂 Fazer a entrevista" : "✅ Concluir capítulo", () => concluirCap(C.quiz ? sels.map(s => +s.value) : null)]] : [["🧭 Ir até lá", () => { $("janela2").hidden = true; irPara({ nome: "Prefeito Leandro", x: PREFEITO.x, y: PREFEITO.y + 4, e: "🏛️" }); }]]));
    }
    if (sb) { const { data } = await sb.rpc("passaportes_lista"); if (Array.isArray(data) && data.length) {
      ul.append(linha("🛂 Primeiros passaportes da ilha:", []));
      for (const p of data.slice(0, 10)) ul.append(linha(`   Nº ${String(p.num).padStart(3, "0")} · ${((porInsta[(p.insta || "").toLowerCase()] || {}).nome || p.insta)}`, [])); } }
    $("j2-rodape").textContent = "⭐ Tudo dá XP: pescar, trabalhar, entregas, gols, surf, neve, presentes e missões do dia.";
  }
  $("b-passaporte").onclick = abrirCampanha;
  // 🏛️ o Prefeito Leandro fica na frente da Prefeitura, com ❗ quando tem capítulo para entregar
  const PREFEITO = { x: 44, y: 309.5 };
  const pertoPrefeito = () => !sala && !barco && Math.hypot(PREFEITO.x - pos.x, PREFEITO.y - pos.y) < 8;
  $("prefeito").onclick = abrirCampanha;
  function botoesPrefeito() { const p = pertoPrefeito(); $("prefeito").hidden = !p;
    if (p) $("prefeito").textContent = capPronto() ? "❗ Falar com o Policial Federal: capítulo pronto!" : "🛂 Falar com o Policial Federal (passaporte)"; }
  const VIS_PREF = { pele: 1, cabelo: 0, roupa: 0 };
  function prefeito2D(agora) {
    const sx = (PREFEITO.x - camX) * F, sy = (PREFEITO.y - camY) * F; if (sx < -40 || sy < -60 || sx > tela.width + 40 || sy > tela.height + 40) return;
    const c = Math.max(2, Math.round(F * 0.6));
    boneco(sx, sy, c, { v: VIS_PREF, ol: 1, b: false, ps: 0, an: false, tt: "", ac: "", fa: "policial" });
    etiqueta(sx, sy - 9 * c - 4, "Policial Federal · Passaportes"); ctx.font = `${Math.round(F * 2.6)}px sans-serif`; ctx.textAlign = "center";
    ctx.fillText(capPronto() || ((meuXP.camp || {}).cap || 1) === 1 ? "❗" : "🏛️", sx, sy - 9 * c - 20 - Math.abs(Math.sin(agora / 250)) * F);
  }
  function prefeito3D(agora) {
    if (Math.abs(PREFEITO.x - pos.x) > 160 || Math.abs(PREFEITO.y - pos.y) > 200) return;
    const [x, y, z] = boneco3D("prefeito", PREFEITO.x, PREFEITO.y, { v: [VIS_PREF.pele, VIS_PREF.cabelo, VIS_PREF.roupa], fa: "policial", ac: "", ang: 0, ps: 0, an: false }, false);
    rotulos3D([x, y, z], "Policial Federal", "Emissão de Passaportes", capPronto() || ((meuXP.camp || {}).cap || 1) === 1 ? "❗" : "🏛️", false, agora);
  }

  // =====================================================================
  // 🏝️ TERRA NOVA + ⛴️ TRAVESSIA + 🪵 MADEIREIRA DO PORTO (terranova.sql)
  // Na Ilha Pixel: cortar madeira / quebrar pedra (até 20/35/50/100 por viagem, conforme o barco) e embarcar no porto (só com passaporte).
  // Travessia de 3 min reais com o jogo aberto (piloto automático ou conduzir na rota = mais rápido).
  // Em Terra Nova (terra virgem): escolher em qual obra entregar. Para buscar mais, travessia de volta.
  const MADEIREIRA = { x0: 223, y0: 276, x1: 237, y1: 292 }, PORTO_TN = { x: 236, y: 299 };
  const navMeta = () => souModerador() ? 15 : modoDemo() && new URLSearchParams(location.search).get("rapida") ? 40 : 180;   // moderação chega em 15 s
  const CARGA_BARCO = { barquinho: 20, bote: 35, lancha: 50, traineira: 100 };   // carga até Terra Nova depende do barco (terranova_carga.sql)
  const cargaMax = () => souModerador() ? 100 : CARGA_BARCO[equip.barco] || 20, nomeBarcoTN = () => ({ bote: "bote", lancha: "lancha", traineira: "traineira" })[equip.barco] || "barquinho";
  let tn = { local: "ilha", dir: null, nav: 0, carga: { madeira: 0, pedra: 0 } }, obrasTN = [], coletaAuto = null, proxColeta = 0, coletando = false;
  const OBRAS_TN_POS = { porto: [82, 64, 22, 14], armazem: [20, 58, 24, 16], farol: [106, 8, 16, 16], capela: [8, 8, 20, 20], prefeitura: [46, 8, 38, 26] };
  const OBRAS_TN_DEMO = [["porto", "Porto de Terra Nova", "⚓", 120, 60], ["armazem", "Armazém", "📦", 160, 80], ["farol", "Farol", "🗼", 80, 200], ["capela", "Capela", "⛪", 150, 150], ["prefeitura", "Prefeitura de Terra Nova", "🏛️", 300, 300]];
  const cargaTot = () => (tn.carga.madeira || 0) + (tn.carga.pedra || 0);
  const demoTN = () => JSON.parse(localStorage.getItem("ilha_tn_demo") || "null") || { local: "ilha", dir: null, nav: 0, carga: { madeira: 0, pedra: 0 }, obras: {} };
  const salvarTN = () => { const d = demoTN(); Object.assign(d, { local: tn.local, dir: tn.dir, nav: tn.nav, carga: tn.carga }); localStorage.setItem("ilha_tn_demo", JSON.stringify(d)); };
  // ---- o terreno de Terra Nova (sala ao ar livre) ----
  (function montarTerraNova() {
    const R = (x, y, w, h, c, so, a) => a ? { x, y, w, h, c, s: so ? 1 : 0, a } : { x, y, w, h, c, s: so ? 1 : 0 }, m = [];
    m.push(R(0, 80, 130, 16, "#e6d29a"), R(0, 92, 130, 4, "#d8c084"));                                  // praia
    m.push(R(60, 84, 10, 12, "#8a5a32", 0, 0.35));                                                       // cais de madeira
    for (let k = 0; k < 6; k++) m.push(R(60.2 + (k % 2) * 8.6, 84.5 + Math.floor(k / 2) * 4, 1.2, 1.2, "#5a3a1e", 1, 1.4));
    m.push(R(71, 79, 7, 5, "#2a3a6a", 1, 3.4), R(70.6, 78.6, 7.8, 0.8, "#f0c030", 1, 3.8), R(72, 83.6, 5, 0.4, "#9ad0f0", 0, 2.6), R(69, 81, 1, 3, "#d02a30", 1, 1.2), R(64, 80.5, 2, 0.6, "#d02a30", 0, 1.1));   // 🛂 posto da Polícia de Fronteira e cancela
    m.push(R(62, 34, 6, 46, "#b89a6a"));                                                                 // trilha de terra até o centro
    for (const [x, y, w, h] of Object.values(OBRAS_TN_POS)) m.push(R(x, y, w, h, "#9a7a50"));            // terrenos das obras
    let sd = 7; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
    const livre = (x, y, r) => x > 2 && x < 126 && y > 2 && y < 78 && !(x > 56 && x < 74) && !Object.values(OBRAS_TN_POS).some(([a, b, w, h]) => x > a - r && x < a + w + r && y > b - r && y < b + h + r);
    for (let k = 0; k < 600 && m.length < 130; k++) { const x = rnd() * 130, y = rnd() * 80;
      if (!livre(x, y, 3)) continue;
      if (rnd() < 0.75) m.push(R(x, y, 1, 1, "#6a4426", 1, 2.2), R(x - 1.3, y - 1.3, 3.6, 3.6, rnd() < 0.5 ? "#2e7a3a" : "#3a8a40", 1, 5.5));   // árvores
      else m.push(R(x, y, 2.2, 1.8, "#8a8a92", 1, 1.1)); }                                                // pedras
    window.SALAS.terranova = { nome: "Terra Nova", w: 130, h: 96, parede: 0, cor: "#2a7ab8", faixa: "#e6d29a", chao: ["#5aa84a", "#56a246"], aberto: true, semJanela: true, semPlantas: true,
      moveis: m, deco: [{ txt: "POLÍCIA DE FRONTEIRA", x: 74.5, y: 78, c: "#ffd23a", tam: 1.1 }, { e: "👮", x: 74.5, y: 83, tam: 2.6 }],
      pontos: Object.entries(OBRAS_TN_POS).map(([id, [x, y, w, h]]) => ({ x: x + w / 2, y: y + h + 2, r: 7, acao: "obra_tn", obra: id, txt: "🏗️ Entregar materiais nesta obra" }))
        .concat([{ x: 65, y: 90, r: 5, acao: "voltar_tn", txt: "⛴️ Voltar para a Ilha Pixel (travessia)" }, { x: 52, y: 82, r: 5, acao: "placa_tn", txt: "📋 Obras de Terra Nova e construtores" }]) };
  })();
  async function lerObrasTN() {
    if (modoDemo() && !logado()) { const d = demoTN(); obrasTN = OBRAS_TN_DEMO.map(([id, nome, emoji, mm, pm]) => ({ id, nome, emoji, madeira_meta: mm, pedra_meta: pm, madeira: (d.obras[id] || [0, 0])[0], pedra: (d.obras[id] || [0, 0])[1] })); return; }
    if (!sb) return; const { data, error } = await sb.rpc("tn_obras_lista"); if (!error && Array.isArray(data)) obrasTN = data;
  }
  async function lerTN() {
    if (modoDemo() && !logado()) { const d = demoTN(); tn = { local: d.local, dir: d.dir, nav: d.nav, carga: d.carga }; }
    else if (logado()) { const { data, error } = await sb.rpc("tn_eu"); if (error || !data) return; tn = { ...data, carga: data.carga || { madeira: 0, pedra: 0 } }; }
    else return;
    await lerObrasTN();
    if (tn.local === "nova" && !naTN()) chegouTN();
    else if (tn.local === "mar" && !trav) abrirTravessia();
  }
  (function tentarTN(n) { setTimeout(() => { if (!logado() && !modoDemo() && n < 40) return tentarTN(n + 1); lerTN().catch(() => {}); }, 2200); })(0); setInterval(() => { if (naTN()) lerObrasTN().catch(() => {}); }, 30000);
  function entrarTerraNova() {
    CLIMA["Terra Nova"] = "ceu";
    const def = SALAS.terranova;
    sala = { id: "terranova", def, lugar: "Terra Nova", dono: null, mundo: { x: PORTO_TN.x - 6, y: PORTO_TN.y } };
    pos = { x: 65, y: 87 }; alvo = null; dirigindo = false; sentado = null; barco = false; pesca = null; forcar = true;
    lerObrasTN();
    avisar(`🏝️ Bem-vindo a TERRA NOVA! Terra virgem: escolha uma obra e entregue sua carga (🪵 ${tn.carga.madeira || 0} 🪨 ${tn.carga.pedra || 0}).`, 6000);
  }
  // ---- Madeireira do Porto (Ilha Pixel) ----
  const naMadeireira = () => !sala && !barco && !dirigindo && pos.x >= MADEIREIRA.x0 - 2 && pos.x <= MADEIREIRA.x1 + 2 && pos.y >= MADEIREIRA.y0 - 2 && pos.y <= MADEIREIRA.y1 + 2;
  const noPortoTN = () => !sala && Math.hypot(PORTO_TN.x - pos.x, PORTO_TN.y - pos.y) < 8;
  async function coletar(tipo) {
    if (coletando) return; if (cargaTot() >= cargaMax()) { coletaAuto = null; return avisar(`⛴️ Seu ${nomeBarcoTN()} já está com ${cargaMax()} materiais (o máximo dele)! Vá até o porto (início do Trapiche) e faça a travessia. Barco maior leva mais: compre na loja da Barraca do Peixe 🛒.`, 4500); }
    coletando = true;
    try {
      if (modoDemo() && !logado()) { tn.carga[tipo] = (tn.carga[tipo] || 0) + 1; salvarTN(); }
      else if (!logado()) { coletaAuto = null; return avisar("🔗 Entre com o seu @ para trabalhar na Madeireira.", 3500); }
      else { const { data, error } = await sb.rpc("coletar_material", { p_tipo: tipo });
        if (error) { if (/CALMA/.test(error.message)) return; coletaAuto = null; return avisar("⚠️ " + (/function/.test(error.message) ? "A Madeireira ainda não abriu." : error.message.replace(/^[A-Z_]+: /, "")), 4000); }
        tn.carga = data.carga; }
      for (let k = 0; k < 10; k++) neveFx.push({ x: pos.x + (Math.random() - 0.5) * 2, y: pos.y - 1 + (Math.random() - 0.5), vx: (Math.random() - 0.5) * 8, vy: -4 - Math.random() * 5, t: 0 });
      avisar(`${tipo === "madeira" ? "🪓 +1 madeira" : "⛏️ +1 pedra"} · carga do barco: 🪵 ${tn.carga.madeira || 0} 🪨 ${tn.carga.pedra || 0} (${cargaTot()}/${cargaMax()})`, 2500);
      if (cargaTot() >= cargaMax()) { coletaAuto = null; setTimeout(() => avisar("⛴️ Barco carregado! Vá até o porto (início do Trapiche) para a travessia até Terra Nova.", 5000), 2600); }
    } finally { coletando = false; }
  }
  $("cortar").onclick = () => { coletaAuto = coletaAuto === "madeira" ? null : "madeira"; proxColeta = 0; };
  $("quebrar").onclick = () => { coletaAuto = coletaAuto === "pedra" ? null : "pedra"; proxColeta = 0; };
  $("embarcar-tn").onclick = () => comecarTravessia();
  function botoesTN(agora) {
    const tSair = sala && sala.id === "terranova" ? "⛴️ Voltar (travessia)" : "🚪 Sair"; if ($("sair").textContent !== tSair) $("sair").textContent = tSair;
    const m = naMadeireira() && tn.local === "ilha";
    if (!m && coletaAuto) coletaAuto = null;
    $("cortar").hidden = $("quebrar").hidden = !m;
    if (m) { $("cortar").textContent = coletaAuto === "madeira" ? `🪓 Cortando... ${cargaTot()}/${cargaMax()} (parar)` : `🪓 Cortar madeira · ${cargaTot()}/${cargaMax()}`;
      $("quebrar").textContent = coletaAuto === "pedra" ? `⛏️ Quebrando... ${cargaTot()}/${cargaMax()} (parar)` : `⛏️ Quebrar pedra`;
      if (coletaAuto && agora > proxColeta) { proxColeta = agora + 5000; coletar(coletaAuto); } }
    const pt = noPortoTN() && tn.local === "ilha" && !trav; $("embarcar-tn").hidden = !pt; if (trav) { $("acao").hidden = true; $("pescar").hidden = true; }
    if (pt) $("embarcar-tn").textContent = `⛴️ Travessia para Terra Nova (3 min) · 🪵${tn.carga.madeira || 0} 🪨${tn.carga.pedra || 0}`;
  }
  function madeireira2D(agora) {
    const M = MADEIREIRA, sx = (M.x0 - camX) * F, sy = (M.y0 - camY) * F, w = (M.x1 - M.x0) * F, h = (M.y1 - M.y0) * F;
    if (sx > tela.width + 40 || sy > tela.height + 40 || sx + w < -40 || sy + h < -40) return;
    ctx.fillStyle = "#8a6a40"; ctx.fillRect(sx, sy, w, h); ctx.fillStyle = "#6a4a28"; ctx.fillRect(sx + F, sy + F, w * 0.45, h * 0.35);
    for (let k = 0; k < 6; k++) { ctx.fillStyle = k % 2 ? "#a0703a" : "#8a5a2a"; ctx.fillRect(sx + F * 1.5, sy + F * (1.5 + k * 0.8), w * 0.4, F * 0.6); }   // toras
    ctx.fillStyle = "#8a8a92"; ctx.beginPath(); ctx.ellipse(sx + w * 0.75, sy + h * 0.35, w * 0.18, h * 0.2, 0, 0, 6.283); ctx.fill();   // pedras
    ctx.fillStyle = "#a0a0a8"; ctx.beginPath(); ctx.ellipse(sx + w * 0.7, sy + h * 0.3, w * 0.1, h * 0.1, 0, 0, 6.283); ctx.fill();
    ctx.font = `bold ${Math.max(9, Math.round(F * 1.3))}px monospace`; ctx.textAlign = "center"; ctx.fillStyle = "#fff0a0"; ctx.fillText("MADEIREIRA DO PORTO", sx + w / 2, sy - F * 0.8);
    const px = (PORTO_TN.x - camX) * F, py = (PORTO_TN.y - camY) * F; ctx.font = `${Math.round(F * 2.4)}px sans-serif`; ctx.fillText("⛴️", px, py - F * 2 - Math.abs(Math.sin(agora / 400)) * F);
  }
  function madeireira3D(agora) {
    const M = MADEIREIRA; if (Math.abs(M.x0 - pos.x) > 180 || Math.abs(M.y0 - pos.y) > 220) return;
    const C = R3.caixa, x0 = M.x0, z0 = M.y0, t = agora / 1000;
    C(x0, 0, z0, M.x1, 0.15, M.y1, "#9a7a50");
    C(x0 + 1, 0, z0 + 1, x0 + 7, 4, z0 + 1.4, "#7a5230"); C(x0 + 1, 3.8, z0 + 0.6, x0 + 7, 4.2, z0 + 6, "#5a3a1e");     // galpão aberto
    for (const xx of [x0 + 1, x0 + 6.6]) C(xx, 0, z0 + 5.6, xx + 0.4, 4, z0 + 6, "#7a5230");
    for (let k = 0; k < 7; k++) { const cima = k >= 4, yy = 0.15 + (cima ? 0.95 : 0), xx = x0 + 1.6 + (k % 4) * 1.1 + (cima ? 0.55 : 0);   // pilha de toras
      C(xx - 0.5, yy, z0 + 7, xx + 0.5, yy + 0.95, z0 + 10.5, k % 2 ? "#9a6a38" : "#8a5a2a"); C(xx - 0.3, yy + 0.2, z0 + 10.5, xx + 0.3, yy + 0.75, z0 + 10.55, "#e8c890"); }
    R3.bola(x0 + 12, 1.2, z0 + 4, 2.2, 0.7, "#8a8a92", 3); R3.bola(x0 + 13.4, 0.8, z0 + 6.5, 1.5, 0.7, "#9a9aa2", 5); R3.bola(x0 + 11, 0.7, z0 + 7, 1.2, 0.8, "#7a7a82", 9);   // pedreira
    C(x0 + 3, 0.15, z0 + 12, x0 + 9, 1.1, z0 + 12.5, "#6a4426"); C(x0 + 3.2, 1.1, z0 + 11.6, x0 + 8.8, 1.6, z0 + 13, "#a0703a");   // cavalete com tora
    const p = R3.proj((M.x0 + M.x1) / 2, 6.5, M.y0); if (p) { ctx.font = "bold 12px ui-monospace, monospace"; ctx.textAlign = "center"; ctx.fillStyle = "#000c"; ctx.fillRect(p.x - 78, p.y - 13, 156, 18); ctx.fillStyle = "#ffd23a"; ctx.fillText("🪵 MADEIREIRA DO PORTO", p.x, p.y); }
    const q = R3.proj(PORTO_TN.x, 5 + Math.abs(Math.sin(t * 2)), PORTO_TN.y); if (q) { ctx.font = "26px sans-serif"; ctx.textAlign = "center"; ctx.fillText("⛴️", q.x, q.y); }
  }
  // ---- Terra Nova: obras subindo conforme a entrega ----
  const pctObra = o => o ? Math.min(1, ((o.madeira || 0) + (o.pedra || 0)) / ((o.madeira_meta || 1) + (o.pedra_meta || 1))) : 0;
  function terranova2D(R, G, ox, oy, agora) {
    for (const o of obrasTN) { const P0 = OBRAS_TN_POS[o.id]; if (!P0) continue; const [x, y, w, h] = P0, p = pctObra(o);
      if (p > 0) { const cor = { porto: "#8a5a32", armazem: "#a0522d", farol: "#e8e8ee", capela: "#f4f0e4", prefeitura: "#e8dcc0" }[o.id];
        R(x + 1, y + h - 1 - (h - 2) * p, w - 2, (h - 2) * p, cor);
        if (p >= 1) R(x + 1, y + 1, w - 2, 2, { porto: "#5a3a1e", armazem: "#6a3a1a", farol: "#d02a30", capela: "#8a3a2a", prefeitura: "#2a5aa8" }[o.id]);
        else for (let k = 0; k < w; k += 3) R(x + k, y, 0.4, h, "#c8a060"); }
      ctx.font = `bold ${Math.round(1.2 * G)}px monospace`; ctx.textAlign = "center"; ctx.fillStyle = "#fff";
      ctx.fillText(`${o.emoji} ${Math.round(p * 100)}%`, ox + (x + w / 2) * G, oy + (y + h / 2) * G); }
  }
  function terranova3D(agora) {
    const C = R3.caixa, t = agora / 1000;
    for (const o of obrasTN) { const P0 = OBRAS_TN_POS[o.id]; if (!P0) continue; const [x, z, w, d] = P0, p = pctObra(o), x1 = x + w, z1 = z + d, cx = x + w / 2, cz = z + d / 2;
      const H = { porto: 1.2, armazem: 6, farol: 18, capela: 7, prefeitura: 8 }[o.id] * Math.max(0.12, p);
      if (p <= 0) { C(cx - 0.15, 0, z1 - 1, cx + 0.15, 2.2, z1 - 0.8, "#6a4426"); C(cx - 1.6, 1.4, z1 - 1.05, cx + 1.6, 2.4, z1 - 0.75, "#e8d8a8"); }   // plaquinha da obra
      else if (o.id === "porto") { C(x, 0, z, x1, 0.6 + H * 0.3, z1, "#8a5a32"); for (let k = x; k < x1; k += 2) C(k, 0.6, z, k + 0.15, 0.95, z1, "#6a4426");
        if (p >= 1) { C(x1 - 3, 0, z + 2, x1 - 2.4, 9, z + 2.6, "#5a5a62"); C(x1 - 9, 8.6, z + 2, x1 - 2.4, 9.2, z + 2.6, "#d0a020"); C(x1 - 8.8, 5, z + 2.2, x1 - 8.6, 8.6, z + 2.4, "#30303a"); } }
      else if (o.id === "farol") { for (let k = 0; k < Math.ceil(H / 2); k++) { const r0 = 3.4 - k * 0.12; R3.cil(cx, cz, k * 2, Math.min(H, k * 2 + 2), r0, 12, k % 2 ? "#d02a30" : "#f4f4f4"); }
        if (p >= 1) { R3.cil(cx, cz, 18, 20, 2.2, 10, "#30303a"); R3.luzCaixa(cx - 1.4, 18.2, cz - 1.4, cx + 1.4, 19.8, cz + 1.4, "#fff2a0", 160 + Math.sin(t * 4) * 60); }
        else for (const [a, b] of [[-4, -4], [3.6, -4], [-4, 3.6], [3.6, 3.6]]) C(cx + a, 0, cz + b, cx + a + 0.4, H + 1.5, cz + b + 0.4, "#c8a060"); }
      else { const cor = { armazem: "#a0522d", capela: "#f4f0e4", prefeitura: "#e8dcc0" }[o.id];
        C(x + 1, 0, z + 1, x1 - 1, H, z1 - 1, cor);
        if (o.id === "prefeitura") for (let k = x + 3; k < x1 - 2; k += 4) C(k, 0, z1 - 1.6, k + 1, H, z1 - 0.6, "#f8f4ea");
        if (p >= 1) { const tel = { armazem: "#6a3a1a", capela: "#8a3a2a", prefeitura: "#2a5aa8" }[o.id];
          for (let k = 0; k < 4; k++) C(x + 0.5 + k * 1.2, H + k * 0.9, z + 0.5, x1 - 0.5 - k * 1.2, H + (k + 1) * 0.9, z1 - 0.5, tel);
          if (o.id === "capela") { C(cx - 1.5, H, z1 - 4, cx + 1.5, H + 8, z1 - 1, "#f4f0e4"); C(cx - 0.2, H + 8, z1 - 2.7, cx + 0.2, H + 11, z1 - 2.3, "#ffd23a"); C(cx - 1, H + 9.6, z1 - 2.7, cx + 1, H + 10, z1 - 2.3, "#ffd23a"); }
          if (o.id === "prefeitura") { C(cx - 0.15, H + 3.6, cz, cx + 0.15, H + 9, cz + 0.3, "#d0d0d8"); C(cx + 0.15, H + 7.4, cz, cx + 2.6, H + 9, cz + 0.2, "#2a9a4a"); }
          C(cx - 1.2, 0, z1 - 1.05, cx + 1.2, 2.8, z1 - 0.95, "#5a3a1e"); }
        else { for (const xx of [x + 0.6, x1 - 1, cx]) C(xx, 0, z1 - 0.9, xx + 0.3, H + 1.5, z1 - 0.6, "#c8a060");       // andaimes
          C(x + 0.6, H * 0.5, z1 - 0.9, x1 - 0.7, H * 0.5 + 0.25, z1 - 0.5, "#c8a060"); C(x + 0.6, H + 1.2, z1 - 0.9, x1 - 0.7, H + 1.45, z1 - 0.5, "#c8a060"); } }
      const q = R3.proj(cx, (o.id === "farol" ? Math.max(6, H + 4) : H + 6), cz); if (q) { ctx.font = "bold 12px ui-monospace, monospace"; ctx.textAlign = "center"; const tx = `${o.emoji} ${o.nome} · ${Math.round(p * 100)}%`;
        ctx.fillStyle = "#000c"; ctx.fillRect(q.x - tx.length * 3.6, q.y - 13, tx.length * 7.2, 18); ctx.fillStyle = p >= 1 ? "#8aff8a" : "#ffd23a"; ctx.fillText(tx, q.x, q.y); } }
  }
  async function entregarObraTN(id) {
    const o = obrasTN.find(x => x.id === id); if (!o) return;
    if (!cargaTot()) return avisar(`🏗️ ${o.emoji} ${o.nome}: ${Math.round(pctObra(o) * 100)}% (🪵 ${o.madeira}/${o.madeira_meta} · 🪨 ${o.pedra}/${o.pedra_meta}). Você está sem carga: busque mais na Madeireira da Ilha Pixel.`, 6000);
    let r;
    if (modoDemo() && !logado()) { const d = demoTN(); const m = Math.min(tn.carga.madeira || 0, o.madeira_meta - o.madeira), pe = Math.min(tn.carga.pedra || 0, o.pedra_meta - o.pedra);
      if (!m && !pe) return avisar("Essa obra não precisa do material que você tem.", 3000);
      d.obras[id] = [o.madeira + m, o.pedra + pe]; tn.carga = { madeira: tn.carga.madeira - m, pedra: tn.carga.pedra - pe }; d.carga = tn.carga; localStorage.setItem("ilha_tn_demo", JSON.stringify(d)); r = { madeira: m, pedra: pe }; }
    else { const { data, error } = await sb.rpc("entregar_obra_tn", { p_obra: id }); if (error) return avisar("⚠️ " + error.message.replace(/^[A-Z_]+: /, ""), 4500); r = data; tn.carga = data.carga; }
    await lerObrasTN(); const o2 = obrasTN.find(x => x.id === id); confete(pctObra(o2) >= 1); jingle();
    avisar(`🏗️ Você entregou 🪵 ${r.madeira} e 🪨 ${r.pedra} no ${o.nome}! Agora está em ${Math.round(pctObra(o2) * 100)}%.` + (cargaTot() ? ` Sobrou 🪵 ${tn.carga.madeira} 🪨 ${tn.carga.pedra}.` : " Volte à Ilha Pixel para buscar mais (⛴️ no cais)."), 6000);
  }
  async function abrirPlacaTN() {
    await lerObrasTN();
    j2("🏝️ Obras de Terra Nova", "Tudo aqui é construído com a madeira e a pedra que os moradores trazem de barco da Ilha Pixel.");
    const ul = $("j2-lista"); ul.replaceChildren();
    for (const o of obrasTN) ul.append(linha(`${o.emoji} ${o.nome} · ${Math.round(pctObra(o) * 100)}% · 🪵 ${o.madeira}/${o.madeira_meta} · 🪨 ${o.pedra}/${o.pedra_meta}`, []));
    if (sb && !modoDemo()) { const { data } = await sb.rpc("tn_construtores"); if (Array.isArray(data) && data.length) { ul.append(linha("👷 Quem mais trouxe material:", []));
      data.forEach((c, k) => ul.append(linha(`   ${k + 1}º ${((porInsta[(c.insta || "").toLowerCase()] || {}).nome || c.insta)} · 🪵 ${c.madeira} 🪨 ${c.pedra}`, []))); } }
    $("j2-rodape").textContent = `Sua carga: 🪵 ${tn.carga.madeira || 0} 🪨 ${tn.carga.pedra || 0} · máximo ${cargaMax()} por viagem no seu ${nomeBarcoTN()} (barquinho 20 · bote 35 · lancha 50 · traineira 100)`;
  }
  // ---- ⛴️ a travessia: no MAR DE VERDADE do 3D (mesma água da costa), navegação livre, só uma seta apontando o destino ----
  // o tempo só anda com o jogo aberto e com o barco andando (rumo à seta = mais rápido); o mar aberto "dá a volta" para nunca acabar
  const MAR_X0 = () => W + 110, MAR_X1 = () => W + 430, MAR_Y = 480;
  async function comecarTravessia() {
    if (trav) return;
    if (modoDemo() && !logado()) { if (tn.local !== "mar") { tn.dir = tn.local === "nova" ? "volta" : "ida"; tn.local = "mar"; tn.nav = 0; salvarTN(); } }
    else if (!logado()) return avisar("🔗 Entre com o seu @ para viajar.", 3500);
    else { const { data, error } = await sb.rpc("iniciar_travessia"); if (error) return avisar("⚠️ " + (/function/.test(error.message) ? "O porto ainda não abriu." : error.message.replace(/^[A-Z_]+: /, "")), 5500);
      tn.local = "mar"; tn.dir = data.dir; tn.nav = data.nav || 0; }
    abrirTravessia(true);
  }
  const TRAPICHE_P = { x: 258, y: 299 }, DESVIO = { x: 570, y: 455 };           // sai do Trapiche, passa entre as ilhotas e segue reto até o cais
  const ROTA_TOTAL = () => Math.hypot(DESVIO.x - TRAPICHE_P.x, DESVIO.y - TRAPICHE_P.y) + Math.hypot(DOCA.x - DESVIO.x, DOCA.y - DESVIO.y);
  const velTrav = () => ROTA_TOTAL() / navMeta() * (trav && !trav.auto ? 1.25 : 1);   // no piloto automático chega no tempo certinho
  function pontoRota(k) {                                                      // ponto da rota (0 = Trapiche, 1 = cais)
    const a = Math.hypot(DESVIO.x - TRAPICHE_P.x, DESVIO.y - TRAPICHE_P.y), d = Math.max(0, Math.min(1, k)) * ROTA_TOTAL();
    if (d <= a) return { x: TRAPICHE_P.x + (DESVIO.x - TRAPICHE_P.x) * d / a, y: TRAPICHE_P.y + (DESVIO.y - TRAPICHE_P.y) * d / a };
    const b = (d - a) / (ROTA_TOTAL() - a); return { x: DESVIO.x + (DOCA.x - DESVIO.x) * b, y: DESVIO.y + (DOCA.y - DESVIO.y) * b }; }
  const destinoTrav = () => tn.dir === "volta"
    ? (pos.x > DESVIO.x + 8 ? { nome: "Ilha Pixel", x: DESVIO.x, y: DESVIO.y, e: "🏝️", trav: true } : { nome: "Ilha Pixel (porto)", x: TRAPICHE_P.x, y: TRAPICHE_P.y, e: "🏝️", trav: true })
    : (pos.x < DESVIO.x - 8 ? { nome: "Terra Nova", x: DESVIO.x, y: DESVIO.y, e: "🏝️", trav: true } : { nome: "Cais de Terra Nova", x: DOCA.x, y: DOCA.y, e: "⚓", trav: true });
  function abrirTravessia(doPorto) {
    const eraTN = sala && sala.id === "terranova";
    if (sala) { const s0 = sala; sala = null; if (!eraTN) pos = { ...s0.mundo }; }
    coletaAuto = null; pesca = null; dirigindo = false; sentado = null; trab = null;
    if (!modo3d && R3) ligar3D(true);
    barco = true; alvo = null;
    const k = Math.min(1, tn.nav / navMeta());                                   // voltando ao jogo: continua no ponto da rota onde parou
    pos = pontoRota(tn.dir === "volta" ? 1 - k : k);
    destino = destinoTrav();
    trav = { auto: true, pend: 0, ultPing: performance.now(), fim: false, ult: { ...pos }, proxBicho: 0 };
    $("trav").hidden = false; $("trav-auto").textContent = "🤖 Piloto automático: LIGADO"; forcar = true;
    avisar(tn.dir === "volta" ? "⛴️ Voltando para a Ilha Pixel! Siga a seta (ou deixe no piloto automático)." : "⛴️ Rumo a Terra Nova! Navegue livre: a seta mostra o caminho. Indo na direção da seta você chega mais rápido.", 6000);
  }
  $("trav-auto").onclick = () => { if (!trav) return; trav.auto = !trav.auto; alvo = null; $("trav-auto").textContent = trav.auto ? "🤖 Piloto automático: LIGADO" : "🎮 Você está pilotando (siga a seta)"; };
  if (modoDemo()) window.__nav = (x, y) => navTrav(x, y);
  const navTrav = (x, y) => { const pt = (a, b) => (a < 0 || b < 0 || a >= W || b >= H) ? (a > -650 && a < W + 9800 && b > -650 && b < H + 650 && formaTN(a, b) > 1.0 && !noCais(a, b) && !(R3 && R3.ilhota && R3.ilhota(a, b))) : chao(a, b) >= 2 || (a >= 250 && chao(a, b) === 0 && !BLOQ.some(r => a >= r[0] && a <= r[2] && b >= r[1] && b <= r[3]));
    return pt(x - 1, y) && pt(x + 1, y) && pt(x, y - 1); };
  async function pingTrav() {
    const T = trav; if (!T || T.pingando) return;
    const seg = Math.floor(T.pend); T.ultPing = performance.now(); if (seg < 1) return;
    T.pingando = true; T.pend -= seg;
    try {
      if (modoDemo() && !logado()) { tn.nav = Math.min(navMeta(), tn.nav + seg); salvarTN(); }
      else { const { data, error } = await sb.rpc("travessia_ping", { p_seg: seg }); if (!error && data) tn.nav = data.nav; }
    } finally { T.pingando = false; }
  }
  async function chegarTrav() {
    const T = trav; if (!T) return; T.fim = true;
    let barrado = false;
    if (modoDemo() && !logado()) { tn.local = tn.dir === "ida" ? "nova" : "ilha"; tn.nav = 0; salvarTN(); }
    else { const { data, error } = await sb.rpc("chegar_travessia"); if (error) { T.fim = false; return; } barrado = !!data.barrado; if (barrado) tn.dir = "volta"; else tn.local = data.local; tn.nav = 0; }
    if (barrado) {                                                    // 🛂 Polícia de Fronteira: sem passaporte, volta tudo
      T.fim = false; T.pend = 0; jingle(); destino = destinoTrav(); alvo = null;
      j2("🛂 POLÍCIA DE FRONTEIRA DE TERRA NOVA", "Entrada negada.");
      const ul = $("j2-lista"); ul.replaceChildren();
      const big = document.createElement("div"); big.className = "premio-presente"; big.innerHTML = '<div class="e">👮⛔</div><div class="n">SEM PASSAPORTE, NÃO ENTRA!</div><div class="d">O barco vai ter que voltar para a Ilha Pixel (mais uma travessia inteira). Tire seu passaporte com o Policial Federal (na frente da Prefeitura) (botão 🛂) antes de viajar.</div>';
      ul.append(big); $("j2-rodape").textContent = "⛴️ Travessia de volta começando...";
      return; }
    trav = null; $("trav").hidden = true; destino = null; alvo = null; confete(true); jingle(); ganharXP("entrega");
    if (tn.local === "nova") chegouTN();
    else { pos = [1, 3].includes(chao(250, 299)) ? { x: 250, y: 299 } : { x: PORTO_TN.x - 6, y: PORTO_TN.y }; barco = false; forcar = true; avisar(`⚓ Chegou na Ilha Pixel! A Madeireira do Porto fica aqui do lado: carregue até ${cargaMax()} materiais no seu ${nomeBarcoTN()} e volte para Terra Nova.`, 6000); }
  }
  // chamado a cada quadro (antes do movimento): piloto automático, mar sem fim, progresso e bichos do mar aberto
  function travTick(dt, agora, mexendo) {
    const T = trav; if (!T) return;
    barco = true; sala = null; pesca = null;
    const D = destino = destinoTrav(), meta = navMeta(), prog = Math.min(1, (tn.nav + T.pend) / meta);
    if (T.auto && !mexendo) alvo = { x: D.x, y: D.y };   // (antes olhava 'dir', que guarda a última direção: o alvo velho ficava e o barco ia e voltava) else if (!T.auto && alvo && alvo.x === D.x && alvo.y === D.y) alvo = null;
    // mar aberto sem fim: ida = longe a leste; volta = só deixa chegar perto da ilha no fim
    const alvoFim = tn.dir === "volta" ? { x: 258, y: 299 } : DOCA, pertoFim = Math.hypot(alvoFim.x - pos.x, alvoFim.y - pos.y) < (tn.dir === "volta" ? 20 : 26);
    if (pertoFim && tn.nav >= meta && !T.fim) chegarTrav();
    // progresso: só com a tela aberta e o barco andando; na direção da seta = mais rápido
    const mx = pos.x - T.ult.x, my = pos.y - T.ult.y, d = Math.hypot(mx, my); T.ult = { ...pos };
    const ax = D.x - pos.x, ay = D.y - pos.y, da = Math.hypot(ax, ay) || 1, cos = d > 0 ? (mx * ax + my * ay) / (d * da) : 0;
    const andando = d / Math.max(dt, 0.001) > 4;
    T.fator = pertoFim ? 1 : !andando ? 0 : cos > 0.6 ? (T.auto ? 1 : 1.25) : cos > 0 ? 0.6 : 0.3;
    if (document.visibilityState === "visible" && !T.fim) T.pend += dt * T.fator;
    if (!T.fim && (agora - T.ultPing > 30000 || (tn.nav + T.pend >= meta && agora - T.ultPing > 1500))) pingTrav();
    // golfinhos, tubarões e baleias aparecem perto do barco em mar aberto
    if (modo3d && agora > T.proxBicho && pos.x > W) { T.proxBicho = agora + 25000 + Math.random() * 20000;
      const tipo = ["golfinho", "golfinho", "tubarao", "baleia"][Math.random() * 4 | 0], a = Math.random() * 6.28;
      mar3d.push({ tipo, x: pos.x + 30 + Math.cos(a) * 25, z: pos.y + Math.sin(a) * 30, f: Math.random() * 20, trav: true }); }
    mar3d = mar3d.filter(m => !m.trav || Math.hypot(m.x - pos.x, m.z - pos.y) < 260);
    // painel de cima
    const distFim = tn.dir === "volta" ? (pos.x > DESVIO.x ? Math.hypot(pos.x - DESVIO.x, pos.y - DESVIO.y) + Math.hypot(DESVIO.x - TRAPICHE_P.x, DESVIO.y - TRAPICHE_P.y) : Math.hypot(pos.x - TRAPICHE_P.x, pos.y - TRAPICHE_P.y))
      : (pos.x < DESVIO.x ? Math.hypot(pos.x - DESVIO.x, pos.y - DESVIO.y) + Math.hypot(DOCA.x - DESVIO.x, DOCA.y - DESVIO.y) : Math.hypot(pos.x - DOCA.x, pos.y - DOCA.y));
    const resta = Math.max(0, meta - tn.nav - T.pend, distFim / (ROTA_TOTAL() / meta)), mm = Math.floor(resta / 60), ss = Math.floor(resta % 60);
    $("trav-info").textContent = `⛴️ ${tn.dir === "volta" ? "Terra Nova → Ilha Pixel" : "Ilha Pixel → Terra Nova"} · faltam ${mm}:${String(ss).padStart(2, "0")} · 🪵 ${tn.carga.madeira || 0} 🪨 ${tn.carga.pedra || 0}` +
      (T.fator >= 1.25 ? " · ✅ rumo certo: +25%" : T.fator === 0 ? " · ⏸️ parado" : T.fator < 1 ? " · ⚠️ fora do rumo: mais lento" : "");
    $("trav-barra").style.width = Math.round(Math.max(0, 1 - resta / meta) * 100) + "%";
    $("trav-dica").textContent = document.visibilityState === "visible" ? "Não feche o jogo: a travessia só anda com a tela aberta e o barco navegando." : "⏸️ Pausado";
  }
  // a ilha do destino aparecendo no horizonte no fim da viagem de ida
  function destinoTrav3D() {
    const T = trav; if (!T || tn.dir === "volta") return; const prog = Math.min(1, (tn.nav + T.pend) / navMeta()); if (prog < 0.85) return;
    const k = (prog - 0.85) / 0.15, x = pos.x + 34 + (1 - k) * 70, z = pos.y - 6, A = R3.aguaEm();
    R3.elip(x, A - 1, z, 26, 2.2, 34, 0, "#e6d29a"); R3.elip(x + 3, A + 0.6, z, 20, 4, 27, 0, "#4a9a4a");
    for (let i = 0; i < 9; i++) R3.arvore(x - 8 + (i % 3) * 7, z - 12 + Math.floor(i / 3) * 11, 1.2, i + 3);
    const q = R3.proj(x, 12, z); if (q) { ctx.font = "bold 14px ui-monospace, monospace"; ctx.textAlign = "center"; ctx.fillStyle = "#000c"; ctx.fillRect(q.x - 60, q.y - 15, 120, 20); ctx.fillStyle = "#8aff8a"; ctx.fillText("🏝️ TERRA NOVA", q.x, q.y); }
  }
  // =====================================================================
  // 🏝️ TERRA NOVA NO MESMO MUNDO: uma ilha de verdade no mar a leste da Ilha Pixel (mesma água, mesmo estilo).
  // O barco atraca no cais; sem passaporte, a Polícia de Fronteira não deixa sair do cais.
  const TNI = { cx: 9665, cz: 470, rx: 64, rz: 56 };                    // centro e raios da ilha (coordenadas do mundo, fora do mapa)
  const CAIS = { x0: 9585, y0: 466, x1: 9606, y1: 474 }, DOCA = { x: 9582, y: 470 };
  const LOTES_TN = { prefeitura: [9648, 428, 34, 24], capela: [9616, 428, 18, 18], farol: [9706, 432, 14, 14], armazem: [9620, 486, 22, 14], porto: [9654, 506, 24, 12] };
  const temPassaporte = () => !!meuXP.passaporte || !!tn.passaporte || souModerador();
  const formaTN = (x, z) => { const dx = (x - TNI.cx) / TNI.rx, dz = (z - TNI.cz) / TNI.rz, a = Math.atan2(dz, dx);
    return (dx * dx + dz * dz) / Math.pow(1 + 0.09 * Math.sin(a * 3 + 1) + 0.06 * Math.sin(a * 5 + 2) + 0.04 * Math.sin(a * 9), 2); };
  const alturaTN = (x, z) => { const d = formaTN(x, z), A = R3 ? R3.aguaEm() : -0.6; if (d >= 1.04) return A - 0.6;
    return A + Math.max(-0.6, Math.min(1.0, (1 - d) * 5)); };                        // praia subindo da água até o gramado
  const naIlhaTN = (x, z) => formaTN(x, z) < 0.94;
  let arvoresTN = null;
  function montarArvoresTN() { arvoresTN = []; let sd = 11; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
    const livre = (x, z) => formaTN(x, z) < 0.62 && Math.abs(z - 470) > 6 && !Object.values(LOTES_TN).some(([a, b, w, h]) => x > a - 4 && x < a + w + 4 && z > b - 4 && z < b + h + 7) && !arvoresTN.some(t => Math.hypot(t.x - x, t.z - z) < 10);
    for (let k = 0; k < 900 && arvoresTN.length < 34; k++) { const x = TNI.cx + (rnd() - 0.5) * 2 * TNI.rx, z = TNI.cz + (rnd() - 0.5) * 2 * TNI.rz; if (livre(x, z)) arvoresTN.push({ x, z, s: 6 + rnd() * 4, seed: k + 3 }); }
    for (let k = 0; k < 400 && arvoresTN.length < 46; k++) { const a = rnd() * 6.28, r = 0.74 + rnd() * 0.08, x = TNI.cx + Math.cos(a) * TNI.rx * r, z = TNI.cz + Math.sin(a) * TNI.rz * r;   // pedras na praia
      if (formaTN(x, z) < 0.9 && formaTN(x, z) > 0.6 && Math.abs(z - 470) > 8) arvoresTN.push({ x, z, pedra: true, s: 0.8 + rnd(), seed: k }); } }
  const solidoTN = (x, z) => { if (!arvoresTN) montarArvoresTN(); if (arvoresTN.some(t => !t.pedra && Math.hypot(t.x - x, t.z - z) < 1.6)) return true;
    for (const o of obrasTN) { const L = LOTES_TN[o.id]; if (L && pctObra(o) > 0 && x > L[0] + 1 && x < L[0] + L[2] - 1 && z > L[1] + 1 && z < L[1] + L[3] - 1.2) return true; }
    return x > 9606 && x < 9611 && z > 476 && z < 481; };                         // guarita da polícia
  const noCais = (x, z) => x >= CAIS.x0 && x <= CAIS.x1 + 1 && z >= CAIS.y0 && z <= CAIS.y1;
  let avisoFronteira = 0;
  function tnAnda(x, z) {
    const ligacao = x > CAIS.x1 && x < 9615 && z >= CAIS.y0 && z <= CAIS.y1;   // fim do cais até a areia (antes era "água" e ninguém passava do cais)
    if (!naIlhaTN(x, z) && !noCais(x, z) && !ligacao) return false;
    if (!temPassaporte() && !noCais(x, z)) { const t = performance.now(); if (t > avisoFronteira) { avisoFronteira = t + 4000;
        avisar("👮⛔ Polícia de Fronteira: SEM PASSAPORTE VOCÊ NÃO PASSA DO CAIS! Tire o passaporte com o Policial Federal (na frente da Prefeitura) na Ilha Pixel.", 4500); } return false; }
    return !solidoTN(x, z);
  }
  const naTN = () => !sala && !barco && pos.x > W + 200;
  function chegouTN() {
    const veioDeBarco = barco; barco = false; sala = null; dirigindo = false; pos = veioDeBarco ? { x: CAIS.x0 + 1.5, y: 470 } : { x: 9600, y: 470 };   // desce do barco direto no cais (sem salto)
    alvo = null; destino = null; forcar = true;
    if (!modo3d && R3) ligar3D(true);
    lerObrasTN(); if (!temPassaporte() && logado()) lerNivel().then(() => { if (temPassaporte()) avisar("🛂 Passaporte conferido! Bem-vindo a TERRA NOVA.", 5000); }).catch(() => {});
    avisar(temPassaporte() ? `🏝️ Bem-vindo a TERRA NOVA! Escolha uma obra e entregue sua carga (🪵 ${tn.carga.madeira || 0} 🪨 ${tn.carga.pedra || 0}).`
      : "👮 Polícia de Fronteira: sem passaporte você fica no cais. Volte de barco e tire o passaporte com o Policial Federal (na frente da Prefeitura).", 7000);
  }
  // botões em Terra Nova: entregar na obra perto, placa e voltar
  function botoesTerraNova() {
    const aqui = naTN();
    let ob = null; if (aqui && temPassaporte()) for (const o of obrasTN) { const L = LOTES_TN[o.id]; if (L && Math.hypot(L[0] + L[2] / 2 - pos.x, L[1] + L[3] + 2 - pos.y) < 8) ob = o; }
    $("obra-tn").hidden = !ob; if (ob) { $("obra-tn").textContent = `🏗️ Entregar no ${ob.nome} (${Math.round(pctObra(ob) * 100)}%) · 🪵${tn.carga.madeira || 0} 🪨${tn.carga.pedra || 0}`; $("obra-tn").onclick = () => entregarObraTN(ob.id); }
    const cais = aqui && noCais(pos.x, pos.y) && !trav; $("voltar-tn").hidden = !cais; $("placa-tn").hidden = !aqui || !cais;
    if (aqui && !modo3d && R3) ligar3D(true);
  }
  $("voltar-tn").onclick = () => comecarTravessia(); $("placa-tn").onclick = () => abrirPlacaTN();
  // desenho 3D da ilha: relevo de triângulos (mesmo estilo low poly), árvores, pedras, cais, polícia e as obras
  function tnMundo3D(agora) {
    if (Math.abs(pos.x - TNI.cx) > 900) return; if (!arvoresTN) montarArvoresTN();
    const A = R3.aguaEm(), S = 4, x0 = TNI.cx - TNI.rx * 1.25, x1 = TNI.cx + TNI.rx * 1.25, z0 = TNI.cz - TNI.rz * 1.25, z1 = TNI.cz + TNI.rz * 1.25;
    const cor = (d, h) => d > 0.86 ? (h < A + 0.25 ? "#d8c084" : "#e6d29a") : d > 0.78 ? "#b8c870" : ((Math.floor(h * 10) % 2) ? "#5aa84a" : "#56a246");
    for (let x = x0; x < x1; x += S) for (let z = z0; z < z1; z += S) {
      const d00 = formaTN(x, z), d10 = formaTN(x + S, z), d01 = formaTN(x, z + S), d11 = formaTN(x + S, z + S);
      if (Math.min(d00, d10, d01, d11) > 1.05) continue;
      const p00 = [x, alturaTN(x, z), z], p10 = [x + S, alturaTN(x + S, z), z], p01 = [x, alturaTN(x, z + S), z + S], p11 = [x + S, alturaTN(x + S, z + S), z + S];
      const dm = (d00 + d10 + d01 + d11) / 4, c = cor(dm, (p00[1] + p11[1]) / 2);
      R3.tri(p00, p01, p10, c); R3.tri(p10, p01, p11, c); }
    R3.poca(TNI.cx, TNI.cz, TNI.rx * 1.08, "#ffffff", 22, A);                // espuminha em volta
    for (const t of arvoresTN) { if (t.pedra) R3.bola(t.x, alturaTN(t.x, t.z), t.z, 1.1 * t.s, 0.6, "#8a8a92", t.seed); else R3.arvore(t.x, t.z, t.s, t.seed); }   // as mesmas árvores de bolas da Ilha Pixel
    // trilhas de terra
    const C = R3.caixa, B = A + 1.0;
    C(9606, B - 0.02, 468.5, 9662, B + 0.04, 471.5, "#c8a878"); C(9662, B - 0.02, 452, 9666, B + 0.04, 506, "#c8a878"); C(9624, B - 0.02, 446, 9662, B + 0.04, 449, "#c8a878"); C(9666, B - 0.02, 470, 9712, B + 0.04, 473, "#c8a878");
    // cais de madeira, guarita da Polícia de Fronteira e cancela
    C(CAIS.x0, A + 0.5, CAIS.y0, CAIS.x1, A + 0.8, CAIS.y1, "#8a5a32"); for (let k = CAIS.x0; k < CAIS.x1; k += 1.4) C(k, A + 0.8, CAIS.y0, k + 0.12, A + 0.84, CAIS.y1, "#6a4426");
    for (let k = CAIS.x0; k <= CAIS.x1; k += 5) for (const zz of [CAIS.y0, CAIS.y1 - 0.6]) C(k, A - 1, zz, k + 0.6, A + 1.6, zz + 0.6, "#5a3a1e");
    C(9606.5, B, 476.5, 9611, B + 3.6, 481, "#2a3a6a"); C(9606.2, B + 3.6, 476.2, 9611.3, B + 4.1, 481.3, "#f0c030"); C(9606.4, B + 1.4, 476.4, 9611.1, B + 2.6, 476.5, "#9ad0f0");
    const cancelaAberta = temPassaporte(), t = agora / 1000;
    C(9606.2, B, 474.6, 9606.8, B + 1.4, 475.2, "#d02a30");
    if (cancelaAberta) C(9606.3, B + 1.2, 466.2, 9606.7, B + 1.5, 474.8, "#f4f4f4"); else C(9606.3, B + 1.1, 466, 9606.7, B + 1.4, 474.8, "#d02a30");
    const pol = boneco3D("policia_fronteira", 9608.8, 475.2, { v: [1, 2, 0], fa: "policial", ac: "", ang: Math.PI / 2, ps: 0, an: false }, false);
    rotulos3D(pol, "Polícia de Fronteira", "", "🛂", false, agora);
    const q0 = R3.proj(9608.8, B + 6, 479); if (q0) { ctx.font = "bold 11px ui-monospace, monospace"; ctx.textAlign = "center"; ctx.fillStyle = "#000c"; ctx.fillRect(q0.x - 70, q0.y - 12, 140, 16); ctx.fillStyle = "#ffd23a"; ctx.fillText("🛂 FRONTEIRA · TERRA NOVA", q0.x, q0.y); }
    // as obras (mesmo desenho de antes, agora no chão da ilha)
    for (const o of obrasTN) { const L = LOTES_TN[o.id]; if (!L) continue; const [x, z, w, d] = L, p = pctObra(o), xe = x + w, ze = z + d, cx = x + w / 2, cz = z + d / 2;
      const Cb = (a, y0, b, c, y1, e, cor2) => C(a, B + y0, b, c, B + y1, e, cor2);
      Cb(x, -0.05, z, xe, 0.06, ze, "#9a7a50");
      const H = { porto: 1.2, armazem: 6, farol: 18, capela: 7, prefeitura: 8 }[o.id] * Math.max(0.12, p);
      if (p <= 0) { Cb(cx - 0.15, 0, ze - 1, cx + 0.15, 2.2, ze - 0.8, "#6a4426"); Cb(cx - 1.6, 1.4, ze - 1.05, cx + 1.6, 2.4, ze - 0.75, "#e8d8a8"); }
      else if (o.id === "porto") { Cb(x, 0, z, xe, 0.4 + H * 0.3, ze, "#8a5a32"); for (let k = x; k < xe; k += 2) Cb(k, 0.4, z, k + 0.15, 0.8, ze, "#6a4426");
        if (p >= 1) { Cb(xe - 3, 0, z + 2, xe - 2.4, 9, z + 2.6, "#5a5a62"); Cb(xe - 9, 8.6, z + 2, xe - 2.4, 9.2, z + 2.6, "#d0a020"); } }
      else if (o.id === "farol") { for (let k = 0; k < Math.ceil(H / 2); k++) R3.cil(cx, cz, B + k * 2, B + Math.min(H, k * 2 + 2), 3.4 - k * 0.12, 12, k % 2 ? "#d02a30" : "#f4f4f4");
        if (p >= 1) { R3.cil(cx, cz, B + 18, B + 20, 2.2, 10, "#30303a"); R3.luzCaixa(cx - 1.4, B + 18.2, cz - 1.4, cx + 1.4, B + 19.8, cz + 1.4, "#fff2a0", 160 + Math.sin(t * 4) * 60); }
        else for (const [a, b] of [[-4, -4], [3.6, -4], [-4, 3.6], [3.6, 3.6]]) Cb(cx + a, 0, cz + b, cx + a + 0.4, H + 1.5, cz + b + 0.4, "#c8a060"); }
      else { const corP = { armazem: "#a0522d", capela: "#f4f0e4", prefeitura: "#e8dcc0" }[o.id];
        Cb(x + 1, 0, z + 1, xe - 1, H, ze - 1, corP);
        if (o.id === "prefeitura") for (let k = x + 3; k < xe - 2; k += 4) Cb(k, 0, ze - 1.6, k + 1, H, ze - 0.6, "#f8f4ea");
        if (p >= 1) { const tel = { armazem: "#6a3a1a", capela: "#8a3a2a", prefeitura: "#2a5aa8" }[o.id];
          for (let k = 0; k < 4; k++) Cb(x + 0.5 + k * 1.2, H + k * 0.9, z + 0.5, xe - 0.5 - k * 1.2, H + (k + 1) * 0.9, ze - 0.5, tel);
          if (o.id === "capela") { Cb(cx - 1.5, H, ze - 4, cx + 1.5, H + 8, ze - 1, "#f4f0e4"); Cb(cx - 0.2, H + 8, ze - 2.7, cx + 0.2, H + 11, ze - 2.3, "#ffd23a"); Cb(cx - 1, H + 9.6, ze - 2.7, cx + 1, H + 10, ze - 2.3, "#ffd23a"); }
          Cb(cx - 1.2, 0, ze - 1.05, cx + 1.2, 2.8, ze - 0.95, "#5a3a1e"); }
        else { for (const xx of [x + 0.6, xe - 1, cx]) Cb(xx, 0, ze - 0.9, xx + 0.3, H + 1.5, ze - 0.6, "#c8a060");
          Cb(x + 0.6, H * 0.5, ze - 0.9, xe - 0.7, H * 0.5 + 0.25, ze - 0.5, "#c8a060"); Cb(x + 0.6, H + 1.2, ze - 0.9, xe - 0.7, H + 1.45, ze - 0.5, "#c8a060"); } }
      const q = R3.proj(cx, B + (o.id === "farol" ? Math.max(6, H + 4) : H + 6), cz); if (q) { ctx.font = "bold 12px ui-monospace, monospace"; ctx.textAlign = "center"; const tx = `${o.emoji} ${o.nome} · ${Math.round(p * 100)}%`;
        ctx.fillStyle = "#000c"; ctx.fillRect(q.x - tx.length * 3.6, q.y - 13, tx.length * 7.2, 18); ctx.fillStyle = p >= 1 ? "#8aff8a" : "#ffd23a"; ctx.fillText(tx, q.x, q.y); } }
  }
  // ---------- desenho da sala ----------
  function desenharSala(agora) {
    const d = sala.def;
    const G = Math.max(4, Math.floor(Math.min(tela.width / (d.w + 4), (tela.height - 230) / (d.h + 4))));
    const ox = Math.round((tela.width - d.w * G) / 2), oy = Math.round(Math.max(56, 56 + (tela.height - 290 - d.h * G) / 2));
    salaView = { G, ox, oy };
    const R = (x, y, w, h, cor) => { ctx.fillStyle = cor; ctx.fillRect(ox + x * G, oy + y * G, w * G, h * G); };
    ctx.fillStyle = "#0b0d1c"; ctx.fillRect(0, 0, tela.width, tela.height);
    for (let y = d.parede; y < d.h; y += 2) for (let x = 0; x < d.w; x += 2) R(x, y, 2, 2, d.chao[((x + y) / 2) % 2]);
    R(0, 0, d.w, d.parede, d.cor); R(0, d.parede - 1, d.w, 1, d.faixa);
    R(d.w / 2 - 4, d.h - 1, 8, 1.4, "#3a2a1e");                                       // porta
    ctx.strokeStyle = "#ffcd50"; ctx.lineWidth = 2; ctx.strokeRect(ox - 1, oy - 1, d.w * G + 2, d.h * G + 2);
    for (const m of d.moveis) R(m.x, m.y, m.w, m.h, m.c);
    (d.velas || []).forEach(([x, y], k) => { R(x - 0.4, y - 1.6, 0.9, 1.6, "#f8f4e8");
      if (velasAcesas[sala.id + k] > agora) R(x - 0.3, y - 2.5 - Math.abs(Math.sin(agora / 120 + k)) * 0.3, 0.6, 0.9, k % 2 ? "#ffb030" : "#ffe060"); });
    ctx.textAlign = "center"; ctx.textBaseline = "alphabetic";
    for (const t of d.deco || []) {
      if (t.e) { ctx.font = `${Math.round(t.tam * G)}px sans-serif`; ctx.fillText(t.e, ox + t.x * G, oy + t.y * G); }
      else { ctx.font = `bold ${Math.round(t.tam * G)}px monospace`; ctx.fillStyle = t.c; ctx.fillText(t.txt, ox + t.x * G, oy + t.y * G); }
    }
    if (d.placa) { const top = (shopTop || []).slice(0, 3).map(x => ((porInsta[(x.insta || "").toLowerCase()] || {}).nome || x.insta).toUpperCase());
      const [px, py] = d.placa; R(px - 17, py - 3, 34, 6.5, "#6e4a2a"); R(px - 16.5, py - 2.5, 33, 5.5, "#f0d898");
      ctx.fillStyle = "#4a2a10"; ctx.font = `bold ${Math.round(1.25 * G)}px monospace`; ctx.textAlign = "center";
      ctx.fillText("CONSTRUÍDO PELOS MORADORES", ox + px * G, oy + (py - 0.6) * G);
      ctx.fillText(top.length ? top.join(" · ") : "A ILHA INTEIRA", ox + px * G, oy + (py + 1.6) * G); }
    if (d.lousa) { const pr = professorNaSala(); ctx.fillStyle = "#eef0e8";
      ctx.font = `bold ${Math.round(2.2 * G)}px monospace`; ctx.fillText(pr ? MATERIAS[pr.m] || "AULA" : "BEM-VINDOS!", ox + 30 * G, oy + 5.5 * G);
      ctx.font = `${Math.round(1.6 * G)}px monospace`; ctx.fillText(pr ? "Prof. " + pr.nome : "a aula começa já já", ox + 30 * G, oy + 8.5 * G); }
    if (sala.id === "eventos") { lerPalco(); palco2D(R, agora); }
    if (sala.id === "estadio") estadio2D(R, G, ox, oy, agora);
    if (sala.id === "terranova") terranova2D(R, G, ox, oy, agora);
    ctx.font = `bold ${Math.round(1.5 * G)}px monospace`; ctx.fillStyle = "#ffcd50"; ctx.fillText("SAÍDA", ox + d.w / 2 * G, oy + (d.h + 1.9) * G);
    // personagens (de cima para baixo)
    const c = Math.max(2, Math.round(G * 0.6)), lista = [];
    for (const o of outros.values()) { const nm = nomesOn[o.id]; if (!nm || o.sa !== sala.id) continue; lista.push({ y: o.ry, o, nm }); }
    lista.push({ y: pos.y, eu: true });
    lista.sort((a, b) => a.y - b.y);
    for (const it of lista) {
      if (it.eu) {
        const pula = atividade && (atividade.e === "🥋" || atividade.e === "🏋️") && agora < atividade.ate ? Math.abs(Math.sin(agora / 110)) * G : 0;
        const sx = Math.round(ox + pos.x * G), sy = Math.round(oy + pos.y * G - pula), tt = minhaTattoo();
        if (!sentado) { ctx.fillStyle = "#0005"; ctx.fillRect(sx - 2 * c, sy - c * 0.3 + pula, 4 * c, c * 0.6); }
        boneco(sx, sy, c, { v: vTime(vis, pelada ? pelada.time : ""), ol: olhando, b: !!sentado, ps: passo, an: !!(dir.x || dir.y), tt, ac: meuAcessorio(), fa: minhaFarda() });
        const topo = sy - 9 * c, ic = trab ? trab.info.emoji : atividade && agora < atividade.ate ? atividade.e : meuEmo && agora - meuEmo.t < 3500 ? meuEmo.e : "";
        if (ic) { ctx.font = `${Math.max(16, G * 3.5)}px sans-serif`; ctx.textAlign = "center"; ctx.fillText(ic, sx, topo - 26 - (cargo ? 18 : 0) - Math.abs(Math.sin(agora / 250)) * G * 1.5); }
        if (atividade && atividade.e === "🎤" && agora < atividade.ate) notas(sx, topo, agora, G);
        etiqueta(sx, topo - 4, nome + (tt ? " " + tt : "")); if (cargo) etiqueta(sx, topo - 22, cargo);
      } else {
        const o = it.o, sx = Math.round(ox + o.rx * G), sy = Math.round(oy + o.ry * G);
        if (!o.st) { ctx.fillStyle = "#0005"; ctx.fillRect(sx - 2 * c, sy - c * 0.3, 4 * c, c * 0.6); }
        boneco(sx, sy, c, { v: vTime(o.v, timeDe(o)), ol: o.ol, b: !!o.st, ps: o.passo, an: o.passo > 0, tt: o.tt, ac: o.ac, fa: o.fa });
        const topo = sy - 9 * c, ic = o.emo && agora < o.emoAte ? o.emo : o.t;
        if (ic) { ctx.font = `${Math.max(16, G * 3.5)}px sans-serif`; ctx.textAlign = "center"; ctx.fillText(ic, sx, topo - 26 - (it.nm.cargo ? 18 : 0) - Math.abs(Math.sin(agora / 250)) * G * 1.5); }
        if (o.t === "🎤") notas(sx, topo, agora, G);
        etiqueta(sx, topo - 4, it.nm.nome + (o.tt ? " " + o.tt : "") + (o.nv ? " ⭐" + o.nv : "")); if (it.nm.cargo) etiqueta(sx, topo - 22, it.nm.cargo);
      }
    }
    if (sala.id === "estadio") narracaoHUD(Math.min(tela.height - 300, oy + (d.h + 3) * G));
  }
  function notas(sx, topo, agora, G) {
    ctx.font = `${Math.max(14, G * 2.6)}px sans-serif`; ctx.textAlign = "center";
    for (let k = 0; k < 3; k++) { const t = ((agora / 1000) + k * 0.5) % 1.5;
      ctx.globalAlpha = Math.max(0, 1 - t / 1.5); ctx.fillText(k % 2 ? "🎶" : "🎵", sx + (k - 1) * G * 4, topo - 40 - t * G * 6); }
    ctx.globalAlpha = 1;
  }

  // =====================================================================
  // ---------- OBRA COLETIVA (Shopping): a ilha inteira junta tijolos ----------
  // =====================================================================
  const qsDemo = new URLSearchParams(location.search);
  let shopTop = null;                                    // quem construiu o Shopping (placa)
  const OBRA_LUGAR = { shopping: "Obra do Shopping", estadio: "Obra do Estádio" }, ESTADIO_PRONTO = true;   // o estádio ficou pronto em 04/12/2026
  async function lerObra() {
    if (sb && !(modoDemo() && qsDemo.get("obra"))) { const r = await sb.rpc("obra_agora"); if (!r.error && r.data) { obraAt = r.data;
      if (obraAt.id === "shopping") shopTop = obraAt.top;
      else if (!shopTop) { const q = await sb.rpc("obra_info", { p_id: "shopping" }); if (!q.error && q.data) shopTop = q.data.top || []; }
      return; } }
    if (modoDemo()) { const dd = JSON.parse(localStorage.getItem("ilha_obra_demo2") || "null") || { t: +(qsDemo.get("obra") || 0), meus: 0 };
      obraAt = { id: "estadio", nome: "Estádio do Avaí", emoji: "🏟️", meta: 1000, tijolos: Math.min(1000, dd.t), pronta: dd.t >= 1000,
        top: dd.meus ? [{ insta: "@demo", tijolos: dd.meus }] : [] }; }
  }
  const salvarObraDemo = (soma) => { const dd = JSON.parse(localStorage.getItem("ilha_obra_demo2") || "null") || { t: obraAt ? obraAt.tijolos : 0, meus: 0 };
    dd.t = Math.min(1000, dd.t + soma); dd.meus += soma; localStorage.setItem("ilha_obra_demo2", JSON.stringify(dd)); };
  lerObra(); setInterval(lerObra, 60000);
  const obraPct = () => obraAt ? Math.floor(100 * obraAt.tijolos / obraAt.meta) : 0;
  const obraAberta = () => !!(obraAt && !obraAt.pronta);
  const obreiro = () => /constru|engenheir|eletric|solda/.test(sem(profissao || ""));
  function naObra() { if (sala || barco || pesca || fute) return false;
    const lo = obraAt && !(obraAt.id === "estadio" && ESTADIO_PRONTO) && OBRA_LUGAR[obraAt.id];
    const ls = lugares.filter(l => l.nome === "Canteiro de Obras" || l.nome === lo); return ls.length && dentroMundo(ls); }
  async function abrirObra() {
    refazerJanela = abrirObra; if (!obraAt) await lerObra();
    if (!obraAt) { j2("🧱 Obra coletiva", ""); $("j2-lista").replaceChildren(linha("A obra coletiva abre em breve!", [])); return; }
    const p = obraPct();
    j2(`${obraAt.emoji} ${obraAt.nome}`, "A ilha inteira constrói junta! Cada minuto ajudando = 1 tijolo (construção, engenharia, eletricista e soldador: 2 tijolos e salário inteiro; os outros moradores: meio salário). Doação: 1 🪙 = 1 tijolo.");
    const ul = $("j2-lista"); ul.replaceChildren();
    const lb = linha(obraAt.pronta ? "🎉 PRONTO! A ilha construiu junta!" : `${p}% · ${obraAt.tijolos}/${obraAt.meta} tijolos`, []);
    const barra = document.createElement("div"), cheio = document.createElement("div");
    barra.style.cssText = "flex:1;height:14px;border:2px solid #ffcd50;background:#0b0d1c;min-width:90px";
    cheio.style.cssText = `height:100%;width:${Math.min(100, p)}%;background:linear-gradient(90deg,#f0a030,#ffcd50)`;
    barra.append(cheio); lb.prepend(barra); ul.append(lb);
    if (!obraAt.pronta) {
      if (!logado() && !modoDemo()) ul.append(linha("Entre com o seu @ para ajudar na obra", [["🔗 Entrar", () => { $("janela2").hidden = true; $("meu").onclick(); }]]));
      else if (!(vinc && vinc.status === "aprovado") && !modoDemo()) ul.append(linha("Ative o seu boneco para ajudar na obra", [["🔗 Ativar", () => { $("janela2").hidden = true; $("meu").onclick(); }]]));
      else {
        ul.append(linha(`🧱 Carregar tijolos por 1 minuto (${obreiro() ? 2 : 1} tijolo${obreiro() ? "s" : ""})`, [["Ajudar", ajudarObra]]));
        ul.append(linha("💰 Doar moedas para a obra", [10, 50, 100].map(q => [`${q} 🪙`, () => doarObra(q)])));
      }
    }
    ul.append(linha("🏅 Quem mais ajudou:", []));
    const nomeDe = i => (porInsta[(i || "").toLowerCase()] || {}).nome || i;
    if (!(obraAt.top || []).length) ul.append(linha("   ninguém ainda: seja o primeiro tijolo!", []));
    (obraAt.top || []).forEach((x, k) => ul.append(linha(`${["🥇", "🥈", "🥉", "4º", "5º"][k]} ${nomeDe(x.insta)} · ${x.tijolos} tijolos`, [])));
  }
  async function ajudarObra() {
    $("janela2").hidden = true;
    if (logado()) { const { error } = await sb.rpc("comecar_trabalho"); if (error) return avisar("⚠️ " + erroTrab(error)); }
    const base = (meuTrabalho() || { salario: 8 }).salario, sal = obreiro() ? base : base / 2;
    trab = { t0: performance.now(), obra: true, info: { emoji: "🧱", acao: "carregando tijolos na obra", salario: sal, profNome: "ajudante de obra" } }; alvo = null;
    avisar(`🧱 Bora construir! Em 1 minuto: +${obreiro() ? 2 : 1} tijolo${obreiro() ? "s" : ""} na obra e +${fmt(sal)} 🪙. Fique parado aqui.`, 4500);
  }
  async function doarObra(q) {
    if (!confirm(`Doar ${q} 🪙 para a obra do ${obraAt ? obraAt.nome : "Shopping"}?`)) return;
    let soma = q;
    if (logado()) { const { data, error } = await sb.rpc("doar_obra", { p_qtd: q }); if (error) throw new Error(erroImersao(error));
      soma = data.tijolos - (obraAt ? obraAt.tijolos : 0); moedas = Number(data.moedas); obraAt = { ...obraAt, tijolos: data.tijolos, pronta: data.pronta }; }
    else { if (moedas < q) throw new Error("SEM_MOEDAS"); soma = Math.min(q, obraAt.meta - obraAt.tijolos); moedas -= soma; localStorage.setItem("ilha_moedas_demo", moedas); salvarObraDemo(soma); }
    if (conectado) canal.send({ type: "broadcast", event: "obra", payload: {} });
    hud(); avisar(obraAt && obraAt.pronta ? "🎉 Sua doação TERMINOU a obra! A ilha agradece! " + obraAt.emoji : `💰 Obrigado! +${soma} tijolos na obra 🧱`, 4500);
    await abrirObra();
  }
  let pagandoObra = false;
  async function pagarObra() {
    if (pagandoObra || !trab) return; pagandoObra = true;
    try {
      const antes = moedas, t = obreiro() ? 2 : 1;
      if (logado()) { const { data, error } = await sb.rpc("ajudar_obra");
        if (error) { trab = null; return avisar("⚠️ " + erroImersao(error), 4500); }
        moedas = Number(data.moedas); obraAt = { ...(obraAt || {}), tijolos: data.tijolos, meta: data.meta, pronta: data.pronta }; }
      else { const v = vitAgora(), meia = v && (v.fome === 0 || v.sede === 0);
        moedas = Math.round((moedas + trab.info.salario / (meia ? 2 : 1)) * 100) / 100; localStorage.setItem("ilha_moedas_demo", moedas); salvarObraDemo(t); await lerObra(); }
      if (conectado) canal.send({ type: "broadcast", event: "obra", payload: {} });
      hud();
      if (obraAt && obraAt.pronta) { trab = null; return avisar(`🎉🎉 A OBRA FICOU PRONTA! O ${obraAt.nome} foi construído pela ilha inteira! ${obraAt.emoji}`, 8000); }
      if (trab) { trab.t0 = performance.now();
        avisar(`🧱 +${t} tijolo${t > 1 ? "s" : ""} na obra (${obraPct()}%) · +${fmt(moedas - antes)} 🪙. Continue parado para o próximo minuto!`, 4500); }
    } finally { pagandoObra = false; }
  }
  // a obra subindo no terreno (fundação → pilares → paredes → shopping pronto)
  function desenharObra(agora) {
    // Shopping (pronto desde 03/12)
    const ob = lugares.find(l => l.nome === "Obra do Shopping");
    if (ob) { const x0 = ob.x0 + 6, x1 = ob.x1 - 6, chaoY = ob.y1 - 10, w = x1 - x0, sx = (x0 - camX) * F, sy = (chaoY - camY) * F;
      if (!(sx > tela.width + 20 || sx + w * F < -20 || sy < -20 || sy - 30 * F > tela.height + 20)) {
        const R = (a, b, ww, hh, cor) => { ctx.fillStyle = cor; ctx.fillRect(sx + a * F, sy - b * F - hh * F, ww * F, hh * F); };
        R(-1, 0, w + 2, 24, "#e8e4f0"); R(-1, 22, w + 2, 3, "#8a4ac8");
        for (let b = 3; b < 20; b += 5) R(1, b, w - 2, 3, "#7ac0f0");
        for (let a = 4; a < w - 2; a += 6) R(a, 3, 0.6, 17, "#e8e4f0");
        R(w / 2 - 3, 0, 6, 4, "#3a3050"); R(w / 2 - 0.2, 0, 0.4, 4, "#7ac0f0");
        ["#e04848", "#f0c840", "#48b060", "#4880e0"].forEach((cor, k) => R(2 + k * (w - 4) / 4, 25, 1.5, 2, cor));
        ctx.font = `bold ${Math.max(9, F * 2.6)}px monospace`; ctx.textAlign = "center"; ctx.fillStyle = "#fff";
        ctx.fillText("SHOPPING", sx + w / 2 * F, sy - 22.3 * F); } }
    // Estádio do Avaí (obra da Prefeitura)
    const oe = lugares.find(l => l.nome === "Obra do Estádio"); if (!oe) return;
    const p = obraAt && obraAt.id === "estadio" ? obraPct() : 0, pronto = ESTADIO_PRONTO || (obraAt && obraAt.id === "estadio" && obraAt.pronta);
    const x0 = oe.x0 + 3, x1 = oe.x1 - 3, w = x1 - x0, chaoY = oe.y1 - 6, sx = (x0 - camX) * F, sy = (chaoY - camY) * F;
    if (sx > tela.width + 20 || sx + w * F < -20 || sy < -20 || sy - 40 * F > tela.height + 20) return;
    const R = (a, b, ww, hh, cor) => { ctx.fillStyle = cor; ctx.fillRect(sx + a * F, sy - b * F - hh * F, ww * F, hh * F); };
    const hs = pronto ? 1 : Math.max(0, Math.min(1, (p - 20) / 50));
    if (hs > 0) for (let k = 0; k < 5; k++) { if (hs * 5 <= k) break; const c = pronto || p >= 75 ? (k % 2 ? "#f4f4f4" : "#2a64d0") : "#b8b8c0";
      R(k * 1.6, k * 2, 6, 2, c); R(w - 6 - k * 1.6, k * 2, 6, 2, c); }
    R(9, 0, w - 18, 1.2, p >= 15 || pronto ? "#58b048" : "#9a7a4a");
    if (pronto || p >= 80) for (const a of [0, w - 1]) { const hh = pronto ? 20 : Math.min(20, (p - 80) / 15 * 20); R(a, 0, 0.8, hh, "#9a9aa4"); R(a - 1, hh, 2.8, 1.6, "#fff6c0"); }
    if (!pronto) {
      for (let a = -1; a < w + 1; a += 2) R(a, 0, 2, 2.4, (a / 2 | 0) % 2 ? "#f4f4f4" : "#2a64d0");     // tapume
      R(w - 5, 0, 0.8, 28, "#f0c030"); R(4, 27, w - 6, 0.7, "#f0c030"); R(w - 1, 25, 3, 2, "#606068");         // guindaste
      const gx = 10 + Math.sin(agora / 2500) * 6; R(gx, 14 + Math.sin(agora / 1300) * 4, 0.15, 13 - Math.sin(agora / 1300) * 4, "#303038"); R(gx - 1, 13 + Math.sin(agora / 1300) * 4, 2.2, 1.2, "#c84a30");
    } else { ctx.font = `bold ${Math.max(9, F * 2.6)}px monospace`; ctx.textAlign = "center"; ctx.fillStyle = "#fff"; ctx.fillText("AVAÍ", sx + w / 2 * F, sy - 12 * F); }
    etiqueta(sx + w / 2 * F, sy - 30 * F, pronto ? "🏟️ ESTÁDIO DO AVAÍ" : `🏟️ ${p}% · obra da Prefeitura`);
  }

  // =====================================================================
  // ---------- FUTEVÔLEI na praia: manter a bola no ar ----------
  // =====================================================================
  const REDE = { x0: 225, x1: 236, y: 220 };
  let recordeFute = +(localStorage.getItem("ilha_fute_rec") || 0);
  function naRede() { if (sala || barco || pesca || fute || trab) return false; return Math.hypot((REDE.x0 + REDE.x1) / 2 - pos.x, REDE.y + 8 - pos.y) < 13; }
  function desenharRede() {
    const sx0 = (REDE.x0 - camX) * F, sx1 = (REDE.x1 - camX) * F, sy = (REDE.y - camY) * F;
    if (sx1 < -20 || sx0 > tela.width + 20 || sy < -40 || sy > tela.height + 40) return;
    ctx.fillStyle = "#6e4a2a"; ctx.fillRect(sx0, sy - 6 * F, F * 0.6, 6 * F); ctx.fillRect(sx1, sy - 6 * F, F * 0.6, 6 * F);
    ctx.fillStyle = "#f4f4f4"; ctx.fillRect(sx0, sy - 6 * F, sx1 - sx0 + F * 0.6, F * 0.5);
    ctx.fillStyle = "#ffffff55"; for (let y = 0; y < 3; y++) ctx.fillRect(sx0, sy - (5.2 - y) * F, sx1 - sx0, F * 0.2);
    ctx.font = `${Math.max(12, F * 2.6)}px sans-serif`; ctx.textAlign = "center"; ctx.fillText("🏐", sx1 + 2.5 * F, sy);
  }
  async function comecarFute() {
    fute = { pts: 0, g: 1.0, bx: 0.5, by: 0.05, vy: 0, vx: 0.08, px: 0.5, fim: false, msg: "Toque na tela quando a bola chegar na faixa!", msgAte: performance.now() + 2500, oficial: false };
    alvo = null; trab = null;
    if (logado()) { const { error } = await sb.rpc("comecar_futevolei"); fute.oficial = !error; if (error) avisar("⚠️ " + erroImersao(error) + " (vale como treino)", 4000); }
  }
  async function acabarFute() {
    const f = fute; f.fim = true; f.fimEm = performance.now();
    if (f.pts > recordeFute) { recordeFute = f.pts; localStorage.setItem("ilha_fute_rec", recordeFute); }
    f.msg = `Fim! ${f.pts} toque${f.pts === 1 ? "" : "s"} · seu recorde: ${recordeFute}`;
    if (f.oficial) { const { data, error } = await sb.rpc("fim_futevolei", { p_pontos: f.pts });
      if (!error && data) f.msg = `Fim! ${data.pontos} toques · recorde da semana: ${data.recorde} 🏆`; }
  }
  function toqueFute() {
    const f = fute; if (!f) return;
    if (f.fim) { if (performance.now() - f.fimEm > 900) comecarFute(); return; }
    if (f.by > 0.42 && f.by < 0.8 && f.vy > 0) {
      f.vy = -Math.sqrt(2 * f.g * (f.by - 0.08)); f.vx = (Math.random() - 0.5) * 0.5; f.pts++; f.g = Math.min(6, f.g * 1.04);
      f.msg = ["BOA!", "Isso!", "Show!", "Que toque!", "🔥"][Math.random() * 5 | 0]; f.msgAte = performance.now() + 600;
    } else if (f.vy < 0 || f.by <= 0.42) { f.msg = "Calma... espere a bola descer!"; f.msgAte = performance.now() + 700; }
  }
  function desenharFute(dt, agora) {
    const f = fute, Wt = tela.width, Ht = tela.height;
    if (!f.fim) { f.vy += f.g * dt; f.by += f.vy * dt; f.bx += f.vx * dt;
      if (f.bx < 0.12 || f.bx > 0.88) { f.vx = -f.vx; f.bx = Math.max(0.12, Math.min(0.88, f.bx)); }
      if (f.by > 0.9) acabarFute();
      if (modoDemo() && qsDemo.get("autofute") && f.vy > 0 && f.by > 0.62) toqueFute(); }   // só para gravar vídeo no PC
    f.px += (f.bx - f.px) * Math.min(1, dt * 6);
    const g1 = ctx.createLinearGradient(0, 0, 0, Ht); g1.addColorStop(0, "#5ab4f0"); g1.addColorStop(0.55, "#bfe6ff"); g1.addColorStop(0.56, "#2a7ab8"); g1.addColorStop(0.62, "#2a7ab8"); g1.addColorStop(0.63, "#f0dca0"); g1.addColorStop(1, "#e4cc88");
    ctx.fillStyle = g1; ctx.fillRect(0, 0, Wt, Ht);
    ctx.fillStyle = "#ffffff"; ctx.fillRect(0, Ht * 0.45, Wt, 3); ctx.fillStyle = "#6e4a2a"; ctx.fillRect(Wt * 0.05, Ht * 0.45, 6, Ht * 0.25); ctx.fillRect(Wt * 0.95 - 6, Ht * 0.45, 6, Ht * 0.25);
    ctx.fillStyle = "#ffcd5033"; ctx.fillRect(0, Ht * 0.42, Wt, Ht * 0.38);                      // faixa do toque
    ctx.strokeStyle = "#ffcd50aa"; ctx.setLineDash([8, 6]); ctx.strokeRect(-2, Ht * 0.42, Wt + 4, Ht * 0.38); ctx.setLineDash([]);
    const c = Math.max(6, Math.round(Math.min(Wt, Ht) / 45));
    boneco(f.px * Wt, Ht * 0.86, c, { v: vis, ol: f.bx > f.px ? 1 : -1, b: false, ps: (agora / 120) | 0, an: Math.abs(f.bx - f.px) > 0.02, tt: minhaTattoo() });
    ctx.font = `${Math.round(c * 4)}px sans-serif`; ctx.textAlign = "center"; ctx.fillText("🏐", f.bx * Wt, f.by * Ht);
    ctx.fillStyle = "#14182ee6"; ctx.fillRect(Wt / 2 - 120, 56, 240, 54); ctx.strokeStyle = "#ffcd50"; ctx.lineWidth = 2; ctx.strokeRect(Wt / 2 - 120, 56, 240, 54);
    ctx.fillStyle = "#ffcd50"; ctx.font = "bold 22px monospace"; ctx.fillText(`🏐 ${f.pts}`, Wt / 2, 82);
    ctx.fillStyle = "#eef0ff"; ctx.font = "12px monospace"; ctx.fillText(`recorde: ${recordeFute}`, Wt / 2, 100);
    if (f.fim || agora < f.msgAte) { ctx.font = "bold 16px monospace"; const w = ctx.measureText(f.msg).width + 20;
      ctx.fillStyle = "#14182ef0"; ctx.fillRect(Wt / 2 - w / 2, Ht * 0.3 - 22, w, 32); ctx.fillStyle = "#eef0ff"; ctx.fillText(f.msg, Wt / 2, Ht * 0.3);
      if (f.fim) { ctx.font = "12px monospace"; ctx.fillStyle = "#ffcd50"; ctx.fillText("toque para jogar de novo", Wt / 2, Ht * 0.3 + 26); } }
  }

  // =====================================================================
  // ---------- 🏄 SURF DA ILHA (09/12/2026, ideia do prefeito Leandro): pule entre as colunas de peixes ----------
  // Na Praia dos Surfistas (SURF). Toque = o surfista pula a onda. Cada coluna passada = 1 ponto. Recorde da semana (surf.sql).
  // =====================================================================
  const SURF = { x: 230, y: 420 };
  let recordeSurf = +(localStorage.getItem("ilha_surf_rec") || 0);
  function naSurf() { if (sala || barco || pesca || fute || trab || surf) return false; return Math.hypot(SURF.x - pos.x, SURF.y - pos.y) < 12; }
  async function comecarSurf() {
    surf = { y: 0.45, vy: 0, cols: [], pts: 0, vel: 0.42, prox: 0.9, rodou: 0, comecou: false, fim: false, msg: "Toque para pular! Passe entre os peixes 🐟", msgAte: performance.now() + 2500, oficial: false };
    alvo = null; trab = null;
    if (logado()) { const { error } = await sb.rpc("comecar_surf"); surf.oficial = !error; if (error) avisar("⚠️ " + erroImersao(error) + " (vale como treino)", 4000); }
  }
  async function acabarSurf(porque) {
    const s = surf; if (s.fim) return; s.fim = true; s.fimEm = performance.now();
    if (s.pts > recordeSurf) { recordeSurf = s.pts; localStorage.setItem("ilha_surf_rec", recordeSurf); }
    s.msg = `${porque} ${s.pts} ponto${s.pts === 1 ? "" : "s"} · seu recorde: ${recordeSurf}`;
    if (s.pts >= 3) ganharXP("surf");
    if (s.oficial) { const { data, error } = await sb.rpc("fim_surf", { p_pontos: s.pts });
      if (!error && data) { s.msg = `${porque} ${data.pontos} pontos · recorde da semana: ${data.recorde} 🏆` + (data.ganho > 0 ? ` · +${fmt(data.ganho)} 🪙` : data.hoje >= 20 ? " · limite de 20 🪙 hoje" : "");
        if (data.ganho > 0) { moedas = Number(data.moedas); hud(); } } }
  }
  function toqueSurf() {
    const s = surf; if (!s) return;
    if (s.fim) { if (performance.now() - s.fimEm > 900) comecarSurf(); return; }
    s.comecou = true; s.vy = -0.62;
  }
  const PEIXES_SURF = [["🐟", "🐠", "🐡"], ["🐠", "🐟"], ["🪼", "🪼"], ["🐡", "🐟", "🐠"], ["🦈"]];
  function desenharSurf(dt, agora) {
    const s = surf, Wt = tela.width, Ht = tela.height, U = Ht, larg = Wt / U, sx = Math.min(0.32 * larg, 0.5), R = 0.035, cw = 0.11, MAR = 0.86;
    dt = Math.min(dt, 0.05);
    if (!s.fim && s.comecou) {
      s.vy += 1.7 * dt; s.y += s.vy * dt; s.rodou += dt; s.vel = Math.min(0.75, 0.42 + s.rodou * 0.006);
      s.prox -= s.vel * dt;
      if (s.prox <= 0) { const gap = Math.max(0.24, 0.34 - s.pts * 0.004); s.cols.push({ x: larg + 0.05, gc: 0.22 + Math.random() * (MAR - 0.44), gap, tipo: Math.random() * PEIXES_SURF.length | 0, passou: false }); s.prox = 0.62 + Math.random() * 0.12; }
      for (const c of s.cols) { c.x -= s.vel * dt;
        if (!c.passou && c.x + cw < sx - R) { c.passou = true; s.pts++; if (s.pts % 5 === 0) { s.msg = ["Que onda!", "Tubo perfeito! 🌊", "Aloha! 🤙", "Irado!", "🔥"][Math.random() * 5 | 0]; s.msgAte = agora + 700; } }
        if (sx + R > c.x && sx - R < c.x + cw && (s.y - R < c.gc - c.gap / 2 || s.y + R * 0.6 > c.gc + c.gap / 2)) acabarSurf("🐟 Bateu nos peixes!"); }
      s.cols = s.cols.filter(c => c.x > -0.2);
      if (s.y > MAR + 0.02) acabarSurf("🌊 Caiu da prancha!");
      if (s.y < 0.02) { s.y = 0.02; s.vy = 0; }
      if (modoDemo() && qsDemo.get("autosurf")) { const c = s.cols.find(c => !c.passou); const alvoY = c ? c.gc + c.gap * 0.18 : 0.5; if (s.y > alvoY && s.vy > -0.1) toqueSurf(); }
    } else if (!s.comecou) s.y = 0.45 + Math.sin(agora / 300) * 0.015;
    const t = agora / 1000, off = s.fim ? 0 : t * s.vel;
    // céu, sol, morro ao fundo
    const g1 = ctx.createLinearGradient(0, 0, 0, Ht); g1.addColorStop(0, "#58b4f4"); g1.addColorStop(0.62, "#bfe8ff"); g1.addColorStop(0.63, "#1e8cc8"); g1.addColorStop(1, "#0d5f9a");
    ctx.fillStyle = g1; ctx.fillRect(0, 0, Wt, Ht);
    ctx.fillStyle = "#fff6b0"; ctx.beginPath(); ctx.arc(Wt * 0.8, Ht * 0.16, Ht * 0.06, 0, 7); ctx.fill();
    ctx.fillStyle = "#ffffffcc"; for (let k = 0; k < 4; k++) { const nx = ((k * 0.37 - t * 0.02) % 1 + 1) % 1 * (Wt + 200) - 100, ny = Ht * (0.1 + k * 0.07);
      ctx.beginPath(); ctx.ellipse(nx, ny, 48, 14, 0, 0, 7); ctx.ellipse(nx + 30, ny - 8, 30, 14, 0, 0, 7); ctx.fill(); }
    ctx.fillStyle = "#4f9a6a"; ctx.beginPath(); ctx.moveTo(0, Ht * 0.63);
    for (let x = 0; x <= Wt; x += 20) ctx.lineTo(x, Ht * (0.63 - 0.06 * Math.max(0, Math.sin((x + off * 30 * U * 0.02) / Wt * 5)) ** 2)); ctx.lineTo(Wt, Ht * 0.63); ctx.fill();
    // ondas em camadas (a da frente é onde o surfista cai)
    for (const [yb, amp, vel, cor] of [[0.66, 0.012, 0.3, "#2a9ad4"], [0.74, 0.018, 0.6, "#2186c2"], [MAR, 0.022, 1, "#1b78b4"]]) {
      ctx.fillStyle = cor; ctx.beginPath(); ctx.moveTo(0, Ht);
      for (let x = 0; x <= Wt + 10; x += 10) ctx.lineTo(x, Ht * (yb + amp * Math.sin(x / U * 9 + off * 9 * vel + yb * 20)));
      ctx.lineTo(Wt, Ht); ctx.fill();
      ctx.strokeStyle = "#ffffffaa"; ctx.lineWidth = 3; ctx.beginPath();
      for (let x = 0; x <= Wt + 10; x += 10) { const y = Ht * (yb + amp * Math.sin(x / U * 9 + off * 9 * vel + yb * 20)); x ? ctx.lineTo(x, y) : ctx.moveTo(x, y); } ctx.stroke(); }
    // colunas de peixes
    const fs = cw * U * 0.8; ctx.font = `${Math.round(fs)}px sans-serif`; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    for (const c of s.cols) { const X = c.x * U, top = (c.gc - c.gap / 2) * U, bot = (c.gc + c.gap / 2) * U, P = PEIXES_SURF[c.tipo];
      ctx.fillStyle = "#ffffff26"; ctx.fillRect(X, 0, cw * U, top); ctx.fillRect(X, bot, cw * U, MAR * U - bot + 20);
      ctx.fillStyle = "#ffffff66"; ctx.fillRect(X, top - 4, cw * U, 4); ctx.fillRect(X, bot, cw * U, 4);
      let k = 0; for (let y = top - fs * 0.55; y > -fs; y -= fs * 0.95) ctx.fillText(P[k++ % P.length], X + cw * U / 2, y);
      k = 0; for (let y = bot + fs * 0.55; y < MAR * U + fs * 0.3; y += fs * 0.95) ctx.fillText(P[k++ % P.length], X + cw * U / 2, y); }
    ctx.textBaseline = "alphabetic";
    // surfista na prancha (inclina com o pulo)
    const c = Math.max(5, Math.round(U / 70)), X = sx * U, Y = s.y * U + c * 1.5;
    ctx.save(); ctx.translate(X, Y); ctx.rotate(Math.max(-0.5, Math.min(0.7, s.vy * 0.6)));
    ctx.fillStyle = "#ff8a3a"; ctx.beginPath(); ctx.ellipse(0, 0, c * 4.2, c * 0.9, 0, 0, 7); ctx.fill(); ctx.fillStyle = "#ffffff"; ctx.fillRect(-c * 3.6, -c * 0.15, c * 7.2, c * 0.3);
    boneco(0, -c * 0.6, c, { v: vis, ol: 1, b: false, ps: s.comecou && !s.fim ? 0 : (agora / 200) | 0, an: false, tt: minhaTattoo() });
    ctx.restore();
    if (!s.fim && s.comecou) { ctx.fillStyle = "#ffffff99"; for (let k = 1; k < 5; k++) { ctx.beginPath(); ctx.arc(X - c * 4 - k * c * 1.6, Y + Math.sin(t * 20 + k) * 2, c * 0.5 * (1 - k / 6), 0, 7); ctx.fill(); } }
    // placar
    ctx.textAlign = "center"; ctx.fillStyle = "#14182ee6"; ctx.fillRect(Wt / 2 - 120, 56, 240, 54); ctx.strokeStyle = "#4af0e8"; ctx.lineWidth = 2; ctx.strokeRect(Wt / 2 - 120, 56, 240, 54);
    ctx.fillStyle = "#4af0e8"; ctx.font = "bold 22px monospace"; ctx.fillText(`🏄 ${s.pts}`, Wt / 2, 82);
    ctx.fillStyle = "#eef0ff"; ctx.font = "12px monospace"; ctx.fillText(`recorde: ${recordeSurf} · 3 colunas = 1 🪙`, Wt / 2, 100);
    if (s.fim || !s.comecou || agora < s.msgAte) { const msg = s.fim ? s.msg : !s.comecou ? "Toque para começar e pular! 🤙" : s.msg; ctx.font = "bold 16px monospace"; const w = ctx.measureText(msg).width + 20;
      ctx.fillStyle = "#14182ef0"; ctx.fillRect(Wt / 2 - w / 2, Ht * 0.3 - 22, w, 32); ctx.fillStyle = "#eef0ff"; ctx.fillText(msg, Wt / 2, Ht * 0.3);
      if (s.fim) { ctx.font = "12px monospace"; ctx.fillStyle = "#4af0e8"; ctx.fillText("toque para surfar de novo", Wt / 2, Ht * 0.3 + 26); } }
  }

  // =====================================================================
  // ---------- 🏟️ ESTÁDIO DO AVAÍ por dentro (04/12/2026): pelada ao vivo com robôs, narrador, telão, torcida, ola e pênaltis ----------
  // Quem tem o menor id dentro do estádio "apita" o jogo: simula bola e robôs e manda para os outros (evento "est").
  // =====================================================================
  const CAMPO = { x0: 10, x1: 80, y0: 20, y1: 62, gy0: 37, gy1: 45, cx: 45, cy: 41 };
  const TIMES = { a: { nome: "AZUL", e: "🔵", roupa: 1, cor: "#4a8cf0" }, b: { nome: "BRANCO", e: "⚪", roupa: 5, cor: "#f0f0f0" } };
  const naEstadio = () => !!(sala && sala.id === "estadio");
  let pelada = null, est = null, estHost = { id: null, em: 0 }, estEnvio = 0, chuteEnvio = 0, bolaLocalAte = 0, golVisto = "", festaAte = 0;
  let olaT = -1e9, olaEnvio = 0, penal = null, construtores = null, torcida = null, somEst = null;
  let recordePenal = +(localStorage.getItem("ilha_penal_rec") || 0);
  const clampE = (v, a, b) => Math.max(a, Math.min(b, v));
  const timeDe = o => o && o.sa === "estadio" ? (o.t === "🔵" ? "a" : o.t === "⚪" ? "b" : "") : "";
  const vTime = (v, t) => t ? { pele: v.pele, cabelo: v.cabelo, roupa: TIMES[t].roupa } : v;     // camisa do time
  const souHostEst = () => !(estHost.id && performance.now() - estHost.em < 1600 && (!souId() || estHost.id < souId()));
  async function lerConstrutores() {
    if (construtores) return; construtores = [];
    try { if (sb) { const r = await sb.rpc("obra_info", { p_id: "estadio" }); if (!r.error && r.data) construtores = r.data.top || []; } } catch (e) { }
    if (!construtores.length) construtores = [{ insta: "@leandro_4q", tijolos: 874 }, { insta: "@marcosvini.01", tijolos: 44 }, { insta: "@_junin02_", tijolos: 35 },
      { insta: "@iam__fernando_lopes_99", tijolos: 27 }, { insta: "@o_tokyo__", tijolos: 9 }];
  }
  const primeiroNome = n => String(n || "").trim().split(/\s+/)[0].slice(0, 12);
  function sortearNomes() {           // o time AZUL tem quem mais construiu o estádio; o BRANCO, moradores sorteados
    const azul = (construtores || []).map(x => primeiroNome((porInsta[(x.insta || "").toLowerCase()] || {}).nome)).filter(Boolean);
    const usados = new Set(azul), resto = dados.moradores.map(m => primeiroNome(m.nome)).filter(n => n && !usados.has(n)).sort(() => Math.random() - 0.5);
    while (azul.length < 4) azul.push(resto.shift() || "Craque");
    const br = []; while (br.length < 4) br.push(resto.shift() || "Visitante");
    return [azul[3], br[3], azul[0], azul[1], azul[2], br[0], br[1], br[2]];   // 0 e 1 = goleiros
  }
  const SLOTS = [[22, 30], [22, 52], [36, 41]];
  function alvoFormacao(b) {
    const B = est.bola;
    if (b.gk) return { x: b.t === "a" ? CAMPO.x0 + 1.6 : CAMPO.x1 - 1.6, y: clampE(CAMPO.cy + (B.y - CAMPO.cy) * 0.5, CAMPO.gy0 + 0.8, CAMPO.gy1 - 0.8) };
    const s = SLOTS[(b.k - 2) % 3], bx = b.t === "a" ? B.x : 90 - B.x, xo = s[0] + (bx - CAMPO.cx) * 0.55;
    return { x: clampE(b.t === "a" ? xo : 90 - xo, CAMPO.x0 + 2, CAMPO.x1 - 2), y: clampE(s[1] + (B.y - CAMPO.cy) * 0.3, CAMPO.y0 + 2, CAMPO.y1 - 2) };
  }
  function novaPartida(manter) {
    const nm = manter && est ? est.bots.map(b => b.nome) : sortearNomes(), bots = [];
    for (let k = 0; k < 8; k++) { const t = k === 0 || (k >= 2 && k <= 4) ? "a" : "b";
      bots.push({ k, t, gk: k < 2, nome: nm[k], x: 0, y: 0, tx: 0, ty: 0, on: true, ol: t === "a" ? 1 : -1, ps: 0, an: false, ang: t === "a" ? Math.PI / 2 : -Math.PI / 2,
        v: [k % 4, (k * 3) % 5, k === 0 ? 2 : k === 1 ? 3 : TIMES[t].roupa] }); }
    est = { bola: { x: CAMPO.cx, y: CAMPO.cy, vx: 0, vy: 0 }, bots, pl: [0, 0], tm: 180, fase: "inicio", faseAte: performance.now() + 3000,
      nr: "🎙️ Boa noite, ilha! Vai começar a pelada no Estádio do Avaí!", nk: 1, nrEm: 0, toque: null, gol: null, gk: 0, chave: Math.random().toString(36).slice(2, 6) };
    for (const b of bots) { const a = alvoFormacao(b); b.x = b.tx = a.x; b.y = b.ty = a.y; }
  }
  function narrar(txt, agora, forte) { if (!est || (!forte && agora - est.nrEm < 1800)) return; est.nr = txt; est.nk++; est.nrEm = agora; }
  function humanosEmCampo() {
    const l = [], agora = performance.now();
    if (pelada) l.push({ id: souId() || "eu", x: pos.x, y: pos.y, t: pelada.time, nome: primeiroNome(nome) || "Você", eu: true });
    for (const o of outros.values()) { const t = timeDe(o); if (!t || agora - o.ts > 15000) continue;
      l.push({ id: o.id, x: o.rx, y: o.ry, t, nome: primeiroNome((nomesOn[o.id] || {}).nome) || "Jogador" }); }
    return l;
  }
  function chutarBola(vx, vy, quem, conduz) { const B = est.bola, v = Math.hypot(vx, vy), mx = 50;
    if (v > mx) { vx *= mx / v; vy *= mx / v; } B.vx = vx; B.vy = vy; est.toque = quem; if (!conduz) somChute(); }
  function ehQuemCorre(b, hum) {                      // o mais perto da bola de cada time vai nela (humano tem prioridade)
    const B = est.bola; let best = null, bd = Infinity;
    for (const o of est.bots) if (o.on && !o.gk && o.t === b.t) { const d = Math.hypot(B.x - o.x, B.y - o.y); if (d < bd) { bd = d; best = o; } }
    for (const h of hum) if (h.t === b.t && Math.hypot(B.x - h.x, B.y - h.y) < bd - 1) return false;
    return best === b;
  }
  function decidir(b, agora, hum) {
    const B = est.bola, ata = b.t === "a" ? 1 : -1, golX = b.t === "a" ? CAMPO.x1 : CAMPO.x0, quem = { id: "r" + b.k, nome: b.nome, t: b.t };
    b.chuteAte = agora + 450;
    if (Math.abs(golX - B.x) < 24 && Math.random() < 0.65) {
      const ty = CAMPO.cy + (Math.random() - 0.5) * 11, dx = golX + ata - B.x, dy = ty - B.y, d = Math.hypot(dx, dy), v = 30 + Math.random() * 10;
      chutarBola(dx / d * v, dy / d * v, quem); b.chuteAte = agora + 1000;
      return narrar(["💥 " + b.nome + " solta a bomba!", "🎯 " + b.nome + " bate pro gol!", "⚡ Chute de " + b.nome + "!"][Math.random() * 3 | 0], agora, true); }
    const comp = [...est.bots.filter(o => o.on && !o.gk && o.t === b.t && o !== b), ...hum.filter(h => h.t === b.t)], frente = comp.filter(o => (o.x - B.x) * ata > 3);
    if (frente.length && Math.random() < 0.35) {
      const o = frente[Math.random() * frente.length | 0], dx = o.x + ata * 2 - B.x, dy = o.y - B.y, d = Math.hypot(dx, dy) || 1, v = clampE(d * 1.5, 14, 30);
      chutarBola(dx / d * v, dy / d * v, quem); b.chuteAte = agora + 800;
      return narrar(`👟 ${b.nome} toca para ${o.eu ? "VOCÊ" : o.nome}`, agora, !!o.eu); }
    const dy = (CAMPO.cy - B.y) * 0.04 + (Math.random() - 0.5) * 0.7, n = Math.hypot(1, dy);
    chutarBola(ata * 15 / n, 15 * dy / n, quem, true);
    narrar(`🏃 ${b.nome} avança ${B.y < 33 ? "pela ponta de cima" : B.y > 49 ? "pela ponta de baixo" : "pelo meio"}...`, agora);
  }
  function moverRobo(b, dt, agora, hum, jogando) {
    const B = est.bola, ata = b.t === "a" ? 1 : -1;
    let al = alvoFormacao(b), vel = 10;
    if (jogando && b.gk) { vel = 12;
      const dB = Math.hypot(B.x - b.x, B.y - b.y), perto = b.t === "a" ? B.x < CAMPO.x0 + 12 : B.x > CAMPO.x1 - 12;
      if (perto && dB < 7) al = { x: B.x, y: B.y };
      if (dB < 1.8 && agora > (b.chuteAte || 0)) {
        const rapida = Math.hypot(B.vx, B.vy) > 15 && Math.sign(B.vx) === -ata;
        chutarBola(ata * (24 + Math.random() * 10), (Math.random() - 0.5) * 26, { id: "r" + b.k, nome: b.nome, t: b.t }); b.chuteAte = agora + 700;
        if (rapida) narrar(["🧤 QUE DEFESA do goleiro " + b.nome + "!", "🧤 " + b.nome + " voa e espalma!", "🧱 " + b.nome + " fecha o gol!"][Math.random() * 3 | 0], agora, true); }
    } else if (jogando && ehQuemCorre(b, hum)) { vel = 13; al = { x: B.x - ata * 1.2, y: B.y };
      if (Math.hypot(B.x - b.x, B.y - b.y) < 1.9 && agora > (b.chuteAte || 0)) decidir(b, agora, hum); }
    const dx = al.x - b.x, dy = al.y - b.y, d = Math.hypot(dx, dy);
    if (d > 0.4) { const s = Math.min(d, vel * dt); b.x += dx / d * s; b.y += dy / d * s; b.an = true; b.ps += dt * 7; b.ang = Math.atan2(dx, dy); if (Math.abs(dx) > 0.2) b.ol = dx > 0 ? 1 : -1; }
    else { b.an = false; b.ps = 0; b.ol = ata; b.ang = Math.atan2(B.x - b.x, B.y - b.y); }
    b.x = clampE(b.x, 3, 87); b.y = clampE(b.y, 18, 63);
  }
  function fisicaBola(dt, agora, jogando) {
    const B = est.bola, C = CAMPO;
    B.x += B.vx * dt; B.y += B.vy * dt; const f = Math.exp(-1.0 * dt); B.vx *= f; B.vy *= f;
    if (Math.hypot(B.vx, B.vy) < 0.3) B.vx = B.vy = 0;
    if (B.y < C.y0 + 0.5) { B.y = C.y0 + 0.5; B.vy = Math.abs(B.vy) * 0.6; }
    if (B.y > C.y1 - 0.5) { B.y = C.y1 - 0.5; B.vy = -Math.abs(B.vy) * 0.6; }
    const naBoca = B.y > C.gy0 + 0.4 && B.y < C.gy1 - 0.4;
    if (B.x < C.x0 + 0.5 && !naBoca && B.x > C.x0 - 1) { B.x = C.x0 + 0.5; B.vx = Math.abs(B.vx) * 0.6; }
    if (B.x > C.x1 - 0.5 && !naBoca && B.x < C.x1 + 1) { B.x = C.x1 - 0.5; B.vx = -Math.abs(B.vx) * 0.6; }
    if (B.x < C.x0 - 3 || B.x > C.x1 + 3) { B.x = clampE(B.x, C.x0 - 3, C.x1 + 3); B.vx = -B.vx * 0.15; B.vy *= 0.4; }   // a rede segura
    if (B.x < C.x0 || B.x > C.x1) { B.y = clampE(B.y, C.gy0 + 0.4, C.gy1 - 0.4); if (jogando) marcarGol(B.x > C.x1 ? "a" : "b", agora); }
  }
  function marcarGol(t, agora) {
    const E = est, q = E.toque || { nome: "?", t, id: "" }, contra = !!(q.t && q.t !== t);
    E.pl[t === "a" ? 0 : 1]++; E.fase = "gol"; E.faseAte = agora + 4500; E.gk++;
    E.gol = { k: E.chave + E.gk, nome: q.nome, t, id: q.id && !/^r\d$/.test(q.id) ? q.id : "", contra };
    narrar(contra ? `😬 GOL CONTRA de ${q.nome}! Ponto do ${TIMES[t].nome}` : `⚽ GOOOOOOOL! ${q.nome} marca para o ${TIMES[t].nome}!`, agora, true);
    setTimeout(() => { if (est === E && E.fase === "gol") E.bola = { x: CAMPO.cx, y: CAMPO.cy, vx: 0, vy: 0 }; }, 2000);
    festejar(E.gol);
  }
  function festejar(g) {
    if (!g || g.k === golVisto) return; golVisto = g.k; festaAte = performance.now() + 4500; somGol();
    if (!g.contra && g.id && g.id === (souId() || "eu") && pelada) pagarGol();
  }
  async function pagarGol() {
    if (!logado()) { if (modoDemo()) { moedas = Math.round((moedas + 3) * 100) / 100; localStorage.setItem("ilha_moedas_demo", moedas); hud(); }
      return avisar(modoDemo() ? "⚽ GOLAÇO! +3 🪙" : "⚽ GOLAÇO! Entre com o seu @ para ganhar moedas pelos gols", 3500); }
    ganharXP("gol");
    try { const { data, error } = await sb.rpc("gol_estadio"); if (error) return avisar("⚽ GOLAÇO! " + erroImersao(error), 3500);
      if (data.moedas !== undefined && data.moedas !== null) { moedas = Number(data.moedas); hud(); }
      avisar(data.ganho > 0 ? `⚽ GOLAÇO! +${fmt(data.ganho)} 🪙 · ${data.gols_semana} gol${data.gols_semana > 1 ? "s" : ""} na semana`
        : `⚽ GOLAÇO! ${data.gols_semana} gol${data.gols_semana > 1 ? "s" : ""} na semana`, 4000); } catch (e) { }
  }
  function simular(dt, agora) {
    const E = est, hum = humanosEmCampo(), nh = { a: 0, b: 0 }; hum.forEach(h => nh[h.t]++);
    for (const b of E.bots) if (!b.gk) b.on = (b.k - 2) % 3 < 3 - nh[b.t];
    if ((E.fase === "gol" || E.fase === "inicio") && agora > E.faseAte) {
      E.bola = { x: CAMPO.cx, y: CAMPO.cy, vx: 0, vy: 0 }; E.fase = "jogo"; apito(); narrar("🎙️ Rola a bola!", agora, true); }
    else if (E.fase === "fim" && agora > E.faseAte) { novaPartida(true); apito(); }
    const jogando = E.fase === "jogo";
    if (jogando) { E.tm -= dt; if (E.tm <= 0) { E.tm = 0; E.fase = "fim"; E.faseAte = agora + 9000; apito(3);
      const [a, b] = E.pl; narrar(`🏁 FIM DE JOGO! AZUL ${a} x ${b} BRANCO` + (a === b ? " · empate!" : a > b ? " · vitória do AZUL! 🔵" : " · vitória do BRANCO! ⚪"), agora, true); } }
    for (const b of E.bots) if (b.on) moverRobo(b, dt, agora, hum, jogando);
    fisicaBola(dt, agora, jogando);
  }
  function enviarEstado(agora) {
    const id = souId(); if (!conectado || !id || agora - estEnvio < 125) return;
    let alguem = false; for (const o of outros.values()) if (o.sa === "estadio" && agora - o.ts < 30000) { alguem = true; break; }
    if (!alguem) return; estEnvio = agora;
    const E = est, r1 = v => Math.round(v * 10) / 10, B = E.bola;
    canal.send({ type: "broadcast", event: "est", payload: { id, b: [r1(B.x), r1(B.y), r1(B.vx), r1(B.vy)], r: E.bots.map(b => b.on ? [r1(b.x), r1(b.y)] : 0),
      nm: E.bots.map(b => b.nome), pl: E.pl, tm: Math.ceil(E.tm), f: E.fase, nr: E.nr, nk: E.nk, g: E.gol ? [E.gol.k, E.gol.nome, E.gol.t, E.gol.id, E.gol.contra ? 1 : 0] : 0 } });
  }
  function aoEstado(m) {
    if (!m || typeof m.id !== "string" || !naEstadio() || m.id === souId()) return;
    if (souId() && m.id > souId()) return;                        // quem tem o menor id apita
    const num = (v, a, b) => typeof v === "number" && isFinite(v) && v >= a && v <= b;
    if (!Array.isArray(m.b) || m.b.length !== 4 || !m.b.every((v, i) => num(v, i < 2 ? -5 : -60, i < 2 ? 95 : 60)) || !Array.isArray(m.r) || m.r.length !== 8) return;
    if (!est) novaPartida();
    estHost = { id: m.id, em: performance.now() };
    const E = est;
    if (performance.now() > bolaLocalAte) { const [x, y, vx, vy] = m.b; E.bola = { x, y, vx, vy }; }
    m.r.forEach((p, k) => { const b = E.bots[k]; if (!Array.isArray(p)) { b.on = false; return; } if (!num(p[0], 0, 90) || !num(p[1], 0, 74)) return;
      if (!b.on) { b.x = p[0]; b.y = p[1]; } b.on = true; b.tx = p[0]; b.ty = p[1]; });
    if (Array.isArray(m.nm)) m.nm.forEach((n, k) => { if (typeof n === "string" && E.bots[k]) E.bots[k].nome = n.slice(0, 12); });
    if (Array.isArray(m.pl) && m.pl.length === 2 && m.pl.every(v => Number.isInteger(v) && v >= 0 && v < 100)) E.pl = m.pl.slice();
    if (num(m.tm, 0, 600)) E.tm = m.tm;
    if (["inicio", "jogo", "gol", "fim"].includes(m.f)) E.fase = m.f;
    if (typeof m.nr === "string" && Number.isInteger(m.nk) && m.nk !== E.nk) { E.nr = m.nr.slice(0, 90); E.nk = m.nk; E.nrEm = performance.now(); }
    if (Array.isArray(m.g) && typeof m.g[0] === "string" && ["a", "b"].includes(m.g[2])) {
      E.gol = { k: m.g[0].slice(0, 20), nome: String(m.g[1] || "").slice(0, 12), t: m.g[2], id: typeof m.g[3] === "string" ? m.g[3] : "", contra: !!m.g[4] };
      if (E.fase === "gol") festejar(E.gol); }
  }
  function seguir(dt) {                                    // quem não apita: a bola anda sozinha entre as mensagens e os robôs deslizam
    const E = est; fisicaBola(dt, performance.now(), false);
    for (const b of E.bots) { if (!b.on) continue; const dx = b.tx - b.x, dy = b.ty - b.y, d = Math.hypot(dx, dy), k = Math.min(1, dt * 8);
      b.x += dx * k; b.y += dy * k; b.an = d > 0.3; if (b.an) { b.ps += dt * 7; b.ang = Math.atan2(dx, dy); if (Math.abs(dx) > 0.1) b.ol = dx > 0 ? 1 : -1; } else b.ps = 0; }
  }
  function enviarChute(agora, forte) {
    bolaLocalAte = agora + 450;
    if (souHostEst() || !conectado || !souId()) { if (forte) narrar(`💥 ${primeiroNome(nome) || "Você"} chuta!`, agora, true); return; }
    if (!forte && agora - chuteEnvio < 120) return; chuteEnvio = agora;
    const B = est.bola, r1 = v => Math.round(v * 10) / 10;
    canal.send({ type: "broadcast", event: "chute", payload: { id: souId(), x: r1(B.x), y: r1(B.y), vx: r1(B.vx), vy: r1(B.vy), f: forte ? 1 : 0 } });
  }
  function aoChute(m) {
    if (!m || typeof m.id !== "string" || !est || !naEstadio() || !souHostEst()) return;
    const o = outros.get(m.id), t = timeDe(o), num = (v, a, b) => typeof v === "number" && isFinite(v) && v >= a && v <= b;
    if (!t || !num(m.x, 0, 90) || !num(m.y, 0, 74) || !num(m.vx, -60, 60) || !num(m.vy, -60, 60) || est.fase !== "jogo") return;
    if (Math.hypot(m.x - o.rx, m.y - o.ry) > 8 || Math.hypot(m.x - est.bola.x, m.y - est.bola.y) > 10) return;
    const nm = primeiroNome((nomesOn[m.id] || {}).nome) || "Jogador";
    est.bola.x = m.x; est.bola.y = m.y; chutarBola(m.vx, m.vy, { id: m.id, nome: nm, t }, !m.f);
    if (m.f) narrar(`💥 ${nm} chuta!`, performance.now(), true);
  }
  function tocarBola(agora) {                              // correndo encostado na bola: ela vai na frente (condução)
    if (!pelada || !est || est.fase !== "jogo") return;
    const B = est.bola, d = Math.hypot(B.x - pos.x, B.y - pos.y), mov = Math.hypot(dir.x, dir.y);
    if (d > 1.7 || mov < 0.1) return;
    const ux = dir.x / mov, uy = dir.y / mov, v = VEL * 0.6 * 1.3;
    B.x = pos.x + ux * 1.3; B.y = pos.y + uy * 1.3; B.vx = ux * v; B.vy = uy * v;
    est.toque = { id: souId() || "eu", nome: primeiroNome(nome) || "Você", t: pelada.time };
    enviarChute(agora, false);
  }
  function chutar() {
    if (!pelada || !est) return;
    const agora = performance.now(), B = est.bola, d = Math.hypot(B.x - pos.x, B.y - pos.y);
    if (est.fase !== "jogo") return avisar("⏳ Espere a bola rolar!", 1500);
    if (d > 3.2) return avisar("🏃 Corra até a bola para chutar!", 1500);
    const golX = pelada.time === "a" ? CAMPO.x1 + 1 : CAMPO.x0 - 1, ty = CAMPO.cy + (Math.random() - 0.5) * 7;
    let ax = golX - B.x, ay = ty - B.y; const n = Math.hypot(ax, ay); ax /= n; ay /= n;
    const mov = Math.hypot(dir.x, dir.y);
    if (mov > 0.1 && Math.abs(golX - B.x) > 30) { ax = ax * 0.4 + dir.x / mov * 0.6; ay = ay * 0.4 + dir.y / mov * 0.6; const m2 = Math.hypot(ax, ay); ax /= m2; ay /= m2; }   // longe do gol: lançamento para onde está correndo
    const v = 38 + Math.random() * 7;
    chutarBola(ax * v, ay * v, { id: souId() || "eu", nome: primeiroNome(nome) || "Você", t: pelada.time });
    meuEmo = { e: "🦶", t: agora }; enviarChute(agora, true);
  }
  function entrarPelada() {
    if (!est) novaPartida();
    const hum = humanosEmCampo(), na = hum.filter(h => h.t === "a").length, nb = hum.filter(h => h.t === "b").length;
    const time = na < nb ? "a" : nb < na ? "b" : (Math.random() < 0.5 ? "a" : "b");
    pelada = { time }; atividade = { e: TIMES[time].e, ate: Infinity }; trab = null; sentado = null; alvo = null; forcar = true;
    pos = { x: time === "a" ? 34 : 56, y: 41 };
    avisar(`${TIMES[time].e} Você entrou no time ${TIMES[time].nome}! Corra até a bola para conduzir e toque em 🦶 CHUTAR. Gol = +3 🪙`, 5500);
  }
  function sairPelada(calado) { pelada = null; atividade = null; forcar = true; if (!calado) avisar("👏 Você saiu de campo. A torcida aplaude!", 2500); }
  function entrouNoEstadio() { lerConstrutores().then(() => { if (est && souHostEst() && est.fase === "inicio") est.bots.forEach((b, k) => { b.nome = sortearNomes()[k]; }); });
    if (!est) novaPartida(); somEstadio(true); }
  function saiuDoEstadio() { pelada = null; est = null; penal = null; estHost = { id: null, em: 0 }; somEstadio(false); }
  function estadioTick(dt, agora) {
    if (!naEstadio()) { if (est || somEst) saiuDoEstadio(); return; }
    if (!est) entrouNoEstadio();
    if (souHostEst()) { simular(dt, agora); enviarEstado(agora); } else seguir(dt);
    tocarBola(agora);
  }
  function puxarOla(remoto) {
    const agora = performance.now(); if (agora - olaT < 3600) return; olaT = agora;
    if (!remoto) { atividade = { e: "🌊", ate: agora + 3600 }; forcar = true;
      if (conectado && souId() && agora - olaEnvio > 6000) { olaEnvio = agora; canal.send({ type: "broadcast", event: "ola", payload: { id: souId() } }); }
      avisar("🌊 OOOOOOLA! A arquibancada inteira levantou!", 3000); }
  }
  function aoOla(m) { if (!m || typeof m.id !== "string" || !naEstadio()) return; const o = outros.get(m.id); if (!o || o.sa !== "estadio") return;
    puxarOla(true); avisar(`🌊 ${(nomesOn[m.id] || {}).nome || "Alguém"} puxou a OLA!`, 3000); }
  // ---------- torcida (os bonequinhos das arquibancadas) ----------
  function montarTorcida() {
    let s = 11; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647, P = 16, l = [];
    const cores = ["#2a64d0", "#2a64d0", "#f0f0f0", "#2a64d0", "#f0f0f0", "#ffcd50", "#e04848", "#48b060", "#2a64d0"];
    const pessoa = (x, z, y, w2d, y2d) => l.push({ x, z, y, w2d, y2d, c: cores[rnd() * cores.length | 0], pele: PELES[rnd() * 4 | 0], f: rnd() * 6.28 });
    for (let r = 0; r < 4; r++) { const h = 2 + r * 3;                                  // atrás (na parede): 2D desenha na parede, 3D em degraus
      for (let x = 1.4 + (r % 2) * 1.1; x < 89; x += 2.2) { if (h > 5 && x > 32 && x < 58) continue; if (rnd() < 0.12) continue; pessoa(x, P + 0.7 - r * 0.15, h, true, P - h); } }
    for (const [x0, xs] of [[2, 1], [88, -1]])                                         // laterais (degraus 2,4 e 3,6)
      for (const [dx, y] of [[0, 3.6], [2 * xs, 2.4]]) for (let z = 19.5 + (dx ? 1.2 : 0); z < 63; z += 2.4) { if (rnd() < 0.2) continue; pessoa(x0 + dx, z, y, false, z); }
    for (const [a, b] of [[1, 37], [53, 89]])                                          // de baixo (degraus 2 e 3)
      for (const [z, y] of [[68.9, 2.0], [71.5, 3.0]]) for (let x = a + (y > 2 ? 1.2 : 0); x < b; x += 2.4) { if (rnd() < 0.2) continue; pessoa(x, z, y, false, z); }
    return l;
  }
  function pulo(p, agora) {                       // quanto cada torcedor pula (gol, ola ou só balançando)
    const t = agora / 1000; let j = Math.abs(Math.sin(t * 2 + p.f)) * 0.12;
    if (agora < festaAte) j = Math.max(j, Math.abs(Math.sin(t * 9 + p.f)) * 1.1);
    const od = (agora - olaT) / 3200; if (od >= 0 && od <= 1) { const xw = od * 110 - 10; j = Math.max(j, Math.max(0, 1 - Math.abs(p.x - xw) / 7) * 1.6); }
    return j;
  }
  // ---------- desenho 2D ----------
  function telaoTxt(agora) {
    const E = est; if (!E) return ["ESTÁDIO DO AVAÍ", ""];
    const mm = Math.floor(E.tm / 60), ss = String(Math.floor(E.tm % 60)).padStart(2, "0");
    const l2 = E.fase === "gol" ? ((agora / 300 | 0) % 2 ? `GOOOL! ${(E.gol && E.gol.nome || "").toUpperCase()}` : "⚽ ⚽ ⚽") : E.fase === "fim" ? "FIM DE JOGO" : E.fase === "inicio" ? "VAI COMEÇAR!" : `⏱ ${mm}:${ss}`;
    return [`AZUL ${E.pl[0]} x ${E.pl[1]} BRANCO`, l2];
  }
  function estadio2D(R, G, ox, oy, agora) {
    const d = sala.def; if (!torcida) torcida = montarTorcida();
    for (const [x0, x1] of [[6.5, 10], [80, 83.5]]) {                                // redes
      R(x0, 37, x1 - x0, 8, "#e8eef855"); for (let y = 37; y <= 45; y += 1) R(x0, y, x1 - x0, 0.12, "#ffffff88");
      for (let x = x0; x <= x1; x += 0.9) R(x, 37, 0.12, 8, "#ffffff88"); R(x0 < 45 ? x0 : x1 - 0.3, 37, 0.3, 8, "#f4f4f4"); }
    for (const p of torcida) { const j = pulo(p, agora) * 0.9, sx = p.x, sy = p.y2d - j;
      R(sx - 0.55, sy - 1.3, 1.1, 1.2, p.c); R(sx - 0.4, sy - 2.2, 0.8, 0.8, p.pele);
      if (agora < festaAte || j > 0.8) { R(sx - 0.9, sy - 2.4, 0.3, 0.9, p.pele); R(sx + 0.6, sy - 2.4, 0.3, 0.9, p.pele); } }
    const [l1, l2] = telaoTxt(agora);
    ctx.textAlign = "center"; ctx.fillStyle = "#ffffff"; ctx.font = `bold ${Math.round(1.7 * G)}px monospace`; ctx.fillText(l1, ox + 45 * G, oy + 4.6 * G);
    ctx.fillStyle = est && est.fase === "gol" ? "#ffcd50" : "#7ad0ff"; ctx.font = `bold ${Math.round(1.5 * G)}px monospace`; ctx.fillText(l2, ox + 45 * G, oy + 7.9 * G);
    for (const [x, y] of [[10, 20], [80, 20], [10, 62], [80, 62]]) { R(x - 0.1, y - 3, 0.25, 3, "#f4f4f4"); R(x + 0.15, y - 3, 1.4, 0.9, (agora / 400 | 0) % 2 ? "#2a64d0" : "#ffcd50"); }   // bandeirinhas
    if (!est) return;
    const c = Math.max(2, Math.round(G * 0.6)), B = est.bola;
    let perto = null, dp = Infinity; for (const b of est.bots) if (b.on) { const dd = Math.hypot(b.x - B.x, b.y - B.y); if (dd < dp) { dp = dd; perto = b; } }
    for (const b of est.bots.filter(b => b.on).sort((a, b) => a.y - b.y)) {
      const sx = Math.round(ox + b.x * G), sy = Math.round(oy + b.y * G);
      ctx.fillStyle = "#0005"; ctx.fillRect(sx - 2 * c, sy - c * 0.3, 4 * c, c * 0.6);
      boneco(sx, sy, c, { v: { pele: b.v[0], cabelo: b.v[1], roupa: b.v[2] }, ol: b.ol, b: false, ps: b.ps, an: b.an });
      if (b === perto || (est.fase === "gol" && est.gol && b.nome === est.gol.nome)) etiqueta(sx, sy - 9 * c - 4, b.nome);
    }
    const bx = ox + B.x * G, by = oy + B.y * G, rb = Math.max(5, G * 0.9);
    ctx.fillStyle = "#0006"; ctx.beginPath(); ctx.ellipse(bx + 1, by + rb * 0.6, rb, rb * 0.45, 0, 0, 6.29); ctx.fill();
    ctx.font = `${Math.round(rb * 2.4)}px sans-serif`; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText("⚽", bx, by - rb * 0.4); ctx.textBaseline = "alphabetic";
  }
  if (modoDemo()) { window.__est = () => est; window.__penal = () => penal; }
  function narracaoHUD(y) {                        // a faixa do narrador (2D e 3D)
    if (!est || !est.nr) return; const agora = performance.now();
    const txt = est.nr; ctx.font = "bold 13px ui-monospace, monospace"; const w = Math.min(tela.width - 16, ctx.measureText(txt).width + 24);
    const x = tela.width / 2, gol = est.fase === "gol";
    ctx.fillStyle = gol ? "#2a1f04f0" : "#0b1430ee"; ctx.fillRect(x - w / 2, y, w, 26);
    ctx.strokeStyle = gol ? "#ffcd50" : "#4a8cf0"; ctx.lineWidth = 2; ctx.strokeRect(x - w / 2, y, w, 26);
    ctx.fillStyle = "#ffffff"; ctx.textAlign = "center"; ctx.fillText(txt, x, y + 18, w - 12);
    const [l1, l2] = telaoTxt(agora); if (modo3d) { ctx.font = "bold 12px ui-monospace, monospace"; ctx.fillStyle = "#ffcd50"; ctx.fillText(`🔵 ${l1} ⚪ · ${l2}`, x, y + 42); }
  }
  // ---------- 3D ----------
  function estadioClima(d, agora) {
    const P = d.parede, t = agora / 1000, hr = horaBR(), noite = hr < 6 || hr >= 18;
    for (const [x, z] of [[2, P + 1], [88, P + 1], [2, 72], [88, 72]]) {               // torres de refletores
      R3.cil(x, z, 0, 24, 0.4, 6, "#9a9aa4", 0.3);
      R3.caixa(x - 2.6, 23.4, z - 0.45, x + 2.6, 26.6, z + 0.45, "#4a4a54");
      R3.luzCaixa(x - 2.3, 23.7, z - 0.6, x + 2.3, 26.3, z + 0.6, "#fff8d0", noite ? 200 : 90);
      R3.feixe(x, 25, z, 45 + (x < 45 ? -14 : 14), 41 + (z < 41 ? -9 : 9), 15, "#fff4c8", noite ? 30 : 12);
    }
    return { ceu: noite ? [0.03, 0.05, 0.14] : [0.52, 0.76, 0.98], tinta: noite ? [1.0, 1.0, 1.06] : [1.04, 1.03, 0.98] };
  }
  let cabsBots = [];
  function estadioSala3D(agora) {
    const d = sala.def, P = d.parede, t = agora / 1000, C = R3.caixa, txts = [];
    if (!torcida) torcida = montarTorcida();
    for (let r = 0; r < 4; r++) { const h = 2 + r * 3, z1 = P + 1.3 - r * 0.15, cor = r % 2 ? "#f4f4f4" : "#2a64d0";       // degraus de trás
      if (h > 5) { C(0, h - 0.5, P - 0.1, 32, h, z1, cor); C(58, h - 0.5, P - 0.1, 90, h, z1, cor); } else C(0, h - 0.5, P - 0.1, 90, h, z1, cor); }
    for (const p of torcida) { const j = pulo(p, agora), y = p.y + j, braco = agora < festaAte || j > 0.8;
      C(p.x - 0.45, y, p.z - 0.32, p.x + 0.45, y + 1.15, p.z + 0.32, p.c); C(p.x - 0.34, y + 1.15, p.z - 0.3, p.x + 0.34, y + 1.8, p.z + 0.3, p.pele);
      if (braco) { C(p.x - 0.75, y + 0.9, p.z - 0.1, p.x - 0.5, y + 2.2, p.z + 0.1, p.pele); C(p.x + 0.5, y + 0.9, p.z - 0.1, p.x + 0.75, y + 2.2, p.z + 0.1, p.pele); } }
    for (const [xg, xr] of [[10, 6.5], [80, 83.5]]) {                                // travessão e rede
      const a = Math.min(xg, xr), b = Math.max(xg, xr), tr = xg < 45 ? [9.4, 10] : [80, 80.6];
      C(tr[0], 2.6, 36.4, tr[1], 3.2, 45.6, "#f4f4f4");
      R3.luzCaixa(a, 0, 37, b, 2.9, 37.08, "#ffffff", 40); R3.luzCaixa(a, 0, 44.92, b, 2.9, 45, "#ffffff", 40);
      R3.luzCaixa(xr < 45 ? a : b - 0.08, 0, 37, xr < 45 ? a + 0.08 : b, 2.9, 45, "#ffffff", 40); R3.luzCaixa(a, 2.86, 37, b, 2.94, 45, "#ffffff", 34); }
    for (const [x, z] of [[10, 20], [80, 20], [10, 62], [80, 62]]) { R3.cil(x, z, 0, 2.6, 0.07, 4, "#f4f4f4"); R3.caixaR(x, 2.0, z, Math.sin(t * 3 + x) * 0.4, 0, 0, -0.03, 1.2, 0.7, 0.03, "#2a64d0"); }
    for (let x = 12; x < 78; x += 11) C(x, 0, 18.3, x + 10, 1.0, 18.7, (x / 11 | 0) % 2 ? "#2a64d0" : "#f4f4f4");   // placas de publicidade
    const [l1, l2] = telaoTxt(agora);
    txts.push([l1, 45, P - 4.2, P + 0.75, 1.7, "#ffffff"], [l2, 45, P - 7.6, P + 0.75, 1.5, est && est.fase === "gol" ? "#ffcd50" : "#7ad0ff"]);
    for (let x = 17; x < 78; x += 22) txts.push(["ILHA PIXEL", x, 0.35, 18.75, 0.8, "#ffcd50"]);
    cabsBots = [];
    if (est) {
      const B = est.bola, sp = (Math.abs(B.vx) + Math.abs(B.vy)) > 0.5 ? t * 8 : 0;
      R3.poca(B.x, B.y, 0.7, "#000000", 60);
      R3.elip(B.x, 0.5, B.y, 0.5, 0.5, 0.5, sp, "#fafafa");
      for (let k = 0; k < 3; k++) { const a = sp + k * 2.1; R3.elip(B.x + Math.cos(a) * 0.3, 0.5 + Math.sin(a) * 0.3, B.y, 0.16, 0.16, 0.16, 0, "#202024"); }
      for (const b of est.bots) { if (!b.on) continue;
        const cab = boneco3D("bot" + b.k, b.x, b.y, { sa: true, st: false, v: b.v, ps: b.ps, an: b.an, ang: b.ang }, false);
        cabsBots.push({ b, cab }); }
    }
    return txts;
  }
  function estadioRotulos3D(agora) {
    if (!est) return; const B = est.bola; let perto = null, dp = Infinity;
    for (const x of cabsBots) { const dd = Math.hypot(x.b.x - B.x, x.b.y - B.y); if (dd < dp) { dp = dd; perto = x; } }
    for (const x of cabsBots) if (x === perto || x.b.gk || (est.fase === "gol" && est.gol && x.b.nome === est.gol.nome))
      rotulos3D(x.cab, x.b.nome + (x.b.gk ? " 🧤" : ""), "", "", false, agora);
  }
  // ---------- sons do estádio (WebAudio: torcida de fundo, rugido no gol, apito e chute) ----------
  function somEstadio(liga) {
    if (!liga) { if (somEst) { try { somEst.ctx.close(); } catch (e) { } somEst = null; } return; }
    if (somEst) return;
    try {
      const ac = new (window.AudioContext || window.webkitAudioContext)(), len = ac.sampleRate * 2, buf = ac.createBuffer(1, len, ac.sampleRate), dd = buf.getChannelData(0);
      let ult = 0; for (let i = 0; i < len; i++) { ult = (ult + 0.02 * (Math.random() * 2 - 1)) / 1.02; dd[i] = ult * 3.5; }
      const src = ac.createBufferSource(); src.buffer = buf; src.loop = true;
      const bp = ac.createBiquadFilter(); bp.type = "bandpass"; bp.frequency.value = 700; bp.Q.value = 0.6;
      const g = ac.createGain(); g.gain.value = 0.04; src.connect(bp); bp.connect(g); g.connect(ac.destination); src.start();
      somEst = { ctx: ac, g, bp };
    } catch (e) { somEst = null; }
  }
  function somGol() { if (!somEst) return; const { ctx: ac, g, bp } = somEst, t = ac.currentTime;
    g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(g.gain.value, t); g.gain.linearRampToValueAtTime(0.45, t + 0.35); g.gain.linearRampToValueAtTime(0.3, t + 2); g.gain.linearRampToValueAtTime(0.04, t + 5);
    bp.frequency.cancelScheduledValues(t); bp.frequency.setValueAtTime(1100, t); bp.frequency.linearRampToValueAtTime(700, t + 5); }
  function apito(n) { if (!somEst) return; const ac = somEst.ctx; n = n || 1;
    for (let k = 0; k < n; k++) { const t = ac.currentTime + k * 0.45, lg = k === n - 1 ? 0.7 : 0.3, o = ac.createOscillator(), lfo = ac.createOscillator(), lgn = ac.createGain(), g = ac.createGain();
      o.frequency.value = 2900; lfo.frequency.value = 38; lgn.gain.value = 120; lfo.connect(lgn); lgn.connect(o.frequency);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.05, t + 0.02); g.gain.setValueAtTime(0.05, t + lg); g.gain.linearRampToValueAtTime(0, t + lg + 0.05);
      o.connect(g); g.connect(ac.destination); o.start(t); lfo.start(t); o.stop(t + lg + 0.1); lfo.stop(t + lg + 0.1); } }
  function somChute() { if (!somEst) return; const ac = somEst.ctx, t = ac.currentTime, o = ac.createOscillator(), g = ac.createGain();
    o.frequency.setValueAtTime(170, t); o.frequency.exponentialRampToValueAtTime(50, t + 0.12); g.gain.setValueAtTime(0.22, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.15);
    o.connect(g); g.connect(ac.destination); o.start(t); o.stop(t + 0.17); }
  // ---------- placa: artilheiros, pênaltis e construtores ----------
  async function abrirPlacaEstadio() {
    refazerJanela = abrirPlacaEstadio;
    j2("🏟️ Estádio do Avaí", "Construído pela ilha inteira (1000 tijolos) e aberto em 04/12/2026! ⚽ Gol na pelada: +3 🪙 (até 10 gols pagos por dia). 🥅 Pênalti convertido: +1 🪙 (até 20 por dia).");
    const ul = $("j2-lista"); ul.replaceChildren(linha("⏳ carregando...", []));
    let rk = null; try { if (sb) { const r = await sb.rpc("ranking_estadio"); if (!r.error) rk = r.data; } } catch (e) { }
    await lerConstrutores();
    ul.replaceChildren();
    const nomeDe = i => (porInsta[(i || "").toLowerCase()] || {}).nome || i, med = ["🥇", "🥈", "🥉", "4º", "5º"];
    const sec = t => { const li = document.createElement("li"); li.style.cssText = "color:#ffcd50;font-weight:bold;padding-top:10px"; li.textContent = t; ul.append(li); };
    sec("⚽ ARTILHEIROS DA SEMANA"); const a = (rk && rk.artilheiros) || [];
    if (!a.length) ul.append(linha("   ninguém marcou ainda: seja o primeiro!", [])); a.forEach((x, k) => ul.append(linha(`${med[k]} ${nomeDe(x.insta)} · ${x.gols} gol${x.gols > 1 ? "s" : ""}`, [])));
    sec("🥅 PÊNALTIS: GOLS SEGUIDOS (semana)"); const p = (rk && rk.penaltis) || [];
    if (!p.length) ul.append(linha(`   ninguém ainda · seu recorde neste aparelho: ${recordePenal}`, [])); p.forEach((x, k) => ul.append(linha(`${med[k]} ${nomeDe(x.insta)} · ${x.penal} seguidos`, [])));
    sec("🧱 QUEM MAIS CONSTRUIU O ESTÁDIO"); (construtores || []).forEach((x, k) => ul.append(linha(`${med[k]} ${nomeDe(x.insta)} · ${x.tijolos} tijolos`, [])));
  }
  // ---------- 🥅 DESAFIO DE PÊNALTIS: quantos gols seguidos você faz? ----------
  async function comecarPenal() {
    if (pelada) sairPelada(true);
    penal = { gols: 0, fase: "mirar", ax: 0.5, ay: 0.5, fa: 0, fb: 0, gk: 0.5, gkAlvo: 0.5, msg: "🎯 Toque na tela para escolher o CANTO", msgAte: performance.now() + 3000, oficial: false };
    alvo = null; trab = null; sentado = null;
    if (logado()) { const { error } = await sb.rpc("comecar_penaltis"); if (penal) penal.oficial = !error; if (error) avisar("⚠️ " + erroImersao(error) + " (vale como treino)", 4000); }
  }
  function toquePenal() {
    const f = penal; if (!f) return; const agora = performance.now();
    if (f.fase === "mirar") { f.fase = "altura"; f.msg = "⬆️ Agora a ALTURA: toque de novo!"; f.msgAte = agora + 2500; return; }
    if (f.fase === "altura") {
      f.fase = "voo"; f.t0 = agora; somChute();
      const pAcerta = Math.min(0.8, 0.3 + f.gols * 0.07);
      f.gkAlvo = Math.random() < pAcerta ? clampE(f.ax, 0.08, 0.92) : (f.ax < 0.5 ? 0.6 + Math.random() * 0.32 : 0.08 + Math.random() * 0.32);
      const alc = 0.2 - (f.ay > 0.72 ? 0.07 : 0) - (Math.min(f.ax, 1 - f.ax) < 0.12 ? 0.05 : 0) + Math.min(0.06, f.gols * 0.008);
      f.res = f.ax < 0 || f.ax > 1 ? "fora" : f.ay > 1 ? "alto" : Math.abs(f.gkAlvo - f.ax) < alc ? "defesa" : "gol";
      return; }
    if (f.fase === "fim" && agora - f.fimEm > 900) comecarPenal();
  }
  async function fimPenal() {
    const f = penal; f.fase = "fim"; f.fimEm = performance.now();
    if (f.gols > recordePenal) { recordePenal = f.gols; localStorage.setItem("ilha_penal_rec", recordePenal); }
    f.resumo = `${f.gols} gol${f.gols === 1 ? "" : "s"} seguido${f.gols === 1 ? "" : "s"} · seu recorde: ${recordePenal}`;
    if (f.oficial && f.gols > 0) { try { const { data, error } = await sb.rpc("fim_penaltis", { p_gols: f.gols });
      if (!error && data) { f.resumo = `${data.gols} gols · recorde da semana: ${data.recorde} 🏆` + (data.ganho > 0 ? ` · +${fmt(data.ganho)} 🪙` : "");
        if (data.moedas !== undefined && data.moedas !== null) { moedas = Number(data.moedas); hud(); } } } catch (e) { } }
    else if (!logado() && modoDemo() && f.gols > 0) { moedas = Math.round((moedas + f.gols) * 100) / 100; localStorage.setItem("ilha_moedas_demo", moedas); hud(); f.resumo += ` · +${f.gols} 🪙`; }
  }
  function desenharPenal(dt, agora) {
    const f = penal, Wt = tela.width, Ht = tela.height, t = agora / 1000;
    const gw = Math.min(Wt * 0.84, 560), gh = gw * 0.36, gx0 = (Wt - gw) / 2, gyB = Ht * 0.5, gyT = gyB - gh, hz = gyB - gh * 0.45;
    const ceu = ctx.createLinearGradient(0, 0, 0, hz); ceu.addColorStop(0, "#050a22"); ceu.addColorStop(1, "#18275e"); ctx.fillStyle = ceu; ctx.fillRect(0, 0, Wt, hz);
    for (const x of [Wt * 0.08, Wt * 0.92]) { ctx.fillStyle = "#fff8d0"; ctx.fillRect(x - 22, 18, 44, 14); ctx.fillStyle = "#fff8d018"; ctx.beginPath(); ctx.moveTo(x - 22, 32); ctx.lineTo(x + 22, 32); ctx.lineTo(Wt / 2 + (x - Wt / 2) * 0.2 + 80, Ht); ctx.lineTo(Wt / 2 + (x - Wt / 2) * 0.2 - 80, Ht); ctx.fill(); }
    const festa = f.fase === "gol" || (f.festa && agora < f.festa);
    let s = 3; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647, cores = ["#2a64d0", "#f0f0f0", "#2a64d0", "#ffcd50", "#e04848"];
    for (let y = hz * 0.28; y < hz - 16; y += 13) for (let x = 4; x < Wt; x += 11) { const ff = rnd() * 6.28, j = festa ? Math.abs(Math.sin(t * 9 + ff)) * 7 : Math.abs(Math.sin(t * 2 + ff)) * 1.5;
      ctx.fillStyle = cores[rnd() * 5 | 0]; ctx.fillRect(x, y - j, 8, 7); ctx.fillStyle = "#e8b890"; ctx.fillRect(x + 1.5, y - j - 5, 5, 5); }
    ctx.fillStyle = "#2a64d0"; ctx.fillRect(0, hz - 16, Wt, 16); ctx.fillStyle = "#ffffff"; ctx.font = "bold 11px monospace"; ctx.textAlign = "center";
    for (let x = 60; x < Wt; x += 200) ctx.fillText("ESTÁDIO DO AVAÍ · ILHA PIXEL", x + 40, hz - 4);
    for (let k = 0; k < 9; k++) { const y0 = hz + (Ht - hz) * Math.pow(k / 9, 1.6), y1 = hz + (Ht - hz) * Math.pow((k + 1) / 9, 1.6); ctx.fillStyle = k % 2 ? "#3c9a3c" : "#46aa46"; ctx.fillRect(0, y0, Wt, y1 - y0 + 1); }
    ctx.strokeStyle = "#ffffffcc"; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(0, gyB + 2); ctx.lineTo(Wt, gyB + 2); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(gx0 - gw * 0.25, gyB + 2); ctx.lineTo(gx0 - gw * 0.6, Ht * 0.78); ctx.moveTo(gx0 + gw * 1.25, gyB + 2); ctx.lineTo(gx0 + gw * 1.6, Ht * 0.78); ctx.lineTo(gx0 - gw * 0.6, Ht * 0.78); ctx.stroke();
    ctx.fillStyle = "#e8eef833"; ctx.fillRect(gx0, gyT, gw, gh); ctx.strokeStyle = "#ffffff55"; ctx.lineWidth = 1;
    for (let x = gx0; x <= gx0 + gw; x += gw / 28) { ctx.beginPath(); ctx.moveTo(x, gyT); ctx.lineTo(x, gyB); ctx.stroke(); }
    for (let y = gyT; y <= gyB; y += gh / 10) { ctx.beginPath(); ctx.moveTo(gx0, y); ctx.lineTo(gx0 + gw, y); ctx.stroke(); }
    const tr = Math.max(5, gw * 0.014); ctx.fillStyle = "#ffffff"; ctx.fillRect(gx0 - tr, gyT - tr, tr, gh + tr); ctx.fillRect(gx0 + gw, gyT - tr, tr, gh + tr); ctx.fillRect(gx0 - tr, gyT - tr, gw + tr * 2, tr);
    // mira
    if (f.fase === "mirar") { f.fa += dt * (1.5 + f.gols * 0.16); f.ax = 0.5 + 0.66 * Math.sin(f.fa); }
    if (f.fase === "altura") { f.fb += dt * (1.9 + f.gols * 0.18); f.ay = Math.max(0.04, 0.6 + 0.62 * Math.sin(f.fb)); }
    const alvoX = gx0 + f.ax * gw, alvoY = f.fase === "mirar" ? gyB - gh * 0.5 : gyB - f.ay * gh;
    // goleiro
    let prog = 0; if (f.fase === "voo" || f.fase === "gol" || f.fase === "fim") prog = Math.min(1, (agora - (f.t0 || agora)) / 420);
    if (f.fase === "mirar" || f.fase === "altura") f.gk = 0.5 + Math.sin(t * 2.2) * 0.05; else f.gk = 0.5 + (f.gkAlvo - 0.5) * prog;
    const cg = Math.max(4, gh / 11.5), gkx = gx0 + f.gk * gw, sobe = (f.fase !== "mirar" && f.fase !== "altura" && f.ay > 0.5 ? Math.sin(prog * Math.PI / 2) * gh * 0.25 : 0);
    ctx.save(); ctx.translate(gkx, gyB - 2 - sobe); ctx.rotate(clampE((f.gkAlvo - 0.5) * 2.6, -1.25, 1.25) * prog);
    boneco(0, 0, cg, { v: { pele: 1, cabelo: 3, roupa: 2 }, ol: 1, b: false, ps: 0, an: false });
    ctx.font = `${Math.round(cg * 2.2)}px sans-serif`; ctx.textAlign = "center"; ctx.fillText("🧤", -cg * 3, -cg * 4.5); ctx.fillText("🧤", cg * 3, -cg * 4.5); ctx.restore();
    // bola
    const bx0 = Wt / 2, by0 = Ht * 0.76, rb0 = Math.max(12, gw * 0.035);
    let bx = bx0, by = by0, rb = rb0;
    if (f.fase === "voo" || f.fase === "gol" || (f.fase === "fim" && f.t0)) {
      const k = Math.min(1, (agora - f.t0) / 600), fx = f.res === "defesa" ? gkx + (f.ax < f.gk ? -1 : 1) * cg * 2 : alvoX, fy = f.res === "defesa" ? gyB - 2 - sobe - cg * 5 : gyB - f.ay * gh;
      bx = bx0 + (fx - bx0) * k; by = by0 + (fy - by0) * k - Math.sin(k * Math.PI) * gh * 0.25; rb = rb0 * (1 - 0.55 * k);
      if (f.fase === "voo" && k >= 1) {
        if (f.res === "gol") { f.gols++; f.fase = "gol"; f.msg = ["⚽ GOOOOOOL!", "⚽ GOLAÇO!", "⚽ NO ÂNGULO!", "⚽ É REDE!"][Math.random() * 4 | 0]; f.msgAte = agora + 1500; f.festa = agora + 1500; somGol();
          setTimeout(() => { if (penal === f && f.fase === "gol") { f.fase = "mirar"; f.t0 = 0; f.msg = `🧤 O goleiro está mais esperto... cobrança nº ${f.gols + 1}!`; f.msgAte = performance.now() + 2200; } }, 1500); }
        else { f.msg = f.res === "defesa" ? "🧤 DEFENDEU O GOLEIRO!" : f.res === "alto" ? "😩 Por cima do travessão!" : "😩 PRA FORA!"; f.msgAte = Infinity; fimPenal(); }
      } }
    ctx.fillStyle = "#0005"; ctx.beginPath(); ctx.ellipse(bx, (f.fase === "mirar" || f.fase === "altura" ? by0 : Math.max(by, gyB)) + rb * 0.8, rb, rb * 0.35, 0, 0, 6.29); ctx.fill();
    ctx.font = `${Math.round(rb * 2)}px sans-serif`; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText("⚽", bx, by); ctx.textBaseline = "alphabetic";
    const c = Math.max(5, Math.round(Wt / 80));
    if (f.fase === "mirar" || f.fase === "altura") boneco(bx0 - c * 5, by0 + c * 6, c, { v: vis, ol: 1, b: false, ps: 0, an: false, tt: minhaTattoo(), ac: meuAcessorio() });
    if (f.fase === "mirar" || f.fase === "altura") {
      ctx.strokeStyle = f.fase === "mirar" ? "#ffcd50" : "#ff5a5a"; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(alvoX, alvoY, 14, 0, 6.29); ctx.moveTo(alvoX - 22, alvoY); ctx.lineTo(alvoX + 22, alvoY); ctx.moveTo(alvoX, alvoY - 22); ctx.lineTo(alvoX, alvoY + 22); ctx.stroke();
      if (f.fase === "altura") { const bxx = Math.min(Wt - 26, gx0 + gw + 18); ctx.fillStyle = "#0b0d1ccc"; ctx.fillRect(bxx, gyT - gh * 0.25, 12, gh * 1.25);
        ctx.fillStyle = f.ay > 1 ? "#ff5a5a" : "#ffcd50"; ctx.fillRect(bxx, gyB - f.ay * gh, 12, f.ay * gh); } }
    // placar e mensagens
    ctx.fillStyle = "#14182ee6"; ctx.fillRect(Wt / 2 - 130, 56, 260, 52); ctx.strokeStyle = "#ffcd50"; ctx.lineWidth = 2; ctx.strokeRect(Wt / 2 - 130, 56, 260, 52);
    ctx.textAlign = "center"; ctx.fillStyle = "#ffcd50"; ctx.font = "bold 20px monospace"; ctx.fillText(`🥅 ${f.gols} seguido${f.gols === 1 ? "" : "s"}`, Wt / 2, 80);
    ctx.fillStyle = "#eef0ff"; ctx.font = "12px monospace"; ctx.fillText(`seu recorde: ${recordePenal} · gol = +1 🪙`, Wt / 2, 99);
    if (agora < f.msgAte || f.fase === "fim") { ctx.font = "bold 17px monospace"; const msg = f.msg || "", w = ctx.measureText(msg).width + 24;
      ctx.fillStyle = "#14182ef0"; ctx.fillRect(Wt / 2 - w / 2, Ht * 0.6 - 24, w, 34); ctx.fillStyle = f.fase === "gol" ? "#ffcd50" : "#eef0ff"; ctx.fillText(msg, Wt / 2, Ht * 0.6);
      if (f.fase === "fim") { ctx.font = "12px monospace"; ctx.fillStyle = "#ffcd50"; ctx.fillText(f.resumo || "", Wt / 2, Ht * 0.6 + 26); ctx.fillStyle = "#eef0ff"; ctx.fillText("toque para tentar de novo", Wt / 2, Ht * 0.6 + 44); } }
  }

  // ---------- botões da imersão (a cada quadro) ----------
  function botoesImersao(agora) {
    botoesVoz(agora); karaokeQuadro(); botoesPrisao();
    document.body.classList.toggle("jogando", !!fute || !!surf || !!cctv || !!penal);
    document.body.classList.toggle("no-estadio", naEstadio());
    $("arcade-sair").hidden = !arcade && !penal;
    if (treinoT && agora - treinoT.t0 >= 60000) terminarTreino();
    const sp = salaPerto();
    $("entrar").hidden = !sp; if (sp) { $("entrar").textContent = sp.txt; $("entrar").onclick = () => entrarSala(sp); }
    $("sair").hidden = !sala || !!fute || estouPreso();
    const pp = pontoPerto();
    $("sala-acao").hidden = !(sentado || pp);
    if (sentado && treinoT) $("sala-acao").textContent = `🏋️ Treinando · ${Math.max(0, Math.ceil((60000 - (agora - treinoT.t0)) / 1000))}s (toque para parar)`;
    else if (sentado && musT) $("sala-acao").textContent = `${musT.e} Na aula · ${Math.max(0, Math.ceil((60000 - (agora - musT.t0)) / 1000))}s (toque para parar)`;
    else if (sentado) $("sala-acao").textContent = aulaT ? `📖 Na aula · ${Math.max(0, Math.ceil((60000 - (agora - aulaT.t0)) / 1000))}s (toque para levantar)` : "🧍 Levantar";
    else if (pp) $("sala-acao").textContent = pp.txt;
    $("sala-acao").onclick = () => { if (sentado) levantar(); else if (pp) fazerPonto(pp); };
    if (aulaT && agora - aulaT.t0 >= 60000) terminarAula();
    if (musT && agora - musT.t0 >= 60000) terminarAulaMusica();
    if (musT && !sentado) pararSomAula();
    if (cctv && !(sentado && sentado.acao === "cameras")) cctv = null;
    $("cctv").hidden = !cctv;
    if (cctv || arcade) { $("sair").hidden = true; $("sala-acao").hidden = true; }
    if (arcade) $("arcade-sair").textContent = arcade.fim ? "✕ Fechar o placar" : "✕ Parar o jogo";
    if (penal) { $("arcade-sair").textContent = "✕ Sair dos pênaltis"; $("sair").hidden = true; $("sala-acao").hidden = true; }
    $("ola").hidden = !(sentado && sentado.acao === "torcer");
    const txtSair = pelada ? "✕ Sair de campo" : "🚪 Sair"; if ($("sair").textContent !== txtSair) $("sair").textContent = txtSair;
    if (pelada && !penal) { const B = est && est.bola, txt = B && Math.hypot(B.x - pos.x, B.y - pos.y) < 3.2 ? "🦶 CHUTAR!" : "⚽ Corra até a bola";
      $("sala-acao").hidden = false; if ($("sala-acao").textContent !== txt) $("sala-acao").textContent = txt; $("sala-acao").onclick = chutar; }
    if (entrega && agora - entrega.t0 > 15 * 60000) { entrega = null; destino = null; avisar("⌛ A entrega demorou demais e foi cancelada. Pegue outra no Escritório.", 4500); }
    $("entrega").hidden = !entrega || !!sala || !!fute;
    if (entrega && !sala) { const dE = Math.hypot(entrega.x - pos.x, entrega.y - pos.y);
      $("entrega").textContent = dE < 10 ? `📦 Entregar para ${entrega.nome}` : `📦 Entrega: ${entrega.nome} · ${Math.round(dE)} m`; }
    if (sentado && sentado.acao === "jogo" && agora > proxGol) { proxGol = agora + 7000 + Math.random() * 6000; avisar(GOLS[Math.random() * GOLS.length | 0], 3000); }
    const no = naObra() && obraAt && !trab;
    $("obra").hidden = !no; if (no) $("obra").textContent = obraAt.pronta ? `${obraAt.emoji} ${obraAt.nome}: PRONTO! 🎉` : `🧱 Obra do ${obraAt.nome.replace(/ da Ilha$/, "")}: ${obraPct()}%`;
    $("surf").hidden = !(naSurf() || surf); if (!$("surf").hidden) $("surf").textContent = surf ? "✕ Sair do surf" : `🏄 Surfar (recorde ${recordeSurf})`;
    $("fute").hidden = !(naRede() || fute); if (!$("fute").hidden) $("fute").textContent = fute ? "✕ Sair do futevôlei" : `🏐 Jogar futevôlei (recorde ${recordeFute})`;
    if (sala || fute) for (const id of ["loja"]) $(id).hidden = true;
    if (sp && sp.id !== "tattoo") $("loja").hidden = true;             // lojas com interior: entra pela porta
  }
  if (modoDemo() && qsDemo.get("sala")) {           // teste no PC: ?demo=...&sala=tattoo (entra direto na sala)
    const id = qsDemo.get("sala"), en = ENTRADAS.find(e => e[1] === id);
    setTimeout(() => { entrarSala({ id, lugar: en ? en[0] : id === "estadio" ? "Obra do Estádio" : "", dono: id === "tattoo" ? "@o_tokyo__" : id === "musica" ? FERNANDO : null });
      const sp = qsDemo.get("salapos"); if (sp) { const [x, y] = sp.split(",").map(Number); pos = { x, y }; } }, 300); }
  if (modoDemo() && qsDemo.get("pos")) setTimeout(() => { const [x, y] = qsDemo.get("pos").split(",").map(Number); pos = { x, y }; }, 300);   // teste: ?demo=...&pos=x,y
  $("sair").onclick = () => pelada ? sairPelada() : sala && sala.id === "terranova" ? comecarTravessia() : sairSala();
  $("ola").onclick = () => puxarOla(false);
  $("cctv").onclick = () => { cctv = null; levantar(); };
  if (modoDemo() && qsDemo.get("entrega")) setTimeout(() => {        // teste/vídeo no PC: entrega já em andamento, perto da casa
    const c = casas.find(x => (x.insta || "").toLowerCase() === qsDemo.get("entrega").toLowerCase());
    if (c) { entrega = { insta: c.insta, nome: c.nome, bairro: c.bairro || "", x: c.bx + 3, y: c.by + 3, t0: performance.now() - 60000 };
      destino = { nome: "Entrega: casa de " + c.nome, x: entrega.x, y: entrega.y, e: "📦", entrega: true }; } }, 400);
  $("entrega").onclick = () => { if (!entrega) return;
    if (Math.hypot(entrega.x - pos.x, entrega.y - pos.y) < 10) fazerEntrega();
    else irPara({ nome: "Entrega: casa de " + entrega.nome, x: entrega.x, y: entrega.y, e: "📦", entrega: true }); };
  $("obra").onclick = abrirObra;
  $("fute").onclick = () => { if (fute) fute = null; else comecarFute(); };
  $("surf").onclick = () => { if (surf) surf = null; else comecarSurf(); };


  // =====================================================================
  // ---------- MAPA DOS LUGARES (🧭): mostra a ilha inteira e uma seta leva até o lugar ----------
  // =====================================================================
  const ICONES = [["Fazenda", "🚜"], ["Catedral", "⛪"], ["Escola", "🏫"], ["Hospital", "🏥"], ["Padaria", "🥖"], ["Pizza", "🍕"], ["Livraria", "📚"], ["Pub", "🤘"],
    ["Avaí", "⚽"], ["Delegacia", "🚔"], ["Academia", "🥋"], ["Eventos", "🎸"], ["Segurança", "🛡️"], ["Entregas", "📦"], ["Canteiro", "🏗️"],
    ["Shopping", "🛍️"], ["Concessionária", "🚗"], ["Lixão", "♻️"], ["Trapiche", "🎣"], ["Barraca", "🐟"], ["Mercado", "🏪"], ["Praça", "🌳"],
    ["Parque", "🦆"], ["Banco", "🏦"], ["Caixa", "🏧"], ["Prefeitura", "🏛️"], ["Quartel", "🚒"], ["Ponte", "🌉"], ["Lagoa", "💧"], ["Tattoo", "🖋️"], ["Futevôlei", "🏐"]];
  const iconeDe = n => (ICONES.find(([k]) => n.includes(k)) || [0, "📍"])[1];
  let destino = null;
  // ---------- 🏠 onde fica a MINHA casa: placa flutuando em cima dela e primeira da lista do 🧭 ----------
  const casaMinha = () => { if (minhaCasa) return minhaCasa;
    const m = modoDemo() && porInsta[meuInsta()]; return m && m.x != null ? { x: m.x / ESC, y: m.y / ESC } : null; };   // demo: &eu=@insta
  function placaCasa(x, y, agora) {
    const t = "🏠 SUA CASA", yy = y - Math.abs(Math.sin(agora / 350)) * 5;
    ctx.font = "bold 12px ui-monospace, monospace"; ctx.textAlign = "center"; const w = ctx.measureText(t).width + 14;
    ctx.fillStyle = "#0e3a1ee8"; ctx.fillRect(x - w / 2, yy - 18, w, 20); ctx.strokeStyle = "#5ee88e"; ctx.lineWidth = 2; ctx.strokeRect(x - w / 2, yy - 18, w, 20);
    ctx.fillStyle = "#5ee88e"; ctx.beginPath(); ctx.moveTo(x - 6, yy + 2); ctx.lineTo(x + 6, yy + 2); ctx.lineTo(x, yy + 9); ctx.fill();
    ctx.fillStyle = "#eaffef"; ctx.fillText(t, x, yy - 4);
  }
  function listaLugares() {
    const vistos = new Set(), out = [];
    for (const l of lugares) {
      if (/^(Praia|Aeroporto|Sul Da Ilha)$|^Terreno/.test(l.nome) || vistos.has(l.nome)) continue;
      vistos.add(l.nome); out.push({ nome: l.nome, x: (l.x0 + l.x1) / 2, y: (l.y0 + l.y1) / 2, e: iconeDe(l.nome), box: [l.x0, l.y0, l.x1, l.y1] });
    }
    out.push({ nome: "Praia dos Surfistas", x: SURF.x, y: SURF.y, e: "🏄" });
    out.push({ nome: "Rede de Futevôlei", x: (REDE.x0 + REDE.x1) / 2, y: REDE.y + 6, e: "🏐" });
    const ev = lugares.find(l => l.nome === "Espaço de Eventos");
    if (ev) out.push({ nome: "Karaokê (no Espaço de Eventos)", x: (ev.x0 + ev.x1) / 2, y: (ev.y0 + ev.y1) / 2 + 2, e: "🎤" });
    const shL = lugares.find(l => l.nome === "Obra do Shopping");
    if (typeof postoAberto === "function" && postoAberto()) out.push({ nome: "🚨 Posto Limpa-Neve", x: POSTO.x, y: POSTO.y + 6, e: "🚜" });
    if (shL) out.push({ nome: "Loja de Roupas (no Shopping)", x: (shL.x0 + shL.x1) / 2, y: shL.y1 + 2, e: "👕" });
    const sh = lugares.find(l => l.nome === "Obra do Shopping");
    if (sh) out.push({ nome: "Cinema (no Shopping)", x: (sh.x0 + sh.x1) / 2, y: (sh.y0 + sh.y1) / 2 + 2, e: "🎬" });
    const mc = casaMinha(); if (mc) out.push({ nome: "Minha casa", x: mc.x, y: mc.y + 5, e: "🏠", minha: true });
    return out;
  }
  function abrirLugares() {
    refazerJanela = null;
    j2("🧭 Lugares da ilha", "Toque num lugar (no mapa ou na lista) e siga a seta amarela na tela. Ela some quando você chega." + (casaMinha() ? " Sua casa é o alfinete verde 🏠 e tem uma placa \"SUA CASA\" em cima dela." : ""));
    $("j2-moedas").textContent = "";
    const ul = $("j2-lista"); ul.replaceChildren();
    const lista = listaLugares(), meu = sala ? sala.mundo : pos;
    // mapa pequeno da ilha
    const fim = Math.min(H, Math.max(...lista.map(l => l.y)) + 30);
    const cv = document.createElement("canvas"), cw = Math.min(380, innerWidth - 60), k = cw / W;
    cv.width = cw; cv.height = Math.round(fim * k); cv.style.cssText = "position:static;inset:auto;width:100%;height:auto;image-rendering:pixelated;border:2px solid #2a3058;display:block;margin:4px 0 8px";
    const g = cv.getContext("2d"); g.imageSmoothingEnabled = false;
    g.drawImage(mapa, 0, 0, W * ESC, fim * ESC, 0, 0, cw, fim * k);
    g.textAlign = "center"; g.textBaseline = "middle";
    for (const l of lista) {               // bolinha clara com o ícone do lugar
      g.fillStyle = "#14182ee0"; g.beginPath(); g.arc(l.x * k, l.y * k, 10, 0, 7); g.fill();
      g.strokeStyle = "#ffcd50"; g.lineWidth = 1.5; g.stroke();
      g.font = '13px "Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", sans-serif'; g.fillStyle = "#fff"; g.fillText(l.e, l.x * k, l.y * k + 1);
    }
    const mcL = lista.find(l => l.minha);
    if (mcL) { const x = mcL.x * k, y = mcL.y * k;                // a casa da pessoa: alfinete verde grande
      g.fillStyle = "#1e8a4a"; g.strokeStyle = "#fff"; g.lineWidth = 2; g.beginPath(); g.arc(x, y, 13, 0, 7); g.fill(); g.stroke();
      g.font = '15px "Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", sans-serif'; g.fillStyle = "#fff"; g.fillText("🏠", x, y + 1);
      g.font = "bold 11px monospace"; g.lineWidth = 3; g.strokeStyle = "#000"; g.strokeText("SUA CASA", x, y - 20); g.fillStyle = "#7dffaa"; g.fillText("SUA CASA", x, y - 20); }
    g.fillStyle = "#ff3a3a"; g.strokeStyle = "#fff"; g.lineWidth = 2;
    g.beginPath(); g.arc(meu.x * k, meu.y * k, 5, 0, 7); g.fill(); g.stroke();
    g.font = "bold 11px monospace"; g.fillStyle = "#fff"; g.fillText("VOCÊ", meu.x * k, meu.y * k - 11);
    cv.onclick = e => { const r = cv.getBoundingClientRect(), x = (e.clientX - r.left) / r.width * cw / k, y = (e.clientY - r.top) / r.height * cv.height / k;
      let m = null, dm = 18 / k; for (const l of lista) { const d = Math.hypot(l.x - x, l.y - y); if (d < dm) { dm = d; m = l; } }
      if (m) irPara(m); };
    const li = document.createElement("li"); li.style.display = "block"; li.append(cv); ul.append(li);
    // lista do mais perto ao mais longe
    lista.map(l => ({ ...l, d: Math.hypot(l.x - meu.x, l.y - meu.y) })).sort((a, b) => (b.minha ? 1 : 0) - (a.minha ? 1 : 0) || a.d - b.d)
      .forEach(l => ul.append(linha(`${l.e} ${l.nome} · ${Math.round(l.d)} m`, [["🧭 Ir", () => irPara(l)]])));
  }
  function irPara(l) {
    destino = l; $("janela2").hidden = true;
    if (sala) sairSala();
    avisar(`🧭 Siga a seta amarela até: ${l.e} ${l.nome}`, 3500);
  }
  function desenharSeta(sx, sy, agora, a3) {   // a3 = direção já calculada na tela (modo 3D)
    if (!destino || sala || fute) return;
    const dx = destino.x - pos.x, dy = destino.y - pos.y, d = Math.hypot(dx, dy);
    const b = destino.box, dr = b ? Math.hypot(Math.max(b[0] - pos.x, 0, pos.x - b[2]), Math.max(b[1] - pos.y, 0, pos.y - b[3])) : d;
    if (dr < 8 && destino.ronda) return proximoPontoRonda();   // ronda: basta encostar no terreno (prédios grandes não têm como chegar no meio)
    if (d < 8) { if (destino.entrega) return; avisar(`📍 Você chegou: ${destino.e} ${destino.nome}!`, 3500); destino = null; return; }
    if (a3 === undefined) sy -= 5 * F;
    const a = a3 === undefined ? Math.atan2(dy, dx) : a3, rr = 44 + Math.sin(agora / 200) * 4, ax = sx + Math.cos(a) * rr, ay = sy + Math.sin(a) * rr;
    ctx.save(); ctx.translate(ax, ay); ctx.rotate(a);
    ctx.fillStyle = "#ffcd50"; ctx.strokeStyle = "#14182e"; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(14, 0); ctx.lineTo(-8, -10); ctx.lineTo(-3, 0); ctx.lineTo(-8, 10); ctx.closePath(); ctx.stroke(); ctx.fill();
    ctx.restore();
    ctx.font = "bold 12px ui-monospace, monospace"; ctx.textAlign = "center";
    const t = `${destino.e} ${Math.round(d)} m`, w = ctx.measureText(t).width + 10, tx = sx + Math.cos(a) * (rr + 30), ty = sy + Math.sin(a) * (rr + 30);
    ctx.fillStyle = "#14182ee6"; ctx.fillRect(tx - w / 2, ty - 10, w, 18); ctx.fillStyle = "#ffcd50"; ctx.fillText(t, tx, ty + 3);
  }
  $("b-lugares").onclick = abrirLugares;

  // =====================================================================
  // ---------- CÂMERAS AO VIVO (Central de Segurança): a ilha em tempo real ----------
  // =====================================================================
  const NOMES_CAM = [["Praça da Figueira", "PRAÇA"], ["Mercado Público", "MERCADO"], ["Barraca do Peixe", "PRAIA"], ["Parque da Lagoa", "PARQUE"],
    ["Ponte da Ilha", "PONTE"], ["Obra do Shopping", "SHOPPING"], ["Obra do Estádio", "ESTÁDIO"], ["Bar do Avaí", "AVAÍ"], ["Trapiche", "TRAPICHE"]];
  let CAMS = null, cctvAreas = [];
  function camsLista() {
    if (CAMS) return CAMS;
    CAMS = NOMES_CAM.map(([n, rot]) => { const l = lugares.find(x => x.nome === n); return l && { rot, x: (l.x0 + l.x1) / 2, y: (l.y0 + l.y1) / 2 }; }).filter(Boolean);
    CAMS.push({ rot: "FUTEVÔLEI", x: (REDE.x0 + REDE.x1) / 2, y: REDE.y + 4 });
    return CAMS;
  }
  function genteNaCam(cam, vw, vh) {
    const n = []; for (const o of outros.values()) { if (o.sa || !nomesOn[o.id]) continue;
      if (Math.abs(o.rx - cam.x) < vw / 2 && Math.abs(o.ry - cam.y) < vh / 2) n.push(o); }
    return n;
  }
  function feed(cam, num, x, y, w, h, agora) {
    const vw = Math.max(w >= 250 ? 90 : 64, 60 * w / h), vh = vw * h / w, k = w / vw, x0 = cam.x - vw / 2, y0 = cam.y - vh / 2;
    ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
    ctx.fillStyle = "#000"; ctx.fillRect(x, y, w, h);
    ctx.drawImage(mapa, x0 * ESC, y0 * ESC, vw * ESC, vh * ESC, x, y, w, h);
    const px = (wx, wy) => [x + (wx - x0) * k, y + (wy - y0) * k];
    for (const b of bichos) if (Math.abs(b.x - cam.x) < vw / 2 && Math.abs(b.y - cam.y) < vh / 2) {
      const [bx, by] = px(b.x, b.y); ctx.font = `${Math.max(10, k * 4)}px sans-serif`; ctx.textAlign = "center"; ctx.fillText(EMOJI[b.tipo] || "🐾", bx, by); }
    for (const p of POMBOS) { if (!pombosLivres[p.id]) continue; const q = posPombo(p, agora);
      if (Math.abs(q.x - cam.x) < vw / 2 && Math.abs(q.y - cam.y) < vh / 2) { const [qx, qy] = px(q.x, q.y); ctx.fillStyle = "#a0a0b0"; ctx.fillRect(qx - k, qy - k, k * 2, k * 1.4); } }
    const gente = genteNaCam(cam, vw, vh), c = Math.max(1.5, k * 0.6);
    for (const o of gente) {
      const [sx, sy] = px(o.rx, o.ry);
      if (o.b) { ctx.fillStyle = "#8c5a32"; ctx.fillRect(sx - 4 * c, sy - c, 8 * c, 2 * c); }
      boneco(sx, sy, c, { v: o.v, ol: o.ol, b: o.b, ps: o.passo, an: o.passo > 0, tt: o.tt, ac: o.ac });
      if (o.p) { ctx.strokeStyle = "#fff"; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(sx + o.ol * 3 * c, sy - 6 * c); ctx.lineTo(sx + o.ol * 9 * c, sy - 2 * c); ctx.stroke(); }
      ctx.font = "bold 10px ui-monospace, monospace"; ctx.textAlign = "center"; ctx.fillStyle = "#000c";
      const nm = nomesOn[o.id].nome, tw = ctx.measureText(nm).width + 6; ctx.fillRect(sx - tw / 2, sy - 9 * c - 14, tw, 12);
      ctx.fillStyle = "#9dff9d"; ctx.fillText(nm, sx, sy - 9 * c - 5);
    }
    ctx.fillStyle = "rgba(0,60,20,0.22)"; ctx.fillRect(x, y, w, h);                       // tom de câmera de segurança
    ctx.fillStyle = "rgba(0,0,0,0.18)"; for (let yy = y; yy < y + h; yy += 3) ctx.fillRect(x, yy, w, 1);
    ctx.fillStyle = "#000a"; ctx.fillRect(x, y, w, 16);
    ctx.font = "bold 10px ui-monospace, monospace"; ctx.textAlign = "left"; ctx.fillStyle = "#e8ffe8";
    ctx.fillText(`CAM ${num} · ${cam.rot}`, x + 4, y + 11);
    const hr = new Date().toLocaleTimeString("pt-BR"); ctx.textAlign = "right"; ctx.fillText(hr, x + w - 4, y + 11);
    if (Math.floor(agora / 600) % 2) { ctx.fillStyle = "#ff3a3a"; ctx.beginPath(); ctx.arc(x + 8, y + h - 9, 4, 0, 7); ctx.fill();
      ctx.fillStyle = "#fff"; ctx.textAlign = "left"; ctx.fillText("REC", x + 15, y + h - 5); }
    if (gente.length) { ctx.textAlign = "right"; ctx.fillStyle = "#9dff9d"; ctx.fillText(`👥 ${gente.length}`, x + w - 4, y + h - 5); }
    ctx.restore();
    ctx.strokeStyle = gente.length ? "#9dff9d" : "#3a4a3a"; ctx.lineWidth = 2; ctx.strokeRect(x + 1, y + 1, w - 2, h - 2);
  }
  function desenharCCTV(agora) {
    const cams = camsLista(), Wt = tela.width, Ht = tela.height, top = 56, base = Ht - 80;
    ctx.fillStyle = "#050806"; ctx.fillRect(0, 0, Wt, Ht);
    const total = cams.reduce((a, cm) => a + genteNaCam(cm, 70, 90).length, 0);
    ctx.font = "bold 13px ui-monospace, monospace"; ctx.textAlign = "center"; ctx.fillStyle = "#9dff9d";
    ctx.fillText(`📹 CÂMERAS AO VIVO · ${nOnline()} online`, Wt / 2, top + 16);
    cctvAreas = [];
    if (cctv.zoom !== null) {
      const cam = cams[cctv.zoom], h = base - top - 30;
      feed(cam, cctv.zoom + 1, 8, top + 26, Wt - 16, h, agora); cctvAreas.push({ x: 0, y: top + 26, w: Wt, h, ir: "grade" });
      ctx.fillStyle = "#9dff9d"; ctx.font = "12px ui-monospace, monospace"; ctx.fillText("toque para voltar às 4 câmeras", Wt / 2, base + 8);
      return;
    }
    const porPag = 4, pags = Math.ceil(cams.length / porPag), ini = (cctv.pag % pags) * porPag;
    ctx.fillText("◀", 22, top + 16); ctx.fillText("▶", Wt - 22, top + 16);
    cctvAreas.push({ x: 0, y: top, w: 60, h: 26, ir: "ant" }, { x: Wt - 60, y: top, w: 60, h: 26, ir: "prox" });
    const gw = (Wt - 24) / 2, gh = (base - top - 40) / 2;
    for (let k = 0; k < porPag && ini + k < cams.length; k++) {
      const x = 8 + (k % 2) * (gw + 8), y = top + 28 + Math.floor(k / 2) * (gh + 8);
      feed(cams[ini + k], ini + k + 1, x, y, gw, gh, agora); cctvAreas.push({ x, y, w: gw, h: gh, ir: ini + k });
    }
    ctx.fillStyle = "#9dff9d"; ctx.font = "12px ui-monospace, monospace"; ctx.textAlign = "center";
    ctx.fillText(`página ${cctv.pag % pags + 1} de ${pags} · ${total ? total + " morador(es) nas câmeras" : "ninguém nas câmeras agora"}`, Wt / 2, base + 8);
  }
  function toqueCCTV(x, y) {
    const a = cctvAreas.find(r => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h); if (!a) return;
    if (a.ir === "ant") cctv.pag = (cctv.pag + Math.ceil(camsLista().length / 4) - 1) % Math.ceil(camsLista().length / 4);
    else if (a.ir === "prox") cctv.pag++;
    else if (a.ir === "grade") cctv.zoom = null;
    else cctv.zoom = a.ir;
  }

  // =====================================================================
  // ---------- CINEMA do Shopping e KARAOKÊ do palco (vídeos do YouTube, domínio público) ----------
  // =====================================================================
  // filmes e karaokês publicados pelos donos dos direitos (Europa Filmes, Museu Mazzaropi, Canal Brasil, Zoom Karaoke, Party Tyme Karaokê)
  const FILMES = [
    { nome: "Muita Calma Nessa Hora (2010)", desc: "comédia · praia e confusão", yt: "BnZykHTFgnI" },
    { nome: "Ó Paí Ó (2007)", desc: "comédia baiana com Lázaro Ramos", yt: "KZJ0yHf5-pk" },
    { nome: "O Diário de Tati (2012)", desc: "comédia adolescente", yt: "Txi5SOYgnkY" },
    { nome: "Entrando Numa Roubada (2015)", desc: "comédia de ação", yt: "hLHBKC04T8c" },
    { nome: "Vendo ou Alugo (2013)", desc: "comédia carioca", yt: "QA1N2CEi9a8" },
    { nome: "Magal e os Formigas (2016)", desc: "comédia", yt: "E4Bd21MNRAM" },
    { nome: "Uma Aventura do Zico (1998)", desc: "comédia com o Zico ⚽", yt: "dWMdwbPR50M" },
    { nome: "Os Três Cangaceiros (1961)", desc: "comédia clássica", yt: "XnECqg-jRwQ" },
    { nome: "Jeca Contra o Capeta · Mazzaropi (1975)", desc: "comédia caipira clássica", yt: "TXxFzjcNxqs" },
    { nome: "Casinha Pequenina · Mazzaropi (1963)", desc: "comédia caipira clássica", yt: "I9OugTbIBhU" },
  ];
  const PRECO_CINEMA = 10, PRECO_VIP = 20;
  // Sala VIP sem propaganda: animações de licença livre da Blender Studio, no site de vídeos da própria Blender (sem anúncios)
  const FILMES_VIP = [
    { nome: "Wing It! (2023)", desc: "um gato, um cachorro e um foguete caseiro", bl: "bd0084a5-1d26-4816-ab5e-1bad9e2fb990" },
    { nome: "Charge (2022)", desc: "ação num futuro sem energia", bl: "04da454b-9893-4184-98f3-248d00625efe" },
    { nome: "Sprite Fright (2021)", desc: "terror e comédia na floresta", bl: "a69d68a5-a0e0-4a80-9d66-49f093c97aaf" },
    { nome: "Coffee Run (2020)", desc: "a corrida mais doida pelo café", bl: "ff8fe61b-026f-4f07-b66b-2a790d6f6ab1" },
    { nome: "Spring (2019)", desc: "fantasia nas montanhas", bl: "3d95fb3d-c866-42c8-9db1-fe82f48ccb95" },
    { nome: "Agent 327: Operação Barbearia (2017)", desc: "espião trapalhão", bl: "264ff760-803e-430e-8d81-15648e904183" },
    { nome: "Cosmos Laundromat (2015)", desc: "uma ovelha e um vendedor misterioso", bl: "f507dfdc-e73e-45a4-9778-d758cbe1ce96" },
    { nome: "Big Buck Bunny 4K", desc: "o coelho gigante contra os valentões", bl: "6402b77c-b61f-4a06-96ca-c8420a2becf4" },
  ];
  const KARAOKE = [
    { nome: "Evidências · Chitãozinho & Xororó", yt: "K43BHoNhUHI" }, { nome: "Há Tempos · Legião Urbana", yt: "LFFdF2Khoz0" },
    { nome: "Índios · Legião Urbana", yt: "W-taEu-fb48" }, { nome: "Exagerado · Cazuza", yt: "0sXPSndsfWs" },
    { nome: "Primavera · Tim Maia", yt: "JQsiNtjhJdE" }, { nome: "Garota Nacional · Skank", yt: "X6r8ZdUMXc8" },
    { nome: "Vira Vira · Mamonas Assassinas", yt: "ia-z7la-nxA" }, { nome: "Chopis Centis · Mamonas Assassinas", yt: "U0PTGEYShzY" },
    { nome: "W Brasil · Jorge Ben Jor", yt: "g_wkKrLZkiM" }, { nome: "Fio Maravilha · Jorge Ben Jor", yt: "B_0SzhJTXY4" },
    { nome: "Debaixo dos Caracóis · Roberto Carlos", yt: "KCkmcJ6nBqs" },
    { nome: "Bohemian Rhapsody · Queen", yt: "yvEcMrstp80" }, { nome: "Livin' on a Prayer · Bon Jovi", yt: "CvQn4tv7ftc" },
    { nome: "Dancing Queen · ABBA", yt: "a3vO3thiYV4" }, { nome: "I Will Survive · Gloria Gaynor", yt: "ehqhfZvaPNM" },
    { nome: "Don't Stop Believin' · Journey", yt: "gzsSSqAN-jI" }, { nome: "Hey Jude · The Beatles", yt: "9bZTdq3kW4E" },
    { nome: "Imagine · John Lennon", yt: "Adb4fbt4Y0g" }, { nome: "Sweet Caroline · Neil Diamond", yt: "4Vgstvv3u1M" },
    { nome: "I Want It That Way · Backstreet Boys", yt: "Jour9Cxc8xM" },
    // pedidas pelos moradores (04/12): canais de karaokê com o embed liberado (o usuário aprovou)
    { nome: "Meu Cenário · Flávio José", yt: "67kNuWaOtnU" },
    { nome: "A Natureza das Coisas · Flávio José", yt: "Gt-Ia4PQULg" },
    { nome: "Espumas ao Vento · Flávio José", yt: "_ADJ4KXKM5g" },
    { nome: "Naquela Mesa · Nelson Gonçalves", yt: "6D1VoN4KhuA" },
    { nome: "Final Feliz · Jorge Vercillo", yt: "OUUBNGps-34" },
    { nome: "Sensível Demais · Jorge Vercillo", yt: "7gA-vwObwgg" },
    { nome: "Pé na Areia · Diogo Nogueira", yt: "_8GYiAF6lNg" },
    { nome: "Espelho · Diogo Nogueira", yt: "ZXgW8E6gRlo" },
    { nome: "Drão · Gilberto Gil", yt: "rYsSzh-vQ7A" },
    { nome: "Sozinho · Caetano Veloso", yt: "gktA6xDOnx0" },
    { nome: "Qualquer Coisa · Caetano Veloso", yt: "7F3Igk208U8" },
    { nome: "Desde que o Samba é Samba · Caetano Veloso", yt: "M5ZJNyfjPOs" },
    { nome: "Força Estranha · Caetano Veloso", yt: "kuNE5aypZ0w" },
    { nome: "Cajuína · Caetano Veloso", yt: "6R0aob2XmFQ" },
    { nome: "Sampa · Caetano Veloso", yt: "potx8eQqd4Y" },
    { nome: "Menino do Rio · Caetano Veloso", yt: "2RRP_p1jM8s" },
    { nome: "Quem Sabe Isso Quer Dizer Amor · Milton Nascimento", yt: "eDTMo9WMhhM" },
    { nome: "Meu Lugar · Arlindo Cruz", yt: "1D5HgvXw6qk" },
    { nome: "Disritmia · Martinho da Vila", yt: "J0UEf0HuajQ" },
    { nome: "Não Deixe o Samba Morrer · Alcione", yt: "UWfHhlslf1A" },
    { nome: "Casinha de Sapê · Tim Maia", yt: "_wTrK30WKIA" },
    { nome: "Você · Tim Maia", yt: "8TMtpQWLEt4" },
    { nome: "Me Dê Motivo · Tim Maia", yt: "Ho89waUWJjA" },
    { nome: "Um Girassol da Cor do Seu Cabelo · Lô Borges", yt: "aH1WTz-6vDg" },
    { nome: "Homem com H · Ney Matogrosso", yt: "mtauJe8HV6Q" },
    { nome: "Ex-Amor · Ney Matogrosso", yt: "dXWxoIOHBMY" }
  ];
  function abrirTelao(titulo, yt, rodape, emo, blender, inicio) {
    $("telao-titulo").textContent = titulo; $("telao-rodape").textContent = rodape || "";
    $("telao-frame").src = blender ? `https://video.blender.org/videos/embed/${blender}?autoplay=1&warningTitle=0&p2p=0&peertubeLink=0`
      : `https://www.youtube-nocookie.com/embed/${yt}?autoplay=1&rel=0&playsinline=1&modestbranding=1&hl=pt&cc_lang_pref=pt&cc_load_policy=1${inicio > 0 ? "&start=" + Math.floor(inicio) : ""}`;
    $("telao").hidden = false; atividade = { e: emo, ate: Infinity }; forcar = true;
  }
  function fecharTelao() { if (cantando) desligarMic();
    if (karaokeMeu) { karaokeMeu = null; mandarVoz("kar-fim", { id: souId() }); }                 // cantor fechou: a música para para a sala
    if (telaoOuvinte) { karaokeFechado = telaoOuvinte.id + telaoOuvinte.yt; telaoOuvinte = null; }   // ouvinte fechou: não reabre sozinho
    $("telao-frame").src = "about:blank"; $("telao").hidden = true; if (atividade && atividade.ate === Infinity) atividade = null; forcar = true; }
  $("fechar-telao").onclick = fecharTelao;
  function abrirCinema(emCasa) {
    refazerJanela = null;
    j2(emCasa ? "🎬 Home cinema" : "🎬 Cinema do Shopping", emCasa ? "No cinema de casa os filmes são de graça! 🍿" : `Filmes brasileiros completos, liberados pelos donos (Europa Filmes, Museu Mazzaropi e Canal Brasil). Ingresso: ${PRECO_CINEMA} 🪙 por sessão · vendas para a moderação 🍿`);
    const ul = $("j2-lista"); ul.replaceChildren();
    if (emCasa) { for (const f of FILMES) ul.append(linha(`🎞️ ${f.nome} · ${f.desc}`, [["▶ Assistir", async () => { $("janela2").hidden = true; abrirTelao(`🎬 ${f.nome}`, f.yt, "Sessão em casa 🍿", "🍿"); }]]));
      ul.append(linha("⭐ SEM PROPAGANDA", []));
      for (const f of FILMES_VIP) ul.append(linha(`⭐ ${f.nome} · ${f.desc}`, [["▶ Assistir", async () => { $("janela2").hidden = true; abrirTelao(`⭐ ${f.nome}`, null, "Sessão em casa, sem propaganda 🍿", "🍿", f.bl); }]]));
      return; }
    ul.append(linha(`⭐ SALA VIP · SEM PROPAGANDA · ${PRECO_VIP} 🪙 (animações recentes, licença livre)`, []));
    for (const f of FILMES_VIP) ul.append(linha(`⭐ ${f.nome} · ${f.desc}`, [[`▶ ${PRECO_VIP} 🪙`, async () => {
      if (logado()) { const { data, error } = await sb.rpc("comprar", { p_id: "cin_vip" }); if (error) throw error; moedas = Number(data);
        sb.rpc("descartar", { p_item: "Ingresso VIP sem propaganda", p_qtd: 1 }).then(() => lerMochila()); }
      else if (modoDemo()) { if (moedas < PRECO_VIP) throw new Error("SEM_MOEDAS"); moedas -= PRECO_VIP; localStorage.setItem("ilha_moedas_demo", moedas); }
      else throw new Error("ENTRE");
      $("janela2").hidden = true; hud();
      abrirTelao(`⭐ ${f.nome}`, null, "Sala VIP: sem propaganda! 🍿 Feche o telão para voltar ao Shopping.", "🍿", f.bl); }]]));
    ul.append(linha(`🎟️ SESSÃO COMUM · ${PRECO_CINEMA} 🪙 (filmes brasileiros completos, com a propaganda do YouTube)`, []));
    for (const f of FILMES) ul.append(linha(`🎞️ ${f.nome} · ${f.desc}`, [[`▶ ${PRECO_CINEMA} 🪙`, async () => {
      if (logado()) { const { data, error } = await sb.rpc("comprar", { p_id: "cin_ingresso" }); if (error) throw error; moedas = Number(data);
        sb.rpc("descartar", { p_item: "Ingresso de cinema", p_qtd: 1 }).then(() => lerMochila()); }
      else if (modoDemo()) { if (moedas < PRECO_CINEMA) throw new Error("SEM_MOEDAS"); moedas -= PRECO_CINEMA; localStorage.setItem("ilha_moedas_demo", moedas); }
      else throw new Error("ENTRE");
      $("janela2").hidden = true; hud();
      abrirTelao(`🎬 ${f.nome}`, f.yt, "Bom filme! 🍿 Feche o telão para voltar ao Shopping.", "🍿"); }]]));
  }
  function abrirKaraoke() {
    refazerJanela = null;
    j2("🎤 Karaokê do Palco", "Clássicos brasileiros e internacionais em versão karaokê (canais licenciados de karaokê). Quem estiver no Espaço de Eventos vê você cantando! 🎶");
    const ul = $("j2-lista"); ul.replaceChildren();
    for (const k of KARAOKE) ul.append(linha(`🎵 ${k.nome}`, [["🎤 Cantar", async () => {
      if (sala && sala.id === "eventos" && karaokeOutro())                                       // 11/12: uma música por vez no palco
        return avisar(`🎤 O palco está ocupado: ${nomeDe(karaokeSala.id)} está cantando ${karaokeSala.k.nome.split(" · ")[0]}. Espere a vez!`, 4500);
      $("janela2").hidden = true; musicaAtual = k.nome; if (cantando) { cantando.musica = k.nome; anunciarMic(); }
      telaoOuvinte = null;
      if (sala && sala.id === "eventos" && souId()) { karaokeMeu = { yt: k.yt, t0: Date.now() }; anunciarKaraoke(); }
      abrirTelao(`🎤 ${k.nome}`, k.yt, sala && sala.id === "eventos" ? "🔊 A música está tocando para todo mundo no Espaço de Eventos! Toque em 🎙️ para cantar AO VIVO (nada é gravado)." : naSalaEventos() ? "Toque em 🎙️ para cantar AO VIVO (nada é gravado)." : "Solta a voz! 🎶", "🎤"); }]]));
  }
  // ---------- 11/12: a música escolhida pelo cantor toca para todo mundo no Espaço de Eventos ----------
  let karaokeMeu = null, karaokeSala = null, telaoOuvinte = null, karaokeFechado = "";
  const KAR_MAX = 9 * 60 * 1000;                                   // nenhuma música passa de 9 min: depois disso para de anunciar
  const karaokeOutro = () => !!(karaokeSala && karaokeSala.id !== souId() && Date.now() - karaokeSala.ts < 12000);
  function anunciarKaraoke() {
    if (!karaokeMeu) return;
    if (!sala || sala.id !== "eventos" || Date.now() - karaokeMeu.t0 > KAR_MAX) { karaokeMeu = null; return mandarVoz("kar-fim", { id: souId() }); }
    mandarVoz("kar", { id: souId(), yt: karaokeMeu.yt, seg: Math.floor((Date.now() - karaokeMeu.t0) / 1000), n: TESTE ? nome : undefined });
  }
  setInterval(anunciarKaraoke, 4000);
  function aoKaraoke(m) {
    if (!m || !idValido(m.id) || m.id === souId() || banidos.has(m.id)) return;
    const k = KARAOKE.find(x => x.yt === m.yt); if (!k) return;                  // só músicas da lista do karaokê
    resolverNome(m.id, m);
    const seg = Math.max(0, Math.min(KAR_MAX / 1000, Number(m.seg) || 0));
    if (karaokeSala && karaokeSala.id !== m.id && Date.now() - karaokeSala.ts < 12000) return;   // o primeiro que começou fica com o palco
    karaokeSala = { id: m.id, k, yt: k.yt, inicio: Date.now() - seg * 1000, ts: Date.now() };
    ouvirKaraoke(false);
  }
  function ouvirKaraoke(pediu) {                                     // abre o telão do ouvinte já no ponto certo da música
    if (!karaokeSala || !sala || sala.id !== "eventos" || karaokeMeu) return;
    if (telaoOuvinte && telaoOuvinte.id === karaokeSala.id && telaoOuvinte.yt === karaokeSala.yt) return;
    if (!pediu && (karaokeFechado === karaokeSala.id + karaokeSala.yt || !$("telao").hidden)) return;
    const seg = (Date.now() - karaokeSala.inicio) / 1000;
    abrirTelao(`🎤 ${nomeDe(karaokeSala.id)} está cantando: ${karaokeSala.k.nome}`, karaokeSala.yt,
      "🔊 Você está na plateia do Espaço de Eventos. Pode fechar o telão: dá para voltar no botão 📺.", "🎶", null, seg);
    telaoOuvinte = { id: karaokeSala.id, yt: karaokeSala.yt }; karaokeFechado = "";
  }
  function karaokeQuadro() {                                         // a cada quadro: fecha o telão do ouvinte se a música acabou ou ele saiu
    if (karaokeSala && Date.now() - karaokeSala.ts > 12000) karaokeSala = null;
    if (telaoOuvinte && (!sala || sala.id !== "eventos" || !karaokeSala || karaokeSala.id !== telaoOuvinte.id || karaokeSala.yt !== telaoOuvinte.yt)) {
      telaoOuvinte = null; $("telao-frame").src = "about:blank"; $("telao").hidden = true; if (atividade && atividade.e === "🎶") atividade = null; forcar = true;
      if (karaokeSala && sala && sala.id === "eventos") ouvirKaraoke(false); }
    const b = $("kar-ver"), mostra = !!(karaokeSala && sala && sala.id === "eventos" && !karaokeMeu && !telaoOuvinte);
    b.hidden = !mostra; if (mostra) b.textContent = `📺 Ouvir a música de ${nomeDe(karaokeSala.id)} (${karaokeSala.k.nome.split(" · ")[0]})`;
  }
  $("kar-ver").onclick = () => ouvirKaraoke(true);
  if (modoDemo()) window.__kar = () => ({ meu: karaokeMeu, sala: karaokeSala && { id: karaokeSala.id, yt: karaokeSala.yt, seg: Math.round((Date.now() - karaokeSala.inicio) / 1000) }, ouvinte: telaoOuvinte, src: $("telao-frame").src });

  // =====================================================================
  // ---------- CASAS, SOBRADOS E PRÉDIOS POR DENTRO: andares, reformas, convites ----------
  // =====================================================================
  const ANDARES = window.ANDARES || {}, TIPOS_ANDAR = window.TIPOS_ANDAR || [];
  let andaresDe = {}, convidadoDe = new Set(), meusConvidados = [];
  async function lerAndares() {
    const eu = meuInsta();
    if (sb) { const r = await sb.from("casa_andares").select("insta,andar,tipo");
      if (!r.error) { const m = {}; r.data.forEach(x => { const k = x.insta.toLowerCase(); (m[k] = m[k] || {})[x.andar] = x.tipo; }); andaresDe = m; }
      if (eu) { const c = await sb.from("casa_convidados").select("dono,convidado").or(`convidado.eq."${eu}",dono.eq."${eu}"`);
        if (!c.error) { convidadoDe = new Set(c.data.filter(x => x.convidado === eu).map(x => x.dono.toLowerCase())); meusConvidados = c.data.filter(x => x.dono === eu).map(x => x.convidado); } } }
    if (modoDemo()) { const d = JSON.parse(localStorage.getItem("ilha_andares_demo") || "{}"); if (Object.keys(d).length) andaresDe[meuInsta()] = d; }
  }
  lerAndares(); setInterval(lerAndares, 90000);
  const maxAndar = ins => { const nv = niveis[ins] || 1; return nv >= 3 ? 4 : nv === 2 ? 1 : 0; };
  function irAndar(ins, nomeDono, n, novo) {
    const tipo = n === 0 ? "terreo" : (andaresDe[ins] || {})[n] || "obra", base = ANDARES[tipo];
    if ((tipo === "escola_musica" || (n === 0 && ins === FERNANDO)) && SALAS.musica) {   // o térreo do prédio do Fernando É a Escola de Música                                // 11/12: a Escola de Música é um andar do prédio do Fernando
      const mundo = novo || !sala ? { x: pos.x, y: pos.y } : sala.mundo, def = SALAS.musica;
      sala = { id: "musica", def, lugar: "", dono: FERNANDO, casa: { insta: ins, nome: nomeDono, andar: n, tipo }, mundo };
      pos = { x: 10, y: 40 }; alvo = null; dirigindo = false; sentado = null; atividade = null; aulaT = null; treinoT = null; arcade = null; forcar = true;
      return avisar(n === 0 ? "🎵 Térreo: Escola de Música" : `🛗 ${n}º andar: 🎵 Escola de Música`, 2500); }
    if (!base) return;
    const def = { ...base, nome: (n === 0 ? base.nome : `${n}º andar · ${base.nome}`) + ` de ${nomeDono}` };
    const mundo = novo || !sala ? { x: pos.x, y: pos.y } : sala.mundo;
    sala = { id: `casa:${ins}:${n}`, def, lugar: "", dono: ins, casa: { insta: ins, nome: nomeDono, andar: n, tipo }, mundo };
    pos = { x: 55, y: 19 }; alvo = null; dirigindo = false; sentado = null; atividade = null; aulaT = null; treinoT = null; arcade = null; forcar = true;
    avisar(n === 0 ? `🏠 Você entrou: ${def.nome}` : tipo === "obra" && ins === meuInsta() ? `🛗 ${n}º andar em obra: ande até o meio da sala (🏗️) e toque em "Reformar este andar" para escolher o que construir` : `🛗 ${n}º andar: ${base.nome}`, tipo === "obra" ? 6000 : 2500);
  }
  function abrirElevador() {
    const c = sala.casa, mx = maxAndar(c.insta); refazerJanela = null;
    j2("🛗 Elevador", mx ? (c.insta === meuInsta() ? "Os andares em obra você reforma do jeito que quiser. Cada reforma custa moedas, que saem de circulação." : "Andares do imóvel.")
      : "Esta casa só tem o térreo. Vire sobrado (1 andar) ou prédio (4 andares) com o botão 🏗️ perto de casa!");
    const ul = $("j2-lista"); ul.replaceChildren();
    for (let n = 0; n <= mx; n++) {
      const t = n === 0 ? "terreo" : (andaresDe[c.insta] || {})[n] || "obra", info = TIPOS_ANDAR.find(x => x[0] === t);
      const rot = n === 0 ? (c.insta === FERNANDO && SALAS.musica ? "🏠 Térreo · 🎵 Escola de Música" : "🏠 Térreo · Sala de estar") : `${n}º andar · ${info ? info[1] : "🏗️ em obra"}`;
      const bts = n === c.andar ? [] : [["Ir", () => { $("janela2").hidden = true; irAndar(c.insta, c.nome, n); }]];
      if (n > 0 && c.insta === meuInsta()) bts.push([t === "obra" ? "🏗️ Construir" : "🔁 Trocar", () => abrirReforma(n)]);   // 11/12: comprar o andar direto do elevador
      ul.append(linha(rot + (n === c.andar ? " (você está aqui)" : ""), bts));
    }
  }
  function abrirReforma(nAndar) {
    const c = { ...sala.casa, andar: typeof nAndar === "number" ? nAndar : sala.casa.andar }; refazerJanela = () => abrirReforma(c.andar);
    j2(`🏗️ Reformar o ${c.andar}º andar`, "Escolha o que vai ter neste andar. Dá para trocar depois (pagando a nova reforma). O dinheiro da reforma sai de circulação.");
    const ul = $("j2-lista"); ul.replaceChildren();
    const EXC = window.ANDAR_EXCLUSIVO || {};
    for (const [tipo, nome, preco, desc] of TIPOS_ANDAR.filter(t => !EXC[t[0]] || EXC[t[0]] === c.insta).sort((a, b) => !!EXC[b[0]] - !!EXC[a[0]])) ul.append(linha(`${nome} · ${preco} 🪙 — ${desc}`, [["Construir", async () => {
      if (!confirm(`Construir ${nome} no ${c.andar}º andar por ${preco} 🪙?`)) return;
      if (logado()) { const { data, error } = await sb.rpc("reformar_andar", { p_andar: c.andar, p_tipo: tipo }); if (error) throw new Error(erroAndar(error)); moedas = Number(data.moedas); }
      else if (modoDemo()) { if (moedas < preco) throw new Error("SEM_MOEDAS"); moedas -= preco; localStorage.setItem("ilha_moedas_demo", moedas);
        const d = JSON.parse(localStorage.getItem("ilha_andares_demo") || "{}"); d[c.andar] = tipo; localStorage.setItem("ilha_andares_demo", JSON.stringify(d)); }
      else throw new Error("ENTRE");
      (andaresDe[c.insta] = andaresDe[c.insta] || {})[c.andar] = tipo; hud(); $("janela2").hidden = true;
      irAndar(c.insta, c.nome, c.andar); avisar(`🎉 Reforma pronta! ${nome} no ${c.andar}º andar`, 4500); }]]));
  }
  const erroAndar = e => { const m = String(e && e.message || e); return m.replace(/^[A-Z_]+: /, ""); };
  function abrirConvites() {
    refazerJanela = abrirConvites;
    j2("📨 Convidados da sua casa", "Quem você convidar pode entrar na sua casa e visitar todos os andares. Só você usa a cozinha, a horta, a academia e o escritório.");
    const ul = $("j2-lista"); ul.replaceChildren();
    ul.append(linha("➕ Convidar um morador pelo @", [["Convidar", async () => {
      const i = (prompt("Digite o @ do morador que você quer convidar:") || "").trim(); if (!i) return;
      if (logado()) { const { error } = await sb.rpc("convidar", { p_insta: i, p_sim: true }); if (error) throw new Error(erroAndar(error)); }
      await lerAndares(); avisar(`📨 ${i} agora pode entrar na sua casa!`, 3500); await abrirConvites(); }]]));
    if (!meusConvidados.length) ul.append(linha("   ninguém convidado ainda", []));
    for (const cv of meusConvidados) ul.append(linha(`👤 ${(porInsta[cv] || {}).nome || cv} (${cv})`, [["Tirar", async () => {
      if (logado()) { const { error } = await sb.rpc("convidar", { p_insta: cv, p_sim: false }); if (error) throw new Error(erroAndar(error)); }
      await lerAndares(); await abrirConvites(); }]]));
  }
  async function abrirCozinha() {
    refazerJanela = abrirCozinha; await lerMochila();
    j2("🍳 Cozinha gourmet", "Cada peixe vira uma moqueca (🍗 +60). Peixe raro ✨ vira um banquete do mar (🍗 +100). Os pratos vão para a mochila.");
    const ul = $("j2-lista"); ul.replaceChildren();
    const peixes = itens.filter(it => precoPeixe(it.item) > 0);
    if (!peixes.length) { ul.append(linha("Você não tem peixe na mochila. Vá pescar! 🎣", [])); return; }
    for (const it of peixes) ul.append(linha(`${it.emoji} ${it.item} ×${it.qtd}`, [["🍳 Cozinhar", async () => {
      let prato;
      if (logado()) { const { data, error } = await sb.rpc("cozinhar", { p_peixe: it.item }); if (error) throw new Error(erroAndar(error)); prato = data; }
      else { const l = demoMochila(), i = l.find(x => x.item === it.item); if (i && --i.qtd <= 0) l.splice(l.indexOf(i), 1); salvarDemo(l);
        prato = /Tucunaré|Garoupa|Marlim/.test(it.item) ? { prato: "Banquete do mar", emoji: "🦞" } : { prato: "Moqueca caseira", emoji: "🍲" }; demoDar(prato.prato, prato.emoji); }
      atividade = { e: "🍳", ate: performance.now() + 3000 }; avisar(`${prato.emoji} Ficou pronto: ${prato.prato}! Está na mochila 🎒`, 4000); await abrirCozinha(); }]]));
  }
  async function colherHorta() {
    try {
      if (logado()) { const { error } = await sb.rpc("colher_horta"); if (error) throw error; }
      else { const ult = +(localStorage.getItem("ilha_horta_demo") || 0); if (Date.now() - ult < 30 * 60000) throw new Error("CEDO: a horta ainda está crescendo.");
        localStorage.setItem("ilha_horta_demo", Date.now()); demoDar("Cesta da horta", "🥗"); }
      await lerMochila(); atividade = { e: "🥕", ate: performance.now() + 3000 }; avisar("🥗 Você colheu uma cesta da horta! Volta a dar em 30 minutos 🌱", 4000);
    } catch (e) { avisar("🌱 " + erroAndar(e), 4000); }
  }
  async function comecarTreino(p) {
    if (logado()) { const { error } = await sb.rpc("comecar_treino"); if (error) return avisar("⚠️ " + erroAndar(error), 4000); }
    sentado = { acao: "treino" }; atividade = { e: "🏋️", ate: Infinity }; treinoT = { t0: performance.now(), pedindo: false }; alvo = null; forcar = true;
    avisar("🏋️ Bora treinar! Fique 1 minuto para ganhar +10% no salário por 30 minutos 💪", 4000);
  }
  async function terminarTreino() {
    if (!treinoT || treinoT.pedindo) return; treinoT.pedindo = true;
    try { if (logado()) { const { error } = await sb.rpc("terminar_treino"); if (error) throw error; }
      avisar("💪 Treino completo! Seu salário está +10% pelos próximos 30 minutos", 5000);
    } catch (e) { avisar("⚠️ " + erroAndar(e), 4000); }
    treinoT = null; sentado = null; atividade = null; forcar = true;
  }

  // ---------- 🕹️ SALA DE GAMES: os minijogos acontecem DENTRO da sala, com o seu boneco ----------
  // pombos: desvie dos pombos que caem do teto (1 ponto por segundo) · peixes: pegue os peixes e fuja das botas (3 vidas)
  let recordeArcade = +(localStorage.getItem("ilha_arcade_rec") || 0);
  async function comecarArcade(tipo) {
    arcade = { tipo: tipo || "pombos", t0: performance.now(), objs: [], prox: 1.2, fim: false, pts: 0, vidas: 3, oficial: false };
    atividade = { e: "🕹️", ate: Infinity }; sentado = null; forcar = true;
    avisar(tipo === "peixes" ? "🐟 Chuva de Peixes! Ande pela sala para pegar os peixes e fuja das botas 👢" : "🐦 Desvie dos Pombos! Ande pela sala e não deixe nenhum pombo te acertar", 4000);
    if (logado()) { const { error } = await sb.rpc("comecar_games"); arcade.oficial = !error; }
  }
  async function acabarArcade() {
    const a = arcade; a.fim = true; atividade = null; forcar = true;
    if (a.pts > recordeArcade) { recordeArcade = a.pts; localStorage.setItem("ilha_arcade_rec", recordeArcade); }
    a.msg = `Fim! ${a.pts} ${a.tipo === "peixes" ? "peixes" : "segundos"} · seu recorde: ${recordeArcade}`;
    if (a.oficial) { const { data, error } = await sb.rpc("fim_games", { p_pontos: a.pts }); if (!error && data) a.msg = `Fim! ${data.pontos} pontos · recorde da semana: ${data.recorde} 🏆`; }
    avisar("🕹️ " + a.msg + " · ande até a máquina para jogar de novo", 6000);
  }
  function atualizarArcade(dt, agora) {
    const a = arcade; if (!a || a.fim || !sala) return;
    const d = sala.def, t = (agora - a.t0) / 1000;
    a.prox -= dt;
    if (a.prox <= 0) {
      if (a.tipo === "pombos") { a.prox = Math.max(0.25, 0.9 - t * 0.02); a.objs.push({ e: "🐦", x: 3 + Math.random() * (d.w - 6), y: d.parede, v: 9 + t * 0.35 + Math.random() * 4 }); }
      else { a.prox = 1.0; const r = Math.random(); a.objs.push({ e: r < 0.25 ? "👢" : r < 0.33 ? "🐠" : "🐟", x: 3 + Math.random() * (d.w - 6), y: d.parede, v: 8 + t * 0.15 + Math.random() * 3 }); }
    }
    for (const o of a.objs) o.y += o.v * dt;
    const cx = pos.x, cy = pos.y - 2.5;
    for (const o of a.objs) {
      if (o.pego || Math.hypot(o.x - cx, o.y - cy) > 2.8) continue;
      o.pego = true;
      if (a.tipo === "pombos") { acabarArcade(); return; }
      if (o.e === "👢") { a.vidas--; avisar(`👢 Bota! Restam ${a.vidas} vida${a.vidas === 1 ? "" : "s"}`, 1500); if (a.vidas <= 0) { acabarArcade(); return; } }
      else a.pts += o.e === "🐠" ? 2 : 1;
    }
    a.objs = a.objs.filter(o => !o.pego && o.y < d.h + 2);
    if (a.tipo === "pombos") a.pts = Math.floor(t);
  }
  function desenharArcade(dt, agora) {
    const a = arcade; atualizarArcade(dt, agora);
    const { G, ox, oy } = salaView;
    ctx.textAlign = "center"; ctx.font = `${Math.max(14, Math.round(G * 3.2))}px sans-serif`;
    for (const o of a.objs) ctx.fillText(o.e, ox + o.x * G, oy + o.y * G);
    const txt = a.fim ? a.msg : a.tipo === "peixes" ? `🐟 ${a.pts} peixes · ❤️ ${a.vidas} · recorde ${recordeArcade}` : `🐦 ${a.pts} s · recorde ${recordeArcade}`;
    ctx.font = "bold 14px ui-monospace, monospace"; const w = ctx.measureText(txt).width + 20;
    ctx.fillStyle = "#14182ef0"; ctx.fillRect(tela.width / 2 - w / 2, oy - 34, w, 26);
    ctx.strokeStyle = "#4af0e8"; ctx.lineWidth = 2; ctx.strokeRect(tela.width / 2 - w / 2, oy - 34, w, 26);
    ctx.fillStyle = "#4af0e8"; ctx.fillText(txt, tela.width / 2, oy - 16);
  }
  $("arcade-sair").onclick = () => { if (penal) { penal = null; return; } if (arcade && !arcade.fim) { arcade.fim = true; arcade.msg = "Jogo parado"; } arcade = null; atividade = null; forcar = true; };

  // =====================================================================
  // ---------- 🎙️ MICROFONE AO VIVO NO KARAOKÊ ----------
  // O som vai direto do aparelho do cantor para o de cada ouvinte (WebRTC). O canal da ilha só
  // serve para os aparelhos se encontrarem. Nada é gravado. Só funciona no Espaço de Eventos.
  // =====================================================================
  const ICE_SERVIDORES = [{ urls: "stun:stun.l.google.com:19302" }, { urls: "stun:stun1.l.google.com:19302" }];
  let micStream = null, cantando = null, musicaAtual = "", cantorAoVivo = null, ouvindo = null, silenciado = false, ultimoPedido = 0;
  const vozConexoes = new Map();
  const SALAS_VOZ = { eventos: "o palco do Espaço de Eventos", musica: "a Escola de Música do Fernando" };
  const naSalaEventos = () => !!(sala && SALAS_VOZ[sala.id]);                // salas com microfone AO VIVO
  const salaVoz = () => sala && SALAS_VOZ[sala.id] ? sala.id : null;
  const idValido = id => typeof id === "string" && (UUID.test(id) || (TESTE && id.startsWith("teste-")));
  const nomeDe = id => (nomesOn[id] && nomesOn[id].nome) || "Alguém";
  const mandarVoz = (event, payload) => { if (conectado) canal.send({ type: "broadcast", event, payload }); };
  async function ligarMic() {
    if (!souId() || !conectado) return avisar("Entre com o seu @ (botão 🔗) para cantar ao vivo 🎤", 4000);
    if (!naSalaEventos()) return avisar("🎤 O microfone ao vivo funciona no palco do Espaço de Eventos e na Escola de Música", 4000);
    if (cantorAoVivo && cantorAoVivo.s === salaVoz() && cantorAoVivo.id !== souId() && Date.now() - cantorAoVivo.ts < 12000) return avisar(`🎤 O palco está ocupado: ${nomeDe(cantorAoVivo.id)} está cantando. Espere a vez!`, 4000);
    if (!confirm(`Ligar o microfone? Todo mundo que estiver n${sala.id === "musica" ? "a Escola de Música" : "o Espaço de Eventos"} vai ouvir você AO VIVO. Nada é gravado.`)) return;
    try {
      if (modoDemo() && qsDemo.get("micfake")) {                    // teste no PC: um tom no lugar do microfone
        const ac = new AudioContext(), os = ac.createOscillator(), dest = ac.createMediaStreamDestination(); os.frequency.value = 440; os.connect(dest); os.start(); micStream = dest.stream;
      } else micStream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
    } catch (e) { return avisar("🎙️ Não deu para usar o microfone (permissão negada ou o aparelho não tem microfone).", 5000); }
    cantando = { musica: sala.id === "musica" ? "Aula ao vivo" : musicaAtual, s: sala.id }; atividade = { e: "🎙️", ate: Infinity }; forcar = true;
    if (ouvindo) pararOuvir();
    if (cantando.s === "eventos") iniciarMedidor();
    anunciarMic(); avisar(`🎙️ Microfone LIGADO! Quem está n${sala.id === "musica" ? "a Escola de Música" : "o Espaço de Eventos"} está te ouvindo ao vivo 🎶` + (sala.id === "eventos" ? " · Cantando você ganha 5 🪙 por minuto (+3 com plateia), até 30 min por dia" : ""), 6000);
  }
  function anunciarMic() { if (cantando) mandarVoz("voz-ao-vivo", { id: souId(), musica: cantando.musica || "", s: cantando.s || "eventos", n: TESTE ? nome : undefined }); }
  function desligarMic() {
    if (!cantando) return; cantando = null; pararMedidor();
    if (micStream) micStream.getTracks().forEach(t => t.stop()); micStream = null;
    for (const pc of vozConexoes.values()) pc.close(); vozConexoes.clear();
    mandarVoz("voz-fim", { id: souId() }); if (atividade && atividade.e === "🎙️") atividade = null; forcar = true;
    avisar("🎙️ Microfone desligado. Valeu pelo show! 👏", 3000);
  }
  setInterval(() => { if (cantando) { if (salaVoz() !== cantando.s) desligarMic(); else anunciarMic(); } }, 4000);
  // ---------- moedas por cantar no karaokê: mede a voz e, a cada minuto com voz em 40% do tempo, o banco paga (karaoke_moedas.sql) ----------
  let medidor = null;
  function iniciarMedidor() {
    pararMedidor(); if (!micStream) return;
    try {
      const ac = new (window.AudioContext || window.webkitAudioContext)(), an = ac.createAnalyser(); an.fftSize = 1024;
      ac.createMediaStreamSource(micStream).connect(an);
      const buf = new Float32Array(an.fftSize);
      medidor = { ac, an, buf, amostras: 0, voz: 0, t0: Date.now(), limite: false,
        iv: setInterval(() => {
          an.getFloatTimeDomainData(buf); let q = 0; for (let i = 0; i < buf.length; i++) q += buf[i] * buf[i];
          medidor.amostras++; if (Math.sqrt(q / buf.length) > 0.015) medidor.voz++;
          if (Date.now() - medidor.t0 >= 60000) fecharMinutoCanto();
        }, 250) };
    } catch (e) { medidor = null; }
  }
  function pararMedidor() { if (!medidor) return; clearInterval(medidor.iv); try { medidor.ac.close(); } catch (e) { } medidor = null; }
  async function fecharMinutoCanto() {
    const m = medidor; if (!m) return;
    const cantou = m.amostras && m.voz / m.amostras >= 0.4;
    m.amostras = 0; m.voz = 0; m.t0 = Date.now();
    if (!cantou || m.limite) return;
    const plateia = [...vozConexoes.values()].some(pc => pc.connectionState === "connected");
    try {
      if (logado()) { const { data, error } = await sb.rpc("pagar_canto", { p_plateia: plateia }); if (error) throw error;
        if (data.moedas !== undefined) { moedas = Number(data.moedas); hud(); }
        if (data.ganho > 0) avisar(`🎤 +${data.ganho} 🪙 por cantar${plateia ? " (com plateia 👏)" : ""} · ${data.minutos_hoje}/30 min hoje`, 4000); }
      else if (modoDemo()) { const g = 5 + (plateia ? 3 : 0); moedas = Math.round((moedas + g) * 100) / 100; localStorage.setItem("ilha_moedas_demo", moedas); hud();
        avisar(`🎤 +${g} 🪙 por cantar`, 4000); }
    } catch (e) { const t = String(e && e.message || e);
      if (t.includes("LIMITE")) { m.limite = true; avisar("🎤 Você já ganhou com 30 minutos de karaokê hoje. Pode continuar cantando por diversão!", 5000); }
      else if (t.includes("SEM_BONECO")) { m.limite = true; avisar("🎤 Ative seu boneco (botão 🔗) para ganhar moedas cantando", 4500); } }
  }
  if (modoDemo()) window.__canto = () => medidor && { amostras: medidor.amostras, voz: medidor.voz, seg: Math.round((Date.now() - medidor.t0) / 1000) };
  // cantor: alguém da plateia quer ouvir
  async function aoVozQuero(m) {
    if (!cantando || !m || m.para !== souId() || !idValido(m.de) || banidos.has(m.de) || vozConexoes.size >= 15) return;
    const velho = vozConexoes.get(m.de); if (velho) velho.close();
    const pc = new RTCPeerConnection({ iceServers: ICE_SERVIDORES }); vozConexoes.set(m.de, pc);
    micStream.getTracks().forEach(t => pc.addTrack(t, micStream));
    pc.onicecandidate = e => { if (e.candidate) mandarVoz("voz-ice", { de: souId(), para: m.de, c: e.candidate.toJSON() }); };
    pc.onconnectionstatechange = () => { if (["failed", "closed", "disconnected"].includes(pc.connectionState)) { pc.close(); vozConexoes.delete(m.de); } };
    await pc.setLocalDescription(await pc.createOffer());
    mandarVoz("voz-oferta", { de: souId(), para: m.de, sdp: pc.localDescription.sdp });
  }
  async function aoVozResposta(m) {
    if (!m || m.para !== souId() || typeof m.sdp !== "string" || m.sdp.length > 20000) return;
    const pc = vozConexoes.get(m.de); if (pc) try { await pc.setRemoteDescription({ type: "answer", sdp: m.sdp }); } catch (e) { }
  }
  // ouvinte
  function aoVozAoVivo(m) {
    if (!m || !idValido(m.id) || m.id === souId() || banidos.has(m.id)) return;
    resolverNome(m.id, m);
    const s = SALAS_VOZ[m.s] ? m.s : "eventos";
    if (cantorAoVivo && cantorAoVivo.id !== m.id && cantorAoVivo.s === salaVoz() && s !== salaVoz() && Date.now() - cantorAoVivo.ts < 12000) return;   // fica com o da minha sala
    cantorAoVivo = { id: m.id, musica: typeof m.musica === "string" ? m.musica.slice(0, 60) : "", ts: Date.now(), s };
  }
  function pedirVoz() { if (!cantorAoVivo || !souId()) return; ultimoPedido = Date.now(); mandarVoz("voz-quero", { de: souId(), para: cantorAoVivo.id }); }
  async function aoVozOferta(m) {
    if (!m || m.para !== souId() || !idValido(m.de) || banidos.has(m.de) || typeof m.sdp !== "string" || m.sdp.length > 20000) return;
    if (!naSalaEventos() || silenciado || cantando || !cantorAoVivo || cantorAoVivo.id !== m.de || cantorAoVivo.s !== salaVoz()) return;
    if (ouvindo) pararOuvir();
    const pc = new RTCPeerConnection({ iceServers: ICE_SERVIDORES }), audio = new Audio(); audio.autoplay = true;
    ouvindo = { de: m.de, pc, audio, travado: false, conectou: false };
    pc.ontrack = e => { audio.srcObject = e.streams[0]; audio.play().catch(() => { if (ouvindo) ouvindo.travado = true; }); };
    pc.onicecandidate = e => { if (e.candidate) mandarVoz("voz-ice", { de: souId(), para: m.de, c: e.candidate.toJSON() }); };
    pc.onconnectionstatechange = () => { if (!ouvindo || ouvindo.pc !== pc) return;
      if (pc.connectionState === "connected") ouvindo.conectou = true;
      if (pc.connectionState === "failed") { avisar("🔇 Não deu para ouvir o cantor por esta rede de internet 😕", 4000); pararOuvir(); } };
    try { await pc.setRemoteDescription({ type: "offer", sdp: m.sdp }); await pc.setLocalDescription(await pc.createAnswer());
      mandarVoz("voz-resposta", { de: souId(), para: m.de, sdp: pc.localDescription.sdp }); } catch (e) { pararOuvir(); }
  }
  async function aoVozIce(m) {
    if (!m || m.para !== souId() || !m.c) return;
    const pc = vozConexoes.get(m.de) || (ouvindo && ouvindo.de === m.de ? ouvindo.pc : null);
    if (pc) try { await pc.addIceCandidate(m.c); } catch (e) { }
  }
  function aoVozFim(m) { if (!m) return; if (ouvindo && ouvindo.de === m.id) pararOuvir(); if (cantorAoVivo && cantorAoVivo.id === m.id) cantorAoVivo = null; }
  function pararOuvir() { if (!ouvindo) return; try { ouvindo.pc.close(); } catch (e) { } ouvindo.audio.srcObject = null; ouvindo = null; }
  // a cada quadro: botões e conexão automática de quem entra na plateia
  function botoesVoz(agora) {
    if (cantorAoVivo && Date.now() - cantorAoVivo.ts > 12000) { if (ouvindo && ouvindo.de === cantorAoVivo.id) pararOuvir(); cantorAoVivo = null; }
    if (ouvindo && (!naSalaEventos() || !cantorAoVivo || cantorAoVivo.s !== salaVoz())) pararOuvir();
    const temCantor = !!(cantorAoVivo && cantorAoVivo.s === salaVoz());
    if (naSalaEventos() && temCantor && !cantando && !silenciado && !ouvindo && Date.now() - ultimoPedido > 5000) pedirVoz();
    const mic = $("mic"), ouv = $("ouvir"), tmic = $("telao-mic");
    mic.hidden = !naSalaEventos() || !!fute;
    mic.textContent = cantando ? "🎙️ Desligar o microfone" : sala && sala.id === "musica" ? "🎙️ Falar/tocar AO VIVO (microfone)" : "🎙️ Cantar AO VIVO (microfone)";
    tmic.hidden = !naSalaEventos(); tmic.textContent = mic.textContent;
    ouv.hidden = !(naSalaEventos() && temCantor && !cantando);
    if (!ouv.hidden) ouv.textContent = silenciado ? `🔊 Ouvir ${nomeDe(cantorAoVivo.id)} cantando` : ouvindo && ouvindo.travado ? "🔊 Toque para ouvir o cantor" : `🔇 Silenciar ${nomeDe(cantorAoVivo.id)}`;
  }
  function desenharVozSala() {
    if (!naSalaEventos() || !((cantorAoVivo && cantorAoVivo.s === salaVoz()) || cantando)) return;
    const txt = cantando ? `🎙️ VOCÊ ESTÁ AO VIVO${cantando.musica ? " · " + cantando.musica : ""}` : `🎤 ${nomeDe(cantorAoVivo.id)} AO VIVO${cantorAoVivo.musica ? " · " + cantorAoVivo.musica : ""}${ouvindo && ouvindo.conectou ? " 🔊" : ""}`;
    ctx.font = "bold 13px ui-monospace, monospace"; ctx.textAlign = "center"; const w = ctx.measureText(txt).width + 20, oy = salaView.oy;
    ctx.fillStyle = "#3a0a2af0"; ctx.fillRect(tela.width / 2 - w / 2, oy - 34, w, 26); ctx.strokeStyle = "#ff4a8a"; ctx.lineWidth = 2; ctx.strokeRect(tela.width / 2 - w / 2, oy - 34, w, 26);
    ctx.fillStyle = "#ffe0ee"; ctx.fillText(txt, tela.width / 2, oy - 16);
  }
  $("mic").onclick = $("telao-mic").onclick = () => cantando ? desligarMic() : ligarMic();
  $("ouvir").onclick = () => {
    if (ouvindo && ouvindo.travado) { ouvindo.audio.play().then(() => { ouvindo.travado = false; }).catch(() => { }); return; }
    silenciado = !silenciado; if (silenciado) pararOuvir(); else pedirVoz();
  };
  addEventListener("pagehide", () => { if (cantando) mandarVoz("voz-fim", { id: souId() }); });
  if (modoDemo()) window.__voz = () => ({ cantando: !!cantando, conexoes: [...vozConexoes.values()].map(p => p.connectionState), ouvindo: ouvindo && { estado: ouvindo.pc.connectionState, tem: !!ouvindo.audio.srcObject, travado: ouvindo.travado }, cantor: cantorAoVivo && cantorAoVivo.id });
  // =====================================================================
  // ---------- 🧊 MODO 3D: a mesma ilha em blocos (o 2D continua igual e é o padrão) ----------
  // Só muda o DESENHO: andar, pescar, trabalhar, salas, obra, entregas etc. usam o mesmo código do 2D.
  // =====================================================================
  const R3 = window.Ilha3D;
  let pronto3d = false, montando3d = false;
  const rumos = new Map();                       // para onde cada boneco está virado (ângulo)
  const virar = (id, alvoA) => { let a = rumos.has(id) ? rumos.get(id) : alvoA; let d = alvoA - a;
    while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; a += d * 0.25; rumos.set(id, a); return a; };
  const lerPixels = im => { const c = document.createElement("canvas"); c.width = im.width; c.height = im.height;
    const x = c.getContext("2d"); x.drawImage(im, 0, 0); return x.getImageData(0, 0, im.width, im.height).data; };
  let bloqMapa = null, livreMapa = null, livre3d = null;
  const MODELOS3D = { "Hospital": "hospital", "Padaria": "padaria", "Quartel dos Bombeiros": "bombeiros", "Mercado Público": "mercado", "Catedral": "catedral",
    "Escola da Ilha": "escola", "Escola Central": "escola2", "Delegacia": "delegacia", "Bar do Avaí": "avai", "Concessionária": "concessionaria", "Fazenda da Ilha": "fazenda",
    "Academia de Lutas": "academia", "Central de Segurança": "central", "Escritório de Entregas": "entregas", "Barraca do Peixe": "barraca", "Bella Pizza": "pizzaria",
    "Confeitaria da Caroline": "confeitaria", "Livraria Café da Bruna": "livraria", "Pub de Rock do Marcos": "pub", "Estúdio de Tattoo da Tokyo": "tattoo", "Praça da Figueira": "praca", "Espaço de Eventos": "eventos", "Lixão": "lixao", "Prefeitura": "prefeitura" };   // prédios com modelo 3D próprio (ilha3d.js)
  async function ligar3D(liga) {
    if (liga && !pronto3d) {
      if (montando3d) return; montando3d = true;
      try {
        if (!R3 || !R3.iniciar($("tela3d"))) throw new Error("sem WebGL");
        avisar("🧊 Montando a ilha em 3D...", 2500);
        const [alt, cor] = await Promise.all([carregarImg("altura.png?" + Date.now()), carregarImg("cores3d.png?" + Date.now())]);
        const troncos = ARV.map(a => [a.x, a.y]), pr = lugares.find(l => l.nome === "Praça da Figueira");
        if (pr) troncos.push([(pr.x0 + pr.x1) / 2, (pr.y0 + pr.y1) / 2, 13]);
        R3.montarIlha(lerPixels(alt), lerPixels(cor), alt.width, alt.height, troncos, casas.map(c => [c.bx, c.by, niveis[(c.insta || "").toLowerCase()] || 1]),
          lugares.filter(l => MODELOS3D[l.nome] && !(modoDemo() && qsDemo.get("antigo"))).map(l => [MODELOS3D[l.nome], l.x0, l.y0, l.x1, l.y1]));
        { const m = new Uint8Array(W * H), marca = (x0, y0, x1, y1) => { for (let y = Math.max(0, Math.floor(y0)); y <= Math.min(H - 1, Math.floor(y1)); y++) for (let x = Math.max(0, Math.floor(x0)); x <= Math.min(W - 1, Math.floor(x1)); x++) m[y * W + x] = 1; };
          for (const r of R3.blocos ? R3.blocos() : []) marca(...r);
          const lc = lugares.find(l => l.nome === "Concessionária");                                  // carros da vitrine (concessionaria3D)
          if (lc) [7, 18, 29, 7, 18, 29].forEach((dx, k) => { const x = lc.x0 + dx + 4, y = lc.y0 + 26 + Math.floor(k / 3) * 10 + 2.5; marca(x - 3.7, y - 2, x + 3.7, y + 2); });
          const ob = lugares.find(l => l.nome === "Obra do Shopping");                                 // entrada de vidro, pilares, jardineiras, rampa e carro (shopping3D)
          if (ob) { const x0 = ob.x0 + 6, x1 = ob.x1 - 6, z1 = ob.y1 - 10, cx = (x0 + x1) / 2, rx0 = x1 - 10, rx1 = x1 - 2;
            marca(cx - 7, z1, cx + 7, z1 + 3); for (const s of [-1, 1]) { marca(cx + s * 9.3 - 0.4, z1 + 6.9, cx + s * 9.3 + 0.4, z1 + 7.7); marca(cx + s * 13 - 2.5, z1 + 4, cx + s * 13 + 2.5, z1 + 5.4); }
            marca(rx0 - 0.5, z1, rx0, z1 + 9); marca(rx1, z1, rx1 + 0.5, z1 + 9); marca((rx0 + rx1) / 2 - 3.4, z1 + 1.6, (rx0 + rx1) / 2 + 0.2, z1 + 5.6); }
          bloqMapa = m;
          const lv = new Uint8Array(W * H);                     // 11/12: corredores entre as casas (a cerca agora fica colada no lote)
          for (const c of casas) { const x0 = Math.round(c.bx) - 4, z0 = Math.round(c.by) - 3;
            for (let z = z0 - 1; z <= z0 + 8; z++) for (let x = x0 - 1; x <= x0 + 8; x++) { if (x < 0 || z < 0 || x >= W || z >= H) continue;
              if (x >= x0 && x <= x0 + 7 && z >= z0 && z <= z0 + 7) continue; lv[z * W + x] = 1; } }
          livreMapa = lv; }
        R3.tamanho(innerWidth, innerHeight); pronto3d = true;
        montarMar3D();
      } catch (e) { montando3d = false; localStorage.removeItem("ilha_3d"); return avisar("😕 Esse aparelho não abriu o modo 3D. Continue no 2D!", 4500); }
      montando3d = false;
    }
    modo3d = !!liga && pronto3d; bloq3d = modo3d ? bloqMapa : null; livre3d = modo3d ? livreMapa : null;
    $("tela3d").hidden = !modo3d; $("cam3d").hidden = !modo3d;
    $("b-3d").textContent = modo3d ? "🗺️2D" : "🧊3D";
    localStorage.setItem("ilha_3d", modo3d ? "1" : "0");
    if (liga) avisar(modo3d ? "🧊 Modo 3D! Gire a câmera com ⟲ ⟳ e aproxime com ＋ －" : "", 3500);
  }
  if (R3) { $("b-3d").hidden = false; $("b-3d").onclick = () => ligar3D(!modo3d); }
  $("c-esq").onclick = () => R3.girar(Math.PI / 4); $("c-dir").onclick = () => R3.girar(-Math.PI / 4);
  $("c-mais").onclick = () => R3.zoom(0.8); $("c-menos").onclick = () => R3.zoom(1.25);
  addEventListener("keydown", e => { if (!modo3d || e.target.tagName === "INPUT") return;
    if (e.key === "q" || e.key === "Q") R3.girar(Math.PI / 4); if (e.key === "e" || e.key === "E") R3.girar(-Math.PI / 4); });
  tela.addEventListener("wheel", e => { if (!modo3d) return; e.preventDefault(); R3.zoom(e.deltaY > 0 ? 1.1 : 0.9); }, { passive: false });
  tela.addEventListener("pointermove", e => { if (!dedos.has(e.pointerId)) return; dedos.set(e.pointerId, [e.clientX, e.clientY]);
    if (modo3d && dedos.size === 2) { const [a, b] = [...dedos.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinca) R3.zoom(pinca / d); pinca = d; alvo = null; } });
  const soltarDedo = e => { dedos.delete(e.pointerId); pinca = 0; };
  for (const ev of ["pointerup", "pointercancel", "pointerleave"]) tela.addEventListener(ev, soltarDedo);

  const corBoneco = (v, tt, ac, ps, an, sem, fa) => { const FA = fa && PATRULHA[fa]; if (v && !Array.isArray(v)) v = [v.pele, v.cabelo, v.roupa];
    if (FA && ac && ac.split(";")[4] === "f") ac = FA.ac + ";;;;f";                       // farda: troca o chapéu e a roupa, mas o cabelo comprido fica
    return { pele: PELES[v[0]] || PELES[0], cab: CABELOS[v[1]] || CABELOS[0], roupa: FA ? FA.roupa : ROUPAS[v[2]] || ROUPAS[0], calca: FA ? FA.calca : "#28325a",
      tt: tt ? corTattoo(tt) : "", ac: FA && !(ac && ac.startsWith(FA.ac + ";")) ? FA.ac : ac, ps, an, sem, distintivo: FA ? (FA.ac === "quepe" ? "#f0c030" : "#d8d8e0") : "" }; };
  const SEDE = { 1.3: "bici", 1.6: "moto", 2.4: "moto" };            // bici e moto: anda de perna; carro: sentado
  // desenha um boneco (eu ou outro) no 3D e devolve onde fica o topo da cabeça
  function boneco3D(id, x, z, est, souEu) {
    const U = R3.U;
    let y = 0, ang;
    if (est.sa) {                                        // dentro de uma sala
      if (est.st) { y = Math.max(0, Math.min(1.8, R3.alturaSala(sala.def, x, z)) - 2 * U);   // sentado: olha para onde o banco manda (banco[3]; sem nada = para o norte)
        const bp = (sala.def.pontos || []).find(p => p.banco && p.banco[3] !== undefined && Math.abs(z - p.banco[2]) < 0.8 && x >= p.banco[0] - 1 && x <= p.banco[1] + 1);
        ang = virar(id, bp ? bp.banco[3] : Math.PI); }
      else ang = virar(id, est.ang);
      y += est.pula || 0;
      R3.boneco(x, y, z, ang, corBoneco(est.v, est.tt, est.ac, est.ps, est.an, !!est.st), souEu);
      return [x, y + 9.6 * U, z, ang, y];
    }
    if (est.b && est.emb) {                              // tripulante da traineira: sentado no barco do capitão
      ang = virar(id, est.ang); y = R3.aguaEm() + 0.9 + Math.sin(performance.now() / 1000 * 3) * 0.25 - 2 * U;
      R3.boneco(x, y, z, ang, corBoneco(est.v, est.tt, est.ac, 0, false, true), souEu);
      return [x, y + 9.6 * U, z, ang, y];
    }
    if (est.b) {                                         // no barco (barquinho, bote, lancha ou traineira)
      ang = virar(id, est.ang);
      const tipo = est.bt || "barquinho", b = R3.barco(x, R3.aguaEm(), z, ang, performance.now() / 1000 + (souEu ? 0 : 1.3), tipo);
      const tr = tipo === "lancha" ? 2.4 : 1.6, pl = tipo === "traineira" ? posLugar(x, z, ang, 0) : null;
      const sx = pl ? pl.x : x - Math.sin(ang) * tr, sz = pl ? pl.y : z - Math.cos(ang) * tr;
      y = R3.aguaEm() + 0.9 + b - 2 * U;
      R3.boneco(sx, y, sz, ang, corBoneco(est.v, est.tt, est.ac, 0, false, true), souEu);
      return [sx, y + 9.6 * U, sz, ang, y];
    }
    ang = virar(id, est.ang);
    y = x > W + 200 && !est.b ? (noCais(x, z) ? R3.aguaEm() + 0.84 : Math.max(alturaTN(x, z), R3.aguaEm())) : lagoCongelado() && gelo(x, z) ? Math.max(R3.chao(x, z), R3.aguaEm() + 0.3) : R3.chao(x, z);
    let sem = false;
    if (est.vm) { const lift = R3.veiculo(est.vm, x, y, z, ang, souEu); sem = !SEDE[est.vm]; y += lift; }
    R3.boneco(x, y, z, ang, corBoneco(est.v, est.tt, est.ac, est.ps, est.an, sem, est.fa), souEu);
    return [x, y + 9.6 * U, z, ang, y];
  }
  // linha de pesca (vara, linha e boia) no 3D: desenhada por cima, ligando os pontos projetados
  function pesca3D(cab, bx, bz, el, agora, fis = 3000) {
    const [x, yTopo, z, ang] = cab, U = R3.U, cs = Math.cos(ang), sn = Math.sin(ang);
    const loc = (lx, ly, lz) => R3.proj(x + lx * cs + lz * sn, ly, z - lx * sn + lz * cs);
    const mao = loc(2 * U, yTopo - 5.6 * U, 0.4), ponta = loc(2.2 * U, yTopo - 5.6 * U + 3, 3.4);
    const fisgou = el > fis, puxa = Math.min(1, Math.max(0, (el - fis) / 700));
    const bb = R3.proj(bx, R3.aguaEm() + Math.sin(agora / (fisgou ? 60 : 300)) * (fisgou ? 0.5 : 0.2), bz);
    if (!mao || !ponta || !bb) return;
    const G = R3.escala(bx, 0, bz), c = Math.max(3, Math.min(10, G * 0.8));
    const boia = { x: bb.x + (ponta.x - bb.x) * puxa, y: bb.y + (ponta.y - bb.y) * puxa };
    ctx.strokeStyle = "#6e4a2a"; ctx.lineWidth = Math.max(2, Math.min(5, G * 0.35));
    ctx.beginPath(); ctx.moveTo(mao.x, mao.y); ctx.lineTo(ponta.x, ponta.y); ctx.stroke();
    ctx.strokeStyle = "#eef0ff"; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(ponta.x, ponta.y); ctx.lineTo(boia.x, boia.y); ctx.stroke();
    if (!fisgou) { ctx.fillStyle = "#e04040"; ctx.fillRect(boia.x - c / 2, boia.y - c / 2, c, c * 0.5); ctx.fillStyle = "#fff"; ctx.fillRect(boia.x - c / 2, boia.y, c, c * 0.5); }
    else { ctx.font = `${Math.max(16, Math.min(34, G * 3.5))}px sans-serif`; ctx.textAlign = "center"; ctx.fillText("🐟", boia.x, boia.y);
      const t = R3.proj(x, yTopo + 1, z); if (t) { ctx.fillStyle = "#ffcd50"; ctx.font = "bold 18px monospace"; ctx.fillText("!", t.x, t.y - 44); } }
  }
  // nome, cargo e emoji em cima da cabeça
  function rotulos3D(cab, nm, cg, ic, canta, agora) {
    const p = R3.proj(cab[0], cab[1], cab[2]); if (!p || p.x < -80 || p.x > tela.width + 80 || p.y < -60 || p.y > tela.height + 120) return null;
    const G = Math.min(9, R3.escala(cab[0], cab[1], cab[2]));
    if (ic) { ctx.font = `${Math.max(16, G * 3.5)}px sans-serif`; ctx.textAlign = "center"; ctx.fillText(ic, p.x, p.y - 26 - (cg ? 18 : 0) - Math.abs(Math.sin(agora / 250)) * G * 1.5); }
    if (canta) notas(p.x, p.y, agora, G);
    etiqueta(p.x, p.y - 4, nm); if (cg) etiqueta(p.x, p.y - 22, cg);
    return p;
  }
  // letreiro de LED: o nome do lugar desliza indo e voltando dentro da placa (r.larg = largura da placa; r.ax/az = direção dela)
  function letreiroLED(r, agora) {
    if (r.nz !== undefined) { const v = Math.sin(R3.yaw) * (r.nx || 0) + Math.cos(R3.yaw) * r.nz;
      if (v < 0.4) { if (!r.costas && v > -0.4) texto3D(r.txt, r.x, r.y + 0.9, r.z, 2.0, r.cor || "#ffd84a"); return; } }   // de costas: some; de perfil: só o nome inteiro (sem o LED cortado)
    const ax = r.ax === undefined ? 1 : r.ax, az = r.az || 0, h = r.larg / 2 - 0.3, yc = r.y + 0.62;
    const a = R3.proj(r.x - ax * h, yc, r.z - az * h), b = R3.proj(r.x + ax * h, yc, r.z + az * h), c = R3.proj(r.x, yc, r.z), d = R3.proj(r.x, yc + 1, r.z);
    if (!a || !b || !c || !d) return;
    const um = Math.abs(d.y - c.y), fs = Math.max(8, Math.min(46, um * 1.35)), x0 = Math.min(a.x, b.x), bw = Math.max(a.x, b.x) - x0;
    if (bw < 14) return texto3D(r.txt, r.x, r.y, r.z, 2.2, r.cor || "#ffd84a");
    ctx.save(); ctx.beginPath(); ctx.rect(x0, c.y - fs * 0.8, bw, fs * 1.6); ctx.clip();
    ctx.font = `bold ${Math.round(fs)}px monospace`; ctx.textAlign = "left"; ctx.textBaseline = "middle";
    const tw = ctx.measureText(r.txt).width, k = (Math.sin(agora / 1000 * 0.9 + r.x * 0.3) + 1) / 2;
    ctx.shadowColor = r.cor || "#ffb020"; ctx.shadowBlur = fs * 0.45; ctx.fillStyle = r.cor || "#ffd84a";
    ctx.fillText(r.txt, x0 + 3 + k * (bw - tw - 6), c.y); ctx.restore();
  }
  function texto3D(txt, x, y, z, tam, cor, emoji) {      // escrita/emoji presos num ponto do 3D (placas, decoração)
    const p = R3.proj(x, y, z); if (!p) return; const G = Math.min(5, R3.escala(x, y, z));
    ctx.textAlign = "center"; ctx.textBaseline = "alphabetic";
    if (emoji) ctx.font = `${Math.round(tam * G)}px sans-serif`; else { ctx.font = `bold ${Math.round(tam * G)}px monospace`; ctx.fillStyle = cor; }
    ctx.fillText(txt, p.x, p.y);
  }
  // obra coletiva: Shopping (pronto) + Estádio do Avaí (obra da Prefeitura) com canteiro de obras
  function shopping3D() {
    const ob = lugares.find(l => l.nome === "Obra do Shopping"); if (!ob) return null;
    const x0 = ob.x0 + 6, x1 = ob.x1 - 6, z0 = ob.y0 + 6, z1 = ob.y1 - 10, cx = (x0 + x1) / 2, w = x1 - x0;
    if (Math.abs(cx - pos.x) > 220 || Math.abs((z0 + z1) / 2 - pos.y) > 260) return null;
    R3.caixa(x0, 0, z0, x1, 22, z1, "#eeeaf4");
    for (let b = 3; b < 20; b += 5) R3.caixa(x0 - 0.06, b, z0 - 0.06, x1 + 0.06, b + 2.4, z1 + 0.06, "#8ccaf2");
    for (let a = x0 + 4; a < x1 - 2; a += 6) R3.caixa(a, 2, z1, a + 0.6, 20, z1 + 0.12, "#eeeaf4");
    R3.caixa(x0 - 0.4, 22, z0 - 0.4, x1 + 0.4, 23.4, z1 + 0.4, "#9a5ad8");
    R3.caixa(cx - 3, 0, z1, cx + 3, 4, z1 + 0.15, "#3a3050"); R3.caixa(cx - 0.2, 0, z1 + 0.15, cx + 0.2, 4, z1 + 0.2, "#8ccaf2");
    ["#e04848", "#f0c840", "#48b060", "#4880e0"].forEach((c, k) => { const a = x0 + 2 + k * (w - 4) / 4; R3.caixa(a, 23.4, z1 - 1, a + 0.3, 27, z1 - 0.7, "#eeeeee"); R3.caixa(a + 0.3, 25.6, z1 - 1, a + 2.3, 27, z1 - 0.8, c); });
    // átrio de vidro na entrada, marquise e jardineiras
    const C = R3.caixa; C(cx - 7, 0, z1, cx + 7, 17, z1 + 3, "#9ad4f4");
    for (let a = cx - 7; a <= cx + 7.01; a += 2.8) C(a - 0.12, 0, z1 + 2.9, a + 0.12, 17, z1 + 3.1, "#eeeaf4");
    for (let b = 4.5; b < 17; b += 4.2) C(cx - 7, b, z1 + 2.9, cx + 7, b + 0.2, z1 + 3.1, "#eeeaf4");
    C(cx - 7.5, 17, z1 - 0.5, cx + 7.5, 17.8, z1 + 3.5, "#9a5ad8");
    C(cx - 10, 4.6, z1 + 3, cx + 10, 5.2, z1 + 8, "#eeeaf4"); C(cx - 10.05, 4.6, z1 + 7.9, cx + 10.05, 5.2, z1 + 8.06, "#9a5ad8");
    for (const s of [-1, 1]) { R3.cil(cx + s * 9.3, z1 + 7.3, 0, 4.6, 0.3, 8, "#eeeaf4");
      C(cx + s * 13 - 2.5, 0, z1 + 4, cx + s * 13 + 2.5, 0.9, z1 + 5.4, "#c8bca4"); R3.bola(cx + s * 13, 1.5, z1 + 4.7, 1.1, 0.8, "#4aa04a", 3); }
    // rampa do estacionamento no subsolo (com um carro entrando)
    const rx0 = x1 - 10, rx1 = x1 - 2, rc = (rx0 + rx1) / 2;
    C(rx0, 0, z1, rx1, 3.4, z1 + 0.2, "#14141a"); C(rx0 - 0.6, 3.4, z1, rx1 + 0.6, 4.6, z1 + 0.4, "#2a64d0");
    C(rx0, 0.02, z1 + 0.2, rx1, 0.06, z1 + 9, "#3a3a44");
    for (let b = z1 + 1.5; b < z1 + 9; b += 2.2) { C(rc - 0.15, 0.06, b, rc + 0.15, 0.09, b + 1.1, "#f0c030"); }
    C(rx0 - 0.5, 0, z1, rx0, 1.1, z1 + 9, "#c8c8d0"); C(rx1, 0, z1, rx1 + 0.5, 1.1, z1 + 9, "#c8c8d0");
    R3.cil(rx1 + 1.6, z1 + 8.4, 0, 5.4, 0.12, 6, "#d8d8dc"); C(rx1 + 0.8, 4.2, z1 + 8.35, rx1 + 2.4, 5.8, z1 + 8.45, "#2a64d0");
    carro3D(rc - 1.6, z1 + 3.6, Math.PI, "#e04848");
    return [{ txt: "SHOPPING", x: cx, y: 23.6, z: z1 + 0.5, grande: true }, { txt: "ESTACIONAMENTO", x: rc, y: 3.75, z: z1 + 0.6, tam: 1.1 }, { txt: "P", x: rx1 + 1.6, y: 4.5, z: z1 + 8.6 }];
  }
  const OPERARIO = { pele: "#e8b890", cab: "#3a2a1e", roupa: "#f08a20", calca: "#3a4a6a", ac: "capacete" };
  // canteiro de obras da Prefeitura: tapume azul e branco, placa, contêiner, guindaste girando, betoneira, tijolos, cones e operários
  function canteiro3D(r, t, tapume, placaTxt) {
    const [x0, z0, x1, z1] = r, C = R3.caixa, CR = R3.caixaR, gz = (z0 + z1) / 2;
    if (tapume) {
      for (let x = x0; x < x1; x += 2) for (const z of [z0, z1]) C(x, 0, z - 0.12, Math.min(x1, x + 2), 2.4, z + 0.12, (x / 2 | 0) % 2 ? "#f4f4f4" : "#2a64d0");
      for (let z = z0; z < z1; z += 2) { if (Math.abs(z + 1 - gz) < 4) continue; for (const x of [x0, x1]) C(x - 0.12, 0, z, x + 0.12, 2.4, Math.min(z1, z + 2), (z / 2 | 0) % 2 ? "#f4f4f4" : "#2a64d0"); }
      for (const z of [gz - 4, gz + 4]) R3.cil(x0, z, 0, 3.2, 0.25, 6, "#f4f4f4");                       // portão aberto
      // placa da Prefeitura na frente
      C(x0 - 6.2, 0, gz - 5.6, x0 - 5.8, 5.6, gz - 5.2, "#8a8a94"); C(x0 - 6.2, 0, gz + 5.2, x0 - 5.8, 5.6, gz + 5.6, "#8a8a94");
      C(x0 - 6.35, 2.4, gz - 5.8, x0 - 6.0, 6.4, gz + 5.8, "#2a64d0"); C(x0 - 6.45, 5.6, gz - 5.8, x0 - 6.3, 6.4, gz + 5.8, "#f0c030");
      for (const z of [gz - 6.5, gz + 6.5, gz - 8.5]) { R3.cil(x0 - 2.5, z, 0, 1.1, 0.45, 6, "#f07020", 0.08); C(x0 - 2.85, 0.45, z - 0.35, x0 - 2.15, 0.6, z + 0.35, "#f4f4f4"); }   // cones
    }
    C(x0 + 1, 0, z0 + 1, x0 + 8, 2.8, z0 + 4, "#f4f4f8"); C(x0 + 1, 1.0, z0 + 3.98, x0 + 8, 1.5, z0 + 4.08, "#2a64d0");          // contêiner (escritório da obra)
    C(x0 + 2, 1.6, z0 + 4, x0 + 3.6, 2.4, z0 + 4.08, "#9ad0f0"); C(x0 + 5.4, 1.6, z0 + 4, x0 + 7, 2.4, z0 + 4.08, "#9ad0f0"); C(x0 + 3.9, 0, z0 + 4, x0 + 5, 2.2, z0 + 4.08, "#5a6a7a");
    C(x0 + 1.5, 2.8, z0 + 1, x0 + 7.5, 5.4, z0 + 3.6, "#e8e8ee"); C(x0 + 1.5, 3.6, z0 + 3.58, x0 + 7.5, 4.0, z0 + 3.66, "#f0a030");
    // guindaste de torre amarelo, girando
    const gx = x1 - 4, gzz = z0 + 4, H = 26;
    for (const [a, b] of [[-0.7, -0.7], [0.7, -0.7], [-0.7, 0.7], [0.7, 0.7]]) C(gx + a - 0.12, 0, gzz + b - 0.12, gx + a + 0.12, H, gzz + b + 0.12, "#f2c21a");
    for (let y = 1.5; y < H; y += 2.2) { C(gx - 0.8, y, gzz - 0.8, gx + 0.8, y + 0.14, gzz + 0.8, "#f2c21a"); }
    C(gx - 1.6, 0, gzz - 1.6, gx + 1.6, 0.6, gzz + 1.6, "#8a8a94");
    const ang = t * 0.12, ca = Math.sin(ang), cz = Math.cos(ang);
    CR(gx, H, gzz, ang, -0.5, 0, -7, 0.5, 0.9, 22, "#f2c21a"); CR(gx, H, gzz, ang, -0.9, -1.4, -7, 0.9, 0, -4.4, "#7a7a84");   // lança e contrapeso
    CR(gx, H, gzz, ang, -1.1, 0, -1.2, 1.1, 2.2, 1.2, "#f4f4f4"); CR(gx, H + 0.9, gzz, ang, -0.06, 0, -6, 0.06, 4, -5.8, "#d8d8d8");
    const dd = 11 + Math.sin(t * 0.35) * 7, hx = gx + ca * dd, hz = gzz + cz * dd, hy = 6 + (Math.sin(t * 0.5) * 0.5 + 0.5) * 12;
    C(hx - 0.04, hy + 0.8, hz - 0.04, hx + 0.04, H, hz + 0.04, "#303038");
    CR(hx, hy, hz, ang, -0.9, 0, -0.9, 0.9, 0.25, 0.9, "#8a6a4a"); CR(hx, hy + 0.25, hz, ang, -0.8, 0, -0.8, 0.8, 0.6, 0.8, "#c8543a");   // palete de tijolos
    // betoneira
    const bx = x0 + 4, bz = z1 - 5; C(bx - 1.2, 0, bz - 0.8, bx + 1.2, 0.8, bz + 0.8, "#5a5a64");
    for (let k = 0; k < 3; k++) CR(bx, 1.0 + k * 0.5, bz, t * 2 + k * 0.4, -1.0 + k * 0.2, 0, -1.0 + k * 0.2, 1.0 - k * 0.2, 0.55, 1.0 - k * 0.2, k % 2 ? "#f07020" : "#e05a18");
    // pilhas de tijolos e areia
    for (const [a, b, n] of [[x0 + 10, z1 - 4, 4], [x0 + 13, z1 - 4, 3], [x0 + 10, z1 - 7, 2]]) for (let k = 0; k < n; k++) C(a, k * 0.55, b, a + 2, k * 0.55 + 0.5, b + 1.2, k % 2 ? "#c8543a" : "#b84a32");
    R3.bola(x0 + 17, 0, z1 - 4, 2.2, 0.45, "#e8c888", 3);
    // operários de capacete carregando tijolo
    for (let k = 0; k < 3; k++) { const u = t * 0.18 + k * 2.1, ox = x0 + 9 + Math.sin(u) * (x1 - x0 - 20) * 0.4 + 6, oz = z0 + 8 + k * ((z1 - z0 - 14) / 3), dir = Math.cos(u) > 0 ? Math.PI / 2 : -Math.PI / 2;
      R3.boneco(ox, 0, oz, dir, { ...OPERARIO, ps: t * 2 + k, an: true, sem: false }, false);
      R3.caixaR(ox, 2.0, oz, dir, -0.6, 0, 0.6, 0.6, 0.5, 1.2, "#c8543a"); }
    return placaTxt ? [placaTxt, x0 - 6.5, 4.4, gz] : null;
  }
  function estadio3D(t) {
    const oe = lugares.find(l => l.nome === "Obra do Estádio"); if (!oe) return null;
    if (Math.abs((oe.x0 + oe.x1) / 2 - pos.x) > 200 || Math.abs((oe.y0 + oe.y1) / 2 - pos.y) > 240) return null;
    const p = obraAt && obraAt.id === "estadio" ? obraPct() : 0, pronto = ESTADIO_PRONTO || !!(obraAt && obraAt.id === "estadio" && obraAt.pronta);
    const X0 = oe.x0 + 3, X1 = oe.x1 - 3, Z0 = oe.y0 + 3, Z1 = oe.y1 - 3, C = R3.caixa, cx = (X0 + X1) / 2, cz = (Z0 + Z1) / 2;
    const fx0 = X0 + 7, fx1 = X1 - 7, fz0 = Z0 + 7, fz1 = Z1 - 7;
    C(X0, 0, Z0, X1, 0.12, Z1, pronto || p >= 10 ? "#c8c8cc" : "#a8845a");                                 // piso / terra
    const g = pronto ? 1 : Math.max(0, Math.min(1, (p - 10) / 15));                                        // gramado sendo plantado
    if (g > 0) { const hw = (fx1 - fx0) / 2 * g, hd = (fz1 - fz0) / 2 * g;
      for (let z = cz - hd, k = 0; z < cz + hd - 0.01; z += 3, k++) C(cx - hw, 0.12, z, cx + hw, 0.2, Math.min(cz + hd, z + 3), k % 2 ? "#5cb84a" : "#68c454");
      if (g >= 1) { const L = (a, b, c, d) => C(a, 0.2, b, c, 0.24, d, "#ffffff");
        L(fx0, fz0, fx1, fz0 + 0.25); L(fx0, fz1 - 0.25, fx1, fz1); L(fx0, fz0, fx0 + 0.25, fz1); L(fx1 - 0.25, fz0, fx1, fz1); L(fx0, cz - 0.12, fx1, cz + 0.12);
        for (let k = 0; k < 16; k++) { const a = k / 16 * 6.283; L(cx + Math.cos(a) * 3 - 0.2, cz + Math.sin(a) * 3 - 0.2, cx + Math.cos(a) * 3 + 0.2, cz + Math.sin(a) * 3 + 0.2); }
        for (const zz of [fz0, fz1]) { const s = zz === fz0 ? -1 : 1; C(cx - 2.2, 0, zz + s * 0.2, cx - 2, 2.2, zz + s * 0.4, "#ffffff"); C(cx + 2, 0, zz + s * 0.2, cx + 2.2, 2.2, zz + s * 0.4, "#ffffff");
          C(cx - 2.2, 2.0, zz + s * 0.2, cx + 2.2, 2.2, zz + s * 0.4, "#ffffff"); } } }
    // arquibancadas: 5 degraus em volta, sobem com a obra; ganham cor azul e branca no fim
    const hs = pronto ? 1 : Math.max(0, Math.min(1, (p - 20) / 50)), pinta = pronto || p >= 75;
    for (let k = 0; k < 5; k++) { if (hs * 5 <= k) break; const y = 0.12 + Math.min(1, hs * 5 - k) * 1.3 * (k + 1), a = k * 1.3, c = pinta ? (k % 2 ? "#f4f4f4" : "#2a64d0") : "#b4b4bc";
      C(X0 + a, 0, Z0 + a, X1 - a, y, Z0 + a + 1.3, c); C(X0 + a, 0, Z1 - a - 1.3, X1 - a, y, Z1 - a, c);
      C(X0 + a, 0, Z0 + a, X0 + a + 1.3, y, Z1 - a, c); C(X1 - a - 1.3, 0, Z0 + a, X1 - a, y, Z1 - a, c); }
    if (!pronto && hs > 0 && p < 95) for (let x = X0; x <= X1; x += 4) for (const z of [Z0 - 0.4, Z1 + 0.4]) C(x - 0.1, 0, z - 0.1, x + 0.1, 1.3 * 5 * hs + 1, z + 0.1, "#f0c030");   // andaime
    // cobertura nas laterais compridas
    if (pronto || p >= 90) { const k = pronto ? 1 : (p - 90) / 10; for (const [xa, xb] of [[X0 - 0.5, X0 + 6.5 * k], [X1 - 6.5 * k, X1 + 0.5]]) C(xa, 9, Z0 + 2, xb, 9.4, Z1 - 2, "#f4f4f8");
      for (const x of [X0 - 0.3, X1 + 0.1]) for (let z = Z0 + 3; z < Z1 - 2; z += 8) C(x, 0, z, x + 0.25, 9, z + 0.25, "#d8d8e0"); }
    // refletores nos cantos
    if (pronto || p >= 80) { const hh = pronto ? 18 : Math.min(18, (p - 80) / 10 * 18);
      for (const [a, b] of [[X0 - 1, Z0 - 1], [X1 + 1, Z0 - 1], [X0 - 1, Z1 + 1], [X1 + 1, Z1 + 1]]) { R3.cil(a, b, 0, hh, 0.35, 6, "#9a9aa4", 0.25);
        if (hh >= 18) { C(a - 1.4, 18, b - 0.3, a + 1.4, 20, b + 0.3, "#5a5a64"); C(a - 1.2, 18.2, b + (b < cz ? 0.3 : -0.4), a + 1.2, 19.8, b + (b < cz ? 0.4 : -0.3), "#fff8c8"); } } }
    let txt = null;
    if (pronto) { C(cx - 5, 6, Z0 - 1.2, cx + 5, 11, Z0 - 0.4, "#1a1a24"); C(cx - 4.6, 6.4, Z0 - 0.4, cx + 4.6, 10.6, Z0 - 0.3, "#2a64d0");   // placar
      for (const [a, b] of [[X0, Z0], [X1, Z1]]) { R3.cil(a, b, 6, 14, 0.12, 4, "#e8e8e8"); R3.caixaR(a, 12.4, b, 0, 0, 0, 0, 0.06, 1.6, 2.6 + Math.sin(t * 4) * 0.3, "#2a64d0"); }
      txt = ["AVAÍ", cx, 8.2, Z0 - 0.2]; }
    else txt = canteiro3D([oe.x0 + 0.5, oe.y0 + 0.5, oe.x1 - 0.5, oe.y1 - 0.5], t, true, `PREFEITURA · ESTÁDIO DO AVAÍ ${p}%`);
    return { txt: pronto ? "🏟️ Estádio do Avaí" : `🏟️ ${p}% · obra da Prefeitura`, x: cx, y: (pronto ? 21 : 30), z: cz, etiqueta: true, placa: txt };
  }
  // carrinho bonito (vitrine da Concessionária): carroceria, cabine com vidros, rodas e faróis
  function carro3D(x, z, ang, cor) {
    const B = (a, b, c, d, e, f, k) => R3.caixaR(x, 0, z, ang, a, b, c, d, e, f, k);
    for (const [a, b] of [[-1.75, -2.3], [1.75, -2.3], [-1.75, 2.3], [1.75, 2.3]]) B(a - 0.35, 0, b - 0.7, a + 0.35, 1.4, b + 0.7, "#202026");
    B(-1.9, 0.45, -3.6, 1.9, 1.6, 3.6, cor); B(-1.95, 0.4, 3.5, 1.95, 0.8, 3.75, "#d8d8dc"); B(-1.95, 0.4, -3.75, 1.95, 0.8, -3.5, "#d8d8dc");
    B(-1.6, 1.6, -1.9, 1.6, 2.9, 1.3, cor); B(-1.5, 1.7, 1.3, 1.5, 2.8, 1.38, "#bfe4ff"); B(-1.5, 1.7, -1.98, 1.5, 2.8, -1.9, "#bfe4ff");
    B(-1.64, 1.75, -1.7, 1.64, 2.75, 1.1, "#bfe4ff");
    B(-1.6, 1.0, 3.6, -0.9, 1.4, 3.66, "#fff6c0"); B(0.9, 1.0, 3.6, 1.6, 1.4, 3.66, "#fff6c0"); B(-1.6, 1.0, -3.66, -0.9, 1.4, -3.6, "#e03030"); B(0.9, 1.0, -3.66, 1.6, 1.4, -3.6, "#e03030");
  }
  function concessionaria3D() {
    const lc = lugares.find(l => l.nome === "Concessionária"); if (!lc) return;
    if (Math.abs((lc.x0 + lc.x1) / 2 - pos.x) > 160 || Math.abs((lc.y0 + lc.y1) / 2 - pos.y) > 200) return;
    [[7, "#dc3a3a"], [18, "#f0c828"], [29, "#3c78dc"], [7, "#f4f4f4"], [18, "#2a2a30"], [29, "#3cb45a"]].forEach(([dx, cor], k) => {
      const yy = lc.y0 + 26 + Math.floor(k / 3) * 10; carro3D(lc.x0 + dx + 4, yy + 2.5, Math.PI / 2 + (k % 2 ? 0.15 : -0.15), cor); });
  }
  // nuvens passando (fazem sombra no chão)
  function nuvens3D(t) {
    for (let k = 0; k < 9; k++) { const x = ((k * 61 + t * 2.2) % 420) - 75, z = pos.y - 160 + ((k * 97) % 320), y = 58 + (k % 3) * 6;
      if (Math.abs(x - pos.x) > 260) continue;
      R3.bola(x, y, z, 7 + (k % 3) * 2, 0.45, "#ffffff", k + 1); R3.bola(x + 6, y - 1, z + 2, 5, 0.45, "#f6f8ff", k + 5); R3.bola(x - 6, y - 1.5, z - 1, 4.5, 0.45, "#f6f8ff", k + 9); }
  }
  // 🏦 Banco da Ilha: prédio clássico (escadaria, colunas, frontão com friso dourado, telhado verde-cobre) + caixas eletrônicos 24h
  function caixa24h3D(x, z) {
    const C = R3.caixa;
    C(x - 1, 0, z - 0.7, x + 1, 3.3, z + 0.5, "#2a5aa8"); C(x - 1.1, 3.3, z - 0.8, x + 1.1, 3.7, z + 0.9, "#1e467e");      // corpo e cobertura
    C(x - 0.75, 1.9, z + 0.5, x + 0.75, 2.9, z + 0.56, "#9ae0ff"); C(x - 0.6, 1.4, z + 0.5, x + 0.6, 1.7, z + 0.62, "#d8dce4");  // tela e teclado
    C(x - 0.5, 1.0, z + 0.5, x + 0.5, 1.1, z + 0.58, "#30343c"); C(x - 0.9, 2.95, z + 0.5, x + 0.9, 3.25, z + 0.56, "#f0c030"); // saída de notas e faixa 24h
  }
  function banco3D() {
    const lb = lugares.find(l => l.nome === "Banco da Ilha"); if (!lb) return null;
    const x0 = lb.x0 + 5, x1 = lb.x1 - 5, z0 = lb.y0 + 6, z1 = lb.y0 + 28, cx = (x0 + x1) / 2;
    for (const l of lugares) if (l.nome === "Caixa Eletrônico 24h" && Math.abs((l.x0 + l.x1) / 2 - pos.x) < 150 && Math.abs((l.y0 + l.y1) / 2 - pos.y) < 190) caixa24h3D((l.x0 + l.x1) / 2, (l.y0 + l.y1) / 2);
    if (Math.abs(cx - pos.x) > 200 || Math.abs((z0 + z1) / 2 - pos.y) > 240) return null;
    const C = R3.caixa, T = R3.tri, MARM = "#f6f1e4", OURO = "#d8aa3a", TETO = "#5aa08e", zf = z1 - 3;
    C(x0 - 1, 0, z0 - 1, x1 + 1, 1.2, z1 + 0.6, "#e2d8c2");                                         // pódio de pedra
    C(x0, 1.2, z0, x1, 11, zf, MARM);                                                                 // corpo do prédio
    C(x0 - 0.1, 1.2, z0 + 2, x1 + 0.1, 1.8, zf - 0.5, "#d8ceb6");                                     // rodapé
    for (let k = 0; k < 3; k++) C(x0 + 1 + k, 0, z1 + 0.6 + k * 1.4, x1 - 1 - k, 0.9 - k * 0.3, z1 + 2 + k * 1.4, k % 2 ? "#e8e0cc" : "#f0e8d6");   // escadaria
    for (let x = x0 + 1.6; x <= x1 - 1.5; x += (x1 - x0 - 3.2) / 6) {                                  // 7 colunas
      R3.cil(x, z1 - 1, 1.2, 10.2, 0.62, 8, "#fbf8f0"); C(x - 0.9, 1.2, z1 - 1.9, x + 0.9, 1.7, z1 - 0.1, "#ece4d0"); C(x - 0.9, 9.9, z1 - 1.9, x + 0.9, 10.5, z1 - 0.1, "#ece4d0"); }
    C(x0 - 0.4, 10.5, z0 - 0.4, x1 + 0.4, 12, z1 + 0.2, MARM);                                       // cornija
    C(x0 - 0.4, 11.05, z1 + 0.18, x1 + 0.4, 11.65, z1 + 0.3, OURO);                                   // friso dourado
    for (const x of [x0 + 3.5, x1 - 3.5, cx - 6, cx + 6]) C(x - 1.2, 3, zf, x + 1.2, 8, zf + 0.08, "#8ccaf0");   // janelas altas
    C(cx - 2.6, 1.2, zf, cx + 2.6, 7.6, zf + 0.1, "#6a4426"); C(cx - 0.1, 1.2, zf + 0.1, cx + 0.1, 7.6, zf + 0.16, OURO);   // porta de madeira
    C(cx - 3, 7.6, zf, cx + 3, 8.2, zf + 0.14, OURO);
    const yb = 12, yt = 16.5, a = [x0 - 0.4, yb, z0 - 0.4], b = [x1 + 0.4, yb, z0 - 0.4], c = [x0 - 0.4, yb, z1 + 0.3], d = [x1 + 0.4, yb, z1 + 0.3];
    const ta = [cx, yt, z0 - 0.4], tc = [cx, yt, z1 + 0.3];
    T(a, c, tc, TETO); T(a, tc, ta, TETO); T(b, d, tc, "#4e9280"); T(b, tc, ta, "#4e9280");          // telhado verde-cobre
    T(c, d, tc, MARM); T(a, b, ta, MARM);                                                              // frontões
    T([x0 + 1.5, yb + 0.3, z1 + 0.34], [x1 - 1.5, yb + 0.3, z1 + 0.34], [cx, yt - 0.9, z1 + 0.34], "#efe6d0");
    R3.cil(cx, z1 + 0.2, yb + 1.0, yb + 1.0, 1.15, 12, OURO); R3.bola(cx, yb + 2.05, z1 + 0.45, 1.05, 1, OURO, 3);                      // moeda dourada
    for (const x of [x0 - 3, x1 + 3]) { R3.cil(x, z1 + 6, 0, 13, 0.14, 6, "#d8d8dc");                                                    // mastros com bandeiras
      C(x + 0.15, 10.6, z1 + 5.95, x + 3.6, 12.8, z1 + 6.05, x < cx ? "#2aa050" : "#2a5aa8"); C(x + 1.3, 11.3, z1 + 5.9, x + 2.4, 12.1, z1 + 6.1, "#f0d030"); }
    for (const x of [x0 + 0.5, x1 - 0.5]) { C(x - 1, 0, z1 + 9, x + 1, 1.2, z1 + 11, "#c8bca4"); R3.bola(x, 2.1, z1 + 10, 1.25, 1, "#4aa04a", 7); }   // vasos
    return { txt: "BANCO DA ILHA", x: cx, y: 12.6, z: z1 + 0.6, grande: true };
  }
  // 🗳️ Prefeitura no 3D: bandeiras, placa e a urna na calçada da frente
  function prefeitura3D() {                                   // o prédio, bandeiras e letreiro são o modelo 'prefeitura' do ilha3d; aqui só a urna (com eleição aberta)
    const lp = lugares.find(l => l.nome === "Prefeitura"); if (!lp || !(eleicaoAt && eleicaoAt.status === "aberta")) return null;
    const cx = (lp.x0 + lp.x1) / 2; if (Math.abs(cx - pos.x) > 170 || Math.abs(lp.y1 - pos.y) > 210) return null;
    const C = R3.caixa, ux = cx + 7, uz = lp.y1 - 2;
    C(ux - 1.6, 0, uz - 1, ux + 1.6, 1.6, uz + 1, "#6a4a2a"); C(ux - 1.7, 1.6, uz - 1.1, ux + 1.7, 1.75, uz + 1.1, "#8a6238");        // mesa
    C(ux - 1.1, 1.75, uz - 0.8, ux + 1.1, 3.4, uz + 0.8, "#f4f4f8"); C(ux - 1.12, 2.3, uz + 0.78, ux + 1.12, 2.9, uz + 0.84, "#2a64d0"); // urna
    C(ux - 0.6, 3.4, uz - 0.12, ux + 0.6, 3.45, uz + 0.12, "#20242c");
    return [{ txt: "🗳️ URNA", x: ux, y: 4.6, z: uz }];
  }
  function obra3D() {
    const t = performance.now() / 1000, out = [];
    concessionaria3D(); nuvens3D(t);
    const sh = shopping3D(); if (sh) out.push(...sh);
    const es = estadio3D(t); if (es) out.push(es);
    const bc = banco3D(); if (bc) out.push(bc);
    const pf = prefeitura3D(); if (pf) out.push(...pf);
    if (R3.placas) for (const p of R3.placas()) if (Math.abs(p.x - pos.x) < 170 && Math.abs(p.z - pos.y) < 210) out.push(p);
    const ct = lugares.find(l => l.nome === "Canteiro de Obras");                 // o canteiro de obras do centro também ganha vida
    if (ct && Math.abs((ct.x0 + ct.x1) / 2 - pos.x) < 200 && Math.abs((ct.y0 + ct.y1) / 2 - pos.y) < 240) canteiro3D([ct.x0 + 2, ct.y0 + 2, ct.x1 - 2, ct.y1 - 2], t, false, null);
    return out;
  }
  // casas que viraram sobrado ou prédio
  function casas3D() {                                  // sobrados e prédios dos moradores, no estilo de bloquinhos
    for (const m of casas) {
      const nv = niveis[(m.insta || "").toLowerCase()] || 1; if (nv < 2 && !m.novo) continue;
      if (Math.abs(m.bx - pos.x) > 170 || Math.abs(m.by - pos.y) > 220) continue;
      const x0 = Math.round(m.bx) - 4, z0 = Math.round(m.by) - 3;
      if (m.novo && R3.cercado) R3.cercado(x0, z0);                                   // casa de quem se cadastrou sozinho: cercadinho também
      if (nv < 2) { R3.casa(x0 + 0.6, z0 + 0.2, x0 + 7.4, z0 + 6.4, 1, ["#b05434", "#8c3e2a", "#78463c", "#966e50", "#5a6e96"][(m.insta || "").length % 5]); continue; }
      if (nv === 2) R3.casa(x0 + 0.6, z0 + 0.2, x0 + 7.4, z0 + 6.4, 2, "#c0503c");
      else R3.predio(x0 + 0.4, z0 + 0.1, x0 + 7.6, z0 + 6.6, 20);
    }
  }
  const PX_POMBO = ["...#b", "#ccg.", ".##.."], COR_POMBO = { "#": "#8a8a98", c: "#a0a0b0", g: "#7a9a8a", b: "#e0a040" };
  function salaFixos3D(agora) {                       // velas, placa e lousa (o que muda dentro da sala)
    const d = sala.def, P = d.parede, txts = [];
    (d.velas || []).forEach(([x, y], k) => { const b = R3.alturaSala(d, x, y);
      R3.caixa(x - 0.4, b, y - 0.4, x + 0.5, b + 1.6, y + 0.4, "#f8f4e8");
      if (velasAcesas[sala.id + k] > agora) R3.caixa(x - 0.3, b + 1.6, y - 0.3, x + 0.3, b + 2.4 + Math.abs(Math.sin(agora / 120 + k)) * 0.3, y + 0.3, k % 2 ? "#ffb030" : "#ffe060"); });
    if (d.placa) { const [px, py] = d.placa; R3.caixa(px - 17, 0, py - 0.4, px + 17, 3.6, py + 0.4, "#6e4a2a"); R3.caixa(px - 16.5, 0.3, py + 0.4, px + 16.5, 3.3, py + 0.5, "#f0d898");
      const top = (shopTop || []).slice(0, 3).map(x => ((porInsta[(x.insta || "").toLowerCase()] || {}).nome || x.insta).toUpperCase());
      txts.push(["CONSTRUÍDO PELOS MORADORES", px, 2.2, py + 0.6, 1.1, "#4a2a10"], [top.length ? top.join(" · ") : "A ILHA INTEIRA", px, 0.8, py + 0.6, 1.1, "#4a2a10"]); }
    if (d.lousa) { const pr = professorNaSala();
      txts.push([pr ? MATERIAS[pr.m] || "AULA" : "BEM-VINDOS!", 30, P - 5.5, P + 0.5, 2.2, "#eef0e8"], [pr ? "Prof. " + pr.nome : "a aula começa já já", 30, P - 8.5, P + 0.5, 1.6, "#eef0e8"]); }
    return txts;
  }

  // ---------- 🐾 bichos lisos (estilo cartoon low poly) ----------
  function corpo3D(x, y, z, ang, k) { k = k || 1; const c = Math.cos(ang), s = Math.sin(ang), P = (lx, ly, lz) => [x + (lx * c + lz * s) * k, y + ly * k, z + (lz * c - lx * s) * k];
    return { P, E: (lx, ly, lz, rx, ry, rz, cor) => { const q = P(lx, ly, lz); R3.elip(q[0], q[1], q[2], rx * k, ry * k, rz * k, ang, cor); },
      C: (lx, lz, y0, y1, r, cor) => { const q = P(lx, 0, lz); R3.cil(q[0], q[2], y + y0 * k, y + y1 * k, r * k, 6, cor); },
      T: (a, b, d, cor) => { R3.tri(P(...a), P(...b), P(...d), cor); } }; }
  const OLHO = "#141418";
  function bicho3D(tipo, x, y, z, ang, t, anda, cor, cor2, esc) {
    const { E, C, T } = corpo3D(x, y, z, ang, esc), pe = anda ? Math.sin(t * 10) * 0.18 : 0;
    const pernas = (w, f, h, r, c) => { for (const [lx, lz, s] of [[-w, f, 1], [w, f, -1], [-w, -f, -1], [w, -f, 1]]) C(lx, lz + pe * s, 0, h, r, c); };
    if (tipo === "cachorro" || tipo === "cachorro2" || tipo === "gato") { const g = tipo === "gato", k = g ? 0.8 : 1;
      pernas(0.3 * k, 0.6 * k, 0.75 * k, 0.13 * k, cor);
      E(0, 1.0 * k, 0, 0.42 * k, 0.4 * k, 0.8 * k, cor); E(0, 1.5 * k, 0.85 * k, 0.4 * k, 0.38 * k, 0.4 * k, cor);
      if (tipo === "cachorro2") E(0, 0.85 * k, 0.1, 0.36 * k, 0.28 * k, 0.6 * k, cor2);
      E(0, 1.38 * k, 1.2 * k, 0.2 * k, 0.17 * k, 0.22 * k, g ? cor : cor2); E(0, 1.42 * k, 1.42 * k, 0.07, 0.06, 0.05, OLHO);
      E(-0.16 * k, 1.6 * k, 1.17 * k, 0.06, 0.07, 0.04, OLHO); E(0.16 * k, 1.6 * k, 1.17 * k, 0.06, 0.07, 0.04, OLHO);
      if (g) { T([-0.32, 1.75, 0.8], [-0.1, 1.75, 0.8], [-0.24, 2.1, 0.8], cor2); T([0.1, 1.75, 0.8], [0.32, 1.75, 0.8], [0.24, 2.1, 0.8], cor2);
        E(0, 1.35, -0.85, 0.08, 0.45, 0.08, cor); }
      else { E(-0.33, 1.6, 0.78, 0.1, 0.24, 0.12, cor2); E(0.33, 1.6, 0.78, 0.1, 0.24, 0.12, cor2); E(0, 1.25, -0.85, 0.08, 0.08, 0.3 + Math.abs(Math.sin(t * 8)) * 0.1, cor); }
    } else if (tipo === "capivara") {
      pernas(0.42, 0.7, 0.6, 0.15, cor2); E(0, 1.0, 0, 0.62, 0.55, 1.05, cor); E(0, 1.2, 1.05, 0.42, 0.42, 0.55, cor);
      E(0, 1.1, 1.52, 0.3, 0.26, 0.15, cor2); E(-0.25, 1.62, 0.85, 0.09, 0.09, 0.06, cor2); E(0.25, 1.62, 0.85, 0.09, 0.09, 0.06, cor2);
      E(-0.22, 1.4, 1.32, 0.06, 0.06, 0.04, OLHO); E(0.22, 1.4, 1.32, 0.06, 0.06, 0.04, OLHO);
    } else if (tipo === "pato") {
      E(0, 0.55, 0, 0.42, 0.34, 0.6, cor); E(0, 1.05, 0.42, 0.24, 0.26, 0.24, cor2); E(0, 0.95, 0.72, 0.12, 0.06, 0.18, "#f0a020");
      E(-0.14, 1.12, 0.6, 0.04, 0.05, 0.03, OLHO); E(0.14, 1.12, 0.6, 0.04, 0.05, 0.03, OLHO); T([-0.15, 0.6, -0.5], [0.15, 0.6, -0.5], [0, 0.95, -0.85], cor);
    } else if (tipo === "pombo") {
      C(-0.08, 0.05, 0, 0.22, 0.04, "#e08a5a"); C(0.08, -0.05, 0, 0.22, 0.04, "#e08a5a");
      E(0, 0.42, 0, 0.22, 0.2, 0.34, "#8a8a98"); E(0, 0.42, -0.02, 0.23, 0.12, 0.25, "#7a9a8a"); E(0, 0.72, 0.25, 0.14, 0.14, 0.14, "#9a9aa8");
      E(0, 0.7, 0.42, 0.05, 0.04, 0.08, "#e0a040"); T([-0.12, 0.45, -0.3], [0.12, 0.45, -0.3], [0, 0.5, -0.6], "#6a6a78");
    } else if (tipo === "vaca") {
      pernas(0.75, 1.4, 1.55, 0.26, "#f4f4f0"); E(0, 2.3, 0, 1.1, 0.95, 2.0, "#f6f6f2");
      E(1.0, 2.5, -0.6, 0.16, 0.45, 0.55, "#26262a"); E(-1.0, 2.3, 0.7, 0.16, 0.4, 0.5, "#26262a"); E(0, 3.2, -1.0, 0.5, 0.12, 0.5, "#26262a");
      E(0, 2.75, 2.15, 0.65, 0.6, 0.75, "#f6f6f2"); E(0, 2.5, 2.75, 0.5, 0.32, 0.3, "#f0a0a8");
      E(-0.25, 2.95, 2.75, 0.07, 0.08, 0.05, OLHO); E(0.25, 2.95, 2.75, 0.07, 0.08, 0.05, OLHO);
      E(-0.55, 3.35, 2.0, 0.1, 0.18, 0.1, "#e8d8b0"); E(0.55, 3.35, 2.0, 0.1, 0.18, 0.1, "#e8d8b0"); E(0, 1.35, 0.4, 0.35, 0.22, 0.35, "#f0a0a8");
      E(0, 2.2 + Math.sin(t * 3) * 0.1, -2.1, 0.08, 0.55, 0.08, "#26262a");
    } else if (tipo === "cavalo") {
      pernas(0.55, 1.35, 2.2, 0.2, cor2); E(0, 2.85, 0, 0.8, 0.75, 1.8, cor); E(0, 3.75, 1.45, 0.4, 0.85, 0.42, cor);
      E(0, 4.35, 2.15, 0.32, 0.36, 0.68, cor); E(0, 4.0, 1.25, 0.1, 0.8, 0.45, cor2); E(-0.25, 4.5, 2.35, 0.05, 0.06, 0.05, OLHO); E(0.25, 4.5, 2.35, 0.05, 0.06, 0.05, OLHO);
      E(0, 2.75, -1.9, 0.14, 0.6 + Math.sin(t * 3) * 0.05, 0.16, cor2);
    } else if (tipo === "ovelha") {
      pernas(0.5, 0.7, 0.85, 0.12, "#3a3030"); E(0, 1.45, 0, 0.95, 0.8, 1.2, "#f4f2ec");
      for (const [a, b, c2] of [[0.5, 1.95, 0.4], [-0.5, 1.95, -0.3], [0, 2.05, -0.6], [0, 2.0, 0.5]]) E(a, b, c2, 0.45, 0.35, 0.45, "#fbfaf6");
      E(0, 1.7, 1.2, 0.32, 0.36, 0.4, "#3a3030"); E(-0.36, 1.82, 1.05, 0.18, 0.08, 0.1, "#3a3030"); E(0.36, 1.82, 1.05, 0.18, 0.08, 0.1, "#3a3030");
      E(-0.14, 1.82, 1.52, 0.05, 0.06, 0.04, "#ffffff"); E(0.14, 1.82, 1.52, 0.05, 0.06, 0.04, "#ffffff");
    } else if (tipo === "galinha") { const bica = Math.max(0, Math.sin(t * 2 + x)) > 0.85 ? -0.3 : 0;
      C(-0.15, pe * 0.5, 0, 0.5, 0.05, "#f0a030"); C(0.15, -pe * 0.5, 0, 0.5, 0.05, "#f0a030");
      E(0, 0.85, 0, 0.42, 0.42, 0.52, "#fafaf4"); E(0, 1.15, -0.5, 0.22, 0.34, 0.18, "#f2f2ea");
      E(0, 1.4 + bica, 0.38, 0.24, 0.26, 0.24, "#fafaf4"); E(0, 1.7 + bica, 0.38, 0.06, 0.12, 0.18, "#e03030"); E(0, 1.38 + bica, 0.64, 0.07, 0.05, 0.1, "#f0a030");
      E(0, 1.25 + bica, 0.55, 0.05, 0.08, 0.05, "#e03030"); E(-0.13, 1.47 + bica, 0.56, 0.04, 0.04, 0.03, OLHO); E(0.13, 1.47 + bica, 0.56, 0.04, 0.04, 0.03, OLHO);
    }
  }

  // ---------- 🦈🐬🐋 bichos do mar (só no 3D) ----------
  let mar3d = [];
  const avisosMar = new Set();
  function montarMar3D() {
    let sem = 7; const rnd = () => (sem = (sem * 16807) % 2147483647) / 2147483647;
    const escolher = (lista, n, tipo) => { const l = lista.slice(); for (let i = l.length - 1; i > 0; i--) { const j = rnd() * (i + 1) | 0; [l[i], l[j]] = [l[j], l[i]]; }
      for (const [x, z] of l) { if (n <= 0) break; if (mar3d.some(m => Math.hypot(m.x - x, m.z - z) < 70)) continue; mar3d.push({ tipo, x, z, f: rnd() * 20 }); n--; } };
    escolher(R3.pontosMar(24), 2, "baleia");
    const meio = R3.pontosMar(12);
    escolher(meio, 4, "golfinho"); escolher(meio, 4, "tubarao");
  }
  if (modoDemo()) window.__mar = () => mar3d;
  function respingo(x, z, s, n, r) {                     // gotinhas brancas saindo da água
    if (s <= 0 || s >= 1) return; const A = R3.aguaEm();
    for (let k = 0; k < n; k++) { const a = k / n * 6.2832, d = s * r, h = Math.sin(s * Math.PI) * r * 0.9, t = 0.28 * (1 - s) + 0.1;
      R3.bola(x + Math.cos(a) * d, A + h + t, z + Math.sin(a) * d, t * 1.2, 1, "#f4faff", k + 1); }
    R3.poca(x, z, r * (0.6 + s), "#ffffff", 120 * (1 - s), A);
  }
  function mar3D(agora) {
    const t = agora / 1000, A = R3.aguaEm();
    for (const m of mar3d) {
      const dd = Math.hypot(m.x - pos.x, m.z - pos.y); if (dd > 240) continue;
      if (barco && dd < 50 && !avisosMar.has(m)) { avisosMar.add(m);
        avisar(m.tipo === "tubarao" ? "🦈 Barbatana à vista! Tem tubarão rodando por aqui..." : m.tipo === "baleia" ? "🐋 Uma baleia! Fica de olho que ela solta água!" : "🐬 Golfinhos pulando perto do barco!", 4000); }
      if (m.tipo === "tubarao") {
        const th = t * 0.45 + m.f, R = 9, x = m.x + Math.cos(th) * R, z = m.z + Math.sin(th) * R, ang = Math.atan2(-Math.sin(th), Math.cos(th));
        const { T, E } = corpo3D(x, A - 0.4 + Math.sin(t * 2 + m.f) * 0.1, z, ang), CZ = "#4a5866", CE = "#3a4652";
        for (const sx of [-0.2, 0.2]) T([sx, 0, 1.7], [sx, 0, -2.0], [sx * 0.3, 3.9, -1.9], sx < 0 ? CZ : CE);
        T([-0.2, 0, -2.0], [0.2, 0, -2.0], [0.06, 3.9, -1.9], CE); T([-0.2, 0, 1.7], [0.2, 0, 1.7], [0.06, 3.9, -1.9], CZ);
        E(0, 0.15, 0, 0.6, 0.25, 2.6, CZ);
        const tl = th - 0.42, tx = m.x + Math.cos(tl) * R, tz = m.z + Math.sin(tl) * R, cr = corpo3D(tx, A - 0.3, tz, ang + Math.sin(t * 5) * 0.4);
        cr.T([0, 0, 0.3], [0, 0, -0.4], [0, 1.4 + Math.abs(Math.sin(t * 5)) * 0.2, -0.5], CE);
        for (let k = 1; k <= 7; k++) { const a = th - k * 0.065, rr = 0.55 - k * 0.06, wx = m.x + Math.cos(a) * (R + (k % 2 ? 0.5 : -0.5)), wz = m.z + Math.sin(a) * (R + (k % 2 ? 0.5 : -0.5));
          R3.elip(wx, A + 0.03, wz, rr, 0.05, rr * 1.4, a, "#eef6ff"); }
      } else if (m.tipo === "golfinho") {
        for (let k = 0; k < 3; k++) {
          const u = ((t + m.f + k * 1.7) % 5.2) / 1.4; if (u > 1.35) continue;
          const h = t * 0.08 + m.f + k * 2.1, fx = Math.sin(h), fz = Math.cos(h), ox = m.x + fz * (k - 1) * 4, oz = m.z - fx * (k - 1) * 4;
          const pt = (v) => [ox + fx * (v - 0.5) * 10, A - 1 + Math.sin(Math.max(0, Math.min(1, v)) * Math.PI) * 5, oz + fz * (v - 0.5) * 10];
          if (u < 1) { const v = Math.max(0.02, Math.min(0.98, u - 0.06)), [x, y, z] = pt(v), [x2, y2, z2] = pt(v + 0.02);
            const pit = Math.atan2(y2 - y, Math.hypot(x2 - x, z2 - z)), cp = Math.cos(pit), sp = Math.sin(pit);
            const L = (d, up) => [x + fx * (d * cp - up * sp), y + d * sp + up * cp, z + fz * (d * cp - up * sp)];
            R3.elip(x, y, z, 0.7, 0.72, 2.3, h, "#6a90b8", pit);
            let q = L(0.1, -0.32); R3.elip(q[0], q[1], q[2], 0.55, 0.42, 1.8, h, "#e4ecf4", pit);
            q = L(2.3, -0.12); R3.elip(q[0], q[1], q[2], 0.22, 0.18, 0.5, h, "#6a90b8", pit);
            for (const sx of [-0.42, 0.42]) { q = L(1.25, 0.25); R3.elip(q[0] + fz * sx, q[1], q[2] - fx * sx, 0.07, 0.08, 0.06, h, OLHO, pit); }
            const cj = corpo3D(x, y, z, h), Lc = (d, up, s) => { const r = L(d, up); return [ (r[0] - x) * fz * 0 + s, r[1] - y, d * cp - up * sp ]; };
            cj.T(Lc(0.4, 0.55, 0), Lc(-0.5, 0.55, 0), Lc(-0.7, 1.4, 0), "#587ca2");
            cj.T(Lc(0.6, -0.3, 0), Lc(0.1, -0.4, -1.0), Lc(0.2, -0.3, 0), "#587ca2"); cj.T(Lc(0.6, -0.3, 0), Lc(0.1, -0.4, 1.0), Lc(0.2, -0.3, 0), "#587ca2");
            cj.T(Lc(-2.0, 0, 0), Lc(-2.7, -0.2, -1.0), Lc(-2.5, 0, 0), "#587ca2"); cj.T(Lc(-2.0, 0, 0), Lc(-2.7, -0.2, 1.0), Lc(-2.5, 0, 0), "#587ca2"); }
          const [sx, , sz] = pt(0), [ex, , ez] = pt(1);
          respingo(sx, sz, u / 0.3, 8, 1.6); respingo(ex, ez, (u - 0.92) / 0.4, 10, 2);
        }
      } else {                                           // baleia: sobe, solta água, mergulha mostrando o rabo
        const th = t * 0.05 + m.f, R = 16, x = m.x + Math.cos(th) * R, z = m.z + Math.sin(th) * R, ang = Math.atan2(-Math.sin(th), Math.cos(th));
        const ph = (t + m.f * 3) % 17, sb = ph < 9 ? Math.sin(ph / 9 * Math.PI) : 0, yt = A - 1.6 + sb * 2.1;
        if (sb > 0.05) { const cb = corpo3D(x, yt, z, ang);
          cb.E(0, -1.2, 0, 2.4, 1.8, 7.2, "#3a5070"); cb.E(0, -1.1, 5.8, 2.0, 1.5, 2.6, "#3a5070"); cb.E(0, -2.3, 2.0, 1.9, 0.9, 5.5, "#c8d2dc");
          cb.E(-1.8, -0.6, 6.8, 0.15, 0.18, 0.12, OLHO); cb.E(1.8, -0.6, 6.8, 0.15, 0.18, 0.12, OLHO);
          cb.T([-1.8, -1.6, 3.0], [-4.2, -2.4, 1.0], [-1.9, -1.8, 1.2], "#2e4462"); cb.T([1.8, -1.6, 3.0], [4.2, -2.4, 1.0], [1.9, -1.8, 1.2], "#2e4462");
          R3.poca(x, z, 9, "#ffffff", 60 * sb, A); }
        if (ph > 2.5 && ph < 5.5 && sb > 0.4) {           // jato de água
          const bx = x + Math.sin(ang) * 4.5, bz = z + Math.cos(ang) * 4.5;
          for (let k = 0; k < 14; k++) { const fr = (ph * 1.6 + k / 14) % 1, a = k * 2.4, sp = fr * fr * 2.2, y = yt + 0.3 + fr * 7 - fr * fr * 2, q = 0.55 * (1 - fr) + 0.18;
            R3.bola(bx + Math.cos(a) * sp, y, bz + Math.sin(a) * sp, q, 1, "#f0f8ff", k + 1); } }
        if (ph > 10 && ph < 14) {                         // rabo saindo da água no mergulho
          const q = (ph - 10) / 4, rx = x - Math.sin(ang) * 6, rz = z - Math.cos(ang) * 6, fy = A - 1.5 + Math.sin(q * Math.PI) * 5.5, cr = corpo3D(rx, fy, rz, ang);
          cr.E(0, -2, 0, 0.7, 2.2, 0.7, "#3a5070");
          cr.T([0, 0, 0], [-3.4, 1.0, -0.5], [-1.2, 0.2, 0.2], "#2e4462"); cr.T([0, 0, 0], [3.4, 1.0, -0.5], [1.2, 0.2, 0.2], "#2e4462");
          cr.T([-3.4, 1.0, -0.5], [-1.2, 0.2, 0.2], [-2.2, 0.4, -0.1], "#2e4462"); cr.T([3.4, 1.0, -0.5], [1.2, 0.2, 0.2], [2.2, 0.4, -0.1], "#2e4462");
          respingo(rx, rz, q, 12, 3); }
      }
    }
  }

  // ---------- salas no 3D: objetos de verdade, luz de cada lugar e móveis que reagem ----------
  const CLIMA = { "Fazenda da Ilha": "ceu", "Horta no terraço": "ceu", "Piscina na cobertura": "ceu", "Catedral": "vitral",
    "Pub de Rock do Marcos": "show", "Espaço de Eventos": "show", "Estádio do Avaí": "estadio", "Estúdio de música": "show", "Sala de games": "show", "Home cinema": "show" };
  const BICHO3D = new Set(["🐔", "🐦", "🐟", "🦐", "🦁", "🐉"]);
  let fx3d = [];
  function efeito3D(p) {                                // ao usar um móvel: estrelinhas e o emoji da ação subindo
    const e = (p.txt || "✨").split(" ")[0], t0 = performance.now(), cores = ["#ffd84a", "#ff6aa8", "#4af0e8", "#7ae05a", "#ffffff"];
    const conf = Array.from({ length: 16 }, (_, k) => ({ a: k / 16 * 6.2832 + Math.random() * 0.4, v: 3 + Math.random() * 4, up: 6 + Math.random() * 5, c: cores[k % cores.length] }));
    fx3d.push({ x: p.x, z: p.y, t0, e, conf });
  }
  function clima3D(d, agora) {
    const tipo = CLIMA[d.nome] || "lampada", P = d.parede, t = agora / 1000, mz = (P + d.h) / 2;
    if (tipo === "estadio") return estadioClima(d, agora);
    for (let k = 0; k < 16; k++) {                       // poeirinha / pólen flutuando
      const x = (k * 37.3 + t * (0.6 + k % 3 * 0.3)) % d.w, z = P + 2 + (k * 23.7 + Math.sin(t * 0.4 + k) * 3) % (d.h - P - 2), y = 2 + (k * 5.3 + Math.sin(t * 0.7 + k) * 1.5) % 9;
      R3.luzCaixa(x - 0.12, y - 0.12, z - 0.12, x + 0.12, y + 0.12, z + 0.12, tipo === "ceu" ? "#fff8c0" : "#fff4d8", 150); }
    if (tipo === "ceu") {
      for (let k = 0; k < 3; k++) { const x = ((k * 31 + t * 1.2) % (d.w + 40)) - 20, y = P + 5 + k * 1.5, z = P - 8 - k * 5;
        R3.caixa(x - 5, y, z - 2, x + 5, y + 2, z + 2, "#ffffff"); R3.caixa(x - 2.5, y + 2, z - 1.5, x + 3, y + 3.6, z + 1.5, "#ffffff"); }
      R3.poca(d.w * 0.55, mz + 4, d.w * 0.45, "#fff4c0", 40);
      return { ceu: [0.55, 0.8, 0.98], tinta: [1.05, 1.03, 0.96] };
    }
    if (tipo === "vitral") {
      [[8, "#ff6060"], [19, "#6a9aff"], [41, "#ffd850"], [52, "#60d080"]].forEach(([x, c], k) => {
        if (x < d.w) R3.feixe(x, P - 5, P + 0.6, x + Math.sin(t * 0.3 + k) * 1.5 + (x < d.w / 2 ? 4 : -4), P + 17, 4.5, c, 34); });
      return { ceu: [0.05, 0.045, 0.08], tinta: [0.96, 0.92, 0.88] };
    }
    if (tipo === "show") {
      if (d.nome === "Espaço de Eventos") { lerPalco(); palco3D(d, t, P); }
      ["#ff3ad0", "#3ae8ff", "#ffe03a", "#7a5aff"].forEach((c, k) => {
        const bx = d.w / 2 + Math.sin(t * 0.9 + k * 1.7) * d.w * 0.33, bz = mz + Math.cos(t * 0.7 + k * 2.3) * (d.h - P) * 0.3;
        R3.feixe(d.w * (k + 0.5) / 4, P + 9, P + 2, bx, bz, 4, c, 46); });
      const gx = d.w / 2, gy = P + 7, gz = mz;                 // globo espelhado girando
      for (let k = 0; k < 4; k++) R3.caixaR(gx, gy - 1.2, gz, t * 1.5 + k * 0.4, -1.2 + k * 0.1, 0, -1.2 + k * 0.1, 1.2 - k * 0.1, 2.4, 1.2 - k * 0.1, k % 2 ? "#e8e8f0" : "#b0b0c8");
      R3.caixa(gx - 0.06, gy + 1.2, gz - 0.06, gx + 0.06, gy + 6, gz + 0.06, "#303038");
      return { ceu: [0.03, 0.02, 0.06], tinta: [0.82, 0.78, 0.96] };
    }
    const n = d.w > 64 ? 4 : 3;                          // lâmpadas penduradas com luz amarelinha
    for (let k = 0; k < n; k++) { const x = d.w * (k + 0.5) / n, y = P + 5, bal = Math.sin(t * 0.8 + k) * 0.15;
      R3.caixa(x - 0.05 + bal, y + 1.2, mz - 0.05, x + 0.05 + bal, y + 8, mz + 0.05, "#2a2a30");
      R3.caixa(x - 1.1 + bal, y + 0.5, mz - 1.1, x + 1.1 + bal, y + 1.3, mz + 1.1, "#3a3a44");
      R3.caixa(x - 0.5 + bal, y, mz - 0.5, x + 0.5 + bal, y + 0.55, mz + 0.5, "#fff6c8");
      R3.feixe(x + bal, y, mz, x, mz, 8, "#ffe0a0", 22); }
    return { ceu: [0.05, 0.045, 0.07], tinta: [1.0, 0.96, 0.9] };
  }
  function moveisSala3D(d, agora, pp) {
    const P = d.parede, t = agora / 1000, yaw = R3.yaw;
    for (const o of d.deco || []) {
      if (!o.e || o.so2d) continue;                      // so2d: bicho que no 3D vira bicho de verdade (andando)
      if (o.y <= P) {
        if (o.e === "☀️" && CLIMA[d.nome] === "ceu") { R3.objeto("☀️", d.w * 0.78, P + 4, P - 10, 9, Math.sin(t * 0.5) * 0.3); continue; }
        R3.objeto(o.e, o.x, P - o.y, P + 0.45, o.tam, 0); continue; }
      const zz = Math.min(d.h - 0.5, o.y + 0.8), bicho = BICHO3D.has(o.e);
      let x = o.x, hop = 0, ang = yaw;
      if (bicho) { x += Math.sin(t * 0.5 + o.x) * 1.5; hop = Math.abs(Math.sin(t * 5 + o.x)) * 0.5; ang += Math.sin(t * 0.8 + o.x) * 0.7; }
      if (pp && Math.hypot(o.x - pp.x, zz - pp.y) < pp.r + 7) hop += Math.abs(Math.sin(t * 7)) * 0.9;   // pulinho perto de onde dá para usar
      R3.objeto(o.e, x, R3.alturaSala(d, o.x, zz) + 0.05 + hop, zz, o.tam, ang);
    }
  }
  function moveisTextos3D(d) {                          // escritas (placas, nomes) por cima, depois do 3D
    const P = d.parede;
    for (const o of d.deco || []) { if (o.e) continue;
      if (o.y <= P) texto3D(o.txt, o.x, P - o.y, P + 0.5, o.tam, o.c, false);
      else { const zz = Math.min(d.h - 0.5, o.y + 0.8); texto3D(o.txt, o.x, R3.alturaSala(d, o.x, zz) + 0.05, zz, o.tam, o.c, false); } }
  }
  function destaque3D(d, pp, agora) {                   // o móvel acende e aparece o balão "toque para usar"
    const P = d.parede, t = agora / 1000, k = 0.5 + 0.5 * Math.sin(t * 6);
    let best = null, bd = Infinity;
    for (const m of d.moveis) { if (m.y + m.h <= P || m.w * m.h > 400) continue;
      const z0 = Math.max(m.y, P), cx = Math.max(m.x, Math.min(pp.x, m.x + m.w)), cz = Math.max(z0, Math.min(pp.y, m.y + m.h));
      const dd = Math.hypot(cx - pp.x, cz - pp.y) + (m.s ? 0 : 3); if (dd < bd) { bd = dd; best = m; } }
    let cx = pp.x, cz = pp.y, top = 0.3;
    if (best && bd < pp.r + 3) {
      const x0 = best.x - 0.3, x1 = best.x + best.w + 0.3, z0 = Math.max(best.y, P) - 0.3, z1 = best.y + best.h + 0.3;
      top = Math.max(0.6, R3.alturaSala(d, (x0 + x1) / 2, (z0 + z1) / 2)) + 0.3; cx = (x0 + x1) / 2; cz = (z0 + z1) / 2;
      const e = 0.16, c = "#ffd84a";
      for (const [a, b] of [[x0, z0], [x1 - e, z0], [x0, z1 - e], [x1 - e, z1 - e]]) R3.caixa(a, 0, b, a + e, top, b + e, c);
      for (const y of [0.02, top - e]) { R3.caixa(x0, y, z0, x1, y + e, z0 + e, c); R3.caixa(x0, y, z1 - e, x1, y + e, z1, c); R3.caixa(x0, y, z0, x0 + e, y + e, z1, c); R3.caixa(x1 - e, y, z0, x1, y + e, z1, c); }
      R3.luzCaixa(x0, 0, z0, x1, top, z1, "#ffd84a", 30 + 40 * k);
    }
    R3.poca(cx, cz, 5 + k, "#ffd84a", 70 + 50 * k);
    const my = top + 2.2 + Math.abs(Math.sin(t * 3)) * 0.8;            // "!" dourado girando em cima
    R3.caixaR(cx, my + 0.9, cz, t * 2, -0.3, 0, -0.3, 0.3, 1.6, 0.3, "#ffd84a"); R3.caixaR(cx, my, cz, t * 2, -0.3, 0, -0.3, 0.3, 0.6, 0.3, "#ffd84a");
    return { x: cx, y: my + 3, z: cz };
  }
  function balao3D(b, txt) {
    const p = R3.proj(b.x, b.y, b.z); if (!p) return;
    ctx.font = "bold 13px ui-monospace, monospace"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    const msg = "👆 " + txt, w = ctx.measureText(msg).width + 18, x = Math.max(w / 2 + 4, Math.min(tela.width - w / 2 - 4, p.x)), y = Math.max(70, p.y - 14);
    ctx.fillStyle = "#14182ef0"; ctx.fillRect(x - w / 2, y - 13, w, 26); ctx.strokeStyle = "#ffd84a"; ctx.lineWidth = 2; ctx.strokeRect(x - w / 2, y - 13, w, 26);
    ctx.beginPath(); ctx.moveTo(x - 6, y + 13); ctx.lineTo(x + 6, y + 13); ctx.lineTo(x, y + 20); ctx.closePath(); ctx.fillStyle = "#ffd84a"; ctx.fill();
    ctx.fillStyle = "#ffffff"; ctx.fillText(msg, x, y + 1); ctx.textBaseline = "alphabetic";
  }
  function fx3D(agora) {
    fx3d = fx3d.filter(f => agora - f.t0 < 1800);
    for (const f of fx3d) {
      const s = (agora - f.t0) / 1000, base = R3.alturaSala(sala.def, f.x, f.z);
      for (const c of f.conf) { const y = base + 1 + c.up * s - 9 * s * s; if (y < 0) continue; const x = f.x + Math.cos(c.a) * c.v * s, z = f.z + Math.sin(c.a) * c.v * s;
        R3.caixaR(x, y, z, s * 8 + c.a, -0.22, -0.22, -0.22, 0.22, 0.22, 0.22, c.c); }
      R3.poca(f.x, f.z, 2 + s * 8, "#ffffff", Math.max(0, 160 * (1 - s / 0.8)));
    }
  }
  function fx3D2(agora) {
    for (const f of fx3d) {
      const s = (agora - f.t0) / 1000, base = R3.alturaSala(sala.def, f.x, f.z);
      const p = R3.proj(f.x, base + 3 + s * 6, f.z); if (p) { ctx.globalAlpha = Math.max(0, 1 - s / 1.8); ctx.font = `${Math.round(26 + s * 10)}px sans-serif`; ctx.textAlign = "center";
        ctx.fillText(f.e, p.x, p.y); ctx.fillText(f.e, p.x - 26, p.y + 18 - s * 10); ctx.fillText(f.e, p.x + 26, p.y + 12 - s * 14); ctx.globalAlpha = 1; }
    }
  }

  // ---------- 🚜 FAZENDA no 3D: bichos de verdade andando nos cercados + tarefas de trabalho ----------
  const BICHOS_FAZ = [
    ...[0, 1, 2, 3].map(k => ({ tipo: "galinha", area: [6, 21, 23, 31], f: k * 1.9 })),
    ...[0, 1].map(k => ({ tipo: "vaca", area: [61, 15, 78, 28], f: k * 2.7 })),
    { tipo: "cavalo", area: [61, 39, 70, 52], f: 0.8 },
    ...[0, 1, 2].map(k => ({ tipo: "ovelha", area: [6, 40, 22, 52], f: k * 2.2 })),
  ];
  function posBichoFaz(b, t) {
    const [x0, z0, x1, z1] = b.area, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, rw = (x1 - x0) / 2 * 0.8, rh = (z1 - z0) / 2 * 0.8;
    const v = b.tipo === "galinha" ? 0.35 : b.tipo === "cavalo" ? 0.12 : 0.07, a = t * v + b.f * 3, c = t * v * 1.37 + b.f * 5;
    const x = cx + Math.sin(a) * rw, z = cz + Math.sin(c) * rh, dx = Math.cos(a) * rw, dz = Math.cos(c) * rh * 1.37;
    return { x, z, ang: Math.atan2(dx, dz), anda: Math.hypot(dx, dz) * v > 0.15 };
  }
  function bichoFaz3D(b, p, t) { bicho3D(b.tipo, p.x, 0, p.z, p.ang, t, p.anda, b.tipo === "cavalo" ? "#9a6438" : "#ffffff", b.tipo === "cavalo" ? "#4a2c18" : "#202024"); }
  // tarefas: vai, faz e entrega na barraca
  const TAREFAS_FAZ = [
    { id: "ovos", txt: "🥚 Recolha os ovos no galinheiro", n: 4, area: [6, 21, 23, 31], item: "ovo", fim: "🥚 Ovos entregues na barraca!" },
    { id: "leite", txt: "🥛 Tire o leite da vaca (fique perto dela)", n: 1, bicho: "vaca", seg: 2.5, fim: "🥛 Leite fresquinho entregue!" },
    { id: "milho", txt: "🌽 Colha o milho da horta", n: 4, area: [32, 31, 52, 49], item: "milho", fim: "🌽 Milho entregue na barraca!" },
    { id: "la", txt: "🐑 Tose a lã das ovelhas", n: 3, bicho: "ovelha", seg: 1.2, fim: "🧶 Lã entregue na barraca!" },
    { id: "cavalo", txt: "🐴 Escove o cavalo (fique perto dele)", n: 1, bicho: "cavalo", seg: 2.5, fim: "✨ Cavalo escovado e feliz!" },
  ];
  let tarefaF = null, tarefasFeitas = +(localStorage.getItem("ilha_fazenda_tarefas") || 0), proxTarefa = 0;
  const BARRACA = { x: 42, z: 19 };
  function novaTarefaF() {
    const d = TAREFAS_FAZ[proxTarefa++ % TAREFAS_FAZ.length], t = { ...d, feitos: 0, itens: [], feitosB: new Set(), seg0: 0, entregar: false };
    if (d.area) for (let k = 0; k < d.n; k++) t.itens.push({ x: d.area[0] + 1 + Math.random() * (d.area[2] - d.area[0] - 2), z: d.area[1] + 1 + Math.random() * (d.area[3] - d.area[1] - 2), ok: false });
    tarefaF = t; avisar("🚜 Nova tarefa: " + d.txt, 3500);
  }
  function marcador3D(x, y, z, t) {                    // seta dourada pulando em cima do alvo
    const my = y + Math.abs(Math.sin(t * 3)) * 0.8;
    R3.caixaR(x, my + 0.9, z, t * 2, -0.3, 0, -0.3, 0.3, 1.6, 0.3, "#ffd84a"); R3.caixaR(x, my, z, t * 2, -0.3, 0, -0.3, 0.3, 0.6, 0.3, "#ffd84a");
    R3.poca(x, z, 3, "#ffd84a", 90);
  }
  function fazenda3D(agora) {
    const t = agora / 1000, dtF = Math.min(0.1, t - (fazenda3D.ult || t)); fazenda3D.ult = t;
    const pb = BICHOS_FAZ.map(b => { b.pausa = b.pausa || 0;
      const p0 = posBichoFaz(b, t - b.pausa);
      if (Math.hypot(pos.x - p0.x, pos.y - p0.z) < 7) { b.pausa += dtF; p0.anda = false; }   // o bicho para quando você chega perto
      return { b, p: p0 }; });
    for (const { b, p } of pb) bichoFaz3D(b, p, t);
    // ninhos com ovos de enfeite no galinheiro e milho na horta (sempre)
    for (const [x, z] of [[6, 21.6], [9, 21.6], [12, 21.6]]) { R3.caixa(x - 0.9, 0, z - 0.6, x + 0.9, 0.4, z + 0.6, "#d8b860"); }
    if (!trab || sentado) { tarefaF = null; return; }
    if (!tarefaF) novaTarefaF();
    const tf = tarefaF;
    if (tf.entregar) {
      marcador3D(BARRACA.x, 4.6, BARRACA.z - 2, t);
      if (Math.hypot(pos.x - BARRACA.x, pos.y - BARRACA.z) < 6) {
        tarefasFeitas++; localStorage.setItem("ilha_fazenda_tarefas", tarefasFeitas);
        efeito3D({ x: BARRACA.x, y: BARRACA.z - 1, txt: "🧺" });
        avisar(`${tf.fim} Você já fez ${tarefasFeitas} tarefa${tarefasFeitas > 1 ? "s" : ""} na fazenda 🚜`, 3500);
        bonusFazenda();
        tarefaF = null; proxTarefaEm = agora + 1500;
      }
      return;
    }
    if (tf.itens.length) {
      for (const it of tf.itens) { if (it.ok) continue;
        if (tf.item === "ovo") { R3.caixa(it.x - 0.8, 0, it.z - 0.8, it.x + 0.8, 0.3, it.z + 0.8, "#d8b860"); R3.caixa(it.x - 0.32, 0.3, it.z - 0.25, it.x + 0.32, 1.1, it.z + 0.25, "#fbf4e4"); R3.caixa(it.x - 0.22, 1.1, it.z - 0.18, it.x + 0.22, 1.3, it.z + 0.18, "#fbf4e4"); }
        else { R3.caixa(it.x - 0.12, 0, it.z - 0.12, it.x + 0.12, 2.2, it.z + 0.12, "#4a9a3a"); R3.caixa(it.x - 0.3, 1.2, it.z - 0.3, it.x + 0.3, 2.4, it.z + 0.3, "#f0c040"); R3.caixa(it.x - 0.45, 1.0, it.z - 0.1, it.x + 0.45, 1.8, it.z + 0.1, "#5aaa48"); }
        marcador3D(it.x, 2.8, it.z, t + it.x);
        if (Math.hypot(pos.x - it.x, pos.y - it.z) < 2.2) { it.ok = true; tf.feitos++; efeito3D({ x: it.x, y: it.z, txt: tf.item === "ovo" ? "🥚" : "🌽" }); } }
    } else {
      let perto = null;
      for (const { b, p } of pb) if (b.tipo === tf.bicho && !tf.feitosB.has(b)) { marcador3D(p.x, b.tipo === "cavalo" ? 6.6 : b.tipo === "vaca" ? 5 : 3.4, p.z, t + b.f);
        if (Math.hypot(pos.x - p.x, pos.y - p.z) < 5.5) perto = { b, p }; }
      if (perto && !dir.x && !dir.y) { tf.seg0 = tf.seg0 || agora; tf.prog = Math.min(1, (agora - tf.seg0) / 1000 / tf.seg); tf.alvoP = perto.p;
        if (tf.prog >= 1) { tf.feitosB.add(perto.b); tf.feitos++; tf.seg0 = 0; tf.prog = 0; efeito3D({ x: perto.p.x, y: perto.p.z, txt: tf.id === "leite" ? "🥛" : tf.id === "la" ? "🧶" : "✨" }); } }
      else { tf.seg0 = 0; tf.prog = 0; }
    }
    if (tf.feitos >= tf.n) { tf.entregar = true; avisar("🧺 Agora leve até a barraca da fazenda!", 3000); }
  }
  let proxTarefaEm = 0;
  async function bonusFazenda() {                       // +3 🪙 por tarefa entregue (o banco confere: turno aberto, 25 s entre bônus, 30 por dia)
    try {
      if (logado()) { const { data, error } = await sb.rpc("bonus_fazenda"); if (error) return avisar("🧺 " + String(error.message || "").replace(/^[A-Z_]+: /, ""), 3500);
        moedas = Number(data.moedas); }
      else { moedas = Math.round((moedas + 3) * 100) / 100; localStorage.setItem("ilha_moedas_demo", moedas); }
      hud(); setTimeout(() => avisar("🪙 +3 moedas de bônus pela tarefa da fazenda!", 3000), 1800);
    } catch (e) { }
  }
  if (modoDemo()) { window.__faz = () => tarefaF; window.__ir = (x, y) => { alvo = { x, y }; }; window.__pos = () => pos; window.__neve = () => neveMontes; window.__perto = () => { let m = null, d = 1e9; for (const n of neveMontes) { const k = Math.hypot(n.x - pos.x, n.y - pos.y); if (k < d) { d = k; m = n; } } if (m) { pos.x = m.x + 2; pos.y = m.y; } return m; }; window.__dbg = () => ({ alvo, destino, dir: { ...dir }, auto: trav && trav.auto }); window.__parque = () => bichos; window.__bichos = () => BICHOS_FAZ.map(b => ({ tipo: b.tipo, ...posBichoFaz(b, performance.now() / 1000 - (b.pausa || 0)) })); }   // teste no PC
  function fazendaHUD() {
    if (!tarefaF || !trab) return;
    const tf = tarefaF, txt = tf.entregar ? "🧺 Leve até a barraca" : `${tf.txt}  ${tf.feitos}/${tf.n}`;
    ctx.font = "bold 13px ui-monospace, monospace"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    const w = Math.min(tela.width - 16, ctx.measureText(txt).width + 24), y = 150;
    ctx.fillStyle = "#2a1a0ef0"; ctx.fillRect(tela.width / 2 - w / 2, y - 15, w, 30); ctx.strokeStyle = "#7ae05a"; ctx.lineWidth = 2; ctx.strokeRect(tela.width / 2 - w / 2, y - 15, w, 30);
    ctx.fillStyle = "#ffffff"; ctx.fillText(txt, tela.width / 2, y + 1);
    if (tf.prog > 0 && tf.alvoP) { const p = R3.proj(tf.alvoP.x, 7.5, tf.alvoP.z); if (p) { ctx.fillStyle = "#14182ef0"; ctx.fillRect(p.x - 32, p.y - 6, 64, 12); ctx.fillStyle = "#7ae05a"; ctx.fillRect(p.x - 30, p.y - 4, 60 * tf.prog, 8); } }
    ctx.textBaseline = "alphabetic";
  }

  // hora de Brasília (UTC-3) para o dia e a noite do 3D; teste: ?demo=...&hora=20.5
  const horaBR = () => { if (modoDemo() && qsDemo.get("hora")) return +qsDemo.get("hora"); const d = new Date(); return ((d.getUTCHours() + 21) % 24) + d.getUTCMinutes() / 60; };
  function quadro3D(dt, agora) {
    ctx.clearRect(0, 0, tela.width, tela.height);
    if (fute) { desenharFute(dt, agora); return; }
    if (surf) { desenharSurf(dt, agora); return; }
    if (penal) { desenharPenal(dt, agora); return; }
    if (cctv) { desenharCCTV(agora); return; }
    if (pesca) logicaPesca(agora);
    R3.comecar();
    const U = R3.U, eu0 = souId() || "eu", andando = !!(dir.x || dir.y);
    // eu
    let angEu = andando ? Math.atan2(dir.x, dir.y) : rumos.has(eu0) ? rumos.get(eu0) : 0;
    if (pesca) angEu = Math.atan2(pesca.bx - pos.x, pesca.by - pos.y);
    const pula = sala && atividade && (atividade.e === "🥋" || atividade.e === "🏋️") && agora < atividade.ate ? Math.abs(Math.sin(agora / 110)) : 0;
    const mv = dirigindo && !barco && !sala ? meuVeiculo() : null;
    if (embarcado && !pesca && outros.get(embarcado.dono)) angEu = rumoDe(outros.get(embarcado.dono));
    const cabEu = boneco3D(eu0, pos.x, pos.y, { sa: !!sala, st: !!sentado, b: barco && !sala, bt: equip.barco, emb: !!embarcado, v: [vis.pele, vis.cabelo, pelada ? TIMES[pelada.time].roupa : vis.roupa], tt: minhaTattoo(), ac: meuAcessorio(),
      ps: passo, an: andando, ang: angEu, pula: pula || (sentado && sentado.acao === "torcer" && performance.now() - olaT < 3600 ? Math.abs(Math.sin(agora / 140)) * 1.2 : 0), vm: mv ? VEIC[mv.item] : 0, fa: minhaFarda() }, true);
    if (alvo) { const ya = sala ? 0.02 : R3.chao(alvo.x, alvo.y) + 0.05; R3.caixa(alvo.x - 0.9, ya, alvo.y - 0.9, alvo.x + 0.9, ya + 0.12, alvo.y + 0.9, "#ffcd50"); }
    // outros jogadores
    const lista = [];
    for (const o of outros.values()) {
      const nm = nomesOn[o.id]; if (!nm) continue;
      if (sala ? o.sa !== sala.id : !!o.sa) continue;
      if (!sala && (Math.abs(o.rx - pos.x) > 160 || Math.abs(o.ry - pos.y) > 220)) continue;
      const vx = o.rx - (o.ux === undefined ? o.rx : o.ux), vz = o.ry - (o.uz === undefined ? o.ry : o.uz); o.ux = o.rx; o.uz = o.ry;
      let ang = rumos.has(o.id) ? rumos.get(o.id) : 0;
      if (Math.hypot(vx, vz) > 0.02) ang = Math.atan2(vx, vz);
      if (o.p && o.bx !== null && o.bx !== undefined) ang = Math.atan2(o.bx - o.rx, o.by - o.ry);
      else if (o.emb) { const cap = o.emb === souId() ? null : outros.get(o.emb); ang = cap ? rumoDe(cap) : rumos.get(eu0) ?? ang; }
      const cab = boneco3D(o.id, o.rx, o.ry, { sa: !!o.sa, st: !!o.st, b: !!o.b && !o.sa, bt: o.bt, emb: !!o.emb, v: vTime(o.v, timeDe(o)), tt: o.tt, ac: o.ac, ps: o.passo, an: o.passo > 0, ang,
        pula: o.t === "🥋" || o.t === "🏋️" ? Math.abs(Math.sin(agora / 110)) : 0, vm: o.ve && !o.b && !o.sa ? o.vm || 1.3 : 0, fa: o.fa }, false);
      lista.push({ o, nm, cab });
    }
    let rot = [], clima = null, pp3 = null, bal = null;
    if (sala) {
      rot = salaFixos3D(agora);
      clima = clima3D(sala.def, agora);
      pp3 = sentado ? null : pontoPerto();
      moveisSala3D(sala.def, agora, pp3);
      if (sala.def === SALAS.fazenda) fazenda3D(agora);
      if (sala.def === SALAS.estadio) rot = rot.concat(estadioSala3D(agora));
      if (sala.id === "terranova") terranova3D(agora);
      if (pp3) bal = destaque3D(sala.def, pp3, agora);
      salaView = { G: 6, ox: 0, oy: 130 };
    } else {
      // bichinhos, pombos, frutas, casas melhoradas, obra e rede do futevôlei
      for (const b of bichos) { if (Math.abs(b.x - pos.x) > 120 || Math.abs(b.y - pos.y) > 160) continue;
        const s = SPR[b.tipo], e = b.tipo === "pato" ? 0.6 : 0.75, pul = b.carinho > 0 ? Math.abs(Math.sin(agora / 90)) * e * 1.5 : 0;
        const y = b.agua ? R3.aguaEm() + 0.1 : 0;
        bicho3D(b.tipo, b.x, y + pul, b.y, b.lado > 0 ? Math.PI / 2 : -Math.PI / 2, agora / 1000, !!b.alvo, s.cor, s.esc, 1.6);
        if (b.carinho > 0) { const p = R3.proj(b.x, y + s.px.length * e + 1, b.y); if (p) { ctx.font = "18px sans-serif"; ctx.textAlign = "center";
          for (let k = 0; k < 3; k++) { const t = (1.6 - b.carinho + k * 0.4) % 1.6; ctx.globalAlpha = Math.max(0, 1 - t / 1.6); ctx.fillText("❤️", p.x + (k - 1) * 14, p.y - t * 40); }
          ctx.globalAlpha = 1; } } }
      for (const p of POMBOS) { if (!pombosLivres[p.id]) continue; const q = posPombo(p, agora); if (Math.abs(q.x - pos.x) > 120 || Math.abs(q.y - pos.y) > 160) continue;
        bicho3D("pombo", q.x, Math.abs(Math.sin(agora / 180 + p.fase)) * 0.3, q.y, Math.cos(agora / 1300 + p.fase) > 0 ? Math.PI / 2 : -Math.PI / 2, agora / 1000, true, 0, 0, 1.4); }
      for (const a of ARV) { const n = frutasN[a.id] || 0; if (!n || Math.abs(a.x - pos.x) > 140 || Math.abs(a.y - pos.y) > 180) continue;
        [[-2, -2], [2, -1], [0, 2]].slice(0, n).forEach(([dx, dy]) => R3.caixa(a.x + dx * 1.3 - 0.5, 3.0, a.y + dy * 1.3 - 0.5, a.x + dx * 1.3 + 0.5, 4.0, a.y + dy * 1.3 + 0.5, FRUTA_COR[a.fruta] || "#e04040")); }   // frutas penduradas embaixo da copa
      casas3D(); mar3D(agora); presentes3D(agora); neve3D(dt); gelo3D(); misterio3D(agora); prefeito3D(agora); madeireira3D(agora); tnMundo3D(agora);
      { const lc = lugares.find(l => l.nome === "Catedral");                                   // pombinhos ciscando na frente da Catedral
        if (lc && Math.abs((lc.x0 + lc.x1) / 2 - pos.x) < 120 && Math.abs(lc.y1 - pos.y) < 150) { const t = agora / 1000, cx = (lc.x0 + lc.x1) / 2;
          [[-7, -1.5], [-4.5, 0.2], [5, -0.8], [8, 0.6], [-11, -4]].forEach(([dx, dz], k) => {
            const u = t * 0.35 + k * 1.7, x = cx + dx + Math.sin(u) * 1.6, z = lc.y1 - 2.2 + dz + Math.sin(u * 0.7 + k) * 0.6;
            bicho3D("pombo", x, Math.abs(Math.sin(t * 6 + k)) * 0.12, z, Math.cos(u) > 0 ? Math.PI / 2 : -Math.PI / 2, t, true, 0, 0, 1.3); }); } }
      for (const ob of obra3D()) rot.push(ob);
      if (Math.abs(REDE.x0 - pos.x) < 150 && Math.abs(REDE.y - pos.y) < 200) {
        R3.caixa(REDE.x0, 0, REDE.y - 0.3, REDE.x0 + 0.6, 6, REDE.y + 0.3, "#6e4a2a"); R3.caixa(REDE.x1, 0, REDE.y - 0.3, REDE.x1 + 0.6, 6, REDE.y + 0.3, "#6e4a2a");
        R3.caixa(REDE.x0 + 0.6, 5.4, REDE.y - 0.06, REDE.x1, 5.9, REDE.y + 0.06, "#f4f4f4");
        for (let k = 0; k < 3; k++) R3.caixa(REDE.x0 + 0.6, 3.6 + k * 0.6, REDE.y - 0.03, REDE.x1, 3.75 + k * 0.6, REDE.y + 0.03, "#e8e8f0");
        rot.push({ txt: "🏐", x: REDE.x1 + 2.5, y: 0, z: REDE.y, emoji: 2.6 });
      }
    }
    if (sala) fx3D(agora);
    const yw3 = window.Ilha3D.yaw, emPe = innerHeight > innerWidth * 1.15, desl = emPe ? (sala ? 6 : 9) : 0;   // em pé: o boneco fica mais pra cima (os botões ficam embaixo)
    R3.render({ alvo: sala ? [pos.x + Math.sin(yw3) * desl, cabEu[4] + 4, pos.y + Math.cos(yw3) * desl] : [pos.x + Math.sin(yw3) * desl, cabEu[4] + 3, pos.y + Math.cos(yw3) * desl], sala: sala ? sala.def : null, t: agora / 1000, eu: barco ? null : [pos.x, cabEu[4], pos.y],
      atras: cabEu[3], seguir: andando && !alvo && joy.id === null, clima, hora: horaBR() });

    // ----- por cima do 3D: decoração das salas, nomes, emojis, linha de pesca, seta -----
    if (sala) {
      const d = sala.def, P = d.parede;
      moveisTextos3D(d);
      if (d === SALAS.fazenda) fazendaHUD();
      if (d === SALAS.estadio) { estadioRotulos3D(agora); narracaoHUD(118); }
      if (bal && pp3 && !window.__semBalao) balao3D(bal, pp3.txt);
      if (fx3d.length) fx3D2(agora);
      texto3D("SAÍDA", d.w / 2, 0.3, d.h + 1.6, 1.5, "#ffcd50");
      for (const r of rot) texto3D(r[0], r[1], r[2], r[3], r[4], r[5]);
      if (arcade) { atualizarArcade(dt, agora); const a = arcade;
        if (a) { for (const o of a.objs) { const p = R3.proj(o.x, 0.4, o.y); if (p) { ctx.font = `${Math.max(16, Math.round(R3.escala(o.x, 0, o.y) * 3.2))}px sans-serif`; ctx.textAlign = "center"; ctx.fillText(o.e, p.x, p.y); } }
          const txt = a.fim ? a.msg : a.tipo === "peixes" ? `🐟 ${a.pts} peixes · ❤️ ${a.vidas} · recorde ${recordeArcade}` : `🐦 ${a.pts} s · recorde ${recordeArcade}`;
          ctx.font = "bold 14px ui-monospace, monospace"; const w = ctx.measureText(txt).width + 20;
          ctx.fillStyle = "#14182ef0"; ctx.fillRect(tela.width / 2 - w / 2, 96, w, 26); ctx.strokeStyle = "#4af0e8"; ctx.lineWidth = 2; ctx.strokeRect(tela.width / 2 - w / 2, 96, w, 26);
          ctx.fillStyle = "#4af0e8"; ctx.fillText(txt, tela.width / 2, 114); } }
    } else for (const r of rot) {
      if (r.etiqueta) { const p = R3.proj(r.x, r.y, r.z); if (p) etiqueta(p.x, p.y, r.txt); }
      else if (r.emoji) texto3D(r.txt, r.x, r.y, r.z, r.emoji, "", true);
      else if (r.larg) letreiroLED(r, agora);
      else texto3D(r.txt, r.x, r.y, r.z, r.tam || 2.6, "#ffffff");
      if (r.placa) { const [tx, px, py, pz] = r.placa; texto3D(tx, px, py, pz, 0.9, "#ffffff"); }
    }
    for (const { o, nm, cab } of lista) {
      if (o.p && o.bx !== null && o.bx !== undefined) pesca3D(cab, o.bx, o.by, agora - (o.pIni || agora), agora);
      if (o.pegouEm && agora - o.pegouEm < 900) { const t = (agora - o.pegouEm) / 900, p = R3.proj(cab[0], cab[1] + Math.sin(t * Math.PI) * 4, cab[2]);
        if (p) { ctx.font = "20px sans-serif"; ctx.textAlign = "center"; ctx.fillText("🐟", p.x, p.y); } }
      rotulos3D(cab, nm.nome + (o.tt ? " " + o.tt : "") + (o.nv ? " ⭐" + o.nv : ""), nm.cargo, o.emo && agora < o.emoAte ? o.emo : o.t, o.t === "🎤", agora);
    }
    if (pesca) pesca3D(cabEu, pesca.bx, pesca.by, agora - pesca.t0, agora, fisgaMs());
    const ic = meuEmo && agora - meuEmo.t < 3500 ? meuEmo.e : trab ? trab.info.emoji : atividade && agora < atividade.ate ? atividade.e : "";
    rotulos3D(cabEu, nome + (minhaTattoo() ? " " + minhaTattoo() : "") + meuNivelTxt(), cargo, ic, !!(atividade && atividade.e === "🎤" && agora < atividade.ate), agora);
    const mc3 = !sala && casaMinha();
    if (mc3) { const nv = niveis[meuInsta()] || 1, pp = R3.proj(mc3.x, nv >= 3 ? 30 : nv === 2 ? 17 : 12, mc3.y); if (pp) placaCasa(pp.x, pp.y, agora); }
    if (sala) desenharVozSala();
    else if (destino) { const meio = R3.proj(pos.x, cabEu[4] + 3, pos.y), d = Math.hypot(destino.x - pos.x, destino.y - pos.y) || 1,
        lado = R3.proj(pos.x + (destino.x - pos.x) / d * 6, cabEu[4] + 3, pos.y + (destino.y - pos.y) / d * 6);
      if (meio && lado) desenharSeta(meio.x, meio.y, agora, Math.atan2(lado.y - meio.y, lado.x - meio.x)); }
    $("emos").hidden = !souId();
  }
  // ---------- laço do jogo ----------
  let antes = performance.now(), guardado = 0, ultimaInfo = "";
  function quadro(agora) {
    const dt = Math.min(trav ? 0.25 : 0.05, (agora - antes) / 1000); antes = agora;   // na travessia o tempo é o real (PC/celular lento não atrasa a viagem)
    let vx = 0, vy = 0;
    for (const k in teclas) { vx += T[k][0]; vy += T[k][1]; }
    for (const k in botoes) { const [a, b] = k.split(",").map(Number); vx += a; vy += b; }
    vx += joy.x; vy += joy.y;
    if (modo3d && (vx || vy)) { const yw = window.Ilha3D.yaw, c = Math.cos(yw), s = Math.sin(yw); [vx, vy] = [vx * c + vy * s, -vx * s + vy * c]; }
    if (trav) travTick(dt, agora, !!(vx || vy));
    if (!vx && !vy && alvo) {
      const dx = alvo.x - pos.x, dy = alvo.y - pos.y, d = Math.hypot(dx, dy);
      if (d < 1) alvo = null; else { vx = dx / d; vy = dy / d; }
    }
    if (pesca || fute || penal || surf) { vx = vy = 0; alvo = null; }
    if (embarcado) { vx = vy = 0; alvo = null; seguirCapitao(); }
    if (abordado) { vx = vy = 0; alvo = null; }                       // 👮 enquadro: proibido recusar, fica parado até ser liberado
    if (sentado && (vx || vy)) levantar();
    // 11/12: a patrulha só termina no botão "Encerrar patrulha" (entrar em lugares, barco ou pesca não encerram mais)
    if (trab && trab.patrulha && !sala) trab.patrulha.saiu = true;
    if (trab && trab.info.gabinete && (!sala || sala.id !== "prefeitura")) { trab = null; avisar("Você saiu do gabinete: o trabalho parou. 👋"); }
    if (trab && !trab.patrulha && !trab.info.gabinete && (vx || vy) && !(modo3d && sala && sala.def === SALAS.fazenda)) { trab = null; avisar("Você saiu do trabalho. 👋"); }   // na fazenda 3D dá para andar trabalhando (tarefas)
    if (trab && trab.patrulha) { const pt = trab.patrulha; if (!sala) pt.andou += Math.hypot(pos.x - pt.ux, pos.y - pt.uy); pt.ux = pos.x; pt.uy = pos.y; }
    if (trab && performance.now() - trab.t0 >= MINUTO) (trab.obra ? pagarObra() : pagar());
    const m = Math.hypot(vx, vy); if (m > 1) { vx /= m; vy /= m; }
    dir = { x: vx, y: vy };
    if (patins && !sala && !barco) {                               // ⛸️ no gelo: mais rápido e desliza (demora para frear, quica na borda)
      const k = Math.min(1, (vx || vy ? 2.0 : 0.55) * dt);
      gelV.x += (vx * VEL * 1.9 - gelV.x) * k; gelV.y += (vy * VEL * 1.9 - gelV.y) * k;
      const nx = pos.x + gelV.x * dt, ny = pos.y + gelV.y * dt;
      if (anda(nx, ny)) { pos.x = nx; pos.y = ny; }
      else if (anda(nx, pos.y)) { pos.x = nx; gelV.y *= -0.45; }
      else if (anda(pos.x, ny)) { pos.y = ny; gelV.x *= -0.45; }
      else { gelV.x *= -0.45; gelV.y *= -0.45; }
      const sp = Math.hypot(gelV.x, gelV.y);
      if (Math.abs(gelV.x) > 1) olhando = gelV.x > 0 ? 1 : -1;
      if (sp > 4) { dir = { x: gelV.x / sp, y: gelV.y / sp }; passo += dt * 3; const u = rastro[rastro.length - 1];
        if (!u || Math.hypot(u.x - pos.x, u.y - pos.y) > 0.8) rastro.push({ x: pos.x, y: pos.y, t: performance.now() }); } else passo = 0;
      alvo = alvo && Math.hypot(alvo.x - pos.x, alvo.y - pos.y) > 2 ? alvo : null;
    } else if (vx || vy) {
      const vv = velAgora(), nx = pos.x + vx * vv * dt, ny = pos.y + vy * vv * dt;
      let moveu = false;
      if (trav && barco) {                                     // travessia: passos curtinhos (não pula por cima de nada nem para longe do cais)
        let falta = vv * dt; if (alvo) falta = Math.min(falta, Math.hypot(alvo.x - pos.x, alvo.y - pos.y));
        while (falta > 0.01) { const st = Math.min(1.5, falta), ax = pos.x + vx * st, ay = pos.y + vy * st; falta -= st;
          if (navTrav(ax, ay)) { pos.x = ax; pos.y = ay; moveu = true; }
          else if (vx && navTrav(ax, pos.y)) { pos.x = ax; moveu = true; }
          else if (vy && navTrav(pos.x, ay)) { pos.y = ay; moveu = true; }
          else break; } }
      else if (anda(nx, ny)) { pos.x = nx; pos.y = ny; moveu = true; }
      else if (vx && anda(nx, pos.y)) { pos.x = nx; moveu = true; }
      else if (vy && anda(pos.x, ny)) { pos.y = ny; moveu = true; }
      if (!moveu && alvo) alvo = null;
      if (vx) olhando = vx > 0 ? 1 : -1;
      passo += dt * 7;
    } else passo = 0;

    // destrava: se o boneco ficou num lugar impossível (barco em terra ou a pé dentro de parede), leva para o lugar certo mais perto
    if (!sentado && !embarcado && !anda(pos.x, pos.y)) {          // também dentro das salas: ao levantar do sofá/banco, sai de cima do móvel
      const p = acharLugar(pos, barco, 14);
      if (p) pos = p; else if (!sala) { const q = acharLugar(pos, !barco, 14); if (q) { barco = !barco; pos = q; } }
      alvo = null; forcar = true;
    }
    // botão do barco
    destinoAcao = sala || fute ? null : barco ? pertoDe(1, 8) : pertoDe(2, 14);
    $("acao").hidden = !destinoAcao || !!pesca || !!embarcado;
    if (destinoAcao) $("acao").textContent = barco ? "🏝️ Descer em terra" : `${(catP(equip.barco) || PADRAO_P.barquinho).e} Entrar ${equip.barco === "barquinho" ? "no barquinho" : equip.barco === "traineira" ? "na traineira" : equip.barco === "lancha" ? "na lancha" : "no bote"}`;
    moverBichos(dt); moverOutros(dt, agora); enviarPosicao(agora);
    if (sala || est) estadioTick(dt, agora);
    pertoBicho = null; let dB = Infinity;
    if (!barco && !sala && !fute) for (const b of bichos) { const d = Math.hypot(b.x - pos.x, b.y - pos.y);
      if (d < (b.agua ? 22 : 12) && d < dB) { dB = d; pertoBicho = b; } }
    $("carinho").hidden = !pertoBicho || !!pesca || !!trab || !!sala || !!fute;
    if (pescaAuto && !pesca && (dir.x || dir.y)) pararPesca("🚶 Você saiu da pescaria.");
    $("pescar").hidden = !(pescaAuto || (!pesca && lugarPesca()));
    if (pescaAuto) { const el = performance.now() - pescaIni, bl = Math.min(100, Math.floor(el / 60000) * 10), b = Math.max(pescaBonus, bl), falta = Math.ceil((60000 - el % 60000) / 1000);
      $("pescar").textContent = `⏹ Parar · ${pescados} 🐟 · 🔥+${b}%` + (b < 100 ? ` · +10% em ${Math.floor(falta / 60)}:${String(falta % 60).padStart(2, "0")}` : " (máximo!)"); }
    else $("pescar").textContent = "🎣 Pescar";
    const lj = lojaAqui(); $("loja").hidden = !lj;
    if ($("atm")) $("atm").hidden = !atmAqui();
    if ($("urna")) $("urna").hidden = !naPrefeitura() || !(eleicaoAt && eleicaoAt.status === "aberta");   // urna só com eleição aberta
    $("vender").hidden = !naBarraca(); $("lojapesca").hidden = !naBarraca(); botoesTraineira(); botoesPolicia();
    $("reciclar").hidden = !(noLixao() && qtdLixo() > 0);
    if (!$("reciclar").hidden) $("reciclar").textContent = `♻️ Reciclar ${qtdLixo()} lixo${qtdLixo() > 1 ? "s" : ""}`;
    const pc = pertoDeCasa() && (logado() && vinc && vinc.status === "aprovado" || modoDemo()) && nivelMeu() < 3;
    $("casa").hidden = !pc;
    if (pc) $("casa").textContent = `🏗️ Virar ${NOME_NIVEL[nivelMeu() + 1]} (${CUSTO_CASA[nivelMeu()]} 🪙)`;
    const mv = meuVeiculo(); if (!mv) dirigindo = false;
    $("dirigir").hidden = !mv || barco || !!pesca || (!!trab && !trab.patrulha) || !!sala || !!fute || tratorAte > Date.now();
    if (mv) $("dirigir").textContent = dirigindo ? "🚶 Andar a pé" : `${mv.emoji} Ir de ${mv.item}`;
    $("pombo").hidden = !pomboPerto();
    $("entregar").hidden = !(naPrefeitura() && qtdPombos() > 0);
    if (!$("entregar").hidden) $("entregar").textContent = `🏛️ Entregar ${qtdPombos()} pombo${qtdPombos() > 1 ? "s" : ""} na Prefeitura`;
    const arv = arvorePerto(); $("colher").hidden = !arv;
    if (arv) $("colher").textContent = frutasN[arv.id] > 0 ? `${arv.emoji} Colher ${arv.fruta.toLowerCase()} (${frutasN[arv.id]})` : "🌱 Árvore sem frutas";
    if (Math.floor(agora / 1000) !== Math.floor((agora - 17) / 1000)) hud();
    if (lj) $("loja").textContent = LOJAS[lj].botao;
    botoesImersao(agora);
    const infoT = !barco && !pesca && !fute ? meuTrabalho() : null;
    $("trabalhar").hidden = !!pelada || !!penal || !(trab || (infoT && dentro(infoT.onde) && (!infoT.soSala || naDelegacia())));
    if (trab) { const seg = Math.max(0, Math.ceil((MINUTO - (performance.now() - trab.t0)) / 1000));
      $("trabalhar").textContent = trab.patrulha ? `⏹ Encerrar patrulha · +${trab.info.salario} 🪙 em ${seg}s` : `⏹ Parar · +${trab.info.salario} 🪙 em ${seg}s`; }
    else if (infoT) $("trabalhar").textContent = `${infoT.emoji} Trabalhar · ${infoT.salario} 🪙/min`;
    if (pertoBicho) $("carinho").textContent = `❤️ Fazer carinho ${pertoBicho.art || "no"} ${pertoBicho.nome}`;
    const inf = pertoBicho && agora > infoAte ? `${EMOJI[pertoBicho.tipo]} ${pertoBicho.nome} · morador do Parque da Lagoa` : infoPerto();
    if (agora > infoAte && inf !== ultimaInfo) { $("info").textContent = inf; ultimaInfo = inf; }
    botoesNeve(agora); botoesPatins(); botoesPrefeito(); botoesTN(agora); botoesTerraNova();
    { const pp = presentePerto(); $("presente").hidden = !pp; if (pp) $("presente").textContent = pp.dourado ? "🌟 ABRIR PRESENTE DOURADO!" : "🎁 ABRIR PRESENTE!"; }
    if (surf) for (const b of document.querySelectorAll(".acoes button")) if (b.id !== "surf") b.hidden = true;   // surfando: só o botão de sair

    if (modo3d) { quadro3D(dt, agora); desenharFlocos(dt);
      if (agora - guardado > 2000 && !barco && !sala) { localStorage.setItem("ilha_pos", JSON.stringify(pos)); guardado = agora; }
      requestAnimationFrame(quadro); return; }
    if (sala) { desenharSala(agora); desenharVozSala(); if (cctv) desenharCCTV(agora); if (arcade) desenharArcade(dt, agora); if (penal) desenharPenal(dt, agora); $("emos").hidden = !souId(); requestAnimationFrame(quadro); return; }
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
    desenharCasas(); desenharObra(agora); desenharRede(); desenharFrutas(); desenharGelo2D(agora); misterio2D(agora); prefeito2D(agora); madeireira2D(agora); desenharPombos(agora); desenharNeve2D(dt); desenharPresentes(agora);
    desenharOutros(agora, c, o => !o.sa);
    let topo = sy - 9 * c;
    if (barco && embarcado) { const b = Math.sin(agora / 1000 * 3) * F * 0.3; boneco(sx, sy - F + b, c); topo = sy - 9 * F + b; }
    else if (barco) { const b = desenharBarco(sx, sy, agora / 1000, equip.barco), pl = equip.barco === "traineira" ? posLugar(0, 0, olhando === -1 ? -Math.PI / 2 : Math.PI / 2, 0) : { x: -1.5, y: 0 };
      boneco(sx + pl.x * F, sy - F + b + pl.y * F, c); topo = sy - 9 * F + b; }
    else { ctx.fillStyle = "#0006"; ctx.fillRect(sx - 2 * c, sy - c * 0.3, 4 * c, c * 0.6); boneco(sx, sy, c);
      const mv2 = dirigindo ? meuVeiculo() : null;
      if (mv2) { ctx.font = `${Math.max(18, F * 4.5)}px sans-serif`; ctx.textAlign = "center"; ctx.fillText(mv2.emoji, sx, sy + c * 1.5); sirene2D(sx, sy, mv2.emoji, agora); } }
    naTela.filter(b => b.y > pos.y).forEach(b => desenharBicho(b, agora));
    if (pesca) { const plm = barco && !embarcado && equip.barco === "traineira" ? posLugar(0, 0, olhando === -1 ? -Math.PI / 2 : Math.PI / 2, 0) : null;
      barco ? desenharPesca(Math.round(sx + (embarcado ? 0 : plm ? plm.x : -1.5) * F), sy - F + (plm ? plm.y * F : 0), c, agora) : desenharPesca(sx, sy, c, agora); }
    if (trab) { ctx.font = `${Math.max(16, F * 3.5)}px sans-serif`; ctx.textAlign = "center";
      ctx.fillText(trab.info.emoji, sx, topo - 26 - Math.abs(Math.sin(agora / 250)) * F * 2 - (cargo ? 18 : 0)); }
    if (meuEmo && agora - meuEmo.t < 3500) { ctx.font = `${Math.max(16, F * 3.5)}px sans-serif`; ctx.textAlign = "center";
      ctx.fillText(meuEmo.e, sx, topo - 26 - (cargo ? 18 : 0) - (trab ? 24 : 0) - Math.abs(Math.sin(agora / 250)) * F * 1.5); }
    etiqueta(sx, topo - 4, nome + (minhaTattoo() ? " " + minhaTattoo() : "") + meuNivelTxt());
    if (cargo) etiqueta(sx, topo - 22, cargo);
    $("emos").hidden = !souId();
    const mc2 = !sala && casaMinha();
    if (mc2) { const hx = (mc2.x - camX) * F, hy = (mc2.y - camY) * F - 6 * F; if (hx > -60 && hx < tela.width + 60 && hy > -30 && hy < tela.height + 30) placaCasa(hx, hy, agora); }
    desenharSeta(sx, sy, agora);
    if (fute) desenharFute(dt, agora);
    desenharFlocos(dt);

    if (agora - guardado > 2000 && !barco && !sala) { localStorage.setItem("ilha_pos", JSON.stringify(pos)); guardado = agora; }
    requestAnimationFrame(quadro);
  }
  if (R3 && localStorage.getItem("ilha_3d") === "1") ligar3D(true);   // quem escolheu o 3D continua no 3D
  requestAnimationFrame(quadro);
})();
