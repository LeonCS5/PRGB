import React from 'react';
import { ArrowLeft, type LucideIcon } from 'lucide-react';
import { PickBadge, StringWaves } from './poster';

export interface ScreenHeaderProps {
  title: string;
  icon: LucideIcon;
  onExit: () => void;
  width: string; // the max-width class of the screen's content, so the header lines up with it
  exitLabel?: string;
  titleRef?: React.Ref<HTMLHeadingElement>;
  titleId?: string;
  badge?: React.ReactNode;
  actions?: React.ReactNode; // buttons beside the way back
  children?: React.ReactNode; // the lead paragraphs under the title
}

// The poster that opens every screen outside the game: the way back, an emblem, the title and what the screen is for.
// The menu above it belongs to the shell (SiteNav.tsx).
export const ScreenHeader: React.FC<ScreenHeaderProps> = ({
  title, icon: Icon, onExit, width, exitLabel = 'Voltar ao início', titleRef, titleId, badge, actions, children
}) => (
  <div className="poster-head mb-6 phone-land:mb-3">
    <StringWaves className="poster-head-art" />
    <div className={'mx-auto px-5 pb-7 pt-3 sm:px-8 sm:pb-9 phone-land:pb-2 phone-land:pt-0 ' + width}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button type="button" onClick={onExit} className="-ml-2 flex min-h-11 cursor-pointer items-center gap-2 rounded-lg px-2 text-sm font-semibold text-ink-200 transition hover:text-amp-300">
          <ArrowLeft size={18} aria-hidden="true" /> {exitLabel}
        </button>
        {actions}
      </div>
      <div className="mt-3 flex items-start gap-5 sm:mt-5 phone-land:mt-0!">
        <span className="hidden sm:block phone-land:hidden!"><PickBadge className="size-20 text-amp-400"><Icon size={30} className="text-amp-300" /></PickBadge></span>
        <div className="min-w-0 flex-1 phone-land:[&>p]:mt-1 phone-land:[&>p]:max-w-none phone-land:[&>p]:leading-4 phone-land:[&>p]:text-xs">
          <h1 id={titleId} ref={titleRef} tabIndex={-1} className={'title-poster misprint text-5xl focus:outline-none! sm:text-6xl phone-land:text-3xl!' + (badge ? ' flex flex-wrap items-center gap-3' : '')}>{title}{badge}</h1>
          {children}
        </div>
      </div>
    </div>
  </div>
);
