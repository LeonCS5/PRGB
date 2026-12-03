// Each exercise category keeps its own ink (the six string colors, the same in every theme), by its place in the catalog
const INKS = ['ink-6', 'ink-5', 'ink-4', 'ink-2', 'ink-3', 'ink-1'] as const;

export const categoryInk = (index: number): string => INKS[index % INKS.length];
