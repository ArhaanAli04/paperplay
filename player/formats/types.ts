// Made from definitions.json by make.ts. Don't change it by hand.
import type { Json } from "./check.ts";

/** Everything a method did, one step at a time. Facts only, nothing about looks. */
export interface StepRecord {
  version: 1;
  approach: Id;
  example: Facts;
  /** The values that the method ran with. Empty if it has none. */
  settings: Facts;
  /** The number that all random numbers of this run started from. With it, the same code gives the same record again. Left out, it's 1. */
  seed?: number;
  /** What a number means when it isn't a plain amount. The name is a fact, or "count". */
  units?: { [name: string]: "percent" };
  steps: Step[];
  result: Facts;
}

export interface Step {
  /** 1 for the first step, and one more for each step after it. */
  n: number;
  kind: Kind;
  facts: Facts;
  /** The running number that shows the difference between approaches. */
  count: number;
}

/** Which ready-made part stands for which fact, and what each kind of step looks like. Every approach of a visual shares one. */
export interface DrawingPlan {
  version: 1;
  /** One plain line that says what the problem is. A name in braces is a value of the example. */
  problem: Line;
  /** One plain line that says what the shapes stand for. */
  shapes: Line;
  parts: Part[];
  layout: Layout;
  /** What changes in each kind of step. */
  looks: { [name: string]: Look[] };
  /** One short sentence for each kind of step. A name in braces is a fact of that step, {n} or {count}. */
  say: { [name: string]: string };
  number: BigNumber;
}

/** One shape for each entry of a list. A name in braces is a field of that entry. If the entry is a list itself, {0} is its first value. If it's a plain word or number, it's {value}. */
export interface Part {
  id: string;
  /** The list: "example.places", or "step.birds" when it changes from step to step. */
  for: string;
  type: "dot" | "box" | "line" | "arrow" | "bar" | "grid" | "label";
  label?: Template;
  /** In the layout "free": how far to the right it is. In a grid: its column, a whole number. */
  x?: Template;
  /** In the layout "free": how far down it is. In a grid: its row, a whole number. */
  y?: Template;
  size?: Template;
  /** For a line or an arrow: the id of the part where it starts. */
  from?: Template;
  /** For a line or an arrow: the id of the part where it ends. */
  to?: Template;
  /** The id of the box that holds this part. */
  inside?: Template;
  /** Which way an arrow points. "movement" is the way it moves. Otherwise a fact that is an angle in radians, such as "{angle}". */
  heading?: Template;
}

export interface Layout {
  type: "free" | "row" | "column" | "grid" | "tree" | "circle" | "network";
  /** Every approach has the same places, or they can't be compared. */
  shared: true;
}

/** Either one part, or a path through several. */
export interface Look {
  /** The id of a part. "bird-*" means all that start this way. */
  part?: Template;
  /** A fact that lists several entries in order, such as "{route}". It marks those parts and the lines between them. */
  path?: string;
  /** "active" lasts for one step. Then the part becomes "seen", or goes back to "rejected" or "result" if it was that before. The others stay. */
  colour: "waiting" | "active" | "seen" | "result" | "rejected";
  grow?: boolean;
}

/** The one number to show. An amount needs a word for one and a word for many. A percentage needs what it is a percentage of. */
export interface BigNumber {
  from: "count";
  one?: Word;
  many?: Word;
  percent?: Word;
}

/** One finished visual. It plays by itself, without the agent server and the database. */
export interface Visual {
  version: 1;
  id: Id;
  concept: Line;
  mode: "compare" | "explain";
  papers: Paper[];
  approaches: Approach[];
  plan: DrawingPlan;
  /** How far your own example may go. One entry for each list that can be changed. */
  limits: Limit[];
  /** Settings that change the winner. The app offers only values that were tested. */
  movable: Movable[];
  /** Approaches that Compare looks at first. */
  rivals: Rival[];
  /** The version of the player that this visual was checked with. */
  player: string;
  /** Off, unless the owner switches it on. */
  public: boolean;
  /** What the AI models needed for it. A visual that nobody counted for has none. */
  cost?: Cost;
}

export interface Cost {
  /** All requests to AI models. */
  requests: number;
  /** How many of them went to Claude Haiku. The others were free. */
  paid: number;
  rupees: number;
}

export interface Paper {
  id: Id;
  title: string;
  authors: string;
  year: number;
  link: string;
}

export interface Approach {
  id: Id;
  name: string;
  /** How it goes about it, in one plain line. */
  line: Line;
  /** The id of its paper. */
  paper: Id;
  code: string;
  record: StepRecord;
}

export interface Limit {
  /** The name of a list in the example. */
  list: string;
  least: number;
  most: number;
}

export interface Movable {
  /** The name of a setting in every record. */
  setting: string;
  /** What it's called on the slider. */
  name: Word;
  values: number[];
  /** Who wins at each of these values: the id of an approach, or nothing if it's even. */
  wins: string[];
  /** Says that this setting changes the winner. */
  line: Line;
}

export interface Rival {
  name: string;
  paper: Paper;
}

/** The Checker's own tests for one approach, written from the paper. Its code runs only in the sandbox. */
export interface TestSheet {
  version: 1;
  approach: Id;
  /** How long each list of a random example may be. */
  limits: Limit[];
  /** Between which values each setting of a random example lies. */
  settings: Range[];
  /** Examples whose answer is known, such as one from the paper. */
  worked: Worked[];
  /** What must hold for every example. */
  rules: Rule[];
  /** Another way to the same answer, simple and slow, for small examples. */
  slow?: Slow;
  /** One script. make(sizes, random) gives a random { example, settings }. The function of a rule gets (record, random), and gives back nothing if the rule holds, or { expected, got }. The function of the slow way gets (example, settings, random), and gives back what the result has to be, or a part of it. */
  code: string;
}

export interface Range {
  /** The name of a setting. */
  setting: string;
  least: number;
  most: number;
  /** Only whole numbers. */
  whole: boolean;
}

export interface Worked {
  /** Where it comes from, and what it shows. */
  says: Saying;
  example: Facts;
  settings: Facts;
  /** The number that the method's random numbers start from. Left out, it's 1. */
  seed?: number;
  /** What the result has to be, or a part of it. */
  result: Facts;
}

export interface Rule {
  /** The rule in one plain sentence, for whoever wrote the code. */
  says: Saying;
  /** The name of its function in the code. */
  test: Function;
}

export interface Slow {
  /** How it gets there, in one plain sentence. */
  says: Saying;
  /** The name of its function in the code. */
  test: Function;
  /** Only for examples whose lists are at most this long. A list that isn't named here may have any length. */
  upTo: UpTo[];
}

export interface UpTo {
  /** The name of a list in the example. */
  list: string;
  most: number;
}

export type Function = string;

export type Saying = string;

/** Named values in the method's own terms. */
export type Facts = { [name: string]: Json };

export type Id = string;

export type Kind = string;

export type Line = string;

export type Word = string;

export type Template = string;
