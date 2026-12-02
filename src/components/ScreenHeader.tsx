import React from 'react';
import { ArrowLeft, type LucideIcon } from 'lucide-react';
import { BrandMark } from './BrandMark';

export interface ScreenHeaderProps {
  title: string;
  icon: LucideIcon;
  onExit: () => void;
  width: string; // the max-width class of the screen's content, so the header lines up with it
  exitLabel?: string;
  sticky?: boolean;
  titleRef?: React.Ref<HTMLHeadingElement>;
  titleId?: string;
  badge?: React.ReactNode;
  children?: React.ReactNode; // the lead paragraphs under the title
}

// One header for every screen outside the game: the way back and the brand in a thin bar, then the title block
export const ScreenHeader: React.FC<ScreenHeaderProps> = ({
  title, icon: Icon, onExit, width, exitLabel = 'Voltar ao início', sticky = true, titleRef, titleId, badge, children
}) => (
  <>
    <header className={'border-b border-ink-700/70 bg-ink-950/95' + (sticky ? ' sticky top-0 z-30 backdrop-blur-xl' : '')}>
      <div className={'mx-auto flex min-h-14 items-center justify-between gap-3 px-3 sm:px-6 ' + width}>
        <button type="button" onClick={onExit} className="flex min-h-11 cursor-pointer items-center gap-2 rounded-lg px-2 text-sm font-semibold text-ink-200 transition hover:bg-ink-800 hover:text-amp-300">
          <ArrowLeft size={18} aria-hidden="true" /> {exitLabel}
        </button>
        <BrandMark size={24} className="pr-2 [&>span]:text-lg" />
      </div>
    </header>
    <div className="screen-band mb-2">
      <div className={'mx-auto flex items-start gap-5 px-5 pb-6 pt-7 sm:px-8 sm:pt-10 ' + width}>
        <span className="metal hidden size-16 shrink-0 items-center justify-center rounded-2xl border border-ink-600 text-amp-300 sm:flex"><Icon size={30} aria-hidden="true" /></span>
        <div className="min-w-0 flex-1">
          <h1 id={titleId} ref={titleRef} tabIndex={-1} className={'font-display text-4xl font-bold tracking-[-0.03em] sm:text-5xl' + (badge ? ' flex flex-wrap items-center gap-3' : '')}>{title}{badge}</h1>
          {children}
        </div>
      </div>
      <span aria-hidden="true" className="strings-rule" />
    </div>
  </>
);
