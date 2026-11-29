// Shadow comparison of the two ways of reading a note, for the recorder and for tuning on a real guitar: the same notes
// judged by the guided path and by the blind detector, each outcome true when the note was hit. A pure tally; nothing
// in the game calls it.
export interface ShadowTally {
  total: number;
  both: number;
  onlyGuided: number;
  onlyBlind: number;
  neither: number;
}

export function tallyShadow(notes: readonly { guided: boolean; blind: boolean }[]): ShadowTally {
  const tally: ShadowTally = { total: notes.length, both: 0, onlyGuided: 0, onlyBlind: 0, neither: 0 };
  for (const note of notes) {
    if (note.guided && note.blind) tally.both++;
    else if (note.guided) tally.onlyGuided++;
    else if (note.blind) tally.onlyBlind++;
    else tally.neither++;
  }
  return tally;
}
