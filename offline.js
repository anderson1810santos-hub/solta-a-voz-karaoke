"use strict";
/* ---------- Músicas de uma pasta do computador: tocam sem internet ---------- */
// Os arquivos são lidos no próprio aparelho; nada é enviado para a internet.
const TOCA = /\.(mp3|m4a|wav|ogg|opus|mp4|webm)$/i;
const SEM_REDE = "Sem internet";

// A pasta escolhida fica lembrada no IndexedDB (o localStorage não guarda pastas).
function bancoDaPasta(modo, acao) {
  return new Promise((ok, falha) => {
    const p = indexedDB.open("karaoke", 1);
    p.onupgradeneeded = () => p.result.createObjectStore("pasta");
    p.onerror = () => falha(p.error);
    p.onsuccess = () => {
      const t = p.result.transaction("pasta", modo), r = acao(t.objectStore("pasta"));
      t.oncomplete = () => { p.result.close(); ok(r.result); };
      t.onerror = () => falha(t.error);
    };
  });
}

// "01 - Artista - Música.mp3" vira artista e título; sem artista no nome, vale o nome da pasta.
function nomeDaMusica(arquivo, pasta) {
  const limpo = (t) => t.replace(/^[\s.,]*\d{1,3}\s*[-.,)]?\s+/, "").replace(/\s*\((sem voz|ao vivo)\)\s*$/i, "").trim();
  const partes = limpo(arquivo.replace(/\.[^.]+$/, "")).split(/\s+-\s+/);
  return partes.length > 1 ? { artista: partes[0], titulo: partes.slice(1).join(" - ") }
    : { artista: limpo(pasta).split(/\s+-\s+/)[0] || "Minha pasta", titulo: partes[0] };
}

async function listarPasta(dir, caminho = "", nivel = 0) {
  const achados = [];
  for await (const item of dir.values()) {
    if (item.kind === "file") achados.push({ nome: item.name, pasta: dir.name, caminho: caminho + item.name, abrir: () => item.getFile() });
    else if (nivel < 4) achados.push(...await listarPasta(item, caminho + item.name + "/", nivel + 1));
  }
  return achados;
}

function montarLocais(arquivos) {
  const base = (c) => c.replace(/\.[^.]+$/, "").toLowerCase();
  const letras = new Map(arquivos.filter((a) => /\.lrc$/i.test(a.nome)).map((a) => [base(a.caminho), a.abrir]));
  const palavras = new Map(arquivos.filter((a) => /\.palavras\.json$/i.test(a.nome)).map((a) => [a.caminho.replace(/\.palavras\.json$/i, "").toLowerCase(), a.abrir]));
  locais = arquivos.filter((a) => TOCA.test(a.nome))
    .map((a) => ({ ...nomeDaMusica(a.nome, a.pasta), estilo: SEM_REDE, videos: [], local: a.caminho,
      temImagem: /\.(mp4|webm)$/i.test(a.nome), abrir: a.abrir, abrirLetra: letras.get(base(a.caminho)), abrirPalavras: palavras.get(base(a.caminho)) }))
    .sort((a, b) => a.titulo.localeCompare(b.titulo, "pt-BR"));
  locais.forEach((m, i) => { m.codigo = 20001 + i; });
  const comLetra = locais.filter((m) => m.abrirLetra).length;
  $("pasta-aviso").textContent = locais.length
    ? `${locais.length} ${locais.length === 1 ? "música pronta" : "músicas prontas"} para cantar, ${comLetra} com letra guardada.`
    : "Não achei música nessa pasta. Escolha a pasta onde estão os arquivos de áudio ou vídeo.";
  $("pasta-abrir").textContent = "Trocar de pasta";
  if (locais.length) { estilo = SEM_REDE; $("campo").value = ""; }
  if (!show) mostrarCatalogo();
  // Lê as letras guardadas, para a busca por trecho achar também estas músicas.
  const destas = locais;
  Promise.all(destas.filter((m) => m.abrirLetra).map(async (m) => {
    const texto = await (await m.abrirLetra()).text();
    paresDaLetra.set(m, new Set(paresDe(texto.replace(/\[[^\]]*\]/g, " "))));
  })).catch(() => {}).then(() => { if (!show && destas === locais && $("campo").value) mostrarCatalogo(); });
}

let pastaSalva = null;
async function usarPasta(dir) {
  pastaSalva = null;
  $("pasta-aviso").textContent = "Lendo a pasta...";
  montarLocais(await listarPasta(dir));
}
async function escolherPasta() {
  try {
    if (pastaSalva) {
      if (await pastaSalva.requestPermission({ mode: "read" }) === "granted") await usarPasta(pastaSalva);
      return;
    }
    if (!window.showDirectoryPicker) { $("pasta-campo").click(); return; }
    const dir = await showDirectoryPicker({ id: "karaoke", mode: "read" });
    await usarPasta(dir);
    await bancoDaPasta("readwrite", (t) => t.put(dir, "dir")).catch(() => {});
  } catch (e) {
    if (e.name === "AbortError") return; // desistiu de escolher
    pastaSalva = null;
    $("pasta-abrir").textContent = "Escolher a pasta";
    $("pasta-aviso").textContent = "Não consegui ler essa pasta. Escolha de novo.";
  }
}
async function lembrarPasta() {
  const dir = await bancoDaPasta("readonly", (t) => t.get("dir")).catch(() => null);
  if (!dir?.queryPermission) return;
  if (await dir.queryPermission({ mode: "read" }) === "granted") { await usarPasta(dir).catch(() => {}); return; }
  // O navegador pede um clique por sessão para liberar a pasta de novo.
  pastaSalva = dir;
  $("pasta-abrir").textContent = "Abrir minhas músicas";
  $("pasta-aviso").textContent = `Pasta lembrada: ${dir.name}`;
}

