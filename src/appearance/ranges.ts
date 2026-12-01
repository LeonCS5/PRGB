import type { GuideShadowSettings, StringSettings } from './types';

export interface RangeSpec {
  min: number;
  max: number;
  step: number;
}

type NumericGuideKey = { [K in keyof GuideShadowSettings]: GuideShadowSettings[K] extends number ? K : never }[keyof GuideShadowSettings];
type NumericStringKey = { [K in keyof StringSettings]: StringSettings[K] extends number ? K : never }[keyof StringSettings];

// One table for the sliders of the Appearance screen and for the validation of what was saved: they cannot drift apart.
// The default of every field (and every preset) has to sit on its grid, min + n * step; a test covers all of them.
export const GUIDE_SHADOW_RANGES: Readonly<Record<NumericGuideKey, RangeSpec>> = {
  opacity: { min: 20, max: 100, step: 5 },
  width: { min: 80, max: 180, step: 5 },
  height: { min: 80, max: 180, step: 5 },
  blur: { min: 0, max: 100, step: 5 },
  offsetX: { min: -50, max: 50, step: 5 },
  offsetY: { min: -50, max: 50, step: 5 },
  outlineWidth: { min: 1, max: 6, step: 1 },
  trailLength: { min: 20, max: 100, step: 10 },
  trailOpacity: { min: 10, max: 100, step: 10 },
  pulseStrength: { min: 10, max: 100, step: 10 },
  hopMs: { min: 100, max: 600, step: 10 }, // 280 ms (the default) is a multiple of 10 above the minimum, not of 50
  glow: { min: 0, max: 100, step: 10 }
};

export const STRING_RANGES: Readonly<Record<NumericStringKey, RangeSpec>> = {
  intensity: { min: 40, max: 100, step: 5 },
  laneOpacity: { min: 30, max: 100, step: 5 },
  glow: { min: 0, max: 100, step: 5 }
};

export const onGrid = (value: number, { min, max, step }: RangeSpec): boolean =>
  Number.isFinite(value) && value >= min && value <= max && Number.isInteger((value - min) / step);
