# Estudos

Faixas fixas de 1 a 5 minutos feitas com os exercícios do PRGB, tocados um depois do outro com um compasso de pausa
entre eles. A pessoa escolhe e toca, como numa peça do repertório. Pedido do dono: exercícios de 15 segundos e sessões
que precisam ser montadas à mão cansam; os estudos têm de ficar na vitrine.

## Onde aparecem
- Página inicial: seção "Estudos: exercícios que viram música", logo abaixo do herói, com 4 estudos que tocam direto
  e o botão "Ver os N estudos" (`src/content/studies/showcase.ts`, para não carregar o catálogo na primeira página).
- Menu: "Estudos" em Praticar e em Músicas.
- Repertório: faixa no topo que leva aos estudos. Exercícios: link no cabeçalho.
- Tela própria (`StudyLibrary.tsx`, lazy, no cache offline): filtro por tipo e por nível.

## Tipos
- **Rotinas**: um dia de prática pronto, escolhido à mão (técnica, escala, acorde, ritmo).
- **Caminhos**: um tom só, passando pelas posições da pentatônica, pelas posições de três notas por corda, pelos modos,
  pelos arpejos, pelas progressões, pelo blues e pelas frases.
- **Completos**: uma escala de todos os jeitos de tocar, em 1 a 3 tons (o que couber em uns 3,5 minutos).
- **Volta pelo braço**: um exercício subindo de quarta em quarta, de 4 a 12 tons, até uns 2 minutos.
- **Suítes**: os exercícios de posição fixa de um grupo, em ordem (duas vezes cada quando o grupo é curto).

## Como funciona
- `src/content/studies/catalog.ts` guarda cada estudo como blocos `[exercício, tom, jeito]`. Foi gerado uma vez a partir
  do catálogo de exercícios e **não se regenera**: o código do estudo entra no id (`studyIds.ts`, de -110000 a -199999)
  e recordes e desafios guardam esse id. Estudo novo entra no fim, com código novo; um estudo nunca muda de blocos.
- `src/services/studies.ts` monta a tablatura: os compassos de cada bloco (`exerciseBlock` em `exercises.ts`) numa só
  tablatura bruta, cada bloco no próprio andamento, pelo mesmo parser. Julgamento e pontuação não mudaram.
- `tab.sections` diz onde cada bloco começa. A pista mostra a parte atual presa na linha de acerto e a próxima chegando
  ("A seguir: ..."), e o resultado mostra a porcentagem de acertos de cada parte, com a mais fraca em destaque
  (`components/studySections.ts`).
- Velocidade de 0,25× a 2× como em todo o jogo; recorde por velocidade. **Não vale para o ranking** (só o que está
  semeado no banco vale). Valer no ranking seria o próximo passo, com migration e o OK do dono.
- `studies.test.ts` confere que cada estudo monta, que a duração e o nível batem com o catálogo, que as notas são a soma
  dos exercícios e que as plaquinhas estão em ordem.

## Não testado
Guitarra real, a ordem e a dificuldade das rotinas com quem toca, Firefox, Safari, celular físico, leitor de tela.
