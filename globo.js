"use strict";
/* ---------- Globos espelhados do topo: giram e piscam ---------- */
const CORES_GLOBO = [[255, 63, 142], [77, 125, 255], [255, 208, 66], [190, 90, 255], [255, 255, 255]];
// Cada espelhinho: faixa de altura, posição na volta, cor e ritmo próprio de brilho.
const ESPELHOS = [];
for (let f = 0, FAIXAS = 11; f < FAIXAS; f++) {
  const a1 = (f / FAIXAS - 0.5) * Math.PI, a2 = ((f + 1) / FAIXAS - 0.5) * Math.PI, n = Math.max(5, Math.round(22 * Math.cos((a1 + a2) / 2)));
  for (let i = 0; i < n; i++) ESPELHOS.push({ a1, a2, v: i / n * 2 * Math.PI, passo: 2 * Math.PI / n * 0.9, cor: sortear(CORES_GLOBO), ritmo: 1 + Math.random() * 2, fase: Math.random() * 6.28 });
}
function desenharGlobo(c, t) {
  const g = c.getContext("2d"), r = c.width / 2, R = r * 0.97;
  g.clearRect(0, 0, c.width, c.height);
  g.fillStyle = "#0d0620";
  g.beginPath(); g.arc(r, r, R, 0, 7); g.fill();
  const giro = t * 0.9 * (c.dataset.sentido || 1);
  for (const e of ESPELHOS) {
    const v1 = e.v + giro, v2 = v1 + e.passo, meio = (v1 + v2) / 2, frente = Math.cos(meio);
    if (Math.cos(v1) < 0 || Math.cos(v2) < 0) continue; // está do outro lado
    const am = (e.a1 + e.a2) / 2, b = e.a2 - (e.a2 - e.a1) * 0.1;
    const ponto = (a, v) => [r + R * Math.cos(a) * Math.sin(v), r + R * Math.sin(a)];
    // Luz vinda de cima, à esquerda, mais o brilho que acende e apaga em cada espelho.
    const luz = Math.max(0, frente * Math.cos(am) * 0.6 - Math.sin(am) * 0.45 - Math.sin(meio) * Math.cos(am) * 0.45);
    const pisca = Math.max(0, Math.sin(t * e.ritmo * 2 + e.fase)) ** 6;
    const claro = 0.2 + luz * 0.65, [cr, cg, cb] = e.cor.map((x) => Math.min(255, x * claro + 45 * luz + 190 * pisca));
    g.fillStyle = `rgb(${cr | 0} ${cg | 0} ${cb | 0})`;
    g.beginPath(); g.moveTo(...ponto(e.a1, v1)); g.lineTo(...ponto(e.a1, v2)); g.lineTo(...ponto(b, v2)); g.lineTo(...ponto(b, v1)); g.fill();
  }
}
{
  const globos = [...document.querySelectorAll(".globo canvas")];
  let antes = -100;
  const quadro = (ms) => {
    if (!calmo) requestAnimationFrame(quadro);
    if (ms - antes < 33) return; // 30 quadros por segundo bastam
    antes = ms;
    for (const c of globos) if (c.offsetWidth) { // só os que estão na tela
      const lado = Math.round(c.offsetWidth * Math.min(2, devicePixelRatio || 1));
      if (c.width !== lado) c.width = c.height = lado;
      desenharGlobo(c, ms / 1000);
    }
  };
  requestAnimationFrame(quadro);
  if (calmo) addEventListener("resize", () => { antes = -100; quadro(performance.now()); });
}
