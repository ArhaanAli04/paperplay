/** A part that grows gets this much larger. Its label keeps that far away from the start, so that nothing has to move. */
export const GROWN = 1.3;

/** The two sizes that every visual has. All lengths are CSS pixels. */
export type SizeName = "phone" | "laptop";

export interface Size {
  /** How it's called in a message. */
  on: string;
  /** The whole picture area. The app's own edges and, on the laptop, nothing else are around it. */
  width: number;
  gap: number;
  /** Rooms beside each other, and how large each one is, for one to four approaches. */
  rooms: Rooms[];
  /** On the laptop, the sentences stand in a column at the side. On the phone they're under each picture. */
  side: number;
  letters: { line: number; name: number; number: number; sentence: number; label: number };
  /** The largest radius of a dot. */
  dot: number;
  /** How thick a plain line is. */
  stroke: number;
}

export interface Rooms {
  columns: number;
  width: number;
  height: number;
}

/**
 * The rooms to try for so many approaches, the usual ones first. A row needs width but hardly any height,
 * so if a long one doesn't fit beside another, the pictures go below each other. A table does the same if it has to.
 */
export function roomsFor({ rooms, gap, width, side }: Size, layout: string, count: number): Rooms[] {
  const usual = rooms[count - 1];
  if (!usual || (layout !== "row" && layout !== "grid")) return usual ? [usual] : [];
  const area = width - (side > 0 ? side + gap : 0);
  const fewer = [2, 1].filter((columns) => columns < usual.columns);
  return [usual, ...fewer.map((columns) => ({ columns, width: Math.floor((area - (columns - 1) * gap) / columns), height: 200 }))];
}

export const SIZES: Record<SizeName, Size> = {
  // A phone is 390 wide, with an edge of 16 on both sides
  phone: {
    on: "On a phone",
    width: 358,
    gap: 12,
    rooms: [
      { columns: 1, width: 358, height: 320 },
      { columns: 2, width: 173, height: 230 },
      { columns: 2, width: 173, height: 200 },
      { columns: 2, width: 173, height: 200 },
    ],
    side: 0,
    letters: { line: 14, name: 15, number: 16, sentence: 13, label: 12 },
    dot: 7,
    stroke: 1.5,
  },
  // A laptop is 1366 wide, with an edge of 32 on both sides
  laptop: {
    on: "On a laptop",
    width: 1302,
    gap: 24,
    rooms: [
      { columns: 1, width: 720, height: 440 },
      { columns: 2, width: 473, height: 420 },
      { columns: 3, width: 307, height: 380 },
      { columns: 4, width: 224, height: 340 },
    ],
    side: 308,
    letters: { line: 17, name: 18, number: 20, sentence: 16, label: 14 },
    dot: 10,
    stroke: 2,
  },
};

/** The ground of a named label reaches this far around its letters: at the sides, and above and below. */
export const GROUND = [4, 1] as const;
