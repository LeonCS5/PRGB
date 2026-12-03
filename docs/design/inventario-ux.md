# PRGB: inventário de UX e arquitetura de informação

Base: publicada = `PRGB` main `bda56d4`; proposta anterior = `PRGB-claude`, branch `claude/design-prgb` (`b76b251`). Levantado por leitura de código e das capturas em `docs/design-antes-depois/`. Nada foi executado: larguras, alturas e contagem de cliques são do código ou são metas, a medir.

## 0. Diagnóstico

1. **O menu só existe na landing.** `HeaderNav` e `TabBar` são montados dentro do ramo da landing em `App.tsx`. Em Trilha, Exercícios, Repertório, Progresso, Sessão, Aparência e Acordes só há "voltar".
2. **Dupla não está no menu.** Local e online ficam atrás de "Modos", que é uma âncora (`#modos`) para o meio da landing. No celular nem "Modos" existe.
3. **Menu incompleto**: sem Dupla, Play Free, Sessão, Acordes e Frases.
4. **A barra de abas é um subconjunto** (`SiteNav.tsx`, `TabBar`): Exercícios, Repertório, Buscar, Conectar/Áudio, Ranking, Guia. Sem Trilha e sem Modos.
5. **Em 1366 px os utilitários são só ícones** (Guia, Progresso, Aparência, Conta, Apoiar): os rótulos aparecem a partir de 1536 px (`2xl`).
6. **Recordes** só existem como seção da landing, e só com histórico. Baixar/apagar dados mora dentro dela (e na Política).
7. **A branch** somou uma faixa "Acesso rápido" que repete o menu, em vez de corrigir o menu.

Condições usadas abaixo: **R** = ranking configurado (Supabase); **A** = acervo ligado (`VITE_ACERVO_ENABLED != false`); **H** = há histórico neste navegador; **U** = há última música salva; **C** = link `?desafio=` válido.
Caminhos: **Topo** = cabeçalho ≥1024 px; **Mob** = cabeçalho <1024 px; **Abas** = barra inferior <1024 px; **LP** = landing; **Guia** = botão "Abrir isto agora" do `WelcomeTour` (`tourSteps.ts`).

## 1. Inventário (versão publicada)

Caminhos de código relativos a `src/`.

### 1.1 Começar e tocar

| ID | Funcionalidade | Código | Como se chega hoje | Cond. | Problema de descoberta |
|---|---|---|---|---|---|
| F01 | Tocar agora (demo) | `services/demoSong.ts`, `App.handleLoadDemo` | LP herói; Guia; `?demo` | | |
| F02 | Continuar última música | `context/preferences.ts`, `App.handleContinue` | LP herói; "Tentar novamente" no erro | U (acervo exige A) | Só na LP |
| F03 | Trilha (16 etapas, estrelas, "Continue daqui") | `components/TrailScreen.tsx`, `services/trail.ts` | Topo; LP; Guia | | Fora das Abas |
| F04 | Sessão a partir de uma etapa ou por tempo | `TrailScreen` > `SessionScreen` | dentro da Trilha | | |
| F05 | Biblioteca de exercícios: categorias, tom, jeito de tocar | `components/ExerciseLibrary.tsx` | Topo; Abas; LP (linha, "Ver todos", 10 categorias); Progresso vazio; Guia; "Mudar exercício" no jogo e no resultado | | |
| F06 | Todas as variações em sequência (3/6/12 tons) | `ExerciseLibrary` | opção no topo da biblioteca | | Enterrada, sem entrada própria |
| F07 | Frases infinitas (trocar tom/frase, voltas, "Trocar agora") | `ExerciseLibrary` (`EndlessControls`), `services/endlessPhrases.ts` | LP (cartão e categoria); biblioteca > categoria; Guia | | Fora do menu |
| F08 | Sessão de prática (etapa / tempo / à mão; tons e jeitos) | `components/SessionScreen.tsx` | LP; Exercícios ("Montar sessão"); Trilha; Guia | | Fora do menu |
| F09 | Treino de acordes: treino, desafio 30/60/90 s, dificuldade, ordem, marcas | `components/ChordTrainer.tsx` | LP; Guia | | Fora do menu |
| F10 | Repertório próprio (peças, "vale para o ranking", "em revisão") | `components/RepertoireLibrary.tsx`, `content/songs/` | Topo; Abas; LP; Guia; "Mudar música" no jogo | | |
| F11 | Buscar no acervo (solo), escolher faixa, recorde por faixa | `components/SongSearchModal.tsx`, `TrackSelector.tsx` | Topo; Abas; LP (herói e cartão); Repertório; "Mudar música"; Guia | A | Chama `getUserMedia` ao abrir |
| F12 | Ver ranking de uma faixa do acervo | `SongSearchModal` | resultado > faixa | A+R | |
| F13 | Play Free (nota, afinação, corda, casa, nível, histórico, limpar) | `components/FreePlay.tsx` | LP "Modos de jogo"; Guia | | Fora do menu |
| F14 | Dupla no mesmo computador (assistente: conexão, nomes, música) | `components/DuoSetupModal.tsx` | LP "Modos"; busca > alternador Solo/Dupla; Guia | 2 canais | Fora do menu; "Topo > Modos" só rola a página |
| F15 | Dupla online: criar/entrar com código, copiar, faixa, pronto, início, revanche, sair | `components/RoomModal.tsx`, `OnlinePracticeGame.tsx`, `OnlineHud.tsx`, `OnlineResultPanel.tsx` | LP "Modos" (3º cartão); Guia; "Voltar para a sala" | R + conta | Escondida: abaixo da dobra, sem item de menu |

