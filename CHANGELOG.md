# Changelog

O histórico detalhado, com dono e status de cada item, fica em [AGENTS.md](AGENTS.md) › Problemas Conhecidos. Este arquivo resume cada versão.

As versões seguem o [versionamento semântico](https://semver.org/lang/pt-BR/). A **1.0.0** é a primeira versão numerada e corresponde à rodada 20 (as rodadas 1 a 19, abaixo, não têm número nem tag). Daqui para frente, MINOR (1.1.0…) traz recursos novos, PATCH (1.0.1…) traz correções e MAJOR (2.0.0) marca uma mudança que quebra dados salvos ou o uso do jogo.

## [Não lançado]

### Adicionado
- **Régua de ritmo na pista:** uma faixa sob a corda mais grave mostra cada ataque com o comprimento da sua figura (uma batida é um ataque), as pausas como espaço vazio e o número de cada tempo do compasso. As cabeças das notas encolhem quando a corda aperta; a régua não, então o shuffle aparece como longa e curta e o galope como longa, curta e curta.
- **Subdivisões do tempo na pista:** linhas mais fracas entre as linhas de tempo, na subdivisão que as notas de cada compasso usam (metades para o "e", quartos para semicolcheias, terços para tercinas e shuffle). Compasso sem notas fora do tempo, ou com ritmo que não cabe numa grade simples, não ganha linhas.
- Repertório: Frère Jacques, Mary Had a Little Lamb, Baixo do Cânone em Ré (Pachelbel) e o início do Prelúdio em Dó (Bach), todas "Em revisão" até alguém tocar e aprovar. Escritas de memória e sem fonte conferida (ver `docs/repertorio.md`); a revisão de quem toca é o que as libera.
- Repertório, lote 2: Jingle Bells (refrão), We Wish You a Merry Christmas, Hot Cross Buns, London Bridge, Row Row Row Your Boat, Old MacDonald, Noite Feliz (início), Für Elise (tema), Au clair de la lune e Alle meine Entchen, também de memória e em revisão.
- **Estudos**: 163 faixas de 1 a 5 minutos feitas com os exercícios (rotinas, caminhos, completos, volta pelo braço e suítes), na página inicial, no menu, no repertório e nos exercícios. Plaquinha na pista com a parte atual e a próxima, resultado parte por parte, recorde e estrelas. Não valem para o ranking.

### Alterado
- **Espaçamento Auto fixo por música:** em vez de mudar ao longo da música, o Auto usa desde a primeira nota o menor valor que a música pede (o do trecho mais movimentado). Um tempo tem a mesma largura do começo ao fim e a pista nunca fica mais rápida do que antes; só pode ficar igual ou mais lenta. Nas peças atuais, 174 de 181 seguem em ×0,5 como antes.

## [2.0.0] — 2026-12-04

O PRGB fica só com a escola (a busca em provedor externo saiu), ganha o redesenho e a página de doação.

### Removido
- **Busca de músicas em provedor externo**, com os proxies (`/api/tabs`, `/cdn/tabs`, `/cdn2/tabs`), a variável `VITE_ACERVO_ENABLED` e o inspetor de tablatura de desenvolvimento. Recordes dessas músicas continuam no navegador, mas elas não podem mais ser abertas; links de desafio delas são ignorados. A Política e os Termos mudaram (`LEGAL_VERSION` 2026-12-04): quem tem conta no ranking aceita de novo.

### Adicionado
- "Conheça mais projetos": link para o Riffhero na página inicial e no rodapé.
- Página "Apoie o projeto" (`/apoie/`) para doação por Pix; os Termos e a Política descrevem a doação.
- As duas duplas (no mesmo computador e online) escolhem entre o exercício original, as peças do repertório e os exercícios.
- Meu progresso ganhou as abas Recordes e Seus dados; o placar alterna entre o exercício original e a Ode; as peças da setlist tocam direto da página inicial.

### Alterado
- Menu completo em todas as telas de navegação (topo no computador, barra de abas com folhas no celular), com Dupla, Ranking, conta e progresso sempre à mão.
- Nova direção de arte (cartazes, ingressos, setlist, palheta, fonte Anton); a pista, as notas, o espaçamento e a pontuação não mudaram.

### Corrigido
- O contato de segurança (`security.txt`) agora aponta para a Política, porque o repositório passou a ser privado.
- Estrelas só valem com a música na velocidade 1× (o espaçamento das notas não conta). As já ganhas continuam.
- Controles deslizantes do áudio mais altos, nome do timbre sem corte e linhas mais curtas nas páginas de guia.
- Recordes e histórico agora são salvos em todas as velocidades (antes só em 0,5×, 0,75× e 1×).
- Removidas do banco as partes registradas do acervo externo (migration `20261204120000_remove_external_parts`, aplicada na publicação).

## [1.1.2] — 2026-11-30

Resíduos da revisão, backup ensaiado e dependências.

### Corrigido
- **Aba escondida congelava o noise gate:** o gate do amp só andava com os quadros de animação, que param em aba escondida, e podia ficar fechado (guitarra muda). Agora ele abre ao esconder a aba e segue o nível por um timer de 100 ms; ao voltar, o laço normal assume. Não testado num navegador de verdade (o navegador pode limitar o timer a 1 s numa aba sem áudio; o pior caso é o gate ficar aberto, não mudo).
- **Link de desafio de música do acervo** com o acervo desligado mostrava o cartão e "Aceitar" voltava sem avisar; agora o link é ignorado. Um `songId` absurdo (acima de 99.999.999) fazia o app pedir esse id ao provedor com uma mensagem enganosa; agora o link é recusado.
- **Aparência:** valores padrão fora da grade dos controles (`offsetY` 6 passou a 5, o passo de `hopMs` passou a 10); quem tinha `offsetY` 6 salvo volta ao padrão 5. Faixas dos controles e da validação numa tabela só.
- **"Sim, restaurar"** é um `alertdialog`, com o foco em "Cancelar" ao abrir e devolvido ao botão de origem ao fechar.
- **Rodapé do jogo em janelas baixas** (até 600 px de altura): os botões secundários vão para a folha "Mais" e nada fica fora da janela (antes, de 37 a 64 elementos cortados em 1280×480 e 800×480).

### Alterado
- `backup-db.sh` usa `--remote=` (o `--db-url` sai na v4 do CLI). O backup e a restauração foram ensaiados (veja `docs/operacao.md` seção 5): o procedimento ganhou o passo de esvaziar as tabelas semeadas, e o aviso de que o dump leva `auth.sessions` e `auth.refresh_tokens`.
- Dependências: grupo minor-and-patch (vite 8.4, oxlint 1.95, vitest 5.1.2, lucide-react 1.81, pglite 0.6…) e **TypeScript 7.0.2**.
- Workflow **Uptime** carrega o site a cada 30 minutos (rede de segurança básica; não cobre o Supabase).

### Conhecido
- A legenda da 1ª partida continua sobre a corda 6: tirá-la de cima da pista a fazia mudar a altura dela ao fechar, o que vai contra o começo da música sem saltos.
- A chave `anon` legada do Supabase continua ativa; revogar depende de testar o site publicado.
- O histórico de migrations do Supabase continua desalinhado (todos os objetos existem; falta o `migration repair`, que pede o seu OK).

## [1.1.1] — 2026-11-29

Atraso do som no monitor: o painel de Áudio passa a explicar e a medir.

### Alterado
- **Painel de Áudio › "Atraso do som que você ouve".** Mostra o atraso que o navegador informa (motor e saída) e explica que o timbre do PRGB Amp é processado dentro do navegador, então sempre há atraso entre palhetar e ouvir; nenhum ajuste do site o elimina. A única forma de tirá-lo é ouvir pelos efeitos da própria interface de áudio (monitor direto, sem passar pelo computador), com o timbre dela em vez do PRGB Amp.
- **Tamanho do buffer** fica desabilitado, com explicação, no navegador em que o som sai por um elemento `<audio>` (Firefox): lá o ajuste não muda o atraso.

### Conhecido
- Medido neste PC, na saída padrão do Windows: cerca de 40 ms de saída no Edge e no Firefox, e o buffer menor não ganha nada no Edge. Não foi medida a latência de entrada da interface USB nem o salto pelo `<audio>` do Firefox. O WaveShaper 4x do amp soma cerca de 4 ms só no Chromium; reduzi-lo mudaria o timbre e não foi feito.

## [1.1.0] — 2026-11-29

Detecção guiada pela nota esperada, gravador de testes local e leitura da tablatura em um módulo próprio.

### Adicionado
- **Detecção guiada.** Em vez de descobrir qual nota está soando, o jogo confere se a nota que a música pede está soando: o NSDF olha só em torno do período esperado, o ataque vem do fluxo espectral e pertence à nota esperada mais próxima. Opção "Detecção guiada" em Áudio, ligada por padrão e valendo na hora; desligada, e no afinador e no Play Free, vale o detector de antes. A pontuação e as janelas não mudaram. Em testes com sinais sintéticos (13 condições), tocando certo: notas fracas (−30 e −40 dB) 0% → 100%, nota repetida a 6 por segundo 56% → 100%, hum de 60 Hz 60% → 100%, ligados 85% → 100%, cordas soltas ressoando 77% → 100%, 12 notas por segundo 88% → 100%, 16 por segundo 75% → 89%. Tocando meio tom acima, o falso acerto caiu de 100% para no máximo 10% (0% em graves, ligados e cordas soltas). Custa cerca de 0,2 ms por quadro, contra cerca de 1 ms do detector de antes.
- **Gravar teste (Áudio).** Grava o som da entrada e o que o jogo julgou (notas, leituras do detector, relógio) num `.zip` que o jogador exporta e envia por conta própria; nada sai do aparelho sozinho, e peças do acervo externo saem sem título, artista e faixa. Serve para medir a detecção com guitarra real. `node scripts/ler-gravacao.mjs arquivo.zip --notas` confere e lê o arquivo.
- **Leitura da tablatura em um módulo (PrgbScore).** O JSON bruto do provedor é lido primeiro numa partitura (`parseRawTab`) e depois achatado em notas (`deriveNormalizedTab`), com resultado idêntico ao anterior (teste dourado de mais de 3.300 tabs contra uma cópia congelada do parser antigo). Inspetor só de desenvolvimento (`Ctrl+Alt+I`) mostra quais chaves o provedor manda e o parser ignora. É a base para ler repetições, vozes e anotações numa versão futura.

### Alterado
- O limite do total de JS subiu de 350 para 360 kB (o gravador, carregado só quando usado, e a detecção guiada); a primeira carga continua em 140 kB.

### Conhecido
- **A detecção guiada só foi medida com sinal sintético.** Os limiares foram ajustados nesse mesmo corpus; falta guitarra e interface reais, o Firefox e telas de 30 Hz. Refaça o teste de latência e compare com a opção desligada. Use "Gravar teste" para mandar casos reais.
- A janela de 4096 amostras da detecção guiada aumenta o atraso de acordes em cerca de 40 ms na decisão.
- O atraso do som no monitor (caminho de saída do Firefox) continua em estudo.
- A leitura da tablatura ainda ignora repetições, vozes extras e anotações.
- Sobre o gravador: com treino de várias voltas só a última volta entra na lista de notas; os últimos ~85 ms antes de parar podem faltar; não testado em duo nem partida online. Se o projeto passar a receber essas gravações, a Política de Privacidade precisa mudar.

## [1.0.1] — 2026-11-28

Correções dos achados dos testes: hum de rede, Voltar do navegador, falhas de carregamento, ranking e notas sem sobreposição.

### Corrigido
- **Hum de rede virava nota falsa.** Uma leitura travada em 50 ou 60 Hz (ou nos primeiros harmônicos) deixa de ser nota, e depois de 15 leituras o hum é subtraído só da cópia da janela usada na análise: o som que você ouve não muda. Notas tocadas por cima de um hum de 60 Hz a −27 dB passaram de cerca de 10% para cerca de 85% das leituras certas (Play Free, microfone falso). Uma corda afinada exatamente em 50 ou 60 Hz não dá para separar do hum.
- **Voltar do navegador perdia a partida.** Com a partida em andamento, o Voltar pausa e pergunta "Sair da partida?" (ou "Encerrar a sessão?"), sem criar entradas de histórico em reação ao Voltar; "Continuar tocando" retoma com contagem de 3 s.
- **Tela em branco quando um arquivo do núcleo falha ao carregar:** agora há um aviso com "Recarregar" (sem script inline, dentro da CSP). Falhas de tela carregada sob demanda tentam de novo 2 vezes; a página nunca recarrega durante uma partida; o cartão de falha ganhou cabeçalho e Voltar; a falha do motor neural não recarrega a página.
- **Envio da pontuação ao ranking sem limite de tempo:** agora tem 10 s, com "Tentar enviar de novo"; se o servidor já tinha recebido, "Sua pontuação já estava no ranking".
- **O foco volta ao botão de origem** ao fechar um modal ou uma tela cheia.
- **Notas e blocos vizinhos na mesma corda nunca se sobrepõem**, em qualquer tela, tamanho de nota ou peça do catálogo (folga mínima de 0,1 do diâmetro): a nota encolhe, vira um glifo só com o número ou, por último, a escala do trecho sobe. Medido em 948 ritmos do catálogo, 7 larguras e 4 tamanhos: 0 sobreposições.
- **Slide:** a origem de um slide não aceita mais o destino como acerto, e uma nota ligada não vale se a mudança de nota começou muito antes da janela; tocar tudo 2 semitons acima nos exercícios de técnica caiu (Hammer-on 50% → 21%, Ligados em sequência 20% → 0%).
- **Metrônomo:** depois de um quadro longo, a tolerância de realinhamento agora é em tempo real (antes valia 60 ms a 0,5× e 120 ms a 0,25×); o som de guia foi conferido e estava certo.
- `resume()` do áudio com limite de 3 s e mensagem clara; resposta de impulso com mais de 10 s ou menos de 20 ms é recusada.

### Conhecido
- Continua sem teste com guitarra e interface de áudio reais, no Firefox, no Safari e em celular físico. O hum foi sintético.
- A leitura de notas ainda é monofônica e perde notas em condições reais (um teste de campo com um grupo apontou cerca de 80% de notas detectadas); a melhoria da detecção e o atraso do som do monitor estão em estudo para a próxima versão.
- Em 7 cordas, o B1 (61,7 Hz) fica a 1,7 Hz do hum de 60 Hz e ainda é lido.
- Pendentes de menor prioridade: sincronia do som de guia e do metrônomo ao ouvido, `MIN_FREQ` pela afinação, sombra pesada em alguns temas e o rodapé do jogo em janelas muito baixas.

## [1.0.0] — 2026-11-28 (rodada 20)

Pista, técnicas, sombra-guia, começo da música, barra do jogo e testes de ponta a ponta.

### Adicionado
- **Técnicas na pista:** hammer-on, pull-off e slide viram um **bloco único** segmentado (um segmento por nota, com selo H, P ou slide na divisão); palm mute com um colchete "PM" sobre o trecho; vibrato em onda; bend com o tamanho (`↑¼`, `↑½`, `↑1`, `↑1½`). Forma e letra além da cor, opção "Mostrar as técnicas" e legenda dos símbolos na Aparência.
- **Sombra-guia:** salta de corda em corda e chega à nota exatamente na hora de tocá-la, cobrindo todas as notas de um acorde. Estilos Sombra e Holograma, três intensidades, cinco predefinições (Discreta, Destaque, Cinema, Contorno e Neon), muitas opções de forma, cor, contorno, rastro e movimento e "Preservar a nota", que a mantém atrás da nota-alvo.
- **Tamanho das notas** (Pequeno 80%, Normal 100%, Grande 125%, Enorme 150%) e cartão **Espaçamento** com o modo Auto.
- **Sons de acerto e erro** que podem ser desligados (o som das notas e o metrônomo não entram).
- **Começo da música:** 5 s de pista vazia, com a contagem no centro da tela perdendo opacidade até a música começar, sem mudar a altura da pista.
- **Barra do jogo reorganizada** em grupos, com atalhos (`Espaço`, `M`, `N`, `A`, `↑` e `↓`), cartões de Velocidade e Espaçamento e aviso rápido sobre a pista.
- **Aparência rápida durante a música:** uma gaveta (folha no celular) que pausa o jogo, mostra as opções ao vivo e retoma com uma contagem de 3 s; "Todas as opções" abre a tela cheia sem perder a partida.
- **Velocidades de 0,25× a 2×** (o ranking e a dupla online valem a 1×).
- **Testes de ponta a ponta:** `npm run e2e` (Playwright, 31 testes) e `npm run e2e:supabase` (ranking, conta e dupla online contra um Supabase local em Docker, 8 testes, sem tocar a produção). O Supabase CLI entrou como dependência de desenvolvimento.

### Alterado
- **Espaçamento das notas:** passou a ser medido em tempo de música (cerca de 4 s à frente, igual em qualquer tela), e não em pixels fixos. A pista andava na velocidade ao quadrado; agora a velocidade só muda a rapidez. O modo Auto aproxima as notas nos trechos rápidos (até 0,7×) e as afasta nos lentos (até 1,5×), com transições de 1,5 s; um piso de legibilidade encurta a janela visível em telas estreitas.
- **Linha de acerto proporcional** à largura da tela (cerca de 28%).
- **Medidas relativas:** o canvas e as telas passaram a usar frações da nota, da corda e `rem`, no lugar de pixels fixos. A fonte base cresce a partir de 2200 px e o jogo ganhou um layout próprio para janelas baixas.
- **Julgamento de notas ligadas:** a nota de destino de um hammer-on, pull-off ou slide não exige nova palhetada, mas exige a nota exata, uma mudança de nota confirmada por duas leituras seguidas e tem 60 ms a mais de tolerância no fim. As janelas Perfect e Good e a pontuação das notas normais não mudaram.
- **Cadência fixa de 60 Hz** na análise do pitch, no relógio do áudio: em telas de 144 e 165 Hz ela rodava até 2,7 vezes mais e inflava os ataques falsos (de 23 a 24 para 13 a 18 numa palhetada a cada 0,5 s, medido com microfone falso). Quem tem tela acima de 60 Hz deve refazer o teste de latência.
- **Sincronia:** o som de guia e o metrônomo são agendados no relógio do `AudioContext`, descontam a latência de saída e são cancelados ao pausar e ao buscar.
- **Desempenho:** o relógio da música saiu do estado do React (de cerca de 190 para cerca de 4 renders por segundo tocando); o desenho e o som de guia não alocam mais por quadro.
- **Aparência:** trocar de tema preserva a sombra-guia, o tamanho das notas, as técnicas e os sons; abas abertas ao mesmo tempo passam a se acompanhar.
- **Telas fora do jogo** (revisão em `docs/ux-revisao.md`): "Tocar de novo" em primeiro no resultado, "Conectar guitarra" como ação principal no Play Free e no painel de Áudio, textos do Amp em português, alvos de 44 px, "Progresso" no menu e dica do que falta no "Continuar" da dupla.
- **Orçamento de bundle:** o total de todos os chunks passou de 340 para 350 kB (só pesa no cache offline); a primeira carga continua em 140 kB.

### Corrigido
- Clicar num interruptor da Aparência rolava a página inteira e deixava uma área vazia (o campo oculto do interruptor não tinha posição relativa).
- Trocar de tema apagava a sombra-guia configurada.
- O aviso de rota de áudio e a legenda da primeira partida cobriam a pista e mudavam o tamanho dela.
- Em janelas baixas e telas grandes a pista ficava pequena ou com texto minúsculo.

### Segurança e operação
- A chave pública do Supabase no site publicado passou da `anon` legada (JWT) para a **chave publicável**, em Production e Preview, conferida pelo conteúdo do bundle. A chave legada continua ativa para observação (pelo menos 7 dias) antes de ser desativada; o passo a passo e o rollback estão em `docs/operacao.md` seção 7.1. O teste no site publicado (conta, partida ranqueada, placar e dupla) ainda é manual.
- Nada mudou no banco, nas políticas de acesso, na pontuação máxima aceita pelo servidor nem no que sai do dispositivo. Nenhuma chave foi adicionada a arquivos versionados.

### Conhecido
- **O jogo ainda não foi testado com guitarra e interface de áudio reais**, nem no Firefox, no Safari ou em celular físico, nem com leitor de tela de verdade. Os testes usam sinais sintéticos, microfone falso e o Edge no Windows. O número 1.0.0 marca o início do versionamento, não uma garantia de maturidade.
- Notas erradas ainda pontuam mais do que deveriam em alguns exercícios de técnica (a origem de um slide aceita as alturas do caminho, `slideRange`).
- O envio da pontuação ao ranking não tem limite de tempo (a tela fica em "Enviando…" com rede ruim).
- Um zumbido de rede elétrica (50 ou 60 Hz) pode ser lido como uma nota grave.
- O botão Voltar do navegador sai de uma partida em andamento sem pedir confirmação.
- Falha ao carregar um pedaço do site pela primeira vez recarrega a página sem avisar, e há casos de tela em branco quando falha um arquivo essencial.
- O som de guia e o metrônomo ainda podem sair do tempo quando a velocidade não é 1×.
- A sombra-guia no estilo Sombra é pesada em algumas telas, e o rodapé do jogo ainda aperta em janelas muito baixas.
- Os primeiros 5 commits desta rodada são experimentos de perspectiva 3D e permanecem no histórico como estão.

## Rodada 19 — revisão crítica

- Seis revisores independentes, só leitura, fizeram uma revisão crítica do projeto: 89 achados (nenhum de segurança crítico ou alto), com dono por área, em `docs/revisao-critica.md`. As correções saíram em seis branches por área.
- Segurança e documentação: o backup local do banco passou a guardar 7 dias e a excluir `play_sessions`; o `image` do meta do acervo é validado antes de entrar no caminho do CDN; os textos que o anfitrião envia na dupla online passam pelo mesmo filtro dos links de desafio (caracteres de controle, links e termos bloqueados); README reescrito em torno de exercícios, trilha, repertório e sessões, sem alegações sem prova; metadados do `index.html` sem "tablaturas" como foco; documentos de identidade marcados como histórico; mapas de arquivos do AGENTS.md e do CLAUDE.md atualizados. Riscos aceitos e procedimentos (moderação, rate limit, cotas) em `docs/operacao.md` seção 11.
- Jogo: confirmação ao sair de uma partida em andamento, legenda da primeira partida, velocidade/metrônomo/sintetizador/treino mantidos entre os exercícios de uma sessão, timeout de 10 s no ranking sem travar o Tocar (a verificação automática é silenciosa e não abre modal), treino sem notas perdidas na virada da volta, textos de erro e botões mais claros, alvos de 44 px. Criar a conta pelo placar com o resultado aberto não apaga mais o resultado.
- Áudio: o PRGB detecta a interface USB desconectada durante a sessão (para o áudio e avisa, em vez de marcar tudo como Errou); saída indisponível mostra aviso; o microfone deixa de vazar se a abertura falha; limiar de volume mínimo volta a 0,02; o Play Free não re-renderiza a cada quadro. No rack do amp, alegações e nomes de preset e gabinete foram trocados por termos neutros; no painel de Áudio, ASIO, buffer e compensação são explicados.
- Interface: "Tocar agora" pede o microfone; landing em três grupos (Aprender, Praticar, Tocar músicas) com "O que você precisa"; nomes padronizados (Conectar áudio, Montar sessão, Meu progresso, Trilha, Repertório, Buscar músicas); critério das estrelas e da precisão sempre à vista; repertório marca "Vale para o ranking"; falha ao carregar uma tela lazy mostra "Tentar de novo" (e um reload único em `vite:preloadError`); rótulos de Aparência em português; tons com a grafia certa (Db, não C#).
- Conteúdo: tons grafados pela armadura (Db, C#m…); exercícios de nível 1 e 2 só até a casa 20; a trilha passou a 154 passos em 16 etapas (progressões com pestana só depois da etapa de pestana; cordas 6 a 2 e o exercício 141 entraram); "Brilha, brilha, estrelinha" creditada como tradicional; textos em cifra e com "casa", glossário e contagem falada nos ritmos.
- Engenharia: o service worker não regrava mais o index no cache de uma versão antiga (offline abria em branco após um deploy) e a navegação cai para o cache em 3,5 s; ícone maskable no precache; manifest sem `orientation`; o build falha se um chunk lazy de `src/components` ou `src/content` ficar fora do precache e `npm run check:precache` confere o `dist` no CI; chunk do Supabase com nome fixo (`supabase-*`); CI em Node 22 e 24; patches de supabase-js, react, vite e vitest.
<!-- rodada 19: outros agentes -->

## Rodada 18 — todas as variações de um exercício

- Biblioteca de exercícios: no topo, "Ao tocar um cartão" escolhe entre "Só esta variação" e "Todas as variações em sequência" (os 12 tons e todos os jeitos de tocar, um depois do outro, via sessão de prática). No segundo modo, cada cartão diz "N variações em sequência · X min" e o clique toca a sequência, com "Começar no tom" e "Quantos tons" (só este, 3, 6 ou 12; padrão 3). Não há botão extra em cada cartão.
- Na sessão, um exercício vai direto para o próximo, sem resultado nem menu no meio (termina 800 ms depois da última nota, não no fim do compasso; a contagem entre exercícios é de 3 s). Os resultados aparecem só no fim, com a lista de cada exercício.

## Rodada 17 — primeira carga menor e ranking automático

- O jogo, o Play Free, a dupla online e os modais (áudio, amp, busca, latência, relato, ranking) saíram do pacote de entrada e carregam ao abrir; seguem no cache offline. Primeira carga (entrada + React): 186 kB para 126 kB gzip. O orçamento agora limita a primeira carga (140 kB) e a entrada (75 kB); o total (340 kB) só vale para o cache offline.
- Ranking: quem tem conta joga sempre valendo, sem chave para ligar (nas peças que o ranking aceita); sem conta, um botão discreto leva à criação da conta, e criar a conta no meio do jogo já liga o ranking. Cenas de DEV `ranking-automatico` e `ranking-sem-conta`.

## Rodada 16 — sessões de prática

- Sessão de prática: exercícios em sequência, sem voltar ao menu, montada por etapa da trilha, por tempo (10, 15 ou 20 min) ou à mão; com "rodar os tons" (3, 6 ou 12) e "todos os jeitos de tocar" para deixar cada exercício mais longo. Detalhes em `docs/sessoes.md`.

## Rodada 15 — trilha de evolução e landing

- Trilha de evolução: 148 passos em 15 etapas (hoje 154 em 16, ver Rodada 19), do primeiro som ao material mais difícil, com estrelas e "Continue daqui"; nada fica bloqueado. A pesquisa e os critérios estão em `docs/trilha.md`.
- 58 exercícios novos (a biblioteca passou de 96 para 154 e de 1.891 para 3.339 variantes).
- Busca no acervo na primeira tela e no menu; landing reorganizada em "O que você quer tocar?".

## Rodada 14 — repertório próprio, progresso, acervo experimental e aparência

- Peças novas no repertório (Greensleeves, Minueto em Sol, Brilha brilha estrelinha e seis originais), marcadas "Em revisão" até alguém tocar.
- Tela Meu progresso, orçamento de bundle no CI e `register-part` somente leitura (publicada no Supabase em 2026-11-17).
- Repertório próprio de domínio público (offline), progresso local (estrelas, palhetas, ensaio da semana) e acervo externo como extra experimental, com chave para desligá-lo; o ranking só aceita conteúdo semeado no banco.
- Aparência: seis temas, estilos de nota, cordas, efeitos opcionais, estilos de componentes, tipografias e fundos, salvos só no navegador. Entram na exportação e na exclusão dos dados locais e na Política (sem mudar `LEGAL_VERSION`). Brilho do COMBO no HUD. Repertório, fontes IBM Plex e tela de Aparência no cache offline.

## Rodada 13 — endurecimento (auditoria de um checklist de software)
- Tela de recuperação em vez de página branca quando uma tela quebra; CI no GitHub (lint, build, testes e `npm audit`); Dependabot.
- Documentação de operação: inventário, plano de incidente, backup e rotação de chaves (`docs/operacao.md`).

## Rodada 12 — CAPTCHA na entrada do ranking
- Verificação contra robôs (Cloudflare) antes de criar a conta anônima; Política e Termos atualizados.

## Rodada 11 — modo treino
- Repetição contínua dos exercícios.

## Rodada 10 — exercícios e contagem
- Biblioteca de 96 exercícios (1.891 variantes), contagem de 5 s, acordes pontuados pela tônica, teste de latência, janelas de acerto assimétricas.

## Rodada 9 — navegação
- Menu e abas, Voltar do navegador em camadas, cartão "Continuar", painel de Áudio.

## Rodadas 1 a 8
- Fundação de áudio e parser, metrônomo, testes e PWA, ranking e Edge Function, dupla online, Play Free, rota de áudio, Firefox, conformidade e som neural. Detalhes em AGENTS.md.
