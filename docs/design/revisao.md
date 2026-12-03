# Revisão independente de UX e QA da direção "Lambe-lambe"

Revisado: branch `claude/design-prgb` a partir de `96aec8a`, comparado com a publicada (`main` `bda56d4`, compilada a partir de um `git archive`, sem tocar na pasta principal).

## Como foi conferido

- Edge (Playwright) em 1366x768, 390x844 e 844x390 (toque), com build própria e Supabase fictício (`http://127.0.0.1:54321`), histórico semeado e microfone falso ou oscilador que toca as notas. Amostras também em 320, 667, 740, 768, 1024, 1280x600 e 1920.
- Dupla local: fluxo real, com um fluxo estéreo falso (duas frequências).
- Sala e resultado da dupla online: **os componentes reais com um estado de sala fictício** (página temporária, removida). O Docker estava desligado: nenhum servidor Supabase foi usado.
- Telas de conta do ranking: cenas `?tela=` do servidor de desenvolvimento.
- Busca no acervo: respostas de `/api/tabs` simuladas.

Legenda: **OK** = o controle existe e o caminho abriu o que promete. **NÃO VERIFICADO** = não exercitado (o motivo está na linha). Nenhum item ficou como FALHOU depois das correções: as falhas encontradas eram de apresentação e estão na seção seguinte.

## Inventário

| ID | Funcionalidade | Desktop | Celular | Observação |
|---|---|---|---|---|
| F01 | Tocar agora | OK | OK | abre o jogo |
| F02 | Continuar | OK | OK | herói e menu |
| F03 | Trilha | OK | OK | menu, bloco do início, "Comece por aqui" |
| F04 | Sessão por etapa / por tempo | OK | OK | "Montar sessão" e "Tocar a etapa em sequência" |
| F05 | Exercícios e categorias | OK | OK | 10 categorias no início |
| F06 | Todas as versões | OK | OK | dentro da categoria (Escalas) |
| F07 | Frases infinitas | OK | OK | "Trocar agora" e "Encerrar" no jogo |
| F08 | Sessão de prática | OK | OK | montar à mão |
| F09 | Treino de acordes | OK | OK | contagem e rodada com diagrama; desafio com cronômetro pelo e2e (desktop) |
| F10 | Repertório e setlist | OK | OK | peça da setlist toca direto |
| F11 | Buscar no acervo e escolher faixa | OK | OK | API simulada; acervo real não consultado |
| F12 | Ranking de faixa do acervo | OK (botão) | OK (botão) | o botão por faixa existe (no celular, só ícone, como antes); o placar não foi lido |
| F13 | Play Free | OK | OK | "Limpar" |
| F14 | Dupla no mesmo computador | OK | OK | conexão, nomes, música, partida e resultado |
| F15 | Dupla online | OK (abre; sala fictícia) | OK (abre; sala fictícia) | **NÃO VERIFICADO**: criar, entrar, início e revanche contra um servidor |
| J01 | Tocar, pausar, reiniciar, posição | OK | OK | Espaço |
| J02 | Pular contagem, Continuar agora | OK | OK | |
| J03 | Velocidade e espaçamento | OK | OK | as opções existem |
| J04 | Esperar a nota | OK | OK | no celular em "Mais" |
| J05 | Metrônomo e som das notas | OK | OK | M e N no desktop |
| J06 | Treino e só o trecho | OK | OK | marcar, limpar, encaixar |
| J07 | Áudio, amp, ouvir a guitarra | OK | OK | |
| J08 | Aparência rápida e tela cheia | OK | OK | volta à partida |
| J09 | Afinador e aviso de rota | OK | OK | |
| J10 | Placar, combo, meta, equipe | OK | OK | HUD da dupla online só com dados fictícios |
| J11 | Ranking na partida | OK | OK | sem conta abre a entrada; **NÃO VERIFICADO** o envio real |
| J12 | Mudar, próximo, trocar agora, encerrar | OK | OK | |
| J13 | Reportar e conta no jogo | OK | OK | |
| J14 | Sair com confirmação | OK | OK | botão e Voltar; sessão pergunta "Encerrar a sessão?" |
| J15 | Legenda da 1ª partida | OK | OK | |
| J16 | Gire o celular | não se aplica | OK | |
| J17 | Resultado | OK | OK | |
| J18 | Tocar de novo, escolher outro, ver ranking | OK | OK | |
| J19 | Desafiar e responder | OK | OK | veredito do desafio recebido |
| J20 | Estrelas, palhetas e semana | OK | OK | |
| J21 | Sugestão do teste de latência | NÃO VERIFICADO | NÃO VERIFICADO | exige muitos "Bom" e poucos "Perfeito"; o código não mudou |
| J22 | Resumo da sessão | OK | NÃO VERIFICADO | sessão de 2 itens só no desktop |
| J23 | Resultado das duplas e voltar à sala | OK (local); online só visual | OK (local); online só visual | **NÃO VERIFICADO** o clique de voltar à sala |
| S01 | Conectar e estado | OK | OK | |
| S02 | Painel de áudio | OK | OK | entrada, caminho do som, buffer, compensação, gate, canal, ganho, detecção guiada |
| S03 | Afinador | OK | OK | |
| S04 | Monitor, volume, presets | OK | OK | |
| S05 | Rack do amp | OK | OK | |
| S06 | Modelo `.nam` e IR | OK (presentes) | OK (presentes) | **NÃO VERIFICADO** carregar arquivo |
| S07 | Teste de latência | OK (abre) | OK (abre) | medição não executada |
| S08 | Gravar um teste | OK | OK (abre) | gravação e exportação pelo e2e (desktop) |
| S09 | Última nota ouvida | OK | OK | |
| P01 | Meu progresso | OK | OK | |
| P02 | Recordes | OK | OK | início (3) e aba Recordes |
| P03 | Baixar e apagar dados | OK | OK | baixou o JSON e apagou |
| P04 | Placar | OK | OK | demo e Ode; lista com dados fictícios |
| P05 | Entrar no ranking | OK (formulário) | OK (formulário) | conta não criada |
| P06 | Minha conta | OK (cena DEV) | OK (cena DEV) | exportar e excluir contra servidor **NÃO VERIFICADO** |
| P07 | Desafio recebido | OK | OK | aceitar e "Agora não" |
| V01 | Aparência | OK | OK | 5 outros temas aplicados |
| V02 | Guia | OK | OK | abre sozinho na 1ª visita |
| V03 | Reportar problema | OK | OK | envio não feito |
| V04 | Privacidade e Termos | OK | OK | |
| V05 | Licenças | OK (link presente) | OK (link presente) | arquivo não aberto |
| V06 | Contato | OK (botão presente) | OK (botão presente) | e2e do contato passa; programa de e-mail não aberto |
| V07 | Apoiar | OK | OK | link presente |
| V08 | Avisos | OK | OK | "dados apagados" e guia |
| V09 | Explicação do produto | OK | OK | |
| V10 | PWA, 404, recuperação, título, pular conteúdo | OK (404, título, pular, chunk pelo e2e) | OK (404) | offline/PWA **NÃO VERIFICADO** |

