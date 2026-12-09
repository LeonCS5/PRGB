# AGENTS.md — Guia de Colaboração para Codex, Claude, IBM Bob e Qualquer Agente AI

> **Este arquivo é o ponto de entrada universal para qualquer agente de IA que trabalhe neste repositório.**
> Leia integralmente antes de fazer qualquer alteração.

---

## Resumo do Projeto

**PRGB** = Play Real Guitar in Browser

Um app web (React + TypeScript + Vite) de prática de guitarra gratuito:
- Captura áudio da guitarra real via interface USB (Web Audio API, 48kHz, sem processamento do OS)
- Processa o som em tempo real com o motor **PRGB Amp** (amplificador + gabinete + reverb + noise gate)
- Oferece exercícios, trilha de evolução, repertório próprio e sessões de prática
- Renderiza um jogo de prática estilo "rails" em Canvas 2D com detecção de pitch e scoring

**Sem servidor próprio.** O jogo roda 100% no navegador, sem conta e até offline. Ranking e salas online (opcionais, 18+, com consentimento) usam **Supabase** gerenciado na região São Paulo (Auth anônimo, RPC security definer, Edge Function, Realtime).

Site em produção: **https://prgb.vercel.app**

---

## Setup Rápido

```bash
npm install        # Instalar dependências
npm run dev        # Dev server → http://localhost:5173
npm run build      # Build produção (tsc + vite build)
npm run lint       # Linter (oxlint, NÃO eslint)
npm test           # Testes (Vitest) dos services
```

**Requisitos:** Node 22+, navegador moderno com Web Audio API.

---

## Mapa de Arquivos

```
PRGB/
├── index.html                       # HTML shell: título, meta/Open Graph, fontes locais (public/fonts)
├── vite.config.ts                   # Vite config + plugin que gera o sw.js
├── vercel.json                      # Deploy: SPA, cabeçalhos de segurança, cache
├── package.json                     # Dependencies & scripts
├── tsconfig.app.json                # TypeScript config (strict, ES2023, bundler mode)
├── tsconfig.e2e.json                # TypeScript do e2e (e2e/ e playwright.config.ts), só conferência de tipos
├── playwright.config.ts             # e2e (Playwright): build própria em dist-e2e/, vite preview, microfone falso; `npm run e2e`
├── e2e/                             # Testes de ponta a ponta (*.e2e.ts, não *.spec.ts: o Vitest coleta todo .spec.ts): landing, jogo, Aparência, layout e Voltar
├── e2e/caminhos/                    # Landing com TUDO configurado (ranking com valores FALSOS no build, histórico, última música e desafio semeados): todo caminho abre o que diz, em 1366x768 e 390x844; `playwright.caminhos.config.ts` (build própria em dist-e2e-caminhos/, porta 4175), `npm run e2e:caminhos`
├── e2e/supabase/                    # E2E contra o Supabase LOCAL (Docker): ranking, conta e dupla online; `localStack.ts` (guarda de URL local, leitura da stack em memória, SQL local), `fixtures.ts` (CSP com o host local, requisições fora do preview e da API local abortadas), `global-setup.ts` (confere o bundle, a stack, a semente e a função; apaga as contas da execução), `helpers.ts` (microfone que toca as notas do exercício)
├── playwright.supabase.config.ts    # Config do `npm run e2e:supabase`: build própria em dist-e2e-local/ com a URL e a chave publicável locais no ambiente do processo, preview na porta 4174
├── .oxlintrc.json                   # oxlint config (react + typescript plugins)
│
├── src/
│   ├── main.tsx                     # React entry point
│   ├── App.tsx                      # Root component: landing de produto + troca para o jogo
│   ├── index.css                    # Tailwind 4 + tokens de design PRGB (@theme) + reset global
│   ├── styles/poster.css            # Direção de arte "lambe-lambe" (docs/design/direcao-de-arte.md): cartazes, ingressos, fita, setlist, menus, folhas e a fonte Anton
│   ├── vite-env.d.ts                # Tipos de import.meta.env (VITE_SUPPORT_URL, VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY)
│   │
│   ├── content/
│   │   ├── legal.ts                 # Cópia legal (LGPD): Política de Privacidade, Termos de Uso, LEGAL_VERSION, ConsentCopy
│   │   ├── contact.ts               # E-mail de contato, que nunca é escrito em texto: códigos de caractere com deslocamento, montados só no clique (`contactEmail`, `openContactMail`)
│   │   └── songs/                   # Repertório próprio (domínio público): catálogo em index.ts (catalog-classic, catalog-folk, catalog-originals) e uma peça por arquivo (ode-a-alegria, greensleeves, minueto-em-sol, estrelinha, riffs e progressões originais), em chunk lazy
│   │
│   ├── appearance/                  # Aparência: tipos e padrões (types, defaults), validação e persistência (validate, useAppearance), temas e presets, aplicação no <html> (apply) e script de boot (bootScript); também `ranges` (min, max e passo dos controles numéricos, usados pelos controles e pela validação do que foi salvo), `useGamePalette` (paleta do canvas a partir da aparência) e `testHelpers` (armazenamento em memória para os testes) Também `guidePresets` (predefinições da sombra-guia) e `persistence.test` (grava e recarrega todos os campos).
│   │
│   ├── vendor/nam-engine/           # Motor neural de terceiros, sem alterações: módulo, worklet e wasm (não editar)
│   │
│   ├── context/
│   │   ├── AudioSessionContext.tsx  # AudioEngine, PRGB Amp, device/canal, erros de áudio; pitch em store próprio (useLatestPitch)
│   │   ├── sessionSettings.ts       # Velocidade (0,25× a 2×), zoom da pista, metrônomo, sintetizador e treino de uma sessão (em memória, por fila) e a flag da legenda da 1ª partida (prgb:legend:v1)
│   │   ├── gameSession.ts           # Tipos de sessão de jogo: GamePart, SoloSession, DuoSession, RunSummary, RankedSubmission
│   │   ├── historyLayers.ts         # Uma entrada no histórico por camada aberta (tela e modais): o Voltar fecha a de cima
│   │   ├── legalRoute.ts            # Roteamento por hash (#privacidade / #termos) sem biblioteca de router
│   │   ├── localData.ts             # Exportar/apagar dados locais (records, prefs, progresso e aparência); flag de sessão de ranking
│   │   ├── ModalsContext.tsx        # Estado aberto/fechado dos modais
│   │   ├── progressStore.ts         # Camada fina entre o jogo e services/progress.ts: carrega, aplica e salva (só neste navegador; só partida solo conta)
│   │   ├── useTheme.ts              # Reexporta useGamePalette (PracticeGame e FreePlay mantêm esse caminho)
│   │   ├── preferences.ts           # localStorage versionado (prgb:prefs:v1): device, canal, PRGB Amp, última música
│   │   ├── rankedRun.ts             # RankedRunController: máquina de estados de um run ranqueado (sem React)
│   │   ├── ranking.ts               # RankingContext, RankingApi type, RankingValue; RankingProvider está em RankingProvider.tsx
│   │   ├── RankingProvider.tsx      # Provider do contexto de ranking (isConfigured, hasAccount, perfil, fluxos de conta)
│   │   ├── room.ts                  # Estado puro da sala online e RoomController (sem React)
│   │   ├── RoomProvider.tsx         # Provider da sala online
│   │   ├── uiErrors.ts              # Mensagens de erro pt-BR + carga/validação de música e tab
│   │   ├── useRankedRun.ts          # Hook React que instancia e assina RankedRunController
│   │   └── useRoom.ts               # Contexto e hook da sala online
│   │
│   ├── components/
│   │   ├── SiteNav.tsx / navMenu.tsx / navModel.ts # Menu do topo (listas com teclado), barra de abas e folhas do celular; navModel é a lista única de lugares
│   │   ├── Landing.tsx / landing/   # Página inicial (herói, recordes, Trilha, setlist, praticar, preparo, como funciona) e rodapé
│   │   ├── poster.tsx / ScreenHeader.tsx / categoryInk.ts # Peças da arte (palheta, ondas, capas, títulos de seção), cabeçalho das telas e a tinta de cada categoria
│   │   ├── AudioSettingsModal.tsx   # Modal: device selector, afinador, VU meter
│   │   ├── FeedbackModal.tsx        # Caixa "Reportar problema": relato sem identificação, com o e-mail de contato se falhar
│   │   ├── AudioRoutePanel.tsx      # Painel de rota: dispositivos por aparelho, buffer, compensação, caminho do som
│   │   ├── NeuralAmpSection.tsx     # Carrega modelo .nam e IR .wav do jogador
│   │   ├── StorageNotice.tsx        # Aviso da primeira visita (informa, não pede consentimento)
│   │   ├── AudioRouting.tsx         # Medidor de entrada em dB e avisos de rota (microfone do PC, retorno da saída)
│   │   ├── BrandMark.tsx            # Logo PRGB (palheta) + wordmark
│   │   ├── ErrorBoundary.tsx        # Tela de recuperação quando uma tela quebra (em vez de página branca)
│   │   ├── NotFound.tsx             # Página não encontrada para qualquer caminho fora da raiz
│   │   ├── CaptchaField.tsx         # Verificação contra robôs na entrada do ranking, só depois das caixas de consentimento
│   │   ├── ChallengeCard.tsx        # Card de desafio (melhor score pessoal de um amigo)
│   │   ├── ChallengeSharePanel.tsx  # Painel para compartilhar/aceitar desafio via link
│   │   ├── DeleteAccountConfirm.tsx # Confirmação de exclusão de conta de ranking
│   │   ├── DuoSetupModal.tsx        # Modal de configuração da sessão duo (duas guitarras)
│   │   ├── ErrorNotice.tsx          # Aviso de erro dispensável com ação (role="alert")
│   │   ├── ExerciseLibrary.tsx      # Tela de exercícios: categorias, tom, jeito de tocar e cartões
│   │   ├── FreePlay.tsx             # Play Free: só escuta a guitarra e mostra as notas, sem música nem pontos
│   │   ├── GameHud.tsx              # HUD do jogo: score, combo, accuracy, indicadores de run ranqueado
│   │   ├── hudGlow.ts               # Estilo do brilho do COMBO no HUD (função pura, só com o efeito ligado)
│   │   ├── gameEffects.ts           # Efeitos opcionais do canvas (pulso, faíscas, brilho do combo, fundo reativo), com pools fixos
│   │   ├── SessionScreen.tsx        # Sessão de prática (lazy): monta a lista por etapa, por tempo ou à mão, com tons e jeitos de tocar
│   │   ├── SessionStrip.tsx         # Resumo final da sessão (exercícios, tempo, estrelas, precisão média) sobre o resultado do último exercício; os anteriores vão direto para o próximo, com contagem de 3 s
│   │   ├── TrailScreen.tsx          # Trilha de evolução (lazy): etapas, passos com estrelas, "Continue daqui"; só lê o progresso local
│   │   ├── ChordTrainer.tsx / ChordDiagram.tsx / chordDiagramModel.ts  # Treino de acordes (lazy, experimental, rodada 28): configuração, contagem, treino sem cronômetro e desafio de 30/60/90 s, resultado; diagrama SVG do acorde e o que ele mostra (cordas mudas e soltas, casa inicial, pestana), sem desenho no model
│   │   ├── RepertoireLibrary.tsx    # Tela do repertório próprio: porta de entrada das músicas
│   │   ├── LocalSongSelect.tsx      # Lista das músicas do PRGB usada pelas duas duplas
│   │   ├── AppearanceScreen.tsx     # Tela Aparência (lazy): categorias, preview ao vivo, presets; controles em components/appearance/
│   │   ├── ProgressSummary.tsx      # Estrelas, palhetas, ensaio da semana e nível, no resultado e no repertório
│   │   ├── GameMoreSheet.tsx        # Folha "Mais" do jogo no celular; em telas largas só repassa os controles
│   │   ├── LatencyTest.tsx          # Teste de latência: pista, medição ao vivo, resultado e ajuste salvo
│   │   ├── TestRecorderPanel.tsx    # "Gravar um teste" (lazy; aberto por Áudio): aviso de que nada é enviado, formulário rápido, gravar, parar, descartar e exportar o .zip; alimenta o gravador com as leituras do detector (`PitchFeeder`, só enquanto grava)
│   │   ├── TestRecorderBadge.tsx    # Faixa pequena sempre montada (entrada): "Gravando 0:23 · Parar" e "Gravação pronta · Exportar"; lê só o `runTap`
│   │   ├── LeaderboardModal.tsx     # Modal do placar online (semanal + all-time)
│   │   ├── LegalPage.tsx            # Renderizador das páginas legais (Privacidade / Termos)
│   │   ├── ContactEmail.tsx         # Botão "Mostrar e-mail de contato" (o endereço só entra na página depois do clique) e `ContactText`, que troca a marca `CONTACT_MARK` dos textos legais por ele
│   │   ├── LocalDataControls.tsx    # Controles de exportar/apagar dados locais e sessão de ranking
│   │   ├── LocalRecords.tsx         # Histórico de recordes locais do jogador
│   │   ├── ModalFrame.tsx           # Wrapper genérico de modal (foco, fechar com Esc ou Voltar, overlay)
│   │   ├── ScreenHeader.tsx         # Cabeçalho das telas fora do jogo: voltar, marca, ícone, título e abertura
│   │   ├── Landing.tsx              # Página inicial (herói, caminho da trilha, destaques, setlist, quatro passos de preparo, como funciona); o CSS próprio está em index.css
│   │   ├── OnlineHud.tsx            # Faixa do parceiro e da equipe durante a dupla online
│   │   ├── OnlinePracticeGame.tsx   # PracticeGame da dupla online: contagem, progresso e resultado
│   │   ├── OnlineResultPanel.tsx    # Resultado da dupla: pontos, equipe, vitória ou empate
│   │   ├── RoomModal.tsx            # Modal da dupla online: criar/entrar, lobby, faixa, pronto e início
│   │   ├── PracticeGame.tsx         # Canvas game: rails (camada estática em cache, DPR), notas, scoring, metrônomo
│   │   ├── RankingAccountModal.tsx  # Modal de gerenciamento de conta do ranking (apelido, dados, excluir)
│   │   ├── RankingEntryModal.tsx    # Modal de entrada no ranking (consentimento 18+, criar/atualizar perfil)
│   │   ├── RankingModals.tsx        # Orquestrador dos modais de ranking (entry, account, leaderboard)
│   │   ├── ResultPanel.tsx          # Painel de resultado após o fim de uma música
│   │   ├── SiteNav.tsx              # Menu superior, estado do áudio e barra de abas do celular
│   │   ├── TrackSelector.tsx / trackLabels.ts # Cartões de faixa (número, instrumento, cordas, afinação, nível, recorde): os mesmos na busca solo, na dupla local e para o convidado da sala online
│   │   ├── AmpRack.tsx      # Modal: rack completo do amp modeler
│   │   ├── OnDemand.tsx             # LazyScreen (mensagem de carregamento e "Tentar de novo" numa tela lazy) e OnDemand (monta um modal só depois da primeira abertura)
│   │   ├── lazyLoad.ts              # lazyWithRetry e o reload único em vite:preloadError (protegido por sessionStorage)
│   │   ├── sessionFormat.ts         # Formatação do tempo da sessão (lógica pura)
│   │   ├── progress/starRules.ts    # Texto fixo do critério das estrelas e da precisão, lido de progress.ts
│   │   ├── ProgressScreen.tsx       # Tela Meu progresso (lazy): nível, ensaio da semana, palhetas e conteúdo tocado
│   │   ├── progress/viewModel.ts    # O que mostrar em Meu progresso, a partir do progresso salvo (lógica pura)
│   │   ├── appearance/              # Peças da tela Aparência: GameplayPreviewCanvas, PreviewPanel, controls, options, sections, GuideSection (sombra-guia) e guideSummaries, useReducedMotion
│   │   ├── practiceLanes.ts         # Ajudantes do canvas do jogo: geometria das pistas e `hitLineX(width)` (a linha de acerto, ~28% da largura), camada estática em cache, notas e efeitos de acerto
│   │   ├── guideShadow.ts           # Sombra-guia: qual nota tocar agora (lógica pura, sem alocar por quadro), o salto no relógio da música e o desenho (estilos shadow/hologram; opções em appearance.guide)
│   │   ├── countIn.ts               # Contagem do começo: 5 s, pista vazia no primeiro quadro, as notas entram pela direita na ordem (`countInEntryOffsetPx`, só desenho), número no centro com fade (constantes e funções puras)
│   │   ├── clockView.ts             # O que a tela mostra do relógio da música (segundo, contagem, fade): o React só renderiza quando isso muda; positionRef não é estado
│   │   ├── noteSpacing.ts           # Espaçamento das notas: `basePixelsPerMs` vezes o fator (manual 0,1 a 1, ou Auto: um valor só por música, o menor ponto da curva (teto 0,5, desce nos trechos rápidos), piso por tela só para os números caberem); corpos que encolhem e viram glifo (`buildScaleMap`, `S(t)` = `xOf`; lógica pura, só lê a tab)
│   │   ├── rhythmGrid.ts            # Régua de ritmo (um segmento por ataque, do tamanho da figura, com o número do tempo) e subdivisões do tempo por compasso (metades, quartos, terços); lógica pura, o `PracticeGame` desenha
│   │   ├── numberLayout.ts          # Onde cada número de casa é desenhado para nenhum cobrir outro (tamanho cheio ou pílula, na corda, acima ou abaixo); a camada dos números é desenhada por último (`laneDraw.ts`)
│   │   ├── techniques.ts            # Técnicas na pista (lógica pura): blocos de notas ligadas (hammer-on, pull-off, slide), slides que só entram ou saem, trechos de palm mute e o tamanho do bend; lê os campos do parser sem mudá-lo
│   │   ├── appearance/TechniqueLegend.tsx / appearance/techniqueKey.ts # Legenda dos símbolos das técnicas (lista na tela Aparência, uma linha na primeira partida) e a tabela de símbolos
│   │   ├── laneDraw.ts              # Desenho das notas e dos blocos de técnicas de uma pista (`drawNoteInLane`, `drawBlockInLane`) fora do componente: um `LaneDrawEnv` preenchido a cada quadro, sem closures nem alocação
│   │   ├── synthSchedule.ts         # Quais notas do som de guia estão para chegar: notas ordenadas uma vez, busca binária e "já entregue" por número (`dueNotes`, `unmarkAfter`), sem varrer a música a cada quadro
│   │   ├── gameScaleKit.ts          # `formatScale` (texto de velocidade e espaçamento), fora do arquivo de componente
│   │   ├── RotateNotice.tsx / rotateRule.ts # Aviso "Gire o celular para tocar" (celular em pé) e as consultas de tela do celular em pé e deitado (regra pura + hooks)
│   │   ├── resumeCountdown.ts       # Contagem de 3 s ao fechar a Aparência rápida no meio da música
│   │   ├── GameToolbar.tsx          # Peças da barra do jogo: ToolButton (estado ligado, atalho, 44 px) e ToolGroup
│   │   ├── gameToolbarKit.ts        # Atalhos do jogo (Espaço, M, N, A, setas), passos de velocidade e a classe dos botões (lógica pura)
│   │   ├── GameScaleControls.tsx    # Cartões de Velocidade e Zoom do rodapé, com barra de segmentos e aviso rápido sobre a pista
│   │   ├── QuickAppearancePanel.tsx # "Aparência rápida": gaveta (folha no celular) aberta durante a música; pausa e volta com contagem; leva à tela cheia sem perder a partida
│   │   ├── noteStyles.ts            # Estilos de nota do canvas (`classic` é o original; os outros só mudam forma, cor e contorno)
│   │   ├── gameplayLook.ts          # O que o canvas desenha, resolvido a partir do tema e da aparência (uma vez por mudança, nunca por quadro)
│   │   ├── gameplayPalette.ts       # Cores do canvas que dependem da aparência: esquemas de cordas, intensidade e contraste (funções puras)
│   │   ├── gameplayPreview.ts       # Imagem estática do jogo para a tela Aparência, desenhada com as mesmas funções do jogo
│   │   ├── useGameplayLook.ts       # Hook que junta aparência, paleta e estilo de nota para o canvas
│   │   ├── rankingStyles.ts         # Classes Tailwind compartilhadas dos botões e modais do ranking
│   │   ├── devScenes.ts / devRanking.ts  # Só em DEV (`?tela=...`): atalhos para telas difíceis de alcançar e um ranking fictício; fora do build de produção
│   │   └── testCanvas.ts            # Ajudante de teste: contexto 2D que grava cada chamada, para comparar um desenho instrução por instrução
│   │
│   ├── services/                    # Cada service tem um *.test.ts (Vitest) ao lado
│   │   ├── songs.ts / songIds.ts    # Motor do repertório (notação compacta, carga lazy) e ids das peças (a partir de -200000, nunca renumerar)
│   │   ├── progress.ts              # Progresso local: estrelas, palhetas e ensaio da semana (localStorage, entra na exportação e na exclusão)
│   │   ├── rankable.ts              # Único ponto que decide o que vale para o ranking (isRankableSongId)
│   │   ├── localParts.ts            # As músicas do PRGB achadas por id (demo, repertório, exercícios, estudos)
│   │   ├── studies.ts / studyIds.ts # Estudos: exercícios emendados numa faixa fixa (catálogo em content/studies/, ids de -110000 a -199999, nunca renumerar); docs/estudos.md
│   │   ├── audioEngine.ts           # Captura, channel routing, pitch (NSDF), corda/casa estimadas, fila start/stop com fade
│   │   ├── detection/               # Detecção guiada (rodada 22): confere se a nota que a música pede está soando, em vez de descobrir qual nota é. `fft.ts`, `onsetFlux.ts` (início de nota por fluxo espectral), `expectedPitch.ts` (NSDF só em torno do período esperado, janela por nota, acorde por picos), `guidedDetector.ts` (janela de 4096, nível, ataques; porta de nível 0,0015), `attackAttribution.ts` (o ataque é da nota mais próxima; atraso aprendido), `guidedJudge.ts` (devolve um pitch para o `judgeNote`), `shadow.ts` (contagem das duas leituras); `detection.test.ts`
│   │   ├── fixedCadence.ts          # Cadência da análise do pitch: ~60 análises por segundo no relógio do áudio (`FixedCadence`, `ANALYSIS_HZ`), seja qual for a taxa de atualização da tela; o laço do `audioEngine` acorda a cada quadro, mas só analisa nesse ritmo
│   │   ├── audioOutput.ts           # Saída: AudioContext.setSinkId (Chromium) ou <audio> com setSinkId (Firefox)
│   │   ├── latencyTest.ts           # Lógica do teste de latência: notas, ataques, mediana, veredito e ajuste (pura)
│   │   ├── testRecording/           # "Gravar teste", local: `runTap.ts` (única parte no chunk de entrada: ganchos que o jogo chama, inertes sem gravação, e a flag do selo), `recorder.ts` (máquina de estados, injeta captura/relógio/armazenamento), `capture.ts` (segunda leitura da mesma entrada no mesmo AudioContext, AudioWorklet de `public/recorder-worklet.js` com ScriptProcessor de reserva), `wav.ts`, `zip.ts` (sem compressão, CRC-32), `format.ts` (esquema v1 do teste.json e validação), `storage.ts` (IndexedDB `prgb-test-recordings`), `device.ts` (só o TIPO de entrada)
│   │   ├── neuralAmp.ts             # Validação e nível dos modelos .nam (o motor vem de src/vendor, sob demanda)
│   │   ├── audioDevices.ts          # Escolha da entrada, nível, saída e teste de retorno (lógica pura)
│   │   ├── challenge.ts             # Geração e validação de links de desafio (score pessoal codificado em URL)
│   │   ├── demoSong.ts              # Exercício original offline (pentatônica de Lá menor), sem direitos de terceiros; é o único que vale para o ranking
│   │   ├── exerciseIds.ts           # Ids dos exercícios (negativos, nunca renumerar: recordes e desafios guardam esses ids)
│   │   ├── exercises.ts             # Catálogo de exercícios: gerado por regras, vira tablatura e passa pelo mesmo parser
│   │   ├── practiceSession.ts       # Sessão de prática (lógica pura): itens, expansão por tons e jeitos, três montagens, fila (inclusive a fila infinita, `endless`) e resumo
│   │   ├── phraseLicks.ts / endlessPhrases.ts  # Frases infinitas: as 17 frases em notação compacta (independente do tom) e a lógica pura do modo infinito (fila de tons ou frases, texto de voltas e tempo); ver docs/frases-infinitas.md
│   │   ├── trail.ts                 # Trilha de evolução: 16 etapas e 154 passos (exercício + tom + jeito de tocar), em ordem de dificuldade, e o resumo do progresso
│   │   ├── chordTrainer.ts / chordRecords.ts  # Treino de acordes (rodada 28): acordes, dificuldades, ordem sem repetir, máquina da rodada (relógio sem pausas, sequência, troca média), `ChordRecognizer`; melhores marcas locais (`prgb:chords:v1`)
│   │   ├── detection/chordMatch.ts / chordSynth.ts  # Qual acorde está soando (espectro de 8192 amostras: classes de altura do acorde + notas de fora, máscara de harmônicos) e o sintetizador de violão do harness; números em Rodada 28 e `scripts/chordHarness.test.ts`
│   │   ├── musicTheory.ts           # Escalas, posições no braço e formas de acorde (lógica pura)
│   │   ├── achievements.ts          # Palhetas (conquistas): dados e regras puras, ids estáveis salvos no navegador (nunca renomear)
│   │   ├── textSafety.ts            # Filtro de texto de outro jogador (caracteres de controle e bidi, links, termos bloqueados); usado pelas mensagens da sala
│   │   ├── nickname.ts              # Validação, normalização e filtro de apelidos (look-alikes, blocklist, NFKD)
│   │   ├── noteTrail.ts             # Histórico das notas tocadas no Play Free (lógica pura)
│   │   ├── records.ts               # Recordes pessoais locais: armazenamento, consulta e exportação (localStorage)
│   │   ├── scoring.ts               # Motor de scoring: judgeNote, acumulação de estado, multiplier, accuracy; notas ligadas (hammer-on, pull-off, slide): `classifyAttackRequirement`, `buildJudgeContexts` e `LEGATO_*`
│   │   ├── tabsApi.ts               # Formato de tablatura do jogo e invólucro do parser compartilhado (cordas 0-indexed no JSON bruto, ties, grace, técnicas, beatGrid)
│   │   ├── tabNormalizer.golden.test.ts / golden/ / score.test.ts  # Teste dourado do parser (rodada 21, F0): `golden/tabs.golden.txt` guarda um hash por tab (demo, repertório, 3.339 variantes de exercício, fixtures de `golden/rawCases.ts`, `normalizeSongMeta`); `golden/legacyNormalizer.ts` é a cópia congelada do parser antigo, comparada chamada a chamada com o atual (apagar com a prova quando o snapshot bastar); `score.test.ts` confere `READ_KEYS` com um Proxy e o inspetor
│   │   ├── turnstile.ts             # CAPTCHA da Cloudflare: carrega o script sob demanda e só com consentimento (lógica testável)
│   │   ├── synthAudio.ts            # SFX + MetronomeScheduler (cliques agendados no relógio do AudioContext)
│   │   ├── ampEngine.ts           # DSP chain: preamp→waveshaper→EQ→cab→reverb→output
│   │   └── backend/
│   │       ├── feedbackApi.ts       # Relatos da caixa "Reportar problema" (RPC com a chave pública)
│   │       ├── rankingApi.ts        # RPCs do ranking: createProfile, submitScore, getLeaderboard, registerPart, etc.
│   │       ├── roomChannel.ts       # Salas online via Supabase Realtime (Broadcast + Presence, host/guest)
│   │       └── supabaseClient.ts    # Cliente Supabase (lazy, on-demand); lê VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY
│
├── supabase/
│   ├── config.toml                  # Configuração do CLI Supabase (projeto local)
│   ├── migrations/                  # Migrations SQL (aplicadas em ordem)
│   │   ├── 20261028200000_ranking.sql        # Tabelas de ranking, RPCs, RLS, purge
│   │   ├── 20261028200100_retention.sql      # Política de retenção de dados (purge diário, LGPD)
│   │   ├── 20261029120000_reaccept_terms.sql # RPC de reaceitação de termos versionados
│   │   ├── 20261029120100_room_realtime.sql  # Tabelas e policies para salas online (Realtime)
│   │   ├── 20261030120000_room_data_export.sql # Exportação de dados de sala (LGPD)
│   │   ├── 20261030150000_feedback.sql       # Relatos da caixa "Reportar problema" (RPC, limite, retenção de 180 dias)
│   │   └── 20261110120000_abuse_limits.sql   # Limites por hora (create_profile 5, update_nickname 10, join_room 30, export_my_data 10), texto repetido nos relatos, limpeza do histórico do pg_cron
│   ├── functions/
│   │   ├── _shared/
│   │   │   ├── scoreLimits.ts       # countScorableNotes / maxPossibleScore (shared entre Edge Function e app)
│   │   │   ├── tabNormalizer.ts     # Parser de tab (reutilizado no register-part); `normalizeTab` agora só encadeia `parseRawTab` e `deriveNormalizedTab`
│   │   │   └── score/               # PrgbScore (rodada 21, F1): `types.ts` (a tab como escrita: compassos, tempos, notas, ticks), `parseRawTab.ts` (único lugar que lê chaves do JSON bruto), `deriveTab.ts` (PrgbScore → NormalizedSongTab: ligaduras, apojaturas, ids, ordem), `pitch.ts` (MIDI, nome, frequência, harmônicos) e `readKeys.ts` (`READ_KEYS` e `inspectRawTabKeys`: as chaves lidas e o relatório só de nomes, contagens e tipos)
│   │   └── register-part/
│   │       ├── handler.ts           # Lógica pura da Edge Function register-part: só devolve faixa já guardada no banco, sem consultar fonte externa (testável em Vitest)
│   │       └── index.ts             # Entry point Deno: wires Supabase, rede e ALLOWED_ORIGINS
│   └── db-tests/
│       ├── harness.ts               # Utilitários de setup para testes de banco (roles, JWT, dados de seed)
│       ├── ranking.test.ts          # Testes de integração das migrations de ranking
│       ├── retention.test.ts        # Testes do purge de retenção de dados
│       ├── feedback.test.ts         # Testes da caixa de relatos: acesso, limite por hora e retenção
│       └── roomRealtime.test.ts     # Testes de integração das policies e RPCs das salas online
│
├── docs/
│   ├── operacao.md                  # Operação: inventário, plano de incidente, backup, rotação de chaves
│   ├── sessoes.md                   # Sessões de prática: como funciona, os três jeitos de montar e as duas formas de alongar
│   ├── ux-revisao.md                # Revisão de UX das telas fora do jogo: achados priorizados (P0/P1/P2) e o que foi corrigido
│   └── trilha.md                    # Trilha de evolução: pesquisa, critérios, etapas e como estender
├── scripts/
│   ├── backup-db.sh                 # Backup local do banco: 7 dias e sem play_sessions (o plano gratuito não tem backup)
│   ├── check-bundle-size.mjs        # Orçamento do JS: primeira carga (entrada + React), entrada, chunk do Supabase e total
│   ├── check-precache.mjs           # Confere no dist que todo chunk (exceto nam-* e supabase-*) está no precache do sw.js
│   ├── e2e-supabase.mjs            # `npm run e2e:supabase`: confere o Docker, sobe `supabase start` e `functions serve` se preciso, roda os testes e deixa o Docker como está (`--stop`, `--reset`); recusa comandos que tocariam o projeto hospedado
│   ├── sw.test.ts                   # Testes do service worker (vm, com cache e rede falsos)
│   └── contact-leak.test.ts         # Falha se o e-mail de contato (ou o usuário, ou o reverso) aparecer em texto puro no repositório
├── .github/                         # CI (lint, build, testes, npm audit), Uptime (carrega o site a cada 30 min) e Dependabot
├── CHANGELOG.md                     # Resumo das rodadas
│
└── public/
    ├── .well-known/security.txt     # Contato de segurança (aponta para a Política, que mostra o e-mail de contato no clique; o repositório é privado) (renovar o Expires antes de 2027-11-10)
    ├── robots.txt, sitemap.xml      # Descoberta
    ├── favicon.svg                  # Logo (palheta laranja com onda de sinal)
    ├── fonts/                       # Fontes locais (Inter, Space Grotesk, JetBrains Mono — woff2)
    ├── icons/                       # Ícones PNG do app (192, 512, maskable)
    ├── nam/                         # Avisos de licença do motor neural (NOTICE.txt, LICENSE)
    ├── og-image.png                 # Imagem de compartilhamento 1200×630
    ├── manifest.webmanifest         # PWA
    └── sw.js                        # Template do service worker (o build injeta versão e arquivos)
```