### 1.2 Dentro do jogo (`PracticeGame.tsx` salvo indicação)

| ID | Funcionalidade | Onde está | Cond. / problema |
|---|---|---|---|
| J01 | Tocar/pausar, reiniciar, posição, tempo | rodapé; Espaço | posição travada no ranking e online |
| J02 | Contagem e "Pular contagem"; "Continuar agora" | sobre a pista | |
| J03 | Velocidade 0,25× a 2×; espaçamento (Auto/manual) | `GameScaleControls.tsx`; setas | |
| J04 | Esperar a nota | grupo Prática (no celular, "Mais") | só solo; pouco visível em telas pequenas |
| J05 | Metrônomo (M), Som das notas (N) | grupo Prática / "Mais" | |
| J06 | Modo treino; Só o trecho (`[` `]` `L`), encaixar no compasso | rodapé | oculto na dupla online |
| J07 | Áudio, PRGB Amp, ouvir minha guitarra | "Som e guitarra" / "Mais" | |
| J08 | Aparência rápida (A) e tela cheia sem perder a partida | `QuickAppearancePanel.tsx` | |
| J09 | Afinador ao vivo (1 ou 2), aviso de rota, "Conectar guitarra(s)" | cabeçalho e pista | dupla no celular esconde afinadores |
| J10 | Placar, combo, meta do desafio, placar da equipe | `GameHud.tsx` | |
| J11 | Ranking: automático, ligar, entrar, tentar de novo, tocar sem ranking | rodapé | R + conteúdo rankeável (demo, Ode) |
| J12 | Mudar música/exercício; próximo, trocar agora, encerrar sessão | cabeçalho | |
| J13 | Reportar problema; Minha conta | "Mais" > Ajuda e conta | conta exige R |
| J14 | Sair com confirmação (botão, Voltar) | cabeçalho, `context/backGuard.ts` | |
| J15 | Legenda da 1ª partida e das técnicas | sobre a pista | some em altura ≤640 px |
| J16 | Aviso "Gire o celular" / "Tocar assim mesmo" | `RotateNotice.tsx` | celular em pé |
| J17 | Resultado: pontos, precisão, combo, Perfeito/Bom/Errou, recorde pessoal | `ResultPanel.tsx` | |
| J18 | Tocar de novo; escolher outro; ver ranking | `ResultPanel` | placar da Ode **só** é alcançável aqui |
| J19 | Desafiar um amigo / responder (apelido, compartilhar, copiar) | `ChallengeSharePanel.tsx` | só no resultado: ninguém sabe que existe |
| J20 | Estrelas, palhetas e semana no resultado | `ProgressSummary.tsx` | |
| J21 | Sugestão do teste de latência | `ResultPanel` | muitos "Bom" e sem ajuste |
| J22 | Resumo final da sessão | `SessionStrip.tsx` | |
| J23 | Resultado da dupla local e online; voltar à sala | `ResultPanel`, `OnlineResultPanel.tsx` | |

### 1.3 Guitarra, áudio e timbre

