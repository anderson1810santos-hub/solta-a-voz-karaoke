"use strict";
const $ = (id) => document.getElementById(id);
const sortear = (l) => l[Math.floor(Math.random() * l.length)];
const normal = (s) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const calmo = matchMedia("(prefers-reduced-motion: reduce)").matches;

function el(tag, props = {}, ...filhos) {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...filhos);
  return e;
}
const guardado = {
  ler(chave, padrao) {
    try { return JSON.parse(localStorage.getItem("karaoke." + chave)) ?? padrao; } catch { return padrao; }
  },
  gravar(chave, valor) {
    try { localStorage.setItem("karaoke." + chave, JSON.stringify(valor)); } catch { /* navegação privada */ }
  },
};

/* ---------- Catálogo ---------- */
let minhas = guardado.ler("minhas", []);
let estilo = "Sucessos"; // o catálogo abre pelos mais pedidos
const ehSucesso = (m) => m.codigo >= 1041 && m.codigo < 9000 || m.codigo === 1001 || m.codigo === 1005;
let locais = []; // músicas de uma pasta do computador (offline.js)
const todas = () => [...CATALOGO, ...minhas, ...locais];
const temSom = (m) => !!(m.videos.length || m.local);
// Sem internet, só dá para sugerir o que está na pasta.
const paraSortear = () => navigator.onLine || !locais.length ? CATALOGO : locais;

/* ---------- Busca por trecho da letra ---------- */
// O índice (trechos.js) guarda só códigos de pares de palavras, não a letra.
const IGUAIS = { vc: "voce", ce: "voce", q: "que", pra: "para", pro: "para", ta: "esta", to: "estou", tou: "estou" };
function paresDe(texto) {
  const p = normal(texto).split(" ").filter(Boolean).map((x) => IGUAIS[x] || x);
  return p.slice(1).map((x, i) => {
    let h = 2166136261;
    for (const c of `${p[i]} ${x}`) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
    return btoa(String.fromCharCode(h >>> 16 & 255, h >>> 8 & 255, h & 255));
  });
}
const paresDaLetra = new Map();
function paresDaMusica(m) {
  if (!paresDaLetra.has(m) && typeof TRECHOS !== "undefined" && TRECHOS[m.codigo] && !m.local)
    paresDaLetra.set(m, new Set(TRECHOS[m.codigo].match(/.{4}/g)));
  return paresDaLetra.get(m);
}
// Aceita algumas palavras erradas: basta a maior parte do trecho bater.
function acharPorTrecho(texto, lista) {
  const pares = paresDe(texto);
  if (pares.length < 2) return [];
  return lista.map((m) => {
    const tem = paresDaMusica(m);
    return { m, bate: tem ? pares.filter((p) => tem.has(p)).length / pares.length : 0 };
  }).filter((x) => x.bate >= 0.6).sort((a, b) => b.bate - a.bate).slice(0, 8).map((x) => x.m);
}

function itemMusica(m) {
  const b = el("button", { type: "button", className: "musica", onclick: () => abrirPalco(m) },
    el("span", { className: "cod", textContent: m.codigo || "Letra" }),
    el("span", {}, el("b", { textContent: m.titulo }), el("small", { textContent: m.artista + (temSom(m) ? "" : " (só letra, sem som)") })),
    el("span", { className: "tipo", textContent: temSom(m) ? m.estilo : "" }));
  return el("li", {}, b);
}

function mostrarCatalogo() {
  const estilos = ["Sucessos", "Todos", ...new Set(todas().map((m) => m.estilo))];
  $("estilos").replaceChildren(...estilos.map((e) => {
    const b = el("button", { type: "button", textContent: e, onclick: () => { estilo = e; mostrarCatalogo(); } });
    b.setAttribute("aria-pressed", e === estilo);
    return b;
  }));
  const q = normal($("campo").value);
  const doEstilo = todas().filter((m) => estilo === "Todos" || (estilo === "Sucessos" ? q || ehSucesso(m) : m.estilo === estilo));
  const peloNome = doEstilo.filter((m) => !q || normal(`${m.codigo} ${m.titulo} ${m.artista}`).includes(q));
  const peloTrecho = acharPorTrecho(q, doEstilo.filter((m) => !peloNome.includes(m)));
  const achadas = [...peloNome, ...peloTrecho];
  $("lista").replaceChildren(...(achadas.length ? [...peloNome.map(itemMusica), ...peloTrecho.map((m) => {
    const li = itemMusica(m);
    li.querySelector("small").textContent += " · tem esse trecho na letra";
    return li;
  })] : [el("li", { className: "vazio", textContent: "Nenhuma música do catálogo combina. Toque em Buscar para procurar na internet." })]));
  return achadas;
}