---

## Tecnologias

- **React 19** + **TypeScript 6** + **Vite 8**
- **Tailwind CSS 4** (via `@tailwindcss/vite`, sem config file)
- **lucide-react** (ícones)
- **oxlint** (linter — NÃO usa ESLint)
- **Web Audio API** (captura, DSP, e output — tudo nativo)
- **API de tablaturas** (não oficial, proxied via Vite dev server e rewrites da Vercel)
- **Supabase** (`@supabase/supabase-js`, carregado sob demanda — só ao abrir o ranking ou a sala online)

---

## Deploy (Vercel)

1. Importar o repositório no Vercel (framework Vite; `vercel.json` já define build, saída `dist` e rewrites).
2. Variáveis de ambiente obrigatórias para ranking e salas online (deixar em branco para desativar):
   - `VITE_SUPABASE_URL` — URL pública do projeto Supabase (prefixo `VITE_` é seguro; nunca expor a `service_role key`)
   - `VITE_SUPABASE_ANON_KEY` — chave pública `anon` do Supabase (prefixo `VITE_` é seguro; nunca a `service_role key`)
3. Opcional: `VITE_SUPPORT_URL` com o link de apoio (Ko-fi, Pix, GitHub Sponsors...).
   - Opcional: `VITE_TURNSTILE_SITE_KEY`, a chave pública do CAPTCHA da Cloudflare na entrada do ranking. Sem ela, a conta é criada sem verificação. Só ligue o CAPTCHA no Supabase (Authentication › Attack Protection, com a chave secreta) depois que o deploy publicado tiver essa variável; antes disso, toda criação de conta falha.
4. Na Edge Function `register-part`, configurar `ALLOWED_ORIGINS` para incluir a URL de produção (`https://prgb.vercel.app`) e os ambientes de preview/local.
5. Não há proxy para serviços externos: o único rewrite é o da SPA.
6. **Cabeçalhos de segurança e entrega estática (`vercel.json`).** Todas as rotas saem com CSP, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin` e `Permissions-Policy` (só `microphone=(self)`). A CSP não tem `unsafe-inline` nem `unsafe-eval` em script; `'wasm-unsafe-eval'` é do motor neural e `style-src-attr 'unsafe-inline'` é só para os `style=""` calculados. Terceiros liberados: `https://challenges.cloudflare.com` (Turnstile) e o host exato do Supabase (`https://` e `wss://`). Novo serviço externo, fonte, worker, `blob:` ou script inline exige mudar a CSP **e** provar no navegador (servir o `dist` com esses cabeçalhos; zero violações no console e nos eventos `securitypolicyviolation`: landing, jogo com microfone, painel de áudio, motor neural, entrada do ranking com Turnstile). A instalação usa `npm ci` e `engines.node >= 22`. Operação, incidente e backup: `docs/operacao.md`.
7. **Para conferir produção, compare o conteúdo ou o hash do bundle com o log do build.** O último rewrite devolve a página do app com status 200 para quase qualquer caminho, então o status sozinho não prova nada.

---

## Cadeia de Processamento de Áudio

```
Guitarra → USB Interface → getUserMedia(48kHz, raw, sem noise suppress)
                                │
                        ChannelSplitter (L/R/Mono)
                                │
                ┌───────────────┼───────────────┐
                ▼                               ▼
         AnalyserNode                     PRGB Amp Engine
         (pitch detect)                        │
                │                    Gate → PreGain → WaveShaper
                ▼                              │
        Jogo (PracticeGame)         EQ (Bass→Mid→Treble→Presence)
        (note matching)                        │
                                     CabSim (HP→Reso→Scoop→LP×2)
                                               │
                                         Reverb (Wet/Dry)
                                               │
                                          Master Volume
                                               │
                                          🔊 Speakers
```

---

## Convenções

### Código
- Classes para services (`AudioEngine`, `AmpEngine`, `TabsApi`)
- `React.FC<Props>` para componentes
- `export interface` para tipos (não `type` para objetos complexos)
- Variáveis/funções em **inglês**, UI em **Português Brasileiro (pt-BR)**

