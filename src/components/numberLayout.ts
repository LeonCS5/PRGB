// Where each fret number is drawn, so that no number ever covers another one.
//
// The numbers are not part of the note bodies: they are one layer drawn after everything else (bodies, tails, blocks,
// the guide shadow, the palm mute bracket, sparks and the "Perfeito!" text), so nothing but another number could cover
// a number, and this module keeps the boxes of the numbers apart. Each number stays centred on the time of its note.
// A number takes the first place that is free, in this order:
//   1. full size, on the string (a note with room: it looks exactly as before);
//   2. a small chip (only the number) on the string;
//   3. the chip just above the string; 4. just below it (a thin stem ties it to the string at the note's time).
// The step above and below is under a third of the distance between strings, so a chip never reaches the chips of the
// next string. Pure logic: no canvas, and the same geometry for the drawing, the spacing and the tests.

export type NumberLevel = -1 | 0 | 1;

export interface NumberItem {
  timeMs: number;
  string: number; // 1 = top
  /** Characters of the label: "5" is 1, "12" is 2, "(5)" is 3. */
  chars: number;
  /** An ornament (grace note): drawn, but the room is never asked for it. */
  optional?: boolean;
}

export interface NumberStyle {
  /** Font of a number with room, in px (half the note). */
  fullFont: number;
  /** Distance between two strings, in px. */
  stringSpacing: number;
}

export interface NumberPlace {
  level: NumberLevel;
  chip: boolean;
  font: number;
}

/** Advance of a bold digit over its font size, and the padding of the box around the label. */
const CHAR_WIDTH = 0.66;
const BOX_PAD = 0.24;
/** Height of the box of a number over its font size (digits have no descenders). */
const BOX_HEIGHT = 0.9;
/** The smallest chip font, in px: under this a fret number is not read at a glance. */
export const MIN_CHIP_FONT = 10;
/** Air kept between two boxes, in px. */
export const NUMBER_GAP_PX = 1;
const CHIP_SPACING_SHARE = 1 / 3.45; // a chip of this font, and its step, fit three times between two strings
const LEVELS: readonly NumberLevel[] = [0, -1, 1];

export const chipFontOf = (style: NumberStyle): number =>
  Math.min(style.fullFont, Math.max(MIN_CHIP_FONT, style.stringSpacing * CHIP_SPACING_SHARE));

/** How far above or below its string a chip of this style sits, in px. */
export const levelStepOf = (style: NumberStyle): number => chipFontOf(style) * BOX_HEIGHT + NUMBER_GAP_PX;

export const numberBoxWidth = (font: number, chars: number): number => font * (CHAR_WIDTH * chars + BOX_PAD);
export const numberBoxHeight = (font: number): number => font * BOX_HEIGHT;

export interface NumberBox {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

/** The box of a placed number: `x` is the point of its note on the track, y is measured from string 1. */
export const numberBox = (item: NumberItem, place: NumberPlace, x: number, style: NumberStyle): NumberBox => {
  const width = numberBoxWidth(place.font, item.chars);
  const height = numberBoxHeight(place.font);
  const y = (item.string - 1) * style.stringSpacing + place.level * levelStepOf(style);
  return { left: x - width / 2, right: x + width / 2, top: y - height / 2, bottom: y + height / 2 };
};

export const boxesTouch = (a: NumberBox, b: NumberBox): boolean =>
  a.left < b.right + NUMBER_GAP_PX - 1e-6 && b.left < a.right + NUMBER_GAP_PX - 1e-6 && a.top < b.bottom - 1e-6 && b.top < a.bottom - 1e-6;

export interface NumberLayout {
  places: NumberPlace[];
  /** Numbers (not counting the optional ones) that found no free place: they cover another number. */
  conflicts: number;
}

/**
 * Places every number, in time order (`items` must be sorted by time). `xOf` is the track position of a time, so the
 * result depends on the scale. With `loopMs`, the first numbers must also keep clear of the last ones of the lap
 * before (training mode repeats the song, or the stretch from `loopStartMs`).
 */
export const layoutNumbers = (items: readonly NumberItem[], xOf: (timeMs: number) => number, style: NumberStyle, loopMs?: number, loopStartMs = 0): NumberLayout => {
  const full = style.fullFont;
  const chip = chipFontOf(style);
  const maxWidth = items.reduce((widest, item) => Math.max(widest, numberBoxWidth(full, item.chars)), 0);
  const places: NumberPlace[] = new Array(items.length);
  const placed: NumberBox[] = [];
  const owners: boolean[] = []; // whether placed[i] is optional
  let conflicts = 0;
  let firstNear = 0; // boxes before this one end too far to the left to matter any more
  const lapShift = loopMs ? xOf(loopStartMs + loopMs) - xOf(loopStartMs) : 0;
  const inLap = (item: NumberItem) => !loopMs || (item.timeMs >= loopStartMs && item.timeMs < loopStartMs + loopMs);
  // The start of the next lap, as boxes to keep clear of once the numbers near the end are placed
  const nextLap: NumberBox[] = [];
  // A full-size number is taller than the step between levels, so it only goes where its string has room on both sides:
  // in a tight run every number is a chip, and the three levels can all be used
  const roomy = new Array<boolean>(items.length).fill(true);
  const lastOn = new Map<number, number>();
  items.forEach((item, index) => {
    if (item.optional) return;
    const before = lastOn.get(item.string);
    if (before !== undefined) {
      const need = (numberBoxWidth(full, item.chars) + numberBoxWidth(full, items[before].chars)) / 2 + NUMBER_GAP_PX;
      if (xOf(item.timeMs) - xOf(items[before].timeMs) < need) roomy[index] = roomy[before] = false;
    }
    lastOn.set(item.string, index);
  });

  for (let index = 0; index < items.length; index++) {
    const item = items[index];
    const x = xOf(item.timeMs);
    while (firstNear < placed.length && placed[firstNear].right + maxWidth + NUMBER_GAP_PX < x - maxWidth) firstNear++;
    const free = (box: NumberBox): boolean => {
      for (let other = firstNear; other < placed.length; other++) {
        if (!owners[other] && boxesTouch(placed[other], box)) return false;
      }
      return !(inLap(item) && nextLap.some((early) => boxesTouch(early, box)));
    };
    let chosen: NumberPlace | null = null;
    const fullPlace: NumberPlace = { level: 0, chip: false, font: full };
    if (roomy[index] && free(numberBox(item, fullPlace, x, style))) chosen = fullPlace;
    else {
      for (const level of LEVELS) {
        const candidate: NumberPlace = { level, chip: true, font: chip };
        if (free(numberBox(item, candidate, x, style))) {
          chosen = candidate;
          break;
        }
      }
    }
    if (!chosen) {
      chosen = { level: 0, chip: true, font: chip };
      if (!item.optional) conflicts++;
    }
    places[index] = chosen;
    placed.push(numberBox(item, chosen, x, style));
    owners.push(!!item.optional);
    // The numbers of the first moments of a lap come round again one lap later, in the same place
    if (loopMs && !item.optional && inLap(item) && item.timeMs - loopStartMs < loopMs / 2) {
      const again = numberBox(item, chosen, x + lapShift, style);
      if (nextLap.length < 24) nextLap.push(again); // the first of the lap are the ones the last numbers meet
    }
  }
  return { places, conflicts };
};