function mostrarRanking() {
  const r = (typeof notasDaTurma === "function" && notasDaTurma()?.slice(0, 10)) || guardado.ler("ranking", []);
  $("ranking").replaceChildren(...(r.length ? r.map((x) => el("li", {},
    el("span", { className: "pts", textContent: x.nota }),
    el("span", {}, x.nome, el("small", { textContent: x.titulo }),
      ...(x.id && nuvem?.dono ? [el("button", { type: "button", className: "tirar", textContent: "Tirar", onclick: () => apagarNota(x) })] : []))))
    : [el("li", { className: "vazio", style: "display:block", textContent: "Ninguém cantou ainda. O primeiro lugar está livre!" })]));
  const total = guardado.ler("cantadas", 0);
  if (total) $("saudacao").textContent = total === 1
    ? "Você já cantou 1 música aqui. Qual é a próxima?"
    : `Você já cantou ${total} músicas aqui. Qual é a próxima?`;
}

/* ---------- Letras (LRCLIB) ---------- */
async function buscarLrclib(params, tentativas = 2) {
  try {
    const r = await fetch("https://lrclib.net/api/search?" + new URLSearchParams(params), { signal: AbortSignal.timeout(20000) });
    if (!r.ok) throw new Error("LRCLIB " + r.status);
    return await r.json();
  } catch (e) {
    if (tentativas <= 1) throw e;
    await new Promise((r) => setTimeout(r, 2000));
    return buscarLrclib(params, tentativas - 1);
  }
}

function lerLrc(texto) {
  const versos = [];
  for (const linha of texto.split("\n")) {
    const tempos = [...linha.matchAll(/\[(\d+):(\d+(?:\.\d+)?)\]/g)];
    const t = linha.replace(/\[[^\]]*\]/g, "").trim();
    for (const m of tempos) versos.push({ em: +m[1] * 60 + +m[2], texto: t });
  }
  return versos.sort((a, b) => a.em - b.em);
}

async function acharLetra(m) {
  if (m.letra) return m.letra;
  if (m.local) return letraLocal(m);
  const certa = SINCRONIA[m.codigo]?.[0]; // letra já conferida com o vídeo
  if (certa) {
    try {
      const x = await fetch("https://lrclib.net/api/get/" + certa, { signal: AbortSignal.timeout(12000) });
      if (x.ok) return porPalavra(m, converterLetra(await x.json()));
    } catch { /* cai na busca comum */ }
  }
  let r = await buscarLrclib({ track_name: m.titulo, artist_name: m.artista.split(" & ")[0] });
  if (!r.length) r = await buscarLrclib({ q: m.titulo + " " + m.artista });
  const alvo = normal(m.titulo);
  r = r.filter((x) => !x.instrumental && (x.syncedLyrics || x.plainLyrics) && normal(x.trackName).includes(alvo));
  r.sort((a, b) => (b.id === certa) - (a.id === certa) || !!b.syncedLyrics - !!a.syncedLyrics || (normal(b.trackName) === alvo) - (normal(a.trackName) === alvo));
  return r[0] ? converterLetra(r[0]) : null;
}
// palavras.js guarda só números: a hora de cada palavra, por verso, em centésimos de segundo.
function porPalavra(m, l) {
  const medida = typeof PALAVRAS !== "undefined" && PALAVRAS[m.codigo];
  if (!medida || medida[0] !== l.id || !l.marcada) return l;
  for (const [i, n] of Object.entries(medida[1])) {
    const v = l.versos[i], palavras = v?.texto.split(/\s+/).filter(Boolean).length;
    if (!palavras || n.length !== palavras * 2) continue;
    let t = 0;
    const horas = n.map((x) => (t += x) / 100); // cada número é a diferença para o anterior
    v.marcas = Array.from({ length: palavras }, (_, k) => [horas[2 * k], horas[2 * k + 1]]);
    v.em = v.marcas[0][0];
  }
  return l;
}
function converterLetra(x) {
  const versos = x.syncedLyrics ? lerLrc(x.syncedLyrics) : [];
  return versos.length
    ? { id: x.id, versos, duracao: x.duration || 0, marcada: true }
    : { versos: (x.plainLyrics || "").split("\n").map((texto) => ({ em: 0, texto })), duracao: x.duration || 210, marcada: false };
}

