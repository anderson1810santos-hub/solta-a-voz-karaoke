"use strict";
/* ---------- Fundo: foto do artista e cor da música ---------- */
const fotos = new Map();
// O artigo destes não tem foto livre; usamos a de um integrante.
const ARTIGO = { "Legião Urbana": "Dado Villa-Lobos", "João Mineiro & Marciano": "João Mineiro" };

// Foto do artigo do artista na Wikipédia, só se for de uso livre (Wikimedia Commons).
function fotoDoArtista(artista) {
  if (!fotos.has(artista)) {
    fotos.set(artista, (async () => {
      const r = await fetch("https://pt.wikipedia.org/w/api.php?" + new URLSearchParams({
        action: "query", format: "json", origin: "*", redirects: 1, titles: ARTIGO[artista] || artista,
        prop: "pageimages", piprop: "thumbnail|name", pithumbsize: 960,
      }), { signal: AbortSignal.timeout(15000) });
      if (!r.ok) throw new Error("Wikipédia " + r.status);
      const p = Object.values((await r.json()).query?.pages || {})[0];
      if (!p?.thumbnail?.source.includes("/wikipedia/commons/")) return null;
      return { url: p.thumbnail.source, credito: "https://commons.wikimedia.org/wiki/File:" + encodeURIComponent(p.pageimage) };
    })().catch(() => { fotos.delete(artista); return null; }));
  }
  return fotos.get(artista);
}

function abrirImagem(url) {
  return new Promise((ok, falha) => {
    const i = new Image();
    i.crossOrigin = "anonymous";
    i.onload = () => ok(i); i.onerror = falha;
    i.src = url;
  });
}

// Matiz mais presente na foto; tons de pele pesam menos. null para foto em preto e branco.
function matizDaFoto(img) {
  const c = document.createElement("canvas");
  c.width = c.height = 48;
  const g = c.getContext("2d", { willReadFrequently: true });
  g.drawImage(img, 0, 0, 48, 48);
  const d = g.getImageData(0, 0, 48, 48).data, faixas = new Float32Array(24);
  for (let i = 0; i < d.length; i += 4) {
    const r = d[i], v = d[i + 1], b = d[i + 2];
    const max = Math.max(r, v, b), dif = max - Math.min(r, v, b);
    if (dif < 30 || max < 40) continue;
    let h = max === r ? ((v - b) / dif) % 6 : max === v ? (b - r) / dif + 2 : (r - v) / dif + 4;
    h = (h * 60 + 360) % 360;
    faixas[Math.floor(h / 15) % 24] += (dif / max) * (h < 45 || h > 345 ? 0.25 : 1);
  }
  const maior = Math.max(...faixas);
  return maior > 25 ? faixas.indexOf(maior) * 15 + 7 : null;
}

const numeroDoTexto = (t) => [...t].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);

function pintar(h) {
  const s = document.documentElement.style;
  if (h === null) { for (const v of ["--noite", "--mesa", "--linha", "--fosco"]) s.removeProperty(v); return; }
  h = 225 + h / 3; // cada música tem seu tom, sempre entre o azul e o rosa do app
  s.setProperty("--noite", `hsl(${h} 48% 11%)`);
  s.setProperty("--mesa", `hsl(${h} 42% 18%)`);
  s.setProperty("--linha", `hsl(${h} 32% 36%)`);
  s.setProperty("--fosco", `hsl(${h} 22% 78%)`);
}

let cenario = 0;
async function montarCenario(m) {
  const vez = ++cenario;
  const n = numeroDoTexto(m.titulo);
  pintar(n % 360); // cor própria da música enquanto a foto não chega, ou se não houver
  $("fundo").classList.remove("pronto");
  $("credito").hidden = true;
  const foto = await fotoDoArtista(m.artista);
  if (!foto || vez !== cenario) return;
  try {
    const img = await abrirImagem(foto.url);
    if (vez !== cenario) return;
    const h = matizDaFoto(img);
    // Duas músicas do mesmo artista ficam com tons vizinhos, não iguais.
    if (h !== null) pintar((h + (n % 41) - 20 + 360) % 360);
    $("fundo").style.backgroundImage = `url("${foto.url}")`;
    $("fundo").classList.add("pronto");
    $("credito").href = foto.credito;
    $("credito").hidden = false;
  } catch { /* sem foto, fica a cor */ }
}
function desmontarCenario() {
  cenario++;
  pintar(null);
  $("fundo").classList.remove("pronto");
  $("credito").hidden = true;
}

