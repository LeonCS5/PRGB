# Leitura da tablatura (rodada 21, F0 e F1)

Como o JSON bruto de uma tablatura vira as notas que o jogo toca, e como mexer nisso sem mudar o que já existe.

## O caminho

```
JSON bruto  →  parseRawTab  →  PrgbScore  →  deriveNormalizedTab  →  NormalizedSongTab (o jogo)
```

Tudo em `supabase/functions/_shared/score/`, para o app e a Edge Function lerem tabs do mesmo jeito.

- `parseRawTab.ts`: único lugar que toca chaves do JSON bruto. Lê compassos, tempos, compassos de fórmula e notas; calcula o tempo em milissegundos (float, na mesma ordem de somas de sempre) e, de lado, em ticks (1920 por semibreve, só metadado).
- `types.ts`: o `PrgbScore`, a tab **como escrita** (compassos, tempos, notas com as técnicas), antes de virar linha do tempo.
- `deriveTab.ts`: resolve ligaduras (a nota ligada alonga a anterior da corda), coloca as apojaturas antes do tempo, numera os ids e ordena. Aqui entrarão as opções das próximas fases.
- `../tabNormalizer.ts`: `normalizeTab` só encadeia os dois. O caminho de importação antigo e os tipos continuam.

## Teste dourado

`src/services/tabNormalizer.golden.test.ts` guarda em `src/services/golden/tabs.golden.txt` uma linha por tab: número de notas, duração, batidas e um hash do resultado completo. Cobre a demo, as 11 peças do repertório, as 3.339 variantes de exercício (um hash por exercício), 12 tabs brutas escritas à mão em `golden/rawCases.ts` e `normalizeSongMeta`.

Duas provas:

1. **Snapshot**: o resultado de hoje tem o mesmo hash que o parser antigo deu (o arquivo foi gerado antes da mudança).
2. **Diferencial**: `golden/legacyNormalizer.ts` é a cópia congelada do parser antigo; cada chamada ao parser durante o teste é refeita nele e comparada com `toStrictEqual` (pega até uma chave presente com `undefined`, que o hash ignora).

Travas explícitas, porque o servidor compara com elas: demo = 41 notas, 18.667 ms, 20.100 pontos máximos; Ode à Alegria (-200010) = 62 notas, 53.333 ms, 32.700.

Mudou de propósito a forma de ler? Rode `npx vitest run src/services/tabNormalizer.golden.test.ts -u`, olhe o diff do `.txt` e explique no commit por que cada linha mudou. Quando o snapshot sozinho bastar, apague `legacyNormalizer.ts` e o teste diferencial.

## Inspetor da tablatura (só em desenvolvimento)

`READ_KEYS` (`score/readKeys.ts`) lista as chaves do JSON bruto que o parser lê, por lugar na árvore. `score.test.ts` grava, com um Proxy, tudo o que o parser lê nas fixtures e falha se uma chave não estiver na lista (ou se a lista tiver uma que ninguém lê).

Para ver o que o provedor manda e a gente ignora:

1. `npm run dev`, abra o app e busque uma música no acervo (isso baixa a tab).
2. Aperte **Ctrl+Alt+I** (ou abra `?tela=inspetor-tab`).
3. O painel lista as chaves, as ignoradas primeiro (`UNREAD`), com contagem e tipos. **Copiar relatório** leva o texto.

O relatório só tem nomes de chaves, contagens e tipos. Nunca título, artista, letra nem notas. Fora do build de produção.

## O que vem depois (F2)

Ler o que ainda se ignora (repetições, voltas, vozes, anotações), sempre pelo `PrgbScore`. Antes, duas decisões: repetições linearizadas ou como escritas, e a política de vozes. Também: `countScorableNotes` conta notas de acorde (`chordMember`) que o julgamento ignora; o ranking só aceita conteúdo semeado (demo e Ode), então nada muda para ele enquanto esses dois não mudarem.