/* ---------- Palco ---------- */
let show = null; // apresentação atual

function abrirPalco(m) {
  encerrarShow();
  if ($("resultado").open) $("resultado").close();
  show = { m, letra: null, video: null, tentativa: 0, tocando: false, inicio: 0, acumulado: 0, ajuste: 0, verso: -1, pontos: null, comecou: false };
  $("inicio").hidden = true; $("palco").hidden = false;
  $("preparo").hidden = false; $("controles").hidden = true;
  $("p-titulo").textContent = m.titulo; $("p-artista").textContent = m.artista;
  $("nome").value = guardado.ler("nome", "");
  $("so-letra").checked = !temSom(m);
  $("op-letra").hidden = !m.videos.length;
  $("tela").replaceChildren(el("div", { id: "player" }));
  $("cena").classList.toggle("sem-video", !m.videos.length && !m.temImagem);
  mostrarLetra(!!m.semLetra);
  $("sem-som").hidden = temSom(m);
  $("sem-som").reset();
  $("som-aviso").textContent = "";
  $("som-busca").href = "https://www.youtube.com/results?search_query=" + encodeURIComponent(`karaoke ${m.titulo.replace(/\(.*?\)/g, "")} ${m.artista}`);
  $("iniciar").textContent = temSom(m) ? "Começar a cantar" : "Cantar sem som, só com a letra";
  $("iniciar").classList.toggle("principal", temSom(m));
  $("p-compartilhar").hidden = !CATALOGO.includes(m);
  montarCenario(m);
  scrollTo(0, 0);
  avisoLetra("Buscando a letra...");
  const s = show;
  s.carga = acharLetra(m).catch(() => undefined).then((l) => {
    if (show !== s) return;
    s.letra = l;
    if (l) desenharLetra(l);
    else avisoLetra(m.local ? "Esta música não tem letra guardada. Dá para cantar só com o som."
      : m.videos.length ? "Não achamos a letra separada desta música. Acompanhe pela letra do vídeo."
      : l === null ? "Não achamos a letra desta música." : "A base de letras não respondeu. Volte e tente de novo.");
  });
}

// O vídeo de karaokê já traz a letra; a nossa só aparece junto se a pessoa pedir.
function mostrarLetra(sim) {
  $("cena").classList.toggle("com-letra", sim);
  $("ver-letra").textContent = sim ? "Esconder letra" : "Letra com bolinha";
  if (sim) rolarPara($("letra").querySelector(".atual"));
}

function avisoLetra(t) {
  $("ajuste").hidden = true;
  $("letra").classList.remove("corrida");
  $("letra").replaceChildren(el("p", { className: "aviso", textContent: t }));
}
function desenharLetra(l) {
  $("letra").classList.toggle("corrida", !l.marcada);
  $("letra").classList.toggle("marcada", l.marcada);
  if (l.marcada) {
    prepararVersos(l);
    const bola = el("i", { id: "bolinha" });
    bola.setAttribute("aria-hidden", "true");
    $("letra").replaceChildren(...l.versos.map(linhaVerso), bola);
  } else $("letra").replaceChildren(...l.versos.map((v) => el("p", { textContent: v.texto })));
  $("letra").scrollTop = 0;
  $("ajuste").hidden = !l.marcada || !temSom(show.m) || $("so-letra").checked;
}

function encerrarShow() {
  if (!show) return;
  clearInterval(show.relogio); clearInterval(show.falas);
  show.mic?.getTracks().forEach((t) => t.stop());
  show.ctx?.close();
  desligarCamera(show);
  try { show.video?.destroy(); } catch { /* player ainda carregando */ }
  show = null;
}
function voltar() {
  encerrarShow();
  desmontarCenario();
  $("palco").hidden = true; $("inicio").hidden = false;
  mostrarCatalogo(); mostrarRanking();
  conferirVersao();
}

