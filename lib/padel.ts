import { Match, NewMatch, Player } from "./types";

const PERMUTATIONS = 40;
const RESTARTS = 6;
const SWEEPS = 12;
const CANDIDATES = 200;
const ARRANGEMENTS = 80;
const PARTNER_REPEAT = 100;
const OPPONENT_REPEAT = 40;

const pairKey = (a: string, b: string): string => (a < b ? `${a}|${b}` : `${b}|${a}`);

function shuffle<T>(arr: readonly T[]): T[] {
  const out = [...arr];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** A court is four ids: [A1, A2, B1, B2]. */
type Court = [string, string, string, string];
type Pair = [string, string];

interface Counts {
  partnered: Map<string, number>;
  opposed: Map<string, number>;
  played: Map<string, number>;
}

const emptyCounts = (): Counts => ({ partnered: new Map(), opposed: new Map(), played: new Map() });

const cloneCounts = (c: Counts): Counts => ({
  partnered: new Map(c.partnered),
  opposed: new Map(c.opposed),
  played: new Map(c.played),
});

function add(map: Map<string, number>, key: string, delta: number): void {
  map.set(key, (map.get(key) ?? 0) + delta);
}

/** Add (or with delta -1, remove) one court's partnerships, oppositions and games. */
function record(c: Court, counts: Counts, delta = 1): void {
  add(counts.partnered, pairKey(c[0], c[1]), delta);
  add(counts.partnered, pairKey(c[2], c[3]), delta);
  for (const a of [c[0], c[1]]) for (const b of [c[2], c[3]]) add(counts.opposed, pairKey(a, b), delta);
  for (const id of c) add(counts.played, id, delta);
}

/** Cost of adding this court on top of what's already in `counts` (repeat partners and opponents). */
function courtCost(c: Court, counts: Counts): number {
  let cost =
    PARTNER_REPEAT *
    ((counts.partnered.get(pairKey(c[0], c[1])) ?? 0) + (counts.partnered.get(pairKey(c[2], c[3])) ?? 0));
  for (const a of [c[0], c[1]]) {
    for (const b of [c[2], c[3]]) cost += OPPONENT_REPEAT * (counts.opposed.get(pairKey(a, b)) ?? 0);
  }
  return cost;
}

/** Weighted number of repeated partnerships and oppositions in `counts` (a pair seen n times repeats n-1 times). */
function repeatCost(counts: Counts): number {
  let total = 0;
  for (const n of counts.partnered.values()) total += PARTNER_REPEAT * ((n * (n - 1)) / 2);
  for (const n of counts.opposed.values()) total += OPPONENT_REPEAT * ((n * (n - 1)) / 2);
  return total;
}

const toCourt = (p: Pair, q: Pair): Court => [p[0], p[1], q[0], q[1]];

/** Circle method: round k of n-1 pairs everybody (n even) so that no two players partner twice. */
function circlePairs(order: string[], k: number): Pair[] {
  const n = order.length;
  const [fixed, ...rest] = order;
  const rot = rest.map((_, i) => rest[(i + k) % (n - 1)]);
  const pairs: Pair[] = [[fixed, rot[0]]];
  for (let i = 1; i < n / 2; i++) pairs.push([rot[i], rot[n - 1 - i]]);
  return pairs;
}

/**
 * 8 players: label them 0..7 and pair x with x XOR d (d = 1..7, one value per round). That is also a
 * partner round-robin, but unlike the circle method its pairs can be grouped into courts so that every
 * two players meet as opponents exactly twice.
 */
function xorPairs(order: string[], k: number): Pair[] {
  const d = (k % 7) + 1;
  const pairs: Pair[] = [];
  for (let j = 0; j < 8; j++) if (j < (j ^ d)) pairs.push([order[j], order[j ^ d]]);
  return pairs;
}

const roundPairs = (order: string[], k: number): Pair[] => (order.length === 8 ? xorPairs(order, k) : circlePairs(order, k));

/** Every way to split the pairs into courts of two pairs (3 ways for 4 pairs, 15 for 6, 105 for 8). */
function groupings(pairs: Pair[]): Court[][] {
  if (pairs.length === 0) return [[]];
  const [first, ...rest] = pairs;
  const out: Court[][] = [];
  rest.forEach((partner, i) => {
    const others = rest.filter((_, j) => j !== i);
    for (const g of groupings(others)) out.push([toCourt(first, partner), ...g]);
  });
  return out;
}

/**
 * Everyone plays every round. Partner pairs come from the circle method (each player partners every other
 * exactly once per players-1 rounds); the free choice is which pairs share a court. Optimise that so every
 * two players also face each other as evenly as possible: for each round in turn pick the grouping that is
 * cheapest against all the other rounds, and repeat until nothing improves.
 */
function circleSchedule(ids: string[], base: Counts, fromRound: number, toRound: number): { rounds: Court[][]; cost: number } {
  let best: { rounds: Court[][]; cost: number } | null = null;
  const roundCount = toRound - fromRound + 1;

  for (let p = 0; p < PERMUTATIONS; p++) {
    const order = shuffle(ids);
    const options = Array.from({ length: roundCount }, (_, i) => groupings(roundPairs(order, i % (ids.length - 1))));

    for (let restart = 0; restart < RESTARTS; restart++) {
      const counts = cloneCounts(base);
      const chosen: Court[][] = options.map((opts) => opts[Math.floor(Math.random() * opts.length)]);
      chosen.forEach((cs) => cs.forEach((c) => record(c, counts)));

      for (let sweep = 0; sweep < SWEEPS; sweep++) {
        let improved = false;
        for (const i of shuffle(chosen.map((_, idx) => idx))) {
          chosen[i].forEach((c) => record(c, counts, -1));
          const cost = (g: Court[]): number => g.reduce((s, c) => s + courtCost(c, counts), 0);
          let bestG = chosen[i];
          let bestC = cost(bestG);
          for (const g of options[i]) {
            const c = cost(g);
            if (c < bestC) {
              bestC = c;
              bestG = g;
            }
          }
          if (bestG !== chosen[i]) improved = true;
          chosen[i] = bestG;
          chosen[i].forEach((c) => record(c, counts));
        }
        if (!improved) break;
      }

      // repeats caused by the new rounds only (the history's own repeats are a constant, so drop them):
      // this is the same number greedySchedule reports, so the two can be compared
      const total = repeatCost(counts) - repeatCost(base);
      if (!best || total < best.cost) best = { rounds: chosen.map((cs) => [...cs]), cost: total };
    }
    if (best && best.cost === 0) break;
  }
  return best ?? { rounds: [], cost: Infinity };
}

/** Someone sits out each round: fewest games first, then the cheapest random arrangement of those players. */
function greedySchedule(ids: string[], courtCount: number, base: Counts, fromRound: number, toRound: number): { rounds: Court[][]; cost: number } {
  let best: { rounds: Court[][]; cost: number } | null = null;

  for (let attempt = 0; attempt < CANDIDATES; attempt++) {
    const counts = cloneCounts(base);
    const rounds: Court[][] = [];
    let cost = 0;
    for (let r = fromRound; r <= toRound; r++) {
      const playing = shuffle(ids)
        .sort((a, b) => (counts.played.get(a) ?? 0) - (counts.played.get(b) ?? 0))
        .slice(0, courtCount * 4);
      let roundBest: Court[] = [];
      let roundCost = Infinity;
      for (let t = 0; t < ARRANGEMENTS; t++) {
        const p = shuffle(playing);
        const courts: Court[] = [];
        for (let i = 0; i < p.length; i += 4) courts.push([p[i], p[i + 1], p[i + 2], p[i + 3]]);
        const c = courts.reduce((s, x) => s + courtCost(x, counts), 0);
        if (c < roundCost) {
          roundCost = c;
          roundBest = courts;
        }
      }
      roundBest.forEach((c) => record(c, counts));
      cost += roundCost;
      rounds.push(roundBest);
    }
    if (!best || cost < best.cost) best = { rounds, cost };
  }
  return best ?? { rounds: [], cost: Infinity };
}

/**
 * Draw every round from `fromRound` to `toRound` in one go (padel Americano).
 *
 * - When everyone plays every round (players = 4 x courts), partner pairs come from the circle method, so
 *   over players-1 rounds each player partners every other exactly once, and the court groupings are
 *   optimised so opponents are balanced too (with 8 players and 7 rounds: everyone faces everyone twice).
 * - Otherwise (extra players, fewer courts) players with the fewest games sit in first, and partner and
 *   opponent repeats are minimised greedily.
 * - `history` (matches before `fromRound`) counts as already played, so a re-draw mid-tournament avoids repeats.
 * - Within a team the order is random: that decides who serves first (A1, B1, A2, B2).
 */
export function generatePadelSchedule(
  players: Player[],
  history: Match[],
  courts: number,
  fromRound: number,
  toRound: number,
): NewMatch[] {
  const ids = players.filter((p) => p.active).map((p) => p.id);
  const courtCount = Math.min(courts, Math.floor(ids.length / 4));
  if (courtCount < 1) throw new Error("Need at least 4 active players to start");
  if (toRound < fromRound) return [];

  const base = emptyCounts();
  for (const m of history) {
    if (m.is_fun || m.a1 === null || m.a2 === null || m.b1 === null || m.b2 === null) continue;
    record([m.a1, m.a2, m.b1, m.b2], base);
  }

  const everyonePlays = ids.length === courtCount * 4 && ids.length % 2 === 0;
  let chosen: { rounds: Court[][]; cost: number };
  if (everyonePlays) {
    chosen = circleSchedule(ids, base, fromRound, toRound);
    // mid-tournament the structured schedule can't line up with what was already played:
    // let the greedy search compete, and keep whichever repeats fewer partners and opponents
    if (history.length > 0 && chosen.cost > 0) {
      const alt = greedySchedule(ids, courtCount, base, fromRound, toRound);
      if (alt.cost < chosen.cost) chosen = alt;
    }
  } else {
    chosen = greedySchedule(ids, courtCount, base, fromRound, toRound);
  }
  const { rounds } = chosen;

  const out: NewMatch[] = [];
  rounds.forEach((roundCourts, i) => {
    shuffle(roundCourts).forEach((c, idx) => {
      const [a, b]: [Pair, Pair] = Math.random() < 0.5 ? [[c[0], c[1]], [c[2], c[3]]] : [[c[2], c[3]], [c[0], c[1]]];
      const [a1, a2] = Math.random() < 0.5 ? a : [a[1], a[0]];
      const [b1, b2] = Math.random() < 0.5 ? b : [b[1], b[0]];
      out.push({ round: fromRound + i, court: idx + 1, a1, a2, b1, b2, is_fun: false });
    });
  });
  return out;
}