| ID | Funcionalidade | Código | Como se chega hoje | Problema |
|---|---|---|---|---|
| S01 | Conectar áudio / estado | `context/AudioSessionContext.tsx` | Topo (chip); Abas; LP; Guia; jogo; Play Free; Acordes; aviso de erro | |
| S02 | Painel de áudio: entrada, saída, canal 1/2/mono, medidor, caminho do som, atraso medido, buffer, compensação, ganho, gate, detecção guiada | `AudioSettingsModal.tsx`, `AudioRoutePanel.tsx`, `AudioRouting.tsx` | os de S01 | Painel muito denso |
| S03 | Afinador (parado) | `AudioSettingsModal` | dentro do painel, no fim | "Afinar" não tem nome em menu nenhum |
| S04 | Monitor ligar/desligar, volume, 3 presets | `AudioSettingsModal` | painel | |
| S05 | Rack do PRGB Amp: presets, ganho, EQ, presença, volume, gabinete, gate, reverb | `AmpRack.tsx` | LP "Timbre do amp"; painel; jogo; Play Free; Guia | Fora do menu |
| S06 | Modelo neural `.nam` e IR `.wav` | `NeuralAmpSection.tsx` | dentro do rack | Enterrado |
| S07 | Teste de latência | `LatencyTest.tsx` | LP; painel; resultado; Guia | |
| S08 | Gravar um teste (gravar, parar, descartar, exportar .zip; selo flutuante) | `TestRecorderPanel.tsx`, `TestRecorderBadge.tsx` | painel de Áudio; selo | Só pelo painel (aceitável) |
| S09 | "Última nota ouvida" | `App.LandingPitch` | LP, com áudio | |

### 1.4 Progresso, ranking, conta, desafios

| ID | Funcionalidade | Código | Como se chega hoje | Cond. | Problema |
|---|---|---|---|---|---|
| P01 | Meu progresso: nível, semana, meta 3/5/7, palhetas, conteúdo tocado | `ProgressScreen.tsx` | Topo/Mob (ícone); Guia | | Ícone sem rótulo até 1536 px |
| P02 | Seus recordes (5 últimas, recorde) | `LocalRecords.tsx` | LP, rolando até o fim | H | Sem menu; invisível sem histórico |
| P03 | Baixar / apagar dados locais | `LocalDataControls.tsx` | LP (dentro dos recordes); Política | | Escondido sem histórico |
| P04 | Ranking: placar semana/geral, "sua posição" | `LeaderboardModal.tsx` | Topo; Abas; Guia | R | Menu abre **só** o placar da demo |
| P05 | Entrar no ranking (18+, consentimento, CAPTCHA, apelido) | `RankingEntryModal.tsx`, `CaptchaField.tsx` | Topo/Mob (ícone); placar; jogo | R | Ícone de pessoa sem rótulo |
| P06 | Minha conta: trocar apelido, reaceite, exportar, excluir | `RankingAccountModal.tsx`, `DeleteAccountConfirm.tsx` | ícone no Topo/Mob; "Mais" do jogo | R + conta | Idem |
| P07 | Desafio recebido (aceitar / agora não) | `ChallengeCard.tsx` | LP via link | C | |

### 1.5 Aparência, ajuda, legal, sistema

| ID | Funcionalidade | Código | Como se chega hoje |
|---|---|---|---|
| V01 | Aparência: temas, presets, interface/letra, notas e cordas, técnicas, sombra-guia, efeitos, fundo, acessibilidade, sons de acerto, restaurar, preview | `AppearanceScreen.tsx`, `components/appearance/` | Topo/Mob (ícone); jogo; Guia |
| V02 | Guia (primeira visita e sob demanda) | `WelcomeTour.tsx` | Topo; Mob; Abas; rodapé (4 entradas); abre sozinho 1 vez |
| V03 | Reportar problema | `FeedbackModal.tsx` | rodapé; jogo; Play Free |
| V04 | Privacidade, Termos | `LegalPage.tsx`, `context/legalRoute.ts` | rodapé; aviso de armazenamento; consentimento |
| V05 | Licenças | `/licencas-terceiros.md` | rodapé |
| V06 | Contato (e-mail só no clique) | `ContactEmail.tsx`, `content/contact.ts` | rodapé; textos legais |
| V07 | Apoiar o projeto | `App.tsx` | Topo/Mob (coração); LP; rodapé |
| V08 | Aviso de armazenamento, aviso "dados apagados" | `StorageNotice.tsx`, `App.tsx` | LP |
| V09 | Explicação do produto: prévia da pista, "O que você precisa", "Como funciona" | `App.tsx` / `Landing.tsx` | LP |
| V10 | PWA/offline, 404, recuperação de erro, "Tentar de novo" de chunk, título por tela, pular para o conteúdo | `public/sw.js`, `NotFound.tsx`, `ErrorBoundary.tsx`, `OnDemand.tsx` | automáticos |

