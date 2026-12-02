# Frases infinitas

Uma frase curta de blues ou rock aparece inteira na pista e repete sem parar, com a música esperando você tocar cada nota. É a categoria `frases` da biblioteca de exercícios ("Frases infinitas"). Nada nela vale recorde, desafio, estrela ou ranking.

## Como o jogo se comporta

- A fila da partida tem `endless: { lapsPerItem }` (`practiceSession.ts`). Com ela o `PracticeGame` liga o **modo treino** (travado: a frase sempre repete) e o **esperar a nota** (o jogador pode desligar).
- **Sem variar**: a fila tem um item e o jogo nunca termina. **Trocar de tom** (de quarta em quarta) ou **trocar de frase** (sorteia outra do mesmo grupo, no mesmo tom, nunca a mesma duas vezes seguidas): a fila tem 96 itens e, depois de 1, 2, 4 ou 8 voltas, o jogo deixa a música terminar em vez de virar a volta. O fim entrega ao próximo item pelo caminho normal de uma sessão (contagem de 3 s). O último item não troca mais.
- A contagem de voltas e o tempo tocado somam entre os itens (`endlessTotals`). Sair é pelo "Encerrar", que mostra o resumo ("Você tocou 12 voltas em 6 min 20 s").
- A partida infinita sempre conta como `jumped` e `speedChanged`, então só o tempo de ensaio da semana é registrado.

## Como escrever uma frase (`phraseLicks.ts`)

Cada nota diz a corda e quantos semitons está acima da tônica **na corda 6** (a casa dessa tônica muda com o tom). Assim o mesmo texto toca nos 12 tons.

```
5:7e    corda 5, 7 semitons acima da tônica, colcheia
6:3e^   o "^" é hammer-on ou pull-off (a nota anterior precisa ser da mesma corda, em outra casa)
4:10q/  o "/" é um slide para a nota seguinte, na mesma corda
2:22hb  "b" bend de um tom, "c" de meio tom (em notas de pelo menos uma semínima)
1:24hv  "v" vibrato; "m" palm mute
rq      pausa de semínima
```

Durações: `w` semibreve, `h` mínima, `d` semínima pontuada, `q` semínima, `e` colcheia, `x` semicolcheia, `t` colcheia de tercina, `l` a nota longa do shuffle (dois terços do tempo; um `t` depois fecha o tempo).

Posições da pentatônica menor, em semitons acima da tônica da corda 6: corda 6 `0 3`, corda 5 `5 7` (blue note `6`), corda 4 `10 12`, corda 3 `15 17` (blue note `18`), corda 2 `19 22`, corda 1 `24 27`. Na pentatônica maior, em volta da tônica: corda 6 `0 2 4`, corda 5 `4 7 9`, corda 4 `9 12 14`, corda 3 `14 16 19`, corda 2 `19 21`, corda 1 `24 26 28`; a terça menor passa em `3`, `15` e `27`.

Regras (os testes conferem): a frase tem compassos inteiros e pelo menos dois; usa só notas da escala do modo (blues menor ou blues maior) em todos os tons; cabe no braço (casas de 0 até a última do nível); não começa com pausa; ligados e slides têm a nota de apoio na mesma corda.

Para acrescentar uma frase: escolha um código novo (a partir de 318; **nunca renumere nem reaproveite**, recordes e links guardam o id), acrescente-a em `LICKS` e rode os testes. O teste dourado (`tabNormalizer.golden.test.ts`) vai pedir a atualização do snapshot: confira que só aparecem linhas novas `exercise <código>` e a linha do total.
