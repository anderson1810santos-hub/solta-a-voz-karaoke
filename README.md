# Solta a Voz Karaokê

Karaokê que roda no navegador, com vídeos do YouTube, letras, pontuação pelo microfone, frases de incentivo e ranking.

## Como usar

1. Escolha uma música pelo nome, artista ou código.
2. Escreva quem vai cantar, permita o microfone e toque em **Começar a cantar**.
3. A nota aparece quando a música termina, ou ao tocar em **Terminar e ver nota**.

Sem vídeo disponível, a música abre só com a letra. A busca também encontra letras fora do catálogo. Três palavras seguidas da letra já bastam para achar uma música do catálogo (índice em `trechos.js`).

## Sem internet

Abra o site uma vez com internet, no Chrome ou no Edge. Depois disso ele abre sozinho sem conexão. Em "Cantar sem internet", escolha uma pasta do computador com áudio ou vídeo (mp3, m4a, wav, ogg, mp4, webm). Uma letra com tempo no mesmo nome do arquivo (`Artista - Música.lrc`) aparece com a bolinha. Os arquivos não saem do aparelho. Os vídeos do YouTube precisam de internet.

## Sem propaganda

A música toca dentro do karaokê. Quem assina o YouTube Premium e está com a conta aberta no navegador não deve ver anúncio. Se aparecer, libere os cookies de terceiros para este site nas configurações do navegador.

## Compartilhar

Envie o endereço do site, ou `?musica=1001` no fim dele para abrir direto uma música. Os botões **Compartilhar** e **Convidar** geram o link e o QR code.

## Como a nota é calculada

- **Participação (60%)**: quanto você cantou durante a música. Quem canta tudo já passa de 60.
- **Afinação (25%)**: firmeza das notas e proximidade dos semitons.
- **Energia (15%)**: volume e variação da voz.

O YouTube não fornece a melodia original, então a nota não compara você com o cantor. Use fone de ouvido para o microfone não captar a música. O áudio não é gravado nem enviado. Com a câmera ligada, o karaokê pode tirar fotos para o mural; elas ficam só no aparelho e podem ser apagadas na tela inicial. Quem entra em uma turma pelo link dela divide o ranking, e as fotos só vão para o mural da turma se a pessoa disser que sim (`turma.js`, Firebase no plano grátis).

## Incluir músicas no catálogo

Acrescente uma linha no fim da lista em `songs.js`. As frases ficam no mesmo arquivo.

O tempo da letra de cada vídeo fica em `sincronia.js`. Se trocar o vídeo principal de uma música, apague ou refaça a linha dela nesse arquivo.
Músicas adicionadas pela tela e o ranking ficam salvos só no aparelho de quem usa, a não ser em uma turma.

## Hospedar no GitHub Pages

Em **Settings > Pages**, escolha **Deploy from a branch**, branch `main`, pasta `/ (root)`.

## Créditos

Vídeos: canais do YouTube, pelo player oficial. Letras: [LRCLIB](https://lrclib.net), carregadas na hora e não guardadas neste repositório. Fotos dos artistas: Wikimedia Commons, com link para autor e licença em cada música.