### Styling
- Tailwind CSS 4 exclusivo — sem CSS-in-JS, sem CSS Modules, sem styled-components
- Use **só os tokens PRGB** de `src/index.css` (nada de `slate`/`cyan`/`rose` crus):
  - superfícies `ink-950…ink-100`; primária `amp-*` (laranja (ação principal)); secundária `signal-*` (ciano: notas, afinação)
  - feedback `hit` (Perfeito), `near` (Bom), `miss` (Errou); sombras `shadow-glow-amp`, `shadow-glow-signal`, `shadow-panel`
  - fontes `font-display` (Space Grotesk, títulos), `font-sans` (Inter), `font-mono` (JetBrains Mono, números/HUD)

### Marca
- Nome: **PRGB**. Não usar nomes de produtos de terceiros em UI, código ou comentários.
- O conteúdo musical é só do PRGB (domínio público e originais). Não há busca nem proxy de provedor externo; o site separado Riffhero cuida disso e o PRGB não aponta para ele (decisão do dono).
- Sem nomes de artistas, músicas ou marcas em chamadas, exemplos, presets e textos do site: nomes de terceiros só aparecem nos resultados que o jogador buscar. Exceção, liberada pelo dono: o nome do autor de uma peça de domínio público do repertório (`src/content/songs/`), como crédito de autoria na própria peça.
- Alegações só com prova: nada de números de acervo, "baixa latência", "válvulas" ou "emulação". O PRGB Amp é um simulador.
- Licenças de terceiros não são uso de marca: `public/nam/`, `src/vendor/nam-engine/` e `/fonts` mantêm os avisos originais, como a licença exige. O código em `src/vendor/` não se edita.
- O nome do antigo provedor só aparece onde é funcional: `handler.ts`, o código de erro da função já publicada e as migrations congeladas.
- Projeto gratuito; o único "monetizar" é o link "Apoie o projeto" (página `public/apoie/` com Pix; `VITE_SUPPORT_URL` troca o destino).

### Linting
- **oxlint** (`.oxlintrc.json`) — NÃO instalar ESLint, prettier, ou similares
- Plugins ativos: react, typescript, oxc

---

## Regras INVIOLÁVEIS

1. **Sem servidor próprio.** O único backend permitido é o **Supabase gerenciado** (Postgres com RLS, Auth anônimo, Edge Functions, Realtime), e só para ranking e salas online. O jogo precisa continuar funcionando sem conta, sem Supabase configurado e offline.
2. **Não instalar ESLint.** O projeto usa oxlint.
3. **Não trocar Tailwind CSS** por outra solução de styling.
4. **Não usar `any`** sem justificativa em comentário adjacente.
5. **Toda UI em Português Brasileiro.** Variáveis em inglês.
6. **Não recriar a busca em provedor externo** (nem proxies ou rewrites para ele) sem pedido do dono.
7. **Não usar `setTimeout`/`setInterval`** para timing de áudio — usar `AudioContext.currentTime`.
8. **Não manipular DOM diretamente** — usar React refs.
9. **Não usar CSS inline** (`style={{}}`) exceto para valores dinâmicos calculados.
10. **Não remover ou refatorar o PRGB Amp** sem entender a cadeia DSP completa documentada acima.
11. **LGPD por padrão.** Dados mínimos (só o apelido é dado pessoal); nenhuma conta antes do consentimento (18+ autodeclarado + aceite com `LEGAL_VERSION` versionado); tabelas sem acesso direto (só RPC `security definer` com `search_path=''`); exportar, corrigir e excluir sempre disponíveis; retenção definida nas migrations; qualquer dado novo exige atualizar `src/content/legal.ts`.
12. **`VITE_SUPABASE_ANON_KEY` e `VITE_SUPABASE_URL` são as únicas chaves Supabase com prefixo `VITE_`.** Nunca expor a `service_role key` com prefixo `VITE_` — ela daria acesso total ao banco ao cliente. Leia cada variável pelo nome (`import.meta.env.VITE_X`): ler o objeto inteiro publica todas as variáveis `VITE_` do build.

---

## Colaboração entre Agentes (Claude, Codex e IBM Bob)

Mais de um agente trabalha neste repositório. O humano coordena; os agentes seguem este protocolo.

> Quando o Codex está indisponível, o Claude se divide em **subagentes** (worktrees em `.claude/worktrees/`, ignorados pelo git), cada um com escopo de arquivos exclusivo, e um subagente revisor faz a revisão cruzada no lugar do Codex.

1. **Uma tarefa por agente, atribuída pelo humano.** Antes de começar, confira no backlog abaixo se o item está marcado com o seu nome (`@claude`, `@codex` ou `@bob`). Não pegue item sem dono nem item de outro agente.
2. **Worktree próprio, nunca a pasta principal.** `PRGB/` é reservada para `main` e merges.
   ```bash
   git worktree add ../PRGB-codex  -b codex/<tarefa>  main   # Codex
   git worktree add ../PRGB-claude -b claude/<tarefa> main   # Claude
   git worktree add ../PRGB-bob    -b bob/<tarefa>    main   # IBM Bob
   ```
   Cada worktree precisa do seu próprio `npm install`.
3. **Branch com prefixo do agente** (`codex/…`, `claude/…`, `bob/…`), um problema por branch, commits no padrão `feat:`/`fix:`/`refactor:`/`docs:`/`chore:`.
4. **Sem sobreposição de arquivos.** Dois agentes não editam o mesmo arquivo ao mesmo tempo. `ampEngine.ts`, `audioEngine.ts` e `App.tsx` ficam com um agente por vez.
5. **Revisão cruzada antes do merge.** O outro agente revisa `git diff main...<branch>` e roda `npm run lint && npm run build && npm test`. Merge em `main` pelo humano, ou pelo Claude quando o humano delegar, sempre depois da revisão.
6. **Ao terminar:** atualize o item do backlog (status + branch), deixe o worktree limpo e reporte o que foi verificado e o que ficou pendente.

### Canal direto Claude → Codex

O Claude Code orquestra: aciona o Codex pela CLI, lê a resposta e consolida para o humano. O humano continua atribuindo tarefas e aprovando merges.

```bash
# Tarefa (edita só o worktree do Codex); prompt via stdin, pois o PowerShell 5.1 quebra aspas em argumentos
codex exec -C ../PRGB-codex -s workspace-write - < tarefa.md
# Revisão (somente leitura) de uma branch do Claude
codex exec -C ../PRGB-claude -s read-only - < revisao.md
```

- Toda mensagem do Claude ao Codex começa com `[Claude → Codex]` e diz: tarefa ou pedido de revisão, branch/commit, e o que devolver.
- O Codex responde em texto ao final da execução: o que fez, o que verificou (lint/build/test), o que ficou pendente. Se precisar de algo do Claude, termina com `[Codex → Claude] <pergunta>`.
- O Codex não faz commit (o sandbox não grava no `.git` do repositório principal): o Claude revisa, roda lint/build/test e commita com "Implemented by Codex, reviewed by Claude."
- Arquivos sempre em UTF-8: já houve um "Ú" virando "?" numa gravação do Codex.

### IBM Bob no protocolo

O IBM Bob (agente sem acesso a terminal) participa como **revisor e implementador de tarefas de código/documentação** em worktree próprio. Roda sem terminal, então Bob:
- Lê arquivos, implementa mudanças e reporta o diff ao humano.
- Não faz commit nem roda lint/build: o humano ou o Claude executam a validação antes do merge.
- Toda tarefa entregue pelo Bob deve ser revisada com `npm run lint && npm run build && npm test` antes de fazer merge em `main`.

---

## Problemas Conhecidos (Backlog de Melhoria)

Formato: `- [ ] **Item** — descrição` + `(@agente, rodada, branch, status)`.

### Divisão de áreas
- **@claude:** `src/services/` (áudio, DSP, pitch, parser, scoring, records, nickname, challenge, backend), testes, documentação e orquestração.
- **@codex:** `src/context/`, `src/components/`, `App.tsx` (UI, estado, canvas), PWA.
- **@bob:** tarefas sem terminal em qualquer área, atribuídas pelo humano; o Claude roda lint, build e testes e revisa antes do merge.
- Item que cruza áreas espera o dono da outra área liberar o arquivo.

### Rodada 1 — destravar o build (concluída, merge em `main` 4ba14eb)
- [x] **Build quebrado** — tipos `Float32Array<ArrayBuffer>` em `ampEngine.ts` + imports não usados (@claude, `bb447da`, aprovado por @codex)
- [x] **Canvas não responsivo** — ResizeObserver em `PracticeGame.tsx` (@codex, `77d100c`, aprovado por @claude)
- [x] **Estado monolítico** — `AudioSessionContext` + `ModalsContext` (@codex, `77d100c`, aprovado por @claude)
- [x] **PRGB Amp recriada a cada reconexão** — AudioContext e amp reaproveitados entre `start()` (@codex, `77d100c`, aprovado por @claude; não testado com interface real)

### Rodada 2 — fundação de áudio e parser (concluída, merge em `main` 1a77f10)
- [x] **Pitch detection incompleta** — `stringEstimate`/`fretEstimate` (posição de casa mais baixa, `setTuning`), fade de ganho na reconexão, fila start/stop, fallback de device (@claude, aprovado por @codex)
- [x] **Parser de tabs** — **bug grave corrigido**: cordas do JSON bruto são 0-indexed (todas as notas saíam uma corda acima); ties, grace notes, dead/ghost/tapping/harmonic/bend (@claude, aprovado por @codex)
- [x] **Sem persistência** — `preferences.ts` (@codex, aprovado por @claude)
- [x] **Performance do Canvas** — camada estática em OffscreenCanvas, Path2D, DPR, pitch fora do render do React (@codex, aprovado por @claude)

### Rodada 3 — metrônomo, testes e PWA (concluída, merge em `main` 058b7fc)
- [x] **Integração dos novos campos** — tuning da tab no pitch, device efetivo persistido, dead/grace/ghost sem penalidade, bend aceita base ou alvo (@codex, aprovado por @claude)
- [x] **Sem tratamento de erros na UI** — `ErrorNotice` + `uiErrors.ts` (@codex, aprovado por @claude)
- [x] **Metrônomo impreciso** — `beatGrid` (compasso + mudanças de tempo) e `MetronomeScheduler` no relógio do AudioContext; `initialBpm` corrigido (@claude; a revisão de @codex achou 4 bugs — primeiro clique, contexto suspenso, anacruse, retomada — corrigidos com testes e aprovados)
- [x] **Sem testes** — Vitest nos services; cada correção tem teste que falha no código anterior (@claude)
- [x] **Sem PWA/offline** — manifest + service worker do app shell gerado no build; tablaturas nunca vão para o cache (@codex, aprovado por @claude; testado offline no Edge com o build de produção)

### Rodada 4 — ranking Supabase (concluída, em `main`)
- [x] **Ranking online** — `supabase/migrations/` (ranking, retention, reaccept_terms), `src/services/backend/rankingApi.ts`, `src/services/backend/supabaseClient.ts`, `src/services/scoring.ts`, `src/services/records.ts`, `src/services/nickname.ts`, `src/context/rankedRun.ts`, `src/context/ranking.ts`, `src/context/RankingProvider.tsx`, componentes de ranking (@claude/@codex)
- [x] **Edge Function register-part** — conta notas do lado do servidor para limitar scores; `supabase/functions/register-part/` (@claude). Desde a Rodada 14 (A6) ela só devolve faixa já guardada e não consulta fonte externa: o ranking vale só para conteúdo semeado
- [x] **LGPD** — `src/content/legal.ts`, `src/context/localData.ts`, `src/context/legalRoute.ts`, `src/components/LegalPage.tsx`, `src/components/LocalDataControls.tsx`, `src/components/DeleteAccountConfirm.tsx` (@claude/@codex)
- [x] **Desafios** — `src/services/challenge.ts`, `src/components/ChallengeCard.tsx`, `src/components/ChallengeSharePanel.tsx` (@claude/@codex)

### Rodada 5 — dupla online (concluída, em `main`)
- [x] **Serviço das salas** — `src/services/backend/roomChannel.ts`, migrations `room_realtime` e `room_data_export`; testado no Supabase real por script, com duas contas: vagas, canal privado, presença, mensagens e saída do anfitrião (@codex, @claude)
- [x] **Interface da dupla online** — `RoomModal`, `RoomProvider`, `room.ts` (estado puro, com testes), `OnlinePracticeGame`, `OnlineHud`, `OnlineResultPanel`: lobby, escolha de faixa, início no mesmo relógio, placar da equipe e revanche. Partida online nunca vale para o ranking (@bob, revisada e corrigida por @claude; testada no Supabase real com dois navegadores e microfone sintético)
- [x] **Alinhar histórico de migrations** — as migrations `room_realtime` e `feedback` foram aplicadas manualmente pelo SQL Editor fora do histórico do CLI Supabase (o remoto tem 4 entradas contra 7 arquivos); precisa reconciliar com `supabase migration repair` antes do próximo `supabase db push` (@claude) **Conferido por SQL em 2026-11-30:** todos os objetos das 8 migrations existem em produção (18 funções, 6 tabelas, 3 jobs do cron, a semente); só o histórico difere (remoto: `20261030014128`, `20261030014425`, `20261030171216`, `20261030171219`). O `supabase migration repair` (4 `reverted` + 8 `applied`) está pronto, mas o CLI exige o OK do humano para gravar em produção, e não foi executado. **Resolvido em 2026-12-01:** com o OK do humano, `supabase migration repair` (4 `reverted` + 8 `applied`, `--remote=<ref> --yes`); `migration list` mostra local e remoto iguais nas 8 migrations e `db push --dry-run` responde "Remote database is up to date" (@claude)

### Rodada 6 — Play Free (concluída, em `main`)
- [x] **Play Free** — modo livre, sem música nem pontuação: mostra nota, frequência, afinação, corda, casa, nível e clareza, e o histórico nas seis cordas; serve também para testar a entrada de áudio (@bob, revisado e corrigido por @claude; testado no navegador com microfone sintético, não com guitarra)

### Rodada 7 — entrada e saída de áudio e relatos (concluída, em `main`)
- [x] **Rota de áudio** — sai sozinho do microfone do PC, saída escolhida com `setSinkId`, medidor em dB. Interfaces USB podem devolver a saída para a própria entrada: antes de abrir o monitor no mesmo aparelho, um tom de -40 dBFS testa o retorno. **Não reproduza esse laço em teste**: ele satura a saída da interface (@claude; validado no hardware real, sem guitarra tocando)
- [x] **Caixa de reportar problemas** — RPC `submit_feedback` com a chave pública, sem conta nem consentimento; guarda categoria, tela e texto, limite de 60 por hora para todos, apagados em 180 dias. Os relatos são lidos na tabela `feedback`, no painel do Supabase (@claude)

### Rodada 8 — áudio no Firefox, conformidade e som neural (concluída, em `main`)
- [x] **Laço de saída** — o teste de retorno só funcionava em silêncio, rodava uma vez e nem existia no Firefox. Agora: rajadas a 7 kHz, vigia por timer que fecha o monitor com a entrada saturada, monitor fechado antes de trocar a saída (@claude; validado com a interface real no Edge e no Firefox)
- [x] **Painel de rota** — dispositivos por aparelho, buffer, reamostragem, baixo consumo, compensação, ganho de entrada e gate, com o caminho do som ao vivo (@claude)
- [x] **Saída no Firefox** — ele não roteia AudioContext: o som vai por um `<audio>` com `setSinkId` e, se preciso, `selectAudioOutput` (@claude; latência maior que no Chromium, não medida)
- [x] **Conformidade** — alegações sem prova, nomes de terceiros, Política, Termos, aviso de armazenamento, licenças, contraste e teclado. Auditorias: axe 0 violações, Tab em todos os controles, site só fala com o próprio domínio (@claude; não é parecer jurídico)
- [x] **Som neural** — modelos .nam e IR do jogador, sem incluir modelos; WaveNet padrão usa ~30% de um núcleo deste PC (@claude; testado com modelos sintéticos, não com um .nam real)
- [x] **Build sem avisos do projeto** — o worklet e o wasm do motor ficam ao lado do módulo, fora do precache, e o React vai num chunk próprio. O aviso `cache-dir` vem do ambiente da Vercel, não do repositório (@claude)

### Rodada 9 — navegação (concluída, em `main`)
- [x] **Menu e abas** — Exercícios, Músicas, Modos, Áudio e Ranking sempre à mão; o estado do áudio é um botão que abre o painel. Abaixo de 1024 px vira barra de abas (@claude; testado em 320, 390, 768, 1024 e 1440 px)
- [x] **Landing** — duas ações no topo, modos e preparo da guitarra logo abaixo, aviso de armazenamento no fluxo da página, sem cobrir botões (@claude)
- [x] **Botão Voltar do navegador** — cada camada aberta (jogo, dupla, sala, Play Free e cada modal) tem entrada própria no histórico, criada ao abrir; Voltar fecha a de cima, uma por vez, em vez de sair do site. Nunca crie entrada sem gesto do usuário, porque o Chromium passa a pular todas as entradas do site: nada de entrada em reação ao Voltar, e os painéis de resultado, que abrem sozinhos, ficam fora do histórico. Exceção da 1.0.1: uma **partida em andamento** não se perde com o Voltar. A camada do jogo registra um guard (`backGuard.ts`, consultado em `historyLayers.ts`); se ele diz que a jogada está em andamento, o Voltar pausa, pergunta "Sair da partida?" (ou "Encerrar a sessão?") e a camada **volta para a entrada em que estava** com `history.go(+n)`: é uma travessia até uma entrada que já existia, nunca um `pushState` em reação ao Voltar. A pergunta aberta assim não tem entrada própria (`selfOpened`); o Voltar de novo, o Esc e "Continuar tocando" a fecham e a música volta depois da contagem de 3 s. Título da aba por tela (@claude; testado no Edge e no Firefox, sala online só por leitura do código)
- [x] **Continuar** — quem volta ao site vê a landing com um cartão da última música, em vez de cair direto no jogo. Abrir o site não chama mais o provedor de tablaturas (@claude)
- [x] **Ranking visível** — o menu abre o placar do exercício, sem conta (@claude)
- [x] **Painel de Áudio** — diagnóstico primeiro, duas colunas, ajustes avançados recolhidos (@claude; testado com microfone sintético, não com a interface real)
- [x] **Jogo e Play Free no celular** — sem rolagem lateral, folha "Mais", seta de voltar e pista com pelo menos 45% da tela (@codex, revisado por @claude)
- [x] **Bundle sem metadados do deploy** — a leitura dinâmica de `import.meta.env` publicava todas as variáveis `VITE_` do build, inclusive as da Vercel; um teste barra a volta dela (@claude)