function duracaoDoArquivo(arquivo) {
  return new Promise((ok) => {
    const url = URL.createObjectURL(arquivo), a = new Audio();
    const fim = (d) => { URL.revokeObjectURL(url); ok(d); };
    a.onloadedmetadata = () => fim(a.duration); a.onerror = () => fim(0);
    a.src = url;
  });
}

// Primeiro a letra guardada ao lado do arquivo; com internet, procura a da mesma gravação.
async function letraLocal(m) {
  if (m.abrirPalavras) try { // hora de cada palavra, medida na voz da gravação
    const { versos } = JSON.parse(await (await m.abrirPalavras()).text());
    return { versos: versos.map(([em, texto, marcas]) => ({ em, texto, ...(marcas && { marcas }) })), duracao: 0, marcada: true };
  } catch { /* arquivo com defeito: usa a letra comum */ }
  if (m.abrirLetra) {
    const texto = await (await m.abrirLetra()).text();
    return converterLetra({ syncedLyrics: texto, plainLyrics: texto });
  }
  if (!navigator.onLine) return null;
  const dura = await duracaoDoArquivo(await m.abrir());
  const r = (await buscarLrclib({ q: `${m.titulo} ${m.artista}` }))
    .filter((x) => x.syncedLyrics && normal(x.trackName).includes(normal(m.titulo.replace(/\(.*?\)/g, ""))));
  r.sort((a, b) => Math.abs(a.duration - dura) - Math.abs(b.duration - dura));
  return r[0] && Math.abs(r[0].duration - dura) < 8 ? converterLetra(r[0]) : null;
}

// Mesmos comandos do player do YouTube, para o resto do palco não precisar saber a diferença.
async function tocarArquivo(s) {
  const falhou = () => { if (show === s) { s.tocando = false; $("frase").textContent = "Não consegui abrir esse arquivo. Escolha outra música."; } };
  let arquivo;
  try { arquivo = await s.m.abrir(); } catch { falhou(); return; }
  if (show !== s) return;
  s.ajuste = guardado.ler("ajustes3", {})[chaveAjuste(s)] || 0;
  const url = URL.createObjectURL(arquivo);
  const a = el(s.m.temImagem ? "video" : "audio", { src: url, playsInline: true });
  $("tela").replaceChildren(a);
  s.video = {
    getCurrentTime: () => a.currentTime, getDuration: () => a.duration || 0, getPlayerState: () => (a.paused ? 2 : 1),
    playVideo: () => a.play().catch(() => {}), pauseVideo: () => a.pause(), seekTo: (t) => { a.currentTime = t; }, mute: () => { a.muted = true; },
    destroy() { a.onerror = a.onended = a.onpause = null; a.pause(); a.removeAttribute("src"); URL.revokeObjectURL(url); a.remove(); },
  };
  a.onplaying = () => { if (show === s) { s.tocando = true; $("pausar").textContent = "Pausar"; } };
  a.onpause = () => { if (show === s) { s.tocando = false; $("pausar").textContent = "Continuar"; } };
  a.onwaiting = () => { s.tocando = false; };
  a.onended = () => { if (show === s) finalizar(); };
  a.onerror = falhou;
  a.play().catch((e) => { if (e.name === "NotAllowedError" && show === s) { $("pausar").textContent = "Continuar"; $("frase").textContent = "Toque em Continuar para a música começar."; } });
}

$("pasta-abrir").onclick = escolherPasta;
// O botão do topo abre a pasta (se ainda não abriu) e leva até as músicas dela.
$("sem-internet").onclick = async () => {
  if (!locais.length) await escolherPasta();
  if (locais.length) { estilo = SEM_REDE; $("campo").value = ""; mostrarCatalogo(); }
  const alvo = locais.length ? "t-catalogo" : $("pasta-aviso").textContent ? "t-pasta" : "";
  if (alvo) $(alvo).scrollIntoView({ block: "start" });
};
// Navegador sem o seletor de pasta: o campo comum funciona, só não fica lembrado.
$("pasta-campo").onchange = (e) => montarLocais([...e.target.files].map((f) => ({
  nome: f.name, caminho: f.webkitRelativePath || f.name, pasta: (f.webkitRelativePath || "").split("/").at(-2) || "", abrir: async () => f })));
lembrarPasta();

// Guarda o próprio site neste aparelho, para ele abrir mesmo sem internet.
navigator.serviceWorker?.register("sw.js").catch(() => {});