(`DevTabInspector` e `?tela=` são só de desenvolvimento; ficam fora.)

## 2. Redundâncias

### 2.1 O que a landing repete

| Destino | No menu do topo | Nas abas | Vezes na LP publicada | Vezes na LP da branch |
|---|---|---|---|---|
| Trilha | sim | **não** | 1 | 2 (chip + caminho) |
| Exercícios | sim | sim | 3 (linha, "Ver todos", categorias) | 3 |
| Repertório | sim | sim | 1 (2 sem acervo) | 2 (chip + setlist) |
| Buscar | sim | sim | 2 | 2 |
| Ranking | sim | sim | 0 | 1 (chip) |
| Conta | ícone | ícone no cabeçalho | 0 | 1 (chip) |
| Áudio | chip | sim | 2 (Conectar + Áudio e afinador) | 2 |
| Guia | ícone | sim (e no cabeçalho) | 1 (rodapé) | 1 |
| Apoiar | ícone | cabeçalho | 2 | 2 |
| Play Free / Dupla local / online | **não** | **não** | 1 cada | 2 cada (chip + lista) |

### 2.2 No celular, só pela landing (ou pelo Guia)

Trilha, Continuar, Play Free, **Dupla local**, **Dupla online**, Sessão, Treino de acordes, Frases infinitas, Timbre do amp (ou painel de Áudio), Recordes, Baixar/apagar dados (ou Política), Reportar problema (ou jogo/Play Free), Privacidade/Termos/Licenças/Contato, desafio recebido. E, como a barra de abas só existe na landing, de qualquer outra tela é preciso voltar antes.

## 3. Arquitetura proposta

### 3.1 Princípios

1. O menu leva a **tudo** e existe em todas as telas de navegação (landing, Trilha, Exercícios, Repertório, Progresso, Sessão, Aparência, configuração do Treino de acordes, legal). Some apenas no jogo, no Play Free, na dupla em andamento e na rodada de acordes.
2. A landing **não tem faixa de atalhos**: ela mostra o seu momento e vende o conteúdo (caminho, setlist, dupla).
3. Mesmos nomes no menu, nas abas, nos títulos e no Guia.
4. Nada some por falta de condição sem explicação: sem histórico, "Recordes" mostra o estado vazio; sem R, somem Ranking, Conta e Online (como hoje); sem A, some Buscar.

### 3.2 Menu do topo (≥1024 px)

`PRGB · Praticar ▾ · Músicas ▾ · Dupla ▾ · Play Free · Ranking · Progresso        [● Áudio ▾] [Aparência] [Conta] [⋯]`

| Item | Conteúdo do painel (cada linha: nome + 1 frase) |
|---|---|
| Praticar ▾ | Trilha; Exercícios (com as 10 categorias); Frases infinitas; Sessão de prática; Treino de acordes |
| Músicas ▾ | Repertório (Setlist da casa); Buscar músicas (experimental) [A] |
| Dupla ▾ | No mesmo computador; Online, com código [R]. O botão do menu leva selo "online" quando R |
| Play Free | direto |
| Ranking [R] | direto; o placar ganha seletor entre o conteúdo rankeável (demo, Ode) (**novo, pequeno**) |
| Progresso | direto; a tela ganha as abas **Resumo / Recordes / Seus dados** (**novo**: recordes e dados mudam para cá) |
| ● Áudio ▾ | Conectar/estado; Áudio e afinador; Timbre do amp; Teste de latência; Gravar um teste |
| Aparência | ícone + rótulo em ≥1280 px |
| Conta [R] | "Entrar" ou "Minha conta", sempre com texto |
| ⋯ Mais | Guia; Reportar problema; Apoiar; Privacidade; Termos; Licenças; Contato |

Entre 1024 e 1279 px, Play Free entra em Praticar e Aparência entra em ⋯. Dupla, Ranking e Conta nunca viram só ícone nem somem. Verificar no navegador se os rótulos cabem em 1024 e 1366.