### Rodada 10 — exercícios e contagem (concluída, em `main`)
- [x] **Contagem antes de tocar** — 5 s em tempo real antes de uma partida desde o início, com botão Pular: as primeiras notas esperam na tela, andam nos 2 s finais e o último compasso tem cliques. Retomar não conta de novo. Na dupla online, a contagem que já existia subiu para 5 s (@claude)
- [x] **Biblioteca de exercícios** — nove categorias e 1.891 variantes geradas por regras de teoria, em `musicTheory.ts` e `exercises.ts`. Os testes conferem cada variante: notas na escala, casas válidas, compassos completos, id único. Funciona offline. Recorde pessoal e desafio funcionam; ranking, não: o servidor só conhece a demo e as músicas baixadas (@claude)
- [x] **Acordes pontuados pela tônica** — a detecção é monofônica. Medido com cordas sintetizadas: num acorde batido ela devolve a tônica, em geral uma oitava abaixo, então o jogo julga o acorde uma vez, pela tônica (Perfeito) ou por outra nota dele (Bom), com 80 ms a mais de tolerância. Não separa A de Am, e a tela diz isso. No arpejo, com cordas soando juntas a leitura vira o acorde: outra nota do acorde conta como Bom (@claude; testado tocando com cordas sintetizadas: 100% tocando certo, 15% a 31% tocando errado; não testado com guitarra real)
- [x] **Teste de latência** — a detecção tem atraso e o jogo não compensava: tocando no tempo exato, 0 de 29 notas viravam Perfeito. O teste mede esse atraso e preenche a compensação que já existia nos ajustes avançados: 12 notas em ritmo fixo, com a velocidade e o desenho do jogo, porque o jogador antecipa em vez de reagir; descarta as 2 primeiras, usa a mediana, tira os toques fora do padrão e pede para repetir se a mão variou demais. O resultado sugere o teste quando dá muito Bom e pouco Perfeito (@claude; testado tocando com cordas sintetizadas: de 0 para 22 a 28 Perfeitos em 29 notas, e sem nenhum erro depois do ajuste; não testado com guitarra real)
- [x] **Desafio do exercício** — "Desafiar um amigo" nunca funcionou no exercício: o artista "Exercício PRGB" contém um termo reservado do filtro. Agora é "Exercício original" (@claude)
- [x] **Mais folga para acertar** — a leitura da nota só chega depois da palhetada, então quase toda nota perdida passava do limite do lado do atraso, principalmente sem o teste de latência. As janelas ficaram assimétricas: Perfeito de 70 ms antes a 110 ms depois da linha, Bom de 150 ms antes a 260 ms depois. A nota certa uma oitava fora conta como Bom, e a compensação agora acompanha a velocidade da música (@claude; medido no build de produção com cordas sintetizadas e mãos simuladas: sem o teste e com 60 ms de atraso de interface, a escala foi de 48% a 62% para 90% a 100% de acertos; tocando errado, a escala segue em 34% e os acordes foram de 8% para 15%; não testado com guitarra real)

### Rodada 11 — modo treino (concluída, em `main`)
- [x] **Modo treino** — nos exercícios, um botão repete o exercício sem parar: a volta seguinte começa onde a anterior termina, sem contagem, e já aparece chegando na pista. Os pontos somam; desligar termina no fim da volta. Mais de uma volta não vale recorde nem desafio (@claude; testado com cordas sintetizadas: 3 voltas seguidas, 87 de 87 notas; não testado com guitarra real)

### Rodada 12 — CAPTCHA na entrada do ranking (concluída, em `main`)
- [x] **Verificação contra robôs** — a conta anônima nascia sem nenhuma checagem. Com `VITE_TURNSTILE_SITE_KEY`, a entrada do ranking mostra o CAPTCHA da Cloudflare depois das caixas de 18+ e consentimento, e o token vai junto na criação da conta; reaceite e sessão já salva não pedem. Sem a chave, nada muda. Política e Termos descrevem a Cloudflare; `LEGAL_VERSION` foi para 2026-11-04 e quem já tem conta reaceita (@claude, dividido em dois subagentes; widget `PRGB` criado na conta Cloudflare do humano para prgb.vercel.app e localhost; testado com a chave de teste, sem criar conta; com a chave real, o navegador automatizado recebe "Confirme que é humano", como esperado)

### Rodada 13 — endurecimento, a partir de uma auditoria de checklist (em `claude/endurecimento`)
- [x] **Auditoria** — 456 itens em 28 áreas, divididos entre quatro subagentes e o Codex, só leitura. Segurança de dados, RLS, autorização, SQL e LGPD estão em ordem; as falhas ficavam em operação e defesas de borda (@claude, @codex)
- [x] **Lint da `main`** — o merge do CAPTCHA entrou com erro de lint em `CaptchaField.tsx`, porque só os avisos foram contados e não o código de saída; corrigido, e o CI agora barra isso (@claude)
- [x] **CI e Dependabot** — `.github/workflows/ci.yml` roda lint, build, testes e `npm audit --omit=dev` a cada push na `main` e em cada pull request; Dependabot semanal para npm e mensal para as actions (@claude; do YAML só a estrutura foi conferida, a primeira execução real é no GitHub)
- [x] **Tela de recuperação** — `ErrorBoundary` em vez de página branca; nada sai do navegador (@claude; provado no Edge com um erro forçado)
- [x] **Cabeçalhos de segurança** — CSP, nosniff, anti-framing, Referrer-Policy e Permissions-Policy; rewrites do acervo restritos; `security.txt`, `robots.txt`, `sitemap.xml` e metadados (@claude; CSP provada no Edge com zero violações nos fluxos principais, incluindo um `.nam` sintético e o Turnstile; os rewrites foram conferidos com `@vercel/routing-utils`; não testado: Firefox, `.nam` real e o rewrite real na Vercel)
- [x] **Rede do acervo** — timeouts (12 s busca e meta, 20 s tab), uma retentativa em erro de rede ou 5xx, validação das respostas com mensagem própria para formato inesperado, e erro distinto para salas lotadas do Realtime (@claude; os nomes dos sinais do Realtime vêm da documentação, não de teste no servidor)
- [x] **Limites de abuso no banco** — `rpc_quota` por jogador e hora (`create_profile` 5, `update_nickname` 10, `join_room` 30, `export_my_data` 10), mesmo texto de relato no máximo 3 vezes por hora, histórico do pg_cron apagado em 30 dias. Só chamadas bem-sucedidas contam (@claude; testado em PGlite; **migration ainda não aplicada em produção**)
- [x] **Acessibilidade e 404** — rótulo visível na busca, aviso de carregamento do modelo neural, alvos de 44 px e página não encontrada para caminhos fora da raiz (@codex, revisado por @claude)
- [x] **Operação** — `docs/operacao.md` (inventário, MFA, plano de incidente, backup, rotação de chaves), `scripts/backup-db.sh`, README e CHANGELOG atualizados (@claude; o script de backup não foi testado)
- [x] **Aplicar a migration de limites** — `rpc_quota` e os jobs `prgb-rpc-quota-retention` e `prgb-cron-history-retention` existem em produção (conferido por SQL em 2026-11-19); o histórico do CLI Supabase não lista a migration, como as outras aplicadas pelo SQL Editor (@claude)
- [ ] **Revogar a chave `anon` legada do Supabase** — a chave publicável está em Production e Preview desde 2026-11-27 e o bundle publicado só traz ela; a `anon` e a `service_role` legadas seguem ativas. Falta o humano testar o site publicado (conta, partida ranqueada, placar, dupla), conferir que a `register-part` não dá 401 `Invalid JWT` (até 2026-11-30 os logs não tinham nenhuma chamada) e desativar as legadas (`docs/operacao.md` 7.1, passo 8; o CLI não tem o comando). `SUPABASE_SECRET_KEYS` já existe nos segredos da função (@humano)
- [x] **Backup restaurável** — ensaiado em 2026-11-30: dump de produção com `supabase db dump --remote=<ref>` (sem a senha do banco, exige Docker) e restauração num Supabase local com contagens iguais às de produção em todas as tabelas. O ensaio achou um erro no procedimento (as 4 tabelas semeadas pelas migrations precisam de `truncate ... cascade` antes de carregar os dados) e que o dump leva `auth.sessions` e `auth.refresh_tokens`; ambos em `docs/operacao.md` seção 5. `backup-db.sh` rodou de ponta a ponta só contra o banco local e agora usa `--remote=`. **Não testado:** login de um jogador restaurado numa instância hospedada (@claude)
- [x] **Monitoramento externo (básico)** — `.github/workflows/uptime.yml` carrega o site a cada 30 minutos e procura o app e o service worker; falha avisa por e-mail do GitHub. É uma rede de segurança, não um serviço de monitoramento: o GitHub pode atrasar ou pular execuções e pausa agendamentos após 60 dias sem atividade no repositório. Não cobre o Supabase (@claude)
- [ ] **Relatos sem anti-robô** — um robô que varia o texto ainda esgota os 60 relatos por hora; só CAPTCHA validado numa Edge Function ou limite por IP resolve, e ambos mexem na Política (decisão do humano)
- [ ] **Ambientes separados** — previews e `.env.local` usam o projeto Supabase de produção; criar um segundo projeto gratuito (humano)
- [x] **Testes de ponta a ponta no repositório** — `npm run e2e` (Playwright, `e2e/*.e2e.ts`, `playwright.config.ts`): build própria em `dist-e2e/`, `vite preview`, microfone falso, CSP do `vercel.json` aplicada à página e toda requisição para fora do servidor abortada. Cobre: landing sem erro de console nem violação de CSP; "Tocar agora" com a contagem de 5 s no meio e a pista sem mudar de altura; um exercício inteiro até "Prática concluída"; Aparência (clicar em interruptor não rola a página, escolhas persistem ao recarregar); nenhum estouro lateral nem diálogo maior que a janela em 1366x768, 1280x600 e 390x844 (8 telas); Voltar fecha uma camada por vez. Os arquivos terminam em `.e2e.ts` porque o Vitest coleta todo `.spec.ts`. Job `e2e` no CI, separado e com `continue-on-error` até a primeira execução real no GitHub (@claude; passa no Edge no Windows; **não testado**: Chromium do Playwright no Linux, Firefox, WebKit, fluxos com Supabase)
- [x] **E2E contra um Supabase local** — `npm run e2e:supabase` (`e2e/supabase/*.e2e.ts`, `playwright.supabase.config.ts`, `scripts/e2e-supabase.mjs`; seção 12 de `docs/operacao.md`). 8 testes em ~1,5 min contra `supabase start` em Docker: placar sem conta; conta com consentimento; partida ranqueada do exercício original aceita pelo servidor e no placar semanal e geral; exportar e excluir a conta (nada sobra no banco); limite por hora de `update_nickname` (o 11º é recusado); dupla online com dois navegadores (sala, faixa, pronto, início no mesmo relógio, mesmo placar da equipe, sair e voltar, sala cheia, código desconhecido). A `register-part` respondeu 200 com a **chave publicável** + JWT do jogador e `verify_jwt = true` no Supabase local (risco do passo 4 do runbook 7.1 reduzido, não provado na produção). Nada de produção é tocado: guarda de URL local, chaves só em memória, requisições fora da API local abortadas, contas apagadas no fim (@claude; testado só no Edge do Windows com Docker Desktop; **não testado**: o job `e2e-supabase` do CI no GitHub, Chromium do Playwright no Linux, o Turnstile (CAPTCHA desligado no local), `create_profile` a 5 por hora; achado menor do app: ao excluir a conta, o `/auth/v1/logout` responde 403 e o navegador registra um erro no console, sem efeito para o jogador)
- [ ] **Safari e celulares reais** — nunca testados (humano)

### Rodada 14 — repertório próprio, progresso, acervo experimental e aparência (em `main`)
- [x] **Repertório próprio** — peças de domínio público escritas em notação compacta, uma por arquivo em `src/content/songs/`, carregadas sob demanda; a tela `RepertoireLibrary` é a porta de entrada das músicas e o acervo externo ficou dentro dela, como extra experimental. Funciona offline: o chunk da tela e o das peças entram no precache (@claude/@codex; só a "Ode à Alegria" existe e **a revisão humana dela está pendente**; não testado com guitarra real)
- [x] **Progresso local** — estrelas por peça, palhetas e dias de ensaio da semana, mostrados no resultado de uma partida solo; fica só no navegador, entra na exportação e na exclusão dos dados locais (@claude; não testado no navegador com uma sessão longa)
- [x] **Acervo externo experimental** — aviso na tela, cache de 5 minutos, recuo de 60 s quando ele recusa (403/429) e `VITE_ACERVO_ENABLED=false` para esconder todo caminho até ele. O ranking só aceita o que está semeado no banco (por ora, só a demo) (@claude/@codex)
- [x] **Aparência** — seis temas, estilos de nota, personalização de cordas, efeitos opcionais do canvas (desligados por padrão), estilos de componentes, três tipografias e quatro fundos; persistência em `prgb:appearance:v1`, aplicada antes da primeira pintura por `public/appearance-boot.js`. Original com os padrões é idêntico ao visual anterior. Entra na exportação e na exclusão dos dados locais e na Política, sem mudar `LEGAL_VERSION` (nada sai do dispositivo). Brilho do COMBO também no HUD; fontes IBM Plex e as telas próprias entram no precache. Contrato em `docs/aparencia.md` (@claude/@codex; medido só por testes unitários e build; **não testado**: telas no navegador real, Firefox, Safari, celulares, contraste de cada tema com leitor de tela, efeitos com guitarra tocando)
- [x] **Tela de Aparência** — tela cheia lazy (`AppearanceScreen` + `components/appearance/`): seis categorias, preview ao vivo com o mesmo desenho do jogo, presets, restaurar padrões e entrada no cabeçalho com camada própria no histórico. Testada no Edge (1280, 390 e 320 px; seis temas; persistência; Voltar; teclado; jogo com estilo de nota e esquema de cordas); o chunk está no precache. Não testado: Firefox, Safari, celular real, leitor de tela, hover/foco/active reais, offline com o service worker instalado, guitarra real (@claude)
- [x] **Mais peças** — Greensleeves, Minueto em Sol (Petzold), Brilha brilha estrelinha e seis originais (riffs e progressões), cada uma com teste de melodia independente e linha em `docs/repertorio.md`. A UI mostra "Em revisão" até alguém tocar e marcar `reviewed: true` no catálogo; só a Ode foi aprovada. Descartadas por falta de segurança na melodia: Atirei o pau no gato, Ciranda cirandinha, O cravo e a rosa, Para Elisa e Canon em Ré (@claude; ninguém tocou as novas)
- [x] **Tela Meu progresso** — nível, ensaio da semana com meta de 3/5/7 dias, palhetas e conteúdo tocado, lazy e no cache offline (@claude; testada no Edge em 1280/390/320 px; offline provado com o service worker)
- [x] **Orçamento de bundle** — `npm run check:bundle` no CI falha se o JS gzip passar dos limites de `scripts/check-bundle-size.mjs` (@claude)
- [x] **register-part somente leitura (A6)** — publicada no Supabase em 2026-11-17 (versão 3, `verify_jwt` mantido, pelo CLI)
- [x] **Semear a Ode no ranking (B3)** — migration `20261117120000_seed_repertoire.sql` rodada em produção em 2026-11-17 (linha conferida: 62 notas, 53333 ms, 32700 pontos) e `rankable.ts` na `main`. **Não testado**: uma partida ranqueada da Ode no site publicado (precisa de conta e microfone)

### Rodada 15 — trilha de evolução e busca em destaque (em `main`)
- [x] **Busca no acervo em destaque** — botão "Buscar uma música" na primeira tela, item "Buscar" no menu e cartão na seção "O que você quer tocar?"; some com `VITE_ACERVO_ENABLED=false`. Sem o nome do provedor na interface. Aumenta a exposição ao maior risco legal do projeto (ver Pendências) (@claude; já publicado na `main`; não testado: Firefox, Safari, celular real, busca com rede real)
- [x] **Mais exercícios** — 58 exercícios novos: primeira posição, aranha, palhetada em semicolcheias, trinado, slides, pentatônicas emendadas e frases, três notas por corda (posições 2 a 7), acordes abertos e de pestana, progressões, ritmo e funk. Biblioteca: 154 exercícios, 3.339 variantes, todas conferidas pelos testes (@claude)
- [x] **Trilha de evolução** — `trail.ts` e `TrailScreen`: 15 etapas, 148 passos (hoje 16 etapas e 154, ver Rodada 19), do mais fácil ao mais difícil, com estrelas e "Continue daqui"; nada bloqueado e sem texto de perda ou urgência (um teste confere). Pesquisa e critérios em `docs/trilha.md`. Testada no Edge em 1280, 390 e 320 px (abrir pela landing, Voltar, tocar um passo). **Não testado**: a ordem com quem toca, guitarra real, Firefox, Safari, celular físico, leitor de tela (@claude)

### Rodada 16 — sessões de prática (em `main`)
- [x] **Sessão de prática** — fila de exercícios tocados em sequência, sem voltar ao menu: faixa "A seguir" com contagem de 10 s (pausar, pular, encerrar) na versão original, **substituída na Rodada 18**: os exercícios seguem direto, com contagem de 3 s, e o resumo vem só no fim (exercícios, tempo, estrelas, precisão média). Três jeitos de montar (etapa da trilha, por tempo de 10/15/20 min, à mão) e duas formas de alongar (rodar 3/6/12 tons de quarta em quarta; todos os jeitos de tocar). Estrelas, recordes e ensaio da semana contam como em qualquer partida; não vale para o ranking e nada novo é gravado. Detalhes em `docs/sessoes.md` (@claude; testada no Edge em 1280, 390 e 320 px com microfone sintético: montar, tocar duas peças, pausar a contagem, avanço automático, resumo, Voltar. **Não testado**: sessão longa de verdade, guitarra real, Firefox, Safari, celular físico, leitor de tela; a ordem e as fatias do "por tempo" não foram validadas com quem toca)

