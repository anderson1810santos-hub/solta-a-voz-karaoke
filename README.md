# Solta a Voz Karaokê

Karaokê que roda no navegador, com vídeos do YouTube, letras, pontuação pelo microfone, frases de incentivo e ranking.

## Como usar

1. Escolha uma música pelo nome, artista ou código.
2. Escreva quem vai cantar, permita o microfone e toque em **Começar a cantar**.
3. A nota aparece quando a música termina, ou ao tocar em **Terminar e ver nota**.

Sem vídeo disponível, a música abre só com a letra. A busca também encontra letras fora do catálogo.

## Sem propaganda

- **YouTube Premium**: entre na sua conta em youtube.com no mesmo navegador e permita os cookies do YouTube.
- **YouTube Music Premium**: a música toca dentro do karaokê e pode ter anúncio. Para usar a sua assinatura, marque **Abrir no YouTube Music**: a música toca em outra janela; a letra, a câmera e a nota ficam aqui. O endereço com `?ytm=1` já deixa isso marcado.

## Compartilhar

Envie o endereço do site, ou `?musica=1001` no fim dele para abrir direto uma música. Os botões **Compartilhar** e **Convidar** geram o link e o QR code.

## Como a nota é calculada

- **Participação (40%)**: quanto você cantou durante a música.
- **Afinação (40%)**: firmeza das notas e proximidade dos semitons.
- **Energia (20%)**: volume e variação da voz.

O YouTube não fornece a melodia original, então a nota não compara você com o cantor. Use fone de ouvido para o microfone não captar a música. O áudio não é gravado nem enviado.

## Incluir músicas no catálogo

Acrescente uma linha no fim da lista em `songs.js`. As frases ficam no mesmo arquivo.
Músicas adicionadas pela tela e o ranking ficam salvos só no aparelho de quem usa.

## Hospedar no GitHub Pages

Em **Settings > Pages**, escolha **Deploy from a branch**, branch `main`, pasta `/ (root)`.

## Créditos

Vídeos: canais do YouTube, pelo player oficial. Letras: [LRCLIB](https://lrclib.net), carregadas na hora e não guardadas neste repositório. Fotos dos artistas: Wikimedia Commons, com link para autor e licença em cada música.