### 3.3 Celular e tablet (<1024 px)

Cabeçalho: `PRGB (início) ........ [● Áudio] [Conta ou, sem R, Aparência]`
Barra de abas, 5 itens com texto: **Praticar · Músicas · Dupla · Ranking · Mais** (sem R: Ranking dá lugar a **Progresso**).

| Aba | Abre (folha inferior, `ModalFrame`) |
|---|---|
| Praticar | Trilha, Exercícios, Frases infinitas, Sessão, Treino de acordes, Play Free |
| Músicas | Repertório, Buscar músicas |
| Dupla | No mesmo computador, Online |
| Ranking | placar direto |
| Mais | Meu progresso, Recordes, Aparência, Conta; Áudio e afinador, Timbre do amp, Teste de latência, Gravar um teste; Guia, Reportar problema, Apoiar, Privacidade, Termos, Licenças, Contato |

### 3.4 Onde fica cada funcionalidade

| ID | Funcionalidade | Desktop | Celular |
|---|---|---|---|
| F01 | Tocar agora | LP herói | LP herói |
| F02 | Continuar | LP herói (botão principal) e 1ª linha de Praticar ▾ | LP herói e folha Praticar |
| F03 | Trilha | Praticar ▾; LP caminho | Praticar; LP caminho |
| F04 | Sessão por etapa/tempo | dentro da Trilha | idem |
| F05 | Exercícios | Praticar ▾ (com categorias) | Praticar > Exercícios |
| F06 | Todas as variações | Exercícios, controle no topo | idem |
| F07 | Frases infinitas | Praticar ▾; LP "Outros jeitos" | Praticar |
| F08 | Sessão | Praticar ▾; LP "Outros jeitos"; Exercícios | Praticar; LP |
| F09 | Treino de acordes | Praticar ▾; LP "Outros jeitos" | Praticar; LP |
| F10 | Repertório | Músicas ▾; LP Setlist | Músicas; LP Setlist |
| F11 | Buscar | Músicas ▾; LP Setlist (campo "Buscar uma música…"); Repertório | Músicas; LP Setlist |
| F12 | Ranking de faixa do acervo | busca > faixa | idem |
| F13 | Play Free | item do topo | Praticar |
| F14 | Dupla local | Dupla ▾; LP faixa Dupla | aba Dupla; LP |
| F15 | Dupla online | Dupla ▾; LP faixa Dupla | aba Dupla; LP |
| J01-J06, J08-J10, J12, J14-J16 | controles do jogo | barra do jogo (sem mudança) | barra do jogo e "Mais" |
| J07 | áudio e amp no jogo | grupo "Som e guitarra" | "Mais" |
| J11 | ranking na partida | barra do jogo | idem |
| J13 | reportar, conta no jogo | "Ajuda e conta" | "Mais" |
| J17-J23 | resultado, desafiar, ver ranking, resumos | painel de resultado | idem |
| J19 (descoberta) | desafiar um amigo | resultado + linha "Desafiar" em cada recorde, se o recorde for 1× (**novo, opcional**) | idem |
| S01 | conectar/estado | chip ● Áudio; LP Prepare | chip no cabeçalho; LP |
| S02 | painel de áudio | Áudio ▾ | chip; Mais |
| S03 | afinador | Áudio ▾ "Áudio e afinador" (abre rolado no afinador) | chip; Mais |
| S04 | monitor, volume, presets | painel de áudio | idem |
| S05, S06 | amp, `.nam`/IR | Áudio ▾ > Timbre; LP Prepare | Mais > Timbre; LP |
| S07 | latência | Áudio ▾; LP Prepare; resultado | Mais; LP; resultado |
| S08 | gravar teste | Áudio ▾; painel; selo | Mais; painel; selo |
| S09 | última nota | LP Prepare | idem |
| P01 | progresso | item Progresso | Mais (aba própria sem R) |
| P02 | recordes | Progresso > Recordes; LP "Seu momento" (3) | Mais > Recordes; LP |
| P03 | baixar/apagar dados | Progresso > Seus dados; Política | Mais > Meu progresso; Política |
| P04 | ranking | item Ranking | aba Ranking |
| P05, P06 | entrar, minha conta | botão Conta | botão no cabeçalho; Mais |
| P07 | desafio recebido | LP, faixa compacta no topo | idem |
| V01 | aparência | botão Aparência; jogo | Mais; jogo |
| V02 | guia | ⋯ Mais; rodapé | Mais; rodapé |
| V03 | reportar | ⋯ Mais; rodapé; jogo; Play Free | Mais; rodapé; jogo |
| V04-V06 | legal, licenças, contato | rodapé; ⋯ Mais | rodapé; Mais |
| V07 | apoiar | ⋯ Mais; rodapé | Mais; rodapé |
| V08 | avisos | LP, em fluxo | idem |
| V09 | explicação | LP herói (prévia + "O que você precisa"); Guia | idem, prévia abaixo dos botões |
| V10 | sistema | sem mudança | sem mudança |

