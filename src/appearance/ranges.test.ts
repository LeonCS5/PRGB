import { describe, expect, it } from 'vitest';
import { DEFAULT_GUIDE_SHADOW, DEFAULT_STRINGS } from './defaults';
import { GUIDE_PRESETS } from './guidePresets';
import { PRESET_LOOKS } from './presets';
import { GUIDE_SHADOW_RANGES, STRING_RANGES, onGrid, type RangeSpec } from './ranges';
import { validateAppearance } from './validate';

const numericKeys = (value: object): string[] => Object.entries(value).filter(([, v]) => typeof v === 'number').map(([k]) => k);

const offGrid = (label: string, values: Record<string, unknown>, ranges: Record<string, RangeSpec>): string[] =>
  Object.entries(ranges).flatMap(([key, spec]) => {
    const value = values[key];
    return typeof value === 'number' && onGrid(value, spec) ? [] : [`${label}.${key}=${String(value)} not in ${spec.min}..${spec.max} step ${spec.step}`];
  });

describe('the sliders of the Appearance screen and the values that sit on them', () => {
  it('has a range for every numeric guide and string option, and none left over', () => {
    expect(Object.keys(GUIDE_SHADOW_RANGES).sort()).toEqual(numericKeys(DEFAULT_GUIDE_SHADOW).sort());
    expect(Object.keys(STRING_RANGES).sort()).toEqual(numericKeys(DEFAULT_STRINGS).sort());
  });

  it('keeps every default on the grid of its slider (min + n * step)', () => {
    expect([
      ...offGrid('guide', DEFAULT_GUIDE_SHADOW as unknown as Record<string, unknown>, GUIDE_SHADOW_RANGES),
      ...offGrid('strings', DEFAULT_STRINGS as unknown as Record<string, unknown>, STRING_RANGES)
    ]).toEqual([]);
  });

  it('keeps every guide preset and every theme look on the grid', () => {
    const problems = [
      ...GUIDE_PRESETS.flatMap((preset) => offGrid(`guide preset ${preset.id}`, preset.shadow as unknown as Record<string, unknown>, GUIDE_SHADOW_RANGES)),
      ...Object.entries(PRESET_LOOKS).flatMap(([id, look]) => [
        ...offGrid(`theme ${id} guide`, look.guide.shadow as unknown as Record<string, unknown>, GUIDE_SHADOW_RANGES),
        ...offGrid(`theme ${id} strings`, look.strings as unknown as Record<string, unknown>, STRING_RANGES)
      ])
    ];
    expect(problems).toEqual([]);
  });

  it('keeps a saved value that is on the grid and sends one that is not back to the default', () => {
    const saved = validateAppearance({ guide: { shadow: { hopMs: 150, offsetY: -45, glow: 70 } } });
    expect(saved.guide.shadow).toMatchObject({ hopMs: 150, offsetY: -45, glow: 70 });
    const off = validateAppearance({ guide: { shadow: { hopMs: 155, offsetY: 6 } } });
    expect(off.guide.shadow).toMatchObject({ hopMs: DEFAULT_GUIDE_SHADOW.hopMs, offsetY: DEFAULT_GUIDE_SHADOW.offsetY });
  });
});
