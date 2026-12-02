# Comparação controle por controle: landing publicada (main bda56d4) x esta branch

Regra: nenhuma ação, rota, botão, link ou informação da landing publicada pode sumir ou ficar escondida. O texto pode mudar; o destino não.

Como foi feito (automático, `controls.mjs` fora do repositório): a main e a branch foram construídas com valores FALSOS de Supabase (ranking, conta e dupla online ficam configurados; nada real) e abertas com histórico semeado (última música, cinco partidas), um desafio recebido por link (`?desafio=`) e o armazenamento já avisado. Cada controle visível da main foi clicado numa página nova e o que abriu foi registrado (título da tela, título do diálogo, jogo, Play Free, hash); depois procurou-se, na branch, ao menos um controle visível que leve ao mesmo destino. Não clicados de propósito: link externo, baixar dados, apagar dados e Contato (o e-mail só aparece no clique); esses foram casados por nome e destino. Em 1366x768 e 390x844. Uma página nova por clique, então "Dispensar"/"Agora não" não foram executados.

Resultado: **0 controles da main sem equivalente**, nas duas larguras. Controles novos: a faixa "Acesso rápido" repete destinos de propósito, e "Seus recordes" (atalho e linha de resumo) é novo.

O destino de uma categoria de exercício abre a biblioteca; a categoria certa e os demais destinos são conferidos por `npm run e2e:caminhos` (`e2e/caminhos/landing.e2e.ts`).

Texto da main que mudou de forma, foi fundido ou saiu (nenhum controle e nenhuma informação de uso ou privacidade): o texto de privacidade "O que você precisa" ficou igual; saíram só os enfeites da ilustração do herói ("Sua guitarra. Suas notas.", "UMA PRÉVIA DO SEU PRÓXIMO RIFF"), os subtítulos "Menos ajustes. Mais música." e "Do primeiro acorde ao riff...", as legendas "PRGB Amp · Simulador + gabinete + reverb" e "Sua guitarra no centro de tudo", e frases reescritas: a da Trilha, a do Treino de acordes e as três de "Menos ajustes", que viraram os passos de "Como funciona" (o passo "Escolha a música" foi mantido).


## Computador 1366x768  (controles: main 59, nova 68; altura da página: main 4115 px, nova 3456 px)

