# Onde ficou cada caminho: main publicada x redesenho "lambe-lambe"

Arquitetura: `docs/design/inventario-ux.md`. Arte: `docs/design/direcao-de-arte.md`. Cada linha abaixo é aberta de fato por `npm run e2e:caminhos` (`e2e/caminhos/landing.e2e.ts`) em 1366x768 e 390x844, com ranking falso configurado, última música, histórico e desafio.

| Funcionalidade | Computador | Celular |
|---|---|---|
| Continuar | botão principal do início; Praticar › Continuar | idem (folha Praticar) |
| Tocar agora | ingresso no início | idem |
| Buscar músicas | ingresso no início; campo "Buscar uma música…" na setlist; Músicas › Buscar | idem (aba Músicas) |
| Dupla no mesmo computador | "Toque em dupla" no início; menu Dupla | aba Dupla; início |
| Dupla online | "Toque em dupla"; menu Dupla (selo "online") | aba Dupla; início |
| Ranking | menu Ranking (alterna exercício e Ode) | aba Ranking |
| Minha conta / Entrar | botão no cabeçalho | botão no cabeçalho; Mais |
| Seus recordes | seção no início; Progresso › Recordes | idem; Mais › Seus recordes |
| Baixar e apagar dados | Progresso › Seus dados; Política | Mais › Meu progresso; Política |
| Trilha | Praticar; "A Trilha" no início (com "Continue daqui") | aba Praticar; início |
| Exercícios e categorias | Praticar (com as 10); início | aba Praticar; início |
| Frases, Sessão, Acordes | Praticar; "Pratique do seu jeito" | aba Praticar; início |
| Play Free | menu (dentro de Praticar entre 1024 e 1279 px); início | aba Praticar; início |
| Repertório e Setlist da casa | Músicas; setlist no início (cada peça toca direto) | aba Músicas; início |
| Áudio, afinador, amp, latência, gravar teste | menu Áudio; "Prepare a guitarra" | botão Áudio; Mais; início |
| Aparência | cabeçalho (em ⋯ entre 1024 e 1279 px) | Mais; cabeçalho sem ranking |
| Guia, Reportar, Apoiar, Privacidade, Termos, Licenças, Contato | ⋯ Mais; rodapé | Mais; rodapé |

Saíram da página inicial, de propósito (auditoria): a faixa "Acesso rápido", os blocos "Modos de jogo" e "Menos ajustes. Mais música." (o conteúdo está em "Como funciona", no herói e no menu) e os botões de dados locais (agora em Progresso › Seus dados).