/* ---------- Compartilhar ---------- */
const SITE = location.origin + location.pathname;

function carregarQr() {
  return window.qrcode ? Promise.resolve() : new Promise((ok, falha) => {
    document.head.append(el("script", {
      src: "https://cdnjs.cloudflare.com/ajax/libs/qrcode-generator/1.4.4/qrcode.min.js",
      integrity: "sha384-mZT2gIty7ZDdOGkxfP6joZcYdMW1Jvj9dRlfpTmaJAKKXTqzygtB22k7FLe+KZC1",
      crossOrigin: "anonymous", onload: ok, onerror: falha,
    }));
  });
}

let musicaDoConvite = null, turmaDoConvite = null;
function compartilhar(m, daTurma = null) {
  turmaDoConvite = daTurma;
  // Só as músicas do catálogo existem no aparelho de quem recebe o link.
  musicaDoConvite = m && CATALOGO.includes(m) ? m : null;
  mostrarConvite();
  listarConvites();
  $("convite").showModal();
}
// Com código, o link é pessoal: dá para saber que foi aberto (visitas.js).
async function mostrarConvite(codigo) {
  const m = musicaDoConvite, partes = new URLSearchParams();
  if (m) partes.set("musica", m.codigo);
  if (codigo) partes.set("c", codigo);
  const link = SITE + (partes.size ? "?" + partes : "") + (turmaDoConvite ? "#turma=" + turmaDoConvite.codigo : "");
  const texto = m ? `Quero ver você cantar ${m.titulo} no karaokê Solta a Voz!` : turmaDoConvite ? `Entre na ${turmaDoConvite.nome} do karaokê Solta a Voz: ranking e mural de fotos em comum!` : "Vem cantar no karaokê Solta a Voz!";
  $("s-titulo").textContent = turmaDoConvite ? `Convide para a ${turmaDoConvite.nome}` : m ? `Convide para cantar ${m.titulo}` : "Chame a turma para cantar";
  $("s-link").value = link;
  $("s-zap").href = "https://wa.me/?text=" + encodeURIComponent(texto + " " + link);
  $("s-aviso").textContent = "";
  $("s-qr").hidden = $("s-qr-copiar").hidden = true;
  try {
    await carregarQr();
    if ($("s-link").value !== link) return; // já trocaram de convite
    const q = window.qrcode(0, "M");
    q.addData(link); q.make();
    $("s-qr").src = q.createDataURL(8, 16);
    $("s-qr").hidden = $("s-qr-copiar").hidden = false;
  } catch { /* o link continua funcionando sem o QR */ }
}

$("compartilhar").onclick = () => compartilhar(null);
$("p-compartilhar").onclick = () => compartilhar(show?.m);
$("s-fechar").onclick = () => $("convite").close();
$("s-copiar").onclick = async () => {
  try { await navigator.clipboard.writeText($("s-link").value); $("s-aviso").textContent = "Link copiado!"; }
  catch { $("s-link").select(); $("s-aviso").textContent = "Link selecionado. Copie com Ctrl+C."; }
};

// O WhatsApp não aceita imagem pelo link; copiada, a pessoa cola na conversa.
$("s-qr-copiar").onclick = async () => {
  const i = $("s-qr"), c = el("canvas", { width: i.naturalWidth, height: i.naturalHeight });
  c.getContext("2d").drawImage(i, 0, 0);
  try {
    await navigator.clipboard.write([new ClipboardItem({ "image/png": new Promise((ok) => c.toBlob(ok, "image/png")) })]);
    $("s-aviso").textContent = "QR Code copiado! Cole na conversa.";
  } catch { $("s-aviso").textContent = "Não deu para copiar. Segure ou clique com o botão direito no QR Code para salvar."; }
};

// Link direto para uma música: ?musica=1001
const pedida = CATALOGO.find((m) => String(m.codigo) === new URLSearchParams(location.search).get("musica"));
if (pedida) abrirPalco(pedida);