## Achados e correções

| Sev. | Problema | Situação |
|---|---|---|
| Alta | Celular em pé (320 a 390 px): "Setlist da casa" e "O resto do repertório" cortados na lateral direita. O teste antigo não via porque o contêiner esconde o estouro | corrigido, com teste |
| Alta | Celular deitado: o início mostrava só a manchete (sem Continuar, Tocar agora nem dupla) e o cabeçalho de cartaz das telas ocupava quase toda a altura | corrigido, com teste |
| Média | Legenda da prévia da pista vazando do cartaz (390 e 1024 px); fita sobre o título e os pontos | corrigido |
| Média | Placar no celular deitado: a lista e a mensagem de erro espremidas e ilegíveis | corrigido |
| Média | O início deixou de dizer o que cada dupla exige (2 entradas; conta 18+) | corrigido, em uma linha por botão |
| Baixa | Notebook de 600 px de altura: dupla parcialmente abaixo da dobra | corrigido junto (parágrafo vai para depois) |
| Baixa | Resultados das duplas (local e online) bem mais pobres que o resultado solo: sem palco, estrelas ou números de cartaz | fica |
| Baixa | Recordes do início sem o nome da faixa e, na última jogada, sem a data (a aba Recordes tem tudo) | fica |
| Baixa | Celular: abrir "Frases infinitas" ou uma categoria mostra primeiro a grade de categorias; o conteúdo fica abaixo | fica (igual à publicada) |
| Baixa | Celular deitado: o carimbo "Grátis" fica solto no fim da primeira dobra; telas internas ainda gastam ~40% da altura no cabeçalho | fica |
| Baixa | 320x640: a dupla fica abaixo da dobra (o critério do inventário é 390x844) | fica |
| Baixa | Play Free: bolhas de notas sobrepostas e pista achatada deitado | fica (igual à publicada, fora do escopo) |
| Nota | O inventário pede o início com até 2200 px (desktop); tem cerca de 4240 px. A régua do dono ("bonita, não curta") prevalece | registrar |
| Nota | O bloco publicado "Menos ajustes. Mais música." foi fundido em "Como funciona"; o texto principal está lá, mas o bloco em si sumiu. Vale confirmar com o dono | decisão do dono |

## Voltar e teclado

- Voltar fecha Play Free, dupla, sala, busca, folhas, menus, páginas legais e telas, uma camada por vez; o site continua aberto.
- Partida em andamento: pergunta antes de sair; o segundo Voltar fecha a pergunta e a pista continua. Sessão: "Encerrar a sessão?". Parada ou no resultado, sai direto.
- Na rodada de acordes, um Voltar leva ao início (não à configuração).
- Menus do topo: Enter, setas, Home, End, Esc e foco devolvido; Tab fecha o menu. Folha do celular: Esc devolve o foco à aba.
- No celular, depois do Voltar em algumas telas (Play Free, recordes, acordes) o foco vai para o começo da página em vez da aba que abriu (baixa).

## Não testado

Guitarra e interface reais, Firefox, Safari, celular físico, leitor de tela, servidor Supabase (ranking, conta, sala), offline com service worker.

## Telas finais

`docs/design/telas-finais/`.
