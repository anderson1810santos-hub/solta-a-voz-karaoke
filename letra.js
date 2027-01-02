"use strict";
// Bolinha e cor acompanhando a letra. Quando a hora de cada palavra foi medida na voz da
// gravação, usa a medida; senão, estima pelo tamanho das palavras e pelo ritmo da música.
// Os números da estimativa saíram da comparação com 3000 palavras medidas: a última
// palavra do verso costuma ser esticada pelo cantor, por isso pesa 2,2 vezes.
const pesoPalavra = (p, i, todas) => (p.length + 1) * (i === todas.length - 1 ? 2.2 : 1);

function prepararVersos(l) {
  const ritmos = [];
  l.versos.forEach((v, i) => {
    v.intervalo = (l.versos[i + 1]?.em ?? v.em + 5) - v.em;
    v.palavras = v.texto.split(/\s+/).filter(Boolean);
    v.peso = v.palavras.map(pesoPalavra).reduce((a, n) => a + n, 0);
    if (v.peso && v.intervalo > 0.3) ritmos.push(v.intervalo / v.peso);
  });
  ritmos.sort((a, b) => a - b);
  const ritmo = ritmos[Math.floor(ritmos.length / 2)] || 0.15; // segundos por letra
  // Se há um respiro longo depois do verso, a bolinha não se arrasta até o próximo.
  for (const v of l.versos) {
    if (v.marcas) { // hora de cada palavra, medida na voz da gravação
      v.dura = Math.max(0.2, v.marcas.at(-1)[1] - v.em);
      continue;
    }
    v.dura = Math.max(0.2, Math.min(v.intervalo * 0.95, v.peso * ritmo * 0.9));
    let soma = 0;
    v.marcas = v.palavras.map((p, i) => { const ini = v.em + v.dura * soma / v.peso; soma += pesoPalavra(p, i, v.palavras); return [ini, v.em + v.dura * soma / v.peso]; });
  }
}

function linhaVerso(v) {
  const p = document.createElement("p");
  if (!v.palavras.length) { p.textContent = "♪"; return p; }
  v.palavras.forEach((palavra, i) => {
    if (i) p.append(" ");
    p.append(el("span", { textContent: palavra }));
  });
  return p;
}

// O YouTube atualiza o tempo aos saltos; isto deixa o movimento contínuo.
function tempoSuave(s, cru) {
  const agora = performance.now(), antes = s.suave;
  if (!s.tocando || !antes) { s.suave = { t: cru, em: agora, cru }; return cru; }
  let t = antes.t + (agora - antes.em) / 1000;
  if (cru !== antes.cru || t - cru > 1) {
    const erro = cru - t;
    t = Math.abs(erro) > 0.4 ? cru : t + erro * 0.15;
  }
  s.suave = { t, em: agora, cru };
  return t;
}

const meio = (e) => ({ x: e.offsetLeft + e.offsetWidth / 2, y: e.offsetTop });

function moverBolinha(s, t) {
  const bola = $("bolinha"), linhas = $("letra").children, versos = s.letra.versos;
  if (!bola) return;
  const v = versos[s.verso], altura = calmo ? 0 : bola.offsetHeight * 1.1;
  let alvo = null, pulo = 0;
  const cantando = v?.palavras.length && t < v.em + v.dura;
  if (v?.palavras.length) {
    const spans = linhas[s.verso].children;
    v.marcas.forEach(([ini, fim], i) => {
      spans[i].style.setProperty("--p", limitar((t - ini) / (fim - ini)) * 100 + "%");
      // A bolinha bate na palavra quando ela começa e só então salta para a seguinte.
      const ate = v.marcas[i + 1]?.[0] ?? v.em + v.dura;
      if (cantando && t < ate && (t >= ini || !i)) {
        const salto = Math.min(0.45, ate - ini), p = limitar((t - (ate - salto)) / salto);
        const a = meio(spans[i]), b = spans[i + 1] ? meio(spans[i + 1]) : a;
        alvo = { x: a.x + (b.x - a.x) * p, y: a.y + (b.y - a.y) * p };
        pulo = Math.sin(Math.PI * p) * altura;
      }
    });
  }
  const proximo = versos[s.verso + 1];
  if (!cantando && proximo?.palavras.length && proximo.em - t < 3) { // três pulos avisam a entrada
    alvo = meio(linhas[s.verso + 1].children[0]);
    pulo = Math.abs(Math.sin(Math.PI * (proximo.em - t))) * altura;
  }
  bola.style.opacity = alvo ? 1 : 0;
  if (alvo) bola.style.transform = `translate(${alvo.x}px, ${alvo.y - pulo}px) translate(-50%, -75%)`;
}

function animarLetra(s) {
  if (show !== s) return;
  if (s.letra?.marcada) moverBolinha(s, tempo(s));
  requestAnimationFrame(() => animarLetra(s));
}
