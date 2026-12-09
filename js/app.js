"use strict";
/* Ilha Pixel como APP (PWA): instalar na tela inicial + avisos (notificações push).
   Qualquer botão com data-app="1" abre a janelinha. Usa window.__sb (cliente do Supabase da página) se existir. */
(function () {
  const VAPID_PUB = "BKHujwPFHZX8CHYibL0PWLdwfgW__byxQH9XG9myiVSJ3OgcWoki_aqn9HGstgHn3_A4VxMmHTCA3YinAO1HLbI";
  const URL_SB = "https://jzejikkxjgrjzijqvycg.supabase.co", CHAVE = "sb_publishable_6tbWZtiXOW5ENWrURkn2WQ_40z2LzJ1";
  const ua = navigator.userAgent || "";
  const ehIOS = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const ehInsta = /Instagram|FBAN|FBAV|FB_IAB/.test(ua);
  const instalado = () => matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
  const temPush = () => "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
  let pedido = null, reg = null;

  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("/sw.js").then(r => { reg = r; atualizarBotoes(); }).catch(() => {});
  }
  addEventListener("beforeinstallprompt", e => { e.preventDefault(); pedido = e; atualizarBotoes(); });
  addEventListener("appinstalled", () => { pedido = null; atualizarBotoes(); });

  const b64 = s => { const p = "=".repeat((4 - s.length % 4) % 4), r = atob((s + p).replace(/-/g, "+").replace(/_/g, "/"));
    return Uint8Array.from(r, c => c.charCodeAt(0)); };
  const enc = buf => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

  async function rpc(nome, args) {
    if (window.__sb) { const { error } = await window.__sb.rpc(nome, args); if (error) throw error; return; }
    const r = await fetch(`${URL_SB}/rest/v1/rpc/${nome}`, { method: "POST", headers: { apikey: CHAVE, "Content-Type": "application/json" }, body: JSON.stringify(args) });
    if (!r.ok) throw new Error(await r.text());
  }
  async function minhaInscricao() {
    if (!temPush()) return null;
    const r = reg || await navigator.serviceWorker.ready; return r.pushManager.getSubscription();
  }
  async function ligarAvisos() {
    if (await Notification.requestPermission() !== "granted") throw new Error("NEGADO");
    const r = reg || await navigator.serviceWorker.ready;
    let s = await r.pushManager.getSubscription();
    if (!s) s = await r.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64(VAPID_PUB) });
    await rpc("salvar_push", { p_endpoint: s.endpoint, p_p256dh: enc(s.getKey("p256dh")), p_auth: enc(s.getKey("auth")) });
    localStorage.setItem("ilha_avisos", "1");
  }
  async function desligarAvisos() {
    const s = await minhaInscricao();
    if (s) { try { await rpc("remover_push", { p_endpoint: s.endpoint }); } catch (e) { } await s.unsubscribe(); }
    localStorage.removeItem("ilha_avisos");
  }

  async function atualizarBotoes() {
    const ligado = !!(await minhaInscricao().catch(() => null));
    document.querySelectorAll("[data-app]").forEach(b => {
      if (b.dataset.app === "grande") b.textContent = instalado() ? (ligado ? "🔔 AVISOS LIGADOS · APP INSTALADO" : "🔔 LIGAR OS AVISOS DA ILHA") : "📲 BAIXAR O APP DA ILHA (GRÁTIS)";
      else b.textContent = instalado() ? "🔔" : "📲";
      b.title = instalado() ? "Avisos da ilha" : "Instalar o app da ilha";
    });
  }

  // ---------- janelinha ----------
  const css = `#ilha-app{position:fixed;inset:0;z-index:9999;background:#000a;display:flex;align-items:center;justify-content:center;padding:14px;font-family:ui-monospace,Consolas,"Courier New",monospace}
#ilha-app .cx{background:#14182e;color:#eef0ff;border:2px solid #ffcd50;max-width:380px;width:100%;padding:16px;font-size:13px;line-height:1.5;max-height:90vh;overflow:auto}
#ilha-app h3{color:#ffcd50;margin:0 0 10px;font-size:15px}#ilha-app p{margin:6px 0}#ilha-app .fr{color:#9aa0c8;font-size:12px}
#ilha-app button{display:block;width:100%;margin:10px 0 0;background:#ffcd50;color:#14182e;border:0;padding:11px;font:inherit;font-weight:bold;cursor:pointer}
#ilha-app button.sec{background:transparent;color:#ffcd50;border:2px solid #ffcd50}#ilha-app hr{border:0;border-top:1px solid #2a3058;margin:14px 0}
#ilha-app ol{margin:6px 0;padding-left:20px}#ilha-app .ok{color:#7ae05a}`;
  function abrir() {
    let w = document.getElementById("ilha-app");
    if (!w) { const st = document.createElement("style"); st.textContent = css; document.head.append(st);
      w = document.createElement("div"); w.id = "ilha-app"; document.body.append(w);
      w.addEventListener("click", e => { if (e.target === w) fechar(); }); }
    montar(w); w.hidden = false;
  }
  function fechar() { const w = document.getElementById("ilha-app"); if (w) w.remove(); atualizarBotoes(); }
  const no = (tag, txt, cls) => { const e = document.createElement(tag); if (txt != null) e.textContent = txt; if (cls) e.className = cls; return e; };
  const lista = itens => { const ol = no("ol"); itens.forEach(t => ol.append(no("li", t))); return ol; };

  async function montar(w) {
    const cx = no("div", null, "cx"); w.replaceChildren(cx);
    cx.append(no("h3", "📲 App da Ilha Pixel"));
    // 1) instalar
    if (instalado()) cx.append(no("p", "✅ O app já está instalado neste celular.", "ok"));
    else if (ehInsta) {
      cx.append(no("p", "Dentro do Instagram não dá para instalar. Abra no navegador:"));
      cx.append(lista(["Toque nos ⋯ (canto de cima)", ehIOS ? "Escolha \"Abrir no navegador\" (Safari)" : "Escolha \"Abrir no Chrome\"", "Depois toque de novo em 📲 BAIXAR O APP"]));
    } else if (pedido) {
      cx.append(no("p", "Instale a ilha na tela inicial: abre como um app, sem barra do navegador, e sempre com a versão nova."));
      const b = no("button", "📲 INSTALAR O APP"); b.onclick = async () => { pedido.prompt(); await pedido.userChoice.catch(() => {}); pedido = null; montar(w); }; cx.append(b);
    } else if (ehIOS) {
      cx.append(no("p", "No iPhone é assim (pelo Safari):"));
      cx.append(lista(["Toque no botão Compartilhar ⬆️ (embaixo)", "Escolha \"Adicionar à Tela de Início\"", "Toque em Adicionar", "Abra a Ilha Pixel pelo ícone novo e ligue os avisos aqui"]));
    } else {
      cx.append(no("p", "No menu ⋮ do navegador, toque em \"Instalar app\" ou \"Adicionar à tela inicial\"."));
    }
    cx.append(no("hr"));
    // 2) avisos
    cx.append(no("p", "🔔 Avisos: episódio novo, eleição, obra pronta, eventos ao vivo."));
    if (!temPush()) {
      cx.append(no("p", ehIOS && !instalado() ? "No iPhone, os avisos só funcionam depois de instalar o app (iOS 16.4 ou mais novo)." : "Este navegador não recebe avisos. Tente pelo Chrome.", "fr"));
    } else if (Notification.permission === "denied") {
      cx.append(no("p", "Os avisos estão bloqueados. Libere em Configurações > Notificações do navegador/app e tente de novo.", "fr"));
    } else {
      const s = await minhaInscricao().catch(() => null);
      if (s) {
        cx.append(no("p", "✅ Avisos ligados neste aparelho.", "ok"));
        const d = no("button", "Desligar os avisos", "sec"); d.onclick = async () => { await desligarAvisos(); montar(w); }; cx.append(d);
      } else {
        const b = no("button", "🔔 LIGAR OS AVISOS");
        b.onclick = async () => { b.disabled = true; b.textContent = "Ligando...";
          try { await ligarAvisos(); montar(w); } catch (e) { b.disabled = false; b.textContent = "🔔 LIGAR OS AVISOS";
            cx.append(no("p", e && e.message === "NEGADO" ? "Você não permitiu os avisos." : "Não deu certo agora. Tente de novo daqui a pouco.", "fr")); } };
        cx.append(b);
      }
    }
    const f = no("button", "Fechar", "sec"); f.onclick = fechar; cx.append(f);
  }

  document.addEventListener("click", e => { const b = e.target.closest && e.target.closest("[data-app]"); if (b) { e.preventDefault(); abrir(); } });
  if (document.readyState !== "loading") atualizarBotoes(); else document.addEventListener("DOMContentLoaded", atualizarBotoes);
  window.IlhaApp = { abrir };
})();