| # | Controle na main | Destino (ao clicar) | Controle equivalente na nova | OK |
|---|---|---|---|---|
| 0 | Pular para o conteúdo | erro: locator.click: Timeout 4000ms exceeded. | Pular para o conteúdo | sim |
| 1 | Exercícios | dialog:null,h1:Exercícios,game:false,free:false,hash:, | Exercícios · Exercícios · ExercíciosEscalas, acordes e t… | sim |
| 2 | Trilha | dialog:null,h1:Trilha,game:false,free:false,hash:, | Trilha · Trilha · Trilha: começar aqui | sim |
| 3 | Repertório | dialog:null,h1:Repertório,game:false,free:false,hash:, | Repertório · Repertório · Repertório completo | sim |
| 4 | Buscar músicas | dialog:Acervo externo (experimental),h1:Guitarra de verdade.Direto no  | Buscar músicas · Buscar músicasPelo nome ou pel… · Buscar músicas (experimental) | sim |
| 5 | Modos | dialog:null,h1:Guitarra de verdade.Direto no navegador.,game:false,fre | Modos | sim |
| 6 | Ranking | dialog:Ranking,h1:Guitarra de verdade.Direto no navegador.,game:false, | Ranking · Ranking | sim |
| 7 | Conectar áudio | dialog:Áudio,h1:Guitarra de verdade.Direto no navegador.,game:false,fr | Conectar áudio · 2Áudio e afinadorEntrada, saíd… | sim |
| 8 | Guia | dialog:GUIA DO PRGB,h1:Guitarra de verdade.Direto no navegador.,game:f | Guia · Guia | sim |
| 9 | Meu progresso | dialog:null,h1:Meu progresso,game:false,free:false,hash:, | Meu progresso | sim |
| 10 | Aparência | dialog:null,h1:Aparência,game:false,free:false,hash:, | Aparência | sim |
| 11 | Entrar no ranking | dialog:Entrar no ranking,h1:Guitarra de verdade.Direto no navegador.,g | Entrar no ranking · Entrar no ranking | sim |
| 12 | Apoiar | https://github.com/LeonCS5/PRGB | Apoiar | sim |
| 19 | Aceitar desafio | dialog:null,h1:Pentatônica em Lá menor,game:true,free:false,hash:, | Aceitar desafio · Tocar agoraPentatônica em Lá m… | sim |
| 20 | Agora não | não clicado | Agora não | sim |
| 21 | Tocar agoraPentatônica em Lá menor · ~20 s | dialog:null,h1:Pentatônica em Lá menor,game:true,free:false,hash:, | Aceitar desafio · Tocar agoraPentatônica em Lá m… | sim |
| 22 | Buscar músicasPelo nome ou pelo artista | dialog:Acervo externo (experimental),h1:Guitarra de verdade.Direto no  | Buscar músicas · Buscar músicasPelo nome ou pel… · Buscar músicas (experimental) | sim |
| 23 | ContinuarOde à Alegria | dialog:null,h1:Ode à Alegria,game:true,free:false,hash:, | ContinuarOde à Alegria | sim |
| 24 | Trilha154 exercícios em ordem, do primeiro som… | dialog:null,h1:Trilha,game:false,free:false,hash:, | Trilha · Trilha · Trilha: começar aqui | sim |
| 25 | ExercíciosEscalas, acordes e técnicas, em qual… | dialog:null,h1:Exercícios,game:false,free:false,hash:, | Exercícios · Exercícios · ExercíciosEscalas, acordes e t… | sim |
| 26 | Frases infinitasFrases de blues e rock que rep… | dialog:null,h1:Exercícios,game:false,free:false,hash:, | Exercícios · Exercícios · ExercíciosEscalas, acordes e t… | sim |
| 27 | Sessão de práticaVários exercícios em sequênci… | dialog:null,h1:Sessão de prática,game:false,free:false,hash:, | Sessão de práticaVários exercí… | sim |
| 28 | Treino de acordesUm acorde aparece, você toca … | dialog:null,h1:Treino de acordes Experimental,game:false,free:false,ha | Treino de acordesToque o acord… | sim |
| 29 | RepertórioPeças de domínio público e originais… | dialog:null,h1:Repertório,game:false,free:false,hash:, | Repertório · Repertório · Repertório completo | sim |
| 30 | Buscar músicas (experimental)Tablaturas de out… | dialog:Acervo externo (experimental),h1:Guitarra de verdade.Direto no  | Buscar músicas · Buscar músicasPelo nome ou pel… · Buscar músicas (experimental) | sim |
| 31 | Ver todos | dialog:null,h1:Exercícios,game:false,free:false,hash:, | Exercícios · Exercícios · ExercíciosEscalas, acordes e t… | sim |
| 32 | Aquecimento | dialog:null,h1:Exercícios,game:false,free:false,hash:, | Exercícios · Exercícios · ExercíciosEscalas, acordes e t… | sim |
| 33 | Técnicas | dialog:null,h1:Exercícios,game:false,free:false,hash:, | Exercícios · Exercícios · ExercíciosEscalas, acordes e t… | sim |
| 34 | Pentatônicas | dialog:null,h1:Exercícios,game:false,free:false,hash:, | Exercícios · Exercícios · ExercíciosEscalas, acordes e t… | sim |
| 35 | Escalas | dialog:null,h1:Exercícios,game:false,free:false,hash:, | Exercícios · Exercícios · ExercíciosEscalas, acordes e t… | sim |
| 36 | Arpejos | dialog:null,h1:Exercícios,game:false,free:false,hash:, | Exercícios · Exercícios · ExercíciosEscalas, acordes e t… | sim |
| 37 | Acordes | dialog:null,h1:Exercícios,game:false,free:false,hash:, | Exercícios · Exercícios · ExercíciosEscalas, acordes e t… | sim |
| 38 | Progressões | dialog:null,h1:Exercícios,game:false,free:false,hash:, | Exercícios · Exercícios · ExercíciosEscalas, acordes e t… | sim |
| 39 | Ritmo | dialog:null,h1:Exercícios,game:false,free:false,hash:, | Exercícios · Exercícios · ExercíciosEscalas, acordes e t… | sim |
| 40 | Braço | dialog:null,h1:Exercícios,game:false,free:false,hash:, | Exercícios · Exercícios · ExercíciosEscalas, acordes e t… | sim |
| 41 | Frases infinitas | dialog:null,h1:Exercícios,game:false,free:false,hash:, | Exercícios · Exercícios · ExercíciosEscalas, acordes e t… | sim |
| 42 | Play FreeSó ouvir a guitarra e ver as notas | dialog:null,h1:Play Free,game:false,free:true,hash:, | Play Free · Play FreeSó ouvir a guitarra e… | sim |
| 43 | Jogar em duplaDuas guitarras no mesmo computad… | dialog:Dupla no mesmo computador,h1:Guitarra de verdade.Direto no nave | Dupla no computador · Jogar em duplaDuas guitarras n… | sim |
| 44 | Dupla onlineToque junto a distância. Exige con… | dialog:Dupla online,h1:Guitarra de verdade.Direto no navegador.,game:f | Dupla online · Dupla onlineToque junto a dist… | sim |
| 45 | Conectar áudioO navegador vai pedir o microfon… | dialog:null,h1:Guitarra de verdade.Direto no navegador.,game:false,fre | 1Conectar áudioO navegador vai… | sim |
| 46 | Áudio e afinadorEntrada, saída, buffer e latên… | dialog:Áudio,h1:Guitarra de verdade.Direto no navegador.,game:false,fr | Conectar áudio · 2Áudio e afinadorEntrada, saíd… | sim |
| 47 | Timbre do ampSimulador PRGB Amp: ganho, gabine… | dialog:PRGB Amp,h1:Guitarra de verdade.Direto no navegador.,game:false | 3Timbre do ampSimulador PRGB A… | sim |
| 48 | Teste de latênciaAjusta a pontuação ao seu equ… | dialog:Teste de latência,h1:Guitarra de verdade.Direto no navegador.,g | 4Teste de latênciaAjusta a pon… | sim |
| 49 | Baixar meus dados locais | não clicado | Baixar meus dados locais | sim |
| 50 | Apagar dados locais | não clicado | Apagar dados locais | sim |
| 51 | Apoie com uma estrela no GitHub | https://github.com/LeonCS5/PRGB | Apoie com uma estrela no GitHu… · Apoie com uma estrela no GitHu… | sim |
| 52 | Privacidade | dialog:null,h1:Política de Privacidade,game:false,free:false,hash:#pri | Privacidade | sim |
| 53 | Termos | dialog:null,h1:Termos de Uso,game:false,free:false,hash:#termos, | Termos | sim |
| 54 | Licenças | /licencas-terceiros.md | Licenças | sim |
| 55 | Contato | não clicado | Contato | sim |
| 56 | Guia | dialog:GUIA DO PRGB,h1:Guitarra de verdade.Direto no navegador.,game:f | Guia · Guia | sim |
| 57 | Reportar problema | dialog:Reportar problema,h1:Guitarra de verdade.Direto no navegador.,g | Reportar problema | sim |
| 58 | Apoie com uma estrela no GitHub ↗ | https://github.com/LeonCS5/PRGB | Apoie com uma estrela no GitHu… · Apoie com uma estrela no GitHu… | sim |

