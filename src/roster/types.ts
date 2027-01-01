import type { ClassScore, ClassScores } from '../data/boards';

export type Region = 'NA' | 'JP';

export interface OwnedServant {
  collectionNo: number;
  lv: number;
  npLv: number;
  skillLv: [number, number, number];
  append2Lv: number;
  /** Append 3 (ATK up vs a class) and append 5 (skill reload) levels; absent = 0. */
  append3Lv?: number;
  append5Lv?: number;
  fou: number;
  /** One of the user's Grand servants (setGrand in boards.ts). */
  grand?: true;
  /** Meant to become one, where the region has none yet: never counted in a fight. */
  grandPlan?: true;
  /** Its class score, joined from RosterDoc.classScore when a team is made (withBoards): never saved here. */
  score?: ClassScore;
  defaultCe?: number;
  /** Bond 5 or more: asked only for a servant whose strength depends on it (CompactServant.points). */
  bond5?: true;
  /** Servant coins, read in the game by the bot; absent = not known. */
  coins?: number;
}

export interface OwnedCE {
  collectionNo: number;
  lv: number;
  mlb: boolean;
}

export interface Friend {
  name: string;
  servant: OwnedServant;
  ce?: OwnedCE;
}

/** Where the user wants a servant to get, owned or not. Append levels: 0 = not wanted. */
export interface Goal {
  collectionNo: number;
  lv: number;
  skillLv: [number, number, number];
  append2Lv: number;
  append3Lv: number;
  append5Lv: number;
}

/** The roster as it was when the game was read: lv, NP, the three skills, appends 2, 3 and 5 of each servant, and the bag. */
export interface Snapshot { at: string; servants: Record<number, number[]>; items: Record<number, number> }

export interface RosterDoc {
  version: 1;
  region: Region;
  servants: OwnedServant[];
  ces: OwnedCE[];
  mcs: { id: number; lv: number }[];
  friends: Friend[];
  /** Materials in the bag, by item id; absent = never told. */
  items?: Record<number, number>;
  /** The first ones get the materials first. */
  goals?: Goal[];
  /** One for each reading of the game, oldest first. */
  history?: Snapshot[];
  /** What the class boards give, by board id; absent = nothing. */
  classScore?: ClassScores;
  /** The squares taken, by board id: where present, classScore is what they add up to. Absent = only the totals are known. */
  boardSquares?: Record<number, number[]>;
  /** The most a party may cost, read in the game by a program (roster key); it comes before the one in the settings. */
  maxCost?: number;
  updatedAt: string;
}

export interface RosterStore {
  /** Returns an empty doc if none is saved. */
  load(region: Region): Promise<RosterDoc>;
  /** Returns the doc with a fresh updatedAt (ISO). */
  save(doc: RosterDoc): Promise<RosterDoc>;
}
