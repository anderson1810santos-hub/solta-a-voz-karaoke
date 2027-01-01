"use strict";
// Mostra quem canta e mede a empolgação pela quantidade de movimento na imagem.
// Tudo acontece no aparelho: nada é enviado. As fotos do mural ficam em fotos.js.

class Empolgacao {
  constructor() { this.total = 0; this.soma = 0; this.recente = 0; this.antes = null; }
  // rgba: quadro pequeno. Devolve o nível de movimento de 0 a 1.
  quadro(rgba) {
    const n = rgba.length / 4, cinza = new Float32Array(n);
    for (let i = 0; i < n; i++) cinza[i] = rgba[i * 4] * 0.3 + rgba[i * 4 + 1] * 0.59 + rgba[i * 4 + 2] * 0.11;
    const antes = this.antes;
    this.antes = cinza;
    if (!antes) return 0;
    // A luz da tela e o ajuste automático da câmera mudam a imagem toda: desconta essa parte.
    let luz = 0;
    for (let i = 0; i < n; i++) luz += cinza[i] - antes[i];
    luz /= n;
    let mexeu = 0;
    for (let i = 0; i < n; i++) if (Math.abs(cinza[i] - antes[i] - luz) > 20) mexeu++;
    const nivel = limitar((mexeu / n - 0.01) / 0.14);
    this.total++;
    this.soma += nivel;
    this.recente += (nivel - this.recente) * 0.05;
    return nivel;
  }
  // Ninguém dança sem parar: metade do tempo em movimento forte já vale 100.
  nota() { return Math.round(100 * limitar(this.soma / Math.max(1, this.total) / 0.5)); }
}

// Algumas cameras recusam o tamanho pedido ou demoram a acordar: tenta de outros jeitos antes de desistir.
async function pedirCamera() {
  const pedir = (video) => navigator.mediaDevices.getUserMedia({ video });
  const jeitos = [{ width: 640, height: 480, facingMode: "user" }, true, { width: 1280, height: 720 }, { width: 320, height: 240 }];
  let erro;
  for (const jeito of jeitos) {
    try { return await pedir(jeito); } catch (e) {
      if (e.name === "NotAllowedError" || e.name === "NotFoundError") throw e;
      erro = e;
      await new Promise((r) => setTimeout(r, 700));
    }
  }
  const cameras = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === "videoinput" && d.deviceId);
  for (const c of cameras.slice(0, 4)) {
    try { return await pedir({ deviceId: { exact: c.deviceId } }); } catch (e) { erro = e; }
  }
  throw erro;
}
async function motivoCamera(e) {
  if (e.name === "NotFoundError") return "Não achei nenhuma câmera neste aparelho.";
  if (e.name !== "NotAllowedError") return `A câmera não mandou imagem. Feche outros programas que usam câmera (Zoom, Teams, WhatsApp) e tente de novo. Se continuar, reinicie o computador. (Erro: ${e.name}, ${e.message})`;
  const estado = await navigator.permissions?.query({ name: "camera" }).then((p) => p.state, () => "");
  return estado === "prompt" ? "O pedido da câmera foi fechado. Toque no botão e escolha Permitir."
    : "A câmera está bloqueada para este site. Clique no ícone à esquerda do endereço, ligue a Câmera e toque no botão. Se continuar assim, abra o karaok\u00ea no Chrome ou no Edge.";
}

async function ligarCamera(s) {
  $("camera").classList.remove("falhou");
  s.semCamera = false;
  try {
    const fluxo = await pedirCamera();
    if (show !== s) { fluxo.getTracks().forEach((t) => t.stop()); return; }
    s.camera = fluxo;
    s.empolgacao = new Empolgacao();
    $("espelho").srcObject = fluxo;
    $("espelho").play().catch(() => { /* o navegador retoma sozinho */ });
    $("foto-aviso").textContent = "";
    $("camera").hidden = false;
    const c = el("canvas", { width: 64, height: 48 }).getContext("2d", { willReadFrequently: true });
    s.olho = setInterval(() => {
      if (!s.tocando || $("espelho").readyState < 2) return;
      c.drawImage($("espelho"), 0, 0, 64, 48);
      s.empolgacao.quadro(c.getImageData(0, 0, 64, 48).data);
      $("agito").style.transform = `scaleX(${limitar(s.empolgacao.recente * 1.6)})`;
    }, 100);
    mandar(s);
    s.ordens = setInterval(() => mandar(s), 4000);
  } catch (e) {
    const motivo = await motivoCamera(e);
    if (show !== s) return;
    s.semCamera = true;
    $("cam-motivo").textContent = motivo;
    $("camera").classList.add("falhou");
    $("camera").hidden = false;
  }
}

// Diz o que fazer agora: quem está parado é chamado para dançar; quem dança ganha aplauso.
function mandar(s) {
  const r = s.empolgacao.recente, alvo = $("comando");
  if (!s.tocando) { alvo.textContent = "Prepare-se!"; return; }
  const lista = r < 0.12 ? FRASES.parado : r < 0.4 ? FRASES.mexendo : FRASES.dancando;
  let f;
  do f = sortear(lista); while (f === alvo.textContent);
  alvo.textContent = f;
  alvo.classList.toggle("festa", lista === FRASES.dancando);
  if (!calmo) alvo.animate([{ transform: "scale(.7)" }, { transform: "scale(1.12)" }, { transform: "scale(1)" }], { duration: 420, easing: "ease-out" });
}

function desligarCamera(s) {
  clearInterval(s.olho); clearInterval(s.ordens);
  s.camera?.getTracks().forEach((t) => t.stop());
  $("espelho").srcObject = null;
  $("agito").style.transform = "";
  $("camera").hidden = true;
  $("camera").classList.remove("falhou");
}

// Para quem comecou com a camera desmarcada.
document.getElementById("cam-botao").onclick = () => {
  if (!show || show.camera) return;
  $("cam-botao").hidden = true;
  $("usar-camera").checked = true;
  guardado.gravar("usarCamera", true);
  ligarCamera(show);
};

document.getElementById("cam-tentar").onclick = async () => {
  const s = show, b = $("cam-tentar");
  if (!s || s.camera) return;
  b.disabled = true;
  await ligarCamera(s);
  b.disabled = false;
};
