"use strict";
/* ---------- Mural: fotos tiradas enquanto a pessoa canta viram o fundo ---------- */
// As fotos ficam neste aparelho (IndexedDB). Só vão para a turma (turma.js) as de quem entrou em uma e disse que sim.
const MAX_FOTOS = 40;
const LEGENDAS = [
  "Cantor profissional", "Mandou mal", "Tem que melhorar", "Nasceu pro palco", "O chuveiro aprovou", "Os vizinhos ouviram",
  "Voz de milhões", "Desafinou com estilo", "Já pode gravar o DVD", "Astro do churrasco", "Cachê: um refrigerante", "Rouba a cena!",
  "Sofrência nível máximo", "Esqueceu a letra", "Rei do refrão", "Pediu bis sozinho", "Aula de carisma", "Dança melhor que canta",
  "Canta melhor que dança", "Autógrafos na saída", "O microfone pediu férias", "Show lotado (de família)", "Ídolo da galera", "Talento em construção",
];
let mural = []; // [{ id, url }]
// O que aparece na tela: as daqui mais as da turma ({ nome, frase }). Com turma, as daqui não passam da metade.
function galeria() {
  const outras = typeof fotosDosOutros === "function" ? fotosDosOutros() : [];
  return outras.length ? [...mural.slice(-Math.max(6 - outras.length, outras.length)), ...outras] : mural;
}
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
  if (!sacola.length) sacola = embaralhar(galeria());
  return sacola.pop();
}
function proximaFrase() {
  if (!frases.length) frases = embaralhar(LEGENDAS);
  return frases.pop();
}
// Tela larga: cards empilhados nas duas laterais. Tela estreita: uma linha acima do catálogo.
const telaLarga = matchMedia("(min-width: 1240px)");
let quadros = []; // lugares dos cards, na ordem em que foram criados
const naFaixa = () => quadros.map((q) => q.dataset.foto);
function medirLugares() {
  const larg = document.documentElement.clientWidth, raiz = document.documentElement.style;
  const topo = document.querySelector("#inicio .topo").offsetHeight; // fixo no computador; no celular só a busca fica fixa
  if (topo || $("busca").offsetHeight) raiz.setProperty("--topo", (topo || $("busca").offsetHeight) + "px");
  if (!telaLarga.matches) return { onde: [$("faixa")], cabem: Math.max(2, Math.floor((larg - 20) / ((larg < 700 ? 150 : 212) + 20))) };
  // A lateral cresce com a tela; o tamanho do card sai dela e vai para o style.css.
  // Diminui um pouco o card, se precisar, para caberem três de cada lado abaixo do topo.
  const lado = Math.min(340, Math.max(230, (larg - 1180) / 2)), livre = innerHeight - (parseFloat(raiz.getPropertyValue("--topo")) || 0) - 14;
  const card = Math.min(lado - 44, Math.max(168, (livre / 3 - 18 - 53) / 0.75 + 16)), alto = (card - 16) * 0.75 + 53;
  raiz.setProperty("--lado", lado + "px"); raiz.setProperty("--card", card + "px"); raiz.setProperty("--card-alto", alto + "px");
  return { onde: [$("lado-esq"), $("lado-dir")], cabem: 2 * Math.max(1, Math.floor(livre / (alto + 18) + 0.01)) };
}
// Troca a foto de um lugar da faixa com uma passagem suave. Nunca mostra a mesma foto duas vezes ao mesmo tempo.
function porNoQuadro(q, foto) {
  if (!q || !foto || naFaixa().includes(String(foto.id))) return;
  q.dataset.foto = foto.id;
  const img = el("img", { src: foto.url, alt: "" });
  const nova = el("figure", { className: "cartao" }, img, el("figcaption", {}, ...(foto.nome ? [el("small", { textContent: foto.nome })] : []), el("span", { textContent: foto.frase || proximaFrase() })));
  img.decode().catch(() => {}).then(() => {
    const velhas = [...q.children];
    q.append(nova);
    requestAnimationFrame(() => nova.classList.add("vista"));
    setTimeout(() => velhas.forEach((v) => v.remove()), 1000);
  });
}
// Fundo: uma foto por vez, desfocada, só para dar clima sem atrapalhar a leitura.
function trocarFundo(foto) {
  if (!foto) { $("mural").replaceChildren(); return; }
  if ($("mural").dataset.foto === String(foto.id) && $("mural").children.length) return;
  $("mural").dataset.foto = foto.id;
  const nova = el("img", { src: foto.url, alt: "" });
  nova.decode().catch(() => {}).then(() => {
    const velhas = [...$("mural").children];
    $("mural").append(nova);
    requestAnimationFrame(() => nova.classList.add("vista"));
    setTimeout(() => velhas.forEach((v) => v.remove()), 2200);
  });
}
function montarMural() {
  const todasFotos = galeria();
  document.body.classList.toggle("com-mural", todasFotos.length > 0);
  $("fotos-area").hidden = !mural.length;
  $("fotos-aviso").textContent = mural.length === 1 ? "1 foto guardada neste aparelho." : `${mural.length} fotos guardadas neste aparelho.`;
  const { onde, cabem } = medirLugares(), total = Math.min(todasFotos.length, cabem);
  if (quadros[0] && !onde.includes(quadros[0].parentElement)) { quadros.forEach((q) => q.remove()); quadros = []; }
  while (quadros.length > total) quadros.pop().remove();
  while (quadros.length < total) {
    const q = el("div");
    q.style.rotate = `${(Math.random() * 5 - 2.5).toFixed(1)}deg`;
    onde[quadros.length % onde.length].append(q);
    porNoQuadro(q, fotoForaDaFaixa());
    quadros.push(q);
  }
  $("faixa").hidden = !$("faixa").children.length;
  if (!todasFotos.length || !$("mural").children.length) trocarFundo(todasFotos.length ? sortear(todasFotos) : null);
}
// As fotos da turma mudaram: a que foi apagada sai da tela na hora.
function atualizarMural() {
  const tem = new Map(galeria().map((f) => [String(f.id), f]));
  sacola = sacola.filter((f) => tem.has(String(f.id)));
  for (const q of [...quadros]) if (q.dataset.foto && !tem.has(q.dataset.foto)) {
    const outra = fotoForaDaFaixa();
    if (outra) porNoQuadro(q, outra); else { q.remove(); quadros = quadros.filter((x) => x !== q); }
  }
  if ($("mural").children.length && !tem.has($("mural").dataset.foto)) trocarFundo(tem.size ? sortear([...tem.values()]) : null);
  montarMural();
}
function fotoForaDaFaixa() {
  for (let i = galeria().length * 2; i > 0; i--) { const f = proximaFoto(); if (!naFaixa().includes(String(f.id))) return f; }
  return null;
}
async function guardarFoto(blob) {
  const id = await bancoDeFotos("readwrite", (t) => t.add(blob));
  const foto = { id, url: URL.createObjectURL(blob) };
  mural.push(foto);
  while (mural.length > MAX_FOTOS) {
    const velha = mural.shift();
    sacola = sacola.filter((f) => f !== velha);
    await bancoDeFotos("readwrite", (t) => t.delete(velha.id));
    for (const q of quadros) if (q.dataset.foto === String(velha.id)) porNoQuadro(q, fotoForaDaFaixa());
    setTimeout(() => URL.revokeObjectURL(velha.url), 2000);
  }
  montarMural();
  // A foto nova entra logo na faixa e no fundo.
  porNoQuadro(sortear(quadros), foto);
  trocarFundo(foto);
  return foto.id;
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
    guardarFoto(b).then(async (id) => {
      avisoFoto(mural.length === 1 ? "Foto tirada! É a primeira do mural." : `Foto tirada! Já são ${mural.length} no mural.`);
      if (typeof fotoParaTurma === "function" && await fotoParaTurma(s, c, id).catch(() => false)) avisoFoto("Foto tirada e mostrada para a turma!");
    }, (e) => avisoFoto(`Não consegui guardar a foto. (Erro: ${e?.name || "desconhecido"})`));
  }, "image/jpeg", 0.8);
  return true;
}
const avisoFoto = (t) => { $("foto-aviso").textContent = t; };