// Aba aberta há muito tempo fica com o site antigo: recarrega sozinha, só no catálogo.
async function conferirVersao() {
  try {
    const versao = (t) => t.match(/app\.js\?v=(\d+)/)?.[1];
    const nova = versao(await (await fetch(location.pathname, { cache: "reload" })).text());
    if (nova && nova !== versao(document.querySelector("script[src*='app.js']").src) && !show) location.replace(location.pathname);
  } catch { /* sem internet: segue com a versão aberta */ }
}
// Ao voltar para a janela, também confere: senão a próxima música ainda sairia na versão antiga.
let conferidoEm = Date.now();
function conferirAoVoltar() {
  if (document.hidden || show || $("campo").value || document.querySelector("dialog[open]") || Date.now() - conferidoEm < 60000) return;
  conferidoEm = Date.now();
  conferirVersao();
}
addEventListener("focus", conferirAoVoltar);
document.addEventListener("visibilitychange", conferirAoVoltar);

let apiYoutube;
function carregarYoutube() {
  return apiYoutube ??= new Promise((ok, falha) => {
    if (window.YT?.Player) { ok(window.YT); return; }
    const erro = () => { clearTimeout(limite); apiYoutube = null; falha(new Error("YouTube indisponível")); };
    const limite = setTimeout(erro, 15000);
    window.onYouTubeIframeAPIReady = () => { clearTimeout(limite); ok(window.YT); };
    document.head.append(el("script", { src: "https://www.youtube.com/iframe_api", onerror: erro }));
  });
}

async function ligarMicrofone(s) {
  try {
    const fluxo = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: false, autoGainControl: false } });
    if (show !== s) { fluxo.getTracks().forEach((t) => t.stop()); return; }
    s.mic = fluxo;
    s.ctx = new AudioContext();
    await s.ctx.resume();
    s.analise = new AnalyserNode(s.ctx, { fftSize: 2048 });
    s.ctx.createMediaStreamSource(fluxo).connect(s.analise);
    s.buf = new Float32Array(2048);
    s.pontos = new Pontuador();
  } catch {
    if (show === s) s.semMic = true;
  }
}

async function comecar(ev) {
  ev.preventDefault();
  const s = show;
  if (!s || s.comecou) return;
  s.comecou = true;
  s.nome = $("nome").value.trim() || "Artista misterioso";
  guardado.gravar("nome", $("nome").value.trim());
  if (typeof perguntarFotos === "function") await perguntarFotos(s);
  if (show !== s) return;
  const soLetra = !s.m.local && ($("so-letra").checked || !s.m.videos.length);
  if ($("usar-mic").checked) await ligarMicrofone(s);
  if (show !== s) return;
  guardado.gravar("usarCamera", $("usar-camera").checked);
  // Camera lenta nao segura a musica: depois de 4 s ela continua tentando sozinha.
  if ($("usar-camera").checked) await Promise.race([ligarCamera(s), new Promise((r) => setTimeout(r, 4000))]);
  if (show !== s) return;
  $("preparo").hidden = true; $("controles").hidden = false;
  $("cam-botao").hidden = $("usar-camera").checked;
  $("pausar").textContent = "Pausar";
  $("nivel").style.transform = "";
  $("finalizar").textContent = s.pontos ? "Terminar e ver nota" : "Terminar";
  $("frase").textContent = s.semMic ? "Sem microfone, não vale nota. Permita o microfone ou abra este site no Chrome."
    : s.semCamera ? "Sem acesso à câmera. Sua voz continua valendo nota!"
    : `Agora no palco: ${s.nome}!`;
  s.relogio = setInterval(() => passo(s), 50);
  s.falas = setInterval(() => falar(s), 18000);
  animarLetra(s);
  await (soLetra ? tocarLetra(s) : s.m.local ? tocarArquivo(s) : tocarVideo(s));
}

async function tocarLetra(s) {
  s.soLetra = true;
  $("cena").classList.add("sem-video");
  await s.carga;
  if (show !== s) return;
  $("ajuste").hidden = true;
  if (!s.letra) { $("frase").textContent = "Sem letra e sem vídeo para esta música. Escolha outra no catálogo."; return; }
  s.acumulado = -3; // respiro antes do primeiro verso
  s.inicio = performance.now();
  s.tocando = true;
}

