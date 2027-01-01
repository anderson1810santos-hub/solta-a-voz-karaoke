"use strict";
/* ---------- Mural: fotos tiradas enquanto a pessoa canta viram o fundo ---------- */
// As fotos ficam só neste aparelho (IndexedDB). Nada é enviado para a internet.
const MAX_FOTOS = 40;
const LEGENDAS = [
  "Cantor profissional", "Mandou mal", "Tem que melhorar", "Nasceu pro palco", "O chuveiro aprovou", "Os vizinhos ouviram",
  "Voz de milhões", "Desafinou com estilo", "Já pode gravar o DVD", "Astro do churrasco", "Cachê: um refrigerante", "Rouba a cena!",
  "Sofrência nível máximo", "Esqueceu a letra", "Rei do refrão", "Pediu bis sozinho", "Aula de carisma", "Dança melhor que canta",
  "Canta melhor que dança", "Autógrafos na saída", "O microfone pediu férias", "Show lotado (de família)", "Ídolo da galera", "Talento em construção",
];
let mural = []; // [{ id, url }]
let sacola = [], frases = []; // o que falta sortear nesta rodada

function bancoDeFotos(modo, acao) {
  return new Promise((ok, falha) => {
    const p = indexedDB.open("karaoke-fotos", 1);
    p.onupgradeneeded = () => p.result.createObjectStore("fotos", { autoIncrement: true });
    p.onerror = () => falha(p.error);
    p.onsuccess = () => {
      const t = p.result.transaction("fotos", modo), r = acao(t.objectStore("fotos"));
      t.oncomplete = () => { p.result.close(); ok(r?.result); };
      t.onerror = t.onabort = () => { p.result.close(); falha(t.error); };
    };
  });
}

// Sorteia sem repetir até todas aparecerem.
function embaralhar(lista) {
  const l = [...lista];
  for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; }
  return l;
}
function proximaFoto() {
  if (!sacola.length) sacola = embaralhar(mural);
  return sacola.pop();
}
function proximaFrase() {
  if (!frases.length) frases = embaralhar(LEGENDAS);
  return frases.pop();
}
function porNoQuadro(q, foto) {
  if (!foto || q.dataset.foto === String(foto.id)) return;
  q.dataset.foto = foto.id;
  const img = el("img", { src: foto.url, alt: "" });
  const nova = el("figure", { className: "cartao" }, img, el("figcaption", { textContent: proximaFrase() }));
  nova.style.rotate = `${(Math.random() * 10 - 5).toFixed(1)}deg`;
  img.decode().catch(() => {}).then(() => {
    const velhas = [...q.children];
    q.append(nova);
    requestAnimationFrame(() => nova.classList.add("vista"));
    setTimeout(() => velhas.forEach((v) => v.remove()), 1000);
  });
}
function montarMural() {
  document.body.classList.toggle("com-mural", mural.length > 0);
  $("fotos-area").hidden = !mural.length;
  $("fotos-aviso").textContent = mural.length === 1 ? "1 foto guardada só neste aparelho." : `${mural.length} fotos guardadas só neste aparelho.`;
  // Poucas fotos: quadros maiores, para não repetir demais.
  const colunas = Math.min(mural.length < 3 ? 2 : mural.length < 9 ? 3 : 4, innerWidth < 700 ? 2 : 4);
  const altura = innerWidth / colunas * 0.86 + 14; // foto, moldura e frase
  const linhas = Math.ceil(innerHeight / altura);
  $("mural").style.gridAutoRows = altura + "px";
  const total = mural.length ? colunas * linhas : 0;
  $("mural").style.gridTemplateColumns = `repeat(${colunas}, 1fr)`;
  while ($("mural").children.length > total) $("mural").lastChild.remove();
  while ($("mural").children.length < total) {
    const q = el("div");
    $("mural").append(q);
    porNoQuadro(q, proximaFoto());
  }
}

