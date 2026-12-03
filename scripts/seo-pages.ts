// Static pages for search engines and for people arriving from a search, written to public/ from the app's own data.
// They run no script. `UPDATE_SEO=1 npx vitest run scripts/seo-pages.test.ts` rewrites them; without it, the test
// fails when a page no longer matches the data.
import { SONG_CATALOG } from '../src/content/songs';
import { EXERCISE_CATEGORIES } from '../src/services/exercises';
import { TRAIL } from '../src/services/trail';

const SITE = 'https://prgb.vercel.app';
const LEVELS: Record<number, string> = { 1: 'Iniciante', 2: 'Intermediário', 3: 'Avançado' };

interface Page { path: string; nav: string; title: string; description: string; heading: string; body: string; }

const escape = (text: string): string =>
  text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');

const exercisesOf = (category: (typeof EXERCISE_CATEGORIES)[number]) => category.groups.flatMap((group) => group.exercises);
const trailSteps = TRAIL.reduce((total, stage) => total + stage.steps.length, 0);
const exerciseTotal = EXERCISE_CATEGORIES.reduce((total, category) => total + exercisesOf(category).length, 0);

const trail: Page = {
  path: '/trilha/',
  nav: 'Trilha',
  title: 'Como aprender guitarra passo a passo: trilha de exercícios · PRGB',
  description: `Trilha de guitarra com ${trailSteps} exercícios em ${TRAIL.length} etapas, das cordas soltas à harmonia avançada. Grátis, no navegador.`,
  heading: 'Trilha de guitarra: do primeiro som ao material avançado',
  body: `<p>São ${trailSteps} exercícios em ${TRAIL.length} etapas, em ordem de dificuldade. Nada fica bloqueado: a ordem é uma sugestão. No jogo, cada nota tocada na guitarra é conferida e o exercício ganha estrelas.</p>
<p>No PRGB, abra <strong>Praticar › Trilha</strong>.</p>
<ol>
${TRAIL.map((stage) => `<li><h2>${escape(stage.title)}</h2><p>${escape(stage.goal)} (${stage.steps.length} exercícios)</p></li>`).join('\n')}
</ol>`
};

const exercises: Page = {
  path: '/exercicios/',
  nav: 'Exercícios',
  title: 'Exercícios de guitarra online: escalas, acordes e técnica · PRGB',
  description: `${exerciseTotal} exercícios de guitarra: aquecimento, pentatônicas, escalas, arpejos, acordes e ritmo, com pontuação no navegador. Grátis.`,
  heading: 'Exercícios de guitarra para treinar online',
  body: `<p>A biblioteca tem ${exerciseTotal} exercícios. Você toca a sua guitarra e o PRGB confere as notas. A velocidade pode ser reduzida e o modo treino repete o exercício sem parar.</p>
<p>No PRGB, abra <strong>Praticar › Exercícios</strong>.</p>
${EXERCISE_CATEGORIES.map((category) => `<h2>${escape(category.title)}</h2>
<p>${escape(category.summary)}</p>
<ul>
${exercisesOf(category).map((exercise) => `<li>${escape(exercise.title)}</li>`).join('\n')}
</ul>`).join('\n')}`
};

const repertoire: Page = {
  path: '/repertorio/',
  nav: 'Repertório',
  title: 'Músicas fáceis para praticar guitarra: domínio público e originais · PRGB',
  description: `${SONG_CATALOG.length} peças para praticar guitarra no navegador: melodias de domínio público e riffs originais, do iniciante ao avançado.`,
  heading: 'Músicas para praticar guitarra',
  body: `<p>Peças de domínio público e originais do PRGB. As marcadas "em revisão" ainda não foram conferidas tocando.</p>
<p>No PRGB, abra <strong>Músicas › Repertório</strong>.</p>
<ul>
${SONG_CATALOG.map(({ info }) => `<li><strong>${escape(info.title)}</strong>: ${escape(info.composer)}, ${LEVELS[info.level]}, ${info.bpm} bpm${info.reviewed ? '' : ' (em revisão)'}</li>`).join('\n')}
</ul>`
};

const tuner: Page = {
  path: '/afinador/',
  nav: 'Afinador',
  title: 'Afinador de guitarra online grátis, no navegador · PRGB',
  description: 'Afine a guitarra ligada ao computador: o PRGB mostra a nota, a frequência e o desvio em cents. Grátis, sem instalar nada.',
  heading: 'Afinador de guitarra online',
  body: `<p>Ligue a guitarra a uma interface de áudio USB, abra o PRGB no Chrome, Edge ou Firefox e permita o acesso ao áudio. O afinador mostra a nota que está soando, a frequência em Hz e o desvio em cents, e avisa "Afinado" quando o desvio é de até 5 cents. O som é analisado no seu computador e não é enviado.</p>
<p>No PRGB, abra o botão <strong>Áudio</strong>, no topo.</p>
<h2>Afinação padrão da guitarra</h2>
<table>
<thead><tr><th scope="col">Corda</th><th scope="col">Nota</th><th scope="col">Frequência</th></tr></thead>
<tbody>
${[['6 (mais grossa)', 'Mi (E2)', '82,41'], ['5', 'Lá (A2)', '110,00'], ['4', 'Ré (D3)', '146,83'], ['3', 'Sol (G3)', '196,00'], ['2', 'Si (B3)', '246,94'], ['1 (mais fina)', 'Mi (E4)', '329,63']]
    .map(([string, note, hz]) => `<tr><td>${string}</td><td>${note}</td><td>${hz} Hz</td></tr>`).join('\n')}
</tbody>
</table>`
};

export const SEO_PAGES: readonly Page[] = [trail, exercises, repertoire, tuner];

export const renderPage = (page: Page): string => `<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${escape(page.title)}</title>
<meta name="description" content="${escape(page.description)}">
<meta name="theme-color" content="#07070b">
<meta name="color-scheme" content="dark">
<link rel="canonical" href="${SITE}${page.path}">
<link rel="icon" type="image/svg+xml" href="/favicon.svg">
<link rel="stylesheet" href="/paginas.css">
<meta property="og:type" content="website">
<meta property="og:site_name" content="PRGB">
<meta property="og:locale" content="pt_BR">
<meta property="og:title" content="${escape(page.title)}">
<meta property="og:description" content="${escape(page.description)}">
<meta property="og:url" content="${SITE}${page.path}">
<meta property="og:image" content="${SITE}/og-image.png">
<meta name="twitter:card" content="summary_large_image">
</head>
<body>
<header>
<a class="brand" href="/">PRGB</a>
<nav aria-label="Guias">
${SEO_PAGES.map((item) => `<a href="${item.path}"${item === page ? ' aria-current="page"' : ''}>${item.nav}</a>`).join('\n')}
</nav>
</header>
<main>
<h1>${escape(page.heading)}</h1>
${page.body}
<p><a class="play" href="/">Abrir o PRGB e tocar</a></p>
</main>
<footer>
<p>PRGB é grátis e roda no navegador. Tablaturas e metadados vêm de um provedor externo. O PRGB não é afiliado a esse provedor, a artistas ou a gravadoras; todas as marcas pertencem aos seus donos.</p>
<p><a href="/#privacidade">Privacidade</a> <a href="/#termos">Termos</a></p>
</footer>
</body>
</html>
`;

export const renderSitemap = (): string => `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${['/', ...SEO_PAGES.map((page) => page.path)].map((path) => `  <url>\n    <loc>${SITE}${path}</loc>\n  </url>`).join('\n')}
</urlset>
`;