async function tocarVideo(s) {
  let YT;
  try { YT = await carregarYoutube(); } catch { if (show === s) semVideo(s); return; }
  if (show !== s) return;
  s.ajuste = guardado.ler("ajustes3", {})[chaveAjuste(s)] || 0;
  s.video = new YT.Player("player", {
    videoId: s.m.videos[0],
    // Este endereco reconhece a conta conectada; o "nocookie" mostraria anuncio ate para quem e Premium.
    host: "https://www.youtube.com",
    playerVars: { autoplay: 1, rel: 0, playsinline: 1, origin: location.origin },
    events: {
      // O YouTube lembra o volume da ultima vez, mesmo quase zerado: cada musica comeca no maximo.
      onReady: (e) => { if (show === s) { e.target.unMute(); e.target.setVolume(100); e.target.playVideo(); } },
      onStateChange: (e) => {
        if (show !== s) return;
        s.tocando = e.data === 1;
        if (e.data === 1) $("pausar").textContent = "Pausar";
        if (e.data === 2) $("pausar").textContent = "Continuar";
        if (e.data === 0) finalizar();
      },
      onError: () => {
        if (show !== s) return;
        s.tocando = false;
        const proximo = s.m.videos[++s.tentativa];
        if (proximo) { s.ajuste = guardado.ler("ajustes3", {})[proximo] || 0; $("frase").textContent = "Esse vídeo saiu do ar. Trocando pelo reserva..."; s.video.loadVideoById(proximo); }
        else semVideo(s);
      },
    },
  });
}
// Cada vídeo tem a sua abertura: o acerto feito à mão soma com o de sincronia.js e fica guardado por vídeo, neste aparelho.
const chaveAjuste = (s) => s.m.local ? "pasta/" + s.m.local : s.m.videos[s.tentativa];
function acertarLetra(s, ajuste) {
  s.ajuste = ajuste;
  guardado.gravar("ajustes3", { ...guardado.ler("ajustes3", {}), [chaveAjuste(s)]: Math.round(ajuste * 10) / 10 });
}
function semVideo(s) {
  $("frase").textContent = "Vídeo indisponível. Vamos só com a letra!";
  try { s.video?.destroy(); } catch { /* já removido */ }
  s.video = null;
  s.ajuste = 0;
  tocarLetra(s);
}

function tempo(s) {
  if (!s.soLetra) {
    const t = tempoSuave(s, s.video?.getCurrentTime?.() || 0);
    return t + sincronia(s, t) + s.ajuste;
  }
  return s.ajuste + s.acumulado + (s.tocando ? (performance.now() - s.inicio) / 1000 : 0);
}

function passo(s) {
  if (!s.tocando) return;
  const t = tempo(s), l = s.letra;
  if (l?.marcada) {
    let i = -1;
    while (i + 1 < l.versos.length && l.versos[i + 1].em <= t) i++;
    if (i !== s.verso) {
      s.verso = i;
      const ps = $("letra").children;
      $("letra").querySelector(".atual")?.classList.remove("atual");
      if (ps[i]) ps[i].classList.add("atual");
      l.versos.forEach((_, k) => ps[k].classList.toggle("cantado", k < i));
      rolarPara(ps[Math.max(i, 0)]);
    }
  } else if (l && s.soLetra) {
    const cx = $("letra");
    cx.scrollTop = (cx.scrollHeight - cx.clientHeight) * Math.max(0, t / l.duracao);
  }
  if (s.pontos) {
    s.analise.getFloatTimeDomainData(s.buf);
    // Só a letra sem vídeo marca o tempo do cantor; no vídeo, o arranjo pode ser outro.
    const valeVerso = s.soLetra && l?.marcada && s.verso >= 0 && l.versos[s.verso].texto;
    const a = s.pontos.amostra(s.buf, s.ctx.sampleRate, valeVerso ? s.verso : -1);
    if (a.temVoz) s.ultimaVoz = performance.now();
    $("nivel").style.transform = `scaleX(${limitar((a.db + 60) / 50)})`;
  }
  if (s.soLetra && l) {
    const fim = Math.max(l.duracao, l.marcada ? l.versos.at(-1).em + 5 : 0);
    if (t >= fim) finalizar();
  } else if (!s.soLetra && musicaAcabou(s, t)) finalizar();
}
// Segundos desde a última voz ouvida; sem microfone, não há o que esperar.
const calado = (s) => s.pontos ? (performance.now() - (s.ultimaVoz || 0)) / 1000 : Infinity;
// Muitos vídeos seguem com vinheta depois da música: a nota abre assim que o canto acaba.
function musicaAcabou(s, t) {
  const dura = s.video?.getDuration?.() || 0, falta = dura - (s.video?.getCurrentTime?.() || 0);
  if (dura < 60 || falta > 25) return false;
  const ultimo = s.letra?.marcada && s.letra.versos.findLast((v) => v.palavras.length);
  if (ultimo && t < ultimo.em + ultimo.dura + 3) return false;
  const quieto = calado(s);
  // Sem microfone ou sem letra marcada não dá para ter certeza: só corta bem perto do fim.
  if (ultimo && s.pontos && quieto >= 4) return true;
  return falta <= 4 || (falta <= 10 && quieto >= 1.5);
}
function rolarPara(p) {
  if (!p) return;
  const cx = $("letra");
  cx.scrollTo({ top: p.offsetTop - cx.clientHeight * 0.35, behavior: calmo ? "auto" : "smooth" });
}

