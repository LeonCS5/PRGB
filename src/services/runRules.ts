// What a finished run is allowed to count for. Records, stars, challenges and the ranking all read this.

export interface RunFacts {
  jumped: boolean; // seeked during the run
  speedChanged: boolean; // changed the speed mid-run, or the song waited for a note
  section: boolean; // only a stretch of the song was played
  endless: boolean;
  laps: number;
  speed: number;
}

export function runRules({ jumped, speedChanged, section, endless, laps, speed }: RunFacts) {
  const changed = speedChanged || endless;
  const partial = jumped || section || endless;
  // Several laps add up to more than one run could score, so they go no further than the result
  const skipped = partial || laps > 1;
  return {
    speedChanged: changed,
    jumped: partial, // what the result screen and the progress see; laps travel on their own
    countsForRecord: !skipped && !changed,
    // The server can only see a run that was too fast, so a slower one must never be sent
    ranked: { jumped: skipped, speedChanged: changed || speed !== 1 }
  };
}
