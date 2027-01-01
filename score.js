// Pontuação a partir do microfone. O áudio é analisado no aparelho e nunca é gravado nem enviado.

// Altura da voz (Hz) por autocorrelação normalizada; 0 quando não há nota clara.
function detectarNota(buf, taxa) {
  const passo = 2; // metade da taxa basta para voz e reduz o custo
  const n = Math.floor(buf.length / passo);
  const sr = taxa / passo;
  const x = new Float32Array(n);
  for (let i = 0; i < n; i++) x[i] = (buf[i * passo] + buf[i * passo + 1]) / 2;
  const min = Math.floor(sr / 900), max = Math.min(Math.floor(sr / 75), n >> 1);
  const c = new Float32Array(max + 2);
  let melhor = 0;
  for (let lag = min; lag <= max; lag++) {
    let ab = 0, aa = 0, bb = 0;
    for (let i = 0; i < n - max; i++) {
      const a = x[i], b = x[i + lag];
      ab += a * b; aa += a * a; bb += b * b;
    }
    c[lag] = ab / (Math.sqrt(aa * bb) || 1);
    if (c[lag] > melhor) melhor = c[lag];
  }
  if (melhor < 0.75) return 0;
  // Primeiro pico quase tão alto quanto o maior: evita cair uma oitava.
  for (let lag = min + 1; lag < max; lag++) {
    if (c[lag] >= melhor * 0.93 && c[lag] >= c[lag - 1] && c[lag] >= c[lag + 1]) {
      const d = c[lag - 1] - 2 * c[lag] + c[lag + 1];
      return sr / (lag + (d ? (c[lag - 1] - c[lag + 1]) / (2 * d) : 0));
    }
  }
  return 0;
}

const limitar = (v) => Math.max(0, Math.min(1, v));

class Pontuador {
  constructor() {
    this.total = 0;       // amostras com a música tocando
    this.voz = 0;         // amostras com voz
    this.pares = 0;       // pares de amostras seguidas com nota
    this.firmes = 0;      // pares em que a nota ficou firme
    this.cos = 0; this.sen = 0; this.notas = 0;
    this.somaDb = 0; this.somaDb2 = 0;
    this.anterior = null;
    this.versos = new Map(); // verso -> cantou?
    this.recente = [];
  }

  // verso: índice do verso atual quando a letra marca o tempo; -1 se não se aplica.
  amostra(buf, taxa, verso = -1) {
    let soma = 0;
    for (let i = 0; i < buf.length; i++) soma += buf[i] * buf[i];
    const db = 10 * Math.log10(soma / buf.length + 1e-10);
    const hz = db > -48 ? detectarNota(buf, taxa) : 0;
    const temVoz = hz > 0;
    this.total++;
    if (verso >= 0) this.versos.set(verso, (this.versos.get(verso) || 0) + (temVoz ? 1 : 0));
    if (temVoz) {
      this.voz++;
      this.somaDb += db; this.somaDb2 += db * db;
      const semi = 69 + 12 * Math.log2(hz / 440);
      const ang = 2 * Math.PI * semi;
      this.cos += Math.cos(ang); this.sen += Math.sin(ang); this.notas++;
      if (this.anterior !== null) {
        this.pares++;
        if (Math.abs(semi - this.anterior) < 0.6) this.firmes++;
      }
      this.anterior = semi;
    } else this.anterior = null;
    this.recente.push(temVoz ? 1 : 0);
    if (this.recente.length > 160) this.recente.shift();
    return { db, temVoz };
  }

  get vozRecente() {
    return this.recente.length ? this.recente.reduce((a, b) => a + b, 0) / this.recente.length : 0;
  }

  // É brincadeira, não concurso: quem canta a música toda já passa de 60; afinação e energia levam até 100.
  // Quem fica calado continua com nota baixa, porque tudo depende da participação.
  resultado() {
    if (!this.total) return { nota: 0, participacao: 0, afinacao: 0, energia: 0 };
    let part;
    if (this.versos.size >= 4) {
      let cantados = 0;
      for (const v of this.versos.values()) if (v >= 4) cantados++;
      part = limitar(cantados / this.versos.size / 0.75);
    } else {
      // Entre introdução, respiros e solos, quem canta tudo tem voz em cerca de 30% do tempo.
      part = limitar(this.voz / this.total / 0.3);
    }
    const firmeza = this.pares ? limitar((this.firmes / this.pares - 0.2) / 0.5) : 0;
    const centro = this.notas ? limitar(Math.hypot(this.cos, this.sen) / this.notas / 0.25) : 0;
    // Pouca voz não rende afinação cheia.
    const confianca = limitar(part / 0.5);
    const afin = (0.75 * firmeza + 0.25 * centro) * confianca;
    let ener = 0;
    if (this.voz) {
      const m = this.somaDb / this.voz;
      const desvio = Math.sqrt(Math.max(0, this.somaDb2 / this.voz - m * m));
      ener = (0.7 * limitar((m + 50) / 20) + 0.3 * limitar(desvio / 5)) * confianca;
    }
    const pct = (v) => Math.round(v * 100);
    return {
      nota: pct(0.6 * part + 0.25 * afin + 0.15 * ener),
      participacao: pct(part), afinacao: pct(afin), energia: pct(ener),
    };
  }
}