function falar(s) {
  if (!s.tocando) return;
  const calado = s.pontos && s.pontos.vozRecente < 0.08;
  let f;
  do f = sortear(calado ? FRASES.silencio : FRASES.cantando); while (f === $("frase").textContent);
  $("frase").textContent = f;
}

function pausar() {
  const s = show;
  if (!s) return;
  if (s.soLetra) {
    if (!s.letra) return;
    if (s.tocando) { s.acumulado = tempo(s) - s.ajuste; s.tocando = false; }
    else { s.inicio = performance.now(); s.tocando = true; }
    $("pausar").textContent = s.tocando ? "Pausar" : "Continuar";
  } else if (s.video?.getPlayerState) s.tocando ? s.video.pauseVideo() : s.video.playVideo();
}

/* ---------- Resultado ---------- */
function finalizar() {
  const s = show;
  if (!s) return;
  const { m, nome, pontos } = s;
  const agito = s.empolgacao?.total >= 200 ? s.empolgacao.nota() : null;
  const bonus = Math.round((agito ?? 0) / 10); // dançar só soma, nunca tira ponto
  const cantou = s.soLetra ? tempo(s) > 20 : (s.video?.getCurrentTime?.() || 0) > 20;
  // 20 amostras por segundo: menos de 20 s ouvidos não dá para avaliar.
  const vale = pontos && pontos.total >= 400;
  encerrarShow();
  if (!cantou && !vale) { voltar(); return; }

  const total = guardado.ler("cantadas", 0) + 1;
  guardado.gravar("cantadas", total);
  $("r-quem").textContent = `${nome} cantou ${m.titulo}`;
  $("r-detalhes").replaceChildren();
  let meta;
  const barras = (itens) => $("r-detalhes").append(...itens.map(([n, v]) => {
    const barra = el("i"); barra.style.width = v + "%";
    return el("div", {}, el("dt", { textContent: n }), el("dd", { className: "faixa" }, barra), el("dd", { textContent: v }));
  }));
  if (vale) {
    const r = pontos.resultado();
    r.nota = Math.min(100, r.nota + bonus);
    contarNota(r.nota);
    $("r-frase").textContent = sortear(FRASES.final.find(([min]) => r.nota >= min)[1]);
    barras([["Participação", r.participacao], ["Afinação", r.afinacao], ["Energia", r.energia]]);
    const antes = guardado.ler("ranking", []);
    const recorde = antes.filter((x) => x.titulo === m.titulo).reduce((a, x) => Math.max(a, x.nota), -1);
    guardado.gravar("ranking", [...antes, { nome, titulo: m.titulo, nota: r.nota }].sort((a, b) => b.nota - a.nota).slice(0, 10));
    meta = recorde >= 0 && r.nota > recorde ? `Novo recorde nesta música! O anterior era ${recorde}.`
      : recorde >= 0 && r.nota < recorde ? `O recorde desta música é ${recorde}. Dá para buscar!`
      : !antes.length || r.nota > antes[0].nota ? "Você está em primeiro lugar no ranking!" : "";
    meta = (typeof notaNaTurma === "function" && notaNaTurma(nome, m.titulo, r.nota)) || meta;
  } else {
    $("r-nota").textContent = "";
    $("r-frase").textContent = pontos ? "Cantou pouquinho! Fique pelo menos 20 segundos no palco para ganhar nota." : sortear(FRASES.semNota);
  }
  if (agito !== null) barras([[vale ? `Empolgação (bônus +${bonus})` : "Empolgação", agito]]);
  const falta = 5 - (total % 5);
  $("r-meta").textContent = meta || (falta === 5 ? `${total} músicas cantadas. Que fôlego!`
    : `${falta === 1 ? "Falta 1 música" : `Faltam ${falta} músicas`} para você chegar a ${total + falta} cantadas.`);
  const proxima = sortear(m.local && locais.length > 1 ? locais.filter((x) => x !== m) : paraSortear().filter((x) => x.codigo !== m.codigo)) || m;
  $("r-proxima").textContent = `Próxima: ${proxima.titulo}`;
  $("r-proxima").onclick = () => abrirPalco(proxima);
  $("r-denovo").onclick = () => abrirPalco(m);
  $("resultado").showModal();
}