### Rodada 17 — primeira carga menor e ranking automático (em `main`)
- [x] **Primeira carga** — `App.tsx` carrega o jogo, o Play Free, a dupla online e os modais por `lazy` (`OnDemand` só monta depois da primeira abertura); os chunks entram no precache por caminho em `vite.config.ts`. Entrada 120,6 para 59,8 kB gzip; entrada + React 186 para 126 kB. `check:bundle` limita a primeira carga e a entrada; o total só protege o cache offline. Não feito: separar `PRIVACY_POLICY`/`TERMS_OF_USE` de `legal.ts` (a rota por hash resolve as seções de forma síncrona) (@claude; testado no Edge com o build: jogo, modal de áudio e entrada do ranking abrem; offline com o service worker não retestado)
- [x] **Ranking automático** — com conta, a partida de conteúdo rankeável já nasce valendo (velocidade 1× e sem saltos, como antes); sem conta, botão "Crie uma conta para valer no ranking" abre a entrada, e criar a conta com o jogo aberto liga o ranking. A chave "Valer para o ranking" foi removida; se a checagem falhar, aparece "Tentar o ranking de novo" (@claude; testado em DEV com as cenas `ranking-automatico` e `ranking-sem-conta`; **não testado**: partida ranqueada real com conta e Supabase)

### Rodada 18 — todas as variações de um exercício (em `main`)
- [x] **Tocar todas as variações** — o modo "Todas as variações em sequência", escolhido no topo da biblioteca, monta uma sessão com os 12 tons e todos os jeitos de tocar (`expandItem`), com a contagem e o tempo estimado; escolha de tons (só este, 3, 6 ou 12; padrão 3) e Encerrar sessão a qualquer hora. Não há botão extra em cada cartão. Na sessão, um exercício vai direto para o próximo (terminando 800 ms depois da última nota) e os resultados só aparecem no fim, com a lista de cada exercício (@claude; testado no Edge com o build: 6 variações, passou do 1º para o 2º sozinho em ~17 s sem modal e o 2º começou a tocar; **não testado**: sessão longa inteira, guitarra real)

