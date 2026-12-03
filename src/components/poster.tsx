import React, { useId } from 'react';

// Pieces of the "lambe-lambe" art direction (docs/design/direcao-de-arte.md). All decoration is inline SVG drawn with
// theme tokens (nothing to download) and hidden from screen readers. Classes live in styles/poster.css.

const PICK_PATH = 'M32 61C21.5 51.5 5 34.5 5 19.5 5 9 17 3 32 3s27 6 27 16.5C59 34.5 42.5 51.5 32 61Z';

export interface PickBadgeProps {
  children: React.ReactNode; // a number or an icon
  className?: string; // size and text color
  filled?: boolean; // solid ink (done or current) instead of the outline
}

/** A number or an icon inside the pick shape of the brand. Decorative: the text around it carries the meaning. */
export const PickBadge: React.FC<PickBadgeProps> = ({ children, className = 'size-12 text-amp-300', filled = false }) => (
  <span aria-hidden="true" className={'relative inline-flex shrink-0 items-center justify-center ' + className}>
    <svg viewBox="0 0 64 64" className="absolute inset-0 size-full overflow-visible">
      <path d={PICK_PATH} transform="translate(3 3)" className="fill-current opacity-25" />
      <path d={PICK_PATH} className={filled ? 'fill-current stroke-current' : 'fill-ink-950 stroke-current'} strokeWidth="3" />
    </svg>
    <span className={'title-poster relative -mt-[12%] flex items-center justify-center text-[1.25em] leading-none ' + (filled ? 'text-ink-950' : '')}>{children}</span>
  </span>
);

// One period every 80 units, so moving the path by 80 loops without a seam
const wavePath = (y: number, amplitude: number, from = -80, to = 640): string => {
  let d = `M${from} ${y}`;
  for (let x = from; x < to; x += 80) d += `q20 ${-amplitude} 40 0t40 0`;
  return d;
};

/** Vibrating strings printed in two inks, slightly out of register. */
export const StringWaves: React.FC<{ className?: string }> = ({ className = '' }) => (
  <svg viewBox="0 0 560 160" preserveAspectRatio="xMaxYMid slice" fill="none" aria-hidden="true" className={className}>
    {([[30, 7], [62, 18], [96, 28], [128, 12]] as const).map(([y, amplitude], index) => (
      <g key={y} strokeLinecap="round">
        <path d={wavePath(y + 3, amplitude)} className="stroke-amp-600" strokeWidth={index === 2 ? 5 : 2} opacity="0.5" />
        <path d={wavePath(y, amplitude)} className="stroke-signal-400" strokeWidth={index === 2 ? 3 : 1.25} opacity={0.2 + index * 0.1} />
      </g>
    ))}
  </svg>
);

/** The art of the hero: a halftone sun, printed rings and the waves of a plucked string. */
export const HeroArt: React.FC<{ className?: string }> = ({ className = '' }) => {
  const dots = useId();
  return (
    <svg viewBox="0 0 640 560" fill="none" aria-hidden="true" preserveAspectRatio="xMidYMid slice" className={className}>
      <defs>
        <pattern id={dots} width="11" height="11" patternUnits="userSpaceOnUse" patternTransform="rotate(24)">
          <circle cx="5.5" cy="5.5" r="3.4" className="fill-amp-500" />
        </pattern>
      </defs>
      <circle cx="372" cy="262" r="214" fill={`url(#${dots})`} opacity="0.42" />
      <circle cx="358" cy="250" r="214" className="stroke-amp-400" strokeWidth="3" opacity="0.7" />
      <circle cx="358" cy="250" r="250" className="stroke-amp-600" strokeWidth="2" strokeDasharray="2 12" strokeLinecap="round" />
      <circle cx="358" cy="250" r="284" className="stroke-signal-600" strokeWidth="1.5" opacity="0.45" />
      {/* Rays of the print, upper left */}
      {[0, 1, 2, 3, 4, 5, 6].map((ray) => (
        <path key={ray} d="M96 74h58" className="stroke-amp-400" strokeWidth="7" strokeLinecap="round" opacity="0.55" transform={`rotate(${ray * 24 + 168} 154 74)`} />
      ))}
      {([[496, 14], [522, 28], [548, 16]] as const).map(([y, amplitude]) => (
        <g key={y} strokeLinecap="round">
          <path d={wavePath(y + 4, amplitude, -80, 720)} className="stroke-amp-500" strokeWidth="5" opacity="0.55" />
          <path d={wavePath(y, amplitude, -80, 720)} className="stroke-signal-400" strokeWidth="3" opacity="0.8" />
        </g>
      ))}
    </svg>
  );
};

/** The print on the cover of a piece: waves, rings or rays, in the ink of the cover (currentColor). */
export const CoverArt: React.FC<{ variant: number }> = ({ variant }) => (
  <svg viewBox="0 0 320 120" preserveAspectRatio="xMidYMid slice" fill="none" aria-hidden="true">
    {variant % 3 === 0 && [26, 46, 66, 86].map((y, index) => (
      <path key={y} d={wavePath(y, 8 + index * 5, -80, 400)} stroke="currentColor" strokeWidth={index === 2 ? 3 : 1.25} opacity={0.3 + index * 0.12} />
    ))}
    {variant % 3 === 1 && [18, 34, 50, 66, 82, 98, 114].map((r, index) => (
      <circle key={r} cx="236" cy="62" r={r} stroke="currentColor" strokeWidth={index % 2 ? 1 : 5} opacity={0.65 - index * 0.07} />
    ))}
    {variant % 3 === 2 && Array.from({ length: 15 }, (_, ray) => (
      <path key={ray} d="M262 124h150" stroke="currentColor" strokeWidth="7" opacity="0.28" transform={`rotate(${180 + ray * 13} 262 124)`} />
    ))}
  </svg>
);

/** Section heading of the landing: track number, poster title and a perforated rule. */
export const SectionTitle: React.FC<{ id: string; track: string; title: string; children?: React.ReactNode }> = ({ id, track, title, children }) => (
  <div>
    <div className="section-title">
      <span aria-hidden="true" className="eyebrow mb-1 rounded-sm bg-amp-400 px-2 py-0.5 text-ink-950">{track}</span>
      <h2 id={id} className="title-poster text-4xl text-ink-100 sm:text-5xl">{title}</h2>
    </div>
    {children && <p className="mt-2 max-w-2xl text-sm leading-6 text-ink-300 sm:text-base">{children}</p>}
  </div>
);
