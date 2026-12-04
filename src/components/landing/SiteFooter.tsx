import React from 'react';
import { CircleHelp, MessageSquareWarning } from 'lucide-react';
import type { NavActionId } from '../navModel';
import { BrandMark } from '../BrandMark';
import { StringWaves } from '../poster';

export interface SiteFooterProps {
  onNavigate: (id: NavActionId) => void;
  supportHref: string;
  supportLabel: string;
}

const LINK = 'flex min-h-11 min-w-11 cursor-pointer items-center gap-2 rounded px-1 hover:text-amp-300';
const currentYear = new Date().getFullYear();

export const SiteFooter: React.FC<SiteFooterProps> = ({ onNavigate, supportHref, supportLabel }) => (
  <footer className="paper relative isolate overflow-hidden border-t-4 border-amp-500 bg-ink-900">
    <StringWaves className="absolute inset-x-0 top-0 -z-10 h-28 w-full opacity-40" />
    <div className="mx-auto flex max-w-7xl flex-col gap-6 px-5 py-10 sm:px-8 lg:px-12">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <BrandMark size={34} />
          <p className="title-poster mt-3 text-2xl text-ink-200 sm:text-3xl">Play real guitar in browser</p>
        </div>
        <span className="stamp text-amp-300">Grátis · feito para tocar</span>
      </div>
      <p className="max-w-3xl text-xs leading-6 text-ink-300">Músicas de domínio público e originais do PRGB. Todas as marcas citadas pertencem aos seus donos.</p>
      <nav aria-label="Guias" className="flex flex-wrap gap-x-4 text-xs text-ink-300">
        <a href="/trilha/" className={LINK}>Guia da trilha</a>
        <a href="/exercicios/" className={LINK}>Exercícios de guitarra</a>
        <a href="/repertorio/" className={LINK}>Músicas para praticar</a>
        <a href="/afinador/" className={LINK}>Afinador online</a>
      </nav>
      <div className="flex flex-wrap items-center justify-between gap-4 border-t border-dashed border-ink-600 pt-5 text-xs text-ink-300">
        <span>© {currentYear} PRGB</span>
        <nav aria-label="Documentos legais" className="flex flex-wrap gap-x-4">
          <a href="#privacidade" className={LINK}>Privacidade</a>
          <a href="#termos" className={LINK}>Termos</a>
          <a href="/licencas-terceiros.md" target="_blank" rel="noopener noreferrer" className={LINK}>Licenças</a>
          <button type="button" onClick={() => onNavigate('contact')} className={LINK}>Contato</button>
        </nav>
        <button type="button" onClick={() => onNavigate('guide')} className={LINK}><CircleHelp size={15} aria-hidden="true" /> Guia</button>
        <button type="button" onClick={() => onNavigate('feedback')} className={LINK}><MessageSquareWarning size={15} aria-hidden="true" /> Reportar problema</button>
        <a href={supportHref} target="_blank" rel="noopener noreferrer" className={LINK}>{supportLabel} ↗</a>
        <a href="https://riffhero.vercel.app/" target="_blank" rel="noopener noreferrer" className={LINK}>Conheça mais projetos: Riffhero ↗</a>
      </div>
    </div>
  </footer>
);
