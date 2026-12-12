"use strict";
// Interiores dos lugares da ilha (o passeio.js desenha e deixa andar dentro).
// Medidas em "pixels do mundo". Cada sala: w, h, parede (altura da parede no topo), cores, móveis e pontos de ação.
// Móvel: { x, y, w, h, c: cor, s: 1 se é sólido (não dá para atravessar) }  ·  texto: { txt, x, y, c, tam }  ·  emoji: { e, x, y, tam }
// Ponto: { x, y, r, acao, txt, banco?: [x0, x1, yAssento] , so?: "professor" }
(function () {
  const R = (x, y, w, h, c, s, a) => a ? ({ x, y, w, h, c, s: s ? 1 : 0, a }) : ({ x, y, w, h, c, s: s ? 1 : 0 });   // a = altura no 3D (opcional)
  const mesa = (x, y, cor = "#8a5a32") => [R(x, y, 8, 4, cor, 1, 2.2), R(x + 1, y + 4, 1, 1, "#5a3a1e", 0, 0.02), R(x + 6, y + 4, 1, 1, "#5a3a1e", 0, 0.02),
    R(x - 2, y + 1, 2, 2, "#c84a3a", 0, 1.2), R(x + 8, y + 1, 2, 2, "#c84a3a", 0, 1.2), R(x - 2.6, y + 0.8, 0.5, 2.4, "#a83a2a", 0, 2.8), R(x + 10.1, y + 0.8, 0.5, 2.4, "#a83a2a", 0, 2.8)];
  const mesaPonto = (x, y) => ({ x: x + 4, y: y + 7, r: 6, acao: "sentar", txt: "🪑 Sentar à mesa", banco: [x + 1, x + 7, y + 3.5] });
  const vitral = (x, y) => [R(x, y, 6, 8, "#3a3050"), R(x + 1, y + 1, 2, 3, "#e04848"), R(x + 3, y + 1, 2, 3, "#4880e0"),
    R(x + 1, y + 4, 2, 3, "#f0c840"), R(x + 3, y + 4, 2, 3, "#48b060")];
  const prateleira = (x, y, w, cores) => { const out = [R(x, y, w, 9, "#6e4a2a")];
    for (let f = 0; f < 2; f++) for (let k = 0; k * 2 + 1 < w - 1; k++) out.push(R(x + 1 + k * 2, y + 1 + f * 4, 1.4, 3, cores[(k + f * 3) % cores.length]));
    return out; };

  const banca = (x, y, toldo, cores) => {         // banca do mercado: toldo listrado, balcão e montinhos de produtos
    const out = [];
    for (let k = 0; k < 9; k++) out.push(R(x + k * 2, y - 3, 2, 2, k % 2 ? "#f4f4f4" : toldo));
    out.push(R(x, y, 18, 4, "#8a5a32", 1), R(x, y, 18, 1, "#c89a62"));
    cores.forEach((c, k) => { out.push(R(x + 1 + k * 3.4, y + 0.6, 2.6, 1.6, c), R(x + 1.6 + k * 3.4, y - 0.2, 1.4, 0.9, c)); });
    return out;
  };
  const loja = (cfg) => ({
    nome: cfg.nome, w: 56, h: 44, parede: 12, cor: cfg.parede, faixa: cfg.faixa, chao: cfg.chao, loja: cfg.loja, semJanela: cfg.semJanela,
    moveis: [
      ...(cfg.fundo || []),
      R(8, 15, 40, 4, cfg.balcao, 1), R(8, 15, 40, 1, "#f4f4f4"),                       // balcão
      R(10, 15.4, 14, 2.4, "#cfeaff", 0, 1.1), R(10.4, 16, 13.2, 1.2, cfg.vitrine || "#e8b870", 0, 0.5),   // vitrine de vidro em cima do balcão
      R(40, 15.6, 3, 2, "#3a3a44", 0, 1.0), R(40.4, 15.8, 2.2, 0.8, "#8ad0a0", 0, 1.25),                  // caixa registradora
      ...[11, 17, 38, 44].map(x => R(x, 20.4, 1.6, 1.6, cfg.banqueta || "#c84a3a", 1, 1.4)),            // banquetas no balcão
      ...mesa(8, 29), ...mesa(24, 33), ...mesa(40, 29),
    ],
    deco: cfg.deco,
    pontos: [{ x: 28, y: 22, r: 7, acao: "loja", txt: cfg.botao }, mesaPonto(8, 29), mesaPonto(24, 33), mesaPonto(40, 29)],
  });

  window.SALAS = {
    // ---------------- igreja ----------------
    igreja: {
      nome: "Catedral", w: 60, h: 52, parede: 12, cor: "#e8e0d0", faixa: "#c8b89a", chao: ["#8a6a4a", "#7e6044"],
      moveis: [
        ...vitral(5, 2), ...vitral(16, 2), ...vitral(38, 2), ...vitral(49, 2),
        R(27, 12, 6, 40, "#a03030"),                                                    // tapete vermelho
        R(19, 12, 22, 5, "#c8b89a", 1), R(24, 12, 12, 3, "#f4f4f4", 1),                 // altar
        R(29.2, 2.5, 1.6, 8, "#e8b830"), R(26.8, 4.5, 6.4, 1.6, "#e8b830"),               // cruz dourada
        ...[22, 29, 36, 43].flatMap(y => [R(5, y, 19, 2, "#6e4a2a", 1, 1.3), R(36, y, 19, 2, "#6e4a2a", 1, 1.3), R(5, y + 1.7, 19, 0.5, "#5a3a1e", 1, 3), R(36, y + 1.7, 19, 0.5, "#5a3a1e", 1, 3)]),
      ],
      deco: [{ e: "🌷", x: 20, y: 11, tam: 3 }, { e: "🌷", x: 40, y: 11, tam: 3 }],
      velas: [[21.5, 13.5], [23, 13.5], [37, 13.5], [38.5, 13.5]],
      pontos: [
        { x: 30, y: 20, r: 6, acao: "vela", txt: "🕯️ Acender uma vela" },
        ...[22, 29, 36, 43].flatMap(y => [{ x: 14, y: y + 3, r: 9, acao: "rezar", txt: "🙏 Sentar e rezar", banco: [7, 22, y + 1.5] },
                                          { x: 46, y: y + 3, r: 9, acao: "rezar", txt: "🙏 Sentar e rezar", banco: [38, 53, y + 1.5] }]),
      ],
    },
    // ---------------- sala de aula (as duas escolas) ----------------
    escola: {
      nome: "Sala de aula", w: 60, h: 50, parede: 12, cor: "#f0e6c8", faixa: "#c8a870", chao: ["#c8a070", "#bc9466"],
      moveis: [
        R(13, 1, 34, 10, "#6e4a2a"), R(14, 2, 32, 8, "#2f5a3a"),                         // lousa
        R(24, 17, 12, 4, "#8a5a32", 1),                                                   // mesa do professor
        ...[8, 26, 44].flatMap(x => [27, 34, 41].map(y => R(x, y, 8, 2, "#b07a42", 1, 1.8))),  // carteiras
      ],
      lousa: [16, 4],
      deco: [{ e: "🌎", x: 6, y: 7, tam: 5 }, { e: "🕒", x: 54, y: 6, tam: 4 }, { e: "📚", x: 33, y: 17, tam: 3 }, { e: "🍎", x: 26, y: 17, tam: 2.5 }],
      pontos: [
        { x: 30, y: 24, r: 5, acao: "aula_prof", txt: "📚 Escolher a matéria da aula", so: "professor" },
        ...[8, 26, 44].flatMap(x => [27, 34, 41].map(y => ({ x: x + 4, y: y + 4, r: 4, acao: "aula", txt: "📖 Sentar e assistir aula", banco: [x + 2, x + 6, y + 1.5] }))),
      ],
    },
    // ---------------- estúdio de tattoo da Tokyo ----------------
    tattoo: {
      nome: "Estúdio de Tattoo da Tokyo", w: 52, h: 42, parede: 12, cor: "#2a2230", faixa: "#ff4fa0", chao: ["#e8e8e8", "#202024"], loja: "tattoo",
      moveis: [
        ...[3, 11, 19].map(x => R(x, 2, 6, 7, "#f4ecd8")),                               // quadros de desenhos
        R(36, 2, 9, 9, "#9ad0f0"), R(36, 2, 9, 1, "#6e6e7e"),                            // espelho
        R(8, 20, 12, 4, "#1a1a1e", 1), R(18, 18, 3, 3, "#1a1a1e", 1),                      // cadeira de tatuagem
        R(23, 16, 1, 8, "#888898"), R(21, 15, 5, 2, "#f0e070"),                          // luminária
        R(30, 28, 18, 3, "#5a3a50", 1),                                                   // balcão
      ],
      deco: [{ e: "⚓", x: 6, y: 6.5, tam: 4 }, { e: "💀", x: 14, y: 6.5, tam: 4 }, { e: "🐉", x: 22, y: 6.5, tam: 4 },
             { txt: "TOKYO INK", x: 30, y: 10.5, c: "#ff6ab8", tam: 3 }, { e: "🪴", x: 48, y: 15, tam: 4 }, { e: "🖋️", x: 33, y: 28, tam: 3 }],
      pontos: [
        { x: 14, y: 27, r: 6, acao: "loja", txt: "🖋️ Fazer uma tatuagem" },
        { x: 40, y: 15, r: 5, acao: "espelho", txt: "🪞 Olhar no espelho" },
      ],
    },
    // ---------------- Escola de Música do Fernando (na casa dele; 90% das aulas para ele) ----------------
    musica: {
      nome: "Escola de Música do Fernando", w: 56, h: 44, parede: 12, cor: "#f2e8d6", faixa: "#7a3ac8", chao: ["#b07a4a", "#a06c40"], loja: "musica",
      moveis: [
        R(3, 2, 22, 9, "#1e3a2a"), R(3, 2, 22, 1, "#8a5a32"), R(3, 10, 22, 1, "#8a5a32"),                 // lousa com a tabela de preços
        R(30, 3, 4, 6, "#f4ecd8"), R(36, 3, 4, 6, "#f4ecd8"), R(42, 3, 4, 6, "#f4ecd8"), R(48, 3, 4, 6, "#f4ecd8"),   // pôsteres
        R(4, 17, 4, 7, "#c8843a", 1, 2), R(5, 15, 2, 3, "#6e4a2a"),                                         // violão no suporte
        R(16, 17, 12, 4, "#1a1a1e", 1, 1.4), R(16, 17, 12, 1.5, "#f4f4f4"),                                 // teclado
        R(34, 17, 5, 5, "#c83c3c", 1, 1.6), R(40, 16, 4, 4, "#d8d8e0", 1, 1.2), R(44, 18, 3, 3, "#c83c3c", 1, 1.2),   // bateria
        R(50, 17, 1, 8, "#5a5a64", 0, 2.6), R(49, 16, 3, 2, "#2a2a30"),                                     // pedestal do microfone
        ...[8, 20, 32, 44].map(x => R(x, 33, 4, 3, "#6e4a2a", 1)),                                          // banquinhos dos alunos
        // 11/12: elevador do prédio (grande, encostado na parede esquerda: moldura, portas de inox, visor e botões)
        R(0.5, 22, 7, 13, "#5a5a64", 1, 9.5), R(0.5, 22, 7.4, 0.8, "#3a3a44", 1, 9.8), R(0.5, 34.2, 7.4, 0.8, "#3a3a44", 1, 9.8),
        R(7.4, 23, 0.6, 5.4, "#d8dce6", 1, 7.6), R(7.4, 28.6, 0.6, 5.4, "#c8ccd8", 1, 7.6), R(7.5, 28.35, 0.6, 0.3, "#202024", 1, 7.6),
        R(7.3, 22.8, 0.8, 11.4, "#9a9aa8", 0, 8.4), R(7.6, 26, 0.6, 5, "#202024", 0, 9.3), R(7.7, 27, 0.6, 3, "#ffcd50", 0, 9.35),
        R(8, 35.2, 1, 1.6, "#2a2a30", 1, 2.6), R(8.1, 35.5, 0.8, 0.5, "#7dff9a", 0, 2.7),
      ],
      deco: [{ txt: "TABELA DE AULAS", x: 14, y: 4.2, c: "#ffe9a8", tam: 1.3 },
             { txt: "VIOLÃO ...... 15", x: 14, y: 5.7, c: "#ffffff", tam: 1.1 }, { txt: "TECLADO ..... 15", x: 14, y: 7.0, c: "#ffffff", tam: 1.1 },
             { txt: "BATERIA ..... 20", x: 14, y: 8.3, c: "#ffffff", tam: 1.1 }, { txt: "CANTO ....... 20", x: 14, y: 9.6, c: "#ffffff", tam: 1.1 },
             { e: "🎸", x: 32, y: 6, tam: 3.5 }, { e: "🎹", x: 38, y: 6, tam: 3.5 }, { e: "🥁", x: 44, y: 6, tam: 3.5 }, { e: "🎤", x: 50, y: 6, tam: 3.5 },
             { e: "🎵", x: 27, y: 13, tam: 3 }, { e: "🪴", x: 53, y: 40, tam: 4 }, { e: "🛗", x: 4, y: 26.5, tam: 4.5 }, { txt: "ELEVADOR", x: 4, y: 31.5, c: "#ffcd50", tam: 1.6 }],
      pontos: [
        { x: 7, y: 27, r: 5, acao: "aula_musica", aula: "mus_violao", txt: "🎸 Aula de violão · 15 🪙", banco: [5, 9, 27] },
        { x: 22, y: 24, r: 5, acao: "aula_musica", aula: "mus_teclado", txt: "🎹 Aula de teclado · 15 🪙", banco: [18, 26, 23.5] },
        { x: 39, y: 25, r: 5, acao: "aula_musica", aula: "mus_bateria", txt: "🥁 Aula de bateria · 20 🪙", banco: [36, 42, 24.5] },
        { x: 50, y: 28, r: 5, acao: "aula_musica", aula: "mus_canto", txt: "🎤 Aula de canto · 20 🪙", banco: [48, 52, 28] },
        { x: 14, y: 14, r: 5, acao: "tabela_musica", txt: "📋 Ver a tabela de aulas" },
        { x: 11, y: 28.5, r: 6, acao: "casa_dono", soDono: 1, txt: "🛗 Elevador do prédio (andares: comprar e visitar)" },
      ],
    },
    // ---------------- lojas ----------------
    padaria: loja({ nome: "Padaria da Ilha", loja: "padaria", parede: "#f4e4c4", faixa: "#d8a868", chao: ["#e8d8b8", "#dccbaa"], balcao: "#a87848",
      botao: "🥖 Ver o cardápio no balcão",
      deco: [{ e: "🥖", x: 12, y: 8, tam: 5 }, { e: "🥐", x: 22, y: 8, tam: 5 }, { e: "🍩", x: 34, y: 8, tam: 5 }, { e: "🎂", x: 44, y: 8, tam: 5 }] }),
    pizzaria: loja({ nome: "Bella Pizza do Júlio", loja: "pizzaria", vitrine: "#e8704a", banqueta: "#3a9a4a",  parede: "#f4f0ec", faixa: "#3a9a4a", chao: ["#c83c3c", "#f0f0f0"], balcao: "#5a3a2a",
      botao: "🍕 Ver o cardápio no balcão", fundo: [R(40, 2, 12, 9, "#a0503a"), R(43, 6, 6, 4, "#2a1a14"), R(44, 8, 4, 2, "#ff8c28")],
      deco: [{ e: "🍕", x: 10, y: 8, tam: 5 }, { e: "🧀", x: 22, y: 8, tam: 4 }, { e: "🔥", x: 46, y: 9.5, tam: 3 }] }),
    livraria: loja({ nome: "Livraria Café da Bruna", loja: "livraria", vitrine: "#c89a62", banqueta: "#3a6a4a",  parede: "#e8dcc8", faixa: "#7a5a3a", chao: ["#a87a52", "#9c6e48"], balcao: "#6e4a2a",
      botao: "📚 Ver livros e café no balcão",
      fundo: [...prateleira(2, 1, 16, ["#c84a3a", "#3a7ac8", "#e8c040", "#4aa860", "#8a4ac8"]), ...prateleira(38, 1, 16, ["#3a7ac8", "#e8c040", "#c84a3a", "#4aa860"])],
      deco: [{ e: "☕", x: 28, y: 8, tam: 5 }] }),
    pub: loja({ semJanela: true, nome: "Pub de Rock do Marcos", loja: "pub", vitrine: "#b8862a", banqueta: "#2a2a30",  parede: "#1e1a22", faixa: "#e03a3a", chao: ["#3a3236", "#2e282c"], balcao: "#4a2a2a",
      botao: "🤘 Ver o cardápio no balcão", fundo: [R(2, 2, 12, 9, "#141218")],
      deco: [{ txt: "ROCK", x: 28, y: 8, c: "#ff4040", tam: 5 }, { e: "🎸", x: 6, y: 8, tam: 5 }, { e: "🥁", x: 11, y: 9, tam: 4 }, { e: "🤘", x: 46, y: 8, tam: 4 }] }),
    // ---------------- Mercado Público (estilo Mercadão de São Paulo) ----------------
    mercado: {
      nome: "Mercado Público", w: 72, h: 60, parede: 14, cor: "#e8dcc0", faixa: "#8a5a32", chao: ["#d8c8a8", "#c8b894"],
      moveis: [
        ...[3, 15, 27, 39, 51, 63].flatMap((x, k) => [R(x, 1, 6, 9, "#3a3050"), R(x + 1, 2, 2, 3, ["#e04848", "#4880e0", "#f0c840"][k % 3]),
          R(x + 3, 2, 2, 3, ["#48b060", "#e04848", "#4880e0"][k % 3]), R(x + 1, 5, 2, 4, ["#f0c840", "#48b060", "#e04848"][k % 3]), R(x + 3, 5, 2, 4, ["#4880e0", "#f0c840", "#48b060"][k % 3])]),
        ...banca(5, 20, "#d83c3c", ["#e03030", "#8a3ac8", "#48b048", "#f0d040", "#ff8c28"]),
        ...banca(27, 20, "#e8a020", ["#e8b070", "#f0a0a8", "#e8b070", "#f0a0a8", "#c87838"]),
        ...banca(49, 20, "#3a9a4a", ["#7ac040", "#6e4a2a", "#ff9c30", "#f4f0e0", "#3a8a3a"]),
        ...banca(5, 37, "#3a7ac8", ["#bfe6ff", "#a8b4c4", "#ff8a70", "#bfe6ff", "#a8b4c4"]),
        ...banca(27, 37, "#d84a9a", ["#6e3a1e", "#f4a0c8", "#f8f4f0", "#6a2a8a", "#6e3a1e"]),
        ...banca(49, 37, "#c8a030", ["#f0d040", "#f8e080", "#a87850", "#6a8a3a", "#f0d040"]),
        R(24, 28, 1.5, 1.5, "#9a9aa4", 1), R(46.5, 28, 1.5, 1.5, "#9a9aa4", 1),            // pilares
        ...mesa(10, 51), ...mesa(54, 51),
      ],
      deco: [{ txt: "MERCADO PÚBLICO", x: 36, y: 12.6, c: "#6e4a2a", tam: 2.4 },
             { e: "🍎", x: 14, y: 16.5, tam: 3 }, { e: "🥪", x: 36, y: 16.5, tam: 3 }, { e: "🥤", x: 58, y: 16.5, tam: 3 },
             { e: "🦐", x: 14, y: 33.5, tam: 3 }, { e: "🍫", x: 36, y: 33.5, tam: 3 }, { e: "🧀", x: 58, y: 33.5, tam: 3 }],
      pontos: [
        { x: 14, y: 27, r: 7, acao: "loja", loja: "mercado_frutas", txt: "🍎 Banca de frutas" },
        { x: 36, y: 27, r: 7, acao: "loja", loja: "mercado_lanches", txt: "🥪 Lanchonete (mortadela e pastel!)" },
        { x: 58, y: 27, r: 7, acao: "loja", loja: "mercado_bebidas", txt: "🥤 Banca de bebidas" },
        { x: 14, y: 44, r: 7, acao: "loja", loja: "mercado_peixaria", txt: "🦐 Peixaria" },
        { x: 36, y: 44, r: 7, acao: "loja", loja: "mercado_doces", txt: "🍫 Doceria" },
        { x: 58, y: 44, r: 7, acao: "loja", loja: "mercado_emporio", txt: "🧀 Empório" },
        mesaPonto(10, 51), mesaPonto(54, 51),
      ],
    },
    // ---------------- Central de Segurança ----------------
    seguranca: {
      nome: "Central de Segurança", w: 58, h: 46, parede: 12, cor: "#2a3040", faixa: "#3a9ad8", chao: ["#4a505c", "#40464f"],
      moveis: [
        ...[0, 1, 2, 3, 4, 5].flatMap(k => [R(3 + (k % 3) * 9, 1 + Math.floor(k / 3) * 5, 8, 4, "#101418"),
          R(4 + (k % 3) * 9, 2 + Math.floor(k / 3) * 5, 6, 2.4, ["#2a6a4a", "#2a4a6a", "#3a5a3a"][k % 3])]),   // telões das câmeras
        R(4, 16, 24, 4, "#20242c", 1), R(4, 16, 24, 1, "#3a9ad8"),                          // mesa de controle
        R(44, 2, 10, 9, "#5a5f6a"), ...[45, 48, 51].map(x => R(x, 3, 2, 7, "#2a2e36")),       // armário de equipamentos
        R(36, 26, 1, 14, "#6e4a2a", 1), ...[30, 34, 38].map(y => R(50, y, 4, 4, "#f4f4f4")), // estande de tiro
        ...[30, 34, 38].map(y => R(51, y + 1, 2, 2, "#d83c3c")),
      ],
      deco: [{ txt: "CENTRAL DE SEGURANÇA", x: 40, y: 13.5, c: "#3a9ad8", tam: 1.6 }, { e: "🛡️", x: 34, y: 8, tam: 5 }, { e: "🕶️", x: 49, y: 15, tam: 3 }],
      pontos: [
        { x: 16, y: 23, r: 8, acao: "cameras", txt: "📹 Vigiar as câmeras da ilha", banco: [8, 24, 22.5] },
        { x: 42, y: 34, r: 7, acao: "alvo", txt: "🎯 Treinar tiro ao alvo" },
      ],
    },
    // ---------------- Quartel dos Bombeiros ----------------
    bombeiros: {
      nome: "Quartel dos Bombeiros", w: 58, h: 46, parede: 12, cor: "#e8e0d8", faixa: "#d83c3c", chao: ["#a8a8b0", "#9c9ca4"],
      moveis: [
        R(4, 14, 26, 10, "#d83030", 1, 3.4), R(4, 14, 26, 2, "#f4f4f4", 0, 0.12), R(22, 16, 7, 4, "#9ad0f0", 0, 1.2),   // caminhão
        R(6, 12, 18, 1.2, "#c8c8d0"), ...[8, 12, 16, 20].map(x => R(x, 11.6, 0.6, 2, "#c8c8d0")),  // escada
        ...[7, 13, 21, 27].map(x => R(x, 24, 3, 2, "#202024")),                                   // rodas
        R(44, 0, 1.2, 30, "#d8d8e0"),                                                              // poste de descida
        R(36, 34, 18, 4, "#6e4a2a", 1), R(36, 34, 18, 1.5, "#f4f4f4"),                             // beliche
        R(34, 14, 6, 5, "#d8a020"), R(35, 15, 4, 3, "#a87810"),                                    // mangueira enrolada
      ],
      deco: [{ e: "🚒", x: 17, y: 9, tam: 5 }, { e: "🧯", x: 50, y: 10, tam: 4 }, { e: "🔔", x: 30, y: 7, tam: 4 }, { txt: "193", x: 40, y: 7, c: "#d83c3c", tam: 3 }],
      pontos: [
        { x: 17, y: 28, r: 9, acao: "caminhao", txt: "🚒 Sair com o caminhão (sirene!)" },
        { x: 37, y: 22, r: 6, acao: "mangueira", txt: "🧯 Treinar com a mangueira" },
        { x: 45, y: 41, r: 7, acao: "deitar", txt: "🛏️ Descansar no beliche", banco: [38, 52, 37] },
        { x: 30, y: 15, r: 5, acao: "alarme", txt: "🔔 Tocar o alarme" },
      ],
    },
    // ---------------- Escritório de Entregas ----------------
    entregas: {
      nome: "Escritório de Entregas", w: 58, h: 46, parede: 12, cor: "#f0e4c8", faixa: "#e8781e", chao: ["#c8b8a0", "#bcac94"],
      moveis: [
        ...[3, 17, 31].flatMap(x => [R(x, 1, 12, 10, "#8a6a4a"), ...[0, 1, 2, 3].flatMap(k => [R(x + 1 + k * 2.8, 2, 2.4, 3.4, "#c89a5a"), R(x + 1 + k * 2.8, 6, 2.4, 3.4, "#b88a4a")])]),  // prateleiras de caixas
        R(10, 17, 30, 4, "#e8781e", 1), R(10, 17, 30, 1, "#f4f4f4"),                                // balcão
        R(46, 26, 8, 3, "#3a3a44", 1), R(46, 22, 3, 4, "#e8781e"), R(48, 29, 2, 2, "#202024"), R(52, 29, 2, 2, "#202024"),  // moto
        R(46, 36, 8, 2, "#2a6ab8", 1),                                                              // bicicleta
      ],
      deco: [{ txt: "ENTREGAS", x: 50.5, y: 7, c: "#e8781e", tam: 1.8 }, { e: "📦", x: 25, y: 17, tam: 3 }, { e: "🛵", x: 50, y: 21, tam: 4 },
             { e: "📋", x: 15, y: 17, tam: 3 }],
      pontos: [{ x: 25, y: 24, r: 8, acao: "pegar_entrega", txt: "📦 Pegar uma entrega" }],
    },
    confeitaria: loja({ nome: "Confeitaria da Caroline", loja: "confeitaria", vitrine: "#f8a8c8", banqueta: "#f4f4f4",  parede: "#fbe0ea", faixa: "#e65a8c", chao: ["#fff4f8", "#f8dce6"], balcao: "#c86a96",
      botao: "🧁 Ver os doces no balcão",
      fundo: [R(4, 2, 14, 9, "#f8f0f4"), ...[0, 1, 2].map(k => R(5 + k * 4.4, 6, 3.4, 3, ["#8a4a2a", "#f4a0c0", "#f8e080"][k]))],
      deco: [{ e: "🧁", x: 26, y: 8, tam: 5 }, { e: "🎂", x: 36, y: 8, tam: 5 }, { e: "🍰", x: 46, y: 8, tam: 4 }, { txt: "DOCES DA CAROL", x: 11, y: 4.6, c: "#c84a7a", tam: 1.5 }] }),
    // ---------------- Shopping da Ilha (obra coletiva!) ----------------
    shopping: {
      nome: "Shopping da Ilha", w: 72, h: 60, parede: 16, cor: "#e8e4f0", faixa: "#8a4ac8", chao: ["#f4f2f8", "#e2deea"],
      moveis: [
        R(2, 2, 21, 13, "#f0c0d8"), R(3, 6, 19, 8, "#bfe6ff"), R(2, 2, 21, 3, "#d84a8a"),                 // loja de roupas e acessórios (vitrine)
        R(2, 16.5, 4.6, 5.5, "#d84a8a", 1, 4.2), R(2.3, 21.6, 4, 0.4, "#f4c0dc", 0, 3.6),                 // provador com cortina
        { ...R(7, 17, 0.5, 4, "#cfe8f8", 1, 4.4), cerca: 0 },                                              // espelho
        R(9, 16.4, 9, 0.5, "#9a9aa8", 1, 3.4), R(9.2, 16.2, 8.6, 0.9, "#e86aa0", 0, 2.6),                 // arara de roupas
        R(19.4, 16.6, 1.6, 1.6, "#f4e8d8", 1, 4.6), R(21.6, 16.6, 1.6, 1.6, "#f4e8d8", 1, 4.6),           // manequins
        R(25, 1, 22, 14, "#1a1420"), R(26, 2, 20, 4, "#2a2030"), R(32, 9, 8, 6, "#5a1020"),               // cinema (porta vermelha)
        R(49, 2, 21, 13, "#f8e0b0"), R(50, 6, 19, 8, "#fff4dc"), R(49, 2, 21, 3, "#e8781e"),              // praça de alimentação
        R(50, 15, 19, 3, "#c86a2a", 1),                                                                    // balcão da praça
        R(31, 30, 10, 7, "#9ad0f0", 1), R(32, 31, 8, 5, "#5ab0e8"), R(35.5, 29, 1, 3, "#f4f4f4"),          // fonte
        R(6, 40, 3, 3, "#3a8a3a", 1), R(63, 40, 3, 3, "#3a8a3a", 1),                                         // plantas
        ...mesa(50, 46, "#e8781e"), ...mesa(60, 52, "#e8781e"),
      ],
      deco: [{ txt: "ROUPAS & ACESSÓRIOS", x: 12.5, y: 4.4, c: "#ffffff", tam: 1.1 }, { e: "👗", x: 6, y: 13, tam: 3.5 }, { e: "🧢", x: 10, y: 13, tam: 3.5 }, { e: "🧥", x: 14, y: 13, tam: 3.5 }, { e: "👑", x: 18.5, y: 13, tam: 3.5 },
             { e: "👕", x: 11, y: 16.6, tam: 2 }, { e: "👗", x: 13.5, y: 16.6, tam: 2 }, { e: "🧥", x: 16, y: 16.6, tam: 2 }, { e: "🪞", x: 4.3, y: 19.5, tam: 2.4 }, { txt: "PROVADOR", x: 4.3, y: 16.9, c: "#ffffff", tam: 0.9 },
             { txt: "CINEMA", x: 36, y: 5.2, c: "#ffcd50", tam: 2.2 }, { e: "🎬", x: 28.5, y: 9, tam: 3 }, { e: "🍿", x: 43.5, y: 9, tam: 3 },
             { txt: "PRAÇA DE ALIMENTAÇÃO", x: 59.5, y: 4.4, c: "#ffffff", tam: 1.1 }, { e: "🍔", x: 54, y: 12, tam: 3.5 }, { e: "🍣", x: 59.5, y: 12, tam: 3.5 }, { e: "🥤", x: 65, y: 12, tam: 3.5 },
             { e: "🪴", x: 7.5, y: 43, tam: 4 }, { e: "🪴", x: 64.5, y: 43, tam: 4 }],
      placa: [36, 24],                                   // placa com quem mais ajudou na obra
      pontos: [
        { x: 13.5, y: 20, r: 5, acao: "loja", loja: "shop_roupas", txt: "👕 Loja de Roupas e Acessórios" },
        { x: 4.3, y: 24, r: 3.5, acao: "provador", txt: "🪞 Provador: vestir roupas e escolher gênero" },
        { x: 36, y: 19, r: 6, acao: "cinema", txt: "🎬 Entrar no cinema" },
        { x: 59.5, y: 22, r: 7, acao: "loja", loja: "shop_comida", txt: "🍔 Praça de alimentação" },
        { x: 36, y: 40, r: 6, acao: "fonte", txt: "🪙 Fazer um pedido na fonte" },
        mesaPonto(50, 46), mesaPonto(60, 52),
      ],
    },
    // ---------------- Fazenda da Ilha (o Matheus trabalha aqui) ----------------
    fazenda: {
      nome: "Fazenda da Ilha", w: 84, h: 64, parede: 10, cor: "#9ad0f0", faixa: "#a87848", chao: ["#7ab85a", "#70ae52"], loja: "fazenda",
      moveis: [
        { ...R(4, 11, 12, 8, "#b84030", 1), a: 3.6 }, { ...R(4, 11, 12, 2, "#8a2e24", 1), a: 4.4 }, { ...R(8, 16, 4, 3, "#f4e8d0", 1), a: 2.2 },   // galinheiro
        ...[[16, 20, 9, 1], [3, 20, 1, 13], [3, 32, 6, 1], [15, 32, 10, 1], [24, 20, 1, 13]].map(([x, y, w, h]) => ({ ...R(x, y, w, h, "#a87848", 1), cerca: 1 })),   // cercado das galinhas
        R(33, 12, 18, 4, "#8a5a32", 1), R(33, 12, 18, 1, "#c89a62"),                                          // barraca
        ...[0, 1, 2, 3, 4].map(k => R(34 + k * 3, 12.4, 2, 1.2, ["#f0e0b0", "#f8f8f8", "#f0c040", "#f4d070", "#e8b040"][k])),
        ...[[58, 12, 23, 1], [58, 12, 1, 5], [58, 23, 1, 8], [80, 12, 1, 19], [58, 30, 23, 1]].map(([x, y, w, h]) => ({ ...R(x, y, w, h, "#a87848", 1), cerca: 1 })),   // pasto das vacas
        { ...R(70, 14, 8, 2, "#5a8ac8", 1), a: 1 },                                                            // cocho de água
        ...[[58, 36, 23, 1], [58, 36, 1, 5], [58, 47, 1, 8], [80, 36, 1, 19], [58, 54, 23, 1]].map(([x, y, w, h]) => ({ ...R(x, y, w, h, "#a87848", 1), cerca: 1 })),   // cercado do cavalo
        { ...R(72, 38, 7, 6, "#9a6a3a", 1), a: 4 }, { ...R(71, 38, 9, 1, "#6e4a2a", 1), a: 4.8 }, { ...R(62, 49, 4, 3, "#e8c860", 1), a: 1.6 },   // baia e fardo de feno
        ...[[3, 38, 22, 1], [3, 38, 1, 17], [3, 54, 22, 1], [24, 38, 1, 5], [24, 49, 1, 6]].map(([x, y, w, h]) => ({ ...R(x, y, w, h, "#a87848", 1), cerca: 1 })),   // cercado das ovelhas
        ...[0, 1, 2, 3, 4].map(k => R(31, 31 + k * 4, 22, 1.6, "#7a5030")),                                   // horta
        ...[0, 1, 2, 3, 4].flatMap(k => [0, 1, 2, 3, 4, 5, 6].map(j => R(32 + j * 3, 30.4 + k * 4, 1, 1, k % 2 ? "#f0c040" : "#3a9a3a"))),
      ],
      deco: [{ e: "☀️", x: 74, y: 7, tam: 4 }, { e: "🚜", x: 72, y: 61, tam: 5 }, { e: "🌻", x: 28, y: 60, tam: 3 }, { e: "🌻", x: 56, y: 60, tam: 3 },
             { e: "🐔", x: 9, y: 27, tam: 2.5, so2d: 1 }, { e: "🐔", x: 18, y: 25, tam: 2.5, so2d: 1 }, { e: "🐔", x: 14, y: 30, tam: 2.2, so2d: 1 },
             { e: "🐄", x: 64, y: 24, tam: 4, so2d: 1 }, { e: "🐄", x: 74, y: 27, tam: 4, so2d: 1 }, { e: "🐴", x: 66, y: 47, tam: 4.5, so2d: 1 },
             { e: "🐑", x: 9, y: 45, tam: 3, so2d: 1 }, { e: "🐑", x: 16, y: 50, tam: 3, so2d: 1 }, { e: "🐑", x: 12, y: 52, tam: 3, so2d: 1 },
             { txt: "FAZENDA DA ILHA", x: 42, y: 7, c: "#6e3a1e", tam: 2.2 }],
      pontos: [
        { x: 42, y: 21, r: 7, acao: "loja", txt: "🧺 Comprar na barraca da fazenda" },
        { x: 13, y: 27, r: 7, acao: "galinhas", txt: "🐔 Dar milho para as galinhas" },
        { x: 68, y: 22, r: 8, acao: "vaca", txt: "🐄 Fazer carinho na vaca" },
        { x: 67, y: 45, r: 8, acao: "cavalo", txt: "🐴 Escovar o cavalo" },
        { x: 13, y: 46, r: 8, acao: "ovelhas", txt: "🐑 Fazer carinho nas ovelhas" },
        { x: 42, y: 41, r: 10, acao: "colheita", txt: "🌽 Ajudar na colheita" },
      ],
    },
    // ---------------- Bar do Avaí ----------------
    avai: {
      nome: "Bar do Avaí", w: 56, h: 44, parede: 12, cor: "#2a5ac8", faixa: "#f4f4f4", chao: ["#2a4a9a", "#f0f0f0"],
      moveis: [
        R(17, 1, 22, 10, "#141414"), R(18, 2, 20, 8, "#3aa04a"), R(27.5, 2, 1, 8, "#f4f4f4"),   // TV com o jogo
        R(4, 16, 4, 20, "#6e4a2a", 1),                                                     // balcão lateral
        ...mesa(16, 30, "#2a5ac8"), ...mesa(34, 30, "#2a5ac8"),
        ...[18, 24].flatMap(y => [R(14, y, 28, 2, "#6e4a2a", 1, 1.3), R(14, y + 1.7, 28, 0.5, "#5a3a1e", 1, 2.8)]),   // bancos para ver o jogo
      ],
      deco: [{ txt: "AVAÍ 2 x 0", x: 28, y: 4.3, c: "#ffffff", tam: 2.2 }, { e: "⚽", x: 23, y: 8.5, tam: 2.5 }, { e: "🏆", x: 46, y: 8, tam: 5 }, { e: "🦁", x: 8, y: 8, tam: 5 }],
      pontos: [
        ...[18, 24].map(y => ({ x: 28, y: y + 3, r: 14, acao: "jogo", txt: "📺 Sentar e assistir o jogo", banco: [16, 40, y + 1.5] })),
        mesaPonto(16, 30), mesaPonto(34, 30),
      ],
    },
    // ---------------- Academia de Lutas ----------------
    academia: {
      nome: "Academia de Lutas", w: 56, h: 44, parede: 12, cor: "#d8d8e0", faixa: "#c83c3c", chao: ["#9a9aa4", "#8e8e98"],
      moveis: [
        R(10, 16, 36, 22, "#3a6ac8"), R(11, 17, 34, 20, "#4a7ad8"),                        // tatame
        R(3, 14, 3, 7, "#c83c3c", 1), R(50, 14, 3, 7, "#c83c3c", 1),                        // sacos de pancada
      ],
      deco: [{ e: "🥋", x: 10, y: 10, tam: 5 }, { e: "🥊", x: 46, y: 10, tam: 5 }, { txt: "JIU-JITSU · BOXE", x: 28, y: 6, c: "#c83c3c", tam: 2.4 }],
      pontos: [
        { x: 28, y: 28, r: 9, acao: "treinar", txt: "🥋 Treinar no tatame" },
        { x: 5, y: 24, r: 5, acao: "saco", txt: "🥊 Bater no saco" }, { x: 51, y: 24, r: 5, acao: "saco", txt: "🥊 Bater no saco" },
      ],
    },
    // ---------------- Banco da Ilha (04/12): caixas, caixa eletrônico e o cofre ----------------
    // ---------------- Prefeitura: recepção, gabinetes do Prefeito, do Vice, do Produtor de Eventos, 15 vereadores e sala de reuniões ----------------
    prefeitura: (() => {
      const W = 120, H = 100, PA = "#e6dfd0", AW = 2.8, mv = [], deco = [], pontos = [];
      const parede = (x, y, w, h) => mv.push(R(x, y, w, h, PA, 1, AW));
      const paredeH = (x0, x1, y, portas) => { let a = x0; for (const [p0, p1] of portas) { if (p0 > a) parede(a, y, p0 - a, 1); a = p1; } if (x1 > a) parede(a, y, x1 - a, 1); };
      const cadeira = (x, y, cor, costas) => { mv.push(R(x, y, 2, 2, cor, 1, 1.3)); if (costas) mv.push(R(x, costas > 0 ? y + 1.6 : y, 2, 0.4, cor, 1, 3)); };
      const planta = (x, y) => deco.push({ e: "🪴", x, y, tam: 3.5 });
      // ===== linha de cima: Vice | Prefeito | Produtor de Eventos =====
      for (const x of [34, 86]) parede(x, 12, 1, 22);
      paredeH(0, W, 34, [[14, 21], [56, 64], [99, 106]]);
      // gabinete do Prefeito
      mv.push(R(47, 16, 26, 14, "#7a1e28"));                                                        // tapete vermelho
      mv.push(R(52, 19, 16, 3.5, "#5a3420", 1, 2.2)); mv.push(R(55, 19.6, 3, 0.5, "#1a1a22", 0, 1.6)); mv.push(R(62, 19.6, 3, 2, "#e8e2d0", 0, 0.15));   // mesa, computador e papéis
      mv.push(R(59, 15.2, 2.4, 2.4, "#8a1e1e", 1, 1.5), R(59, 14.6, 2.4, 0.6, "#8a1e1e", 1, 4.2));   // cadeira do prefeito
      cadeira(55, 25, "#5a3420", 1); cadeira(63, 25, "#5a3420", 1);
      mv.push({ ...R(49, 14, 0.5, 0.5, "#d8d8dc", 1, 6.5), ban: ["#1a9a4a", "#f0d030", "#2a4aa8"] }, { ...R(71, 14, 0.5, 0.5, "#d8d8dc", 1, 6.5), ban: ["#f4f4f4", "#c83c3c", "#2a9a4a"] });   // bandeiras do Brasil e de SC
      mv.push(R(57, 2, 6, 6, "#d8aa3a"), R(58, 3, 4, 4, "#2a64d0"), R(59.3, 4.3, 1.4, 1.4, "#f4f4f4"));   // brasão na parede
      mv.push(...prateleira(37, 2, 9, ["#c83c3c", "#3a6ac8", "#e8b830", "#48b060", "#8a5ac8"]), ...prateleira(74, 2, 9, ["#3a6ac8", "#c83c3c", "#48b060", "#e8b830"]));
      mv.push(R(37, 23, 9, 5, "#6e4a2a", 1, 2.2)); [[36.5, 20.6], [40.5, 20.6], [36.5, 28.6], [40.5, 28.6]].forEach(([x, y]) => cadeira(x, y, "#2a2a30"));   // mesinha de reunião
      mv.push(R(76, 26, 9, 2.5, "#2a3a6a", 1, 1.6), R(76, 28.3, 9, 0.8, "#2a3a6a", 1, 3), R(78, 22, 5, 3, "#6e4a2a", 1, 1.2));   // sofá e mesa de centro
      deco.push({ txt: "GABINETE DO PREFEITO", x: 60, y: 10.5, c: "#d8aa3a", tam: 2.6 }, { e: "🏆", x: 66, y: 19.5, tam: 2.4 }, { e: "☕", x: 80.5, y: 22.6, tam: 2 });
      planta(36.5, 14); planta(84, 14); planta(36.5, 31.5);
      pontos.push({ x: 60, y: 18.5, r: 6, acao: "sentar", txt: "👑 Sentar na cadeira do prefeito", banco: [60, 60.4, 16.4, 0] },
        { x: 80.5, y: 25, r: 5, acao: "sentar", txt: "🛋️ Sentar no sofá", banco: [77, 84, 27.2] },
        { x: 66.5, y: 17.5, r: 3.5, acao: "gabinete", g: "prefeito", txt: "💼 Trabalhar no gabinete do Prefeito" });
      // gabinete do Vice
      mv.push(R(9, 17, 16, 12, "#2a4a7a"));
      mv.push(R(12, 19, 10, 3, "#6e4a2a", 1, 2.2), R(14, 19.5, 2.4, 0.5, "#1a1a22", 0, 1.6), R(16.2, 15.4, 2.2, 2.2, "#2a2a30", 1, 1.4), R(16.2, 14.9, 2.2, 0.5, "#2a2a30", 1, 3.8));
      cadeira(13, 25, "#6e4a2a", 1); cadeira(19, 25, "#6e4a2a", 1);
      mv.push(...prateleira(3, 2, 8, ["#c83c3c", "#e8b830", "#3a6ac8"]), R(22, 3, 6, 5, "#f4f4f4"), R(22.6, 3.6, 4.8, 3.8, "#48a060"));   // estante e quadro
      mv.push(R(3, 27, 2.5, 6, "#2a3a6a", 1, 1.6));
      deco.push({ txt: "GABINETE DO VICE", x: 17, y: 10.5, c: "#d8aa3a", tam: 2.4 }); planta(31.5, 14); planta(3.5, 14);
      pontos.push({ x: 17, y: 18, r: 6, acao: "sentar", txt: "🪑 Sentar na cadeira do vice", banco: [17.2, 17.4, 16.4, 0] },
        { x: 23.5, y: 17, r: 3.5, acao: "gabinete", g: "vice", txt: "💼 Trabalhar no gabinete do Vice" });
      // sala do Produtor de Eventos
      mv.push(R(90, 16, 26, 14, "#3a2a4a"));
      mv.push(R(96, 18.5, 14, 3, "#22222a", 1, 2.0));                                                // mesa de som
      for (let k = 0; k < 10; k++) mv.push(R(97 + k * 1.2, 19, 0.6, 0.6, ["#e04848", "#f0c840", "#48b060", "#4880e0"][k % 4], 0, 0.3));
      mv.push(R(102, 15, 2.2, 2.2, "#2a2a30", 1, 1.4), R(102, 14.6, 2.2, 0.4, "#2a2a30", 1, 3.8));
      for (const x of [88, 114]) mv.push(R(x, 14, 3, 3, "#14141a", 1, 5.5), R(x + 0.8, 16.9, 1.4, 0.2, "#4a4a56", 0, 0.1));   // caixas de som
      mv.push(R(89, 3, 7, 7, "#e04880"), R(98, 3, 7, 7, "#4880e0"), R(107, 3, 7, 7, "#f0c030"));   // cartazes de shows na parede
      mv.push(R(90, 26, 3, 3, "#8a5ac8", 1, 1.2), R(110, 26, 3, 3, "#8a5ac8", 1, 1.2));
      deco.push({ txt: "PRODUTOR DE EVENTOS", x: 102, y: 10.5, c: "#e080ff", tam: 2.4 }, { e: "🎛️", x: 103, y: 18.6, tam: 2.4 }, { e: "🎸", x: 112, y: 25, tam: 3 }, { e: "🎤", x: 92, y: 25, tam: 2.4 });
      pontos.push({ x: 103, y: 18, r: 6, acao: "sentar", txt: "🎛️ Sentar na mesa de som", banco: [103, 103.2, 16.4, 0] });
      // ===== corredor =====
      for (const x of [26, 46, 74, 94]) mv.push(R(x, 35.2, 6, 1.6, "#8a5a32", 1, 1.2));
      planta(3, 36); planta(116, 36); deco.push({ e: "🚰", x: 60, y: 36, tam: 3 });
      // ===== gabinetes (8 de cada lado do corredor central) =====
      const colsE = [[2, 15], [15, 28], [28, 41], [41, 54]], colsD = [[66, 79], [79, 92], [92, 105], [105, 118]], cols = [...colsE, ...colsD];
      const portas = c => [c[0] + (c[1] - c[0]) / 2 - 3, c[0] + (c[1] - c[0]) / 2 + 3];
      paredeH(0, 55, 42, colsE.map(portas)); paredeH(65, W, 42, colsD.map(portas));
      paredeH(0, 55, 60, []); paredeH(65, W, 60, []);
      paredeH(0, 55, 78, colsE.map(portas)); paredeH(65, W, 78, colsD.map(portas));
      for (const x of [15, 28, 41, 79, 92, 105]) parede(x, 42, 1, 37);
      parede(54, 42, 1, 37); parede(65, 42, 1, 37);
      const tapetes = ["#3a5a8a", "#5a7a4a", "#8a5a3a", "#6a4a7a"]; let n = 0;
      for (const fila of ["B", "C"]) cols.forEach((c, i) => {
        const cx = (c[0] + c[1]) / 2 + 0.5, cima = fila === "B";                      // B: porta em cima (corredor); C: porta embaixo (recepção)
        const yMesa = cima ? 52 : 65.5, yCad = cima ? 55.8 : 62.2, yVis = cima ? 47.5 : 71.5, yPor = cima ? 42.5 : 78.5;
        n++; const reuniao = n === 16;
        mv.push(R(c[0] + 2, cima ? 45 : 63, c[1] - c[0] - 3, 12, tapetes[(i + (cima ? 0 : 1)) % 4]));
        if (reuniao) {                                                                       // sala de reuniões: mesa comprida e cadeiras
          mv.push(R(cx - 2.2, 63.5, 4.4, 11, "#6e4a2a", 1, 2.2));
          for (let y = 64; y < 74; y += 3) { cadeira(cx - 4.6, y, "#2a2a30"); cadeira(cx + 2.6, y, "#2a2a30"); }
          deco.push({ txt: "REUNIÕES", x: cx, y: yPor, c: "#ffffff", tam: 2 }, { e: "📊", x: cx, y: 62, tam: 3 });
          pontos.push({ x: cx - 4, y: 70, r: 5, acao: "sentar", txt: "🪑 Sentar na reunião", banco: [cx - 3.6, cx - 3.4, 70] });
          return; }
        mv.push(R(cx - 3.5, yMesa, 7, 2.8, "#7a5232", 1, 2.2), R(cx - 2.6, yMesa + (cima ? 0.4 : 1.9), 2.2, 0.5, "#1a1a22", 0, 1.6));   // mesa e computador
        mv.push(R(cx - 1.1, yCad, 2.2, 2.2, "#2a2a30", 1, 1.4), R(cx - 1.1, cima ? yCad + 1.8 : yCad, 2.2, 0.4, "#2a2a30", 1, 3.6));   // cadeira
        cadeira(cx - 3.3, yVis, "#5a3a2a"); cadeira(cx + 1.3, yVis, "#5a3a2a");
        mv.push(R(c[0] + 1.6, cima ? 58.2 : 61.2, 4, 1.2, "#6e4a2a", 1, 4.2));                     // armário
        planta(c[1] - 2.2, cima ? 58.6 : 61.8);
        deco.push({ txt: `GABINETE ${n}`, x: cx, y: yPor, c: "#ffffff", tam: 2 });
        pontos.push({ x: cx, y: cima ? yCad - 1 : yCad + 3, r: 5, acao: "sentar", txt: `🪑 Sentar no Gabinete ${n}`, banco: [cx, cx + 0.1, cima ? yCad + 1 : yCad + 1.2, cima ? Math.PI : 0] },
          { x: cx + 3.6, y: cima ? yCad + 0.6 : yCad + 1.2, r: 2.6, acao: "gabinete", g: "vereador", txt: `💼 Trabalhar no Gabinete ${n}` });
      });
      deco.push({ txt: "VEREADORES", x: 60, y: 43.5, c: "#d8aa3a", tam: 1.6 });
      for (const y of [48, 58, 68]) planta(57, y);
      // ===== recepção =====
      mv.push(R(57, 79, 6, 21, "#8a1e28"));                                                          // tapete da porta até o balcão
      mv.push(R(46, 85, 28, 3, "#c8a870", 1, 2.4), R(46, 85, 28, 0.6, "#f4f0e6", 0, 0.08));       // balcão da recepção
      mv.push(R(52, 81.5, 2.2, 2.2, "#2a2a30", 1, 1.4), R(66, 81.5, 2.2, 2.2, "#2a2a30", 1, 1.4));
      for (const [x, y] of [[30, 82], [90, 82], [30, 95], [90, 95]]) mv.push(R(x, y, 1.4, 1.4, "#f4f0e6", 1));   // colunas
      for (const x of [8, 100]) mv.push(R(x, 88, 12, 2.6, "#2a5a8a", 1, 1.6), R(x, 90.4, 12, 0.8, "#2a5a8a", 1, 3.2), R(x + 3, 84.5, 6, 2.5, "#6e4a2a", 1, 1.2));   // sofás
      deco.push({ txt: "PREFEITURA DA ILHA", x: 60, y: 85.5, c: "#d8aa3a", tam: 2 }, { e: "🛎️", x: 60, y: 85.6, tam: 2 }, { e: "🏛️", x: 60, y: 81, tam: 3 },
        { e: "🗳️", x: 72, y: 85.4, tam: 2.2 }, { e: "📰", x: 12, y: 85.2, tam: 2 });
      planta(3, 81); planta(116, 81); planta(3, 97); planta(116, 97);
      pontos.push({ x: 14, y: 93, r: 6, acao: "sentar", txt: "🛋️ Sentar e esperar", banco: [9, 19, 89.5] }, { x: 106, y: 93, r: 6, acao: "sentar", txt: "🛋️ Sentar e esperar", banco: [101, 111, 89.5] });
      return { nome: "Prefeitura da Ilha", w: W, h: H, parede: 12, cor: "#f2ecdc", faixa: "#2a64d0", chao: ["#ece6d8", "#ded6c4"], moveis: mv, deco, pontos };
    })(),
    banco: {
      nome: "Banco da Ilha", w: 60, h: 46, parede: 12, cor: "#f2ecdc", faixa: "#c8a040", chao: ["#ece4d2", "#d8ceb8"],
      moveis: [
        R(24, 1, 12, 10, "#8a8a94"), R(25, 2, 10, 8, "#b4b4be"), R(29, 5, 2, 2, "#c8a040"),                  // porta redonda do cofre
        ...[3, 11, 19].map(x => R(x, 2, 0.8, 9, "#e0d6c0")), ...[41, 49, 57].map(x => R(x, 2, 0.8, 9, "#e0d6c0")),   // colunas na parede
        R(4, 15, 24, 4, "#6e4a2a", 1), R(4, 15, 24, 1, "#c8a040"),                                              // balcão dos caixas
        ...[10, 18].map(x => R(x, 13, 0.6, 2, "#9ad0f0")),                                                       // vidrinhos dos guichês
        R(46, 13, 4, 3, "#2a5aa8", 1), R(46.5, 13.4, 3, 1.2, "#9ad0f0"), R(52, 13, 4, 3, "#2a5aa8", 1), R(52.5, 13.4, 3, 1.2, "#9ad0f0"),   // caixas eletrônicos
        R(36, 14, 6, 4, "#8a8a94", 1), R(37, 15, 4, 2, "#c8a040"),                                              // cofrinho das barras de ouro
        R(8, 34, 14, 2, "#3a6ac8", 1), R(38, 34, 14, 2, "#3a6ac8", 1),                                           // bancos de espera
        R(29, 24, 2, 14, "#c8a040"),                                                                             // tapete dourado
      ],
      deco: [{ txt: "BANCO DA ILHA", x: 30, y: 12.2, c: "#8a6a20", tam: 2.2 }, { e: "🏧", x: 48, y: 9, tam: 3.5 }, { e: "🏧", x: 54, y: 9, tam: 3.5 },
        { e: "💰", x: 39, y: 12.5, tam: 3 }, { e: "🪴", x: 3, y: 40, tam: 4 }, { e: "🪴", x: 57, y: 40, tam: 4 }, { e: "💼", x: 14, y: 14, tam: 3 }, { e: "🕐", x: 7, y: 6, tam: 3.5 }],
      pontos: [
        { x: 16, y: 23, r: 8, acao: "banco", txt: "💼 Falar com o caixa (depósito, saque e PIX)" },
        { x: 51, y: 20, r: 6, acao: "banco", txt: "🏧 Usar o caixa eletrônico" },
        { x: 39, y: 22, r: 5, acao: "cofre", txt: "🔐 Ver o cofre da ilha" },
        { x: 15, y: 39, r: 7, acao: "sentar", txt: "🪑 Sentar e esperar", banco: [9, 21, 35.5] }, { x: 45, y: 39, r: 7, acao: "sentar", txt: "🪑 Sentar e esperar", banco: [39, 51, 35.5] },
      ],
    },
    // ---------------- Delegacia ----------------
    delegacia: {
      nome: "Delegacia", w: 58, h: 44, parede: 12, cor: "#c8d0e0", faixa: "#2a4a9a", chao: ["#a8b0bc", "#9ca4b0"],
      moveis: [
        R(6, 16, 14, 4, "#6e5a4a", 1), R(3, 2, 6, 9, "#7a8090"),                            // mesa do delegado e armário
        R(36, 12, 1, 20, "#40444c", 1), R(36, 31, 20, 1, "#40444c", 1),                     // cela
        ...[40, 44, 48, 52].map(x => R(x, 12, 0.6, 19, "#60646c")),
        R(15, 38, 12, 3, "#5a5a64", 1, 2.2), R(15, 38, 12, 0.6, "#3a3a44", 1, 2.4),             // balcão do depósito
      ],
      deco: [{ e: "🚔", x: 24, y: 8, tam: 5 }, { txt: "DELEGACIA DA ILHA", x: 24, y: 3.5, c: "#2a4a9a", tam: 2.4 }, { e: "📋", x: 13, y: 16, tam: 3 }, { e: "🗃️", x: 18, y: 39.5, tam: 2.4 }, { txt: "DEPÓSITO", x: 23, y: 39.6, c: "#ffcd50", tam: 1.1 }],
      cela: { dentro: [46, 22], fora: [30, 26] },
      pontos: [
        { x: 13, y: 23, r: 6, acao: "bo", txt: "📋 Registrar um B.O." },
        { x: 32, y: 24, r: 6, acao: "cela", txt: "🚔 Entrar na cela (de brincadeira)" },
        { x: 46, y: 22, r: 8, acao: "sair_cela", txt: "🔓 Pagar a fiança e sair" },
        { x: 21, y: 34, r: 6, acao: "deposito", txt: "🗃️ Depósito de apreensões (retirar seus itens)" },
        { x: 28, y: 16, r: 6, acao: "presos", soJuninho: 1, txt: "🔑 Presos: soltar (moderação)" },
      ],
    },
    // ---------------- Hospital ----------------
    hospital: {
      nome: "Hospital", w: 56, h: 44, parede: 12, cor: "#f0f4f8", faixa: "#3aa0c8", chao: ["#e0e8ee", "#d4dde4"],
      moveis: [...[6, 22, 38].flatMap(x => [R(x, 16, 12, 6, "#f4f6f8", 1, 1.6), R(x, 16, 0.8, 6, "#5a8ab0", 1, 3.2),   // leito e cabeceira
          R(x + 1, 17, 2.6, 4, "#ffffff", 0, 0.5), R(x + 4, 16.3, 7.6, 5.4, "#5aa0d0", 0, 0.22),                                  // travesseiro e lençol
          R(x - 1.6, 16.4, 1.2, 1.2, "#c8d0d8", 1, 4.6), R(x + 12.6, 16.6, 0.4, 0.4, "#c8c8d0", 1, 5.2),                          // monitor e soro
          R(x + 13.6, 14.6, 0.4, 9, "#9ad0f0", 1, 4)]),                                                                           // cortina entre os leitos
        R(20, 33, 16, 4, "#c8d4dc", 1), R(21, 33.4, 3, 1.6, "#2a2a34", 0, 1.4), R(31, 33.5, 4, 2, "#f4f4f4", 0, 0.1),
        ...[4, 8, 46, 50].map(x => R(x, 36, 2, 2, "#3aa0c8", 1, 1.4))],
      deco: [{ e: "🏥", x: 28, y: 8, tam: 6 }, { e: "💉", x: 10, y: 8, tam: 4 }, { e: "🩺", x: 46, y: 8, tam: 4 }],
      pontos: [6, 22, 38].map(x => ({ x: x + 6, y: 25, r: 6, acao: "deitar", txt: "🛏️ Deitar e descansar", banco: [x + 4, x + 9, 19.5] })),
    },
    // ---------------- Espaço de Eventos ----------------
    eventos: {
      nome: "Espaço de Eventos", w: 60, h: 48, parede: 10, cor: "#1a1830", faixa: "#ffcd50", chao: ["#3a3650", "#33304a"],
      moveis: [R(8, 10, 44, 10, "#6e4a2a"), R(8, 10, 44, 1, "#ffcd50"), R(10, 20, 2, 1, "#40404a"), R(48, 20, 2, 1, "#40404a")],
      deco: [{ e: "🎸", x: 14, y: 8, tam: 4 }, { e: "🎤", x: 30, y: 7, tam: 4 }, { e: "🥁", x: 46, y: 8, tam: 4 }, { e: "💡", x: 22, y: 3, tam: 3 }, { e: "💡", x: 38, y: 3, tam: 3 }],
      pontos: [
        { x: 30, y: 23, r: 7, acao: "palco", txt: "🎤 Karaokê: subir no palco e cantar" },
        { x: 30, y: 36, r: 12, acao: "show", txt: "🙌 Curtir o show" },
        { x: 54, y: 30, r: 5, acao: "equip", txt: "🎛️ Equipamentos do palco" },
      ],
    },
    // ---------------- Estádio do Avaí (obra coletiva pronta em 04/12/2026): o passeio.js desenha torcida, telão, bola e jogadores ----------------
    estadio: (() => {
      const B = "#f4f4f4", L = (x, y, w, h) => R(x, y, w, h, B, 0, 0.06), m = [];
      for (let k = 0; k < 7; k++) if (k % 2) m.push(R(10 + k * 10, 20, 10, 42, "#3a9a3a", 0, 0.03));          // faixas do gramado
      m.push(L(10, 20, 70, 0.4), L(10, 61.6, 70, 0.4), L(10, 20, 0.4, 42), L(79.6, 20, 0.4, 42), L(44.8, 20, 0.4, 42));   // linhas
      for (let k = 0; k < 20; k++) { const a = k / 20 * 6.2832; m.push(L(45 + Math.cos(a) * 6.5 - 0.3, 41 + Math.sin(a) * 6.5 - 0.3, 0.6, 0.6)); }  // círculo central
      for (const [x0, s] of [[10, 1], [80, -1]]) {                                                         // grandes áreas, pequenas áreas e marcas do pênalti
        const ax = s > 0 ? x0 : x0 - 10, px = s > 0 ? x0 : x0 - 4;
        m.push(L(ax, 30, 10, 0.4), L(ax, 51.6, 10, 0.4), L(s > 0 ? x0 + 9.6 : x0 - 10, 30, 0.4, 22));
        m.push(L(px, 35, 4, 0.4), L(px, 46.6, 4, 0.4), L(s > 0 ? x0 + 3.6 : x0 - 4, 35, 0.4, 12));
        m.push(L(s > 0 ? x0 + 7.6 : x0 - 8.4, 40.6, 0.8, 0.8));
        m.push(R(s > 0 ? x0 - 0.6 : x0, 36.4, 0.6, 0.6, B, 1, 2.8), R(s > 0 ? x0 - 0.6 : x0, 45, 0.6, 0.6, B, 1, 2.8));   // traves
      }
      m.push(L(44.6, 40.6, 0.8, 0.8));
      m.push(R(4, 18, 2, 46, "#2a64d0", 1, 1.2), R(2, 18, 2, 46, B, 1, 2.4), R(0, 18, 2, 46, "#2a64d0", 1, 3.6));    // arquibancada da esquerda
      m.push(R(84, 18, 2, 46, "#2a64d0", 1, 1.2), R(86, 18, 2, 46, B, 1, 2.4), R(88, 18, 2, 46, "#2a64d0", 1, 3.6)); // da direita
      for (const [x, w] of [[0, 38], [52, 38]]) m.push(R(x, 65, w, 2.6, "#2a64d0", 1, 1.0), R(x, 67.6, w, 2.6, B, 1, 2.0), R(x, 70.2, w, 2.6, "#2a64d0", 1, 3.0), R(x, 72.8, w, 1.2, B, 1, 4.0));   // de baixo (com a entrada no meio)
      m.push(R(33, 1, 24, 9.4, "#101018"), R(34, 2, 22, 7.4, "#0a1430"));                                    // telão
      return {
        nome: "Estádio do Avaí", w: 90, h: 74, parede: 16, cor: "#1c2a5a", faixa: "#ffcd50", chao: ["#45a645", "#42a142"], estadio: true,
        moveis: m,
        deco: [{ txt: "ESTÁDIO DO AVAÍ", x: 45, y: 14.6, c: "#ffffff", tam: 1.6 }, { e: "🦁", x: 6, y: 12, tam: 4 }, { e: "🦁", x: 84, y: 12, tam: 4 }],
        pontos: [
          { x: 45, y: 60, r: 7, acao: "pelada", txt: "⚽ Entrar em campo (jogar a pelada)" },
          { x: 68.5, y: 41, r: 4, acao: "penaltis", txt: "🥅 Desafio de pênaltis" },
          { x: 45, y: 19.5, r: 5, acao: "placa_estadio", txt: "🏆 Artilheiros da semana e construtores" },
          { x: 20, y: 64, r: 8, acao: "torcer", txt: "📣 Sentar na arquibancada", banco: [6, 34, 68.8] },
          { x: 70, y: 64, r: 8, acao: "torcer", txt: "📣 Sentar na arquibancada", banco: [56, 84, 68.8] },
        ],
      };
    })(),
  };
  // ---------- mobília extra de cada sala (só acrescenta; os pontos de ação continuam nos mesmos lugares) ----------
  (function () {
    const S = window.SALAS, add = (id, mv, deco) => { const d = S[id]; if (!d) return; d.moveis.push(...mv); if (deco) d.deco.push(...deco); };
    const BR = ["#1a9a4a", "#f0d030", "#2a4aa8"], ban = (x, y, c, a) => ({ ...R(x, y, 0.5, 0.5, "#d8d8dc", 1, a || 6), ban: c });
    const cadeira = (x, y, cor, costas) => [R(x, y, 2, 2, cor, 1, 1.3), R(x, costas < 0 ? y - 0.3 : y + 1.8, 2, 0.5, cor, 1, 3)];
    // ⛪ Catedral: colunas, castiçais grandes, ambão (púlpito) e pia de água benta
    add("igreja", [...[18, 30, 40].flatMap(y => [R(2.2, y, 1.6, 1.6, "#f2ece0", 1), R(56.2, y, 1.6, 1.6, "#f2ece0", 1)]),
      R(16.5, 13, 1, 1, "#d8aa3a", 1, 4.6), R(42.5, 13, 1, 1, "#d8aa3a", 1, 4.6),
      R(45, 13.5, 3, 3, "#8a6a4a", 1, 3.2), R(45.3, 13.8, 2.4, 2.4, "#c8b89a", 0, 0.2),
      R(23, 47, 2, 2, "#c8c0b0", 1, 2.2), R(35, 47, 2, 2, "#c8c0b0", 1, 2.2)],
      [{ e: "🕊️", x: 30, y: 1.2, tam: 3 }, { e: "📖", x: 46.5, y: 14, tam: 2 }, { e: "🕯️", x: 17, y: 13, tam: 1.6 }, { e: "🕯️", x: 43, y: 13, tam: 1.6 }]);
    // 🏫 Escola: cadeira do professor, cadeirinhas dos alunos, estante, armário, cesto e mapa
    add("escola", [...cadeira(29, 13.6, "#3a3a44", -1),
      ...[8, 26, 44].flatMap(x => [27, 34, 41].flatMap(y => [R(x + 1.2, y + 2.6, 2, 1.6, "#3a6ac8", 0, 1.1), R(x + 4.8, y + 2.6, 2, 1.6, "#3a6ac8", 0, 1.1)])),
      R(2.2, 14, 2.6, 10, "#6e4a2a", 1, 4.4), ...[0, 1, 2, 3].map(k => R(2.4, 14.6 + k * 2.3, 2.2, 1.6, ["#c84a3a", "#3a7ac8", "#e8c040", "#4aa860"][k], 0, 0.5)),
      R(55.4, 14, 2.6, 7, "#8a8a94", 1, 4.6), R(52, 44, 2, 2, "#3a8a3a", 1, 1.4)],
      [{ e: "✏️", x: 30, y: 18, tam: 2 }, { e: "🎒", x: 50, y: 47, tam: 2.6 }]);
    // 🚔 Delegacia: cadeira e computador do delegado, arquivo, bandeira, mural de procurados, banco de espera e catre na cela
    add("delegacia", [...cadeira(12, 13.2, "#2a2a30", -1), R(8, 16.3, 2.6, 0.5, "#1a1a22", 0, 1.6), R(15, 16.5, 3, 2, "#f4f4f4", 0, 0.12),
      R(24, 13, 3.4, 2.2, "#7a8090", 1, 3.4), ban(30, 13.5, BR),
      R(11, 3, 9, 7, "#a87848"), ...[0, 1, 2].map(k => R(12 + k * 2.6, 4, 2, 2.6, "#f4ecd8")), R(12, 7.4, 7, 1.6, "#f4ecd8"),
      R(8, 38, 12, 2, "#3a4a7a", 1, 1.3), R(8, 39.7, 12, 0.5, "#2a3a6a", 1, 2.8),
      R(49, 26, 7, 3, "#8a8a94", 1, 1.2), R(53, 13.5, 2, 2, "#f4f4f4", 1, 1.2)],
      [{ txt: "PROCURADOS", x: 15.5, y: 3.6, c: "#3a2a1a", tam: 1.1 }, { e: "🖥️", x: 9.3, y: 16.5, tam: 2 }, { e: "☕", x: 17, y: 17, tam: 1.6 }]);
    // 🚒 Bombeiros: escada e giroflex no teto do caminhão, rodas do outro lado, poste de descida, armários, mesa do rádio
    add("bombeiros", [R(6, 17, 15, 0.5, "#c8c8d0", 0, 0.3), R(6, 20.5, 15, 0.5, "#c8c8d0", 0, 0.3), ...[7, 9, 11, 13, 15, 17, 19].map(x => R(x, 17.5, 0.4, 3, "#c8c8d0", 0, 0.22)),
      R(23, 15, 6, 1, "#ff3030", 0, 0.5), ...[7, 13, 21, 27].map(x => R(x, 12.6, 3, 1.4, "#202024", 0, 1.6)),
      R(44.3, 22, 0.7, 0.7, "#d8d8e0", 1),
      ...[47, 49.6, 52.2, 54.8].map(x => R(x, 13, 2.4, 2, "#b83a3a", 1, 5)),
      R(4, 32, 9, 4, "#6e4a2a", 1, 2.2), R(5, 32.5, 2.6, 1.6, "#2a2a30", 0, 1), ...cadeira(14.5, 33, "#3a3a44", 1)],
      [{ e: "🪖", x: 49.5, y: 14, tam: 2.4 }, { e: "🪖", x: 54.5, y: 14, tam: 2.4 }, { e: "📻", x: 6.3, y: 33, tam: 2 }, { e: "🧯", x: 3, y: 42, tam: 3 }]);
    // 📦 Entregas: pilhas de caixas em paletes, computador e cadeira no balcão, carrinho de carga
    add("entregas", [...[[3, 25], [3, 33]].flatMap(([x, y]) => [R(x, y, 6, 6, "#a8865a", 1, 0.4), R(x + 0.3, y + 0.3, 2.6, 2.6, "#c89a5a", 1, 2.4), R(x + 3.1, y + 0.3, 2.6, 2.6, "#b88a4a", 1, 1.6),
        R(x + 0.3, y + 3.1, 2.6, 2.6, "#b88a4a", 1, 1.6), R(x + 3.1, y + 3.1, 2.6, 2.6, "#c89a5a", 1, 3.2)]),
      R(30, 17.4, 2.6, 0.5, "#1a1a22", 0, 1.6), ...cadeira(30, 13.4, "#2a2a30", -1), R(14, 26, 3, 4, "#4a6ab8", 1, 1.4)],
      [{ e: "🗺️", x: 50.5, y: 3.5, tam: 3 }, { e: "🖥️", x: 31.3, y: 17.6, tam: 2 }]);
    // 🥋 Academia: postes do ringue, espelho, rack de halteres, supino, bancos e bebedouro
    add("academia", [...[[10, 16], [45.4, 16], [10, 37.4], [45.4, 37.4]].map(([x, y]) => R(x, y, 0.6, 0.6, "#c83c3c", 1, 3.4)),
      R(12, 8, 32, 3, "#cfeaff"), R(3, 27, 3, 9, "#3a3a44", 1, 2.2), ...[0, 1, 2].map(k => R(3.3, 27.6 + k * 3, 2.4, 1.6, "#808088", 0, 0.6)),
      R(48, 28, 6, 2, "#2a2a30", 1, 1.2), R(47, 27.5, 8, 0.4, "#b8b8c0", 0, 0.3),
      R(3, 40, 9, 2, "#6e4a2a", 1, 1.3), R(44, 40, 9, 2, "#6e4a2a", 1, 1.3)],
      [{ e: "🚰", x: 53, y: 37, tam: 3 }, { e: "🏆", x: 50, y: 12.5, tam: 2.4 }]);
    // 🛡️ Central: monitores na mesa, cadeiras, servidores, mesa de mapa e cofre de armas
    add("seguranca", [...[6, 10.5, 15, 19.5, 24].map(x => R(x, 16.3, 3, 0.5, "#2a6a8a", 0, 1.8)), ...[8, 14, 20].map(x => R(x, 21.4, 2, 2, "#2a2a30", 0, 1.3)),
      ...[40, 43, 46].map(x => R(x, 13, 2.6, 2.6, "#1a1e26", 1, 5.2)), ...[40, 43, 46].map(x => R(x + 0.4, 15.6, 1.8, 0.1, "#3af070", 0, 0.05)),
      R(12, 30, 12, 6, "#20242c", 1, 2.2), R(12.5, 30.5, 11, 5, "#2a6a4a", 0, 0.1)],
      [{ e: "🗺️", x: 18, y: 32, tam: 3 }, { e: "📡", x: 49, y: 13, tam: 3 }]);
    // ⚽ Bar do Avaí: prateleira de garrafas, chopeira, banquetas, freezer e bandeira do Avaí
    add("avai", [R(2, 16, 1.6, 20, "#6e4a2a", 1, 4.6), ...[0, 1, 2, 3, 4, 5, 6].map(k => R(2.2, 17 + k * 2.7, 1.2, 1, ["#3a8a3a", "#8a4a2a", "#e8c040", "#3a5aa8"][k % 4], 0, 0.9)),
      R(4.8, 20, 2, 1.2, "#c8c8d0", 0, 1.6), ...[28.5, 32.5].map(y => R(9, y, 1.8, 1.8, "#2a5ac8", 1, 1.4)),
      R(50, 34, 4, 6, "#f4f4f4", 1, 3.4), R(50.3, 34, 3.4, 0.2, "#9ad0f0", 0, 0.05), ban(51, 15, ["#2a5ac8", "#f4f4f4"], 6.5)],
      [{ e: "🍺", x: 5.8, y: 20.5, tam: 1.8 }, { e: "🥅", x: 52, y: 41, tam: 3 }]);
    // 🖋️ Tattoo: sofá de espera, prateleira de tintas e segunda cadeira
    add("tattoo", [R(4, 34, 10, 2.6, "#5a2a50", 1, 1.5), R(4, 36.3, 10, 0.8, "#5a2a50", 1, 3), R(2.2, 14, 2.4, 9, "#2a2230", 1, 4.4),
      ...[0, 1, 2, 3, 4].map(k => R(2.4, 14.4 + k * 1.7, 2, 1, ["#ff4fa0", "#4af0e8", "#f0d040", "#8a4ac8", "#40c060"][k], 0, 0.6)),
      R(30, 18, 10, 4, "#1a1a1e", 1, 1.4), R(39, 17, 2, 2, "#1a1a1e", 1, 1.6)],
      [{ e: "💉", x: 33, y: 18.6, tam: 2 }, { e: "🎨", x: 3.4, y: 13.6, tam: 2 }]);
    // 🛍️ Shopping: bancos, quiosque de sorvete e lixeiras
    add("shopping", [R(10, 28, 8, 2, "#8a4ac8", 1, 1.3), R(10, 29.7, 8, 0.5, "#6a2aa8", 1, 2.8), R(54, 28, 8, 2, "#8a4ac8", 1, 1.3), R(54, 29.7, 8, 0.5, "#6a2aa8", 1, 2.8),
      R(18, 44, 6, 4, "#f8d0e0", 1, 2.4), R(18.4, 44.3, 5.2, 0.8, "#ffffff", 0, 0.6), R(26, 40, 1.4, 1.4, "#5a5a64", 1, 1.6), R(45, 40, 1.4, 1.4, "#5a5a64", 1, 1.6)],
      [{ e: "🍦", x: 21, y: 45, tam: 2.6 }, { e: "🎈", x: 19, y: 43, tam: 2.4 }]);
    // 🎤 Espaço de Eventos: bar lateral, mesas altas e sofás do camarote
    add("eventos", [R(3, 26, 4, 14, "#6e4a2a", 1, 2.4), R(3.3, 26.3, 3.4, 13.4, "#ffcd50", 0, 0.06), ...[40.5, 43.5].map(y => R(10, y, 1.6, 1.6, "#2a2a30", 1, 3.2)),
      ...[40.5, 43.5].map(y => R(48.4, y, 1.6, 1.6, "#2a2a30", 1, 3.2)), R(50, 21, 8, 2.4, "#6a2a8a", 1, 1.4), R(50, 21, 8, 0.6, "#4a1a6a", 1, 3)],
      [{ e: "🍹", x: 5, y: 30, tam: 2 }, { e: "🍸", x: 5, y: 36, tam: 2 }]);
    // 🏦 Banco: canetas nos guichês, sofá e quadro
    add("banco", [R(2.4, 26, 2.4, 9, "#2a5aa8", 1, 1.5), R(2.2, 26, 0.6, 9, "#1e467e", 1, 3)], [{ e: "🖋️", x: 14, y: 15.4, tam: 1.6 }]);
  })();
  window.SALAS.escola2 = window.SALAS.escola;          // a Escola Central tem a sala dela (mesmo desenho)
  // ---------------- andares dos sobrados e prédios dos moradores ----------------
  const sofa = (x, y, w, cor, esc) => {           // sofá em pixel art: encosto, assento, braços e almofadas (o boneco senta em y + 4.5)
    const out = [{ ...R(x - 1.5, y + 1, 1.5, 6, esc, 1), a: 2.6 }, { ...R(x + w, y + 1, 1.5, 6, esc, 1), a: 2.6 }, { ...R(x, y, w, 3.2, esc, 1), a: 4.2 }, { ...R(x, y + 3, w, 3.5, cor, 1), a: 1.8 }, R(x, y + 6.2, w, 0.6, esc)];   // a = altura no modo 3D
    for (let k = 1; k < Math.round(w / 6); k++) out.push(R(x + k * w / Math.round(w / 6) - 0.15, y + 0.4, 0.3, 2.4, cor), R(x + k * w / Math.round(w / 6) - 0.15, y + 3.3, 0.3, 2.8, esc));
    return out;
  };
  const ELEV = [R(51, 1, 8, 11, "#9a9aa8"), R(52, 2, 2.8, 10, "#c8c8d4"), R(55.2, 2, 2.8, 10, "#c8c8d4"), R(54.8, 2, 0.4, 10, "#6a6a78")];
  const ELEV_P = { x: 55, y: 16, r: 6, acao: "elevador", txt: "🛗 Elevador (trocar de andar)" };
  const andar = (cfg) => ({ w: 60, h: 48, parede: 12, ...cfg, moveis: [...ELEV, ...(cfg.moveis || [])], pontos: [ELEV_P, ...(cfg.pontos || [])] });
  window.ANDARES = {
    terreo: andar({ nome: "Sala de estar", cor: "#f0e4d0", faixa: "#a87848", chao: ["#c89a62", "#bc8e58"],
      moveis: [...sofa(6, 17, 22, "#6a7ad0", "#3a4a98"), R(10, 31, 12, 4, "#8a5a32", 1), R(10, 31, 12, 0.8, "#a87848"), R(28, 2, 14, 8, "#141418"), R(29, 3, 12, 6, "#3a7ac8"),
               R(3, 2, 6, 9, "#d8c8a8"), R(44, 30, 8, 8, "#c84a4a")],
      deco: [{ e: "🪴", x: 46, y: 15, tam: 4 }, { e: "🖼️", x: 6, y: 8, tam: 4 }, { e: "📺", x: 35, y: 7, tam: 3 }],
      pontos: [{ x: 17, y: 27, r: 9, acao: "sentar", txt: "🛋️ Sentar no sofá", banco: [8, 26, 21.5] },
               { x: 35, y: 15, r: 6, acao: "convidar", txt: "📨 Convidar amigos (pelo @)", dono: true }] }),
    obra: andar({ nome: "Andar em obra", cor: "#c8c0b0", faixa: "#f0a030", chao: ["#a8a098", "#9c948c"],
      moveis: [R(8, 20, 8, 6, "#d8b878", 1), R(30, 26, 12, 3, "#8a8a90", 1), R(20, 36, 5, 5, "#c8a060", 1)],
      deco: [{ e: "🚧", x: 12, y: 18, tam: 4 }, { e: "🏗️", x: 30, y: 8, tam: 5 }, { txt: "EM OBRA", x: 30, y: 4, c: "#c87818", tam: 2.4 }],
      pontos: [{ x: 30, y: 33, r: 10, acao: "reformar", txt: "🏗️ Reformar este andar", dono: true }] }),
    cozinha: andar({ nome: "Cozinha gourmet", cor: "#f4f0e8", faixa: "#3a9a5a", chao: ["#e8e8ec", "#d8d8e0"],
      moveis: [R(4, 13, 40, 5, "#8a8a98", 1), R(4, 13, 40, 1.2, "#d8d8e0"), R(10, 13.8, 6, 3, "#202024"), R(26, 13.8, 6, 3, "#6ab0e8"),
               R(16, 28, 20, 6, "#b07a42", 1), R(3, 2, 10, 9, "#f8f8f8"), R(4, 3, 8, 3, "#d0d8e0")],
      deco: [{ e: "🍳", x: 13, y: 13, tam: 3 }, { e: "🔪", x: 22, y: 15.5, tam: 2.5 }, { e: "🧄", x: 38, y: 15.5, tam: 2.5 }, { e: "🍲", x: 26, y: 30, tam: 3 }],
      pontos: [{ x: 13, y: 22, r: 8, acao: "cozinhar", txt: "🍳 Cozinhar um peixe da mochila", dono: true },
               { x: 26, y: 38, r: 7, acao: "sentar", txt: "🪑 Sentar à mesa", banco: [18, 34, 35.5] }] }),
    horta: andar({ nome: "Horta no terraço", cor: "#9ad0f0", faixa: "#6a8a4a", chao: ["#7a5a3a", "#6e5034"],
      moveis: [...[0, 1, 2].flatMap(k => [R(5, 16 + k * 10, 38, 5, "#5a3a1e", 1), ...[0, 1, 2, 3, 4, 5].map(j => R(7 + j * 6, 16.6 + k * 10, 3, 3, ["#4aa84a", "#e04848", "#f0a030"][k]))])],
      deco: [{ e: "☀️", x: 12, y: 8, tam: 5 }, { e: "🌻", x: 46, y: 20, tam: 4 }, { e: "🥕", x: 46, y: 32, tam: 3.5 }, { e: "🍅", x: 46, y: 40, tam: 3.5 }],
      pontos: [{ x: 24, y: 24, r: 14, acao: "horta", txt: "🌱 Colher a horta", dono: true }] }),
    cinema: andar({ nome: "Home cinema", cor: "#141018", faixa: "#8a2a2a", chao: ["#2a1a24", "#24161e"],
      moveis: [R(6, 1, 40, 10, "#f4f4f4"), R(7, 2, 38, 8, "#1a2a4a"), ...[19, 31].flatMap(y => sofa(8, y, 36, "#b83a3a", "#7a1e24"))],
      deco: [{ txt: "CINEMA EM CASA", x: 26, y: 6.6, c: "#ffcd50", tam: 2 }, { e: "🍿", x: 48, y: 30, tam: 4 }],
      pontos: [{ x: 26, y: 14, r: 6, acao: "cinema_casa", txt: "🎬 Escolher um filme (de graça)" },
               ...[19, 31].map(y => ({ x: 26, y: y + 9, r: 11, acao: "sentar", txt: "🛋️ Sentar no sofá", banco: [10, 42, y + 4.5] }))] }),
    piscina: andar({ nome: "Piscina na cobertura", cor: "#ffcf8a", faixa: "#e8781e", chao: ["#f0e0c0", "#e8d4b0"],
      moveis: [R(8, 18, 32, 18, "#5ab0e8"), R(9, 19, 30, 16, "#7ac8f4"), R(44, 20, 4, 9, "#f4f4f4", 1), R(44, 32, 4, 9, "#f4f4f4", 1)],
      deco: [{ e: "☀️", x: 10, y: 9, tam: 5 }, { e: "🌴", x: 46, y: 18, tam: 5 }, { e: "🍹", x: 48, y: 44, tam: 3 }, { e: "🎧", x: 26, y: 9, tam: 4 }, { txt: "DJ", x: 32, y: 8, c: "#e84a8a", tam: 2.4 }],
      pontos: [{ x: 24, y: 27, r: 12, acao: "nadar", txt: "🏊 Dar um mergulho" },
               { x: 28, y: 15, r: 5, acao: "festa", txt: "🎉 Soltar o som do DJ (festa!)" },
               { x: 46, y: 26, r: 4, acao: "deitar", txt: "🏖️ Pegar sol na espreguiçadeira", banco: [45, 47, 28.5] }] }),
    estudio: andar({ nome: "Estúdio de música", cor: "#2a2030", faixa: "#c84ae8", chao: ["#3a3040", "#342a3a"],
      moveis: [R(4, 14, 16, 6, "#202024", 1), ...[0, 1, 2, 3, 4, 5, 6].map(k => R(5 + k * 2.1, 15, 1.6, 4, k % 2 ? "#141414" : "#f4f4f4")), R(30, 24, 3, 8, "#6a6a78"),
               ...[3, 13, 23, 33, 43].map(x => R(x, 2, 8, 8, "#4a3a5a"))],
      deco: [{ e: "🎤", x: 31.5, y: 24, tam: 4 }, { e: "🎸", x: 44, y: 22, tam: 5 }, { e: "🥁", x: 44, y: 36, tam: 5 }, { e: "🎹", x: 12, y: 13, tam: 3 }],
      pontos: [{ x: 31.5, y: 35, r: 7, acao: "estudio", txt: "🎤 Cantar no estúdio (karaokê)" }] }),
    games: andar({ nome: "Sala de games", cor: "#141428", faixa: "#4af0e8", chao: ["#1e1e3a", "#24244a"],
      moveis: [...[6, 18, 30].map(x => R(x, 13, 8, 8, "#e84a8a", 1)), ...[6, 18, 30].map((x, k) => R(x + 1, 14, 6, 4, ["#4af0e8", "#f0c040", "#9a6af0"][k]))],
      deco: [{ txt: "ARCADE", x: 26, y: 7, c: "#4af0e8", tam: 3 }, { e: "🐦", x: 10, y: 17.5, tam: 2.5 }, { e: "🐟", x: 22, y: 17.5, tam: 2.5 }, { e: "🏆", x: 34, y: 17.5, tam: 2.5 }, { e: "👾", x: 46, y: 40, tam: 4 }],
      pontos: [{ x: 10, y: 24, r: 5, acao: "arcade", jogo: "pombos", txt: "🐦 Jogar Desvie dos Pombos" },
               { x: 22, y: 24, r: 5, acao: "arcade", jogo: "peixes", txt: "🐟 Jogar Chuva de Peixes" },
               { x: 34, y: 24, r: 5, acao: "recordes_games", txt: "🏆 Ver os recordes da sala" }] }),
    academia: andar({ nome: "Academia particular", cor: "#d8d8e0", faixa: "#e84a4a", chao: ["#3a3a44", "#34343e"],
      moveis: [R(6, 16, 12, 4, "#202024", 1), R(24, 16, 3, 10, "#6a6a78", 1), R(32, 30, 14, 3, "#202024", 1), R(6, 32, 10, 6, "#4a7ad8")],
      deco: [{ e: "🏋️", x: 12, y: 15, tam: 4 }, { e: "🚴", x: 40, y: 20, tam: 5 }, { e: "🥤", x: 46, y: 36, tam: 3 }, { txt: "NO PAIN NO GAIN", x: 26, y: 7, c: "#e84a4a", tam: 1.8 }],
      pontos: [{ x: 12, y: 26, r: 9, acao: "treinar_casa", txt: "🏋️ Treinar 1 minuto (+10% no salário)", dono: true }] }),
    escritorio: andar({ nome: "Escritório", cor: "#e8e4dc", faixa: "#3a5a8a", chao: ["#8a6a4a", "#7e6044"],
      moveis: [R(10, 18, 20, 5, "#6e4a2a", 1), R(14, 15, 6, 3, "#202024"), R(15, 15.4, 4, 2, "#4a9ad8"), R(3, 2, 8, 10, "#6e4a2a"), R(36, 30, 12, 5, "#5a6a8a", 1)],
      deco: [{ e: "💻", x: 17, y: 17, tam: 3 }, { e: "📊", x: 30, y: 8, tam: 4 }, { e: "☕", x: 26, y: 20, tam: 2.5 }, { e: "🪴", x: 46, y: 18, tam: 4 }],
      pontos: [{ x: 20, y: 27, r: 8, acao: "escritorio", txt: "💻 Trabalhar no escritório", dono: true }] }),
  };
  // ---------- 11/12: prédio do Fernando (projeto do galpão que ele mandou) ----------
  (() => {
    const A = window.ANDARES;
    const rack = (x, y, w, h, itens) => {                // estante de aço com tábuas de madeira e caixas pretas
      const out = [R(x, y, w, h, "#6a6a74", 1, 3.6), R(x + 0.3, y + 0.3, w - 0.6, h - 0.6, "#c89a5a", 0, 0.05)];
      itens.forEach((c, k) => { const n = itens.length, ww = (w - 1) / n; out.push({ ...R(x + 0.5 + k * ww, y + 0.6, ww - 0.4, h - 1.2, c, 0), a: 1.2 + (k % 3) * 0.9 }); });
      return out; };
    const caseB = (x, y, w, h) => [R(x, y, w, h, "#1e1e24", 1, 2), R(x, y + h / 2 - 0.15, w, 0.3, "#9a9aa8", 0, 2.05)];   // flight case
    A.galpao = andar({ nome: "Galpão de equipamentos", cor: "#efe6d2", faixa: "#c8a050", chao: ["#e0a860", "#d49a52"],
      moveis: [R(14, 2, 8, 8, "#8a5a32"), R(15, 3, 6, 6, "#a8d8f0"), R(17.8, 3, 0.4, 6, "#8a5a32"), R(3, 3, 6, 5, "#b07a42"), R(3.6, 3.6, 4.8, 3.8, "#6ab0e8"),
        ...rack(2, 13, 18, 5, ["#202024", "#2a2a30", "#e8e8f0", "#202024", "#3a3a44", "#202024"]),            // iluminação: moving heads, par LED, barras
        ...rack(23, 13, 16, 5, ["#141418", "#141418", "#1e1e24", "#141418"]),                                 // painéis de LED
        ...rack(53, 20, 5, 20, ["#c8c8d4", "#b0b0bc", "#c8c8d4"]), R(46, 24, 2, 12, "#c8c8d4", 1, 6), R(49, 24, 2, 12, "#b0b0bc", 1, 6),   // estruturas (box truss em pé)
        ...rack(22, 25, 16, 6, ["#202024", "#2a2a30", "#202024", "#3a3a44", "#202024"]),                      // som: caixas, subs, mesas, rack
        ...rack(40, 38, 11, 5, ["#ffcd50", "#202024", "#e84a4a", "#202024"]),                                 // efeitos / acessórios
        ...caseB(2, 21, 4, 4), ...caseB(2, 26, 4, 4), ...caseB(2, 31, 5, 3), ...caseB(40, 19, 5, 3),
        R(6, 37, 14, 4, "#1e1e24", 1, 2.6), R(6, 37, 14, 0.8, "#2a2a30", 1, 2.8), R(15, 37.6, 3, 1.4, "#4a9ad8", 0, 3.6),   // balcão GALPÃO com monitor
        R(22, 39, 1.6, 2.6, "#202024", 1, 3.2)],
      deco: [{ txt: "ILUMINAÇÃO", x: 11, y: 12, c: "#ffcd50", tam: 1.5 }, { txt: "PAINÉIS DE LED", x: 31, y: 12, c: "#ffcd50", tam: 1.5 },
        { txt: "ESTRUTURAS", x: 49, y: 19, c: "#ffcd50", tam: 1.4 }, { txt: "SOM", x: 30, y: 24, c: "#ffcd50", tam: 1.6 }, { txt: "EFEITOS / ACESSÓRIOS", x: 45.5, y: 37, c: "#ffcd50", tam: 1.2 },
        { txt: "🎧 GALPÃO", x: 13, y: 39.6, c: "#ffcd50", tam: 1.6 }, { txt: "ÁUDIO · LUZ · LED · ESTRUTURA", x: 13, y: 40.8, c: "#f0e0b0", tam: 0.8 },
        { e: "💡", x: 6, y: 15.5, tam: 2 }, { e: "🔊", x: 26, y: 28, tam: 2.4 }, { e: "🎚️", x: 33, y: 28, tam: 2.2 }, { e: "📺", x: 30, y: 15.5, tam: 2.2 },
        { e: "🪴", x: 30, y: 45, tam: 3.4 }, { e: "🖼️", x: 6, y: 5.5, tam: 3 }],
      semJanela: true,
      pontos: [{ x: 13, y: 44, r: 6, acao: "equip", txt: "🎛️ Balcão: comprar equipamentos e ver o estoque" }] });
    A.escritorio_fe = andar({ nome: "Escritório do Produtor", cor: "#e8e4dc", faixa: "#e84a8a", chao: ["#8a6a4a", "#7e6044"],
      moveis: [R(3, 2, 18, 9, "#202024"), R(3.6, 2.6, 16.8, 7.8, "#f4f4f4"), ...[0, 1, 2, 3, 4, 5, 6].map(k => R(4.4 + k * 2.3, 4.6, 1.8, 1.6, k % 3 ? "#ffcd50" : "#e84a8a")),
        R(24, 3, 7, 8, "#3a1a3a"), R(33, 3, 7, 8, "#1a2a4a"),                                                // cartazes de show
        R(6, 18, 20, 5, "#3a2a1e", 1, 2.4), R(9, 18.4, 5, 0.8, "#202024", 0, 3.4), R(16, 18.4, 5, 0.8, "#202024", 0, 3.4),   // mesa com 2 monitores
        R(14, 25, 3, 3, "#202024", 1, 2.4),                                                                   // cadeira
        R(30, 28, 14, 6, "#6e4a2a", 1, 2.2), ...[31, 35, 39, 42].flatMap(x => [R(x, 26, 2, 1.6, "#3a3a44", 1, 2.4), R(x, 34.6, 2, 1.6, "#3a3a44", 1, 2.4)]),   // mesa de reunião
        R(46, 18, 4, 6, "#2a2a30", 1, 3), R(46.4, 18.4, 3.2, 1.2, "#e84a8a", 0, 3.1),                          // mesa de som
        ...sofa(4, 37, 16, "#e84a8a", "#a8306a")],
      deco: [{ txt: "AGENDA DE SHOWS", x: 12, y: 3.8, c: "#202024", tam: 1.2 }, { txt: "SHOW", x: 27.5, y: 7, c: "#ffcd50", tam: 1.4 }, { txt: "FESTA", x: 36.5, y: 7, c: "#4af0e8", tam: 1.4 },
        { e: "💻", x: 11.5, y: 19, tam: 2 }, { e: "🖥️", x: 18.5, y: 19, tam: 2 }, { e: "☕", x: 23, y: 20, tam: 1.6 }, { e: "🎛️", x: 48, y: 21, tam: 2.4 },
        { e: "📅", x: 37, y: 31, tam: 2.4 }, { e: "🪴", x: 54, y: 42, tam: 3.5 }, { e: "🏆", x: 25, y: 38, tam: 2.4 }],
      semJanela: true,
      pontos: [{ x: 15, y: 30, r: 6, acao: "escritorio", txt: "🎛️ Trabalhar no escritório", dono: true },
               { x: 37, y: 40, r: 6, acao: "sentar", txt: "🪑 Sentar à mesa de reunião", banco: [31, 43, 36.5] },
               { x: 12, y: 45, r: 7, acao: "sentar", txt: "🛋️ Sentar no sofá", banco: [6, 18, 41.5] }] });
    A.casa_fe = andar({ nome: "Casa do Fernando", cor: "#f4ead8", faixa: "#3a6ab0", chao: ["#c89a62", "#bc8e58"],
      moveis: [...sofa(5, 30, 20, "#3a6ab0", "#24457e"), R(8, 40, 14, 4, "#8a5a32", 1, 1.2), R(8, 2, 16, 9, "#141418"), R(9, 3, 14, 7, "#3a7ac8"),   // sala: sofá, mesinha, TV
        R(34, 16, 14, 12, "#f4f4f4", 1, 1.6), R(34, 16, 14, 3, "#3a6ab0", 1, 2.6), R(35, 19.4, 5, 2.6, "#ffffff", 1, 2), R(42, 19.4, 5, 2.6, "#ffffff", 1, 2),   // cama de casal
        R(30, 17, 3, 3, "#8a5a32", 1, 1.8), R(49, 17, 2.4, 3, "#8a5a32", 1, 1.8),                             // criados-mudos
        R(30, 34, 12, 4, "#202024", 1, 2.4), ...[0, 1, 2, 3, 4, 5].map(k => R(30.6 + k * 1.9, 34.4, 1.4, 2.4, k % 2 ? "#141414" : "#f4f4f4")),   // teclado
        R(46, 36, 6, 4, "#6e4a2a", 1, 2.2), R(28, 2, 8, 9, "#6e4a2a"), R(29, 3, 6, 7, "#c8a878")],                // móvel da vitrola, estante
      deco: [{ e: "🎸", x: 3.5, y: 26, tam: 3.4 }, { e: "📀", x: 49, y: 37.5, tam: 2.2 }, { e: "🎵", x: 32, y: 6, tam: 2.4 }, { e: "🖼️", x: 41, y: 6, tam: 3 },
        { e: "🪴", x: 3, y: 44, tam: 3.4 }, { e: "🛏️", x: 41, y: 23, tam: 2.6 }, { e: "🕯️", x: 31.5, y: 18, tam: 1.6 }, { txt: "LAR DOCE LAR", x: 16, y: 13.2, c: "#3a6ab0", tam: 1.3 }],
      pontos: [{ x: 15, y: 40, r: 8, acao: "sentar", txt: "🛋️ Sentar no sofá", banco: [7, 23, 34.5] },
               { x: 41, y: 31, r: 6, acao: "deitar", txt: "🛏️ Deitar e descansar", banco: [36, 46, 22] },
               { x: 36, y: 41, r: 5, acao: "convidar", txt: "📨 Convidar amigos (pelo @)", dono: true }] });
  })();
  window.TIPOS_ANDAR = [
    ["cozinha", "🍳 Cozinha gourmet", 400, "transforma os peixes da mochila em moqueca e banquete"],
    ["horta", "🌱 Horta no terraço", 500, "uma cesta de comida grátis a cada 30 minutos"],
    ["cinema", "🎬 Home cinema", 600, "todos os filmes do Shopping de graça, com sofá para os amigos"],
    ["piscina", "🏊 Piscina na cobertura", 1000, "mergulho, espreguiçadeira e festa com DJ"],
    ["estudio", "🎤 Estúdio de música", 500, "karaokê particular com todas as músicas"],
    ["games", "🕹️ Sala de games", 300, "minijogos dentro da sala (Desvie dos Pombos e Chuva de Peixes) com recorde no ranking"],
    ["academia", "🏋️ Academia particular", 400, "treinar 1 minuto = salário +10% por 30 minutos"],
    ["escritorio", "💻 Escritório", 800, "trabalhe em casa com o salário da sua profissão"],
    // 11/12: andares sob medida do prédio do Fernando (projeto dele), 2.000 cada, só para ele
    ["escola_musica", "🎵 Escola de Música", 2000, "a sua escola (aulas, microfone ao vivo) neste andar"],
    ["galpao", "📦 Galpão de equipamentos", 2000, "estantes de iluminação, LED, som, estruturas e efeitos, com balcão para comprar equipamentos"],
    ["escritorio_fe", "🎛️ Escritório do Produtor", 2000, "mesa com monitores, agenda de shows, sala de reunião; trabalhe com o salário da sua profissão"],
    ["casa_fe", "🏡 Casa do Fernando", 2000, "a sua casa: sala com sofá e TV, quarto, violão, teclado e vitrola"],
  ];
  window.ANDAR_EXCLUSIVO = { escola_musica: "@iam__fernando_lopes_99", galpao: "@iam__fernando_lopes_99", escritorio_fe: "@iam__fernando_lopes_99", casa_fe: "@iam__fernando_lopes_99" };
  // qual lugar do mapa abre qual sala
  window.ENTRADAS = [
    ["Catedral", "igreja", "⛪ Entrar na Catedral"],
    ["Escola da Ilha", "escola", "🏫 Entrar na sala de aula"], ["Escola Central", "escola2", "🏫 Entrar na sala de aula"],
    ["Padaria", "padaria", "🥖 Entrar na Padaria"], ["Bella Pizza", "pizzaria", "🍕 Entrar na Bella Pizza"],
    ["Confeitaria da Caroline", "confeitaria", "🧁 Entrar na Confeitaria da Caroline"],
    ["Livraria Café da Bruna", "livraria", "📚 Entrar na livraria-café"], ["Pub de Rock do Marcos", "pub", "🤘 Entrar no pub de rock"],
    ["Mercado Público", "mercado", "🏪 Entrar no Mercado Público"], ["Fazenda da Ilha", "fazenda", "🚜 Entrar na Fazenda da Ilha"],
    ["Bar do Avaí", "avai", "⚽ Entrar no Bar do Avaí"], ["Academia de Lutas", "academia", "🥋 Entrar na Academia"],
    ["Delegacia", "delegacia", "🚔 Entrar na Delegacia"], ["Central de Segurança", "seguranca", "🛡️ Entrar na Central de Segurança"],
    ["Quartel dos Bombeiros", "bombeiros", "🚒 Entrar no Quartel"], ["Escritório de Entregas", "entregas", "📦 Entrar no Escritório de Entregas"], ["Hospital", "hospital", "🏥 Entrar no Hospital"],
    ["Espaço de Eventos", "eventos", "🎸 Entrar no Espaço de Eventos"], ["Banco da Ilha", "banco", "🏦 Entrar no Banco da Ilha"],
    ["Prefeitura", "prefeitura", "🏛️ Entrar na Prefeitura"],
  ];
})();