Controles novos (sem par na main): Seus recordes; Seus recordesÚltima: Pentatônica em Lá m

Linhas de texto da main que não aparecem iguais na nova (10):
- Sua guitarra. Suas notas.
- UMA PRÉVIA DO SEU PRÓXIMO RIFF
- 154 exercícios em ordem, do primeiro som ao material mais difícil. Nada fica bloqueado.
- Um acorde aparece, você toca e troca para o próximo; no desafio há cronômetro. Experimental.
- Menos ajustes. Mais música.
- Do primeiro acorde ao riff que não sai da cabeça. Tudo no mesmo lugar.
- Simulador de amplificador em tempo real, o PRGB Amp. Ajuste o ganho, o gabinete e o reverb até achar o seu som.
- PRGB Amp · Simulador + gabinete + reverb
- Escolha sua interface, monte a rota de áudio e use o afinador integrado. A latência depende do seu navegador e do seu equipamento.
- Sua guitarra no centro de tudo

## Celular 390x844  (controles: main 59, nova 68; altura da página: main 7109 px, nova 6507 px)

| # | Controle na main | Destino (ao clicar) | Controle equivalente na nova | OK |
|---|---|---|---|---|
| 0 | Pular para o conteúdo | erro: locator.click: Timeout 4000ms exceeded. | Pular para o conteúdo | sim |
| 8 | Guia | dialog:GUIA DO PRGB,h1:Guitarra de verdade.Direto no navegador.,game:f | Guia do site · Guia | sim |
| 9 | Meu progresso | dialog:null,h1:Meu progresso,game:false,free:false,hash:, | Meu progresso | sim |
| 10 | Aparência | dialog:null,h1:Aparência,game:false,free:false,hash:, | Aparência | sim |
| 11 | Entrar no ranking | dialog:Entrar no ranking,h1:Guitarra de verdade.Direto no navegador.,g | Entrar no ranking · Entrar no ranking | sim |
| 12 | Apoiar | https://github.com/LeonCS5/PRGB | Apoiar | sim |
| 13 | Exercícios | dialog:null,h1:Exercícios,game:false,free:false,hash:, | Exercícios · Exercícios · ExercíciosEscalas, acordes e t… | sim |
| 14 | Repertório | dialog:null,h1:Repertório,game:false,free:false,hash:, | Repertório · Repertório · Repertório completo | sim |
| 15 | Buscar músicas | dialog:Acervo externo (experimental),h1:Guitarra de verdade.Direto no  | Buscar músicas · Buscar músicasPelo nome ou pel… · Buscar músicas (experimental) | sim |
| 16 | Conectar áudio | dialog:Áudio,h1:Guitarra de verdade.Direto no navegador.,game:false,fr | Conectar áudio · 2Áudio e afinadorEntrada, saíd… | sim |
| 17 | Ranking | dialog:Ranking,h1:Guitarra de verdade.Direto no navegador.,game:false, | Ranking · Ranking | sim |
| 18 | Guia do site | dialog:GUIA DO PRGB,h1:Guitarra de verdade.Direto no navegador.,game:f | Guia do site · Guia | sim |
| 19 | Aceitar desafio | dialog:null,h1:Pentatônica em Lá menor,game:true,free:false,hash:, | Aceitar desafio · Tocar agoraPentatônica em Lá m… | sim |
| 20 | Agora não | não clicado | Agora não | sim |
| 21 | Tocar agoraPentatônica em Lá menor · ~20 s | dialog:null,h1:Pentatônica em Lá menor,game:true,free:false,hash:, | Aceitar desafio · Tocar agoraPentatônica em Lá m… | sim |
| 22 | Buscar músicasPelo nome ou pelo artista | dialog:Acervo externo (experimental),h1:Guitarra de verdade.Direto no  | Buscar músicas · Buscar músicasPelo nome ou pel… · Buscar músicas (experimental) | sim |
| 23 | ContinuarOde à Alegria | dialog:null,h1:Ode à Alegria,game:true,free:false,hash:, | ContinuarOde à Alegria | sim |
| 24 | Trilha154 exercícios em ordem, do primeiro som… | dialog:null,h1:Trilha,game:false,free:false,hash:, | Trilha · Trilha: começar aqui | sim |
| 25 | ExercíciosEscalas, acordes e técnicas, em qual… | dialog:null,h1:Exercícios,game:false,free:false,hash:, | Exercícios · Exercícios · ExercíciosEscalas, acordes e t… | sim |
| 26 | Frases infinitasFrases de blues e rock que rep… | dialog:null,h1:Exercícios,game:false,free:false,hash:, | Exercícios · Exercícios · ExercíciosEscalas, acordes e t… | sim |
| 27 | Sessão de práticaVários exercícios em sequênci… | dialog:null,h1:Sessão de prática,game:false,free:false,hash:, | Sessão de práticaVários exercí… | sim |
| 28 | Treino de acordesUm acorde aparece, você toca … | dialog:null,h1:Treino de acordes Experimental,game:false,free:false,ha | Treino de acordesToque o acord… | sim |
| 29 | RepertórioPeças de domínio público e originais… | dialog:null,h1:Repertório,game:false,free:false,hash:, | Repertório · Repertório · Repertório completo | sim |
| 30 | Buscar músicas (experimental)Tablaturas de out… | dialog:Acervo externo (experimental),h1:Guitarra de verdade.Direto no  | Buscar músicas · Buscar músicasPelo nome ou pel… · Buscar músicas (experimental) | sim |
| 31 | Ver todos | dialog:null,h1:Exercícios,game:false,free:false,hash:, | Exercícios · Exercícios · ExercíciosEscalas, acordes e t… | sim |
| 32 | Aquecimento | dialog:null,h1:Exercícios,game:false,free:false,hash:, | Exercícios · Exercícios · ExercíciosEscalas, acordes e t… | sim |
| 33 | Técnicas | dialog:null,h1:Exercícios,game:false,free:false,hash:, | Exercícios · Exercícios · ExercíciosEscalas, acordes e t… | sim |
| 34 | Pentatônicas | dialog:null,h1:Exercícios,game:false,free:false,hash:, | Exercícios · Exercícios · ExercíciosEscalas, acordes e t… | sim |
| 35 | Escalas | dialog:null,h1:Exercícios,game:false,free:false,hash:, | Exercícios · Exercícios · ExercíciosEscalas, acordes e t… | sim |
| 36 | Arpejos | dialog:null,h1:Exercícios,game:false,free:false,hash:, | Exercícios · Exercícios · ExercíciosEscalas, acordes e t… | sim |
| 37 | Acordes | dialog:null,h1:Exercícios,game:false,free:false,hash:, | Exercícios · Exercícios · ExercíciosEscalas, acordes e t… | sim |
| 38 | Progressões | dialog:null,h1:Exercícios,game:false,free:false,hash:, | Exercícios · Exercícios · ExercíciosEscalas, acordes e t… | sim |
| 39 | Ritmo | dialog:null,h1:Exercícios,game:false,free:false,hash:, | Exercícios · Exercícios · ExercíciosEscalas, acordes e t… | sim |
| 40 | Braço | dialog:null,h1:Exercícios,game:false,free:false,hash:, | Exercícios · Exercícios · ExercíciosEscalas, acordes e t… | sim |
| 41 | Frases infinitas | dialog:null,h1:Exercícios,game:false,free:false,hash:, | Exercícios · Exercícios · ExercíciosEscalas, acordes e t… | sim |
| 42 | Play FreeSó ouvir a guitarra e ver as notas | dialog:null,h1:Play Free,game:false,free:true,hash:, | Play Free · Play FreeSó ouvir a guitarra e… | sim |
| 43 | Jogar em duplaDuas guitarras no mesmo computad… | dialog:Dupla no mesmo computador,h1:Guitarra de verdade.Direto no nave | Dupla no computador · Jogar em duplaDuas guitarras n… | sim |
| 44 | Dupla onlineToque junto a distância. Exige con… | dialog:Dupla online,h1:Guitarra de verdade.Direto no navegador.,game:f | Dupla online · Dupla onlineToque junto a dist… | sim |
| 45 | Conectar áudioO navegador vai pedir o microfon… | dialog:null,h1:Guitarra de verdade.Direto no navegador.,game:false,fre | 1Conectar áudioO navegador vai… | sim |
| 46 | Áudio e afinadorEntrada, saída, buffer e latên… | dialog:Áudio,h1:Guitarra de verdade.Direto no navegador.,game:false,fr | Conectar áudio · 2Áudio e afinadorEntrada, saíd… | sim |
| 47 | Timbre do ampSimulador PRGB Amp: ganho, gabine… | dialog:PRGB Amp,h1:Guitarra de verdade.Direto no navegador.,game:false | 3Timbre do ampSimulador PRGB A… | sim |
| 48 | Teste de latênciaAjusta a pontuação ao seu equ… | dialog:Teste de latência,h1:Guitarra de verdade.Direto no navegador.,g | 4Teste de latênciaAjusta a pon… | sim |
| 49 | Baixar meus dados locais | não clicado | Baixar meus dados locais | sim |
| 50 | Apagar dados locais | não clicado | Apagar dados locais | sim |
| 51 | Apoie com uma estrela no GitHub | https://github.com/LeonCS5/PRGB | Apoie com uma estrela no GitHu… · Apoie com uma estrela no GitHu… | sim |
| 52 | Privacidade | dialog:null,h1:Política de Privacidade,game:false,free:false,hash:#pri | Privacidade | sim |
| 53 | Termos | dialog:null,h1:Termos de Uso,game:false,free:false,hash:#termos, | Termos | sim |
| 54 | Licenças | /licencas-terceiros.md | Licenças | sim |
| 55 | Contato | não clicado | Contato | sim |
| 56 | Guia | dialog:GUIA DO PRGB,h1:Guitarra de verdade.Direto no navegador.,game:f | Guia do site · Guia | sim |
| 57 | Reportar problema | dialog:Reportar problema,h1:Guitarra de verdade.Direto no navegador.,g | Reportar problema | sim |
| 58 | Apoie com uma estrela no GitHub ↗ | https://github.com/LeonCS5/PRGB | Apoie com uma estrela no GitHu… · Apoie com uma estrela no GitHu… | sim |

Controles novos (sem par na main): Seus recordes; Seus recordesÚltima: Pentatônica em Lá m

Linhas de texto da main que não aparecem iguais na nova (8):
- 154 exercícios em ordem, do primeiro som ao material mais difícil. Nada fica bloqueado.
- Um acorde aparece, você toca e troca para o próximo; no desafio há cronômetro. Experimental.
- Sua guitarra. Suas notas.
- UMA PRÉVIA DO SEU PRÓXIMO RIFF
- Menos ajustes. Mais música.
- Do primeiro acorde ao riff que não sai da cabeça. Tudo no mesmo lugar.
- Simulador de amplificador em tempo real, o PRGB Amp. Ajuste o ganho, o gabinete e o reverb até achar o seu som.
- Escolha sua interface, monte a rota de áudio e use o afinador integrado. A latência depende do seu navegador e do seu equipamento.

Controles da main sem equivalente: 0