// Uma foto a cada 10 a 18 segundos de música, só com a câmera ligada e a opção marcada.
let esperaFoto = 5;
setInterval(() => {
  if (!show?.camera) { esperaFoto = 5; return; } // cada música ganha a primeira foto logo no começo
  if (!$("usar-fotos").checked) { avisoFoto("Fotos para o mural: desligadas."); return; }
  if (!show.tocando || --esperaFoto > 0) return;
  esperaFoto = fotografar(show) ? 10 + Math.floor(Math.random() * 9) : 3;
}, 1000);
// A faixa troca um card por vez, em lugar e ordem aleatórios; o fundo muda mais devagar.
setInterval(() => { if (!document.hidden && !show && galeria().length > quadros.length) porNoQuadro(sortear(quadros), fotoForaDaFaixa()); }, 4000);
setInterval(() => { if (!document.hidden && galeria().length > 1) trocarFundo(sortear(galeria())); }, 15000);

$("usar-fotos").checked = guardado.ler("usarFotos", true);
$("usar-fotos").onchange = (e) => guardado.gravar("usarFotos", e.target.checked);
$("fotos-apagar").onclick = async () => {
  const naTurma = typeof turma !== "undefined" && turma;
  if (!confirm(`Apagar todas as fotos deste aparelho${naTurma ? " e as que ele mostrou para a turma" : ""}? Não dá para desfazer.`)) return;
  try { if (naTurma) await apagarMinhasDaTurma(); await bancoDeFotos("readwrite", (t) => t.clear()); } catch { $("fotos-aviso").textContent = "Não consegui apagar. Tente de novo."; return; }
  mural.forEach((f) => URL.revokeObjectURL(f.url));
  mural = []; sacola = [];
  atualizarMural();
};
addEventListener("resize", montarMural);
new ResizeObserver(montarMural).observe($("busca").closest(".topo")); // o topo muda de altura quando a fonte carrega

(async () => {
  const [ids, blobs] = await Promise.all([bancoDeFotos("readonly", (t) => t.getAllKeys()), bancoDeFotos("readonly", (t) => t.getAll())]);
  mural = [...blobs.map((b, i) => ({ id: ids[i], url: URL.createObjectURL(b) })), ...mural];
  montarMural();
})().catch(() => { /* navegação privada: sem mural guardado */ });
