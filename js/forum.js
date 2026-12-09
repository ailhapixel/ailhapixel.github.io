"use strict";
if (window.top !== window.self) window.top.location = window.self.location.href;
(async function () {
  const URL_SB = "https://jzejikkxjgrjzijqvycg.supabase.co";
  const CHAVE = "sb_publishable_6tbWZtiXOW5ENWrURkn2WQ_40z2LzJ1";   // chave pública (feita para ficar no site)
  // erro vindo do login (Google/Supabase devolvem na URL)
  const qs = new URLSearchParams(location.search), hs = new URLSearchParams(location.hash.slice(1));
  const erroUrl = qs.get("error_description") || hs.get("error_description") || qs.get("error") || hs.get("error");
  const sb = window.supabase.createClient(URL_SB, CHAVE, { auth: { flowType: "pkce", detectSessionInUrl: true, persistSession: true } });
  window.__sb = sb;
  const $ = id => document.getElementById(id);
  const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
  const POR_PAGINA = 60;
  let eu = null, perfil = null, souAdmin = false, banido = false, limite = POR_PAGINA;

  const rtf = new Intl.RelativeTimeFormat("pt-BR", { numeric: "auto" });
  function quando(iso) {
    const s = (new Date(iso) - Date.now()) / 1000;
    for (const [u, n] of [["day", 86400], ["hour", 3600], ["minute", 60]]) if (Math.abs(s) >= n) return rtf.format(Math.round(s / n), u);
    return "agora";
  }
  function erroAmigavel(e) {
    const m = (e && (e.message || e.details)) || String(e);
    if (m.includes("PALAVRAO")) return "🚫 " + m.split("PALAVRAO:")[1].trim();
    if (m.includes("DEVAGAR")) return "⏱️ " + m.split("DEVAGAR:")[1].trim();
    if (m.includes("BANIDO")) return "🔨 Sua conta foi banida do fórum.";
    if (m.includes("duplicate") || m.includes("23505")) return "Esse apelido já existe. Escolha outro.";
    return "Algo deu errado: " + m;
  }

  // ---------- sessão ----------
  async function carregarSessao() {
    const { data: { session } } = await sb.auth.getSession();
    eu = session ? session.user : null;
    perfil = null; souAdmin = false; banido = false;
    if (eu) {
      const [p, a, b] = await Promise.all([
        sb.from("perfis").select("apelido").eq("id", eu.id).maybeSingle(),
        sb.from("admins").select("user_id").eq("user_id", eu.id).maybeSingle(),
        sb.from("banidos").select("user_id").eq("user_id", eu.id).maybeSingle(),
      ]);
      perfil = p.data; souAdmin = !!a.data; banido = !!b.data;
    }
    $("caixa-entrar").hidden = !!eu;
    $("caixa-perfil").hidden = !(eu && !perfil && !banido);
    $("caixa-escrever").hidden = !(eu && perfil && !banido);
    $("caixa-banido").hidden = !banido;
    $("painel").hidden = !souAdmin;
    if (perfil) $("eu").textContent = perfil.apelido + (souAdmin ? " 🛡️" : "");
    $("aviso-boneco").hidden = true;
    if (eu && perfil && !banido) {
      const v = await sb.from("vinculos").select("status").eq("user_id", eu.id).maybeSingle();
      $("aviso-boneco").hidden = !!(v.data && v.data.status === "aprovado");
    }
  }

  $("entrar").onclick = () => sb.auth.signInWithOAuth({ provider: "google",
    options: { redirectTo: location.origin + location.pathname } });
  $("sair").onclick = async () => { await sb.auth.signOut(); await carregarSessao(); await carregar(); };

  $("salvar-perfil").onclick = async () => {
    const ap = $("apelido").value.trim().replace(/\s+/g, " ");
    $("erro-perfil").textContent = "";
    if (ap.length < 2) return $("erro-perfil").textContent = "O apelido precisa ter pelo menos 2 letras.";
    if (!$("idade").checked) return $("erro-perfil").textContent = "Marque a caixinha de idade e regras para continuar.";
    const { error } = await sb.from("perfis").insert({ id: eu.id, apelido: ap });
    if (error) return $("erro-perfil").textContent = erroAmigavel(error);
    await carregarSessao();
  };

  $("texto").oninput = () => $("cont").textContent = $("texto").value.length;
  $("enviar").onclick = async () => {
    const t = $("texto").value.trim();
    $("erro-envio").textContent = "";
    if (!t) return;
    $("enviar").disabled = true;
    const { error } = await sb.from("mensagens").insert({ autor: eu.id, texto: t });
    $("enviar").disabled = false;
    if (error) { $("erro-envio").textContent = erroAmigavel(error); if (String(error.message).includes("BANIDO")) carregarSessao(); return; }
    $("texto").value = ""; $("cont").textContent = "0";
    await carregar();
  };

  // ---------- mensagens ----------
  async function acao(fn, aviso) {
    if (aviso && !confirm(aviso)) return;
    const { error } = await fn();
    if (error) alert(erroAmigavel(error));
    await carregar();
  }

  function cartaoMsg(m, nDen) {
    const d = el("div", "msg" + (m.fixada ? " fixada" : "") + (m.oculta ? " oculta" : ""));
    const cab = el("div", "cab");
    const oficial = !m.autor;
    cab.append(el("span", "quem" + (oficial ? " oficial" : ""), oficial ? "🏝️ ILHA PIXEL" : (m.perfis ? m.perfis.apelido : "morador")));
    if (m.fixada) cab.append(el("span", "tag", "📌 fixada"));
    if (m.oculta) cab.append(el("span", "tag", "oculta" + (nDen ? ` · ${nDen} denúncias` : "")));
    else if (souAdmin && nDen) cab.append(el("span", "tag", `🚩 ${nDen}`));
    if (!m.fixada) cab.append(el("span", "quando", quando(m.criado_em)));
    d.append(cab, el("div", "txt", m.texto));
    const ac = el("div", "acoes");
    const botao = (txt, fn, aviso) => { const b = el("button", "btn-sec", txt); b.onclick = () => acao(fn, aviso); ac.append(b); };
    if (eu && perfil && !banido && m.autor && m.autor !== eu.id && !souAdmin)
      botao("🚩 denunciar", () => sb.from("denuncias").insert({ mensagem_id: m.id }), "Denunciar esta mensagem para a moderação?");
    if (eu && m.autor === eu.id) botao("apagar", () => sb.from("mensagens").delete().eq("id", m.id), "Apagar sua mensagem?");
    if (souAdmin) {
      botao(m.fixada ? "desafixar" : "📌 fixar", () => sb.from("mensagens").update({ fixada: !m.fixada }).eq("id", m.id));
      botao(m.oculta ? "mostrar" : "ocultar", () => sb.from("mensagens").update({ oculta: !m.oculta }).eq("id", m.id));
      if (m.autor !== eu.id) botao("🗑️ apagar", () => sb.from("mensagens").delete().eq("id", m.id), "Apagar esta mensagem de vez?");
      if (m.autor && m.autor !== eu.id) botao("🔨 banir autor", async () => {
        const motivo = prompt("Motivo do banimento (só você vê):", "quebrou as regras") ?? "";
        return sb.from("banidos").insert({ user_id: m.autor, motivo });
      }, `Banir ${m.perfis ? m.perfis.apelido : "este usuário"} do fórum?`);
    }
    if (ac.children.length) d.append(ac);
    return d;
  }

  async function carregar() {
    const [fix, msgs] = await Promise.all([
      sb.from("mensagens").select("id,texto,fixada,oculta,criado_em,autor,perfis(apelido)").eq("fixada", true).order("id"),
      sb.from("mensagens").select("id,texto,fixada,oculta,criado_em,autor,perfis(apelido)").eq("fixada", false)
        .order("criado_em", { ascending: false }).limit(limite),
    ]);
    if (fix.error || msgs.error) { $("mensagens").replaceChildren(el("p", "erro", "Não consegui carregar o fórum. Tente recarregar a página.")); return; }
    let den = {};
    if (souAdmin) {
      const r = await sb.from("denuncias").select("mensagem_id");
      (r.data || []).forEach(x => den[x.mensagem_id] = (den[x.mensagem_id] || 0) + 1);
    }
    $("fixadas").replaceChildren(...fix.data.map(m => cartaoMsg(m, den[m.id])));
    const lista = msgs.data.map(m => cartaoMsg(m, den[m.id]));
    $("mensagens").replaceChildren(...(lista.length ? lista : [el("p", "fraco", "Ninguém escreveu ainda. Seja o primeiro morador a falar! 🏝️")]));
    $("mais").hidden = msgs.data.length < limite;
    if (souAdmin) await carregarPainel(den, msgs.data);
  }
  $("mais").onclick = () => { limite += POR_PAGINA; carregar(); };

  async function carregarPainel(den, msgs) {
    const denunciadas = Object.keys(den).length;
    const ocultas = msgs.filter(m => m.oculta).length;
    $("p-denuncias").replaceChildren(el("p", "fraco", `🚩 ${denunciadas} mensagens com denúncia · ${ocultas} ocultas (aparecem com borda vermelha na conversa).`));
    const [b, p] = await Promise.all([
      sb.from("banidos").select("user_id,motivo,em").order("em", { ascending: false }),
      sb.from("palavras_proibidas").select("palavra").order("palavra"),
    ]);
    const ids = (b.data || []).map(x => x.user_id);
    const nomes = {};
    if (ids.length) { const r = await sb.from("perfis").select("id,apelido").in("id", ids); (r.data || []).forEach(x => nomes[x.id] = x.apelido); }
    $("p-banidos").replaceChildren(...((b.data || []).length ? b.data.map(x => {
      const li = el("li", null, `${nomes[x.user_id] || "sem apelido"} · ${x.motivo || ""} · ${new Date(x.em).toLocaleDateString("pt-BR")} `);
      const bt = el("button", "btn-sec", "desbanir"); bt.onclick = () => acao(() => sb.from("banidos").delete().eq("user_id", x.user_id), "Tirar o banimento?");
      li.append(bt); return li; }) : [el("li", "fraco", "Ninguém banido.")]));
    $("p-palavras").replaceChildren(...(p.data || []).flatMap((x, k) => {      // tocar numa palavra = remover da lista
      const b = el("button", "btn-sec", x.palavra + " ✕"); b.title = "Remover da lista";
      b.onclick = () => acao(() => sb.from("palavras_proibidas").delete().eq("palavra", x.palavra), `Tirar "${x.palavra}" da lista de palavras proibidas?`);
      return k ? [" ", b] : [b]; }));
    // ---------- 📣 avisos no celular (avisos_push.sql + Edge Function enviar-aviso) ----------
    const av = await sb.rpc("avisos_resumo");
    if (av.error) $("av-info").textContent = "Ainda não ligado (rodar avisos_push.sql).";
    else { $("av-info").textContent = `📱 ${av.data.inscritos} celular(es) com os avisos ligados.`;
      $("av-ultimos").replaceChildren(...(av.data.envios || []).map(x => el("li", "fraco", `${new Date(x.quando).toLocaleString("pt-BR")} · ${x.titulo} · ✅ ${x.enviados}${x.falhas ? " · ❌ " + x.falhas : ""}`))); }
    const mandarAviso = async teste => {
      const titulo = $("av-titulo").value.trim(), corpo = $("av-corpo").value.trim();
      if (titulo.length < 2 || corpo.length < 2) return alert("Escreva o título e o texto do aviso.");
      if (!teste && !confirm(`Mandar para TODOS os celulares?

${titulo}
${corpo}`)) return;
      const { data, error } = await sb.functions.invoke("rapid-task", { body: { titulo, corpo, url: $("av-url").value, teste } });
      if (error) { let m = error.message; try { m = (await error.context.json()).erro || m; } catch (e) { } return alert("Não deu certo: " + m); }
      alert(`Aviso enviado para ${data.enviados} celular(es)${data.falhas ? ` · ${data.falhas} não receberam` : ""}.`);
      if (!teste) carregarPainel(den, msgs);
    };
    $("av-teste").onclick = () => mandarAviso(true);
    $("av-enviar").onclick = () => mandarAviso(false);
    $("apagar-senha").onclick = async () => { let i = (prompt("Apagar a senha de qual @? (ex.: @leandro_4q)", "") || "").trim().toLowerCase(); if (!i) return;
      if (!i.startsWith("@")) i = "@" + i; const { error } = await sb.rpc("apagar_senha", { p_insta: i });
      alert(error ? "Não deu certo: " + error.message : `Senha de ${i} apagada. A pessoa já pode criar outra (estando com o boneco).`); };
    if ($("liberar-genero")) $("liberar-genero").onclick = async () => { let i = (prompt("Liberar mais uma troca de gênero para qual @?", "") || "").trim().toLowerCase(); if (!i) return;
      if (!i.startsWith("@")) i = "@" + i; const { error } = await sb.rpc("liberar_genero", { p_insta: i });
      alert(error ? "Não deu certo: " + error.message : `Pronto! ${i} pode trocar o gênero mais 1 vez (no provador do Shopping ou no 🪞 guarda-roupa).`); };
    // pedidos para recuperar boneco (recuperar.sql)
    const rc = await sb.rpc("recuperacoes_lista");
    $("p-recuperar").replaceChildren(...(rc.error ? [el("li", "fraco", "Ainda não ligado (rodar recuperar.sql).")]
      : (rc.data || []).length ? rc.data.map(x => {
        const li = el("li", null, `${x.insta} · pedido em ${new Date(x.criado_em).toLocaleString("pt-BR")} · conta antiga com ${Number(x.moedas_antigas || 0).toFixed(2)} 🪙 `);
        const ok = el("button", "btn-sec", "✅ passar tudo para a conta nova");
        ok.onclick = () => acao(() => sb.rpc("aprovar_recuperacao", { p_user: x.user_id }), `Passar o boneco ${x.insta} (moedas, banco, casa, mochila) para a conta que pediu? Confira antes se é mesmo a pessoa.`);
        const no = el("button", "btn-sec", "❌ recusar");
        no.onclick = () => acao(() => sb.rpc("recusar_recuperacao", { p_user: x.user_id }), `Recusar o pedido de ${x.insta}?`);
        li.append(ok, " ", no); return li; }) : [el("li", "fraco", "Nenhum pedido.")]));
    const cn = await sb.rpc("moradores_novos_lista");
    $("p-cadastros").replaceChildren(...(cn.error ? [el("li", "fraco", "Ainda não ligado (rodar cadastro.sql).")]
      : (cn.data || []).length ? cn.data.map(x => {
        const li = el("li", null, `${x.nome} · ${x.insta} · ${x.profissao} · ${x.bairro} `);
        const bt = el("button", "btn-sec", "🗑️ apagar");
        bt.onclick = () => acao(() => sb.rpc("apagar_cadastro", { p_insta: x.insta }), `Apagar o cadastro de ${x.nome} (${x.insta})? A casa some e o boneco desliga.`);
        li.append(bt); return li; }) : [el("li", "fraco", "Nenhum ainda.")]));
    const ra = await sb.rpc("recuperacoes_auto_lista");
    $("p-recauto").replaceChildren(...(ra.error ? [el("li", "fraco", "Ainda não ligado (rodar recuperar_auto.sql).")]
      : (ra.data || []).length ? ra.data.map(x => {
        const li = el("li", x.desfeito ? "fraco" : null, `${x.insta} · ${new Date(x.quando).toLocaleString("pt-BR")}${x.desfeito ? " · desfeito" : ""} `);
        if (!x.desfeito) { const bt = el("button", "btn-sec", "↩️ desfazer");
          bt.onclick = () => acao(() => sb.rpc("desfazer_recuperacao_auto", { p_id: x.id }), `Devolver o boneco ${x.insta} para a conta antiga e apagar a senha? Só faça isso se quem recuperou NÃO era o dono.`);
          li.append(bt); }
        return li; }) : [el("li", "fraco", "Nenhuma ainda.")]));
    // pedidos de boneco (tabela vinculos; se ainda não foi criada, mostra aviso)
    const v = await sb.from("vinculos").select("user_id,insta,codigo,status,criado_em").eq("status", "aprovado").order("criado_em", { ascending: false });
    if (v.error) { $("p-bonecos").replaceChildren(el("li", "fraco", "Tabela de bonecos ainda não criada (rodar bonecos.sql).")); return; }
    const vids = (v.data || []).map(x => x.user_id); const vn = {};
    if (vids.length) { const r = await sb.from("perfis").select("id,apelido").in("id", vids); (r.data || []).forEach(x => vn[x.id] = x.apelido); }
    $("p-bonecos").replaceChildren(...((v.data || []).length ? v.data.map(x => {
      const li = el("li", null, `${vn[x.user_id] || "sem apelido"} → ${x.insta} · ${new Date(x.criado_em).toLocaleDateString("pt-BR")} `);
      const a = el("a", "btn-sec", "abrir Instagram"); a.href = "https://www.instagram.com/" + encodeURIComponent(x.insta.slice(1)) + "/";
      a.target = "_blank"; a.rel = "noopener";
      const no = el("button", "btn-sec", "↩️ desfazer"); no.onclick = () => acao(() => sb.from("vinculos").update({ status: "recusado" }).eq("user_id", x.user_id), `Desfazer o boneco ${x.insta}? A pessoa volta a ser visitante.`);
      li.append(a, " ", no); return li; }) : [el("li", "fraco", "Nenhum boneco ativo ainda.")]));
  }
  $("add-palavra").onclick = async () => {
    const w = $("nova-palavra").value.trim().toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
    if (!w) return;
    $("nova-palavra").value = "";
    await acao(() => sb.from("palavras_proibidas").insert({ palavra: w }));
  };

  if (erroUrl) document.getElementById("erro-login").textContent = "Erro no login: " + erroUrl.replace(/\+/g, " ");
  else if (qs.get("code")) {
    const { error } = await sb.auth.exchangeCodeForSession(qs.get("code")).catch(e => ({ error: e }));
    if (error && !(await sb.auth.getSession()).data.session) document.getElementById("erro-login").textContent = "Erro no login: " + (error.message || error);
    history.replaceState(null, "", location.pathname);
  }
  sb.auth.onAuthStateChange((ev) => { if (ev === "SIGNED_IN" || ev === "SIGNED_OUT") carregarSessao().then(carregar); });
  await carregarSessao();
  await carregar();
  setInterval(() => { if (!document.hidden) carregar(); }, 20000);
})();
