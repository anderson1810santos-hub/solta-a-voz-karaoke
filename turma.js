"use strict";
/* ---------- Turma: fotos e ranking em comum para quem entrou pelo link dela ---------- */
// O endereço abaixo é público por natureza. Quem protege os dados são as regras do banco (firestore.rules):
// só lê quem tem o código da turma, e só apaga uma foto quem a tirou ou o dono da turma.
const BANCO = { apiKey: "AIzaSyAhmPd70yygLlaV2BnIg_qmrJtohO9jsEU", authDomain: "solta-a-voz-29921.firebaseapp.com", projectId: "solta-a-voz-29921", appId: "1:344279963234:web:be69b8af64e2002a33633b" };
const MAX_MINHAS = 20; // fotos de cada aparelho na turma; as mais antigas saem
let turma = guardado.ler("turma", null); // { codigo, nome }
let nuvem = null; // conexão: { f: funções do Firestore, db, eu, dono }
let notas = null, fotosTurma = [];

function conectar() {
  return conectar.pronta ??= (async () => {
    const base = "https://www.gstatic.com/firebasejs/12.9.0/firebase-";
    const [a, u, f] = await Promise.all(["app", "auth", "firestore"].map((p) => import(`${base}${p}.js`)));
    const app = a.initializeApp(BANCO);
    // Identificação anônima: um número por aparelho, sem conta nem senha.
    const auth = u.initializeAuth(app, { persistence: [u.indexedDBLocalPersistence, u.browserLocalPersistence] });
    await auth.authStateReady();
    if (!auth.currentUser) await u.signInAnonymously(auth);
    const db = f.initializeFirestore(app, { localCache: f.persistentLocalCache({ tabManager: f.persistentMultipleTabManager() }) });
    return { f, db, eu: auth.currentUser.uid, dono: false };
  })().catch((e) => { conectar.pronta = null; throw e; });
}
const lugar = (...partes) => [nuvem.db, "turmas", turma.codigo, ...partes];

const avisoTurma = (t) => { $("turma-aviso").textContent = t; };
function mostrarTurma() {
  $("turma-area").hidden = !turma;
  $("t-ranking").textContent = turma ? "Ranking da turma" : "Ranking";
  $("rot-fotos").textContent = turma ? "Tirar fotos para o mural" : "Tirar fotos para o mural (ficam só neste aparelho)";
  if (turma) $("t-turma").textContent = turma.nome;
}

let ouvindo = false, carregou = false;
async function abrirTurma() {
  mostrarTurma();
  if (!turma || ouvindo) return;
  ouvindo = true;
  avisoTurma("Conectando com a turma...");
  try {
    nuvem = await conectar();
    const { f } = nuvem;
    const caiu = (e) => { avisoTurma(e.code === "permission-denied" ? "Esta turma não existe mais. Peça o link novo." : "Sem conexão com a turma. Recarregue a página."); };
    f.getDoc(f.doc(...lugar("chefes", nuvem.eu))).then((d) => { nuvem.dono = d.exists(); mostrarRanking(); }, () => {});
    f.onSnapshot(f.query(f.collection(...lugar("notas")), f.orderBy("nota", "desc"), f.limit(60)), (r) => {
      notas = r.docs.map((d) => ({ id: d.id, ...d.data() }));
      if (!show) mostrarRanking();
    }, caiu);
    f.onSnapshot(f.query(f.collection(...lugar("fotos")), f.orderBy("em", "desc"), f.limit(MAX_FOTOS)), (r) => {
      const antes = new Map(fotosTurma.map((x) => [x.doc, x]));
      fotosTurma = r.docs.map((d) => {
        if (antes.has(d.id)) return antes.get(d.id);
        const x = d.data();
        return { id: "t" + d.id, doc: d.id, dono: x.dono, nome: x.nome, frase: x.frase, url: URL.createObjectURL(new Blob([x.foto.toUint8Array()], { type: "image/jpeg" })) };
      });
      const ficaram = new Set(fotosTurma.map((x) => x.doc));
      atualizarMural();
      // Foto que acabou de chegar de outra pessoa entra logo na tela (na primeira carga, vale o sorteio).
      const nova = carregou && !show && fotosDosOutros().find((x) => !antes.has(x.doc));
      if (nova && quadros.length) porNoQuadro(sortear(quadros), nova);
      carregou = true;
      for (const [doc, x] of antes) if (!ficaram.has(doc)) setTimeout(() => URL.revokeObjectURL(x.url), 3000);
      avisoTurma(fotosTurma.length ? `${fotosTurma.length} ${fotosTurma.length === 1 ? "foto" : "fotos"} no mural da turma.` : "Ainda não há fotos da turma. Cante com a câmera ligada para aparecer aqui!");
      $("turma-fotos").hidden = !fotosTurma.length;
      if ($("galeria").open) desenharGaleria();
    }, caiu);
  } catch { ouvindo = false; avisoTurma("Sem conexão com a turma agora. O app continua funcionando."); }
}
addEventListener("online", () => abrirTurma());