### Rodada 19 — revisão crítica (em `claude/revisao`, correções em seis branches `claude/fix-*`)
- [x] **Revisão crítica** — seis revisores independentes, só leitura: 89 achados, nenhum de segurança crítico ou alto. Relatório com dono e plano de correção em `docs/revisao-critica.md` (@claude)
- [x] **Segurança e documentação (F6)** — backup local com 7 dias e sem `play_sessions` (SEG-02); `image` do meta validado em `tabsApi.ts` e `tabNormalizer.ts` (SEG-05); textos do anfitrião na sala filtrados por `textSafety.ts` (SEG-06); riscos aceitos e procedimentos (moderação por SQL, cotas, rate limit, origens) em `docs/operacao.md` seção 11 (SEG-01/03/04/08/10); README, mapas do AGENTS.md e do CLAUDE.md, CHANGELOG, metadados do `index.html`, documentos de identidade como histórico e nomes de terceiros fora de comentários e fixtures (ENG-05, CONT-04/07/08/10/11/17/18) (@claude; testado só por testes e build)
- [ ] **Limite por tentativa falha (SEG-03)** — `update_nickname`, `create_profile` e `join_room` só contam chamadas bem-sucedidas; decisão de não entregar migration agora e a alternativa estão em `docs/operacao.md` seção 11.2 (@claude, decisão do humano) **Parcialmente resolvido (pentest de 2026-12-01, migration `20261201120000_pentest_hardening.sql`, ainda não aplicada em produção):** `join_room` agora conta palpite errado (`join_room_miss`, 20 por hora; o 21º é `rate_limited`, mesmo com o código certo) devolvendo `{"error": ...}` em vez de levantar exceção, porque a exceção desfaz o contador; `update_nickname` e `create_profile` seguem contando só chamadas bem-sucedidas (@claude)
- [x] **Aplicar a migration do pentest em produção** — `20261201120000_pentest_hardening.sql` (versão do consentimento só como data plausível, palpites de `join_room` contados, `nickname_key` com look-alikes e separadores). Ordem: publicar o app primeiro (o `roomChannel.ts` entende o erro devolvido), depois a migration. Conferido por SQL em 2026-12-01: dos 6 perfis, 2 contas de teste (`testerone` e `tester_one`) colidiriam pela regra nova; a migration deixa essas duas com a chave antiga (ninguém é renomeado nem apagado) e só os apelidos novos seguem a regra estrita. Testada em PGlite e no Supabase local (`npm run e2e:supabase`, 8 de 8); **não aplicada em produção** **Resolvido em 2026-12-01:** estava aplicada em produção quando fui aplicá-la (histórico `20261201120000 pentest_hardening`; provavelmente a integração do Supabase com o GitHub no push para `main`, não confirmado). Conferido por SQL: as 4 mudanças existem, 6 perfis, 5 com a chave nova e 1 com a antiga (uma das duas contas de teste), nenhuma chave duplicada ou vazia (@claude)
- [x] **Imagem de compartilhamento (CONT-01)** — `public/og-image.png` regerada em 2026-11-19 com "simulador de amplificador" (só o subtítulo mudou; @claude)
- [x] **Rate limit no Vercel Firewall (SEG-08)** — regra `Limite do acervo` publicada em 2026-11-19: 60 requisições por minuto por IP em `/api/tabs`, `/cdn/tabs` e `/cdn2/tabs`, negando o excesso (@claude; não testado com tráfego real)
- [ ] **Texto legal sobre o backup local e o envio automático ao ranking (SEG-02, SEG-07b)** — ações e decisões do humano; `LEGAL_VERSION` não foi alterado
- [x] **Jogo (F1)** — confirmação ao sair, legenda da 1ª partida, ajustes da sessão mantidos (`sessionSettings.ts`), timeout de 10 s no ranking (`RANKING_TIMEOUT_MS`; verificação automática silenciosa com `prepare(true)` e `abandonAutomatic()`), `judgeNotes()` separado do desenho no `PracticeGame` com `createLayer` (em `practiceLanes.ts`) para navegadores sem `OffscreenCanvas`, treino sem nota perdida na virada da volta, `AudioRouteNotice` no jogo (CORE-01, 03, 04, 07, 09, 10, 11; UX-02, 04, 07, 14, 15, 18, 19, 24, 25; SEG-07a) (@claude; testado no Edge com o build e por vitest; **não testado**: rede pendurada de verdade, Safari antigo, celular real, guitarra real)
- [x] **Áudio (F2)** — interface desconectada detectada pelo `ended` da track (`setDisconnectListener`), saída indisponível com aviso, MediaStream liberado se a abertura falha, volume com 4 casas, Play Free com a leitura do pitch isolada, rack do amp sem alegações (CORE-02, 05, 06, 08, 12; CONT-17; UX-13, 24; A11Y-02, 08) (@claude; vitest com os 4 testes novos falhando no código antigo; **não testado**: USB real, Firefox, navegador)
- [x] **Interface (F3)** — `LazyScreen`/`lazyWithRetry`/`LazyErrorBoundary`, "Tocar agora" com áudio, landing em grupos, nomes padronizados, estrelas e precisão explicadas, repertório com "Vale para o ranking", Aparência em português, alvos de 44 px (UX-01, 03, 05, 06, 08, 09, 11, 12, 13, 16, 17, 20, 21, 22, 23; ENG-02, 03, 08, 09; CONT-05; A11Y-01 a 05, 07) (@claude; testado no Edge com o build: landing em 320/390/1280 px, "Tocar agora" pedindo o microfone, falha de chunk com "Tentar de novo"; **não testado**: Firefox, Safari, celular real, leitor de tela)
- [x] **Conteúdo (F4)** — tons pela armadura, níveis 1 e 2 até a casa 20, trilha com 16 etapas e 154 passos, "Brilha, brilha" tradicional, textos em cifra e com "casa", glossário e contagem falada (CONT-02, 03, 06, 12 a 16, 20; UX-09, 10). Quem tinha estrelas nos passos cujo tom mudou (113, 124, 131, 132, 133, 136, 140, 145) deixa de vê-las na trilha; seguem salvas no tom antigo (@claude; **não testado**: ninguém tocou)
- [x] **Engenharia (F5)** — o SW não regrava o index (provado no Edge com dois builds), timeout de 3,5 s, build que falha com chunk lazy fora do precache, `check:precache` no CI, manifest sem `orientation`, patches de dependências, Node 22/24 no CI (ENG-01, 04, 06, 07, 10, 11, 12; CONT-09; SEG-09) (@claude; **não testado**: `skipWaiting`, Firefox, Safari)
- [ ] **Resíduos da revisão** — rótulo de tom na biblioteca mostra a grafia maior (Db) também para exercícios em tom menor (o título diz C#m); pré-carregar chunks no idle/hover (ENG-03); decidir 3 tons (biblioteca) x 1 tom (sessão) (UX-09); 2 avisos `only-export-components` em `AudioSessionContext` e 3 em `ModalsContext`, `useGamePalette` e `GameHud` (ENG-08); `npm:@supabase/supabase-js` em `register-part/index.ts` ainda na versão antiga. Lista completa em `docs/revisao-critica.md`
<!-- rodada 19: outros agentes -->

### Rodada 20 — profundidade, sombra-guia, começo da música, barra do jogo e UX (v1.0.0, em `main`)
- [x] **Pista e rolagem** — espaçamento fixo por ms de música (a velocidade só muda a rapidez; antes a pista andava a velocidade²), zoom da pista, `depthAt` (notas até 14% menores com a distância, igual em todas as cordas, nunca desloca X por corda), ponto de acerto proporcional (`hitLineX(width)`, ~28%) e velocidades de 0,25× a 2× (ranking e dupla seguem em 1×) (@claude; testes e Edge sem interface; **não testado**: guitarra real, acertar a 1,5× e 2×, Firefox, Safari)
- [x] **Cadência fixa de 60 Hz na análise do pitch** — o laço de leitura do `audioEngine` roda em `requestAnimationFrame`, então analisava tantas vezes por segundo quanto a tela pinta (143 em 144 Hz, 157 em 165 Hz, 30 numa tela lenta), e o debounce de ataque (3 leituras), a espera do legato (2), a regra da nota estável e o histórico do espelhamento foram calibrados para ~60 leituras por segundo: em tela rápida duravam menos tempo. `FixedCadence` (`fixedCadence.ts`) deixa passar um quadro por passo de 1/60 s do **relógio do áudio** (`AudioContext.currentTime`): soma o tempo decorrido, tira um passo a cada análise (taxa média exata, também com o relógio andando em saltos de 10 ms), tolera 20% de um passo para a tela de 60 Hz não perder quadro por chegar cedo, e depois de uma parada longa (thread ocupada, aba escondida) analisa uma vez, sem rajada para compensar. Num relógio parado (contexto suspenso) volta a analisar todo quadro, para um pitch preso ainda limpar. O medidor de nível e o gate do PRGB Amp continuam em todo quadro (o gate abre tão rápido quanto a tela deixa); só a análise (espelhamento do duo, NSDF, `trackAttack` e o aviso do pitch ao jogo) segue a cadência. O modo de baixo consumo analisa 1 passo em 3. `scoring.ts`, as janelas e o NSDF não mudaram. No navegador (Edge, microfone falso com uma palhetada a cada 0,5 s, taxa da tela emulada), análises por segundo e ataques contados em 6 s (≈ 13 palhetadas): 30 Hz 30 → 30; 60 Hz 60 (13–14 ataques) → 58–60 (13–14); 120 Hz 120 (21–22) → 60 (14); 144 Hz 143 (21) → 60 (16); 165 Hz 157 (24) → 60 (18). Com o motor real e sinais sintéticos (`audioEngine.test.ts`): 16 palhetadas em 165 Hz davam 20 ataques e agora 16, igual a 60 Hz; ligados e casa errada pontuam igual em 60, 120, 144 e 165 Hz (@claude; **não testado**: tela de alta taxa real, guitarra real, Firefox com `privacy.resistFingerprinting` (a precisão do relógio do áudio cai e a cadência pode oscilar); refaça o teste de latência: quem tem tela acima de 60 Hz ganha até ~1 quadro de 60 Hz a mais de atraso na leitura)
- [x] **Julgamento de notas ligadas** — a nota de destino de um hammer-on, de um pull-off ou de um slide (`hp` na nota, ou `slide` na anterior, na mesma corda, sem pausa e em outra altura) não exige palhetada: `buildJudgeContexts` (scoring.ts) classifica cada nota uma vez por tab e o jogo passa o contexto ao `judgeNote`. Ela acerta com a nota exata (nunca o semitom vizinho: é a nota anterior ainda soando), lida por pelo menos 2 leituras seguidas (`LEGATO_HELD_FRAMES`) e depois de uma mudança de nota que nenhum acerto anterior usou (`changeId`, novo em `DetectedPitch`: conta toda mudança de nota estável, mesmo a que o debounce de ataque engole). Janela: +60 ms depois da linha (`LEGATO_EXTRA_LATE_MS`), Perfeito só na janela normal. A origem de um slide aceita como Bom as alturas por onde o slide passa. Pontuação e `scoreLimits.ts` não mudaram. Simulado com o motor real e sinais sintéticos (ver `audioEngine.test.ts`): ligados a 1 casa, de 16 e 20 notas por segundo, 83% e 75% → 92%; tocar uma casa errada, 100% → 0%; segurar a primeira nota, 25% → 0% (@claude; **não testado**: guitarra real, palm mute e notas baixas contra `MIN_PITCH_VOLUME`, slide longo com a leitura passando por notas erradas, ligados a mais de 20 notas por segundo)
- [x] **Sincronia** — som de guia e metrônomo agendados no relógio do AudioContext, descontando `outputLatency` (`startTimeFor`), cancelados ao pausar e ao buscar; `noteTimeDiffMs` no julgamento (@claude; **não testado**: ao ouvido, `outputLatency` no Firefox, Safari e Bluetooth, trocar a velocidade com notas já agendadas)
- [x] **Sombra-guia** — `guideShadow.ts`: salto de corda em corda ancorado no relógio da música, cobre todas as notas de um acorde, estilos Sombra e Holograma, muitas opções e predefinições na Aparência (`appearance.guide`), fora do preset do tema e preservada na troca de tema; **sons de acerto e erro** desligáveis (`appearance.hitSounds`) (@claude; **não testado**: contraste nos seis temas e quatro fundos, duo, virada de volta do treino)
- [x] **Começo da música** — 5 s de pista vazia, contagem no centro (overlay, sem salto de layout), fade até a música começar; a legenda e o aviso de rota viraram overlays (@claude; Edge: altura do canvas constante; **não testado**: dupla online, treino, sessões longas)
- [x] **Barra do jogo e Aparência rápida** — grupos, estados, atalhos (Espaço, M, N, A, setas), gaveta que pausa e volta com contagem de 3 s, tela cheia sem perder a partida (@claude; Edge em 1280×600, 1920×1080 e 390×844; **não testado**: Voltar do navegador fechando a gaveta, dupla, leitor de tela)
- [x] **Relógio fora do React** — `commitClock` e `clockView`: de ~190 para ~4 renders por segundo tocando; `scheduleSynth` roda no `renderFrame` (@claude; medido no Edge; **não testado**: dupla, treino, sessões)
- [x] **Responsividade e UX** — alturas baixas, escala da fonte raiz em telas grandes (`index.css`), revisão em `docs/ux-revisao.md` com as correções P0 e P1 baratas (@claude; só Edge sem interface; decisões de produto abertas listadas no doc)
- [x] **Espaçamento automático das notas** — `noteSpacing.ts`: a escala horizontal base é uma janela de 4000 ms de música de ponta a ponta da pista (`LOOKAHEAD_MS`), não px por ms fixo; **numa tela estreita ela tem um piso de legibilidade** (`trackPixelsPerMs`, `READABLE_GAP_MS` = 250 ms): uma nota de diâmetro `d` pede pelo menos `1,05·d / 250` px por ms, então 360 px mostram ~2 s de música à frente em vez de 4 s (em 1366, 1920 e 2560 px o piso não age e o resultado é idêntico ao anterior, também com notas Grandes em 1366 e 2560). O piso só converte para pixels (depende da tela e do tamanho da nota); o fator por seção continua só da música. O fator segue a densidade da música (intervalos entre ataques numa janela de 2 s, percentil baixo): 1 numa zona morta (240 a 900 ms de intervalo, então peça uniforme = 1× simples), **menor** em trechos rápidos (até 0,7: a pista anda mais devagar em px/s e cabem mais notas) e **maior** em trechos lentos (até 1,5, o teto do conforto), com rampas de 1,5 s que começam antes do trecho rápido; a posição de qualquer coisa na pista é `lineX + S(t) - S(posição)`. **Sem sobreposição:** duas notas ou blocos vizinhos de uma corda nunca se tocam, em nenhuma tela (360 a 3840 px) nem tamanho de nota; sempre sobra folga de 0,1 diâmetro (`MIN_GAP_FRACTION`), medida com o mesmo desenho do jogo (`noteShapeOf` e `layoutBlockPx`). Cada par de vizinhas cede espaço nesta ordem, o mínimo que basta: encurta a cauda da nota sustentada (sem virar bolinha), encolhe até `MIN_NOTE_SHRINK` (e nunca abaixo do piso legível), vira glifo compacto (só o número) e, no bloco de técnicas, aproxima os segmentos; só se ainda não couber a escala daquele trecho sobe (rampas suaves, só onde precisa, até 1,5x e, se nada menor existir, até `MAX_LIFT_FACTOR`; no catálogo nenhum trecho passa de 1,5x). No modo treino, a última nota de uma volta fica longe da primeira da seguinte. Relógio, julgamento, som e ranking seguem em tempo real. Teste de propriedade: catálogo inteiro x 7 larguras x 4 tamanhos, em Auto e em 0,75x. As notas de um hammer-on, pull-off ou slide podem se tocar (são um bloco). O fator depende só da música, nunca da tela, então os dois jogadores de uma dupla concordam. O cartão Espaçamento mostra "Auto ×0,8" ou "Auto ×1,3". Relógio, julgamento, som e ranking seguem em tempo real (@claude; catálogo inteiro: pior toque entre círculos 0 no notebook, na QHD e agora também no celular de 360 e 390 px (era 0,50 no riff funk e 0,2 a 0,4 em 5 exercícios de semicolcheias, antes do piso); medido no Edge; **não testado**: guitarra real, dupla online com duas telas, Firefox, Safari)
- [ ] **Detecção de pitch em AudioWorklet (avaliada, não aplicada)** — hoje o `audioEngine.ts` lê o `AnalyserNode` a cada `requestAnimationFrame` (janela de 2048 amostras, NSDF na thread principal). Medido no Edge sem interface (sinal sintético; a tela de 60 Hz foi emulada, e o navegador sem interface roda o rAF a ~200 Hz): o NSDF custa 1,43 ms em média (até 2,4 ms) por jogador contra 2,67 ms de uma fatia de áudio (128 amostras), então **não cabe numa só fatia da thread de áudio** (arriscaria falhas no som do monitor); repartido entre fatias, ele atrasaria o resultado em até um quadro. Um worklet só de captura (blocos de `sampleRate/60` amostras, detecção na thread principal ao receber o bloco) deu o mesmo atraso do ataque até o pitch (mediana 8–16 ms e p95 18–27 ms nos dois caminhos, com a thread principal livre e ocupada 6, 10 e 14 ms por tarefa) e **não reduziu o jitter** (desvio do intervalo entre análises 4,7 a 7,5 ms contra 0,8 a 4,9 ms). O que ele muda de verdade: (1) cobertura, 100% das janelas de 16,7 ms analisadas contra ~80 a 86% pelo rAF emulado, porque o rAF perde quadros quando a thread principal engasga (nesse teste, em tela de 60 Hz real, a perda ocioso tende a ser menor); (2) a cadência passa a ser fixa em 60 Hz em vez de seguir a taxa de atualização da tela. Em tela de 144 Hz o rAF analisa ~2,4× mais vezes do que os 60 quadros para os quais `ATTACK_DEBOUNCE_FRAMES` (3), `LEGATO_HELD_FRAMES` (2) e `heldFrames` foram calibrados: trocar para o worklet mudaria o julgamento desses jogadores sem teste com guitarra real. Decisão: não aplicar agora (ganho de atraso nulo, risco no núcleo do julgamento, sem como validar com guitarra). Alternativa barata e sem worklet, se a taxa da tela virar problema: o laço do rAF só analisar quando o relógio do áudio avançou um passo de `sampleRate/60` (cadência fixa de 60 Hz, mesmas funções). Scripts da medição fora do repositório: `%TEMP%\wk\jitter.mjs` e `nsdf-bench.mjs` (@claude; **não testado**: guitarra real, interface USB, Firefox, Safari, tela de 144 Hz real)
- [x] **Resíduos desta rodada** — `depthAt` virou `depthScaleAt`/`depthAlphaAt` (escalares, sem objeto por nota por quadro); `drawNote`/`drawBlock` saíram do componente para `laneDraw.ts` (um `LaneDrawEnv` preenchido a cada quadro: sem closures nem objetos por pista, e os 2 avisos `react(immutability)` do `PracticeGame` sumiram); `scheduleSynth` usa `synthSchedule.ts` (notas ordenadas uma vez, busca binária e uma janela curta por quadro, "já entregue" é um número por nota e volta, nada de chave de texto; equivalente à varredura antiga, provado por teste com 120 notas e 4 taxas de quadros); slider de posição com `aria-valuetext` ("1:05 de 3:20", muda só quando muda o segundo); `formatScale` e `guideSummaries` saíram dos arquivos de componente (menos 2 avisos `only-export-components`); `TechniqueLegend` guarda rótulo e descrição separados; "Mostrar as técnicas" na Aparência rápida e um exemplo de bloco (5 H 7 P 5 e 3 / 5) na prévia, desenhado com as funções do jogo; corpo escuro da sombra mais leve e menor enquanto a nota está longe (`proximity`, `GUIDE_FAR_OPACITY`, `GUIDE_FAR_SIZE`); texto "Perfeito!/Bom/Errou" nasce acima da nota, em diâmetros, sem cobrir o número; comentário do `basePixelsPerMs`; rótulo de tom da biblioteca segue o tipo do exercício (`keyChipLabel`: C#m, não Db, em categoria só de menores) (@claude; **bundle**: lazy não dá folga ao `check:bundle`, porque o total soma todos os chunks (e todo chunk lazy novo de `src/components` precisa entrar no `ownLazyContent` do `vite.config.ts`); o limite do total subiu de 340 para 350 kB (`TOTAL_MAX`, com o motivo no comentário do script) e o total está em 333,1 kB; o limite da primeira carga (140 kB) não mudou; **não testado**: duo, treino na virada de volta, guitarra real)

### Rodada 21 — leitura da tablatura, F0/F1 (v1.1.0, em `main`)
- [x] **F0: teste dourado do parser** — `tabNormalizer.golden.test.ts` congela a saída do parser: demo, 11 peças do repertório, 3.339 variantes de exercício, 12 tabs brutas escritas à mão (tempo e compasso variáveis, anacruse, apojaturas, ligaduras, bends, harmônicos, afinações e cordas estranhas, estruturas vazias, segunda voz) e `normalizeSongMeta`. O snapshot (`golden/tabs.golden.txt`) foi gerado ANTES de mexer no parser. Trava explícita: demo 41 notas / 18.667 ms / 20.100 pontos máximos; Ode (-200010) 62 / 53.333 ms / 32.700. A cópia congelada do parser antigo é comparada com `toStrictEqual` em cada chamada (3.360+). Detalhes e como atualizar em `docs/leitura-tablatura.md` (@claude)
- [x] **F0: inspetor DEV da tablatura** — `READ_KEYS` (junto ao parser, em `score/readKeys.ts`) lista as chaves lidas; um teste com Proxy falha se o parser ler uma chave que não está na lista (e se a lista tiver chave que ninguém lê). `inspectRawTabKeys` e o painel `DevTabInspector` mostram, por lugar na árvore, o que o provedor manda e o parser ignora, sem copiar valores. Fora do build de produção (conferido: nenhuma das strings do painel no `dist`) (@claude; **não testado** no navegador com uma tab real do acervo: só por testes e build)
- [x] **F1: módulo PrgbScore** — `parseRawTab(raw, meta, trackIndex): PrgbScore` e `deriveNormalizedTab(score, options)`; `normalizeTab` virou um invólucro. Saída idêntica à antiga (snapshot + diferencial). A matemática de milissegundos é a de antes (em float, na mesma ordem); os ticks (1920 por semibreve) são só metadado. `scoreLimits.ts` e `countScorableNotes` não mudaram (@claude)
- [ ] **F2 em diante** — ler o que ainda se ignora (repetições, voltas, vozes, anotações), com o `PrgbScore` como lugar único; antes, decidir repetições linearizadas ou como escritas e a política de vozes, e rever `chordMember` contado por `countScorableNotes` mas ignorado no julgamento (@claude, decisão do humano)

### Rodada 22 — detecção guiada (v1.1.0, em `main`)
- [x] **Detecção guiada** — em vez de descobrir qual nota é (NSDF de 40 a 1400 Hz) e comparar, o jogo confere se a nota esperada está soando. `GuidedJudge.pitchFor` devolve um `DetectedPitch` com `midiNote` da nota esperada só quando ela foi confirmada no som (NSDF só em torno do período esperado, ±2,5 semitons, clareza ≥ 0,5, desvio ≤ 45 cents, janela de ~4 períodos entre 1024 e 4096 amostras; acorde por picos espectrais de cada tom e de cada classe, ±35 cents); janelas, ledger, regras de ligados e de acorde seguem no `judgeNote`, que não mudou (nem `scoring.ts`, nem `scoreLimits.ts`). O ataque vem do nível (regra de antes) ou do **fluxo espectral** (`onsetFlux.ts`: soma do crescimento do log do espectro de 150 Hz a 8 kHz, acima de 1,6× a mediana dos últimos 12 quadros + 40; o piso 40 existe porque uma nota morrendo faz o fluxo oscilar até ~25 e uma palhetada, mesmo fraca, passa de centenas) e pertence à nota esperada **mais próxima** dele no tempo, com o atraso do jogador aprendido pela mediana dos acertos (começa em 40 ms). Um segundo `AnalyserNode` de 4096 amostras por entrada nasce só enquanto um jogo está aberto (`setGuidedActive`) e a opção está ligada; o detector cego segue rodando (afinador, Play Free e opção desligada). Opção **"Detecção guiada"** em Áudio (`audioOptions.guidedDetection`, padrão ligada; preferências antigas voltam ligadas; vale na hora, sem reiniciar o áudio). Harness offline com os módulos reais e corpus sintético (13 condições; antes → depois, acerto tocando certo): fraco −30 e −40 dB 0% → 100%; nota repetida 6/s 56% → 100%; hum 60 Hz 60% → 100%; ligados 85% → 100%; cordas soltas ressoando 77% → 100%; 12/s 88% → 100%; 16/s 75% → 89%; graves 90% → 100%; acordes 100% (Perfeito 63% → 100%). Falso acerto tocando errado (meio tom acima, antes → depois, base/12 por s/graves/ligados/cordas soltas): 100/85/87/42/77% → 10/7/0/0/0%; dois semitons ≤ 13%; corda errada ≤ 3%; silêncio 0%; nota segurada com repetições esperadas não tocadas: 1 acerto em N, igual ao de antes. CPU por quadro: 0,16 a 0,19 ms contra 0,8 a 1,1 ms do detector cego (Node). Medido no Edge com tom sintético: exercício inteiro 41/41, com e sem a opção (@claude; **não testado**: guitarra real, interface USB, Firefox, janela de 4096 em tela de 30 Hz; o corpus é sintético, então refaça o teste de latência e compare com a opção desligada)

### Rodada 23 — gravar teste (v1.1.0, em `main`)
- [x] **Gravar teste** — ferramenta local para coletar dados reais de quem toca: Áudio › "Gravar um teste". Fora por padrão; o painel avisa "A gravação fica só neste aparelho. Nada é enviado. Você escolhe exportar e enviar o arquivo." Durante uma partida grava: (a) o som cru da entrada, como o detector o recebe (depois do ganho de entrada e da escolha de canal, antes do amp), em WAV PCM 16 bits mono ou 2 canais no duo, por uma segunda leitura do mesmo dispositivo no mesmo `AudioContext` (mesmo relógio dos quadros do pitch; o `audioEngine.ts` não foi tocado; AudioWorklet servido de `public/recorder-worklet.js`, que cabe na CSP, com ScriptProcessor de reserva); (b) as notas da música (tempo, corda, casa, midi, técnicas) e o veredito de cada uma, lidos de `noteStatesRef` no `finishRun`; (c) por quadro do detector: nota, Hz, clareza, volume, `attackId`, `changeId`, `heldFrames`, e âncoras relógio do áudio × posição da música; (d) tipo de entrada (interface USB, microfone do computador, outro; nunca nome nem id), taxa, latências que o navegador informa, compensação do jogo, velocidade, navegador/sistema resumidos, taxa da tela, opções do áudio (inclui a detecção guiada); (e) respostas rápidas e observações. Peças do acervo externo saem sem título, artista nem faixa (só a lista de notas). Em memória, limite de 5 minutos; para sozinha no fim do exercício (ou "Parar"); sobra a última gravação no IndexedDB. Exporta `prgb-teste-AAAAMMDD-HHMM.zip` com `gravacao.wav`, `teste.json` (esquema `prgb-teste` v1, validado por `validateTestFile`) e `LEIAME.txt`; zip sem dependência, sem compressão, com CRC-32. Nenhuma requisição nova. "Apagar dados locais" apaga o banco IndexedDB (`localData.ts`); a gravação não entra na exportação JSON dos dados locais. `LEGAL_VERSION` e `legal.ts` **não mudaram** (nada sai do aparelho; ver pendência). Leitor para desenvolvedor: `node scripts/ler-gravacao.mjs <zip|pasta> [--notas] [--extrair pasta]` (confere CRC, WAV e esquema; atraso da primeira leitura certa por nota) e `loadRecording()` para o harness offline. Testes: WAV, zip, gravador com capturas falsas (limite, parada à mão, incompleta, anonimização, restauração), esquema, leitor, apagar do `localData`, e2e `e2e/gravar-teste.e2e.ts` (mic falso, exercício inteiro, zip válido, zero requisição bloqueada, zero violação de CSP). Chunk lazy de ~9 kB gzip (`TestRecorderPanel` em `ownLazyContent`, `recorder-worklet.js` no precache); `TOTAL_MAX` de 350 para 360 kB (@claude; **não testado**: guitarra e interface reais, Firefox (worklet e `getUserMedia` duplo), duo, treino com mais de uma volta (as notas descrevem só a última), partida online, sessões)
- [ ] **Política de Privacidade e a gravação de teste** — a gravação não sai do aparelho sem o jogador exportar e enviar o arquivo, então `legal.ts` não mudou; mas, se o projeto passar a receber esses arquivos (e-mail, formulário), a Política precisa dizer que o som, as notas e as respostas chegam ao dono, por quanto tempo ficam e como apagar (decisão do humano; mudaria `LEGAL_VERSION`)

### Rodada 24 — estabilização (v1.1.1 e v1.1.2, em `main`)
- [x] **Atraso do som no monitor (v1.1.1)** — medido neste PC na saída padrão do Windows: ~40 ms de saída no Edge e no Firefox; o buffer menor não ganha nada no Edge e o `latencyHint` é ignorado no Firefox; o WaveShaper 4x soma ~4 ms só no Chromium. O painel de Áudio agora mostra o atraso medido, explica que o timbre do navegador sempre chega atrasado e que a única forma de tirar o atraso é ouvir pelos efeitos da própria interface de áudio (monitor direto), e desabilita o buffer onde ele não tem efeito (`outputGoesThroughMediaElement`). **Não medido:** a latência de entrada da interface USB e o salto pelo `<audio>` do Firefox (@claude)
- [x] **Teste dourado estável entre Node 22 e 24 (v1.1.0)** — `Math.pow` difere na última casa entre versões do V8; o hash do snapshot usa 9 algarismos significativos (@claude)
- [x] **Resíduos (v1.1.2)** — gate do amp segue o nível com a aba escondida (`audioEngine.ts`, timer de 100 ms como o `feedbackWatch`); link de desafio de música do acervo some quando o acervo está desligado; valores padrão da Aparência na grade dos controles (`appearance/ranges.ts`); confirmação "Sim, restaurar" como `alertdialog` com foco; rodapé do jogo sem corte em janelas baixas; import do `supabase-js` da `register-part` na versão instalada (**função não republicada**). A legenda da 1ª partida (N-11) **continua sobre a corda 6**: a correção que a tirava de cima da pista a fazia ocupar altura e mudar a pista ao fechar, contra o requisito do começo da música, e foi revertida. Dependências: grupo minor-and-patch e TypeScript 7.0.2 (@claude; Edge apenas; **não testado**: Firefox, Safari, celular, leitor de tela)

### Rodada 25 — modo esperar e guia de primeira visita (branch `claude/modo-esperar`)
- [x] **Modo "Esperar a nota"** — botão na barra do jogo (grupo Prática, só solo): a música para em cada nota até o jogador tocar a certa (`waitMode.ts`, `waitHoldMs`); quem usou o modo não conta como recorde (marca `speedChanged`, o mesmo caminho da troca de velocidade) e o som de guia e o metrônomo ficam parados enquanto espera (@claude; testes unitários e build; **não testado**: guitarra real, ligados e acordes esperando, Firefox, Safari, celular)
- [x] **Guia de primeira visita** — `WelcomeTour.tsx` (lazy, em cima do `ModalFrame`: `<dialog>` modal, Esc, foco devolvido) e `tourSteps.ts` (passos e flag, lógica pura; o nome `welcomeTour.ts` do pedido colidiria com `WelcomeTour.tsx` em disco sem diferenciar maiúsculas). Abre sozinho uma vez, só na landing, sem outro modal e sem `?desafio=`; a flag `prgb:tour:v1` é gravada na hora de abrir e, com armazenamento ilegível ou não gravável, o guia nunca abre sozinho. Reabre por "Guia" no cabeçalho, na barra de abas do celular e no rodapé. A flag entra na exportação (`guideSeen`) e na exclusão dos dados locais; `legal.ts` cita a marca na lista do navegador, sem mudar `LEGAL_VERSION`. Passos de ranking e dupla online só com o ranking configurado; "Buscar músicas (experimental)" só com `isAcervoEnabled()`. Os e2e e os e2e do Supabase pré-gravam a flag (como o aviso de armazenamento) e `e2e/guia.e2e.ts` cobre a primeira visita (@claude; testes unitários, e2e no Edge/Chromium do Windows; **não testado**: Firefox, Safari, celular real, leitor de tela, o texto dos passos com quem toca; o aviso `set-state-in-effect` do oxlint em `App.tsx` é do efeito da primeira visita)

### Rodada 26 — treino para tudo, trecho A–B e espaçamento legível (branch `claude/treino-e-espacamento`)
- [x] **Modo treino em qualquer conteúdo** — o botão deixou de ser só dos exercícios (demo, repertório, exercícios e acervo); segue oculto na dupla online. Em sessão de prática o treino mantém o compasso inteiro (`endMs`), para a volta virar antes de a sessão seguir; a sessão segue quando o treino é desligado. Treino em partida ranqueada não é enviado (`jumped`) (@claude)
- [x] **"Só o trecho"** — dentro do treino: "Marcar início aqui" / "Marcar fim aqui" (teclas `[` e `]`), "Limpar trecho" (`L`) e "Encaixar no compasso"; faixa do trecho sobre a barra de posição; mínimo de 2 s; só A ou só B vale (até o fim / do começo). Lógica pura em `practiceLoop.ts` (marcas, encaixe por compasso ou nota, `wrapPosition` por voltas inteiras, entrada 1 s antes do trecho); notas fora do trecho ficam `skipped` e não são desenhadas nem tocadas no som de guia; `buildScaleMap` aceita `loopStartMs`. Uma partida com trecho nunca vale recorde, desafio, ranking nem estrelas (`RunSummary.section`, texto próprio no resultado). Funciona com velocidade menor que 1× e com "Esperar a nota". Desligar o treino dentro do trecho termina a partida logo depois do fim dele (@claude)
- [x] **Espaçamento, 2ª versão (branch `claude/espacamento-2`)** — a versão anterior (Auto ×0,5 a ×2,5, notas maiores) foi entendida AO CONTRÁRIO: o dono quer a pista mais **lenta** (menos px por ms, mais música visível, o olho acompanha), e depois decidiu que **nada acima de 1× é fácil de acompanhar**. Agora o manual vai de **0,1× a 1×** (0,1×, 0,15×, 0,25×, 0,35×, 0,5×, 0,75×, 1×; uma escolha antiga acima de 1× volta como 1×, `clampZoom`) e o Auto tem a preferência `AutoMode` (`sessionSettings.ts`, `prgb:spacing-mode:v1`, na exportação e na exclusão dos dados locais, `legal.ts` cita sem mudar `LEGAL_VERSION`): **Rolagem calma (padrão)**: teto 1×, trechos rápidos descem até ×0,4, notas no piso de 70% e glifo; **Equilibrado**: sobe até 1× para manter 85% do tamanho; **Notas maiores**: protege ao máximo o tamanho das notas dentro do teto. **Nenhum modo passa de ×1,25** (`AUTO_LIFT_CAP`); dupla online sempre no calmo. Manual abaixo de 0,5× (`MANUAL_SAFE_ZOOM`) é respeitado e as notas podem se encostar. **Exceções documentadas ao zero toque** (precisariam de mais que o teto): os blocos de "Semicolcheias ligadas" (até ~×1,95) e os "Trinado" (até ~×1,45) em telas de até 768 px; o teste de propriedade os lista, prova que sem o teto não tocariam e limita a profundidade (menos de um terço de diâmetro). Teste de propriedade em matriz única (catálogo com as frases x telas x tamanhos x modos), ~28 s no arquivo. Controle "Auto" ao lado do Espaçamento e na Aparência rápida. Contrato em `docs/aparencia.md` (@claude; **não testado**: guitarra real, Firefox, Safari, celular, leitor de tela, uma tab longa de acervo real, o custo de desenho de centenas de notas visíveis em 0,1× além do e2e com a demo e de um laço de corte medido em Node)
- [x] **Espaçamento, 3ª versão (não publicada): Auto fixo em 0,5×** — deixava os números cobertos no celular; o dono recusou. Substituída pela 4ª.
- [x] **Espaçamento, 4ª versão: números sempre visíveis e volta lenta** — o dono: "se as notas vão encostar, o número não pode ficar coberto; quando a pista fica mais rápida no automático, a transição tem que ser muito lenta". Os números das casas viraram uma camada desenhada por último, com layout próprio (`numberLayout.ts`: tamanho cheio, ou pílula só com o número na corda, acima ou abaixo). Auto com teto ×0,5, desce até ×0,35 nos trechos rápidos (2 s antes) e sobe em 12 s, sem acelerar entre trechos rápidos a menos de 10 s. Piso por música e tela só onde os números não caberiam (catálogo: 1 peça a 360/390 px, ×0,56). A contagem continua com a pista vazia no primeiro quadro (a máscara que descobria as notas da direita saiu, ver o item seguinte). Descer abaixo de 0,5 não piorou a leitura no catálogo medido (mesma fração de pílulas com ou sem a variação: 61% a 360 px, 44% a 768 px, 0% de 1366 px para cima). Contrato em `docs/aparencia.md` (@claude; Edge a 390x844 e 1366x768; **não testado**: guitarra real, Firefox, Safari, celular físico, leitor de tela, duo local no navegador, se as três alturas atrapalham a leitura do ritmo para quem toca)
- [x] **Contagem sem máscara (bug em produção)** — a 4ª versão descobria as notas da borda direita até a linha com um recorte do canvas: em telas em que mais de 5 s cabem na pista, as notas que vêm depois apareciam primeiro, cortadas ao meio, e as longas com o nome sem o número. O recorte saiu; durante a contagem todo o desenho que anda com a pista parte um pouco mais à direita (`countInEntryOffsetPx` em `countIn.ts`, aplicado ao `trackBase`) e a distância cai a zero com desaceleração, sem mexer no relógio nem no julgamento. Vale para a contagem do começo, sessões, frases infinitas, duo local e a espera da dupla online; "Pular contagem" vai direto ao lugar. O teste de latência tem desenho próprio e não mudou. Não há regra de movimento reduzido para a contagem, e nenhuma foi criada. `e2e/contagem.e2e.ts` observa o canvas (nenhum recorte; a primeira nota aparece na borda direita e só anda para a esquerda) em 2560x1012 e 844x390 (@claude; capturas no Edge; **não testado**: dupla online no navegador, Firefox, Safari, celular físico, guitarra real)

### Rodada 29 — celular: girar para tocar e paisagem (branch `claude/celular-deitado`)
- [x] **Aviso "Gire o celular para tocar"** — pedido do dono. Critério (`rotateRule.ts`): `(orientation: portrait) and (max-width: 599.98px) and (pointer: coarse)`; tablet (600 px ou mais) e janela estreita no computador (ponteiro fino) nunca veem. No solo e na dupla local o aviso cobre só a pista (o cabeçalho e o rodapé ficam, com Tocar e Reiniciar desligados e os atalhos parados): a música não começa nem conta, e virar para em pé no meio pausa. **Voltar para paisagem não retoma sozinho** (a virada pode ser acidental e o jogador está com a guitarra na mão): fica pausado e o Tocar volta com a contagem de 3 s. "Tocar assim mesmo" (rotação travada) vale até sair do jogo; numa sessão de prática atravessa os exercícios (`SessionSettings.portraitOk`). Na dupla online o relógio é dos dois: a música **não** para, aparece só uma faixa com "Dispensar". Sem animação; foco no aviso e, ao dispensar, no Tocar
- [x] **Celular deitado** — variante `phone-land` (`index.css`: paisagem, até 500 px de altura, ponteiro grosso): cabeçalho e rodapé em uma linha (rótulos só para leitor de tela, textos de explicação do rodapé escondidos, folha "Mais" corrigida para uma coluna com os nomes: em janela larga e baixa ela saía de lado). Pista em 844x390, 740x360 e 667x375: de 230, 200 e 163 a 215 px para 282, 252 e 267 px. O Auto conta de uma escala base mínima ali (`PHONE_LAND_MIN_PIXELS_PER_MS` = 0,18 px/ms): 76, 67 e 60 px/s passam a 90 px/s (o cartão mostra ×0,6, ×0,7 e ×0,75; notebook de 1366 px: 126 px/s). No catálogo medido (386 tablaturas) os pares de notas que viravam glifo estreito caem de 34 a 42% para cerca de 3%; semicolcheias seguidas continuam ovais estreitas com o número inteiro na corda, como no notebook. Zoom manual e as outras telas não mudam. Orçamento do chunk do jogo: 30 para 31 kB (30,9). `e2e/girar-celular.e2e.ts` (@claude; Edge com emulação de toque; **não testado**: celular físico, Safari/iOS, Firefox Android, teclado/leitor de tela no celular, dupla online com o aviso, partida ranqueada com o aviso, entalhe da câmera em paisagem, guitarra real)

### Rodada 28 — treino de acordes (branch `claude/treino-acordes`)
- [x] **Treino de acordes (experimental)** — tela lazy `ChordTrainer.tsx` (ação "Treino de acordes" em Praticar na landing, passo no guia, camada de histórico como as outras telas; **não vale ranking**). Um acorde aparece com o nome e o diagrama no braço (`ChordDiagram.tsx` + `chordDiagramModel.ts`, com a descrição por corda para leitor de tela); o jogador toca e, quando o PRGB reconhece, vem o próximo. Dois jeitos: **Treino** (sem cronômetro, mostra acordes, sequência e trocas por minuto) e **Desafio** de 30/60/90 s (cronômetro no canto com `role="timer"`, sem anunciar cada segundo: o `role="status"` só fala o acorde da vez e 30 s / 10 s finais), contando acordes, maior sequência, troca média e mais rápida, com pausa, "Pular" (quebra a sequência) e sair a qualquer hora. Configuração: Fácil / Médio / Difícil ou acorde por acorde (abertos, com sétima, com pestana: 27 acordes em `TRAINER_CHORDS`), ordem em sequência ou aleatória **sem repetir o mesmo seguido**. Regras puras em `services/chordTrainer.ts` (máquina `ready → playing → result`, relógio sem pausas, `ChordRecognizer`), marcas em `services/chordRecords.ts` (`prgb:chords:v1`, só em desafio levado até o fim, melhor por duração; validadas campo a campo; entram na exportação como `chordTrainer` e na exclusão em `localData.ts`; `legal.ts` cita na lista do navegador, **`LEGAL_VERSION` não mudou**).
- [x] **Reconhecimento de acorde: `detection/chordMatch.ts`** — a detecção é monofônica e a guiada só pergunta "o acorde está soando?" com um teste frouxo; aqui `ChordMatcher.read(janela, notas)` olha o espectro e diz `present` / `absent` / `ambiguous` para UM acorde pedido: cada classe de altura do acorde precisa ter evidência (a terça separa maior de menor, a sétima separa 7 de maior) **e** nenhuma nota de fora pode soar (a terça errada, uma sétima a mais, outra tônica). Evidência de uma nota = o pico mais forte nos primeiros harmônicos que a janela distingue do semitom vizinho (≥ 21 bins: nota grave é lida pelo 2.º ou 3.º harmônico); harmônico que cai sobre harmônico de outra nota do acorde não conta (o 3.º harmônico de A é E: um acorde de E não pode parecer ter A); nota de fora é medida contra a nota do acorde mais próxima em altura (até 2 semitons), para tirar o registro da conta. Limiares (`FOUND_RATIO` 0,25, `FOREIGN_RATIO` 0,35, tolerância 40 cents) saíram da grade do harness; reconhecido = `present` em 3 análises seguidas **e** um ataque novo depois que o acorde apareceu (o acorde que ainda ressoa do anterior não conta). Custo: 0,43 mediana / 0,62 p95 ms por leitura (Node), a 60 por segundo.
- [x] **Janela de 8192 amostras para o treino de acordes (mudança mínima no `audioEngine.ts`)** — com 4096 (a do jogo) as cordas graves de dois semitons vizinhos se misturam. `setGuidedActive(active, windowSize = 4096)` refaz o analisador `wide` e o `GuidedDetector(sampleRate, windowSize)` quando o tamanho muda, e `setGuidedActive(false)` volta ao padrão do jogo; o jogo não mudou (testes novos em `audioEngine.test.ts` e `chordMatch.test.ts`). O treino pede 8192 (171 ms; sem tempo a manter, só latência de reconhecimento).
- [x] **Harness e números** (`scripts/chordHarness.test.ts`, só com `HARNESS=1`, `HARNESS_OUT=<arquivo>`, `HARNESS_WIN`, `HARNESS_ONLY`; sintetizador em `detection/chordSynth.ts`: cordas com 16 harmônicos esticados e decaimento por parcial, comb da posição da palheta, desafino por corda, ruído, cordas soltas ressoando, acorde batido ou arpejado, deterministas). 27 acordes × 3 sementes tocando certo (81 por condição) e cada acorde tocado para cada outro pedido (702 por condição), sempre com a janela real e análises a cada 1/60 s do último toque até 600 ms depois. Janela de 8192, limiares finais, reconhecido com 3 análises seguidas:

  | Condição | Acerta (certo) | Reconhece a ~ após a última corda | Falso aceite (outro acorde) | Falso aceite de mesma tônica (maior/menor/7.ª) |
  |---|---|---|---|---|
  | batida 12 ms | 81/81 | 87 ms | 1/702 (0,1%) | 0/74 |
  | batida 25 ms | 81/81 | 71 ms | 2/702 (0,3%) | 1/74 |
  | arpejo 90 ms | 78/81 (96,3%; falhou A7, Am7) | 53 ms | 2/702 (0,3%) | 1/74 |
  | batida fraca (−34 dB) | 81/81 | 81 ms | 2/702 | 1/74 |
  | piso de ruído −30 dB | 81/81 | 81 ms | 2/702 | 1/74 |
  | cordas soltas ressoando −22 dB | 81/81 | 80 ms | 2/702 | 1/74 |
  | desafinado ±25 cents | 81/81 | 77 ms | 2/702 | 1/74 |
  | violão inteiro 30 cents baixo | 81/81 | 87 ms | 2/702 | 1/74 |

  Pares aceitos por engano em todas as condições: **só Am7 para C (8 de 8) e G7M para G (7 de 8)**, isto é, um acorde que contém todas as notas pedidas mais uma nota grave que a janela não separa; maior x menor da mesma tônica (A/Am, D/Dm, E/Em), 7.ª x simples (A/A7, D/D7, E/E7, C/C7, G/G7), e acordes de outra tônica passam com margem (0 falsos), e o texto da tela diz o limite. Comparação de janelas (batida 12 ms / arpejo / 30 cents baixo): 4096 acertava 83% / 74% / 85% com 0,4% de falso aceite (também C7M para Em e D7M para F#m); 8192, 100% / 96% / 100% com 0,1 a 0,3%; 16384, 100% / 100% / 100% com 0 a 0,4%, mas 341 ms. Primeira versão (soma de harmônicos contra o mais forte, sem máscara de harmônicos, 4096): falso aceite de 4,1 a 5,4% e **9,1% nos pares de mesma tônica** (A para Am, E para Em...), e só 32% de acerto com o violão 30 cents baixo: por isso a máscara de harmônicos, a comparação com a nota vizinha e a tolerância de 40 cents. Browser (e2e, Chromium): microfone falso com os acordes como soma de harmônicos passa pelo motor real: o treino conta os acordes pedidos, o desafio termina no tempo e guarda a marca, um acorde errado não conta (`e2e/chords.e2e.ts`).
- [ ] **Não testado: tudo o que é guitarra de verdade** — o corpus é sintético. Faltam: guitarra e interface USB reais (captadores, volume baixo, timbre limpo e com distorção, captação de vozes que o sintetizador não imita), afinações alternativas (o treino supõe a padrão: capotraste ou drop D mudam as notas e o diagrama), pestanas abafadas e acordes com cordas mudas parcialmente soando, o tempo real de reconhecimento (hoje medido em ~0,1 s depois da última corda, com janela de 171 ms e 3 análises), Firefox, celular e leitor de tela. O dono precisa tocar e relatar: pelo "Gravar teste" (grava o som cru) **só durante uma partida do jogo**; o treino de acordes ainda não alimenta o gravador, então por ora um relato de acorde errado ou não reconhecido vai pelo "Reportar problema" com o acorde e o que se tocou (@claude)
### Rodada 27 — frases infinitas (branch `claude/frases-infinitas`)
- [x] **Frases infinitas** — pedido do dono: tocar blues e afins "ad infinitum", com a frase inteira na pista e a música esperando a nota certa. Nova categoria da biblioteca (`frases`, "Frases infinitas"; entrada na landing em Praticar, no menu de categorias e no guia de primeira visita) com **17 frases originais** (blues 7, rock 6, maior e country 4; níveis 1 a 3; bends de um e de meio tom, slides, hammer-ons e pull-offs, vibrato, palm mute, shuffle em tercinas, semicolcheias ligadas), em **12 tons cada** (204 variantes). Escritas à mão numa notação compacta e independente do tom (`phraseLicks.ts`: corda e semitons acima da tônica na corda 6; `docs/frases-infinitas.md`), colocadas no braço por `lickRootFret` (da casa 3 para cima, uma oitava abaixo se passar da última casa) e convertidas em batidas pelo mesmo caminho dos exercícios, então passam pelo **mesmo parser**. Códigos 301 a 317, ids novos (-4010 em diante); nenhum id existente mudou. Nenhuma frase copia música ou artista (@claude)
- [x] **Como o modo infinito funciona** — reaproveita o que já existia, sem mecanismo novo: `PracticeQueue.endless` (`{ lapsPerItem }`) marca a fila; com ela o `PracticeGame` começa em **treino** (botão travado ligado: a frase sempre repete) e em **esperar a nota** (continua desligável; a escolha vai na fila, `SessionSettings.wait`). Sem variação a fila tem um só item e o jogo nunca termina; com variação ("Trocar de tom" de quarta em quarta, ou "Trocar de frase": sorteia outra do mesmo grupo, no mesmo tom, sem repetir a anterior) a fila tem 96 itens e, depois de N voltas (1, 2, 4 ou 8), o jogo **deixa a música terminar em vez de virar a volta**, o que entrega ao próximo item pelo caminho normal de sessão (`onRunFinished`, remontagem, contagem de 3 s). A volta seguinte só aparece chegando antes do fim quando não há troca. O último item da fila não troca mais (continua repetindo). "Trocar agora" pula para o próximo item. A contagem de voltas e o tempo tocado somam entre os itens (`endlessTotals`)
- [x] **Nunca vale nada** — partida infinita força `jumped` e `speedChanged` no `finishRun`: sem recorde, desafio, ranking nem estrelas (só entram o tempo de ensaio da semana e o contador de partidas, como em qualquer partida inválida). Não há botão de resultado: a saída é "Encerrar" (ou Voltar), que pergunta com o resumo "Você tocou N voltas em M min S s. Nada disso vale recorde, estrelas ou ranking; é só treino.", sem texto de urgência ou perda
- [x] **Testes** — `phraseLicks.test.ts` (notação, compassos inteiros, só notas da escala do modo em cada tom, casas 0 a última, técnicas onde o jogo as julga, ids), `endlessPhrases.test.ts` (filas, fila com `endless`, texto), as 204 variantes entram nos testes do catálogo (`exercises.test.ts`), no teste dourado (`tabNormalizer.golden.test.ts`: **atualizado de forma consciente**: 17 linhas `exercise 301..317` novas e a linha do total; os hashes de todos os exercícios, músicas e fixtures anteriores não mudaram) e no teste de não sobreposição do espaçamento. `e2e/frases-infinitas.e2e.ts`: abre uma frase pela landing, vê o "Esperando você tocar a nota certa…", desliga o esperar, vê a volta 2, sai com o resumo; e o caso de trocar de tom a cada volta (A para D, sem tela de resultado). O bundle total está em 364,2 de 365 kB (`TOTAL_MAX`): **sem folga**, o próximo recurso precisa subir o limite com motivo
- [ ] **Não testado** — guitarra real (as frases foram escritas e conferidas por teoria e por teste, **ninguém as tocou**: dedilhado, conforto e a ordem de dificuldade são palpite), o modo esperar com ligados, bends e slides no julgamento real (o julgamento é o de sempre, mas esperar por uma nota ligada nunca foi exercitado num loop longo), Firefox, Safari, celular real, leitor de tela, ouvido (o som de guia dos bends e slides), sessão infinita de horas (memória, `playedMs`), duo (a fila infinita só existe no solo). Decisões em aberto para o dono: a troca de tom ou de frase acontece com uma contagem de 3 s (remonta o jogo), em vez de emendar a frase seguinte na pista; "Trocar de frase" sorteia só dentro do grupo (blues, rock, maior); `waitForNote` passou a valer também para as sessões comuns (antes voltava desligado a cada exercício)

### Rodada 29 — redesenho da identidade existente (branch `claude/design-prgb`, sem push: o dono vê antes de publicar)
- [ ] **Redesenho visual** — pedido do dono: "o mesmo carinho" dado ao Riffhero; a primeira passada ficou discreta ("algo mais ousado") e a segunda, "sala de ensaio" com amp, braço de guitarra e pedaleira, foi **recusada** ("não gostei desse braço de guitarra na tela inicial, esses conceitos de usar amp não ficaram bonitos"). **Regra a manter: desenho limpo e moderno, sem metáfora de equipamento** (nada de moldura de amp, knobs, pedais, LEDs, textura de gabinete, braço ou cordas decorativas). O que ficou: mesma identidade e mesmos tokens; **Landing** (`Landing.tsx`), **compacta e com todos os caminhos à vista** (o dono: "cadê o buscar? cadê o ranking? cadê o minha conta? cadê o continuar? cadê os seus recordes?"): herói com Continuar (se houver última música), Tocar agora e Buscar músicas como botões, uma faixa "Acesso rápido" (Trilha, Exercícios, Repertório, Play Free, Dupla no computador, Dupla online, Ranking, Entrar no ranking ou Minha conta, Seus recordes: os que dependem do ranking ou do histórico só aparecem com eles) e a pista do jogo num cartão simples; uma linha "Seus recordes" logo abaixo do herói; Aprender como caminho de etapas e categorias em etiquetas; Praticar com três cartões baixos; setlist e modos; "Prepare a guitarra" como quatro cartões numerados; "Menos ajustes. Mais música." fundida em "Como funciona" (quatro passos). **Regra dura: nada que a landing publicada tem pode sumir ou ficar escondido** (o texto pode mudar, o destino não): a comparação controle por controle contra a main (ranking com valores falsos, histórico e desafio semeados, cada controle clicado) está em `docs/design-antes-depois/comparacao-controles.md`, e `npm run e2e:caminhos` (`playwright.caminhos.config.ts`, `e2e/caminhos/`, build própria com Supabase FALSO, no CI) garante os caminhos em 1366x768 e 390x844. Altura da landing completa: 4.115 para 3.500 px no computador e 7.109 para 6.507 no celular (limpa, sem histórico: 3.132 para 2.669 e 5.785 para 5.176). **Cabeçalhos:** `ScreenHeader.tsx`. **Jogo:** placar maior, multiplicador em selo, barra de precisão, controles agrupados, contagem em anel; **alturas da pista, do cabeçalho e do rodapé idênticas** em 9 janelas, com e sem treino. **Resultado:** estrelas, placar grande, anel de precisão, barra Perfeito/Bom/Errou, "Para a próxima" (só das contagens da partida) e "Tocar de novo" fixo. **Bibliotecas:** trilha com linha entre as etapas, repertório como capas. Nada de lógica, áudio, pontuação, parser, canvas ou dados mudou. Orçamento: ver `scripts/check-bundle-size.mjs` (chunk do jogo 31 para 31,8 kB, total 379 para 381 kB; a primeira carga segue sob o limite de 152 kB). Capturas em `docs/design-antes-depois/` (@claude; tsc, oxlint, vitest, build, e2e no Edge sem alterar nenhum teste; **não testado**: Firefox, Safari, celular físico, leitor de tela, guitarra real, dupla online)
- [ ] **Resíduos do redesenho** — painel de Áudio e rack do amp seguem densos (só cabeçalho e botões mudaram); Play Free e dupla online quase não mudaram; o cabeçalho de Exercícios, Play Free e jogo mantém "← PRGB"; a barra de abas do celular continua sem Trilha e Modos

### E-mail de contato escondido de robôs (branch `claude/esconder-email`)
- [x] **O endereço não aparece em texto puro** — o dono não pode criar outro e-mail e escolheu escondê-lo de coletores. Nenhum arquivo do repositório nem do `dist` o traz (nem invertido): `src/content/contact.ts` guarda códigos de caractere deslocados e `scripts/contact-leak.test.ts` barra a volta. Os textos legais usam a marca `CONTACT_MARK`; a Política, os Termos e o "Reportar problema" mostram "Mostrar e-mail de contato" e o endereço (link `mailto:`, com foco) só depois do clique; o "Contato" do rodapé é um botão que monta o `mailto:` no clique; a mensagem de pontuação recusada manda para a Política; o `security.txt` aponta para a Política. `LEGAL_VERSION` não mudou (o canal é o mesmo). **Nunca escreva o endereço** em código, texto, teste, doc ou commit. `check:bundle`: a primeira carga contada foi de 138,8 para 151,7 kB (limites 140 → 152, entrada 75 → 86, total 378 → 379) porque o empacotador passou o texto legal, antes num chunk compartilhado que o `index.html` já pré-carregava e a conta ignorava, para a entrada; o download real (entrada + todos os `modulepreload`) foi de 177,0 para 177,7 kB. (@claude; testes, build e e2e no Edge do Windows; **limites**: esconde de robôs que leem arquivos ou o HTML, não de quem executa JavaScript e clica, nem de uma pessoa; o endereço continua no histórico do git e no que já foi copiado ou indexado; **não testado**: abrir o programa de e-mail de verdade, Firefox, Safari, celular, leitor de tela)

### Rodada 30 — redesenho "lambe-lambe" e menu em todas as telas (branch `claude/design-prgb`)
- [ ] **Menu persistente** — arquitetura de `docs/design/inventario-ux.md`: Praticar, Músicas, Dupla, Play Free, Ranking, Progresso, Áudio, Aparência, Conta e "Mais" no topo; no celular abas Praticar, Músicas, Dupla, Ranking (ou Progresso) e Mais. Some só no jogo, no Play Free, na dupla e na rodada de acordes. As telas viraram uma pilha (`pages` no `App.tsx`): o menu substitui a tela; abrir de dentro (sessão a partir da Trilha) empilha; o Voltar fecha uma camada por vez e a partida em andamento continua protegida (@claude; `npm run e2e` e `e2e:caminhos` no Edge; **não testado**: Firefox, Safari, celular real, leitor de tela)
- [ ] **Direção de arte** — cartaz serigrafado, ingresso, fita crepe, setlist e palheta, com Anton nas manchetes (`docs/design/direcao-de-arte.md`, contraste em `scripts/poster-contrast.test.ts`, folhas em `docs/design-antes-depois/`). Sem imagens baixadas; só apresentação, a pista não mudou (alturas medidas iguais à main em 8 janelas). Aguarda a aprovação do dono (@claude)
- [ ] **Novidades pequenas junto** — placar alterna entre o exercício original e a Ode; Meu progresso ganhou as abas Resumo, Recordes e Seus dados; peças da setlist tocam direto da página inicial (@claude)

### Páginas para buscadores (branch `claude/seo`)
- [ ] **Páginas estáticas e SEO** — `public/{trilha,exercicios,repertorio,afinador}/index.html`, sem script, geradas dos dados do app por `scripts/seo-pages.ts` (mudou a trilha, um exercício ou uma peça? `UPDATE_SEO=1 npx vitest run scripts/seo-pages.test.ts`; sem isso o teste falha); estilo em `public/paginas.css`; links no rodapé, `<noscript>` com texto, sitemap com 5 endereços. O `sw.js` deixa esses caminhos para a rede (`STATIC_PAGES`): página nova precisa entrar lá. Verificação do Google Search Console em `public/google162bd50cf73315b2.html` (não apagar). (@claude; testado no Edge com o build e a CSP; **não testado**: os endereços na Vercel, indexação, Firefox, Safari, celular real, leitor de tela)

### Acervo externo removido (branch `claude/sem-acervo`)
- [ ] **PRGB só com conteúdo próprio** — pedido do dono: a busca externa agora é do site separado Riffhero. Código, proxies, rewrites, `VITE_ACERVO_ENABLED`, inspetor de tablatura e textos legais (`LEGAL_VERSION` 2026-12-04) removidos/atualizados; as duas duplas ganharam a lista de músicas do PRGB. As entradas antigas deste backlog sobre o acervo são histórico. Supabase (função `register-part`, migrations) não mudou. **Publicar só com o OK do dono, depois de o Riffhero estar confirmado.** (@claude; **não testado**: guitarra real, dupla online na produção, Firefox, Safari, celular; o texto legal precisa da revisão do dono)

### Rodada 31 — pista fiel ao ritmo (branch `claude/pista-ritmo`, pre-release `v2.1.0-beta.1`)
- [ ] **Régua de ritmo e subdivisões** — nos exercícios de ritmo a duração escrita se perdia: a cabeça da nota fica centrada no ataque e encolhe quando a corda aperta (no Auto, Shuffle, Galope, Funk e "Quatro batidas" viravam bolinhas ou glifos iguais). `rhythmGrid.ts`: régua sob a corda mais grave, onde nenhuma cabeça chega (um segmento por ataque, do tamanho da figura, pausa como espaço vazio, número do tempo embaixo quando cabe; o segmento sob a linha acende) e linhas de subdivisão por compasso na grade que as notas usam (2, 4, 3 ou 6 por tempo; nenhuma quando tudo cai no tempo ou o ritmo não cabe numa grade simples). Uma primeira tentativa com barra em cada corda ficava escondida sob as cabeças e foi descartada. Desenho em `laneDraw.ts` (`drawRhythmSegment`) e no `PracticeGame` (@claude; vitest com 20 testes novos, um deles confere cada exercício de ritmo contra a contagem da descrição; **não testado**: navegador, celular, contraste nos seis temas, leitor de tela, guitarra real)
- [ ] **Auto fixo por música** — pedido do dono: em vez de mudar ao longo da música, o Auto usa desde a primeira nota o menor ponto da curva (`autoScaleOf`). Medido: 174 de 181 peças seguem em ×0,5; as outras 7 começam já entre ×0,40 e ×0,47; largura de um tempo agora constante (antes até 7% de variação no Funk). A pista nunca fica mais rápida do que antes. `scaleCurve` continua igual (@claude; os 31 testes de `noteSpacing.test.ts` passam, incluindo o de propriedade; **não testado** no navegador)

### Rodada 32 — repertório, lote 1 (branch `claude/repertorio-lote-1`, pre-release beta)
- [ ] **Quatro peças novas** — Frère Jacques (16), Mary Had a Little Lamb (17), Baixo do Cânone em Ré (18, Pachelbel, morto em 1706) e Prelúdio em Dó, compassos 1 a 4 (19, Bach, morto em 1750), em `catalog-lote-1.ts` e `lote-1.melody.test.ts`. Todas **de memória do agente**, sem partitura conferida, e "Em revisão" até o dono tocar. A tentativa de pesquisar e transcrever em quatro lotes de subagentes (barroco, romântico, folclore, Brasil e violão) **não entregou nada**: as fontes em texto (Mutopia só em `.zip`, abcnotation e Wikipédia bloqueados) não eram legíveis nesta sessão e as partituras do IMSLP são imagem; a regra de duas fontes descartou tudo. Para mais peças: o dono manda PDFs, MusicXML ou `.mid`, ou dita a melodia. Teste dourado e `public/repertorio/` atualizados; ranking não vale (só semeadas valem) (@claude; testes de melodia e do normalizador rodados por um runner mínimo, **não rodados**: `npm test`, lint, build e `check:bundle` no CI; **não testado**: ouvir as peças, guitarra real)

- [ ] **Lote 2: dez peças de memória** — códigos 20 a 29 (Jingle Bells, We Wish You a Merry Christmas, Hot Cross Buns, London Bridge, Row Row Row Your Boat, Old MacDonald, Noite Feliz início, Für Elise tema, Au clair de la lune, Alle meine Entchen), geradas de melodias por nome de nota (`catalog-lote-2.ts`, `lote-2.melody.test.ts`). Mesma regra do lote 1: de memória, sem partitura conferida, "Em revisão" até alguém tocar; a maior dúvida é o ritmo de We Wish You, London Bridge e Noite Feliz (@claude; testes de melodia e do normalizador rodados por runner mínimo; **não rodados**: lint, build, `npm test` completo, `check:bundle`; **não testado**: ouvir, guitarra real)

### Rodada 33 — estudos (branch `claude/estudos`, pre-release beta)
- [ ] **Estudos** — pedido do dono: exercícios curtos cansam e as sessões são obrigatórias de montar; quer faixas prontas "como uma música própria", na vitrine e num lote grande. 163 estudos de 50 s a 5,5 min em cinco tipos (rotinas, caminhos, completos, volta pelo braço, suítes), em `src/content/studies/catalog.ts` (gerado uma vez e congelado: o código entra no id, `studyIds.ts`, -110000 a -199999). `services/studies.ts` emenda os compassos dos exercícios (`exerciseBlock`) numa tablatura, cada bloco no seu andamento, pelo mesmo parser; `tab.sections` marca os blocos. Pista com a parte atual e a próxima (`components/studySections.ts`), resultado parte por parte, recorde e estrelas; ids aceitos em recordes, progresso, desafio e última música. Vitrine: seção na página inicial (`content/studies/showcase.ts`, sem carregar o catálogo), "Estudos" em Praticar e Músicas, faixa no repertório, link nos exercícios, tela `StudyLibrary` (lazy, no precache). Não vale para o ranking. Detalhes em `docs/estudos.md` (@claude; **não testado**: guitarra real, celular físico, leitor de tela)

### Pendências conhecidas (sem dono)
- [ ] **Permissão do provedor de tablaturas** — os termos dele proíbem transmitir, reutilizar e baixar o conteúdo sem autorização escrita. É o maior risco legal do projeto; depende de decisão do humano.
- [ ] **Dupla online com guitarras de verdade** — testada de ponta a ponta no Supabase real com dois navegadores, contas temporárias e microfone sintético (partida, revanche com troca de música, queda e volta, saída do anfitrião, exportação e exclusão de conta) e o ranking com uma partida real aceita pelo servidor, mas nunca por duas pessoas com guitarra. Falta também o caso de sala cheia (`room_full`), que exige uma terceira conta.
- [ ] **Revisões diferentes da mesma faixa na dupla** — o convidado carrega a revisão atual da tab, sem conferir a anunciada pelo anfitrião. Decisão: não corrigir por ora; é raro e a partida não vale para o ranking.
- [ ] **Teste com interface de áudio real** — o humano ouviu a guitarra no Firefox com a rota nova, antes das correções finais. Falta validar a versão publicada, a latência, clicks na troca de device, afinador e scoring tocando de verdade, e um arquivo `.nam` real.
- [x] **`setCurrentTimeMs` a cada frame** — o relógio da música agora só vive em `positionRef`; `commitClock` escreve a barra de posição e o fade da contagem direto nos elementos (por ref) e só chama o React quando muda o que aparece (`clockView.ts`: segundo mostrado, número da contagem, fora/dentro da contagem, início). O synth passou a ser agendado no próprio quadro (`scheduleSynth`) e as cores das linhas de compasso vêm de uma tabela (`beatLineColor`). Medido no Edge com microfone falso: de ~190 commits do React por segundo tocando para ~4 (um por segundo mostrado, mais o placar); contagem 5→1 com fade, pausa, seek e fim da música conferidos (@claude; não testado: dupla online, treino na virada de volta, sessões com várias músicas, Firefox, leitor de tela na barra de posição)
- [ ] **Compensação no ranking** — a compensação do teste de latência vale também nas partidas ranqueadas e é escolhida pelo jogador. Ela só centraliza a janela de tempo: não permite pontuar mais do que acertar todas as notas, e o limite do servidor continua valendo.
- [ ] **Exercícios no ranking** — exigiria semear cada variante no banco. Decisão: por ora, só recorde pessoal e desafio.
- [ ] **Sem router** — SPA sem rotas: só telas de jogo e modais têm entrada no histórico; se crescer, avaliar react-router.

### Concluídos
- [x] **App.css é lixo** — removido
- [x] **Assets legados** — `src/assets/` removido
- [x] **Tablaturas em produção** — proxy funciona via rewrites da Vercel (`/api/tabs/*`, `/cdn/tabs/*`, `/cdn2/tabs/*`); validado em produção.

---

## Fluxo do Usuário

```
Landing Page → Clica "Tocar" ou "Buscar" → getUserMedia() → PRGB Amp Ativo
    │                                                            │
    ▼                                                            ▼
  Escolhe peça do repertório ou exercício → Parse para NoteEvent[]
                                                                 │
                                                                 ▼
                                                    Canvas Game (PRGB Rails)
                                                    Pitch Detection ↔ Note Matching
                                                    Score / Combo / Accuracy
                                                                 │
                                              ┌──────────────────┴──────────────────┐
                                              ▼                                     ▼
                                     Solo (ranked ou não)              Dupla online (RoomModal → roomChannel)
                                     ResultPanel → Leaderboard         OnlineHud → OnlineResultPanel
```

---

## Glossário

| Termo | O que é |
|---|---|
| PRGB Amp | Motor DSP de amp modeling (preamp + cab + reverb + gate) |
| NSDF | Normalized Square Difference Function — algoritmo de pitch detection |
| Cab Sim | Cabinet Simulation — filtros que emulam alto-falantes de guitarra |
| Tone Stack | EQ de 4 bandas (Bass 110Hz, Mid 750Hz, Treble 2.8kHz, Presence 4.5kHz) |
| WaveShaper | Web Audio node para distorção não-linear (simulação de clipping não linear) |
| Rails | Linhas horizontais coloridas onde notas scrollam (cada corda = 1 cor) |
| Hit Window | Janela de tolerância para acertar nota: Good de 150 ms antes a 260 ms depois da linha, Perfect de 70 ms antes a 110 ms depois |
| NoteEvent | Estrutura normalizada de uma nota: `{timeMs, string, fret, midiNote, freqHz, ...}` |
| LEGAL_VERSION | String ISO da data do texto legal aceito; salvo com cada consentimento para detectar atualizações |
| RankedRun | Sessão de jogo com pontuação enviada ao servidor (requer conta + consentimento) |
| register-part | Edge Function Supabase que devolve a contagem de notas de uma faixa já guardada no banco (semeada); nunca consulta fonte externa |
| GamePart | Tab + partId + revisionId: o que o jogo precisa para uma música |
| DuoSession | Sessão local: duas guitarras no mesmo computador, dois canais de áudio |
| Sala online | Dupla em computadores diferentes (máximo 2): cada um toca no seu, sem se ouvir, e vê só o progresso e o placar da equipe, via Realtime |

---

## Dica Final para Agentes

Se estiver em dúvida sobre qualquer aspecto do projeto, **leia os services em `src/services/`** — eles são o coração do app e estão bem documentados com comentários inline. O `ampEngine.ts` em particular é o mais complexo e sensível — altere com cuidado. Para a camada de backend, leia `src/services/backend/rankingApi.ts` e as migrations em `supabase/migrations/`.
