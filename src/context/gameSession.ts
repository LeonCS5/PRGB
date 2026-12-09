import type { SubmitScoreResult } from '../services/backend/rankingApi';
import type { Challenge } from '../services/challenge';
import type { RunResult } from '../services/records';
import type { ScoreState } from '../services/scoring';
import type { NormalizedSongTab } from '../services/tabsApi';
import type { PracticeQueue, SessionResult } from '../services/practiceSession';
import type { RunProgress } from './progressStore';
import type { SectionResult } from '../components/studySections';

// A loaded part of a song. The tab doesn't carry its source partId, which records and challenges need,
// nor the revision the ranking checks it against (null: the offline demo, which has none).
export interface GamePart {
  tab: NormalizedSongTab;
  partId: number;
  revisionId: number | null;
}

// A session that starts with the ranked switch on
export type RankedStart = 'on';

export interface SoloSession {
  mode: 'solo';
  key: number; // a new key remounts the game, so every session starts clean
  part: GamePart;
  challenge: Challenge | null;
  rankedStart: RankedStart | null;
}

export interface DuoSession {
  mode: 'duo';
  key: number;
  parts: [GamePart, GamePart]; // player 1 (channel 1) first
  names: [string, string];
}

export type GameSession = SoloSession | DuoSession;

// What the game needs to take part in a practice session: the queue, how to start, and how to move on
export interface SessionRunProps {
  queue: PracticeQueue;
  autoStart: boolean; // every exercise after the first starts by itself
  leadInMs: number; // the count-in before the first note
  onRunFinished: (result: SessionResult) => void;
  onNext: () => void;
  onEnd: () => void;
}

export interface PersonalBestOutcome {
  isNew: boolean;
  previous: RunResult | null;
}

export interface RunSummary {
  scores: ScoreState[]; // one per player
  speed: number;
  // Seeking or changing speed mid-run: the result is shown but counts for no record and no challenge
  jumped: boolean;
  speedChanged: boolean;
  // Laps of a song looped in training mode: more than one counts for no record and no challenge
  laps: number;
  // Training on a marked stretch ("Só o trecho"): counts for no record, challenge, ranking or progress, whatever the laps
  section?: boolean;
  personalBest: PersonalBestOutcome | null; // solo only
  progress?: RunProgress; // solo only: stars, picks, level and the week, kept in this browser
  sections?: SectionResult[]; // a study only: how each of its blocks went
}

// What happened to a ranked run at the end of the song. 'skipped': it was not sent, see the reason.
export type RankedSubmission =
  | { status: 'sending' }
  | { status: 'sent'; result: SubmitScoreResult | null } // null: already on the server from an earlier try, ranks unknown
  | { status: 'failed'; message: string; canRetry: boolean }
  | { status: 'skipped'; reason: 'jumped' | 'speedChanged' };

export const DEFAULT_PLAYER_NAMES: [string, string] = ['Jogador 1', 'Jogador 2'];

let lastSessionKey = 0;
export const nextSessionKey = (): number => ++lastSessionKey;