/* ---------- Ranking ---------- */
// Cada pessoa aparece uma vez, com a melhor nota dela.
function notasDaTurma() {
  if (!turma || !notas) return null;
  const vistos = new Set();
  return notas.filter((x) => { const k = x.dono + normal(x.nome); return !vistos.has(k) && vistos.add(k); });
}
// Guarda a nota e devolve a frase com a colocação. Vale a melhor nota da pessoa em cada música.
function notaNaTurma(nome, titulo, nota) {
  if (!turma || !nuvem) return null;
  const { f, eu } = nuvem;
  titulo = titulo.slice(0, 120);
  const nomeId = (t) => normal(t).replace(/ /g, "-") || "x";
  const ref = f.doc(...lugar("notas", `${eu}_${nomeId(nome)}_${nomeId(titulo)}`.slice(0, 300)));
  (async () => {
    const antes = await f.getDoc(ref);
    if (!antes.exists() || antes.data().nota < nota) await f.setDoc(ref, { dono: eu, nome, titulo, nota, em: f.serverTimestamp() });
  })().catch(() => {});
  if (!notas) return null;
  const outros = notasDaTurma().filter((x) => x.dono + normal(x.nome) !== eu + normal(nome));
  const minha = Math.max(nota, ...notas.filter((x) => x.dono === eu && normal(x.nome) === normal(nome)).map((x) => x.nota));
  const lugarNoRanking = 1 + outros.filter((x) => x.nota > minha).length;
  return lugarNoRanking === 1 ? "Você está em primeiro lugar na turma!" : `Você está em ${lugarNoRanking}º lugar na turma. Dá para subir!`;
}

/* ---------- Fotos ---------- */
function perguntar(dialogo) {
  return new Promise((ok) => {
    dialogo.returnValue = "";
    dialogo.onclose = () => ok(dialogo.returnValue);
    dialogo.showModal();
  });
}
// Antes da primeira foto de cada pessoa. Sem um "sim", nenhuma foto sai do aparelho.
async function perguntarFotos(s) {
  if (!turma || !$("usar-camera").checked || !$("usar-fotos").checked) return;
  const nome = normal($("nome").value), escolhas = guardado.ler("turmaFotos", {});
  if (nome && nome in escolhas) { s.mostraFotos = escolhas[nome]; return; }
  $("pf-titulo").textContent = `${s.nome}, mostrar suas fotos para a turma?`;
  const r = await perguntar($("pergunta-fotos"));
  s.mostraFotos = r === "sim";
  if (r && nome) guardado.gravar("turmaFotos", { ...escolhas, [nome]: s.mostraFotos });
}
// Uma em cada três fotos vai para a turma: cabe no plano grátis e ninguém toma conta do mural.
async function fotoParaTurma(s, tela, idLocal) {
  if (!turma || !nuvem || !s.mostraFotos) return false;
  s.batidas = (s.batidas ?? -1) + 1;
  if (s.batidas % 3) return false;
  const c = el("canvas", { width: 400, height: 300 });
  c.getContext("2d").drawImage(tela, 0, 0, 400, 300);
  const b = await new Promise((ok) => c.toBlob(ok, "image/jpeg", 0.7));
  const { f, eu } = nuvem, ref = f.doc(f.collection(...lugar("fotos")));
  const minhasFotos = [...guardado.ler("turmaMinhas", []), [ref.id, idLocal]];
  guardado.gravar("turmaMinhas", minhasFotos); // antes de enviar, para a foto não aparecer repetida neste aparelho
  await f.setDoc(ref, { dono: eu, nome: s.nome, frase: proximaFrase(), foto: f.Bytes.fromUint8Array(new Uint8Array(await b.arrayBuffer())), em: f.serverTimestamp() });
  for (const [velha] of minhasFotos.slice(0, -MAX_MINHAS)) await f.deleteDoc(f.doc(...lugar("fotos", velha))).catch(() => {});
  guardado.gravar("turmaMinhas", minhasFotos.slice(-MAX_MINHAS));
  return true;
}
// A foto enviada por este aparelho já está no mural dele: não repete.
function fotosDosOutros() {
  if (!turma) return [];
  const daqui = new Map(guardado.ler("turmaMinhas", []));
  return fotosTurma.filter((x) => !mural.some((m) => m.id === daqui.get(x.doc)));
}
async function apagarMeus(pasta) {
  const { f, eu } = nuvem, r = await f.getDocs(f.query(f.collection(...lugar(pasta)), f.where("dono", "==", eu)));
  await Promise.all(r.docs.map((d) => f.deleteDoc(d.ref)));
}
async function apagarMinhasDaTurma() {
  if (!turma) return;
  if (!nuvem) throw new Error("sem conexão");
  await apagarMeus("fotos");
  guardado.gravar("turmaMinhas", []);
}
function desenharGaleria() {
  $("g-aviso").textContent = nuvem.dono ? "Você é o dono da turma e pode apagar qualquer foto." : "Você pode apagar as suas fotos.";
  $("g-lista").replaceChildren(...fotosTurma.map((x) => {
    const li = el("li", {}, el("img", { src: x.url, alt: `Foto de ${x.nome}` }), el("b", { textContent: x.nome }));
    if (x.dono === nuvem.eu || nuvem.dono) li.append(el("button", { type: "button", textContent: "Apagar", onclick: async (e) => {
      if (!confirm(`Apagar esta foto de ${x.nome} para toda a turma? Não dá para desfazer.`)) return;
      e.target.disabled = true;
      try { await nuvem.f.deleteDoc(nuvem.f.doc(...lugar("fotos", x.doc))); }
      catch { e.target.disabled = false; $("g-aviso").textContent = "Não consegui apagar. Tente de novo."; }
    } }));
    return li;
  }));
}
function apagarNota(x) {
  if (confirm(`Tirar do ranking a nota de ${x.nome} em ${x.titulo}?`)) nuvem.f.deleteDoc(nuvem.f.doc(...lugar("notas", x.id))).catch(() => {});
}

