import React from 'react';
import { BrandMark } from './BrandMark';
import { StringWaves } from './poster';

export const NotFound: React.FC = () => (
  <main className="wall paper flex min-h-dvh flex-col items-center justify-center gap-5 bg-ink-950 px-6 py-8 text-center text-ink-100">
    <title>Página não encontrada · PRGB</title>
    <BrandMark size={32} />
    <div className="poster poster-amp w-full max-w-md px-6 py-8">
      <StringWaves className="mx-auto h-12 w-full" />
      <p aria-hidden="true" className="title-poster misprint text-8xl text-amp-400">404</p>
      <h1 className="title-poster mt-3 text-3xl">Página não encontrada</h1>
      <p className="mt-2 text-sm leading-6 text-ink-300">Este endereço não existe no PRGB.</p>
    </div>
    <a href="/" className="btn-ink">
      Voltar ao início
    </a>
  </main>
);
