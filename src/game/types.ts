/**
 * Core game types. Everything in src/game is framework-free and pure so the
 * state machine can be unit-tested without a browser.
 */

export type Lang = 'en' | 'he';
/** Language of the secret words: 'auto' follows the app language. */
export type WordLanguage = 'auto' | Lang;
export type Difficulty = 'easy' | 'normal' | 'hard';
export type RevealMethod = 'lift' | 'hold';
export type Penalty = 'off' | 'dare' | 'drink';

/** The id 'random' means "draw from any category". */
export const RANDOM_CATEGORY = 'random';
/** Host-typed packs (src/words/custom.ts) carry this id prefix; their words match every difficulty. */
export const CUSTOM_PACK_PREFIX = 'custom-';

export type Phase =
  | 'setup'
  | 'reveal'
  /** Clues and discussion happen out loud; this screen shows who starts and how to vote. */
  | 'discussion'
  | 'vote'
  | 'guess'
  | 'results';

export interface Settings {
  /** App language (texts, buttons, layout direction). */
  language: Lang;
  /** Word-pack language; 'auto' = same as the app language. */
  wordLanguage: WordLanguage;
  /** Category id or RANDOM_CATEGORY. */
  categoryId: string;
  imposterCount: 1 | 2;
  /** Seconds of the optional discussion timer; 0 = no timer. */
  discussionSeconds: number;
  imposterSeesCategory: boolean;
  imposterGuess: boolean;
  revealMethod: RevealMethod;
  difficulty: Difficulty;
  penalty: Penalty;
  /** Sound effects (the discussion beep is always on). */
  sounds: boolean;
}

export interface Player {
  id: string;
  name: string;
  /** Avatar id from src/avatars (AVATAR_IDS). Missing on snapshots written before avatars existed. */
  avatar?: string;
}

export interface WordRecord {
  word: string;
  /** Category id (e.g. 'food'). */
  category: string;
  /** 1 = easy/generic, 3 = hard/specific. */
  difficulty: 1 | 2 | 3;
  /** Alternative spellings / synonyms accepted for the Imposter's guess. */
  aliases: string[];
  /** Optional similar word for the (later) Undercover variant. */
  pair?: string;
}

export interface WordPack {
  id: string;
  /** Display name in the pack's own language. */
  name: string;
  lang: Lang;
  words: WordRecord[];
}

/** Rule values frozen at round start so settings changes apply from the next round. */
export interface RoundConfig {
  discussionSeconds: number;
  imposterSeesCategory: boolean;
  imposterGuess: boolean;
  penalty: Penalty;
}

export type Winner = 'table' | 'imposter';

export interface RoundOutcome {
  /** votedId -> number of votes */
  tally: Record<string, number>;
  /** Player with the most votes, or null when the top is tied (nobody is caught). */
  votedOutId: string | null;
  tie: boolean;
  imposterCaught: boolean;
  /** True when the table voted out loud and the host reported the result (no per-vote tally). */
  verbal?: boolean;
  /** null when no guess was made (not caught, or guessing disabled). */
  guessCorrect: boolean | null;
  winner: Winner;
  /** Points awarded this round, per player id. */
  points: Record<string, number>;
}

export interface RoundState {
  number: number;
  word: WordRecord;
  categoryId: string;
  categoryName: string;
  /** Snapshot of seating order (player ids) at round start. */
  order: string[];
  imposterIds: string[];
  starterId: string;
  config: RoundConfig;
  /** Index into `order` of the player currently revealing. */
  revealIndex: number;
  /** Index into `order` of the player currently voting. */
  voteIndex: number;
  /** voterId -> votedId */
  votes: Record<string, string>;
  /** The caught Imposter's typed guess (if any). */
  guess: string | null;
  outcome: RoundOutcome | null;
  /**
   * Epoch ms at which the optional discussion timer ends; null until someone starts it
   * (DISCUSSION_START). Persisted so a reload mid-discussion resumes the countdown.
   */
  discussionEndsAt: number | null;
}

export interface HistoryEntry {
  number: number;
  word: string;
  categoryId: string;
  imposterIds: string[];
  winner: Winner;
}

export interface GameState {
  version: 1;
  phase: Phase;
  players: Player[];
  settings: Settings;
  /** playerId -> total points this evening. */
  scores: Record<string, number>;
  round: RoundState | null;
  history: HistoryEntry[];
  /** Keys of words already drawn this evening (`${lang}:${categoryId}:${word}`), most recent draw last. */
  usedWords: string[];
  /**
   * Players removed during setup this evening. Scores and history stay keyed by their id, so
   * ADD_PLAYER with the same name (case-insensitive) brings them back with their points. Optional
   * because snapshots written before this field existed must still load (treated as []).
   */
  benched?: Player[];
}

export type Action =
  | { type: 'ADD_PLAYER'; id: string; name: string; avatar?: string }
  | { type: 'SET_AVATAR'; id: string; avatar: string }
  | { type: 'REMOVE_PLAYER'; id: string }
  | { type: 'RENAME_PLAYER'; id: string; name: string }
  | { type: 'REORDER_PLAYERS'; ids: string[] }
  | { type: 'SET_PLAYERS'; players: Player[] }
  | { type: 'UPDATE_SETTINGS'; patch: Partial<Settings> }
  | {
      type: 'START_ROUND';
      word: WordRecord;
      categoryId: string;
      categoryName: string;
      imposterIds: string[];
      starterId: string;
    }
  | { type: 'REVEAL_NEXT' }
  /** Sets `round.discussionEndsAt` once (ignored unless phase is 'discussion' and it is still null). */
  | { type: 'DISCUSSION_START'; endsAt: number }
  | { type: 'DISCUSSION_DONE' }
  /** The table voted out loud: the host reports who was voted out (null = nobody / a tie). */
  | { type: 'REPORT_VOTE'; votedOutId: string | null }
  | { type: 'CAST_VOTE'; voterId: string; votedId: string }
  | { type: 'SUBMIT_GUESS'; guess: string }
  | { type: 'EDIT_PLAYERS' }
  | { type: 'ABORT_ROUND' }
  | { type: 'END_GAME' }
  | { type: 'LOAD'; state: GameState };

export type Rng = () => number;
