import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { SPEED_OPTIONS } from '../context/sessionSettings';
import { GameScaleControls, ScaleToast } from './GameScaleControls';
import { formatScale } from './gameScaleKit';

const noop = () => {};
const render = (props: Partial<Parameters<typeof GameScaleControls>[0]> = {}) =>
  renderToStaticMarkup(<GameScaleControls speed={1} zoom={1.25} speedLocked={false} onSpeedChange={noop} onZoomChange={noop} {...props} />);

describe('GameScaleControls', () => {
  it('shows a visible label and the current value of both controls', () => {
    const html = render();
    expect(html).toContain('>Velocidade<');
    expect(html).toContain('>Espaçamento<');
    expect(html).toContain(formatScale(1.25));
    expect(html).toContain('value="1.25" selected');
  });

  it('fills the level bar up to the chosen option', () => {
    const html = render({ speed: SPEED_OPTIONS[0] });
    expect(html.match(/bg-amp-400/g)).toHaveLength(1 + 9); // 1 speed segment + zoom 1.25 is the 9th of 12 (Auto is the first)
  });

  it('offers the 0,1x to 3x spacing options', () => {
    const html = render({ zoom: 0 });
    for (const value of ['0.1', '0.15', '0.25', '0.35', '0.5', '3']) expect(html).toContain(`value="${value}"`);
  });

  it('offers the Auto mode only while the spacing is on Auto and the mode can change', () => {
    expect(render({ zoom: 0, autoMode: 'calm', onAutoModeChange: noop })).toContain('<option value="calm"');
    expect(render({ zoom: 0, autoMode: 'larger', onAutoModeChange: noop })).toContain('value="larger" selected');
    expect(render({ zoom: 1, autoMode: 'calm', onAutoModeChange: noop })).not.toContain('<option value="calm"');
    expect(render({ zoom: 0, autoMode: 'calm' })).not.toContain('<option value="calm"'); // the online duo
  });

  it('locks the speed with the reason, leaving the zoom free', () => {
    const html = render({ speedLocked: true, lockedHint: 'Partidas ranqueadas valem só em 1× e sem saltos.', lockedHelpId: 'ajuda' });
    expect(html).toContain('title="Partidas ranqueadas valem só em 1× e sem saltos."');
    expect(html).toContain('aria-describedby="ajuda"');
    expect(html.match(/disabled=""/g)).toHaveLength(1); // only the speed select
  });
});

describe('ScaleToast', () => {
  it('is an empty polite live region when idle, and shows the text after a change', () => {
    expect(renderToStaticMarkup(<ScaleToast toast={null} onDone={noop} />)).toContain('aria-live="polite"');
    expect(renderToStaticMarkup(<ScaleToast toast={null} onDone={noop} />)).not.toContain('<span');
    expect(renderToStaticMarkup(<ScaleToast toast={{ id: 1, text: 'Espaçamento 1,25×' }} onDone={noop} />)).toContain('Espaçamento 1,25×');
  });
});