function contarNota(nota) {
  const alvo = $("r-nota");
  if (calmo) { alvo.textContent = nota; return; }
  const t0 = performance.now(), dura = 1600;
  const id = setInterval(() => {
    const p = Math.min(1, (performance.now() - t0) / dura);
    alvo.textContent = Math.round(nota * (1 - (1 - p) ** 3));
    if (p === 1) { clearInterval(id); fanfarra(nota); }
  }, 40);
}
function fanfarra(nota) {
  try {
    const c = new AudioContext();
    const notas = nota >= 75 ? [523, 659, 784, 1047] : nota >= 40 ? [523, 659, 784] : [440, 523];
    notas.forEach((f, i) => {
      const o = new OscillatorNode(c, { frequency: f, type: "triangle" }), g = new GainNode(c, { gain: 0 });
      const t = c.currentTime + i * 0.13;
      g.gain.setValueAtTime(0.2, t); g.gain.exponentialRampToValueAtTime(0.001, t + (i === notas.length - 1 ? 0.9 : 0.25));
      o.connect(g).connect(c.destination); o.start(t); o.stop(t + 1);
    });
    setTimeout(() => c.close(), 2500);
  } catch { /* sem som */ }
}

/* ---------- Busca e cadastro ---------- */
// A busca fica fixa no topo: se a lista não está à vista, a página vai até ela.
function mostrarResultado() {
  const y = $("lista").getBoundingClientRect().top;
  if (y < $("busca").getBoundingClientRect().bottom || y > innerHeight * 0.6) $("lista").scrollIntoView({ block: "start" });
}
async function buscar(ev) {
  ev.preventDefault();
  const texto = $("campo").value.trim();
  estilo = "Todos";
  const achadas = mostrarCatalogo();
  if (!texto) return;
  const porCodigo = todas().find((m) => String(m.codigo) === texto);
  if (porCodigo) return abrirPalco(porCodigo);
  if (achadas.length) mostrarResultado();
  $("extra").hidden = false;
  $("lista-extra").replaceChildren();
  $("extra-aviso").textContent = "Procurando letras...";
  try {
    const r = await buscarLrclib({ q: texto });
    if ($("campo").value.trim() !== texto) return;
    const vistos = new Set();
    const musicas = r.filter((x) => {
      const k = normal(x.trackName + "|" + x.artistName);
      // Se a música já está no catálogo com vídeo, não oferece a cópia sem som.
      const jaTem = todas().some((m) => m.videos.length && normal(x.trackName).includes(normal(m.titulo))
        && normal(x.artistName + " " + x.trackName).includes(normal(m.artista.split(" & ")[0])));
      if (jaTem || vistos.has(k) || x.instrumental || !(x.syncedLyrics || x.plainLyrics)) return false;
      return vistos.add(k);
    }).slice(0, 12).map((x) => ({ titulo: x.trackName, artista: x.artistName, estilo: "Letra", videos: [], letra: converterLetra(x) }));
    $("extra-aviso").replaceChildren(musicas.length ? "Estas vêm só com a letra, sem som. Para ter vídeo, você pode "
      : achadas.length ? "Use a música do catálogo, aí em cima: ela tem som. Para outra versão, você pode " : "Nenhuma letra encontrada. Você pode ",
      el("a", { href: "https://www.youtube.com/results?search_query=" + encodeURIComponent("karaoke " + texto), target: "_blank", rel: "noopener", textContent: "procurar o karaokê no YouTube", style: "color:var(--luz)" }),
      " e colar o link em Adicionar música.",
      ...(!musicas.length && !achadas.length && paresDe(texto).length > 1 ? [" Se isso é um trecho da letra, ",
        el("a", { href: "https://www.google.com/search?q=" + encodeURIComponent(`letra da música "${texto}"`), target: "_blank", rel: "noopener", textContent: "descubra o nome da música no Google", style: "color:var(--luz)" }),
        " e busque aqui pelo nome."] : []));
    $("lista-extra").replaceChildren(...musicas.map(itemMusica));
  } catch {
    $("extra-aviso").textContent = "A base de letras não respondeu. Tente de novo em instantes.";
  }
}