/* ---------- Entrar e sair ---------- */
async function entrarNaTurma() {
  const codigo = location.hash.match(/^#turma=([a-z0-9]{10,20})$/)?.[1];
  if (!codigo) return;
  history.replaceState(null, "", location.pathname + location.search);
  if (turma?.codigo === codigo) return;
  try {
    const n = await conectar(), d = await n.f.getDoc(n.f.doc(n.db, "turmas", codigo));
    if (!d.exists()) { alert("Esta turma não existe mais. Peça o link novo a quem convidou."); return; }
    const nome = d.data().nome;
    $("e-titulo").textContent = `Entrar na ${nome}?`;
    if (await perguntar($("entrada")) !== "sim") return;
    guardado.gravar("turma", { codigo, nome });
    guardado.gravar("turmaFotos", {}); guardado.gravar("turmaMinhas", []);
    if (turma) { location.reload(); return; } // trocou de turma: recomeça do zero
    turma = { codigo, nome };
    abrirTurma();
  } catch { alert("Não consegui entrar na turma agora. Confira a internet e abra o link de novo."); }
}
$("turma-sair").onclick = async () => {
  if (!confirm("Sair da turma? Suas fotos e suas notas são apagadas de lá.")) return;
  try {
    if (!nuvem) throw new Error("sem conexão");
    await apagarMeus("fotos"); await apagarMeus("notas");
  } catch { avisoTurma("Não consegui apagar suas fotos agora. Tente sair de novo com internet."); return; }
  for (const k of ["turma", "turmaFotos", "turmaMinhas"]) guardado.gravar(k, null);
  try { await nuvem.f.terminate(nuvem.db); await nuvem.f.clearIndexedDbPersistence(nuvem.db); } catch { /* outra aba aberta */ }
  location.reload();
};
$("turma-escolha").onclick = () => { guardado.gravar("turmaFotos", {}); avisoTurma("Certo: o app vai perguntar de novo antes da próxima foto."); };
$("turma-fotos").onclick = () => { desenharGaleria(); $("galeria").showModal(); };
$("turma-convidar").onclick = () => compartilhar(null, turma);
$("g-fechar").onclick = () => $("galeria").close();
$("turma-codigo").onclick = () => avisoTurma(nuvem ? `Código deste aparelho: ${nuvem.eu}` : "Sem conexão com a turma agora.");

addEventListener("hashchange", entrarNaTurma);
abrirTurma();
entrarNaTurma();
