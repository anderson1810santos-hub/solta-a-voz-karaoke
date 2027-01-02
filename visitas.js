"use strict";
// Contador de visitas. O site não tem servidor: os totais ficam no Abacus, um contador público e gratuito.
// Só vai o pedido "some mais um"; nenhum nome, foto, som ou identificação do aparelho é enviado.
// "visitantes" soma uma vez por aparelho; "visitas", uma vez a cada meia hora de uso.
(async () => {
  const local = ["localhost", "127.0.0.1"].includes(location.hostname); // testes não entram na conta
  const base = "https://abacus.jasoncameron.dev/", lugar = local ? "solta-a-voz-teste" : "solta-a-voz-karaoke";
  const pedir = async (acao, nome) => {
    const r = await fetch(`${base}${acao}/${lugar}/${nome}`, { signal: AbortSignal.timeout(10000), referrerPolicy: "no-referrer" });
    if (r.status === 404) return 0; // ainda ninguém contou
    if (!r.ok) throw new Error(r.status);
    return (await r.json()).value;
  };
  const d = new Date(), dois = (n) => String(n).padStart(2, "0");
  const dia = `dia-${d.getFullYear()}-${dois(d.getMonth() + 1)}-${dois(d.getDate())}`;
  const antes = guardado.ler("visita", null), nova = !antes || Date.now() - antes > 30 * 60e3;
  try {
    // Marca antes de pedir: recarregar a página no meio do caminho não conta duas vezes.
    if (nova) guardado.gravar("visita", Date.now());
    const [pessoas, visitas, hoje] = await Promise.all([
      pedir(antes ? "get" : "hit", "visitantes"), pedir(nova ? "hit" : "get", "visitas"), pedir(nova ? "hit" : "get", dia),
    ]);
    const item = (n, um, varios) => { const s = el("span"); s.append(el("b", { textContent: n.toLocaleString("pt-BR") }), " " + (n === 1 ? um : varios)); return s; };
    $("visitas").replaceChildren(item(pessoas, "visitante", "visitantes"), item(visitas, "visita", "visitas"), item(hoje, "visita hoje", "visitas hoje"));
    $("visitas").hidden = false;
  } catch { /* sem internet ou serviço fora do ar: o app segue sem o contador */ }
})();
