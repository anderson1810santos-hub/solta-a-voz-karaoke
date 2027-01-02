"use strict";
// Contador de visitas e convites pessoais. O site não tem servidor: os totais ficam no Abacus,
// um contador público e gratuito. Só vai o pedido "some mais um"; nenhum nome, foto ou som é enviado.
// "visitantes" soma uma vez por aparelho; "visitas", uma vez a cada meia hora de uso.
const contar = (() => {
  const local = ["localhost", "127.0.0.1"].includes(location.hostname); // testes não entram na conta
  const base = "https://abacus.jasoncameron.dev/", lugar = local ? "solta-a-voz-teste" : "solta-a-voz-karaoke";
  return async (acao, nome) => {
    const r = await fetch(`${base}${acao}/${lugar}/${nome}`, { signal: AbortSignal.timeout(10000), referrerPolicy: "no-referrer" });
    if (r.status === 404) return 0; // ainda ninguém contou
    if (!r.ok) throw new Error(r.status);
    return (await r.json()).value;
  };
})();
function diaDeHoje() {
  const d = new Date(), dois = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${dois(d.getMonth() + 1)}-${dois(d.getDate())}`;
}

/* ---------- Quem chega ---------- */
(async () => {
  const antes = guardado.ler("visita", null), nova = !antes || Date.now() - antes > 30 * 60e3;
  // Marca antes de pedir: recarregar a página no meio do caminho não conta duas vezes.
  if (nova) guardado.gravar("visita", Date.now());

  // Link pessoal (?c=código): o aparelho lembra do código, que não diz nada a quem não fez o convite.
  const veio = new URLSearchParams(location.search).get("c");
  let estreia = false;
  if (/^[a-z0-9]{8}$/.test(veio || "") && !guardado.ler("convites", {})[veio]) {
    estreia = guardado.ler("convidado", null) !== veio;
    guardado.gravar("convidado", veio);
  }
  const codigo = guardado.ler("convidado", null);
  $("v-convite").hidden = !codigo;
  if (codigo && (nova || estreia)) for (const chave of [`c-${codigo}`, `c-${codigo}-${diaDeHoje()}`]) contar("hit", chave).catch(() => {});

  try {
    const [pessoas, visitas, hoje] = await Promise.all([
      contar(antes ? "get" : "hit", "visitantes"), contar(nova ? "hit" : "get", "visitas"), contar(nova ? "hit" : "get", "dia-" + diaDeHoje()),
    ]);
    const item = (n, um, varios) => { const s = el("span"); s.append(el("b", { textContent: n.toLocaleString("pt-BR") }), " " + (n === 1 ? um : varios)); return s; };
    $("visitas").replaceChildren(item(pessoas, "visitante", "visitantes"), item(visitas, "visita", "visitas"), item(hoje, "visita hoje", "visitas hoje"));
    $("visitas").hidden = false;
  } catch { /* sem internet ou serviço fora do ar: o app segue sem o contador */ }
})();

/* ---------- Quem convida ---------- */
// O nome fica só neste aparelho; no link vai apenas o código sorteado.
function codigoDe(nome) {
  const convites = guardado.ler("convites", {});
  const ja = Object.keys(convites).find((c) => normal(convites[c]) === normal(nome));
  if (ja) return ja;
  const letras = "abcdefghjkmnpqrstuvwxyz23456789", codigo = [...crypto.getRandomValues(new Uint8Array(8))].map((n) => letras[n % letras.length]).join("");
  guardado.gravar("convites", { ...convites, [codigo]: nome });
  return codigo;
}

let consulta = 0;
async function listarConvites() {
  const vez = ++consulta, convites = Object.entries(guardado.ler("convites", {})).sort((a, b) => a[1].localeCompare(b[1], "pt-BR"));
  $("c-lista").hidden = !convites.length;
  const linhas = convites.map(([codigo, nome]) => {
    const estado = el("span", { textContent: "..." });
    const abrir = el("button", { type: "button", textContent: nome, title: `Ver o convite de ${nome}`, onclick: () => convidar(nome) });
    const apagar = el("button", { type: "button", textContent: "×", onclick: () => {
      const c = guardado.ler("convites", {}); delete c[codigo]; guardado.gravar("convites", c); listarConvites();
    } });
    apagar.setAttribute("aria-label", `Tirar ${nome} da lista`);
    return { codigo, estado, li: el("li", {}, abrir, estado, apagar) };
  });
  $("c-quem").replaceChildren(...linhas.map((l) => l.li));
  for (const { codigo, estado } of linhas) { // uma pessoa por vez, para não sobrecarregar o serviço
    if (vez !== consulta) return;
    try {
      const total = await contar("get", `c-${codigo}`), hoje = total ? await contar("get", `c-${codigo}-${diaDeHoje()}`) : 0;
      estado.textContent = total ? `${total} ${total === 1 ? "visita" : "visitas"}${hoje ? `, ${hoje} hoje` : ""}` : "ainda não abriu";
      estado.classList.toggle("abriu", !!total);
    } catch { estado.textContent = "não deu para consultar"; }
  }
}

function convidar(nome) {
  mostrarConvite(codigoDe(nome));
  $("c-nome").value = "";
  $("s-aviso").textContent = `Convite pronto para ${nome}.`;
  listarConvites();
}
$("c-form").onsubmit = (e) => {
  e.preventDefault();
  const nome = $("c-nome").value.trim();
  if (nome) convidar(nome);
};