### 3.5 Landing: 5 blocos, nesta ordem

1. **Herói**: título; Continuar [U] + Tocar agora; **faixa "Toque em dupla"** com dois botões (No mesmo computador / Online [R]) e uma frase; prévia da pista à direita; "O que você precisa" em 2 linhas. Buscar sai do herói.
2. **Seu momento** [H]: últimas 3 jogadas com recorde, estrelas da semana, "Ver recordes e progresso". Sem H, o bloco não aparece.
3. **Trilha**: o caminho das etapas (mantido), com "Continue daqui". Abaixo, categorias em chips (só desktop) e a linha "Outros jeitos de praticar": Frases, Sessão, Acordes.
4. **Setlist da casa** (mantida): 5 peças **clicáveis** (tocar direto, hoje são só texto), "Repertório completo" e o campo "Buscar uma música…" [A].
5. **Prepare a guitarra**: os 4 passos numerados com estado; com áudio conectado e latência salva, vira uma linha.

Rodapé: aviso de não afiliação, legal, contato, Guia, Reportar, Apoiar.

Saem da landing: "Acesso rápido", "Modos de jogo", "Menos ajustes. Mais música.", "Como funciona", banner de apoio, lista longa de recordes e botões de dados. **Decisão do dono**: cortar "Como funciona" (o conteúdo fica no Guia e em "O que você precisa") ou mantê-lo como 4 linhas curtas.

### 3.6 Wireframe 1366x768

```
┌──────────────────────────────────────────────────────────────────────────────────────┐
│ PRGB  Praticar▾ Músicas▾ Dupla▾ Play Free Ranking Progresso  ●Áudio▾ ◐Aparência 👤Entrar ⋯│ 64
├──────────────────────────────────────────────────────────────────────────────────────┤
│ [Desafio: Ana fez 12.345 em ... ] [Aceitar] [Agora não]          (só com ?desafio=)  │
│ Guitarra de verdade.                     ┌──── prévia da pista ───────────────┐      │
│ Direto no navegador.                     │ e ─────────●──────────             │      │
│ [▶ Continuar: Ode] [▶ Tocar agora]       │ ...  linha de acerto, Perfeito!    │      │
│ ┌ TOQUE EM DUPLA ──────────────────────┐ │                                    │      │
│ │ [👥 No mesmo computador] [📶 Online] │ └────────────────────────────────────┘      │
│ └──────────────────────────────────────┘  Precisa: guitarra + interface USB + fones  │
├──────────────── dobra ───────────────────────────────────────────────────────────────┤
│ SEU MOMENTO  Última: ... 10.400 · 95%  |  ...  |  ...        Recordes e progresso →  │
├──────────────────────────────────────────────────────────────────────────────────────┤
│ TRILHA  154 exercícios, um caminho                              [Continue daqui]     │
│ (1)────(2)────(3)────(4)────(5)────… mais 11                                         │
│ [Aquec.][Técnicas][Pentat.][Escalas][Arpejos][Acordes][Progr.][Ritmo][Braço][Frases] │
│ Outros jeitos: [∞ Frases infinitas] [☰ Sessão de prática] [▦ Treino de acordes]      │
├──────────────────────────────────────────┬───────────────────────────────────────────┤
│ SETLIST DA CASA                  10 peças│ PREPARE A GUITARRA                        │
│ 01 Ode à Alegria                      ▶  │ ① Conectar áudio                          │
│ 02 Greensleeves                       ▶  │ ② Áudio e afinador                        │
│ 03 …  04 …  05 …                         │ ③ Timbre do amp                           │
│ [Repertório completo] [🔍 Buscar uma…]   │ ④ Teste de latência                       │
├──────────────────────────────────────────┴───────────────────────────────────────────┤
│ aviso de não afiliação · Privacidade Termos Licenças Contato Guia Reportar Apoiar    │
└──────────────────────────────────────────────────────────────────────────────────────┘
```

