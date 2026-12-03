# Direção de arte do PRGB: "Lambe-lambe"

**Norte: o cartaz do seu show, colado na parede.** O PRGB é o lugar onde quem toca guitarra monta o próprio show: cartaz serigrafado em duas tintas, ingresso, setlist presa com fita crepe, carimbo. É música sem fingir ser um equipamento: não há amplificador, braço de guitarra, pedal, knob nem LED (recusados pelo dono), e não há neon de fliperama (essa é a identidade do Riffhero). O que o jogo desenha na pista não muda.

## Por que esta direção
- Cartaz e setlist são o que a pessoa já associa a tocar; o dono pediu para manter a setlist.
- Funciona com formas chapadas, tipografia e pontos: nenhuma foto, nenhum download de imagem, e os seis temas repintam tudo, porque cada cor vem dos tokens.
- Tem textura e hierarquia fortes sem brilho: o laranja continua sendo a ação, o ciano continua sendo as notas.

## Paleta (tokens de `src/index.css`; nenhum valor novo de tema)

| Papel no cartaz | Token | Uso |
|---|---|---|
| Parede (fundo) | `ink-950` | página |
| Papel | `ink-900` / `ink-850` | cartazes, folhas, diálogos |
| Papel levantado | `ink-800` | hover, selos |
| Fio de corte | `ink-700` / `ink-600` | contornos |
| Tinta 1 (ação) | `amp-400` (300 claro, 600 sombra) | botão principal, ingresso, deslocamento de impressão |
| Tinta 2 (notas) | `signal-400` / `signal-300` | notas, ondas, segunda ação |
| Letra | `ink-100`, `ink-200`, `ink-300` | texto |
| Fita crepe | `ink-100` a 16% | prende cartazes |
| Tintas das seções | `string-1` a `string-6` | identidade de categoria, peça e etapa (as seis cores das cordas, iguais em todos os temas) |

## Tipografia
Locais, OFL, em `public/fonts`, sem CDN (a CSP proíbe).

| Papel | Fonte | Token |
|---|---|---|
| Cartaz: manchetes, títulos de tela e de seção, números grandes | **Anton** 400 | `--font-poster` (`font-poster`) |
| Títulos de cartão, HUD | Space Grotesk | `--font-display` |
| Texto | Inter | `--font-sans` |
| Números, rótulos técnicos | JetBrains Mono | `--font-mono` |

Anton só em caixa alta e em tamanho grande (a partir de 1.25rem). Nas tipografias "Moderna" e "Técnica" da Aparência, `--font-poster` volta a ser a fonte de título escolhida: a escolha do jogador vale mais que o cartaz.

## Marca
A palheta com a onda (já existente) continua. A **palheta** vira também o formato dos números e emblemas: etapa da trilha, passo de preparo, emblema de cada tela e as conquistas ("palhetas").

## Componentes (classes em `src/styles/poster.css`, peças em `src/components/poster.tsx`)

| Peça | O que é |
|---|---|
| `.poster` | cartaz: papel com retícula, fio de corte, sombra chapada deslocada (a "segunda impressão"); variantes `-ink`, `-signal` |
| `.tape` | pedaço de fita crepe no topo de um cartaz |
| `.stamp` | carimbo: rótulo com contorno duplo, levemente girado |
| `.ticket` | ingresso: botão grande com picote e canhoto; `-primary`, `-signal`, `-ghost` |
| `.btn-ink` | botão comum de ação (laranja chapado com lábio de impressão) |
| `.card-print` | cartão de conteúdo com faixa de tinta (`--ink-card`) e número |
| `PickBadge` | número ou ícone dentro da palheta |
| `PosterHeader` | cabeçalho de tela: manchete, emblema, ondas impressas |
| `SectionTitle` | número da faixa, título em Anton e fio |
| `.setlist` | folha de setlist: borda de tinta no topo, linhas numeradas, fita |

