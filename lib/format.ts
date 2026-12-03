import { FormatId, Match } from "./types";

/**
 * A tournament format bundles the rules that differ between sports.
 * Everything format-specific (timer, score entry, pairing, ranking) reads from here.
 */
export interface FormatConfig {
  id: FormatId;
  label: string;
  /** a round runs against a clock (pickleball) or until the points are played (padel) */
  timed: boolean;
  /** fixed number of rallies per match; both teams' scores must add up to this. null = free scoring */
  totalPoints: number | null;
  /** each of the 4 players serves this many rallies in a row, rotating A1, B1, A2, B2. null = no rotation shown */
  servesPerPlayer: number | null;
  /** all rounds are drawn up front (padel) instead of one at a time from the standings (pickleball) */
  fixedSchedule: boolean;
  /** words, icons and colours that make the app feel like this sport (the palette itself lives in globals.css) */
  brand: {
    /** browser tab title */
    title: string;
    badge: string;
    /** small line next to the badge on the join screen */
    edition: string;
    /** the big two-line heading on the join screen */
    heading: [string, string];
    blurb: string;
    rain: string[];
    /** lobby easter egg button and what its count is called */
    tap: { label: string; unit: string };
    /** matches --paper for this format; used for the phone's browser chrome */
    themeColor: string;
  };
}

export const FORMATS: Record<FormatId, FormatConfig> = {
  pickleball: {
    id: "pickleball",
    label: "Pickleball (timed rounds)",
    timed: true,
    totalPoints: null,
    servesPerPlayer: null,
    fixedSchedule: false,
    brand: {
      title: "Gustav's Pickle Party",
      badge: "🏓",
      edition: "birthday edition",
      heading: ["Pickle", "Party"],
      blurb: "Gustav's americano at Northcliff Eagles. Six rounds, one very big hour.",
      rain: ["🏓", "🎂", "🥒", "🎉", "🦅", "🥳"],
      tap: { label: "🏓 Dink", unit: "dinks" },
      themeColor: "#FAF1E2",
    },
  },
  padel: {
    id: "padel",
    label: "Padel Americano (24 points, no timer)",
    timed: false,
    totalPoints: 24,
    servesPerPlayer: 6,
    fixedSchedule: true,
    brand: {
      title: "Padel Night",
      badge: "🎾",
      edition: "individual leaderboard",
      heading: ["Padel", "Night"],
      blurb: "New partner every round, 24 points a match, no clock. Your score is every point your team wins.",
      rain: ["🎾", "🏆", "🎉", "🥳", "💥", "🔥"],
      tap: { label: "🎾 Smash", unit: "smashes" },
      themeColor: "#EEF3F9",
    },
  },
};

export const isFormatId = (v: unknown): v is FormatId => v === "pickleball" || v === "padel";

/** The format of a tournament. Old databases without the column are pickleball. */
export const formatOf = (state: { format?: string | null }): FormatConfig =>
  FORMATS[isFormatId(state.format) ? state.format : "pickleball"];

/**
 * Serve order inside a match: A1, B1, A2, B2. Matches the order the four slots are stored in
 * if you read them as "team A's first server, team B's first server, team A's second, team B's second".
 */
export const serveOrder = (m: Pick<Match, "a1" | "a2" | "b1" | "b2">): Array<string | null> => [m.a1, m.b1, m.a2, m.b2];

export interface ServeTurn {
  /** index into serveOrder(): 0..3 */
  slot: number;
  playerId: string | null;
  /** 1-based serve within that player's run, e.g. 3 means "3rd of 6" */
  serveNo: number;
  /** padel serves alternate sides every point: a player's run starts on the right */
  side: "right" | "left";
}

/** Who serves the next rally, given how many rallies have been played. null once the match is complete. */
export function nextServer(m: Pick<Match, "a1" | "a2" | "b1" | "b2">, played: number, format: FormatConfig): ServeTurn | null {
  const { servesPerPlayer, totalPoints } = format;
  if (!servesPerPlayer || !totalPoints || played >= totalPoints) return null;
  const slot = Math.floor(played / servesPerPlayer) % 4;
  const serveNo = (played % servesPerPlayer) + 1;
  return { slot, playerId: serveOrder(m)[slot], serveNo, side: serveNo % 2 === 1 ? "right" : "left" };
}

/** Rounds after which every player has partnered every other exactly once (everyone plays each round). */
export const recommendedRounds = (activePlayers: number, format: FormatConfig): number | null =>
  format.fixedSchedule && activePlayers >= 4 && activePlayers % 4 === 0 ? activePlayers - 1 : null;
