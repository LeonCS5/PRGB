import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { TrackSelector, type TrackOption } from './TrackSelector';
import { trackDetails, tuningLabel } from './trackLabels';

const STANDARD = [64, 59, 55, 50, 45, 40];
const TRACKS: TrackOption[] = [
  { name: 'Base', instrument: 'Distortion Guitar', tuning: STANDARD, difficulty: 2 },
  { name: '', instrument: 'Electric Bass', tuning: [43, 38, 33, 28] }
];
const noop = () => undefined;
const render = (props: Partial<React.ComponentProps<typeof TrackSelector>>) =>
  renderToStaticMarkup(<TrackSelector tracks={TRACKS} labelledBy="heading" onSelect={noop} {...props} />);

describe('track card text', () => {
  it('names the standard tunings and spells the others from the lowest string, with flats', () => {
    expect(tuningLabel(STANDARD)).toBe('Afinação padrão');
    expect(tuningLabel([43, 38, 33, 28])).toBe('Afinação padrão');
    expect(tuningLabel([64, 59, 55, 50, 45, 38])).toBe('Afinação D A D G B E');
    expect(tuningLabel([63, 58, 54, 49, 44, 39])).toBe('Afinação Eb Ab Db Gb Bb Eb');
    expect(tuningLabel([])).toBeNull();
  });

  it('leaves out what the track does not say', () => {
    expect(trackDetails(TRACKS[0])).toBe('Distortion Guitar • 6 cordas • Afinação padrão • Nível 2/5');
    expect(trackDetails({ instrument: 'Drums', tuning: [] })).toBe('Drums');
  });
});

describe('TrackSelector', () => {
  it('shows a named group of numbered cards, with the instrument standing in for a missing name', () => {
    const html = render({});
    expect(html).toContain('role="group" aria-labelledby="heading"');
    expect(html).toContain('Faixa 1');
    expect(html).toContain('Faixa 2');
    expect(html).toContain('>Electric Bass</span>');
    expect(html).toContain('Carregar');
    expect(html).not.toContain('aria-pressed');
  });

  it('marks the chosen card as pressed, in the color of the player', () => {
    const html = render({ selectedIndex: 1, accent: 'player-2' });
    expect(html.match(/aria-pressed="true"/g)).toHaveLength(1);
    expect(html.match(/aria-pressed="false"/g)).toHaveLength(1);
    expect(html).toContain('border-player-2');
    expect(html).not.toContain('Carregar');
  });

  it('keeps a choice list even with nothing chosen yet', () => {
    expect(render({ selectedIndex: null }).match(/aria-pressed="false"/g)).toHaveLength(2);
  });

  it('shows the loading card, the personal best and what goes beside a card', () => {
    const html = render({ busyIndex: 0, bestScores: [1200, undefined], renderAside: (index) => <i>aside {index}</i> });
    expect(html.match(/aria-busy="true"/g)).toHaveLength(1);
    expect(html).toContain('Seu recorde: 1.200');
    expect(html).toContain('aside 1');
  });
});