## Ilustração
Tudo em SVG inline, desenhado com os tokens: **ondas** de corda vibrando (curvas senoidais em duas tintas com deslocamento de registro), **discos** de retícula e **raios** de impressão. Nunca trastes, cordas em grade, caixas, botões giratórios ou luzes. A prévia do herói é a pista do jogo, impressa como um cartaz preso com fita.

## Movimento
Curto e físico: o cartaz sobe 3 px sob o ponteiro, o ingresso afunda ao clicar, o diálogo e a folha entram em 180 ms, a onda do carregamento anda. Só `transform` e `opacity`. Tudo desligado por `prefers-reduced-motion` e por "efeitos desligados" na Aparência.

## Acessibilidade
- Alvos de 44 px; foco visível (`signal-400`, 2 px).
- Menus com setas, Home, End, Esc; `aria-expanded`, `role="menu"`; o Voltar do navegador fecha o menu ou a folha.
- A decoração é `aria-hidden`; nenhum estado depende só de cor.

## Contraste (WCAG AA, conferido por `scripts/poster-contrast.test.ts`)

| Par | Tokens | PRGB Original | Pior dos seis temas | Mínimo |
|---|---|---|---|---|
| texto no fundo | `ink-100` / `ink-950` | 17.35:1 | 14.74:1 | 4.5:1 |
| texto no cartaz | `ink-100` / `ink-900` | 16.61:1 | 12.56:1 | 4.5:1 |
| texto suave no cartaz | `ink-200` / `ink-900` | 13.29:1 | 11.14:1 | 4.5:1 |
| texto discreto no fundo | `ink-300` / `ink-950` | 9.65:1 | 9.65:1 | 4.5:1 |
| texto discreto no cartaz | `ink-300` / `ink-900` | 9.24:1 | 8.87:1 | 4.5:1 |
| texto discreto no cartão levantado | `ink-300` / `ink-850` | 8.88:1 | 8.17:1 | 4.5:1 |
| letra do ingresso e do botão (tinta 1) | `ink-950` / `amp-400` | 9.56:1 | 8.06:1 | 4.5:1 |
| letra do botão sob o ponteiro | `ink-950` / `amp-300` | 12.32:1 | 10.24:1 | 4.5:1 |
| manchete laranja no fundo | `amp-400` / `ink-950` | 9.56:1 | 8.06:1 | 4.5:1 |
| laranja claro no cartaz | `amp-300` / `ink-900` | 11.80:1 | 8.72:1 | 4.5:1 |
| ciano no cartaz | `signal-300` / `ink-900` | 14.80:1 | 9.97:1 | 4.5:1 |
| selo "online" no menu | `ink-950` / `signal-400` | 13.00:1 | 8.51:1 | 4.5:1 |
| porcentagem de precisão | `hit` / `ink-900` | 11.24:1 | 8.90:1 | 4.5:1 |
| tinta da corda 1 no cartão | `string-1` / `ink-900` | 8.69:1 | 6.88:1 | 3:1 |
| tinta da corda 2 no cartão | `string-2` / `ink-900` | 14.80:1 | 11.71:1 | 3:1 |
| tinta da corda 3 no cartão | `string-3` / `ink-900` | 5.95:1 | 4.70:1 | 3:1 |
| tinta da corda 4 no cartão | `string-4` / `ink-900` | 11.24:1 | 8.90:1 | 3:1 |
| tinta da corda 5 no cartão | `string-5` / `ink-900` | 12.57:1 | 9.95:1 | 3:1 |
| tinta da corda 6 no cartão | `string-6` / `ink-900` | 9.15:1 | 7.24:1 | 3:1 |

## Limites
- Peso da primeira visita (gzip, medido no build): JavaScript pré-carregado de 177,7 para 184,2 kB e CSS de 16,4 para 20,3 kB, mais a fonte Anton (18,6 kB em woff2, uma vez, em cache). O total de JavaScript foi de 378,4 para 387,3 kB.
- No placar durante o jogo os números continuam na mono: o zero da Anton parece um retângulo em corpo pequeno.

Não testado: leitor de tela, Firefox, Safari, celular físico, daltonismo simulado, contraste visual dos seis temas além dos pares medidos, guitarra real.