### 3.7 Wireframe 390x844

```
┌────────────────────────────────────┐
│ PRGB              [●Áudio] [👤]    │
├────────────────────────────────────┤
│ Guitarra de verdade.               │
│ Direto no navegador.               │
│ [▶ Continuar · Ode à Alegria     ] │
│ [▶ Tocar agora · ~20 s           ] │
│ Toque em dupla                     │
│ [👥 Mesmo PC]      [📶 Online]     │
│ Precisa: guitarra, interface, fones│
├──────────── (resto rola) ──────────┤
│ prévia da pista                    │
│ SEU MOMENTO (3 linhas) →           │
│ TRILHA: etapas 2x3, Continue daqui │
│ Frases · Sessão · Acordes (3 linhas)│
│ SETLIST DA CASA (5) [Repertório]   │
│ [🔍 Buscar uma música]             │
│ PREPARE A GUITARRA 2x2             │
│ rodapé                             │
├────────────────────────────────────┤
│ Praticar Músicas  Dupla  Ranking Mais│
└────────────────────────────────────┘
```

## 4. Critérios de aceitação

Medidos com R e A ligados, histórico semeado, aviso de armazenamento dispensado, sem desafio, salvo indicação.

1. **Alcance**: toda funcionalidade F, S, P e V acionável pelo jogador está a **≤2 cliques/toques** do menu ou das abas, de qualquer tela de navegação (exceções internas: F04, F06, F12, S04, S06 a ≤3; J são do jogo).
2. **Dupla**: "Dupla" é rótulo de texto no menu e nas abas; em 1366x768 e 390x844 os botões "No mesmo computador" e "Online" estão inteiros na primeira dobra; sem R, só o local, sem buraco.
3. Dupla local e online abrem em ≤2 cliques a partir de Trilha, Exercícios, Repertório e Progresso.
4. **Buscar, Ranking, Conta, Recordes, Progresso**: ≤2 toques em 390 px; Ranking e Conta visíveis em 1 clique no desktop.
5. Nenhum botão de navegação apenas com ícone em ≥1280 px, exceto "⋯" (com `aria-label`).
6. Nenhum bloco da landing é uma lista de links igual ao menu (sem "Acesso rápido").
7. **Altura da landing**: ≤2200 px em 1366x768 e ≤3400 px em 390x844 (publicada: 4115 px no desktop; branch: 3456 px; celular não medido).
8. Sem rolagem horizontal em 320, 390, 768, 1024, 1366 e 1920 px; alvos ≥44 px; abas legíveis em 320 px.
9. Voltar do navegador fecha uma camada por vez; trocar de seção pelo menu **substitui** a tela (não empilha); folhas e painéis fecham com Esc e Voltar; foco devolvido.
10. A barra de abas não cobre conteúdo nem o último botão de nenhuma tela; some no jogo, Play Free, dupla e rodada de acordes.
11. Primeira visita: o Guia e o aviso de armazenamento continuam como hoje; `TourActionId` segue abrindo os mesmos destinos.
12. Um e2e percorre a tabela 3.4 em 1366x768 e 390x844 (base: `e2e/caminhos/landing.e2e.ts`, trocando o "Acesso rápido" pelo menu).

## 5. Notas para implementação

- Extrair o cabeçalho e as abas de `App.tsx` para um shell comum às telas de navegação; as telas hoje têm cabeçalho próprio (`ScreenHeader` na branch).
- Hoje cada tela é um booleano com prioridade fixa (`closeBottomScreen`). Com menu em toda tela, usar um único estado `screen` para a troca funcionar e o histórico ter uma entrada só.
- Abrir tela a partir de folha: fechar a folha e abrir o destino no mesmo clique (`historyLayers` compensa no mesmo commit; testar no Chromium e no Firefox).
- Reusar `ModalFrame` nas folhas; `tourSteps.ts` precisa de textos revisados (cita "rodapé" e a barra).
- Telas lazy novas entram em `ownLazyContent` (`vite.config.ts`) e o orçamento de bundle está quase sem folga.
- Novidades que não são só mudança de lugar: seletor de placar (demo/Ode), abas em Meu progresso, peças clicáveis na Setlist, "Desafiar" num recorde (opcional).