async function guardarFoto(blob) {
  const id = await bancoDeFotos("readwrite", (t) => t.add(blob));
  const foto = { id, url: URL.createObjectURL(blob) };
  mural.push(foto);
  while (mural.length > MAX_FOTOS) {
    const velha = mural.shift();
    sacola = sacola.filter((f) => f !== velha);
    await bancoDeFotos("readwrite", (t) => t.delete(velha.id));
    for (const q of $("mural").children) if (q.dataset.foto === String(velha.id)) porNoQuadro(q, proximaFoto());
    setTimeout(() => URL.revokeObjectURL(velha.url), 2000);
  }
  montarMural();
  // A foto nova entra logo em um quadro qualquer.
  porNoQuadro(sortear([...$("mural").children]), foto);
}

function fotografar(s) {
  const v = $("espelho"), luz = s.empolgacao?.antes;
  if (v.readyState < 2 || !luz) { avisoFoto("A câmera ainda não mandou imagem para a foto."); return false; }
  if (luz.reduce((a, b) => a + b, 0) / luz.length < 10) { avisoFoto("Está escuro demais para a foto. Acenda uma luz."); return false; }
  const c = el("canvas", { width: 640, height: 480 }), g = c.getContext("2d");
  const k = Math.max(640 / v.videoWidth, 480 / v.videoHeight), w = v.videoWidth * k, h = v.videoHeight * k;
  g.translate(640, 0); g.scale(-1, 1); // espelhada, como a pessoa se vê
  g.drawImage(v, (640 - w) / 2, (480 - h) / 2, w, h);
  c.toBlob((b) => {
    if (!b || !$("usar-fotos").checked) return;
    guardarFoto(b).then(() => avisoFoto(`Foto tirada! Já são ${mural.length} no fundo.`), (e) => avisoFoto(`Não consegui guardar a foto. (Erro: ${e?.name || "desconhecido"})`));
  }, "image/jpeg", 0.8);
  return true;
}
const avisoFoto = (t) => { $("foto-aviso").textContent = t; };

// Uma foto a cada 10 a 18 segundos de música, só com a câmera ligada e a opção marcada.
let esperaFoto = 5;
setInterval(() => {
  if (!show?.camera) { esperaFoto = 5; return; } // cada música ganha a primeira foto logo no começo
  if (!$("usar-fotos").checked) { avisoFoto("Fotos para o fundo: desligadas."); return; }
  if (!show.tocando || --esperaFoto > 0) return;
  esperaFoto = fotografar(show) ? 10 + Math.floor(Math.random() * 9) : 3;
}, 1000);
// O mural vai trocando um quadro por vez, em lugar e ordem aleatórios.
setInterval(() => { if (mural.length > 1 && !document.hidden) porNoQuadro(sortear([...$("mural").children]), proximaFoto()); }, 3000);

$("usar-fotos").checked = guardado.ler("usarFotos", true);
$("usar-fotos").onchange = (e) => guardado.gravar("usarFotos", e.target.checked);
$("fotos-apagar").onclick = async () => {
  if (!confirm("Apagar todas as fotos do mural neste aparelho? Não dá para desfazer.")) return;
  try { await bancoDeFotos("readwrite", (t) => t.clear()); } catch { $("fotos-aviso").textContent = "Não consegui apagar. Tente de novo."; return; }
  mural.forEach((f) => URL.revokeObjectURL(f.url));
  mural = []; sacola = [];
  montarMural();
};
addEventListener("resize", montarMural);

(async () => {
  const [ids, blobs] = await Promise.all([bancoDeFotos("readonly", (t) => t.getAllKeys()), bancoDeFotos("readonly", (t) => t.getAll())]);
  mural = [...blobs.map((b, i) => ({ id: ids[i], url: URL.createObjectURL(b) })), ...mural];
  montarMural();
})().catch(() => { /* navegação privada: sem mural guardado */ });