function idYoutube(link) {
  return link.match(/(?:youtu\.be\/|[?&]v=|\/(?:embed|shorts|live)\/)([\w-]{11})(?![\w-])/)?.[1] || null;
}
// Coloca vídeo em uma música que veio só com a letra e já abre com som.
function usarVideo(ev) {
  ev.preventDefault();
  if (!show) return;
  const id = idYoutube($("som-link").value.trim());
  if (!id) { $("som-aviso").textContent = "Esse link não parece ser de um vídeo do YouTube."; return; }
  const m = show.m;
  let salva = minhas.find((x) => x === m);
  if (salva) salva.videos = [id];
  else {
    salva = { codigo: Math.max(9000, ...minhas.map((x) => x.codigo)) + 1, titulo: m.titulo, artista: m.artista, estilo: "Minhas músicas", videos: [id] };
    minhas.push(salva);
  }
  guardado.gravar("minhas", minhas);
  abrirPalco(salva);
}

function adicionar(ev) {
  ev.preventDefault();
  const f = ev.target, link = f.elements.link.value.trim(), id = idYoutube(link);
  if (link && !id) { $("add-aviso").textContent = "Esse link não parece ser de um vídeo do YouTube."; return; }
  const codigo = Math.max(9000, ...minhas.map((m) => m.codigo)) + 1;
  minhas.push({ codigo, titulo: f.elements.titulo.value.trim(), artista: f.elements.artista.value.trim(), estilo: "Minhas músicas", videos: id ? [id] : [] });
  guardado.gravar("minhas", minhas);
  f.reset();
  $("campo").value = ""; estilo = "Todos";
  mostrarCatalogo();
  $("add-aviso").textContent = `Adicionada neste aparelho com o código ${codigo}.`;
}

$("campo").addEventListener("input", () => { $("extra").hidden = true; mostrarCatalogo(); mostrarResultado(); });
$("busca").addEventListener("submit", buscar);
$("adicionar").addEventListener("submit", adicionar);
$("sem-som").addEventListener("submit", usarVideo);
$("sortear").onclick = () => abrirPalco(sortear(paraSortear()));
$("comecar").addEventListener("submit", comecar);
$("sair").onclick = voltar;
$("ver-letra").onclick = () => mostrarLetra(!$("cena").classList.contains("com-letra"));
$("pausar").onclick = pausar;
$("finalizar").onclick = finalizar;
$("so-letra").onchange = (e) => $("cena").classList.toggle("sem-video", e.target.checked);
$("ajuste").onclick = (e) => { if (show && e.target.dataset.ajuste) acertarLetra(show, show.ajuste + +e.target.dataset.ajuste); };
// Clicar no verso que está sendo cantado traz a letra para ele.
$("letra").addEventListener("click", (e) => {
  const s = show, i = [...$("letra").children].indexOf(e.target.closest("p"));
  const v = s?.letra?.marcada && s.tocando && !s.soLetra && s.letra.versos[i];
  if (!v) return;
  acertarLetra(s, s.ajuste + v.em + 0.3 - tempo(s)); // 0,3 s é o atraso de quem clica
  $("frase").textContent = "Letra acertada!";
});
$("r-catalogo").onclick = () => $("resultado").close();
$("resultado").addEventListener("close", () => { if (!show) voltar(); });

if (new URLSearchParams(location.search).get("camera") === "1") guardado.gravar("usarCamera", true);
$("usar-camera").checked = guardado.ler("usarCamera", true);
mostrarCatalogo();
mostrarRanking();
