import React from 'react';

const STRING_FILLS = ['stroke-string-1', 'stroke-string-2', 'stroke-string-3', 'stroke-string-4', 'stroke-string-5', 'stroke-string-6'];
const NOTES = [
  [112, 188, '5', 'fill-string-5'], [112, 224, '0', 'fill-string-6'], [222, 224, '0', 'fill-string-6'], [296, 224, '0', 'fill-string-6'],
  [360, 188, '7', 'fill-string-5'], [360, 152, '9', 'fill-string-4'], [450, 116, '7', 'fill-string-3'], [522, 80, '5', 'fill-string-2']
] as const;

// The game as it looks while playing (six strings, the notes and the hit line), printed as a poster
export const LanePreview: React.FC = () => (
  <figure className="relative min-w-0" aria-label="Ilustração do modo de prática: seis cordas, notas e pontuação em tempo real">
    <div aria-hidden="true" className="poster poster-amp lg:-rotate-1">
      <span className="tape tape-left" />
      <span className="tape tape-right" />
      <div className="flex items-end justify-between gap-3 px-4 pb-2 pt-3 sm:px-5">
        <p className="min-w-0">
          <span className="eyebrow block text-signal-300">Faixa 01</span>
          <span className="title-poster block text-xl text-ink-100 sm:text-2xl">Pentatônica em Lá menor</span>
        </p>
        <p className="flex shrink-0 items-center gap-2 font-mono text-sm font-bold">
          <span className="title-poster text-2xl text-amp-300 sm:text-3xl">2.450</span>
          <span className="rounded-sm bg-near px-1.5 text-xs text-ink-950 max-sm:hidden">12 · ×2</span>
        </p>
      </div>
      <svg viewBox="0 0 560 262" fill="none" className="block w-full border-y border-ink-700 bg-ink-950">
        {[190, 300, 410, 520].map((x) => <path key={x} d={`M${x} 28V240`} className="stroke-ink-800" />)}
        {[44, 80, 116, 152, 188, 224].map((y, index) => (
          <g key={y}>
            <text x="18" y={y + 5} className="fill-ink-300 font-mono text-[0.875rem]">{['e', 'B', 'G', 'D', 'A', 'E'][index]}</text>
            <path d={`M40 ${y}H560`} className={STRING_FILLS[index]} strokeWidth="1.5" opacity="0.55" />
          </g>
        ))}
        <path d="M112 16V246" className="stroke-signal-400" strokeWidth="14" opacity="0.18" />
        <path d="M112 16V246" className="stroke-signal-400" strokeWidth="3" />
        {NOTES.map(([x, y, fret, fill], index) => (
          <g key={index}>
            <circle cx={x} cy={y} r="16" className={fill} />
            <text x={x} y={y + 6} textAnchor="middle" className="fill-ink-950 font-mono text-[1rem] font-bold">{fret}</text>
          </g>
        ))}
        <text x="132" y="170" className="title-poster fill-hit text-[1.5rem]">Perfeito!</text>
      </svg>
      <p className="h-14 sm:h-12" />
    </div>
    {/* Printed on the foot of the poster, over its blank margin, so the art behind never runs under the words */}
    <figcaption className="relative -mt-14 min-h-14 px-4 pt-2 sm:-mt-12 sm:min-h-12 text-xs leading-5 text-ink-300 sm:px-5 lg:-rotate-1">
      Cada linha é uma corda (a de baixo é a mais grossa). O número é a casa: 0 é a corda solta. Toque a nota quando ela cruzar a linha de acerto.
    </figcaption>
  </figure>
);
