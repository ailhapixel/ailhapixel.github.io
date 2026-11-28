"use strict";
if (window.top !== window.self) window.top.location = window.self.location.href;
(async function () {
  const dados = await fetch("dados.json", { cache: "no-store" }).then(r => r.json());
  const M = dados.moradores;
  let marca = null;
  const n = dados.moradores_total;
  document.getElementById("total").textContent = n;
  if (dados.teste) document.getElementById("aviso-teste").hidden = false;

  // ---------- mapa: arrastar e aproximar ----------
  const caixa = document.getElementById("caixa"), mapa = document.getElementById("mapa");
  let esc = 1, tx = 0, ty = 0;
  const W = dados.largura, H = dados.altura;
  function limitar() {
    const cw = caixa.clientWidth, ch = caixa.clientHeight;
    const mw = W * esc, mh = H * esc;
    tx = mw <= cw ? (cw - mw) / 2 : Math.min(0, Math.max(cw - mw, tx));
    ty = mh <= ch ? (ch - mh) / 2 : Math.min(0, Math.max(ch - mh, ty));
    mapa.style.transform = `translate(${tx}px, ${ty}px) scale(${esc})`;
    if (marca) marca.style.transform = `translate(-50%, -100%) scale(${1.5 / esc})`;
  }
  function escMin() { return caixa.clientWidth / W; }
  function zoom(novo, cx, cy) {
    novo = Math.max(escMin(), Math.min(4, novo));
    tx = cx - (cx - tx) * novo / esc; ty = cy - (cy - ty) * novo / esc; esc = novo; limitar();
  }
  function centrar(x, y, e) {
    esc = Math.max(escMin(), e || esc);
    tx = caixa.clientWidth / 2 - x * esc; ty = caixa.clientHeight / 2 - y * esc; limitar();
  }
  esc = escMin(); tx = 0; ty = 0; limitar();
  window.addEventListener("resize", () => { if (esc < escMin()) esc = escMin(); limitar(); });

  const toques = new Map(); let distIni = 0, escIni = 1, toqueIni = null, foiPinca = false;
  caixa.addEventListener("pointerdown", e => { if (e.target.closest(".ctrl")) return; caixa.setPointerCapture(e.pointerId); toques.set(e.pointerId, [e.clientX, e.clientY]);
    if (toques.size === 1) { toqueIni = [e.clientX, e.clientY]; foiPinca = false; } else foiPinca = true;
    if (toques.size === 2) { const [a, b] = [...toques.values()]; distIni = Math.hypot(a[0] - b[0], a[1] - b[1]); escIni = esc; } });
  caixa.addEventListener("pointermove", e => {
    if (!toques.has(e.pointerId)) return;
    const ant = toques.get(e.pointerId); toques.set(e.pointerId, [e.clientX, e.clientY]);
    if (toques.size === 1) { tx += e.clientX - ant[0]; ty += e.clientY - ant[1]; limitar(); }
    else if (toques.size === 2) {
      const [a, b] = [...toques.values()], r = caixa.getBoundingClientRect();
      zoom(escIni * Math.hypot(a[0] - b[0], a[1] - b[1]) / distIni, (a[0] + b[0]) / 2 - r.left, (a[1] + b[1]) / 2 - r.top);
    }
  });
  const soltar = e => toques.delete(e.pointerId);
  caixa.addEventListener("pointerup", e => {
    const era = toques.has(e.pointerId) && toques.size === 1;
    soltar(e);
    if (!era || foiPinca || !toqueIni || Math.hypot(e.clientX - toqueIni[0], e.clientY - toqueIni[1]) > 8) return;
    const r = caixa.getBoundingClientRect();
    const mx = (e.clientX - r.left - tx) / esc, my = (e.clientY - r.top - ty) / esc;
    let melhor = null, dist = 1e9;
    M.forEach(m => { if (m.x == null) return; const dx = Math.abs(m.x - mx), dy = Math.abs(m.y - my);
      if (dx <= 14 && dy <= 13 && dx + dy < dist) { dist = dx + dy; melhor = m; } });
    if (!melhor || melhor.prioridade === undefined) {
      const L = (dados.lugares || []).filter(l => mx >= l.x0 && mx <= l.x1 && my >= l.y0 && my <= l.y1)
        .sort((a, b) => (b.prioridade - a.prioridade) || ((a.x1 - a.x0) * (a.y1 - a.y0) - (b.x1 - b.x0) * (b.y1 - b.y0)));
      const l = L[0];
      if (l && (l.prioridade || !melhor)) melhor = { nome: "📍 " + l.nome, profissao: l.desc, bairro: "", prioridade: 1,
        x: Math.round((l.x0 + l.x1) / 2), y: Math.round(l.prioridade ? (l.y0 + l.y1) / 2 : l.y0 + Math.min(40, (l.y1 - l.y0) / 2)) };
    }
    if (melhor) mostrar(melhor, true); else if (marca) { marca.remove(); marca = null; }
  }); caixa.addEventListener("pointercancel", soltar);
  caixa.addEventListener("wheel", e => { e.preventDefault(); const r = caixa.getBoundingClientRect();
    zoom(esc * (e.deltaY < 0 ? 1.2 : 1 / 1.2), e.clientX - r.left, e.clientY - r.top); }, { passive: false });
  document.getElementById("mais").onclick = () => zoom(esc * 1.5, caixa.clientWidth / 2, caixa.clientHeight / 2);
  document.getElementById("menos").onclick = () => zoom(esc / 1.5, caixa.clientWidth / 2, caixa.clientHeight / 2);

  // ---------- marcar a casa de alguém ----------
  function el(tag, cls, txt) { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; }
  function mostrar(m, porToque) {
    if (marca) marca.remove();
    if (m.x == null) { alert(m.nome + " ainda está esperando um lote livre na ilha."); return; }
    marca = el("div", "marca");
    const eti = el("div", "eti", m.nome);
    if (m.cargo) eti.appendChild(el("small", null, "🏛️ " + m.cargo));
    eti.appendChild(el("small", null, [m.profissao, m.bairro].filter(Boolean).join(" · ")));
    marca.append(eti, el("div", "seta"), el("div", "anel"));
    marca.style.left = m.x + "px"; marca.style.top = (m.y - 6) + "px";
    marca.style.transformOrigin = "50% 100%";
    mapa.appendChild(marca);
    if (porToque) { centrar(m.x, m.y, esc); return; }
    centrar(m.x, m.y, 2.2);
    caixa.scrollIntoView({ behavior: "smooth", block: "center" });
  }

  // ---------- busca ----------
  const norm = s => (s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/^@/, "");
  const q = document.getElementById("q"), res = document.getElementById("res");
  function linha(m) {
    const li = el("li"); li.tabIndex = 0;
    li.append(el("div", null, m.nome + (m.insta ? "  " + m.insta : "")),
              el("div", "p", [m.cargo ? "🏛️ " + m.cargo : "", m.profissao, m.bairro, m.dia ? "chegou no dia " + m.dia : ""].filter(Boolean).join(" · ")));
    li.onclick = () => { res.hidden = true; q.value = m.nome; mostrar(m); };
    li.onkeydown = e => { if (e.key === "Enter") li.onclick(); };
    return li;
  }
  q.addEventListener("input", () => {
    const t = norm(q.value.trim());
    res.replaceChildren();
    if (!t) { res.hidden = true; return; }
    const achados = M.filter(m => norm(m.nome).includes(t) || norm(m.insta).includes(t)).slice(0, 12);
    if (!achados.length) {
      const li = el("li", "vazio", n === 0
        ? "A ilha ainda está vazia. Seja o primeiro morador: comente no @ilhapixel!"
        : "Não achei ninguém com esse nome. Já comentou NOME + PROFISSÃO + BAIRRO num episódio?");
      res.appendChild(li);
    } else achados.forEach(m => res.appendChild(linha(m)));
    res.hidden = false;
  });
  q.addEventListener("keydown", e => { if (e.key === "Enter") { const f = res.querySelector("li[tabindex]"); if (f) f.click(); } });

  // ---------- metas ----------
  const metas = document.getElementById("metas");
  dados.metas.forEach(mt => {
    const d = el("div", "meta" + (n >= mt.meta ? " ok" : ""));
    const l = el("div", "l"); l.append(el("span", null, mt.nome), el("span", null, Math.min(n, mt.meta) + " / " + mt.meta));
    const b = el("div", "barra"), i = el("i"); i.style.width = Math.min(100, 100 * n / mt.meta) + "%"; b.appendChild(i);
    d.append(l, b); metas.appendChild(d);
  });

  // ---------- bairros ----------
  const cont = {}; dados.bairros.forEach(b => cont[b] = 0); M.forEach(m => { if (m.bairro in cont) cont[m.bairro]++; });
  const maior = Math.max(1, ...Object.values(cont));
  const bx = document.getElementById("bairros");
  Object.entries(cont).sort((a, b) => b[1] - a[1]).forEach(([b, c], k) => {
    const d = el("div", "bairro");
    const barra = el("div", "barra"), i = el("i"); i.style.width = (100 * c / maior) + "%"; barra.appendChild(i);
    d.append(el("span", null, (k === 0 && c > 0 ? "🏆 " : "") + b), barra, el("span", "num", c));
    bx.appendChild(d);
  });

  // ---------- câmara ----------
  const cam = document.getElementById("camara");
  const vere = M.filter(m => m.cargo);
  if (!vere.length) cam.appendChild(el("li", "p", "As 15 cadeiras estão vazias. Os 15 primeiros moradores viram vereadores!"));
  vere.forEach((m, k) => { const li = el("li"); li.append(el("span", null, (k + 1) + ". " + m.nome + " "), el("span", "p", "· " + [m.cargo, m.profissao, m.bairro].join(" · ")));
    li.onclick = () => mostrar(m); cam.appendChild(li); });

  // ---------- recentes ----------
  const rec = document.getElementById("recentes");
  const ult = M.slice(-10).reverse();
  if (!ult.length) rec.appendChild(el("li", "p", "Ninguém ainda. Que tal ser o primeiro? 🏝️"));
  ult.forEach(m => { const li = el("li"); li.append(el("span", null, m.nome + " "), el("span", "p", "· " + [m.profissao, m.bairro].filter(Boolean).join(" · ")));
    li.onclick = () => mostrar(m); rec.appendChild(li); });

  const alvo = new URLSearchParams(location.search).get("q");
  if (alvo) { q.value = alvo; q.dispatchEvent(new Event("input")); }
})();
